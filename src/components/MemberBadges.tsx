import { Text } from 'react-native';
import type { User } from '../types';

export function MemberBadges({ user, creatorId }: { user?: User | null; creatorId?: string }) {
  const context = creatorId || user?.memberBadgeContextCreatorId;
  const badges = context ? (user?.memberBadges || []).filter(badge => String(badge.creatorId) === String(context)) : [];
  if (!badges.length) return null;
  return <Text accessibilityLabel={badges.map(badge => badge.label).join(', ')} style={{ color: '#BFE3FF', fontSize: 10, fontWeight: '700', lineHeight: 18, borderWidth: 1, borderColor: '#405366', borderRadius: 10, backgroundColor: '#17212A', paddingHorizontal: 5 }}> {badges.map(badge => `⌁ ${badge.label}`).join('  ')}</Text>;
}
