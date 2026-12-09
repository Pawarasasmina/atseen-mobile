import { Alert } from 'react-native';
import { api } from './api';
import { authStorage } from './authStorage';
import type { Session } from '../types';

export async function offerSavedLogin(session: Session): Promise<void> {
  if (session.user.role === 'admin' || session.user.twoFactorEnabled) return;
  const save = await new Promise<boolean>(resolve => Alert.alert('Save your login?', 'Next time, tap Continue as you to sign in on this device without entering your password. Only save on a device you trust.', [{ text: 'Not now', style: 'cancel', onPress: () => resolve(false) }, { text: 'Save login', onPress: () => resolve(true) }], { cancelable: false }));
  if (!save) return;
  try {
    const result = await api.saveDeviceLogin(session.accessToken);
    const previous = await authStorage.readSavedLogin();
    try { await authStorage.saveLogin(result.token, session.user); }
    catch (error) { await api.forgetDeviceLogin(result.token).catch(() => undefined); throw error; }
    if (previous) await api.forgetDeviceLogin(previous.token).catch(() => undefined);
  } catch { Alert.alert('Login could not be saved', 'You are signed in. Use your password next time.'); }
}
