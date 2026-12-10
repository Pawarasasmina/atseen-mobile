import { useRef, useState } from 'react';
import { findOnboardingContacts } from '../services/onboardingContacts';
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { resolveMediaUrl } from '../services/api';
import type { SuggestedPerson } from '../services/onboardingTypes';
type Props = { people: SuggestedPerson[]; selected: string[]; city?: string; busy: boolean; loading: boolean; error: string; onFollow: (person: SuggestedPerson) => void; onContinue: () => void; onSkip: () => void; onRetry: () => void };
export function OnboardingFeedScreen({ people, selected, city, busy, loading, error, onFollow, onContinue, onSkip, onRetry }: Props) {
  const [matches, setMatches] = useState<SuggestedPerson[] | null>(null), [finding, setFinding] = useState(false), [contactError, setContactError] = useState('');
  const findingLock = useRef(false);
  const find = async () => {
    if (findingLock.current) return;
    findingLock.current = true; setFinding(true); setContactError('');
    try { setMatches(await findOnboardingContacts()); }
    catch (error) { setContactError(error instanceof Error ? error.message : 'Could not find contacts. Please retry.'); }
    finally { findingLock.current = false; setFinding(false); }
  };
  const askContacts = () => Alert.alert('Find friends from contacts', 'With your permission, phone numbers are sent to match existing accounts. Contact names are not uploaded and numbers are not saved. Nothing is posted.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Find friends', onPress: () => { void find(); } }]);
  const rows = [...(matches || []), ...people.filter(person => !matches?.some(match => String(match.id || match._id) === String(person.id || person._id)))];
  const remaining = Math.max(0, 5 - selected.length);
  return <SafeAreaView style={s.safe}><View style={s.body}>
    <Text style={s.title}>Fill your feed</Text><Text style={s.subtitle}>Follow 5 people to start. Change it anytime.</Text>
    <View style={s.contacts}><View style={s.contactsIcon}><Feather name="users" size={20} color="#D5E7FA" /></View><View style={s.contactCopy}><Text style={s.contactTitle}>Friends from your contacts</Text><Text style={s.detail}>{'See who\u2019s already here \u00b7 nothing is posted'}</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Find friends from contacts" disabled={busy || finding} onPress={askContacts} style={s.find}><Text style={s.findText}>{finding ? 'Finding...' : 'Find'}</Text></Pressable></View>
    {contactError ? <Text accessibilityRole="alert" style={s.error}>{contactError}</Text> : null}
    {matches ? <Text style={s.detail}>{matches.length ? matches.length + ' people from your contacts shown first' : 'No new matches in the contacts you shared. Try saving numbers with their country code.'}</Text> : null}
    <Text style={s.eyebrow}>{city ? `FOR YOU \u00b7 ${city.toUpperCase()}` : 'FOR YOU'}</Text>
    <ScrollView style={s.list} contentContainerStyle={s.listContent} showsVerticalScrollIndicator={false}>
      {loading ? <ActivityIndicator color="#9CCBFF" /> : rows.map(person => { const id = String(person.userId || person.id || person._id || ''); const following = selected.includes(id); const detail = [person.category || person.categories?.[0] || person.bio, person.location?.city].filter(Boolean).join(' \u00b7 '); return <View key={id} style={s.person}>
        {person.avatar ? <Image source={{ uri: resolveMediaUrl(person.avatar) }} style={s.avatar} /> : <View style={[s.avatar, s.avatarFallback]}><Feather name="user" size={22} color="#9CCBFF" /></View>}
        <View style={s.personCopy}><Text numberOfLines={1} style={s.handle}><Text style={s.blue}>@</Text>{person.username || person.name}</Text>{detail ? <Text numberOfLines={1} style={s.detail}>{detail}</Text> : null}</View>
        <Pressable accessibilityRole="button" accessibilityLabel={`${following ? 'Unfollow' : 'Follow'} ${person.username || person.name}`} accessibilityState={{ selected: following }} disabled={busy || !person.username || !id || (!following && selected.length >= 10)} onPress={() => onFollow(person)} style={[s.follow, following && s.following]}><Text style={[s.followText, following && s.followingText]}>{following ? 'Following' : 'Follow'}</Text></Pressable>
      </View>; })}
      {!loading && !people.length ? <Text style={s.empty}>No suggestions yet. You can find people after onboarding.</Text> : null}
    </ScrollView>
    {error ? <Pressable accessibilityRole="button" disabled={busy} onPress={onRetry}><Text accessibilityRole="alert" style={s.error}>{error}</Text><Text style={s.retry}>Retry suggestions</Text></Pressable> : null}
    <View style={s.progress}>{Array.from({ length: 5 }, (_, i) => <View key={i} style={[s.bar, i < selected.length && s.barSelected]} />)}</View>
    <Pressable accessibilityRole="button" disabled={busy || loading || remaining > 0} onPress={onContinue} style={[s.continue, (remaining > 0 || busy || loading) && s.disabled]}>{busy ? <ActivityIndicator color="#9CCBFF" /> : <Text style={[s.continueText, remaining > 0 && s.disabledText]}>{remaining ? `${remaining} more to go` : 'Continue'}</Text>}</Pressable>
    <Pressable accessibilityRole="button" disabled={busy} onPress={onSkip} style={s.skip}><Text style={s.skipText}>Not now</Text></Pressable>
  </View></SafeAreaView>;
}
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#0A0C0F' }, body: { flex: 1, paddingHorizontal: 22, paddingTop: 38, paddingBottom: 14 }, title: { color: '#FFF', fontSize: 28, fontWeight: '800', letterSpacing: -.6 }, subtitle: { color: '#FFFFFF9E', fontSize: 14, marginTop: 8, lineHeight: 20 },
  contacts: { flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: '#FFFFFF05', borderWidth: 1, borderColor: '#FFFFFF1A', borderRadius: 18, padding: 14, marginTop: 20 }, contactsIcon: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: '#27333E' }, contactCopy: { flex: 1 }, contactTitle: { fontSize: 14, fontWeight: '800', lineHeight: 19, color: '#FFF', marginBottom: 3 }, detail: { color: '#FFFFFF66', fontSize: 11.5, lineHeight: 16 }, find: { backgroundColor: '#FFFFFF1A', paddingVertical: 8, paddingHorizontal: 13, borderRadius: 18 }, findText: { color: '#FFF', fontWeight: '700', fontSize: 12 },
  eyebrow: { color: '#FFFFFF66', fontSize: 11, letterSpacing: 1, fontWeight: '700', marginTop: 24, marginBottom: 10 }, list: { flex: 1 }, listContent: { paddingBottom: 6 }, person: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64 }, avatar: { width: 46, height: 46, borderRadius: 23 }, avatarFallback: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#1D2731' }, personCopy: { flex: 1, minWidth: 0 }, handle: { color: '#FFF', fontSize: 14, fontWeight: '800', marginBottom: 2 }, blue: { color: '#9CCBFF' }, follow: { width: 84, height: 32, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: '#9CCBFF' }, followText: { color: '#0A0C0F', fontSize: 12, fontWeight: '700' }, following: { backgroundColor: '#FFFFFF12', borderWidth: 1, borderColor: '#FFFFFF29' }, followingText: { color: '#FFF' },
  progress: { flexDirection: 'row', gap: 4, marginBottom: 12, marginTop: 4 }, bar: { flex: 1, height: 3, borderRadius: 3, backgroundColor: '#FFFFFF26' }, barSelected: { backgroundColor: '#9CCBFF' }, continue: { height: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: '#9CCBFF' }, disabled: { backgroundColor: '#1E2124' }, continueText: { color: '#0A0C0F', fontSize: 14, fontWeight: '800' }, disabledText: { color: '#FFFFFF99' }, skip: { minHeight: 44, alignItems: 'center', justifyContent: 'center' }, skipText: { color: '#FFFFFF66', fontSize: 12 }, empty: { color: '#FFFFFF9E', fontSize: 13, lineHeight: 20, paddingVertical: 20 }, error: { color: '#F17878', fontSize: 12, lineHeight: 18 }, retry: { color: '#9CCBFF', fontSize: 12, paddingVertical: 8 },
});
