import { File } from 'expo-file-system';
import { fetch as expoFetch } from 'expo/fetch';

type Part = { fieldName: string; string?: string; uri?: string; name?: string; type?: string };
const fileError = (message: string) => Object.assign(new Error(message), { code: 'WORLD_COVER_UPLOAD_FILE' });

export async function uploadWorldCoverFile(url: string, options: RequestInit, token: string): Promise<Response> {
  const parts = (options.body as FormData & { getParts?: () => Part[] }).getParts?.();
  if (!parts?.some(part => part.uri)) throw fileError('Could not prepare this World cover. Please select the image or video again.');
  const boundary = 'OnlyMeWorldCover' + Date.now() + Math.random().toString(36).slice(2);
  const encode = (value: string) => new TextEncoder().encode(value);
  const chunks: Uint8Array[] = [];
  for (const part of parts) {
    const name = part.fieldName.replace(/[\r\n"]/g, '');
    if (part.uri) {
      let bytes: Uint8Array;
      try { const file = new File(part.uri); if (!file.exists || !file.size) throw new Error('Missing cover'); bytes = await file.bytes(); if (!bytes.length) throw new Error('Empty cover'); }
      catch { throw fileError('The selected World cover is no longer available on this device. Select it again; your World draft is saved.'); }
      const filename = (part.name || 'world-cover').replace(/[\r\n"]/g, '');
      chunks.push(encode('--' + boundary + '\r\nContent-Disposition: form-data; name="' + name + '"; filename="' + filename + '"\r\nContent-Type: ' + (part.type || 'application/octet-stream') + '\r\n\r\n'), bytes, encode('\r\n'));
    } else chunks.push(encode('--' + boundary + '\r\nContent-Disposition: form-data; name="' + name + '"\r\n\r\n' + (part.string ?? '') + '\r\n'));
  }
  chunks.push(encode('--' + boundary + '--\r\n'));
  const body = new Uint8Array(chunks.reduce((size, chunk) => size + chunk.length, 0));
  let offset = 0;
  for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.length; }
  if (options.signal?.aborted) throw options.signal.reason || new Error('World cover upload cancelled');
  try {
    return await expoFetch(url, {
      method: 'POST', credentials: 'include', signal: options.signal, body,
      headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-OnlyMe-Client': 'mobile', ...(token ? { Authorization: 'Bearer ' + token } : {}), 'Content-Type': 'multipart/form-data; boundary=' + boundary },
    }) as unknown as Response;
  } catch {
    throw Object.assign(new Error('The World cover could not upload. Retry to continue with your saved draft, or select the cover again.'), { code: 'WORLD_COVER_UPLOAD_NETWORK' });
  }
}
