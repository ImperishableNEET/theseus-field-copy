'use strict';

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
  slot:null,routeName:null,active:false,rolling:false};
}

function watershedFordReading(route,minute){
 const state=streamStateAt(route,minute);
 const ford=watershedRouteNetwork(route).edges.filter(edge=>edge.crossing===true)
  .map(edge=>watershedEdgeCondition(route,edge,'cart',state));
 return {minute,depth:Math.max(...ford.map(edge=>edge.depth)),passable:ford.every(edge=>edge.passable)};
}

function watershedNotice(district,slot,minute){
 const {cart,route}=district;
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
  talkAt('Ford gauge',gauge,'The water is '+(reading.passable?'below':'over')+' the cart mark.');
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
  const face=report.passable?'FORD':'UPPER ROAD';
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
 return age>=0&&age<=12?note:null;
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
  if(!district.cart.notice||distance>=range)continue;
  nearest=district.cart;range=distance;
 }
 if(!nearest)return '';
 const {notice,cause,depth}=nearest;
 const when=fieldClockTime(Math.floor(notice.minute));
 return 'Cart dispatch · '+when+' '+notice.source+' / '+(notice.passable?'ford':'upper road')+
  '\nGauge at dispatch '+depth.toFixed(2)+' · '+({clear:'old ruts',water:'upper road on depth',report:'upper road on notice'}[cause]);
}

function dispatchWatershedCart(district,slot,minute){
 const {cart,route}=district,at=slot*cart.span-cart.offset+2;
 const when=Math.min(at,minute),gauge=watershedFordReading(route,when);
 const notice=watershedNotice(district,slot,when);
 const cause=gauge.passable?(notice.passable?'clear':'report'):'water';
 Object.assign(cart,{slot,depth:gauge.depth,notice,cause,
  routeName:cause==='clear'?'ford':'upper',eastbound:slot%2===0,departed:minute>=at});
}

function tickWatershedCart(district){
 const {cart,bank}=district;
 if(!cart)return;
 if(!bank.visible){
  cart.active=cart.rolling=cart.carriage.visible=cart.handler.figure.visible=false;
  return;
 }
 const minute=record.fieldMinutes,clock=minute+cart.offset,slot=Math.floor(clock/cart.span);
 if(!cart.active||cart.slot!==slot||!cart.departed&&(clock-slot*cart.span>=2||cart.review))
  dispatchWatershedCart(district,slot,minute);
 cart.review=false;
 tickWatershedNotice(district,slot,minute);
 cart.active=cart.carriage.visible=cart.handler.figure.visible=true;
 const path=cart.paths[cart.routeName],speed=cart.routeName==='upper'?2.25:1.76;
 const travelled=(clock-slot*cart.span-2)*speed/.75;
 const progress=Math.max(0,Math.min(path.length,travelled));
 const d=cart.eastbound?progress:path.length-progress,at=watershedCartPoint(path,d);
 const ahead=watershedCartPoint(path,d-.44),behind=watershedCartPoint(path,d+.44);
 const direction=cart.eastbound?1:-1;
 const yaw=Math.atan2((behind.x-ahead.x)*direction,(behind.z-ahead.z)*direction);
 const y=sandHeight(at.x,at.z),grade=(sandHeight(behind.x,behind.z)-sandHeight(ahead.x,ahead.z))*direction;
 const {carriage,handler}=cart;
 cart.rolling=travelled>0&&travelled<path.length;
 cart.pace=cart.rolling?speed:0;
 carriage.position.set(at.x,y,at.z);
 carriage.rotation.set(-Math.atan2(grade,Math.hypot(behind.x-ahead.x,behind.z-ahead.z)),yaw,0,'YXZ');
 for(const wheel of cart.wheels)wheel.rotation.x=progress/.30;
 const x=at.x-Math.sin(yaw)*1.31,z=at.z-Math.cos(yaw)*1.31;
 handler.figure.position.set(x,sandHeight(x,z),z);
 handler.figure.rotation.y=yaw;
 const stride=cart.rolling?Math.sin(progress*8)*.34:0;
 handler.legs[0].rotation.x=stride;handler.legs[1].rotation.x=-stride;
}
