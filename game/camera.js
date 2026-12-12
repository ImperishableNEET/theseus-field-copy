'use strict';
// The field camera takes twelve follow readings per second. The orbit dial and obstruction arm run every frame.
const saddleFocus=new THREE.Vector3();
const fieldCamera={
 actor:null,beat:0,height:0,x:0,z:0,arm:9,goal:new THREE.Vector3(),origin:new THREE.Vector3(),
 center:new THREE.Vector3(),ray:new THREE.Raycaster(),nearby:[],hits:[],
 scanAt:0,scanX:0,scanZ:0,
 alternative:null,clearFor:0,switching:false,shot:new THREE.Vector3(),probe:new THREE.Vector3(),
 chosen:new THREE.Vector3(),current:new THREE.Vector3(),look:new THREE.Vector3(),focus:new THREE.Vector3(),
 rayDir:new THREE.Vector3(),rayOrigin:new THREE.Vector3(),
 guardWeight:0,guardBearing:0,guardSide:1,guardAcquired:false,guardToneAt:-1,
 guardLook:new THREE.Vector3()
};
function collectCameraScenery(p){
 const c=fieldCamera,skip=new Set([hero,riding?.root,hopper?.root,conductor?.home?.root,conductor?.guest?.root,lakeHorizon,lakeside?.reflection]);
 for(const tile of loadedTiles.values()){
  const {i,j}=tile;
  if(Math.abs(i*tileSize-p.x)>tileSize*.5+16||Math.abs(j*tileSize-p.z)>tileSize*.5+16)skip.add(tile.root);
 }
 c.nearby.length=0;
 function visit(node){
  if(!node.visible||skip.has(node)||node.userData.grass)return;
  if(node.isMesh){
   if(!node.material||node.material.transparent||node.userData.temporary)return;
   node.updateWorldMatrix(true,false);
   if(node.isInstancedMesh){if(!node.boundingSphere)node.computeBoundingSphere()}
   else if(!node.geometry.boundingSphere)node.geometry.computeBoundingSphere();
   const sphere=node.isInstancedMesh?node.boundingSphere:node.geometry.boundingSphere;
   const radius=sphere.radius*node.matrixWorld.getMaxScaleOnAxis();
   if(radius<.47)return;
   c.center.copy(sphere.center).applyMatrix4(node.matrixWorld);
   if(Math.hypot(c.center.x-p.x,c.center.z-p.z)<radius+14)c.nearby.push(node);
  }else for(const child of node.children)visit(child);
 }
 visit(world);c.scanAt=elapsed+.22;c.scanX=p.x;c.scanZ=p.z;
}
function cameraHitBlocks(hit){
 // Terrain and other grouped meshes select their material per face.
 const materials=hit.object.material;
 const material=Array.isArray(materials)?materials[hit.face?.materialIndex]:materials;
 if(!material||material.transparent||material.visible===false)return false;
 const mask=material.userData?.cameraMask;
 if(!mask||!hit.uv)return true;
 const x=THREE.MathUtils.clamp(Math.floor(hit.uv.x*mask.width),0,mask.width-1);
 const y=THREE.MathUtils.clamp(Math.floor((1-hit.uv.y)*mask.height),0,mask.height-1);
 return Boolean(mask.data[(y*mask.width+x)*4+3]);
}
// Ray samples include the width of the camera body for the short alternate shot.
const alternateBooms=[[0,4.25,5.1],[.69,4.7,3.85],[-.69,4.7,3.85],
 [1.18,4.2,3.9],[-1.18,4.2,3.9],[1.76,3.9,3.65],[-1.76,3.9,3.65],[0,1.2,6.1]];
