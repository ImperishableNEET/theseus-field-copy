'use strict';
// Contact is drawn as a tiny changing cutout, like a hand-painted effects cel.
// One mesh at the actual crossing of blade and target; no screen-space flash.
const contactInk=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide});
const contactDirection=new THREE.Vector3(),shieldInkPoint=new THREE.Vector3(),inkBursts=[];
function contactCel(hard,frame){
 return geo('impact cel/'+Number(hard)+'/'+frame,()=>{
  const vertices=[],colors=[],ink=new THREE.Color();
  function shard(ax,ay,bx,by,cx,cy,tint){
   vertices.push(ax,ay,0,bx,by,0,cx,cy,0);
   ink.setHex(tint);
   for(let i=0;i<3;i++)colors.push(ink.r,ink.g,ink.b);
  }
  const rays=hard?[[.82,.72],[-.60,.84],[-.89,-.36],[.33,-.66]]:[[.57,.68],[-.50,.61],[-.41,-.38]];
  for(let i=0;i<rays.length;i++){
   const [x,y]=rays[i],n=Math.hypot(x,y),near=frame===0?.015:.16+frame*.16,
    far=frame===0?.49:frame===1?.87:.93,wide=(hard?.095:.14)*(1-frame*.24);
   shard(x*near-y/n*wide,y*near+x/n*wide,x*far,y*far,x*near+y/n*wide,y*near-x/n*wide,
    hard?(i%2?0xdfad61:0xffedba):(i%2?0xaf9777:0xdbcc9d));
  }
  if(hard&&!frame){shard(-.20,-.05,.04,.22,.16,-.06,0xfff5cf);shard(-.20,-.05,.16,-.06,-.01,-.19,0xffdd91)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.computeVertexNormals();return g;
 });
}
function emitContactCel(at,hard){
 if(inkBursts.length>=2){const old=inkBursts.shift();old.mesh.removeFromParent()}
 const mesh=new THREE.Mesh(contactCel(hard,0),contactInk);
 contactDirection.copy(camera.position).sub(at).normalize();
 mesh.position.copy(at).addScaledVector(contactDirection,.135);
 mesh.scale.setScalar(hard?.53:.40);mesh.quaternion.copy(camera.quaternion);
 world.add(mesh);inkBursts.push({world,mesh,hard,age:0,frame:0});
}
function flashShieldEdge(){
 rig.shield.localToWorld(shieldInkPoint.set(-.09,.04,-.12));emitContactCel(shieldInkPoint,true);
}
function tickContactCels(dt){
 tickSwordTrace(dt);
 for(let i=inkBursts.length-1;i>=0;i--){
  const b=inkBursts[i];b.age+=dt;
  if(b.age>=.147||b.world!==world){b.mesh.removeFromParent();inkBursts.splice(i,1);continue}
  const frame=Math.min(2,Math.floor(b.age*22));
  if(frame!==b.frame){b.frame=frame;b.mesh.geometry=contactCel(b.hard,frame)}
  b.mesh.quaternion.copy(camera.quaternion);
 }
}

// Four samples of the outer blade edge, stored in the world's coordinates.
const swordTraceRows=Array.from({length:5},()=>({a:new THREE.Vector3(),b:new THREE.Vector3(),t:0}));
const swordTraceVerts=new Float32Array(4*6*3);
const swordTraceGeo=new THREE.BufferGeometry();
swordTraceGeo.setAttribute('position',new THREE.BufferAttribute(swordTraceVerts,3).setUsage(THREE.DynamicDrawUsage));
const swordTraceInk=new THREE.MeshBasicMaterial({color:0xf9dc9b,side:THREE.DoubleSide,transparent:true,depthWrite:false});
const swordTraceMesh=new THREE.Mesh(swordTraceGeo,swordTraceInk);
swordTraceMesh.frustumCulled=false;
let swordTraceCount=0;
function clearSwordTrace(){
 swordTraceCount=0;swordTraceMesh.removeFromParent();
}
function markSwordTrace(base,tip){
 if(swordTraceMesh.parent!==world){clearSwordTrace();world.add(swordTraceMesh)}
 const last=swordTraceRows[swordTraceCount-1];
 if(last&&elapsed-last.t<.024)return;
 if(swordTraceCount===swordTraceRows.length){swordTraceRows.push(swordTraceRows.shift());swordTraceCount--}
 const next=swordTraceRows[swordTraceCount++];
 next.a.lerpVectors(base,tip,.70);next.b.copy(tip);next.t=elapsed;
 drawSwordTrace();
}
function tickSwordTrace(){
 if(swordTraceMesh.parent!==world){clearSwordTrace();return}
 while(swordTraceCount&&elapsed-swordTraceRows[0].t>.092){
  swordTraceRows.push(swordTraceRows.shift());swordTraceCount--;
 }
 if(swordTraceCount)drawSwordTrace();
 else clearSwordTrace();
}
function drawSwordTrace(){
 let cursor=0;
 for(let i=1;i<swordTraceCount;i++){
  const a=swordTraceRows[i-1],b=swordTraceRows[i];
  for(const point of [a.a,a.b,b.a,a.b,b.b,b.a]){
   swordTraceVerts[cursor++]=point.x;swordTraceVerts[cursor++]=point.y;swordTraceVerts[cursor++]=point.z;
  }
 }
 swordTraceGeo.setDrawRange(0,cursor/3);swordTraceGeo.attributes.position.needsUpdate=true;
 swordTraceInk.opacity=.30*Math.max(0,1-(elapsed-swordTraceRows[swordTraceCount-1].t)/.092);
}
