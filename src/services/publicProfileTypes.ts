import type { DiscoverStory, Seen, UnifiedProfile, User } from '../types';
export type PublicProfile = UnifiedProfile & {
  profile: UnifiedProfile['profile'] & { activeStoryCount?: number; hasActiveStories?: boolean; friendInviteRingEarned?: boolean };
  viewerRelationship?: { following?: boolean; seeSignalSent?: boolean };
  profileStories?: DiscoverStory[];
  planets?: (import('./worldTypes').WorldPublication & { memberCount?: number; onlineMemberCount?: number; memberPreview?: User[] })[];
};
export type ProfileHighlight = { id: string; name: string; coverUrl?: string; stories: DiscoverStory[] };
