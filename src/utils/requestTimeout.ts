export class RequestTimeoutError extends Error {
  code = 'REQUEST_TIMEOUT';
  constructor() {
    super('The server took too long to respond. Check your connection and try again.');
    this.name = 'RequestTimeoutError';
  }
}

// Race as well as abort: some native networking implementations do not settle
// promptly when aborted. Always release listeners and timers after completion.
export async function withRequestTimeout<T>(operation: (signal: AbortSignal) => Promise<T>, timeoutMs = 20000, signal?: AbortSignal | null): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let cancel: (() => void) | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => { reject(new RequestTimeoutError()); controller.abort(); }, timeoutMs);
    cancel = () => { reject(signal?.reason || new Error('Request cancelled.')); controller.abort(); };
    if (signal?.aborted) cancel();
    else signal?.addEventListener('abort', cancel, { once: true });
  });
  try { return await Promise.race([deadline, signal?.aborted ? deadline : operation(controller.signal)]); }
  finally { clearTimeout(timer); if (cancel) signal?.removeEventListener('abort', cancel); }
}
