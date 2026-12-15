import type { SupportTicket, BusinessVerification, Booking, LicenceDetails } from './businessSupportTypes';
import type { ChapterBlock, Conversation, DirectAccessWindow, DiscoverData, DreamData, Engagement, ExperiencePublication, Message, MessageGroup, ProfileViewers, PublicationMedia, SawYouToday, Seen, SeenBlock, SeenChapter, SeenMedia, Session, SharedContentResult, ShareRecipient, StoryGroup, UnifiedProfile, User, WallComment, WallPost, WallStoriesData, WorldManagement, WorldPricing } from '../types';
import { RequestTimeoutError, withRequestTimeout } from '../utils/requestTimeout';

export const API_BASE_URL = (process.env.EXPO_PUBLIC_API_BASE_URL || 'http://10.0.2.2:3104/api').replace(/\/$/, '');
export const WEB_BASE_URL = (process.env.EXPO_PUBLIC_WEB_BASE_URL || 'http://localhost:5173').replace(/\/$/, '');
const API_REQUEST_ORIGIN = (process.env.EXPO_PUBLIC_API_REQUEST_ORIGIN || 'http://localhost:5173').replace(/\/$/, '');
export const API_ORIGIN = API_BASE_URL.replace(/\/api$/, '');
export const resolveMediaUrl = (value = '') => !value || /^https?:\/\//i.test(value) ? value : `${API_ORIGIN}${value.startsWith('/') ? '' : '/'}${value}`;

import type { ChatGift, Dream, PageInfo, ProfileGift, ProfilePhoto } from '../types';
import type { AccountOwnership, AccountSettings, AccountType, AiStatus, ContentSettings, MonetizationSettings, PayoutReceipt, PayoutWallet, PrivacySettings, SettingsMembership } from './settingsTypes';

let accessTokenProvider: (() => string) | null = null;
let refreshTokenProvider: (() => string) | null = null;
let sessionUpdater: ((session: Session | null) => void | Promise<void>) | null = null;
let unauthorizedHandler: (() => void) | null = null;
let refreshPromise: Promise<{ accessToken: string; refreshToken: string }> | null = null;

class ApiRequestError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
  }
}

export const setAccessTokenProvider = (provider: (() => string) | null, viewerId = '') => { accessTokenProvider = provider; currentViewerId = viewerId; };
export const setRefreshTokenProvider = (provider: (() => string) | null) => { refreshTokenProvider = provider; };
let currentViewerId = '';
export const getCurrentViewerId = () => currentViewerId;
const contentViewSessionId = `rn-${Date.now()}-${Math.random().toString(36).slice(2)}`;
type SeenPollResult = { counts: number[] | null; totalVotes: number | null; viewerChoice: number | null; resultsVisible: boolean };

export const setCurrentViewerId = (viewerId = '') => { currentViewerId = viewerId; };
export const setSessionUpdater = (handler: ((session: Session | null) => void | Promise<void>) | null) => { sessionUpdater = handler; };
export const setUnauthorizedHandler = (handler: (() => void) | null) => { unauthorizedHandler = handler; };

function headersFor(options: RequestInit, accessToken = '') {
  const headers: Record<string, string> = { Accept: 'application/json', Origin: API_REQUEST_ORIGIN, 'X-Requested-With': 'XMLHttpRequest', 'X-OnlyMe-Client': 'mobile', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) };
  if (!(options.body instanceof FormData)) headers['Content-Type'] = 'application/json';
  return { ...headers, ...(options.headers as Record<string, string> | undefined) };
}

function apiErrorMessage(body: unknown, status: number) {
  const message = typeof body === 'object' && body && 'message' in body ? String((body as { message?: string }).message || '') : '';
  if (message) return message;
  if (status === 401) return 'Please sign in again.';
  if (status === 403) return 'You are not allowed to do that.';
  if (status === 404) return 'That item is not available.';
  if (status === 429) return 'Too many requests. Please wait a moment.';
  if (status >= 500) return 'The service is unavailable. Please retry.';
  return `Request failed (${status})`;
}

async function refreshAccessToken() {
  if (!refreshPromise) {
    const refreshToken = refreshTokenProvider?.() || '';
    refreshPromise = withRequestTimeout(async signal => {
      const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: headersFor({ method: 'POST' }),
        ...(refreshToken ? { body: JSON.stringify({ refreshToken }) } : {}),
        signal,
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new ApiRequestError(apiErrorMessage(body, response.status), response.status);
      return { accessToken: String(body?.data?.accessToken || ''), refreshToken: String(body?.data?.refreshToken || refreshToken) };
    })
      .finally(() => { refreshPromise = null; });
  }
  return refreshPromise;
}

async function monitoredRequest(path: string, operation: () => Promise<Response>) {
  const monitoring = await import('./monitoring').catch(() => null);
  return monitoring ? monitoring.monitorApiRequest(path, operation) : operation();
}

function uploadResponse(url: string, options: RequestInit, accessToken: string, onProgress: (percent: number) => void): Promise<Response> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(options.method || 'POST', url);
    xhr.withCredentials = true;
    xhr.timeout = 120000;
    Object.entries(headersFor(options, accessToken)).forEach(([key, value]) => {
      // Native XHR owns multipart boundaries and does not need a browser Origin.
      if (key.toLowerCase() !== 'origin') xhr.setRequestHeader(key, value);
    });
    xhr.upload.onprogress = (event) => { if (event.lengthComputable) onProgress(Math.min(99, Math.round(event.loaded / event.total * 100))); };
    xhr.onload = () => resolve(new Response(xhr.responseText, { status: xhr.status }));
    xhr.onerror = () => reject(new Error('Upload connection failed.'));
    xhr.ontimeout = () => reject(new Error('Upload timed out.'));
    xhr.send(options.body as FormData);
  });
}

async function request<T>(path: string, options: RequestInit = {}, explicitAccessToken = '', retry = true, onUploadProgress?: (percent: number) => void, nativeStoryUpload = false): Promise<T> {
  const accessToken = explicitAccessToken || accessTokenProvider?.() || '';
  let response: Response;
  let body: any;
  try {
    const result = await withRequestTimeout(async signal => {
      const response = await monitoredRequest(path, () => path === '/posts' && options.body instanceof FormData ? import('./wallNoteFileUpload').then(module => module.uploadWallNoteFile(`${API_BASE_URL}${path}`, { ...options, signal, headers: headersFor(options, accessToken) }, accessToken)) : /^\/(?:publications|posts)\/[^/]+\/comments$/.test(path) && options.body instanceof FormData ? import('./voiceCommentFileUpload').then(module => module.uploadVoiceCommentFile(`${API_BASE_URL}${path}`, { ...options, signal, headers: headersFor(options, accessToken) }, accessToken)) : path.endsWith('/world-management/cover') && options.body instanceof FormData ? import('./worldCoverFileUpload').then(module => module.uploadWorldCoverFile(`${API_BASE_URL}${path}`, { ...options, signal }, accessToken)) : path === '/profile/me/avatar' && options.body instanceof FormData ? import('./avatarFileUpload').then(module => module.uploadAvatarFile(`${API_BASE_URL}${path}`, options, accessToken)) : nativeStoryUpload ? import('./storyFileUpload').then(module => module.uploadStoryFile(`${API_BASE_URL}${path}`, { ...options, signal, headers: headersFor(options, accessToken) }, accessToken)) : onUploadProgress ? uploadResponse(`${API_BASE_URL}${path}`, options, accessToken, onUploadProgress) : fetch(`${API_BASE_URL}${path}`, { ...options, signal, credentials: 'include', headers: headersFor(options, accessToken) }));
      return { response, body: await response.json().catch(() => ({})) };
    }, options.body instanceof FormData ? 120000 : 20000, options.signal);
    response = result.response; body = result.body;
  } catch (cause) {
    if (cause instanceof RequestTimeoutError) throw cause;
    if (['WALL_NOTE_UPLOAD_FILE', 'VOICE_COMMENT_UPLOAD_FILE', 'STORY_UPLOAD_FILE', 'AVATAR_UPLOAD_FILE', 'WORLD_COVER_UPLOAD_FILE', 'WORLD_COVER_UPLOAD_NETWORK'].includes((cause as { code?: string })?.code || '')) throw cause;
    throw new Error('Could not connect. Check your internet connection and try again.');
  }
  if (!response.ok) {
    if (response.status === 401 && retry) {
      try {
        const refreshed = await refreshAccessToken();
        const me = await request<{ user: Session['user'] }>('/auth/me', {}, refreshed.accessToken, false);
        const session = { accessToken: refreshed.accessToken, ...(refreshed.refreshToken ? { refreshToken: refreshed.refreshToken } : {}), user: me.user };
        await sessionUpdater?.(session);
        return request<T>(path, options, refreshed.accessToken, false, onUploadProgress, nativeStoryUpload);
      } catch (refreshError) {
        // A timeout, offline transition, or temporary backend failure does not
        // invalidate the saved session. Log out only when the server explicitly
        // rejects the refresh credentials.
        if (refreshError instanceof ApiRequestError && [401, 403].includes(refreshError.status)) unauthorizedHandler?.();
        throw refreshError;
      }
    }
    throw Object.assign(new ApiRequestError(apiErrorMessage(body, response.status), response.status), { code: body.code });
  }
  onUploadProgress?.(100);
  return body.data as T;
}

function formFrom(values: Record<string, string>) {
  const form = new FormData();
  Object.entries(values).forEach(([key, value]) => form.append(key, value));
  return form;
}

async function syncSessionUser() {
  const me = await request<{ user: Session['user'] }>('/auth/me').catch(() => null);
  const token = accessTokenProvider?.();
  if (me) await sessionUpdater?.({ accessToken: token || '', refreshToken: refreshTokenProvider?.() || '', user: me.user });
}

export type ExperienceDraftPayload = {
  allowDownload?: boolean;
  category?: string;
  commentsEnabled?: boolean;
  description?: string;
  experiencePath?: string;
  kind?: 'EXPERIENCE';
  pricing?: { mode: 'FREE' | 'ONE_TIME'; presetId: string | null; starsAmount: number | null };
  statusVersion?: number;
  summary?: string;
  tags?: string[];
  title?: string;
};

export type ChapterPayload = { blocks: SeenBlock[]; isPreview: boolean; releaseMode: 'IMMEDIATE'; statusVersion: number; title: string };
export type PickedUpload = { uri: string; name?: string; type?: string };

export type PaidCall = {
  id: string; type: 'AUDIO' | 'VIDEO'; status: string; direction: 'INCOMING' | 'OUTGOING';
  caller: { id: string; displayName?: string; username?: string; avatarUrl?: string | null };
  recipient: { id: string; displayName?: string; username?: string; avatarUrl?: string | null };
  paid: boolean; topic?: string; priority?: boolean; priceStars?: number; durationLimitSeconds?: number;
  settlementStatus?: string; scheduledFor?: string | null; rescheduleRequestedAt?: string | null;
  rescheduleRequestedBy?: string | null; endedAt?: string | null; createdAt?: string;
  connectedAt?: string | null; durationSeconds?: number; endReason?: string;
};

function uploadForm(file: PickedUpload, fields: Record<string, string | number | boolean | undefined | null>, fieldName = 'file') {
  const body = new FormData();
  const name = file.name || file.uri.split('/').pop() || 'upload.jpg';
  const type = file.type || (/\.(mp4|m4v)$/i.test(name) ? 'video/mp4' : /\.(mov)$/i.test(name) ? 'video/quicktime' : /\.(webm)$/i.test(name) ? 'video/webm' : /\.(m4a)$/i.test(name) ? 'audio/mp4' : /\.(ogg)$/i.test(name) ? 'audio/ogg' : /\.(wav)$/i.test(name) ? 'audio/wav' : /\.(png)$/i.test(name) ? 'image/png' : /\.(webp)$/i.test(name) ? 'image/webp' : 'image/jpeg');
  body.append(fieldName, { uri: file.uri, name, type } as unknown as Blob);
  Object.entries(fields).forEach(([key, value]) => {
    if (value !== undefined && value !== null) body.append(key, String(value));
  });
  return body;
}

async function allArchivePages<T>(load: (page: number) => Promise<{ items: T[]; pagination: PageInfo }>) {
  const items: T[] = [];
  let page = 1;
  while (true) {
    const result = await load(page);
    items.push(...result.items);
    const pagination = result.pagination;
    if (!(pagination.hasMore ?? page < (pagination.pages ?? Math.ceil(pagination.total / pagination.limit)))) break;
    page++;
  }
  return items;
}

