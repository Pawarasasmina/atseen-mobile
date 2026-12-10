import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated, Image, Modal, Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { api, WEB_BASE_URL } from '../../services/api';
import type { Dream } from '../../types';
import { colors } from '../../theme';
import { compact } from '../../utils/format';
import { dreamProgress } from '../../utils/ownProfile';
import { dreamShareUrl, dreamSupporters } from '../../utils/dreamPresentation';
import { Avatar } from '../Avatar';
import { ProfileImage, SectionHeading } from './ProfilePrimitives';

export function DreamCover({ dream }: { dream?: Dream | null }) {
  if (dream?.photo?.url && /^(file|content|data|blob):/i.test(dream.photo.url)) return <Image source={{ uri: dream.photo.url }} resizeMode="cover" style={StyleSheet.absoluteFill} />;
  return dream?.photo?.url ? <ProfileImage uri={dream.photo.url} style={StyleSheet.absoluteFill} /> : <LinearGradient colors={['#3C6683', '#172036']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.coverFallback}><Feather name="star" size={23} color="#D5EBFF" /></LinearGradient>;
}

export function OwnerDreamSection({ dream, username, onEdit, onChanged, onRefresh }: { dream?: Dream | null; username: string; onEdit: () => void; onChanged: (dream: Dream | null) => void; onRefresh: () => Promise<void> }) {
  const insets = useSafeAreaInsets();
  const [sheet, setSheet] = useState<'menu' | 'complete' | 'delete' | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const locked = useRef(false), alive = useRef(true);
  const confirmation = useRef<Dream | null>(null);
  const [reduceMotion, setReduceMotion] = useState(true);
  const fill = useRef(new Animated.Value(0)).current;
  const progress = dream ? dreamProgress(dream) : null;
  const complete = dream?.status === 'COMPLETED', active = dream?.status === 'ACTIVE';
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    let current = true;
    AccessibilityInfo.isReduceMotionEnabled().then(value => { if (current) setReduceMotion(value); });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { current = false; subscription.remove(); };
  }, []);
  useEffect(() => { const animation = Animated.timing(fill, { toValue: progress || 0, duration: reduceMotion ? 0 : 1000, useNativeDriver: false }); animation.start(); return () => animation.stop(); }, [fill, progress, reduceMotion]);
  const close = () => { if (!locked.current) { setSheet(null); setError(''); } };
  const share = async () => {
    if (!dream || locked.current) return;
    locked.current = true; setBusy(true); setError('');
    try {
      const url = dreamShareUrl(WEB_BASE_URL, username);
      await Share.share({ title: dream.title || 'My Dream', message: `${dream.title || 'My Dream'}\n${dream.reason || ''}${Platform.OS === 'ios' ? '' : `\n${url}`}`, ...(Platform.OS === 'ios' ? { url } : {}) });
      if (alive.current) setSheet(null);
    } catch (reason) { if (alive.current) setError(reason instanceof Error ? reason.message : 'Could not share Dream. Please retry.'); }
    finally { locked.current = false; if (alive.current) setBusy(false); }
  };
  const changeStatus = async () => {
    if (!dream?.id || !active || locked.current || (sheet !== 'complete' && sheet !== 'delete')) return;
    const target = confirmation.current;
    if (!target?.id || target.id !== dream.id || target.version !== dream.version) { setSheet('menu'); setError('Dream changed. Please choose the action again.'); return; }
    const action = sheet;
    locked.current = true; setBusy(true); setError('');
    try {
      const result = action === 'complete' ? await api.completeDream(target.id, target.version) : await api.removeDream(target.id, target.version);
      if (alive.current) {
        onChanged(action === 'delete' ? null : { ...dream, ...result.dream, photo: dream.photo, supporters: dream.supporters, supporterCount: dream.supporterCount, cameTrueCount: (dream.cameTrueCount || 0) + 1 });
        setSheet(null); AccessibilityInfo.announceForAccessibility(action === 'complete' ? 'Dream came true' : 'Dream deleted');
      }
      await onRefresh();
    } catch (reason) {
      if (alive.current) { setSheet('menu'); setError(reason instanceof Error ? reason.message : 'Could not update Dream. Please retry.'); }
      // A concurrent gift/edit may have changed the optimistic version.
      await onRefresh();
    } finally { locked.current = false; if (alive.current) setBusy(false); }
  };
  if (!dream) return <Pressable accessibilityRole="button" accessibilityLabel="Create Dream" onPress={onEdit} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 18, marginTop: 10, marginBottom: 12 }}><Text style={{ fontSize: 14 }}>{'\u2728'}</Text><Text style={{ flex: 1, color: colors.muted, fontSize: 13 }}>Dream</Text><Text style={{ color: colors.blue, fontSize: 12, fontWeight: '700' }}>{'Create \u203a'}</Text></Pressable>;
  return <><SectionHeading title="Dream">{dream?.cameTrueCount ? <View style={s.achievement}><Text style={s.achievementText}>{dream.cameTrueCount} CAME TRUE</Text></View> : null}</SectionHeading>
    {dream ? <View style={s.card}><Pressable accessibilityRole="button" accessibilityLabel={`Edit Dream: ${dream.title}`} onPress={onEdit} style={s.content}><View style={s.cover}><DreamCover dream={dream} /></View><View style={s.copy}><View style={s.titleRow}><Text numberOfLines={1} style={s.title}>{dream.title}</Text><Text style={[s.percent, complete && s.success, !complete && (progress || 0) >= 75 && s.nearGoal]}>{complete ? 'Came true' : progress === null ? '—' : `${progress}%`}</Text></View>{complete ? <Text style={s.people}>Thanks to {compact(dream.supporterCount || 0)} people</Text> : <><View accessibilityRole="progressbar" accessibilityLabel="Dream progress" accessibilityValue={{ min: 0, max: 100, now: progress ?? 0 }} style={s.track}><Animated.View style={{ height: '100%', width: fill.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }) }}><LinearGradient colors={['#6FA9E8', '#BFE3FF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} /></Animated.View></View><View style={s.supporters}><View style={s.faces}>{dreamSupporters(dream).map((person, index) => <View key={person.id || person._id || person.username} style={[s.face, index > 0 && { marginLeft: -4 }]}><Avatar size={15} user={person} /></View>)}</View><Text style={s.people}>{compact(dream.supporterCount || 0)} in this story</Text></View></>}</View></Pressable>{!complete ? <Pressable accessibilityRole="button" onPress={onEdit} hitSlop={8}><Text style={s.edit}>Edit ›</Text></Pressable> : null}<Pressable accessibilityRole="button" accessibilityLabel="Dream options" onPress={() => { setError(''); setSheet('menu'); }} hitSlop={10} style={s.more}><Feather name="more-horizontal" size={16} color={colors.faint} /></Pressable></View> : <Pressable accessibilityRole="button" onPress={onEdit} style={s.card}><View style={s.add}><Feather name="plus" size={16} color={colors.blue} /></View><View style={s.copy}><Text style={s.title}>Add a dream</Text><Text style={s.people}>People can help it happen</Text></View></Pressable>}
    {sheet && dream ? <Modal transparent animationType="slide" statusBarTranslucent onRequestClose={close}><View style={s.layer}><Pressable accessibilityRole="button" accessibilityLabel="Close Dream actions" onPress={close} style={s.scrim} /><View accessibilityViewIsModal style={[s.sheet, { paddingBottom: Math.max(26, insets.bottom + 12) }]}><View style={s.handle} />
      {sheet === 'menu' ? <><MenuRow icon="upload" title="Share" disabled={busy} onPress={() => void share()} /><MenuRow icon="edit-2" title="Edit" disabled={busy} onPress={() => { close(); onEdit(); }} />{active ? <MenuRow icon="check" title="Mark as done" iconColor="#6ECF97" disabled={busy} onPress={() => { confirmation.current = dream; setError(''); setSheet('complete'); }} /> : null}<MenuRow icon="trash-2" title="Delete" iconColor="#FF5264" danger disabled={busy || !active} onPress={() => { confirmation.current = dream; setError(''); setSheet('delete'); }} />{!active ? <Text style={s.hint}>Completed Dreams stay in your story.</Text> : null}</> : <><Text style={s.confirmTitle}>{sheet === 'complete' ? 'Mark as done?' : 'Delete the dream?'}</Text><Text style={s.confirmCopy}>{sheet === 'complete' ? 'Mark this Dream as completed? It will be shown as Came true on your profile.' : 'Supporters will see it’s gone.'}</Text><Pressable disabled={busy} accessibilityRole="button" onPress={() => void changeStatus()} style={[s.confirmButton, sheet === 'delete' && s.deleteButton]}><Text style={[s.confirmButtonText, sheet === 'delete' && s.danger]}>{sheet === 'complete' ? 'Mark as done' : 'Delete'}</Text></Pressable><Pressable disabled={busy} onPress={() => { setError(''); setSheet('menu'); }} style={s.cancel}><Text style={s.cancelText}>Cancel</Text></Pressable></>}
      {busy ? <ActivityIndicator color={colors.blue} style={{ marginVertical: 8 }} /> : null}{error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
    </View></View></Modal> : null}
  </>;
}
function MenuRow({ icon, title, onPress, disabled, danger, iconColor }: { icon: keyof typeof Feather.glyphMap; title: string; onPress: () => void; disabled?: boolean; danger?: boolean; iconColor?: string }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[s.menuRow, disabled && { opacity: .4 }]}><Feather name={icon} size={15} color={iconColor || '#CCD0D6'} /><Text style={[s.menuText, danger && s.danger]}>{title}</Text></Pressable>;
}
const s = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 16, backgroundColor: 'rgba(255,255,255,.03)' }, content: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 }, cover: { width: 44, height: 44, borderRadius: 12, overflow: 'hidden' }, coverFallback: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' }, copy: { flex: 1, minWidth: 0 }, titleRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 }, title: { color: '#fff', fontSize: 13.5, fontWeight: '700', flexShrink: 1, flex: 1 }, percent: { color: '#BFE3FF', fontSize: 11.5, fontWeight: '700' }, success: { color: '#8FDDAF' }, nearGoal: { color: '#E9CF86' }, track: { height: 4, backgroundColor: 'rgba(255,255,255,.08)', borderRadius: 99, overflow: 'hidden', marginTop: 7 }, supporters: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 }, faces: { flexDirection: 'row' }, face: { borderWidth: 1, borderColor: '#0B0F15', borderRadius: 9 }, people: { color: colors.faint, fontSize: 11, marginTop: 2 }, edit: { color: '#BFE3FF', fontSize: 12, fontWeight: '700', paddingVertical: 6 }, more: { paddingVertical: 4, paddingLeft: 2 }, achievement: { backgroundColor: 'rgba(110,207,151,.1)', borderRadius: 99, paddingVertical: 3, paddingHorizontal: 9 }, achievementText: { color: '#6ECF97', fontSize: 9, fontWeight: '800', letterSpacing: .6 }, add: { width: 44, height: 44, borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(156,203,255,.35)', borderRadius: 12, alignItems: 'center', justifyContent: 'center' }, layer: { flex: 1, justifyContent: 'flex-end' }, scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,.6)' }, sheet: { backgroundColor: '#1C212B', borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 20, paddingTop: 8 }, handle: { width: 38, height: 4, backgroundColor: 'rgba(255,255,255,.27)', borderRadius: 99, alignSelf: 'center', marginTop: 2, marginBottom: 12 }, menuRow: { flexDirection: 'row', alignItems: 'center', gap: 20, minHeight: 49, paddingVertical: 13, paddingHorizontal: 8 }, menuText: { color: '#F2F4F7', fontSize: 14, fontWeight: '600', lineHeight: 23 }, danger: { color: '#FF5264' }, confirmTitle: { color: '#fff', fontSize: 19, fontWeight: '700', marginVertical: 10 }, confirmCopy: { color: colors.muted, fontSize: 14, lineHeight: 22 }, confirmButton: { backgroundColor: colors.blue, padding: 14, borderRadius: 14, alignItems: 'center', marginTop: 20 }, confirmButtonText: { color: '#08111A', fontSize: 14, fontWeight: '700' }, deleteButton: { backgroundColor: 'rgba(255,82,100,.12)' }, cancel: { padding: 16, alignItems: 'center' }, cancelText: { color: colors.muted, fontSize: 13, fontWeight: '600' }, error: { color: colors.danger, fontSize: 12, lineHeight: 18, paddingVertical: 10 }, hint: { color: colors.faint, fontSize: 12, lineHeight: 18, paddingHorizontal: 8 },
});
