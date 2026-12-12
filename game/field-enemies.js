'use strict';

const fieldEnemySpecies={
 ram:{name:'Salt ram',range:5.8,wind:.79,speed:8.1,reach:5.25,water:.055,height:.86,radius:.79},
 mantis:{name:'Reed mantis',range:4.9,wind:1.02,speed:8.7,reach:2.85,water:.23,height:.98,radius:.71},
 bandit:{name:'Bandit',range:3.2,wind:.94,speed:4.7,reach:1.9,water:.06,height:1.05,radius:.53}
};
const fieldEnemyWetBiomes=new Set(['wood','orchard','canopy','tidal','rainwood','bamboo','bog','frostwood']);
const fieldEnemyDryBiomes=new Set(['sand','chalk','basalt','copper','needle','steppe','dune','badland','caldera','karst']);
const fieldEnemyTargetOwners=new WeakMap();
const fieldBanditWarningRange=6.8,fieldBanditClearance=9;
let fieldEnemies=[],fieldEnemyScanAt=0,fieldBanditQuietUntil=0;

function createFieldEnemy(kind,id,x,z,parent,angle,temperament=.5){
 const root=group(x,sandHeight(x,z),z,parent),body=group(0,0,0,root);
 const limbs=[],plates=[];
 let core;
 root.rotation.y=angle;
 if(kind==='ram'){
  rock(0,.66,.12,.72,.52,.81,0x5e4939,body);
  core=rock(0,.89,.25,.58,.28,.55,0xb97b46,body);
  for(const side of [-1,1]){
   const plate=group(side*.18,.95,.02,body);
   rock(side*.21,.14,.22,.46,.36,.69,0xa28765,plate);
   rock(side*.23,.39,.14,.24,.14,.46,0xdac29a,plate);
   plates.push(plate);
   rock(side*.18,.77,-.67,.083,.091,.065,0xde9c56,body);
   const horn=cone(side*.34,.87,-.75,.155,.5,0xddc5a0,5,body);
   horn.rotation.set(-1.32,0,-side*.36);
   for(const end of [-1,1]){
    const leg=group(side*.48,.47,end*.46,body);
    box(side*.08,-.21,0,.19,.49,.21,0x6d5340,leg);
    rock(side*.08,-.40,-.05,.16,.13,.20,0x97836b,leg);
    limbs.push({part:leg,side,end});
   }
  }
  rock(0,.67,-.52,.49,.30,.39,0x736451,body);
 }else if(kind==='bandit'){
  const figure=group(0,0,0,body);
  figure.rotation.y=Math.PI;
  const rig=watershedResidentRig(figure,1);
  rig.bucket.visible=false;
  box(0,-.45,.58,.065,.07,1.32,0x6e5542,rig.arms[1]);
  box(0,.46,.186,.32,.12,.04,0xb48b63,rig.torso).rotation.z=-.18;
  for(const [i,part] of rig.legs.entries())limbs.push({part,side:i?-1:1,end:1});
  plates.push(...rig.arms);
 }else{
  rock(0,.61,.29,.35,.30,.67,0x44584a,body);
  rock(0,1.03,-.12,.30,.42,.28,0x6e8161,body);
  rock(0,1.45,-.34,.29,.20,.25,0x89916a,body);
  core=rock(0,1.05,-.32,.20,.26,.13,0xd39857,body);
  for(const side of [-1,1]){
   rock(side*.16,1.49,-.48,.105,.084,.076,0xe1bd70,body);
   const arm=group(side*.23,1.17,-.23,body);
   box(side*.09,-.16,-.13,.093,.45,.095,0x5f7254,arm).rotation.x=.64;
   const blade=rock(side*.14,-.34,-.41,.10,.12,.33,0xb6a679,arm);
   blade.rotation.y=side*.24;plates.push(arm);
   for(const end of [-1,1]){
    const leg=group(side*.22,.50,.32+end*.26,body);
    box(side*.23,.01,0,.48,.068,.076,0x798365,leg).rotation.z=-side*.34;
    box(side*.45,-.27,.08,.073,.43,.072,0x565b44,leg).rotation.z=side*.32;
    limbs.push({part:leg,side,end});
   }
  }
 }
 const shadow=rock(0,.018,0,kind==='ram'?.92:.77,.017,.82,0x655e49,root);
 const species=fieldEnemySpecies[kind],size=.94+temperament*.12;
 body.scale.setScalar(size);shadow.scale.multiplyScalar(size);
 const c={id,kind,species,size,wind:species.wind*(.95+temperament*.10),root,body,limbs,plates,core,shadow,
  home:{x,z,angle},state:'idle',clock:0,visible:true,dx:0,dz:0,travel:0,reach:0,opening:0};
 fieldEnemyTargetOwners.set(root.position,c);
 return c;
}

