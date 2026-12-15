import { File } from 'expo-file-system';
import { fetch as expoFetch } from 'expo/fetch';

// Read the image before starting the request: React Native's URI FormData path can
// otherwise report a missing/unreadable local file as a generic network failure.
export async function uploadStoryFile(url: string, options: RequestInit, token: string): Promise<Response> {
  const form = options.body as FormData & { getParts?: () => { fieldName: string; string?: string; uri?: string; name?: string; type?: string }[] };
  const parts = form.getParts?.();
  if (!parts) throw Object.assign(new Error('Could not prepare the story upload on this device. Please reopen the story editor.'), { code: 'STORY_UPLOAD_FILE' });
  const boundary = `AtseenStory${Date.now()}${Math.random().toString(36).slice(2)}`;
  const encode = (value: string) => new TextEncoder().encode(value);
  const chunks: Uint8Array[] = [];
  for (const part of parts) {
    const name = part.fieldName.replace(/[\r\n"]/g, '');
    if (part.uri) {
      const file = new File(part.uri);
      if (!file.exists || !file.size) throw Object.assign(new Error('The story image could not be read. Please reopen the editor and try again.'), { code: 'STORY_UPLOAD_FILE' });
      const bytes = await file.bytes();
      if (part.type === 'image/png' && !(bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71)) throw Object.assign(new Error('The story image was not generated correctly. Please reopen the editor and try again.'), { code: 'STORY_UPLOAD_FILE' });
      chunks.push(encode(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"; filename="${(part.name || 'story.png').replace(/[\r\n"]/g, '')}"\r\nContent-Type: ${part.type || 'image/png'}\r\n\r\n`), bytes, encode('\r\n'));
    } else chunks.push(encode(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${part.string ?? ''}\r\n`));
  }
  chunks.push(encode(`--${boundary}--\r\n`));
  const body = new Uint8Array(chunks.reduce((size, chunk) => size + chunk.length, 0));
  let offset = 0;
  for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.length; }
  // HTTP header names are case-insensitive. Set rather than append so the
  // production proxy never receives both authorization and Authorization.
  const headers = new Headers(options.headers);
  headers.set('Accept', 'application/json');
  headers.set('X-Requested-With', 'XMLHttpRequest');
  headers.set('X-OnlyMe-Client', 'mobile');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  headers.set('Content-Type', `multipart/form-data; boundary=${boundary}`);
  return await expoFetch(url, { method: options.method || 'POST', credentials: 'include', signal: options.signal, body, headers: Object.fromEntries(headers.entries()) }) as unknown as Response;
}
