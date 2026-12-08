import * as SecureStore from 'expo-secure-store';
const KEY = 'onlyme_mobile_interest_draft';
let pending = Promise.resolve();
export const preAuthOnboarding = {
  async read(): Promise<string[]> {
    await pending;
    try { const value: unknown = JSON.parse(await SecureStore.getItemAsync(KEY) || '[]'); return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string').slice(0, 8) : []; }
    catch { return []; }
  },
  write(interests: string[]) {
    const next = pending.then(() => SecureStore.setItemAsync(KEY, JSON.stringify(interests)));
    pending = next.catch(() => undefined);
    return next;
  },
  clear() {
    const next = pending.then(() => SecureStore.deleteItemAsync(KEY));
    pending = next.catch(() => undefined);
    return next;
  },
};
