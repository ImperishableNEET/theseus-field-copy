// Two old routes meet here: spring water runs to the weir under a cart road.
const watershedMasonry={
 wood:{stone:0x787264,cap:0xa39b81,rut:0x7e7665,green:0x58634b,mark:0x786045},
 cirque:{stone:0x646e80,cap:0xa0b2bd,rut:0x85969b,green:0x637578,mark:0x687f87},
 frostwood:{stone:0x777971,cap:0xabb0a0,rut:0x8b8e7a,green:0x53694e,mark:0x8b7957},
 frost:{stone:0x6d7784,cap:0xb2c1c3,rut:0x849394,green:0x667771,mark:0x725749},
 copper:{stone:0x925d45,cap:0xb48161,rut:0xa5795a,green:0x60644b,mark:0x527c6c},
 basalt:{stone:0x53535b,cap:0x847879,rut:0x776969,green:0x666649,mark:0xb27548},
 chalk:{stone:0x8b8180,cap:0xc0b4a0,rut:0xa59c90,green:0x68725a,mark:0x895944},
 sand:{stone:0x8c755f,cap:0xc0aa83,rut:0xa18a6e,green:0x696c50,mark:0x876554},
 orchard:{stone:0x74685d,cap:0xa69d84,rut:0x8d7d6a,green:0x54634d,mark:0x795940},
 needle:{stone:0x806959,cap:0xbea88d,rut:0x9b8976,green:0x767651,mark:0x9a6b4f},
 tidal:{stone:0x6a746c,cap:0xa3a899,rut:0x888577,green:0x777c56,mark:0x867457},
 canopy:{stone:0x777663,cap:0xa5a286,rut:0x7f7862,green:0x4f644d,mark:0x825f4a}
};
const watershedFoundations={steppe:'orchard',meadow:'chalk',birch:'orchard',rainwood:'canopy',bog:'wood',
 dune:'sand',badland:'copper',caldera:'basalt',tundra:'cirque',karst:'chalk',bamboo:'canopy'};
for(const [kind,family] of Object.entries(watershedFoundations)){
 const {shadow,soil}=newFrontierBiomes[kind];
 watershedMasonry[kind]={...watershedMasonry[family],stone:shadow,rut:soil};
}