export const api = {
  submitModerationAppeal: (reportModel: string, reportId: string, statement: string) => request<unknown>('/appeals', {method:'POST',body:JSON.stringify({reportModel,reportId,statement})}),
  getVoiceTranslationLanguages: () => request<{languages:{code:string;name:string}[]}>('/voice/translation-languages'),
  translateVoiceTranscript: (text: string, targetLanguage: string, sourceLanguage = '') => request<{translatedText:string;detectedLanguage?:string}>('/voice/translate',{method:'POST',body:JSON.stringify({text,targetLanguage,...(sourceLanguage?{sourceLanguage}:{})})}),
  getSupportTickets: () => request<{ tickets: SupportTicket[] }>('/support/tickets'),
  createSupportTicket: (category: string, text: string) => request<{ ticket: SupportTicket }>('/support/tickets', { method: 'POST', body: JSON.stringify({ category, text }) }),
  replySupportTicket: (id: string, text: string) => request<{ ticket: SupportTicket }>(`/support/tickets/${encodeURIComponent(id)}/messages`, { method: 'POST', body: JSON.stringify({ text }) }),
  getBusinessVerification: () => request<{ verification: BusinessVerification | null }>('/business/verification'),
  submitBusinessLicence: (details: LicenceDetails, file: PickedUpload) => request<{ verification: BusinessVerification }>('/business/verification', { method: 'POST', body: uploadForm(file, details, 'document') }),
  getBusinessBookings: () => request<{ items: Booking[] }>('/business/bookings'),
  requestBusinessBooking: (offerId: string, scheduledAt: string) => request<{ item: Booking }>('/business/bookings', { method: 'POST', body: JSON.stringify({ offerId, scheduledAt }) }),
  updateBusinessBooking: (id: string, status: 'CONFIRMED' | 'COMPLETED' | 'CANCELLED') => request<{ item: Booking }>(`/business/bookings/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  disputeBusinessBooking: (id: string, reason: string) => request<{ item: Booking }>(`/business/bookings/${encodeURIComponent(id)}/dispute`, { method: 'POST', body: JSON.stringify({ reason }) }),
  updateBusinessContact: (kind: 'call' | 'directions' | 'website', value: string) => request<{ businessContact: NonNullable<UnifiedProfile['profile']['businessContact']> }>('/profile/me/business-contact', { method: 'PATCH', body: JSON.stringify({ kind, value }) }),
  exchangeMobileGoogle: (code: string, verifier: string) => request<Session>('/auth/google/mobile-exchange', { method: 'POST', body: JSON.stringify({ code, verifier }) }, '', false),
  saveDeviceLogin: (token: string) => request<{ token: string }>('/auth/saved-login', { method: 'POST', body: '{}' }, token),
  resumeDeviceLogin: (token: string) => request<Session>('/auth/saved-login/resume', { method: 'POST', body: JSON.stringify({ token }) }, '', false),
  forgetDeviceLogin: (token: string) => request<unknown>('/auth/saved-login/forget', { method: 'POST', body: JSON.stringify({ token }) }, '', false),
  checkUsername: (username: string, signal?: AbortSignal) => request<{ username: string; available: boolean }>(`/profile/username-availability?username=${encodeURIComponent(username)}`, { signal }, '', false),
  updateAccountType: async (profileType: string, category: string, contactButtons: string[]) => {
    const result = await request<{ user: User }>('/auth/profile-type', { method: 'PUT', body: JSON.stringify({ profileType, category, contactButtons, confirmed: true }) });
    await syncSessionUser();
    return result;
  },
  register: (payload: { firstName: string; lastName: string; username: string; identifier: string; password: string; dateOfBirth: string; preferredLanguage: string }) => request<Session>('/auth/register', { method: 'POST', body: JSON.stringify(payload) }, '', false),
  matchOnboardingContacts: (phoneNumbers: string[]) => request<{ suggestions: import('./onboardingTypes').SuggestedPerson[] }>('/onboarding/contacts/match', { method: 'POST', body: JSON.stringify({ phoneNumbers }) }),
  getOnboarding: (accessToken?: string) => request<import('./onboardingTypes').OnboardingState>('/onboarding', {}, accessToken || ''),
  saveOnboarding: (step: import('./onboardingTypes').OnboardingAction, payload = {}, accessToken = '') => request<import('./onboardingTypes').OnboardingState>(`/onboarding/${step}`, { method: step === 'complete' ? 'POST' : 'PUT', body: JSON.stringify(payload) }, accessToken),
  getOnboardingSuggestions: () => request<{ suggestions: import('./onboardingTypes').SuggestedPerson[] }>('/onboarding/suggestions'),
  getOwnerArchive: async () => {
    const [publications, posts] = await Promise.all([
      allArchivePages(page => request<{ items: ExperiencePublication[]; pagination: PageInfo }>(`/publications/mine?status=ARCHIVED&page=${page}&limit=100`)),
      allArchivePages(page => request<{ items: WallPost[]; pagination: PageInfo }>(`/posts/mine?status=archived&page=${page}&limit=100`)),
    ]);
    return { publications, posts };
  },
  restoreArchivedPublication: (id: string, statusVersion: number) => request<unknown>(`/publications/mine/${encodeURIComponent(id)}/restore`, { method: 'POST', body: JSON.stringify({ statusVersion }) }),
  restoreArchivedPost: (id: string) => request<unknown>(`/posts/${encodeURIComponent(id)}/restore`, { method: 'POST' }),
  getWaysToEarn: () => request<import('./waysToEarnTypes').WaysToEarnData>('/creator/ways-to-earn'),
  getCreatorDashboard: () => request<import('./creatorDashboardTypes').CreatorDashboard>('/creator/dashboard'),
  getCreatorGrow: () => request<import('./creatorDashboardTypes').CreatorGrow>('/creator/grow'),
  getCreatorInvitationLanding: (code: string) => request<import('./creatorDashboardTypes').GrowInvitationLanding>(`/creator/referrals/${encodeURIComponent(code)}/landing`),
  getCreatorWeeklyShares: () => request<{ items: { shares?: number }[] }>('/shares/weekly-summary'),
  searchDefaults: () => request<import('./searchTypes').SearchDefaults>('/search/defaults'),
  searchWallNotes: (q: string, cursor = '') => request<import('./searchTypes').SearchResults>(`/search?${new URLSearchParams({ q, cursor, type: 'wall_notes', limit: '30', sort: 'newest' })}`),
  search: (q: string, type: import('./searchTypes').SearchType = 'all', cursor = '') => request<import('./searchTypes').SearchResults>(`/search?q=${encodeURIComponent(q)}&type=${type}&limit=18&sort=relevant${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`),
  updateProfileStatus: async (payload: { status?: string | null; clear?: boolean }) => {
    const result = await request<{ activeStatus: UnifiedProfile['profile']['activeStatus'] }>('/profiles/me/status', { method: 'PATCH', body: JSON.stringify(payload) });
    await syncSessionUser();
    return result;
  },
  getLegacyNote: (id: string) => request<{ post: WallPost }>(`/wall/${encodeURIComponent(id)}`),
  getLegacyNoteComments: (id: string, shareId?: string) => request<{ comments: { id: string; text: string; author?: import('../types').User }[] }>(`/wall/${encodeURIComponent(id)}/comments${shareId ? `?shareId=${encodeURIComponent(shareId)}` : ''}`),
  getFeedPost: (id: string) => request<{ post: WallPost }>(`/posts/${encodeURIComponent(id)}`),
  getWallReactors: (id: string) => request<{ counts: Record<string, number>; total: number; reactions: { id: string; reaction: string; user: User }[] }>(`/posts/${encodeURIComponent(id)}/reactions`),
  reactToWallComment: (id: string, commentId: string, reaction: string) => request<{ post: WallPost }>(`/posts/${encodeURIComponent(id)}/comments/${encodeURIComponent(commentId)}/reaction`, { method: 'PUT', body: JSON.stringify({ reaction }) }),
  deleteWallComment: (id: string, commentId: string) => request<{ post: WallPost }>(`/posts/${encodeURIComponent(id)}/comments/${encodeURIComponent(commentId)}`, { method: 'DELETE' }),
  reportWallComment: (id: string, commentId: string, reason: string) => request<unknown>(`/posts/${encodeURIComponent(id)}/comments/${encodeURIComponent(commentId)}/report`, { method: 'POST', body: JSON.stringify({ reason }) }),
  repostWallComment: (commentId: string) => request<{ reposted: boolean; repostCount: number }>(`/reposts/cm/${encodeURIComponent(commentId)}`, { method: 'PUT', body: JSON.stringify({ targetModel: 'FeedPost' }) }),
  sendSharedWallNote: (id: string, recipientIds: string[], text: string) => request<SharedContentResult>('/messages/share', { method: 'POST', body: JSON.stringify({ recipientIds, text: text.trim(), sharedContent: { contentType: 'feed_post', contentId: id } }) }),
  sendSharedTicket: (ownerUserId: string, recipientIds: string[], text: string, accessToken?: string) => request<SharedContentResult>('/messages/share', { method: 'POST', body: JSON.stringify({ recipientIds, text: text.trim(), sharedContent: { contentType: 'ticket', contentId: ownerUserId } }) }, accessToken || ''),
  reactToFeedPost: (id: string, reaction: string) => request<{ post: WallPost }>(`/posts/${encodeURIComponent(id)}/reaction`, { method: 'PUT', body: JSON.stringify({ reaction }) }),
  saveFeedPost: (id: string) => request<{ post: WallPost }>(`/posts/${encodeURIComponent(id)}/save`, { method: 'PUT' }),
  shareFeedPost: (id: string, caption = '') => request<{ post: WallPost }>(`/posts/${encodeURIComponent(id)}/share`, { method: 'PUT', body: JSON.stringify({ caption }) }),
  commentOnFeedPost: (id: string, text: string, parentCommentId: string | null = null) => request<{ post: WallPost }>(`/posts/${encodeURIComponent(id)}/comments`, { method: 'POST', body: JSON.stringify({ text, parentCommentId }) }),
  voiceCommentOnFeedPost: (id: string, uri: string, waveform: number[], text = '', parentCommentId: string | null = null) => {
    const body = uploadForm({ uri, name: 'wall-comment.m4a', type: 'audio/mp4' }, { text, waveform: JSON.stringify(waveform), ...(parentCommentId ? { parentCommentId } : {}) }, 'voice');
    return request<{ post: WallPost }>(`/posts/${encodeURIComponent(id)}/comments`, { method: 'POST', body });
  },
  editFeedPost: (post: WallPost, text: string) => request<{ post: WallPost }>(`/posts/${encodeURIComponent(post.originalPostId || post.id)}`, { method: 'PUT', body: JSON.stringify({ text, context: post.context || '', location: post.location || '', entityRefs: post.entityRefs || [] }) }),
  getArchivedFeedPosts: (page = 1) => request<{ items: WallPost[]; pagination: PageInfo }>(`/posts/mine?status=archived&page=${page}&limit=30`),
  archiveFeedPost: (id: string) => request<unknown>(`/posts/${encodeURIComponent(id)}/archive`, { method: 'POST' }),
  getProfileConnections: (type: string, page = 1) => request<{ accounts: User[]; pagination: PageInfo }>(`/profiles/me/connections?type=${encodeURIComponent(type)}&page=${page}&limit=30`),
  getProfileMedia: () => request<{ media: ProfilePhoto[] }>('/profiles/me/media?limit=100'),
  uploadProfileMedia: (file: PickedUpload, onProgress?: (percent: number) => void) => request<{ media: ProfilePhoto }>('/profiles/me/media', { method: 'POST', body: uploadForm(file, {}, 'media') }, '', true, onProgress),
  removeProfilePhoto: (id: string) => request(`/profiles/me/media/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getPhotoReactions: (username: string, id: string) => request<import('../types').PhotoReactions>(`/profiles/${encodeURIComponent(username)}/media/${encodeURIComponent(id)}/reactions`),
  setPhotoReaction: (username: string, id: string, reaction: string | null) => request<import('../types').PhotoReactions>(`/profiles/${encodeURIComponent(username)}/media/${encodeURIComponent(id)}/reaction`, { method: 'PUT', body: JSON.stringify({ reaction }) }),
  updateProfile: async (payload: { displayName: string; username: string; bio: string; email?: string; city?: string; country?: string; preferredLanguage?: string; phoneNumber?: string; whatsapp?: string; socialLinks?: { platform: string; url: string }[] }) => {
    const result = await request<unknown>('/profile/me', { method: 'PATCH', body: JSON.stringify(payload) });
    await syncSessionUser();
    return result;
  },
  getEditProfile: () => request<{ account: { email: string; phone?: string; firstName?: string; lastName?: string }; profile: { displayName: string; username: string; profilePhoto?: string; bio?: string; city?: string; country?: string; preferredLanguage?: string; phoneNumber?: string; whatsapp?: string; socialLinks?: { platform: string; url: string }[] } }>('/profile/me'),
  getSettingsAccounts: (kind: 'blocked' | 'muted') => request<{ items: { id: string; displayName: string; username?: string; profilePhoto?: string; muteTypes?: string[]; kind?: 'group' }[] }>(`/settings/${kind}-accounts`),
  removeSettingsAccount: (kind: 'blocked' | 'muted', id: string) => request<unknown>(`/settings/${kind}-accounts/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  updateAccountLanguage: (preferredLanguage: string) => request<unknown>('/settings/account', { method: 'PATCH', body: JSON.stringify({ preferredLanguage }) }),
  logout: () => request<unknown>('/auth/logout', { method: 'POST' }),
  requestAccountDeletion: () => request<unknown>('/auth/account', { method: 'DELETE' }),
  getPrivacy: () => request<PrivacySettings>('/settings/privacy'),
  updatePrivacy: async (privacySettings: Record<string, string | boolean>) => {
    const result = await request<PrivacySettings>('/settings/privacy', { method: 'PATCH', body: JSON.stringify({ privacySettings }) });
    await syncSessionUser();
    return result;
  },
  updateMemberNumberVisibility: async (showMemberNumber: boolean) => {
    const result = await request<PrivacySettings>('/settings/privacy', { method: 'PATCH', body: JSON.stringify({ showMemberNumber }) });
    await syncSessionUser();
    return result;
  },
  getAccountSettings: () => request<AccountSettings>('/settings/account'),
  updateAccountSettings: async (payload: { profileAccountType?: AccountType; profileCategory?: string; confirmSwitch?: boolean; businessContactButtons?: string[]; preferredLanguage?: string; timezone?: string }) => {
    const result = await request<AccountSettings>('/settings/account', { method: 'PATCH', body: JSON.stringify(payload) });
    await syncSessionUser();
    return result;
  },
  getAccountOwnership: () => request<AccountOwnership>('/auth/account/ownership'),
  getVerificationBadgeStatus: (accessToken?: string) => request<import('./settingsTypes').VerificationBadgeStatus>('/identity', {}, accessToken || ''),
  getIdentityApplication: async () => {
    const result = await request<{ verification: import('./verificationTypes').IdentityApplication }>('/creator/verification');
    if (result.verification?.purpose === 'IDENTITY' && result.verification.status === 'APPROVED') await syncSessionUser();
    return result;
  },
  saveIdentityDraft: (payload: import('./verificationTypes').IdentityForm) => request<{ verification: import('./verificationTypes').IdentityApplication }>('/creator/verification/identity/draft', { method: 'PUT', body: JSON.stringify(payload) }),
  uploadIdentityDocument: (field: import('./verificationTypes').VerificationDocumentField, file: PickedUpload) => request<{ verification: import('./verificationTypes').IdentityApplication }>(`/creator/verification/upload/${field}`, { method: 'POST', body: uploadForm(file, {}, 'document') }),
  deleteIdentityDocument: (field: import('./verificationTypes').VerificationDocumentField) => request<{ verification: import('./verificationTypes').IdentityApplication }>(`/creator/verification/upload/${field}`, { method: 'DELETE' }),
  submitIdentityApplication: (resubmit: boolean) => request<{ verification: import('./verificationTypes').IdentityApplication }>(`/creator/verification/${resubmit ? 'resubmit' : 'submit'}`, { method: 'POST' }),
  getBankApplication: () => request<import('./verificationTypes').BankSetup>('/identity/bank'),
  submitBankApplication: (payload: import('./verificationTypes').BankForm & { version: number }) => request<{ bank: import('./verificationTypes').BankApplication }>('/identity/bank', { method: 'POST', body: JSON.stringify(payload) }),
  getPayoutWallet: () => request<{ wallet: PayoutWallet }>('/wallet'),
  setAutomaticPayout: (active: boolean) => request<{ automaticPayout: boolean }>('/identity/bank/automatic-payout', { method: 'PUT', body: JSON.stringify({ active }) }),
  withdrawPayout: (starsAmount: number, idempotencyKey: string) => request<{ withdrawal: PayoutReceipt }>('/wallet/withdraw', { method: 'POST', body: JSON.stringify({ starsAmount, idempotencyKey, method: 'standard' }) }),
  getTwoFactorStatus: () => request<{ enabled: boolean }>('/settings/security/2fa'),
  beginTwoFactorSetup: () => request<{ secret: string; uri: string }>('/settings/security/2fa/setup', { method: 'POST' }),
  confirmTwoFactorSetup: (code: string) => request<unknown>('/settings/security/2fa/confirm', { method: 'POST', body: JSON.stringify({ code }) }),
  disableTwoFactor: (currentPassword: string, code: string) => request<unknown>('/settings/security/2fa', { method: 'DELETE', body: JSON.stringify({ currentPassword, code }) }),
  changeAccountPassword: (currentPassword: string, newPassword: string) => request<unknown>('/profile/me/password', { method: 'PATCH', body: JSON.stringify({ currentPassword, newPassword }) }),
  deactivateAccount: () => request<unknown>('/auth/account/deactivate', { method: 'POST' }),
  getMonetizationSettings: () => request<MonetizationSettings>('/settings/monetization'),
  updateMonetizationSettings: (payload: { country: string; dateOfBirth: string; acceptTerms: boolean; termsVersion: string }) => request<MonetizationSettings>('/settings/monetization', { method: 'PUT', body: JSON.stringify(payload) }),
  getAiStatus: () => request<AiStatus>('/publications/ai-seen/status'),
  getSettingsMemberships: () => request<{ items: SettingsMembership[] }>('/memberships'),
  setMembershipRenewal: (id: string, renew: boolean, idempotencyKey: string) => request<{ membership: Partial<SettingsMembership>; receiptEmailSent?: boolean }>(`/premium-memberships/${encodeURIComponent(id)}/${renew ? 'resume' : 'cancel'}`, { method: 'POST', body: JSON.stringify({ idempotencyKey }) }),
  getWorldMembershipLibrary: (id: string) => request<{ recap: { stories: number; chapters: number; messages: number }; items: { id: string; kind: string; title: string; image?: string }[] }>(`/memberships/${encodeURIComponent(id)}/library`),
  getContentSettings: () => request<ContentSettings>('/onboarding'),
  updateContentInterests: (interestIds: string[]) => request<unknown>('/onboarding/interests', { method: 'PUT', body: JSON.stringify({ interestIds }) }),
  updateDiscoveryPreferences: (discoveryPreferences: Record<string, string>) => request<unknown>('/onboarding/instincts', { method: 'PUT', body: JSON.stringify({ discoveryPreferences }) }),
  uploadAvatar: async (file: PickedUpload) => { const result = await request<unknown>('/profile/me/avatar', { method: 'POST', body: uploadForm(file, {}, 'avatar') }); await syncSessionUser(); return result; },
  getNotificationWeekActivity: (page = 1, signal?: AbortSignal) => request<{ items?: import('../utils/notificationSettings').NotificationActivity[]; activity?: import('../utils/notificationSettings').NotificationActivity[]; pageInfo?: { hasMore?: boolean } }>(`/fan/activity?direction=received&filter=all&limit=50&page=${page}`, { signal }),
  getNotificationSettings: () => request<{ role?: string; notificationPreferences: Record<string, boolean> }>('/settings/notifications'),
  updateNotificationSettings: (notificationPreferences: Record<string, boolean>) => request<{ role?: string; notificationPreferences: Record<string, boolean> }>('/settings/notifications', { method: 'PATCH', body: JSON.stringify({ notificationPreferences }) }),
  getGiftSettings: () => request<{ gifts: import('../utils/monetizationPresentation').GiftPreference[] }>('/settings/gifts'),
  updateGiftSettings: (enabledGiftIds: string[]) => request<unknown>('/settings/gifts', { method: 'PUT', body: JSON.stringify({ enabledGiftIds }) }),
  getReceivedGifts: () => request<{ gifts: ProfileGift[]; total: number }>('/profiles/me/gifts?limit=100'),
  updateGift: (id: string, payload: { hiddenFromProfile?: boolean; featuredOnProfile?: boolean }) => request<unknown>(`/profiles/me/gifts/${encodeURIComponent(id)}/profile-state`, { method: 'PATCH', body: JSON.stringify(payload) }),
  thankGift: (id: string) => request<unknown>(`/profiles/me/gifts/${encodeURIComponent(id)}/thank`, { method: 'POST' }),
  getProfileExperiences: (username: string) => request<{ items: ExperiencePublication[] }>(`/profiles/${encodeURIComponent(username)}/experiences`),
  listOwnPublications: (kind: string, status = '', page = 1) => request<{ items: ExperiencePublication[]; pagination: PageInfo }>(`/publications/mine?kind=${encodeURIComponent(kind)}${status ? `&status=${encodeURIComponent(status)}` : ''}&page=${page}&limit=30`),
  getSavedPosts: (page = 1) => request<{ items: { id: string; type: string; item: Seen | WallPost }[]; pagination: PageInfo }>(`/saved/posts?page=${page}&limit=30`),
  getUnlockedExperiences: (page = 1) => request<{ items: ExperiencePublication[]; pagination: PageInfo }>(`/saved/experiences?page=${page}&limit=30`),
  saveDream: (payload: Partial<Dream>) => request<{ dream: Dream }>('/dreams/mine', { method: 'PUT', body: JSON.stringify(payload) }),
  completeDream: (id: string, version?: number) => request<{ dream: Dream }>(`/dreams/mine/${encodeURIComponent(id)}/complete`, { method: 'POST', body: JSON.stringify({ version }) }),
  removeDream: (id: string, version?: number) => request<{ dream: Dream }>(`/dreams/mine/${encodeURIComponent(id)}`, { method: 'DELETE', body: JSON.stringify({ version }) }),
  uploadDreamPhoto: (id: string, file: PickedUpload) => request<{ photo: { url: string } }>(`/dreams/mine/${encodeURIComponent(id)}/photo`, { method: 'POST', body: uploadForm(file, {}, 'photo') }),
  removeDreamPhoto: (id: string) => request<{ photo: null }>(`/dreams/mine/${encodeURIComponent(id)}/photo`, { method: 'DELETE' }),
  getWorldManagement: (id: string) => request<{ publication: ExperiencePublication; management: WorldManagement }>(`/publications/mine/${encodeURIComponent(id)}/world-management`),
  createWorldDraft: (payload: { title: string; description: string; summary: string; category: string; planet: { emoji: string; faceEmoji: string }; pricing: { mode: 'MONTHLY'; presetId: string; starsAmount: number }; commentsEnabled: boolean; firstMonthOfferEnabled: boolean; ownerWelcomeNote: string }) => request<{ publication: ExperiencePublication }>('/publications/drafts', { method: 'POST', body: JSON.stringify({ ...payload, kind: 'PREMIUM_WORLD' }) }),
  updateWorldDraft: (id: string, statusVersion: number, payload: { title: string; description: string; summary: string; category: string; planet: { emoji: string; faceEmoji: string }; pricing: { mode: 'MONTHLY'; presetId: string; starsAmount: number }; commentsEnabled: boolean; firstMonthOfferEnabled: boolean; ownerWelcomeNote: string }) => request<{ publication: ExperiencePublication }>(`/publications/mine/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({ ...payload, statusVersion }) }),
  updateWorldManagement: (id: string, payload: Record<string, unknown>) => request<{ publication: ExperiencePublication; management: WorldManagement }>(`/publications/mine/${encodeURIComponent(id)}/world-management`, { method: 'PATCH', body: JSON.stringify(payload) }),
  getWorldPricing: (id: string) => request<{ pricing: WorldPricing }>(`/publications/mine/${encodeURIComponent(id)}/world-pricing`),
  listWorldWalkers: (id: string, page = 1) => request<{ items: { id: string; createdAt?: string; user: User }[]; pagination: PageInfo }>(`/publications/${encodeURIComponent(id)}/walkers?page=${page}&limit=20`),
  updateWorldPrice: (id: string, monthlyStars: number) => request<{ publication: ExperiencePublication; management: WorldManagement; pricing?: WorldPricing }>(`/publications/mine/${encodeURIComponent(id)}/world-pricing`, { method: 'PATCH', body: JSON.stringify({ monthlyStars }) }),
  includeWorldSeen: (id: string, seenId: string) => request<{ publication: ExperiencePublication; management: WorldManagement }>(`/publications/mine/${encodeURIComponent(id)}/world-management/experiences/${encodeURIComponent(seenId)}`, { method: 'POST' }),
  removeWorldSeen: (id: string, seenId: string) => request<{ publication: ExperiencePublication; management: WorldManagement }>(`/publications/mine/${encodeURIComponent(id)}/world-management/experiences/${encodeURIComponent(seenId)}`, { method: 'DELETE' }),
  uploadWorldCover: (id: string, file: PickedUpload, statusVersion: number, crop?: import('../utils/worldCoverCrop').CoverCrop, trim?: import('../utils/videoCoverTrim').CoverTrim) => request<{ publication: ExperiencePublication; management?: WorldManagement }>(`/publications/mine/${encodeURIComponent(id)}/world-management/cover`, { method: 'POST', body: uploadForm(file, { statusVersion, ...(crop ? { coverCrop: JSON.stringify(crop) } : {}), ...(trim ? { coverTrim: JSON.stringify(trim) } : {}) }) }),
  removeWorldCover: (id: string) => request<{ publication: ExperiencePublication; management: WorldManagement }>(`/publications/mine/${encodeURIComponent(id)}/world-management/cover`, { method: 'DELETE' }),
  uploadWorldWelcomeVoice: (id: string, file: PickedUpload) => request<{ publication: ExperiencePublication; management: WorldManagement }>(`/publications/mine/${encodeURIComponent(id)}/world-management/welcome-voice`, { method: 'POST', body: uploadForm(file, {}, 'file') }),
  removeWorldWelcomeVoice: (id: string) => request<{ publication: ExperiencePublication; management: WorldManagement }>(`/publications/mine/${encodeURIComponent(id)}/world-management/welcome-voice`, { method: 'DELETE' }),
  uploadWorldStory: (id: string, file: PickedUpload, caption = '', editorMetadata: object = {}) => request<{ publication: ExperiencePublication; management: WorldManagement }>(`/publications/mine/${encodeURIComponent(id)}/world-management/stories`, { method: 'POST', body: uploadForm(file, { caption, label: caption || 'World story', editorMetadata: JSON.stringify(editorMetadata) }, 'file') }),
  removeWorldStory: (id: string, chapterId: string, blockId: string) => request<{ publication: ExperiencePublication; management: WorldManagement }>(`/publications/mine/${encodeURIComponent(id)}/world-management/stories/${encodeURIComponent(chapterId)}/${encodeURIComponent(blockId)}`, { method: 'DELETE' }),
  openWorldWave: (id: string) => request<{ publication: ExperiencePublication; management: WorldManagement }>(`/publications/mine/${encodeURIComponent(id)}/world-management/waves`, { method: 'POST' }),
  listWorldModeratorCandidates: (id: string) => request<{ items?: User[]; candidates?: User[] } | User[]>(`/publications/mine/${encodeURIComponent(id)}/world-management/moderator-candidates`),
  addWorldModerator: (id: string, userId: string) => request<{ publication: ExperiencePublication; management: WorldManagement }>(`/publications/mine/${encodeURIComponent(id)}/world-management/moderators`, { method: 'POST', body: JSON.stringify({ userId }) }),
  removeWorldModerator: (id: string, userId: string) => request<{ publication: ExperiencePublication; management: WorldManagement }>(`/publications/mine/${encodeURIComponent(id)}/world-management/moderators/${encodeURIComponent(userId)}`, { method: 'DELETE' }),
  createWorldCircle: (id: string, name: string, description: string) => request<{ group: MessageGroup }>('/messages/groups', { method: 'POST', body: JSON.stringify({ premiumWorldId: id, name, description, memberIds: [] }) }),
  submitWorld: (id: string, statusVersion: number, resubmit = false) => request<{ publication: ExperiencePublication }>(`/publications/mine/${encodeURIComponent(id)}/${resubmit ? 'resubmit' : 'submit'}`, { method: 'POST', body: JSON.stringify({ statusVersion }) }),
  updateDirectAccess: (payload: { enabled: boolean; priceStars: number; callEnabled: boolean; callPriceStars: number; callDurationMinutes: number; callAutoDeclineAway: boolean }) => request<unknown>('/messages/direct-access/settings', { method: 'PUT', body: JSON.stringify(payload) }),
  getWorldPreview: (id: string) => request<{ publication: import('./worldTypes').WorldPublication }>(`/publications/${encodeURIComponent(id)}`),
  getWorldMemberships: () => request<{ items: import('./worldTypes').WorldMembershipEntry[] }>('/memberships'),
  replyWorldStory: (id: string, blockId: string, body: string, clientMessageId: string) => request<unknown>(`/publications/${encodeURIComponent(id)}/world-stories/${encodeURIComponent(blockId)}/replies`, { method: 'POST', body: JSON.stringify({ body, clientMessageId }) }),
  seeWorldStory: (id: string, blockId: string) => request<unknown>(`/publications/${encodeURIComponent(id)}/world-stories/${encodeURIComponent(blockId)}/see-you`, { method: 'POST', body: JSON.stringify({}) }),
  getMemberWorld: (id: string) => request<import('./worldTypes').MemberWorldResult>(`/publications/${encodeURIComponent(id)}/member-world`),
  joinWorld: (id: string, idempotencyKey: string) => request<{ membership?: import('./worldTypes').WorldMembership; queued?: boolean; waitingList?: { position?: number } }>(`/premium-worlds/${encodeURIComponent(id)}/join`, { method: 'POST', body: JSON.stringify({ idempotencyKey }) }),
  getWorldWaitlist: (id: string) => request<{ waitingList?: { position?: number } | null }>(`/premium-worlds/${encodeURIComponent(id)}/waiting-list`),
  cancelWorldWaitlist: (id: string, idempotencyKey: string) => request(`/premium-worlds/${encodeURIComponent(id)}/waiting-list/cancel`, { method: 'POST', body: JSON.stringify({ idempotencyKey }) }),
  setWorldRenewal: (id: string, resume: boolean, idempotencyKey: string) => request<{ membership: import('./worldTypes').WorldMembership }>(`/premium-memberships/${encodeURIComponent(id)}/${resume ? 'resume' : 'cancel'}`, { method: 'POST', body: JSON.stringify({ idempotencyKey }) }),
  topUpWorldWallet: (exactStars: number, idempotencyKey: string) => request<{ wallet: { balance: number } }>('/wallet/top-up', { method: 'POST', body: JSON.stringify({ exactStars, idempotencyKey }) }),
  getWallet: () => request<{ wallet: import('./walletTypes').Wallet & { starsPerUsd?: number } }>('/wallet'),
  getWalletLedger: () => request<{ items: import('./walletTypes').WalletEntry[] }>('/wallet/ledger?page=1&limit=100'),
  updateWalletLimit: (monthlySpendingLimitUsd: number) => request<{ monthlySpendingLimitUsd: number }>('/wallet/spending-limit', { method: 'PATCH', body: JSON.stringify({ monthlySpendingLimitUsd }) }),
  topUpWallet: (packUsd: number, idempotencyKey: string) => request<unknown>('/wallet/top-up', { method: 'POST', body: JSON.stringify({ packUsd, idempotencyKey }) }),
  convertWalletIncome: (starsAmount: number, idempotencyKey: string) => request<unknown>('/wallet/convert-income', { method: 'POST', body: JSON.stringify({ starsAmount, idempotencyKey }) }),
  getOwnerEntitlements: () => request<{ items: import('./ownerThingsTypes').OwnerEntitlement[] }>('/entitlements/worlds'),
  getOwnerInvitations: () => request<import('./ownerThingsTypes').OwnerInvitations>('/settings/invitations'),
  getOwnerArchiveCount: async () => {
    const [publications, notes] = await Promise.all([
      request<{ pagination?: { total?: number }; items?: unknown[] }>('/publications/mine?status=ARCHIVED&limit=1'),
      request<{ pagination?: { total?: number }; items?: unknown[] }>('/posts/mine?status=archived&limit=1'),
    ]);
    return Number(publications.pagination?.total ?? publications.items?.length ?? 0) + Number(notes.pagination?.total ?? notes.items?.length ?? 0);
  },
  getOwnerGiftThanks: async () => {
    const items: import('./ownerThingsTypes').GiftThanks[] = [];
    let page = 1;
    let result: { items: import('./ownerThingsTypes').GiftThanks[]; pageInfo?: { hasMore?: boolean } };
    do {
      result = await request(`/fan/gift-thanks?limit=100&page=${page++}`);
      items.push(...(result.items || []));
    } while (result.pageInfo?.hasMore);
    return items;
  },
  requestPaidCall: (creatorId: string, type: 'AUDIO' | 'VIDEO', idempotencyKey: string, topic: string, priority: boolean, accessToken?: string) => request<{ call?: Partial<PaidCall> & { id: string } }>(`/calls/requests/${encodeURIComponent(creatorId)}`, { method: 'POST', body: JSON.stringify({ type, idempotencyKey, topic: topic.trim(), priority }) }, accessToken || ''),
  getPaidCallOffer: (creatorId: string, accessToken?: string) => request<{ enabled?: boolean; priceStars?: number; priorityPriceStars?: number; durationMinutes?: number; walletBalance?: number }>(`/calls/offers/${encodeURIComponent(creatorId)}`, {}, accessToken || ''),
  getCallConfiguration: () => request<{ iceServers?: RTCIceServer[] }>('/calls/configuration'),
  getCallHistory: () => request<{ calls?: PaidCall[] }>('/calls/history'),
  schedulePaidCall: (callId: string, scheduledFor: string) => request<{ call: PaidCall }>(`/calls/requests/${encodeURIComponent(callId)}/schedule`, { method: 'PATCH', body: JSON.stringify({ scheduledFor }) }),
  requestCallReschedule: (callId: string) => request<{ call: PaidCall }>(`/calls/requests/${encodeURIComponent(callId)}/reschedule`, { method: 'POST' }),
  forgotPassword: (email: string) => request<unknown>('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email: email.trim() }) }, '', false),
  login: async (email: string, password: string, twoFactorCode = ''): Promise<Session> => {
    const result = await request<{ user: Session['user']; accessToken?: string; refreshToken?: string }>('/auth/login', { method: 'POST', body: JSON.stringify({ identifier: email.trim(), password, ...(twoFactorCode ? { twoFactorCode } : {}) }) }, '', false);
    return { user: result.user, accessToken: result.accessToken || '', ...(result.refreshToken ? { refreshToken: result.refreshToken } : {}) };
  },
  me: (accessToken?: string) => request<{ user: Session['user'] }>('/auth/me', {}, accessToken || ''),
  listSeens: (accessToken?: string, tab: 'seen' | 'friends' = 'seen', page = 1, refreshToken = '') => request<{ items: Seen[]; recommendation?: { batchId?: string }; pagination?: PageInfo }>(`/publications/seen?page=${page}&limit=20&tab=${tab}&fast=1&recommend=1&refreshToken=${encodeURIComponent(refreshToken)}`, {}, accessToken || ''),
  hideSeen: (id: string, accessToken?: string) => request<unknown>(`/publications/${encodeURIComponent(id)}/hide`, { method: 'POST', body: JSON.stringify({ reason: 'NOT_INTERESTED' }) }, accessToken || ''),
  muteSeenCreator: (id: string, accessToken?: string) => request<{ muted: boolean; creatorId: string }>(`/publications/${encodeURIComponent(id)}/mute-creator`, { method: 'POST', body: JSON.stringify({}) }, accessToken || ''),
  blockSeenCreator: (id: string, accessToken?: string) => request<unknown>(`/publications/${encodeURIComponent(id)}/block-creator`, { method: 'PUT' }, accessToken || ''),
  pinSeen: (id: string, pinned: boolean, statusVersion: number, accessToken?: string) => request<{ publication: ExperiencePublication }>(`/publications/mine/${encodeURIComponent(id)}/pin`, { method: 'PUT', body: JSON.stringify({ pinned, statusVersion }) }, accessToken || ''),
  archiveSeen: (id: string, statusVersion: number, accessToken?: string) => request<{ publication: ExperiencePublication }>(`/publications/mine/${encodeURIComponent(id)}/archive`, { method: 'POST', body: JSON.stringify({ statusVersion }) }, accessToken || ''),
  deleteSeen: (id: string, statusVersion: number, accessToken?: string) => request<{ id: string }>(`/publications/mine/${encodeURIComponent(id)}/seen`, { method: 'DELETE', body: JSON.stringify({ statusVersion }) }, accessToken || ''),
  shareSeenAsStory: (id: string, accessToken?: string) => request<unknown>(`/stories/share/seen/${encodeURIComponent(id)}`, { method: 'POST', body: JSON.stringify({ audience: 'everyone' }) }, accessToken || ''),
  getSeenInsights: (id: string, accessToken?: string) => request<{ insights: { totalViews?: number; todayViews?: number; weekChangePercent?: number | null; readToEndPercent?: number | null; reactions?: number; comments?: number; saves?: number; shares?: number; dailyViews?: { _id?: string; date?: string; value?: number; views?: number }[]; trafficSources?: { source: string; percent: number }[] } }>(`/publications/mine/${encodeURIComponent(id)}/insights`, {}, accessToken || ''),
  listSeenSeries: (accessToken?: string) => request<{ items: { id: string; name: string }[] }>('/publications/series', {}, accessToken || ''),
  createSeenSeries: (name: string, accessToken?: string) => request<{ series: { id: string; name: string } }>('/publications/series', { method: 'POST', body: JSON.stringify({ name }) }, accessToken || ''),
  addSeenToSeries: (seriesId: string, id: string, accessToken?: string) => request<{ publication: ExperiencePublication }>(`/publications/series/${encodeURIComponent(seriesId)}/seens/${encodeURIComponent(id)}`, { method: 'POST' }, accessToken || ''),
  removeSeenFromSeries: (seriesId: string, id: string, accessToken?: string) => request<{ publication: ExperiencePublication }>(`/publications/series/${encodeURIComponent(seriesId)}/seens/${encodeURIComponent(id)}`, { method: 'DELETE' }, accessToken || ''),
  getSeenActivity: (accessToken?: string, direction: import('./activityTypes').ActivityDirection = 'received', filter = 'all', page = 1, signal?: AbortSignal) => {
    const params = new URLSearchParams({ direction, filter, page: String(page), limit: '30' });
    if (direction === 'received' && filter === 'all') { const now = new Date(); params.set('todayStart', new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString()); }
    return request<import('./activityTypes').ActivityResult>(`/fan/activity?${params}`, { signal }, accessToken || '');
  },
  acknowledgeActivity: (id: string) => request(`/fan/activity/${encodeURIComponent(id)}/acknowledge`, { method: 'POST' }),
  acknowledgeAllActivity: () => request('/fan/activity/acknowledge-all', { method: 'POST' }),
  getActivityStory: (id: string) => request<{ story: import('../types').DiscoverStory }>(`/stories/${encodeURIComponent(id)}`),
  getActivityLedger: (page = 1, signal?: AbortSignal) => request<{ items: import('./activityTypes').ActivityLedgerEntry[]; pagination?: { pages?: number; total?: number } }>(`/wallet/ledger?page=${page}&limit=30`, { signal }),
  getProfileActivityCount: () => request<{ unreadCount: number }>('/fan/activity?direction=received&filter=all&limit=1&page=1'),
  getSeen: (id: string, accessToken?: string) => request<{ publication: Seen }>(`/publications/${encodeURIComponent(id)}`, {}, accessToken || ''),
  trackRecommendationEvents: (events: { eventType: string; entityType: string; entityId: string; source: string; metadata: Record<string, unknown> }[], accessToken: string) => request('/analytics/events/batch', { method: 'POST', body: JSON.stringify({ events: events.map(event => ({ ...event, sessionId: contentViewSessionId })) }) }, accessToken).catch(() => undefined),
  trackContentView: (id: string, accessToken?: string) => request<{ recorded?: boolean }>('/analytics/events', { method: 'POST', body: JSON.stringify({ entityId: id, entityType: 'seen', eventType: 'CONTENT_VIEW', source: 'seen', sessionId: contentViewSessionId }) }, accessToken || '').catch(() => ({ recorded: false })),
  getSeenPoll: (id: string, chapterId: string, blockId: string, accessToken?: string) => request<SeenPollResult>(`/publications/${encodeURIComponent(id)}/chapters/${encodeURIComponent(chapterId)}/polls/${encodeURIComponent(blockId)}`, {}, accessToken || ''),
  voteSeenPoll: (id: string, chapterId: string, blockId: string, optionIndex: number, accessToken?: string) => request<SeenPollResult>(`/publications/${encodeURIComponent(id)}/chapters/${encodeURIComponent(chapterId)}/polls/${encodeURIComponent(blockId)}`, { method: 'PUT', body: JSON.stringify({ optionIndex }) }, accessToken || ''),
  reportSeen: (id: string, reason: string, accessToken?: string) => request<unknown>(`/publications/${encodeURIComponent(id)}/report`, { method: 'POST', body: JSON.stringify({ reason }) }, accessToken || ''),
  getSeenEngagement: (id: string, accessToken?: string) => request<{ engagement: Engagement }>(`/publications/${id}/engagement`, {}, accessToken || ''),
  reactToSeen: (id: string, reaction: string, accessToken?: string) => request<{ engagement: Engagement }>(`/publications/${id}/reaction`, { method: 'PUT', body: JSON.stringify({ reaction }) }, accessToken || ''),
  removeSeenReaction: (id: string, accessToken?: string) => request<{ engagement: Engagement }>(`/publications/${id}/reaction`, { method: 'DELETE', body: JSON.stringify({}) }, accessToken || ''),
  commentOnSeen: (id: string, text: string, accessToken?: string, parentCommentId?: string) => request<{ engagement: Engagement }>(`/publications/${id}/comments`, { method: 'POST', body: JSON.stringify({ text, parentCommentId: parentCommentId || undefined }) }, accessToken || ''),
  reactToSeenComment: (id: string, commentId: string, reacted: boolean | string, accessToken?: string) => request<{ engagement: Engagement }>(`/publications/${encodeURIComponent(id)}/comments/${encodeURIComponent(commentId)}/reaction`, { method: reacted === true ? 'DELETE' : 'PUT', body: JSON.stringify(reacted === true ? {} : { reaction: typeof reacted === 'string' ? reacted : 'LOVE' }) }, accessToken || ''),
  voiceCommentOnSeen: (id: string, uri: string, text: string, waveform: number[], accessToken?: string, parentCommentId?: string) => {
    const body = new FormData();
    body.append('voice', { uri, name: 'voice-comment.m4a', type: 'audio/mp4' } as unknown as Blob);
    if (text.trim()) body.append('text', text.trim());
    if (parentCommentId) body.append('parentCommentId', parentCommentId);
    body.append('waveform', JSON.stringify(waveform));
    return request<{ engagement: Engagement }>(`/publications/${encodeURIComponent(id)}/comments`, { method: 'POST', body }, accessToken || '');
  },
  getPublishedSeen: (id: string, accessToken?: string) => request<{ publication: Seen }>(`/publications/${encodeURIComponent(id)}`, {}, accessToken || ''),
  removeSeenCommentReaction: (id: string, commentId: string, accessToken?: string) => request<{ engagement: Engagement }>(`/publications/${id}/comments/${commentId}/reaction`, { method: 'DELETE', body: JSON.stringify({}) }, accessToken || ''),
  toggleSeenShare: (id: string, shared: boolean, accessToken?: string) => request<{ engagement: Engagement }>(`/publications/${id}/share`, { method: shared ? 'DELETE' : 'PUT', body: JSON.stringify({}) }, accessToken || ''),
  toggleSeenSave: (id: string, accessToken?: string) => request<{ engagement: Engagement }>(`/publications/${id}/save`, { method: 'PUT', body: JSON.stringify({}) }, accessToken || ''),
  discover: async (filter: string, accessToken?: string, options: { topic?: string; cursor?: string; sessionId?: string; refreshToken?: string } = {}) => {
    const params = new URLSearchParams({ filter, view: 'slides', limit: '20' });
    Object.entries(options).forEach(([key, value]) => { if (value) params.set(key, value); });
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    try { return await request<DiscoverData>(`/discover?${params}`, { signal: controller.signal }, accessToken || ''); }
    finally { clearTimeout(timeout); }
  },
  discoverStories: (creatorId: string) => request<{ items?: import('../types').DiscoverStory[]; stories?: import('../types').DiscoverStory[] }>(`/stories/creators/${encodeURIComponent(creatorId)}`),
  hideDiscoverPerson: (creatorId: string) => request<unknown>(`/discover/hidden-creators/${encodeURIComponent(creatorId)}`, { method: 'POST' }),
  reactDiscoverStory: (id: string, reaction: string) => request<{ reaction: string | null }>(`/stories/${encodeURIComponent(id)}/reactions`, { method: 'POST', body: JSON.stringify({ reaction }) }),
  replyDiscoverStory: (id: string, body: string) => request<unknown>(`/stories/${encodeURIComponent(id)}/replies`, { method: 'POST', body: JSON.stringify({ body }) }),
  muteDiscoverStories: (id: string) => request<unknown>(`/stories/${encodeURIComponent(id)}/hide-creator`, { method: 'POST', body: JSON.stringify({ reason: 'HIDDEN_FROM_STORY' }) }),
  reportDiscoverStory: (id: string, reason = 'OTHER') => request<unknown>(`/stories/${encodeURIComponent(id)}/reports`, { method: 'POST', body: JSON.stringify({ reason }) }),
  sendSharedStory: (id: string, recipientIds: string[], text: string) => request<SharedContentResult>('/messages/share', { method: 'POST', body: JSON.stringify({ recipientIds, text: text.trim(), sharedContent: { contentType: 'story', contentId: id } }) }),
  getStoryGifts: (recipientId: string) => request<{ gifts: import('./giftTypes').Gift[]; mostGifted?: import('./giftTypes').Gift[] }>(`/messages/gifts?recipientId=${encodeURIComponent(recipientId)}`),
  getGiftWallet: () => request<{ wallet: { balance: number } }>('/wallet'),
  getPublicProfileGifts: (username: string) => request<{ gifts: ProfileGift[]; total?: number }>(`/profiles/${encodeURIComponent(username)}/gifts?limit=20`),
  sendStoryGift: (recipientId: string, giftId: string, idempotencyKey: string, message: string, visibility: 'EVERYONE' | 'RECIPIENT_ONLY', sourceType: 'STORY' | 'DIRECT' = 'STORY') => request<unknown>(`/messages/conversations/${encodeURIComponent(recipientId)}/gifts`, { method: 'POST', body: JSON.stringify({ giftId, idempotencyKey, disappearAfterSeconds: null, sourceType, message, visibility }) }),
  toggleFollow: (username: string, accessToken?: string) => request<{ relationship: { active?: boolean } }>(`/profiles/${encodeURIComponent(username)}/follow`, { method: 'PUT', body: JSON.stringify({}) }, accessToken || ''),
  reportDiscoverCreator: (userId: string, accessToken?: string) => request<{ reportId: string; status: string }>(`/discover/creators/${encodeURIComponent(userId)}/report`, { method: 'POST', body: JSON.stringify({ reason: 'OTHER' }) }, accessToken || ''),
  hideCreatorStories: (userId: string, accessToken?: string) => request<{ creatorId?: string; hidden?: boolean }>(`/stories/creators/${encodeURIComponent(userId)}/hide`, { method: 'POST', body: JSON.stringify({ reason: 'HIDDEN_FROM_RECOMMENDATION_STORY' }) }, accessToken || ''),
  listShareRecipients: (query: string, accessToken?: string) => request<{ people: ShareRecipient[] }>(`/messages/share/recipients?q=${encodeURIComponent(query.trim())}&limit=${query.trim() ? 30 : 16}`, {}, accessToken || ''),
  sendSharedProfile: (id: string, recipientIds: string[], text: string, accessToken?: string) => request<SharedContentResult>('/messages/share', { method: 'POST', body: JSON.stringify({ recipientIds, text: text.trim(), sharedContent: { contentType: 'profile', contentId: id } }) }, accessToken || ''),
  sendSharedSeen: (id: string, recipientIds: string[], text: string, accessToken?: string) => request<SharedContentResult>('/messages/share', { method: 'POST', body: JSON.stringify({ recipientIds, text: text.trim(), sharedContent: { contentType: 'seen', contentId: id } }) }, accessToken || ''),
  sendSharedWorld: (id: string, recipientIds: string[], text: string, accessToken?: string) => request<SharedContentResult>('/messages/share', { method: 'POST', body: JSON.stringify({ recipientIds, text: text.trim(), sharedContent: { contentType: 'world', contentId: id } }) }, accessToken || ''),

  listSeenCategories: (accessToken?: string) => request<{ categories: { id: string; name: string }[] }>('/publications/seen/categories', {}, accessToken || ''),
  createSeenDraft: (payload: { title: string; summary: string; category: string; pricing: { mode: 'FREE' | 'ONE_TIME'; starsAmount: number | null; presetId: string | null }; visibility?: 'PUBLIC' | 'FRIENDS' | 'LINK_ONLY' | 'WORLD_MEMBERS'; allowDownload?: boolean; captionsEnabled?: boolean; tags?: string[]; experienceLocation?: string; taggedPeople?: string[]; seriesId?: string | null; ownerWelcomeNote?: string }, accessToken?: string) => request<{ publication: { id: string; statusVersion: number } }>('/publications/drafts', { method: 'POST', body: JSON.stringify({ kind: 'SEEN', ...payload, description: payload.summary, visibility: payload.visibility || 'PUBLIC' }) }, accessToken || ''),
  getAiSeenStatus: (accessToken?: string) => request<{ remaining: number; resetAt: string; maxTriesPerSeen: number }>('/publications/ai-seen/status', {}, accessToken || ''),
  startAiSeen: (accessToken?: string) => request<{ sessionId: string; remaining: number; resetAt: string }>('/publications/ai-seen/start', { method: 'POST' }, accessToken || ''),
  generateAiSeenChapter: (sessionId: string, answer: string, sayAgain = false, accessToken?: string) => request<{ heading: string; caption: string; text: string; attemptsRemaining: number; lastTry: boolean }>(`/publications/ai-seen/${encodeURIComponent(sessionId)}/generate`, { method: 'POST', body: JSON.stringify({ answer, sayAgain }) }, accessToken || ''),
  linkAiSeenPublication: (sessionId: string, publicationId: string, accessToken?: string) => request(`/publications/ai-seen/${encodeURIComponent(sessionId)}/link`, { method: 'POST', body: JSON.stringify({ publicationId }) }, accessToken || ''),
  updateSeenDraft: (id: string, statusVersion: number, payload: { title: string; summary: string; category: string; pricing: { mode: 'FREE' | 'ONE_TIME'; starsAmount: number | null; presetId: string | null }; visibility: 'PUBLIC' | 'FRIENDS' | 'LINK_ONLY' | 'WORLD_MEMBERS'; allowDownload: boolean; captionsEnabled?: boolean; tags?: string[]; experienceLocation: string; taggedPeople: string[]; seriesId: string | null; ownerWelcomeNote?: string }, accessToken?: string) => request<{ publication: Seen }>(`/publications/mine/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({ ...payload, description: payload.summary, statusVersion }) }, accessToken || ''),
  listMySeries: (accessToken?: string) => request<{ items: { id: string; name: string }[] }>('/publications/series', {}, accessToken || ''),
  createSeries: (name: string, accessToken?: string) => request<{ series: { id: string; name: string } }>('/publications/series', { method: 'POST', body: JSON.stringify({ name }) }, accessToken || ''),
  uploadSeenCover: (id: string, file: PickedUpload, statusVersion: number, accessToken?: string) => request<{ publication: { statusVersion: number } }>(`/publications/mine/${id}/media-upload`, { method: 'POST', body: uploadForm(file, { purpose: 'COVER', statusVersion }) }, accessToken || ''),
  uploadSeenIntro: (id: string, file: PickedUpload, statusVersion: number, accessToken?: string) => request<{ publication: { statusVersion: number } }>(`/publications/mine/${id}/media-upload`, { method: 'POST', body: uploadForm(file, { purpose: 'INTRO', mediaType: 'VOICE', statusVersion }) }, accessToken || ''),
  addSeenChapter: (id: string, title: string, blocks: ChapterBlock[], statusVersion: number, isPreview: boolean, worldBonus: boolean, accessToken?: string, schedule?: Pick<SeenChapter, 'releaseMode' | 'releaseAt'>) => request<{ chapter: SeenChapter }>(`/publications/mine/${id}/chapters`, { method: 'POST', body: JSON.stringify({ title, blocks, isPreview, worldBonus, releaseMode: schedule?.releaseMode || 'IMMEDIATE', releaseAt: schedule?.releaseAt || null, statusVersion }) }, accessToken || ''),
  updateSeenChapter: (id: string, chapterId: string, title: string, blocks: ChapterBlock[], statusVersion: number, isPreview: boolean, worldBonus: boolean, accessToken?: string, schedule?: Pick<SeenChapter, 'releaseMode' | 'releaseAt'>) => request<{ chapter: SeenChapter }>(`/publications/mine/${id}/chapters/${encodeURIComponent(chapterId)}`, { method: 'PUT', body: JSON.stringify({ title, blocks, isPreview, worldBonus, releaseMode: schedule?.releaseMode || 'IMMEDIATE', releaseAt: schedule?.releaseAt || null, statusVersion }) }, accessToken || ''),
  reorderSeenChapters: (id: string, chapterIds: string[], statusVersion: number, accessToken?: string) => request<{ publication: Seen }>(`/publications/mine/${id}/reorder-chapters`, { method: 'POST', body: JSON.stringify({ chapterIds, statusVersion }) }, accessToken || ''),
  uploadSeenBlock: (id: string, chapterId: string, blockId: string, mediaType: 'IMAGE' | 'VIDEO' | 'AUDIO' | 'VOICE', file: PickedUpload, accessToken?: string) => request<PublicationMedia>(`/publications/mine/${id}/media-upload`, { method: 'POST', body: uploadForm(file, { purpose: 'BLOCK', mediaType, chapterId, blockId }) }, accessToken || ''),
  transcribeVoice: (file: PickedUpload, accessToken?: string) => request<{ transcript?: string; confidence?: number; detectedLanguage?: string; language?: string; provider?: string }>('/voice/transcribe', { method: 'POST', body: uploadForm(file, {}, 'audio') }, accessToken || ''),
  searchPlaces: (query: string, accessToken?: string) => request<{ suggestions: { id?: string; title?: string; subtitle?: string; type?: string; metadata?: { city?: string; country?: string } }[] }>(`/search/suggestions?q=${encodeURIComponent(query.trim())}`, {}, accessToken || ''),
  submitSeen: (id: string, statusVersion: number, accessToken?: string) => request<{ publication: Seen }>(`/publications/mine/${id}/submit`, { method: 'POST', body: JSON.stringify({ statusVersion }) }, accessToken || ''),
  startSeenRevision: (id: string, statusVersion: number, accessToken?: string) => request<{ publication: Seen }>(`/publications/mine/${encodeURIComponent(id)}/start-revision`, { method: 'POST', body: JSON.stringify({ statusVersion }) }, accessToken || ''),
  resubmitSeen: (id: string, statusVersion: number, accessToken?: string) => request<{ publication: Seen }>(`/publications/mine/${encodeURIComponent(id)}/resubmit`, { method: 'POST', body: JSON.stringify({ statusVersion }) }, accessToken || ''),
  deleteSeenChapter: (id: string, chapterId: string, statusVersion: number, accessToken?: string) => request(`/publications/mine/${encodeURIComponent(id)}/chapters/${encodeURIComponent(chapterId)}`, { method: 'DELETE', body: JSON.stringify({ statusVersion }) }, accessToken || ''),
  removeSeenMedia: (id: string, purpose: 'cover' | 'intro', statusVersion: number, accessToken?: string) => request(`/publications/mine/${encodeURIComponent(id)}/media/${purpose}`, { method: 'DELETE', body: JSON.stringify({ statusVersion }) }, accessToken || ''),
  getInvitationLanding: (code: string) => request<import('./nativeFeatureTypes').InvitationLanding>(`/creator/referrals/${encodeURIComponent(code)}/landing`),
  joinInvitation: (code: string) => request<{ username: string; number: number }>(`/creator/referrals/${encodeURIComponent(code)}/join`, { method: 'POST', body: '{}' }),
  getSavedOverview: () => request<import('./nativeFeatureTypes').SavedOverview>('/saved/overview'),
  getSavedCategory: (category: import('./nativeFeatureTypes').SavedCategory, page = 1) => request<import('./nativeFeatureTypes').SavedPage>(`/saved/${category}?page=${page}&limit=30`),
  saveSavedItem: (category: 'places' | 'journeys' | 'books', id: string) => request(`/saved/${category}/${encodeURIComponent(id)}`, { method: 'POST', body: '{}' }),
  removeSavedItem: (category: 'places' | 'journeys' | 'books' | 'comments', id: string) => request(`/saved/${category}/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getSavedEntity: (type: 'place' | 'book' | 'journey', id: string) => request<{ entity: import('./nativeFeatureTypes').SavedEntry }>(`/content-entities/${type}/${encodeURIComponent(id)}`),
  createStory: (file: PickedUpload, caption: string, editorMetadata: object, accessToken?: string, options: { publishKey?: string; nativeFileUpload?: boolean; sourceStoryId?: string; audience?: 'everyone' | 'followers' | 'close_circle' | 'only_me' | 'world' } = {}) => request<{ story: unknown }>('/stories', { method: 'POST', body: uploadForm(file, { caption, ...(options.sourceStoryId ? { sourceStoryId: options.sourceStoryId } : {}), ...(options.publishKey ? { publishKey: options.publishKey } : {}), mediaType: file.type?.startsWith('video/') ? 'video' : 'image', duration: file.type?.startsWith('video/') ? 15 : 5, audience: options.audience || 'everyone', allowReactions: true, allowReplies: true, allowSharing: true, editorMetadata: JSON.stringify(editorMetadata) }, 'image') }, accessToken || '', true, undefined, options.nativeFileUpload || false),
  createNote: (text: string, context: string, location: string, file: PickedUpload | null, accessToken?: string) => request<{ post: unknown }>('/wall', { method: 'POST', body: file ? uploadForm(file, { text, context, location, entityRefs: '[]' }, 'image') : formFrom({ text, context, location, entityRefs: '[]' }) }, accessToken || ''),

  listWall: (limit = 30, accessToken?: string) => request<{ items: WallPost[] }>(`/wall?limit=${limit}`, {}, accessToken || ''),
  searchWallLocations: (params: { q?: string; latitude?: string; longitude?: string; language?: string }) => request<{ items: import('../utils/wallLocations').WallPlace[] }>(`/search/locations?${new URLSearchParams(params)}`),
  getWallNeedCounts: (location: string, accessToken?: string) => request<import('../utils/wall').WallNeedActivity>(`/posts/need-counts?${new URLSearchParams({ scope: location ? 'custom' : 'worldwide', location })}`, {}, accessToken || ''),
  listWallFeed: (query: string, accessToken?: string) => request<{ items: WallPost[]; recommendation?: { batchId?: string }; pagination: PageInfo }>(`/posts?${query}`, {}, accessToken || ''),
  publishWallNote: (body: FormData, key: string, accessToken?: string) => request<{ post: WallPost }>('/posts', { method: 'POST', body, headers: { 'Idempotency-Key': key } }, accessToken || ''),
  getWallView: () => request<{ view: 'feed' | 'grid' }>('/users/me/wall-view'),
  setWallView: (view: 'feed' | 'grid') => request<{ view: 'feed' | 'grid' }>('/users/me/wall-view', { method: 'PATCH', body: JSON.stringify({ view }) }),
  wallPostAction: (id: string, action: 'hide' | 'report' | 'block-author' | 'archive' | 'delete' | 'bump' | 'resolution', payload = {}) => request<{ post?: WallPost }>(`/posts/${encodeURIComponent(id)}${action === 'delete' ? '' : `/${action}`}`, { method: action === 'delete' ? 'DELETE' : ['block-author', 'resolution'].includes(action) ? 'PUT' : 'POST', body: JSON.stringify(payload) }),
  markWallViewed: (id: string) => request<{ viewCount: number }>(`/posts/${encodeURIComponent(id)}/views`, { method: 'POST', body: JSON.stringify({ sessionId: contentViewSessionId }) }),
  createWallPost: (payload: { text: string; context: string; location?: string }, accessToken?: string) => request<{ post: WallPost }>('/wall', { method: 'POST', body: formFrom({ text: payload.text, context: payload.context, location: payload.location || '', entityRefs: '[]' }) }, accessToken || ''),
  getWallComments: (id: string, shareId?: string | null, accessToken?: string) => request<{ comments: WallComment[] }>(`/wall/${id}/comments${shareId ? `?shareId=${encodeURIComponent(shareId)}` : ''}`, {}, accessToken || ''),
  reactToWall: (id: string, reaction = 'like', shareId?: string | null, accessToken?: string) => request<{ engagement: Engagement }>(`/wall/${id}/reaction`, { method: 'PUT', body: JSON.stringify({ reaction, ...(shareId ? { shareId } : {}) }) }, accessToken || ''),
  commentOnWall: (id: string, text: string, shareId?: string | null, accessToken?: string) => request<{ engagement: Engagement }>(`/wall/${id}/comments`, { method: 'POST', body: JSON.stringify({ text, ...(shareId ? { shareId } : {}) }) }, accessToken || ''),
  toggleWallShare: (id: string, caption = '', accessToken?: string) => request<{ engagement: Engagement }>(`/wall/${id}/share`, { method: 'PUT', body: JSON.stringify({ caption }) }, accessToken || ''),
  toggleWallSave: (id: string, shareId?: string | null, accessToken?: string) => request<{ engagement: Engagement }>(`/wall/${id}/save`, { method: 'PUT', body: JSON.stringify({ ...(shareId ? { shareId } : {}) }) }, accessToken || ''),
  getSawYouToday: (accessToken?: string) => request<SawYouToday>('/wall/saw-you-today', {}, accessToken || ''),
  listWallStories: (accessToken?: string) => request<WallStoriesData>('/stories/active', {}, accessToken || ''),
  markStoryViewed: (id: string, accessToken?: string) => request<{ storyId: string; viewed: boolean }>(`/stories/${id}/views`, { method: 'POST', body: JSON.stringify({}) }, accessToken || ''),
  updateStatus: (payload: { label?: string; emoji?: string; presetKey?: string; color?: string; durationHours?: number; clear?: boolean }, accessToken?: string) => request<{ activeStatus: StoryGroup['activeStatus'] }>('/stories/status', { method: 'PATCH', body: JSON.stringify(payload) }, accessToken || ''),
  transcribeVoiceNote: (file: PickedUpload, accessToken?: string) => request<{ confidence?: number; emptySpeech?: boolean; language?: string; provider?: string; transcript?: string }>('/voice/transcribe', { method: 'POST', body: uploadForm(file, {}, 'audio') }, accessToken || ''),

  listConversations: (accessToken?: string) => request<{ conversations: Conversation[] }>('/messages/conversations', {}, accessToken || ''),
  listMessagePresence: (ids: string[], accessToken?: string) => request<{ items: { userId: string; active_now?: boolean; at_seen?: boolean; activeStatus?: User['activeStatus'] }[] }>(`/presence?ids=${encodeURIComponent(ids.join(','))}`, {}, accessToken || ''),
  searchMessagePeople: (query: string, accessToken?: string) => request<{ people: User[] }>(`/messages/people?q=${encodeURIComponent(query.trim())}`, {}, accessToken || ''),
  searchStoryPeople: (query: string, accessToken?: string) => request<{ people: User[] }>(`/stories/people?q=${encodeURIComponent(query.trim())}`, {}, accessToken || ''),
  listMessageGroups: (accessToken?: string) => request<{ groups: MessageGroup[] }>('/messages/groups', {}, accessToken || ''),
  createMessageGroup: (name: string, memberIds: string[], accessToken?: string) => request<{ group: MessageGroup }>('/messages/groups', { method: 'POST', body: JSON.stringify({ name, memberIds }) }, accessToken || ''),
  updateMessageGroupAvatar: (groupId: string, file: PickedUpload, accessToken?: string) => request<{ group?: MessageGroup }>(`/messages/groups/${groupId}/avatar`, { method: 'POST', body: uploadForm(file, {}, 'avatar') }, accessToken || ''),
  listGroupMessages: (groupId: string, accessToken?: string) => request<{ group: MessageGroup; messages: Message[] }>(`/messages/groups/${groupId}?limit=50`, {}, accessToken || ''),
  sendGroupMessage: (groupId: string, body: string, clientMessageId: string, replyToId?: string | null, accessToken?: string) => request<{ message: Message }>(`/messages/groups/${groupId}`, { method: 'POST', body: JSON.stringify({ body, clientMessageId, replyToId }) }, accessToken || ''),
  sendGroupImage: (groupId: string, file: PickedUpload, clientMessageId: string, accessToken?: string) => request<{ message: Message }>(`/messages/groups/${groupId}/image`, { method: 'POST', body: uploadForm(file, { clientMessageId }, 'image') }, accessToken || ''),
  sendGroupVoice: (groupId: string, file: PickedUpload, clientMessageId: string, waveform: number[], accessToken?: string) => request<{ message: Message }>(`/messages/groups/${groupId}/voice`, { method: 'POST', body: uploadForm(file, { clientMessageId, waveform: JSON.stringify(waveform) }, 'voice') }, accessToken || ''),
  sendGroupVideo: (groupId: string, file: PickedUpload, clientMessageId: string, accessToken?: string) => request<{ message: Message }>(`/messages/groups/${groupId}/video-note`, { method: 'POST', body: uploadForm(file, { clientMessageId }, 'video') }, accessToken || ''),
  updateMessageGroup: (groupId: string, payload: { name?: string; description?: string }, accessToken?: string) => request<{ group: MessageGroup }>(`/messages/groups/${groupId}`, { method: 'PATCH', body: JSON.stringify(payload) }, accessToken || ''),
  archiveMessageGroup: (groupId: string, archived: boolean, accessToken?: string) => request<Record<string, unknown>>(`/messages/groups/${groupId}/archive`, { method: 'PUT', body: JSON.stringify({ archived }) }, accessToken || ''),
  muteMessageGroup: (groupId: string, muted: boolean, accessToken?: string) => request<Record<string, unknown>>(`/messages/groups/${groupId}/mute`, { method: 'PUT', body: JSON.stringify({ muted }) }, accessToken || ''),
  addMessageGroupMember: (groupId: string, userId: string, accessToken?: string) => request<{ group?: MessageGroup }>(`/messages/groups/${groupId}/members`, { method: 'POST', body: JSON.stringify({ userId }) }, accessToken || ''),
  removeMessageGroupMember: (groupId: string, userId: string, accessToken?: string) => request<{ group?: MessageGroup }>(`/messages/groups/${groupId}/members/${userId}`, { method: 'DELETE' }, accessToken || ''),
  setMessageGroupAdmin: (groupId: string, userId: string, admin: boolean, accessToken?: string) => request<{ group?: MessageGroup }>(`/messages/groups/${groupId}/admins/${userId}`, { method: 'PUT', body: JSON.stringify({ admin }) }, accessToken || ''),
  pinMessageGroup: (groupId: string, pinned: boolean, accessToken?: string) => request<Record<string, unknown>>(`/messages/groups/${groupId}/profile-pin`, { method: 'PUT', body: JSON.stringify({ pinned }) }, accessToken || ''),
  removeMessageGroupAvatar: (groupId: string, accessToken?: string) => request<{ group?: MessageGroup }>(`/messages/groups/${groupId}/avatar`, { method: 'DELETE' }, accessToken || ''),
  deleteMessageGroup: (groupId: string, accessToken?: string) => request<Record<string, unknown>>(`/messages/groups/${groupId}`, { method: 'DELETE' }, accessToken || ''),
  leaveMessageGroup: (groupId: string, accessToken?: string) => request<Record<string, unknown>>(`/messages/groups/${groupId}/leave`, { method: 'POST', body: JSON.stringify({}) }, accessToken || ''),
  removeGroupMessageReaction: (messageId: string, accessToken?: string) => request<{ reactions?: Message['reactions'] }>(`/messages/groups/messages/${messageId}/reaction`, { method: 'DELETE' }, accessToken || ''),
  reactToGroupMessage: (messageId: string, emoji: string, accessToken?: string) => request<{ reactions?: Message['reactions'] }>(`/messages/groups/messages/${messageId}/reaction`, { method: 'PUT', body: JSON.stringify({ emoji }) }, accessToken || ''),
  deleteGroupMessage: (messageId: string, scope: 'me' | 'everyone', accessToken?: string) => request<Record<string, unknown>>(`/messages/groups/messages/${messageId}?scope=${scope}`, { method: 'DELETE' }, accessToken || ''),
  listMessages: (userId: string, options: { cursor?: string | null; directAccessWindowId?: string | null } = {}, accessToken?: string) => {
    const params = new URLSearchParams({ limit: '50' });
    if (options.cursor) params.set('cursor', options.cursor);
    if (options.directAccessWindowId) params.set('directAccessWindowId', options.directAccessWindowId);
    return request<{ participant: User; messages: Message[]; pageInfo?: { hasMore?: boolean; nextCursor?: string | null }; conversationStatus?: string; requestReceived?: boolean; requestRequired?: boolean; directAccessWindow?: DirectAccessWindow | null; threadType?: string; blockStatus?: { blockedByMe?: boolean; blockedMe?: boolean } }>(`/messages/conversations/${userId}?${params.toString()}`, {}, accessToken || '');
  },
  sendMessage: (userId: string, body: string, clientMessageId: string, directAccessWindowId?: string | null, accessToken?: string, options: { replyToId?: string | null; disappearAfterSeconds?: number | null } = {}) => request<{ message: Message; conversationStatus?: string; directAccessWindow?: DirectAccessWindow | null }>(`/messages/conversations/${userId}`, { method: 'POST', body: JSON.stringify({ body, clientMessageId, directAccessWindowId, ...options }) }, accessToken || ''),
  sendVoiceMessage: (userId: string, file: PickedUpload, fields: { clientMessageId: string; directAccessWindowId?: string | null; waveform?: number[]; disappearAfterSeconds?: number | null }, accessToken?: string) => request<{ message: Message; conversationStatus?: string; directAccessWindow?: DirectAccessWindow | null }>(`/messages/conversations/${userId}/voice`, { method: 'POST', body: uploadForm(file, { clientMessageId: fields.clientMessageId, directAccessWindowId: fields.directAccessWindowId || undefined, waveform: JSON.stringify(fields.waveform || []), disappearAfterSeconds: fields.disappearAfterSeconds ?? undefined }, 'voice') }, accessToken || ''),
  sendVideoNote: (userId: string, file: PickedUpload, fields: { clientMessageId: string; directAccessWindowId?: string | null; disappearAfterSeconds?: number | null }, accessToken?: string) => request<{ message: Message; conversationStatus?: string; directAccessWindow?: DirectAccessWindow | null }>(`/messages/conversations/${userId}/video-note`, { method: 'POST', body: uploadForm(file, { clientMessageId: fields.clientMessageId, directAccessWindowId: fields.directAccessWindowId || undefined, disappearAfterSeconds: fields.disappearAfterSeconds ?? undefined }, 'video') }, accessToken || ''),
  sendImageMessage: (userId: string, file: PickedUpload, fields: { clientMessageId: string; directAccessWindowId?: string | null; disappearAfterSeconds?: number | null }, accessToken?: string) => request<{ message: Message; conversationStatus?: string; directAccessWindow?: DirectAccessWindow | null }>(`/messages/conversations/${userId}/image`, { method: 'POST', body: uploadForm(file, { clientMessageId: fields.clientMessageId, directAccessWindowId: fields.directAccessWindowId || undefined, disappearAfterSeconds: fields.disappearAfterSeconds ?? undefined }, 'image') }, accessToken || ''),
  listChatGifts: (recipientId: string, accessToken?: string) => request<{ gifts: ChatGift[]; mostGifted?: ChatGift[] }>(`/messages/gifts?recipientId=${encodeURIComponent(recipientId)}`, {}, accessToken || ''),
  sendChatGift: (userId: string, giftId: string, idempotencyKey: string, message = '', disappearAfterSeconds: number | null = null, accessToken?: string, visibility: 'EVERYONE' | 'RECIPIENT_ONLY' = 'EVERYONE') => request<{ message: Message; gift?: ChatGift; wallet?: { balance?: number } }>(`/messages/conversations/${userId}/gifts`, { method: 'POST', body: JSON.stringify({ giftId, idempotencyKey, message, disappearAfterSeconds, sourceType: 'DIRECT', visibility }) }, accessToken || ''),
  archiveConversation: (userId: string, archived = true, accessToken?: string) => request<{ archived?: boolean }>(`/messages/conversations/${userId}/archive`, { method: 'PUT', body: JSON.stringify({ archived }) }, accessToken || ''),
  muteConversation: (userId: string, muted = true, accessToken?: string) => request<{ muted?: boolean }>(`/messages/conversations/${userId}/mute`, { method: 'PUT', body: JSON.stringify({ muted }) }, accessToken || ''),
  updateConversationState: (userId: string, state: { pinned?: boolean; manualUnread?: boolean }, accessToken?: string) => request<{ pinned?: boolean; manualUnread?: boolean }>(`/messages/conversations/${userId}/state`, { method: 'PUT', body: JSON.stringify(state) }, accessToken || ''),
  updateMessageGroupState: (groupId: string, state: { pinned?: boolean; manualUnread?: boolean }, accessToken?: string) => request<{ pinned?: boolean; manualUnread?: boolean }>(`/messages/groups/${groupId}/state`, { method: 'PUT', body: JSON.stringify(state) }, accessToken || ''),
  deleteConversation: (userId: string, accessToken?: string) => request<Record<string, unknown>>(`/messages/conversations/${userId}`, { method: 'DELETE' }, accessToken || ''),
  reportConversation: (userId: string, reason = 'OTHER', accessToken?: string) => request<Record<string, unknown>>(`/messages/conversations/${userId}/report`, { method: 'POST', body: JSON.stringify({ reason }) }, accessToken || ''),
  reportMessage: (messageId: string, reason = 'OTHER', details = '', accessToken?: string) => request<Record<string, unknown>>(`/messages/${messageId}/report`, { method: 'POST', body: JSON.stringify({ reason, details }) }, accessToken || ''),
  blockMessageUser: (userId: string, accessToken?: string) => request<Record<string, unknown>>(`/messages/blocks/${userId}`, { method: 'PUT', body: JSON.stringify({}) }, accessToken || ''),
  unblockMessageUser: (userId: string, accessToken?: string) => request<Record<string, unknown>>(`/messages/blocks/${userId}`, { method: 'DELETE' }, accessToken || ''),
  reactToMessage: (messageId: string, emoji: string, accessToken?: string) => request<{ message?: Message }>(`/messages/${messageId}/reaction`, { method: 'PUT', body: JSON.stringify({ emoji }) }, accessToken || ''),
  removeMessageReaction: (messageId: string, accessToken?: string) => request<{ message?: Message }>(`/messages/${messageId}/reaction`, { method: 'DELETE' }, accessToken || ''),
  deleteMessage: (messageId: string, scope: 'me' | 'everyone' = 'me', accessToken?: string) => request<{ message?: Message }>(`/messages/${messageId}?scope=${scope}`, { method: 'DELETE' }, accessToken || ''),
  forwardMessage: (messageId: string, targets: { id: string; type: 'direct' | 'group' }[], accessToken?: string) => request<Record<string, unknown>>(`/messages/${messageId}/forward`, { method: 'POST', body: JSON.stringify({ targets }) }, accessToken || ''),
  openDisappearingMessage: (messageId: string, accessToken?: string) => request<{ message: Message }>(`/messages/${messageId}/open`, { method: 'PUT', body: JSON.stringify({}) }, accessToken || ''),
  consumeDisappearingMessage: (messageId: string, accessToken?: string) => request<{ message: Message }>(`/messages/${messageId}/consume`, { method: 'PUT', body: JSON.stringify({}) }, accessToken || ''),
  acceptRequest: (userId: string, accessToken?: string) => request<{ status?: string }>(`/messages/requests/${userId}/accept`, { method: 'POST', body: JSON.stringify({}) }, accessToken || ''),
  declineRequest: (userId: string, accessToken?: string) => request<{ status?: string }>(`/messages/requests/${userId}`, { method: 'DELETE' }, accessToken || ''),
  listDirectAccessWindows: (accessToken?: string) => request<{ windows: DirectAccessWindow[]; waitingCount?: number }>('/messages/direct-access/windows?limit=100', {}, accessToken || ''),
  getDirectAccessOffer: (creatorId: string, accessToken?: string) => request<{ enabled?: boolean; configuredEnabled?: boolean; priceStars?: number; walletBalance?: number; callEnabled?: boolean; configuredCallEnabled?: boolean; callsAvailable?: boolean; callsUnavailableReason?: string; callPriceStars?: number; callDurationMinutes?: number; priorityPriceStars?: number; callAutoDeclineAway?: boolean; durationHours?: number; fanMessageLimit?: number; typicalReplyHours?: number | null; premiumAllowance?: { available?: boolean }; monetizationEligibility?: { allowed?: boolean; message?: string }; activeWindow?: DirectAccessWindow | null }>(`/messages/direct-access/offers/${creatorId}`, {}, accessToken || ''),
  openDirectAccessWindow: (creatorId: string, idempotencyKey: string, source: 'PAID' | 'PREMIUM_INCLUDED' = 'PAID', accessToken?: string) => request<{ window: DirectAccessWindow }>(`/messages/direct-access/windows/${creatorId}`, { method: 'POST', body: JSON.stringify({ idempotencyKey, source }) }, accessToken || ''),

  getUnifiedMe: (accessToken?: string) => request<UnifiedProfile>('/profiles/me', {}, accessToken || ''),
  getPublicProfile: (username: string) => request<import('./publicProfileTypes').PublicProfile>(`/profiles/${encodeURIComponent(username)}?source=discover`),
  getProfileSaved: (username: string, page = 1) => request<{ items: { id: string; type: string; item: Seen | WallPost }[]; seens: ExperiencePublication[]; wallPosts: WallPost[]; pagination: PageInfo }>(`/profiles/${encodeURIComponent(username)}/saved?page=${page}&limit=30`),
  getPublicProfilePhotos: (username: string) => request<{ media: ProfilePhoto[] }>(`/profiles/${encodeURIComponent(username)}/media?limit=100`),
  getPublicProfileHighlights: (creatorId: string) => request<{ items: import('./publicProfileTypes').ProfileHighlight[] }>(`/stories/creators/${encodeURIComponent(creatorId)}/highlights`),
  getOwnStoryArchive: () => request<{ items: import('../types').DiscoverStory[] }>('/stories/archive'),
  createProfileHighlight: (name: string, storyIds: string[], coverStoryId = storyIds[0]) => request<{ highlight: import('./publicProfileTypes').ProfileHighlight }>('/stories/highlights', { method: 'POST', body: JSON.stringify({ name, storyIds, coverStoryId }) }),
  renameProfileHighlight: (id: string, name: string) => request(`/stories/highlights/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ name }) }),
  deleteProfileHighlight: (id: string) => request(`/stories/highlights/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getPublicProfileConnections: (username: string, type: string, page = 1) => request<{ accounts: User[]; pagination: PageInfo }>(`/profiles/${encodeURIComponent(username)}/connections?type=${encodeURIComponent(type)}&page=${page}&limit=30`),
  signalPublicProfile: (username: string) => request<{ relationship: { active: boolean } }>(`/profiles/${encodeURIComponent(username)}/see-signal`, { method: 'PUT', body: '{}' }),
  reportPublicProfile: (username: string, reason = 'OTHER') => request<unknown>(`/profiles/${encodeURIComponent(username)}/report`, { method: 'POST', body: JSON.stringify({ reason }) }),
  openPublicDirectAccess: (creatorId: string, idempotencyKey: string, source: 'PAID' | 'PREMIUM_INCLUDED' = 'PAID') => request<unknown>(`/messages/direct-access/windows/${encodeURIComponent(creatorId)}`, { method: 'POST', body: JSON.stringify({ idempotencyKey, source, creatorQuestionMessageId: null }) }),
  getOwnViewers: (accessToken?: string, limit = 30) => request<ProfileViewers>(`/profiles/me/viewers?limit=${Math.min(100, Math.max(1, limit))}`, {}, accessToken || ''),
  getSentOrbitSignals: () => request<{ signals: { targetUserId: string }[] }>('/orbit/signals/sent'),
  sendSeeYouSignal: (targetUserId: string) => request<unknown>('/orbit/signals', { method: 'POST', body: JSON.stringify({ targetUserId }) }),
  getDream: (username: string, accessToken?: string) => request<DreamData>(`/dreams/creator/${encodeURIComponent(username)}`, {}, accessToken || ''),
  reportDream: (id: string, reason: string) => request<unknown>(`/dreams/${encodeURIComponent(id)}/report`, { method: 'POST', body: JSON.stringify({ reason }) }),
  sendSharedDream: (id: string, recipientIds: string[], text: string, accessToken?: string) => request<SharedContentResult>('/messages/share', { method: 'POST', body: JSON.stringify({ recipientIds, text, sharedContent: { contentType: 'dream', contentId: id } }) }, accessToken || ''),
  giftDream: (id: string, giftKey: string, privateSupport: boolean, idempotencyKey: string) => request<{ dream: import('../types').Dream; wallet?: { balance: number } }>(`/dreams/${encodeURIComponent(id)}/gifts`, { method: 'POST', body: JSON.stringify({ giftKey, privateSupport, idempotencyKey }) }),
  listMyExperienceDrafts: (accessToken?: string) => request<{ items: ExperiencePublication[] }>('/publications/mine?kind=EXPERIENCE&status=DRAFT&limit=5', {}, accessToken || ''),
  getMyPublication: (id: string, accessToken?: string) => request<{ publication: ExperiencePublication }>(`/publications/mine/${encodeURIComponent(id)}`, {}, accessToken || ''),
  createExperienceDraft: (payload: ExperienceDraftPayload, accessToken?: string) => request<{ publication: ExperiencePublication }>('/publications/drafts', { method: 'POST', body: JSON.stringify({ ...payload, kind: 'EXPERIENCE' }) }, accessToken || ''),
  updateExperienceDraft: (id: string, payload: ExperienceDraftPayload, accessToken?: string) => request<{ publication: ExperiencePublication }>(`/publications/mine/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }, accessToken || ''),
  addExperienceChapter: (id: string, payload: ChapterPayload, accessToken?: string) => request<SeenChapter>(`/publications/mine/${encodeURIComponent(id)}/chapters`, { method: 'POST', body: JSON.stringify(payload) }, accessToken || ''),
  updateExperienceChapter: (id: string, chapterId: string, payload: ChapterPayload, accessToken?: string) => request<SeenChapter>(`/publications/mine/${encodeURIComponent(id)}/chapters/${encodeURIComponent(chapterId)}`, { method: 'PUT', body: JSON.stringify(payload) }, accessToken || ''),
  deleteExperienceChapter: (id: string, chapterId: string, statusVersion: number, accessToken?: string) => request<{ publication?: ExperiencePublication }>(`/publications/mine/${encodeURIComponent(id)}/chapters/${encodeURIComponent(chapterId)}`, { method: 'DELETE', body: JSON.stringify({ statusVersion }) }, accessToken || ''),
  uploadExperienceMedia: (id: string, file: PickedUpload, fields: Record<string, string | number | boolean | undefined | null>, accessToken?: string) => request<SeenMedia & { publication?: ExperiencePublication; assetId?: string }>(`/publications/mine/${encodeURIComponent(id)}/media-upload`, { method: 'POST', body: uploadForm(file, fields) }, accessToken || ''),
  submitExperience: (id: string, statusVersion: number, accessToken?: string) => request<{ publication: ExperiencePublication }>(`/publications/mine/${encodeURIComponent(id)}/submit`, { method: 'POST', body: JSON.stringify({ statusVersion }) }, accessToken || ''),
};
