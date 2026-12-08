import { useRef, useState } from 'react';
import { ActivityIndicator, DeviceEventEmitter, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { api } from '../../services/api';
import type { Session } from '../../types';
import { ticketStoryMetadata, type MemberTicketData } from '../../utils/memberTicket';
import { withTicketImage } from '../../utils/ticketImage';
import { MemberTicketArt } from './MemberTicketArt';

const audiences = { everyone: 'Everyone', followers: 'Followers', close_circle: 'Close circle', only_me: 'Only me' };
export function TicketStoryComposer({ ticket, route, session, onBack, onDone, onBusyChange }: { ticket: MemberTicketData; route: string; session: Session; onBack: () => void; onDone: () => void; onBusyChange: (value: boolean) => void }) {
  const [caption, setCaption] = useState(''), [audience, setAudience] = useState<keyof typeof audiences>('everyone');
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const svg = useRef<Svg>(null), lock = useRef(false);
  const post = async () => {
    if (lock.current) return; lock.current = true; setBusy(true); setError(''); onBusyChange(true);
    try {
      await withTicketImage(svg.current, uri => api.createStory({ uri, name: 'member-ticket-story.png', type: 'image/png' }, caption.trim(), ticketStoryMetadata(ticket, route), session.accessToken, { audience, nativeFileUpload: true }), true);
      DeviceEventEmitter.emit('stories:changed'); onDone();
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not share your ticket to a story.'); }
    finally { lock.current = false; setBusy(false); onBusyChange(false); }
  };
  return <SafeAreaView style={s.safe}><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><View style={s.header}><Pressable accessibilityRole="button" accessibilityLabel="Back to ticket sharing" disabled={busy} onPress={onBack}><Feather name="chevron-left" color="#FFF" size={24} /></Pressable><Text style={s.title}>Ticket story</Text><Pressable accessibilityRole="button" disabled={busy} onPress={() => void post()} style={s.post}>{busy ? <ActivityIndicator color="#0A0C0F" /> : <Text style={s.postText}>Post story</Text>}</Pressable></View>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}><View style={s.preview}><Svg ref={svg} width={270} height={480} viewBox="0 0 360 640"><Defs><LinearGradient id="ticket-story-bg" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#21314B" /><Stop offset="1" stopColor="#080D16" /></LinearGradient></Defs><Rect width={360} height={640} fill="url(#ticket-story-bg)" /><MemberTicketArt ticket={ticket} width={218} height={349} x={71} y={110} rotation={-4} id="ticket-story-card" /></Svg></View>
      <TextInput accessibilityLabel="Story caption" placeholder="Add a caption…" placeholderTextColor="#747B85" value={caption} onChangeText={setCaption} editable={!busy} maxLength={2000} multiline style={s.input} />
      <Text style={s.label}>AUDIENCE</Text><View style={s.audiences}>{Object.entries(audiences).map(([key, label]) => <Pressable accessibilityRole="button" accessibilityState={{ selected: audience === key }} disabled={busy} key={key} onPress={() => setAudience(key as keyof typeof audiences)} style={[s.chip, audience === key && s.chosen]}><Text style={s.chipText}>{label}</Text></Pressable>)}</View>
      <Text style={s.help}>Your story is published only when you tap Post story.</Text>{error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
    </ScrollView></KeyboardAvoidingView></SafeAreaView>;
}
const s = StyleSheet.create({ safe: { flex: 1, backgroundColor: '#0A0C0F' }, header: { flexDirection: 'row', gap: 12, alignItems: 'center', paddingHorizontal: 20, paddingVertical: 12 }, title: { color: '#FFF', fontSize: 18, fontWeight: '700', flex: 1 }, post: { backgroundColor: '#9CCBFF', borderRadius: 22, paddingHorizontal: 16, paddingVertical: 10 }, postText: { color: '#0A0C0F', fontWeight: '700', fontSize: 13 }, content: { padding: 20, alignItems: 'center' }, preview: { borderRadius: 16, overflow: 'hidden' }, input: { width: '100%', minHeight: 50, backgroundColor: '#161B24', borderRadius: 14, color: '#FFF', padding: 14, marginTop: 18, fontSize: 14 }, label: { width: '100%', color: '#747B85', fontSize: 11, fontWeight: '700', letterSpacing: 1, marginTop: 20 }, audiences: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignSelf: 'flex-start', marginTop: 10 }, chip: { borderWidth: 1, borderColor: '#343A45', borderRadius: 22, paddingHorizontal: 12, paddingVertical: 9 }, chosen: { borderColor: '#9CCBFF', backgroundColor: '#1C3148' }, chipText: { color: '#FFF', fontSize: 12 }, help: { color: '#747B85', fontSize: 12, lineHeight: 18, marginTop: 14 }, error: { color: '#FF969D', fontSize: 13, lineHeight: 20, marginTop: 12 } });
