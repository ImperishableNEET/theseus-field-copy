'use strict';

const frontierDiscoveryForms={
 karst:{id:'limestone-window',radius:10,relief:3.6,shape:frontierLimestoneWindow},
 dune:{id:'wind-carved-keels',radius:11,relief:5,shape:frontierSandKeels},
 rainwood:{id:'upturned-root-plate',radius:11,relief:5,shape:frontierRootPlate},
 tundra:{id:'patterned-ground',radius:10,relief:2.5,shape:frontierStonePolygons},
 bog:{id:'pitcher-colony',radius:8,relief:2.2,shape:frontierPitchers},
 bamboo:{id:'bowed-bamboo',radius:10,relief:4,shape:frontierBambooBower},
 caldera:{id:'clinker-chimneys',radius:8,relief:5,shape:frontierClinkerChimneys},
 badland:{id:'ironstone-shelves',radius:8,relief:5,shape:frontierIronstoneShelves},
 steppe:{id:'windbreak-hurdles',radius:8,relief:2.4,shape:frontierWindbreakHurdles},
 meadow:{id:'raised-haystack',radius:7,relief:2.4,shape:frontierRaisedHaystack},
 tidal:{id:'tide-stakes',radius:7,relief:2.1,shape:frontierTideStakes},
 cirque:{id:'split-scree',radius:8,relief:5.2,shape:frontierSplitScree}
};

function buildFrontierDiscoveries(tile){
 const {i,j,root,site,weirRoutes}=tile,ox=i*tileSize,oz=j*tileSize;
 if(tileNoise(i,j,16000)>.71)return;
 const roadEnds=(record.throughRoads?.roads??[]).flatMap(road=>road.ends??[])
  .filter(end=>Math.max(Math.abs(end.x-ox),Math.abs(end.z-oz))<tileSize*.5+5);
 for(let attempt=0;attempt<12;attempt++){
  const salt=16031+attempt*31;
  const random=n=>tileNoise(i,j,salt+n);
  const x=ox+(random(0)-.5)*.75*tileSize,z=oz+(random(1)-.5)*.75*tileSize;
  const kind=groundBiome(x,z),form=frontierDiscoveryForms[kind];
  if(!form)continue;
  const creek=kind==='tidal'?frontierTidalCreek(x,z):null;
  if(creek&&(creek.distance<creek.width+2||creek.distance>creek.width+9))continue;
  const y=sandHeight(x,z),yaw=creek?creek.heading:random(2)*Math.PI*2,radius=form.radius;
  if(site&&Math.hypot(x-site.x,z-site.z)<radius+21)continue;
  const protectedPoint=(px,pz)=>lakeDistance(px,pz)<1.28||settlementReserve(px,pz)||
   districtReserve(weirRoutes,px,pz)||evaluationPathClearance(px,pz)||
   freightGroundWeight(px,pz)>.20||quarryBed(px,pz)||frontierSiteClearing(px,pz)||
   roadEnds.some(end=>(end.x-px)**2+(end.z-pz)**2<25);
  if(protectedPoint(x,z))continue;
  const needsDryGround=(kind==='steppe'||kind==='meadow')&&!legacyFoundation(x,z);
  if(needsDryGround&&!foundationDryAt(x,z,y,weirRoutes))continue;
  const rim=FieldPrims.ring(x,y,z,radius,radius,yaw);
  if(rim.some(([px,,pz])=>groundBiome(px,pz)!==kind||protectedPoint(px,pz)||
   Math.abs(sandHeight(px,pz)-y)>form.relief||needsDryGround&&!foundationDryAt(px,pz,sandHeight(px,pz),weirRoutes)))continue;

  const positions=[],colors=[],palette=new Map(),solids=[],motion=[];
  const c=Math.cos(yaw),s=Math.sin(yaw);
  function point(u,h,v){return [x+u*c+v*s,h,z-u*s+v*c]}
  function foot(u,v,inset=0){
   const [px,,pz]=point(u,0,v);
   return [px,sandHeight(px,pz)+inset,pz];
  }
  function emit(a,b,c,tint){
   let ink=palette.get(tint);
   if(!ink){ink=new THREE.Color(tint);palette.set(tint,ink)}
   for(const [px,py,pz] of [a,b,c]){
    // Keep the mesh local to its site, including in distant provinces.
    positions.push(px-x,py,pz-z);
    colors.push(ink.r,ink.g,ink.b);
   }
  }
  function solidAt(u,v,w,d,turn=0,horseJumpTop,passage=false){
   const [px,,pz]=point(u,0,v);
   solids.push({x:px,z:pz,w,d,yaw:yaw+turn,horseJumpTop,passage});
  }
  function flexible(base,height,gain,draw,hanging=false){
   const start=positions.length;
   draw();
   motion.push({start,end:positions.length,base,height,gain,hanging});
  }
  const height=form.shape({point,foot,emit,solidAt,flexible,y,yaw,random});
  // The body bounds include the running clearance used by canWalk.
  const blocksRoute=body=>{
   const edge=FieldPrims.ring(body.x,0,body.z,body.w*.74+.4,body.d*.74+.4,body.yaw,
    [Math.PI*.25,Math.PI*.75,Math.PI*1.25,Math.PI*1.75]);
   return protectedPoint(body.x,body.z)||edge.some(([x,,z])=>protectedPoint(x,z));
  };
  if(solids.some(body=>blocksRoute(body)||tile.bodies.some(existing=>{
   const reach=.5*(Math.hypot(body.w,body.d)+Math.hypot(existing.w,existing.d))+.58;
   return (body.x-existing.x)**2+(body.z-existing.z)**2<reach*reach;
  })))continue;
  for(const body of solids){
   const collider=solid(body.x,body.z,body.w,body.d,body.yaw,body.horseJumpTop);
   tile.bodies.push(body.passage?registerPassageBody(tile,collider):collider);
  }
  const geometry=new THREE.BufferGeometry();
  const attribute=new THREE.Float32BufferAttribute(positions,3);
  if(motion.length)attribute.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position',attribute);
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  if(motion.length)geometry.boundingSphere.radius+=1.3;
  const material=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name=form.id;
  mesh.userData.temporary=true;
  mesh.position.set(x,0,z);
  root.add(mesh);
  if(motion.length)tile.frontierDiscoveryMotion={x,z,attribute,rest:attribute.array.slice(),motion,next:0};
  (tile.frontierViews??=[]).unshift({x,z,height,kind,discovery:form.id});
  return;
 }
}

