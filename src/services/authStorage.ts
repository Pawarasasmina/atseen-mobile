import * as SecureStore from 'expo-secure-store';
import type { Session } from '../types';

const KEY = 'onlyme_mobile_session';
const SAVED_LOGIN_KEY = 'onlyme_mobile_saved_login';
const LAST_USER_KEY = 'onlyme_mobile_last_user';
export type LastUser = Pick<Session['user'], 'name' | 'username' | 'email' | 'avatar'>;
export const authStorage = {
  async saveLogin(token: string, user: Session['user']) { const { name, username, email, avatar } = user; await SecureStore.setItemAsync(SAVED_LOGIN_KEY, JSON.stringify({ token, user: { name, username, email, avatar } })); },
  async readSavedLogin(): Promise<{ token: string; user: LastUser } | null> { try { const value = JSON.parse(await SecureStore.getItemAsync(SAVED_LOGIN_KEY) || 'null'); return value?.token && value?.user?.username ? value : null; } catch { return null; } },
  forgetSavedLogin: () => SecureStore.deleteItemAsync(SAVED_LOGIN_KEY),
  async read(): Promise<Session | null> { const value = await SecureStore.getItemAsync(KEY); if (!value) return null; try { const session = JSON.parse(value) as Session; if (!session?.accessToken || !session?.refreshToken || !session?.user) { await SecureStore.deleteItemAsync(KEY); return null; } return session; } catch { await SecureStore.deleteItemAsync(KEY); return null; } },
  async write(session: Session) {
    await SecureStore.setItemAsync(KEY, JSON.stringify(session));
    const { name, username, email, avatar } = session.user;
    await SecureStore.setItemAsync(LAST_USER_KEY, JSON.stringify({ name, username, email, avatar })).catch(() => undefined);
  },
  async readLastUser(): Promise<LastUser | null> {
    try {
      const saved = await authStorage.readSavedLogin(); if (saved) return saved.user;
      const value = JSON.parse(await SecureStore.getItemAsync(LAST_USER_KEY) || 'null');
      return value && typeof value === 'object' && [value.username, value.email].some(item => typeof item === 'string' && item) ? value : null;
    } catch { return null; }
  },
  async forgetLastUser() { await SecureStore.deleteItemAsync(SAVED_LOGIN_KEY); await SecureStore.deleteItemAsync(LAST_USER_KEY); },
  clear: () => SecureStore.deleteItemAsync(KEY),
};
