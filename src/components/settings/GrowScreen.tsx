import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Image, Modal, Platform, Pressable, RefreshControl, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { api, resolveMediaUrl, WEB_BASE_URL } from '../../services/api';
import type { UnifiedProfile } from '../../types';
import type { GrowPerson } from '../../services/creatorDashboardTypes';
import { growEstimate, growLinks, growProgress, initialGrowCalculator, sliderValue } from '../../utils/growPresentation';
import { useSettingsResource } from './useSettingsResource';
import { SettingsFeedback } from './SettingsPrimitives';
import { SettingsBottomSheet } from './SettingsBottomSheet';
import { GrowShareSheet } from './GrowShareSheet';
import { GrowFeaturingSheet } from './GrowFeaturingSheet';
import { GrowFanPreview } from './GrowFanPreview';

function Card({ children }: { children: ReactNode }) { return <View style={s.card}>{children}</View>; }
function Label({ children }: { children: string }) { return <Text style={s.label}>{children.toUpperCase()}</Text>; }
function Button({ title, onPress, secondary, disabled }: { title: string; onPress: () => void; secondary?: boolean; disabled?: boolean }) { return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[s.button, secondary && s.secondary, disabled && { opacity: .4 }]}><Text style={[s.buttonText, secondary && { color: '#E6E9ED' }]}>{title}</Text></Pressable>; }
function Link({ title, onPress, disabled }: { title: string; onPress: () => void; disabled?: boolean }) { return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={{ paddingVertical: 10, opacity: disabled ? .4 : 1 }}><Text style={s.link}>{title}</Text></Pressable>; }
function Avatar({ person, size = 34 }: { person?: GrowPerson | null; size?: number }) { return person?.avatar ? <Image source={{ uri: resolveMediaUrl(person.avatar) }} style={{ width: size, height: size, borderRadius: size / 2 }} /> : <View style={[s.avatar, { width: size, height: size, borderRadius: size / 2 }]}><Text style={s.link}>{(person?.name || person?.username || '?')[0].toUpperCase()}</Text></View>; }
function Range({ title, value, min, max, step, onChange, money }: { title: string; value: number; min: number; max: number; step: number; onChange: (value: number) => void; money?: boolean }) {
  const [width, setWidth] = useState(0);
  const ratio = (value - min) / (max - min);
  return <View style={{ marginTop: 18 }}><View style={s.line}><Text style={s.copy}>{title}</Text><Text style={s.rangeValue}>{money ? '$' : ''}{value.toLocaleString()}</Text></View>
    <View accessible accessibilityRole="adjustable" accessibilityLabel={title} accessibilityValue={{ min, max, now: value, text: `${money ? '$' : ''}${value}` }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={event => onChange(Math.max(min, Math.min(max, value + (event.nativeEvent.actionName === 'increment' ? step : -step))))}
      onLayout={event => setWidth(event.nativeEvent.layout.width)} onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true} onResponderTerminationRequest={() => false} onResponderGrant={event => onChange(sliderValue(event.nativeEvent.locationX - 9, width - 18, min, max, step))} onResponderMove={event => onChange(sliderValue(event.nativeEvent.locationX - 9, width - 18, min, max, step))} style={s.slider}>
      <View pointerEvents="none" style={s.sliderTrack}><View style={[s.sliderFill, { width: `${ratio * 100}%` }]} /></View><View pointerEvents="none" style={[s.thumb, { left: Math.max(0, (width - 18) * ratio) }]} />
    </View>
  </View>;
}
const usd = (value = 0) => `$${value.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
type Help = 'spotlight' | 'referral' | null;

export function GrowScreen({ profile, onClose, openWeb }: { profile: UnifiedProfile['profile']; onClose: () => void; openWeb: (path: string) => void }) {
  const resource = useSettingsResource(api.getCreatorGrow);
  const insets = useSafeAreaInsets();
  const top = Math.max(insets.top, Platform.OS === 'android' ? StatusBar.currentHeight || 0 : 0) + 12;
  const [help, setHelp] = useState<Help>(null), [preview, setPreview] = useState(false), [copied, setCopied] = useState(''), [error, setError] = useState('');
  const [shareKind, setShareKind] = useState<'creator' | 'gift' | null>(null);
  const [calculator, setCalculator] = useState({ creators: 1, earnings: 25 });
  const initialized = useRef(false), timer = useRef<ReturnType<typeof setTimeout> | null>(null), mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; if (timer.current) clearTimeout(timer.current); }; }, []);
  useEffect(() => { const listener = AppState.addEventListener('change', state => { if (state === 'active') void resource.reload(); }); return () => listener.remove(); }, [resource.reload]);
  useEffect(() => { if (resource.data && !initialized.current) { setCalculator(initialGrowCalculator(resource.data.creatorReferral?.creators || [])); initialized.current = true; } }, [resource.data]);
  const data = resource.data;
  const links = growLinks(WEB_BASE_URL, profile.username || '', data?.codes);
  const progress = growProgress(data || {}), recent = data?.recent || [], referral = data?.creatorReferral;
  const creators = referral?.creators || [];
  const months = data?.config?.creatorReferral?.months || 12;
  const payoutDays = data?.config?.creatorReferral?.firstPayoutDays ?? 60;
  const estimate = growEstimate(calculator.creators, calculator.earnings, months);
  const copy = async (kind: 'creator' | 'gift') => {
    if (!links[kind]) return;
    setError('');
    try { const success = await Clipboard.setStringAsync(links[kind]); if (!success) throw new Error('Could not copy the link. Please try again.'); if (mounted.current) { setCopied(kind); if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => setCopied(''), 1800); } }
    catch (failure) { if (mounted.current) setError(failure instanceof Error ? failure.message : 'Could not copy the link.'); }
  };
  const share = (kind: 'creator' | 'gift') => { if (links[kind]) { setError(''); setShareKind(kind); } };
  const close = () => { if (help) setHelp(null); else if (preview) setPreview(false); else onClose(); };
  const milestones = [{ value: 100, label: 'Link in bio' }, { value: 250, label: 'Founding' }, { value: 1000, label: 'Discover' }, { value: progress.goal, label: 'Spotlight' }].filter((item, index, rows) => rows.findIndex(row => row.value === item.value) === index).sort((a, b) => a.value - b.value);
  return <Modal animationType="slide" onRequestClose={close}><SafeAreaView edges={['left', 'right', 'bottom']} style={s.safe}>
    <View style={[s.header, { paddingTop: top }]}><Pressable accessibilityRole="button" accessibilityLabel="Back to Creator Dashboard" onPress={close} hitSlop={8} style={s.back}><Feather name="chevron-left" size={24} color="#FFF" /></Pressable><Text style={s.title}>Grow</Text></View>
    <ScrollView key="grow" contentContainerStyle={[s.body, { paddingBottom: 36 + insets.bottom }]} refreshControl={<RefreshControl refreshing={resource.loading && Boolean(data)} onRefresh={() => void resource.reload()} tintColor="#9CCBFF" />}>
      <SettingsFeedback loading={resource.loading && !data} error={resource.error} retry={() => void resource.reload()} />
      {data && !resource.error ? <>
        <Text style={s.hero}>Bring your people.</Text><Text style={[s.copy, { marginTop: 12, marginBottom: 24 }]}>Everyone who joins through your link follows you right away and lands in your world first.</Text>
        <Card><Text style={s.cardLabel}>YOUR LINK</Text><Text selectable style={s.url}>{links.display || 'Your profile link is unavailable'}</Text><View style={[s.line, { marginVertical: 16 }]}><Button title={copied === 'creator' ? 'Copied ✓' : 'Copy link'} disabled={!links.creator} onPress={() => void copy('creator')} /><Button title="Share" secondary disabled={!links.creator} onPress={() => void share('creator')} /></View><Text style={s.small}>Put it in your Instagram and TikTok bio — that’s where your people already are.</Text>{!links.creator ? <Text style={s.small}>Your invitation link is unavailable. Pull down to retry.</Text> : null}</Card>
        <View style={[s.card, s.giftRow]}><View style={s.giftIcon}><Feather name="gift" size={16} color="#CEB66C" /></View><View style={{ flex: 1 }}><Text style={s.bold}>Gift link</Text><Text numberOfLines={1} style={s.small}>{links.gift.replace(/^https?:\/\//, '')}</Text></View><Link title="Share" disabled={!links.gift} onPress={() => void share('gift')} /><Link title={copied === 'gift' ? 'Copied ✓' : 'Copy'} disabled={!links.gift} onPress={() => void copy('gift')} /></View>
        <Label>Came through you</Label><View style={[s.line, { alignItems: 'stretch' }]}><View style={[s.card, s.stat]}><View style={[s.line, { flexWrap: 'wrap', justifyContent: 'flex-start' }]}><Text style={s.statValue}>{progress.total.toLocaleString()}</Text><View style={{ flexDirection: 'row' }}>{recent.slice(0, 3).map(row => <View key={row.id} style={{ marginLeft: -5 }}><Avatar person={row.person} size={23} /></View>)}</View></View><Text style={s.small}>people</Text></View><View style={[s.card, s.stat]}><Text style={[s.statValue, s.blue]}>+{usd(referral?.thisMonthAmount || 0)}</Text><Text style={s.small}>this month from{ '\n' }creators you brought</Text></View></View>
        <Card><View style={[s.line, { alignItems: 'flex-start', flexWrap: 'wrap' }]}><Text style={[s.bold, { flexShrink: 1 }]}>{progress.remaining ? `${progress.remaining.toLocaleString()} more to be featured` : 'Spotlight goal reached'}</Text><Text style={s.small}>{progress.total.toLocaleString()} / {progress.goal.toLocaleString()}</Text></View><View style={[s.track, { marginVertical: 16 }]}><View style={[s.fill, { width: `${progress.percent}%` }]} /></View><Text style={s.copy}>When {progress.goal.toLocaleString()} people join through your link, your profile is featured in Discover for a week. Only real people count, and your profile has to meet our recommendation guidelines.</Text><Link title="How it works ›" onPress={() => setHelp('spotlight')} /><View style={s.line}>{milestones.map(item => <View key={item.value} style={[s.milestone, progress.total >= item.value && s.milestoneDone]}><Text style={[s.bold, progress.total >= item.value && s.blue]}>{progress.total >= item.value ? '✓ ' : ''}{item.value.toLocaleString()}</Text><Text numberOfLines={1} style={s.tiny}>{item.label}</Text></View>)}</View></Card>
        <Label>Where they came from</Label><Card>
          {data.sources?.length ? data.sources.map(row => <View key={row.source} accessibilityLabel={`${row.label}: ${row.count} people, ${row.percent}%`} style={{ marginBottom: 14 }}><View style={s.line}><Text style={s.copy}>{row.label}</Text><Text style={s.bold}>{row.percent}%</Text></View><View style={[s.track, { height: 6, marginTop: 6 }]}><View style={[s.fill, { width: `${Math.max(0, Math.min(100, row.percent))}%` }]} /></View></View>) : <Text style={s.copy}>No source breakdown yet.</Text>}
          {data.sources?.length && !data.counts?.total ? <Text style={s.small}>Your first joins will appear here.</Text> : null}
          <View style={[s.line, { justifyContent: 'flex-start', marginTop: 4 }]}><Feather name="lock" size={12} color="#7D8188" /><Text style={[s.small, { flex: 1 }]}>Totals only — referral sources stay private.</Text></View>
        </Card>
        <Label>Creators you brought</Label><Card><View style={[s.line, { justifyContent: 'flex-start', alignItems: 'baseline', marginBottom: 15 }]}><Text style={[s.statValue, s.blue]}>+{usd(referral?.thisMonthAmount || 0)}</Text><Text style={[s.small, { flex: 1 }]}>this month from creators you brought</Text></View>
          {creators.length ? creators.map(row => <View style={s.personRow} key={row.id}><Avatar person={row.person} /><View style={{ flex: 1 }}><Text style={s.bold}>{row.person?.username ? `@${row.person.username}` : row.person?.name || 'Creator'}</Text><Text style={s.small}>{row.monthsLeft == null ? 'Referral tracked' : `${row.monthsLeft} months left`}</Text></View><Text style={s.green}>+{usd(row.monthEarningsAmount || 0)}</Text></View>) : <View style={s.personRow}><Feather name="users" size={24} color="#9CCBFF" /><View style={{ flex: 1 }}><Text style={s.bold}>Your invited creators appear here</Text><Text style={s.small}>{referral?.enabled ? 'Their cleared earnings are tracked automatically.' : 'Money stays hidden until creator payouts are switched on.'}</Text></View></View>}
          <Text style={[s.copy, { marginTop: 12 }]}>$1 for every $10 they earn — for their first {months === 12 ? 'year' : `${months} months`}. Paid by @seen, never taken from them.</Text><Link title="How it works ›" onPress={() => setHelp('referral')} /><Button title="Invite a creator" disabled={!links.creator} onPress={() => void share('creator')} />
        </Card>
        <Card><Text style={s.cardLabel}>WHAT IT COULD BE</Text><Range title="Creators you bring" min={1} max={50} step={1} value={calculator.creators} onChange={creators => setCalculator(old => ({ ...old, creators }))} /><Range title="Each earns a month" min={25} max={3000} step={25} value={calculator.earnings} onChange={earnings => setCalculator(old => ({ ...old, earnings }))} money /><View style={[s.line, { justifyContent: 'flex-start', alignItems: 'baseline', marginTop: 18 }]}><Text style={[s.statValue, s.blue, { fontSize: 34 }]}>{usd(estimate.monthly)}</Text><Text style={s.small}>a month to you</Text></View><Text style={[s.small, { marginTop: 8 }]}>that’s {usd(estimate.year)} over their first {months === 12 ? 'year' : `${months} months`}</Text><Text style={[s.tiny, { marginTop: 10 }]}>Estimate only. Starts from your real data; actual rewards depend on eligible cleared earnings.</Text></Card>
        <Label>Recent</Label><Card>{recent.length ? recent.map(row => <View key={row.id} style={s.personRow}><Avatar person={row.person} /><View style={{ flex: 1 }}><Text style={s.bold}>{row.person?.name || 'Seen member'}</Text><Text style={s.small}>Via your link{row.attributedAt && Number.isFinite(Date.parse(row.attributedAt)) ? ` · ${new Date(row.attributedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` : ''}</Text></View><Text style={s.green}>+{usd(row.earningsAmount || 0)}</Text></View>) : <Text style={s.copy}>Your invitations will appear here after someone joins.</Text>}</Card>
        <View style={{ alignItems: 'center', marginTop: 8 }}><Link title="See what your fans see ›" onPress={() => setPreview(true)} /></View>
      </> : null}
    </ScrollView>
    {error || copied ? <View pointerEvents="none" style={[s.toast, { bottom: 20 + insets.bottom }]}><Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={s.copy}>{error || (copied === 'preview' ? 'This is what your fans see ✓' : 'Link copied')}</Text></View> : null}
    {help === 'spotlight' ? <GrowFeaturingSheet onClose={() => setHelp(null)} /> : null}
    {help === 'referral' ? <SettingsBottomSheet title="Bring a creator, earn with them" busy={false} onClose={() => setHelp(null)} pageKey={help} closeLabel="Close Grow information"><Text style={s.title}>Bring a creator, earn with them</Text><Text style={[s.copy, { marginVertical: 16 }]}>Simple, and the same for everyone.</Text>{([
      ['$1 for every $10 they earn', `For their first ${months} months on @seen. Gifts, Worlds, paid Seens and Direct Access all count.`], ['Never from their pocket', 'It comes from @seen’s share. They keep every dollar.'], ['Real creators, real money', 'Only cleared earnings count. Refunds are clawed back and accounts you control do not count.'], ['Lands in your Wallet', `Together with your other earnings. First payout after ${payoutDays} days.`], ['Private', 'You see what you get from each creator. They only see that you invited them.'],
    ]).map(([title, description]) => <View key={title} style={s.helpRow}><Text style={s.bold}>{title}</Text><Text style={s.copy}>{description}</Text></View>)}<Button title="Invite a creator" disabled={!links.creator} onPress={() => { setHelp(null); share('creator'); }} /></SettingsBottomSheet> : null}
    {shareKind ? <GrowShareSheet profile={profile} url={links[shareKind]} gift={shareKind === 'gift'} onClose={() => setShareKind(null)} /> : null}
    {preview ? <GrowFanPreview code={data?.codes?.creator || ''} onClose={() => setPreview(false)} onJoin={() => { setPreview(false); setCopied('preview'); if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => setCopied(''), 2500); }} /> : null}
  </SafeAreaView></Modal>;
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#0A0C0F' }, header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 22, paddingBottom: 14, width: '100%', maxWidth: 490, alignSelf: 'center' }, back: { width: 44, height: 44, borderRadius: 24, backgroundColor: '#1B1E22', alignItems: 'center', justifyContent: 'center' }, title: { fontSize: 20, fontWeight: '700', color: '#FFF' }, body: { paddingHorizontal: 22, paddingTop: 12, maxWidth: 490, width: '100%', alignSelf: 'center' },
  hero: { fontSize: 28, lineHeight: 34, fontWeight: '800', letterSpacing: -.8, color: '#FFF' }, copy: { color: '#A7A8AD', fontSize: 13, lineHeight: 21 }, small: { color: '#7D8188', fontSize: 11.5, lineHeight: 17 }, tiny: { color: '#7D8188', fontSize: 10, lineHeight: 15 }, bold: { color: '#F5F5F6', fontSize: 13, lineHeight: 19, fontWeight: '700' }, blue: { color: '#BFE3FF' }, green: { color: '#6ECF97', fontSize: 13, fontWeight: '700' },
  card: { backgroundColor: '#141618', borderColor: 'rgba(255,255,255,.055)', borderWidth: 1, padding: 18, borderRadius: 23, marginBottom: 12 }, label: { color: '#75787E', fontSize: 11, fontWeight: '800', letterSpacing: 1, marginTop: 22, marginBottom: 12 }, cardLabel: { color: '#75787E', fontSize: 10.5, letterSpacing: 1.1, fontWeight: '800' }, url: { color: '#FFF', fontWeight: '800', fontSize: 21, marginTop: 13 }, line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 9 },
  button: { flexGrow: 1, flexBasis: 0, backgroundColor: '#9CCBFF', minHeight: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 12 }, secondary: { backgroundColor: '#242729' }, buttonText: { color: '#080D12', fontSize: 13, fontWeight: '700' }, link: { color: '#9CCBFF', fontSize: 12, fontWeight: '700' }, giftRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, paddingHorizontal: 16, borderRadius: 18 }, giftIcon: { backgroundColor: '#302C20', width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  stat: { flex: 1, padding: 16 }, statValue: { color: '#FFF', fontSize: 28, fontWeight: '800', letterSpacing: -.5 }, avatar: { backgroundColor: '#29343F', alignItems: 'center', justifyContent: 'center' }, track: { height: 7, backgroundColor: '#24272A', borderRadius: 5, overflow: 'hidden' }, fill: { height: '100%', backgroundColor: '#9CCBFF', borderRadius: 5 }, milestone: { flex: 1, backgroundColor: '#1D2023', paddingHorizontal: 3, paddingVertical: 10, borderRadius: 12, alignItems: 'center', gap: 3 }, milestoneDone: { backgroundColor: '#242C35' }, personRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9 },
  rangeValue: { color: '#FFF', fontSize: 17, fontWeight: '700' }, slider: { height: 38, justifyContent: 'center' }, sliderTrack: { height: 6, marginHorizontal: 9, backgroundColor: '#45484A', borderRadius: 6, overflow: 'hidden' }, sliderFill: { height: 6, backgroundColor: '#9CCBFF' }, thumb: { position: 'absolute', top: 10, width: 18, height: 18, borderRadius: 10, backgroundColor: '#9CCBFF' }, helpRow: { paddingVertical: 12, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,.06)', gap: 5 }, preview: { alignItems: 'center', paddingTop: 28 }, benefit: { width: '100%', flexDirection: 'row', gap: 12, paddingVertical: 14 }, toast: { position: 'absolute', left: 22, right: 22, borderRadius: 12, backgroundColor: '#242D39', padding: 14 },
});
