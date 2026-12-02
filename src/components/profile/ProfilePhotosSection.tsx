import { useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Feather } from '@expo/vector-icons';
import type { ProfilePhoto, UnifiedProfile } from '../../types';
import { profilePhotos, photoUrl } from '../../utils/profilePhotos';
import { colors } from '../../theme';
import { ProfileImage, SectionHeading } from './ProfilePrimitives';
import { PhotoCropSheet } from './PhotoCropSheet';
import { ProfilePhotosViewer } from './ProfilePhotosViewer';

export function ProfilePhotosSection({ photos, profile, onAdded, onRemoved, onOpenProfile }: { photos: ProfilePhoto[]; profile: UnifiedProfile['profile']; onAdded: (photo: ProfilePhoto) => void; onRemoved: (id: string) => void; onOpenProfile: (username: string) => void }) {
  const [selection, setSelection] = useState<{ uri: string; width: number; height: number } | null>(null), [activeId, setActiveId] = useState(''), [error, setError] = useState('');
  const locked = useRef(false), reveal = useRef(false), list = useRef<FlatList<ProfilePhoto>>(null);
  const items = useMemo(() => profilePhotos(photos), [photos]);
  const pick = async () => {
    if (locked.current) return; locked.current = true; setError('');
    try {
      if (!(await ImagePicker.requestMediaLibraryPermissionsAsync()).granted) throw new Error('Allow photo access to add a profile photo.');
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: false, quality: 1 });
      if (result.canceled || !result.assets[0]) return;
      const asset = result.assets[0];
      if (!asset.width || !asset.height || asset.type === 'video') throw new Error('Choose a photo. Videos go in a Seen or a story.');
      setSelection({ uri: asset.uri, width: asset.width, height: asset.height });
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not open your photo library. Please retry.'); }
    finally { locked.current = false; }
  };
  return <><SectionHeading title="Photos" /><FlatList ref={list} horizontal data={items} keyExtractor={item => String(item.id)} showsHorizontalScrollIndicator={false} contentContainerStyle={s.strip} snapToInterval={93} decelerationRate="fast" initialNumToRender={5} windowSize={3} removeClippedSubviews={false} onContentSizeChange={() => { if (reveal.current) { reveal.current = false; list.current?.scrollToOffset({ offset: 0, animated: true }); } }}
    ListHeaderComponent={<Pressable accessibilityRole="button" accessibilityLabel="Add photo" onPress={() => void pick()} style={s.add}><Feather name="plus" size={20} color={colors.faint} /></Pressable>}
    renderItem={({ item, index }) => <Pressable accessibilityRole="button" accessibilityLabel={`Open photo ${index + 1}`} onPress={() => setActiveId(String(item.id))} style={s.tile}><ProfileImage uri={item.thumbnailUrl || photoUrl(item)} style={StyleSheet.absoluteFill} /></Pressable>} />
    {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
    {selection ? <PhotoCropSheet selection={selection} onClose={() => setSelection(null)} onAdded={photo => { reveal.current = true; onAdded(photo); AccessibilityInfo.announceForAccessibility('Photo added'); }} /> : null}
    {activeId ? <ProfilePhotosViewer items={items} initialId={activeId} profile={profile} onClose={() => setActiveId('')} onRemove={onRemoved} onOpenProfile={onOpenProfile} /> : null}
  </>;
}
const s = StyleSheet.create({ strip: { gap: 7, paddingTop: 0, paddingBottom: 2 }, tile: { width: 86, height: 107.5, borderRadius: 12, overflow: 'hidden', backgroundColor: '#12161C' }, add: { width: 86, height: 107.5, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,.18)', alignItems: 'center', justifyContent: 'center' }, error: { color: colors.danger, fontSize: 12, lineHeight: 18, paddingVertical: 10 } });
