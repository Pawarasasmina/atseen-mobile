import { RetainedTabs } from './src/components/RetainedTabs';
import { useEffect, useState } from 'react';
import { monitorScreen } from './src/services/monitoring';
import { ActivityIndicator, Alert, DeviceEventEmitter, Linking, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { NavigationBar } from 'expo-navigation-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LoginScreen } from './src/screens/LoginScreen';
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
  const [session, setSession] = useState<Session | null>(null);
  const [restoring, setRestoring] = useState(true);
  const [activeTab, setActiveTab] = useState<MainTab>('seen');
  const [createIntent, setCreateIntent] = useState<CreateTarget | null>(null);
  const [messagesRequest, setMessagesRequest] = useState(0);
  const [messagesTab, setMessagesTab] = useState<'all' | 'direct'>('all');
  const [paidSeenFromWorld, setPaidSeenFromWorld] = useState(false);
  useEffect(() => monitorScreen(restoring ? 'restore' : !session ? 'login' : createIntent === 'experience' ? 'create' : activeTab), [restoring, Boolean(session), createIntent, activeTab]);

  useEffect(() => {
    authStorage.read().then(setSession).finally(() => setRestoring(false));
  }, []);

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

  if (restoring) {
    return <View style={styles.loading}><ActivityIndicator color="#9CCBFF" /></View>;
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <NavigationBar style="dark" />
      {session?.accessToken ? <CallLifecycle session={session}><>
        <RetainedTabs key={String(session.user.id || session.user._id || session.user.username || 'session')} activeTab={activeTab} covered={createIntent === 'world' || createIntent === 'experience' || createIntent === 'seen'} renderTab={tab => (
          tab === 'discover' ? <DiscoverScreen session={session} onNavigate={setActiveTab} />
            : tab === 'wall' ? <WallScreen createIntent={createIntent} onCreateIntentHandled={() => setCreateIntent(null)} session={session} onNavigate={setActiveTab} />
              : tab === 'messages' ? <MessagesScreen entryRequest={messagesRequest} initialTab={messagesTab} session={session} onNavigate={setActiveTab} />
                : tab === 'profile' ? <ProfileScreen onLogout={async () => { await authStorage.clear(); setSession(null); }} session={session} onNavigate={setActiveTab} onCreate={navigateToCreate} onDirectAccess={() => { setMessagesTab('direct'); setMessagesRequest(value => value + 1); setActiveTab('messages'); }} />
                  : <SeenScreen session={session} onCreate={navigateToCreate} onNavigate={setActiveTab} onLogout={async () => { await authStorage.clear(); setSession(null); }} />
        )} />
        {createIntent === 'world' ? <WorldFlowScreen session={session} onClose={() => { setCreateIntent(null); DeviceEventEmitter.emit('profile:refresh'); }} onCreatePaidSeen={() => { setPaidSeenFromWorld(true); setCreateIntent('seen'); }} onDirectAccess={() => { setCreateIntent(null); setMessagesTab('direct'); setMessagesRequest(value => value + 1); setActiveTab('messages'); }} /> : null}
        {createIntent === 'experience' ? <CreateExperienceScreen session={session} onClose={() => setCreateIntent(null)} onPublished={() => { setActiveTab('profile'); DeviceEventEmitter.emit('profile:refresh'); }} /> : null}
        {createIntent === 'seen' ? <SeenCreateFlow accessToken={session.accessToken} initialMode={paidSeenFromWorld ? 'ONE_TIME' : null} onClose={() => { setPaidSeenFromWorld(false); setCreateIntent(paidSeenFromWorld ? 'world' : null); }} onPublished={() => { const returnToWorld = paidSeenFromWorld; setPaidSeenFromWorld(false); setCreateIntent(returnToWorld ? 'world' : null); setActiveTab('profile'); }} /> : null}
      </></CallLifecycle> : <LoginScreen onAuthenticated={setSession} />}
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, backgroundColor: '#0A0C0F', alignItems: 'center', justifyContent: 'center' },
});
