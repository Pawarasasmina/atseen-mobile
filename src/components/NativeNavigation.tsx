import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { Alert, DeviceEventEmitter, Linking, Modal, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WEB_BASE_URL } from '../services/api';
import { creatorPreviewSession } from '../utils/creatorPreview';
import { nativeRouteFor, type NativeRoute } from '../utils/nativeRoutes';
import type { Session, MainTab, CreateTarget } from '../types';

export const NativeNavigationSession = createContext<Session | null>(null);
export const NativeNavigationLogout = createContext<() => Promise<void>>(async () => { throw new Error('Sign out is unavailable.'); });

// Each caller presents from its own screen/modal, including story and gift sheets.
export function useNativeNavigation() {
  const session = useContext(NativeNavigationSession);
  const [routes, setRoutes] = useState<NativeRoute[]>([]);
  const openAppLink = useCallback(async (value: string) => {
    const route = nativeRouteFor(value, WEB_BASE_URL);
    if (!route) { await Linking.openURL(value); return; }
    if (route.type === 'unavailable') {
      Alert.alert('Not available in the mobile app yet', 'This action does not have a mobile screen yet.'); return;
    }
    if (!session) { Alert.alert('Please sign in', 'Sign in to open this page.'); return; }
    setRoutes(current => [...current, route]);
  }, [session]);
  const close = () => { setRoutes(current => current.slice(0, -1)); DeviceEventEmitter.emit('profile:refresh'); };
  return { openAppLink, nativeDestination: session && routes.length ? <NativeDestination key={routes.length + routes[routes.length - 1].path} route={routes[routes.length - 1]} session={session} onClose={close} openLink={openAppLink} /> : null };
}

