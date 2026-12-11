import type { DirectAccessWindow } from '../types';

export function countWaitingDirectAccess(windows: DirectAccessWindow[], ownerId: string, now = Date.now()) {
  return windows.filter(window => ownerId && window.creatorId === ownerId
    && window.status === 'OPEN' && ['HELD', 'INCLUDED'].includes(window.settlementStatus || '')
    && !window.firstCreatorReplyAt && !window.answeredAt && !window.refundedAt
    && Number.isFinite(Date.parse(window.expiresAt || '')) && Date.parse(window.expiresAt || '') > now).length;
}
