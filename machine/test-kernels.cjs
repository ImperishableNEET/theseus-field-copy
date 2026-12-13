'use strict';
const assert = require('node:assert/strict');
const { FieldCPU } = require('./cpu.js');
const { FieldKernels: k } = require('./kernels.js');
const cpu = new FieldCPU(k.program);
const lcg = seed => (Math.imul(seed,1664525)+1013904223)>>>0;
let seed=0xfffffe11;
for(let i=0;i<8192;i++){
 assert.equal(k.random(cpu,seed),lcg(seed));seed=lcg(seed);
}
function host(old,goal,dt){
 const delta=goal-old;
 return old+Math.sign(delta)*Math.min(Math.abs(delta),dt*(delta>0?(old<5?40:27):80));
}
for(const old of [0,.03,2.2,2.8,4.999,5,5.001,7,10])
 for(const goal of [0,2.2,5,7,10])
  for(const dt of [0,.001,1/60,1/30,.05]){
   const actual=k.accelerate(cpu,old,goal,dt),want=host(old,goal,dt);
   if(want===goal)assert.equal(actual,goal);
   assert.ok(Math.abs(actual-want)<0.000003,[old,goal,dt,actual,want].join(','));
  }
console.log('FieldKernels: 8192 RNG steps and 225 movement cases passed');

// Drive the actual game entry point with identical inputs and collision
// answers. Bypass visual/game-world setup by supplying its game services.
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { createContext, runInContext } = require('node:vm');
const game = readFileSync(join(__dirname, '../game/game.js'), 'utf8');
const actors = readFileSync(join(__dirname, '../game/watershed-carts.js'), 'utf8');
const walkSource = game.slice(game.indexOf('function bodyContains('), game.indexOf('function masonry(')) +
 game.slice(game.indexOf('function walkTerrainAllows('), game.indexOf('function lateralKeysOpposed(')) +
 actors.slice(actors.indexOf('function fieldActorBoxClear('), actors.indexOf('function fieldPlayerStepClear('));
