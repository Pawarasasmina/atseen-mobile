import { Directory, File, Paths } from 'expo-file-system';
import { fetch as expoFetch } from 'expo/fetch';

const cache = new Directory(Paths.cache, 'osm-map-tiles-v1');
const pending = new Map<string, Promise<string>>();
const identity = 'Atseen-Mobile/1.1 (+https://atseen.com; hello@atseen.com)';
const week = 7 * 24 * 60 * 60 * 1000;

export function cachedMapTile(url: string): Promise<string> {
  if (!/^https:\/\/tile\.openstreetmap\.org\/\d+\/\d+\/\d+\.png$/.test(url)) return Promise.reject(new Error('Invalid map tile'));
  const existing = pending.get(url); if (existing) return existing;
  const request = load(url).finally(() => pending.delete(url));
  pending.set(url, request); return request;
}
async function load(url: string) {
  cache.create({ intermediates: true, idempotent: true });
  const key = url.split('/').slice(-3).join('-');
  const file = new File(cache, key), metadata = new File(cache, `${key}.json`);
  if (file.exists && file.size && metadata.exists) {
    try { if (JSON.parse(await metadata.text()).expires > Date.now()) return file.uri; } catch { /* Refresh invalid cache metadata. */ }
  }
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await expoFetch(url, { signal: controller.signal, headers: { 'User-Agent': identity, Accept: 'image/png' } });
    if (!response.ok || !response.headers.get('content-type')?.includes('image/png')) throw new Error('Map preview unavailable');
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length < 8 || bytes[0] !== 137 || bytes[1] !== 80 || bytes[2] !== 78 || bytes[3] !== 71) throw new Error('Invalid map image');
    const control = response.headers.get('cache-control') || '';
    if (/no-store/i.test(control)) throw new Error('Map tile cannot be cached');
    const maxAge = /max-age=(\d+)/i.exec(control);
    const ttl = maxAge ? Number(maxAge[1]) * 1000 : week;
    await file.write(bytes);
    await metadata.write(JSON.stringify({ expires: Date.now() + ttl }));
    return file.uri;
  } finally { clearTimeout(timer); }
}
