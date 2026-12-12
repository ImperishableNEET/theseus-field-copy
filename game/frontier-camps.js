'use strict';

const frontierCampPeople={
 survey:{name:'Iona',coat:0,role:'surveyor',line:'I can hold the bearing from this bench. The loose stones down the slope shift under the tripod.'},
 rest:{name:'Mara',coat:1,role:'walker',line:'I’ve been on my feet since dawn. I picked this bench because it was dry. I’ll be gone once my boots stop steaming.'},
 weather:{name:'Senn',coat:2,role:'itinerant canvas mender',mobility:'seasonal',goods:['spare canvas','clothesline','sail needles'],
  line:'I take the high country through summer and the bank roads after frost. There’s a spare patch of felt inside if you need to get out of the wind.'},
 wagon:{name:'Tavi',coat:3,role:'carter',goods:['lamp oil','wick rolls'],
  line:'The pin worked out on the bend. I’ve got the wheel chocked here where there’s room for another wagon to pass. The oil can wait.'},
 birds:{name:'Ada',coat:1,role:'birdwatcher',line:'Sit for a minute and they forget you’re here. I’m waiting to see which bank they go back to.'},
 walk:{name:'Len',coat:2,role:'walker',line:'I only turn around when the place I left starts looking unfamiliar.'},
 moon:{name:'Len',coat:2,role:'walker',line:'I like it out here when the moon clears the shoulder. You can see the stones throwing their own shadows.'}
};

function frontierCampFooting(tile,place,w,d){
 const frame={position:place,rotation:{y:place.yaw}};
 const reserved=[tile.site,tile.frontierSite,tile.frontierWork,tile.fieldShelter?.frame.position];
 if(reserved.some(p=>p&&Math.hypot(p.x-place.x,p.z-place.z)<21))return false;
 if(Math.hypot(place.x,place.z)<108||sites.some(p=>Math.hypot(p.x-place.x,p.z-place.z)<20)||
    Math.hypot(peak.x-place.x,peak.z-place.z)<23)return false;
 let low=Infinity,high=-Infinity;
 for(const u of [-w,0,w])for(const v of [-d,0,d]){
  const {x,z}=passagePoint(frame,u,v),y=sandHeight(x,z);
  if(!frontierCampPointClear(tile,x,y,z))return false;
  low=Math.min(low,y);high=Math.max(high,y);
  if(high-low>.62)return false;
 }
 return true;
}

function frontierCampPointClear(tile,x,y,z,onRoad=false){
 return lakeDistance(x,z)>1.35&&!evaluationPathClearance(x,z)&&!quarryBed(x,z)&&
  !settlementReserve(x,z)&&freightGroundWeight(x,z)<.14&&
  !aqueductReserve(tile,x,z,8)&&(onRoad||!districtReserve(tile.weirRoutes,x,z))&&
  foundationDryAt(x,z,y,tile.weirRoutes)&&canWalk(x,z)&&streamDepth(x,z,null,y)<.11;
}

function frontierCampPathClear(tile,a,b,w=0){
 const distance=Math.hypot(a.x-b.x,a.z-b.z),steps=Math.ceil(distance/.65);
 if(!steps)return false;
 const sx=(b.z-a.z)/distance,sz=(a.x-b.x)/distance;
 for(const side of w?[-w,0,w]:[0]){
  let last;
  for(let n=0;n<=steps;n++){
   const x=a.x+(b.x-a.x)*n/steps+sx*side,z=a.z+(b.z-a.z)*n/steps+sz*side,y=sandHeight(x,z);
   if(!frontierCampPointClear(tile,x,y,z,!!w)||Math.abs(y-(last??y))>(w?.23:.46))return false;
   last=y;
  }
 }
 return true;
}

function frontierCampCartPad(tile,paths){
 for(const {points:path,destination} of paths){
  for(let i=4;i<path.length-4;i+=4){
   const point=path[i],start=path[i-4],far=path[i+4];
   const heading=Math.atan2(far.x-start.x,far.z-start.z);
   for(const turn of [-1,1]){
    const yaw=heading+turn*.85,x=point.x+8*Math.sin(yaw),z=point.z+8*Math.cos(yaw);
    const pad={x,z,y:sandHeight(x,z),yaw,kind:'wagon',destination,path:[start,point,{x,z}]};
    if(Math.abs(x-tile.i*tileSize)>37||Math.abs(z-tile.j*tileSize)>37)continue;
    if(paths.some(road=>throughRoadDistance(x,z,road.points)<5.4))continue;
    if(frontierCampFooting(tile,pad,2.55,2.4)&&
       frontierCampPathClear(tile,start,point,1.04)&&
       frontierCampPathClear(tile,point,pad,1.04))return pad;
   }
  }
 }
 return null;
}

