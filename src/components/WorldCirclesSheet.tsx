import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { ComponentRef } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '../services/api';
import type { ExperiencePublication, MessageGroup, Session } from '../types';
import { GroupChatModal } from '../screens/MessagesScreen';

type Props = {
  visible: boolean;
  circles: NonNullable<ExperiencePublication['privateCircles']>;
  busy: boolean;
  session: Session;
  onClose: () => void;
  onCreate: (name: string, description: string) => Promise<void>;
  onRefresh: () => Promise<void>;
};

export function WorldCirclesSheet({ visible, circles, busy, session, onClose, onCreate, onRefresh }: Props) {
  const insets = useSafeAreaInsets();
  const [name, setName] = useState(''), [description, setDescription] = useState('');
  const [error, setError] = useState(''), [opening, setOpening] = useState('');
  const [selected, setSelected] = useState<MessageGroup | null>(null);
  const lock = useRef(false), mounted = useRef(true);
  const nameInput = useRef<ComponentRef<typeof TextInput>>(null);
  const cleanName = name.trim().replace(/\s+/g, ' '), cleanDescription = description.trim();
  const valid = Boolean(cleanName) && cleanName.length <= 60 && cleanDescription.length <= 180;
  const disabled = busy || Boolean(opening);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => { if (!visible) { setSelected(null); setError(''); } }, [visible]);
  const close = () => { if (!lock.current && !busy) onClose(); };
  const create = async () => {
    if (lock.current || busy) return;
    if (!valid) { setError('Add a circle name up to 60 characters and a description up to 180 characters.'); nameInput.current?.focus(); return; }
    lock.current = true; setError('');
    try { await onCreate(cleanName, cleanDescription); if (mounted.current) { setName(''); setDescription(''); } }
    catch (reason) { if (mounted.current) setError(reason instanceof Error ? reason.message : 'Could not create the circle. Try again.'); }
    finally { lock.current = false; }
  };
  const open = async (id: string) => {
    if (lock.current || busy) return;
    lock.current = true; setOpening(id); setError('');
    try { const result = await api.listGroupMessages(id, session.accessToken); if (mounted.current) setSelected(result.group); }
    catch (reason) { if (mounted.current) setError(reason instanceof Error ? reason.message : 'Could not open the circle.'); }
    finally { lock.current = false; if (mounted.current) setOpening(''); }
  };
  const refresh = useCallback(() => { void onRefresh().catch(reason => { if (mounted.current) setError(reason instanceof Error ? reason.message : 'Could not refresh circles.'); }); }, [onRefresh]);
  return <Modal visible={visible} transparent animationType="slide" presentationStyle="overFullScreen" onRequestClose={close}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.overlay}>
      <Pressable accessibilityLabel="Close private circles" style={StyleSheet.absoluteFill} onPress={close} disabled={disabled} />
      <View style={[s.sheet, { paddingBottom: Math.max(22, insets.bottom) }]}>
        <View style={s.grab} />
        <View style={s.heading}><View style={s.headingIcon}><Feather name="message-circle" color="#9CCBFF" size={22} /></View><View style={s.flex}><Text style={s.title}>Private Circles</Text><Text style={s.copy}>Create interest-based chat rooms just for active World members.</Text></View><Pressable accessibilityLabel="Close" disabled={disabled} onPress={close} hitSlop={10}><Feather name="x" color="#8594A4" size={20} /></Pressable></View>
        <ScrollView style={{ flexShrink: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={s.content}>
          {circles.length ? <><Text style={s.label}>YOUR CIRCLES · {circles.length}</Text>{circles.map(circle => <Pressable key={circle.id} disabled={disabled} accessibilityRole="button" accessibilityLabel={`Open ${circle.name}`} onPress={() => void open(circle.id)} style={s.circle}><View style={s.circleIcon}><Feather name="users" color="#9CCBFF" size={18} /></View><View style={s.flex}><Text style={s.circleName}>{circle.name}</Text><Text numberOfLines={2} style={s.small}>{circle.description || `${circle.memberCount || 0} members`}</Text>{circle.description ? <Text style={s.small}>{circle.memberCount || 0} members</Text> : null}</View>{opening === circle.id ? <ActivityIndicator color="#9CCBFF" size="small" /> : <Feather name="chevron-right" color="#7895AD" size={16} />}</Pressable>)}</> : <View style={s.empty}><Feather name="users" color="#9CCBFF" size={24} /><Text style={s.emptyTitle}>Your first circle starts here</Text><Text style={[s.copy, { textAlign: 'center' }]}>Members are added automatically and only active members can enter.</Text></View>}
          <Text style={s.label}>CIRCLE NAME</Text><View><TextInput accessibilityLabel="Circle name" ref={nameInput} editable={!disabled} maxLength={60} value={name} onChangeText={setName} placeholder="Ask anything, Wins of the week…" placeholderTextColor="#687583" style={[s.input, s.nameInput]} returnKeyType="next" /><Text style={s.counter}>{name.length}/60</Text></View>
          <Text style={s.label}>DESCRIPTION <Text style={s.optional}>(optional)</Text></Text><View><TextInput accessibilityLabel="Circle description" editable={!disabled} maxLength={180} value={description} onChangeText={setDescription} multiline textAlignVertical="top" placeholder="What will members talk about here?" placeholderTextColor="#687583" style={[s.input, s.description]} /><Text style={s.counter}>{description.length}/180</Text></View>
          {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
          <View style={s.memberNote}><Feather name="lock" color="#9CCBFF" size={18} /><View style={s.flex}><Text style={s.memberTitle}>Members only</Text><Text style={s.small}>Current members join automatically. New members are added when they subscribe.</Text></View></View>
          <Pressable accessibilityRole="button" accessibilityLabel="Create private circle" disabled={disabled || !valid} onPress={() => void create()} style={[s.primary, (disabled || !valid) && s.disabled]}>{busy ? <ActivityIndicator color="#07101A" /> : <><Feather name="plus" color="#07101A" size={18} /><Text style={s.primaryText}>Create private circle</Text></>}</Pressable>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
    <GroupChatModal group={selected} onClose={() => { setSelected(null); refresh(); }} onRefresh={refresh} session={session} />
  </Modal>;
}
const s = StyleSheet.create({
  flex: { flex: 1 }, overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,.68)' }, sheet: { maxHeight: '88%', paddingHorizontal: 20, backgroundColor: '#0C1016', borderTopLeftRadius: 24, borderTopRightRadius: 24, borderTopWidth: 1, borderColor: '#242C36' }, grab: { alignSelf: 'center', width: 36, height: 4, borderRadius: 4, backgroundColor: '#444B55', marginTop: 10, marginBottom: 18 }, heading: { flexDirection: 'row', alignItems: 'flex-start', gap: 11, marginBottom: 4 }, headingIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(156,203,255,.11)', alignItems: 'center', justifyContent: 'center' }, title: { color: '#fff', fontSize: 21, fontWeight: '800', letterSpacing: -.4 }, copy: { color: '#7F8D9C', fontSize: 12, lineHeight: 18, marginTop: 4 }, content: { paddingBottom: 4 }, label: { color: '#8190A0', fontSize: 10, fontWeight: '800', letterSpacing: 1.3, marginTop: 20, marginBottom: 8 }, circle: { flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderColor: 'rgba(255,255,255,.07)', paddingVertical: 12 }, circleIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#151C25', alignItems: 'center', justifyContent: 'center' }, circleName: { color: '#fff', fontSize: 13, fontWeight: '700' }, small: { color: '#7F8D9C', fontSize: 11, lineHeight: 16, marginTop: 3 }, empty: { alignItems: 'center', marginTop: 20, padding: 18, borderWidth: 1, borderColor: 'rgba(156,203,255,.2)', borderStyle: 'dashed', borderRadius: 16 }, emptyTitle: { color: '#fff', fontSize: 14, fontWeight: '700', marginTop: 8 }, input: { borderWidth: 1, borderColor: 'rgba(156,203,255,.17)', borderRadius: 14, backgroundColor: '#141A22', color: '#fff', fontSize: 13, paddingHorizontal: 14, paddingVertical: 13 }, nameInput: { paddingRight: 55 }, description: { minHeight: 96, paddingBottom: 28 }, counter: { position: 'absolute', right: 11, bottom: 10, color: '#687583', fontSize: 10 }, optional: { fontWeight: '400', letterSpacing: 0 }, memberNote: { flexDirection: 'row', gap: 9, borderRadius: 13, backgroundColor: 'rgba(156,203,255,.07)', padding: 12, marginTop: 16 }, memberTitle: { color: '#DCECFF', fontSize: 12, fontWeight: '700' }, primary: { minHeight: 50, marginTop: 16, borderRadius: 14, backgroundColor: '#9CCBFF', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }, primaryText: { color: '#07101A', fontSize: 14, fontWeight: '800' }, disabled: { opacity: .4 }, error: { color: '#F17878', fontSize: 12, lineHeight: 18, marginTop: 12 },
});
