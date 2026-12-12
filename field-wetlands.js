'use strict';

// A fallen trunk has one persistent support state. The visible trunk and
// standing surface change together after high water pivots it out of its seats.
function buildFieldLogCrossing(tile,route,d,log){
 const owner=route.parent??route;
 const liftSeat=Math.min(log.a,log.b)+.28*Math.abs(log.a-log.b)-log.thick*.58;
 const peakStage=weirLevelAt(route,d)+.02+watershedProfile(owner)[0]+streamFloodHead(1);
 const key=[tile.i,tile.j,owner.site.id,Number(Boolean(route.parent)),Math.round(d*10)].join('/');
 Object.assign(log,{route,d,key,liftSeat,washed:false,checked:Math.max(0,record.fieldMinutes-1440),next:0});
 tile.logBridge=log;
 log.span=group(log.x,0,log.z,tile.root);log.span.rotation.y=log.yaw;
 drawFieldCrossingLog(log,log.span);
 if(!log.loose||liftSeat>peakStage-.02&&!Number.isFinite(record.logWashouts?.[key]))return;

 const owns=(x,z)=>Math.abs(x-tile.i*tileSize)<tileSize/2-3&&Math.abs(z-tile.j*tileSize)<tileSize/2-3;
 for(const advance of [7,12,19,26,33,42]){
  const along=d+advance;
  if(along>route.end-4||!route.parent&&Math.abs(along-route.crossing)<10)continue;
  const at=weirPoint(route,along);
  for(const offset of [.75,-.34,2.15])for(const side of [1,-1]){
   const q=weirPoint(route,along,side*(at.halfWidth+offset));
   const y=sandHeight(q.x,q.z);
   const yaw=at.yaw+side*.33+Math.PI/2,dx=Math.cos(yaw)*log.half,dz=-Math.sin(yaw)*log.half;
   if(y<at.y-.34||y>at.y+1.17)continue;
   const endA=sandHeight(q.x-dx,q.z-dz),endB=sandHeight(q.x+dx,q.z+dz);
   if(Math.max(endA,y,endB)-Math.min(endA,y,endB)>1.12)continue;
   if(![-1,-.5,0,.5,1].every(u=>{
    const x=q.x+u*dx,z=q.z+u*dz;
    if(!owns(x,z)||settlementReserve(x,z)||districtReserve(tile.weirRoutes,x,z)||
       evaluationPathClearance(x,z)||frontierSiteClearing(x,z))return false;
    return !tile.bodies.some(body=>Math.hypot(body.x-x,body.z-z)<Math.hypot(body.w,body.d)*.5+.68);
   }))continue;
   const body={x:q.x,z:q.z,w:log.half*2,d:log.width*2,cos:Math.cos(yaw),sin:Math.sin(yaw),
    horseJumpTop:Math.max(endA,endB)+.63};
   // Reserve the same footprint before and after high water so that later
   // ecology and site placement cannot change on a saved return.
   tile.bodies.push(body);
   log.snag={x:q.x,z:q.z,y,yaw,a:endA,b:endB,body};
   if(Number.isFinite(record.logWashouts?.[key]))poseFieldLogWashout(tile,log);
   return;
  }
 }
}

function drawFieldCrossingLog(log,frame){
 const {width,thick}=log;
 const bark=log.birch?[0xaca591,0x817766,0x635749,0x817766]:[0x79734e,0x584a36,0x3e3428,0x695441];
 frontierStoneBatch(frame,emit=>{
  let previous;
  for(let step=0;step<=4;step++){
   const t=step/4,x=(t*2-1)*log.half,y=fieldLogTop(log,step),w=width*(1-.20*t);
   const section=[[w,0],[w*1.23,-thick*.43],[0,-thick],[-w*1.23,-thick*.43],[-w,0]]
    .map(([side,h])=>[x,y+h,side]);
   if(previous)FieldPrims.band(emit,previous,section,bark);
   if(step===0||step===4)FieldPrims.fan(emit,section,[x,y-thick*.43,0],step===0?0x927654:0xa38a63);
   previous=section;
  }
 });
 // This is a prop, not part of the terrain approximation. The tile owns it.
 const mesh=frame.children[0];
 mesh.material=mesh.material.clone();
 mesh.userData.terrainGeometry=false;
 mesh.userData.temporary=true;
}

