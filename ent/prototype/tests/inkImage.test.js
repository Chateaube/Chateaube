import test from 'node:test';
import assert from 'node:assert/strict';
import { inkBox, keepInk } from '../src/image.js';

test('signature + tampon : marges retirées, encres séparées', () => {
  const w = 100; const h = 100; const px = new Uint8ClampedArray(w * h * 4).fill(255);
  const dot = (x, y, c) => { const i = (y * w + x) * 4; px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; };
  for (let y = 40; y < 50; y += 1) { for (let x = 20; x < 30; x += 1) dot(x, y, [20, 20, 20]); for (let x = 50; x < 70; x += 1) dot(x, y, [30, 55, 160]); }
  assert.deepEqual(inkBox(px, w, h), { x: 19, y: 39, w: 52, h: 12 });
  assert.deepEqual(inkBox(keepInk(px, 'SIGNATURE'), w, h), { x: 19, y: 39, w: 12, h: 12 });
  assert.deepEqual(inkBox(keepInk(px, 'TAMPON'), w, h), { x: 49, y: 39, w: 22, h: 12 });
  assert.deepEqual(inkBox(new Uint8ClampedArray(400).fill(255), 10, 10), { x: 0, y: 0, w: 10, h: 10 });
});
