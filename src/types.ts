export type User = {
  id?: string;
  _id?: string;
  name?: string;
  displayName?: string;
  username?: string;
  avatar?: string;
  avatarUrl?: string | null;
  email?: string;
  role?: string;
  accountRole?: string;
  creatorApprovalStatus?: string | null;
  isCreator?: boolean;
  isVerified?: boolean;
  verified?: boolean;
  lastSeenAt?: string | null;
  activeStatus?: ActiveStatus | null;
};

export type ActiveStatus = {
  isActive?: boolean;
  emoji?: string;
  label?: string;
  color?: string;
  presetKey?: string;
  startedAt?: string | null;
  expiresAt?: string | null;
};

export type Session = { accessToken: string; user: User };

export type SeenComment = { id: string; text: string; createdAt?: string; author?: User; viewerSaved?: boolean; parentCommentId?: string | null; reactionCount?: number; reactionBreakdown?: Record<string, number>; topReactions?: string[]; viewerReaction?: string | null; replies?: SeenComment[]; audio?: { url?: string; duration?: number; waveform?: number[] } | null };
export type Engagement = { reactionCount?: number; reactionBreakdown?: Record<string, number>; topReactions?: string[]; reactors?: { id: string; reaction?: string; user?: User }[]; privateShareCount?: number; commentCount?: number; shareCount?: number; saveCount?: number; viewCount?: number; viewerReaction?: string | null; viewerShared?: boolean; viewerSaved?: boolean; comments?: SeenComment[] };
export type SeenMedia = { assetId?: string; secureUrl?: string; url?: string; playbackUrl?: string; iosPlaybackUrl?: string; mobileDataUrl?: string; thumbnailUrl?: string; posterUrl?: string; mediaType?: string; resourceType?: string; type?: string; mimeType?: string; format?: string; duration?: number; durationSeconds?: number; width?: number; height?: number };
export type SeenBlock = { id?: string; type?: string; order?: number; text?: string; url?: string; label?: string; media?: SeenMedia; metadata?: Record<string, unknown> };
export type SeenChapter = { stableChapterId?: string; id?: string; order?: number; title?: string; isPreview?: boolean; locked?: boolean; blocks?: SeenBlock[]; releaseMode?: 'IMMEDIATE' | 'SCHEDULED'; releaseAt?: string | null };
export type Seen = { id?: string; _id?: string; kind?: string; title?: string; summary?: string; description?: string; category?: string; publishedAt?: string; status?: string; previousSeen?: Seen | null; coverMedia?: SeenMedia; introMedia?: SeenMedia; creator?: User & { verified?: boolean; location?: string }; chapters?: SeenChapter[]; engagement?: Engagement; access?: string; statusVersion?: number; createdAt?: string; updatedAt?: string; isPinned?: boolean; series?: { id?: string; name?: string } | null; seriesId?: string | null; allowDownload?: boolean; ownerCount?: number; pricing?: { mode?: string; starsAmount?: number | null }; nextSeen?: Seen | null };
export type PublicationMedia = SeenMedia & { assetId: string; resourceType: 'image' | 'video' | 'raw'; mediaType: 'IMAGE' | 'VIDEO' | 'AUDIO' | 'VOICE'; secureUrl: string; thumbnailUrl?: string; format?: string; bytes?: number };
export type ChapterBlock = SeenBlock & { id: string; type: 'TEXT' | 'HIGHLIGHT' | 'KEY_POINT' | 'LIST' | 'POLL' | 'IMAGE' | 'VIDEO' | 'AUDIO' | 'VOICE' | 'LINK'; order: number; media?: PublicationMedia };
export type ExperiencePublication = Seen & {
  chapterCount?: number;
  updatedAt?: string;
  createdAt?: string;
  visibility?: string;
  isPinned?: boolean;
  seriesId?: string | null;
  series?: { id?: string; name?: string } | null;
  residentCount?: number;
  worldSeatCapacity?: number | null;
  planet?: { emoji?: string; faceEmoji?: string; name?: string; priceStars?: number };
  allowDownload?: boolean;
  experiencePath?: string;
  ownerCount?: number;
  pricing?: { mode?: 'FREE' | 'ONE_TIME' | string; presetId?: string | null; starsAmount?: number | null };
  status?: string;
  statusVersion?: number;
  draftVersion?: number;
};

