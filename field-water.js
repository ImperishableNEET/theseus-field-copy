'use strict';

// Surface heights and depth tests come from the existing water geometry. The
// chemistry values are local estimates for the survey instruments.
const dryFieldWater=Object.freeze({
 kind:'dry',depth:0,flowX:0,flowZ:0,speed:0,temperature:null,
 salinity:null,ph:null,pressure:0,freezingPoint:null,waterClass:null
});
const poolSampleOrigin=new THREE.Vector3();
// Sheet meshes generated on the world lattice can use the same pair of
// triangles as the renderer. Curved and placed pools retain their ray test.
function fieldWaterGridLevel(mesh,x,z){
 const grid=mesh.userData.surfaceGrid;
 if(!grid)return null;
 const {segments,west,north,spacing}=grid;
 const gx=(x-west)/spacing,gz=(z-north)/spacing;
 if(gx<0||gz<0||gx>segments||gz>segments)return null;
 const i=Math.min(segments-1,Math.floor(gx)),j=Math.min(segments-1,Math.floor(gz));
 const stride=segments+1,a=i+j*stride,b=a+1,c=a+stride,d=c+1,u=gx-i,v=gz-j;
 const position=mesh.geometry.attributes.position;
 return (u+v<=1?position.getY(a)*(1-u-v)+position.getY(b)*u+position.getY(c)*v:
  position.getY(d)*(u+v-1)+position.getY(b)*(1-v)+position.getY(c)*(1-u))+mesh.position.y;
}
const fieldWaterQueries=new Map();
let waterQueryFrame,waterQueryWorld,waterQueryMinute,waterQueryPhase;
function fieldWaterBody(x,z,sample,ground){
 if(waterQueryFrame!==elapsed||waterQueryWorld!==world||waterQueryMinute!==record?.fieldMinutes||waterQueryPhase!==phase){
  fieldWaterQueries.clear();
  waterQueryFrame=elapsed;waterQueryWorld=world;waterQueryMinute=record?.fieldMinutes;waterQueryPhase=phase;
 }
 const key=x+','+z;
 let result=fieldWaterQueries.get(key);
 if(!result){
  result={kind:'dry',level:null,depth:0};
  result.depth=sampleFieldWaterBody(x,z,result,ground);
  if(fieldWaterQueries.size<160)fieldWaterQueries.set(key,result);
 }
 if(sample)Object.assign(sample,result);
 return result.depth;
}
function sampleFieldWaterBody(x,z,sample,ground){
 if(phase!=='desert'||frontierSiteDry(x,z)||onBankPlanks(x,z))return 0;
 const deck=fieldWalkableDeck(x,z),rock=fieldRockSurface(x,z,ground);
 if(deck!==null||rock)ground=Math.max(deck??-Infinity,rock?.y??-Infinity,ground??sandHeight(x,z));
 const tile=loadedTiles.get(Math.floor(x/tileSize+.5)+','+Math.floor(z/tileSize+.5));
 let depth=streamDepth(x,z,sample,ground),kind=depth>0?'stream':'dry';
 const lake=lakeDistance(x,z);
 if(lake<1.18){
  ground??=sandHeight(x,z);
  const below=.48-ground;
  if(below>depth){depth=below;kind='lake'}
 }
 if(tile?.frontierTide){
  const tidal=frontierTidalDepth(x,z);
  if(tidal>depth){depth=tidal;kind='tide'}
 }
 for(const pool of tile?.frontierPools??[]){
  if(Math.abs(x-pool.x)>13||Math.abs(z-pool.z)>13)continue;
  if(pool.kind&&frontierPoolRadius(pool,x,z)>13)continue;
  ground??=sandHeight(x,z);
  const level=frontierPoolLevel(pool);
  if(level-ground>depth){
   depth=level-ground;kind='tarn';
   if(sample){sample.margin=depth;sample.pool=pool;sample.level=level;}
  }
 }
 if(inQuarryWater(x,z)&&depth<.09){depth=.09;kind='race'}
 if(frontierSiteWet(x,z)&&depth<.085){depth=.085;kind='drain'}
 if(depth<.075&&tile&&throughRoadWetGround(tile,x,z)){
  depth=.075;kind='drain';
 }
 // Pools are level scene meshes. Only test these at their local bounds.
 const nearOasis=Math.abs(x+6)<7&&Math.abs(z-8.4)<4;
 const pool=tile?.parts?.poolWater,surface=tile?.root.userData.water;
 if(depth<.025&&surface?.visible&&surface.userData.surfaceGrid){
  const level=fieldWaterGridLevel(surface,x,z);
  if(level!==null){
   ground??=sandHeight(x,z);
   if(level-ground>depth){depth=level-ground;kind='pool'}
   if(sample)sample.margin=level-ground;
  }
 }
 const ungridded=surface&&!surface.userData.surfaceGrid?surface:null;
 if(depth<.025&&(nearOasis||pool||ungridded)){
  ground??=sandHeight(x,z);
  const surfaces=[nearOasis?oasisSurface:null,pool,ungridded];
  waterProbe.set(poolSampleOrigin.set(x,Math.max(12,ground+3),z),waterDown);
  for(const mesh of surfaces){
   if(!mesh?.visible)continue;
   if(mesh===pool&&Math.hypot(x-tile.site.x,z-tile.site.z)>13)continue;
   mesh.updateWorldMatrix(true,false);
   const hit=waterProbe.intersectObject(mesh,false)[0];
   if(!hit)continue;
   const delta=hit.point.y-ground;
   if(delta>depth){depth=delta;kind=mesh===oasisSurface?'oasis':'pool'}
   if(sample&&mesh!==pool)sample.margin=Math.max(sample.margin??-Infinity,delta);
  }
 }
 if(sample)sample.kind=kind;
 return depth;
}
function fieldWaterDepthAt(x,z,ground){
 return fieldWaterBody(x,z,null,ground);
}
const waterSurveys={
 stream:{salt:.28,ph:7.25,mean:8.9,response:.27},
 lake:{salt:.44,ph:7.55,mean:10.7,response:.13},
 tide:{salt:35,ph:8.04,mean:11.8,response:.22},
 race:{salt:.64,ph:7.9,mean:10.4,response:.29},
 drain:{salt:1.2,ph:7.0,mean:9.7,response:.49},
 oasis:{salt:7.8,ph:8.25,mean:14.2,response:.41},
 pool:{salt:1.8,ph:7.55,mean:10.7,response:.45},
 tarn:{salt:.16,ph:6.85,mean:9.3,response:.38}
};
const waterClimateCells=new Map();
const waterClimateSpan=4;
let waterClimateStamp,waterClimateSeed;
function fieldWaterClimate(x,z,minute){
 const stamp=Math.floor(minute);
 if(waterClimateStamp!==stamp||waterClimateSeed!==record.seed){
  waterClimateCells.clear();waterClimateStamp=stamp;waterClimateSeed=record.seed;
 }
 const ix=Math.round(x/waterClimateSpan),iz=Math.round(z/waterClimateSpan),key=ix+','+iz;
 let cell=waterClimateCells.get(key);
 if(cell)return cell;
 const px=ix*waterClimateSpan,pz=iz*waterClimateSpan;
 cell={climate:fieldClimateAt(px,pz,minute),wet:districtWetness(px,pz,minute),biome:groundBiome(px,pz)};
 if(waterClimateCells.size>=96)waterClimateCells.delete(waterClimateCells.keys().next().value);
 waterClimateCells.set(key,cell);
 return cell;
}
function fieldWaterAt(x,z){
 const body={},depth=fieldWaterBody(x,z,body);
 if(depth<=.006)return dryFieldWater;
 const {kind,route,distance,pool}=body,minute=record.fieldMinutes;
 const profile=waterSurveys[kind],{climate,wet,biome}=fieldWaterClimate(x,z,minute);
 const air=climate.temperature,weather=climate.rainfall;
 const carbonate=biome==='chalk'||biome==='karst'||kind==='race';
 const peat=biome==='wood'||biome==='canopy'||biome==='frostwood'||biome==='bog';
 const basin=basinWaterTypes[pool?.kind];
 let salinity=(basin?.salt??profile.salt)*(1-.23*weather-.33*wet);
 let flowX=0,flowZ=0;
 if(kind==='stream'){
  const course=weirPoint(route,distance),edge=Math.abs(x-course.x)*Math.abs(Math.cos(course.yaw));
  const conduit=(1-.62*blendAt(edge,course.halfWidth*.36,course.halfWidth+1))*
   (.31+.69*blendAt(depth,.015,.49));
  // Gate pulses already travel down the channel. Read the moving head here.
  const release=Math.max(0,stageAt(route,distance)-route.stage)*blendAt(distance,-9,4);
  const joined=route.tributary?blendAt(distance,route.tributary.join-1,route.tributary.join+8):0;
  const speed=conduit*(.54+1.14*blendAt(route.fall,.008,.085)+.68*wet+release*9+joined*.15);
  flowX=Math.sin(course.yaw)*speed;flowZ=Math.cos(course.yaw)*speed;
 }else if(kind==='tide'){
  const creek=frontierTidalCreek(x,z);
  const rising=frontierTideLevel(x,z,minute+1)-frontierTideLevel(x,z,minute-1);
  const exchange=Math.max(-1,Math.min(1,rising/.032));
  const speed=exchange*(.28+.7*(1-blendAt(creek.distance,1.5,9)))*blendAt(depth,.01,.33);
  flowX=Math.sin(creek.heading)*speed;flowZ=Math.cos(creek.heading)*speed;
  salinity*=.81+.19*blendAt(frontierTideLevel(x,z,minute),-.4,.19)+.06*exchange;
 }else if(kind==='race'){
  const speed=.42+1.14*blendAt(quarryWorks?.draw??0,0,1);
  flowX=46/quarryRun*speed;flowZ=14/quarryRun*speed;
 }else if(kind==='lake'||kind==='pool'||kind==='tarn'){
  const wind=fieldWindAt(x,z),speed=Math.min(.38,wind.openSpeed*.022);
  flowX=wind.x*speed;flowZ=wind.z*speed;
 }
 if(kind==='oasis')salinity+=3.5*(1-wet)*blendAt(air,12,30);
 const freezingPoint=-.054*salinity;
 const temperature=Math.max(freezingPoint,profile.mean+(air-11)*profile.response+3.9*fieldDateAt(minute).warmth);
 const minerals=route?.catchment?.carbonate??((carbonate?.47:0)-(peat?.67:0));
 const ph=THREE.MathUtils.clamp((basin?.ph??profile.ph+minerals)-.19*weather,5.5,8.9);
 // Gauge pressure at the bed, treating one world pace as one metre for survey readings.
 const pressure=(1000+.75*salinity)*9.81*depth/1000;
 return {kind,depth,flowX,flowZ,speed:Math.hypot(flowX,flowZ),temperature,salinity,ph,pressure,
  freezingPoint,waterClass:salinity<.5?'Fresh':salinity<30?'Brackish':'Salt'};
}
function nearestFieldWater(x,z){
 const at=fieldWaterAt(x,z);
 if(at.depth>.025)return {x,z,water:at};
 for(const radius of [1.25,2.5,4,6])for(let i=0;i<8;i++){
  const angle=i*Math.PI/4,px=x+radius*Math.cos(angle),pz=z+radius*Math.sin(angle);
  if(fieldWaterDepthAt(px,pz)>.035)return {x:px,z:pz,water:fieldWaterAt(px,pz)};
 }
 return null;
}