function poseFieldLogWashout(tile,log){
 const snag=log.snag;
 log.washed=true;
 log.span.visible=false;
 const rest=group(snag.x,0,snag.z,tile.root);
 rest.rotation.y=snag.yaw;
 drawFieldCrossingLog({...log,a:snag.a+.48,b:snag.b+.46},rest);
 obstacles.push(snag.body);
 for(const side of [-1,1]){
  const x=log.x+side*log.cos*(log.half-.45),z=log.z-side*log.sin*(log.half-.45);
  // Broken woody fibres and wrack mark the old seat. Leave the approach open.
  for(let k=0;k<4;k++){
   const tx=x+(k-1.5)*.29,tz=z+Math.sin(k*2.5)*.48,y=sandHeight(tx,tz);
   const twig=box(tx,y+.055,tz,.065,.065,.69-k*.11,k===0?0x9e8056:0x5f5436,tile.root);
   twig.rotation.y=log.yaw+side*.52+k*.32;
  }
 }
}

function tickFieldLogCrossing(tile,viewer){
 const log=tile.logBridge;
 if(!log?.snag||log.washed||elapsed<log.next)return;
 log.next=elapsed+.65;
 const now=Math.floor(record.fieldMinutes);
 if(now<log.checked)log.checked=now;
 const owner=log.route.parent??log.route;
 const {x,z}=owner.site;
 // Catch up a bounded day of fronts on re-entry or after a clock jump.
 if(!log.floodAt&&now>=log.checked+10){
  const start=Math.max(log.checked+10,now-1440);
  log.checked=start-10;
  const end=Math.min(now,start+110);
  for(let minute=start;minute<=end;minute+=10){
   log.checked=minute;
   const runoff=districtRunoff(x,z,minute);
   if(runoff<.70)continue;
   const state=streamStateAt(owner,minute,runoff);
   const upstream=log.route.parent?.site?weirPoint(log.route,log.route.spring):null;
   const stage=upstream?stageFrom(owner,log.route.join,state)+
    .65*watershedProfile(log.route)[0]*districtRunoff(upstream.x,upstream.z,minute)*blendAt(-log.d,1,44):
    stageFrom(owner,log.d,state);
   const localStage=weirLevelAt(log.route,log.d)+stage;
   if(localStage>=log.liftSeat){
    log.floodAt=minute;
    break;
   }
  }
 }
 if(!log.floodAt)return;
 for(const point of [log,log.snag]){
  const range=Math.hypot(viewer.x-point.x,viewer.z-point.z);
  if(range<26||range<145&&!behindCamera(point.x,point.z))return;
 }
 (record.logWashouts??={})[log.key]=log.floodAt;
 poseFieldLogWashout(tile,log);
 fieldWaterQueries.clear();
 saveBasin();
}

