import { SeenEye } from './SeenEye';
import { syncSeenChapters, hydrateSeenChapters, remoteComposerAsset, editVersion, type EditableSeen, type ComposerAsset as Asset, type ComposerBlock as LocalBlock, type ComposerChapter as LocalChapter } from '../services/seenEditing';
const requiredVersion = (value: number | undefined) => {
  if (value == null)
    throw new Error("Draft version is missing. Please reload the draft.");
  return value;
};
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  DeviceEventEmitter,
  Image,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
  useAudioRecorderState,
} from "expo-audio";
import { api } from "../services/api";
import { colors } from "../theme";
import { CoinAmount } from "./CoinAmount";
import { GlobalLocationSheet } from "./WallLocationSheet";
import type { ChapterBlock } from "../types";
import { paidSeenChapterError, seenChapterIsPreview, seenChapterVideoLimitSeconds, seenMaxChapters, seenPricing, type SeenPricingMode } from "../utils/seenCreation";
import { applyRichTextStyle, MUTED_TEXT_COLORS, readRichTextRanges, reconcileRichTextRanges, RICH_TEXT_COLORS, richTextSegments, type RichTextStyle } from "../utils/richText";

type TagPerson = { id: string; name: string; username?: string; avatarUrl?: string; reason?: string };
const composerDisclosure = { captions: true, aiLabel: false, location: "", seriesName: "" };
export type { SeenPricingMode } from "../utils/seenCreation";
const uid = (prefix: string) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const freshChapter = (number: number, mode: SeenPricingMode = "FREE"): LocalChapter => ({
  id: uid("chapter"),
  title: number === 1 ? "" : `Chapter ${number}`,
  blocks: [{ id: uid("text"), type: "TEXT", text: "" }],
  isPreview: mode === "FREE" || number === 1,
  worldBonus: false,
});
const localChapterHasContent = (chapter: LocalChapter) => chapter.blocks.some((block) => {
  if (["IMAGE", "VIDEO", "AUDIO", "VOICE"].includes(block.type)) return Boolean(block.asset || block.media);
  if (["TEXT", "HIGHLIGHT", "KEY_POINT", "LIST"].includes(block.type)) return Boolean(block.text?.trim());
  if (block.type === "LINK") return Boolean(block.url?.trim());
  if (block.type === "POLL") {
    const poll = block.metadata as { question?: string; options?: string[] } | undefined;
    return Boolean(poll?.question?.trim() && (poll.options || []).filter((option) => option.trim()).length >= 2);
  }
  return false;
});
const compactLocalChapters = (chapters: LocalChapter[]) => {
  const contentChapters = chapters.filter(localChapterHasContent);
  const needsPreview = contentChapters.length > 0 && !contentChapters.some((chapter) => chapter.isPreview);
  return contentChapters.map((chapter, index) => ({
    ...chapter,
    title: /^Chapter \d+$/i.test(chapter.title.trim()) ? `Chapter ${index + 1}` : chapter.title,
    isPreview: needsPreview && index === 0 ? true : chapter.isPreview,
  }));
};
const blockLabel: Record<string, string> = {
  TEXT: "Story",
  HIGHLIGHT: "Marker",
  KEY_POINT: "Key point",
  LIST: "List",
  POLL: "Poll",
  IMAGE: "Photo",
  LINK: "Link",
  VOICE: "Voice",
};

export function SeenComposer({
  accessToken,
  pricingMode,
  onBack: exitComposer,
  onPublished,
  initialPublication,
  focusCover = false,
  closeRequest,
}: {
  initialPublication?: EditableSeen;
  focusCover?: boolean;
  closeRequest?: { current: (() => void) | null };
  accessToken: string;
  pricingMode: SeenPricingMode;
  onBack: () => void;
  onPublished: () => void;
}) {
  const [cover, setCover] = useState<Asset | null>(() => remoteComposerAsset(initialPublication?.coverMedia));
  const [signatureCover, setSignatureCover] = useState(false);
  const [title, setTitle] = useState(initialPublication?.title || "");
  const [summary, setSummary] = useState(initialPublication?.summary || initialPublication?.description || "");
  const [priceStars, setPriceStars] = useState(initialPublication?.pricing?.starsAmount || 190);
  const [ownerWelcomeNote, setOwnerWelcomeNote] = useState(initialPublication?.ownerWelcomeNote || "");
  const [ownerWelcomeVoice, setOwnerWelcomeVoice] = useState<Asset | null>(() => remoteComposerAsset(initialPublication?.introMedia));
  const [category, setCategory] = useState(initialPublication?.category || "Lifestyle");
  const [categories, setCategories] = useState([
    "Places",
    "Moving",
    "Business",
    "Growth",
    "Lifestyle",
  ]);
  const [settingsSheet, setSettingsSheet] = useState<
    | "category"
    | "cover"
    | "series"
    | "people"
    | "location"
    | "audience"
    | "experience"
    | "captions"
    | null
  >(focusCover ? "cover" : null);
  const [visibility, setVisibility] = useState<
    "PUBLIC" | "FRIENDS" | "LINK_ONLY" | "WORLD_MEMBERS"
  >((initialPublication?.visibility || "PUBLIC") as "PUBLIC" | "FRIENDS" | "LINK_ONLY" | "WORLD_MEMBERS");
  const [allowDownload, setAllowDownload] = useState(Boolean(initialPublication?.allowDownload));
  const [experienceLocation, setExperienceLocation] = useState(initialPublication?.experienceLocation || "");
  const [series, setSeries] = useState<{ id: string; name: string } | null>(
    initialPublication?.series?.id ? { id: initialPublication.series.id, name: initialPublication.series.name || "Series" } : null,
  );
  const [seriesItems, setSeriesItems] = useState<
    { id: string; name: string }[]
  >([]);
  const [seriesName, setSeriesName] = useState("");
  const [taggedPeople, setTaggedPeople] = useState<TagPerson[]>(() => (initialPublication?.taggedPeople || []).map(person => ({ id: String(person.id || person._id), name: person.name || person.username || "", username: person.username, avatarUrl: person.avatarUrl })));
  const [peopleQuery, setPeopleQuery] = useState("");
  const [peopleResults, setPeopleResults] = useState<TagPerson[]>([]);
  const [chapters, setChapters] = useState<LocalChapter[]>(() => initialPublication ? hydrateSeenChapters(initialPublication) : []);
  const [editing, setEditing] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [draftId, setDraftId] = useState<string | null>(initialPublication ? String(initialPublication.id || initialPublication._id) : null);
  const publicationRef = useRef<EditableSeen | undefined>(initialPublication);
  const persistLock = useRef(false);
  const onBack = () => {
    if (persistLock.current) return;
    if (initialPublication) Alert.alert('Leave Seen editor?', 'Changes you have not saved will be discarded.', [{ text: 'Keep editing', style: 'cancel' }, { text: 'Leave', style: 'destructive', onPress: exitComposer }]);
    else exitComposer();
  };
  useEffect(() => { if (closeRequest) closeRequest.current = onBack; return () => { if (closeRequest) closeRequest.current = null; }; });
  const updating = Boolean(initialPublication && (initialPublication.publishedVersion || ["PUBLISHED", "CHANGES_REQUESTED"].includes(initialPublication.status || "")));
  const [step, setStep] = useState<"about" | "write" | "chapters" | "review">(initialPublication && !focusCover ? "review" : "about");
  const [aiOpen, setAiOpen] = useState(false);
  const [aiSessionId, setAiSessionId] = useState("");
  const maxChapters = seenMaxChapters(pricingMode);
  useEffect(() => { composerDisclosure.captions = initialPublication?.captionsEnabled !== false; composerDisclosure.aiLabel = Boolean(initialPublication?.tags?.includes("ai-assisted")); }, [initialPublication]);
  useEffect(() => { composerDisclosure.location = experienceLocation; }, [experienceLocation]);
  useEffect(() => { composerDisclosure.seriesName = series?.name || ""; }, [series]);

  useEffect(() => {
    api
      .listSeenCategories(accessToken)
      .then((result) => {
        if (result.categories.length)
          setCategories(result.categories.map((item) => item.name));
      })
      .catch(() => undefined);
    api
      .listMySeries(accessToken)
      .then((result) => setSeriesItems(result.items || []))
      .catch(() => undefined);
  }, [accessToken]);
  useEffect(() => {
    if (settingsSheet !== "people") return;
    let active = true;
    const timer = setTimeout(
      () =>
        api
          .listShareRecipients(peopleQuery, accessToken)
          .then((result) => {
            if (active)
              setPeopleResults(
                (result.people || []).map((person) => ({
                  id: person.id,
                  name:
                    person.displayName ||
                    person.name ||
                    person.username ||
                    "Member",
                  username: person.username || "",
                  avatarUrl: person.avatarUrl || person.avatar || "",
                  reason: person.reason || "",
                })),
              );
          })
          .catch(() => undefined),
      250,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [accessToken, peopleQuery, settingsSheet]);
  const active = chapters.find((chapter) => chapter.id === editing) || null;
  const updateChapter = (id: string, update: Partial<LocalChapter>) =>
    setChapters((items) =>
      items.map((item) => (item.id === id ? { ...item, ...update } : item)),
    );
  const togglePaidChapterPreview = (id: string) => {
    const chapter = chapters.find((item) => item.id === id);
    if (!chapter || pricingMode !== "ONE_TIME") return false;
    if (chapter.isPreview && chapters.filter((item) => item.isPreview).length <= 1) return false;
    updateChapter(id, { isPreview: !chapter.isPreview });
    return true;
  };
  const moveChapter = (index: number, direction: -1 | 1) =>
    setChapters((items) => {
      const target = index + direction;
      if (target < 0 || target >= items.length) return items;
      const next = [...items];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  const removeChapter = (id: string) =>
    Alert.alert(
      "Remove chapter?",
      "This removes the chapter and everything inside it.",
      [
        { text: "Keep", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () =>
            setChapters((items) => items.filter((item) => item.id !== id)),
        },
      ],
    );

  const pick = async (
    media: "images" | "videos",
    target: "cover" | "block",
    chapterId?: string,
  ) => {
    setError("");
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted)
      return setError("Photo library permission is required.");
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: [media],
      quality: 0.9,
      allowsEditing: media === "images",
    });
    if (result.canceled) return;
    const item = result.assets[0];
    const videoLimitMs = target === "cover" ? 15000 : seenChapterVideoLimitSeconds(pricingMode) * 1000;
    if (media === "videos" && item.duration && (item.duration > videoLimitMs || (target === "cover" && item.duration < 5000)))
      return setError(target === "cover" ? "Seen cover videos must be 5 to 15 seconds." : `${pricingMode === "ONE_TIME" ? "Paid Seen" : "Free Seen"} chapter videos must be ${videoLimitMs / 1000} seconds or shorter.`);
    const asset = {
      uri: item.uri,
      name:
        item.fileName ||
        `seen-${Date.now()}.${media === "videos" ? "mp4" : "jpg"}`,
      type: item.mimeType || (media === "videos" ? "video/mp4" : "image/jpeg"),
    };
    if (target === "cover") { setCover(asset); setSignatureCover(false); }
    else if (chapterId)
      setChapters((items) =>
        items.map((chapter) => {
          if (chapter.id !== chapterId) return chapter;
          if (chapter.blocks.length >= 6) {
            Alert.alert(
              "Chapter is full",
              "A chapter can contain up to six blocks.",
            );
            return chapter;
          }
          return {
            ...chapter,
            blocks: [
              ...chapter.blocks,
              { id: uid(media === "videos" ? "video" : "image"), type: media === "videos" ? "VIDEO" : "IMAGE", asset },
            ],
          };
        }),
      );
  };

  const validate = (items = chapters) => {
    if (!title.trim()) return "Give this Seen a title.";
    if (!items.length) return "Add at least one chapter.";
    const paidChapterProblem = paidSeenChapterError(pricingMode, items.length);
    if (paidChapterProblem) return paidChapterProblem;
    if (pricingMode === "ONE_TIME" && !items.some((chapter) => chapter.isPreview)) return "A Paid Seen must keep at least one free preview chapter.";
    if (pricingMode === "ONE_TIME" && priceStars < 10) return "A Paid Seen price must be at least 10 coins.";
    for (const [index, chapter] of items.entries()) {
      if (!chapter.title.trim()) return `Chapter ${index + 1} needs a name.`;
      if (!chapter.blocks.length)
        return `${chapter.title} needs at least one block.`;
      for (const block of chapter.blocks) {
        if (
          ["TEXT", "HIGHLIGHT", "KEY_POINT"].includes(block.type) &&
          !block.text?.trim()
        )
          return `${chapter.title} has an empty ${blockLabel[block.type].toLowerCase()} block.`;
        if (
          block.type === "LIST" &&
          !String(block.text || "")
            .split("\n")
            .filter((line) => line.trim()).length
        )
          return `${chapter.title} has an empty list.`;
        if (block.type === "POLL") {
          const meta = block.metadata as
            { question?: string; options?: string[] } | undefined;
          if (
            !meta?.question?.trim() ||
            (meta.options || []).filter((value) => value.trim()).length < 2
          )
            return `${chapter.title} needs a poll question and two answers.`;
        }
      }
    }
    return "";
  };

  const normalized = (blocks: LocalBlock[]): ChapterBlock[] =>
    blocks
      .filter(
        (block) =>
          (block.type !== "TEXT" || Boolean(block.text?.trim())) &&
          (!["IMAGE", "VIDEO", "AUDIO", "VOICE"].includes(block.type) ||
            block.media),
      )
      .map((block, order) => {
        if (block.type === "LIST") {
          const listItems = String(block.text || "")
            .split("\n")
            .map((item) => item.trim())
            .filter(Boolean);
          return {
            id: block.id,
            type: "LIST",
            order,
            text: listItems.join("\n"),
            metadata: { listItems },
          };
        }
        if (block.type === "POLL") {
          const meta = block.metadata as {
            question?: string;
            options?: string[];
            resultsVisibility?: string;
          };
          return {
            id: block.id,
            type: "POLL",
            order,
            metadata: {
              question: meta.question?.trim(),
              options: (meta.options || [])
                .map((item) => item.trim())
                .filter(Boolean),
              resultsVisibility: meta.resultsVisibility || "SUBSCRIBERS",
            },
          };
        }
        return { ...block, order, asset: undefined } as ChapterBlock;
      });

  const persist = async (shouldPublish: boolean) => {
    if (persistLock.current) return;
    const compactedChapters = compactLocalChapters(chapters);
    const problem = shouldPublish
      ? validate(compactedChapters)
      : !title.trim()
        ? "Add a title before saving this draft."
        : "";
    if (problem) return setError(problem);
    if (compactedChapters.length !== chapters.length || compactedChapters.some((chapter, index) => chapter.title !== chapters[index]?.title)) setChapters(compactedChapters);
    persistLock.current = true;
    setBusy(true);
    setError("");
    try {
      setProgress(draftId ? "Updating draft…" : "Creating draft…");
      const pricing = seenPricing(pricingMode, priceStars);
      const metadata = { title: title.trim(), summary: summary.trim(), category, visibility, allowDownload, captionsEnabled: composerDisclosure.captions, tags: [...(initialPublication?.tags || []).filter(tag => tag !== "ai-assisted"), ...(composerDisclosure.aiLabel ? ["ai-assisted"] : [])], experienceLocation: experienceLocation.trim(), taggedPeople: taggedPeople.map((person) => person.id), seriesId: series?.id || null, ownerWelcomeNote: pricingMode === "ONE_TIME" ? ownerWelcomeNote.trim() : "" };
      let id = draftId;
      if (!id) {
        const created = (await api.createSeenDraft({ ...metadata, pricing }, accessToken)).publication;
        id = created.id;
        setDraftId(id);
        publicationRef.current = created;
        if (aiSessionId) await api.linkAiSeenPublication(aiSessionId, id, accessToken);
      } else {
        let existing = (await api.getMyPublication(id, accessToken)).publication as EditableSeen;
        if (publicationRef.current?.statusVersion !== existing.statusVersion) throw new Error("This Seen changed in another session. Close and reopen the editor before saving.");
        if (["PUBLISHED", "PENDING_REVIEW"].includes(existing.status || "")) {
          await api.startSeenRevision(id, editVersion(existing.statusVersion), accessToken);
          existing = (await api.getMyPublication(id, accessToken)).publication as EditableSeen;
          publicationRef.current = existing;
        }
        const updated = await api.updateSeenDraft(id, editVersion(existing.statusVersion), { ...metadata, pricing }, accessToken);
        publicationRef.current = updated.publication;
      }
      if (!cover && initialPublication?.coverMedia && publicationRef.current?.coverMedia) { await api.removeSeenMedia(id, "cover", editVersion(publicationRef.current.statusVersion), accessToken); publicationRef.current = (await api.getMyPublication(id, accessToken)).publication; }
      if (cover && !cover.remote) {
        setProgress("Uploading cover…");
        const beforeCover = (await api.getMyPublication(id, accessToken)).publication;
        await api.uploadSeenCover(
          id,
          cover,
          requiredVersion(beforeCover.statusVersion),
          accessToken,
        );
      }
      if (pricingMode === "ONE_TIME" && !ownerWelcomeVoice && publicationRef.current?.introMedia) { const before = (await api.getMyPublication(id, accessToken)).publication; await api.removeSeenMedia(id, "intro", editVersion(before.statusVersion), accessToken); }
      if (pricingMode === "ONE_TIME" && ownerWelcomeVoice && !ownerWelcomeVoice.remote) {
        setProgress("Uploading voice hello…");
        const beforeIntro = (await api.getMyPublication(id, accessToken)).publication;
        await api.uploadSeenIntro(id, ownerWelcomeVoice, requiredVersion(beforeIntro.statusVersion), accessToken);
      }
      const current = await syncSeenChapters({ api, id, token: accessToken, chapters: compactedChapters, mode: pricingMode, normalize: normalized,
        onProgress: setProgress, onPublication: publication => { publicationRef.current = publication; },
        onSaved: (localId, saved, blocks) => setChapters(items => items.map(chapter => chapter.id === localId ? { ...chapter, stableChapterId: saved.stableChapterId || saved.id, blocks } : chapter)),
      });
      publicationRef.current = current;
      if (shouldPublish) {
        setProgress("Publishing…");
        const submitted = await (current.status === "CHANGES_REQUESTED" ? api.resubmitSeen : api.submitSeen)(
          id,
          requiredVersion(current.statusVersion),
          accessToken,
        );
        DeviceEventEmitter.emit("seen:published", submitted.publication);
        DeviceEventEmitter.emit("seen:updated", submitted.publication);
      }
      onPublished();
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : `Could not ${shouldPublish ? "publish" : "save"} this Seen.`,
      );
    } finally {
      persistLock.current = false;
      setBusy(false);
      setProgress("");
    }
  };
  const publish = () => persist(true);
  const saveForLater = () => persist(false);

  if (step === "about")
    return <><SeenAboutStep editingExisting={Boolean(initialPublication)} cover={cover} maxChapters={maxChapters} paid={pricingMode === "ONE_TIME"} signatureCover={signatureCover} summary={summary} title={title} onAi={() => setAiOpen(true)} onBack={onBack} onPickPhoto={() => pick("images", "cover")} onPickVideo={() => pick("videos", "cover")} onSignature={() => { setCover(null); setSignatureCover(true); }} onSummary={setSummary} onTitle={setTitle} onContinue={() => {
      if (!title.trim()) return setError("Give this Seen a title.");
      const first = chapters[0] || freshChapter(1, pricingMode);
      if (!chapters.length) setChapters([first]);
      setError(""); setStep("write"); setEditing(first.id);
    }} error={error} /><AiSeenGuide accessToken={accessToken} open={aiOpen} onClose={() => setAiOpen(false)} onComplete={({ chapters: generated, sessionId, title: generatedTitle, summary: generatedSummary }) => { setAiSessionId(sessionId); setTitle(generatedTitle); setSummary(generatedSummary); setCover(generated[0]?.asset || null); setSignatureCover(false); setChapters(generated.map((item, index) => ({ id: uid("chapter"), title: item.title || `Chapter ${index + 1}`, blocks: [{ id: uid("image"), type: "IMAGE", asset: item.asset, metadata: { label: item.caption, aiGeneratedCaption: true } }, { id: uid("text"), type: "TEXT", text: item.text }], isPreview: pricingMode === "FREE" || index === 0 }))); setAiOpen(false); }} /></>;

  if (active)
    return (
      <ChapterEditor
        accessToken={accessToken}
        chapter={active}
        index={chapters.findIndex((item) => item.id === active.id)}
        max={maxChapters}
        total={chapters.length}
        paid={pricingMode === "ONE_TIME"}
        onBack={() => { setEditing(null); setStep(step === "chapters" ? "chapters" : step === "review" ? "review" : "about"); }}
        onDone={() => { setChapters((items) => compactLocalChapters(items)); setEditing(null); setStep("review"); }}
        onPrevious={() => {
          const index = chapters.findIndex((item) => item.id === active.id);
          if (index > 0) setEditing(chapters[index - 1].id);
        }}
        onNext={() => {
          const index = chapters.findIndex((item) => item.id === active.id);
          if (index < chapters.length - 1) return setEditing(chapters[index + 1].id);
          if (chapters.length >= maxChapters) { setEditing(null); setStep("review"); return; }
          const next = freshChapter(chapters.length + 1, pricingMode);
          setChapters((items) => [...items, next]); setEditing(next.id);
        }}
        onPreview={() => { setEditing(null); setPreviewing(true); }}
        onChange={(next) => updateChapter(active.id, next)}
        onPickPhoto={() => pick("images", "block", active.id)}
        onPickVideo={() => pick("videos", "block", active.id)}
        onTogglePaidAccess={() => togglePaidChapterPreview(active.id)}
      />
    );
  if (previewing)
    return (
      <SeenPreview
        cover={cover}
        title={title}
        summary={summary}
        chapters={chapters}
        pricingMode={pricingMode}
        onBack={() => { setPreviewing(false); setStep("review"); }}
      />
    );
  if (step === "chapters" && pricingMode === "ONE_TIME")
    return <PaidChaptersStep chapters={chapters} max={maxChapters} title={title} onAdd={() => { const next = freshChapter(chapters.length + 1, pricingMode); setChapters((items) => [...items, next]); setEditing(next.id); }} onBack={() => setStep("about")} onContinue={() => setStep("review")} onEdit={setEditing} onToggleChapterAccess={togglePaidChapterPreview} />;
  if (step === "review")
    return <><SeenReviewStep initialCaptions={initialPublication?.captionsEnabled !== false} initialAiLabel={Boolean(initialPublication?.tags?.includes('ai-assisted'))} updating={updating} editingExisting={Boolean(initialPublication)} onRemoveChapter={removeChapter} onMoveChapter={(id, offset) => setChapters(items => { const next = [...items], index = next.findIndex(chapter => chapter.id === id), target = index + offset; if (index >= 0 && target >= 0 && target < next.length) [next[index], next[target]] = [next[target], next[index]]; return next; })} allowDownload={allowDownload} busy={busy} category={category} chapters={chapters} cover={cover} error={error} ownerWelcomeNote={ownerWelcomeNote} ownerWelcomeVoice={ownerWelcomeVoice} paid={pricingMode === "ONE_TIME"} priceStars={priceStars} progress={progress} summary={summary} title={title} visibility={visibility} onAddChapter={() => { const next = freshChapter(chapters.length + 1, pricingMode); setChapters((items) => [...items, next]); setEditing(next.id); }} onBack={() => { if (pricingMode === "ONE_TIME") { setStep("chapters"); return; } const last = chapters[chapters.length - 1]; if (last) { setStep("write"); setEditing(last.id); } else setStep("about"); }} onEditAbout={() => setStep("about")} onEditChapter={setEditing} onOwnerWelcomeNote={setOwnerWelcomeNote} onOwnerWelcomeVoice={setOwnerWelcomeVoice} onPreview={() => setPreviewing(true)} onPriceStars={setPriceStars} onPublish={publish} onSave={saveForLater} onSetting={setSettingsSheet} onToggleChapterAccess={togglePaidChapterPreview} onToggleDownload={() => setAllowDownload((value) => !value)} /><ComposerSettingsSheet accessToken={accessToken} categories={categories} category={category} cover={cover} peopleQuery={peopleQuery} peopleResults={peopleResults} selectedPeople={taggedPeople} series={series} seriesItems={seriesItems} seriesName={seriesName} sheet={settingsSheet} value={experienceLocation} visibility={visibility} onClose={() => setSettingsSheet(null)} onCreateSeries={async () => { if (!seriesName.trim()) return; const created = (await api.createSeries(seriesName.trim(), accessToken)).series; setSeriesItems((items) => [...items, created]); setSeries(created); setSeriesName(""); setSettingsSheet(null); }} onCover={() => { setSettingsSheet(null); pick("images", "cover"); }} onPeopleQuery={setPeopleQuery} onSelectCategory={(value) => { setCategory(value); setSettingsSheet(null); }} onSelectLocation={(value) => { setExperienceLocation(value); setSettingsSheet(null); }} onSelectPerson={(person) => setTaggedPeople((items) => items.some((item) => item.id === person.id) ? items.filter((item) => item.id !== person.id) : [...items, person])} onSelectSeries={(value) => { setSeries(value); setSettingsSheet(null); }} onSeriesName={setSeriesName} onVisibility={(value) => { setVisibility(value); setSettingsSheet(null); }} /></>;
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={s.screen}
    >
      <View style={s.header}>
        <Pressable disabled={busy} onPress={onBack} style={s.composeBack}>
          <Ionicons
            color="rgba(255,255,255,.72)"
            name="chevron-back"
            size={22}
          />
        </Pressable>
        <View style={s.headerCopy}>
          <Text style={s.headerTitle}>New {pricingMode === "ONE_TIME" ? "Paid " : ""}Seen</Text>
          <Text style={s.headerSub}>
            Seen — a post made of chapters. People walk it like a small story.
          </Text>
        </View>
        <Pressable disabled={busy} onPress={saveForLater} style={s.saveLater}>
          <Ionicons color={colors.blue} name="save-outline" size={14} />
          <Text style={s.saveLaterText}>Save for later</Text>
        </Pressable>
      </View>
      <ScrollView
        contentContainerStyle={s.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {cover ? (
          <View style={s.cover}>
            {cover.type.startsWith("image/") ? (
              <Image
                source={{ uri: cover.uri }}
                style={StyleSheet.absoluteFill}
              />
            ) : (
              <View style={s.video}>
                <Ionicons color={colors.blue} name="videocam" size={34} />
                <Text style={s.muted}>{cover.name}</Text>
              </View>
            )}
            <LinearGradient
              colors={["transparent", "rgba(5,7,10,.82)"]}
              style={StyleSheet.absoluteFill}
            />
            <Pressable onPress={() => setCover(null)} style={s.removeCover}>
              <Ionicons color="#fff" name="close" size={16} />
            </Pressable>
          </View>
        ) : (
          <View style={s.mediaRow}>
            <MediaButton
              icon="videocam-outline"
              label="Video · 0:15"
              onPress={() => pick("videos", "cover")}
            />
            <MediaButton
              icon="videocam-outline"
              label="Video · 0:30"
              onPress={() => pick("videos", "cover")}
            />
            <MediaButton
              icon="image-outline"
              label="Photo"
              onPress={() => pick("images", "cover")}
            />
          </View>
        )}
        <TextInput
          maxLength={120}
          onChangeText={setTitle}
          placeholder="Title — e.g. ‘A quiet morning’"
          placeholderTextColor={colors.faint}
          style={s.titleInput}
          value={title}
        />
        <TextInput
          maxLength={300}
          multiline
          onChangeText={setSummary}
          placeholder="About this Seen — what happens inside, honestly"
          placeholderTextColor={colors.faint}
          style={s.summaryInput}
          textAlignVertical="top"
          value={summary}
        />
        <View style={s.sectionHead}>
          <Text style={s.label}>CHAPTERS</Text>
          <Text style={s.mini}>{chapters.length}/5 · up to 6 blocks each</Text>
        </View>
        <Text style={s.help}>
          Open a chapter to write its story and add photos, markers, key points,
          lists, or a poll.
        </Text>
        <View style={s.chapterList}>
          {chapters.map((chapter, index) => {
            const storyText =
              chapter.blocks
                .find((block) => block.type === "TEXT")
                ?.text?.trim() || "";
            return (
              <View key={chapter.id} style={s.chapterCard}>
                <View style={s.chapterNumber}>
                  <Text style={s.chapterNumberText}>{index + 1}</Text>
                </View>
                <View style={s.chapterCopy}>
                  {pricingMode === "ONE_TIME" ? <Pressable onPress={() => { if (!togglePaidChapterPreview(chapter.id)) Alert.alert("Preview required", "A Paid Seen must keep at least one free preview chapter."); }} style={s.chapterAccess}><Ionicons color={chapter.isPreview ? colors.blue : colors.faint} name={chapter.isPreview ? "eye-outline" : "lock-closed-outline"} size={11} /><Text style={[s.chapterAccessText, chapter.isPreview && s.chapterAccessPreview]}>{chapter.isPreview ? "FREE PREVIEW" : "LOCKED"}</Text></Pressable> : null}
                  <TextInput
                    maxLength={120}
                    onChangeText={(value) =>
                      updateChapter(chapter.id, { title: value })
                    }
                    placeholder="Chapter name"
                    placeholderTextColor={colors.faint}
                    style={s.chapterTitleInput}
                    value={chapter.title}
                  />
                  {storyText ? (
                    <Text numberOfLines={1} style={s.chapterMeta}>
                      {storyText}
                    </Text>
                  ) : null}
                  <Pressable onPress={() => setEditing(chapter.id)}>
                    <Text style={s.editStory}>
                      {storyText
                        ? "Edit the story  ›"
                        : "＋ Write the story  ›"}
                    </Text>
                  </Pressable>
                </View>
                <Pressable
                  onPress={() => removeChapter(chapter.id)}
                  hitSlop={10}
                >
                  <Ionicons color={colors.faint} name="close" size={17} />
                </Pressable>
              </View>
            );
          })}
          {chapters.length < 5 ? (
            <Pressable
              onPress={() => {
                const chapter = freshChapter(chapters.length + 1, pricingMode);
                setChapters((items) => [...items, chapter]);
              }}
              style={s.addChapter}
            >
              <Text style={s.addChapterText}>
                ＋{" "}
                {chapters.length
                  ? "Add chapter"
                  : "Chapter 1 — where it starts"}
              </Text>
            </Pressable>
          ) : null}
        </View>
        {pricingMode === "ONE_TIME" ? <View style={s.priceCard}><View style={s.priceHead}><View><Text style={s.priceTitle}>One-time price</Text><Text style={s.priceHelp}>Owners keep this Seen forever</Text></View><Text style={s.priceValue}>◉ {priceStars}</Text></View><View style={s.pricePresets}>{[90, 190, 290, 490].map((amount) => <Pressable key={amount} onPress={() => setPriceStars(amount)} style={[s.pricePreset, priceStars === amount && s.pricePresetOn]}><Text style={[s.pricePresetText, priceStars === amount && s.pricePresetTextOn]}>◉ {amount}</Text></Pressable>)}</View><TextInput keyboardType="number-pad" maxLength={5} onChangeText={(value) => setPriceStars(Math.max(10, Math.round(Number(value) || 10)))} placeholder="Custom price" placeholderTextColor={colors.faint} style={s.priceInput} value={String(priceStars)} /></View> : null}
        <View style={s.settingsList}>
          <ComposeSetting
            icon="pricetag-outline"
            label="Category"
            onPress={() => setSettingsSheet("category")}
            value={category || "—"}
          />
          <ComposeSetting
            icon="image-outline"
            label="Cover"
            onPress={() => setSettingsSheet("cover")}
            value={cover ? "Added" : "Add"}
          />
          <ComposeSetting
            icon="grid-outline"
            label="Series"
            onPress={() => setSettingsSheet("series")}
            value={series?.name || "None"}
          />
          <ComposeSetting
            icon="people-outline"
            label="Tag people"
            onPress={() => setSettingsSheet("people")}
            value={
              taggedPeople.length ? `${taggedPeople.length} tagged` : "None"
            }
          />
          <ComposeSetting
            icon="location-outline"
            label="Location"
            onPress={() => setSettingsSheet("location")}
            value={experienceLocation || "Add"}
          />
          <ComposeSetting
            icon={
              visibility === "LINK_ONLY"
                ? "link-outline"
                : visibility === "FRIENDS"
                  ? "people-outline"
                  : "globe-outline"
            }
            label="Audience"
            onPress={() => setSettingsSheet("audience")}
            value={
              visibility === "PUBLIC"
                ? "Everyone"
                : visibility === "FRIENDS"
                  ? "Friends"
                  : visibility === "WORLD_MEMBERS" ? "World members" : "Anyone with link"
            }
          />
          <ComposeSetting
            icon="download-outline"
            label="Allow download"
            onPress={() => setAllowDownload((value) => !value)}
            toggle
            value={allowDownload ? "On" : "Off"}
          />
          <ComposeSetting
            icon="film-outline"
            label="Part of an Experience"
            onPress={() => setSettingsSheet("experience")}
            value="None"
          />
        </View>
        {error ? <Text style={s.error}>{error}</Text> : null}
        {progress ? <Text style={s.progress}>{progress}</Text> : null}
        <Pressable
          disabled={busy}
          onPress={publish}
          style={[s.publish, busy && s.disabled]}
        >
          <LinearGradient
            colors={["#A9D4FF", "#77B4F0"]}
            style={s.publishInner}
          >
            {busy ? (
              <ActivityIndicator color="#07101A" />
            ) : (
              <Text style={s.publishText}>Publish</Text>
            )}
          </LinearGradient>
        </Pressable>
        <Pressable disabled={busy} onPress={onBack} style={s.cancel}>
          <Text style={s.cancelText}>Cancel</Text>
        </Pressable>
      </ScrollView>
      <ComposerSettingsSheet
        accessToken={accessToken}
        categories={categories}
        category={category}
        cover={cover}
        peopleQuery={peopleQuery}
        peopleResults={peopleResults}
        selectedPeople={taggedPeople}
        series={series}
        seriesItems={seriesItems}
        seriesName={seriesName}
        sheet={settingsSheet}
        value={experienceLocation}
        visibility={visibility}
        onClose={() => setSettingsSheet(null)}
        onCreateSeries={async () => {
          if (!seriesName.trim()) return;
          const created = (
            await api.createSeries(seriesName.trim(), accessToken)
          ).series;
          setSeriesItems((items) => [...items, created]);
          setSeries(created);
          setSeriesName("");
          setSettingsSheet(null);
        }}
        onCover={() => {
          setSettingsSheet(null);
          pick("images", "cover");
        }}
        onPeopleQuery={setPeopleQuery}
        onSelectCategory={(value) => {
          setCategory(value);
          setSettingsSheet(null);
        }}
        onSelectLocation={(value) => {
          setExperienceLocation(value);
          setSettingsSheet(null);
        }}
        onSelectPerson={(person) =>
          setTaggedPeople((items) =>
            items.some((item) => item.id === person.id)
              ? items.filter((item) => item.id !== person.id)
              : [...items, person],
          )
        }
        onSelectSeries={(value) => {
          setSeries(value);
          setSettingsSheet(null);
        }}
        onSeriesName={setSeriesName}
        onVisibility={(value) => {
          setVisibility(value);
          setSettingsSheet(null);
        }}
      />
    </KeyboardAvoidingView>
  );
}

