import { useId } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';

// Same geometry, colours and ring layering as web MinimalWorldIcon.css.
// The wider SVG viewport keeps the tilted ring intact on native renderers.
export function MinimalWorldIcon({ size = 38 }: { size?: number }) {
  const gradient = `world-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const stroke = Math.max(100 / size, 4);
  return <View pointerEvents="none" accessible={false} style={{ width: size, height: size, flexShrink: 0 }}>
    <Svg width={size * 1.24} height={size} viewBox="-12 0 124 100" style={{ position: 'absolute', left: -size * .12 }}>
      <Defs><RadialGradient id={gradient} gradientUnits="userSpaceOnUse" cx={38.9} cy={35.2} r={71.8}>
        <Stop offset={0} stopColor="#D6EAFF" /><Stop offset={.55} stopColor="#6FA9E8" /><Stop offset={1} stopColor="#24406B" />
      </RadialGradient></Defs>
      <Circle cx={50} cy={50} r={37} fill={`url(#${gradient})`} />
      <Ellipse cx={50} cy={52.5} rx={58 - stroke / 2} ry={10.5 - stroke / 2} rotation={-14} origin="50, 52.5" fill="none" stroke="#9CCBFF" strokeOpacity={.72} strokeWidth={stroke} />
    </Svg>
  </View>;
}
