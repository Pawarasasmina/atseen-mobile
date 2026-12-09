import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const source = (await readFile(new URL('../src/services/mobileLocations.ts', import.meta.url), 'utf8'))
  .replace("import * as Location from 'expo-location';", 'const Location = globalThis.__mobileLocation;')
  .replace("import { api } from './api';", 'const api = globalThis.__mobileLocationApi;');
const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
test('current location works using native GPS and geocoder when the backend provider is unavailable', async () => {
  let granted = true, services = true, backendCalls = 0, freshCalls = 0, nativeFails = false;
  const coords = { latitude: 6.9271, longitude: 79.8612 };
  globalThis.__mobileLocation = {
    Accuracy: { Balanced: 3 }, requestForegroundPermissionsAsync: async () => ({ granted }), getForegroundPermissionsAsync: async () => ({ granted }),
    hasServicesEnabledAsync: async () => services,
    getLastKnownPositionAsync: async () => null,
    getCurrentPositionAsync: async () => { freshCalls++; return { coords }; },
    geocodeAsync: async () => [coords],
    reverseGeocodeAsync: async () => { if (nativeFails) throw new Error('Native unavailable'); return [{ city: 'Colombo', region: 'Western Province', country: 'Sri Lanka', isoCountryCode: 'LK', street: 'Private Street', streetNumber: '42' }]; },
  };
  globalThis.__mobileLocationApi = { searchWallLocations: async params => { backendCalls++; if (params.q) throw new Error('Provider unavailable'); return { items: [{ name: 'Colombo', label: 'Colombo, Sri Lanka' }] }; } };
  try {
    const { currentMobilePlace, searchMobilePlaces } = await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'));
    const place = await currentMobilePlace();
    assert.equal(place.label, 'Colombo, Western Province, Sri Lanka'); assert.equal(place.latitude, coords.latitude);
    assert.equal(place.label.includes('Private'), false); assert.equal(backendCalls, 0);
    const results = await searchMobilePlaces('Colombo'); assert.equal(results[0].name, 'Colombo');
    nativeFails = true; assert.equal((await currentMobilePlace()).label, 'Colombo, Sri Lanka'); assert.equal(backendCalls, 2);
    granted = false; const before = freshCalls; await assert.rejects(currentMobilePlace(), /Location access is off/); assert.equal(freshCalls, before);
    granted = true; services = false; await assert.rejects(currentMobilePlace(), /services are off/);
  } finally { delete globalThis.__mobileLocation; delete globalThis.__mobileLocationApi; }
});
