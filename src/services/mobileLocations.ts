import * as Location from 'expo-location';
import { api } from './api';
import type { WallPlace } from '../utils/wallLocations';

function nativePlace(address: Location.LocationGeocodedAddress, latitude: number, longitude: number): WallPlace | null {
  const parts = [...new Set([address.district, address.city, address.region, address.country].filter((part): part is string => Boolean(part?.trim())))];
  if (!parts.length) return null;
  return { name: parts[0], label: parts.join(', '), subtitle: parts.slice(1).join(', '), latitude, longitude, code: address.isoCountryCode || '', kind: 'area' };
}
function withDeadline<T>(operation: Promise<T>, milliseconds: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([operation, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(message)), milliseconds); })]).finally(() => clearTimeout(timer));
}
export async function currentMobilePlace(): Promise<WallPlace> {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) throw new Error('Location access is off. Allow it in device settings, or search for your area.');
  if (!await Location.hasServicesEnabledAsync()) throw new Error('Location services are off. Enable them in your phone settings and try again.');
  const cached = await Location.getLastKnownPositionAsync({ maxAge: 300000, requiredAccuracy: 1000 }).catch(() => null);
  const position = cached || await withDeadline(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }), 15000, 'Could not find your location. Please retry or search for your area.');
  const { latitude, longitude } = position.coords;
  try {
    const addresses = await withDeadline(Location.reverseGeocodeAsync({ latitude, longitude }), 8000, 'Could not identify your area.');
    const place = addresses[0] && nativePlace(addresses[0], latitude, longitude);
    if (place) return place;
  } catch { /* Some devices lack a native geocoder; use the existing backend. */ }
  const result = await api.searchWallLocations({ latitude: String(latitude), longitude: String(longitude), language: 'en' });
  if (!result.items?.[0]) throw new Error('Could not identify your area. Please search for a city or district.');
  return result.items[0];
}

export async function searchMobilePlaces(query: string): Promise<WallPlace[]> {
  try { return (await api.searchWallLocations({ q: query, language: 'en' })).items || []; }
  catch (serverError) {
    // Android requires existing foreground permission to use its native geocoder.
    // Do not prompt for GPS access just because someone typed a search.
    if (!(await Location.getForegroundPermissionsAsync()).granted) throw serverError;
    try {
      const positions = await withDeadline(Location.geocodeAsync(query), 8000, 'Could not search locations.');
      const places = await Promise.all(positions.slice(0, 5).map(async position => {
        const addresses = await withDeadline(Location.reverseGeocodeAsync(position), 8000, 'Could not identify the place.');
        return addresses[0] ? nativePlace(addresses[0], position.latitude, position.longitude) : null;
      }));
      const unique = new Map(places.filter((place): place is WallPlace => Boolean(place)).map(place => [place.label, place]));
      if (unique.size) return [...unique.values()];
    } catch { /* Preserve the server availability error if both geocoders fail. */ }
    throw serverError;
  }
}
