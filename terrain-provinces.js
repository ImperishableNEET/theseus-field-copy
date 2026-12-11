// Provinces meet along the terrain lattice. Their edges taper to common ground.
const provinceSpan=192;
function provinceAt(n){return Math.floor(n/provinceSpan+.5)}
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
 let changed=false;
 for(let a=provinceAt((i-2.5)*tileSize);a<=provinceAt((i+2.5)*tileSize);a++)
 for(let b=provinceAt((j-2.5)*tileSize);b<=provinceAt((j+2.5)*tileSize);b++){
  const key=a+','+b;if(Object.hasOwn(journal.provinces,key))continue;
  const bias=journal.habits[groundBiome(a*provinceSpan,b*provinceSpan)]||0;
  const roll=tileNoise(a,b,891);
  const beat=conductor?.memory===record.director?conductor?.beat:'roam';
  // Even a strong habit leaves room for a plain stretch or the contrary landform.
  const quiet=beat==='recover'?.64:beat==='listen'?.44:.33;
  const chanceOfHigh=.5+.23*Math.tanh(bias/4);
  journal.provinces[key]=roll<quiet?0:roll<quiet+(1-quiet)*chanceOfHigh?1:-1;
  if((journal.towerLooks||0)>=2&&groundBiome(a*provinceSpan,b*provinceSpan)==='wood'&&beat!=='recover'&&tileNoise(a,b,1111)<.38+.035*Math.min(8,journal.towerLooks)){
   const ridge=planRootRidge(a,b);
   if(ridge){(journal.ridges??={})[key]=ridge;journal.provinces[key]=2}
  }
  changed=true;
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
