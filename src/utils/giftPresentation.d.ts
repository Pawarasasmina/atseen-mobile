import type { Gift } from '../services/giftTypes';
export const IDLE_MOTIONS: string[];
export function prototypeGiftPreset(gift: Gift): { idleMotion: string; objectEffect: string; effectFamily: string; showShine: boolean; showHalo: boolean };
export function resolvedGiftTier(gift: Gift): string;
