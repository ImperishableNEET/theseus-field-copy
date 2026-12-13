'use strict';

const watershedCartWaterLimit=.085;

// Test the change in clearance so actors that overlap after streaming in
// can separate without walking farther into one another.
function fieldActorBoxClear(from,x,z,radius,body,halfWidth,halfLength){
 const p=body.position;
 if(Math.abs(p.x-x)>halfWidth+halfLength+radius||Math.abs(p.z-z)>halfWidth+halfLength+radius)return true;
 const c=Math.cos(body.rotation.y),s=Math.sin(body.rotation.y);
 const gap=(px,pz)=>Math.max(Math.abs((px-p.x)*c-(pz-p.z)*s)-halfWidth,
  Math.abs((px-p.x)*s+(pz-p.z)*c)-halfLength);
 const next=gap(x,z),current=gap(from.x,from.z);
 return next>=radius||next>current||next===current&&current<0&&
  (x-p.x)**2+(z-p.z)**2>(from.x-p.x)**2+(from.z-p.z)**2;
}

function fieldActorCircleClear(from,x,z,radius,p,bodyRadius){
 const gap=(x-p.x)**2+(z-p.z)**2;
 return gap>=(radius+bodyRadius)**2||gap>(from.x-p.x)**2+(from.z-p.z)**2;
}

function fieldActorStepClear(from,x,z,radius,ignore=null,boxClear=fieldActorBoxClear,circleClear=fieldActorCircleClear){
 if(phase!=='desert'||(x===from.x&&z===from.z))return true;
 for(const h of fieldHorses){
  if(h===ignore||h===riding||!h.root.parent||!h.root.visible)continue;
  if(!boxClear(from,x,z,radius,h.root,.41,1.18))return false;
 }
 if(quarrySettlements?.root.parent===world){
  for(const resident of quarrySettlements.residents){
   if(resident===ignore)continue;
   const figure=resident.rig.figure;
   if(figure.visible&&!circleClear(from,x,z,radius,figure.position,.31))return false;
  }
 }
 const traveler=conductor?.throughRoadArrival;
 // A traveler taking optional cover yields this space to everyone else.
 if(traveler&&traveler!==ignore&&!traveler.shelterStop&&traveler.rig.figure.visible&&
    loadedTiles.get(traveler.key)===traveler.tile&&
    !circleClear(from,x,z,radius,traveler.rig.figure.position,.31))return false;
 for(const tile of loadedTiles.values())for(const district of tile.districts??[]){
  if(!district.bank.visible)continue;
  const {cart,resident}=district;
  if(resident&&resident!==ignore&&resident.figure.visible&&
     !circleClear(from,x,z,radius,resident.anchor,.31))return false;
  if(cart&&cart!==ignore&&cart.active&&cart.carriage.visible&&(
     !boxClear(from,x,z,radius,cart.carriage,.60,.66)||
     !circleClear(from,x,z,radius,cart.handler.figure.position,.32)))return false;
 }
 return true;
}

function guestWalkActorStepClear(walk,from,x,z,axis){
 return fieldActorStepClear(from,x,z,.28,null,(start,px,pz,radius,body,width,length)=>{
  const p=body.position,dx=px-p.x,dz=pz-p.z;
  const reach=width+length+radius;
  if(Math.abs(dx)>reach||Math.abs(dz)>reach)return true;
  const c=Math.cos(body.rotation.y),s=Math.sin(body.rotation.y);
  const fromX=start.x-p.x,fromZ=start.z-p.z;
  return walk('actorBox',Math.abs(dx*c-dz*s),Math.abs(dx*s+dz*c),
   Math.abs(fromX*c-fromZ*s),Math.abs(fromX*s+fromZ*c),width,length,radius,
   Math.abs(axis?fromZ:fromX),Math.abs(axis?dz:dx));
 },(start,px,pz,radius,p,bodyRadius)=>{
  const reach=radius+bodyRadius,dx=Math.abs(px-p.x),dz=Math.abs(pz-p.z);
  if(dx>reach||dz>reach)return true;
  return walk('actorCircle',dx/reach,dz/reach,
   Math.abs(axis?start.z-p.z:start.x-p.x)/reach,(axis?dz:dx)/reach);
 });
}

