type TicketSource = { memberNumber?: number; showMemberNumber?: boolean; city?: string; joinedAt?: string; createdAt?: string };
export type MemberTicketData = { number: number; label: string; city: string; joinedAt: string; date: string; footer: string };
export function memberTicketData(profile: TicketSource, user: TicketSource = {}, maximum = 10000): MemberTicketData | null {
  const number = profile.memberNumber ?? user.memberNumber;
  if (typeof number !== 'number' || !Number.isSafeInteger(number) || number < 1 || number > maximum || (profile.showMemberNumber ?? user.showMemberNumber) === false) return null;
  const city = (profile.city || user.city || '').trim();
  const joinedAt = profile.joinedAt || profile.createdAt || user.createdAt || '';
  const date = joinedAt ? new Date(joinedAt) : null;
  return { number, label: `№${number.toLocaleString('en-US')}`, city, joinedAt,
    date: date && Number.isFinite(date.getTime()) ? date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : '',
    footer: city ? `One of the first in ${city}.` : 'One of the first on @seen.',
  };
}
export function ticketShareData(ticket: MemberTicketData, username: string, webBaseUrl: string) {
  const route = `/profile/${encodeURIComponent(username)}`;
  return { route, url: `${webBaseUrl.replace(/\/$/, '')}${route}`, title: `I’m ${ticket.label} on @seen`, previewText: `${ticket.footer.replace(/[.。]$/, '')} — join me` };
}
export function ticketStoryMetadata(ticket: MemberTicketData, route: string) {
  return { flattened: true, sharedCard: { kind: 'ticket', title: ticket.label, subtitle: ticket.footer, destinationRoute: route, x: 50, y: 46, scale: 1, rotation: -4 } };
}
export function ticketStoryRoute(card?: { kind?: string; destinationRoute?: string } | null) {
  return card?.kind === 'ticket' && /^\/profile\/[a-zA-Z0-9_.%~-]+$/.test(card.destinationRoute || '') ? card.destinationRoute! : null;
}
export function ticketStoryFrame(width: number, height: number, imageRatio = 9 / 16, card?: { x?: number; y?: number; scale?: number; frameWidth?: number; frameHeight?: number }) {
  const w = Math.min(width, height * imageRatio), h = w / imageRatio;
  if (card?.frameWidth && card?.frameHeight) {
    const cardWidth = w * card.frameWidth * (card.scale ?? 1), cardHeight = h * card.frameHeight * (card.scale ?? 1);
    return { left: (width - w) / 2 + w * (card.x ?? 50) / 100 - cardWidth / 2, top: (height - h) / 2 + h * (card.y ?? 46) / 100 - cardHeight / 2, width: cardWidth, height: cardHeight };
  }
  return { left: (width - w) / 2 + w * 71 / 360, top: (height - h) / 2 + h * 110 / 640, width: w * 218 / 360, height: h * 349 / 640 };
}
