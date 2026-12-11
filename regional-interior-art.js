'use strict';

const regionalInteriorPalettes={
 water:{
  light:0xaaccc5, floor:[0x777e6f,0x828675,0x717e72], seam:0x48564e, wall:[0x78887b,0x859183,0x697e73],
  base:0x52645b, trim:0xb9b298, dark:0x333f38, metal:0x5d716b, accent:0xbf9362,
 },
 kiln:{
  light:0xe2b9a0, floor:[0x96715b,0xa17c61,0x8d6b55], seam:0x644d44, wall:[0xa3765e,0xac8165,0x8b614f],
  base:0x754c3e, trim:0xc49a73, dark:0x4f3a35, metal:0x61534a, accent:0xd39355,
 },
 observatory:{
  light:0xb9c7de, floor:[0x696d82,0x75798b,0x686c79], seam:0x444957, wall:[0x76788a,0x87889a,0x656b82],
  base:0x50566b, trim:0xb1afba, dark:0x383c51, metal:0x5b6579, accent:0xb59c71,
 },
};

const regionalInteriorSides=[
 {x:0,z:1,angle:0},
 {x:1,z:0,angle:Math.PI/2},
 {x:-1,z:0,angle:-Math.PI/2},
 {x:0,z:-1,angle:Math.PI},
];

