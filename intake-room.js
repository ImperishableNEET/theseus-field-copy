'use strict';
let intakeShore, intakeVisit;

function openIntakePhoto(){
 if(overlay)return;
 fieldNote('paper/intake',{kind:'Photograph',title:'Under the ferry shelter',
  text:'A print left at the shelter. The water was low when this was taken.',image:'intake'});
 keys.clear(); overlay='intake-photo'; $('hint').hidden=true;
}
function putAwayPhoto(){
 overlay='';keys.clear();
}
function paintIntakePhoto(ctx,w,h){
 const paper=intakePhotoCanvas(), width=Math.min(h*1.14,w*.91);
 const height=width*paper.height/paper.width;
 ctx.save();
 ctx.fillStyle='rgba(14,17,15,.87)';ctx.fillRect(0,0,w,h);
 ctx.drawImage(paper,(w-width)/2,(h-height)/2,width,height);
 ctx.textAlign='center';ctx.fillStyle='#e1d5af';ctx.font=Math.round(h*.032)+'px serif';
 ctx.fillText('Space · Put photograph away',w/2,(h+height)/2+h*.048);
 ctx.restore();
}

function intakeHeight(z){return Math.max(0,Math.min(2.1,(z+2.6)*.42))}
function onIntakePontoon(x,z){
 return !!intakeVisit.pontoon&&x>=1.47&&x<=3.55&&z>=-3.85&&z<=2.4;
}
function intakeWalkingHeight(x,z){
 return onIntakePontoon(x,z)?intakeVisit.pontoon.position.y:intakeHeight(z);
}
function intakeFloorAllows(x,z){
 if(Math.abs(x)>4.8||z< -6.7||z>5.65)return false;
 if(intakeVisit.pontoon&&Math.abs(intakeWalkingHeight(x,z)-hero.position.y)>.32)return false;
 if(onIntakePontoon(x,z))return true;
 if(z>2.4||z< -2.6)return intakeHeight(z)+.37>=intakeVisit.water.position.y||z>2.4;
 return x< -2.55&&intakeHeight(z)+.37>=intakeVisit.water.position.y;
}

function intakeDoor(x,y,z,label,side){
 const door=group(x,y,z);
 if(side==='intake')door.rotation.y=Math.PI/2;
 box(0,1.15,0,1.65,2.3,.18,0x202a26,door);
 for(const dx of [-1,1])box(dx,1.19,0,.35,2.4,.55,0x8c8873,door);
 box(0,2.44,0,2.34,.31,.55,0xa5a18d,door);
 for(const dx of [-.51,0,.51])box(dx,1.1,.12,.05,2.1,.08,0x41483d,door);
 target(x+(side==='intake'?1:0),z+(side==='intake'?0:1),label,()=>leaveIntake(side),1.65);
}

