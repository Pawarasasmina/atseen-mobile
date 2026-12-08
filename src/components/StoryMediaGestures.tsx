import { useRef } from 'react';
import { View, type GestureResponderEvent } from 'react-native';

export type StoryMediaTransform = { scale: number; x: number; y: number };
export function StoryMediaGestures({ transform, width, height, hasMedia, fillScale, onChange, onTap }: { transform: StoryMediaTransform; width: number; height: number; hasMedia: boolean; fillScale: number; onChange: (value: StoryMediaTransform) => void; onTap: (x: number, y: number) => void }) {
  const gesture = useRef({ ...transform, px: 0, py: 0, distance: 0, moved: false }), lastTap = useRef(0);
  const distance = (event: GestureResponderEvent) => { const t = event.nativeEvent.touches; return t.length > 1 ? Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY) : 0; };
  return <View accessibilityLabel={hasMedia ? 'Adjust story media: drag to move, pinch to resize, double tap to fill' : 'Tap to write story text'} style={{ position: 'absolute', inset: 0 }} onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true}
    onResponderGrant={event => { gesture.current = { ...transform, px: event.nativeEvent.pageX, py: event.nativeEvent.pageY, distance: distance(event), moved: false }; }}
    onResponderMove={event => {
      if (!hasMedia) return;
      const g = gesture.current, d = distance(event), dx = event.nativeEvent.pageX - g.px, dy = event.nativeEvent.pageY - g.py;
      if (d && !g.distance) { g.distance = d; return; }
      if (Math.abs(dx) + Math.abs(dy) > 5 || d) g.moved = true;
      if (!g.moved) return;
      onChange({ scale: d && g.distance ? Math.max(.4, Math.min(4, g.scale * d / g.distance)) : g.scale, x: Math.max(-35, Math.min(35, g.x + dx / width * 100)), y: Math.max(-35, Math.min(35, g.y + dy / height * 100)) });
    }}
    onResponderRelease={event => {
      if (gesture.current.moved) return;
      if (!hasMedia) { onTap(event.nativeEvent.locationX / width * 100, event.nativeEvent.locationY / height * 100); return; }
      if (Date.now() - lastTap.current < 300) { onChange({ scale: Math.abs(transform.scale - 1) < .06 ? Math.min(4, fillScale) : 1, x: 0, y: 0 }); lastTap.current = 0; }
      else lastTap.current = Date.now();
    }} />;
}
