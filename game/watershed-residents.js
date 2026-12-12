'use strict';

// A single hand handles the rounds at an occupied ford. The village figures
// at Lime Row and Kettle Bank keep their authored routines and dialogue.
/** @type {[number, string][]} */
const watershedRounds=[
 [0,'home'],[390,'weir'],[490,'spring'],[595,'delivery'],[715,'home'],
 [790,'weir'],[905,'delivery'],[1035,'spring'],[1115,'home']
];
const watershedCoats=[
 [0x6c7360,0xa78164,0x62564b],[0x92654c,0xb98b65,0x746449],
 [0x607878,0x93694f,0x645649],[0x8a7962,0xba8d6d,0x6b5146]
];

function buildWatershedResidents(t,district){
 const {bank,p,route}=district;
 const plan=fordPlan(route),lot=plan.lots.find(q=>!q.ruined);
 if(!lot)return;
 const home=plan.along(lot.x,lot.z)<0?'west':'east';
 const opposite=home==='west'?'east':'west';
 const a=Math.floor(route.site.x),b=Math.floor(route.site.z);
 const variant=Math.floor(tileNoise(a,b,9289)*watershedCoats.length);
 const figure=group(0,0,0,bank),rig=watershedResidentRig(figure,variant);
 /** @type {typeof rig & {home: string, opposite: string, anchor: FieldMotion, place: string, leg: unknown, stride: number, delay: number, walking: boolean, timer: number, barriers: Map<string, number>, target?: typeof targets[number]}} */
 const resident=district.resident={
  ...rig,home,opposite,anchor:{x:p.x,z:p.z},place:home,leg:null,stride:0,
  delay:Math.floor(tileNoise(a,b,9290)*35),walking:false,timer:0,barriers:new Map()
 };
 figure.visible=false;
 const role='Ford hand';
 target(p.x,p.z,()=>figure.visible&&bank.visible?'E · Talk to the ford hand':'',()=>{
  if(figure.visible&&bank.visible)talkAt(role,resident.anchor,watershedResidentSpeech(resident,district));
 },1.65);
 resident.target=targets.at(-1);
 resident.target.attention=true;
 (t.controls??=[]).push(resident.target);
}

function watershedResidentRig(figure,variant){
 const [coat,skin,hat]=watershedCoats[variant];
 const torso=group(0,.65,0,figure),head=group(0,.72,0,torso);
 const legs=[],arms=[];
 const part=(parent,name,draw)=>freightPart(parent,'watershed-hand/'+variant+'/'+name,draw);
 part(torso,'coat',({rings,block})=>{
  rings([[-.05,.25,.153,0x564e46],[.09,.265,.16,coat],[.53,.31,.17,coat],[.64,.16,.12,0x988269]]);
  block(0,.18,0,.53,.075,.334,0x5d4c3f);
  block(.10,.18,.18,.076,.081,.035,0xbfa170);
  block(-.16,.31,.161,.136,.19,.042,0x84694f);
 });
 part(head,'face',({rings,block})=>{
  rings([[-.11,.088,.10,0x805b48],[-.04,.15,.124,skin],[.073,.161,.138,skin],[.16,.135,.112,skin]]);
  block(0,.012,.138,.052,.057,.061,skin);
  for(const side of [-1,1])block(side*.062,.059,.129,.03,.02,.026,0x59463c);
  rings([[.096,.209,.177,0x584d42],[.135,.215,.189,hat],[.169,.158,.139,hat],[.26,.131,.117,hat]]);
 });
 for(const side of [-1,1]){
  const leg=group(side*.135,.65,0,figure),arm=group(side*.299,.52,0,torso);
  part(leg,'boot',({rings,block})=>{
   rings([[-.55,.087,.084,0x4d423a],[-.30,.095,.09,0x56564c],[-.08,.112,.11,0x606055],[.02,.118,.112,0x606055]]);
   block(0,-.594,.036,.193,.111,.267,0x4c4038);
  });
  part(arm,'sleeve',({rings})=>{
   rings([[-.45,.062,.056,skin],[-.35,.078,.072,coat],[-.18,.084,.083,coat],[.03,.097,.099,coat]]);
  });
  legs.push(leg);arms.push(arm);
 }
 const bucket=group(0,-.43,.05,arms[0]);
 part(bucket,'pails',({rings,block})=>{
  rings([[-.254,.114,.108,0x61534b],[-.102,.153,.151,0x8a7056],[-.072,.153,.151,0x50473f]]);
  for(const x of [-.122,.122])block(x,-.02,0,.026,.127,.027,0x6d6154);
  block(0,.042,0,.262,.027,.027,0x6d6154);
 });
 return {figure,torso,head,legs,arms,bucket};
}

