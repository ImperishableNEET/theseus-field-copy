function aqueductBay(s){
 return (Math.max(0,Math.floor(s.count/2)-2)+.5-s.count/2)*3.2;
}
let aqueductOutfall;
function aqueductMouth(parent,x,z,yaw,scale,bodies){
 const g=group(x,sandHeight(x,z)-.06,z,parent);g.rotation.y=yaw;
 for(const sign of [-1,1]){
  const side=sign*1.29*scale;
  cutStone(side,1.14*scale,-1.14*scale,.38*scale,2.4*scale,2.5*scale,0x8a826b,g,'monolith');
  box(side*.91,.91*scale,.13*scale,.19*scale,.24*scale,.09*scale,0x729183,g);
  const p=passagePoint(g,side,-1.14*scale);
  bodies.push(solid(p.x,p.z,.38*scale,2.5*scale,yaw));
 }
 cutStone(0,2.37*scale,-1.14*scale,2.98*scale,.37*scale,2.5*scale,0x8a826b,g,'monolith');
 for(const x of [-.63,.63])box(x*scale,.07,-1.14*scale,.07,.08,2.5*scale,0xb19056,g);
 const end=passagePoint(g,0,-2.4*scale);
 const plate=box(0,1.05*scale,-2.4*scale,2.25*scale,2.1*scale,.18*scale,0x514d42,g,true);
 const body=solid(end.x,end.z,2.25*scale,.18*scale,yaw);bodies.push(body);
 return {g,plate,body,open:false};
}
function setAqueductMouth(mouth,open){
 if(mouth.open===open)return;
 mouth.open=open;mouth.plate.visible=!open;
 if(open)obstacles=obstacles.filter(o=>o!==mouth.body);
 else obstacles.push(mouth.body);
}
function buildAqueductOutfall(){
 aqueductOutfall=aqueductMouth(world,21,46.5,Math.PI,1,[]);
 const root=aqueductOutfall.g;
 for(const x of [-.63,.63]){
  const points=[.25,1.65,3.25,5,8.1,11.5].map(z=>{
   const p=passagePoint(root,x+Math.max(0,z-2)*.25,z);
   return [p.x,p.z];
  });
  quarryStrip(world,points.slice(0,4),0,.11,0x94784e);
  // The old maintenance road is worn away at the tail, but can still be
  // picked out when approaching the outlet from the yard.
  for(const [a,b] of [[3,4],[4,5]]){
   const [ax,az]=points[a],[bx,bz]=points[b];
   const p=[ax+(bx-ax)*.26,az+(bz-az)*.26];
   const q=[ax+(bx-ax)*.76,az+(bz-az)*.76];
   if(lakeDistance(p[0],p[1])>1.18&&lakeDistance(q[0],q[1])>1.18)
    quarryStrip(world,[p,q],0,.14,0x8a7351);
  }
 }
}
function aqueductPassageReady(entry){
 return Boolean(entry?.bearingShift&&(entry.mechanism||entry.passageProved));
}
function tickAqueductRoute(oldX,oldZ){
 const out=aqueductOutfall,id=record.aqueductLink,e=record.survey[id];
 const open=aqueductPassageReady(e);
 setAqueductMouth(out,open);
 if(!open||ferry?.passenger)return;
 const [,i,j]=id.split('/');
 const t=loadedTiles.get(i+','+j),mouth=t?.parts?.bores?.[1];
 const cross=(frame,scale)=>{
  const p=hero.position,a=localPoint(frame,oldX,oldZ),b=localPoint(frame,p.x,p.z),seam=-1.94*scale;
  return Math.abs(b.x)<.83*scale&&a.z>=seam&&b.z<seam;
 };
 if(cross(out.g,1)){
  const s=t?.site??remoteSite(Number(i),Number(j));
  if(!s||s.kind!==0)return;
  const frame={position:s,rotation:{y:s.angle}};
  const at=passagePoint(frame,(aqueductBay(s)+3.2)*s.scale,0);
  crossAqueduct(out.g,{position:at,rotation:frame.rotation},s.scale);
  noteFieldRoute(id,s.name,false,'Walked the shifted arch to the outlet by the lake.');
 }else if(mouth?.open&&t.parts.open&&cross(mouth.g,t.site.scale)){
  crossAqueduct(mouth.g,out.g,1);
  noteFieldRoute(id,t.site.name,true,'Walked the shifted arch to the outlet by the lake.');
 }else return;
 if(!e.passageProved){e.passageProved=true;saveBasin()}
}
function crossAqueduct(from,to,scale){
 const dest=passagePoint(to,0,2.65*scale),yaw=to.rotation.y-from.rotation.y+Math.PI;
 hero.position.set(dest.x,sandHeight(dest.x,dest.z),dest.z);
 viewAngle+=yaw;hero.rotation.y+=yaw;rig.lastFacing+=yaw;
 aqueductFlashAt=elapsed;
 resetOrbit();resetCombat();locomotion.actor=null;
}

