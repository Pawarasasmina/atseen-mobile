import { useEffect, useRef, useState } from 'react';
import { AppState, Text, TextInput, View } from 'react-native';
import { api } from '../../services/api';
import type { BankForm } from '../../services/verificationTypes';
import { useSettingsResource } from './useSettingsResource';
import { SettingsButton as Button, SettingsFeedback as Feedback, SettingsToggle as Toggle, settingsStyles as s } from './SettingsPrimitives';

const emptyBank = (): BankForm => ({ accountHolder: '', bankName: '', country: '', currency: '', accountNumber: '', swift: '', routing: '', confirmOwnership: false });
export function BankApplicationPanel({ onBack, onSaved, onBusyChange }: { onBack: () => void; onSaved: () => void; onBusyChange: (busy: boolean) => void }) {
  const resource = useSettingsResource(api.getBankApplication);
  const [form, setForm] = useState<BankForm>(emptyBank), [editing, setEditing] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(''), [conflict, setConflict] = useState(false);
  const initialized = useRef(false), locked = useRef(false);
  const bank = resource.data?.bank;
  useEffect(() => { if (!resource.loading && resource.data && !initialized.current) { setForm(old => ({ ...old, accountHolder: bank?.accountHolder || '', bankName: bank?.bankName || '', country: bank?.country || '', currency: bank?.currency || '' })); initialized.current = true; } }, [resource.data, resource.loading, bank]);
  useEffect(() => { const refresh = () => { if (!locked.current && !editing) void resource.reload(); }; const sub = AppState.addEventListener('change', state => { if (state === 'active') refresh(); }); const timer = bank?.status === 'PENDING_REVIEW' ? setInterval(refresh, 15000) : null; return () => { sub.remove(); if (timer) clearInterval(timer); }; }, [bank?.status, editing, resource.reload]);
  const submit = async () => {
    if (locked.current || !resource.data || resource.error || resource.loading || conflict) return;
    locked.current = true; setBusy(true); onBusyChange(true); setError('');
    try {
      if (!form.accountHolder.trim() || !form.bankName.trim() || !form.country.trim() || !/^[A-Z]{3}$/.test(form.currency) || !form.accountNumber.trim()) throw new Error('Complete the bank account fields and enter a three-letter currency code.');
      if (!form.swift.trim() && !form.routing.trim()) throw new Error('Enter a SWIFT/BIC or routing/branch code.');
      if (!form.confirmOwnership) throw new Error('Confirm that this bank account belongs to you.');
      await api.submitBankApplication({ ...form, version: bank?.version || 0 });
      setForm(emptyBank()); initialized.current = false; setEditing(false); await resource.reload(); onSaved();
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to submit bank details.'); if ((failure as { status?: number }).status === 409) setConflict(true); }
    finally { locked.current = false; setBusy(false); onBusyChange(false); }
  };
  if (resource.loading && !resource.data) return <Feedback loading />;
  if (resource.error) return <Feedback error={resource.error} retry={() => void resource.reload()} />;
  if (!resource.data) return null;
  if (!resource.data.available) return <><Text style={s.title}>Add a bank for payouts</Text><Text style={s.paragraph}>Bank setup is temporarily unavailable. Please try again later.</Text><Button title="Back" onPress={onBack} /></>;
  if (bank?.status === 'PENDING_REVIEW') return <><Text style={s.title}>Bank details under review</Text><Text style={s.paragraph}>The @seen team will review your bank details. Payouts are available once your bank is approved.</Text><Text style={s.rowTitle}>{bank.bankName} · account ending {bank.accountLast4}</Text><Button title="Refresh status" onPress={() => void resource.reload()} /><Button title="Done" primary onPress={onBack} /></>;
  if (bank?.status === 'APPROVED' && !editing) return <><Text style={s.title}>Your bank is approved</Text><Text style={s.paragraph}>{bank.bankName} · account ending {bank.accountLast4}</Text><Text style={s.detail}>Reviewed by the @seen team</Text><Button title="Done" primary onPress={onBack} /><Button title="Change bank details" onPress={() => { setForm({ ...emptyBank(), accountHolder: bank.accountHolder, bankName: bank.bankName, country: bank.country, currency: bank.currency }); setEditing(true); }} /></>;
  const field = (key: Exclude<keyof BankForm, 'confirmOwnership'>, label: string, maxLength: number) => <View key={key}><Text style={[s.detail, { marginTop: 16 }]}>{label}</Text><TextInput accessibilityLabel={label} value={form[key]} onChangeText={value => setForm(old => ({ ...old, [key]: key === 'currency' || key === 'swift' ? value.toUpperCase() : value }))} editable={!busy && !conflict} maxLength={maxLength} autoCapitalize={key === 'currency' || key === 'swift' ? 'characters' : 'none'} autoCorrect={false} autoComplete="off" style={s.input} /></View>;
  return <><Text style={s.title}>Add a bank for payouts</Text><Text style={s.paragraph}>Enter your bank details for review by the @seen team.</Text>
    {bank?.reviewMessage ? <Text accessibilityRole="alert" style={s.error}>{bank.reviewMessage}</Text> : null}
    {bank && !editing ? <Text style={s.paragraph}>Please correct your details and submit them again.</Text> : null}
    {field('accountHolder', 'Account holder’s full name', 150)}{field('bankName', 'Bank name', 150)}{field('country', 'Bank country', 80)}{field('currency', 'Account currency (e.g. USD)', 3)}{field('accountNumber', 'Account number or IBAN', 50)}{field('swift', 'SWIFT/BIC', 11)}{field('routing', 'Routing or branch code (if applicable)', 40)}
    <Toggle title="I confirm this bank account belongs to me and the details are accurate" value={form.confirmOwnership} disabled={busy || conflict} onChange={value => setForm(old => ({ ...old, confirmOwnership: value }))} />
    <Feedback loading={busy} error={error} />
    {conflict ? <Button title="Refresh application" onPress={() => { setForm(emptyBank()); initialized.current = false; setConflict(false); setError(''); void resource.reload(); }} /> : <Button title={bank ? 'Resubmit for review' : 'Submit for review'} primary disabled={busy || resource.loading} onPress={() => void submit()} />}
    <Button title="Cancel" disabled={busy} onPress={onBack} />
  </>;
}
