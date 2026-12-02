import { useEffect, useState } from 'react';
import { BackHandler, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather, Ionicons } from '@expo/vector-icons';
import { StatusEye } from '../components/StatusEye';
import { WEB_BASE_URL } from '../services/api';
import { colors } from '../theme';

// The web /profile/seen route is a dedicated product guide, not a regular user profile.
const guides = [
  ['Seen', 'Your story in chapters', 'Share a story in short chapters that people can finish.'],
  ['Wall', 'Real needs. Real help.', 'Ask for help, find a service, or buy and sell.'],
  ['Discover', 'People worth seeing', 'Discover real people and explore what they share.'],
  ['Stories & status', 'What’s happening now', 'Stories last 24 hours. Your status tells people what you’re doing.'],
  ['Go deeper', 'When you want more', 'Explore paid Seens, creators’ Worlds, gifts, and Direct Access.'],
] as const;
export function OfficialSeenScreen({ onClose }: { onClose: () => void }) {
  const insets = useSafeAreaInsets(), [guide, setGuide] = useState(0);
  useEffect(() => { const listener = BackHandler.addEventListener('hardwareBackPress', () => { onClose(); return true; }); return () => listener.remove(); }, [onClose]);
  return <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top, paddingBottom: insets.bottom }}>
    <View style={{ padding: 18 }}><Pressable accessibilityLabel="Back to search" hitSlop={12} onPress={onClose}><Feather name="chevron-left" size={26} color={colors.text} /></Pressable></View>
    <ScrollView contentContainerStyle={{ padding: 20, gap: 24 }}>
      <View style={{ flexDirection: 'row', gap: 18, alignItems: 'center' }}><View style={{ width: 86, height: 86, borderRadius: 43, borderWidth: 2, borderColor: colors.blue, alignItems: 'center', justifyContent: 'center' }}><StatusEye size={44} color={colors.blue} /></View><View><View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><Text style={{ color: colors.text, fontSize: 26, fontWeight: '800' }}>@seen</Text><Ionicons name="checkmark-circle" size={18} color={colors.blue} /></View><Text style={{ color: colors.blue, marginTop: 6 }}>Official account</Text></View></View>
      <Text style={{ color: colors.text, fontSize: 22, fontWeight: '700' }}>Real people. Real worlds.</Text>
      <Text style={{ color: colors.muted, fontSize: 15, lineHeight: 24 }}>How @seen works — discover people, share your stories, and connect through what matters to you.</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>{guides.map(([label], index) => <Pressable key={label} accessibilityRole="tab" accessibilityState={{ selected: guide === index }} onPress={() => setGuide(index)} style={{ borderRadius: 20, paddingHorizontal: 15, paddingVertical: 10, backgroundColor: guide === index ? colors.blue : colors.surface }}><Text style={{ color: guide === index ? colors.bg : colors.text }}>{label}</Text></Pressable>)}</ScrollView>
      <View style={{ backgroundColor: colors.surface, padding: 20, borderRadius: 18, gap: 14 }}><Text style={{ color: colors.blue }}>{guides[guide][0]}</Text><Text style={{ color: colors.text, fontSize: 22, fontWeight: '700' }}>{guides[guide][1]}</Text><Text style={{ color: colors.muted, lineHeight: 24 }}>{guides[guide][2]}</Text></View>
      <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(`${WEB_BASE_URL}/profile/seen`).catch(() => undefined)}><Text style={{ color: colors.blue, paddingVertical: 12 }}>Open the full @seen guide</Text></Pressable>
    </ScrollView>
  </View>;
}
