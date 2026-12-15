import { useEffect, useRef, useState } from 'react';
import { Feather } from '@expo/vector-icons';
import { AppState, Pressable, Text, TextInput, View } from 'react-native';
import { api } from '../../services/api';
import { useSettingsResource } from './useSettingsResource';
import { SettingsButton as Button, SettingsFeedback as Feedback } from './SettingsPrimitives';
import { BusinessFlowScreen, f, human, failureText } from './BusinessFlowPrimitives';
const categories = ['Bug', 'Coins not received', 'Payout question', 'Hacked account', 'Data request', 'Safety', 'Idea'];
export function ReportProblemScreen({ onClose, onSent, initialTicketId = '' }: { onClose: () => void; onSent?: () => void; initialTicketId?: string }) {
  const tickets = useSettingsResource(api.getSupportTickets);
  const [selected, setSelected] = useState(initialTicketId), [category, setCategory] = useState('Bug'), [text, setText] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const locked = useRef(false);
  const ticket = tickets.data?.tickets.find(row => row.id === selected);
  useEffect(() => { const sub = AppState.addEventListener('change', state => { if (state === 'active' && !locked.current) void tickets.reload(); }); const timer = setInterval(() => { if (!locked.current) void tickets.reload(); }, 30000); return () => { sub.remove(); clearInterval(timer); }; }, [tickets.reload]);
  const open = (id: string) => { setSelected(id); setText(''); setError(''); setNotice(''); };
  const send = async () => {
    if (locked.current || text.trim().length < (selected ? 1 : 3)) return;
    locked.current = true; setBusy(true); setError(''); setNotice('');
    try {
      const result = selected ? await api.replySupportTicket(selected, text.trim()) : await api.createSupportTicket(category, text.trim());
      // Apply the server response immediately, even if the following refresh fails.
      tickets.setData({ tickets: [result.ticket, ...(tickets.data?.tickets || []).filter(row => row.id !== result.ticket.id)] });
      setSelected(result.ticket.id); setText(''); setNotice('Sent. Our team will reply here and in your notifications.'); onSent?.();
    } catch (failure) { setError(failureText(failure)); }
    finally { locked.current = false; setBusy(false); }
  };
  return <BusinessFlowScreen title={selected ? 'Your request' : 'Report a problem'} busy={busy} onClose={() => selected ? open('') : onClose()} onRefresh={tickets.reload} refreshing={tickets.loading && Boolean(tickets.data)}>
    <Feedback loading={tickets.loading && !tickets.data} error={tickets.error} retry={tickets.reload} />
    {selected ? ticket ? <><View style={f.card}><Text style={f.badge}>{human(ticket.status)}</Text><Text style={f.heading}>{human(ticket.category)}</Text><Text style={f.muted}>Request #{ticket.id.slice(-6)} · {new Date(ticket.createdAt).toLocaleDateString()}</Text></View>{ticket.messages.map(item => <View key={item.id} style={[f.message, item.from === 'USER' && f.mine]}><Text style={f.blue}>{item.from === 'ADMIN' ? '@seen support' : 'You'}</Text><Text selectable style={f.text}>{item.text}</Text><Text style={f.muted}>{new Date(item.createdAt).toLocaleString()}</Text></View>)}<Text style={f.label}>{ticket.status === 'SOLVED' ? 'Still need help? Reply to reopen this request.' : 'Reply to support'}</Text><TextInput accessibilityLabel="Reply to support" editable={!busy} multiline maxLength={4000} value={text} onChangeText={setText} placeholder="Write your reply" placeholderTextColor="#7C8A9E" style={[f.input,{minHeight:110,textAlignVertical:'top'}]} /><Button title={busy ? 'Sending…' : ticket.status === 'SOLVED' ? 'Reopen and send' : 'Send reply'} primary disabled={busy || !text.trim()} onPress={() => void send()} /></> : !tickets.loading && !tickets.error ? <View style={f.card}><Text style={f.heading}>Request unavailable</Text><Text style={f.muted}>This request may no longer be in your recent requests.</Text><Button title="Back to your requests" onPress={() => open('')} /></View> : null : <>
      <Text style={f.muted}>Tell us what broke or what feels wrong. Our team usually replies within 24 hours.</Text><View style={f.row}>{categories.map(item => <Pressable key={item} accessibilityRole="radio" accessibilityState={{checked:category === item,disabled:busy}} disabled={busy} onPress={() => setCategory(item)} style={[f.chip,category === item && f.selected]}><Text style={f.text}>{item}</Text></Pressable>)}</View>
      <Text style={f.label}>What happened?</Text><TextInput accessibilityLabel="What happened?" editable={!busy} multiline maxLength={2000} value={text} onChangeText={setText} placeholder="Describe the problem" placeholderTextColor="#7C8A9E" style={[f.input,{minHeight:140,textAlignVertical:'top'}]} /><Button title={busy ? 'Sending…' : 'Send request'} primary disabled={busy || text.trim().length < 3} onPress={() => void send()} /><Text style={f.muted}>Bad content? Report it from the menu on the post.</Text><Text accessibilityRole="header" style={f.heading}>Your requests</Text>
      {!tickets.loading && !tickets.error && !tickets.data?.tickets.length ? <View style={f.card}><Text style={f.muted}>No requests yet. Your conversations with support will appear here.</Text></View> : null}
      {tickets.data?.tickets.map(item => <Pressable key={item.id} accessibilityRole="button" onPress={() => open(item.id)} style={f.card}><Text style={f.badge}>{human(item.status)}</Text><Text style={f.heading}>{human(item.category)}</Text><Text numberOfLines={2} style={f.muted}>{item.messages.at(-1)?.text || item.subject}</Text><View style={[f.row, { alignItems: 'center', gap: 6 }]}><Text style={f.blue}>Open conversation</Text><Feather name="chevron-right" size={16} color="#9CCBFF" /></View></Pressable>)}
    </>}
    {notice ? <Text accessibilityLiveRegion="polite" style={f.notice}>{notice}</Text> : null}{error ? <Text accessibilityRole="alert" style={f.error}>{error}</Text> : null}
  </BusinessFlowScreen>;
}
