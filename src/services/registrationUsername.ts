import { usernameSuggestions, usernameValidationError } from '../utils/username';

export type UsernameResult = {
  username: string;
  status: 'idle' | 'checking' | 'available' | 'error';
  message: string;
  suggestions: string[];
  suggestionsBusy: boolean;
};
type Check = (username: string) => Promise<{ username: string; available: boolean }>;
export const initialUsernameResult = (username = ''): UsernameResult => ({ username, status: 'idle', message: '', suggestions: [], suggestionsBusy: false });

// The caller owns the 400 ms debounce and cancels this run when the name changes.
// Guard every publication, including suggestions, against stale server replies.
export async function checkRegistrationUsername(username: string, firstName: string, lastName: string, check: Check, current: () => boolean, publish: (result: UsernameResult) => void) {
  const emit = (result: Partial<UsernameResult>) => { if (current()) publish({ ...initialUsernameResult(username), ...result }); };
  const invalid = usernameValidationError(username);
  if (!username || invalid) { emit({ status: username ? 'error' : 'idle', message: username ? invalid : '' }); return; }
  emit({ status: 'checking' });
  try {
    const result = await check(username);
    if (!current()) return;
    if (result.available && result.username === username) { emit({ status: 'available', message: `✓ atseen.com/${username}` }); return; }
    emit({ status: 'error', message: 'This username is taken', suggestionsBusy: true });
    const candidates = usernameSuggestions(firstName, lastName).filter(candidate => candidate !== username);
    const results = await Promise.all(candidates.map(async candidate => {
      if (!current()) return null;
      try { const response = await check(candidate); return response.available && response.username === candidate ? candidate : null; }
      catch { return null; }
    }));
    emit({ status: 'error', message: 'This username is taken', suggestions: results.filter((item): item is string => Boolean(item)).slice(0, 5) });
  } catch (error) {
    const status = (error as { status?: number }).status;
    const temporary = !status || status === 429 || status >= 500;
    emit({ status: 'error', message: temporary ? 'Username check is temporarily unavailable. Please wait a moment and try again.' : error instanceof Error ? error.message : 'Could not check this username' });
  }
}
