'use strict';

const shelterDesigns={
 sand:{name:'Salt shade',wall:0xa98462,trim:0x664a35,roof:[0xb39464,0xc4a777],pitch:.12,course:'mat'},
 wood:{name:'Reed shelter',wall:0x625a45,trim:0x4a4334,roof:[0x625948,0x756b4e],pitch:.28,course:'shingle'},
 chalk:{name:'Chalk wayside',wall:0xa29983,trim:0x6e6959,roof:[0xa49b85,0xb5ac96],pitch:.22,course:'slate'},
 orchard:{name:'Orchard shelter',wall:0x827461,trim:0x584738,roof:[0xa6664a,0xbd8059],pitch:.27,course:'tile'},
 basalt:{name:'Cinder shelter',wall:0x525158,trim:0x3f3836,roof:[0x6c686d,0x827878],pitch:.19,course:'slate'},
 copper:{name:'Copper shelter',wall:0x9d6b54,trim:0x664638,roof:[0x52635c,0x61786c],pitch:.24,course:'seam'},
 cirque:{name:'Cirque refuge',wall:0x667784,trim:0x46525b,roof:[0x74818c,0x8b99a2],pitch:.36,course:'slate'},
 frostwood:{name:'Larch bothy',wall:0x7d6a50,trim:0x51443a,roof:[0x68766e,0x7c8a79],pitch:.39,course:'shingle'},
 frost:{name:'Rime lee',wall:0x727d83,trim:0x535349,roof:[0x7f8e92,0x9aa7a2],pitch:.35,course:'slate'},
 needle:{name:'Slate lee',wall:0x92816f,trim:0x524a41,roof:[0x605752,0x74665e],pitch:.11,course:'slate'},
 tidal:{name:'Tide shelter',wall:0x777e72,trim:0x565545,roof:[0x626353,0x7b785b],pitch:.33,course:'mat'},
 canopy:{name:'Bark shelter',wall:0x8b8263,trim:0x534c3f,roof:[0x485f54,0x737c60],pitch:.38,course:'shingle'}
};

function planFieldShelter(t){
 const s=t.site;
 if(!s||Math.hypot(s.x,s.z)<82||tileNoise(t.i,t.j,2710)>.28)return null;
 const roll=tileNoise(t.i,t.j,2711)*Math.PI*2;
 const margin=7,legacy=legacyFoundation(s.x,s.z);
 for(const radius of [23,19,29])for(let i=0;i<8;i++){
  const yaw=roll+i*Math.PI/4;
  const x=s.x+radius*Math.sin(yaw),z=s.z+radius*Math.cos(yaw),y=sandHeight(x,z);
  if(Math.abs(x-t.i*tileSize)>tileSize*.5-margin||Math.abs(z-t.j*tileSize)>tileSize*.5-margin)continue;
  if(lakeDistance(x,z)<1.27||evaluationPathClearance(x,z)||freightGroundWeight(x,z)>.24||quarryBed(x,z)||settlementReserve(x,z))continue;
  if(sites.some(p=>Math.hypot(x-p.x,z-p.z)<22)||Math.hypot(peak.x-x,peak.z-z)<26)continue;
  const basis={position:{x,z},rotation:{y:yaw}};
  const clear=[-2.45,-1.2,0,1.2,2.45].every(dx=>[-3.8,-2.2,-.4,1,2.2].every(dz=>{
   const q=passagePoint(basis,dx,dz),stream=groundWeir(q.x,q.z,t.weirRoutes);
   const ground=sandHeight(q.x,q.z);
   if(!legacy&&!foundationDryAt(q.x,q.z,ground,t.weirRoutes))return false;
   if(t.frontierPools?.some(p=>frontierPoolRadius(p,q.x,q.z)<=13&&ground<=(p.spill??p.level)))return false;
   return Math.abs(ground-y)<.59&&canWalk(q.x,q.z)&&
    (!stream||stream.r>stream.halfWidth+3)&&!districtReserve(t.weirRoutes,q.x,q.z);
  }));
  if(clear)return {x,y,z,yaw};
 }
 return null;
}

