'use strict';

const frontierCatalog={
 cirque:{name:'The slate cirques',soil:0x77858b,shadow:0x434e59,sky:0xa6b5bf,night:0x3c475c,finds:[13,16,0,9]},
 frostwood:{name:'The larch barrens',soil:0x8d896d,shadow:0x414739,sky:0xa3aeaa,night:0x374554,finds:[13,6,3,8]},
 needle:{name:'The needle ridges',soil:0xb29a7b,shadow:0x766458,sky:0xa9a4ae,night:0x393a58,finds:[2,9,4,0]},
 tidal:{name:'The wash flats',soil:0x96988b,shadow:0x56584e,sky:0x8faaa7,night:0x374e57,finds:[15,8,16,14]},
 canopy:{name:'The high wood',soil:0x7e795b,shadow:0x394438,sky:0x94a895,night:0x334650,finds:[6,1,3,14]}
};
const frontierTypes=Object.keys(frontierCatalog),frontierSpan=384;
let frontierSeed=-1;
const frontierCenters=new Map();
let frontierColors;
let fieldSoilMaterials;

function initFrontierSave(){
 const terrain=record.terrain??={provinces:{},habits:{}};
 if(terrain.outerVersion>=2)return;
 terrain.provinces??={};terrain.habits??={};
 const surveyed=Object.fromEntries(Object.keys(terrain.provinces).map(key=>[key,1]));
 // Keep streamed ground at the generation used when the cartridge surveyed it.
 if(terrain.outerVersion===1)terrain.legacyFrontierRelief=surveyed;
 else terrain.legacyOuter=surveyed;
 terrain.outerVersion=2;
}

function outerProvinceCell(i,j){
 if(frontierSeed!==record.seed){frontierSeed=record.seed;frontierCenters.clear()}
 const key=i+','+j,stored=frontierCenters.get(key);
 if(stored)return stored;
 const moisture=climateNoise(i*.52+19,j*.52-7,3071);
 const drainage=climateNoise(i*.61-23,j*.61+13,3074);
 const cold=climateNoise(i*.49+43,j*.49-38,3084);
 const isUpland=Math.abs(i)+Math.abs(j)>1&&cold>.59;
 const kind=isUpland?(drainage>.49?'cirque':'frostwood'):moisture<.45?'needle':drainage>.50?'canopy':'tidal';
 // A ridge or a swale can cross climates. Neither is rolled by the plant model.
 const relief=climateNoise(i*.58+9,j*.58+53,3079);
 const angle=tileNoise(i,j,3057)*Math.PI*2;
 const exposure=climateNoise(i*.63+39,j*.63-61,3081);
 const source={kind,relief,moisture,drainage,exposure,x:i*frontierSpan+(tileNoise(i,j,3052)-.5)*137,
  z:j*frontierSpan+(tileNoise(i,j,3053)-.5)*137,radius:263+tileNoise(i,j,3054)*39,
  sine:Math.sin(angle),cosine:Math.cos(angle)};
 frontierCenters.set(key,source);
 if(frontierCenters.size>180)frontierCenters.delete(frontierCenters.keys().next().value);
 return source;
}

function legacyFrontierFade(x,z,saved=record.terrain?.legacyOuter){
 if(!saved)return 1;
 const a=provinceAt(x),b=provinceAt(z);
 if(saved[a+','+b])return 0;
 const dx=x-a*provinceSpan,dz=z-b*provinceSpan;
 const sx=Math.sign(dx),sz=Math.sign(dz);
 let distance=27;
 if(Math.abs(dx)>69&&saved[(a+sx)+','+b])distance=96-Math.abs(dx);
 if(Math.abs(dz)>69&&saved[a+','+(b+sz)])distance=Math.min(distance,96-Math.abs(dz));
 if(Math.abs(dx)>69&&Math.abs(dz)>69&&saved[(a+sx)+','+(b+sz)])
  distance=Math.min(distance,Math.hypot(96-Math.abs(dx),96-Math.abs(dz)));
 return blendAt(distance,0,27);
}