const icePitch=2.5,iceMinCover=.035,icePeople=.12,iceHorse=.23;
/** @type {{key?: string, thickness: number, depth: number, level: number, covered: boolean, broken: boolean}} */
const openFieldIce=Object.freeze({thickness:0,depth:0,level:0,covered:false,broken:false});
const iceWeather=new Map(),iceCells=new Map(),brokenIce=new Map();
let iceWorld,icePeriod,iceRevision=0,iceView,iceLoad,iceShore,iceMesh;
const iceBalance={actor:null,loss:0,until:0,started:0,side:1,speed:0,directionX:0,directionZ:0};
function resetFieldIce(){
 iceWorld=world;icePeriod=undefined;iceWeather.clear();iceCells.clear();brokenIce.clear();
 iceMesh=null;iceView=null;iceLoad=null;iceShore=null;iceRevision++;
 iceBalance.actor=null;iceBalance.loss=iceBalance.until=0;
}
function refreshIceClimate(){
 iceWeather.clear();iceCells.clear();iceRevision++;
}
function sampledIceWeather(x,z,minute){
 const ix=Math.round(x/12),iz=Math.round(z/12),key=ix+','+iz;
 let samples=iceWeather.get(key);
 if(samples)return samples;
 const px=ix*12,pz=iz*12,place=fieldClimatePlace(px,pz),phase=districtFrontPhase(px,pz);
 const rule=fieldWeatherRule(px,pz);
 const interval=180;
 samples=[];
 for(let since=minute-8*1440;since<minute;since+=interval){
  const at=since+interval*.5,date=fieldDateAt(at);
  samples.push(fieldTemperature(place,at,date,districtPrecipitation(phase,at,rule)));
 }
 if(iceWeather.size>=384)iceWeather.delete(iceWeather.keys().next().value);
 iceWeather.set(key,samples);
 return samples;
}
function waterIceThickness(samples,water){
 // Fast water replenishes heat under the sheet. Deep water must first cool
 // through a larger layer, and dissolved salt depresses the freezing point.
 const depth=blendAt(water.depth,.14,2.2),flow=blendAt(water.speed,.08,2.2);
 const freezeAt=water.freezingPoint-.32-3.8*flow-1.75*depth;
 let energy=0;
 for(const air of samples){
  const cold=freezeAt-air;
  energy=Math.max(0,Math.min(34,energy+Math.max(0,cold)*.125*(1-.62*flow)
   -Math.max(0,-cold)*.186));
 }
 return Math.max(0,Math.min(.47,.091*Math.sqrt(Math.max(0,energy-(.3+1.7*depth)))));
}
function fieldIceAt(x,z,ground){
 if(phase!=='desert')return openFieldIce;
 if(iceWorld!==world)resetFieldIce();
 const period=Math.floor(record.fieldMinutes/30);
 if(icePeriod!==period){icePeriod=period;refreshIceClimate()}
 const i=Math.floor(x/icePitch),j=Math.floor(z/icePitch),key=i+','+j;
 const sample={};
 const depth=fieldWaterBody(x,z,sample,ground);
 if(depth<.025)return openFieldIce;
 const k=key+'|'+sample.kind;
 let thickness=iceCells.get(k);
 if(thickness===undefined){
  // Prefer a representative sample at the centre of the ice panel.
  const cx=(i+.5)*icePitch,cz=(j+.5)*icePitch;
  let water=fieldWaterAt(cx,cz);
  if(water.kind!==sample.kind)water=fieldWaterAt(x,z);
  thickness=waterIceThickness(sampledIceWeather(cx,cz,period*30),water);
  if(iceCells.size>=2048)iceCells.delete(iceCells.keys().next().value);
  iceCells.set(k,thickness);
 }
 const broken=(brokenIce.get(key)??-Infinity)>record.fieldMinutes;
 return {key,thickness,depth,level:(ground??sandHeight(x,z))+depth+.018,covered:!broken&&thickness>=iceMinCover,broken};
}
// Only broad ramps and thin shelves opt in. Keep the rendered triangles as
// the standing surface, rather than rounding an irregular slab to a box.
function rockShelfBuilder(tile,draw,x,z,yaw,width,depth){
 const body=solid(x,z,width*2,depth*2,yaw);
 body.rockSurface=true;
 body.horseJumpTop=-Infinity;
 tile.bodies.push(body);
 const shelf={x,z,range:Math.hypot(width,depth)+.68,faces:[]};
 (tile.rockShelves??=[]).push(shelf);
 return (a,b,c,tint)=>{
  draw(a,b,c,tint);
  const bx=b[0]-a[0],bz=b[2]-a[2],cx=c[0]-a[0],cz=c[2]-a[2];
  const determinant=bx*cz-bz*cx;
  if(Math.abs(determinant)<.0001)return;
  const by=b[1]-a[1],cy=c[1]-a[1];
  shelf.faces.push({a,bx,bz,cx,cz,by,cy,inv:1/determinant,
   riseX:(by*cz-cy*bz)/determinant,riseZ:(cy*bx-by*cx)/determinant});
  body.horseJumpTop=Math.max(body.horseJumpTop,a[1],b[1],c[1]);
 };
}
function fieldRockSurface(x,z,ground){
 if(phase!=='desert')return null;
 const tile=loadedTiles.get(Math.floor(x/tileSize+.5)+','+Math.floor(z/tileSize+.5));
 if(!tile?.rockShelves)return null;
 let surface=null;
 for(const shelf of tile.rockShelves){
  if(Math.abs(x-shelf.x)>shelf.range||Math.abs(z-shelf.z)>shelf.range)continue;
  ground??=sandHeight(x,z);
  for(const {a,bx,bz,cx,cz,by,cy,inv,riseX,riseZ} of shelf.faces){
   const dx=x-a[0],dz=z-a[2],u=(dx*cz-dz*cx)*inv,v=(bx*dz-bz*dx)*inv;
   if(u<-.00001||v<-.00001||u+v>1.00001)continue;
   const y=a[1]+by*u+cy*v;
   if(y>Math.max(ground+.015,surface?.y??-Infinity))surface={y,riseX,riseZ};
  }
 }
 return surface;
}
function fieldWalkableDeck(x,z){
 const bridge=watershedBridgeDeck(x,z),log=fieldLogDeck(x,z);
 return bridge===null?log:log===null?bridge:Math.max(bridge,log);
}
function fieldStandingHeight(x,z,ground=sandHeight(x,z)){
 const deck=phase==='desert'?fieldWalkableDeck(x,z):null;
 if(deck!==null)ground=Math.max(deck,ground);
 const rock=fieldRockSurface(x,z,ground);
 if(rock)ground=rock.y;
 const ice=fieldIceAt(x,z,ground);
 return ice.covered?ice.level:frontierSiteFloor(x,z,ground);
}
function fieldLiquidAt(x,z){
 const water=fieldWaterAt(x,z);
 return water.depth>0&&fieldIceAt(x,z).covered?dryFieldWater:water;
}
function slipperyGround(winter,x,z,sheet){
 const weather=fieldWeatherAt(x,z,Math.floor(record.fieldMinutes));
 const melt=blendAt(weather.temperature,-5,.8);
 const moisture=Math.max(winter.wet,districtRain(x,z)*melt,
  .32*blendAt(weather.humidity,75,98)*melt);
 // Exposed meltwater is slick. Fresh snow hides the glaze and usually gives
 // the sole something to bite into, until it gets wet and compacted.
 const snowGrip=blendAt(winter.snow,.03,.55)*(1-.62*moisture);
 const slickness=THREE.MathUtils.clamp(.29+.64*melt+.20*moisture-.43*snowGrip,.12,1);
 return {snow:sheet?winter.snow*.50:winter.snow,ice:slickness*(sheet?1:winter.ice),wet:sheet?0:winter.wet,sheet};
}
function iceFallActive(){
 return phase==='desert'&&iceBalance.actor===hero&&elapsed<iceBalance.until;
}
function testIceBalance(dt,footing,turn,braking,side,careful){
 const m=locomotion,state=iceBalance,mount=riding;
 const actor=mount??hero;
 if(state.actor!==actor){state.actor=actor;state.loss=0}
 const gripLoss=Math.max(footing?.ice??0,(footing?.mud??0)*.79);
 if(gripLoss<.35||careful||m.speed<2.4){
  state.loss=Math.max(0,state.loss-dt*2.4);return false;
 }
 const speed=blendAt(m.speed,mount?4.2:3.3,mount?14:9.4);
 const strain=gripLoss*speed*(.31+1.27*Math.min(1,turn)+(footing.mud?.22:.76)*Math.min(1,braking));
 state.loss=THREE.MathUtils.clamp(state.loss+dt*(strain-.54),0,1.4);
 if(state.loss>.53&&state.loss-dt*(strain-.54)<=.53)playTraversalCue('stoneSlide',.6,side);
 if(state.loss<1.15)return false;
 state.actor=hero;state.loss=0;state.started=elapsed;state.until=elapsed+(mount?1.05:.80);
 state.side=Math.sign(side)||1;state.speed=Math.min(footing.mud?2.2:3.6,m.speed*.32);
 state.directionX=m.dx;state.directionZ=m.dz;
 const ice=fieldIceAt(hero.position.x,hero.position.z);
 if(ice.covered&&ice.thickness<(mount?iceHorse:icePeople)){
  iceLoad??={strain:0,notice:0};
  iceLoad.impact=(iceLoad.impact??0)+(mount?.44:.24);
  iceLoad.horse=mount??iceLoad.horse;
 }
 if(mount){leaveHorse(true,state.side);mount.remountAt=elapsed+1.8;}
 m.speed=0;
 pendingEvade=false;pendingCut=false;resetCombat();
 noise(.13,.10);playTraversalCue('stoneSlide',1,state.side);
 tell(mount?'The horse slips. You come off.':'Lost your footing.',1.7);
 return true;
}
function testRockEdgeFall(footing,oldX,oldZ,p,speed,careful){
 const state=iceBalance,rock=fieldRockSurface(oldX,oldZ);
 if(!rock||careful||footing.rockSlip<.37||speed<3.9)return false;
 const movementX=p.x-oldX,movementZ=p.z-oldZ;
 const outgoing=Math.hypot(movementX,movementZ);
 if(outgoing<.00001||speed*footing.rockSlip<2.8)return false;
 const distance=Math.max(outgoing,.24);
 const nextX=oldX+movementX/outgoing*distance,nextZ=oldZ+movementZ/outgoing*distance;
 if(rock.y-fieldStandingHeight(nextX,nextZ)<.12)return false;
 const steep=Math.max(.7,Math.hypot(rock.riseX,rock.riseZ));
 const directionX=movementX/outgoing-rock.riseX/steep*.31;
 const directionZ=movementZ/outgoing-rock.riseZ/steep*.31;
 const length=Math.hypot(directionX,directionZ);
 state.actor=hero;state.loss=0;state.started=elapsed;state.until=elapsed+(riding?1.05:.79);
 state.directionX=directionX/length;state.directionZ=directionZ/length;
 state.side=Math.sign(directionX*locomotion.dz-directionZ*locomotion.dx)||1;
 state.speed=Math.min(3.7,speed*.41);
 if(riding){
  const mount=riding;
  leaveHorse(true,state.side);mount.remountAt=elapsed+1.8;
 }
 locomotion.speed=0;pendingEvade=false;pendingCut=false;resetCombat();
 playTraversalCue('stoneSlide',.95,state.side);
 return true;
}
function moveIceFall(dt){
 const p=hero.position,state=iceBalance,nextX=p.x+state.directionX*state.speed*dt,nextZ=p.z+state.directionZ*state.speed*dt;
 if(canWalk(nextX,nextZ)){p.x=nextX;p.z=nextZ}
 state.speed=Math.max(0,state.speed-dt*9);
}
function poseIceFall(){
 if(!iceFallActive())return;
 const t=elapsed-iceBalance.started,left=iceBalance.until-elapsed;
 const down=blendAt(t,0,.16)*blendAt(left,0,.32),side=iceBalance.side;
 rig.body.position.y-=.62*down;
 rig.body.rotation.x+=.57*down;
 rig.body.rotation.z+=side*1.05*down;
 rig.arms[0].rotation.z-=.69*down;rig.arms[1].rotation.z+=.77*down;
 for(const knee of rig.knees)knee.rotation.x-=.66*down;
 for(const contact of rig.contacts)contact.held=false;
}
function recoverThroughIce(p){
 const dry=iceShore;
 if(dry&&fieldWaterDepthAt(dry.x,dry.z)<.08&&canWalk(dry.x,dry.z)){
  p.set(dry.x,sandHeight(dry.x,dry.z),dry.z);
 }else retreatFieldCondition(p.clone());
 if(riding){
  riding.jump=null;riding.lift=0;riding.burst=0;
  riding.root.position.copy(p);
 }
 locomotion.speed=0;rig.lastX=p.x;rig.lastZ=p.z;
}
function startHorseIceExit(h,p){
 if(h.iceExit)return true;
 for(const radius of [1,1.8,2.6,3.5,4.5,5.5]){
  for(const angle of [0,.57,-.57,1.15,-1.15,1.9,-1.9,Math.PI]){
   const yaw=hero.rotation.y+angle,dx=-radius*Math.sin(yaw),dz=-radius*Math.cos(yaw);
   const x=p.x+dx,z=p.z+dz,ice=fieldIceAt(x,z);
   const safe=ice.covered?ice.thickness>=iceHorse:ice.depth<.20&&lakeDistance(x,z)>.74;
   if(!safe||![.25,.5,.75,1].every(t=>canWalk(p.x+dx*t,p.z+dz*t,null,t<1)))continue;
   const start=fieldStandingHeight(p.x,p.z),end=fieldStandingHeight(x,z);
   if(end-start>2.65)continue;
   h.iceExit={x:p.x,z:p.z,dx,dz,yaw,start,end,t:0,duration:.42+.095*radius};
   h.burst=0;h.pacing=null;h.jump=null;h.lift=0;locomotion.speed=0;
   tell('The horse scrambles out of the ice.',2);
   playTraversalCue('bootWater',1);
   return true;
  }
 }
 return false;
}
function tickHorseIceExit(h,p,dt){
 const exit=h.iceExit;
 exit.t=Math.min(1,exit.t+dt/exit.duration);
 const t=exit.t;
 p.x=exit.x+exit.dx*t;p.z=exit.z+exit.dz*t;
 hero.rotation.y+=arcDelta(exit.yaw,hero.rotation.y)*Math.min(1,dt*9);
 h.lift=exit.start+(exit.end-exit.start)*t+.56*Math.sin(t*Math.PI)-fieldStandingHeight(p.x,p.z);
 if(t>=1){
  h.iceExit=null;h.lift=0;h.landed=.15;h.rest=Math.max(h.rest,.65);
  const footing=fieldIceAt(p.x,p.z);
  if(!canWalk(p.x,p.z)||!footing.covered&&footing.depth>.78)recoverThroughIce(p);
 }
}
function tickFieldIceLoad(p,dt){
 if(ferry?.passenger||riding?.jump||riding?.iceExit||guardStep.phase===1)return;
 const ice=fieldIceAt(p.x,p.z),depth=ice.depth;
 const wade=riding?.78:.60;
 const limit=riding?iceHorse:icePeople;
 if(!ice.covered){
  if(iceLoad&&depth>wade&&(!riding||!startHorseIceExit(riding,p))){
   if(riding){tell('The ice gives way. Find a low bank.',3);locomotion.speed*=.35}
   else{tell('The ice gives way. Back to the bank.',3);recoverThroughIce(p)}
  }
  iceLoad=null;
  if(depth<.08&&canWalk(p.x,p.z)){
   if(!iceShore)iceShore={x:p.x,z:p.z};
   else {iceShore.x=p.x;iceShore.z=p.z;}
  }
  return;
 }
 if(!iceLoad)iceLoad={strain:0,notice:0};
 const loadedLimit=iceLoad.horse?iceHorse:limit;
 if(ice.thickness>=loadedLimit){iceLoad.strain=Math.max(0,iceLoad.strain-2*dt);return}
 if(iceLoad.strain===0||elapsed>=iceLoad.notice){
  iceLoad.warnedAt??=elapsed;
  tell(riding?'Ice cracks under the horse. Turn back.':'Thin ice. Turn back.',2);
  tone(83,.19,'triangle');noise(.09,.07);
  iceLoad.notice=elapsed+2;
  iceView=null;
 }
 const load=.42+.85*(1-blendAt(ice.thickness,iceMinCover,loadedLimit))+.35*blendAt(locomotion.speed,2,10);
 iceLoad.strain+=dt*load+(iceLoad.impact??0);iceLoad.impact=0;
 if(iceLoad.strain<1.25||elapsed-(iceLoad.warnedAt??elapsed)<.34)return;
 if(brokenIce.size>=64)brokenIce.delete(brokenIce.keys().next().value);
 brokenIce.set(ice.key,record.fieldMinutes+240);
 const loose=iceLoad.horse;
 iceView=null;iceLoad=null;
 if(loose&&loose!==riding&&loose.root.position.distanceToSquared(p)<9&&depth>.78&&iceShore){
  loose.root.position.set(iceShore.x,sandHeight(iceShore.x,iceShore.z),iceShore.z);
  loose.pasture={x:iceShore.x,z:iceShore.z,goal:null,tryAt:elapsed+5,attempt:0};
  rememberSaddle(loose);
 }
 noise(.19,.14);emitWaterRipple(p.x,p.z,1.7);
 if(depth>.20)record.heroWetness=Math.max(record.heroWetness??0,riding?.38:.66);
 if(riding)riding.wetness=Math.max(riding.wetness,.63);
 if(riding&&depth>.23&&startHorseIceExit(riding,p))return;
 if(depth>wade&&!riding){tell('The ice gives way. Back to the bank.',3);recoverThroughIce(p)}
 else if(depth>wade){tell('The ice gives way. Find a low bank.',3);locomotion.speed*=.35}
 else {tell('The ice breaks into shallow water.',3);locomotion.speed*=.35;}
}
function paintFieldIce(p){
 if(iceWorld!==world)resetFieldIce();
 const chunk=3;
 const i=Math.floor(p.x/(icePitch*chunk))*chunk+1,j=Math.floor(p.z/(icePitch*chunk))*chunk+1;
 const period=Math.floor(record.fieldMinutes/30);
 if(icePeriod!==period){icePeriod=period;refreshIceClimate()}
 const key=[i,j,period,iceRevision,(iceLoad?.strain??0)>.05?fieldIceAt(p.x,p.z).key:''].join('/');
 if(iceView===key)return;
 const at=period*30;
 const mightFreeze=[[0,0],[-24,-24],[24,-24],[-24,24],[24,24]].some(([dx,dz])=>
  sampledIceWeather(p.x+dx,p.z+dz,at).some(degrees=>degrees<-.4));
 if(!mightFreeze){if(iceMesh)iceMesh.visible=false;iceView=key;return}
 const count=24,side=count+1;
 if(!iceMesh){
  const geometry=new THREE.BufferGeometry();
  for(const name of ['position','color'])
   geometry.setAttribute(name,new THREE.BufferAttribute(new Float32Array((count*count*15+36)*3),3).setUsage(THREE.DynamicDrawUsage));
  iceMesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}));
  iceMesh.frustumCulled=false;world.add(iceMesh);
 }
 const g=iceMesh.geometry,{position,color}=g.attributes,grid=[];
 const left=i-count/2,near=j-count/2;
 for(let z=0;z<side;z++)for(let x=0;x<side;x++){
  const px=(left+x)*icePitch,pz=(near+z)*icePitch;
  grid.push({x:px,z:pz,ice:fieldIceAt(px-.001,pz-.001)});
 }
 let n=0;
 const light=.44+.56*(world.userData.atmosphere?.light??1);
 function triangle(a,b,c,red,green,blue){
  for(const v of [a,b,c]){
   position.setXYZ(n,v.x,v.y,v.z);
   color.setXYZ(n++,red*light,green*light,blue*light);
  }
 }
 for(let z=0;z<count;z++)for(let x=0;x<count;x++){
  const k=z*side+x,cellX=left+x,cellZ=near+z;
  const center={x:(cellX+.5)*icePitch,z:(cellZ+.5)*icePitch};
  const ice=fieldIceAt(center.x,center.z);
  if(!ice.covered)continue;
  center.y=ice.level;
  const corners=[grid[k],grid[k+1],grid[k+side+1],grid[k+side]].map(point=>{
   if(point.ice.depth>.024&&Math.abs(point.ice.level-ice.level)<.30)
    return {x:point.x,z:point.z,y:point.ice.level};
   // Narrow ice at the bank keeps the outline of the channel.
   return {x:(point.x+center.x)/2,z:(point.z+center.z)/2,y:ice.level};
  });
  const thin=ice.thickness<icePeople,horseCaution=!thin&&ice.thickness<iceHorse;
  const grain=.92+.08*tileNoise(cellX,cellZ,8043);
  const red=thin?.10:horseCaution?.22:.57;
  const green=thin?.24:horseCaution?.42:.71;
  const blue=thin?.33:horseCaution?.53:.78;
  for(let edge=0;edge<4;edge++){
   const variation=edge%2?.93:1;
   triangle(center,corners[edge],corners[(edge+1)%4],red*grain*variation,green*variation,blue*variation);
  }
  if(!thin&&!horseCaution)continue;
  // A pale hairline reads before the darker, branching load cracks appear.
  const a=corners[(cellX+cellZ)&1],b=corners[2+((cellX+cellZ)&1)];
  const y=.009;
  const tip={x:center.x+.50*(b.x-center.x),y:center.y+(b.y-center.y)*.50+y,z:center.z+.50*(b.z-center.z)};
  const base={x:center.x+.66*(a.x-center.x),y:center.y+(a.y-center.y)*.66+y,z:center.z+.66*(a.z-center.z)};
  triangle(base,tip,{x:center.x+.095,y:center.y+y,z:center.z-.052},.51,.70,.74);
 }
 // Dark, branching cracks at the loaded panel appear with the first warning.
 if((iceLoad?.strain??0)>.05){
  const bed=fieldIceAt(p.x,p.z),y=bed.level+.009;
  if(bed.covered)for(let ray=0;ray<6;ray++){
   const angle=ray*Math.PI/3+.27,dx=Math.cos(angle),dz=Math.sin(angle);
   const bend=ray%2?.16:-.24,reach=.48+.12*(ray%3);
   const knots=[[p.x,p.z],[p.x+dx*.25-dz*bend,p.z+dz*.25+dx*bend],[p.x+dx*reach,p.z+dz*reach]];
   for(let k=1;k<knots.length;k++){
    const [ax,az]=knots[k-1],[bx,bz]=knots[k];
    const edge=fieldIceAt(bx,bz);
    if(!edge.covered||Math.abs(edge.level-bed.level)>.055)continue;
    position.setXYZ(n,ax-dz*.032,y,az+dx*.032);color.setXYZ(n++,.10,.20,.27);
    position.setXYZ(n,ax+dz*.032,y,az-dx*.032);color.setXYZ(n++,.10,.20,.27);
    position.setXYZ(n,bx,y,bz);color.setXYZ(n++,.10,.20,.27);
   }
  }
 }
 g.setDrawRange(0,n);position.needsUpdate=color.needsUpdate=true;
 iceMesh.visible=n>0;
 iceView=[i,j,period,iceRevision,(iceLoad?.strain??0)>.05?fieldIceAt(p.x,p.z).key:''].join('/');
}
