import { useEffect, useMemo, useState } from 'react';
import type { ComponentProps, ReactElement } from 'react';
import { ActivityIndicator, Modal as NativeModal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { api } from '../services/api';
import { colors } from '../theme';
import { CoinAmount } from './CoinAmount';
type CompatibleModalProps = Omit<ComponentProps<typeof NativeModal>, 'onRequestClose'> & { onRequestClose?: () => boolean | void };
const Modal = NativeModal as unknown as (props: CompatibleModalProps) => ReactElement;

const MESSAGE_PRICES = [50, 100, 200, 500];
const CALL_PRICES = [100, 300, 500, 800, 1500];
const CALL_LENGTHS = [2, 5, 10, 15, 20, 30];

export type DirectAccessSettings = {
  enabled: boolean;
  priceStars: number;
  callEnabled: boolean;
  callPriceStars: number;
  callDurationMinutes: number;
  callAutoDeclineAway: boolean;
  callsAvailable: boolean;
  callsUnavailableReason: string;
};

const defaults: DirectAccessSettings = { enabled: false, priceStars: 100, callEnabled: false, callPriceStars: 500, callDurationMinutes: 5, callAutoDeclineAway: false, callsAvailable: true, callsUnavailableReason: '' };

function Toggle({ checked, disabled, label, onChange }: { checked: boolean; disabled?: boolean; label: string; onChange: (value: boolean) => void }) {
  return <Pressable accessibilityLabel={label} accessibilityRole="switch" accessibilityState={{ checked, disabled }} disabled={disabled} onPress={() => onChange(!checked)} style={[s.toggle, checked && s.toggleOn]}><View style={[s.toggleKnob, checked && s.toggleKnobOn]} /></Pressable>;
}

function Coin({ active, value }: { active: boolean; value: number }) {
  return <CoinAmount color={active ? '#0A0C0F' : 'rgba(255,255,255,.74)'} size={10} value={value} />;
}

function Choices({ active, disabled, items, suffix, onSelect }: { active: number; disabled?: boolean; items: number[]; suffix?: string; onSelect: (value: number) => void }) {
  return <ScrollView contentContainerStyle={s.choices} horizontal showsHorizontalScrollIndicator={false}>{items.map((item) => <Pressable accessibilityRole="button" accessibilityState={{ selected: active === item, disabled }} disabled={disabled} key={item} onPress={() => onSelect(item)} style={[s.choice, active === item && s.choiceOn]}>{suffix ? <Text style={[s.choiceText, active === item && s.choiceTextOn]}>{item} {suffix}</Text> : <Coin active={active === item} value={item} />}</Pressable>)}</ScrollView>;
}

export function DirectAccessSettingsScreen({ creatorId, initial, onClose, onSaved, visible }: { creatorId: string; initial?: Partial<DirectAccessSettings>; onClose: () => void; onSaved?: (settings: DirectAccessSettings) => void; visible: boolean }) {
  const [form, setForm] = useState<DirectAccessSettings>({ ...defaults, ...initial });
  const [eligibility, setEligibility] = useState<{ allowed?: boolean; message?: string } | null>(null);
  const [rate, setRate] = useState(10);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const blocked = eligibility?.allowed === false;

  useEffect(() => {
    if (!visible || !creatorId) return;
    let current = true;
    setLoading(true); setError('');
    Promise.all([api.getDirectAccessOffer(creatorId), api.getWallet().catch(() => null)])
      .then(([offer, wallet]) => {
        if (!current) return;
        setForm({
          enabled: Boolean(offer.configuredEnabled ?? offer.enabled),
          priceStars: Number(offer.priceStars || 100),
          callEnabled: Boolean(offer.configuredCallEnabled ?? offer.callEnabled),
          callPriceStars: Number(offer.callPriceStars || 500),
          callDurationMinutes: Number(offer.callDurationMinutes || 5),
          callAutoDeclineAway: Boolean(offer.callAutoDeclineAway),
          callsAvailable: offer.callsAvailable !== false,
          callsUnavailableReason: offer.callsUnavailableReason || '',
        });
        setEligibility(offer.monetizationEligibility || null);
        if (Number(wallet?.wallet?.starsPerUsd) > 0) setRate(Number(wallet?.wallet?.starsPerUsd));
      })
      .catch((reason) => current && setError(reason instanceof Error ? reason.message : 'Could not load Direct Access settings.'))
      .finally(() => current && setLoading(false));
    return () => { current = false; };
  }, [creatorId, visible]);

  const messageUsd = form.priceStars / rate;
  const callUsd = form.callPriceStars / rate;
  const estimate = useMemo(() => (form.enabled && !blocked ? messageUsd * 12 : 0) + (form.callEnabled && !blocked ? callUsd * 4 : 0), [blocked, callUsd, form.callEnabled, form.enabled, messageUsd]);
  const money = (value: number) => `$${value.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  const update = (values: Partial<DirectAccessSettings>) => setForm((current) => ({ ...current, ...values }));
  const save = async () => {
    setBusy(true); setError('');
    const next = { ...form, enabled: blocked ? false : form.enabled, callEnabled: blocked || !form.callsAvailable ? false : form.callEnabled };
    try {
      await api.updateDirectAccess(next);
      setForm(next); onSaved?.(next); onClose();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not save Direct Access settings.'); }
    finally { setBusy(false); }
  };

  return <Modal animationType="slide" presentationStyle="fullScreen" visible={visible} onRequestClose={() => !busy && onClose()}><SafeAreaProvider><SafeAreaView edges={['top', 'right', 'bottom', 'left']} style={s.safe}>
    <View style={s.header}><Pressable accessibilityRole="button" accessibilityLabel="Back from Direct Access settings" accessibilityState={{ disabled: busy }} disabled={busy} onPress={onClose} style={s.back}><Ionicons color={colors.text} name="chevron-back" size={20} /></Pressable><Text style={s.title}>Direct Access</Text></View>
    <ScrollView style={s.scroll} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
    {loading ? <ActivityIndicator color={colors.blue} size="large" style={s.loader} /> : <>
      <View style={s.intro}><LinearGradient colors={['rgba(156,203,255,.20)', 'rgba(156,203,255,.02)']} style={s.heroGlow}><View style={s.heroIcon}><Ionicons color={colors.blue} name="chatbubble-outline" size={13} /></View></LinearGradient><Text style={s.heroTitle}>Your time, on your terms</Text><Text style={s.heroCopy}>A private window and a live voice — for{`\n`}those who really need it.</Text></View>
      <View style={s.explainer}>{[
        ['chatbubble-outline', 'A fan pays and writes — the question lands in your Messages'],
        ['time-outline', 'You answer when it suits you — a 48-hour window'],
        ['logo-usd', 'Coins are yours the moment you reply · no reply — auto-refund'],
      ].map(([icon, copy]) => <View key={copy} style={s.explainerRow}><Ionicons color={colors.blue} name={icon as keyof typeof Ionicons.glyphMap} size={15} /><Text style={s.explainerText}>{copy}</Text></View>)}</View>
      <Text style={s.note}>Priority messages are the most common first purchase a fan makes.</Text>
      {blocked ? <View style={s.notice}><View style={s.flex}><Text style={s.noticeTitle}>Only you can see this setup</Text><Text style={s.noticeText}>{eligibility?.message || 'Complete monetization eligibility before Direct Access can go live.'}</Text></View></View> : null}
      <View style={s.option}><View style={s.optionHead}><Ionicons color={colors.blue} name="flash-outline" size={16} /><Text style={s.optionTitle}>Priority messages</Text><Toggle checked={form.enabled && !blocked} disabled={busy || blocked} label="Enable priority messages" onChange={(enabled) => update({ enabled })} /></View><Choices active={form.priceStars} disabled={busy} items={MESSAGE_PRICES} onSelect={(priceStars) => update({ priceStars })} /><Text style={s.earning}>{money(messageUsd)} to you · instantly{!form.enabled || blocked ? ' · choose your price before going live' : ''}</Text></View>
      {form.callsAvailable ? <View style={s.option}><View style={s.optionHead}><Ionicons color={colors.blue} name="call-outline" size={16} /><Text style={s.optionTitle}>Calls</Text><Toggle checked={form.callEnabled && !blocked} disabled={busy || blocked} label="Enable calls" onChange={(callEnabled) => update({ callEnabled })} /></View><Choices active={form.callPriceStars} disabled={busy} items={CALL_PRICES} onSelect={(callPriceStars) => update({ callPriceStars })} /><Choices active={form.callDurationMinutes} disabled={busy} items={CALL_LENGTHS} suffix="min" onSelect={(callDurationMinutes) => update({ callDurationMinutes })} /><Text style={s.earning}>{money(callUsd)} to you for {form.callDurationMinutes} min · you confirm the slot{!form.callEnabled || blocked ? ' · choose before going live' : ''}</Text></View> : <View style={s.notice}><View><Text style={s.noticeTitle}>Calls</Text><Text style={s.noticeText}>{form.callsUnavailableReason || 'Calls are unavailable in your country.'}</Text></View></View>}
      {!blocked && (form.enabled || form.callEnabled) ? <LinearGradient colors={['rgba(156,203,255,.10)', 'rgba(255,255,255,.02)']} style={s.estimate}><Text style={s.estimateLabel}>A CALM MONTH LIKE THIS</Text><Text style={s.estimateValue}>≈ {money(estimate)} <Text style={s.estimateSuffix}>to you</Text></Text><Text style={s.estimateCopy}>{form.enabled ? 12 : 0} answers · {form.callEnabled ? 4 : 0} calls</Text></LinearGradient> : null}
      <View style={s.refund}><Text style={s.refundText}>No reply in 48h? Coins go back to the fan automatically.</Text></View>
      {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
      <Pressable accessibilityRole="button" disabled={busy} onPress={save} style={[s.save, busy && s.disabled]}>{busy ? <ActivityIndicator color={colors.bg} /> : <Text style={s.saveText}>Save</Text>}</Pressable>
    </>}
  </ScrollView></SafeAreaView></SafeAreaProvider></Modal>;
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#0A0C0F' }, scroll: { flex: 1 }, content: { paddingHorizontal: 18, paddingTop: 8, paddingBottom: 38 }, header: { minHeight: 64, paddingHorizontal: 18, paddingVertical: 8, flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 12 }, back: { width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(255,255,255,.07)', alignItems: 'center', justifyContent: 'center' }, title: { color: colors.text, fontSize: 19, fontWeight: '800' }, loader: { marginTop: 100 }, intro: { alignItems: 'center', paddingTop: 20, paddingBottom: 4 }, heroGlow: { width: 62, height: 62, borderRadius: 31, alignItems: 'center', justifyContent: 'center' }, heroIcon: { width: 31, height: 31, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(156,203,255,.46)', backgroundColor: 'rgba(156,203,255,.08)', alignItems: 'center', justifyContent: 'center' }, heroTitle: { color: colors.text, fontSize: 19, fontWeight: '900', letterSpacing: -.3, marginTop: 14 }, heroCopy: { color: colors.muted, fontSize: 14, lineHeight: 22, textAlign: 'center', marginTop: 6 }, explainer: { marginTop: 16, paddingHorizontal: 14, paddingVertical: 6, borderWidth: 1, borderColor: 'rgba(255,255,255,.06)', borderRadius: 14, backgroundColor: 'rgba(255,255,255,.03)' }, explainerRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 14 }, explainerText: { flex: 1, color: 'rgba(255,255,255,.72)', fontSize: 12, lineHeight: 18 }, note: { color: colors.faint, fontSize: 10, lineHeight: 16, marginHorizontal: 2, marginTop: 12 }, option: { marginTop: 5 }, optionHead: { minHeight: 53, flexDirection: 'row', alignItems: 'center', gap: 11, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,.05)' }, optionTitle: { flex: 1, color: colors.text, fontSize: 14, fontWeight: '800' }, toggle: { width: 46, height: 28, borderRadius: 14, backgroundColor: '#252B33', padding: 4 }, toggleOn: { backgroundColor: colors.blue }, toggleKnob: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#0A0C0F' }, toggleKnobOn: { marginLeft: 18 }, choices: { gap: 8, paddingTop: 11, paddingLeft: 37, paddingRight: 5, paddingBottom: 4 }, choice: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 99, borderWidth: 1, borderColor: 'rgba(255,255,255,.06)', backgroundColor: 'rgba(255,255,255,.06)' }, choiceOn: { borderColor: '#F2F3F5', backgroundColor: '#F2F3F5' }, choiceText: { color: 'rgba(255,255,255,.74)', fontSize: 11.5, fontWeight: '800' }, choiceTextOn: { color: '#0A0C0F' }, coin: { color: '#DCA63A', fontSize: 8 }, earning: { color: colors.faint, fontSize: 10, marginLeft: 37, marginTop: 4 }, notice: { flexDirection: 'row', marginTop: 12, padding: 13, borderWidth: 1, borderColor: 'rgba(156,203,255,.22)', borderRadius: 16, backgroundColor: 'rgba(156,203,255,.06)' }, noticeTitle: { color: colors.text, fontSize: 13, fontWeight: '800' }, noticeText: { color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 3 }, flex: { flex: 1 }, estimate: { marginTop: 16, padding: 16, borderWidth: 1, borderColor: 'rgba(156,203,255,.18)', borderRadius: 16 }, estimateLabel: { color: colors.faint, fontSize: 10, fontWeight: '900', letterSpacing: 1.2 }, estimateValue: { color: colors.text, fontSize: 26, fontWeight: '900', marginTop: 6 }, estimateSuffix: { color: colors.muted, fontSize: 11, fontWeight: '500' }, estimateCopy: { color: colors.faint, fontSize: 10.5, marginTop: 4 }, refund: { marginTop: 12, padding: 11, borderWidth: 1, borderColor: 'rgba(110,207,151,.2)', borderRadius: 12, backgroundColor: 'rgba(110,207,151,.06)' }, refundText: { color: colors.muted, fontSize: 11, lineHeight: 17 }, error: { color: colors.danger, fontSize: 12, textAlign: 'center', marginTop: 10 }, save: { height: 45, borderRadius: 13, backgroundColor: colors.blue, alignItems: 'center', justifyContent: 'center', marginTop: 14 }, saveText: { color: colors.bg, fontSize: 13, fontWeight: '900' }, disabled: { opacity: .5 },
});