function buildFieldShelter(t){
 const place=planFieldShelter(t);
 if(!place)return;
 const {x,y,z,yaw}=place,biome=groundBiome(x,z);
 const style=shelterDesigns[biome]??shelterDesigns[watershedFoundations[biome]]??shelterDesigns.sand;
 const frame=group(x,y,z,t.root);
 frame.rotation.y=yaw;
 const w=4.8,front=-2.12,back=1.64,high=2.73,slope=style.pitch;
 const roofY=z=>high-z*slope;
 function footing(x,z,w,d,top,tint){
  const q=passagePoint(frame,x,z);
  const low=Math.min(-.13,sandHeight(q.x,q.z)-y-.14);
  box(x,(top+low)*.5,z,w,top-low,d,tint,frame);
 }
 function body(x,z,w,d){
  const q=passagePoint(frame,x,z);
  t.bodies.push(solid(q.x,q.z,w,d,yaw));
 }
 const masonry=style.course==='slate';
 for(const side of [-1,1]){
  footing(side*1.98,-1.48,.58,.55,.29,style.wall);
  footing(side*1.98,-1.48,.24,.25,roofY(-1.48),style.trim);
  body(side*1.98,-1.48,.56,.52);
  footing(side*1.98,.66,.48,1.63,masonry?1.55:.79,style.wall);
  body(side*1.98,.66,.48,1.63);
  footing(side*1.98,1.29,.28,.32,roofY(1.29),style.trim);
  const brace=box(side*1.72,roofY(-1.48)-.35,-1.48,.14,.72,.18,style.trim,frame);
  brace.rotation.z=-side*.73;
 }
 footing(0,1.31,4.36,.38,masonry?2.05:1.04,style.wall);
 body(0,1.31,4.36,.38);
 if(!masonry){
  for(let i=0;i<9;i++){
   const h=roofY(1.31)-1.04;
   box((i-4)*.455,1.04+h*.5,1.31,.43,h,.15,i%3?style.wall:style.trim,frame);
  }
 }
 const roof=group(0,roofY((front+back)*.5),(front+back)*.5,frame);
 roof.rotation.x=Math.atan(slope);
 const run=(back-front)/Math.cos(roof.rotation.x);
 box(0,.018,0,w,.17,run,style.trim,roof);
 const ribs=style.course==='seam'||style.course==='mat'?8:11;
 const rows=style.course==='shingle'||style.course==='tile'?4:1;
 for(let col=0;col<ribs;col++)for(let row=0;row<rows;row++){
  const tint=style.roof[Number((row+col*3)%5<2)];
  const strip=style.course==='seam'?.044:style.course==='tile'?.16:.08;
  box((col+.5)*w/ribs-w*.5,.134,(row+.5)*run/rows-run*.5,w/ribs-.012,strip,run/rows-.045,tint,roof);
 }
 if(style.course==='seam')
  for(let i=1;i<ribs;i++)box(i*w/ribs-w*.5,.18,0,.042,.083,run,style.roof[i%2],roof);
 for(const side of [-1,1])box(side*(w*.5-.05),.043,0,.12,.21,run,style.trim,roof);

 const seat=passagePoint(frame,0,.58),bench=group(seat.x,y,seat.z,t.root);
 bench.rotation.y=yaw;
 box(0,.47,0,2.70,.14,.61,style.roof[1],bench);
 box(0,.81,.265,2.68,.22,.11,style.trim,bench);
 for(const side of [-1,1]){
  footing(side*1.08,.58,.16,.32,.48,style.trim);
  box(side*1.14,.67,.25,.12,.58,.12,style.trim,bench);
 }
 body(0,.58,2.65,.58);
 for(const side of [-1,1]){
  const p=passagePoint(frame,side*.43,-2.19);
  box(side*.43,sandHeight(p.x,p.z)-y+.018,-2.19,.78,.11,.45,style.wall,frame);
 }
 t.fieldShelter={frame,w,front,back,high,slope};
 t.controls??=[];
 const exit=passagePoint(frame,0,-2.65);
 const checkpoint={id:'shelter/'+t.site.id,x:exit.x,z:exit.z,yaw};
 t.controls.push(registerFieldBench(bench,'E · Sit in the '+style.name.toLowerCase(),{checkpoint}));
 registerFieldAnnex(t,frame,checkpoint);
}

