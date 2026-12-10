import { useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import { adjustCoverTrim, trimTime, type CoverTrim } from '../utils/videoCoverTrim';

export function VideoCoverTrimSelector({ duration, value, disabled, onChange }: { duration: number; value: CoverTrim; disabled: boolean; onChange: (value: CoverTrim) => void }) {
  const [width, setWidth] = useState(1);
  const latest = useRef({ value, disabled, width }); latest.current = { value, disabled, width };
  const start = useRef({ trim: value, x: 0, mode: 'move' as 'start' | 'end' | 'move' });
  const gesture = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => !latest.current.disabled,
    onMoveShouldSetPanResponder: () => !latest.current.disabled,
    onPanResponderGrant: event => {
      const { value: trim, width: w } = latest.current;
      const x = event.nativeEvent.locationX, left = trim.start / duration * w, right = trim.end / duration * w;
      let mode: 'start' | 'end' | 'move' = Math.abs(x - left) < 22 ? 'start' : Math.abs(x - right) < 22 ? 'end' : 'move';
      let next = trim;
      if (mode === 'move' && (x < left || x > right)) { next = adjustCoverTrim(duration, trim, 'move', x / w * duration - (trim.end - trim.start) / 2); onChange(next); }
      start.current = { trim: next, x: event.nativeEvent.pageX, mode };
    },
    onPanResponderMove: event => {
      if (latest.current.disabled) return;
      const delta = (event.nativeEvent.pageX - start.current.x) / latest.current.width * duration, { mode, trim } = start.current;
      onChange(adjustCoverTrim(duration, trim, mode, (mode === 'end' ? trim.end : trim.start) + delta));
    },
    onPanResponderTerminationRequest: () => false,
    onShouldBlockNativeResponder: () => true,
  }), [duration, onChange]);
  const left = value.start / duration * 100, selectedWidth = (value.end - value.start) / duration * 100;
  return <View style={s.wrap}>
    <Text style={s.title}>Choose video segment · up to 30 seconds</Text>
    <View accessibilityLabel="Video timeline: drag the ends to trim, or drag the selection to move it" onLayout={event => setWidth(event.nativeEvent.layout.width)} style={s.track} {...gesture.panHandlers}>
      <View pointerEvents="none" style={[s.selection, { left: `${left}%`, width: `${selectedWidth}%` }]}><View style={s.handle} /><View style={s.handle} /></View>
    </View>
    <View style={s.row}>{(['start', 'end'] as const).map(mode => <View key={mode} accessible accessibilityRole="adjustable" accessibilityLabel={`Clip ${mode}`} accessibilityValue={{ text: trimTime(value[mode]) }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={event => { if (!disabled) onChange(adjustCoverTrim(duration, value, mode, value[mode] + (event.nativeEvent.actionName === 'increment' ? .5 : -.5))); }}><Text style={s.time}>{mode === 'start' ? 'From' : 'To'} {trimTime(value[mode])}</Text></View>)}</View>
    <Text style={s.help}>{(value.end - value.start).toFixed(1)}s selected · tap the timeline to jump</Text>
    <View style={s.row}><Pressable accessibilityRole="button" disabled={disabled} onPress={() => onChange(adjustCoverTrim(duration, value, 'move', value.start - 5))}><Text style={s.link}>‹ Previous 5s</Text></Pressable><Pressable accessibilityRole="button" disabled={disabled} onPress={() => onChange(adjustCoverTrim(duration, value, 'move', value.start + 5))}><Text style={s.link}>Next 5s ›</Text></Pressable></View>
  </View>;
}
const s = StyleSheet.create({ wrap: { marginTop: 12 }, title: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' }, track: { height: 48, backgroundColor: '#202B38', marginTop: 12, borderRadius: 8 }, selection: { position: 'absolute', height: 48, borderColor: '#9CCBFF', borderWidth: 3, backgroundColor: '#9CCBFF33', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, handle: { width: 4, height: 22, borderRadius: 2, backgroundColor: '#FFFFFF' }, row: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }, time: { color: '#FFFFFF', fontSize: 12 }, help: { color: '#A0A8B3', fontSize: 11, textAlign: 'center', marginTop: 8 }, link: { color: '#9CCBFF', paddingVertical: 8, fontSize: 12 } });
