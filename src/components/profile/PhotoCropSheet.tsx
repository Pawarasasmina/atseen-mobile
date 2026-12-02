import { useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Image, Modal, PanResponder, Pressable, StyleSheet, Text, View, useWindowDimensions, type GestureResponderEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef, releaseCapture } from 'react-native-view-shot';
import { api } from '../../services/api';
import type { ProfilePhoto } from '../../types';
import { colors } from '../../theme';
import { movePhotoCrop, type PhotoCrop } from '../../utils/profilePhotos';

type Selection = { uri: string; width: number; height: number };
export function PhotoCropSheet({ selection, onClose, onAdded }: { selection: Selection; onClose: () => void; onAdded: (photo: ProfilePhoto) => void }) {
  const { width, height } = useWindowDimensions(), insets = useSafeAreaInsets();
  const frameWidth = Math.min(width - 40, (height - insets.top - insets.bottom - 200) * .8), frameHeight = frameWidth * 1.25;
  const [crop, setCrop] = useState<PhotoCrop>({ x: 0, y: 0, scale: 1 }), [dragging, setDragging] = useState(false), [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false), [progress, setProgress] = useState<number | null>(null), [error, setError] = useState('');
  const frame = useRef<ComponentRef<typeof View>>(null), capture = useRef<ComponentRef<typeof View>>(null), current = useRef(crop), locked = useRef(false), lastTap = useRef(0);
  const origin = useRef({ count: 0, x: 0, y: 0, distance: 0, crop, centerX: 0, centerY: 0 });
  const moved = useRef(false);
  const update = (value: PhotoCrop) => { current.current = value; setCrop(value); };
  const points = (event: GestureResponderEvent) => {
    const touches = event.nativeEvent.touches, first = touches[0], second = touches[1];
    return { count: touches.length, x: second ? (first.pageX + second.pageX) / 2 : first?.pageX || 0, y: second ? (first.pageY + second.pageY) / 2 : first?.pageY || 0, distance: second ? Math.hypot(first.pageX - second.pageX, first.pageY - second.pageY) : 0 };
  };
  const start = (event: GestureResponderEvent) => {
    if (locked.current) return;
    const point = points(event); origin.current = { ...origin.current, ...point, crop: current.current }; setDragging(true);
  };
  const pan = PanResponder.create({
    onStartShouldSetPanResponder: () => !locked.current,
    onMoveShouldSetPanResponder: () => !locked.current,
    onPanResponderGrant: event => { moved.current = false; start(event); },
    onPanResponderMove: event => {
      if (locked.current) return;
      const point = points(event), base = origin.current;
      if (point.count !== base.count) { start(event); return; }
      const dx = point.x - base.x, dy = point.y - base.y;
      if (Math.hypot(dx, dy) > 3 || point.count > 1) moved.current = true;
      const next = movePhotoCrop(base.crop, base.distance ? point.distance / base.distance : 1, dx, dy, base.x - base.centerX, base.y - base.centerY);
      update({ ...next, x: Math.abs(next.x) < frameWidth * .02 ? 0 : next.x, y: Math.abs(next.y) < frameHeight * .02 ? 0 : next.y });
    },
    onPanResponderRelease: () => { setDragging(false); if (!moved.current) { const now = Date.now(); if (now - lastTap.current < 280) update({ x: 0, y: 0, scale: current.current.scale === 1 ? .6 : 1 }); lastTap.current = now; } },
    onPanResponderTerminate: () => setDragging(false),
    onPanResponderTerminationRequest: () => false,
  });
  const fit = Math.max(frameWidth / selection.width, frameHeight / selection.height), baseWidth = selection.width * fit, baseHeight = selection.height * fit;
  const save = async () => {
    if (locked.current || !ready) return;
    locked.current = true; setBusy(true); setError(''); setDragging(false); setProgress(null);
    let uri = '';
    try {
      uri = await captureRef(capture, { format: 'jpg', quality: .9, result: 'tmpfile', width: 1080, height: 1350 });
      const result = await api.uploadProfileMedia({ uri, name: 'profile-photo.jpg', type: 'image/jpeg' }, setProgress);
      onAdded(result.media); onClose();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not add your photo. Please try again.'); }
    finally { if (uri) releaseCapture(uri); locked.current = false; setBusy(false); }
  };
  const close = () => { if (!locked.current) onClose(); };
  return <Modal transparent animationType="slide" statusBarTranslucent onRequestClose={close}><View style={s.layer}><Pressable accessibilityLabel="Cancel photo upload" onPress={close} style={s.scrim} /><View accessibilityViewIsModal style={[s.sheet, { paddingBottom: Math.max(22, insets.bottom + 12), maxHeight: height - insets.top - 12 }]}><View style={s.handle} /><Text style={s.title}>Photo · 4:5</Text><Text style={s.help}>Move it with your fingers in any direction · two fingers to zoom</Text>
    <View ref={frame} onLayout={() => frame.current?.measureInWindow((x, y, w, h) => { origin.current.centerX = x + w / 2; origin.current.centerY = y + h / 2; })} accessibilityLabel="Reposition photo; drag or pinch to zoom" style={[s.frame, { width: frameWidth, height: frameHeight }]} {...pan.panHandlers}>
      <View ref={capture} collapsable={false} style={StyleSheet.absoluteFill}><Image source={{ uri: selection.uri }} blurRadius={24} style={StyleSheet.absoluteFill} resizeMode="cover" /><View style={s.darken} /><Image source={{ uri: selection.uri }} onLoad={() => setReady(true)} onError={() => { setReady(false); setError('Could not open this photo. Please choose another.'); }} resizeMode="stretch" style={{ position: 'absolute', width: baseWidth * crop.scale, height: baseHeight * crop.scale, left: (frameWidth - baseWidth * crop.scale) / 2 + crop.x, top: (frameHeight - baseHeight * crop.scale) / 2 + crop.y }} /></View>
      {dragging ? <View pointerEvents="none" style={StyleSheet.absoluteFill}>{[1 / 3, 2 / 3].map(value => <View key={value}><View style={[s.line, { top: frameHeight * value, width: frameWidth, height: 1 }]} /><View style={[s.line, { left: frameWidth * value, width: 1, height: frameHeight }]} /></View>)}</View> : null}
    </View>{error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
    <Pressable accessibilityRole="button" disabled={!ready || busy} onPress={() => void save()} style={[s.done, (!ready || busy) && { opacity: .6 }]}>{busy ? <View style={s.progress}><ActivityIndicator size="small" color="#0A0C0F" /><Text style={s.doneText}>{progress === null ? 'Preparing…' : `Uploading ${progress}%`}</Text></View> : <Text style={s.doneText}>Done</Text>}</Pressable><Pressable accessibilityRole="button" disabled={busy} onPress={close} style={s.cancel}><Text style={s.cancelText}>Cancel</Text></Pressable>
  </View></View></Modal>;
}
const s = StyleSheet.create({ layer: { flex: 1, justifyContent: 'flex-end' }, scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,.65)' }, sheet: { backgroundColor: '#0C1014', borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 20 }, handle: { width: 32, height: 4, borderRadius: 3, backgroundColor: 'rgba(255,255,255,.3)', alignSelf: 'center', marginTop: 12, marginBottom: 20 }, title: { color: '#fff', fontSize: 14, fontWeight: '700' }, help: { color: colors.faint, fontSize: 11, lineHeight: 16, marginTop: 5, marginBottom: 10 }, frame: { alignSelf: 'center', borderRadius: 14, overflow: 'hidden', backgroundColor: '#000' }, darken: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,.45)' }, line: { position: 'absolute', backgroundColor: 'rgba(255,255,255,.4)' }, done: { minHeight: 44, borderRadius: 14, backgroundColor: colors.blue, marginTop: 14, alignItems: 'center', justifyContent: 'center' }, doneText: { color: '#0A0C0F', fontSize: 13, fontWeight: '700' }, cancel: { minHeight: 36, alignItems: 'center', justifyContent: 'center', marginTop: 6 }, cancelText: { color: colors.faint, fontSize: 12 }, error: { color: colors.danger, fontSize: 12, lineHeight: 17, paddingVertical: 8 }, progress: { flexDirection: 'row', gap: 8, alignItems: 'center' } });
