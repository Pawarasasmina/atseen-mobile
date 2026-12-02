import test from 'node:test';
import assert from 'node:assert/strict';
import { popularWallPlaces, wallMapTiles, wallPlaceForValue, worldwide } from './wallLocations.ts';

test('area choices preserve existing backend labels and unknown saved areas', () => {
  assert.equal(wallPlaceForValue(''), worldwide);
  assert.equal(wallPlaceForValue('JBR').label, 'JBR, Dubai, UAE');
  assert.equal(wallPlaceForValue('London, United Kingdom').name, 'London');
  assert.deepEqual(wallPlaceForValue('Colombo, Sri Lanka'), { name: 'Colombo', label: 'Colombo, Sri Lanka' });
  assert.equal(popularWallPlaces[0].name, 'Downtown Dubai');
});

test('map tiles cover the preview, wrap longitude and clamp polar coordinates', () => {
  for (const latitude of [-90, 0, 90]) for (const longitude of [-190, 0, 190]) {
    const tiles = wallMapTiles({ name: 'Area', label: 'Area', latitude, longitude, kind: 'city' }, 360);
    assert.ok(tiles.length > 0 && tiles.length <= 9);
    assert.ok(tiles.every(tile => Number.isFinite(tile.left) && Number.isFinite(tile.top)));
    assert.ok(tiles.every(tile => /^https:\/\/tile.openstreetmap.org\/11\/\d+\/\d+\.png$/.test(tile.uri)));
  }
  assert.deepEqual(wallMapTiles({ name: 'Unknown', label: 'Unknown' }, 360), []);
  assert.deepEqual(wallMapTiles(worldwide, 0), []);
});
