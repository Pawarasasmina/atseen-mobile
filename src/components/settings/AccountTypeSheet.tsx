import { useRef, useState } from 'react';
import type { ComponentProps } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import Svg, { Path } from 'react-native-svg';
import { api } from '../../services/api';
import type { AccountSettings, AccountType } from '../../services/settingsTypes';

type Step = 'types' | 'confirm' | 'category' | 'contacts' | 'success';
type IconName = ComponentProps<typeof Feather>['name'];
const names = { personal: 'Personal', creator: 'Creator', business: 'Business' };
const descriptions = {
  personal: 'Share your life and follow people. Gifts, Dream and paid Seens included.',
  creator: 'For people building an audience. Adds World, Direct Access, Grow and insights.',
  business: 'For brands, shops and places. Everything creators get, plus contact buttons and offers.',
};
const categories = {
  creator: ['Digital creator', 'Coach', 'Traveler', 'Artist', 'Musician', 'Athlete', 'Chef', 'Educator'],
  business: ['Shop', 'Café & restaurant', 'Studio & salon', 'Fitness club', 'Hotel & travel', 'Media & news', 'Services', 'Brand'],
};
function TypeIcon({ type, size = 18, color = '#BFE3FF' }: { type: AccountType; size?: number; color?: string }) {
  return type === 'business' ? <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><Path d="M3 9l1.5-5h15L21 9M3 9h18v2a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0zM5 13v8h14v-8M10 21v-5h4v5" /></Svg> : <Feather name={type === 'personal' ? 'user' : 'star'} size={size} color={color} />;
}
function Effect({ icon, title, detail, removed }: { icon: IconName; title: string; detail?: string; removed?: boolean }) {
  return <View style={s.effect}><View style={[s.effectIcon, removed && s.removedIcon]}><Feather name={icon} size={15} color={removed ? 'rgba(255,255,255,.4)' : '#BFE3FF'} /></View><View style={s.flex}><Text style={s.effectTitle}>{title}</Text>{detail ? <Text style={s.effectDetail}>{detail}</Text> : null}</View></View>;
}

