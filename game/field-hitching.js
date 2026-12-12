'use strict';

const fieldHitchPosts=new Map();
const hitchRopeStart=new THREE.Vector3(),hitchRopeEnd=new THREE.Vector3();
const hitchRopeMid=new THREE.Vector3(),hitchRopeUp=new THREE.Vector3(0,1,0);
const hitchRopeEndDirection=new THREE.Vector3();

function addFieldHitchPost(id,x,z,yaw,parent,tile){
 const y=fieldStandingHeight(x,z);
 const root=group(x,y,z,parent);
 root.name='Hitching post';root.rotation.y=yaw;
 if(tile){
  box(0,.54,0,.14,1.13,.15,0x66513b,root);
  box(0,1,0,.30,.086,.12,0x886b4e,root).rotation.z=.13;
  rock(.1,.06,.08,.16,.11,.13,0x847a66,root);
 }else{
  box(0,.59,0,.19,1.22,.19,0x604630,root);
  box(0,1.17,0,.45,.095,.20,0x8a6b4b,root);
  box(0,1,0,.205,.07,.205,0x514941,root);
 }
 const body=solid(x,z,.19,.19,yaw);
 if(tile)(tile.bodies??=[]).push(body);
 const post=registerHitchAnchor(id,x,z,y+(tile?1:1.04),tile,body,tile?'stake':'post');
 post.root=root;
 return post;
}

function registerHitchAnchor(id,x,z,anchorY,tile,body,kind){
 const post={id,x,z,y:fieldStandingHeight(x,z),anchorY,tile,body,kind,world};
 fieldHitchPosts.set(id,post);
 return post;
}

function addTreeHitchPoint(tile,body){
 const {x,z}=body,id='fir/'+x.toFixed(3)+','+z.toFixed(3);
 registerHitchAnchor(id,x,z,sandHeight(x,z)+1.22,tile,body,'tree');
}

function fieldHitchPostActive(post){
 return post.world===world&&(!post.tile||loadedTiles.get(post.tile.i+','+post.tile.j)===post.tile);
}

function addSettlementHitchPosts(){
 for(const [name,lane,distances] of /** @type {[string, number, number[]][]} */ ([
  ['lime-row',6.35,[2.1,19.6,22,1.3]],
  ['kettle-bank',-13.15,[2.1,19.6,22,1.3]]
 ])){
  for(const d of distances){
   const {x,z}=quarryRailPoint(d,lane);
   const stand=quarryRailPoint(d+(d<4?-2.45:2.45),lane);
   if(!canWalk(x,z)||!horseStand(stand.x,stand.z,quarryYaw))continue;
   if(Math.abs(fieldStandingHeight(x,z)-fieldStandingHeight(stand.x,stand.z))>.48)continue;
   const parent=quarrySettlements.root;
   addFieldHitchPost(name+'/'+d,x,z,quarryYaw,parent);
   if(name==='lime-row'){
    const railLane=lane-2.1;
    const edge=quarryRailPoint(d,railLane),railEnd=quarryRailPoint(d-1.75,railLane);
    const out=quarryRailPoint(d-4.2,railLane);
    if(canWalk(edge.x,edge.z)&&canWalk(railEnd.x,railEnd.z)&&horseStand(out.x,out.z,quarryYaw)&&Math.abs(sandHeight(edge.x,edge.z)-sandHeight(railEnd.x,railEnd.z))<.34){
     const y=sandHeight(edge.x,edge.z),fence=group(edge.x,y,edge.z,parent);
     fence.name='Stock fence';fence.rotation.y=quarryYaw;
     for(const offset of [0,-1.75]){
      const pos=quarryRailPoint(d+offset,railLane),base=sandHeight(pos.x,pos.z)-y;
      box(0,base+.61,offset,.22,1.24,.24,0x634a33,fence);
     }
     for(const height of [.52,.99])box(0,height,-.875,.13,.15,1.75,0x806245,fence);
     const body=solid((edge.x+railEnd.x)/2,(edge.z+railEnd.z)/2,.22,1.98,quarryYaw);
     registerHitchAnchor(name+'/stock-fence',railEnd.x,railEnd.z,sandHeight(railEnd.x,railEnd.z)+1,null,body,'fence');
    }
   }
   break;
  }
 }
}

function addCampHitchPost(tile,frame){
 const id='camp/'+tile.i+','+tile.j;
 for(const [side,z] of [[1,-2.4],[-1,-2.4],[1,.5],[-1,.5]]){
  const point=passagePoint(frame,side*2.65,z),stand=passagePoint(frame,side*4.9,z);
  const yaw=frame.rotation.y+side*Math.PI/2;
  if(Math.abs(sandHeight(point.x,point.z)-sandHeight(frame.position.x,frame.position.z))>.7||
     !canWalk(point.x,point.z)||!horseStand(stand.x,stand.z,yaw))continue;
  return addFieldHitchPost(id,point.x,point.z,yaw,tile.root,tile);
 }
}

function addCampHitchHorse(camp,frame){
 const {tile,person}=camp,key=tile.i+','+tile.j;
 const occupied=tile.campHitch;
 for(const side of [-1,1]){
  const anchor=passagePoint(frame,side*2.82,1.14),stand=passagePoint(frame,side*5.04,1.14);
  const yaw=frame.rotation.y+side*Math.PI/2;
  if(occupied&&Math.hypot(anchor.x-occupied.x,anchor.z-occupied.z)<3)continue;
  if(!canWalk(anchor.x,anchor.z)||!horseStand(stand.x,stand.z,yaw)||
     Math.abs(sandHeight(anchor.x,anchor.z)-sandHeight(stand.x,stand.z))>.5)continue;
  if([...fieldHorses].some(h=>Math.hypot(stand.x-h.root.position.x,stand.z-h.root.position.z)<2.7))continue;
  const id='camp-owner/'+key;
  const post=addFieldHitchPost(id,anchor.x,anchor.z,yaw,tile.root,tile);
  const pack=person.mobility==='seasonal'?{species:'mule',pack:true}:null;
  const horse=makeFieldHorse(stand.x,stand.z,yaw,key,id,person.name,null,null,pack);
  horse.hitched=true;horse.hitchPoint=post.id;
  return horse;
 }
}

