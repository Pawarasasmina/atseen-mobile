import type { ProfilePhoto } from '../types';

export function profilePhotos(items: ProfilePhoto[]) {
  return items.filter(item => Boolean(item.id) && !/video/i.test(item.type || item.mediaType || 'image')).slice().sort((a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0));
}
export function photoUrl(item: ProfilePhoto) { return item.url || item.mediaUrl || ''; }
export function photoShareUrl(base: string, username: string, id: string) { return `${base.replace(/\/$/, '')}/profile/${encodeURIComponent(username)}?photo=${encodeURIComponent(id)}`; }
export function photoAfterDeletion(items: ProfilePhoto[], id: string) {
  const index = items.findIndex(item => item.id === id), remaining = items.filter(item => item.id !== id);
  return { remaining, activeId: remaining[Math.max(0, Math.min(index, remaining.length - 1))]?.id || '' };
}
export type PhotoCrop = { x: number; y: number; scale: number };
export function movePhotoCrop(base: PhotoCrop, ratio: number, dx: number, dy: number, anchorX: number, anchorY: number) {
  const scale = Math.max(.4, Math.min(4, base.scale * ratio)), actualRatio = scale / base.scale;
  return { scale, x: base.x * actualRatio + dx - anchorX * (actualRatio - 1), y: base.y * actualRatio + dy - anchorY * (actualRatio - 1) };
}
