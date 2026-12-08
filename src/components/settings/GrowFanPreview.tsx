import { useCallback } from 'react';
import { Image, Modal, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { api, resolveMediaUrl } from '../../services/api';
import { Avatar } from '../Avatar';
import { useSettingsResource } from './useSettingsResource';
import { SettingsFeedback } from './SettingsPrimitives';

export function GrowFanPreview({ code, onClose, onJoin }: { code: string; onClose: () => void; onJoin: () => void }) {
  const fetchPreview = useCallback(() => code ? api.getCreatorInvitationLanding(code) : Promise.reject(new Error('Your invitation is unavailable. Return to Grow and pull down to retry.')), [code]);
  const resource = useSettingsResource(fetchPreview);
  const insets = useSafeAreaInsets();
  const top = Math.max(insets.top, Platform.OS === 'android' ? StatusBar.currentHeight || 0 : 0) + 12;
  const data = resource.data;
  const name = (data?.inviter.name || data?.inviter.username || 'This creator').trim().split(/\s+/)[0];
  return <Modal animationType="slide" onRequestClose={onClose}><SafeAreaView edges={['left', 'right', 'bottom']} style={s.safe}>
    <ScrollView contentContainerStyle={[s.page, { paddingTop: top }]} showsVerticalScrollIndicator={false}>
      <View style={s.closeRow}><Pressable accessibilityRole="button" accessibilityLabel="Close fan preview" onPress={onClose} hitSlop={6} style={s.close}><Feather name="x" size={17} color="#FFF" /></Pressable></View>
      <SettingsFeedback loading={resource.loading && !data} error={resource.error} retry={() => void resource.reload()} />
      {data && !resource.error ? <>
        <View style={s.content}>
          <View style={s.avatarRing}><Avatar user={data.inviter} size={112} /></View>
          <Text style={s.invited}>{name.toUpperCase()} INVITED YOU</Text>
          <Text style={s.title}>Step into {name}’s world</Text>
          <Text style={s.joined}>{data.joinedCount.toLocaleString()} joined through {name}</Text>
          {data.previews.length ? <View style={s.covers}>{data.previews.slice(0, 2).map(item => <View key={item.id} style={s.cover} accessibilityLabel={item.title}>
            {item.resourceType === 'video' ? <View style={s.videoCover}><Feather name="play-circle" size={32} color="#9CCBFF" /></View> : <Image source={{ uri: resolveMediaUrl(item.coverUrl) }} resizeMode="cover" style={StyleSheet.absoluteFill} />}
            <LinearGradient pointerEvents="none" colors={['transparent', 'rgba(6,8,11,.88)']} locations={[.45, 1]} style={StyleSheet.absoluteFill} />
            <Text numberOfLines={2} style={s.coverTitle}>{item.title}</Text>
          </View>)}</View> : null}
          <View style={s.benefits}>
            <View style={s.benefit}><View style={s.icon}><Feather name="check" size={13} color="#BFE3FF" /></View><Text style={s.benefitText}>The first chapter of everything — free</Text></View>
            <View style={s.benefit}><View style={s.icon}><Feather name="star" size={13} color="#BFE3FF" /></View><Text style={s.benefitText}>One of {name}’s first fans — #{data.fanNumber.toLocaleString()}, only you see it</Text></View>
          </View>
        </View>
        <View style={s.footer}><Pressable accessibilityRole="button" accessibilityLabel={`Preview joining ${name}`} onPress={onJoin} style={({ pressed }) => [s.join, pressed && { opacity: .85 }]}><Text style={s.joinText}>Join {name}</Text></Pressable><Text style={s.free}>Free · you can leave anytime</Text></View>
      </> : null}
    </ScrollView>
  </SafeAreaView></Modal>;
}
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#0A0C0F' }, page: { flexGrow: 1, width: '100%', maxWidth: 490, alignSelf: 'center' },
  closeRow: { alignItems: 'flex-end', paddingHorizontal: 16 }, close: { width: 36, height: 36, borderRadius: 20, backgroundColor: '#1B1E22', alignItems: 'center', justifyContent: 'center' },
  content: { flexGrow: 1, alignItems: 'center', paddingHorizontal: 28, paddingTop: 16 }, avatarRing: { borderRadius: 70, borderWidth: 1.5, borderColor: 'rgba(156,203,255,.45)', padding: 6 },
  invited: { color: '#9CCBFF', fontSize: 12, fontWeight: '700', letterSpacing: 1.3, marginTop: 22 }, title: { color: '#FFF', fontSize: 28, lineHeight: 32, fontWeight: '800', letterSpacing: -.8, marginTop: 8, textAlign: 'center' },
  joined: { color: 'rgba(255,255,255,.62)', fontSize: 12.5, marginTop: 12, textAlign: 'center' }, covers: { flexDirection: 'row', gap: 10, marginTop: 24, width: '100%' }, cover: { flex: 1, aspectRatio: 4 / 5, backgroundColor: '#181D25', borderRadius: 18, overflow: 'hidden' }, coverTitle: { position: 'absolute', left: 11, right: 11, bottom: 10, color: '#FFF', fontSize: 12.5, lineHeight: 16, fontWeight: '700' }, videoCover: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  benefits: { width: '100%', marginTop: 18 }, benefit: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 9 }, icon: { width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(156,203,255,.1)', alignItems: 'center', justifyContent: 'center' }, benefitText: { flex: 1, color: 'rgba(255,255,255,.62)', fontSize: 13.5, lineHeight: 19 },
  footer: { paddingTop: 32, paddingHorizontal: 22, paddingBottom: 30 }, join: { width: '100%', minHeight: 52, backgroundColor: '#9CCBFF', borderRadius: 16, alignItems: 'center', justifyContent: 'center', padding: 16 }, joinText: { color: '#080D12', fontSize: 15.5, fontWeight: '700' }, free: { color: 'rgba(255,255,255,.4)', fontSize: 11, marginTop: 10, textAlign: 'center' },
});
