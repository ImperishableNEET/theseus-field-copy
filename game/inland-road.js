'use strict';

const inlandLift = {x:8,z:8};
const inlandDispatchRoute = [[11.7,11.8],[16,11.8],[24,8.8],[32.5,3.2],[39,1],[43.4,1],[49,1],[56.4,1]];
const inlandShutterStop=5;
let inlandRoad = null;

function inlandDoorSpawn(){
 return {x:inlandLift.x-.4,z:inlandLift.z+3.9,yaw:0};
}

function buildInlandRoad(){
 if(inlandRoad?.parent===world)return;
 if(record.liftFreightDelivered&&(!record.liftFreightReleased||!record.liftFreightReachedShutter)){
  record.liftFreightReleased=true;
  record.liftFreightReachedShutter=true;
  saveBasin();
 }
 const parent=world;
 const root=group();
 const iron=0x504f48,wood=0x695444,stone=0x9c8669,brass=0xb49053;
 const local=(x,z,offset=0)=>group(x,sandHeight(x,z)+offset,z,root);
 const lift=local(inlandLift.x,inlandLift.z);
 const liftPart=(x,y,z,w,h,d,color)=>box(x,y,z,w,h,d,color,lift);

 // A tall frame and an exposed brake wheel mark the work yard above the oasis bank.
 liftPart(0,.00,0,7.2,.68,4.75,stone);
 liftPart(0,1.48,0,6.55,3.67,4.15,0x796452);
 liftPart(0,1.35,2.11,1.48,2.68,.12,0x333a34);
 liftPart(0,.13,2.63,1.86,.23,1.2,0xab9070);
 liftPart(0,.84,2.19,1.49,.1,.035,iron);
 for(const side of [-1,1]){
  liftPart(side*.84,1.38,2.23,.17,2.77,.19,wood);
  liftPart(side*2.75,2.92,.04,.46,8.5,.51,0x565249);
  liftPart(side*2.75,3.95,.04,.84,.27,.79,brass);
  liftPart(side*2.75,6.95,0,.72,.21,.68,0x413c34);
  const roof=liftPart(side*1.74,3.72,0,3.91,.28,5.15,side<0?0x9c693f:0x825137);
  roof.rotation.z=side*-.29;
  const brace=liftPart(side*1.92,5.48,.13,.31,4.0,.27,wood);
  brace.rotation.z=side*-.49;
 }
 liftPart(0,7.12,0,6.79,.42,.65,iron);
 liftPart(0,4.36,0,.21,.25,5.38,0x543e34);
 liftPart(0,6.06,2.78,3.68,.51,.13,0xe0be83);
 for(const x of [-1.4,-.98,-.57]){
  const mark=liftPart(x,6.06,2.87,.27,.13,.035,0x963c2d);
  mark.rotation.z=.25;
 }
 for(const x of [.44,.8,1.16])liftPart(x,6.06,2.87,.16,.14,.035,0x4f493c);
 const brake=group(2.57,4.58,2.65,lift);
 mesh(geo('inland brake rim',()=>new THREE.TorusGeometry(1.01,.12,6,14)),0xae442c,0,0,0,brake);
 mesh(geo('inland brake hub',()=>new THREE.CylinderGeometry(.19,.19,.22,10)),iron,0,0,.06,brake).rotation.x=Math.PI/2;
 for(let spoke=0;spoke<4;spoke++){
  const angle=spoke*Math.PI/4;
  box(0,0,0,.105,1.91,.12,0x9a402b,brake).rotation.z=angle;
 }
 liftPart(2.57,3.34,2.61,.15,2.34,.17,iron);
 solid(inlandLift.x,inlandLift.z,6.55,4.15);
 for(const x of [-.86,.86])liftPart(x,2.71,2.22,.18,.19,.19,brass);
 liftPart(0,2.77,2.23,1.92,.19,.25,wood);
 target(inlandLift.x-.4,inlandLift.z+3.35,'E · Enter the freight lift',()=>enterLiftHouse(),1.85);

 function shelter(x,z,width,tint){
  const stand=local(x,z);
  for(const dx of [-width/2,width/2])for(const dz of [-1.17,1.17]){
   box(dx,1,dz,.14,2.12,.15,wood,stand);
   solid(x+dx,z+dz,.14,.15);
  }
  box(0,1.02,-1.02,width,.29,.46,wood,stand);
  for(let i=0;i<7;i++){
   const strip=box((i-3)*width/6,2.18,0,width/6+.085,.095,2.86,i%3===0?0xb09461:tint,stand);
   strip.rotation.x=-.16;
  }
  return stand;
 }

 function worker(x,z,yaw,coat,skin,hat,job){
  const figure=local(x,z);
  figure.rotation.y=yaw;
  const rig=buildFreightWorker(figure,coat,skin,hat,job);
  return {figure,legs:rig.legs,body:solid(x,z,.42,.37,yaw)};
 }

 const tally=shelter(2.55,11.5,2.4,0x85734e);
 box(-.53,1.22,-.67,.42,.11,.50,0xd5bd8a,tally).rotation.y=.25;
 box(.57,1.29,-.63,.48,.31,.53,0x8c5136,tally);
 worker(2.3,12.1,.39,0x687458,0xa87a5c,0x463e33,'foreman');
 target(2.3,12.1,'E · Speak to Asa, lift keeper',()=>{
  liftWorkSound('keeper');
  const at={x:2.3,z:12.1};
  if(record.liftFreightDelivered)talkAt('Asa',at,'One load, signed and received.','I can close this book now.');
  else if(record.liftFreightReleased)talkAt('Asa',at,'Listen for her back wheel. You can tell where she is from here.');
  else if(record.liftCleared)talkAt('Asa',at,'Feel that? The line’s stopped jumping.','I signed for it. One stroke on the little bell and Edda can take her cart.');
  else talkAt('Asa',at,'Look at my fourth finger. Still won’t bend.','That shell up on the gallery did it. I won’t send Edda under the cage till it’s clear.');

 },1.8);
 const dispatchStand=local(4.65,12.19);
 const dispatchBell=group(0,1.94,0,dispatchStand);
 const dispatchRope=group(0,1.93,.07,dispatchStand);
 box(.26,.94,0,.15,2.24,.19,wood,dispatchStand);
 box(.02,2.08,0,.65,.12,.19,wood,dispatchStand);
 cone(0,0,0,.205,.24,brass,10,dispatchBell);
 box(0,-.14,0,.074,.18,.072,iron,dispatchBell);
 box(0,-.48,0,.031,.76,.031,0xc0a77b,dispatchRope);
 box(0,-.88,0,.093,.16,.071,0x9e4c34,dispatchRope);
 solid(4.91,12.19,.19,.2);
 target(4.65,12.56,()=>record.liftCleared&&!record.liftFreightReleased?'E · Ring the release bell':'E · Examine the release bell',()=>{
  if(!record.liftCleared){
   tell('Asa keeps the bell quiet until the lift is clear.',4);
   return;
  }
  if(record.liftFreightReleased){
   tell('The freight has already been released.',4);
   return;
  }
  record.liftFreightReleased=true;
  inlandRoad.bellTime=1.8;
  saveBasin();
  liftWorkSound('keeper');
  tone(574,.48,'triangle');
  tell('Asa — There. Edda heard you.',4);
 },1.32);
 target(1.85,11.28,'E · Read the freight tally',()=>{
  tell(record.liftFreightReleased?'Dispatched: two sacks of meal and one tin of lamp oil.':'Held: two sacks of meal and one tin of lamp oil.',5);
 },1.02);

 const waitingCanopy=shelter(15.5,14.8,2.8,0xa27447);
 const carrier=worker(15.2,13.75,-.63,0x8b503e,0x8e5f48,0x917849,'receiver');
 target(15.2,13.75,'E · Speak to Edda, carrier',()=>{
  liftWorkSound('carrier');
  const at=carrier.target;
  if(record.liftFreightDelivered)talkAt('Edda',at,'Six bowls. Neri counts them twice and forgets his own.');
  else if(record.liftFreightReachedShutter&&!record.liftRoadGate)talkAt('Edda',at,'My shoulders fit. The back axle doesn’t.');
  else if(record.liftFreightReleased)talkAt('Edda',at,'Mind the back wheel. It throws gravel on the bends.');
  else talkAt('Edda',at,'Asa has to sign for the load. I have to get it downroad.','Two sacks of meal. You’d think we were shipping eggs.');

 },1.95);
 carrier.target=targets.at(-1);

 const route=[];
 let distance=0;
 for(let index=0;index<inlandDispatchRoute.length;index++){
  const [x,z]=inlandDispatchRoute[index];
  if(index)distance+=Math.hypot(x-route[index-1].x,z-route[index-1].z);
  route.push({x,z,distance});
 }
 const shutterDistance=route[inlandShutterStop].distance;
 function roadPoint(at){
  const next=route.findIndex(node=>node.distance>at);
  const index=next<0?route.length-1:Math.max(1,next);
  const start=route[index-1],end=route[index];
  const t=THREE.MathUtils.clamp((at-start.distance)/(end.distance-start.distance),0,1);
  return {
   x:THREE.MathUtils.lerp(start.x,end.x,t),
   z:THREE.MathUtils.lerp(start.z,end.z,t),
   yaw:Math.atan2(end.x-start.x,end.z-start.z)
  };
 }
 for(const offset of [-.83,.83]){
  const vertices=[],indices=[],samples=Math.ceil(distance/.69);
  for(let i=0;i<=samples;i++){
   const p=roadPoint(distance*i/samples),spread=.17+.04*Math.sin(i*.89);
   for(const side of [-1,1]){
    const across=offset+side*spread;
    const x=p.x+across*Math.cos(p.yaw),z=p.z-across*Math.sin(p.yaw);
    vertices.push(x,sandHeight(x,z)+.028,z);
   }
   if(i){const j=2*i;indices.push(j-2,j-1,j,j-1,j+1,j);}
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const track=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({
   color:0x927853,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1
  }));
  track.userData.temporary=true;
  root.add(track);
 }
 const freightPosts=[];
 for(const [x,z] of [[19.6,9.85],[29,4.74],[35.8,1.06],[40,-.55],[50,-.65],[54,-.69]]){
  const marker=local(x,z);freightPosts.push({group:marker,height:.61,radius:.79});
  box(0,.56,0,.14,1.28,.16,wood,marker);
  box(0,.94,-.01,.20,.24,.22,0xb15b38,marker);
  box(0,1.08,-.016,.19,.07,.225,0xc9b18a,marker);
 }

 const gate=local(46.3,1);
 gate.rotation.y=-Math.PI/2;
 const gatePart=(x,y,z,w,h,d,color)=>box(x,y,z,w,h,d,color,gate);
 for(const side of [-1,1]){
  gatePart(side*1.61,1.12,0,.31,3.04,.33,stone);
  gatePart(side*1.61,2.73,0,.48,.22,.46,brass);
  solid(46.3,1+side*1.61,.33,.31);
 }
 gatePart(0,2.52,0,3.5,.24,.28,wood);
 const shutter=group(0,0,0,gate);
 for(let i=0;i<9;i++)box((i-4)*.32,.98,0,.25,1.93,.11,i%3===0?0x806749:wood,shutter);
 for(const y of [.38,1.57])box(0,y,.075,2.81,.12,.12,iron,shutter);
 const gateBody=record.liftRoadGate?null:solid(46.3,1,.21,2.9);
 gatePart(1.91,.69,.15,.46,1.48,.53,stone);
 const socket=liftSocket(gate,1.91,1.05,.43);
 const mounted=liftHandle(gate,1.91,1.05,.48);
 mounted.visible=!!record.liftRoadGate;
 socket.visible=!record.liftRoadGate;
 target(45.1,2.85,()=>record.liftRoadGate?'E · Inspect the road gate':'E · Fit the crank to the road gate',()=>{
  if(record.liftRoadGate){
   tell('The road gate is open. The crank is back in your kit.',4);
   return;
  }
  if(!record.liftCrank){
   tell('The socket has a square drive. A removable crank would fit it.',5);
   return;
  }
  const hub=mounted.getWorldPosition(new THREE.Vector3());
  if(!beginHeroTool('wind',hub.x,hub.z,mounted))return;
  record.liftRoadGate=true;
  saveBasin();
  liftWorkSound('gate');
  tell('The shutter lifts. You pull the crank free again.',5);
 },1.82);

 const shed=shelter(56.7,4.35,4.65,0xa47d47);
 box(0,.27,-.32,4.55,.32,1.23,wood,shed);
 for(let slat=0;slat<8;slat++)box((slat-3.5)*.55,.43,-.32,.52,.07,1.26,slat%2?0x826548:0x967653,shed);
 for(const x of [-1.56,1.54])box(x,1.35,1.2,.82,1.05,.07,0x7e6248,shed);
 const lamp=group(1.71,1.56,-.84,shed);
 box(0,.36,0,.035,.36,.038,iron,lamp);
 box(0,.18,0,.24,.065,.24,iron,lamp);
 box(0,-.12,0,.23,.07,.24,iron,lamp);
 box(0,.02,0,.146,.22,.155,0x6e634d,lamp);
 for(const x of [-.104,.104])for(const z of [-.104,.104])box(x,.036,z,.03,.23,.03,iron,lamp);
 const lampFlame=new THREE.Mesh(geo('freight close lamp flame',()=>new THREE.OctahedronGeometry(.105)),freightCloseLamp);
 lampFlame.scale.set(.77,1.16,.82);lampFlame.position.y=.02;lamp.add(lampFlame);
 const lampLight=new THREE.PointLight(0xffb867,1.7,4);lampLight.position.z=-.26;lamp.add(lampLight);
 target(57.8,3.64,'E · Check the receiving shed',()=>tell(record.liftFreightDelivered
  ? 'Meal on the rack, oil in the lamp.'
  : 'A clean shelf for the meal sacks. The hanging lamp is cold.',4),1.58);

 const cart=group(0,0,0,root),wheels=[],cargo=[];
 const cartPart=(x,y,z,w,h,d,color)=>box(x,y,z,w,h,d,color,cart);
 cartPart(0,.76,0,1.75,.2,2.62,wood);
 for(const x of [-.83,.83]){
  cartPart(x,1.03,0,.16,.38,2.62,0x8c6340);
  cartPart(x,.76,-.12,.10,.095,2.55,iron);
 }
 for(const z of [-1.22,1.22])cartPart(0,.99,z,1.57,.28,.11,wood);
 for(const x of [-.57,.57])cartPart(x,.68,1.71,.12,.10,.91,wood);
 for(const x of [-1,1])for(const z of [-.84,.84]){
  const wheel=group(x,.49,z,cart);
  const rim=mesh(geo('inland freight rim',()=>new THREE.TorusGeometry(.417,.064,5,10)),iron,0,0,0,wheel);
  rim.rotation.y=Math.PI/2;
  for(let i=0;i<3;i++)box(0,0,0,.095,.81,.063,0xa17c4d,wheel).rotation.x=i*Math.PI/3;
  box(0,0,0,.19,.16,.16,brass,wheel);
  wheels.push(wheel);
 }
 function loadCargo(x,y,z,shelfX,shelfY,shelfZ){
  const loaded=group(x,y,z,cart);
  const placed=group(0,0,0,root);
  const destination=shed.localToWorld(new THREE.Vector3(shelfX,shelfY,shelfZ));
  cargo.push({loaded,placed,destination});
  return loaded;
 }
 for(const [x,z,yaw,shelfX] of [[-.41,.37,.16,-1.22],[.40,.43,-.21,-.32]]){
  const sack=loadCargo(x,1.14,z,shelfX,.79,-.3);
  rock(0,0,0,.43,.38,.62,0xc5aa77,sack).rotation.y=yaw;
  box(0,.27,0,.18,.08,.10,0x87734f,sack);
 }
 const tin=loadCargo(.16,1.15,-.63,.9,.75,-.3);
 box(0,0,0,.59,.59,.55,0x4f6960,tin);
 box(0,.33,0,.62,.08,.59,iron,tin);
 box(0,.19,.293,.3,.16,.032,0xd9bd79,tin);
 for(const z of [-.21,.21])box(0,.305,z,.72,.049,.047,0x9a855a,tin);
 for(const item of cargo)for(const part of item.loaded.children)item.placed.add(part.clone());
 const chocks=local(12.16,11.8);
 for(const z of [-1,1])box(0,.15,z,.43,.21,.31,wood,chocks).rotation.z=-.33;
 const cartBody=solid(11.7,11.8,1.72,2.6);
 target(11.7,11.8,'E · Check the freight',()=>tell(
  record.liftFreightDelivered?'An empty cart. The load is in the shed.'
   : record.liftFreightReachedShutter&&!record.liftRoadGate?'The shutter bars the loaded cart.'
    : record.liftFreightReleased?'Two sacks of meal and a tin of oil for the shed.'
     :'The wheels are chocked until Asa’s release bell.',5),2.05);
 const cartTarget=targets.at(-1);
 const detail=buildFreightDistrictDetail(root,lift,shed,[
  {group:tally,height:1.1,radius:2.27},{group:dispatchStand,height:1.1,radius:1.38},
  {group:waitingCanopy,height:1.1,radius:2.38},...freightPosts
 ]);
 const stored=Number.isFinite(record.liftRollingPaces)?record.liftRollingPaces:0;
 const restored=record.liftFreightReleased?THREE.MathUtils.clamp(stored,0,record.liftRoadGate?distance:shutterDistance):0;
 inlandRoad={parent,detail,brake,cart,wheels,cartBody,cartTarget,carrier,shutter,socket,mounted,roadPoint,
  endDistance:distance,shutterDistance,distance:record.liftRoadGate||record.liftFreightDelivered?distance:shutterDistance,
  travel:record.liftFreightDelivered?distance:Math.max(restored,record.liftFreightReachedShutter?shutterDistance:0),
  departure:restored>0||record.liftFreightReachedShutter?3.1:0,gateMotion:record.liftRoadGate?1:0,gateBody,
  dispatchBell,dispatchRope,bellTime:0,chocks,cargo,unload:record.liftFreightDelivered?2.4:0,lampFlame,lampLight,
  unloadOrigin:new THREE.Vector3()};
 updateInlandRoad(0);
}