function fieldPlayerStepClear(from,x,z,radius){
 if(!hero?.visible||ferry?.passenger||riding?.jump)return true;
 return riding?fieldActorBoxClear(from,x,z,radius,hero,.43,1.20):
  fieldActorCircleClear(from,x,z,radius,hero.position,.30);
}

function watershedCartPath(network,legs){
 const points=[],ends=[];
 let length=0;
 for(const [id,reverse] of legs){
  const edge=network.edges.find(e=>e.id===id),bends=reverse?edge.bends.slice().reverse():edge.bends;
  for(const p of bends){
   const a=points.at(-1),pace=a?Math.hypot(p.x-a.x,p.z-a.z):0;
   if(a&&pace<.01)continue;
   length+=pace;points.push(p);ends.push(length);
  }
 }
 return {points,ends,length};
}

function watershedCartPoint(path,distance){
 const d=Math.max(0,Math.min(distance,path.length));
 const index=path.ends.findIndex(end=>end>=d&&end>0);
 const a=path.points[index-1],b=path.points[index];
 const start=path.ends[index-1],f=(d-start)/(path.ends[index]-start);
 return {x:a.x+(b.x-a.x)*f,z:a.z+(b.z-a.z)*f};
}

function buildWatershedCart(district){
 const {route,bank}=district,network=watershedRouteNetwork(route);
 const ford=watershedCartPath(network,[['west-ford'],['east-ford',true]]);
 const upper=watershedCartPath(network,[['west-bank'],['headwater-pass'],['east-bank',true]]);
 if(!watershedCartPathClear(upper,false)&&!watershedCartPathClear(ford,false))return;
 const carriage=group(0,0,0,bank),wheels=[];
 const wood=route.plan.style==='timber'?0x785637:0x8b6949;
 box(0,.57,0,.98,.15,1.28,wood,carriage);
 for(const side of [-1,1]){
  box(side*.48,.75,0,.09,.25,1.30,wood,carriage);
  box(side*.30,.73,-.91,.065,.065,.81,wood,carriage).rotation.x=.34;
  const wheel=group(side*.56,.30,0,carriage);
  mesh(geo('watershed cart wheel',()=>new THREE.CylinderGeometry(.30,.30,.092,8)),
   0x544439,0,0,0,wheel).rotation.z=Math.PI*.5;
  for(const turn of [0,Math.PI*.5])box(side*.052,0,0,.028,.44,.071,0x9c8053,wheel).rotation.x=turn;
  wheels.push(wheel);
 }
 box(0,.82,.20,.75,.30,.54,0xa3906f,carriage);
 box(0,.94,.20,.73,.055,.53,0x655c48,carriage);
 box(.21,.80,-.28,.33,.30,.28,0x8a674c,carriage);
 const n=tileNoise(Math.floor(route.site.x),Math.floor(route.site.z),9914);
 const handler=watershedResidentRig(group(0,0,0,bank),Math.floor(n*watershedCoats.length));
 handler.bucket.visible=false;
 for(const arm of handler.arms)arm.rotation.x=-Math.PI*.46;
 carriage.visible=handler.figure.visible=false;
 const span=Math.ceil(upper.length*.75/2.25)+10;
 district.cart={carriage,wheels,handler,paths:{ford,upper},span,offset:n*span,
  slot:null,routeName:null,active:false,rolling:false,progress:0};
}

function watershedFordReading(route,minute){
 const state=streamStateAt(route,minute);
 const ford=watershedRouteNetwork(route).edges.filter(edge=>edge.crossing===true)
  .map(edge=>watershedEdgeCondition(route,edge,'cart',state));
 return {minute,depth:Math.max(...ford.map(edge=>edge.depth)),passable:ford.every(edge=>edge.passable)};
}

function watershedNotice(district,slot,minute){
 const {cart,route}=district;
 const washout=fordWashout(route);
 if(washout&&washout.minute<=minute)return {...watershedFordReading(route,minute),minute:washout.minute,source:'washout'};
 const round=Math.max(0,(slot-1)*cart.span-cart.offset+2);
 const copied=record.fordNotices?.[route.site.id];
 if(copied&&copied.minute>=round&&copied.posted<=minute)return copied;
 return {...watershedFordReading(route,round),source:'ford hand'};
}

