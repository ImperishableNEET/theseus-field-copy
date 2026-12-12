'use strict';

const regionalEntranceStyles={
 0:'observatory',2:'observatory',4:'observatory',7:'observatory',
 5:'kiln',10:'kiln',12:'kiln',8:'water',13:'water'
};
const regionalEntranceLabels={
 observatory:'E · Enter survey chamber',
 kiln:'E · Enter firing gallery',
 water:'E · Enter sluice works'
};
const regionalEntranceChances={observatory:.38,kiln:.61,water:.69};

function initCrossingGalleries(){
 const terrain=record.terrain;
 if(terrain.crossingGalleryVersion)return;
 const surveyed=Object.keys(terrain.provinces);
 if(surveyed.length)terrain.legacyCrossingGalleries=Object.fromEntries(surveyed.map(key=>[key,1]));
 terrain.crossingGalleryVersion=1;
}

function regionalEntranceRank(i,j,site){
 const style=regionalEntranceStyles[site?.kind];
 if(!style||Math.hypot(site.x,site.z)<110)return null;
 const roll=tileNoise(i,j,7240);
 return roll<regionalEntranceChances[style]?roll/regionalEntranceChances[style]:null;
}

function regionalEntrancePosition(tile,x,z,yaw){
 const {i,j,bodies,weirRoutes,fieldShelter,fieldHabitat}=tile;
 if(Math.abs(x-i*tileSize)>tileSize*.5-8||Math.abs(z-j*tileSize)>tileSize*.5-8)return null;
 if(fieldShelter&&Math.hypot(x-fieldShelter.frame.position.x,z-fieldShelter.frame.position.z)<11)return null;
 if(fieldHabitat&&Math.hypot(x-fieldHabitat.x,z-fieldHabitat.z)<11)return null;
 const frame={position:{x,z},rotation:{y:yaw}};
 const doorstep=passagePoint(frame,0,1.7);
 const floor=sandHeight(doorstep.x,doorstep.z),legacy=legacyFoundation(tile.site.x,tile.site.z);
 for(const dx of [-2.45,0,2.45])for(const dz of [-3.4,-1.5,.2,1.7,3.4,5]){
  // The apron narrows to a single tread at its far end.
  if(dz>3.4&&dx!==0)continue;
  const p=passagePoint(frame,dx,dz);
  if(lakeDistance(p.x,p.z)<1.28||evaluationPathClearance(p.x,p.z)||freightGroundWeight(p.x,p.z)>.20||
   quarryBed(p.x,p.z)||settlementReserve(p.x,p.z)||protectedGround(p.x,p.z))return null;
  if(districtReserve(weirRoutes,p.x,p.z))return null;
  const stream=groundWeir(p.x,p.z,weirRoutes);
  if(stream&&stream.r<stream.halfWidth+2.6)return null;
  if(bodies.some(body=>{
   const u=p.x-body.x,v=p.z-body.z;
   return Math.abs(u*body.cos-v*body.sin)<body.w/2+.72&&
    Math.abs(u*body.sin+v*body.cos)<body.d/2+.72;
  }))return null;
  const ground=sandHeight(p.x,p.z),grade=ground-floor;
  if(!legacy&&!foundationDryAt(p.x,p.z,ground,weirRoutes))return null;
  if(grade<-.72||grade>(dz>0?.33:1.15))return null;
 }
 return {x,z,yaw,floor,doorstep:{...doorstep,yaw}};
}

