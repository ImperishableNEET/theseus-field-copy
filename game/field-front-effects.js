'use strict';

// Cache the dry low-air band and pre-front forecast in the same coarse cells
// used by terrain weather. None of these queries depends on the player camera.
const fieldDryCells=new Map(),fieldOutflowCells=new Map();
let fieldDrySeed,fieldOutflowMinute,fieldOutflowWorld,fieldOutflowHistory;
function fieldBiomeAir(x,z){
 if(fieldDrySeed!==record.seed){fieldDrySeed=record.seed;fieldDryCells.clear()}
 const i=Math.floor(x/32),j=Math.floor(z/32),key=i+','+j;
 const prior=fieldDryCells.get(key);
 if(prior!==undefined)return prior;
 const kind=groundBiome((i+.5)*32,(j+.5)*32);
 const biome=newFrontierBiomes[kind];
 const dry=biome?.dust??(kind==='sand'||kind==='needle'?1:kind==='basalt'||kind==='copper'?.63:0);
 const air={dry,rain:biome?.rain??0};
 if(fieldDryCells.size>=192)fieldDryCells.delete(fieldDryCells.keys().next().value);
 fieldDryCells.set(key,air);
 return air;
}
function fieldVirgaFraction(minutes,rule,aloft){
 const override=fieldWinterWeatherAt(minutes);
 if(override?.sky==='virga'&&override.precipitation==null&&!override.storm)return 1;
 if(override?.sky||override?.storm||override?.precipitation!=null||!rule?.dry||aloft<=.025||aloft>.69)return 0;
 const time=(minutes%1440+1440)%1440;
 const heat=blendAt(time,600,850)*(1-blendAt(time,1040,1230));
 return rule.dry*heat*blendAt(fieldDateAt(minutes).warmth,-.27,.69)*blendAt(aloft,.025,.17)*
  (1-blendAt(aloft,.38,.69));
}
function fieldOutflowAt(x,z,t,phase){
 const angle=(phase-fieldFrontDistance(t))*Math.PI*2/740,front=Math.cos(angle);
 const pulse=blendAt(front,-.24,.29)*(1-blendAt(front,.50,.82))*blendAt(Math.sin(angle),.18,.69);
 if(pulse<=.008)return 0;
 const minute=Math.floor(t),history=fieldWinterOverride()?.weatherHistory,last=history?.at(-1);
 if(fieldOutflowMinute!==minute||fieldOutflowWorld!==world||fieldOutflowHistory!==last){
  fieldOutflowCells.clear();fieldOutflowMinute=minute;fieldOutflowWorld=world;fieldOutflowHistory=last;
 }
 const i=Math.floor(x/24),j=Math.floor(z/24),key=i+','+j;
 let strength=fieldOutflowCells.get(key);
 if(strength===undefined){
  const sx=(i+.5)*24,sz=(j+.5)*24,phase=districtFrontPhase(sx,sz),ahead=minute+11;
  const rule=fieldWeatherRule(sx,sz),aloft=districtCloudRain(phase,ahead,rule);
  strength=0;
  if(aloft>.19){
   const place=fieldClimatePlace(sx,sz),date=fieldDateAt(ahead);
   const temperature=fieldTemperature(place,ahead,date,aloft);
   const charge=fieldStormAt(place,date,ahead,phase,aloft,temperature).charge;
   strength=Math.max(blendAt(charge,.13,.52),.78*fieldVirgaFraction(ahead,rule,aloft));
  }
  if(fieldOutflowCells.size>=96)fieldOutflowCells.delete(fieldOutflowCells.keys().next().value);
  fieldOutflowCells.set(key,strength);
 }
 return pulse*strength;
}

