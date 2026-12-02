import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, AppState, Image, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { VideoView, useVideoPlayer } from 'expo-video';
import { Feather } from '@expo/vector-icons';
import { api, resolveMediaUrl } from '../../services/api';
import type { SeenMedia } from '../../types';
import { colors } from '../../theme';
import { isProfileVideo, profileCoverMedia, profileCoverSources } from '../../utils/profileCover';

function VideoCover({ uri, play, onError }: { uri: string; play: boolean; onError: () => void }) {
  const [loading, setLoading] = useState(true);
  const playback = useRef(play); playback.current = play;
  const fail = useRef(onError); fail.current = onError;
  const player = useVideoPlayer(resolveMediaUrl(uri), video => { video.muted = true; video.loop = true; video.timeUpdateEventInterval = .25; });
  useEffect(() => {
    const status = player.addListener('statusChange', ({ status }) => {
      setLoading(status === 'loading');
      if (status === 'error') fail.current();
      if (status === 'readyToPlay') { if (playback.current) player.play(); else { player.currentTime = Math.min(1, player.duration || 1); player.pause(); } }
    });
    const time = player.addListener('timeUpdate', ({ currentTime }) => { if (playback.current && currentTime >= 6) player.currentTime = 0; });
    return () => { status.remove(); time.remove(); };
  }, [player]);
  useEffect(() => { if (play) player.play(); else player.pause(); }, [play, player]);
  return <><View pointerEvents="none" style={StyleSheet.absoluteFill}><VideoView player={player} contentFit="cover" nativeControls={false} surfaceType="textureView" allowsVideoFrameAnalysis={false} style={StyleSheet.absoluteFill} /></View>{loading ? <ActivityIndicator size="small" color={colors.blue} /> : null}</>;
}

export function ProfilePublicationCover({ media, style, ownerPublicationId }: { media?: SeenMedia; style?: StyleProp<ViewStyle>; ownerPublicationId?: string }) {
  const [ownerCover, setOwnerCover] = useState<{ id: string; media?: SeenMedia } | null>(null);
  const [ownerFailed, setOwnerFailed] = useState('');
  useEffect(() => {
    if (!ownerPublicationId) return;
    let alive = true; setOwnerFailed('');
    // The owner list is lightweight and contains raw storage URLs. Only the
    // detail response signs protected Cloudinary assets for actual delivery.
    api.getMyPublication(ownerPublicationId).then(result => { if (alive) setOwnerCover({ id: ownerPublicationId, media: profileCoverMedia(result.publication) }); }).catch(() => { if (alive) setOwnerFailed(ownerPublicationId); });
    return () => { alive = false; };
  }, [ownerPublicationId, media?.secureUrl]);
  const resolving = Boolean(ownerPublicationId && ownerCover?.id !== ownerPublicationId && ownerFailed !== ownerPublicationId);
  const resolvedMedia = ownerPublicationId && ownerCover?.id === ownerPublicationId ? ownerCover.media : media;
  const sources = profileCoverSources(resolvedMedia, Platform.OS), sourceKey = sources.join('\n');
  const [attempt, setAttempt] = useState(0), [foreground, setForeground] = useState(AppState.currentState === 'active'), [reduced, setReduced] = useState(true);
  useEffect(() => setAttempt(0), [sourceKey]);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then(value => { if (alive) setReduced(value); }).catch(() => {});
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced), app = AppState.addEventListener('change', state => setForeground(state === 'active'));
    return () => { alive = false; motion.remove(); app.remove(); };
  }, []);
  const uri = sources[attempt], video = isProfileVideo(resolvedMedia);
  // Use backend-supplied poster URLs only: authenticated video URLs cannot be
  // converted into signed image URLs by changing their extension on the client.
  const poster = resolvedMedia?.thumbnailUrl || resolvedMedia?.posterUrl;
  return <View style={[s.cover, style]}>{resolving ? <ActivityIndicator size="small" color={colors.blue} /> : uri ? video ? <VideoCover key={uri} uri={uri} play={foreground && !reduced} onError={() => setAttempt(value => value + 1)} /> : <Image key={uri} source={{ uri: resolveMediaUrl(uri) }} resizeMode="cover" onError={() => setAttempt(value => value + 1)} style={StyleSheet.absoluteFill} /> : poster && video ? <Image source={{ uri: resolveMediaUrl(poster) }} resizeMode="cover" style={StyleSheet.absoluteFill} /> : <Feather name={video ? 'video' : 'image'} size={20} color={colors.faint} />}</View>;
}
const s = StyleSheet.create({ cover: { overflow: 'hidden', backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' } });
