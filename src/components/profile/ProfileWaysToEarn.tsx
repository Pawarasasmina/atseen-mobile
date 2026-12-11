import { useNativeNavigation } from '../NativeNavigation';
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
const noGifts = async () => ({ gifts: [] });
const labels = { world: 'World', seen: 'Paid Seen', gift: 'Gifts' };
const copy = {
  world: ['A World — income every month', 'Your closest fans pay monthly for everything you share: stories, chapters, private circles.', 'Open my World'],
  seen: ['Paid Seen — make it once, it keeps selling', 'A path you walked, packed into chapters. People pay once and own it forever — and new chapters reach them free.', 'Create a Paid Seen'],
  gift: ['Gifts — fans saying thank you', 'Fans send gifts on your profile, Seens and stories. Nothing to set up — every gift lands on your balance as money.', 'Copy gift link'],
};
function Coin({ size = 12 }: { size?: number }) { return <Image source={COIN_IMAGE} style={{ width: size, height: size }} />; }
export function EarningsCalculator({ recurring = true, rate }: { recurring?: boolean; rate?: number }) {
  const [price, setPrice] = useState(recurring ? 490 : 190), [people, setPeople] = useState(recurring ? 25 : 40), [railWidth, setRailWidth] = useState(1);
  const amount = earningsProjection(price, people, rate);
  const selectPeople = (x: number) => setPeople(Math.min(500, Math.max(1, Math.round(x / railWidth * 499) + 1)));
  return <View style={s.card}><Text style={s.eyebrow}>YOUR TURN</Text><Text style={s.bodyText}>{recurring ? 'Your monthly price' : 'Your price'}</Text>
    <View style={s.prices}>{(recurring ? [190,490,990] : [90,190,290,490]).map(value => <Pressable accessibilityRole="button" accessibilityLabel={`${value} coins`} accessibilityState={{ selected: price === value }} key={value} onPress={() => setPrice(value)} style={[s.price, price === value && s.selected]}><Coin /><Text style={[s.priceText, price === value && s.dark]}>{value}</Text></Pressable>)}</View>
    <View style={s.line}><Text style={[s.bodyText, s.flex, { marginTop: 0 }]}>{recurring ? 'Fans who join' : 'People who buy it'}</Text><Text style={s.people}>{people}</Text></View>
    <View accessible accessibilityRole="adjustable" accessibilityLabel={recurring ? 'Fans who join' : 'People who buy it'} accessibilityValue={{ min: 1, max: 500, now: people }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={event => setPeople(current => Math.max(1, Math.min(500, current + (event.nativeEvent.actionName === 'increment' ? 1 : -1))))} onLayout={event => setRailWidth(event.nativeEvent.layout.width)} onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true} onResponderGrant={event => selectPeople(event.nativeEvent.locationX)} onResponderMove={event => selectPeople(event.nativeEvent.locationX)} style={s.slider}><View pointerEvents="none" style={s.track}><View style={[s.fill, { width: `${(people - 1) / 499 * 100}%` }]} /></View><View pointerEvents="none" style={[s.thumb, { left: `${Math.min(96, (people - 1) / 499 * 100)}%` }]} /></View>
    <Text style={s.amount}>{amount === null ? '--' : money(amount)} <Text style={s.amountNote}>{recurring ? 'every month' : 'once \u2014 then it keeps selling'}</Text></Text>
    <Text style={s.note}>{amount === null ? 'Exchange rate unavailable. Retry to load projections.' : recurring ? `at ${price} coins a month · ${money(amount * 12)} a year` : `at ${price} coins \u00b7 ${money(price / rate!)} to you from each`}</Text>
  </View>;
}
function Example({ example, type, onOpen, gifts = [] }: { gifts?: { id: string; name: string; imageUrl?: string }[]; example: EarningsExample | null; type?: EarnPitch; onOpen: (username: string) => void }) {
  if (!example) return <View style={s.card}><Text style={s.bodyText}>No public creator example is available yet.</Text></View>;
  const rows = type === 'world' ? [['Their World', example.world.income, `${example.world.members} members · every month`]] : type === 'seen' ? [['Paid Seen', example.paidSeen.income, `${example.paidSeen.owners} people bought it once — it keeps selling`]] : type === 'gift' ? [['Gifts', example.gifts.income, `${example.gifts.count} gifts from fans`]] : [[example.paidSeen.title ? `Paid Seen · ${example.paidSeen.title}` : 'Paid Seen', example.paidSeen.income, `${example.paidSeen.owners} people bought it once — it keeps selling`], ['Their World', example.world.income, `${example.world.members} members · every month`], ['Gifts', example.gifts.income, `${example.gifts.count} gifts from fans`]];
  const maximum = Math.max(1, ...rows.map(row => Number(row[1]) || 0));
  const total = rows.reduce((sum, row) => sum + (Number(row[1]) || 0), 0);
  return <View style={[s.card, s.exampleCard, type && { padding: 16, borderRadius: 20 }]}><Text style={s.eyebrow}>{"\u2022 A REAL EXAMPLE"}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={`View ${example.username}`} onPress={() => onOpen(example.username)} style={s.person}>{example.avatar ? <Image source={{ uri: resolveMediaUrl(example.avatar) }} style={s.avatar} /> : <View style={s.avatar}><Feather name="user" color={colors.blue} size={20} /></View>}<View style={s.flex}><Text style={s.personName}>@{example.username}</Text><Text style={s.note}>{example.followers.toLocaleString()} followers</Text></View><Text style={s.note}>{'Profile \u203a'}</Text></Pressable>
    {type ? <>
      {type === 'gift' && gifts.length ? <View style={s.giftGallery}>{gifts.slice(0, 5).map(gift => <View key={gift.id} style={s.giftTile}><Image accessibilityLabel={gift.name} resizeMode="contain" source={{ uri: resolveMediaUrl(gift.imageUrl) }} style={{ width: 34, height: 34 }} /></View>)}</View> : null}
      <View style={[s.line, { marginTop: 14, alignItems: 'baseline' }]}><Text numberOfLines={1} style={[s.bodyText, s.flex, { marginTop: 0 }]}>{type === 'world' ? `Their World \u00b7 ${example.world.members} members` : type === 'seen' ? `${example.paidSeen.title || 'Paid Seen'} \u00b7 ${example.paidSeen.owners} owners` : `Their gifts \u00b7 ${example.gifts.count} gifts`}</Text><Text style={s.detailAmount}>{money(total)}</Text></View><Text style={[s.note, { textAlign: 'right' }]}>{type === 'world' ? 'every month' : type === 'seen' ? 'so far' : 'from fans'}</Text>
    </> : <>
      <View style={[s.line, { marginTop: 22, alignItems: 'baseline' }]}><Text style={s.exampleTotal}>{money(total)}</Text><Text style={s.note}>earned on @seen</Text></View>
    {rows.map(([title, income, note], index) => <View key={String(title)} style={{ marginTop: 20 }}><View style={s.line}><Text style={[s.breakdownTitle, s.flex]}>{title}</Text><Text style={s.breakdownTitle}>{money(Number(income))}</Text></View><View style={[s.track, { height: 6, marginTop: 8 }]}><View style={{ height: 6, borderRadius: 3, width: `${Math.max(0, Number(income) / maximum * 100)}%`, backgroundColor: type === 'gift' || (!type && index === 2) ? '#E8CB75' : type === 'world' || (!type && index === 1) ? '#BDA7F5' : '#BFE3FF' }} /></View><Text style={s.note}>{note}</Text></View>)}</>}

  </View>;
}
export function ProfileWaysToEarn({ profile, compact = true, onHow, onWorld, onPaidSeen, onProfile, openWeb: _openWeb, requestedPitch, onPitchHandled, onShareProfile, onGrow }: { onShareProfile?: () => void; onGrow?: () => void; requestedPitch?: EarnPitch | null; onPitchHandled?: () => void; profile: UnifiedProfile['profile']; compact?: boolean; onHow: () => void; onWorld: () => void; onPaidSeen: () => void; onProfile: (username: string) => void; openWeb: (path: string) => void }) {
  const { openAppLink: openWeb, nativeDestination } = useNativeNavigation();
  const resource = useSettingsResource(api.getWaysToEarn), monetization = useSettingsResource(api.getMonetizationSettings);
  const [pitch, setPitch] = useState<EarnPitch | null>(null), [fees, setFees] = useState(false), [copied, setCopied] = useState(false), [copyError, setCopyError] = useState('');
  useEffect(() => { if (requestedPitch) { setPitch(requestedPitch); setCopied(false); setCopyError(''); onPitchHandled?.(); } }, [requestedPitch, onPitchHandled]);
  const giftCatalog = useSettingsResource(pitch === 'gift' ? api.getGiftSettings : noGifts);
  const [fanPreview, setFanPreview] = useState(false);
  const gifts = (giftCatalog.data?.gifts || []).filter(gift => gift.enabled && gift.imageUrl);
  const [closing, setClosing] = useState(false);
  const pendingAction = useRef<(() => void) | null>(null);
  const finishAction = () => { const action = pendingAction.current; pendingAction.current = null; setPitch(null); setClosing(false); action?.(); };
  const leave = (action: () => void) => { if (!pitch) { action(); return; } if (pendingAction.current) return; if (Platform.OS === 'ios') { pendingAction.current = action; setClosing(true); } else { setPitch(null); action(); } };
  const data = resource.data, example = data?.example || null, rate = data?.dashboard.exchangeRate?.starsPerUsd;
  const giftUrl = giftProfileUrl(WEB_BASE_URL, profile.username || '');
  const openPitch = (type: EarnPitch) => { setFees(false); setCopied(false); setCopyError(''); setFanPreview(false); setPitch(type); };
  const openExample = (username: string) => { leave(() => onProfile(username)); };
  const act = async () => {
    if (pitch === 'world') { leave(onWorld); }
    else if (pitch === 'seen') { leave(onPaidSeen); }
    else { try { await Clipboard.setStringAsync(giftUrl); setCopied(true); } catch { setCopyError('Could not copy the link. Please try again.'); } }
  };
  if (compact && monetization.data?.verified && monetization.data.enabled && !pitch) return null;
  return <>
    <View style={compact ? s.summary : s.intro}><View style={s.line}><Text style={[s.sectionTitle,s.flex,!compact && s.dashboardTitle]}>Ways to earn</Text>{compact ? <Pressable accessibilityRole="button" onPress={onHow}><Text style={s.note}>How ›</Text></Pressable> : null}</View><View style={[s.line, { marginTop: compact ? 2 : 0 }]}>{compact && example?.avatar ? <Image source={{ uri: resolveMediaUrl(example.avatar) }} style={{ width: 16, height: 16, borderRadius: 8, marginTop: 4 }} /> : null}<Text style={compact ? s.note : s.lead}>{compact ? (example ? `What ${example.name.split(' ')[0]} makes with each` : 'Build income from what you share') : 'How creators earn on @seen - and what it could look like for you.'}</Text></View>
      {resource.loading && !data ? <ActivityIndicator color={colors.blue} style={{ padding:20 }} /> : resource.error && !data ? <Pressable accessibilityRole="button" onPress={() => void resource.reload()}><Text style={s.error}>{resource.error}</Text><Text style={s.link}>Retry</Text></Pressable> : <>
      {!compact ? <><Example example={example} onOpen={openExample} /><EarningsCalculator rate={rate} /></> : null}
      {compact ? <View style={s.tiles}>{(['world','seen','gift'] as const).map(type => { const amount = !example ? null : type === 'world' ? example.world.income : type === 'seen' ? example.paidSeen.income : example.gifts.income; return <Pressable key={type} accessibilityRole="button" accessibilityLabel={`Explore ${labels[type]}`} onPress={() => openPitch(type)} style={s.tile}><Text style={s.tileTitle}>{labels[type]}</Text><Text style={s.tileMoney}>{amount === null ? '--' : money(amount)}</Text><Text style={s.tileNote}>{!example ? 'See how it works' : type === 'world' ? 'every month' : type === 'seen' ? `${example.paidSeen.owners} owners` : `${example.gifts.count} gifts`}</Text></Pressable>; })}</View> : <View style={s.startList}><Text style={s.eyebrow}>START HERE</Text>{[
        { title: 'Open your World', note: 'a monthly income from your closest fans', icon: 'globe' as const, action: () => openPitch('world') },
        { title: 'Sell one paid Seen', note: 'what you know, packed into chapters', icon: 'trending-up' as const, action: () => openPitch('seen') },
        { title: 'Get your gift link', note: 'one link in your bio - fans gift in seconds', icon: 'gift' as const, action: () => openPitch('gift') },
        { title: 'Put your link in your bio', note: 'they follow you from day one', icon: 'link' as const, action: onGrow || onShareProfile || (() => openWeb('/grow')) },
        ...(onGrow ? [{ title: 'Bring a creator', note: '$1 for every $10 they earn, for their first year', icon: 'user-plus' as const, action: onGrow }] : []),
      ].map(item => <Pressable key={item.title} accessibilityRole="button" accessibilityLabel={item.title} onPress={item.action} style={s.startRow}><View style={s.startIcon}><Feather name={item.icon} size={16} color="#BFE3FF" /></View><View style={s.flex}><Text style={s.personName}>{item.title}</Text><Text style={s.note}>{item.note}</Text></View><Feather name="chevron-right" size={14} color={colors.faint} /></Pressable>)}{copied ? <Text accessibilityRole="status" style={s.link}>Link copied</Text> : null}{copyError ? <Text accessibilityRole="alert" style={s.error}>{copyError}</Text> : null}</View>}

      </>}
    </View>
    {pitch ? <SettingsBottomSheet visible={!closing} onDismiss={finishAction} title={copy[pitch][0]} pageKey={pitch} busy={false} onClose={() => setPitch(null)} closeLabel="Close earnings information" showScrollIndicator><Text style={s.pitchTitle}>{copy[pitch][0]}</Text><Text style={s.pitchDescription}>{copy[pitch][1]}</Text><Example example={example} type={pitch} gifts={gifts} onOpen={openExample} />
      {pitch === 'gift' ? <View style={s.card}><Text style={s.eyebrow}>YOUR GIFT LINK</Text><Text selectable style={s.giftUrl}>{giftUrl.replace(/^https?:\/\//, '')}</Text><Text style={s.note}>Put it in your bio - fans tap it and send a gift in seconds, even if they have never used @seen.</Text></View> : <EarningsCalculator key={pitch} recurring={pitch === 'world'} rate={rate} />}
      {copyError ? <Text accessibilityRole="alert" style={s.error}>{copyError}</Text> : null}
      <Pressable accessibilityRole="button" onPress={() => { void act(); }} style={s.primary}><Text style={s.primaryText}>{copied ? 'Copied' : copy[pitch][2]}</Text></Pressable>
      {pitch === 'gift' ? <><Pressable accessibilityRole="button" onPress={() => setFanPreview(true)} style={s.feeLink}><Text style={s.link}>{'See what fans see \u203a'}</Text></Pressable>{giftCatalog.error ? <Pressable accessibilityRole="button" onPress={() => void giftCatalog.reload()}><Text style={s.error}>Gift artwork could not load. Tap to retry.</Text></Pressable> : null}</> : null}
      {fanPreview ? <SettingsBottomSheet title="Gift link preview" pageKey="gift-preview" busy={false} onClose={() => setFanPreview(false)} closeLabel="Close gift preview"><Text style={s.pitchTitle}>Send @{profile.username} a gift</Text><Text style={s.bodyText}>Fan preview</Text><View style={s.giftGallery}>{gifts.map(gift => <View key={gift.id} style={s.giftTile}><Image accessibilityLabel={gift.name} resizeMode="contain" source={{ uri: resolveMediaUrl(gift.imageUrl) }} style={{ width: 34, height: 34 }} /><Text style={s.note}>{gift.name}</Text></View>)}</View><Text selectable style={s.link}>{giftUrl}</Text></SettingsBottomSheet> : null}
      <Pressable accessibilityRole="button" onPress={() => setFees(true)} style={s.feeLink}><Text style={s.note}>See what the fees are ›</Text></Pressable>
      {fees ? <CreatorPayoutInfoSheet onClose={() => setFees(false)} openWeb={openWeb} /> : null}
    </SettingsBottomSheet> : null}
  {nativeDestination}</>;
}
const s = StyleSheet.create({
  giftGallery: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 18 }, giftTile: { minWidth: 44, minHeight: 44, borderRadius: 12, padding: 5, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF09' }, detailAmount: { color: '#BFE3FF', fontSize: 24, letterSpacing: -.6, fontWeight: '800' }, giftUrl: { color: colors.text, fontSize: 18, lineHeight: 24, fontWeight: '800', marginTop: 14 },
  dashboardTitle: { fontSize: 22, lineHeight: 27, letterSpacing: -.5 }, lead: { color: colors.muted, fontSize: 13, lineHeight: 21, marginTop: 6, marginBottom: 6 },
  exampleCard: { backgroundColor: '#11171B', borderColor: 'rgba(156,203,255,.14)', paddingVertical: 24 }, exampleTotal: { color: colors.text, fontSize: 34, fontWeight: '800', letterSpacing: -1 }, breakdownTitle: { color: colors.text, fontSize: 13, fontWeight: '700', lineHeight: 19 },
  startList: { marginTop: 24 }, startRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, minHeight: 68 }, startIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#9CCBFF18', alignItems: 'center', justifyContent: 'center' },
  summary: { marginTop:18, borderRadius:22, padding:16, borderWidth:1, borderColor:'#2B3947', backgroundColor:'#111619' }, intro: { marginBottom:16 }, line: { flexDirection:'row', alignItems:'center', gap:8 }, flex:{flex:1}, sectionTitle:{color:colors.text,fontSize:15,fontWeight:'800'}, tiles:{flexDirection:'row',gap:8,marginTop:12}, tile:{flex:1,padding:11,borderRadius:16,backgroundColor:'#FFFFFF0A'}, tileTitle:{color:colors.text,fontSize:12,fontWeight:'800'}, tileMoney:{color:colors.blue,fontSize:15,fontWeight:'800',marginTop:8}, tileNote:{color:colors.faint,fontSize:9,lineHeight:14,marginTop:4}, note:{color:colors.faint,fontSize:12,lineHeight:18,marginTop:4}, link:{color:colors.blue,fontSize:13,lineHeight:20,fontWeight:'600',marginTop:8}, bodyText:{color:colors.muted,fontSize:13,lineHeight:20,marginTop:8}, error:{color:colors.danger,fontSize:12,lineHeight:18,marginTop:8},
  pitchTitle:{color:colors.text,fontSize:22,lineHeight:27,fontWeight:'800',letterSpacing:-.5}, pitchDescription:{color:colors.muted,fontSize:13.5,lineHeight:21,marginTop:8,marginBottom:6}, card:{borderWidth:1,borderColor:colors.line,borderRadius:22,padding:18,backgroundColor:'#151719',marginTop:12}, eyebrow:{color:colors.faint,fontSize:11,fontWeight:'700',letterSpacing:1.2}, person:{flexDirection:'row',gap:10,alignItems:'center',marginTop:16}, avatar:{width:36,height:36,borderRadius:18,backgroundColor:'#27333F',alignItems:'center',justifyContent:'center'}, personName:{color:colors.text,fontSize:13,fontWeight:'800'}, exampleMoney:{color:colors.blue,fontSize:25,fontWeight:'800'}, prices:{flexDirection:'row',gap:8,marginTop:10,marginBottom:12}, price:{flex:1,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:5,minHeight:40,borderRadius:13,backgroundColor:'#FFFFFF0A'}, selected:{backgroundColor:'#EDEFF3'}, priceText:{color:colors.muted,fontSize:13.5,fontWeight:'800'}, dark:{color:'#07101A'}, people:{color:colors.text,fontSize:18,fontWeight:'800'}, slider:{height:32,justifyContent:'center',marginTop:3}, track:{height:6,backgroundColor:'#FFFFFF33',borderRadius:3,overflow:'hidden'}, fill:{height:6,backgroundColor:colors.blue}, thumb:{position:'absolute',width:16,height:16,borderRadius:8,backgroundColor:colors.blue}, amount:{color:'#BFE3FF',letterSpacing:-1,fontSize:34,fontWeight:'800',marginTop:12}, amountNote:{color:colors.faint,fontSize:13,fontWeight:'400'}, primary:{minHeight:52,paddingVertical:15,borderRadius:14,backgroundColor:colors.blue,alignItems:'center',justifyContent:'center',marginTop:18}, primaryText:{color:'#0A0C0F',fontSize:15,fontWeight:'800'}, feeLink:{alignItems:'center',paddingVertical:16},
});
