import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Feather, Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { resolveMediaUrl } from '../../services/api';
import { colors } from '../../theme';
import type { ExperiencePublication, ProfileSeries, SeenMedia } from '../../types';
import { compact, relativeTime } from '../../utils/format';
import { SeenCard } from '../SeenCard';
import { ProfilePublicationCover } from './ProfilePublicationCover';
import { profileCoverMedia } from '../../utils/profileCover';

export const recordId = (item: { id?: string; _id?: string }) => String(item.id || item._id || '');
export const coverUrl = (item: { coverMedia?: SeenMedia; introMedia?: SeenMedia }) => item.coverMedia?.secureUrl || item.coverMedia?.url || item.introMedia?.secureUrl || item.introMedia?.url || '';
function CoinIcon({ size = 9 }: { size?: number }) {
  return <Image accessible={false} source={require('../../../assets/profile-coin.png')} resizeMode="contain" style={{ width: size, height: size }} />;
}
export function ProfileImage({ uri, style, contain = false }: { uri?: string; style?: StyleProp<ViewStyle>; contain?: boolean }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [uri]);
  return <View style={[s.image, style]}>{uri && !failed ? <Image onError={() => setFailed(true)} resizeMode={contain ? 'contain' : 'cover'} source={{ uri: resolveMediaUrl(uri) }} style={StyleSheet.absoluteFill} /> : <Feather name="image" color={colors.faint} size={20} />}</View>;
}
export function IconButton({ icon, label, onPress, size = 16, color = colors.faint, style, disabled = false }: { icon: keyof typeof Feather.glyphMap; label: string; onPress: () => void; size?: number; color?: string; style?: StyleProp<ViewStyle>; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} hitSlop={10} onPress={onPress} style={[s.icon, style]}><Feather name={icon} color={color} size={size} /></Pressable>;
}
export function SectionHeading({ title, children }: { title: string; children?: React.ReactNode }) {
  return <View style={[s.heading, title === 'Dream' && { marginTop: 20, marginBottom: 6 }, title === 'Wall' && { marginTop: 22, marginBottom: 4 }, title === 'Photos' && { marginTop: 22 }]}><Text style={[s.title, title === 'Dream' && { flex: 0 }]}>{title}</Text>{children}</View>;
}
export function ExperiencePreview({ item, onPress }: { item: ExperiencePublication; onPress: () => void }) {
  if (item.kind === 'SEEN' && item.status !== 'DRAFT') return <SeenCard item={item} onOpen={onPress} />;
  const paid = item.pricing?.mode === 'ONE_TIME';
  const publishedDate = relativeTime(item.publishedAt);
  return <Pressable accessibilityRole="button" accessibilityLabel={`Open ${item.title || 'experience'}`} onPress={onPress} style={s.experience}>
    <ProfilePublicationCover media={profileCoverMedia(item)} ownerPublicationId={item.status === 'DRAFT' ? recordId(item) : undefined} style={s.cover} />
    <View style={s.copy}><Text numberOfLines={2} style={s.experienceTitle}>{item.title || 'Untitled experience'}</Text><Text style={s.metadata}>{item.chapterCount ?? item.chapters?.length ?? 0} chapters{item.category ? ` · ${item.category}` : ''}{item.updatedAt ? ` · upd ${relativeTime(item.updatedAt)}` : ''}</Text>
      <View style={s.priceRow}><View style={[s.price, { flexDirection: 'row', gap: 2, alignItems: 'center' }]}>{paid ? <CoinIcon /> : null}<Text style={s.priceText}>{paid ? `${compact(item.pricing?.starsAmount || 0)} · one-time` : 'Free'}</Text></View>{item.ownerCount !== undefined && item.ownerCount > 0 ? <Text style={s.metadata}>{compact(item.ownerCount)} own it</Text> : null}</View>
    </View>
  </Pressable>;
}
export function ContentTile({ item, series, label, count, onPress, width, overlayTitle = false }: { item?: ExperiencePublication; series?: ProfileSeries; label?: string; count?: number; onPress: () => void; width: number; overlayTitle?: boolean }) {
  const title = label || series?.name || item?.title || 'Untitled Seen';
  const chapters = item?.chapterCount ?? item?.chapters?.length;
  const paid = item?.pricing?.mode === 'ONE_TIME';
  return <Pressable accessibilityRole="button" accessibilityLabel={`Open ${title}`} onPress={onPress} style={{ width }}>
    <View style={[s.tile, { width, height: width * 1.25 }]}><ProfilePublicationCover media={profileCoverMedia(series || item)} ownerPublicationId={item?.status === 'DRAFT' ? recordId(item) : undefined} style={StyleSheet.absoluteFill} />
      {series || label ? <Text style={s.seriesBadge}>{series ? overlayTitle ? 'SERIES' : `Series · ${series.seenCount || 0}` : label}</Text> : null}
      {item?.isPinned ? <View style={[s.pin, { right: undefined, left: 5 }]}><Ionicons name="pin" color={colors.blue} size={10} /></View> : null}
      {overlayTitle ? <><LinearGradient pointerEvents="none" colors={['transparent', 'rgba(0,0,0,.85)']} style={{ position: 'absolute', left: 0, right: 0, bottom: paid ? 24 : 0, height: 70 }} /><Text numberOfLines={2} style={{ position: 'absolute', left: 7, right: 7, bottom: paid ? 29 : 8, color: '#fff', fontSize: 11, lineHeight: 13, fontWeight: '700' }}>{title}</Text></> : null}
      {chapters ? <Text style={[s.countBadge, overlayTitle ? { top: 6, bottom: undefined, right: undefined, left: 6 } : { top: undefined, bottom: paid ? 28 : 5 }]}>{String(chapters).padStart(2, '0')}</Text> : null}
      {count !== undefined ? <Text style={s.countBadge}>{count}</Text> : null}
      {paid ? <View style={s.paidStrip}><Feather name="lock" size={9} color="#09111A" /><Text style={s.paidText}>PAID · {compact(item?.pricing?.starsAmount || 0)}</Text></View> : null}
    </View>{!overlayTitle ? <Text numberOfLines={2} style={s.tileTitle}>{title}</Text> : null}
  </Pressable>;
}