function planFrontierCamps(tile){
 const {i,j}=tile,rank=tileNoise(i,j,8031);
 if(rank>.30)return [];
 for(let u=Math.floor(i/2)*2;u<Math.floor(i/2)*2+2;u++)
  for(let v=Math.floor(j/2)*2;v<Math.floor(j/2)*2+2;v++)
   if(tileNoise(u,v,8031)<rank)return [];
 const paths=tile.weirRoutes.filter(route=>workedFord(route.site)).flatMap(route=>
  watershedRouteNetwork(route).edges.filter(edge=>watershedCartRoad(edge.id))
   .map(edge=>({points:edge.points,destination:{id:route.site.id,name:route.site.name}})));
 const wagon=paths.length?frontierCampCartPad(tile,paths):null;
 /** @type {{x: number, y: number, z: number, yaw: number, kind: string, lee?: number, destination?: {id: string, name: string}, focus?: FieldMotion, highGround?: boolean, path?: FieldMotion[]}[]} */
 const pads=wagon?[wagon]:[];
 const target=tile.frontierWork?.kind==='alidade'?tile.frontierWork:tile.site;
 const shore=tile.frontierPools?.[0]??tile.frontierPool;
 const spin=tileNoise(i,j,8033)*Math.PI*2;
 for(let k=0;k<16;k++){
  const yaw=spin+k*2.399963;
  const radius=17+tileNoise(i,j,8040+k)*17;
  const x=i*tileSize+radius*Math.sin(yaw),z=j*tileSize+radius*Math.cos(yaw);
  const y=sandHeight(x,z),biome=groundBiome(x,z);
  if(paths.some(path=>throughRoadDistance(x,z,path.points)<7.5))continue;
  // A low shoulder above the canvas gives cover without putting it on the slope.
  const rear=sandHeight(x-7*Math.sin(yaw),z-7*Math.cos(yaw));
  const side=sandHeight(x+7*Math.cos(yaw),z-7*Math.sin(yaw));
  const lee=Math.max(rear,side)-y;
  const rough=['needle','cirque','frostwood','basalt','canopy','chalk','copper'].includes(biome);
  const sight=target&&Math.hypot(x-target.x,z-target.z);
  const bearing=sight>21&&sight<57&&frontierCampBearingClear(x,y,z,target)?target:null;
  const water=shore??(tile.weirRoutes.length?weirPoint(tile.weirRoutes[0],tile.weirRoutes[0].spring):null);
  const waterRange=water?Math.hypot(x-water.x,z-water.z):Infinity;
  const activity=waterRange>13&&waterRange<36?'birds':bearing&&tileNoise(i,j,8095)<.70?'survey':'walk';
  if(lee<.33&&!rough&&activity==='walk')continue;
  const kind=rough&&tileNoise(i,j,8070+k)<.58?'yurt':'tent';
  const pad={x,y,z,yaw,kind,lee};
  if(!frontierCampFooting(tile,pad,2.55,3.6))continue;
  const frame={position:pad,rotation:{y:yaw}};
  const work=passagePoint(frame,0,2.35);
  for(const offset of [-1,1]){
   const edge=passagePoint(frame,offset*3.1,6.0),start=passagePoint(frame,offset*10,13);
   if(Math.abs(start.x-i*tileSize)>46||Math.abs(start.z-j*tileSize)>46)continue;
   if(!frontierCampPathClear(tile,start,edge)||!frontierCampPathClear(tile,edge,work))continue;
   pad.path=[start,edge,work];
   if(biome!=='tidal'&&(lee>=.33||rough))pads.push(pad);
   const other=passagePoint(frame,-offset*7.8,12.5);
   if(Math.abs(other.x-i*tileSize)<46&&Math.abs(other.z-j*tileSize)<46&&
      frontierCampPathClear(tile,work,other)){
    const focus=activity==='birds'?water:activity==='survey'?bearing:null;
    pads.push({...pad,kind:activity,focus,highGround:rough,path:[start,edge,work,other]});
   }
   break;
  }
  if(pad.path)break;
 }
 return pads;
}

function frontierCampBearingClear(x,y,z,target){
 const targetY=sandHeight(target.x,target.z)+1.45;
 for(let i=1;i<8;i++){
  const t=i/8,px=x+(target.x-x)*t,pz=z+(target.z-z)*t;
  if(sandHeight(px,pz)>y+1.45+(targetY-y-1.45)*t)return false;
 }
 return true;
}

