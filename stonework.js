'use strict';

// Periodic washes, stylobedding, shell fragments and iron stains form one shared
// limestone sheet. UVs are measured against the physical sides of each block.
let limestoneAtlas;
function stoneRandom(seed){
 let state=seed>>>0;
 return ()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296};
}
function paintedLimestone(){
 if(limestoneAtlas)return limestoneAtlas;
 const size=64,c=document.createElement('canvas');c.width=c.height=size;
 const ctx=c.getContext('2d'),pixels=ctx.createImageData(size,size),rand=stoneRandom(0x7531ac);
 const grids=[4,8,16,32].map(n=>({n,values:Float32Array.from({length:n*n},rand)}));
 function wash(x,y,{n,values}){
  const sx=x*n/size,sy=y*n/size,i=Math.floor(sx),j=Math.floor(sy);
  let u=sx-i,v=sy-j;u=u*u*(3-2*u);v=v*v*(3-2*v);
  const at=(a,b)=>values[((a%n+n)%n)+n*((b%n+n)%n)];
  return (at(i,j)*(1-u)+at(i+1,j)*u)*(1-v)+(at(i,j+1)*(1-u)+at(i+1,j+1)*u)*v;
 }
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const large=wash(x,y,grids[0]),cloud=wash(x,y,grids[1]),grain=wash(x,y,grids[3]);
  const bed=y+6*Math.sin(2*Math.PI*x/size)+3.6*Math.sin(4*Math.PI*x/size+1.2)+5*cloud;
  const silt=Math.pow(.5+.5*Math.cos(2*Math.PI*bed/32),9)*(.2+.8*grain);
  const v=165+31*large+20*cloud+13*grain-18*silt+8*(rand()-.5);
  const patina=18*Math.max(0,(large+wash(x,y,grids[2]))-1.05);
  const i=4*(x+size*y);
  pixels.data[i]=v+9-patina;pixels.data[i+1]=v+4+patina*.18;
  pixels.data[i+2]=v-6-patina*.6;pixels.data[i+3]=255;
 }
 ctx.putImageData(pixels,0,0);
 // Duplicate over the sheet edges to keep every painted mark continuous.
 function stamp(x,y,paint){for(const dx of [-size,0,size])for(const dy of [-size,0,size])paint(x+dx,y+dy)}
 for(let n=0;n<48;n++){
  const x=rand()*size,y=rand()*size,w=rand()*3+.5,h=rand()*1.35+.4;
  ctx.fillStyle=n%4?'rgba(77,66,55,.26)':'rgba(246,234,203,.66)';
  stamp(x,y,(a,b)=>ctx.fillRect(a,b,w,h));
 }
 for(let n=0;n<6;n++){
  const x=rand()*size,y=rand()*size,len=5+rand()*17,drop=3+rand()*5;
  stamp(x,y,(a,b)=>{
   ctx.lineWidth=.85;ctx.strokeStyle='rgba(90,80,73,.38)';ctx.beginPath();
   ctx.moveTo(a,b);ctx.lineTo(a+len*.3,b+drop*.52);ctx.lineTo(a+len*.57,b+drop*.37);ctx.lineTo(a+len,b+drop);ctx.stroke();
   ctx.strokeStyle='rgba(235,224,199,.48)';ctx.beginPath();ctx.moveTo(a+len*.31,b+drop*.52+1);ctx.lineTo(a+len*.56,b+drop*.37+1);ctx.stroke();
  });
 }
 for(let n=0;n<4;n++){
  const x=rand()*size,y=rand()*size,r=1+rand()*2.8;
  stamp(x,y,(a,b)=>{ctx.strokeStyle='rgba(113,101,77,.4)';ctx.lineWidth=1.1;ctx.beginPath();ctx.ellipse(a,b,r*1.4,r,-.35,.4,3.5);ctx.stroke()});
 }
 limestoneAtlas=new THREE.CanvasTexture(c);limestoneAtlas.colorSpace=THREE.SRGBColorSpace;
 limestoneAtlas.wrapS=limestoneAtlas.wrapT=THREE.RepeatWrapping;
 limestoneAtlas.magFilter=THREE.NearestFilter;limestoneAtlas.minFilter=THREE.LinearMipmapLinearFilter;
 return limestoneAtlas;
}
const stoneCourseStyles={
 ashlar:{bed:.52,length:1.29,wear:.68,patina:0},
 well:{bed:.36,length:.91,wear:1.13,patina:.14},
 bells:{bed:.61,length:1.47,wear:.64,patina:.06},
 tomb:{bed:.70,length:1.73,wear:.94,patina:.09},
 monolith:{bed:1,length:1,wear:.84,patina:.04}
};
// One 64x64 limestone tile. The top and bottom edges meet on a mortar bed.
function courseTexture(style){
 const key='course tile/'+style;
 if(stoneMaps[key])return stoneMaps[key];
 const c=document.createElement('canvas');c.width=c.height=64;
 const ctx=c.getContext('2d'),random=stoneRandom(4317+style.length*71);
 for(let row=0;row<4;row++){
  const shift=[0,17,7,24][row],seam=26+Math.floor(random()*12);
  for(const [start,end] of [[0,seam],[seam,64]]){
   const tone=161+Math.floor(random()*23),width=end-start;
   for(const wrap of [-64,0]){
    const x=shift+start+wrap,y=row*16;
    ctx.fillStyle='rgb('+[tone+17,tone+11,tone].join(',')+')';ctx.fillRect(x,y,width,16);
    ctx.fillStyle='#837a68';ctx.fillRect(x,y,1,16);ctx.fillRect(x,y,width,1);
    ctx.fillStyle='#d6c7a9';ctx.fillRect(x+2,y+1,width-5,1);
    ctx.fillStyle='#aa9b83';ctx.fillRect(x+1,y+14,width-1,2);
   }
  }
 }
 for(let i=0;i<180;i++){
  ctx.fillStyle=i%3?'rgba(86,73,58,.16)':'rgba(240,229,204,.25)';
  ctx.fillRect(random()*64|0,random()*64|0,1+(random()*4|0),1);
 }
 const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;
 map.wrapS=map.wrapT=THREE.RepeatWrapping;map.magFilter=THREE.NearestFilter;
 stoneMaps[key]=map;return map;
}
function mortaredGeometry(w,h,d,style,variant,baseHeight){
 const spec=stoneCourseStyles[style],single=style==='monolith';
 const pos=[],uv=[],color=[],index=[];
 const bevel=Math.min(.12,w*.09,h*.12,d*.09)*spec.wear;
 const chip=bevel*(1.5+.28*variant);
 function ring(y,inset){
  const x=w*.5-inset,z=d*.5-inset,k=Math.min(chip,x*.48,z*.48);
  // Only one broken corner interrupts the face. Most courses end at a painted seam.
  return [[-x,y,z],[x-k,y,z],[x,y,z-k],[x,y,-z],[-x,y,-z]];
 }
 const rings=[ring(-h/2,bevel*.38),ring(-h/2+bevel,0),ring(h/2-bevel,0),ring(h/2,bevel)];
 const phase=variant*.17;
 function add(v,u,t,shade){
  pos.push(v[0]/w,v[1]/h,v[2]/d);uv.push(u,t);
  const damp=.80+.20*THREE.MathUtils.smoothstep(baseHeight+v[1],0,1.5);
  color.push(shade*damp,shade*damp,shade*damp*.98);
 }
 for(let r=0;r<3;r++)for(let i=0;i<5;i++){
  const j=(i+1)%5,a=rings[r][i],b=rings[r][j],k=pos.length/3;
  const span=Math.hypot(a[0]-b[0],a[2]-b[2]),level=[.69,.96,1.07][r];
  for(const [v,u] of /** @type {[number[], number][]} */ ([[a,0],[b,span],[rings[r+1][j],span],[rings[r+1][i],0]]))
   add(v,phase+u/(single?2:2*spec.length),phase+v[1]/(single?2:4*spec.bed),level);
  index.push(k,k+1,k+2,k,k+2,k+3);
 }
 for(const r of [0,3]){
  const k=pos.length/3;
  for(const v of rings[r])add(v,v[0]*.4,v[2]*.4,r?.98:.62);
  for(let j=1;j<4;j++)index.push(k,k+(r?j:j+1),k+(r?j+1:j));
 }
 const g=new THREE.BufferGeometry();g.setIndex(index);
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
 g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
 g.setAttribute('color',new THREE.Float32BufferAttribute(color,3));
 g.computeVertexNormals();return g;
}
function cutStone(x,y,z,w,h,d,color,parent=world,style='ashlar'){
 if(!(style in stoneCourseStyles))style='ashlar';
 const hash=Math.imul(Math.round(x*8),198491317)^Math.imul(Math.round(z*8),6542989)^Math.imul(Math.round(y*8),357239);
 const variant=(hash>>>0)%6,base=Math.min(1,Math.max(0,Math.round((y-h/2)*4)/4));
 const key=['cut-limestone',w,h,d,style,variant,base].join('/');
 const geometry=geo(key,()=>mortaredGeometry(w,h,d,style,variant,base+h/2));
 const matKey='cut-limestone/'+style+'/'+color;
 if(!materials.has(matKey))materials.set(matKey,new THREE.MeshLambertMaterial({color,map:style==='monolith'?paintedLimestone():courseTexture(style),vertexColors:true,flatShading:true}));
 const part=new THREE.Mesh(geometry,materials.get(matKey));part.position.set(x,y,z);part.scale.set(w,h,d);part.userData.swordWall=h>=1.38&&Math.min(w,d)>=.35;parent.add(part);return part;
}

