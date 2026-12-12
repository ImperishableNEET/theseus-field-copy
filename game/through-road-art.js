'use strict';

function buildThroughRoadArt(room){
 const art=group();
 room.art=art;
 const points=room.points;
 const slate=[0x514f50,0x5c5956,0x636261,0x4d4e50];
 const timber=[0x554332,0x64503c,0x715d45];
 const dark=0x333638,iron=0x454849;
 const fordIndex=room.ends.findIndex(end=>end.kind==='ford');
 const drainSide=points[2].x<0?-1:1;
 const cube=geo('box',()=>new THREE.BoxGeometry());
 const rubble=geo('rock',()=>new THREE.IcosahedronGeometry(1,0));
 const surface={positions:[],colors:[]},water={positions:[],colors:[]};
 const blocks=[],chips=[],dummy=new THREE.Object3D(),tint=new THREE.Color();

 function piece(batch,x,y,z,w,h,d,color,yaw=0,lean=0){
  dummy.position.set(x,y,z);
  dummy.rotation.set(0,yaw,lean,'YXZ');
  dummy.scale.set(w,h,d);
  dummy.updateMatrix();
  batch.push({matrix:dummy.matrix.clone(),color});
 }
 function block(x,y,z,w,h,d,color,yaw=0,lean=0){
  piece(blocks,x,y,z,w,h,d,color,yaw,lean);
 }
 function direction(a,b){
  const dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz);
  return {x:-dz/length,z:dx/length,length,yaw:Math.atan2(-dx,-dz)};
 }
 const segments=points.slice(1).map((point,i)=>direction(points[i],point));
 function offset(index,distance,y){
  const point=points[index],before=segments[index-1],after=segments[index];
  if(!before||!after){
   const normal=before??after;
   return [point.x+normal.x*distance,y,point.z+normal.z*distance];
  }
  // Offset the shared corner along the bisector to meet both wall faces.
  const scale=distance/(1+before.x*after.x+before.z*after.z);
  return [point.x+(before.x+after.x)*scale,y,point.z+(before.z+after.z)*scale];
 }
 function quad(batch,a,b,c,d,color){
  tint.setHex(color);
  for(const vertex of [a,b,c,a,c,d]){
   batch.positions.push(...vertex);
   batch.colors.push(tint.r,tint.g,tint.b);
  }
 }
 function strip(batch,index,left,right,y,color){
  quad(batch,offset(index,left,y),offset(index+1,left,y),
   offset(index+1,right,y),offset(index,right,y),color);
 }
 function face(index,distance,bottom,top,color){
  quad(surface,offset(index,distance,bottom),offset(index+1,distance,bottom),
   offset(index+1,distance,top),offset(index,distance,top),color);
 }
 function location(i,t,across){
  const a=offset(i,across,0),b=offset(i+1,across,0);
  return [a[0]+(b[0]-a[0])*t,a[2]+(b[2]-a[2])*t];
 }
 function endPalette(end){
  const biome=end.biome??(end.kind==='quarry'?'sand':'wood');
  const local=watershedMasonry[biome]??watershedMasonry.wood;
  const shelter=shelterDesigns[biome]??shelterDesigns.wood;
  if(end.kind==='shelter')return {stone:shelter.wall,cap:local.cap,trim:shelter.trim};
  return {stone:local.stone,cap:local.cap,trim:local.mark};
 }
 const palettes=room.ends.map(endPalette);

 for(const [i,{length,yaw}] of segments.entries()){
  const local=i===0?palettes[0]:i===segments.length-1?palettes[1]:null;
  const end=i===0?room.ends[0]:i===segments.length-1?room.ends[1]:null;
  const wet=typeof end?.weather==='number'?end.weather:end?.weather?.rain;
  const floor=wet>.48?0x3c4140:0x484640;
  const edge=1.89,ditchIn=1.24,ditchOut=1.74;
  const ditchDry=fordIndex<0||(fordIndex===0?i===segments.length-1:i===0);
  if(drainSide>0){
   strip(surface,i,-edge,ditchIn,-.023,floor);
   strip(surface,i,ditchOut,edge,-.004,slate[1]);
  }else{
   strip(surface,i,-edge,-ditchOut,-.004,slate[1]);
   strip(surface,i,-ditchIn,edge,-.023,floor);
  }
  face(i,drainSide*ditchIn,-.24,0,slate[0]);
  face(i,drainSide*ditchOut,-.24,0,slate[0]);
  strip(surface,i,drainSide*ditchIn,drainSide*ditchOut,-.24,dark);
  if(!ditchDry)strip(water,i,drainSide*ditchIn,drainSide*ditchOut,-.168,0x546d67);

  for(const side of [-1,1]){
   face(i,side*edge,-.29,4.88,dark);
   face(i,side*2.75,-.29,5.16,slate[0]);
   strip(surface,i,side*edge,side*2.75,4.88,slate[0]);
   strip(surface,i,side*edge,side*2.01,.10,slate[2]);
   const [startX,startZ]=location(i,0,side*2.15);
   const [endX,endZ]=location(i,1,side*2.15);
   const span=Math.hypot(endX-startX,endZ-startZ);
   for(let row=0;row<8;row++){
    const height=.57;
    const count=Math.round(span/(1.15+(row%3)*.17));
    const seam=(row%2?.29:0)/span;
    for(let index=0;index<=count;index++){
     const from=Math.max(0,index/count-seam-.5/count),to=Math.min(1,(index+.96)/count-seam-.5/count);
     if(to-from<.047)continue;
     const variation=(i*19+row*7+index*11+(side+1)*4)%13;
     const color=local&&row<3?(variation%4?local.stone:local.cap):slate[variation%slate.length];
     const bottom=row*.559+.019,top=bottom+height-.042-(variation%2)*.035;
     const [aX,aZ]=location(i,from,side*1.877),[bX,bZ]=location(i,to,side*1.877);
     quad(surface,[aX,bottom,aZ],[bX,bottom,bZ],[bX,top,bZ],[aX,top,aZ],color);
     if(row<2&&variation%7===1){
      const [x,z]=location(i,(to+from)*.5,side*2.05);
      block(x,(bottom+top)*.5,z,.35,top-bottom,(to-from)*span,color,yaw);
     }
    }
   }
  }

  const slabs=Math.ceil(length/.86);
  for(let n=0;n<slabs;n++){
   const t=(n+.5)/slabs;
   for(const side of [-1,1]){
    const [x,z]=location(i,t,side*(side===drainSide?.64:.93));
    const variation=(i*17+n*3+(side+1)*5)%13;
    const color=local&&variation%3===1?local.stone:slate[variation%slate.length];
    block(x,-.047,z,side===drainSide?1.16:1.74,.094,length/slabs-.044,color,yaw);
   }
   if(n%2===0){
    const [x,z]=location(i,t,drainSide*1.49);
    block(x,-.021,z,.68,.076,.225,timber[(i+n)%timber.length],yaw);
   }
   if(!ditchDry&&n%2===1){
    const reach=.23+(n%3)*.085,center=drainSide*(1.41+(n%3)*.069);
    const start=t-reach/length,end=t+reach/length;
    const [ax,az]=location(i,start,center-.016),[bx,bz]=location(i,end,center-.016);
    const [cx,cz]=location(i,end,center+.016),[dx,dz]=location(i,start,center+.016);
    quad(water,[ax,-.164,az],[bx,-.164,bz],[cx,-.164,cz],[dx,-.164,dz],0x77938b);
   }
  }

  if(i!==0&&i!==segments.length-1){
   const [x,z]=location(i,.47,0);
   block(x,4.50,z,4.62,.27,.37,timber[0],yaw);
   for(const side of [-1,1]){
    const [sx,sz]=location(i,.47,side*2.01);
    block(sx,4.26,sz,.34,.68,.41,timber[1],yaw,-side*.45);
   }
  }
 }

 points.filter((_,i)=>i===0||i===points.length-1).forEach((point,side)=>{
  const {stone,cap,trim}=palettes[side];
  const facing=side?-1:1,yaw=side?Math.PI:0;
  const z=point.z-facing*.05;
  for(const hand of [-1,1]){
   block(point.x+hand*1.98,.18,z,.67,.36,.82,cap,yaw);
   for(let row=0;row<4;row++){
    block(point.x+hand*(1.984+row*.011),.38+(row+.5)*.674,z,.59,.64,.71,row===3?cap:stone,yaw);
   }
   block(point.x+hand*1.99,3.13,z,.69,.18,.83,cap,yaw);
   for(let n=0;n<3;n++){
    const x=point.x+hand*(1.83+n*.17);
    piece(chips,x,.072+(n%2)*.02,z-facing*(.88+n*.21),.11+n*.045,.10,.17,cap,n*2.1);
   }
  }
  block(point.x,3.37,z,4.68,.37,.52,timber[0],yaw);
  for(const faceSide of [-1,1]){
   const faceZ=z+faceSide*.269;
   block(point.x+facing*.62,3.38,faceZ,.18,.326,.028,0xc18742,yaw);
   for(const post of [-1.99,1.99]){
    block(point.x+post,3.37,faceZ,.14,.35,.022,iron,yaw);
    block(point.x+post,3.40,faceZ+faceSide*.012,.048,.051,.018,0x797066,yaw);
   }
  }

  if(room.ends[side].kind==='ford'){
   // Carry the wheelway that approaches the ford across the threshold.
   for(const hand of [-1,1])for(let n=0;n<3;n++){
    block(point.x+hand*.86,-.028,z-facing*(.34+n*.37),.49,.075,.315,n===2?stone:cap,yaw);
   }
  }else{
   block(point.x,.018,z-facing*.28,3.32,.058,.34,trim,yaw);
   block(point.x+facing*.05,.014,z-facing*.55,3.08,.046,.16,stone,yaw);
  }
 });

 function layer(data,lit){
  if(!data.positions.length)return;
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(data.positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(data.colors,3));
  geometry.computeVertexNormals();
  const Material=lit?THREE.MeshLambertMaterial:THREE.MeshBasicMaterial;
  const material=new Material({vertexColors:true,side:THREE.DoubleSide});
  const mesh=new THREE.Mesh(geometry,material);
  mesh.userData.temporary=true;
  art.add(mesh);
 }
 function batch(geometry,items){
  const key='through road tinted shapes';
  if(!materials.has(key))materials.set(key,new THREE.MeshLambertMaterial({flatShading:true}));
  const mesh=new THREE.InstancedMesh(geometry,materials.get(key),items.length);
  items.forEach(({matrix,color},index)=>{
   mesh.setMatrixAt(index,matrix);
   mesh.setColorAt(index,tint.setHex(color));
  });
  art.add(mesh);
 }
 layer(surface,true);
 layer(water,false);
 batch(cube,blocks);
 batch(rubble,chips);
 return art;
}
