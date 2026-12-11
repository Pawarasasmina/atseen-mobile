import Svg, { Circle, Path } from 'react-native-svg';
import { colors } from '../theme';

/** Filled brand mark from assets/seen-eye.svg; outline from the prototype navigation. */
export function SeenEye({ size = 24, color = colors.blue, variant = 'filled' }: {
  size?: number;
  color?: string;
  variant?: 'filled' | 'outline';
}) {
  if (variant === 'outline') return <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}>
    <Path d="M2 12C5.3 7.8 18.7 7.8 22 12 18.7 16.2 5.3 16.2 2 12z" fill="none" stroke={color} strokeWidth={1.8} strokeLinejoin="round" />
    <Circle cx={12} cy={12} r={2.6} fill={color} />
  </Svg>;
  // Trim the source's outer padding so size describes the visible eye width.
  return <Svg width={size} height={size} viewBox="54 54 404 404" accessible={false}>
    <Path d="M54 256c82-116 322-116 404 0-82 116-322 116-404 0Z" fill={color} />
    <Circle cx={256} cy={256} r={58} fill="#0A0C0F" />
  </Svg>;
}
