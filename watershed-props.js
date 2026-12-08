// Two old routes meet here: spring water runs to the weir under a cart road.
const watershedMasonry={
 wood:{stone:0x787264,cap:0xa39b81,rut:0x7e7665,green:0x58634b,mark:0x786045},
 frost:{stone:0x6d7784,cap:0xb2c1c3,rut:0x849394,green:0x667771,mark:0x725749},
 copper:{stone:0x925d45,cap:0xb48161,rut:0xa5795a,green:0x60644b,mark:0x527c6c},
 basalt:{stone:0x53535b,cap:0x847879,rut:0x776969,green:0x666649,mark:0xb27548},
 chalk:{stone:0x8b8180,cap:0xc0b4a0,rut:0xa59c90,green:0x68725a,mark:0x895944},
 sand:{stone:0x8c755f,cap:0xc0aa83,rut:0xa18a6e,green:0x696c50,mark:0x876554},
 orchard:{stone:0x74685d,cap:0xa69d84,rut:0x8d7d6a,green:0x54634d,mark:0x795940}
};

function buildWatershedProps(t){
 const batches={stone:[],block:[],reed:[]};
 const transform=new THREE.Object3D();
 for(const route of t.weirRoutes??[]){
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
    prop('stone',lip,-3.1,point.y+.82,2.9,.68,1.55,palette.cap,-.24*hand,.075*hand);
    prop('stone',lip,-2.92,point.y+.34,2.48,.48,1.43,0x4a5552,.1*hand);
    prop('stone',lip-.48*hand,-1.96,point.y+.20,.77,.27,1.10,0x739893,-.24*hand,.03);
    prop('stone',lip-.56*hand,-1.3,point.y+.09,.92,.11,.77,0x9fb3a6,.14);
    body(lip,-3.1,3.75,2.1,-.24*hand);
    body(high,-3.8,3.9,3.75);
    const counterBed=grade(low,-4.5);
    prop('stone',low,-4.5,counterBed+.40,3.4,1.62,2.4,palette.stone,-.47*hand);
    prop('stone',low+.7*hand,-4.8,counterBed+1.77,2.85,.65,1.8,palette.cap,-.3*hand,-.23*hand);
    body(low,-4.5,3.8,3.25,-.28*hand);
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
   const turn=.13+(noise(4)-.5)*.45;
   const line=x=>x*turn+Math.sign(x)*Math.max(0,Math.abs(x)-8)**2*.012;
   for(const side of [-1,1]){
    for(let n=0;n<16;n++){
     const x=side*(1.6+n*1.12),stride=.83+Math.min(n,7)*.022;
     for(const track of [-1,1]){
      const k=side*100+n*4+track;
      if(n>5&&noise(130+k)<(n-4)*.045)continue;
      const z=line(x)+track*stride+(noise(282+k)-.5)*.18;
      const pitch=Math.atan2(grade(x,z+.44)-grade(x,z-.44),.88);
      const roll=Math.atan2(grade(x+.48,z)-grade(x-.48,z),.96);
      prop('block',x,z,grade(x,z)+.02,1.19,.14,.58+noise(414+k)*.21,
       noise(556+k)<.19?palette.cap:palette.rut,0,roll,-pitch);
     }
    }
   }
   const tall=hand*(point.halfWidth+2.25),short=-hand*(point.halfWidth+3.95);
   const tallZ=line(tall)+2.75,shortZ=line(short)-2.85;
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
   body(tall,tallZ,1.1,1.05);
   prop('stone',short,shortZ,shortBed+.40,1.4,.83,1.03,palette.stone,-.13);
   prop('stone',short+.20*hand,shortZ,shortBed+1.12,.98,.44,.87,palette.cap,.20);
   prop('block',short-1.67*hand,shortZ-.63,grade(short-1.67*hand,shortZ-.63)+.14,
    2.75,.42,.65,upright?palette.stone:0x665141,.46*hand,.05);
   body(short,shortZ,1.30,1.03);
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

function buildCurrentFlecks(tile){
 const flecks=[],shapes=[];
 for(const route of tile.weirRoutes){
  for(let d=route.spring+1;d<route.end-12;d+=2.7){
   const side=Math.sin(d*1.71+route.phase)*1.95;
   const p=weirPoint(route,d,side);
   if(Math.floor(p.x/tileSize+.5)!==tile.i||Math.floor(p.z/tileSize+.5)!==tile.j)continue;
   if(p.y<sandHeight(p.x,p.z)+.025)continue;
   const phase=Math.abs(Math.sin(d*2.41)*6)%1;
   flecks.push({x:p.x,z:p.z,y:p.y+.035,yaw:p.yaw,fall:route.fall,phase,width:.28+.45*phase});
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
  const x=p.x+Math.sin(p.yaw)*travel,z=p.z+Math.cos(p.yaw)*travel,y=p.y-p.fall*travel;
  const w=p.width*Math.sin(beat*Math.PI)**2;
  const dx=w*Math.cos(p.yaw),dz=-w*Math.sin(p.yaw);
  pos.setXYZ(i*3,x-dx,y,z-dz);pos.setXYZ(i*3+1,x+dx*.63,y,z+dz*.63);
  pos.setXYZ(i*3+2,x+dx*.27+Math.sin(p.yaw)*w*.31,y,z+dz*.27+Math.cos(p.yaw)*w*.31);
 });
 pos.needsUpdate=true;
}