function fieldEnemyGroundClear(c,x,z,maxSlope=.64){
 const r=c.root.position;
 return Math.hypot(x-c.home.x,z-c.home.z)<10&&canWalk(x,z)&&lakeDistance(x,z)>.99&&
  !fieldShelterCover(x,z)&&fieldWaterBody(x,z)<=c.species.water&&
  Math.abs(sandHeight(x,z)-r.y)<=maxSlope&&(c.kind!=='bandit'||fieldBanditOffRoute(c.tile,x,z));
}

function fieldEnemySight(a,b){
 const distance=Math.hypot(b.x-a.x,b.z-a.z);
 const height=sandHeight(a.x,a.z),end=sandHeight(b.x,b.z);
 for(let t=.55;t<distance-.32;t+=.65){
  const f=t/distance,x=a.x+(b.x-a.x)*f,z=a.z+(b.z-a.z)*f;
  if(!canWalk(x,z)||sandHeight(x,z)>height+(end-height)*f+1)return false;
 }
 return true;
}

function fieldEnemyHomeClear(tile,kind,x,z){
 if(tile.site&&Math.hypot(x-tile.site.x,z-tile.site.z)<19)return false;
 if(sites.some(site=>Math.hypot(x-site.x,z-site.z)<15)||Math.hypot(x-peak.x,z-peak.z)<16||
  Math.hypot(x,z-12)<19||freightGroundWeight(x,z)>.04||quarryBed(x,z)||settlementReserve(x,z)||
  districtReserve(tile.weirRoutes,x,z)||frontierSiteClearing(x,z)||fieldShelterCover(x,z)||lakeDistance(x,z)<1.02)return false;
 if(tile.fieldHabitat&&Math.hypot(x-tile.fieldHabitat.x,z-tile.fieldHabitat.z)<18)return false;
 if(passages.some(({g})=>Math.hypot(x-g.position.x,z-g.position.z)<13))return false;
 if(ferry?.docks.some(dock=>Math.hypot(x-dock.stop.x,z-dock.stop.z)<19))return false;
 const y=sandHeight(x,z),maxWater=fieldEnemySpecies[kind].water;
 return [[0,0],[1.15,0],[-1.15,0],[0,1.15],[0,-1.15]].every(([dx,dz])=>
  canWalk(x+dx,z+dz)&&Math.abs(sandHeight(x+dx,z+dz)-y)<.54&&fieldWaterBody(x+dx,z+dz)<=maxWater);
}

function fieldEnemyTilePlan(tile){
 const {i,j}=tile;
 if(i===0&&j===0)return [{kind:'ram',points:[[-16,-24],[-13,-28],[-11,-22],[-8,-30],[-7,-36]]}];
 if(lakeside&&i===Math.floor(lakeside.center.x/tileSize+.5)&&j===Math.floor(lakeside.center.z/tileSize+.5)){
  const points=[.38,.72,1.12,1.48,2.12,2.52,3.46,4.04,4.46,5.47].map(angle=>{
   const p=passagePoint(lakeside.frame,3+24*Math.cos(angle),-27+28*Math.sin(angle));
   return [p.x,p.z];
  });
  return [{kind:'mantis',points}];
 }
 if(tileNoise(i,j,4281)>.46)return [];
 const options={ram:[],mantis:[]},angle=tileNoise(i,j,4282)*Math.PI*2;
 for(let n=0;n<20;n++){
  const a=angle+n*2.399963,radius=10+n*1.45;
  const x=i*tileSize+Math.cos(a)*radius,z=j*tileSize+Math.sin(a)*radius;
  const biome=groundBiome(x,z),habitat=frontierHabitatAt(x,z)?.habitat;
  if(fieldEnemyWetBiomes.has(biome)||habitat==='fenwood'||habitat==='tarn')options.mantis.push([x,z]);
  else if(fieldEnemyDryBiomes.has(biome)||habitat==='saltstone')options.ram.push([x,z]);
 }
 return Object.entries(options).filter(([,points])=>points.length).sort((a,b)=>b[1].length-a[1].length)
  .map(([kind,points])=>({kind,points}));
}

