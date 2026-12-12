'use strict';

const freightTruckPark={x:56.55,z:7.24,yaw:0,w:.94,d:1.46};
const freightTruckStow={x:57.35,z:5.65,yaw:Math.PI/2,w:.94,d:1.08};
const freightTruckScreenPoint=new THREE.Vector3();
let freightTruck=null;

function buildFreightMemory(){
 if(freightTruck?.parent===world)return;
 const frame=group(),hinge=group(0,.91,.13,frame);
 const wood=0x866442,darkWood=0x684c38,iron=0x47473f,brass=0xb38b59;
 const part=(x,y,z,w,h,d,color)=>box(x,y,z,w,h,d,color,frame);
 const axle=mesh(geo('sack truck axle',()=>new THREE.CylinderGeometry(.055,.055,1.025,8)),iron,0,.318,.12,frame);
 axle.rotation.z=Math.PI/2;
 for(const side of [-1,1]){
  const wheel=group(side*.464,.32,.12,frame);
  const tread=mesh(geo('sack truck iron tire',()=>new THREE.TorusGeometry(.267,.050,5,12)),iron,0,0,0,wheel);
  tread.rotation.y=Math.PI/2;
  const hub=mesh(geo('sack truck oak hub',()=>new THREE.CylinderGeometry(.089,.089,.148,8)),darkWood,0,0,0,wheel);
  hub.rotation.z=Math.PI/2;
  for(let spoke=0;spoke<3;spoke++)
   box(0,0,0,.10,.50,.044,wood,wheel).rotation.x=spoke*Math.PI/3;
  box(side*.091,0,0,.056,.086,.086,brass,wheel);
  part(side*.32,.557,.06,.105,1.01,.125,wood).rotation.x=.13;
  part(side*.318,.91,.13,.151,.106,.158,iron);
  part(side*.24,.095,-.285,.06,.14,.52,iron).rotation.x=-.055;
  box(side*.31,.343,0,.092,.72,.11,wood,hinge).rotation.x=.09;
  box(side*.292,.716,.043,.116,.21,.138,darkWood,hinge).rotation.x=.19;
 }
 part(0,.066,-.35,.68,.084,.62,wood);
 part(0,.084,-.645,.70,.066,.075,iron);
 for(const y of [.33,.63,.81])part(0,y,.06,.681,.092,.075,wood);
 box(0,.408,.007,.628,.073,.091,wood,hinge);
 box(0,.44,-.045,.21,.045,.042,0x996847,hinge);

 const parked=freightTruckPark;
 const body=solid(parked.x,parked.z,parked.w,parked.d,parked.yaw);
 freightTruck={parent:world,frame,hinge,body,visit:null,fromOutside:false,
  stowed:!!record.director?.sackTruck?.stowed};
 placeFreightTruck(freightTruck);
}

function placeFreightTruck(truck){
 const p=truck.stowed?freightTruckStow:freightTruckPark;
 truck.frame.position.set(p.x,sandHeight(p.x,p.z),p.z);
 truck.frame.rotation.y=p.yaw;
 truck.hinge.rotation.x=truck.stowed?2.85:0;
 Object.assign(truck.body,{
  x:p.x-(truck.stowed?.15:0),z:p.z,w:p.w,d:p.d,cos:Math.cos(p.yaw),sin:Math.sin(p.yaw)
 });
}

function freightTruckOnScreen(position){
 // Include the silhouette and its feet conservatively before moving anything.
 for(const height of [.12,1.87]){
  freightTruckScreenPoint.set(position.x,sandHeight(position.x,position.z)+height,position.z).project(camera);
  const {x,y,z}=freightTruckScreenPoint;
  if(z>=-1&&z<=1&&Math.abs(x)<=1.13&&Math.abs(y)<=1.18)return true;
 }
 return false;
}

function tickFreightMemory(dt,oldX,oldZ){
 const truck=freightTruck;
 if(!truck||truck.parent!==world||truck.stowed||phase!=='desert'||!record.liftFreightDelivered)return;
 const p=hero.position,dx=p.x-freightTruckPark.x,dz=p.z-freightTruckPark.z;
 const radius=Math.hypot(dx,dz),step=Math.hypot(p.x-oldX,p.z-oldZ);
 if(step>1.25){truck.visit=null;truck.fromOutside=false;return}
 if(step<.001)return;
 if(!truck.visit){
  if(radius>=28)truck.fromOutside=true;
  if(radius>=7.5||!truck.fromOutside)return;
  truck.fromOutside=false;
  truck.visit={path:null,side:null};
 }
 const visit=truck.visit;
 if(radius>=28){
  if(visit.side===null){
   truck.visit=null;truck.fromOutside=true;
   return;
  }
  const outward=dx*(p.x-oldX)+dz*(p.z-oldZ)>0;
  if(!outward||freightTruckOnScreen(freightTruckPark)||freightTruckOnScreen(freightTruckStow))return;
  rememberFreightDetour(truck,visit.side);
  truck.visit=null;truck.fromOutside=true;
  return;
 }
 if(visit.side!==null)return;
 if(visit.path){
  const path=visit.path;
  path.distance+=step;
  if(path.distance>12||radius>5.4){visit.path=null;return}
  if(Math.abs(dx)<1.0&&Math.abs(dz)>=1.03&&Math.abs(dz)<=2.04)path.around=Math.sign(dz);
  if(path.around&&dx*path.from< -1.11&&Math.abs(dz)<1.83&&path.distance>2.45)
   visit.side=(path.from>0?2:0)+(path.around>0?1:0);
  return;
 }
 const from=Math.sign(dx);
 if(Math.abs(dx)>=1.0&&Math.abs(dx)<=2.65&&Math.abs(dz)<=.81&&from*(p.x-oldX)<0)
  visit.path={from,around:0,distance:0};
}

function rememberFreightDetour(truck,side){
 const d=conductor;
 if(!d||!d.memory)return;
 const memory=d.memory.sackTruck??={routes:[0,0,0,0],stowed:false};
 const previous=memory.routes[side];
 memory.routes[side]=Math.min(2,previous+1);
 const calm=d.rest<=0&&d.pressure<.46&&d.beat!=='recover'&&!d.pendingListen&&d.clock>=Math.max(d.quiet,d.listenUntil);
 if(memory.routes[side]===2&&calm){
  memory.stowed=truck.stowed=true;
  d.quiet=d.clock+52;
  placeFreightTruck(truck);
 }
 if(memory.routes[side]!==previous||memory.stowed)saveBasin();
}
