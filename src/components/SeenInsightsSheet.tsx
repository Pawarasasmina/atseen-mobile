import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '../services/api';
import { compact } from '../utils/format';
import { colors } from '../theme';

type Insights = Awaited<ReturnType<typeof api.getSeenInsights>>['insights'];
const percent = (value: number) => Math.max(0, Math.min(100, Number(value) || 0));
export function SeenInsightsContent({ title, insights }: { title: string; insights: Insights }) {
  const [day, setDay] = useState(6);
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(); date.setUTCHours(12, 0, 0, 0); date.setUTCDate(date.getUTCDate() - 6 + index);
    const key = date.toISOString().slice(0, 10), row = insights.dailyViews?.find(row => (row._id || row.date) === key);
    return { key, label: index === 6 ? 'Today' : date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', timeZone: 'UTC' }), count: Number(row?.value ?? row?.views ?? 0) || 0 };
  });
  const max = Math.max(1, ...days.map(row => row.count));
  const sources = insights.trafficSources?.length ? insights.trafficSources : ['feed', 'profile', 'reposts'].map(source => ({ source, percent: 0 }));
  const labels: Record<string, string> = { feed: 'Feed', profile: 'Profile', reposts: 'Reposts' };
  const bar = (label: string, value: number | null | undefined, color = '#9CCBFF') => <View style={s.progressGroup}><View style={s.row}><Text style={s.label}>{label}</Text><Text style={s.value}>{value == null ? 'Unavailable' : `${percent(value)}%`}</Text></View><View style={s.track}><View style={[s.fill, { width: `${percent(value ?? 0)}%`, backgroundColor: color }]} /></View></View>;
  const change = insights.weekChangePercent;
  return <View><Text numberOfLines={1} style={s.title}>{title || 'Untitled Seen'}</Text>
    <View style={[s.row, { alignItems: 'baseline', marginTop: 8 }]}><Text style={s.total}>{compact(insights.totalViews)}</Text><Text style={[s.label, { marginLeft: 8, flex: 1 }]}>views</Text>{change != null && Number.isFinite(change) ? <Text style={[s.change, change < 0 && { color: '#FF969D' }]}>{change < 0 ? '?' : '?'} {Math.abs(change)}% ? week</Text> : null}</View>
    <Text style={s.caption}><Text style={{ color: '#FFF', fontWeight: '700' }}>{days[day].label}</Text> ? {compact(day === 6 ? insights.todayViews ?? days[6].count : days[day].count)} views</Text>
    <View accessibilityLabel="Views over the last seven days" style={s.chart}>{days.map((row, index) => <Pressable key={row.key} accessibilityRole="button" accessibilityLabel={`${row.label}: ${row.count} views`} accessibilityState={{ selected: day === index }} onPress={() => setDay(index)} style={s.column}><View style={{ height: Math.max(3, row.count / max * 40), backgroundColor: day === index ? '#9CCBFF' : '#222F3B', borderRadius: 3, width: '100%' }} /></Pressable>)}</View>
    <View style={s.row}><Text style={s.axis}>7 days ago</Text><Text style={s.axis}>today</Text></View>
    {bar('Read to the end', insights.readToEndPercent)}
    <View style={s.metrics}>{[['REACTIONS', insights.reactions], ['SAVED', insights.saves], ['REPOSTS', insights.shares], ['COMMENTS', insights.comments]].map(([label, value]) => <View key={String(label)} style={s.metric}><Text style={s.metricValue}>{compact(Number(value))}</Text><Text numberOfLines={1} style={s.metricLabel}>{label}</Text></View>)}</View>
    <Text style={s.section}>WHERE THEY CAME FROM</Text>{sources.map((source, index) => <View key={source.source}>{bar(labels[source.source] || source.source, source.percent, ['#9CCBFF', '#508D70', '#7D65AA'][index % 3])}</View>)}
    <Text style={s.private}>Only you see this</Text>
  </View>;
}
export function SeenInsightsSheet({ visible, id, title, accessToken, onClose }: { visible: boolean; id: string; title: string; accessToken: string; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<Insights | null>(null), [error, setError] = useState(''), [loading, setLoading] = useState(true), [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!visible) return; let alive = true; setData(null); setLoading(true); setError('');
    api.getSeenInsights(id, accessToken).then(result => { if (alive) setData(result.insights); }).catch(reason => { if (alive) setError(reason instanceof Error ? reason.message : 'Could not load insights.'); }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [visible, id, accessToken, retry]);
  return <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent><View style={s.overlay}><Pressable accessibilityRole="button" accessibilityLabel="Close Seen insights" style={StyleSheet.absoluteFill} onPress={onClose} /><View accessibilityViewIsModal style={[s.sheet, { paddingBottom: Math.max(24, insets.bottom), maxHeight: '88%' }]}><Pressable accessibilityLabel="Close Seen insights" onPress={onClose} style={s.handleArea}><View style={s.handle} /></Pressable><ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 8 }}>{loading ? <ActivityIndicator accessibilityLabel="Loading insights" color={colors.blue} style={{ padding: 30 }} /> : error ? <Pressable onPress={() => setRetry(value => value + 1)}><Text accessibilityRole="alert" style={s.error}>{error} Tap to retry.</Text></Pressable> : data ? <SeenInsightsContent key={id} title={title} insights={data} /> : null}</ScrollView></View></View></Modal>;
}
const s = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#0009' }, sheet: { backgroundColor: '#0C1014', borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 22 }, handleArea: { height: 38, alignItems: 'center', justifyContent: 'center' }, handle: { width: 36, height: 4, borderRadius: 3, backgroundColor: '#FFFFFF50' }, title: { color: '#7D8796', fontSize: 10, marginBottom: 4 }, row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, total: { fontSize: 34, fontWeight: '800', color: '#FFF', letterSpacing: -1 }, label: { color: '#D0D5DF', fontSize: 11 }, value: { color: '#FFF', fontSize: 12, fontWeight: '700' }, change: { color: '#6ECF97', fontSize: 11, fontWeight: '700' }, caption: { color: '#D0D5DF', fontSize: 10, marginTop: 13, marginBottom: 4 }, chart: { height: 42, flexDirection: 'row', gap: 4, alignItems: 'flex-end' }, column: { flex: 1, height: 42, justifyContent: 'flex-end' }, axis: { color: '#7D8796', fontSize: 8, marginTop: 5 }, progressGroup: { marginTop: 12 }, track: { height: 5, borderRadius: 3, overflow: 'hidden', backgroundColor: '#FFFFFF12', marginTop: 6 }, fill: { height: '100%', borderRadius: 3 }, metrics: { flexDirection: 'row', gap: 7, marginTop: 16 }, metric: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF09', borderRadius: 14, paddingVertical: 14 }, metricValue: { color: '#FFF', fontSize: 15, fontWeight: '800' }, metricLabel: { color: '#7D8796', fontSize: 8, marginTop: 5, letterSpacing: .4 }, section: { color: '#7D8796', fontSize: 11, letterSpacing: 1.5, marginTop: 21 }, private: { color: '#7D8796', fontSize: 10, textAlign: 'center', marginTop: 20 }, error: { color: '#FF969D', fontSize: 13, paddingVertical: 24 }
});
