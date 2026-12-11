import { SeenEye } from './SeenEye';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, PanResponder, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import Svg, { Circle, ClipPath, Defs, G, Image as SvgImage, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';
import * as ImagePicker from 'expo-image-picker';
import { File, Paths } from 'expo-file-system';
import { api, resolveMediaUrl } from '../services/api';
import { Avatar } from './Avatar';
import { userName } from '../utils/format';
import { colors } from '../theme';
import type { Session, ShareRecipient, WallPost } from '../types';

const palette = ['#FFFFFF', '#9CCBFF', '#FACC15', '#6ECF97', '#F17878'];
const audiences = { everyone: 'Everyone', followers: 'Followers', close_circle: 'Close circle', only_me: 'Only me' };
function lines(value: string, limit = 32, max = 10) {
  const result: string[] = []; let line = '';
  for (const word of value.trim().split(/\s+/)) { if (line && line.length + word.length + 1 > limit) { result.push(line); line = word; } else line += `${line ? ' ' : ''}${word}`; }
  if (line) result.push(line);
  return result.slice(0, max).map((line, index) => index === max - 1 && result.length > max ? `${line.slice(0, limit - 1)}…` : line);
}
export function WallNoteStoryEditor({ post, session, onBack, onDone, sharedDream }: { sharedDream?: { route: string; kind?: 'dream' | 'world' }; post: WallPost; session: Session; onBack: () => void; onDone: () => void }) {
  const author = post.author || post.creator, id = post.originalPostId || post.id;
  const note = (post.text || post.media?.find(media => media.type === 'audio')?.transcript || 'Voice note').slice(0, 400);
  const [card, setCard] = useState({ x: 50, y: 40, scale: 1 }), [text, setText] = useState(''), [color, setColor] = useState('#FFFFFF'), [textSize, setTextSize] = useState(24);
  const [textPosition, setTextPosition] = useState({ x: 50, y: 68 });
  const [background, setBackground] = useState(''), [rotation, setRotation] = useState(0), [imageReady, setImageReady] = useState(true);
  const [panel, setPanel] = useState<'text' | 'mention' | 'question' | null>(null), [drawing, setDrawing] = useState(false), [hint, setHint] = useState(true);
  const [strokes, setStrokes] = useState<{ color: string; points: { x: number; y: number }[] }[]>([]);
  const [question, setQuestion] = useState(''), [mentionQuery, setMentionQuery] = useState(''), [people, setPeople] = useState<ShareRecipient[]>([]), [mentions, setMentions] = useState<ShareRecipient[]>([]);
  const [audience, setAudience] = useState<keyof typeof audiences>('everyone'), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [size, setSize] = useState({ width: 360, height: 640 });
  const svg = useRef<Svg>(null), locked = useRef(false);
  const stage = useRef<ComponentRef<typeof View>>(null);
  const stageOrigin = useRef({ x: 0, y: 0 });
  useEffect(() => { if (!background || imageReady) return; const timer = setTimeout(() => { setBackground(''); setImageReady(true); setError('Could not load the background photo. Please choose another.'); }, 10000); return () => clearTimeout(timer); }, [background, imageReady]);
  const latest = useRef({ card, textPosition, drawing, color, size }); latest.current = { card, textPosition, drawing, color, size };
  const gesture = useRef({ x: 0, y: 0, card, textPosition, distance: 0, target: 'card', moved: false });
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => !locked.current,
    onMoveShouldSetPanResponder: () => !locked.current,
    onPanResponderGrant: event => {
      const state = latest.current, touches = event.nativeEvent.touches;
      const x = (event.nativeEvent.pageX - stageOrigin.current.x) / state.size.width * 100, y = (event.nativeEvent.pageY - stageOrigin.current.y) / state.size.height * 100;
      gesture.current = { x, y, card: state.card, textPosition: state.textPosition, distance: touches.length > 1 ? Math.hypot(touches[0].pageX - touches[1].pageX, touches[0].pageY - touches[1].pageY) : 0, target: Math.abs(y - state.textPosition.y) < 8 && Math.abs(x - state.textPosition.x) < 35 ? 'text' : 'card', moved: false };
      if (state.drawing) setStrokes(current => current.length < 30 ? [...current, { color: state.color, points: [{ x: x * 3.6, y: y * 6.4 }] }] : current);
    },
    onPanResponderMove: (event, movement) => {
      const state = latest.current, start = gesture.current, touches = event.nativeEvent.touches;
      if (Math.abs(movement.dx) + Math.abs(movement.dy) > 6) start.moved = true;
      if (state.drawing) { const x = Math.max(0, Math.min(360, (start.x + movement.dx / state.size.width * 100) * 3.6)), y = Math.max(0, Math.min(640, (start.y + movement.dy / state.size.height * 100) * 6.4)); setStrokes(current => current.map((stroke, index) => index === current.length - 1 && stroke.points.length < 700 ? { ...stroke, points: [...stroke.points, { x, y }] } : stroke)); return; }
      if (touches.length > 1) { start.moved = true; if (!start.distance) { start.distance = Math.hypot(touches[0].pageX - touches[1].pageX, touches[0].pageY - touches[1].pageY); start.card = state.card; } const distance = Math.hypot(touches[0].pageX - touches[1].pageX, touches[0].pageY - touches[1].pageY); if (start.distance > 0) setCard(current => ({ ...current, scale: Math.max(.4, Math.min(2, start.card.scale * distance / start.distance)) })); return; }
      if (start.target === 'text') setTextPosition({ x: Math.max(5, Math.min(95, start.textPosition.x + movement.dx / state.size.width * 100)), y: Math.max(10, Math.min(88, start.textPosition.y + movement.dy / state.size.height * 100)) });
      else setCard(current => ({ ...current, x: Math.max(16, Math.min(84, start.card.x + movement.dx / state.size.width * 100)), y: Math.max(20, Math.min(78, start.card.y + movement.dy / state.size.height * 100)) }));
    },
    onPanResponderRelease: () => { if (!latest.current.drawing && !gesture.current.moved) setPanel('text'); },
  })).current;
  useEffect(() => {
    if (panel !== 'mention') return; let alive = true;
    const timer = setTimeout(() => { api.listShareRecipients(mentionQuery, session.accessToken).then(result => { if (alive) setPeople(result.people || []); }).catch(reason => { if (alive) setError(reason instanceof Error ? reason.message : 'Could not load people.'); }); }, 250);
    return () => { alive = false; clearTimeout(timer); };
  }, [panel, mentionQuery, session.accessToken]);
  const pick = async () => {
    try { const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: .9 }); if (!result.canceled) { setImageReady(false); setBackground(result.assets[0].uri); } }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not select photo.'); }
  };
  const share = async () => {
    if (locked.current || !imageReady || !svg.current) return; locked.current = true; setBusy(true); setPanel(null); setDrawing(false); setError('');
    let file: File | undefined;
    try {
      const base64 = await new Promise<string>((resolve, reject) => { const timer = setTimeout(() => reject(new Error('Could not prepare the story. Please retry.')), 10000); svg.current!.toDataURL(value => { clearTimeout(timer); value ? resolve(value) : reject(new Error('Story image could not be prepared.')); }); });
      file = new File(Paths.cache, `wall-story-${Date.now()}.png`); await file.write(base64.replace(/^data:image\/png;base64,/, '').replace(/\s/g, ''), { encoding: 'base64' });
      if (!file.exists || !file.size) throw new Error('The story image was not saved. Please try again.');
      await api.createStory({ uri: file.uri, name: 'wall-story.png', type: 'image/png' }, text.trim(), {
        flattened: true,
        sharedCard: { kind: sharedDream?.kind || (sharedDream ? 'dream' : 'note'), displayMode: 'text_only', destinationRoute: sharedDream?.route || `/posts/${encodeURIComponent(id)}`, imageUrl: '', authorName: userName(author), authorAvatar: author?.avatar || '', eyebrow, title: note, subtitle: sharedDream ? (sharedDream.kind === 'world' ? 'World' : 'Dream') : 'From the Wall · tap', variant: 'compact', ...card },
        textOverlays: text.trim() ? [{ id: 'wall-text', text: text.trim(), color, fontSize: textSize, x: textPosition.x, y: textPosition.y, align: 'center', background: 'none', fontWeight: 650 }] : [],
        drawing: strokes.map((stroke, index) => ({ id: `stroke-${index}`, color: stroke.color, size: 1, points: stroke.points.map(point => ({ x: point.x / 3.6, y: point.y / 3.6 })) })),
        mentions: mentions.map((person, index) => ({ userId: person.id, x: 50, y: 76 + index * 3, scale: 1, st: 0 })),
        ...(question.trim() ? { questionSticker: { id: 'wall-question', prompt: question.trim(), x: 50, y: 72, scale: 1 } } : {}),
      }, session.accessToken, { audience, nativeFileUpload: true });
      onDone();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not share story.'); }
    finally { try { if (file?.exists) file.delete(); } catch {} locked.current = false; setBusy(false); }
  };
  const eyebrow = `${userName(author).split(' ')[0]} · ${sharedDream ? (sharedDream.kind === 'world' ? 'WORLD' : 'DREAM') : post.rightNow ? 'RIGHT NOW' : 'NOTE'}${post.location ? ` · ${post.location.split(',')[0]}` : ''}`;
  const noteLines = lines(note, 32, 10), cardHeight = 66 + noteLines.length * 21;
  const avatar = resolveMediaUrl(author?.avatar || '');
  const tool = (icon: keyof typeof Feather.glyphMap, label: string, action: () => void) => <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={busy} onPress={action} style={s.tool}><Feather name={icon} color={colors.text} size={17} /></Pressable>;
  return <SafeAreaView style={s.safe}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
    <View style={s.header}>{tool('x', 'Close story editor', onBack)}<View style={s.duration}><Text style={s.durationText}>24h</Text></View><View style={s.spacer} />{tool('edit-3', 'Draw on story', () => { setPanel(null); setDrawing(current => !current); })}{tool('at-sign', 'Mention someone', () => { setDrawing(false); setPanel('mention'); })}{tool('help-circle', 'Add question sticker', () => { setDrawing(false); setPanel('question'); })}{tool('rotate-cw', 'Rotate background or reset note position', () => background ? setRotation(current => (current + 90) % 360) : setCard({ x: 50, y: 40, scale: 1 }))}</View>
    <View ref={stage} onLayout={event => { setSize(event.nativeEvent.layout); stage.current?.measureInWindow((x, y) => { stageOrigin.current = { x, y }; }); }} style={s.stage}>
      <View style={StyleSheet.absoluteFill} {...pan.panHandlers}><Svg ref={svg} width="100%" height="100%" viewBox="0 0 360 640" preserveAspectRatio="none"><Defs><LinearGradient id="wall-bg" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#0D1219" /><Stop offset="1" stopColor="#050709" /></LinearGradient><ClipPath id="wall-avatar"><Circle cx={17} cy={20} r={7} /></ClipPath></Defs><Rect width={360} height={640} fill="url(#wall-bg)" />{background ? <SvgImage href={background} width={360} height={640} preserveAspectRatio="xMidYMid slice" rotation={rotation} origin="180,320" onLoad={() => setImageReady(true)} /> : null}
      <G transform={`translate(${card.x * 3.6} ${card.y * 6.4}) scale(${card.scale}) translate(-130 ${-cardHeight / 2})`}><Rect width={260} height={cardHeight} rx={19} fill="#0A0D12" stroke="#FFFFFF30" strokeWidth={1} />{avatar ? <SvgImage href={avatar} x={10} y={13} width={14} height={14} clipPath="url(#wall-avatar)" /> : <Circle cx={17} cy={20} r={7} fill="#263142" />}<SvgText x={31} y={23} fill="#888C94" fontSize={9}>{eyebrow.slice(0, 48)}</SvgText>{noteLines.map((line, index) => <SvgText key={index} x={17} y={49 + index * 21} fontSize={13.5} fill="#FFFFFF">{line}</SvgText>)}<SvgText x={17} y={cardHeight - 15} fontSize={8} fill="#9CCBFF">{sharedDream ? 'Dream' : 'from the Wall'} · tap ›</SvgText></G>
      {strokes.map((stroke, index) => <Path key={index} d={stroke.points.map((point, i) => `${i ? 'L' : 'M'}${point.x},${point.y}`).join(' ')} stroke={stroke.color} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none" />)}
      {lines(text, 25, 5).map((line, index) => <SvgText key={`text-${index}`} x={textPosition.x * 3.6} y={textPosition.y * 6.4 + index * textSize * 1.2} textAnchor="middle" fontSize={textSize} fill={color}>{line}</SvgText>)}
      {question.trim() ? <G><Rect x={60} y={440} width={240} height={58} rx={14} fill="#FFFFFF" /><SvgText x={180} y={463} textAnchor="middle" fontSize={11} fill="#11151C">{question.slice(0, 36)}</SvgText><SvgText x={180} y={483} textAnchor="middle" fontSize={10} fill="#777777">Type something…</SvgText></G> : null}
      {mentions.map((person, index) => <SvgText key={person.id} x={180} y={520 + index * 18} textAnchor="middle" fontSize={13} fill="#9CCBFF">@{person.username || userName(person)}</SvgText>)}
      </Svg></View>
      {hint ? <Pressable accessibilityLabel="Dismiss editor hint" onPress={() => setHint(false)} style={s.hint}><Text style={s.hintText}>Tap anywhere to write · drag to move · pinch to resize ×</Text></Pressable> : null}
      {drawing ? <View style={s.drawTools}>{palette.map(value => <Pressable accessibilityLabel={`Draw in ${value}`} key={value} onPress={() => setColor(value)} style={[s.swatch, { backgroundColor: value }, color === value && s.activeSwatch]} />)}{tool('corner-up-left', 'Undo drawing', () => setStrokes(current => current.slice(0, -1)))}{tool('check', 'Finish drawing', () => setDrawing(false))}</View> : null}
      {!panel ? <Pressable accessibilityLabel="Choose background photo" disabled={busy} onPress={pick} style={s.photo}><Feather name="image" size={20} color={colors.text} /></Pressable> : null}
    </View>
    {panel ? <View style={s.panel}><View style={s.panelHeader}><Text style={s.panelTitle}>{panel === 'text' ? 'Add text' : panel === 'mention' ? 'Mention someone' : 'Question sticker'}</Text>{tool('check', 'Done editing', () => setPanel(null))}</View>{panel === 'text' ? <><TextInput autoFocus accessibilityLabel="Story text" multiline maxLength={300} value={text} onChangeText={setText} placeholder="Say it…" placeholderTextColor={colors.faint} style={s.input} /><View style={s.colors}>{palette.map(value => <Pressable accessibilityLabel={`Text color ${value}`} key={value} onPress={() => setColor(value)} style={[s.swatch, { backgroundColor: value }]} />)}{tool('minus', 'Smaller text', () => setTextSize(value => Math.max(12, value - 2)))}{tool('plus', 'Larger text', () => setTextSize(value => Math.min(44, value + 2)))}</View></> : panel === 'question' ? <><TextInput autoFocus accessibilityLabel="Question prompt" maxLength={60} value={question} onChangeText={setQuestion} placeholder="Ask me anything" placeholderTextColor={colors.faint} style={s.input} /><Pressable onPress={() => { setQuestion(''); setPanel(null); }}><Text style={s.notice}>Remove question</Text></Pressable></> : <><TextInput autoFocus accessibilityLabel="Find someone to mention" value={mentionQuery} onChangeText={setMentionQuery} placeholder="Search people" placeholderTextColor={colors.faint} style={s.input} /><ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 150 }}>{people.map(person => <Pressable key={person.id} onPress={() => { setMentions(current => current.some(item => item.id === person.id) ? current.filter(item => item.id !== person.id) : [...current, person].slice(0, 3)); }} style={s.person}><Avatar size={28} user={person} /><Text style={s.panelTitle}>{person.username || userName(person)}</Text>{mentions.some(item => item.id === person.id) ? <Feather name="check" color={colors.blue} size={18} /> : null}</Pressable>)}</ScrollView></>}</View> : null}
    {error ? <Text accessibilityLiveRegion="polite" style={s.error}>{error}</Text> : null}
    <View style={s.footer}><Pressable accessibilityLabel="Choose story audience" disabled={busy} onPress={() => Alert.alert('Who can see this story?', undefined, Object.entries(audiences).map(([key, label]) => ({ text: label, onPress: () => setAudience(key as keyof typeof audiences) })).concat([{ text: 'Cancel', onPress: () => {} }]))} style={s.audience}><SeenEye size={13} color={colors.text} /><Text style={s.audienceText}>{audiences[audience]}</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Share story" disabled={busy || !imageReady} onPress={share} style={s.share}>{busy ? <ActivityIndicator color="#000" /> : <Text style={s.shareText}>Share</Text>}</Pressable></View>
  </KeyboardAvoidingView></SafeAreaView>;
}
const s = StyleSheet.create({ safe: { flex: 1, backgroundColor: '#080B0F' }, header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingTop: 8, gap: 6 }, tool: { width: 36, height: 40, alignItems: 'center', justifyContent: 'center' }, duration: { borderWidth: 1, borderColor: colors.line, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4 }, durationText: { color: colors.muted, fontSize: 10, fontWeight: '800' }, spacer: { flex: 1 }, stage: { flex: 1 }, hint: { position: 'absolute', top: 36, alignSelf: 'center', backgroundColor: '#0A0D1288', borderRadius: 20, padding: 5 }, hintText: { fontSize: 8, color: colors.faint }, photo: { position: 'absolute', left: 16, bottom: 18, width: 40, height: 52, borderWidth: 1, borderColor: colors.muted, borderRadius: 10, alignItems: 'center', justifyContent: 'center' }, footer: { paddingHorizontal: 16, paddingVertical: 16, flexDirection: 'row', justifyContent: 'space-between' }, audience: { backgroundColor: '#202225', borderRadius: 24, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, minHeight: 40 }, audienceText: { color: colors.text, fontSize: 11, fontWeight: '700' }, share: { minWidth: 78, minHeight: 40, paddingHorizontal: 20, borderRadius: 24, backgroundColor: colors.blue, justifyContent: 'center', alignItems: 'center' }, shareText: { color: '#000', fontWeight: '700', fontSize: 12 }, panel: { backgroundColor: '#161B23', padding: 14 }, panelHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, panelTitle: { color: colors.text, fontSize: 13 }, input: { color: colors.text, fontSize: 15, padding: 10, backgroundColor: '#0D1219', borderRadius: 12, minHeight: 42 }, colors: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingTop: 8 }, swatch: { width: 22, height: 22, borderRadius: 12, borderWidth: 1, borderColor: '#FFFFFF55' }, activeSwatch: { borderWidth: 3, borderColor: colors.blue }, drawTools: { position: 'absolute', bottom: 16, alignSelf: 'center', backgroundColor: '#161B23', borderRadius: 24, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12 }, person: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }, notice: { color: colors.blue, padding: 8 }, error: { color: colors.danger, fontSize: 12, textAlign: 'center', paddingHorizontal: 16, paddingVertical: 6 } });
