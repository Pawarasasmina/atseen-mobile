import { setUiLanguage } from './src/i18n/runtime';
import { useUiLanguage } from './src/i18n/primitives';
import { NativeNavigationSession, NativeNavigationLogout } from './src/components/NativeNavigation';
import { FirstTimeHintsProvider } from './src/components/FirstTimeHints';
import { hasFinishedOnboarding } from './src/utils/onboardingRoute';
import { offerSavedLogin } from './src/services/savedLogin';
import { MemberTicketViewer } from './src/components/profile/MemberTicket';
import { memberTicketData } from './src/utils/memberTicket';
import type { OnboardingState } from './src/services/onboardingTypes';
import { StoryComposer } from './src/components/StoryComposer';
import { RetainedTabs } from './src/components/RetainedTabs';
import { useCallback, useEffect, useRef, useState } from 'react';
import { isRunningInExpoGo } from 'expo';
import { AppLaunchScreen } from './src/components/AppLaunchScreen';
import { monitorScreen } from './src/services/monitoring';
import { Alert, BackHandler, DeviceEventEmitter, Linking } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { NavigationBar } from 'expo-navigation-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LoginScreen } from './src/screens/LoginScreen';
import { WelcomeScreen } from './src/screens/WelcomeScreen';
import { RegistrationScreen } from './src/screens/RegistrationScreen';
import { OnboardingScreen } from './src/screens/OnboardingScreen';
import { InterestStoryPicker } from './src/screens/InterestStoryPicker';
import { preAuthOnboarding } from './src/services/preAuthOnboarding';
import { SeenScreen } from './src/screens/SeenScreen';
import { DiscoverScreen } from './src/screens/DiscoverScreen';
import { WallScreen } from './src/screens/WallScreen';
import { MessagesScreen } from './src/screens/MessagesScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { CreateExperienceScreen } from './src/screens/CreateExperienceScreen';
import { SeenCreateFlow } from './src/components/SeenCreateFlow';
import { authStorage } from './src/services/authStorage';
import { api, WEB_BASE_URL, setAccessTokenProvider, setRefreshTokenProvider, setSessionUpdater, setUnauthorizedHandler } from './src/services/api';
import type { CreateTarget, MainTab, Session } from './src/types';
import { CallLifecycle } from './src/components/CallLifecycle';
import { WorldFlowScreen } from './src/screens/WorldFlowScreen';

const createRoutes: Record<Exclude<CreateTarget, 'note'>, string> = {
  seen: '/create/seen',
  experience: '/create/experience',
  story: '/create?story=1',
  world: '/create/premium-world',
};