export type DiscoverStory = { id: string; mediaUrl?: string; image?: string; thumbnailUrl?: string; mediaType?: string; caption?: string; duration?: number; viewed?: boolean; owner?: User; createdAt?: string; allowReactions?: boolean; allowReplies?: boolean; allowSharing?: boolean; audience?: string; editorMetadata?: { flattened?: boolean; sharedCard?: import('./utils/sharedNoteStory').SharedNoteCard; sourceStoryId?: string; mentions?: { userId?: string }[] }; viewerReaction?: string | null };
export type DiscoverWorld = { id?: string; title?: string; route?: string; peopleCount?: number; memberCount?: number };
export type DiscoverPerson = User & {
  userId?: string; creatorId?: string; coverImage?: string; cover?: string; category?: string; city?: string; country?: string; location?: string;
  status?: string; isFollowing?: boolean; following?: boolean; recommendationReason?: string; profileUrl?: string;
  media?: { url?: string; type?: string; poster?: string }; reason?: { code?: string; detail?: string };
  creator?: User & { cover?: string; category?: string; status?: string; location?: { city?: string }; following?: boolean; isFollowing?: boolean };
  storyAvailable?: boolean; hasUnseenStory?: boolean; stories?: DiscoverStory[];
  cardReason?: { code: string; title?: string; city?: string; count?: number; name?: string; category?: string };
  dream?: { title?: string; status?: string }; featuredSeen?: { id?: string; title?: string; category?: string }; latestSeen?: { id?: string; title?: string; category?: string };
  world?: DiscoverWorld | null; featuredOffer?: DiscoverWorld | null; worldMembers?: number; rankSignals?: { worldMembers?: number }; actions?: { following?: boolean };
  preview?: { quote?: string; happeningNow?: string; activeStatus?: ActiveStatus | null };
};
export type DiscoverData = {
  recommendations: DiscoverPerson[]; following: DiscoverPerson[]; friends?: DiscoverPerson[]; filters?: { id: string; label: string }[];
  topicChips?: { id: string; label: string }[]; followingCount?: number;
  localTonight?: { city: string; title?: string; subtitle?: string; avatars?: User[]; storyGroups?: DiscoverPerson[] } | null;
  pagination?: { nextCursor?: string | null; hasMore?: boolean; sessionId?: string };
};

export type ShareRecipient = User & { atSeenActive?: boolean; statusEmoji?: string; id: string; displayName?: string; avatarUrl?: string; isVerified?: boolean; reason?: string };
export type SharedContentResult = { sent?: { recipientId: string }[]; failed?: { recipientId: string; message: string }[] };

export type WallMedia = { transcript?: string; _id?: string; id?: string; assetId?: string; url?: string; secureUrl?: string; mediaType?: string; type?: string };
export type WallPost = {
  reactorPreviews?: User[];
  privateShareCount?: number;
  postType?: string;
  topic?: string;
  rightNow?: boolean;
  price?: number | null;
  currency?: string;
  isClosed?: boolean;
  canEdit?: boolean;
  canResolve?: boolean;
  canBump?: boolean;
  needsExpiryPrompt?: boolean;
  expiryPromptKind?: string;
  resolvedAt?: string | null;
  archived?: boolean;
  author?: User;
  entityRefs?: { entityId: string; entityType: string }[];
  supportCount?: number;
  reactions?: { reaction: string; count: number }[];
  comments?: WallComment[];
  id: string;
  originalPostId?: string;
  shareId?: string | null;
  text: string;
  shareCaption?: string;
  context?: string;
  location?: string;
  media?: WallMedia[];
  createdAt?: string;
  feedCreatedAt?: string;
  sharedBy?: User | null;
  creator?: User & { verified?: boolean };
  reactionCount?: number;
  reactionBreakdown?: Record<string, number>;
  topReactions?: string[];
  viewerReaction?: string | null;
  viewerReacted?: boolean;
  commentCount?: number;
  shareCount?: number;
  saveCount?: number;
  viewCount?: number;
  viewerShared?: boolean;
  viewerSaved?: boolean;
};

export type WallComment = { parentCommentId?: string | null; reactionCount?: number; viewerReaction?: string | null; viewerReposted?: boolean; repostCount?: number; topReactions?: (string | { reaction: string; count: number })[]; audio?: { url?: string; duration?: number; waveform?: number[] } | null; id: string; text: string; createdAt?: string; author?: User };
export type StoryGroup = {
  user: User;
  stories?: (DiscoverStory & { type?: string })[];
  activeStatus?: ActiveStatus | null;
  hasUnseenStories?: boolean;
  storyCount?: number;
  presence?: { isOnline?: boolean; lastActiveAt?: string | null };
};
export type WallStoriesData = { viewer?: User & StoryGroup; items: StoryGroup[] };
export type SawYouToday = { count: number; hasUnseen?: boolean; unseenCount?: number; people?: User[] };

