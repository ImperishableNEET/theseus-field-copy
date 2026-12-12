'use strict';
const swordTiming={ready:.116,edge:.308,recover:.402,end:.565};
const thrustTiming={ready:.126,edge:.252};
const jumpCutTiming={ready:.207,edge:.379,landing:.414};
const spinTiming={ready:.074,edge:.395};
const chargeTiming={ready:.48,full:.98};
const swordCharge={input:null,time:0,started:0,finishCircle:false,queued:null};
const spinGesture={angle:null,arc:0,start:0,last:0,readyUntil:-1,direction:0};
function clearSwordCharge(){lateThrustUntil=-Infinity;swordCharge.input=null;swordCharge.time=0;swordCharge.queued=null}
function resetSpinGesture(){spinGesture.angle=null;spinGesture.arc=0;spinGesture.readyUntil=-1}
function canChargeSword(){
 return !overlay&&!yardTalk&&!surveyLook&&!isPinned()&&!heroToolBusy()&&!benchRest&&!ferry?.passenger;
}
function trackSpinGesture(x,z){
 const g=spinGesture;
 if(elapsed-g.last>.25||elapsed-g.start>1.12){g.angle=null;g.arc=0}
 if(Math.hypot(x,z)<.38)return;
 const angle=Math.atan2(x,-z);
 if(g.angle===null){g.start=elapsed;g.angle=angle}
 else{
  const step=arcDelta(angle,g.angle);
  if(Math.abs(step)>1.85){g.arc=0;g.start=elapsed;g.angle=angle}
  else if(Math.abs(step)>.075){
   if(g.arc*step<0&&Math.abs(step)>.38){g.arc=0;g.start=elapsed}
   g.arc+=step;g.angle=angle;
  }
 }
 g.last=elapsed;
 if(Math.abs(g.arc)>=Math.PI*1.49){
  g.readyUntil=elapsed+.36;g.direction=-Math.sign(g.arc);g.angle=null;g.arc=0;
 }
}
function beginSpin(tier,direction){
 if(!canChargeSword()||guardStep.phase)return false;
 if(swing){
  const openingSpin=tier===1&&swordAction.time<=.16&&!swordAction.hit;
  if(swordAction.spin||swordAction.jump||swordAction.sliding||swordAction.hold||swordAction.time<.43&&!openingSpin)return false;
  swing=0;
 }
 if(!beginSwordCut())return false;
 swordAction.spin=tier;swordAction.spinDirection=direction;
 swordAction.window=spinTiming;
 clearSwordCharge();resetSpinGesture();
 moonwalking=false;moonwalkSide=0;moonwalkTurnaround=false;shieldBackwalk=false;
 pendingCut=false;pendingEvade=false;
 return true;
}
function requestSpin(tier,direction){
 if(!beginSpin(tier,direction))swordCharge.queued={tier,direction,until:elapsed+.28};
}
function releaseSwordCharge(input){
 if(input!==swordCharge.input)return;
 const time=guardStep.phase===1?0:Math.max(swordCharge.time,(performance.now()-swordCharge.started)/1000);
 swordCharge.input=null;swordCharge.time=0;
 if(time>=chargeTiming.ready&&canChargeSword())requestSpin(time>=chargeTiming.full?3:2,1);
}
function tickSwordCharge(dt){
 if(!canChargeSword()){clearSwordCharge();return}
 if(swordCharge.queued){
  const {tier,direction,until}=swordCharge.queued;
  if(elapsed>until)swordCharge.queued=null;
  else if(beginSpin(tier,direction))return;
 }
 if(!swordCharge.input)return;
 if(guardStep.phase===1||swing&&swordAction.spin){swordCharge.started=performance.now()-swordCharge.time*1000;return}
 const before=swordCharge.time;
 swordCharge.time=Math.min(chargeTiming.full,Math.max(before+dt,(performance.now()-swordCharge.started)/1000));
 for(const [threshold,pitch] of [[chargeTiming.ready,412],[chargeTiming.full,618]]){
  if(before<threshold&&swordCharge.time>=threshold){
   if(audio)playFoley('bladeScrape',audio.currentTime,threshold===chargeTiming.full?241:173,.34);
   tone(pitch,.10,'triangle');
   readSwordEdge(contactRoot,contactTip);emitContactCel(contactTip,threshold===chargeTiming.full);
  }
 }
}
const swordLinkPose=new Float32Array(10);
const swordAction={time:0,previous:0,hold:0,hit:false,hitAt:-1,entered:false};
const guardStep={phase:0,side:0,x:0,z:0,time:0};
const contactRoot=new THREE.Vector3(),contactTip=new THREE.Vector3();
const previousRoot=new THREE.Vector3(),previousTip=new THREE.Vector3();
const swordRay=new THREE.Raycaster(),swordWalls=[],swordWallHit=[];
const wallCenter=new THREE.Vector3(),wallDirection=new THREE.Vector3();
const sweepRoot=new THREE.Vector3(),sweepSpan=new THREE.Vector3(),sweepTarget=new THREE.Vector3(),sweepOffset=new THREE.Vector3();
let moonwalking=false,shieldBackwalk=false,moonwalkTurnaround=false,moonwalkSide=0,moonwalkSideReversal=false,moonwalkTravel=0,moonwalkLine=0,moonwalkView=0;
let guardTarget=null,targetLocked=false,lockPip=null,lockBearing=0;
function focusCombatTarget(){
 if(phase==='lift')return liftCreatureGuardTarget();
 if(phase==='regionalInterior')return regionalEncounterGuardTarget();
 return nearerCombatTarget(basinEncounterGuardTarget(),fieldEnemyGuardTarget());
}
function basinEncounterGuardTarget(){
 return nearerCombatTarget(headraceGuardTarget(),encounterGuardTarget());
}
function nearerCombatTarget(a,b){
 if(!a||!b)return a||b;
 const {x,z}=hero.position;
 return (a.x-x)**2+(a.z-z)**2<=(b.x-x)**2+(b.z-z)**2?a:b;
}
function fieldSwordTarget(){
 if(phase==='regionalInterior')return regionalEncounterSwordTarget();
 if(phase==='lift')return liftCreatureSwordTarget();
 if(targetLocked&&fieldEnemyOwnsTarget(guardTarget))return fieldEnemySwordTarget(guardTarget);
 return nearerCombatTarget(nearerCombatTarget(headraceSwordTarget(),encounterSwordTarget()),fieldEnemySwordTarget());
}
function friendlyLabel(t){
 if(!t?.attention||t.r<=0)return '';
 const label=typeof t.label==='function'?t.label():t.label;
 return / · (Read |Speak to |Talk to )/.test(label)?label:'';
}
function friendlySight(t){
 const p=hero.position,dx=t.x-p.x,dz=t.z-p.z,d=Math.hypot(dx,dz);
 // Leave room for the signpost or desk the interaction point belongs to.
 for(let step=.45;step<d-.6;step+=.35){
  const x=p.x+dx*step/d,z=p.z+dz*step/d;
  if(obstacles.some(o=>Math.abs((x-o.x)*o.cos-(z-o.z)*o.sin)<o.w/2&&
                       Math.abs((x-o.x)*o.sin+(z-o.z)*o.cos)<o.d/2))return false;
 }
 return true;
}
function pickAttentionTarget(){
 const p=hero.position,enemy=focusCombatTarget();
 let best=null,score=Infinity;
 if(enemy){
  const d=Math.hypot(enemy.x-p.x,enemy.z-p.z);
  if(d<=11.5){best=enemy;score=d-.8}
 }
 const forward=camera.getWorldDirection(new THREE.Vector3());
 const horizontal=Math.hypot(forward.x,forward.z)||1;
 for(const t of targets){
  if(!t.attention)continue;
  const dx=t.x-p.x,dz=t.z-p.z,d=Math.hypot(dx,dz);
  if(d>9)continue;
  const label=friendlyLabel(t);if(!label||label.includes(' · Read ')&&d>6)continue;
  const aim=(dx*forward.x+dz*forward.z)/(horizontal*(d||1));
  if(aim<.25&&d>1.6)continue;
  const rank=d+4*(1-aim);
  if(rank<score&&friendlySight(t)){score=rank;best=t}
 }
 return best;
}
function lockedInteraction(){
 return targetLocked&&guardTarget?.attention&&targets.includes(guardTarget)&&friendlyLabel(guardTarget)&&
  Math.hypot(guardTarget.x-hero.position.x,guardTarget.z-hero.position.z)<=(friendlyLabel(guardTarget).includes(' · Read ')?6:9)&&friendlySight(guardTarget)?guardTarget:null;
}
function toggleCombatLock(){
 if(targetLocked){releaseCombatLock();return}
 const target=pickAttentionTarget();
 if(target&&Math.hypot(target.x-hero.position.x,target.z-hero.position.z)<=11.5){
  resetOrbit();guardTarget=target;targetLocked=true;lockedMovementBearing();
 }
}
function showCombatLock(){
 const target=targetLocked?guardCameraTarget():null;
 if(!target){if(lockPip)lockPip.visible=false;return}
 if(!lockPip||lockPip.parent!==world){
  lockPip=cone(0,0,0,.125,.19,0xf2cf83,4);lockPip.rotation.z=Math.PI;
 }
 if(!lockPip.userData.enemyInk){lockPip.userData.enemyInk=lockPip.material;lockPip.userData.friendlyInk=lockPip.material.clone();lockPip.userData.friendlyInk.color.setHex(0x91cbbb)}
 lockPip.material=guardTarget?.attention?lockPip.userData.friendlyInk:lockPip.userData.enemyInk;
 lockPip.visible=true;lockPip.position.set(target.x,(target.y??hero.position.y)+1.68,target.z);
}
function beginEvade(side,forward,bearing,sidestep=false,press=null){
 if(guardStep.phase||swing||isPinned()||heroToolBusy()||benchRest||ferry?.passenger)return;
 const braced=targetLocked||guarding()||sidestep;
 const danceDirection=press?.danceDirection??0;
 const moonwalk=moonwalking||Boolean(press?.moonwalk||danceDirection);
 const lateralMoonwalk=moonwalk&&Boolean(side);
 const kind=lateralMoonwalk?'cartwheel':moonwalk?'flip':braced&&side?'hop':braced&&forward>=0?'flip':'roll';
 let angle=!braced&&!side&&!forward?hero.rotation.y:bearing;
 if(lateralMoonwalk){
  angle=hero.rotation.y;
  if(targetLocked&&guardTarget)angle=moonwalkSide?lockedMovementBearing():moonwalkTurnaround?moonwalkLine:angle;
 }
 let x=side,z=forward;
 if(kind==='hop'||lateralMoonwalk)z=0;
 if(kind==='flip'){x=0;z=1}
 if(!x&&!z){x=0;z=-1}
 const mag=Math.hypot(x,z),cs=Math.cos(angle),sn=Math.sin(angle);
 guardStep.x=(cs*x+sn*z)/mag;guardStep.z=(cs*z-sn*x)/mag;
 // A reverse glide launches along its last grounded track, even midway through a bend.
 if(lateralMoonwalk){
  // Carry a little of the incoming track through the sideways takeoff.
  const drift=Math.min(.42,locomotion.speed*.065);
  guardStep.x+=drift*locomotion.dx;guardStep.z+=drift*locomotion.dz;
  const length=Math.hypot(guardStep.x,guardStep.z);
  guardStep.x/=length;guardStep.z/=length;
 }else if(danceDirection){
  guardStep.x=Math.sin(press.danceBearing)*danceDirection;
  guardStep.z=Math.cos(press.danceBearing)*danceDirection;
 }else if(moonwalk&&locomotion.speed>0&&Math.hypot(locomotion.dx,locomotion.dz)>.99){
  guardStep.x=locomotion.dx;guardStep.z=locomotion.dz;
 }
 if(kind==='roll')hero.rotation.y=Math.atan2(-guardStep.x,-guardStep.z);
 const speed=locomotion.speed,duration=lateralMoonwalk?.54:kind==='roll'?.48:kind==='flip'?.465:.31;
 const slope=kind==='roll'&&phase==='desert'?(sandHeight(hero.position.x,hero.position.z)-
  sandHeight(hero.position.x+guardStep.x*2,hero.position.z+guardStep.z*2))/2:0;
 const reach=lateralMoonwalk?2.55:kind==='flip'?2.42:2.08;
 const runSpeed=phase==='desert'?10:7;
 const rollLimit=runSpeed*(1.5+THREE.MathUtils.clamp(slope*.35,-.1,.1));
 Object.assign(guardStep,{kind,press,moonwalk,danceDirection,short:false,blockedLateral:false,glideLanding:false,side:Math.sign(x),time:0,phase:1,duration,reach,
  inputX:x/mag,inputZ:z/mag,rollLimit,
  speed,lateralBearing:angle,launchYaw:braced?angle:hero.rotation.y,gainer:danceDirection<0,cutOnLanding:false,vault:null,sx:hero.position.x,sz:hero.position.z});
 planLowJump();
}
function tryGlideLanding(){
 const step=guardStep;
 if(step.phase!==1||!step.short||step.danceDirection||step.glideLanding||step.vault||step.time<step.duration*.5)return;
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
 if(kind==='cartwheel')return .18*Math.sin(Math.PI*t);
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
 if(step.kind==='cartwheel'){
  const turn=blendAt(t,.15,.94),spread=Math.sin(Math.PI*turn);
  r.body.rotation.z-=step.side*2*Math.PI*turn;
  // Reach overhead with the shield arm. Split the boots as the rim turns down.
  r.arms[0].rotation.z-=Math.PI*spread;
  r.arms[0].rotation.x*=1-spread;r.elbows[0].rotation.x*=1-spread;
  r.shield.rotation.x*=1-spread;
  r.arms[1].rotation.z+=.67*spread;
  for(let i=0;i<2;i++){
   r.hips[i].rotation.z+=(i?1:-1)*.88*spread;
   r.knees[i].rotation.x-=(i===(step.side>0?0:1)?.5:.12)*spread;
  }
  return;
 }
 if(step.kind==='hop')r.body.rotation.z-=step.side*arc*.23;
 else if(step.short)r.body.rotation.x+=(step.moonwalk&&step.gainer?.15:-.12)*arc;
 else r.body.rotation.x+=(flip?1:-1)*Math.PI*2*blendAt(t,flip?.22:.06,flip?.90:.94);
 for(const [i,knee] of r.knees.entries()){
  const fold=tuck*(step.kind==='hop'?(i===(step.side>0?1:0)?.74:.34):1);
  knee.rotation.x-=fold*.96+land*(flip?.30:.19);r.hips[i].rotation.x+=fold*.78+land*(flip?.19:.12);
 }
 r.arms[0].rotation.x+=tuck*.43;r.elbows[1].rotation.x+=tuck*.69;
}
const shieldBashTiming={hit:.083,release:.18,end:.25,repeat:.38};
const shieldBash={time:shieldBashTiming.end,readyAt:0,yaw:0};
function beginShieldBash(){
 if(!guarding()||elapsed<shieldBash.readyAt||guardStep.phase||swordCharge.input||yardTalk||ferry?.passenger)return;
 shieldBash.time=0;shieldBash.readyAt=elapsed+shieldBashTiming.repeat;
 shieldBash.yaw=targetLocked&&guardTarget&&!guardTarget.attention?lockedMovementBearing():hero.rotation.y;
 pendingCut=false;pendingEvade=false;
 if(audio)playFoley('swish',audio.currentTime,171,.29);
}
function tickShieldBash(dt){
 const before=shieldBash.time;
 shieldBash.time=Math.min(shieldBashTiming.end,before+dt);
 if(before>=shieldBashTiming.hit||shieldBash.time<shieldBashTiming.hit||isPinned())return;
 const target=fieldSwordTarget();if(!target?.bash)return;
 const p=hero.position,dx=target.x-p.x,dz=target.z-p.z,range=Math.hypot(dx,dz);
 const height=phase==='desert'?sandHeight(p.x,p.z):p.y;
 const facing=-Math.sin(shieldBash.yaw)*dx-Math.cos(shieldBash.yaw)*dz;
 if(range>1.78||facing<range*.76||Math.abs(target.y-height-.7)>.65||!friendlySight(target)||!target.bash())return;
 shieldKick=.65;flashShieldEdge();
 if(audio)playFoley('rimKnock',audio.currentTime,176,.70);
}
function resetCombat(){
 shieldBash.time=shieldBashTiming.end;shieldBash.readyAt=0;
 clearSwordCharge();resetSpinGesture();
 moonwalking=false;shieldBackwalk=false;moonwalkTurnaround=false;moonwalkSide=0;
 pendingCut=false;pendingEvade=false;targetLocked=false;if(lockPip)lockPip.visible=false;
 swing=0;swordAction.time=0;swordAction.hold=0;guardTarget=null;
 sweptWorld=null;swordWalls.length=0;clearSwordTrace();
 guardStep.phase=0;guardStep.time=0;guardStep.side=0;
}
function lineThrustReady(){
 if(!moonwalkTurnaround)return false;
 const axis=gameKeyboard.movement(keys);
 return axis.x===0&&(axis.z!==0||moonwalkDirectionsOpposed());
}
function setSwordReach(padReach){
 const {glideCut,jump}=swordAction;
 swordAction.padReach=padReach;
 if(padReach)swordAction.running=false;
 swordAction.thrustLine=padReach?(glideCut?moonwalkLine:targetLocked&&guardTarget?lockedMovementBearing():hero.rotation.y):
  glideCut&&padReach!==null&&lineThrustReady()?moonwalkLine:null;
 swordAction.shieldThrust=swordAction.thrustLine!==null&&shieldHeld();
 swordAction.thrustPitch=0;
 if(swordAction.thrustLine!==null&&targetLocked){
  const target=fieldSwordTarget();
  if(target){
   const range=Math.hypot(target.x-hero.position.x,target.z-hero.position.z);
   swordAction.thrustPitch=THREE.MathUtils.clamp(Math.atan2(target.y-hero.position.y-1.15,range),-.64,.54);
  }
 }
 swordAction.window=swordAction.thrustLine!==null?thrustTiming:jump?jumpCutTiming:swordTiming;
}
function beginSwordCut(slideSpeed=0,link=false,jump=false,glideCut=false,padReach=0){
 if((swing&&!link)||isPinned()||guardStep.phase||(phase==='desert'&&ferry?.passenger))return false;
 setSwordStowed(false);
 const runningLink=link&&swordAction.running;
 if(link)cutPoseAt(swordAction.time,swordLinkPose);
 swordAction.spin=0;
 swordAction.returnCut=link;swordAction.jump=jump;swordAction.glideCut=glideCut;
 setSwordReach(padReach);
 swordAction.blocked=false;
 swordAction.slideSpeed=slideSpeed;swordAction.sliding=slideSpeed>0;
 const move=gameKeyboard.movement(keys);
 swordAction.running=!jump&&(!link||runningLink)&&!glideCut&&!swordAction.sliding&&
  swordAction.thrustLine===null&&!shieldHeld()&&!targetLocked&&Math.hypot(move.x,move.z)>.4&&locomotion.speed>5.7;
 swordWalls.length=0;
 swing=swordTiming.end;swordAction.time=0;swordAction.previous=0;
 swordAction.hold=0;swordAction.hit=false;swordAction.hitAt=-1;swordAction.entered=false;
 readSwordEdge(previousRoot,previousTip);
 return true;
}
function jumpSwordChord(){
 const move=gameKeyboard.movement(keys);
 if(moonwalking){
  return moonwalkTurnaround&&moonwalkTravel<0&&move.z<0&&(move.x>0||keys.has('mouseGuard'));
 }
 return (shieldHeld()||targetLocked)&&(gameKeyboard.padActive?move.z<-.55&&Math.abs(move.x)<.24:move.z<0&&move.x===0);
}
function beginJumpCut(){
 if(!jumpSwordChord()||yardTalk||heroToolBusy()||benchRest)return false;
 if(!beginSwordCut(0,false,true))return false;
 swordAction.jumpLine=moonwalking?moonwalkLine:null;
 swordAction.holdCamera=!targetLocked;
 if(targetLocked&&guardTarget)hero.rotation.y=lockedMovementBearing();
 else{
  recenterYaw=null;
  swordAction.cameraBearing=visibleCameraBearing();
 }
 pendingCut=false;pendingEvade=false;
 return true;
}
function jumpCutArc(){
 if(!swing||!swordAction.jump)return 0;
 const t=Math.min(1,swordAction.time/jumpCutTiming.landing);
 return 4*t*(1-t);
}
function guardIsSet(dx,dz){
 const length=Math.hypot(dx,dz);
 return guarding()&&(shieldBash.time<.04||shieldBash.time>=.15)&&guardStep.phase!==1&&guardBlend>.42&&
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
 return !guardTarget.attention&&phase==='desert'&&hopper?.state==='air'&&
  guardTarget!==headraceGuardTarget()&&!fieldEnemyOwnsTarget(guardTarget)?hopper.root.position:guardTarget;
}
function updateCombatFacing(dt){
 if(targetLocked){
  if(guardTarget?.attention)guardTarget=targets.includes(guardTarget)&&friendlyLabel(guardTarget)?guardTarget:null;
  else if(fieldEnemyOwnsTarget(guardTarget))guardTarget=fieldEnemyGuardTarget(guardTarget);
 else guardTarget=phase==='desert'?basinEncounterGuardTarget():focusCombatTarget();
  if(!guardTarget||Math.hypot(guardTarget.x-hero.position.x,guardTarget.z-hero.position.z)>14)releaseCombatLock();
  else if((!swing||swordAction.glideCut||swordAction.jump&&swordAction.jumpLine!=null||!swordAction.jump&&swordAction.time<swordTiming.ready*.65)&&!guardStep.phase){
   const turn=arcDelta(lockedMovementBearing(),hero.rotation.y);
   hero.rotation.y+=THREE.MathUtils.clamp(turn,-12*dt,12*dt);
  }
 }
 showCombatLock();
}
function stepCombatMovement(dt,motion,travelX,travelZ){
 const p=hero.position;
 if(shieldBash.time<shieldBashTiming.release){
  motion.speed=0;
  const from=shieldBash.time,to=from+dt,hit=shieldBashTiming.hit;
  const stride=.28*(blendAt(to,.015,hit)-blendAt(from,.015,hit));
  const x=p.x-Math.sin(shieldBash.yaw)*stride,z=p.z-Math.cos(shieldBash.yaw)*stride;
  const target=targetLocked&&!guardTarget?.attention?guardTarget:null;
  if(stride&&canWalk(x,z)&&(!target||Math.hypot(target.x-x,target.z-z)>.82)){p.x=x;p.z=z}
  return true;
 }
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
   const magnitude=Math.hypot(travelX,travelZ);
   const free=!targetLocked&&!shieldHeld()&&!roll.moonwalk;
   if(free&&magnitude>.12){
    const error=arcDelta(Math.atan2(-travelX,-travelZ),hero.rotation.y);
    const limit=4.6*dt*blendAt(roll.time/roll.duration,.42,.92);
    hero.rotation.y+=THREE.MathUtils.clamp(error,-limit,limit);
    roll.x=-Math.sin(hero.rotation.y);roll.z=-Math.cos(hero.rotation.y);
   }
   const driving=free?magnitude>.15&&(travelX*roll.x+travelZ*roll.z)>magnitude*.45:
    input.x*roll.inputX+input.z*roll.inputZ>.5;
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
   if(guardStep.kind==='cartwheel')guardStep.kind='hop';
   guardStep.short=true;
   guardStep.duration=guardStep.kind==='hop'?.20:.22;
   guardStep.reach=guardStep.kind==='hop'?1.25:1.19;
   guardStep.sx=p.x;guardStep.sz=p.z;planLowJump();
  }

  // Retain the W press even if it falls between game ticks. During a
  // moonwalk it can reverse the glide without requiring S to be released.
  const step=guardStep;
  const forwardTap=step.press?.forwardTap&&(step.moonwalk||!step.short);
  if(step.kind==='flip'&&!step.danceDirection&&!step.gainer&&step.time<=.125&&!targetLocked&&!shieldHeld()&&forwardTap){
   step.x=step.moonwalk?-step.x:-Math.sin(step.launchYaw);
   step.z=step.moonwalk?-step.z:-Math.cos(step.launchYaw);
   step.gainer=true;step.sx=p.x;step.sz=p.z;planLowJump();
  }
  const before=guardStep.time;
  guardStep.time+=dt*(guardStep.glideLanding?2:1);
  if(guardStep.phase===1){
   const travel=guardStep.reach*(jumpTravel(guardStep,guardStep.time)-jumpTravel(guardStep,before));
   const startX=p.x,startZ=p.z;
   const slices=Math.max(1,Math.ceil(travel/.14));
   for(let i=0;i<slices;i++){
    const px=p.x+travel*guardStep.x/slices,pz=p.z+travel*guardStep.z/slices;
    if(!canWalk(px,pz,guardStep.vault)){
     if(guardStep.moonwalk&&guardStep.side)guardStep.blockedLateral=true;
     break;
    }
    p.x=px;p.z=pz;
   }
   if(guardStep.time+1e-8>=guardStep.duration){
    if(guardStep.vault&&!canWalk(p.x,p.z)){p.x=guardStep.sx;p.z=guardStep.sz}
    const stick=gameKeyboard.movement(keys);
    const continuing=(guardStep.kind==='hop'||guardStep.kind==='cartwheel')?stick.x*guardStep.side>0:guardStep.gainer?stick.z<0:stick.z>0;
    if(!guardStep.blockedLateral&&(continuing||guardStep.cutOnLanding)){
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
 if(swordAction.spin){motion.speed=0;return true}
 if(swordAction.glideCut){
  if(!swordAction.hold&&!swordAction.blocked)return false;
  motion.speed=0;return true;
 }
 // A running cut rides the locomotion step. Hard contact still stops the hero.
 if(swordAction.running&&!swordAction.blocked)return false;
 if(swordAction.time>=swordTiming.recover+.045&&!swordAction.sliding&&!swordAction.jump)return false;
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
 if(swordAction.blocked)return true;
 const t=swordAction.time;
 if(swordAction.jump){
  const travel=2.40*(blendAt(t+dt,0,jumpCutTiming.landing)-blendAt(t,0,jumpCutTiming.landing));
  const line=swordAction.jumpLine??hero.rotation.y;
  const dx=-Math.sin(line),dz=-Math.cos(line);
  const parts=Math.ceil(travel/.11);
  for(let i=0;i<parts;i++){
   const x=p.x+dx*travel/parts,z=p.z+dz*travel/parts;
   if(!canWalk(x,z)||(targetLocked&&guardTarget&&Math.hypot(x-guardTarget.x,z-guardTarget.z)<.76))break;
   p.x=x;p.z=z;
  }
  return true;
 }
 const distance=swordAction.padReach||(swordAction.returnCut?.31:.55);
 const advance=distance*(blendAt(t+dt,.065,.27)-blendAt(t,.065,.27));
 if(targetLocked&&guardTarget&&Math.hypot(p.x-guardTarget.x,p.z-guardTarget.z)<.92)return true;
 if(advance){
  const line=swordAction.thrustLine??hero.rotation.y;
  const px=p.x-Math.sin(line)*advance,pz=p.z-Math.cos(line)*advance;
  if(canWalk(px,pz)){p.x=px;p.z=pz}
 }
 return true;
}
function readSwordEdge(root,tip){
 sword.updateWorldMatrix(true,false);
 root.set(0,0,-.28).applyMatrix4(sword.matrixWorld);
 tip.set(0,0,-1.17).applyMatrix4(sword.matrixWorld);
 if(swing&&swordAction.spin>1)tip.sub(root).multiplyScalar(swordAction.spin===3?1.45:1.19).add(root);
}
function advanceCombat(dt){
 tickShieldBash(dt);
 const window=swordAction.window??swordTiming;
 if(phase==='desert'&&sweptWorld===world&&swordAction.time>=window.edge)sweptWorld=null;
 if(!swing)return;
 if(isPinned()){swing=0;if(phase==='desert')sweptWorld=null;return}
 if(swordAction.hold>0){const used=Math.min(dt,swordAction.hold);swordAction.hold-=used;dt-=used}
 swordAction.previous=swordAction.time;
 swordAction.time=Math.min(swordTiming.end,swordAction.time+dt*(swordAction.glideCut?2.25:1));
 swing=swordTiming.end-swordAction.time;
 if(swordAction.previous<window.ready&&swordAction.time>=window.ready){
  swordAction.entered=true;
  if(audio)playFoley('swish',audio.currentTime,swordAction.spin?148:swordAction.jump?164:swordAction.returnCut?221:swordAction.running?178:196,swordAction.spin?.58:.44);
  if(audio&&swordAction.spin)playFoley('swish',audio.currentTime+.115,swordAction.spin===3?197:226,.36);
 }
 if(swordAction.jump&&swordAction.previous<jumpCutTiming.landing&&swordAction.time>=jumpCutTiming.landing&&audio)
  playFoley('heel',audio.currentTime,163,.23);
}
function resolveSwordContact(){
 if(!swing)return;
 const window=swordAction.window;
 if(swordAction.entered){
  swordAction.entered=false;
  if(phase==='desert'){
   sweptWorld=world;oldBladeRoot.copy(previousRoot);oldBladeEnd.copy(previousTip);
  }
  collectSwordWalls();
  knockAtDoor();
  if(typeof fixture!=='undefined')fixture?.hit();
 }
 readSwordEdge(contactRoot,contactTip);
 const a=swordAction.previous,b=swordAction.time;
 const active=!swordAction.hit&&a<window.edge&&b>=window.ready;
 const target=active?fieldSwordTarget():null;
 if(active){
  // Sample only the live edge. A nearer wall takes the cut before an enemy behind it.
  const first=THREE.MathUtils.clamp((window.ready-a)/(b-a||1),0,1);
  const last=THREE.MathUtils.clamp((window.edge-a)/(b-a||1),0,1);
  const travel=Math.max(previousTip.distanceTo(contactTip),previousRoot.distanceTo(contactRoot));
  const samples=Math.max(1,Math.ceil(travel/.12));
  if(target)sweepTarget.set(target.x,target.y,target.z);
  for(let i=0;i<=samples;i++){
   const t=THREE.MathUtils.lerp(first,last,i/samples);
   sweepRoot.lerpVectors(previousRoot,contactRoot,t);
   sweepSpan.lerpVectors(previousTip,contactTip,t).sub(sweepRoot);
   const span=sweepSpan.length();
   if(span<.001)continue;
   const along=target?THREE.MathUtils.clamp(sweepOffset.subVectors(sweepTarget,sweepRoot).dot(sweepSpan)/(span*span),0,1):1;
   sweepOffset.copy(sweepRoot).addScaledVector(sweepSpan,along);
   const hitsTarget=target&&sweepOffset.distanceToSquared(sweepTarget)<=target.radius**2;
   if(swordWalls.length){
    swordRay.set(sweepRoot,wallDirection.copy(sweepSpan).multiplyScalar(1/span));
    swordRay.far=span*(hitsTarget?along:1);swordWallHit.length=0;
    swordRay.intersectObjects(swordWalls,false,swordWallHit);
    if(swordWallHit.length){
     landSwordContact(swordWallHit[0].point,true,true);break;
    }
   }
   if(hitsTarget){landSwordContact(sweepOffset,target.hard);target.hit();break}
  }
 }
 if(active&&!swordAction.blocked&&b>a)markSwordTrace(contactRoot,contactTip);
 previousRoot.copy(contactRoot);previousTip.copy(contactTip);
}

function collectSwordWalls(){
 const p=hero.position;
 world.traverseVisible(node=>{
  if(!node.userData.swordWall)return;
  node.updateWorldMatrix(true,false);
  if(!node.geometry.boundingSphere)node.geometry.computeBoundingSphere();
  const sphere=node.geometry.boundingSphere;
  wallCenter.copy(sphere.center).applyMatrix4(node.matrixWorld);
  const range=2.9+sphere.radius*node.matrixWorld.getMaxScaleOnAxis();
  if(wallCenter.distanceToSquared(p)<range*range)swordWalls.push(node);
 });
}
function landSwordContact(point,hard,stone=false){
 swordAction.hit=true;
 swordAction.hitAt=swordAction.time;
 swordAction.hold=hard?.064:.039;
 if(hard){
  swordAction.blocked=true;swordAction.slideSpeed=0;
  if(sweptWorld===world)sweptWorld=null;
 }
 emitContactCel(point,Boolean(hard));
 if(stone&&audio)playFoley('filmTick',audio.currentTime,185,.17);
 if(audio)playFoley(stone?'block':hard?'chain':'drum',audio.currentTime,stone?232:hard?252:207,hard?.27:.25);
}