// Wetland cels are seeded along actual shore shelves. Their water height and
// the frog's retreat are driven by the same surface the player can wade in.
const wetlandGeometry=new Map();
let wetlandMaterial;
function wetlandShape(kind){
 if(wetlandGeometry.has(kind))return wetlandGeometry.get(kind);
 const geometry=new THREE.BufferGeometry(),vertices=[];
 const tri=(a,b,c)=>vertices.push(...a,...b,...c);
 if(kind==='lily'){
  const edge=Array.from({length:8},(_,i)=>{
   const angle=.36+i*(Math.PI*2-.73)/7;
   return [Math.cos(angle),0,Math.sin(angle)];
  });
  for(let i=0;i<edge.length-1;i++)tri([-.18,.014,0],edge[i+1],edge[i]);
 }else{
  for(let i=0;i<6;i++){
   const yaw=i*2.4,dx=Math.cos(yaw),dz=Math.sin(yaw);
   const width=.105+i*.012,height=.60+.19*Math.sin(i*3.9);
   tri([-.1*dx,0,-.1*dz],[dx*.41,height,dz*.41],[dx*.10-dz*width,.18,dz*.10+dx*width]);
   tri([dz*.04,0,-dx*.04],[dx*.20,1.07-i*.067,dz*.20],[-dz*.04,0,dx*.04]);
  }
 }
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
 geometry.computeVertexNormals();
 wetlandGeometry.set(kind,geometry);
 return geometry;
}
function buildWetlandHabitat(tile){
 const ox=tile.i*tileSize,oz=tile.j*tileSize;
 const legacy=legacyGeographicTile(tile);
 const candidates=[];
 const add=(x,z,dx,dz,stage,salt,flow)=>{
  if(Math.abs(x-ox)>tileSize/2-4||Math.abs(z-oz)>tileSize/2-4)return;
  if(candidates.some(p=>Math.hypot(x-p.x,z-p.z)<1.3))return;
  candidates.push({x,z,dx,dz,stage,salt,flow});
 };
 if(lakeside&&Math.hypot(ox-lakeside.center.x,oz-lakeside.center.z)<88){
  const {frame,cosYaw:c,sinYaw:s}=lakeside;
  for(let i=0;i<27;i++){
   const yaw=i*2.39996,r=.83+.21*tileNoise(tile.i,tile.j,20440+i);
   const u=3+Math.cos(yaw)*r*19.5,v=-27+Math.sin(yaw)*r*23.3;
   add(frame.position.x+u*c+v*s,frame.position.z-u*s+v*c,Math.cos(yaw)*c+Math.sin(yaw)*s,
    -Math.cos(yaw)*s+Math.sin(yaw)*c,.48,.44,.18);
  }
 }
 for(const pool of tile.frontierPools??[])for(let i=0;i<14;i++){
  const yaw=i*2.39996,dx=Math.cos(yaw),dz=Math.sin(yaw),r=4.5+i*.52;
  const aspect=basinWaterTypes[pool.kind]?.aspect??1,ax=pool.axisX??1,az=pool.axisZ??0;
  const spec=basinWaterTypes[pool.kind];
  add(pool.x+r*(dx*ax-dz*az*aspect),pool.z+r*(dx*az+dz*ax*aspect),dx*ax-dz*az,dz*ax+dx*az,
   pool.level+(spec?.swell??0)*.38,spec?.salt??.44,.11);
 }
 for(const stream of tile.streamWater??[]){
  const {route}=stream.userData;
  for(let i=0;i<8;i++){
   const d=route.start+7+i*(route.end-route.start-15)/8;
   for(const side of [-1,1]){
    const p=weirPoint(route,d),angle=p.yaw;
    const shore=weirPoint(route,d,side*(p.halfWidth-.76));
    add(shore.x,shore.z,Math.cos(angle)*side,-Math.sin(angle)*side,p.y+.08,.28,.28+5.5*route.fall);
   }
  }
 }
 if(!candidates.length)return;
 const pads=[],reeds=[],frogs=[];
 const clear=(x,z,room)=>{
  const log=tile.logBridge;
  if(log&&Math.abs((x-log.x)*log.cos-(z-log.z)*log.sin)<log.half+room&&
   Math.abs((x-log.x)*log.sin+(z-log.z)*log.cos)<log.width+room)return false;
  return !settlementReserve(x,z)&&!districtReserve(tile.weirRoutes,x,z)&&!evaluationPathClearance(x,z)&&
   !frontierSiteClearing(x,z)&&!aqueductReserve(tile,x,z,room)&&
   !tile.bodies.some(body=>bodyContains(body,x,z,room));
 };
 for(const [index,{x,z,dx,dz,stage,salt,flow}] of candidates.entries()){
  if(settlementReserve(x,z)||districtReserve(tile.weirRoutes,x,z)||evaluationPathClearance(x,z)||
     onBankPlanks(x,z)||watershedBridgeDeck(x,z)!==null||legacy&&fieldLogDeck(x,z)!==null)continue;
  const seed=tileNoise(tile.i,tile.j,20500+index),ground=sandHeight(x,z),depth=stage-ground;
  if(depth>.82||depth<.055)continue;
  if(reeds.length<18&&depth<.48&&salt<13&&flow<.95){
   for(const offset of (legacy?[.42]:[.82,1.28,.42])){
    const bx=x+dx*offset,bz=z+dz*offset,by=sandHeight(bx,bz);
    if(legacy){
     if(!districtReserve(tile.weirRoutes,bx,bz)&&!settlementReserve(bx,bz))reeds.push({x:bx,z:bz,y:by,seed});
     break;
    }
    const shelf=[by,sandHeight(bx-.55*dz,bz+.55*dx),sandHeight(bx+.55*dz,bz-.55*dx)];
    const bed=stage-by;
    if(bed<-.16||bed>.31||Math.max(...shelf)-Math.min(...shelf)>.24||!clear(bx,bz,.34)||
       reeds.some(p=>Math.hypot(p.x-bx,p.z-bz)<1.16))continue;
    reeds.push({x:bx,z:bz,y:by,seed,shelf:.70+.35*blendAt(bed,-.08,.19)});
    break;
   }
  }
  if(pads.length>=9||depth<.20||salt>.75||flow>.53||seed<.16)continue;
  let shelf=1;
  if(!legacy){
   if(!clear(x,z,.36))continue;
   // Floating leaves need water underneath the whole rosette. Reserve the
   // wider forms for a broad, quiet shelf and tuck small leaves into pockets.
   const highest=Math.max(sandHeight(x+.70*dx,z+.70*dz),sandHeight(x-.70*dx,z-.70*dz),
    sandHeight(x-.70*dz,z+.70*dx),sandHeight(x+.70*dz,z-.70*dx));
   if(highest>stage-.055)continue;
   shelf=.73+.40*blendAt(stage-highest,.075,.35)*(1-.50*blendAt(flow,.19,.50));
  }
  const pad={x,z,y:ground,seed,shelf,active:false};
  pads.push(pad);
  if(frogs.length<2&&seed>.62&&!frogs.some(f=>Math.hypot(x-f.pad.x,z-f.pad.z)<8)){
   const body=group(x,pad.y,z,tile.root);
   rock(0,.13,0,.26,.15,.27,0x526635,body);
   rock(0,.21,-.14,.24,.13,.17,0x75804c,body);
   for(const side of [-1,1]){
    rock(side*.14,.085,.095,.13,.085,.16,0x435432,body);
    rock(side*.082,.264,-.196,.046,.042,.039,0xc6a85e,body);
   }
   body.visible=false;
   frogs.push({body,pad,next:0,check:0,callAt:0,jump:null});
  }
 }
 if(!pads.length&&!reeds.length)return;
 wetlandMaterial??=new THREE.MeshLambertMaterial({side:THREE.DoubleSide,flatShading:true});
 const batches=[];
 for(const [kind,patches] of [['lily',pads],['reed',reeds]]){
  if(!patches.length)continue;
  const lilies=kind==='lily';
  const mesh=new THREE.InstancedMesh(wetlandShape(kind),wetlandMaterial,patches.length*(lilies?3:1));
  if(lilies)mesh.renderOrder=2;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled=false;mesh.name=kind==='lily'?'Lily pads':'Reed beds';
  tile.root.add(mesh);
  batches.push({kind,patches,mesh});
 }
 tile.wetland={batches,frogs,next:0};
 tickWetlandHabitat(tile,{x:ox,z:oz},0);
}
const wetlandTransform=new THREE.Object3D(),wetlandInk=new THREE.Color();
function tickWetlandHabitat(tile,viewer,dt){
 const habitat=tile.wetland;
 if(!habitat)return;
 const nearby=Math.abs(viewer.x-tile.i*tileSize)<92&&Math.abs(viewer.z-tile.j*tileSize)<92;
 if(elapsed>=habitat.next&&(nearby||habitat.season!==Math.floor(record.fieldMinutes/30))){
  habitat.season=Math.floor(record.fieldMinutes/30);
  habitat.next=elapsed+(nearby?.19:1.1);
  const date=fieldDateAt(record.fieldMinutes);
  const growth=blendAt(date.warmth,-.46,.34);
  for(const {kind,patches,mesh} of habitat.batches){
   const lily=kind==='lily';
   const anchor=patches[0],wind=nearby?fieldWindAt(anchor.x,anchor.z):null;
   let count=0;
   for(const p of patches){
    const {x,z,y,seed}=p;
    const water=lily?fieldLiquidAt(x,z):null;
    p.active=Boolean(lily&&water.depth>.12&&water.depth<1.03&&water.salinity<1.2&&water.speed<.64&&water.temperature>6&&growth>.14);
    if(lily&&!p.active)continue;
    const size=(lily?(.25+seed*.23)*growth:.51+seed*.58)*(p.shelf??1);
    const height=lily?y+water.depth+.027:y-.05;
    p.surface=height;
    const bend=wind?wind.speed*.018*(.79+.21*Math.sin(elapsed*3+seed*8)):0;
    const leaves=lily?2+Number(seed>.67):1;
    for(let leaf=0;leaf<leaves;leaf++){
     const angle=seed*6.28+leaf*2.39996,spread=leaf*size*.83;
     const leafSize=size*(1-.16*leaf);
     wetlandTransform.position.set(x+Math.cos(angle)*spread,height+.006*leaf,z+Math.sin(angle)*spread);
     wetlandTransform.rotation.set(lily?0:bend*(wind?.z??0),angle,lily?0:-bend*(wind?.x??0),'YXZ');
     wetlandTransform.scale.set(leafSize,lily?leafSize:leafSize*(.78+.22*growth),leafSize);
     wetlandTransform.updateMatrix();
     mesh.setMatrixAt(count,wetlandTransform.matrix);
     wetlandInk.set(lily?(leaf===1?0x759451:seed>.52?0x648345:0x426f41):0xa18c57);
     if(!lily)wetlandInk.lerp(wetlandReedGreen,growth);
     mesh.setColorAt(count++,wetlandInk);
    }
   }
   mesh.count=count;
   mesh.instanceMatrix.needsUpdate=true;
   if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
  }
 }
 for(const frog of habitat.frogs)tickWetlandFrog(frog,viewer,nearby,dt);
}
const wetlandReedGreen=new THREE.Color(0x657541);
let wetlandFrogSample;
function playWetlandFrogCall(pad,distance){
 if(audio?.state!=='running'||!soundOn||overlay)return;
 if(!wetlandFrogSample){
  const rate=11025,sample=audio.createBuffer(1,Math.floor(rate*.32),rate),wave=sample.getChannelData(0);
  for(let i=0;i<wave.length;i++){
   const t=i/rate,f=t*2*Math.PI*(171-65*t);
   const envelope=Math.sin(Math.PI*i/wave.length)**1.6*(.60+.40*Math.sin(t*2*Math.PI*29));
   wave[i]=envelope*(Math.sin(f)*.50+.31*Math.sin(f*2)+.19*Math.sin(f*3));
  }
  wetlandFrogSample=sample;
 }
 const source=audio.createBufferSource(),gain=audio.createGain();
 source.buffer=wetlandFrogSample;source.playbackRate.value=.88+pad.seed*.27;
 gain.gain.value=.17*(1-distance/23)**1.6;
 source.connect(gain);
 const voice=fieldPointVoice(gain,fieldFoleyBus());
 voice.set({pan:fieldPointPan(pad.x,pad.z),brightness:.71,send:0},true);
 source.onended=()=>{voice.finish();source.disconnect();gain.disconnect()};
 source.start();
}

