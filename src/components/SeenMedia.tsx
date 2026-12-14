import { SeenEye } from './SeenEye';
import { useScreenActive } from './RetainedTabs';
import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { VideoView, useVideoPlayer } from 'expo-video';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Ionicons } from '@expo/vector-icons';
import { resolveMediaUrl } from '../services/api';
import { audioSourceUri } from '../utils/audioSource';
import { colors } from '../theme';
import { isSeenVideo, seenDuration, seenMediaSource } from '../utils/seenPresentation';
import type { SeenMedia as Media } from '../types';

function SeenVideo({ uri, active, cover, duration, onComplete }: { uri: string; active: boolean; cover: boolean; duration?: number; onComplete?: (durationMs: number, watchedMs?: number) => void }) {
  const [muted, setMuted] = useState(cover);
  const player = useVideoPlayer(uri, (video) => { video.loop = cover; video.muted = cover; });
  const watchedSeconds = useRef(new Set<number>());
  useEffect(() => { player.muted = muted; }, [muted, player]);
  useEffect(() => { if (active && cover) player.play(); else player.pause(); }, [active, cover, player]);
  useEffect(() => {
    if (!onComplete || !active) return;
    player.timeUpdateEventInterval = .5;
    const time = player.addListener('timeUpdate', event => { if (player.playing) watchedSeconds.current.add(Math.floor(event.currentTime)); });
    const end = player.addListener('playToEnd', () => onComplete(Math.round(player.duration * 1000), watchedSeconds.current.size * 1000));
    return () => { time.remove(); end.remove(); };
  }, [player, active, onComplete]);
  return <View style={StyleSheet.absoluteFill}>
    <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={!cover} />
    {cover ? <><Pressable accessibilityLabel={muted ? 'Unmute cover video' : 'Mute cover video'} accessibilityState={{ selected: !muted }} onPress={() => setMuted(!muted)} style={s.sound}><Ionicons name={muted ? 'volume-mute' : 'volume-high'} size={14} color="#fff" /></Pressable>{duration ? <View style={s.duration}><Ionicons name="play" size={8} color="#fff" /><Text style={s.durationText}>{seenDuration(duration)}</Text></View> : null}</> : null}
  </View>;
}

export function SeenMedia({ media, active = true, cover = false, onComplete }: { media?: Media; active?: boolean; cover?: boolean; onComplete?: (durationMs: number, watchedMs?: number) => void }) {
  const screenActive = useScreenActive(); active = active && screenActive;
  const uri = resolveMediaUrl(seenMediaSource(media));
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [uri]);
  if (!uri || failed) return <View style={[StyleSheet.absoluteFill, s.fallback]}><SeenEye color={colors.blue} size={30} /></View>;
  // Do not allocate a native video player for every offscreen chapter in a feed.
  if (isSeenVideo(media)) return active ? <SeenVideo key={uri} uri={uri} active={active} cover={cover} duration={media?.durationSeconds || media?.duration} onComplete={onComplete} /> : <View style={[StyleSheet.absoluteFill, s.fallback]}><Ionicons name="play-circle-outline" color={colors.blue} size={30} /></View>;
  return <Image accessibilityLabel="Seen cover" onError={() => setFailed(true)} source={{ uri }} resizeMode="cover" style={StyleSheet.absoluteFill} />;
}

export function SeenAudio({ uri, active }: { uri: string; active: boolean }) {
  const screenActive = useScreenActive(); active = active && screenActive;
  const player = useAudioPlayer(active ? { uri: audioSourceUri(uri, resolveMediaUrl) } : null);
  const status = useAudioPlayerStatus(player);
  useEffect(() => { if (!active) player.pause(); }, [active, player]);
  const [playbackError, setPlaybackError] = useState('');
  const starting = useRef(false);
  useEffect(() => setPlaybackError(''), [uri]);
  const toggle = async () => {
    if (!active || starting.current) return;
    if (status.playing) { player.pause(); return; }
    starting.current = true; setPlaybackError('');
    try {
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true, shouldRouteThroughEarpiece: false });
      player.muted = false; player.volume = 1;
      if (status.didJustFinish || (status.duration > 0 && status.currentTime >= status.duration)) await player.seekTo(0);
      player.play();
    } catch { setPlaybackError('Could not play voice note. Tap to retry.'); }
    finally { starting.current = false; }
  };
  return <Pressable accessibilityLabel={status.playing ? 'Pause chapter audio' : 'Play chapter audio'} disabled={!active} onPress={() => void toggle()} style={s.audio}><Ionicons name={status.playing ? 'pause-circle' : 'play-circle'} color={colors.blue} size={34} /><Text accessibilityLiveRegion="polite" style={s.audioLabel}>{playbackError || 'Voice note'}</Text><Text style={s.audioTime}>{seenDuration(status.currentTime)} / {seenDuration(status.duration)}</Text></Pressable>;
}
const s = StyleSheet.create({
  fallback: { backgroundColor: '#18212C', alignItems: 'center', justifyContent: 'center' },
  sound: { position: 'absolute', bottom: 9, left: 9, width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(10,12,15,.6)', alignItems: 'center', justifyContent: 'center' },
  duration: { position: 'absolute', bottom: 7, right: 7, borderRadius: 20, backgroundColor: 'rgba(10,12,15,.65)', paddingHorizontal: 6, paddingVertical: 3, flexDirection: 'row', alignItems: 'center', gap: 2 },
  durationText: { color: '#fff', fontSize: 9, fontWeight: '800' },
  audio: { borderWidth: 1, borderColor: colors.line, borderRadius: 14, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 15 },
  audioLabel: { color: colors.text, flex: 1, fontSize: 13 }, audioTime: { color: colors.faint, fontSize: 11 },
});
