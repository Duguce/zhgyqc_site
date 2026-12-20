import test from 'node:test';
import assert from 'node:assert/strict';
import { restricted } from '../../../assets/xiaoman/loading/driver.js';

test('2D comparison never starts the 3D renderer', () => {
  assert.equal(restricted('2d', { matches: false }, {}), true);
  assert.equal(restricted(null, { matches: false }, {}), false);
});

test('3D comparison respects reduced motion and data saving', () => {
  assert.equal(restricted('3d', { matches: true }, {}), true);
  assert.equal(restricted('3d', { matches: false }, { saveData: true }), true);
});

test('slow connections prefer 2D unless comparing in 3D', () => {
  for (const effectiveType of ['slow-2g', '2g']) {
    assert.equal(restricted(null, { matches: false }, { effectiveType }), true);
    assert.equal(restricted('3d', { matches: false }, { effectiveType }), false);
  }
  assert.equal(restricted(null, { matches: false }, { effectiveType: '4g' }), false);
});