function frontierCampStones(tile,place){
 const frame=group(place.x,place.y,place.z,tile.root);
 frame.rotation.y=place.yaw;tile.campTrace=frame;
 if(place.kind==='wagon'){
  for(const x of [-.93,.93])for(const z of [-1.4,-.75,-.12,.58]){
   const p=passagePoint(frame,x,z),ground=sandHeight(p.x,p.z)-place.y;
   box(x,ground+.013,z,.14,.026,.48,0x786551,frame);
  }
  return null;
 }
 const z=3.02;
 const center=passagePoint(frame,0,z),y=sandHeight(center.x,center.z)-place.y;
 const hearth=group(0,y,z,frame);
 for(let n=0;n<7;n++){
  const a=n*Math.PI*2/7;
  rock(Math.cos(a)*.41,.028,Math.sin(a)*.41,.17,.084,.15,n%2?0x716853:0x837560,hearth);
 }
 rock(0,.016,0,.33,.021,.30,0x474438,hearth);
 for(const [i,x] of [-1,1].entries()){
  const peg=passagePoint(frame,x*1.8,-1.55);
  rock(x*1.8,sandHeight(peg.x,peg.z)-place.y+.022,-1.55,.11,.047,.08,0x9a815e,frame).rotation.y=i;
 }
 tile.campHitch=addCampHitchPost(tile,frame);
 return hearth;
}

function frontierCampCanvas(frame,kind){
 const root=group(0,0,0,frame),yurt=kind==='yurt';
 const trim=0x76604a,cloth=yurt?0xceb988:0xa68766;
 frontierStoneBatch(root,emit=>{
  const face=(a,b,c,d,tint)=>{
   emit(a,b,c,tint);emit(a,c,d,tint);emit(c,b,a,tint);emit(d,c,a,tint);
  };
  if(yurt){
   const floor=1.64,inside=.46,wall=1.48,top=2.53;
   const points=Array.from({length:12},(_,i)=>Math.PI*(i+.5)/6);
   const ring=(i,r,y)=>[Math.sin(points[i%12])*r,y,Math.cos(points[i%12])*r];
   for(let i=0;i<12;i++){
    const a=ring(i,floor,-.24),b=ring(i+1,floor,-.24),c=ring(i+1,floor,wall),d=ring(i,floor,wall);
    if(i!==11)face(a,b,c,d,i%2?cloth:0xbba377);
    face(d,c,ring(i+1,inside,top),ring(i,inside,top),i%2?0xd2bb8e:0xc4a779);
    if(i!==11)face(ring(i,floor+.015,.88),ring(i+1,floor+.015,.88),
     ring(i+1,floor+.015,1.02),ring(i,floor+.015,1.02),trim);
    emit(ring(i,inside,top),ring(i+1,inside,top),[0,top,0],trim);
    emit(ring(i+1,inside,top),ring(i,inside,top),[0,top,0],trim);
   }
   face([-.42,wall,1.59],[.42,wall,1.59],[.42,1.89,1.28],[-.42,1.89,1.28],trim);
  }else{
   const eave=1.51,peak=2.64;
   for(const side of [-1,1])for(let i=0;i<4;i++){
    const z=-1.88+i*.94;
    face([side*eave,-.26,z],[side*eave,-.26,z+.94],[0,peak,z+.94],[0,peak,z],
     i%2?cloth:0xbe9e78);
   }
   face([-eave,-.26,-1.88],[eave,-.26,-1.88],[0,peak,-1.88],[0,peak,-1.88],0x8f7357);
   for(const side of [-1,1])face([side*eave,-.26,1.88],[side*.52,-.26,1.88],[side*.40,1.87,1.88],[0,peak,1.88],0x9d7b61);
  }
 });
 const front=yurt?1.6:1.88;
 for(const side of [-1,1])box(side*.45,.67,front,.071,1.76,.08,trim,root);
 box(0,.045,-.83,1.04,.085,.62,0x847950,root);
 box(0,.125,-1.06,.97,.14,.22,0xb9a079,root);
 root.visible=false;
 return root;
}

