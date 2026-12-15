import { BusinessBookingsScreen } from '../components/settings/BusinessBookingsScreen';
import { useNativeNavigation } from '../components/NativeNavigation';
import { professionalAccount } from '../utils/professionalAccount';
import { WalletScreen } from '../components/settings/WalletScreen';
import { CoinAmount } from '../components/CoinAmount';
import { LogoutConfirmSheet } from '../components/settings/LogoutConfirmSheet';
import { NotificationSettingsSheet } from '../components/settings/NotificationSettingsSheet';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Alert, AppState, Modal, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { api } from '../services/api';
import type { UnifiedProfile } from '../types';
import { OnboardingPreferencesScreen } from './OnboardingPreferencesScreen';
import { EditProfileScreen } from './EditProfileScreen';
import { DirectAccessSettingsScreen } from '../components/DirectAccessSettingsScreen';
import { AccountPreferencesPanel, ContentPanel } from '../components/settings/SettingsPanels';
import { SubscriptionsSheet } from '../components/settings/SubscriptionsSheet';
import { BlockedUsersSheet } from '../components/settings/BlockedUsersSheet';
import { MutedUsersSheet } from '../components/settings/MutedUsersSheet';
import { AboutScreen, HelpCenterScreen, TermsPrivacyScreen } from '../components/settings/HelpCenterScreen';
import { ReportProblemScreen } from '../components/settings/ReportProblemScreen';
import { MonetizationPanel } from '../components/settings/MonetizationPanel';
import { VerificationFlowSheet, type VerificationView } from '../components/settings/VerificationFlowSheet';
import { DreamEditor } from '../components/profile/DreamEditor';
import type { Dream } from '../types';
import { LanguageSettingsSheet, settingsLanguages } from '../components/settings/LanguageSettingsSheet';
import { AccountTypeSheet } from '../components/settings/AccountTypeSheet';
import { CreatorDashboardScreen } from '../components/settings/CreatorDashboardScreen';
import { GrowScreen } from '../components/settings/GrowScreen';
import { OwnershipSheet } from '../components/settings/OwnershipSheet';
import { SettingsButton as Button, SettingsFeedback as Feedback, SettingsRow as Row, SettingsSection as Section, SettingsToggle as Toggle, settingsStyles as s } from '../components/settings/SettingsPrimitives';
import { useSettingsResource } from '../components/settings/useSettingsResource';
import { creatorWorldPath } from '../utils/monetizationPresentation';
import { subscriptionSummary } from '../utils/settingsPresentation';
import { privacyToggleNotice, messageAudience, messageAudienceLabels, nextMessageAudience } from '../utils/privacyPresentation';

// The shared backend does not expose saved payment methods yet. Keep the
// settings row and its feedback consistent with the web payments section.
const paymentMethodsUnavailable = 'Saved payment methods are not available yet';
type Panel = 'account' | 'preferences' | 'ownership' | 'monetization' | 'language' | 'notifications' | 'blocked' | 'muted' | 'messages' | 'content' | 'subscriptions' | 'edit' | 'direct' | null;
const titles: Record<Exclude<Panel, null>, string> = { account: 'Account type', preferences: 'Account preferences', ownership: 'Account ownership and control', monetization: 'Monetization', language: 'Language', notifications: 'Notifications', blocked: 'Blocked users', muted: 'Muted', messages: 'Who can message me', content: 'Content preferences', subscriptions: 'Subscriptions', edit: 'Edit profile', direct: 'Direct Access' };
const getBlocked = () => api.getSettingsAccounts('blocked');
const getMuted = () => api.getSettingsAccounts('muted');