function tickWetlandFrog(frog,viewer,nearby,dt){
 const {body,pad}=frog;
 const dx=pad.x-viewer.x,dz=pad.z-viewer.z,distance=Math.hypot(dx,dz);
 if(!nearby||distance>55){
  frog.jump=null;body.visible=false;return;
 }
 if(elapsed>=frog.check){
  const {date,temperature,wind,rain,twilight,daylight}=fieldAnimalConditions(pad.x,pad.z);
  const warm=blendAt(temperature,6,16),calm=1-blendAt(wind.speed+wind.gust*.45,3,9);
  const spring=date.season==='spring'||date.season==='summer';
  frog.check=elapsed+1.1;
  frog.sit=warm*(.46+.42*twilight+.12*daylight)>.22&&rain<.82;
  frog.call=spring&&warm*calm*(twilight+.50*(1-daylight))>.22&&rain<.58;
 }
 if(frog.jump){
  const jump=frog.jump;
  const t=Math.min(1,jump.t+=dt*2.55),travel=jump.out?t:1-t;
  body.position.set(pad.x+jump.dx*travel,THREE.MathUtils.lerp(jump.fromY,jump.toY,t)+.50*4*t*(1-t),pad.z+jump.dz*travel);
  if(t===1){
   frog.jump=null;
   if(jump.out){
    const {x,z}=body.position;
    if(fieldLiquidAt(x,z).depth>.08)emitWaterRipple(x,z,.40);
    const contact=Math.hypot(viewer.x-x,viewer.z-z);
    if(contact<8)playTraversalCue('bootWater',.17*(1-contact/8));
    body.visible=false;frog.next=elapsed+8+pad.seed*8;
   }
  }
  return;
 }
 const wantsPad=pad.active&&frog.sit;
 const out=body.visible&&(!wantsPad||distance<3.2);
 if(!body.visible&&(!wantsPad||distance<4||elapsed<frog.next))return;
 body.rotation.y=pad.seed*6.28;
 if(body.visible&&!out){
  body.position.set(pad.x,pad.surface,pad.z);
  if(frog.call&&distance>4&&distance<23&&elapsed>=frog.callAt){
   frog.callAt=elapsed+12+pad.seed*12;
   playWetlandFrogCall(pad,distance);
  }
  return;
 }
 for(const angle of [0,1.17,-1.17,2.44,Math.PI]){
  const yaw=Math.atan2(dz,dx)+angle,x=Math.cos(yaw)*.92,z=Math.sin(yaw)*.92;
  const w=fieldLiquidAt(pad.x+x,pad.z+z);
  if(w.depth<=.15)continue;
  const waterY=sandHeight(pad.x+x,pad.z+z)+w.depth-.12;
  const fromY=out?body.position.y:waterY,toY=out?waterY:pad.surface;
  body.rotation.y=Math.atan2(out?-x:x,out?-z:z);
  body.position.set(pad.x+(out?0:x),fromY,pad.z+(out?0:z));
  body.visible=true;frog.jump={dx:x,dz:z,t:0,out,fromY,toY};
  return;
 }
 if(out&&!pad.active){
  body.position.y-=dt*.46;
  if(body.position.y<pad.y+.03){body.visible=false;frog.next=elapsed+8+pad.seed*8}
 }
}