function frontierCampWagon(root){
 const timber=0x795539,iron=0x4c4b42;
 box(0,.73,0,1.53,.23,2.12,timber,root);
 for(const side of [-1,1]){
  box(side*.76,1.05,0,.12,.51,2.14,timber,root);
  box(side*.54,.74,1.43,.09,.11,1.58,timber,root);
 }
 box(0,1.05,-1.03,1.55,.51,.13,timber,root);
 box(0,1.14,.02,1.38,.45,1.54,0x92805c,root);
 const wheels=[-1,1].map(side=>{
  const wheel=group(side*.97,.52,-.21,root);wheel.rotation.y=Math.PI*.5;
  const hub=group(0,0,0,wheel);
  mesh(geo('camp wagon rim',()=>new THREE.TorusGeometry(.49,.054,5,12)),iron,0,0,0,hub);
  for(let i=0;i<4;i++)box(0,0,0,.068,.92,.082,timber,hub).rotation.z=i*Math.PI*.25;
  box(0,0,0,.18,.18,.27,iron,hub);
  return hub;
 });
 return wheels;
}

function beginFrontierCamp(d,tile,place,reason){
 const {path,yaw,kind}=place,first=path[0];
 const root=group(place.x,place.y,place.z,tile.root);root.rotation.y=yaw;
 const wagon=kind==='wagon',activity=kind==='birds'||kind==='survey'||kind==='walk'||kind==='moon';
 const person=frontierCampPeople[reason];
 const figure=group(first.x,sandHeight(first.x,first.z),first.z,tile.root);
 const rig=buildFreightWorker(figure,...watershedCoats[person.coat],'frontier-camp/'+reason,{register:false});
 const canvas=wagon||activity?null:frontierCampCanvas(root,kind);
 const bundle=box(0,.12,.05,.88,.23,.35,0x9d8462,rig.body);bundle.position.z=-.28;
 bundle.visible=!!canvas;
 d.camp={tile,place,reason,person,root,figure,rig,canvas,bundle,activity,minute:record.fieldMinutes,
  wheels:wagon?frontierCampWagon(root):[],stage:'approach',slot:1,time:0,stride:0};
 const camp=d.camp;
 target(first.x,first.z,()=>camp.stage==='stay'?'E · Speak to '+person.name:'',()=>{
  if(camp.stage!=='stay')return;
  const namedBearing=kind==='survey'&&place.focus?.name;
  if(namedBearing)talkAt(person.name,figure.position,person.line,'I’m sighting '+namedBearing+' from here.');
  else if(kind==='birds'&&camp.flightDirection)
   talkAt(person.name,figure.position,camp.flightDirection<0?'There they go, north over the water.':'See that line? They’re heading south.');
  else talkAt(person.name,figure.position,person.line);
 },1.7);
 const interaction=camp.interaction=targets.at(-1);
 (tile.controls??=[]).push(interaction);
 if(wagon)placeFrontierWagon(camp,first,Math.atan2(path[1].x-first.x,path[1].z-first.z));
 traceShelterTraveler(d,person.name+' arrived for '+kind);
}

function placeFrontierWagon(camp,point,yaw){
 const {root,figure}=camp;
 root.position.set(point.x,sandHeight(point.x,point.z),point.z);root.rotation.y=yaw;
 const p=passagePoint(root,0,2.13);
 figure.position.set(p.x,sandHeight(p.x,p.z),p.z);figure.rotation.y=yaw+Math.PI;
}

function finishFrontierCamp(d){
 const camp=d.camp,{tile,figure,root,interaction}=camp;
 clearFrontierCampBodies(camp);
 clearCampHitchHorse(camp);
 if(camp.gear?.parent===tile.root)tile.root.remove(camp.gear);
 tile.root.remove(figure,root);targets=targets.filter(target=>target!==interaction);
 tile.controls=tile.controls.filter(target=>target!==interaction);
 if(loadedTiles.get(tile.i+','+tile.j)===tile)
  root.traverse(o=>{if(o.userData.terrainGeometry)o.geometry.dispose()});
 d.camp=null;d.nextCamp=d.clock+128;d.campTravel=0;
}

function clearFrontierCampBodies(camp){
 if(!camp.bodies)return;
 obstacles=obstacles.filter(body=>!camp.bodies.includes(body));
 camp.tile.bodies=camp.tile.bodies.filter(body=>!camp.bodies.includes(body));
 camp.bodies=null;
}

