import { useEffect, useRef, useState } from 'react';
import { Alert, AppState, Pressable, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Feather } from '@expo/vector-icons';
import Svg, { Path, SvgXml } from 'react-native-svg';
import * as ImagePicker from 'expo-image-picker';
import { api, type PickedUpload } from '../../services/api';
import type { IdentityForm, VerificationDocumentField } from '../../services/verificationTypes';
import { identityForm, identitySubmissionError, identityUploadError } from '../../utils/identityApplication';
import { verifiedSealPath } from '../../utils/verificationBadge';
import { verifiedConfirmationSvg } from '../../assets/verifiedConfirmation';
import { verificationStartSvg } from '../../assets/verificationStart';
import { useSettingsResource } from './useSettingsResource';
import { SettingsButton as Button, SettingsFeedback as Feedback, SettingsToggle as Toggle, settingsStyles as s } from './SettingsPrimitives';

export function IdentityApplicationPanel({ username, bankReady, onAddBank, onClose, onSaved, onEligibility, onBusyChange }: { username: string; bankReady: boolean; onAddBank: () => void; onClose: () => void; onSaved: () => void; onEligibility: () => void; onBusyChange: (busy: boolean) => void }) {
  const resource = useSettingsResource(api.getIdentityApplication);
  const [form, setForm] = useState<IdentityForm>(identityForm());
  const [editing, setEditing] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const initialized = useRef(false), locked = useRef(false);
  const approvedNotified = useRef(false);
  const { width } = useWindowDimensions();
  const application = resource.data?.verification;
  const status = application?.status;
  const approved = status === 'APPROVED' && application?.purpose === 'IDENTITY';
  const changes = status === 'REJECTED' || status === 'CHANGES_REQUESTED';
  useEffect(() => { if (approved && !approvedNotified.current) { approvedNotified.current = true; onSaved(); } }, [approved, onSaved]);
  useEffect(() => { if (application && !initialized.current) { setForm(identityForm(application)); initialized.current = true; } }, [application]);
  useEffect(() => {
    const refresh = () => { if (!locked.current) void resource.reload(); };
    const sub = AppState.addEventListener('change', state => { if (state === 'active') refresh(); });
    const timer = status === 'PENDING_REVIEW' ? setInterval(refresh, 15000) : null;
    return () => { sub.remove(); if (timer) clearInterval(timer); };
  }, [resource.reload, status]);
  const run = async (action: () => Promise<void>) => {
    if (locked.current) return;
    locked.current = true; setBusy(true); onBusyChange(true); setError(''); setNotice('');
    try { await action(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to save your application. Please try again.'); if ((failure as { status?: number }).status === 409) await resource.reload(); }
    finally { locked.current = false; setBusy(false); onBusyChange(false); }
  };
  const pick = (field: VerificationDocumentField, camera: boolean) => void run(async () => {
    let file: PickedUpload | null = null, size: number | undefined;
    if (camera) {
      if (!(await ImagePicker.requestCameraPermissionsAsync()).granted) throw new Error('Allow camera access to photograph your identity document.');
      const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: .9, allowsEditing: false });
      if (result.canceled || !result.assets[0]) return;
      const asset = result.assets[0]; size = asset.fileSize;
      file = { uri: asset.uri, name: asset.fileName || `${field}.jpg`, type: asset.mimeType || 'image/jpeg' };
    } else {
      const DocumentPicker = await import('expo-document-picker');
      const result = await DocumentPicker.getDocumentAsync({ type: field === 'selfieWithDocument' ? ['image/jpeg', 'image/png', 'image/webp'] : ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'], copyToCacheDirectory: true, multiple: false });
      if (result.canceled || !result.assets[0]) return;
      const asset = result.assets[0]; size = asset.size;
      file = { uri: asset.uri, name: asset.name, type: asset.mimeType || (/\.pdf$/i.test(asset.name) ? 'application/pdf' : /\.png$/i.test(asset.name) ? 'image/png' : /\.webp$/i.test(asset.name) ? 'image/webp' : 'image/jpeg') };
    }
    const uploadProblem = identityUploadError(field, file.type || '', size);
    if (uploadProblem) throw new Error(uploadProblem);
    if (application?.purpose !== 'IDENTITY') resource.setData(await api.saveIdentityDraft(form));
    const result = await api.uploadIdentityDocument(field, file);
    resource.setData(result); setNotice('Document uploaded successfully.');
  });
  const save = (submit: boolean) => void run(async () => {
    if (!application) return;
    if (submit) { const problem = identitySubmissionError(form, application); if (problem) throw new Error(problem); }
    const draft = await api.saveIdentityDraft(form); resource.setData(draft);
    if (submit) { const result = await api.submitIdentityApplication(changes); resource.setData(result); setNotice('Sent for review.'); onSaved(); }
    else setNotice('Draft saved.');
  });
  const field = (key: 'legalFullName' | 'dateOfBirth' | 'country' | 'issuingCountry' | 'expiryDate', label: string, maxLength = 80) => <View key={key}><Text style={[s.detail, { marginTop: 16 }]}>{label}</Text><TextInput accessibilityLabel={label} editable={!busy} value={form[key]} onChangeText={value => setForm(old => ({ ...old, [key]: value }))} maxLength={maxLength} placeholder={key === 'dateOfBirth' || key === 'expiryDate' ? 'YYYY-MM-DD' : label} placeholderTextColor="#747B85" style={s.input} /></View>;
  const upload = (key: VerificationDocumentField, label: string) => <View key={key} style={{ marginTop: 18, borderWidth: 1, borderColor: '#30343B', borderRadius: 12, padding: 14 }}>
    <Text style={s.rowTitle}>{label}</Text><Text style={s.detail}>{application?.[key]?.originalName || 'No file selected'}</Text>
    <Text style={s.detail}>{key === 'selfieWithDocument' ? 'JPEG, PNG or WebP' : 'JPEG, PNG, WebP or PDF'} · maximum 10 MB</Text>
    <Button title={application?.[key] ? 'Replace document' : 'Upload document'} disabled={busy} onPress={() => Alert.alert(label, 'Choose a source', [{ text: 'Camera', onPress: () => pick(key, true) }, { text: 'Choose file', onPress: () => pick(key, false) }, { text: 'Cancel', style: 'cancel' }])} />
    {application?.[key] ? <Button title="Remove document" disabled={busy} onPress={() => Alert.alert('Remove document?', label, [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => void run(async () => { resource.setData(await api.deleteIdentityDocument(key)); }) }])} /> : null}
  </View>;
  if (resource.loading && !application) return <Feedback loading />;
  if (resource.error) return <><Text style={s.title}>Verification</Text><Feedback error={resource.error} retry={() => void resource.reload()} /><Button title="Account type and eligibility" onPress={onEligibility} /></>;
  if (!application) return null;
  if (approved) return <>
    <SvgXml xml={verifiedConfirmationSvg} width={width - 40} height={(width - 40) * 210 / 343} />
    <Text style={[s.title, { textAlign: 'center', marginTop: 18 }]}>You’re verified</Text>
    <View style={{ flexDirection: 'row', gap: 6, alignSelf: 'center', alignItems: 'center', marginTop: 10, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 99, backgroundColor: 'rgba(255,255,255,.05)' }}><Text style={{ color: '#FFF', fontSize: 14, fontWeight: '700' }}>{username ? `@${username}` : application.legalFullName || 'Account'}</Text><Svg width={16} height={16} viewBox="0 0 24 24"><Path d={verifiedSealPath} fill="#9CCBFF" /><Path d="m8.22 12.21 2.52 2.625 5.04-5.25" fill="none" stroke="#0A0C0F" strokeWidth={1.6} /></Svg></View>
    <Text style={[s.paragraph, { textAlign: 'center' }]}>{bankReady ? 'Your badge is on. Your bank is ready for payouts.' : 'Your badge is on. Add a bank to withdraw.'}</Text>
    {!bankReady ? <Button title="Add a bank for payouts" primary onPress={onAddBank} /> : null}<Button title="Done" primary={bankReady} onPress={onClose} />
  </>;
  if (status === 'PENDING_REVIEW') return <View style={{ paddingVertical: 22, alignItems: 'center' }}><Feather name="clock" size={36} color="#9CCBFF" /><Text style={[s.title, { marginTop: 18 }]}>Under review</Text><Text style={[s.paragraph, { textAlign: 'center' }]}>The @seen team is reviewing your identity document and selfie. You can close this page and check your status later.</Text><Button title="Refresh status" onPress={() => void resource.reload()} /><Button title="Done" primary onPress={onClose} /></View>;
  if (!editing && !changes && !(application.purpose === 'IDENTITY' && status === 'DRAFT')) return <>
    <SvgXml xml={verificationStartSvg} width={width - 40} height={(width - 40) * 210 / 343} />
    <Text style={s.title}>Get verified</Text><Text style={s.paragraph}>Show people it’s really you.</Text>
    <Text style={s.rowTitle}>Reviewed by the @seen team</Text><Text style={s.paragraph}>Submit your identity document and a selfie holding it for review.</Text>
    <Text style={s.rowTitle}>Private identity review</Text><Text style={s.paragraph}>Your documents are visible only to you and authorized reviewers.</Text><Button title="Start verification" primary onPress={() => setEditing(true)} /><Text style={[s.detail, { textAlign: 'center', marginTop: 14 }]}>Free · ID + selfie · reviewed by @seen</Text>
  </>;
  return <><Text style={s.title}>Verify your identity</Text><Text style={s.paragraph}>Your information and documents stay private. The @seen team will review your application.</Text>
    {changes ? <View style={{ padding: 14, borderRadius: 12, backgroundColor: '#19232E' }}><Text style={s.rowTitle}>{status === 'REJECTED' ? 'Application not approved' : 'Changes requested'}</Text><Text style={s.paragraph}>{application.creatorVisibleMessage || application.rejectionReason || 'Please update your details and resubmit.'}</Text>{application.changesRequestedReasons?.map(reason => <Text key={reason} style={s.detail}>{reason}</Text>)}</View> : null}
    {field('legalFullName', 'Legal full name', 150)}{field('dateOfBirth', 'Date of birth', 10)}{field('country', 'Country of residence')}
    <Text style={[s.detail, { marginTop: 18 }]}>Document type</Text><View style={s.chips}>{([['passport', 'Passport'], ['national_id', 'National ID'], ['driver_license', 'Driving licence']] as const).map(([value, label]) => <Pressable key={value} accessibilityRole="radio" accessibilityState={{ selected: form.documentType === value, disabled: busy }} disabled={busy} onPress={() => setForm(old => ({ ...old, documentType: value }))} style={[s.chip, form.documentType === value && s.selected]}><Text style={s.rowTitle}>{label}</Text></Pressable>)}</View>
    {field('issuingCountry', 'Document issuing country')}{field('expiryDate', 'Document expiry date (if applicable)', 10)}
    {upload('documentFront', 'Identity document front')}{form.documentType !== 'passport' ? upload('documentBack', 'Identity document back') : null}{upload('selfieWithDocument', 'Selfie holding your identity document')}
    <Text style={s.paragraph}>Use clear, readable photos. Your face and the document must be visible.</Text>
    {([['ageConfirmed', 'I confirm that I am 18 or older'], ['informationConfirmed', 'The information and documents belong to me and are accurate'], ['policyAccepted', 'I agree to the @seen team reviewing these documents']] as const).map(([key, title]) => <Toggle key={key} title={title} value={form[key]} disabled={busy} onChange={value => setForm(old => ({ ...old, [key]: value }))} />)}
    <Feedback loading={busy} error={error} />{notice ? <Text accessibilityRole="alert" style={s.blue}>{notice}</Text> : null}
    <Button title={changes ? 'Resubmit for review' : 'Send for review'} primary disabled={busy} onPress={() => save(true)} /><Button title="Save draft" disabled={busy} onPress={() => save(false)} />
  </>;
}
