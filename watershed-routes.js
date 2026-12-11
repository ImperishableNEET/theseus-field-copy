'use strict';

const spillCrossingDistance=34;

// Routes are built in watershed coordinates. Every consumer sees the same
// junctions and paths regardless of the order that terrain tiles are loaded.
function watershedRouteNetwork(route){
 if(route.network)return route.network;
 const plan=fordPlan(route);
 const marker=(x)=>plan.at(x,plan.line(x));
 const streamSide=side=>side*(route.direction<0?-1:1);
 const bankAt=(d,side,margin=4.7)=>{
  const center=weirPoint(route,d);
  return weirPoint(route,d,streamSide(side)*(center.halfWidth+margin));
 };
 const bankSide=plan.high;
 const head=route.start-6;
 const footings=watershedRouteFootings(route);
 // Neighboring streams can share a valley. Give their spring masonry and
 // road posts the same clearance even before the neighboring tile streams.
 const [,tileX,tileZ]=route.site.id.split('/').map(Number);
 for(let i=tileX-1;i<=tileX+1;i++)for(let j=tileZ-1;j<=tileZ+1;j++){
  if(i===tileX&&j===tileZ)continue;
  const neighbor=weirRoute(remoteSite(i,j));
  if(!neighbor||Math.abs(neighbor.site.x-route.site.x)>65)continue;
  footings.push(...watershedRouteFootings(neighbor));
 }
 const places={
  west:marker(-12), east:marker(12), ford:marker(0),
  westHead:bankAt(head,-1), eastHead:bankAt(head,1),
  spring:bankAt(route.spring,bankSide,2.5),
  weir:bankAt(-2,bankSide,3.4),
  westSpill:bankAt(spillCrossingDistance,-1,1.8),
  eastSpill:bankAt(spillCrossingDistance,1,1.8),
  spill:weirPoint(route,spillCrossingDistance)
 };
 const edges=[];
 function connect(id,from,to,between=[],crossing=false){
  const points=[places[from],...between,places[to]];
  if(!crossing)avoidRouteFootings(points,footings);
  const samples=[points[0]];
  let length=0;
  for(let i=1;i<points.length;i++){
   const a=points[i-1],b=points[i],size=Math.hypot(b.x-a.x,b.z-a.z);
   length+=size;
   if(size<.01)continue;
   const count=Math.ceil(size/2);
   for(let n=1;n<=count;n++){
    const f=n/count;
    samples.push({x:a.x+(b.x-a.x)*f,z:a.z+(b.z-a.z)*f});
   }
  }
  const xs=points.map(p=>p.x),zs=points.map(p=>p.z);
  const bounds=[Math.min(...xs)-2,Math.min(...zs)-2,Math.max(...xs)+2,Math.max(...zs)+2];
  edges.push({id,from,to,points:samples,bends:points,length,crossing,bounds});
 }
 for(const [bank,side] of [['west',-1],['east',1]]){
  connect(bank+'-ford',bank,'ford',[marker(side*8),marker(side*4)],true);
  const between=[];
  // Round the back of the spring works on dry ground. The bank trail
  // stays outside the rocks and sedge marking the source.
  for(let d=route.crossing-5;d>head+2;d-=5)between.push(bankAt(d,side));
  connect(bank+'-bank',bank,bank+'Head',between);
  const lower=[];
  for(let d=route.crossing+5;d<spillCrossingDistance-3;d+=7)
   lower.push(bankAt(d,side,4.1));
  connect(bank+'-lower',bank,bank+'Spill',lower);
 }
 connect('spill-ford','westSpill','eastSpill',[places.spill],'spill');
 const source=weirPoint(route,head);
 connect('headwater-pass','westHead','eastHead',[source]);
 const settled=bankSide<0?'west':'east';
 connect('spring-turnout',settled+'Head','spring',[bankAt(route.spring-5,bankSide)]);
 const towpath=[];
 for(let d=route.crossing+5;d<-4;d+=5)towpath.push(bankAt(d,bankSide,3.8));
 connect('weir-path',settled,'weir',towpath);
 return route.network={places,edges};
}

