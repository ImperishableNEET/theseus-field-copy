'use strict';

const throughRoadVersion=1,throughRoadLimit=8;
const throughRoadNames={shelter:'Shelter',ford:'Cart crossing',quarry:'Quarry refuge'};
const throughRoadSkies={sand:0x9f8469,wood:0x536d61,chalk:0x9d9a8c,orchard:0x71826b,
 basalt:0x626262,copper:0x80705d,frost:0x8c9ba2};

function throughRoadBank(){
 return record.throughRoads??={version:throughRoadVersion,roads:[]};
}

function throughRoadTrace(d,message){
 d.throughRoadTrace=message;
 d.trace.push({time:Math.round(d.clock),beat:d.beat,pressure:+d.pressure.toFixed(2),act:'Road · '+message});
 if(d.trace.length>32)d.trace.shift();
}

function throughRoadDebug(d,p){
 if(d.throughRoadTrace)return d.throughRoadTrace;
 const roads=record.throughRoads?.roads;
 if(!roads?.length)return '';
 const road=roads.find(route=>route.ends.some(end=>Math.hypot(end.x-p.x,end.z-p.z)<32));
 if(!road)return '';
 if(road.state==='pending')return 'Road · '+road.walked+' paces retained · still near one end';
 return 'Road · '+road.distance+' survey paces between mouths · '+road.uses+' traversals';
}

function planThroughRoadMouth(kind,id,frame,choices){
 for(const [x,z,yaw] of choices){
  const mouth=passagePoint(frame,x,z),basis={position:mouth,rotation:{y:yaw}};
  const marks=[[-1.32,0],[1.32,0],[0,.94],[0,1.80],[-.55,1.80],[.55,1.80],[0,2.6]];
  if(!marks.every(([u,v])=>{
   const p=passagePoint(basis,u,v),height=sandHeight(p.x,p.z);
   return isThroughRoadGroundLoaded(p)&&canWalk(p.x,p.z)&&streamDepth(p.x,p.z)<.07&&
    Math.abs(height-sandHeight(mouth.x,mouth.z))<.48;
  }))continue;
  return {id,kind,...mouth,yaw,biome:groundBiome(mouth.x,mouth.z)};
 }
 return null;
}

function isThroughRoadGroundLoaded(at){
 return loadedTiles.has(throughRoadTileKey(at));
}

function throughRoadTileKey(at){
 return Math.floor(at.x/tileSize+.5)+','+Math.floor(at.z/tileSize+.5);
}

function rememberShelterJourney(checkpoint){
 const tile=loadedTiles.get(throughRoadTileKey(checkpoint)),frame=tile?.fieldShelter?.frame;
 if(!frame)return;
 const yaw=frame.rotation.y+Math.PI;
 const end=planThroughRoadMouth('shelter',checkpoint.id,frame,
  [[-3.85,-1.9,yaw-.22],[3.85,-1.9,yaw+.22],[-3.6,-3.7,yaw],[3.6,-3.7,yaw]]);
 if(end)rememberThroughRoadEnd(end);
}

function rememberFordJourney(district,side){
 const {route,p}=district,plan=route.plan;
 const yaw=p.yaw+side*Math.PI*.5;
 const end=planThroughRoadMouth('ford',fieldFordReturnId(district)+'/'+side,{position:p,rotation:{y:p.yaw}},
  [9,12,15].flatMap(u=>[5.2,-5.2].map(v=>[side*u,plan.line(side*u)+v,yaw])));
 if(end)rememberThroughRoadEnd({...end,weir:route.site.id});
}

function rememberQuarryJourney(){
 const at=quarryRailPoint(17,-9.3),yaw=quarryYaw;
 const end=planThroughRoadMouth('quarry',quarryReturnId,{position:at,rotation:{y:yaw}},
  [[-1.7,0,yaw-.55],[-2.7,1.1,yaw-.75],[0,-3,yaw-1.10]]);
 if(end)rememberThroughRoadEnd(end);
}

