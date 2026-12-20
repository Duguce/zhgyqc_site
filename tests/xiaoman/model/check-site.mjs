// Exercise the actual distribution model without a browser or the baked clips.
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {readModel} from './read-model.mjs';
import {letter} from '../../../scripts/xiaoman/renderer/letter.js';
import {director} from '../../../scripts/xiaoman/renderer/bridge.js';
import {resident,holds,actions,responses} from '../../../scripts/xiaoman/renderer/actor.js';
import {moods} from '../../../scripts/xiaoman/model/feeling.mjs';
import {vec} from '../../../scripts/xiaoman/model/geometry.mjs';
import {repertoire} from '../../../assets/xiaoman/core/repertoire.mjs';
import {character} from '../../../assets/xiaoman/animation/character.js';
import {createSampler} from '../../../assets/xiaoman/core/pose.mjs';
import {baseExpression} from '../../../assets/xiaoman/core/expression.mjs';
import {createController} from '../../../assets/xiaoman/core/controller.mjs';
import {duration} from '../../../assets/xiaoman/core/actions.mjs';
import {path} from '../../../assets/xiaoman/nest/floor.mjs';
import {travelPose} from '../../../assets/xiaoman/nest/desk/travel.mjs';

const file=new URL('../../../assets/models/xiaoman/companion.glb',import.meta.url);
const {scene,animations}=await readModel(await readFile(file));
assert.equal(animations.length,0);
const actor=resident(scene.getObjectByName('Xiaoman'));
const carry=letter(actor);
const envelope=actor.travel.getObjectByName('Letter');
const flags=new Set(),properties={};
const host={classList:{contains:k=>flags.has(k)},closest:()=>null,style:{getPropertyValue:k=>properties[k]}};
const tick=director(actor,host);
// Exercise every cue without a document, vector pose or menu.
const {state:s}=createController();
s.dx=s.dy=0;
s.weather.wind=.33;
s.weather.light=.3;
const sample=createSampler();
const personality=character(()=>[.3,.2,.4,.1,.5],new AbortController().signal);
let paw=0;
function controls() {
  const expression=baseExpression(s,'calm',s.weather);
  personality.pose(s,expression,'',2);
  expression.detail.portraitPaw=paw;
  const {cues}=sample(s,expression);
  assert(Object.values(cues).every(Number.isFinite),s.action);
  return cues;
}
let frames=0;
function draw(walk){
  s.time+=1/60;
  tick(s,controls(),walk);
  carry(0);
  if(envelope.visible)assert.ok(Number.isFinite(envelope.position.length()),s.action);
  frames++;
  for(const leg of actor.rig.legs){
    const p=leg.toe.getWorldPosition(vec());
    assert.ok(Number.isFinite(p.length()),s.action);
  }
  for(const bone of [actor.rig.head,...actor.rig.tail])
    assert.ok(bone.matrixWorld.elements.every(Number.isFinite),s.action);
}
// Watch the actual live skeleton, including the fly -> idle handoff.
s.action='fly';
s.start=0;
let lastHead;
for(let j=0;j<110;j++){
  if(j===90){s.action='';s.turn++}
  draw();
  const head=actor.rig.head.getWorldPosition(vec());
  if(lastHead) assert.ok(head.distanceTo(lastHead)<.075,'skull snapped during landing');
  lastHead=head;
  if(j>=89) {
    assert.equal(actor.mode,'Sit');
    assert.ok(actor.body.fold>.99);
    for(const leg of actor.rig.legs) {
      const y=leg.toe.getWorldPosition(vec()).y;
      assert.ok(leg.front?y>.57:y<.17,'cradled forepaws, planted hind paws');
    }
  }
}
assert.ok(envelope.visible && envelope.scale.x>1,'the seated messenger holds the letter');
const wrists=actor.rig.legs.filter(l=>l.front).map(l=>l.toe.getWorldPosition(vec()));
assert.ok(envelope.getWorldPosition(vec()).distanceTo(wrists[0].lerp(wrists[1],.5))<.1);
s.action='fly';s.turn++;
for(let j=90;j>0;j--){
  s.start=s.time-j/60;
  const {dt}=tick(s,controls());
  carry(1);
  if(j<90)assert.ok(dt>0,'return flight springs stalled');
}
assert.ok(actor.body.fold<.01);
assert.ok(!envelope.visible,'the letter is stowed on departure');
const gestures=new Set([...actions,...Object.values(responses)]);
for(const [action,{gesture,pose,mood}] of Object.entries(repertoire)){
  assert.ok(!gesture||gestures.has(gesture),action);
  assert.ok(mood==='Calm'||moods.includes(mood));
  assert.ok(holds.includes(pose));
  s.turn++;s.action=action;s.start=s.time;
  for(let j=0;j<Math.min(5,duration[action])*60;j++)draw();
  s.turn++;s.action='';draw();
}
for(const sign of [1,-1]){
  const route=path([20,90,1],[20+sign*30,89,1],1.6,.1,false,false);
  for(let t=0;t<route.duration;t+=1/60)draw(route.sample(t));
  for(let j=0;j<=120;j++){
    const t=sign>0?j/120:1-j/120;
    const pose=travelPose(t);
    if(t>=.52) flags.add('at-desk'); else flags.delete('at-desk');
    for(const key of ['left','right'])properties['--'+key+'-paw']=pose[key];
    properties['--peek']=pose.peek;
    draw({phase:pose.run*4*Math.PI,dir:sign,...pose});
    if(t===1){
      for(let k=0;k<110;k++){
        paw=Math.sin(k*Math.PI/110);
        properties['--grip-rest']=paw;
        properties['--grip-lean']=1-paw;
        draw();
        const support=actor.rig.legs.find(l=>l.front&&l.side>0);
        assert.ok(Math.abs(support.toe.getWorldPosition(vec()).y-.828)<.004);
      }
    }
  }
}
console.log(Object.keys(repertoire).length,'live cues, both desk directions and paw support verified in',frames,'frames');
