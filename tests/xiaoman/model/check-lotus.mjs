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
  // Read the painted octagon in source pixels. Either panel must retain
  // the same pitch along X and Z despite the unequal depths of the bays.
  const {uv,normal}=g.attributes,pitch=Math.min(width,depth)/627;
  const bead=new Set();
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i),drop=-p.getY(i);
    assert.ok(normal.getY(i)<0,'Upward coffer normal');
    const u=(uv.getX(i)+(uv.getX(i)<0?1:0))*627-314,v=(1-uv.getY(i))*627-305;
    if(Math.max(Math.abs(u),Math.abs(v),(Math.abs(u)+Math.abs(v))*Math.SQRT1_2)<216.01){
      assert.ok(Math.hypot(x-u*pitch,z-v*pitch)<1e-6,'Stretched painted relief');
      // Between the last petal and the first mitre, a raised circular
      // seat surrounds the flower only. Sample all eight sectors.
      const radius=Math.hypot(u,v);
      if(!leaf&&radius>172&&radius<184&&drop>.01)
        bead.add((Math.round(4*Math.atan2(z,x)/Math.PI)+8)%8);
    }
    if(Math.min(width/2-Math.abs(x),depth/2-Math.abs(z))<.069)
      assert.ok(drop>.0075&&drop<(leaf?.0845:.11),'Panel misses its timber rebate');
  }
  if(!leaf)assert.equal(bead.size,8,'Incomplete lotus seat');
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
