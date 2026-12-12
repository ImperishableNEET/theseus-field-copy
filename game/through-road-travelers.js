'use strict';

function throughRoadForShelter(id){
 for(const road of record.throughRoads?.roads??[]){
  if(!road.uses||road.traffic)continue;
  const side=road.ends.findIndex(end=>end.id===id);
  if(side>=0)return {road,side};
 }
 return null;
}

function throughRoadGuestPath({road,side},shelterPath,shelterFrame){
 if(road.traffic)return null;
 const end=road.ends[side],basis={position:end,rotation:{y:end.yaw}};
 const mouth=passagePoint(basis,0,-.64),apron=passagePoint(basis,0,1.7);
 const porch=shelterPath.at(-2),seat=shelterPath.at(-1);
 const relative=localPoint(shelterFrame,apron.x,apron.z);
 for(const middle of [[],[passagePoint(shelterFrame,0,-3.7)],
  [passagePoint(shelterFrame,relative.x*.64,-4.6),passagePoint(shelterFrame,0,-4.1)]]){
  const path=[mouth,apron,...middle,porch,seat];
  if(path.every((p,i)=>!i||throughRoadTravelClear(path[i-1],p)))return path;
 }
 return null;
}

function throughRoadTravelClear(a,b){
 const steps=Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)/.55);
 let y=sandHeight(a.x,a.z);
 for(let i=0;i<=steps;i++){
  const f=i/Math.max(1,steps),x=THREE.MathUtils.lerp(a.x,b.x,f),z=THREE.MathUtils.lerp(a.z,b.z,f);
  const ground=sandHeight(x,z);
  if(!canWalk(x,z)||streamDepth(x,z)>.16||Math.abs(ground-y)>.52)return false;
  y=ground;
 }
 return true;
}

function addThroughRoadParcel(rig){
 const parcel=group(-.14,.08,-.29,rig.body);
 parcel.rotation.z=-.12;
 box(0,0,0,.49,.38,.29,0x935c43,parcel);
 box(.079,0,-.154,.09,.37,.026,0xd8bf86,parcel);
 box(-.13,0,-.155,.034,.40,.030,0x634b38,parcel);
}

function startThroughRoadTraffic({road,side},variant){
 if(road.traffic)return false;
 const start=record.fieldMinutes;
 road.traffic={from:side,variant,start,arrival:start+13.4,seen:false};
 throughRoadTrace(conductor,'A shelter traveler took the cut after seeing it used');
 saveBasin();
 return true;
}

function throughRoadTravelerCels(rig,heading,stride){
 const wave=Math.sin(stride);
 rig.figure.rotation.y=heading;
 for(const [i,sign] of [[0,-1],[1,1]]){
  rig.legs[i].rotation.x=sign*wave*.31;
  rig.knees[i].rotation.x=Math.max(0,sign*wave)*.34;
  rig.arms[i].rotation.x=-sign*wave*.28;
  rig.elbows[i].rotation.x=-.14;
 }
 rig.body.position.y=.73+.026*Math.abs(wave);
}

function makeThroughRoadWitness(room){
 const trip=room.road.traffic;
 if(!trip||trip.seen||trip.arrival<=record.fieldMinutes)return null;
 const path=trip.from?room.points.slice().reverse():room.points;
 const distances=[0];
 for(let i=1;i<path.length;i++)distances.push(distances.at(-1)+Math.hypot(path[i].x-path[i-1].x,path[i].z-path[i-1].z));
 const rig=makeShelterTravelerRig(group(),trip.variant);
 addThroughRoadParcel(rig);
 return {trip,path,distances,rig};
}

