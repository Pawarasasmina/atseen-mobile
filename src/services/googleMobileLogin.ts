import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { api, API_BASE_URL } from './api';

export async function googleMobileLogin() {
  const verifier = Array.from(await Crypto.getRandomBytesAsync(32), value => value.toString(16).padStart(2, '0')).join('');
  const challenge = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier);
  const result = await WebBrowser.openAuthSessionAsync(`${API_BASE_URL}/auth/google?mobile=1&challenge=${challenge}`, 'onlyme://auth/google');
  if (result.type !== 'success') return null;
  const callback = new URL(result.url);
  if (callback.protocol !== 'onlyme:' || callback.hostname !== 'auth' || callback.pathname !== '/google') throw new Error('Google sign-in could not be verified.');
  if (callback.searchParams.get('error')) throw new Error(callback.searchParams.get('error')!);
  const code = callback.searchParams.get('code');
  if (!code) throw new Error('Google sign-in could not be verified.');
  return api.exchangeMobileGoogle(code, verifier);
}