export function WorldPreview({ world, capacity, residents, price, onPress }: { world: ExperiencePublication; capacity?: number | null; residents?: number; price?: number | null; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={`Open world ${world.title}`} onPress={onPress} style={s.ownerWorld}>
    <View style={s.ownerPlanet}><LinearGradient colors={['#D6EAFF', '#79B1EB', '#315785']} style={s.ownerPlanetBall} /><View style={s.ownerPlanetRing} /></View>
    <View style={{ flex: 1, minWidth: 0 }}><Text style={s.ownerWorldTitle}>Your World</Text><Text numberOfLines={1} style={s.ownerWorldName}>{world.title}</Text><View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 5 }}><Text style={s.worldMeta}>{residents !== undefined ? `${compact(residents)} members` : 'Members unavailable'}{world.pricing?.mode === 'FREE' ? ' · Free' : price != null ? ' · ' : ''}</Text>{world.pricing?.mode !== 'FREE' && price != null ? <><CoinIcon size={9} /><Text style={s.worldMeta}>{compact(price)} a month</Text></> : null}</View>{capacity != null ? <Text style={s.worldMeta}>{capacity.toLocaleString()} seats</Text> : null}</View><Feather name="chevron-right" size={12} color={colors.faint} />
  </Pressable>;
}

export function WorldCreationEntry({ onPress }: { onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel="Open your world" onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 13, paddingHorizontal: 2, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,.05)', opacity: .8 }}><View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,.3)', alignItems: 'center', justifyContent: 'center' }}><Feather name="plus" size={12} color={colors.muted} /></View><Text style={{ flex: 1, color: colors.muted, fontSize: 13, fontWeight: '700' }}>Open your world</Text><Feather name="chevron-right" size={12} color={colors.faint} /></Pressable>;
}
const s = StyleSheet.create({
  paidStrip: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 25, backgroundColor: colors.blue, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 }, paidText: { fontSize: 9, fontWeight: '800', color: '#09111A', letterSpacing: .5 }, ownerWorld: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 15, borderWidth: 1, borderColor: '#2B3947', backgroundColor: '#121619', borderRadius: 18, padding: 14 }, ownerPlanet: { width: 38, height: 44, alignItems: 'center', justifyContent: 'center' }, ownerPlanetBall: { width: 28, height: 28, borderRadius: 14 }, ownerPlanetRing: { position: 'absolute', width: 43, height: 8, borderRadius: 24, borderWidth: 1, borderColor: '#7999BD', transform: [{ rotate: '-15deg' }] }, ownerWorldTitle: { color: colors.text, fontSize: 13, fontWeight: '700' }, ownerWorldName: { color: colors.muted, fontSize: 12, marginTop: 5 },
  image: { backgroundColor: colors.surface2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, icon: { alignItems: 'center', justifyContent: 'center', width: 24, height: 24 }, heading: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 24, marginBottom: 10 }, title: { color: colors.text, fontSize: 14.5, fontWeight: '700', letterSpacing: -.2, flex: 1 },
  experience: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginTop: 3, marginBottom: 13 }, cover: { width: 118, aspectRatio: 1.6, borderRadius: 12 }, copy: { flex: 1, minWidth: 0 }, experienceTitle: { color: colors.text, fontSize: 13.5, lineHeight: 17.55, fontWeight: '700' }, metadata: { fontSize: 10, lineHeight: 14, color: colors.faint, marginTop: 3 }, priceRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 7 }, price: { borderRadius: 999, paddingHorizontal: 11, paddingVertical: 4, backgroundColor: 'rgba(156,203,255,.1)', borderColor: 'rgba(156,203,255,.3)', borderWidth: 1 }, priceText: { fontSize: 10.5, fontWeight: '700', color: colors.blue },
  tile: { aspectRatio: .8, borderRadius: 10, overflow: 'hidden', backgroundColor: colors.surface2 }, tileTitle: { marginTop: 7, color: colors.text, fontSize: 11, lineHeight: 14, fontWeight: '700' }, seriesBadge: { position: 'absolute', top: 7, left: 7, fontSize: 8.5, fontWeight: '800', letterSpacing: .8, backgroundColor: 'rgba(10,13,18,.7)', color: '#BFE3FF', paddingVertical: 3, paddingHorizontal: 8, borderRadius: 999 }, chapterBadge: { position: 'absolute', left: 6, top: 6, flexDirection: 'row', alignItems: 'center', gap: 3, borderRadius: 999, backgroundColor: 'rgba(10,13,18,.7)', paddingVertical: 2.5, paddingHorizontal: 7 }, badgeText: { color: colors.text, fontSize: 9, fontWeight: '800' }, countBadge: { position: 'absolute', top: 7, right: 7, minWidth: 18, height: 18, paddingHorizontal: 5, textAlign: 'center', lineHeight: 18, borderRadius: 9, backgroundColor: 'rgba(255,255,255,.14)', color: colors.text, fontSize: 10, fontWeight: '800' }, pin: { position: 'absolute', right: 7, top: 7, width: 20, height: 20, borderRadius: 10, backgroundColor: 'rgba(10,13,18,.7)', alignItems: 'center', justifyContent: 'center' },
  world: { height: 150, marginTop: 4, borderWidth: 1, borderColor: colors.line, borderRadius: 22, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, star: { position: 'absolute', width: 2.5, height: 2.5, borderRadius: 2, backgroundColor: 'rgba(255,255,255,.5)' }, worldCopy: { alignItems: 'center', width: '80%', transform: [{ translateY: -6 }] }, worldArt: { width: 58, height: 58, backgroundColor: 'transparent', shadowColor: colors.blue, shadowOpacity: .55, shadowRadius: 20 }, planet: { fontSize: 44, textAlign: 'center' }, face: { position: 'absolute', top: -12, left: 15, fontSize: 23 }, worldTitle: { textShadowColor: '#000', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 6, color: colors.text, fontSize: 11, fontWeight: '700', textAlign: 'center', marginTop: 7 }, capacity: { color: 'rgba(255,255,255,.42)', fontSize: 6, fontWeight: '600', letterSpacing: 2, marginTop: 4 }, worldMeta: { color: colors.faint, fontSize: 9, textAlign: 'center', marginTop: 2 },
});