function tickFrontierDiscoveries(tile,p){
 const patch=tile.frontierDiscoveryMotion;
 if(!patch||elapsed<patch.next||(p.x-patch.x)**2+(p.z-patch.z)**2>78**2)return;
 patch.next=elapsed+.075;
 const wind=fieldWindAt(patch.x,patch.z),{attribute,rest}=patch;
 const gust=Math.min(1,(wind.speed+.8*wind.gust)/17);
 for(const {start,end,base,height,gain,hanging} of patch.motion){
  const sway=gain*(.11+.89*gust)*(.78+.22*Math.sin(elapsed*2.6+start*.007));
  for(let k=start;k<end;k+=3){
   const lift=THREE.MathUtils.clamp((rest[k+1]-base)/height*(hanging?-1:1),0,1);
   const shift=lift*lift*sway;
   attribute.array[k]=rest[k]+wind.x*shift;
   attribute.array[k+2]=rest[k+2]+wind.z*shift;
  }
 }
 attribute.needsUpdate=true;
}

function frontierClinkerChimneys({point,foot,emit,solidAt,random}){
 const palette=[0x48434a,0x6c5850,0x50474c,0x695e5b,0x39353c];
 const count=2+Math.floor(random(3)*3);
 let height=0;
 for(let i=0;i<count;i++){
  const u=(i-(count-1)/2)*2.4,v=(random(4+i)-.5)*3;
  const [x,y,z]=foot(u,v,-.27);
  const h=1.5+random(9+i)*2.65,r=.65+random(14+i)*.50;
  const lean=(random(19+i)-.5)*1.34,leanZ=(random(24+i)-.5)*.92;
  const yaw=random(29+i)*Math.PI;
  const lower=FieldPrims.ring(x,y,z,r*1.46,r*1.21,yaw);
  const belly=FieldPrims.ring(x+lean*.4,y+h*.34,z+leanZ*.4,r,r*.82,yaw);
  const rim=FieldPrims.ring(x+lean,y+h,z+leanZ,r*.69,r*.57,yaw);
  const throat=FieldPrims.ring(x+lean,y+h-.16,z+leanZ,r*.46,r*.38,yaw);
  FieldPrims.band(emit,lower,belly,palette);
  FieldPrims.band(emit,belly,rim,palette);
  FieldPrims.band(emit,rim,throat,0x736259);
  FieldPrims.fan(emit,throat,[x+lean,y+h*.44,z+leanZ],0x302d31);
  solidAt(u,v,r*1.45,r*1.28);
  height=Math.max(height,h);
 }
 return height;
}

