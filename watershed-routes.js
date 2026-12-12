'use strict';

const spillCrossingDistance=34;
const bridgeDeckHalfWidth=1.20;

function fordWashout(route){
 return record.fordWashouts?.[route.site.id]??null;
}

function fordWashoutCut(cut,x,z){
 if(!cut)return 0;
 const dx=x-cut.x,dz=z-cut.z;
 if(Math.abs(dx)>8||Math.abs(dz)>8)return 0;
 const u=(dx*cut.c-dz*cut.s)/cut.width;
 const v=(dx*cut.s+dz*cut.c)/cut.length;
 const shape=u*u+(v-.27*u)**2;
 return cut.depth*(1-blendAt(shape,.16,1));
}

function planFordWashout(tile,district){
 const {route,p,cart}=district,plan=route.plan;
 if(!watershedCartPathClear(cart.paths.upper,false))return null;
 const [,i,j]=route.site.id.split('/').map(Number);
 const upper=cart.paths.upper,checks=Math.ceil(upper.length);
 for(const side of [-plan.high,plan.high])for(const spill of [1.1,2.1]){
  const u=side*Math.max(7.1,p.halfWidth+2.25);
  const center=plan.at(u,plan.line(u)+spill);
  const {x,z}=center;
  if(Math.abs(x-tile.i*tileSize)>tileSize/2-9||Math.abs(z-tile.j*tileSize)>tileSize/2-9)continue;
  const cut={x,z,i:tile.i,j:tile.j,c:Math.cos(p.yaw),s:Math.sin(p.yaw),width:4.6,
   length:4.6,depth:1.15+tileNoise(i,j,58371)*.40};
  if(plan.lots.some(lot=>Math.hypot(lot.x-x,lot.z-z)<6.4))continue;
  let detourClear=true;
  for(let n=0;n<=checks&&detourClear;n++){
   const at=watershedCartPoint(upper,n*upper.length/checks);
   for(const dx of [-.8,0,.8])for(const dz of [-.8,0,.8])
    if(fordWashoutCut(cut,at.x+dx,at.z+dz)>.035)detourClear=false;
  }
  if(!detourClear)continue;
  const before=sandHeight(x,z),flow=(z-route.site.z)*route.direction;
  // Choose a bank low enough for a spate to reach it.
  if(before>weirLevelAt(route,flow)+.78||before<weirLevelAt(route,flow)-.05)continue;
  const eastWest=Math.abs(x-p.x)>=Math.abs(z-p.z);
  return {...cut,before,bank:eastWest?(x<p.x?'West':'East'):(z<p.z?'North':'South')};
 }
 return null;
}

function watchFordWashouts(p){
 const watches=record.fordWashWatch??={};
 let changed=false;
 for(const cut of Object.values(watches)){
  const distance=Math.hypot(p.x-cut.x,p.z-cut.z);
  if(cut.away===undefined&&distance>100){cut.away=record.fieldMinutes;changed=true}
  else if(cut.away!==undefined&&distance<35){delete cut.away;changed=true}
 }
 for(const tile of loadedTiles.values())for(const district of tile.districts??[]){
  const id=district.route.site.id;
  if(!district.cart||district.washoutChecked||watches[id]||record.fordWashouts?.[id]||
     Math.hypot(p.x-district.p.x,p.z-district.p.z)>34)continue;
  district.washoutChecked=true;
  const cut=planFordWashout(tile,district);
  if(!cut)continue;
  watches[id]=cut;
  const keys=Object.keys(watches);
  if(keys.length>24)delete watches[keys[0]];
  changed=true;
 }
 if(changed)saveBasin();
}

