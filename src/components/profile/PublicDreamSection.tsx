import { useRef, useState } from 'react';
import { Alert, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, WEB_BASE_URL } from '../../services/api';
import type { ChatGift, DreamData, Session, Seen, User } from '../../types';
import { dreamProgress } from '../../utils/ownProfile';
import { dreamShareUrl, dreamSupporters } from '../../utils/dreamPresentation';
import { Avatar } from '../Avatar';
import { CoinAmount } from '../CoinAmount';
import { UniversalGiftPicker } from '../UniversalGiftPicker';
import { UniversalReportSheet } from '../UniversalReportSheet';
import { ShareSheet } from '../ShareSheet';
import { WallNoteStoryEditor } from '../WallNoteStoryEditor';
import { DreamCover } from './OwnerDreamSection';
import { SectionHeading } from './ProfilePrimitives';

export function PublicDreamSection({ data, person, session, isOwner = false, onChanged, onRefresh }: { data: DreamData; person: User; session: Session; isOwner?: boolean; onChanged: (data: DreamData) => void; onRefresh: () => Promise<void> }) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [quiet, setQuiet] = useState(false);
  const [menu, setMenu] = useState(false), [share, setShare] = useState(false), [story, setStory] = useState(false), [report, setReport] = useState(false);
  const lock = useRef(false), command = useRef({ fingerprint: '', key: '' });
  const dream = data.dream, gifts = data.gifts || [];
  if (!dream) return null;
  const progress = dreamProgress(dream) || 0, supporters = dreamSupporters(dream);
  const active = dream.status === 'ACTIVE' && dream.acceptingGifts !== false && !isOwner;
  const first = (person.displayName || person.name || person.username || 'Creator').split(/\s+/)[0];
  const route = '/profile/' + encodeURIComponent(person.username || '') + '?dream=' + encodeURIComponent(dream.id || '');
  const send = async (gift: ChatGift, _message: string, visibility: 'EVERYONE' | 'RECIPIENT_ONLY') => {
    if (lock.current || !active || !dream.id) throw new Error('Dream support unavailable');
    lock.current = true; setBusy(true);
    const privateSupport = visibility === 'RECIPIENT_ONLY', fingerprint = gift.id + ':' + privateSupport;
    if (command.current.fingerprint !== fingerprint) command.current = { fingerprint, key: 'dream-' + Date.now() + '-' + Math.random().toString(36).slice(2) };
    try { const result = await api.giftDream(dream.id, gift.id, privateSupport, command.current.key); onChanged({ ...data, dream: { ...dream, ...result.dream } }); command.current = { fingerprint: '', key: '' }; void onRefresh().catch(() => {}); }
    catch (error) { Alert.alert('Could not send gift', error instanceof Error ? error.message : 'Please retry.'); throw error; }
    finally { lock.current = false; setBusy(false); }
  };
  const header = <View style={{ gap: 14, marginBottom: 24 }}>
    <View style={s.sheetHead}><Pressable accessibilityLabel="Back to profile" onPress={() => setOpen(false)} style={{ padding: 12 }}><Feather name="chevron-left" size={20} color="white" /></Pressable><Text style={[s.sheetTitle, { flex: 1, fontSize: 17 }]}>{first}'s dream</Text></View>
    <View style={{ height: 140, borderRadius: 16, overflow: 'hidden' }}><DreamCover dream={dream} /><View style={{ position: 'absolute', bottom: 12, left: 14, right: 14 }}><Text style={[s.sheetTitle, { fontSize: 19 }]}>{dream.emoji} {dream.title}</Text><Text style={s.small}>{first}'s dream</Text></View></View>
    {dream.reason ? <View style={{ flexDirection: 'row', gap: 10, padding: 14, borderRadius: 15, borderWidth: 1, borderColor: '#2B3947', backgroundColor: '#11161B' }}><Avatar size={25} user={person} /><Text style={{ flex: 1, color: '#DFEDFF', fontSize: 13, lineHeight: 20, fontStyle: 'italic' }}>{dream.reason}</Text></View> : null}
    <View><View style={[s.track, { height: 6 }]}><View style={[s.fill, { height: 6, width: (progress + '%') as '100%' }]} /></View><View style={s.sheetHead}><View style={s.people}><CoinAmount size={10} value={dream.receivedStars || 0} /><Text style={s.small}>/ {dream.goalStars || 0}</Text></View><Text style={s.percent}>{progress}% \u2014 it's really happening</Text></View></View>
    <View style={s.people}>{supporters.map((user, index) => <Avatar key={index} size={20} user={user} />)}<Text style={s.small}>{dream.supporterCount || 0} in this story {dream.quietSupporterCount ? '\u00b7 ' + dream.quietSupporterCount + ' quietly' : ''}</Text></View>
    <View style={{ flexDirection: 'row', gap: 8 }}>{[false, true].map(value => <Pressable key={String(value)} accessibilityRole="radio" accessibilityState={{ checked: quiet === value }} onPress={() => setQuiet(value)} style={{ flex: 1, padding: 12, borderRadius: 14, backgroundColor: quiet === value ? '#1C2A38' : '#131619', borderWidth: 1, borderColor: quiet === value ? '#80A9D2' : '#292C30', alignItems: 'center' }}><Text style={quiet === value ? s.percent : s.small}>{value ? 'Quietly' : 'With my name'}</Text><Text style={s.small}>{value ? 'only ' + first + ' will know' : "in the dream's story"}</Text></Pressable>)}</View>
    <Text style={[s.small, { lineHeight: 18 }]}>When it comes true, {first} shares the moment \u2014 everyone who helped is in it. Your name stays in this dream.</Text>
  </View>;
  return <><SectionHeading title="Dream" /><View style={s.card}>
    <View style={s.cover}><DreamCover dream={dream} /></View><View style={s.copy}><View style={s.heading}><Text numberOfLines={1} style={s.title}>{dream.title}</Text>{progress !== null ? <Text style={s.percent}>{progress}%</Text> : null}</View>{progress !== null ? <View style={s.track}><View style={[s.fill, { width: `${progress}%` }]} /></View> : null}<View style={s.people}>{supporters.map((person, index) => <View key={person.id || person._id || index} style={{ marginLeft: index ? -5 : 0 }}><Avatar size={15} user={person} /></View>)}<Text style={s.small}>{dream.supporterCount || 0} in this story</Text></View></View>
    {active ? <Pressable accessibilityRole="button" accessibilityLabel={`Help ${dream.title}`} onPress={() => setOpen(true)}><Text style={s.help}>Help ›</Text></Pressable> : <Text style={s.small}>{dream.status === 'COMPLETED' ? 'Came true' : ''}</Text>}
    <Pressable accessibilityLabel="Dream options" hitSlop={8} onPress={() => setMenu(true)}><Feather name="more-horizontal" size={16} color="#788693" /></Pressable>
  </View>
  <UniversalGiftPicker visible={open} busy={busy} gifts={gifts} person={person} onClose={() => setOpen(false)} onSend={send} catalogueHeader={header} initialVisibility={quiet ? 'RECIPIENT_ONLY' : 'EVERYONE'} dreamMode />
  <Modal visible={menu} transparent animationType="slide" onRequestClose={() => setMenu(false)}><Pressable style={s.overlay} onPress={() => setMenu(false)}><View style={[s.sheet, { paddingBottom: Math.max(insets.bottom, 20), backgroundColor: '#1C232E' }]}><View style={{ alignSelf: 'center', width: 36, height: 4, backgroundColor: '#59606B', borderRadius: 3, marginBottom: 14 }} />{[{ label: 'Share', icon: 'share' as const, action: () => setShare(true) }, { label: 'To your story', icon: 'sun' as const, action: () => setStory(true) }, ...(!isOwner ? [{ label: 'Report', icon: 'flag' as const, action: () => setReport(true) }] : [])].map(item => <Pressable accessibilityRole="menuitem" key={item.label} onPress={() => { setMenu(false); item.action(); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 20, paddingVertical: 17 }}><Feather name={item.icon} size={18} color={item.label === 'Report' ? '#F45C72' : '#DDEAFF'} /><Text style={{ color: item.label === 'Report' ? '#F45C72' : 'white', fontWeight: '700', fontSize: 14 }}>{item.label}</Text></Pressable>)}</View></Pressable></Modal>
  <ShareSheet visible={share} onClose={() => setShare(false)} accessToken={session.accessToken} contentType="dream" shareUrl={dreamShareUrl(WEB_BASE_URL, person.username || '')} item={{ id: dream.id, title: dream.title, creator: person, coverImage: dream.photo?.url } as Seen} onStory={() => { setShare(false); setStory(true); }} />
  <UniversalReportSheet visible={report} title="Report Dream" onClose={() => setReport(false)} onSubmit={reason => api.reportDream(dream.id || '', reason)} />
  <Modal visible={story} animationType="slide" onRequestClose={() => setStory(false)}><WallNoteStoryEditor session={session} post={{ id: dream.id || '', text: [dream.emoji, dream.title, dream.reason].filter(Boolean).join('\n'), author: person }} sharedDream={{ route }} onBack={() => setStory(false)} onDone={() => setStory(false)} /></Modal>
  </>;

}
const s = StyleSheet.create({card:{flexDirection:'row',alignItems:'center',gap:10,padding:12,borderRadius:17,backgroundColor:'#121619'},cover:{width:44,height:48,borderRadius:12,overflow:'hidden'},copy:{flex:1},heading:{flexDirection:'row',gap:8,alignItems:'center',justifyContent:'space-between'},title:{color:'#fff',fontSize:12,fontWeight:'700',flexShrink:1},percent:{color:'#9CCBFF',fontSize:11,fontWeight:'700'},track:{height:4,borderRadius:3,backgroundColor:'#2A2D30',marginVertical:6,overflow:'hidden'},fill:{height:4,backgroundColor:'#9CCBFF',borderRadius:3},people:{flexDirection:'row',gap:4,alignItems:'center'},small:{color:'#7D8894',fontSize:10,lineHeight:15},help:{color:'#9CCBFF',fontSize:12,fontWeight:'700'},overlay:{flex:1,justifyContent:'flex-end',backgroundColor:'rgba(0,0,0,.65)'},sheet:{backgroundColor:'#10151B',borderTopLeftRadius:24,borderTopRightRadius:24,padding:20},sheetHead:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10},sheetTitle:{color:'#fff',fontWeight:'800',fontSize:20,flexShrink:1},reason:{color:'#A5ABB4',fontSize:12,lineHeight:18,marginVertical:12},gifts:{flexDirection:'row',flexWrap:'wrap',gap:8},gift:{width:'30%',borderWidth:1,borderColor:'#283443',borderRadius:14,padding:10,alignItems:'center',gap:5},chosen:{borderColor:'#9CCBFF',backgroundColor:'#203043'},price:{flexDirection:'row',gap:4,alignItems:'center'},primary:{backgroundColor:'#9CCBFF',padding:15,borderRadius:14,alignItems:'center',marginTop:16},primaryText:{color:'#07101A',fontSize:14,fontWeight:'800'},error:{color:'#F17878',fontSize:12,marginTop:10}});
