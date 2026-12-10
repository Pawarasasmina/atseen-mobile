import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const source = await readFile(new URL('../src/utils/worldCoverCrop.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } }).outputText;
const { coverGeometry, coverTouchPoint, moveCoverGesture } = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);

test('landscape, portrait and square covers produce an exact 16:9 source crop', () => {
  for (const [width, height] of [[1920, 1080], [1080, 1920], [1000, 1000], [4000, 1000]]) {
    const { crop } = coverGeometry(width, height, 320, { x: 0, y: 0, scale: 1 });
    assert.ok(Math.abs(width * crop.width / (height * crop.height) - 16 / 9) < 1e-10);
    assert.ok(crop.x >= 0 && crop.y >= 0 && crop.x + crop.width <= 1 && crop.y + crop.height <= 1);
  }
});

test('pan and zoom never expose empty borders or escape the source', () => {
  for (const scale of [.2, 1, 2, 4, 10]) for (const x of [-10000, 0, 10000]) for (const y of [-10000, 0, 10000]) {
    const geometry = coverGeometry(1080, 1920, 320, { x, y, scale });
    const { crop, position } = geometry;
    assert.ok(position.scale >= 1 && position.scale <= 4);
    assert.ok(crop.x >= 0 && crop.y >= 0 && crop.x + crop.width <= 1.000001 && crop.y + crop.height <= 1.000001);
    assert.ok(geometry.width >= 320 && geometry.height >= 180);
  }
});

test('dragging moves the saved rectangle in the same direction as the preview', () => {
  const centered = coverGeometry(1920, 1080, 320, { x: 0, y: 0, scale: 2 });
  const moved = coverGeometry(1920, 1080, 320, { x: 80, y: 45, scale: 2 });
  assert.ok(moved.crop.x < centered.crop.x && moved.crop.y < centered.crop.y);
  assert.equal(moved.crop.width, centered.crop.width);
});

test('pinch keeps the image point between the fingers anchored while zooming', () => {
  const position = { x: 20, y: 10, scale: 2 }, center = { x: 180, y: 190 };
  const start = coverTouchPoint([{ pageX: 180, pageY: 130 }, { pageX: 280, pageY: 130 }]);
  const next = coverTouchPoint([{ pageX: 155, pageY: 130 }, { pageX: 305, pageY: 130 }]);
  const moved = moveCoverGesture(position, start, next, center);
  assert.equal(moved.scale, 3);
  assert.equal((start.x - center.x - position.x) / position.scale, (next.x - center.x - moved.x) / moved.scale);
  assert.equal((start.y - center.y - position.y) / position.scale, (next.y - center.y - moved.y) / moved.scale);
});

test('one-finger drag follows touch movement without changing scale', () => {
  const start = coverTouchPoint([{ pageX: 120, pageY: 240 }]);
  const next = coverTouchPoint([{ pageX: 150, pageY: 220 }]);
  assert.deepEqual(moveCoverGesture({ x: 5, y: 10, scale: 2 }, start, next, { x: 180, y: 190 }), { x: 35, y: -10, scale: 2 });
});