function tickThroughRoadWitness(room){
 const witness=room.witness;
 if(!witness)return;
 const {trip,path,distances,rig}=witness;
 const fraction=(record.fieldMinutes-trip.start)/(trip.arrival-trip.start);
 rig.figure.visible=fraction>=0&&fraction<1;
 if(!rig.figure.visible)return;
 const distance=fraction*distances.at(-1);
 const i=distances.findIndex(l=>l>distance),a=path[i-1],b=path[i];
 if(!b)return;
 const f=(distance-distances[i-1])/(distances[i]-distances[i-1]);
 rig.figure.position.set(THREE.MathUtils.lerp(a.x,b.x,f),0,THREE.MathUtils.lerp(a.z,b.z,f));
 throughRoadTravelerCels(rig,Math.atan2(b.x-a.x,b.z-a.z),distance*6.1);
 const step=Math.floor(distance*6.1/Math.PI);
 if(witness.step!==undefined&&step!==witness.step)throughRoadBoot(rig.figure.position,step,'bootStone');
 witness.step=step;
}

function throughRoadArrivalPath(end){
 const basis={position:end,rotation:{y:end.yaw}};
 const emerge=passagePoint(basis,0,-.64),sill=passagePoint(basis,0,2.42);
 if(!throughRoadTravelClear(emerge,sill))return null;
 let best=[emerge,sill];
 for(const bank of [-1,1,0]){
  const turn=passagePoint(basis,bank*2.4,4.4);
  if(!throughRoadTravelClear(sill,turn))continue;
  const trail=[emerge,sill,turn];
  for(const distance of [9,13,18]){
   const next=passagePoint(basis,bank*distance*.57,distance);
   if(!throughRoadTravelClear(trail.at(-1),next))break;
   trail.push(next);
  }
  if(trail.length>best.length)best=trail;
 }
 return best;
}

function throughRoadShelterStop(d,p,tile,end,apron,combat){
 const shelter=tile.fieldShelter;
 if(end.kind!=='shelter'||end.id!=='shelter/'+tile.site?.id||!shelter||
    combat||d.rest>0||d.pendingListen||d.clock<d.listenUntil||
    d.shelterTraveler?.tile===tile||Math.hypot(p.x-shelter.frame.position.x,p.z-shelter.frame.position.z)<5||
    districtRain(apron.x,apron.z)<.42)return null;
 const {frame,front}=shelter;
 const side=localPoint(frame,apron.x,apron.z).x<0?-1:1;
 for(const offset of [side,-side]){
  const porch=passagePoint(frame,offset*1.08,front-.7);
  const cover=passagePoint(frame,offset*1.08,front+.82);
  if(fieldShelterCover(cover.x,cover.z)===null||!throughRoadTravelClear(apron,porch)||
     !throughRoadTravelClear(porch,cover))continue;
  return {path:[apron,porch,cover],index:1,returning:false,wait:0,blocked:0};
 }
 return null;
}

function tickThroughRoadArrivals(d,p,dt,combat){
 tickBasinRoadParty(d,p,dt,combat);
 const roads=record.throughRoads?.roads;
 if(!roads?.length)return;
 if(d.throughRoadArrival){
  advanceThroughRoadArrival(d,p,dt,combat);
  return;
 }
 const now=record.fieldMinutes;
 if(now<(d.throughArrivalCheck??0))return;
 d.throughArrivalCheck=now+.45;
 for(const road of roads){
  const trip=road.traffic;
  if(!trip||trip.seen||now<trip.arrival)continue;
  const end=road.ends[1-trip.from],key=throughRoadTileKey(end),tile=loadedTiles.get(key);
  // A person travelling off camera still arrives. Keep a small window for witnessing it.
  if(now>trip.arrival+18){
   trip.seen='passed';saveBasin();continue;
  }
  if(!tile||Math.hypot(p.x-end.x,p.z-end.z)>34)continue;
  const path=throughRoadArrivalPath(end);
  if(!path)continue;
  const at=path[0],figure=group(at.x,sandHeight(at.x,at.z),at.z,tile.root);
  figure.rotation.y=end.yaw;
  const rig=makeShelterTravelerRig(figure,trip.variant);
  addThroughRoadParcel(rig);
  d.throughRoadArrival={rig,tile,key,end,path,slot:1,stride:0};
  trip.seen='witnessed';
  throughRoadTrace(d,'The same traveler emerged at the other end of the cut');
  saveBasin();
  break;
 }
}

