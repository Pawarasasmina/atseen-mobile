import { offerSavedLogin } from '../services/savedLogin';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  AccessibilityInfo, ActivityIndicator, AppState, Keyboard, KeyboardAvoidingView, Modal, Platform,
  Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import * as SecureStore from 'expo-secure-store';
import { api } from '../services/api';
import { authStorage } from '../services/authStorage';
import { preAuthOnboarding } from '../services/preAuthOnboarding';
import { checkRegistrationUsername, initialUsernameResult } from '../services/registrationUsername';
import { normalizeUsernameInput, usernameFromName, usernameValidationError } from '../utils/username';
import { birthdayPickerValue, formatBirthday, formatPickedBirthday, registrationBirthday } from '../utils/registrationBirthday';
import { OnboardingVideo } from '../components/OnboardingVideo';
import documents from '../../assets/legalDocuments.json';
import type { Session } from '../types';

const topicPreview: Record<string, number> = {
  Travel: require('../../assets/onboarding/city.mp4'), Fitness: require('../../assets/onboarding/gym.mp4'),
  Food: require('../../assets/onboarding/food.mp4'), Fashion: require('../../assets/onboarding/fashion.mp4'),
  Lifestyle: require('../../assets/onboarding/coffee.mp4'), Business: require('../../assets/onboarding/city.mp4'),
  Technology: require('../../assets/onboarding/city.mp4'), Psychology: require('../../assets/onboarding/beach.mp4'),
  Beauty: require('../../assets/onboarding/fashion.mp4'), Wellness: require('../../assets/onboarding/beach.mp4'),
};
type Props = { onAuthenticated: (session: Session) => void; onBack: () => void; onLogin: () => void };