// Find a short path around any planned house the track would cut through.
function watershedFordMarkers(route){
 const {p,line}=fordPlan(route);
 const hand=tileNoise(Math.floor(route.site.x),Math.floor(route.site.z),1502)<.5?-1:1;
 const tall=hand*(p.halfWidth+2.25),short=-hand*(p.halfWidth+3.95);
 return [
  {x:tall,z:line(tall)+2.75,width:1.1,depth:1.05},
  {x:short,z:line(short)-2.85,width:1.30,depth:1.03},
  ...[-2.2,2.2].map(x=>({x,z:line(x)+1.6,width:.17,depth:.17}))
 ];
}
function watershedRouteFootings(route){
 const plan=fordPlan(route);
 const houses=plan.lots.map(q=>({...q,width:3.6,depth:3}));
 const markers=watershedFordMarkers(route).map(m=>
  ({...plan.at(m.x,m.z),yaw:plan.p.yaw,width:m.width,depth:m.depth}));
 return [...houses,...markers,...watershedSpringFootings(route)];
}
function watershedSpringFootings(route){
 const point=weirPoint(route,route.spring);
 const side=tileNoise(Math.floor(route.site.x),Math.floor(route.site.z),1501)<.5?-1:1;
 const spread=Math.max(3.4,point.halfWidth*.74)*side;
 const c=Math.cos(point.yaw),s=Math.sin(point.yaw);
 return [[spread,-3.8,3.9,3.75,0],[-spread,-4.5,3.8,3.25,-.28*side],[1.28*side,-3.1,3.75,2.1,-.24*side]]
  .map(([x,z,width,depth,angle])=>({x:point.x+x*c+z*s,z:point.z-x*s+z*c,
   width,depth,yaw:point.yaw+angle}));
}
function avoidRouteFootings(points,lots){
 for(const lot of lots){
  const c=Math.cos(lot.yaw),s=Math.sin(lot.yaw);
  const local=p=>({x:(p.x-lot.x)*c-(p.z-lot.z)*s,z:(p.x-lot.x)*s+(p.z-lot.z)*c});
  const world=p=>({x:lot.x+p.x*c+p.z*s,z:lot.z-p.x*s+p.z*c});
  const halfX=lot.width/2+.56,halfZ=lot.depth/2+.56;
  const x=halfX+.20,z=halfZ+.20;
  const corners=[{x:-x,z:-z},{x,z:-z},{x,z},{x:-x,z}];
  function clear(a,b){
   let enter=0,exit=1;
   for(const [axis,half] of [['x',halfX],['z',halfZ]]){
    const stride=b[axis]-a[axis];
    if(Math.abs(stride)<1e-6){
     if(Math.abs(a[axis])>=half)return true;
     continue;
    }
    const lo=(-half-a[axis])/stride,hi=(half-a[axis])/stride;
    enter=Math.max(enter,Math.min(lo,hi));
    exit=Math.min(exit,Math.max(lo,hi));
    if(enter>exit)return true;
   }
   return false;
  }
  // Drop interior bends. Junctions and endpoints are placed separately.
  for(let i=points.length-2;i>0;i--){
   const q=local(points[i]);
   if(Math.abs(q.x)<halfX&&Math.abs(q.z)<halfZ)points.splice(i,1);
  }
  for(let i=1;i<points.length;i++){
   const a=local(points[i-1]),b=local(points[i]);
   if(clear(a,b))continue;
   let path=null,length=Infinity;
   for(const first of corners)for(const last of corners){
    if(!clear(a,first)||!clear(first,last)||!clear(last,b))continue;
    const cost=Math.hypot(a.x-first.x,a.z-first.z)+Math.hypot(first.x-last.x,first.z-last.z)+
     Math.hypot(last.x-b.x,last.z-b.z);
    if(cost<length){path=first===last?[first]:[first,last];length=cost}
   }
   if(path){points.splice(i,0,...path.map(world));i+=path.length}
  }
 }
}

// Cost is expressed in walking paces. Carts and cautious travellers turn
// back sooner than a surveyor on foot. Foot trails still show on the chart.
function watershedEdgeCondition(route,edge,agent='foot',state){
 const cart=agent==='cart';
 if(cart&&edge.crossing==='spill')return {passable:false,depth:0,cost:Infinity};
 if(!edge.crossing)return {passable:!cart||watershedCartRoad(edge.id),depth:0,cost:edge.length};
 let depth=0;
 for(const point of edge.points){
  const d=(point.z-route.site.z)*route.direction;
  const surface=state?route.level-route.fall*d+stageFrom(route,d,state):streamSurface(route,d);
  depth=Math.max(depth,surface-sandHeight(point.x,point.z));
 }
 const limit=edge.crossing==='spill'?.06:cart?.18:agent==='foot'?.34:.20;
 return {passable:depth<limit,depth,cost:edge.length*(1+depth*3)};
}
function watershedCartRoad(id){
 return id==='west-bank'||id==='headwater-pass'||id==='east-bank';
}

function buildWatershedTrails(t,district){
 const {route,bank}=district;
 const shade=watershedMasonry[groundBiome(district.p.x,district.p.z)].rut;
 const network=watershedRouteNetwork(route);
 // The original wheel ruts remain the visual landmark at the ford.
 for(const edge of network.edges){
  if(edge.crossing===true)continue;
  if(edge.crossing==='spill'){
   for(const q of edge.points){
    const y=sandHeight(q.x,q.z);
    rock(q.x,y-.035,q.z,.76,.29,.61,0x9d9885,bank);
   }
   continue;
  }
  const path=edge.bends.map(p=>[p.x,p.z]);
  const cartRoad=watershedCartRoad(edge.id);
  quarryStrip(bank,path,0,cartRoad?1.82:.86,shade);
  if(cartRoad)for(const shoulder of [-.43,.43]){
   const rut=quarryStrip(bank,path,shoulder,.14,shade-0x0b0a08);
   rut.position.y=.012;
  }
 }
 // Short stone stacks distinguish junctions from stray game trails.
 for(const key of ['west','east','westHead','eastHead']){
  const p=network.places[key];
  const side=key.startsWith('west')?-1:1;
  const x=p.x+side*1.22,z=p.z+.65;
  const y=sandHeight(x,z);
  rock(x,y+.18,z,.51,.36,.46,shade,bank);
  rock(x+.13,y+.45,z-.09,.28,.24,.25,0xbaad92,bank);
 }
}