function fieldBanditOffRoute(tile,x,z){
 if(evaluationPathClearance(x,z)||freightGroundWeight(x,z)>.02||settlementReserve(x,z)||
   districtReserve(tile.weirRoutes,x,z)||aqueductReserve(tile,x,z,12)||frontierSiteClearing(x,z))return false;
 return !record.throughRoads?.roads?.some(road=>road.ends.some(end=>Math.hypot(x-end.x,z-end.z)<24));
}

function findFieldBandit(tile){
 const {i,j}=tile,id=i+','+j+'/bandit',rank=tileNoise(i,j,7981);
 if(rank>.085||record.fieldEnemiesSpent[id]||Math.hypot(i,j)<2)return null;
 const firstI=Math.floor(i/3)*3,firstJ=Math.floor(j/3)*3;
 for(let u=firstI;u<firstI+3;u++)for(let v=firstJ;v<firstJ+3;v++){
  if(tileNoise(u,v,7981)<rank)return null;
 }
 const angle=tileNoise(i,j,7982)*Math.PI*2;
 for(let n=0;n<24;n++){
  const a=angle+n*2.399963,radius=14+n*.9;
  const x=i*tileSize+Math.cos(a)*radius,z=j*tileSize+Math.sin(a)*radius;
  if(!fieldEnemyDryBiomes.has(groundBiome(x,z))||!fieldEnemyHomeClear(tile,'bandit',x,z))continue;
  const places=[tile.frontierSite,tile.frontierWork,tile.frontierPool,tile.fieldShelter?.frame.position,
   tile.site,lakeside?.center,...sites];
  if(places.some(p=>p&&Math.hypot(x-p.x,z-p.z)<28))continue;
  const y=sandHeight(x,z);
  // Leave walkable ground on several sides of the warning circle.
  let exits=0,road=false,retreat=null;
  for(let exit=0;exit<8;exit++){
   const heading=exit*Math.PI/4,dx=Math.cos(heading),dz=Math.sin(heading);
   let clear=true,last=y;
   for(let r=1;r<=fieldBanditClearance;r++){
    const px=x+dx*r,pz=z+dz*r,py=sandHeight(px,pz);
    if(!fieldBanditOffRoute(tile,px,pz)){road=true;break}
    if(!canWalk(px,pz)||Math.abs(py-last)>.42||lakeDistance(px,pz)<1.02||
      fieldShelterCover(px,pz)||fieldWaterBody(px,pz)>fieldEnemySpecies.bandit.water)clear=false;
    last=py;
   }
   if(clear){
    exits++;
    retreat??={x:x+dx*fieldBanditClearance,z:z+dz*fieldBanditClearance};
   }
  }
  if(road||exits<4)continue;
  const c=createFieldEnemy('bandit',id,x,z,tile.root,a,tileNoise(i,j,7983));
  const stash=group(x,y,z,tile.root);
  box(.82,.18,-.72,.55,.34,.42,0x685243,stash).rotation.y=a;
  rock(1.21,.15,-.84,.24,.22,.24,0x9b8360,stash);
  c.tile=tile;
  c.retreat=retreat;
  c.root.visible=false;
  c.seenFromFar=false;
  c.warned=false;
  c.temperament=tileNoise(i,j,7984);
  if(tileNoise(i,j,7985)<.15&&!record.fieldEnemiesSpent[id+'/partner']){
   const px=x+(retreat.x-x)*.40,pz=z+(retreat.z-z)*.40;
   const partner=createFieldEnemy('bandit',id+'/partner',px,pz,tile.root,a+.65,c.temperament);
   Object.assign(partner,{tile,retreat,temperament:c.temperament,seenFromFar:false,warned:false,partner:c});
   partner.root.visible=false;
   c.partner=partner;
  }
  return c;
 }
 return null;
}

