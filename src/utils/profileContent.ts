import type { ExperiencePublication, ProfileSeries } from '../types';
export type ProfileSeenTile = { key: string; item?: ExperiencePublication; series?: ProfileSeries };
const idOf = (item: { id?: string; _id?: string }) => String(item.id || item._id || '');
export function profileSeenTiles(seens: ExperiencePublication[], series: ProfileSeries[] = []): ProfileSeenTile[] {
  const visible = seens.filter(item => item.kind === 'SEEN' && !['DRAFT', 'ARCHIVED', 'REMOVED'].includes(item.status || '') && item.visibility !== 'LINK_ONLY');
  const seriesId = (item: ExperiencePublication) => item.seriesId || item.series?.id || '';
  const groups = series.flatMap(group => {
    const items = visible.filter(item => seriesId(item) === group.id);
    return items.length ? [{ key: `series-${group.id}`, series: { ...group, seenCount: items.length, previewSeens: items, coverMedia: items[0].coverMedia } }] : [];
  });
  const groupedIds = new Set(groups.map(tile => tile.series.id));
  return [...groups, ...visible.filter(item => !groupedIds.has(seriesId(item))).map(item => ({ key: idOf(item), item }))];
}