function FlowHeader({ onBack, subtitle, title, action }: { onBack: () => void; subtitle: string; title: string; action?: ReactNode }) {
  return <View style={s.flowHeader}><Pressable onPress={onBack} style={s.flowBack}><Ionicons color={colors.text} name="chevron-back" size={23} /></Pressable><View style={s.flowHeaderCopy}><Text style={s.flowTitle}>{title}</Text><Text numberOfLines={1} style={s.flowSubtitle}>{subtitle}</Text></View>{action}</View>;
}

function SeenAboutStep({ editingExisting = false, cover, error, maxChapters, paid, signatureCover, summary, title, onAi, onBack, onContinue, onPickPhoto, onPickVideo, onSignature, onSummary, onTitle }: { editingExisting?: boolean; cover: Asset | null; error: string; maxChapters: number; paid: boolean; signatureCover: boolean; summary: string; title: string; onAi: () => void; onBack: () => void; onContinue: () => void; onPickPhoto: () => void; onPickVideo: () => void; onSignature: () => void; onSummary: (value: string) => void; onTitle: (value: string) => void }) {
  if (paid) return <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={s.flowScreen}>
    <FlowHeader onBack={onBack} title={editingExisting ? "Edit paid Seen" : "New paid Seen"} subtitle="A path you’ve walked — told in chapters" />
    <View style={s.paidStepTrack}><View style={[s.paidStepBar, s.paidStepBarOn]} /><View style={s.paidStepBar} /><View style={s.paidStepBar} /></View>
    <ScrollView contentContainerStyle={s.paidAboutBody} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <Pressable onPress={onAi} style={s.aiEntry}><View style={s.aiIcon}><SeenEye color={colors.blue} size={19} /></View><View style={{ flex: 1 }}><Text style={s.aiTitle}>Create from photos</Text><Text style={s.aiCopy}>Tell what happened — AI writes it up</Text></View><Ionicons color={colors.faint} name="chevron-forward" size={14} /></Pressable>
      <Pressable accessibilityLabel="Add a cover" onPress={onPickPhoto} style={s.paidCover}>
        {cover?.type.startsWith("image/") ? <Image source={{ uri: cover.uri }} style={StyleSheet.absoluteFill} /> : cover ? <View style={s.video}><Ionicons color={colors.blue} name="videocam" size={30} /><Text numberOfLines={1} style={s.muted}>{cover.name}</Text></View> : signatureCover && title.trim() ? <LinearGradient colors={["#1A2A3D", "#0D141E"]} style={s.signatureCover}><SeenEye color={colors.blue} size={22} /><Text numberOfLines={3} style={s.signatureTitle}>{title.trim()}</Text></LinearGradient> : <View style={s.coverPrompt}><Ionicons color={colors.blue} name="image-outline" size={25} /><Text style={s.paidCoverTitle}>Add a cover</Text><Text style={s.paidCoverCopy}>the first thing buyers see</Text></View>}
      </Pressable>
      <Pressable disabled={!title.trim()} onPress={onSignature} style={s.signatureAction}><Ionicons color={signatureCover ? colors.blue : title.trim() ? colors.muted : colors.faint} name={signatureCover ? "checkmark-circle-outline" : "refresh-outline"} size={14} /><Text style={[s.signatureActionText, signatureCover && s.signatureActionTextOn, !title.trim() && s.disabledText]}>{signatureCover ? "signature cover selected" : "or a signature cover from the title"}</Text></Pressable>
      <TextInput maxLength={80} onChangeText={onTitle} placeholder={'Title — e.g. “Moving to Dubai”'} placeholderTextColor={colors.faint} style={s.paidTitleInput} value={title} />
      <View style={s.aboutDivider} />
      <TextInput maxLength={220} multiline onChangeText={onSummary} placeholder={'The path — from where to where. “From office job to my own studio”'} placeholderTextColor={colors.faint} style={s.paidPathInput} textAlignVertical="top" value={summary} />
      {error ? <Text style={s.error}>{error}</Text> : null}
    </ScrollView>
    <View style={s.flowFooter}><Pressable disabled={!title.trim()} onPress={onContinue} style={[s.continueButton, !title.trim() && s.disabled]}><Text style={s.continueText}>Continue</Text></Pressable></View>
  </KeyboardAvoidingView>;
  return <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={s.flowScreen}>
    <FlowHeader onBack={onBack} title={editingExisting ? "Edit Seen" : paid ? "New Paid Seen" : "New Seen"} subtitle={paid ? `A deeper story told in up to ${maxChapters} chapters` : "A short story told in up to 5 chapters"} />
    <ScrollView contentContainerStyle={s.aboutBody} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <Pressable onPress={onAi} style={s.aiEntry}><View style={s.aiIcon}><SeenEye color={colors.blue} size={19} /></View><View style={{ flex: 1 }}><Text style={s.aiTitle}>Create from photos</Text><Text style={s.aiCopy}>Tell what happened — AI writes it up</Text></View><Ionicons color={colors.faint} name="chevron-forward" size={14} /></Pressable>
      <View style={s.feedPreview}><View style={s.previewByline}><View style={s.avatar}><Text style={s.avatarText}>M</Text></View><Text style={s.handle}>@max</Text><Text style={s.now}>now</Text><Text style={s.feedLabel}>FEED PREVIEW</Text></View><View style={s.previewRow}><Pressable onPress={onPickPhoto} style={[s.aboutCover, !cover && s.aboutCoverEmpty]}>{cover?.type.startsWith("image/") ? <Image source={{ uri: cover.uri }} style={StyleSheet.absoluteFill} /> : cover ? <View style={s.video}><Ionicons color={colors.blue} name="videocam" size={28} /><Text numberOfLines={1} style={s.muted}>{cover.name}</Text></View> : <View style={s.coverPrompt}><Ionicons color={colors.blue} name="add-circle-outline" size={21} /><Text style={s.coverPromptTitle}>Add cover</Text><Text style={s.coverPromptCopy}>photo or video · optional</Text></View>}</Pressable><View style={s.feedCopy}><Text style={[s.feedTitle, !title.trim() && s.feedPlaceholder]}>{title.trim() || "Your title"}</Text><Text style={s.feedMeta}>up to {maxChapters} chapters{paid ? " · 190 coins" : ""}</Text>{summary ? <Text numberOfLines={4} style={s.feedSummary}>{summary}</Text> : null}</View></View></View>
      {!paid ? <Pressable onPress={onPickVideo} style={s.videoNudge}><Ionicons color={colors.blue} name="play" size={12} /><Text style={s.videoNudgeText}><Text style={{ fontWeight: "900" }}>Add a video cover</Text> · 5–15 sec, it plays in the feed</Text></Pressable> : null}
      <TextInput maxLength={80} onChangeText={onTitle} placeholder="Give it a title" placeholderTextColor={colors.faint} style={s.aboutTitle} value={title} />
      <View style={s.aboutDivider} />
      <TextInput maxLength={220} multiline onChangeText={onSummary} placeholder="What’s it about? A line or two — optional" placeholderTextColor={colors.faint} style={s.aboutSummary} textAlignVertical="top" value={summary} />
      {error ? <Text style={s.error}>{error}</Text> : null}
    </ScrollView>
    <View style={s.flowFooter}><Pressable disabled={!title.trim()} onPress={onContinue} style={[s.continueButton, !title.trim() && s.disabled]}><Text style={s.continueText}>Continue</Text></Pressable></View>
  </KeyboardAvoidingView>;
}