function updateInlandRoad(dt){
 const road=inlandRoad;
 if(!road||road.parent!==world||phase!=='desert')return;
 if(record.liftRoadGate){
  road.gateMotion=Math.min(1,road.gateMotion+dt*.92);
  road.mounted.visible=road.gateMotion<1;

  road.socket.visible=true;
  if(road.gateBody&&road.gateMotion>=.91){
   const index=obstacles.indexOf(road.gateBody);
   if(index>=0)obstacles.splice(index,1);
   road.gateBody=null;
  }
 }
 road.shutter.position.y=1.97*THREE.MathUtils.smoothstep(road.gateMotion,0,1);
 road.bellTime=Math.max(0,road.bellTime-dt);
 road.dispatchBell.rotation.z=Math.sin((1.8-road.bellTime)*15)*road.bellTime*.26;
 road.dispatchRope.rotation.z=road.dispatchBell.rotation.z*.44;
 road.rolling=false;road.pace=0;
 if(record.liftFreightReleased&&!record.liftFreightDelivered){
  road.departure+=dt;
  if(road.gateMotion>=.94)road.distance=road.endDistance;
  if(road.departure>1.9&&road.travel<road.distance){
   const start=1.1+2.8*THREE.MathUtils.smoothstep(road.departure,1.9,3.1);
   const brake=.70+3.2*THREE.MathUtils.smoothstep(road.distance-road.travel,0,3.8);
   const next=Math.min(road.distance,road.travel+Math.min(start,brake)*dt);
   if(dt>0&&yardTalk?.name!=='Edda'&&freightStepClear(road,next)){
    if(!road.travel)liftWorkSound('departure');
    road.pace=(next-road.travel)/dt;road.travel=next;road.rolling=true;
    if(Math.floor(next/8)>Math.floor((record.liftRollingPaces||0)/8))saveFreightTravel();
   }
  }
  if(!record.liftFreightReachedShutter&&road.travel>=road.shutterDistance){
   record.liftFreightReachedShutter=true;
   saveBasin();
  }
  if(road.travel>=road.endDistance){
   road.unload=Math.min(2.4,road.unload+dt);
   if(road.unload>=2.4){
    record.liftFreightDelivered=true;delete record.liftRollingPaces;
    liftWorkSound('carrier');
    saveBasin();
   }
  }
 }
 if(road.lastTravel!==road.travel){
  const at=road.roadPoint(road.travel);
  const dx=Math.sin(at.yaw),dz=Math.cos(at.yaw);
  const front=sandHeight(at.x+dx*.84,at.z+dz*.84);
  const rear=sandHeight(at.x-dx*.84,at.z-dz*.84);
  road.cart.position.set(at.x,(front+rear)/2,at.z);
  road.cart.rotation.set(-Math.atan2(front-rear,1.68),at.yaw,0,'YXZ');
  Object.assign(road.cartBody,{x:at.x,z:at.z,cos:dz,sin:dx});
  Object.assign(road.cartTarget,{x:at.x-dz*1.28,z:at.z+dx*1.28});
  for(const wheel of road.wheels)wheel.rotation.x=road.travel/.48;
  placeInlandCarrier(road,at);
  road.lastTravel=road.travel;
 }
 if(road.lastUnload!==road.unload){
  for(const [index,item] of road.cargo.entries()){
   const progress=THREE.MathUtils.smoothstep(road.unload-index*.62,.09,.73);
   item.loaded.visible=progress===0;
   item.placed.visible=progress>0;
   if(progress>0){
    item.loaded.getWorldPosition(road.unloadOrigin);
    item.placed.position.copy(road.unloadOrigin).lerp(item.destination,progress);
    item.placed.position.y+=.48*Math.sin(progress*Math.PI);
   }
  }
  if(road.unload>0)placeInlandCarrier(road,road.roadPoint(road.travel));
  road.lastUnload=road.unload;
 }
 road.chocks.visible=road.travel===0;
 road.brake.rotation.z=-.58*THREE.MathUtils.smoothstep(road.departure,0,1.6);
 road.lampFlame.visible=road.lampLight.visible=!!record.liftFreightDelivered;
 if(road.lampFlame.visible)road.lampFlame.scale.y=1.11+.095*Math.sin(elapsed*16.3)+.049*Math.sin(elapsed*6.4);
 updateFreightDistrictDetail(road.detail,dt,road.lampFlame.visible);
 animateFreightPeople(road,dt);
}

