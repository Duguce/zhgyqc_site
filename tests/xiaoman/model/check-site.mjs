// Exercise the actual distribution model without a browser or the baked clips.
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import './check-trail.mjs';
import './check-sightlines.mjs';
import './check-finishes.mjs';
import {createRequire} from 'node:module';
import {journey} from '../../../scripts/xiaoman/nest/interaction/journey.js';
import {walks,carpetHeight} from '../../../scripts/xiaoman/nest/companion/walks.mjs';
import './check-cabinet.mjs';
import './check-lanterns.mjs';
import './check-lotus.mjs';
import './check-ceiling.mjs';
import './check-panels.mjs';
import './check-stationery.mjs';
import {checkRoomModel} from './check-loader.mjs';
import {ecology} from '../../../scripts/xiaoman/nest/landscape/ecology.js';
import {panPitch} from '../../../scripts/xiaoman/nest/materials/patina.js';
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
import {inks} from '../../../scripts/xiaoman/model/palette.mjs';
const file=new URL('../../../assets/models/xiaoman/companion.glb',import.meta.url);
const {scene,animations}=await readModel(await readFile(file));
assert.equal(animations.length,0);
const actor=resident(scene.getObjectByName('Xiaoman'));
const carry=letter(actor);
const envelope=actor.travel.getObjectByName('Letter');
const tick=director(actor);
// Exercise every cue without a document, vector pose or menu.
const {state:s}=createController();
s.dx=s.dy=0;
s.weather.wind=.33;
s.weather.light=.3;
const sample=createSampler();
const personality=character(()=>[.3,.2,.4,.1,.5],new AbortController().signal);
function controls() {
  const expression=baseExpression(s,'calm',s.weather);
  personality.pose(s,expression,'',2);
  const {cues}=sample(s,expression);
  assert(Object.values(cues).every(Number.isFinite),s.action);
  return cues;
}
let frames=0;
function draw(){
  s.time+=1/60;
  tick(s,controls());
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
// Run the real 3D journey without depending on the machine's frame rate.
globalThis.XIAOMAN_INKS=inks(await readFile(new URL('../../../assets/xiaoman/art/xiaoman.svg',import.meta.url),'utf8'));
const {friend}=await import('../../../scripts/xiaoman/nest/companion/friend.js');
await checkRoomModel(new URL('../../../assets/xiaoman/nest/rangefinder/qy35.glb',import.meta.url));
const next={scene:await checkRoomModel(file,(await readModel(await readFile(file))).scene)};
const pet=friend(scene,next.scene,null);
const env={alive:true,scene:'Room',lamp:1,holo:0,temp:18,cold:0,sky:'Clear',wind:.2,
  cloud:.1,light:.7,snow:false,night:false,intensity:.6,
  daylight:{flutter:{value:{x:.012}}}};
// Contact discs are the four smallest receivers below the native rig.
// Check the actual toe height in metres, not the joint in model units.
pet.tick(1/60,{...env,sun:.5,direct:.78});
const footprints=pet.root.children.filter(o=>o.isMesh&&o.geometry.parameters.width<.16);
assert.equal(footprints.length,4);
for(const disc of footprints){
  assert.ok(disc.visible&&disc.material.opacity>.7);
  assert.ok(disc.position.toArray().every(Number.isFinite));
}
// A motion pause must not respawn leaves or move their supporting branches.
const gust=ecology(scene);
const air={...env,weights:{x:0,w:1},wind:1};
gust(5,air,{x:1,z:0,w:0});
const batch=scene.getObjectByName('Windfall and eave water').geometry;
const positions=batch.attributes.position;
assert.ok(batch.drawRange.count>0&&positions.array.every(Number.isFinite));
const fixed=positions.array.slice();
air.paused=true;
gust(.05,air,{x:1,z:0,w:0});
assert.deepEqual(positions.array,fixed);
air.paused=false;
air.wind=-1;
gust(.05,air,{x:1,z:0,w:0});
assert.ok(air.gust>0,'A reversal must not snap the branches');
assert.notDeepEqual(positions.array,fixed);
// Resume in the clear daytime flight window. Both swifts share the leaf
// buffer and must leave room for a completely wet roof in the same frame.
for(let i=0;i<465;i++)gust(.08,air,{x:1,z:.9,w:0});
const count=batch.drawRange.count;
assert.ok(positions.array.every(Number.isFinite));
assert.ok(batch.index.getX(count-1)<positions.count && count<=batch.index.count);
air.night=true;
gust(0,air,{x:1,z:.9,w:0});
assert.equal(batch.drawRange.count,count-48);
// After detachment, different pitches of the roof must not change
// gravity. Sample mid-flight drops, clear of release and respawn.
function rainHeights(){
  const heights=[];
  for(let i=0;i<batch.drawRange.count/12*5;i+=5){
    if(Math.abs(Math.abs(positions.getZ(i)-3.75)-4.715)<.001)heights.push(positions.getY(i));
  }
  return heights;
}
const falls=[rainHeights()];
for(let i=0;i<2;i++){
  gust(.04,air,{x:1,z:.9,w:0});
  falls.push(rainHeights());
}
let samples=0;
falls[0].forEach((y,i)=>{
  if(y<1.2||y>3.6)return;
  const acceleration=(falls[2][i]-2*falls[1][i]+y)/.04**2;
  assert.ok(Math.abs(acceleration+9.81)<.002,'Uneven roof drip acceleration');
  samples++;
});
assert.ok(samples>1);
Object.assign(air,{weights:{x:1,w:0},temp:-9,cold:1});
gust(5,air,{x:.3,z:0,w:.93});
assert.ok(air.gust<0);
let ice=0;
for(let i=0;i<batch.drawRange.count/12*5;i+=5){
  // The same batch also carries airborne needles above the roofline.
  if(Math.abs(Math.abs(positions.getZ(i)-3.75)-4.715)>.001)continue;
  const centre=(positions.getX(i)+positions.getX(i+2))/(2*panPitch);
  assert.ok(Math.abs(centre-Math.round(centre))<1e-4);
  assert.ok(positions.getY(i+4)<positions.getY(i));
  ice++;
}
assert.ok(ice>0);
for(const [goal,jump,height] of [['sleep','down',.012],['table','up',.872]]){
  pet.rest();
  const phases=new Set();
  const support=new Map();
  for(let i=0;i<1200&&pet.phase!==goal;i++){
    pet.tick(1/60,env);
    phases.add(pet.phase);
    if(pet.root.position.y>.13&&pet.root.position.y<.73)
      assert.ok(footprints.every(disc=>!disc.visible),'Airborne paw shadow');
    assert.ok(pet.root.position.y>=.012-1e-6);
    for(const leg of pet.actor.rig.legs)assert.ok(leg.toe.matrixWorld.elements.every(Number.isFinite));
    if(pet.phase==='finish'){
      // The rig updates in isolation. Restore room metres to catch an
      // outside paw straying off the mat on the curved return.
      for(const [j,leg] of pet.actor.rig.legs.entries()){
        const toe=vec().setFromMatrixPosition(leg.toe.matrixWorld).multiplyScalar(.168).add(pet.root.position);
        assert.ok(toe.z>1.07&&toe.z<1.5,'Paw outside the landing strip');
        if(pet.actor.contacts[j]?.arc!==0){support.delete(j);continue}
        const planted=support.get(j);
        if(planted)assert.ok(Math.hypot(toe.x-planted.x,toe.z-planted.z)<.0001,'Planted paw drift');
        support.set(j,toe);
      }
    }
    if(goal==='table')assert.ok(i<12*60,'Rug recall exceeded 12 s');
    frames++;
  }
  assert.ok(phases.has(jump),[...phases].join(','));
  if(goal==='table')assert.ok(phases.has('finish'));
  assert.equal(pet.phase,goal);
  assert.ok(Math.abs(pet.root.position.y-height)<1e-5);
}
// Test directed attention without the actor's random idle gestures.
const sunny={...env,alive:false,temp:24,leaf:vec(-1,2,-2)};
// Four pauses of up to 7.04 s, plus three 1.29 s glances and frame rounding.
const stretchDeadline=Math.ceil((4*7.04+3*1.29)*60)+8;
for(let i=0;i<stretchDeadline&&pet.actor.mode!=='Stretch';i++)pet.tick(1/60,sunny);
assert.equal(pet.actor.mode,'Stretch');
const pointer={x:.21,y:-.18};
pet.actor.target=pointer;
pet.tick(1/60,sunny);
assert.equal(pet.actor.mode,'Stand');
assert.equal(pet.actor.target,pointer);
pet.actor.target=null;
pet.rest();
const cold={...env,temp:-9,cold:1,snow:true};
for(let i=0;i<1200&&!pet.asleep;i++)pet.tick(1/60,cold);
assert.equal(pet.actor.mode,'Curl');
// Verify the actual skinned actor, including cancellation and ownership of
// the gaze target. Keep the generic random gesture generator off here.
pet.rest();
const simulate=(seconds,changes={})=>{
  const weather={...sunny,sun:.64,direct:.83,...changes};
  for(let i=0;i<seconds*30;i++)pet.tick(1/30,weather);
};
for(let i=0;i<12*30&&pet.phase!=='table';i++)pet.tick(1/30,sunny);
assert.equal(pet.phase,'table');
simulate(5.6,{term:'xiaoman'});
assert.equal(pet.actor.mood,'Happy');
pet.watch(pointer);
simulate(1);
assert.equal(pet.actor.target,pointer);
assert.equal(pet.actor.mood,'Calm');
simulate(8);
assert.equal(pet.actor.mode,'Stretch');
simulate(1.45);
assert.equal(pet.actor.mode,'Stand');
simulate(1);
assert.equal(pet.actor.mode,'Lie');
simulate(1,{scene:'Finder'});
assert.equal(pet.actor.mode,'Stand');
simulate(11,{reading:true});
assert.equal(pet.actor.mode,'Sit');
simulate(2,{holo:1});
assert.equal(pet.actor.mode,'Observe');
simulate(92,{cold:1,temp:-8,night:true});
assert.equal(pet.phase,'sleep');
assert.equal(pet.actor.mode,'Curl');
pet.watch(pointer);
simulate(1/30,{cold:1,temp:-8,night:true});
assert.equal(pet.phase,'wake');
for(let i=0;i<12*15&&pet.phase!=='table';i++)pet.tick(1/15,{...cold,alive:false,night:true});
assert.equal(pet.phase,'table');
// Walk the actual rig in room metres. Check every step around the desk,
// including a manual recall halfway down the longer right-hand lane.
const requireModel=createRequire(new URL('../../../scripts/xiaoman/package.json',import.meta.url));
const {PerspectiveCamera}=requireModel('three');
const phone=new PerspectiveCamera(49,390/844,.036,245);
const tour=journey(phone,scene,null,{feather:null},()=>{},{direct:'room',pet,reduced:{matches:false}});
let completed=false;
const outingWeather={...sunny,observe:true,explore:true,sun:.42,direct:0};
for(const stop of [...Object.keys(walks),'rug','pine','shelf']){
  let seen=false,returned=false,near=false;
  const recall=stop==='shelf'&&completed;
  for(let frame=0;frame<7200;frame++){
    tour.update(1/30,frame/30);
    pet.tick(1/30,outingWeather);
    if(pet.destination){seen=true;assert.equal(pet.destination,stop)}
    if(seen&&pet.phase==='table'){returned=true;break}
    if(pet.phase!=='wander')continue;
    const {x,y,z}=pet.root.position.clone().addScaledVector(pet.actor.travel.position,.168);
    assert.ok(Math.abs(x)>2.09||z>2.85,'desk clearance');
    assert.ok(Math.abs(x)<3.95&&z>1.29,'wall and cabinet clearance');
    assert.ok(Math.abs(pet.root.position.y-carpetHeight(x,z))<.001);
    assert.ok(Number.isFinite(y));
    const projected=vec(x,y+.24,z).project(phone);
    assert.ok(Math.abs(projected.x)<.85&&Math.abs(projected.y)<.86,
      stop+' out of phone frame '+projected.toArray());
    const goal=walks[stop].path.at(-1);
    if(!goal||Math.hypot(x-goal[0],z-goal[1])<.02)near=true;
    if(recall&&z<2.42)outingWeather.scene='Finder';
  }
  assert.ok(returned&&seen,stop+' did not complete');
  assert.equal(near,!recall,stop+' destination');
  if(stop==='door')completed=true;
}
console.log('All four routes and mid-walk recall verified');
console.log(Object.keys(repertoire).length,'live cues and round trip to the rug verified in',frames,'frames');