export type Message = {
  id: string;
  clientMessageId?: string | null;
  senderId?: string;
  recipientId?: string;
  body?: string;
  mediaType?: string;
  messageKind?: string;
  messageChannel?: string;
  directAccessWindowId?: string | null;
  image?: { url?: string; width?: number; height?: number } | null;
  audio?: { url?: string; duration?: number; waveform?: number[] } | null;
  video?: { url?: string; duration?: number; width?: number; height?: number } | null;
  gift?: { name?: string; stars?: number; imageUrl?: string } | null;
  sharedContent?: { contentType?: string; contentId?: string | null; route?: string; title?: string; previewText?: string; imageUrl?: string; author?: User | null } | null;
  readAt?: string | null;
  createdAt?: string;
  locked?: boolean;
};

export type Conversation = {
  id: string;
  participant: User;
  lastMessage?: Message;
  unreadCount?: number;
  status?: 'ACTIVE' | 'REQUEST' | 'DECLINED' | string;
  archived?: boolean;
  muted?: boolean;
  requestReceived?: boolean;
  directAccessWindow?: DirectAccessWindow | null;
};

export type DirectAccessWindow = {
  id: string;
  fanId: string;
  creatorId: string;
  fan?: User | null;
  creator?: User | null;
  status?: string;
  settlementStatus?: string;
  source?: string;
  priceStars?: number;
  creatorNetStars?: number;
  creatorNetUsd?: number;
  fanMessageLimit?: number;
  fanMessagesUsed?: number;
  messagesRemaining?: number;
  openedAt?: string;
  expiresAt?: string;
  answeredAt?: string | null;
  refundedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
  questionQuote?: string;
};

export type ProfilePhoto = { id?: string; mediaUrl?: string; url?: string; thumbnailUrl?: string; mediaType?: string; type?: string; duration?: number; caption?: string; createdAt?: string | null };
export type PhotoReactions = { reactionCount: number; reactionBreakdown: Record<string, number>; viewerReaction: string | null; reactionPreview: (User & { emoji?: string })[]; reactors?: (User & { emoji?: string })[] };
export type ProfileGift = { id: string; name?: string; imageUrl?: string; stars?: number; source?: string; visibility?: string; fresh?: boolean; hiddenFromProfile?: boolean; featuredOnProfile?: boolean; thankedAt?: string | null; createdAt?: string; sender?: User };
export type ProfileSeries = { id: string; name: string; coverMedia?: SeenMedia; seenCount?: number; previewSeens?: Seen[]; isPinned?: boolean };
export type PageInfo = { page: number; limit: number; total: number; pages?: number; hasMore?: boolean };
export type UnifiedProfile = {
  profile: User & {
    ownerUserId?: string;
    friendInviteRingEarned?: boolean;
    memberNumber?: number;
    showMemberNumber?: boolean;
    displayName?: string;
    cover?: string;
    bio?: string;
    socialLinks?: { platform: string; url: string }[];
    categories?: string[];
    location?: string;
    verified?: boolean;
    isCreator?: boolean;
    directAccess?: { enabled?: boolean; priceStars?: number; durationHours?: number; messageLimit?: number; callEnabled?: boolean; callPriceStars?: number; callDurationMinutes?: number };
    creatorApprovalStatus?: string | null;
    creatorApplicationStatus?: string | null;
  };
  publicMetrics?: { publishedContentCount?: number; followerCount?: number; followingCount?: number; seenByCount?: number; supporterCount?: number };
  media?: ProfilePhoto[];
  series?: ProfileSeries[];
  photos?: ProfilePhoto[];
  wallPosts?: WallPost[];
  sharedWallPosts?: WallPost[];
  seens?: Seen[];
  sharedSeens?: Seen[];
  planets?: Seen[];
  experiences?: ExperiencePublication[];
  publicContent?: { id?: string; title?: string; description?: string; media?: { secureUrl?: string }[] }[];
  viewerCapabilities?: Record<string, boolean>;
};

export type ProfileViewers = { seenTodayCount?: number; worldVisitorCount?: number; signals?: { id: string; createdAt?: string; description?: string; actor?: User }[] };
export type Dream = { id?: string; emoji?: string; title?: string; reason?: string; photo?: { url: string } | null; supporters?: User[]; completedAt?: string | null; goalStars?: number; receivedStars?: number; supporterCount?: number; cameTrueCount?: number; status?: string; version?: number };
export type DreamData = { dream?: Dream | null; gifts?: { id: string; name?: string; stars?: number; imageUrl?: string }[] };

export type MainTab = 'seen' | 'discover' | 'wall' | 'messages' | 'profile';
export type CreateTarget = 'seen' | 'experience' | 'story' | 'note' | 'world';
