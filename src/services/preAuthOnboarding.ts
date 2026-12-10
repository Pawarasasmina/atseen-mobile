import * as SecureStore from 'expo-secure-store';

// Pre-login choices belong only to the current onboarding attempt.
let interests: string[] = [];
const legacyCleanup = SecureStore.deleteItemAsync('onlyme_mobile_interest_draft').catch(() => undefined);
export const preAuthOnboarding = {
  async read(): Promise<string[]> { return [...interests]; },
  async write(next: string[]) { interests = [...next]; },
  async clear() { interests = []; await legacyCleanup; },
};
