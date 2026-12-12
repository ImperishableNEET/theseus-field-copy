'use strict';

function fieldLookoutFooting(tile,x,z,yaw){
 return Math.abs(x-tile.i*tileSize)<44&&Math.abs(z-tile.j*tileSize)<44&&
  fieldBanditOffRoute(tile,x,z)&&!fieldShelterCover(x,z)&&
  fieldWaterBody(x,z)<.04&&horseStand(x,z,yaw);
}

// The lookout rides the ordinary horse rig. The encounter owner handles
// any fighting on foot; this rider holds a sightline or breaks away.
function beginFieldBanditLookout(bandit,player){
 const {home,retreat,tile,id}=bandit;
 if(!tile||!retreat)return null;
 const length=Math.hypot(retreat.x-home.x,retreat.z-home.z);
 if(length<2)return null;
 const dx=(retreat.x-home.x)/length,dz=(retreat.z-home.z)/length;
 for(const side of [-1,1]){
  const route=[5.5,10.5].map(distance=>({
   x:home.x+dx*distance+dz*side*3.1,z:home.z+dz*distance-dx*side*3.1
  }));
  const yaw=Math.atan2(dx,dz);
  const start=route[1];
  if(Math.hypot(player.x-start.x,player.z-start.z)<21||!shelterTravelerOffscreen(start))continue;
  let clear=true;
  for(let i=0;i<=8&&clear;i++){
   const x=THREE.MathUtils.lerp(route[0].x,start.x,i/8),z=THREE.MathUtils.lerp(route[0].z,start.z,i/8);
   clear=fieldLookoutFooting(tile,x,z,yaw);
  }
  if(!clear)continue;
  const horse=makeFieldHorse(start.x,start.z,yaw,tile.i+','+tile.j,id+'/lookout','Lookout');
  const figure=group(0,-.075,.11,horse.body);
  figure.rotation.y=Math.PI;
  const rig=buildFreightWorker(figure,0x51443e,0xad866c,0x454a4d,'bandit lookout',{register:false});
  for(const [i,sign] of [[0,-1],[1,1]]){
   rig.legs[i].position.x*=1.24;rig.legs[i].rotation.set(-.38,0,sign*.34);
   rig.knees[i].rotation.x=.74;rig.arms[i].rotation.x=-.69;rig.elbows[i].rotation.x=-.45;
  }
  horse.lookout={bandit,route,rig,waypoint:0,moved:0,retiring:false};
  return horse;
 }
 return null;
}

function tickFieldBanditLookout(enemies,player,dt){
 let active=false;
 for(const horse of fieldHorses){
  if(!horse.lookout)continue;
  const lookout=horse.lookout,at=horse.root.position;
  if(!enemies.includes(lookout.bandit)){
   horse.root.removeFromParent();fieldHorses.delete(horse);continue;
  }
  active=true;
  const {bandit,route}=lookout,distance=Math.hypot(player.x-at.x,player.z-at.z);
  if(bandit.state==='withdraw'||bandit.state==='spent'||distance<5)lookout.retiring=true;
  if(lookout.retiring)lookout.waypoint=1;
  const next=route[lookout.waypoint],dx=next.x-at.x,dz=next.z-at.z,remaining=Math.hypot(dx,dz);
  if(remaining<.06){
   if(lookout.retiring&&distance>17&&shelterTravelerOffscreen(at)){
    horse.root.removeFromParent();fieldHorses.delete(horse);
   }else if(!lookout.retiring&&bandit.state==='idle'&&distance>9){
    lookout.waypoint=1-lookout.waypoint;
   }
   continue;
  }
  if(!lookout.retiring&&(bandit.state!=='idle'||distance<9))continue;
  const yaw=Math.atan2(-dx,-dz),turn=arcDelta(yaw,horse.root.rotation.y);
  const heading=horse.root.rotation.y+THREE.MathUtils.clamp(turn,-2.1*dt,2.1*dt);
  if(!fieldLookoutFooting(bandit.tile,at.x,at.z,heading))continue;
  horse.root.rotation.y=heading;
  if(Math.abs(turn)>.30)continue;
  const step=Math.min(remaining,dt*(lookout.retiring?3.15:1.95));
  const x=at.x+dx*step/remaining,z=at.z+dz*step/remaining;
  if(!fieldLookoutFooting(bandit.tile,x,z,heading)||!horseActorStepClear(horse,at,x,z,heading))continue;
  at.set(x,sandHeight(x,z),z);lookout.moved+=step;
 }
 if(active||conductor?.fieldHostilityWeight===0)return;
 for(const bandit of enemies){
  if(bandit.kind!=='bandit'||!bandit.tile||bandit.lookoutStarted||bandit.state!=='idle'||
     !bandit.seenFromFar||elapsed<(bandit.lookoutAt??0)||tileNoise(bandit.tile.i,bandit.tile.j,7987)>.22)continue;
  const distance=Math.hypot(player.x-bandit.home.x,player.z-bandit.home.z);
  if(distance<24||distance>57)continue;
  bandit.lookoutAt=elapsed+4.5;
  if(beginFieldBanditLookout(bandit,player)){bandit.lookoutStarted=true;break;}
 }
}