export function SettingsScreen({ creatorPreview, onCreatorPreviewChange, profile, onClose, onSaved, onLogout, openWeb: _openWeb, initialPanel = null }: { initialPanel?: Panel; creatorPreview: boolean; onCreatorPreviewChange: (enabled: boolean) => void; profile: UnifiedProfile['profile']; onClose: () => void; onSaved: () => void; onLogout: () => Promise<void>; openWeb: (path: string) => void }) {
  const { openAppLink: openWeb, nativeDestination } = useNativeNavigation();
  const [panel, setPanel] = useState<Panel>(initialPanel);
  const [walletOpen, setWalletOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [subscriptionsOpen, setSubscriptionsOpen] = useState(false);
  const [blockedOpen, setBlockedOpen] = useState(false);
  const [mutedOpen, setMutedOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [businessOpen, setBusinessOpen] = useState(false);
  const [privacyNotice, setPrivacyNotice] = useState<{ text: string } | null>(null);
  const [paymentMethodsNotice, setPaymentMethodsNotice] = useState(0);
  const [notificationsOpen, setNotificationsOpen] = useState(initialPanel === 'notifications');
  const [dashboardOpen, setDashboardOpen] = useState(false);
  const [growOpen, setGrowOpen] = useState(false);
  const openSettingsLink = (path: string) => { if (path === '/studio') { setPanel(null); setReturnPanel(null); setDashboardOpen(true); } else if (path === '/grow') setGrowOpen(true); else openWeb(path); };
  const [verificationView, setVerificationView] = useState<VerificationView | null>(null);
  const [returnPanel, setReturnPanel] = useState<Panel>(null);
  const [dreamEditor, setDreamEditor] = useState<{ dream: Dream | null } | null>(null);
  const openAccountType = () => { setReturnPanel('monetization'); setPanel('account'); };
  const openDirectAccess = () => { setReturnPanel('monetization'); setPanel('direct'); };
  const openWorld = () => void run(async () => { const result = await api.listOwnPublications('WORLD,PREMIUM_WORLD', '', 1); openWeb(creatorWorldPath(result.items)); });
  const openDream = () => void run(async () => { const result = await api.getDream(profile.username || ''); setDreamEditor({ dream: result.dream || null }); });
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const locked = useRef(false), mounted = useRef(true);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const account = useSettingsResource(api.getAccountSettings), privacy = useSettingsResource(api.getPrivacy);
  const notifications = useSettingsResource(api.getNotificationSettings), blocked = useSettingsResource(getBlocked), muted = useSettingsResource(getMuted);
  const monetization = useSettingsResource(api.getMonetizationSettings), wallet = useSettingsResource(api.getWallet);
  const memberships = useSettingsResource(api.getSettingsMemberships);
  const resources = [account, privacy, notifications, blocked, muted, monetization, wallet, memberships];
  const reload = () => Promise.all(resources.map(resource => resource.reload()));
  const reloadRef = useRef(reload); reloadRef.current = reload;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => { const sub = AppState.addEventListener('change', state => { if (state === 'active' && !locked.current) void reloadRef.current(); }); return () => sub.remove(); }, []);
  useEffect(() => { setError(''); if (panel !== null) setNotice(''); scroll.current?.scrollTo({ y: 0, animated: false }); }, [panel]);
  useEffect(() => { if (!notice) return; const timer = setTimeout(() => setNotice(''), 3500); return () => clearTimeout(timer); }, [notice]);
  useEffect(() => {
    if (!paymentMethodsNotice) return;
    const timer = setTimeout(() => setPaymentMethodsNotice(0), 2800);
    return () => clearTimeout(timer);
  }, [paymentMethodsNotice]);
  useEffect(() => { setPaymentMethodsNotice(0); }, [panel, walletOpen]);
  useEffect(() => {
    if (!privacyNotice) return;
    const timer = setTimeout(() => setPrivacyNotice(null), 2800);
    return () => clearTimeout(timer);
  }, [privacyNotice]);
  useEffect(() => { setPrivacyNotice(null); }, [panel, walletOpen, subscriptionsOpen]);
  const run = async (action: () => Promise<void>) => {
    if (locked.current) return;
    locked.current = true; setBusy(true); setError(''); setNotice('');
    try { await action(); } catch (failure) { if (mounted.current) setError(failure instanceof Error ? failure.message : 'Could not update settings. Please try again.'); }
    finally { locked.current = false; if (mounted.current) setBusy(false); }
  };
  const goBack = () => { if (!locked.current) panel ? (setPanel(returnPanel), setReturnPanel(null)) : onClose(); };
  const savePrivacy = (key: string, value: string | boolean) => run(async () => {
    setPrivacyNotice(null);
    const result = await api.updatePrivacy({ [key]: value });
    privacy.setData(result); onSaved();
    if (mounted.current && (key === 'activityStatus' || key === 'readReceipts')) {
      setPrivacyNotice({ text: privacyToggleNotice(key, result.privacySettings[key] !== false) });
    }
  });
  const logout = () => setLogoutOpen(true);
  const changed = () => { onSaved(); void reload(); };
  const actions = { busy, run, onSaved: changed, openWeb: openSettingsLink };
  const preferences = privacy.data?.privacySettings || {};
  const language = account.data?.preferences?.preferredLanguage || 'en';
  const accountType = account.data?.account.profileAccountType || profile.profileAccountType || profile.profileType;
  const professional = professionalAccount({ ...profile, profileType: accountType, profileAccountType: accountType === 'personal' || accountType === 'creator' || accountType === 'business' ? accountType : undefined });
  const accountName = accountType ? accountType.charAt(0).toUpperCase() + accountType.slice(1) : '';
  const category = account.data?.account.profileCategory;
  const audience = messageAudience(preferences);
  const cycleMessageAudience = () => void run(async () => {
    const previous = privacy.data;
    if (!previous || privacy.loading || privacy.error) return;
    const next = nextMessageAudience(messageAudience(previous.privacySettings));
    privacy.setData({ ...previous, privacySettings: { ...previous.privacySettings, messageAudience: next, allowDirectMessages: next !== 'no_one' } });
    try {
      const result = await api.updatePrivacy({ messageAudience: next });
      if (mounted.current) { privacy.setData(result); onSaved(); }
    } catch (failure) {
      if (mounted.current) privacy.setData(previous);
      throw failure;
    }
  });
  const togglePublicSupporters = () => void run(async () => {
    if (!privacy.data || privacy.loading || privacy.error) return;
    setPrivacyNotice(null); setPaymentMethodsNotice(0);
    const result = await api.updatePrivacy({ showFollowers: !Boolean(privacy.data.privacySettings.showFollowers) });
    if (!mounted.current) return;
    privacy.setData(result);
    if (typeof result.privacySettings.showFollowers !== 'boolean') {
      throw new Error('Public supporter visibility is unavailable for this account.');
    }
    onSaved();
    setPrivacyNotice({ text: result.privacySettings.showFollowers ? 'Supporters shown' : 'List hidden — your count stays public' });
  });
  const blockedAccounts = blocked.data?.items || [], mutedAccounts = muted.data?.items || [];
  const privacyDisabled = busy || privacy.loading || !privacy.data || Boolean(privacy.error);
  const number = privacy.data?.memberNumber ?? profile.memberNumber;
  const hasNumber = typeof number === 'number' && Number.isSafeInteger(number) && number > 0 && number <= 10000;
  const mainErrors = resources.map((resource, index) => resource.error ? `${['Account', 'Privacy', 'Notifications', 'Blocked users', 'Muted', 'Monetization', 'Wallet', 'Subscriptions'][index]}: ${resource.error}` : '').filter(Boolean);
  const status = (resource: { loading: boolean; error: string; data: unknown }, detail: string) => resource.loading && !resource.data ? 'Loading…' : resource.error ? 'Unable to load · pull down to retry' : detail;
  const panelResource = panel === 'account' || panel === 'language' || panel === 'preferences' ? account : panel === 'monetization' ? monetization : panel === 'notifications' ? notifications : panel === 'blocked' ? blocked : panel === 'muted' ? muted : panel === 'messages' ? privacy : null;
  const main = panel === 'messages' || panel === null || panel === 'language' || panel === 'account' || panel === 'ownership' || panel === 'edit' || panel === 'direct';
  return <Modal animationType="slide" onRequestClose={goBack}><SafeAreaView style={s.safe}>
    <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={s.body} refreshControl={main || panel === 'monetization' ? <RefreshControl refreshing={resources.some(resource => resource.loading) && resources.some(resource => Boolean(resource.data))} onRefresh={() => { if (!locked.current) void reload(); }} tintColor="#9CCBFF" /> : undefined}>
      <View style={[s.header, { paddingHorizontal: 0 }]}><Pressable accessibilityRole="button" accessibilityLabel={panel ? 'Back to Settings' : 'Back to profile'} disabled={busy} style={s.back} onPress={goBack}><Feather name="chevron-left" size={24} color="#FFF" /></Pressable><Text style={[s.title, { flex: 1 }]}>{main ? 'Settings' : titles[panel]}</Text></View>
      {main ? <>
        <Section title="Account" />
        <Row title="Account type" detail={status(account, `${accountName}${category ? ` · ${category}` : ''}`)} disabled={busy || !account.data || Boolean(account.error)} onPress={() => setPanel('account')} />
        <Row title="Business & bookings" detail="Business licence review, bookings and booking disputes" disabled={busy} onPress={() => setBusinessOpen(true)} />
        <Row title="Account ownership and control" detail="Deactivate or delete" disabled={busy} onPress={() => setPanel('ownership')} />
        <Row title="Monetization" detail={status(monetization, monetization.data?.enabled ? `Gifts and Dream on · ${monetization.data.payoutsReady ? 'payouts ready' : 'set up payouts'}` : 'Off · complete eligibility')} disabled={busy || !monetization.data || Boolean(monetization.error)} onPress={() => setPanel('monetization')} />
        {professional ? <Row title="Verification" detail={profile.verified ? 'Verified · reviewed by @seen' : 'Identity review by the @seen team'} disabled={busy} onPress={() => setVerificationView('verify')} /> : null}
        <Row title="Edit profile" disabled={busy} onPress={() => setPanel('edit')} />
        <Row title="Language" detail={status(account, settingsLanguages.find(item => item.code === language)?.name || language)} disabled={busy || !account.data || Boolean(account.error)} onPress={() => setPanel('language')} />
        {hasNumber ? <Toggle title="Show my number" detail={`№${number.toLocaleString()} · next to your name`} value={privacy.data?.showMemberNumber !== false} disabled={privacyDisabled} onChange={value => void run(async () => { privacy.setData(await api.updateMemberNumberVisibility(value)); onSaved(); })} /> : null}
        {professional ? <><Section title={accountType === 'business' ? 'Business' : 'Creator'} /><Row title="Direct Access" detail={profile.directAccess?.enabled ? `Messages ${profile.directAccess.priceStars ?? 0}${profile.directAccess.callEnabled ? ` · Calls ${profile.directAccess.callPriceStars ?? 0} coins/${profile.directAccess.callDurationMinutes ?? 2} min` : ' · Calls off'}` : 'Messages and calls · manage pricing'} disabled={busy} onPress={() => setPanel('direct')} /><Row title="Professional dashboard" disabled={busy} onPress={() => setDashboardOpen(true)} />{profile.creatorApprovalStatus === 'approved' ? <Pressable accessibilityRole="switch" accessibilityLabel="Preview as a new creator" accessibilityState={{ checked: creatorPreview, disabled: busy }} disabled={busy} onPress={() => onCreatorPreviewChange(!creatorPreview)} style={s.row}><View style={s.copy}><Text style={s.rowTitle}>Preview as a new creator</Text><Text style={s.detail}>See the onboarding and earning examples</Text></View><Text style={creatorPreview ? s.blue : s.detail}>{creatorPreview ? 'On' : 'Off'}</Text></Pressable> : null}</> : null}
        <Section title="Preferences" />
        <Row title="Notifications" detail="By type — comments, reactions, income" disabled={busy} onPress={() => setNotificationsOpen(true)} />
        <Row title="Content preferences" detail="Topics, people, what you see" disabled={busy} onPress={() => setPanel('content')} />
        <Row title="Account preferences" detail="Time zone and password" disabled={busy || !account.data || Boolean(account.error)} onPress={() => setPanel('preferences')} />
        <Section title="Payments" />
        <Row title="Wallet" detail={!wallet.error && wallet.data?.wallet.balance !== undefined ? <CoinAmount value={wallet.data.wallet.balance} color="rgba(255,255,255,.4)" size={12} /> : status(wallet, 'Balance unavailable')} disabled={busy} onPress={() => setWalletOpen(true)} />
        <Row title="Payment methods" detail={paymentMethodsUnavailable} disabled={busy} onPress={() => { setError(''); setNotice(''); setPaymentMethodsNotice(value => value + 1); }} />
        <Row title="Subscriptions" detail={status(memberships, subscriptionSummary(memberships.data?.items || []))} disabled={busy} onPress={() => setSubscriptionsOpen(true)} />
        <View onLayout={event => { if (initialPanel === 'messages') scroll.current?.scrollTo({y:event.nativeEvent.layout.y,animated:false}); }}><Section title="Privacy & safety" /></View>
        <Toggle prototype title="Activity status" detail="Mutual follows see when you’re active now. Never a time." value={preferences.activityStatus !== false} disabled={privacyDisabled} onChange={value => void savePrivacy('activityStatus', value)} />
        <Toggle prototype title="Read receipts" detail="Blue ticks when you’ve read a message — both ways" value={preferences.readReceipts !== false} disabled={privacyDisabled} onChange={value => void savePrivacy('readReceipts', value)} />
        <Row title="Blocked users" detail={status(blocked, blockedAccounts.length ? `${blockedAccounts.length} blocked` : 'You haven’t blocked anyone')} disabled={busy} onPress={() => setBlockedOpen(true)} />
        <Row title="Muted" detail={status(muted, mutedAccounts.length ? `${mutedAccounts.length} muted` : 'No one muted')} disabled={busy} onPress={() => setMutedOpen(true)} />
        <Row title="Who can message me" detail={status(privacy, messageAudienceLabels[audience])} disabled={privacyDisabled} onPress={cycleMessageAudience} />
        <Row title="Public supporters" detail={status(privacy, preferences.showFollowers ? 'Shown on your profile' : 'Hidden')} disabled={privacyDisabled} onPress={togglePublicSupporters} />
        <Section title="Support" />
        <Row title="Help Center" detail="Coins, worlds, payouts, safety" disabled={busy} onPress={() => setHelpOpen(true)} />
        <Row title="Terms & Privacy" detail="The deal, the rules, your data" disabled={busy} onPress={() => setTermsOpen(true)} />
        <Row title="Report a problem" detail="A human reads every report" disabled={busy} onPress={() => setReportOpen(true)} />
        <Row title="About" detail="Be seen. Get paid." disabled={busy} onPress={() => setAboutOpen(true)} />
        <Button title="Log out" disabled={busy} onPress={logout} />
        <Text style={s.footer}>@seen by Atseen</Text>
        {mainErrors.length ? <Feedback error={mainErrors.join('\n')} retry={() => void reload()} /> : null}
      </> : <>
        {panelResource ? <Feedback loading={panelResource.loading} error={panelResource.error} retry={() => void panelResource.reload()} /> : null}
        {panel === 'preferences' && account.data && !account.error ? <AccountPreferencesPanel {...actions} account={account.data} onAccountSaved={account.setData} onLogout={onLogout} /> : null}
        {panel === 'monetization' && monetization.data && !monetization.error ? <MonetizationPanel {...actions} data={monetization.data} onChange={monetization.setData} onAccountType={openAccountType} onDirectAccess={openDirectAccess} onDream={openDream} onWorld={openWorld} onBankSetup={() => setVerificationView('setup')} onVerification={() => setVerificationView('verify')} /> : null}
        {panel === 'content' ? <ContentPanel {...actions} accountId={String(profile.ownerUserId || profile.id || profile._id || profile.username || '')} /> : null}
        {panel === 'blocked' || panel === 'muted' ? <>{!(panel === 'blocked' ? blocked : muted).loading && !(panel === 'blocked' ? blocked : muted).error && !(panel === 'blocked' ? blockedAccounts : mutedAccounts).length ? <Text style={s.paragraph}>{panel === 'blocked' ? 'You haven’t blocked anyone.' : 'No one muted.'}</Text> : null}{(panel === 'blocked' ? blockedAccounts : mutedAccounts).map(person => <Row key={person.id} title={person.displayName} detail={person.username ? `@${person.username}` : undefined} trailing={<Text style={s.blue}>{panel === 'blocked' ? 'Unblock' : 'Unmute'}</Text>} disabled={busy} onPress={() => Alert.alert(panel === 'blocked' ? 'Unblock this account?' : 'Unmute this account?', person.displayName, [{ text: 'Cancel', style: 'cancel' }, { text: panel === 'blocked' ? 'Unblock' : 'Unmute', onPress: () => void run(async () => { await api.removeSettingsAccount(panel, person.id); const resource = panel === 'blocked' ? blocked : muted; resource.setData({ items: resource.data!.items.filter(item => item.id !== person.id) }); onSaved(); }) }])} />)}</> : null}
      </>}
      <Feedback loading={busy} />
    </ScrollView>
    {error || notice || paymentMethodsNotice ? <View pointerEvents="none" style={{ position: 'absolute', bottom: 24, left: 20, right: 20, padding: 14, backgroundColor: '#20262E', borderWidth: 1, borderColor: '#38424F', borderRadius: 14 }}><Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={error ? s.danger : s.blue}>{error || notice || paymentMethodsUnavailable}</Text></View> : null}
    {privacyNotice && !error ? <View pointerEvents="none" style={{ position: 'absolute', top: 64, alignSelf: 'center', maxWidth: '90%', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 24, backgroundColor: '#181D25', borderWidth: 1, borderColor: 'rgba(255,255,255,.08)' }}><Text accessibilityLiveRegion="polite" accessibilityRole="alert" style={{ color: '#FFF', fontSize: 12, fontWeight: '600', textAlign: 'center' }}>{privacyNotice.text}</Text></View> : null}
    {logoutOpen ? <LogoutConfirmSheet onClose={() => setLogoutOpen(false)} onConfirm={onLogout} /> : null}
    {walletOpen ? <WalletScreen profile={profile} onClose={() => { setWalletOpen(false); void wallet.reload(); }} onSaved={changed} openWeb={openWeb} /> : null}
    {subscriptionsOpen ? <SubscriptionsSheet onClose={() => { setSubscriptionsOpen(false); void memberships.reload(); }} onSaved={changed} onWallet={() => { setSubscriptionsOpen(false); setWalletOpen(true); }} /> : null}
    {blockedOpen ? <BlockedUsersSheet onClose={() => { setBlockedOpen(false); void blocked.reload(); }} onChanged={data => { blocked.setData(data); onSaved(); }} /> : null}
    {mutedOpen ? <MutedUsersSheet onClose={() => { setMutedOpen(false); void muted.reload(); }} onChanged={data => { muted.setData(data); onSaved(); }} /> : null}
    {helpOpen ? <HelpCenterScreen onClose={() => setHelpOpen(false)} /> : null}
    {termsOpen ? <TermsPrivacyScreen onClose={() => setTermsOpen(false)} /> : null}
    {aboutOpen ? <AboutScreen onClose={() => setAboutOpen(false)} /> : null}
    {businessOpen ? <BusinessBookingsScreen profile={{...profile, profileAccountType: accountType as 'personal' | 'creator' | 'business'}} onClose={() => setBusinessOpen(false)} /> : null}
    {reportOpen ? <ReportProblemScreen onClose={() => setReportOpen(false)} /> : null}
    {notificationsOpen ? <NotificationSettingsSheet onClose={() => { setNotificationsOpen(false); if (panel === 'notifications') setPanel(null); }} onSaved={() => { onSaved(); void notifications.reload(); }} /> : null}
    {panel === 'language' && account.data ? <LanguageSettingsSheet account={account.data} onClose={() => setPanel(null)} onSaved={result => { account.setData(result); setPanel(null); onSaved(); setNotice('Language preference saved'); }} /> : null}
    {panel === 'account' && account.data ? <AccountTypeSheet account={account.data} onClose={() => { setPanel(returnPanel); setReturnPanel(null); }} openWeb={openSettingsLink} onSaved={result => { const next = result.account.profileAccountType; if (next === account.data!.account.profileAccountType) setNotice('Saved'); else if (next === 'personal') setNotice('Switched to Personal account'); account.setData({ ...account.data!, ...result, preferences: account.data!.preferences }); onSaved(); void monetization.reload(); }} /> : null}
    {panel === 'ownership' ? <OwnershipSheet onClose={() => setPanel(null)} onLogout={onLogout} onSaved={changed} openWeb={openWeb} /> : null}
    {panel === 'edit' ? <EditProfileScreen profile={profile} onClose={() => { setPanel(null); void reload(); }} onSaved={onSaved} openWeb={openWeb} /> : null}
    {panel === 'direct' ? <DirectAccessSettingsScreen creatorId={String(profile.ownerUserId || profile.id || profile._id || '')} onClose={() => { setPanel(returnPanel); setReturnPanel(null); }} onSaved={changed} visible /> : null}
    {verificationView ? <VerificationFlowSheet username={profile.username || ''} initialView={verificationView} onClose={() => { setVerificationView(null); changed(); }} onSaved={changed} onEligibility={() => { setVerificationView(null); setPanel('monetization'); }} /> : null}
    {dreamEditor ? <DreamEditor dream={dreamEditor.dream} username={profile.username || ''} onClose={() => setDreamEditor(null)} onSaved={() => { setDreamEditor(null); changed(); }} /> : null}
    {dashboardOpen ? <CreatorDashboardScreen profile={profile} business={accountType === 'business'} canGrow={accountType === 'creator' || accountType === 'business' || (!accountType && profile.creatorApprovalStatus === 'approved')} onClose={() => setDashboardOpen(false)} openWeb={openSettingsLink} onEditProfile={() => { setDashboardOpen(false); setPanel('edit'); }} /> : null}
    {growOpen ? <GrowScreen profile={profile} onClose={() => setGrowOpen(false)} openWeb={openWeb} /> : null}
  </SafeAreaView>{nativeDestination}</Modal>;
}
