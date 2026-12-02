export const HIGHLIGHT_STORY_LIMIT = 100;
export const HIGHLIGHT_NAME_LIMIT = 16;

export function toggleHighlightStory(selected: string[], id: string) {
  return selected.includes(id) ? selected.filter(item => item !== id) : selected.length < HIGHLIGHT_STORY_LIMIT ? [...selected, id] : selected;
}

export function highlightCoverId(selected: string[], previous: string) {
  return selected.includes(previous) ? previous : selected[0] || '';
}

export function highlightAge(value?: string, now = Date.now()) {
  const stamp = value ? new Date(value).getTime() : NaN;
  if (!Number.isFinite(stamp)) return '';
  const days = Math.max(0, Math.floor((now - stamp) / 86400000));
  return days < 1 ? 'Today' : days < 7 ? `${days}d` : days < 30 ? `${Math.floor(days / 7)}w` : `${Math.floor(days / 30)}mo`;
}

export function highlightPayload(name: string, selected: string[], cover: string) {
  const storyIds = [...new Set(selected)];
  if (!storyIds.length || storyIds.length > HIGHLIGHT_STORY_LIMIT || !storyIds.includes(cover)) return null;
  return { name: name.trim().slice(0, HIGHLIGHT_NAME_LIMIT) || 'Highlights', storyIds, coverStoryId: cover };
}