function frontierLand(x,z){
 // The original survey, lake, reed gate and the established lane to chalk
 // stay outside the new province system.
 const reach=blendAt(Math.max(Math.abs(x)-255,z-162,-z-850),0,105);
 if(!reach)return null;
 const fade=legacyFrontierFade(x,z)*reach;
 if(!fade)return null;
 const i=Math.floor(x/frontierSpan+.5),j=Math.floor(z/frontierSpan+.5);
 const samples=[];
 let primary=null,first=0;
 for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++){
  const cell=outerProvinceCell(a,b),dx=x-cell.x,dz=z-cell.z;
  if(Math.abs(dx)>cell.radius+20||Math.abs(dz)>cell.radius+20)continue;
  const boundary=cell.radius+16*Math.sin(x*.017+z*.024+cell.sine*1.6);
  const weight=1-blendAt(Math.hypot(dx,dz),boundary-128,boundary);
  if(weight<=0)continue;
  if(weight>first){first=weight;primary=cell}
  samples.push({cell,weight:weight*fade});
 }
 if(!primary)return null;
 let secondary=null,second=0;
 for(const {cell,weight} of samples){
  if(cell.kind!==primary.kind&&weight>second){secondary=cell;second=weight}
 }
 return {primary,secondary,first:first*fade,second,samples};
}

function frontierTidalCreek(x,z){
 const u=.82*x+.57*z,v=.82*z-.57*x;
 const bend=7*Math.sin(v*.028)+9*Math.sin(v*.012);
 const index=Math.round((u-bend)/68);
 const reach=Math.sin(v*.057+index*1.43);
 const branch=(reach>0?1:-1)*10.8*blendAt(Math.abs(reach),.43,.98);
 const offset=u-(index*68+bend);
 const main=Math.abs(offset),side=Math.abs(offset-branch);
 const speed=.196*Math.cos(v*.028)+.108*Math.cos(v*.012);
 return {distance:Math.min(main,side),width:(side+.3<main&&Math.abs(branch)>2?2.75:4.0)+.58*Math.sin(v*.036),
  heading:Math.atan2(.82*speed-.57,.57*speed+.82),v,index};
}

function frontierTerrainFacts(x,z,plot){
 const saved=record.terrain?.legacyFrontierRelief;
 const amount=saved?legacyFrontierFade(x,z,saved):1;
 if(!amount||!plot)return null;
 let total=0,drainage=0,moisture=0,exposure=0,tidal=0;
 for(const {cell,weight} of plot.samples){
  const influence=(weight/plot.first)**2;
  total+=influence;
  drainage+=influence*cell.drainage;
  moisture+=influence*cell.moisture;
  exposure+=influence*cell.exposure;
  if(cell.kind==='tidal')tidal=Math.max(tidal,weight);
 }
 const creek=tidal>.19?frontierTidalCreek(x,z):null;
 const channel=creek?1-blendAt(creek.distance,creek.width+2,creek.width+11):0;
 const inlet=blendAt(tidal,.19,.62)*channel;
 const sill=creek?blendAt(Math.cos(creek.v*.060+creek.index*.93),.89,.995):0;
 // Lower connected corridors remain damp beyond their tidal banks. Away from
 // the coast, cut swales and drier benches follow the same regional gradient.
 const fold=.5+.5*Math.sin(x*.034+z*.026+1.42*Math.sin(z*.018-x*.013));
 const poorDrainage=1-drainage/total;
 const swale=(1-blendAt(fold,.16,.63))*blendAt(poorDrainage,.28,.76);
 const wetness=blendAt(.49*moisture/total+.32*poorDrainage+.29*swale+.30*inlet,.24,.77);
 const exposed=blendAt(.72*exposure/total+.28*fold-.22*wetness,.24,.70);
 return {amount,creek,inlet,sill,swale,wetness,exposed};
}

function frontierTerrainHeight(x,z,cell){
 const {kind,sine,cosine,relief}=cell;
 const u=(x-cell.x)*cosine+(z-cell.z)*sine,v=(z-cell.z)*cosine-(x-cell.x)*sine;
 const shoulder=.5+.5*Math.cos(u*.038+1.3*Math.sin(v*.029));
 if(kind==='cirque'){
  const trough=u+9*Math.sin(v*.028),rim=blendAt(Math.abs(trough),8,49);
  const steps=.5+.5*Math.cos(v*.065+.43*Math.sin(u*.09));
  return 3.4+rim*(5+4*relief)+2.2*steps*rim+.6*shoulder;
 }
 if(kind==='frostwood'){
  return 2+3.1*shoulder+1.4*(.5+.5*Math.sin(v*.065+u*.024))*relief;
 }
 if(kind==='needle'){
  const split=u+10*Math.sin(v*.037);
  const ribs=.5+.5*Math.cos(split*.148);
  const crown=blendAt(.5+.5*Math.cos(v*.026+split*.019),.14,.94);
  return .82+(4.1+5.5*relief)*ribs**3*(.36+.64*crown)+4.6*crown+relief*shoulder;
 }
 if(kind==='tidal'){
  const channel=frontierTidalCreek(x,z);
  const levee=blendAt(channel.distance,channel.width*.51,channel.width+4.2);
  return -.76+levee*(1.04+.36*relief*shoulder+.42*Math.sin(v*.043)*Math.sin(u*.105))
   +.29*Math.exp(-(((channel.distance-channel.width-5.6)/3.7)**2));
 }
 const roots=.5+.5*Math.sin(u*.082+1.4*Math.sin(v*.054));
 const rise=.5+.5*Math.sin(v*.052+u*.016);
 return -.04+(2.8+2.6*relief)*roots**2*(.55+.45*rise)+1.66*rise**3+.75*relief*shoulder;
}