type AiPrepared = { asset: Asset; caption: string; text: string; title: string };

function AiSeenGuide({ accessToken, open, onClose, onComplete }: { accessToken: string; open: boolean; onClose: () => void; onComplete: (value: { chapters: AiPrepared[]; sessionId: string; summary: string; title: string }) => void }) {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [prepared, setPrepared] = useState<AiPrepared[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const reset = () => { setAssets([]); setIndex(0); setAnswer(""); setSessionId(""); setPrepared([]); setError(""); };
  const close = () => { if (busy) return; reset(); onClose(); };
  const choose = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return setError("Photo library permission is required.");
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsMultipleSelection: true, selectionLimit: 5, quality: .9 });
    if (result.canceled) return;
    setAssets(result.assets.slice(0, 5).map((item, photoIndex) => ({ uri: item.uri, name: item.fileName || `seen-photo-${photoIndex + 1}.jpg`, type: item.mimeType || "image/jpeg" })));
    setIndex(0); setPrepared([]); setAnswer(""); setError("");
  };
  const begin = async () => { if (!assets.length) return choose(); setBusy(true); setError(""); try { const result = await api.startAiSeen(accessToken); setSessionId(result.sessionId); } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not start AI Seen."); } finally { setBusy(false); } };
  const generate = async () => {
    if (!answer.trim()) return setError("Tell us what happened in this moment.");
    setBusy(true); setError("");
    try {
      const result = await api.generateAiSeenChapter(sessionId, answer.trim(), false, accessToken);
      const next = [...prepared, { asset: assets[index], caption: result.caption, text: result.text, title: result.heading }];
      if (index >= assets.length - 1) {
        const title = next.map((item) => item.title).slice(0, 2).join(" — ").slice(0, 80) || "My Seen";
        onComplete({ chapters: next, sessionId, title, summary: next.map((item) => item.text).join(" ").slice(0, 220) });
        reset();
      } else { setPrepared(next); setIndex((value) => value + 1); setAnswer(""); }
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not prepare this chapter."); } finally { setBusy(false); }
  };
  return <Modal animationType="slide" onRequestClose={close} visible={open}><SafeAreaView style={s.aiScreen}><FlowHeader onBack={close} title="Create from photos" subtitle="AI uses only what you tell it — review everything" />
    {!sessionId ? <View style={s.aiGuideBody}><Text style={s.aiGuideTitle}>Choose the moments</Text><Text style={s.aiGuideCopy}>Add up to five photos. The guide asks about them; it never invents what happened.</Text><Pressable onPress={choose} style={s.aiPhotoPicker}>{assets.length ? <View style={s.aiPhotoGrid}>{assets.map((asset) => <Image key={asset.uri} source={{ uri: asset.uri }} style={s.aiThumb} />)}</View> : <><Ionicons color={colors.blue} name="add" size={28} /><Text style={s.aiPickerText}>Add photos</Text></>}</Pressable>{error ? <Text style={s.error}>{error}</Text> : null}<Pressable disabled={busy || !assets.length} onPress={begin} style={[s.continueButton, (!assets.length || busy) && s.disabled]}>{busy ? <ActivityIndicator color="#07101A" /> : <Text style={s.continueText}>Tell the story</Text>}</Pressable></View>
      : <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={s.aiGuideBody}><Image source={{ uri: assets[index].uri }} style={s.aiQuestionPhoto} /><Text style={s.aiPhotoCount}>{index + 1} / {assets.length}</Text><Text style={s.aiGuideTitle}>What happened in this moment?</Text><Text style={s.aiGuideCopy}>Use your own words. Nothing is published without you.</Text><TextInput autoFocus maxLength={4000} multiline onChangeText={setAnswer} placeholder="Type what happened…" placeholderTextColor={colors.faint} style={s.aiAnswer} value={answer} />{error ? <Text style={s.error}>{error}</Text> : null}<Pressable disabled={busy || !answer.trim()} onPress={generate} style={[s.continueButton, (!answer.trim() || busy) && s.disabled]}>{busy ? <ActivityIndicator color="#07101A" /> : <Text style={s.continueText}>{index === assets.length - 1 ? "Use chapters" : "Create chapter"}</Text>}</Pressable></KeyboardAvoidingView>}
  </SafeAreaView></Modal>;
}

function OwnerVoiceHello({ asset, onChange }: { asset: Asset | null; onChange: (value: Asset | null) => void }) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder, 250);
  const [error, setError] = useState("");
  const start = async () => {
    setError("");
    const permission = await AudioModule.requestRecordingPermissionsAsync();
    if (!permission.granted) return setError("Microphone permission is required.");
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
  };
  const stop = async () => {
    const durationSeconds = Math.max(1, Math.round(recorderState.durationMillis / 1000));
    await recorder.stop();
    if (!recorder.uri) return setError("The voice hello could not be saved.");
    onChange({ uri: recorder.uri, name: `owner-welcome-${Date.now()}.m4a`, type: "audio/mp4", durationSeconds });
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
  };
  if (asset) return <OwnerVoicePreview asset={asset} onRemove={() => onChange(null)} />;
  return <View>{recorderState.isRecording ? <Pressable onPress={stop} style={s.ownerVoiceRecording}><View style={s.ownerVoiceStop} /><Text style={s.ownerVoiceRecordingText}>Recording · {Math.floor(recorderState.durationMillis / 1000)}s · tap to finish</Text></Pressable> : <Pressable onPress={start} style={s.ownerVoiceAdd}><Ionicons color={colors.blue} name="mic-outline" size={15} /><Text style={s.ownerVoiceAddText}>Add a voice hello</Text></Pressable>}{error ? <Text style={s.sheetError}>{error}</Text> : null}</View>;
}

function OwnerVoicePreview({ asset, onRemove }: { asset: Asset; onRemove: () => void }) {
  const player = useAudioPlayer(asset.uri);
  const status = useAudioPlayerStatus(player);
  const seconds = asset.durationSeconds || status.duration || 0;
  return <View style={s.ownerVoicePreview}><Pressable onPress={() => status.playing ? player.pause() : player.play()}><Ionicons color={colors.blue} name={status.playing ? "pause" : "play"} size={15} /></Pressable><Text style={s.ownerVoiceDuration}>{Math.floor(seconds / 60)}:{String(Math.floor(seconds) % 60).padStart(2, "0")}</Text><View style={s.ownerVoiceWave}>{Array.from({ length: 14 }, (_, index) => <View key={index} style={[s.ownerVoiceBar, { height: 5 + (index * 5) % 12 }]} />)}</View><Pressable onPress={onRemove}><Text style={s.ownerVoiceRemove}>Remove</Text></Pressable></View>;
}

function PaidChaptersStep({ chapters, max, title, onAdd, onBack, onContinue, onEdit, onToggleChapterAccess }: { chapters: LocalChapter[]; max: number; title: string; onAdd: () => void; onBack: () => void; onContinue: () => void; onEdit: (id: string) => void; onToggleChapterAccess: (id: string) => boolean }) {
  return <View style={s.flowScreen}>
    <FlowHeader onBack={onBack} title="Chapters" subtitle={title} />
    <View style={s.paidStepTrack}><View style={[s.paidStepBar, s.paidStepBarOn]} /><View style={[s.paidStepBar, s.paidStepBarOn]} /><View style={s.paidStepBar} /></View>
    <ScrollView contentContainerStyle={s.paidChaptersBody} showsVerticalScrollIndicator={false}>
      <Text style={s.paidChaptersIntro}>Each chapter is one step of the path. Write it, add photos, a voice note — the same way people will read it.</Text>
      <ScrollView horizontal contentContainerStyle={s.pageStrip} showsHorizontalScrollIndicator={false}>{chapters.map((chapter, index) => <Pressable key={chapter.id} onPress={() => onEdit(chapter.id)} style={s.pageCard}><Text style={s.pagePlus}>{String(index + 1).padStart(2, "0")}</Text><Text numberOfLines={3} style={s.pageTitle}>{chapter.title.trim() || `Chapter ${index + 1}`}</Text><Pressable onPress={(event) => { event.stopPropagation(); if (!onToggleChapterAccess(chapter.id)) Alert.alert("Preview required", "A Paid Seen must keep at least one free preview chapter."); }} style={[s.reviewAccessPill, chapter.isPreview && s.reviewAccessPreview]}><Ionicons color={chapter.isPreview ? "#70D49E" : colors.faint} name={chapter.isPreview ? "eye-outline" : "lock-closed-outline"} size={10} /><Text style={[s.reviewAccessText, chapter.isPreview && s.reviewAccessTextPreview]}>{chapter.isPreview ? "Preview" : "Locked"}</Text></Pressable></Pressable>)}{chapters.length < max ? <Pressable onPress={onAdd} style={s.pageCard}><Text style={s.addPagePlus}>＋</Text><Text style={s.addPageText}>Chapter {chapters.length + 1}</Text></Pressable> : null}</ScrollView>
      <Text style={s.paidChapterCount}>{chapters.length}/{max} · you can add chapters after publishing — buyers get them free</Text>
      <Pressable onPress={onContinue} style={s.continueButton}><Text style={s.continueText}>Continue</Text></Pressable>
    </ScrollView>
  </View>;
}

function SeenReviewStep({ initialCaptions = true, initialAiLabel = false, updating = false, editingExisting = false, onRemoveChapter, onMoveChapter, allowDownload, busy, category, chapters, cover, error, ownerWelcomeNote, ownerWelcomeVoice, paid, priceStars, progress, summary, title, visibility, onAddChapter, onBack, onEditAbout, onEditChapter, onOwnerWelcomeNote, onOwnerWelcomeVoice, onPreview, onPriceStars, onPublish, onSave, onSetting, onToggleChapterAccess, onToggleDownload }: { initialCaptions?: boolean; initialAiLabel?: boolean; updating?: boolean; editingExisting?: boolean; onRemoveChapter: (id: string) => void; onMoveChapter: (id: string, offset: number) => void; allowDownload: boolean; busy: boolean; category: string; chapters: LocalChapter[]; cover: Asset | null; error: string; ownerWelcomeNote: string; ownerWelcomeVoice: Asset | null; paid: boolean; priceStars: number; progress: string; summary: string; title: string; visibility: string; onAddChapter: () => void; onBack: () => void; onEditAbout: () => void; onEditChapter: (id: string) => void; onOwnerWelcomeNote: (value: string) => void; onOwnerWelcomeVoice: (value: Asset | null) => void; onPreview: () => void; onPriceStars: (value: number) => void; onPublish: () => void; onSave: () => void; onSetting: (value: "category" | "cover" | "series" | "people" | "location" | "audience" | "experience") => void; onToggleChapterAccess: (id: string) => boolean; onToggleDownload: () => void }) {
  const [captions, setCaptions] = useState(initialCaptions);
  const [aiLabel, setAiLabel] = useState(initialAiLabel);
  const [disclosureOpen, setDisclosureOpen] = useState(false);
  const toggleCaptions = () => setCaptions((value) => { composerDisclosure.captions = !value; return !value; });
  const toggleAiLabel = () => setAiLabel((value) => { composerDisclosure.aiLabel = !value; return !value; });
  const editControls = editingExisting ? <View>{chapters.map((chapter, index) => <View key={chapter.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 }}><Text style={{ color: colors.text, flex: 1 }}>{chapter.title || `Chapter ${index + 1}`}</Text><Pressable disabled={busy || index === 0} accessibilityLabel={`Move chapter ${index + 1} up`} onPress={() => onMoveChapter(chapter.id, -1)}><Ionicons name="arrow-up" color={colors.blue} size={18} /></Pressable><Pressable disabled={busy || index === chapters.length - 1} accessibilityLabel={`Move chapter ${index + 1} down`} onPress={() => onMoveChapter(chapter.id, 1)}><Ionicons name="arrow-down" color={colors.blue} size={18} /></Pressable><Pressable disabled={busy} accessibilityLabel={`Remove chapter ${index + 1}`} onPress={() => onRemoveChapter(chapter.id)}><Ionicons name="trash-outline" color={colors.muted} size={18} /></Pressable></View>)}</View> : null;
  if (paid) return <><View style={s.flowScreen}>
    <FlowHeader onBack={onBack} title="Price & publish" subtitle={title} action={<Pressable onPress={onPreview} style={s.buyerViewPill}><SeenEye color={colors.muted} size={12} /><Text style={s.buyerViewText}>Buyer view</Text></Pressable>} />
    <View style={s.paidStepTrack}><View style={[s.paidStepBar, s.paidStepBarOn]} /><View style={[s.paidStepBar, s.paidStepBarOn]} /><View style={[s.paidStepBar, s.paidStepBarOn]} /></View>
    <ScrollView contentContainerStyle={s.paidPublishBody} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <Pressable onPress={onEditAbout} style={s.paidPublishHero}><View style={s.paidPublishCover}>{cover?.type.startsWith("image/") ? <Image source={{ uri: cover.uri }} style={StyleSheet.absoluteFill} /> : <LinearGradient colors={["#1A2A3D", "#0D141E"]} style={StyleSheet.absoluteFill}><Text numberOfLines={2} style={s.paidPublishSignature}>{title}</Text></LinearGradient>}</View><View style={s.paidPublishCopy}><Text numberOfLines={2} style={s.paidPublishTitle}>{title}</Text><Text style={s.paidPublishMeta}>{chapters.length} {chapters.length === 1 ? "chapter" : "chapters"}</Text></View><Text style={s.paidPublishEdit}>Edit ›</Text></Pressable>
      <View style={s.paidPublishSectionHead}><Text style={s.label}>CHAPTERS</Text><Text style={s.mini}>tap Preview / Locked</Text></View>
      <ScrollView horizontal contentContainerStyle={s.paidPublishPages} showsHorizontalScrollIndicator={false}>{chapters.map((chapter, index) => <Pressable key={chapter.id} onPress={() => onEditChapter(chapter.id)} style={s.paidPublishPage}><Text style={s.pagePlus}>{String(index + 1).padStart(2, "0")}</Text><Text numberOfLines={3} style={s.pageTitle}>{chapter.title.trim() || `Chapter ${index + 1}`}</Text><Pressable onPress={(event) => { event.stopPropagation(); if (!onToggleChapterAccess(chapter.id)) Alert.alert("Preview required", "A Paid Seen must keep at least one free preview chapter."); }} style={[s.reviewAccessPill, chapter.isPreview && s.reviewAccessPreview]}><Ionicons color={chapter.isPreview ? "#70D49E" : colors.faint} name={chapter.isPreview ? "eye-outline" : "lock-closed-outline"} size={10} /><Text style={[s.reviewAccessText, chapter.isPreview && s.reviewAccessTextPreview]}>{chapter.isPreview ? "Preview" : "Locked"}</Text></Pressable></Pressable>)}{chapters.length < 10 ? <Pressable onPress={onAddChapter} style={[s.paidPublishPage, s.addPublishPage]}><Text style={s.addPagePlus}>＋</Text><Text style={s.addPageText}>Chapter {chapters.length + 1}</Text></Pressable> : null}</ScrollView>
      <View style={s.previewExplanation}><SeenEye color="#70D49E" size={13} /><Text style={s.previewExplanationText}>Preview chapters are free for everyone — that’s how people decide to unlock the rest.</Text></View>
      <View style={s.prototypePriceCard}><View style={s.pricePresets}>{[90, 190, 290, 490].map((amount) => <Pressable key={amount} onPress={() => onPriceStars(amount)} style={[s.prototypePricePreset, priceStars === amount && s.prototypePricePresetOn]}><CoinAmount color={priceStars === amount ? "#09111A" : colors.muted} size={12} value={amount} /></Pressable>)}</View><View style={s.suggestedRow}><Text style={s.suggestedBadge}>SUGGESTED</Text><Text style={s.suggestedText}>Similar Seens sell best at 190–290</Text></View><View style={s.earningsRow}><View><Text style={s.earningsLabel}>You get from each unlock</Text><Text style={s.earningsValue}>${Math.floor(priceStars / 10)}</Text></View><View><Text style={[s.earningsLabel, { textAlign: "right" }]}>100 owners <Text style={s.earningsTotal}>${Math.floor(priceStars / 10) * 100}</Text></Text><Text style={[s.priceAside, { textAlign: "right" }]}>{priceStars === 190 ? "most chosen price" : "you can change it later"}</Text></View></View></View>
      <View style={s.ownerNote}><Text style={s.label}>NOTE FOR OWNERS</Text><Text style={s.ownerNoteHelp}>Everyone who unlocks gets this — on the “It’s yours” screen and in their chat with you.</Text><TextInput maxLength={220} multiline onChangeText={onOwnerWelcomeNote} placeholder="Welcome them in — where should they start?" placeholderTextColor={colors.faint} style={s.ownerNoteInput} textAlignVertical="top" value={ownerWelcomeNote} /><OwnerVoiceHello asset={ownerWelcomeVoice} onChange={onOwnerWelcomeVoice} /></View>
      <View style={s.paidPublishSettings}><ComposeSetting icon="pricetag-outline" label="Category" onPress={() => onSetting("category")} value={category || "Choose"} /><ComposeSetting icon="location-outline" label="Location" onPress={() => onSetting("location")} value={composerDisclosure.location || "Add"} /><ComposeSetting icon="text-outline" label="Captions & AI label" onPress={() => setDisclosureOpen(true)} value={[captions ? "Captions" : "", aiLabel ? "AI label" : ""].filter(Boolean).join(" · ") || "Off"} /><ComposeSetting icon="download-outline" label="PDF copy for owners" onPress={onToggleDownload} toggle value={allowDownload ? "On" : "Off"} /></View>
      {editControls}{error ? <Text style={s.error}>{error}</Text> : null}{progress ? <Text style={s.progress}>{progress}</Text> : null}
      <Pressable disabled={busy} onPress={onPublish} style={[s.continueButton, busy && s.disabled]}>{busy ? <ActivityIndicator color="#07101A" /> : <Text style={s.continueText}>{updating ? "Publish update" : "Publish"}</Text>}</Pressable>
      <Text style={s.publishFootnote}>Owners keep it forever — new chapters reach them free</Text>
      <Pressable disabled={busy} onPress={onSave} style={s.paidSaveLater}><Text style={s.paidSaveLaterText}>{editingExisting ? "Save changes" : "Save for later"}</Text></Pressable>
    </ScrollView>
  </View><DisclosureSettingsSheet aiLabel={aiLabel} captions={captions} visible={disclosureOpen} onClose={() => setDisclosureOpen(false)} onToggleAiLabel={toggleAiLabel} onToggleCaptions={toggleCaptions} /></>;
  return <View style={s.flowScreen}><FlowHeader onBack={onBack} title={paid ? "Price & publish" : "Preview & publish"} subtitle="Seen — a post made of chapters." action={<Pressable disabled={busy} onPress={onSave} style={s.savePill}><Text style={s.savePillText}>{editingExisting ? "Save changes" : "Save for later"}</Text></Pressable>} />
    {paid ? <View style={s.paidStepTrack}><View style={[s.paidStepBar, s.paidStepBarOn]} /><View style={[s.paidStepBar, s.paidStepBarOn]} /><View style={[s.paidStepBar, s.paidStepBarOn]} /></View> : null}
    <ScrollView contentContainerStyle={s.reviewBody} showsVerticalScrollIndicator={false}>
      <Pressable onPress={onEditAbout} style={s.feedPreview}><View style={s.previewByline}><View style={s.avatar}><Text style={s.avatarText}>M</Text></View><Text style={s.handle}>@max</Text><Text style={s.now}>now</Text><Text style={s.feedLabel}>EDIT ›</Text></View><View style={s.previewRow}><View style={s.reviewCover}>{cover?.type.startsWith("image/") ? <Image source={{ uri: cover.uri }} style={StyleSheet.absoluteFill} /> : <LinearGradient colors={["#153D2D", "#0C1714"]} style={StyleSheet.absoluteFill} />}</View><View style={s.feedCopy}><Text style={s.feedTitle}>{title}</Text><Text style={s.feedMeta}>{chapters.length} {chapters.length === 1 ? "chapter" : "chapters"}{paid ? ` · ${priceStars} coins` : ""}</Text>{summary ? <Text numberOfLines={4} style={s.feedSummary}>{summary}</Text> : null}</View></View></Pressable>
      <View style={s.reviewSectionHead}><Text style={s.label}>CHAPTERS</Text><Text style={s.mini}>{chapters.length}/{paid ? 10 : 5} · {paid ? "tap Preview / Locked" : "tap a page to edit"}</Text></View><ScrollView horizontal contentContainerStyle={s.pageStrip} showsHorizontalScrollIndicator={false}>{chapters.map((chapter, index) => <Pressable key={chapter.id} onPress={() => onEditChapter(chapter.id)} style={s.pageCard}><Text style={s.pagePlus}>{String(index + 1).padStart(2, "0")}</Text><Text numberOfLines={3} style={s.pageTitle}>{chapter.title.trim() || `Chapter ${index + 1}`}</Text>{paid ? <Pressable onPress={(event) => { event.stopPropagation(); if (!onToggleChapterAccess(chapter.id)) Alert.alert("Preview required", "A Paid Seen must keep at least one free preview chapter."); }} style={[s.reviewAccessPill, chapter.isPreview && s.reviewAccessPreview]}><Ionicons color={chapter.isPreview ? "#70D49E" : colors.faint} name={chapter.isPreview ? "eye-outline" : "lock-closed-outline"} size={10} /><Text style={[s.reviewAccessText, chapter.isPreview && s.reviewAccessTextPreview]}>{chapter.isPreview ? "Preview" : "Locked"}</Text></Pressable> : null}</Pressable>)}</ScrollView>
      {paid ? <View style={s.priceSummary}><Text style={s.priceTitle}>One-time unlock</Text><Text style={s.priceValue}>◉ {priceStars}</Text><Text style={s.priceHelp}>Preview chapters are free for everyone. Buyers unlock every locked chapter.</Text></View> : null}
      <View style={s.settingsList}><ComposeSetting icon="pricetag-outline" label="Category" onPress={() => onSetting("category")} value={category || "—"} /><ComposeSetting icon="grid-outline" label="Series" onPress={() => onSetting("series")} value="None" /><ComposeSetting icon="people-outline" label="Tag people" onPress={() => onSetting("people")} value="None" /><ComposeSetting icon="location-outline" label="Location" onPress={() => onSetting("location")} value="Add" /><ComposeSetting icon="globe-outline" label="Audience" onPress={() => onSetting("audience")} value={visibility === "PUBLIC" ? "Everyone" : visibility === "FRIENDS" ? "Friends" : "Selected"} /><ComposeSetting icon="text-outline" label="Captions & AI label" onPress={() => setDisclosureOpen(true)} value={[captions ? "Captions" : "", aiLabel ? "AI label" : ""].filter(Boolean).join(" · ") || "Off"} /><ComposeSetting icon="download-outline" label="PDF copy for owners" onPress={onToggleDownload} toggle value={allowDownload ? "On" : "Off"} /></View>
      {editControls}{error ? <Text style={s.error}>{error}</Text> : null}{progress ? <Text style={s.progress}>{progress}</Text> : null}
      {paid ? <><View style={s.priceControls}>
        <Text style={s.priceTitle}>Choose your price</Text>
        <View style={s.pricePresets}>{[90, 190, 290, 490].map((amount) => <Pressable accessibilityRole="button" key={amount} onPress={() => onPriceStars(amount)} style={[s.pricePreset, priceStars === amount && s.pricePresetOn]}><Text style={[s.pricePresetText, priceStars === amount && s.pricePresetTextOn]}>◉ {amount}</Text></Pressable>)}</View>
        <Text style={s.priceHelp}>Similar Seens sell best at 190–290 coins.</Text>
        <View style={s.earningsRow}><View><Text style={s.earningsLabel}>You get from each unlock</Text><Text style={s.earningsValue}>${Math.floor(priceStars / 10)}</Text></View><View><Text style={[s.earningsLabel, { textAlign: "right" }]}>100 owners</Text><Text style={[s.earningsTotal, { textAlign: "right" }]}>${Math.floor(priceStars / 10) * 100}</Text></View></View>
      </View><View style={s.ownerNote}><Text style={s.label}>NOTE FOR OWNERS</Text><Text style={s.ownerNoteHelp}>Everyone who unlocks gets this on the “It’s yours” screen and in their chat with you.</Text><TextInput maxLength={500} multiline onChangeText={onOwnerWelcomeNote} placeholder="Welcome them in — where should they start?" placeholderTextColor={colors.faint} style={s.ownerNoteInput} textAlignVertical="top" value={ownerWelcomeNote} /><Text style={s.ownerNoteCount}>{ownerWelcomeNote.length}/500</Text></View></> : null}
      <Pressable onPress={onPreview} style={s.secondaryButton}><Text style={s.secondaryText}>Buyer preview</Text></Pressable><Pressable disabled={busy} onPress={onPublish} style={[s.continueButton, busy && s.disabled]}>{busy ? <ActivityIndicator color="#07101A" /> : <Text style={s.continueText}>{updating ? "Publish update" : paid ? "Submit for review" : "Publish"}</Text>}</Pressable>
    </ScrollView>
    <DisclosureSettingsSheet aiLabel={aiLabel} captions={captions} visible={disclosureOpen} onClose={() => setDisclosureOpen(false)} onToggleAiLabel={toggleAiLabel} onToggleCaptions={toggleCaptions} />
  </View>;
}

