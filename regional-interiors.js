'use strict';

let regionalRoom=null;
const regionalRoomSize=5;
const regionalInteriorNames={water:'Sluice gallery',kiln:'Firing tunnels',observatory:'Survey chambers'};
const regionalGateLabels={
 water:['The float has fallen. The lower gate is clear.','The float holds the gate shut. The weir above feeds this chamber.'],
 kiln:['The flue is drawing. The inner grille is clear.','Smoke backs up against the inner grille. The stack damper is outside.'],
 observatory:['The exterior instrument casts a line through the shutter.','The shutter has no bearing. Set the instrument outside.']
};

function regionalInteriorPlan(spec){
 const {site}=spec;
 const x=Math.floor(site.x),z=Math.floor(site.z);
 const hand=tileNoise(x,z,5570)<.5?-1:1;
 const arrangement=Math.floor(tileNoise(x,z,5571)*3);
 const cells=[],links=[],grid=new Map();
 function cell(gx,gz,kind='hall'){
  const key=gx+','+gz;
  if(grid.has(key))return grid.get(key);
  const c={x:regionalRoomSize*gx,z:regionalRoomSize*gz,gx,gz,kind};
  cells.push(c);grid.set(key,c);
  return c;
 }
 function join(a,b,controlled=false){
  if(Math.abs(a.gx-b.gx)+Math.abs(a.gz-b.gz)!==1)throw Error('Invalid regional interior passage');
  const link={a,b,controlled};links.push(link);return link;
 }
 const entry=cell(0,2,'entry'),junction=cell(0,1),lower=cell(0,0,'lower');
 const landing=cell(0,-1),exit=cell(0,-2,'outlet'),archive=cell(-hand,0,'archive');
 join(entry,junction);
 const gates=[join(junction,lower,true),join(lower,landing,true)];
 join(lower,archive);join(landing,exit);
 if(spec.style==='observatory'){
  const works=cell(hand,1,'works'),sideRoom=cell(-hand,1,'upper');
  join(junction,works);join(junction,sideRoom);
  return {cells,links,grid,entry,junction,lower,landing,exit,works,archive,sideRoom,gates};
 }

 // The direct gallery is controlled by the surface works. Each layout also
 // has a dry maintenance route, with a different shape and sightlines.
 const firing=spec.style==='kiln'&&site.kind===5;
 const vault=spec.style==='kiln'&&!firing;
 const returnsAtOutlet=vault||!firing&&arrangement===2;
 const upper=firing?[[hand,1],[2*hand,1],[2*hand,0],[2*hand,-1],[hand,-1]]:
  vault?[[hand,1],[hand,0],[hand,-1],[hand,-2]]:
  arrangement===0?[[hand,1],[hand,0],[hand,-1]]:
   arrangement===1?[[hand,1],[2*hand,1],[2*hand,0],[2*hand,-1],[hand,-1]]:
    [[hand,1],[hand,0],[2*hand,0],[2*hand,-1],[2*hand,-2],[hand,-2]];
 let last=junction,works;
 upper.forEach(([gx,gz],i)=>{
  const kind=i===(vault?1:Math.floor(upper.length/2))?'works':'upper';
  const q=cell(gx,gz,kind);
  join(last,q);
  if(kind==='works')works=q;
  last=q;
 });
 join(last,returnsAtOutlet?exit:landing);
 const sideRoom=cell(-hand,1,'upper');
 join(junction,sideRoom);
 return {cells,links,grid,entry,junction,lower,landing,exit,works,archive,sideRoom,gates};
}

function regionalPuzzleRecord(room){
 const journal=record.interiorPuzzles??={};
 return journal[room.spec.id]??={};
}
function regionalInteriorExitReady(spec){
 return Boolean(record?.interiorOutlets?.[spec.id]);
}
function regionalInteriorInputs(spec){
 const {site,style}=spec,mechanism=record.survey[site.id];
 const runoff=districtWetness(site.x,site.z);
 if(style==='water'){
  const route=weirRoute(site);
  const stage=route?stageAt(route,-19):0;
  const level=THREE.MathUtils.clamp(.27+stage*1.75+runoff*.05,0,.64);
  return {runoff,level,ready:level<.225};
 }
 const pipe=style==='observatory'&&site.kind===2;
 const pressure=mechanism?.organPressureUntil;
 const ready=pipe&&Number.isFinite(pressure)?pressure>record.fieldMinutes:
  Boolean(mechanism?.mechanism||style==='observatory'&&mechanism?.waterSight);
 return {runoff,level:0,ready};
}