function addFrontierCampBodies(camp){
 const {tile,place,root}=camp;
 const wall=(x,z,w,h)=>{
  const p=passagePoint(root,x,z);
  return solid(p.x,p.z,w,h,root.rotation.y);
 };
 const kind=place.kind;
 if(kind==='wagon')camp.bodies=[wall(0,0,2.08,2.1)];
 else if(kind==='tent')
  camp.bodies=[wall(-1.40,0,.17,3.68),wall(1.40,0,.17,3.68),wall(0,-1.82,2.77,.18),
   wall(-.96,1.79,.81,.17),wall(.96,1.79,.81,.17)];
 else{
  camp.bodies=[];
  for(let i=0;i<11;i++){
   const yaw=(i+1)*Math.PI/6,r=1.55;
   const p=passagePoint(root,Math.sin(yaw)*r,Math.cos(yaw)*r);
   camp.bodies.push(solid(p.x,p.z,.78,.13,root.rotation.y+yaw));
  }
 }
 tile.bodies.push(...camp.bodies);
}

function changeFrontierCamp(d,stage){
 const camp=d.camp,{tile,place,canvas}=camp;
 camp.stage=stage;camp.time=0;
 if(stage==='setup'){
  const key=tile.i+','+tile.j;
  (record.frontierCamps??={})[key]={x:place.x,y:place.y,z:place.z,yaw:place.yaw,kind:place.kind,
   traveler:camp.person.name,role:camp.person.role,mobility:camp.person.mobility,goods:camp.person.goods,
   destination:place.destination,minute:camp.minute,season:fieldDateAt(camp.minute).season,
   trace:!camp.activity};
  saveBasin();
  if(camp.activity){
   const {x,z}=camp.figure.position,p=place.focus,kind=place.kind;
   camp.facing=p?Math.atan2(p.x-x,p.z-z):place.yaw;
   if(kind==='survey'){
    const gear=camp.gear=group(x,sandHeight(x,z),z,tile.root);gear.rotation.y=camp.facing;
    for(let i=0;i<3;i++){
     const stand=group(0,0,0,gear);stand.rotation.y=i*Math.PI*2/3;
     box(.19,.45,.0,.071,1.02,.075,0x8d6749,stand).rotation.z=.36;
    }
    box(0,.93,0,.26,.085,.32,0x6c5040,gear);
    box(0,1.06,0,.12,.13,.42,0xb49a65,gear);
    gear.visible=false;
   }else if(kind==='birds'){
    camp.gear=box(.005,-.03,.20,.25,.13,.18,0x5d5742,camp.rig.head);
    camp.gear.visible=false;
   }
   return;
  }
  const hearth=frontierCampStones(tile,place);
  if(canvas){
   camp.hitchHorse=addCampHitchHorse(camp,tile.campTrace);
   camp.fire=group(0,0,0,hearth);
   camp.firePoint=camp.fire.getWorldPosition(new THREE.Vector3());
   camp.fireStrength=0;
   rock(0,.06,0,.28,.05,.12,0x5e3426,camp.fire).rotation.y=.6;
   camp.flame=group(0,0,0,camp.fire);
   cone(.03,.26,0,.17,.49,0xf29f53,5,camp.flame);
   cone(-.055,.12,.03,.103,.21,0xe2c479,4,camp.flame);
   camp.glow=new THREE.PointLight(0xfca85c,0,4.4,1.7);
   camp.glow.position.y=.55;camp.fire.add(camp.glow);camp.glow.visible=false;
   camp.flame.visible=false;
  }else camp.chock=box(.96,.085,.30,.22,.17,.29,0x88664b,camp.root);
 }else if(stage==='pack'&&place.kind==='wagon'){
  clearFrontierCampBodies(camp);
  camp.chock.visible=false;
 }else if(stage==='leave'){
  clearFrontierCampBodies(camp);
  camp.slot=place.path.length-(camp.activity?1:2);
  if(camp.chock)camp.chock.visible=false;
  if(camp.gear)camp.gear.visible=false;
  camp.bundle.visible=!!canvas;
 }else if(stage==='stay'){
  if(!camp.activity)addFrontierCampBodies(camp);
  if(camp.gear)camp.gear.visible=true;
  traceShelterTraveler(d,camp.person.name+' settled at the camp');
 }
}

