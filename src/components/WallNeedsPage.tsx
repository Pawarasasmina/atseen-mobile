import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Avatar } from './Avatar';
import { colors } from '../theme';
import { wallNeeds, wallTopicOptions } from '../utils/wall';
import type { WallNeedActivity } from '../utils/wall';

const descriptions: Record<string, string> = {
  company: 'Find company for a public meet-up', need_help: 'Something went wrong — people nearby can step in',
  looking_for: 'A person, a service or a thing', offering: 'Your help, skill or service', buy_sell: 'Sell something or find it second-hand',
  question: 'Ask the people around you', recommendation: 'A place or person worth it', event: 'Invite people somewhere',
};
const order = ['right_now', 'need_help', 'looking_for', 'offering', 'buy_sell', 'question', 'recommendation', 'event'];
const purposes = order.map(key => wallNeeds.find(item => item.key === key)!);
const picker = purposes.filter(item => item.key !== 'right_now');
const topics = ['meet_people', 'work', 'services', 'housing', 'places', 'food', 'travel', 'kids_family', 'community'].map(key => {
  const option = wallTopicOptions.find(item => item.key === key)!;
  return { ...option, label: key === 'meet_people' ? 'Company' : option.label };
});

function ExploreCard({ item, compact = false, width, selected, activity, loading, error, onToggle }: {
  item: { key: string; label: string; icon?: keyof typeof Ionicons.glyphMap }; compact?: boolean; width: number;
  selected: boolean; activity: WallNeedActivity | null; loading: boolean; error: string; onToggle: (key: string) => void;
}) {
  const previews = error ? [] : activity?.previews[item.key] || [];
  const count = (compact ? activity?.topicCounts : activity?.counts)?.[item.key] || 0;
  const people = [...new Map(previews.flatMap(post => {
    const author = post.author;
    const id = author?.id || author?._id;
    return author && id ? [[id, author] as const] : [];
  })).values()].slice(0, 3);
  const preview = loading ? 'Loading needs…' : error ? 'Activity unavailable' : previews[0]?.text ? `“${previews[0].text}”` : 'Quiet for now — be the first';
  return <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={() => onToggle(item.key)} style={[s.card, s.exploreCard, compact && s.topic, { width: width || '47%' }, selected && s.active]}>
    <View style={s.cardTitle}>{item.icon ? <Ionicons name={item.icon} size={15} color={colors.blue} /> : null}<Text numberOfLines={1} style={[s.label, s.exploreLabel]}>{item.key === 'recommendation' ? 'Recommendation' : item.label}</Text>{item.key === 'right_now' && !error && !loading && count > 0 ? <View style={s.dot} /> : null}</View>
    {selected ? <View style={s.check}><Ionicons name="checkmark" color="#0A0C0F" size={11} /></View> : null}
    <Text numberOfLines={compact ? 1 : 2} style={[s.description, s.preview, !previews[0]?.text && s.quiet]}>{preview}</Text>
    <View style={[s.activity, s.exploreActivity]}>{!loading && !error && people.length ? <View style={s.people}>{people.map(person => <View key={person.id || person._id} style={s.avatar}><Avatar size={19} user={person} /></View>)}</View> : null}<Text style={s.count}>{loading ? 'Loading…' : error ? 'Unavailable' : count > 0 ? `${count} active` : ''}</Text></View>
  </Pressable>;
}
export function WallNeedsPage({ mode, onClose, onSelect, onToggle, selected, activity, loading, error, onRetry, location }: {
  mode: 'picker' | 'explore' | null; onClose: () => void; onSelect: (type: string) => void; onToggle: (key: string) => void;
  selected: string[]; activity: WallNeedActivity | null; loading: boolean; error: string; onRetry: () => void; location: string;
}) {
  const explore = mode === 'explore';
  const [gridWidth, setGridWidth] = useState(0);
  const cardWidth = gridWidth ? (gridWidth - 10) / 2 : 0;
  const clear = () => selected.forEach(onToggle);
  const exploreCard = (item: { key: string; label: string; icon?: keyof typeof Ionicons.glyphMap }, compact = false) => <ExploreCard key={item.key} item={item} compact={compact} width={cardWidth} selected={selected.includes(item.key)} activity={activity} loading={loading} error={error} onToggle={onToggle} />;
  const status = (key: string, topic = false) => loading ? 'Loading…' : error ? 'Activity unavailable' :
    ((topic ? activity?.topicCounts : activity?.counts)?.[key] || 0) > 0 ? `${(topic ? activity?.topicCounts : activity?.counts)?.[key]} active${explore ? '' : location ? ' nearby' : ' on Wall'}` : location ? 'Quiet nearby' : 'Quiet for now';
  return <Modal visible={mode !== null} animationType="slide" onRequestClose={onClose}>
    <SafeAreaProvider><SafeAreaView style={s.safe}>
      {explore ? <><View style={s.header}><Pressable accessibilityRole="button" accessibilityLabel="Back to Wall" onPress={onClose} style={s.close}><Ionicons name="chevron-back" color={colors.text} size={24} /></Pressable><Text style={s.title}>Explore needs</Text>{selected.length ? <Pressable accessibilityRole="button" accessibilityLabel="Clear need and topic selection" onPress={clear} style={s.clear}><Text style={s.clearText}>Clear</Text></Pressable> : null}</View><Text style={s.subtitle}>Pick what you want to see</Text></> : <View style={s.pickerHeader}><Pressable accessibilityRole="button" accessibilityLabel="Close need picker" onPress={onClose} style={s.close}><Ionicons name="close" size={20} color={colors.text} /></Pressable></View>}
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[s.content, explore && s.exploreContent]}>
        {!explore ? <><Text style={s.question}>What do you need{'\n'}today?</Text><Text style={s.intro}>Choose what fits. People nearby will see it and reply.</Text></> : <Text style={s.section}>WHAT PEOPLE POST</Text>}
        {error ? <Pressable accessibilityRole="button" onPress={onRetry}><Text style={s.retry}>Could not load activity. Tap to retry.</Text></Pressable> : null}
        {explore ? <View onLayout={event => setGridWidth(event.nativeEvent.layout.width)} style={s.grid}>{purposes.map(item => exploreCard(item))}</View> : <View style={s.grid}>{picker.map(item => {
          return <Pressable accessibilityRole="button" key={item.key} onPress={() => onSelect(item.value)} style={[s.card, s.pickerCard]}>
            <View><Ionicons name={item.icon} size={21} color={colors.blue} /><Text style={[s.label, s.pickerLabel]}>{item.key === 'recommendation' ? 'Recommendation' : item.label}</Text></View>
            <Text numberOfLines={3} style={s.description}>{descriptions[item.key]}</Text>
            <View style={s.activity}><Text style={s.count}>{status(item.key)}</Text></View>
          </Pressable>;
        })}</View>}
        {explore ? <><Text style={[s.section, s.topicHeading]}>TOPICS</Text><View style={s.grid}>{topics.map(item => exploreCard(item, true))}</View></> : null}
      </ScrollView>
      {explore ? <View style={s.footer}><Pressable accessibilityRole="button" onPress={onClose} style={s.done}><Text style={s.doneText}>Done</Text></Pressable></View> : null}
    </SafeAreaView></SafeAreaProvider>
  </Modal>;
}
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#0B0D0F' }, header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 18 },
  pickerHeader: { paddingHorizontal: 20, paddingTop: 16 },
  close: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#1B1D1F', alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.text, fontWeight: '800', fontSize: 20, letterSpacing: -.5, flexShrink: 1 }, subtitle: { color: colors.faint, fontSize: 13, marginLeft: 72, marginTop: 6, marginBottom: 8 },
  clear: { marginLeft: 'auto', minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }, clearText: { color: colors.blue, fontSize: 14, fontWeight: '600' },
  exploreContent: { paddingTop: 0, paddingBottom: 40 }, topicHeading: { marginTop: 24 },
  content: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 24 }, question: { color: colors.text, fontWeight: '800', fontSize: 28, lineHeight: 31, letterSpacing: -.8, marginTop: 0 },
  intro: { color: colors.muted, fontSize: 13, lineHeight: 20, marginTop: 10, marginBottom: 22 },
  section: { color: colors.faint, fontSize: 11, fontWeight: '800', letterSpacing: 1.2, marginTop: 16, marginBottom: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, card: { width: '47%', flexGrow: 1, borderRadius: 20, padding: 13, backgroundColor: '#151719', borderWidth: 1, borderColor: 'rgba(255,255,255,.06)', minHeight: 122 },
  pickerCard: { minHeight: 148, padding: 14 }, active: { borderColor: colors.blue, backgroundColor: '#1A2530' }, cardTitle: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  label: { color: colors.text, fontSize: 13, fontWeight: '800', flexShrink: 1 }, pickerLabel: { fontSize: 15, marginTop: 14 },
  description: { color: 'rgba(255,255,255,.55)', fontSize: 12, lineHeight: 17, marginTop: 8, flex: 1 }, activity: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 16 },
  count: { color: colors.faint, fontSize: 10.5 }, people: { flexDirection: 'row', paddingLeft: 4 }, avatar: { marginLeft: -4, borderRadius: 12, borderWidth: 1, borderColor: '#151719' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#FF9F8A' }, topic: { minHeight: 96 }, retry: { color: colors.blue, paddingVertical: 12, fontSize: 12 },
  exploreCard: { flexGrow: 0, paddingHorizontal: 13, paddingTop: 13, paddingBottom: 12 }, exploreLabel: { fontSize: 13, letterSpacing: -.2 },
  preview: { flex: 0, color: 'rgba(255,255,255,.6)' }, quiet: { color: 'rgba(255,255,255,.32)' }, exploreActivity: { marginTop: 'auto', paddingTop: 12, minHeight: 31 },
  check: { position: 'absolute', right: 7, top: 6, width: 15, height: 15, borderRadius: 8, backgroundColor: colors.blue, alignItems: 'center', justifyContent: 'center' },
  footer: { paddingHorizontal: 20, paddingBottom: 16, paddingTop: 20, backgroundColor: '#0B0D0F' }, done: { height: 50, borderRadius: 16, backgroundColor: colors.blue, alignItems: 'center', justifyContent: 'center' }, doneText: { color: '#000', fontSize: 15, fontWeight: '700' },
});