function advanceThroughRoadArrival(d,p,dt,combat){
 const arrival=d.throughRoadArrival,{rig,path,tile,key}=arrival;
 if(loadedTiles.get(key)!==tile){d.throughRoadArrival=null;return}
 const at=rig.figure.position,stop=arrival.shelterStop;
 if(stop&&!stop.returning){
  const cover=stop.path.at(-1);
  if(combat||d.rest>0||d.pendingListen||d.clock<d.listenUntil||
     d.shelterTraveler?.tile===tile||Math.hypot(p.x-cover.x,p.z-cover.z)<3.2||
     stop.wait>=6||stop.blocked>=1.5){
   stop.returning=true;
   stop.index=Math.min(stop.index-1,stop.path.length-2);
  }
 }
 const to=stop?stop.path[stop.index]:path[arrival.slot];
 if(!to){
  if(Math.hypot(p.x-at.x,p.z-at.z)>52||shelterTravelerOffscreen(at)&&Math.hypot(p.x-at.x,p.z-at.z)>14){
   tile.root.remove(rig.figure);d.throughRoadArrival=null;
  }else throughRoadTravelerCels(rig,rig.figure.rotation.y,0);
  return;
 }
 const dx=to.x-at.x,dz=to.z-at.z,range=Math.hypot(dx,dz);
 if(range<.045){
  if(stop){
   if(stop.returning){
    if(stop.index===0)arrival.shelterStop=null;
    else stop.index--;
   }else if(stop.index===stop.path.length-1){
    if(!stop.wait)throughRoadTrace(d,'An arriving traveler waited under the shelter roof');
    stop.wait+=dt;
    const yaw=rig.figure.rotation.y;
    throughRoadTravelerCels(rig,yaw+arcDelta(tile.fieldShelter.frame.rotation.y+Math.PI,yaw)*Math.min(1,dt*5),0);
   }else stop.index++;
  }else{
   arrival.slot++;
   if(arrival.slot===2)arrival.shelterStop=throughRoadShelterStop(d,p,tile,arrival.end,to,combat);
  }
  return;
 }
 const stride=Math.min(range,dt*1.58),x=at.x+dx/range*stride,z=at.z+dz/range*stride;
 if(!fieldPlayerStepClear(at,x,z,.32)||!fieldActorStepClear(at,x,z,.32,arrival)){
  if(stop&&!stop.returning)stop.blocked+=dt;
  throughRoadTravelerCels(rig,rig.figure.rotation.y,0);
  return;
 }
 if(stop)stop.blocked=0;
 at.set(x,sandHeight(x,z),z);
 const previous=Math.floor(arrival.stride/Math.PI);
 arrival.stride+=stride*6.1;
 const step=Math.floor(arrival.stride/Math.PI);
 if(step!==previous&&Math.hypot(p.x-x,p.z-z)<14)throughRoadBoot(at,step,travelerStep(x,z,step));
 const yaw=rig.figure.rotation.y;
 throughRoadTravelerCels(rig,yaw+arcDelta(Math.atan2(dx,dz),yaw)*Math.min(1,dt*9),arrival.stride);
}

function throughRoadBoot(at,step,kind){
 if(!audio)return;
 const p=hero.position,dx=at.x-p.x,dz=at.z-p.z,range=Math.hypot(dx,dz);
 if(range>11)return;
 const view=camera.matrixWorld.elements;
 const pan=(dx*view[0]+dz*view[2])/(range+1);
 playFoley(kind+(step%3),audio.currentTime,188+step%5,.060*(1-range/11),pan*.7);
}

