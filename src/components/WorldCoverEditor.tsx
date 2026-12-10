import { VideoCoverTrimSelector } from './VideoCoverTrimSelector';
import type { CoverTrim } from '../utils/videoCoverTrim';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Image, Modal, PanResponder, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { VideoView, useVideoPlayer } from 'expo-video';
import { coverGeometry, coverTouchPoint, moveCoverGesture, type CoverCrop, type CoverPosition } from '../utils/worldCoverCrop';
import type { PickedUpload } from '../services/api';

export type WorldCoverUpload = PickedUpload & { type: string; width: number; height: number; duration?: number; trim?: CoverTrim; crop?: CoverCrop };

function CoverVideo({ uri, trim, onReady, onError }: { uri: string; trim?: CoverTrim; onReady?: () => void; onError?: () => void }) {
  const player = useVideoPlayer(uri, value => { value.muted = true; value.loop = true; value.timeUpdateEventInterval = .1; value.play(); });
  const callbacks = useRef({ onReady, onError, trim }); callbacks.current = { onReady, onError, trim };
  useEffect(() => {
    const subscription = player.addListener('statusChange', ({ status }) => { if (status === 'readyToPlay') callbacks.current.onReady?.(); if (status === 'error') callbacks.current.onError?.(); });
    if (player.status === 'readyToPlay') callbacks.current.onReady?.();
    return () => subscription.remove();
  }, [player]);
  useEffect(() => { if (trim && player.status === 'readyToPlay') player.currentTime = trim.start; }, [player, trim?.start, trim?.end]);
  useEffect(() => {
    const listener = player.addListener('timeUpdate', ({ currentTime }) => { const range = callbacks.current.trim; if (range && (currentTime >= range.end || currentTime < range.start - .15)) player.currentTime = range.start; });
    const ready = player.addListener('statusChange', ({ status }) => { if (status === 'readyToPlay' && callbacks.current.trim) player.currentTime = callbacks.current.trim.start; });
    return () => { listener.remove(); ready.remove(); };
  }, [player]);
  return <VideoView pointerEvents="none" player={player} nativeControls={false} contentFit="fill" surfaceType="textureView" style={StyleSheet.absoluteFill} />;
}

export function WorldCoverPreview({ uri, video, crop, trim }: { uri: string; video: boolean; crop?: CoverCrop; trim?: CoverTrim }) {
  const [width, setWidth] = useState(0);
  const height = width * 9 / 16;
  return <View pointerEvents="none" onLayout={event => setWidth(event.nativeEvent.layout.width)} style={s.preview}>
    <View style={crop && width ? { position: 'absolute', width: width / crop.width, height: height / crop.height, left: -crop.x * width / crop.width, top: -crop.y * height / crop.height } : StyleSheet.absoluteFill}>
      {video ? <CoverVideo uri={uri} trim={trim} /> : <Image source={{ uri }} resizeMode="cover" style={StyleSheet.absoluteFill} />}
    </View>
  </View>;
}

