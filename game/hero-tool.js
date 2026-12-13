'use strict';
let heroTool=null;
const toolBeat={take:{reach:.12,hold:.38,end:.57},wind:{reach:.21,hold:.76,end:.96}};
const toolDown=new THREE.Vector3(0,-1,0),toolElbowPole=new THREE.Vector3(.71,-.46,.53);
const toolGoal=new THREE.Vector3(),toolGrip=new THREE.Vector3(),toolBend=new THREE.Vector3();
const toolUpper=new THREE.Vector3(),toolLower=new THREE.Vector3(),toolLocal=new THREE.Vector3();
const toolRotation=new THREE.Quaternion(),toolInverse=new THREE.Quaternion();
function heroToolBusy(){
 return !!heroTool&&heroTool.actor===hero&&heroTool.stage===world;
}
function resetHeroTool(){
 const a=heroTool;if(!a)return;
 a.blade.visible=a.bladeVisible;
 if(a.mounted)a.mounted.rotation.z=a.startTurn+Math.PI*2;
 a.temporary?.removeFromParent();
 heroTool=null;
}
function heroToolReady(){
 return !!hero&&!!rig&&!!sword&&!heroToolBusy()&&!swing&&!isPinned();
}
function beginHeroTool(mode,x,z,handleModel){
 if((mode!=='take'&&mode!=='wind')||!heroToolReady())return false;
 resetHeroTool();setSwordStowed(true);
 /** @type {{mode: string, actor: typeof hero, stage: typeof world, blade: typeof sword, bladeVisible: boolean, clock: number, x: number, z: number, mounted: THREE.Object3D, source: THREE.Object3D, temporary: THREE.Object3D, standX?: number, standZ?: number, startTurn?: number}} */
 const a=heroTool={mode,actor:hero,stage:world,blade:sword,bladeVisible:sword.visible,
  clock:0,x,z,mounted:mode==='wind'?handleModel:null,source:mode==='take'?handleModel:null,temporary:null};
 if(mode==='take'){
  // Place the wooden grip in the right fist. The shank swings with the wrist.
  const grip=group(0,-.26,-.024,rig.elbows[1]);grip.name='Winding handle in hand';
  liftHandle(grip,-.61,0,-.65);
  a.temporary=grip;grip.visible=false;
 }else if(!a.mounted){
  const handle=liftHandle(world,x,hero.position.y+1.16,z);
  handle.rotation.y=Math.atan2(hero.position.x-x,hero.position.z-z);
  a.temporary=handle;a.mounted=handle;
 }
 const tool=a.mounted||a.source;
 if(tool){
  const at=tool.localToWorld(new THREE.Vector3(.19,0,mode==='wind'?1.03:.80));
  a.standX=at.x;a.standZ=at.z;
 }
 if(a.mounted)a.startTurn=a.mounted.rotation.z;
 a.blade.visible=false;
 return true;
}
function aimHeroToolArm(arm,elbow,chest,blend){
 // Two rigid segments solve the upper-arm and forearm angles around an outward bend.
 chest.worldToLocal(toolLocal.copy(toolGoal)).sub(arm.position);
 const upperLength=.255,lowerLength=.264;
 const reach=THREE.MathUtils.clamp(toolLocal.length(),.045,upperLength+lowerLength-.002);
 if(toolLocal.lengthSq()<.00001)toolLocal.copy(toolDown);
 toolLocal.normalize();
 toolBend.copy(toolElbowPole).addScaledVector(toolLocal,-toolElbowPole.dot(toolLocal)).normalize();
 const along=(reach*reach+upperLength*upperLength-lowerLength*lowerLength)/(2*reach);
 toolUpper.copy(toolLocal).multiplyScalar(along).addScaledVector(toolBend,Math.sqrt(Math.max(0,upperLength*upperLength-along*along)));
 toolLower.copy(toolLocal).multiplyScalar(reach).sub(toolUpper);
 toolRotation.setFromUnitVectors(toolDown,toolUpper.normalize());
 arm.quaternion.slerp(toolRotation,blend);
 toolInverse.copy(toolRotation).invert();
 toolRotation.setFromUnitVectors(toolDown,toolLower.normalize().applyQuaternion(toolInverse));
 elbow.quaternion.slerp(toolRotation,blend);
}
function applyHeroTool(dt){
 const a=heroTool;if(!a)return;
 if(!heroToolBusy()||isPinned()){resetHeroTool();return}
 const r=rig,p=hero.position,timing=toolBeat[a.mode],t=a.clock=Math.min(timing.end,a.clock+dt);
 if(t>=timing.end){resetHeroTool();return}
 // Take one short planting step as the hand reaches. The same floor and
 // collision queries as the sword keep this from pulling a player through a rail.
 if(a.standX!==undefined&&t<=timing.reach){
  const dx=a.standX-p.x,dz=a.standZ-p.z,len=Math.hypot(dx,dz);
  if(len>.025){
   const step=Math.min(len,dt*2.45),x=p.x+dx*step/len,z=p.z+dz*step/len;
   if(canWalk(x,p.z))p.x=x;if(canWalk(p.x,z))p.z=z;
   if(phase==='desert')p.y=sandHeight(p.x,p.z);
   else if(phase==='lift')p.y=liftFloorHeight(p.x,p.z);
  }
 }
 const engaged=blendAt(t,0,timing.reach)*(1-blendAt(t,timing.hold,timing.end));
 if(a.mode==='take'){
  const lift=blendAt(t,.12,.33),dip=engaged*(1-lift);
  const dx=a.x-p.x,dz=a.z-p.z,angle=Math.atan2(-dx,-dz);
  if(Math.hypot(dx,dz)>.10){
   const turn=arcDelta(angle,hero.rotation.y);
   hero.rotation.y+=THREE.MathUtils.clamp(turn,-dt*7,dt*7)*(1-blendAt(t,.17,.32));
  }
  r.chest.rotation.x+=.20*dip;
  r.chest.rotation.z-=.10*engaged;
  r.head.rotation.x+=.22*engaged;
  r.head.rotation.y-=.35*engaged*lift;
  // Raise it out to the right so the brass shank clears the coat silhouette.
  toolGoal.set(THREE.MathUtils.lerp(.22,.65,lift),THREE.MathUtils.lerp(.91,1.41,lift),THREE.MathUtils.lerp(-.53,-.29,lift));
  hero.localToWorld(toolGoal);
  if(a.source){
   a.source.localToWorld(toolGrip.set(.61,0,.65));
   toolGoal.lerp(toolGrip,1-lift);
  }
  aimHeroToolArm(r.arms[1],r.elbows[1],r.chest,engaged);
  a.temporary.visible=t>.095;
  a.temporary.rotation.set(-.34+.86*lift,.87-.46*lift,-.62+.47*lift);
 }else{
  const turn=blendAt(t,timing.reach,timing.hold);
  a.mounted.rotation.z=a.startTurn+Math.PI*2*turn;
  a.mounted.getWorldPosition(toolGrip);
  const dx=toolGrip.x-p.x,dz=toolGrip.z-p.z;
  if(Math.hypot(dx,dz)>.08){
   const yaw=arcDelta(Math.atan2(-dx,-dz),hero.rotation.y);
   hero.rotation.y+=THREE.MathUtils.clamp(yaw,-dt*8,dt*8)*(1-blendAt(t,.30,.48));
  }
  r.chest.rotation.x+=.15*engaged;
  r.chest.rotation.y-=.09*engaged;
  r.head.rotation.x+=(.16+.12*Math.sin(turn*Math.PI*2))*engaged;
  r.head.rotation.y-=.18*engaged;
  toolGoal.set(.61,0,.65);
  a.mounted.localToWorld(toolGoal);
  aimHeroToolArm(r.arms[1],r.elbows[1],r.chest,engaged);
 }
}
