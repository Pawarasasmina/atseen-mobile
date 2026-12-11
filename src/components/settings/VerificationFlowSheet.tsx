import { useNativeNavigation } from '../NativeNavigation';
import { useEffect, useRef, useState } from 'react';
import { Alert, AppState, Text } from 'react-native';
import { api } from '../../services/api';
import { SettingsBottomSheet } from './SettingsBottomSheet';
import { SettingsButton as Button, SettingsFeedback as Feedback, SettingsRow as Row, settingsStyles as s } from './SettingsPrimitives';
import { useSettingsResource } from './useSettingsResource';
import { IdentityApplicationPanel } from './IdentityApplicationPanel';
import { BankApplicationPanel } from './BankApplicationPanel';
import { PayoutsPanel } from './PayoutsPanel';
import { AccountTypeSheet } from './AccountTypeSheet';

export type VerificationView = 'verify' | 'setup' | 'bank' | 'payouts' | 'holds';
export function VerificationFlowSheet({ username = '', initialView = 'verify', onClose, onSaved, onEligibility }: { username?: string; initialView?: VerificationView; onClose: () => void; onSaved: () => void; onEligibility?: () => void }) {
  const { openAppLink, nativeDestination } = useNativeNavigation();
  const [view, setView] = useState<VerificationView>(initialView), [busy, setBusy] = useState(false), [payoutPage, setPayoutPage] = useState('overview');
  const locked = useRef(false);
  const [accountOpen, setAccountOpen] = useState(false), [identityKey, setIdentityKey] = useState(0);
  const account = useSettingsResource(api.getAccountSettings);
  const identity = useSettingsResource(api.getVerificationBadgeStatus);
  const status = identity.data;
  const updateBusy = (value: boolean) => { locked.current = value; setBusy(value); };
  const close = () => { if (!locked.current) onClose(); };
  const changed = () => { void identity.reload(); onSaved(); };
  useEffect(() => { const sub = AppState.addEventListener('change', state => { if (state === 'active' && !locked.current) void identity.reload(); }); return () => sub.remove(); }, [identity.reload]);
  useEffect(() => { if (status?.status !== 'pending_review' && status?.bankStatus !== 'PENDING_REVIEW') return; const timer = setInterval(() => { if (!locked.current) void identity.reload(); }, 15000); return () => clearInterval(timer); }, [status?.status, status?.bankStatus, identity.reload]);
  const go = (next: VerificationView) => { if (!locked.current) { setView(next); void identity.reload(); } };
  // Reuse payout actions inside this flow without sending bank setup to a browser.
  const payoutDestination = (path: string) => { if (path.includes('verification')) go('setup'); };
  return <SettingsBottomSheet title={view === 'verify' ? 'Verification' : view === 'setup' ? 'Set up payouts' : view === 'bank' ? 'Bank details' : view === 'holds' ? 'Holds & refunds' : 'Payouts'} busy={busy} onClose={close} pageKey={`${view}-${payoutPage}`} closeLabel="Close verification" showScrollIndicator>
    {view === 'verify' ? <IdentityApplicationPanel key={identityKey} username={username} bankReady={status?.bankReady === true} onAddBank={() => go('setup')} onClose={close} onSaved={changed} onEligibility={onEligibility || (() => setAccountOpen(true))} onBusyChange={updateBusy} />
      : view === 'bank' ? status?.status === 'verified' ? <BankApplicationPanel onBack={() => go('setup')} onSaved={changed} onBusyChange={updateBusy} /> : <><Text style={s.title}>Verify your identity first</Text><Button title="Get verified" primary onPress={() => go('verify')} /></>
      : view === 'payouts' || view === 'holds' ? <PayoutsPanel key={view} initialStep={view === 'holds' ? 'holds' : 'overview'} onBack={close} onClose={close} onSaved={changed} openWeb={payoutDestination} onBankSetup={() => go('setup')} onPageChange={setPayoutPage} onBusyChange={updateBusy} />
      : <>
        <Text style={s.title}>Set up payouts</Text><Text style={s.paragraph}>Two steps, done once.</Text>
        <Feedback loading={identity.loading} error={identity.error} retry={() => void identity.reload()} />
        {status && !identity.error ? <>
          <Row title="Get verified" detail={status.status === 'verified' ? 'Verified by the @seen team' : 'Identity review by the @seen team'} onPress={() => go('verify')} />
          <Row title="Add a bank" detail={status.bankReady ? 'Your bank is approved' : status.bankStatus === 'PENDING_REVIEW' ? 'Bank details are under review' : 'Bank details reviewed by the @seen team'} disabled={status.status !== 'verified' || status.bankAvailable === false} onPress={() => go('bank')} />
          {status.bankAvailable === false ? <Text style={s.paragraph}>Bank setup is temporarily unavailable. Your verified badge stays on. Please come back later.</Text> : null}
          <Button title="Go to payouts" primary disabled={!status.bankReady} onPress={() => go('payouts')} />
          <Button title="Holds & refunds" onPress={() => go('holds')} />
        </> : null}<Button title="Back" onPress={() => go('verify')} />
      </>}
    {accountOpen ? account.data ? <AccountTypeSheet account={account.data} onClose={() => { setAccountOpen(false); setIdentityKey(key => key + 1); }} onSaved={result => { account.setData(result); changed(); }} openWeb={path => { void openAppLink(path).catch(() => Alert.alert('Unable to open dashboard', 'Please try again.')); }} /> : <Feedback loading={account.loading} error={account.error} retry={() => void account.reload()} /> : null}
  {nativeDestination}</SettingsBottomSheet>;
}
