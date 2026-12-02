import { Text, View } from 'react-native';
import { StatusEye } from './StatusEye';
import { storyRecipientBadge } from '../utils/storyShare';
import type { User } from '../types';

export function ProfileStatusBadge({ person, size = 20 }: { person: User & { atSeenActive?: boolean; statusEmoji?: string }; size?: number }) {
  const badge = storyRecipientBadge(person, false);
  if (!badge) return null;
  return <View accessible accessibilityLabel={badge.label} pointerEvents="none" style={{ position: 'absolute', right: -3, bottom: -2, zIndex: 3, elevation: 3, width: size, height: size, borderRadius: size / 2, borderWidth: 1.5, borderColor: badge.kind === 'eye' ? '#6ECF97' : 'rgba(156,203,255,.4)', backgroundColor: '#0A0C0F', alignItems: 'center', justifyContent: 'center' }}>
    {badge.kind === 'eye' ? <StatusEye size={size * .64} color="#fff" /> : <Text allowFontScaling={false} style={{ fontSize: size * .58, lineHeight: size - 3, includeFontPadding: false, textAlign: 'center' }}>{badge.emoji}</Text>}
  </View>;
}
