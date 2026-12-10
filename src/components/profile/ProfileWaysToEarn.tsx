import { COIN_IMAGE } from '../CoinIcon';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Feather } from '@expo/vector-icons';
import { api, resolveMediaUrl, WEB_BASE_URL } from '../../services/api';
import { earningsProjection, giftProfileUrl, type EarnPitch, type EarningsExample } from '../../services/waysToEarnTypes';
import { useSettingsResource } from '../settings/useSettingsResource';
import { SettingsBottomSheet } from '../settings/SettingsBottomSheet';
import { CreatorPayoutInfoSheet } from '../settings/CreatorPayoutInfoSheet';
import { colors } from '../../theme';
import type { UnifiedProfile } from '../../types';
const money = (amount: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(amount);
const labels = { world: 'World', seen: 'Paid Seen', gift: 'Gifts' };
const copy = {
  world: ['A World — income every month', 'Your closest fans pay monthly for everything you share: stories, chapters, private circles.', 'Open my World'],
  seen: ['A Paid Seen — create once, keep earning', 'Share something worth keeping. People unlock it once and keep access to every chapter.', 'Create a Paid Seen'],
  gift: ['Gifts — support from your fans', 'People can support your work with gifts. Share your gift link so they can find you.', 'Copy gift link'],
};
function Coin({ size = 12 }: { size?: number }) { return <Image source={COIN_IMAGE} style={{ width: size, height: size }} />; }
export function EarningsCalculator({ recurring = true, rate }: { recurring?: boolean; rate?: number }) {
  const [price, setPrice] = useState(recurring ? 490 : 190), [people, setPeople] = useState(25), [railWidth, setRailWidth] = useState(1);
  const amount = earningsProjection(price, people, rate);
  const selectPeople = (x: number) => setPeople(Math.min(500, Math.max(1, Math.round(x / railWidth * 499) + 1)));
  return <View style={s.card}><Text style={s.eyebrow}>YOUR TURN</Text><Text style={s.bodyText}>{recurring ? 'Your monthly price' : 'Your Seen price'}</Text>
    <View style={s.prices}>{(recurring ? [190,490,990] : [90,190,290,490]).map(value => <Pressable accessibilityRole="button" accessibilityLabel={`${value} coins`} accessibilityState={{ selected: price === value }} key={value} onPress={() => setPrice(value)} style={[s.price, price === value && s.selected]}><Coin /><Text style={[s.priceText, price === value && s.dark]}>{value}</Text></Pressable>)}</View>
    <View style={s.line}><Text style={[s.bodyText, s.flex]}>{recurring ? 'Fans who join' : 'People who unlock'}</Text><Text style={s.people}>{people}</Text></View>
    <View accessible accessibilityRole="adjustable" accessibilityLabel={recurring ? 'Fans who join' : 'People who unlock'} accessibilityValue={{ min: 1, max: 500, now: people }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={event => setPeople(current => Math.max(1, Math.min(500, current + (event.nativeEvent.actionName === 'increment' ? 1 : -1))))} onLayout={event => setRailWidth(event.nativeEvent.layout.width)} onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true} onResponderGrant={event => selectPeople(event.nativeEvent.locationX)} onResponderMove={event => selectPeople(event.nativeEvent.locationX)} style={s.slider}><View pointerEvents="none" style={s.track}><View style={[s.fill, { width: `${(people - 1) / 499 * 100}%` }]} /></View><View pointerEvents="none" style={[s.thumb, { left: `${Math.min(96, (people - 1) / 499 * 100)}%` }]} /></View>
    <Text style={s.amount}>{amount === null ? '--' : money(amount)} <Text style={s.amountNote}>{recurring ? 'every month' : 'one-time'}</Text></Text>
    <Text style={s.note}>{amount === null ? 'Exchange rate unavailable. Retry to load projections.' : recurring ? `at ${price} coins a month · ${money(amount * 12)} a year` : `at ${price} coins per unlock`}</Text>
  </View>;
}
function Example({ example, type, onOpen }: { example: EarningsExample | null; type?: EarnPitch; onOpen: (username: string) => void }) {
  if (!example) return <View style={s.card}><Text style={s.bodyText}>No public creator example is available yet.</Text></View>;
  const rows = type === 'world' ? [['Her World', example.world.income, `${example.world.members} members`, 'every month']] : type === 'seen' ? [['Paid Seen', example.paidSeen.income, `${example.paidSeen.owners} owners`, 'earned']] : type === 'gift' ? [['Gifts', example.gifts.income, `${example.gifts.count} gifts`, 'from fans']] : [['World',example.world.income,`${example.world.members} members`,'every month'],['Paid Seen',example.paidSeen.income,`${example.paidSeen.owners} owners`,'earned'],['Gifts',example.gifts.income,`${example.gifts.count} gifts`,'from fans']];
  return <View style={s.card}><Text style={s.eyebrow}>• A REAL EXAMPLE</Text><Pressable accessibilityRole="button" accessibilityLabel={`View ${example.username}`} onPress={() => onOpen(example.username)} style={s.person}>{example.avatar ? <Image source={{ uri: resolveMediaUrl(example.avatar) }} style={s.avatar} /> : <View style={s.avatar}><Feather name="user" color={colors.blue} size={20} /></View>}<View style={s.flex}><Text style={s.personName}>@{example.username}</Text><Text style={s.note}>{example.followers.toLocaleString()} followers</Text></View><Text style={s.note}>Profile ›</Text></Pressable>{rows.map(([title,income,note,period]) => <View key={String(title)} style={[s.line,{ marginTop: 18 }]}><View style={s.flex}><Text style={s.bodyText}>{title}</Text><Text style={s.note}>{note}</Text></View><View><Text style={s.exampleMoney}>{money(Number(income))}</Text><Text style={[s.note,{ textAlign:'right' }]}>{period}</Text></View></View>)}</View>;
}
export function ProfileWaysToEarn({ profile, compact = true, onHow, onWorld, onPaidSeen, onProfile, openWeb, requestedPitch, onPitchHandled }: { requestedPitch?: EarnPitch | null; onPitchHandled?: () => void; profile: UnifiedProfile['profile']; compact?: boolean; onHow: () => void; onWorld: () => void; onPaidSeen: () => void; onProfile: (username: string) => void; openWeb: (path: string) => void }) {
  const resource = useSettingsResource(api.getWaysToEarn), monetization = useSettingsResource(api.getMonetizationSettings);
  const [pitch, setPitch] = useState<EarnPitch | null>(null), [fees, setFees] = useState(false), [copied, setCopied] = useState(false), [copyError, setCopyError] = useState('');
  useEffect(() => { if (requestedPitch) { setPitch(requestedPitch); setCopied(false); setCopyError(''); onPitchHandled?.(); } }, [requestedPitch, onPitchHandled]);
  const [closing, setClosing] = useState(false);
  const pendingAction = useRef<(() => void) | null>(null);
  const finishAction = () => { const action = pendingAction.current; pendingAction.current = null; setPitch(null); setClosing(false); action?.(); };
  const leave = (action: () => void) => { if (!pitch) { action(); return; } if (pendingAction.current) return; if (Platform.OS === 'ios') { pendingAction.current = action; setClosing(true); } else { setPitch(null); action(); } };
  const data = resource.data, example = data?.example || null, rate = data?.dashboard.exchangeRate?.starsPerUsd;
  const giftUrl = giftProfileUrl(WEB_BASE_URL, profile.username || '');
  const openPitch = (type: EarnPitch) => { setFees(false); setCopied(false); setCopyError(''); setPitch(type); };
  const openExample = (username: string) => { leave(() => onProfile(username)); };
  const act = async () => {
    if (pitch === 'world') { leave(onWorld); }
    else if (pitch === 'seen') { leave(onPaidSeen); }
    else { try { await Clipboard.setStringAsync(giftUrl); setCopied(true); } catch { setCopyError('Could not copy the link. Please try again.'); } }
  };
  if (compact && monetization.data?.verified && monetization.data.enabled && !pitch) return null;
  return <>
    <View style={compact ? s.summary : s.intro}><View style={s.line}><Text style={[s.sectionTitle,s.flex]}>Ways to earn</Text>{compact ? <Pressable accessibilityRole="button" onPress={onHow}><Text style={s.note}>How ›</Text></Pressable> : null}</View><Text style={s.note}>{example ? `What ${example.name.split(' ')[0]} makes with each` : 'Build income from what you share'}</Text>
      {resource.loading && !data ? <ActivityIndicator color={colors.blue} style={{ padding:20 }} /> : resource.error && !data ? <Pressable accessibilityRole="button" onPress={() => void resource.reload()}><Text style={s.error}>{resource.error}</Text><Text style={s.link}>Retry</Text></Pressable> : <>
      {!compact ? <><Text style={s.bodyText}>Your work. Your audience. Three ways to earn.</Text><Example example={example} onOpen={openExample} /><EarningsCalculator rate={rate} /></> : null}
      <View style={s.tiles}>{(['world','seen','gift'] as const).map(type => { const amount = !example ? null : type === 'world' ? example.world.income : type === 'seen' ? example.paidSeen.income : example.gifts.income; return <Pressable key={type} accessibilityRole="button" accessibilityLabel={`Explore ${labels[type]}`} onPress={() => openPitch(type)} style={s.tile}><Text style={s.tileTitle}>{labels[type]}</Text><Text style={s.tileMoney}>{amount === null ? '--' : money(amount)}</Text><Text style={s.tileNote}>{!example ? 'See how it works' : type === 'world' ? 'every month' : type === 'seen' ? `${example.paidSeen.owners} owners` : `${example.gifts.count} gifts`}</Text></Pressable>; })}</View>
      </>}
    </View>
    {pitch ? <SettingsBottomSheet visible={!closing} onDismiss={finishAction} title={copy[pitch][0]} pageKey={pitch} busy={false} onClose={() => setPitch(null)} closeLabel="Close earnings information" showScrollIndicator><Text style={s.pitchTitle}>{copy[pitch][0]}</Text><Text style={s.pitchDescription}>{copy[pitch][1]}</Text><Example example={example} type={pitch} onOpen={openExample} />
      {pitch === 'gift' ? <View style={s.card}><Text style={s.eyebrow}>YOUR GIFT LINK</Text><Text selectable style={s.link}>{giftUrl}</Text><Text style={s.note}>Share it so people can support your work.</Text></View> : <EarningsCalculator key={pitch} recurring={pitch === 'world'} rate={rate} />}
      {copyError ? <Text accessibilityRole="alert" style={s.error}>{copyError}</Text> : null}
      <Pressable accessibilityRole="button" onPress={() => { void act(); }} style={s.primary}><Text style={s.primaryText}>{copied ? 'Copied' : copy[pitch][2]}</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={() => setFees(true)} style={s.feeLink}><Text style={s.note}>See what the fees are ›</Text></Pressable>
      {fees ? <CreatorPayoutInfoSheet onClose={() => setFees(false)} openWeb={openWeb} /> : null}
    </SettingsBottomSheet> : null}
  </>;
}
const s = StyleSheet.create({
  summary: { marginTop:18, borderRadius:22, padding:16, borderWidth:1, borderColor:'#2B3947', backgroundColor:'#111619' }, intro: { marginVertical:16 }, line: { flexDirection:'row', alignItems:'center', gap:8 }, flex:{flex:1}, sectionTitle:{color:colors.text,fontSize:15,fontWeight:'800'}, tiles:{flexDirection:'row',gap:8,marginTop:12}, tile:{flex:1,padding:11,borderRadius:16,backgroundColor:'#FFFFFF0A'}, tileTitle:{color:colors.text,fontSize:12,fontWeight:'800'}, tileMoney:{color:colors.blue,fontSize:15,fontWeight:'800',marginTop:8}, tileNote:{color:colors.faint,fontSize:9,lineHeight:14,marginTop:4}, note:{color:colors.faint,fontSize:11,lineHeight:17,marginTop:4}, link:{color:colors.blue,fontSize:12,lineHeight:18,marginTop:8}, bodyText:{color:colors.muted,fontSize:13,lineHeight:20,marginTop:8}, error:{color:colors.danger,fontSize:12,lineHeight:18,marginTop:8},
  pitchTitle:{color:colors.text,fontSize:23,lineHeight:28,fontWeight:'800',letterSpacing:-.5}, pitchDescription:{color:'#BFE3FF',fontSize:13,lineHeight:21,marginTop:12,marginBottom:6}, card:{borderWidth:1,borderColor:colors.line,borderRadius:22,padding:18,backgroundColor:'#14191D',marginTop:12}, eyebrow:{color:colors.faint,fontSize:10,fontWeight:'700',letterSpacing:1}, person:{flexDirection:'row',gap:10,alignItems:'center',marginTop:16}, avatar:{width:36,height:36,borderRadius:18,backgroundColor:'#27333F',alignItems:'center',justifyContent:'center'}, personName:{color:colors.text,fontSize:13,fontWeight:'800'}, exampleMoney:{color:colors.blue,fontSize:25,fontWeight:'800'}, prices:{flexDirection:'row',gap:8,marginTop:10,marginBottom:12}, price:{flex:1,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:5,minHeight:40,borderRadius:13,backgroundColor:'#FFFFFF0A'}, selected:{backgroundColor:'#E9EEF4'}, priceText:{color:colors.text,fontSize:13,fontWeight:'800'}, dark:{color:'#07101A'}, people:{color:colors.text,fontSize:18,fontWeight:'800'}, slider:{height:32,justifyContent:'center',marginTop:3}, track:{height:6,backgroundColor:'#FFFFFF33',borderRadius:3,overflow:'hidden'}, fill:{height:6,backgroundColor:colors.blue}, thumb:{position:'absolute',width:16,height:16,borderRadius:8,backgroundColor:colors.blue}, amount:{color:colors.blue,fontSize:34,fontWeight:'800',marginTop:12}, amountNote:{color:colors.faint,fontSize:12,fontWeight:'400'}, primary:{height:48,borderRadius:14,backgroundColor:colors.blue,alignItems:'center',justifyContent:'center',marginTop:18}, primaryText:{color:'#07101A',fontSize:14,fontWeight:'800'}, feeLink:{alignItems:'center',paddingVertical:16},
});