// The shaft, belt course and capital share a silhouette. Mortar and runoff are painted.
function aqueductPierMaterial(){
 const key='aqueduct pier';
 if(!materials.has(key)){
  const c=document.createElement('canvas');c.width=c.height=64;
  const ink=c.getContext('2d'),rand=stoneRandom(1439);
  const beds=[0,15,33,47,64];
  for(let row=0;row<4;row++){
   const top=beds[row],h=beds[row+1]-top,offset=[0,17,5,22][row];
   for(const [left,right] of [[0,30],[30,64]]){
    const shade=Math.floor(rand()*15);
    for(const wrap of [-64,0]){
     const u=left+offset+wrap,w=right-left;
     ink.fillStyle='rgb('+[171+shade,151+shade,122+shade].join(',')+')';ink.fillRect(u,top,w,h);
     ink.fillStyle='#827665';ink.fillRect(u,top,1,h);ink.fillRect(u,top,w,1);
     ink.fillStyle='rgba(236,216,172,.48)';ink.fillRect(u+2,top+1,w-6,1);
    }
   }
  }
  for(let i=0;i<170;i++){
   ink.fillStyle=i%3?'rgba(75,69,58,.12)':'rgba(238,217,175,.22)';
   ink.fillRect(Math.floor(rand()*64),Math.floor(rand()*64),1+Math.floor(rand()*5),1);
  }
  const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;
  map.wrapS=map.wrapT=THREE.RepeatWrapping;map.magFilter=THREE.NearestFilter;
  materials.set(key,new THREE.MeshLambertMaterial({map,vertexColors:true}));
 }
 return materials.get(key);
}
function aqueductPier(parent,x,courseOffset){
 const material=aqueductPierMaterial();
 const shape=geo('aqueduct pier'+courseOffset,()=>{
  const vertices=[],uv=[],colors=[],indices=[];
  // Half widths and depths. The toe sits below the sand, the collar above head height.
  /** @type {[number, number, number][]} */
  const rings=[[-.5,.475,.85],[2.05,.45,.81],[2.12,.52,.88],[2.34,.52,.88],
   [2.36,.445,.80],[5.72,.39,.73],[5.84,.55,.92],[6.50,.55,.92]];
  for(let j=0;j<rings.length-1;j++){
   const corners=([y,w,d])=>[[-w,y,d],[w,y,d],[w,y,-d],[-w,y,-d]];
   const lower=corners(rings[j]),upper=corners(rings[j+1]);
   for(let i=0;i<4;i++){
    const n=(i+1)%4,base=vertices.length/3,width=i%2?rings[j][2]*2:rings[j][1]*2;
    for(const [v,u] of /** @type {[number[], number][]} */ ([[lower[i],0],[lower[n],width],[upper[n],width],[upper[i],0]])){
     vertices.push(...v);uv.push(u/2+courseOffset*.25+i*.25,v[1]/2+courseOffset*.25);
     const tone=j===1||j===5?.72:j===2||j===6?.94:.85+.13*Math.min(1,Math.max(0,v[1]/1.5));
     colors.push(tone,tone,tone);
    }
    indices.push(base,base+1,base+2,base,base+2,base+3);
   }
  }
  const last=rings.at(-1),[y,w,d]=last,k=vertices.length/3;
  vertices.push(-w,y,d,w,y,d,w,y,-d,-w,y,-d);uv.push(0,0,1,0,1,1,0,1);
  colors.push(...Array(12).fill(1));indices.push(k,k+1,k+2,k,k+2,k+3);
  const g=new THREE.BufferGeometry();g.setIndex(indices);
  g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.computeVertexNormals();return g;
 });
 const pier=new THREE.Mesh(shape,material);pier.position.x=x;parent.add(pier);
}