function buildWatershedProps(t){
 const batches={stone:[],block:[],reed:[]};
 const transform=new THREE.Object3D();
 for(const route of t.weirRoutes??[]){
  buildFordDistrict(t,route);
  const site=route.site,originI=Math.floor(site.x),originJ=Math.floor(site.z);
  const noise=n=>tileNoise(originI,originJ,1500+n);
  for(const [role,distance] of [['spring',route.spring],['ford',route.crossing]]){
   const point=weirPoint(route,distance);
   if(Math.floor(point.x/tileSize+.5)!==t.i||Math.floor(point.z/tileSize+.5)!==t.j)continue;
   const biome=groundBiome(point.x,point.z),palette=watershedMasonry[biome]??watershedMasonry.wood;
   const yaw=point.yaw,cs=Math.cos(yaw),sn=Math.sin(yaw);
   const hand=noise(role==='spring'?1:2)<.5?-1:1;
   const at=(x,z)=>({x:point.x+x*cs+z*sn,z:point.z-x*sn+z*cs});
   function prop(shape,x,z,y,w,h,d,tint,turn=0,lean=0,tilt=0){
    const position=at(x,z);
    transform.position.set(position.x,y,position.z);
    transform.rotation.set(tilt,yaw+turn,lean,'YXZ');
    transform.scale.set(w,h,d);
    transform.updateMatrix();
    batches[shape].push({matrix:transform.matrix.clone(),tint});
   }
   function grade(x,z){
    const position=at(x,z);
    return sandHeight(position.x,position.z);
   }
   function body(x,z,w,d,angle=0){
    const position=at(x,z);
    t.bodies.push(solid(position.x,position.z,w,d,yaw+angle));
   }
   function sedge(x,z,n){
    const bed=grade(x,z);
    if(bed<point.y-.24)return;
    for(let blade=0;blade<4;blade++){
     const h=.48+.73*noise(n+blade*5),spread=(blade-1.5)*.15;
     prop('reed',x+spread,z+spread*.6,bed+h*.34,.12,h,.09,palette.green,blade*1.7,spread,-spread*.4);
    }
   }
   if(role==='spring'){
    // Two crossed strata close the back of the hollow. The offset cleft faces downstream.
    const shoulder=Math.max(3.4,point.halfWidth*.74);
    const high=shoulder*hand,low=-shoulder*hand;
    const rockForm=biome==='frost'||biome==='basalt';
    const towerBed=grade(high,-3.8),height=4.2+noise(3)*1.7;
    prop('stone',high,-3.8,towerBed+.35,2.9,1.75,2.65,palette.stone,.24*hand);
    prop('stone',high+.55*hand,-4.25,towerBed+height*.48,2.75,height*.61,1.8,palette.stone,-.23*hand,.27*hand);
    prop('stone',high-.75*hand,-4.25,towerBed+height*.77,2.7,height*.31,1.55,palette.cap,-.30*hand,.38*hand);
    if(rockForm){
     prop('stone',high+.93*hand,-2.76,towerBed+height*.54,1.24,height*.48,1.37,palette.cap,.12*hand,-.38*hand);
    }else{
     prop('stone',high-.06*hand,-2.62,towerBed+height*.40,2.62,.28,1.15,palette.cap,-.2*hand,.24*hand);
    }
    // Water issues from a low seam in the rock before it spreads into the pool.
    const lip=hand*1.28;
    const cold=biome==='tundra'||biome==='cirque'||biome==='frost'||biome==='frostwood';
    if(cold||biome==='wood'||biome==='canopy'||biome==='chalk'){
     prop('stone',lip,-3.48,point.y+1.16,2.0,1.93,1.37,palette.stone,-.22*hand);
     // The cold cascade spills over the outer ledge, ahead of the lower rocks.
     prop('stone',lip,cold?-2.63:-3.32,point.y+2.04,1.44,.29,1.28,palette.cap,-.11*hand);
     buildSpringFall(t,route,point,at(lip,cold?-2.04:-2.77),cold);
    }
    prop('stone',lip,-3.1,point.y+.82,2.9,.68,1.55,palette.cap,-.24*hand,.075*hand);
    prop('stone',lip,-2.92,point.y+.34,2.48,.48,1.43,0x4a5552,.1*hand);
    prop('stone',lip-.48*hand,-1.96,point.y+.20,.77,.27,1.10,0x739893,-.24*hand,.03);
    prop('stone',lip-.56*hand,-1.3,point.y+.09,.92,.11,.77,0x9fb3a6,.14);
    const counterBed=grade(low,-4.5);
    prop('stone',low,-4.5,counterBed+.40,3.4,1.62,2.4,palette.stone,-.47*hand);
    prop('stone',low+.7*hand,-4.8,counterBed+1.77,2.85,.65,1.8,palette.cap,-.3*hand,-.23*hand);
    for(const q of watershedSpringFootings(route))t.bodies.push(solid(q.x,q.z,q.width,q.depth,q.yaw));
    for(let n=0;n<9;n++){
     const side=n<5?hand:-hand;
     const x=side*(point.halfWidth+.2+noise(11+n)*1.1),z=-1.9+n*.92;
     const h=.23+noise(25+n)*.46;
     prop('stone',x,z,grade(x,z)+h*.18,.52+noise(35+n),h,.85,n%3===0?palette.cap:palette.stone,n*.71);
     if(n%2===0)sedge(x+side*.48,z+.38,51+n*6);
    }
    continue;
   }

   // Cross-river wheelways spread apart as they climb the banks. Broken courses leave
   // their rhythm legible in the ground from either entrance to the ford.
   const {line}=fordPlan(route),washout=fordWashout(route);
   for(const side of [-1,1]){
    for(let n=0;n<16;n++){
     const x=side*(1.6+n*1.12),stride=.83+Math.min(n,7)*.022;
     for(const track of [-1,1]){
      const k=side*100+n*4+track;
      if(n>5&&noise(130+k)<(n-4)*.045)continue;
      const z=line(x)+track*stride+(noise(282+k)-.5)*.18;
      const p=at(x,z);
      if(fordWashoutCut(washout,p.x,p.z)>.26)continue;
      const pitch=Math.atan2(grade(x,z+.44)-grade(x,z-.44),.88);
      const roll=Math.atan2(grade(x+.48,z)-grade(x-.48,z),.96);
      prop('block',x,z,grade(x,z)+.02,1.19,.14,.58+noise(414+k)*.21,
       noise(556+k)<.19?palette.cap:palette.rut,0,roll,-pitch);
     }
    }
   }
   const [marker,stub]=watershedFordMarkers(route);
   const {x:tall,z:tallZ}=marker,{x:short,z:shortZ}=stub;
   const tallBed=grade(tall,tallZ),shortBed=grade(short,shortZ);
   const upright=biome==='frost'||biome==='chalk'||biome==='basalt';
   prop('stone',tall,tallZ,tallBed+.24,1.45,.69,1.26,palette.stone,.2);
   if(upright){
    // A tall split gatepost and a fallen sill carry the old road line.
    const h=3.25+noise(5)*.55;
    prop('block',tall,tallZ,tallBed+h*.42,.83,h,1.17,palette.stone,.1,.16*hand);
    prop('block',tall-.27*hand,tallZ,tallBed+h*.86,.59,.44,1.28,palette.cap,.1,.16*hand);
    prop('block',tall-.12*hand,tallZ,tallBed+1.68,.90,.14,1.22,palette.mark,.1,.16*hand);
   }else{
    // Where stone is scarce the surviving post forks at the broken rail joint.
    const wood=biome==='copper'?0x63473b:0x68533d;
    prop('block',tall,tallZ,tallBed+1.59,.43,3.35,.64,wood,.14,.12*hand);
    prop('block',tall-.71*hand,tallZ,tallBed+2.02,.37,1.88,.38,wood,.14,-.56*hand);
    prop('block',tall-.24*hand,tallZ,tallBed+2.53,.59,.19,.71,palette.mark,.14,.12*hand);
   }
   body(tall,tallZ,marker.width,marker.depth);
   prop('stone',short,shortZ,shortBed+.40,1.4,.83,1.03,palette.stone,-.13);
   prop('stone',short+.20*hand,shortZ,shortBed+1.12,.98,.44,.87,palette.cap,.20);
   prop('block',short-1.67*hand,shortZ-.63,grade(short-1.67*hand,shortZ-.63)+.14,
    2.75,.42,.65,upright?palette.stone:0x665141,.46*hand,.05);
   body(short,shortZ,stub.width,stub.depth);
   for(let n=0;n<4;n++){
    const x=(point.halfWidth+.6+n*.88)*hand,z=line(x)-2.4-noise(n+600)*1.2;
    sedge(x,z,610+n*5);
   }
  }
 }
 if(!batches.stone.length)return;
 const geometry={stone:geo('rock',()=>new THREE.IcosahedronGeometry(1,0)),
  block:geo('box',()=>new THREE.BoxGeometry()),reed:geo('watershed-sedge',()=>new THREE.ConeGeometry(.75,1,3))};
 const key='watershed-remains';
 if(!materials.has(key))materials.set(key,new THREE.MeshLambertMaterial({color:0xffffff,flatShading:true}));
 const color=new THREE.Color(),material=materials.get(key);
 for(const [shape,instances] of Object.entries(batches)){
  if(!instances.length)continue;
  const batch=new THREE.InstancedMesh(geometry[shape],material,instances.length);
  instances.forEach(({matrix,tint},i)=>{batch.setMatrixAt(i,matrix);batch.setColorAt(i,color.setHex(tint))});
  t.root.add(batch);
 }
}

