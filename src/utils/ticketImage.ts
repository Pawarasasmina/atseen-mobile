import type Svg from 'react-native-svg';
import { File, Paths } from 'expo-file-system';

export async function withTicketImage<T>(svg: Svg | null, action: (uri: string) => Promise<T>, story = false): Promise<T> {
  if (!svg) throw new Error('Your ticket is still loading. Please try again.');
  const base64 = await new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Could not prepare your ticket image. Please retry.')), 10000);
    svg.toDataURL(value => { clearTimeout(timer); value ? resolve(value) : reject(new Error('Could not prepare your ticket image.')); }, { width: 1080, height: story ? 1920 : 1728 });
  });
  const file = new File(Paths.cache, `member-ticket-${Date.now()}.png`);
  try {
    await file.write(base64.replace(/^data:image\/png;base64,/, '').replace(/\s/g, ''), { encoding: 'base64' });
    if (!file.exists || !file.size) throw new Error('Your ticket image could not be saved. Please retry.');
    return await action(file.uri);
  } finally { try { if (file.exists) file.delete(); } catch {} }
}