function regionalInteriorCell(x,z){
 return regionalRoom?.plan.grid.get(Math.floor(x/regionalRoomSize+.5)+','+Math.floor(z/regionalRoomSize+.5));
}
function regionalInteriorFloorAllows(x,z){
 if(regionalRoom?.building)return fieldBuildingFloor(x,z,regionalRoom);
 if(regionalRoom?.throughRoad)return Math.abs(z)<=12.42&&throughRoadDistance(x,z,regionalRoom.points)<=1.65;
 return Boolean(regionalInteriorCell(x,z));
}
function regionalInteriorWet(x,z){
 if(regionalRoom?.style!=='water'||regionalRoom.level<.035)return false;
 return regionalInteriorCell(x,z)?.kind==='lower';
}
function buildRegionalPassages(room){
 const half=regionalRoomSize/2;
 for(const c of room.plan.cells)for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
  const side=room.plan.grid.get((c.gx+dx)+','+(c.gz+dz));
  if(side&&(dx<0||dz<0))continue;
  const link=side&&room.plan.links.find(l=>(l.a===c&&l.b===side)||(l.b===c&&l.a===side));
  const x=c.x+dx*half,z=c.z+dz*half;
  if(!link){
   solid(x,z,dx?.24:5.14,dx?5.14:.24);
   continue;
  }
  const yaw=dx?Math.PI/2:0;
  const end=1.87,wing=1.24;
  for(const sign of [-1,1])solid(x+dz*sign*end,z+dx*sign*end,wing,.24,yaw);
  if(!link.controlled)continue;
  const lintel=group(x,0,z);lintel.rotation.y=yaw;
  box(0,2.43,0,2.48,.22,.36,0x796d57,lintel);
  for(const sign of [-1,1])box(sign*1.17,1.13,0,.20,2.23,.30,0x716450,lintel);
  const gate=group(0,0,0,lintel);
  for(let i=-2;i<=2;i++)box(i*.39,1.16,0,.15,2.34,.19,0x554d40,gate);
  box(0,.56,0,2.15,.18,.22,0x8e7e5b,gate);
  box(0,1.76,0,2.15,.16,.22,0x8e7e5b,gate);
  link.gate=gate;link.x=x;link.z=z;link.yaw=yaw;
  link.body=solid(x,z,2.34,.23,yaw);
  for(const side of [-1,1]){
   const px=x+dx*side*.94,pz=z+dz*side*.94;
   target(px,pz,()=>link.passable?'':'E · Examine the closed passage',()=>explainRegionalWorks(room),1.18);
  }
 }
}
function updateRegionalGates(room,dt){
 const p=hero.position;
 const underneath=room.plan.gates.some(link=>{
  if(!link.passable)return false;
  const c=Math.cos(link.yaw),s=Math.sin(link.yaw);
  const dx=p.x-link.x,dz=p.z-link.z;
  return Math.abs(c*dx-s*dz)<1.48&&Math.abs(s*dx+c*dz)<.62;
 });
 const cell=regionalInteriorCell(p.x,p.z);
 const safeExit=underneath||cell?.kind==='lower'||cell?.kind==='archive';
 const mayOpen=room.shortcutReady||safeExit;
 const target=mayOpen?1:0;
 const old=room.gateOpen;
 room.gateOpen+=Math.sign(target-old)*Math.min(Math.abs(target-old),dt*1.7);
 const passable=room.gateOpen>.92||underneath;
 room.moving=Math.abs(room.gateOpen-target)>.001;
 if(old===0&&target===1||old===1&&target===0)
  regionalInteriorWorkSound(room.style==='water'?'gate':room.style==='kiln'?'kiln':'align');
 for(const link of room.plan.gates){
  link.gate.position.y=2.45*room.gateOpen;
  if(passable&&!link.passable)obstacles=obstacles.filter(b=>b!==link.body);
  if(!passable&&link.passable)obstacles.push(link.body);
  link.passable=passable;
 }
}

