import { Image } from 'react-native';

// Same gold coin artwork as the web app's /brand/goldcoin.png.
export const COIN_IMAGE = require('../../assets/profile-coin.png');

export function CoinIcon({ size = 13 }: { size?: number }) {
  return <Image accessible={false} resizeMode="contain" source={COIN_IMAGE} style={{ width: size, height: size }} />;
}