function findFieldEnemies(tile){
 if(tile.fieldEnemies)return tile.fieldEnemies;
 tile.fieldEnemies=[];
 for(const {kind,points} of fieldEnemyTilePlan(tile)){
  const id=tile.i+','+tile.j+'/'+kind;
  if(record.fieldEnemiesSpent?.[id])break;
  const home=points.find(([x,z])=>fieldEnemyHomeClear(
   loadedTiles.get(Math.floor(x/tileSize+.5)+','+Math.floor(z/tileSize+.5))??tile,kind,x,z));
  if(!home)continue;
  const angle=tile.i===0&&tile.j===0?Math.atan2(home[0],home[1]-12):
   tileNoise(tile.i,tile.j,kind==='ram'?4291:4292)*Math.PI*2;
  const temperament=tileNoise(tile.i,tile.j,4293);
  tile.fieldEnemies.push(createFieldEnemy(kind,id,...home,tile.root,angle,temperament));
  break;
 }
 const bandit=findFieldBandit(tile);
 if(bandit)tile.fieldEnemies.push(bandit);
 if(bandit?.partner)tile.fieldEnemies.push(bandit.partner);
 return tile.fieldEnemies;
}

function buildFieldEnemies(){
 fieldEnemies=[];
 fieldEnemyScanAt=-Infinity;
 fieldBanditQuietUntil=0;
 // Keep old and malformed cartridge saves loadable.
 if(!record.fieldEnemiesSpent||typeof record.fieldEnemiesSpent!=='object'||Array.isArray(record.fieldEnemiesSpent)){
  record.fieldEnemiesSpent={};
 }
}

function discoverFieldEnemies(){
 const p=hero.position,next=[];
 for(const tile of loadedTiles.values()){
  if(Math.abs(p.x-tile.i*tileSize)>65||Math.abs(p.z-tile.j*tileSize)>65)continue;
  next.push(...findFieldEnemies(tile));
 }
 for(const c of fieldEnemies)if(!next.includes(c)){
  c.root.visible=false;
  resetFieldEnemyHome(c);
  if(c.kind==='bandit'){c.seenFromFar=false;c.warned=false}
 }
 fieldEnemies=next;
}

function setFieldEnemyState(c,state){
 c.state=state;c.clock=0;
}
function resetFieldEnemyHome(c){
 if(c.state==='withdraw')setFieldEnemyState(c,'spent');
 if(c.state==='spent'){c.root.visible=false;return}
 const {x,z,angle}=c.home;
 c.root.position.set(x,sandHeight(x,z),z);c.root.rotation.y=angle;
 setFieldEnemyState(c,'idle');
 poseFieldEnemy(c,false);
}
function openFieldEnemy(c,duration){
 c.opening=duration;
 setFieldEnemyState(c,'open');
}
function aimFieldEnemy(c,dx,dz,distance){
 if(distance<.06)return;
 c.dx=dx/distance;c.dz=dz/distance;
 c.root.rotation.y=Math.atan2(-dx,-dz);
}
function tryFieldEnemyStep(c,dx,dz){
 const r=c.root.position,x=r.x+dx,z=r.z+dz;
 if(!fieldEnemyGroundClear(c,x,z))return false;
 r.set(x,sandHeight(x,z),z);
 return true;
}
function fieldEnemyHeroAvailable(p){
 return !riding&&!ferry?.passenger&&!benchRest&&!yardTalk&&!isPinned()&&!iceFallActive()&&!fieldShelterCover(p.x,p.z);
}
function hitFieldEnemyHero(c,dx,dz){
 if((c.kind==='ram'||c.kind==='bandit')&&guardIsSet(-c.dx,-c.dz)){
  shieldKick=.95;
  flashShieldEdge();
  if(audio)playFoley('rimKnock',audio.currentTime,179,.65);
  openFieldEnemy(c,2.05);
  return;
 }
 if(fieldConditionProtected()){
  openFieldEnemy(c,c.kind==='mantis'?1.92:1.25);
  return;
 }
 if(c.kind==='mantis'&&guardIsSet(-dx,-dz)){
  shieldKick=.60;
  flashShieldEdge();
 }
 noise(.12,.075);
 openFieldEnemy(c,1.20);
 if(bruiseFieldCondition())retreatFieldCondition(c.root.position);
}
function rushFieldEnemy(c,p,dt){
 const remaining=c.reach-c.travel,stride=Math.min(c.species.speed*dt,remaining);
 const steps=Math.max(1,Math.ceil(stride/.17)),step=stride/steps;
 for(let i=0;i<steps;i++){
  if(!tryFieldEnemyStep(c,c.dx*step,c.dz*step)){
   openFieldEnemy(c,1.55);
   return;
  }
  c.travel+=step;
  const r=c.root.position,dx=p.x-r.x,dz=p.z-r.z;
  const reach=(c.kind==='bandit'?.86:c.kind==='ram'?1.02:1.12)*c.size;
  if(Math.hypot(dx,dz)<reach&&Math.abs(sandHeight(p.x,p.z)-r.y)<.83&&!fieldShelterCover(p.x,p.z)){
   hitFieldEnemyHero(c,dx,dz);
   return;
  }
 }
 if(stride>=remaining)openFieldEnemy(c,c.kind==='mantis'?1.68:1.15);
}