function tickFrontierCamper(d,p,dt){
 const camp=d.camp,{tile,place,figure,rig}=camp;
 if(loadedTiles.get(tile.i+','+tile.j)!==tile){finishFrontierCamp(d);return}
 const wagon=place.kind==='wagon';
 const walking=camp.stage==='approach'||camp.stage==='leave';
 let stride=0,work=0;
 camp.time+=dt;
 if(walking){
  const leaving=camp.stage==='leave',pos=wagon?camp.root.position:figure.position,to=place.path[camp.slot];
  const dx=to.x-pos.x,dz=to.z-pos.z,dist=Math.hypot(dx,dz);
  if(dist<.04){
   if(leaving){
    if(!camp.activity&&camp.slot>0)camp.slot--;
    else if(shelterTravelerOffscreen(pos)){finishFrontierCamp(d);return}
   }else if(++camp.slot===place.path.length-(camp.activity?1:0))changeFrontierCamp(d,'setup');
  }else{
   const pace=Math.min(dist,dt*(wagon?1.38:1.92)),x=pos.x+dx*pace/dist,z=pos.z+dz*pace/dist;
   const yaw=Math.atan2(dx,dz);
   if(Math.hypot(p.x-x,p.z-z)>(wagon?2.85:.65)&&!canTalkAtFrontierCamp(camp)){
    if(wagon){
     // Back out of the turnout before turning down the road.
     const targetYaw=leaving&&camp.slot===1?yaw+Math.PI:yaw;
     const turn=camp.root.rotation.y+arcDelta(targetYaw,camp.root.rotation.y)*Math.min(1,dt*2.7);
     placeFrontierWagon(camp,{x,z},turn);
     for(const wheel of camp.wheels)wheel.rotation.z+=pace/.52*(leaving&&camp.slot===1?1:-1);
    }else{
     figure.position.set(x,sandHeight(x,z),z);
     figure.rotation.y+=arcDelta(yaw,figure.rotation.y)*Math.min(1,dt*9);
    }
    camp.stride+=pace*5.8;stride=Math.sin(camp.stride);
   }
  }
 }else{
  const setting=camp.stage==='setup',packing=camp.stage==='pack',idle=!setting&&!packing;
  const transition=THREE.MathUtils.smoothstep(camp.time,0,camp.activity?2:wagon?4:5.2);
  if(camp.canvas){
   const stretch=setting?transition:packing?1-transition:1;
   // Wait for a clear entrance before raising or lowering canvas.
   const local=localPoint(camp.root,p.x,p.z);
   const inside=Math.abs(local.x)<1.9&&Math.abs(local.z)<2.05;
   if(inside&&(setting||packing)){camp.time-=dt;return}
   camp.canvas.visible=stretch>.025;
   camp.canvas.scale.set(1,Math.max(.025,stretch),1);
   camp.bundle.visible=setting&&transition<.38;
   tendFrontierCampFire(camp,idle,dt);
  }else if(wagon&&(setting||packing)){
   const worker=passagePoint(camp.root,1.38,.25);
   const move=THREE.MathUtils.smoothstep(camp.time,0,setting?1.25:4);
   const approach=setting?move:1-move;
   const from=passagePoint(camp.root,0,2.13);
   const x=THREE.MathUtils.lerp(from.x,worker.x,approach),z=THREE.MathUtils.lerp(from.z,worker.z,approach);
   figure.position.set(x,sandHeight(x,z),z);
  }
  if(idle&&place.kind==='birds'){
   if(elapsed>=(camp.watchCheck??0)){
    camp.watchCheck=elapsed+1.1;
    camp.watchConditions=frontierBirdwatchConditions(figure.position.x,figure.position.z);
   }
   const flock=camp.watchConditions&&fieldMigratingBirdsAt(figure.position.x,figure.position.z,100);
   camp.watchingFlight=flock||null;
   if(flock)camp.flightDirection=flock.direction;
   if(!camp.watchConditions&&camp.time>1&&!canTalkAtFrontierCamp(camp))changeFrontierCamp(d,'pack');
  }
  const bird=camp.watchingFlight;
  const desired=bird?Math.atan2(bird.x-figure.position.x,bird.z-figure.position.z):
   camp.facing??(place.yaw+(wagon?-Math.PI*.5:Math.PI));
  figure.rotation.y+=arcDelta(desired,figure.rotation.y)*Math.min(1,dt*5);
  work=canTalkAtFrontierCamp(camp)?0:(idle?.24:.49)*(.65+.35*Math.sin(camp.time*5));
  if(setting&&transition===1)changeFrontierCamp(d,'stay');
  if(idle&&camp.time>(camp.activity?place.kind==='walk'?7:25:wagon?29:45)&&!canTalkAtFrontierCamp(camp))
   changeFrontierCamp(d,'pack');
  if(packing&&transition===1)changeFrontierCamp(d,'leave');
 }
 for(const [i,sign] of [[0,-1],[1,1]]){
  rig.legs[i].rotation.x=sign*stride*.37-work*.30;
  rig.knees[i].rotation.x=Math.max(0,sign*stride)*.47+work*.42;
  rig.arms[i].rotation.x=(wagon&&walking?-1.05:-sign*stride*.24)-work;
  rig.elbows[i].rotation.x=-work*.8;
 }
 rig.head.rotation.x=work*.54;
 rig.body.rotation.x=work*.32;
 rig.head.rotation.y=0;
 if(camp.activity&&camp.stage==='stay'&&!canTalkAtFrontierCamp(camp)){
  if(place.kind==='birds'){
   rig.arms[0].rotation.x=-1.39;rig.arms[1].rotation.x=-1.39;
   rig.elbows[0].rotation.x=-.67;rig.elbows[1].rotation.x=-.67;
   if(camp.watchingFlight){
    const flock=camp.watchingFlight;
    const horizontal=Math.hypot(flock.x-figure.position.x,flock.z-figure.position.z);
    rig.head.rotation.x=-Math.min(.82,Math.atan2(flock.y-figure.position.y-1.6,Math.max(1,horizontal)));
   }else rig.head.rotation.y=Math.sin(camp.time*.44)*.24;
  }
  if(place.kind==='walk')rig.head.rotation.y=Math.sin(camp.time*.63)*.65;
  if(place.kind==='moon'){
   rig.head.rotation.x=-.43+.08*Math.sin(camp.time*.54);
   rig.head.rotation.y=.16*Math.sin(camp.time*.42);
  }
 }
 camp.interaction.x=figure.position.x;camp.interaction.z=figure.position.z;
}

