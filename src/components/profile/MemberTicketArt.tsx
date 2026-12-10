import type { Ref } from 'react';
import Svg, { Circle, Defs, LinearGradient, Mask, RadialGradient, Rect, Stop, Text as SvgText, TSpan, Line } from 'react-native-svg';
import type { MemberTicketData } from '../../utils/memberTicket';

export function MemberTicketArt({ ticket, width, height = width * 1.6, name, svgRef, id = 'ticket', x, y, rotation }: { ticket: MemberTicketData; width: number; height?: number; name?: string; svgRef?: Ref<Svg>; id?: string; x?: number; y?: number; rotation?: number }) {
  const footer = ticket.footer.length > 42 ? `${ticket.footer.slice(0, 39)}…` : ticket.footer;
  return <Svg ref={svgRef} width={width} height={height} viewBox="0 0 500 800" x={x} y={y} rotation={rotation} originX={width / 2} originY={height / 2}>
    <Defs>
      <LinearGradient id={`${id}-paper`} x1="0%" y1="0%" x2="100%" y2="100%"><Stop offset="0" stopColor="#303D52" /><Stop offset=".55" stopColor="#141D2A" /><Stop offset="1" stopColor="#101720" /></LinearGradient>
      <RadialGradient id={`${id}-glow`} cx="50%" cy="44%" rx="55%" ry="38%"><Stop offset="0" stopColor="#9CCBFF" stopOpacity=".22" /><Stop offset="1" stopColor="#9CCBFF" stopOpacity="0" /></RadialGradient>
      <LinearGradient id={`${id}-ink`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#FFF" /><Stop offset=".55" stopColor="#BFD9F2" /><Stop offset="1" stopColor="#7FA3C6" /></LinearGradient>
      <Mask id={`${id}-shape`}><Rect width={500} height={800} rx={48} fill="#FFF" /><Circle cx={0} cy={696} r={16} fill="#000" /><Circle cx={500} cy={696} r={16} fill="#000" /></Mask>
    </Defs>
    <Rect width={500} height={800} rx={48} fill={`url(#${id}-paper)`} mask={`url(#${id}-shape)`} />
    <Rect width={500} height={800} rx={48} fill={`url(#${id}-glow)`} mask={`url(#${id}-shape)`} />
    <Rect x={1} y={1} width={498} height={798} rx={47} fill="none" stroke="rgba(255,255,255,.18)" strokeWidth={1.5} mask={`url(#${id}-shape)`} />
    <SvgText x={40} y={76} fontSize={32} fontWeight="800" fill="#FFF" letterSpacing={-1}><TSpan fill="#9CCBFF">@</TSpan><TSpan>seen</TSpan></SvgText>
    <SvgText x={460} y={72} fontSize={ticket.city.length > 18 ? 12 : 16} fontWeight="700" textAnchor="end" letterSpacing={2} fill="rgba(255,255,255,.55)">{ticket.city.toUpperCase().slice(0, 36)}</SvgText>
    <SvgText x={40} y={328} fontSize={18} fontWeight="700" letterSpacing={2.5} fill="rgba(255,255,255,.5)">MEMBER</SvgText>
    <SvgText x={36} y={430} fontSize={ticket.label.length > 6 ? 86 : 98} fontWeight="800" letterSpacing={-3} fill={`url(#${id}-ink)`}>{ticket.label}</SvgText>
    {name ? <SvgText x={40} y={462} fontSize={24} fontWeight="700" fill="#FFF">{name.length > 30 ? name.slice(0, 29) + '...' : name}</SvgText> : null}
    {ticket.date ? <SvgText x={40} y={name ? 495 : 466} fontSize={19} fill="rgba(255,255,255,.55)">{ticket.date}</SvgText> : null}
    <Line x1={18} x2={482} y1={696} y2={696} stroke="rgba(255,255,255,.2)" strokeWidth={1} strokeDasharray="4 3" />
    <SvgText x={40} y={750} fontSize={footer.length > 32 ? 16 : 19} fill="rgba(255,255,255,.72)">{footer}</SvgText>
  </Svg>;
}