function walkTrace(native, distant=false) {
 const unit = new FieldCPU(k.program);
 const operations=new Set();
 const state = createContext({
  window: { fieldKernels: native ? { walk: (...args) => {
   operations.add(args[0]);
   return k.walk(unit,...args);
  } } : {
   accelerate: (...args) => k.accelerate(unit,...args)
  } },
  hero: { position:{ x:-.5,z:.5 }, rotation:{ y:-.03 } },
  phase:'desert', ferry:null, riding:false, benchRest:false, swing:false,
  swordCharge:{ time:0 }, guardStep:{ phase:0, kind:'roll' }, swordStowed:true, rig:{ shieldCarry:1 },
  targetLocked:false, guardTarget:null, moonwalking:false, moonwalkTurnaround:false, moonwalkSide:0,
  manualGlide:{ launch:0, active:false }, guarding:()=>false, isPinned:()=>false, iceFallActive:()=>false,
  heroToolBusy:()=>false, stepCombatMovement:()=>false, winterFooting:()=>state.footing,
  fieldLiquidAt:()=>state.liquid, fieldWindAt:()=>0, fieldWindPace:()=>1,
  frontierSitePace:()=>1, frontierTravelPace:()=>1, testIceBalance:()=>false,
  fixture:{bounds:{desert:[100000,-3.7,100000]}},
  lakeDistance:()=>1,
  obstacles:[{x:4,z:-2.8,w:3,d:.8,cos:1,sin:0,roundFootprint:true}],
  fieldHorses:[{root:{position:{x:3.04,z:-.89},rotation:{y:0},parent:true,visible:true}}],
  world:{}, quarrySettlements:null, conductor:null, loadedTiles:new Map(),
  arcDelta:(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b)),
  blendAt:(value,lo,hi)=>Math.max(0,Math.min(1,(value-lo)/(hi-lo))),
  THREE:{ MathUtils:{ lerp:(a,b,t)=>a+(b-a)*t } }
 });
 runInContext(walkSource+'\nthis.locomotion=locomotion;',state);
 const trace=[];
 for (let i=0;i<230;i++) {
  const dt=[1/60,1/60,.05,1/120][i%4];
  state.footing=i>=95&&i<135?{ ice:.36, mud:.25, wet:.42, snow:.18, sheet:true }:null;
  state.liquid=i>=145&&i<164?{ depth:.27, speed:.76, flowX:-.76, flowZ:0 }:null;
  state.guardStep.phase=i>=170&&i<175?2:0;
  if(i===170)state.locomotion.speed=5.8;
  if(i===175)state.manualGlide.launch=4.2;
  if(i===88)state.obstacles=[];
  if(i===185){
   state.hero={position:{x:distant?-8192.125:-280.125,z:distant?8192.75:-92.75},rotation:{y:distant?33000.25:2.8}};
  }
  const [x,z] = i<62?[1,0]:i<98?[0,-1]:i<135?[-.65,-.75]:i<163?[0,0]:
   i<185?[0,1]:i<220?[-.2,-1]:[0,0];
  const budget={remaining:100000};
  unit.dispatchBudget=budget;
  state.stepHero(dt,x,z,i<98||i>=185,1,i>=167&&i<170);
  trace.push({...state.hero.position,yaw:state.hero.rotation.y,speed:state.locomotion.speed,
   dispatches:100000-budget.remaining});
 }
 if(native){
  assert.ok(operations.has('actorBox'));
  assert.ok(operations.has('solidEllipse'));
 }
 return trace;
}
const expectedWalk = walkTrace(false), nativeWalk = walkTrace(true);
assert.ok(nativeWalk.some(frame => frame.dispatches>0));
assert.ok(Math.max(...nativeWalk.map(frame=>frame.dispatches))<400);
assert.ok(nativeWalk[50].x>2.3 && nativeWalk[50].x<2.35);
assert.ok(nativeWalk[81].z>-2.6 && nativeWalk[81].z<-2.4);
assert.ok(nativeWalk[97].z<-3.45 && nativeWalk[97].z>=-3.7);
for(let i=0;i<nativeWalk.length;i++){
 for(const [key,tolerance] of [['x',.001],['z',.001],['yaw',.0002],['speed',.00002]]){
  assert.ok(Math.abs(nativeWalk[i][key]-expectedWalk[i][key])<tolerance,
   [i,key,nativeWalk[i][key],expectedWalk[i][key]].join(','));
 }
}
console.log('FieldKernels: 230 on-foot ticks match the host movement trace within tolerance');

const quarry = readFileSync(join(__dirname, '../game/quarry.js'), 'utf8');
const headgateSource = quarry.slice(quarry.indexOf('const headgateWalkingClearance='),
 quarry.indexOf('function buildHeadgate(')) +
 quarry.slice(quarry.indexOf('function updateHeadgate('),quarry.indexOf('function stopQuarryTrolleySound(')) +
 game.slice(game.indexOf('function bodyContains('),game.indexOf('function masonry(')) +
 game.slice(game.indexOf('function canWalk('),game.indexOf('// Keep a little push-off'));
