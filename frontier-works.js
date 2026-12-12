'use strict';

function initGeographicPlacement(){
 const terrain=record.terrain;
 if(terrain.placementVersion)return;
 const existing=Object.keys(terrain.provinces??{});
 if(existing.length)terrain.legacyPlacement=Object.fromEntries(existing.map(key=>[key,1]));
 terrain.placementVersion=1;
}

function legacyGeographicTile({i,j}){
 const legacy=record.terrain?.legacyPlacement;
 if(!legacy)return false;
 for(const u of [-.5,.499])for(const v of [-.5,.499]){
  if(legacy[provinceAt((i+u)*tileSize)+','+provinceAt((j+v)*tileSize)])return true;
 }
 return false;
}

// Grade describes the footprint; relative height describes its address in
// the surrounding ground. A level perch can still be high above a valley.
const siteCardinal=[[-1,0],[0,-1],[1,0],[0,1]];
const siteDirections=[...siteCardinal,[-.707,-.707],[-.707,.707],[.707,-.707],[.707,.707]];
function fieldGeographicAddress(x,z,y=sandHeight(x,z)){
 const slope=Math.max(...siteCardinal.map(([u,v])=>Math.abs(sandHeight(x+2.5*u,z+2.5*v)-y)))/2.5;
 const around=siteDirections.map(([u,v])=>sandHeight(x+16*u,z+16*v));
 const low=Math.min(y,...around),high=Math.max(y,...around),relief=high-low;
 const relative=relief?(y-low)/relief:.5;
 const position=slope>.32?'scarp':relief<1.25?'plain':relative<.25?'floor':relative>.73?'rim':'bench';
 return {position,slope,relief,relative};
}

const frontierWorkKinds={
 alidade:{name:'sight the survey alidade',span:2.5,grade:1.35,height:2.7,slope:.23,
  sites:{rim:1,bench:.77,plain:.58}},
 grindstone:{name:'turn the treadle stone',span:2.6,grade:.85,height:2.2,slope:.22,
  sites:{floor:.84,bench:1,plain:.92}},
 hurdles:{name:'check the drying frames',span:3.5,grade:1.05,height:2.05,slope:.17,
  sites:{bench:1,plain:.83,rim:.58}},
 rain:{name:'read the rain collector',span:2.4,grade:1.1,height:2.65,slope:.26,
  sites:{floor:.83,bench:.76,plain:1,rim:.52}},
 brake:{name:'work the shingle brake',span:2.8,grade:.87,height:2.1,slope:.21,
  sites:{floor:.70,bench:1,plain:.78}}
};
const frontierWorkStock={
 sand:['alidade','grindstone'],chalk:['grindstone','alidade'],wood:['brake','hurdles','rain'],
 orchard:['hurdles','grindstone','rain'],copper:['grindstone','alidade'],basalt:['grindstone','rain'],
 cirque:['alidade'],frost:['alidade'],frostwood:['brake','alidade'],needle:['alidade','grindstone'],
 tidal:['hurdles','rain'],canopy:['brake','rain'],steppe:['hurdles','alidade'],meadow:['hurdles','rain'],
 birch:['brake','grindstone'],rainwood:['rain','brake'],bog:['rain','hurdles'],dune:['alidade'],
 badland:['alidade','grindstone'],caldera:['grindstone','rain'],tundra:['alidade','hurdles'],
 karst:['rain','grindstone'],bamboo:['hurdles','rain','brake']
};

