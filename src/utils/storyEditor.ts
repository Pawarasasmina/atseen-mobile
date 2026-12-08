export type StoryAudience = 'everyone' | 'close_circle' | 'world';
export const storyAudiences: Record<StoryAudience, string> = { everyone: 'Everyone', close_circle: 'Friends', world: 'My World' };
export const nextStoryAudience = (current: StoryAudience): StoryAudience => current === 'everyone' ? 'close_circle' : current === 'close_circle' ? 'world' : 'everyone';
export const storyTextStyles = [{ value: 0, label: 'Classic' }, { value: 1, label: 'Strong' }, { value: 3, label: 'Serif' }, { value: 4, label: 'Mono' }, { value: 5, label: 'Neon' }];
export const storyGradients = [['#16233a', '#0b0e13'], ['#3d5f8f', '#0d1118'], ['#0f1f38', '#04060a']] as const;
export type StoryText = { id: string; text: string; x: number; y: number; fontSize: number; color: string; style: number; backgroundMode?: number; align?: 'left' | 'center' | 'right'; rotation?: number };
export type StoryMention = { userId: string; username: string; x: number; y: number; scale: number; st?: number; rotation?: number };
export type StoryDrawing = { id: string; color: string; size: number; points: { x: number; y: number }[] };
export type StoryEditorData = { flattened?: boolean; transform?: { scale: number; translateX: number; translateY: number; rotation?: number }; mediaFraming?: { fitMode: 'fit' | 'fill'; scale?: number; translateX?: number; translateY?: number }; textOverlays?: StoryText[]; mentions?: StoryMention[]; drawing?: StoryDrawing[]; questionSticker?: { id: string; prompt: string; x: number; y: number; scale?: number; rotation?: number } };
export function validateStoryVideo(durationMs?: number | null) {
  if (typeof durationMs !== 'number' || !Number.isFinite(durationMs) || durationMs <= 0) throw new Error('Could not read this video. Please choose another clip.');
  if (durationMs > 15000) throw new Error('Choose a video that is 15 seconds or shorter.');
}
export const storyPublishKey = () => `mobile-story-${Date.now()}-${Math.random().toString(36).slice(2)}`;