export function AccountTypeSheet({ account, onClose, onSaved, openWeb }: { account: AccountSettings; onClose: () => void; onSaved: (result: AccountSettings) => void; openWeb: (path: string) => void }) {
  const current = account.account.profileAccountType || 'personal';
  const currentCategory = account.account.profileCategory || '';
  const contacts = account.account.businessContactButtonsConfigured ? account.account.businessContactButtons || [] : ['call', 'directions'];
  const [step, setStep] = useState<Step>('types');
  const [draft, setDraft] = useState<AccountType>(current);
  const [category, setCategory] = useState(currentCategory);
  const [buttons, setButtons] = useState<string[]>(contacts);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const locked = useRef(false);
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const changeStep = (next: Step) => { if (!locked.current) { setError(''); setStep(next); } };
  const close = () => { if (!locked.current) onClose(); };
  const selectType = (type: AccountType) => {
    if (type === current && type === 'personal') return close();
    setDraft(type); setCategory(type === current ? currentCategory : '');
    setButtons(type === current ? contacts : ['call', 'directions']);
    changeStep(type === current ? 'category' : 'confirm');
  };
  const save = async (includeContacts = false) => {
    if (locked.current || (draft !== 'personal' && !category)) return;
    locked.current = true; setBusy(true); setError('');
    try {
      const result = await api.updateAccountSettings({ profileAccountType: draft, profileCategory: draft === 'personal' ? '' : category, confirmSwitch: draft !== current, ...(draft === 'business' && includeContacts ? { businessContactButtons: buttons } : {}) });
      // Keep the success sheet open only for a newly selected professional type.
      const showSuccess = draft !== current && draft !== 'personal';
      onSaved(result);
      if (showSuccess) setStep('success'); else onClose();
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to save. Please try again.'); }
    finally { locked.current = false; setBusy(false); }
  };
  const primary = (title: string, action: () => void, disabled = false) => <Pressable accessibilityRole="button" disabled={busy || disabled} onPress={action} style={[s.primary, (busy || disabled) && s.disabled]}>{busy ? <ActivityIndicator color="#0A0C0F" accessibilityLabel="Saving account type" /> : <Text style={s.primaryText}>{title}</Text>}</Pressable>;
  const link = (title: string, action: () => void) => <Pressable accessibilityRole="button" disabled={busy} onPress={action} style={s.link}><Text style={s.linkText}>{title}</Text></Pressable>;
  const header = (title: string, detail?: string) => <><Text accessibilityRole="header" style={s.title}>{title}</Text>{detail ? <Text style={s.subtitle}>{detail}</Text> : null}</>;
  const title = step === 'types' ? 'Account type' : step === 'category' ? 'Choose a category' : step === 'contacts' ? 'Contact buttons' : step === 'success' ? `You’re now a ${names[draft]} account` : `Switch to ${names[draft]} account?`;

  return <Modal transparent animationType="fade" statusBarTranslucent onRequestClose={close}>
    <View style={s.layer}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close account type" disabled={busy} onPress={close} style={s.dim} />
      <View accessibilityViewIsModal accessibilityLabel={title} style={[s.sheet, { maxHeight: height * .88 }]}>
        <ScrollView key={step} bounces={false} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={s.scroll} contentContainerStyle={[s.content, { paddingBottom: 36 + insets.bottom }]}>
          <View accessible={false} style={s.handle} />
          {step === 'types' ? <>
            {header('Account type', 'Everyone can earn. Your type only changes which tools you see.')}
            <View accessibilityRole="radiogroup" accessibilityLabel="Account types">
              {(['personal', 'creator', 'business'] as const).map(type => <Pressable key={type} accessibilityRole="radio" accessibilityLabel={`${names[type]}${current === type ? ', Current' : ''}`} accessibilityState={{ checked: current === type, disabled: busy }} disabled={busy} onPress={() => selectType(type)} style={({ pressed }) => [s.card, current === type && s.currentCard, pressed && s.pressed]}>
                <View style={s.typeIcon}><TypeIcon type={type} color={current === type ? '#BFE3FF' : 'rgba(255,255,255,.62)'} /></View>
                <View style={s.flex}><View style={s.nameLine}><Text style={s.cardTitle}>{names[type]}</Text>{current === type ? <View style={s.badge}><Text style={s.badgeText}>Current</Text></View> : null}</View><Text style={s.cardDetail}>{descriptions[type]}</Text></View>
                <View style={[s.radio, current === type && s.currentRadio]}>{current === type ? <View style={s.radioDot} /> : null}</View>
              </Pressable>)}
            </View>
            {current !== 'personal' ? <Pressable accessibilityRole="button" accessibilityLabel={`Category, ${currentCategory || 'Not set'}`} disabled={busy} style={s.categoryRow} onPress={() => { setDraft(current); setCategory(currentCategory); changeStep('category'); }}><View style={s.flex}><Text style={s.categoryTitle}>Category</Text><Text style={s.categoryDetail}>{currentCategory || 'Not set'}</Text></View><Feather name="chevron-right" size={14} color="rgba(255,255,255,.4)" /></Pressable> : null}
            {current === 'business' ? <Pressable accessibilityRole="button" accessibilityLabel="Contact buttons" disabled={busy} style={[s.categoryRow, { marginTop: 0 }]} onPress={() => { setDraft('business'); setCategory(currentCategory); setButtons(contacts); changeStep('contacts'); }}><View style={s.flex}><Text style={s.categoryTitle}>Contact buttons</Text><Text style={s.categoryDetail}>{contacts.length} on your profile</Text></View><Feather name="chevron-right" size={14} color="rgba(255,255,255,.4)" /></Pressable> : null}
            <View style={s.footer}><Text style={s.footerText}>Switch anytime — nothing is deleted.</Text></View>
          </> : step === 'category' ? <>
            {header('Choose a category', 'Shown under your name. You can change it anytime.')}
            <View accessibilityLabel="Categories" style={s.chips}>{categories[draft === 'business' ? 'business' : 'creator'].map(value => <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: category === value, disabled: busy }} disabled={busy} onPress={() => { setCategory(value); setError(''); }} style={[s.chip, category === value && s.selectedChip]}><Text style={[s.chipText, category === value && s.selectedChipText]}>{value}</Text></Pressable>)}</View>
            {primary(draft === current ? 'Save' : draft === 'business' ? 'Next' : 'Switch to Creator', () => draft === 'business' && draft !== current ? changeStep('contacts') : void save(), !category)}
            {link(draft === current ? 'Cancel' : 'Back', () => changeStep(draft === current ? 'types' : 'confirm'))}
          </> : step === 'contacts' ? <>
            {header('Contact buttons', 'Shown under your name. People reach you in one tap.')}
            <View style={{ marginTop: 8 }}>{([['call', 'phone', 'Call'], ['directions', 'map-pin', 'Directions'], ['website', 'link', 'Website']] as const).map(([key, icon, label]) => <Pressable key={key} accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: buttons.includes(key), disabled: busy }} disabled={busy} style={s.contactRow} onPress={() => setButtons(old => old.includes(key) ? old.filter(value => value !== key) : [...old, key])}><Feather name={icon} size={18} color="rgba(255,255,255,.62)" /><Text style={[s.categoryTitle, s.flex]}>{label}</Text><View style={[s.toggle, buttons.includes(key) && s.toggleOn]}><View style={[s.toggleKnob, buttons.includes(key) && { alignSelf: 'flex-end' }]} /></View></Pressable>)}</View>
            {primary(draft === current ? 'Save' : 'Switch to Business', () => void save(true))}
            {link(draft === current ? 'Cancel' : 'Back', () => changeStep(draft === current ? 'types' : 'category'))}
          </> : step === 'success' ? <View style={s.success}>
            <View style={s.successIcon}><Feather name="check" size={24} color="#8FDDAF" /></View>
            <Text style={[s.title, s.center, { marginTop: 12 }]}>{title}</Text><Text style={[s.subtitle, s.center, { marginTop: 6 }]}>Your new tools are in your dashboard.</Text>
            {primary(`Open ${names[draft]} dashboard`, () => { close(); openWeb('/studio'); })}
            {link('Done', close)}
          </View> : <>
            <View style={s.confirmIcon}><TypeIcon type={draft} size={24} /></View><Text style={[s.title, s.center, { marginTop: 12 }]}>{title}</Text>
            <View style={{ marginTop: 10 }}>
              {draft === 'personal' ? <><Effect icon="minus" title="World and Direct Access are hidden" detail="Current subscribers keep access until their month ends." removed /><Effect icon="minus" title="Grow and insights turn off" removed /><Effect icon="minus" title="Category and contact buttons are removed" removed /><Effect icon="check" title="Gifts, Dream, paid Seens and payouts keep working" /></> : <>
                {current === 'personal' ? <><Effect icon="globe" title="World" detail="A monthly subscription to everything you share" /><Effect icon="message-circle" title="Direct Access" detail="Paid questions and calls" /><Effect icon="bar-chart-2" title="Grow and insights" detail="Your link, who joined and how your content does" /></> : null}
                {draft === 'business' ? <Effect icon="tag" title="Contact buttons and offers" detail="Call, directions, website — under your name" /> : current === 'business' ? <Effect icon="minus" title="Contact buttons and offers are removed" removed /> : null}
                {current !== 'personal' ? <Effect icon="check" title="World, Direct Access and Grow stay on" /> : null}
              </>}
            </View>
            <Text style={s.preserved}>Your profile, followers and earnings stay the same.</Text>
            {primary(draft === 'personal' ? 'Switch to Personal' : 'Continue', () => draft === 'personal' ? void save() : changeStep('category'))}
            {link('Cancel', () => changeStep('types'))}
          </>}
          {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
        </ScrollView>
      </View>
    </View>
  </Modal>;
}