function DisclosureSettingsSheet({ aiLabel, captions, visible, onClose, onToggleAiLabel, onToggleCaptions }: { aiLabel: boolean; captions: boolean; visible: boolean; onClose: () => void; onToggleAiLabel: () => void; onToggleCaptions: () => void }) {
  const insets = useSafeAreaInsets();
  if (!visible) return null;
  return <Modal animationType="slide" onRequestClose={onClose} transparent visible><View style={s.disclosureOverlay}><Pressable onPress={onClose} style={StyleSheet.absoluteFill} /><View style={s.disclosureSheet}><View style={s.sheetHandle} /><Text style={s.disclosureTitle}>Captions & AI label</Text><Pressable onPress={onToggleCaptions} style={s.disclosureRow}><View style={s.disclosureCopy}><Text style={s.disclosureLabel}>Auto captions</Text><Text style={s.disclosureHelp}>Speech in your videos, in the viewerâ€™s language</Text></View><View style={[s.toggle, captions && s.toggleOn]}><View style={[s.toggleKnob, captions && s.toggleKnobOn]} /></View></Pressable><Pressable onPress={onToggleAiLabel} style={s.disclosureRow}><View style={s.disclosureCopy}><Text style={s.disclosureLabel}>Made with AI</Text><Text style={s.disclosureHelp}>Turn on if photos or video were made or realistically changed with AI</Text></View><View style={[s.toggle, aiLabel && s.toggleOn]}><View style={[s.toggleKnob, aiLabel && s.toggleKnobOn]} /></View></Pressable><Pressable onPress={onClose} style={s.disclosureDone}><Text style={s.disclosureDoneText}>Done</Text></Pressable></View></View></Modal>;
}

function ComposeSetting({
  icon,
  label,
  onPress,
  toggle = false,
  value,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  toggle?: boolean;
  value: string;
}) {
  const displayValue = label === "Series" && value === "None" ? composerDisclosure.seriesName || value : value;
  return (
    <Pressable onPress={onPress} style={s.composeSetting}>
      <Ionicons color="rgba(255,255,255,.4)" name={icon} size={17} />
      <Text style={s.composeSettingLabel}>{label}</Text>
      <Text numberOfLines={1} style={s.composeSettingValue}>{displayValue}</Text>
      {toggle ? (
        <View style={[s.toggle, value === "On" && s.toggleOn]}>
          <View style={[s.toggleKnob, value === "On" && s.toggleKnobOn]} />
        </View>
      ) : (
        <Ionicons color={colors.faint} name="chevron-forward" size={14} />
      )}
    </Pressable>
  );
}
type SettingsSheet =
  | "category"
  | "cover"
  | "series"
  | "people"
  | "location"
  | "audience"
  | "experience"
  | "captions"
  | null;
function ComposerSettingsSheet(props: {
  accessToken: string;
  categories: string[];
  category: string;
  cover: Asset | null;
  peopleQuery: string;
  peopleResults: TagPerson[];
  selectedPeople: TagPerson[];
  series: { id: string; name: string } | null;
  seriesItems: { id: string; name: string }[];
  seriesName: string;
  sheet: SettingsSheet;
  value: string;
  visibility: "PUBLIC" | "FRIENDS" | "LINK_ONLY" | "WORLD_MEMBERS";
  onClose: () => void;
  onCover: () => void;
  onCreateSeries: () => void | Promise<void>;
  onPeopleQuery: (value: string) => void;
  onSelectCategory: (value: string) => void;
  onSelectLocation: (value: string) => void;
  onSelectPerson: (person: TagPerson) => void;
  onSelectSeries: (series: { id: string; name: string } | null) => void;
  onSeriesName: (value: string) => void;
  onVisibility: (value: "PUBLIC" | "FRIENDS" | "LINK_ONLY" | "WORLD_MEMBERS") => void;
}) {
  const insets = useSafeAreaInsets();
  const [seriesBusy, setSeriesBusy] = useState(false);
  const [seriesError, setSeriesError] = useState("");
  const {
    categories,
    category,
    cover,
    peopleQuery,
    peopleResults,
    selectedPeople,
    series,
    seriesItems,
    seriesName,
    sheet,
    value,
    visibility,
  } = props;
  if (!sheet) return null;
  if (sheet === "location") return <GlobalLocationSheet visible value={value} onClose={props.onClose} onSelect={(place) => props.onSelectLocation(place.label)} />;
  const title =
    sheet === "category"
      ? "Category"
      : sheet === "cover"
        ? "Cover"
        : sheet === "series"
          ? "Series"
          : sheet === "people"
            ? "Tag people"
            : sheet === "audience"
                ? "Audience"
                : "Part of an Experience";
  return (
    <Modal
      animationType="slide"
      onRequestClose={props.onClose}
      transparent
      visible
    >
      <View style={s.sheetWrap}>
        <Pressable onPress={props.onClose} style={StyleSheet.absoluteFill} />
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={[s.settingsSheet, { paddingBottom: Math.max(insets.bottom + 22, 34) }]}
        >
          <View style={s.sheetHandle} />
          <View style={s.settingsSheetHead}>
            <Text style={s.sheetTitle}>{title}</Text>
            <Pressable onPress={props.onClose}>
              <Ionicons color={colors.muted} name="close" size={20} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={s.settingsSheetContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {sheet === "category"
            ? categories.map((item) => (
                <SheetOption
                  active={item === category}
                  key={item}
                  label={item}
                  onPress={() => props.onSelectCategory(item)}
                />
              ))
            : null}
          {sheet === "cover" ? (
            <View>
              <View style={s.coverSheetPreview}>
                {cover ? (
                  <Ionicons color={colors.blue} name="checkmark" size={28} />
                ) : (
                  <Ionicons
                    color={colors.blue}
                    name="image-outline"
                    size={28}
                  />
                )}
              </View>
              <Pressable onPress={props.onCover} style={s.sheetSave}>
                <Text style={s.sheetSaveText}>
                  {cover ? "Replace" : "Upload"}
                </Text>
              </Pressable>
            </View>
          ) : null}
          {sheet === "series" ? (
            <View>
              <Text style={s.seriesSheetHelp}>One tap — the Seen joins the series</Text>
              <View style={s.seriesPills}>
                {seriesItems.map((item) => (
                  <Pressable accessibilityRole="radio" accessibilityState={{ selected: series?.id === item.id }} key={item.id} onPress={() => props.onSelectSeries(item)} style={[s.seriesPill, series?.id === item.id && s.seriesPillOn]}>
                    <Text numberOfLines={1} style={s.seriesPillText}>{item.name}</Text>
                    {series?.id === item.id ? <Ionicons color={colors.blue} name="checkmark" size={17} /> : null}
                  </Pressable>
                ))}
              </View>
              {!seriesItems.length ? <Text style={s.seriesEmpty}>No series yet. Create your first one below.</Text> : null}
              <View style={s.createSeries}>
                <TextInput
                  accessibilityLabel="New series name"
                  maxLength={24}
                  onChangeText={props.onSeriesName}
                  placeholder="New Series name"
                  placeholderTextColor={colors.faint}
                  style={s.sheetInput}
                  value={seriesName}
                />
                <Pressable disabled={seriesBusy || !seriesName.trim()} onPress={async () => { if (!seriesName.trim() || seriesBusy) return; setSeriesBusy(true); setSeriesError(""); try { await props.onCreateSeries(); } catch (reason) { setSeriesError(reason instanceof Error ? reason.message : "Could not create this series."); } finally { setSeriesBusy(false); } }}>
                  <View style={[s.seriesCreateButton, (seriesBusy || !seriesName.trim()) && s.disabled]}>{seriesBusy ? <ActivityIndicator color="#07101A" size="small" /> : <Ionicons color="#07101A" name="add" size={21} />}</View>
                </Pressable>
              </View>
              {seriesError ? <Text style={s.sheetError}>{seriesError}</Text> : null}
              <Pressable disabled={!series} onPress={() => props.onSelectSeries(null)} style={[s.seriesNone, !series && s.disabled]}><Text style={s.seriesNoneText}>None</Text></Pressable>
            </View>
          ) : null}
          {sheet === "people" ? (
            <View>
              <Text style={s.peopleHelp}>Up to 5. Theyâ€™re notified, appear on the title page â€” and can always remove themselves.</Text>
              <TextInput
                onChangeText={props.onPeopleQuery}
                placeholder="Search people"
                placeholderTextColor={colors.faint}
                style={s.sheetInput}
                value={peopleQuery}
              />
              <ScrollView contentContainerStyle={s.peopleList} keyboardShouldPersistTaps="handled" nestedScrollEnabled showsVerticalScrollIndicator={false} style={s.peopleScroller}>
                {peopleResults.map((person) => { const active = selectedPeople.some((item) => item.id === person.id); return <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: active, disabled: !active && selectedPeople.length >= 5 }} disabled={!active && selectedPeople.length >= 5} key={person.id} onPress={() => props.onSelectPerson(person)} style={s.personRow}>
                  <View style={s.personAvatar}>{person.avatarUrl ? <Image source={{ uri: person.avatarUrl }} style={StyleSheet.absoluteFill} /> : <Text style={s.personInitial}>{person.name.slice(0, 1).toUpperCase()}</Text>}</View>
                  <View style={s.personCopy}><Text numberOfLines={1} style={s.personHandle}>{person.username ? `@${person.username}` : person.name}</Text>{person.reason ? <Text numberOfLines={1} style={s.personReason}>{person.reason === "Following" ? "You follow them" : person.reason}</Text> : null}</View>
                  {active ? <View style={s.personSelected}><Ionicons color="#07101A" name="checkmark" size={15} /></View> : null}
                </Pressable>; })}
              </ScrollView>
              <Pressable onPress={props.onClose} style={s.sheetSave}>
                <Text style={s.sheetSaveText}>Done</Text>
              </Pressable>
            </View>
          ) : null}
          {sheet === "audience" ? (
            <View style={s.audienceOptions}>
              <AudienceOption icon="globe-outline"
                active={visibility === "PUBLIC"}
                detail=""
                label="Everyone"
                onPress={() => props.onVisibility("PUBLIC")}
              />
              <AudienceOption icon="people-outline"
                active={visibility === "FRIENDS"}
                detail="Only people who follow you"
                label="Followers"
                onPress={() => props.onVisibility("FRIENDS")}
              />
              <AudienceOption icon="link-outline"
                active={visibility === "LINK_ONLY"}
                detail="Hidden from your profile and Seen"
                label="Anyone with the link"
                onPress={() => props.onVisibility("LINK_ONLY")}
              />
              <AudienceOption icon="planet-outline" active={visibility === "WORLD_MEMBERS"} detail="Only people inside your World" label="World members" onPress={() => props.onVisibility("WORLD_MEMBERS")} />
            </View>
          ) : null}
          {sheet === "experience" ? (
            <View style={s.emptySheet}>
              <Ionicons color={colors.blue} name="film-outline" size={28} />
              <Text style={s.settingsHelp}>
                No Experiences available to attach.
              </Text>
              <Pressable onPress={props.onClose} style={s.sheetSave}>
                <Text style={s.sheetSaveText}>Done</Text>
              </Pressable>
            </View>
          ) : null}
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}
function AudienceOption({ active, detail, icon, label, onPress }: { active: boolean; detail: string; icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="radio" accessibilityState={{ selected: active }} onPress={onPress} style={s.audienceOption}>
    <View style={s.audienceIcon}><Ionicons color={active ? colors.blue : colors.faint} name={icon} size={17} /></View>
    <View style={s.audienceCopy}><Text style={[s.audienceLabel, active && s.audienceLabelOn]}>{label}</Text>{detail ? <Text style={s.audienceDetail}>{detail}</Text> : null}</View>
    {active ? <Ionicons color={colors.blue} name="checkmark" size={19} /> : null}
  </Pressable>;
}

function SheetOption({
  active,
  detail,
  label,
  onPress,
}: {
  active: boolean;
  detail?: string;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[s.sheetOption, active && s.sheetOptionOn]}
    >
      <View style={{ flex: 1 }}>
        <Text style={s.sheetOptionLabel}>{label}</Text>
        {detail ? <Text style={s.sheetOptionDetail}>{detail}</Text> : null}
      </View>
      {active ? (
        <Ionicons color={colors.blue} name="checkmark" size={18} />
      ) : null}
    </Pressable>
  );
}

