// U+FE0E forces the Wall eye to remain a monochrome text glyph on iOS.
export const WALL_REACTIONS = ['👁︎', '❤️', '🔥', '🥹', '😂', '🤝', '👏', '😮', '😍', '😢', '🫂', '💪', '🙏', '💯', '✨'] as const;
export const WALL_QUICK_REACTIONS = WALL_REACTIONS.slice(0, 6);