export default function App() {
  useUiLanguage();
  const [session, setSession] = useState<Session | null>(null);
  useEffect(() => { setUiLanguage((session?.user as {preferredLanguage?:string})?.preferredLanguage); }, [session?.user]);
  const [restoring, setRestoring] = useState(true);
  const [previewingLaunch, setPreviewingLaunch] = useState(isRunningInExpoGo);
  const finishLaunchPreview = useCallback(() => setPreviewingLaunch(false), []);
  const [authScreen, setAuthScreen] = useState<'welcome' | 'interests' | 'login' | 'register'>('welcome');
  const [draftInterests, setDraftInterests] = useState<string[]>([]);
  const [welcomeTicket, setWelcomeTicket] = useState<OnboardingState | null>(null);
  const [ticketVisible, setTicketVisible] = useState(false), [ticketBusy, setTicketBusy] = useState(false), [ticketError, setTicketError] = useState('');
  const ticketLock = useRef(false);
  useEffect(() => { if (!welcomeTicket) { setTicketVisible(false); return; } const timer = setTimeout(() => setTicketVisible(true), 1000); return () => clearTimeout(timer); }, [welcomeTicket]);
  const finishTicket = async () => {
    if (ticketLock.current || !session) return;
    ticketLock.current = true; setTicketBusy(true); setTicketError('');
    try { await api.saveOnboarding('ticket'); const next = await api.saveOnboarding('complete'); const updated = { ...session, user: next.user }; await authStorage.write(updated); setSession(updated); setWelcomeTicket(null); }
    catch (error) { setTicketError(error instanceof Error ? error.message : 'Please try again.'); }
    finally { ticketLock.current = false; setTicketBusy(false); }
  };
  const ticketData = welcomeTicket ? memberTicketData({ ...welcomeTicket.user, showMemberNumber: true, city: welcomeTicket.profile?.city }, {}, 100000) : null;
  const [quickLoginBusy, setQuickLoginBusy] = useState(false);
  const quickLoginLock = useRef(false);
  const loginFromWelcome = async (identifier?: string) => {
    if (quickLoginLock.current) return;
    if (!identifier) { setLoginIdentifier(''); setAuthScreen('login'); return; }
    quickLoginLock.current = true; setQuickLoginBusy(true);
    try {
      const saved = await authStorage.readSavedLogin();
      if (!saved || ![saved.user.username, saved.user.email].includes(identifier)) { setLoginIdentifier(identifier); setAuthScreen('login'); return; }
      const next = await api.resumeDeviceLogin(saved.token);
      if (!next.accessToken || !next.refreshToken) throw new Error('Please sign in again.');
      await authStorage.write(next); setSession(next);
    } catch (error) {
      const status = (error as { status?: number }).status;
      if (status === 401 || status === 403) { await authStorage.forgetSavedLogin(); setLoginIdentifier(identifier); setAuthScreen('login'); }
      else Alert.alert('Could not sign in', error instanceof Error ? error.message : 'Please try again.');
    } finally { quickLoginLock.current = false; setQuickLoginBusy(false); }
  };
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [onboardedUserId, setOnboardedUserId] = useState('');
  const sessionId = String(session?.user.id || session?.user._id || '');
  const logout = async () => { try { const saved = await authStorage.readSavedLogin(); if (session && saved?.user.username !== session.user.username) await offerSavedLogin(session); await api.logout(); } finally { await authStorage.clear(); setSession(null); setWelcomeTicket(null); setOnboardedUserId(''); setAuthScreen('welcome'); } };
  const [activeTab, setActiveTab] = useState<MainTab>('seen');
  const [createIntent, setCreateIntent] = useState<CreateTarget | null>(null);
  const [messagesRequest, setMessagesRequest] = useState(0);
  const [messagesTab, setMessagesTab] = useState<'all' | 'direct'>('all');
  const [paidSeenFromWorld, setPaidSeenFromWorld] = useState(false);
  useEffect(() => monitorScreen(restoring ? 'restore' : !session ? 'login' : createIntent === 'experience' ? 'create' : activeTab), [restoring, Boolean(session), createIntent, activeTab]);

  useEffect(() => {
    authStorage.read().then(setSession).catch(() => setSession(null)).finally(() => setRestoring(false));

  }, []);

  useEffect(() => {
    if (!session && authScreen === 'welcome') {
      setDraftInterests([]);
      void preAuthOnboarding.clear();
    }
    if (session || authScreen === 'welcome') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { setAuthScreen(authScreen === 'register' ? 'interests' : 'welcome'); return true; });
    return () => subscription.remove();
  }, [Boolean(session), authScreen]);

  useEffect(() => {
    setRefreshTokenProvider(() => session?.refreshToken || '');
    setAccessTokenProvider(() => session?.accessToken || '', String(session?.user.id || session?.user._id || ''));
    setSessionUpdater(async (nextSession) => {
      setSession(nextSession);
      if (nextSession) await authStorage.write(nextSession);
      else await authStorage.clear();
    });
    setUnauthorizedHandler(() => {
      authStorage.clear().finally(() => setSession(null));
    });
    return () => {
      setAccessTokenProvider(null);
      setRefreshTokenProvider(null);
      setSessionUpdater(null);
      setUnauthorizedHandler(null);
    };
  }, [session?.accessToken, session?.refreshToken, session?.user.id, session?.user._id]);

  useEffect(() => {
    if (!session?.user) return;
    api.me(session.accessToken).then(({ user }) => {
      const refreshed = { ...session, user };
      setSession(refreshed);
      authStorage.write(refreshed);
    }).catch(() => undefined);
  }, [session?.accessToken, session?.user.id, session?.user._id]);

  const navigateToCreate = async (target: CreateTarget) => {
    if (target === 'story') { setCreateIntent('story'); return; }
    if (target === 'seen') {
      setCreateIntent('seen');
      return;
    }
    if (target === 'experience') {
      setCreateIntent('experience');
      return;
    }
    if (target === 'world') {
      setCreateIntent('world');
      return;
    }
    if (target === 'note') {
      setCreateIntent('note');
      setActiveTab('wall');
      return;
    }
    try {
      let path = createRoutes[target];
      const url = `${WEB_BASE_URL}${path}`;
      const supported = await Linking.canOpenURL(url);
      if (!supported) throw new Error('This device cannot open the creator flow.');
      await Linking.openURL(url);
    } catch (error) {
      Alert.alert('Could not open create flow', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  if (restoring || previewingLaunch) {
    return <AppLaunchScreen onPreviewFinished={previewingLaunch ? finishLaunchPreview : undefined} />;
  }

  return (
    <SafeAreaProvider><NativeNavigationSession.Provider value={session}><NativeNavigationLogout.Provider value={logout}>
      <StatusBar style="light" />
      <NavigationBar style="dark" />
      {session?.accessToken && !hasFinishedOnboarding(session.user) && sessionId !== onboardedUserId ? <OnboardingScreen key={sessionId} session={session} onLogout={logout} onComplete={async (user, ticket) => { if (ticket) { setWelcomeTicket(ticket); setActiveTab('seen'); } const next = { ...session, user }; await authStorage.write(next); setSession(next); setOnboardedUserId(sessionId); }} /> : session?.accessToken ? <FirstTimeHintsProvider key={sessionId} userId={String(session.user.id || session.user._id || session.user.username || 'session')} route={activeTab + ':' + (createIntent || '')} enabled={!createIntent && !ticketVisible}><CallLifecycle session={session}><>
        <RetainedTabs key={String(session.user.id || session.user._id || session.user.username || 'session')} activeTab={activeTab} covered={createIntent === 'story' || createIntent === 'world' || createIntent === 'experience' || createIntent === 'seen'} renderTab={tab => (
          tab === 'discover' ? <DiscoverScreen session={session} onNavigate={setActiveTab} />
            : tab === 'wall' ? <WallScreen createIntent={createIntent} onCreateIntentHandled={() => setCreateIntent(null)} session={session} onNavigate={setActiveTab} />
              : tab === 'messages' ? <MessagesScreen entryRequest={messagesRequest} initialTab={messagesTab} session={session} onNavigate={setActiveTab} />
                : tab === 'profile' ? <ProfileScreen onLogout={logout} session={session} onNavigate={setActiveTab} onCreate={navigateToCreate} onDirectAccess={() => { setMessagesTab('direct'); setMessagesRequest(value => value + 1); setActiveTab('messages'); }} />
                  : <SeenScreen session={session} onCreate={navigateToCreate} onNavigate={setActiveTab} onLogout={logout} />
        )} />
        {ticketVisible && ticketData && welcomeTicket ? <MemberTicketViewer onboarding ticket={ticketData} profile={{ ...welcomeTicket.user, city: welcomeTicket.profile?.city }} session={session} onClose={() => { void finishTicket(); }} busy={ticketBusy} error={ticketError} /> : null}
        {createIntent === 'story' ? <StoryComposer accessToken={session.accessToken} onBack={() => setCreateIntent(null)} onDone={() => { setCreateIntent(null); DeviceEventEmitter.emit('profile:refresh'); }} /> : null}
        {createIntent === 'world' ? <WorldFlowScreen session={session} onNavigate={tab => { setCreateIntent(null); setActiveTab(tab); DeviceEventEmitter.emit('profile:refresh'); }} onClose={() => { setCreateIntent(null); DeviceEventEmitter.emit('profile:refresh'); }} onCreatePaidSeen={() => { setPaidSeenFromWorld(true); setCreateIntent('seen'); }} onDirectAccess={() => { setCreateIntent(null); setMessagesTab('direct'); setMessagesRequest(value => value + 1); setActiveTab('messages'); }} /> : null}
        {createIntent === 'experience' ? <CreateExperienceScreen session={session} onClose={() => setCreateIntent(null)} onPublished={() => { setActiveTab('profile'); DeviceEventEmitter.emit('profile:refresh'); }} /> : null}
        {createIntent === 'seen' ? <SeenCreateFlow accessToken={session.accessToken} initialMode={paidSeenFromWorld ? 'ONE_TIME' : null} onClose={() => { setPaidSeenFromWorld(false); setCreateIntent(paidSeenFromWorld ? 'world' : null); }} onPublished={() => { const returnToWorld = paidSeenFromWorld; setPaidSeenFromWorld(false); setCreateIntent(returnToWorld ? 'world' : null); setActiveTab('profile'); }} /> : null}
      </></CallLifecycle></FirstTimeHintsProvider> : authScreen === 'interests' ? <InterestStoryPicker selected={draftInterests} onToggle={id => setDraftInterests(current => { const next = current.includes(id) ? current.filter(item => item !== id) : current.length < 8 ? [...current, id] : current; void preAuthOnboarding.write(next).catch(() => undefined); return next; })} onBack={() => setAuthScreen('welcome')} onContinue={() => setAuthScreen('register')} /> : authScreen === 'register' ? <RegistrationScreen onAuthenticated={setSession} onBack={() => setAuthScreen('interests')} onLogin={() => setAuthScreen('login')} /> : authScreen === 'login' ? <LoginScreen initialIdentifier={loginIdentifier} onAuthenticated={setSession} onBack={() => setAuthScreen('welcome')} onCreate={() => setAuthScreen('interests')} /> : <WelcomeScreen saving={quickLoginBusy} onCreate={() => setAuthScreen('interests')} onLogin={identifier => { void loginFromWelcome(identifier); }} />}
    </NativeNavigationLogout.Provider></NativeNavigationSession.Provider></SafeAreaProvider>
  );
}
