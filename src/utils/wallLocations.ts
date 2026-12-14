export type WallPlace = { id?: string; name: string; label: string; subtitle?: string; kind?: string; latitude?: number; longitude?: number; code?: string; wallAreaToken?: string; mapCenter?: { latitude: number; longitude: number } };
export const worldwide: WallPlace = { id: 'world', name: 'Worldwide', label: '', subtitle: 'Everything, everywhere', kind: 'world', latitude: 25, longitude: 20 };
export const popularWallPlaces: WallPlace[] = [
  ['Downtown Dubai', 'Dubai, UAE', 25.1972, 55.2744, 'area'], ['JBR', 'Dubai, UAE', 25.0781, 55.1336, 'area'],
  ['Palm Jumeirah', 'Dubai, UAE', 25.1124, 55.139, 'area'], ['Business Bay', 'Dubai, UAE', 25.185, 55.265, 'area'],
  ['Dubai', 'UAE', 25.2048, 55.2708, 'city'], ['Abu Dhabi', 'UAE', 24.4539, 54.3773, 'city'],
  ['Paris', 'France', 48.8566, 2.3522, 'city'], ['London', 'United Kingdom', 51.5072, -.1276, 'city'],
  ['New York', 'United States', 40.7128, -74.006, 'city'], ['Lisbon', 'Portugal', 38.7223, -9.1393, 'city'],
].map(([name, subtitle, latitude, longitude, kind]) => ({ id: `popular-${name}`, name: String(name), subtitle: String(subtitle), label: `${name}, ${subtitle}`, latitude: Number(latitude), longitude: Number(longitude), kind: String(kind) }));
export function wallPlaceForValue(value: string): WallPlace {
  return value ? popularWallPlaces.find(item => item.label.toLowerCase() === value.toLowerCase() || item.name.toLowerCase() === value.toLowerCase()) || { name: value.split(',')[0], label: value } : worldwide;
}
export function wallMapTiles(place: WallPlace, width: number, height = 168) {
  if (!Number.isFinite(place.latitude) || !Number.isFinite(place.longitude) || width <= 0) return [];
  const zoom = place.kind === 'world' || place.kind === 'country' ? 4 : place.kind === 'city' ? 11 : 13;
  const n = 2 ** zoom;
  const lat = Math.max(-85.0511, Math.min(85.0511, place.latitude!)) * Math.PI / 180;
  const px = ((place.longitude! + 180) / 360) * n * 256;
  const py = (1 - Math.log(Math.tan(lat) + 1 / Math.cos(lat)) / Math.PI) / 2 * n * 256;
  const tiles = [];
  for (let x = Math.floor((px - width / 2) / 256); x <= Math.floor((px + width / 2) / 256); x++) {
    for (let y = Math.floor((py - height / 2) / 256); y <= Math.floor((py + height / 2) / 256); y++) {
      if (y < 0 || y >= n) continue;
      tiles.push({ uri: `https://tile.openstreetmap.org/${zoom}/${((x % n) + n) % n}/${y}.png`, left: x * 256 - px + width / 2, top: y * 256 - py + height / 2 });
    }
  }
  return tiles;
}