function cameraClearDistance(from,to,width=0){
 const c=fieldCamera,dir=c.rayDir.subVectors(to,from),length=dir.length();
 if(length<.001)return length;
 dir.divideScalar(length);
 let reach=length;
 for(let t=.5;t<=length+.5;t+=.5){
  const n=Math.min(t,length),x=from.x+n*dir.x,z=from.z+n*dir.z;
  if(from.y+n*dir.y<sandHeight(x,z)+.43){reach=Math.max(0,n-.5);break}
 }
 for(let side=-width;side<=width;side+=width||1){
  const axis=Math.hypot(dir.x,dir.z)||1;
  c.rayOrigin.copy(from);
  c.rayOrigin.x+=side*dir.z/axis;c.rayOrigin.z-=side*dir.x/axis;
  c.ray.set(c.rayOrigin,dir);c.ray.far=reach+.30;c.hits.length=0;
  c.ray.intersectObjects(c.nearby,false,c.hits);
  for(const hit of c.hits){
   if(!cameraHitBlocks(hit))continue;
   reach=Math.min(reach,Math.max(0,hit.distance-.30));break;
  }
 }
 return reach;
}
function chooseShortFieldView(c,p,bearing){
 let best=-Infinity,choice=null;
 for(const [offset,distance,rise] of alternateBooms){
  const a=bearing+offset;
  c.probe.set(p.x+Math.sin(a)*distance,p.y+rise,p.z+Math.cos(a)*distance);
  const length=c.probe.distanceTo(c.origin),reach=cameraClearDistance(c.origin,c.probe,.23);
  if(reach<3.05)continue;
  const score=Math.min(5.8,reach)-.55*Math.abs(offset)+(offset===c.alternative?.46:0);
  if(score<=best)continue;
  best=score;choice=offset;
  c.chosen.copy(c.origin).lerp(c.probe,reach/length);
 }
 if(choice===null){
  // A roof can rule out the raised shots; try either side at eye height.
  for(const offset of [Math.PI*.55,-Math.PI*.55,Math.PI]){
   const a=bearing+offset;
   c.probe.set(p.x+Math.sin(a)*3.6,p.y+2.05,p.z+Math.cos(a)*3.6);
   const length=c.probe.distanceTo(c.origin),reach=cameraClearDistance(c.origin,c.probe,.17);
   if(reach<2.25||reach-.18*Math.abs(offset)<=best)continue;
   best=reach-.18*Math.abs(offset);choice=offset;
   c.chosen.copy(c.origin).lerp(c.probe,reach/length);
  }
 }
 return choice;
}
function fieldGuardBearing(c,p,dt,cut){
 if(cut){
  c.guardWeight=0;c.guardBearing=viewAngle;c.guardAcquired=false;c.guardToneAt=-1;
  c.guardLook.copy(p);c.guardLook.y+=1.2;
 }
 const target=!overlay&&!ferry?.passenger?guardCameraTarget():null;
 let bearing=viewAngle;
 if(target){
  const dx=p.x-target.x,dz=p.z-target.z,distance=Math.hypot(dx,dz);
  if(distance>.48){
   const center=Math.atan2(dx,dz);
   if(!c.guardAcquired){
    c.guardSide=arcDelta(c.guardBearing,center)<0?-1:1;
    if(elapsed>=c.guardToneAt){tone(706,.075,'triangle');c.guardToneAt=elapsed+.7}
   }
   bearing=center+c.guardSide*.39;
  }else bearing=c.guardAcquired?c.guardBearing:viewAngle;
  const opponentY=target.y===undefined?p.y+1.2:target.y+.93;
  c.guardLook.set((p.x+target.x)*.5,THREE.MathUtils.lerp(p.y+1.16,opponentY,.40),(p.z+target.z)*.5);
 }
 if(!target&&!c.guardAcquired&&c.guardWeight<.008){c.guardBearing=viewAngle;c.guardWeight=0;return viewAngle}
 c.guardAcquired=!!target;
 c.guardWeight+=((target?1:0)-c.guardWeight)*(1-Math.exp(-dt*(target?5.6:6.5)));
 const turn=arcDelta(bearing,c.guardBearing);
 c.guardBearing+=THREE.MathUtils.clamp(turn*(1-Math.exp(-dt*6)),-2.55*dt,2.55*dt);
 // A wide camera turn can outlast the focus fade. Finish it continuously.
 if(!target&&Math.abs(turn)>.02)c.guardWeight=Math.max(c.guardWeight,.008);
 return c.guardBearing;
}
function fieldView(dt){
 if(aqueductCamera()||sightCamera(dt))return;
 const c=fieldCamera,transfer=riding?.transfer,seat=transfer?.seat??(riding?1:0);
 const p=transfer?saddleFocus.copy(transfer.foot).lerp(hero.position,blendAt(transfer.out?1-transfer.time/transfer.duration:transfer.time/transfer.duration,0,.88)):hero.position;
 const cut=c.actor!==hero||Math.hypot(c.x-p.x,c.z-p.z)>16;
 if(cut){
  c.actor=hero;c.x=p.x;c.z=p.z;c.height=p.y;c.goal.copy(p);c.beat=0;c.arm=9;c.alternative=null;c.clearFor=0;c.switching=false;
 }
 c.beat-=dt;
 if(c.beat<=0||cut){
  c.beat=1/12;
  // Heel strikes and shallow dune corrugations fit inside the vertical dead band.
  if(Math.abs(p.y-c.goal.y)>.24)c.goal.y=p.y;
  if(Math.hypot(p.x-c.goal.x,p.z-c.goal.z)>.21){c.goal.x=p.x;c.goal.z=p.z}
 }
 const follow=1-Math.exp(-8*dt);
 c.x+=(p.x-c.x)*follow;c.z+=(p.z-c.z)*follow;
 c.height=THREE.MathUtils.clamp(c.height+(c.goal.y-c.height)*(1-Math.exp(-4.2*dt)),p.y-.75,p.y+.75);
 const bearing=fieldGuardBearing(c,p,dt,cut),sx=Math.sin(bearing),sz=Math.cos(bearing);
 c.origin.set(p.x,p.y+(1.55+.85*seat),p.z);
 c.shot.set(c.x+sx*8.4,c.height+(4.45+.83*seat),c.z+sz*8.4);
 const length=c.shot.distanceTo(c.origin);
 if(cut||elapsed>=c.scanAt||Math.hypot(p.x-c.scanX,p.z-c.scanZ)>2)collectCameraScenery(p);
 const reach=cameraClearDistance(c.origin,c.shot),wasShort=c.alternative!==null;
 c.clearFor=reach>=4.65?c.clearFor+dt:0;
 if(reach<3.55||(c.alternative!==null&&c.clearFor<.25)){
  c.alternative=chooseShortFieldView(c,p,bearing);
 }else c.alternative=null;
 c.arm=reach<c.arm||cut?reach:THREE.MathUtils.lerp(c.arm,reach,1-Math.exp(-3.5*dt));
 if(c.alternative===null)c.chosen.copy(c.origin).lerp(c.shot,Math.max(.11,c.arm)/length);
 // A transition can cross an inside corner even when both endpoints are clear.
 // Only smooth through points whose sightline can be reached from the actor.
 c.switching||=wasShort||c.alternative!==null;
 c.current.copy(c.chosen);
 if(c.switching&&!cut){
  c.current.lerp(camera.position,Math.exp(-dt*10));
  const distance=c.current.distanceTo(c.origin);
  if(cameraClearDistance(c.origin,c.current,.17)<distance-.02||
     (c.alternative!==null&&distance<2.9))c.current.copy(c.chosen);
  if(c.alternative===null&&c.current.distanceToSquared(c.chosen)<.025)c.switching=false;
 }
 camera.position.copy(c.current);
 const short=c.alternative!==null||c.arm<3.55;
 c.look.set(c.x-sx*(short?.65:2.8),c.height+.74*seat+(short?1.03:1.32),c.z-sz*(short?.65:2.8));
 if(c.guardWeight)c.look.lerp(c.guardLook,c.guardWeight);
 if(cut||(!short&&!c.switching&&c.guardWeight===0))c.focus.copy(c.look);
 else c.focus.lerp(c.look,1-Math.exp(-dt*12));
 const swingHoldsView=swing&&swordAction.jump&&swordAction.holdCamera&&!targetLocked;
 const airborneDance=guardStep.phase===1&&guardStep.danceDirection;
 const glideHoldsView=(moonwalkTurnaround||moonwalkSide||airborneDance)&&!targetLocked&&!keys.has('q')&&!keys.has('r')&&recenterYaw===null;
 if(swingHoldsView||glideHoldsView){
  const yaw=swingHoldsView?swordAction.cameraBearing:airborneDance?guardStep.press.danceView:moonwalkView;
  const radius=Math.hypot(c.focus.x-camera.position.x,c.focus.z-camera.position.z);
  camera.lookAt(camera.position.x-Math.sin(yaw)*radius,c.focus.y,camera.position.z-Math.cos(yaw)*radius);
 }else{
  camera.lookAt(c.focus);
  if(moonwalkTurnaround||moonwalkSide||airborneDance){
   moonwalkView=visibleCameraBearing();
   if(airborneDance)guardStep.press.danceView=moonwalkView;
  }
 }
}

