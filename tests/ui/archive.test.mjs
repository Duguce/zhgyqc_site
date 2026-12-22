import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rows } from '../../themes/qinglan/assets/js/gallery/archive.js';

test('justified photo rows preserve proportions and stay within the viewport', () => {
  for (const width of [288, 351, 720, 1280, 1620]) {
    const ratios = Array.from({length: 501}, (_, i) => [.75, 1, 4/3, 16/9, 2.4, .6][i % 6]);
    const sizes = rows(ratios, width, 14);
    assert.equal(sizes.length, ratios.length);
    let used = 0, height = 0;
    sizes.forEach((pixels, i) => {
      assert.ok(pixels > 0 && pixels <= width);
      if (used + 14 + pixels > width) {
        assert.ok(width - used < 2);
        used = 0;
      }
      if (!used) height = pixels / ratios[i];
      assert.ok(Math.abs(height - pixels / ratios[i]) < .2);
      used += (used ? 14 : 0) + pixels;
    });
  }
});

test('an incomplete last row does not enlarge a lone portrait to fill the screen', () => {
  assert.ok(rows([.72], 1200, 16)[0] < 300);
  assert.deepEqual(rows([], 1200, 16), []);
});
