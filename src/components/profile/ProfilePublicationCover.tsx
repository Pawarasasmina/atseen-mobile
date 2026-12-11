import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { api, resolveMediaUrl } from '../../services/api';
import type { SeenMedia } from '../../types';
import { colors } from '../../theme';
import { isProfileVideo, profileCoverMedia, profileCoverSources } from '../../utils/profileCover';

// Grid thumbnails never own native video players. Use signed backend posters,
// or a static video marker; playback belongs to the opened reader/viewer.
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
  const [attempt, setAttempt] = useState(0);
  const [failedPoster, setFailedPoster] = useState('');
  useEffect(() => setAttempt(0), [sourceKey]);
  const uri = sources[attempt], video = isProfileVideo(resolvedMedia);
  // Use backend-supplied poster URLs only: authenticated video URLs cannot be
  // converted into signed image URLs by changing their extension on the client.
  const poster = resolvedMedia?.thumbnailUrl || resolvedMedia?.posterUrl;
  const posterUri = video && poster && failedPoster !== resolveMediaUrl(poster) ? resolveMediaUrl(poster) : '';
  return <View style={[s.cover, style]}>{resolving ? <ActivityIndicator size="small" color={colors.blue} /> : posterUri ? <Image source={{ uri: posterUri }} resizeMode="cover" onError={() => setFailedPoster(posterUri)} style={StyleSheet.absoluteFill} /> : video ? <Feather name="video" size={20} color={colors.faint} /> : uri ? <Image key={uri} source={{ uri: resolveMediaUrl(uri) }} resizeMode="cover" onError={() => setAttempt(value => value + 1)} style={StyleSheet.absoluteFill} /> : <Feather name={video ? 'video' : 'image'} size={20} color={colors.faint} />}</View>;
}
const s = StyleSheet.create({ cover: { overflow: 'hidden', backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' } });