function fieldShelterCover(x,z){
 const i=Math.floor(x/tileSize+.5),j=Math.floor(z/tileSize+.5);
 const tile=loadedTiles.get(i+','+j),shelter=tile?.fieldShelter;
 if(!shelter)return tile?frontierCampCover(tile,x,z):null;
 const {frame,w,front,back,high,slope}=shelter;
 const p=localPoint(frame,x,z);
 return Math.abs(p.x)<w*.5&&p.z>front&&p.z<back?frame.position.y+high-p.z*slope-.08:frontierCampCover(tile,x,z);
}

const travelerProjection=new THREE.Vector3();

function shelterTravelerOffscreen(point){
 if(behindCamera(point.x,point.z))return true;
 travelerProjection.set(point.x,sandHeight(point.x,point.z)+.8,point.z).project(camera);
 return Math.abs(travelerProjection.x)>1.20||Math.abs(travelerProjection.y)>1.27;
}

function shelterTravelerPath(frame,side){
 for(const offset of [-12,-5,3]){
  const points=[[side*25,offset],[side*9,-5.1],[side*3.4,-3.0],[side*1.01,-2.6],[side*1.01,-.20]]
   .map(([x,z])=>passagePoint(frame,x,z));
  if(!shelterTravelerOffscreen(points[0]))continue;
  let clear=true;
  for(let i=1;i<points.length&&clear;i++){
   const a=points[i-1],b=points[i],n=Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)/.6);
   let height=sandHeight(a.x,a.z);
   for(let j=0;j<=n;j++){
    const t=j/n,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t,y=sandHeight(x,z);
    if(!canWalk(x,z)||streamDepth(x,z)>.14||Math.abs(y-height)>.52){clear=false;break}
    height=y;
   }
  }
  if(clear)return points;
 }
 return null;
}

function tickShelterTravelers(d,p,dt,combat){
 const visit=d.shelterVisit;
 if(visit&&Math.hypot(p.x-visit.frame.position.x,p.z-visit.frame.position.z)>19)d.shelterVisit=null;
 if(d.shelterTraveler){
  advanceShelterTraveler(d,p,dt);
  return;
 }
 const key=Math.floor(p.x/tileSize+.5)+','+Math.floor(p.z/tileSize+.5);
 const tile=loadedTiles.get(key),shelter=tile?.fieldShelter;
 if(!shelter||!fieldShelterCover(p.x,p.z)||combat||d.rest>0||d.pendingListen||
    d.clock<d.listenUntil||d.clock<(d.shelterCooldown??0))return;
 const local=localPoint(shelter.frame,p.x,p.z);
 if(local.z>1.0||Math.abs(local.x)>1.7)return;
 if(d.shelterVisit?.frame!==shelter.frame){
  const draw=d.shelterDraw=(d.shelterDraw??0)+1;
  const roll=tileNoise(tile.i,tile.j,9420+draw*7);
  d.shelterVisit={frame:shelter.frame,wait:3.8+roll*5,checked:roll>.38};
 }
 const current=d.shelterVisit;
 if(current.checked)return;
 current.wait-=dt;
 if(current.wait>0)return;
 const firstSide=local.x>.35?-1:local.x<-.35?1:tileNoise(tile.i,tile.j,9424)<.5?-1:1;
 let side=firstSide,path=shelterTravelerPath(shelter.frame,side);
 if(!path){side=-side;path=shelterTravelerPath(shelter.frame,side)}
 if(!path){current.wait=1.5;return}
 current.checked=true;
 const variant=Math.floor(tileNoise(tile.i,tile.j,9431)*watershedCoats.length);
 const first=path[0],figure=group(first.x,sandHeight(first.x,first.z),first.z,tile.root);
 const rig=makeShelterTravelerRig(figure,variant);
 const seat=passagePoint(shelter.frame,side*1.01,.40);
 const crossing=throughRoadForShelter('shelter/'+tile.site.id);
 if(crossing)addThroughRoadParcel(rig);
 d.shelterTraveler={tile,key,rig,path,slot:1,stage:'approach',time:0,stride:0,seat,side,variant,crossing};
 d.shelterCooldown=d.clock+72;
 traceShelterTraveler(d,'Traveler began walking to the shelter after a quiet stay');
}

function makeShelterTravelerRig(figure,variant){
 figure.scale.setScalar(.90);
 return buildFreightWorker(figure,...watershedCoats[variant],'shelter traveler '+variant,{register:false});
}

function traceShelterTraveler(d,act){
 d.trace.push({time:Math.round(d.clock),beat:d.beat,pressure:+d.pressure.toFixed(2),act});
 if(d.trace.length>32)d.trace.shift();
}