function rememberThroughRoadEnd(end){
 const d=conductor,bank=throughRoadBank();
 if(!d||bank.version!==throughRoadVersion||bank.roads.length>=throughRoadLimit)return;
 const trip=d.throughRoadJourney;
 if(trip?.end.id===end.id||trip&&Math.hypot(trip.end.x-end.x,trip.end.z-end.z)<55)return;
 d.throughRoadJourney={end,walked:0};
 if(!trip)return;
 const distance=Math.hypot(end.x-trip.end.x,end.z-trip.end.z);
 if(distance<130||distance>1450||trip.walked<Math.max(105,distance*.82))return;
 if(bank.roads.some(road=>road.ends.some(a=>[trip.end,end].some(b=>
  a.id===b.id||Math.hypot(a.x-b.x,a.z-b.z)<34))))return;
 // One road belongs to each place, and its two ends are saved together.
 const road={ends:[trip.end,end],distance:Math.round(distance),walked:Math.round(trip.walked),state:'pending',uses:0};
 bank.roads.push(road);
 throughRoadTrace(d,road.walked+' paces on foot · '+throughRoadLabel(trip.end)+' to '+throughRoadLabel(end)+' · retained');
 saveBasin();
}

function throughRoadLabel(end){
 return throughRoadNames[end.kind]+' ('+end.biome+')';
}

function tickThroughRoads(d,p,dt,step,combat){
 const trip=d.throughRoadJourney;
 if(ferry?.passenger||step>2.4)d.throughRoadJourney=null;
 else if(trip)trip.walked+=step;
 d.throughRoadCheck=(d.throughRoadCheck??0)-dt;
 tickThroughRoadSeep(p);
 tickThroughRoadArrivals(d,p,dt,combat);
 if(d.throughRoadCheck>0)return;
 d.throughRoadCheck=.65;
 const bank=record.throughRoads;
 if(!bank?.roads.length)return;
 if(d.clock<d.quiet||combat||d.rest>0||d.pendingListen||d.clock<d.listenUntil)return;
 const road=bank.roads.find(r=>r.state==='pending'&&r.ends.every(end=>{
  const range=Math.hypot(p.x-end.x,p.z-end.z);
  return range>72&&(range>166||behindCamera(end.x,end.z));
 }));
 if(!road)return;
 road.state='open';d.quiet=d.clock+40;
 saveBasin();
 throughRoadTrace(d,'Both places left behind · remembered '+road.walked+' paces · opened a through road');
 for(const key of new Set(road.ends.map(throughRoadTileKey))){
  const tile=loadedTiles.get(key);if(tile)syncThroughRoadTile(tile,key);
 }
}

function syncThroughRoadTile(tile,key){
 const roads=record.throughRoads?.roads;
 if(!roads?.length)return;
 for(const [number,road] of roads.entries()){
  if(road.state!=='open')continue;
  for(const [side,end] of road.ends.entries()){
   if(key!==throughRoadTileKey(end))continue;
   tile.throughMouths??=new Map();
   const mouthId=number*2+side;
   if(tile.throughMouths.has(mouthId))continue;
   const frame=group(end.x,sandHeight(end.x,end.z),end.z,tile.root);
   frame.rotation.y=end.yaw;
   tile.throughMouths.set(mouthId,buildThroughRoadMouth(frame,end,road,side));
   for(const u of [-1.32,1.32]){
    const at=passagePoint(frame,u,0);
    tile.bodies.push(solid(at.x,at.z,.43,.57,end.yaw));
   }
   const back=passagePoint(frame,0,-1.05);
   tile.bodies.push(solid(back.x,back.z,2.34,.18,end.yaw));
   const latch=passagePoint(frame,0,1.04);
   target(latch.x,latch.z,'E · Walk the cut',()=>enterThroughRoad(road,side),1.55);
   (tile.controls??=[]).push(targets.at(-1));
  }
 }
}