function applyFrontierRelief(ordinary,x,z){
 const plot=frontierLand(x,z);
 if(!plot)return ordinary;
 let height=0,total=0;
 // Any number of climates can meet. A small change in their rank never
 // swaps out a term, and two cells of the same kind can have different strike.
 for(const {cell,weight} of plot.samples){
  const mass=(weight/plot.first)**5;
  height+=mass*frontierTerrainHeight(x,z,cell);total+=mass;
 }
 const weight=blendAt(plot.first,0,.89);
 const grade=THREE.MathUtils.lerp(ordinary,height/total,weight);
 const facts=frontierTerrainFacts(x,z,plot);
 if(!facts)return grade;
 const {amount,inlet,sill,swale,wetness,exposed}=facts;
 const modified=grade+weight*(Math.max(0,grade-.22)*(.15*exposed-.30*swale)-.46*swale*wetness);
 const channel=THREE.MathUtils.lerp(modified,Math.min(modified,-.85+.67*sill),inlet);
 return THREE.MathUtils.lerp(grade,channel,amount);
}

function frontierWeight(plot,kind){
 if(!plot)return 0;
 let weight=0;
 for(const sample of plot.samples)if(sample.cell.kind===kind)weight=Math.max(weight,sample.weight);
 return weight;
}

function getFrontierColors(kind){
 frontierColors??=Object.fromEntries(frontierTypes.map(type=>{
  const p=frontierCatalog[type];
  return [type,{soil:new THREE.Color(p.soil),shadow:new THREE.Color(p.shadow),sky:new THREE.Color(p.sky),night:new THREE.Color(p.night)}];
 }));
 return frontierColors[kind];
}

function tintFrontierGround(color,plot,x,z,y,scratch){
 if(!plot)return;
 let total=0;
 const put=cell=>{
  const c=getFrontierColors(cell.kind),fold=.5+.5*Math.cos(x*.089+z*.052);
  const mottling=.5+.5*Math.sin(x*.083+1.21*Math.sin(z*.13))*Math.cos(z*.073-x*.034);
  const dark=cell.kind==='tidal'?.78*(1-blendAt(y,-.43,.48))+.13*mottling:
   cell.kind==='needle'?.40*fold+.16*mottling:.28+.48*mottling;
  scratch.copy(c.soil).lerp(c.shadow,dark);
 };
 let red=0,green=0,blue=0;
 for(const {cell,weight} of plot.samples){
  const mass=(weight/plot.first)**3;
  put(cell);
  red+=scratch.r*mass;green+=scratch.g*mass;blue+=scratch.b*mass;total+=mass;
 }
 scratch.setRGB(red/total,green/total,blue/total);
 const facts=frontierTerrainFacts(x,z,plot);
 if(facts){
  const {amount,wetness,swale,sill,inlet,exposed}=facts;
  const damp=wetness*(.36+.64*swale)*(1-blendAt(y,.24,3.1));
  scratch.lerp(getFrontierColors('tidal').shadow,amount*(.44*damp+.29*inlet*(1-sill)));
  scratch.lerp(getFrontierColors('needle').soil,amount*(.18*exposed+.46*inlet*sill));
 }
 color.lerp(scratch,plot.first*.92);
}

