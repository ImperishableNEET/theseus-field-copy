'use strict';

const fieldReturnRules={
 cart:{memory:'Waited beside the rails while a cart passed',expression:'A passenger waits at the old refuge'},
 fordCart:{memory:'Waited and watched a cart at the crossing',expression:''},
 ford:{memory:'Crossed the old wheel ruts from bank to bank',expression:'A traveler has made a waiting place on the far bank'},
 shelter:{memory:'Rested here and went into the annex',expression:'Someone has come into the waiting room'}
};
const quarryReturnId='quarry/refuge';

function fieldReturnBank(){
 return record.fieldReturns??={entries:{},serial:0};
}

function noteFieldReturn(id,kind,anchor,placement){
 const bank=fieldReturnBank();
 if(bank.entries[id])return;
 const entries=Object.entries(bank.entries);
 if(entries.filter(([,e])=>e.state==='set').length>=48)return;
 const pending=entries.filter(([,e])=>e.state!=='set');
 if(pending.length>=16)delete bank.entries[pending[0][0]];
 const entry=bank.entries[id]={kind,x:anchor.x,z:anchor.z,placement,state:'seen',order:++bank.serial};
 traceFieldReturn(id,entry,'Retained · waiting for a departure');
 saveBasin();
}

function traceFieldReturn(id,entry,reason,expression=''){
 const d=conductor;
 if(!d)return;
 d.fieldReturnLast={id,memory:fieldReturnMemory(entry),reason,expression};
 d.trace.push({time:Math.round(d.clock),beat:d.beat,pressure:+d.pressure.toFixed(2),
  act:id+' · '+d.fieldReturnLast.memory+' · '+reason+(expression?' · '+expression:'')});
 if(d.trace.length>32)d.trace.shift();
}

function fieldReturnMemory(entry){
 const memory=fieldReturnRules[entry.kind].memory;
 if(entry.kind!=='fordCart')return memory;
 const watch=entry.placement;
 return memory+' · '+(watch.routeName==='ford'?'old ruts':'upper road')+(watch.eastbound?' eastbound':' westbound');
}

const fordCartSight=new THREE.Vector3();
function fieldWatchedCart(p){
 const i=Math.floor(p.x/tileSize+.5),j=Math.floor(p.z/tileSize+.5);
 let nearest=null;
 for(let x=i-1;x<=i+1;x++)for(let z=j-1;z<=j+1;z++){
  for(const district of loadedTiles.get(x+','+z)?.districts??[]){
   const {cart}=district;
   if(!cart?.rolling||!cart.active)continue;
   const at=cart.carriage.position,range=Math.hypot(p.x-at.x,p.z-at.z);
   if(range<2||range>(nearest?.range??19))continue;
   fordCartSight.set(at.x,at.y+.85,at.z).project(camera);
   if(fordCartSight.z<0||fordCartSight.z>1||Math.abs(fordCartSight.x)>.76||Math.abs(fordCartSight.y)>.88)continue;
   nearest={district,cart,range,id:'cart-watch/'+district.route.site.id};
  }
 }
 return nearest;
}

function tickFordCartWatch(d,p,dt,step,combat){
 const sight=step>.018||guarding()||combat||yardTalk||ferry?.passenger?null:fieldWatchedCart(p);
 if(!sight){d.fordCartWatch=null;return}
 const {cart,district,id}=sight;
 if(d.fordCartWatch?.id!==id||d.fordCartWatch.slot!==cart.slot)d.fordCartWatch={id,slot:cart.slot,seconds:0};
 const watch=d.fordCartWatch;
 watch.seconds+=dt;
 if(watch.seconds<1.15)return;
 const bank=fieldReturnBank(),entry=bank.entries[id];
 if(!entry){
  noteFieldReturn(id,'fordCart',district.p,{routeName:cart.routeName,eastbound:cart.eastbound,slot:cart.slot,depth:cart.depth});
  return;
 }
 if(entry.state!=='away'||entry.placement.slot===cart.slot||entry.placement.routeName===cart.routeName)return;
 entry.state='set';
 entry.placement.returnRoute=cart.routeName;
 entry.placement.returnCause=cart.cause;
 entry.order=++bank.serial;
 const reason=cart.cause==='report'?'The old high-water notice sent the cart uphill':
  cart.cause==='washout'?'The spate cut away the old wheelway':
  cart.routeName==='upper'?'Water rose above the cart’s wading depth':'Water fell below the cart’s wading depth';
 traceFieldReturn(id,entry,reason+' · '+entry.placement.depth.toFixed(2)+' → '+cart.depth.toFixed(2)+' paces',
  cart.routeName==='upper'?'Recognized the same cart on the upper road':'Recognized the same cart in the old ruts');
 saveBasin();
}