function basinRoadPartyPath(district,season,kind,eastbound){
 const network=watershedRouteNetwork(district.route);
 let legs=[['west-bank'],['headwater-pass'],['east-bank',true]];
 if(kind==='caravan'){
  const side=district.route.plan.high<0?'west':'east';
  legs=side==='west'?[['east-bank'],['headwater-pass',true],['spring-turnout']]:
   [['west-bank'],['headwater-pass'],['spring-turnout']];
  // The autumn caravan leaves the spring for the lower road.
  eastbound=season==='spring';
 }
 if(!eastbound)legs=legs.reverse().map(([id,reverse])=>[id,!reverse]);
 return watershedCartPath(network,legs);
}

function basinRoadPartyPose(path,progress,along=0,across=0){
 const distance=progress+along,at=watershedCartPoint(path,distance);
 const a=watershedCartPoint(path,distance-.68),b=watershedCartPoint(path,distance+.68);
 const yaw=Math.atan2(b.x-a.x,b.z-a.z);
 const x=at.x+Math.cos(yaw)*across,z=at.z-Math.sin(yaw)*across;
 return {x,z,y:cartGround({x,z}),yaw,
  pitch:-Math.atan2(cartGround(b)-cartGround(a),Math.hypot(b.x-a.x,b.z-a.z))};
}

function basinRoadPartyFooting(at,radius){
 if(!canWalk(at.x,at.z)||fieldWaterDepthAt(at.x,at.z)>=watershedCartWaterLimit)return false;
 const sx=Math.cos(at.yaw)*radius,sz=-Math.sin(at.yaw)*radius;
 return [-1,1].every(s=>{
  const x=at.x+sx*s,z=at.z+sz*s;
  return canWalk(x,z)&&fieldWaterDepthAt(x,z)<watershedCartWaterLimit&&Math.abs(cartGround({x,z})-at.y)<.38;
 });
}

function makeBasinOx(parent){
 const root=group(0,0,0,parent),body=group(0,.94,0,root);
 root.name='Ox in wooden yoke';
 const hide=0x78563b,shade=0x594235;
 rock(0,0,0,.63,.48,.97,hide,body);
 rock(0,.04,.56,.51,.45,.51,shade,body);
 rock(0,.20,.80,.36,.32,.39,hide,body);
 rock(0,.04,1.13,.29,.23,.30,0xb4a186,body);
 box(0,.35,.58,.77,.10,.15,0x715039,body);
 const legs=[];
 for(const side of [-1,1]){
  const horn=group(side*.27,.39,.94,body);
  rock(side*.15,.035,0,.225,.081,.082,0xddd0aa,horn).rotation.z=side*.30;
  cone(side*.29,.113,0,.067,.24,0xddd0aa,6,horn).rotation.z=-side*.65;
  rock(side*.31,.24,.82,.13,.071,.15,shade,body);
  rock(side*.255,.24,1,.035,.035,.042,0x27241f,body);
  for(const end of [-1,1]){
   const leg=group(side*.29,-.06,end*.52,body);
   rock(0,-.235,0,.146,.37,.176,hide,leg);
   box(0,-.59,.03,.159,.16,.18,shade,leg);
   box(0,-.78,.036,.16,.22,.19,0x302a24,leg);
   legs.push({leg,side,end});
  }
 }
 rock(0,-.38,-1.01,.056,.39,.071,shade,body).rotation.x=.23;
 return {root,legs};
}