function tendFrontierCampFire(camp,burning,dt){
 const {x,y,z}=camp.firePoint;
 if(camp.weatherAt===undefined||camp.weatherAt<=elapsed){
  camp.weatherAt=elapsed+.5;
  const wind=camp.fireWind=fieldWindAt(x,z);
  const rain=districtRain(x,z),air=wind.speed+.6*wind.gust;
  camp.fireWeather=Math.max(0,1-.88*blendAt(rain,.22,.86)-.38*blendAt(air,5,16));
 }
 const target=burning?camp.fireWeather:0;
 camp.fireStrength+=Math.min(1,dt*(burning?2.3:5))*(target-camp.fireStrength);
 const flicker=.85+.135*Math.sin(elapsed*15)+.055*Math.cos(elapsed*24);
 camp.fire.visible=camp.fireStrength>.025;
 camp.flame.visible=camp.fireStrength>.12;
 camp.flame.scale.set(.63+.37*camp.fireStrength,flicker*camp.fireStrength,.76+.24*camp.fireStrength);
 camp.glow.visible=camp.flame.visible;
 camp.glow.intensity=5.4*flicker*camp.fireStrength;
}

function frontierCampFireSource(){
 const camp=conductor?.camp;
 if(!camp?.fire?.visible||!camp.fireStrength||loadedTiles.get(camp.tile.i+','+camp.tile.j)!==camp.tile)return null;
 const {x,y,z}=camp.firePoint,range=Math.hypot(x-camera.position.x,z-camera.position.z);
 if(range>46)return null;
 return {x,y:y-.32,z,range,wind:camp.fireWind,heat:1.45*camp.fireStrength,smoke:1.25*camp.fireStrength};
}

function canTalkAtFrontierCamp(camp){
 return yardTalk?.anchor===camp.figure.position;
}

function frontierCampCover(tile,x,z){
 const camp=conductor?.camp;
 if(camp?.tile!==tile||!camp.canvas?.visible||camp.canvas.scale.y<.98)return null;
 const local=localPoint(camp.root,x,z);
 if(camp.place.kind==='yurt'){
  const r=Math.hypot(local.x,local.z);
  return r<1.55?camp.place.y+2.46-Math.max(0,r-.46)*.86:null;
 }
 return Math.abs(local.z)<1.83&&Math.abs(local.x)<1.40?camp.place.y+2.56-Math.abs(local.x)*1.69:null;
}

function frontierCampReady(tile,pad){
 const wagon=pad.kind==='wagon';
 if(!frontierCampFooting(tile,pad,2.55,wagon?2.4:3.6))return false;
 return pad.path.every((point,i)=>i===0||frontierCampPathClear(tile,pad.path[i-1],point,wagon?1.04:0));
}

const frontierCampOrbit={
 solar:{value:new THREE.Vector3()},lunar:{value:new THREE.Vector3()},
 planets:{value:[new THREE.Vector3(),new THREE.Vector3()]},sidereal:{value:0}
};

