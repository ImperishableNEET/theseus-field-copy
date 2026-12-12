// A few pieces of field equipment recur where the country can use them. The
// grade chooses their layout. None of the stations owns a whole tile or road.
function frontierSiteAt(x,z){
 const i=Math.floor(x/tileSize+.5),j=Math.floor(z/tileSize+.5);
 const s=loadedTiles.get(i+','+j)?.frontierSite;
 return s&&Math.abs(x-s.x)<15&&Math.abs(z-s.z)<15?s:null;
}
function frontierSiteClearing(x,z){
 const s=frontierSiteAt(x,z);
 if(!s)return false;
 const dx=x-s.x,dz=z-s.z,u=dx*s.cos-dz*s.sin,v=dx*s.sin+dz*s.cos;
 if(Math.abs(u)<6.6&&Math.abs(v)<8.4)return true;
 return !!s.bridge&&Math.abs(v+s.bridge.half)<.9&&u*s.bridge.parkSide>0&&Math.abs(u)<s.bridge.half*2+.8;
}
function frontierSitePoint(s,u,v){
 return {x:s.x+u*s.cos+v*s.sin,z:s.z-u*s.sin+v*s.cos};
}
function frontierSiteGround(s,u,v){
 const p=frontierSitePoint(s,u,v);
 return sandHeight(p.x,p.z);
}
function frontierSitePlan(t){
 const {i,j}=t;
 if(tileNoise(i,j,2431)>.53)return null;
 const spin=tileNoise(i,j,2432)*Math.PI*2;
 const windSide=tileNoise(i,j,2433)<.5?-1:1;
 const sluiceSide=tileNoise(i,j,2434)<.5?-1:1;
 const twoWorks=tileNoise(i,j,2435)<.66;
 let best=null,bestScore=-Infinity;
 for(let k=0;k<10;k++){
  const bearing=spin+k*Math.PI*.763932;
  const radius=24+tileNoise(i,j,2440+k)*10;
  let x=i*tileSize+radius*Math.cos(bearing),z=j*tileSize+radius*Math.sin(bearing);
  const biome=groundBiome(x,z);
  if(biome!=='needle'&&biome!=='tidal'&&biome!=='canopy')continue;
  const field=frontierLand(x,z);
  let angle=bearing;
  if(biome==='tidal'&&typeof frontierTidalCreek==='function'){
   const creek=frontierTidalCreek(x,z);
   if(creek&&creek.distance<8){
    angle=creek.heading+Math.PI*.5;
    // The distance field is unsigned. Probe both normals before moving the footing.
    const dx=Math.sin(angle)*creek.distance,dz=Math.cos(angle)*creek.distance;
    const left=frontierTidalCreek(x-dx,z-dz),right=frontierTidalCreek(x+dx,z+dz);
    if(left?.distance<right?.distance){x-=dx;z-=dz}
    else if(right){x+=dx;z+=dz}
    if(windSide<0)angle+=Math.PI;
   }
  }
  if(Math.abs(x-i*tileSize)>33||Math.abs(z-j*tileSize)>33||groundBiome(x,z)!==biome)continue;
  const pool=frontierPoolAt(x,z);
  if(pool&&Math.hypot(x-pool.x,z-pool.z)<25)continue;
  if(t.site&&Math.hypot(x-t.site.x,z-t.site.z)<25||aqueductReserve(t,x,z,9.5))continue;
  if(lakeDistance(x,z)<2||freightGroundWeight(x,z)>.15||quarryBed(x,z)||districtReserve(t.weirRoutes,x,z))continue;
  const wind=biome==='needle'||frontierWeight(field,'needle')>.32&&frontierTerrainHeight(x,z,field.primary)>.55;
  const wetSeam=frontierWeight(field,'tidal')>.31;
  const s={x,z,biome,angle,cos:Math.cos(angle),sin:Math.sin(angle),wind,windSide,sluiceSide:wind?windSide:sluiceSide,
   phase:tileNoise(i,j,2460)*Math.PI*2,period:5.5+tileNoise(i,j,2461)*4.4};
  let bridge=null;
  for(const half of [3.2,4.6,5.8,6.4]){
   const nearY=frontierSiteGround(s,0,-half),farY=frontierSiteGround(s,0,half);
   const near=frontierSiteGround(s,0,-half-1.3),far=frontierSiteGround(s,0,half+1.3);
   if(Math.abs(nearY-farY)>1.5||Math.abs(near-nearY)>.63||Math.abs(far-farY)>.63)continue;
   const lift=biome==='tidal'?Math.max(.13,.25-Math.min(nearY,farY)):.115;
   if(lift>.44)continue;
   const middle=[-.5,0,.5].map(v=>frontierSiteGround(s,0,v*half));
   if(middle.some((y,n)=>y>nearY+(farY-nearY)*(n+1)/4+.06))continue;
   const dip=(nearY+farY)/2-middle[1];
   if(dip<(biome==='tidal'?.22:.37))continue;
   // The stowed timber needs open room on its bank. Let the lay of the bank
   // choose which way the pivot opens rather than letting it bury itself.
   const bankSpace=side=>Math.max(...[.25,.55,.85].map(v=>frontierSiteGround(s,half*2*side*v,-half)))-nearY;
   const left=bankSpace(-1),right=bankSpace(1);
   const parkSide=wind&&half<5.15?windSide:left<right?-1:1;
   if((parkSide<0?left:right)>lift+.2)continue;
   bridge={half,nearY,farY,parkSide,dip,lift};
   break;
  }
  s.bridge=bridge&&(!wind||twoWorks)?bridge:null;
  s.sluice=(!wind||wetSeam)&&(!s.bridge||twoWorks);
  if(s.sluice){
   const v=5.4;
   const near=frontierSiteGround(s,s.sluiceSide*3.6,-v),far=frontierSiteGround(s,s.sluiceSide*3.6,v);
   s.sluiceDirection=near>=far?1:-1;
   if(Math.abs(near-far)>2.2||wind&&Math.abs(near-far)<.14)s.sluice=false;
  }
  if(!(s.wind||s.bridge||s.sluice))continue;
  const score=(s.bridge?3+Math.min(s.bridge.dip,1):0)+(s.sluice?.5:0)+tileNoise(i,j,2480+k)*.72;
  if(score>bestScore){best=s;bestScore=score}
 }
 return best;
}
function frontierSiteControl(t,s,u,v,label,activate,r=1.9){
 const p=frontierSitePoint(s,u,v);
 target(p.x,p.z,label,activate,r);
 (t.controls??=[]).push(targets.at(-1));
}
function frontierSiteRemember(s,key,value){
 const sites=record.frontierSites??={};
 (sites[s.id]??={})[key]=value;
 saveBasin();
}
function buildFrontierSites(t){
 const s=frontierSitePlan(t);
 if(!s)return;
 t.frontierSite=s;
 s.id='crossing/'+t.i+'/'+t.j;
 s.root=group(s.x,0,s.z,t.root);
 s.root.rotation.y=s.angle;
 const saved=record.frontierSites?.[s.id];
 if(s.wind)buildFrontierWind(t,s);
 if(s.bridge)buildFrontierPlank(t,s,!!saved?.plank);
 if(s.sluice)buildFrontierDrain(t,s,!!saved?.drain);
}
function frontierSiteBody(t,s,u,v,w,d,horseJumpTop,passage=false){
 const p=frontierSitePoint(s,u,v);
 const body=solid(p.x,p.z,w,d,s.angle,horseJumpTop);
 t.bodies.push(passage?registerPassageBody(t,body):body);
}
const frontierMasonryOutline=[.12,1.08,2.2,3.22,4.25,5.4];
const frontierMasonry={
 needle:[0x9b826e,0xb29a81,0x79635e,0x8b7366,0xa18a75,0xc2a88c],
 tidal:[0x766e62,0x938c77,0x696355,0x807866,0x928570,0xa59a82],
 canopy:[0x989379,0xafaa8e,0x737865,0x8a8d75,0xaaa187,0xc2b89b]
};
function frontierStoneBatch(parent,draw){
 const positions=[],colors=[],inks=new Map();
 draw((a,b,c,tint)=>{
  let ink=inks.get(tint);
  if(!ink){ink=new THREE.Color(tint);inks.set(tint,ink)}
  positions.push(...a,...b,...c);
  for(let i=0;i<3;i++)colors.push(ink.r,ink.g,ink.b);
 });
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
 const key='frontier masonry';
 if(!materials.has(key))materials.set(key,new THREE.MeshBasicMaterial({vertexColors:true}));
 const stone=new THREE.Mesh(geometry,materials.get(key));
 stone.userData.terrainGeometry=true;
 parent.add(stone);
}
function frontierMasonryBlock(emit,palette,x,y,z,width,depth,height,wear){
 const chip=.84+wear*.12;
 FieldPrims.profile(emit,{x,y,z,width,depth,height,yaw:(wear-.5)*.24,
  angles:frontierMasonryOutline,tiers:[[-.16,chip],[.09,1],[.79,.95],[1,chip]],
  lean:(wear-.5)*.14,tilt:(wear-.5)*.16,palette,top:palette[5]});
}
function buildFrontierWind(t,s){
 s.windRags=[];
 for(const v of [-4.65,4.45]){
  const u=s.windSide*1.75,y=frontierSiteGround(s,u,v);
  box(u,y+.93,v,.12,1.98,.14,0x605347,s.root);
  const rag=group(u,y+1.83,v,s.root);
  const hem=box(s.windSide*.43,-.08,0,.89,.23,.036,0xce9c59,rag);
  box(s.windSide*.68,-.08,.007,.15,.23,.04,0x9f6547,rag);
  box(s.windSide*.91,-.09,0,.14,.14,.038,0xc29a66,rag);
  s.windRags.push({rag,hem});
 }
 // Two stacked windbreaks leave a continuous lee behind their open ends.
 const u=-s.windSide*3.8;
 const palette=frontierMasonry[s.biome]??frontierMasonry.needle;
 frontierStoneBatch(s.root,emit=>{
  for(const [side,v] of [-2.7,2.7].entries()){
   for(let j=0;j<4;j++){
    const z=v+(j-1.5)*1.17,y=frontierSiteGround(s,u,z);
    const wear=tileNoise(t.i,t.j,2500+side*8+j);
    frontierMasonryBlock(emit,palette,u,y-.05,z,.34,.64,.73+wear*.08,wear);
    frontierMasonryBlock(emit,palette,u-.04,y+.58,z+.09,.29,.47,.22+wear*.36,1-wear);
    frontierSiteBody(t,s,u,z+.045,.77,1.16,y+.80+wear*.36,true);
   }
  }
 });
 s.dust=[];
 for(let n=0;n<6;n++)s.dust.push(box(0,-50,0,.57+n*.045,.017,.076,n%2?0xe0c58c:0xd2b17e,s.root));
}
function buildFrontierPlank(t,s,open){
 const b=s.bridge,{half,nearY,farY,lift}=b;
 const pivot=group(0,nearY+lift,-half,s.root);
 const deck=group(0,0,0,pivot);
 const timber=s.biome==='canopy'?0x8e7d62:0x967954;
 for(const u of [-.38,0,.38])box(u,-.06,half,.35,.14,half*2,timber,deck);
 for(const v of [.44,half,half*2-.44])box(0,-.15,v,1.24,.14,.24,0x564738,deck);
 for(const u of [-.73,.73]){
  addFieldRimePost(box(u,nearY+.28,-half-.27,.18,.6,.24,0x6a5d50,s.root));
  addFieldRimePost(box(u,farY+.25,half,.18,.53,.28,0x6a5d50,s.root));
 }
 const wrench=group(-b.parkSide*.77,nearY+.53,-half-.23,s.root);
 box(0,0,0,.1,.78,.1,0x4c463a,wrench);
 box(0,.41,0,.33,.11,.15,0xc99859,wrench);
 b.pivot=pivot;b.deck=deck;b.wrench=wrench;b.open=open;b.pose=open?1:0;
 poseFrontierPlank(b,b.pose);
 frontierSiteControl(t,s,-b.parkSide*.71,-half-.9,()=>{
  if(Math.abs(b.pose-Number(b.open))>.02)return '';
  return b.open?'E · Swing plank back':'E · Swing plank across';
 },()=>{
  const p=hero.position,dx=p.x-s.x,dz=p.z-s.z;
  const u=dx*s.cos-dz*s.sin,v=dx*s.sin+dz*s.cos;
  if(Math.abs(u)<.64&&v>-half+.16&&v<half)return;
  b.open=!b.open;
  frontierSiteRemember(s,'plank',b.open);
  if(audio)playFoley('chain',audio.currentTime,120,.11);
 },1.43);
}
function poseFrontierPlank(b,pose){
 const rise=b.farY-b.nearY;
 const ease=pose*pose*(3-2*pose);
 b.pivot.rotation.y=b.parkSide*(1-ease)*Math.PI*.5;
 b.deck.rotation.x=-Math.atan2(rise,b.half*2)*ease-.092*Math.sin(ease*Math.PI);
 b.wrench.rotation.z=b.parkSide*(ease-.5)*.83;
}
function frontierSiteOnPlank(s,u,v){
 const b=s.bridge;
 return b?.pose>=.98&&Math.abs(u)<.54&&Math.abs(v)<b.half;
}
function frontierSiteDry(x,z){
 const s=frontierSiteAt(x,z);
 if(!s?.bridge)return false;
 const dx=x-s.x,dz=z-s.z;
 return frontierSiteOnPlank(s,dx*s.cos-dz*s.sin,dx*s.sin+dz*s.cos);
}
function frontierSiteWet(x,z){
 const s=frontierSiteAt(x,z);
 if(!s?.drain||s.drain.level<.3)return false;
 const dx=x-s.x,dz=z-s.z,u=dx*s.cos-dz*s.sin,v=dx*s.sin+dz*s.cos;
 return Math.abs(v)<5.10&&Math.abs(u-frontierDrainCenter(s,v))<.92;
}
function frontierSiteFloor(x,z,ground){
 const s=frontierSiteAt(x,z);
 if(!s?.bridge)return ground;
 const dx=x-s.x,dz=z-s.z,u=dx*s.cos-dz*s.sin,v=dx*s.sin+dz*s.cos;
 if(!frontierSiteOnPlank(s,u,v))return ground;
 const {nearY,farY,half,lift}=s.bridge,edge=blendAt(half-Math.abs(v),0,.48);
 return ground+Math.max(0,nearY+(farY-nearY)*(v+half)/(half*2)+lift+.012-ground)*edge;
}
function frontierDrainCenter(s,v){
 return s.sluiceSide*(3.55+.44*Math.sin(v*.47+s.phase));
}
function buildFrontierDrain(t,s,open){
 const end=-5.4*s.sluiceDirection,u=frontierDrainCenter(s,end);
 const y=frontierSiteGround(s,u,end),entry=group(u,y,end,s.root);
 const gate=group(0,0,0,entry);
 const palette=frontierMasonry[s.biome]??frontierMasonry.tidal;
 frontierStoneBatch(entry,emit=>{
  for(const side of [-1,1]){
   const wear=tileNoise(t.i,t.j,2520+side);
   frontierMasonryBlock(emit,palette,side*1.24,-.04,0,.19,.57,.66,wear);
  }
 });
 for(const side of [-1,1]){
  box(side*.89,.51,0,.12,1.15,.15,0x574f42,entry);
  frontierSiteBody(t,s,u+side*1.24,end,.42,.60,y+.62);
 }
 const rail=box(0,1.12,0,2.05,.14,.21,0x6a5640,entry);
 // The stop board lifts inside the frame. The fixed rail is the clearance height.
 frontierSiteBody(t,s,u,end,rail.scale.x,rail.scale.z,y+rail.position.y+rail.scale.y/2);
 for(let n=-3;n<=3;n++)box(n*.24,.25,0,.21,.55,.10,0x7b6a51,gate);
 box(0,.52,0,1.68,.12,.16,0xa48760,gate);
 const rim=group(s.sluiceSide*.96,.97,.18,entry);
 box(0,.02,0,.65,.087,.11,0x684c37,rim);
 box(.29,.10,.05,.10,.19,.10,0xc69b63,rim);
 // A shallow sheet of backed-up runoff follows the bed downstream rather
 // than stamping a horizontal blue rectangle through a hillside.
 const geometry=new THREE.BufferGeometry(),positions=[],indices=[];
 for(let n=0;n<=14;n++){
  const v=-5.1+n*10.2/14,center=frontierDrainCenter(s,v);
  const width=1.20*(.80+.20*Math.sin(n*.37+s.phase)**2);
  for(const side of [-1,0,1]){
   const x=center+side*width;
   positions.push(x,frontierSiteGround(s,x,v)+(side?.026:.071),v);
  }
  if(n)for(let col=0;col<2;col++){
   const corner=(n-1)*3+col;
   indices.push(corner,corner+3,corner+1,corner+1,corner+3,corner+4);
  }
 }
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 geometry.setIndex(indices);geometry.computeVertexNormals();
 const key='frontier catchwater';
 if(!materials.has(key))materials.set(key,new THREE.MeshBasicMaterial({color:0x557a69,transparent:true,opacity:.68,depthWrite:false}));
 const sheet=new THREE.Mesh(geometry,materials.get(key));
 sheet.userData.waterSurface=true;s.root.add(sheet);
 const state=s.drain={sheet,gate,rim,open,level:open?0:1};
 poseFrontierDrain(state);
 frontierSiteControl(t,s,u+s.sluiceSide*1.46,end,()=>state.open?'E · Set the stop board':'E · Pull the stop board',()=>{
  state.open=!state.open;
  frontierSiteRemember(s,'drain',state.open);
  if(audio)playFoley('chain',audio.currentTime,91,.15);
 },1.6);
}
function poseFrontierDrain(d){
 d.gate.position.y=(1-d.level)*.61;
 d.rim.rotation.z=(d.level-.5)*1.34;
 d.sheet.visible=d.level>.075;
 d.sheet.position.y=(d.level-1)*.095;
}
function frontierSiteWind(s){
 const pulse=Math.sin(elapsed*Math.PI*2/s.period+s.phase);
 return blendAt(pulse,-.34,.83);
}
function frontierSitePace(p){
 const s=frontierSiteAt(p.x,p.z);
 if(!s)return 1;
 const dx=p.x-s.x,dz=p.z-s.z,u=dx*s.cos-dz*s.sin,v=dx*s.sin+dz*s.cos;
 if(Math.abs(u)>7.8||Math.abs(v)>6.2)return 1;
 let pace=1;
 if(s.wind){
  const exposed=blendAt(u*s.windSide,-2.8,-.9)*(1-blendAt(Math.abs(v),4.2,6.2))*(1-blendAt(Math.abs(u),5.1,7.8));
  pace-=frontierSiteWind(s)*exposed*(guarding()?.15:.58);
 }
 if(s.drain&&!frontierSiteOnPlank(s,u,v)){
  const inWater=(1-blendAt(Math.abs(u-frontierDrainCenter(s,v)),.74,1.2))*(1-blendAt(Math.abs(v),4.4,5.1));
  pace*=1-.49*s.drain.level*inWater;
 }
 return pace;
}
function tickFrontierSites(t,p,dt){
 const s=t.frontierSite;
 if(!s||Math.abs(p.x-s.x)>70||Math.abs(p.z-s.z)>70)return;
 if(s.bridge){
  const b=s.bridge,target=Number(b.open);
  if(b.pose!==target){b.pose+=Math.sign(target-b.pose)*Math.min(Math.abs(target-b.pose),dt*1.24);poseFrontierPlank(b,b.pose)}
 }
 if(s.drain){
  const d=s.drain,target=Number(!d.open);
  if(d.level!==target){d.level+=Math.sign(target-d.level)*Math.min(Math.abs(target-d.level),dt*.58);poseFrontierDrain(d)}
 }
 if(s.wind){
  const strength=frontierSiteWind(s);
  for(const [n,{rag,hem}] of s.windRags.entries()){
   rag.rotation.z=s.windSide*(-.95+strength*1.04+.10*Math.sin(elapsed*19+n));
   hem.scale.y=.23*(1+.13*Math.sin(elapsed*31+n));
  }
  for(const [n,mote] of s.dust.entries()){
   mote.visible=strength>.46&&Math.abs(p.x-s.x)<28&&Math.abs(p.z-s.z)<28;
   if(!mote.visible)continue;
   const u=s.windSide*(-2+7*((elapsed*(.80+n*.034)+n*.41+s.phase)%1));
   const v=(n-2.5)*1.34+.14*Math.sin(elapsed*2+n);
   mote.position.set(u,frontierSiteGround(s,u,v)+.14+(n%3)*.08,v);
  }
 }
 if(!record.survey[s.id])surveyFrontierCrossing(s,p);
}
function surveyFrontierCrossing(s,p){
 const dx=p.x-s.x,dz=p.z-s.z,u=dx*s.cos-dz*s.sin,v=dx*s.sin+dz*s.cos;
 const half=s.bridge?.half??5.1;
 if(Math.abs(u)>5.5||Math.abs(v)>half+2.2){s.approach=0;s.passedMiddle=false;return}
 const bank=Math.abs(v)>half-.15?Math.sign(v):0;
 if(!s.approach){s.approach=bank;return}
 if(Math.abs(v)<1.6)s.passedMiddle=true;
 if(!s.passedMiddle||bank!==-s.approach)return;
 const name=s.biome==='needle'?'Windbreaks':s.biome==='tidal'?(s.bridge?'Plank over the wash':'Wash stop board'):(s.bridge?'Plank in the high wood':'High-wood drain');
 record.survey[s.id]={name,x:s.x,z:s.z};
 saveBasin();
}
