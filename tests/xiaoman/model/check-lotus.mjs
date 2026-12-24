import assert from 'node:assert/strict';
import {lotusPanel} from '../../../scripts/xiaoman/nest/interior/lotus.js';
import {wallBays} from '../../../scripts/xiaoman/nest/architecture/grid.js';

// Both bays must close against the frame even though their spans differ.
// Check every triangle from below. A fold would disappear at some angles.
for(const j of [2,3])for(const leaf of [false,true]){
  const depth=wallBays[j]-wallBays[j-1]-.21;
  const width=1.668;
  const g=lotusPanel(width,depth,leaf);
  assert.equal(g.attributes.uv.getX(0)<0,leaf,'Leaf timber mask');
  const p=g.attributes.position,ids=g.index.array;
  for(const a of Object.values(g.attributes))assert.ok(a.array.every(Number.isFinite));
  assert.ok(ids.length/3<10000);
  g.computeBoundingBox();
  const {min,max}=g.boundingBox;
  assert.ok(min.y>=-.08&&min.y<(leaf?-.05:-.06)&&max.y<=0);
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
