import { useNativeNavigation } from '../NativeNavigation';
import { useEffect, useState, type ComponentProps } from 'react';
import { AppState, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { api } from '../../services/api';
import { monetizationDestination, type MonetizationDestination } from '../../utils/monetizationPresentation';
import type { MonetizationSettings } from '../../services/settingsTypes';
import { formatPayoutUsd as money } from '../../utils/ownershipPresentation';
import { useSettingsResource } from './useSettingsResource';
import { SettingsBottomSheet } from './SettingsBottomSheet';
import { GiftSettingsSheet } from './GiftSettingsSheet';
import { PayoutsPanel } from './PayoutsPanel';
import { SettingsButton as Button, SettingsFeedback as Feedback, SettingsRow as Row, SettingsToggle as Toggle, settingsStyles as shared } from './SettingsPrimitives';

type Icon = ComponentProps<typeof Feather>['name'];
type Sheet = 'eligibility' | 'gifts' | 'payouts' | 'holds' | null;
type Props = {
  data: MonetizationSettings; busy: boolean;
  run: (action: () => Promise<void>) => Promise<void>;
  onSaved: () => void; openWeb: (path: string) => void;
  onChange: (value: MonetizationSettings) => void;
  onAccountType: () => void; onDirectAccess: () => void; onDream: () => void; onVerification: () => void; onWorld: () => void; onBankSetup: () => void;
};
function countryName(country: string) {
  try { return /^[A-Z]{2}$/.test(country) ? new Intl.DisplayNames(['en'], { type: 'region' }).of(country) || country : country; }
  catch { return country; }
}
function Label({ children }: { children: string }) { return <Text style={s.label}>{children.toUpperCase()}</Text>; }
function Tool({ icon, title, detail, status, positive, onPress, disabled }: { icon: Icon; title: string; detail: string; status?: string; positive?: boolean; onPress: () => void; disabled: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={`${title}${status ? `, ${status}` : ''}`} disabled={disabled} onPress={onPress} style={({ pressed }) => [s.tool, pressed && { opacity: .65 }]}>
    <View style={s.icon}><Feather name={icon} size={16} color="rgba(255,255,255,.62)" /></View>
    <View style={s.copy}><Text style={s.rowTitle}>{title}</Text><Text style={s.detail}>{detail}</Text></View>
    {status ? <Text style={[s.status, positive && s.positive]}>{status}</Text> : <Feather name="chevron-right" size={12} color="rgba(255,255,255,.4)" />}
  </Pressable>;
}

export function MonetizationPanel({ data, busy, run, onSaved, openWeb: _openWeb, onChange, onAccountType, onDirectAccess, onDream, onVerification, onWorld, onBankSetup }: Props) {
  const { openAppLink: openWeb, nativeDestination } = useNativeNavigation();
  const wallet = useSettingsResource(api.getPayoutWallet);
  useEffect(() => { const sub = AppState.addEventListener('change', state => { if (state === 'active') void wallet.reload(); }); return () => sub.remove(); }, [wallet.reload]);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [sheetBusy, setSheetBusy] = useState(false), [payoutPage, setPayoutPage] = useState('overview');
  const [country, setCountry] = useState(data.country || ''), [dob, setDob] = useState(''), [terms, setTerms] = useState(false);
  const [sheetError, setSheetError] = useState('');
  const locked = busy || sheetBusy;
  const type = data.accountType[0].toUpperCase() + data.accountType.slice(1);
  const countryLabel = countryName(data.country);
  const close = () => { if (!locked) { setSheet(null); void wallet.reload(); onSaved(); } };
  const eligibility = () => {
    if (data.accountType === 'personal') { onAccountType(); return; }
    setCountry(data.country || ''); setDob(''); setTerms(false); setSheetError(''); setSheet('eligibility');
  };
  const setup = () => {
    if (data.accountType === 'personal') { onAccountType(); return; }
    if (!data.hasDateOfBirth || !data.country || !data.eligibility.terms || !data.eligibility.age || !data.policy.enabled) { eligibility(); return; }
    if (data.verified && !data.eligibility.country) onBankSetup();
    else onVerification();
  };
  const navigate = (row: Exclude<MonetizationDestination, 'eligibility'>) => {
    const destination = monetizationDestination(row, data);
    switch (destination) {
      case 'accountType': onAccountType(); break;
      case 'eligibility': eligibility(); break;
      case 'verification': onVerification(); break;
      case 'gifts': setSheet('gifts'); break;
      case 'dream': onDream(); break;
      case 'directAccess': onDirectAccess(); break;
      case 'paidSeens': openWeb('/create/seen'); break;
      case 'world': onWorld(); break;
      case 'payouts': setSheet('payouts'); if (wallet.error) void wallet.reload(); break;
      case 'holds': setSheet('holds'); break;
    }
  };
  const check = (passed: boolean, title: string, detail: string, onPress: () => void) => <Pressable key={title} accessibilityRole="button" accessibilityLabel={`${title}, ${passed ? 'Complete' : 'Required'}`} disabled={locked} onPress={onPress} style={s.check}>
    <View style={[s.checkIcon, passed && s.passed]}><Feather name={passed ? 'check' : 'lock'} size={14} color={passed ? '#8FDDAF' : 'rgba(255,255,255,.4)'} /></View><View style={s.checkCopy}><Text style={s.rowTitle}>{title}</Text><Text style={s.detail}>{detail}</Text></View>
  </Pressable>;
  const balance = wallet.data?.wallet;
  const payoutDetail = wallet.loading && !balance ? 'Loading balance…' : wallet.error || !balance ? 'Balance unavailable · tap to retry' : `Available ${money(balance.availableIncomeUsd)}${(balance.pendingIncomeUsd || 0) > 0 ? ` · ${money(balance.pendingIncomeUsd)} clearing` : ''}`;
  const toolStatus = (key: string, switchable = false) => data.tools[key] ? 'On' : switchable && data.accountType === 'personal' ? 'Switch ›' : key === 'gifts' || key === 'dream' ? 'Off' : 'Set up ›';
  return <>
    <LinearGradient colors={data.enabled ? ['rgba(110,207,151,.12)', 'rgba(110,207,151,.02)'] : ['#12151B', '#12151B']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[s.summary, data.enabled && s.enabled]}>
      <View style={s.summaryRow}><View style={[s.summaryIcon, data.enabled && s.passed]}><Feather name={data.enabled ? 'check' : 'gift'} size={18} color={data.enabled ? '#8FDDAF' : '#9CCBFF'} /></View><View style={s.copy}><Text style={s.summaryTitle}>{data.enabled ? 'You can earn on @seen' : 'Earning is off'}</Text><Text style={s.summaryDetail}>{data.enabled ? `${type}${countryLabel ? ` · ${countryLabel}` : ''}` : 'Complete eligibility and verification to start earning'}</Text></View></View>
      {!data.enabled ? <Button title="Complete eligibility" primary disabled={locked} onPress={setup} /> : null}
    </LinearGradient>
    <Label>Eligibility</Label>
    {check(data.eligibility.age, '18 or older', data.hasDateOfBirth ? 'From your account details' : 'Date of birth not set', () => eligibility())}
    {check(data.eligibility.country, 'Payouts work in your country', countryLabel ? `${countryLabel}${data.eligibility.country ? '' : ' · awaiting review'}` : 'Not set', () => eligibility())}
    {check(data.eligibility.terms, data.eligibility.terms ? 'Monetization Terms accepted' : 'Accept Monetization Terms', 'Gifts are support, not payment for goods', () => eligibility())}
    {check(data.eligibility.standing, 'Account in good standing', data.eligibility.standing ? 'No active account restrictions' : 'Account restrictions apply', () => openWeb('/settings/support/help'))}
    <Label>Ways to earn</Label>
    <Tool icon="gift" title="Gifts" detail="On your profile, stories, chats and Seens" status={toolStatus('gifts')} positive={data.tools.gifts} disabled={locked} onPress={() => navigate('gifts')} />
    <Tool icon="star" title="Dream" detail="People back your goal" status={toolStatus('dream')} positive={data.tools.dream} disabled={locked} onPress={() => navigate('dream')} />
    <Tool icon="message-circle" title="Direct Access" detail="Paid questions and calls" status={toolStatus('directAccess', true)} positive={data.tools.directAccess} disabled={locked} onPress={() => navigate('directAccess')} />
    <Tool icon="lock" title="Paid Seens" detail="Free or paid — first chapter always free" status={toolStatus('paidSeens')} positive={data.tools.paidSeens} disabled={locked} onPress={() => navigate('paidSeens')} />
    <Tool icon="globe" title="World" detail="Monthly subscription to everything you share" status={toolStatus('world', true)} positive={data.tools.world} disabled={locked} onPress={() => navigate('world')} />
    {data.accountType === 'business' ? <Tool icon="tag" title="Offers" detail="Contact buttons and offers on the Wall" status={data.tools.offers ? 'On' : 'Off'} positive={data.tools.offers} disabled={locked} onPress={() => navigate('accountType')} /> : null}
    <Label>Payouts</Label>
    <Tool icon="home" title="Payouts" detail={payoutDetail} status={data.payoutsReady ? 'Verified' : 'Set up ›'} positive={data.payoutsReady} disabled={locked} onPress={() => navigate('payouts')} />
    <Tool icon="shield" title="Verification" detail="Badge and payouts · when you first withdraw" status={data.verified ? 'Verified' : 'Set up ›'} positive={data.verified} disabled={locked} onPress={() => navigate('verification')} />
    <Tool icon="shield" title="Holds & refunds" detail="How money clears, and what happens on a refund" disabled={locked} onPress={() => navigate('holds')} />
    <Tool icon="file-text" title="Account type" detail={`${type}${data.category ? ` · ${data.category}` : ''}`} disabled={locked} onPress={() => navigate('accountType')} />
    {sheet && sheet !== 'gifts' ? <SettingsBottomSheet title={sheet === 'eligibility' ? 'Complete eligibility' : sheet === 'holds' ? 'Holds & refunds' : 'Payouts'} busy={locked} onClose={close} pageKey={`${sheet}-${payoutPage}`} showScrollIndicator={sheet === 'holds' || (sheet === 'payouts' && payoutPage === 'holds')} closeLabel="Close monetization details">
      {sheet === 'payouts' || sheet === 'holds' ? <PayoutsPanel initialStep={sheet === 'holds' ? 'holds' : 'overview'} onBack={close} onClose={close} onSaved={onSaved} openWeb={openWeb} onBankSetup={() => { setSheet(null); onBankSetup(); }} onPageChange={setPayoutPage} onBusyChange={setSheetBusy} /> : <>
        <Text style={s.sheetTitle}>Complete eligibility</Text><Text style={shared.paragraph}>Confirm your details to start earning.</Text>
        {!data.policy.enabled ? <Text style={shared.paragraph}>Monetization is temporarily unavailable.</Text> : <>
          {data.hasDateOfBirth ? <Text style={shared.paragraph}>Date of birth: {data.dateOfBirth}</Text> : <><TextInput accessibilityLabel="Date of birth, YYYY-MM-DD" value={dob} onChangeText={setDob} editable={!busy} style={shared.input} placeholder="Date of birth · YYYY-MM-DD" placeholderTextColor="#747B85" maxLength={10} keyboardType="numbers-and-punctuation" /><Text style={shared.detail}>Your birthday is saved once.</Text></>}
          <Text style={shared.paragraph}>Payout country</Text>
          {data.payoutsReady && data.eligibility.country ? <Text style={shared.detail}>{countryLabel}</Text> : data.policy.supportedCountries.length ? <View style={shared.chips}>{data.policy.supportedCountries.map(value => <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: country === value }} disabled={busy} onPress={() => setCountry(value)} style={[shared.chip, country === value && shared.selected]}><Text style={shared.rowTitle}>{countryName(value)}</Text></Pressable>)}</View> : <TextInput accessibilityLabel="Payout country" value={country} onChangeText={setCountry} editable={!busy} style={shared.input} maxLength={80} placeholder="Country name or two-letter code" placeholderTextColor="#747B85" />}
          <Row title="Read Monetization Terms" disabled={busy} onPress={() => openWeb('/settings/support/terms')} />
          <Toggle title="I accept the Monetization Terms" detail="Gifts are support, not payment for goods" value={terms} disabled={busy} onChange={setTerms} />
          <Button title={busy ? 'Saving…' : 'Continue'} primary disabled={busy || !terms || !country.trim() || (!data.hasDateOfBirth && !/^\d{4}-\d{2}-\d{2}$/.test(dob))} onPress={() => void run(async () => {
            setSheetError('');
            try {
            const result = await api.updateMonetizationSettings({ country: country.trim(), dateOfBirth: data.hasDateOfBirth ? data.dateOfBirth || '' : dob, acceptTerms: terms, termsVersion: data.policy.termsVersion });
            onChange(result); setSheet(null); onSaved();
            if (!result.verified) onVerification();
            else if (!result.eligibility.country || !result.payoutsReady) onBankSetup();
            } catch (failure) { setSheetError(failure instanceof Error ? failure.message : 'Could not save eligibility. Please try again.'); }
          })} />
          {sheetError ? <Text accessibilityRole="alert" style={shared.error}>{sheetError}</Text> : null}
        </>}
        <Button title="Cancel" disabled={busy} onPress={close} />
      </>}
    </SettingsBottomSheet> : null}
    {sheet === 'gifts' ? <GiftSettingsSheet onClose={close} onSaved={() => onSaved()} /> : null}
  {nativeDestination}</>;
}