function buildRegionalInteriorArt(room){
 const {cells,links,entry,exit}=room.plan;
 const palette=regionalInteriorPalettes[room.style];
 const art=group();
 lights(palette.light,1.4);

 // Batch the masonry by material. Each cell has several visible courses and flagstones.
 const masonry=new THREE.Object3D();
 const stoneBatches=new Map();
 function stone(parent,x,y,z,w,h,d,color){
  if(!stoneBatches.has(color))stoneBatches.set(color,[]);
  masonry.position.set(x,y,z);
  masonry.scale.set(w,h,d);
  masonry.updateMatrix();
  stoneBatches.get(color).push(new THREE.Matrix4().multiplyMatrices(parent.matrixWorld,masonry.matrix));
 }
 function section(cell,side,parent,door){
  const cutaway=side.z===1;
  const courses=cutaway?1:4;
  stone(parent,0,.09,0,5,.18,.32,palette.base);
  for(let row=0;row<courses;row++){
   const breaks=row%2===0?[-2.5,-1.25,0,1.25,2.5]:[-2.5,-1.82,-.62,.62,1.82,2.5];
   for(let n=1;n<breaks.length;n++){
    const start=breaks[n-1],end=breaks[n];
    const segments=door&&!cutaway?[[start,Math.min(end,-.86)],[Math.max(start,.86),end]]:[[start,end]];
    for(const [left,right] of segments){
     if(right-left<.05)continue;
     const shade=Math.abs(cell.x+cell.z+n+row*2)%3;
     stone(parent,(left+right)/2,.18+.51*(row+.5),0,right-left-.035,.48,.29,palette.wall[shade]);
    }
   }
  }
  const capHeight=.18+courses*.51;
  stone(parent,0,capHeight+.07,0,5,.14,.39,palette.trim);
  if(door&&!cutaway){
   const leaf=group(0,0,0,parent);
   box(0,1.09,.05,1.72,2.04,.18,palette.dark,leaf);
   if(cell===exit)room.outletDoor=leaf;
   for(const x of [-.91,.91])stone(parent,x,1.19,-.14,.27,2.26,.41,palette.trim);
   stone(parent,0,2.31,-.14,2.1,.33,.44,palette.trim);
   for(const x of [-.47,0,.47])box(x,1.05,-.055,.045,1.88,.035,palette.metal,leaf);
   box(.58,1.03,-.095,.19,.12,.08,palette.accent,leaf);
  }
  if(door){
   if(cutaway)for(const x of [-.93,.93])stone(parent,x,.57,-.17,.24,1.14,.41,palette.trim);
   stone(parent,0,.018,-.45,1.74,.036,.68,palette.trim);
   for(const x of [-.95,.95])stone(parent,x,.035,-.42,.14,.07,.61,palette.accent);
  }
 }

 const connected=new Map(cells.map(cell=>[cell,new Set()]));
 for(const {a,b} of links){
  connected.get(a).add(b);
  connected.get(b).add(a);
 }
 const water=room.style==='water'?group():null;
 if(water)room.water=water;
 if(room.style==='observatory'){
  const beamMaterial=new THREE.MeshBasicMaterial({color:0xddca88,transparent:true,opacity:.20,depthWrite:false});
  const beam=new THREE.Mesh(new THREE.PlaneGeometry(.22,9.45),beamMaterial);
  beam.rotation.x=-Math.PI/2;
  beam.position.set(0,.022,0);
  beam.renderOrder=2;
  beam.userData.temporary=true;
  beam.visible=room.shortcutReady;
  art.add(beam);
  room.bearingBeam=beam;
 }
 for(const cell of cells){
  const {x,z,kind}=cell;
  const y=cell.y??0;
  const floor=group(x,y,z,art);
  floor.updateWorldMatrix(true,false);
  stone(floor,0,-.24,0,5,.46,5,palette.seam);
  for(let row=0;row<5;row++){
   const breaks=row%2===0?[-2.5,-1.25,0,1.25,2.5]:[-2.5,-1.8,-.58,.67,1.86,2.5];
   for(let n=1;n<breaks.length;n++){
    const start=breaks[n-1],end=breaks[n];
    const shade=Math.abs(x+z+row+n)%3;
    stone(floor,(start+end)/2,-.045,row-2,end-start-.03,.09,.965,palette.floor[shade]);
   }
  }

  const openings=new Set();
  for(const side of regionalInteriorSides){
   if([...connected.get(cell)].some(neighbor=>neighbor.x===x+side.x*5&&neighbor.z===z+side.z*5)){
    openings.add(side);
   }
  }
  const preferredDoorSides=cell===exit?[...regionalInteriorSides].reverse():regionalInteriorSides;
  const doorSide=cell===entry||cell===exit
   ? preferredDoorSides.find(side=>!openings.has(side))??regionalInteriorSides[0]
   : null;
  for(const side of regionalInteriorSides){
   const edge=group(side.x*2.5,0,side.z*2.5,floor);
   edge.rotation.y=side.angle;
   edge.updateWorldMatrix(true,false);
   if(!openings.has(side)){
    edge.translateZ(-.2);
    edge.updateWorldMatrix(true,false);
    section(cell,side,edge,side===doorSide);
   }else{
    stone(edge,0,.012,-.23,2.36,.024,.38,palette.base);
    for(const end of [-1,1])stone(edge,end*1.06,.027,-.24,.16,.051,.41,palette.trim);
    for(const end of [-1,1]){
     stone(edge,end*1.84,.17,-.11,1.32,.34,.22,palette.base);
     stone(edge,end*1.84,.37,-.11,1.32,.08,.25,palette.trim);
    }
   }
  }

  if(water&&kind==='lower')regionalInteriorWater(cell,y,water,palette);
  regionalInteriorFittings(floor,kind,room.style==='kiln'&&room.spec.site.kind!==5?'vault':room.style,palette);
 }
 const cube=geo('box',()=>new THREE.BoxGeometry());
 room.masonry=[];
 for(const [color,matrices] of stoneBatches){
  const key=color+':false';
  if(!materials.has(key))materials.set(key,new THREE.MeshLambertMaterial({color,flatShading:true}));
  const batch=new THREE.InstancedMesh(cube,materials.get(key),matrices.length);
  matrices.forEach((matrix,index)=>batch.setMatrixAt(index,matrix));
  batch.instanceMatrix.needsUpdate=true;
  world.add(batch);
  room.masonry.push(batch);
 }
 room.art=art;
}

function regionalInteriorWater(cell,y,water,palette){
 const patch=group(cell.x,y+.065,cell.z,water);
 const plane=new THREE.Mesh(
  geo('regional pool surface',()=>new THREE.PlaneGeometry(4.93,4.93)),
  regionalInteriorWaterMaterial,
 );
 plane.rotation.x=-Math.PI/2;
 patch.add(plane);
 for(const [x,z,w] of [[-1.25,-1.56,1.1],[.68,-.88,.84],[-.63,.56,.9],[1.32,1.61,.96]]){
  const fleck=box(x,.007,z,w,.009,.024,palette.trim,patch);
  fleck.rotation.y=.09;
 }
}

const regionalInteriorWaterMaterial=new THREE.MeshBasicMaterial({
 color:0x3f8580,transparent:true,opacity:.57,depthWrite:false,
});