function poseFieldEnemy(c,moving){
 const {body,kind,clock,state}=c;
 const wind=state==='wind'?Math.min(1,clock/c.wind):0;
 const open=state==='open'?Math.min(1,clock*12):0;
 const ram=kind==='ram',step=moving?Math.sin(clock*(state==='rush'?31:13)):0;
 if(kind==='bandit'){
  body.position.y=Math.abs(step)*.036;
  body.rotation.x=state==='rush'?-.13:0;
  c.plates[0].rotation.x=state==='warn'?-1.48:state==='idle'?-.20+Math.sin(clock*1.3)*.1:step*.27;
  c.plates[1].rotation.x=state==='rush'?-.9:wind*.85+open*.43;
  c.plates[1].rotation.z=state==='warn'?.37:wind*.30;
  for(const {part,side} of c.limbs)part.rotation.x=step*side*.43;
  return;
 }
 body.position.y=step*.045;
 body.rotation.x=ram?-.23*wind+(state==='rush'?-.13:0):-.19*wind+(state==='rush'?.31:0);
 for(const [i,part] of c.plates.entries()){
  const side=i?-1:1;
  if(ram)part.rotation.z=side*open*.69;
  else{
   part.rotation.x=-wind*1.99+(state==='rush'?.97:0)+open*.69;
   part.rotation.z=side*(wind*.24+open*.55);
  }
 }
 for(const {part,side,end} of c.limbs)part.rotation.x=step*side*end*.46;
 c.core.visible=open>.05;
}

function fieldBanditCanWarn(c,p){
 const d=conductor,camp=d?.camp?.place;
 if(!d||d.rest>0||d.pressure>.25||d.beat==='recover'||d.pendingListen||d.clock<d.quiet||
   elapsed<fieldBanditQuietUntil||currentFieldCondition()<2||
   (camp&&Math.hypot(camp.x-p.x,camp.z-p.z)<50))return false;
 if(fieldEnemies.some(enemy=>enemy!==c&&enemy!==c.partner&&enemy.state!=='spent'&&
    Math.hypot(enemy.root.position.x-p.x,enemy.root.position.z-p.z)<13))return false;
 // The director can suppress or favor eligible bandits without changing their homes.
 const setting=d.fieldHostilityWeight;
 const weight=Number.isFinite(setting)?Math.max(0,Math.min(1,setting)):(d.beat==='stir'?.85:.65);
 return c.temperament<weight;
}

function tryFieldBanditWarning(c,p,distance,dx,dz){
 if(!c.seenFromFar||c.warned||distance>=fieldBanditWarningRange||!fieldBanditCanWarn(c,p)||
   !fieldEnemySight(c.root.position,p))return;
 c.warned=true;
 c.attacked=false;
 fieldBanditQuietUntil=elapsed+100;
 aimFieldEnemy(c,dx,dz,distance);
 setFieldEnemyState(c,'warn');
 const partner=c.partner;
 if(partner?.seenFromFar&&partner.state==='idle'&&
   Math.hypot(p.x-partner.home.x,p.z-partner.home.z)<fieldBanditWarningRange+1&&fieldEnemySight(partner.root.position,p)){
  partner.warned=true;
  partner.attacked=false;
  setFieldEnemyState(partner,'warn');
 }
 tell(partner?'Bandit: This stash is ours. Go around.':'Bandit: This stash is mine. Go around.',2.6);
 tone(166,.18,'triangle');
}

