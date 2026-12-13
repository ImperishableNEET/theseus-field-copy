'use strict';
let swordStowed=false;
const shieldBackPosition=new THREE.Vector3(.045,.31,.235);
const shieldBackRotation=new THREE.Quaternion().setFromEuler(new THREE.Euler(-.08,Math.PI,.14));
let rig, guardBlend=0, gait=0, gaitWeight=0, proneBlend=0, shieldKick=0;
function taper(parent,x,y,z,top,bottom,height,depth,color,sides=8){
 const m=mesh(geo(['taper',top,bottom,height,sides].join('/'),()=>new THREE.CylinderGeometry(top,bottom,height,sides)),color,x,y,z,parent);
 m.scale.z=depth;return m;
}
// Tailor each articulated limb as a single painted shell. Adjacent bands share
// a ring. Only the two exposed ends need a cap, even when the knee bends.
function limbShell(parent,name,rings,depth){
 headPart(parent,name,(tri,quad)=>{
  const sides=8,loops=rings.map(([y,r])=>Array.from({length:sides},(_,i)=>{
   const a=i*Math.PI*2/sides;
   return [Math.sin(a)*r,y,Math.cos(a)*r*depth];
  }));
  for(let row=0;row<loops.length-1;row++)for(let i=0;i<sides;i++){
   const n=(i+1)%sides,lo=loops[row],hi=loops[row+1];
   quad(lo[i],lo[n],hi[n],hi[i],rings[row][2],[lo[i][0]+lo[n][0],0,lo[i][2]+lo[n][2]]);
  }
  const bottom=loops[0],top=loops.at(-1);
  for(let i=1;i<sides-1;i++){
   tri(bottom[0],bottom[i],bottom[i+1],rings[0][2],[0,-1,0]);
   tri(top[0],top[i],top[i+1],rings.at(-2)[2],[0,1,0]);
  }
 });
}
// The sleeve spans two rigid display-list transforms. Its shoulder ring stays
// in arm space and its cuff rings move as a unit with the forearm.
function makeSurveyorSleeve(arm,elbow,side,moss){
 const sides=8,positions=[],colors=[],indices=[],paint=new THREE.Color();
 function ring(y,r,color){
  const start=positions.length/3;paint.setHex(color);
  for(let i=0;i<sides;i++){
   const a=i*Math.PI*2/sides;positions.push(r*Math.sin(a),y,r*.92*Math.cos(a));
   colors.push(paint.r,paint.g,paint.b);
  }
  return start;
 }
 function band(top,bottom){
  for(let i=0;i<sides;i++){
   const n=(i+1)%sides;indices.push(bottom+i,bottom+n,top+n,bottom+i,top+n,top+i);
  }
 }
 const shoulder=ring(.04,.16,moss),upper=ring(-.105,.136,moss);
 band(shoulder,upper);
 // Rings below this point are authored in elbow space. Duplicate the seam
 // vertices for the change of paint across the woven cuff.
 const lower=ring(-.068,.107,moss),cuff=ring(-.068,.107,0xb6aa83);
 const hem=ring(-.102,.105,0xb6aa83),inside=ring(-.102,.07,0xb6aa83);
 band(upper,lower);band(cuff,hem);band(hem,inside);
 for(let i=1;i<sides-1;i++)indices.push(shoulder,shoulder+i,shoulder+i+1);
 const geometry=geo('surveyor articulated sleeve/'+side,()=>{
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(indices);
  g.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,-.17,0),.35);
  return g;
 });
 const sleeve=new THREE.Mesh(geometry,carvedHeadMaterial),v=new THREE.Vector3();
 const previous=new THREE.Quaternion(0,0,0,0);
 sleeve.name='Sleeve and cuff';
 // Tool IK and mounted poses can both run after the normal animation pass.
 // Both renderers update scene matrices after all those poses have settled.
 sleeve.updateMatrixWorld=function(force){
  if(!previous.equals(elbow.quaternion)){
   const attr=geometry.attributes.position;
   for(let i=lower;i<attr.count;i++){
    v.fromArray(positions,i*3).applyQuaternion(elbow.quaternion).add(elbow.position);
    attr.setXYZ(i,v.x,v.y,v.z);
   }
   attr.needsUpdate=true;geometry.computeVertexNormals();previous.copy(elbow.quaternion);
  }
  THREE.Mesh.prototype.updateMatrixWorld.call(this,force);
 };
 arm.add(sleeve);
}
function kite(parent,w,h,thick,color,z){
 const geometry=geo(['kite',w,h,thick].join('/'),()=>{
 const s=new THREE.Shape();s.moveTo(0,h*.51);s.lineTo(-w*.5,h*.33);s.lineTo(-w*.45,-h*.13);s.quadraticCurveTo(-w*.3,-h*.33,0,-h*.5);s.quadraticCurveTo(w*.3,-h*.33,w*.45,-h*.13);s.lineTo(w*.5,h*.33);s.closePath();
 return new THREE.ExtrudeGeometry(s,{depth:thick,bevelEnabled:false,curveSegments:2});
 });
 return mesh(geometry,color,0,0,z,parent);
}
// Each joint is a rigid display list. Static buckles and painted panels are
// folded into that list; eyes, cloth morphs, heraldry and moving pivots stay live.
function packHeroJoints(pivots,prefix='surveyor joint/'){
 const mobile=new Set(pivots);
 for(const [number,joint] of pivots.entries()){
  const parts=[];
  function visit(parent){
   for(const child of parent.children){
    if(mobile.has(child))continue;
    if(child.isMesh&&child.material?.color&&!Array.isArray(child.material)&&
       !child.material.map&&!child.morphTargetInfluences)parts.push(child);
    visit(child);
   }
  }
  visit(joint);if(parts.length<2)continue;
  const geometry=geo(prefix+number,()=>{
   joint.updateWorldMatrix(true,true);
   const inverse=joint.matrixWorld.clone().invert(),local=new THREE.Matrix4();
   const position=[],color=[],index=[],v=new THREE.Vector3(),tint=new THREE.Color();
   for(const part of parts){
    local.multiplyMatrices(inverse,part.matrixWorld);
    const g=part.geometry,attr=g.attributes.position,paint=g.attributes.color,base=position.length/3;
    for(let i=0;i<attr.count;i++){
     v.fromBufferAttribute(attr,i).applyMatrix4(local);position.push(v.x,v.y,v.z);
     tint.copy(part.material.color);
     if(paint){tint.r*=paint.getX(i);tint.g*=paint.getY(i);tint.b*=paint.getZ(i)}
     color.push(tint.r,tint.g,tint.b);
    }
    for(let i=0,n=g.index?.count??attr.count;i<n;i++)index.push(base+(g.index?g.index.getX(i):i));
   }
   const packed=new THREE.BufferGeometry();
   packed.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
   packed.setAttribute('color',new THREE.Float32BufferAttribute(color,3));
   packed.setIndex(index);packed.computeVertexNormals();return packed;
  });
  for(const part of parts)part.removeFromParent();
  joint.add(new THREE.Mesh(geometry,carvedHeadMaterial));
 }
}
function makeHero(x,z){
 resetHeroTool();
 hero=group(x,0,z);carryLantern();gait=guardBlend=gaitWeight=proneBlend=shieldKick=0;resetCombat();
 const skin=0xedb788,moss=0x58884b,leather=0x514338;
 const body=group(0,.86,0,hero),chest=group(0,0,0,body),head=group(0,.74,0,chest);
 taper(chest,0,.562,.006,.112,.126,.22,.86,0xb68465);
 const knees=[],hips=[],boots=[],arms=[],elbows=[];
 const {hem,panels,sheath}=makeFieldCoat(chest,body);
 box(0,.107,-.226,.125,.073,.031,0xcfad69,body);
 box(0,.107,-.244,.075,.034,.012,0x775838,body);
 for(const side of [-1,1]){
 const hip=group(side*.16,-.12,0,body),knee=group(0,-.36,0,hip),boot=group(0,-.34,0,knee);
 limbShell(hip,'Trouser and knee',[[-.368,.102,skin],[-.253,.105,0x46565e],[-.195,.14,0x526067],[.015,.152]],1.03);
 limbShell(knee,'Boot shaft',[[-.307,.108,0x49433e],[-.193,.124,0xa08a71],[-.160,.128,leather],
  [-.083,.135,0x665341],[.007,.144]],.97);
 rock(0,-.002,-.066,.145,.111,.23,0x4c4540,boot);
 box(0,-.076,-.064,.222,.056,.298,0x493328,boot);boots.push(boot);
 hips.push(hip);knees.push(knee);
 const arm=group(side*.34,.49,-.01,chest),elbow=group(0,-.255,0,arm);
 taper(elbow,0,-.13,0,.099,.085,.27,.92,0x82563a,6);rock(0,-.26,-.02,.105,.11,.108,skin,elbow);
 arms.push(arm);elbows.push(elbow);
 }
 const {eyes,hat,pin,hair}=makeCarvedHead(head);
 // Both props attach to the hands. The guard hangs vertically as the elbow bends.
 const shield=group(0,-.26,-.09,elbows[0]);shield.name='Forward shield';
 kite(shield,.64,.78,.07,0xc5b48a,-.05);kite(shield,.54,.66,.025,0x43546a,-.081);
 paintReedShield(shield);
 rock(0,-.235,-.092,.030,.032,.018,0xceb77a,shield);
 sword=group(0,-.265,-.03,elbows[1]);box(0,0,-.12,.08,.09,.27,leather,sword);box(0,0,-.255,.33,.07,.08,0xbda36c,sword);
 forgedBlade(sword);rock(0,0,.041,.064,.052,.068,0xab8751,sword);
 for(const side of [-1,1]){
  box(side*.132,-.012,-.261,.101,.047,.093,0x96784e,sword).rotation.y=side*.41;
 }

 const hilt=group(0,.052,0,sheath);
 box(0,.02,0,.33,.07,.08,0xbda36c,hilt);
 box(0,.17,0,.08,.27,.09,leather,hilt);
 rock(0,.323,0,.064,.068,.052,0xab8751,hilt);
 packHeroJoints([body,chest,head,hat,pin,hem,...hips,...knees,...boots,...arms,...elbows,shield,sword,
  ...eyes.flatMap(eye=>[eye.socket,eye.iris]),hilt]);
 for(let i=0;i<arms.length;i++)makeSurveyorSleeve(arms[i],elbows[i],i,moss);
 rig={hilt,shieldRest:0,shieldCarry:swordStowed?1:0,gearBeat:0,body,chest,head,hat,hem,panels,pin,hair,hips,knees,boots,arms,elbows,shield,eyes,
  contacts:hips.map(()=>({held:false,x:0,z:0,yaw:0,goal:new THREE.Vector3()})),cut:0,speed:0,capDrag:0,clothDrag:0,lastX:x,lastZ:z,forward:1,lateral:0,
  lastFacing:hero.rotation.y,neckTurn:0,hold:0,still:0,eyeAngle:0,blinkClock:0,blinkIndex:0};animateHero(0,0,false);
}
function poseHeroWind(dt){
 if(!dt||phase!=='desert')return;
 const p=hero.position,yaw=hero.rotation.y,wind=fieldWindAt(p.x,p.z);
 const cos=Math.cos(yaw),sin=Math.sin(yaw);
 const side=wind.x*cos-wind.z*sin,back=wind.x*sin+wind.z*cos;
 const force=blendAt(wind.speed+.7*wind.gust,1.4,16);
 const flutter=force*(.86+.14*Math.sin(elapsed*10.2)+.09*Math.sin(elapsed*16.3));
 const flex=rig.hair.morphTargetInfluences,rate=1-Math.exp(-dt*8);
 flex[0]+=(side*flutter-flex[0])*rate;
 flex[1]+=(back*flutter-flex[1])*rate;
 // The coat responds after its gait and attack poses are composed.
 rig.hem.rotation.x-=.21*back*flutter;
 rig.hem.rotation.z+=.24*side*flutter;
}
function setSwordStowed(stowed){
 if(swordStowed===stowed)return;
 swordStowed=stowed;rig.gearBeat=.23;
 sword.visible=!stowed;rig.hilt.visible=stowed;
 if(audio&&soundOn)playFoley('bladeScrape',audio.currentTime,stowed?156:212,.13);
}
function canPutAway(){
 if(swordStowed||!hero?.visible||swing||swordCharge.input||guardStep.phase||shieldHeld()||targetLocked||
    moonwalking||moonwalkTurnaround||isPinned()||ferry?.passenger||heroToolBusy()||benchRest||surveyLook)return false;
 const {x,z}=gameKeyboard.movement(keys);
 return rig.still>.28&&Math.hypot(x,z)<.12&&locomotion.speed<.4;
}
function shieldHeld(){return keys.has('shift')||keys.has('f')||keys.has('mouseGuard')}
function guarding(){return !riding&&shieldHeld()&&(swing<=0||swordAction.shieldThrust)&&swordCharge.time<.18&&!isPinned()&&!heroToolBusy()&&!benchRest}
function animateFace(dt,moving,attack){
 const r=rig,head=r.head;
 const angle=hero.rotation.y-r.lastFacing;
 const turn=Math.atan2(Math.sin(angle),Math.cos(angle));
 r.lastFacing=hero.rotation.y;
 const atEase=!moving&&!guarding()&&!swing&&!isPinned();
 r.still=atEase?r.still+dt:0;
 if(dt>0&&Math.abs(turn)>dt*8){
  r.neckTurn=THREE.MathUtils.clamp(r.neckTurn-turn,-.77,.77);
  r.hold=.095;
 }
 r.hold=Math.max(0,r.hold-dt);
 // During a turn the eyes acquire the next heading before the neck catches up.
 // At rest the gaze settles just past the camera if it enters the surveyor's visual field.
 const toCamera=Math.atan2(hero.position.x-camera.position.x,hero.position.z-camera.position.z)-hero.rotation.y;
 const bearing=Math.atan2(Math.sin(toCamera),Math.cos(toCamera));
 const visible=Math.abs(bearing)<1.45;
 const settled=THREE.MathUtils.smoothstep(r.still,.65,1.5);
 const restAngle=visible?THREE.MathUtils.clamp(bearing*.58+.09,-.54,.54):.26;
 if(r.hold===0)r.neckTurn+=(restAngle*settled-r.neckTurn)*(1-Math.exp(-dt*(moving?5.8:3.1)));
 const focus=visible?THREE.MathUtils.clamp(bearing-r.neckTurn+.12,-.8,.8):.19;
 const eyeTarget=settled*focus-(1-settled)*r.neckTurn;
 r.eyeAngle+=(eyeTarget-r.eyeAngle)*(1-Math.exp(-dt*21));
 head.rotation.y=r.neckTurn+.037*Math.sin(gait)*gaitWeight-.16*attack;
 head.rotation.x=.06*gaitWeight-.13*guardBlend+.042*settled;
 head.rotation.z=.023*settled;
 const intervals=[4.9,7.2,3.7,6.4];
 r.blinkClock+=dt;
 const blink=r.blinkClock-intervals[r.blinkIndex];
 for(const [i,eye] of r.eyes.entries()){
  const t=blink-i*.022;
  const shut=t<0?0:t<.058?t/.058:Math.max(0,1-(t-.058)/.116);
  eye.socket.scale.y=1-.96*shut;
  eye.iris.position.x=-.027*r.eyeAngle;
 }
 if(blink>.21){r.blinkClock=0;r.blinkIndex=(r.blinkIndex+1)%intervals.length}
 // A shallow breath subsides into a held pose between cycles.
 const breath=Math.sin(Math.min(r.still%4.7,2.7)*Math.PI/2.7);
 r.body.position.y+=.018*breath*settled;
 return settled;
}
// Author the ankle trajectory in the hip frame, but keep the sole in world space
// throughout stance. A pivot can then swing the belt around the planted boot.
const bootOffset=new THREE.Vector3(),bootAim=new THREE.Quaternion(),legOrientation=new THREE.Quaternion();
const bootAngles=new THREE.Euler(0,0,0,'YXZ');
function plotBoot(i,run,strideLength,ground,dt){
 const r=rig,contact=r.contacts[i],side=i===0?-1:1,weight=gaitWeight*(1-proneBlend);
 const phase=THREE.MathUtils.euclideanModulo(gait/(Math.PI*2)+.25+i*.5,1);
 const reach=(.34+.155*run)*(1-.48*guardBlend),plant=2*reach/strideLength;
 const stance=phase<plant;
 contact.stance=stance;
 let z,pitch,lift=0;
 if(stance){
  const t=phase/plant;
  z=(2*t-1)*reach;
  pitch=(1-blendAt(t,0,.23))*.19-blendAt(t,.73,1)*(.33+.16*run);
 }else{
  const t=(phase-plant)/(1-plant);
  // Toe-off, a high folded knee, then a fast forward swing and a low reach.
  const pass=blendAt(t,.08,.89);
  z=reach*(1-2*pass)+(.08+.10*run)*Math.sin(t*Math.PI*2);
  const arc=Math.sin(Math.PI*Math.pow(t,.79));
  lift=(.12+.24*run)*arc*arc;
  pitch=-(.33+.16*run)*(1-blendAt(t,.15,.54))+.19*blendAt(t,.59,.91);
 }
 if(moonwalking){
  // The toe-bearing boot moves forward under the retreating body, while the flat boot slides back.
  const flat=phase<.5,t=flat?phase*2:phase*2-1;
  const heel=flat?0:blendAt(t,0,.19)*(1-blendAt(t,.80,1));
  const progress=flat?blendAt(t,0,1):t;
  z=(flat?progress-.5:.5-progress)*.80;
  pitch=-.83*heel;
  lift=.09*Math.abs(r.lateral)*heel; // Small clearance as the trailing toe steps across.
  // The boot solver lifts the ankle around the toe as the heel rises.
 }
 z*=weight;pitch*=weight*r.forward;
 let x=r.hips[i].position.x+side*Math.max(-.098,-side*z*r.lateral)+side*.22*lift*Math.abs(r.lateral);
 z*=r.forward;
 const s=Math.sin(hero.rotation.y),c=Math.cos(hero.rotation.y),p=hero.position;
 const grounded=phaseIsGrounded();
 if(!stance)contact.unloaded=false;
 // When a new travel direction takes the hip beyond the old toe, push off
 // early. Carry that departure pose into the swing instead of dragging the toe.
 if(contact.held&&stance){
  const dx=contact.x-p.x,dz=contact.z-p.z;
  const radial=Math.hypot(c*dx-s*dz-r.body.position.x-r.hips[i].position.x,s*dx+c*dz);
  if(radial>.58&&Math.abs(r.cut)>.23){
   contact.unloaded=true;contact.release=0;
   contact.releaseX=c*dx-s*dz-x;contact.releaseZ=s*dx+c*dz-z+.064;
  }
 }
 const held=!moonwalking&&stance&&grounded&&weight>.32&&!contact.unloaded;
 if(contact.release!==undefined){
  contact.release+=dt;
  const t=Math.min(1,contact.release/.13),fade=1-blendAt(t,0,1);
  x+=contact.releaseX*fade;z+=contact.releaseZ*fade;
  lift+=.14*Math.sin(Math.PI*t);pitch-=.28*Math.sin(Math.PI*t);
  if(t===1)contact.release=undefined;
 }
 // The anchor is the projected centre of the sole, slightly forward of the ankle.
 bootOffset.set(0,-.104,-.064).applyAxisAngle(bootPitchAxis,pitch);
 if(held&&!contact.held){
  const tread=z+bootOffset.z;
  contact.x=p.x+c*x+s*tread;contact.z=p.z-s*x+c*tread;contact.yaw=hero.rotation.y;
 }
 contact.held=held;
 const yaw=held?THREE.MathUtils.clamp(arcDelta(contact.yaw,hero.rotation.y),-1.4,1.4):0;
 if(held){
  const dx=contact.x-p.x,dz=contact.z-p.z;
  x=c*dx-s*dz-bootOffset.z*Math.sin(yaw);
  z=s*dx+c*dz-bootOffset.z*Math.cos(yaw);
 }
 const tx=held?contact.x:p.x+c*x+s*z,tz=held?contact.z:p.z-s*x+c*z;
 const rise=grounded&&weight>.02?THREE.MathUtils.clamp(bootFloor(tx,tz)-ground,-.20,.20):0;
 const roll=Math.max(0,-Math.sin(pitch)*.21,Math.sin(pitch)*.084);
 contact.goal.set(x,.104+roll+lift*weight+rise,z);
 contact.pitch=pitch;contact.localYaw=yaw;
}
const bootPitchAxis=new THREE.Vector3(1,0,0);
const swordWrist=new THREE.Quaternion(),wristParent=new THREE.Quaternion();
const swordAngles=new THREE.Euler(0,0,0,'YXZ');
const cutPoses=[
 // Time, pelvis twist, lean, shoulder pitch/yaw/roll, elbow, blade pitch/yaw/roll.
 [0,                 0,   0, .30,    0,-.09,.42, .10,    0, 0],
 [swordTiming.ready,-.49,-.11,.78,-1.03, .66,.83, .44,-1.73,-.34],
 [.211,              .16, .14,1.52,-.14, .08,.12,-.18, -.22,-.10],
 [swordTiming.edge, .64, .17,1.16, .37,-.70,.39,-.48, 1.38, .26],
 [swordTiming.recover,.39,.04,.94,.39,-.56,.71,-.24, 1.17, .19],
 [swordTiming.end,     0,   0,.30,   0,-.09,.42, .10,    0, 0]
];
// The travelling attack shows the point first, then the shoulder catches up.
const runningCutPoses=[
 [0,0,0,.30,0,-.09,.42,.10,0,0],
 [.063,-.19,-.08,.60,-.27,.26,1.27,.33,-.40,-.16],
 [swordTiming.ready,-.29,.04,.84,-.40,.34,1.18,.15,-.33,-.20],
 [.211,.20,.24,1.62,-.02,.13,.08,-.03,-.05,-.10],
 [swordTiming.edge,.44,.19,1.46,.25,-.24,.23,-.27,.49,.13],
 [swordTiming.recover,.31,.09,.96,.33,-.38,.68,-.23,.76,.17],
 [swordTiming.end,0,0,.30,0,-.09,.42,.10,0,0]
];
// Draw the sword elbow back, present the point, then unfold and withdraw on the same line.
const glideThrustPoses=[
 cutPoses[0],
 [thrustTiming.ready,-.24,-.06,-.30,.05,-.14,1.72, .04,0,-.14],
 [thrustTiming.edge, .29, .22,1.62,.04,-.06, .07,-.05,0,-.12],
 [.323,              .27, .19,1.53,.04,-.07, .15,-.05,0,-.12],
 [swordTiming.recover,.06,.03,.54,.03,-.09,.98,.02,0,-.10],
 cutPoses[cutPoses.length-1]
];
// A high guard on takeoff, then the edge drops ahead of the landing feet.
const jumpCutPoses=[
 [0,0,0,.30,0,-.09,.42,.10,0,0],
 [.135,-.22,-.12,.94,-.38,.57,1.36,1.38,-.18,-.28],
 [jumpCutTiming.ready,-.14,-.13,1.56,-.19,.40,.91,1.09,-.12,-.20],
 [.297,.16,.27,1.72,.03,.11,.14,-.32,.05,.03],
 [jumpCutTiming.edge,.25,.32,1.34,.19,-.13,.42,-.93,.24,.15],
 [.467,.13,.13,.91,.20,-.13,.64,-.51,.21,.11],
 [swordTiming.end,0,0,.30,0,-.09,.42,.10,0,0]
];
const returnCutDirection=[1,-1,1,1,-1,-1,1,1,-1,-1];
function cutPoseAt(time,out){
 let i=1;
 const track=swordAction.thrustLine!=null?glideThrustPoses:swordAction.jump?jumpCutPoses:swordAction.running?runningCutPoses:cutPoses;
 while(i<track.length-1&&time>track[i][0])i++;
 const from=track[i-1],to=track[i];
 const t=time>swordAction.window.ready&&time<swordAction.window.edge
  ?(time-from[0])/(to[0]-from[0]):blendAt(time,from[0],to[0]);
 for(let channel=1;channel<from.length;channel++){
  const direction=swordAction.returnCut&&swordAction.thrustLine==null?returnCutDirection[channel]:1;
  const a=swordAction.returnCut&&i===1?swordLinkPose[channel]:from[channel]*direction;
  out[channel]=THREE.MathUtils.lerp(a,to[channel]*direction,t);
 }
 return out;
}
const cutPose=new Float32Array(cutPoses[0].length);
const lineSweepPose=[0,0,0,.52,-.34,.34,1.02,.15,-.58,-.19];
const lineReadyPose=[0,0,0,.64,-.10,-.28,.94,.04,0,-.14];
const spinChargePose=[0,0,0,.37,.82,-.54,1.24,.27,-1.4,-.19];
const spinSweepPose=[0,0,0,.81,-.30,-.62,.28,.03,0,-.08];
function applyCutArm(arms,elbows,pose,blend,bearing=swordAction.thrustLine??hero.rotation.y,pitch=swordAction.thrustPitch||0){
 arms[1].rotation.x=THREE.MathUtils.lerp(arms[1].rotation.x,pose[3],blend);
 arms[1].rotation.y=pose[4]*blend;
 arms[1].rotation.z=THREE.MathUtils.lerp(arms[1].rotation.z,pose[5],blend);
 elbows[1].rotation.x=THREE.MathUtils.lerp(elbows[1].rotation.x,pose[6],blend);
 // Keep the cutting edge on the authored arc as the shoulder and wrist travel.
 swordWrist.setFromEuler(swordAngles.set(pose[7]+pitch,bearing+pose[8],pose[9]));
 elbows[1].getWorldQuaternion(wristParent).invert();
 sword.quaternion.slerp(wristParent.multiply(swordWrist),blend);
}
function solveBoot(i){
 const r=rig,contact=r.contacts[i],hip=r.hips[i],knee=r.knees[i],boot=r.boots[i];
 // Account for the moving pelvis before solving the two rigid leg bones.
 const goal=bootOffset.copy(contact.goal).sub(r.body.position);
 legOrientation.copy(r.body.quaternion).invert();goal.applyQuaternion(legOrientation).sub(hip.position);
 const down=Math.max(.105,-goal.y),radialDown=Math.hypot(down,goal.x),z=goal.z;
 const d=THREE.MathUtils.clamp(Math.hypot(radialDown,z),.10,.69995);
 const upper=.36,lower=.34;
 const bend=Math.acos(THREE.MathUtils.clamp((d*d-upper*upper-lower*lower)/(2*upper*lower),-1,1));
 const lead=Math.acos(THREE.MathUtils.clamp((d*d+upper*upper-lower*lower)/(2*d*upper),-1,1));
 hip.rotation.order='ZXY';
 hip.rotation.x=THREE.MathUtils.lerp(Math.atan2(-z,radialDown)+lead,.30,proneBlend);
 hip.rotation.z=Math.atan2(goal.x,down)*(1-proneBlend);
 knee.rotation.x=THREE.MathUtils.lerp(-bend,-.44,proneBlend);
 legOrientation.copy(r.body.quaternion).multiply(hip.quaternion).multiply(knee.quaternion).invert();
 bootAim.setFromEuler(bootAngles.set(contact.pitch,contact.localYaw,0,'YXZ'));
 boot.quaternion.copy(legOrientation).multiply(bootAim);
}
function phaseIsGrounded(){return !isPinned()&&(phase==='desert'||phase==='intake'||phase==='lift'||phase==='regionalInterior')}
function bootFloor(x,z){
 if(phase==='intake')return intakeWalkingHeight(x,z);
 if(phase==='lift')return liftFloorHeight(x,z);
 if(phase==='regionalInterior')return 0;
 return fieldStandingHeight(x,z);
}
function animateHero(dt,distance,running){
 const r=rig,{body,chest,hat,hem,arms,elbows,shield}=r;
 const ease=1-Math.exp(-dt*14),moving=distance>.0001;
 const actual=dt>0?Math.min(distance/dt,12):0;
 const dx=hero.position.x-r.lastX,dz=hero.position.z-r.lastZ,travel=Math.hypot(dx,dz);
 r.lastX=hero.position.x;r.lastZ=hero.position.z;
 if(moving&&travel>0&&travel<1){
  const yaw=hero.rotation.y,c=Math.cos(yaw),s=Math.sin(yaw);
  r.forward=(-s*dx-c*dz)/travel;r.lateral=(c*dx-s*dz)/travel;
  if(moonwalking&&!moonwalkSide)r.forward=1
 }
 r.speed+=(actual-r.speed)*(1-Math.exp(-dt*11));
 const run=blendAt(r.speed,4.95,8.25);
 guardBlend+=((guarding()?1:0)-guardBlend)*ease;
 proneBlend+=((isPinned()?1:0)-proneBlend)*(1-Math.exp(-dt*9));
 gaitWeight+=((moving?1:0)-gaitWeight)*ease;
 const strideLength=moonwalking?1.66:2.85+1.95*run;
 if(distance<1)gait+=distance*(Math.PI*2)/strideLength*(moonwalkTurnaround&&moonwalkTravel<0?-1:1);
 shieldKick=Math.max(0,shieldKick-dt*4);
 const weight=gaitWeight*(1-proneBlend),stride=Math.sin(gait)*weight,load=Math.sin(gait*2)*weight;
 const spinning=swing&&swordAction.spin;
 const guard=1-.72*guardBlend,attack=swing&&!spinning?cutPoseAt(swordAction.time,cutPose):null;
 const attackBlend=attack?(swordAction.returnCut?1:blendAt(swordAction.time,0,.063))*(1-blendAt(swordAction.time,.418,swordTiming.end)):0;
 const sidestep=guardStep.phase===1&&guardStep.kind==='hop'?Math.sin(Math.PI*guardStep.time/guardStep.duration):0;
 const sideLean=sidestep*guardStep.side;
 const recoil=attack&&swordAction.hitAt>=0?Math.sin(Math.PI*blendAt(swordAction.time-swordAction.hitAt,0,.15)):0;
 const turn=dt>0?THREE.MathUtils.clamp(arcDelta(hero.rotation.y,r.lastFacing)/(dt*10),-1,1):0;
 r.cut+=(turn*run-r.cut)*(1-Math.exp(-dt*(Math.abs(turn)>.2?19:7)));
 const beat=(gait/(2*Math.PI)+.25)*2;
 const compression=Math.cos((beat-.17)*Math.PI*2);
 body.position.set((Math.sin(gait+.23)*(.049+.039*run)-r.cut*.079)*weight+.095*sideLean,
  .855+weight*(-.062-.031*compression)+run*weight*(-.012-.056*compression)-.092*guardBlend-.55*proneBlend-.082*Math.abs(r.cut)-.075*sidestep,0);
 body.rotation.set(-.05*guardBlend+1.48*proneBlend+(attack?.[2]||0)-.10*recoil,attack?.[1]||0,.05*guardBlend-.19*sideLean);
 chest.rotation.set(-(.075+.19*run)*weight*r.forward+.085*Math.abs(r.cut),
  -(.09+.15*run)*stride*guard*r.forward-.16*r.cut,.045*Math.cos(gait)*weight-.12*r.lateral*weight+.31*r.cut);
 if(moonwalking){
  // Keep the brim level while the weight passes from one raised heel to the other.
  body.position.y+=.025*compression*weight;
  body.position.x-=.042*Math.sin(gait)*weight;
  chest.rotation.x-=.055*weight;
  const lean=(manualGlide.active?manualGlide.lean:0)+manualGlide.scuff*.72;
  body.position.x+=lean*.17*weight;
  body.rotation.z-=lean*.24*weight;
  chest.rotation.z-=lean*.09*weight;
  body.position.y-=Math.abs(manualGlide.scuff)*.065*weight;
 }
 r.coatTurn=THREE.MathUtils.lerp(r.coatTurn||0,turn,1-Math.exp(-dt*(turn?16:6)));
 animateFace(dt,moving,attack?.[1]||0);
 const lag=1-Math.exp(-dt*9);
 r.capDrag+=((.13*run+.066*Math.sin(gait*2-.5))*weight-r.capDrag)*lag;
 r.clothDrag+=((.12+.10*run)*stride-r.clothDrag)*(1-Math.exp(-dt*15));
 hat.rotation.x=.30*r.capDrag+.012*Math.sin(elapsed*2.2)*(1-blendAt(r.still,.65,1.5));
 if(r.pin){
  if(swing>0)r.pinRecovery=0;
  else if(r.pinRecovery!==undefined){
   r.pinRecovery+=dt;
   if(r.pinRecovery>=.33){r.pin.rotation.z=0;r.pinRecovery=undefined}
   else r.pin.rotation.z=.25*Math.sin(r.pinRecovery/.33*Math.PI*4)*Math.exp(-r.pinRecovery*8);
  }
 }
 hem.rotation.set((.05+.08*run)*weight-.05*load,-r.clothDrag-.18*r.coatTurn,.065*stride);
 // Dwell at the two readable cloth poses. The passing leg drives a quick crossover.
 const sweep=Math.sin(gait-.52);
 const clothPose=2*THREE.MathUtils.smoothstep(sweep,-.60,.60)-1;
 r.panels.forEach((panel,i)=>{
  const side=i===0?-1:1;
  const opening=weight*THREE.MathUtils.clamp(.13+.32*run+side*((.18+.31*run)*clothPose+.57*r.coatTurn),0,1);
  const current=panel.morphTargetInfluences[0];
  panel.morphTargetInfluences[0]+=(opening-current)*(1-Math.exp(-dt*(opening>current?24:13)));
 });
 const ground=phaseIsGrounded()&&weight>.02?bootFloor(hero.position.x,hero.position.z):0;
 for(let i=0;i<2;i++){
  plotBoot(i,run,strideLength,ground,dt);
  if(moonwalking&&i===(manualGlide.scuff<0?0:1)&&Math.abs(manualGlide.scuff)>.025){
   const contact=r.contacts[i],plant=weight*Math.abs(manualGlide.scuff);
   contact.goal.y=THREE.MathUtils.lerp(contact.goal.y,0,plant);
   contact.goal.z+=.12*plant;
   contact.pitch=THREE.MathUtils.lerp(contact.pitch,0,plant);
  }
  if(attack&&!swordAction.running){
   const t=swordAction.time,reach=blendAt(t,.064,.217),gather=blendAt(t,.336,.525);
   const goal=r.contacts[i].goal,step=.23*reach*(1-gather);
   goal.z=THREE.MathUtils.lerp(goal.z,i===0?-step:step*.80,attackBlend);
   goal.y+=i===0?.095*Math.sin(Math.PI*reach):.067*Math.sin(Math.PI*gather);
  }
 }
 if(attack){
  const transfer=blendAt(swordAction.time,.08,.223)*(1-blendAt(swordAction.time,.332,.518));
  body.position.y-=attackBlend*.078;
  body.position.x-=transfer*.062;
  if(swordAction.running){
   const drive=blendAt(swordAction.time,.055,.145)*(1-blendAt(swordAction.time,.23,.39));
   body.rotation.x+=.16*drive;
   chest.rotation.z+=(swordAction.returnCut?-.12:.12)*drive;
  }
  chest.rotation.y+=attackBlend*(attack[1]*.32-.14*recoil);
 }
 // Load the stance knee on a hard cut rather than dragging an unreachable sole.
 for(let i=0;i<2;i++)if(r.contacts[i].held){
  const target=r.contacts[i].goal,hip=r.hips[i].position;
  const radial=Math.hypot(target.x-body.position.x-hip.x,target.z);
  const extension=Math.sqrt(Math.max(.12,.697*.697-radial*radial));
  body.position.y=Math.min(body.position.y,target.y-hip.y+extension);
 }
 solveBoot(0);solveBoot(1);
 const jump=jumpCutArc();
 if(swing&&swordAction.jump){
  body.position.y+=jump*.72;
  for(const [i,knee] of r.knees.entries()){
   knee.rotation.x-=jump*(i===0?.63:.98);
   r.hips[i].rotation.x+=jump*(i===0?.26:.66);
  }
 }
 // Keep the shield heavy at the left wrist. The sword hand trails the shoulder.
 const free=Math.sin(gait-.32)*weight,shieldArm=Math.sin(gait-.14)*weight;
 arms[0].rotation.set(.48-shieldArm*(.18+.10*run)*guard+.73*guardBlend-.4*shieldKick,0,.08+.12*guardBlend);
 elbows[0].rotation.x=.51+.28*guardBlend+.035*free;
 const bashTime=shieldBash.time,bashing=bashTime<shieldBashTiming.end;
 const drive=blendAt(bashTime,.018,shieldBashTiming.hit)*(1-blendAt(bashTime,.105,shieldBashTiming.end));
 arms[0].position.z=-.01-.12*drive;
 if(bashing){
  const gather=Math.sin(Math.PI*blendAt(bashTime,0,.057));
  arms[0].rotation.x+=.65*drive-.14*gather;
  arms[0].rotation.z-=.19*drive;
  elbows[0].rotation.x-=.68*drive;
  body.position.z-=.11*drive;
  body.rotation.x+=.17*drive;
  body.rotation.y+=.29*drive;
 }
 if((guarding()||bashing)&&r.shieldCarry<.25)r.shieldRest=.68;
 else r.shieldRest=Math.max(0,r.shieldRest-dt);
 const onBack=riding||swordStowed&&!guarding()&&!bashing&&r.shieldRest===0;
 const carry=r.shieldCarry=THREE.MathUtils.clamp(r.shieldCarry+(onBack?dt/.38:-dt/(bashing?.075:.26)),0,1);
 const blend=carry*carry*(3-2*carry),lift=Math.sin(Math.PI*blend);
 arms[0].rotation.x=THREE.MathUtils.lerp(arms[0].rotation.x,.19-free*.41,blend)+.88*lift;
 arms[0].rotation.z-=.58*lift;
 elbows[0].rotation.x=THREE.MathUtils.lerp(elbows[0].rotation.x,.26,blend)+.76*lift;
 const mount=carry===0?elbows[0]:chest;
 if(shield.parent!==mount)mount.add(shield);
 shield.position.set(0,-.26,-.09);
 shield.rotation.set(-arms[0].rotation.x-elbows[0].rotation.x,.2-.16*guardBlend,-.06);
 if(carry>0){
  // Convert the wrist pose to chest space and sweep the rim outside the shoulder.
  const arm=arms[0],elbow=elbows[0];
  shield.position.applyQuaternion(elbow.quaternion).add(elbow.position)
   .applyQuaternion(arm.quaternion).add(arm.position).lerp(shieldBackPosition,blend);
  shield.position.x-=.28*lift;shield.position.y+=.15*lift;
  shield.quaternion.premultiply(elbow.quaternion).premultiply(arm.quaternion).slerp(shieldBackRotation,blend);
 }
 r.hilt.visible=swordStowed;
 if(!heroToolBusy())sword.visible=!swordStowed;
 arms[1].rotation.set(.3+free*(.40+.26*run)*guard,0,-.09,'YXZ');
 elbows[1].rotation.x=.42+run*weight*.25-.10*stride;sword.rotation.set(-.62,0,0);
 if(!guardStep.phase&&!isPinned()&&!heroToolBusy()&&moonwalkTurnaround){
  const pose=lineThrustReady()?lineReadyPose:lineSweepPose;
  applyCutArm(arms,elbows,pose,1,moonwalkLine,0);
 }
 if(attack){
  attack[6]+=.24*recoil;
  applyCutArm(arms,elbows,attack,attackBlend);
 }
 if(spinning){
  const t=swordAction.time;
  const rotation=blendAt(t,spinTiming.ready,spinTiming.edge);
  const yaw=swordAction.spinDirection*(Math.PI*2*rotation-.36*(1-blendAt(t,0,spinTiming.ready)));
  const reach=1-blendAt(t,.414,swordTiming.end);
  body.rotation.y+=yaw;body.rotation.z-=.12*reach*swordAction.spinDirection;
  arms[0].rotation.x+=.36*reach;
  applyCutArm(arms,elbows,spinSweepPose,reach,hero.rotation.y+yaw,0);
 }else if(swordCharge.time>=.18){
  const windup=blendAt(swordCharge.time,.18,chargeTiming.ready);
  body.rotation.y-=.42*windup;body.position.y-=.067*windup;
  applyCutArm(arms,elbows,spinChargePose,windup,hero.rotation.y,0);
 }
 if(r.gearBeat>0){
  r.gearBeat=Math.max(0,r.gearBeat-dt);
  if(!swing&&!heroToolBusy()){const reach=Math.sin(Math.PI*r.gearBeat/.23);arms[1].rotation.z-=.64*reach;elbows[1].rotation.x+=.41*reach}
 }
 poseEvade();
 if(dt>0&&!riding)tickTraversalFoley(distance);
}