function buildWatershedNotice(tile,district){
 const {plan,site}=district.route;
 const side=plan.high;
 const footings=watershedRouteFootings(district.route);
 const board=fordNoticePosition(plan,footings,side,12,3.35);
 const gauge=fordNoticePosition(plan,footings,side,5,-1.9);
 const stamp=group(board.x,sandHeight(board.x,board.z),board.z,district.bank);
 stamp.rotation.y=plan.p.yaw;
 box(0,.62,0,.11,1.24,.12,0x5a483b,stamp);
 box(0,1.01,0,.61,.43,.10,0x6b5540,stamp);
 box(0,1.03,.059,.45,.26,.027,0xc9b083,stamp);
 const red=box(.16,1.03,.082,.12,.26,.035,0x9c4939,stamp);
 const measure=group(gauge.x,sandHeight(gauge.x,gauge.z),gauge.z,district.bank);
 box(0,.29,0,.15,.60,.15,0x594938,measure);
 box(0,.51,0,.19,.035,.19,0xc3b295,measure);
 district.noticeBoard={red};
 const action=(at,label,fn,radius)=>{
  target(at.x,at.z,label,fn,radius);
  (tile.controls??=[]).push(targets.at(-1));
 };
 action(gauge,'E · Read the ford gauge',()=>{
  const reading=watershedFordReading(district.route,record.fieldMinutes);
  district.gaugeNote=reading;
  talkAt('Ford gauge',gauge,fordWashout(district.route)?
   'The gauge still stands. The wheelway on the bank has gone.':
   'The water is '+(reading.passable?'below':'over')+' the cart mark.');
 },1.30);
 action(board,()=>freshFordReading(district)?'E · Post the gauge reading':'E · Read the road board',()=>{
  const note=freshFordReading(district);
  if(note){
   const entries=record.fordNotices??={};
   delete entries[site.id];
   entries[site.id]={...note,posted:record.fieldMinutes,source:'surveyor'};
   const keys=Object.keys(entries);
   if(keys.length>24)delete entries[keys[0]];
   district.gaugeNote=null;
   district.cart.review=true;
   saveBasin();
   tell(note.passable?'You turn the board to FORD.':'You turn the board to UPPER ROAD.',3);
   return;
  }
  const now=record.fieldMinutes,cart=district.cart,slot=Math.floor((now+cart.offset)/cart.span);
  const report=watershedNotice(district,slot,now);
  const date=fieldDateAt(report.minute).label+' · '+fieldClockTime(Math.floor(report.minute));
  const face=report.source==='washout'?'BANK OUT · UPPER ROAD':report.passable?'FORD':'UPPER ROAD';
  talkAt('Road board',board,face+'\n'+date+(report.source==='surveyor'?' · Surveyor':' · Ford hand'));
 },1.55);
}

function fordNoticePosition(plan,footings,side,distance,offset){
 for(const sign of [1,-1])for(const step of [0,1.5,3]){
  const x=side*(distance+step),at=plan.at(x,plan.line(x)+sign*offset);
  if(!footings.some(lot=>{
   const c=Math.cos(lot.yaw),s=Math.sin(lot.yaw),dx=at.x-lot.x,dz=at.z-lot.z;
   return Math.abs(dx*c-dz*s)<lot.width*.5+.85&&Math.abs(dx*s+dz*c)<lot.depth*.5+.85;
  }))return at;
 }
 const x=side*distance;
 return plan.at(x,plan.line(x));
}

function freshFordReading(district){
 const note=district.gaugeNote;
 const age=note?record.fieldMinutes-note.minute:Infinity;
 return age>=0&&age<=12&&!fordWashout(district.route)?note:null;
}

function tickWatershedNotice(district,slot,minute){
 const board=district.noticeBoard;
 if(!board)return;
 const posted=record.fordNotices?.[district.route.site.id]?.posted;
 if(board.slot===slot&&board.posted===posted)return;
 board.slot=slot;board.posted=posted;
 board.red.visible=!watershedNotice(district,slot,minute).passable;
}