function headgateReplay(native, saved=false){
 const unit=new FieldCPU(k.program), costs={};
 const headgate=(operation,...args)=>{
  unit.dispatchBudget={remaining:100};
  const result=k.headgate(unit,operation,...args);
  costs[operation]=Math.max(costs[operation]??0,100-unit.dispatchBudget.remaining);
  return result;
 };
 const pos={x:4,z:5},signals=[],model={visible:false,getWorldPosition:()=>pos};
 const q={board:{position:{}},handle:model,waterwheel:{rotation:{z:0}},diverted:{},
  sheets:Array.from({length:10},()=>({})),telltale:{rotation:{}},rest:1,travel:0};
 const body={x:0,z:0,w:2.4,d:.32,cos:.8,sin:.6};
 const state=createContext({
  q,body,obstacles:[body],hero:{position:pos},elapsed:0,window:{fieldKernels:native?{headgate}:undefined},
  record:{headraceDrawn:saved},poseReady:false,world:{userData:{}},quarryGateLighting:()=>{},
  walkTerrainAllows:()=>true,heroToolBusy:()=>false,heroToolReady:()=>state.poseReady,
  beginHeroTool:()=>signals.push('wind'),saveBasin:()=>signals.push('save'),liftWorkSound:()=>signals.push('sound'),
  noise:()=>signals.push('noise'),tell:()=>signals.push('missing'),THREE:{Vector3:class{}}
 });
 runInContext(headgateSource+`
  q.headgateBody=body;
  body.headgateBlocks=(x,z,padding,footprintOnly)=>headgateBodyBlocks(body,q.draw,x,z,padding,footprintOnly);
  q.draw=window.fieldKernels?.headgate?.('seed',!!record.headraceDrawn)??Number(record.headraceDrawn);
  this.turn=()=>turnQuarryHeadgate(q);
  this.step=dt=>updateHeadgate(q,dt);
  this.hostWalk=(x,z)=>canWalk(x,z);
  this.guestWalk=(x,z)=>guestWalkSolidsClear(()=>{throw Error('headgate fell through to generic box')},x,z);
 `,state);
 const clear=(x=0,z=0)=>{
  const actual=state.hostWalk(x,z);
  if(native)assert.equal(state.guestWalk(x,z),actual);
  return actual;
 };
 assert.equal(clear(),saved);
 if(saved)return costs;
 state.turn();
 assert.deepEqual(signals,['noise','missing']);
 state.record.liftCrank=true;
 state.turn();
 assert.equal(state.record.headraceDrawn,false);
 assert.deepEqual(signals,['noise','missing']);
 state.poseReady=true;
 state.turn();
 assert.equal(state.record.headraceDrawn,true);
 assert.deepEqual(signals,['noise','missing','wind','save','sound']);
 const trace=[];
 const step=(dt=.05)=>{
  state.step(dt);
  trace.push({draw:q.draw,clear:clear(),ribbon:q.sheets.map(sheet=>sheet.visible),
   wheel:q.waterwheel.rotation.z,board:q.board.position.y,diverted:q.diverted.visible});
 };
 for(let i=0;i<20;i++)step();
 assert.equal(clear(),false);
 assert.equal(clear(1,1),true);
 step();
 assert.equal(clear(),true);
 for(let i=0;i<6;i++)step();
 assert.equal(q.draw,1);
 state.turn();
 assert.equal(state.record.headraceDrawn,false);
 pos.x=pos.z=0;
 for(let i=0;i<12;i++)step();
 assert.equal(q.draw,.875);
 assert.equal(clear(),true);
 pos.x=pos.z=4;
 step();
 assert.equal(clear(),false);
 for(let i=0;i<25;i++)step();
 assert.equal(q.draw,0);
 state.turn();
 step(.017);
 state.turn();
 step(.031);
 assert.equal(q.draw,0);
 assert.equal(clear(),false);
 return {trace,costs};
}
const hostGate=headgateReplay(false),guestGate=headgateReplay(true);
for(const [i,host] of hostGate.trace.entries()){
 const guest=guestGate.trace[i];
 assert.ok(Math.abs(guest.draw-host.draw)<.000008);
 assert.ok(Math.abs(guest.board-host.board)<.000020);
 assert.ok(Math.abs(guest.wheel-host.wheel)<.000020);
 for(const [sheet,visible] of guest.ribbon.entries()){
  if(visible!==host.ribbon[sheet])assert.ok(Math.abs(host.draw-(1-sheet*.09))<.000008);
 }
 assert.equal(guest.clear,host.clear);
 if(guest.diverted!==host.diverted)assert.ok(Math.abs(host.draw-.12)<.000008);
}
headgateReplay(true,true);
assert.ok(guestGate.costs.step<=36);
assert.ok(guestGate.costs.command<=10);
assert.ok(guestGate.costs.blocks<=20);
console.log('FieldKernels: headgate reference parity, saved lift, crank rejection, passage and closure; peak instructions',
 guestGate.costs);