function advanceFieldEnemy(c,p,dt){
 const r=c.root.position,dx=p.x-r.x,dz=p.z-r.z,distance=Math.hypot(dx,dz);
 const bandit=c.kind==='bandit';
 if(bandit&&distance>fieldBanditClearance){
  c.seenFromFar=true;
  c.warned=false;
  c.attacked=false;
 }
 c.root.visible=distance<34&&(bandit?c.seenFromFar&&c.state!=='spent':c.state!=='spent'||c.clock<.55);
 if(!c.root.visible){
  if(c.state!=='idle'&&c.state!=='spent')resetFieldEnemyHome(c);
  return;
 }
 c.clock+=dt;
 if(c.state==='spent'){
  c.body.scale.y=c.size*Math.max(.1,1-c.clock*1.7);
  c.shadow.visible=c.clock<.55;
  return;
 }
 const available=fieldEnemyHeroAvailable(p)&&(!bandit||fieldBanditOffRoute(c.tile,p.x,p.z));
 let moving=false;
 if(c.state==='idle'){
  if(bandit){
   if(available)tryFieldBanditWarning(c,p,distance,dx,dz);
  }else if(c.clock>.72&&available&&distance<c.species.range&&fieldEnemySight(r,p)){
   aimFieldEnemy(c,dx,dz,distance);
   setFieldEnemyState(c,c.kind==='mantis'&&distance>2.65?'stalk':'wind');
   tone(c.kind==='ram'?144:304,.18,'triangle');
   if(typeof reportFieldAnimalAlarm==='function')reportFieldAnimalAlarm('predator',c.id,r.x,r.z,.9,2.4);
  }
 }else if(c.state==='warn'){
  if(!available||distance>fieldBanditWarningRange+1||!fieldEnemySight(r,p))setFieldEnemyState(c,'idle');
  else{
   aimFieldEnemy(c,dx,dz,distance);
   if(c.clock>=1.65&&distance<c.species.range&&!c.partner?.attacked){
    c.attacked=true;
    setFieldEnemyState(c,'wind');
   }
  }
 }else if(c.state==='stalk'){
  if(!available||distance>c.species.range+1||c.clock>1.9||!fieldEnemySight(r,p)){
   setFieldEnemyState(c,'return');
  }else{
   aimFieldEnemy(c,dx,dz,distance);
   moving=distance>2.65&&tryFieldEnemyStep(c,c.dx*dt*2.05,c.dz*dt*2.05);
   if(!moving)setFieldEnemyState(c,'wind');
  }
 }else if(c.state==='wind'){
  if(!available||distance>c.species.range+(bandit?.25:1.15)||
    (bandit&&!fieldEnemySight(r,p)))setFieldEnemyState(c,'return');
  else if(c.clock>=c.wind){
   c.travel=0;c.reach=c.species.reach;
   setFieldEnemyState(c,'rush');
   tone(c.kind==='ram'?98:403,.10,'triangle');
  }else if(c.clock<c.wind*.39){
   aimFieldEnemy(c,dx,dz,distance);
  }
 }else if(c.state==='rush'){
  if(!available||(bandit&&distance>c.species.range+.25))setFieldEnemyState(c,'return');
  else{moving=true;rushFieldEnemy(c,p,dt)}
 }else if(c.state==='open'){
  if(c.clock>=c.opening)setFieldEnemyState(c,'return');
 }else if(c.state==='withdraw'){
  const dx=c.retreat.x-r.x,dz=c.retreat.z-r.z,left=Math.hypot(dx,dz);
  if(left>.16&&c.clock<7){
   aimFieldEnemy(c,dx,dz,left);
   const stride=Math.min(left,dt*2.1);
   moving=tryFieldEnemyStep(c,c.dx*stride,c.dz*stride);
  }
  if((!moving&&c.clock>.55)||c.clock>=7){
   setFieldEnemyState(c,'spent');
   c.root.visible=false;
  }
 }else{
  const hx=c.home.x-r.x,hz=c.home.z-r.z,homeDistance=Math.hypot(hx,hz);
  if(homeDistance<.10)resetFieldEnemyHome(c);
  else{
   aimFieldEnemy(c,hx,hz,homeDistance);
   const stride=Math.min(dt*2.2,homeDistance);
   moving=tryFieldEnemyStep(c,c.dx*stride,c.dz*stride);
   // A high tide or a fixed obstruction may cut off the walk home.
   if(!moving&&distance>c.species.range+2)resetFieldEnemyHome(c);
   else if(!moving&&c.clock>1.25)setFieldEnemyState(c,'idle');
  }
 }
 poseFieldEnemy(c,moving);
}