function watershedDispatchDebug(p){
 if(phase!=='desert')return '';
 let nearest=null,range=35;
 for(const tile of loadedTiles.values())for(const district of tile.districts??[]){
  const distance=Math.hypot(district.p.x-p.x,district.p.z-p.z);
  if(!district.cart?.notice||distance>=range)continue;
  nearest=district.cart;range=distance;
 }
 if(!nearest)return '';
 const {notice,cause,depth}=nearest;
 const when=fieldClockTime(Math.floor(notice.minute));
 return 'Cart dispatch · '+when+' '+notice.source+' / '+(notice.passable?'ford':'upper road')+
  '\nGauge at dispatch '+depth.toFixed(2)+' · '+({bridge:'timber deck',clear:'old ruts',water:'upper road on depth',report:'upper road on notice',washout:'upper road after the bank washed out',blocked:'upper road after a blockage'}[cause])+
  (nearest.retreat?'\nCart backing out':nearest.blockedFor>.4?'\nCart yielding':nearest.vergeTarget?'\nCart easing around a blockage':'');
}

function dispatchWatershedCart(district,slot,minute){
 const {cart,route}=district,at=slot*cart.span-cart.offset+2;
 const when=Math.min(at,minute),gauge=watershedFordReading(route,when);
 const notice=watershedNotice(district,slot,when);
 const deck=district.bridge;
 const washed=fordWashout(route);
 const bridgePassable=deck&&!deck.failed&&streamSurface(route,route.crossing)<deck.crest-.08;
 const fordOpen=!washed&&(bridgePassable||gauge.passable&&notice.passable)&&watershedCartPathClear(cart.paths.ford);
 const upperOpen=!fordOpen&&watershedCartPathClear(cart.paths.upper);
 const routeName=fordOpen?'ford':'upper';
 const cause=fordOpen?bridgePassable?'bridge':'clear':washed?'washout':gauge.passable&&!notice.passable?'report':'water';
 Object.assign(cart,{slot,depth:gauge.depth,notice,cause,progress:0,verge:0,vergeTarget:0,vergeUntil:0,
  blockedFor:0,retryAt:0,retreat:false,parked:!fordOpen&&!upperOpen,
  routeName,eastbound:slot%2===0,departed:minute>=at});
}
function watershedCartPathClear(path,checkWater=true){
 const count=Math.ceil(path.length/1.25);
 if(!count)return false;
 let last;
 for(let k=0;k<=count;k++){
  const d=path.length*k/count,at=watershedCartPoint(path,d);
  const y=cartGround(at);
  if(last&&Math.abs(y-last.y)>Math.hypot(at.x-last.x,at.z-last.z)*.58+.13)return false;
  if(checkWater){
   const a=watershedCartPoint(path,d-.40),b=watershedCartPoint(path,d+.40);
   const dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz)||1;
   const shoulderX=.52*dz/length,shoulderZ=-.52*dx/length;
   if(Math.max(fieldWaterDepthAt(at.x,at.z),fieldWaterDepthAt(at.x+shoulderX,at.z+shoulderZ),
    fieldWaterDepthAt(at.x-shoulderX,at.z-shoulderZ))>=watershedCartWaterLimit)return false;
  }
  last={...at,y};
 }
 return true;
}

function watershedCartPose(cart,progress,verge=cart.verge){
 const path=cart.paths[cart.routeName],direction=cart.eastbound?1:-1;
 const d=cart.eastbound?progress:path.length-progress,at=watershedCartPoint(path,d);
 const a=watershedCartPoint(path,d-.44),b=watershedCartPoint(path,d+.44);
 const yaw=Math.atan2((b.x-a.x)*direction,(b.z-a.z)*direction);
 if(verge)for(const p of [at,a,b]){
  p.x+=Math.cos(yaw)*verge;p.z-=Math.sin(yaw)*verge;
 }
 return {at,a,b,yaw,direction,handler:{x:at.x-Math.sin(yaw)*1.31,z:at.z-Math.cos(yaw)*1.31}};
}

function watershedCartWater(pose){
 const {at,handler,yaw}=pose,dx=Math.cos(yaw)*.55,dz=-Math.sin(yaw)*.55;
 return Math.max(fieldWaterDepthAt(at.x,at.z),fieldWaterDepthAt(handler.x,handler.z),
  fieldWaterDepthAt(at.x+dx,at.z+dz),fieldWaterDepthAt(at.x-dx,at.z-dz));
}

