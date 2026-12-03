export type SeenPricingMode = 'FREE' | 'ONE_TIME';

export const seenMaxChapters = (mode: SeenPricingMode) => mode === 'ONE_TIME' ? 10 : 5;
export const seenChapterIsPreview = (mode: SeenPricingMode, index: number, selected?: boolean) => mode === 'FREE' || (selected ?? index === 0);
export const seenChapterVideoLimitSeconds = (mode: SeenPricingMode) => mode === 'ONE_TIME' ? 120 : 60;
export const seenPricing = (mode: SeenPricingMode, stars: number) => mode === 'ONE_TIME'
  ? { mode, starsAmount: Math.max(10, Math.round(stars || 10)), presetId: `paid-seen-${Math.max(10, Math.round(stars || 10))}` }
  : { mode, starsAmount: null, presetId: null };
export const paidSeenChapterError = (_mode: SeenPricingMode, _chapterCount: number) => '';
