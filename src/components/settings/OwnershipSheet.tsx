import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { api } from '../../services/api';
import type { AccountOwnership } from '../../services/settingsTypes';
import { checkedOwnership, formatPayoutUsd } from '../../utils/ownershipPresentation';
import { SettingsBottomSheet } from './SettingsBottomSheet';
import { OwnershipButton as Button, OwnershipLink as Link, o } from './OwnershipPrimitives';
import { VerificationFlowSheet } from './VerificationFlowSheet';
import { PayoutsPanel } from './PayoutsPanel';

type Step = 'ownership' | 'deactivate' | 'checking' | 'earnings' | 'delete' | 'payouts';
export function OwnershipSheet({ onClose, onLogout, onSaved, openWeb }: { onClose: () => void; onLogout: () => Promise<void>; onSaved: () => void; openWeb: (path: string) => void }) {
  const [verificationOpen, setVerificationOpen] = useState(false);
  const [step, setStep] = useState<Step>('ownership');
  const [ownership, setOwnership] = useState<AccountOwnership | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [payoutPage, setPayoutPage] = useState('overview');
  const locked = useRef(false);
  const close = () => { if (!locked.current) onClose(); };
  const changeStep = (next: Step) => { if (!locked.current) { setError(''); setStep(next); } };
  const run = async (action: () => Promise<void>) => {
    if (locked.current) return;
    locked.current = true; setBusy(true); setError('');
    try { await action(); } catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not complete this request. Please try again.'); }
    finally { locked.current = false; setBusy(false); }
  };
  const readOwnership = async () => {
    const value = checkedOwnership(await api.getAccountOwnership());
    setOwnership(value); setStep(value.unwithdrawnUsd > 0 ? 'earnings' : 'delete');
    return value;
  };
  const check = () => { setStep('checking'); void run(async () => { await readOwnership(); }); };
  const confirmDeletion = () => void run(async () => {
    // Recheck at the final confirmation; the server independently enforces this too.
    if ((await readOwnership()).unwithdrawnUsd > 0) return;
    try { await api.requestAccountDeletion(); }
    catch (failure) { if ((failure as { code?: string }).code === 'UNWITHDRAWN_EARNINGS') await readOwnership(); throw failure; }
    await onLogout();
  });
  const title = step === 'ownership' ? 'Deactivate or delete' : step === 'deactivate' ? 'Deactivate your account?' : step === 'earnings' ? `You have ${formatPayoutUsd(ownership?.unwithdrawnUsd)} not withdrawn` : step === 'delete' ? 'Delete account?' : step === 'payouts' ? 'Payouts' : busy ? 'Checking your earnings' : 'Unable to check your earnings';
  return <SettingsBottomSheet showScrollIndicator={step === 'payouts' && payoutPage === 'holds'} title={title} busy={busy} onClose={close} pageKey={step === 'payouts' ? `payouts-${payoutPage}` : step}>
    {step === 'ownership' ? <>
      <Text accessibilityRole="header" style={o.title}>Deactivate or delete</Text><Text style={o.subtitle}>Choose what happens to your account.</Text>
      <Pressable accessibilityRole="button" onPress={() => changeStep('deactivate')} style={o.row}><View style={o.flex}><Text style={o.rowTitle}>Deactivate account</Text><Text style={o.detail}>Temporarily hide your profile, Seens and World. Log back in anytime to bring everything back.</Text></View><Feather name="chevron-right" size={14} color="rgba(255,255,255,.62)" style={{ marginTop: 4 }} /></Pressable>
      <Pressable accessibilityRole="button" onPress={check} style={[o.row, { borderBottomWidth: 0 }]}><View style={o.flex}><Text style={[o.rowTitle, o.danger]}>Delete account</Text><Text style={o.detail}>Permanently remove your account and content. You have 30 days to change your mind.</Text></View><Feather name="chevron-right" size={14} color="rgba(255,255,255,.62)" style={{ marginTop: 4 }} /></Pressable>
    </> : step === 'payouts' ? <PayoutsPanel onBack={check} onClose={close} onSaved={onSaved} openWeb={openWeb} onBankSetup={() => setVerificationOpen(true)} onPageChange={setPayoutPage} onBusyChange={value => { locked.current = value; setBusy(value); }} /> : <View style={o.centered}>
      {step === 'delete' ? <View style={{ alignItems: 'center', marginBottom: 10 }}><Feather name="trash-2" size={26} color="#F17878" /></View> : null}
      <Text accessibilityRole="header" style={[o.title, o.center]}>{title}</Text>
      {step === 'deactivate' ? <><Text style={[o.body, o.center]}>Your profile, Seens and World are hidden until you log back in. Subscribers keep access until their month ends. Your balance stays yours.</Text><Button title={busy ? 'Deactivating…' : 'Deactivate'} busy={busy} onPress={() => void run(async () => { await api.deactivateAccount(); await onLogout(); })} /><Link title="Cancel" disabled={busy} onPress={() => changeStep('ownership')} /></>
        : step === 'checking' ? <><Text style={[o.body, o.center]}>{busy ? 'Please wait.' : 'Please try again before continuing.'}</Text>{busy ? <ActivityIndicator color="#9CCBFF" style={{ marginTop: 16 }} /> : <Button title="Try again" onPress={check} />}<Link title="Cancel" disabled={busy} onPress={close} /></>
        : step === 'earnings' ? <><Text style={[o.body, o.center]}>Earnings can’t be paid after deletion. Withdraw cleared earnings and wait for pending earnings to finish the applicable 14-, 7-, or 3-day clearing period before deleting your account.</Text><Button title="Go to payouts" blue onPress={() => changeStep('payouts')} /></>
        : <><Text style={[o.body, o.center]}>Your worlds, stories and notes will be gone within {ownership?.graceDays || 30} days. Unused coins can’t be refunded.</Text><Button title={busy ? 'Requesting deletion…' : 'Delete my account'} busy={busy} danger onPress={confirmDeletion} /><Link title="Keep it" disabled={busy} onPress={close} /></>}
      {error ? <Text accessibilityRole="alert" style={[o.error, o.center]}>{error}</Text> : null}
    </View>}
    {verificationOpen ? <VerificationFlowSheet initialView="setup" onClose={() => { setVerificationOpen(false); setPayoutPage('overview'); }} onSaved={onSaved} /> : null}
  </SettingsBottomSheet>;
}