function makeBasinCoveredWagon(parent){
 const root=group(0,0,0,parent),wheels=[],wood=0x73513b;
 root.name='Settler family covered wagon';
 box(0,.74,0,1.77,.20,2.48,wood,root);
 for(const side of [-1,1]){
  box(side*.84,1,0,.15,.50,2.40,wood,root);
  box(side*.26,1.02,1.86,.078,.092,1.58,wood,root).rotation.x=-.22;
  for(const end of [-1,1]){
   const wheel=group(side*.97,.43,end*.82,root);
   mesh(geo('settler wagon wheel rim',()=>new THREE.TorusGeometry(.40,.038,4,12)),
    0x44372d,0,0,0,wheel).rotation.y=Math.PI/2;
   for(const spoke of [0,Math.PI/3,Math.PI*2/3])
    box(0,0,0,.06,.77,.060,0xa27e50,wheel).rotation.x=spoke;
   box(0,0,0,.19,.16,.16,wood,wheel);
   wheels.push(wheel);
  }
 }
 box(0,1,-1.15,1.62,.37,.12,wood,root);
 box(0,.91,.91,1.41,.14,.38,wood,root);
 box(-.37,1.03,-.50,.49,.32,.50,0x8e794e,root);
 box(.38,1.04,-.44,.50,.40,.59,0x655141,root);
 // Straight runs of cloth over the hoops keep the open ends legible.
 for(let i=0;i<7;i++){
  const a=Math.PI*i/7,b=Math.PI*(i+1)/7;
  const x=.88*(Math.cos(a)+Math.cos(b))/2,y=1.28+.72*(Math.sin(a)+Math.sin(b))/2;
  const dx=.88*(Math.cos(b)-Math.cos(a)),dy=.72*(Math.sin(b)-Math.sin(a));
  const angle=Math.atan2(dy,dx),width=Math.hypot(dx,dy);
  box(x,y,-.12,width+.028,.041,1.99,i%3===1?0xd3be91:0xdccaa3,root).rotation.z=angle;
  for(const z of [-1.11,.87])box(x,y,z,width+.023,.062,.061,0xa68b64,root).rotation.z=angle;
 }
 return {root,wheels};
}

function sitBasinRoadRider(rig){
 for(const [i,sign] of [[0,-1],[1,1]]){
  rig.legs[i].rotation.set(-.48,0,sign*.30);
  rig.knees[i].rotation.x=.90;
  rig.arms[i].rotation.x=-.69;
  rig.elbows[i].rotation.x=-.45;
 }
}

function makeBasinRoadHorse(parent,site,variant,pack,species='horse'){
 const horse=makeFieldHorse(site.x,site.z,0,null,site.id+'/civilian/'+variant,pack?'Caravan':'Traveler',null,null,{species,pack});
 // These horses belong to the party and follow its road. They are not free mounts.
 fieldHorses.delete(horse);
 parent.add(horse.root);
 horse.root.name=(pack?'Caravan pack ':'Road traveler’s saddle ')+horse.species;
 if(pack){
  for(const side of [-1,1]){
   box(side*.46,.22,.12,.34,.34,.60,0x77603d,horse.body);
   box(side*.46,.22,.12,.36,.37,.078,0x523e31,horse.body);
  }
  box(0,.56,.37,.80,.19,.39,0x945b41,horse.body);
 }else{
  const rider=makeShelterTravelerRig(group(0,-.075,.11,horse.body),variant);
  rider.figure.rotation.y=Math.PI;
  sitBasinRoadRider(rider);
 }
 return horse;
}

function basinRoadPartyFormation(kind,paired){
 if(kind==='family')return [
  {along:0,across:0,radius:.92,reach:.64}, {along:2.08,across:0,radius:.55,reach:.60},
  {along:2.20,across:1.12,radius:.23}
 ];
 if(kind==='caravan')return [
  {along:2.7,across:.18,radius:.24}, {along:.20,across:.04,radius:.43,reach:.74},
  {along:-2.25,across:-.12,radius:.43,reach:.74}, {along:-4,across:.42,radius:.24}
 ];
 const riders=[{along:1.40,across:.12,radius:.43,reach:.74}];
 if(paired)riders.push({along:-1.25,across:-.30,radius:.43,reach:.74});
 return riders;
}