function frontierSoilMaterial(kind){
 const image=document.createElement('canvas');image.width=image.height=64;
 const ctx=image.getContext('2d'),pixels=ctx.createImageData(64,64);
 for(let z=0;z<64;z++)for(let x=0;x<64;x++){
  const u=x*Math.PI/32,v=z*Math.PI/32;
  const speck=((Math.imul(x+991,374761393)^Math.imul(z+29,668265263))>>>23)/511-.5;
  const mark=kind==='needle'?Math.cos(u*5+v*2+.9*Math.sin(v*3)):
   kind==='tidal'?Math.cos(v*3+1.1*Math.sin(u*2))*Math.cos(u*3-v):
   Math.cos(u*4+v*2)*Math.cos(v*3-u*2)+.45*Math.sin(u-v*4);
  const shade=Math.round(242+mark*4+speck*(kind==='canopy'?7:4));
  pixels.data.set([shade,shade,shade,255],4*(z*64+x));
 }
 ctx.putImageData(pixels,0,0);
 const map=new THREE.CanvasTexture(image);
 map.wrapS=map.wrapT=THREE.RepeatWrapping;map.repeat.set(17,19);
 return new THREE.MeshLambertMaterial({vertexColors:true,map,flatShading:true});
}

function fieldTerrainMaterials(){
 fieldSoilMaterials??=[new THREE.MeshLambertMaterial({vertexColors:true,map:rippleTexture(),flatShading:true}),
  ...frontierTypes.map(frontierSoilMaterial)];
 return fieldSoilMaterials;
}

function frontierLandmarkKind(i,j,plot){
 const a=Math.floor(i/2),b=Math.floor(j/2),pick=(i-a*2)+2*(j-b*2);
 const card=Math.floor(tileNoise(a,b,3069)*8),mix=plot.secondary&&plot.second>.24;
 const kind=mix&&tileNoise(i,j,3068)<plot.second*.78?plot.secondary.kind:plot.primary.kind;
 return frontierCatalog[kind].finds[(card+(card<4?pick:-pick)+4)%4];
}

function frontierTideLevel(x,z,minutes){
 const day=minutes/149,phase=day*Math.PI*2+x*.00072-z*.00046;
 return -.20+.34*Math.sin(phase)+.082*Math.sin(day*Math.PI*.68+(record.seed%17));
}

function frontierTideHeight(weight,x,z,minutes){
 return THREE.MathUtils.lerp(-1.8,frontierTideLevel(x,z,minutes),blendAt(weight,.30,.64));
}

function frontierTidalDepth(x,z,plot){
 const i=Math.floor(x/tileSize+.5),j=Math.floor(z/tileSize+.5);
 const tile=loadedTiles.get(i+','+j);
 if(tile){
  if(!tile.frontierTide)return 0;
  const grid=tile.frontierTide;
  tickFrontierTide(tile);
  const size=grid.steps,pitch=tileSize/size;
  const gx=(x-(i-.5)*tileSize)/pitch,gz=(z-(j-.5)*tileSize)/pitch;
  const ix=Math.min(size-1,Math.floor(gx)),iz=Math.min(size-1,Math.floor(gz));
  const a=iz*(size+1)+ix,b=a+1,c=a+size+1,d=c+1;
  const u=gx-ix,v=gz-iz,y=grid.water.geometry.attributes.position;
  // PlaneGeometry uses the same upper-right to lower-left triangle diagonal
  // that the survey grid does. Boots see the actual clipped water surface.
  const level=u+v<=1?y.getY(a)*(1-u-v)+y.getY(b)*u+y.getY(c)*v:
   y.getY(d)*(u+v-1)+y.getY(b)*(1-v)+y.getY(c)*(1-u);
  return Math.max(0,level-sandHeight(x,z));
 }
 const tide=frontierTideCoverage(x,z,plot??frontierLand(x,z));
 if(tide<=.32)return 0;
 return Math.max(0,frontierTideHeight(tide,x,z,frontierWaterTick()/3)-sandHeight(x,z));
}

function frontierTideCoverage(x,z,plot,routes){
 const local=frontierWeight(plot,'tidal');
 const facts=local>.19?frontierTerrainFacts(x,z,plot):null;
 const weight=facts?Math.max(local,facts.amount*facts.inlet):local;
 if(weight<=.29)return weight;
 if(routes===undefined){
  const i=Math.floor(x/tileSize+.5),j=Math.floor(z/tileSize+.5);
  routes=loadedTiles.get(i+','+j)?.weirRoutes;
 }
 const river=routes?.length?groundWeir(x,z,routes):null;
 return river?weight*(1-river.influence*(1-blendAt(river.r,river.halfWidth+.1,river.halfWidth+3.1))):weight;
}

function frontierWaterTick(){
 return Math.floor(record.fieldMinutes*3);
}