function ChapterEditor({
  accessToken,
  chapter,
  index,
  max,
  total,
  paid,
  onBack,
  onChange,
  onDone,
  onNext,
  onPrevious,
  onPickPhoto,
  onPickVideo,
  onPreview,
  onTogglePaidAccess,
}: {
  accessToken: string;
  chapter: LocalChapter;
  index: number;
  max: number;
  total: number;
  paid: boolean;
  onBack: () => void;
  onChange: (value: Partial<LocalChapter>) => void;
  onDone: () => void;
  onNext: () => void;
  onPrevious: () => void;
  onPickPhoto: () => void;
  onPickVideo: () => void;
  onPreview: () => void;
  onTogglePaidAccess: () => boolean;
}) {
  const [sheet, setSheet] = useState<
    "tools" | "media" | "voice" | "place" | "link" | "list" | "poll" | "marker" | null
  >(null);
  const [draft, setDraft] = useState({
    label: "",
    url: "",
    text: "",
    question: "",
    options: ["", ""],
    visibility: "SUBSCRIBERS",
  });
  const [placeQuery, setPlaceQuery] = useState("");
  const [locationPickerOpen, setLocationPickerOpen] = useState(false);
  const [places, setPlaces] = useState<string[]>([]);
  const [searching, setSearching] = useState(false);
  const [voiceError, setVoiceError] = useState("");
  const [reordering, setReordering] = useState(false);
  const [chapterAccessNotice, setChapterAccessNotice] = useState("");
  const chapterAccessTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const storyInput = useRef<any>(null);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder, 250);
  const blocks = chapter.blocks;
  const story = blocks.find(
    (block) => block.type === "TEXT" && !block.metadata?.location,
  );
  const visibleBlocks = blocks.filter((block) => block.id !== story?.id);
  const [writing, setWriting] = useState(Boolean(story?.text?.trim()));
  const [storyHeight, setStoryHeight] = useState(48);
  const [storyWidth, setStoryWidth] = useState(320);
  const [selection, setSelection] = useState({ start: 0, end: 0 });
  const selectionRef = useRef(selection);
  const selectionHideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [formattingOpen, setFormattingOpen] = useState(false);
  const showEmptyState = !writing && !story?.text?.trim() && visibleBlocks.length === 0;
  const hasChapterContent = blocks.some((block) => {
    if (["IMAGE", "VIDEO", "AUDIO", "VOICE"].includes(block.type)) return Boolean(block.asset || block.media);
    if (["TEXT", "HIGHLIGHT", "KEY_POINT", "LIST"].includes(block.type)) return Boolean(block.text?.trim());
    if (block.type === "LINK") return Boolean(block.url?.trim());
    if (block.type === "POLL") {
      const poll = block.metadata as { question?: string; options?: string[] } | undefined;
      return Boolean(poll?.question?.trim() && (poll.options || []).filter((option) => option.trim()).length >= 2);
    }
    return false;
  });
  const richRanges = readRichTextRanges(story?.metadata, (story?.text || "").length);
  const selectionActive = formattingOpen && selectionRef.current.end > selectionRef.current.start;
  const approximateCharactersPerLine = Math.max(18, Math.floor(storyWidth / 8.5));
  const selectionPrefix = (story?.text || "").slice(0, selectionRef.current.start);
  const selectionVisualLine = selectionPrefix.split("\n").reduce(
    (total, line) => total + Math.max(1, Math.ceil((line.length || 1) / approximateCharactersPerLine)),
    0,
  ) - 1;
  const formattingTop = Math.max(34, selectionVisualLine * 27 + 32);
  const keepFormattingOpen = () => {
    if (selectionHideTimer.current) clearTimeout(selectionHideTimer.current);
    selectionHideTimer.current = null;
  };
  const dismissFormatting = (caret = selectionRef.current.end) => {
    keepFormattingOpen();
    const collapsed = { start: caret, end: caret };
    selectionRef.current = collapsed;
    setSelection(collapsed);
    setFormattingOpen(false);
    storyInput.current?.setNativeProps?.({ selection: collapsed });
  };
  const scheduleFormattingClose = () => {
    keepFormattingOpen();
    selectionHideTimer.current = setTimeout(() => dismissFormatting(), 450);
  };
  const applySelectionStyle = (style: RichTextStyle | null) => {
    if (!story || !selectionActive) return;
    keepFormattingOpen();
    const selected = selectionRef.current;
    updateBlock(story.id, { metadata: { ...(story.metadata || {}), richTextRanges: applyRichTextStyle(richRanges, selected.start, selected.end, style) } });
    dismissFormatting(selected.end);
  };
  useEffect(() => () => keepFormattingOpen(), []);
  useEffect(() => {
    keepFormattingOpen();
    selectionRef.current = { start: 0, end: 0 };
    setSelection({ start: 0, end: 0 });
    setFormattingOpen(false);
  }, [chapter.id]);
  const updateBlock = (id: string, change: Partial<LocalBlock>) =>
    onChange({
      blocks: blocks.map((block) =>
        block.id === id ? { ...block, ...change } : block,
      ),
    });
  const removeBlock = (id: string) =>
    onChange({ blocks: blocks.filter((block) => block.id !== id) });
  const moveBlock = (id: string, offset: number) => {
    const index = visibleBlocks.findIndex((block) => block.id === id);
    const target = Math.max(0, Math.min(visibleBlocks.length - 1, index + offset));
    if (index < 0 || target === index) return;
    const next = [...visibleBlocks];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    onChange({ blocks: story ? [story, ...next] : next });
  };
  const toggleChapterAccess = () => {
    if (paid) {
      const changed = onTogglePaidAccess();
      setChapterAccessNotice(changed ? (chapter.isPreview ? "This chapter is now locked" : "This chapter is now a free preview") : "A Paid Seen must keep at least one free preview");
      if (chapterAccessTimer.current) clearTimeout(chapterAccessTimer.current);
      chapterAccessTimer.current = setTimeout(() => setChapterAccessNotice(""), 2200);
      return;
    }
    const worldOnly = Boolean(chapter.worldBonus);
    onChange({ worldBonus: !worldOnly });
    setChapterAccessNotice(worldOnly ? "Everyone can see this chapter" : "Only your World sees this chapter");
    if (chapterAccessTimer.current) clearTimeout(chapterAccessTimer.current);
    chapterAccessTimer.current = setTimeout(() => setChapterAccessNotice(""), 2200);
  };
  const requireChapterContent = (action: () => void) => {
    if (hasChapterContent) return action();
    setChapterAccessNotice(index === 0 ? "Write the first chapter" : "Write this chapter first");
    if (chapterAccessTimer.current) clearTimeout(chapterAccessTimer.current);
    chapterAccessTimer.current = setTimeout(() => setChapterAccessNotice(""), 2200);
  };
  useEffect(() => () => { if (chapterAccessTimer.current) clearTimeout(chapterAccessTimer.current); }, []);
  const append = (block: LocalBlock) => {
    const addedBlocks = blocks.filter((item) => item.id !== story?.id).length;
    if (addedBlocks >= 6)
      return Alert.alert(
        "Chapter is full",
        "A chapter can contain up to six blocks.",
      );
    onChange({ blocks: [...blocks, block] });
    setSheet(null);
  };
  const openForm = (next: typeof sheet) => {
    setDraft({
      label: "",
      url: "",
      text: "",
      question: "",
      options: ["", ""],
      visibility: "SUBSCRIBERS",
    });
    setSheet(next);
  };

  useEffect(() => {
    if (sheet !== "place" || placeQuery.trim().length < 2) {
      setPlaces([]);
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      setSearching(true);
      api
        .searchPlaces(placeQuery, accessToken)
        .then((result) => {
          if (active)
            setPlaces(
              (result.suggestions || [])
                .filter((item) => item.type === "place")
                .map((item) => item.title || item.subtitle || "")
                .filter(Boolean)
                .slice(0, 6),
            );
        })
        .catch(() => {
          if (active) setPlaces([]);
        })
        .finally(() => {
          if (active) setSearching(false);
        });
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [accessToken, placeQuery, sheet]);

  const startRecording = async () => {
    setVoiceError("");
    const permission = await AudioModule.requestRecordingPermissionsAsync();
    if (!permission.granted)
      return setVoiceError("Microphone permission is required.");
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
  };
  const stopRecording = async () => {
    await recorder.stop();
    const uri = recorder.uri;
    if (!uri) return setVoiceError("The recording could not be saved.");
    const asset: Asset = {
      uri,
      name: `voice-${Date.now()}.m4a`,
      type: "audio/mp4",
    };
    let metadata: Record<string, unknown> = {};
    try {
      const result = await api.transcribeVoice(asset, accessToken);
      metadata = {
        transcript: result.transcript || "",
        transcriptConfidence: result.confidence,
        transcriptLanguage: result.detectedLanguage || result.language || "",
        transcriptProvider: result.provider || "",
      };
    } catch {
      setVoiceError("Voice saved. A transcript could not be generated.");
    }
    append({ id: uid("voice"), type: "VOICE", asset, metadata });
    await setAudioModeAsync({
      allowsRecording: false,
      playsInSilentMode: true,
    });
  };
  const saveForm = () => {
    if (sheet === "link") {
      const value = draft.url.trim();
      if (!/^https?:\/\//i.test(value))
        return setVoiceError("Add a full http or https link.");
      append({
        id: uid("link"),
        type: "LINK",
        url: value,
        label:
          draft.label.trim() ||
          value.replace(/^https?:\/\//i, "").split("/")[0],
      });
    }
    if (sheet === "list") {
      const items = draft.text
        .split("\n")
        .map((item) => item.trim())
        .filter(Boolean);
      if (!items.length) return setVoiceError("Add at least one list item.");
      append({
        id: uid("list"),
        type: "LIST",
        text: items.join("\n"),
        metadata: { listItems: items },
      });
    }
    if (sheet === "poll") {
      const options = draft.options.map((item) => item.trim()).filter(Boolean);
      if (!draft.question.trim() || options.length < 2)
        return setVoiceError("Add a question and at least two answers.");
      append({
        id: uid("poll"),
        type: "POLL",
        metadata: {
          question: draft.question.trim(),
          options,
          resultsVisibility: draft.visibility,
        },
      });
    }
    if (sheet === "marker") {
      if (!draft.text.trim()) return setVoiceError("Write the marker text.");
      append({
        id: uid("marker"),
        type: "HIGHLIGHT",
        text: draft.text.trim(),
        metadata: { color: "ICE_BLUE" },
      });
    }
  };
  const addPlace = (label: string) => {
    const value = label.trim();
    if (!value) return;
    append({
      id: uid("place"),
      type: "KEY_POINT",
      text: value,
      metadata: { location: { label: value } },
    });
    setPlaceQuery("");
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={s.chapterCanvas}
    >
      <View style={s.canvasHeader}>
        <Pressable onPress={onBack} style={s.flowBack}><Ionicons color={colors.text} name="chevron-back" size={23} /></Pressable>
        <View style={{ flex: 1 }}>
          <View style={s.canvasTitleRow}><TextInput maxLength={120} onChangeText={(title) => onChange({ title })} placeholder="Chapter name" placeholderTextColor="rgba(255,255,255,.35)" style={s.canvasTitle} value={chapter.title} /><Ionicons color={colors.blue} name="pencil-outline" size={13} /></View>
          <View style={s.chapterProgress}><View style={s.chapterProgressBars}>{Array.from({ length: total }, (_, item) => <View key={item} style={[s.chapterProgressBar, item <= index && s.chapterProgressBarOn]} />)}</View><Text style={s.chapterCount}>{index + 1}/{total}</Text>{paid ? <Pressable accessibilityLabel={chapter.isPreview ? "Free preview. Change to locked" : "Locked. Change to free preview"} onPress={toggleChapterAccess} style={[s.accessPill, chapter.isPreview && s.accessPillPreview]}><Ionicons color={chapter.isPreview ? "#70D49E" : colors.blue} name={chapter.isPreview ? "eye-outline" : "lock-closed-outline"} size={10} /><Text style={[s.accessPillText, chapter.isPreview && s.accessPillTextPreview]}>{chapter.isPreview ? "Preview · free" : "Locked"}</Text></Pressable> : <Pressable accessibilityLabel={chapter.worldBonus ? "World only. Change chapter access" : "Everyone. Change chapter access"} onPress={toggleChapterAccess} style={[s.accessPill, chapter.worldBonus && s.accessPillWorld]}><Ionicons color={chapter.worldBonus ? colors.blue : colors.faint} name={chapter.worldBonus ? "people-outline" : "globe-outline"} size={10} /><Text style={[s.accessPillText, chapter.worldBonus && s.accessPillTextWorld]}>{chapter.worldBonus ? "World only" : "Everyone"}</Text></Pressable>}</View>
        </View>
        <Pressable onPress={() => requireChapterContent(onDone)} style={s.canvasDone}>
          <Text style={s.canvasDoneText}>Continue</Text>
        </Pressable>
      </View>
      {chapterAccessNotice ? <View pointerEvents="none" style={s.chapterAccessNotice}><Text style={s.chapterAccessNoticeText}>{chapterAccessNotice}</Text></View> : null}
      <ScrollView
        contentContainerStyle={s.canvasContent}
        keyboardShouldPersistTaps="handled"
        onTouchStart={() => dismissFormatting()}
        scrollEnabled={!reordering}
        showsVerticalScrollIndicator={false}
      >
        {showEmptyState ? <View style={s.chapterEmpty}><Text style={s.chapterEyebrow}>CHAPTER {index + 1} OF {total}</Text><Text style={s.chapterEmptyTitle}>{index === 0 ? "Start your story" : "What happens next?"}</Text><Pressable onPress={() => { setWriting(true); setTimeout(() => storyInput.current?.focus(), 50); }} style={s.emptyAction}><Ionicons color={colors.blue} name="pencil-outline" size={16} /><Text style={s.emptyActionText}>Write something</Text></Pressable><Pressable onPress={() => setSheet("media")} style={s.emptyAction}><Ionicons color={colors.blue} name="image-outline" size={16} /><Text style={s.emptyActionText}>Add photo or video</Text></Pressable><Pressable onPress={() => setSheet("voice")} style={s.emptyAction}><Ionicons color={colors.blue} name="mic-outline" size={16} /><Text style={s.emptyActionText}>Add voice</Text></Pressable><Text style={s.emptyNote}>Lists, polls, links, places — under +</Text></View> : null}
        <View onLayout={(event) => setStoryWidth(event.nativeEvent.layout.width)} style={[s.canvasStoryShell, selectionActive && s.canvasStoryShellFormatting, visibleBlocks.length > 0 && { minHeight: 48, height: storyHeight }, showEmptyState && s.canvasStoryHidden]}>
        {richRanges.length && story?.text ? <View pointerEvents="none" style={s.richEditorOverlay}><RichTextValue ranges={richRanges} text={story.text} /></View> : null}
        <TextInput
          ref={storyInput}
          maxLength={2000}
          multiline
          onContentSizeChange={(event) => setStoryHeight(Math.max(48, Math.ceil(event.nativeEvent.contentSize.height)))}
          onChangeText={(text) =>
            story
              ? updateBlock(story.id, { text, metadata: { ...(story.metadata || {}), richTextRanges: reconcileRichTextRanges(story.text || "", text, richRanges) } })
              : onChange({
                  blocks: [{ id: uid("text"), type: "TEXT", text }, ...blocks],
                })
          }
          onBlur={scheduleFormattingClose}
          onFocus={keepFormattingOpen}
          onSelectionChange={(event) => {
            const nextSelection = event.nativeEvent.selection;
            setSelection(nextSelection);
            if (nextSelection.end > nextSelection.start) {
              keepFormattingOpen();
              selectionRef.current = nextSelection;
              setFormattingOpen(true);
            } else if (formattingOpen) {
              scheduleFormattingClose();
            }
          }}
          placeholder={showEmptyState ? "" : "Start writing…\n\nThis is your space. Say what happened."}
          placeholderTextColor="rgba(255,255,255,.23)"
          selectionColor="rgba(156,203,255,.38)"
          style={[s.canvasStory, richRanges.length > 0 && s.canvasStoryRichInput]}
          textAlignVertical="top"
          value={story?.text || ""}
        />
        {selectionActive ? <RichTextToolbar onApply={applySelectionStyle} onInteract={keepFormattingOpen} top={formattingTop} /> : null}
        </View>
        {visibleBlocks.map((block) => (
          <CanvasBlock
            block={block}
            key={block.id}
            onChange={(change) => updateBlock(block.id, change)}
            onDragChange={setReordering}
            onReorder={(offset) => moveBlock(block.id, offset)}
            onRemove={() => removeBlock(block.id)}
          />
        ))}
      </ScrollView>
      <Pressable onPress={() => setSheet("tools")} style={s.floatingAdd}>
        <Ionicons color={colors.muted} name="add" size={24} />
      </Pressable>
      <View style={s.chapterNavigation}>
        {index > 0 ? <Pressable accessibilityLabel={`Go to Chapter ${index}`} onPress={onPrevious} style={s.previousChapter}><Ionicons color={colors.muted} name="chevron-back" size={17} /></Pressable> : null}
        <Pressable onPress={() => requireChapterContent(index + 1 >= max ? onDone : onNext)} style={s.nextChapter}><Ionicons color={colors.blue} name="add" size={14} /><Text style={s.nextChapterText}>{index + 1 >= max ? "Review" : `Chapter ${index + 2}`}</Text></Pressable>
      </View>
      <Modal
        animationType="slide"
        onRequestClose={() => setSheet(null)}
        transparent
        visible={Boolean(sheet)}
      >
        <View style={s.sheetWrap}>
          <Pressable
            onPress={() => setSheet(null)}
            style={StyleSheet.absoluteFill}
          />
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : undefined}
            style={s.editorSheet}
          >
            <View style={s.sheetHandle} />
            {sheet === "tools" ? (
              <>
                <Text style={s.sheetTitle}>Add to this chapter</Text>
                <View style={s.sheetTools}>
                  <Tool
                    icon="image-outline"
                    label="Photo"
                    onPress={() => {
                      setSheet(null);
                      onPickPhoto();
                    }}
                  />
                  <Tool
                    icon="mic-outline"
                    label="Voice"
                    onPress={() => setSheet("voice")}
                  />
                  <Tool icon="videocam-outline" label="Video" onPress={() => { setSheet(null); onPickVideo(); }} />
                  <Tool
                    icon="location-outline"
                    label="Place"
                    onPress={() => { setSheet(null); setLocationPickerOpen(true); }}
                  />
                  <Tool
                    icon="link-outline"
                    label="Link"
                    onPress={() => append({ id: uid("link"), type: "LINK", url: "", label: "" })}
                  />
                  <Tool
                    icon="list-outline"
                    label="List"
                    onPress={() => append({ id: uid("list"), type: "LIST", text: "", metadata: { listItems: [] } })}
                  />
                  <Tool
                    icon="bar-chart-outline"
                    label="Poll"
                    onPress={() => append({ id: uid("poll"), type: "POLL", metadata: { question: "", options: ["", ""], resultsVisibility: "SUBSCRIBERS" } })}
                  />
                  <Tool
                    icon="color-wand-outline"
                    label="Marker"
                    onPress={() => append({ id: uid("marker"), type: "HIGHLIGHT", text: "", metadata: { color: "ICE_BLUE" } })}
                  />
                </View>
              </>
            ) : null}
            {sheet === "media" ? <><Text style={s.sheetTitle}>Add photo or video</Text><View style={s.mediaChoices}><Pressable onPress={() => { setSheet(null); onPickPhoto(); }} style={s.mediaChoice}><Ionicons color={colors.blue} name="image-outline" size={23} /><View><Text style={s.mediaChoiceTitle}>Photo</Text><Text style={s.mediaChoiceCopy}>Choose an image from your library</Text></View></Pressable><Pressable onPress={() => { setSheet(null); onPickVideo(); }} style={s.mediaChoice}><Ionicons color={colors.blue} name="videocam-outline" size={23} /><View><Text style={s.mediaChoiceTitle}>Video</Text><Text style={s.mediaChoiceCopy}>Free up to 60 sec · Paid up to 120 sec</Text></View></Pressable></View></> : null}
            {sheet === "voice" ? (
              <View style={s.voiceSheet}>
                <Pressable
                  onPress={
                    recorderState.isRecording ? stopRecording : startRecording
                  }
                  style={[
                    s.recordButton,
                    recorderState.isRecording && s.recordButtonLive,
                  ]}
                >
                  {recorderState.isRecording ? (
                    <View style={s.stopSquare} />
                  ) : (
                    <Ionicons color="#07101A" name="mic" size={27} />
                  )}
                </Pressable>
                <Text style={s.voiceTitle}>
                  {recorderState.isRecording ? "Recording…" : "Add your voice"}
                </Text>
                <Text style={s.voiceCopy}>
                  You’ll get both — your voice and generated text. You can edit
                  the transcript later.
                </Text>
                {recorderState.isRecording ? (
                  <Text style={s.recordTime}>
                    {Math.floor(recorderState.durationMillis / 60000)}:
                    {String(
                      Math.floor(recorderState.durationMillis / 1000) % 60,
                    ).padStart(2, "0")}
                  </Text>
                ) : null}
              </View>
            ) : null}
            {sheet === "place" ? (
              <View>
                <Text style={s.sheetTitle}>Add location</Text>
                <View style={s.sheetInline}>
                  <TextInput
                    autoFocus
                    onChangeText={setPlaceQuery}
                    onSubmitEditing={() => addPlace(placeQuery)}
                    placeholder="Place — e.g. Lisbon, Alfama"
                    placeholderTextColor={colors.faint}
                    style={s.sheetInput}
                    value={placeQuery}
                  />
                  <Pressable onPress={() => addPlace(placeQuery)}>
                    <Text style={s.sheetAction}>Add</Text>
                  </Pressable>
                </View>
                {searching ? (
                  <ActivityIndicator
                    color={colors.blue}
                    style={{ marginTop: 12 }}
                  />
                ) : (
                  places.map((place) => (
                    <Pressable
                      key={place}
                      onPress={() => addPlace(place)}
                      style={s.placeResult}
                    >
                      <Ionicons
                        color={colors.blue}
                        name="location-outline"
                        size={15}
                      />
                      <Text style={s.placeText}>{place}</Text>
                    </Pressable>
                  ))
                )}
              </View>
            ) : null}
            {sheet === "link" ? (
              <View>
                <Text style={s.sheetTitle}>Add link</Text>
                <TextInput
                  autoCapitalize="none"
                  autoFocus
                  onChangeText={(url) =>
                    setDraft((value) => ({ ...value, url }))
                  }
                  placeholder="https://…"
                  placeholderTextColor={colors.faint}
                  style={s.sheetInput}
                  value={draft.url}
                />
                <TextInput
                  onChangeText={(label) =>
                    setDraft((value) => ({ ...value, label }))
                  }
                  placeholder="Link title (optional)"
                  placeholderTextColor={colors.faint}
                  style={s.sheetInput}
                  value={draft.label}
                />
                <SheetSave onPress={saveForm} />
              </View>
            ) : null}
            {sheet === "list" || sheet === "marker" ? (
              <View>
                <Text style={s.sheetTitle}>
                  {sheet === "list" ? "Add a list" : "Add a marker"}
                </Text>
                <TextInput
                  autoFocus
                  multiline
                  onChangeText={(text) =>
                    setDraft((value) => ({ ...value, text }))
                  }
                  placeholder={
                    sheet === "list"
                      ? "One item per line"
                      : "Something worth remembering…"
                  }
                  placeholderTextColor={colors.faint}
                  style={[s.sheetInput, s.sheetTextArea]}
                  value={draft.text}
                />
                <SheetSave onPress={saveForm} />
              </View>
            ) : null}
            {sheet === "poll" ? (
              <ScrollView keyboardShouldPersistTaps="handled">
                <Text style={s.sheetTitle}>Add a poll</Text>
                <TextInput
                  autoFocus
                  onChangeText={(question) =>
                    setDraft((value) => ({ ...value, question }))
                  }
                  placeholder="Ask a question"
                  placeholderTextColor={colors.faint}
                  style={s.sheetInput}
                  value={draft.question}
                />
                {draft.options.map((option, index) => (
                  <TextInput
                    key={index}
                    onChangeText={(text) =>
                      setDraft((value) => ({
                        ...value,
                        options: value.options.map((item, i) =>
                          i === index ? text : item,
                        ),
                      }))
                    }
                    placeholder={`Answer ${index + 1}`}
                    placeholderTextColor={colors.faint}
                    style={s.sheetInput}
                    value={option}
                  />
                ))}
                {draft.options.length < 4 ? (
                  <Pressable
                    onPress={() =>
                      setDraft((value) => ({
                        ...value,
                        options: [...value.options, ""],
                      }))
                    }
                  >
                    <Text style={s.inlineAdd}>＋ Add answer</Text>
                  </Pressable>
                ) : null}
                <Text style={s.visibilityLabel}>RESULTS</Text>
                <View style={s.visibilityRow}>
                  {[
                    ["SUBSCRIBERS", "Visible"],
                    ["CREATOR", "Only me"],
                  ].map(([value, label]) => (
                    <Pressable
                      key={value}
                      onPress={() =>
                        setDraft((item) => ({ ...item, visibility: value }))
                      }
                      style={[
                        s.visibilityChoice,
                        draft.visibility === value && s.visibilityChoiceOn,
                      ]}
                    >
                      <Text style={s.visibilityText}>{label}</Text>
                    </Pressable>
                  ))}
                </View>
                <SheetSave onPress={saveForm} />
              </ScrollView>
            ) : null}
            {voiceError ? <Text style={s.sheetError}>{voiceError}</Text> : null}
          </KeyboardAvoidingView>
        </View>
      </Modal>
      <GlobalLocationSheet visible={locationPickerOpen} value="" onClose={() => setLocationPickerOpen(false)} onSelect={(place) => { setLocationPickerOpen(false); append({ id: uid("place"), type: "KEY_POINT", text: place.label, metadata: { location: { label: place.label } } }); }} />
    </KeyboardAvoidingView>
  );
}

function RichTextValue({ ranges, text }: { ranges: ReturnType<typeof readRichTextRanges>; text: string }) {
  return <Text style={s.richTextBase}>{richTextSegments(text, ranges).map((segment) => <Text key={`${segment.start}-${segment.end}`} style={{ color: segment.style.color, backgroundColor: segment.style.backgroundColor, fontWeight: segment.style.bold ? "900" : "500", fontStyle: segment.style.italic ? "italic" : "normal", fontSize: segment.style.size === "SMALL" ? 12 : segment.style.size === "LARGE" ? 20 : 16 }}>{segment.text}</Text>)}</Text>;
}

function RichTextToolbar({ onApply, onInteract, top }: { onApply: (style: RichTextStyle | null) => void; onInteract: () => void; top: number }) {
  return <View onTouchStart={(event) => { event.stopPropagation(); onInteract(); }} style={[s.richToolbar, { top }]}><View style={s.richFormatRow}><FormatButton label="B" onPress={() => onApply({ bold: true })} textStyle={{ fontWeight: "900" }} /><FormatButton label="I" onPress={() => onApply({ italic: true })} textStyle={{ fontStyle: "italic" }} /><FormatButton label="S" onPress={() => onApply({ size: "SMALL" })} /><FormatButton label="L" onPress={() => onApply({ size: "LARGE" })} /><FormatButton label="Tx" onPress={() => onApply(null)} /></View><PaletteRow colors={RICH_TEXT_COLORS} label="Aa" onPick={(color) => onApply({ color })} round /><PaletteRow colors={RICH_TEXT_COLORS} label="Fill" onPick={(backgroundColor) => onApply({ backgroundColor })} /><PaletteRow colors={MUTED_TEXT_COLORS} label="Tone" onPick={(color) => onApply({ color })} /></View>;
}

function FormatButton({ label, onPress, textStyle }: { label: string; onPress: () => void; textStyle?: object }) { return <Pressable onPress={onPress} style={s.formatButton}><Text style={[s.formatButtonText, textStyle]}>{label}</Text></Pressable>; }
function PaletteRow({ colors: palette, label, onPick, round = false }: { colors: readonly string[]; label: string; onPick: (color: string) => void; round?: boolean }) { return <View style={s.paletteRow}><Text style={s.paletteLabel}>{label}</Text><ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false}>{palette.map((color) => <Pressable accessibilityLabel={`${label} ${color}`} key={color} onPress={() => onPick(color)} style={[s.colorSwatch, round && s.colorSwatchRound, { backgroundColor: color }]} />)}</ScrollView></View>; }

function CanvasBlock({
  block,
  onChange,
  onDragChange,
  onReorder,
  onRemove,
}: {
  block: LocalBlock;
  onChange: (change: Partial<LocalBlock>) => void;
  onDragChange: (dragging: boolean) => void;
  onReorder: (offset: number) => void;
  onRemove: () => void;
}) {
  const dragY = useRef(new Animated.Value(0)).current;
  const liveDragSlot = useRef(0);
  const [dragging, setDragging] = useState(false);
  const reorderRef = useRef(onReorder);
  const dragChangeRef = useRef(onDragChange);
  reorderRef.current = onReorder;
  dragChangeRef.current = onDragChange;
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onShouldBlockNativeResponder: () => true,
    onPanResponderGrant: () => { liveDragSlot.current = 0; setDragging(true); dragChangeRef.current(true); dragY.setValue(0); },
    onPanResponderMove: (_, gesture) => {
      const slot = Math.round(gesture.dy / 88);
      const change = slot - liveDragSlot.current;
      if (change) {
        reorderRef.current(change);
        liveDragSlot.current = slot;
      }
      dragY.setValue(gesture.dy - slot * 88);
    },
    onPanResponderRelease: () => {
      setDragging(false);
      dragChangeRef.current(false);
      liveDragSlot.current = 0;
      Animated.spring(dragY, { toValue: 0, useNativeDriver: true, speed: 24, bounciness: 4 }).start();
    },
    onPanResponderTerminate: () => { liveDragSlot.current = 0; setDragging(false); dragChangeRef.current(false); Animated.spring(dragY, { toValue: 0, useNativeDriver: true }).start(); },
  })).current;
  useEffect(() => () => dragChangeRef.current(false), []);
  const metadata = (block.metadata || {}) as {
    overlayText?: string;
    overlayColor?: string;
    question?: string;
    options?: string[];
    transcript?: string;
    location?: { label?: string };
    listItems?: string[];
  };
  const listItems = block.type === "LIST"
    ? (metadata.listItems?.length ? metadata.listItems : String(block.text || "").split("\n")).length
      ? (metadata.listItems?.length ? metadata.listItems : String(block.text || "").split("\n"))
      : [""]
    : [];
  const updateListItems = (items: string[]) => onChange({ text: items.join("\n"), metadata: { ...metadata, listItems: items } });
  return (
    <Animated.View style={[s.canvasBlock, dragging && s.canvasBlockDragging, { transform: [{ translateY: dragY }] }]}>
      <View style={s.canvasControls}>
        <View accessibilityActions={[{ name: "increment", label: "Move content down" }, { name: "decrement", label: "Move content up" }]} accessibilityLabel="Drag to reorder content" accessibilityRole="adjustable" hitSlop={8} onAccessibilityAction={(event) => reorderRef.current(event.nativeEvent.actionName === "increment" ? 1 : -1)} {...pan.panHandlers} style={s.dragHandle}><Ionicons color={colors.muted} name="reorder-three-outline" size={21} /></View>
        <Pressable onPress={onRemove}>
          <Ionicons color={colors.faint} name="close" size={16} />
        </Pressable>
      </View>
      {block.type === "IMAGE" && block.asset ? (
        <View style={s.canvasImageWrap}>
          <Image source={{ uri: block.asset.uri }} style={s.canvasImage} />
          <TextInput
            maxLength={180}
            onChangeText={(overlayText) =>
              onChange({
                metadata: {
                  ...metadata,
                  overlayText,
                  overlayColor: metadata.overlayColor || "#ffffff",
                },
              })
            }
            placeholder="Write on photo…"
            placeholderTextColor="rgba(255,255,255,.7)"
            style={[s.imageOverlay, { color: metadata.overlayColor || "#fff" }]}
            value={metadata.overlayText || ""}
          />
        </View>
      ) : null}
      {block.type === "VIDEO" && block.asset ? <View style={[s.canvasImageWrap, s.video]}><Ionicons color={colors.blue} name="play-circle-outline" size={46} /><Text numberOfLines={1} style={s.muted}>{block.asset.name}</Text></View> : null}
      {block.type === "HIGHLIGHT" ? (
        <TextInput
          autoFocus={!block.text}
          multiline
          onChangeText={(text) => onChange({ text })}
          placeholder="Something worth remembering…"
          placeholderTextColor={colors.faint}
          style={s.markerBlock}
          value={block.text || ""}
        />
      ) : null}
      {block.type === "KEY_POINT" && metadata.location ? (
        <View style={s.locationChip}>
          <Ionicons color={colors.blue} name="location" size={13} />
          <TextInput autoFocus={!metadata.location.label} onChangeText={(label) => onChange({ text: label, metadata: { ...metadata, location: { label } } })} placeholder="Place" placeholderTextColor={colors.faint} style={[s.locationText, s.inlineBlockInput]} value={metadata.location.label || ""} />
        </View>
      ) : null}
      {block.type === "LIST" ? (
        <View style={s.listBlock}>
          <View style={s.inlineBlockLabel}><Ionicons color={colors.blue} name="list-outline" size={15} /><Text style={s.inlineBlockLabelText}>LIST</Text></View>
          {listItems.map((item, itemIndex) => <View key={itemIndex} style={s.listEditRow}><View style={s.listDot} /><TextInput autoFocus={!item && itemIndex === listItems.length - 1} maxLength={180} onChangeText={(text) => updateListItems(listItems.map((value, index) => index === itemIndex ? text : value))} onSubmitEditing={() => { if (itemIndex === listItems.length - 1 && listItems.length < 12) updateListItems([...listItems, ""]); }} placeholder={`Item ${itemIndex + 1}`} placeholderTextColor={colors.faint} returnKeyType={itemIndex === listItems.length - 1 ? "next" : "done"} style={s.listItemInput} value={item} />{listItems.length > 1 ? <Pressable accessibilityLabel={`Remove list item ${itemIndex + 1}`} onPress={() => updateListItems(listItems.filter((_, index) => index !== itemIndex))}><Ionicons color={colors.faint} name="close" size={15} /></Pressable> : null}</View>)}
          {listItems.length < 12 ? <Pressable onPress={() => updateListItems([...listItems, ""])}><Text style={s.listAddItem}>＋ Item</Text></Pressable> : null}
        </View>
      ) : null}
      {block.type === "LINK" ? (
        <View style={s.linkBlock}>
          <Ionicons color={colors.muted} name="link" size={18} />
          <View style={{ flex: 1 }}>
            <TextInput autoFocus={!block.label && !block.url} onChangeText={(label) => onChange({ label })} placeholder="Link title" placeholderTextColor={colors.faint} style={s.linkTitleInput} value={block.label || ""} />
            <TextInput autoCapitalize="none" onChangeText={(url) => onChange({ url })} placeholder="https://…" placeholderTextColor={colors.faint} style={s.linkUrlInput} value={block.url || ""} />
          </View>
        </View>
      ) : null}
      {block.type === "POLL" ? (
        <View style={s.pollBlock}>
          <View style={s.inlineBlockLabel}><Ionicons color={colors.blue} name="bar-chart-outline" size={15} /><Text style={s.inlineBlockLabelText}>POLL</Text></View>
          <TextInput autoFocus={!metadata.question} maxLength={180} onChangeText={(question) => onChange({ metadata: { ...metadata, question } })} placeholder="Ask a question" placeholderTextColor={colors.faint} style={s.pollQuestionInput} value={metadata.question || ""} />
          {(metadata.options || []).map((option, optionIndex) => (
            <View key={optionIndex} style={s.pollOption}><TextInput maxLength={100} onChangeText={(text) => onChange({ metadata: { ...metadata, options: (metadata.options || []).map((item, index) => index === optionIndex ? text : item) } })} placeholder={`Option ${optionIndex + 1}`} placeholderTextColor={colors.faint} style={s.pollOptionInput} value={option} /><Pressable accessibilityLabel={`Remove option ${optionIndex + 1}`} disabled={(metadata.options || []).length <= 2} onPress={() => onChange({ metadata: { ...metadata, options: (metadata.options || []).filter((_, index) => index !== optionIndex) } })}><Ionicons color={(metadata.options || []).length <= 2 ? "transparent" : colors.faint} name="close" size={14} /></Pressable></View>
          ))}
          {(metadata.options || []).length < 4 ? <Pressable onPress={() => onChange({ metadata: { ...metadata, options: [...(metadata.options || []), ""] } })}><Text style={s.pollAddOption}>＋ Option</Text></Pressable> : null}
        </View>
      ) : null}
      {block.type === "VOICE" && block.asset ? (
        <VoiceBlock block={block} onChange={onChange} />
      ) : null}
    </Animated.View>
  );
}