function frontierIronstoneShelves({foot,emit,solidAt,yaw,random}){
 const color=random(3)<.5?[0xa35237,0x844839,0xb9714a,0x704137]:[0xb66645,0x8d503e,0xc48654,0x755149];
 const count=2+Math.floor(random(4)*3);
 for(let i=0;i<count;i++){
  const u=(i-(count-1)/2)*2.9,v=(random(8+i)-.5)*4;
  const [x,y,z]=foot(u,v,-.42);
  const h=1.8+random(13+i)*2.45,cap=1.15+random(18+i)*.83;
  FieldPrims.profile(emit,{x,y,z,width:cap,depth:cap*.69,height:h,yaw:yaw+.18+(random(23+i)-.5)*.4,
   tiers:[[0,.54],[.51,.42],[.77,.31],[.83,.87],[.94,1],[1,.78]],palette:color,
   bands:[color,0x82503f,color,0x523d3c,0x62483b],top:0x8d6250,tilt:(random(28+i)-.5)*.24,
   lean:(random(33+i)-.5)*.8});
  solidAt(u,v,cap*1.06,cap*.92);
 }
 return 4;
}

function frontierWindbreakHurdles({point,foot,emit,solidAt,flexible,random}){
 const count=2+Math.floor(random(3)*3),cloth=random(4)<.52?[0xbd8054,0xa36c4b]:[0xb9ad77,0x8f865e];
 const curve=(random(5)-.5)*.16;
 for(let i=0;i<count;i++){
  const u=(i-(count-1)/2)*2.7,v=u*u*curve*.22;
  const a=foot(u-1.1,v,-.16),b=foot(u+1.1,v,-.16);
  const h=horseReadableObstacleHeight(.84+random(8+i)*.54);
  for(const [j,at] of [a,b].entries()){
   const top=point(u+(j?1:-1)*(1.03+random(15+i)*.16),at[1]+h+.16,v+.08);
   FieldPrims.sweptStem(emit,[{at,radius:.092},{at:top,radius:.058}],[0x69563c,0x8f744f]);
  }
  const sections=[0,1,2,3,4].map(j=>{
   const t=j/4,x=u-1.1+2.2*t,y=a[1]+(b[1]-a[1])*t+h-Math.sin(t*Math.PI)*.16;
   const drop=.31+random(21+i*5+j)*.25;
   return [point(x,y,v),point(x,y-drop,v+.05+random(41+i*5+j)*.11)];
  });
  const top=Math.min(a[1],b[1])+h-.18;
  flexible(top,.47,.22,()=>FieldPrims.ribbon(emit,sections,cloth),true);
  solidAt(u,v,2.25,.24,0,Math.max(a[1],b[1])+h+.16);
 }
 return 1.65;
}

function frontierRaisedHaystack({foot,emit,solidAt,yaw,random}){
 const count=random(3)>.68?2:1;
 for(let i=0;i<count;i++){
  const u=(i-(count-1)/2)*4.6,v=(random(4+i)-.5)*1.22;
  const [x,y,z]=foot(u,v,.35);
  const r=1.05+random(7+i)*.48,h=1.75+random(10+i)*1.24;
  const layers=random(13+i)>.56?[0x9c804a,0xc4a45d,0xb19750]:[0xb89960,0xe0ba70,0xa68755];
  for(const a of [-1,1])for(const b of [-1,1]){
   const at=foot(u+a*r*.60,v+b*r*.56,-.2);
   FieldPrims.sweptStem(emit,[{at,radius:.145},{at:[at[0],y+.22,at[2]],radius:.115}],0x63543c,4);
  }
  FieldPrims.profile(emit,{x,y,z,width:r,depth:r*.84,height:h,yaw:yaw+random(16+i)*.46,
   tiers:[[0,.78],[.16,1],[.56,.92],[.66,.74],[.92,.32],[1,.13]],palette:layers,
   bands:[0x695437,layers,0x8f7241,layers,layers],top:0xdec084,lean:(random(19+i)-.5)*.53});
  solidAt(u,v,r*1.82,r*1.49);
 }
 return 3.5;
}

