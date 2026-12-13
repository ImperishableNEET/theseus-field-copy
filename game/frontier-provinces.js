'use strict';

const frontierCatalog={
 cirque:{name:'The slate cirques',soil:0x77858b,shadow:0x434e59,sky:0xa6b5bf,night:0x3c475c,finds:[13,16,0,9]},
 frostwood:{name:'The larch barrens',soil:0x8d896d,shadow:0x414739,sky:0xa3aeaa,night:0x374554,finds:[13,6,3,8]},
 needle:{name:'The needle ridges',soil:0xb29a7b,shadow:0x766458,sky:0xa9a4ae,night:0x393a58,finds:[2,9,4,0]},
 tidal:{name:'The wash flats',soil:0x96988b,shadow:0x56584e,sky:0x8faaa7,night:0x374e57,finds:[15,8,16,14]},
 canopy:{name:'The high wood',soil:0x7e795b,shadow:0x394438,sky:0x94a895,night:0x334650,finds:[6,1,3,14]}
};
// Moisture, drainage, cold, and relief describe where a landscape belongs.
// The local ecology can still change with slope, water, and the survey history.
const newFrontierBiomes={
 steppe:{name:'The wind steppe',fit:[.37,.49,.48,.32],soil:0xa99860,shadow:0x786a44,sky:0xbcb297,night:0x444857,
  climate:[2,1,1],runoff:[.09,.21],surface:'grass',mud:.36,score:'orchard',finds:[4,3,11,15],flora:['bunchgrass','bunchgrass','chalk']},
 meadow:{name:'The upland meadows',fit:[.55,.60,.62,.51],soil:0x859752,shadow:0x5b6745,sky:0xa7b9ac,night:0x394b5b,
  climate:[-2,0,1],runoff:[.11,.23],surface:'grass',mud:.55,score:'orchard',finds:[3,8,13,1],flora:['flowers','bunchgrass','birch']},
 birch:{name:'The silver birch woods',fit:[.56,.58,.49,.37],soil:0x9a925e,shadow:0x535941,sky:0xa8b4a2,night:0x3b4f51,
  climate:[-1,0,-1],runoff:[.09,.23],surface:'grass',mud:.65,score:'canopy',wooded:true,finds:[6,1,8,3],flora:['birch','birch','flowers']},
 rainwood:{name:'The fern woods',fit:[.77,.63,.41,.52],soil:0x69834a,shadow:0x344934,sky:0x91a8a0,night:0x334947,
  climate:[1,-3,-2],rain:.09,runoff:[.16,.29],surface:'grass',mud:.85,score:'canopy',wooded:true,finds:[6,14,8,7],flora:['fir','ferns','ferns']},
 bog:{name:'The peat bogs',fit:[.72,.27,.57,.32],soil:0x706449,shadow:0x443b32,sky:0x9caaa5,night:0x394750,
  climate:[-2,-1,-1],rain:.07,runoff:[.19,.22],surface:'peat',mud:1,score:'wood',finds:[15,8,6,14],flora:['rush','rush','alder']},
 dune:{name:'The long dunes',fit:[.22,.47,.28,.42],soil:0xd8b477,shadow:0xa98757,sky:0xc7b9a2,night:0x454454,
  climate:[8,4,3],rain:-.09,runoff:[.04,.19],surface:'sand',dust:1,score:'sand',finds:[2,4,11,0],flora:['bunchgrass']},
 badland:{name:'The red benches',fit:[.31,.64,.40,.70],soil:0xc1754e,shadow:0x7c4739,sky:0xc3a697,night:0x4d3e54,
  climate:[5,2,2],rain:-.05,runoff:[.18,.25],surface:'grit',dust:.76,mud:.25,score:'copper',finds:[2,9,4,16],flora:['redstone','bunchgrass','redstone']},
 caldera:{name:'The black calderas',fit:[.44,.55,.46,.78],soil:0x696368,shadow:0x3d383f,sky:0xa9a2a6,night:0x3f4053,
  climate:[1,1,1],runoff:[.16,.24],surface:'grit',dust:.46,score:'basalt',finds:[9,16,0,5],flora:['scoria','scoria','heather']},
 tundra:{name:'The open tundra',fit:[.42,.44,.81,.34],soil:0x8a8e79,shadow:0x5f635d,sky:0xadbbc1,night:0x424c61,
  climate:[-9,1,0],runoff:[.12,.22],surface:'grass',mud:.39,score:'frost',finds:[13,16,8,12],flora:['bunchgrass','slate','heather']},
 karst:{name:'The limestone pavements',fit:[.53,.75,.45,.67],soil:0xb3ada0,shadow:0x737d78,sky:0xb5b8ae,night:0x424d5b,
  climate:[0,0,0],runoff:[.05,.22],surface:'stone',score:'chalk',finds:[13,0,9,1],flora:['chalk','chalk','heather']},
 bamboo:{name:'The bamboo woods',fit:[.79,.51,.25,.38],soil:0x909a57,shadow:0x4b6238,sky:0xa0b4a3,night:0x364a4f,
  climate:[3,-2,-2],rain:.06,runoff:[.13,.25],surface:'grass',mud:.73,score:'canopy',wooded:true,
  finds:[6,8,14,1],flora:['bamboo','bamboo','ferns']}
};
Object.assign(frontierCatalog,newFrontierBiomes);
const frontierTypes=Object.keys(frontierCatalog),frontierSpan=384;
const frontierHabitats={
 fenwood:{name:'The alder fens',soil:0x455e45,assets:['alder','rush']},
 ironwood:{name:'The ironwood ridges',soil:0x77634d,assets:['krummholz','slate']},
 saltstone:{name:'The saltstone gardens',soil:0xb9b49f,assets:['saltstone','rush']},
 tarn:{name:'The sedge tarns',soil:0x647468,assets:['rush','slate']},
 heath:{name:'The red heaths',soil:0x876b65,assets:['heather','slate']}
};
let frontierHabitatColors;
let frontierSeed=-1;
const frontierCenters=new Map();
let frontierColors;
let fieldSoilMaterials;

