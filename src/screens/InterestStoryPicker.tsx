import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing, PanResponder, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import { OnboardingVideo } from '../components/OnboardingVideo';
import definitions from '../../assets/onboarding/topics.json';
import copy from '../../assets/onboarding/copy.json';
import { clamp, cubicInOut, gestureAxis } from '../utils/welcomeCarousel';

const STORY_GAP = 12;

const sources: Record<string, number> = {
  beach: require('../../assets/onboarding/beach.mp4'), city: require('../../assets/onboarding/city.mp4'),
  coffee: require('../../assets/onboarding/coffee.mp4'), fashion: require('../../assets/onboarding/fashion.mp4'),
  food: require('../../assets/onboarding/food.mp4'), gym: require('../../assets/onboarding/gym.mp4'), surf: require('../../assets/onboarding/surf.mp4'),
};
type Props = { selected: string[]; onToggle: (id: string) => void; onBack: () => void; onContinue: () => void; busy?: boolean; error?: string; accountId?: string; allowed?: string[] };

export function InterestStoryPicker({ selected, onToggle, onBack, onContinue, busy = false, error, accountId = 'preauth', allowed }: Props) {
  const { width } = useWindowDimensions();
  const [cardHeight, setCardHeight] = useState(380);
  const [language, setLanguage] = useState<keyof typeof copy>('en');
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [active, setActive] = useState(0);
  const [storyIndices, setStoryIndices] = useState<Record<string, number>>({});
  const [clips, setClips] = useState<Record<string, string[]>>({});
  const [ready, setReady] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const [explored, setExplored] = useState(false);
  const x = useRef(new Animated.Value(0)).current;
  const offset = useRef(0);
  const ys = useRef(Object.fromEntries(definitions.map(topic => [topic.id, new Animated.Value(0)]))).current;
  const pulse = useRef(new Animated.Value(1)).current;
  const cue = useRef(new Animated.Value(0)).current;
  const advance = useRef<ReturnType<typeof setTimeout> | null>(null);
  const writes = useRef(Promise.resolve());
  const storageKey = `onlyme_interest_clips_${accountId}`;
  const t = (key: string) => (copy[language] as Record<string, string>)[key] || (copy.en as Record<string, string>)[key] || key;
  const topics = definitions.filter(topic => (!allowed?.length || allowed.includes(topic.id)) &&
    (!query.trim() || [t(topic.labelKey), ...topic.stories.flatMap(story => [t(story.titleKey), story.creator, story.handle])].some(value => value.toLowerCase().includes(query.trim().toLowerCase()))));
  const live = useRef({ topics, active, cardHeight, width, storyIndices, reduced, busy, rtl: language === 'ar' });
  live.current = { topics, active, cardHeight, width, storyIndices, reduced, busy, rtl: language === 'ar' };
  const drag = useRef({ axis: null as 'x' | 'y' | null, start: 0 });
  const cancelAdvance = () => { if (advance.current) clearTimeout(advance.current); };
  const go = (index: number) => {
    cancelAdvance();
    const current = live.current, next = clamp(index, 0, Math.max(0, current.topics.length - 1));
    setActive(next);
    Animated.timing(x, { toValue: next * current.width, duration: current.reduced ? 0 : 620, easing: cubicInOut, useNativeDriver: true }).start();
  };
  const goStory = (index: number) => {
    const current = live.current, topic = current.topics[current.active];
    if (!topic) return;
    const next = clamp(index, 0, topic.stories.length - 1);
    setStoryIndices(old => ({ ...old, [topic.id]: next }));
    Animated.timing(ys[topic.id], { toValue: -next * (current.cardHeight + STORY_GAP), duration: current.reduced ? 0 : 520, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  };
  useEffect(() => {
    let mounted = true;
    void SecureStore.getItemAsync('onlyme_mobile_welcome_language').then(value => { if (mounted && value && value in copy) setLanguage(value as keyof typeof copy); }).catch(() => undefined);
    if (accountId === 'preauth') {
      setClips({});
      setReady(true);
      void SecureStore.deleteItemAsync(storageKey).catch(() => undefined);
    } else void SecureStore.getItemAsync(storageKey).then(value => {
      const saved: unknown = JSON.parse(value || '{}');
      if (mounted && saved && typeof saved === 'object' && !Array.isArray(saved)) {
        setClips(Object.fromEntries(Object.entries(saved).filter(([_, ids]) => Array.isArray(ids) && ids.every(id => typeof id === 'string'))));
      }
    }).catch(() => undefined).finally(() => { if (mounted) setReady(true); });
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (mounted) setReduced(value); });
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    const app = AppState.addEventListener('change', state => setForeground(state === 'active'));
    const listener = x.addListener(({ value }) => { offset.current = value; });
    return () => { mounted = false; motion.remove(); app.remove(); x.removeListener(listener); x.stopAnimation(); Object.values(ys).forEach(value => value.stopAnimation()); cancelAdvance(); };
  }, [storageKey, accountId, x, ys]);
  useEffect(() => {
    if (!ready || accountId === 'preauth') return;
    writes.current = writes.current.then(() => SecureStore.setItemAsync(storageKey, JSON.stringify(clips))).catch(() => undefined);
  }, [clips, ready, storageKey, accountId]);
  useEffect(() => { cancelAdvance(); setActive(0); x.stopAnimation(); x.setValue(0); }, [query, searching, x]);
  useEffect(() => {
    x.stopAnimation(); x.setValue(live.current.active * width);
    for (const topic of definitions) { ys[topic.id].stopAnimation(); ys[topic.id].setValue(-(live.current.storyIndices[topic.id] || 0) * (cardHeight + STORY_GAP)); }
  }, [width, cardHeight, x, ys]);
  useEffect(() => {
    if (reduced || explored || !foreground) return;
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(cue, { toValue: 8, duration: 650, useNativeDriver: true }),
      Animated.timing(cue, { toValue: 0, duration: 650, useNativeDriver: true }),
    ]));
    animation.start(); return () => animation.stop();
  }, [reduced, explored, foreground, cue]);
  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, state) => !live.current.busy && Math.max(Math.abs(state.dx), Math.abs(state.dy)) > 6,
    onPanResponderGrant: () => { cancelAdvance(); x.stopAnimation(); const topic = live.current.topics[live.current.active]; if (topic) ys[topic.id].stopAnimation(); drag.current = { axis: null, start: offset.current }; },
    onPanResponderMove: (_, state) => {
      const current = live.current, topic = current.topics[current.active]; if (!topic) return;
      if (!drag.current.axis) drag.current.axis = gestureAxis(state.dx, state.dy, true);
      if (drag.current.axis === 'x') x.setValue(clamp(drag.current.start + state.dx * (current.rtl ? 1 : -1), 0, (current.topics.length - 1) * current.width));
      else if (drag.current.axis === 'y') {
        const index = current.storyIndices[topic.id] || 0;
        const end = (index === 0 && state.dy > 0) || (index === topic.stories.length - 1 && state.dy < 0);
        ys[topic.id].setValue(-index * (current.cardHeight + STORY_GAP) + state.dy * (end ? .2 : 1));
      }
    },
    onPanResponderRelease: (_, state) => {
      if (drag.current.axis === 'y') { const current = live.current, topic = current.topics[current.active]; if (topic) goStory((current.storyIndices[topic.id] || 0) + (Math.abs(state.dy) > 55 ? state.dy < 0 ? 1 : -1 : 0)); setExplored(true); }
      else go(Math.round(offset.current / live.current.width));
    },
    onPanResponderTerminate: () => { const topic = live.current.topics[live.current.active]; go(live.current.active); if (topic) goStory(live.current.storyIndices[topic.id] || 0); },
  }), [x, ys]);
  const selectedClips = (topic: typeof definitions[number]) => selected.includes(topic.id) ? clips[topic.id]?.length ? clips[topic.id] : [`local:${topic.stories[0].media}`] : [];
  const toggle = (topic: typeof definitions[number], storyId: string, topicIndex: number) => {
    if (!ready || busy) return;
    const previous = selectedClips(topic), exists = previous.includes(storyId);
    if (!exists && !selected.includes(topic.id) && selected.length >= 8) return;
    const next = exists ? previous.filter(id => id !== storyId) : [...previous, storyId];
    setClips(old => ({ ...old, [topic.id]: next }));
    if (Boolean(next.length) !== selected.includes(topic.id)) onToggle(topic.id);
    if (!reduced) Animated.sequence([
      Animated.timing(pulse, { toValue: 1.06, duration: 180, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 1, duration: 270, useNativeDriver: true }),
    ]).start();
    cancelAdvance();
    if (!exists && !selected.includes(topic.id) && selected.length + 1 < 3 && !reduced && topicIndex < topics.length - 1) advance.current = setTimeout(() => go(topicIndex + 1), 520);
  };

  return <SafeAreaView style={s.safe}>
    <View style={s.header}><View style={s.top}><Pressable disabled={busy} accessibilityLabel="Back" onPress={onBack} style={s.back}><Feather name="arrow-left" size={20} color="#FFF" /></Pressable><View style={s.progress}><View style={s.progressFill} /></View><View style={s.count} accessibilityLabel={selected.length >= 3 ? 'Minimum categories selected' : `${selected.length} of 3 categories selected`}>{selected.length >= 3 ? <Feather name="check" size={22} color="#9CCBFF" /> : <Text style={s.countText}>{selected.length}</Text>}</View></View>
      <View style={s.heading}>{searching ? <TextInput accessibilityLabel={t('system.PrototypeInterestPicker.2d0f26bdac')} value={query} onChangeText={setQuery} autoFocus placeholder={t('system.PrototypeInterestPicker.2d0f26bdac')} placeholderTextColor="#FFFFFF66" style={s.searchInput} /> : <View style={s.headingCopy}><Text style={s.headingTitle}>{t('system.InterestStoryPicker.a041eddb3b')}</Text><Text style={s.instructions}>{t('system.InterestStoryPicker.c464ce474c')}</Text></View>}<Pressable accessibilityLabel={searching ? 'Close search' : 'Search'} onPress={() => { setSearching(!searching); setQuery(''); }} style={s.back}><Feather name={searching ? 'x' : 'search'} size={20} color="#FFF" /></Pressable></View>
    </View>
    <View><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.tabs}>{topics.map((topic, i) => <Pressable accessibilityRole="button" accessibilityState={{ selected: i === active }} key={topic.id} onPress={() => go(i)} style={[s.tab, i === active && s.tabActive]}>{selected.includes(topic.id) && <View style={s.selectedDot} />}<Text style={[s.tabText, i === active && s.tabTextActive]}>{t(topic.labelKey)}</Text></Pressable>)}</ScrollView></View>
    <View style={s.viewport} onLayout={event => setCardHeight(Math.max(120, event.nativeEvent.layout.height - 16))} {...pan.panHandlers}>
      {topics.length ? <Animated.View style={[s.row, { width: width * topics.length, flexDirection: language === 'ar' ? 'row-reverse' : 'row', transform: [{ translateX: Animated.add(Animated.multiply(x, language === 'ar' ? 1 : -1), language === 'ar' ? -(topics.length - 1) * width : 0) }] }]}>{topics.map((topic, ti) => <View key={topic.id} style={{ width, height: cardHeight + 16, paddingHorizontal: 18, overflow: 'hidden' }} accessibilityElementsHidden={ti !== active} importantForAccessibility={ti === active ? 'auto' : 'no-hide-descendants'}>
        <Animated.View style={{ transform: [{ translateY: ys[topic.id] }] }}>{topic.stories.map((story, si) => {
          const index = storyIndices[topic.id] || 0, added = selectedClips(topic).includes(`local:${story.media}`);
          return <View key={`${topic.id}-${story.media}`} style={{ height: cardHeight, marginBottom: STORY_GAP }} accessibilityElementsHidden={index !== si} importantForAccessibility={index === si ? 'auto' : 'no-hide-descendants'}><View style={[s.card, added && s.cardSelected]}>
            {Math.abs(ti - active) <= 1 && Math.abs(si - index) <= 1 && <OnboardingVideo source={sources[story.media]} playing={foreground && !reduced && ti === active && si === index} />}
            <LinearGradient pointerEvents="none" colors={['#0002', 'transparent', '#151311']} style={StyleSheet.absoluteFill} />
            <View pointerEvents="none" style={s.bars}>{topic.stories.map((_, bar) => <View key={bar} style={[s.bar, bar <= si && s.barActive]} />)}</View>
            <View pointerEvents="none" style={s.topicHeading}><Text style={s.topicName}>{t(topic.labelKey)}</Text><Text style={s.chapterCount}>{si + 1}/3</Text></View>
            {!explored && ti === active && si === index && si < 2 && <Animated.View pointerEvents="none" style={[s.swipeCue, { transform: [{ translateY: cue }] }]}><Feather name="chevron-down" color="#FFF" size={24} /></Animated.View>}
            <View style={s.cardBottom}><View style={s.clipRow}><View style={s.clipTitle}><Text style={s.chapter}>CHAPTER {si + 1} OF 3</Text><Text style={s.storyTitle}>{t(story.titleKey)}</Text></View><Animated.View style={{ transform: [{ scale: ti === active && si === index ? pulse : 1 }] }}><Pressable accessibilityRole="button" accessibilityLabel={`${added ? 'Remove' : 'Add'} ${t(topic.labelKey)}`} accessibilityState={{ selected: added }} disabled={busy || !ready} onPress={() => toggle(topic, `local:${story.media}`, ti)} style={[s.add, added && s.added]}><Feather name={added ? 'check' : 'plus'} color={added ? '#07101A' : '#FFF'} size={28} /></Pressable></Animated.View></View><Text style={s.creator}>{story.creator} <Text style={s.handle}>{story.handle}</Text></Text></View>
          </View></View>;
        })}</Animated.View>
      </View>)}</Animated.View> : <View style={s.empty}><Text style={s.instructions}>{t('system.PrototypeInterestPicker.212d9fc9db')}</Text></View>}
    </View>
    <View style={s.footer}>{error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}<Pressable disabled={busy || selected.length < 3} onPress={onContinue} style={[s.continue, (busy || selected.length < 3) && s.disabled]}><Text style={s.continueText}>{busy ? 'Saving…' : selected.length < 3 ? `Choose ${3 - selected.length} more` : `Continue · ${selected.length} selected`}</Text></Pressable></View>
  </SafeAreaView>;
}
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#050709' }, header: { paddingHorizontal: 18, paddingTop: 10 }, top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#FFFFFF0E', alignItems: 'center', justifyContent: 'center' }, progress: { flex: 1, height: 8, backgroundColor: '#FFFFFF12', borderRadius: 8 }, progressFill: { width: '45%', height: 8, backgroundColor: '#91C7FF', borderRadius: 8 }, count: { width: 40, height: 40, borderWidth: 3, borderColor: '#91C7FF', borderRadius: 20, alignItems: 'center', justifyContent: 'center' }, countText: { color: '#9CCBFF', fontWeight: '800' },
  heading: { flexDirection: 'row', alignItems: 'center', marginVertical: 17, gap: 12 }, headingCopy: { flex: 1 }, headingTitle: { color: '#FFF', fontSize: 26, fontWeight: '900', letterSpacing: -.6 }, instructions: { color: '#FFFFFF8C', fontSize: 12, lineHeight: 18, marginTop: 7 }, searchInput: { flex: 1, padding: 12, color: '#FFF', borderRadius: 12, backgroundColor: '#FFFFFF0D' },
  tabs: { gap: 18, paddingHorizontal: 20, paddingBottom: 15, alignItems: 'center' }, tab: { flexDirection: 'row', gap: 5, alignItems: 'center', paddingVertical: 7, borderBottomWidth: 2, borderColor: 'transparent' }, tabActive: { borderColor: '#9CCBFF' }, tabText: { color: '#FFFFFF73', fontSize: 13, fontWeight: '700' }, tabTextActive: { color: '#FFF' }, selectedDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: '#9CCBFF' },
  viewport: { flex: 1, overflow: 'hidden' }, row: { flexDirection: 'row' }, card: { flex: 1, borderRadius: 22, overflow: 'hidden', borderWidth: 1, borderColor: '#FFFFFF1A', backgroundColor: '#13171B' }, bars: { position: 'absolute', top: 12, left: 12, right: 12, flexDirection: 'row', gap: 4 }, bar: { flex: 1, height: 2, backgroundColor: '#FFFFFF4D', borderRadius: 2 }, barActive: { backgroundColor: '#FFF' },
  cardSelected: { borderBottomColor: '#9CCBFF', borderBottomWidth: 2 },
  topicHeading: { position: 'absolute', top: 28, left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' }, topicName: { color: '#FFF', fontSize: 24, fontWeight: '900', letterSpacing: -.8 }, chapterCount: { color: '#FFFFFF99', fontSize: 12, fontWeight: '700' },
  swipeCue: { position: 'absolute', top: '42%', right: 20 }, cardBottom: { position: 'absolute', bottom: 16, left: 14, right: 14 }, clipRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 }, clipTitle: { flex: 1 }, chapter: { color: '#FFFFFF8C', fontSize: 9, fontWeight: '900', letterSpacing: 1.5 }, storyTitle: { color: '#FFF', fontSize: 14, fontWeight: '900', marginTop: 4 }, creator: { color: '#FFF', fontSize: 11, fontWeight: '700', marginTop: 16 }, handle: { color: '#FFFFFF73', fontWeight: '400' }, add: { width: 56, height: 56, borderRadius: 28, borderWidth: 1, borderColor: '#FFFFFF59', backgroundColor: '#FFFFFF33', alignItems: 'center', justifyContent: 'center' }, added: { backgroundColor: '#9CCBFF', borderColor: '#9CCBFF' }, footer: { paddingHorizontal: 18, paddingTop: 8, paddingBottom: 10 }, continue: { backgroundColor: '#9CCBFF', borderRadius: 16, paddingVertical: 16, alignItems: 'center' }, disabled: { opacity: .4 }, continueText: { color: '#07101A', fontWeight: '900', fontSize: 14 }, error: { color: '#F17878', textAlign: 'center', marginBottom: 10 }, empty: { flex: 1, justifyContent: 'center', alignItems: 'center' },
});