const s = StyleSheet.create({
  layer: { flex: 1, justifyContent: 'flex-end' }, dim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0,0,0,.6)' },
  sheet: { position: 'relative', zIndex: 1, backgroundColor: '#0A0C0F', borderTopLeftRadius: 16, borderTopRightRadius: 16, overflow: 'hidden' }, scroll: { flexGrow: 0 },
  content: { paddingTop: 8, paddingHorizontal: 20 }, handle: { width: 32, height: 4, borderRadius: 4, backgroundColor: 'rgba(255,255,255,.28)', alignSelf: 'center', marginTop: 4, marginBottom: 16 },
  title: { color: '#FFF', fontSize: 20, fontWeight: '700', letterSpacing: -.3, lineHeight: 25 },
  subtitle: { color: 'rgba(255,255,255,.62)', fontSize: 14, lineHeight: 20.3, marginTop: 4 }, flex: { flex: 1, minWidth: 0 },
  card: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginTop: 10, paddingVertical: 14, paddingLeft: 16, paddingRight: 14, borderWidth: 1.5, borderColor: 'rgba(255,255,255,.07)', borderRadius: 16, backgroundColor: 'rgba(255,255,255,.04)' },
  currentCard: { backgroundColor: 'rgba(156,203,255,.08)', borderColor: 'rgba(156,203,255,.55)' }, pressed: { opacity: .7 },
  typeIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,.06)' },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }, cardTitle: { color: '#FFF', fontSize: 15, fontWeight: '700', lineHeight: 19 },
  cardDetail: { color: 'rgba(255,255,255,.62)', fontSize: 12.5, lineHeight: 18.75, marginTop: 3 }, badge: { paddingVertical: 2, paddingHorizontal: 8, borderRadius: 20, backgroundColor: 'rgba(255,255,255,.06)' }, badgeText: { color: 'rgba(255,255,255,.4)', fontSize: 10.5, lineHeight: 13, fontWeight: '700' },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: 'rgba(255,255,255,.22)', marginTop: 8, alignItems: 'center', justifyContent: 'center' }, currentRadio: { borderWidth: 0, backgroundColor: '#0E1520' }, radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#9CCBFF' },
  categoryRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8, paddingVertical: 13, paddingHorizontal: 2 }, categoryTitle: { color: '#FFF', fontSize: 13.5, fontWeight: '600', lineHeight: 20 }, categoryDetail: { fontSize: 12.5, lineHeight: 20, color: 'rgba(255,255,255,.4)' },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,.08)', marginTop: 2, paddingTop: 16 }, footerText: { fontSize: 11.5, lineHeight: 17, color: 'rgba(255,255,255,.4)', textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }, chip: { paddingVertical: 9, paddingHorizontal: 14, borderRadius: 999, backgroundColor: 'rgba(255,255,255,.06)' }, selectedChip: { backgroundColor: '#9CCBFF' }, chipText: { color: '#FFF', fontSize: 13, fontWeight: '600', lineHeight: 18 }, selectedChipText: { color: '#0A0C0F' },
  primary: { minHeight: 50, marginTop: 16, padding: 15, borderRadius: 14, backgroundColor: '#9CCBFF', alignItems: 'center', justifyContent: 'center' }, primaryText: { color: '#0A0C0F', fontSize: 15, fontWeight: '600', lineHeight: 20, textAlign: 'center' }, disabled: { opacity: .5 }, link: { alignItems: 'center', paddingVertical: 4, marginTop: 8 }, linkText: { color: 'rgba(255,255,255,.62)', fontSize: 13, lineHeight: 19 },
  confirmIcon: { width: 52, height: 52, borderRadius: 26, backgroundColor: 'rgba(156,203,255,.1)', alignItems: 'center', justifyContent: 'center', alignSelf: 'center' }, center: { textAlign: 'center' },
  effect: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginVertical: 7 }, effectIcon: { width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(156,203,255,.1)', alignItems: 'center', justifyContent: 'center' }, removedIcon: { backgroundColor: 'rgba(255,255,255,.05)' }, effectTitle: { color: '#FFF', fontSize: 13.5, fontWeight: '600', lineHeight: 20 }, effectDetail: { color: 'rgba(255,255,255,.62)', fontSize: 12.5, lineHeight: 18, marginTop: 2 }, preserved: { color: 'rgba(255,255,255,.4)', fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 8 },
  contactRow: { flexDirection: 'row', alignItems: 'center', gap: 20, paddingVertical: 12 }, toggle: { width: 46, height: 28, padding: 4, borderRadius: 14, backgroundColor: '#34383F', justifyContent: 'center' }, toggleOn: { backgroundColor: '#9CCBFF' }, toggleKnob: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#0A0C0F' },
  success: { paddingTop: 6, paddingHorizontal: 4, paddingBottom: 2 }, successIcon: { width: 56, height: 56, borderRadius: 28, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(143,221,175,.12)' }, error: { color: '#FF969D', fontSize: 13, lineHeight: 20, marginTop: 14 },
});