function enterIntake(side){
 if(phase!=='desert'||ferry?.passenger||(side==='outlet'&&!record.intakeDrained))return;
 if(record.intakeFitting!=='bank'&&record.intakeFitting!=='float'){
  const visited=record.intakeDrained||record.survey?.['drain/intake'];
  record.intakeFitting=!visited&&(record.seed&32)?'float':'bank';
  saveBasin();
 }
 if(side!=='shaft')rememberIntakeDoor(side);
 prepareLakeShaft();
 intakeVisit=/** @type {{entrySide: string, outside: ReturnType<typeof parkOutdoorWorld>, water?: THREE.Group, dryLevel?: number, pontoon?: THREE.Group, wheel?: THREE.Group}} */ ({entrySide:side,outside:parkOutdoorWorld('intake','Intake chamber',0x28302b)});
 lights(0xbac9c2,1.35);
 // Near wall is cut away for the fixed gallery camera. The high mineral stripe
 // continues across the exposed masonry after the level drops.
 box(0,-.35,0,10.6,.66,14,0x706e5c);
 box(0,1.04,4.35,10.6,2.12,4,0x827e69);
 for(const x of [-5.3,5.3]){
  box(x,2,-.4,.48,4.6,13.6,0x8c8a76,world,true);
  box(x-Math.sign(x)*.26,1.48,-.4,.05,.13,13.5,0xbdbaa0);
 }
 box(0,1.95,-7.1,10.9,4.6,.54,0xb2aa90,world,true);
 box(0,1.51,-6.8,10.5,.12,.08,0xb2b39a);
 for(let i=0;i<12;i++){
  const z=-2.6+(i+.5)*5/12,h=intakeHeight(z);
  box(-3.94,h*.5-.06,z,2.75,h+.12,.43,i%3===0?0x8d8b75:0x787c68);
 }
 for(let i=0;i<5;i++)box(-.4+i*.85,.035,0,.18,.09,4.4,0x3d4239);
 intakeDoor(-4.96,2.1,4.8,'E · Return to shore','intake');
 intakeDoor(1.6,0,-6.64,'E · Follow outlet','outlet');
 const floating=record.intakeFitting==='float';
 const dryLevel=floating?-.56:-.14;
 const water=group(.02,record.intakeDrained?dryLevel:1.48,-2.25);
 intakeVisit.water=water;intakeVisit.dryLevel=dryLevel;
 const wheelX=floating?3.43:1.8,wheelZ=floating?-2.77:3.05;
 let stem;
 if(floating){
  const pontoon=group(2.51,water.position.y+.62,-.725);
  intakeVisit.pontoon=pontoon;
  for(const x of [-.76,.76])box(x,-.33,0,.43,.53,6.31,0x685640,pontoon);
  for(let i=0;i<12;i++)
   box(0,-.06,(i-5.5)*.525,2.13,.12,.50,i%3?0x948366:0xaf9c77,pontoon);
  for(const z of [-3.60,2.08]){
   box(3.74,1.32,z,.16,3.55,.16,0x515c52);
   box(1.04,.10,z+.725,.28,.15,.18,0x797862,pontoon);
  }
  // The wheel rides on the stage. Its square sleeve slides down a fixed spindle.
  box(wheelX,1.78,wheelZ,.14,4.40,.14,0x4e5048);
  stem=group(wheelX-2.51,1.10,wheelZ+.725,pontoon);
 }else stem=group(wheelX,3.2,wheelZ);
 box(0,-.48,0,.32,1.45,.38,0x514f43,stem);
 const wheel=group(0,.23,.26,stem);
 mesh(geo('intake-wheel',()=>new THREE.TorusGeometry(.61,.085,4,12)),0xb97048,0,0,0,wheel);
 for(let i=0;i<3;i++)box(0,0,0,1.12,.077,.09,0xc58c58,wheel).rotation.z=i*Math.PI/3;
 box(.55,0,.12,.12,.13,.28,0xd2aa75,wheel);
 solid(wheelX,wheelZ,.44,.34);
 intakeVisit.wheel=wheel;
 target(wheelX,wheelZ+.47,()=>record.intakeDrained||
  (floating&&!onIntakePontoon(hero.position.x,hero.position.z))?'':'E · Turn drain wheel',()=>{
  if(record.intakeDrained)return;
  record.intakeDrained=true;
  fieldTales.observe('drain','intake');
  saveBasin();
  if(audio){
   const now=audio.currentTime;
   playFoley('windingRatchet',now,176,.32,.23);
   playFoley('drainDraw',now+.24,184,.38,-.20);
  }
 },2);
 box(0,0,0,10.3,.04,8.95,0x576e66,water);
 for(let i=0;i<5;i++)box(.35+(i%3)*.93,.027,-3.65+i*.66,.72+i%2*.55,.008,.047,0x8d9a88,water);
 intakeShaftRungs();
 if(side==='shaft')hero.position.set(3.22,2.1,4.05);
 else hero.position.set(side==='intake'?-3.8:1.6,side==='intake'?2.1:0,side==='intake'?4.65:-5.18);
 hero.rotation.y=side==='intake'?0:Math.PI;intakeCamera();
}
function tickIntake(dt){
 const v=intakeVisit;
 advanceAwayFerry(dt);
 if(record.intakeDrained&&v.water.position.y>v.dryLevel){
  const remaining=v.water.position.y-v.dryLevel;
  const drop=Math.min(dt*.52,remaining);
  v.water.position.y-=drop;v.wheel.rotation.z+=drop*4.7;
  if(v.pontoon)v.pontoon.position.y=v.water.position.y+.62;
  if(remaining>.48&&remaining-drop<=.48&&audio)playFoley('drainTail',audio.currentTime,184,.26,-.20);
 }
}
function intakeCamera(){
 const p=hero.position;
 camera.position.set(p.x*.58,6.7+p.y*.55,p.z+7.8);
 camera.lookAt(p.x*.78,p.y+.60,p.z-1.5);
}
function leaveIntake(side){
 if(side==='shaft'){
  const outside=intakeVisit.outside;intakeVisit=null;resumeOutdoorWorld(outside,lakeShaftExit());return;
 }
 rememberIntakeDoor(side);
 const from=intakeVisit.entrySide;
 if(from!==side&&from!=='shaft')
  noteFieldRoute('intake','Intake chamber',from==='intake','Walked between the headwall and relief outlet.');
 const outside=intakeVisit.outside,door=intakeShore[side];
 const house=lakeside.house.getWorldPosition(new THREE.Vector3());
 const yaw=side==='outlet'?Math.atan2(door.x-house.x,door.z-house.z):door.yaw;
 intakeVisit=null;resumeOutdoorWorld(outside,{x:door.x,z:door.z,yaw});
}
