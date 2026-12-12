// Provinces meet along the terrain lattice. Their edges taper to common ground.
const provinceSpan=192;
function provinceAt(n){return Math.floor(n/provinceSpan+.5)}
const frontierRecipes={
 water:{name:'Water margins',channel:1.65,wet:.17,cut:.64,habitat:-.10,plants:.10,
  weather:{name:'lingering drizzle',arrival:.04,departure:.13,mist:.16}},
 ridge:{name:'Dry divides',channel:-.78,wet:-.13,cut:-.63,habitat:.10,plants:-.07,
  weather:{name:'quick clearing',arrival:-.09,departure:-.13,mist:-.13}},
 grove:{name:'Sheltered groves',channel:.35,wet:.07,cut:.32,habitat:-.08,plants:.16,
  weather:{name:'morning fog',arrival:.06,departure:.07,mist:.23}},
 cold:{name:'Cold shoulders',channel:0,wet:0,cut:0,habitat:.06,plants:-.08,temperature:-2.4,
  weather:{name:'low shoulder cloud',arrival:.02,departure:.03,mist:.07}}
};
function frontierRecipeAt(x,z){
 return record.terrain?.recipes?.[provinceAt(x)+','+provinceAt(z)]??null;
}
function frontierProvinceFade(x,z){
 const a=provinceAt(x),b=provinceAt(z);
 return blendAt(provinceSpan*.5-Math.max(Math.abs(x-a*provinceSpan),Math.abs(z-b*provinceSpan)),0,32);
}
function frontierRecipeFade(x,z,recipe=frontierRecipeAt(x,z)){
 if(recipe?.patch){
  const {x:cx,z:cz}=recipe.patch;
  return 1-blendAt(Math.hypot(x-cx,z-cz),10,43);
 }
 return frontierProvinceFade(x,z);
}
function frontierHabitatBias(x,z){
 const rule=record.terrain?.habitatRules?.[provinceAt(x)+','+provinceAt(z)]??0;
 const recipe=frontierRecipeAt(x,z),profile=frontierRecipes[recipe?.id];
 return (rule?rule*.07*frontierProvinceFade(x,z):0)+
  (profile?profile.habitat*frontierRecipeFade(x,z,recipe):0);
}
const frontierRecipeKinds=Object.keys(frontierRecipes);
function frontierRecipeSites(a,b){
 const fits={};
 // Probe land already defined by the base climate and drainage. Sampling the
 // inner square also keeps every fitted patch inside its committed province.
 for(const dx of [-45,0,45])for(const dz of [-45,0,45]){
  const x=a*provinceSpan+dx,z=b*provinceSpan+dz;
  const plot=frontierLand(x,z);
  if(!plot||plot.first<.68||frontierWeight(plot,'tidal')>.21)continue;
  const land=frontierLandformAt(x,z,plot);
  if(!land)continue;
  const {kind,cold}=plot.primary;
  const {wetness,exposed,swale}=frontierTerrainFacts(x,z,plot,land);
  const wooded=kind==='canopy'||kind==='frostwood'||newFrontierBiomes[kind]?.wooded;
  const stable=1-blendAt(land.slope,.08,.22);
  const options={
   water:blendAt(wetness,.52,.76)*blendAt(swale,.37,.77)*stable,
   ridge:blendAt(land.height,4.4,9.5)*blendAt(exposed,.43,.72)*(1-blendAt(wetness,.44,.68)),
   grove:wooded?blendAt(wetness,.38,.61)*(1-blendAt(exposed,.40,.70))*stable:0,
   cold:blendAt(cold,.52,.70)*blendAt(land.height,4.2,8.8)*blendAt(exposed,.31,.58)*
    (1-blendAt(land.slope,.12,.26))
  };
  for(const [id,fit] of Object.entries(options)){
   if(fit>.16&&fit>(fits[id]?.fit??0))fits[id]={x,z,fit};
  }
 }
 return fits;
}
function chooseFrontierRecipe(a,b,beat){
 const trail=record.terrain?.exploration;
 if(!trail||beat==='recover'||!frontierRecipeKinds.some(id=>trail[id]>.1))return null;
 const fits=frontierRecipeSites(a,b);
 const choices=frontierRecipeKinds.filter(id=>fits[id]&&trail[id]>.1).map(id=>{
  const evidence=Math.min(8,trail[id]);
  return {id,evidence,rate:evidence*.60*fits[id].fit};
 });
 const ordinary=beat==='listen'?9:7,total=ordinary+choices.reduce((sum,{rate})=>sum+rate,0);
 let roll=tileNoise(a,b,8971)*total-ordinary;
 if(roll<0)return null;
 for(const {id,evidence,rate} of choices){
  roll-=rate;
  if(roll<0){
   const {x,z}=fits[id];
   return {id,evidence:Math.round(evidence*10)/10,patch:{x,z}};
  }
 }
 return null;
}
function observeFrontierExploration(d,step){
 if(!step||step>=1||d.rest>0||ferry?.passenger)return;
 d.recipeTravel=(d.recipeTravel??0)+step;
 if(d.recipeTravel<12)return;
 d.recipeTravel=0;
 const {x,z}=hero.position;
 if(protectedGround(x,z))return;
 const key=Math.floor(x/12)+','+Math.floor(z/12);
 const recent=d.recipeCells??=[];
 if(recent.includes(key))return;
 recent.push(key);if(recent.length>32)recent.shift();
 const ground=sandHeight(x,z),biome=groundBiome(x,z);
 const water=[[0,0],[-4,0],[4,0],[0,-4],[0,4]].some(([dx,dz])=>fieldWaterDepthAt(x+dx,z+dz)>.055);
 const near=[sandHeight(x-10,z),sandHeight(x+10,z),sandHeight(x,z-10),sandHeight(x,z+10)];
 const low=Math.min(...near),high=Math.max(...near);
 const ridge=!water&&high-low>1.4&&ground>low+(high-low)*.78;
 const grove=biome==='wood'||biome==='canopy'||biome==='frostwood'||biome==='orchard'||newFrontierBiomes[biome]?.wooded;
 const cold=ridge&&(frontierLand(x,z)?.primary.cold??0)>.55;
 const trail=record.terrain.exploration??={water:0,ridge:0,grove:0,cold:0};
 for(const [id,seen] of [['water',water],['ridge',ridge],['grove',grove],['cold',cold]])
  trail[id]=Math.min(8,(trail[id]||0)*.87+(seen?1:0));
}
// Signed weight keeps the two outer climates mutually exclusive. The survey basin,
 // reed passage, lake and first chalk shelf lie inside the untouched survey corridor.