function buildBasinRoadParty(tile,district,path,kind,formation,start,finish,rest){
 const root=group(0,0,0,tile.root),{site}=district.route;
 root.name={family:'Settler family',caravan:'Seasonal spring caravan',riders:'Civilian riders'}[kind];
 const parts=[];
 if(kind==='family'){
  const wagon=makeBasinCoveredWagon(root),ox=makeBasinOx(root);
  const adult=makeShelterTravelerRig(group(-.42,.61,1.02,wagon.root),2);
  sitBasinRoadRider(adult);
  const child=makeShelterTravelerRig(group(.37,.85,-.91,wagon.root),3);
  child.figure.scale.setScalar(.60);
  child.figure.rotation.y=Math.PI;
  sitBasinRoadRider(child);
  parts.push(wagon,ox,{walker:makeShelterTravelerRig(group(0,0,0,root),1)});
 }else if(kind==='caravan'){
  const companion=tileNoise(tile.i,tile.j,9086+fieldDateAt(record.fieldMinutes).day)<.54?'donkey':'horse';
  parts.push({walker:makeShelterTravelerRig(group(0,0,0,root),3)},
   {horse:makeBasinRoadHorse(root,site,1,true,'mule')},{horse:makeBasinRoadHorse(root,site,2,true,companion)},
   {walker:makeShelterTravelerRig(group(0,0,0,root),0)});
 }else{
  const biome=groundBiome(site.x,site.z);
  const hillRoad=['chalk','frost','basalt'].includes(biome)||path.points.some((at,i)=>{
   const before=path.points[i-1];
   return before&&Math.abs(cartGround(at)-cartGround(before))>Math.hypot(at.x-before.x,at.z-before.z)*.24;
  });
  for(let i=0;i<formation.length;i++){
   const roll=tileNoise(tile.i,tile.j,9067+i+fieldDateAt(record.fieldMinutes).day);
   const species=roll<.28?'donkey':hillRoad&&roll<.68?'pony':'horse';
   parts.push({horse:makeBasinRoadHorse(root,site,i+1,false,species)});
  }
 }
 let camp=null,tethers=null;
 if(rest){
  camp=group(rest.x,rest.y,rest.z,root);
  camp.name='Caravan water stop';
  camp.visible=false;
  box(0,.045,0,.76,.08,.59,0x994b37,camp);
  box(0,.09,.08,.72,.025,.09,0xe1c18b,camp);
  rock(-.17,.19,.16,.19,.20,.19,0x857045,camp);
  box(.17,.20,-.17,.26,.29,.23,0x685132,camp);
  box(.42,.39,-.23,.078,.82,.081,0x69523a,camp).rotation.z=-.09;
  tethers=[1,2].map(()=>box(0,0,0,.025,.025,1,0xb9a57b,camp));
 }
 return {tile,district,root,path,kind,formation,parts,progress:start,finish,rest,camp,tethers,wait:0,blocked:0};
}

function basinRoadPartyPartPoses(path,progress,formation,offset=0){
 return formation.map(({along,across})=>basinRoadPartyPose(path,progress,along,across+offset));
}

