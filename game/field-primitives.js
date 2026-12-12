'use strict';

// World and prop builders share the same triangle sink. The caller owns
// batching, collision and the stable seed for each placement.
const FieldPrims=(()=>{
 const hex=[0,Math.PI/3,2*Math.PI/3,Math.PI,4*Math.PI/3,5*Math.PI/3];
 function ring(x,y,z,width,depth,yaw,angles=hex,tilt=0){
  const c=Math.cos(yaw),s=Math.sin(yaw);
  return angles.map(angle=>{
   const u=Math.cos(angle)*width,v=Math.sin(angle)*depth;
   return [x+u*c+v*s,y+v*tilt,z+v*c-u*s];
  });
 }
 function face(tint,index){return Array.isArray(tint)?tint[index%tint.length]:tint}
 function band(emit,lower,upper,tint){
  for(let i=0;i<lower.length;i++){
   const next=(i+1)%lower.length,c=face(tint,i);
   emit(lower[next],lower[i],upper[i],c);
   emit(lower[next],upper[i],upper[next],c);
  }
 }
 function fan(emit,edge,point,tint){
  for(let i=0;i<edge.length;i++)emit(point,edge[(i+1)%edge.length],edge[i],face(tint,i));
 }
 function blade(emit,x,y,z,yaw,length,width,rake,tint){
  const ux=Math.cos(yaw),uz=Math.sin(yaw),vx=-uz,vz=ux;
  const base=[x,y,z],midX=x+ux*length*rake*.43,midZ=z+uz*length*rake*.43;
  const h=y+length*.52,tip=[x+ux*length*rake,y+length,z+uz*length*rake];
  const a=[midX+vx*width,h,midZ+vz*width],b=[midX-vx*width,h,midZ-vz*width];
  const spine=[midX+ux*width*.39,h+width*.24,midZ+uz*width*.39];
  emit(base,a,spine,tint);emit(a,tip,spine,tint);
  emit(base,spine,b,tint);emit(b,spine,tip,tint);
 }
 /** @param {(a: number[], b: number[], c: number[], tint: number) => void} emit
  * @param {{x: number, y: number, z: number, width: number, depth: number, height: number, yaw?: number, angles?: number[], tiers: number[][], palette: number | number[], bands?: (number | number[])[], top?: number | number[], lean?: number, drift?: number, tilt?: number}} shape */
 function profile(emit,{x,y,z,width,depth,height,yaw=0,angles=hex,tiers,palette,bands,top=palette,
  lean=0,drift=0,tilt=0}){
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const dx=c*lean+s*drift,dz=c*drift-s*lean;
  let lower,center;
  for(let i=0;i<tiers.length;i++){
   const [at,scale]=tiers[i];
   center=[x+dx*at,y+height*at,z+dz*at];
   const edge=ring(.../** @type {[number, number, number]} */ (center),width*scale,depth*scale,yaw,angles,tilt);
   if(lower)band(emit,lower,edge,bands?.[i-1]??palette);
   lower=edge;
  }
  if(lower&&top!==null)fan(emit,lower,center,top);
 }
 function extrusion(emit,section,length,tint){
  // The section winds counterclockwise in XY. Extrude equally along ±Z.
  const back=section.map(([x,y])=>[x,y,-length/2]);
  const front=section.map(([x,y])=>[x,y,length/2]);
  for(let i=0;i<section.length;i++){
   const j=(i+1)%section.length,c=face(tint,i);
   emit(back[i],back[j],front[j],c);
   emit(back[i],front[j],front[i],c);
  }
  for(let i=1;i<section.length-1;i++){
   const c=face(tint,section.length);
   emit(back[0],back[i+1],back[i],c);
   emit(front[0],front[i],front[i+1],c);
  }
 }
 function ribbon(emit,sections,tint){
  // A sparse strip for cloth, dangling vegetation or a hinged sheet. Width
  // and twist are supplied per station so the same strip can taper or fray.
  for(let i=1;i<sections.length;i++){
   const [a,b]=sections[i-1],[c,d]=sections[i];
   emit(a,b,c,face(tint,i-1));emit(b,d,c,face(tint,i-1));
  }
 }
 function taperStrip(emit,x,y,z,yaw,stations,tint){
  // Each station gives forward reach, rise and half-width. A zero-width
  // endpoint uses a single triangle instead of a degenerate quad.
  const u=Math.cos(yaw),v=Math.sin(yaw);
  /** @type {{left: number[], right: number[], width: number, index: number} | undefined} */
  let previous;
  for(const [reach,rise,width] of stations){
   const center=[x+u*reach,y+rise,z+v*reach];
   const left=[center[0]-v*width,center[1],center[2]+u*width];
   const right=[center[0]+v*width,center[1],center[2]-u*width];
   if(previous){
    const ink=face(tint,previous.index);
    if(previous.width)emit(previous.left,previous.right,left,ink);
    if(width)emit(previous.right,right,left,ink);
   }
   previous={left,right,width,index:(previous?.index??-1)+1};
  }
 }
 function sweptStem(emit,stations,palette,sides=5){
  const angles=Array.from({length:sides},(_,i)=>i*Math.PI*2/sides);
  let previous;
  for(const {at,radius,depth=radius,yaw=0,tilt=0} of stations){
   const edge=ring(...at,radius,depth,yaw,angles,tilt);
   if(previous)band(emit,previous,edge,palette);
   previous=edge;
  }
  if(previous)fan(emit,previous,stations.at(-1).at,palette);
 }
 return Object.freeze({ring,band,fan,blade,profile,extrusion,ribbon,taperStrip,sweptStem});
})();

function fieldGableGeometry(offset=0){
 return geo('field gable '+offset,()=>{
  const positions=[];
  FieldPrims.extrusion((a,b,c)=>positions.push(...a,...b,...c),[[-.5,0],[.5,0],[offset,1]],1);
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.computeVertexNormals();
  return geometry;
 });
}
