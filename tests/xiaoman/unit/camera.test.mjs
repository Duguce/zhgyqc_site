import assert from 'node:assert/strict';
import test from 'node:test';
import { destination, wheelDistance } from '../../../assets/xiaoman/nest/camera/motion.mjs';

test('Mouse wheels and trackpads agree on direction and respect both stops', () => {
  assert.equal(wheelDistance(-48,0),wheelDistance(-3,1));
  assert.equal(wheelDistance(1,2),-360);
  assert.equal(destination(.04,1),0);
  assert.equal(destination(.96,-1),1);
  assert.equal(destination(.26,1),1);
  assert.equal(destination(.74,-1),0);
});
