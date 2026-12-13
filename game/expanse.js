// Geography is a pure function of the cartridge seed and signed tile coordinates.
const tileSize=96, loadedTiles=new Map();
let tileX,tileZ,currentLandmark, chartSelection='shore';
const landKinds=['Aqueduct','Whale Fall','Wind Organ','Lamp Pool','Sun Dial','Clinker Kiln','Seed Loft',
 'Salt Lens','Reed Weir','Lime Sieve','Cinder Winch','Fruit Press','Copper Winch','Ice Weir','Sand Martin Bank','Shell Bed','Sounding Well'];
const newLandKinds={sand:7,wood:8,chalk:9,basalt:10,orchard:11,copper:12,frost:13};
const landDirections=['N','NE','E','SE','S','SW','W','NW'];
function mechanismKind(s){return s.kind===12?10:s.kind===13?8:s.kind}
const epithets=['Ash','Tallow','Flint','Ivory','Saffron','Cinder','Umber','Ochre','Marrow','Copper','Glass','Chalk','Hollow','Sable','Mercury','Amber'];
function tileNoise(x,z,salt){
 let n=(record.seed^Math.imul(x,1597334677)^Math.imul(z,3812015801)^Math.imul(salt,2246822519))>>>0;
 n=Math.imul(n^(n>>>16),0x85ebca6b);n=Math.imul(n^(n>>>13),0xc2b2ae35);return ((n^(n>>>16))>>>0)/4294967296;
}
function resetExpanse(){
 loadedTiles.clear();tileX=tileZ=lastGroundCellX=lastGroundCellZ=null;currentLandmark=null;
 weirRoutes.clear();weirRouteTiles.clear();lastWatershedReading=lastChartWaterReading=null;
 record.survey??={};resetAqueductLines();initGeographicPlacement();record.survey.shore??={name:'The far shore',x:0,z:16};
}
function remoteSite(i,j){
 const x=i*tileSize+Math.round((tileNoise(i,j,1)-.5)*40),z=j*tileSize+Math.round((tileNoise(i,j,2)-.5)*40);
 if(lakeDistance(x,z)<1.53||sites.some(s=>Math.hypot(x-s.x,z-s.z)<32)||Math.hypot(x-peak.x,z-peak.z)<32||Math.hypot(x,z-12)<36)return null;
 // Preserve previously charted buildings, even if the surrounding climate changes.
 const prior=record.survey?.['sand/'+i+'/'+j]?.name,oldKind=prior?landKinds.findIndex(suffix=>prior.endsWith(' '+suffix)):-1;
 const outer=frontierLand(x,z),outerSite=outer?.first>.51;
 // A crossing, a shelter or just the land itself can anchor a walk.
 // Keep empty ground in the new country and preserve charted sites on old saves.
 if(oldKind<0&&outerSite&&tileNoise(i,j,3067)<.29)return null;
 const mix=frontierMix(x,z),roll=tileNoise(i,j,3);
 let kind=Math.floor(roll*5);
 if(oldKind>=0)kind=oldKind;
 else if(outerSite)kind=frontierLandmarkKind(i,j,outer);
 else if(Math.abs(mix)>.68&&tileNoise(i,j,210)<.69)kind=mix>0?5:6;
 else if(Math.hypot(x,z)>220){
  const climate=baseGroundBiome(x,z);
  if(climate==='wood')kind=roll<.52?3:roll<.83?2:0;
  if(climate==='chalk')kind=roll<.53?1:roll<.77?2:4;
 }
 // Keep the inner survey route and discovered sites seated in their original tiles.
 if(oldKind<0&&!outerSite&&Math.hypot(x,z)>232&&tileNoise(i,j,1301)<.4)kind=newLandKinds[groundBiome(x,z)]??kind;
 if(oldKind<0&&!outerSite&&kind!==8&&kind!==13&&Math.hypot(x,z)>232&&tileNoise(i,j,1709)<.44)
  kind=dealFieldFind(i,j,groundBiome(x,z));
 // Give familiar monuments more space on fresh frontier ground. Waterworks
 // keep their catchments, and prior visits retain the previous landmark deal.
 if(oldKind<0&&outerSite&&kind<5&&!record.terrain?.legacyLandmarkDeck?.[provinceAt(x)+','+provinceAt(z)]&&
   tileNoise(i,j,3078)<.34)return null;
 return {id:'sand/'+i+'/'+j,x,z,kind,name:epithets[Math.floor(tileNoise(i,j,4)*epithets.length)]+' '+landKinds[kind],scale:.83+tileNoise(i,j,5)*.49,count:4+Math.floor(tileNoise(i,j,6)*4),angle:kind===0&&(!prior||Number.isFinite(record.survey['sand/'+i+'/'+j]?.aqueductYaw))?
 (record.survey['sand/'+i+'/'+j]?.aqueductYaw??Math.atan2(peak.x-x,peak.z-z)+(tileNoise(i,j,7)-.5)*.72):tileNoise(i,j,7)*Math.PI*2};
}
const drySaltTint=new THREE.Color(0xdcd0b0),wetPeatTint=new THREE.Color(0x424d47),chalkBedTint=new THREE.Color(0x857c86);
// The survey grid is authoritative for boots and props. Rendering picks samples
// from it, spending triangles on crests and the near bank before flat ground.
const terrainPatch=8,terrainPatches=4;
let lastGroundCellX,lastGroundCellZ;
const groundWeatherSteps=4,groundWeatherSide=groundWeatherSteps+1;
function groundWeatherState(){
 const override=fieldWinterOverride(),period=Math.floor(record.fieldMinutes/groundWinterStep);
 return [period,override?.temperature,override?.precipitation,override?.cover].join('/');
}
function refreshGroundWeather(t,state=groundWeatherState()){
 const delay=((t.i*3+t.j*7)%11+11)%11/11;
 const tick=Math.floor(elapsed+delay);
 const g=t.ground.geometry;
 const climateChanged=t.weatherState!==state;
 const geometryChanged=t.weatherGeometry!==g;
 if(!geometryChanged&&elapsed<(t.nextGroundAppearance??0))return;
 const maySample=climateChanged&&(geometryChanged||t.weatherTick!==tick);
 if(!geometryChanged&&!maySample&&!t.seasonAppearance?.from)return;
 const layers=groundWeatherSide**2*3;
 let target=null;
 if(maySample){
  target=new Float32Array(layers+3);
  const stride=groundGrid/groundWeatherSteps;
  for(let j=0;j<=groundWeatherSteps;j++)for(let i=0;i<=groundWeatherSteps;i++){
   const h=(i+j*(groundGrid+1))*stride;
   const x=(t.i-.5+i/groundWeatherSteps)*tileSize,z=(t.j-.5+j/groundWeatherSteps)*tileSize;
   const {snow,ice,wet}=groundWinterAt(x,z,t.heights[h]);
   const offset=3*(i+j*groundWeatherSide);
   target[offset]=snow;target[offset+1]=ice;target[offset+2]=wet;
  }
  t.weatherTick=tick;
  t.weatherState=state;
  const day=Math.floor(record.fieldMinutes/1440);
  if(t.seasonDay!==day){
   const side=groundGrid+1;
   t.seasonSoil=fieldClimateAt(t.i*tileSize,t.j*tileSize,record.fieldMinutes,t.heights[(side**2-1)/2]);
   t.seasonDay=day;
  }
  const {growth,autumn,temperature,rainfall}=t.seasonSoil;
  target[layers]=growth;target[layers+1]=autumn;
  target[layers+2]=blendAt(temperature,24,36)*(1-blendAt(rainfall,0,.35));
 }
 advanceSeasonAppearance(t,target,elapsed,1.1);
 t.nextGroundAppearance=elapsed+.14;
 const p=g.attributes.position,colors=g.attributes.color;
 for(let k=0;k<p.count;k++){
  const gridX=Math.round((p.getX(k)+tileSize/2)/groundPitch);
  const gridZ=Math.round((p.getZ(k)+tileSize/2)/groundPitch);
  terrainGroundInk(t,gridX,gridZ,colors.array,k*3);
 }
 colors.needsUpdate=true;
 t.weatherGeometry=g;
}