function VoiceBlock({
  block,
  onChange,
}: {
  block: LocalBlock;
  onChange: (change: Partial<LocalBlock>) => void;
}) {
  const player = useAudioPlayer(block.asset?.uri || null);
  const status = useAudioPlayerStatus(player);
  const metadata = (block.metadata || {}) as { transcript?: string };
  return (
    <View style={s.savedVoice}>
      <View style={s.voicePlayer}>
        <Pressable
          onPress={() => (status.playing ? player.pause() : player.play())}
          style={s.voicePlay}
        >
          <Ionicons
            color="#07101A"
            name={status.playing ? "pause" : "play"}
            size={14}
          />
        </Pressable>
        <View style={s.waveform}>
          {Array.from({ length: 28 }, (_, index) => (
            <View
              key={index}
              style={[s.waveBar, { height: 5 + ((index * 7) % 20) }]}
            />
          ))}
        </View>
        <Text style={s.voiceDuration}>
          {Math.floor((status.duration || 0) / 60)}:
          {String(Math.floor(status.duration || 0) % 60).padStart(2, "0")}
        </Text>
      </View>
      <TextInput
        multiline
        onChangeText={(transcript) =>
          onChange({ metadata: { ...metadata, transcript } })
        }
        placeholder="Transcript unavailable — tap to add text"
        placeholderTextColor={colors.faint}
        style={s.transcript}
        value={metadata.transcript || ""}
      />
    </View>
  );
}
function SheetSave({ onPress }: { onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={s.sheetSave}>
      <Text style={s.sheetSaveText}>Add to chapter</Text>
    </Pressable>
  );
}

