import { StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { Feather } from '@expo/vector-icons';
import type { MemberTicketData } from '../../utils/memberTicket';
import { WEB_BASE_URL } from '../../services/api';

export function TicketChatCard({ ticket, title = `I’m ${ticket.label} on @seen`, previewText = `${ticket.footer.replace(/\.$/, '')} — join me`, width = 270 }: { ticket: MemberTicketData; title?: string; previewText?: string; width?: number }) {
  let domain = 'atseen.com'; try { domain = new URL(WEB_BASE_URL).host; } catch {}
  return <View style={[s.card, { width }]} accessibilityLabel="Ticket preview in a chat">
    <Svg width="100%" height={140} viewBox="0 0 300 160" preserveAspectRatio="xMidYMid slice">
      <Defs><LinearGradient id="ticket-chat-bg" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#10182B" /><Stop offset="1" stopColor="#080D16" /></LinearGradient><RadialGradient id="ticket-chat-paper" cx="50%" cy="20%" rx="90%" ry="90%"><Stop offset="0" stopColor="#506986" /><Stop offset="1" stopColor="#1B2433" /></RadialGradient><LinearGradient id="ticket-chat-ink" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#FFF" /><Stop offset="1" stopColor="#8CB1D1" /></LinearGradient></Defs>
      <Rect width={300} height={160} fill="url(#ticket-chat-bg)" /><Rect x={40} width={220} height={160} fill="url(#ticket-chat-paper)" stroke="rgba(255,255,255,.15)" />
      <SvgText x={58} y={53} fill="rgba(255,255,255,.5)" fontSize={10} fontWeight="700">MEMBER</SvgText><SvgText x={56} y={112} fill="url(#ticket-chat-ink)" fontSize={44} fontWeight="800" letterSpacing={-1}>{ticket.label}</SvgText>
      {ticket.date ? <SvgText x={58} y={143} fill="rgba(255,255,255,.6)" fontSize={10}>{ticket.date}</SvgText> : null}
    </Svg>
    <View style={s.copy}><Text style={s.title}>{title}</Text><Text style={s.detail}>{previewText}</Text><View style={s.domain}><Feather name="eye" size={11} color="rgba(255,255,255,.4)" /><Text style={s.domainText}>{domain}</Text></View></View>
  </View>;
}
const s = StyleSheet.create({ card: { maxWidth: '100%', borderRadius: 20, borderBottomRightRadius: 7, overflow: 'hidden', backgroundColor: '#1B2331' }, copy: { paddingVertical: 12, paddingHorizontal: 13 }, title: { color: '#FFF', fontSize: 13.5, fontWeight: '800', lineHeight: 19 }, detail: { color: 'rgba(255,255,255,.62)', fontSize: 11.5, lineHeight: 17, marginTop: 4 }, domain: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 8 }, domainText: { color: 'rgba(255,255,255,.4)', fontSize: 10 } });