// The two gated bays remain where the original survey sight put them. The
// older transport line extends from those bays into the surrounding country.
const aqueductLinePlans=new Map();
function resetAqueductLines(){
 aqueductLinePlans.clear();
 if(record.aqueductLineVersion)return;
 const legacy=Object.keys(record.survey??{}).filter(id=>record.survey[id]?.name?.endsWith(' Aqueduct'));
 if(record.aqueductLink&&!legacy.includes(record.aqueductLink))legacy.push(record.aqueductLink);
 record.aqueductLegacy=Object.fromEntries(legacy.map(id=>[id,true]));
 record.aqueductLineVersion=1;
 saveBasin();
}
function aqueductLinePlan(site){
 if(site?.kind!==0||record.aqueductLegacy?.[site.id])return null;
 if(aqueductLinePlans.has(site.id))return aqueductLinePlans.get(site.id);
 const [,i,j]=site.id.split('/').map(Number),roll=salt=>tileNoise(i,j,salt);
 const first=0,last=site.count-1,step=3.2*site.scale;
 const origin=site.count*.5,cos=Math.cos(site.angle),sin=Math.sin(site.angle);
 const downhill=roll(4101)<.5?-1:1,grade=.012+roll(4102)*.016;
 const local=(n,offset=0)=>{
  const u=(n-origin)*step;
  return {x:site.x+u*cos+offset*sin,
   z:site.z-u*sin+offset*cos,u};
 };
 const stations=[],bays=[];
 for(const [n,side,reach] of [[first,-1,2+Math.floor(roll(4103)*8)],
                            [last,1,3+Math.floor(roll(4104)*13)]]){
  const lost=1+Math.floor(roll(4105+side)*Math.max(1,reach-1));
  const lostLength=1+Number(reach>6&&roll(4108+side)<.47);
  const span=Math.min(reach,Math.floor(62/step));
  const end=n+span*side;
  for(let k=1;k<=span;k++){
   const number=n+k*side,p=local(number);
   stations.push({...p,n:number,end:k===span,broken:k>=lost&&k<=lost+lostLength});
   const m=number-side*.5,q=local(m);
   const state=k>=lost&&k<=lost+lostLength?
    k!==lost?'missing':roll(4114+side)<.50?'low':'blocked':
    k===span&&reach<5?'missing':'intact';
   bays.push({...q,n:m,from:Math.min(number,number-side),state});
  }
  // The path can outlast the masonry. Its last tread runs out along the line.
  stations.push({...local(end+side),n:end+side,trace:true});
 }
 const line={id:site.id,site,i,j,step,local,stations,bays,grade,downhill,
  trailStart:Math.min(...stations.map(p=>p.n)),trailEnd:Math.max(...stations.map(p=>p.n)),
  pathSide:roll(4110)<.5?-1:1,settlingSide:downhill};
 aqueductLinePlans.set(site.id,line);
 return line;
}

function aqueductLinesAtTile(tile){
 const lines=[];
 for(let i=tile.i-1;i<=tile.i+1;i++)for(let j=tile.j-1;j<=tile.j+1;j++){
  const site=i===tile.i&&j===tile.j?tile.site:remoteSite(i,j);
  const line=aqueductLinePlan(site);
  if(line&&(line.i===tile.i&&line.j===tile.j||line.stations.some(p=>aqueductTileOwns(tile,p))||
     line.bays.some(p=>aqueductTileOwns(tile,line.local(p.n,line.pathSide*4.2)))||
     [line.trailStart+.75,line.trailEnd-.75].some(n=>aqueductTileOwns(tile,line.local(n,line.pathSide*4.2)))))lines.push(line);
 }
 return lines;
}
function pruneAqueductLines(i,j){
 for(const [id,line] of aqueductLinePlans)if(Math.abs(line.i-i)>4||Math.abs(line.j-j)>4)aqueductLinePlans.delete(id);
}
function aqueductTileOwns(tile,p){
 return Math.floor(p.x/tileSize+.5)===tile.i&&Math.floor(p.z/tileSize+.5)===tile.j;
}
function aqueductReachClear(line,p){
 const {x,z}=p;
 if(lakeDistance(x,z)<1.43||evaluationPathClearance(x,z)||quarryBed(x,z)||
    freightGroundWeight(x,z)>.35||settlementReserve(x,z))return false;
 const i=Math.floor(x/tileSize+.5),j=Math.floor(z/tileSize+.5);
 const neighbor=i===line.i&&j===line.j?line.site:remoteSite(i,j);
 if(neighbor&&neighbor.id!==line.id&&Math.hypot(x-neighbor.x,z-neighbor.z)<16)return false;
 const routes=tileWeirRoutes(i,j),stream=groundWeir(x,z,routes);
 if(stream&&stream.r<stream.halfWidth+1.4||districtReserve(routes,x,z))return false;
 const pool=frontierPoolAt(x,z);
 if(pool&&frontierPoolRadius(pool,x,z)<15)return false;
 return true;
}