function inlandCarrierPose(road,at,travel){
 const join=THREE.MathUtils.smoothstep(travel,0,4);
 const through=1-THREE.MathUtils.smoothstep(Math.abs(at.x-48),1.8,4.6);
 const ahead=-1.66;
 const side=THREE.MathUtils.lerp(1.56,.61,through);
 const dx=Math.sin(at.yaw),dz=Math.cos(at.yaw);
 const approach=THREE.MathUtils.smoothstep(road.unload,0,1.4);
 const x=THREE.MathUtils.lerp(THREE.MathUtils.lerp(15.2,at.x+dx*ahead-dz*side,join),55.55,approach);
 const z=THREE.MathUtils.lerp(THREE.MathUtils.lerp(13.75,at.z+dz*ahead+dx*side,join),3.08,approach);
 const yaw=THREE.MathUtils.lerp(at.yaw,0,approach);
 return {x,z,yaw};
}
function freightStepClear(road,next){
 const at=road.roadPoint(next),was=road.roadPoint(road.travel);
 const sn=Math.sin(at.yaw),cs=Math.cos(at.yaw),oldSn=Math.sin(was.yaw),oldCs=Math.cos(was.yaw);
 // Check both axles and the carrier before moving the existing solid bodies.
 for(const side of [-1,1]){
  const x=at.x+sn*.84*side,z=at.z+cs*.84*side;
  const from={x:was.x+oldSn*.84*side,z:was.z+oldCs*.84*side};
  if(!fieldPlayerStepClear(from,x,z,.88)||!fieldActorStepClear(from,x,z,.88))return false;
 }
 const escort=inlandCarrierPose(road,at,next);
 const from=road.carrier.figure.position;
 return fieldPlayerStepClear(from,escort.x,escort.z,.34)&&fieldActorStepClear(from,escort.x,escort.z,.34);
}
function placeInlandCarrier(road,at){
 if(road.travel===0)return;
 const carrier=road.carrier,{x,z,yaw}=inlandCarrierPose(road,at,road.travel);
 carrier.figure.position.set(x,sandHeight(x,z),z);
 carrier.figure.rotation.y=yaw;
 Object.assign(carrier.body,{x,z,cos:Math.cos(yaw),sin:Math.sin(yaw)});
 Object.assign(carrier.target,{x,z});
}

function saveFreightTravel(){
 const road=inlandRoad;
 if(!road||!record?.liftFreightReleased||record.liftFreightDelivered)return;
 const paces=Math.floor(road.travel*4)/4;
 if(paces>(record.liftRollingPaces||0)){
  record.liftRollingPaces=paces;saveBasin();
 }
}
window.addEventListener('pagehide',saveFreightTravel);