function regionalInteriorFittings(floor,kind,style,p){
 function cube(x,y,z,w,h,d,color){return box(x,y,z,w,h,d,color,floor)}
 function cylinder(x,y,z,top,bottom,height,color,sides=10){
  const key=['regional fitting',top,bottom,height,sides].join('/');
  return mesh(geo(key,()=>new THREE.CylinderGeometry(top,bottom,height,sides)),color,x,y,z,floor);
 }
 function ring(x,y,z,r,color){
  return mesh(geo('regional ring/'+r,()=>new THREE.TorusGeometry(r,.038,4,16)),color,x,y,z,floor);
 }
 if(kind==='entry'||kind==='outlet'){
  const x=1.78,z=-1.81;
  cube(x,.43,z,.38,.86,.4,p.base);
  cube(x,.9,z,.57,.11,.57,p.metal);
  cube(x,1.02,z,.32,.14,.33,p.accent);
  cube(x,1.14,z,.43,.09,.44,p.dark);
  return;
 }
 if(style==='water'){
  const x=-1.73,z=-1.75;
  if(kind==='works'){
   cube(x,.22,z,.77,.44,.79,p.base);
   cylinder(x,.66,z,.24,.29,.5,p.metal);
   const handwheel=ring(x,1.13,z,.34,p.accent);
   handwheel.rotation.x=-Math.PI/2;
   for(let spoke=0;spoke<3;spoke++)cube(x,1.13,z,.65,.05,.052,p.accent).rotation.y=spoke*Math.PI/3;
  }else{
   cylinder(x,.3,z,.16,.22,.6,p.metal);
   cylinder(x,.62,z,.25,.25,.09,p.metal);
   if(kind==='lower')cube(-1.72,.024,-1.48,.74,.048,1.42,p.base);
  }
  return;
 }
 if(style==='vault'){
  // Counterweight chambers carry cables and iron guides instead of hearths.
  const x=-1.73,z=-1.70;
  cube(x,.12,z,.86,.24,.95,p.base);
  if(kind==='works'){
   for(const side of [-1,1])cube(x+side*.30,.84,z,.10,1.48,.23,p.metal);
   cube(x,1.55,z,.81,.14,.31,p.metal);
   cylinder(x,1.57,z+.15,.26,.26,.12,p.accent,10).rotation.x=Math.PI/2;
   cube(x,.88,z+.22,.055,1.19,.035,p.dark);
  }else{
   cube(x,.35,z,.68,.46,.68,p.dark);
   for(const side of [-1,1])cube(x+side*.23,.36,z+.35,.078,.51,.048,p.metal);
  }
  return;
 }
 if(style==='kiln'){
  const x=-1.75,z=-1.64;
  if(kind==='works'){
   cube(x,.14,z,1.08,.28,1.26,p.base);
   cylinder(x,.65,z,.48,.55,.79,p.wall[0],8);
   cylinder(x,1.1,z,.26,.48,.27,p.wall[1],8);
   cube(x,.62,z+.493,.5,.42,.09,p.dark);
   cube(x,.47,z+.548,.36,.077,.033,p.accent);
   cylinder(x,1.26,z,.26,.26,.11,p.dark,8);
  }else{
   cylinder(x,.13,z,.32,.22,.24,p.wall[1],8);
   cylinder(x,.29,z,.25,.32,.12,p.wall[0],8);
   cylinder(x,.36,z,.17,.17,.04,p.dark,8);
   if(kind==='lower')cylinder(1.7,.15,-1.64,.28,.23,.29,p.wall[0],8);
  }
  return;
 }
 const x=-1.75,z=-1.74;
 if(kind==='works'){
  cylinder(x,.17,z,.47,.55,.34,p.base,8);
  cylinder(x,.48,z,.15,.19,.6,p.metal);
  ring(x,.98,z,.36,p.accent).rotation.y=.43;
  ring(x,.98,z,.36,p.trim).rotation.set(.59,-.4,.55);
  cylinder(x,.99,z,.085,.085,.24,p.accent).rotation.z=Math.PI/2;
 }else{
  cube(x,.26,z,.59,.52,.68,p.base);
  cube(x,.55,z,.77,.12,.83,p.metal);
  if(kind==='upper')ring(x,.63,z,.26,p.accent).rotation.x=-Math.PI/2;
 }
}
