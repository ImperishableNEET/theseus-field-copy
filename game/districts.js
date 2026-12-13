'use strict';

function initWorkedFords(){
 const terrain=record.terrain;
 if(!terrain.foundationVersion){
  const surveyed=Object.keys(terrain.provinces);
  if(surveyed.length)terrain.legacyFoundations=Object.fromEntries(surveyed.map(key=>[key,1]));
  terrain.foundationVersion=1;
 }
 if(record.workedFordVersion)return;
 record.legacyWorkedFords=Object.keys(record.survey??{}).filter(id=>/^[^/]+\/-?\d+\/-?\d+$/.test(id));
 record.workedFordVersion=1;
}
function legacyFoundation(x,z){
 return !!record.terrain?.legacyFoundations?.[provinceAt(x)+','+provinceAt(z)];
}

// A permanent structure must stay grounded through ordinary high water.
// Use authored water geometry and unchanging high-water limits, so arriving
// in a drought or building a neighboring tile first cannot change the lot.
function foundationDryAt(x,z,ground,routes){
 const pool=frontierPoolAt(x,z);
 if(pool&&frontierPoolRadius(pool,x,z)<13&&ground<=(pool.spill??pool.level)+.08)return false;
 const stream=groundWeir(x,z,routes);
 if(stream&&stream.r<=stream.halfWidth+1.25)return false;
 if(ground>.31)return true;
 const tide=frontierTideCoverage(x,z,frontierLand(x,z),routes);
 return tide<=.30||ground>THREE.MathUtils.lerp(-1.8,.222,blendAt(tide,.30,.64))+.08;
}

function fordHouseFits(q,yaw,terrace,gate){
 const cs=Math.cos(yaw),sn=Math.sin(yaw);
 let low=Infinity,high=-Infinity;
 // Test the walls, center and both sides of the door approach.
 for(const dz of [-1.65,0,1.65,3.15])for(const dx of [-1.95,0,1.95]){
  const x=q.x+dx*cs+dz*sn,z=q.z-dx*sn+dz*cs;
  if(lakeDistance(x,z)<1.5||settlementReserve(x,z)||quarryBed(x,z)||freightGroundWeight(x,z)>.20)return false;
  const ground=lampBankHeight({x,z},gate);
  low=Math.min(low,ground);high=Math.max(high,ground);
  if(high-low>1.8||Math.abs(terrace-ground)>1.55)return false;
  const routes=tileWeirRoutes(Math.floor(x/tileSize+.5),Math.floor(z/tileSize+.5));
  if(!foundationDryAt(x,z,ground,routes))return false;
 }
 return true;
}

function workedFord(site){
 if(record.legacyWorkedFords?.includes(site.id))return true;
 const [,i,j]=site.id.split('/').map(Number);
 const col=Math.floor(i/2)*2,row=Math.floor(j/2)*2,rank=tileNoise(i,j,59021);
 if(rank>.43)return false;
 for(let x=col;x<col+2;x++)for(let z=row;z<row+2;z++){
  const other=remoteSite(x,z);
  if((other?.kind===8||other?.kind===13)&&other.id!==site.id&&tileNoise(x,z,59021)<rank)return false;
 }
 return true;
}

