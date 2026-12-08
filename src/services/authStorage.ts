import * as SecureStore from 'expo-secure-store';
import type { Session } from '../types';

const KEY = 'onlyme_mobile_session';
const LAST_USER_KEY = 'onlyme_mobile_last_user';
export type LastUser = Pick<Session['user'], 'name' | 'username' | 'email' | 'avatar'>;
export const authStorage = {
  async read(): Promise<Session | null> { const value = await SecureStore.getItemAsync(KEY); if (!value) return null; try { const session = JSON.parse(value) as Session; if (!session?.accessToken || !session?.refreshToken || !session?.user) { await SecureStore.deleteItemAsync(KEY); return null; } return session; } catch { await SecureStore.deleteItemAsync(KEY); return null; } },
  async write(session: Session) {
    await SecureStore.setItemAsync(KEY, JSON.stringify(session));
    const { name, username, email, avatar } = session.user;
    await SecureStore.setItemAsync(LAST_USER_KEY, JSON.stringify({ name, username, email, avatar })).catch(() => undefined);
  },
  async readLastUser(): Promise<LastUser | null> {
    try {
      const value = JSON.parse(await SecureStore.getItemAsync(LAST_USER_KEY) || 'null');
      return value && typeof value === 'object' && [value.username, value.email].some(item => typeof item === 'string' && item) ? value : null;
    } catch { return null; }
  },
  forgetLastUser: () => SecureStore.deleteItemAsync(LAST_USER_KEY),
  clear: () => SecureStore.deleteItemAsync(KEY),
};
