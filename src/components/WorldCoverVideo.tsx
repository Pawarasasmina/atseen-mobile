import { useEffect, useState } from 'react';
import { AppState, Pressable, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useScreenActive } from './RetainedTabs';

export function WorldCoverVideo({ uri, hero = false, paused = false }: { uri: string; hero?: boolean; paused?: boolean }) {
  const active = useScreenActive();
  const [foreground, setForeground] = useState(AppState.currentState !== 'background' && AppState.currentState !== 'inactive');
  const [muted, setMuted] = useState(true);
  const player = useVideoPlayer(uri, value => { value.loop = true; value.muted = true; });
  useEffect(() => {
    const listener = AppState.addEventListener('change', state => { if (state !== 'active') player.pause(); setForeground(state === 'active'); });
    return () => listener.remove();
  }, [player]);
  useEffect(() => {
    const sync = () => { if (active && foreground && !paused) player.play(); else player.pause(); };
    sync();
    const listener = player.addListener('statusChange', ({ status }) => { if (status === 'readyToPlay') sync(); });
    return () => listener.remove();
  }, [active, foreground, paused, player]);
  useEffect(() => { player.muted = muted; }, [muted, player]);
  return <>
    <VideoView pointerEvents={hero ? 'none' : 'auto'} player={player} style={StyleSheet.absoluteFill} contentFit="cover" surfaceType="textureView" nativeControls={!hero} />
    {hero ? <Pressable accessibilityRole="button" accessibilityLabel={muted ? 'Unmute World video' : 'Mute World video'} accessibilityState={{ selected: !muted }} hitSlop={8} onPress={() => setMuted(value => !value)} style={s.mute}><Feather name={muted ? 'volume-x' : 'volume-2'} size={16} color="#FFFFFF" /></Pressable> : null}
  </>;
}

const s = StyleSheet.create({ mute: { position: 'absolute', right: 12, bottom: 18, zIndex: 10, elevation: 10, width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(6,8,11,.45)', alignItems: 'center', justifyContent: 'center' } });
