import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Image, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { VideoView, useVideoPlayer } from 'expo-video';
import { useScreenActive } from '../RetainedTabs';
import { Feather } from '@expo/vector-icons';
import { api, resolveMediaUrl } from '../../services/api';
import type { SeenMedia } from '../../types';
import { colors } from '../../theme';
import { isProfileVideo, profileCoverMedia, profileCoverSources } from '../../utils/profileCover';

// A prepared, paused video renders its first frame without autoplay or audio.
function VideoCoverFrame({ uri, onError }: { uri: string; onError: () => void }) {
  const player = useVideoPlayer(uri, video => { video.muted = true; video.volume = 0; });
  const failure = useRef(onError); failure.current = onError;
  useEffect(() => {
    player.muted = true; player.volume = 0; player.pause();
    const listener = player.addListener('statusChange', event => { if (event.status === 'error') failure.current(); });
    if (player.status === 'error') failure.current();
    return () => listener.remove();
  }, [player]);
  return <VideoView player={player} surfaceType="textureView" contentFit="cover" nativeControls={false} style={StyleSheet.absoluteFill} />;
}

export function ProfilePublicationCover({ media, style, ownerPublicationId }: { media?: SeenMedia; style?: StyleProp<ViewStyle>; ownerPublicationId?: string }) {
  const screenActive = useScreenActive();
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  useEffect(() => { const sub = AppState.addEventListener('change', value => setForeground(value === 'active')); return () => sub.remove(); }, []);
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
  const [attempt, setAttempt] = useState(0);
  const [failedPoster, setFailedPoster] = useState('');
  useEffect(() => setAttempt(0), [sourceKey]);
  const uri = sources[attempt], video = isProfileVideo(resolvedMedia);
  // Preserve backend-signed URLs: authenticated video URLs cannot be
  // converted into signed image URLs by changing their extension on the client.
  const poster = resolvedMedia?.thumbnailUrl || resolvedMedia?.posterUrl;
  const posterUri = video && poster && failedPoster !== resolveMediaUrl(poster) ? resolveMediaUrl(poster) : '';
  return <View style={[s.cover, style]}>{resolving ? <ActivityIndicator size="small" color={colors.blue} /> : posterUri ? <Image source={{ uri: posterUri }} resizeMode="cover" onError={() => setFailedPoster(posterUri)} style={StyleSheet.absoluteFill} /> : video && uri && screenActive && foreground ? <VideoCoverFrame key={uri} uri={resolveMediaUrl(uri)} onError={() => setAttempt(value => value + 1)} /> : video ? <Feather name="video" size={20} color={colors.faint} /> : uri ? <Image key={uri} source={{ uri: resolveMediaUrl(uri) }} resizeMode="cover" onError={() => setAttempt(value => value + 1)} style={StyleSheet.absoluteFill} /> : <Feather name={video ? 'video' : 'image'} size={20} color={colors.faint} />}</View>;
}
const s = StyleSheet.create({ cover: { overflow: 'hidden', backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' } });