function frontierTideStakes({point,foot,emit,solidAt,flexible,random}){
 const count=3+Math.floor(random(3)*3),rope=[0x89795c,0xb7a476,0x7f7156];
 const side=random(4)<.5?-1:1;
 for(let i=0;i<count;i++){
  const u=(i-(count-1)/2)*2.13,v=side*(i*.29+(random(6+i)-.5)*.72);
  const at=foot(u,v,-.26),h=1.25+random(13+i)*1.15;
  const top=point(u+(random(20+i)-.5)*.39,at[1]+h,v+side*.24);
  FieldPrims.sweptStem(emit,[{at,radius:.115},{at:top,radius:.069}], [0x594e3e,0x827356,0x6b5d46],4);
  if(random(27+i)>.26)flexible(top[1],.65,.31,()=>{
   const strip=[0,1,2,3].map(j=>{
    const y=top[1]-j*(.12+random(34+i)*.08),x=u+j*.035;
    return [point(x-.025,y,v+.18),point(x+.10-j*.02,y,v+.23+j*.025)];
   });
   FieldPrims.ribbon(emit,strip,rope);
  },true);
  solidAt(u,v,.22,.22);
 }
 return 2.6;
}

function frontierSplitScree({foot,emit,solidAt,yaw,random}){
 const strata=[0x657078,0x445159,0x859098,0x626b76];
 const tilt=.28+random(4)*.35;
 for(let i=0;i<6;i++){
  const u=(i-2.5)*1.68,v=(random(6+i)-.5)*4;
  const [x,y,z]=foot(u,v,-.45);
  const width=.48+random(13+i)*.39,h=1.2+random(20+i)*2.21;
  FieldPrims.profile(emit,{x,y,z,width,depth:width*(.65+random(27+i)*.58),height:h,
   yaw:yaw+(random(34+i)-.5)*.48,angles:[0,1.61,3.12,4.84],
   tiers:[[0,1.23],[.39,1],[.72,.83],[1,.38]],palette:strata,
   bands:[strata,0x536069,strata],top:0xa5a6a1,tilt,lean:tilt*h});
  solidAt(u,v,width*1.24,width*1.22);
 }
 return 3.7;
}

function frontierLimestoneWindow({point,foot,emit,solidAt,y,random}){
 const pale=[0xc5bc9e,0xd7cbb2,0xaaa798,0x9b958a,0xb0a992,0xe1d4b7];
 const fracture=[0x8d8678,0xb6ad91,0xa69d88,0xc6b99e];
 const skew=(random(3)-.5)*1.4;
 // Two independent footings leave the space below the lintel traversable.
 const ribs=[[-6,-.6,1.65,1.55],[-5.7,1.6,1.55,1.39],[-4.9,3.7,1.34,1.16],
  [-3.4,5.7,1.11,1.21],[-1.1,6.7,.99,1.27],[1.5,6.4,.82,1.00],
  [3.7,5.2,1.03,1.12],[5,3.1,1.23,1.19],[5.35,1.2,1.61,1.32],[5.75,-.6,1.71,1.51]];
 let last;
 for(const [index,[u,h,r,d]] of ribs.entries()){
  const previous=ribs[Math.max(index-1,0)],next=ribs[Math.min(index+1,ribs.length-1)];
  const du=next[0]-previous[0],dh=next[1]-previous[1],length=Math.hypot(du,dh);
  const base=h<0?foot(u,0,-.75)[1]:y+h;
  const edge=[0,.86,2.05,3.19,4.29,5.45].map((angle,k)=>{
   const radius=r*(.90+.17*Math.sin(index*2.7+k*1.3));
   return point(u+Math.cos(angle)*radius*dh/length,base-Math.cos(angle)*radius*du/length,
    Math.sin(angle)*d+skew*h/7);
  });
  if(last)FieldPrims.band(emit,last,edge,index===2||index===8?fracture:pale);
  last=edge;
 }
 solidAt(-5.55,0,3.1,2.65,.19,undefined,true);
 solidAt(5.28,0,3.2,2.62,-.12,undefined,true);
 return 5.1;
}

