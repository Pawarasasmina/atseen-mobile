import type { User, Seen, WallPost, PageInfo } from '../types';
export type SavedCategory = 'places' | 'journeys' | 'experiences' | 'people' | 'posts' | 'books' | 'comments';
export type SavedEntry = {
  id: string; subtitle?: string; saved?: boolean; commentId?: string; type?: string; title?: string; name?: string; username?: string;
  description?: string; text?: string; recommendationText?: string; body?: string; image?: string; cover?: string; avatar?: string;
  location?: string; address?: string; category?: string; savedAt?: string; route?: string; author?: User; creator?: User;
  parent?: { type?: string; id?: string; title?: string; route?: string }; item?: Seen | WallPost; coverMedia?: { secureUrl?: string };
};
export type SavedPage = { items: SavedEntry[]; pagination: PageInfo };
export type SavedOverview = { counts: Record<SavedCategory, number>; metadata?: { experiences?: { unlockedCount?: number } } };
export type InvitationLanding = { inviter: { name: string; username: string; avatar?: string }; joinedCount: number; fanNumber: number; previews: { id: string; title: string; coverUrl: string; resourceType: string }[] };
