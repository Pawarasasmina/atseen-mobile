import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useVideoPlayer, VideoView } from 'expo-video';

export function OnboardingVideo({ source, playing }: { source: number | string; playing: boolean }) {
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const player = useVideoPlayer(source, video => {
    video.loop = true;
    video.muted = true;
    video.audioMixingMode = 'mixWithOthers';
  });
  useEffect(() => {
    setFailed(player.status === 'error');
    const subscription = player.addListener('statusChange', event => setFailed(event.status === 'error'));
    return () => subscription.remove();
  }, [player]);
  useEffect(() => { if (playing) player.play(); else player.pause(); }, [player, playing, retry]);
  return <View style={StyleSheet.absoluteFill}>
    <VideoView pointerEvents="none" accessible={false} player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false}
      surfaceType="textureView" allowsPictureInPicture={false} />
    {failed && <Pressable accessibilityLabel="Retry introduction video" style={s.error} onPress={() => {
      void player.replaceAsync(source).then(() => { setFailed(false); setRetry(value => value + 1); }).catch(() => setFailed(true));
    }}><Feather name="refresh-cw" size={24} color="#FFF" /><Text style={s.text}>Tap to retry video</Text></Pressable>}
  </View>;
}
const s = StyleSheet.create({ error: { ...StyleSheet.absoluteFill, justifyContent: 'center', alignItems: 'center', gap: 10, backgroundColor: '#182330' }, text: { color: '#FFF', fontSize: 12 } });
