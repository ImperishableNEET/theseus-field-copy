// Geography is a pure function of the cartridge seed and signed tile coordinates.
const tileSize=96, loadedTiles=new Map();
let tileX,tileZ,currentLandmark, chartSelection='shore';
const landKinds=['Aqueduct','Whale Fall','Wind Organ','Lamp Pool','Sun Dial','Clinker Kiln','Seed Loft'];
const epithets=['Ash','Tallow','Flint','Ivory','Saffron','Cinder','Umber','Ochre','Marrow','Copper','Glass','Chalk','Hollow','Sable','Mercury','Amber'];
function tileNoise(x,z,salt){
 let n=(record.seed^Math.imul(x,1597334677)^Math.imul(z,3812015801)^Math.imul(salt,2246822519))>>>0;
 n=Math.imul(n^(n>>>16),0x85ebca6b);n=Math.imul(n^(n>>>13),0xc2b2ae35);return ((n^(n>>>16))>>>0)/4294967296;
}
function resetExpanse(){
 loadedTiles.clear();tileX=tileZ=lastGroundCellX=lastGroundCellZ=null;currentLandmark=null;
 record.survey??={};record.survey.shore??={name:'The far shore',x:0,z:16};
}
function remoteSite(i,j){
 const x=i*tileSize+Math.round((tileNoise(i,j,1)-.5)*40),z=j*tileSize+Math.round((tileNoise(i,j,2)-.5)*40);
 if(lakeDistance(x,z)<1.53||sites.some(s=>Math.hypot(x-s.x,z-s.z)<32)||Math.hypot(x-peak.x,z-peak.z)<32||Math.hypot(x,z-12)<36)return null;
 // Preserve previously charted buildings, even if the surrounding climate changes.
 const prior=record.survey?.['sand/'+i+'/'+j]?.name,oldKind=prior?landKinds.findIndex(suffix=>prior.endsWith(' '+suffix)):-1;
 const mix=frontierMix(x,z),roll=tileNoise(i,j,3);
 let kind=Math.floor(roll*5);
 if(oldKind>=0)kind=oldKind;
 else if(Math.abs(mix)>.68&&tileNoise(i,j,210)<.69)kind=mix>0?5:6;
 else if(Math.hypot(x,z)>220){
  const climate=groundBiome(x,z);
  if(climate==='wood')kind=roll<.52?3:roll<.83?2:0;
  if(climate==='chalk')kind=roll<.53?1:roll<.77?2:4;
 }
 return {id:'sand/'+i+'/'+j,x,z,kind,name:epithets[Math.floor(tileNoise(i,j,4)*epithets.length)]+' '+landKinds[kind],scale:.83+tileNoise(i,j,5)*.49,count:4+Math.floor(tileNoise(i,j,6)*4),angle:tileNoise(i,j,7)*Math.PI*2};
}
const drySaltTint=new THREE.Color(0xdcd0b0),wetPeatTint=new THREE.Color(0x424d47),chalkBedTint=new THREE.Color(0x857c86);
// The survey grid is authoritative for boots and props. Rendering picks samples
// from it, spending triangles on crests and the near bank before flat ground.
const terrainPatch=8,terrainPatches=4;
let lastGroundCellX,lastGroundCellZ;
function sampleTerrain(t){
 const side=groundGrid+1;
 t.heights=new Float32Array(side*side);
 t.tint=new Uint8Array(3*side*side);
 t.protectedGround=new Uint8Array(side*side);
 const color=new THREE.Color();
 for(let iz=0;iz<side;iz++)for(let ix=0;ix<side;ix++){
 const x=(t.i-.5)*tileSize+ix*groundPitch,z=(t.j-.5)*tileSize+iz*groundPitch;
 const v=iz*side+ix,y=terrainVertex(x,z,t.site);t.heights[v]=y;
 const climate=latitude(x,z),wet=blendAt(climate,300,405),chalk=blendAt(climate,595,710);
 color.copy(sandColor).lerp(peatColor,wet).lerp(chalkColor,chalk);
 // The pan floor dries pale; peat darkens at the waterline; chalk exposes darker beds.
 const salt=(1-wet)*(1-blendAt(y,.25,1.4));
 color.lerp(drySaltTint,salt*.43);
 const damp=wet*(1-chalk)*(1-blendAt(y,.25,1.3));
 color.lerp(wetPeatTint,damp*.55);
 const bed=chalk*(1-blendAt(Math.abs(Math.sin(y*1.17)),.08,.42));
 color.lerp(chalkBedTint,bed*.36);
 const mix=frontierMix(x,z);
 if(mix)color.lerp(mix>0?basaltTint:orchardTint,Math.abs(mix)*(.83+.08*Math.sin(y*.97)));
 shadeRuinGround(color,x,z);
 const k=.95+.05*Math.sin(z*.22+x*.095+.8*Math.sin(x*.07));
 t.tint[v*3]=Math.round(color.r*k*255);t.tint[v*3+1]=Math.round(color.g*k*255);t.tint[v*3+2]=Math.round(color.b*k*255);
 const shore=lakeDistance(x,z);
 t.protectedGround[v]=(shore>.70&&shore<1.30)||evaluationPathClearance(x,z)||sites.some(s=>Math.abs(x-s.x)<15&&Math.abs(z-s.z)<15);
 }
 const mat=new THREE.MeshLambertMaterial({vertexColors:true,map:rippleTexture(),flatShading:true});
 t.ground=new THREE.Mesh(new THREE.BufferGeometry(),mat);
 t.ground.position.set(t.i*tileSize,0,t.j*tileSize);t.ground.userData.temporary=true;t.root.add(t.ground);
}
function terrainDetail(t,cx,cz){
 const levels=[];
 for(let iz=0;iz<terrainPatches;iz++)for(let ix=0;ix<terrainPatches;ix++){
  const width=terrainPatch*groundPitch;
  const x=(t.i-.5)*tileSize+(ix+.5)*width,z=(t.j-.5)*tileSize+(iz+.5)*width;
  const distance=Math.max(Math.abs(x-cx),Math.abs(z-cz))-width*.5;
  levels.push(distance<19?0:distance<60?1:distance<115?2:3);
 }
 const key=levels.join('');
 if(t.detailKey===key)return;
 t.detailKey=key;
 const side=groundGrid+1,heights=t.heights,corners=new Uint8Array(side*side),leaves=[];
 const sample=(x,z)=>z*side+x;
 // Every tile keeps its boundary samples, so adjacent trees can choose detail independently.
 for(let i=0;i<side;i++){
  corners[sample(0,i)]=corners[sample(groundGrid,i)]=corners[sample(i,0)]=corners[sample(i,groundGrid)]=1;
 }
 function subdivide(x,z,size,level){
  const a=sample(x,z),b=a+size,c=a+side*size,d=c+size;
  let split=size>[1,4,8,8][level];
  const limit=[0,.20,.48,.95][level];
  if(!split&&size>1){
   for(let j=0;j<=size&&!split;j++)for(let i=0;i<=size;i++){
    const k=a+j*side+i,u=i/size,v=j/size;
    const predicted=u+v<=1?heights[a]*(1-u-v)+heights[b]*u+heights[c]*v:
     heights[d]*(u+v-1)+heights[b]*(1-v)+heights[c]*(1-u);
    if(Math.abs(predicted-heights[k])>limit||(size>2&&t.protectedGround[k])){split=true;break}
   }
  }
  if(split){
   const half=size/2;
   subdivide(x,z,half,level);subdivide(x+half,z,half,level);
   subdivide(x,z+half,half,level);subdivide(x+half,z+half,half,level);
  }else{
   corners[a]=corners[b]=corners[c]=corners[d]=1;
   leaves.push([x,z,size]);
  }
 }
 for(let j=0;j<terrainPatches;j++)for(let i=0;i<terrainPatches;i++)
  subdivide(i*terrainPatch,j*terrainPatch,terrainPatch,levels[j*terrainPatches+i]);
 const pos=[],uv=[],colors=[],indices=[],mapping=new Int16Array(side*side).fill(-1);
 function vertex(k){
  if(mapping[k]>=0)return mapping[k];
  const x=(k%side)*groundPitch-tileSize/2,z=Math.floor(k/side)*groundPitch-tileSize/2;
  const index=pos.length/3;pos.push(x,heights[k],z);
  uv.push((t.i*tileSize+x)/230,-(t.j*tileSize+z)/244);
  colors.push(t.tint[3*k],t.tint[3*k+1],t.tint[3*k+2]);mapping[k]=index;return index;
 }
 for(const [x,z,size] of leaves){
  const edge=[];
  function add(i,j){const k=sample(i,j);if(corners[k])edge.push(vertex(k))}
  for(let n=0;n<size;n++)add(x,z+n);
  for(let n=0;n<size;n++)add(x+n,z+size);
  for(let n=0;n<size;n++)add(x+size,z+size-n);
  for(let n=0;n<size;n++)add(x+size-n,z);
  if(edge.length===4)indices.push(edge[0],edge[1],edge[3],edge[1],edge[2],edge[3]);
  else{
   // Neighbours left an extra vertex on this edge. Fan to every one of them.
   const middle=vertex(sample(x+size/2,z+size/2));
   for(let n=0;n<edge.length;n++)indices.push(middle,edge[n],edge[(n+1)%edge.length]);
  }
 }
 const g=new THREE.BufferGeometry();g.setIndex(indices);
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
 g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
 g.setAttribute('color',new THREE.Uint8BufferAttribute(colors,3,true));
 g.computeVertexNormals();g.computeBoundingSphere();t.ground.geometry.dispose();t.ground.geometry=g;
}
function buildLandmark(s,root,bodies){
 const g=group(s.x,sandHeight(s.x,s.z)-.12,s.z,root);g.rotation.y=s.angle;g.scale.setScalar(s.scale);
 const parts={g},stone=0x987d62,bone=0xdfc69b,brass=0x967d46;
 const block=(x,y,z,w,h,d,c=stone)=>{
 const m=(s.kind===0||s.kind===5)?cutStone(x,y,z,w,h,d,c,g,h>2?"ashlar":"monolith"):box(x,y,z,w,h,d,c,g);
 if(h>=1&&y-h/2<1.2){
 const cs=Math.cos(s.angle),sn=Math.sin(s.angle);
 solid(s.x+(cs*x+sn*z)*s.scale,s.z+(cs*z-sn*x)*s.scale,w*s.scale,d*s.scale,s.angle);bodies.push(obstacles.at(-1));
 }return m;
 };
 if(s.kind===0){
 for(let i=0;i<s.count;i++){
 const x=(i-s.count/2)*3.2;
 aqueductPier(g,x,i%4);
 const base=passagePoint(g,x*s.scale,0);
 bodies.push(solid(base.x,base.z,.95*s.scale,1.7*s.scale,s.angle));
 if(i===s.count-1)break;
 for(const side of [-1,1])block(x+1.6+side*.91,5.75,0,2.12,.86,1.7).rotation.z=-side*.43;
 const cap=block(x+1.6,6.7,0,3.25,.85,1.85);
 if(i===Math.floor(s.angle*13)%(s.count-1)){
  cap.position.z+=.48;cap.position.y+=.12;cap.rotation.z=-.19;
 }
 }
 const center=(Math.floor(s.count/2)-s.count/2)*3.2+1.6;
 parts.grate=group(center,0,0,g);
 for(let i=0;i<6;i++)box((i-2.5)*.34,1.15,0,.17,2.3,.24,brass,parts.grate);
 box(0,2.1,0,2.05,.23,.26,brass,parts.grate);
 parts.flow=box(center,.08,-2.05,1.75,.13,4.6,0x659497,g);
 const cs=Math.cos(s.angle),sn=Math.sin(s.angle);
 parts.gateBody=solid(s.x+center*cs*s.scale,s.z-center*sn*s.scale,1.98*s.scale,.27*s.scale,s.angle);
 bodies.push(parts.gateBody);
 }else if(s.kind===1){
 parts.ribs=[];
 for(let i=0;i<s.count+2;i++){
 const z=(i-s.count/2)*1.6,h=2+2*Math.sin(Math.PI*(i+1)/(s.count+3));
 rock(0,.4,z,1,.8,1.4,bone,g);
 for(const side of [-1,1]){
 rock(side*1.45,h*.45,z,.51,h*.68,.42,bone,g).rotation.z=-side*.35;
 const tip=rock(side*1.92,h,z,.34,h*.49,.35,bone,g);tip.rotation.z=side*.41;parts.ribs.push(tip);
 }}
 }else if(s.kind===2){
 for(let i=0;i<s.count+1;i++){
 const x=(i-s.count*.5)*1.35,h=3+(i*3%7);
 block(x,h/2,0,1.04,h,1.15,brass);block(x,h-.8,.59,.5,.6,.08,0x302e28);
 }block(0,.5,0,s.count*1.6,1,2.6);
 }else if(s.kind===3){
 parts.lamps=[];rock(0,.3,0,6,.5,4,0x547b77,g);
 for(let i=0;i<s.count;i++){
 const a=i*turn/s.count,x=5*Math.cos(a),z=3.3*Math.sin(a);
 block(x,1.12,z,.4,3,.4);const flame=rock(x,2.8,z,.47,.77,.47,0xf5b774,g);flame.material.emissive.setHex(0xa55b2a);parts.lamps.push(flame);
 }
 }else if(s.kind===4){
 const ring=mesh(geo('bronze-wheel',()=>new THREE.TorusGeometry(3.1,.34,5,16)),brass,0,4,0,g);ring.rotation.x=.23;
 block(0,2,0,.56,6.8,.62);block(0,1,0,2.5,2,2.5);
 for(let i=0;i<s.count;i++)block(-4+i*1.25,.17,2,.48,.34,1.8,bone);
 parts.needle=group(0,4,0,g);
 box(0,0,-1.45,.16,.12,3,brass,parts.needle);
 const point=cone(0,0,-2.94,.29,.69,brass,4,parts.needle);point.rotation.x=-Math.PI/2;
 }else if(s.kind===5){
  for(const side of [-1,1])block(side*1.45,1.49,-1.3,.82,3.08,2.8,0x57515a);
  block(0,3,-1.3,3.72,.73,2.95,0x625a5e);block(0,1.35,-2.66,3.7,2.8,.51,0x4c4952);
  block(0,.27,-.74,2.8,.56,2.7,0x34323b);parts.fire=group(0,.59,-.46,g);
  for(let i=0;i<13;i++)rock(Math.sin(i*2.4)*.97,.08+Math.cos(i)*.06,-(i%3)*.27,.32,.21,.23,i%2?0xd96936:0xe8a551,parts.fire);
  parts.shutter=group(0,1.75,.25,g);
  for(let n=0;n<7;n++)box((n-3)*.29,0,0,.26,2.5,.15,0x68616a,parts.shutter);
  box(0,0,0,2.15,.13,.16,brass,parts.shutter);
  parts.handle=box(1.97,1.25,.65,.16,1.36,.18,brass,g);
  rock(1.97,1.86,.65,.2,.21,.17,0xc28e61,g);
  const barrel=geo('kiln flue',()=>new THREE.CylinderGeometry(.54,.83,2.31,8));
  mesh(barrel,0x786768,-.6,4.35,-1.66,g);
  const lip=mesh(geo('kiln coping',()=>new THREE.TorusGeometry(.56,.115,4,8)),0xb59b86,-.6,5.5,-1.66,g);lip.rotation.x=Math.PI/2;
  const soot=mesh(geo('flue soot',()=>new THREE.CircleGeometry(.49,8)),0x29252c,-.6,5.505,-1.66,g);soot.rotation.x=-Math.PI/2;
  for(const side of [-1,1]){
   // Uprights and cap retain the raised door. Its weight travels up the outer rail.
   block(side*1.21,3.05,.27,.23,4.98,.32,0x766c69);
   block(side*2.02,.36,-1.19,.57,.74,2.71,0x827a76);
   for(let k=0;k<3;k++)box(side*1.88,1.16+k*.69,-1.2,.11,.075,2.72,0xaa8e77,g);
  }
  block(0,5.43,.24,2.74,.28,.45,0x968576);
  box(1.94,1.12,.24,.42,.37,.78,0x605657,g);
  parts.weight=box(1.57,4.62,.25,.34,.57,.34,0xc7ab88,g);
  for(let k=0;k<5;k++)rock(-2.15-k*.42,.22,-1.3+Math.sin(k*2)*.78,.52,.35,.57,0x655d61,g);
 }else{
  block(0,1.73,-1.7,.81,3.7,.89,0x847662);parts.bough=group(0,3.25,-1.7,g);
  for(const side of [-1,1]){
   box(side*.95,.41,0,2.4,.33,.42,0x988878,parts.bough).rotation.z=side*.39;
   for(let n=0;n<4;n++){
    const x=side*(1.32+n*.42),z=(n%2?-.8:.62);
    box(x,.99+n*.08,z*.53,.16,.28,1.33,0x988677,parts.bough).rotation.x=side*.22;
    rock(x,1.3+n*.13,z,.84,.41,.76,n%2?0xaab09f:0xc2c2a6,parts.bough);
    rock(x+.2,.88+n*.08,z,.14,.25,.16,0xc59052,parts.bough);
   }
  }
  // A picking stage built into the fork, with pegged ladder, braces and chute legs.
  for(const x of [-1.5,1.5]){
   box(x,1.05,-2.85,.19,2.2,.19,0x716653,g);
   box(x,1.58,-2.23,.13,1.55,.17,0x8d7960,g).rotation.x=-.77;
  }
  for(let n=0;n<6;n++)box(0,2.12,-3.1+n*.26,3.3,.12,.23,0x9d855f,g);
  const ladder=group(-1.27,0,-1.05,g);ladder.rotation.x=-.33;
  for(const side of [-1,1])box(side*.29,1.15,0,.09,2.4,.09,0x9e896a,ladder);
  for(let n=0;n<6;n++)box(0,.27+n*.35,0,.57,.085,.08,0xb19971,ladder);
  for(const side of [-1,1])box(1.7+side*.37,.38,.35,.1,.74,.1,0x7f6952,g);
  parts.pod=group(1.7,3.71,-.92,g);
  parts.husks=[-1,1].map(side=>rock(side*.12,0,0,.31,.59,.38,0xc59147,parts.pod));
  parts.kernel=rock(1.7,.19,3.22,.13,.18,.14,0xdcc9a2,g);
  // The wooden grading chute delivers the seed to the lower, far end.
  for(const side of [-1,1])block(1.7+side*.52,.66,1,.15,.28,4,0x8b775b).rotation.x=.16;
  block(1.7,.55,1,1.01,.13,4,0x635a4a).rotation.x=.16;
 }
 // Retain a player's existing cairn when loading an older save.
 const old=record.survey[s.id];if(old?.legacyCairn||(old?.marked&&old.mechanism===undefined))box(0,.9,3,.72,1.8,.76,bone,g);
 return parts;
}
function mechanismPose(t){
 const {site:s,parts}=t,e=record.survey[s.id],state=e?.mechanism??0;
 const progress=Math.max(0,Math.min(1,(elapsed-t.started)/.9));
 const ease=progress*progress*(3-2*progress),value=THREE.MathUtils.lerp(t.previous,state,ease);
 switch(s.kind){
 case 0:
  parts.grate.position.y=2.7*value;parts.flow.visible=value>.05;parts.flow.scale.z=4.6*Math.max(.001,value);
  // Lift the collision footprint clear along with the grate.
  const open=value>.77;
  if(open!==!!parts.open){
   parts.open=open;
   if(open)obstacles=obstacles.filter(o=>o!==parts.gateBody);
   else obstacles.push(parts.gateBody);
  }
  break;
 case 1:
  parts.ribs.forEach((rib,i)=>{const side=i%2?1:-1;
   rib.rotation.z=side*(.41+(i===t.plucked?.24:.035)*Math.sin(progress*29-i*.62)*(1-progress));
  });break;
 case 3:parts.lamps.forEach((lamp,i)=>{
   lamp.visible=!!((e?.wicks??1)&(1<<i));lamp.scale.y=.77+(i===t.wick?Math.sin(progress*16)*(1-progress)*.32:0);
  });break;
 case 4:{
  const toward=Math.atan2(s.x-peak.x,s.z-peak.z)-s.angle;
  parts.needle.rotation.y=toward+(1-value)*Math.PI*.72;break;
 }
 case 5:parts.shutter.position.y=1.75+value*2.13;parts.fire.visible=value>.12;parts.handle.rotation.x=.85*value-.4;parts.weight.position.y=4.62-value*2.15;break;
 case 6:{
  parts.bough.rotation.z=state===1?Math.sin(progress*25)*(1-progress)*.13:0;
  const drop=state===2?1:progress,fall=Math.min(1,drop/.48),roll=Math.max(0,(drop-.48)/.52);
  parts.pod.position.set(1.7,state?3.71-2.68*fall*fall-.6*roll:3.71,state?-.92+roll*4.1:-.92);
  parts.pod.rotation.x=state?roll*7:0;
  const split=state===2?(t.previous===2?1:ease):0;
  parts.husks.forEach((h,i)=>{const side=i?1:-1;h.position.x=side*(.12+split*.4);h.rotation.z=-side*split*.95});
  parts.kernel.visible=state===2;break;
 }}
}
function landmarkLabel(s){
 const state=record.survey[s.id]?.mechanism||0;
 return 'E · '+[state?'Lower sluice':'Raise sluice','Pluck rib','Sound pipe','Light next wick',state?'Turn dial away':'Sight the tower',state?'Close damper':'Draw kiln damper',state===1?'Crack windfall':state===2?'Tap empty husk':'Shake seed bough'][s.kind];
}
function useLandmark(t,part){
 const {site:s}=t,entry=record.survey[s.id];if(!entry)return;
 if(elapsed-t.started<.9&&s.kind!==2)return;
 // The sluice can be operated from either side. Let a player standing directly
 // beneath it step clear before lowering the bars.
 if(s.kind===0&&entry.mechanism){
  const b=t.parts.gateBody,dx=hero.position.x-b.x,dz=hero.position.z-b.z;
  if(Math.abs(dx*b.cos-dz*b.sin)<b.w/2+.35&&Math.abs(dx*b.sin+dz*b.cos)<b.d/2+.35)return;
 }
 if(entry.marked&&entry.mechanism===undefined)entry.legacyCairn=true;
 t.previous=entry.mechanism||0;t.started=elapsed;
 if(s.kind===2)soundOrganPipe(s);
 else if(s.kind===3){t.wick=part;entry.wicks=(entry.wicks??1)^(1<<part);entry.mechanism=1}
 else if(s.kind===1){t.plucked=part;entry.mechanism=1}

 else if(s.kind===6)entry.mechanism=Math.min(2,t.previous+1);
 else entry.mechanism=1-t.previous;
 if(s.kind!==2)tone(s.kind===1?127+Math.floor(part/2)*29:[88,183,0,427,210,72,246][s.kind],s.kind===1?1.1:.48,s.kind===5?'triangle':'sine');
 entry.marked=true;entry.mechanism??=1;saveBasin();mechanismPose(t);
}
function streamTiles(p){
 const i=Math.floor(p.x/tileSize+.5),j=Math.floor(p.z/tileSize+.5);
 const cellX=Math.floor(p.x/12),cellZ=Math.floor(p.z/12),focusX=(cellX+.5)*12,focusZ=(cellZ+.5)*12;
 if(cellX===lastGroundCellX&&cellZ===lastGroundCellZ&&i===tileX&&j===tileZ)return;
 lastGroundCellX=cellX;lastGroundCellZ=cellZ;
 if(i===tileX&&j===tileZ){
  for(const t of loadedTiles.values())terrainDetail(t,focusX,focusZ);
  return;
 }
 prepareTerrainFrontier(i,j);tileX=i;tileZ=j;
 for(const [key,t] of loadedTiles)if(Math.abs(t.i-i)>2||Math.abs(t.j-j)>2){
 grassPatches.delete(t.root);world.remove(t.root);t.root.traverse(o=>{if(o.userData.grass)o.geometry.dispose();if(o.isInstancedMesh)o.dispose();if(o.userData.waterSurface)o.geometry.dispose();if(o.userData.temporary){o.geometry.dispose();o.material.dispose()}});
 if(t.bodies.length)obstacles=obstacles.filter(o=>!t.bodies.includes(o));
 if(t.controls)targets=targets.filter(o=>!t.controls.includes(o));loadedTiles.delete(key);
 }
 for(let a=i-2;a<=i+2;a++)for(let b=j-2;b<=j+2;b++){
 const key=a+','+b,existing=loadedTiles.get(key);if(existing){terrainDetail(existing,focusX,focusZ);continue}
 const root=group(),s=remoteSite(a,b),t={i:a,j:b,root,site:s,bodies:[]};sampleTerrain(t);terrainDetail(t,focusX,focusZ);loadedTiles.set(key,t);dressRegion(a,b,root,t.bodies);
 if(!s)continue;
 t.parts=buildLandmark(s,root,t.bodies);t.started=-10;t.previous=record.survey[s.id]?.mechanism||0;mechanismPose(t);
 t.trail=group(0,0,0,root);
 for(let k=0;k<4;k++)rock(0,0,0,.56,.24+k*.06,.44,0xc4b299,t.trail);
 layTrail(t);
 t.controls=[];
 const control=(x,z,r,label,part)=>{
  const cs=Math.cos(s.angle),sn=Math.sin(s.angle);
  target(s.x+(x*cs+z*sn)*s.scale,s.z+(z*cs-x*sn)*s.scale,label,()=>useLandmark(t,part),r*s.scale);
  t.controls.push(targets.at(-1));
 };
 if(s.kind===3){
  for(let n=0;n<s.count;n++){
   const a=n*turn/s.count;
   control(5*Math.cos(a),3.3*Math.sin(a),2.6,()=>t.parts.lamps[n].visible?'E · Snuff wick':'E · Light wick',n);
  }
 }else if(s.kind===1){
  t.parts.ribs.forEach((rib,n)=>control(rib.position.x,rib.position.z,2.2,()=>landmarkLabel(s),n));
 }else{
  const x=s.kind===5?1.97:s.kind===6?1.7:0;
  control(x,3,s.kind===2?Math.hypot(s.count*.675,3)+1:3.2,()=>landmarkLabel(s));
 }
 t.target=t.controls[0];
 }
}
function layTrail(t){
 const entry=record.survey[t.site.id],trail=t.trail;
 trail.visible=!!entry?.trail;
 if(!trail.visible)return;
 trail.children.forEach((stone,i)=>{
 const r=8+i*2.7,x=t.site.x+r*Math.sin(entry.trail.angle),z=t.site.z+r*Math.cos(entry.trail.angle);
 stone.position.set(x,sandHeight(x,z)+.09,z);
 });
}
function surveyDesert(p){
 streamTiles(p);
 for(const t of loadedTiles.values())if(t.site&&t.started>=0){
  mechanismPose(t);if(elapsed-t.started>=.91)t.started=-10;
 }
 const nearby=sites.find(s=>Math.hypot(p.x-s.x,p.z-s.z)<13)||
 (Math.hypot(p.x-peak.x,p.z-peak.z)<19?{...peak,name:'Semaphore exchange',id:'peak'}:null);
 let s=nearby;
 if(!s)for(const t of loadedTiles.values())if(t.site&&Math.hypot(p.x-t.site.x,p.z-t.site.z)<14){s=t.site;break}
 if(currentLandmark&&currentLandmark!==s?.id){
 const last=record.survey[currentLandmark];
 if(last?.approach!==undefined){
 last.trail={angle:last.approach};delete last.approach;saveBasin();
 const t=[...loadedTiles.values()].find(t=>t.site?.id===currentLandmark);if(t)layTrail(t);
 }}
 if(s&&currentLandmark!==s.id){
 const known=record.survey[s.id];currentLandmark=s.id;
 if(!known){record.survey[s.id]={name:s.name,x:s.x,z:s.z};saveBasin()}
 if(s.kind!==undefined){record.survey[s.id].approach=Math.atan2(p.x-s.x,p.z-s.z);$('area').textContent=s.name;}
 }else if(!s&&currentLandmark){
 currentLandmark=null;if(!visit)$('area').textContent=Math.hypot(p.x,p.z)>105?'The outer sands':'The salt basin';
 }
}
function openChart(){
 resetOrbit();
 overlay='chart';keys.clear();const dialog=$('chart');dialog.showModal();
 if(!record.survey[chartSelection])chartSelection='shore';
 drawChart();
}
function cycleChart(offset){
 const ids=Object.keys(record.survey);
 chartSelection=ids[(ids.indexOf(chartSelection)+offset+ids.length)%ids.length];drawChart();
}
function closeChart(){rememberMapStop();overlay='';$('chart').close();keys.clear();$('closechart').blur()}
function drawChart(){
 const c=$('mapcanvas'),ctx=c.getContext('2d'),p=hero.position,d=record.survey[chartSelection],w=c.width,h=c.height;
 $('chartname').textContent=d.name;
 const midX=(p.x+d.x)/2,midZ=(p.z+d.z)/2;
 const scale=Math.min(2.1,(w-160)/(Math.abs(p.x-d.x)||1),(h-86)/(Math.abs(p.z-d.z)||1));
 const X=x=>w/2+(x-midX)*scale,Z=z=>h/2+(z-midZ)*scale;
 ctx.fillStyle='#20231f';ctx.fillRect(0,0,w,h);ctx.strokeStyle='#424537';
 const spacing=Math.pow(2,Math.ceil(Math.log2(48/scale)));
 for(let x=Math.floor((midX-w/2/scale)/spacing)*spacing;X(x)<w;x+=spacing){ctx.beginPath();ctx.moveTo(X(x),0);ctx.lineTo(X(x),h);ctx.stroke()}
 for(let z=Math.floor((midZ-h/2/scale)/spacing)*spacing;Z(z)<h;z+=spacing){ctx.beginPath();ctx.moveTo(0,Z(z));ctx.lineTo(w,Z(z));ctx.stroke()}
 ctx.strokeStyle='#bb9d61';ctx.setLineDash([3,6]);ctx.beginPath();ctx.moveTo(X(p.x),Z(p.z));ctx.lineTo(X(d.x),Z(d.z));ctx.stroke();ctx.setLineDash([]);
 for(const s of Object.values(record.survey)){ctx.fillStyle='#bb9d61';ctx.fillRect(X(s.x)-2,Z(s.z)-2,5,5)}
 ctx.font='18px Survey, serif';ctx.fillStyle='#ffdf9c';ctx.fillText(d.name,Math.min(w-ctx.measureText(d.name).width-4,X(d.x)+8),Z(d.z)-9);
 ctx.save();ctx.translate(X(p.x),Z(p.z));ctx.rotate(-viewAngle);ctx.fillStyle='#a4d6c6';ctx.beginPath();ctx.moveTo(0,-8);ctx.lineTo(5,6);ctx.lineTo(0,3);ctx.lineTo(-5,6);ctx.fill();ctx.restore();
 ctx.fillStyle='#f3e2bb';ctx.fillText('N ↑',12,22);
 const dx=d.x-p.x,dz=d.z-p.z,dir=['N','NE','E','SE','S','SW','W','NW'][(Math.round(Math.atan2(dx,-dz)/(Math.PI/4))+8)%8];
 $('maplegend').textContent='You ◆   ·   '+Math.round(Math.hypot(dx,dz))+' paces '+dir+' to '+d.name;
}
document.getElementById('closechart').onclick=closeChart;
document.getElementById('chart').oncancel=e=>{e.preventDefault();closeChart()};

document.getElementById('chartprev').onclick=()=>cycleChart(-1);
document.getElementById('chartnext').onclick=()=>cycleChart(1);