function buildThroughRoadMouth(frame,end,road,side){
 const other=road.ends[1-side];
 const local=watershedMasonry[end.biome]??watershedMasonry.sand;
 const distant=watershedMasonry[other.biome]??watershedMasonry.sand;
 // An existing track can pass it from either direction. The cut has its own sill.
 for(const side of [-1,1]){
  box(side*1.32,.16,0,.62,.32,.72,local.cap,frame);
  for(let n=0;n<4;n++)box(side*1.32,.56+n*.56,0,.43,.55,.56,n%2?local.cap:local.stone,frame);
 }
 box(0,2.63,0,3.12,.30,.61,0x51483d,frame);
 for(const side of [-1,1]){
  box(side*1.21,1.51,-.55,.38,2.30,1.12,local.stone,frame).rotation.y=side*-.17;
  box(side*1.13,2.49,-.49,.38,.22,1.05,0x61513f,frame).rotation.y=side*-.17;
 }
 box(.62,2.64,.311,.21,.25,.025,0xc18742,frame);
 box(.62,2.64,-.311,.21,.25,.025,0xc18742,frame);
 box(0,.04,.05,2.26,.11,.46,local.cap,frame);
 // The opposite terrain begins under the lintel, where the local footing ends.
 for(let i=0;i<3;i++){
  box(0,.014,-.27-i*.23,2.12-i*.18,.052,.21,i?distant.stone:distant.cap,frame);
 }
 for(const u of [-.65,.65])box(u,.09,-.44,.089,.08,1.18,0x62574b,frame);
 box(0,1.28,-1.05,2.25,2.47,.12,local.stone,frame);
 const aperture=makeThroughRoadAperture(frame,road,side);
 return {frame,end,other,road,side,aperture,seep:buildThroughRoadSeep(frame),flow:0,nextSample:-1};
}

function makeThroughRoadAperture(frame,road,side){
 const image=document.createElement('canvas');image.width=48;image.height=56;
 const ink=image.getContext('2d'),map=new THREE.CanvasTexture(image);
 map.magFilter=map.minFilter=THREE.NearestFilter;map.colorSpace=THREE.SRGBColorSpace;
 const pane=new THREE.Mesh(geo('cut aperture',()=>new THREE.PlaneGeometry(2.26,2.45)),
  new THREE.MeshBasicMaterial({map}));
 pane.userData.cutAperture=true;
 pane.position.set(0,1.31,-.51);frame.add(pane);
 const aperture={ink,map,far:road.ends[1-side].biome,bend:throughRoadBend(road)*(side?-1:1),key:''};
 paintThroughRoadAperture(aperture,{x:0,y:2},0);
 return aperture;
}

function throughRoadBend(road){
 return (Math.round(road.ends[0].x+road.ends[0].z)&1)?3.5:-3.5;
}

function paintThroughRoadAperture(aperture,look,amount){
 const {ink,map,far,bend}=aperture;
 const x=Math.max(-9,Math.min(9,Math.round(-look.x*4))),y=Math.max(-5,Math.min(7,Math.round(look.y-2)));
 const wet=amount>.29,key=[x,y,wet].join('/');
 if(aperture.key===key)return;
 aperture.key=key;
 const hand=Math.sign(bend),vanish=24+x+hand*11,high=15+y,ground=35+y;
 function polygon(color,points){
  ink.beginPath();ink.moveTo(points[0][0],points[0][1]);
  for(let i=1;i<points.length;i++)ink.lineTo(points[i][0],points[i][1]);
  ink.closePath();ink.fillStyle=color;ink.fill();
 }
 const palette=watershedMasonry[far]??watershedMasonry.sand;
 const tint='#'+palette.cap.toString(16).padStart(6,'0');
 ink.fillStyle='#292b29';ink.fillRect(0,0,48,56);
 polygon('#4b4840',[[0,56],[48,56],[vanish+10,ground],[vanish-8,ground]]);
 polygon('#4e4f47',[[0,0],[vanish-9,high],[vanish-8,ground],[0,56]]);
 polygon('#383a34',[[48,0],[vanish+10,high],[vanish+10,ground],[48,56]]);
 polygon('#5e5e51',[[0,0],[48,0],[vanish+10,high],[vanish-9,high]]);
 polygon(tint,[[vanish-7,high+2],[vanish+8,high+2],[vanish+8,ground],[vanish-7,ground]]);
 polygon('#5e6354',[[vanish-7,ground-10],[vanish+8,ground-14],[vanish+8,ground],[vanish-7,ground]]);
 for(const depth of [.12,.26,.46,.69,.87]){
  const t=1-depth,start=vanish-8+(0-vanish+8)*t,finish=vanish+10+(48-vanish-10)*t;
  const at=Math.round(ground+(56-ground)*t);
  ink.fillStyle='#35362f';ink.fillRect(Math.round(start),at,Math.round(finish-start),1);
 }
 if(wet)polygon('#80988c',[[3,56],[9,56],[vanish-4,ground],[vanish-6,ground]]);
 // The nearer return wall cuts the bright strip down to one side of the bend.
 const trim=hand<0?vanish+3:vanish-3;
 polygon('#464840',hand<0?[[48,0],[trim,high],[trim,ground],[48,56]]:
  [[0,0],[trim,high],[trim,ground],[0,56]]);
 map.needsUpdate=true;
}

