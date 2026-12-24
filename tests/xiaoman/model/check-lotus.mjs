import assert from 'node:assert/strict';
import {lotusPanel} from '../../../scripts/xiaoman/nest/interior/lotus.js';

// Both bays must close against the frame even though their spans differ.
// Check every triangle from below. A fold would disappear at some angles.
for(const depth of [1.71,1.61]){
  const width=1.668;
  const g=lotusPanel(width,depth);
  const p=g.attributes.position,ids=g.index.array;
  for(const a of Object.values(g.attributes))assert.ok(a.array.every(Number.isFinite));
  assert.ok(ids.length/3<10000);
  g.computeBoundingBox();
  const {min,max}=g.boundingBox;
  assert.ok(min.y>=-.08&&min.y<-.06&&max.y<=0);
  let area=0;
  for(let i=0;i<ids.length;i+=3){
    const a=ids[i],b=ids[i+1],c=ids[i+2];
    const cross=(p.getX(b)-p.getX(a))*(p.getZ(c)-p.getZ(a))-
      (p.getZ(b)-p.getZ(a))*(p.getX(c)-p.getX(a));
    assert.ok(cross>0,'Inverted lotus carving at triangle '+i/3);
    area+=cross/2;
  }
  assert.ok(Math.abs(area-width*depth)<1e-6,'Incomplete coffer backing');
}
