import { useRef, useState, type ComponentRef } from 'react';
import { Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import * as MailComposer from 'expo-mail-composer';

const categories = ['Bug', 'Payments', 'Safety', 'Account', 'Idea'];
export function ReportProblemScreen({ onClose, onSent }: { onClose: () => void; onSent: () => void }) {
  const [category, setCategory] = useState(''), [details, setDetails] = useState('');
  const [screenshot, setScreenshot] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const lock = useRef(false), input = useRef<ComponentRef<typeof TextInput>>(null);
  const close = () => { if (!lock.current) onClose(); };
  const attach = async () => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError(''); setNotice('');
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsMultipleSelection: false });
      if (!result.canceled && result.assets[0]) setScreenshot(result.assets[0]);
    } catch { setError('Could not open your photos. Please try again.'); }
    finally { lock.current = false; setBusy(false); }
  };
  const send = async () => {
    if (lock.current) return;
    if (!details.trim()) { setError('Write a couple of words.'); input.current?.focus(); return; }
    lock.current = true; setBusy(true); setError(''); setNotice('');
    try {
      if (!await MailComposer.isAvailableAsync()) throw new Error('Set up an email app to send your report to hello@atseen.com. Your report is still here.');
      const result = await MailComposer.composeAsync({ recipients: ['hello@atseen.com'], subject: `@seen problem report${category ? `: ${category}` : ''}`, body: details.trim(), attachments: screenshot ? [screenshot.uri] : [], isHtml: false });
      if (Platform.OS === 'ios' && result.status === MailComposer.MailComposerStatus.SENT) { onSent(); }
      else if (Platform.OS === 'android') setNotice('Your email app has been opened with the report. Complete sending there.');
      else if (result.status === MailComposer.MailComposerStatus.SAVED) setNotice('Draft saved in your email app.');
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not open your email app. Please try again.'); }
    finally { lock.current = false; setBusy(false); }
  };
  return <Modal animationType="slide" presentationStyle="fullScreen" onRequestClose={close}><SafeAreaView style={s.safe}>
    <KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.body}>
        <View style={s.header}><Pressable accessibilityRole="button" accessibilityLabel="Back to Settings" disabled={busy} onPress={close} style={s.back}><Feather name="chevron-left" size={22} color="#FFF" /></Pressable><Text accessibilityRole="header" style={s.title}>Report a problem</Text></View>
        <Text style={s.intro}>Tell us what broke or what feels wrong.</Text>
        <View style={s.chips}>{categories.map(item => <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: category === item, disabled: busy }} disabled={busy} onPress={() => { setCategory(item); setNotice(''); }} style={[s.chip, category === item && s.selected]}><Text style={s.chipText}>{item}</Text></Pressable>)}</View>
        <TextInput ref={input} accessibilityLabel="What happened?" multiline maxLength={2000} editable={!busy} value={details} onChangeText={value => { setDetails(value); setError(''); setNotice(''); }} placeholder="What happened?" placeholderTextColor="#757D88" textAlignVertical="top" style={s.input} />
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => void attach()} style={s.attach}><Feather name="image" size={15} color="#757D88" /><Text style={s.attachText}>Attach a screenshot</Text></Pressable>
        {screenshot ? <View style={s.attachment}><Image source={{ uri: screenshot.uri }} style={s.preview} /><Text numberOfLines={2} style={s.filename}>{screenshot.fileName || 'Screenshot attached'}</Text><Pressable accessibilityRole="button" accessibilityLabel="Remove screenshot" disabled={busy} onPress={() => { setScreenshot(null); setNotice(''); }} style={s.remove}><Feather name="x" size={18} color="#FFF" /></Pressable></View> : null}
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy, busy }} disabled={busy} onPress={() => void send()} style={{ opacity: busy ? .5 : 1 }}><LinearGradient colors={['#9CCBFF', '#6FA9E8']} style={s.send}><Text style={s.sendText}>{busy ? 'Please wait…' : 'Send'}</Text></LinearGradient></Pressable>
        {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
        {notice ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={s.notice}>{notice}</Text> : null}
        <Text style={s.note}>Bad content? Report it faster via ⋯ right on the post.</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView></Modal>;
}
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#0A0C0F' }, flex: { flex: 1 }, body: { paddingHorizontal: 20, paddingTop: 22, paddingBottom: 70 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 10 }, back: { width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(255,255,255,.07)', alignItems: 'center', justifyContent: 'center' }, title: { color: '#FFF', fontSize: 18, fontWeight: '700', letterSpacing: -.3 },
  intro: { color: 'rgba(255,255,255,.62)', fontSize: 14, lineHeight: 20, marginTop: 14 }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 }, chip: { backgroundColor: '#181D25', borderWidth: 1, borderColor: 'rgba(255,255,255,.08)', borderRadius: 999, paddingVertical: 10, paddingHorizontal: 16, minHeight: 40 }, selected: { backgroundColor: 'rgba(156,203,255,.16)', borderColor: 'rgba(156,203,255,.45)' }, chipText: { color: '#FFF', fontSize: 12.5, fontWeight: '600' },
  input: { color: '#FFF', backgroundColor: '#12151B', borderWidth: 1, borderColor: 'rgba(255,255,255,.08)', borderRadius: 13, marginTop: 14, paddingHorizontal: 15, paddingVertical: 13, minHeight: 142, fontSize: 14.5, lineHeight: 23 }, attach: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 36, marginTop: 5 }, attachText: { color: 'rgba(255,255,255,.4)', fontSize: 12 }, attachment: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 8 }, preview: { width: 50, height: 50, borderRadius: 8 }, filename: { flex: 1, color: '#9CCBFF', fontSize: 12 }, remove: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  send: { marginTop: 10, borderRadius: 14, padding: 14, minHeight: 44, alignItems: 'center' }, sendText: { color: '#0A0C0F', fontSize: 12.5, fontWeight: '700' }, note: { color: 'rgba(255,255,255,.4)', fontSize: 10, textAlign: 'center', marginTop: 12 }, error: { color: '#FF969D', fontSize: 13, lineHeight: 20, marginTop: 12 }, notice: { color: '#9CCBFF', fontSize: 12, lineHeight: 19, textAlign: 'center', marginTop: 12 },
});