function frontierCampOccasion(tile,pad,weather,date,hour){
 const wet=weather.humidity>=60&&weather.pressure<1011;
 const weekday=date.weekday!=='Sat'&&date.weekday!=='Sun';
 const night=hour<5.8||hour>=19.6;
 const shelter=pad.kind==='tent'||pad.kind==='yurt';
 const draw=tileNoise(tile.i,tile.j,8093);
 if(shelter){
  const seasonal=pad.kind==='yurt'&&tileNoise(tile.i,tile.j,8091)<(date.season==='summer'?.72:.40);
  return {reason:wet&&pad.lee>.32||seasonal?'weather':'rest',
   weight:(draw<.63?.42:0)+(night?.47:0)+(wet?.30:0)};
 }
 if(pad.kind==='wagon'){
  if(night)return null;
  return {reason:'wagon',weight:weekday?.69:.32};
 }
 if(pad.kind==='survey'){
  if(night)return null;
  return {reason:'survey',weight:.35*draw+(weekday?.26:0)};
 }
 if(pad.kind==='birds'){
  if(night||!frontierBirdwatchConditions(pad.x,pad.z))return null;
  const birdsMoving=hour<9||hour>16.7;
  const migration=fieldMigratingBirdsAt(pad.x,pad.z,115);
  return {reason:'birds',weight:.35*draw+(birdsMoving?.36:0)+(date.season==='winter'?-.20:.09)+(migration ? .45 : 0)};
 }
 if(night&&pad.highGround&&weather.humidity<78&&!wet){
  fieldOrbits(record.fieldMinutes,frontierCampOrbit);
  const {solar,lunar}=frontierCampOrbit;
  if(solar.value.y<-.12&&lunar.value.y>.20&&solar.value.dot(lunar.value)<-.50){
   const moonPad={...pad,kind:'moon',focus:{x:pad.x+lunar.value.x*20,z:pad.z+lunar.value.z*20}};
   return {pad:moonPad,reason:'moon',weight:.58};
  }
 }
 return {reason:'walk',weight:.35*draw+(weekday?0:.23)-(night?.38:0)};
}

function frontierBirdwatchConditions(x,z){
 const conditions=wildlifeConditions({kind:'wader'},x,z);
 return conditions.daylight>.42&&conditions.rain<.38&&
  conditions.wind.speed+conditions.wind.gust*.65<11.2&&conditions.activity>.31;
}

function tickFrontierCamps(d,p,dt,step,combat){
 if(d.camp)tickFrontierCamper(d,p,dt);
 if(step<1)d.campTravel=(d.campTravel??0)+step;
 if(d.clock<(d.campCheck??0))return;
 d.campCheck=d.clock+1.9;
 const memory=record.frontierCamps??{};
 for(const [key,tile] of loadedTiles){
  const trace=memory[key];
  if(trace?.trace&&!tile.campTrace)frontierCampStones(tile,trace);
 }
 if(d.camp||combat||d.rest>0||d.pressure>.38||d.pendingListen||d.shelterTraveler||
    d.clock<(d.nextCamp??20)||d.campTravel<72||benchRest||ferry?.passenger)return;
 let winner=null,best=-Infinity;
 const date=fieldDateAt(record.fieldMinutes),hour=record.fieldMinutes/60%24,traces=Object.values(memory);
 for(const [key,tile] of loadedTiles){
  const tileRange=Math.hypot(p.x-tile.i*tileSize,p.z-tile.j*tileSize);
  if(memory[key]||tileRange>128)continue;
  const pads=tile.campPads??=planFrontierCamps(tile);
  for(const pad of pads){
   const range=Math.hypot(p.x-pad.x,p.z-pad.z);
   if(range<32||range>78||!shelterTravelerOffscreen(pad.path[0]))continue;
   if(typeof fieldHostileDistance==='function'&&fieldHostileDistance(pad.x,pad.z)<50)continue;
   if(traces.some(trace=>Math.hypot(trace.x-pad.x,trace.z-pad.z)<125))continue;
   const weather=fieldWeatherAt(pad.x,pad.z,Math.floor(record.fieldMinutes));
   const occasion=frontierCampOccasion(tile,pad,weather,date,hour);
   if(!occasion)continue;
   const score=2-Math.abs(range-53)/30+occasion.weight+tileNoise(tile.i,tile.j,8089)*.26;
   if(score>best&&frontierCampReady(tile,pad)){
    winner={tile,pad:occasion.pad??pad,reason:occasion.reason};best=score;
   }
  }
 }
 if(winner)beginFrontierCamp(d,winner.tile,winner.pad,winner.reason);
}
