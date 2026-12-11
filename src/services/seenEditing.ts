import type { ChapterBlock, ExperiencePublication, PublicationMedia, SeenChapter, SeenMedia } from '../types';
import type { api as mobileApi } from './api';
import type { SeenPricingMode } from '../utils/seenCreation';
import { seenChapterIsPreview } from '../utils/seenCreation';
export type ComposerAsset = { uri: string; name: string; type: string; durationSeconds?: number; remote?: boolean };
export type ComposerBlock = Omit<ChapterBlock, 'order' | 'media'> & { order?: number; media?: PublicationMedia; asset?: ComposerAsset };
export type ComposerChapter = { id: string; stableChapterId?: string; releaseMode?: 'IMMEDIATE' | 'SCHEDULED'; releaseAt?: string | null; title: string; blocks: ComposerBlock[]; isPreview?: boolean; worldBonus?: boolean };
export type EditableSeen = ExperiencePublication & { visibility?: string; captionsEnabled?: boolean; tags?: string[]; experienceLocation?: string; taggedPeople?: { id?: string; _id?: string; name?: string; username?: string; avatarUrl?: string }[]; publishedVersion?: number };
export const editVersion = (value?: number) => { if (!Number.isSafeInteger(value)) throw new Error('Publication version is missing. Reload the editor.'); return value!; };
export function remoteComposerAsset(media?: SeenMedia | null): ComposerAsset | null {
  if (!media?.secureUrl) return null;
  return { uri: media.secureUrl, name: 'Existing media', type: media.resourceType === 'video' || media.mediaType === 'VIDEO' ? 'video/mp4' : media.mediaType === 'VOICE' || media.mediaType === 'AUDIO' ? 'audio/m4a' : 'image/jpeg', remote: true };
}
export function hydrateSeenChapters(publication: EditableSeen): ComposerChapter[] {
  return (publication.chapters || []).map(chapter => ({
    id: String(chapter.stableChapterId || chapter.id), stableChapterId: String(chapter.stableChapterId || chapter.id),
    title: chapter.title || '', releaseMode: chapter.releaseMode, releaseAt: chapter.releaseAt, isPreview: chapter.isPreview, worldBonus: chapter.worldBonus,
    blocks: (chapter.blocks || []).map(block => ({ ...block } as ComposerBlock)),
  }));
}

// Match chapters by stable ID, never by their current position. Removing/reordering
// a chapter must not overwrite a different chapter or attach its media to it.
export async function syncSeenChapters({ api, id, token, chapters, mode, normalize, onSaved, onProgress, onPublication }: {
  api: typeof mobileApi; id: string; token: string; chapters: ComposerChapter[]; mode: SeenPricingMode;
  normalize: (blocks: ComposerBlock[]) => ChapterBlock[];
  onSaved: (localId: string, chapter: SeenChapter, blocks: ComposerBlock[]) => void; onProgress: (message: string) => void;
  onPublication?: (publication: ExperiencePublication) => void;
}) {
  const read = async () => { const publication = (await api.getMyPublication(id, token)).publication; onPublication?.(publication); return publication; };
  let current = await read();
  const keep = new Set(chapters.map(chapter => chapter.stableChapterId).filter(Boolean));
  for (const chapter of current.chapters || []) {
    const stable = String(chapter.stableChapterId || chapter.id);
    if (!keep.has(stable)) { await api.deleteSeenChapter(id, stable, editVersion(current.statusVersion), token); current = await read(); }
  }
  const order: string[] = [];
  for (const [index, local] of chapters.entries()) {
    onProgress(`Saving chapter ${index + 1} of ${chapters.length}`);
    const args = [local.title.trim(), normalize(local.blocks), editVersion(current.statusVersion), seenChapterIsPreview(mode, index, local.isPreview), Boolean(local.worldBonus), token, { releaseMode: local.releaseMode, releaseAt: local.releaseAt }] as const;
    const result = local.stableChapterId
      ? await api.updateSeenChapter(id, local.stableChapterId, ...args)
      : await api.addSeenChapter(id, ...args);
    const stable = String(result.chapter.stableChapterId || result.chapter.id || '');
    if (!stable) throw new Error('The saved chapter ID is missing. Please reload.');
    order.push(stable);
    const complete = local.blocks.map(block => ({ ...block }));
    onSaved(local.id, { ...result.chapter, stableChapterId: stable }, complete);
    current = await read();
    let uploaded = false;
    for (const block of complete) {
      if (!block.asset || !['IMAGE', 'VIDEO', 'AUDIO', 'VOICE'].includes(block.type)) continue;
      block.media = await api.uploadSeenBlock(id, stable, block.id, block.type as 'IMAGE' | 'VIDEO' | 'AUDIO' | 'VOICE', block.asset, token);
      delete block.asset; uploaded = true;
      onSaved(local.id, { ...result.chapter, stableChapterId: stable }, complete.map(item => ({ ...item })));
    }
    if (uploaded) {
      current = await read();
      await api.updateSeenChapter(id, stable, local.title.trim(), normalize(complete), editVersion(current.statusVersion), seenChapterIsPreview(mode, index, local.isPreview), Boolean(local.worldBonus), token, { releaseMode: local.releaseMode, releaseAt: local.releaseAt });
      current = await read();
    }
  }
  const existingOrder = (current.chapters || []).map(chapter => String(chapter.stableChapterId || chapter.id));
  if (JSON.stringify(order) !== JSON.stringify(existingOrder)) {
    await api.reorderSeenChapters(id, order, editVersion(current.statusVersion), token); current = await read();
  }
  return current;
}