function buildSpringFall(tile,route,point,at,cold){
 const frame=group(at.x,point.y,at.z,tile.root);frame.rotation.y=point.yaw;
 const count=22,xyz=new Float32Array(count*18),color=new Float32Array(count*18),geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.BufferAttribute(xyz,3).setUsage(THREE.DynamicDrawUsage));
 geometry.setAttribute('color',new THREE.BufferAttribute(color,3));
 const material=new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.76,
  side:THREE.DoubleSide,depthWrite:false});
 const curtain=new THREE.Mesh(geometry,material);
 curtain.userData.temporary=true;curtain.frustumCulled=false;curtain.renderOrder=2;frame.add(curtain);
 const shades=(cold?[0x93bcc2,0xcadcd9,0x628e97,0x79a8ab]:
  [0xa1bebb,0xd0d9c7,0x66898a,0x768f88]).map(c=>new THREE.Color(c));
 for(let i=0;i<count;i++)for(let k=0;k<6;k++)shades[i%4].toArray(color,(i*6+k)*3);
 const fall={frame,curtain,xyz,route};
 (tile.springFalls??=[]).push(fall);poseSpringFall(fall,0);
}

function poseSpringFall(fall,tick){
 const lower=stageAt(fall.route,fall.route.spring)+.017;
 const xyz=fall.xyz;
 const drop=2.15-lower;
 const bend=y=>.62*((2.15-y)/drop)**1.8;
 function quad(i,x,y,z,w,h,d){
  const xx=w*.5;
  xyz.set([x-xx,y,z,x+xx,y,z,x+xx,y+h,z+d,x-xx,y,z,x+xx,y+h,z+d,x-xx,y+h,z+d],i*18);
 }
 for(let i=0;i<6;i++){
  const x=(i-2.5)*.165;
  quad(i,x,lower,.61,.187,drop*.48,-.42);
  quad(6+i,x,lower+drop*.48,.19,.182,drop*.52,-.22);
 }
 for(let i=0;i<7;i++){
  const f=((tick*(.071+i*.003)+i*.307)%1),y=2.15-drop*f;
  const length=Math.min(.15+f*.22,2.18-y);
  quad(12+i,(i-3)*.125,y,bend(y)+.035,.054+i%2*.045,length,-length*.24);
 }
 for(let i=0;i<3;i++){
  const f=((tick*.06+i*.32)%1);
  quad(19+i,(i-1)*.23,lower+.02+f*.045,.65+f*.58,.43+f*.36,.033,.082);
 }
 fall.curtain.geometry.attributes.position.needsUpdate=true;
}

