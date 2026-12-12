'use strict';

const fieldAnimalOrbits={
 solar:{value:new THREE.Vector3()},lunar:{value:new THREE.Vector3()},sidereal:{},
 planets:{value:[new THREE.Vector3(),new THREE.Vector3()]}
};
let fieldAnimalSky;
function fieldAnimalLight(minutes){
 if(fieldAnimalSky?.minutes===minutes)return fieldAnimalSky;
 fieldOrbits(minutes,fieldAnimalOrbits);
 const sun=fieldAnimalOrbits.solar.value,moon=fieldAnimalOrbits.lunar.value;
 const daylight=blendAt(sun.y,-.14,.21);
 const twilight=blendAt(sun.y,-.28,-.03)*(1-blendAt(sun.y,.07,.36));
 const moonlight=(.5-.5*sun.dot(moon))*blendAt(moon.y,.02,.45)*(1-daylight);
 return fieldAnimalSky={minutes,daylight,twilight,moonlight};
}
function fieldAnimalConditions(x,z){
 const minute=Math.floor(record.fieldMinutes);
 return {...fieldAnimalLight(minute),date:fieldDateAt(minute),rain:districtRain(x,z),
  wind:fieldWindAt(x,z),temperature:fieldWeatherAt(x,z,minute).temperature};
}

const fieldMigrationBirds=9;
let fieldMigrationWorld,fieldMigrationMesh,fieldMigration,fieldMigrationCheck=0;

function fieldMigratingBirdsAt(x,z,radius=100){
 const flock=fieldMigration?.lead;
 if(world!==fieldMigrationWorld||!flock||!fieldMigrationMesh?.visible)return null;
 return Math.hypot(x-flock.x,z-flock.z)<=radius?flock:null;
}

function fieldMigrationPassage(anchor,date,minutes){
 const north=date.season==='spring';
 if(!north&&date.season!=='autumn')return;
 const {x,z}=anchor,i=Math.round(x/16),j=Math.round(z/16);
 const roll=n=>tileNoise(i+date.day*3,j,8320+n);
 if(roll(0)>(anchor.lake ? .67 : .42))return;
 const morning=roll(1)<.71;
 const centre=date.day*1440+(morning?420:1000)+roll(2)*45-150*date.solarTilt*(morning?1:-1);
 if(Math.abs(minutes-centre)>65)return;
 // The departure decision is sampled at a fixed time so travel or saving
 // halfway through the passage cannot reroll the flock.
 const wind=fieldWindAt(x,z,centre-55),rain=districtRain(x,z,centre-55),direction=north?-1:1;
 const tailwind=wind.z*wind.openSpeed*direction;
 if(rain>.60||wind.openSpeed+wind.openGust*.5>13||tailwind< -4.5)return;
 const halfDuration=42-1.5*tailwind;
 const midpoint=centre+8*rain;
 const progress=(minutes-midpoint)/halfDuration;
 if(Math.abs(progress)>=1)return;
 return {x,z,direction,midpoint,halfDuration,lane:(roll(3)-.5)*17,
  bend:anchor.bend+wind.x*wind.openSpeed*1.1,count:5+Math.floor(roll(4)*5),height:11+roll(5)*7};
}

function findFieldMigration(p,date,minutes){
 const anchors=new Map();
 if(lakeside){
  const {x,z}=lakeside.center;
  anchors.set('lake',{x,z,lake:true,bend:lakeside.sinYaw*10});
 }
 for(const tile of loadedTiles.values())for(const route of tile.weirRoutes){
  if(anchors.has(route.site.id))continue;
  const {x,z}=weirPoint(route,(route.spring+route.end)*.5);
  anchors.set(route.site.id,{x,z,bend:route.bend*.7});
 }
 let closest=165,passage;
 for(const anchor of anchors.values()){
  const range=Math.hypot(anchor.x-p.x,anchor.z-p.z);
  if(range>=closest)continue;
  const candidate=fieldMigrationPassage(anchor,date,minutes);
  if(candidate){closest=range;passage=candidate}
 }
 return passage;
}