function planFrontierWork(t){
 const {i,j}=t,random=salt=>tileNoise(i,j,salt),ox=i*tileSize,oz=j*tileSize;
 const established=record.terrain?.workStations?.[i+','+j];
 if(established&&Object.hasOwn(frontierWorkKinds,established.kind)){
  const {kind,x,z,yaw,wear,position}=established;
  if([x,z,yaw,wear].every(Number.isFinite)){
   const y=sandHeight(x,z);
   return {kind,spec:frontierWorkKinds[kind],biome:groundBiome(x,z),x,y,z,yaw,wear,
    address:position?{...fieldGeographicAddress(x,z,y),position}:null};
  }
 }
 if(Math.hypot(ox,oz)<120||random(6194)>.61)return null;
 const legacy=legacyGeographicTile(t);
 const roads=(record.throughRoads?.roads??[]).flatMap(road=>road.ends);
 const shelter=t.fieldShelter?.frame.position,crossing=t.frontierSite;
 for(let n=0;n<12;n++){
  const roll=6195+n*5;
  const x=ox+(random(roll)-.5)*74,z=oz+(random(roll+1)-.5)*74;
  const biome=groundBiome(x,z),stock=frontierWorkStock[biome];
  if(!stock)continue;
  if(sites.some(s=>Math.hypot(x-s.x,z-s.z)<37)||Math.hypot(x-peak.x,z-peak.z)<37)continue;
  const y=sandHeight(x,z),address=legacy?null:fieldGeographicAddress(x,z,y);
  const terrain=address&&frontierTerrainFacts(x,z,frontierLand(x,z));
  const weights=address&&stock.map(kind=>{
   const spec=frontierWorkKinds[kind];
   if(address.slope>spec.slope)return 0;
   let weight=spec.sites[address.position]??0;
   if(terrain){
    if(kind==='alidade'||kind==='hurdles')weight*=1+.40*terrain.exposed-.30*terrain.wetness;
    if(kind==='brake')weight*=1+.25*terrain.wetness-.33*terrain.exposed;
   }
   return weight;
  });
  const total=weights?weights.reduce((sum,weight)=>sum+weight,0):stock.length;
  if(!total)continue;
  let draw=random(roll+2)*total;
  const kind=stock.find((_,index)=>(draw-=weights?weights[index]:1)<0),spec=frontierWorkKinds[kind];
  const {span}=spec;
  if(t.site&&Math.hypot(x-t.site.x,z-t.site.z)<20+span)continue;
  if(shelter&&Math.hypot(x-shelter.x,z-shelter.z)<8+span)continue;
  if(crossing&&Math.hypot(x-crossing.x,z-crossing.z)<17+span)continue;
  if(roads.some(end=>Math.hypot(x-end.x,z-end.z)<9+span))continue;
  if(t.bodies.some(b=>Math.hypot(x-b.x,z-b.z)<span+Math.hypot(b.w,b.d)/2+.65))continue;
  const pool=frontierPoolAt(x,z);
  if(pool&&Math.hypot(x-pool.x,z-pool.z)<13+span)continue;
  const points=[[0,0],[-1,-1],[-1,1],[1,1],[1,-1],[0,-1],[0,1],[-1,0],[1,0]];
  const clear=points.every(([u,v])=>{
   const px=x+u*span,pz=z+v*span,bed=sandHeight(px,pz);
   if(Math.abs(y-bed)>spec.grade||lakeDistance(px,pz)<1.45||freightGroundWeight(px,pz)>.15||
    evaluationPathClearance(px,pz)||quarryBed(px,pz)||settlementReserve(px,pz)||districtReserve(t.weirRoutes,px,pz))return false;
   const stream=groundWeir(px,pz,t.weirRoutes);
   if(stream&&stream.r<stream.halfWidth+4)return false;
   if(address)return foundationDryAt(px,pz,bed,t.weirRoutes);
   const shore=frontierTideCoverage(px,pz,frontierLand(px,pz),t.weirRoutes);
   return shore<=.32||bed>.66;
  });
  if(!clear)continue;
  const slopeX=sandHeight(x+span,z)-sandHeight(x-span,z);
  const slopeZ=sandHeight(x,z+span)-sandHeight(x,z-span);
  const yaw=Math.hypot(slopeX,slopeZ)>.18?Math.atan2(slopeX,slopeZ)+Math.PI:random(roll+3)*Math.PI*2;
  return {kind,spec,biome,x,y,z,yaw,address,wear:random(roll+4)};
 }
 return null;
}