export function RegistrationScreen({ onAuthenticated, onBack, onLogin }: Props) {
  const [form, setForm] = useState({ firstName: '', lastName: '', username: '', identifier: '', password: '', dateOfBirth: '', preferredLanguage: 'en' });
  const [interests, setInterests] = useState<string[]>([]);
  const [usernameEdited, setUsernameEdited] = useState(false);
  const [usernameState, setUsernameState] = useState(initialUsernameResult);
  const [checkVersion, setCheckVersion] = useState(0);
  const [legal, setLegal] = useState<'tos' | 'priv' | null>(null);
  const [choosingBirthday, setChoosingBirthday] = useState(false);
  const [birthdayDraft, setBirthdayDraft] = useState(() => birthdayPickerValue(''));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [accountCreated, setAccountCreated] = useState(false);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const [reduced, setReduced] = useState(false);
  const lock = useRef(false);
  const inputVersion = useRef(0);
  const passwordInput = useRef<ComponentRef<typeof TextInput>>(null);
  const birthdayInput = useRef<ComponentRef<typeof TextInput>>(null);
  const lastNameInput = useRef<ComponentRef<typeof TextInput>>(null);
  const usernameInput = useRef<ComponentRef<typeof TextInput>>(null);
  const identifierInput = useRef<ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    let mounted = true;
    void preAuthOnboarding.read().then(values => { if (mounted) setInterests(values); });
    void SecureStore.getItemAsync('onlyme_mobile_welcome_language').then(value => {
      if (mounted && value) setForm(current => ({ ...current, preferredLanguage: value }));
    }).catch(() => undefined);
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (mounted) setReduced(value); });
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    const app = AppState.addEventListener('change', state => setForeground(state === 'active'));
    return () => { mounted = false; motion.remove(); app.remove(); };
  }, []);

  useEffect(() => {
    if (!usernameEdited) setForm(current => ({ ...current, username: usernameFromName(current.firstName, current.lastName) }));
  }, [form.firstName, form.lastName, usernameEdited]);

  useEffect(() => {
    if (busy || accountCreated) return;
    let current = true;
    const version = inputVersion.current;
    const controller = new AbortController();
    const invalid = usernameValidationError(form.username);
    setUsernameState({ ...initialUsernameResult(form.username), status: !form.username ? 'idle' : invalid ? 'error' : 'checking', message: form.username ? invalid : '' });
    if (!form.username || invalid) return () => { current = false; controller.abort(); };
    const timer = setTimeout(() => {
      void checkRegistrationUsername(form.username, form.firstName, form.lastName,
        value => api.checkUsername(value, controller.signal), () => current && version === inputVersion.current, setUsernameState);
    }, 400);
    return () => { current = false; clearTimeout(timer); controller.abort(); };
  }, [form.username, form.firstName, form.lastName, checkVersion, busy, accountCreated]);

  const set = (key: keyof typeof form, value: string) => {
    if (['firstName', 'lastName', 'username'].includes(key)) inputVersion.current++;
    setForm(current => ({ ...current, [key]: value }));
  };
  const chooseUsername = (value: string) => {
    setUsernameEdited(true);
    setUsernameState({ ...initialUsernameResult(value), status: 'checking' });
    set('username', normalizeUsernameInput(value));
  };
  const openBirthdayPicker = () => {
    if (busy || accountCreated) return;
    Keyboard.dismiss();
    const value = birthdayPickerValue(form.dateOfBirth);
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value, mode: 'date', maximumDate: new Date(),
        onChange: (event, date) => { if (event.type === 'set' && date) set('dateOfBirth', formatPickedBirthday(date)); },
      });
    } else {
      setBirthdayDraft(value);
      setChoosingBirthday(true);
    }
  };
  const submit = async () => {
    if (lock.current || accountCreated) return;
    setError('');
    if (!form.firstName.trim()) return setError('Enter your first name.');
    const usernameError = usernameValidationError(form.username);
    if (usernameError) return setError(usernameError);
    if (usernameState.username !== form.username || usernameState.status !== 'available') {
      setCheckVersion(value => value + 1);
      return setError('Choose an available username before creating your account.');
    }
    if (!form.identifier.trim()) return setError('Enter your email or phone number.');
    if (form.password.length < 8) return setError('Password must be at least 8 characters.');
    const birthday = registrationBirthday(form.dateOfBirth);
    if (birthday.error) { birthdayInput.current?.focus(); return setError(birthday.error); }
    lock.current = true; setBusy(true);
    try {
      const session = await api.register({ ...form, firstName: form.firstName.trim(), lastName: form.lastName.trim(), identifier: form.identifier.trim(), dateOfBirth: birthday.iso });
      // The server has created the account. Never invite a second registration
      // if secure session storage fails after this point; offer sign-in instead.
      setAccountCreated(true);
      if (!session.accessToken || !session.refreshToken) throw new Error('Your account was created. Please sign in to continue.');
      try { await authStorage.write(session); }
      catch { throw new Error('Your account was created, but this device could not save the session. Please sign in to continue.'); }
      await offerSavedLogin(session); onAuthenticated(session);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not create your account.');
      if ((reason as { status?: number }).status === 409 && /username/i.test(reason instanceof Error ? reason.message : '')) setCheckVersion(value => value + 1);
    } finally { lock.current = false; setBusy(false); }
  };
  const usernameAvailable = usernameState.username === form.username && usernameState.status === 'available';

  return <SafeAreaView style={s.safe}>
    <KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={s.body}>
        <View style={s.header}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back to interests" disabled={busy} onPress={onBack} style={({ pressed }) => [s.back, pressed && s.pressed]}><Feather name="chevron-left" size={24} color="#FFF" /></Pressable>
          <Text accessibilityRole="header" style={s.headerTitle}>Create account</Text>
        </View>
        <View accessibilityLabel="Registration progress: 80 percent" style={s.progress}><View style={s.progressFill} /></View>
        <View style={s.preview}>
          {interests.length > 0 && <View style={s.thumbnails}>{interests.slice(0, 3).map((topic, index) => <View key={topic} style={[s.thumbnail, { marginLeft: index ? -10 : 0, zIndex: 3 - index }]}><OnboardingVideo source={topicPreview[topic] || topicPreview.Travel} playing={foreground && !reduced && !legal} /></View>)}</View>}
          <View style={s.previewCopy}><Text numberOfLines={1} style={s.previewTitle}>{interests.length ? interests.slice(0, 3).join(' · ') : 'Your interests'}</Text><Text style={s.previewSubtitle}>Saved — create your account to keep them.</Text></View>
        </View>
        <Text style={s.intro}>Real name, real you. That’s the whole point.</Text>
        <View style={s.form}>
          <View style={s.names}>
            <TextInput accessibilityLabel="First name" editable={!busy && !accountCreated} style={[s.input, s.nameInput]} placeholder="First name" placeholderTextColor="#FFFFFF59" value={form.firstName} onChangeText={value => set('firstName', value)} maxLength={30} autoComplete="given-name" textContentType="givenName" autoCapitalize="words" returnKeyType="next" onSubmitEditing={() => lastNameInput.current?.focus()} />
            <TextInput ref={lastNameInput} accessibilityLabel="Last name" editable={!busy && !accountCreated} style={[s.input, s.nameInput]} placeholder="Last name" placeholderTextColor="#FFFFFF59" value={form.lastName} onChangeText={value => set('lastName', value)} maxLength={30} autoComplete="family-name" textContentType="familyName" autoCapitalize="words" returnKeyType="next" onSubmitEditing={() => usernameInput.current?.focus()} />
          </View>
          <View style={[s.usernameField, usernameAvailable && s.availableBorder, usernameState.status === 'error' && s.errorBorder]}>
            <Text pointerEvents="none" style={s.at}>@</Text><TextInput ref={usernameInput} accessibilityLabel="Username" editable={!busy && !accountCreated} style={s.usernameInput} placeholder="username" placeholderTextColor="#FFFFFF59" value={form.username} onChangeText={chooseUsername} maxLength={30} autoCapitalize="none" autoCorrect={false} autoComplete="username" textContentType="username" returnKeyType="next" onSubmitEditing={() => identifierInput.current?.focus()} />
            {usernameState.status === 'checking' ? <ActivityIndicator color="#9CCBFF" size="small" style={s.usernameIndicator} /> : usernameAvailable ? <Feather name="check" size={16} color="#6ECF97" style={s.usernameIndicator} /> : null}
          </View>
          <View style={s.usernameHint} accessibilityLiveRegion="polite"><Text style={[s.hint, usernameAvailable && s.availableText, usernameState.status === 'error' && s.errorText]}>{usernameState.status === 'checking' ? 'Checking…' : usernameState.message}</Text></View>
          {usernameState.status === 'error' && (usernameState.suggestionsBusy || usernameState.suggestions.length > 0) ? <View style={s.suggestions}>
            <Text style={s.suggestionTitle}>{usernameState.suggestionsBusy ? 'Checking availability…' : 'Try one of these'}</Text>
            <View style={s.suggestionList}>{usernameState.suggestions.map(value => <Pressable accessibilityRole="button" disabled={busy} key={value} onPress={() => chooseUsername(value)} style={s.suggestion}><Text style={s.suggestionText}>@{value}</Text></Pressable>)}</View>
          </View> : null}
          {usernameState.status === 'error' && !usernameState.suggestionsBusy && !usernameState.suggestions.length && /temporarily|could not/i.test(usernameState.message) && <Pressable disabled={busy} onPress={() => setCheckVersion(value => value + 1)}><Text style={s.retry}>Retry username check</Text></Pressable>}
          <TextInput ref={identifierInput} accessibilityLabel="Email or phone" editable={!busy && !accountCreated} style={[s.input, s.spaced]} placeholder="Email or phone" placeholderTextColor="#FFFFFF59" value={form.identifier} onChangeText={value => set('identifier', value)} autoCapitalize="none" autoCorrect={false} autoComplete="email" returnKeyType="next" onSubmitEditing={() => passwordInput.current?.focus()} />
          <TextInput ref={passwordInput} accessibilityLabel="Password" editable={!busy && !accountCreated} style={[s.input, s.spaced]} placeholder="Password (8+ characters)" placeholderTextColor="#FFFFFF59" value={form.password} onChangeText={value => set('password', value)} secureTextEntry autoComplete="new-password" textContentType="newPassword" autoCapitalize="none" autoCorrect={false} returnKeyType="next" onSubmitEditing={() => birthdayInput.current?.focus()} />
          <View style={s.birthdayField}><TextInput ref={birthdayInput} accessibilityLabel="Birthday, DD.MM.YYYY" editable={!busy && !accountCreated} style={[s.input, s.birthdayInput]} placeholder="Birthday · DD.MM.YYYY" placeholderTextColor="#FFFFFF59" value={form.dateOfBirth} onChangeText={value => set('dateOfBirth', formatBirthday(value))} maxLength={10} keyboardType="number-pad" returnKeyType="done" onSubmitEditing={submit} /><Pressable accessibilityRole="button" accessibilityLabel="Choose birthday" disabled={busy || accountCreated} onPress={openBirthdayPicker} style={s.calendarButton}><Feather name="calendar" size={19} color="#9CCBFF" /></Pressable></View>
          <Text style={s.legalCopy}>By tapping Create account you agree to the <Text accessibilityRole="link" onPress={() => setLegal('tos')} style={s.legalLink}>Terms of Service</Text> and <Text accessibilityRole="link" onPress={() => setLegal('priv')} style={s.legalLink}>Privacy Policy</Text>. Your birthday won’t be public.</Text>
          {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
          <Pressable accessibilityRole="button" disabled={busy} onPress={accountCreated ? onLogin : submit} style={({ pressed }) => [s.button, pressed && s.pressed, busy && s.disabled]}>{busy ? <ActivityIndicator color="#0A0C0F" /> : <Text style={s.buttonText}>{accountCreated ? 'Sign in to your account' : 'Create account'}</Text>}</Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
    <Modal visible={choosingBirthday} transparent animationType="slide" onRequestClose={() => setChoosingBirthday(false)}>
      <View style={s.pickerBackdrop}><SafeAreaView edges={['bottom']} style={s.pickerSheet}><View style={s.pickerHeader}><Pressable accessibilityRole="button" onPress={() => setChoosingBirthday(false)} style={s.pickerAction}><Text style={s.pickerCancel}>Cancel</Text></Pressable><Text style={s.pickerTitle}>Birthday</Text><Pressable accessibilityRole="button" onPress={() => { set('dateOfBirth', formatPickedBirthday(birthdayDraft)); setChoosingBirthday(false); }} style={s.pickerAction}><Text style={s.pickerDone}>Done</Text></Pressable></View>{choosingBirthday && <DateTimePicker value={birthdayDraft} mode="date" display="spinner" maximumDate={new Date()} themeVariant="dark" onChange={(_, date) => { if (date) setBirthdayDraft(date); }} />}</SafeAreaView></View>
    </Modal>
    {legal ? <Modal animationType="slide" onRequestClose={() => setLegal(null)}><SafeAreaView style={s.safe}><ScrollView contentContainerStyle={s.legalBody}><Pressable accessibilityRole="button" onPress={() => setLegal(null)}><Text style={s.legalClose}>Close</Text></Pressable><Text style={s.legalTitle}>{documents[legal].title}</Text>{documents[legal].sections.map(section => <View key={section.title}><Text style={s.legalSection}>{section.title}</Text><Text style={s.legalParagraph}>{section.text}</Text></View>)}</ScrollView></SafeAreaView></Modal> : null}
  </SafeAreaView>;
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#090C0F' }, flex: { flex: 1 },
  body: { flexGrow: 1, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 34, width: '100%', maxWidth: 445, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 }, back: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#FFFFFF12', alignItems: 'center', justifyContent: 'center' }, headerTitle: { color: '#FFF', fontSize: 19, fontWeight: '800', letterSpacing: -.4 },
  progress: { height: 8, borderRadius: 8, backgroundColor: '#FFFFFF12', marginTop: 12, overflow: 'hidden' }, progressFill: { width: '80%', height: 8, borderRadius: 8, backgroundColor: '#91C7FF' },
  preview: { minHeight: 76, marginTop: 14, flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 16, borderWidth: 1, borderColor: '#9CCBFF33', backgroundColor: '#131920' },
  thumbnails: { flexDirection: 'row', alignItems: 'center', marginRight: 12 }, thumbnail: { width: 34, height: 34, borderRadius: 17, overflow: 'hidden', borderWidth: 2, borderColor: '#111820', backgroundColor: '#24364E' },
  previewCopy: { flex: 1 }, previewTitle: { fontSize: 13, color: '#FFF', fontWeight: '700' }, previewSubtitle: { marginTop: 3, color: '#FFFFFFA6', fontSize: 12, lineHeight: 17 },
  intro: { marginTop: 8, color: '#FFFFFFD9', fontSize: 13, lineHeight: 20 }, form: { marginTop: 18 }, names: { flexDirection: 'row', gap: 10 }, nameInput: { flex: 1, minWidth: 0 },
  input: { height: 50, borderRadius: 14, borderWidth: 1, borderColor: '#FFFFFF1A', backgroundColor: '#11151B', paddingHorizontal: 16, paddingVertical: 0, color: '#FFF', fontSize: 14 }, spaced: { marginTop: 10 },
  usernameField: { marginTop: 10, height: 50, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#FFFFFF1A', borderRadius: 14, backgroundColor: '#11151B', paddingLeft: 16 }, at: { color: '#9CCBFF', fontSize: 15, fontWeight: '800' }, usernameInput: { flex: 1, alignSelf: 'stretch', paddingLeft: 4, paddingRight: 12, paddingVertical: 0, color: '#FFF', fontSize: 14 }, usernameIndicator: { marginRight: 13 },
  usernameHint: { minHeight: 20, paddingHorizontal: 4, paddingTop: 5 }, hint: { fontSize: 11, lineHeight: 16, color: '#FFFFFF66' }, availableText: { color: '#6ECF97' }, availableBorder: { borderColor: '#6ECF9766' }, errorText: { color: '#F5A1A1' }, errorBorder: { borderColor: '#F1787866' },
  suggestions: { padding: 12, borderRadius: 14, backgroundColor: '#FFFFFF09', borderWidth: 1, borderColor: '#FFFFFF1A', marginTop: 8 }, suggestionTitle: { color: '#FFFFFF80', fontSize: 11, fontWeight: '700' }, suggestionList: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }, suggestion: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: 24, borderWidth: 1, borderColor: '#9CCBFF40', backgroundColor: '#9CCBFF1A' }, suggestionText: { color: '#9CCBFF', fontSize: 12, fontWeight: '700' }, retry: { color: '#9CCBFF', padding: 8, fontSize: 12 },
  legalCopy: { marginTop: 15, color: '#FFFFFF73', fontSize: 10.5, lineHeight: 17 }, legalLink: { color: '#9CCBFF' }, button: { height: 49, marginTop: 18, borderRadius: 14, backgroundColor: '#9CCBFF', alignItems: 'center', justifyContent: 'center' }, buttonText: { color: '#090C0F', fontSize: 15, fontWeight: '800' }, pressed: { transform: [{ scale: .97 }] }, disabled: { opacity: .5 }, error: { marginTop: 14, padding: 12, borderRadius: 12, backgroundColor: '#F1787814', borderWidth: 1, borderColor: '#F1787833', color: '#F5A1A1', fontSize: 12, lineHeight: 18 },
  legalBody: { padding: 24, paddingBottom: 45 }, legalClose: { color: '#9CCBFF', paddingVertical: 12 }, legalTitle: { color: '#FFF', fontSize: 26, fontWeight: '900', marginVertical: 20 }, legalSection: { color: '#9CCBFF', marginTop: 18, fontWeight: '700', fontSize: 14 }, legalParagraph: { color: '#A0A6AE', lineHeight: 23, fontSize: 14, marginTop: 8 },
  birthdayField: { marginTop: 10, position: 'relative' }, birthdayInput: { paddingRight: 52 }, calendarButton: { position: 'absolute', right: 4, top: 3, width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  pickerBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#0009' }, pickerSheet: { backgroundColor: '#11151B', borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingTop: 8 }, pickerHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 8 }, pickerAction: { padding: 16 }, pickerCancel: { color: '#A0A6AE', fontSize: 15 }, pickerTitle: { color: '#FFF', fontSize: 16, fontWeight: '700' }, pickerDone: { color: '#9CCBFF', fontSize: 15, fontWeight: '800' },
});