function frontierMix(x,z){
 const edge=blendAt(Math.max(Math.abs(x)-230,z-140,-z-800),0,150);
 if(!edge)return 0;
 const field=Math.sin(x*.0037+z*.0029+.64*Math.sin(z*.005+(record.seed%37)*.09));
 return edge*Math.sign(field)*blendAt(Math.abs(field),.38,.82);
}
// Two further climates form coherent patches while the approach to the tower,
// the survey basin, and the crossing to chalk retain their established grades.
function uplandMix(x,z){
 const edge=blendAt(Math.max(Math.abs(x)-292,z-220,-z-945),0,115);
 if(!edge)return 0;
 const field=climateNoise(x/365,z/365,431);
 return edge*(blendAt(field,.58,.76)-blendAt(1-field,.58,.76));
}
function groundBiome(x,z){
 const outer=frontierLand(x,z);
 if(outer?.first>.49)return outer.primary.kind;
 const upland=uplandMix(x,z);if(upland>.5)return 'copper';if(upland<-.5)return 'frost';
 return baseGroundBiome(x,z);
}
function baseGroundBiome(x,z){
 const mix=frontierMix(x,z);if(mix>.5)return 'basalt';if(mix<-.5)return 'orchard';
 const v=latitude(x,z);return v>655?'chalk':v>360?'wood':'sand';
}
function reedBearing(n){
 return (n+.27)*Math.PI/3;
}
// Old stands of trees already have narrow drainage alleys. A later hill may
// give the surveyor the height to discover what stands at the far end of one.
function reedAlley(x,z){
 const gate=reedGate(),dx=x-gate.x,dz=z-gate.z;
 if(Math.abs(dx)>150||Math.abs(dz)>150)return false;
 for(let n=0;n<6;n++){
  const a=reedBearing(n),ux=Math.sin(a),uz=Math.cos(a),along=dx*ux+dz*uz;
  if(along>5&&along<150&&Math.abs(dx*uz-dz*ux)<4.8)return true;
 }
 return false;
}
function planRootRidge(a,b){
 const cx=a*provinceSpan,cz=b*provinceSpan,gate=reedGate();
 function clear(x,z){
  if(Math.abs(x-cx)>54||Math.abs(z-cz)>54||groundBiome(x,z)!=='wood'||lakeDistance(x,z)<2.1||Math.hypot(x-gate.x,z-gate.z)<57)return false;
  const i=Math.floor(x/tileSize+.5),j=Math.floor(z/tileSize+.5),site=remoteSite(i,j);
  return !site||Math.hypot(x-site.x,z-site.z)>33;
 }
 // Near the reed door, look for an existing alley that can carry a return view.
 if(tileNoise(a,b,1113)<.64){
  for(let n=0;n<6;n++)for(const dist of [86,111,132,65]){
   const ang=reedBearing(n),x=gate.x+dist*Math.sin(ang),z=gate.z+dist*Math.cos(ang);
   if(clear(x,z))return {x,z,reed:true};
  }
 }
 for(let n=0;n<12;n++){
  const x=cx+(tileNoise(a,b,1120+n*2)-.5)*94,z=cz+(tileNoise(a,b,1121+n*2)-.5)*94;
  if(clear(x,z))return {x,z,reed:false};
 }
 return null;
}
function rootCrossSection(r,x,z){
 const dx=x-r.x,dz=z-r.z;
 const target=r.reed?reedGate():peak,dist=Math.hypot(target.x-r.x,target.z-r.z);
 const ux=(target.x-r.x)/dist,uz=(target.z-r.z)/dist;
 const along=dx*ux+dz*uz,across=dx*uz-dz*ux;
 // Three buttresses unite into one broad crown. Each has a gentle walk-up from the wet end.
 const flare=blendAt(-along,7,46),bend=2.5*Math.sin(along*.074)*flare;
 const fork=12*flare,width=6.5-2.6*flare;
 const side=Math.min(Math.abs(across-bend),Math.abs(across-bend-fork),Math.abs(across-bend+fork));
 const section=1-blendAt(side,width*.30,width+3.4);
 const rise=blendAt(along,-51,-4)*(1-blendAt(along,4,27));
 return {height:section*rise*9.2,along,side};
}
function ridgeClearing(r,x,z){
 const dx=x-r.x,dz=z-r.z;
 if(Math.hypot(dx,dz)<8)return true;
 for(const target of (r.reed?[peak,reedGate()]:[peak])){
  const dist=Math.hypot(target.x-r.x,target.z-r.z),ux=(target.x-r.x)/dist,uz=(target.z-r.z)/dist;
  const along=dx*ux+dz*uz;
  if(along>0&&along<Math.min(dist,115)&&Math.abs(dx*uz-dz*ux)<4.9+along*.035)return true;
 }
 return false;
}
function rootRidgeAt(x,z){return record.terrain?.ridges?.[provinceAt(x)+','+provinceAt(z)]}
function prepareTerrainFrontier(i,j){
 const journal=record.terrain??={provinces:{},habits:{}};
 const newPools=[];
 let changed=false;
 for(let a=provinceAt((i-2.5)*tileSize);a<=provinceAt((i+2.5)*tileSize);a++)
 for(let b=provinceAt((j-2.5)*tileSize);b<=provinceAt((j+2.5)*tileSize);b++){
  const key=a+','+b;if(Object.hasOwn(journal.provinces,key))continue;
  const biome=groundBiome(a*provinceSpan,b*provinceSpan);
  const bias=journal.habits[biome]||0;
  const roll=tileNoise(a,b,891);
  const beat=conductor?.memory===record.director?conductor?.beat:'roam';
  // Even a strong habit leaves room for a plain stretch or the contrary landform.
  const quiet=beat==='recover'?.64:beat==='listen'?.44:.33;
  const chanceOfHigh=.5+.23*Math.tanh(bias/4);
  journal.provinces[key]=roll<quiet?0:roll<quiet+(1-quiet)*chanceOfHigh?1:-1;
  if(frontierCatalog[biome]){
   const kind=geologicPoolType(biome,frontierLandformAt(a*provinceSpan,b*provinceSpan));
   let natural=false;
   if(kind&&tileNoise(a,b,8988)<basinWaterTypes[kind].chance){newPools.push({a,b,kind});natural=true}
   else if(!kind&&biome==='bog'&&tileNoise(a,b,8988)<.75){newPools.push({a,b,bog:true});natural=true}
   // Commit the small accent bias with the province. Revisiting it during a
   // different director beat must not reroll features or their collision.
   const relief=beat==='recover'?-.12:beat==='listen'?-.04:0;
   const accent=Math.round(100*(relief+.10*Math.tanh(bias/6)))/100;
   if(accent)(journal.habitatAccents??={})[key]=accent;
   // Influence only the contest between habitats already supported by the land.
   // Commit before any neighboring tiles stream into view.
   const rule=beat==='recover'?0:bias>1.35?1:bias< -1.35||beat==='listen'?-1:0;
   if(rule)(journal.habitatRules??={})[key]=rule;
   const recipe=chooseFrontierRecipe(a,b,beat);
   if(recipe){
    (journal.recipes??={})[key]=recipe;
    if((recipe.id==='water'||recipe.id==='grove')&&biome!=='tidal'&&!natural)newPools.push({a,b,recipe});
   }
  }
  if((journal.towerLooks||0)>=2&&biome==='wood'&&beat!=='recover'&&tileNoise(a,b,1111)<.38+.035*Math.min(8,journal.towerLooks)){
   const ridge=planRootRidge(a,b);
   if(ridge){(journal.ridges??={})[key]=ridge;journal.provinces[key]=2}
  }
  changed=true;
 }
 for(const {a,b,recipe,bog,kind} of newPools){
  const pool=kind?planGeologicPool(a,b,kind):planFrontierPool(a,b,bog,recipe);
  if(pool){
   if(recipe)recipe.pool=pool;
   else (journal.naturalPools??={})[a+','+b]=pool;
  }
 }
 if(changed)saveBasin();
}
function observeGroundChoice(d,step){
 if(!step||step>=1)return;
 d.groundTravel=(d.groundTravel||0)+step;
 if(d.groundTravel<8)return;
 d.groundTravel=0;
 const {x,z}=hero.position;if(protectedGround(x,z)||d.rest>0)return;
 const y=sandHeight(x,z),near=[sandHeight(x-10,z),sandHeight(x+10,z),sandHeight(x,z-10),sandHeight(x,z+10)];
 const lower=Math.min(...near),upper=Math.max(...near);
 if(upper-lower<1.6)return;
 const relative=(y-lower)/(upper-lower);
 const biome=groundBiome(x,z),habits=record.terrain.habits;
 habits[biome]=Math.max(-12,Math.min(12,(habits[biome]||0)*.94+(relative>.75?1:relative<.25?-1:0)));
}
function provinceRelief(x,z,wet,chalk,ordinary){
 const upland=uplandMix(x,z);
 const mix=frontierMix(x,z);
 if(mix){
  const f=x*.053+z*.031+1.1*Math.sin(z*.024);
  const ridge=.5+.5*Math.cos(f);
  const local=mix>0?.8+2*blendAt(ridge,.24,.46)+3.6*blendAt(ridge,.63,.82):.65+2*ridge+.6*Math.sin(x*.07-z*.043);
  ordinary=THREE.MathUtils.lerp(ordinary,local,Math.abs(mix));
 }
 if(upland){
  const phase=x*.027+z*.032+1.12*Math.sin(z*.018-x*.006);
  const shoulder=.5+.5*Math.cos(phase);
  if(upland>0){
   const ribs=.5+.5*Math.sin(x*.081-z*.049+phase);
   const benches=1.1+3.5*blendAt(shoulder,.24,.53)+4.6*blendAt(shoulder,.60,.91);
   ordinary=THREE.MathUtils.lerp(ordinary,benches-.95*ribs*shoulder,upland);
  }else{
   const swell=.5+.5*Math.cos(x*.051-z*.036+.9*Math.sin(phase));
   const hollow=.48+6.1*(swell*shoulder)**1.35;
   ordinary=THREE.MathUtils.lerp(ordinary,hollow,-upland);
  }
 }
 const a=provinceAt(x),b=provinceAt(z),choice=record.terrain?.provinces[a+','+b];
 if(!choice||Math.abs(mix)>.99)return ordinary;
 const dx=x-a*provinceSpan,dz=z-b*provinceSpan;
 const edge=blendAt(96-Math.max(Math.abs(dx),Math.abs(dz)),0,30);
 if(!edge)return ordinary;
 if(choice===2){
  const ridge=record.terrain.ridges?.[a+','+b];
  if(ridge)return ordinary+rootCrossSection(ridge,x,z).height*edge;
 }
 const angle=tileNoise(a,b,753)*Math.PI*2,c=Math.cos(angle),s=Math.sin(angle);
 const u=c*dx+s*dz,v=c*dz-s*dx;
 const fold=u+9*Math.sin(v*.033+angle)+3*Math.sin(v*.085);
 // High country: broken dune spines, narrow peat levees, and solitary chalk tables.
 // Low country: salt pans, braided flood runs, and scalloped chalk sinks.
 const distance=Math.hypot(u*.78,v);
 let sand,wood,stone;
 if(choice>0){
  sand=ordinary*.52+11*Math.exp(-((fold/10)**2))*(.65+.35*Math.cos(v*.043));
  wood=.06+3.8*Math.exp(-((fold/7)**2))+1.2*(.5+.5*Math.cos((v+u)*.1))**3;
  stone=1.4+11*(1-blendAt(distance+3*Math.sin(v*.15),16,30))+3*(1-blendAt(distance,30,44));
 }else{
  const rim=distance+4*Math.sin(v*.095+angle);
  sand=.16+ordinary*blendAt(rim,22,49)+2.1*Math.exp(-(((rim-34)/7)**2));
  const fork=Math.min(Math.abs(fold-11*Math.sin(v*.055)),Math.abs(fold+10*Math.sin(v*.042+1.2)));
  wood=-.30+2.4*blendAt(fork,3,12);
  stone=.36+4*blendAt(rim,12,22)+4.3*blendAt(rim,26,37);
  stone*=.18+.82*blendAt(Math.abs(fold),2,11);
 }
 const local=THREE.MathUtils.lerp(THREE.MathUtils.lerp(sand,wood,wet),stone,chalk);
 return THREE.MathUtils.lerp(ordinary,local,edge*(1-Math.abs(mix))*(1-Math.abs(upland)));
}