function initFrontierSave(){
 const terrain=record.terrain??={provinces:{},habits:{}};
 if(!terrain.landmarkDeckVersion){
  const existing=Object.keys(terrain.provinces??{});
  if(existing.length)terrain.legacyLandmarkDeck=Object.fromEntries(existing.map(key=>[key,1]));
  terrain.landmarkDeckVersion=1;
 }
 if(terrain.outerVersion>=5)return;
 terrain.provinces??={};terrain.habits??={};
 const surveyed=Object.keys(terrain.provinces);
 if(surveyed.length)terrain.legacyLandform=Object.fromEntries(surveyed.map(key=>[key,1]));
 if(terrain.outerVersion===4){terrain.outerVersion=5;return}
 // Keep streamed ground at the generation used when the cartridge surveyed it.
 if(!terrain.outerVersion||terrain.outerVersion===1){
  const snapshot=Object.fromEntries(surveyed.map(key=>[key,1]));
  if(terrain.outerVersion===1)terrain.legacyFrontierRelief=snapshot;
  else terrain.legacyOuter=snapshot;
 }
 // Lock every large cell that can touch an old survey square, including its
 // transition. A cell's jitter, radius, and swaying edge reach under 390 paces.
 const locked=terrain.outerVersion===3?(terrain.legacyBambooCells??={}):(terrain.legacyBiomeCells??={});
 const reach=provinceSpan/2+390;
 for(const key of surveyed){
  const [x,z]=key.split(',').map(value=>Number(value)*provinceSpan);
  for(let i=Math.ceil((x-reach)/frontierSpan);i<=Math.floor((x+reach)/frontierSpan);i++)
   for(let j=Math.ceil((z-reach)/frontierSpan);j<=Math.floor((z+reach)/frontierSpan);j++)locked[i+','+j]=1;
 }
 terrain.outerVersion=5;
}

function frontierBaseBiome(i,j,legacy,moisture,drainage,cold,relief){
 // Preserve ordinary stretches of the original five climates as well as saves.
 if(record.terrain?.legacyBiomeCells?.[i+','+j]||tileNoise(i,j,3095)<.27)return legacy;
 let best=legacy,least=Infinity;
 for(const [kind,{fit:[wet,drained,chill,raised]}] of Object.entries(newFrontierBiomes)){
  if(kind==='bamboo'&&(moisture<.64||cold>.44||record.terrain?.legacyBambooCells?.[i+','+j])||
     kind==='dune'&&(moisture>.39||cold>.48)||kind==='tundra'&&cold<.61||
     kind==='rainwood'&&moisture<.56||kind==='bog'&&(moisture<.52||drainage>.49)||
     kind==='caldera'&&relief<.60||kind==='badland'&&moisture>.49)continue;
  const error=1.3*(wet-moisture)**2+(drained-drainage)**2+1.15*(chill-cold)**2+(raised-relief)**2;
  if(error<least){least=error;best=kind}
 }
 return best;
}