// Bake each stationary frame and each moving assembly into a small colored mesh.
function frontierWorkCarpentry(emit){
 const corners=[[-.5,-.5,-.5],[.5,-.5,-.5],[.5,.5,-.5],[-.5,.5,-.5],
  [-.5,-.5,.5],[.5,-.5,.5],[.5,.5,.5],[-.5,.5,.5]];
 const faces=[[1,0,3,2],[4,5,6,7],[0,4,7,3],[5,1,2,6],[3,7,6,2],[0,1,5,4]];
 const axis=new THREE.Vector3(0,1,0),direction=new THREE.Vector3(),rot=new THREE.Quaternion();
 const point=new THREE.Vector3(),inks=new Map();
 function shades(tint){
  if(!inks.has(tint))inks.set(tint,[.81,.99,.75,.89,1.09,.66].map(light=>{
   const c=new THREE.Color(tint).multiplyScalar(light);
   return c.getHex();
  }));
  return inks.get(tint);
 }
 function block(x,y,z,w,h,d,tint,rotation){
  const vertices=corners.map(([u,v,s])=>{
   point.set(u*w,v*h,s*d);
   if(rotation)point.applyQuaternion(rotation);
   return [point.x+x,point.y+y,point.z+z];
  });
  faces.forEach(([a,b,c,d],n)=>{
   const color=shades(tint)[n];
   emit(vertices[a],vertices[b],vertices[c],color);
   emit(vertices[a],vertices[c],vertices[d],color);
  });
 }
 function beam(a,b,w,d,tint){
  direction.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
  const length=direction.length();
  rot.setFromUnitVectors(axis,direction.divideScalar(length));
  block((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,w,length,d,tint,rot);
 }
 function profile(x,y,z,w,d,h,tint,tiers,segments=8,top=tint){
  const angles=Array.from({length:segments},(_,n)=>Math.PI*2*n/segments);
  FieldPrims.profile(emit,{x,y,z,width:w,depth:d,height:h,angles,tiers,palette:shades(tint),top});
 }
 return {block,beam,profile};
}

function frontierWorkMesh(parent,draw){
 frontierStoneBatch(parent,emit=>draw(frontierWorkCarpentry(emit)));
}

function buildFrontierWorks(t){
 const s=planFrontierWork(t);
 if(!s)return;
 const {x,y,z,yaw,kind,spec,biome}=s;
 const frame=group(x,y,z,t.root);
 frame.rotation.y=yaw;
 const grade=(u,v)=>{
  const p=passagePoint(frame,u,v);
  return sandHeight(p.x,p.z)-y;
 };
 const body=(u,v,w,d,horseJumpTop)=>{
  const p=passagePoint(frame,u,v);
  t.bodies.push(solid(p.x,p.z,w,d,yaw,horseJumpTop));
 };
 const palette=watershedMasonry[biome]??watershedMasonry.sand;
 const oak=0x8b6643,aged=0x685446,iron=0x4a5656,copper=0x6d9386;
 const band=[[0,1],[1,1]];
 s.frame=frame;
 t.frontierWork=s;
 let operate;
 if(kind==='alidade'){
  const length=s.address?.position==='rim'?1.10+s.wear*.2:1;
  frontierWorkMesh(frame,({block,beam,profile})=>{
   for(const [u,v] of [[0,-.96],[-.94,.63],[.94,.63]]){
    const foot=grade(u,v);
    profile(u,foot-.16,v,.29,.29,.30,palette.stone,band,6,palette.cap);
    beam([u,foot,v],[u*.18,1.85,v*.18],.19,.19,oak);
    body(u,v,.37,.37);
   }
   profile(0,1.81,0,.62,.62,.14,copper,band,12,0x809990);
   for(let n=0;n<12;n++){
    const a=n*Math.PI/6;
    block(Math.cos(a)*.49,1.963,Math.sin(a)*.49,.07,.022,.07,n%3===0?0xe0bd74:iron);
   }
  });
  const head=s.moving=group(0,2.07,0,frame);
  head.rotation.y=s.wear*Math.PI;
  frontierWorkMesh(head,({block})=>{
   block(0,0,0,.13,.15,2.28*length,iron);
   for(const v of [-1.01,1.01]){
    block(-.13,.22,v*length,.079,.42,.09,copper);
    block(.13,.22,v*length,.079,.42,.09,copper);
    block(0,.42,v*length,.31,.074,.09,0xb99c59);
   }
   block(0,.12,-1.18*length,.11,.14,.18,0xdebb71);
  });
  operate=()=>{
   const heading=yaw+head.rotation.y;
   const bearings=Array.from({length:8},(_,n)=>{
    const a=n*Math.PI/4,dx=Math.sin(a),dz=Math.cos(a);
    return {a,rise:sandHeight(x+dx*14,z+dz*14)-sandHeight(x-dx*4,z-dz*4)};
   });
   const low=bearings.reduce((best,reading)=>reading.rise<best.rise?reading:best);
   s.goal=head.rotation.y+Math.atan2(Math.sin(low.a-heading),Math.cos(low.a-heading));
   const rise=Math.round(low.rise*10)/10;
   tell('Lowest ground · '+bearingDirection(low.a)+' · '+(rise===0?'level':Math.abs(rise)+' paces '+(rise<0?'down':'up')));
  };
 }else if(kind==='grindstone'){
  frontierWorkMesh(frame,({block,beam})=>{
   for(const u of [-.88,.88]){
    for(const v of [-.62,.62])beam([u,grade(u,v)-.13,v],[u,1.20,0],.23,.24,oak);
    block(u,1.24,0,.35,.23,.48,aged);
    body(u,0,.36,1.43);
   }
   block(0,.45,-.66,1.95,.19,.20,aged);
   body(0,0,1.85,1.15);
  });
  s.pedal=group(0,.24,.35,frame);
  frontierWorkMesh(s.pedal,({block,beam})=>{
   block(0,.09,.49,.49,.08,1.18,oak);
   beam([.41,0,0],[.41,.57,-.40],.064,.064,iron);
  });
  const wheel=s.moving=group(0,1.26,0,frame);
  wheel.rotation.y=Math.PI/2;
  frontierStoneBatch(wheel,emit=>{
   const section=Array.from({length:12},(_,n)=>{
    const a=n*Math.PI/6;
    return [Math.cos(a)*.88,Math.sin(a)*.88];
   });
   FieldPrims.extrusion(emit,section,.39,[0x8c8878,0xa39e8a,0x9c9783,0x746e64,0xa6a28a,0x827d70,
    0x9a9384,0x858479,0x9d9e8f,0x878678,0x9d9384,0xab9e8b,0xb2a68f]);
   const {beam}=frontierWorkCarpentry(emit);
   beam([0,0,-.87],[0,0,.87],.17,.17,iron);
   for(const z of [-.198,.198])for(const n of [1,4,8]){
    const a=n*Math.PI/6;
    beam([Math.cos(a)*.37,Math.sin(a)*.37,z],[Math.cos(a)*.73,Math.sin(a)*.73,z],.043,.019,0x878272);
   }
  });
  operate=()=>{s.active=3.5;tell('The treadle still turns. The stone is worn to one side.')};
 }else if(kind==='hurdles'){
  const spacing=1.40+tileNoise(t.i,t.j,6269)*.67;
  const racks=s.wear<.47?[0]:[-spacing,spacing];
  frontierWorkMesh(frame,({block,beam})=>{
   for(const v of racks){
    const feet=[grade(-2.15,v),grade(2.15,v)];
    const base=Math.max(...feet),ordinary=.91+.19*tileNoise(t.i,t.j,6266+Number(v>0));
    const runway=[...feet,grade(0,v-1.65),grade(0,v+1.65)];
    const challenge=racks.length===1&&Math.max(...runway)-Math.min(...runway)<.24?
     tileNoise(t.i,t.j,6280):1;
    const top=base+horseReadableObstacleHeight(ordinary,challenge);
    for(const u of [-2.15,2.15]){
     beam([u,grade(u,v-.35)-.11,v-.35],[u,top,v],.19,.19,aged);
     beam([u,grade(u,v+.35)-.11,v+.35],[u,top,v],.19,.19,oak);
    }
    block(0,top-.07,v,4.60,.11,.11,oak);
    block(0,top-.52,v,4.45,.09,.13,aged);
    for(let n=0;n<12;n++){
     const u=(n-5.5)*.36,h=.28+.24*tileNoise(t.i,t.j,6242+n+20*Number(v>0));
     if((n+Math.floor(s.wear*11))%7===0)continue;
     block(u,top-.13-h/2,v,.28,h,.07,n%3===0?0xb58759:0xb7a66c);
     block(u,top-.16-h*.19,v,.30,.047,.083,0x91784d);
    }
    body(0,v,4.60,.45,y+top);
   }
  });
  operate=()=>{
   const wet=groundWinterAt(x,z,y).wet,wind=fieldWindAt(x,z);
   const state=wet>.58?'The bundles have soaked through.':wet>.25?'The outer stems are still damp.':'The bundles are dry enough to bind.';
   tell(state+' Wind from '+fieldWindHeading(wind)+'°.');
  };
 }else if(kind==='rain'){
  frontierWorkMesh(frame,({block,beam,profile})=>{
   for(const [u,v] of [[-.85,-.65],[.85,-.65],[0,.94]]){
    beam([u,grade(u,v)-.12,v],[u*.35,2.33,v*.35],.15,.15,oak);
    body(u,v,.44,.44);
   }
   // The broad copper mouth feeds a narrow glass tube and marked float.
   profile(0,1.88,0,1.10,1.10,.64,copper,[[0,.15],[.88,1],[1,1]],10,null);
   profile(0,2.50,0,1.05,1.05,-.57,0x4e6962,[[0,1],[.92,.16],[1,.12]],10,iron);
   profile(0,.47,0,.18,.18,1.44,0x879c91,band,6,0xbeb69a);
   block(.29,1.17,0,.12,1.42,.22,aged);
   for(let n=0;n<8;n++)block(.27,.55+n*.17,.12,n%2===0?.18:.10,.026,.021,0xd8c89b);
  });
  s.moving=group(0,.60,0,frame);
  frontierWorkMesh(s.moving,({block})=>block(.16,0,.116,.22,.085,.10,0xe5b567));
  s.rainPeriod=-1;
  s.moving.position.y=.60+frontierWorkRain(s)*1.19;
  operate=()=>{
   const wet=frontierWorkRain(s);
   const level=Math.round(wet*8);
   const state=districtRain(x,z)>.08?'Rain is still falling.':'The collector holds the recent rain.';
   tell('Rain collector · '+level+' of 8 marks. '+state);
  };
 }else{
  const low=s.wear<.54,frameScale=low?.64:1;
  frontierWorkMesh(frame,({block,beam,profile})=>{
   for(const v of [-1.03,1.03]){
    beam([-1,grade(-1,v)-.14,v],[-.61,.86*frameScale,v],.21,.22,oak);
    beam([1,grade(1,v)-.14,v],[.61,.86*frameScale,v],.21,.22,oak);
    block(0,.85*frameScale,v,1.68,.17,.27,aged);
   }
   block(0,frameScale,0,.89,.23,2.72,oak);
   block(0,1.22*frameScale,-.84,.92,.35*frameScale,.44,aged);
   for(let n=0;n<7;n++){
    const u=1.2+n*.11,v=.45+(n%2)*.09;
    block(u,grade(u,v)+.089,v,.112,.18,1.26+.09*(n%3),n%2?0xc89b61:0x987b53);
   }
   profile(0,1.39*frameScale,-.84,.18,.18,.17*frameScale,iron,band,6);
   body(0,0,low?1.76:1.33,2.83,low?y+1.08:undefined);
  });
  s.moving=group(0,1.48*frameScale,-.83,frame);
  s.brakeRest=low?.24:-.32;
  s.moving.rotation.x=s.brakeRest;
  frontierWorkMesh(s.moving,({block,beam})=>{
   beam([0,0,0],[0,.36,2.4],.19,.20,oak);
   block(0,.27,1.63,.48,.28,.18,iron);
   block(0,.36,2.40,.42,.14,.15,aged);
  });
  operate=()=>{s.active=1.7;tell('The lever bites the billet along the grain.')};
 }
 const control=passagePoint(frame,0,kind==='hurdles'?2.08:1.95);
 target(control.x,control.z,'E · '+spec.name,()=>{
  const key=t.i+','+t.j,stations=record.terrain.workStations??={};
  if(!stations[key]){
   stations[key]={kind,x,z,yaw,wear:s.wear,position:s.address?.position};
   saveBasin();
  }
  operate();
 },1.8);
 (t.controls??=[]).push(targets.at(-1));
 if(s.wear>.46){
  (t.frontierViews??=[]).unshift({kind:biome,x,z,height:spec.height*.65,discovery:kind});
 }
}

function frontierWorkRain(s){
 return THREE.MathUtils.clamp(Math.max(districtWetness(s.x,s.z),districtRain(s.x,s.z)),0,1);
}

function tickFrontierWorks(t,p,dt){
 const s=t.frontierWork;
 if(!s||Math.abs(s.x-p.x)>83||Math.abs(s.z-p.z)>83)return;
 const part=s.moving;
 if(s.kind==='alidade'&&s.goal!==undefined){
  part.rotation.y+=(s.goal-part.rotation.y)*Math.min(1,dt*4);
 }else if(s.kind==='grindstone'&&s.active>0){
  s.active=Math.max(0,s.active-dt);
  part.rotation.z-=dt*7*Math.min(1,s.active);
  s.pedal.rotation.x=.20*Math.sin(part.rotation.z)*Math.min(1,s.active*2);
 }else if(s.kind==='rain'){
  const period=Math.floor(record.fieldMinutes*2);
  if(s.rainPeriod!==period){
   s.rainPeriod=period;
   part.position.y=.60+frontierWorkRain(s)*1.19;
  }
 }else if(s.kind==='brake'&&s.active>0){
  s.active=Math.max(0,s.active-dt);
  part.rotation.x=s.brakeRest+.56*Math.sin(Math.PI*s.active/1.7);
 }
}