let frontierWaterMaterial;
function buildFrontierTide(tile){
 // Same coordinates on both sides of a tile edge, including the hidden bank vertices.
 const centerX=tile.i*tileSize,centerZ=tile.j*tileSize;
 const legacy=record.terrain?.legacyFrontierRelief;
 const oldTide=[-45,0,45].some(dx=>[-45,0,45].some(dz=>frontierWeight(frontierLand(centerX+dx,centerZ+dz),'tidal')>.22));
 const positionsToCheck=[-48,-24,0,24,48];
 if(!oldTide&&!positionsToCheck.some(dx=>positionsToCheck.some(dz=>{
  const x=centerX+dx,z=centerZ+dz;
  return (!legacy||legacyFrontierFade(x,z,legacy)>0)&&frontierWeight(frontierLand(x,z),'tidal')>.14;
 })))return;
 const steps=16,floor=new THREE.PlaneGeometry(tileSize,tileSize,steps,steps);floor.rotateX(-Math.PI/2);
 const positions=floor.attributes.position,mask=new Uint8Array(positions.count);
 for(let i=0;i<positions.count;i++){
  const x=centerX+positions.getX(i),z=centerZ+positions.getZ(i);
  mask[i]=Math.round(frontierTideCoverage(x,z,frontierLand(x,z),tile.weirRoutes)*255);
 }
 frontierWaterMaterial??=rippleMaterial(new THREE.MeshLambertMaterial({color:0x77969b,
  transparent:true,opacity:.73,depthWrite:false}));
 const water=new THREE.Mesh(floor,frontierWaterMaterial);
 water.userData.waterSurface=true;
 water.position.set(centerX,0,centerZ);water.renderOrder=1;tile.root.add(water);
 tile.frontierTide={water,mask,steps,tick:-1};
 tickFrontierTide(tile);
}

function tickFrontierTide(tile){
 const data=tile.frontierTide;
 if(!data)return;
 const tick=frontierWaterTick();
 if(data.tick===tick)return;
 data.tick=tick;
 const {water,mask}=data,positions=water.geometry.attributes.position;
 for(let i=0;i<positions.count;i++)positions.setY(i,frontierTideHeight(mask[i]/255,
  water.position.x+positions.getX(i),water.position.z+positions.getZ(i),tick/3));
 positions.needsUpdate=true;
}

function frontierForestMud(x,z,ground,facts=frontierTerrainFacts(x,z,frontierLand(x,z))){
 const rain=districtWetness(x,z),shelter=frontierCanopyCover(x,z)===null?1:.47;
 const mud=rain*(1-blendAt(ground,.44,1.52))*shelter;
 if(!facts)return mud;
 const base=(.58*rain*shelter+.30*facts.wetness+.28*facts.inlet)
  *(1-blendAt(ground,.30+facts.swale,.94+1.9*facts.swale));
 return THREE.MathUtils.lerp(mud,base,facts.amount);
}

function frontierTravelPace(p){
 const plot=frontierLand(p.x,p.z);
 if(!plot)return 1;
 let pace=1;
 const dry=frontierSiteDry(p.x,p.z);
 const wood=frontierWeight(plot,'canopy');
 const facts=frontierTerrainFacts(p.x,p.z,plot);
 if(wood>.31&&!dry){
  pace*=1-.22*wood*frontierForestMud(p.x,p.z,sandHeight(p.x,p.z),facts);
 }
 return pace;
}

function frontierStart(){
 const candidates=new Map();
 // Keep the title's random start useful even for a fresh or heavily explored copy.
 for(let ring=1;ring<=11&&candidates.size<3;ring++){
  for(let i=-ring;i<=ring;i++)for(let j=-ring;j<=ring;j++){
   if(Math.max(Math.abs(i),Math.abs(j))!==ring)continue;
   const cell=outerProvinceCell(i,j),set=candidates.get(cell.kind)??[];
   if(set.length>=3)continue;
   for(const [dx,dz] of [[0,0],[93,0],[0,93],[-93,0],[0,-93]]){
    const x=cell.x+dx,z=cell.z+dz,site=frontierLand(x,z);
    if(site?.primary.kind!==cell.kind||site.first<.77)continue;
    set.push({x,z,biome:cell.kind});candidates.set(cell.kind,set);
    break;
   }
  }
 }
 if(!candidates.size)return null;
 const seen=record.frontierStarts??={};
 const breadth=Math.min(...[...candidates.keys()].map(k=>seen[k]??0));
 const kinds=[...candidates.keys()].filter(k=>(seen[k]??0)===breadth);
 const choice=kinds[Math.floor(Math.random()*kinds.length)];
 const choices=candidates.get(choice),start=choices[(seen[choice]??0)%choices.length];
 seen[choice]=(seen[choice]??0)+1;saveBasin();
 return start;
}