function enterRegionalInterior(spec,side='entry'){
 if(phase!=='desert'||ferry?.passenger||isPinned()||benchRest)return;
 if(side==='exit'&&(!spec.exit||!regionalInteriorExitReady(spec)))return;
 const style=spec.style,name=regionalInteriorName(spec);
 const outside=parkOutdoorWorld('regionalInterior',name,style==='water'?0x25332e:style==='kiln'?0x382e27:0x2c3037);
 const inputs=regionalInteriorInputs(spec);
 const room=regionalRoom={spec,style,outside,entrySide:side,plan:regionalInteriorPlan(spec),gateOpen:0,
  runoff:inputs.runoff,level:inputs.level,exteriorReady:inputs.ready,shortcutReady:false,
  puzzleComplete:Boolean(record.interiorPuzzles?.[spec.id]?.complete),
  outletOpen:regionalInteriorExitReady(spec)?1:0,moving:false,focus:new THREE.Vector3()};
 viewAngle=0;
 buildRegionalInteriorArt(room);
 buildRegionalPassages(room);

 const {entry,exit,works,archive}=room.plan;
 target(entry.x,entry.z+1.4,'E · Back outside',()=>leaveRegionalInterior('entry'),1.42);
 target(exit.x,exit.z-1.35,()=>{
  if(spec.exit&&regionalInteriorExitReady(spec))return 'E · Go out through the far door';
  if(!room.puzzleComplete)return 'E · Inspect the locked passage';
  return spec.exit?'E · Lift the door bar':'E · Inspect the sealed wall';
 },()=>{
   if(!room.puzzleComplete&&!regionalInteriorExitReady(spec)){
    tell(style==='water'?'The rake has to run clear before the bar will lift.':
     style==='kiln'?'Seat the works catch before trying the bar.':
     'The survey plate has to be pinned before the bar will lift.',3.8);
    return;
   }
   if(spec.exit){
    if(!regionalInteriorExitReady(spec)){
     (record.interiorOutlets??={})[spec.id]=true;
     noteRegionalInterior(spec);
     const mark=spec.id+'/outlet';
     record.survey[mark]??={name:spec.site.name+' · Far door',x:spec.exit.x,z:spec.exit.z};
     saveBasin();
     regionalInteriorWorkSound('complete');
     tell(spec.crossing?'The far door opens onto the opposite bank. The bar stays up.':
      'The far door is free from either side.');
    }else leaveRegionalInterior('exit');
   }else{
    noteRegionalInterior(spec);
    tell('The last stones are set against solid ground.');
   }
  },1.5);
 if(style==='water'){
  target(works.x,works.z,()=>regionalWorkLabel(room),()=>operateRegionalWorks(room),1.5);
  installSluicePuzzle(room);
 }else if(style==='kiln')installDraftPuzzle(room);
 else{
  installSurveyPuzzle(room);
  target(archive.x,archive.z,()=>room.puzzleComplete?'E · Check copied bearing':'E · Fix and copy the survey plate',
   ()=>recordSurveyPlate(room),1.5);
 }
 installRegionalEncounter(room);

 const at=side==='exit'?exit:entry;
 hero.position.set(at.x,0,at.z+(side==='exit'?.30:-.30));
 hero.rotation.y=side==='exit'?Math.PI:0;
 room.focus.copy(hero.position);
 tickRegionalInterior(0);
 room.gateOpen=room.shortcutReady?1:0;
 updateRegionalGates(room,0);
 regionalInteriorCamera(0);
}
function regionalWorkLabel(room){
 return record.survey[room.spec.site.id]?.mechanism?'E · Inspect the surface linkage':'E · Raise the surface weir';
}
function operateRegionalWorks(room){
 const {site}=room.spec;
 const entry=record.survey[site.id]??={name:site.name,x:site.x,z:site.z};
 if(entry.mechanism){explainRegionalWorks(room);return}
 entry.mechanism=1;
 entry.marked=true;
 // The water travels immediately. The parked terrain takes its new pose
 // after the surveyor returns to the surface.
 const [,i,j]=site.id.split('/').map(Number),tile=loadedTiles.get(i+','+j);
 if(tile?.site?.id===site.id){tile.previous=0;tile.started=elapsed}
 markWeirGateChange(weirRoute(site),0,1);
 saveBasin();
 regionalInteriorWorkSound('gate');
 tell('The linkage lifts the surface weir. Water starts feeding the rinse bypass.',4);
}
function explainRegionalWorks(room){
 const {style,spec}=room;
 const messages=style==='kiln'&&spec.site.kind!==5?
  ['The raised basket has lifted the counterweight.','The grille shares a counterweight with the basket outside.']:
  style==='observatory'&&spec.site.kind===2?
   ['Air from the organ holds the survey shutter up.',
    'The bellows have emptied. Sound the organ outside to lift the shutter.']:
   regionalGateLabels[style];
 tell(messages[Number(!room.shortcutReady)],4);
}
function regionalInteriorName(spec){
 return spec.style==='kiln'&&spec.site.kind!==5?'Counterweight vault':regionalInteriorNames[spec.style];
}
function noteRegionalInterior(spec){
 if(record.survey[spec.id])return;
 record.survey[spec.id]={name:spec.site.name+' · '+regionalInteriorName(spec),x:spec.entry.x,z:spec.entry.z};
 saveBasin();
}
function tickRegionalInterior(dt){
 const room=regionalRoom;
 if(!room)return;
 if(room.building){advanceAwayFerry(dt);return}
 if(room.throughRoad){tickThroughRoad(room,dt);return}
 if(room.annex){tickFieldAnnex(room,dt);return}
 advanceAwayFerry(dt);
 const inputs=regionalInteriorInputs(room.spec);
 room.runoff=inputs.runoff;
 room.level+=Math.sign(inputs.level-room.level)*Math.min(Math.abs(inputs.level-room.level),dt*.34);
 room.exteriorReady=room.style==='water'?
  room.level<(room.exteriorReady?.248:.218):inputs.ready;
 if(room.style==='water')tickSluicePuzzle(room,dt);
 else if(room.style==='kiln')tickDraftPuzzle(room,dt);
 else tickSurveyPuzzle(room);
 tickRegionalEncounter(room,dt);
 if(room.water){
  room.water.position.y=room.level-.06;
  room.water.visible=room.level>.018;
 }
 updateRegionalGates(room,dt);
 if(room.bearingBeam)room.bearingBeam.visible=room.shortcutReady;
 if(room.outletDoor){
  if(regionalInteriorExitReady(room.spec))room.outletOpen=Math.min(1,room.outletOpen+dt*2);
  room.outletDoor.position.y=room.outletOpen*2.35;
  room.outletDoor.visible=room.outletOpen<1;
 }
}
function regionalInteriorCamera(dt){
 const room=regionalRoom,p=hero.position;
 if(room.building){
  room.focus.lerp(p,dt?1-Math.exp(-8*dt):1);
  const {x,z}=room.focus;
  camera.position.set(x+.45,4.80,z+4.37);
  camera.lookAt(x,.35,z-.62);
  return;
 }
 if(room.throughRoad){throughRoadCamera(room,dt);return}
 room.focus.lerp(p,dt?1-Math.exp(-8*dt):1);
 const {x,z}=room.focus;
 camera.position.set(x+.35,7.45,z+6.4);
 camera.lookAt(x,.45,z-1.1);
}
function leaveRegionalInterior(side){
 const room=regionalRoom;
 if(side!==room.entrySide&&room.spec.exit)
  noteFieldRoute(room.spec.id,room.spec.site.name,room.entrySide==='entry',room.spec.crossing?
   'Used the gallery from both banks. Two brass marks at each door.':
   'Walked between the front and far doors of the '+regionalInteriorName(room.spec).toLowerCase()+'.');
 const spawn=room.spec[side]??room.spec.entry;
 const retired=world;
 regionalRoom=null;
 resumeOutdoorWorld(room.outside,spawn);
 retired.traverse(node=>{
  if(node.isInstancedMesh)node.dispose();
  if(node.userData.temporary){node.geometry.dispose();node.material.dispose()}
 });
}