function makeFieldMigrationMesh(){
 const {palette}=fieldWildlifeSpecies.wader,count=fieldMigrationBirds*palette.length*24;
 const geometry=new THREE.BufferGeometry(),colors=new Float32Array(count*3);
 const inks=[0x8d8a7d,0xccc6aa,0x45434a].map(color=>new THREE.Color(color));
 for(let n=0;n<count;n++)inks[palette[Math.floor(n/24)%palette.length]].toArray(colors,n*3);
 geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(count*3),3).setUsage(THREE.DynamicDrawUsage));
 geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
 const material=new THREE.MeshLambertMaterial({vertexColors:true,transparent:true,depthWrite:false});
 const mesh=new THREE.Mesh(geometry,material);
 mesh.name='Migrating waterbirds';mesh.userData.temporary=true;mesh.frustumCulled=false;
 world.add(mesh);
 return mesh;
}

function tickFieldMigration(p,dt){
 if(world!==fieldMigrationWorld){
  fieldMigrationWorld=world;fieldMigrationMesh=null;fieldMigration=null;fieldMigrationCheck=0;
 }
 const minutes=record.fieldMinutes,date=fieldDateAt(minutes);
 if(fieldMigration&&Math.abs(minutes-fieldMigration.midpoint)>=fieldMigration.halfDuration)fieldMigration=null;
 if(!fieldMigration&&elapsed>=fieldMigrationCheck){
  fieldMigrationCheck=elapsed+2;
  if(date.season==='spring'||date.season==='autumn')fieldMigration=findFieldMigration(p,date,minutes);
 }
 if(fieldMigrationMesh)fieldMigrationMesh.visible=false;
 if(!fieldMigration)return;
 const {x,z,midpoint,halfDuration,lane,bend,count,height,direction}=fieldMigration;
 const progress=(minutes-midpoint)/halfDuration,along=progress*360;
 const leadX=x+lane+bend*Math.sin(progress*2.8),leadZ=z+direction*along;
 if(Math.hypot(p.x-leadX,p.z-leadZ)>240)return;
 const opacity=1-blendAt(Math.abs(progress),.84,1);
 const yaw=Math.atan2(2.8*bend*Math.cos(progress*2.8),360*direction);
 if(elapsed>=(fieldMigration.weatherAt??0)){
  const wind=fieldWindAt(leadX,leadZ),rain=districtRain(leadX,leadZ);
  fieldMigration.weatherAt=elapsed+1;
  fieldMigration.targetHeight=sandHeight(leadX,leadZ)+height-4*rain;
  fieldMigration.targetSpread=1+.044*wind.openGust;
 }
 const ease=1-Math.exp(-dt*3);
 const y=fieldMigration.y=THREE.MathUtils.lerp(fieldMigration.y??fieldMigration.targetHeight,fieldMigration.targetHeight,ease);
 const spread=fieldMigration.spread=THREE.MathUtils.lerp(fieldMigration.spread??1,fieldMigration.targetSpread,ease);
 fieldMigrationMesh??=makeFieldMigrationMesh();
 fieldMigrationMesh.visible=true;
 fieldMigrationMesh.material.opacity=opacity;
 const geometry=fieldMigrationMesh.geometry,position=geometry.getAttribute('position');
 fieldMigration.lead={name:'migrating waterbirds',x:leadX,y,z:leadZ,direction};
 let vertex=0;
 for(let n=0;n<count;n++){
  const rank=Math.ceil(n/2),side=n%2?-1:1,offset=side*rank*2.1*spread,back=rank*2.65;
  const rhythm=elapsed*9-n*.69;
  const at={x:leadX+Math.cos(yaw)*offset-Math.sin(yaw)*back,
   y:y+Math.sin(rhythm)*.24+rank*.25,z:leadZ-Math.sin(yaw)*offset-Math.cos(yaw)*back};
  vertex=poseFieldWildlife(position,vertex,{at,yaw,scale:1.28-.051*(n%4)},'wader',.12,Math.sin(rhythm)*.65,0,0);
 }
 geometry.setDrawRange(0,vertex);
 position.needsUpdate=true;geometry.computeVertexNormals();
}