export function WorldCoverEditor({ selection, onClose, onSave }: { selection: WorldCoverUpload; onClose: () => void; onSave: (file: WorldCoverUpload) => Promise<void> }) {
  const { width } = useWindowDimensions();
  const frameWidth = Math.min(width - 40, 560), frameHeight = frameWidth * 9 / 16;
  const [trim, setTrim] = useState<CoverTrim>(selection.trim || { start: 0, end: Math.min(30, (selection.duration || 0) / 1000) });
  const [position, setPosition] = useState<CoverPosition>({ x: 0, y: 0, scale: 1 });
  const [ready, setReady] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const locked = useRef(false), current = useRef(position);
  const frame = useRef<ComponentRef<typeof View>>(null), center = useRef({ x: 0, y: 0 });
  const start = useRef({ point: coverTouchPoint([]), position });
  const [adjusting, setAdjusting] = useState(false);
  const update = (next: CoverPosition) => { const value = coverGeometry(selection.width, selection.height, frameWidth, next).position; current.current = value; setPosition(value); };
  const gesture = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => !locked.current,
    onMoveShouldSetPanResponder: () => !locked.current,
    onPanResponderGrant: event => {
      const { pageX, pageY, locationX, locationY } = event.nativeEvent;
      if ([pageX, pageY, locationX, locationY].every(Number.isFinite)) center.current = { x: pageX - locationX + frameWidth / 2, y: pageY - locationY + frameWidth * 9 / 32 };
      start.current = { position: current.current, point: coverTouchPoint(event.nativeEvent.touches) }; setAdjusting(true);
    },
    onPanResponderStart: event => { start.current = { position: current.current, point: coverTouchPoint(event.nativeEvent.touches) }; },
    onPanResponderEnd: event => { start.current = { position: current.current, point: coverTouchPoint(event.nativeEvent.touches) }; },
    onPanResponderMove: event => {
      if (locked.current) return;
      const point = coverTouchPoint(event.nativeEvent.touches);
      if (!point.count) return;
      if (point.count !== start.current.point.count) { start.current = { position: current.current, point }; return; }
      const next = moveCoverGesture(start.current.position, start.current.point, point, center.current);
      const value = coverGeometry(selection.width, selection.height, frameWidth, next).position;
      current.current = value; start.current = { position: value, point }; setPosition(value);
    },
    onPanResponderRelease: () => setAdjusting(false),
    onPanResponderTerminate: () => setAdjusting(false),
    onPanResponderTerminationRequest: () => false,
    onShouldBlockNativeResponder: () => true,
  }), [frameWidth, selection.width, selection.height]);
  const geometry = coverGeometry(selection.width, selection.height, frameWidth, position);
  const save = async () => {
    if (!ready || locked.current) return;
    locked.current = true; setBusy(true); setError('');
    try { await onSave({ ...selection, ...(selection.type.startsWith('video/') ? { trim } : {}), crop: coverGeometry(selection.width, selection.height, frameWidth, current.current).crop }); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not save this cover. Please retry.'); }
    finally { locked.current = false; setBusy(false); }
  };
  const close = () => { if (!locked.current) onClose(); };
  return <Modal animationType="slide" presentationStyle="fullScreen" onRequestClose={close}><SafeAreaProvider><SafeAreaView style={s.safe}><ScrollView scrollEnabled={!adjusting && !busy} contentContainerStyle={{ paddingBottom: 24 }}>
    <View style={s.header}><Pressable accessibilityRole="button" disabled={busy} onPress={close}><Text style={s.link}>Cancel</Text></Pressable><Text style={s.title}>Crop World cover</Text><Pressable accessibilityRole="button" disabled={busy} onPress={() => update({ x: 0, y: 0, scale: 1 })}><Text style={s.link}>Reset</Text></Pressable></View>
    <Text style={s.help}>16:9 · Output 1280 × 720 px</Text><Text style={s.help}>Original {selection.width} × {selection.height} px{selection.duration ? ` · ${(selection.duration / 1000).toFixed(1)}s` : ''}</Text>
    <View ref={frame} onLayout={() => frame.current?.measureInWindow((x, y, w, h) => { center.current = { x: x + w / 2, y: y + h / 2 }; })} accessibilityLabel="Drag cover to reposition; pinch to zoom" style={[s.frame, { width: frameWidth, height: frameHeight }]} {...gesture.panHandlers}>
      <View pointerEvents="none" style={{ position: 'absolute', width: geometry.width, height: geometry.height, left: (frameWidth - geometry.width) / 2 + position.x, top: (frameHeight - geometry.height) / 2 + position.y }}>
        {selection.type.startsWith('video/') ? <CoverVideo uri={selection.uri} trim={trim} onReady={() => setReady(true)} onError={() => { setReady(false); setError('Could not open this video. Choose another file.'); }} /> : <Image source={{ uri: selection.uri }} resizeMode="stretch" onLoad={() => setReady(true)} onError={() => { setReady(false); setError('Could not open this image. Choose another file.'); }} style={StyleSheet.absoluteFill} />}
      </View>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>{[1 / 3, 2 / 3].map(value => <View key={value}><View style={[s.grid, { top: frameHeight * value, width: frameWidth, height: 1 }]} /><View style={[s.grid, { left: frameWidth * value, width: 1, height: frameHeight }]} /></View>)}</View>
    </View>
    <Text style={s.help}>Drag to position · pinch to zoom · this frame is saved</Text><Text style={s.help}>Visible source: {Math.round(selection.width * geometry.crop.width)} × {Math.round(selection.height * geometry.crop.height)} px</Text>
    <View accessible accessibilityRole="adjustable" accessibilityLabel="Cover zoom" accessibilityValue={{ min: 100, max: 400, now: Math.round(position.scale * 100), text: position.scale.toFixed(2) + ' times' }} accessibilityActions={[{ name: 'increment', label: 'Zoom in' }, { name: 'decrement', label: 'Zoom out' }]} onAccessibilityAction={event => { if (!locked.current && ['increment', 'decrement'].includes(event.nativeEvent.actionName)) update({ ...current.current, scale: current.current.scale + (event.nativeEvent.actionName === 'increment' ? .25 : -.25) }); }} style={s.zoom}><Text style={s.title}>{position.scale.toFixed(2)}×</Text></View>
    {selection.type.startsWith('video/') && selection.duration ? <VideoCoverTrimSelector duration={selection.duration / 1000} value={trim} disabled={busy} onChange={setTrim} /> : null}
    {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
    <Pressable accessibilityRole="button" disabled={!ready || busy} onPress={() => void save()} style={[s.save, (!ready || busy) && { opacity: .5 }]}>{busy ? <ActivityIndicator color="#0A0C0F" /> : <Text style={s.saveText}>Use cover</Text>}</Pressable>
  </ScrollView></SafeAreaView></SafeAreaProvider></Modal>;
}
const s = StyleSheet.create({ safe: { flex: 1, backgroundColor: '#0A0D10', paddingHorizontal: 20 }, header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 20 }, title: { color: '#FFF', fontSize: 16, fontWeight: '700' }, link: { color: '#9CCBFF', fontSize: 16, padding: 8 }, help: { color: '#A0A8B3', fontSize: 12, textAlign: 'center', marginVertical: 7 }, frame: { alignSelf: 'center', overflow: 'hidden', backgroundColor: '#000', marginVertical: 20 }, preview: { ...StyleSheet.absoluteFill, overflow: 'hidden' }, grid: { position: 'absolute', backgroundColor: '#FFFFFF55' }, zoom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 32, marginTop: 14 }, save: { minHeight: 48, backgroundColor: '#9CCBFF', borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 20 }, saveText: { color: '#0A0C0F', fontSize: 15, fontWeight: '700' }, error: { color: '#FF969D', textAlign: 'center', marginTop: 10 } });