function terrainGroundInk(t,gridX,gridZ,ink,offset,weather=t.seasonAppearance?.value){
 const sample=gridX+gridZ*(groundGrid+1),base=3*sample;
 if(!weather){
  for(let channel=0;channel<3;channel++)ink[offset+channel]=t.tint[base+channel];
  return;
 }
 const lerp=THREE.MathUtils.lerp,clamp=THREE.MathUtils.clamp;
 const layers=groundWeatherSide**2*3;
 const growth=weather[layers],autumn=weather[layers+1],drought=weather[layers+2];
 const x=gridX*groundWeatherSteps/groundGrid,z=gridZ*groundWeatherSteps/groundGrid;
 const i=Math.min(x|0,groundWeatherSteps-1),j=Math.min(z|0,groundWeatherSteps-1);
 const a=3*(i+j*groundWeatherSide),b=a+3,c=a+3*groundWeatherSide,d=c+3;
 const u=x-i,v=z-j;
 const cover=channel=>lerp(lerp(weather[a+channel],weather[b+channel],u),lerp(weather[c+channel],weather[d+channel],u),v);
 const snow=cover(0),ice=cover(1),wet=cover(2);
 const wx=(t.i-.5)*tileSize+gridX*groundPitch,wz=(t.j-.5)*tileSize+gridZ*groundPitch;
 const drift=Math.sin(wx*.23+wz*.12+1.6*Math.sin(wz*.28))*Math.cos(wz*.19-wx*.084);
 const grain=Math.sin(wx*.87+wz*.52+1.4*drift);
 const snowAmount=clamp(snow*1.82-.14+.25*drift+.042*grain,0,1)*blendAt(snow,0,.17);
 const iceAmount=clamp(.86+.24*drift,0,1)*blendAt(ice,0,.50);
 const iceSeam=1-blendAt(Math.abs(grain),.03,.28);
 const iceLight=.18+iceSeam*.54;
 const snowLight=.62+.22*drift+.12*grain;
 const fertile=t.growthSoil[sample]/255*(.81+.19*drift);
 for(let channel=0;channel<3;channel++){
  const summer=lerp(t.tint[base+channel],growingSoil[channel],.31*fertile*growth);
  const litter=.42*autumn*fertile*(.76+.24*grain);
  const dry=lerp(lerp(summer,autumnSoil[channel],litter),droughtSoil[channel],
   .34*fertile*drought*(1-wet))*(1-.24*wet);
  const frozen=lerp(frostSoilDark[channel],frostSoilPale[channel],iceLight);
  const powder=lerp(snowSoilShade[channel],snowSoilLit[channel],snowLight);
  ink[offset+channel]=Math.round(lerp(lerp(dry,frozen,iceAmount),powder,snowAmount));
 }
}
const frostSoilDark=[65,100,112],frostSoilPale=[147,184,196];
const snowSoilShade=[150,177,205],snowSoilLit=[224,237,245];
const growingSoil=[66,90,36],autumnSoil=[116,68,32],droughtSoil=[137,107,64];
function sampleTerrain(t){
 const side=groundGrid+1;
 t.heights=new Float32Array(side*side);
 t.tint=new Uint8Array(3*side*side);
 t.protectedGround=new Uint8Array(side*side);
 t.soil=new Uint8Array(side*side);
 t.gravel=new Uint8Array(side*side);
 t.growthSoil=new Uint8Array(side*side);
 const color=new THREE.Color(),frontierTint=new THREE.Color(),cutInk=new THREE.Color(0xa47a54),gravelInk=new THREE.Color(0xc2ac87);
 for(let iz=0;iz<side;iz++)for(let ix=0;ix<side;ix++){
 const x=(t.i-.5)*tileSize+ix*groundPitch,z=(t.j-.5)*tileSize+iz*groundPitch;
 const stream=groundWeir(x,z,t.weirRoutes);
 const v=iz*side+ix,y=terrainVertex(x,z,t.site,t.weirRoutes,stream);t.heights[v]=y;
 const climate=latitude(x,z),wet=blendAt(climate,300,405),chalk=blendAt(climate,595,710);
 color.copy(sandColor).lerp(peatColor,wet).lerp(chalkColor,chalk);
 // The pan floor dries pale; peat darkens at the waterline; chalk exposes darker beds.
 const salt=(1-wet)*(1-blendAt(y,.25,1.4));
 color.lerp(drySaltTint,salt*.43);
 const damp=wet*(1-chalk)*(1-blendAt(y,.25,1.3));
 color.lerp(wetPeatTint,damp*.55);
 const strata=y*1.17+.23*Math.sin(x*.026+z*.033);
 const bed=chalk*(1-blendAt(Math.abs(Math.sin(strata)),.06,.55));
 color.lerp(chalkBedTint,bed*.23);
 const mix=frontierMix(x,z);
 if(mix)color.lerp(mix>0?basaltTint:orchardTint,Math.abs(mix)*(.83+.08*Math.sin(y*.97)));
 const upland=uplandMix(x,z);
 if(upland)color.lerp(upland>0?copperTint:frostTint,Math.abs(upland)*(.87+.08*Math.cos(y*1.42)));
 const outer=frontierLand(x,z);
 tintFrontierGround(color,outer,x,z,y,frontierTint);
 const woodland=Math.max(wet*(1-chalk),-mix,frontierWeight(outer,'canopy'),frontierWeight(outer,'frostwood')*.58);
 t.growthSoil[v]=Math.round(255*woodland*(stream?.influence>.55?.38:1));
 const grainThreshold=.45+.12*Math.sin(x*.098+z*.069);
 if(outer&&outer.first>grainThreshold)t.soil[v]=1+frontierTypes.indexOf(outer.primary.kind);
 else if(chalk>.66)t.soil[v]=frontierTypes.length+1;
 if(stream){
  const bed=stream.influence*(1-blendAt(stream.r,stream.halfWidth,stream.halfWidth+3.0));
  color.lerp(wetPeatTint,bed*.74);
  const along=(stream.d-stream.crossing)/15;
  if(Math.abs(along)<1){
   const bank=stream.side*stream.barSide;
   const tongue=stream.halfWidth+1.1+along*.9;
   const cover=(1-blendAt(Math.hypot(along,(bank-tongue)/6),.20,1))*stream.reach;
   t.gravel[v]=Number(cover>.24);
   color.lerp(gravelInk,cover*.80);
  }
 }
 shadeRuinGround(color,x,z);
 for(const route of t.weirRoutes)color.lerp(cutInk,.82*blendAt(fordWashoutCut(fordWashout(route),x,z),.05,.66));
 const grain=.05-.028*chalk;
 const k=1-grain+grain*Math.sin(z*.22+x*.095+.8*Math.sin(x*.07));
 t.tint[v*3]=Math.round(color.r*k*255);t.tint[v*3+1]=Math.round(color.g*k*255);t.tint[v*3+2]=Math.round(color.b*k*255);
 const shore=lakeDistance(x,z);
 const pool=frontierPoolAt(x,z);
 const bank=pool&&Math.max(Math.abs(x-pool.x),Math.abs(z-pool.z))<15;
 t.protectedGround[v]=stream||bank||districtReserve(t.weirRoutes,x,z)?2:Number((shore>.70&&shore<1.30)||evaluationPathClearance(x,z)||freightGroundWeight(x,z)>.18||!!quarryBed(x,z)||settlementReserve(x,z)||sites.some(s=>Math.abs(x-s.x)<15&&Math.abs(z-s.z)<15));
 }
 t.ground=new THREE.Mesh(new THREE.BufferGeometry(),fieldTerrainMaterials());
 t.ground.position.set(t.i*tileSize,0,t.j*tileSize);t.ground.userData.terrainGeometry=true;t.root.add(t.ground);
}
function terrainDetail(t,cx,cz){
 const levels=[];
 for(let iz=0;iz<terrainPatches;iz++)for(let ix=0;ix<terrainPatches;ix++){
  const width=terrainPatch*groundPitch;
  const x=(t.i-.5)*tileSize+(ix+.5)*width,z=(t.j-.5)*tileSize+(iz+.5)*width;
  const distance=Math.max(Math.abs(x-cx),Math.abs(z-cz))-width*.5;
  levels.push(distance<19?0:distance<60?1:distance<115?2:3);
 }
 const key=levels.join('');
 if(t.detailKey===key)return;
 t.detailKey=key;
 const side=groundGrid+1,heights=t.heights,corners=new Uint8Array(side*side),leaves=[];
 const sample=(x,z)=>z*side+x;
 // Every tile keeps its boundary samples, so adjacent trees can choose detail independently.
 for(let i=0;i<side;i++){
  corners[sample(0,i)]=corners[sample(groundGrid,i)]=corners[sample(i,0)]=corners[sample(i,groundGrid)]=1;
 }
 function subdivide(x,z,size,level){
  const a=sample(x,z),b=a+size,c=a+side*size,d=c+size;
  let split=size>[1,4,8,8][level];
  const limit=[0,.20,.48,.95][level];
  if(!split&&size>1){
   for(let j=0;j<=size&&!split;j++)for(let i=0;i<=size;i++){
    const k=a+j*side+i,u=i/size,v=j/size;
    const predicted=u+v<=1?heights[a]*(1-u-v)+heights[b]*u+heights[c]*v:
     heights[d]*(u+v-1)+heights[b]*(1-v)+heights[c]*(1-u);
    if(Math.abs(predicted-heights[k])>limit||t.protectedGround[k]===2||(size>2&&t.protectedGround[k])){split=true;break}
   }
  }
  if(split){
   const half=size/2;
   subdivide(x,z,half,level);subdivide(x+half,z,half,level);
   subdivide(x,z+half,half,level);subdivide(x+half,z+half,half,level);
  }else{
   corners[a]=corners[b]=corners[c]=corners[d]=1;
   leaves.push([x,z,size]);
  }
 }
 for(let j=0;j<terrainPatches;j++)for(let i=0;i<terrainPatches;i++)
  subdivide(i*terrainPatch,j*terrainPatch,terrainPatch,levels[j*terrainPatches+i]);
 const pos=[],uv=[],colors=[],indexGroups=fieldTerrainMaterials().map(()=>[]),mapping=new Int16Array(side*side).fill(-1);
 function vertex(k){
  if(mapping[k]>=0)return mapping[k];
  const x=(k%side)*groundPitch-tileSize/2,z=Math.floor(k/side)*groundPitch-tileSize/2;
  const index=pos.length/3;pos.push(x,heights[k],z);
  uv.push((t.i*tileSize+x)/230,-(t.j*tileSize+z)/244);
  colors.push(t.tint[3*k],t.tint[3*k+1],t.tint[3*k+2]);mapping[k]=index;return index;
 }
 for(const [x,z,size] of leaves){
  const middleSample=sample(x+Math.floor(size/2),z+Math.floor(size/2));
  const edge=[];let gravel=t.gravel[middleSample];
  function add(i,j){
   const k=sample(i,j);
   if(corners[k]){edge.push(vertex(k));gravel|=t.gravel[k]}
  }
  for(let n=0;n<size;n++)add(x,z+n);
  for(let n=0;n<size;n++)add(x+n,z+size);
  for(let n=0;n<size;n++)add(x+size,z+size-n);
  for(let n=0;n<size;n++)add(x+size-n,z);
  const indices=indexGroups[gravel?indexGroups.length-1:t.soil[middleSample]];
  if(edge.length>4){
   // Neighbours left an extra vertex on this edge. Fan to every one of them.
   const middle=vertex(middleSample);
   for(let n=0;n<edge.length;n++)indices.push(middle,edge[n],edge[(n+1)%edge.length]);
  }else{
   indices.push(edge[0],edge[1],edge[3],edge[1],edge[2],edge[3]);
  }
 }
 const g=new THREE.BufferGeometry();let offset=0;
 for(const [i,indices] of indexGroups.entries()){
  if(indices.length)g.addGroup(offset,indices.length,i);
  offset+=indices.length;
 }
 g.setIndex(indexGroups.flat());
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
 g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
 g.setAttribute('color',new THREE.Uint8BufferAttribute(colors,3,true).setUsage(THREE.DynamicDrawUsage));
 g.computeVertexNormals();g.computeBoundingSphere();t.ground.geometry.dispose();t.ground.geometry=g;
 refreshGroundWeather(t);
}
const streamMaterials=new Map();
function streamMaterial(frost){
 if(streamMaterials.has(frost))return streamMaterials.get(frost);
 const mat=rippleMaterial(new THREE.MeshBasicMaterial({color:frost?0x619699:0x4c8378,transparent:true,opacity:.87,depthWrite:false}));
 const ripple=mat.onBeforeCompile;
 mat.onBeforeCompile=shader=>{
  ripple(shader);
  shader.vertexShader='attribute vec3 current; varying vec3 stream;\n'+shader.vertexShader
   .replace('#include <begin_vertex>','#include <begin_vertex>\nstream=current;');
  shader.fragmentShader='varying vec3 stream; uniform float bootClock;\n'+shader.fragmentShader
   .replace('#include <opaque_fragment>',`
    float run=stream.x-bootClock*2.5;
    float drift=sin(stream.y*2.6+run*.42)*.37+sin(stream.y*3.9-run*.55)*.19;
    float ripple=pow(.5+.5*sin(run*4.15+drift*2.8),15.);
    float broken=smoothstep(.03,.82,sin(stream.y*3.5+run*.66)*sin(stream.y*1.44-run*.76));
    float glass=.72+.16*sin(stream.y*1.2+run*.47)+.16*sin(run*1.32-stream.y*.89);
    float shore=1.-smoothstep(.0,.085,stream.z);
    float pale=ripple*broken*(.34+.34*smoothstep(.14,.52,stream.z));
    outgoingLight*=glass+.17;
    outgoingLight+=vec3(.22,.32,.31)*(pale+shore*.39);
    diffuseColor.a*=mix(.80,1.,smoothstep(0.,.22,stream.z));
    #include <opaque_fragment>`);
 };
 mat.customProgramCacheKey=()=> 'running water and boot wakes';
 streamMaterials.set(frost,mat);
 return mat;
}
function buildWeirWater(t){
 const side=groundGrid+1,originX=(t.i-.5)*tileSize,originZ=(t.j-.5)*tileSize;
 t.streamWater=[];
 for(const route of terrainChannelRoutes(t.weirRoutes)){
  const positions=[],currents=[],samples=[],beds=[],washout=fordWashout(route);
  const [runoff,head]=watershedProfile(route);
  const flood=streamFloodHead(1);
  const highWater=(route.parent ? .35+runoff : .02+runoff+head*.55+(route.catchment?.storage??0)*.108)+flood;
  const coverage=new Float32Array(side*side);
  for(let j=0;j<side;j++)for(let i=0;i<side;i++){
   const x=originX+i*groundPitch,z=originZ+j*groundPitch,d=(z-route.site.z)*route.direction;
   const p=weirPoint(route,d),u=(x-p.x)*Math.abs(Math.cos(p.yaw)),depth=p.y+highWater-t.heights[j*side+i];
   // Clip against the bed and the banks on the actual walking triangles.
   const reach=Math.min(d-route.start,route.end-d);
   const cut=fordWashoutCut(washout,x,z);
   const channel=p.halfWidth+.78-Math.abs(u);
   const bank=cut>.18?Math.max(channel,3*blendAt(cut,.18,.64)-.48):channel;
   let limit=Math.min(bank,reach*.48);
   if(route.parent&&d>-22){
    const main=weirPoint(route.parent,route.join+d);
    const fromMain=Math.abs(x-main.x)*Math.abs(Math.cos(main.yaw));
    limit=Math.min(limit,fromMain-main.halfWidth+.54);
   }
   const edge=coverage[j*side+i]=Math.min(depth-.008,limit*.21);
   samples.push([x,z,p.y,d,u,edge,t.heights[j*side+i]]);
  }
  function clip(a,b,c){
   const face=[samples[a],samples[b],samples[c]],wet=[];
   for(let k=0;k<3;k++){
    const p=face[k],q=face[(k+1)%3],pWet=p[5]>0,qWet=q[5]>0;
    if(pWet)wet.push(p);
    if(pWet!==qWet){
     const at=p[5]/(p[5]-q[5]);
     wet.push(p.map((v,n)=>THREE.MathUtils.lerp(v,q[n],at)));
    }
   }
   for(let n=1;n+1<wet.length;n++)for(const [x,z,y,d,u,depth,bed] of [wet[0],wet[n],wet[n+1]]){
    positions.push(x-t.i*tileSize,y,z-t.j*tileSize);
    currents.push(d,u,depth);beds.push(bed);
   }
  }
  for(let j=0;j<groundGrid;j++)for(let i=0;i<groundGrid;i++){
   const a=j*side+i,b=a+1,c=a+side,d=c+1;
   clip(a,c,b);clip(b,c,d);
  }
  if(!positions.length)continue;
  const shape=new THREE.BufferGeometry();
  shape.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  shape.setAttribute('current',new THREE.Float32BufferAttribute(currents,3));
  const water=new THREE.Mesh(shape,streamMaterial(route.site.kind===13));
  water.position.set(t.i*tileSize,0,t.j*tileSize);
  water.renderOrder=1;
  water.userData.waterSurface=true;water.userData.route=route;water.userData.coverage=coverage;water.userData.beds=Float32Array.from(beds);setStreamLevel(water);t.root.add(water);t.streamWater.push(water);
 }
}
// A survey nail fixes the observer, not the bearing of the distant tower.
let aqueductView=null;
function aqueductCamera(){
 const view=aqueductView;if(!view)return false;
 if(view.actor!==hero||view.world!==world||overlay||Math.hypot(hero.position.x-view.x,hero.position.z-view.z)>.20){
  view.actor.visible=true;aqueductView=null;fieldCamera.actor=null;return false;
 }
 const m=view.mark;hero.visible=false;camera.position.set(m.x,m.y,m.z);
 camera.lookAt(m.archX,m.y+.5,m.archZ);camera.updateMatrixWorld();return true;
}
function makeAqueductMark(s,g){
 const bay=aqueductBay(s);
 const arch=passagePoint(g,bay*s.scale,0);
 const length=Math.hypot(peak.x-arch.x,peak.z-arch.z);
 const range=12*s.scale,x=arch.x+(arch.x-peak.x)/length*range,z=arch.z+(arch.z-peak.z)/length*range;
 const floor=sandHeight(x,z);
 const tag=box(x,floor+.045,z,.68,.09,.43,0x968970,g.parent);
 tag.rotation.y=s.angle;
 box(x,floor+.12,z,.13,.09,.13,0xbda679,g.parent);
 return {x,z,y:floor+1.65,archX:arch.x,archZ:arch.z,range};
}
function nearestWeirBearing(s){
 const [,i,j]=s.id.split('/').map(Number);
 let range=tileSize*3.5,bearing=null;
 for(let di=-3;di<=3;di++)for(let dj=-3;dj<=3;dj++){
  const other=remoteSite(i+di,j+dj);
  if(other?.kind!==8&&other?.kind!==13)continue;
  const distance=Math.hypot(other.x-s.x,other.z-s.z);
  if(distance<range){range=distance;bearing=Math.atan2(other.x-s.x,other.z-s.z)}
 }
 return bearing;
}
function lensBearing(s){
 const [,i,j]=s.id.split('/').map(Number);
 const steps=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];
 const start=Math.floor(tileNoise(i,j,1302)*steps.length);
 for(let n=0;n<steps.length;n++){
  const [di,dj]=steps[(start+n)%steps.length],site=remoteSite(i+di,j+dj);
  if(site)return Math.atan2(site.x-s.x,site.z-s.z);
 }
 return Math.atan2(peak.x-s.x,peak.z-s.z);
}
function buildSitePool(s,parts,width,length,tint){
 // The bank clips this level sheet. Keep the stakes at the original bank height.
 const g=parts.g;g.position.y=lampBankHeight(s,reedGate())-.12;
 const surface=new THREE.CircleGeometry(1,16);surface.rotateX(-Math.PI/2);
 const water=new THREE.Mesh(surface,rippleMaterial(new THREE.MeshBasicMaterial({color:tint,transparent:true,opacity:.69,depthWrite:false})));
 water.scale.set(width,1,length);water.position.y=-.13/s.scale;
 water.userData.temporary=true;parts.poolWater=water;g.add(water);
}
function buildOuterDiscovery(s,parts,block){
 const {g}=parts,kind=mechanismKind(s),frost=s.kind===13,copper=s.kind===12;
 const iron=copper?0x73574c:0x52535a,wood=frost?0x65727c:0x655b47,brass=copper?0xad755e:0xb28047,pale=0xc8bbb0;
 if(s.kind===7){
  block(0,.54,0,2.6,1.29,2.3,0xb8a48b);
  block(0,1.63,0,.52,1.27,.58,0x8f7a65);
  parts.lens=group(0,2.55,0,g);parts.bearing=lensBearing(s);parts.waterBearing=nearestWeirBearing(s);
  if(parts.waterBearing!==null){
   box(0,1.35,-.76,.86,.08,.86,0x557878,g);
   box(0,1.46,-1.02,.12,.18,.44,0xb1c4b8,g);
  }
  const rim=geo('survey ring',()=>new THREE.TorusGeometry(.91,.10,4,12));
  mesh(rim,brass,0,.71,0,parts.lens);
  mesh(geo('survey glass',()=>new THREE.CylinderGeometry(.81,.81,.17,10)),0x86a6a0,0,.71,0,parts.lens).rotation.x=Math.PI/2;
  box(0,0,.47,.13,.25,1.74,brass,parts.lens);
  const arrow=cone(0,0,1.46,.22,.55,0xe4bf7f,4,parts.lens);arrow.rotation.x=Math.PI/2;
 }else if(kind===8){
  const p=weirPoint(weirRoute(s),0);
  g.position.y=p.y-.53*s.scale;
  for(const side of [-1,1]){
   block(side*1.62,1.78,0,.69,3.76,1.02,wood);
   block(side*3.62,.45,0,3.7,1.14,1.55,frost?0x9eafb8:0x788175);
   box(side*1.62,3.28,0,.75,.15,1.08,brass,g);
  }
  block(0,3.72,0,3.86,.24,.8,wood);
  parts.grate=group(0,0,0,g);
  for(let n=0;n<5;n++)box((n-2)*.43,.87,0,.32,1.4,.24,frost?0x687c88:0x6c7b66,parts.grate);
  box(0,1.41,0,2.46,.18,.28,wood,parts.grate);
  parts.flow=box(0,.56,.83,1.37,.016,.25,frost?0xa6c6ce:0x8eaf9c,g);
 }else if(s.kind===9){
  for(const side of [-1,1]){
   block(side*1.92,.82,0,.76,1.85,3.35,0x8c818a);
   box(side*1.45,1.83,0,.27,.33,3.35,pale,g);
   box(side*1.2,2.41,-1.4,.25,2.0,1.06,pale,g).rotation.z=-side*.33;
  }
  box(0,3.52,-1.39,3.04,.17,1.1,0xa99c8b,g);
  box(0,2.2,-1.39,1.31,.49,.91,0x6d6256,g);
  parts.sieve=group(0,1.71,.14,g);
  for(let n=0;n<5;n++)box((n-2)*.52,0,0,.14,.12,2.45,0x9a8267,parts.sieve);
  for(const z of [-1.25,1.25])box(0,.06,z,2.67,.29,.18,wood,parts.sieve);
  parts.rubble=group(0,.16,0,parts.sieve);
  parts.grit=group(0,.1,0,g);
  for(let n=0;n<3;n++){
   rock((n-1)*.52,.12,-.63+(n%2)*.56,.3,.26,.27,pale,parts.rubble);
   rock((n-1)*.49,.12,-.07+Math.sin(n*2)*.49,.39,.16,.46,0xe0d1be,parts.grit);
  }
  box(0,.07,2.06,.15,.18,1.5,brass,parts.sieve);
 }else if(kind===10){
  block(0,.48,-.58,3.99,1.2,2.66,iron);
  for(const side of [-1,1]){
   block(side*1.26,2.57,-.6,.38,5.36,.62,copper?0x847164:0x6e6064);
   box(side*.99,2.55,-.6,.14,4.25,.32,brass,g);
  }
  block(0,5.14,-.6,3.29,.38,.88,0x6e6064);
  parts.basket=group(0,1.18,-.6,g);
  box(0,0,0,1.72,.21,.91,iron,parts.basket);
  for(const side of [-1,1])box(side*.76,.26,0,.18,.51,.91,brass,parts.basket);
  rock(0,.23,0,.59,.39,.38,copper?0x7da18c:0xd59262,parts.basket);
  parts.cable=box(0,3.17,-.59,.045,1,.045,wood,g);
  parts.weight=box(-1.62,3.7,-.6,.34,.64,.67,0xa09591,g);
  block(0,.69,1.8,.54,1.55,.56,iron);
  parts.crank=group(0,1.25,2.13,g);
  mesh(geo('winch handwheel',()=>new THREE.TorusGeometry(.5,.072,4,10)),brass,0,0,0,parts.crank);
  box(0,0,0,.09,1,.1,brass,parts.crank);
 }else{
  block(0,.49,0,2.79,1.11,2.23,0x918675);
  for(const side of [-1,1]){
   block(side*1.38,1.94,-.29,.36,4.03,.61,wood);
   box(side*.83,1.29,-.15,.26,.63,1.59,0x848e7d,g);
  }
  block(0,4.01,-.29,3.22,.45,.72,wood);
  parts.plate=group(0,2.66,-.15,g);
  box(0,0,0,1.5,.26,1.31,0x9e937c,parts.plate);
  box(0,1.25,-.14,.14,2.5,.14,iron,parts.plate);
  parts.handle=box(0,4.42,-.29,2,.14,.2,brass,g);
  parts.fruit=group(0,1.12,-.15,g);
  for(let n=0;n<5;n++)rock((n-2)*.29,.24,(n%2-.5)*.52,.25,.29,.26,n%2?0xc39c59:0xd9ae72,parts.fruit);
  box(0,1.04,1.14,.34,.16,.75,0x848e7d,g).rotation.x=.14;
  box(0,.26,1.53,.8,.42,.78,0x686d60,g);
  parts.juice=box(0,.49,1.53,.64,.035,.65,0xc38f46,g);
 }
}
function buildLandmark(s,root,bodies){
 const g=group(s.x,sandHeight(s.x,s.z)-.12,s.z,root);g.rotation.y=s.angle;g.scale.setScalar(s.scale);
 const parts={g},stone=0x987d62,bone=0xdfc69b,brass=0x967d46;
 const block=(x,y,z,w,h,d,c=stone)=>{
 const m=(s.kind===0||s.kind===5)?cutStone(x,y,z,w,h,d,c,g,h>2?"ashlar":"monolith"):box(x,y,z,w,h,d,c,g);
 if(h>=1&&y-h/2<1.2){
 const cs=Math.cos(s.angle),sn=Math.sin(s.angle);
 solid(s.x+(cs*x+sn*z)*s.scale,s.z+(cs*z-sn*x)*s.scale,w*s.scale,d*s.scale,s.angle);bodies.push(obstacles.at(-1));
 }return m;
 };
 if(s.kind===0){
 parts.mark=makeAqueductMark(s,g);
 for(let i=0;i<s.count;i++){
 const x=(i-s.count/2)*3.2;
 aqueductPier(g,x,i%4);
 const base=passagePoint(g,x*s.scale,0);
 bodies.push(solid(base.x,base.z,.95*s.scale,1.7*s.scale,s.angle));
 if(i===s.count-1)break;
 for(const side of [-1,1])block(x+1.6+side*.91,5.75,0,2.12,.86,1.7).rotation.z=-side*.43;
 const cap=block(x+1.6,6.7,0,3.25,.85,1.85);
 if(i===Math.floor(s.angle*13)%(s.count-1)){
  cap.position.z+=.48;cap.position.y+=.12;cap.rotation.z=-.19;
 }
 }
 const center=aqueductBay(s);
 parts.bores=[0,1].map(i=>{
  const p=passagePoint(g,(center+i*3.2)*s.scale,0);
  return aqueductMouth(root,p.x,p.z,s.angle,s.scale,bodies);
 });
 parts.grate=group(center,0,0,g);
 for(let i=0;i<6;i++)box((i-2.5)*.34,1.15,0,.17,2.3,.24,brass,parts.grate);
 box(0,2.1,0,2.05,.23,.26,brass,parts.grate);
 parts.flow=box(center,.08,-2.05,1.75,.13,4.6,0x659497,g);
 const cs=Math.cos(s.angle),sn=Math.sin(s.angle);
 parts.gateBody=solid(s.x+center*cs*s.scale,s.z-center*sn*s.scale,1.98*s.scale,.27*s.scale,s.angle);
 bodies.push(parts.gateBody);
 }else if(s.kind===1){
 parts.ribs=[];
 for(let i=0;i<s.count+2;i++){
 const z=(i-s.count/2)*1.6,h=2+2*Math.sin(Math.PI*(i+1)/(s.count+3));
 rock(0,.4,z,1,.8,1.4,bone,g);
 for(const side of [-1,1]){
 rock(side*1.45,h*.45,z,.51,h*.68,.42,bone,g).rotation.z=-side*.35;
 const tip=rock(side*1.92,h,z,.34,h*.49,.35,bone,g);tip.rotation.z=side*.41;parts.ribs.push(tip);
 }}
 }else if(s.kind===2){
 for(let i=0;i<s.count+1;i++){
 const x=(i-s.count*.5)*1.35,h=3+(i*3%7);
 block(x,h/2,0,1.04,h,1.15,brass);block(x,h-.8,.59,.5,.6,.08,0x302e28);
 }block(0,.5,0,s.count*1.6,1,2.6);
 }else if(s.kind===3){
 parts.lamps=[];parts.glints=[];
 buildSitePool(s,parts,7.1,5.6,0x709291);
 const water=parts.poolWater;
 for(let i=0;i<s.count;i++){
 const a=i*turn/s.count,x=5*Math.cos(a),z=3.3*Math.sin(a);
 const glint=new THREE.Mesh(geo('broken wick light',()=>{
  const shape=new THREE.BufferGeometry();
  shape.setAttribute('position',new THREE.Float32BufferAttribute([
   -.32,0,0,.28,0,.03,.07,0,-.13, -.14,0,.31,.25,0,.29,.10,0,.18
  ],3));return shape;
 }),poolGlintMaterial??=new THREE.MeshBasicMaterial({color:0xd4ad70,side:THREE.DoubleSide}));
 glint.position.set(x*.68,water.position.y+.018,z*.68);glint.renderOrder=2;
 g.add(glint);parts.glints.push(glint);
 block(x,1.12,z,.4,3,.4);const flame=poolFlame();flame.position.set(x,2.60,z);g.add(flame);parts.lamps.push(flame);
 }
 }else if(s.kind===4){
 const ring=mesh(geo('bronze-wheel',()=>new THREE.TorusGeometry(3.1,.34,5,16)),brass,0,4,0,g);ring.rotation.x=.23;
 block(0,2,0,.56,6.8,.62);block(0,1,0,2.5,2,2.5);
 for(let i=0;i<s.count;i++)block(-4+i*1.25,.17,2,.48,.34,1.8,bone);
 parts.needle=group(0,4,0,g);
 box(0,0,-1.45,.16,.12,3,brass,parts.needle);
 const point=cone(0,0,-2.94,.29,.69,brass,4,parts.needle);point.rotation.x=-Math.PI/2;
 }else if(s.kind===5){
  for(const side of [-1,1])block(side*1.45,1.49,-1.3,.82,3.08,2.8,0x57515a);
  block(0,3,-1.3,3.72,.73,2.95,0x625a5e);block(0,1.35,-2.66,3.7,2.8,.51,0x4c4952);
  block(0,.27,-.74,2.8,.56,2.7,0x34323b);parts.fire=group(0,.59,-.46,g);
  for(let i=0;i<13;i++)rock(Math.sin(i*2.4)*.97,.08+Math.cos(i)*.06,-(i%3)*.27,.32,.21,.23,i%2?0xd96936:0xe8a551,parts.fire);
  parts.shutter=group(0,1.75,.25,g);
  for(let n=0;n<7;n++)box((n-3)*.29,0,0,.26,2.5,.15,0x68616a,parts.shutter);
  box(0,0,0,2.15,.13,.16,brass,parts.shutter);
  parts.handle=box(1.97,1.25,.65,.16,1.36,.18,brass,g);
  rock(1.97,1.86,.65,.2,.21,.17,0xc28e61,g);
  const barrel=geo('kiln flue',()=>new THREE.CylinderGeometry(.54,.83,2.31,8));
  mesh(barrel,0x786768,-.6,4.35,-1.66,g);
  const lip=mesh(geo('kiln coping',()=>new THREE.TorusGeometry(.56,.115,4,8)),0xb59b86,-.6,5.5,-1.66,g);lip.rotation.x=Math.PI/2;
  const soot=mesh(geo('flue soot',()=>new THREE.CircleGeometry(.49,8)),0x29252c,-.6,5.505,-1.66,g);soot.rotation.x=-Math.PI/2;
  for(const side of [-1,1]){
   // Uprights and cap retain the raised door. Its weight travels up the outer rail.
   block(side*1.21,3.05,.27,.23,4.98,.32,0x766c69);
   block(side*2.02,.36,-1.19,.57,.74,2.71,0x827a76);
   for(let k=0;k<3;k++)box(side*1.88,1.16+k*.69,-1.2,.11,.075,2.72,0xaa8e77,g);
  }
  block(0,5.43,.24,2.74,.28,.45,0x968576);
  box(1.94,1.12,.24,.42,.37,.78,0x605657,g);
  parts.weight=box(1.57,4.62,.25,.34,.57,.34,0xc7ab88,g);
  for(let k=0;k<5;k++)rock(-2.15-k*.42,.22,-1.3+Math.sin(k*2)*.78,.52,.35,.57,0x655d61,g);
 }else if(s.kind===6){
  block(0,1.73,-1.7,.81,3.7,.89,0x847662);parts.bough=group(0,3.25,-1.7,g);
  for(const side of [-1,1]){
   box(side*.95,.41,0,2.4,.33,.42,0x988878,parts.bough).rotation.z=side*.39;
   for(let n=0;n<4;n++){
    const x=side*(1.32+n*.42),z=(n%2?-.8:.62);
    box(x,.99+n*.08,z*.53,.16,.28,1.33,0x988677,parts.bough).rotation.x=side*.22;
    rock(x,1.3+n*.13,z,.84,.41,.76,n%2?0xaab09f:0xc2c2a6,parts.bough);
    rock(x+.2,.88+n*.08,z,.14,.25,.16,0xc59052,parts.bough);
   }
  }
  // A picking stage built into the fork, with pegged ladder, braces and chute legs.
  for(const x of [-1.5,1.5]){
   box(x,1.05,-2.85,.19,2.2,.19,0x716653,g);
   box(x,1.58,-2.23,.13,1.55,.17,0x8d7960,g).rotation.x=-.77;
  }
  for(let n=0;n<6;n++)box(0,2.12,-3.1+n*.26,3.3,.12,.23,0x9d855f,g);
  const ladder=group(-1.27,0,-1.05,g);ladder.rotation.x=-.33;
  for(const side of [-1,1])box(side*.29,1.15,0,.09,2.4,.09,0x9e896a,ladder);
  for(let n=0;n<6;n++)box(0,.27+n*.35,0,.57,.085,.08,0xb19971,ladder);
  for(const side of [-1,1])box(1.7+side*.37,.38,.35,.1,.74,.1,0x7f6952,g);
  parts.pod=group(1.7,3.71,-.92,g);
  parts.husks=[-1,1].map(side=>rock(side*.12,0,0,.31,.59,.38,0xc59147,parts.pod));
  parts.kernel=rock(1.7,.19,3.22,.13,.18,.14,0xdcc9a2,g);
  // The wooden grading chute delivers the seed to the lower, far end.
  for(const side of [-1,1])block(1.7+side*.52,.66,1,.15,.28,4,0x8b775b).rotation.x=.16;
  block(1.7,.55,1,1.01,.13,4,0x635a4a).rotation.x=.16;
 }else{
  if(s.kind>=14)buildFieldFind(s,parts,block,bodies);else buildOuterDiscovery(s,parts,block);
  if(mechanismKind(s)===8){
   parts.gateBody=solid(s.x,s.z,2.44*s.scale,.27*s.scale,s.angle);
   bodies.push(parts.gateBody);
  }
 }
 // Retain a player's existing cairn when loading an older save.
 const old=record.survey[s.id];if(old?.legacyCairn||(old?.marked&&old.mechanism===undefined))box(0,.9,3,.72,1.8,.76,bone,g);
 return parts;
}
function mechanismPose(t){
 const {site:s,parts}=t,e=record.survey[s.id],state=e?.mechanism??0;
 const progress=Math.max(0,Math.min(1,(elapsed-t.started)/.9));
 const ease=progress*progress*(3-2*progress),value=THREE.MathUtils.lerp(t.previous,state,ease);
 if(s.kind>=14){poseFieldFind(t,state,progress,ease);return}
 switch(mechanismKind(s)){
 case 0:{
  const shift=e?.bearingShift?1:0,bore=parts.bores[shift];
  parts.boreShift=shift;
  parts.grate.position.x=parts.flow.position.x=aqueductBay(s)+shift*3.2;
  parts.gateBody.x=bore.g.position.x;parts.gateBody.z=bore.g.position.z;
  const connected=record.aqueductLink===s.id&&shift===1;
  const grate=connected&&e.passageProved?1:value;
  setAqueductMouth(parts.bores[1],connected);
  parts.grate.position.y=2.7*grate;parts.flow.visible=value>.05;parts.flow.scale.z=4.6*Math.max(.001,value);
  poseLandmarkGate(parts,grate>.77);
  break;
 }
 case 1:
  parts.ribs.forEach((rib,i)=>{const side=i%2?1:-1;
   rib.rotation.z=side*(.41+(i===t.plucked?.24:.035)*Math.sin(progress*29-i*.62)*(1-progress));
  });break;
 case 3:parts.lamps.forEach((lamp,i)=>{
   lamp.visible=!!((e?.wicks??1)&(1<<i));lamp.scale.y=1+(i===t.wick?Math.sin(progress*16)*(1-progress)*.32:0);
  });break;
 case 4:{
  const toward=Math.atan2(s.x-peak.x,s.z-peak.z)-s.angle;
  parts.needle.rotation.y=toward+(1-value)*Math.PI*.72;break;
 }
 case 5:parts.shutter.position.y=1.75+value*2.13;parts.fire.visible=value>.12;parts.handle.rotation.x=.85*value-.4;parts.weight.position.y=4.62-value*2.15;break;
 case 6:{
  parts.bough.rotation.z=state===1?Math.sin(progress*25)*(1-progress)*.13:0;
  const drop=state===2?1:progress,fall=Math.min(1,drop/.48),roll=Math.max(0,(drop-.48)/.52);
  parts.pod.position.set(1.7,state?3.71-2.68*fall*fall-.6*roll:3.71,state?-.92+roll*4.1:-.92);
  parts.pod.rotation.x=state?roll*7:0;
  const split=state===2?(t.previous===2?1:ease):0;
  parts.husks.forEach((h,i)=>{const side=i?1:-1;h.position.x=side*(.12+split*.4);h.rotation.z=-side*split*.95});
  parts.kernel.visible=state===2;break;
 }
 case 7:{
  const bearing=e?.waterSight&&parts.waterBearing!==null?parts.waterBearing:parts.bearing;
  parts.lens.rotation.y=(bearing-s.angle)+(1-value)*1.09;break;
 }
 case 8:
  parts.grate.position.y=2.17*value;parts.flow.scale.z=.25+1.35*value;
  parts.flow.visible=value>.05;poseLandmarkGate(parts,value>.98);break;
 case 9:
  parts.sieve.position.x=Math.sin(ease*turn*2)*Math.sin(Math.PI*ease)*.25;
  parts.sieve.rotation.x=.18*value;
  parts.grit.position.y=.1+(1-value)*1.36;
  parts.grit.visible=value>.13;break;
 case 10:{
  const y=1.18+3.05*value;
  parts.basket.position.y=y;parts.weight.position.y=3.7-2.7*value;
  parts.cable.position.y=(y+.38+4.95)*.5;parts.cable.scale.y=4.95-y-.38;
  parts.crank.rotation.z=value*turn*1.5;break;
 }
 case 11:
  parts.plate.position.y=2.66-1.21*value;
  parts.handle.rotation.y=value*turn*1.65;
  parts.fruit.scale.y=1-.66*value;
  parts.juice.visible=value>.78;break;
 }
}
function poseLandmarkGate(parts,open){
 // Lift the collision footprint clear along with the grate.
 if(open===!!parts.open)return;
 parts.open=open;
 if(open)obstacles=obstacles.filter(o=>o!==parts.gateBody);
 else obstacles.push(parts.gateBody);
}
function bearingDirection(angle){
 return landDirections[(12-Math.round(angle/(Math.PI/4)))%8];
}
function landmarkLabel(s){
 const state=record.survey[s.id]?.mechanism||0;
 if(s.kind===15)return state?'E · Set the slab back':'E · Lift the loose slab';
 if(s.kind===16)return state?'E · Wind up line':'E · Drop the sounding weight';
 return 'E · '+[state?'Lower sluice':'Raise sluice','Pluck rib','Sound pipe','Light next wick',state?'Turn dial away':'Sight the tower',state?'Close damper':'Draw kiln damper',state===1?'Crack windfall':state===2?'Tap empty husk':'Shake seed bough',
  state&&!record.survey[s.id]?.waterSight?'Park sighting lens':'Sight the next station',state?'Lower weir gate':'Raise weir gate',state?'Reload sieve':'Shake lime sieve',state?'Lower sample basket':'Hoist sample basket',state?'Reload fruit press':'Press fruit'][mechanismKind(s)];
}
function useLandmark(t,part){
 const {site:s}=t,entry=record.survey[s.id];if(!entry)return;
 if(elapsed-t.started<.9&&s.kind!==2)return;
 // The sluice can be operated from either side. Let a player standing directly
 // beneath it step clear before lowering the bars.
 if(t.parts.gateBody&&entry.mechanism){
  const b=t.parts.gateBody,dx=hero.position.x-b.x,dz=hero.position.z-b.z;
  if(Math.abs(dx*b.cos-dz*b.sin)<b.w/2+.35&&Math.abs(dx*b.sin+dz*b.cos)<b.d/2+.35)return;
 }
 if(entry.marked&&entry.mechanism===undefined)entry.legacyCairn=true;
 t.previous=entry.mechanism||0;t.started=elapsed;
 if(s.kind===7&&part==='water'){
  entry.waterSight=true;entry.mechanism=1;
 }else if(s.kind===7&&entry.waterSight){
  entry.waterSight=false;entry.mechanism=1;
 }else if(s.kind===2){
  soundOrganPipe(s);
  if(t.regionalInterior?.style==='observatory')entry.organPressureUntil=record.fieldMinutes+24;
 }
 else if(s.kind===3){t.wick=part;entry.wicks=(entry.wicks??1)^(1<<part);entry.mechanism=1}
 else if(s.kind===1){t.plucked=part;entry.mechanism=1}
 else if(s.kind===6)entry.mechanism=Math.min(2,t.previous+1);
 else entry.mechanism=1-t.previous;
 if(mechanismKind(s)===8)markWeirGateChange(weirRoute(s),t.previous,entry.mechanism);
 if(s.kind===16&&entry.mechanism)soundWell(s);
 if(s.kind===0){
  record.aqueductLink??=s.id;entry.bearingWorked=true;
  if(audio)playFoley('chain',audio.currentTime,175,.21);
 }else if(s.kind!==2&&s.kind<14)tone(s.kind===1?127+Math.floor(part/2)*29:[88,183,0,427,210,72,246,310,75,117,64,105][mechanismKind(s)],s.kind===1?1.1:.48,s.kind===5||s.kind>=8?'triangle':'sine');
 if(s.kind===7&&entry.mechanism){
  const angle=entry.waterSight?t.parts.waterBearing:t.parts.bearing;
  const subject=entry.waterSight?'Weir':'Station';
  entry.sighting=bearingDirection(angle);
  noteFieldBearing(s.id+'/'+subject,s.name,angle,subject+' through the lens.');
  tell((entry.waterSight?'Weir bearing · ':'Station bearing · ')+entry.sighting);
 }
 entry.marked=true;entry.mechanism??=1;saveBasin();mechanismPose(t);
}
function streamTiles(p){
 const i=Math.floor(p.x/tileSize+.5),j=Math.floor(p.z/tileSize+.5);
 const cellX=Math.floor(p.x/12),cellZ=Math.floor(p.z/12),focusX=(cellX+.5)*12,focusZ=(cellZ+.5)*12;
 if(cellX===lastGroundCellX&&cellZ===lastGroundCellZ&&i===tileX&&j===tileZ)return;
 lastGroundCellX=cellX;lastGroundCellZ=cellZ;
 if(i===tileX&&j===tileZ){
  for(const t of loadedTiles.values())terrainDetail(t,focusX,focusZ);
  return;
 }
 prepareTerrainFrontier(i,j);pruneWeirRoutes(i,j);pruneAqueductLines(i,j);tileX=i;tileZ=j;
 for(const [key,t] of loadedTiles)if(Math.abs(t.i-i)>2||Math.abs(t.j-j)>2){
 if(t.landmarkFade)unregisterFarLandmark(t.landmarkFade);
 grassPatches.delete(t.root);world.remove(t.root);t.root.traverse(o=>{if(o.userData.grass)o.geometry.dispose();if(o.isInstancedMesh)o.dispose();if(o.userData.waterSurface||o.userData.terrainGeometry)o.geometry.dispose();if(o.userData.cutAperture){o.material.map.dispose();o.material.dispose()}if(o.userData.temporary){o.geometry.dispose();o.material.dispose()}});
 if(t.bodies.length)obstacles=obstacles.filter(o=>!t.bodies.includes(o));
 if(t.controls)targets=targets.filter(o=>!t.controls.includes(o));loadedTiles.delete(key);
 }
 resolveFordWashouts(i,j);
 for(let a=i-2;a<=i+2;a++)for(let b=j-2;b<=j+2;b++){
 const key=a+','+b,existing=loadedTiles.get(key);if(existing){terrainDetail(existing,focusX,focusZ);continue}
 const root=group(),s=remoteSite(a,b),t={i:a,j:b,root,site:s,bodies:[],weirRoutes:tileWeirRoutes(a,b)};
 if(s?.kind===8||s?.kind===13)s.angle=weirPoint(weirRoute(s),0).yaw;
 sampleTerrain(t);loadedTiles.set(key,t);buildFrontierTide(t);buildFrontierPools(t);buildAqueductReaches(t);buildFrontierSites(t);
 buildWeirWater(t);dressRegion(t);buildWatershedProps(t);buildFrontierEcology(t);
 terrainDetail(t,focusX,focusZ);tickPearSeason(t);
 buildWetlandHabitat(t);buildCurrentFlecks(t);buildStreamTimber(t);buildFieldWildlife(t);planFieldShoal(t);
 if(!s){buildFieldHabitats(t);syncThroughRoadTile(t,key);buildGeneratedFrontierObjects(t);continue}
 t.parts=buildLandmark(s,root,t.bodies);
 // The fade ends before the two-tile streaming ring can evict the site.
 const landmarkRadius=(s.kind===0?Math.max(9,s.count*1.65):10)*s.scale;
 t.landmarkFade=registerFarLandmark(t.parts.g,{radius:landmarkRadius,fadeStart:99,fadeEnd:132});
 t.started=-10;t.previous=record.survey[s.id]?.mechanism||0;mechanismPose(t);
 t.trail=group(0,0,0,root);
 for(let k=0;k<4;k++)rock(0,0,0,.56,.24+k*.06,.44,0xc4b299,t.trail);
 layTrail(t);
 t.controls??=[];
 const control=(x,z,r,label,part)=>{
  const cs=Math.cos(s.angle),sn=Math.sin(s.angle);
  target(s.x+(x*cs+z*sn)*s.scale,s.z+(z*cs-x*sn)*s.scale,label,()=>useLandmark(t,part),r*s.scale);
  t.controls.push(targets.at(-1));
 };
 if(s.kind===0){
  for(const side of [-1,1])for(const index of [0,1])
   control(aqueductBay(s)+index*3.2,side*1.55,1.65,()=>t.parts.boreShift===index?landmarkLabel(s):'');
 }else if(s.kind===3){
  for(let n=0;n<s.count;n++){
   const a=n*turn/s.count;
   control(5*Math.cos(a),3.3*Math.sin(a),2.6,()=>t.parts.lamps[n].visible?'E · Snuff wick':'E · Light wick',n);
  }
 }else if(s.kind===1){
  t.parts.ribs.forEach((rib,n)=>control(rib.position.x,rib.position.z,2.2,()=>landmarkLabel(s),n));
 }else if(mechanismKind(s)===8){
  for(const side of [-1,1])control(0,side*2.5,2.7,()=>landmarkLabel(s));
 }else if(s.kind!==14){
  const x=s.kind===5?1.97:s.kind===6?1.7:0;
  control(x,3,s.kind===2?Math.hypot(s.count*.675,3)+1:3.2,()=>landmarkLabel(s));
 }
 if(s.kind===7&&t.parts.waterBearing!==null)
  control(0,-2.35,2.15,()=> 'E · Take weir bearing','water');
 t.target=t.controls[0];
 if(s.kind===5){
  box(-1.45,1.02,.30,.68,1.73,.12,0x57453a,t.parts.g);
  registerFieldBuilding(t.parts.g,{id:'kiln-house/'+s.id,role:'firewatch',front:.42,doorX:-1.45},t);
 }
 if(s.kind===6)
  registerFieldBuilding(t.parts.g,{id:'seed-loft/'+s.id,role:'loft',site:s.id,verb:'Climb to',front:-1.05,doorX:-1.27},t);
 if(s.kind===0){
  const mark=t.parts.mark;
  target(mark.x,mark.z,()=>aqueductView?'E · Step back':'E · Take bearing',()=>{
   if(aqueductView){aqueductView.actor.visible=true;aqueductView=null;fieldCamera.actor=null;return}
   const entry=recordAqueductVisit(s);entry.bearingTaken=true;record.aqueductLink??=s.id;mechanismPose(t);chartSelection=s.id;saveBasin();
   noteFieldBearing(s.id+'/'+(entry.bearingShift||0),s.name,Math.atan2(peak.x-mark.x,peak.z-mark.z),
    entry.bearingShift?'From the nail. Grate one bay over.':'From the nail. Grate under the near arch.');
   aqueductView={actor:hero,world,mark,x:hero.position.x,z:hero.position.z};resetOrbit();
  },1.3);
  t.controls.push(targets.at(-1));
 }
 buildFieldShelter(t);
 buildFieldHabitats(t);
 buildRegionalInteriorEntrances(t);
 syncThroughRoadTile(t,key);
 buildGeneratedFrontierObjects(t);
 }
}
function buildGeneratedFrontierObjects(t){
 buildConfluenceLandmarks(t);
 buildFrontierWorks(t);
 buildFrontierDiscoveries(t);
}
function layTrail(t){
 const entry=record.survey[t.site.id],trail=t.trail;
 trail.visible=!!entry?.trail;
 if(!trail.visible)return;
 trail.children.forEach((stone,i)=>{
 const r=8+i*2.7,x=t.site.x+r*Math.sin(entry.trail.angle),z=t.site.z+r*Math.cos(entry.trail.angle);
 stone.position.set(x,sandHeight(x,z)+.09,z);
 });
}
/** @type {[string, string, number, string][]} */
const watershedSurveyFeatures=[
 ['spring','Spring',8,'spring'],['ford','Ford',7,'crossing'],['spill','Stepping stones',7,'spill']
];
const watershedChartRoutes=new WeakMap();
let lastWatershedReading;
function watershedChartEdges(route){
 let chart=watershedChartRoutes.get(route);
 if(chart)return chart;
 // Fixed-length readings keep the journal to one bit mask per route leg.
 chart=watershedRouteNetwork(route).edges.map(edge=>{
  const points=edge.points,distances=[0];
  for(let i=1;i<points.length;i++)
   distances.push(distances[i-1]+Math.hypot(points[i].x-points[i-1].x,points[i].z-points[i-1].z));
  const length=distances.at(-1),count=Math.min(30,Math.ceil(length/5));
  let segment=1;
  function pointAt(distance){
   if(distance<=0)return points[0];
   if(distance>=length)return points.at(-1);
   while(distances[segment]<=distance)segment++;
   const a=points[segment-1],b=points[segment],t=(distance-distances[segment-1])/(distances[segment]-distances[segment-1]);
   return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t};
  }
  const cells=[];
  for(let i=0;i<count;i++){
   const start=length*i/count,end=length*(i+1)/count;
   const path=[pointAt(start)];
   const center=pointAt((start+end)*.5);
   for(let j=1;j<points.length-1;j++)if(distances[j]>start&&distances[j]<end)path.push(points[j]);
   path.push(pointAt(end));
   cells.push({center,path,bit:1<<i});
  }
  return {edge,cells};
 });
 watershedChartRoutes.set(route,chart);
 return chart;
}
function surveyWatershed(p){
 const moved=!lastWatershedReading||lastWatershedReading.x!==p.x||lastWatershedReading.z!==p.z;
 if(!moved)return;
 lastWatershedReading={x:p.x,z:p.z};
 watchFordWashouts(p);
 let changed=false,reading=null,range=2.7;
 for(const t of loadedTiles.values()){
  const site=t.site;
  if((site?.kind!==8&&site?.kind!==13)||Math.abs(p.x-site.x)>65||Math.abs(p.z-site.z)>85)continue;
  const route=weirRoute(site),{places}=watershedRouteNetwork(route);
  for(const [place,label,radius,key] of watershedSurveyFeatures){
   const id='watershed/'+site.id+'/'+key;
   if(record.survey[id])continue;
   const point=places[place],mark=weirPoint(route,route[key]);
   if(Math.min(Math.hypot(p.x-point.x,p.z-point.z),Math.hypot(p.x-mark.x,p.z-mark.z))>radius)continue;
   record.survey[id]={name:site.name+' · '+label,x:mark.x,z:mark.z};
   changed=true;
  }
  for(const {edge,cells} of watershedChartEdges(route))for(const {center,bit} of cells){
   const distance=Math.hypot(p.x-center.x,p.z-center.z);
   if(distance>=range)continue;
   range=distance;reading={site,edge,bit};
  }
 }
 if(reading){
  const {site,edge,bit}=reading,known=(record.watershedReadings??={})[site.id]??={};
  const old=known[edge.id]||0;
  if(!(old&bit)){known[edge.id]=old|bit;changed=true}
 }
 if(changed)saveBasin();
}
function drawWatershedChart(ctx,X,Z,w,h,p){
 let shown=false,water=false;
 ctx.save();ctx.lineWidth=2.2;ctx.lineCap='round';ctx.lineJoin='round';
 const pad=Math.abs(X(110)-X(0));
 for(const [id,known] of Object.entries(record.watershedReadings??{})){
  const [,i,j]=id.split('/').map(Number);
  const tx=X(i*tileSize),tz=Z(j*tileSize);
  if(tx< -pad||tx>w+pad||tz< -pad||tz>h+pad)continue;
  const route=weirRoute(remoteSite(i,j));
  if(!route)continue;
  for(const {edge,cells} of watershedChartEdges(route)){
   if(!known[edge.id])continue;
   const strokes=cells.filter(({bit,path})=>{
    if(!(known[edge.id]&bit))return false;
    return !path.every(q=>X(q.x)< -2)&&!path.every(q=>X(q.x)>w+2)&&
     !path.every(q=>Z(q.z)< -2)&&!path.every(q=>Z(q.z)>h+2);
   });
   if(!strokes.length)continue;
   const nearby=strokes.some(({center})=>Math.hypot(p.x-center.x,p.z-center.z)<17);
   const condition=nearby?watershedEdgeCondition(route,edge):null;
   const flooded=condition&&!condition.passable;
   shown=true;water||=!!flooded;
   ctx.strokeStyle=flooded?'#9bcacc':'#d1b681';
   ctx.setLineDash(flooded?[3,4]:[]);
   ctx.beginPath();
   for(const {path} of strokes){
    ctx.moveTo(X(path[0].x),Z(path[0].z));
    for(let k=1;k<path.length;k++)ctx.lineTo(X(path[k].x),Z(path[k].z));
   }
   ctx.stroke();
  }
 }
 ctx.restore();
 return water?' · Surveyed paths · Dashed where flooded':shown?' · Surveyed paths':'';
}
function surveyDesert(p,dt){
 streamTiles(p);
 surveyWatershed(p);
 surveyChartWater(p);
 tickSeasonLeaves(p,dt);
 const waterTick=Math.floor(elapsed*9);
 const weather=groundWeatherState();
 tickFieldShoals(p);
 tickFieldMigration(p,dt);
 for(const t of loadedTiles.values()){
  refreshGroundWeather(t,weather);
  tickWindEcology(t,p);
  tickPearSeason(t);
  tickFieldWildlife(t,p,dt);
  tickFrontierTide(t);
  tickFrontierPoolLevels(t);
  tickWetlandHabitat(t,p,dt);
  tickFieldLogCrossing(t,p);
  tickFrontierSites(t,p,dt);
  tickFrontierWorks(t,p,dt);
  tickFrontierDiscoveries(t,p);
  if(t.weirRoutes.length){
   tickDistricts(t,p,dt);
   if(t.currentFlecks)runCurrentFlecks(t,waterTick);
   tickStreamTimber(t,p,dt);
   if(t.springFalls&&t.fallTick!==waterTick){
    t.fallTick=waterTick;
    for(const fall of t.springFalls)if(Math.hypot(p.x-fall.frame.position.x,p.z-fall.frame.position.z)<125)
     poseSpringFall(fall,waterTick);
   }
  }
 }
 for(const t of loadedTiles.values())if(t.site?.kind===0&&t.parts.boreShift!==Number(Boolean(record.survey[t.site.id]?.bearingShift)))
  mechanismPose(t);
 for(const t of loadedTiles.values())if(t.site&&t.started>=0){
  mechanismPose(t);if(elapsed-t.started>=.91)t.started=-10;
 }
 const workingPlace=settlementPlace(p)||closeFreightPlace(p);
 const nearby=workingPlace||sites.find(s=>Math.hypot(p.x-s.x,p.z-s.z)<13)||
 (Math.hypot(p.x-peak.x,p.z-peak.z)<19?{...peak,name:'Inverted pyramid',id:'peak'}:null);
 let s=nearby;
 if(!s)for(const t of loadedTiles.values())if(t.site&&Math.hypot(p.x-t.site.x,p.z-t.site.z)<14){s=t.site;break}
 if(currentLandmark&&currentLandmark!==s?.id){
 const last=record.survey[currentLandmark];
 if(last?.approach!==undefined){
 last.trail={angle:last.approach};delete last.approach;saveBasin();
 const t=[...loadedTiles.values()].find(t=>t.site?.id===currentLandmark);if(t)layTrail(t);
 }}
 if(s&&currentLandmark!==s.id){
 const known=record.survey[s.id];currentLandmark=s.id;
 if(!known){record.survey[s.id]={name:s.name,x:s.x,z:s.z};saveBasin()}
 if(workingPlace)$('area').textContent=workingPlace.name;
 if(s.kind===0)recordAqueductVisit(s);
 if(s.kind===14&&!record.survey[s.id].mechanism){
  const t=loadedTiles.get(Math.floor(s.x/tileSize+.5)+','+Math.floor(s.z/tileSize+.5));
  if(t){t.previous=0;t.started=elapsed;record.survey[s.id].mechanism=1;saveBasin()}
 }
 if(s.kind!==undefined){record.survey[s.id].approach=Math.atan2(p.x-s.x,p.z-s.z);$('area').textContent=s.name;}
 }else if(!s&&currentLandmark){
 currentLandmark=null;if(!visit)$('area').textContent=Math.hypot(p.x,p.z)>105?'The outer sands':'The salt basin';
 }
}
function openChart(){
 resetOrbit();
 selectFieldNotebook(false);
 overlay='chart';keys.clear();const dialog=$('chart');dialog.showModal();
 if(!record.survey[chartSelection])chartSelection='shore';
 drawChart();
}
function cycleChart(offset){
 if(fieldNotebookOpen){
  const count=visibleFieldNotes().length;
  if(count)fieldNotebookPage=(fieldNotebookPage+offset+count)%count;
  drawChart();return;
 }
 const ids=Object.keys(record.survey);
 chartSelection=ids[(ids.indexOf(chartSelection)+offset+ids.length)%ids.length];drawChart();
}
function closeChart(){if(!fieldNotebookOpen)rememberMapStop();overlay='';$('chart').close();keys.clear();$('closechart').blur()}
const chartWaterPitch=3,chartWaterRadius=12;
let lastChartWaterReading=null;
function surveyChartWater(p){
 if(phase!=='desert')return;
 const east=Math.round(p.x/(2*chartWaterPitch)),north=Math.round(p.z/(2*chartWaterPitch));
 const reading=east+','+north;
 if(lastChartWaterReading===reading)return;
 lastChartWaterReading=reading;
 let changed=false;
 let cells=record.chartWater;
 const sample={};
 // Only record water from the immediate survey area. The streaming ring
 // and the chart's destination can both extend well beyond it.
 for(let j=2*north-4;j<=2*north+4;j++)for(let i=2*east-4;i<=2*east+4;i++){
  const x=i*chartWaterPitch,z=j*chartWaterPitch;
  if((x-p.x)**2+(z-p.z)**2>chartWaterRadius**2)continue;
  const key=i+','+j;
  if(cells?.[key])continue;
  const tile=loadedTiles.get(Math.floor(x/tileSize+.5)+','+Math.floor(z/tileSize+.5));
  if(!tile)continue;
  const wellWithinOasis=Math.abs(x+6)<7&&Math.abs(z-8.4)<4;
  if(!wellWithinOasis&&!tile.frontierTide&&!tile.frontierPools?.length&&!tile.streamWater?.length&&
   !tile.parts?.poolWater&&!tile.root.userData.water)continue;
  if(fieldWaterBody(x,z,sample)<=.025)continue;
  const kind=sample.kind;
  if(kind!=='pool'&&kind!=='oasis'&&kind!=='tarn'&&kind!=='tide'&&kind!=='stream')continue;
  cells??=record.chartWater={};
  cells[key]=kind==='stream'?1:2;
  changed=true;
 }
 if(changed)saveBasin();
}

