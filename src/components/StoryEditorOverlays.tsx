import { useRef, useState, type ReactNode } from 'react';
import { Platform, Text, View, type GestureResponderEvent, type TextStyle } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';
import type { StoryEditorData } from '../utils/storyEditor';
import type { StoryText } from '../utils/storyEditor';

export function storyTextAppearance(item: StoryText): TextStyle {
  const background = item.backgroundMode ?? (item.style === 2 ? 1 : 0);
  return {
    color: background === 1 ? item.color === '#0A0C0F' ? '#FFFFFF' : '#0A0C0F' : item.style === 5 ? '#FFFFFF' : item.color,
    backgroundColor: background === 1 ? item.color : background === 2 ? `${item.color}66` : 'transparent',
    paddingHorizontal: background ? 13 : 0, paddingVertical: background ? 6 : 0, borderRadius: background ? 12 : 0,
    fontWeight: item.style === 1 || item.style === 2 ? '800' : '600',
    fontFamily: item.style === 3 ? Platform.OS === 'ios' ? 'Georgia' : 'serif' : item.style === 4 ? Platform.OS === 'ios' ? 'Menlo' : 'monospace' : undefined,
    fontStyle: item.style === 3 ? 'italic' : 'normal', textAlign: item.align || 'center',
    textShadowColor: background ? 'transparent' : item.style === 5 ? item.color : 'rgba(0,0,0,.55)',
    textShadowRadius: background ? 0 : item.style === 5 ? 16 : 7, textShadowOffset: { width: 0, height: item.style === 5 ? 0 : 2 },
  };
}

export function StorySticker({ x, y, scale = 1, rotation = 0, editable, width, height, onMove, onPress, onDelete, children }: { x: number; y: number; scale?: number; rotation?: number; editable?: boolean; width: number; height: number; onMove?: (x: number, y: number, scale: number, rotation: number) => void; onPress?: () => void; onDelete?: () => void; children: ReactNode }) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [deleteArmed, setDeleteArmed] = useState(false);
  const origin = useRef({ x: 0, y: 0, px: 0, py: 0, scale: 1, rotation: 0, angle: 0, distance: 0, moved: false, deleteArmed: false });
  const angle = (event: GestureResponderEvent) => { const t = event.nativeEvent.touches; return t.length > 1 ? Math.atan2(t[1].pageY - t[0].pageY, t[1].pageX - t[0].pageX) * 180 / Math.PI : 0; };
  const distance = (event: GestureResponderEvent) => { const t = event.nativeEvent.touches; return t.length > 1 ? Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY) : 0; };
  return <View onLayout={event => setSize(event.nativeEvent.layout)} onStartShouldSetResponder={() => Boolean(editable || onPress)} onMoveShouldSetResponder={() => Boolean(editable)} onResponderGrant={event => { origin.current = { x, y, px: event.nativeEvent.pageX, py: event.nativeEvent.pageY, scale, rotation, angle: angle(event), distance: distance(event), moved: false, deleteArmed: false }; }} onResponderMove={event => {
    if (!editable) return;
    const o = origin.current, d = distance(event);
    if (d && !o.distance) { o.distance = d; o.angle = angle(event); return; }
    const dx = event.nativeEvent.pageX - o.px, dy = event.nativeEvent.pageY - o.py;
    if (Math.abs(dx) + Math.abs(dy) > 5 || d) o.moved = true;
    o.deleteArmed = Boolean(onDelete && o.y + dy / height * 100 > 90); setDeleteArmed(o.deleteArmed);
    onMove?.(Math.max(-5, Math.min(105, o.x + dx / width * 100)), Math.max(-2, Math.min(102, o.y + dy / height * 100)), d && o.distance ? Math.max(.4, Math.min(3.43, o.scale * d / o.distance)) : o.scale, d ? Math.max(-180, Math.min(180, o.rotation + angle(event) - o.angle)) : o.rotation);
  }} onResponderRelease={() => { if (origin.current.deleteArmed) onDelete?.(); else if (!origin.current.moved) onPress?.(); setDeleteArmed(false); }} onResponderTerminate={() => setDeleteArmed(false)} style={{ position: 'absolute', left: `${x}%`, top: `${y}%`, maxWidth: '85%', opacity: deleteArmed ? .4 : 1, transform: [{ translateX: -size.width / 2 }, { translateY: -size.height / 2 }, { scale }, { rotate: `${rotation}deg` }] }}>{children}{deleteArmed ? <Text style={{ color: '#F17878', fontSize: 10, textAlign: 'center' }}>Release to delete</Text> : null}</View>;
}

export function StoryEditorOverlays({ data, width, height }: { data: StoryEditorData; width: number; height: number }) {
  return <View pointerEvents="none" style={{ position: 'absolute', inset: 0 }}>
    {data.drawing?.length ? <Svg width="100%" height="100%" viewBox="0 0 100 177.777" preserveAspectRatio="none">{data.drawing.map(stroke => <Polyline key={stroke.id} points={stroke.points.map(p => `${p.x},${p.y}`).join(' ')} fill="none" stroke={stroke.color} strokeWidth={stroke.size} strokeLinecap="round" strokeLinejoin="round" />)}</Svg> : null}
    {data.textOverlays?.map(item => <StorySticker key={item.id} x={item.x} y={item.y} rotation={item.rotation || 0} width={width} height={height}><Text style={[storyTextAppearance(item), { fontSize: item.fontSize * width / 375 }]}>{item.text}</Text></StorySticker>)}
    {data.mentions?.map(item => <StorySticker key={item.userId} x={item.x} y={item.y} scale={item.scale} rotation={item.rotation || 0} width={width} height={height}><Text style={{ color: item.st === 1 ? '#0A0C0F' : '#FFF', backgroundColor: item.st === 1 ? '#FFF' : 'transparent', padding: 8, borderRadius: 10, fontWeight: '700' }}>@{item.username}</Text></StorySticker>)}
  </View>;
}