let recenterYaw=null,heldTurn=0,turnTime=0;
const pivotKeys=new Set();
let strideBearing=null,stickX=0,stickZ=0,padStride=false,manualOrbitAt=-Infinity;
function movementBearing(x,z){
 if(!fieldSteering())return visibleCameraBearing();
 if(!x&&!z){strideBearing=null;padStride=false;return viewAngle}
 const manual=keys.has('q')||keys.has('r')||(gameKeyboard.padActive&&recenterYaw!==null);
 // A lateral correction while W stays held belongs to the same travel direction.
 const sharedAxis=(x*stickX>0||z*stickZ>0);
 const analogue=gameKeyboard.padActive;
 const stillSteering=analogue&&followHeading?padStride:sharedAxis;
 if(strideBearing===null||!stillSteering||manual)strideBearing=visibleCameraBearing();
 else if(analogue&&followHeading){
  // Scenery can displace the camera without changing the intended orbit.
  strideBearing=viewAngle;
 }
 padStride=analogue;
 stickX=x;stickZ=z;
 return strideBearing;
}
function visibleCameraBearing(){
 camera.updateMatrix();
 return Math.atan2(camera.matrix.elements[8],camera.matrix.elements[10]);
}
function fieldSteering(){
 return phase==='pyramid'||(phase==='desert'&&!ferry?.passenger&&!aqueductView&&!evaluationLand?.activeSight);
}
function beginOrbit(key){
 if(targetLocked)return;
 if(key==='c'&&fieldSteering()){recenterYaw=hero.rotation.y;return}
 if(riding||(key!=='q'&&key!=='r')||!guarding()||guardStep.phase||yardTalk||ferry?.passenger||aqueductView||evaluationLand?.activeSight)return;
 const {x,z}=gameKeyboard.movement(keys);
 if(x||z)return;
 const step=(key==='q'?1:-1)*Math.PI/48;
 hero.rotation.y+=step;locomotion.speed=0;
 if(fieldSteering())viewAngle+=step;
 recenterYaw=null;pivotKeys.add(key);
}
// Only inherit turns made during the glide, preserving the player's viewing angle.
let moonwalkYawLag=0;
function followMoonwalkTurn(yawStep,dt){
 if(!fieldSteering()||!followHeading||keys.has('q')||keys.has('r')||recenterYaw!==null){
  moonwalkYawLag=0;return;
 }
 moonwalkYawLag+=yawStep;
 const slack=Math.PI/15;
 const excess=moonwalkYawLag-THREE.MathUtils.clamp(moonwalkYawLag,-slack,slack);
 const carry=excess*(1-Math.exp(-10*dt));
 viewAngle+=carry;moonwalkYawLag-=carry;
}
function easeFollowBehind(dt){
 const error=arcDelta(hero.rotation.y,viewAngle);
 const followTime=dt*followPercent/100;
 viewAngle+=THREE.MathUtils.clamp(error*(1-Math.exp(-1.65*followTime)),-1.1*followTime,1.1*followTime);
}
function followPadHeading(dt,x,z,holdFacing){
 if(!followHeading||!gameKeyboard.padActive||!fieldSteering()||targetLocked||shieldHeld()||
    holdFacing||moonwalking||surveyLook||guardStep.phase===1||!x&&!z||locomotion.speed<.7||
    elapsed-manualOrbitAt<.42)return;
 // Let the camera retreat with a player running toward it. Blend the orbit
 // back in as the thumb moves around toward either side of the stick.
 const rearAngle=Math.atan2(gameKeyboard.padZ,Math.abs(gameKeyboard.padX));
 const orbitWeight=1-blendAt(rearAngle,Math.PI/12,Math.PI*3/8);
 easeFollowBehind(dt*orbitWeight);
}
let idleCameraTime=0;
function followIdleHeading(dt,x,z){
 if(!idleRecenter||!followHeading||!fieldSteering()||x||z||locomotion.speed>.05||
    keys.has('q')||keys.has('r')||recenterYaw!==null||targetLocked||shieldHeld()||
    surveyLook||guardStep.phase||swing||isPinned()||yardTalk||benchRest||heroToolBusy()){
  idleCameraTime=0;
  return;
 }
 idleCameraTime+=dt;
 if(idleCameraTime<=7)return;
 const ramp=blendAt(idleCameraTime,7,8.2);
 easeFollowBehind(dt*.55*ramp);
}
function resetOrbit(){idleCameraTime=0;moonwalkYawLag=0;pivotKeys.clear();recenterYaw=null;heldTurn=0;turnTime=0;strideBearing=null;padStride=false;manualOrbitAt=-Infinity}
function advanceOrbit(dt,x,z){
 if(swing&&swordAction.jump&&swordAction.holdCamera&&!targetLocked)return;
 if(targetLocked||!fieldSteering()){resetOrbit();return}
 const turn=Number(keys.has('q')&&!pivotKeys.has('q'))-Number(keys.has('r')&&!pivotKeys.has('r'));
 if(turn||recenterYaw!==null)manualOrbitAt=elapsed;
 if(turn!==heldTurn){turnTime=0;heldTurn=turn}
 if(turn){
  recenterYaw=null;
  // Leave a fine adjustment at the start of a press; a sustained turn clears a quarry cart at a run.
  const rate=1.65+1.55*blendAt(turnTime+dt*.5,0,.16);
  viewAngle+=turn*rate*dt;turnTime+=dt;
 }else if(recenterYaw!==null){
  const remaining=arcDelta(recenterYaw,viewAngle);
  viewAngle+=THREE.MathUtils.clamp(remaining,-5*dt,5*dt);
  if(Math.abs(remaining)<=5*dt)recenterYaw=null;

 }
}
