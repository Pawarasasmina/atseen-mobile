import { SeenEye } from '../components/SeenEye';
import { useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../services/api';
import { authStorage } from '../services/authStorage';
import { offerSavedLogin } from '../services/savedLogin';
import documents from '../../assets/legalDocuments.json';
import type { Session } from '../types';

export function LoginScreen({ onAuthenticated, onBack, onCreate, initialIdentifier = '' }: { onAuthenticated: (session: Session) => void; onBack?: () => void; onCreate?: () => void; initialIdentifier?: string }) {
  const lock = useRef(false);
  const [identifier, setIdentifier] = useState(initialIdentifier), [password, setPassword] = useState(''), [code, setCode] = useState('');
  const [needsCode, setNeedsCode] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(''), [message, setMessage] = useState('');
  const [legal, setLegal] = useState<'tos' | 'priv' | null>(null);
  const run = async (action: () => Promise<void>) => { if (lock.current) return; lock.current = true; setBusy(true); setError(''); setMessage(''); try { await action(); } catch (reason) { if (['TWO_FACTOR_REQUIRED', 'ADMIN_2FA_REQUIRED'].includes(String((reason as { code?: string }).code))) setNeedsCode(true); setError(reason instanceof Error ? reason.message : 'Could not sign in. Please try again.'); } finally { lock.current = false; setBusy(false); } };
  const finish = async (session: Session) => { if (!session.accessToken || !session.refreshToken) throw new Error('Could not complete sign-in. Please try again.'); await authStorage.write(session); await offerSavedLogin(session); onAuthenticated(session); };
  const submit = () => run(async () => { if (!identifier.trim() || !password) throw new Error('Enter your email or phone and password.'); await finish(await api.login(identifier, password, code)); });
  const google = () => run(async () => { const { googleMobileLogin } = await import('../services/googleMobileLogin'); const session = await googleMobileLogin(); if (session) await finish(session); });
  const forgot = () => run(async () => { if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier.trim())) throw new Error('Enter your account email in the first field, then tap Forgot password again.'); await api.forgotPassword(identifier); setMessage('If an account exists for that email, a reset link has been sent.'); });
  return <SafeAreaView style={s.safe}><KeyboardAvoidingView style={s.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.body}>
    {onBack ? <Pressable accessibilityRole="button" accessibilityLabel="Back" disabled={busy} onPress={onBack} style={s.back}><Ionicons name="chevron-back" color="#FFFFFF9E" size={22} /></Pressable> : null}
    <View style={s.brand}><SeenEye size={42} color="#9CCBFF" /><Text style={s.wordmark}><Text style={s.blue}>@</Text>seen</Text><Text style={s.tagline}>Real people. Real worlds.</Text></View>
    <View style={s.form}><TextInput accessibilityLabel="Email or phone" editable={!busy} autoCapitalize="none" autoCorrect={false} autoComplete="username" textContentType="username" placeholder="Email or phone" placeholderTextColor="#FFFFFF66" value={identifier} onChangeText={setIdentifier} style={s.input} />
      <TextInput accessibilityLabel="Password" editable={!busy} autoCapitalize="none" autoComplete="current-password" textContentType="password" secureTextEntry placeholder="Password" placeholderTextColor="#FFFFFF66" value={password} onChangeText={setPassword} onSubmitEditing={submit} style={s.input} />
      {needsCode ? <TextInput accessibilityLabel="Authenticator code" editable={!busy} value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} placeholder="Six-digit authenticator code" placeholderTextColor="#FFFFFF66" style={s.input} /> : null}
      {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}{message ? <Text accessibilityRole="alert" style={s.message}>{message}</Text> : null}
      <Pressable accessibilityRole="button" disabled={busy} onPress={submit} style={[s.login, busy && s.disabled]}>{busy ? <ActivityIndicator color="#0A0C0F" /> : <Text style={s.loginText}>Log in</Text>}</Pressable>
    </View>
    <Pressable accessibilityRole="button" disabled={busy} onPress={forgot} style={s.forgot}><Text style={s.forgotText}>Forgot password?</Text></Pressable>
    <View style={s.divider}><View style={s.line} /><Text style={s.or}>OR</Text><View style={s.line} /></View>
    <Pressable accessibilityRole="button" accessibilityLabel="Continue with Apple, unavailable" accessibilityHint="Apple sign-in is not available yet" disabled style={s.sso}><Ionicons name="logo-apple" color="#FFF" size={16} /><Text style={s.ssoText}>Continue with Apple</Text></Pressable>
    <Pressable accessibilityRole="button" disabled={busy} onPress={google} style={s.sso}><Text style={s.google}>G</Text><Text style={s.ssoText}>Continue with Google</Text></Pressable>
    <View style={s.legal}><Text style={s.legalText}>By continuing you agree to the </Text><Pressable accessibilityRole="link" onPress={() => setLegal('tos')}><Text style={s.legalLink}>Terms</Text></Pressable><Text style={s.legalText}> · </Text><Pressable accessibilityRole="link" onPress={() => setLegal('priv')}><Text style={s.legalLink}>Privacy</Text></Pressable></View>
    <View style={s.spacer} /><Pressable accessibilityRole="button" disabled={busy} onPress={onCreate} style={s.create}><Text style={s.createText}>Create new account</Text></Pressable>
  </ScrollView></KeyboardAvoidingView>
  {legal ? <Modal animationType="slide" onRequestClose={() => setLegal(null)}><SafeAreaProvider><SafeAreaView style={s.safe}><ScrollView contentContainerStyle={s.legalBody}><Pressable accessibilityRole="button" onPress={() => setLegal(null)}><Text style={s.createText}>Close</Text></Pressable><Text style={s.legalTitle}>{documents[legal].title}</Text>{documents[legal].sections.map(section => <View key={section.title}><Text style={s.sectionTitle}>{section.title}</Text><Text style={s.paragraph}>{section.text}</Text></View>)}</ScrollView></SafeAreaView></SafeAreaProvider></Modal> : null}
  </SafeAreaView>;
}
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#080B0E' }, fill: { flex: 1 }, body: { flexGrow: 1, paddingHorizontal: 26, paddingTop: 32, paddingBottom: 24 }, back: { position: 'absolute', top: 12, left: 18, width: 36, height: 36, alignItems: 'center', justifyContent: 'center', zIndex: 1 }, brand: { alignItems: 'center' }, wordmark: { color: '#FFF', fontSize: 28, fontWeight: '900', letterSpacing: -.7, marginTop: 14 }, blue: { color: '#9CCBFF' }, tagline: { color: '#FFFFFF66', fontSize: 12, marginTop: 12 },
  form: { gap: 10, marginTop: 50 }, input: { minHeight: 50, borderWidth: 1, borderColor: '#FFFFFF14', borderRadius: 14, backgroundColor: '#11151A', color: '#FFF', fontSize: 14, paddingHorizontal: 16, paddingVertical: 14 }, login: { minHeight: 48, borderRadius: 14, backgroundColor: '#9CCBFF', alignItems: 'center', justifyContent: 'center', marginTop: 4 }, loginText: { color: '#0A0C0F', fontSize: 16, fontWeight: '700' }, forgot: { minHeight: 54, alignItems: 'center', justifyContent: 'center' }, forgotText: { color: '#FFFFFF9E', fontSize: 13 }, divider: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8, marginBottom: 22 }, line: { flex: 1, height: 1, backgroundColor: '#FFFFFF14' }, or: { color: '#FFFFFF66', fontSize: 11 },
  sso: { minHeight: 46, flexDirection: 'row', gap: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#FFFFFF1F', borderRadius: 14, backgroundColor: '#FFFFFF05', marginBottom: 18 }, ssoText: { color: '#FFF', fontSize: 13.5, fontWeight: '800' }, google: { color: '#9CCBFF', fontSize: 15, fontWeight: '800' }, legal: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center' }, legalText: { color: '#FFFFFF66', fontSize: 9.5 }, legalLink: { color: '#9CCBFF', fontSize: 9.5 }, spacer: { flexGrow: 1, minHeight: 64 }, create: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#9CCBFF66', borderRadius: 14 }, createText: { color: '#9CCBFF', fontSize: 13.5, fontWeight: '700' }, disabled: { opacity: .5 }, error: { color: '#F17878', fontSize: 12, lineHeight: 18 }, message: { color: '#9CCBFF', fontSize: 12, lineHeight: 18 }, legalBody: { padding: 24 }, legalTitle: { color: '#FFF', fontSize: 24, fontWeight: '800', marginTop: 24 }, sectionTitle: { color: '#FFF', fontSize: 17, fontWeight: '700', marginTop: 20 }, paragraph: { color: '#FFFFFF9E', fontSize: 14, lineHeight: 22, marginTop: 10 },
});