function frontierSandKeels({point,foot,emit,solidAt,random}){
 const gravel=[0xad7c4e,0xa47754,0xb88657,0xb48050,0xc29866,0x996e53];
 const crust=[0xdfba82,0xe3c492,0xcea574,0xbe9264,0xd3ab76,0xe7c89d];
 const r=random(3);
 for(const [u,v,length,height] of [[-.6,-3.35,8.5+r,3.8+r*1.6],[1.7,3.75,6.2,2.7+r]]){
  const outline=[[-.52,-.11],[-.39,-.95],[-.2,-1],[.21,-.52],[.53,-.12],[.28,.37],[-.26,.86]];
  let lower=outline.map(([a,b])=>foot(u+a*length,v+b*1.9,-.33));
  for(const [k,[h,along,wide]] of [[.34,.96,.83],[.43,.97,.94],[.48,.93,.75],[.75,.85,.56],[.91,.73,.22]].entries()){
   const upper=outline.map(([a,b],m)=>{
    const px=u+a*length*along-h*1.25,pz=v+b*1.9*wide+h*.39;
    return point(px,foot(px,pz)[1]+height*(h+.043*Math.sin(m*1.5+k*.1)-a*.23),pz);
   });
   FieldPrims.band(emit,lower,upper,k===1?gravel:crust);
   lower=upper;
  }
  FieldPrims.fan(emit,lower,point(u-1.9,foot(u-1.9,v)[1]+height,v+.42),crust);
  solidAt(u-length*.25,v-.17,length*.43,3.12,-.03);
  solidAt(u+length*.10,v-.11,length*.39,1.92,.09);
 }
 return 3.35;
}

function frontierRootPlate({point,foot,emit,solidAt,random}){
 const bark=[0x604538,0x684c36,0x493a2f,0x6e5740,0x3d372c,0x544432];
 const soil=[0x544938,0x6e5742,0x62533d,0x503d32,0x7d6246,0x62533b];
 const grain=[0xb99765,0xcea974,0x94744b,0xb48d5f,0xad835a,0x82694a];
 const base=foot(-2,0)[1],h=4.8+random(3)*.7;
 const trunk=[[-2,base+1.27,0],[-.4,foot(-.4,0)[1]+1.12,0],
  [3.4,foot(3.4,-.2)[1]+.63,-.2],[7,foot(7,-.9)[1]+.49,-.9]];
 const disc=[.02,.70,1.37,2.07,2.79,3.56,4.39,5.19,5.77];
 let last;
 for(const [i,[u,py,v]] of trunk.entries()){
  const width=1.18-i*.12;
  const edge=disc.map((angle,k)=>point(u+.12*Math.sin(k*2.5),py+Math.cos(angle)*width,v+Math.sin(angle)*width));
  if(last)FieldPrims.band(emit,last,edge,bark);
  last=edge;
 }
 const tip=trunk.at(-1);
 FieldPrims.fan(emit,last,point(tip[0]-.24,tip[1],tip[2]),grain);
 const rim=disc.map((angle,k)=>{
  const reach=1+.23*Math.sin(k*3.8);
  return [-2.9+.55*Math.sin(angle)+.28*Math.sin(k*2.4),
   Math.max(base-.35,base+h*.48+Math.cos(angle)*h*.51*reach),Math.sin(angle)*3.4*reach];
 });
 const face=rim.map(([u,py,v])=>point(u,py,v));
 const back=rim.map(([u,py,v])=>point(u+.74,py-.12,v*.94));
 FieldPrims.band(emit,face,back,soil);
 FieldPrims.fan(emit,face,point(-3.58,base+h*.44,0),soil);
 FieldPrims.fan(emit,back,point(-1.7,base+h*.45,0),bark);
 for(const [i,[u,py,v]] of rim.entries()){
  if(py<base+.3)continue;
  const endV=v*(1.19+random(4+i)*.22),endY=py+.12+.56*Math.sin(i*2.4);
  const branch=[point(-2.43,base+h*.49,v*.14),point(u,py,v),point(u-.28,endY,endV)];
  frontierDiscoveryTube(emit,branch,[.32,.21,.018],i%3===0?bark:grain);
 }
 solidAt(-2.6,0,1.75,5.15);
 solidAt(.6,-.03,4.66,2.04);
 solidAt(3.95,-.30,2.15,1.82,.13);
 solidAt(6.04,-.72,2.12,1.62,.19,Math.max(trunk[2][1]+.94,trunk[3][1]+.82));
 return 2.9;
}