function poseBasinRoadParty(party,poses,moving){
 for(const [i,part] of party.parts.entries()){
  const {walker,horse,root,wheels,legs}=part,at=poses[i];
  const figure=walker?.figure??horse?.root??root;
  figure.position.set(at.x,at.y,at.z);
  figure.rotation.set(wheels?at.pitch:0,at.yaw+(horse?Math.PI:0),0,'YXZ');
  const stride=party.progress*6.4+i*.71;
  if(walker){
   const atWater=party.camp?.visible&&i===0;
   const heading=atWater?Math.atan2(party.rest.x-at.x,party.rest.z-at.z):at.yaw;
   throughRoadTravelerCels(walker,heading,moving?stride:0);
   walker.body.rotation.x=atWater?.18+.14*Math.sin(party.wait*1.35):0;
   if(atWater){
    walker.arms[0].rotation.x=-.42;
    walker.elbows[0].rotation.x=-.56-.32*Math.sin(party.wait*1.35);
   }
  }
  if(wheels)for(const wheel of wheels)wheel.rotation.x=party.progress/.43;
  if(legs)for(const {leg,side,end} of legs)leg.rotation.x=moving?Math.sin(stride+(side*end>0?Math.PI:0))*.30:0;
  if(horse){
   for(const {upper,lower,s,end} of horse.legs){
    const wave=moving?Math.sin(stride+(s*end>0?Math.PI:0)):0;
    upper.rotation.x=wave*.30;lower.rotation.x=Math.max(0,-wave)*.38;
   }
   horse.neck.rotation.x=moving?Math.sin(stride)*.058:.075;
  }
 }
 if(party.camp?.visible)for(const [index,rope] of party.tethers.entries()){
  const at=poses[index+1],rest=party.rest;
  const x=at.x-rest.x+Math.sin(at.yaw)*1.22-.42;
  const y=at.y-rest.y+1.64-.69;
  const z=at.z-rest.z+Math.cos(at.yaw)*1.22+.23;
  rope.position.set(.42+x*.5,.69+y*.5,-.23+z*.5);
  rope.scale.z=Math.hypot(x,y,z);
  rope.rotation.set(-Math.atan2(y,Math.hypot(x,z)),Math.atan2(x,z),0,'YXZ');
 }
}

function findBasinRoadPartyRun(path,formation,p){
 let start=null,nearest=Infinity,prev=null;
 for(let d=4.8;d<=path.length-3;d+=.85){
  const poses=basinRoadPartyPartPoses(path,d,formation);
  const clear=poses.every((at,i)=>basinRoadPartyFooting(at,formation[i].radius)&&
   (!prev||Math.abs(at.y-prev[i].y)<.43));
  if(!clear){start=null;nearest=Infinity;prev=null;continue}
  prev=poses;
  const range=Math.hypot(poses[0].x-p.x,poses[0].z-p.z);
  if(start===null){
   if(range>22&&range<52&&poses.every(shelterTravelerOffscreen))start=d;
  }else{
   nearest=Math.min(nearest,range);
   if(d-start>=17&&nearest<21&&range>22&&poses.every(shelterTravelerOffscreen))return {start,finish:d};
  }
 }
 return null;
}

function basinRoadPartyRest(path,formation,run){
 for(let d=run.start+8;d<=run.finish-6;d+=1.6)for(const side of [-1,1]){
  // Seek a bank with room for the entire file to pull off the tread.
  const across=2.15*side,offsets=[across/3,across*2/3,across];
  if(!offsets.every(offset=>basinRoadPartyPartPoses(path,d,formation,offset).every((at,i)=>
   basinRoadPartyFooting(at,formation[i].radius))))continue;
  const at=basinRoadPartyPose(path,d,1,across+.76*side);
  if(basinRoadPartyFooting(at,.58))return {...at,d,across};
 }
 return null;
}

