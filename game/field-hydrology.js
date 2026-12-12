'use strict';

// Catchments read the same substrate and regional grade as the terrain. The
// response weights are shared by channel stage and the water survey.
const catchmentStorage={
 alluvium:{retention:.64,carbonate:0},slate:{retention:.26,carbonate:.05},
 granite:{retention:.39,carbonate:0},sandstone:{retention:.48,carbonate:.06},
 limestone:{retention:.76,carbonate:.55},basalt:{retention:.40,carbonate:.10},
 sand:{retention:.28,carbonate:0},peat:{retention:.82,carbonate:-.68}
};
function frontierCatchment(x,z){
 const land=frontierLandformAt(x,z);
 if(!land||land.weight<.38)return null;
 const {geology,permeability,slope,drainage,weight}=land;
 const rock=catchmentStorage[geology];
 if(!rock)return null;
 const absorption=THREE.MathUtils.clamp(permeability,0,1);
 return {weight,runoff:(.125+.068*blendAt(slope,.02,.26))*(1-.66*absorption),
  storage:rock.retention*(.56+.44*absorption),carbonate:rock.carbonate,
  confinement:blendAt(slope,.035,.26)*(.52+.48*drainage)};
}

function routeCatchmentCanChange(x,z){
 const saved=record.terrain?.legacyLandform;
 if(!saved)return true;
 for(const dx of [-48,0,48])for(const dz of [-90,0,90])
  if(legacyFrontierFade(x+dx,z+dz,saved)<1)return false;
 return true;
}

function shapeFrontierWeir(route,gate){
 const {x,z}=route.site;
 if(!routeCatchmentCanChange(x,z))return;
 const basin=frontierCatchment(x,z);
 if(!basin)return;
 // Choose the downstream arm using the uncut ground, then keep a positive
 // bed gradient through the surveyed ford. Its position on the reach is fixed.
 const height=dz=>lampBankHeight({x,z:z+dz},gate);
 const drop=(height(-58)+height(-28)-height(58)-height(28))*.5;
 if(Math.abs(drop)>.6)route.direction=Math.sign(drop);
 route.fall=THREE.MathUtils.lerp(.022,Math.max(.012,Math.min(.084,Math.abs(drop)/85)),basin.weight*.82);
 route.bend*=1.38-.92*basin.confinement;
 route.sway*=1.38-.72*basin.confinement;
 route.catchment=basin;
}

function frontierSpringStage(route,minutes){
 const {x,z}=route.site,storage=route.catchment?.storage;
 if(storage===undefined)return 0;
 const phase=districtFrontPhase(x,z),rule=fieldWeatherRule(x,z);
 const climate=fieldClimatePlace(x,z);
 let recharge=0;
 for(const [lag,weight] of [[55,.42],[125,.33],[240,.25]]){
  const time=minutes-lag;
  const precipitation=districtPrecipitation(phase,time,rule);
  const temperature=fieldTemperature(climate,time,fieldDateAt(time),precipitation);
  recharge+=precipitation*weight*blendAt(temperature,-1.2,3.4);
 }
 return storage*(.024+.083*recharge);
}

const basinWaterTypes={
 peat:{chance:.83,depth:.32,aspect:.72,swell:.18,drawdown:.16,base:.44,salt:.07,ph:6.1,color:0x485b46},
 tarn:{chance:.72,depth:.66,aspect:.84,swell:.16,drawdown:.15,base:.52,salt:.17,ph:7.05,color:0x5a8796},
 doline:{chance:.69,depth:.48,aspect:.77,swell:.20,drawdown:.26,base:.32,salt:.31,ph:7.85,color:0x4b8279},
 cutbank:{chance:.64,depth:.47,aspect:.58,swell:.24,drawdown:.24,base:.34,salt:.24,ph:7.1,color:0x607958},
 pan:{chance:.56,depth:.27,aspect:.87,swell:.24,drawdown:.53,base:.12,salt:2.2,ph:7.7,color:0x787a54}
};
function geologicPoolType(biome,land){
 if(!land)return null;
 if(biome==='bog'||land.geology==='peat')return 'peat';
 if(biome==='karst'||land.geology==='limestone')return 'doline';
 if(biome==='cirque'||biome==='tundra'||land.profile==='glacial')return 'tarn';
 if(biome==='steppe'||biome==='badland')return 'pan';
 if(biome==='rainwood'||biome==='bamboo'||biome==='meadow'||land.profile==='alluvial')return 'cutbank';
 return null;
}