function resolveFordWashouts(i,j){
 const now=record.fieldMinutes;
 for(const [id,cut] of Object.entries(record.fordWashWatch??{})){
  if(cut.away===undefined||now-cut.away<32||Math.abs(cut.i-i)>2||Math.abs(cut.j-j)>2||
     loadedTiles.has(cut.i+','+cut.j))continue;
  const [,a,b]=id.split('/').map(Number),route=weirRoute(remoteSite(a,b));
  if(!route||!fordPlan(route).worked)continue;
  // Resolve a missed spate before the scar's tile is rebuilt from the save.
  const lo=Math.max(cut.away+30,now-32*1440);
  const watched=record.fieldReturns?.entries?.['cart-watch/'+id];
  const remembered=['away','set'].includes(watched?.state);
  const chance=remembered?.27:.16;
  for(let day=Math.floor(lo/1440);day<=Math.floor(now/1440);day++){
   if(tileNoise(a,b,58491+day)>=chance)continue;
   const start=Math.ceil(Math.max(lo,day*1440)/24)*24;
   for(let minute=start;minute<=now&&minute<(day+1)*1440;minute+=24){
    const d=route.crossing;
    if(stageFrom(route,d,streamStateAt(route,minute))<.28||
       stageFrom(route,d,streamStateAt(route,minute-12))<.21)continue;
    (record.fordWashouts??={})[id]={...cut,minute};
    delete record.fordWashWatch[id];
    if(remembered)traceFieldReturn('cart-watch/'+id,watched,
     'A spate stripped the crossing bank while you were away','The cart takes the upper road');
    saveBasin();
    break;
   }
   if(record.fordWashouts?.[id])break;
  }
 }
}

function buildWatershedBridge(tile,district){
 const {route,bank}=district,{plan,site}=route;
 if(tileNoise(tile.i,tile.j,58211)>.47)return;
 const span=Math.max(7.8,district.p.halfWidth+2.5);
 const point=u=>plan.at(u,plan.line(u));
 const left=point(-span),right=point(span);
 if([left,right].some(p=>Math.abs(p.x-tile.i*tileSize)>tileSize/2-4||
    Math.abs(p.z-tile.j*tileSize)>tileSize/2-4))return;
 const baseLeft=sandHeight(left.x,left.z)+.09,baseRight=sandHeight(right.x,right.z)+.09;
 const crest=Math.max(district.p.y+.65,baseLeft,baseRight);
 if(crest-Math.min(baseLeft,baseRight)>2.35||
    [left,right].some(p=>streamDepth(p.x,p.z)>.12))return;
 const width=bridgeDeckHalfWidth,saved=record.fordBridges?.[site.id];
 const deck=group(0,0,0,bank),fixed=group(0,0,0,deck),loose=group(0,0,0,deck),wreck=group(0,0,0,deck);
 const weak=tileNoise(tile.i,tile.j,58212)>.42;
 const top=u=>{
  const t=blendAt(span-Math.abs(u),0,2.8);
  return THREE.MathUtils.lerp(u<0?baseLeft:baseRight,crest,t);
 };
 const count=Math.ceil(span*2/1.08),step=span*2/count;
 let gap=0;
 const boards=[0x7d6650,0x735841,0x84694b,0x665442],rails=0x635041;
 for(let k=0;k<count;k++){
  const u=-span+(k+.5)*step,p=point(u),q=point(u+.35);
  const yaw=Math.atan2(q.x-p.x,q.z-p.z),y=top(u),missing=Math.abs(u)<2.25;
  if(missing)gap=Math.max(gap,Math.abs(u)+step/2);
  const parent=missing?loose:fixed;
  const plank=box(p.x,y-.095,p.z,width*2,.19,step*.99,boards[k%boards.length],parent);
  plank.rotation.y=yaw;
  if(missing&&k%2===0){
   const remnant=box(p.x+.24,y-.53,p.z,width*1.37,.17,step*.95,boards[k%boards.length],wreck);
   remnant.rotation.set(.56,yaw+k*.18,.37);
  }
 }
 for(const u of [-span+1.1,-span*.45,span*.45,span-1.1]){
  const p=point(u),q=point(u+.4),yaw=Math.atan2(q.x-p.x,q.z-p.z);
  for(const side of [-1,1]){
   const x=p.x+Math.cos(yaw)*side*1.07,z=p.z-Math.sin(yaw)*side*1.07;
   const y=top(u),ground=sandHeight(x,z),leg=Math.max(.65,y-ground+.28);
   box(x,y+.39-leg/2,z,.20,leg+.48,.20,rails,fixed);
  }
 }
 const bridge=district.bridge={site,top,span,crest,width,weak,loose,wreck,gap,
  failed:Boolean(saved?.failed),next:0};
 poseWatershedBridge(bridge);
}

function poseWatershedBridge(bridge){
 bridge.loose.visible=!bridge.failed;
 bridge.wreck.visible=bridge.failed;
}