function springFallWaterVoice(x,z){
 let loudest=null;
 for(const tile of loadedTiles.values())for(const fall of tile.springFalls??[]){
  const dx=fall.frame.position.x-x,dz=fall.frame.position.z-z;
  const range=Math.hypot(dx,dz);
  if(range>=13)continue;
  const gain=.095*(1-blendAt(range,1.5,13));
  if(gain>(loudest?.gain??0))loudest={dx,dz,range,gain,rate:1.14};
 }
 return loudest;
}

function buildCurrentFlecks(tile){
 const flecks=[],shapes=[];
 for(const route of terrainChannelRoutes(tile.weirRoutes)){
  for(let d=route.spring+1;d<route.end-12;d+=2.7){
   const side=Math.sin(d*1.71+route.phase)*1.95;
   const p=weirPoint(route,d,side);
   if(Math.floor(p.x/tileSize+.5)!==tile.i||Math.floor(p.z/tileSize+.5)!==tile.j)continue;
   if(p.y<sandHeight(p.x,p.z)+.025)continue;
   const phase=Math.abs(Math.sin(d*2.41)*6)%1;
   flecks.push({route,x:p.x,z:p.z,yaw:p.yaw,phase,width:.28+.45*phase});
   shapes.push(0,0,0,0,0,0,0,0,0);
  }
 }
 if(!flecks.length)return;
 const geom=new THREE.BufferGeometry(),positions=new THREE.Float32BufferAttribute(shapes,3);
 geom.setAttribute('position',positions);
 const mat=new THREE.MeshBasicMaterial({color:0xb1c2ab,side:THREE.DoubleSide});
 const glints=new THREE.Mesh(geom,mat);glints.userData.temporary=true;glints.userData.currentFlecks=flecks;
 glints.frustumCulled=false;glints.renderOrder=2;tile.root.add(glints);tile.currentFlecks=glints;
}
function runCurrentFlecks(tile,tick){
 const mesh=tile.currentFlecks;
 if(!mesh||mesh.userData.tick===tick)return;
 const nearby=Math.abs(tile.i*tileSize-hero.position.x)<tileSize&&Math.abs(tile.j*tileSize-hero.position.z)<tileSize;
 mesh.visible=nearby;if(!nearby)return;
 mesh.userData.tick=tick;
 const pos=mesh.geometry.attributes.position;
 mesh.userData.currentFlecks.forEach((p,i)=>{
  const beat=(tick/16+p.phase)%1,travel=beat*2.05-.99;
  const x=p.x+Math.sin(p.yaw)*travel,z=p.z+Math.cos(p.yaw)*travel;
  const d=(z-p.route.site.z)*p.route.direction;
  const y=streamSurface(p.route,d)+.035;
  const wet=blendAt(y-.035-sandHeight(x,z),.02,.09);
  const w=p.width*Math.sin(beat*Math.PI)**2*wet;
  const dx=w*Math.cos(p.yaw),dz=-w*Math.sin(p.yaw);
  pos.setXYZ(i*3,x-dx,y,z-dz);pos.setXYZ(i*3+1,x+dx*.63,y,z+dz*.63);
  pos.setXYZ(i*3+2,x+dx*.27+Math.sin(p.yaw)*w*.31,y,z+dz*.27+Math.cos(p.yaw)*w*.31);
 });
 pos.needsUpdate=true;
}

