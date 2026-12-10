import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo, Animated, AppState, Easing, Image, Modal, PanResponder,
  Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { OnboardingVideo } from '../components/OnboardingVideo';
import * as SecureStore from 'expo-secure-store';
import copy from '../../assets/onboarding/copy.json';
import { api } from '../services/api';
import { authStorage, type LastUser } from '../services/authStorage';
import { resolveMediaUrl } from '../services/api';
import {
  clamp, closestStory, cubicInOut, gestureAxis, settleWorld, worldDrag,
  STORY_COUNT, WELCOME_INTERVAL_MS, WELCOME_TRANSITION_MS, WORLD_TRANSITION_MS,
} from '../utils/welcomeCarousel';

const slides = [
  { type: 'story', person: 'onboarding.linaParis', title: 'welcome.stepIntoRealLives', source: require('../../assets/onboarding/paris.mp4') },
  { type: 'worlds', person: 'fan.forYou', title: 'welcome.swipeThroughWorlds', source: null },
  { type: 'answer', person: 'onboarding.mayaDubai', title: 'welcome.askTheyAnswer', source: require('../../assets/onboarding/dubai.mp4') },
  { type: 'support', person: 'onboarding.miaGotTheCrown', title: 'welcome.supportWhatYouLove', source: require('../../assets/onboarding/fashion.mp4') },
] as const;
const worlds = [
  { label: 'system.WelcomeCarousel.bc4359231d', source: require('../../assets/onboarding/gym.mp4') },
  { label: 'system.WelcomeCarousel.3895894ce1', source: require('../../assets/onboarding/surf.mp4') },
  { label: 'fanWeb.food', source: require('../../assets/onboarding/food.mp4') },
];
const languages = [['en', 'English'], ['ar', 'العربية'], ['ru', 'Русский'], ['uk', 'Українська'], ['es', 'Español'], ['pt', 'Português'], ['fr', 'Français'], ['de', 'Deutsch']] as const;
export const WELCOME_LANGUAGE_KEY = 'onlyme_mobile_welcome_language';
type Language = keyof typeof copy;