function outerProvinceCell(i,j){
 if(frontierSeed!==record.seed){frontierSeed=record.seed;frontierCenters.clear()}
 const key=i+','+j,stored=frontierCenters.get(key);
 if(stored)return stored;
 const moisture=climateNoise(i*.52+19,j*.52-7,3071);
 const drainage=climateNoise(i*.61-23,j*.61+13,3074);
 const cold=climateNoise(i*.49+43,j*.49-38,3084);
 const isUpland=Math.abs(i)+Math.abs(j)>1&&cold>.59;
 const legacy=isUpland?(drainage>.49?'cirque':'frostwood'):moisture<.45?'needle':drainage>.50?'canopy':'tidal';
 // A ridge or a swale can cross climates. Neither is rolled by the plant model.
 const relief=climateNoise(i*.58+9,j*.58+53,3079);
 const kind=frontierBaseBiome(i,j,legacy,moisture,drainage,cold,relief);
 const angle=tileNoise(i,j,3057)*Math.PI*2;
 const exposure=climateNoise(i*.63+39,j*.63-61,3081);
 const form=frontierRegionalProfile(i,j,kind,moisture,drainage,cold,relief);
 const source={kind,relief,moisture,drainage,exposure,cold,form,x:i*frontierSpan+(tileNoise(i,j,3052)-.5)*137,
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

function frontierReach(x,z){return blendAt(Math.max(Math.abs(x)-255,z-162,-z-850),0,105)}

function frontierLand(x,z){
 // The original survey, lake, reed gate and the established lane to chalk
 // stay outside the new province system.
 const reach=frontierReach(x,z);
 if(!reach)return null;
 const fade=legacyFrontierFade(x,z)*reach;
 if(!fade)return null;
 // Jitter is at most 68.5 paces and the largest swaying radius is 318.
 const reachMax=387;
 const minA=Math.ceil((x-reachMax)/frontierSpan),maxA=Math.floor((x+reachMax)/frontierSpan);
 const minB=Math.ceil((z-reachMax)/frontierSpan),maxB=Math.floor((z+reachMax)/frontierSpan);
 const samples=[];
 let primary=null,first=0;
 for(let a=minA;a<=maxA;a++)for(let b=minB;b<=maxB;b++){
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
 return {primary,secondary,first:first*fade,second,samples,reach};
}

const frontierLandforms={
 alluvial:{geology:'alluvium',permeability:.49,soil:0x8a8762},
 folded:{geology:'slate',permeability:.43,soil:0x827c72},
 glacial:{geology:'granite',permeability:.33,soil:0x91918a},
 escarpment:{geology:'sandstone',permeability:.47,soil:0xab7861},
 karst:{geology:'limestone',permeability:.88,soil:0xb3aa94},
 volcanic:{geology:'basalt',permeability:.58,soil:0x685e60},
 dunefield:{geology:'sand',permeability:.75,soil:0xbda275},
 peatland:{geology:'peat',permeability:.19,soil:0x615c46}
};

// Rock belts span several provinces. Climate determines which processes can
// reshape them, so the same woods may run over folded beds or a river plain.
function frontierRegionalProfile(i,j,kind,moisture,drainage,cold,relief){
 const rock=climateNoise(i*.27+65,j*.27-15,3112);
 const uplift=climateNoise(i*.41-51,j*.41+26,3113);
 const rise=.57*relief+.43*uplift;
 if(kind==='tidal')return 'alluvial';
 if(kind==='caldera'||rock>.81&&rise>.55)return 'volcanic';
 if(cold>.66&&rise>.45||kind==='cirque')return 'glacial';
 if(kind==='dune'||moisture<.34&&rock<.54&&cold<.55)return 'dunefield';
 if(kind==='bog'||moisture>.62&&drainage<.44&&rise<.55)return 'peatland';
 if(kind==='karst'||rock>.61&&drainage>.58&&rise>.45)return 'karst';
 if(kind==='badland'||rock<.37&&rise>.49)return 'escarpment';
 return rise>.51||kind==='needle'?'folded':'alluvial';
}

// Shared coordinates carry ridges and cuts across streamed squares and across
// the geological transitions. The pressure ridges bend through the valleys.
function frontierRegionalAxes(x,z){
 const phase=(record.seed%523)*.071;
 const u=.81*x+.586*z,v=.81*z-.586*x;
 const valley=u+52*Math.sin(v*.004+u*.0015+phase)+14*Math.sin(v*.018+phase*.34);
 const strike=valley*.025+phase;
 const fold=.5+.5*Math.cos(strike);
 const cross=.5+.5*Math.sin(v*.019+u*.006-phase+.69*Math.sin(u*.011-v*.005));
 const channel=1-blendAt(fold,.025,.23);
 const divide=blendAt(fold,.42,.95)*(.59+.41*cross);
 const grade=Math.abs(Math.sin(strike))*.0125;
 return {u,v,valley,fold,cross,channel,divide,grade,phase};
}

function frontierProfileHeight(cell,x,z,axes){
 const {fold,cross,channel,divide,u,v,valley,phase}=axes;
 const {relief}=cell;
 switch(cell.form){
  case 'folded':return 1.1+(11+11*relief)*divide**1.6+2.0*cross-1.15*channel;
  case 'glacial':{
   const trough=blendAt(fold,.09,.44);
   const headwall=blendAt(cross,.43,.94);
   return .85+1.8*cross+trough*(5.0+(11+9*relief)*headwall)+4.3*divide;
  }
  case 'escarpment':{
   const terrace=2.2*blendAt(fold,.15,.29)+4.5*blendAt(fold,.38,.54)+5.3*blendAt(fold,.68,.82);
   const gullies=blendAt(Math.abs(Math.sin(v*.075+1.8*fold)),.03,.38);
   return 1.3+terrace*(.62+.31*cross+.07*gullies)+2.55*cross;
  }
  case 'karst':{
   const joint=Math.abs(Math.sin(valley*.08+phase));
   const sink=(1-blendAt(joint,.02,.41))*blendAt(cross,.55,.92);
   return 2.8+(4.1+5.4*relief)*divide+1.5*cross-2.7*sink;
  }
  case 'volcanic':{
   const dx=x-cell.x,dz=z-cell.z;
   const radial=Math.hypot(dx,.84*dz);
   const ring=blendAt(radial,39,93)*(1-blendAt(radial,140,224));
   const outlet=1-.58*blendAt(dz,18,94)*(1-blendAt(Math.abs(dx),9,44));
   return 1.7+ring*(17+7*relief)*outlet+4.6*divide;
  }
  case 'dunefield':{
   const wave=(valley*.082+1.65*Math.sin(v*.029+phase)+.5*Math.sin(v*.057+u*.012))/(Math.PI*2);
   const drift=wave-Math.floor(wave);
   const lee=drift<.76?blendAt(drift,0,.76):1-blendAt(drift,.76,1);
   return .95+lee*(3.7+4.6*divide)+2.8*divide-.46*channel;
  }
  case 'peatland':return .43+.39*fold+.39*cross-.32*channel;
  default:return .82+3.3*fold+1.76*cross-.77*channel;
 }
}

function frontierLandformWeight(x,z,plot){
 const reach=plot?.reach??frontierReach(x,z);
 if(reach<=.12)return 0;
 return legacyFrontierFade(x,z,record.terrain?.legacyLandform)*
  legacyFrontierFade(x,z,record.terrain?.legacyFrontierRelief)*blendAt(reach,.12,.81);
}

function frontierLandformAt(x,z,plot=frontierLand(x,z)){
 if(!plot)return null;
 const weight=frontierLandformWeight(x,z,plot);
 if(!weight)return null;
 const axes=frontierRegionalAxes(x,z);
 let height=0,total=0,permeability=0,slope=0,drainage=0;
 for(const sample of plot.samples){
  const {cell}=sample,mass=(sample.weight/plot.first)**5;
  const h=cell.kind==='tidal'?frontierTerrainHeight(x,z,cell):frontierProfileHeight(cell,x,z,axes);
  const porosity=frontierLandforms[cell.form].permeability;
  height+=mass*h;total+=mass;permeability+=mass*porosity;
  // The broad slope is used as a runoff tendency. Slip faces and gullies are
  // resolved by the sampled ground heights used by movement and routing.
  slope+=mass*axes.grade*(cell.kind==='tidal'||cell.form==='peatland'?1:5+.54*h);
  drainage+=mass*(.53*cell.drainage+.32*porosity+.16*axes.divide-.17*axes.channel);
 }
 const profile=plot.primary.form;
 return {profile,geology:frontierLandforms[profile].geology,height:height/total,
  weight,permeability:permeability/total,slope:slope/total,drainage:drainage/total,
  channel:axes.channel};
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
 const recipe=frontierRecipes[frontierRecipeAt(x,z)?.id];
 const spread=recipe?recipe.channel*frontierRecipeFade(x,z)*(1-frontierLandformWeight(x,z)):0;
 return {distance:Math.min(main,side),width:(side+.3<main&&Math.abs(branch)>2?2.75:4.0)+.58*Math.sin(v*.036)+spread,
  heading:Math.atan2(.82*speed-.57,.57*speed+.82),v,index};
}

function tidalInletWeight(local,creek){
 return creek?blendAt(local,.19,.62)*(1-blendAt(creek.distance,creek.width+2,creek.width+11)):0;
}

function frontierTerrainFacts(x,z,plot,landform=frontierLandformAt(x,z,plot)){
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
 const inlet=tidalInletWeight(tidal,creek);
 const sill=creek?blendAt(Math.cos(creek.v*.060+creek.index*.93),.89,.995):0;
 // Lower connected corridors remain damp beyond their tidal banks. Away from
 // the coast, cut swales and drier benches follow the same regional gradient.
 const fold=.5+.5*Math.sin(x*.034+z*.026+1.42*Math.sin(z*.018-x*.013));
 const profile=frontierRecipes[frontierRecipeAt(x,z)?.id];
 const response=profile?profile.wet*frontierRecipeFade(x,z):0;
 const poorDrainage=1-drainage/total+response*.68;
 const swale=(1-blendAt(fold,.16,.63))*blendAt(poorDrainage,.28,.76);
 const wetness=blendAt(.49*moisture/total+.32*poorDrainage+.29*swale+.30*inlet+response*.45,.24,.77);
 const exposed=blendAt(.72*exposure/total+.28*fold-.22*wetness,.24,.70);
 if(!landform)return {amount,creek,inlet,sill,swale,wetness,exposed};
 const wetFloor=landform.channel*blendAt(1-landform.drainage,.34,.76);
 const groundWetness=blendAt(.53*moisture/total+.32*(1-landform.drainage)+.35*wetFloor+.37*inlet-.21*landform.slope,.23,.79);
 const groundExposure=blendAt(.70*exposure/total+.61*landform.slope+.16*(1-landform.channel)-.24*groundWetness,.26,.74);
 const lerp=THREE.MathUtils.lerp,w=landform.weight;
 return {amount,creek,inlet,sill,swale:lerp(swale,wetFloor,w),wetness:lerp(wetness,groundWetness,w),
  exposed:lerp(exposed,groundExposure,w),landform:landform.profile,geology:landform.geology,
  landformWeight:w,drainage:landform.drainage,slope:landform.slope,permeability:landform.permeability};
}

// The province supplies the parent habitat. Drainage and exposure can give
// adjacent stands different communities even where the same bedrock continues.
function frontierHabitat(plot,facts,bias=0){
 if(!facts||plot.first<.49)return null;
 const {primary,secondary}=plot;
 const overlap=secondary?blendAt(plot.second,.16,.68):0;
 const {amount,wetness,exposed,swale,inlet}=facts;
 const wet=wetness*.62+swale*.26+inlet*.37;
 let habitat,strength;
 const base=newFrontierBiomes[primary.kind];
 if(base){
  // Let small habitats follow the site. Keep the type's own silhouettes over
  // most of the region, with exceptions for the wettest and barest ground.
  if(base.wooded){
   habitat=wet>exposed?'fenwood':'ironwood';
   strength=Math.max(wet-.64-bias,exposed-.73+bias);
  }else if(primary.kind==='dune'||primary.kind==='badland'||primary.kind==='caldera'){
   habitat='saltstone';strength=wet-.51-bias;
  }else{
   habitat=wet+.12*swale>exposed?'tarn':'heath';
   strength=Math.max(wet-.63-bias,exposed-.73+bias);
  }
 }else if(primary.kind==='canopy'){
  const fen=wet+(secondary?.kind==='tidal' ? .31*overlap : 0)-.43;
  const ridge=exposed-.31*wet+(secondary?.kind==='needle' ? .36*overlap : 0)-.53;
  const shelter=fen>0?fen-bias:fen;
  const exposure=ridge>0?ridge+bias:ridge;
  habitat=shelter>exposure?'fenwood':'ironwood';
  strength=Math.max(shelter,exposure);
 }else if(primary.kind==='tidal'||primary.kind==='needle'){
  const seam=primary.kind==='tidal'?secondary?.kind==='needle':secondary?.kind==='tidal';
  habitat='saltstone';
  strength=primary.kind==='tidal'?.55*exposed+.22*(1-inlet)-.34:.48*wet-.32;
  if(seam)strength+=.35*overlap;
 }else{
  const tarn=wet+(secondary?.kind==='tidal' ? .32*overlap : 0)-.44;
  const coldSeam=secondary?.kind==='cirque'||secondary?.kind==='frostwood';
  const heath=.58*exposed+.38*(1-wet)+(coldSeam ? .13*overlap : 0)-.54;
  const shelter=tarn>0?tarn-bias:tarn;
  const exposure=heath>0?heath+bias:heath;
  habitat=shelter>exposure?'tarn':'heath';
  strength=Math.max(shelter,exposure);
 }
 const cover=blendAt(strength,0,.24)*blendAt(plot.first,.49,.73)*amount;
 return cover>0?{habitat,cover}:null;
}

function frontierHabitatAt(x,z){
 const plot=frontierLand(x,z);
 return plot?.first>.49?frontierHabitat(plot,frontierTerrainFacts(x,z,plot),frontierHabitatBias(x,z)):null;
}

function frontierTerrainHeight(x,z,cell){
 const {kind,sine,cosine,relief}=cell;
 const u=(x-cell.x)*cosine+(z-cell.z)*sine,v=(z-cell.z)*cosine-(x-cell.x)*sine;
 const shoulder=.5+.5*Math.cos(u*.038+1.3*Math.sin(v*.029));
 const roll=.5+.5*Math.cos(v*.045+u*.018);
 switch(kind){
  case 'steppe':return 1.35+1.6*shoulder+.83*roll;
  case 'meadow':return 2.4+4.7*shoulder**1.45+1.75*roll;
  case 'birch':return 1.5+2.8*shoulder+.83*roll;
  case 'rainwood':return .8+(5.9+2*relief)*shoulder**2+1.5*roll;
  case 'bamboo':return .79+3.1*shoulder**1.4+roll*(.55+1.08*shoulder);
  case 'bog':return .51+.49*shoulder+.38*roll;
  case 'dune':{
   const wave=(u*.094+1.5*Math.sin(v*.034))/(Math.PI*2),drift=wave-Math.floor(wave);
   return .71+(4.2+2.5*roll)*(drift<.74?blendAt(drift,0,.74):1-blendAt(drift,.74,1));
  }
  case 'badland':{
   const bench=1.7*blendAt(shoulder,.2,.35)+2.9*blendAt(shoulder,.49,.64)+3.2*blendAt(shoulder,.77,.92);
   return 1+bench*(.56+.44*roll);
  }
  case 'caldera':{
   const radius=Math.hypot(u,v*.83),rim=blendAt(radius,35,78)*(1-blendAt(radius,111,174));
   const breach=1-.46*blendAt(v,0,55)*(1-blendAt(Math.abs(u),8,42));
   return 1.5+12*rim*breach+1.1*roll+1.2*shoulder;
  }
  case 'tundra':return 2.1+2.3*shoulder+1.07*roll;
  case 'karst':{
   const fissure=Math.abs(Math.sin(u*.068+.34*Math.sin(v*.05)));
   const doline=(1-blendAt(fissure,.03,.45))*blendAt(roll,.63,.99);
   return 1.32+2.2*shoulder+1.4*roll-1.45*doline+.38*blendAt(fissure,.11,.19);
  }
 }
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
 const landform=frontierLandformAt(x,z,plot);
 let height=0,total=0;
 // Any number of climates can meet. A small change in their rank never
 // swaps out a term, and two cells of the same kind can have different strike.
 if(landform?.weight!==1)for(const {cell,weight} of plot.samples){
  const mass=(weight/plot.first)**5;
  height+=mass*frontierTerrainHeight(x,z,cell);total+=mass;
 }
 const weight=blendAt(plot.first,0,.89);
 const surface=total?height/total:landform.height;
 const grade=THREE.MathUtils.lerp(ordinary,landform?THREE.MathUtils.lerp(surface,landform.height,landform.weight):surface,weight);
 const facts=frontierTerrainFacts(x,z,plot,landform);
 if(!facts)return grade;
 const {amount,inlet,sill,swale,wetness,exposed}=facts;
 const recipe=frontierRecipeAt(x,z),profile=frontierRecipes[recipe?.id];
 const legacyWeight=1-(landform?.weight??0);
 const shape=profile?.cut?profile.cut*frontierRecipeFade(x,z,recipe):0;
 const groundedShape=recipe?.patch?(1-legacyWeight)*shape*.28*(.22*exposed-swale):0;
 const modified=grade+weight*(legacyWeight*(Math.max(0,grade-.22)*(.15*exposed-.30*swale)-
  .46*swale*wetness+shape*(.22*exposed-swale))-(1-legacyWeight)*.35*swale*wetness+groundedShape);
 const channel=THREE.MathUtils.lerp(modified,Math.min(modified,-.85+.67*sill),inlet);
 const ground=THREE.MathUtils.lerp(grade,channel,amount);
 const pool=frontierPoolAt(x,z);
 if(!pool)return ground;
 const r=frontierPoolRadius(pool,x,z),depth=basinWaterTypes[pool.kind]?.depth??.43;
 return r<13?Math.min(ground,THREE.MathUtils.lerp(pool.level-depth,ground,blendAt(r,pool.kind?3.7:4,13))):ground;
}

// A freshwater hollow is committed with its province. Put it inside one
// tile and away from built or connected waterworks so it cannot redraw a route.
function frontierPoolAt(x,z){return frontierPoolForProvince(provinceAt(x),provinceAt(z))}
function frontierPoolForProvince(a,b){
 const key=a+','+b;
 return record.terrain?.recipes?.[key]?.pool??record.terrain?.naturalPools?.[key];
}
function planFrontierPool(a,b,bog=false,recipe=null){
 let best=null,score=bog?.26:.45;
 for(let k=0;k<9;k++){
  const x=a*provinceSpan+(k%3-1)*30,z=b*provinceSpan+(Math.floor(k/3)-1)*30;
  if(recipe?.patch&&frontierRecipeFade(x,z,recipe)<.62)continue;
  const plot=frontierLand(x,z);
  if(!plot||plot.first<.69||frontierWeight(plot,'tidal')>.22)continue;
  const facts=frontierTerrainFacts(x,z,plot);
  if(!facts||facts.wetness<(bog?.39:.59))continue;
  const i=Math.floor(x/tileSize+.5),j=Math.floor(z/tileSize+.5);
  const site=remoteSite(i,j);
  if(site&&Math.hypot(site.x-x,site.z-z)<35)continue;
  const routes=tileWeirRoutes(i,j);
  const offsets=[[0,0],[-13,0],[13,0],[0,-13],[0,13],[-12,-12],[-12,12],[12,-12],[12,12]];
  if(offsets.some(([u,v])=>groundWeir(x+u,z+v,routes)||districtReserve(routes,x+u,z+v)))continue;
  const [center,...rim]=offsets.map(([u,v])=>terrainVertex(x+u,z+v,site,routes,null));
  const bank=Math.min(...rim);
  if(center-bank>.47||Math.max(...rim)-bank>1.95||bank<.35)continue;
  const fit=facts.wetness+.3*facts.swale-.32*Math.max(0,center-bank)+.18*tileNoise(a,b,8980+k);
  if(fit>score){best={x,z,level:Math.round(Math.min(center-.08,bank-.14)*100)/100};score=fit}
 }
 return best;
}

const frontierPoolMaterials=new Map();
function buildFrontierPools(tile){
 const x=tile.i*tileSize,z=tile.j*tileSize,half=tileSize/2;
 const pools=[];
 for(let a=provinceAt(x-half);a<=provinceAt(x+half);a++)for(let b=provinceAt(z-half);b<=provinceAt(z+half);b++){
  const pool=frontierPoolForProvince(a,b);
  if(!pool||Math.abs(pool.x-x)>=half||Math.abs(pool.z-z)>=half)continue;
  const spec=basinWaterTypes[pool.kind],materialKey=pool.kind??'classic';
  let material=frontierPoolMaterials.get(materialKey);
  if(!material){
   material=rippleMaterial(new THREE.MeshLambertMaterial({color:spec?.color??0x547c74,transparent:true,opacity:.76,depthWrite:false}));
   frontierPoolMaterials.set(materialKey,material);
  }
  const geometry=spec?new THREE.CircleGeometry(13,24).rotateX(-Math.PI/2).scale(1,1,spec.aspect):new THREE.PlaneGeometry(26,26).rotateX(-Math.PI/2);
  const mesh=new THREE.Mesh(geometry,material);
  if(spec){
   mesh.rotation.y=-Math.atan2(pool.axisZ,pool.axisX);
   (tile.changingPools??=[]).push({pool,mesh});
  }
  mesh.position.set(pool.x,frontierPoolLevel(pool),pool.z);mesh.renderOrder=1;mesh.userData.waterSurface=true;
  tile.root.add(mesh);pools.push(pool);
 }
 if(pools.length)tile.frontierPools=pools;
}

function tickFrontierPoolLevels(tile){
 for(const {pool,mesh} of tile.changingPools??[]){
  const level=frontierPoolLevel(pool);
  mesh.position.y=level;
  mesh.visible=level>pool.level-basinWaterTypes[pool.kind].depth+.004;
 }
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

// The same broad patterns guide both ground color and what grows on it.
function frontierGroundPattern(cell,x,z,y){
 const dx=x-cell.x,dz=z-cell.z,u=dx*cell.cosine+dz*cell.sine,v=dz*cell.cosine-dx*cell.sine;
 const patch=.5+.5*Math.sin(u*.085+Math.sin(v*.079))*Math.cos(v*.117);
 switch(cell.kind){
  case 'steppe':return .52*patch+.48*(.5+.5*Math.cos(u*.155+Math.sin(v*.047)));
  case 'meadow':return blendAt(patch,.27,.79);
  case 'birch':return .27+.64*patch;
  case 'rainwood':return .28*patch+.72*(.5+.5*Math.sin(u*.13+1.45*Math.sin(v*.066)));
  case 'bamboo':return .25+.53*blendAt(patch,.19,.73)+.16*(.5+.5*Math.cos(u*.18+v*.076));
  case 'bog':return .16+.60*blendAt(patch,.21,.69)+.20*(1-blendAt(y,.45,1.3));
  case 'dune':{
   const face=.5+.5*Math.cos(u*.094+1.5*Math.sin(v*.034));
   return .14+.58*blendAt(face,.55,.97)+.14*patch;
  }
  case 'badland':return .20+.57*blendAt(Math.cos(y*3.65+u*.016),-.42,.58)+.13*patch;
  case 'caldera':{
   const wash=.5+.5*Math.cos(Math.hypot(u,v*.83)*.16+.8*Math.sin(v*.084));
   return .26+.36*wash+.29*patch;
  }
  case 'tundra':return .14+.79*blendAt(patch,.26,.68);
  case 'karst':{
   const jointA=Math.abs(Math.sin(u*.27+.32*Math.sin(v*.14)));
   const jointB=Math.abs(Math.sin(v*.23+.65*Math.sin(u*.073)));
   return .12+.57*(1-blendAt(Math.min(jointA,jointB),.07,.52))+.19*patch;
  }
 }
 return patch;
}

let frontierLandformColors;
function tintFrontierGround(color,plot,x,z,y,scratch){
 if(!plot)return;
 const fold=.5+.5*Math.cos(x*.089+z*.052);
 const mottling=.5+.5*Math.sin(x*.083+1.21*Math.sin(z*.13))*Math.cos(z*.073-x*.034);
 const facts=frontierTerrainFacts(x,z,plot);
 const rock=facts?.landformWeight?(facts.landformWeight*(.12+.25*facts.exposed+.2*blendAt(facts.slope,.07,.22))):0;
 if(rock&&!frontierLandformColors)frontierLandformColors=Object.fromEntries(Object.entries(frontierLandforms)
  .map(([key,form])=>[key,new THREE.Color(form.soil)]));
 let red=0,green=0,blue=0,total=0;
 for(const {cell,weight} of plot.samples){
  const {kind}=cell,c=getFrontierColors(kind),mass=(weight/plot.first)**3;
  const dark=newFrontierBiomes[kind]?frontierGroundPattern(cell,x,z,y):
   kind==='tidal'?.78*(1-blendAt(y,-.43,.48))+.13*mottling:
   kind==='needle'?.40*fold+.16*mottling:.28+.48*mottling;
  scratch.copy(c.soil).lerp(c.shadow,dark);
  if(rock&&kind!=='tidal')scratch.lerp(frontierLandformColors[cell.form],rock);
  red+=scratch.r*mass;green+=scratch.g*mass;blue+=scratch.b*mass;total+=mass;
 }
 scratch.setRGB(red/total,green/total,blue/total);
 if(facts){
  const {amount,wetness,swale,sill,inlet,exposed}=facts;
  const damp=wetness*(.36+.64*swale)*(1-blendAt(y,.24,3.1));
  scratch.lerp(getFrontierColors('tidal').shadow,amount*(.44*damp+.29*inlet*(1-sill)));
  scratch.lerp(getFrontierColors('needle').soil,amount*(.18*exposed+.46*inlet*sill));
  const habitat=frontierHabitat(plot,facts,frontierHabitatBias(x,z));
  if(habitat){
   frontierHabitatColors??=Object.fromEntries(Object.entries(frontierHabitats)
    .map(([key,value])=>[key,new THREE.Color(value.soil)]));
   scratch.lerp(frontierHabitatColors[habitat.habitat],habitat.cover*.59);
  }
 }
 color.lerp(scratch,plot.first*.92);
}

function frontierSoilMaterial(kind){
 const image=document.createElement('canvas');image.width=image.height=64;
 const ctx=image.getContext('2d'),pixels=ctx.createImageData(64,64);
 for(let z=0;z<64;z++)for(let x=0;x<64;x++){
  const u=x*Math.PI/32,v=z*Math.PI/32;
  const speck=((Math.imul(x+991,374761393)^Math.imul(z+29,668265263))>>>23)/511-.5;
  const mark=kind==='chalk'?.35*Math.cos(u*5+v*2)*Math.sin(v*5-u*2):
   kind==='needle'?Math.cos(u*5+v*2+.9*Math.sin(v*3)):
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
 if(!fieldSoilMaterials){
  const base=new THREE.MeshLambertMaterial({vertexColors:true,map:rippleTexture(),flatShading:true});
  const grains=Object.fromEntries(frontierTypes.filter(kind=>!newFrontierBiomes[kind]).map(kind=>[kind,frontierSoilMaterial(kind)]));
  fieldSoilMaterials=[base,...frontierTypes.map(kind=>{
   const surface=newFrontierBiomes[kind]?.surface;
   if(!surface)return grains[kind];
   return grains[{grass:'canopy',peat:'tidal',sand:'needle',grit:'needle',stone:'cirque'}[surface]];
  }),frontierSoilMaterial('chalk'),fordGravelMaterial()];
 }
 return fieldSoilMaterials;
}

function fordGravelMaterial(){
 const size=32,image=document.createElement('canvas');
 image.width=image.height=size;
 const ctx=image.getContext('2d'),pixels=ctx.createImageData(size,size);
 // Four shades in one small repeat. The terrain vertices carry the larger bar shape.
 const shades=[202,224,240,255];
 for(let z=0;z<size;z++)for(let x=0;x<size;x++){
  const cell=(Math.floor(x/2)+Math.floor(z/2)*17)>>>0;
  const pebble=Math.imul(cell^0x9e3779b9,0x45d9f3b);
  const shade=shades[((pebble^pebble>>>16)+(x&1)-(z&1))&3];
  pixels.data.set([shade,shade,shade,255],4*(z*size+x));
 }
 ctx.putImageData(pixels,0,0);
 const map=new THREE.CanvasTexture(image);
 map.wrapS=map.wrapT=THREE.RepeatWrapping;
 map.repeat.set(46,48.8);
 map.magFilter=THREE.NearestFilter;
 return new THREE.MeshLambertMaterial({map,vertexColors:true,flatShading:true});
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
 const grid=tile?.frontierTide;
 if(tile&&!grid)return 0;
 const size=grid?.steps??16,pitch=tileSize/size;
 const left=(i-.5)*tileSize,top=(j-.5)*tileSize;
 const gx=(x-left)/pitch,gz=(z-top)/pitch;
 const ix=Math.min(size-1,Math.floor(gx)),iz=Math.min(size-1,Math.floor(gz));
 const u=gx-ix,v=gz-iz;
 let vertex;
 if(grid){
  tickFrontierTide(tile);
  const positions=grid.water.geometry.attributes.position;
  vertex=(dx,dz)=>positions.getY((iz+dz)*(size+1)+ix+dx);
 }else{
  // A tile outside the stream uses the same quantized mask, tide clock and
  // triangle diagonal as the water that will be built at these coordinates.
  if(!frontierReach(x-pitch,z-pitch)&&!frontierReach(x+pitch,z+pitch))return 0;
  const minutes=frontierWaterTick()/3;
  let covered=false;
  const samples=[];
  for(const [dx,dz] of (u+v<=1?[[0,0],[1,0],[0,1]]:[[1,1],[1,0],[0,1]])){
   const px=left+(ix+dx)*pitch,pz=top+(iz+dz)*pitch;
   const mask=Math.round(frontierTideCoverage(px,pz,frontierLand(px,pz))*255);
   covered||=mask>0;
   samples[(dz<<1)+dx]=Math.fround(frontierTideHeight(mask/255,px,pz,minutes));
  }
  if(!covered)return 0;
  vertex=(dx,dz)=>samples[(dz<<1)+dx];
 }
 const level=u+v<=1?vertex(0,0)*(1-u-v)+vertex(1,0)*u+vertex(0,1)*v:
  vertex(1,1)*(u+v-1)+vertex(1,0)*(1-v)+vertex(0,1)*(1-u);
 return Math.max(0,level-sandHeight(x,z));
}

function frontierTideCoverage(x,z,plot,routes){
 const local=frontierWeight(plot,'tidal');
 let weight=local;
 if(local>.19){
  const saved=record.terrain?.legacyFrontierRelief;
  const amount=saved?legacyFrontierFade(x,z,saved):1;
  if(amount){
   const creek=frontierTidalCreek(x,z);
   const inlet=tidalInletWeight(local,creek);
   weight=Math.max(local,amount*inlet);
  }
 }
 if(weight<=.29)return weight;
 if(routes===undefined){
  const i=Math.floor(x/tileSize+.5),j=Math.floor(z/tileSize+.5);
  routes=loadedTiles.get(i+','+j)?.weirRoutes??tileWeirRoutes(i,j);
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
 const wood=Math.max(frontierWeight(plot,'canopy'),frontierWeight(plot,'bog'),frontierWeight(plot,'rainwood'));
 const facts=frontierTerrainFacts(p.x,p.z,plot);
 if(wood>.31&&!dry){
  pace*=1-.22*wood*frontierForestMud(p.x,p.z,sandHeight(p.x,p.z),facts);
 }
 return pace;
}

function frontierStart(){
 const candidates=new Map();
 // Keep the title's random start useful even for a fresh or heavily explored copy.
 for(let ring=1;ring<=9&&candidates.size<frontierTypes.length;ring++){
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