function watershedBridgeDeck(x,z){
 const tile=loadedTiles.get(Math.floor(x/tileSize+.5)+','+Math.floor(z/tileSize+.5));
 for(const district of tile?.districts??[]){
  const {bridge,route}=district;
  if(!bridge||Math.abs(x-district.p.x)>bridge.span+5||Math.abs(z-district.p.z)>bridge.span+5)continue;
  const u=route.plan.along(x,z);
  if(Math.abs(u)>=bridge.span||bridge.failed&&Math.abs(u)<bridge.gap||
     Math.abs(route.plan.offset(x,z,u))>=bridge.width)continue;
  return bridge.top(u);
 }
 return null;
}

function tickWatershedBridge(district,p){
 const {bridge,route,cart,resident}=district;
 if(!bridge||bridge.failed||elapsed<bridge.next)return;
 bridge.next=elapsed+1;
 const range=Math.hypot(p.x-district.p.x,p.z-district.p.z);
 if(range<66||range<150&&!behindCamera(district.p.x,district.p.z))return;
 for(const actor of [cart?.active?cart.carriage.position:null,resident?.anchor]){
  if(actor&&Math.hypot(actor.x-district.p.x,actor.z-district.p.z)<bridge.span+2)return;
 }
 const day=Math.floor(record.fieldMinutes/1440),id=bridge.site.id;
 const rain=districtWetness(bridge.site.x,bridge.site.z);
 const stage=streamSurface(route,route.crossing);
 if(stage<Math.min(bridge.crest-.36,district.p.y+.25)||rain<.30)return;
 const memory=record.fieldReturns?.entries?.['wheel-ruts/'+id];
 const director=conductor&&!winterTrainer.directorPaused&&conductor.clock>=conductor.quiet&&
  conductor.rest<=0&&['away','set'].includes(memory?.state);
 // A remembered crossing can receive a deferred change when the river is
 // already high. The same timber can fail through weather alone.
 const chance=(bridge.weak?.24:.09)+(director?.18:0);
 if(tileNoise(Math.floor(bridge.site.x),Math.floor(bridge.site.z),58300+day)>=chance)return;
 bridge.failed=true;
 const conditions=record.fordBridges??={};
 conditions[id]={failed:true,day,cause:director?'remembered spate':'spate'};
 poseWatershedBridge(bridge);
 if(director){
  conductor.quiet=conductor.clock+42;
  traceFieldReturn('wheel-ruts/'+id,memory,'Water rose against the bridge supports after the surveyor left','The middle boards have gone downstream');
 }
 saveBasin();
}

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
 /** @param {string} id @param {string} from @param {string} to @param {FieldMotion[]} [between] @param {boolean | 'spill'} [crossing] */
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
 for(const [bank,side] of /** @type {[string, number][]} */ ([['west',-1],['east',1]])){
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
   for(const [axis,half] of /** @type {['x' | 'z', number][]} */ ([['x',halfX],['z',halfZ]])){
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
 const limit=edge.crossing==='spill'?.23:cart?watershedCartWaterLimit:agent==='foot'?.34:.20;
 return {passable:depth<limit&&!(cart&&fordWashout(route)),depth,cost:edge.length*(1+depth*3)};
}
function watershedCartRoad(id){
 return id==='west-bank'||id==='headwater-pass'||id==='east-bank';
}

function buildWatershedTrails(t,district){
 const {route,bank}=district;
 const shade=(watershedMasonry[groundBiome(district.p.x,district.p.z)]??watershedMasonry.sand).rut;
 const network=watershedRouteNetwork(route);
 // The original wheel ruts remain the visual landmark at the ford.
 for(const edge of network.edges){
  if(edge.crossing===true)continue;
  if(edge.crossing==='spill'){
   for(const q of edge.points){
    const y=sandHeight(q.x,q.z);
    rock(q.x,y+.025,q.z,.71,.31,.56,0x9d9885,bank);
   }
   continue;
  }
  if(!route.plan.worked&&edge.id!=='weir-path')continue;
  const path=edge.bends.map(p=>[p.x,p.z]);
  const cartRoad=watershedCartRoad(edge.id);
  const tread=new THREE.Color(shade).multiplyScalar(cartRoad?.62:.70);
  quarryStrip(bank,path,0,cartRoad?1.55:.53,tread,cartRoad?.52:.73);
  if(cartRoad)for(const shoulder of [-.43,.43]){
   const rut=quarryStrip(bank,path,shoulder,.14,tread.clone().multiplyScalar(.74),.52);
   rut.position.y=.012;
  }
 }
 if(!route.plan.worked)return;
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