function watershedCartStepClear(cart,previous,pose){
 const {at,handler,yaw}=pose;
 const sn=Math.sin(yaw)*.53,cs=Math.cos(yaw)*.53;
 const oldX=Math.sin(previous.yaw)*.53,oldZ=Math.cos(previous.yaw)*.53;
 const front={x:previous.at.x+oldX,z:previous.at.z+oldZ};
 const rear={x:previous.at.x-oldX,z:previous.at.z-oldZ};
 const clear=(from,x,z,radius)=>{
  for(const o of obstacles){
   if(o.rockSurface||!bodyContains(o,x,z,radius))continue;
   const clearance=(px,pz)=>Math.max(Math.abs((px-o.x)*o.cos-(pz-o.z)*o.sin)-o.w/2,
    Math.abs((px-o.x)*o.sin+(pz-o.z)*o.cos)-o.d/2);
   if(!bodyContains(o,from.x,from.z,radius)||clearance(x,z)<=clearance(from.x,from.z))return false;
  }
  return fieldActorStepClear(from,x,z,radius,cart)&&fieldPlayerStepClear(from,x,z,radius);
 };
 return clear(front,at.x+sn,at.z+cs,.58)&&clear(rear,at.x-sn,at.z-cs,.58)&&
  clear(previous.handler,handler.x,handler.z,.32);
}

// Sample a short verge maneuver before committing. The main route and its
// crossing permissions still own the trip. Both wheels and the carter must fit.
function watershedCartBypass(cart,path,pose){
 for(const verge of [1.25,-1.25,2.25,-2.25]){
  let previous=pose,clear=true;
  for(let n=1;n<=12;n++){
   const fraction=Math.min(1,n/6);
   const progress=Math.min(path.length,cart.progress+Math.max(0,n-6)*.55);
   const next=watershedCartPose(cart,progress,cart.verge+(verge-cart.verge)*fraction);
   const rise=Math.abs(cartGround(next.at)-cartGround(previous.at));
   if(rise>.28||watershedCartWater(next)>=watershedCartWaterLimit||!watershedCartStepClear(cart,previous,next)){
    clear=false;break;
   }
   previous=next;
  }
  if(clear)return verge;
 }
 return 0;
}

function cartGround({x,z}){
 const ground=sandHeight(x,z),deck=watershedBridgeDeck(x,z);
 return deck===null?ground:Math.max(ground,deck);
}
function watershedCartSound(cart,travel){
 if(audio?.state!=='running'||!soundOn||overlay||document.hidden)return;
 const position=cart.carriage.position,p=hero.position;
 const range=Math.hypot(position.x-p.x,position.z-p.z);
 if(range>=22)return;
 const wheel=Math.floor(travel/(Math.PI*.60));
 if(wheel===Math.floor(cart.progress/(Math.PI*.60)))return;
 const now=audio.currentTime;
 if(now<(cart.nextWheelSound??0))return;
 cart.nextWheelSound=now+.20;
 const acoustics=fieldCartAcoustics(cart,position);
 const gain=.23*(1-blendAt(range,2,22));
 playFieldCartFoley('wheel',now,179+13*cart.pace,gain,acoustics);
 playFieldCartFoley('cartCargo',now+.055,158,gain*.53,acoustics);
}