function drawChartWater(ctx,X,Z,w,h,scale){
 const cells=record.chartWater;
 if(!cells)return '';
 const basins=new Path2D(),streams=new Path2D();
 const half=Math.max(.8,chartWaterPitch*scale/2);
 let basinShown=false,streamShown=false;
 for(const key in cells){
  const [i,j]=key.split(',').map(Number);
  const x=X(i*chartWaterPitch),z=Z(j*chartWaterPitch);
  if(x< -half||x>w+half||z< -half||z>h+half)continue;
  if(cells[key]===2){
   basins.rect(x-half,z-half,2*half,2*half);
   basinShown=true;
  }else{
   streamShown=true;
   streams.moveTo(x,z);
   streams.lineTo(x+.01,z);
   for(const [di,dj] of [[1,0],[0,1],[1,1],[-1,1]]){
    if(!cells[(i+di)+','+(j+dj)])continue;
    streams.moveTo(x,z);
    streams.lineTo(X((i+di)*chartWaterPitch),Z((j+dj)*chartWaterPitch));
   }
  }
 }
 ctx.save();
 ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip();
 ctx.fillStyle='#436d70';ctx.fill(basins);
 ctx.strokeStyle='#80abb4';ctx.lineWidth=Math.max(1.3,1.2*scale);ctx.lineCap='round';ctx.stroke(streams);
 ctx.restore();
 return basinShown&&streamShown?' · Surveyed waters and streams':basinShown?' · Surveyed waters':streamShown?' · Surveyed streams':'';
}