// A district follows the original wagon ruts. Build the plan before dressing
// any tile so a road crossing a tile boundary clears both sides of the seam.
function fordPlan(route){
 if(route.plan)return route.plan;
 const site=route.site,p=weirPoint(route,route.crossing),cs=Math.cos(p.yaw),sn=Math.sin(p.yaw);
 const x0=Math.floor(site.x),z0=Math.floor(site.z);
 const slope=.13+(tileNoise(x0,z0,1504)-.5)*.45;
 const line=x=>x*slope+Math.sign(x)*Math.max(0,Math.abs(x)-8)**2*.012;
 const at=(x,z)=>({x:p.x+x*cs+z*sn,z:p.z-x*sn+z*cs});
 const along=(x,z)=>(x-p.x)*cs-(z-p.z)*sn;
 const offset=(x,z,u)=>(x-p.x)*sn+(z-p.z)*cs-line(u);
 /** @type {{p: typeof p, at: typeof at, line: typeof line, along: typeof along, offset: typeof offset, lots: (FieldMotion & {yaw: number, ruined: boolean, replacement: boolean})[], worked: boolean, style?: string, high?: number, west?: number, east?: number, rebuilt?: boolean}} */
 const plan=route.plan={p,at,line,along,offset,lots:[],worked:workedFord(site)};
 const biome=groundBiome(p.x,p.z);
 const region=tileNoise(provinceAt(p.x),provinceAt(p.z),8712);
 plan.style=['sand','copper'].includes(biome)?'clay':['wood','orchard'].includes(biome)?'timber':'lime';
 // Low ground loses its cart sheds first. The opposite bank takes the trade.
 const west=lampBankHeight(at(-15,line(-15)),reedGate()),east=lampBankHeight(at(15,line(15)),reedGate());
 const high=plan.high=east>=west?1:-1;
 // Carters cut into high slopes and raise the low edge on fill.
 const apron=h=>Math.min(p.y+2.35,Math.max(p.y+.49,h));
 plan.west=apron(west);plan.east=apron(east);
 const relief=Math.abs(east-west);
 const moved=relief>1.2||region<.32;
 // A matching pair of notched lintels locates the replacement cart shed.
 // One survives as a fallen beam against the old wall.
 plan.rebuilt=moved;
 const legacy=legacyFoundation(site.x,site.z)||legacyFoundation(p.x,p.z);
 const gate=reedGate();
 const lot=(x,z,yaw,ruined,replacement=false)=>{
  if(!plan.worked)return;
  const q=at(x,z);
  if(lakeDistance(q.x,q.z)<1.5||Math.hypot(q.x,q.z)<148)return;
  const other=remoteSite(Math.floor(q.x/tileSize+.5),Math.floor(q.z/tileSize+.5));
  if(other&&other.id!==site.id&&Math.hypot(q.x-other.x,q.z-other.z)<18)return;
  const d=(q.z-site.z)*route.direction;
  const bed=weirPoint(route,d);
  if(Math.abs(q.x-bed.x)*Math.abs(Math.cos(bed.yaw))<bed.halfWidth+3.6)return;
  const facing=p.yaw+yaw;
  if(!legacy&&!fordHouseFits(q,facing,x<0?plan.west:plan.east,gate))return;
  plan.lots.push({...q,yaw:facing,ruined,replacement});
 };
 for(const side of [high,-high]){
  const x=side*14,turn=side===high?1:-1;
  if(side===high||moved||region>.66)lot(x,line(x)+turn*3.8,turn>0?Math.PI:0,side!==high&&moved);
  if(side!==high)continue;
  const y=line(side*20);
  if(moved||region>.56)lot(x+side*6,y,-side*Math.PI/2,false,moved);
 }
 if(!legacy&&!plan.lots.some(q=>!q.ruined)){
  plan.worked=false;
  plan.lots.length=0;
 }
 return plan;
}
// Sample in road coordinates even when the bend runs across a tile edge.
// A three-pace lattice needs a full shoulder outside each wheel track.
function fordGround(routes,x,z,ground){
 for(const route of routes){
  const flowDistance=(z-route.site.z)*route.direction;
  const fromSill=Math.abs(flowDistance-spillCrossingDistance);
  if(fromSill<6){
   const water=weirPoint(route,flowDistance);
   const lateral=Math.abs(x-water.x)*Math.abs(Math.cos(water.yaw));
   const bypass=route.tributary?.92*blendAt(lateral,water.halfWidth*.26,water.halfWidth*.62):0;
   const influence=(1-blendAt(fromSill,1.9,6))*(1-blendAt(lateral,water.halfWidth,water.halfWidth+3))*(1-bypass);
   // The ford bed stays submerged while individual stone crowns show.
   ground=THREE.MathUtils.lerp(ground,water.y-.105,influence);
  }
  if(Math.abs(flowDistance-route.crossing)>29)continue;
  const plan=fordPlan(route),u=plan.along(x,z),r=Math.abs(u);
  if(r>29)continue;
  const v=Math.abs(plan.offset(x,z,u));
  const d=(z-route.site.z)*route.direction,water=weirPoint(route,d);
  const side=Math.abs(x-water.x)*Math.abs(Math.cos(water.yaw));
  const terrace=u<0?plan.west:plan.east;
  const bank=blendAt(side,water.halfWidth*.50,water.halfWidth+1.6);
  const climb=blendAt(r,5.6,14);
  const sill=water.y-.13+.42*bank;
  const road=THREE.MathUtils.lerp(sill,terrace,climb);
  const influence=(1-blendAt(v,2.1,5.1))*(1-blendAt(r,20,28));
  ground=THREE.MathUtils.lerp(ground,road,influence);
  // Level each house footprint, tapering into the existing hillside.
  for(const lot of plan.lots){
   const ds=(x-lot.x)**2+(z-lot.z)**2;
   if(ds<49&&side>water.halfWidth+1)
    ground=THREE.MathUtils.lerp(ground,terrace,(1-blendAt(ds,15,49))*blendAt(side,water.halfWidth+1,water.halfWidth+4));
  }
 }
 for(const route of routes)ground-=fordWashoutCut(fordWashout(route),x,z);
 return ground;
}
function districtReserve(routes,x,z){
 for(const route of routes){
  const {lots,along,offset}=fordPlan(route);
  const u=along(x,z);
  if(Math.abs(u)<20&&Math.abs(offset(x,z,u))<2.65)return true;
  if(lots.some(q=>Math.abs(x-q.x)<3.4&&Math.abs(z-q.z)<3.4))return true;
  for(const edge of watershedRouteNetwork(route).edges){
   const [left,top,right,bottom]=edge.bounds;
   if(x<left||x>right||z<top||z>bottom)continue;
   const path=edge.bends;
   for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],dx=b.x-a.x,dz=b.z-a.z;
    const k=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1)));
    if((x-a.x-k*dx)**2+(z-a.z-k*dz)**2<4)return true;
   }
  }
 }
 return false;
}
function buildFordDistrict(t,route){
 const {p,lots,style,at}=fordPlan(route);
 if(Math.floor(p.x/tileSize+.5)!==t.i||Math.floor(p.z/tileSize+.5)!==t.j)return;
 const bank=group(0,0,0,t.root);
 const district={bank,p,route};
 (t.districts??=[]).push(district);
 if(route.plan.worked)buildWatershedBridge(t,district);
 buildWatershedTrails(t,district);
 for(const [i,q] of lots.entries()){
  const c=Math.cos(q.yaw),s=Math.sin(q.yaw);
  const height=(x,z)=>sandHeight(q.x+x*c+z*s,q.z-x*s+z*c);
  const ground=[height(-1.8,-1.5),height(1.8,-1.5),height(-1.8,1.5),height(1.8,1.5)];
  const y=Math.max(...ground),depth=y-Math.min(...ground);
  const house=districtHouse(bank,q.x,q.z,y,q.yaw,style,q.ruined,i+Math.abs(Math.floor(p.x)));
  if(depth>.12)box(0,-depth/2-.05,0,3.65,depth+.09,3.04,0x655c4d,house);
  if(route.plan.rebuilt && (q.ruined||q.replacement)){
   const beam=group(0,q.ruined?.36:1.59,1.62,house);
   if(q.ruined)beam.rotation.z=-.22;
   box(0,0,0,3.12,.22,.21,0x553126,beam);
   for(const x of [-1.14,-.89,.89,1.14])box(x,0,.11,.125,.21,.032,0xe1b26c,beam);
  }
  // The static house includes the optional repair beam and its sloping-bank foundation.
  house.userData.fieldSceneryBox=new THREE.Box3(
   new THREE.Vector3(-3,-Math.max(depth+.15,.4),-3),new THREE.Vector3(3,4.25,3));
  if(q.ruined){
   for(const [x,z,w,d] of [[0,-1.37,3.6,.26],[-1.66,-.05,.28,2.64],[1.66,-.05,.28,2.64],[-1.16,1.37,1.28,.26]]){
    const p=passagePoint(house,x,z);t.bodies.push(solid(p.x,p.z,w,d,q.yaw));
   }
   const remnant=passagePoint(house,.27,-.60);
   target(remnant.x,remnant.z,'E · Examine the old sill',()=>tell('The notches in this lintel match the newer house on the bank.',3),.91);
   (t.controls??=[]).push(targets.at(-1));
  }else{
   t.bodies.push(solid(q.x,q.z,3.6,3,q.yaw));
   const [,ri,rj]=route.site.id.split('/').map(Number);
   const roles=style==='timber'?['keeper','pantry','joinery']:style==='clay'?['pantry','weigh','kitchen']:['weigh','keeper','laundry'];
   const role=q.replacement?'weigh':roles[Math.floor(tileNoise(ri,rj,3493+i)*roles.length)];
   registerFieldBuilding(house,{id:'ford-house/'+route.site.id+'/'+i,role,front:1.54,doorX:.56,river:{i:ri,j:rj}},t);
  }
 }
 // The middle bands share the fixed datum at the center of the ford.
 for(const marker of watershedFordMarkers(route).slice(2)){
  const q=at(marker.x,marker.z),post=group(q.x,p.y,q.z,bank);
  post.rotation.y=p.yaw;
  box(0,-.06,0,.17,1.55,.17,0x554333,post);
  for(const y of [-.22,0,.22])box(0,y,0,y===0?.24:.19,.045,y===0?.24:.19,0xe0c99b,post);
  t.bodies.push(solid(q.x,q.z,marker.width,marker.depth,p.yaw));
 }
 buildFordSurveyStands(t,district);
 if(route.plan.worked){
  buildWatershedResidents(t,district);
  buildWatershedCart(district);
  if(district.cart)buildWatershedNotice(t,district);
  syncFordReturn(t,district);
 }
}
function buildFordSurveyStands(tile,district){
 const {route,p,bank}=district,{at,line,lots}=route.plan;
 const near=at(-10,line(-10)),far=at(10,line(10));
 const eastWest=Math.abs(far.x-near.x)>=Math.abs(far.z-near.z);
 const first=eastWest?(near.x<far.x?'West':'East'):(near.z<far.z?'North':'South');
 const second=eastWest?(first==='West'?'East':'West'):(first==='North'?'South':'North');
 for(const [side,name] of /** @type {[number, string][]} */ ([[-1,first],[1,second]])){
  let best=null;
  for(const distance of [9.8,11.6,8.6,13.2,15.3,17.4])for(const shoulder of [2.3,-2.3]){
   const u=side*distance,center=line(u);
   const q=at(u,center+shoulder),foot=at(u,center+shoulder*.52),road=at(u,center);
   if(lots.some(lot=>Math.hypot(q.x-lot.x,q.z-lot.z)<2.85||Math.hypot(foot.x-lot.x,foot.z-lot.z)<2.6))continue;
   const y=sandHeight(q.x,q.z),stand=sandHeight(foot.x,foot.z);
   const dry=(point,height)=>foundationDryAt(point.x,point.z,height,
    tileWeirRoutes(Math.floor(point.x/tileSize+.5),Math.floor(point.z/tileSize+.5)));
   if(!dry(q,y)||!dry(foot,stand)||!dry(road,sandHeight(road.x,road.z)))continue;
   const candidate={q,y,foot,score:Math.min(1,stand-p.y)-Math.abs(y-stand)*.6-(distance-9.8)**2*.015};
   if(!best||candidate.score>best.score)best=candidate;
  }
  if(!best)continue;
  const {q,y,foot}=best,stone=group(q.x,y,q.z,bank);
  stone.rotation.y=Math.atan2(p.x-q.x,p.z-q.z);
  rock(0,.20,0,.37,.36,.29,0x8c8070,stone);
  // A brass sight groove points from the dry shoulder to the river posts.
  for(const x of [-.12,.12])box(x,.45,0,.065,.11,.45,0xac9160,stone);
  const cut=fordWashout(route);
  target(foot.x,foot.z,cut?'E · Survey the washed bank':'E · Read the ford marks',()=>{
   const time=record.fieldMinutes;
   const state=streamStateAt(route,time);
   const stage=stageFrom(route,route.crossing,state);
   const reading=noteFieldFordReading(route.site.id,route.site.name,name,time,stage);
   if(cut){
    const loss=Math.max(0,cut.before-sandHeight(cut.x,cut.z)).toFixed(2);
    const text=cut.bank+' bank · '+loss+' paces below the old wheelway. The cart road turns upstream.';
    fieldNote('ford-washout/'+route.site.id,{title:route.site.name,kind:'Bank survey',text});
    tell(text,4);
   }else if(reading)tell(fordReadingLevel(reading)+'. Entered in the notebook.',3);
   sightFordFromStand(district,q,y,name);
  },1.9);
  (tile.controls??=[]).push(targets.at(-1));
 }
}