function frontierStonePolygons({point,foot,emit,solidAt,yaw,random}){
 const faces=[0x727a78,0x8a9391,0x989e93,0x636d70,0xa3a096,0xb2b09e];
 const lichen=[0xb3ae82,0xd3c689,0xa8ad86,0xc1c099,0x909c83];
 const cells=[[-2.9,-1.4,3.45],[3,-1.15,3.04],[.55,3.08,2.65]];
 for(const [u,v,radius] of cells)for(let side=0;side<6;side++){
  const a=(side+.15)*Math.PI/3,b=(side+1.15)*Math.PI/3;
  for(let stone=0;stone<3;stone++){
   const t=(stone+.45)/3;
   const px=u+radius*(Math.cos(a)*(1-t)+Math.cos(b)*t);
   const pz=v+radius*(Math.sin(a)*(1-t)+Math.sin(b)*t);
   const [x,y,z]=foot(px,pz,-.05),n=random(5+side*3+stone);
   FieldPrims.profile(emit,{x,y,z,width:.29+n*.27,depth:.21+n*.16,height:.18+n*.29,
    yaw:yaw+a,tiers:[[0,1],[.68,.84],[1,.37]],palette:faces,top:n>.39?lichen:faces});
  }
 }
 const [x,y,z]=foot(-4.35,1.85,-.36);
 const h=2.4+random(4)*1.4;
 FieldPrims.profile(emit,{x,y,z,width:1.24,depth:1.02,height:h,yaw:yaw+.23,
  lean:1.33,drift:.16,tilt:.39,tiers:[[0,1],[.19,1.05],[.68,1.31],[1,.48]],palette:faces,top:lichen});
 solidAt(-3.9,1.85,2.52,1.91);
 return 1.5;
}

function frontierPitchers({point,foot,emit,flexible,yaw,random}){
 const green=[0x718140,0x909b4f,0x738043,0x5b693b,0x819349,0xb2a16a];
 const red=[0x9b5453,0xc87868,0xbb685e,0x954b4e,0xaa6450,0xd78e71];
 const throat=[0x4c3439,0x53363a,0x704249,0x543d3d];
 for(let i=0;i<13;i++){
  const n=random(8+i),a=i*2.39996;
  const reach=Math.sqrt(i)*1.45,pu=reach*Math.cos(a),pv=reach*.81*Math.sin(a);
  const [x,y,z]=foot(pu,pv,-.07),h=.72+1.35*n+(i<3?.44:0),width=.13+h*.18;
  flexible(y,h,.13+n*.18,()=>{
   const mouth=point(pu+h*.25,y+h,pv);
   const angles=[0,Math.PI/3,2*Math.PI/3,Math.PI,4*Math.PI/3,5*Math.PI/3];
   let lower;
   for(const [k,[at,scale]] of [[0,.32],[.24,.67],[.59,.72],[.84,.60],[.96,1],[1,.94]].entries()){
    const face=FieldPrims.ring(...point(pu+h*.25*at*at,y+h*at,pv),width*scale,width*scale*.77,yaw+a,angles,.35);
    if(lower)FieldPrims.band(emit,lower,face,k<4?green:red);
    lower=face;
   }
   const inner=FieldPrims.ring(...point(pu+h*.24,y+h*.97,pv),width*.71,width*.55,yaw+a,angles,.35);
   FieldPrims.band(emit,lower,inner,red);
   FieldPrims.fan(emit,inner,[mouth[0],mouth[1]-h*.21,mouth[2]],throat);
   const lip=point(pu+h*.46,y+h*.98,pv),cap=point(pu+h*.19,y+h*1.32,pv);
   const left=point(pu+h*.31,y+h*1.20,pv-width*.94),right=point(pu+h*.29,y+h*1.20,pv+width*.94);
   const crown=point(pu+h*.21,y+h*1.25,pv+width*.15);
   emit(lip,left,crown,red[0]);emit(left,cap,crown,red[2]);
   emit(cap,right,crown,red[4]);emit(right,lip,crown,red[5]);
   for(let k=0;k<3;k++)FieldPrims.blade(emit,x,y,z,a+k*2.09,h*.55,width*.27,1.2,green[k]);
  });
 }
 return 1.35;
}