// Sample once per grid vertex, only on a chart redraw. Both faces use the terrain's diagonal.
function drawChartRelief(ctx,w,h,mx,mz,scale){
 const cols=Math.ceil(w/12),rows=Math.ceil(h/12),sx=w/cols,sz=h/rows;
 const interval=scale>=.8?2:scale>=.22?4:8;
 const samples=[];
 for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
  const u=i*sx,v=j*sz,x=mx+(u-w/2)/scale,z=mz+(v-h/2)/scale;
  samples.push({u,v,y:sandHeight(x,z),shore:lakeDistance(x,z)-1});
 }
 const coast=new Path2D(),water=new Path2D(),minor=new Path2D(),major=new Path2D();
 function cross(a,b,field,value){
  const t=(value-a[field])/(b[field]-a[field]);
  return {u:a.u+(b.u-a.u)*t,v:a.v+(b.v-a.v)*t};
 }
 function face(a,b,c){
  const ring=[a,b,c],wet=[],edge=[];
  for(let i=0;i<3;i++){
   const p=ring[i],q=ring[(i+1)%3];
   if(p.shore<0)wet.push(p);
   if((p.shore<0)!==(q.shore<0)){
    const at=cross(p,q,'shore',0);wet.push(at);edge.push(at);
   }
  }
  if(wet.length){
   water.moveTo(wet[0].u,wet[0].v);
   for(let i=1;i<wet.length;i++)water.lineTo(wet[i].u,wet[i].v);
   water.closePath();
   if(edge.length===2){coast.moveTo(edge[0].u,edge[0].v);coast.lineTo(edge[1].u,edge[1].v)}
  }
  const lo=Math.min(a.y,b.y,c.y),hi=Math.max(a.y,b.y,c.y);
  for(let n=Math.floor(lo/interval)+1;n*interval<=hi;n++){
   const y=n*interval,pen=n%3===0?major:minor;
   let start=null;
   for(let i=0;i<3;i++){
    const p=ring[i],q=ring[(i+1)%3];if((p.y<y)===(q.y<y))continue;
    const at=cross(p,q,'y',y);
    if(start){pen.moveTo(start.u,start.v);pen.lineTo(at.u,at.v)}else start=at;
   }
  }
 }
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
  const k=j*(cols+1)+i,a=samples[k],b=samples[k+1],c=samples[k+cols+1],d=samples[k+cols+2];
  face(a,b,c);face(d,c,b);
 }
 ctx.save();ctx.lineWidth=1;ctx.strokeStyle='#5d5944';ctx.stroke(minor);
 ctx.strokeStyle='#807657';ctx.stroke(major);
 ctx.fillStyle='#436d70';ctx.fill(water);ctx.strokeStyle='#74918a';ctx.stroke(coast);ctx.restore();
 return interval;
}
function drawChart(){
 if(fieldNotebookOpen){drawFieldNotebook();return}
 const c=$('mapcanvas'),ctx=c.getContext('2d'),p=hero.position,d=record.survey[chartSelection],w=c.width,h=c.height;
 $('chartname').textContent=d.name+'  ·  '+fieldAlmanac();
 // Survey distances are paces east and north from the permanent shore benchmark.
 const origin=record.survey.shore,plotH=h-44;
 const midX=(p.x+d.x)/2,midZ=(p.z+d.z)/2;
 const scale=Math.min(2.1,(w-160)/(Math.abs(p.x-d.x)||1),(plotH-86)/(Math.abs(p.z-d.z)||1));
 const X=x=>w/2+(x-midX)*scale,Z=z=>plotH/2+(z-midZ)*scale;
 ctx.fillStyle='#20231f';ctx.fillRect(0,0,w,h);
 const contourInterval=drawChartRelief(ctx,w,plotH,midX,midZ,scale);ctx.strokeStyle='#424537';
 const waterLegend=drawChartWater(ctx,X,Z,w,plotH,scale);
 const spacing=Math.pow(2,Math.ceil(Math.log2(48/scale)));
 const gridStart=(min,base)=>base+Math.floor((min-base)/spacing)*spacing;
 for(let x=gridStart(midX-w/2/scale,origin.x);X(x)<w;x+=spacing){ctx.beginPath();ctx.moveTo(X(x),0);ctx.lineTo(X(x),plotH);ctx.stroke()}
 for(let z=gridStart(midZ-plotH/2/scale,origin.z);Z(z)<plotH;z+=spacing){ctx.beginPath();ctx.moveTo(0,Z(z));ctx.lineTo(w,Z(z));ctx.stroke()}
 drawLearnedRoad(ctx,X,Z);
 const routeLegend=drawWatershedChart(ctx,X,Z,w,plotH,p);
 const throughLegend=drawThroughRoadChart(ctx,X,Z,w,plotH);
 ctx.strokeStyle='#bb9d61';ctx.setLineDash([3,6]);ctx.beginPath();ctx.moveTo(X(p.x),Z(p.z));ctx.lineTo(X(d.x),Z(d.z));ctx.stroke();ctx.setLineDash([]);
 for(const s of Object.values(record.survey)){ctx.fillStyle='#bb9d61';ctx.fillRect(X(s.x)-2,Z(s.z)-2,5,5)}
 ctx.font='600 26px Register, sans-serif';
 const nameWidth=Math.min(w-20,Math.ceil(ctx.measureText(d.name).width));
 const labelX=Math.round(Math.max(6,Math.min(w-nameWidth-6,X(d.x)+9)));
 const labelY=Math.round(Math.max(32,Math.min(plotH-6,Z(d.z)-10)));
 ctx.strokeStyle='#20231f';ctx.lineWidth=2;ctx.lineJoin='round';
 ctx.strokeText(d.name,labelX,labelY,w-20);
 ctx.fillStyle='#ffe4a8';ctx.fillText(d.name,labelX,labelY,w-20);
 ctx.save();ctx.translate(X(p.x),Z(p.z));ctx.rotate(-viewAngle);ctx.fillStyle='#a4d6c6';ctx.beginPath();ctx.moveTo(0,-8);ctx.lineTo(5,6);ctx.lineTo(0,3);ctx.lineTo(-5,6);ctx.fill();ctx.restore();
 ctx.font='600 26px Register, sans-serif';
 const intervalLabel='Contours  '+contourInterval+' paces';
 ctx.strokeText(intervalLabel,12,58);
 ctx.fillStyle='#f5e6bc';ctx.fillText('N',12,29);
 ctx.beginPath();ctx.moveTo(44,8);ctx.lineTo(52,20);ctx.lineTo(46,20);ctx.lineTo(46,30);ctx.lineTo(42,30);ctx.lineTo(42,20);ctx.lineTo(36,20);ctx.fill();
 ctx.fillText(intervalLabel,12,58);drawSurveyRule(ctx,w,scale);
 function bearings(point){
  const east=Math.round(point.x-origin.x),north=Math.round(origin.z-point.z);
  return Math.abs(east)+(east<0?'W':'E')+'  '+Math.abs(north)+(north<0?'S':'N');
 }
 const here=bearings(p),there=bearings(d);
 ctx.fillStyle='#29312b';ctx.fillRect(0,plotH,w,44);
 ctx.fillStyle='#82836a';ctx.fillRect(0,plotH,w,2);
 ctx.font='600 28px Register, sans-serif';ctx.fillStyle='#c4ebda';ctx.fillText('You   '+here,12,plotH+31,w*.48-12);
 ctx.fillStyle='#ffdf9c';ctx.fillText('Mark   '+there,w*.5,plotH+31,w*.48);
 c.setAttribute('aria-label','Survey coordinates in paces from the far shore. You: '+here+'. '+d.name+': '+there);
 const dx=d.x-p.x,dz=d.z-p.z,dir=bearingDirection(Math.atan2(dx,dz));
 $('maplegend').textContent='You ◆   ·   '+Math.round(Math.hypot(dx,dz))+' paces '+dir+' to '+d.name+(d.sighting?(d.waterSight?' · Weir sighted ':' · Station sighted ')+d.sighting+' from lens':'')+(d.copiedBearing?' · Tower bearing '+d.copiedBearing:'')+waterLegend+routeLegend+throughLegend;
}
document.getElementById('closechart').onclick=closeChart;
document.getElementById('chart').oncancel=e=>{e.preventDefault();closeChart()};

document.getElementById('chartprev').onclick=()=>cycleChart(-1);
document.getElementById('chartnext').onclick=()=>cycleChart(1);
