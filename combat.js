'use strict';
const swordTiming={ready:.18,edge:.40,recover:.51,end:.72};
const swordAction={time:0,previous:0,hold:0,hit:false,hitAt:-1,entered:false};
const guardStep={phase:0,side:0,x:0,z:0,time:0};
const contactRoot=new THREE.Vector3(),contactTip=new THREE.Vector3();
const previousRoot=new THREE.Vector3(),previousTip=new THREE.Vector3();
const sweepRoot=new THREE.Vector3(),sweepSpan=new THREE.Vector3(),sweepTarget=new THREE.Vector3(),sweepOffset=new THREE.Vector3();
let moonwalking=false,shieldBackwalk=false;
let guardTarget=null,targetLocked=false,lockPip=null,lockBearing=0;
function focusCombatTarget(){
 return phase==='lift'?liftCreatureGuardTarget():encounterGuardTarget();
}
function toggleCombatLock(){
 if(targetLocked){releaseCombatLock();return}
 const target=focusCombatTarget();
 if(target&&Math.hypot(target.x-hero.position.x,target.z-hero.position.z)<=11.5){
  resetOrbit();guardTarget=target;targetLocked=true;lockedMovementBearing();
 }else if(phase==='desert')beginOrbit('c');
}
function showCombatLock(){
 const target=targetLocked?guardCameraTarget():null;
 if(!target){if(lockPip)lockPip.visible=false;return}
 if(!lockPip||lockPip.parent!==world){
  lockPip=cone(0,0,0,.125,.19,0xf2cf83,4);lockPip.rotation.z=Math.PI;
 }
 lockPip.visible=true;lockPip.position.set(target.x,(target.y??hero.position.y)+1.68,target.z);
}
function beginEvade(side,forward,bearing,sidestep=false,press=null){
 if(guardStep.phase||swing||isPinned()||heroToolBusy()||benchRest||ferry?.passenger)return;
 const braced=targetLocked||guarding()||sidestep;
 const kind=moonwalking?'flip':braced&&side?'hop':braced&&forward>=0?'flip':'roll';
 const angle=!braced&&!side&&!forward?hero.rotation.y:bearing;
 let x=side,z=forward;
 if(kind==='hop')z=0;
 if(kind==='flip'){x=0;z=1}
 if(!x&&!z){x=0;z=-1}
 const mag=Math.hypot(x,z),cs=Math.cos(angle),sn=Math.sin(angle);
 guardStep.x=(cs*x+sn*z)/mag;guardStep.z=(cs*z-sn*x)/mag;
 // A reverse glide launches along its last grounded track, even midway through a bend.
 if(moonwalking&&locomotion.speed>0&&Math.hypot(locomotion.dx,locomotion.dz)>.99){
  guardStep.x=locomotion.dx;guardStep.z=locomotion.dz;
 }
 if(kind==='roll')hero.rotation.y=Math.atan2(-guardStep.x,-guardStep.z);
 const speed=locomotion.speed,duration=kind==='roll'?.48:kind==='flip'?.465:.31;
 const slope=kind==='roll'&&phase==='desert'?(sandHeight(hero.position.x,hero.position.z)-
  sandHeight(hero.position.x+guardStep.x*2,hero.position.z+guardStep.z*2))/2:0;
 const reach=kind==='flip'?2.42:2.08;
 const runSpeed=phase==='desert'?10:7;
 const rollLimit=runSpeed*(1.5+THREE.MathUtils.clamp(slope*.35,-.1,.1));
 Object.assign(guardStep,{kind,press,short:false,glideLanding:false,side:Math.sign(x),time:0,phase:1,duration,reach,
  inputX:x/mag,inputZ:z/mag,rollLimit,
  speed,launchYaw:braced?angle:hero.rotation.y,gainer:false,cutOnLanding:false,vault:null,sx:hero.position.x,sz:hero.position.z});
 planLowJump();
}
function tryGlideLanding(){
 const step=guardStep;
 if(step.phase!==1||!step.short||step.glideLanding||step.vault||step.time<step.duration*.5)return;
 const input=gameKeyboard.movement(keys);
 if(!input.x&&!input.z)return;
 const yaw=targetLocked?lockedMovementBearing():hero.rotation.y;
 const c=Math.cos(yaw),s=Math.sin(yaw);
 step.x=c*input.x+s*input.z;step.z=c*input.z-s*input.x;
 step.glideLanding=true;
}
function jumpTravel(step,time){
 const t=Math.min(1,time/step.duration);
 // A sideways skip leaves the ground faster; the higher backward arc buys clearance.
 const boost=step.kind==='hop'?.25:.16;
 return t*(1+boost*(1-t));
}
function evadeHeight(kind,t,short=false){
 if(short)return .29*4*t*(1-t);
 if(kind==='flip')return .61*4*t*(1-t);
 return Math.sin(Math.PI*t)*(kind==='roll'?.12:.47);
}
function planLowJump(){
 const step=guardStep;
 step.vault=null;
 if(step.kind==='roll'||phase!=='desert'||!quarryWorks)return;
 const beam=quarryWorks.catchBeam;
 const startProgress=jumpTravel(step,step.time),remaining=step.reach*(1-startProgress);
 const ex=step.sx+step.x*remaining,ez=step.sz+step.z*remaining;
 if(Math.hypot(beam.x-step.sx,beam.z-step.sz)>4||!canWalk(ex,ez))return;
 // A hop can clear a low timber only with a clear run-in and landing.
 for(let n=1;n<=12;n++){
  const time=step.time+(step.duration-step.time)*n/12,t=time/step.duration;
  const progress=(jumpTravel(step,time)-startProgress)/(1-startProgress);
  const x=step.sx+(ex-step.sx)*progress,z=step.sz+(ez-step.sz)*progress;
  if(!canWalk(x,z,beam))return;
  if(!canWalk(x,z)&&evadeHeight(step.kind,t,step.short)<.27)return;
 }
 step.vault=beam;
}
function poseEvade(){
 if(!guardStep.phase)return;
 if(guardStep.phase===3){rig.body.position.y-=.09*(1-guardStep.time/.22);return}
 const r=rig,step=guardStep,recover=step.phase===2;
 const t=recover?1:Math.min(1,step.time/step.duration);
 const arc=Math.sin(Math.PI*t),land=step.kind==='roll'?Math.sin(Math.PI*blendAt(t,.68,1)):recover?1-blendAt(step.time,0,.14):blendAt(t,.76,1);
 const tuck=arc*arc;
 const flip=step.kind==='flip';
 r.body.position.y+=evadeHeight(step.kind,t,step.short)-land*(flip?.15:.10);
 if(step.kind==='hop')r.body.rotation.z-=step.side*arc*.23;
 else if(step.short)r.body.rotation.x-=.12*arc;
 else r.body.rotation.x+=(flip?1:-1)*Math.PI*2*blendAt(t,flip?.22:.06,flip?.90:.94);
 for(const [i,knee] of r.knees.entries()){
  const fold=tuck*(step.kind==='hop'?(i===(step.side>0?1:0)?.74:.34):1);
  knee.rotation.x-=fold*.96+land*(flip?.30:.19);r.hips[i].rotation.x+=fold*.78+land*(flip?.19:.12);
 }
 r.arms[0].rotation.x+=tuck*.43;r.elbows[1].rotation.x+=tuck*.69;
}
function resetCombat(){
 moonwalking=false;shieldBackwalk=false;
 pendingCut=false;pendingEvade=false;targetLocked=false;if(lockPip)lockPip.visible=false;
 swing=0;swordAction.time=0;swordAction.hold=0;guardTarget=null;
 sweptWorld=null;
 guardStep.phase=0;guardStep.time=0;guardStep.side=0;
}
function beginSwordCut(slideSpeed=0){
 if(swing||isPinned()||guardStep.phase||(phase==='desert'&&ferry?.passenger))return false;
 swordAction.slideSpeed=slideSpeed;swordAction.sliding=slideSpeed>0;
 swordAction.running=!swordAction.sliding&&!keys.has('shift')&&locomotion.speed>5.7;
 swing=swordTiming.end;swordAction.time=0;swordAction.previous=0;
 swordAction.hold=0;swordAction.hit=false;swordAction.hitAt=-1;swordAction.entered=false;
 readSwordEdge(previousRoot,previousTip);
 return true;
}
function guardIsSet(dx,dz){
 const length=Math.hypot(dx,dz);
 return guarding()&&guardStep.phase!==1&&guardBlend>.42&&
  (-Math.sin(hero.rotation.y)*dx-Math.cos(hero.rotation.y)*dz)>.39*length;
}
function releaseCombatLock(){
 targetLocked=false;guardTarget=null;
 if(fieldSteering())viewAngle=shieldHeld()?hero.rotation.y:lockBearing;
 resetOrbit();
}
function lockedMovementBearing(){
 const dx=hero.position.x-guardTarget.x,dz=hero.position.z-guardTarget.z;
 if(Math.hypot(dx,dz)>.18)lockBearing=Math.atan2(dx,dz);
 return lockBearing;
}
function guardCameraTarget(){
 if(!targetLocked||!guardTarget)return null;
 // Guard faces the takeoff point during a jump. The camera follows the animal.
 return phase==='desert'&&hopper?.state==='air'?hopper.root.position:guardTarget;
}
function updateCombatFacing(dt){
 if(targetLocked){
  guardTarget=focusCombatTarget();
  if(!guardTarget||Math.hypot(guardTarget.x-hero.position.x,guardTarget.z-hero.position.z)>14)releaseCombatLock();
  else if(!swing&&!guardStep.phase){
   const turn=arcDelta(lockedMovementBearing(),hero.rotation.y);
   hero.rotation.y+=THREE.MathUtils.clamp(turn,-12*dt,12*dt);
  }
 }
 showCombatLock();
}
function stepCombatMovement(dt,motion){
 const p=hero.position;
 if(guardStep.phase){
  if(guardStep.phase===3){
   const step=guardStep,speed=6.4,span=.22;
   const end=Math.min(span,step.time+dt);
   const distance=speed*(end-step.time)*(1-(end+step.time)/(2*span));
   const slices=Math.max(1,Math.ceil(distance/.12));
   for(let i=0;i<slices;i++){
    const x=p.x+step.x*distance/slices,z=p.z+step.z*distance/slices;
    if(!canWalk(x,z)){step.phase=0;break}
    p.x=x;p.z=z;
   }
   motion.dx=step.x;motion.dz=step.z;motion.speed=0;
   step.time=end;if(end>=span)step.phase=0;
   return true;
  }
  if(guardStep.kind==='roll'){
   // Keep translating through the tuck. Hand the last foot plant back to normal steering.
   const roll=guardStep;
   if(roll.phase===2){
    roll.time+=dt;if(roll.time>=.12)roll.phase=0;
    return false;
   }
   // Approach the driven speed from the actual incoming velocity.
   const input=gameKeyboard.movement(keys);
   const driving=input.x*roll.inputX+input.z*roll.inputZ>.5;
   const goal=driving&&!shieldHeld()?roll.rollLimit:4.2;
   const start=roll.time===0?Math.max(4.2,roll.speed):motion.speed;
   const end=start+THREE.MathUtils.clamp(goal-start,-24*dt,32*dt);
   const speed=(start+end)*.5;
   const slices=Math.ceil(speed*dt/.14);
   let distance=0;
   for(let i=0;i<slices;i++){
    const stride=speed*dt/slices,px=p.x+roll.x*stride,pz=p.z+roll.z*stride;
    if(!canWalk(px,pz))break;
    p.x=px;p.z=pz;distance+=stride;
   }
   motion.speed=distance>=speed*dt-1e-6?end:0;
   motion.dx=roll.x;motion.dz=roll.z;
   roll.time+=dt;
   if(roll.time>=roll.duration){roll.phase=2;roll.time=0}
   return true;
  }
  if(guardStep.phase===2){
   guardStep.time+=dt;
   if(guardStep.time>=.14)guardStep.phase=0;
   return false;
  }
  motion.speed=0;
  if(guardStep.press?.short&&!guardStep.short){
   // Preserve the takeoff already travelled; integrate the remaining low arc from here.
   guardStep.short=true;
   guardStep.duration=guardStep.kind==='hop'?.20:.22;
   guardStep.reach=guardStep.kind==='hop'?1.25:1.19;
   guardStep.sx=p.x;guardStep.sz=p.z;planLowJump();
  }

  // A braced takeoff keeps its backflip pose for a few ticks after release.
  // Catch that interval with forward input and the feet travel the other way.
  if(guardStep.phase===1&&guardStep.kind==='flip'&&!guardStep.short&&!guardStep.gainer&&
     guardStep.time>0&&guardStep.time<=.125&&!targetLocked&&!shieldHeld()&&
     (keys.has('w')||keys.has('arrowup'))&&!keys.has('s')&&!keys.has('arrowdown')){
   guardStep.x=-Math.sin(guardStep.launchYaw);guardStep.z=-Math.cos(guardStep.launchYaw);
   guardStep.gainer=true;guardStep.sx=p.x;guardStep.sz=p.z;planLowJump();
  }
  const before=guardStep.time;
  guardStep.time+=dt*(guardStep.glideLanding?2:1);
  if(guardStep.phase===1){
   const travel=guardStep.reach*(jumpTravel(guardStep,guardStep.time)-jumpTravel(guardStep,before));
   const startX=p.x,startZ=p.z;
   const slices=Math.max(1,Math.ceil(travel/.14));
   for(let i=0;i<slices;i++){
    const px=p.x+travel*guardStep.x/slices,pz=p.z+travel*guardStep.z/slices;
    if(!canWalk(px,pz,guardStep.vault))break;p.x=px;p.z=pz;
   }
   if(guardStep.time>=guardStep.duration){
    if(guardStep.vault&&!canWalk(p.x,p.z)){p.x=guardStep.sx;p.z=guardStep.sz}
    const stick=gameKeyboard.movement(keys);
    const continuing=guardStep.kind==='hop'?stick.x*guardStep.side>0:guardStep.gainer?stick.z<0:stick.z>0;
    if(continuing||guardStep.cutOnLanding){
     const advanced=(p.x-startX)*guardStep.x+(p.z-startZ)*guardStep.z;
     if(advanced>0&&advanced>=travel-1e-6){
      motion.dx=guardStep.x;motion.dz=guardStep.z;
      const landingFactor=guardStep.kind==='hop'?.75:.84;
      motion.speed=landingFactor*guardStep.reach/guardStep.duration;
     }
    }
    const landedClear=(p.x-startX)*guardStep.x+(p.z-startZ)*guardStep.z>=travel-1e-6;
    guardStep.phase=guardStep.glideLanding&&landedClear?3:2;guardStep.time=0;
    if(guardStep.cutOnLanding){
     guardStep.cutOnLanding=false;guardStep.phase=0;
     beginSwordCut(motion.speed);
    }
   }
  }
  return true;
 }
 if(!swing)return false;
 motion.speed=0;
 if(swordAction.hold>0)return true;
 if(swordAction.sliding){
  const speed=swordAction.slideSpeed;
  const next=Math.max(0,speed-12*dt);
  const distance=(speed+next)*.5*Math.min(dt,speed/12);
  swordAction.slideSpeed=next;
  const steps=Math.ceil(distance/.12);
  for(let i=0;i<steps;i++){
   const x=p.x+motion.dx*distance/steps,z=p.z+motion.dz*distance/steps;
   if(!canWalk(x,z)){swordAction.slideSpeed=0;break}
   p.x=x;p.z=z;
  }
  return true;
 }
 const t=swordAction.time;
 const advance=(swordAction.running?1.04:.55)*(blendAt(t+dt,.11,.34)-blendAt(t,.11,.34));
 if(advance){
  const px=p.x-Math.sin(hero.rotation.y)*advance,pz=p.z-Math.cos(hero.rotation.y)*advance;
  if(canWalk(px,pz)){p.x=px;p.z=pz}
 }
 return true;
}
function readSwordEdge(root,tip){
 sword.updateWorldMatrix(true,false);
 root.set(0,0,-.28).applyMatrix4(sword.matrixWorld);
 tip.set(0,0,-1.17).applyMatrix4(sword.matrixWorld);
}
function advanceCombat(dt){
 if(phase==='desert'&&sweptWorld===world&&swordAction.time>=swordTiming.edge)sweptWorld=null;
 if(!swing)return;
 if(isPinned()){swing=0;if(phase==='desert')sweptWorld=null;return}
 if(swordAction.hold>0){const used=Math.min(dt,swordAction.hold);swordAction.hold-=used;dt-=used}
 swordAction.previous=swordAction.time;
 swordAction.time=Math.min(swordTiming.end,swordAction.time+dt);
 swing=swordTiming.end-swordAction.time;
 if(swordAction.previous<swordTiming.ready&&swordAction.time>=swordTiming.ready){
  swordAction.entered=true;
  tone(164,.12,'triangle');
 }
}
function resolveSwordContact(){
 if(!swing)return;
 if(swordAction.entered){
  swordAction.entered=false;
  if(phase==='desert'){
   sweptWorld=world;oldBladeRoot.copy(previousRoot);oldBladeEnd.copy(previousTip);
  }
  knockAtDoor();
  if(typeof fixture!=='undefined')fixture?.hit();
 }
 readSwordEdge(contactRoot,contactTip);
 const a=swordAction.previous,b=swordAction.time;
 const active=!swordAction.hit&&a<swordTiming.edge&&b>=swordTiming.ready;
 const target=active?(phase==='lift'?liftCreatureSwordTarget():encounterSwordTarget()):null;
 if(target){
  // Sample the moving blade segment, including the portions between frames.
  const first=THREE.MathUtils.clamp((swordTiming.ready-a)/(b-a||1),0,1);
  const last=THREE.MathUtils.clamp((swordTiming.edge-a)/(b-a||1),0,1);
  const samples=Math.max(1,Math.ceil(Math.max(previousTip.distanceTo(contactTip),previousRoot.distanceTo(contactRoot))/.12));
  sweepTarget.set(target.x,target.y,target.z);
  for(let i=0;i<=samples;i++){
   const t=THREE.MathUtils.lerp(first,last,i/samples);
   sweepRoot.lerpVectors(previousRoot,contactRoot,t);
   sweepSpan.lerpVectors(previousTip,contactTip,t).sub(sweepRoot);
   const along=THREE.MathUtils.clamp(sweepOffset.subVectors(sweepTarget,sweepRoot).dot(sweepSpan)/(sweepSpan.lengthSq()||1),0,1);
   if(sweepRoot.addScaledVector(sweepSpan,along).distanceToSquared(sweepTarget)>target.radius**2)continue;
   swordAction.hit=true;swordAction.hitAt=b;swordAction.hold=target.hard?.050:.028;
   emitContactCel(sweepRoot,!!target.hard);target.hit();break;
  }
 }
 previousRoot.copy(contactRoot);previousTip.copy(contactTip);
}