function advanceBasinRoadParty(d,p,dt){
 const party=d.basinRoadParty,{path,formation,finish,rest,camp}=party;
 const {tile}=party;
 const at=party.parts[0].horse?.root.position??party.parts[0].walker?.figure.position??party.parts[0].root.position;
 const range=Math.hypot(at.x-p.x,at.z-p.z);
 if(loadedTiles.get(tile.i+','+tile.j)!==tile||range>72||
  (party.progress>=finish||party.blocked>2)&&range>17&&shelterTravelerOffscreen(at)){
  party.root.removeFromParent();d.basinRoadParty=null;return;
 }
 const speed=party.kind==='riders'?2.25:party.kind==='family'?1.30:1.52;
 const offset=party.offset??0;
 let next=Math.min(finish,party.progress+dt*speed),offsetNext=offset;
 if(rest&&!party.rested&&next>=rest.d){
  next=rest.d;
  if(party.wait<11){
   offsetNext=offset+THREE.MathUtils.clamp(rest.across-offset,-dt*.98,dt*.98);
   if(Math.abs(offset-rest.across)<.04){
    party.wait+=dt;camp.visible=true;
   }
  }else{
   camp.visible=false;
   offsetNext=offset+THREE.MathUtils.clamp(-offset,-dt*.98,dt*.98);
   if(Math.abs(offset)<.02){party.rested=true;offsetNext=0;}
  }
 }
 const old=basinRoadPartyPartPoses(path,party.progress,formation,offset);
 const poses=basinRoadPartyPartPoses(path,next,formation,offsetNext);
 const moving=next!==party.progress||offsetNext!==offset;
 const clear=moving&&poses.every((at,i)=>{
  const {radius,reach}=formation[i],from=old[i];
  if(!basinRoadPartyFooting(at,radius)||Math.abs(at.y-from.y)>=.32)return false;
  return (reach?[-reach,0,reach]:[0]).every(length=>{
   const x=at.x+Math.sin(at.yaw)*length,z=at.z+Math.cos(at.yaw)*length;
   const previous={x:from.x+Math.sin(from.yaw)*length,z:from.z+Math.cos(from.yaw)*length};
   return fieldPlayerStepClear(previous,x,z,radius)&&fieldActorStepClear(previous,x,z,radius);
  });
 });
 if(clear){party.progress=next;party.offset=offsetNext;party.blocked=0;}
 else if(moving)party.blocked+=dt;
 poseBasinRoadParty(party,clear?poses:old,clear);
}

function tickBasinRoadParty(d,p,dt,combat){
 if(d.basinRoadParty){advanceBasinRoadParty(d,p,dt);return;}
 if(d.clock<(d.basinRoadCheck??18))return;
 d.basinRoadCheck=d.clock+2.75;
 if(combat||d.pressure>.44||d.rest>0||d.pendingListen||d.clock<d.listenUntil||d.clock<d.quiet||
  d.throughRoadArrival||d.shelterTraveler||ferry?.passenger||districtRain(p.x,p.z)>.42)return;
 const {day,season}=fieldDateAt(record.fieldMinutes),hour=(record.fieldMinutes%1440)/60;
 if(hour<7||hour>=18)return;
 const visited=record.basinRoadVisits??={};
 for(const tile of loadedTiles.values())for(const district of tile.districts??[]){
  const {route}=district;
  if(!route.plan.worked||!district.bank.visible||
   Math.hypot(p.x-route.site.x,p.z-route.site.z)>53)continue;
  const {id}=route.site;
  if(visited[id]===day)continue;
  const r=tileNoise(tile.i,tile.j,9033+day);
  const migratory=(season==='spring'||season==='autumn')&&(hour<11||hour>14);
  const kind=migratory&&r<.36?'caravan':r<.64?'family':'riders';
  const formation=basinRoadPartyFormation(kind,r>.83);
  const path=basinRoadPartyPath(district,season,kind,r<.5);
  const run=findBasinRoadPartyRun(path,formation,p);
  if(!run)continue;
  const rest=kind==='caravan'?basinRoadPartyRest(path,formation,run):null;
  const party=buildBasinRoadParty(tile,district,path,kind,formation,run.start,run.finish,rest);
  poseBasinRoadParty(party,basinRoadPartyPartPoses(path,run.start,formation),false);
  d.basinRoadParty=party;
  d.basinRoadCheck=d.clock+155;
  delete visited[id];
  visited[id]=day;
  const keys=Object.keys(visited);
  if(keys.length>24)delete visited[keys[0]];
  saveBasin();
  const label={family:'A settler family took the upper road',caravan:season==='spring'?
   'Caravan households headed toward the spring':'Caravan households left the spring for the lower road',
   riders:formation.length===1?'A lone rider took the upper road':'Two riders traveled the upper road'}[kind];
  throughRoadTrace(d,label);
  return;
 }
}