/** @typedef {{x:number,y:number,z:number}} FordSightPoint */
/** @typedef {{eye:FordSightPoint, yaw:number, pitch:number, posts:FordSightPoint[], bank:FordSightPoint|null, offset:[number,number]}} FordSightPlate */
/** @typedef {{key:string,plate:FordSightPlate,bank:FordSightPoint|null,bed:FordSightPoint|null}} FordSight */
function sightFordFromStand(district,q,y,name){
 const {route,p}=district,{at}=route.plan;
 const cut=fordWashout(route),watched=record.fordWashWatch?.[route.site.id];
 const key=route.site.id+'/'+name;
 /** @type {Record<string,FordSightPlate>} */
 const plates=record.fordSightPlates??={};
 let plate=plates[key];
 if(!plate){
  const posts=watershedFordMarkers(route).slice(2).map(mark=>({...at(mark.x,mark.z),y:p.y}));
  const eye={x:q.x,y:y+1.55,z:q.z};
  const x=(posts[0].x+posts[1].x)/2-eye.x,z=(posts[0].z+posts[1].z)/2-eye.z;
  const bank=cut??watched;
  plate={eye,yaw:Math.atan2(-x,-z),pitch:Math.atan2(p.y-eye.y,Math.hypot(x,z)),posts,
   bank:bank?{x:bank.x,y:bank.before,z:bank.z}:null,offset:[-.055,.04]};
  plates[key]=plate;
  const oldest=Object.keys(plates);
  if(oldest.length>48)delete plates[oldest[0]];
  saveBasin();
 }
 const bank=plate.bank??(cut?{x:cut.x,y:cut.before,z:cut.z}:null);
 const bed=bank&&cut?{...bank,y:sandHeight(bank.x,bank.z)}:null;
 surveyLook={yaw:plate.yaw,pitch:plate.pitch,ford:{key,plate,bank,bed}};
 locomotion.speed=0;pendingEvade=false;pendingCut=false;gameKeyboard.resetStick();
}
function recordDistrictEvent(kind,place,outcome){
 fieldTales?.observe(kind,place,{outcome});
}
// Each pair gives rainfall runoff and how much water the gate can release.
const watershedProfiles = {
 sand:[.09,.22], wood:[.10,.24], chalk:[.07,.22], basalt:[.15,.26],
 orchard:[.11,.23], copper:[.14,.26], frost:[.06,.21],
 needle:[.16,.28],tidal:[.15,.24],canopy:[.10,.30],cirque:[.14,.27],frostwood:[.08,.24]
};
function watershedProfile(route){
 if(route.profile)return route.profile;
 const biome=groundBiome(route.site.x,route.site.z);
 const base=newFrontierBiomes[biome]?.runoff??watershedProfiles[biome]??watershedProfiles.sand;
 return route.profile=route.catchment?[THREE.MathUtils.lerp(base[0],route.catchment.runoff,route.catchment.weight),base[1]]:base;
}
function streamSurface(route,d) {
 return weirLevelAt(route,d)+stageAt(route,d);
}
// A gate stroke is logged against the cartridge clock, so the downstream
// water keeps travelling when its tiles are unloaded or the game is saved.
const releaseSpeed=10,gateStroke=.675,releaseTail=3;
function markWeirGateChange(route,previous,next){
 const minutes=record.fieldMinutes;
 if(!route||!Number.isFinite(minutes)||previous===next)return;
 const releases=record.weirReleases??={};
 const id=route.site.id;
 const travelTime=Math.max(0,route.end)/releaseSpeed+releaseTail;
 const expires=minutes+travelTime;
 const changes=releases[id]?.changes??[];
 const history=changes.filter(change=>change[0]+travelTime>minutes).slice(-19);
 history.push([minutes,next-previous]);
 releases[id]={expires,changes:history};
 const active=Object.keys(releases).filter(key=>{
  if(releases[key].expires>minutes)return true;
  delete releases[key];
  return false;
 });
 active.sort((a,b)=>releases[b].expires-releases[a].expires);
 for(const key of active.slice(32))delete releases[key];
 route.stageTick=undefined;
}
function streamFloodHead(runoff){
 return .38*blendAt(runoff,.60,.98);
}
function streamStateAt(route,minutes,knownRunoff){
 if(route.parent)return tributaryStage(route,minutes);
 const {x,z,id}=route.site,[runoff,head]=watershedProfile(route);
 const stageOpen=record.survey[id]?.mechanism?1:0;
 const release=record.weirReleases?.[id];
 const stageChanges=release?.expires>minutes?release.changes:null;
 let upstream=stageOpen;
 if(stageChanges)for(const [started,delta] of stageChanges){
  upstream-=delta*(1-blendAt(minutes-started,0,gateStroke));
 }
 const catchmentRain=knownRunoff??districtRunoff(x,z,minutes);
 const rainStage=.02+runoff*catchmentRain+streamFloodHead(catchmentRain)+frontierSpringStage(route,minutes);
 const gateFraction=THREE.MathUtils.clamp(upstream,0,1),draw=head*gateFraction;
 return {rainStage,gateFraction,draw,stage:rainStage-draw,stageMinutes:minutes,stageChanges,stageOpen};
}
function streamStage(route){
 const tick=Math.floor(elapsed*9);
 if(route.stageTick!==tick)Object.assign(route,streamStateAt(route,record.fieldMinutes),{stageTick:tick});
 return route.stage;
}
function stageFrom(route,d,state){
 if(route.parent)return state.stage+state.draw*blendAt(-d,1,44);
 const tail=blendAt(d,-12,10);
 if(tail===0)return state.stage;
 const distance=Math.max(0,d);
 let outflow=state.stageOpen,pulse=0;
 if(state.stageChanges)for(const [started,delta] of state.stageChanges){
  const age=state.stageMinutes-started-distance/releaseSpeed;
  const rise=gateStroke+distance*.012;
  const passed=blendAt(age,0,rise);
  outflow-=delta*(1-passed);
  if(delta>0)pulse+=delta*passed*(1-blendAt(age,rise,releaseTail));
 }
 const strength=THREE.MathUtils.clamp(outflow/6+(.55-1/6)*pulse,0,.55);
 const release=watershedProfile(route)[1]*strength;
 return state.stage+(state.draw+release)*tail;
}
function stageAt(route,d){
 streamStage(route);
 return stageFrom(route,d,route);
}
function setStreamLevel(water){
 const state=water.userData,route=state.route;
 streamStage(route);
 water.position.y=route.rainStage;
 const releaseTime=route.stageChanges?route.stageMinutes:null;
 const geometryChanged=state.draw!==route.draw||state.releaseTime!==releaseTime;
 if(!geometryChanged && Math.abs(state.depthStage-route.rainStage)<.004)return;
 state.draw=route.draw;
 state.releaseTime=releaseTime;
 state.depthStage=route.rainStage;
 const {position,current}=water.geometry.attributes;
 for(let i=0;i<position.count;i++){
  if(geometryChanged)position.setY(i,streamSurface(route,current.getX(i))-route.rainStage);
  current.setZ(i,Math.max(0,position.getY(i)+route.rainStage-state.beds[i]));
 }
 current.needsUpdate=true;
 if(geometryChanged){
  position.needsUpdate=true;
  water.geometry.boundingSphere=null;
 }
}
function tickDistricts(t,p,dt){
 for(const water of t.streamWater)setStreamLevel(water);
 if(t.parts&&t.weirRoutes.length&&t.site&&mechanismKind(t.site)===8){
  const route=weirRoute(t.site),s=t.site.scale;
  const flow=t.parts.flow,d=flow.position.z*s;
  flow.position.y=.53+(stageAt(route,d)-route.fall*d+.014)/s;
  flow.rotation.x=Math.atan(route.fall);
 }
 for(const district of t.districts??[]){
  const {bank,p:center,route}=district;
  bank.visible=(center.x-p.x)**2+(center.z-p.z)**2<156**2;
  tickWatershedBridge(district,p);
  tickWatershedResidents(district,p,dt);
  tickWatershedCart(district,dt);
  if(!bank.visible){district.entry=0;district.onBed=false;continue}
  const x=route.plan.along(p.x,p.z);
  if(Math.abs(x)>9||Math.abs(route.plan.offset(p.x,p.z,x))>3.2){
   district.entry=0;district.onBed=false;continue;
  }
  if(Math.abs(x)<2&&district.entry)district.onBed=true;
  if(Math.abs(x)<4.5)continue;
  if(district.onBed&&district.entry*x<0){
   const d=(center.z-route.site.z)*route.direction;
   const stage=stageAt(route,d);
   const code=(Math.imul(Math.floor(route.site.x),31)^Math.floor(route.site.z))&8191;
   recordDistrictEvent('ford','ford',(code<<3)|(stage>.09?2:stage<-.10?1:0)|(x>0?4:0));
   if(route.plan.worked){
    rememberFordReturn(t,district,Math.sign(x),stage);
    rememberFordJourney(district,Math.sign(x));
   }
   const deck=district.bridge&&!district.bridge.failed;
   noteFieldRoute((deck?'bridge/':'ford/')+route.site.id,route.site.name,x>0,
    deck?'Took the timber deck both ways.':'Crossed both ways at the ford.');
  }
  district.entry=Math.sign(x);district.onBed=false;
 }
}
function streamDepth(x,z,sample=null,knownGround){
 const tile=loadedTiles.get(Math.floor(x/tileSize+.5)+','+Math.floor(z/tileSize+.5));
 if(!tile?.streamWater?.length)return 0;
 const gx=(x-(tile.i-.5)*tileSize)/groundPitch;
 const gz=(z-(tile.j-.5)*tileSize)/groundPitch;
 const i=Math.min(groundGrid-1,Math.floor(gx));
 const j=Math.min(groundGrid-1,Math.floor(gz));
 const stride=groundGrid+1, a=j*stride+i, u=gx-i, v=gz-j;
 let depth=0,ground=knownGround;
 for(const water of tile.streamWater){
  // Use the same clipped triangles as the visible water at the bank.
  const {route,coverage}=water.userData;
  const diagonal=coverage[a+1]*u+coverage[a+stride]*v;
  const edge=u+v<=1 ? coverage[a]*(1-u-v)+diagonal :
   coverage[a+stride+1]*(u+v-1)+coverage[a+1]*(1-v)+coverage[a+stride]*(1-u);
  if(edge<=0)continue;
  ground??=sandHeight(x,z);
  const d=(z-route.site.z)*route.direction,level=streamSurface(route,d);
  if(level-ground>depth){
   depth=level-ground;
   if(sample){sample.route=route;sample.distance=d;sample.level=level;}
  }
 }
 return depth;
}
function runningWaterNear(x,z){
 const tile=loadedTiles.get(Math.floor(x/tileSize+.5)+','+Math.floor(z/tileSize+.5));
 let best=null;
 for(const route of tile?.weirRoutes??[]){
  const along=(z-route.site.z)*route.direction;
  if(along<route.start-18||along>route.end+18||Math.abs(x-route.site.x)>45)continue;
  const cut=fordWashout(route);
  const offsets=[0,-4,4,-9,9,-15,15];
  /** @type {{x: number, y?: number, z: number, d: number}[]} */
  const points=offsets.map(offset=>{
   const d=THREE.MathUtils.clamp(along+offset,route.start+2,route.end-2);
   return {...weirPoint(route,d),d};
  });
  // A wet washout is another opening along the course. It competes with
  // the ordinary channel only when the rendered water actually reaches it.
  if(cut&&Math.hypot(cut.x-x,cut.z-z)<18&&streamDepth(cut.x,cut.z)>.025)
   points.push({x:cut.x,z:cut.z,d:(cut.z-route.site.z)*route.direction});
  for(const point of points){
   const {d}=point,range=Math.hypot(point.x-x,point.z-z);
   if(range>=18)continue;
   const surface=streamSurface(route,d),depth=surface-sandHeight(point.x,point.z);
   if(depth<=.025)continue;
   const stage=stageAt(route,d);
   const spill=route.gateFraction*blendAt(d,-2,4)*(1-blendAt(d,5,20));
   const raw=(1-blendAt(range,2,18))*blendAt(depth,.025,.24)*(.026+.11*Math.max(0,stage)+.026*spill);
   if(raw<=(best?.gain??0))continue;
   point.y=surface+.10;
   const path=fieldSoundPath(point,false);
   const gain=raw*(1-.81*path.cover);
   if(gain>(best?.gain??0)){
    best={x:point.x,z:point.z,gain,rate:.83+1.1*Math.max(0,stage)+.22*spill,
     brightness:1-.86*path.cover,reflection:fieldSoundReflection(point,path)};
   }
  }
 }
 return best;
}
