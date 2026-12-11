import { useNativeNavigation } from '../NativeNavigation';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { api } from '../../services/api';
import type { PayoutReceipt } from '../../services/settingsTypes';
import { canRequestPayout, formatPayoutUsd as money, nextAutomaticPayout } from '../../utils/ownershipPresentation';
import { HoldsRefundsRules } from './HoldsRefundsRules';
import { useSettingsResource } from './useSettingsResource';
import { OwnershipButton as Button, OwnershipLink as Link, o } from './OwnershipPrimitives';

type Step = 'overview' | 'confirm' | 'done' | 'holds';
type Selection = { stars: number; usd: number; fee: number; bankLast4: string; key: string };
export function PayoutsPanel({ onBack, onClose, onSaved, openWeb: _openWeb, onPageChange, onBusyChange, onBankSetup, initialStep = 'overview' }: { onBack: () => void; onClose: () => void; onSaved: () => void; openWeb: (path: string) => void; onPageChange: (value: string) => void; onBusyChange: (value: boolean) => void; onBankSetup?: () => void; initialStep?: 'overview' | 'holds' }) {
  const { openAppLink: openWeb, nativeDestination } = useNativeNavigation();
  const resource = useSettingsResource(api.getPayoutWallet);
  const [step, setStep] = useState<Step>(initialStep);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [selection, setSelection] = useState<Selection | null>(null), [receipt, setReceipt] = useState<PayoutReceipt | null>(null);
  const locked = useRef(false), command = useRef<Selection | null>(null);
  const wallet = resource.data?.wallet, payouts = wallet?.payouts;
  useEffect(() => { onPageChange(step); }, [step, onPageChange]);
  useEffect(() => { const subscription = AppState.addEventListener('change', state => { if (state === 'active' && !locked.current) void resource.reload(); }); return () => subscription.remove(); }, [resource.reload]);
  const run = async (action: () => Promise<void>) => {
    if (locked.current) return;
    locked.current = true; setBusy(true); onBusyChange(true); setError('');
    try { await action(); } catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to complete this payout request.'); }
    finally { locked.current = false; setBusy(false); onBusyChange(false); }
  };
  const go = (next: Step) => { if (!locked.current) { setError(''); setStep(next); } };
  const confirm = () => {
    if (!wallet || !canRequestPayout(wallet) || busy || resource.loading || resource.error) return;
    const stars = wallet.availableIncomeStars!, usd = wallet.availableIncomeUsd!, fee = payouts!.standard!.feeUsd!, bankLast4 = payouts!.bankLast4 || '';
    if (!command.current || command.current.stars !== stars || command.current.usd !== usd || command.current.bankLast4 !== bankLast4 || command.current.fee !== fee) command.current = { stars, usd, fee, bankLast4, key: `mobile-withdraw-${Date.now()}-${Math.random().toString(36).slice(2)}` };
    setSelection(command.current); go('confirm');
  };
  const submit = () => void run(async () => {
    if (!selection) return;
    const result = await api.withdrawPayout(selection.stars, selection.key);
    if (!result.withdrawal?.id) throw new Error('Unable to confirm the payout result. Please retry this request.');
    setReceipt(result.withdrawal); setStep('done'); onSaved(); await resource.reload();
  });
  const title = step === 'overview' ? 'Payouts' : step === 'holds' ? 'Holds & refunds' : step === 'confirm' ? 'Confirm withdrawal' : 'Payout submitted';
  const clearingDays = wallet?.clearingDays;
  const clearingText = typeof clearingDays === 'number' && Number.isFinite(clearingDays) && clearingDays > 0 ? `Credited instantly · withdrawable after ${clearingDays} days` : 'Your account’s applicable clearing period';
  const next = nextAutomaticPayout(wallet?.automaticPayoutDayOfMonth);
  const minimum = wallet?.requestedPayoutMinimumUsd ?? wallet?.withdrawalMinimumUsd;
  return <>
    <Text accessibilityRole="header" style={o.title}>{title}</Text>
    {resource.loading && !wallet ? <ActivityIndicator color="#9CCBFF" accessibilityLabel="Loading payout details" style={{ marginTop: 24 }} /> : null}
    {resource.error ? <><Text accessibilityRole="alert" style={o.error}>{resource.error}</Text><Button title="Try again" disabled={busy} onPress={() => void resource.reload()} /></> : null}
    {wallet && step === 'overview' ? <>
      <View style={s.available}><Text style={s.small}>Available to withdraw</Text><Text style={s.amount}>{money(wallet.availableIncomeUsd)}</Text></View>
      <View style={s.summary}><View style={o.flex}><Text style={s.summaryTitle}>Clearing</Text><Text style={s.note}>{clearingText}</Text></View><Text style={s.summaryValue}>{money(wallet.pendingIncomeUsd)}</Text></View>
      <View style={s.summary}><View style={o.flex}><Text style={s.summaryTitle}>Refunds deducted</Text><Text style={s.note}>This month</Text></View><Text style={s.summaryValue}>{typeof payouts?.refundsDeductedUsd === 'number' && payouts.refundsDeductedUsd > 0 ? '−' : ''}{money(payouts?.refundsDeductedUsd)}</Text></View>
      <Pressable accessibilityRole="button" disabled={busy} style={s.detailRow} onPress={onBankSetup || (() => openWeb('/settings?verification=bank'))}><Feather name="home" size={16} color="rgba(255,255,255,.6)" /><View style={o.flex}><Text style={s.detailTitle}>{payouts?.bankReady ? `${payouts.bankName || 'Bank'} •• ${payouts.bankLast4 || '—'}` : 'Set up bank details'}</Text><Text style={s.detailText}>{payouts?.bankReady ? 'Bank approved · payout after processing' : 'Approved identity and bank details are required'}</Text></View></Pressable>
      <View style={s.detailRow}><Feather name="trending-up" size={16} color="rgba(255,255,255,.6)" /><View style={o.flex}><Text style={s.detailTitle}>{wallet.clearingLevel ? `Level · ${wallet.clearingLevel.charAt(0).toUpperCase()}${wallet.clearingLevel.slice(1).toLowerCase()}` : 'Clearing period'}</Text><Text style={s.detailText}>{typeof clearingDays === 'number' ? `Money is ready ${clearingDays} days after it arrives` : clearingText}</Text></View></View>
      <Pressable accessibilityRole="switch" accessibilityLabel="Automatic payout" accessibilityState={{ checked: payouts?.automaticPayout === true, disabled: busy || !payouts?.bankReady || Boolean(resource.error) || resource.loading }} disabled={busy || !payouts?.bankReady || Boolean(resource.error) || resource.loading} style={[s.detailRow, !payouts?.bankReady && o.disabled]} onPress={() => void run(async () => { const result = await api.setAutomaticPayout(!payouts?.automaticPayout); resource.setData({ wallet: { ...wallet, payouts: { ...payouts, automaticPayout: result.automaticPayout } } }); onSaved(); })}>
        <Feather name="calendar" size={16} color="rgba(255,255,255,.6)" /><View style={o.flex}><Text style={s.detailTitle}>Automatic payout</Text><Text style={s.detailText}>{payouts?.automaticPayout ? `On · monthly from ${money(wallet.automaticPayoutMinimumUsd)}${next ? ` · next: ${next}` : ''}` : 'Off · request payouts manually'}</Text></View><View style={[s.toggle, payouts?.automaticPayout && s.toggleOn]}><View style={[s.knob, payouts?.automaticPayout && { alignSelf: 'flex-end' }]} /></View>
      </Pressable>
      <Button title={`Withdraw now · ${money(wallet.availableIncomeUsd)}`} blue disabled={busy || resource.loading || Boolean(resource.error) || !canRequestPayout(wallet)} onPress={confirm} />
      <Text style={s.footnote}>Monthly from {money(wallet.automaticPayoutMinimumUsd)} · requests from {money(minimum)}</Text><Link title="Holds & refunds ›" blue disabled={busy} onPress={() => go('holds')} />
    </> : wallet && step === 'confirm' && selection ? <>
      <View style={[s.total, { marginTop: 16 }]}><Text style={s.small}>Withdraw now</Text><Text style={s.amount}>{money(selection.usd)}</Text><Text style={s.small}>To bank •• {selection.bankLast4 || '—'}</Text></View>
      <View style={[s.method, s.selectedMethod]}><View style={o.flex}><Text style={s.detailTitle}>Standard</Text><Text style={s.detailText}>After admin processing</Text></View><Text style={s.detailTitle}>{selection.fee === 0 ? 'Free' : money(selection.fee)}</Text><Feather name="check-circle" color="#9CCBFF" size={18} /></View>
      <View accessibilityState={{ disabled: true }} style={[s.method, o.disabled]}><View style={o.flex}><Text style={s.detailTitle}>Instant</Text><Text style={s.detailText}>Not available</Text></View></View>
      <Button title={busy ? 'Submitting withdrawal…' : `Withdraw ${money(selection.usd - selection.fee)}`} blue busy={busy} disabled={Boolean(resource.error)} onPress={submit} /><Link title="Cancel" disabled={busy} onPress={() => go('overview')} />
    </> : step === 'done' && receipt ? <View style={o.centered}><View style={s.done}><Feather name="check" size={24} color="#8FDDAF" /></View><Text style={[o.title, o.center, { marginTop: 12 }]}>Payout submitted</Text><Text style={[o.body, o.center]}>Your payout request for {money(receipt.usdAmount)} has been submitted for processing. Your bank transfer will follow once it is processed.</Text><Button title="Done" blue onPress={onClose} /></View> : step === 'holds' ? <>
      <HoldsRefundsRules clearingDays={wallet?.clearingDays} />
      {initialStep !== 'holds' ? <Link title="Back to payouts" blue onPress={() => go('overview')} /> : null}
    </> : null}
    {error ? <Text accessibilityRole="alert" style={o.error}>{error}</Text> : null}
    {step === 'overview' ? <Link title="Back" disabled={busy} onPress={onBack} /> : null}
  {nativeDestination}</>;
}
const s = StyleSheet.create({
  available: { marginTop: 10, padding: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,.08)', borderRadius: 20, backgroundColor: '#11141A', alignItems: 'center' },
  small: { color: 'rgba(255,255,255,.4)', fontSize: 12, lineHeight: 18 }, amount: { color: '#FFF', fontSize: 34, fontWeight: '800', letterSpacing: -.5, lineHeight: 44, marginTop: 8 },
  summary: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,.06)' }, summaryTitle: { color: 'rgba(255,255,255,.65)', fontSize: 12, lineHeight: 18 }, note: { color: 'rgba(255,255,255,.4)', fontSize: 10.5, lineHeight: 16, marginTop: 2 }, summaryValue: { color: '#FFF', fontSize: 12, fontWeight: '700', lineHeight: 18 },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: 20, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,.06)' }, detailTitle: { color: '#FFF', fontSize: 13, fontWeight: '600', lineHeight: 20 }, detailText: { color: 'rgba(255,255,255,.4)', fontSize: 12, lineHeight: 18, marginTop: 4 },
  toggle: { width: 44, height: 26, borderRadius: 13, padding: 3, backgroundColor: 'rgba(255,255,255,.12)', justifyContent: 'center' }, toggleOn: { backgroundColor: '#9CCBFF' }, knob: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#FFF' },
  footnote: { color: 'rgba(255,255,255,.4)', fontSize: 10, lineHeight: 16, textAlign: 'center', marginTop: 12 }, total: { alignItems: 'center', paddingBottom: 4 },
  method: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8, paddingVertical: 13, paddingHorizontal: 14, borderRadius: 16, backgroundColor: 'rgba(255,255,255,.03)', borderWidth: 1.5, borderColor: 'rgba(255,255,255,.07)' }, selectedMethod: { backgroundColor: 'rgba(156,203,255,.09)', borderColor: 'rgba(156,203,255,.55)' },
  done: { width: 56, height: 56, alignSelf: 'center', borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(143,221,175,.12)', marginTop: 12 }, rule: { marginTop: 18 },
});