function clearCampHitchHorse(camp){
 const horse=camp.hitchHorse;
 if(!horse)return;
 const post=fieldHitchPosts.get(horse.hitchPoint);
 horse.root.removeFromParent();fieldHorses.delete(horse);
 if(post?.tile!==camp.tile)return;
 post.root.removeFromParent();
 fieldHitchPosts.delete(post.id);
 obstacles=obstacles.filter(body=>body!==post.body);
 camp.tile.bodies=camp.tile.bodies.filter(body=>body!==post.body);
}

function horseHitchCandidate(post){
 for(const h of fieldHorses){
  if(h.hitchPoint===post.id)return;
 }
 let candidate,best=3.3**2;
 for(const h of fieldHorses){
  if(h.key||h.hitched||h.lookout||h.personal?.kind==='kick'||h.traits.owner&&h.traits.owner!=='player')continue;
  const p=h.root.position;
  const dx=p.x-post.x,dz=p.z-post.z,distance=dx*dx+dz*dz;
  if(distance<=1.95**2||distance>=best||Math.abs(p.y-post.y)>.75||
     ![.22,.45,.68].every(t=>canWalk(post.x+dx*t,post.z+dz*t,post.body)))continue;
  const yaw=Math.atan2(dx,dz);
  if(!horseStand(p.x,p.z,yaw,h.traits.breed.width))continue;
  candidate={h,yaw};best=distance;
 }
 return candidate;
}

function fieldHitchInteraction(p,nearest){
 if(Number.isFinite(nearest)||riding||!hero.visible||benchRest||ferry?.passenger||
    isPinned()||targetLocked||heroToolBusy()||swing||guardStep.phase||swordCharge.input)return;
 let best=2.5**2,interaction;
 for(const h of fieldHorses){
  if(!h.hitchPoint||h.traits.owner&&h.traits.owner!=='player')continue;
  const q=h.root.position,dx=q.x-p.x,dz=q.z-p.z,distance=dx*dx+dz*dz;
  if(distance>=best||Math.abs(q.y-p.y)>.88||
     ![.25,.5,.75].every(t=>canWalk(p.x+dx*t,p.z+dz*t)))continue;
  best=distance;interaction={label:'E · Untie your horse',fn:()=>untiePlayerHorse(h)};
 }
 for(const post of fieldHitchPosts.values()){
  if(!fieldHitchPostActive(post))continue;
  const dx=post.x-p.x,dz=post.z-p.z,distance=dx*dx+dz*dz;
  if(distance>=best||Math.abs(post.y-p.y)>.88||
     ![.25,.5,.75].every(t=>canWalk(p.x+dx*t,p.z+dz*t,post.body)))continue;
  if(!horseHitchCandidate(post))continue;
  best=distance;interaction={label:'E · Hitch your horse',fn:()=>tiePlayerHorse(post)};
 }
 return interaction;
}

function tiePlayerHorse(post){
 const candidate=horseHitchCandidate(post);
 if(!candidate)return;
 const {h,yaw}=candidate;
 h.root.rotation.y=yaw;h.hitched=true;h.hitchPoint=post.id;
 h.social=null;h.personal=null;
 horsePetting=null;
 rememberSaddle(h);
 tell('You tie your horse to the '+post.kind+'.');
}

function untiePlayerHorse(h){
 if(!fieldHorses.has(h)||!h.hitchPoint)return;
 h.hitched=false;h.hitchPoint=null;
 if(record.hitchedHorses)delete record.hitchedHorses[h.traits.id];
 rememberSaddle(h);
 tell('You untie your horse.');
}

function restoreHorseHitch(h,saved){
 if(typeof saved.hitchPoint!=='string'||!saved.hitchPoint)return;
 h.hitched=true;h.hitchPoint=saved.hitchPoint;
}

function tickFieldHitchRopes(){
 for(const [id,post] of fieldHitchPosts){
  if(!fieldHitchPostActive(post))fieldHitchPosts.delete(id);
 }
 for(const h of fieldHorses){
  const post=fieldHitchPosts.get(h.hitchPoint);
  if(!post){
   if(h.hitchRope)h.hitchRope.visible=false;
   continue;
  }
  const rope=h.hitchRope??=group(0,0,0,h.root);
  if(!rope.children.length){
   box(0,0,0,.026,1,.027,0x59452e,rope);
   box(0,0,0,.026,1,.027,0x59452e,rope);
  }
  rope.visible=true;
  h.root.worldToLocal(h.neck.localToWorld(hitchRopeStart.set(0,.47,-.76)));
  h.root.worldToLocal(hitchRopeEnd.set(post.x,post.anchorY,post.z));
  hitchRopeMid.copy(hitchRopeStart).lerp(hitchRopeEnd,.5);hitchRopeMid.y-=.16;
  for(const [i,from,to] of /** @type {[number, THREE.Vector3, THREE.Vector3][] } */ ([[0,hitchRopeStart,hitchRopeMid],[1,hitchRopeMid,hitchRopeEnd]])){
   const strand=rope.children[i];
   strand.position.copy(from).lerp(to,.5);
   strand.scale.y=from.distanceTo(to);
   strand.quaternion.setFromUnitVectors(hitchRopeUp,hitchRopeEndDirection.copy(to).sub(from).normalize());
  }
 }
}
