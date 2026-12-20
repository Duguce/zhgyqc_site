import assert from 'node:assert/strict';
import test from 'node:test';
import { sceneMemory } from '../../../assets/xiaoman/nest/memory/state.mjs';
const catalog = {
  blogs:{items:{post:{title:'Notes',path:'/notes/'}}},
  photos:{path:'/photos/',featured:['a','b'],items:{a:{src:'1'},b:{src:'2'},'c d':{src:'3'}}}
};

test('Only published, actually opened photographs reach the desk', () => {
  const read = (photos, id, progress) => sceneMemory(catalog,{
    photos:()=>photos, book:()=>({id,progress}), moment:()=>null
  });
  const empty = read(['deleted','constructor'],'__proto__',.1);
  assert.equal(empty.reading,null);
  assert.equal(empty.snapshot,null);
  assert.deepEqual(empty.prints.map(p=>p.src),['1','2']);
  const visit = read(['deleted','c d'],'post',.9999);
  assert.equal(visit.snapshot.path,'/photos/#c%20d');
  assert.equal(visit.snapshot,visit.prints[0]);
  assert.equal(visit.reading.label,'Continue reading · 99% · Notes');
  assert.equal(visit.reading.path,'/notes/#xiaoman-resume');
  assert.equal(read([],'post',1).reading.path,'/notes/');
});