function watershedResidentTask(name,resident){
 if(name==='home')return resident.home;
 if(name==='delivery')return resident.opposite;
 return name;
}

// The road and the bank path share nodes. A dry alternate keeps a worker
// moving when a shallow crossing closes. With no alternate they wait on land.
function watershedResidentNext(network,conditions,start,end,barriers){
 if(start===end)return null;
 const distances=new Map([[start,0]]),next=new Map(),visited=new Set();
 for(;;){
  let place=null,least=Infinity;
  for(const [key,distance] of distances){
   if(!visited.has(key)&&distance<least){place=key;least=distance}
  }
  if(place===null||place===end)return next.get(end)??null;
  visited.add(place);
  for(const edge of network.edges){
   const forward=edge.from===place;
   if(!forward&&edge.to!==place)continue;
   const condition=conditions.get(edge.id);
   if(!condition?.passable||barriers.has(edge.id))continue;
   const there=forward?edge.to:edge.from,distance=least+condition.cost;
   if(distance>=(distances.get(there)??Infinity))continue;
   distances.set(there,distance);
   next.set(there,next.get(place)??{edge,forward});
  }
 }
}

function watershedResidentStart(resident,network,next){
 const {edge,forward}=next;
 const points=edge.points.slice();
 const from=forward?edge.from:edge.to,to=forward?edge.to:edge.from;
 if(!forward)points.reverse();
 resident.leg={edge,points,from,to,index:1,retreat:false};
}

function watershedResidentReverse(resident){
 const leg=resident.leg;
 leg.retreat=true;
 leg.points=leg.points.slice(0,leg.index).reverse();
 leg.index=0;leg.to=leg.from;
}

function watershedResidentBypass(resident,leg,dx,dz,dist){
 const {anchor}=resident,ux=dx/dist,uz=dz/dist;
 const reach=Math.min(1.8,dist);
 for(const side of [1,-1]){
  const offset=.95*side;
  const around={x:anchor.x+ux*.18-uz*offset,z:anchor.z+uz*.18+ux*offset};
  const ahead={x:around.x+ux*reach,z:around.z+uz*reach};
  let from=anchor;
  const clear=[around,ahead,leg.points[leg.index]].every(to=>{
   const steps=Math.ceil(Math.hypot(to.x-from.x,to.z-from.z)/.26);
   const start=from;
   for(let i=1;i<=steps;i++){
    const x=start.x+(to.x-start.x)*i/steps,z=start.z+(to.z-start.z)*i/steps;
    if(!canWalk(x,z)||fieldWaterDepthAt(x,z)>.23||!fieldPlayerStepClear(from,x,z,.32)||
       !fieldActorStepClear(from,x,z,.32,resident))return false;
    from={x,z};
   }
   return true;
  });
  if(clear){leg.points.splice(leg.index,0,around,ahead);return true}
 }
 return false;
}

function watershedResidentAdvance(resident,network,seconds,player){
 const {anchor,conditions}=resident;
 resident.walking=false;
 resident.blocked=false;
 while(seconds>0){
  if(!resident.leg){
   if(resident.place===resident.goal)return;
   let next=watershedResidentNext(network,conditions,resident.place,resident.goal,resident.barriers);
   if(!next&&resident.place==='ford'&&resident.fordEntry&&!resident.barriers.has(resident.fordEntry.id))
    next={edge:resident.fordEntry,forward:resident.fordEntry.from==='ford'};
   if(!next){resident.blocked=true;return}
   watershedResidentStart(resident,network,next);
  }
  const leg=resident.leg,condition=conditions.get(leg.edge.id);
  if(!leg.retreat&&!condition.passable&&leg.from!=='ford')watershedResidentReverse(resident);
  resident.blocked=leg.retreat;
  const stop=leg.points[leg.index],dx=stop.x-anchor.x,dz=stop.z-anchor.z,dist=Math.hypot(dx,dz);
  const speed=1.16-.42*blendAt(condition.depth,.06,.38);
  const step=Math.min(dist,speed*seconds,player?Infinity:.4);
  if(dist>.0001){
   const x=anchor.x+dx*step/dist,z=anchor.z+dz*step/dist;
   const occupied=player&&(!fieldPlayerStepClear(anchor,x,z,.32)||!fieldActorStepClear(anchor,x,z,.32,resident));
   const walkable=canWalk(x,z);
   if(player&&(occupied||!walkable)&&dist>.4&&elapsed>=(resident.bypassAt??0)){
    resident.bypassAt=elapsed+.85;
    if(watershedResidentBypass(resident,leg,dx,dz,dist))return;
   }
   if(occupied)return;
   if(!walkable){
    if(!leg.retreat){
     resident.barriers.set(leg.edge.id,elapsed+6);
     watershedResidentReverse(resident);
    }
    return;
   }
   anchor.x=x;anchor.z=z;
   resident.figure.rotation.y=Math.atan2(dx,dz);
   resident.stride+=step*8;
   resident.walking=true;
  }
  seconds-=step/speed;
  if(step+.0001<dist)continue;
  anchor.x=stop.x;anchor.z=stop.z;
  if(++leg.index===leg.points.length){
   if(leg.to==='ford')resident.fordEntry=leg.edge;
   resident.place=leg.to;resident.leg=null;
  }
 }
}

