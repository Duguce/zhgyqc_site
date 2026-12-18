import assert from 'node:assert/strict';
import test from 'node:test';
import { sceneMemory } from '../../../assets/xiaoman/nest/memory/state.mjs';
import { expression, perchPose, followPage } from '../../../assets/xiaoman/nest/desk/reactions.mjs';
import { mesh, duration } from '../../../assets/xiaoman/nest/desk/leaf.mjs';
import { routine } from '../../../assets/xiaoman/nest/routine.mjs';
import { lighting } from '../../../assets/xiaoman/nest/environment/light.mjs';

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

test('Desk attention leads the head, settles and never moves the paws', () => {
  const at = (name,t) => {
    const p = {nodY:0,flick:0,roll:0,lids:0};
    expression(p,name,t);
    return p;
  };
  assert.ok(at('journal',.12).aim[2] > .5);
  assert.equal(at('journal',.12).nodY,0);
  assert.ok(at('binder',.6).aim[0] < 0 && at('camera',.6).aim[0] > 0);
  assert.ok(at('tea',.55).nodY < -20);
  assert.ok(at('on',.12).lids > at('off',.12).lids);
  for (const name of ['tea','journal','binder','camera','mail','on','off']) {
    const {aim,...p} = at(name,1.78);
    assert.equal(aim[2],0);
    assert.deepEqual(p,{nodY:0,flick:0,roll:0,lids:0});
  }
});

test('Colder air strengthens steam continuously with bounded extremes', () => {
  const steam = temperature => lighting({temperature,sky:'clear',wind:0,clouds:0,intensity:0},
    {day:true,progress:.5,twilight:0},[0,1,0,0],false).vars.steam;
  assert.equal(steam(-30),1);
  assert.ok(steam(0)>steam(10) && steam(10)>steam(20) && steam(20)>steam(30));
  assert.equal(steam(42),0);
});

test('Camera ear flick precedes head movement and the journal has a slow blink', () => {
  const pose = {nodY:0,flick:0,roll:0,lids:0};
  expression(pose,'camera',.14);
  assert.ok(pose.flick>9 && pose.roll===0);
  expression(pose,'journal',.86);
  assert.ok(pose.lids>.8 && pose.nodY>15);
});

test('The perch always has a supporting paw and settles earlier at night', () => {
  for (const night of [false,true]) {
    for (let i=0; i<7600; i++) {
      const pose = perchPose(i/100,night);
      assert.equal(pose.left*pose.right,0);
      assert.equal(pose.rest*(pose.left+pose.right+pose.glance+pose.lean),0);
      assert.ok(Object.values(pose).every(value=>value>=0 && value<=1));
    }
    assert.ok(perchPose(3.4,night).left && perchPose(4.6,night).right);
    assert.ok(perchPose(12,night).glance);
    assert.deepEqual(perchPose(night ? 54 : 72,night),perchPose(0,night));
  }
  assert.equal(perchPose(23,true).rest,1);
  assert.equal(perchPose(23,false).rest,0);
});

test('Eyes lead the nod and follow the actual edge across the book', () => {
  const at = (phase, flutter=false) => {
    const tip = mesh(phase*duration,flutter).at(-1).at(-1);
    const p = {nodY:0,roll:0,flick:0,lids:0};
    followPage(p,{phase,x:tip.x,lift:tip.z,flutter});
    return p;
  };
  assert.ok(at(.08).aim[2]>.9 && at(.08).nodY===0);
  assert.ok(at(.25).aim[0]>.7 && at(.75).aim[0]<0);
  assert.ok(at(.5).aim[1]<at(.24).aim[1]);
  assert.ok(at(.25).flick>4 && at(.88).lids>.4);
  assert.ok(at(.75,true).aim[0]>0 && at(.75,true).aim[2]<.5);
  const {aim,...rest} = at(1);
  assert.equal(aim[2],0);
  assert.deepEqual(rest,{nodY:0,roll:0,flick:0,lids:0});
});

test('Rain draws an earlier glance and snow brings forward the resting cycle', () => {
  for (const variation of [0,.37,1]) {
    assert.ok(perchPose(9,false,'rain',variation).glance>.8);
    assert.equal(perchPose(9,false,'clear',variation).glance,0);
    assert.equal(perchPose(31,false,'snow',variation).rest,1);
    for (const sky of ['rain','snow','clear']) {
      for (let i=0;i<850;i++) {
        const p=perchPose(i/10,true,sky,variation);
        assert.equal(p.rest*(p.glance+p.left+p.right),0);
      }
    }
  }
  const state = {time:60,weather:{night:false}};
  assert.deepEqual(routine(()=>.5).choose(state,'rug','snow'),['bed','yawn']);
  assert.notEqual(routine(()=>.5).choose(state,'rug','clear')[0],'bed');
});
