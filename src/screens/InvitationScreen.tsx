import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, DeviceEventEmitter, Image, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { VideoView, useVideoPlayer } from 'expo-video';
import { Avatar } from '../components/Avatar';
import { PublicProfileScreen } from './PublicProfileScreen';
import { api, resolveMediaUrl } from '../services/api';
import type { InvitationLanding } from '../services/nativeFeatureTypes';
import type { Session } from '../types';
import { colors } from '../theme';

function InvitationVideo({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, video => { video.loop = true; video.muted = true; video.play(); });
  return <VideoView player={player} nativeControls={false} contentFit="cover" style={{ width: 145, height: 190, borderRadius: 18 }} />;
}
export function InvitationScreen({ code, session, onClose, closeRequest }: { closeRequest?: { current: (() => void) | null }; code: string; session: Session; onClose: () => void }) {
  const [data, setData] = useState<InvitationLanding | null>(null), [error, setError] = useState(''), [retry, setRetry] = useState(0), [busy, setBusy] = useState(false);
  const [joined, setJoined] = useState<{ username: string; number: number } | null>(null);
  const locked = useRef(false), mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => { let alive = true; setData(null); setError(''); api.getInvitationLanding(code).then(result => { if (alive) setData(result); }).catch(cause => { if (alive) setError(cause instanceof Error ? cause.message : 'This invitation is unavailable.'); }); return () => { alive = false; }; }, [code, retry]);
  useEffect(() => { if (closeRequest) closeRequest.current = () => { if (!locked.current) onClose(); }; return () => { if (closeRequest) closeRequest.current = null; }; }, [closeRequest, onClose]);
  const join = async () => {
    if (locked.current) return; locked.current = true; setBusy(true); setError('');
    try { const result = await api.joinInvitation(code); DeviceEventEmitter.emit('profile:refresh'); if (mounted.current) setJoined(result); }
    catch (cause) { if (mounted.current) setError(cause instanceof Error ? cause.message : 'Could not join. Please retry.'); }
    finally { locked.current = false; if (mounted.current) setBusy(false); }
  };
  if (joined) return <View style={{ flex: 1, backgroundColor: colors.bg }}><PublicProfileScreen person={{ username: joined.username }} session={session} onClose={onClose} /><View pointerEvents="none" style={{ position: 'absolute', bottom: 40, alignSelf: 'center', padding: 16, borderRadius: 20, backgroundColor: colors.surface }}><Text accessibilityRole="alert" style={{ color: colors.blue }}>You’re fan #{joined.number.toLocaleString()}</Text></View></View>;
  const first = data?.inviter.name?.trim().split(/\s+/)[0] || data?.inviter.username;
  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}><Pressable accessibilityRole="button" accessibilityLabel="Close invitation" disabled={busy} onPress={onClose} style={{ padding: 20 }}><Text style={{ color: colors.blue }}>Close</Text></Pressable>
    {!data && !error ? <ActivityIndicator color={colors.blue} /> : null}
    <ScrollView contentContainerStyle={{ padding: 24, alignItems: 'center', gap: 22 }}>
      {data ? <><Avatar user={data.inviter} size={88} /><Text style={{ color: colors.muted }}>{first?.toUpperCase()} INVITED YOU</Text><Text style={{ color: colors.text, fontSize: 30, fontWeight: '800', textAlign: 'center' }}>Step into {first}’s World</Text><Text style={{ color: colors.muted }}>{data.joinedCount.toLocaleString()} joined through {first}</Text><View style={{ flexDirection: 'row', gap: 12 }}>{data.previews.map(item => <View key={item.id}>{item.resourceType === 'video' ? <InvitationVideo uri={resolveMediaUrl(item.coverUrl)} /> : <Image source={{ uri: resolveMediaUrl(item.coverUrl) }} style={{ width: 145, height: 190, borderRadius: 18 }} />}<Text numberOfLines={2} style={{ width: 145, color: colors.text, marginTop: 8 }}>{item.title}</Text></View>)}</View><Text style={{ color: colors.text }}>✓ The first chapter of everything — free</Text><Text style={{ color: colors.text }}>★ One of {first}’s first fans · #{data.fanNumber.toLocaleString()}</Text><Text style={{ color: colors.faint }}>Only you see your fan number.</Text></> : null}
      {error ? <Text accessibilityRole="alert" style={{ color: colors.text }}>{error}</Text> : null}
      {!data && error ? <Pressable onPress={() => setRetry(value => value + 1)}><Text style={{ color: colors.blue }}>Retry</Text></Pressable> : null}
    </ScrollView>
    {data ? <View style={{ padding: 24, gap: 12 }}><Pressable accessibilityRole="button" accessibilityLabel="Join invitation" disabled={busy} onPress={() => void join()} style={{ backgroundColor: colors.blue, padding: 17, borderRadius: 24, alignItems: 'center' }}>{busy ? <ActivityIndicator color={colors.bg} /> : <Text style={{ color: colors.bg, fontWeight: '800' }}>Join {first}</Text>}</Pressable><Text style={{ color: colors.faint, textAlign: 'center' }}>Free. You can leave anytime.</Text></View> : null}
  </SafeAreaView>;
}
