'use strict';
// The field camera takes twelve follow readings per second. The orbit dial and obstruction arm run every frame.
const fieldCamera={
 actor:null,beat:0,height:0,x:0,z:0,arm:9,goal:new THREE.Vector3(),origin:new THREE.Vector3(),
 line:new THREE.Vector3(),center:new THREE.Vector3(),ray:new THREE.Raycaster(),nearby:[],hits:[],
 scanAt:0,scanX:0,scanZ:0
};
function collectCameraScenery(p){
 const c=fieldCamera,skip=new Set([hero,hopper?.root,conductor?.home?.root,conductor?.guest?.root,lakeHorizon,lakeside?.reflection]);
 for(const tile of loadedTiles.values()){
  const {i,j}=tile;
  if(Math.abs(i*tileSize-p.x)>tileSize*.5+16||Math.abs(j*tileSize-p.z)>tileSize*.5+16)skip.add(tile.root);
 }
 c.nearby.length=0;
 function visit(node){
  if(!node.visible||skip.has(node)||node.userData.grass)return;
  if(node.isMesh){
   if(node.material.transparent||node.userData.temporary)return;
   node.updateWorldMatrix(true,false);
   if(node.isInstancedMesh){if(!node.boundingSphere)node.computeBoundingSphere()}
   else if(!node.geometry.boundingSphere)node.geometry.computeBoundingSphere();
   const sphere=node.isInstancedMesh?node.boundingSphere:node.geometry.boundingSphere;
   const radius=sphere.radius*node.matrixWorld.getMaxScaleOnAxis();
   if(radius<.47)return;
   c.center.copy(sphere.center).applyMatrix4(node.matrixWorld);
   if(Math.hypot(c.center.x-p.x,c.center.z-p.z)<radius+14)c.nearby.push(node);
  }else for(const child of node.children)visit(child);
 }
 visit(world);c.scanAt=elapsed+.22;c.scanX=p.x;c.scanZ=p.z;
}
function fieldView(dt){
 if(sightCamera(dt))return;
 const c=fieldCamera,p=hero.position;
 const cut=c.actor!==hero||Math.hypot(c.x-p.x,c.z-p.z)>16;
 if(cut){
  c.actor=hero;c.x=p.x;c.z=p.z;c.height=p.y;c.goal.copy(p);c.beat=0;c.arm=9;
 }
 c.beat-=dt;
 if(c.beat<=0||cut){
  c.beat=1/12;
  // Heel strikes and shallow dune corrugations fit inside the vertical dead band.
  if(Math.abs(p.y-c.goal.y)>.24)c.goal.y=p.y;
  if(Math.hypot(p.x-c.goal.x,p.z-c.goal.z)>.21){c.goal.x=p.x;c.goal.z=p.z}
 }
 const follow=1-Math.exp(-8*dt);
 c.x+=(c.goal.x-c.x)*follow;c.z+=(c.goal.z-c.z)*follow;
 c.height=THREE.MathUtils.clamp(c.height+(c.goal.y-c.height)*(1-Math.exp(-4.2*dt)),p.y-.75,p.y+.75);
 const sx=Math.sin(viewAngle),sz=Math.cos(viewAngle);
 c.origin.set(p.x,p.y+1.55,p.z);
 c.line.set(c.x+sx*8.4,c.height+4.45,c.z+sz*8.4).sub(c.origin);
 const length=c.line.length();c.line.divideScalar(length);
 let reach=length;
 for(let n=1;n<=8;n++){
  const t=length*n/8,x=c.origin.x+t*c.line.x,z=c.origin.z+t*c.line.z;
  if(c.origin.y+t*c.line.y<sandHeight(x,z)+.45){reach=Math.max(.46,t-length/8);break}
 }
 if(cut||elapsed>=c.scanAt||Math.hypot(p.x-c.scanX,p.z-c.scanZ)>2)collectCameraScenery(p);
 c.ray.set(c.origin,c.line);c.ray.far=reach+.27;c.hits.length=0;
 c.ray.intersectObjects(c.nearby,false,c.hits);
 if(c.hits.length)reach=Math.min(reach,Math.max(.38,c.hits[0].distance-.27));
 // Collapse the boom immediately at a wall. Ease back out when its far side clears.
 c.arm=reach<c.arm||cut?reach:THREE.MathUtils.lerp(c.arm,reach,1-Math.exp(-3.5*dt));
 camera.position.copy(c.origin).addScaledVector(c.line,c.arm);
 camera.lookAt(c.x-sx*2.8,c.height+1.32,c.z-sz*2.8);
}

const orbitInput={key:null,start:0,base:0,target:null,heldPath:null};
function beginOrbit(key){
 const o=orbitInput;
 if(key==='c'){
  o.key=null;o.target=viewAngle+arcDelta(hero.rotation.y,viewAngle);
 }else{
  o.base=o.target??viewAngle;o.start=performance.now();o.key=key;o.target=null;
 }
 const x=Number(keys.has('d')||keys.has('arrowright'))-Number(keys.has('a')||keys.has('arrowleft'));
 const z=Number(keys.has('s')||keys.has('arrowdown'))-Number(keys.has('w')||keys.has('arrowup'));
 if(x||z)o.heldPath??={x,z,angle:viewAngle};
}
function releaseOrbit(key){
 const o=orbitInput;if(key!==o.key)return;
 if(performance.now()-o.start<=190)o.target=o.base+(key==='q'?1:-1)*Math.PI/6;
 o.key=null;
}
function resetOrbit(){
 orbitInput.key=null;orbitInput.target=null;orbitInput.heldPath=null;
}
function advanceOrbit(dt,x,z){
 const o=orbitInput;
 if(o.heldPath&&(x!==o.heldPath.x||z!==o.heldPath.z))o.heldPath=null;
 if(o.key&&keys.has(o.key)){
  const long=performance.now()-o.start>190;
  if(long)o.heldPath=null;
  viewAngle+=(o.key==='q'?1:-1)*dt*(long?1.9:1.45);
 }else if(o.target!==null){
  const delta=arcDelta(o.target,viewAngle),step=Math.min(Math.abs(delta),dt*4.9);
  viewAngle+=Math.sign(delta)*step;
  if(Math.abs(delta)<=step)o.target=null;
 }
 return o.heldPath?.angle??viewAngle;
}