function NativeDestination({ route, session, onClose, openLink }: { route: NativeRoute; session: Session; onClose: () => void; openLink: (path: string) => Promise<void> }) {
  const closeRequest = useRef<(() => void) | null>(null);
  const logout = useContext(NativeNavigationLogout);
  const profile = session.user;
  const accountId = String(profile.id || profile._id || '');
  const [creatorPreview, setCreatorPreview] = useState(() => creatorPreviewSession.read(accountId));
  const navigate = (tab: MainTab) => { onClose(); void openLink(tab === 'profile' ? '/profile' : tab === 'seen' ? '/seens' : `/${tab}`); };
  const create = (target: CreateTarget) => { void openLink(target === 'world' ? '/create/premium-world' : target === 'note' ? '/wall?compose=note' : `/create/${target}`); };
  const saved = () => DeviceEventEmitter.emit('profile:refresh');
  let content: ReactNode;
  let ownModal = false;
  // Lazy imports avoid the profile/message/story cycles and keep unopened screens cheap.
  switch (route.type) {
    case 'edit-seen': { const { SeenEditScreen } = require('../screens/SeenEditScreen') as typeof import('../screens/SeenEditScreen'); content = <SeenEditScreen closeRequest={closeRequest} id={route.id!} focusCover={new URLSearchParams(route.query).get('focus') === 'cover'} session={session} onClose={onClose} />; break; }
    case 'story': { const { StoryRouteScreen } = require('../screens/StoryRouteScreen') as typeof import('../screens/StoryRouteScreen'); content = <StoryRouteScreen closeRequest={closeRequest} id={route.id!} reshare={new URLSearchParams(route.query).get('reshare') === '1'} session={session} onClose={onClose} />; break; }
    case 'invite': { const { InvitationScreen } = require('../screens/InvitationScreen') as typeof import('../screens/InvitationScreen'); content = <InvitationScreen closeRequest={closeRequest} code={route.id!} session={session} onClose={onClose} />; break; }
    case 'place': case 'book': case 'journey': { const { SavedEntityScreen } = require('../screens/SavedEntityScreen') as typeof import('../screens/SavedEntityScreen'); content = <SavedEntityScreen id={route.id!} type={route.type} onClose={onClose} />; break; }
    case 'profile': { const { PublicProfileScreen } = require('../screens/PublicProfileScreen') as typeof import('../screens/PublicProfileScreen'); content = <PublicProfileScreen person={{ username: route.id }} initialGiftOpen={new URLSearchParams(route.query).get('sendGift') === '1'} session={session} onClose={onClose} />; break; }
    case 'official': { const { OfficialSeenScreen } = require('../screens/OfficialSeenScreen') as typeof import('../screens/OfficialSeenScreen'); content = <OfficialSeenScreen onClose={onClose} />; break; }
    case 'world': { const { WorldViewerScreen } = require('../screens/WorldViewerScreen') as typeof import('../screens/WorldViewerScreen'); content = <WorldViewerScreen id={route.id!} session={session} onClose={onClose} closeRequest={closeRequest} />; break; }
    case 'seen': case 'experience': { const { SeenDetailsScreen } = require('../screens/SeenDetailsScreen') as typeof import('../screens/SeenDetailsScreen'); content = <SeenDetailsScreen initialSeen={{ id: route.id!, kind: route.type === 'seen' ? 'SEEN' : 'EXPERIENCE' }} session={session} onClose={onClose} onFeedUpdate={saved} />; break; }
    case 'posts': case 'legacy-note': { const { SearchNoteScreen } = require('../screens/SearchNoteScreen') as typeof import('../screens/SearchNoteScreen'); content = <SearchNoteScreen hit={{ id: route.id!, title: '', type: 'note', route: route.type === 'legacy-note' ? `/wall/notes/${route.id}${route.query}` : `/posts/${route.id}` }} session={session} onClose={onClose} />; break; }
    case 'messages': { const { MessagesScreen } = require('../screens/MessagesScreen') as typeof import('../screens/MessagesScreen'); content = <MessagesScreen session={session} initialTab={new URLSearchParams(route.query).get('tab') === 'direct' ? 'direct' : 'all'} onNavigate={navigate} />; break; }
    case 'appeal': { const { ModerationAppealScreen } = require('./settings/ModerationAppealScreen') as typeof import('./settings/ModerationAppealScreen'); content = <ModerationAppealScreen model={new URLSearchParams(route.query).get('model') || ''} reportId={route.id || ''} onClose={onClose} />; ownModal=true; break; }
    case 'about': { const { AboutScreen } = require('./settings/HelpCenterScreen') as typeof import('./settings/HelpCenterScreen'); content=<AboutScreen onClose={onClose} />; ownModal=true; break; }
    case 'business-bookings': { const { BusinessBookingsScreen } = require('./settings/BusinessBookingsScreen') as typeof import('./settings/BusinessBookingsScreen'); content = <BusinessBookingsScreen profile={profile} offerId={new URLSearchParams(route.query).get('offer') || ''} onClose={onClose} />; ownModal = true; break; }
    case 'support-tickets': { const { ReportProblemScreen } = require('./settings/ReportProblemScreen') as typeof import('./settings/ReportProblemScreen'); content = <ReportProblemScreen initialTicketId={new URLSearchParams(route.query).get('ticket') || ''} onClose={onClose} />; ownModal = true; break; }
    case 'wallet': { const { WalletScreen } = require('./settings/WalletScreen') as typeof import('./settings/WalletScreen'); content = <WalletScreen profile={profile} onClose={onClose} onSaved={saved} openWeb={openLink} />; ownModal = true; break; }
    case 'grow': { const { GrowScreen } = require('./settings/GrowScreen') as typeof import('./settings/GrowScreen'); content = <GrowScreen profile={profile} onClose={onClose} openWeb={openLink} />; ownModal = true; break; }
    case 'verification': { const { VerificationFlowSheet } = require('./settings/VerificationFlowSheet') as typeof import('./settings/VerificationFlowSheet'); content = <VerificationFlowSheet username={profile.username || ''} initialView="setup" onClose={onClose} onSaved={saved} />; ownModal = true; break; }
    case 'terms': case 'help': { const { HelpCenterScreen } = require('./settings/HelpCenterScreen') as typeof import('./settings/HelpCenterScreen'); content = <HelpCenterScreen section={route.type} onClose={onClose} />; ownModal = true; break; }
    case 'settings-edit': case 'settings-preferences': case 'settings-notifications': case 'settings-content': case 'settings-direct': case 'settings-privacy': case 'settings': case 'monetization': { const { SettingsScreen } = require('../screens/SettingsScreen') as typeof import('../screens/SettingsScreen'); content = <SettingsScreen initialPanel={route.type.startsWith('settings-') ? ({'settings-edit':'edit','settings-preferences':'preferences','settings-notifications':'notifications','settings-content':'content','settings-direct':'direct','settings-privacy':'messages'} as const)[route.type as 'settings-edit'|'settings-preferences'|'settings-notifications'|'settings-content'|'settings-direct'|'settings-privacy'] : route.type === 'monetization' ? 'monetization' : new URLSearchParams(route.query).has('edit') ? 'edit' : null} creatorPreview={creatorPreview} onCreatorPreviewChange={enabled => { creatorPreviewSession.write(accountId, enabled); setCreatorPreview(enabled); saved(); }} profile={profile} onClose={onClose} onSaved={saved} onLogout={logout} openWeb={openLink} />; ownModal = true; break; }
    case 'dashboard': { const { CreatorDashboardScreen } = require('./settings/CreatorDashboardScreen') as typeof import('./settings/CreatorDashboardScreen'); content = <CreatorDashboardScreen profile={profile} business={profile.profileAccountType === 'business'} canGrow={profile.profileAccountType === 'creator' || profile.profileAccountType === 'business'} onClose={onClose} openWeb={openLink} />; ownModal = true; break; }
    case 'edit-experience': { const { CreateExperienceScreen } = require('../screens/CreateExperienceScreen') as typeof import('../screens/CreateExperienceScreen'); content = <CreateExperienceScreen initialDraftId={route.id} session={session} onClose={onClose} onPublished={onClose} />; break; }
    case 'create-story': { const { StoryComposer } = require('./StoryComposer') as typeof import('./StoryComposer'); content = <StoryComposer accessToken={session.accessToken} onBack={onClose} onDone={onClose} />; break; }
    case 'feed': { const { SeenScreen } = require('../screens/SeenScreen') as typeof import('../screens/SeenScreen'); content = <SeenScreen session={session} onNavigate={navigate} onCreate={create} onLogout={logout} />; break; }
    case 'create-seen': { const { SeenCreateFlow } = require('./SeenCreateFlow') as typeof import('./SeenCreateFlow'); content = <SeenCreateFlow accessToken={session.accessToken} initialMode={new URLSearchParams(route.query).get('type') === 'paid' ? 'ONE_TIME' : null} onClose={onClose} onPublished={onClose} />; ownModal = true; break; }
    case 'create-world': { const { WorldFlowScreen } = require('../screens/WorldFlowScreen') as typeof import('../screens/WorldFlowScreen'); content = <WorldFlowScreen initialWorldId={route.id} session={session} onClose={onClose} onNavigate={navigate} onCreatePaidSeen={() => { void openLink('/create/seen?type=paid'); }} onDirectAccess={() => { void openLink('/messages?tab=direct'); }} />; break; }
    case 'discover': { const { DiscoverScreen } = require('../screens/DiscoverScreen') as typeof import('../screens/DiscoverScreen'); content = <DiscoverScreen session={session} onNavigate={navigate} />; break; }
    case 'wall': { const { WallScreen } = require('../screens/WallScreen') as typeof import('../screens/WallScreen'); content = <WallScreen session={session} initialComposeType={new URLSearchParams(route.query).get('composeType') || undefined} createIntent={new URLSearchParams(route.query).has('compose') ? 'note' : null} onNavigate={navigate} />; break; }
    case 'self': { const { ProfileScreen } = require('../screens/ProfileScreen') as typeof import('../screens/ProfileScreen'); content = <ProfileScreen session={session} onNavigate={navigate} onCreate={create} onDirectAccess={() => { void openLink('/messages?tab=direct'); }} onLogout={logout} />; break; }
    case 'saved': { const { SavedScreen } = require('../screens/SavedScreen') as typeof import('../screens/SavedScreen'); content = <SavedScreen closeRequest={closeRequest} initialCategory={route.id as import('../services/nativeFeatureTypes').SavedCategory | undefined} session={session} onClose={onClose} />; break; }
    case 'invitations': { const { YourThingsSheet } = require('./profile/YourThingsSheet') as typeof import('./profile/YourThingsSheet'); content = <YourThingsSheet initialView="friends" onClose={onClose} onSettings={() => { void openLink('/settings'); }} onArchive={onClose} onWallet={() => { void openLink('/wallet'); }} onOpenPublication={item => { void openLink(`/seen/${item.id || item._id}`); }} openWeb={openLink} onSaved={saved} />; ownModal = true; break; }
  }
  if (['wall', 'discover', 'messages', 'feed', 'self'].includes(route.type)) content = <SafeAreaView style={{ flex: 1, backgroundColor: '#090C10' }}><Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onClose} style={{ padding: 16 }}><Text style={{ color: '#9CCBFF' }}>Back</Text></Pressable><View style={{ flex: 1 }}>{content}</View></SafeAreaView>;
  return ownModal ? content : <Modal visible animationType="slide" onRequestClose={() => closeRequest.current ? closeRequest.current() : onClose()}>{content}</Modal>;
}
