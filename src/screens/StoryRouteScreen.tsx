import { useEffect, useState } from 'react';
import { ActivityIndicator, DeviceEventEmitter, Pressable, Text, View } from 'react-native';
import { File, Paths } from 'expo-file-system';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StoryComposer } from '../components/StoryComposer';
import { DiscoverStories } from '../components/DiscoverStories';
import { useNativeNavigation } from '../components/NativeNavigation';
import { api, resolveMediaUrl } from '../services/api';
import { canReshareStory } from '../utils/storyReshare';
import type { DiscoverStory, Session } from '../types';
import { colors } from '../theme';

export function StoryRouteScreen({ id, reshare, session, onClose, closeRequest }: { closeRequest?: { current: (() => void) | null }; id: string; reshare: boolean; session: Session; onClose: () => void }) {
  const { openAppLink, nativeDestination } = useNativeNavigation();
  const [story, setStory] = useState<DiscoverStory | null>(null), [asset, setAsset] = useState<{ uri: string; name: string; type: string } | null>(null), [error, setError] = useState(''), [retry, setRetry] = useState(0);
  useEffect(() => {
    let alive = true; let download: File | undefined;
    setStory(null); setAsset(null); setError('');
    void (async () => {
      const result = (await api.getActivityStory(id)).story;
      if (!alive) return;
      if (reshare) {
        if (!canReshareStory(result, String(session.user.id || session.user._id))) throw new Error('Only public, shareable stories that mention you can be reshared.');
        const uri = resolveMediaUrl(result.mediaUrl || result.image || '');
        if (!uri) throw new Error('The original story media is unavailable.');
        const video = result.mediaType === 'video', name = `story-reshare-${Date.now()}-${Math.random().toString(36).slice(2)}.${video ? 'mp4' : 'jpg'}`;
        download = new File(Paths.cache, name);
        await File.downloadFileAsync(uri, download);
        if (!alive) { if (download.exists) download.delete(); return; }
        setAsset({ uri: download.uri, name, type: video ? 'video/mp4' : 'image/jpeg' });
      }
      if (alive) setStory(result);
    })().catch(cause => { if (alive) setError(cause instanceof Error ? cause.message : 'This story is unavailable.'); });
    return () => { alive = false; try { if (download?.exists) download.delete(); } catch {} };
  }, [id, reshare, session.user.id, session.user._id, retry]);
  if (story && reshare && asset) return <StoryComposer closeRequest={closeRequest} accessToken={session.accessToken} initialAsset={asset} sourceStory={story} onBack={onClose} onDone={() => { DeviceEventEmitter.emit('profile:refresh'); onClose(); }} />;
  if (story && !reshare) return <View style={{ flex: 1 }}><DiscoverStories people={[{ ...story.owner, id: String(story.owner?.id || story.owner?._id || ''), stories: [story] }]} initialPersonIndex={0} session={session} onClose={onClose} onViewed={() => {}} onProfile={person => { if (person.username) void openAppLink(`/profile/${encodeURIComponent(person.username)}`); }} />{nativeDestination}</View>;
  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg, padding: 22 }}><Pressable accessibilityRole="button" onPress={onClose}><Text style={{ color: colors.blue }}>Back</Text></Pressable>{error ? <View style={{ paddingTop: 30 }}><Text accessibilityRole="alert" style={{ color: colors.text }}>{error}</Text><Pressable onPress={() => setRetry(value => value + 1)}><Text style={{ color: colors.blue, paddingVertical: 20 }}>Retry</Text></Pressable></View> : <ActivityIndicator color={colors.blue} />}</SafeAreaView>;
}