function tickFieldReturns(d,p,dt,step,combat){
 tickFordCartWatch(d,p,dt,step,combat);
 const q=quarryWorks,refuge=quarryRailPoint(24.5,-4.95);
 const refugeRange=Math.hypot(p.x-refuge.x,p.z-refuge.z);
 if(refugeRange>28)d.quarryJourneyVisit=false;
 if(!d.quarryJourneyVisit){
  const near=refugeRange<2.1;
  if(!near||step>.025||guarding()||combat)d.cartWait=0;
  else d.cartWait=(d.cartWait??0)+dt;
  if(d.cartWait>=.45&&q?.rolling){
   const index=q.carts.findIndex(c=>Math.hypot(p.x-c.cart.position.x,p.z-c.cart.position.z)<7);
   if(index>=0){
    d.quarryJourneyVisit=true;
    noteFieldReturn(quarryReturnId,'cart',refuge,{uphill:(index?-q.up:q.up)>0});
    rememberQuarryJourney();
   }
  }
 }
 d.fieldReturnCheck=(d.fieldReturnCheck??0)-dt;
 if(d.fieldReturnCheck>0)return;
 d.fieldReturnCheck=.5;
 const bank=fieldReturnBank();
 let changed=false;
 for(const [id,entry] of Object.entries(bank.entries)){
  if(entry.state==='set')continue;
  const distance=Math.hypot(p.x-entry.x,p.z-entry.z);
  if(entry.state==='seen'){
   if(distance<48||step<.002)continue;
   entry.state='away';changed=true;
   traceFieldReturn(id,entry,entry.kind==='fordCart'?'Left the crossing · retaining the route watched':
    'Left the area · waiting for a quiet moment off camera');
  }
  if(entry.kind==='fordCart')continue;
  if(distance<54||!behindCamera(entry.x,entry.z)&&distance<155)continue;
  if(combat||d.rest>0||d.clock<d.quiet||d.pendingListen||d.clock<d.listenUntil){
   if(d.fieldReturnLast?.id!==id||d.fieldReturnLast.reason!=='Deferred · director is busy'){
    traceFieldReturn(id,entry,'Deferred · director is busy');
   }
   continue;
  }
  if(entry.kind!=='shelter'&&!entry.placement){
   if(d.fieldReturnLast?.id!==id||d.fieldReturnLast.reason!=='Stayed quiet · no safe bank for a stop'){
    traceFieldReturn(id,entry,'Stayed quiet · no safe bank for a stop');
   }
   continue;
  }
  if(Object.values(bank.entries).filter(e=>e.state==='set').length>=48)continue;
  entry.state='set';entry.order=++bank.serial;changed=true;
  d.quiet=d.clock+38;
  traceFieldReturn(id,entry,'Matched a departure and changed the place while off camera',fieldReturnRules[entry.kind].expression);
  if(entry.kind==='cart')syncQuarryReturn(q);
  if(entry.kind==='ford')for(const tile of loadedTiles.values())for(const district of tile.districts??[]){
   if(fieldFordReturnId(district)===id)syncFordReturn(tile,district);
  }
  break;
 }
 if(changed)saveBasin();
}

function fieldFordReturnId(district){
 return 'wheel-ruts/'+district.route.site.id;
}

function rememberFordReturn(tile,district,bankSide,stage){
 const id=fieldFordReturnId(district);
 if(fieldReturnBank().entries[id])return;
 const plan=district.route.plan;
 let placement;
 for(const sign of [-1,1]){
  for(const distance of [10,13,16]){
   const u=bankSide*distance,at=plan.at(u,plan.line(u)+sign*3.45);
   if(Math.floor(at.x/tileSize+.5)!==tile.i||Math.floor(at.z/tileSize+.5)!==tile.j)continue;
   if(![0,.65,-.65].every(dx=>[0,.65,-.65].every(dz=>
    canWalk(at.x+dx,at.z+dz)&&streamDepth(at.x+dx,at.z+dz)<.06&&
    Math.abs(sandHeight(at.x+dx,at.z+dz)-sandHeight(at.x,at.z))<.48)))continue;
   placement={...at,yaw:Math.atan2(district.p.x-at.x,district.p.z-at.z),bankSide,highWater:stage>.09};
   break;
  }
  if(placement)break;
 }
 noteFieldReturn(id,'ford',district.p,placement);
}

