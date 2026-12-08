export function growShareMessage(message: string, url: string) {
  return `${message.trim().slice(0, Math.max(0, 2000 - url.length - 2))}${message.trim() ? '\n\n' : ''}${url}`;
}
export function growSharePreview(name: string, gift: boolean) {
  const first = name.trim().split(/\s+/)[0] || '@seen';
  return gift ? { title: `Send ${first} a gift`, description: 'Support my work with a gift on @seen.' } : { title: `${first} is on @seen`, description: 'Step into my world — the first chapter of everything is free.' };
}
export function growStoryRoute(card?: { kind?: string; destinationRoute?: string } | null) {
  if (card?.kind !== 'profile') return '';
  const route = card.destinationRoute || '';
  return /^\/invite\/[a-z0-9_.%-]+$/i.test(route) || /^\/profile\/[a-z0-9_.%-]+\?sendGift=1$/i.test(route) ? route : '';
}