export function WelcomeScreen({ onCreate, onLogin, saving = false, error }: { onCreate: () => void; onLogin: (identifier?: string) => void; saving?: boolean; error?: string }) {
  const { width, height } = useWindowDimensions();
  const [viewportHeight, setViewportHeight] = useState(Math.max(200, height - 240));
  const cardWidth = Math.min(316, width * .78, Math.max(100, viewportHeight - 24) * 9 / 17);
  const cardHeight = cardWidth * 17 / 9;
  const stride = cardWidth + 16;
  const position = useRef(new Animated.Value(0)).current;
  const worldPosition = useRef(new Animated.Value(0)).current;
  const dotPosition = useRef(new Animated.Value(0)).current;
  const worldDotPosition = useRef(new Animated.Value(0)).current;
  const offset = useRef(0);
  const [active, setActive] = useState(0);
  const [worldIndex, setWorldIndex] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [interaction, setInteraction] = useState(0);
  const [choosingLanguage, setChoosingLanguage] = useState(false);
  const [language, setLanguage] = useState<Language>('en');
  const [lastUser, setLastUser] = useState<LastUser | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const gesture = useRef({ axis: null as 'x' | 'y' | null, start: 0, worlds: false });
  const live = useRef({ active, worldIndex, stride, cardHeight, reducedMotion, rtl: language === 'ar' });
  live.current = { active, worldIndex, stride, cardHeight, reducedMotion, rtl: language === 'ar' };
  const t = (key: string, values: Record<string, string | number> = {}) => {
    const messages = copy[language] as Record<string, string>;
    return (messages[key] || (copy.en as Record<string, string>)[key] || key)
      .replace(/\{(\w+)\}/g, (match, name: string) => String(values[name] ?? match));
  };
  const rtl = language === 'ar';

  const go = (index: number) => {
    const current = live.current;
    Animated.timing(position, {
      toValue: clamp(index, 0, STORY_COUNT - 1) * current.stride,
      duration: current.reducedMotion ? 0 : WELCOME_TRANSITION_MS,
      easing: cubicInOut, useNativeDriver: true,
    }).start();
  };
  const changeWorld = (index: number) => {
    const current = live.current;
    const next = clamp(index, 0, worlds.length - 1);
    setWorldIndex(next);
    Animated.timing(worldPosition, { toValue: -next * current.cardHeight,
      duration: current.reducedMotion ? 0 : WORLD_TRANSITION_MS,
      easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  };

  useEffect(() => {
    let mounted = true;
    void authStorage.readLastUser().then(user => { if (mounted) setLastUser(user); });
    void SecureStore.getItemAsync(WELCOME_LANGUAGE_KEY).then(value => {
      if (mounted && value && value in copy) setLanguage(value as Language);
    }).catch(() => undefined);
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (mounted) setReducedMotion(value); });
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', setReducedMotion);
    const app = AppState.addEventListener('change', state => setForeground(state === 'active'));
    return () => { mounted = false; motion.remove(); app.remove(); position.stopAnimation(); worldPosition.stopAnimation(); };
  }, [position, worldPosition]);
  useEffect(() => {
    const listener = position.addListener(({ value }) => {
      offset.current = value;
      setActive(closestStory(value, live.current.stride));
    });
    return () => position.removeListener(listener);
  }, [position]);
  useEffect(() => {
    // Preserve the selected story/world on rotation or a safe-area size change.
    position.stopAnimation(); worldPosition.stopAnimation();
    position.setValue(live.current.active * stride);
    worldPosition.setValue(-live.current.worldIndex * cardHeight);
  }, [stride, cardHeight, position, worldPosition]);
  useEffect(() => {
    if (dragging || choosingLanguage || !foreground || reducedMotion) return;
    const timer = setTimeout(() => go((live.current.active + 1) % STORY_COUNT), WELCOME_INTERVAL_MS);
    return () => clearTimeout(timer);
  }, [active, interaction, dragging, choosingLanguage, foreground, reducedMotion]);
  useEffect(() => {
    const animation = Animated.timing(dotPosition, { toValue: active, duration: reducedMotion ? 0 : 300, useNativeDriver: false });
    animation.start(); return () => animation.stop();
  }, [active, reducedMotion, dotPosition]);
  useEffect(() => {
    const animation = Animated.timing(worldDotPosition, { toValue: worldIndex, duration: reducedMotion ? 0 : 300, useNativeDriver: false });
    animation.start(); return () => animation.stop();
  }, [worldIndex, reducedMotion, worldDotPosition]);

  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponder: (_, state) => Math.max(Math.abs(state.dx), Math.abs(state.dy)) > 5,
    onPanResponderGrant: () => {
      position.stopAnimation(); worldPosition.stopAnimation();
      gesture.current = { axis: null, start: offset.current, worlds: live.current.active === 1 };
      setDragging(true);
    },
    onPanResponderMove: (_, state) => {
      const drag = gesture.current, current = live.current;
      if (!drag.axis) drag.axis = gestureAxis(state.dx, state.dy, drag.worlds);
      if (drag.axis === 'y') worldPosition.setValue(-current.worldIndex * current.cardHeight + worldDrag(current.worldIndex, state.dy));
      else if (drag.axis === 'x') position.setValue(clamp(drag.start + state.dx * (current.rtl ? 1 : -1), 0, (STORY_COUNT - 1) * current.stride));
    },
    onPanResponderRelease: (_, state) => {
      if (gesture.current.axis === 'y') changeWorld(settleWorld(live.current.worldIndex, state.dy));
      else go(closestStory(offset.current, live.current.stride));
      setDragging(false); setInteraction(value => value + 1);
    },
    onPanResponderTerminate: () => {
      go(closestStory(offset.current, live.current.stride)); changeWorld(live.current.worldIndex);
      setDragging(false); setInteraction(value => value + 1);
    },
    onPanResponderTerminationRequest: () => false,
  }), [position, worldPosition]);

  return <SafeAreaView style={s.safe}>
    <LinearGradient pointerEvents="none" colors={['#05080B', '#0C1925', '#05080B']} locations={[0, .72, 1]} style={StyleSheet.absoluteFill} />
    <View style={s.header}>
      <Text style={s.brand}><Text style={s.blue}>@</Text>seen</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Choose language" onPress={() => setChoosingLanguage(true)} style={s.language}>
        <Feather name="globe" size={13} color="#FFF" /><Text style={s.languageText}>{languages.find(item => item[0] === language)?.[1]}</Text>
      </Pressable>
    </View>
    <View style={s.viewport} onLayout={event => setViewportHeight(event.nativeEvent.layout.height)} {...pan.panHandlers}>
      <Animated.View style={[s.track, { paddingHorizontal: (width - cardWidth) / 2, flexDirection: rtl ? 'row-reverse' : 'row',
        transform: [{ translateX: Animated.multiply(position, rtl ? 1 : -1) }] }]}>
        {slides.map((slide, index) => {
          const inputRange = [(index - 1) * stride, index * stride, (index + 1) * stride];
          return <Animated.View key={slide.type} accessibilityElementsHidden={active !== index}
            importantForAccessibility={active === index ? 'auto' : 'no-hide-descendants'}
            style={[s.card, { width: cardWidth, height: cardHeight,
              opacity: position.interpolate({ inputRange, outputRange: [.58, 1, .58], extrapolate: 'clamp' }),
              transform: [{ scale: position.interpolate({ inputRange, outputRange: [.92, 1, .92], extrapolate: 'clamp' }) },
                { translateY: position.interpolate({ inputRange, outputRange: [8, 0, 8], extrapolate: 'clamp' }) }] }]}>
            {slide.type === 'worlds' ? <Animated.View style={[s.worldTrack, { transform: [{ translateY: worldPosition }] }]}>
              {worlds.map((world, wi) => <View key={world.label} style={{ height: cardHeight, width: cardWidth }}>
                <OnboardingVideo source={world.source} playing={foreground && !choosingLanguage && !reducedMotion && active === index && worldIndex === wi} />
              </View>)}
            </Animated.View> : <OnboardingVideo source={slide.source!} playing={foreground && !choosingLanguage && !reducedMotion && active === index} />}
            <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,.1)', 'transparent', '#081019']} locations={[0, .42, 1]} style={StyleSheet.absoluteFill} />
            {slide.type !== 'support' && <View pointerEvents="none" style={s.bars}>{[0, 1, 2, 3, 4].map(bar => <View key={bar} style={[s.bar, bar <= index + 1 && s.whiteBar]} />)}</View>}
            {slide.type !== 'support' && <View pointerEvents="none" style={s.person}><Text style={s.personText}>{t(slide.person)}</Text></View>}
            {slide.type === 'answer' && <View pointerEvents="none" style={s.conversation}>
              <View style={s.question}><Text style={[s.chatText, s.dark]}>{t('system.WelcomeCarousel.5523e0ad99')}</Text></View>
              <View style={s.answer}><Text style={s.chatText}>{t('system.WelcomeCarousel.9a14d40089')}</Text><Text style={s.replyTime}>{t('system.WelcomeCarousel.38d9baccd6')}</Text></View>
            </View>}
            {slide.type === 'support' && <View pointerEvents="none" style={s.support}>
              <Image source={require('../../assets/onboarding/a_crown.png')} style={s.crown} resizeMode="contain" />
              <View style={s.supportPill}><Text style={s.supportText}>{t(slide.person)} · </Text><Image source={require('../../assets/onboarding/goldcoin.png')} style={s.coin} /><Text style={s.supportText}>950</Text></View>
            </View>}
            {slide.type === 'worlds' && <View style={s.worldDots}>{worlds.map((world, wi) => <Pressable key={world.label}
              accessibilityRole="button" accessibilityLabel={t('system.WelcomeCarousel.252e4793c7', { value0: t(world.label), value1: wi + 1, value2: 3 })}
              accessibilityState={{ selected: worldIndex === wi }} hitSlop={10}
              onPress={() => { changeWorld(wi); setInteraction(value => value + 1); }}>
              <Animated.View style={[s.worldDot, { height: worldDotPosition.interpolate({ inputRange: [wi - 1, wi, wi + 1], outputRange: [12, 24, 12], extrapolate: 'clamp' }), backgroundColor: worldDotPosition.interpolate({ inputRange: [wi - 1, wi, wi + 1], outputRange: ['#FFFFFF4D', '#FFFFFF', '#FFFFFF4D'], extrapolate: 'clamp' }) }]} />
            </Pressable>)}</View>}
            <View pointerEvents="none" style={[s.bottom, rtl && s.rtl]}>
              {slide.type === 'story' && <><Text style={s.chapter}>{t('system.chapterPosition', { current: 2, total: 5 }).toLocaleUpperCase()}</Text><Text style={s.subtitle}>{t('onboarding.before8am')}</Text></>}
              <Text style={[s.title, { maxWidth: slide.type === 'support' ? 210 : cardWidth - 52 }, rtl && s.rtlText]}>{t(slide.title)}</Text>
              <Text style={s.cardBrand}><Text style={s.blue}>@</Text>seen</Text>
            </View>
          </Animated.View>;
        })}
      </Animated.View>
    </View>
    <View style={s.footer}>
      <View style={s.dots}>{slides.map((slide, index) => <Pressable key={slide.type} hitSlop={12}
        accessibilityRole="button" accessibilityLabel={t(slide.title)} accessibilityState={{ selected: active === index }}
        onPress={() => { go(index); setInteraction(value => value + 1); }}>
        <Animated.View style={[s.dot, { width: dotPosition.interpolate({ inputRange: [index - 1, index, index + 1], outputRange: [6, 20, 6], extrapolate: 'clamp' }), backgroundColor: dotPosition.interpolate({ inputRange: [index - 1, index, index + 1], outputRange: ['#FFFFFF40', '#9CCBFF', '#FFFFFF40'], extrapolate: 'clamp' }) }]} />
      </Pressable>)}</View>
      {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
      {lastUser ? <>
        <View style={s.remembered}><Pressable accessibilityRole="button" disabled={saving} onPress={() => onLogin(lastUser.username || lastUser.email)} style={s.continueAccount}>
          {lastUser.avatar ? <Image source={{ uri: resolveMediaUrl(lastUser.avatar) }} style={s.accountAvatar} /> : <View style={[s.accountAvatar, s.avatarPlaceholder]}><Text style={s.buttonText}>{lastUser.name?.[0] || '@'}</Text></View>}
          <View style={s.accountCopy}><Text numberOfLines={1} style={s.accountName}>{t('welcome.continueAs', { value0: lastUser.name || t('welcome.yourAccount') })}</Text><Text numberOfLines={1} style={s.accountHandle}>{lastUser.username ? `@${lastUser.username}` : lastUser.email}</Text></View>
        </Pressable><Pressable accessibilityLabel={t('welcome.forgetSuggestedAccount')} style={s.forget} onPress={() => { setLastUser(null); void authStorage.readSavedLogin().then(async saved => { await authStorage.forgetLastUser(); if (saved) await api.forgetDeviceLogin(saved.token).catch(() => undefined); }).catch(() => undefined); }}><Feather name="x" size={16} color="#07101A" /></Pressable></View>
        <View style={s.accountLinks}><Pressable disabled={saving} onPress={onCreate}><Text style={s.accountCreate}>{t('welcome.createNewAccount')}</Text></Pressable><Pressable disabled={saving} onPress={() => onLogin()}><Text style={s.loginText}>{t('welcome.logInAnotherAccount')}</Text></Pressable></View>
      </> : <>
        <Pressable disabled={saving} accessibilityRole="button" onPress={onCreate} style={({ pressed }) => [s.button, pressed && s.pressed, saving && { opacity: .5 }]}><Text style={s.buttonText}>{t(saving ? 'welcome.starting' : 'onboarding.getStarted')}</Text></Pressable>
        <Pressable disabled={saving} accessibilityRole="button" onPress={() => onLogin()} style={s.login}><Text style={s.loginText}>{t('auth.alreadyHaveAnAccount')} <Text style={s.signIn}>{t('layout.signIn')}</Text></Text></Pressable>
      </>}
    </View>
    <Modal visible={choosingLanguage} transparent animationType="fade" onRequestClose={() => setChoosingLanguage(false)}>
      <View style={s.modalBackdrop}><SafeAreaView style={s.languageSheet}><View style={s.languageHeader}><Text style={s.sheetTitle}>Language</Text><Pressable accessibilityLabel="Close languages" hitSlop={15} onPress={() => setChoosingLanguage(false)}><Feather name="x" color="#FFF" size={22} /></Pressable></View>
        <ScrollView>{languages.map(([code, label]) => <Pressable key={code} accessibilityRole="radio" accessibilityState={{ checked: code === language }} style={s.languageRow}
          onPress={() => { setLanguage(code); setChoosingLanguage(false); setInteraction(value => value + 1); void SecureStore.setItemAsync(WELCOME_LANGUAGE_KEY, code).catch(() => undefined); }}>
          <Text style={s.languageName}>{label}</Text>{code === language && <Feather name="check" size={20} color="#9CCBFF" />}
        </Pressable>)}</ScrollView></SafeAreaView></View>
    </Modal>
  </SafeAreaView>;
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#05080B' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 28, paddingTop: 18, paddingBottom: 20 },
  brand: { color: '#FFF', fontSize: 21, fontWeight: '900', letterSpacing: -.8 }, blue: { color: '#9CCBFF' },
  language: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: '#14181D', borderWidth: 1, borderColor: '#2B3037', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 30 },
  languageText: { color: '#FFF', fontSize: 12, fontWeight: '700' },
  viewport: { flex: 1, overflow: 'hidden', justifyContent: 'center' },
  track: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  card: { borderRadius: 25, overflow: 'hidden', backgroundColor: '#111820', borderWidth: 1, borderColor: '#FFFFFF1A' },
  worldTrack: { position: 'absolute', left: 0, top: 0 },
  bars: { position: 'absolute', top: 12, left: 16, right: 16, flexDirection: 'row', gap: 4 },
  bar: { flex: 1, height: 3, borderRadius: 4, backgroundColor: '#FFFFFF4D' }, whiteBar: { backgroundColor: '#FFF' },
  person: { position: 'absolute', left: 16, top: 32, backgroundColor: '#182330D9', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 24 },
  personText: { color: '#FFF', fontSize: 11, fontWeight: '700' },
  bottom: { position: 'absolute', bottom: 20, left: 16, right: 16 },
  chapter: { color: '#FFFFFF99', fontSize: 10, letterSpacing: 1.6, fontWeight: '900' },
  subtitle: { color: '#FFF', fontSize: 14, fontWeight: '700', marginTop: 4 },
  title: { color: '#FFF', fontSize: 24, lineHeight: 24, letterSpacing: -.84, fontWeight: '900', marginTop: 20, paddingBottom: 3 },
  cardBrand: { position: 'absolute', right: 0, bottom: 0, color: '#FFF', fontSize: 14, fontWeight: '900' },
  conversation: { position: 'absolute', left: 44, right: 12, top: '25%', gap: 8 },
  question: { marginLeft: 28, padding: 12, backgroundColor: '#9CCBFF', borderTopLeftRadius: 16, borderTopRightRadius: 16, borderBottomLeftRadius: 16 },
  answer: { padding: 12, backgroundColor: '#121820E6', borderRadius: 16 },
  chatText: { color: '#FFF', fontSize: 12, lineHeight: 17 }, dark: { color: '#07101A' }, replyTime: { color: '#FFFFFF80', fontSize: 10, marginTop: 4 },
  support: { position: 'absolute', top: '6.5%', alignSelf: 'center', alignItems: 'center' },
  crown: { width: 94, height: 88 }, supportPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, height: 26, backgroundColor: '#202124F2', borderRadius: 30, borderWidth: 1, borderColor: '#FFFFFF24' },
  supportText: { color: '#FFF', fontSize: 11, fontWeight: '800' }, coin: { width: 12, height: 12, resizeMode: 'contain' },
  worldDots: { position: 'absolute', right: 12, top: '45%', gap: 6 },
  worldDot: { width: 4, height: 12, borderRadius: 4, backgroundColor: '#FFFFFF4D' }, worldDotActive: { height: 24, backgroundColor: '#FFF' },
  footer: { paddingHorizontal: 28, paddingTop: 12, paddingBottom: 16 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginBottom: 20 },
  dot: { width: 6, height: 6, borderRadius: 4, backgroundColor: '#FFFFFF40' }, activeDot: { width: 20, backgroundColor: '#9CCBFF' },
  button: { alignItems: 'center', paddingVertical: 16, backgroundColor: '#9CCBFF', borderRadius: 16, shadowColor: '#5BA6EB', shadowOffset: { width: 0, height: 12 }, shadowOpacity: .26, shadowRadius: 18, elevation: 4 },
  buttonText: { color: '#0A0C0F', fontSize: 15, fontWeight: '900' }, pressed: { transform: [{ scale: .97 }] },
  login: { paddingVertical: 14, alignItems: 'center' }, loginText: { color: '#FFFFFF8C', fontSize: 12 }, signIn: { color: '#FFF', fontWeight: '700' },
  rtl: { direction: 'rtl' }, rtlText: { textAlign: 'right', alignSelf: 'flex-end' },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#000A' },
  languageSheet: { maxHeight: '80%', backgroundColor: '#111820', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24 },
  languageHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  sheetTitle: { color: '#FFF', fontSize: 20, fontWeight: '800' }, languageRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 17 }, languageName: { color: '#FFF', fontSize: 16 },
  videoError: { ...StyleSheet.absoluteFill, justifyContent: 'center', alignItems: 'center', gap: 10, backgroundColor: '#182330' }, videoErrorText: { color: '#FFF', fontSize: 12 },
  error: { color: '#F17878', fontSize: 12, lineHeight: 18, padding: 12, marginBottom: 10, backgroundColor: '#F1787814', borderRadius: 12 },
  remembered: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#83BAF2', borderRadius: 16, padding: 10, shadowColor: '#5BA6EB', shadowOffset: { width: 0, height: 12 }, shadowOpacity: .24, shadowRadius: 18 },
  continueAccount: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }, accountAvatar: { width: 44, height: 44, borderRadius: 22, borderWidth: 2, borderColor: '#FFFFFFB3' }, avatarPlaceholder: { backgroundColor: '#FFFFFF59', justifyContent: 'center', alignItems: 'center' }, accountCopy: { flex: 1 }, accountName: { color: '#07101A', fontSize: 14, fontWeight: '800' }, accountHandle: { color: '#07101A99', fontSize: 11, marginTop: 3 }, forget: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: '#07101A1A' }, accountLinks: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 18, paddingVertical: 14 }, accountCreate: { color: '#FFF', fontSize: 12, fontWeight: '700' },
});
