import test from 'node:test';
import assert from 'node:assert/strict';
import { mesh, duration, leafPoint, pageInterval } from '../../../assets/xiaoman/nest/desk/leaf.mjs';

test('A complete turn keeps all five spine anchors and lands on the facing page', () => {
  for (const flutter of [true,false]) {
    let previous;
    for (let f=0;f<=240;f++) {
      const rows = mesh(duration*f/240,flutter);
      rows.forEach((row,j)=>{
        const v = j/4;
        const [x,y] = leafPoint(0,v,false);
        assert.deepEqual(row[0],{x,y,z:0});
        row.forEach((point,i)=>{
          assert.ok(point.z>=-1e-6 && point.y>=-163 && point.y<=163);
          assert.ok(point.x>=0 && point.x<=416);
          if (previous) {
            const last = previous[j][i];
            assert.ok(Math.hypot(last.x-point.x,last.y-point.y)<7,'No teleporting vertices');
          }
          if (!f || f===240) {
            const [a,b] = leafPoint(i/16,v,!flutter && !!f);
            assert.ok(Math.hypot(point.x-a,point.y-b)<1e-6);
          }
        });
      });
      previous = rows;
    }
  }
});

test('Wind lifts only a corner during a flutter, with pauses of 60 to 150 seconds', () => {
  const flutter = mesh(.5*duration,true);
  assert.equal(flutter[0][16].z,0);
  assert.ok(flutter[4][16].z>5 && flutter[4][16].z<20);
  assert.equal(pageInterval(-1,0),60);
  assert.equal(pageInterval(0,1),150);
});