function planRegionalEntrance(tile,style,other){
 const {site,i,j}=tile;
 const start=tileNoise(i,j,7241)*Math.PI*2;
 if(style==='water'){
  const route=weirRoute(site),hand=start<Math.PI?1:-1;
  for(const d of other?[24,17,29,11]:[-13,-19,-9,11]){
   for(const side of [hand,-hand])for(const offset of [14,18,22]){
    const p=weirPoint(route,d,side*offset);
    if(other&&Math.hypot(p.x-other.x,p.z-other.z)<17)continue;
    const placed=regionalEntrancePosition(tile,p.x,p.z,
     Math.atan2(site.x-p.x,site.z-p.z));
    if(placed)return placed;
   }
  }
  return null;
 }
 const bearing=other?Math.atan2(other.x-site.x,other.z-site.z)+Math.PI:start;
 for(const radius of [15,19,24])for(const offset of [0,.64,-.64,1.28,-1.28,1.92,-1.92,Math.PI]){
  const angle=bearing+offset;
  const x=site.x+radius*Math.sin(angle),z=site.z+radius*Math.cos(angle);
  if(other&&Math.hypot(x-other.x,z-other.z)<17)continue;
  const placed=regionalEntrancePosition(tile,x,z,angle+Math.PI);
  if(placed)return placed;
 }
 return null;
}

function planSluiceCrossing(tile,entry){
 const {site}=tile;
 if(legacyFrontierFade(site.x,site.z,record.terrain.legacyCrossingGalleries)<1)return null;
 const route=weirRoute(site);
 const along=(entry.z-site.z)*route.direction;
 const center=weirPoint(route,along);
 const bank=Math.sign(entry.x-center.x)*route.direction;
 if(!bank)return null;
 for(const distance of [18,25,11,30])for(const offset of [14,18,22]){
  const point=weirPoint(route,distance,-bank*offset);
  const toward=weirPoint(route,route.crossing);
  const yaw=Math.atan2(toward.x-point.x,toward.z-point.z);
  const outlet=regionalEntrancePosition(tile,point.x,point.z,yaw);
  if(!outlet||legacyFrontierFade(point.x,point.z,record.terrain.legacyCrossingGalleries)<1)continue;
  if(Math.hypot(point.x-entry.x,point.z-entry.z)<18)continue;
  // The new door must lead onto its own bank, even with the ford submerged.
  const step=outlet.doorstep;
  const crossSection=weirPoint(route,(step.z-site.z)*route.direction);
  if((step.x-crossSection.x)*route.direction*bank>=0)continue;
  return outlet;
 }
 return null;
}

function makeRegionalEntrance(tile,place,style,outlet){
 const {x,z,yaw,floor}=place;
 const frame=group(x,floor,z,tile.root);
 frame.rotation.y=yaw;
 const palette=watershedMasonry[groundBiome(x,z)]??watershedMasonry.sand;
 const wall=style==='kiln'?0x825d47:palette.stone;
 const edge=style==='kiln'?0xb17753:palette.cap;
 const door=style==='water'?0x454f46:style==='kiln'?0x4f392c:0x4d4d46;
 const stone=(x,y,z,w,h,d,tint=wall)=>cutStone(x,y,z,w,h,d,tint,frame);
 const panel=(x,y,z,w,h,d,tint)=>box(x,y,z,w,h,d,tint,frame);
 // Low retaining wings and oversized footings meet uneven ground below the door.
 for(const side of [-1,1]){
  stone(side*1.66,.81,-1.29,1.08,3.02,3.10);
  stone(side*2.12,.05,-.35,.57,1.64,1.90);
  stone(side*1.84,.98,.41,.74,2.21,.65);
  stone(side*1.13,.72,.34,.42,2.73,.55,edge);
 }
 stone(0,.77,-2.64,3.60,2.94,.55);
 stone(0,2.42,-1.16,4.46,.42,3.55,edge);
 stone(0,2.66,-1.14,3.94,.30,3.18);
 panel(0,.99,.11,1.87,2.26,.24,0x302e27);
 for(let n=0;n<7;n++)panel((n-3)*.247,1.02,.247,.234,2.10,.10,door);
 for(const y of [.49,1.56]){
  panel(0,y,.33,1.76,.095,.07,0x31312a);
  for(const side of [-1,1])panel(side*.76,y,.38,.06,.06,.055,palette.mark);
 }
 panel(.49,1.01,.39,.22,.105,.14,edge);
 if(style==='kiln'){
  for(let n=-2;n<=2;n++){
   const wedge=stone(n*.37,2.22-Math.abs(n)*.076,.49,.41,.30,.51,edge);
   wedge.rotation.z=-n*.14;
  }
  stone(-1.17,2.98,-2.01,.69,.65,.75,wall);
  panel(-1.17,3.32,-2.01,.37,.062,.43,0x37312d);
 }else if(style==='water'){
  panel(0,2.20,.53,1.94,.26,.35,0x4c5549);
  for(const side of [-1,1])panel(side*1.17,1.84,.69,.12,.59,.13,palette.mark);
 }else{
  stone(0,2.2,.51,2.12,.34,.55,edge);
  panel(0,2.79,.39,.96,.33,.20,wall);
  panel(0,2.82,.50,.63,.082,.06,0x45423a);
 }
 for(const [localZ,width,length] of [[.69,1.95,.82],[1.44,1.73,.70],[2.55,1.43,.76],[3.61,1.15,.71]]){
  const p=passagePoint(frame,0,localZ);
  const y=sandHeight(p.x,p.z)-floor;
  panel(0,y-.075,localZ,width,.19,length,edge);
 }
 const body=passagePoint(frame,0,-1.26);
 tile.bodies.push(solid(body.x,body.z,4.4,3.4,yaw));
 if(outlet)panel(1.55,1.48,.77,.23,.41,.075,palette.mark);
}