function throughRoadWeather(end){
 const rain=districtRain(end.x,end.z);
 if(!end.weir)return {rain,water:.54*rain};
 const [,x,z]=end.weir.split('/').map(Number);
 const route=weirRoute(remoteSite(x,z));
 const stage=route?stageAt(route,route.crossing):0;
 return {rain,water:Math.max(.42*rain,blendAt(stage,-.04,.30))};
}

function buildThroughRoadSeep(frame){
 const pos=[],shade=[],index=[];
 for(let i=0;i<9;i++){
  const t=i/8,z=-.14+t*2.95,center=-.28+.21*Math.sin(t*5.8),width=.14+t*.19;
  for(const edge of [-1,1]){
   const x=center+edge*width,p=passagePoint(frame,x,z);
   pos.push(x,sandHeight(p.x,p.z)-frame.position.y+.022,z);
   shade.push(.34+.09*Math.sin(t*6.5),.47+t*.16,.45+t*.12);
  }
  if(i>0)index.push(i*2-2,i*2-1,i*2,i*2,i*2-1,i*2+1);
 }
 const bed=new THREE.BufferGeometry();
 bed.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
 bed.setAttribute('color',new THREE.Float32BufferAttribute(shade,3));bed.setIndex(index);
 const wet=new THREE.Mesh(bed,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,
  transparent:true,opacity:0,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}));
 wet.userData.temporary=true;wet.visible=false;frame.add(wet);
 const lines=new THREE.BufferGeometry(),count=15;
 lines.setAttribute('position',new THREE.BufferAttribute(new Float32Array(count*6),3).setUsage(THREE.DynamicDrawUsage));
 const drops=new THREE.LineSegments(lines,new THREE.LineBasicMaterial({color:0xabb8a1,transparent:true,opacity:0,depthWrite:false}));
 drops.userData.temporary=true;drops.frustumCulled=false;wet.add(drops);
 return {wet,drops,count};
}

function tickThroughRoadSeep(p){
 for(const tile of loadedTiles.values())for(const mouth of tile.throughMouths?.values()??[]){
  const {frame,end,other,seep}=mouth,range=Math.hypot(p.x-end.x,p.z-end.z);
  if(range>47){seep.wet.visible=false;continue}
  if(elapsed>=mouth.nextSample){
   mouth.nextSample=elapsed+.30;
   const local=throughRoadWeather(end),distant=throughRoadWeather(other);
   // The apron reports the remote watershed even on a local dry day.
   mouth.flow=other.weir?distant.water:Math.max(0,distant.rain-local.rain*.65);
  }
  if(range<22){
   const look=localPoint(frame,camera.position.x,camera.position.z);
   look.y=camera.position.y-frame.position.y;
   if(look.z>0)paintThroughRoadAperture(mouth.aperture,look,mouth.flow);
  }
  seep.wet.visible=mouth.flow>.075;
  if(!seep.wet.visible)continue;
  const amount=mouth.flow;
  seep.wet.material.opacity=.70*amount;
  const clock=Math.floor(elapsed*24);
  if(seep.clock===clock)continue;
  seep.clock=clock;
  const attr=seep.drops.geometry.attributes.position;
  for(let i=0;i<seep.count;i++){
   const t=(clock*.045+i*.381)%1,z=-.10+t*2.87;
   const x=-.28+.21*Math.sin(t*5.8)+.135*Math.sin(i*3.61);
   const point=passagePoint(frame,x,z),y=sandHeight(point.x,point.z)-frame.position.y+.032;
   attr.setXYZ(i*2,x,y,z);attr.setXYZ(i*2+1,x+.045,y+.004,z+.12*amount);
  }
  attr.needsUpdate=true;seep.drops.material.opacity=.76*amount;
 }
}

