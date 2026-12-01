import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, DeviceEventEmitter, Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { api, resolveMediaUrl, type PaidCall } from '../services/api';
import { getMessageSocket } from '../services/messageSocket';
import type { Session } from '../types';

declare const require: (name: string) => unknown;

type Person = { id?: string; displayName?: string; avatarUrl?: string | null };
type Live = { id: string; direction: 'INCOMING' | 'OUTGOING'; state: string; person: Person; topic?: string; priceStars?: number; durationLimitSeconds?: number; connectedAt?: number };
type WebRtcModule = typeof import('react-native-webrtc');
let webRtc: WebRtcModule | null = null;
try { webRtc = require('react-native-webrtc') as WebRtcModule; } catch { webRtc = null; }
const personFor = (call: PaidCall) => call.direction === 'OUTGOING' ? call.recipient : call.caller;
const when = (value?: string | null) => value ? new Date(value).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';

export function CallLifecycle({ session, children }: { session: Session; children: React.ReactNode }) {
  const [pending, setPending] = useState<PaidCall | null>(null);
  const [reminder, setReminder] = useState<PaidCall | null>(null);
  const [live, setLive] = useState<Live | null>(null);
  const [date, setDate] = useState(() => new Date(Date.now() + 3600000));
  const [showPicker, setShowPicker] = useState(false);
  const [busy, setBusy] = useState(false);
  const [muted, setMuted] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const liveRef = useRef<Live | null>(null);
  const peerRef = useRef<any>(null);
  const streamRef = useRef<any>(null);
  const queuedRef = useRef<any[]>([]);
  const iceRef = useRef<RTCIceServer[]>([]);
  const reportedRef = useRef(false);
  const dismissedRef = useRef(new Set<string>());
  const updateLive = useCallback((next: Live | null | ((value: Live | null) => Live | null)) => setLive((old) => { const value = typeof next === 'function' ? next(old) : next; liveRef.current = value; return value; }), []);
  const cleanup = useCallback(() => { streamRef.current?.getTracks().forEach((track: any) => track.stop()); streamRef.current = null; peerRef.current?.close(); peerRef.current = null; queuedRef.current = []; reportedRef.current = false; setMuted(false); setElapsed(0); }, []);
  const finish = useCallback((state?: string) => { cleanup(); if (!state) return updateLive(null); updateLive((call) => call ? { ...call, state } : null); setTimeout(() => { if (liveRef.current?.state === state) updateLive(null); }, 1800); }, [cleanup, updateLive]);
  const ensureMedia = useCallback(async () => { if (!webRtc) throw new Error('NATIVE_CALL_UNAVAILABLE'); if (!streamRef.current) streamRef.current = await webRtc.mediaDevices.getUserMedia({ audio: true, video: false }); return streamRef.current; }, []);
  const createPeer = useCallback(async () => {
    if (!webRtc) throw new Error('NATIVE_CALL_UNAVAILABLE');
    if (peerRef.current) return peerRef.current;
    const peer = new webRtc.RTCPeerConnection({ iceServers: iceRef.current }); peerRef.current = peer;
    streamRef.current?.getTracks().forEach((track: any) => peer.addTrack(track, streamRef.current!));
    peer.addEventListener('icecandidate', (event: any) => { if (event.candidate && liveRef.current?.id) getMessageSocket(session.accessToken)?.emit('call:signal', { callId: liveRef.current.id, candidate: event.candidate }); });
    peer.addEventListener('connectionstatechange', () => { if (peer.connectionState === 'connected') { updateLive((call) => call ? { ...call, state: 'ACTIVE', connectedAt: call.connectedAt || Date.now() } : null); if (!reportedRef.current) { reportedRef.current = true; getMessageSocket(session.accessToken)?.emit('call:connected', { callId: liveRef.current?.id }); } } if (peer.connectionState === 'failed') finish('FAILED'); });
    return peer;
  }, [finish, session.accessToken, updateLive]);

  useEffect(() => { api.getCallConfiguration().then((x) => { iceRef.current = x.iceServers || []; }).catch(() => undefined); }, []);
  useEffect(() => {
    const subscription = DeviceEventEmitter.addListener('paid-call:requested', ({ call, person }: { call: Partial<PaidCall> & { id: string }; person: Person }) => setPending({ type: 'AUDIO', status: 'REQUESTED', direction: 'OUTGOING', caller: { id: String(session.user.id || '') }, recipient: person as PaidCall['recipient'], paid: true, settlementStatus: 'HELD', ...call }));
    const openSubscription = DeviceEventEmitter.addListener('paid-call:open', (call: PaidCall) => setPending(call));
    return () => { subscription.remove(); openSubscription.remove(); };
  }, [session.user.id]);
  useEffect(() => {
    let mounted = true;
    const sync = async () => { try { const calls = (await api.getCallHistory()).calls || []; if (!mounted) return; const open = calls.filter((c) => c.paid && c.settlementStatus === 'HELD' && !c.endedAt && ['REQUESTED', 'RINGING'].includes(c.status)); const now = Date.now(); const due = open.find((c) => c.scheduledFor && new Date(c.scheduledFor).getTime() <= now); if (due && (!liveRef.current || liveRef.current.id === due.id)) updateLive({ id: due.id, direction: due.direction, state: 'REQUESTED', person: personFor(due), topic: due.topic, priceStars: due.priceStars, durationLimitSeconds: due.durationLimitSeconds }); const action = open.find((c) => !c.scheduledFor && c.direction === 'INCOMING') || open.find((c) => c.rescheduleRequestedBy && c.rescheduleRequestedBy !== session.user.id); setPending(action || null); const soon = open.find((c) => c.scheduledFor && new Date(c.scheduledFor).getTime() > now && new Date(c.scheduledFor).getTime() <= now + 600000 && !dismissedRef.current.has(c.id)); setReminder(soon || null); } catch {} };
    sync(); const timer = setInterval(sync, 30000); return () => { mounted = false; clearInterval(timer); };
  }, [session.user.id, updateLive]);

  useEffect(() => {
    const socket = getMessageSocket(session.accessToken); if (!socket) return;
    const incoming = (p: any) => updateLive({ id: p.callId, direction: 'INCOMING', state: 'REQUESTED', person: p.caller || {}, topic: p.topic, priceStars: p.priceStars, durationLimitSeconds: p.durationLimitSeconds });
    const outgoing = (p: any) => updateLive({ id: p.callId, direction: 'OUTGOING', state: 'REQUESTED', person: p.person || {}, topic: p.topic, priceStars: p.priceStars, durationLimitSeconds: p.durationLimitSeconds });
    const accepted = ({ callId, joinRequired }: any) => { if (liveRef.current?.id === callId) updateLive((c) => c ? { ...c, state: joinRequired ? 'JOIN_READY' : 'CONNECTING' } : null); };
    const signal = async ({ callId, description, candidate }: any) => { if (liveRef.current?.id !== callId) return; try { if (!webRtc) return; const peer = await createPeer(); if (description) { await peer.setRemoteDescription(new webRtc.RTCSessionDescription(description)); for (const queued of queuedRef.current.splice(0)) await peer.addIceCandidate(queued); if (description.type === 'offer') { const answer = await peer.createAnswer(); await peer.setLocalDescription(answer); socket.emit('call:signal', { callId, description: peer.localDescription }); } } else if (candidate) { const ice = new webRtc.RTCIceCandidate(candidate); if (peer.remoteDescription) await peer.addIceCandidate(ice); else queuedRef.current.push(ice); } } catch { Alert.alert('Connection problem', 'The secure audio connection could not be established.'); } };
    const ended = ({ callId, status }: any) => { if (liveRef.current?.id === callId) finish(status === 'MISSED' ? 'MISSED' : status === 'DECLINED' ? 'DECLINED' : 'ENDED'); };
    const scheduled = (call: PaidCall) => setPending(call); const rescheduled = (call: PaidCall) => setPending(call);
    const remind = ({ callId }: any) => api.getCallHistory().then((x) => setReminder((x.calls || []).find((c) => c.id === callId) || null));
    socket.on('call:incoming', incoming); socket.on('call:scheduled-outgoing', outgoing); socket.on('call:accepted', accepted); socket.on('call:join-ready', accepted); socket.on('call:signal', signal); socket.on('call:ended', ended); socket.on('call:scheduled', scheduled); socket.on('call:reschedule-requested', rescheduled); socket.on('call:reminder', remind);
    return () => { socket.off('call:incoming', incoming); socket.off('call:scheduled-outgoing', outgoing); socket.off('call:accepted', accepted); socket.off('call:join-ready', accepted); socket.off('call:signal', signal); socket.off('call:ended', ended); socket.off('call:scheduled', scheduled); socket.off('call:reschedule-requested', rescheduled); socket.off('call:reminder', remind); cleanup(); };
  }, [cleanup, createPeer, finish, session.accessToken, updateLive]);
  useEffect(() => { if (live?.state !== 'ACTIVE') return; const start = live.connectedAt || Date.now(); const timer = setInterval(() => setElapsed(Math.floor((Date.now() - start) / 1000)), 1000); return () => clearInterval(timer); }, [live?.connectedAt, live?.state]);

  const schedule = async () => { if (!pending) return; setBusy(true); try { const result = await api.schedulePaidCall(pending.id, date.toISOString()); setPending(result.call); setShowPicker(false); } catch (e) { Alert.alert('Could not confirm time', e instanceof Error ? e.message : 'Please retry.'); } finally { setBusy(false); } };
  const reschedule = async () => { if (!pending) return; setBusy(true); try { const result = await api.requestCallReschedule(pending.id); setPending(result.call); Alert.alert('Reschedule requested', 'The other person can choose a new time within 24 hours.'); } catch (e) { Alert.alert('Could not reschedule', e instanceof Error ? e.message : 'Please retry.'); } finally { setBusy(false); } };
  const nativeCallError = (error: unknown) => Alert.alert(webRtc ? 'Microphone required' : 'Live calls need the OnlyMe app', webRtc ? 'Allow microphone access to continue.' : 'Scheduling and reminders work in Expo Go, but the live audio connection requires a native OnlyMe development or App Store build.');
  const accept = async () => { if (!live) return; try { await ensureMedia(); await createPeer(); getMessageSocket(session.accessToken)?.emit('call:accept', { callId: live.id }, (r: any) => r?.ok ? updateLive((c) => c ? { ...c, state: r.waitingForJoin ? 'WAITING_FOR_JOIN' : 'CONNECTING' } : null) : finish('MISSED')); } catch (error) { nativeCallError(error); } };
  const join = async () => { if (!live) return; try { await ensureMedia(); const peer = await createPeer(); getMessageSocket(session.accessToken)?.emit('call:join', { callId: live.id }, async (r: any) => { if (!r?.ok) return finish('MISSED'); const offer = await peer.createOffer(); await peer.setLocalDescription(offer); getMessageSocket(session.accessToken)?.emit('call:signal', { callId: live.id, description: peer.localDescription }); updateLive((c) => c ? { ...c, state: 'CONNECTING' } : null); }); } catch (error) { nativeCallError(error); } };
  const end = () => { if (live) getMessageSocket(session.accessToken)?.emit(live.direction === 'INCOMING' && live.state === 'REQUESTED' ? 'call:decline' : 'call:end', { callId: live.id, reason: 'HANGUP' }); finish(); };
  const toggleMute = () => { const next = !muted; streamRef.current?.getAudioTracks().forEach((track: any) => { track.enabled = !next; }); setMuted(next); };
  const mine = pending?.rescheduleRequestedBy === session.user.id;
  const choose = Boolean(pending && (!pending.scheduledFor ? pending.direction === 'INCOMING' : pending.rescheduleRequestedBy && !mine));
  const seconds = live?.durationLimitSeconds ? Math.max(0, live.durationLimitSeconds - elapsed) : elapsed;

  return <>{children}
    <Modal transparent animationType="fade" visible={Boolean(reminder && !live)}><View style={s.backdrop}><View style={s.card}><Ionicons name="time-outline" size={40} color="#70D9A8" /><Text style={s.eyebrow}>CALL REMINDER</Text><Text style={s.title}>Call with {reminder ? personFor(reminder).displayName : ''} in 10 minutes</Text><Text style={s.sub}>{when(reminder?.scheduledFor)} · Open OnlyMe and be ready.</Text><Button text="Got it" onPress={() => { if (reminder) dismissedRef.current.add(reminder.id); setReminder(null); }} /></View></View></Modal>
    <Modal transparent animationType="slide" visible={Boolean(pending && !live && !reminder)}><View style={s.backdrop}><View style={s.sheet}><Pressable style={s.close} onPress={() => setPending(null)}><Ionicons name="close" size={25} color="#8B96A5" /></Pressable><Avatar person={pending ? personFor(pending) : {}} /><Text style={s.title}>{choose ? 'Confirm the call' : pending?.scheduledFor ? 'Call confirmed ✦' : 'Call requested'}</Text><Text style={s.sub}>{pending?.topic ? `“${pending.topic}”` : 'A private one-on-one audio call.'}</Text><View style={s.detail}><Text style={s.strong}>{pending?.priceStars || 0} coins · {Math.round((pending?.durationLimitSeconds || 0) / 60)} min</Text><Text style={s.sub}>{pending?.scheduledFor ? when(pending.scheduledFor) : 'Choose a time within the next 24 hours.'}</Text></View>{choose ? <><Pressable style={s.date} onPress={() => setShowPicker(true)}><Ionicons name="calendar-outline" size={19} color="#9CCBFF" /><Text style={s.dateText}>{when(date.toISOString())}</Text></Pressable>{showPicker ? <DateTimePicker value={date} mode="datetime" minimumDate={new Date(Date.now() + 60000)} maximumDate={new Date(Date.now() + 86400000)} onChange={(_, value) => value && setDate(value)} /> : null}<Button text={busy ? 'Confirming…' : 'Confirm date & time'} disabled={busy} onPress={schedule} /></> : pending?.scheduledFor ? <Pressable style={s.secondary} disabled={busy || mine} onPress={reschedule}><Text style={s.secondaryText}>{mine ? 'Reschedule requested' : 'Request a new time'}</Text></Pressable> : <Text style={s.wait}>Waiting for the creator to choose a time.</Text>}<Text style={s.fine}>Coins stay held and are paid only after both sides connect. No answer within 48 hours is refunded.</Text></View></View></Modal>
    <Modal transparent animationType="fade" visible={Boolean(live)}><View style={s.call}><Avatar person={live?.person || {}} large /><Text style={s.callName}>{live?.person.displayName || 'Audio call'}</Text><Text style={s.callState}>{live?.state === 'ACTIVE' ? `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}` : live?.state === 'JOIN_READY' ? 'They answered — ready for you' : live?.state === 'WAITING_FOR_JOIN' ? 'Waiting for them to join…' : live?.state === 'REQUESTED' ? (live.direction === 'INCOMING' ? 'Incoming scheduled audio call' : 'Waiting for them to answer…') : live?.state?.toLowerCase()}</Text>{live?.topic ? <Text style={s.topic}>“{live.topic}”</Text> : null}<View style={s.actions}>{live?.state === 'REQUESTED' && live.direction === 'INCOMING' ? <Round icon="call" color="#42CA84" onPress={accept} /> : null}{live?.state === 'JOIN_READY' ? <Round icon="call" color="#42CA84" onPress={join} /> : null}{live?.state === 'ACTIVE' ? <Round icon={muted ? 'mic-off' : 'mic'} color="#293442" onPress={toggleMute} /> : null}<Round icon="call" rotate color="#E44D60" onPress={end} /></View><Text style={s.fine}>Audio only · Calls stay inside OnlyMe · Your number is never shared</Text></View></Modal>
  </>;
}
function Avatar({ person, large }: { person: Person; large?: boolean }) { const size = large ? 112 : 68; return person.avatarUrl ? <Image source={{ uri: resolveMediaUrl(person.avatarUrl) }} style={{ width: size, height: size, borderRadius: size / 2 }} /> : <View style={[s.avatar, { width: size, height: size, borderRadius: size / 2 }]}><Text style={s.avatarText}>{(person.displayName || 'C').slice(0, 1)}</Text></View>; }
function Button({ text, onPress, disabled }: { text: string; onPress: () => void; disabled?: boolean }) { return <Pressable disabled={disabled} onPress={onPress} style={[s.primary, disabled && { opacity: .6 }]}><Text style={s.primaryText}>{text}</Text></Pressable>; }
function Round({ icon, color, onPress, rotate }: { icon: any; color: string; onPress: () => void; rotate?: boolean }) { return <Pressable onPress={onPress} style={[s.round, { backgroundColor: color }]}><Ionicons name={icon} size={28} color="white" style={rotate ? { transform: [{ rotate: '135deg' }] } : undefined} /></Pressable>; }
const s = StyleSheet.create({ backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,.84)', justifyContent: 'center', padding: 22 }, card: { borderWidth: 1, borderColor: '#285E4D', backgroundColor: '#111923', borderRadius: 25, padding: 24, alignItems: 'center', gap: 11 }, sheet: { borderWidth: 1, borderColor: '#334255', backgroundColor: '#11151B', borderRadius: 28, padding: 28, alignItems: 'center', gap: 13 }, close: { position: 'absolute', right: 15, top: 15, zIndex: 2 }, eyebrow: { color: '#70D9A8', fontWeight: '900', fontSize: 11, letterSpacing: 2 }, title: { color: 'white', fontWeight: '900', fontSize: 23, textAlign: 'center' }, sub: { color: '#99A5B4', fontSize: 13, lineHeight: 19, textAlign: 'center' }, detail: { width: '100%', backgroundColor: '#181E26', borderRadius: 15, padding: 14, alignItems: 'center', gap: 4 }, strong: { color: 'white', fontWeight: '800', fontSize: 16 }, date: { width: '100%', minHeight: 51, borderWidth: 1, borderColor: '#425B75', borderRadius: 14, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, gap: 10 }, dateText: { color: 'white', fontWeight: '700' }, primary: { width: '100%', minHeight: 54, backgroundColor: '#91C7FF', borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginTop: 6 }, primaryText: { color: '#07101A', fontWeight: '900', fontSize: 16 }, secondary: { width: '100%', minHeight: 50, borderWidth: 1, borderColor: '#49627E', borderRadius: 15, alignItems: 'center', justifyContent: 'center' }, secondaryText: { color: '#BAD9FB', fontWeight: '800' }, wait: { color: '#9CCBFF', fontWeight: '800' }, fine: { color: '#687586', fontSize: 10, lineHeight: 15, textAlign: 'center' }, avatar: { backgroundColor: '#24364B', alignItems: 'center', justifyContent: 'center' }, avatarText: { color: '#9CCBFF', fontSize: 24, fontWeight: '900' }, call: { flex: 1, backgroundColor: '#080C11', alignItems: 'center', justifyContent: 'center', padding: 28, gap: 14 }, callName: { color: 'white', fontSize: 29, fontWeight: '900', marginTop: 12 }, callState: { color: '#9CCBFF', fontSize: 16, textAlign: 'center' }, topic: { color: '#A9B2BE', fontStyle: 'italic', textAlign: 'center' }, actions: { flexDirection: 'row', gap: 24, marginTop: 42, marginBottom: 30 }, round: { width: 66, height: 66, borderRadius: 33, alignItems: 'center', justifyContent: 'center' } });