const steamOffsets=[[0,0],[-9,0],[9,0],[0,-9],[0,9],[-9,-9],[-9,9],[9,-9],[9,9]];
const fieldSteamSamples=new Map();
let steamWorld,steamMinute,steamOverride;
function fieldSteamAt(p,wind,weather){
 if(weather.temperature>8||wind.openSpeed>10)return null;
 const minute=Math.floor(record.fieldMinutes),last=fieldWinterOverride()?.weatherHistory?.at(-1);
 if(steamWorld!==world||steamMinute!==minute||steamOverride!==last){
  fieldSteamSamples.clear();steamWorld=world;steamMinute=minute;steamOverride=last;
 }
 const i=Math.floor(p.x/7),j=Math.floor(p.z/7),key=i+','+j;
 if(fieldSteamSamples.has(key))return fieldSteamSamples.get(key);
 let steam=0;
 const sources=[];
 for(const [dx,dz] of steamOffsets){
  const x=i*7+3.5+dx,z=j*7+3.5+dz;
  if(fieldWaterDepthAt(x,z)<=.07||fieldIceAt(x,z).covered)continue;
  const water=fieldWaterAt(x,z);
  const lift=blendAt(water.temperature-weather.temperature,5,16);
  const fade=lift*(1-blendAt(wind.openSpeed,4,10));
  if(fade<.04)continue;
  steam=Math.max(steam,fade*(1-blendAt(Math.hypot(dx,dz),3,17)));
  sources.push({x,z,y:sandHeight(x,z)+water.depth,fade});
 }
 const result=sources.length?{steam,sources}:null;
 if(fieldSteamSamples.size>=48)fieldSteamSamples.delete(fieldSteamSamples.keys().next().value);
 fieldSteamSamples.set(key,result);
 return result;
}
function fieldSurfaceWeather(p,rain,wind,weather){
 const cold=1-blendAt(weather.temperature,-1,2.5);
 let blizzard=0;
 if(cold>.02&&wind.speed+wind.gust>8){
  const {snow,wet}=groundWinterAt(p.x,p.z,p.y);
  const powder=blendAt(snow,.22,.75)*(1-blendAt(wet,.11,.69));
  const lift=blendAt(wind.speed+wind.gust,8,16);
  blizzard=cold*powder*lift*(1-.55*rain);
 }
 const vapor=fieldSteamAt(p,wind,weather);
 return {steam:vapor?.steam??0,blizzard};
}
function makeFieldSteam(group){
 const geometry=new THREE.BufferGeometry(),count=steamOffsets.length*12;
 geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(count*3),3).setUsage(THREE.DynamicDrawUsage));
 geometry.setAttribute('color',new THREE.BufferAttribute(new Float32Array(count*4),4).setUsage(THREE.DynamicDrawUsage));
 const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({
  side:THREE.DoubleSide,transparent:true,vertexColors:true,depthWrite:false
 }));
 mesh.visible=false;mesh.frustumCulled=false;mesh.renderOrder=2;mesh.userData.temporary=true;group.add(mesh);
 return mesh;
}
function updateFieldSteam(mesh,p,wind,weather,light){
 const steam=fieldSteamAt(p,wind,weather);
 if(!steam){mesh.visible=false;return}
 const {position,color}=mesh.geometry.attributes,m=camera.matrixWorld.elements;
 const tone=.38+.37*light;
 let n=0;
 function vertex(x,y,z,a){
  position.setXYZ(n,x,y,z);color.setXYZW(n,tone,tone+.035,tone+.042,a);n++;
 }
 for(const [index,source] of steam.sources.entries()){
  const age=(elapsed*.31+index*.618)%1,x=source.x+wind.x*age*3,z=source.z+wind.z*age*3;
  const scale=(1.05+age*1.45)*(1+.23*Math.sin(index*7.2));
  const u=m[0]*scale,v=m[2]*scale,base=source.y+.085+age*.42,mid=base+.28+age*.26;
  const alpha=source.fade*.35*Math.sin(Math.PI*age);
  vertex(x-u,base,z-v,0);vertex(x+u,base,z+v,0);vertex(x,mid,z,alpha);
  vertex(x+u,base,z+v,0);vertex(x+u*.78,mid+.31,z+v*.78,0);vertex(x,mid,z,alpha);
  vertex(x+u*.78,mid+.31,z+v*.78,0);vertex(x-u*.74,mid+.23,z-v*.74,0);vertex(x,mid,z,alpha);
  vertex(x-u*.74,mid+.23,z-v*.74,0);vertex(x-u,base,z-v,0);vertex(x,mid,z,alpha);
 }
 mesh.geometry.setDrawRange(0,n);position.needsUpdate=color.needsUpdate=true;mesh.visible=n>0;
}
