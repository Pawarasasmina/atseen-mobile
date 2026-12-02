import type { ActiveStatus, SeenMedia, User } from '../types';

export type SearchType = 'all' | 'people' | 'seens' | 'experiences' | 'worlds' | 'wall_notes';
export type SearchHit = {
  id: string; type: string; title: string; subtitle?: string; description?: string;
  image?: string; route?: string; verified?: boolean;
  category?: string; coverMedia?: SeenMedia | null; location?: { city?: string; country?: string }; createdAt?: string;
  metadata?: { username?: string; orbitStatus?: string; activeStatus?: ActiveStatus | null; statusEmoji?: string; profileCategory?: string; creator?: User; author?: User; kind?: string;
    price?: number; pricingMode?: string; free?: boolean; unlocked?: boolean; subscriptionPriceCents?: number; chapterCount?: number; chapters?: (string | { id?: string; title?: string; preview?: string; p?: string })[];
    isOwn?: boolean; postType?: string; reactionCount?: number; commentCount?: number; saveCount?: number; isClosed?: boolean; closedReason?: string; expiresAt?: string;
  };
};
export type SearchSection = { items: SearchHit[]; total?: number; nextCursor?: string | null };
export type SearchResults = SearchSection & { sections?: Partial<Record<SearchType, SearchSection>> };
export type SearchDefaults = { sections?: Partial<Record<SearchType, SearchSection>>; trending?: { label: string }[]; recent?: { id: string; query: string; selectedType?: SearchType }[] };