function tryStepThroughRoad(p,oldX,oldZ){
 if(Math.hypot(p.x-oldX,p.z-oldZ)>2||isPinned()||benchRest||ferry?.passenger)return false;
 const tile=loadedTiles.get(throughRoadTileKey(p));
 for(const mouth of tile?.throughMouths?.values()??[]){
  const now=localPoint(mouth.frame,p.x,p.z);
  if(Math.abs(now.x)>.90||now.z>.36||now.z<-.35)continue;
  const before=localPoint(mouth.frame,oldX,oldZ);
  if(before.z<=.36)continue;
  enterThroughRoad(mouth.road,mouth.side);
  return phase!=='desert';
 }
 return false;
}

function throughRoadWetGround(tile,x,z){
 if(!tile?.throughMouths)return false;
 for(const mouth of tile.throughMouths.values()){
  if(mouth.flow<.5||!mouth.seep.wet.visible)continue;
  const local=localPoint(mouth.frame,x,z),t=local.z/2.95;
  if(t>0&&t<.96&&Math.abs(local.x+.28-.21*Math.sin(t*5.8))<.14+t*.19)return true;
 }
 return false;
}

function throughRoadDistance(x,z,points){
 let nearest=Infinity;
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],dx=b.x-a.x,dz=b.z-a.z;
  const f=THREE.MathUtils.clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz),0,1);
  nearest=Math.min(nearest,(x-a.x-dx*f)**2+(z-a.z-dz*f)**2);
 }
 return Math.sqrt(nearest);
}

function enterThroughRoad(road,side){
 if(phase!=='desert'||isPinned()||benchRest||ferry?.passenger||road.state!=='open')return;
 const entry=road.ends[side],sky=throughRoadSkies[entry.biome]??throughRoadSkies.sand;
 const outside=parkOutdoorWorld('regionalInterior',otherRoadName(road.ends[1-side]),sky);
 const offset=throughRoadBend(road);
 const points=[[0,12.5],[0,8],[offset,3],[offset,-3],[0,-8],[0,-12.5]].map(([x,z])=>({x,z}));
 const ends=road.ends.map(end=>{
  const conditions=throughRoadWeather(end);
  return {...end,weather:conditions.rain,water:conditions.water};
 });
 const facing=side?Math.PI:0;
 /** @type {{outside: typeof outside, throughRoad: boolean, road: typeof road, ends: typeof ends, points: typeof points, side: number, focus: THREE.Vector3, skyA: THREE.Color, skyB: THREE.Color, witness?: ReturnType<typeof makeThroughRoadWitness>}} */
 const room=regionalRoom={outside,throughRoad:true,road,ends,points,side,
  focus:new THREE.Vector3(),skyA:new THREE.Color(throughRoadSkies[ends[0].biome]??sky),
  skyB:new THREE.Color(throughRoadSkies[ends[1].biome]??sky)};
 lights(0xd5cbbb,1.4);
 buildThroughRoadArt(room);
 room.witness=makeThroughRoadWitness(room);
 hero.position.set(0,0,side?-10.82:10.82);hero.rotation.y=viewAngle=facing;
 room.focus.copy(hero.position);
 tickThroughRoadWitness(room);
 throughRoadCamera(room,0);
 if(audio)playFoley('ferryTimber',audio.currentTime,168,.12);
}

function otherRoadName(end){
 return end.kind==='ford'?'The cut below the wheel ruts':end.kind==='quarry'?'The cut below the rails':'The shelter cut';
}

function tickThroughRoad(room,dt){
 advanceAwayFerry(dt);
 const p=hero.position;
 const f=blendAt(12-p.z,1,23);
 (/** @type {THREE.Color} */ (scene.background)).copy(room.skyA).lerp(room.skyB,f);
 scene.fog.color.copy(/** @type {THREE.Color} */ (scene.background));
 (/** @type {THREE.FogExp2} */ (scene.fog)).density=.052+.028*THREE.MathUtils.lerp(room.ends[0].weather,room.ends[1].weather,f);
 room.seep=THREE.MathUtils.lerp(room.ends[0].water,room.ends[1].water,f);
 tickThroughRoadWitness(room);
 if(Math.abs(p.z)<11.95||Math.abs(p.x)>.98)return;
 leaveThroughRoad(room,p.z>0?0:1);
}