function buildRegionalInteriorEntrances(tile){
 const {i,j,site}=tile;
 const rank=regionalEntranceRank(i,j,site);
 if(rank===null)return;
 for(const [di,dj] of [[-1,0],[0,-1],[0,1],[1,0]]){
  const neighbor=remoteSite(i+di,j+dj);
  if(!neighbor||Math.hypot(site.x-neighbor.x,site.z-neighbor.z)>=91)continue;
  const otherRank=regionalEntranceRank(i+di,j+dj,neighbor);
  if(otherRank!==null&&otherRank<rank)return;
 }
 const style=regionalEntranceStyles[site.kind];
 const entry=planRegionalEntrance(tile,style,null);
 if(!entry)return;
 const hasOutlet=tileNoise(i,j,7242)<(style==='water'?.92:.67);
 const crossing=hasOutlet&&style==='water'?planSluiceCrossing(tile,entry):null;
 const exit=hasOutlet?(crossing??planRegionalEntrance(tile,style,entry)):null;
 const spec={id:'regional/'+site.id,site,style,crossing:Boolean(crossing),entry:entry.doorstep,exit:exit?.doorstep??null};
 tile.controls??=[];
 for(const [side,place] of /** @type {['entry' | 'exit', typeof entry][]} */ ([['entry',entry],['exit',exit]])){
  if(!place)continue;
  makeRegionalEntrance(tile,place,style,side==='exit');
  if(crossing)markSluiceBankDoor(tile,place,side);
  const {x,z}=place.doorstep;
  const ready=()=>side==='entry'||regionalInteriorExitReady(spec);
  const label=style==='kiln'&&site.kind!==5?'E · Enter counterweight vault':regionalEntranceLabels[style];
  target(x,z,()=>ready()?label:crossing?'E · Check the sluice door':'',()=>{
   if(ready())enterRegionalInterior(spec,side);
   else if(crossing)tell('Barred from inside. Two brass marks on the post.',3.5);
  },1.6);
  tile.controls.push(targets.at(-1));
 }
 tile.regionalInterior=spec;
}

function markSluiceBankDoor(tile,place,side){
 const frame={position:place,rotation:{y:place.yaw}};
 // Matching plates face the ford. The far bank has a copper cap.
 for(const x of [-1.42,1.42]){
  const p=passagePoint(frame,x,.67);
  const y=sandHeight(p.x,p.z);
  const post=group(p.x,y,p.z,tile.root);
  post.rotation.y=place.yaw;
  box(0,.46,0,.19,.94,.20,0x554c38,post);
  box(0,.71,.112,.17,.25,.037,0xab9862,post);
  box(0,.73,.138,.12,.038,.031,0xd8c494,post);
  box(0,.64,.138,.12,.038,.031,0xd8c494,post);
  if(side==='exit')box(0,.88,.115,.15,.06,.033,0x718e82,post);
 }
}