function dressReturnStop(parent,at,yaw,variant){
 const stop=group(at.x,sandHeight(at.x,at.z),at.z,parent);
 stop.rotation.y=yaw;
 const person=group(-.19,.075,.14,stop);
 watershedResidentRig(person,variant).bucket.visible=false;
 // Packed belongings sit on a narrow, raised dry edge beside the existing route.
 box(.23,.038,.06,1.32,.09,.78,0x7c6b56,stop);
 box(.62,.25,.025,.40,.34,.31,0x55483f,stop);
 box(.62,.25,.193,.045,.33,.035,0xb9a071,stop);
 box(.61,.46,.10,.42,.13,.26,0x6c7769,stop);
 box(-.78,.53,-.04,.095,1.05,.095,0x65513b,stop);
 box(-.78,1.02,-.04,.19,.21,.20,0xdaae64,stop);
 box(-.78,1.16,-.04,.24,.07,.24,0x57483a,stop);
}

function syncQuarryReturn(q){
 const entry=fieldReturnBank().entries[quarryReturnId];
 if(!q||q.returnStop||entry?.state!=='set')return;
 q.returnStop=true;
 const at=quarryRailPoint(24.9,-5.72);
 const watched=quarryRailPoint(entry.placement.uphill?34:15,-1.3);
 const yaw=Math.atan2(watched.x-at.x,watched.z-at.z);
 dressReturnStop(q.root,at,yaw,1);
 target(at.x,at.z,'E · Speak to the passenger',()=>talkAt('Passenger',at,
  'I wait for the empty tub. The full one throws grit.',
  'Going back to the yard? Take the two old sleepers across the race. You can follow the wheel ruts from there.'),1.6);
}

function syncFordReturn(tile,district){
 const entry=fieldReturnBank().entries[fieldFordReturnId(district)];
 if(district.returnStop||entry?.state!=='set'||!entry.placement)return;
 district.returnStop=true;
 const at=entry.placement;
 dressReturnStop(tile.root,at,at.yaw,Math.floor(tileNoise(tile.i,tile.j,1822)*4));
 const network=watershedRouteNetwork(district.route);
 const bank=at.bankSide<0?'west':'east';
 const branch=network.edges.find(e=>e.id===bank+'-bank');
 // The poles pick out the dry approach at the junction. The headwater path
 // itself is the existing walkable trail, including its own stream crossing.
 for(const index of [2,4,6]){
  const p=branch?.points[index];if(!p)continue;
  if(Math.floor(p.x/tileSize+.5)!==tile.i||Math.floor(p.z/tileSize+.5)!==tile.j)continue;
  const y=sandHeight(p.x,p.z);
  box(p.x,y+.33,p.z,.077,.69,.077,0x776047,tile.root);
  box(p.x,y+.57,p.z,.19,.18,.13,0xc4b58b,tile.root);
 }
 target(at.x,at.z,'E · Speak to the traveler',()=>talkAt('Traveler',at,
  at.highWater?'You took the wet way. I watched from here.':'You can lose those wheel ruts when the water comes up.',
  'My pegs go upstream. Follow the bank to the head of the stream and you can cross there dry.'),1.6);
 (tile.controls??=[]).push(targets.at(-1));
}

function fieldReturnDebug(d){
 const latest=d.fieldReturnLast;
 if(latest)return [latest.id,latest.memory,latest.reason,latest.expression].filter(Boolean);
 const entries=Object.entries(fieldReturnBank().entries);
 const last=entries.sort((a,b)=>b[1].order-a[1].order)[0];
 if(!last)return [];
 const [id,entry]=last,rule=fieldReturnRules[entry.kind];
 if(entry.kind==='fordCart')return [id,fieldReturnMemory(entry),entry.placement.returnRoute?
  'Matched the return sighting · '+(entry.placement.returnCause==='report'?'upper road on the old notice':
   entry.placement.returnCause==='washout'?'upper road after the bank washed out':
   entry.placement.returnRoute==='upper'?'upper road after high water':'old ruts after water fell'):
  'Retained until a different route is seen'];
 return [id,rule.memory,entry.state==='set'?'Saved expression · matched a departure off camera':
  entry.state==='away'?'Left the area · expression pending':'Retained · waiting for a departure',
  entry.state==='set'?rule.expression:''].filter(Boolean);
}