function throughRoadWaterVoice(x,z){
 const tile=loadedTiles.get(throughRoadTileKey({x,z}));
 if(!tile?.throughMouths)return null;
 let closest=null;
 for(const mouth of tile.throughMouths.values()){
  const dx=mouth.end.x-x,dz=mouth.end.z-z,range=Math.hypot(dx,dz);
  const gain=mouth.flow*.037*(1-blendAt(range,1.8,10));
  if(gain>0&&gain>(closest?.gain??0))closest={dx,dz,range,gain,rate:.84+.3*mouth.flow};
 }
 return closest;
}

function throughRoadCamera(room,dt){
 const p=hero.position,sign=room.side?-1:1;
 room.focus.lerp(p,dt?1-Math.exp(-dt*7):1);
 const {x,z}=room.focus,eyeZ=Math.max(-12.18,Math.min(12.18,z+4.40*sign));
 camera.position.set(throughRoadCenterX(room.points,eyeZ)+.57*sign,3.75,eyeZ);
 camera.lookAt(x,.9,z-1.92*sign);
}

function throughRoadCenterX(points,z){
 const to=points.findIndex((p,i)=>i>0&&p.z<=z);
 if(to<1)return points.at(-1).x;
 const a=points[to-1],b=points[to];
 return THREE.MathUtils.lerp(a.x,b.x,(z-a.z)/(b.z-a.z));
}

function leaveThroughRoad(room,side){
 const end=room.ends[side],basis={position:end,rotation:{y:end.yaw}};
 const spots=[[0,1.8],[0,2.6],[-.54,2.20],[.54,2.20]].map(([x,z])=>passagePoint(basis,x,z));
 const fallback=spots[0],retired=world;
 regionalRoom=null;
 resumeOutdoorWorld(room.outside,{...fallback,yaw:end.yaw+Math.PI});
 streamTiles(hero.position);
 const safe=spots.find(p=>canWalk(p.x,p.z)&&streamDepth(p.x,p.z)<.19);
 if(safe)hero.position.set(safe.x,sandHeight(safe.x,safe.z),safe.z);
 else{
  const safer=fieldRecoverySpot(fallback.x,fallback.z)?fallback:
   spots.flatMap(p=>[-1.4,1.4].flatMap(x=>[-1.4,1.4].map(z=>({x:p.x+x,z:p.z+z}))))
    .find(p=>fieldRecoverySpot(p.x,p.z));
  if(safer)hero.position.set(safer.x,sandHeight(safer.x,safer.z),safer.z);
 }
 fieldCamera.actor=null;fieldView(0);
 // Keep the first outdoor simulation tick from counting the passage as a foot journey.
 conductor.throughRoadJourney=null;
 if(side!==room.side){
  room.road.uses++;
  const ends=room.ends.map(end=>end.name??otherRoadName(end));
  noteFieldRoute(room.ends.map(end=>end.id).join('|'),ends[0]+' / '+ends[1],room.side===0,'Took the cut both ways.');
  throughRoadTrace(conductor,'Walked the cut · '+room.road.distance+' survey paces between the two exits');
  saveBasin();
 }
 retired.traverse(node=>{
  if(node.isInstancedMesh)node.dispose();
  if(node.userData.temporary){node.geometry.dispose();node.material.dispose()}
 });
}

function drawThroughRoadChart(ctx,X,Z,w,h){
 const roads=record.throughRoads?.roads.filter(road=>road.uses);
 if(!roads?.length)return '';
 let visible=0,lastDistance;
 ctx.save();
 ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip();
 ctx.lineWidth=1.65;ctx.setLineDash([7,3,2,3]);ctx.strokeStyle='#83b2a7';
 for(const road of roads){
  const points=road.ends.map(end=>({x:X(end.x),z:Z(end.z)}));
  if(points.every(p=>p.x<0)||points.every(p=>p.x>w)||points.every(p=>p.z<0)||points.every(p=>p.z>h))continue;
  visible++;lastDistance=road.distance;
  ctx.beginPath();ctx.moveTo(points[0].x,points[0].z);ctx.lineTo(points[1].x,points[1].z);ctx.stroke();
  ctx.fillStyle='#83b2a7';
  for(const p of points)ctx.fillRect(p.x-2.5,p.z-2.5,5,5);
 }
 ctx.restore();
 if(visible===1)return ' · Cut surveyed ('+lastDistance+' paces on chart)';
 return visible?' · '+visible+' cuts surveyed':'';
}