function buildStreamTimber(tile){
 if(!tile.streamWater?.length||tileNoise(tile.i,tile.j,19391)>.49)return;
 for(const surface of tile.streamWater){
  const {route}=surface.userData;
  for(const along of [route.spring+7,route.crossing-8,route.crossing+9,route.end-12]){
   if(!Number.isFinite(along)||along<route.start+4||along>route.end-6)continue;
   const p=weirPoint(route,along,(tileNoise(tile.i,tile.j,19392)-.5)*1.4);
   if(Math.floor(p.x/tileSize+.5)!==tile.i||Math.floor(p.z/tileSize+.5)!==tile.j||
      sandHeight(p.x,p.z)>p.y-.23)continue;
   const color=groundBiome(p.x,p.z)==='birch'?0x918373:0x66523c;
   const length=1.04+tileNoise(tile.i,tile.j,19393)*.76;
   const g=group(p.x,p.y,p.z,tile.root);
   const log=mesh(geo('floating timber',()=>new THREE.CylinderGeometry(.12,.17,1,6)),color,0,0,0,g);
   log.rotation.x=Math.PI/2;log.scale.y=length;
   box(.05,.075,length*.27,.18,.055,.18,0x625149,g).rotation.y=.4;
   g.rotation.y=p.yaw;
   g.visible=false;
   tile.streamTimber={g,home:p,vx:0,vz:0,nextSample:0,y:p.y};
   return;
  }
 }
}
function tickStreamTimber(tile,p,dt){
 const timber=tile.streamTimber;
 if(!timber)return;
 const {g,home}=timber;
 const position=g.position,range=Math.hypot(position.x-p.x,position.z-p.z);
 const homeRange=Math.hypot(home.x-p.x,home.z-p.z);
 if(range>90||Math.hypot(home.x-position.x,home.z-position.z)>tileSize*.75&&range>38){
  // Replace debris only when the source is out of sight too.
  g.visible=false;
  if(homeRange<40&&!behindCamera(home.x,home.z))return;
  position.set(home.x,home.y,home.z);
  timber.y=home.y;timber.nextSample=0;timber.vx=timber.vz=0;
 }
 if(!g.visible&&homeRange>84)return;
 if(elapsed>=timber.nextSample){
  timber.nextSample=elapsed+.18;
  const x=position.x,z=position.z,ground=sandHeight(x,z);
  const water=fieldWaterAt(x,z),ice=water.depth>.05?fieldIceAt(x,z,ground):null;
  const floating=water.depth>.16&&!ice?.covered;
  timber.y=ice?.covered?ice.level+.06:ground+Math.max(.12,water.depth+.025);
  if(floating){
   const wind=fieldWindAt(x,z),drift=.02*Math.min(12,wind.speed+wind.gust);
   timber.vx=.83*water.flowX+wind.x*drift;timber.vz=.83*water.flowZ+wind.z*drift;
  }else timber.vx=timber.vz=0;
  // First draw uses the sampled surface, including an already flooded channel.
  if(!g.visible){position.y=timber.y;g.visible=true}
 }
 position.x+=timber.vx*dt;position.z+=timber.vz*dt;
 position.y+=(timber.y-position.y)*(1-Math.exp(-12*dt));
 if(Math.hypot(timber.vx,timber.vz)>.06){
  const yaw=Math.atan2(timber.vx,timber.vz);
  g.rotation.y+=arcDelta(yaw,g.rotation.y)*(1-Math.exp(-dt*1.5));
  g.rotation.x=Math.sin(elapsed*2)*.08;
 }else g.rotation.x*=Math.exp(-dt*2);
}
