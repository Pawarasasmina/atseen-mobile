import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Pressable, Text, TextInput, View } from 'react-native';
import { api } from '../../services/api';
import type { Booking } from '../../services/businessSupportTypes';
import type { UnifiedProfile, WallPost } from '../../types';
import { useSettingsResource } from './useSettingsResource';
import { BusinessFlowScreen, f, human, failureText } from './BusinessFlowPrimitives';
import { BusinessDateField } from './BusinessDateField';
import { BusinessLicencePanel } from './BusinessLicencePanel';
import { SettingsButton as Button, SettingsFeedback as Feedback } from './SettingsPrimitives';
function BookingCard({ item, userId, busy, run }: { item: Booking; userId: string; busy: boolean; run: (action: () => Promise<unknown>) => Promise<void> }) {
  const [open, setOpen] = useState(false), [reason, setReason] = useState('');
  const owner = String(item.business?._id || item.business) === userId;
  const update = (status: 'CONFIRMED' | 'COMPLETED' | 'CANCELLED') => {
    const action = () => void run(() => api.updateBusinessBooking(item._id, status));
    if (status === 'CANCELLED') Alert.alert('Cancel booking?', 'The booking will be cancelled for you and the other participant.', [{text:'Keep booking',style:'cancel'},{text:'Cancel booking',style:'destructive',onPress:action}]); else action();
  };
  return <View style={f.card}><Text style={f.badge}>{item.dispute?.resolvedAt ? 'Dispute resolved' : human(item.status)}</Text><Text style={f.heading}>{item.service}</Text><Text style={f.text}>{new Date(item.scheduledAt).toLocaleString()}</Text><Text style={f.blue}>{item.currency} {Number(item.price).toLocaleString()}</Text><View style={f.divider} /><Text style={f.muted}>Business @{item.business?.username || 'Unavailable'}</Text><Text style={f.muted}>Customer @{item.customer?.username || 'Unavailable'}</Text>
    {owner && item.status === 'REQUESTED' ? <Button title="Confirm booking" primary disabled={busy} onPress={() => update('CONFIRMED')} /> : null}
    {owner && item.status === 'CONFIRMED' ? <><Button title="Mark completed" primary disabled={busy || new Date(item.scheduledAt) > new Date()} onPress={() => update('COMPLETED')} />{new Date(item.scheduledAt) > new Date() ? <Text style={f.muted}>You can mark this completed after the scheduled time.</Text> : null}</> : null}
    {['REQUESTED','CONFIRMED'].includes(item.status) ? <Button title="Cancel booking" disabled={busy} onPress={() => update('CANCELLED')} /> : null}
    {!item.dispute?.openedAt && ['REQUESTED','CONFIRMED','COMPLETED','CANCELLED'].includes(item.status) ? <><Pressable accessibilityRole="button" accessibilityState={{expanded:open,disabled:busy}} disabled={busy} onPress={() => setOpen(!open)} style={{paddingVertical:12}}><Text style={f.blue}>{open ? 'Close dispute form' : 'Report booking dispute'}</Text></Pressable>{open ? <><Text style={f.label}>What happened?</Text><TextInput accessibilityLabel="Booking dispute reason" editable={!busy} multiline maxLength={2000} value={reason} onChangeText={setReason} style={[f.input,{minHeight:100,textAlignVertical:'top'}]} /><Button title="Send to support" primary disabled={busy || reason.trim().length < 3} onPress={() => void run(() => api.disputeBusinessBooking(item._id, reason.trim()))} /></> : null}</> : null}
    {item.dispute?.openedAt ? <View style={f.message}><Text style={f.blue}>{item.dispute.resolvedAt ? 'Support resolution' : 'Dispute under review'}</Text><Text style={f.text}>{item.dispute.resolvedAt ? item.dispute.resolution : 'Our support team is reviewing your booking dispute.'}</Text></View> : null}
  </View>;
}
export function BusinessBookingsScreen({ profile, onClose, offerId = '' }: { profile: UnifiedProfile['profile']; onClose: () => void; offerId?: string }) {
  const business = String(profile.profileAccountType || profile.profileType || '').toLowerCase() === 'business';
  const userId = String(profile.ownerUserId || profile.id || profile._id || '');
  const bookings = useSettingsResource(api.getBusinessBookings);
  const loadVerification = useCallback(() => business ? api.getBusinessVerification() : Promise.resolve({verification:null}), [business]);
  const verification = useSettingsResource(loadVerification);
  const [activeOffer, setActiveOffer] = useState(offerId);
  const loadOffer = useCallback(() => activeOffer ? api.getFeedPost(activeOffer) : Promise.resolve({post:null}), [activeOffer]);
  const offer = useSettingsResource<{post: WallPost | null}>(loadOffer);
  const [date, setDate] = useState<Date | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const locked = useRef(false), licenceBusy = useRef(false);
  const setLicenceBusy = useCallback((value: boolean) => { licenceBusy.current = value; setBusy(value); }, []);
  const refresh = useCallback(() => { if (!locked.current && !licenceBusy.current) { void bookings.reload(); if (business) void verification.reload(); if (activeOffer) void offer.reload(); } }, [bookings.reload,verification.reload,offer.reload,business,activeOffer]);
  useEffect(() => { const sub = AppState.addEventListener('change', state => { if (state === 'active') refresh(); }); const timer = setInterval(refresh,30000); return () => { sub.remove(); clearInterval(timer); }; }, [refresh]);
  const run = async (action: () => Promise<unknown>) => { if (locked.current || licenceBusy.current) return; locked.current = true; setBusy(true); setError(''); setNotice(''); try { await action(); setNotice('Booking updated.'); await bookings.reload(); } catch (failure) { setError(failureText(failure)); } finally { locked.current = false; setBusy(false); } };
  const request = () => run(async () => { if (!date || date <= new Date()) throw new Error('Choose a future booking date and time.'); await api.requestBusinessBooking(activeOffer,date.toISOString()); setActiveOffer(''); setDate(null); });
  return <BusinessFlowScreen title="Business & bookings" onClose={onClose} busy={busy} refreshing={bookings.loading && Boolean(bookings.data)} onRefresh={refresh}>
    <Text style={f.muted}>{business ? 'Manage your business verification and customer bookings.' : 'Track your bookings and get help when you need it.'}</Text>
    {business ? <><Feedback loading={verification.loading && !verification.data} error={verification.error} retry={verification.reload} />{verification.data ? <BusinessLicencePanel verification={verification.data.verification} onSaved={value => { verification.setData({verification:value}); setNotice('Licence submitted for review.'); }} onBusyChange={setLicenceBusy} /> : null}</> : null}
    {activeOffer ? <View style={f.card}><Text style={f.heading}>Request a booking</Text><Feedback loading={offer.loading} error={offer.error} retry={offer.reload} />{offer.data?.post ? <><Text style={f.text}>{offer.data.post.text}</Text><Text style={f.blue}>{offer.data.post.currency} {offer.data.post.price}</Text>{offer.data.post.businessOffer && !offer.data.post.isClosed && !offer.data.post.resolvedAt ? <><BusinessDateField label="Requested date and time" time value={date} onChange={setDate} disabled={busy} /><Text style={f.muted}>The business must confirm availability. This request does not take a payment.</Text><Button title={busy ? 'Requesting�' : 'Request booking'} primary disabled={busy || !date} onPress={() => void request()} /></> : <Text style={f.error}>This offer is unavailable for booking.</Text>}</> : null}<Button title="Cancel request" disabled={busy} onPress={() => setActiveOffer('')} /></View> : null}
    {notice ? <Text accessibilityLiveRegion="polite" style={f.notice}>{notice}</Text> : null}{error ? <Text accessibilityRole="alert" style={f.error}>{error}</Text> : null}
    <Text accessibilityRole="header" style={f.heading}>Your bookings</Text><Feedback loading={bookings.loading && !bookings.data} error={bookings.error} retry={bookings.reload} />
    {!bookings.loading && !bookings.error && !bookings.data?.items.length ? <View style={f.card}><Text style={f.heading}>No bookings yet</Text><Text style={f.muted}>{business ? 'Customer requests will appear here.' : 'Request a service from a business offer on the Wall. Your booking progress will appear here.'}</Text></View> : null}
    {bookings.data?.items.map(item => <BookingCard key={item._id} item={item} userId={userId} busy={busy} run={run} />)}
  </BusinessFlowScreen>;
}
