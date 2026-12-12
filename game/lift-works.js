'use strict';

// The two landings and the cage share a single XZ footprint only at their lips.
// All travel tests use the current cage height, including lunges and guard steps.
const liftTop=2.8, cageNear=2.10, cageFar=-1.38;
let liftRoom=null;
function onLiftDeck(x,z){return Math.abs(x)<=1.46&&z>=cageFar&&z<=cageNear}
// The works were fitted with one of three assemblies. Store the installed
// fitting independently of transit state so a return visit has the same plan.
function windingHousePlan(){
 if(!['pin','haul','balance'].includes(record.liftFitting)){
  const oldWorks=record.liftCrank||record.liftStair||record.liftWicket||record.liftCleared;
  record.liftFitting=oldWorks?'pin':['pin','haul','balance'][(record.seed>>>8)%3];
  saveBasin();
 }
 return record.liftFitting;
}
const galleryStairAngle=Math.atan2(liftTop,cageNear-cageFar);
function onGalleryStair(x,z){
 return liftRoom.stair.rotation.x>=galleryStairAngle-.01&&
  Math.abs(x-liftRoom.stairX)<.68&&z>=cageFar&&z<=cageNear;
}
function liftFloorHeight(x,z){
 if(onGalleryStair(x,z))return liftTop*(cageNear-z)/(cageNear-cageFar);
 if(onLiftDeck(x,z))return liftRoom.height;
 return z<cageFar?liftTop:0;
}
function liftFloorAllows(x,z){
 if(!liftRoom||Math.abs(x)>5.5||z< -9.1||z>8.1)return false;
 if(z>=cageFar&&z<=cageNear&&!onLiftDeck(x,z)&&!onGalleryStair(x,z))return false;
 if(Math.abs(x)<1.82&&liftRoom.wicket.position.y> -1.35&&z>2.45&&z<2.92)return false;
 // A caller on the upper landing can always summon the empty car. Mid-travel
 // the passenger cannot step through a three-foot height mismatch into the air.
 return Math.abs(liftFloorHeight(x,z)-hero.position.y)<.29;
}
function liftSocket(parent,x,y,z){
 const g=group(x,y,z,parent);
 box(0,0,0,.60,.60,.12,0x4c514b,g).rotation.z=Math.PI*.25;
 box(0,0,.082,.39,.39,.08,0xd6ac65,g);
 box(0,0,.134,.235,.235,.036,0x303631,g);
 box(-.235,.03,.10,.06,.09,.04,0xefdb97,g);
 return g;
}
function liftHandle(parent,x,y,z){
 const g=group(x,y,z,parent);
 box(0,0,.10,.17,.17,.34,0x79705a,g);
 box(.29,0,.29,.69,.15,.14,0xbc9253,g);
 box(.61,0,.49,.14,.14,.45,0x9f8058,g);
 box(.61,0,.65,.20,.20,.31,0x543f31,g);
 return g;
}
function liftWheel(parent,x,y,z,r,color){
 const g=group(x,y,z,parent);
 const ring=mesh(geo('freight-sheave',()=>new THREE.TorusGeometry(1,.12,4,12)),color,0,0,0,g);
 ring.scale.set(r,r,r);
 for(let i=0;i<3;i++)box(0,0,0,r*.16,2*r,.15,color,g).rotation.z=i*Math.PI/3;
 box(0,0,.05,.32,.32,.32,0xb6a174,g);
 return g;
}
function liftIronBeam(parent,x1,y1,x2,y2,z,width,ink){
 const dx=x2-x1,dy=y2-y1;
 const strut=box((x1+x2)/2,(y1+y2)/2,z,width,Math.hypot(dx,dy),width,ink,parent);
 strut.rotation.z=-Math.atan2(dx,dy);return strut;
}
function mountWindingHandle(handle,seconds){
 for(const key of ['gateLever','carLever','upperLever','lowerLever'])liftRoom[key].visible=false;
 handle.visible=true;liftRoom.turning=handle;liftRoom.turnLeft=seconds;
}
function takeLiftHandle(){
 if(record.liftCrank||liftRoom.shelf.position.y>.36)return;
 if(!beginHeroTool('take',-3.87,5.8,liftRoom.looseHandle))return;
 record.liftCrank=true;liftRoom.looseHandle.visible=false;
 saveBasin();slots();liftWorkSound('pickup');
 tell('Winding handle',2.2);
}
function windLiftWicket(){
 const r=liftRoom;
 if(!record.liftCrank){noise(.06,.04);tell('The square drive turns a finger’s width.',2.2);return}
 if(record.liftWicket)return;
 if(!beginHeroTool('wind',-1.82,3.00,r.gateLever))return;
 record.liftWicket=true;saveBasin();mountWindingHandle(r.gateLever,1);
 liftWorkSound('gate');
}
function windLiftCar(landing){
 const r=liftRoom;
 if(!record.liftCrank||Math.abs(r.height-r.goal)>.015)return;
 // Each station has a mechanical clutch. A player left on either floor can
 // recall the car, even after retreating or resetting an encounter.
 const goal=landing==='upper'?liftTop:landing==='lower'?0:r.goal>1?0:liftTop;
 if(Math.abs(r.height-goal)<.02){tone(113,.06,'triangle');return}
 const drive=landing==='upper'?r.upperLever:landing==='lower'?r.lowerLever:r.carLever;
 const point=drive.getWorldPosition(new THREE.Vector3());
 if(!beginHeroTool('wind',point.x,point.z,drive))return;
 r.goal=goal;
 record.liftCarUp=goal===liftTop;
 saveBasin();
 mountWindingHandle(drive,1.1);
 liftCreatureOnCrank();liftWorkSound('crank');
 if(audio)playFoley('windingRatchet',audio.currentTime+toolBeat.wind.reach,158,.28,.10);
}
function buildLiftMachinery(r){
 const galleryInk=0x827662,timber=0x78533c,frameIron=0x464e45;
 // The upper sill is visible from the entry. A broken axle has gouged the
 // face of the masonry; its mate is still in the bearing overhead.
 cutStone(0,1.18,-5.46,11.8,3.18,8.16,galleryInk,world,'monolith');
 box(0,liftTop-.058,-5.46,11.8,.116,8.16,0x918672);
 box(0,-.30,5.35,11.8,.60,6.50,0x817960);
 box(0,-2.44,.36,11.8,.36,3.58,0x343c35);
 for(const x of [-5.88,5.88]){
  cutStone(x,1.72,-.5,.46,4.9,18.6,0x8c8774,world,'monolith');
  box(x-Math.sign(x)*.255,2.38,-.5,.055,.11,18.4,0xb8a889);
 }
 cutStone(0,3.55,-9.7,11.8,2.05,.64,0x817d67,world,'monolith');
 // Daylight through the broken louvres, and a whitewash line at cage height.
 box(-2.8,4.06,-9.33,3.1,1.42,.12,0xb9b9a0);
 for(let i=0;i<5;i++)box(-4.00+i*.60,4.07,-9.21,.11,1.5,.15,0x5a5547).rotation.z=-.10;
 for(const x of [-3.85,2.85]){
  cutStone(x,-.22,.39,.94,3.50,2.36,0x696b58,world,'monolith');
  box(x,1.56,.38,1.02,.12,2.52,0xac9a79);
 }
 // A sailmaker's wooden pattern, oil tin and four rubbed hanger marks identify
 // this as a tool bench before its pickup becomes legible at arm's length.
 const bench=group(-3.87,0,5.8);
 for(const dx of [-.92,.92])box(dx,.39,0,.19,.78,.48,timber,bench);
 box(0,.84,0,2.32,.20,1.04,0x917859,bench);
 r.shelf=group(0,record.liftCrank?0:1.32,0,bench);
 box(0,1.43,-.46,2.25,1.10,.13,0x9f8664,r.shelf);
 for(const dx of [-.64,-.10,.44])box(dx,1.47,-.32,.085,.09,.29,0x45483e,r.shelf);
 box(.78,1.08,.05,.28,.29,.29,0x585c50,bench);
 for(const dx of [-1.05,1.05])box(dx,2.22,-.52,.15,3.12,.21,timber,bench);
 box(0,3.76,-.51,2.48,.17,.30,timber,bench);
 r.looseHandle=liftHandle(r.shelf,-.59,1.50,-.23);r.looseHandle.scale.setScalar(1.38);
 r.looseHandle.rotation.z=.29;r.looseHandle.visible=!record.liftCrank;
 r.toolWeight=box(.81,1.42,-.38,.31,.55,.34,0x636758,bench);
 r.treadle=group(-3.87,0,7.05);
 box(0,.08,0,1.83,.12,1.19,0x997a55,r.treadle);
 for(const x of [-.63,.63])box(x,.153,0,.12,.026,1.14,0x55584c,r.treadle);
 box(-3.87,.044,6.40,.15,.09,.72,0x595d4e);
 solid(-3.87,5.8,2.22,1.02);
 target(-3.85,6.70,()=>!record.liftCrank&&r.shelf.position.y<=.36?'E · Take winding handle':'',
  takeLiftHandle,1.46);

 const gate=group(0,0,2.66);
 // Outside the central gate the sill overhangs the drop. Broken rail sections
 // keep the shape legible without placing a visually solid wall in the camera.
 for(const [offset,width] of [[-3.70,3.74],[2.58,1.68]]){
  const x=offset*Math.sign(r.stairX);
  box(x,.81,0,width,.17,.21,timber,gate);
  for(const side of [-1,1])box(x+side*(width*.5-.12),.52,0,.20,1.05,.27,timber,gate);
  solid(x,2.66,width+.08,.22);
 }
 r.wicket=group(0,0,0,gate);
 for(const x of [-1.56,-.83,0,.83,1.56])box(x,.73,0,.105,1.53,.19,frameIron,r.wicket);
 for(const y of [.33,1.22])box(0,y,0,3.28,.13,.19,0x8d6650,r.wicket);
 r.wicket.position.y=record.liftWicket? -1.69:0;
 box(-1.82,.8,2.68,.48,1.68,.5,frameIron);
 liftSocket(world,-1.82,1.22,3.00);
 r.gateLever=liftHandle(world,-1.82,1.22,3.10);r.gateLever.visible=false;
 target(-1.79,3.38,()=>record.liftWicket?'':record.liftCrank?'E · Fit winding handle':'E · Try square drive',windLiftWicket,1.72);

 const car=r.car=group(0,r.height,.36);
 box(0,-.21,0,3.48,.40,3.55,0x53594b,car);
 for(let i=0;i<6;i++)box(0,-.016,-1.46+i*.579,3.36,.07,.56,i%3===1?0x9b825d:0x867355,car);
 for(const x of [-1.63,1.63]){
  box(x,.62,.01,.12,.10,3.05,timber,car);
  for(const z of [-1.40,1.40])box(x,.49,z,.13,1.04,.14,frameIron,car);
 }
 box(.96,.56,0,.29,1.12,.31,frameIron,car);
 liftSocket(car,.96,1.03,.21);
 r.carLever=liftHandle(car,.96,1.03,.33);r.carLever.visible=false;
 target(.65,.43,()=>onLiftDeck(hero.position.x,hero.position.z)&&Math.abs(r.goal-r.height)<.02?
  (r.goal>1?'E · Wind cage down':'E · Wind cage up'):'',()=>windLiftCar('car'),2.38);
 // Hall-call drives are separate from the platform drive, allowing retreat.
 liftSocket(world,-1.14,1.0,3.01);
 r.lowerLever=liftHandle(world,-1.14,1.0,3.1);r.lowerLever.visible=false;
 target(-1.1,2.97,()=>hero.position.z>=cageNear&&r.height>.02&&r.goal===liftTop?'E · Call cage down':'',
  ()=>windLiftCar('lower'),1.35);
 liftSocket(world,1.88,liftTop+1.0,-1.76);
 box(1.88,liftTop+.51,-1.96,.33,1.03,.33,frameIron);
 r.upperLever=liftHandle(world,1.88,liftTop+1.0,-1.63);r.upperLever.visible=false;
 target(1.83,-2.1,()=>hero.position.z<cageFar&&r.height<liftTop-.02&&r.goal===0?'E · Call cage up':'',
  ()=>windLiftCar('upper'),1.75);
 for(const x of [-2.34,2.34]){
  box(x,2.12,.22,.24,7.75,.31,timber);
  liftIronBeam(world,x,4.52,x-Math.sign(x)*1.38,5.76,.22,.22,frameIron);
 }
 box(0,5.88,.22,5.44,.32,.42,0x594635);
 r.sheave=liftWheel(world,-1.53,5.44,.42,.63,0xa3764b);
 r.rope=box(-1.53,3.08,.39,.074,4.7,.076,0x474639);
 r.balance=group(-2.85,3.7,.39);
 for(let i=0;i<3;i++)cutStone(0,i*.27,0,.65,.25,.62,0x6d7268,r.balance,'monolith');
 // This plank stair is hinged to the high landing. Its white-painted heel
 // can be seen from the entry hall well before the player can reach the pin.
 const span=Math.hypot(cageNear-cageFar,liftTop);
 r.stair=group(r.stairX,liftTop,cageFar);
 r.stair.rotation.x=liftStairGoal(r);
 for(const side of [-1,1])box(side*.65,-.12,span*.5,.13,.26,span,0x57513e,r.stair);
 for(let i=0;i<11;i++){
  const z=(i+.5)*span/11;
  box(0,-.037,z,1.48,.085,span/11-.022,i===10?0xc0af8e:i%3?0x86765a:0x958569,r.stair);
  if(i%2===0)box(0,.03,z,1.38,.075,.10,0x655e49,r.stair);
 }
 // On the haul installation an endless chain puts the release within
 // reach of the lower landing. The older pin is reachable only from above.
 const haul=r.fitting==='haul',side=Math.sign(r.stairX);
 const pinX=side*5.21,pinZ=haul?cageNear+.8:cageFar-.32;
 const pin=group(pinX,haul?.62:liftTop+.55,pinZ);
 box(0,0,0,.17,1.12,.21,frameIron,pin);
 r.pin=box(-.11,.27,.09,.53,.12,.15,0xd2ab72,pin);
 r.pin.visible=!record.liftStair;
 if(haul){
  for(const x of [-.12,.12])box(pinX+x,2.23,pinZ,.055,3.4,.055,frameIron);
  liftWheel(world,pinX,3.96,pinZ,.23,0xa0855f);
 }else if(r.fitting==='balance'){
  r.stairReel=liftWheel(world,r.stairX,4.54,cageFar,.42,0xb19b6c);
  liftIronBeam(world,-2.85,5.20,r.stairX,4.54,cageFar,.075,frameIron);
 }
 target(side*4.77,haul?pinZ+.22:-2.26,()=>!record.liftStair&&
  (haul?hero.position.z>=cageNear:hero.position.z<cageFar)?
  (haul?'E · Haul down the steps':r.fitting==='balance'?'E · Latch stair down':'E · Draw stair pin'):'',()=>{
  if(record.liftStair)return;
  record.liftStair=true;r.pin.visible=false;saveBasin();
  tone(293,.09,'triangle');noise(.18,.034);
 },1.46);
 // A side door through the gallery becomes a fast return once the line is free.
 const hatch=group(4.10,liftTop,-9.20);
 box(0,1.14,0,1.85,2.28,.28,0x323d37,hatch);
 r.exitGrille=group(0,0,.19,hatch);
 for(const x of [-.68,-.23,.23,.68])box(x,1.1,0,.09,2.13,.12,frameIron,r.exitGrille);
 box(0,1.10,0,1.65,.14,.19,0x79644e,r.exitGrille);
 r.exitGrille.position.y=r.cleared?2.33:0;
 target(4.10,-8.48,()=>r.cleared?'E · Out to the brake yard':'E · Try gallery gate',()=>{
  if(r.cleared)leaveLiftHouse();else{noise(.10,.04);tone(174,.13,'triangle')}
 },1.62);
 // Entry sits in the side wall to avoid putting scenery between the camera and hero.
 box(5.58,1.18,6.40,.18,2.37,1.76,0x343c33);
 box(5.48,2.42,6.40,.32,.23,2.05,0xab9c7c);
 target(4.82,6.42,'E · Back to the yard',leaveLiftHouse,1.60);
}
function parkOutdoorWorld(stage,area,sky){
 closeYardTalk();
 const outside={world,obstacles,targets,flames,sky:scene.background,fog:scene.fog,area:$('area').textContent};
 scene.remove(world);world=new THREE.Group();scene.add(world);world.add(hero);
 phase=stage;obstacles=[];targets=[];flames=[];action=null;
 keys.clear();locomotion.actor=null;resetOrbit();resetCombat();resetHeroTool();
 $('area').textContent=area;$('hint').hidden=true;$('notice').textContent='';messageTime=0;
 scene.background=new THREE.Color(sky);scene.fog=new THREE.FogExp2(sky,.026);
 return outside;
}
function resumeOutdoorWorld(previous,spawn){
 const room=world;
 world=previous.world;world.add(hero);scene.remove(room);scene.add(world);
 obstacles=previous.obstacles;targets=previous.targets;flames=previous.flames;
 scene.background=previous.sky;scene.fog=previous.fog;phase='desert';
 keys.clear();action=null;locomotion.actor=null;resetOrbit();resetCombat();resetHeroTool();
 hero.position.set(spawn.x,sandHeight(spawn.x,spawn.z),spawn.z);
 hero.rotation.y=viewAngle=spawn.yaw;
 fieldCamera.actor=null;$('area').textContent=previous.area;
 $('hint').hidden=true;$('notice').textContent='';messageTime=0;
 updateFerry(0);fieldView(0);
}
function advanceAwayFerry(dt){
 if(ferry?.memory.met)advanceFerryClock(ferry.memory,dt);
}
function enterLiftHouse(){
 if(phase!=='desert'||ferry?.passenger)return;
 const outside=parkOutdoorWorld('lift','The winding house',0x303530);
 const fitting=windingHousePlan();
 liftRoom=/** @type {{outside: typeof outside, fitting: typeof fitting, stairX: number, height: number, goal: number, cleared: boolean, turnLeft: number, turning: unknown, treadleDown: boolean, focus: THREE.Vector3, cameraAim: THREE.Vector3, shadow?: ReturnType<typeof rock>}} */ ({outside,fitting,stairX:fitting==='haul'?-4.33:4.33,
  height:0,goal:0,cleared:!!record.liftCleared,turnLeft:0,
  turning:null,treadleDown:false,focus:new THREE.Vector3(),cameraAim:new THREE.Vector3()});
 viewAngle=0;
 lights(0xcbccc0,1.32);
 buildLiftMachinery(liftRoom);buildWindingHouseArt(liftRoom);
 const shadow=rock(0,0,0,.46,.015,.28,0x555345);
 liftRoom.shadow=shadow;
 buildLiftCreature();liftCheckpoint();
 liftRoom.focus.copy(hero.position);liftCamera(0);
}
function liftCheckpoint(){
 const r=liftRoom;
 const up=record.liftCarUp??(r.fitting==='haul');
 r.height=r.goal=up?liftTop:0;r.car.position.y=r.height;r.turnLeft=0;
 r.stair.rotation.x=liftStairGoal(r);
 hero.position.set(3.75,0,6.38);hero.rotation.y=viewAngle=0;
 keys.clear();locomotion.actor=null;resetCombat();resetHeroTool();
 if(r.turning)r.turning.visible=false;
 r.turning=null;
 r.focus.copy(hero.position);
}
function liftStairGoal(r){
 if(record.liftStair)return galleryStairAngle;
 if(r.fitting==='balance'){
  if(r.height>=liftTop)return galleryStairAngle;
  return -1.32+(galleryStairAngle+1.32)*r.height/liftTop;
 }
 return -1.32;
}
function tickLiftHouse(dt){
 const r=liftRoom;
 advanceAwayFerry(dt);
 const p=hero.position;
 const footOnPlate=Math.abs(p.x+3.87)<1.11&&Math.abs(p.z-7.05)<.83;
 r.treadle.rotation.x=footOnPlate?.025:-.105;
 const shelfGoal=record.liftCrank||footOnPlate?0:1.32;
 r.shelf.position.y+=Math.sign(shelfGoal-r.shelf.position.y)*Math.min(Math.abs(shelfGoal-r.shelf.position.y),dt*1.7);
 r.toolWeight.position.y=2.63-r.shelf.position.y;
 if(!record.liftCrank&&footOnPlate!==r.treadleDown){tone(footOnPlate?119:167,.09,'triangle');r.treadleDown=footOnPlate}
 const before=r.height;
 r.height+=Math.sign(r.goal-r.height)*Math.min(Math.abs(r.goal-r.height),dt*1.36);
 r.car.position.y=r.height;
 const stairGoal=liftStairGoal(r),angle=r.stair.rotation.x;
 if(angle!==stairGoal){
  r.stair.rotation.x=angle+Math.sign(stairGoal-angle)*Math.min(dt*2.2,Math.abs(stairGoal-angle));
  if(r.stair.rotation.x===galleryStairAngle)noise(.18,.065);
 }
 if(r.stairReel)r.stairReel.rotation.z=r.height/.42;
 r.balance.position.y=3.74-r.height*.88;
 const ropeHeight=5.50-r.height;
 r.rope.position.y=(5.5+r.height)*.5;r.rope.scale.y=ropeHeight;
 r.sheave.rotation.z=-r.height/.64;
 if(before!==r.height&&r.height===r.goal)liftWorkSound('arrival');
 if(r.turnLeft>0){
  r.turnLeft=Math.max(0,r.turnLeft-dt);
  if(!r.turnLeft){r.turning.visible=false;r.turning.rotation.z=0;r.turning=null}
 }
 if(record.liftWicket)r.wicket.position.y=Math.max(-1.69,r.wicket.position.y-dt*1.62);
 if(r.cleared)r.exitGrille.position.y=Math.min(2.33,r.exitGrille.position.y+dt*1.92);
 hero.position.y=liftFloorHeight(hero.position.x,hero.position.z);
 tickLiftCreature(dt);
 r.shadow.position.copy(hero.position);r.shadow.position.y+=.022;
}
function completeLiftWorks(){
 if(liftRoom.cleared)return;
 liftRoom.cleared=record.liftCleared=true;
 saveBasin();liftWorkSound('clear');
 // The cage and the settlement share the same brake line. The sound runs out
 // along the wall ahead of the rack gate rising on the upper floor.
 tell('A bell answers outside.',2.4);
}
function leaveLiftHouse(){
 if(phase!=='lift')return;
 const outside=liftRoom.outside,spawn=inlandDoorSpawn();
 liftRoom=null;liftCreature=null;
 resumeOutdoorWorld(outside,spawn);
 // From the gallery hatch the brass brake wheel and the tally shelter should
 // both be visible, with room behind the player for the field camera.
 if(record.liftCleared)tell('Brake yard',1.8);
}
function liftCamera(dt){
 const r=liftRoom,p=hero.position;
 const opponent=guardCameraTarget();
 const aim=r.cameraAim.copy(p);
 if(opponent&&Math.abs(opponent.y-p.y)<1.1){
  aim.x+=(opponent.x-p.x)*.40;aim.z+=(opponent.z-p.z)*.34;
 }
 r.focus.lerp(aim,dt>0?1-Math.exp(-dt*7.8):1);
 const f=r.focus;
 // The camera travels with the cage. At the upper landing it pulls back so
 // both the animal's shoulder and the open cage remain in the same picture.
 const up=THREE.MathUtils.smoothstep(f.y,0,liftTop);
 camera.position.set(f.x*(.61-up*.16),f.y+4.65+up*2.05,f.z+6.6+up*1.55);
 camera.lookAt(f.x*.81,f.y+.78,f.z-1.18);
}
