'use strict';

const conditionMax=3;
const fieldCondition={
 recentUntil:-1,flashUntil:-1,protectionUntil:-1,event:'',checkAt:-1,safe:new WeakMap()
};
function currentFieldCondition(){
 const value=record?.condition;
 return Number.isInteger(value)&&value>0&&value<=conditionMax?value:conditionMax;
}
function restFieldCondition(){
 if(!record||currentFieldCondition()===conditionMax)return false;
 record.condition=conditionMax;
 fieldCondition.event='heal';fieldCondition.recentUntil=elapsed+2.05;fieldCondition.flashUntil=elapsed+.24;
 saveBasin();return true;
}
function fieldConditionProtected(){
 const windowDuration=guardStep.kind==='flip'?.53:guardStep.duration;
 return elapsed<fieldCondition.protectionUntil||(guardStep.phase===1&&guardStep.time>windowDuration*.21&&guardStep.time<windowDuration*.67);
}
function bruiseFieldCondition(points=1){
 if(!record||fieldConditionProtected())return false;
 const remaining=currentFieldCondition()-points;
 const exhausted=remaining<=0;
 record.condition=exhausted?conditionMax:remaining;
 fieldCondition.event=exhausted?'setback':'hurt';
 fieldCondition.recentUntil=elapsed+2.1;fieldCondition.flashUntil=elapsed+(exhausted?.32:.16);
 if(exhausted)fieldCondition.protectionUntil=elapsed+3.1;
 saveBasin();return exhausted;
}
function fieldEncounterDistance(x,z){
 let distance=Infinity;
 for(const creature of [hopper,conductor?.home,conductor?.guest]){
  if(!creature||creature.state==='fallen')continue;
  const p=creature.root.position;
  distance=Math.min(distance,Math.hypot(x-p.x,z-p.z));
 }
 return Math.min(distance,fieldEnemyDistance(x,z));
}
function fieldRecoverySpot(x,z){
 if(!loadedTiles.has(Math.floor(x/tileSize+.5)+','+Math.floor(z/tileSize+.5)))return false;
 if(lakeDistance(x,z)<.99||fieldEncounterDistance(x,z)<7.5||!canWalk(x,z))return false;
 const y=sandHeight(x,z);
 for(const [dx,dz] of [[.48,0],[-.48,0],[0,.48],[0,-.48]]){
  if(!canWalk(x+dx,z+dz)||Math.abs(sandHeight(x+dx,z+dz)-y)>.48)return false;
 }
 return true;
}
function retreatFieldCondition(origin){
 const p=hero.position;
 const outward=Math.hypot(p.x-origin.x,p.z-origin.z)>.15?Math.atan2(p.x-origin.x,p.z-origin.z):hero.rotation.y;
 let stop=null;
 for(const radius of [8,11,15,20,26,36]){
  for(const offset of [0,.40,-.40,.81,-.81,1.24,-1.24,1.81,-1.81,2.49,-2.49,Math.PI]){
   const x=p.x+radius*Math.sin(outward+offset),z=p.z+radius*Math.cos(outward+offset);
   if(fieldRecoverySpot(x,z)){stop={x,z};break}
  }
  if(stop)break;
 }
 const saved=fieldCondition.safe.get(world);
 if(!stop&&saved&&fieldRecoverySpot(saved.x,saved.z))stop=saved;
 if(!stop){
  const approach=inlandDoorSpawn();
  if(fieldRecoverySpot(approach.x,approach.z))stop=approach;
 }
 if(stop){
  p.set(stop.x,sandHeight(stop.x,stop.z),stop.z);
  fieldCamera.actor=null;
  rig.lastX=p.x;rig.lastZ=p.z;
 }
 for(const foot of rig.contacts)foot.held=false;
 groundFieldShadow();
 locomotion.actor=null;keys.clear();resetOrbit();resetCombat();resetHeroTool();
}
function tickFieldCondition(dt){
 if(!dt||phase!=='desert'||ferry?.passenger||elapsed<fieldCondition.checkAt)return;
 fieldCondition.checkAt=elapsed+.36;
 const p=hero.position,safe=fieldCondition.safe.get(world);
 if(safe&&Math.hypot(safe.x-p.x,safe.z-p.z)<2.5)return;
 if(fieldRecoverySpot(p.x,p.z))fieldCondition.safe.set(world,{x:p.x,z:p.z});
}
function fieldConditionThreat(){
 if(phase==='lift'){
  const enemy=liftCreature;
  if(!enemy||enemy.state==='spent')return false;
  const p=hero.position,q=enemy.root.position;
  return Math.abs(p.y-q.y)<.92&&Math.hypot(p.x-q.x,p.z-q.z)<7.3;
 }
 if(phase!=='desert'||ferry?.passenger)return false;
 if(fieldEnemyThreat())return true;
 if(!hopper)return false;
 const p=hero.position,q=hopper.root.position;
 return ['wind','air','glide','pin','stun','recoil'].includes(hopper.state)&&Math.hypot(p.x-q.x,p.z-q.z)<8.2;
}
function fieldConditionKey(){
 if(overlay||(phase!=='desert'&&phase!=='lift')||phase==='desert'&&ferry?.passenger)return '';
 if(horseKickCollapse)return 'setback:0';
 if(elapsed>=fieldCondition.recentUntil&&!fieldConditionThreat())return '';
 if(elapsed<fieldCondition.flashUntil)return fieldCondition.event+':'+currentFieldCondition();
 return String(currentFieldCondition());
}
function paintFieldCondition(ctx,w,h){
 const key=fieldConditionKey();if(!key)return;
 const active=Math.min(w,h*4/3),scale=Math.min(h/240,active/240),right=(w+active)*.5-active*.055;
 const y=Math.max(h*.064,fieldClockMinute()===null?0:(phase==='desert'?48:27)*scale),x=right-41*scale;
 const count=key.startsWith('setback:')?0:currentFieldCondition(),hurt=key.startsWith('hurt:')||key.startsWith('setback:');
 ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
 ctx.fillStyle='rgba(27,27,20,.80)';
 ctx.beginPath();ctx.moveTo(0,3);ctx.lineTo(3,0);ctx.lineTo(41,0);ctx.lineTo(41,12);
 ctx.lineTo(38,15);ctx.lineTo(0,15);ctx.closePath();ctx.fill();
 for(let i=0;i<3;i++){
  const left=5+i*11,y=4,full=i<count;
  ctx.fillStyle=full?(key.startsWith('heal:')?'#f1d99d':'#d0b579'):(hurt?'#906254':'#68614e');
  ctx.beginPath();ctx.moveTo(left,y+2);ctx.lineTo(left+2,y);ctx.lineTo(left+8,y);
  ctx.lineTo(left+8,y+5);ctx.lineTo(left+6,y+7);ctx.lineTo(left,y+7);ctx.closePath();ctx.fill();
  ctx.fillStyle=full?'#f0d39a':'#292a20';ctx.fillRect(left+2,y+2,4,3);
 }
 ctx.restore();
}