function watershedResidentConditions(resident,route,network){
 resident.conditions=new Map(network.edges.map(edge=>[edge.id,watershedEdgeCondition(route,edge,'resident')]));
}

function tickWatershedResidents(district,p,dt){
 const {resident,route,bank}=district;
 if(!resident)return;
 const {figure,anchor,home,target}=resident;
 if(!bank.visible){resident.wasVisible=false;figure.visible=false;return}
 const network=watershedRouteNetwork(route);
 const minute=(Number.isFinite(record.fieldMinutes)?record.fieldMinutes:510)%1440;
 const minuteOfRound=minute-resident.delay;
 const round=watershedRounds.findLastIndex(([start])=>start<=minuteOfRound);
 const job=watershedRounds[Math.max(0,round)][1];
 if(!resident.wasVisible){
  resident.wasVisible=true;resident.leg=null;resident.place=home;resident.fordEntry=null;resident.barriers.clear();
  Object.assign(anchor,network.places[home]);
  watershedResidentConditions(resident,route,network);
  resident.timer=.28;
  // Approximate unseen rounds against the current route conditions, with the
  // present shift placed along its path if its departure was only moments ago.
  for(let i=0;i<=round;i++){
   const [start,task]=watershedRounds[i];
   const finish=i===round?minuteOfRound:watershedRounds[i+1][0];
   resident.goal=watershedResidentTask(task,resident);
   watershedResidentAdvance(resident,network,(finish-start)/.75,null);
  }
 }
 resident.timer-=dt;
 if(resident.timer<=0){
  watershedResidentConditions(resident,route,network);
  resident.timer=.28;
  for(const [edge,until] of resident.barriers)if(elapsed>=until)resident.barriers.delete(edge);
 }
 resident.goal=watershedResidentTask(job,resident);
 resident.job=job;
 const talking=yardTalk?.anchor===anchor;
 if(talking){
  resident.walking=false;
  figure.rotation.y=Math.atan2(p.x-anchor.x,p.z-anchor.z);
 }else watershedResidentAdvance(resident,network,dt,p);
 const asleep=(minute<390+resident.delay||minute>=1160+resident.delay)&&job==='home';
 figure.visible=!asleep||resident.place!==home||resident.leg!==null||talking;
 figure.position.set(anchor.x,sandHeight(anchor.x,anchor.z),anchor.z);
 target.x=anchor.x;target.z=anchor.z;
 const {torso,head,legs,arms,bucket}=resident;
 const stride=resident.walking?Math.sin(resident.stride)*.32:0;
 const work=!resident.leg&&!talking&&!resident.blocked&&resident.place===resident.goal&&job!=='home';
 bucket.visible=job==='spring'||job==='delivery';
 torso.position.y=.65+(resident.walking?.023*Math.abs(Math.sin(resident.stride)):0);
 legs[0].rotation.x=stride;legs[1].rotation.x=-stride;
 arms[0].rotation.x=bucket.visible?-.24+(work?.1*Math.sin(elapsed*2):0):-stride*.75;
 arms[1].rotation.x=stride*.75;
 bucket.rotation.x=-arms[0].rotation.x;
 head.rotation.set(work?.15:0,talking?0:.18*Math.sin(elapsed*.74+resident.delay),0);
}

function watershedResidentSpeech(resident,district){
 if(resident.blocked)return 'I had the bottom step a moment ago. I’ll wait where I can still see my boots.';
 if(district.cart?.cause==='report'&&district.cart.departed)
  return 'I left the shutter red after the last reading. The carter’ll take the upper road until somebody puts a new mark up.';
 switch(resident.job){
  case 'delivery':return 'The shed on the far bank has a dry shelf. I keep my good measure there when the ford is down.';
  case 'weir':return 'There’s a notch on the downstream stone. We count from that one when the gate is drawn.';
  case 'spring':return 'Leave the surface a moment. The grit settles, and you can fill from the clear side.';
  default:return 'I hang the pail where the latch can knock it. Saves me wondering in the dark if I brought it home.';
 }
}