function frontierBambooBower({point,foot,emit,solidAt,flexible,random}){
 const stalk=[0x638946,0x8da554,0xb0ae66,0x60733e,0x97a55b];
 const joints=[0x435e38,0x708c4e,0x596c3e,0x8e9a56];
 const leaves=[0x728746,0x9eac56,0x879f4c,0xb3b267,0x5c7941];
 for(const side of [-1,1]){
  for(let i=0;i<5;i++){
   const n=random(i+7+side*2),baseU=side*(4.1+n),v=(i-2)*.89;
   const base=foot(baseU,v,-.2)[1],h=5.65+.42*i+1.08*n;
   solidAt(baseU,v,.46,.44);
   const stem=t=>point(baseU-side*t*t*(5.8+n),base+h*Math.sin(t*1.80),v+(t*t)*(n-.49)*3.1);
   flexible(base,h,.48+.29*n,()=>{
    let last;
    const segments=14;
    for(let k=0;k<=segments;k++){
     const t=k/segments,center=stem(t),joint=k%3===1;
     const radius=(.11+n*.073)*(1-.70*t)*(joint?1.24:1);
     const edge=frontierDiscoveryTubeEdge(center,stem(Math.min(1,t+.028)),stem(Math.max(0,t-.028)),radius);
     if(last)FieldPrims.band(emit,last,edge,joint?joints:stalk);
     last=edge;
     if(k<8||k%2!==0)continue;
     for(let branch=0;branch<3;branch++){
      const [px,py,pz]=center;
      const len=.71+n*.43+branch*.2;
      const angle=i*1.85+branch*2.08+t*3;
      const ax=Math.cos(angle),az=Math.sin(angle);
      const end=[px+ax*len,py-.19-branch*.09,pz+az*len];
      const vein=[px+ax*len*.56,py-.06,pz+az*len*.56];
      const width=.12+branch*.04;
      emit(center,[vein[0]-az*width,vein[1],vein[2]+ax*width],vein,leaves[branch]);
      emit(center,vein,[vein[0]+az*width,vein[1]-.06,vein[2]-ax*width],leaves[branch+1]);
      emit(vein,end,[vein[0]-az*width,vein[1],vein[2]+ax*width],leaves[branch]);
      emit(vein,[vein[0]+az*width,vein[1]-.06,vein[2]-ax*width],end,leaves[branch+1]);
     }
    }
   });
  }
 }
 return 4.2;
}

function frontierDiscoveryTubeEdge(center,next,previous,radius){
 const along=new THREE.Vector3(...next).sub(new THREE.Vector3(...previous)).normalize();
 const axis=Math.abs(along.z)>.94?new THREE.Vector3(0,1,0):new THREE.Vector3(0,0,1);
 const across=new THREE.Vector3().crossVectors(along,axis).normalize();
 const upright=new THREE.Vector3().crossVectors(across,along);
 return [0,1.26,2.51,3.77,5.03].map(angle=>new THREE.Vector3(...center)
  .addScaledVector(across,radius*Math.cos(angle)).addScaledVector(upright,radius*Math.sin(angle)).toArray());
}

function frontierDiscoveryTube(emit,path,radii,palette){
 let last;
 for(const [i,center] of path.entries()){
  const edge=frontierDiscoveryTubeEdge(center,path[Math.min(i+1,path.length-1)],path[Math.max(i-1,0)],radii[i]);
  if(last)FieldPrims.band(emit,last,edge,palette);
  last=edge;
 }
}