function SeenPreview({
  cover,
  title,
  summary,
  chapters,
  pricingMode,
  onBack,
}: {
  cover: Asset | null;
  title: string;
  summary: string;
  chapters: LocalChapter[];
  pricingMode: SeenPricingMode;
  onBack: () => void;
}) {
  return (
    <View style={s.previewScreen}>
      <ScrollView contentContainerStyle={{ paddingBottom: 60 }}>
        <Pressable onPress={onBack} style={s.previewBack}>
          <Ionicons color="#fff" name="chevron-back" size={23} />
        </Pressable>
        {cover?.type.startsWith("image/") ? (
          <Image source={{ uri: cover.uri }} style={s.previewImage} />
        ) : (
          <View style={[s.previewImage, s.video]}>
            <Ionicons color={colors.blue} name="videocam" size={40} />
          </View>
        )}
        <View style={s.previewCopy}>
          <Text style={s.previewTitle}>{title || "Untitled Seen"}</Text>
          <Text style={s.previewSummary}>{summary}</Text>
          {chapters.map((chapter, index) => (
            <View key={chapter.id} style={s.previewChapter}>
              <Text style={s.previewNumber}>
                {String(index + 1).padStart(2, "0")}
              </Text>
              <Text style={s.previewChapterTitle}>
                {chapter.title || `Chapter ${index + 1}`}
              </Text>
              {pricingMode === "ONE_TIME" ? <View style={s.previewAccess}><Ionicons color={chapter.isPreview ? colors.blue : colors.faint} name={chapter.isPreview ? "eye-outline" : "lock-closed-outline"} size={12} /><Text style={s.previewAccessText}>{chapter.isPreview ? "Free preview" : "Locked after purchase"}</Text></View> : null}
              {(pricingMode !== "ONE_TIME" || chapter.isPreview) ? chapter.blocks.map((block) => (
                <PreviewBlock block={block} key={block.id} />
              )) : <View style={s.lockedPreview}><Ionicons color={colors.faint} name="lock-closed" size={21} /><Text style={s.lockedPreviewText}>This chapter unlocks with the Paid Seen.</Text></View>}
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}
function PreviewBlock({ block }: { block: LocalBlock }) {
  const metadata = (block.metadata || {}) as {
    overlayText?: string;
    question?: string;
    options?: string[];
    transcript?: string;
    location?: { label?: string };
    listItems?: string[];
  };
  if (block.type === "IMAGE" && block.asset)
    return (
      <View style={{ marginBottom: 12 }}>
        <Image source={{ uri: block.asset.uri }} style={s.previewBlockImage} />
        {metadata.overlayText ? (
          <Text style={s.previewImageOverlay}>{metadata.overlayText}</Text>
        ) : null}
      </View>
    );
  if (block.type === "VIDEO" && block.asset) return <View style={[s.previewBlockImage, s.video]}><Ionicons color={colors.blue} name="play-circle-outline" size={42} /><Text numberOfLines={1} style={s.muted}>{block.asset.name}</Text></View>;
  if (block.type === "POLL")
    return (
      <View style={s.pollBlock}>
        <Text style={s.pollQuestion}>{metadata.question}</Text>
        {(metadata.options || []).map((option) => (
          <View key={option} style={s.pollOption}>
            <Text style={s.pollOptionText}>{option}</Text>
          </View>
        ))}
      </View>
    );
  if (block.type === "LIST")
    return <View style={s.readerListPreview}>{(metadata.listItems || String(block.text || "").split("\n").filter(Boolean)).map((item, index) => <View key={index} style={s.readerListPreviewRow}><View style={s.listDot} /><Text style={s.readerListPreviewText}>{item}</Text></View>)}</View>;
  if (block.type === "LINK")
    return (
      <View style={s.linkBlock}>
        <Ionicons color={colors.muted} name="link" size={18} />
        <View>
          <Text style={s.linkTitle}>{block.label}</Text>
          <Text style={s.linkUrl}>{block.url}</Text>
        </View>
      </View>
    );
  if (block.type === "VOICE")
    return (
      <View>
        <View style={s.voicePlayer}>
          <Ionicons color="#07101A" name="play" size={14} />
          <View style={s.waveform}>
            {Array.from({ length: 28 }, (_, index) => (
              <View
                key={index}
                style={[s.waveBar, { height: 5 + ((index * 7) % 20) }]}
              />
            ))}
          </View>
        </View>
        <Text style={s.previewBlock}>{metadata.transcript}</Text>
      </View>
    );
  if (metadata.location?.label)
    return (
      <View style={s.locationChip}>
        <Ionicons color={colors.blue} name="location" size={13} />
        <Text style={s.locationText}>{metadata.location.label}</Text>
      </View>
    );
  if (block.type === "TEXT") {
    const ranges = readRichTextRanges(block.metadata, (block.text || "").length);
    if (ranges.length) return <View style={s.previewBlock}><RichTextValue ranges={ranges} text={block.text || ""} /></View>;
  }
  return (
    <Text
      style={[s.previewBlock, block.type === "HIGHLIGHT" && s.previewHighlight]}
    >
      {block.text}
    </Text>
  );
}
function MediaButton({
  icon,
  label,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={s.mediaButton}>
      <Ionicons color={colors.blue} name={icon} size={20} />
      <Text style={s.mediaButtonText}>{label}</Text>
    </Pressable>
  );
}
function Tool({
  icon,
  label,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={s.tool}>
      <Ionicons color={colors.blue} name={icon} size={20} />
      <Text style={s.toolText}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  header: {
    paddingTop: Platform.OS === "ios" ? 54 : 20,
    paddingHorizontal: 18,
    paddingBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  circle: {
    width: 38,
    height: 38,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,.07)",
    alignItems: "center",
    justifyContent: "center",
  },
  headerCopy: { flex: 1, minWidth: 0 },
  headerTitle: { color: "#fff", fontSize: 19, fontWeight: "900" },
  headerSub: { color: colors.faint, fontSize: 9.5, marginTop: 2 },
  previewButton: {
    flexDirection: "row",
    gap: 5,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  previewText: { color: colors.blue, fontSize: 11, fontWeight: "800" },
  content: { padding: 18, paddingBottom: 50 },
  mediaRow: { flexDirection: "row", gap: 8 },
  mediaButton: {
    flex: 1,
    height: 76,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: "rgba(156,203,255,.28)",
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  mediaButtonText: { color: colors.muted, fontSize: 10, fontWeight: "700" },
  cover: {
    height: 210,
    borderRadius: 18,
    overflow: "hidden",
    backgroundColor: colors.surface,
  },
  video: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#111722",
    gap: 8,
  },
  muted: { color: colors.muted, fontSize: 11 },
  removeCover: {
    position: "absolute",
    top: 10,
    right: 10,
    width: 30,
    height: 30,
    borderRadius: 16,
    backgroundColor: "rgba(5,7,10,.7)",
    alignItems: "center",
    justifyContent: "center",
  },
  titleInput: {
    color: "#fff",
    fontSize: 17,
    fontWeight: "800",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 14,
    minHeight: 52,
    paddingHorizontal: 14,
    marginTop: 14,
  },
  summaryInput: {
    color: "#fff",
    fontSize: 13,
    lineHeight: 20,
    minHeight: 88,
    padding: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 14,
    marginTop: 10,
  },
  sectionHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 22,
  },
  label: {
    color: colors.faint,
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1.3,
    marginTop: 14,
    marginBottom: 9,
  },
  mini: { color: colors.faint, fontSize: 10 },
  help: { color: colors.faint, fontSize: 10.5, lineHeight: 16, marginTop: 6 },
  chapterList: { gap: 9, marginTop: 11 },
  chapterCard: {
    minHeight: 67,
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 15,
  },
  chapterNumber: {
    width: 27,
    height: 27,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(156,203,255,.12)",
  },
  chapterNumberText: { color: colors.blue, fontSize: 11, fontWeight: "900" },
  chapterCopy: { flex: 1, marginLeft: 11 },
  chapterAccess: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 4 },
  chapterAccessText: { color: colors.faint, fontSize: 8, fontWeight: "900", letterSpacing: .7 },
  chapterAccessPreview: { color: colors.blue },
  chapterTitle: { color: "#fff", fontSize: 13.5, fontWeight: "800" },
  chapterMeta: { color: colors.faint, fontSize: 10.5, marginTop: 4 },
  chapterActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  addChapter: {
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: "rgba(156,203,255,.30)",
    alignItems: "center",
    justifyContent: "center",
  },
  addChapterText: { color: colors.blue, fontSize: 12.5, fontWeight: "800" },
  priceCard: { marginTop: 18, padding: 15, borderRadius: 17, borderWidth: 1, borderColor: "rgba(156,203,255,.25)", backgroundColor: "rgba(156,203,255,.06)" },
  priceHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  priceTitle: { color: colors.text, fontSize: 14, fontWeight: "900" },
  priceHelp: { color: colors.faint, fontSize: 10, marginTop: 3 },
  priceValue: { color: "#BFE3FF", fontSize: 16, fontWeight: "900" },
  pricePresets: { flexDirection: "row", gap: 7, marginTop: 13 },
  pricePreset: { flex: 1, minHeight: 38, alignItems: "center", justifyContent: "center", borderRadius: 11, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  pricePresetOn: { borderColor: colors.blue, backgroundColor: "rgba(156,203,255,.14)" },
  pricePresetText: { color: colors.muted, fontSize: 11, fontWeight: "800" },
  pricePresetTextOn: { color: colors.blue },
  priceInput: { minHeight: 42, marginTop: 9, paddingHorizontal: 12, borderRadius: 11, borderWidth: 1, borderColor: colors.line, color: colors.text, backgroundColor: colors.surface, fontSize: 12 },
  setting: {
    marginTop: 20,
    minHeight: 50,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.line,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  settingLabel: {
    flex: 1,
    color: colors.muted,
    fontSize: 13,
    fontWeight: "700",
  },
  settingValue: { color: colors.muted, fontSize: 12 },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
    paddingVertical: 10,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  chipOn: {
    borderColor: colors.blue,
    backgroundColor: "rgba(156,203,255,.12)",
  },
  chipText: { color: colors.muted, fontSize: 11, fontWeight: "700" },
  chipTextOn: { color: colors.blue },
  error: {
    color: colors.danger,
    fontSize: 12,
    textAlign: "center",
    marginTop: 14,
  },
  progress: {
    color: colors.blue,
    fontSize: 11,
    textAlign: "center",
    marginTop: 10,
  },
  publish: { marginTop: 14, borderRadius: 14, overflow: "hidden" },
  disabled: { opacity: 0.6 },
  publishInner: {
    minHeight: 52,
    alignItems: "center",
    justifyContent: "center",
  },
  publishText: { color: "#07101A", fontSize: 15, fontWeight: "900" },
  editorHeader: {
    paddingTop: Platform.OS === "ios" ? 54 : 20,
    paddingHorizontal: 18,
    paddingBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  editorTitle: {
    flex: 1,
    color: "#fff",
    fontSize: 17,
    fontWeight: "800",
    paddingVertical: 8,
  },
  done: { color: colors.blue, fontWeight: "900", fontSize: 13 },
  editorContent: { padding: 18, paddingBottom: 70 },
  editorHint: { color: colors.faint, fontSize: 11, marginBottom: 12 },
  block: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 16,
    padding: 12,
    marginBottom: 10,
  },
  blockHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 8,
  },
  blockKind: { flex: 1, flexDirection: "row", gap: 7, alignItems: "center" },
  blockKindText: {
    color: colors.blue,
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  blockInput: {
    color: "#fff",
    minHeight: 48,
    fontSize: 13,
    lineHeight: 20,
    padding: 8,
    backgroundColor: colors.surface2,
    borderRadius: 10,
  },
  storyInput: { minHeight: 120 },
  pollInput: {
    color: "#fff",
    height: 42,
    paddingHorizontal: 11,
    backgroundColor: colors.surface2,
    borderRadius: 10,
    marginTop: 7,
    fontSize: 12,
  },
  inlineAdd: {
    color: colors.blue,
    fontSize: 11,
    fontWeight: "800",
    paddingTop: 10,
  },
  blockImage: { width: "100%", height: 190, borderRadius: 12 },
  toolGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  tool: {
    width: "100%",
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  toolText: { color: colors.text, fontSize: 12, fontWeight: "800" },
  composeBack: {
    width: 31,
    height: 31,
    alignItems: "center",
    justifyContent: "center",
  },
  saveLater: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingVertical: 7,
  },
  saveLaterText: { color: colors.blue, fontSize: 10, fontWeight: "800" },
  chapterTitleInput: {
    color: "#fff",
    fontSize: 13.5,
    fontWeight: "800",
    padding: 0,
  },
  editStory: {
    color: colors.blue,
    fontSize: 11,
    fontWeight: "700",
    marginTop: 6,
  },
  settingsList: {
    marginTop: 19,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  composeSetting: {
    minHeight: 49,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  composeSettingLabel: {
    flex: 1,
    color: colors.muted,
    fontSize: 13,
    fontWeight: "700",
  },
  composeSettingValue: { maxWidth: 135, color: colors.muted, fontSize: 12 },
  toggle: {
    width: 34,
    height: 20,
    borderRadius: 10,
    padding: 2,
    backgroundColor: "rgba(255,255,255,.14)",
  },
  toggleOn: { backgroundColor: colors.blue },
  toggleKnob: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#fff",
  },
  toggleKnobOn: { marginLeft: 14 },
  cancel: { height: 43, alignItems: "center", justifyContent: "center" },
  cancelText: { color: colors.muted, fontSize: 12, fontWeight: "700" },
  settingsSheet: {
    maxHeight: "88%",
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    backgroundColor: "#0C0F14",
    paddingHorizontal: 20,
    paddingTop: 30,
    paddingBottom: Platform.OS === "ios" ? 34 : 20,
  },
  settingsSheetHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  settingsSheetContent: { paddingTop: 8, paddingBottom: 30 },
  audienceOptions: { marginTop: 8, paddingBottom: 10 },
  audienceOption: { minHeight: 64, flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderBottomColor: colors.line, gap: 12 },
  audienceIcon: { width: 28, alignItems: "center", justifyContent: "center" },
  audienceCopy: { flex: 1 },
  audienceLabel: { color: "#fff", fontSize: 13, fontWeight: "700" },
  audienceLabelOn: { color: colors.blue },
  audienceDetail: { color: colors.faint, fontSize: 11, lineHeight: 16, marginTop: 3 },
  peopleHelp: { color: colors.muted, fontSize: 12, lineHeight: 19, marginBottom: 12 },
  peopleScroller: { maxHeight: 330, marginTop: 8 },
  peopleList: { paddingBottom: 8 },
  personRow: { minHeight: 61, flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderBottomColor: colors.line, gap: 12 },
  personAvatar: { width: 38, height: 38, borderRadius: 19, overflow: "hidden", backgroundColor: colors.surface2, alignItems: "center", justifyContent: "center" },
  personInitial: { color: colors.blue, fontSize: 13, fontWeight: "800" },
  personCopy: { flex: 1 },
  personHandle: { color: "#fff", fontSize: 13, fontWeight: "700" },
  personReason: { color: colors.faint, fontSize: 11, marginTop: 4 },
  personSelected: { width: 23, height: 23, borderRadius: 12, backgroundColor: colors.blue, alignItems: "center", justifyContent: "center" },
  sheetOption: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    paddingHorizontal: 4,
  },
  sheetOptionOn: { backgroundColor: "rgba(156,203,255,.06)" },
  sheetOptionLabel: { color: "#fff", fontSize: 13, fontWeight: "700" },
  sheetOptionDetail: { color: colors.faint, fontSize: 10, marginTop: 3 },
  coverSheetPreview: {
    height: 128,
    borderRadius: 16,
    backgroundColor: colors.surface2,
    alignItems: "center",
    justifyContent: "center",
  },
  createSeries: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 14,
  },
  seriesSheetHelp: { color: colors.faint, fontSize: 12, lineHeight: 18, marginBottom: 14 },
  seriesPills: { gap: 8 },
  seriesPill: { minHeight: 46, paddingHorizontal: 15, borderWidth: 1, borderColor: colors.line, borderRadius: 14, backgroundColor: "rgba(255,255,255,.025)", flexDirection: "row", alignItems: "center", gap: 10 },
  seriesPillOn: { borderColor: colors.blue, backgroundColor: "rgba(156,203,255,.10)" },
  seriesPillText: { flex: 1, color: "#fff", fontSize: 13, fontWeight: "700" },
  seriesEmpty: { color: colors.faint, fontSize: 11, lineHeight: 17, paddingVertical: 12 },
  seriesCreateButton: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.blue, alignItems: "center", justifyContent: "center" },
  seriesNone: { minHeight: 45, marginTop: 14, alignItems: "center", justifyContent: "center" },
  seriesNoneText: { color: colors.muted, fontSize: 13, fontWeight: "700" },
  settingsHelp: {
    color: colors.faint,
    fontSize: 11,
    lineHeight: 17,
    textAlign: "center",
    marginVertical: 12,
  },
  emptySheet: { alignItems: "center", paddingTop: 16 },
  chapterCanvas: { flex: 1, backgroundColor: "#070A0E" },
  canvasHeader: {
    paddingTop: Platform.OS === "ios" ? 54 : 34,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  canvasTitle: {
    flex: 1,
    color: "rgba(255,255,255,.72)",
    fontSize: 14,
    fontWeight: "800",
    padding: 0,
  },
  canvasTitleRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  canvasHint: {
    marginTop: 8,
    color: "rgba(255,255,255,.25)",
    fontSize: 9,
    fontWeight: "700",
  },
  canvasDone: {
    minWidth: 65,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 99,
    backgroundColor: "#79AEE5",
  },
  canvasDoneText: { color: "#07101A", fontSize: 11, fontWeight: "900" },
  canvasContent: { padding: 20, paddingBottom: 120 },
  canvasStory: {
    minHeight: 300,
    color: "rgba(255,255,255,.82)",
    fontSize: 16,
    fontWeight: "500",
    lineHeight: 27,
    padding: 0,
  },
  canvasStoryShell: { position: "relative", minHeight: 300 },
  canvasStoryShellFormatting: { zIndex: 30 },
  canvasStoryRichInput: { color: "transparent" },
  richEditorOverlay: { position: "absolute", zIndex: 0, top: 0, right: 0, left: 0 },
  richTextBase: { color: "rgba(255,255,255,.82)", fontSize: 16, fontWeight: "500", lineHeight: 27 },
  canvasStoryHidden: { minHeight: 1, height: 1, opacity: 0, padding: 0 },
  canvasBlock: { position: "relative", zIndex: 1, marginTop: 18 },
  canvasBlockDragging: { zIndex: 20, opacity: .88, elevation: 14 },
  canvasControls: {
    position: "absolute",
    top: -18,
    right: 0,
    zIndex: 4,
    flexDirection: "row",
    gap: 12,
    paddingVertical: 4,
  },
  dragHandle: { minWidth: 38, minHeight: 32, alignItems: "center", justifyContent: "center", borderRadius: 10, backgroundColor: "rgba(16,20,27,.9)" },
  floatingAdd: {
    position: "absolute",
    left: 20,
    bottom: Platform.OS === "ios" ? 31 : 23,
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,.16)",
    backgroundColor: "rgba(8,11,15,.9)",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 6,
  },
  richToolbar: { position: "absolute", zIndex: 40, right: 0, left: 0, gap: 7, padding: 11, borderWidth: 1, borderColor: "rgba(255,255,255,.1)", borderRadius: 17, backgroundColor: "rgba(16,20,27,.98)", shadowColor: "#000", shadowOpacity: .5, shadowRadius: 16, elevation: 15 },
  richFormatRow: { flexDirection: "row", gap: 7 },
  formatButton: { width: 34, height: 30, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.line, borderRadius: 8, backgroundColor: "rgba(255,255,255,.035)" },
  formatButtonText: { color: colors.text, fontSize: 11, fontWeight: "700" },
  paletteRow: { minHeight: 22, flexDirection: "row", alignItems: "center", gap: 8 },
  paletteLabel: { width: 31, color: colors.muted, fontSize: 9, fontWeight: "800" },
  colorSwatch: { width: 19, height: 19, marginRight: 7, borderRadius: 5, borderWidth: 1, borderColor: "rgba(255,255,255,.2)" },
  colorSwatchRound: { borderRadius: 10 },
  sheetWrap: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(2,4,7,.56)",
  },
  editorSheet: {
    maxHeight: "72%",
    minHeight: 205,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderTopWidth: 1,
    borderColor: "rgba(255,255,255,.06)",
    backgroundColor: "#0C0F14",
    paddingHorizontal: 18,
    paddingTop: 31,
    paddingBottom: Platform.OS === "ios" ? 34 : 20,
  },
  sheetHandle: {
    position: "absolute",
    top: 11,
    left: "50%",
    width: 32,
    height: 4,
    marginLeft: -16,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,.3)",
  },
  sheetTitle: {
    color: "#fff",
    fontSize: 17,
    fontWeight: "900",
    marginBottom: 14,
  },
  sheetTools: { width: "100%" },
  mediaChoices: { gap: 10 },
  mediaChoice: { minHeight: 68, flexDirection: "row", alignItems: "center", gap: 13, paddingHorizontal: 15, borderWidth: 1, borderColor: colors.line, borderRadius: 15, backgroundColor: "rgba(255,255,255,.035)" },
  mediaChoiceTitle: { color: colors.text, fontSize: 13, fontWeight: "900" },
  mediaChoiceCopy: { color: colors.faint, fontSize: 10, marginTop: 3 },
  sheetInline: { flexDirection: "row", alignItems: "center", gap: 12 },
  sheetInput: {
    minHeight: 43,
    flex: 1,
    borderWidth: 1,
    borderColor: "rgba(129,184,239,.5)",
    borderRadius: 14,
    color: "#fff",
    fontSize: 12,
    paddingHorizontal: 13,
    marginBottom: 9,
  },
  sheetTextArea: { minHeight: 118, paddingTop: 12, textAlignVertical: "top" },
  sheetAction: { color: "#86BCF1", fontWeight: "900", paddingHorizontal: 5 },
  sheetSave: {
    height: 45,
    marginTop: 10,
    borderRadius: 13,
    backgroundColor: "#83B9EF",
    alignItems: "center",
    justifyContent: "center",
  },
  sheetSaveText: { color: "#07101A", fontWeight: "900", fontSize: 13 },
  sheetError: {
    color: colors.danger,
    fontSize: 11,
    textAlign: "center",
    marginTop: 10,
  },
  placeResult: {
    minHeight: 43,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  placeText: { color: colors.muted, fontSize: 12 },
  voiceSheet: { alignItems: "center", minHeight: 265 },
  recordButton: {
    width: 78,
    height: 78,
    borderRadius: 39,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#8BC4FA",
    borderWidth: 1,
    borderColor: "rgba(139,196,250,.65)",
  },
  recordButtonLive: {
    backgroundColor: "rgba(241,120,120,.13)",
    borderColor: "rgba(241,120,120,.6)",
  },
  stopSquare: {
    width: 20,
    height: 20,
    borderRadius: 5,
    backgroundColor: "#DF7771",
  },
  voiceTitle: { color: "#fff", fontSize: 18, fontWeight: "900", marginTop: 17 },
  voiceCopy: {
    maxWidth: 330,
    color: colors.muted,
    fontSize: 11,
    lineHeight: 17,
    textAlign: "center",
    marginTop: 6,
  },
  recordTime: {
    color: "#DF7771",
    fontSize: 12,
    fontWeight: "800",
    marginTop: 10,
  },
  visibilityLabel: {
    color: colors.faint,
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1.2,
    marginTop: 10,
  },
  visibilityRow: { flexDirection: "row", gap: 8, marginTop: 8 },
  visibilityChoice: {
    flex: 1,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 13,
    borderWidth: 1,
    borderColor: colors.line,
  },
  visibilityChoiceOn: {
    borderColor: colors.blue,
    backgroundColor: "rgba(156,203,255,.1)",
  },
  visibilityText: { color: colors.muted, fontSize: 11, fontWeight: "800" },
  canvasImageWrap: {
    height: 250,
    borderRadius: 15,
    overflow: "hidden",
    backgroundColor: colors.surface,
  },
  canvasImage: { width: "100%", height: "100%" },
  imageOverlay: {
    position: "absolute",
    right: 16,
    bottom: 14,
    left: 16,
    color: "#fff",
    fontSize: 18,
    fontWeight: "800",
    textAlign: "center",
    textShadowColor: "#000",
    textShadowRadius: 6,
  },
  markerBlock: {
    minHeight: 75,
    borderLeftWidth: 3,
    borderLeftColor: colors.blue,
    color: colors.blue,
    fontSize: 18,
    fontWeight: "800",
    lineHeight: 26,
    paddingLeft: 14,
  },
  locationChip: {
    alignSelf: "flex-start",
    minHeight: 31,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: "rgba(129,184,239,.42)",
    borderRadius: 99,
    paddingHorizontal: 11,
  },
  locationText: { color: colors.blue, fontSize: 10, fontWeight: "800" },
  inlineBlockInput: { flex: 1, minHeight: 34, paddingVertical: 0 },
  inlineBlockLabel: { flexDirection: "row", alignItems: "center", gap: 7, marginBottom: 8 }, inlineBlockLabelText: { color: colors.blue, fontSize: 9, fontWeight: "900", letterSpacing: 1.1 },
  listBlock: { gap: 9, paddingVertical: 5 },
  listEditor: { minHeight: 84, padding: 11, borderWidth: 1, borderColor: colors.line, borderRadius: 12, backgroundColor: "rgba(255,255,255,.025)", color: colors.text, fontSize: 14, lineHeight: 22 },
  listEditRow: { minHeight: 43, flexDirection: "row", alignItems: "center", gap: 9, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.line, borderRadius: 12, backgroundColor: "rgba(255,255,255,.025)" },
  listItemInput: { flex: 1, minHeight: 41, paddingVertical: 0, color: colors.text, fontSize: 13 }, listAddItem: { color: colors.blue, fontSize: 10.5, fontWeight: "800", paddingTop: 3, paddingLeft: 2 },
  readerListPreview: { gap: 8, marginBottom: 12 }, readerListPreviewRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 }, readerListPreviewText: { flex: 1, color: colors.text, fontSize: 14, lineHeight: 21 },
  listRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  listDot: {
    width: 5,
    height: 5,
    marginTop: 8,
    borderRadius: 3,
    backgroundColor: "#fff",
  },
  listText: {
    flex: 1,
    color: "rgba(255,255,255,.94)",
    fontSize: 14,
    lineHeight: 21,
  },
  linkBlock: {
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 14,
    backgroundColor: "#181E27",
    paddingHorizontal: 14,
  },
  linkTitle: { color: "#fff", fontSize: 12, fontWeight: "800" },
  linkUrl: { color: colors.faint, fontSize: 9, marginTop: 3 },
  linkTitleInput: { minHeight: 32, paddingVertical: 2, color: colors.text, fontSize: 12, fontWeight: "800" }, linkUrlInput: { minHeight: 30, paddingVertical: 2, color: colors.muted, fontSize: 10 },
  pollBlock: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 14,
    backgroundColor: "#181E27",
    padding: 14,
  },
  pollQuestion: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "800",
    marginBottom: 9,
  },
  pollQuestionInput: { minHeight: 38, paddingVertical: 4, color: colors.text, fontSize: 13, fontWeight: "800" },
  pollOption: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    borderWidth: 1,
    borderColor: "rgba(129,184,239,.35)",
    borderRadius: 99,
    paddingHorizontal: 14,
    marginTop: 7,
  },
  pollOptionText: { color: colors.muted, fontSize: 11 },
  pollOptionInput: { flex: 1, minHeight: 38, paddingVertical: 0, color: colors.text, fontSize: 11 }, pollAddOption: { color: colors.blue, fontSize: 10, fontWeight: "800", paddingTop: 10, paddingLeft: 2 },
  savedVoice: { gap: 10 },
  voicePlayer: {
    width: 250,
    height: 50,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: "rgba(129,184,239,.28)",
    borderRadius: 14,
    backgroundColor: "#171E28",
    paddingHorizontal: 12,
  },
  voicePlay: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#8BC4FA",
    alignItems: "center",
    justifyContent: "center",
  },
  waveform: {
    flex: 1,
    height: 28,
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    overflow: "hidden",
  },
  waveBar: {
    width: 2,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,.7)",
  },
  voiceDuration: { color: colors.blue, fontSize: 9, fontWeight: "800" },
  transcript: {
    color: "rgba(255,255,255,.94)",
    fontSize: 16,
    lineHeight: 26,
    minHeight: 44,
    padding: 0,
  },
  previewScreen: { flex: 1, backgroundColor: "#07090D" },
  previewBack: {
    position: "absolute",
    zIndex: 3,
    left: 18,
    top: Platform.OS === "ios" ? 54 : 20,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(7,9,13,.7)",
    alignItems: "center",
    justifyContent: "center",
  },
  previewImage: { width: "100%", height: 360, backgroundColor: colors.surface },
  previewCopy: { padding: 20 },
  previewTitle: { color: "#fff", fontSize: 27, fontWeight: "900" },
  previewSummary: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 21,
    marginTop: 8,
  },
  previewChapter: {
    marginTop: 30,
    paddingTop: 16,
    borderTopWidth: 1,
    borderColor: colors.line,
  },
  previewNumber: {
    color: colors.blue,
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 2,
  },
  previewChapterTitle: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "800",
    marginTop: 5,
    marginBottom: 12,
  },
  previewAccess: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: -6, marginBottom: 13 },
  previewAccessText: { color: colors.faint, fontSize: 10, fontWeight: "800" },
  lockedPreview: { minHeight: 92, alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 15, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  lockedPreviewText: { color: colors.faint, fontSize: 11, fontWeight: "700" },
  previewBlock: {
    color: "#DCE2EA",
    fontSize: 14,
    lineHeight: 22,
    marginBottom: 12,
  },
  previewHighlight: {
    color: colors.blue,
    fontSize: 17,
    fontWeight: "800",
    borderLeftWidth: 2,
    borderLeftColor: colors.blue,
    paddingLeft: 12,
  },
  previewBlockImage: {
    width: "100%",
    height: 210,
    borderRadius: 15,
    marginBottom: 12,
  },
  previewImageOverlay: {
    position: "absolute",
    right: 14,
    bottom: 25,
    left: 14,
    color: "#fff",
    fontSize: 18,
    fontWeight: "800",
    textAlign: "center",
    textShadowColor: "#000",
    textShadowRadius: 6,
  },
  flowScreen: { flex: 1, backgroundColor: "#080B0F" },
  flowHeader: { minHeight: Platform.OS === "ios" ? 104 : 78, paddingTop: Platform.OS === "ios" ? 48 : 22, paddingHorizontal: 18, flexDirection: "row", alignItems: "center", gap: 12 },
  flowBack: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,.06)" },
  flowHeaderCopy: { flex: 1, minWidth: 0 }, flowTitle: { color: colors.text, fontSize: 20, fontWeight: "900", letterSpacing: -.45 }, flowSubtitle: { color: colors.faint, fontSize: 10.5, marginTop: 3 },
  aboutBody: { paddingHorizontal: 18, paddingTop: 5, paddingBottom: 120 },
  paidAboutBody: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 124 },
  paidChaptersBody: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 60 }, paidChaptersIntro: { color: colors.text, fontSize: 12.5, lineHeight: 20, marginBottom: 14 }, paidChapterCount: { color: colors.muted, fontSize: 10, lineHeight: 15, marginTop: -8, marginBottom: 22 },
  addPagePlus: { color: colors.blue, fontSize: 24, textAlign: "center" }, addPageText: { color: colors.blue, fontSize: 10, fontWeight: "800", textAlign: "center" },
  buyerViewPill: { height: 34, flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 13, borderRadius: 99, backgroundColor: "rgba(255,255,255,.06)" }, buyerViewText: { color: colors.muted, fontSize: 10.5, fontWeight: "800" },
  paidPublishBody: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 60 },
  paidPublishHero: { flexDirection: "row", alignItems: "center", gap: 13 }, paidPublishCover: { width: 112, aspectRatio: 16 / 10, overflow: "hidden", borderRadius: 12, backgroundColor: colors.surface2 }, paidPublishSignature: { color: colors.text, fontSize: 13, fontWeight: "900", textAlign: "center", margin: 12 }, paidPublishCopy: { flex: 1, minWidth: 0 }, paidPublishTitle: { color: colors.text, fontSize: 15, lineHeight: 20, fontWeight: "900" }, paidPublishMeta: { color: colors.faint, fontSize: 10.5, marginTop: 4 }, paidPublishEdit: { color: colors.faint, fontSize: 10.5 },
  paidPublishSectionHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 23, marginBottom: 10 }, paidPublishPages: { gap: 9, paddingBottom: 4 }, paidPublishPage: { width: 96, height: 122, padding: 11, justifyContent: "space-between", borderWidth: 1, borderColor: colors.line, borderRadius: 14, backgroundColor: "rgba(255,255,255,.025)" }, addPublishPage: { alignItems: "center", justifyContent: "center", borderStyle: "dashed", borderColor: "rgba(156,203,255,.4)" },
  previewExplanation: { flexDirection: "row", alignItems: "flex-start", gap: 7, marginTop: 10 }, previewExplanationText: { flex: 1, color: colors.muted, fontSize: 10.5, lineHeight: 16 },
  prototypePriceCard: { padding: 15, marginTop: 16, borderWidth: 1, borderColor: colors.line, borderRadius: 18, backgroundColor: "rgba(255,255,255,.03)" }, prototypePricePreset: { flex: 1, height: 42, alignItems: "center", justifyContent: "center", borderRadius: 13, backgroundColor: "rgba(255,255,255,.05)" }, prototypePricePresetOn: { backgroundColor: "#EDEFF3" },
  suggestedRow: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 10 }, suggestedBadge: { color: colors.blue, fontSize: 8, fontWeight: "900", backgroundColor: "rgba(156,203,255,.1)", paddingHorizontal: 7, paddingVertical: 3, borderRadius: 99 }, suggestedText: { flex: 1, color: colors.muted, fontSize: 10 }, priceAside: { color: colors.faint, fontSize: 9.5, marginTop: 4 },
  paidPublishSettings: { marginTop: 4, borderTopWidth: 1, borderTopColor: colors.line }, publishFootnote: { color: colors.faint, fontSize: 9.5, textAlign: "center", marginTop: 9 }, paidSaveLater: { minHeight: 40, alignItems: "center", justifyContent: "center", marginTop: 5 }, paidSaveLaterText: { color: colors.muted, fontSize: 10.5, fontWeight: "800" }, disclosureOverlay: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,.72)" }, disclosureSheet: { backgroundColor: "#0C1015", borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 34 }, disclosureTitle: { color: "#fff", fontSize: 20, lineHeight: 27, fontWeight: "900", marginTop: 13, marginBottom: 8 }, disclosureRow: { minHeight: 82, flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderBottomColor: colors.line, gap: 16 }, disclosureCopy: { flex: 1 }, disclosureLabel: { color: "#fff", fontSize: 14, fontWeight: "800" }, disclosureHelp: { color: colors.faint, fontSize: 11, lineHeight: 18, marginTop: 4 }, disclosureDone: { minHeight: 48, marginTop: 18, borderRadius: 13, backgroundColor: colors.blue, alignItems: "center", justifyContent: "center" }, disclosureDoneText: { color: "#07101A", fontSize: 15, fontWeight: "900" },
  ownerVoiceAdd: { minHeight: 42, flexDirection: "row", alignItems: "center", gap: 8, marginTop: 5 }, ownerVoiceAddText: { color: colors.blue, fontSize: 12, fontWeight: "800" },
  ownerVoiceRecording: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 9, paddingHorizontal: 12, marginTop: 9, borderRadius: 14, backgroundColor: "rgba(241,120,120,.10)" }, ownerVoiceStop: { width: 10, height: 10, borderRadius: 2, backgroundColor: "#F17878" }, ownerVoiceRecordingText: { color: "#F6A0A0", fontSize: 11, fontWeight: "800" },
  ownerVoicePreview: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, marginTop: 9, borderRadius: 14, backgroundColor: "#121A24" }, ownerVoiceDuration: { color: colors.blue, fontSize: 11, fontWeight: "900" }, ownerVoiceWave: { flex: 1, height: 18, flexDirection: "row", alignItems: "center", gap: 3 }, ownerVoiceBar: { width: 2, borderRadius: 2, backgroundColor: colors.blue }, ownerVoiceRemove: { color: colors.faint, fontSize: 9.5 },
  paidStepTrack: { flexDirection: "row", gap: 5, paddingHorizontal: 18, marginBottom: 4 }, paidStepBar: { flex: 1, height: 3, borderRadius: 2, backgroundColor: "rgba(255,255,255,.12)" }, paidStepBarOn: { backgroundColor: colors.blue },
  paidCover: { height: 200, overflow: "hidden", alignItems: "center", justifyContent: "center", marginTop: 1, borderWidth: 1, borderStyle: "dashed", borderColor: "rgba(156,203,255,.42)", borderRadius: 20, backgroundColor: "rgba(156,203,255,.025)" },
  paidCoverTitle: { color: colors.blue, fontSize: 13, fontWeight: "900", marginTop: 9 }, paidCoverCopy: { color: colors.faint, fontSize: 10.5, marginTop: 8 },
  signatureCover: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", justifyContent: "center", paddingHorizontal: 28 }, signatureTitle: { color: colors.text, fontSize: 24, lineHeight: 29, fontWeight: "900", textAlign: "center", marginTop: 10 },
  signatureAction: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7 }, signatureActionText: { color: colors.muted, fontSize: 10.5, fontWeight: "800" }, signatureActionTextOn: { color: colors.blue }, disabledText: { color: colors.faint },
  paidTitleInput: { color: colors.text, fontSize: 22, lineHeight: 29, fontWeight: "900", letterSpacing: -.45, paddingHorizontal: 0, paddingTop: 11, paddingBottom: 8 }, paidPathInput: { minHeight: 86, paddingHorizontal: 0, paddingTop: 7, color: colors.text, fontSize: 13.5, lineHeight: 21 },
  aiEntry: { minHeight: 62, flexDirection: "row", alignItems: "center", gap: 11, padding: 11, marginBottom: 14, borderRadius: 16, borderWidth: 1, borderColor: "rgba(156,203,255,.28)", backgroundColor: "rgba(156,203,255,.055)" },
  aiIcon: { width: 37, height: 37, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: "#111820" }, aiTitle: { color: colors.text, fontSize: 13, fontWeight: "900" }, aiCopy: { color: colors.muted, fontSize: 10.5, marginTop: 2 },
  feedPreview: { padding: 14, borderWidth: 1, borderColor: colors.line, borderRadius: 20, backgroundColor: "rgba(255,255,255,.02)" },
  previewByline: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 11 }, avatar: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: "#33485D" }, avatarText: { color: "#fff", fontSize: 11, fontWeight: "900" }, handle: { color: colors.blue, fontSize: 11, fontWeight: "900" }, now: { color: colors.faint, fontSize: 9 }, feedLabel: { marginLeft: "auto", color: colors.faint, fontSize: 8.5, fontWeight: "900", letterSpacing: 1.1 },
  previewRow: { flexDirection: "row", alignItems: "flex-start", gap: 14 }, aboutCover: { width: "56%", aspectRatio: 4 / 5, overflow: "hidden", borderRadius: 18, backgroundColor: colors.surface2 }, aboutCoverEmpty: { borderWidth: 1, borderStyle: "dashed", borderColor: "rgba(156,203,255,.38)", backgroundColor: "rgba(156,203,255,.025)" }, coverPrompt: { flex: 1, alignItems: "center", justifyContent: "center", gap: 6 }, coverPromptTitle: { color: colors.blue, fontSize: 10.5, fontWeight: "800" }, coverPromptCopy: { color: colors.faint, fontSize: 8.5 },
  feedCopy: { flex: 1, minWidth: 0, paddingTop: 2 }, feedTitle: { color: colors.text, fontSize: 19, lineHeight: 23, fontWeight: "900", letterSpacing: -.4 }, feedPlaceholder: { color: colors.faint }, feedMeta: { color: colors.faint, fontSize: 10.5, marginTop: 7 }, feedSummary: { color: colors.muted, fontSize: 11.5, lineHeight: 17, marginTop: 9 },
  videoNudge: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 4 }, videoNudgeText: { color: colors.blue, fontSize: 10.5 }, aboutTitle: { color: colors.text, fontSize: 23, fontWeight: "900", letterSpacing: -.5, paddingHorizontal: 0, marginTop: 18 }, aboutDivider: { height: 1, backgroundColor: colors.line, marginTop: 12, marginBottom: 9 }, aboutSummary: { minHeight: 86, paddingHorizontal: 0, color: colors.text, fontSize: 14, lineHeight: 22 },
  flowFooter: { position: "absolute", right: 0, bottom: 0, left: 0, paddingHorizontal: 18, paddingTop: 10, paddingBottom: Platform.OS === "ios" ? 30 : 18, backgroundColor: "rgba(8,11,15,.96)" }, continueButton: { minHeight: 48, borderRadius: 14, backgroundColor: "#91C5F8", alignItems: "center", justifyContent: "center" }, continueText: { color: "#06101A", fontSize: 13, fontWeight: "900" },
  reviewBody: { paddingHorizontal: 18, paddingTop: 8, paddingBottom: 60 }, reviewCover: { width: "56%", aspectRatio: 4 / 5, borderRadius: 16, overflow: "hidden", backgroundColor: colors.surface2 }, reviewSectionHead: { flexDirection: "row", justifyContent: "space-between", marginTop: 24, marginBottom: 10 }, pageStrip: { gap: 10, paddingBottom: 22 }, pageCard: { width: 92, height: 122, padding: 12, justifyContent: "space-between", borderWidth: 1, borderStyle: "dashed", borderColor: "rgba(156,203,255,.4)", borderRadius: 14, backgroundColor: "rgba(156,203,255,.025)" }, pagePlus: { color: colors.blue, fontSize: 11, fontWeight: "900" }, pageTitle: { color: colors.text, fontSize: 11, fontWeight: "800", lineHeight: 15 },
  savePill: { minHeight: 31, paddingHorizontal: 11, borderRadius: 99, borderWidth: 1, borderColor: colors.line, alignItems: "center", justifyContent: "center" }, savePillText: { color: colors.muted, fontSize: 9.5, fontWeight: "800" },
  reviewAccessPill: { minHeight: 22, flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 4, borderWidth: 1, borderColor: colors.line, borderRadius: 99, paddingHorizontal: 7 }, reviewAccessPreview: { borderColor: "rgba(112,212,158,.45)", backgroundColor: "rgba(112,212,158,.10)" }, reviewAccessText: { color: colors.muted, fontSize: 8, fontWeight: "800" }, reviewAccessTextPreview: { color: "#70D49E" },
  priceSummary: { padding: 15, marginBottom: 12, borderWidth: 1, borderColor: "rgba(156,203,255,.25)", borderRadius: 16, backgroundColor: "rgba(156,203,255,.05)" },
  priceControls: { padding: 15, marginTop: 14, marginBottom: 12, borderWidth: 1, borderColor: colors.line, borderRadius: 18, backgroundColor: colors.surface },
  earningsRow: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", marginTop: 17 },
  earningsLabel: { color: colors.faint, fontSize: 9.5 }, earningsValue: { color: colors.text, fontSize: 27, fontWeight: "900", marginTop: 2 }, earningsTotal: { color: colors.blue, fontSize: 16, fontWeight: "900", marginTop: 4 },
  ownerNote: { marginTop: 8, marginBottom: 16 }, ownerNoteHelp: { color: colors.muted, fontSize: 10.5, lineHeight: 16, marginBottom: 9 }, ownerNoteInput: { minHeight: 86, padding: 13, borderWidth: 1, borderColor: colors.line, borderRadius: 16, backgroundColor: colors.surface, color: colors.text, fontSize: 13, lineHeight: 19 }, ownerNoteCount: { color: colors.faint, fontSize: 9, textAlign: "right", marginTop: 5 },
  secondaryButton: { minHeight: 46, alignItems: "center", justifyContent: "center", marginBottom: 10, borderWidth: 1, borderColor: colors.line, borderRadius: 14 }, secondaryText: { color: colors.blue, fontSize: 12, fontWeight: "800" },
  chapterProgress: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 8 }, chapterProgressBars: { width: 92, flexDirection: "row", gap: 3 }, chapterProgressBar: { flex: 1, height: 3, borderRadius: 2, backgroundColor: "rgba(255,255,255,.1)" }, chapterProgressBarOn: { backgroundColor: colors.blue }, chapterCount: { color: colors.muted, fontSize: 9, fontWeight: "800" }, accessPill: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 7, paddingVertical: 3, borderWidth: 1, borderColor: colors.line, borderRadius: 99 }, accessPillWorld: { borderColor: "rgba(156,203,255,.48)", backgroundColor: "rgba(156,203,255,.10)" }, accessPillText: { color: colors.muted, fontSize: 8.5, fontWeight: "700" }, accessPillTextWorld: { color: colors.blue },
  chapterAccessNotice: { position: "absolute", zIndex: 50, top: 70, alignSelf: "center", borderWidth: 1, borderColor: "rgba(255,255,255,.12)", borderRadius: 99, backgroundColor: "#181D25", paddingHorizontal: 14, paddingVertical: 8, shadowColor: "#000", shadowOpacity: .35, shadowRadius: 10, elevation: 12 }, chapterAccessNoticeText: { color: colors.text, fontSize: 10, fontWeight: "800" },
  accessPillPreview: { borderColor: "rgba(112,212,158,.46)", backgroundColor: "rgba(112,212,158,.10)" }, accessPillTextPreview: { color: "#70D49E" },
  chapterEmpty: { zIndex: 2, alignItems: "center", marginTop: 105, marginBottom: 20 }, chapterEyebrow: { color: colors.blue, fontSize: 9.5, fontWeight: "900", letterSpacing: 1.7 }, chapterEmptyTitle: { color: colors.text, fontSize: 21, fontWeight: "900", marginTop: 10, marginBottom: 20 }, emptyAction: { width: "100%", maxWidth: 245, minHeight: 44, flexDirection: "row", alignItems: "center", gap: 11, paddingHorizontal: 16, marginBottom: 8, borderWidth: 1, borderColor: colors.line, borderRadius: 14, backgroundColor: "rgba(255,255,255,.045)" }, emptyActionText: { color: colors.text, fontSize: 12, fontWeight: "800" }, emptyNote: { color: colors.faint, fontSize: 9, marginTop: 7 },
  chapterNavigation: { position: "absolute", right: 16, bottom: Platform.OS === "ios" ? 31 : 23, flexDirection: "row", alignItems: "center", gap: 9 },
  previousChapter: { width: 38, height: 38, alignItems: "center", justifyContent: "center", borderRadius: 19, borderWidth: 1, borderColor: "rgba(255,255,255,.18)", backgroundColor: "rgba(8,11,15,.9)" },
  nextChapter: { height: 38, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 15, borderRadius: 99, borderWidth: 1, borderColor: "rgba(156,203,255,.4)", backgroundColor: "rgba(8,11,15,.9)" }, nextChapterText: { color: colors.blue, fontSize: 11, fontWeight: "800" },
  aiScreen: { flex: 1, backgroundColor: "#080B0F" }, aiGuideBody: { flex: 1, paddingHorizontal: 20, paddingTop: 20, paddingBottom: 28 }, aiGuideTitle: { color: colors.text, fontSize: 23, fontWeight: "900", textAlign: "center", letterSpacing: -.45 }, aiGuideCopy: { color: colors.muted, fontSize: 12, lineHeight: 19, textAlign: "center", marginTop: 7, marginBottom: 20 }, aiPhotoPicker: { minHeight: 270, alignItems: "center", justifyContent: "center", overflow: "hidden", marginBottom: 20, borderWidth: 1, borderStyle: "dashed", borderColor: "rgba(156,203,255,.4)", borderRadius: 20, backgroundColor: "rgba(156,203,255,.035)" }, aiPickerText: { color: colors.blue, fontSize: 12, fontWeight: "900", marginTop: 8 }, aiPhotoGrid: { width: "100%", flexDirection: "row", flexWrap: "wrap", gap: 5, padding: 5 }, aiThumb: { width: "48.5%", height: 126, borderRadius: 12 }, aiQuestionPhoto: { width: "100%", height: 260, borderRadius: 20, marginBottom: 8 }, aiPhotoCount: { color: colors.faint, fontSize: 10, fontWeight: "800", textAlign: "center", marginBottom: 18 }, aiAnswer: { flex: 1, minHeight: 150, maxHeight: 260, color: colors.text, fontSize: 15, lineHeight: 23, padding: 14, marginBottom: 18, borderWidth: 1, borderColor: colors.line, borderRadius: 16, backgroundColor: colors.surface, textAlignVertical: "top" },
});