function tickFieldEnemies(dt){
 if(phase!=='desert'||!dt)return;
 if(elapsed>=fieldEnemyScanAt){
  fieldEnemyScanAt=elapsed+.42;
  discoverFieldEnemies();
 }
 for(const c of fieldEnemies)advanceFieldEnemy(c,hero.position,dt);
 if(typeof tickFieldBanditLookout==='function')tickFieldBanditLookout(fieldEnemies,hero.position,dt);
}

function fieldEnemyTargetable(c){
 if(phase!=='desert'||c.state==='spent'||!c.root.visible||!fieldEnemies.includes(c))return false;
 if(c.kind==='bandit'&&!['wind','rush','open'].includes(c.state))return false;
 const r=c.root.position,p=hero.position;
 return Math.hypot(r.x-p.x,r.z-p.z)<12&&Math.abs(r.y-sandHeight(p.x,p.z))<2.1&&fieldEnemySight(r,p);
}
function fieldEnemyOwnsTarget(target){
 return Boolean(target&&fieldEnemyTargetOwners.has(target));
}
function fieldEnemyGuardTarget(locked){
 if(locked){
  const c=fieldEnemyTargetOwners.get(locked);
  return c&&fieldEnemyTargetable(c)?locked:null;
 }
 let target=null;
 for(const c of fieldEnemies)if(fieldEnemyTargetable(c))target=nearerCombatTarget(target,c.root.position);
 return target;
}
function fieldEnemySwordTarget(locked){
 const c=fieldEnemyTargetOwners.get(fieldEnemyGuardTarget(locked));
 if(!c)return null;
 const {x,y,z}=c.root.position;
 return {x,y:y+c.species.height*c.size,z,radius:c.species.radius*c.size,hard:c.state!=='open',
  bash(){
   if(c.kind!=='mantis'||c.state!=='wind')return false;
   openFieldEnemy(c,1.62);
   return true;
  },
  hit(){
   if(c.state!=='open')return;
   if(c.kind==='bandit'){
    tell(c.partner?'The bandits give ground.':'The bandit surrenders and backs away.',2.5);
    for(const member of c.partner?[c,c.partner]:[c]){
     setFieldEnemyState(member,'withdraw');
     record.fieldEnemiesSpent[member.id]=true;
    }
    saveBasin();
    return;
   }
   setFieldEnemyState(c,'spent');
   record.fieldEnemiesSpent[c.id]=true;
   saveBasin();
   tone(c.kind==='ram'?111:193,.25,'triangle');
  }
 };
}
function fieldEnemyDistance(x,z){
 let distance=Infinity;
 for(const c of fieldEnemies)if(c.state!=='spent'){
  const r=c.root.position;
  distance=Math.min(distance,Math.hypot(x-r.x,z-r.z));
 }
 return distance;
}
function fieldHostileDistance(x,z){
 let distance=Infinity;
 for(const c of fieldEnemies)if(c.kind==='bandit'&&c.root.visible&&c.state!=='spent'){
  const r=c.root.position;
  distance=Math.min(distance,Math.hypot(x-r.x,z-r.z));
 }
 return distance;
}
function fieldEnemyThreat(){
 return fieldEnemies.some(c=>['stalk','wind','rush','open'].includes(c.state)&&
  Math.hypot(hero.position.x-c.root.position.x,hero.position.z-c.root.position.z)<8);
}
function fieldEnemyHint(){
 const locked=fieldEnemyTargetOwners.get(guardTarget);
 const p=hero.position;
 let c=null,nearest=9;
 for(const enemy of fieldEnemies){
  if((locked&&enemy!==locked)||!enemy.root.visible||!['warn','wind','rush','open'].includes(enemy.state))continue;
  const q=enemy.root.position,distance=Math.hypot(p.x-q.x,p.z-q.z);
  if(distance<nearest){nearest=distance;c=enemy}
 }
 if(!c)return '';
 if(c.state==='warn')return 'Give the bandit room and pass around';
 if(c.state==='wind'||c.state==='rush')return c.kind==='ram'?'F · Brace for the charge':'Dodge sideways';
 if(c.state==='open'&&nearest<3)return 'Click · Strike';
 return '';
}
