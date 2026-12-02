export type Gift = {
  id: string; name: string; stars: number; caption?: string; imageUrl?: string; image?: string; isAnimated?: boolean;
  receivedCount?: number; category?: { id: string; name: string; sortOrder?: number } | null;
  displayScale?: number; imagePositionX?: number; imagePositionY?: number;
  animationConfigured?: boolean; idleMotion?: string; motionDelay?: number; showShine?: boolean; showHalo?: boolean;
  celebrationTier?: string; effectFamily?: string; objectEffect?: string;
};
