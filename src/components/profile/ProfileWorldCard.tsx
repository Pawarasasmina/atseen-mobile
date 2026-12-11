import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Avatar } from '../Avatar';
import { MinimalWorldIcon } from '../MinimalWorldIcon';
import { colors } from '../../theme';
import type { ExperiencePublication } from '../../types';

export function ProfileWorldCard({ world, residents, onPress }: { world: ExperiencePublication; residents?: number; onPress: () => void }) {
  const members = world.memberCount ?? residents;
  const income = world.monthlyIncomeUsd;
  const amount = typeof income === 'number' && Number.isFinite(income) && income >= 0
    ? `$${income.toLocaleString('en-US', { maximumFractionDigits: 2 })}` : '—';
  return <Pressable accessibilityRole="button" accessibilityLabel={`Open world ${world.title}`} onPress={onPress} style={s.card}>
    <View style={s.planet}><MinimalWorldIcon size={38} /></View>
    <View style={s.copy}>
      <Text style={s.title}>Your World</Text>
      <Text numberOfLines={1} style={s.name}>{world.title}</Text>
      <View style={s.summary}>
        {world.memberPreview?.length ? <View style={s.faces}>{world.memberPreview.slice(0, 3).map((member, index) => <View key={member.id || member._id || index} style={[s.face, index > 0 && s.overlap]}><Avatar size={16} user={member} /></View>)}</View> : null}
        <Text style={s.meta}>{members == null ? '—' : members.toLocaleString('en-US')} {members === 1 ? 'member' : 'members'} · <Text style={s.income}>{amount}</Text> a month</Text>
      </View>
    </View>
    <Feather name="chevron-right" size={12} color={colors.faint} />
  </Pressable>;
}
const s = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 15, minHeight: 82, borderWidth: 1, borderColor: '#2B3947', backgroundColor: '#101418', borderRadius: 18, paddingVertical: 13, paddingHorizontal: 14 },
  planet: { width: 38, height: 44, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, minWidth: 0 }, title: { color: colors.text, fontSize: 13, fontWeight: '700' },
  name: { color: colors.muted, fontSize: 12, marginTop: 3 },
  summary: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 5, marginTop: 5 },
  faces: { flexDirection: 'row', alignItems: 'center' }, face: { borderRadius: 9, borderWidth: 1, borderColor: '#101418', overflow: 'hidden' }, overlap: { marginLeft: -5 },
  meta: { color: colors.faint, fontSize: 9.5, lineHeight: 15 }, income: { color: colors.blue, fontWeight: '700' },
});
