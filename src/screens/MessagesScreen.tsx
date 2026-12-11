import { useNativeNavigation } from '../components/NativeNavigation';
import { useVisibleItemIds } from '../components/useVisibleItemIds';
import { DeferredMount } from '../components/DeferredMount';
import { EmojiReactionButton, EmojiReactionPicker } from '../components/EmojiReactionButton';
import { SeenEye } from '../components/SeenEye';
import { HintAnchor } from '../components/FirstTimeHints';
import { CoinIcon } from '../components/CoinIcon';
import { MemberBadges } from '../components/MemberBadges';
import { useScreenActive } from '../components/RetainedTabs';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentProps, ReactElement } from 'react';
import { ActivityIndicator, Alert, DeviceEventEmitter, FlatList, Image, KeyboardAvoidingView, Modal as NativeModal, Platform, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import DateTimePicker from '@react-native-community/datetimepicker';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import * as ImagePicker from 'expo-image-picker';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { CameraView, useCameraPermissions, useMicrophonePermissions } from 'expo-camera';
import { VideoView, useVideoPlayer } from 'expo-video';
import * as Clipboard from 'expo-clipboard';
import { Avatar } from '../components/Avatar';
import { BottomNav } from '../components/BottomNav';
import { DirectAccessSettingsScreen } from '../components/DirectAccessSettingsScreen';
import { SeenActivitySheet } from '../components/SeenActivitySheet';
import { DirectAccessOfferScreen } from '../components/DirectAccessOfferScreen';
import { CoinAmount } from '../components/CoinAmount';
import { GiftArt } from '../components/GiftArt';
import { UniversalReportSheet } from '../components/UniversalReportSheet';
type CompatibleModalProps = Omit<ComponentProps<typeof NativeModal>, 'onRequestClose'> & { onRequestClose?: () => boolean | void };
const Modal = NativeModal as unknown as (props: CompatibleModalProps) => ReactElement;
import { UniversalGiftPicker } from '../components/UniversalGiftPicker';
import { ScreenState, SkeletonRows } from '../components/ScreenState';
import { api, resolveMediaUrl, type PaidCall } from '../services/api';
import { TicketChatCard } from '../components/profile/TicketChatCard';
import { memberTicketData } from '../utils/memberTicket';
import { getMessageSocket } from '../services/messageSocket';
import { clearReadReceipts } from '../utils/privacyPresentation';
import { colors } from '../theme';
import { newClientMessageId, relativeTime, userName } from '../utils/format';
import type { ChatGift, Conversation, DirectAccessWindow, MainTab, Message, MessageGroup, Session, User } from '../types';

type InboxTab = 'all' | 'groups' | 'requests' | 'direct';
type InboxFilter = 'all' | 'unread' | 'unanswered' | 'verified' | 'story' | 'members' | 'experience' | 'dream';

const INBOX_FILTERS: { id: InboxFilter; icon: keyof typeof Ionicons.glyphMap; label: string; subtitle?: string; creatorOnly?: boolean }[] = [
  { id: 'all', icon: 'file-tray-outline', label: 'All' },
  { id: 'unread', icon: 'ellipse-outline', label: 'Unread' },
  { id: 'unanswered', icon: 'chatbubble-outline', label: 'Unanswered' },
  { id: 'verified', icon: 'shield-checkmark-outline', label: 'Verified' },
  { id: 'story', icon: 'eye-outline', label: 'Story replies' },
  { id: 'members', icon: 'people-outline', label: 'My World members', subtitle: 'they pay monthly', creatorOnly: true },
  { id: 'experience', icon: 'lock-open-outline', label: 'Unlocked my experience', subtitle: 'one-time buyers', creatorOnly: true },
  { id: 'dream', icon: 'star-outline', label: 'Dream keepers', subtitle: 'they backed your dream', creatorOnly: true },
];

const MAX_VOICE_SECONDS = 60;
const sameReaction = (left?: string | null, right?: string | null) => String(left || '').replace(/[\uFE0E\uFE0F]/g, '') === String(right || '').replace(/[\uFE0E\uFE0F]/g, '');
const conversationMessageCache = new Map<string, Message[]>();

function WallEyeReaction({ size = 24 }: { size?: number }) {
  return <Svg aria-hidden height={size * 0.64} viewBox="0 0 64 40" width={size}><Path d="M2 20C14 3 50 3 62 20C50 37 14 37 2 20Z" fill={colors.text} /><Circle cx={32} cy={20} fill={colors.bg} r={8.5} /></Svg>;
}

function MessageReactionGlyph({ emoji, size, textStyle }: { emoji: string; size: number; textStyle: object }) {
  return sameReaction(emoji, '👁') ? <WallEyeReaction size={size} /> : <Text style={textStyle}>{emoji}</Text>;
}

function conversationCacheKey(userId: string, directAccessWindowId?: string | null) {
  return `${userId}:${directAccessWindowId || 'standard'}`;
}

function cacheConversationMessages(key: string, messages: Message[]) {
  conversationMessageCache.delete(key);
  conversationMessageCache.set(key, messages);
  if (conversationMessageCache.size > 50) conversationMessageCache.delete(conversationMessageCache.keys().next().value as string);
}

function clock(seconds = 0) {
  const rounded = Math.max(0, Math.floor(seconds));
  return `${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, '0')}`;
}

function uploadName(uri: string, fallback: string, extension: string) {
  const raw = uri.split('/').pop()?.split('?')[0] || '';
  return /\.[a-z0-9]+$/i.test(raw) ? raw : `${fallback}-${Date.now()}.${extension}`;
}

function videoMime(asset: ImagePicker.ImagePickerAsset) {
  const name = asset.fileName || asset.uri;
  return asset.mimeType || (/\.(mov)$/i.test(name) ? 'video/quicktime' : /\.(webm)$/i.test(name) ? 'video/webm' : 'video/mp4');
}

function imageMime(asset: ImagePicker.ImagePickerAsset) {
  const name = asset.fileName || asset.uri;
  return asset.mimeType || (/\.png$/i.test(name) ? 'image/png' : /\.webp$/i.test(name) ? 'image/webp' : 'image/jpeg');
}

function audioMime(uri: string) {
  return /\.(webm)$/i.test(uri) ? 'audio/webm' : /\.(ogg)$/i.test(uri) ? 'audio/ogg' : /\.(wav)$/i.test(uri) ? 'audio/wav' : 'audio/mp4';
}

function preview(message?: Message) {
  if (!message) return 'No messages yet.';
  if (message.deletedAt || message.deletedForEveryone) return 'This message was deleted';
  if (message.locked) return 'Disappearing message';
  if (message.sharedContent) return message.sharedContent.previewText || message.sharedContent.title || 'Shared content';
  if (message.mediaType === 'image') return 'Image';
  if (message.mediaType === 'audio') return 'Voice message';
  if (message.mediaType === 'video') return 'Video note';
  if (message.mediaType === 'gift') return message.gift?.name ? `Gift: ${message.gift.name}` : 'Gift';
  return message.body || 'Message';
}

function messageClock(value?: string) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const hour = String(hours % 12 || 12).padStart(2, '0');
  return `${hour}:${minutes} ${hours >= 12 ? 'PM' : 'AM'}`;
}

