'use strict';
/** @type {{g: THREE.Group, wet: boolean, hinge: THREE.Group, body: ReturnType<typeof solid>, latch: FieldMotion, bodies: ReturnType<typeof solid>[], prompt?: typeof targets[number], taleReturned?: boolean}[]} */
let passages=[];
let doorOpen=false,openAmount=0,pond,lastPlant=[false,false];
const passageSeam=-4,wetSill=-9,bootPoint=new THREE.Vector3();
function localPoint(g,x,z){
 const dx=x-g.position.x,dz=z-g.position.z,c=Math.cos(g.rotation.y),s=Math.sin(g.rotation.y);
 return {x:c*dx-s*dz,z:s*dx+c*dz};
}
function passagePoint(g,x,z){
 const c=Math.cos(g.rotation.y),s=Math.sin(g.rotation.y);
 return {x:g.position.x+c*x+s*z,z:g.position.z-s*x+c*z};
}
function buildCrossingDoors(){
 passages=[];doorOpen=false;openAmount=0;lastPlant=[false,false];
 const gate=reedGate(),a=Math.atan2(gate.x-peak.x,gate.z-peak.z);
 for(const wet of [false,true]){
 const g=wet?group(gate.x+Math.sin(a)*9,.03,gate.z+Math.cos(a)*9):group(cryptMouth.x+(record.tombShift||0),0,cryptMouth.z);
 g.rotation.y=wet?a:0;
 const firstBody=obstacles.length;
 function block(x,y,z,w,h,d,color,collide=false){
 const m=cutStone(x,y,z,w,h,d,color,g,h<1.4?"monolith":"tomb");
 if(collide){const p=passagePoint(g,x,z);solid(p.x,p.z,w,d,g.rotation.y)}
 return m;
 }
 // Twin halves overlap inside the burial gallery. Both use the same chipped stone.
 for(const plane of [0,wetSill]){
 for(const side of [-1,1])block(side*1.55,1.38,plane,.53,2.9,.85,0xb9ae93,true);
 block(0,3.04,plane,4.15,.49,1.05,0xb2a38b).rotation.z=.095;
 for(const face of [-1,1]){
 const scar=box(.96,3.12,plane+face*.535,.115,.47,.033,0x383830,g);
 scar.rotation.z=.39;
 box(.83,3.26,plane+face*.54,.21,.095,.04,0x464238,g).rotation.z=-.45;
 }}
 for(let k=0;k<10;k++)block(0,.17,-k,3.03,.49,.98,0x9b9784);
 for(const side of [-1,1]){
 block(side*1.92,1.04,-4.4,.88,2.15,8.35,0x958f7e,true);
 for(let k=1;k<4;k++)block(side*1.65,1.32,-k*2.2,.45,2.68,.67,0xaba58d,true);
 }
 const hinge=group(-1.29,.4,wetSill,g);
 box(1.29,1.22,0,2.58,2.45,.18,0x51645d,hinge,true);
 for(const side of [-1,1])box(2.24,1.15,side*.11,.2,.09,.09,0xb9a373,hinge);
 const latch=passagePoint(g,0,wetSill);const body=solid(latch.x,latch.z,2.62,.23,g.rotation.y);
 passages.push({g,wet,hinge,body,latch,bodies:obstacles.slice(firstBody)});
 target(latch.x,latch.z,()=>doorOpen?'E · Close door':'E · Open door',()=>{
 if(doorOpen&&Math.hypot(hero.position.x-latch.x,hero.position.z-latch.z)<1.7)return;
 doorOpen=!doorOpen;noise(.28,.036);tone(91,.48,'sawtooth');
 },2.6);passages.at(-1).prompt=targets.at(-1);
 if(wet)pond=buildWater(g);
 }
}
function updatePassage(dt,oldX,oldZ){
 openAmount+=Math.sign(Number(doorOpen)-openAmount)*Math.min(dt*2,Math.abs(Number(doorOpen)-openAmount));
 for(const entry of passages){
 const {g,hinge,body}=entry;hinge.rotation.y=openAmount*1.51;
 const pos=passagePoint(g,-1.29+1.29*Math.cos(hinge.rotation.y),wetSill-1.29*Math.sin(hinge.rotation.y));
 body.x=pos.x;body.z=pos.z;body.cos=Math.cos(g.rotation.y+hinge.rotation.y);body.sin=Math.sin(g.rotation.y+hinge.rotation.y);
 const p=localPoint(g,hero.position.x,hero.position.z);
 if(Math.abs(p.x)>1.52||Math.abs(p.z-passageSeam)>.65)continue;
 const prev=localPoint(g,oldX,oldZ);
 if(entry.wet?!(prev.z<=passageSeam&&p.z>passageSeam):!(prev.z>=passageSeam&&p.z<passageSeam))continue;
 const next=passages[entry.wet?0:1].g,dest=passagePoint(next,p.x,p.z);
 const angle=next.rotation.y-g.rotation.y;hero.position.x=dest.x;hero.position.z=dest.z;
 viewAngle+=angle;resetOrbit();hero.rotation.y+=angle;rig.lastFacing+=angle;
 // Movement across the seam has no continuous blade path between the two doors.
 resetCombat();locomotion.actor=null;
 if(!entry.wet){
 const shift=(visit?.side??(Math.sign(p.x)||1))*.55;
 const delta=cryptMouth.x+shift-g.position.x;g.position.x+=delta;
 for(const b of entry.bodies)b.x+=delta;
 const prompt=entry.prompt;prompt.x+=delta;entry.latch.x+=delta;
 record.tombShift=shift;finishVisit();const gate=reedGate();record.survey.reedDoor={name:'The reed door',x:gate.x,z:gate.z};saveBasin();
 }
 break;
 }
}
function buildWater(g){
 const center=new THREE.Vector3(0,.5,wetSill-21.5);
 const water=reflectedStrips(g,center,0,42,126,t=>{
  if(t<.035||t>.965)return 0;
  const tier=(t*3)%1;
  return tier<.085?0:.16+Math.floor((1-tier)*7)*.19+t*.58;
 },nightSky?0x283b34:0x384c47,.42,.85);
 return {water};
}
function stepAtSill(dt,moving){
 weatherFootprints();
 rippleClock.value=elapsed;
 let stone=false,nearReflection=false;
 for(const {g,wet} of passages){
 const p=localPoint(g,hero.position.x,hero.position.z);
 if(Math.abs(p.x)>7||p.z>1||p.z<wetSill-35)continue;
 stone=Math.abs(p.x)<1.62&&p.z>=wetSill-.5;
 if(stone)hero.position.y=Math.max(hero.position.y,g.position.y+.415);
 nearReflection=wet;
 }
 for(const [i,boot] of rig.boots.entries()){
  const planted=moving&&rig.contacts[i].held,impact=planted&&!lastPlant[i];
  lastPlant[i]=planted;
  if(!impact)continue;
  bootPoint.set(0,-.104,-.064);boot.localToWorld(bootPoint);
  const foot=nearReflection?localPoint(passages[1].g,bootPoint.x,bootPoint.z):null;
  const drySill=foot&&foot.z>=wetSill-.5&&Math.abs(foot.x)<1.62;
  const channel=foot&&foot.z<wetSill-.5&&foot.z>wetSill-43&&Math.abs(foot.x)<5.5;
  const audible=guardStep.phase!==1&&elapsed>=(rig.bootFoleyAfter??0);
  const effort=.70+.42*blendAt(rig.speed,2,8),side=2*i-1;
  const onIce=fieldIceAt(bootPoint.x,bootPoint.z).covered;
  if(onIce){
   if(audible)playTraversalCue('bootStone',effort*.8,side);
  }else if(!drySill&&(channel||wetGround(bootPoint.x,bootPoint.z))){
   evaluationWaded(bootPoint.x,bootPoint.z);
   const force=.65+.50*blendAt(rig.speed,2,8);
   emitWaterRipple(bootPoint.x,bootPoint.z,force);
   if(audible&&!playTraversalCue('bootWater',effort,side))noise(.055+.045*force,.026*force);
  }else if(stone||drySill){
   if(audible&&!playTraversalCue('bootStone',effort,side)){noise(.032,.029);tone(121,.047,'triangle')}
  }else{
   const contact=rig.contacts[i],surface=groundContactProfile(contact.x,contact.z);
   leaveFootprint(contact,i,false,surface,.32+.65*blendAt(rig.speed,2,8));
   if(audible)playTraversalCue(surface.cue,effort,side);
  }
 }
 tickGrit();
 paintWakeField();
}

const viewRay=new THREE.Raycaster(),chest=new THREE.Vector3(),sight=new THREE.Vector3();
function clearDoorSightline(p){
 for(const {g} of passages){
 if(Math.hypot(p.x-g.position.x,p.z-g.position.z)>22)continue;
 chest.set(p.x,p.y+1.45,p.z);sight.copy(camera.position).sub(chest);
 viewRay.far=sight.length();viewRay.set(chest,sight.normalize());
 g.updateWorldMatrix(true,true);
 const hit=viewRay.intersectObjects(g.children,true).find(h=>h.object!==pond.water);
 if(hit){camera.position.copy(chest).addScaledVector(sight,Math.max(.55,hit.distance-.24));camera.lookAt(p.x-Math.sin(viewAngle)*2,p.y+1.25,p.z-Math.cos(viewAngle)*2)}
 break;
 }
}