function buildAqueductReaches(tile){
 const lines=aqueductLinesAtTile(tile),trailSize=1.26;
 const ochre=0xe9d9c0,stone=0xe6dac6,face=0xf8efdf,dark=0xc4b7a0;
 const transform=new THREE.Object3D(),ink=new THREE.Color();
 const geometry=geo('box',()=>new THREE.BoxGeometry());
 const key='aqueductReachInk';
 if(!materials.has(key))materials.set(key,new THREE.MeshLambertMaterial({map:aqueductPierMaterial().map,flatShading:true}));
 const material=materials.get(key);
 for(const line of lines){
  const {site,local,step,grade,downhill,stations,bays,pathSide}=line;
  const deckBase=sandHeight(site.x,site.z)-.12+6.70*site.scale;
  const deck=u=>deckBase-u*downhill*grade;
  const feet=new Map();
  function footing(n){
   if(!feet.has(n)){
    const p=local(n),y=sandHeight(p.x,p.z);
    const i=Math.floor(p.x/tileSize+.5),j=Math.floor(p.z/tileSize+.5);
    feet.set(n,{clear:aqueductReachClear(line,p)&&foundationDryAt(p.x,p.z,y,tileWeirRoutes(i,j)),y,top:deck(p.u)});
   }
   return feet.get(n);
  }
  const frame=group(0,0,0,tile.root);
  frame.name='Aqueduct reach';frame.userData.aqueductLine=line.id;
  const stonework=[],solids=tile.aqueductBodies??=[];
  function frameInk(n,y,offset,w,h,d,color,tilt=0){
   const p=local(n,offset);
   transform.position.set(p.x,y,p.z);transform.rotation.set(0,site.angle,tilt,'YXZ');transform.scale.set(w,h,d);
   transform.updateMatrix();stonework.push({matrix:transform.matrix.clone(),color});
  }
  function blockFoot(n,offset,width,height,depth,jumpable=false){
   const p=local(n,offset),y=sandHeight(p.x,p.z);
   const body=solid(p.x,p.z,width,depth,site.angle,jumpable?y+height:undefined);
   body.aqueductLine=line.id;solids.push(body);tile.bodies.push(body);
   frameInk(n,y+height*.46,offset,width,height,depth,ochre);
  }
  const stationMap=new Map(stations.map(p=>[p.n,p]));
  for(const p of stations){
   if(!aqueductTileOwns(tile,p)||p.trace)continue;
   const {clear,y,top}=footing(p.n);
   if(!clear)continue;
   const span=top-y;
   const short=p.end||p.broken||span>10.5||span<2.8;
   const height=short?Math.min(Math.max(.28,span),p.end?.63:1.75):span-.37*site.scale;
   frameInk(p.n,y+height*.5-.06,0,short?.95:1.05*site.scale,height,1.50*site.scale,p.end?face:stone);
   if(!short)for(const lift of [.33,.66]){
    frameInk(p.n,y+height*lift,0,1.13*site.scale,.15,1.56*site.scale,ochre);
   }
   const body=solid(p.x,p.z,1.02*site.scale,1.5*site.scale,site.angle,height<1.28?y+height:undefined);
   body.aqueductLine=line.id;solids.push(body);tile.bodies.push(body);
   if(p.end){
    // The channel ends at a separate bed, so one can sight the upstream
    // intake and downstream settling floor even without an intact trough.
    const side=p.n<0?-1:1;
    const out=local(p.n+side*.58);
    const endY=sandHeight(out.x,out.z),settling=side===line.settlingSide;
    if(aqueductReachClear(line,out)){
     for(const lateral of [-1,1]){
      frameInk(p.n+side*.58,endY+.16,lateral*(settling?.74:.47),2.20,.34,.27,settling?dark:face);
     }
     // The intake has a narrow culvert. The downhill channel widens and
     // lays a thin apron over the ground where sediment used to settle.
     frameInk(p.n+side*(settling?.81:.66),endY+.025,0,2.0,.11,settling?1.67:1.04,settling?ochre:dark);
    }
   }
  }
  for(const bay of bays){
   if(!aqueductTileOwns(tile,bay))continue;
   const a=footing(bay.from),b=footing(bay.from+1);
   if(!a.clear||!b.clear)continue;
   const deckA=a.top-a.y,deckB=b.top-b.y;
   if(bay.state==='intact'&&Math.min(deckA,deckB)>2.8&&Math.max(deckA,deckB)<10.5&&
      !stationMap.get(bay.from)?.broken&&!stationMap.get(bay.from+1)?.broken&&
      !stationMap.get(bay.from)?.end&&!stationMap.get(bay.from+1)?.end){
    const high=deck(bay.u);
    frameInk(bay.n,high,0,step*1.015,.72*site.scale,1.68*site.scale,stone,-Math.atan(grade*downhill));
    for(const side of [-1,1]){
     frameInk(bay.n,high+.49*site.scale,side*.58*site.scale,step*.99,.25*site.scale,.23*site.scale,face);
     frameInk(bay.n+side*.275,high-.92*site.scale,0,step*.46,.64*site.scale,1.46*site.scale,ochre,side*.40);
    }
   }else if((bay.state==='low'||bay.state==='blocked')&&Math.max(deckA,deckB)<10.5){
    const middle=sandHeight(bay.x,bay.z),localSlope=Math.abs(a.y-b.y);
    if(localSlope>.86)continue;
    const blocked=bay.state==='blocked';
    // Crosswise footprint is the same as the visible stones. The next
    // missing bay gives the rider a way around a high fall.
    blockFoot(bay.n,0,step*.86,blocked?1.84:.84,blocked?1.46:.75,!blocked);
    if(blocked)frameInk(bay.n-.17,middle+.81,0,step*.51,.92,1.34,face,-.36);
    else frameInk(bay.n+.24,middle+.20,0,.43,.28,.74,dark,.27);
   }
  }
  const offset=4.2*pathSide;
  let track=[];
  function finishTrack(){
   if(track.length<2)return;
   quarryStrip(frame,track.map(p=>[p.x,p.z]),0,trailSize,0x8d7d62,.46);
   (tile.aqueductTrails??=[]).push(track);
   track=[];
  }
  for(let n=line.trailStart;n<line.trailEnd;n++){
   if(!aqueductTileOwns(tile,local(n+.5,offset))){finishTrack();continue;}
   const a=local(n+(n===line.trailStart?.5:0),offset);
   const b=local(n+1-(n+1===line.trailEnd?.5:0),offset);
   const length=Math.hypot(a.x-b.x,a.z-b.z);
   if(!aqueductReachClear(line,a)||!aqueductReachClear(line,b)||
      Math.abs(sandHeight(a.x,a.z)-sandHeight(b.x,b.z))>.43*length){
    finishTrack();continue;
   }
   if(!track.length)track.push(a);
   track.push(b);
  }
  finishTrack();
  if(stonework.length){
   const batch=new THREE.InstancedMesh(geometry,material,stonework.length);
   stonework.forEach(({matrix,color},i)=>{batch.setMatrixAt(i,matrix);batch.setColorAt(i,ink.setHex(color));});
   batch.computeBoundingBox();batch.computeBoundingSphere();frame.add(batch);
  }
  if(!frame.children.length)tile.root.remove(frame);
  else frame.userData.fieldSceneryBox=new THREE.Box3().setFromObject(frame);
 }
}

function aqueductReserve(tile,x,z,padding=0){
 if(tile.aqueductBodies?.some(body=>bodyContains(body,x,z,padding)))return true;
 for(const run of tile.aqueductTrails??[]){
  const a=run[0],b=run.at(-1),dx=b.x-a.x,dz=b.z-a.z;
  const f=THREE.MathUtils.clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz),0,1);
  if(Math.hypot(x-a.x-f*dx,z-a.z-f*dz)<.70+padding)return true;
 }
 return false;
}