function messageDayKey(value?: string) {
  const date = value ? new Date(value) : new Date(NaN);
  return Number.isNaN(date.getTime()) ? '' : `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function messageDayLabel(value?: string) {
  const date = value ? new Date(value) : new Date(NaN);
  if (Number.isNaN(date.getTime())) return '';
  const today = new Date();
  const startToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const startDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const daysAgo = Math.round((startToday.getTime() - startDate.getTime()) / 86400000);
  if (daysAgo === 0) return 'Today';
  if (daysAgo === 1) return 'Yesterday';
  return date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', ...(date.getFullYear() !== today.getFullYear() ? { year: 'numeric' } : {}) });
}

function MessageDaySeparator({ createdAt }: { createdAt?: string }) {
  return <View style={styles.messageDaySeparator}><Text style={styles.messageDaySeparatorText}>{messageDayLabel(createdAt)}</Text></View>;
}

function daLabel(window?: DirectAccessWindow | null) {
  if (!window) return '';
  if (window.settlementStatus === 'REFUNDED') return 'Refunded';
  if (window.status === 'OPEN') return 'Pending';
  if (window.status === 'ANSWERED' || window.answeredAt) return 'Answered';
  if (window.status === 'EXPIRED') return 'Expired';
  if (window.status === 'CLOSED') return window.settlementStatus === 'CAPTURED' ? 'Answered' : 'Closed';
  return window.status ? window.status.toLowerCase() : '';
}

function otherForWindow(window: DirectAccessWindow, session: Session): User {
  const myId = String(session.user.id || session.user._id || '');
  return String(window.creatorId) === myId ? window.fan || { id: window.fanId } : window.creator || { id: window.creatorId };
}

function decorateConversations(conversations: Conversation[], windows: DirectAccessWindow[], session: Session) {
  const normalRows = conversations.map((item) => ({ ...item, directAccessWindow: null }));
  const directRows = windows.flatMap((window) => {
    const other = otherForWindow(window, session);
    const otherId = String(other.id || other._id || '');
    if (!otherId) return [];
    return [{
      id: otherId,
      participant: other,
      lastMessage: window.latestMessage || { id: window.id, body: window.questionQuote || `Direct Access ${daLabel(window).toLowerCase()}`, createdAt: window.updatedAt || window.createdAt },
      unreadCount: 0,
      status: 'ACTIVE',
      archived: false,
      requestReceived: false,
      directAccessWindow: window,
    } as Conversation];
  });
  return [...normalRows, ...directRows].sort((left, right) => new Date(right.lastMessage?.createdAt || right.directAccessWindow?.updatedAt || 0).getTime() - new Date(left.lastMessage?.createdAt || left.directAccessWindow?.updatedAt || 0).getTime());
}

function VoiceBubble({ audio, mine, active = true }: { audio?: Message['audio']; mine: boolean; active?: boolean }) {
  const screenActive = useScreenActive();
  if (active && screenActive) return <ActiveVoiceBubble audio={audio} mine={mine} />;
  const bars = audio?.waveform?.length ? audio.waveform.slice(0, 24) : [.25, .55, .35, .72, .42, .62, .28, .5, .76, .46, .3, .58];
  return <View style={[styles.mediaPill, mine && styles.mediaPillMine]}><View style={[styles.mediaPlay, mine && styles.mediaPlayMine]}><Ionicons color={mine ? '#FFFFFF' : colors.blue} name="play" size={14} /></View><View style={styles.waveform}>{bars.map((value, index) => <View key={index} style={[styles.waveBar, mine && styles.waveBarMine, { height: Math.max(6, Math.min(24, value * 26)) }]} />)}</View><Text style={[styles.mediaDuration, mine && styles.mediaDurationMine]}>{clock(audio?.duration || 0)}</Text></View>;
}
function VideoBubble({ video, mine, onLongPress, active = true }: { video?: Message['video']; mine: boolean; onLongPress?: () => void; active?: boolean }) {
  const screenActive = useScreenActive();
  if (active && screenActive) return <ActiveVideoBubble video={video} mine={mine} onLongPress={onLongPress} />;
  return <View style={styles.videoCircleBubble}><View style={styles.videoCirclePlay}><Ionicons color="#FFF" name="play" size={25} /></View><View style={styles.videoCircleDuration}><Text style={styles.videoCircleDurationText}>{clock(video?.duration || 0)}</Text></View></View>;
}

function ActiveVoiceBubble({ audio, mine }: { audio?: Message['audio']; mine: boolean }) {
  const source = useMemo(() => audio?.url ? { uri: resolveMediaUrl(audio.url) } : null, [audio?.url]);
  const player = useAudioPlayer(source, { updateInterval: 250 });
  const status = useAudioPlayerStatus(player);
  const bars = audio?.waveform?.length ? audio.waveform.slice(0, 24) : [0.25, 0.55, 0.35, 0.72, 0.42, 0.62, 0.28, 0.5, 0.76, 0.46, 0.3, 0.58];
  const duration = audio?.duration || status.duration || 0;
  const toggle = () => {
    if (!source) return;
    if (status.playing) player.pause();
    else {
      if (status.didJustFinish) player.seekTo(0).catch(() => {});
      player.play();
    }
  };
  return <View style={[styles.mediaPill, mine && styles.mediaPillMine]}>
    <Pressable accessibilityLabel={status.playing ? 'Pause voice message' : 'Play voice message'} disabled={!source} onPress={toggle} style={[styles.mediaPlay, mine && styles.mediaPlayMine]}>
      <Ionicons color={mine ? '#FFFFFF' : colors.blue} name={status.playing ? 'pause' : 'play'} size={14} />
    </Pressable>
    <View style={styles.waveform}>{bars.map((value, index) => <View key={`${index}-${value}`} style={[styles.waveBar, mine && styles.waveBarMine, { height: Math.max(6, Math.min(24, value * 26)) }]} />)}</View>
    <Text style={[styles.mediaDuration, mine && styles.mediaDurationMine]}>{clock(duration)}</Text>
  </View>;
}

function ActiveVideoBubble({ video, mine, onLongPress }: { video?: Message['video']; mine: boolean; onLongPress?: () => void }) {
  const source = useMemo(() => video?.url ? { uri: resolveMediaUrl(video.url) } : null, [video?.url]);
  const player = useVideoPlayer(source, (instance) => { instance.loop = false; });
  const [playing, setPlaying] = useState(false);
  const toggle = () => {
    if (!source) return;
    if (playing) player.pause();
    else {
      if (player.currentTime >= Math.max(0, player.duration - .15)) player.currentTime = 0;
      player.play();
    }
    setPlaying((current) => !current);
  };
  return <Pressable accessibilityLabel={playing ? 'Pause video circle' : 'Play video circle'} delayLongPress={350} onLongPress={onLongPress || (() => DeviceEventEmitter.emit('video-message:longpress', { url: video?.url }))} onPress={toggle} style={styles.videoCircleBubble}>
    <VideoView contentFit="cover" nativeControls={false} player={player} style={styles.videoCircleMedia} surfaceType="textureView" />
    <View style={styles.videoCirclePlay}><Ionicons color="#FFF" name={playing ? 'pause' : 'play'} size={25} /></View>
    <View style={styles.videoCircleDuration}><Text style={styles.videoCircleDurationText}>{clock(video?.duration || 0)}</Text></View>
  </Pressable>;
}

function ReceiptTicks({ read }: { read: boolean }) {
  return <View accessibilityLabel={read ? 'Read' : 'Delivered'} style={styles.receiptTicks}><Text style={[styles.receiptTick, read && { color: colors.blue }]}>✓</Text>{read ? <Text style={[styles.receiptTick, styles.receiptTickSecond, { color: colors.blue }]}>✓</Text> : null}</View>;
}

function VideoCircleRecorder({ busy, onClose, onSend, visible }: { busy: boolean; onClose: () => void; onSend: (asset: ImagePicker.ImagePickerAsset) => Promise<void>; visible: boolean }) {
  const [asset, setAsset] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [playing, setPlaying] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const recordingStartedAt = useRef(0);
  const cameraRef = useRef<CameraView>(null);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [microphonePermission, requestMicrophonePermission] = useMicrophonePermissions();
  const player = useVideoPlayer(asset?.uri ? { uri: asset.uri } : null, (instance) => { instance.loop = true; });
  useEffect(() => {
    if (!visible) { player.pause(); setPlaying(false); setAsset(null); setRecording(false); setRecordingSeconds(0); return; }
    if (!cameraPermission?.granted) void requestCameraPermission();
    if (!microphonePermission?.granted) void requestMicrophonePermission();
  }, [cameraPermission?.granted, microphonePermission?.granted, player, requestCameraPermission, requestMicrophonePermission, visible]);
  useEffect(() => {
    if (!recording) return undefined;
    const timer = setInterval(() => setRecordingSeconds((current) => Math.min(60, current + 1)), 1000);
    return () => clearInterval(timer);
  }, [recording]);
  const record = async () => {
    if (!cameraPermission?.granted || !microphonePermission?.granted) {
      const [cameraResult, microphoneResult] = await Promise.all([requestCameraPermission(), requestMicrophonePermission()]);
      if (!cameraResult.granted || !microphoneResult.granted) return Alert.alert('Camera and microphone needed', 'Allow access to record a video circle.');
    }
    if (!cameraRef.current || recording) return;
    setAsset(null);
    setPlaying(false);
    setRecordingSeconds(0);
    recordingStartedAt.current = Date.now();
    setRecording(true);
    try {
      const result = await cameraRef.current.recordAsync({ maxDuration: 60 });
      if (result?.uri) setAsset({ uri: result.uri, type: 'video', width: 0, height: 0, fileName: uploadName(result.uri, 'video-circle', Platform.OS === 'ios' ? 'mov' : 'mp4'), mimeType: Platform.OS === 'ios' ? 'video/quicktime' : 'video/mp4', duration: Math.max(1000, Date.now() - recordingStartedAt.current) });
    } catch (error) { Alert.alert('Recording failed', error instanceof Error ? error.message : 'Could not record the video circle.'); }
    finally { setRecording(false); }
  };
  const stopRecording = () => { cameraRef.current?.stopRecording(); };
  const toggle = () => {
    if (!asset) return;
    if (playing) player.pause(); else player.play();
    setPlaying((current) => !current);
  };
  const remove = () => { player.pause(); setPlaying(false); setAsset(null); setRecordingSeconds(0); };
  const recordAgain = () => { remove(); setTimeout(() => void record(), 250); };
  const durationSeconds = asset?.duration ? asset.duration > 600 ? asset.duration / 1000 : asset.duration : 0;
  const ready = Boolean(cameraPermission?.granted && microphonePermission?.granted);
  return <Modal animationType="fade" transparent visible={visible} onRequestClose={() => !busy && !recording && onClose()}><View style={styles.videoRecorderModal}><Pressable disabled={busy || recording} onPress={onClose} style={styles.voiceRecorderCancel}><Text style={styles.voiceRecorderCancelText}>Cancel</Text></Pressable><Text style={styles.voiceRecorderTitle}>Video circle</Text><Text style={styles.voiceRecorderHint}>{asset ? 'Ready to send' : recording ? 'Recording · up to 60s' : 'Tap to record · up to 60s'}</Text><Pressable accessibilityLabel={asset ? playing ? 'Pause video preview' : 'Play video preview' : recording ? 'Stop video recording' : 'Start video recording'} disabled={busy || !ready} onPress={asset ? toggle : recording ? stopRecording : () => void record()} style={styles.videoRecorderCircle}>{asset ? <VideoView contentFit="cover" nativeControls={false} player={player} style={styles.videoRecorderPreview} surfaceType="textureView" /> : ready ? <CameraView facing="front" mirror mode="video" mute={false} ref={cameraRef} style={styles.videoRecorderPreview} videoBitrate={1500000} /> : <View style={styles.videoRecorderPlaceholder}><ActivityIndicator color={colors.blue} /></View>}{asset ? <View style={styles.videoRecorderPlay}><Ionicons color="#FFF" name={playing ? 'pause' : 'play'} size={29} /></View> : null}{recording ? <View style={styles.videoRecordingRing} /> : null}</Pressable><Text style={styles.videoRecorderTime}>{clock(asset ? durationSeconds : recordingSeconds)}</Text>{asset ? <View style={styles.voicePreviewActions}><Pressable accessibilityLabel="Delete video circle" disabled={busy} onPress={remove} style={styles.voicePreviewIcon}><Ionicons color="#F17878" name="trash-outline" size={21} /></Pressable><Pressable accessibilityLabel="Record video circle again" disabled={busy} onPress={recordAgain} style={styles.voicePreviewIcon}><Ionicons color={colors.blue} name="refresh-outline" size={21} /></Pressable><Pressable accessibilityLabel="Send video circle" disabled={busy} onPress={() => void onSend(asset)} style={styles.voicePreviewSendIcon}>{busy ? <ActivityIndicator color={colors.bg} size="small" /> : <Ionicons color={colors.bg} name="send" size={21} />}</Pressable></View> : <Pressable accessibilityLabel={recording ? 'Stop video recording' : 'Start video recording'} disabled={!ready} onPress={recording ? stopRecording : () => void record()} style={[styles.videoRecorderButton, recording && styles.videoRecorderStop]}><Ionicons color={colors.bg} name={recording ? 'stop' : 'videocam'} size={27} /></Pressable>}<Text style={styles.voiceRecorderFoot}>Eye to eye — they see you.</Text></View></Modal>;
}

function VoiceComposer({ disabled, onSend }: { disabled: boolean; onSend: (uri: string, duration: number, waveform: number[]) => Promise<void> }) {
  const recorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, directory: 'cache', isMeteringEnabled: true });
  const recorderState = useAudioRecorderState(recorder, 120);
  const [mode, setMode] = useState<'idle' | 'ready' | 'recording' | 'preview' | 'uploading'>('idle');
  const [voiceUri, setVoiceUri] = useState('');
  const [duration, setDuration] = useState(0);
  const [waveform, setWaveform] = useState<number[]>([]);
  const previewPlayer = useAudioPlayer(voiceUri ? { uri: voiceUri } : null, { updateInterval: 150 });
  const previewStatus = useAudioPlayerStatus(previewPlayer);

  useEffect(() => {
    if (mode !== 'recording') return;
    const metering = typeof recorderState.metering === 'number' ? recorderState.metering : -48;
    const level = Math.max(0.12, Math.min(1, (metering + 60) / 60));
    setWaveform((current) => [...current.slice(-29), level]);
    if (recorderState.durationMillis >= MAX_VOICE_SECONDS * 1000) {
      recorder.stop().then(() => {
        setVoiceUri(recorder.uri || recorderState.url || '');
        setDuration(MAX_VOICE_SECONDS);
        setMode('preview');
        void setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      }).catch(() => setMode('idle'));
    }
  }, [mode, recorder, recorderState.durationMillis, recorderState.metering, recorderState.url]);

  const start = async () => {
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Microphone needed', 'Allow microphone access to record a voice message.');
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      setWaveform([]);
      setVoiceUri('');
      setDuration(0);
      await recorder.prepareToRecordAsync({ ...RecordingPresets.HIGH_QUALITY, directory: 'cache', isMeteringEnabled: true });
      recorder.record({ forDuration: MAX_VOICE_SECONDS });
      setMode('recording');
    } catch (error) {
      Alert.alert('Recording failed', error instanceof Error ? error.message : 'The microphone could not be started.');
      setMode('idle');
    }
  };
  const openRecorder = () => {
    setVoiceUri('');
    setDuration(0);
    setWaveform([]);
    setMode('ready');
  };
  const stop = async () => {
    try {
      await recorder.stop();
      setVoiceUri(recorder.uri || recorderState.url || '');
      setDuration(Math.max(1, Math.round(recorderState.durationMillis / 1000)));
      setMode('preview');
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    } catch (error) {
      Alert.alert('Recording failed', error instanceof Error ? error.message : 'Could not finish the voice message.');
      setMode('idle');
    }
  };
  const discard = () => {
    previewPlayer.pause();
    setVoiceUri('');
    setDuration(0);
    setWaveform([]);
    setMode('idle');
  };
  const cancelRecording = async () => {
    try {
      if (recorderState.isRecording) await recorder.stop();
    } catch {
      // Recorder may already be stopped by the native module.
    }
    discard();
  };
  const send = async () => {
    if (!voiceUri) return;
    setMode('uploading');
    try {
      await onSend(voiceUri, duration, waveform.length ? waveform : [0.24, 0.5, 0.34, 0.62, 0.28, 0.48]);
      discard();
    } catch (error) {
      setMode('preview');
      Alert.alert('Voice upload failed', error instanceof Error ? error.message : 'Please retry.');
    }
  };
  const togglePreview = () => {
    if (!voiceUri || mode === 'uploading') return;
    if (previewStatus.playing) previewPlayer.pause();
    else {
      if (previewStatus.didJustFinish) void previewPlayer.seekTo(0);
      previewPlayer.play();
    }
  };
  const recordAgain = async () => {
    previewPlayer.pause();
    await start();
  };

  const active = mode !== 'idle';
  const shownSeconds = mode === 'recording' ? recorderState.durationMillis / 1000 : previewStatus.playing ? previewStatus.currentTime : duration;
  const shownWaveform = waveform.length ? waveform.slice(-34) : [0.22, 0.42, 0.28, 0.6, 0.34, 0.48, 0.26, 0.55, 0.31, 0.45];
  return <>
    <Pressable accessibilityLabel="Open voice recorder" disabled={disabled} onPress={openRecorder} style={[styles.inputIcon, disabled && styles.disabled]}><Ionicons color={colors.faint} name="mic-outline" size={20} /></Pressable>
    <Modal animationType="fade" transparent visible={active} onRequestClose={mode === 'recording' ? cancelRecording : discard}>
      <View style={styles.voiceRecorderModal}>
        <Pressable disabled={mode === 'uploading'} onPress={mode === 'recording' ? cancelRecording : discard} style={styles.voiceRecorderCancel}><Text style={styles.voiceRecorderCancelText}>Cancel</Text></Pressable>
        <Text style={styles.voiceRecorderTitle}>Voice message</Text>
        <Text style={styles.voiceRecorderHint}>{mode === 'ready' ? 'Tap to record' : mode === 'recording' ? 'Recording · up to 60 seconds' : 'Ready to send'}</Text>
        <View style={styles.voiceRecorderWave}>{shownWaveform.map((value, index) => <View key={index} style={[styles.voiceRecorderBar, { height: Math.max(8, value * 38) }]} />)}</View>
        <Text style={styles.voiceRecorderTime}>{clock(shownSeconds)}</Text>
        {mode === 'ready' ? <Pressable accessibilityLabel="Start voice recording" onPress={start} style={styles.voiceRecorderButton}><Ionicons color={colors.bg} name="mic" size={31} /></Pressable> : mode === 'recording' ? <Pressable accessibilityLabel="Stop voice recording" onPress={stop} style={[styles.voiceRecorderButton, styles.voiceRecorderButtonLive]}><Ionicons color={colors.bg} name="stop" size={28} /></Pressable> : <><Pressable accessibilityLabel={previewStatus.playing ? 'Pause recording preview' : 'Play recording preview'} disabled={mode === 'uploading'} onPress={togglePreview} style={styles.voiceRecorderButton}>{mode === 'uploading' ? <ActivityIndicator color={colors.bg} /> : <Ionicons color={colors.bg} name={previewStatus.playing ? 'pause' : 'play'} size={31} />}</Pressable><View style={styles.voicePreviewActions}><Pressable accessibilityLabel="Delete voice recording" disabled={mode === 'uploading'} onPress={discard} style={styles.voicePreviewIcon}><Ionicons color="#F17878" name="trash-outline" size={21} /></Pressable><Pressable accessibilityLabel="Record voice message again" disabled={mode === 'uploading'} onPress={() => void recordAgain()} style={styles.voicePreviewIcon}><Ionicons color={colors.blue} name="refresh-outline" size={21} /></Pressable><Pressable accessibilityLabel="Send voice message" disabled={mode === 'uploading'} onPress={send} style={styles.voicePreviewSendIcon}>{mode === 'uploading' ? <ActivityIndicator color={colors.bg} size="small" /> : <Ionicons color={colors.bg} name="send" size={21} />}</Pressable></View></>}
        <Text style={styles.voiceRecorderFoot}>Voice keeps it human — people hear you.</Text>
      </View>
    </Modal>
  </>;
}

function InboxIdentityName({ groupName, person }: { groupName?: string; person?: User }) {
  return <Text numberOfLines={1} style={styles.rowName}>{groupName || (person?.username ? <><Text style={styles.rowAt}>@</Text>{person.username}</> : userName(person))}</Text>;
}

const MessageRow = memo(function MessageRow({ conversation, currentUserId, online, onMenu, onOpen }: { conversation: Conversation; currentUserId: string; online?: boolean; onMenu: (conversation: Conversation) => void; onOpen: (conversation: Conversation) => void }) {
  const person = conversation.participant;
  const badge = daLabel(conversation.directAccessWindow);
  const request = conversation.status === 'REQUEST' || conversation.requestReceived;
  const mine = !conversation.group && Boolean(conversation.lastMessage?.senderId && conversation.lastMessage.senderId !== String(person.id || person._id || ''));
  const groupSender = conversation.group && conversation.lastMessage?.senderId
    ? String(conversation.lastMessage.senderId) === currentUserId
      ? 'You'
      : userName(conversation.lastMessage.sender || conversation.group.members?.find((member) => String(member.id || member._id) === String(conversation.lastMessage?.senderId))).split(' ')[0]
    : '';
  return <Pressable accessibilityRole="button" delayLongPress={420} onLongPress={() => onMenu(conversation)} onPress={() => onOpen(conversation)} style={styles.row}>
    <View style={styles.inboxAvatar}><Avatar size={52} user={person} />{online ? <View style={styles.onlineDot} /> : null}</View>
    <View style={styles.rowCopy}>
      <View style={styles.rowTop}><InboxIdentityName groupName={conversation.group?.name} person={person} /><View style={styles.rowTimeWrap}>{mine ? <View style={styles.readTickPair}><Ionicons color={colors.text} name="checkmark" size={13} />{conversation.lastMessage?.readAt ? <Ionicons color={colors.text} name="checkmark" size={13} style={styles.readTickSecond} /> : null}</View> : null}<Text style={styles.time}>{relativeTime(conversation.lastMessage?.createdAt)}</Text></View></View>
      <View style={styles.rowBottom}><Text numberOfLines={2} style={[styles.preview, conversation.unreadCount ? styles.unreadPreview : null, badge ? styles.previewWithBadge : null]}>{groupSender ? `${groupSender}: ` : ''}{preview(conversation.lastMessage)}</Text>{conversation.unreadCount && !badge ? <View style={styles.unreadDot}><Text style={styles.unreadText}>{conversation.manualUnread ? '' : conversation.unreadCount}</Text></View> : null}</View>
      <View style={styles.badgeLine}>{request ? <View style={styles.requestBadge}><Text style={styles.requestText}>Request</Text></View> : null}{badge ? <View style={[styles.daBadge, badge === 'Refunded' && styles.refundBadge]}><Text style={[styles.daText, badge === 'Refunded' && styles.refundText]}>{badge}</Text></View> : null}{conversation.muted ? <Ionicons color={colors.faint} name="notifications-off-outline" size={12} /> : null}{conversation.pinned ? <PrototypeIcon color={colors.faint} name="pin" size={13} /> : null}</View>
    </View>
  </Pressable>;
});

type PrototypeActionIcon = 'unread' | 'pin' | 'mute' | 'archive' | 'delete';

function PrototypeIcon({ color: customColor, name, size = 22 }: { color?: string; name: PrototypeActionIcon; size?: number }) {
  const color = customColor || (name === 'delete' ? '#FF4D55' : '#E3E7ED');
  const common = { fill: 'none', stroke: color, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, strokeWidth: 1.8 };
  return <Svg height={size} viewBox="0 0 24 24" width={size}>
    {name === 'unread' ? <><Path {...common} d="M20 11.5a7.4 7.4 0 0 1-8 7.4 8.1 8.1 0 0 1-3.3-.7L4 19l.9-4.3A7.4 7.4 0 1 1 20 11.5Z" /><Path {...common} d="m9 12 2 2 4-4" /></> : null}
    {name === 'pin' ? <><Path {...common} d="M9 4h6l-1 6 4 3v2H6v-2l4-3-1-6Z" /><Line {...common} x1="12" x2="12" y1="15" y2="21" /></> : null}
    {name === 'mute' ? <><Path {...common} d="m11 5-5 4H3v6h3l5 4V5Z" /><Line {...common} x1="16" x2="21" y1="10" y2="15" /><Line {...common} x1="21" x2="16" y1="10" y2="15" /></> : null}
    {name === 'archive' ? <><Rect {...common} height="4" rx="1" width="18" x="3" y="4" /><Path {...common} d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8M9 12h6" /></> : null}
    {name === 'delete' ? <><Path {...common} d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></> : null}
  </Svg>;
}

function ActionRow({ danger, icon, label, onPress, prototypeIcon }: { danger?: boolean; icon?: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; prototypeIcon?: PrototypeActionIcon }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={styles.contextAction}><Text style={[styles.contextActionText, danger && styles.contextDanger]}>{label}</Text>{prototypeIcon ? <PrototypeIcon name={prototypeIcon} /> : icon ? <Ionicons color={danger ? '#F17878' : colors.muted} name={icon} size={21} /> : null}</Pressable>;
}

function InboxContextMenu({ conversation, onAction, onClose }: { conversation: Conversation | null; onAction: (action: 'read' | 'pin' | 'mute' | 'archive' | 'delete') => void; onClose: () => void }) {
  return <Modal animationType="fade" transparent visible={Boolean(conversation)} onRequestClose={onClose}><View style={styles.contextRoot}><BlurView experimentalBlurMethod="dimezisBlurView" intensity={38} style={StyleSheet.absoluteFill} tint="dark" /><Pressable onPress={onClose} style={styles.contextOverlay}><View style={styles.contextStack}><Pressable onPress={() => undefined} style={styles.contextPreview}><Avatar size={52} user={conversation?.participant} /><View style={styles.contextPreviewCopy}><Text numberOfLines={1} style={styles.contextName}>{conversation?.group ? conversation.group.name : <><Text style={styles.contextAt}>@</Text>{conversation?.participant?.username || userName(conversation?.participant)}</>}</Text><Text numberOfLines={1} style={styles.contextSnippet}>{preview(conversation?.lastMessage)}</Text></View></Pressable><Pressable onPress={() => undefined} style={styles.contextMenu}><ActionRow label={conversation?.unreadCount ? 'Mark as Read' : 'Mark as Unread'} onPress={() => onAction('read')} prototypeIcon="unread" /><ActionRow label={conversation?.pinned ? 'Unpin' : 'Pin'} onPress={() => onAction('pin')} prototypeIcon="pin" /><ActionRow label={conversation?.muted ? 'Unmute' : 'Mute'} onPress={() => onAction('mute')} prototypeIcon="mute" /><ActionRow label={conversation?.archived ? 'Unarchive' : 'Archive'} onPress={() => onAction('archive')} prototypeIcon="archive" /><ActionRow danger label={conversation?.group ? 'Leave Group' : 'Delete'} onPress={() => onAction('delete')} prototypeIcon="delete" /></Pressable></View></Pressable></View></Modal>;
}

function AttachmentSheet({ onClose, onDisappear, onGift, onPriority, onVideo, priorityAvailable, visible }: { onClose: () => void; onDisappear: () => void; onGift: () => void; onPriority: () => void; onVideo: () => void; priorityAvailable: boolean; visible: boolean }) {
  const action = (icon: keyof typeof Ionicons.glyphMap, title: string, subtitle: string, onPress: () => void) => <Pressable key={title} onPress={onPress} style={styles.attachmentRow}><View style={styles.attachmentIcon}><Ionicons color={colors.blue} name={icon} size={20} /></View><View style={styles.attachmentCopy}><Text style={styles.attachmentTitle}>{title}</Text><Text style={styles.attachmentSubtitle}>{subtitle}</Text></View></Pressable>;
  return <Modal animationType="slide" presentationStyle="overFullScreen" transparent visible={visible} onRequestClose={onClose}><Pressable onPress={onClose} style={styles.attachmentBackdrop}><Pressable onPress={() => undefined} style={styles.attachmentSheet}><View style={styles.sheetHandle} />
    {action('timer-outline', 'Disappearing message', 'Opens once, then it’s gone', onDisappear)}
    <HintAnchor id="gift">{action('gift-outline', 'Gift', 'Something that lands', onGift)}</HintAnchor>
    {action('videocam-outline', 'Video circle', 'Up to 60 seconds', onVideo)}
    {priorityAvailable ? action('flash-outline', 'Priority message', 'Direct Access — guaranteed answer', onPriority) : null}
  </Pressable></Pressable></Modal>;
}

type DirectAccessOffer = Awaited<ReturnType<typeof api.getDirectAccessOffer>>;

function DirectAccessSheet({ busy, offer, onClose, onConfirm, person, visible }: { busy: boolean; offer: DirectAccessOffer | null; onClose: () => void; onConfirm: (source: 'PAID' | 'PREMIUM_INCLUDED') => void; person: User | undefined; visible: boolean }) {
  const firstName = userName(person).split(/\s+/)[0] || 'the creator';
  return <Modal animationType="slide" visible={visible} onRequestClose={onClose}><SafeAreaView style={styles.directOfferScreen}><View style={styles.directOfferHeader}><Pressable onPress={onClose} style={styles.directOfferBack}><Ionicons color={colors.text} name="chevron-back" size={22} /></Pressable><Avatar size={40} user={person} /><View style={styles.chatTitleWrap}><Text style={styles.directOfferName}>{userName(person)}</Text><Text style={styles.directOfferLabel}>Direct Access</Text></View></View><ScrollView contentContainerStyle={styles.directOfferContent}><View style={styles.directOfferHero}><Ionicons color={colors.blue} name="flash" size={24} /><Text style={styles.directOfferTitle}>A private priority conversation</Text><Text style={styles.directOfferLead}>Open a focused 48-hour window with {firstName}.</Text></View>{[
    ['chatbubble-ellipses-outline', 'A 48-hour private window', `Up to ${offer?.fanMessageLimit || 3} messages from you — a real back-and-forth.`],
    ['file-tray-full-outline', 'Top of the priority inbox', 'Your message is placed above regular conversations.'],
    ['time-outline', 'First reply within 48 hours', `${firstName} guarantees a personal reply${offer?.typicalReplyHours ? `, typically within ${offer.typicalReplyHours}h` : ''}.`],
    ['refresh-outline', 'Returned if unanswered', 'Your coins return automatically when the window expires without a reply.'],
  ].map(([icon, title, copy]) => <View key={title} style={styles.directOfferFeature}><View style={styles.directOfferFeatureIcon}><Ionicons color={colors.blue} name={icon as keyof typeof Ionicons.glyphMap} size={19} /></View><View style={styles.attachmentCopy}><Text style={styles.directOfferFeatureTitle}>{title}</Text><Text style={styles.directOfferFeatureCopy}>{copy}</Text></View></View>)}</ScrollView><View style={styles.directOfferActions}>{offer?.premiumAllowance?.available ? <Pressable disabled={busy} onPress={() => onConfirm('PREMIUM_INCLUDED')} style={styles.directOfferIncluded}><Text style={styles.directOfferIncludedText}>Use included Premium window</Text></Pressable> : null}<Pressable disabled={busy || !offer?.enabled} onPress={() => onConfirm('PAID')} style={[styles.directOfferButton, (!offer?.enabled || busy) && styles.disabled]}>{busy ? <ActivityIndicator color={colors.bg} /> : <Text style={styles.directOfferButtonText}>Unlock Direct Access · <CoinIcon /> {Number(offer?.priceStars || 0).toLocaleString()}</Text>}</Pressable>{offer && Number(offer.walletBalance || 0) < Number(offer.priceStars || 0) && !offer.premiumAllowance?.available ? <Text style={styles.directOfferBalance}>Not enough coins in your wallet.</Text> : null}</View></SafeAreaView></Modal>;
}

function GiftSheet({ busy, gifts, onClose, onSend, visible }: { busy: boolean; gifts: ChatGift[]; onClose: () => void; onSend: (gift: ChatGift) => void; visible: boolean }) {
  return <Modal animationType="slide" presentationStyle="overFullScreen" transparent visible={visible} onRequestClose={onClose}><Pressable onPress={onClose} style={styles.modalBackdrop}><Pressable onPress={() => undefined} style={styles.giftSheet}><View style={styles.sheetHandle} /><View style={styles.filterHead}><View><Text style={styles.filterTitle}>Send a gift</Text><Text style={styles.giftHint}>Choose something that feels right.</Text></View><Pressable onPress={onClose} style={styles.filterClose}><Ionicons color={colors.muted} name="close" size={22} /></Pressable></View><FlatList columnWrapperStyle={styles.giftColumns} contentContainerStyle={styles.giftGrid} data={gifts} keyExtractor={(item) => item.id} numColumns={3} ListEmptyComponent={<Text style={styles.emptyPeople}>No gifts are available right now.</Text>} renderItem={({ item }) => <Pressable disabled={busy} onPress={() => onSend(item)} style={styles.giftCard}>{item.imageUrl ? <Image source={{ uri: resolveMediaUrl(item.imageUrl) }} resizeMode="contain" style={styles.giftArt} /> : <Ionicons color={colors.blue} name="gift-outline" size={34} />}<Text numberOfLines={1} style={styles.giftName}>{item.name}</Text><Text style={styles.giftPrice}><CoinIcon size={11} /> {item.stars.toLocaleString()}</Text></Pressable>} /></Pressable></Pressable></Modal>;
}

function TimerSheet({ onClose, onSelect, selected, visible }: { onClose: () => void; onSelect: (seconds: number | null) => void; selected: number | null; visible: boolean }) {
  const options: [number | null, string][] = [[0, 'View once'], [3, '3 seconds'], [10, '10 seconds'], [30, '30 seconds'], [null, 'Off']];
  return <Modal animationType="slide" presentationStyle="overFullScreen" transparent visible={visible} onRequestClose={onClose}><Pressable onPress={onClose} style={styles.modalBackdrop}><Pressable onPress={() => undefined} style={styles.timerSheet}><View style={styles.sheetHandle} /><View style={styles.filterHead}><View><Text style={styles.filterTitle}>Disappearing message</Text><Text style={styles.giftHint}>The timer starts when they open it.</Text></View><Pressable onPress={onClose} style={styles.filterClose}><Ionicons color={colors.muted} name="close" size={22} /></Pressable></View>{options.map(([seconds, label]) => <Pressable key={label} onPress={() => { onSelect(seconds); onClose(); }} style={styles.filterRow}><Text style={styles.timerLabel}>{label}</Text>{selected === seconds ? <Ionicons color={colors.blue} name="checkmark" size={20} /> : null}</Pressable>)}<Text style={styles.timerNotice}>Disappearing messages are removed for both people after opening. Recipients may still capture content before it disappears.</Text></Pressable></Pressable></Modal>;
}

function MessageActionSheet({ item, mine, onAction, onClose, selectedReaction, groupMode = false }: { groupMode?: boolean; item: Message | null; mine: boolean; onAction: (action: 'reply' | 'copy' | 'select' | 'forward' | 'delete' | 'report' | 'react', emoji?: string) => void | Promise<void>; onClose: () => void; selectedReaction?: string }) {
  const [pickerOpen, setPickerOpen] = useState(false);
  useEffect(() => { setPickerOpen(Boolean(item)); }, [item?.id]);
  const deleted = Boolean(item?.deletedAt || item?.deletedForEveryone);
  const canCopy = Boolean(item?.mediaType === 'text' && item?.body && !deleted && item?.disappearAfterSeconds == null);
  const reactionBreakdown: Record<string, number> = {};
  for (const entry of item?.reactions || []) if (entry.emoji) reactionBreakdown[entry.emoji] = (reactionBreakdown[entry.emoji] || 0) + 1;
  const value = { viewerReaction: selectedReaction, reactionCount: item?.reactions?.length || 0, reactionBreakdown };
  const choose = async (emoji: string | null) => { await onAction('react', emoji || selectedReaction); return { ...value, viewerReaction: emoji }; };
  return <Modal animationType="fade" statusBarTranslucent transparent visible={Boolean(item)} onRequestClose={onClose}>
    <Pressable onPress={onClose} style={styles.messageActionOverlay}><BlurView intensity={42} tint="dark" style={StyleSheet.absoluteFill} />
      <View style={styles.messageActionStack}>
        {item && !deleted ? <EmojiReactionButton id={item.id} subject="Message" value={value} choose={choose} /> : null}
        <View style={[styles.messageActionPreview, mine && styles.messageActionPreviewMine]}><Text numberOfLines={4} style={[styles.messageActionPreviewText, mine && styles.messageActionPreviewTextMine]}>{item ? preview(item) : ''}</Text>{item ? <Text style={[styles.messageActionPreviewTime, mine && styles.messageActionPreviewTimeMine]}>{messageClock(item.createdAt)}{mine ? ' ✓✓' : ''}</Text> : null}</View><Pressable onPress={() => undefined} style={styles.messageActionMenu}>{!groupMode ? <ActionRow icon="return-up-back-outline" label="Reply" onPress={() => onAction('reply')} /> : null}{canCopy && !groupMode ? <ActionRow icon="copy-outline" label="Copy" onPress={() => onAction('copy')} /> : null}{!groupMode ? <ActionRow icon="checkmark-circle-outline" label="Select messages" onPress={() => onAction('select')} /> : null}{groupMode || item?.mediaType === 'gift' ? null : <ActionRow icon="arrow-redo-outline" label="Forward" onPress={() => onAction('forward')} />}{mine || groupMode ? null : <ActionRow icon="flag-outline" label="Report" onPress={() => onAction('report')} />}<ActionRow danger icon="trash-outline" label="Delete" onPress={() => onAction('delete')} /></Pressable>
      </View>
    </Pressable>
    {item && !deleted ? <EmojiReactionPicker key={item.id} id={item.id} subject="Message" value={value} choose={choose} visible={pickerOpen} onClose={() => setPickerOpen(false)} /> : null}
  </Modal>;
}

type ConversationOption = 'share' | 'mute' | 'archive' | 'report' | 'delete' | 'block';

function ConversationOptionsSheet({ archived, blocked, busy, muted, name, onAction, onClose, visible }: { archived: boolean; blocked: boolean; busy: boolean; muted: boolean; name: string; onAction: (action: ConversationOption) => void; onClose: () => void; visible: boolean }) {
  const firstName = name.trim().split(/\s+/)[0] || 'account';
  const rows: { action: ConversationOption; icon: keyof typeof Ionicons.glyphMap; label: string; danger?: boolean }[] = [
    { action: 'share', icon: 'share-outline', label: 'Share profile' },
    { action: 'mute', icon: muted ? 'notifications-outline' : 'notifications-off-outline', label: muted ? 'Unmute notifications' : 'Mute notifications' },
    { action: 'archive', icon: 'archive-outline', label: archived ? 'Unarchive chat' : 'Archive chat' },
    { action: 'report', icon: 'flag-outline', label: 'Report' },
    { action: 'delete', icon: 'trash-outline', label: 'Delete chat' },
    { action: 'block', icon: 'ban-outline', label: blocked ? `Unblock ${firstName}` : `Block ${firstName}`, danger: true },
  ];
  return <Modal animationType="slide" presentationStyle="overFullScreen" transparent visible={visible} onRequestClose={onClose}>
    <Pressable accessibilityLabel="Close chat options" disabled={busy} onPress={onClose} style={styles.chatOptionsOverlay}>
      <Pressable accessibilityLabel="Chat options" accessibilityRole="menu" onPress={() => undefined} style={styles.chatOptionsSheet}>
        <View style={styles.chatOptionsHandle} />
        <Text numberOfLines={1} style={styles.chatOptionsTitle}>{name}</Text>
        {rows.map((row) => <Pressable accessibilityRole="menuitem" disabled={busy} key={row.action} onPress={() => onAction(row.action)} style={styles.chatOptionRow}>
          <Ionicons color={row.danger ? colors.danger : colors.muted} name={row.icon} size={19} />
          <Text style={[styles.chatOptionLabel, row.danger && styles.chatOptionDanger]}>{row.label}</Text>
          {busy ? null : <View />}
        </Pressable>)}
      </Pressable>
    </Pressable>
  </Modal>;
}

const CONVERSATION_REPORT_REASONS: { code: string; label: string }[] = [
  { code: 'SPAM', label: 'Spam' },
  { code: 'FALSE_INFORMATION', label: 'False information' },
  { code: 'HARASSMENT', label: 'Harassment' },
  { code: 'HATE', label: 'Hate' },
  { code: 'NUDITY', label: 'Nudity' },
  { code: 'ILLEGAL_CONTENT', label: 'Illegal content' },
  { code: 'COPYRIGHT', label: 'Copyright' },
  { code: 'OTHER', label: 'Other' },
];
const MESSAGE_REPORT_REASONS = CONVERSATION_REPORT_REASONS;

function ConversationReportSheet({ onClose, onSubmit, reasons = CONVERSATION_REPORT_REASONS, title = 'Report conversation', visible }: { onClose: () => void; onSubmit: (reason: string) => Promise<void>; reasons?: { code: string; label: string }[]; title?: string; visible: boolean }) {
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  useEffect(() => { if (!visible) { setSubmitting(false); setSubmitted(false); } }, [visible]);
  const report = async (reason: string) => {
    if (submitting) return;
    setSubmitting(true);
    try { await onSubmit(reason); setSubmitted(true); }
    catch (error) { Alert.alert('Could not submit report', error instanceof Error ? error.message : 'Please retry.'); }
    finally { setSubmitting(false); }
  };
  return <Modal animationType="slide" presentationStyle="overFullScreen" transparent visible={visible} onRequestClose={() => !submitting && onClose()}>
    <Pressable accessibilityLabel="Close report" disabled={submitting} onPress={onClose} style={styles.reportOverlay}>
      <Pressable accessibilityLabel="Report conversation" accessibilityRole="menu" onPress={() => undefined} style={[styles.reportSheet, submitted && styles.reportSuccessSheet]}>
        <View style={styles.reportHandle} />
        {submitted ? <View style={styles.reportSuccess}>
          <SeenEye color="rgba(156,203,255,.55)" size={35} />
          <Text style={styles.reportSuccessTitle}>Thank you</Text>
          <Text style={styles.reportSuccessCopy}>Our team will review this shortly.</Text>
          <Pressable accessibilityRole="button" onPress={onClose} style={styles.reportDone}><Text style={styles.reportDoneText}>Done</Text></Pressable>
        </View> : <>
          <Text style={styles.reportTitle}>{title}</Text>
          <Text style={styles.reportSubtitle}>Why are you reporting this?</Text>
          <ScrollView bounces={false} showsVerticalScrollIndicator={false} style={styles.reportReasons}>
            {reasons.map((reason) => <Pressable accessibilityRole="menuitem" disabled={submitting} key={reason.code} onPress={() => void report(reason.code)} style={styles.reportReasonRow}>
              <Text style={styles.reportReasonText}>{reason.label}</Text>
              {submitting ? null : <Ionicons color={colors.faint} name="chevron-forward" size={17} />}
            </Pressable>)}
          </ScrollView>
          {submitting ? <ActivityIndicator color={colors.blue} style={styles.reportLoading} /> : null}
        </>}
      </Pressable>
    </Pressable>
  </Modal>;
}

function ConversationConfirmSheet({ busy, firstName, onCancel, onConfirm, type }: { busy: boolean; firstName: string; onCancel: () => void; onConfirm: () => void; type: 'delete' | 'block' | null }) {
  const deleting = type === 'delete';
  return <Modal animationType="slide" presentationStyle="overFullScreen" transparent visible={Boolean(type)} onRequestClose={() => !busy && onCancel()}>
    <Pressable accessibilityLabel="Cancel confirmation" disabled={busy} onPress={onCancel} style={styles.confirmOverlay}>
      <Pressable accessibilityRole="alert" onPress={() => undefined} style={styles.confirmSheet}>
        <View style={styles.confirmHandle} />
        <Text style={styles.confirmTitle}>{deleting ? 'Delete chat?' : `Block ${firstName}?`}</Text>
        <Text style={styles.confirmCopy}>{deleting ? `The conversation disappears from your inbox. ${firstName} keeps their copy.` : `They won’t see your world, and you won’t see theirs. They won’t be told.`}</Text>
        <Pressable accessibilityRole="button" disabled={busy} onPress={onConfirm} style={[styles.confirmAction, busy && styles.disabled]}>{busy ? <ActivityIndicator color={colors.danger} /> : <Text style={styles.confirmActionText}>{deleting ? 'Delete' : 'Block'}</Text>}</Pressable>
        <Pressable accessibilityRole="button" disabled={busy} onPress={onCancel} style={styles.confirmCancel}><Text style={styles.confirmCancelText}>Cancel</Text></Pressable>
      </Pressable>
    </Pressable>
  </Modal>;
}

function DeleteMessageSheet({ busy, mine, onClose, onDelete, visible }: { busy: boolean; mine: boolean; onClose: () => void; onDelete: (scope: 'me' | 'everyone') => void; visible: boolean }) {
  return <Modal animationType="slide" presentationStyle="overFullScreen" transparent visible={visible} onRequestClose={() => !busy && onClose()}>
    <Pressable disabled={busy} onPress={onClose} style={styles.confirmOverlay}>
      <Pressable accessibilityRole="menu" onPress={() => undefined} style={styles.deleteMessageSheet}>
        <View style={styles.confirmHandle} />
        <Text style={styles.deleteMessageTitle}>Delete message?</Text>
        <Pressable disabled={busy} onPress={() => onDelete('me')} style={styles.deleteMessageRow}><Ionicons color={colors.danger} name="trash-outline" size={20} /><View style={styles.deleteMessageCopy}><Text style={styles.deleteMessageLabel}>Delete for me</Text><Text style={styles.deleteMessageHint}>This message will be removed from your chat.</Text></View>{busy ? <ActivityIndicator color={colors.danger} size="small" /> : null}</Pressable>
        {mine ? <Pressable disabled={busy} onPress={() => onDelete('everyone')} style={styles.deleteMessageRow}><Ionicons color={colors.danger} name="trash-bin-outline" size={20} /><View style={styles.deleteMessageCopy}><Text style={styles.deleteMessageLabel}>Delete for everyone</Text><Text style={styles.deleteMessageHint}>This message will be removed for everyone.</Text></View>{busy ? <ActivityIndicator color={colors.danger} size="small" /> : null}</Pressable> : null}
        <Pressable disabled={busy} onPress={onClose} style={styles.deleteMessageCancel}><Text style={styles.deleteMessageCancelText}>Cancel</Text></Pressable>
      </Pressable>
    </Pressable>
  </Modal>;
}

function PaidCallCards({ calls, myId, onRefresh }: { calls: PaidCall[]; myId: string; onRefresh: () => void }) {
  const [busyId, setBusyId] = useState('');
  const [editingId, setEditingId] = useState('');
  const [scheduleDrafts, setScheduleDrafts] = useState<Record<string, Date>>({});
  if (!calls.length) return null;
  const reschedule = async (call: PaidCall) => {
    if (busyId) return;
    setBusyId(call.id);
    try { await api.requestCallReschedule(call.id); onRefresh(); }
    catch (error) { Alert.alert('Could not reschedule', error instanceof Error ? error.message : 'Please retry.'); }
    finally { setBusyId(''); }
  };
  const schedule = async (call: PaidCall) => {
    const selected = scheduleDrafts[call.id];
    if (!selected || busyId) return;
    setBusyId(call.id);
    try { await api.schedulePaidCall(call.id, selected.toISOString()); setEditingId(''); onRefresh(); }
    catch (error) { Alert.alert('Could not confirm time', error instanceof Error ? error.message : 'Choose a time within the next 24 hours.'); }
    finally { setBusyId(''); }
  };
  return <View style={styles.callCards}>{calls.map((call) => {
    const reschedulePending = Boolean(call.rescheduleRequestedBy);
    const completed = call.status === 'COMPLETED' || Boolean(call.connectedAt && call.endedAt);
    const refunded = call.settlementStatus === 'REFUNDED';
    const ended = !completed && (Boolean(call.endedAt) || ['DECLINED', 'MISSED', 'FAILED', 'CANCELED'].includes(call.status));
    const confirmed = !refunded && !ended && !completed && !reschedulePending && Boolean(call.scheduledFor);
    const requested = !refunded && !ended && !completed && !confirmed && !reschedulePending;
    const canSchedule = call.settlementStatus === 'HELD' && !ended && ((!call.scheduledFor && call.direction === 'INCOMING') || (reschedulePending && call.rescheduleRequestedBy !== myId));
    const accent = confirmed || completed ? '#6ECF97' : refunded ? '#E4B766' : ended ? '#8B97A8' : colors.blue;
    const title = refunded ? 'Call refunded' : ended ? 'Call unavailable' : completed ? 'Call completed' : confirmed ? 'Call confirmed ✦' : reschedulePending ? 'Reschedule requested' : 'Call requested';
    return <LinearGradient key={call.id} colors={['rgba(24,34,54,.96)', 'rgba(10,13,18,.98)']} end={{ x: .5, y: 1 }} start={{ x: .5, y: 0 }} style={[styles.prototypeCallCard, { borderColor: `${accent}66` }]}>
      <View style={[styles.prototypeCallIcon, { backgroundColor: `${accent}20` }]}><Ionicons color={accent} name="call-outline" size={20} /></View>
      <Text style={styles.prototypeCallTitle}>{title}{call.priority && requested ? <Text style={{ color: colors.blue }}> ⚡</Text> : null}</Text>
      {call.topic ? <Text style={styles.prototypeCallTopic}>“{call.topic}”</Text> : null}
      {completed ? <View style={styles.prototypeCallMetaRow}><Text style={styles.prototypeCallMeta}>{Math.max(1, Number(call.durationSeconds || 0))} sec · </Text><CoinAmount color="#D2A43D" size={9} value={Number(call.priceStars || 0)} /><Text style={styles.prototypeCallMeta}> · delivered</Text></View> : confirmed ? <View style={styles.prototypeCallMetaRow}><Text style={styles.prototypeCallMeta}>{new Date(call.scheduledFor!).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })} · </Text><CoinAmount color="#D2A43D" size={9} value={Number(call.priceStars || 0)} /><Text style={styles.prototypeCallMeta}> · reminder 10 min before</Text></View> : requested ? <View style={styles.prototypeCallMetaRow}><CoinAmount color="#D2A43D" size={9} value={Number(call.priceStars || 0)} /><Text style={styles.prototypeCallMeta}> held · answer within 24h</Text></View> : reschedulePending ? <Text style={styles.prototypeCallMeta}>The other person can choose a new time within 24h</Text> : <Text style={styles.prototypeCallMeta}>{refunded ? 'Coins returned to the requester' : 'This request is no longer active'}</Text>}
      {confirmed ? <Text style={styles.prototypeCallPolicy}>No-show by them — full refund. Once connected — the time is paid, however short the call.{!call.connectedAt && call.status === 'REQUESTED' ? <> · <Text disabled={Boolean(busyId)} onPress={() => void reschedule(call)} style={styles.prototypeCallLink}>{busyId === call.id ? 'requesting…' : 'reschedule'}</Text></> : null}</Text> : null}
      {canSchedule && editingId !== call.id ? <Pressable disabled={Boolean(busyId)} onPress={() => { setScheduleDrafts((current) => ({ ...current, [call.id]: current[call.id] || new Date(Date.now() + 60 * 60 * 1000) })); setEditingId(call.id); }} style={styles.prototypeCallButton}><Text style={styles.prototypeCallButtonText}>{reschedulePending ? 'Choose new time' : 'Confirm call time'}</Text></Pressable> : null}
      {canSchedule && editingId === call.id ? <View style={styles.inlineCallScheduler}><View style={styles.inlineCallLabelRow}><Ionicons color={colors.blue} name="calendar-outline" size={12} /><Text style={styles.inlineCallLabel}>CHOOSE A TIME · WITHIN 24 HOURS</Text></View><View style={styles.inlinePickerPanel}><DateTimePicker accentColor={colors.blue} display={Platform.OS === 'ios' ? 'compact' : 'default'} maximumDate={new Date(Date.now() + 24 * 60 * 60 * 1000)} minimumDate={new Date(Date.now() + 5 * 60 * 1000)} mode="datetime" onChange={(_, value) => value && setScheduleDrafts((current) => ({ ...current, [call.id]: value }))} style={styles.inlinePicker} themeVariant="dark" value={scheduleDrafts[call.id] || new Date(Date.now() + 60 * 60 * 1000)} /></View><Pressable disabled={busyId === call.id} onPress={() => void schedule(call)} style={[styles.prototypeCallButton, styles.inlineConfirmButton, busyId === call.id && styles.disabled]}>{busyId === call.id ? <ActivityIndicator color={colors.bg} size="small" /> : <Text style={styles.prototypeCallButtonText}>{reschedulePending ? 'Confirm new time' : 'Confirm date & time'}</Text>}</Pressable><Pressable disabled={Boolean(busyId)} hitSlop={8} onPress={() => setEditingId('')} style={styles.inlineCancelButton}><Text style={styles.inlineCallCancel}>Cancel</Text></Pressable></View> : null}
    </LinearGradient>;
  })}</View>;
}

function LegacyPaidCallCards({ calls, myId, onRefresh }: { calls: PaidCall[]; myId: string; onRefresh: () => void }) {
  const [reschedulingId, setReschedulingId] = useState('');
  if (!calls.length) return null;
  return <View style={styles.callCards}>{calls.map((call) => {
    const receiver = call.direction === 'INCOMING';
    const reschedulePending = Boolean(call.rescheduleRequestedBy);
    const scheduled = Boolean(call.scheduledFor) && !reschedulePending;
    const refunded = call.settlementStatus === 'REFUNDED';
    const finished = Boolean(call.endedAt) || ['COMPLETED', 'DECLINED', 'MISSED', 'FAILED', 'CANCELED'].includes(call.status);
    const canSchedule = !finished && call.settlementStatus === 'HELD' && ((!call.scheduledFor && receiver) || (reschedulePending && call.rescheduleRequestedBy !== myId));
    const title = refunded ? 'Call refunded' : scheduled ? 'Call confirmed ✦' : reschedulePending ? 'Reschedule requested' : finished ? `Call ${call.status.toLowerCase()}` : 'Call requested';
    const requestReschedule = async () => { if (reschedulingId) return; setReschedulingId(call.id); try { await api.requestCallReschedule(call.id); onRefresh(); } catch (error) { Alert.alert('Could not reschedule', error instanceof Error ? error.message : 'Please retry.'); } finally { setReschedulingId(''); } };
    return <View key={call.id} style={[styles.callCard, scheduled && styles.callCardConfirmed]}><View style={styles.callCardIcon}><Ionicons color={scheduled ? '#65D7A2' : colors.blue} name="call-outline" size={22} /></View><Text style={styles.callCardTitle}>{title}</Text>{call.topic ? <Text style={styles.callCardTopic}>“{call.topic}”</Text> : null}{scheduled ? <View style={styles.callConfirmedMeta}><Text style={styles.callCardTime}>{new Date(call.scheduledFor!).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} · </Text><CoinAmount color="#D2A43D" size={10} value={Number(call.priceStars || 0)} /><Text style={styles.callCardTime}> · reminder 10 min before</Text></View> : <Text style={styles.callCardMeta}>audio · {Number(call.priceStars || 0).toLocaleString()} coins · {Math.max(1, Math.round(Number(call.durationLimitSeconds || 0) / 60))} min</Text>}{reschedulePending ? <Text style={styles.callCardTime}>The other person can choose a new time within 24h</Text> : !scheduled && !finished ? <Text style={styles.callCardTime}>Coins held · confirm within 24h</Text> : null}{scheduled && !finished ? <Text style={styles.callPolicy}>No-show by them—full refund. Once connected—the time is paid, however short the call. · <Text disabled={Boolean(reschedulingId)} onPress={() => void requestReschedule()} style={styles.callPolicyLink}>{reschedulingId === call.id ? 'requesting…' : 'reschedule'}</Text></Text> : null}{canSchedule ? <Pressable onPress={() => DeviceEventEmitter.emit('paid-call:open', call)} style={styles.callScheduleButton}><Text style={styles.callScheduleText}>{reschedulePending ? 'Confirm new time' : 'Choose date & time'}</Text></Pressable> : null}</View>;
  })}</View>;
}

export function ChatModal({ conversation, onClose, onDirectAccessOpened = () => undefined, onRefresh, presence, session }: { conversation: Conversation | null; onClose: () => void; onDirectAccessOpened?: (window: DirectAccessWindow) => void; onRefresh: () => void; presence?: { active_now?: boolean; at_seen?: boolean; activeStatus?: User['activeStatus'] }; session: Session }) {
  const { openAppLink, nativeDestination } = useNativeNavigation();
  const insets = useSafeAreaInsets();
  const { visibleIds: visibleMessageIds, viewabilityConfig: messageViewability, onViewableItemsChanged: onVisibleMessages } = useVisibleItemIds<{ message?: Message }>(conversation?.id || '', row => row.message?.id || '');
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [selectedStatus, setSelectedStatus] = useState(conversation?.status || 'ACTIVE');
  const [giftOpen, setGiftOpen] = useState(false);
  const [giftViewer, setGiftViewer] = useState<Message | null>(null);
  const [attachmentOpen, setAttachmentOpen] = useState(false);
  const [videoRecorderOpen, setVideoRecorderOpen] = useState(false);
  const [gifts, setGifts] = useState<ChatGift[]>([]);
  const [timerOpen, setTimerOpen] = useState(false);
  const [disappearAfterSeconds, setDisappearAfterSeconds] = useState<number | null>(null);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [forwardMessages, setForwardMessages] = useState<Message[]>([]);
  const [disappearingViewer, setDisappearingViewer] = useState<Message | null>(null);
  const [actionMessage, setActionMessage] = useState<{ item: Message; mine: boolean } | null>(null);
  const [reportMessageTarget, setReportMessageTarget] = useState<Message | null>(null);
  const [deleteMessageTarget, setDeleteMessageTarget] = useState<{ item: Message; mine: boolean } | null>(null);
  const [deletingMessage, setDeletingMessage] = useState(false);
  const [selectedMessageIds, setSelectedMessageIds] = useState<Set<string>>(new Set());
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [muted, setMuted] = useState(Boolean(conversation?.muted));
  const [archived, setArchived] = useState(Boolean(conversation?.archived));
  const [blockedByMe, setBlockedByMe] = useState(false);
  const [blockedMe, setBlockedMe] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'delete' | 'block' | null>(null);
  const [directOffer, setDirectOffer] = useState<DirectAccessOffer | null>(null);
  const [directOfferAvailable, setDirectOfferAvailable] = useState(true);
  const [directOfferOpen, setDirectOfferOpen] = useState(false);
  const [directCallIntent, setDirectCallIntent] = useState(false);
  const [directOfferBusy, setDirectOfferBusy] = useState(false);
  const [paidCalls, setPaidCalls] = useState<PaidCall[]>([]);
  const [livePresence, setLivePresence] = useState(presence);
  const listRef = useRef<FlatList<any>>(null);
  const initiallyPositionedRef = useRef('');
  const openingDisappearingRef = useRef(false);
  const otherId = conversation?.id || '';
  const windowId = conversation?.directAccessWindow?.id || null;
  const threadKey = conversationCacheKey(otherId, windowId);
  const myId = String(session.user.id || session.user._id || '');
  useEffect(() => {
    const subscription = DeviceEventEmitter.addListener('video-message:longpress', ({ url }: { url?: string }) => {
      const item = messages.find((message) => message.mediaType === 'video' && message.video?.url === url);
      if (item) setActionMessage({ item, mine: String(item.senderId) === myId });
    });
    return () => subscription.remove();
  }, [messages, myId]);
  const participantStatus = livePresence?.activeStatus?.label || conversation?.participant?.activeStatus?.label || conversation?.participant?.statusLine || '';
  const participantStatusIcon = livePresence?.activeStatus?.emoji || conversation?.participant?.activeStatus?.emoji || '';
  const participantAtSeen = Boolean(livePresence?.at_seen || conversation?.participant?.atSeenActive || /^at seen$/i.test(participantStatus));
  const conversationActive = useScreenActive();
  const loadPaidCalls = useCallback(async () => {
    if (!otherId) return;
    try {
      const result = await api.getCallHistory();
      const latest = (result.calls || []).filter((call) => String(call.caller?.id) === otherId || String(call.recipient?.id) === otherId).slice(0, 8);
      setPaidCalls(latest.sort((left, right) => new Date(left.createdAt || 0).getTime() - new Date(right.createdAt || 0).getTime()));
    } catch { setPaidCalls([]); }
  }, [otherId]);
  useEffect(() => { if (!conversationActive) return; void loadPaidCalls(); const socket = getMessageSocket(session.accessToken); const refresh = () => void loadPaidCalls(); const local = DeviceEventEmitter.addListener('paid-call:requested', refresh); const timer = setInterval(refresh, 15000); socket?.on('call:scheduled', refresh); socket?.on('call:reschedule-requested', refresh); socket?.on('call:settlement', refresh); socket?.on('call:ended', refresh); return () => { local.remove(); clearInterval(timer); socket?.off('call:scheduled', refresh); socket?.off('call:reschedule-requested', refresh); socket?.off('call:settlement', refresh); socket?.off('call:ended', refresh); }; }, [conversationActive, loadPaidCalls, session.accessToken]);
  useEffect(() => { setSelectedStatus(conversation?.status || 'ACTIVE'); setMuted(Boolean(conversation?.muted)); setArchived(Boolean(conversation?.archived)); }, [conversation]);
  useEffect(() => { setLivePresence(presence); }, [presence]);
  useEffect(() => {
    if (!otherId) return undefined;
    let active = true;
    api.listMessagePresence([otherId], session.accessToken).then((result) => { if (active) setLivePresence(result.items?.[0]); }).catch(() => undefined);
    return () => { active = false; };
  }, [otherId, session.accessToken]);
  useEffect(() => { if (!conversation) { setAttachmentOpen(false); setVideoRecorderOpen(false); setGiftOpen(false); setTimerOpen(false); setDirectOfferOpen(false); setReplyTo(null); setDisappearAfterSeconds(null); } }, [conversation]);
  useEffect(() => {
    if (!conversation || conversation.directAccessWindow || !otherId) { setDirectOfferAvailable(false); return; }
    let current = true;
    setDirectOfferAvailable(true);
    Promise.all([api.getDirectAccessOffer(otherId, session.accessToken), api.getPaidCallOffer(otherId, session.accessToken).catch(() => null)])
      .then(([offer, call]) => { if (current) { setDirectOffer({ ...offer, ...(call ? { callEnabled: Boolean(call.enabled), callPriceStars: call.priceStars, callDurationMinutes: call.durationMinutes, priorityPriceStars: call.priorityPriceStars } : {}) }); setDirectOfferAvailable(true); } })
      .catch(() => { if (current) setDirectOfferAvailable(true); });
    return () => { current = false; };
  }, [conversation, otherId, session.accessToken]);
  useEffect(() => {
    if (!conversation) return;
    const cached = conversationMessageCache.get(threadKey);
    setMessages(cached || []);
    setLoading(!cached);
  }, [conversation, threadKey]);
  const [badgeParticipant, setBadgeParticipant] = useState<User | null>(null);
  useEffect(() => setBadgeParticipant(null), [otherId, windowId]);
  const load = useCallback(async () => {
    if (!conversation) return;
    const cached = conversationMessageCache.get(threadKey);
    if (cached) setMessages(cached);
    setLoading(!cached);
    try {
      const result = await api.listMessages(otherId, { directAccessWindowId: windowId }, session.accessToken);
      if (result.participant) setBadgeParticipant(result.participant);
      const nextMessages = result.messages || [];
      cacheConversationMessages(threadKey, nextMessages);
      setMessages(nextMessages);
      setBlockedByMe(Boolean(result.blockStatus?.blockedByMe));
      setBlockedMe(Boolean(result.blockStatus?.blockedMe));
    } catch (error) {
      if (!cached) Alert.alert('Could not open chat', error instanceof Error ? error.message : 'Please retry.');
    } finally {
      setLoading(false);
    }
  }, [conversation, otherId, session.accessToken, threadKey, windowId]);
  const updateMessages = useCallback((updater: (current: Message[]) => Message[]) => {
    setMessages((current) => {
      const next = updater(current);
      cacheConversationMessages(threadKey, next);
      return next;
    });
  }, [threadKey]);
  const upsertMessage = useCallback((message: Message) => {
    updateMessages((current) => current.some((item) => item.id === message.id || (message.clientMessageId && item.clientMessageId === message.clientMessageId))
      ? current.map((item) => item.id === message.id || (message.clientMessageId && item.clientMessageId === message.clientMessageId) ? { ...item, ...message } : item)
      : [...current, message]);
  }, [updateMessages]);
  useEffect(() => {
    const socket = getMessageSocket(session.accessToken);
    if (!socket || !conversation) return;
    const refreshPrivacy = () => {
      conversationMessageCache.clear();
      updateMessages(current => clearReadReceipts(current));
      setLivePresence(undefined);
      void load();
      void api.listMessagePresence([otherId], session.accessToken).then(result => setLivePresence(result.items?.[0])).catch(() => undefined);
    };
    socket.on('privacy:refresh', refreshPrivacy);
    return () => { socket.off('privacy:refresh', refreshPrivacy); };
  }, [conversation, load, otherId, session.accessToken, updateMessages]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (loading || !messages.length || !conversation) return undefined;
    const threadKey = `${otherId}:${windowId || 'standard'}`;
    if (initiallyPositionedRef.current === threadKey) return undefined;
    initiallyPositionedRef.current = threadKey;
    const positionAtLatest = () => listRef.current?.scrollToEnd({ animated: false });
    const layoutTimer = setTimeout(positionAtLatest, 0);
    const contentTimer = setTimeout(positionAtLatest, 140);
    return () => { clearTimeout(layoutTimer); clearTimeout(contentTimer); };
  }, [conversation, loading, messages.length]);
  useEffect(() => {
    if (!conversation) return undefined;
    const socket = getMessageSocket(session.accessToken);
    if (!socket) return undefined;
    const receiveMessage = ({ message }: { message?: Message }) => {
      if (!message?.id) return;
      const incomingOtherId = message.senderId === myId ? message.recipientId : message.senderId;
      if (String(incomingOtherId) !== String(otherId)) return;
      if ((message.directAccessWindowId || null) !== (windowId || null)) return;
      updateMessages((current) => current.some((item) => item.id === message.id || (message.clientMessageId && item.clientMessageId === message.clientMessageId))
        ? current.map((item) => item.id === message.id || (message.clientMessageId && item.clientMessageId === message.clientMessageId) ? { ...item, ...message } : item)
        : [...current, message]);
      onRefresh();
    };
    const markRead = ({ byUserId, readAt }: { byUserId?: string; readAt?: string }) => {
      if (!byUserId) return;
      updateMessages((current) => current.map((message) => (
        message.senderId === myId && message.recipientId === byUserId && !message.readAt
          ? { ...message, readAt: readAt || new Date().toISOString() }
          : message
      )));
    };
    const markDelivered = ({ byUserId }: { byUserId?: string }) => {
      if (!byUserId) return;
      updateMessages((current) => current.map((message) => message.senderId === myId && message.recipientId === byUserId ? { ...message, delivered: true } : message));
    };
    const deleteMessage = ({ messageId, message }: { messageId?: string; message?: Message }) => {
      if (!messageId) return;
      updateMessages((current) => current.map((item) => item.id === messageId ? { ...item, ...(message || {}), body: message?.body || 'This message was deleted' } : item));
      onRefresh();
    };
    const hideMessage = ({ messageId, hiddenForUserId }: { messageId?: string; hiddenForUserId?: string }) => {
      if (!messageId || hiddenForUserId !== myId) return;
      updateMessages((current) => current.filter((item) => item.id !== messageId));
      onRefresh();
    };
    const markDisappearingOpened = ({ messageId, openedAt, expiresAt }: { messageId?: string; openedAt?: string; expiresAt?: string }) => {
      if (!messageId) return;
      updateMessages((current) => current.map((item) => item.id === messageId ? {
        ...item,
        body: 'Disappearing message',
        openedAt: openedAt || item.openedAt,
        expiresAt: expiresAt || item.expiresAt || new Date().toISOString(),
      } : item));
      if (expiresAt) {
        const remaining = Math.max(0, new Date(expiresAt).getTime() - Date.now());
        setTimeout(() => updateMessages((current) => current.map((item) => item.id === messageId ? { ...item } : item)), remaining);
      }
    };
    socket.on('message:new', receiveMessage);
    socket.on('messages:delivered', markDelivered);
    socket.on('messages:read', markRead);
    socket.on('message:deleted', deleteMessage);
    socket.on('message:hidden', hideMessage);
    socket.on('message:disappearing-opened', markDisappearingOpened);
    return () => {
      socket.off('message:new', receiveMessage);
      socket.off('messages:delivered', markDelivered);
      socket.off('messages:read', markRead);
      socket.off('message:deleted', deleteMessage);
      socket.off('message:hidden', hideMessage);
      socket.off('message:disappearing-opened', markDisappearingOpened);
    };
  }, [conversation, myId, onRefresh, otherId, session.accessToken, updateMessages, windowId]);
  const send = async () => {
    if (!text.trim() || !conversation) return;
    const body = text.trim();
    const clientMessageId = newClientMessageId();
    setText('');
    setSending(true);
    try {
      const result = await api.sendMessage(otherId, body, clientMessageId, windowId, session.accessToken, { replyToId: replyTo?.id || null, disappearAfterSeconds });
      upsertMessage(result.message);
      if (result.directAccessWindow) onDirectAccessOpened(result.directAccessWindow);
      setReplyTo(null);
      onRefresh();
    } catch (error) {
      setText(body);
      Alert.alert('Message failed', error instanceof Error ? error.message : 'Please retry.');
    } finally {
      setSending(false);
    }
  };
  const sendVoice = async (uri: string, duration: number, waveform: number[]) => {
    if (!conversation) return;
    setSending(true);
    try {
      const result = await api.sendVoiceMessage(otherId, { uri, name: uploadName(uri, 'voice', 'm4a'), type: audioMime(uri) }, { clientMessageId: newClientMessageId(), directAccessWindowId: windowId, waveform, disappearAfterSeconds }, session.accessToken);
      upsertMessage(result.message);
      if (result.directAccessWindow) onDirectAccessOpened(result.directAccessWindow);
      onRefresh();
    } finally {
      setSending(false);
    }
  };
  const sendVideoNote = async (asset: ImagePicker.ImagePickerAsset) => {
    if (!conversation || sending) return;
    try {
      const mimeType = videoMime(asset);
      setSending(true);
      const sent = await api.sendVideoNote(otherId, { uri: asset.uri, name: asset.fileName || uploadName(asset.uri, 'video-note', mimeType.includes('quicktime') ? 'mov' : mimeType.includes('webm') ? 'webm' : 'mp4'), type: mimeType }, { clientMessageId: newClientMessageId(), directAccessWindowId: windowId, disappearAfterSeconds }, session.accessToken);
      upsertMessage(sent.message);
      if (sent.directAccessWindow) onDirectAccessOpened(sent.directAccessWindow);
      setVideoRecorderOpen(false);
      onRefresh();
    } catch (error) {
      Alert.alert('Video note failed', error instanceof Error ? error.message : 'Please retry.');
    } finally {
      setSending(false);
    }
  };
  const acceptRequest = async () => {
    try {
      await api.acceptRequest(otherId, session.accessToken);
      setSelectedStatus('ACTIVE');
      onRefresh();
    } catch (error) {
      Alert.alert('Could not accept', error instanceof Error ? error.message : 'Please retry.');
    }
  };
  const openGifts = async () => {
    setGiftOpen(true);
    try { setGifts((await api.listChatGifts(otherId, session.accessToken)).gifts || []); }
    catch (error) { setGiftOpen(false); Alert.alert('Gifts unavailable', error instanceof Error ? error.message : 'Please retry.'); }
  };
  const openDirectAccess = async () => {
    if (!otherId || directOfferBusy) return;
    setAttachmentOpen(false);
    setDirectOfferBusy(true);
    try {
      const [offer, call] = await Promise.all([api.getDirectAccessOffer(otherId, session.accessToken), api.getPaidCallOffer(otherId, session.accessToken).catch(() => null)]);
      setDirectOfferAvailable(Boolean(offer.enabled));
      if (!offer.enabled) return Alert.alert('Direct Access unavailable', `${userName(conversation?.participant)} is not offering priority messages right now.`);
      setDirectOffer({ ...offer, ...(call ? { callEnabled: Boolean(call.enabled), callPriceStars: call.priceStars, callDurationMinutes: call.durationMinutes, priorityPriceStars: call.priorityPriceStars } : {}) });
      setDirectOfferOpen(true);
    } catch (error) { Alert.alert('Direct Access unavailable', error instanceof Error ? error.message : 'Please retry.'); }
    finally { setDirectOfferBusy(false); }
  };
  const openCallRequest = async () => {
    if (!otherId || directOfferBusy) return;
    setDirectOfferBusy(true);
    try {
      const [call, messageOffer] = await Promise.all([api.getPaidCallOffer(otherId, session.accessToken), api.getDirectAccessOffer(otherId, session.accessToken).catch(() => null)]);
      if (!call.enabled) return Alert.alert('Calls unavailable', `${userName(conversation?.participant)} is not accepting calls right now.`);
      setDirectOffer({ ...(messageOffer || {}), callEnabled: true, callPriceStars: call.priceStars, callDurationMinutes: call.durationMinutes, priorityPriceStars: call.priorityPriceStars, walletBalance: call.walletBalance });
      setDirectCallIntent(true);
      setDirectOfferOpen(true);
    } catch (error) { Alert.alert('Could not open call request', error instanceof Error ? error.message : 'Please retry.'); }
    finally { setDirectOfferBusy(false); }
  };
  const confirmDirectAccess = async (source: 'PAID' | 'PREMIUM_INCLUDED') => {
    if (directOfferBusy) return;
    setDirectOfferBusy(true);
    try {
      const opened = await api.openDirectAccessWindow(otherId, `mobile-da:${newClientMessageId()}`, source, session.accessToken);
      setDirectOfferAvailable(false);
      setDirectOfferOpen(false);
      onRefresh();
      onDirectAccessOpened(opened.window);
    } catch (error) { Alert.alert('Could not open Direct Access', error instanceof Error ? error.message : 'Please retry.'); }
    finally { setDirectOfferBusy(false); }
  };
  const sendGift = async (gift: ChatGift, giftMessage = '', visibility: 'EVERYONE' | 'RECIPIENT_ONLY' = 'EVERYONE') => {
    setSending(true);
    try {
      const result = await api.sendChatGift(otherId, gift.id, `mobile-gift:${newClientMessageId()}`, giftMessage, disappearAfterSeconds, session.accessToken, visibility);
      upsertMessage(result.message);
      onRefresh();
    } catch (error) { Alert.alert('Gift failed', error instanceof Error ? error.message : 'Please retry.'); throw error; }
    finally { setSending(false); }
  };
  const declineRequest = () => Alert.alert('Delete this request?', `The conversation with ${userName(conversation?.participant)} will be removed.`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { await api.declineRequest(otherId, session.accessToken); onRefresh(); onClose(); } }]);
  const performConversationAction = async (work: () => Promise<unknown>, failure: string, after?: () => void) => {
    if (actionBusy) return;
    setActionBusy(true);
    try { await work(); after?.(); onRefresh(); }
    catch (error) { Alert.alert(failure, error instanceof Error ? error.message : 'Please retry.'); }
    finally { setActionBusy(false); }
  };
  const runConversationOption = (action: ConversationOption) => {
    if (!conversation || actionBusy) return;
    const displayName = userName(conversation.participant);
    const firstName = displayName.split(/\s+/)[0] || conversation.participant?.username || 'account';
    if (action === 'share') {
      setOptionsOpen(false);
      const username = conversation.participant?.username;
      if (!username) return Alert.alert('Could not share profile', 'This account does not have a profile username.');
      const base = process.env.EXPO_PUBLIC_WEB_URL || 'https://atseen-frontend.vercel.app';
      void Share.share({ title: displayName, message: `${displayName}\n${base.replace(/\/$/, '')}/profile/${encodeURIComponent(username)}`, url: `${base.replace(/\/$/, '')}/profile/${encodeURIComponent(username)}` }).catch(() => Alert.alert('Could not share profile', 'Please retry.'));
      return;
    }
    if (action === 'mute') {
      setOptionsOpen(false);
      void performConversationAction(() => api.muteConversation(otherId, !muted, session.accessToken), 'Could not update notifications', () => setMuted((current) => !current));
      return;
    }
    if (action === 'archive') {
      setOptionsOpen(false);
      void performConversationAction(() => api.archiveConversation(otherId, !archived, session.accessToken), 'Could not archive this chat', () => { setArchived((current) => !current); onClose(); });
      return;
    }
    if (action === 'report') { setOptionsOpen(false); setReportOpen(true); return; }
    if (action === 'delete') {
      setOptionsOpen(false);
      setConfirmAction('delete');
      return;
    }
    setOptionsOpen(false);
    if (blockedByMe) {
      void performConversationAction(() => api.unblockMessageUser(otherId, session.accessToken), 'Could not unblock this account', () => setBlockedByMe(false));
      return;
    }
    setConfirmAction('block');
  };
  const confirmConversationAction = () => {
    const action = confirmAction;
    if (!action || actionBusy) return;
    if (action === 'delete') {
      void performConversationAction(() => api.deleteConversation(otherId, session.accessToken), 'Could not delete this chat', () => { setConfirmAction(null); onClose(); });
      return;
    }
    void performConversationAction(() => api.blockMessageUser(otherId, session.accessToken), 'Could not block this account', () => { setBlockedByMe(true); setConfirmAction(null); });
  };
  const messageMenu = (item: Message, mine: boolean) => {
    if (selectedMessageIds.size) {
      setSelectedMessageIds((current) => { const next = new Set(current); if (next.has(item.id)) next.delete(item.id); else next.add(item.id); return next; });
      return;
    }
    setActionMessage({ item, mine });
  };
  const runMessageAction = async (action: 'reply' | 'copy' | 'select' | 'forward' | 'delete' | 'report' | 'react', emoji?: string) => {
    const selectedAction = actionMessage;
    if (!selectedAction) return;
    const item = selectedAction.item;
    setActionMessage(null);
    try {
      if (action === 'reply') setReplyTo(item);
      else if (action === 'forward') setForwardMessages([item]);
      else if (action === 'copy') await Clipboard.setStringAsync(item.body || '');
      else if (action === 'select') setSelectedMessageIds(new Set([item.id]));
      else if (action === 'report') setReportMessageTarget(item);
      else if (action === 'react' && emoji) {
        const currentReaction = item.viewerReaction || item.reactions?.find((reaction) => String(reaction.userId) === myId)?.emoji;
        const removing = sameReaction(currentReaction, emoji);
        const setLocalReaction = (message: Message, reaction?: string) => ({
          ...message,
          reactions: [
            ...(message.reactions || []).filter((entry) => String(entry.userId) !== myId),
            ...(reaction ? [{ userId: myId, emoji: reaction }] : []),
          ],
          viewerReaction: reaction,
        });
        updateMessages((current) => current.map((message) => message.id === item.id ? setLocalReaction(message, removing ? undefined : emoji) : message));
        try {
          const result = removing
            ? await api.removeMessageReaction(item.id, session.accessToken)
            : await api.reactToMessage(item.id, emoji, session.accessToken);
          if (result.message) updateMessages((current) => current.map((message) => message.id === item.id ? { ...message, ...result.message, viewerReaction: removing ? undefined : emoji } : message));
        } catch (reason) {
          updateMessages((current) => current.map((message) => message.id === item.id ? setLocalReaction(message, currentReaction) : message));
          throw reason;
        }
        setActionMessage(null);
      } else if (action === 'delete') setDeleteMessageTarget(selectedAction);
    } catch (reason) { if (action === 'react') throw reason; Alert.alert('Action failed', reason instanceof Error ? reason.message : 'Please retry.'); }
  };
  const deleteSingleMessage = async (scope: 'me' | 'everyone') => {
    if (!deleteMessageTarget || deletingMessage || (scope === 'everyone' && !deleteMessageTarget.mine)) return;
    const item = deleteMessageTarget.item;
    setDeletingMessage(true);
    try {
      const result = await api.deleteMessage(item.id, scope, session.accessToken);
      updateMessages((current) => scope === 'me' ? current.filter((message) => message.id !== item.id) : current.map((message) => message.id === item.id ? { ...message, ...(result.message || {}), body: 'This message was deleted', deletedForEveryone: true } : message));
      setDeleteMessageTarget(null);
    } catch (reason) { Alert.alert('Delete failed', reason instanceof Error ? reason.message : 'Please retry.'); }
    finally { setDeletingMessage(false); }
  };
  const openDisappearing = async (item: Message) => {
    if (String(item.senderId) === myId || openingDisappearingRef.current || (item.disappearAfterSeconds === 0 && Boolean(item.openedAt))) return;
    openingDisappearingRef.current = true;
    try {
      const opened = (await api.openDisappearingMessage(item.id, session.accessToken)).message;
      setDisappearingViewer(opened);
      updateMessages((current) => current.map((message) => message.id === opened.id ? { ...message, openedAt: opened.openedAt, expiresAt: opened.expiresAt } : message));
    }
    catch (error) { Alert.alert('Message unavailable', error instanceof Error ? error.message : 'This message has expired.'); }
    finally { openingDisappearingRef.current = false; }
  };
  const deleteSelectedMessages = () => {
    const selected = messages.filter((message) => selectedMessageIds.has(message.id));
    if (!selected.length) return;
    const remove = async (scope: 'me' | 'everyone') => {
      await Promise.all(selected.map((message) => api.deleteMessage(message.id, scope, session.accessToken)));
      updateMessages((current) => scope === 'me' ? current.filter((message) => !selectedMessageIds.has(message.id)) : current.map((message) => selectedMessageIds.has(message.id) ? { ...message, body: 'This message was deleted', deletedAt: new Date().toISOString(), deletedForEveryone: true } : message));
      setSelectedMessageIds(new Set());
    };
    const allMine = selected.every((message) => String(message.senderId) === myId && !message.deletedAt);
    Alert.alert(`Delete ${selected.length} message${selected.length === 1 ? '' : 's'}`, 'Choose where the selected messages should be removed.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete for me', style: 'destructive', onPress: () => void remove('me').catch((reason) => Alert.alert('Delete failed', reason instanceof Error ? reason.message : 'Please retry.')) },
      ...(allMine ? [{ text: 'Unsend for everyone', style: 'destructive' as const, onPress: () => void remove('everyone').catch((reason) => Alert.alert('Delete failed', reason instanceof Error ? reason.message : 'Please retry.')) }] : []),
    ]);
  };
  const expireDisappearingLocally = useCallback((message: Message) => {
    updateMessages((current) => current.map((item) => item.id === message.id ? {
      ...item,
      body: 'Disappearing message',
      openedAt: message.openedAt || item.openedAt,
      expiresAt: message.expiresAt || new Date().toISOString(),
      image: undefined,
      audio: undefined,
      video: undefined,
      gift: undefined,
      sharedContent: undefined,
    } : item));
  }, [updateMessages]);
  const closeDisappearing = useCallback(async () => {
    const current = disappearingViewer;
    setDisappearingViewer(null);
    if (!current) return;
    if (current.disappearAfterSeconds === 0) {
      try {
        const consumed = await api.consumeDisappearingMessage(current.id, session.accessToken);
        expireDisappearingLocally(consumed.message || current);
      } catch {
        expireDisappearingLocally(current);
      }
    }
  }, [disappearingViewer, expireDisappearingLocally, session.accessToken]);
  useEffect(() => {
    if (!disappearingViewer?.expiresAt || disappearingViewer.disappearAfterSeconds === 0) return undefined;
    const remaining = Math.max(0, new Date(disappearingViewer.expiresAt).getTime() - Date.now());
    const timer = setTimeout(() => {
      expireDisappearingLocally(disappearingViewer);
      setDisappearingViewer(null);
    }, remaining);
    return () => clearTimeout(timer);
  }, [disappearingViewer, expireDisappearingLocally]);
  const renderMessage = ({ item, index }: { item: Message; index: number }) => {
    const mine = String(item.senderId) === myId;
    const mediaActive = Boolean(conversation) && visibleMessageIds.includes(item.id) && !giftViewer && !disappearingViewer && !videoRecorderOpen;
    const showDay = index === 0 || messageDayKey(messages[index - 1]?.createdAt) !== messageDayKey(item.createdAt);
    const deleted = Boolean(item.deletedAt || item.deletedForEveryone);
    const image = resolveMediaUrl(item.image?.url || item.sharedContent?.imageUrl || '');
    const reaction = item.viewerReaction || item.reactions?.[0]?.emoji;
    const storyImage = resolveMediaUrl(item.storyReply?.imageUrl || '');
    if (deleted) {
      return <>{showDay ? <MessageDaySeparator createdAt={item.createdAt} /> : null}<View style={[styles.bubbleWrap, mine && styles.bubbleWrapMine]}>
        <Pressable onLongPress={() => messageMenu(item, mine)} style={[styles.bubble, styles.deletedBubble]}>
          <View style={styles.deletedMessage}>
            <PrototypeIcon color={colors.faint} name="delete" size={15} />
            <Text style={styles.deletedMessageText}>This message was deleted</Text>
          </View>
          <Text style={styles.bubbleTime}>{messageClock(item.createdAt)}</Text>
        </Pressable>
      </View></>;
    }
    if (item.mediaType === 'gift' && item.gift) {
      const chatGift = { id: String(item.gift.giftId || item.gift.id || item.id), name: item.gift.name || 'Gift', stars: Number(item.gift.stars || 0), ...item.gift } as ChatGift;
      return <>{showDay ? <MessageDaySeparator createdAt={item.createdAt} /> : null}<View style={styles.giftMessageCenter}><Pressable onLongPress={() => messageMenu(item, mine)} onPress={() => setGiftViewer(item)} style={styles.animatedGiftCard}><GiftArt active={mediaActive} gift={chatGift} style={styles.animatedGiftArt} /><Text style={styles.animatedGiftName}>{chatGift.name}</Text><View style={styles.animatedGiftMeta}><Text style={styles.animatedGiftFrom}>{mine ? 'Gift from you' : `Gift from @${conversation?.participant?.username || 'user'}`} · </Text><CoinAmount color={colors.faint} size={9} value={chatGift.stars} /></View>{item.body && item.body !== chatGift.name ? <Text style={styles.animatedGiftNote}>“{item.body}”</Text> : null}<Text style={styles.animatedGiftPlay}>tap to play</Text><Text style={styles.animatedGiftReceipt}>{messageClock(item.createdAt)}{mine ? item.readAt ? ' · ✓✓' : ' · ✓' : ''}</Text></Pressable></View></>;
    }
    const ticket = item.sharedContent?.contentType === 'ticket' ? memberTicketData({ memberNumber: item.sharedContent.ticket?.number, city: item.sharedContent.ticket?.city, joinedAt: item.sharedContent.ticket?.joinedAt }) : null;
    if (ticket) return <>{showDay ? <MessageDaySeparator createdAt={item.createdAt} /> : null}<Pressable onPress={() => selectedMessageIds.size ? messageMenu(item, mine) : undefined} style={[styles.bubbleWrap, mine && styles.bubbleWrapMine, selectedMessageIds.has(item.id) && styles.selectedMessageWrap]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Open shared member ticket profile" onLongPress={() => messageMenu(item, mine)} onPress={() => { const route = item.sharedContent?.route; if (selectedMessageIds.size) messageMenu(item, mine); else if (route?.startsWith('/profile/')) openAppLink(route).catch(() => Alert.alert('Could not open profile', 'Please try again.')); }} style={{ maxWidth: '84%' }}>
        {item.replyTo ? <View style={styles.replyQuote}><Text style={styles.replyName}>{item.replyTo.senderId === myId ? 'You' : userName(conversation?.participant)}</Text><Text numberOfLines={1} style={styles.replyBody}>{item.replyTo.body}</Text></View> : null}
        {item.forwarded ? <Text style={styles.forwarded}>Forwarded</Text> : null}
        {item.body ? <Text style={[styles.bubbleText, { color: '#FFF', marginBottom: 6 }]}>{item.body}</Text> : null}
        <TicketChatCard ticket={ticket} title={item.sharedContent?.title} previewText={item.sharedContent?.previewText} width={270} />
        <View style={styles.bubbleMeta}><Text style={styles.bubbleMetaTime}>{messageClock(item.createdAt)}</Text>{mine ? <ReceiptTicks read={Boolean(item.readAt)} /> : null}</View>
        {reaction ? <View style={[styles.reactionBadge, mine && styles.reactionBadgeMine]}><MessageReactionGlyph emoji={reaction} size={14} textStyle={styles.reactionText} /></View> : null}
      </Pressable>
      {selectedMessageIds.size ? <View style={[styles.messageSelectionMark, selectedMessageIds.has(item.id) && styles.messageSelectionMarkActive]}>{selectedMessageIds.has(item.id) ? <Ionicons color={colors.bg} name="checkmark" size={13} /> : null}</View> : null}
    </Pressable></>;
    return <>{showDay ? <MessageDaySeparator createdAt={item.createdAt} /> : null}<Pressable onPress={() => selectedMessageIds.size ? messageMenu(item, mine) : undefined} style={[styles.bubbleWrap, mine && styles.bubbleWrapMine, selectedMessageIds.has(item.id) && styles.selectedMessageWrap]}>
      {item.storyReply ? <View style={[styles.storyReplyWrap, mine && styles.bubbleWrapMine]}><Text style={styles.storyReplyLabel}>{item.storyReply.worldId ? (mine ? 'You replied to their World story' : 'Replied to your World story') : (mine ? 'You reacted to their story' : 'Reacted to your story')}</Text><Pressable onLongPress={() => messageMenu(item, mine)} style={styles.storyReplyCard}>{storyImage ? <Image source={{ uri: storyImage }} style={styles.storyReplyImage} /> : <View style={styles.storyUnavailable}><Ionicons color={colors.faint} name="time-outline" size={24} /><Text style={styles.storyUnavailableText}>Story unavailable</Text></View>}<Text style={styles.storyTime}>{relativeTime(item.createdAt)} {mine ? '✓✓' : ''}</Text></Pressable>{item.storyReply.worldId ? <View style={[styles.bubble, mine && styles.bubbleMine]}><Text style={styles.bubbleText}>{item.body}</Text></View> : <Text style={[styles.storyReaction, mine && styles.storyReactionMine]}>{item.storyReply.reaction || '❤️'}</Text>}</View> : <Pressable onLongPress={() => messageMenu(item, mine)} style={[styles.bubble, item.mediaType === 'gift' && styles.giftMessageBubble, item.mediaType === 'video' && styles.videoMessageShell, mine && item.mediaType !== 'video' && styles.bubbleMine]}>
        {item.replyTo ? <View style={[styles.replyQuote, mine && styles.replyQuoteMine]}><Text style={[styles.replyName, mine && styles.bubbleTextMine]}>{item.replyTo.senderId === myId ? 'You' : userName(conversation?.participant)}</Text><Text numberOfLines={1} style={[styles.replyBody, mine && styles.mediaDurationMine]}>{item.replyTo.body}</Text></View> : null}
        {item.forwarded ? <Text style={[styles.forwarded, mine && styles.mediaDurationMine]}>Forwarded</Text> : null}
        {item.disappearAfterSeconds !== null && item.disappearAfterSeconds !== undefined ? <Pressable disabled={mine || Boolean(item.expiresAt && new Date(item.expiresAt).getTime() <= Date.now())} onPress={() => openDisappearing(item)} style={styles.disappearingBubble}><Ionicons color={mine ? colors.bg : colors.blue} name="time-outline" size={22} /><View><Text style={[styles.videoTitle, mine && styles.videoTitleMine]}>{item.expiresAt && new Date(item.expiresAt).getTime() <= Date.now() ? 'Disappearing message expired' : item.openedAt ? 'Disappearing message opened' : mine ? 'Disappearing message sent' : 'Open disappearing message'}</Text><Text style={[styles.mediaDuration, mine && styles.mediaDurationMine]}>{item.disappearAfterSeconds === 0 ? 'View once' : `${item.disappearAfterSeconds} seconds`}{!mine && !item.openedAt ? ' · tap to view' : ''}</Text></View></Pressable> : <>{image ? <Image source={{ uri: image }} style={styles.messageImage} /> : null}{item.mediaType === 'gift' && item.gift ? <View style={styles.giftBubble}>{item.gift.imageUrl ? <Image resizeMode="contain" source={{ uri: resolveMediaUrl(item.gift.imageUrl) }} style={styles.giftBubbleArt} /> : null}<Text style={[styles.videoTitle, mine && styles.videoTitleMine]}>{mine ? 'You sent' : 'You received'} {item.gift.name}</Text><Text style={[styles.giftBubblePrice, mine && styles.mediaDurationMine]}><CoinIcon size={11} /> {Number(item.gift.stars || 0).toLocaleString()}</Text></View> : item.mediaType === 'audio' ? <VoiceBubble active={mediaActive} audio={item.audio} mine={mine} /> : item.mediaType === 'video' ? <VideoBubble active={mediaActive} mine={mine} video={item.video} /> : <Text style={[styles.bubbleText, mine && styles.bubbleTextMine]}>{preview(item)}</Text>}</>}
        <View style={styles.bubbleMeta}><Text style={[styles.bubbleMetaTime, mine && styles.bubbleTimeMine]}>{messageClock(item.createdAt)}</Text>{mine ? <ReceiptTicks read={Boolean(item.readAt)} /> : null}</View>
        {reaction ? <View style={[styles.reactionBadge, mine && styles.reactionBadgeMine]}><MessageReactionGlyph emoji={reaction} size={14} textStyle={styles.reactionText} /></View> : null}
      </Pressable>}
      {selectedMessageIds.size ? <View style={[styles.messageSelectionMark, selectedMessageIds.has(item.id) && styles.messageSelectionMarkActive]}>{selectedMessageIds.has(item.id) ? <Ionicons color={colors.bg} name="checkmark" size={13} /> : null}</View> : null}
    </Pressable></>;
  };
  const isRequest = selectedStatus === 'REQUEST' || conversation?.requestReceived;
  const activeDirectWindow = conversation?.directAccessWindow;
  const directHoursLeft = activeDirectWindow?.expiresAt ? Math.max(0, Math.ceil((new Date(activeDirectWindow.expiresAt).getTime() - Date.now()) / 3600000)) : 0;
  const directViewerIsFan = Boolean(activeDirectWindow && String(activeDirectWindow.fanId) === myId);
  const directMessagesLeft = activeDirectWindow ? Number(activeDirectWindow.messagesRemaining ?? Math.max(0, Number(activeDirectWindow.fanMessageLimit || 3) - Number(activeDirectWindow.fanMessagesUsed || 0))) : 0;
  const directEnded = Boolean(activeDirectWindow && (directHoursLeft <= 0 || ['CLOSED', 'EXPIRED'].includes(String(activeDirectWindow.status)) || activeDirectWindow.settlementStatus === 'REFUNDED'));
  const timelineItems = useMemo(() => [
    ...messages.map((message, messageIndex) => ({ id: `message:${message.id}`, kind: 'message' as const, createdAt: message.createdAt, message, messageIndex })),
    ...paidCalls.map((call) => ({ id: `call:${call.id}`, kind: 'call' as const, createdAt: call.createdAt, call })),
  ].sort((left, right) => new Date(left.createdAt || 0).getTime() - new Date(right.createdAt || 0).getTime()), [messages, paidCalls]);
  return <Modal animationType="slide" visible={Boolean(conversation)} onRequestClose={onClose}>
    <View style={[styles.safe, { paddingTop: Math.max(insets.top, 10), paddingBottom: Math.max(insets.bottom, 10) }]}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.chatScreen}>
      <View style={styles.chatHeader}><Pressable accessibilityLabel="Back to inbox" hitSlop={8} onPress={onClose}><Ionicons color={colors.text} name="chevron-back" size={22} /></Pressable><Avatar size={40} user={conversation?.participant} /><View style={styles.chatTitleWrap}><View style={styles.chatNameLine}><Text numberOfLines={1} style={styles.chatTitle}>{userName(conversation?.participant)}</Text><MemberBadges user={badgeParticipant || conversation?.participant} />{conversation?.participant?.isVerified || conversation?.participant?.verified ? <Ionicons color={colors.blue} name="checkmark-circle" size={14} /> : null}</View><Text numberOfLines={1} style={styles.chatSub}>{conversation?.participant?.lastSeenAt ? `Last seen ${relativeTime(conversation.participant.lastSeenAt)}` : conversation?.directAccessWindow ? `Direct Access · ${daLabel(conversation.directAccessWindow)}` : isRequest ? 'Message request' : 'no reply history yet'}</Text></View><Pressable accessibilityLabel="Request an audio call" disabled={directOfferBusy} onPress={() => void openCallRequest()} style={styles.headerIcon}>{directOfferBusy && directCallIntent ? <ActivityIndicator color={colors.blue} size="small" /> : <Ionicons color={colors.blue} name="call-outline" size={18} />}</Pressable><Pressable accessibilityLabel="Conversation options" onPress={() => setOptionsOpen(true)} style={styles.headerIcon}><Ionicons color={colors.muted} name="ellipsis-horizontal" size={20} /></Pressable></View>
      <FlatList initialNumToRender={10} maxToRenderPerBatch={5} windowSize={7} onViewableItemsChanged={onVisibleMessages} viewabilityConfig={messageViewability} ref={listRef} contentContainerStyle={styles.chatList} data={timelineItems} keyExtractor={(item) => item.id} ListHeaderComponent={<View style={styles.chatIntro}><View style={styles.aiNotice}><SeenEye color={colors.blue} size={12} /><Text style={styles.aiNoticeText}>Use AI to expand judgment, not replace it.</Text></View><Text style={styles.aiQuote}>“AI builder explaining useful tools, responsible workflows, and the future without the hype.”</Text><Text style={styles.noReply}>{loading ? 'Syncing messages…' : 'no reply history yet.'}</Text><Text style={styles.privateNotice}>Text messages are private between you and this creator.</Text><View style={styles.dayChip}><Text style={styles.dayChipText}>Today</Text></View></View>} ListEmptyComponent={<View />} onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })} renderItem={({ item }) => item.kind === 'call' ? <PaidCallCards calls={[item.call]} myId={myId} onRefresh={loadPaidCalls} /> : renderMessage({ item: item.message, index: item.messageIndex })} />
      {activeDirectWindow ? <View style={styles.directThreadState}><Ionicons color={directEnded ? colors.faint : colors.blue} name={directEnded ? 'lock-closed-outline' : 'flash-outline'} size={14} /><Text style={styles.directThreadStateText}>{directEnded ? `Direct Access ended${activeDirectWindow.settlementStatus === 'REFUNDED' ? ' · coins refunded' : ''}` : `Direct Access · ${directHoursLeft}h left${directViewerIsFan ? ` · ${directMessagesLeft}/${activeDirectWindow.fanMessageLimit || 3} messages left` : ''}`}</Text></View> : null}
      {isRequest ? <View style={styles.requestPanel}><Text style={styles.requestTitle}>Accept this message request?</Text><Text style={styles.requestCopy}>They won’t know you’ve seen it until you accept.</Text><View style={styles.requestActions}><Pressable onPress={declineRequest} style={styles.requestDecline}><Text style={styles.requestDeclineText}>Delete</Text></Pressable><Pressable onPress={acceptRequest} style={styles.requestAccept}><Text style={styles.requestAcceptText}>Accept</Text></Pressable></View></View> : <View style={styles.composerWrap}>{replyTo ? <View style={styles.replyPreview}><Ionicons color={colors.blue} name="return-up-back" size={17} /><View style={styles.replyPreviewCopy}><Text style={styles.replyPreviewTitle}>Replying to {replyTo.senderId === myId ? 'yourself' : userName(conversation?.participant)}</Text><Text numberOfLines={1} style={styles.replyPreviewBody}>{preview(replyTo)}</Text></View><Pressable onPress={() => setReplyTo(null)}><Ionicons color={colors.faint} name="close" size={19} /></Pressable></View> : null}<View style={styles.inputBar}><Pressable accessibilityLabel="Open attachment options" disabled={sending} onPress={() => setAttachmentOpen(true)} style={styles.composerOutsideAction}><Ionicons color={disappearAfterSeconds !== null ? colors.blue : colors.muted} name="attach-outline" size={23} /></Pressable><View style={styles.composerPill}><TextInput multiline onChangeText={setText} placeholder="Message" placeholderTextColor={colors.faint} style={styles.messageInput} value={text} /></View>{text.trim() ? <Pressable accessibilityLabel="Send message" disabled={sending} onPress={send} style={styles.sendButton}>{sending ? <ActivityIndicator color={colors.bg} size="small" /> : <Ionicons color={colors.bg} name="send" size={17} />}</Pressable> : <VoiceComposer disabled={sending} onSend={sendVoice} />}</View>{directOfferAvailable && !conversation?.directAccessWindow ? <Pressable accessibilityLabel="Open Direct Access priority message" disabled={directOfferBusy} onPress={() => void openDirectAccess()}><Text style={styles.priorityFooter}><Text style={styles.priorityStrong}>Priority message</Text> · Direct Access — guaranteed answer ›</Text></Pressable> : null}</View>}
      {blockedByMe || blockedMe ? <View style={styles.blockedConversationPanel}><Text style={styles.blockedConversationText}>{blockedByMe ? 'You blocked this account. Unblock them to send messages.' : 'Messaging is unavailable for this conversation.'}</Text>{blockedByMe ? <Pressable disabled={actionBusy} onPress={() => runConversationOption('block')} style={styles.unblockButton}><Text style={styles.unblockButtonText}>Unblock</Text></Pressable> : null}</View> : null}
      <UniversalGiftPicker busy={sending} gifts={gifts} onClose={() => setGiftOpen(false)} onSend={sendGift} person={conversation?.participant} visible={giftOpen} />
      <Modal animationType="fade" statusBarTranslucent visible={Boolean(giftViewer)} onRequestClose={() => setGiftViewer(null)}><Pressable onPress={() => setGiftViewer(null)} style={styles.giftViewer}><GiftArt celebration loopCelebration gift={{ id: String(giftViewer?.gift?.giftId || giftViewer?.id || ''), name: giftViewer?.gift?.name || 'Gift', stars: Number(giftViewer?.gift?.stars || 0), ...(giftViewer?.gift || {}) } as ChatGift} style={styles.giftViewerArt} /><Text style={styles.giftViewerTitle}>{giftViewer?.gift?.name}</Text>{giftViewer?.gift?.caption ? <Text style={styles.giftViewerCaption}>“{giftViewer.gift.caption}”</Text> : null}<View style={styles.giftViewerMeta}><Text style={styles.giftViewerFor}>{String(giftViewer?.senderId) === myId ? `for ${userName(conversation?.participant).split(/\s+/)[0] || 'them'}` : 'for you'} · </Text><CoinAmount color="#D2A43D" size={10} value={Number(giftViewer?.gift?.stars || 0)} /></View><Text style={styles.giftViewerClose}>Tap anywhere to close</Text></Pressable></Modal>
      <AttachmentSheet visible={attachmentOpen} onClose={() => setAttachmentOpen(false)} onDisappear={() => { setAttachmentOpen(false); setTimerOpen(true); }} onGift={() => { setAttachmentOpen(false); void openGifts(); }} onVideo={() => { setAttachmentOpen(false); setVideoRecorderOpen(true); }} onPriority={() => void openDirectAccess()} priorityAvailable={directOfferAvailable && !conversation?.directAccessWindow} />
      <VideoCircleRecorder busy={sending} onClose={() => setVideoRecorderOpen(false)} onSend={sendVideoNote} visible={videoRecorderOpen} />
      <TimerSheet onClose={() => setTimerOpen(false)} onSelect={setDisappearAfterSeconds} selected={disappearAfterSeconds} visible={timerOpen} />
      <DirectAccessOfferScreen busy={directOfferBusy} callOnly={directCallIntent} offer={directOffer} openCallForm={directCallIntent} onClose={() => { setDirectOfferOpen(false); setDirectCallIntent(false); }} onRequestCall={async (topic, priority) => { if (directOfferBusy) return; setDirectOfferBusy(true); try { const result = await api.requestPaidCall(otherId, 'AUDIO', `mobile-call:${newClientMessageId()}`, topic, priority, session.accessToken); setDirectOfferOpen(false); setDirectCallIntent(false); if (result.call) DeviceEventEmitter.emit('paid-call:requested', { call: result.call, person: conversation?.participant }); } catch (error) { Alert.alert('Could not request call', error instanceof Error ? error.message : 'Please retry.'); } finally { setDirectOfferBusy(false); } }} onUnlock={confirmDirectAccess} person={conversation?.participant} visible={directOfferOpen} />
      {livePresence?.active_now || participantAtSeen || participantStatus ? <View pointerEvents="none" style={styles.chatPresenceLine}>{livePresence?.active_now ? <View style={styles.chatActiveNow}><View style={styles.chatActiveDot} /><Text style={styles.chatActiveText}>Active now</Text></View> : null}{participantAtSeen || participantStatus ? <View style={styles.chatStatusPill}>{participantStatusIcon ? <Text style={styles.chatStatusIcon}>{participantStatusIcon}</Text> : null}<Text numberOfLines={1} style={styles.chatStatusText}>{participantAtSeen && !participantStatus ? 'At seen' : participantStatus}</Text></View> : null}</View> : null}
      {selectedMessageIds.size ? <View style={[styles.selectionToolbar, { paddingBottom: Math.max(insets.bottom, 10) }]}><Pressable accessibilityLabel="Cancel selection" onPress={() => setSelectedMessageIds(new Set())} style={styles.selectionToolbarButton}><Ionicons color={colors.text} name="close" size={22} /></Pressable><Text style={styles.selectionToolbarCount}>{selectedMessageIds.size} selected</Text><Pressable accessibilityLabel="Forward selected messages" onPress={() => setForwardMessages(messages.filter((message) => selectedMessageIds.has(message.id)))} style={styles.selectionToolbarButton}><Ionicons color={colors.blue} name="arrow-redo-outline" size={21} /></Pressable><Pressable accessibilityLabel="Delete selected messages" onPress={deleteSelectedMessages} style={styles.selectionToolbarButton}><Ionicons color="#F17878" name="trash-outline" size={20} /></Pressable></View> : null}
      <MessageActionSheet item={actionMessage?.item || null} mine={Boolean(actionMessage?.mine)} onAction={runMessageAction} onClose={() => setActionMessage(null)} selectedReaction={actionMessage?.item.viewerReaction || actionMessage?.item.reactions?.find((reaction) => String(reaction.userId) === myId)?.emoji} />
      <DeleteMessageSheet busy={deletingMessage} mine={Boolean(deleteMessageTarget?.mine)} onClose={() => setDeleteMessageTarget(null)} onDelete={(scope) => void deleteSingleMessage(scope)} visible={Boolean(deleteMessageTarget)} />
      <ConversationOptionsSheet archived={archived} blocked={blockedByMe} busy={actionBusy} muted={muted} name={conversation?.participant?.username || userName(conversation?.participant)} onAction={runConversationOption} onClose={() => setOptionsOpen(false)} visible={optionsOpen} />
      <UniversalReportSheet title="Report conversation" onClose={() => setReportOpen(false)} onSubmit={async (reason) => { await api.reportConversation(otherId, reason, session.accessToken); onRefresh(); }} visible={reportOpen} />
      <UniversalReportSheet title="Report message" onClose={() => setReportMessageTarget(null)} onSubmit={async (reason) => { if (!reportMessageTarget) return; await api.reportMessage(reportMessageTarget.id, reason, '', session.accessToken); }} visible={Boolean(reportMessageTarget)} />
      <ConversationConfirmSheet busy={actionBusy} firstName={(userName(conversation?.participant).split(/\s+/)[0] || conversation?.participant?.username || 'account')} onCancel={() => setConfirmAction(null)} onConfirm={confirmConversationAction} type={confirmAction} />
      <NewMessageModal onClose={() => setForwardMessages([])} onSelect={async (target) => { if (!forwardMessages.length) return; try { await Promise.all(forwardMessages.map((message) => api.forwardMessage(message.id, [{ id: target.id, type: 'direct' }], session.accessToken))); setForwardMessages([]); setSelectedMessageIds(new Set()); Alert.alert('Forwarded', `${forwardMessages.length} message${forwardMessages.length === 1 ? '' : 's'} sent to ${userName(target.participant)}.`); } catch (error) { Alert.alert('Forward failed', error instanceof Error ? error.message : 'Please retry.'); } }} session={session} title={forwardMessages.length > 1 ? `Forward ${forwardMessages.length} messages` : "Forward message"} visible={Boolean(forwardMessages.length)} />
      <Modal animationType="fade" statusBarTranslucent visible={Boolean(disappearingViewer)} onRequestClose={() => void closeDisappearing()}><View style={styles.disappearingViewer}><View style={[styles.viewerHead, { paddingTop: Math.max(insets.top, 12), minHeight: 66 + Math.max(insets.top, 12) }]}><Avatar size={36} user={conversation?.participant} /><View style={styles.chatTitleWrap}><Text numberOfLines={1} style={styles.chatTitle}>{userName(conversation?.participant)}</Text><Text numberOfLines={1} style={styles.chatSub}>{disappearingViewer?.disappearAfterSeconds === 0 ? 'View once' : `${disappearingViewer?.disappearAfterSeconds || 0} seconds`}</Text></View><Pressable accessibilityLabel="Close disappearing message" hitSlop={10} onPress={() => void closeDisappearing()} style={styles.viewerClose}><Ionicons color={colors.text} name="close" size={24} /></Pressable></View><View style={styles.viewerContent}>{disappearingViewer?.image?.url ? <Image resizeMode="contain" source={{ uri: resolveMediaUrl(disappearingViewer.image.url) }} style={styles.viewerMedia} /> : disappearingViewer?.audio?.url ? <View style={styles.viewerVoice}><VoiceBubble audio={disappearingViewer.audio} mine={false} /></View> : disappearingViewer?.gift?.imageUrl ? <Image resizeMode="contain" source={{ uri: resolveMediaUrl(disappearingViewer.gift.imageUrl) }} style={styles.viewerMedia} /> : <Text style={styles.viewerText}>{preview(disappearingViewer || undefined)}</Text>}</View></View></Modal>
    </KeyboardAvoidingView></View>
  {nativeDestination}</Modal>;
}

export function GroupChatModal({ group: initialGroup, onClose, onRefresh, session }: { group: MessageGroup | null; onClose: () => void; onRefresh: () => void; session: Session }) {
  const insets = useSafeAreaInsets();
  const { visibleIds: visibleMessageIds, viewabilityConfig: messageViewability, onViewableItemsChanged: onVisibleMessages } = useVisibleItemIds<Message>(initialGroup?.id || '', row => row.id);
  const [group, setGroup] = useState<MessageGroup | null>(initialGroup);
  const [messages, setMessages] = useState<Message[]>([]);
  const [actionMessage, setActionMessage] = useState<{ item: Message; mine: boolean } | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const listRef = useRef<FlatList<Message>>(null);
  const initiallyPositionedRef = useRef('');
  const myId = String(session.user.id || session.user._id || '');
  const id = initialGroup?.id || '';
  const load = useCallback(async () => { if (!id) return; try { const result = await api.listGroupMessages(id, session.accessToken); setGroup(result.group || initialGroup); setNameDraft(result.group?.name || initialGroup?.name || ''); setMessages(result.messages || []); onRefresh(); } catch (error) { Alert.alert('Could not open group', error instanceof Error ? error.message : 'Please retry.'); } }, [id, initialGroup, onRefresh, session.accessToken]);
  useEffect(() => { setGroup(initialGroup); setNameDraft(initialGroup?.name || ''); if (initialGroup) load(); }, [initialGroup, load]);
  useEffect(() => {
    if (!initialGroup || !messages.length) return undefined;
    if (initiallyPositionedRef.current === id) return undefined;
    initiallyPositionedRef.current = id;
    const positionAtLatest = () => listRef.current?.scrollToEnd({ animated: false });
    const layoutTimer = setTimeout(positionAtLatest, 0);
    const contentTimer = setTimeout(positionAtLatest, 140);
    return () => { clearTimeout(layoutTimer); clearTimeout(contentTimer); };
  }, [initialGroup, messages.length]);
  useEffect(() => { if (!initialGroup) return undefined; const socket = getMessageSocket(session.accessToken); if (!socket) return undefined; const receive = ({ groupId, message }: { groupId?: string; message?: Message }) => { if (String(groupId) !== id || !message?.id) return; setMessages((current) => current.some((item) => item.id === message.id ? true : false) ? current : [...current, message]); }; const deleted = ({ groupId, messageId, scope, hiddenForUserId }: { groupId?: string; messageId?: string; scope?: string; hiddenForUserId?: string }) => { if (String(groupId) !== id || !messageId) return; setMessages((current) => scope === 'me' && hiddenForUserId === myId ? current.filter((item) => item.id !== messageId) : current.map((item) => item.id === messageId ? { ...item, body: 'This message was deleted', deletedAt: new Date().toISOString() } : item)); }; socket.on('group:message', receive); socket.on('group:message-deleted', deleted); return () => { socket.off('group:message', receive); socket.off('group:message-deleted', deleted); }; }, [id, initialGroup, myId, session.accessToken]);
  useEffect(() => {
    if (!initialGroup) return;
    const socket = getMessageSocket(session.accessToken);
    if (!socket) return;
    const receive = (event: { groupId: string; messageId: string; reactions: NonNullable<Message['reactions']> }) => {
      if (String(event.groupId) !== id) return;
      const update = (item: Message) => item.id === event.messageId ? { ...item, reactions: event.reactions, viewerReaction: event.reactions.find(entry => String(entry.userId) === myId)?.emoji } : item;
      setMessages(rows => rows.map(update));
      setActionMessage(current => current ? { ...current, item: update(current.item) } : current);
    };
    socket.on('group:reaction', receive);
    return () => { socket.off('group:reaction', receive); };
  }, [id, initialGroup, myId, session.accessToken]);
  const append = (message: Message) => { setMessages((current) => [...current, message]); onRefresh(); };
  const send = async () => { const body = text.trim(); if (!body || busy) return; setText(''); setBusy(true); try { append((await api.sendGroupMessage(id, body, newClientMessageId(), null, session.accessToken)).message); } catch (error) { setText(body); Alert.alert('Message failed', error instanceof Error ? error.message : 'Please retry.'); } finally { setBusy(false); } };
  const image = async () => { const permission = await ImagePicker.requestMediaLibraryPermissionsAsync(); if (!permission.granted) return; const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: .82 }); if (result.canceled || !result.assets[0]) return; const asset = result.assets[0]; const type = imageMime(asset); setBusy(true); try { append((await api.sendGroupImage(id, { uri: asset.uri, name: asset.fileName || uploadName(asset.uri, 'group-photo', type.includes('png') ? 'png' : 'jpg'), type }, newClientMessageId(), session.accessToken)).message); } finally { setBusy(false); } };
  const voice = async (uri: string, _duration: number, waveform: number[]) => { const result = await api.sendGroupVoice(id, { uri, name: uploadName(uri, 'voice', 'm4a'), type: audioMime(uri) }, newClientMessageId(), waveform, session.accessToken); append(result.message); };
  const video = async () => { const permission = await ImagePicker.requestCameraPermissionsAsync(); if (!permission.granted) return; const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['videos'], cameraType: ImagePicker.CameraType.front, videoMaxDuration: 60, quality: .7 }); if (result.canceled || !result.assets[0]) return; const asset = result.assets[0]; const type = videoMime(asset); setBusy(true); try { append((await api.sendGroupVideo(id, { uri: asset.uri, name: asset.fileName || uploadName(asset.uri, 'group-video', 'mp4'), type }, newClientMessageId(), session.accessToken)).message); } finally { setBusy(false); } };
  const deleteMenu = (item: Message, mine: boolean) => Alert.alert('Message', undefined, [ { text: 'Delete for me', style: 'destructive' as const, onPress: async () => { await api.deleteGroupMessage(item.id, 'me', session.accessToken); setMessages((current) => current.filter((message) => message.id !== item.id)); } }, ...(mine ? [{ text: 'Unsend for everyone', style: 'destructive' as const, onPress: async () => { await api.deleteGroupMessage(item.id, 'everyone', session.accessToken); setMessages((current) => current.map((message) => message.id === item.id ? { ...message, body: 'This message was deleted', deletedAt: new Date().toISOString() } : message)); } }] : []), { text: 'Cancel', style: 'cancel' as const }]);
  const saveName = async () => { if (!group || !nameDraft.trim()) return; try { const result = await api.updateMessageGroup(group.id, { name: nameDraft.trim() }, session.accessToken); setGroup(result.group || { ...group, name: nameDraft.trim() }); onRefresh(); } catch (error) { Alert.alert('Rename failed', error instanceof Error ? error.message : 'Please retry.'); } };
  const changeGroupPhoto = async () => { const permission = await ImagePicker.requestMediaLibraryPermissionsAsync(); if (!permission.granted) return; const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: .82, allowsEditing: true, aspect: [1, 1] }); if (result.canceled || !result.assets[0]) return; const asset = result.assets[0]; const type = imageMime(asset); try { await api.updateMessageGroupAvatar(id, { uri: asset.uri, name: asset.fileName || uploadName(asset.uri, 'group', type.includes('png') ? 'png' : 'jpg'), type }, session.accessToken); setGroup((current) => current ? { ...current, avatarUrl: asset.uri } : current); onRefresh(); } catch (error) { Alert.alert('Photo update failed', error instanceof Error ? error.message : 'Please retry.'); } };
  const memberMenu = (member: User) => { const memberId = String(member.id || member._id || ''); const admin = group?.admins?.includes(memberId); Alert.alert(userName(member), undefined, [{ text: admin ? 'Remove as admin' : 'Make admin', onPress: async () => { await api.setMessageGroupAdmin(id, memberId, !admin, session.accessToken); load(); } }, { text: 'Remove from group', style: 'destructive', onPress: async () => { await api.removeMessageGroupMember(id, memberId, session.accessToken); load(); } }, { text: 'Cancel', style: 'cancel' }]); };
  const menu = (item: Message, mine: boolean) => setActionMessage({ item, mine });
  const groupMessageAction = async (action: string, emoji?: string) => {
    if (!actionMessage) return;
    const { item, mine } = actionMessage;
    if (action === 'react' && emoji) {
      const selected = item.viewerReaction || item.reactions?.find(entry => String(entry.userId) === myId)?.emoji;
      const removing = sameReaction(selected, emoji);
      const result = removing ? await api.removeGroupMessageReaction(item.id, session.accessToken) : await api.reactToGroupMessage(item.id, emoji, session.accessToken);
      setMessages(rows => rows.map(row => row.id === item.id ? { ...row, reactions: result.reactions, viewerReaction: removing ? undefined : emoji } : row));
      setActionMessage(null);
    } else if (action === 'delete') { setActionMessage(null); deleteMenu(item, mine); }
  };
  const groupAction = () => Alert.alert(group?.name || 'Group', undefined, [{ text: 'Change group photo', onPress: changeGroupPhoto }, { text: group?.muted ? 'Unmute notifications' : 'Mute notifications', onPress: async () => { await api.muteMessageGroup(id, !group?.muted, session.accessToken); setGroup((current) => current ? { ...current, muted: !current.muted } : current); } }, { text: group?.archived ? 'Move to inbox' : 'Archive group', onPress: async () => { await api.archiveMessageGroup(id, !group?.archived, session.accessToken); onRefresh(); } }, { text: 'Pin to profile', onPress: async () => { await api.pinMessageGroup(id, true, session.accessToken); Alert.alert('Pinned', 'This group is now pinned to your profile.'); } }, ...(group?.admins?.includes(myId) ? [{ text: 'Delete group', style: 'destructive' as const, onPress: () => Alert.alert('Delete group?', 'This permanently removes the group.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { await api.deleteMessageGroup(id, session.accessToken); onRefresh(); onClose(); } }]) }] : []), { text: 'Cancel', style: 'cancel' }]);
  const render = ({ item, index }: { item: Message; index: number }) => {
    const mine = String(item.senderId) === myId;
    const mediaActive = Boolean(initialGroup) && visibleMessageIds.includes(item.id);
    const showDay = index === 0 || messageDayKey(messages[index - 1]?.createdAt) !== messageDayKey(item.createdAt);
    const deleted = Boolean(item.deletedAt || item.deletedForEveryone);
    const media = resolveMediaUrl(item.image?.url || '');
    const reaction = item.viewerReaction || item.reactions?.find(entry => String(entry.userId) === myId)?.emoji;
    return <>{showDay ? <MessageDaySeparator createdAt={item.createdAt} /> : null}<View style={[styles.bubbleWrap, mine && styles.bubbleWrapMine]}>
      <Pressable onLongPress={() => menu(item, mine)} style={[styles.bubble, item.mediaType === 'video' && !deleted && styles.videoMessageShell, mine && item.mediaType !== 'video' && styles.bubbleMine, deleted && styles.deletedBubble]}>
        {!mine && item.senderId ? <Text style={styles.groupSender}>{userName(group?.members?.find((member) => String(member.id || member._id) === String(item.senderId)))}</Text> : null}
        {deleted ? <View style={styles.deletedMessage}><PrototypeIcon color={colors.faint} name="delete" size={15} /><Text style={styles.deletedMessageText}>This message was deleted</Text></View> : <>{media ? <Image source={{ uri: media }} style={styles.messageImage} /> : null}{item.mediaType === 'audio' ? <VoiceBubble active={mediaActive} audio={item.audio} mine={mine} /> : item.mediaType === 'video' ? <VideoBubble active={mediaActive} video={item.video} mine={mine} /> : <Text style={[styles.bubbleText, mine && styles.bubbleTextMine]}>{preview(item)}</Text>}</>}
        {item.mediaType === 'video' && !deleted ? null : <Text style={[styles.bubbleTime, !deleted && mine && styles.bubbleTimeMine]}>{messageClock(item.createdAt)}</Text>}
        {reaction ? <View style={styles.reactionBadge}><MessageReactionGlyph emoji={reaction} size={14} textStyle={styles.reactionText} /></View> : null}
      </Pressable>
    </View></>;
  };
  if (!initialGroup) return null;
  return <Modal animationType="slide" visible onRequestClose={onClose}><View style={[styles.safe, { paddingTop: Math.max(insets.top, 10), paddingBottom: Math.max(insets.bottom, 10) }]}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.chatScreen}><View style={styles.chatHeader}><Pressable onPress={onClose}><Ionicons color={colors.text} name="chevron-back" size={22} /></Pressable><Pressable onPress={() => setInfoOpen(true)} style={styles.groupHeaderIdentity}><Avatar size={40} user={{ name: group?.name, avatar: group?.avatarUrl }} /><View style={styles.chatTitleWrap}><Text numberOfLines={1} style={styles.chatTitle}>{group?.name}</Text><Text style={styles.chatSub}>{group?.members?.length || 0} members</Text></View></Pressable><Pressable onPress={groupAction} style={styles.headerIcon}><Ionicons color={colors.muted} name="ellipsis-horizontal" size={20} /></Pressable></View><FlatList initialNumToRender={10} maxToRenderPerBatch={5} windowSize={7} onViewableItemsChanged={onVisibleMessages} viewabilityConfig={messageViewability} ref={listRef} contentContainerStyle={styles.chatList} data={messages} keyExtractor={(item) => item.id} onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })} renderItem={render} /><View style={styles.inputBar}><View style={styles.composerPill}><TextInput multiline onChangeText={setText} placeholder="Message..." placeholderTextColor={colors.faint} style={styles.messageInput} value={text} /><Pressable onPress={image} style={styles.inlineAction}><Ionicons color={colors.faint} name="attach" size={19} /></Pressable><VoiceComposer disabled={busy} onSend={voice} /><Pressable onPress={video} style={styles.inlineAction}><Ionicons color={colors.faint} name="videocam-outline" size={18} /></Pressable></View><Pressable disabled={busy || !text.trim()} onPress={send} style={[styles.sendButton, (!text.trim() || busy) && styles.sendButtonIdle]}><Ionicons color={colors.bg} name="send" size={17} /></Pressable></View><MessageActionSheet groupMode item={actionMessage?.item || null} mine={Boolean(actionMessage?.mine)} selectedReaction={actionMessage?.item.viewerReaction || actionMessage?.item.reactions?.find(entry => String(entry.userId) === myId)?.emoji} onAction={groupMessageAction} onClose={() => setActionMessage(null)} /><Modal animationType="slide" presentationStyle="overFullScreen" transparent visible={infoOpen} onRequestClose={() => setInfoOpen(false)}><Pressable onPress={() => setInfoOpen(false)} style={styles.modalBackdrop}><Pressable onPress={() => undefined} style={styles.groupInfoSheet}><View style={styles.sheetHandle} /><View style={styles.filterHead}><Text style={styles.sheetTitle}>Group info</Text><Pressable onPress={() => setInfoOpen(false)}><Ionicons color={colors.muted} name="close" size={22} /></Pressable></View><View style={styles.groupInfoIdentity}><Avatar size={68} user={{ name: group?.name, avatar: group?.avatarUrl }} /><TextInput onChangeText={setNameDraft} style={styles.groupInfoName} value={nameDraft} /><Pressable onPress={saveName} style={styles.groupInfoSave}><Text style={styles.groupInfoSaveText}>Save</Text></Pressable></View><View style={styles.groupInfoHead}><Text style={styles.groupMembersTitle}>{group?.members?.length || 0} members</Text><Pressable onPress={() => setAddOpen(true)}><Text style={styles.addMemberText}>+ Add</Text></Pressable></View><FlatList data={group?.members || []} keyExtractor={(item, index) => String(item.id || item._id || index)} renderItem={({ item }) => { const memberId = String(item.id || item._id || ''); const admin = group?.admins?.includes(memberId); return <View style={styles.groupPerson}><Avatar size={38} user={item} /><View style={styles.rowCopy}><Text style={styles.rowName}>{userName(item)}</Text><Text style={styles.preview}>{admin ? 'Admin' : `@${item.username || 'member'}`}</Text></View>{memberId !== myId && group?.admins?.includes(myId) ? <Pressable onPress={() => Alert.alert('Remove member?', userName(item), [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: async () => { await api.removeMessageGroupMember(id, memberId, session.accessToken); load(); } }])}><Ionicons color="#FF8080" name="person-remove-outline" size={18} /></Pressable> : null}</View>; }} /></Pressable></Pressable></Modal><NewMessageModal title="Add member" visible={addOpen} session={session} onClose={() => setAddOpen(false)} onSelect={async (conversation) => { try { await api.addMessageGroupMember(id, conversation.id, session.accessToken); setAddOpen(false); load(); } catch (error) { Alert.alert('Could not add member', error instanceof Error ? error.message : 'Please retry.'); } }} /></KeyboardAvoidingView></View></Modal>;
}

function NewMessageModal({ onClose, onSelect, session, title = 'New message', visible }: { onClose: () => void; onSelect: (conversation: Conversation) => void | Promise<void>; session: Session; title?: string; visible: boolean }) {
  const [query, setQuery] = useState('');
  const [people, setPeople] = useState<User[]>([]);
  const [loading, setLoading] = useState(false);
  const search = useCallback(async (value: string) => {
    setQuery(value);
    setLoading(true);
    try {
      setPeople((await api.searchMessagePeople(value, session.accessToken)).people || []);
    } catch {
      setPeople([]);
    } finally {
      setLoading(false);
    }
  }, [session.accessToken]);
  useEffect(() => {
    if (visible) search('');
  }, [search, visible]);
  return <Modal animationType="slide" presentationStyle="overFullScreen" transparent visible={visible} onRequestClose={onClose}><View style={styles.modalBackdrop}><View style={styles.newSheet}><View style={styles.sheetHandle} /><View style={styles.chatHeaderCompact}><Text style={styles.sheetTitle}>{title}</Text><Pressable onPress={onClose}><Ionicons color={colors.muted} name="close" size={24} /></Pressable></View><TextInput autoFocus onChangeText={search} placeholder="Search people" placeholderTextColor={colors.faint} style={styles.searchInput} value={query} />{loading ? <ActivityIndicator color={colors.blue} style={styles.searchLoading} /> : <FlatList data={people} keyExtractor={(item, index) => String(item.id || item._id || item.username || index)} ListEmptyComponent={<Text style={styles.emptyPeople}>No people found.</Text>} renderItem={({ item }) => <Pressable onPress={() => { void onSelect({ id: String(item.id || item._id), participant: item, status: 'ACTIVE' }); }} style={styles.personRow}><Avatar size={38} user={item} /><View style={styles.rowCopy}><Text style={styles.rowName}>{userName(item)}</Text><Text style={styles.preview}>@{item.username}</Text></View></Pressable>} />}</View></View></Modal>;
}

function NewMessageChoiceSheet({ onChat, onClose, onGroup, visible }: { onChat: () => void; onClose: () => void; onGroup: () => void; visible: boolean }) {
  return <Modal animationType="slide" presentationStyle="overFullScreen" transparent visible={visible} onRequestClose={onClose}><Pressable onPress={onClose} style={styles.modalBackdrop}><Pressable onPress={() => undefined} style={styles.newChoiceSheet}><View style={styles.sheetHandle} /><Text style={styles.sheetTitle}>New message</Text><Pressable onPress={onChat} style={styles.choiceRow}><View style={styles.choiceIcon}><Ionicons color={colors.blue} name="chatbubble-outline" size={20} /></View><View style={styles.filterCopy}><Text style={styles.filterLabel}>New Chat</Text><Text style={styles.filterSubtitle}>Message someone directly</Text></View><Ionicons color={colors.faint} name="chevron-forward" size={18} /></Pressable><Pressable onPress={onGroup} style={styles.choiceRow}><View style={[styles.choiceIcon, styles.groupChoiceIcon]}><Ionicons color="#B79CFF" name="person-add-outline" size={20} /></View><View style={styles.filterCopy}><Text style={styles.filterLabel}>New Group</Text><Text style={styles.filterSubtitle}>A private group with the people you choose</Text></View><Ionicons color={colors.faint} name="chevron-forward" size={18} /></Pressable></Pressable></Pressable></Modal>;
}

function NewGroupSheet({ onClose, onCreated, session, visible }: { onClose: () => void; onCreated: (group: MessageGroup) => void; session: Session; visible: boolean }) {
  const [name, setName] = useState('');
  const [query, setQuery] = useState('');
  const [people, setPeople] = useState<User[]>([]);
  const [members, setMembers] = useState<string[]>([]);
  const [avatar, setAvatar] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [busy, setBusy] = useState(false);
  const search = useCallback(async (value: string) => { setQuery(value); try { setPeople((await api.searchMessagePeople(value, session.accessToken)).people || []); } catch { setPeople([]); } }, [session.accessToken]);
  useEffect(() => { if (visible) { setName(''); setMembers([]); setAvatar(null); search(''); } }, [search, visible]);
  const chooseAvatar = async () => { const permission = await ImagePicker.requestMediaLibraryPermissionsAsync(); if (!permission.granted) return Alert.alert('Photos needed', 'Allow photo access to choose a group photo.'); const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: .8, allowsEditing: true, aspect: [1, 1] }); if (!result.canceled && result.assets[0]) setAvatar(result.assets[0]); };
  const create = async () => {
    if (!name.trim() || !members.length || busy) return;
    setBusy(true);
    try {
      const result = await api.createMessageGroup(name.trim(), members, session.accessToken);
      if (avatar && result.group.id) {
        const type = imageMime(avatar);
        try {
          const uploaded = await api.updateMessageGroupAvatar(result.group.id, { uri: avatar.uri, name: avatar.fileName || uploadName(avatar.uri, 'group', type.includes('png') ? 'png' : 'jpg'), type }, session.accessToken);
          result.group = uploaded.group || result.group;
        } catch (photoError) {
          Alert.alert('Group created', `The group was created, but its photo could not be uploaded. You can add it later from Group info.\n\n${photoError instanceof Error ? photoError.message : ''}`.trim());
        }
      }
      onCreated(result.group);
      onClose();
    } catch (error) {
      Alert.alert('Could not create group', error instanceof Error ? error.message : 'Please retry.');
    } finally {
      setBusy(false);
    }
  };
  return <Modal animationType="slide" presentationStyle="overFullScreen" transparent visible={visible} onRequestClose={onClose}><Pressable onPress={onClose} style={styles.modalBackdrop}><Pressable onPress={() => undefined} style={styles.newGroupSheet}><View style={styles.sheetHandle} /><View style={styles.filterHead}><Text style={styles.sheetTitle}>New Group</Text><Pressable onPress={onClose} style={styles.filterClose}><Ionicons color={colors.muted} name="close" size={22} /></Pressable></View><View style={styles.groupIdentity}><Pressable accessibilityLabel="Choose group photo" onPress={chooseAvatar} style={styles.groupAvatar}>{avatar ? <Image source={{ uri: avatar.uri }} style={styles.groupAvatarImage} /> : <Ionicons color={colors.faint} name="camera-outline" size={22} />}</Pressable><TextInput maxLength={60} onChangeText={setName} placeholder="Group name" placeholderTextColor={colors.faint} style={[styles.searchInput, styles.groupName]} value={name} /></View><Text style={styles.groupMembersTitle}>Add members</Text><View style={styles.groupSearch}><Ionicons color={colors.faint} name="search" size={17} /><TextInput onChangeText={search} placeholder="Search people" placeholderTextColor={colors.faint} style={styles.groupSearchInput} value={query} /></View><FlatList data={people} keyExtractor={(item, index) => String(item.id || item._id || index)} renderItem={({ item }) => { const id = String(item.id || item._id || ''); const checked = members.includes(id); return <Pressable onPress={() => setMembers((current) => checked ? current.filter((value) => value !== id) : [...current, id])} style={styles.groupPerson}><Avatar size={38} user={item} /><View style={styles.rowCopy}><Text style={styles.rowName}>{userName(item)}</Text><Text style={styles.preview}>@{item.username}</Text></View><View style={[styles.memberCheck, checked && styles.memberCheckActive]}>{checked ? <Ionicons color={colors.bg} name="checkmark" size={14} /> : null}</View></Pressable>; }} /><Pressable disabled={!name.trim() || !members.length || busy} onPress={create} style={[styles.createGroupButton, (!name.trim() || !members.length || busy) && styles.disabled]}>{busy ? <ActivityIndicator color={colors.bg} /> : <Text style={styles.createGroupText}>Create Group</Text>}</Pressable></Pressable></Pressable></Modal>;
}

function FilterSheet({ creator, onClose, onSelect, selected, visible }: { creator: boolean; onClose: () => void; onSelect: (filter: InboxFilter) => void; selected: InboxFilter; visible: boolean }) {
  return <Modal animationType="slide" presentationStyle="overFullScreen" transparent visible={visible} onRequestClose={onClose}>
    <Pressable accessibilityLabel="Close filters" onPress={onClose} style={styles.modalBackdrop}>
      <Pressable accessibilityRole="none" onPress={() => undefined} style={styles.filterSheet}>
        <View style={styles.sheetHandle} />
        <View style={styles.filterHead}><Text style={styles.filterTitle}>Filter</Text><Pressable accessibilityLabel="Close filters" onPress={onClose} style={styles.filterClose}><Ionicons color={colors.muted} name="close" size={22} /></Pressable></View>
        {INBOX_FILTERS.filter((item) => creator || !item.creatorOnly).map((item) => <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected === item.id }} key={item.id} onPress={() => { onSelect(item.id); onClose(); }} style={[styles.filterRow, item.id === 'members' && styles.filterCreatorStart]}>
          <Ionicons color={selected === item.id ? colors.blue : colors.faint} name={item.icon} size={20} />
          <View style={styles.filterCopy}><Text style={styles.filterLabel}>{item.label}</Text>{item.subtitle ? <Text style={styles.filterSubtitle}>{item.subtitle}</Text> : null}</View>
          {selected === item.id ? <Ionicons color={colors.blue} name="checkmark" size={20} /> : null}
        </Pressable>)}
      </Pressable>
    </Pressable>
  </Modal>;
}

type DirectSettings = { enabled: boolean; priceStars: number; callEnabled: boolean; callPriceStars: number; callDurationMinutes: number; callAutoDeclineAway: boolean };

function DirectAccessSetup({ initial, onClose, onSaved, visible }: { initial: DirectSettings; onClose: () => void; onSaved: (settings: DirectSettings) => void; visible: boolean }) {
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (visible) setForm(initial); }, [initial, visible]);
  const numberField = (key: 'priceStars' | 'callPriceStars' | 'callDurationMinutes', value: string) => setForm((current) => ({ ...current, [key]: Math.max(0, Number(value.replace(/\D/g, '')) || 0) }));
  const save = async () => { setBusy(true); try { await api.updateDirectAccess(form); onSaved(form); onClose(); } catch (error) { Alert.alert('Could not save', error instanceof Error ? error.message : 'Please retry.'); } finally { setBusy(false); } };
  return <Modal animationType="slide" presentationStyle="overFullScreen" transparent visible={visible} onRequestClose={onClose}><Pressable onPress={onClose} style={styles.modalBackdrop}><Pressable onPress={() => undefined} style={styles.directSetupSheet}><View style={styles.sheetHandle} /><View style={styles.filterHead}><View><Text style={styles.filterTitle}>Set up Direct Access</Text><Text style={styles.giftHint}>Your prices for messages and calls</Text></View><Pressable onPress={onClose} style={styles.filterClose}><Ionicons color={colors.muted} name="close" size={22} /></Pressable></View><View style={styles.settingRow}><View style={styles.filterCopy}><Text style={styles.filterLabel}>Direct Access messages</Text><Text style={styles.filterSubtitle}>Fans pay to open a priority window</Text></View><Switch onValueChange={(enabled) => setForm((current) => ({ ...current, enabled }))} trackColor={{ false: colors.surface2, true: 'rgba(156,203,255,.45)' }} thumbColor={form.enabled ? colors.blue : colors.faint} value={form.enabled} /></View><Text style={styles.fieldLabel}>Message price · Stars</Text><TextInput keyboardType="number-pad" onChangeText={(value) => numberField('priceStars', value)} style={styles.settingInput} value={String(form.priceStars)} /><View style={styles.settingRow}><View style={styles.filterCopy}><Text style={styles.filterLabel}>Paid calls</Text><Text style={styles.filterSubtitle}>Offer private timed calls</Text></View><Switch onValueChange={(callEnabled) => setForm((current) => ({ ...current, callEnabled }))} trackColor={{ false: colors.surface2, true: 'rgba(156,203,255,.45)' }} thumbColor={form.callEnabled ? colors.blue : colors.faint} value={form.callEnabled} /></View>{form.callEnabled ? <View style={styles.settingFields}><View style={styles.settingField}><Text style={styles.fieldLabel}>Call price · Stars</Text><TextInput keyboardType="number-pad" onChangeText={(value) => numberField('callPriceStars', value)} style={styles.settingInput} value={String(form.callPriceStars)} /></View><View style={styles.settingField}><Text style={styles.fieldLabel}>Minutes</Text><TextInput keyboardType="number-pad" onChangeText={(value) => numberField('callDurationMinutes', value)} style={styles.settingInput} value={String(form.callDurationMinutes)} /></View></View> : null}<View style={styles.settingRow}><View style={styles.filterCopy}><Text style={styles.filterLabel}>Auto-decline when away</Text><Text style={styles.filterSubtitle}>Avoid paid calls while unavailable</Text></View><Switch onValueChange={(callAutoDeclineAway) => setForm((current) => ({ ...current, callAutoDeclineAway }))} trackColor={{ false: colors.surface2, true: 'rgba(156,203,255,.45)' }} thumbColor={form.callAutoDeclineAway ? colors.blue : colors.faint} value={form.callAutoDeclineAway} /></View><Pressable disabled={busy} onPress={save} style={[styles.saveSettings, busy && styles.disabled]}>{busy ? <ActivityIndicator color={colors.bg} /> : <Text style={styles.saveSettingsText}>Save settings</Text>}</Pressable></Pressable></Pressable></Modal>;
}

export function MessagesScreen({ onNavigate, session, initialTab = 'all', entryRequest = 0 }: { onNavigate: (key: MainTab) => void; session: Session; initialTab?: InboxTab; entryRequest?: number }) {
  const screenActive = useScreenActive();
  const [tab, setTab] = useState<InboxTab>(initialTab);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [windows, setWindows] = useState<DirectAccessWindow[]>([]);
  const [groups, setGroups] = useState<MessageGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<Conversation | null>(null);
  const [selectedGroup, setSelectedGroup] = useState<MessageGroup | null>(null);
  const [newOpen, setNewOpenState] = useState(false);
  const [newFlowOpen, setNewFlowOpen] = useState(false);
  const [newGroupOpen, setNewGroupOpen] = useState(false);
  const setNewOpen = (value: boolean) => value ? setNewFlowOpen(true) : setNewOpenState(false);
  const [filter, setFilter] = useState<InboxFilter>('all');
  const [filterOpen, setFilterOpen] = useState(false);
  const [inboxSearch, setInboxSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [segmentWidth, setSegmentWidth] = useState(0);
  const [storiesCollapsed, setStoriesCollapsed] = useState(true);
  const storyRevealArmed = useRef(false);
  const [directSetupOpen, setDirectSetupOpen] = useState(false);
  const [inboxMenu, setInboxMenu] = useState<Conversation | null>(null);
  const [presence, setPresence] = useState<Record<string, { active_now?: boolean; at_seen?: boolean; activeStatus?: User['activeStatus'] }>>({});
  const [directSettings, setDirectSettings] = useState<DirectSettings>({ enabled: false, priceStars: 100, callEnabled: false, callPriceStars: 500, callDurationMinutes: 5, callAutoDeclineAway: false });
  const selectedRef = useRef<Conversation | null>(null);
  const load = useCallback(async () => {
    setError('');
    try {
      const results = await Promise.allSettled([
        api.listConversations(session.accessToken).then(async data => {
          setConversations(data.conversations || []); setLoading(false);
          const ids = (data.conversations || []).map(item => String(item.id)).filter(Boolean);
          if (ids.length) {
            const presenceData = await api.listMessagePresence(ids, session.accessToken).catch(() => ({ items: [] }));
            setPresence(Object.fromEntries((presenceData.items || []).map(item => [String(item.userId), item])));
          } else setPresence({});
        }),
        api.listDirectAccessWindows(session.accessToken).then(data => { setWindows(data.windows || []); setLoading(false); }),
        api.listMessageGroups(session.accessToken).then(data => { setGroups(data.groups || []); setLoading(false); }),
      ]);
      if (results.some(result => result.status === 'rejected')) setError('Some messages could not load. Pull down to retry.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Messages are unavailable.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [session.accessToken]);
  const [activityOpen, setActivityOpen] = useState(false);
  const profileAccountType = session.user.profileAccountType || session.user.profileType;
  const creatorMode = profileAccountType
    ? profileAccountType === 'creator' || profileAccountType === 'business'
    : Boolean(session.user.isCreator || session.user.role === 'creator' || session.user.accountRole === 'creator');
  const openDirectSetup = useCallback(async () => {
    setDirectSetupOpen(true);
    try {
      const offer = await api.getDirectAccessOffer(String(session.user.id || session.user._id || ''), session.accessToken);
      setDirectSettings({ enabled: Boolean(offer.enabled), priceStars: Number(offer.priceStars || 100), callEnabled: Boolean(offer.callEnabled), callPriceStars: Number(offer.callPriceStars || 500), callDurationMinutes: Number(offer.callDurationMinutes || 5), callAutoDeclineAway: Boolean(offer.callAutoDeclineAway) });
    } catch (error) { Alert.alert('Settings unavailable', error instanceof Error ? error.message : 'Please retry.'); }
  }, [session.accessToken, session.user.id, session.user._id]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (!screenActive) return; const timer = setInterval(load, 15000); return () => clearInterval(timer); }, [load, screenActive]);
  useEffect(() => { setTab(initialTab); }, [initialTab, entryRequest]);
  useEffect(() => { selectedRef.current = selected; }, [selected]);
  useEffect(() => { if (selected) setNewOpen(false); }, [selected]);
  useEffect(() => {
    const socket = getMessageSocket(session.accessToken);
    if (!socket) return undefined;
    const refresh = () => { if (screenActive) void load(); };
    const receiveMessage = ({ message, participant, conversationStatus = 'ACTIVE' }: { message?: Message; participant?: User; conversationStatus?: string }) => {
      if (!message?.id) return;
      const otherId = message.senderId === String(session.user.id || session.user._id) ? message.recipientId : message.senderId;
      if (!otherId) return;
      if (message.directAccessWindowId) {
        refresh();
        return;
      }
      setConversations((current) => {
        const active = selectedRef.current?.id === otherId && !selectedRef.current?.directAccessWindow;
        const existing = current.find((item) => item.id === otherId);
        const next: Conversation = existing
          ? { ...existing, lastMessage: message, status: conversationStatus, unreadCount: active || message.senderId === String(session.user.id || session.user._id) ? existing.unreadCount || 0 : (existing.unreadCount || 0) + 1 }
          : { id: otherId, participant: participant || { id: otherId }, lastMessage: message, status: conversationStatus, unreadCount: active ? 0 : 1 };
        return [next, ...current.filter((item) => item.id !== otherId)];
      });
    };
    const updateStatus = ({ otherUserId, status }: { otherUserId?: string; status?: string }) => {
      if (!otherUserId) return;
      setConversations((current) => current.map((item) => item.id === otherUserId ? { ...item, status } : item));
    };
    const updatePresence = (row: { userId?: string; active_now?: boolean; at_seen?: boolean }) => {
      if (!row?.userId) return;
      setPresence((current) => ({ ...current, [String(row.userId)]: { ...current[String(row.userId)], ...row } }));
    };
    const refreshPrivacy = () => {
      conversationMessageCache.clear();
      setConversations(current => clearReadReceipts(current));
      setPresence({});
      refresh();
    };
    const hideConversation = ({ otherUserId, hiddenForUserId }: { otherUserId?: string; hiddenForUserId?: string }) => {
      if (!otherUserId || hiddenForUserId !== String(session.user.id || session.user._id)) return;
      setConversations((current) => current.filter((item) => item.id !== otherUserId));
      if (selectedRef.current?.id === otherUserId) setSelected(null);
    };
    socket.on('connect', refresh);
    socket.on('message:new', receiveMessage);
    socket.on('conversation:status', updateStatus);
    socket.on('conversation:hidden', hideConversation);
    socket.on('presence:update', updatePresence);
    socket.on('privacy:refresh', refreshPrivacy);
    socket.on('direct-access:updated', refresh);
    socket.on('direct-access:opened', refresh);
    return () => {
      socket.off('connect', refresh);
      socket.off('message:new', receiveMessage);
      socket.off('conversation:status', updateStatus);
      socket.off('conversation:hidden', hideConversation);
      socket.off('presence:update', updatePresence);
      socket.off('privacy:refresh', refreshPrivacy);
      socket.off('direct-access:updated', refresh);
      socket.off('direct-access:opened', refresh);
    };
  }, [load, screenActive, session.accessToken, session.user.id, session.user._id]);
  const merged = useMemo(() => decorateConversations(conversations, windows, session), [conversations, session, windows]);
  const requestCount = merged.filter((item) => item.status === 'REQUEST' || item.requestReceived).length;
  const directCount = merged.filter((item) => item.directAccessWindow).length;
  const myId = String(session.user.id || session.user._id || '');
  const visible = useMemo(() => merged.filter((item) => {
    if (tab === 'requests') return item.status === 'REQUEST' || item.requestReceived;
    if (tab === 'direct' || tab === 'groups') return false;
    if (item.archived || item.status === 'DECLINED') return false;
    if (filter === 'unread') return Number(item.unreadCount) > 0;
    if (filter === 'unanswered') return item.isUnanswered ?? item.lastMessage?.senderId !== myId;
    if (filter === 'verified') return Boolean(item.participant?.isVerified || item.participant?.verified);
    if (filter === 'story') return Boolean(item.hasStoryReply || item.lastMessage?.messageKind === 'STORY_REPLY');
    if (filter === 'members') return Boolean(item.isWorldMember);
    if (filter === 'experience') return Boolean(item.unlockedExperience);
    if (filter === 'dream') return Boolean(item.isDreamKeeper);
    return true;
  }), [merged, tab, filter, myId]);
  const receivedWindows = windows.filter((item) => String(item.creatorId) === myId);
  const purchasedWindows = windows.filter((item) => String(item.fanId) === myId);
  const directSections = creatorMode ? [
    { label: 'INCOMING · PAID', items: receivedWindows.filter((item) => ['HELD', 'INCLUDED'].includes(String(item.settlementStatus)) && !item.firstCreatorReplyAt) },
    { label: 'ANSWERED', items: receivedWindows.filter((item) => ['CAPTURED', 'INCLUDED'].includes(String(item.settlementStatus)) && Boolean(item.firstCreatorReplyAt || item.answeredAt)) },
    { label: 'MY DIRECT ACCESS', items: purchasedWindows },
  ] : [{ label: 'MY DIRECT ACCESS', items: windows }];
  const directContent = tab === 'direct' ? <View style={styles.directContent}>{creatorMode ? <Pressable onPress={openDirectSetup} style={styles.directSetupCard}><View style={styles.directSetupIcon}><Ionicons color={colors.blue} name="settings-outline" size={16} /></View><View style={styles.rowCopy}><Text style={styles.directSetupTitle}>Set up Direct Access</Text><Text style={styles.directSetupCopy}>Your prices for messages and calls</Text></View><Ionicons color={colors.faint} name="chevron-forward" size={16} /></Pressable> : null}{directSections.map((section) => section.items.length ? <View key={section.label} style={styles.directSection}><Text style={styles.directSectionTitle}>{section.label} <Text style={styles.directSectionCount}>{section.items.length}</Text></Text>{section.items.map((window) => { const person = otherForWindow(window, session); const viewerIsCreator = String(window.creatorId) === myId; const incoming = viewerIsCreator && ['HELD', 'INCLUDED'].includes(String(window.settlementStatus)) && !window.firstCreatorReplyAt; const answered = Boolean(window.firstCreatorReplyAt || window.answeredAt) && ['CAPTURED', 'INCLUDED'].includes(String(window.settlementStatus)); const expires = new Date(window.expiresAt || 0).getTime(); const hoursLeft = Math.max(0, Math.ceil((expires - Date.now()) / 3600000)); const status = window.settlementStatus === 'REFUNDED' ? 'Refunded' : answered ? 'Answered' : hoursLeft > 0 ? 'Pending' : 'Expired'; return <Pressable key={window.id} onPress={() => setSelected({ id: String(person.id || person._id), participant: person, status: 'ACTIVE', directAccessWindow: window })} style={styles.directRow}><Avatar size={44} user={person} /><View style={styles.directRowCopy}><InboxIdentityName person={person} /><Text numberOfLines={1} style={styles.directSnippet}>{incoming && window.questionQuote ? `“${window.questionQuote}”` : window.questionQuote || `Direct Access ${status.toLowerCase()}`}</Text><View style={styles.directMeta}>{incoming ? <><View style={styles.directPill}><Text style={styles.directPillText}>Message · <CoinIcon size={11} /> {window.priceStars || 0}</Text></View><Text style={styles.directEarn}>≈ ${Number(window.creatorNetUsd || 0).toFixed(2)} to you</Text><Text style={styles.directHours}>◷ {hoursLeft}h left</Text></> : viewerIsCreator && answered ? <View style={styles.directPill}><Text style={styles.directPillText}>+${Number(window.creatorNetUsd || 0).toFixed(2)} earned</Text></View> : null}</View></View><View style={styles.directRight}><Text style={styles.time}>{relativeTime(window.latestMessage?.createdAt || window.updatedAt || window.createdAt)}</Text>{!viewerIsCreator ? <View style={[styles.directStatus, status === 'Answered' && styles.directStatusAnswered, status === 'Refunded' && styles.directStatusRefunded]}><Text style={[styles.directStatusText, status === 'Answered' && styles.directStatusTextAnswered, status === 'Refunded' && styles.directStatusTextRefunded]}>{status}</Text></View> : null}</View></Pressable>; })}</View> : null)}</View> : null;
  const groupConversations = useMemo<Conversation[]>(() => ['all', 'groups'].includes(tab) && filter === 'all' ? groups.filter((group) => !group.archived).map((group) => ({ id: group.id, type: 'group', group, participant: { name: group.name, displayName: group.name, avatar: group.avatarUrl }, lastMessage: group.lastMessage, unreadCount: group.unreadCount, archived: group.archived, muted: group.muted, pinned: group.pinned, manualUnread: group.manualUnread, status: 'ACTIVE' })) : [], [groups, tab, filter]);
  const archivedGroupConversations = useMemo<Conversation[]>(() => groups.filter((group) => group.archived).map((group) => ({ id: group.id, type: 'group', group, participant: { name: group.name, displayName: group.name, avatar: group.avatarUrl }, lastMessage: group.lastMessage, unreadCount: group.unreadCount, archived: true, muted: group.muted, pinned: group.pinned, manualUnread: group.manualUnread, status: 'ACTIVE' })), [groups]);
  const archivedConversations = useMemo(() => [...archivedGroupConversations, ...merged.filter((item) => item.archived)], [archivedGroupConversations, merged]);
  const searchTerm = inboxSearch.trim().toLowerCase();
  const inboxRows = useMemo(() => (showArchived && tab === 'all' ? archivedConversations : [...groupConversations, ...visible]).filter((item) => !searchTerm || `${item.group?.name || ''} ${item.participant?.username || ''} ${userName(item.participant)} ${preview(item.lastMessage)}`.toLowerCase().includes(searchTerm)).sort((left, right) => Boolean(left.pinned) !== Boolean(right.pinned) ? (left.pinned ? -1 : 1) : new Date(right.lastMessage?.createdAt || 0).getTime() - new Date(left.lastMessage?.createdAt || 0).getTime()), [showArchived, tab, archivedConversations, groupConversations, visible, searchTerm]);
  const runInboxAction = async (action: 'read' | 'pin' | 'mute' | 'archive' | 'delete') => {
    const conversation = inboxMenu;
    if (!conversation) return;
    setInboxMenu(null);
    try {
      if (action === 'read') {
        const manualUnread = !conversation.unreadCount;
        if (conversation.group) await api.updateMessageGroupState(conversation.id, { manualUnread }, session.accessToken);
        else await api.updateConversationState(conversation.id, { manualUnread }, session.accessToken);
      } else if (action === 'pin') {
        if (conversation.group) await api.updateMessageGroupState(conversation.id, { pinned: !conversation.pinned }, session.accessToken);
        else await api.updateConversationState(conversation.id, { pinned: !conversation.pinned }, session.accessToken);
      } else if (action === 'mute') {
        if (conversation.group) await api.muteMessageGroup(conversation.id, !conversation.muted, session.accessToken);
        else await api.muteConversation(conversation.id, !conversation.muted, session.accessToken);
      } else if (action === 'archive') {
        if (conversation.group) await api.archiveMessageGroup(conversation.id, !conversation.archived, session.accessToken);
        else await api.archiveConversation(conversation.id, !conversation.archived, session.accessToken);
        if (conversation.archived) setShowArchived(false);
      } else if (conversation.group) {
        Alert.alert('Leave group?', conversation.group.name, [{ text: 'Cancel', style: 'cancel' }, { text: 'Leave', style: 'destructive', onPress: async () => { await api.leaveMessageGroup(conversation.id, session.accessToken); load(); } }]);
        return;
      } else {
        Alert.alert('Delete conversation?', 'This removes the conversation from your inbox.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { await api.deleteConversation(conversation.id, session.accessToken); load(); } }]);
        return;
      }
      await load();
    } catch (reason) { Alert.alert('Could not update chat', reason instanceof Error ? reason.message : 'Please retry.'); }
  };
  const openInboxConversation = useCallback((conversation: Conversation) => { if (conversation.group) setSelectedGroup(conversation.group); else setSelected(conversation); }, []);
  const groupUnreadCount = groups.filter((item) => !item.archived && Number(item.unreadCount) > 0).length;
  const storyPeople = useMemo(() => {
    const unique = new Map<string, User>();
    conversations.forEach((conversation) => {
      const person = conversation.participant;
      const id = String(person?.id || person?._id || conversation.id || '');
      if (id && id !== myId && person && !unique.has(id)) unique.set(id, person);
    });
    return [...unique.entries()].slice(0, 11);
  }, [conversations, myId]);
  const storyStrip = storiesCollapsed ? null : <ScrollView contentContainerStyle={styles.storyStripContent} horizontal overScrollMode="never" showsHorizontalScrollIndicator={false} style={styles.storyStrip}><Pressable onPress={() => onNavigate('profile')} style={styles.storyPerson}><View style={styles.storyRing}><Avatar size={52} user={session.user} /><View style={styles.storyBadge}><Ionicons color={colors.bg} name="add" size={9} /></View></View><Text numberOfLines={1} style={styles.storyName}>You</Text></Pressable>{storyPeople.map(([id, person]) => <Pressable key={id} onPress={() => setSelected({ id, participant: person, status: 'ACTIVE' })} style={styles.storyPerson}><View style={styles.storyRing}><Avatar size={52} user={person} />{presence[id]?.active_now ? <View style={styles.storyOnline}><SeenEye color="#071018" size={9} /></View> : null}</View><Text numberOfLines={1} style={styles.storyName}>{person.username || userName(person)}</Text></Pressable>)}</ScrollView>;
  const categoryWidth = segmentWidth ? Math.max(78, (segmentWidth - 8) / 3) : 94;
  const header = <><View style={styles.header}><Text style={styles.username}><Text style={styles.at}>@</Text>{session.user.username || 'seen'}</Text><View style={styles.headerActions}><Pressable accessibilityLabel="New message" style={styles.round} onPress={() => setNewOpen(true)}><Ionicons color={colors.muted} name="add" size={21} /></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Activity" style={styles.round} onPress={() => setActivityOpen(true)}><Ionicons color={colors.blue} name="sparkles" size={19} /></Pressable></View></View>{storyStrip}<View style={styles.searchBar}><Ionicons color={colors.faint} name="search" size={16} /><TextInput accessibilityLabel="Search conversations" onChangeText={setInboxSearch} placeholder="Search" placeholderTextColor={colors.faint} returnKeyType="search" style={styles.inboxSearchInput} value={inboxSearch} />{inboxSearch ? <Pressable accessibilityLabel="Clear search" onPress={() => setInboxSearch('')}><Ionicons color={colors.faint} name="close-circle" size={17} /></Pressable> : null}</View><View style={styles.inboxControls}><View onLayout={(event) => setSegmentWidth(event.nativeEvent.layout.width)} style={styles.segment}><ScrollView contentContainerStyle={styles.segmentContent} horizontal keyboardShouldPersistTaps="handled" overScrollMode="never" showsHorizontalScrollIndicator={false}>{([{ key: 'all', label: 'All', count: 0 }, { key: 'groups', label: 'Groups', count: groupUnreadCount }, { key: 'requests', label: 'Requests', count: requestCount }, { key: 'direct', label: 'Direct Access', count: directCount }] as const).map((item) => <Pressable key={item.key} onPress={() => { setTab(item.key); setShowArchived(false); if (item.key !== 'all') setFilter('all'); }} style={[styles.segmentItem, { width: item.key === 'direct' ? Math.max(116, categoryWidth) : categoryWidth }, tab === item.key && styles.segmentActive]}><Text numberOfLines={1} style={[styles.segmentText, tab === item.key && styles.segmentTextActive]}>{item.label}</Text>{item.count ? <View style={styles.folderCount}><Text style={styles.folderCountText}>{item.count > 99 ? '99+' : item.count}</Text></View> : null}</Pressable>)}</ScrollView></View><Pressable accessibilityLabel="Filter conversations" onPress={() => setFilterOpen(true)} style={[styles.filterButton, filter !== 'all' && styles.filterButtonActive]}><Ionicons color={filter !== 'all' ? colors.blue : colors.faint} name="filter" size={18} /></Pressable></View>{tab === 'requests' ? <Text style={styles.requestHint}>People you don’t follow yet. They won’t know you’ve seen it until you accept.</Text> : null}{tab === 'all' && filter === 'all' && archivedConversations.length ? <Pressable onPress={() => setShowArchived((current) => !current)} style={styles.archivedRow}><View style={styles.archivedIcon}><PrototypeIcon name="archive" /></View><Text style={styles.archivedLabel}>{showArchived ? 'Back to messages' : 'Archived'}</Text><Text style={styles.archivedCount}>{archivedConversations.length}</Text><Ionicons color={colors.faint} name="chevron-forward" size={16} /></Pressable> : null}{directContent}</>;
  return <SafeAreaView style={styles.safe}><View style={styles.screen}>
    {loading ? <><View style={styles.header}><Text style={styles.username}><Text style={styles.at}>@</Text>{session.user.username}</Text></View><SkeletonRows count={5} /></> : <FlatList initialNumToRender={10} maxToRenderPerBatch={6} windowSize={9} contentContainerStyle={styles.list} data={inboxRows} keyExtractor={(item) => `${item.type || 'direct'}-${tab}-${item.id}-${item.directAccessWindow?.id || ''}`} ListEmptyComponent={tab === 'direct' && windows.length ? <View /> : <ScreenState icon="chatbubble-outline" title={error ? 'Inbox could not load' : tab === 'requests' ? 'No message requests.' : tab === 'direct' ? 'No Direct Access conversations.' : filter !== 'all' ? 'No matching conversations.' : 'No conversations yet.'} message={error || undefined} onPress={error ? load : undefined} />} ListHeaderComponent={header} onScrollBeginDrag={(event) => { storyRevealArmed.current = storiesCollapsed && event.nativeEvent.contentOffset.y <= 1; }} onScrollEndDrag={() => { storyRevealArmed.current = false; }} onScroll={(event) => { const y = event.nativeEvent.contentOffset.y; if (y > 2 && !storiesCollapsed) setStoriesCollapsed(true); else if (y < -4 && storiesCollapsed && storyRevealArmed.current) { setStoriesCollapsed(false); storyRevealArmed.current = false; } }} scrollEventThrottle={16} refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.blue} onRefresh={() => { setRefreshing(true); load(); }} />} renderItem={({ item }) => <MessageRow conversation={item} currentUserId={myId} online={Boolean(presence[item.id]?.active_now)} onMenu={setInboxMenu} onOpen={openInboxConversation} />} />}
    <InboxContextMenu conversation={inboxMenu} onAction={runInboxAction} onClose={() => setInboxMenu(null)} />
    <DeferredMount open={newOpen}><NewMessageModal onClose={() => setNewOpen(false)} onSelect={setSelected} session={session} visible={newOpen} /></DeferredMount>
    <DeferredMount open={newFlowOpen}><NewMessageChoiceSheet visible={newFlowOpen} onClose={() => setNewFlowOpen(false)} onChat={() => { setNewFlowOpen(false); setNewOpenState(true); }} onGroup={() => { setNewFlowOpen(false); setNewGroupOpen(true); }} /></DeferredMount>
    <DeferredMount open={newGroupOpen}><NewGroupSheet visible={newGroupOpen} session={session} onClose={() => setNewGroupOpen(false)} onCreated={(created) => { setGroups((current) => [created, ...current.filter((item) => item.id !== created.id)]); setSelectedGroup(created); load(); }} /></DeferredMount>
    {activityOpen ? <SeenActivitySheet session={session} visible onClose={() => setActivityOpen(false)} /> : null}
    <DeferredMount open={filterOpen}><FilterSheet creator={creatorMode} onClose={() => setFilterOpen(false)} onSelect={(next) => { setFilter(next); setTab('all'); }} selected={filter} visible={filterOpen} /></DeferredMount>
    <DeferredMount open={directSetupOpen}><DirectAccessSettingsScreen creatorId={String(session.user.id || session.user._id || '')} initial={directSettings} onClose={() => setDirectSetupOpen(false)} onSaved={(settings) => { setDirectSettings(settings); void load(); }} visible={directSetupOpen} /></DeferredMount>
    <DeferredMount open={Boolean(selected)}><ChatModal conversation={selected} onClose={() => setSelected(null)} onDirectAccessOpened={(window) => { if (selected) setSelected({ ...selected, status: 'ACTIVE', directAccessWindow: window }); }} onRefresh={load} presence={selected ? presence[selected.id] : undefined} session={session} /></DeferredMount>
    <DeferredMount open={Boolean(selectedGroup)}><GroupChatModal group={selectedGroup} onClose={() => setSelectedGroup(null)} onRefresh={load} session={session} /></DeferredMount>
    <BottomNav active="messages" avatar={session.user.avatar} name={session.user.name || session.user.username} onSelect={onNavigate} />
  </View></SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  screen: { flex: 1, backgroundColor: colors.bg },
  list: { paddingBottom: 12 },
  header: { height: 72, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  username: { flex: 1, color: colors.text, fontSize: 16, fontWeight: '900', textAlign: 'center', paddingLeft: 88 },
  at: { color: colors.blue },
  headerActions: { flexDirection: 'row', gap: 8 },
  round: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  storyStrip: { maxHeight: 91, marginBottom: 7 },
  storyStripContent: { gap: 9, paddingHorizontal: 20, paddingBottom: 4 },
  storyPerson: { width: 62, alignItems: 'center' },
  storyRing: { width: 58, height: 58, borderRadius: 29, borderWidth: 2, borderColor: colors.blue, alignItems: 'center', justifyContent: 'center', position: 'relative' },
  storyBadge: { position: 'absolute', right: -1, bottom: 0, width: 15, height: 15, borderRadius: 8, borderWidth: 2, borderColor: colors.bg, backgroundColor: colors.blue, alignItems: 'center', justifyContent: 'center' },
  storyOnline: { position: 'absolute', right: -1, bottom: 0, width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: colors.bg, backgroundColor: '#55D49B', alignItems: 'center', justifyContent: 'center' },
  storyName: { width: 68, color: colors.text, fontSize: 9.5, fontWeight: '800', textAlign: 'center', marginTop: 5 },
  searchBar: { height: 39, flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 18, marginBottom: 10, borderRadius: 21, backgroundColor: '#171A1F', paddingHorizontal: 16 },
  inboxSearchInput: { flex: 1, height: 39, color: colors.text, fontSize: 15, paddingVertical: 0, textAlign: 'center' },
  inboxControls: { flexDirection: 'row', alignItems: 'center', gap: 9, marginHorizontal: 18, marginBottom: 12 },
  segment: { flex: 1, height: 44, borderWidth: 1, borderColor: colors.line, borderRadius: 22, overflow: 'hidden', backgroundColor: colors.surface, padding: 3 },
  segmentContent: { alignItems: 'center', paddingRight: 3 },
  segmentItem: { flexShrink: 0, height: 36, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', borderRadius: 18, paddingHorizontal: 5 },
  segmentActive: { backgroundColor: colors.surface2 },
  segmentText: { color: colors.faint, fontSize: 13, fontWeight: '900', textAlign: 'center' },
  segmentTextActive: { color: colors.text },
  folderCount: { minWidth: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.blue, paddingHorizontal: 4 },
  folderCountText: { color: '#071018', fontSize: 9.5, fontWeight: '900' },
  filterButton: { width: 38, height: 38, flexShrink: 0, borderRadius: 19, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  filterButtonActive: { borderColor: 'rgba(156,203,255,.42)', backgroundColor: 'rgba(156,203,255,.10)' },
  requestHint: { color: colors.faint, fontSize: 10, lineHeight: 15, paddingHorizontal: 20, marginTop: -7, marginBottom: 12 },
  archivedRow: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  archivedIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line, backgroundColor: 'rgba(255,255,255,.035)', transform: [{ scale: .82 }] },
  archivedLabel: { flex: 1, color: colors.text, fontSize: 14, fontWeight: '900' },
  archivedCount: { color: colors.faint, fontSize: 12, fontWeight: '700' },
  directContent: { paddingBottom: 10 },
  directSetupCard: { marginHorizontal: 18, marginTop: 2, marginBottom: 20, minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 11, borderWidth: 1, borderColor: 'rgba(156,203,255,.25)', borderRadius: 14, backgroundColor: 'rgba(156,203,255,.035)', paddingHorizontal: 12, paddingVertical: 10 },
  directSetupIcon: { width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(156,203,255,.10)', alignItems: 'center', justifyContent: 'center' },
  directSetupTitle: { color: colors.blue, fontSize: 12, fontWeight: '900' },
  directSetupCopy: { color: colors.faint, fontSize: 9, marginTop: 3 },
  directSection: { marginBottom: 22 },
  directSectionTitle: { color: colors.faint, fontSize: 10, fontWeight: '900', letterSpacing: 1.4, paddingHorizontal: 20, paddingBottom: 6 },
  directSectionCount: { color: colors.blue },
  directRow: { minHeight: 76, flexDirection: 'row', alignItems: 'flex-start', gap: 11, paddingHorizontal: 20, paddingVertical: 11 },
  directRowCopy: { flex: 1, minWidth: 0 },
  directSnippet: { color: colors.faint, fontSize: 11, lineHeight: 18 },
  directMeta: { minHeight: 19, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 7, marginTop: 3 },
  directPill: { borderRadius: 99, backgroundColor: '#202734', paddingHorizontal: 7, paddingVertical: 3 },
  directPillText: { color: colors.muted, fontSize: 9, fontWeight: '800' },
  directEarn: { color: '#6ECF97', fontSize: 9, fontWeight: '800' },
  directHours: { color: colors.faint, fontSize: 9 },
  directRight: { flexShrink: 0, alignItems: 'flex-end', gap: 8 },
  directStatus: { borderRadius: 99, backgroundColor: 'rgba(255,255,255,.07)', paddingHorizontal: 9, paddingVertical: 4 },
  directStatusAnswered: { backgroundColor: 'rgba(156,203,255,.10)' },
  directStatusRefunded: { backgroundColor: 'rgba(110,207,151,.10)' },
  directStatusText: { color: colors.faint, fontSize: 9, fontWeight: '900' },
  directStatusTextAnswered: { color: colors.blue },
  directStatusTextRefunded: { color: '#6ECF97' },
  row: { minHeight: 72, paddingHorizontal: 15, paddingVertical: 8, flexDirection: 'row', gap: 10, alignItems: 'center' },
  inboxAvatar: { width: 52, height: 52, position: 'relative' },
  onlineDot: { position: 'absolute', right: 0, bottom: 1, width: 11, height: 11, borderRadius: 6, borderWidth: 2, borderColor: colors.bg, backgroundColor: '#55D49B' },
  rowCopy: { flex: 1, minWidth: 0, position: 'relative' },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowName: { flex: 1, color: colors.text, fontSize: 14, fontWeight: '900' },
  rowAt: { color: colors.blue },
  time: { color: colors.faint, fontSize: 10 },
  rowTimeWrap: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  readTickPair: { width: 17, height: 14, flexDirection: 'row', alignItems: 'center' },
  readTickSecond: { marginLeft: -8 },
  rowBottom: { flexDirection: 'row', alignItems: 'center', marginTop: 3, gap: 8 },
  preview: { flex: 1, color: colors.faint, fontSize: 12, lineHeight: 17 },
  previewWithBadge: { paddingRight: 76 },
  unreadPreview: { color: colors.muted, fontWeight: '800' },
  unreadDot: { minWidth: 18, height: 18, borderRadius: 9, backgroundColor: colors.blue, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  unreadText: { color: colors.bg, fontSize: 10, fontWeight: '900' },
  badgeLine: { position: 'absolute', right: 0, bottom: -1, minHeight: 20, flexDirection: 'row', alignItems: 'center', gap: 6 },
  requestBadge: { borderRadius: 99, backgroundColor: 'rgba(156,203,255,.12)', paddingHorizontal: 8, paddingVertical: 3 },
  requestText: { color: colors.blue, fontSize: 9, fontWeight: '900' },
  daBadge: { borderRadius: 99, backgroundColor: 'rgba(90,156,230,.20)', paddingHorizontal: 9, paddingVertical: 4 },
  daText: { color: '#8CC5FF', fontSize: 9, fontWeight: '900' },
  refundBadge: { backgroundColor: 'rgba(48,156,100,.20)' },
  refundText: { color: '#5DDB98' },
  chatScreen: { flex: 1, backgroundColor: colors.bg },
  chatHeader: { height: 64, borderBottomWidth: 1, borderBottomColor: colors.line, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 13 },
  chatHeaderCompact: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  chatTitleWrap: { flex: 1, minWidth: 0 },
  chatTitle: { color: colors.text, fontSize: 15, fontWeight: '900' },
  chatNameLine: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  chatSub: { color: colors.faint, fontSize: 10, marginTop: 2 },
  chatPresenceLine: { position: 'absolute', zIndex: 12, top: 36, left: 93, right: 92, minHeight: 20, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.bg, paddingRight: 5 },
  chatActiveNow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  chatActiveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#56D39A' },
  chatActiveText: { color: '#56D39A', fontSize: 10, fontWeight: '800' },
  chatStatusPill: { minWidth: 0, maxWidth: '100%', height: 20, flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 10, backgroundColor: 'rgba(255,255,255,.05)', paddingHorizontal: 8 },
  chatStatusIcon: { color: colors.faint, fontSize: 10, lineHeight: 13 },
  chatStatusText: { flexShrink: 1, color: colors.faint, fontSize: 9, fontWeight: '700' },
  headerIcon: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  chatList: { paddingHorizontal: 16, paddingBottom: 14, gap: 9, flexGrow: 1 },
  chatIntro: { alignItems: 'center', paddingTop: 18, paddingBottom: 22 },
  aiNotice: { height: 27, flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(156,203,255,.42)', paddingHorizontal: 12 },
  aiNoticeText: { color: colors.blue, fontSize: 10, fontWeight: '900' },
  aiQuote: { maxWidth: 300, color: colors.text, fontSize: 11, fontStyle: 'italic', lineHeight: 18, textAlign: 'center', fontWeight: '700', marginTop: 10 },
  noReply: { color: colors.faint, fontSize: 9, marginTop: 2 },
  privateNotice: { color: colors.faint, fontSize: 9, marginTop: 28 },
  dayChip: { display: 'none' },
  dayChipText: { color: colors.muted, fontSize: 9, fontWeight: '800' },
  messageDaySeparator: { alignSelf: 'center', borderWidth: 1, borderColor: colors.line, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6, marginTop: 10, marginBottom: 3 },
  messageDaySeparatorText: { color: colors.muted, fontSize: 9, fontWeight: '800' },
  bubbleWrap: { alignItems: 'flex-start' },
  bubbleWrapMine: { alignItems: 'flex-end' },
  bubble: { position: 'relative', maxWidth: '82%', minWidth: 92, borderRadius: 17, borderBottomLeftRadius: 5, paddingHorizontal: 12, paddingTop: 9, paddingBottom: 23, backgroundColor: colors.surface2 },
  bubbleMine: { borderBottomLeftRadius: 17, borderBottomRightRadius: 5, backgroundColor: '#3678BD' },
  deletedBubble: { backgroundColor: colors.surface2, borderBottomLeftRadius: 5, borderBottomRightRadius: 17 },
  deletedMessage: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  deletedMessageText: { color: colors.faint, fontSize: 13, fontStyle: 'italic', fontWeight: '700' },
  bubbleText: { color: colors.text, fontSize: 13, lineHeight: 19 },
  bubbleTextMine: { color: '#FFFFFF', fontWeight: '500' },
  bubbleTime: { position: 'absolute', right: 10, bottom: 6, color: colors.faint, fontSize: 9 },
  bubbleMeta: { position: 'absolute', right: 8, bottom: 5, flexDirection: 'row', alignItems: 'center', gap: 2 },
  bubbleMetaTime: { color: colors.faint, fontSize: 9 },
  receiptTicks: { width: 13, height: 11, flexDirection: 'row', alignItems: 'center' },
  receiptTick: { color: '#FFFFFF', fontSize: 10, lineHeight: 11, fontWeight: '900' },
  receiptTickSecond: { marginLeft: -4 },
  receiptDelivered: { color: '#FFFFFF', fontWeight: '900' },
  receiptRead: { color: '#FFFFFF', fontWeight: '900' },
  bubbleTimeMine: { color: 'rgba(255,255,255,.70)' },
  replyQuote: { marginBottom: 7, borderLeftWidth: 2, borderLeftColor: colors.blue, backgroundColor: 'rgba(0,0,0,.14)', borderRadius: 8, paddingHorizontal: 9, paddingVertical: 6 },
  replyQuoteMine: { borderLeftColor: 'rgba(255,255,255,.55)' },
  replyName: { color: colors.blue, fontSize: 9, fontWeight: '900' },
  replyBody: { color: colors.faint, fontSize: 11, marginTop: 2 },
  forwarded: { color: colors.faint, fontSize: 9, fontStyle: 'italic', marginBottom: 4 },
  disappearingBubble: { minWidth: 190, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 3 },
  giftBubble: { minWidth: 155, alignItems: 'center', paddingVertical: 3 },
  giftBubbleArt: { width: 94, height: 94 },
  giftBubblePrice: { color: '#E9B85D', fontSize: 11, fontWeight: '900', marginTop: 3 },
  giftMessageBubble: { width: 264, maxWidth: '82%', minHeight: 158, alignItems: 'center', justifyContent: 'center', borderRadius: 18 },
  storyReplyWrap: { alignItems: 'flex-start', marginBottom: 3 },
  storyReplyLabel: { color: colors.faint, fontSize: 9, marginBottom: 5 },
  storyReplyCard: { width: 112, height: 162, borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface2 },
  storyReplyImage: { width: '100%', height: '100%' },
  storyUnavailable: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6 },
  storyUnavailableText: { color: colors.muted, fontSize: 10, fontWeight: '800' },
  storyTime: { position: 'absolute', right: 6, bottom: 5, color: '#FFF', fontSize: 8, fontWeight: '900' },
  storyReaction: { fontSize: 27, lineHeight: 30, marginTop: -13, marginLeft: -5 },
  storyReactionMine: { alignSelf: 'flex-end', marginLeft: 0, marginRight: -5 },
  reactionBadge: { position: 'absolute', right: -9, bottom: -10, minWidth: 25, height: 25, borderRadius: 13, borderWidth: 2, borderColor: colors.bg, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' },
  reactionBadgeMine: { right: -8 },
  reactionText: { fontSize: 13 },
  messageImage: { width: 180, height: 104, borderRadius: 12, marginBottom: 7 },
  mediaPill: { minWidth: 190, flexDirection: 'row', alignItems: 'center', gap: 9 },
  mediaPillMine: {},
  mediaPlay: { width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(156,203,255,.14)', alignItems: 'center', justifyContent: 'center' },
  mediaPlayMine: { backgroundColor: 'rgba(10,12,15,.16)' },
  waveform: { flex: 1, minWidth: 82, height: 30, flexDirection: 'row', alignItems: 'center', gap: 2 },
  waveBar: { width: 3, borderRadius: 2, backgroundColor: colors.blue },
  waveBarMine: { backgroundColor: 'rgba(10,12,15,.62)' },
  mediaDuration: { color: colors.faint, fontSize: 10, fontWeight: '800' },
  mediaDurationMine: { color: 'rgba(255,255,255,.72)' },
  videoMessageShell: { width: 190, maxWidth: 190, minWidth: 190, borderRadius: 0, paddingHorizontal: 0, paddingTop: 0, paddingBottom: 0, backgroundColor: 'transparent' },
  videoCircleBubble: { width: 184, height: 184, borderRadius: 92, overflow: 'hidden', borderWidth: 2, borderColor: 'rgba(156,203,255,.55)', backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' },
  videoCircleMedia: { width: '100%', height: '100%' },
  videoCirclePlay: { position: 'absolute', width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(5,8,11,.58)' },
  videoCircleDuration: { position: 'absolute', bottom: 9, borderRadius: 9, backgroundColor: 'rgba(5,8,11,.78)', paddingHorizontal: 7, paddingVertical: 3 },
  videoCircleDurationText: { color: '#FFF', fontSize: 9, fontWeight: '900' },
  videoRecorderModal: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(5,8,11,.97)', paddingHorizontal: 25 },
  videoRecorderCircle: { width: 244, height: 244, borderRadius: 122, overflow: 'hidden', borderWidth: 2, borderColor: 'rgba(156,203,255,.5)', backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center', marginTop: 22 },
  videoRecorderPreview: { width: '100%', height: '100%' },
  videoRecorderPlaceholder: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center', backgroundColor: '#121A24' },
  videoRecorderPlay: { position: 'absolute', width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(5,8,11,.58)' },
  videoRecordingRing: { position: 'absolute', top: 5, right: 5, bottom: 5, left: 5, borderWidth: 3, borderColor: '#F17878', borderRadius: 117 },
  videoRecorderTime: { color: colors.text, fontSize: 27, fontWeight: '900', marginTop: 20 },
  videoRecorderButton: { width: 86, height: 86, borderRadius: 43, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.blue, marginTop: 20 },
  videoRecorderStop: { backgroundColor: '#F17878' },
  videoTitle: { color: colors.text, fontSize: 13, fontWeight: '900' },
  videoTitleMine: { color: '#FFFFFF' },
  composerWrap: { borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.bg, paddingTop: 7 },
  blockedConversationPanel: { position: 'absolute', zIndex: 20, right: 0, bottom: 0, left: 0, minHeight: 94, alignItems: 'center', justifyContent: 'center', borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.surface, paddingHorizontal: 18, paddingVertical: 12 },
  blockedConversationText: { color: colors.muted, fontSize: 12, textAlign: 'center' },
  unblockButton: { minWidth: 92, height: 34, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(156,203,255,.4)', borderRadius: 18, marginTop: 10 },
  unblockButtonText: { color: colors.blue, fontSize: 12, fontWeight: '900' },
  composerActions: { height: 34, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingTop: 4 },
  composerAction: { minWidth: 32, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', flexDirection: 'row' },
  composerActionActive: { backgroundColor: 'rgba(156,203,255,.12)' },
  timerBadge: { color: colors.blue, fontSize: 8, fontWeight: '900', marginLeft: -2, marginTop: -12 },
  replyPreview: { marginHorizontal: 12, marginTop: 8, minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 9, borderLeftWidth: 2, borderLeftColor: colors.blue, borderRadius: 10, backgroundColor: colors.surface2, paddingHorizontal: 11, paddingVertical: 7 },
  replyPreviewCopy: { flex: 1, minWidth: 0 },
  replyPreviewTitle: { color: colors.blue, fontSize: 10, fontWeight: '900' },
  replyPreviewBody: { color: colors.faint, fontSize: 11, marginTop: 2 },
  inputBar: { flexDirection: 'row', gap: 8, paddingHorizontal: 10, paddingBottom: 7, alignItems: 'flex-end' },
  composerOutsideAction: { width: 34, height: 44, alignItems: 'center', justifyContent: 'center' },
  composerPill: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', borderRadius: 23, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, paddingLeft: 4, paddingRight: 4 },
  inlineAction: { width: 30, height: 36, alignItems: 'center', justifyContent: 'center' },
  inputIcon: { width: 30, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  messageInput: { flex: 1, minWidth: 78, maxHeight: 92, color: colors.text, paddingLeft: 12, paddingRight: 3, paddingVertical: 10, fontSize: 13 },
  sendButton: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.blue, marginBottom: 1 },
  sendButtonIdle: { opacity: 1, backgroundColor: '#426084' },
  priorityFooter: { color: colors.faint, fontSize: 8.5, textAlign: 'center', paddingBottom: 5 },
  priorityStrong: { color: colors.blue, fontWeight: '900' },
  giftMessageCenter: { alignItems: 'center', marginVertical: 3 },
  animatedGiftCard: { width: 190, alignItems: 'center', borderWidth: 1, borderColor: 'rgba(156,203,255,.42)', borderRadius: 18, backgroundColor: '#0E1620', paddingHorizontal: 14, paddingTop: 12, paddingBottom: 10 },
  animatedGiftArt: { width: 96, height: 96 },
  animatedGiftName: { color: colors.text, fontSize: 13, fontWeight: '900', marginTop: 2 },
  animatedGiftMeta: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  animatedGiftFrom: { color: colors.muted, fontSize: 9 },
  animatedGiftNote: { width: '100%', borderTopWidth: 1, borderTopColor: colors.line, color: colors.text, fontSize: 10, fontStyle: 'italic', textAlign: 'center', paddingTop: 8, marginTop: 8 },
  animatedGiftPlay: { color: colors.blue, fontSize: 8.5, fontWeight: '800', marginTop: 6 },
  animatedGiftReceipt: { color: '#FFFFFF', fontSize: 8, marginTop: 5 },
  giftViewer: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#070B10', padding: 28 },
  giftViewerArt: { width: 290, height: 290 },
  giftViewerTitle: { color: 'white', fontSize: 28, fontWeight: '900', marginTop: 18 },
  giftViewerCaption: { color: '#C8D4E1', fontSize: 14, fontStyle: 'italic', textAlign: 'center', marginTop: 8 },
  giftViewerMeta: { flexDirection: 'row', alignItems: 'center', marginTop: 10 },
  giftViewerFor: { color: colors.muted, fontSize: 10 },
  giftViewerClose: { position: 'absolute', bottom: 38, color: colors.faint, fontSize: 9 },
  callCards: { gap: 10, alignItems: 'center', paddingTop: 10, paddingBottom: 4 },
  prototypeCallCard: { width: 214, alignItems: 'center', borderWidth: 1, borderRadius: 18, paddingHorizontal: 14, paddingTop: 14, paddingBottom: 12, shadowColor: '#000', shadowOpacity: .4, shadowRadius: 16, shadowOffset: { width: 0, height: 10 } },
  prototypeCallIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  prototypeCallTitle: { color: colors.text, fontSize: 12.5, lineHeight: 16, fontWeight: '900', textAlign: 'center', marginTop: 8 },
  prototypeCallTopic: { color: 'rgba(255,255,255,.75)', fontSize: 10.5, lineHeight: 14, fontStyle: 'italic', textAlign: 'center', marginTop: 4 },
  prototypeCallMetaRow: { maxWidth: 190, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', marginTop: 5 },
  prototypeCallMeta: { color: colors.faint, fontSize: 9.5, lineHeight: 13, textAlign: 'center', marginTop: 5 },
  prototypeCallPolicy: { maxWidth: 188, color: '#7895A5', fontSize: 8.5, lineHeight: 13, textAlign: 'center', marginTop: 6 },
  prototypeCallLink: { color: colors.blue, fontWeight: '800' },
  prototypeCallButton: { width: '100%', minHeight: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18, backgroundColor: colors.blue, marginTop: 11 },
  prototypeCallButtonText: { color: colors.bg, fontSize: 10, fontWeight: '900' },
  inlineCallScheduler: { width: '100%', alignItems: 'center', borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,.1)', paddingTop: 10, marginTop: 10 },
  inlineCallLabelRow: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, marginBottom: 7 },
  inlineCallLabel: { color: '#7898BD', fontSize: 7.5, lineHeight: 10, fontWeight: '900', letterSpacing: .65 },
  inlinePickerPanel: { width: '100%', minHeight: 47, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(156,203,255,.2)', borderRadius: 12, backgroundColor: 'rgba(255,255,255,.035)', paddingHorizontal: 2 },
  inlinePicker: { alignSelf: 'center', transform: [{ scale: .86 }] },
  inlineConfirmButton: { minHeight: 39, marginTop: 9 },
  inlineCancelButton: { minHeight: 31, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, marginTop: 2 },
  inlineCallCancel: { color: '#7E8998', fontSize: 9.5, fontWeight: '700' },
  callCard: { width: '82%', maxWidth: 330, alignItems: 'center', borderWidth: 1, borderColor: '#3D536C', borderRadius: 18, backgroundColor: '#111923', paddingHorizontal: 16, paddingVertical: 15 },
  callCardConfirmed: { borderColor: '#28745B' },
  callCardIcon: { width: 43, height: 43, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: '#193044', marginBottom: 8 },
  callCardTitle: { color: colors.text, fontSize: 15, fontWeight: '900' },
  callCardTopic: { color: colors.muted, fontSize: 11, fontStyle: 'italic', textAlign: 'center', marginTop: 5 },
  callCardMeta: { color: colors.blue, fontSize: 10, fontWeight: '700', marginTop: 7 },
  callCardTime: { color: colors.faint, fontSize: 9, textAlign: 'center', marginTop: 5 },
  callConfirmedMeta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  callPolicy: { maxWidth: 230, color: '#7895A5', fontSize: 9, lineHeight: 13, textAlign: 'center', marginTop: 10 },
  callPolicyLink: { color: '#73B9FF', fontWeight: '900', textDecorationLine: 'underline' },
  callScheduleButton: { width: '100%', minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#779ECF', marginTop: 13 },
  callScheduleText: { color: '#08101A', fontSize: 12, fontWeight: '900' },
  callRescheduleButton: { minHeight: 34, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, borderWidth: 1, borderColor: '#356C5A', borderRadius: 18, marginTop: 11 },
  callRescheduleText: { color: '#75D7AE', fontSize: 10, fontWeight: '800' },
  directThreadState: { minHeight: 34, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: 'rgba(156,203,255,.04)', paddingHorizontal: 12 },
  directThreadStateText: { color: colors.muted, fontSize: 10, fontWeight: '800' },
  sendButtonSmall: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.blue },
  recordingTray: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 22, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, paddingHorizontal: 10 },
  recordingDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#FF6B6B' },
  recordingTime: { color: colors.text, fontSize: 11, fontWeight: '900', minWidth: 34 },
  recordingBars: { flex: 1, minWidth: 40, height: 26, flexDirection: 'row', alignItems: 'center', gap: 2, overflow: 'hidden' },
  recordingBar: { width: 3, borderRadius: 2, backgroundColor: colors.blue },
  stopButton: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.blue, alignItems: 'center', justifyContent: 'center' },
  voiceRecorderModal: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(5,8,11,.97)', paddingHorizontal: 28 },
  voiceRecorderCancel: { position: 'absolute', top: Platform.OS === 'ios' ? 62 : 28, right: 22, padding: 10 },
  voiceRecorderCancelText: { color: colors.text, fontSize: 13, fontWeight: '700' },
  voiceRecorderTitle: { color: colors.text, fontSize: 21, fontWeight: '900' },
  voiceRecorderHint: { color: colors.faint, fontSize: 12, marginTop: 18 },
  voiceRecorderWave: { height: 52, width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3, marginTop: 16, overflow: 'hidden' },
  voiceRecorderBar: { width: 3, borderRadius: 2, backgroundColor: colors.blue },
  voiceRecorderTime: { color: colors.text, fontSize: 27, fontWeight: '900', marginTop: 8 },
  voiceRecorderButton: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.blue, marginTop: 20 },
  voiceRecorderButtonLive: { backgroundColor: colors.blue },
  voicePreviewActions: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, marginTop: 24 },
  voicePreviewIcon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line, borderRadius: 24, backgroundColor: colors.surface },
  voicePreviewSendIcon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: colors.blue },
  voicePreviewSecondary: { minWidth: 92, height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderColor: colors.line, borderRadius: 22, backgroundColor: colors.surface },
  voicePreviewActionText: { color: colors.text, fontSize: 11, fontWeight: '800' },
  voicePreviewDeleteText: { color: '#F17878', fontSize: 11, fontWeight: '800' },
  voicePreviewSend: { minWidth: 88, height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: 22, backgroundColor: colors.blue },
  voicePreviewSendText: { color: colors.bg, fontSize: 12, fontWeight: '900' },
  voiceRecorderFoot: { color: colors.faint, fontSize: 11, marginTop: 24 },
  requestPanel: { borderTopWidth: 1, borderTopColor: colors.line, paddingHorizontal: 18, paddingTop: 14, paddingBottom: 10 },
  requestTitle: { color: colors.text, fontSize: 14, fontWeight: '900', textAlign: 'center' },
  requestCopy: { color: colors.faint, fontSize: 11, textAlign: 'center', marginTop: 4 },
  requestActions: { flexDirection: 'row', gap: 10, marginTop: 13 },
  requestDecline: { flex: 1, height: 43, borderRadius: 22, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  requestDeclineText: { color: '#FF8080', fontSize: 13, fontWeight: '900' },
  requestAccept: { flex: 1, height: 43, borderRadius: 22, backgroundColor: colors.blue, alignItems: 'center', justifyContent: 'center' },
  requestAcceptText: { color: colors.bg, fontSize: 13, fontWeight: '900' },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,.58)' },
  chatOptionsOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(2,4,8,.68)' },
  chatOptionsSheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderBottomWidth: 0, borderColor: colors.line, backgroundColor: '#0D1117', paddingHorizontal: 18, paddingTop: 9, paddingBottom: Platform.OS === 'ios' ? 30 : 20 },
  chatOptionsHandle: { width: 34, height: 4, alignSelf: 'center', borderRadius: 3, backgroundColor: 'rgba(255,255,255,.32)', marginBottom: 20 },
  chatOptionsTitle: { color: colors.text, fontSize: 20, fontWeight: '900', marginBottom: 10 },
  chatOptionRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 16, borderBottomWidth: 1, borderBottomColor: colors.line, paddingHorizontal: 6 },
  chatOptionLabel: { flex: 1, color: colors.text, fontSize: 14, fontWeight: '800' },
  chatOptionDanger: { color: colors.danger },
  reportOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(2,4,8,.68)' },
  reportSheet: { maxHeight: '58%', minHeight: 430, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderBottomWidth: 0, borderColor: colors.line, backgroundColor: '#0D1117', paddingHorizontal: 16, paddingTop: 9, paddingBottom: Platform.OS === 'ios' ? 28 : 18 },
  reportSuccessSheet: { minHeight: 225, maxHeight: 225 },
  reportHandle: { width: 34, height: 4, alignSelf: 'center', borderRadius: 3, backgroundColor: 'rgba(255,255,255,.32)', marginBottom: 20 },
  reportTitle: { color: colors.text, fontSize: 20, fontWeight: '900' },
  reportSubtitle: { color: colors.blue, fontSize: 13, marginTop: 6, marginBottom: 10 },
  reportReasons: { flexGrow: 0 },
  reportReasonRow: { height: 42, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: colors.line },
  reportReasonText: { flex: 1, color: colors.text, fontSize: 13, fontWeight: '800' },
  reportLoading: { position: 'absolute', right: 20, top: 19 },
  reportSuccess: { flex: 1, alignItems: 'center', paddingHorizontal: 4 },
  reportSuccessTitle: { color: colors.text, fontSize: 18, fontWeight: '900', marginTop: 12 },
  reportSuccessCopy: { color: colors.muted, fontSize: 13, marginTop: 6 },
  reportDone: { width: '100%', height: 42, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line, borderRadius: 13, backgroundColor: 'rgba(255,255,255,.08)', marginTop: 18 },
  reportDoneText: { color: colors.text, fontSize: 14, fontWeight: '900' },
  confirmOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(2,4,8,.7)' },
  deleteMessageSheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderBottomWidth: 0, borderColor: colors.line, backgroundColor: '#0D1117', paddingHorizontal: 18, paddingTop: 9, paddingBottom: Platform.OS === 'ios' ? 28 : 18 },
  deleteMessageTitle: { color: colors.text, fontSize: 20, fontWeight: '900', marginBottom: 10 },
  deleteMessageRow: { minHeight: 66, flexDirection: 'row', alignItems: 'center', gap: 14, borderBottomWidth: 1, borderBottomColor: colors.line, paddingVertical: 10 },
  deleteMessageCopy: { flex: 1 },
  deleteMessageLabel: { color: colors.danger, fontSize: 14, fontWeight: '900' },
  deleteMessageHint: { color: colors.faint, fontSize: 10, lineHeight: 15, marginTop: 3 },
  deleteMessageCancel: { height: 46, alignItems: 'center', justifyContent: 'center', marginTop: 5 },
  deleteMessageCancelText: { color: colors.muted, fontSize: 13, fontWeight: '800' },
  confirmSheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderBottomWidth: 0, borderColor: colors.line, backgroundColor: '#0D1117', paddingHorizontal: 22, paddingTop: 9, paddingBottom: Platform.OS === 'ios' ? 26 : 18 },
  confirmHandle: { width: 34, height: 4, alignSelf: 'center', borderRadius: 3, backgroundColor: 'rgba(255,255,255,.32)', marginBottom: 20 },
  confirmTitle: { color: colors.text, fontSize: 20, fontWeight: '900' },
  confirmCopy: { color: colors.muted, fontSize: 13, lineHeight: 20, marginTop: 6 },
  confirmAction: { height: 43, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line, borderRadius: 13, backgroundColor: 'rgba(255,255,255,.08)', marginTop: 17 },
  confirmActionText: { color: colors.danger, fontSize: 15, fontWeight: '900' },
  confirmCancel: { height: 43, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  confirmCancelText: { color: colors.muted, fontSize: 12 },
  contextRoot: { flex: 1, backgroundColor: 'rgba(3,5,8,.36)' },
  contextOverlay: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(3,5,8,.34)', paddingHorizontal: 17 },
  contextStack: { width: '100%', maxWidth: 340, gap: 10 },
  contextPreview: { width: '100%', minHeight: 82, flexDirection: 'row', alignItems: 'center', gap: 13, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,.10)', backgroundColor: '#171C24', paddingHorizontal: 15, shadowColor: '#000', shadowOpacity: .38, shadowRadius: 24, elevation: 16 },
  contextPreviewCopy: { flex: 1, minWidth: 0 },
  contextName: { color: colors.text, fontSize: 14, fontWeight: '900' },
  contextAt: { color: colors.blue },
  contextSnippet: { color: colors.faint, fontSize: 12, marginTop: 4 },
  contextMenu: { width: 250, alignSelf: 'flex-start', overflow: 'hidden', borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,.07)', backgroundColor: '#1B2029', shadowColor: '#000', shadowOpacity: .42, shadowRadius: 24, elevation: 18 },
  contextAction: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,.09)', paddingHorizontal: 15 },
  contextActionText: { color: colors.text, fontSize: 14, fontWeight: '500' },
  contextDanger: { color: '#F17878' },
  messageActionOverlay: { flex: 1, justifyContent: 'center', backgroundColor: 'rgba(2,4,8,.60)', paddingHorizontal: 22, paddingVertical: 40 },
  messageActionStack: { width: '100%', maxWidth: 360, alignSelf: 'center', gap: 12 },
  hiddenActionStack: { display: 'none' },
  reactionPicker: { minHeight: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', borderRadius: 27, borderWidth: 1, borderColor: 'rgba(255,255,255,.09)', backgroundColor: '#181D25', paddingHorizontal: 6, shadowColor: '#000', shadowOpacity: .45, shadowRadius: 18, elevation: 16 },
  reactionPickerExpanded: { minHeight: 104, flexWrap: 'wrap', justifyContent: 'flex-start', paddingVertical: 4 },
  reactionChoice: { width: 42, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
  reactionChoiceSelected: { backgroundColor: 'rgba(78,145,230,.42)' },
  reactionChoiceText: { width: '100%', height: '100%', fontSize: 23, lineHeight: 44, textAlign: 'center', textAlignVertical: 'center', includeFontPadding: false },
  reactionMore: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19, backgroundColor: 'rgba(255,255,255,.08)' },
  allReactionsOverlay: { position: 'absolute', zIndex: 30, top: 0, right: 0, bottom: 0, left: 0, justifyContent: 'flex-end', backgroundColor: 'rgba(2,4,8,.68)' },
  allReactionsSheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderBottomWidth: 0, borderColor: 'rgba(255,255,255,.08)', backgroundColor: '#11161E', paddingHorizontal: 28, paddingTop: 10, paddingBottom: Platform.OS === 'ios' ? 34 : 24 },
  allReactionsHandle: { width: 34, height: 4, alignSelf: 'center', borderRadius: 2, backgroundColor: 'rgba(255,255,255,.35)', marginBottom: 18 },
  allReactionsGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  allReactionChoice: { width: '20%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
  allReactionChoiceSelected: { backgroundColor: 'rgba(78,145,230,.30)' },
  allReactionEmoji: { width: '100%', height: '100%', fontSize: 29, textAlign: 'center', textAlignVertical: 'center', includeFontPadding: false },
  allReactionsHint: { marginTop: 10, color: colors.faint, fontSize: 10, textAlign: 'center' },
  messageActionPreview: { maxWidth: '82%', alignSelf: 'flex-start', borderRadius: 18, borderBottomLeftRadius: 5, backgroundColor: '#20242B', paddingHorizontal: 15, paddingVertical: 11 },
  messageActionPreviewMine: { alignSelf: 'flex-end', borderBottomLeftRadius: 18, borderBottomRightRadius: 5, backgroundColor: '#3678BD' },
  messageActionPreviewText: { color: colors.text, fontSize: 14, lineHeight: 19 },
  messageActionPreviewTextMine: { color: '#FFFFFF' },
  messageActionPreviewTime: { marginTop: 4, color: colors.faint, fontSize: 9, textAlign: 'right' },
  messageActionPreviewTimeMine: { color: 'rgba(255,255,255,.70)' },
  messageActionMenu: { width: 248, alignSelf: 'flex-end', overflow: 'hidden', borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,.09)', backgroundColor: '#20242B', shadowColor: '#000', shadowOpacity: .46, shadowRadius: 22, elevation: 18 },
  selectedMessageWrap: { borderRadius: 14, backgroundColor: 'rgba(112,169,255,.13)' },
  messageSelectionMark: { position: 'absolute', left: -2, top: '50%', width: 22, height: 22, marginTop: -11, borderRadius: 11, borderWidth: 1, borderColor: colors.muted, alignItems: 'center', justifyContent: 'center' },
  messageSelectionMarkActive: { borderColor: colors.blue, backgroundColor: colors.blue },
  selectionToolbar: { position: 'absolute', zIndex: 80, left: 0, right: 0, bottom: 0, minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: '#0D1015', paddingHorizontal: 12, paddingTop: 10 },
  selectionToolbarButton: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,.05)' },
  selectionToolbarCount: { flex: 1, color: colors.text, fontSize: 14, fontWeight: '800' },
  filterSheet: { maxHeight: '82%', borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderBottomWidth: 0, borderColor: colors.line, backgroundColor: '#0D1015', paddingHorizontal: 20, paddingTop: 10, paddingBottom: Platform.OS === 'ios' ? 26 : 18 },
  attachmentBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(2,4,8,.70)' },
  attachmentSheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderBottomWidth: 0, borderColor: colors.line, backgroundColor: '#0D1117', paddingHorizontal: 20, paddingTop: 9, paddingBottom: Platform.OS === 'ios' ? 30 : 22 },
  attachmentRow: { minHeight: 66, flexDirection: 'row', alignItems: 'center', gap: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  attachmentIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: '#172131' },
  attachmentCopy: { flex: 1, minWidth: 0 },
  attachmentTitle: { color: colors.text, fontSize: 14, fontWeight: '900' },
  attachmentSubtitle: { color: colors.faint, fontSize: 11, marginTop: 3 },
  directOfferScreen: { flex: 1, backgroundColor: '#080B0F' },
  directOfferHeader: { height: 66, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderBottomColor: colors.line, paddingHorizontal: 16 },
  directOfferBack: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  directOfferName: { color: colors.text, fontSize: 15, fontWeight: '900' },
  directOfferLabel: { color: colors.blue, fontSize: 10, marginTop: 2 },
  directOfferContent: { paddingHorizontal: 22, paddingTop: 28, paddingBottom: 150 },
  directOfferHero: { alignItems: 'center', borderBottomWidth: 1, borderBottomColor: colors.line, paddingBottom: 26 },
  directOfferTitle: { color: colors.text, fontSize: 21, fontWeight: '900', textAlign: 'center', marginTop: 12 },
  directOfferLead: { color: colors.muted, fontSize: 13, lineHeight: 20, textAlign: 'center', marginTop: 8 },
  directOfferFeature: { flexDirection: 'row', gap: 14, paddingVertical: 17 },
  directOfferFeatureIcon: { width: 38, height: 38, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(156,203,255,.32)', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(156,203,255,.07)' },
  directOfferFeatureTitle: { color: colors.text, fontSize: 13, fontWeight: '900' },
  directOfferFeatureCopy: { color: colors.muted, fontSize: 11, lineHeight: 17, marginTop: 4 },
  directOfferActions: { position: 'absolute', right: 0, bottom: 0, left: 0, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: '#080B0F', paddingHorizontal: 20, paddingTop: 12, paddingBottom: Platform.OS === 'ios' ? 28 : 18 },
  directOfferIncluded: { height: 42, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(156,203,255,.45)', borderRadius: 22, marginBottom: 8 },
  directOfferIncludedText: { color: colors.blue, fontSize: 12, fontWeight: '900' },
  directOfferButton: { height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.blue },
  directOfferButtonText: { color: colors.bg, fontSize: 13, fontWeight: '900' },
  directOfferBalance: { color: '#E9B85D', fontSize: 10, textAlign: 'center', marginTop: 8 },
  filterHead: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  filterTitle: { color: colors.text, fontSize: 20, fontWeight: '900' },
  filterClose: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  filterRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 8, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,.07)' },
  filterCreatorStart: { marginTop: 4, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,.07)' },
  filterCopy: { flex: 1, minWidth: 0 },
  filterLabel: { color: colors.text, fontSize: 14, fontWeight: '800' },
  filterSubtitle: { color: colors.faint, fontSize: 11, marginTop: 2 },
  giftSheet: { height: '72%', borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderBottomWidth: 0, borderColor: colors.line, backgroundColor: '#0D1015', paddingHorizontal: 16, paddingTop: 10, paddingBottom: Platform.OS === 'ios' ? 26 : 18 },
  giftHint: { color: colors.faint, fontSize: 11, marginTop: 3 },
  giftGrid: { paddingTop: 14, paddingBottom: 20 },
  giftColumns: { gap: 9, marginBottom: 9 },
  giftCard: { flex: 1, minWidth: 0, maxWidth: '32%', minHeight: 136, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', padding: 8 },
  giftArt: { width: 68, height: 68 },
  giftName: { color: colors.text, fontSize: 10, fontWeight: '800', marginTop: 5, maxWidth: '100%' },
  giftPrice: { color: '#E9B85D', fontSize: 9, fontWeight: '900', marginTop: 3 },
  timerSheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderBottomWidth: 0, borderColor: colors.line, backgroundColor: '#1B212C', paddingHorizontal: 20, paddingTop: 10, paddingBottom: Platform.OS === 'ios' ? 26 : 18 },
  timerLabel: { flex: 1, color: colors.text, fontSize: 14, fontWeight: '800' },
  timerNotice: { color: colors.faint, fontSize: 10, lineHeight: 15, marginTop: 12 },
  disappearingViewer: { flex: 1, backgroundColor: '#000' },
  viewerHead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingBottom: 10 },
  viewerClose: { width: 42, height: 42, flexShrink: 0, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,.10)' },
  viewerContent: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 22 },
  viewerMedia: { width: '100%', height: '100%' },
  viewerVoice: { width: '100%', maxWidth: 360 },
  viewerText: { color: '#FFF', fontSize: 24, lineHeight: 34, textAlign: 'center', fontWeight: '700' },
  directSetupSheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderBottomWidth: 0, borderColor: colors.line, backgroundColor: '#1B212C', paddingHorizontal: 20, paddingTop: 10, paddingBottom: Platform.OS === 'ios' ? 28 : 20 },
  settingRow: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 14, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,.07)', paddingVertical: 9 },
  fieldLabel: { color: colors.faint, fontSize: 10, fontWeight: '700', marginTop: 12, marginBottom: 5 },
  settingInput: { height: 43, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface2, color: colors.text, paddingHorizontal: 12, fontSize: 14, fontWeight: '800' },
  settingFields: { flexDirection: 'row', gap: 10 },
  settingField: { flex: 1 },
  saveSettings: { height: 46, borderRadius: 23, backgroundColor: colors.blue, alignItems: 'center', justifyContent: 'center', marginTop: 18 },
  saveSettingsText: { color: colors.bg, fontSize: 13, fontWeight: '900' },
  newSheet: { maxHeight: '82%', minHeight: '62%', borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 18 },
  newChoiceSheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderBottomWidth: 0, borderColor: colors.line, backgroundColor: '#1B212C', paddingHorizontal: 20, paddingTop: 10, paddingBottom: Platform.OS === 'ios' ? 30 : 22 },
  choiceRow: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,.07)', paddingVertical: 10 },
  choiceIcon: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  groupChoiceIcon: { backgroundColor: 'rgba(183,156,255,.08)', borderRadius: 16 },
  newGroupSheet: { height: '78%', borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderBottomWidth: 0, borderColor: colors.line, backgroundColor: '#1B212C', paddingHorizontal: 20, paddingTop: 10, paddingBottom: Platform.OS === 'ios' ? 28 : 18 },
  groupIdentity: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  groupAvatar: { width: 58, height: 58, borderRadius: 29, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.faint, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  groupAvatarImage: { width: '100%', height: '100%' },
  groupName: { flex: 1, marginTop: 0, marginBottom: 0 },
  groupMembersTitle: { color: colors.text, fontSize: 14, fontWeight: '900', marginTop: 18, marginBottom: 8 },
  groupSearch: { height: 42, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 13, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface2, paddingHorizontal: 12, marginBottom: 4 },
  groupSearchInput: { flex: 1, color: colors.text, fontSize: 13 },
  groupPerson: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 11, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,.07)' },
  groupHeaderIdentity: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 9 },
  groupSender: { color: colors.blue, fontSize: 9, fontWeight: '900', marginBottom: 3 },
  groupInfoSheet: { height: '82%', borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderBottomWidth: 0, borderColor: colors.line, backgroundColor: '#1B212C', paddingHorizontal: 20, paddingTop: 10, paddingBottom: Platform.OS === 'ios' ? 28 : 18 },
  groupInfoIdentity: { alignItems: 'center', gap: 9, paddingVertical: 12 },
  groupInfoName: { minWidth: 180, maxWidth: '90%', height: 42, borderRadius: 12, borderWidth: 1, borderColor: colors.line, color: colors.text, textAlign: 'center', fontSize: 16, fontWeight: '900', paddingHorizontal: 12 },
  groupInfoSave: { borderRadius: 99, backgroundColor: 'rgba(156,203,255,.12)', paddingHorizontal: 18, paddingVertical: 8 },
  groupInfoSaveText: { color: colors.blue, fontSize: 11, fontWeight: '900' },
  groupInfoHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  addMemberText: { color: colors.blue, fontSize: 12, fontWeight: '900' },
  memberCheck: { width: 24, height: 24, borderRadius: 12, borderWidth: 1, borderColor: colors.faint, alignItems: 'center', justifyContent: 'center' },
  memberCheckActive: { borderColor: colors.blue, backgroundColor: colors.blue },
  createGroupButton: { height: 47, borderRadius: 13, backgroundColor: colors.blue, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  createGroupText: { color: colors.bg, fontSize: 13, fontWeight: '900' },
  sheetHandle: { alignSelf: 'center', width: 38, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,.25)', marginBottom: 14 },
  sheetTitle: { color: colors.text, fontSize: 17, fontWeight: '900' },
  searchInput: { height: 44, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface2, color: colors.text, paddingHorizontal: 13, marginTop: 10, marginBottom: 8 },
  searchLoading: { paddingVertical: 20 },
  emptyPeople: { color: colors.muted, textAlign: 'center', paddingVertical: 28 },
  personRow: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 11, borderBottomWidth: 1, borderBottomColor: colors.line },
  disabled: { opacity: .55 },
});
