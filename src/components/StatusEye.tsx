import { SeenEye } from './SeenEye';
export function StatusEye({ color = '#A7ADB7', size = 12 }: { color?: string; size?: number }) {
  return <SeenEye size={size} color={color} variant="outline" />;
}
