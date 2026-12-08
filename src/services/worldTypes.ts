import type { ExperiencePublication, User, Engagement } from '../types';

export type WorldMembership = { joinedAt?: string; currentPeriodStart?: string; id?: string; status?: string; memberNumber?: number; currentPeriodEnd?: string; starsPerPeriod?: number; cancelAtPeriodEnd?: boolean };
export type WorldPublication = ExperiencePublication & {
  viewer?: { isOwner?: boolean; isMember?: boolean; memberNumber?: number; currentPeriodEnd?: string };
  membershipOffer?: { enabled?: boolean; regularPrice?: number; introPrice?: number; nextMemberNumber?: number };
  paymentAvailable?: boolean;
  worldFoundingCapacity?: number;
  members?: { count?: number; previewAvatars?: User[] };
  includedExperiences?: ExperiencePublication[];
  bonusChapters?: { id: string; seenId: string; seenTitle?: string; title?: string; chapterIndex?: number; chapterId?: string; coverMedia?: ExperiencePublication['coverMedia'] }[];
};
export type MemberWorldResult = { world: WorldPublication; membership: WorldMembership; engagement?: Engagement };
export type WorldMembershipEntry = WorldMembership & { creator?: User; premiumPublication?: ExperiencePublication | null };
