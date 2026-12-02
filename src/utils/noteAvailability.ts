export function noteAvailability(error: unknown) {
  const failure = error as { code?: string; status?: number; message?: string } | null;
  if (failure?.code === 'BUSINESS_VERIFICATION_REQUIRED' || /verify your business with a current trade licen[cs]e/i.test(failure?.message || '')) {
    return { retryable: false, message: 'This note is currently unavailable because the author’s business verification is pending. You do not need to verify your account to read notes.' };
  }
  if (failure?.status === 403 || failure?.status === 404) return { retryable: false, message: 'This note is no longer available to view.' };
  return { retryable: true, message: failure?.message || 'Could not load note.' };
}