const s = StyleSheet.create({
  summary: { marginTop: 8, padding: 18, borderRadius: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,.08)' },
  enabled: { borderColor: 'rgba(110,207,151,.26)' }, summaryRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  summaryIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(156,203,255,.12)' },
  summaryTitle: { color: '#FFF', fontSize: 15, fontWeight: '700' }, summaryDetail: { marginTop: 2, color: 'rgba(255,255,255,.4)', fontSize: 11.5 },
  label: { marginTop: 18, marginBottom: 10, color: 'rgba(255,255,255,.4)', fontSize: 11, fontWeight: '600', letterSpacing: 1.6 },
  check: { flexDirection: 'row', alignItems: 'center', gap: 26, paddingVertical: 12 }, checkIcon: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,.06)' },
  passed: { backgroundColor: 'rgba(110,207,151,.14)' }, checkCopy: { flex: 1 }, copy: { flex: 1 },
  rowTitle: { color: '#FFF', fontSize: 13.5, fontWeight: '600', lineHeight: 21 }, detail: { color: 'rgba(255,255,255,.4)', fontSize: 12.5, lineHeight: 21 },
  tool: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 }, icon: { width: 30, alignItems: 'center', marginRight: 10 },
  status: { color: 'rgba(255,255,255,.4)', fontSize: 12, fontWeight: '700' }, positive: { color: '#8FDDAF' }, sheetTitle: { color: '#FFF', fontSize: 20, fontWeight: '700' },
});