// Exercise the native narrow phase without the host game's collision tests.
// Equal-gap departure, inward steps and exact boundary contact are intentional.
const collisionCases = [
 ['solidBox', [.25,.75,.5,1], false],
 ['solidBox', [.5,.75,.5,1], true],
 ['solidEllipse', [.75,.75], true],
 ['solidEllipse', [.5,.75], false],
 ['solidEllipse', [1,0], true],
 ['actorCircle', [.25,.2,.2,.25], true],
 ['actorCircle', [.25,.2,.3,.25], false],
 ['actorCircle', [1,0,1.1,1], true],
 ['actorBox', [.25,.4,.25,.4,.5,1,.28,.2,.25], true],
 ['actorBox', [.25,.4,.25,.4,.5,1,.28,.3,.25], false],
 ['actorBox', [.25,.4,.2,.4,.5,1,.28,.2,.25], true],
 ['actorBox', [.25,.4,.3,.4,.5,1,.28,.3,.25], false],
 ['actorBox', [.5,1.28,.5,1.28,.5,1,.28,.5,.5], true]
];
for(const [operation,args,expected] of collisionCases){
 const budget={remaining:100000};
 cpu.dispatchBudget=budget;
 assert.equal(k.walk(cpu,operation,...args),expected,operation+': '+args);
 assert.ok(budget.remaining>99952 && budget.remaining<100000);
}
k.walk(cpu,'seed',10,20,0,0);
assert.equal(k.walk(cpu,'probe',0,.125),10.125);
assert.equal(k.walk(cpu,'solidBox',0,0,.5,.5),false);
assert.equal(k.walk(cpu,'solidEllipse',2,2),true);
assert.equal(k.walk(cpu,'accept',0),10);
assert.equal(k.walk(cpu,'probe',1,.125),20.125);
assert.equal(k.walk(cpu,'accept',1),20.125);

// An earlier walking cartridge keeps its probe and accept instructions at
// these ROM addresses. The station wrapper must still work with that image.
const earlierWalk = new FieldCPU(Uint8Array.from([
 ...k.program.slice(0,86*4),
 1,10,0,1, 2,1,10,1, 9,2,1,0, 2,0,0,2, 10,0,10,16, 0,0,0,0,
 1,10,0,1, 2,1,10,1, 9,0,10,16, 10,0,1,0, 0,0,0,0
]));
k.walk(earlierWalk,'seed',3,4,0,0);
assert.equal(k.walk(earlierWalk,'probe',0,.25),3.25);
assert.equal(k.walk(earlierWalk,'accept',0),3.25);
assert.equal(k.walk(earlierWalk,'probe',0,.25),3.5);

// The two-service cartridge predates walking and has a different RNG entry.
const originalKernel = Buffer.from(
 'AQMfAAMEAQAIBQQDDAUSAAEFBQABBhgABwUFBgMFAAUIBQUDAQYoAAwFDAABBhsADwcCBgMFBAcIBQUDDAUaAAIAAAcAAAAAAQZQAA8HAgYDBAABAwUEBwgFBQMMBRoAAwAABwAAAAAFAAEBAAAAAAEDEAABARkABwEBAwEEDWYFAQEEAQJuPAcCAgMBBF/zBQICBA8AAAECAAACAAAAAA==','base64');
const originalCPU=new FieldCPU(originalKernel);
assert.equal(k.random(originalCPU,0xfabc1234),lcg(0xfabc1234));
assert.ok(Math.abs(k.accelerate(originalCPU,5,7,.05)-6.35)<.000003);
const farHost=walkTrace(false,true),farGuest=walkTrace(true,true);
for(let i=185;i<farHost.length;i++){
 for(const key of ['x','z','yaw'])assert.ok(Math.abs(farHost[i][key]-farGuest[i][key])<.001);
}