// A short-lived signal in world space. Callers decide what they can hear and
// how they respond. Nothing here records sightings in the cartridge save.
const fieldAnimalAlarms=[];
let fieldAlarmWorld;
function currentFieldAnimalAlarms(){
 if(fieldAlarmWorld!==world){fieldAlarmWorld=world;fieldAnimalAlarms.length=0}
 return fieldAnimalAlarms;
}
function reportFieldAnimalAlarm(source,id,x,z,strength,ttl=2){
 const alarms=currentFieldAnimalAlarms();
 let signal=alarms.find(item=>item.source===source&&item.id===id);
 if(!signal){
  signal=alarms.find(item=>item.expires<=elapsed);
  if(!signal){
   if(alarms.length<16){signal={};alarms.push(signal)}
   else signal=alarms.reduce((first,item)=>item.expires<first.expires?item:first);
  }
 }
 Object.assign(signal,{source,id,x,z,strength:Math.min(1,strength),at:elapsed,expires:elapsed+ttl});
}
function fieldAnimalAlarmAt(x,z,radius,source){
 let result,highest=.02;
 for(const signal of currentFieldAnimalAlarms()){
  if(signal.expires<=elapsed||(source&&signal.source!==source))continue;
  const dx=x-signal.x,dz=z-signal.z,square=dx*dx+dz*dz;
  if(square>=radius*radius)continue;
  const fade=(signal.expires-elapsed)/(signal.expires-signal.at),strength=signal.strength*fade*(1-Math.sqrt(square)/radius);
  if(strength>highest){highest=strength;result={id:signal.id,source:signal.source,x:signal.x,z:signal.z,strength}}
 }
 return result;
}

const fieldShoalLimits={schools:4,fish:3,vertices:12};
const shoalSpecies={
 minnow:{ink:new THREE.Color(0x566b59),flash:new THREE.Color(0x94a08a),length:.46,minDepth:.14,maxFlow:.78,temp:2},
 mullet:{ink:new THREE.Color(0x53666b),flash:new THREE.Color(0x9ca7a1),length:.58,minDepth:.24,maxFlow:.98,temp:3}
};
const shoalRadialOffsets=[[0,0],[2,0],[-2,0],[0,2],[0,-2],[4,0],[0,4],[-4,0],[0,-4]];
let fieldShoalMesh,fieldShoalWorld,fieldShoalTick;

function planFieldShoal(tile){
 const {i,j,weirRoutes}=tile,x=i*tileSize,z=j*tileSize;
 const lake=lakeside&&Math.abs(x-lakeside.center.x)<tileSize/2+28&&Math.abs(z-lakeside.center.z)<tileSize/2+28;
 if(!lake&&!tile.frontierTide&&!tile.frontierPools?.length&&!weirRoutes.length)return;
 const random=n=>tileNoise(i,j,7510+n);
 if(!lake&&random(0)>.62)return;
 const spots=(tile.frontierPools??[]).map(pool=>({x:pool.x,z:pool.z}));
 for(const route of weirRoutes){
  const distance=(z-route.site.z)*route.direction;
  if(distance<route.spring-38||distance>route.end+38)continue;
  for(const offset of [-18,1,18]){
   const at=Math.max(route.spring+3,Math.min(route.end-3,distance+offset));
   spots.push(weirPoint(route,at));
  }
 }
 if(lake){
  for(let n=0;n<12;n++){
   const a=n*Math.PI/6+random(2)*.48,r=.66+.20*random(3+n);
   spots.push(passagePoint(lakeside.frame,3+r*19.5*Math.cos(a),-27+r*23.3*Math.sin(a)));
  }
 }
 if(tile.frontierTide){
  for(const dx of [-34,-12,12,34])for(const dz of [-32,-11,11,32])spots.push({x:x+dx,z:z+dz});
 }
 let best=null,highest=-Infinity;
 for(let n=0;n<spots.length;n++){
  const p=spots[n];
  if(Math.abs(p.x-x)>tileSize/2-4||Math.abs(p.z-z)>tileSize/2-4)continue;
  const body={},depth=fieldWaterBody(p.x,p.z,body);
  if(depth<.22||depth>3.6||!['lake','tarn','stream','tide'].includes(body.kind))continue;
  const score=1-.65*Math.abs(depth-.82)+.9*random(11+n);
  if(score>highest){best={x:p.x,z:p.z,kind:body.kind};highest=score}
 }
 if(!best)return;
 const kind=best.kind==='tide'?'mullet':'minnow',index=i+','+j;
 tile.shoal={id:'shoal/'+index,home:best,kind,fish:Array.from({length:fieldShoalLimits.fish},(_,n)=>({
  length:shoalSpecies[kind].length*(.77+.38*random(92+n)),
  phase:random(98+n)*Math.PI*2,depth:.055+.08*random(104+n)
 })),pace:.65+.50*random(110),wary:.76+.48*random(112),x:best.x,z:best.z,yaw:random(117)*Math.PI*2,
  checkAt:0,riseAt:0,panicUntil:0,swimAt:0,leg:0,water:null,places:[]};
}