function tickWatershedCart(district,dt){
 const {cart,bank}=district;
 if(!cart)return;
 if(!bank.visible){
  cart.active=cart.rolling=cart.carriage.visible=cart.handler.figure.visible=false;
  return;
 }
 const minute=record.fieldMinutes,clock=minute+cart.offset,slot=Math.floor(clock/cart.span);
 const reset=!cart.active||minute<cart.minute||minute-cart.minute>2;
 const ended=cart.routeName&&cart.progress>=cart.paths[cart.routeName].length;
 if(reset||cart.parked&&cart.slot!==slot||ended&&cart.slot!==slot&&cart.eastbound!==(slot%2===0)||
    !cart.departed&&(clock-slot*cart.span>=2||cart.review))
  dispatchWatershedCart(district,slot,minute);
 cart.review=false;
 cart.minute=minute;
 tickWatershedNotice(district,slot,minute);
 const path=cart.paths[cart.routeName],speed=cart.routeName==='upper'?2.25:1.76;
 // A newly streamed cart can be part-way through its round. Only reconstruct
 // as far as the current water permits, sampling the wheels and the carter.
 const sinceDeparture=Math.max(0,clock-cart.slot*cart.span-2)/.75;
 let remaining=cart.departed&&!cart.parked?speed*(reset?sinceDeparture:Math.min(dt,sinceDeparture)):0;
 const start=cart.progress;
 let pose=watershedCartPose(cart,start);
 const startPose=pose;
 let obstructed=false;
 while(remaining>0){
  const step=Math.min(remaining,.22),sign=cart.retreat?-1:1;
  const next=Math.max(0,Math.min(path.length,cart.progress+step*sign));
  if(next===cart.progress)break;
  const target=cart.retreat||cart.progress>=cart.vergeUntil?0:cart.vergeTarget;
  const verge=cart.verge+Math.max(-step*.62,Math.min(step*.62,target-cart.verge));
  const nextPose=watershedCartPose(cart,next,verge),depth=watershedCartWater(nextPose);
  if(depth>=watershedCartWaterLimit&&(!cart.retreat||depth>.22&&depth>watershedCartWater(pose)+.002)){
   if(verge!==cart.verge&&!cart.retreat){obstructed=true;break}
   cart.retreat=true;cart.retreatCause='water';
   break;
  }
  if(!reset&&!watershedCartStepClear(cart,pose,nextPose)){obstructed=true;break}
  pose=nextPose;
  cart.progress=next;cart.verge=verge;
  remaining-=step;
 }
 if(cart.progress!==start)cart.blockedFor=0;
 if(!reset&&obstructed&&!cart.retreat){
  cart.blockedFor+=dt;
  if(cart.blockedFor>=.42&&elapsed>=cart.retryAt){
   cart.retryAt=elapsed+.65;
   const verge=watershedCartBypass(cart,path,pose);
   if(verge){
    cart.vergeTarget=verge;cart.vergeUntil=cart.progress+4.5;
   }else if(cart.blockedFor>=2.4){cart.retreat=true;cart.retreatCause='blocked'}
  }
 }
 if(!reset&&!cart.retreat&&cart.vergeTarget&&cart.progress<cart.vergeUntil&&cart.progress===start&&cart.verge!==cart.vergeTarget){
  const verge=cart.verge+Math.max(-dt,Math.min(dt,cart.vergeTarget-cart.verge));
  const beside=watershedCartPose(cart,start,verge);
  if(watershedCartWater(beside)<watershedCartWaterLimit&&watershedCartStepClear(cart,pose,beside)){
   pose=beside;cart.verge=verge;
  }
 }
 if(cart.retreat&&cart.progress===0){
  if(cart.routeName==='ford'&&watershedCartPathClear(cart.paths.upper)){
   cart.routeName='upper';cart.cause=cart.retreatCause;cart.blockedFor=0;
   cart.vergeUntil=cart.vergeTarget=0;pose=watershedCartPose(cart,0);
  }else cart.parked=true;
  cart.retreat=false;
 }
 const {at,a,b,yaw,direction,handler:pull}=pose;
 const y=cartGround(at),grade=(cartGround(b)-cartGround(a))*direction;
 const {carriage,handler}=cart;
 cart.active=true;
 // A cancelled trip waits off the active scene until the next dispatch.
 // In particular, never instantiate the waiting team at a flooded ford mouth.
 carriage.visible=handler.figure.visible=!cart.parked;
 const moved=Math.hypot(pose.at.x-startPose.at.x,pose.at.z-startPose.at.z);
 cart.rolling=!reset&&moved>0&&!cart.retreat;
 cart.pace=cart.rolling?Math.min(speed,moved/dt):0;
 carriage.position.set(at.x,y,at.z);
 if(!reset&&carriage.visible&&cart.progress!==start)watershedCartSound(cart,start);
 carriage.rotation.set(-Math.atan2(grade,Math.hypot(b.x-a.x,b.z-a.z)),yaw,0,'YXZ');
 for(const wheel of cart.wheels)wheel.rotation.x=cart.progress/.30;
 handler.figure.position.set(pull.x,cartGround(pull),pull.z);
 handler.figure.rotation.y=yaw;
 const stride=cart.progress!==start?Math.sin(cart.progress*8)*.34:0;
 handler.legs[0].rotation.x=stride;handler.legs[1].rotation.x=-stride;
}
