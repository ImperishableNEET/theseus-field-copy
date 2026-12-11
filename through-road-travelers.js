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

function tickThroughRoadArrivals(d,p,dt){
 const roads=record.throughRoads?.roads;
 if(!roads?.length)return;
 if(d.throughRoadArrival){
  advanceThroughRoadArrival(d,p,dt);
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
  d.throughRoadArrival={rig,tile,key,path,slot:1,stride:0};
  trip.seen='witnessed';
  throughRoadTrace(d,'The same traveler emerged at the other end of the cut');
  saveBasin();
  break;
 }
}

function advanceThroughRoadArrival(d,p,dt){
 const arrival=d.throughRoadArrival,{rig,path,tile,key}=arrival;
 if(loadedTiles.get(key)!==tile){d.throughRoadArrival=null;return}
 const at=rig.figure.position,to=path[arrival.slot];
 if(!to){
  if(Math.hypot(p.x-at.x,p.z-at.z)>52||shelterTravelerOffscreen(at)&&Math.hypot(p.x-at.x,p.z-at.z)>14){
   tile.root.remove(rig.figure);d.throughRoadArrival=null;
  }else throughRoadTravelerCels(rig,rig.figure.rotation.y,0);
  return;
 }
 const dx=to.x-at.x,dz=to.z-at.z,range=Math.hypot(dx,dz);
 if(range<.045){arrival.slot++;return}
 const stride=Math.min(range,dt*1.58),x=at.x+dx/range*stride,z=at.z+dz/range*stride;
 if(Math.hypot(p.x-x,p.z-z)<.63)return;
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