function fieldShoalHabitat(shoal){
 const {home,kind}=shoal,species=shoalSpecies[kind];
 const places=[];
 for(const [dx,dz] of shoalRadialOffsets){
  const x=home.x+dx,z=home.z+dz,body={},ground=sandHeight(x,z);
  const depth=fieldWaterBody(x,z,body,ground);
  if(depth<species.minDepth||body.kind!==home.kind||fieldIceAt(x,z,ground).covered)continue;
  places.push({x,z,y:ground+depth,depth});
 }
 shoal.places=places;
 if(!places.length){shoal.water=null;return}
 const best=places.reduce((a,b)=>Math.hypot(a.x-shoal.x,a.z-shoal.z)<=Math.hypot(b.x-shoal.x,b.z-shoal.z)?a:b);
 const water=fieldWaterAt(best.x,best.z);
 const allowed=kind==='mullet'?water.salinity>3:water.salinity<4;
 if(!allowed){shoal.water=null;return}
 shoal.water=water;
 const {daylight,twilight}=fieldAnimalLight(Math.floor(record.fieldMinutes));
 const warm=blendAt(water.temperature,species.temp,species.temp+9);
 shoal.surfaceFeeding=warm*(.18+.30*daylight+.52*twilight)*(1-blendAt(water.speed,.32,.77));
 if(shoal.target)shoal.target=places.find(place=>place.x===shoal.target.x&&place.z===shoal.target.z)??null;
 const ground=sandHeight(shoal.x,shoal.z),depth=fieldWaterBody(shoal.x,shoal.z,{},ground);
 if(depth<species.minDepth||fieldIceAt(shoal.x,shoal.z,ground).covered){
  shoal.target=null;shoal.x=best.x;shoal.z=best.z;shoal.y=best.y;
 }else{
  shoal.y=ground+depth;
 }
}

function steerFieldShoal(shoal,p){
 if(elapsed<shoal.swimAt)return;
 const {water,places,kind}=shoal,species=shoalSpecies[kind];
 const pressure=fieldAnimalAlarmAt(shoal.x,shoal.z,6);
 const close=Math.hypot(p.x-shoal.x,p.z-shoal.z)<(riding?4.4:2.4)*shoal.wary;
 const wading=close&&locomotion.speed>.7&&fieldWaterDepthAt(p.x,p.z)>.024;
 const ferryWake=ferry?.moving&&ferry?.boat?.position&&Math.hypot(ferry.boat.position.x-shoal.x,ferry.boat.position.z-shoal.z)<7;
 const fleeing=wading||ferryWake||(pressure?.strength??0)>.36;
 if(fleeing)shoal.panicUntil=elapsed+2.4;
 const danger=wading?p:ferryWake?ferry.boat.position:pressure;
 const flow=blendAt(water.speed,.18,species.maxFlow);
 let best=null,highest=-Infinity;
 for(let i=0;i<places.length;i++){
  const target=places[i],dx=target.x-shoal.x,dz=target.z-shoal.z,length=Math.hypot(dx,dz);
  if(length<.7||length>5.8)continue;
  const mx=shoal.x+dx*.50,mz=shoal.z+dz*.50,body={};
  if(fieldWaterBody(mx,mz,body)<species.minDepth||body.kind!==shoal.home.kind||fieldIceAt(mx,mz).covered)continue;
  const downstream=(water.flowX*dx+water.flowZ*dz)/length;
  const away=danger?Math.hypot(target.x-danger.x,target.z-danger.z):0;
  const depthBias=(.73-1.9*shoal.surfaceFeeding)*Math.min(1.5,target.depth);
  const score=(fleeing?away*.64:depthBias)-.52*downstream*flow+.90*Math.sin(i*2.39996+shoal.leg*1.866)-.11*length;
  if(score>highest){highest=score;best=target}
 }
 shoal.target=best;shoal.leg++;
 shoal.swimAt=elapsed+(best?1.95:1.1);
}

function makeFieldShoalMesh(){
 const geometry=new THREE.BufferGeometry();
 const count=fieldShoalLimits.schools*fieldShoalLimits.fish*fieldShoalLimits.vertices;
 for(const name of ['position','color'])geometry.setAttribute(name,
  new THREE.BufferAttribute(new Float32Array(count*3),3).setUsage(THREE.DynamicDrawUsage));
 const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}));
 mesh.name='Field fish';mesh.frustumCulled=false;
 mesh.userData.temporary=true;mesh.visible=false;world.add(mesh);
 return mesh;
}

