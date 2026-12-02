import type { SeenMedia } from '../types';

type CoverRecord = { coverMedia?: SeenMedia; introMedia?: SeenMedia; previewSeens?: { coverMedia?: SeenMedia; introMedia?: SeenMedia }[] };
export function profileCoverMedia(item?: CoverRecord): SeenMedia | undefined {
  const candidates = [item?.coverMedia, item?.introMedia, ...(item?.previewSeens || []).flatMap(seen => [seen.coverMedia, seen.introMedia])];
  return candidates.find(media => Boolean(media?.secureUrl || media?.url || media?.playbackUrl || media?.mobileDataUrl));
}
export function profileDraftPreview<T extends CoverRecord>(drafts: T[]) {
  return drafts.find(draft => Boolean(profileCoverMedia(draft))) || drafts[0];
}
export function isProfileVideo(media?: SeenMedia) {
  const type = [media?.mediaType, media?.resourceType, media?.type, media?.mimeType, media?.format].filter(Boolean).join(' ');
  return /video|\b(mp4|webm|mov|m4v|ogv)\b/i.test(type) || [media?.secureUrl, media?.url, media?.playbackUrl, media?.mobileDataUrl].some(url => /\.(mp4|mov|m4v|webm|ogv)(?:$|[?#])/i.test(url || '')) || Number(media?.durationSeconds ?? media?.duration) > 0;
}
export function profileCoverSources(media?: SeenMedia, platform?: string) {
  const sources = [...new Set((isProfileVideo(media) ? [platform === 'ios' ? media?.iosPlaybackUrl : undefined, media?.mobileDataUrl, media?.secureUrl, media?.url, media?.playbackUrl] : [media?.secureUrl, media?.url, media?.thumbnailUrl, media?.posterUrl]).filter((url): url is string => Boolean(url)))];
  if (platform !== 'ios' || !isProfileVideo(media)) return sources;
  return sources.filter(url => !/\.(webm|ogv)(?:$|[?#])/i.test(url) && (url === media?.iosPlaybackUrl || !/^(webm|ogv)$/i.test(media?.format || '') || /\.(mp4|mov|m4v|m3u8)(?:$|[?#])/i.test(url)));
}
