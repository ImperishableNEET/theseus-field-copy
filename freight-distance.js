'use strict';

const freightProxyPaint=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,flatShading:true});
const freightProxyLamp=new THREE.MeshBasicMaterial({color:0xeeb365,side:THREE.DoubleSide});
const freightCloseLamp=new THREE.MeshBasicMaterial({color:0xffc16b});
const freightViewMatrix=new THREE.Matrix4(),freightViewFrustum=new THREE.Frustum();
const freightViewSphere=new THREE.Sphere();

function freightProxy(parent,key,draw){
 const geometry=geo('freight district '+key,()=>{
  const xyz=[],rgb=[],indices=[],ink=new THREE.Color();
  function face(points,color){
   const n=xyz.length/3;ink.setHex(color);
   for(const point of points){xyz.push(...point);rgb.push(ink.r,ink.g,ink.b)}
   for(let i=1;i<points.length-1;i++)indices.push(n,n+i,n+i+1);
  }
  function block(x,y,z,w,h,d,color){
   const l=x-w/2,r=x+w/2,b=y-h/2,t=y+h/2,f=z+d/2,a=z-d/2;
   const p=[[l,b,f],[r,b,f],[r,t,f],[l,t,f],[l,b,a],[r,b,a],[r,t,a],[l,t,a]];
   for(const sides of [[0,1,2,3],[5,4,7,6],[1,5,6,2],[4,0,3,7],[3,2,6,7],[4,5,1,0]])
    face(sides.map(i=>p[i]),color);
  }
  const g=new THREE.BufferGeometry();
  draw(face,block);
  g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();return g;
 });
 const proxy=new THREE.Mesh(geometry,freightProxyPaint);parent.add(proxy);return proxy;
}
function freightTowerProxy(anchor,middle){
 const shell=group(0,0,0,anchor);
 freightProxy(shell,middle?'brake middle':'brake far',(face,block)=>{
  block(0,1.48,0,6.55,3.67,4.15,0x796452);
  for(const x of [-2.75,2.75])block(x,4.99,.04,.46,4.37,.51,0x565249);
  block(0,7.12,0,6.79,.42,.65,0x504f48);
  for(const side of [-1,1]){
   face([[0,4.28,-2.58],[0,4.28,2.58],[side*3.68,3.20,2.58],[side*3.68,3.20,-2.58]],side<0?0x9c693f:0x825137);
  }
  face([[-1.84,5.81,2.85],[1.84,5.81,2.85],[1.84,6.31,2.85],[-1.84,6.31,2.85]],0xc8a773);
  if(middle){
   block(0,-.01,0,7.2,.66,4.75,0x9c8669);
   face([[-.74,0,2.15],[.74,0,2.15],[.74,2.69,2.15],[-.74,2.69,2.15]],0x333a34);
   for(let i=0;i<8;i++){
    const a=i*Math.PI/4,b=(i+1)*Math.PI/4;
    const p=(theta,r)=>[2.57+Math.cos(theta)*r,4.58+Math.sin(theta)*r,2.67];
    face([p(a,.85),p(a,1.12),p(b,1.12),p(b,.85)],0xa94a33);
   }
   face([[1.56,4.52,2.68],[3.58,4.52,2.68],[3.58,4.64,2.68],[1.56,4.64,2.68]],0x963e2e);
   face([[2.51,3.57,2.68],[2.63,3.57,2.68],[2.63,5.59,2.68],[2.51,5.59,2.68]],0x963e2e);
  }else face([[1.59,4.58,2.68],[2.57,3.57,2.68],[3.55,4.58,2.68],[2.57,5.59,2.68]],0x9e4732);
 });
 return shell;
}
function freightShedProxy(anchor,middle){
 const shell=group(0,0,0,anchor);
 freightProxy(shell,middle?'shed middle':'shed far',(face,block)=>{
  const w=2.37;
  face([[-w,2.40,-1.43],[w,2.40,-1.43],[w,1.97,1.43],[-w,1.97,1.43]],0xa47d47);
  face([[-w,2.34,-1.43],[-w,2.40,-1.43],[-w,1.97,1.43],[-w,1.91,1.43]],0x6b553b);
  face([[w,2.34,-1.43],[w,1.91,1.43],[w,1.97,1.43],[w,2.40,-1.43]],0x735c40);
  face([[-w,1.89,1.43],[w,1.89,1.43],[w,1.98,1.43],[-w,1.98,1.43]],0x88663c);
  face([[-2.11,.11,-1.14],[2.11,.11,-1.14],[2.11,2.20,-1.14],[-2.11,2.20,-1.14]],0x493f31);
  if(middle){
   for(const x of [-2.325,2.325])for(const z of [-1.17,1.17])
    block(x,1, z,.14,2.12,.15,0x695444);
   block(0,.29,-.32,4.55,.38,1.23,0x795e40);
  }else{
   for(const x of [-2.325,2.325]){
    face([[x-.075,0,1.17],[x+.075,0,1.17],[x+.075,2.05,1.17],[x-.075,2.05,1.17]],0x695444);
   }
   face([[-2.27,.12,.28],[2.27,.12,.28],[2.27,.46,.28],[-2.27,.46,.28]],0x795e40);
  }
 });
 const lamp=new THREE.Group();lamp.position.set(1.71,1.59,-.79);shell.add(lamp);
 const square=geo('freight distant lamp pane',()=>new THREE.PlaneGeometry(.23,.31));
 lamp.add(new THREE.Mesh(square,freightProxyLamp));
 const side=new THREE.Mesh(square,freightProxyLamp);side.rotation.y=Math.PI/2;lamp.add(side);
 return {shell,lamp};
}
function buildFreightDistrictDetail(root,lift,shed,minor){
 function entry(detail,height,radius){
  const anchor=group(detail.position.x,detail.position.y,detail.position.z,root);
  anchor.quaternion.copy(detail.quaternion);
  detail.position.set(0,0,0);detail.quaternion.identity();anchor.add(detail);
  return {anchor,detail,height,radius,band:0,active:detail,lastSeen:elapsed};
 }
 const tower=entry(lift,3.55,5.9),receiver=entry(shed,1.2,3.25);
 tower.middle=freightTowerProxy(tower.anchor,true);
 tower.far=freightTowerProxy(tower.anchor,false);
 receiver.middleShed=freightShedProxy(receiver.anchor,true);
 receiver.farShed=freightShedProxy(receiver.anchor,false);
 receiver.middle=receiver.middleShed.shell;receiver.far=receiver.farShed.shell;
 for(const landmark of [tower,receiver]){
  landmark.middle.removeFromParent();landmark.far.removeFromParent();
 }
 return {sites:[tower,receiver,...minor.map(({group,height,radius})=>entry(group,height,radius))],
  lamps:[receiver.middleShed.lamp,receiver.farShed.lamp],clock:0,lit:false};
}
function updateFreightDistrictDetail(detail,dt,lit){
 if(lit!==detail.lit){detail.lit=lit;for(const lamp of detail.lamps)lamp.visible=lit}
 // Even a vacant shed needs its unlit default before the first graph switch.
 if(!dt){for(const lamp of detail.lamps)lamp.visible=lit;return}
 detail.clock-=dt;
 if(detail.clock>0)return;
 detail.clock=.10;
 camera.updateMatrixWorld();
 freightViewMatrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
 freightViewFrustum.setFromProjectionMatrix(freightViewMatrix);
 const p=hero.position;
 for(const site of detail.sites){
  const {anchor,radius,height}=site;
  const distance=Math.hypot(anchor.position.x-p.x,anchor.position.z-p.z);
  if(site.middle){
   const close=site.band===0?27:23,mid=site.band<=1?64:56,far=site.band<=2?138:126;
   site.band=distance<close?0:distance<mid?1:distance<far?2:3;
  }else site.band=distance<(site.band===0?34:29)?0:3;
  freightViewSphere.center.set(anchor.position.x,anchor.position.y+height,anchor.position.z);
  freightViewSphere.radius=radius+2+distance*.16;
  if(distance<18||freightViewFrustum.intersectsSphere(freightViewSphere))site.lastSeen=elapsed;
  const wanted=elapsed-site.lastSeen>=.32?null:site.band===0?site.detail:site.band===1?site.middle:site.band===2?site.far:null;
  if(wanted===site.active)continue;
  site.active?.removeFromParent();site.active=wanted;
  if(site.active)anchor.add(site.active);
 }
}