function paintFieldShoal(mesh,shoal,start,t){
 const {position,color}=mesh.geometry.attributes,profile=shoalSpecies[shoal.kind];
 const cs=Math.cos(shoal.yaw),sn=Math.sin(shoal.yaw);
 const {ink:bodyInk,flash:glint}=profile;
 let n=start;
 function triangle(a,b,c,tint){
  for(const [x,y,z] of [a,b,c]){
   position.setXYZ(n,shoal.x+x*cs+z*sn,shoal.y+y,shoal.z+z*cs-x*sn);
   color.setXYZ(n++,tint.r,tint.g,tint.b);
  }
 }
 for(let i=0;i<shoal.fish.length;i++){
  const fish=shoal.fish[i],r=fish.length,dx=(i-1)*.35,dz=(i%2)*.38;
  const y=-fish.depth-shoal.dive,w=r*.21;
  const nose=[dx,y,dz+r*.61],neck=[dx,y,dz-r*.47],fin=[dx,y+.06,dz+.03];
  triangle(nose,[dx-w,y,dz+.035],neck,bodyInk);
  triangle(nose,neck,[dx+w,y,dz+.035],glint);
  triangle(nose,fin,neck,bodyInk);
  const tail=dx+Math.sin(t*8+fish.phase)*r*.15;
  triangle(neck,[tail-r*.19,y-.025,dz-r*.76],[tail+r*.19,y+.03,dz-r*.75],bodyInk);
 }
 return n;
}

function tickFieldShoals(p){
 if(fieldShoalWorld!==world){fieldShoalWorld=world;fieldShoalMesh=null;fieldShoalTick=-1}
 const tick=Math.floor(elapsed*18);
 if(fieldShoalTick===tick)return;
 fieldShoalTick=tick;
 const nearby=[];
 for(const tile of loadedTiles.values()){
  const shoal=tile.shoal;
  if(!shoal)continue;
  const distance=Math.hypot(p.x-shoal.x,p.z-shoal.z);
  if(distance<31)nearby.push({shoal,distance});
 }
 nearby.sort((a,b)=>a.distance-b.distance);
 let count=0;
 for(const {shoal,distance} of nearby.slice(0,fieldShoalLimits.schools)){
  if(elapsed>=shoal.checkAt){
   shoal.checkAt=elapsed+.85;
   fieldShoalHabitat(shoal);
  }
  if(!shoal.water){shoal.updated=elapsed;continue}
  steerFieldShoal(shoal,p);
  const dt=Math.min(.10,elapsed-(shoal.updated??elapsed));shoal.updated=elapsed;
  const target=shoal.target;
  if(target){
   const dx=target.x-shoal.x,dz=target.z-shoal.z,length=Math.hypot(dx,dz);
   const pace=shoal.pace*(elapsed<shoal.panicUntil?2.4:.58+.60*shoal.surfaceFeeding);
   const move=Math.min(1,dt*pace/Math.max(.01,length));
   shoal.yaw+=Math.atan2(Math.sin(Math.atan2(dx,dz)-shoal.yaw),Math.cos(Math.atan2(dx,dz)-shoal.yaw))*Math.min(1,dt*6);
   shoal.x+=dx*move;shoal.z+=dz*move;shoal.y+=(target.y-shoal.y)*move;
   if(length<.16)shoal.swimAt=0;
  }
  const depth=fieldWaterDepthAt(shoal.x,shoal.z);
  const dive=Math.min(Math.max(0,depth-.22),.31*(1-shoal.surfaceFeeding)+(elapsed<shoal.panicUntil?.15:0));
  shoal.dive=(shoal.dive??dive)+(dive-(shoal.dive??dive))*Math.min(1,dt*2.2);
  if(distance<16&&elapsed>=shoal.riseAt){
   shoal.riseAt=elapsed+8+4*shoal.wary+9*(1-shoal.surfaceFeeding);
   if(elapsed>=shoal.panicUntil&&shoal.surfaceFeeding>.42&&shoal.dive<.21&&depth>.15)
    emitWaterRipple(shoal.x,shoal.z,.11);
  }
  fieldShoalMesh??=makeFieldShoalMesh();
  count=paintFieldShoal(fieldShoalMesh,shoal,count,elapsed);
 }
 if(!fieldShoalMesh)return;
 fieldShoalMesh.visible=count!==0;
 if(count){
  const geometry=fieldShoalMesh.geometry;
  geometry.setDrawRange(0,count);
  geometry.attributes.position.needsUpdate=geometry.attributes.color.needsUpdate=true;
 }
}
