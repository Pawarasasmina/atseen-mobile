import { OnboardingFeedScreen } from './OnboardingFeedScreen';
import { OnboardingFaceScreen } from './OnboardingFaceScreen';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { api, resolveMediaUrl } from '../services/api';
import type { OnboardingAction, OnboardingState, SuggestedPerson } from '../services/onboardingTypes';
import type { Session } from '../types';
import { InterestStoryPicker } from './InterestStoryPicker';
import { WelcomeScreen } from './WelcomeScreen';
import { resumeOnboarding } from '../services/resumeOnboarding';

const steps = ['welcome', 'interests', 'account-type', 'show-your-face', 'fill-feed', 'ticket', 'complete'];
const categories: Record<string, string[]> = { creator: ['Digital creator', 'Coach', 'Traveler', 'Artist', 'Musician', 'Athlete', 'Chef', 'Educator'], business: ['Shop', 'Café & restaurant', 'Studio & salon', 'Fitness club', 'Hotel & travel', 'Media & news', 'Services', 'Brand'] };
export function OnboardingScreen({ session, onComplete, onLogout }: { session: Session; onComplete: (user: Session['user'], ticket?: OnboardingState) => Promise<void>; onLogout: () => Promise<void> }) {
  const [data, setData] = useState<OnboardingState | null>(null), [stage, setStage] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const [interests, setInterests] = useState<string[]>([]), [type, setType] = useState('personal'), [category, setCategory] = useState(''), [contacts, setContacts] = useState<string[]>(['call', 'directions']);
  const [people, setPeople] = useState<SuggestedPerson[]>([]), [selected, setSelected] = useState<string[]>([]), [peopleLoading, setPeopleLoading] = useState(false), [avatar, setAvatar] = useState(session.user.avatar || ''), [status, setStatus] = useState('');
  const [accountPage, setAccountPage] = useState<'type' | 'category' | 'contacts'>('type');
  const pendingPhoto = useRef<ImagePicker.ImagePickerAsset | null>(null);
  const lock = useRef(false);
  const apply = (next: OnboardingState) => { setAccountPage('type'); setData(next); setAvatar(next.user.avatar || ''); setStage(next.onboarding.currentStep); setInterests(next.profile?.interests || []); setType(next.user.profileType || 'personal'); setCategory(next.user.profileCategory || ''); setContacts(next.user.businessContactButtons || ['call', 'directions']); };
  const load = async () => {
    setError('');
    try {
      const next = await resumeOnboarding(session.accessToken);
      if (['completed', 'skipped'].includes(next.onboarding.status)) { await onComplete(next.user); return; }
      if (next.onboarding.currentStep === 'ticket') { await onComplete(next.user, next); return; }
      apply(next);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load onboarding.'); }
  };
  useEffect(() => { void load(); }, []);
  const loadPeople = async () => { setPeopleLoading(true); setError(''); try { setPeople((await api.getOnboardingSuggestions()).suggestions); } catch (e) { setError(e instanceof Error ? e.message : 'Could not load people.'); } finally { setPeopleLoading(false); } };
  useEffect(() => { if (stage === 'fill-feed') void loadPeople(); }, [stage]);
  const back = () => { if (lock.current) return true; if (stage === 'account-type' && accountPage !== 'type') { setAccountPage(accountPage === 'contacts' ? 'category' : 'type'); setError(''); return true; } const index = steps.indexOf(stage); if (index > 0) setStage(steps[index - 1]); return true; };
  useEffect(() => { const subscription = BackHandler.addEventListener('hardwareBackPress', back); return () => subscription.remove(); }, [stage, accountPage]);
  const run = async (action: () => Promise<void>) => { if (lock.current) return; lock.current = true; setBusy(true); setError(''); try { await action(); } catch (e) { setError(e instanceof Error ? e.message : 'Please try again.'); } finally { lock.current = false; setBusy(false); } };
  const save = (action: OnboardingAction, payload = {}) => run(async () => { const next = await api.saveOnboarding(action, payload); if (action === 'complete') await onComplete(next.user); else if (next.onboarding.currentStep === 'ticket') await onComplete(next.user, next); else if (next.onboarding.currentStep === 'complete' && action === 'people') { const completed = await api.saveOnboarding('complete'); await onComplete(completed.user); } else apply(next); });
  const toggle = (values: string[], value: string, max: number) => values.includes(value) ? values.filter(item => item !== value) : values.length < max ? [...values, value] : values;
  const pickPhoto = () => run(async () => {
    if (!pendingPhoto.current) {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) throw new Error('Allow photo access to choose your profile photo.');
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: .85 });
      if (result.canceled) return;
      const photo = result.assets[0];
      if (!photo?.uri) throw new Error('Could not read the selected photo. Please choose another.');
      pendingPhoto.current = photo;
    }
    const photo = pendingPhoto.current;
    try {
      await api.uploadAvatar({ uri: photo.uri, name: photo.fileName || 'avatar.jpg', type: photo.mimeType || 'image/jpeg' });
    } catch (error) {
      if ((error as { code?: string })?.code === 'AVATAR_UPLOAD_FILE') pendingPhoto.current = null;
      throw error;
    }
    setAvatar(photo.uri);
    pendingPhoto.current = null;
  });
  const button = (label: string, action: () => void, disabled = false) => <Pressable accessibilityRole="button" disabled={busy || disabled} onPress={action} style={[s.button, (busy || disabled) && s.disabled]}><Text style={s.buttonText}>{label}</Text></Pressable>;
  const chip = (label: string, chosen: boolean, action: () => void) => <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: chosen }} disabled={busy} onPress={action} style={[s.chip, chosen && s.chosen]}><Text style={chosen ? s.dark : s.text}>{label}{chosen ? ' ✓' : ''}</Text></Pressable>;
  const headings: Record<string, [string, string]> = { welcome: ['Your world starts here.', 'A few small choices. A feed that feels like you.'], interests: ['What pulls you in?', 'Choose 3–8 interests. We’ll find your kind of people.'], 'account-type': ['How will you use @seen?', 'Your account, your way. You can change this in Settings.'], 'show-your-face': ['Show your face.', 'A real photo helps people recognise you. You can add it later.'], 'fill-feed': ['Find your people.', 'Follow up to 10 people to start your feed. You can also continue without following.'], ticket: ['You’re early.', 'Your place in the first chapter of @seen.'], complete: ['You’re all set.', 'Step into real lives. Your feed is ready.'] };
  if (!data) return <SafeAreaView style={[s.safe, { justifyContent: 'center', alignItems: 'center', padding: 24 }]}>{error ? <><Text accessibilityRole="alert" style={s.error}>{error}</Text>{button('Try again', load)}<Pressable accessibilityRole="button" onPress={onLogout}><Text style={s.link}>Log out</Text></Pressable></> : <ActivityIndicator accessibilityLabel="Loading your account" color="#9CCBFF" />}</SafeAreaView>;
  if (data && stage === 'welcome') return <WelcomeScreen onCreate={() => save('welcome')} onLogin={() => { void onLogout(); }} saving={busy} error={error} />;
  if (data && stage === 'interests') return <InterestStoryPicker selected={interests} onToggle={id => setInterests(toggle(interests, id, 8))} onBack={back} onContinue={() => save('interests', { interestIds: interests })} busy={busy} error={error} accountId={String(session.user.id || session.user._id || '')} allowed={data.categories.map(item => item.id)} />;
  if (data && stage === 'fill-feed') return <OnboardingFeedScreen people={people} selected={selected} city={data.profile?.city} busy={busy} loading={peopleLoading} error={error} onRetry={loadPeople} onFollow={person => { if (!person.username) return; void run(async () => { const result = await api.toggleFollow(person.username!); const id = String(person.userId || person.id || person._id || ''); setSelected(current => result.relationship.active ? current.includes(id) ? current : [...current, id] : current.filter(value => value !== id)); }); }} onContinue={() => save('people', { targetUserIds: selected })} onSkip={() => save('people', { targetUserIds: selected })} />;
  if (data && stage === 'show-your-face') return <OnboardingFaceScreen name={data.user.name || data.user.displayName || data.user.username || ''} avatar={avatar} status={status} onStatus={setStatus} busy={busy} error={error} onPhoto={pickPhoto} onContinue={() => run(async () => { if (status.trim()) await api.updateProfileStatus({ status: status.trim() }); apply(await api.saveOnboarding('show-your-face')); })} />;
  if (data && stage === 'account-type' && accountPage !== 'type') return <SafeAreaView style={accountStyles.safe}><ScrollView key={accountPage} contentContainerStyle={accountStyles.body}>
    <Text style={accountStyles.stepTitle}>{accountPage === 'category' ? 'Choose a category' : 'Contact buttons'}</Text>
    <Text style={accountStyles.stepSubtitle}>{accountPage === 'category' ? 'Shown under your name. You can change it anytime.' : 'Shown under your name. People reach you in one tap.'}</Text>
    {accountPage === 'category' ? <View style={accountStyles.categories}>{(categories[type] || []).map(value => <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: category === value }} disabled={busy} onPress={() => setCategory(value)} style={[accountStyles.category, category === value && accountStyles.categorySelected]}><Text style={[accountStyles.categoryText, category === value && accountStyles.categoryTextSelected]}>{value}</Text></Pressable>)}</View> : <View>{([
      { id: 'call', label: 'Call', icon: 'phone' },
      { id: 'directions', label: 'Directions', icon: 'map-pin' },
      { id: 'website', label: 'Website', icon: 'link' },
    ] as const).map(item => <Pressable key={item.id} accessibilityRole="switch" accessibilityLabel={item.label} accessibilityState={{ checked: contacts.includes(item.id) }} disabled={busy} onPress={() => setContacts(toggle(contacts, item.id, 3))} style={accountStyles.contactRow}>
      <View style={accountStyles.contactIcon}><Feather name={item.icon} size={16} color="#FFFFFF9E" /></View><Text style={accountStyles.contactLabel}>{item.label}</Text>
      <View style={[accountStyles.switch, contacts.includes(item.id) && accountStyles.switchOn]}><View style={[accountStyles.switchThumb, contacts.includes(item.id) && accountStyles.switchThumbOn]} /></View>
    </Pressable>)}</View>}
    <Pressable accessibilityRole="button" disabled={busy || (accountPage === 'category' && !category)} onPress={() => { if (accountPage === 'category' && type === 'business') setAccountPage('contacts'); else void save('account-type', { profileType: type, category, contactButtons: type === 'business' ? contacts : [] }); }} style={[accountStyles.continue, (busy || (accountPage === 'category' && !category)) && accountStyles.stepDisabled]}><Text style={accountStyles.continueText}>{accountPage === 'category' && type === 'business' ? 'Next' : 'Continue'}</Text></Pressable>
    <Pressable accessibilityRole="button" disabled={busy} onPress={back} style={accountStyles.skip}><Text style={accountStyles.skipText}>Back</Text></Pressable>
    {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}{busy && <ActivityIndicator color="#9CCBFF" />}
  </ScrollView></SafeAreaView>;
  if (data && stage === 'account-type') return <SafeAreaView style={accountStyles.safe}><ScrollView contentContainerStyle={accountStyles.body} keyboardShouldPersistTaps="handled">
    <Text style={accountStyles.title}>How will you use @seen?</Text>
    <Text style={accountStyles.subtitle}>Everyone can share and earn. This only sets which tools you see — change it anytime in Settings.</Text>
    <View style={accountStyles.options}>{([
      { id: 'personal', label: 'Personal', description: 'Share your life and follow people. Gifts, Dream and paid Seens included.' },
      { id: 'creator', label: 'Creator', description: 'For people building an audience. Adds World, Direct Access, Grow and insights.' },
      { id: 'business', label: 'Business', description: 'For brands, shops and places. Everything creators get, plus contact buttons and offers.' },
    ] as const).map(option => <Pressable key={option.id} accessibilityRole="radio" accessibilityState={{ checked: type === option.id }} disabled={busy} onPress={() => { if (type !== option.id) { setType(option.id); setCategory(''); } }} style={[accountStyles.card, type === option.id && accountStyles.cardSelected]}>
      <View style={accountStyles.icon}>{option.id === 'business' ? <MaterialCommunityIcons name="storefront-outline" size={18} color="#AAA" /> : <Feather name={option.id === 'personal' ? 'user' : 'star'} size={18} color={type === option.id ? '#B9DFFF' : '#AAA'} />}</View>
      <View style={accountStyles.copy}><Text style={accountStyles.label}>{option.label}</Text><Text style={accountStyles.description}>{option.description}</Text></View>
      <View style={accountStyles.radio}>{type === option.id && <View style={accountStyles.radioDot} />}</View>
    </Pressable>)}</View>
    <Pressable accessibilityRole="button" disabled={busy} onPress={() => type === 'personal' ? save('account-type', { profileType: type, category: '', contactButtons: [] }) : setAccountPage('category')} style={[accountStyles.continue, busy && s.disabled]}><Text style={accountStyles.continueText}>Continue</Text></Pressable>
    <Pressable accessibilityRole="button" disabled={busy} onPress={() => save('account-type', { profileType: 'personal', category: '', contactButtons: [] })} style={accountStyles.skip}><Text style={accountStyles.skipText}>Not now</Text></Pressable>
    {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}{busy && <ActivityIndicator color="#9CCBFF" />}
  </ScrollView></SafeAreaView>;
  return <SafeAreaView style={s.safe}><View style={s.header}><Pressable accessibilityLabel="Go back" disabled={busy || steps.indexOf(stage) <= 0} onPress={back}><Text style={s.link}>‹ Back</Text></Pressable><Text style={s.brand}>@seen</Text><Pressable disabled={busy} onPress={onLogout}><Text style={s.muted}>Log out</Text></Pressable></View><View style={s.progress}>{steps.map((step, i) => <View key={step} style={[s.bar, i <= steps.indexOf(stage) && s.blueBar]} />)}</View><ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
    {!data ? <>{!error && <ActivityIndicator color="#9CCBFF" />}</> : <><Text style={s.eyebrow}>MAKE IT YOURS</Text><Text style={s.title}>{headings[stage]?.[0] || 'Welcome to @seen'}</Text><Text style={s.subtitle}>{headings[stage]?.[1]}</Text>
    {stage === 'ticket' && <><View style={s.ticket}><Text style={s.brand}>@seen</Text><Text style={s.eyebrow}>FIRST CHAPTER · MEMBER TICKET</Text><Text style={s.big}>#{String(data.user.memberNumber || '').padStart(6, '0')}</Text><Text style={s.option}>{data.user.name}</Text><Text style={s.muted}>@{data.user.username}</Text><Text style={s.subtitle}>You were here at the beginning.</Text></View>{button('Keep my ticket', () => save('ticket'))}</>}
    {stage === 'complete' && button('Enter @seen', () => save('complete'))}</>}
    {error ? <View accessibilityRole="alert"><Text style={s.error}>{error}</Text>{!data && button('Try again', load)}</View> : null}{busy && <ActivityIndicator color="#9CCBFF" style={{ marginTop: 16 }} />}
  </ScrollView></SafeAreaView>;
}
const s = StyleSheet.create({ safe: { flex: 1, backgroundColor: '#0A0C0F' }, flex: { flex: 1 }, header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20 }, brand: { color: '#9CCBFF', fontSize: 22, fontWeight: '900' }, progress: { flexDirection: 'row', gap: 5, paddingHorizontal: 20 }, bar: { flex: 1, height: 3, borderRadius: 3, backgroundColor: '#252B33' }, blueBar: { backgroundColor: '#9CCBFF' }, body: { padding: 22, paddingBottom: 50 }, eyebrow: { color: '#8B97A8', letterSpacing: 2, fontSize: 10, fontWeight: '700', marginTop: 24, marginBottom: 12 }, title: { color: '#FFF', fontSize: 30, fontWeight: '900', letterSpacing: -.8 }, subtitle: { color: '#A0A6AE', fontSize: 14, lineHeight: 22, marginTop: 12, marginBottom: 20 }, text: { color: '#FFF', fontSize: 14 }, muted: { color: '#8B97A8', fontSize: 12, lineHeight: 19 }, link: { color: '#9CCBFF', fontSize: 14, paddingVertical: 8 }, button: { backgroundColor: '#9CCBFF', padding: 18, borderRadius: 17, alignItems: 'center', marginTop: 16 }, buttonText: { color: '#0A0C0F', fontSize: 15, fontWeight: '800' }, disabled: { opacity: .45 }, panel: { backgroundColor: '#151A21', borderRadius: 22, borderWidth: 1, borderColor: '#272E38', padding: 20, marginTop: 14, gap: 8 }, option: { color: '#FFF', fontSize: 17, fontWeight: '700' }, big: { color: '#9CCBFF', fontSize: 42, fontWeight: '900', marginVertical: 18 }, grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 16 }, interest: { width: '48%', height: 142, backgroundColor: '#202936', borderRadius: 18, overflow: 'hidden', borderWidth: 2, borderColor: 'transparent' }, selected: { borderColor: '#9CCBFF' }, interestImage: { width: '100%', height: '100%' }, shade: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0,0,0,.28)' }, interestLabel: { position: 'absolute', bottom: 14, left: 12, color: '#FFF', fontSize: 15, fontWeight: '800' }, wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, chip: { borderWidth: 1, borderColor: '#343E4C', borderRadius: 24, paddingHorizontal: 15, paddingVertical: 12 }, chosen: { backgroundColor: '#9CCBFF' }, dark: { color: '#0A0C0F', fontSize: 14 }, photo: { alignSelf: 'center', width: 160, height: 160, borderRadius: 80, backgroundColor: '#1C2633', alignItems: 'center', justifyContent: 'center', marginVertical: 35, overflow: 'hidden' }, avatar: { width: 160, height: 160 }, person: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16, borderBottomWidth: 1, borderColor: '#222A34' }, smallAvatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#243044' }, ticket: { backgroundColor: '#182638', borderWidth: 1, borderColor: '#9CCBFF', borderRadius: 26, padding: 26, marginTop: 30 }, error: { color: '#F17878', fontSize: 13, lineHeight: 21, marginTop: 18 } });