function advanceShelterTraveler(d,p,dt){
 const guest=d.shelterTraveler,{tile,key,rig,path,seat,side}=guest;
 const {figure,legs,knees,arms,elbows,head}=rig;
 const pos=figure.position;
 if(loadedTiles.get(key)!==tile){d.shelterTraveler=null;return}
 const frame=tile.fieldShelter.frame;
 const facing=frame.rotation.y+Math.PI;
 guest.time+=dt;
 let stride=0,sit=0;
 if(guest.stage==='approach'||guest.stage==='leave'){
  const walkingPath=guest.stage==='leave'&&guest.roadPath?guest.roadPath:path;
  const to=walkingPath[guest.slot],dx=to.x-pos.x,dz=to.z-pos.z,dist=Math.hypot(dx,dz);
  if(dist<.04){
   if(guest.stage==='approach'){
    if(++guest.slot===path.length){
     guest.stage='lower';guest.time=0;guest.turn=figure.rotation.y;
    }
   }else if(guest.slot>0)guest.slot--;
   else if(guest.roadPath&&startThroughRoadTraffic(guest.crossing,guest.variant)){
    tile.root.remove(figure);d.shelterTraveler=null;return;
   }
   else if(shelterTravelerOffscreen(to)||Math.hypot(p.x-pos.x,p.z-pos.z)>56){
    tile.root.remove(figure);d.shelterTraveler=null;return;
   }
  }else{
   const pace=Math.min(dist,dt*1.63);
   const x=pos.x+dx/dist*pace,z=pos.z+dz/dist*pace;
   if(Math.hypot(p.x-x,p.z-z)>.58){
    pos.set(x,sandHeight(x,z),z);
    const yaw=Math.atan2(dx,dz),turn=arcDelta(yaw,figure.rotation.y);
    figure.rotation.y+=turn*Math.min(1,dt*9);
    const lastStep=Math.floor(guest.stride/Math.PI);
    guest.stride+=pace*6;
    const step=Math.floor(guest.stride/Math.PI),range=Math.hypot(p.x-x,p.z-z);
    if(step!==lastStep&&range<12){
     const cue=travelerStep(x,z,step);
     const pan=((x-p.x)*camera.matrixWorld.elements[0]+(z-p.z)*camera.matrixWorld.elements[2])/(range+1);
     if(audio)playFoley(cue+(step%3),audio.currentTime,195+step%5,.065*(1-range/12),pan*.75);
    }
    stride=Math.sin(guest.stride);
   }
  }
 }else{
  const lowering=guest.stage==='lower';
  const t=THREE.MathUtils.smoothstep(guest.time,lowering?.31:0,lowering?.86:.55);
  if(lowering)figure.rotation.y=guest.turn+arcDelta(facing,guest.turn)*THREE.MathUtils.smoothstep(guest.time,0,.31);
  sit=guest.stage==='lower'?t:guest.stage==='rise'?1-t:1;
  const front=path.at(-1);
  pos.set(THREE.MathUtils.lerp(front.x,seat.x,sit),sandHeight(front.x,front.z)-.092*sit,
   THREE.MathUtils.lerp(front.z,seat.z,sit));
  if(t===1&&guest.stage==='lower'){
   guest.stage='seated';guest.time=0;
   traceShelterTraveler(d,'Traveler reached the bench and sat down');
  }else if(guest.stage==='seated'&&(guest.time>19||Math.hypot(p.x-pos.x,p.z-pos.z)>13)){
   if(guest.crossing)guest.roadPath=throughRoadGuestPath(guest.crossing,guest.path,frame);
   guest.stage='rise';guest.time=0;
  }else if(t===1&&guest.stage==='rise'){
   guest.stage='leave';guest.time=0;guest.slot=(guest.roadPath??path).length-2;
  }
 }
 for(const [i,sign] of [[0,-1],[1,1]]){
  legs[i].rotation.x=-1.17*sit+sign*stride*.32;
  knees[i].rotation.x=1.16*sit+Math.max(0,sign*stride)*.40;
  arms[i].rotation.x=-.23*sit-sign*stride*.24;
  elbows[i].rotation.x=-.48*sit;
 }
 head.rotation.y=sit*(-side*.18+.075*Math.sin(guest.time*.85));
}
