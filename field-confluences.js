'use strict';

function initFieldConfluences(){
 const terrain=record.terrain;
 if(terrain.confluenceVersion)return;
 const surveyed=Object.keys(terrain.provinces);
 if(surveyed.length)terrain.legacyConfluences=Object.fromEntries(surveyed.map(key=>[key,1]));
 terrain.confluenceVersion=1;
}

function tributaryOffset(route,d){
 const reach=Math.max(0,-d);
 return route.hand*route.spread*(1-Math.exp(-reach/15))*(.80+.20*blendAt(reach,19,55));
}
function tributaryCourse(route,d){
 return route.parent.site.x+weirCourse(route.parent,route.join+d)-route.site.x+tributaryOffset(route,d);
}
function tributaryWidth(route,d){
 return 3.15+.8*blendAt(d,-30,-9)+1.15*(1-blendAt(Math.abs(d-route.spring),0,8));
}

function planFieldTributary(main,i,j,gate){
 if(!main.catchment||tileNoise(i,j,12721)>.66)return;
 const {x,z}=main.site,saved=record.terrain?.legacyConfluences;
 for(const dx of [-62,0,62])for(const dz of [-92,0,92])
  if(legacyFrontierFade(x+dx,z+dz,saved)<1)return;
 const join=18+tileNoise(i,j,12722)*7,foot=weirPoint(main,join);
 const branch={site:{x:foot.x,z:foot.z,kind:main.site.kind,id:main.site.id+'/tributary'},parent:main,join,
  start:-58,spring:-51,crossing:Infinity,end:3,direction:main.direction,level:foot.y,
  fall:main.fall,phase:main.phase,spread:41+tileNoise(i,j,12723)*8};
 const chosen=tileNoise(i,j,12724)<.5?-1:1;
 let bestFall=0,bestHand=0,bestScore=-Infinity;
 for(const hand of [chosen,-chosen]){
  branch.hand=hand;
  let score=0,springHeight=0,valid=true;
  for(const d of [-51,-39,-27,-15]){
   const p=weirPoint(branch,d);
   if(sites.some(site=>Math.hypot(p.x-site.x,p.z-site.z)<28)||settlementReserve(p.x,p.z)||lakeDistance(p.x,p.z)<1.40||
     legacyFrontierFade(p.x,p.z,saved)<1){valid=false;break}
   const pool=frontierPoolAt(p.x,p.z);
   const site=remoteSite(Math.floor(p.x/tileSize+.5),Math.floor(p.z/tileSize+.5));
   if(pool&&Math.hypot(p.x-pool.x,p.z-pool.z)<23||site&&site.id!==main.site.id&&Math.hypot(p.x-site.x,p.z-site.z)<25){valid=false;break}
   const land=lampBankHeight(p,gate);
   if(d===-51)springHeight=land;
   score-=Math.max(0,p.y-land-.55)*4+Math.max(0,land-p.y-2.4)*.33;
  }
  const fall=(springHeight-foot.y-.37)/51;
  if(valid&&fall>.007&&score>bestScore){bestHand=hand;bestFall=fall;bestScore=score}
 }
 if(!bestHand)return;
 branch.hand=bestHand;
 branch.fall=Math.min(.083,bestFall);
 const spring=weirPoint(branch,branch.spring);
 branch.catchment=frontierCatchment(spring.x,spring.z)??main.catchment;
 const xs=[];
 for(let d=branch.start;d<=branch.end;d+=3)xs.push(branch.site.x+tributaryCourse(branch,d));
 const upper=branch.site.z+branch.start*branch.direction,lower=branch.site.z+branch.end*branch.direction;
 branch.bounds=[Math.min(...xs)-17,Math.max(...xs)+17,Math.min(upper,lower)-6,Math.max(upper,lower)+6];
 return branch;
}

const channelRouteSets=new WeakMap();
function terrainChannelRoutes(routes){
 let channels=channelRouteSets.get(routes);
 if(!channels){
  channels=routes.some(route=>route.tributary)?routes.flatMap(route=>route.tributary?[route,route.tributary]:[route]):routes;
  channelRouteSets.set(routes,channels);
 }
 return channels;
}

function tributaryStage(route,minutes){
 const downstream=stageAt(route.parent,route.join);
 const source=weirPoint(route,route.spring);
 const upstream=(watershedProfile(route)[0]*.65)*districtRunoff(source.x,source.z,minutes);
 return {rainStage:downstream,stage:downstream,draw:upstream,stageMinutes:minutes,
  stageChanges:null,stageOpen:0,gateFraction:0};
}

function buildConfluenceLandmarks(tile){
 const {i,j}=tile;
 const owns=p=>Math.floor(p.x/tileSize+.5)===i&&Math.floor(p.z/tileSize+.5)===j;
 for(const main of tile.weirRoutes){
  const branch=main.tributary;
  if(!branch)continue;
  const d=-29,a=weirPoint(branch,d),b=weirPoint(main,branch.join+d);
  const bar={x:(a.x+b.x)*.5,z:(a.z+b.z)*.5};
  if(owns(bar)){
   const y=sandHeight(bar.x,bar.z),frame=group(bar.x,y,bar.z,tile.root);
   frame.name='Split stone at the confluence';
   frame.rotation.y=b.yaw+.36;
   // Two plates in a single outcrop make the divide legible from both banks.
   frontierStoneBatch(frame,emit=>{
    const colors=[0x9c8e70,0x897b63,0xc6b596,0x6e6150];
    for(const [x,h,lean] of [[-.96,4.2,-.52],[.82,3.05,.40]]){
     FieldPrims.profile(emit,{x,y:-.32,z:0,width:1.03,depth:.87,height:h,yaw:.19,
      tiers:[[0,1.18],[.42,1],[.64,.82],[1,.31]],palette:colors,top:[0xcdb585,0xaea28a],lean,tilt:.24});
    }
   });
   tile.bodies.push(solid(bar.x,bar.z,3.38,1.50,frame.rotation.y));
   (tile.frontierViews??=[]).unshift({kind:groundBiome(bar.x,bar.z),x:bar.x,z:bar.z,height:4,
    discovery:'split-stone-confluence',routeId:main.site.id});
  }
  const spring=weirPoint(branch,branch.spring);
  if(!owns(spring))continue;
  const head=group(spring.x,sandHeight(spring.x,spring.z),spring.z,tile.root);
  head.name='Tributary spring shelf';head.rotation.y=spring.yaw;
  frontierStoneBatch(head,emit=>{
   for(let n=-2;n<=2;n++)FieldPrims.profile(emit,{x:n*.79,y:-.18,z:-1.8+Math.abs(n)*.44,
    width:.59,depth:.61,height:.85+(2-Math.abs(n))*.25,yaw:n*.22,
    tiers:[[0,1.12],[.59,1],[1,.72]],palette:[0x7b8b82,0x8c9c91,0x696c62]});
  });
 }
}