const accountStyles = StyleSheet.create({
  stepTitle: { color: '#FFF', fontSize: 20, fontWeight: '700', letterSpacing: -.3 },
  stepSubtitle: { color: '#FFFFFF9E', fontSize: 14, lineHeight: 20.3, marginTop: 4, marginBottom: 12 },
  categories: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  category: { paddingVertical: 9, paddingHorizontal: 14, borderRadius: 999, backgroundColor: '#FFFFFF0F' },
  categorySelected: { backgroundColor: '#9CCBFF' },
  categoryText: { color: '#FFF', fontSize: 13, fontWeight: '600' },
  categoryTextSelected: { color: '#0A0C0F' },
  stepDisabled: { opacity: .35 },
  contactRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
  contactIcon: { width: 30, alignItems: 'center' },
  contactLabel: { flex: 1, marginLeft: 10, color: '#FFF', fontSize: 13.5, fontWeight: '700' },
  switch: { width: 46, height: 28, borderRadius: 14, borderWidth: 1, borderColor: '#FFFFFF14', backgroundColor: '#181D25', justifyContent: 'center', paddingHorizontal: 3 },
  switchOn: { backgroundColor: '#9CCBFF', borderColor: '#9CCBFF' },
  switchThumb: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#FFFFFF99' },
  switchThumbOn: { alignSelf: 'flex-end', backgroundColor: '#0A0C0F' },
  safe: { flex: 1, backgroundColor: '#0A0D10' },
  body: { paddingHorizontal: 22, paddingTop: 44, paddingBottom: 32 },
  title: { color: '#FFF', fontSize: 25, lineHeight: 30, fontWeight: '900', letterSpacing: -.7 },
  subtitle: { color: '#AAA', fontSize: 13, lineHeight: 22, marginTop: 8, marginBottom: 10 },
  options: { gap: 10 },
  card: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 15, minHeight: 107, borderRadius: 16, borderWidth: 1, borderColor: '#25282B', backgroundColor: '#141719' },
  cardSelected: { backgroundColor: '#161D24', borderColor: '#719BC3' },
  icon: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#FFFFFF0D', alignItems: 'center', justifyContent: 'center', marginTop: -2 },
  copy: { flex: 1 },
  label: { color: '#FFF', fontSize: 14, lineHeight: 19, fontWeight: '800', marginBottom: 3 },
  description: { color: '#AAA', fontSize: 12, lineHeight: 19 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1, borderColor: '#45494D', marginTop: 6, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#9CCBFF' },
  continue: { height: 47, borderRadius: 14, backgroundColor: '#9CCBFF', alignItems: 'center', justifyContent: 'center', marginTop: 16 },
  continueText: { color: '#070B10', fontSize: 14, fontWeight: '700' },
  skip: { alignItems: 'center', justifyContent: 'center', minHeight: 44 },
  skipText: { color: '#AAA', fontSize: 12 },
});