function planGeologicPool(a,b,kind){
 const spec=basinWaterTypes[kind];
 let best=null,score=-Infinity;
 for(let k=0;k<9;k++){
  const random=n=>tileNoise(a,b,12407+k*11+n);
  const x=a*provinceSpan+(k%3-1)*28+(random(0)-.5)*6;
  const z=b*provinceSpan+(Math.floor(k/3)-1)*28+(random(1)-.5)*6;
  const plot=frontierLand(x,z);
  if(!plot||plot.first<.63||frontierWeight(plot,'tidal')>.20)continue;
  const land=frontierLandformAt(x,z,plot);
  if(geologicPoolType(plot.primary.kind,land)!==kind)continue;
  const facts=frontierTerrainFacts(x,z,plot,land);
  const i=Math.floor(x/tileSize+.5),j=Math.floor(z/tileSize+.5),site=remoteSite(i,j);
  if(site&&Math.hypot(site.x-x,site.z-z)<34)continue;
  const routes=tileWeirRoutes(i,j);
  const rim=[];
  let clear=true;
  for(let edge=-1;edge<8;edge++){
   const rad=edge<0?0:14.5,angle=edge*Math.PI/4;
   const px=x+Math.cos(angle)*rad,pz=z+Math.sin(angle)*rad;
   if(groundWeir(px,pz,routes)||districtReserve(routes,px,pz)||settlementReserve(px,pz)){
    clear=false;break;
   }
   rim.push(terrainVertex(px,pz,site,routes,null));
  }
  if(!clear)continue;
  const [center,...banks]=rim,bank=Math.min(...banks),relief=Math.max(...banks)-bank;
  if(center-bank>.59||relief>1.65||bank<.14)continue;
  const fit=(facts?.wetness??.3)*.45+(facts?.swale??.3)*.72-relief*.18+(bank-center)*.52+random(2)*.20;
  if(fit>score){
   score=fit;
   const angle=random(3)*Math.PI*2;
   best={x,z,kind,level:Math.round(Math.min(bank-.29,center-.11)*100)/100,spill:bank-.06,
    axisX:Math.cos(angle),axisZ:Math.sin(angle)};
  }
 }
 return best;
}

function frontierPoolRadius(pool,x,z){
 const dx=x-pool.x,dz=z-pool.z;
 const spec=basinWaterTypes[pool.kind];
 if(!spec)return Math.hypot(dx,dz);
 const along=dx*pool.axisX+dz*pool.axisZ,across=dz*pool.axisX-dx*pool.axisZ;
 return Math.hypot(along,across/spec.aspect);
}

const regionalPondLevels=new WeakMap();
function frontierPoolLevel(pool){
 const spec=basinWaterTypes[pool.kind];
 if(!spec)return pool.level;
 const minute=Math.floor(record.fieldMinutes),cached=regionalPondLevels.get(pool);
 if(cached?.minute===minute&&cached.revision===iceRevision)return cached.level;
 const {x,z}=pool;
 const surface=districtRunoff(x,z,minute);
 const stored=.58*districtWetness(x,z,minute-70)+.42*districtWetness(x,z,minute-185);
 const wet=Math.min(1,.67*surface+.33*stored);
 const ground=fieldClimateAt(x,z,minute);
 const loss=.52+.48*blendAt(ground.temperature,8,32);
 const level=Math.min(pool.spill,pool.level+spec.swell*wet-spec.drawdown*(1-blendAt(wet,0,.70))*loss+spec.swell*spec.base);
 regionalPondLevels.set(pool,{minute,revision:iceRevision,level});
 return level;
}
