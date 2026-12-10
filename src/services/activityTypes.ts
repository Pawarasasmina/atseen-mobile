import type { User } from '../types';

export type ActivityDirection = 'received' | 'sent';
export type ActivityItem = {
  id: string; type?: string; direction?: ActivityDirection; filter?: string; filterKeys?: string[];
  title?: string; description?: string; preview?: string; createdAt?: string;
  actor?: User | null; relatedCreator?: User | null;
  target?: { id?: string; type?: string; preview?: string; imageUrl?: string; videoUrl?: string } | null;
  relatedContent?: { title?: string; thumbnailUrl?: string } | null;
  route?: string; actionPath?: string; canAcknowledge?: boolean; acknowledged?: boolean; read?: boolean;
  starsChange?: number; usdAmount?: number; event?: string; reference?: { type?: string; id?: string };
  transactionId?: string; ledgerEntryId?: string; walletLedgerId?: string; messageId?: string; dedupeKey?: string;
  metadata?: { imageUrl?: string; videoUrl?: string; giftImageUrl?: string; canAnswer?: boolean; refundCoins?: number; [key: string]: unknown };
};
export type ActivityLedgerEntry = {
  id: string; event: string; starsChange: number; usdAmount?: number; createdAt?: string; reference?: { type?: string; id?: string };
  counterparty?: User; publication?: { id?: string; kind?: string; title?: string; imageUrl?: string; videoUrl?: string };
  metadata?: ActivityItem['metadata'];
};
export type ActivityResult = {
  items?: ActivityItem[]; activity?: ActivityItem[]; unreadCount?: number;
  todaySeen?: { count: number; people: User[] } | null;
  pageInfo?: { hasMore?: boolean; nextPage?: number | null };
};
