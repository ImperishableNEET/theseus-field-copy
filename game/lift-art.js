'use strict';

const windingHousePaintMaterial=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide});
const windingHouseWoodMaterial=new THREE.MeshLambertMaterial({vertexColors:true,flatShading:true,side:THREE.DoubleSide});
let windingHouseDiagramMaterial;

function windingHousePanel(parent,key,material,draw){
 const geometry=geo('winding-house art / '+key,()=>{
  const xyz=[],rgb=[],indices=[],paint=new THREE.Color();
  draw((points,color)=>{
   const base=xyz.length/3;paint.setHex(color);
   for(const p of points){xyz.push(...p);rgb.push(paint.r,paint.g,paint.b)}
   for(let i=1;i<points.length-1;i++)indices.push(base,base+i,base+i+1);
  });
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();return g;
 });
 const panel=new THREE.Mesh(geometry,material);
 parent.add(panel);return panel;
}
function windingHouseDiagram(){
 if(windingHouseDiagramMaterial)return windingHouseDiagramMaterial;
 const canvas=document.createElement('canvas');canvas.width=120;canvas.height=82;
 const c=canvas.getContext('2d');
 c.fillStyle='#534f43';c.fillRect(0,0,120,82);
 c.fillStyle='#9d8058';c.fillRect(2,2,116,78);
 c.fillStyle='#d5c38f';c.fillRect(5,5,110,72);
 c.fillStyle='#9b805e';c.fillRect(8,8,104,2);c.fillRect(8,72,104,2);
 c.strokeStyle='#474e43';c.lineWidth=3;c.lineJoin='round';c.lineCap='square';
 // Square spindle at left, guide frame and two landings at right.
 c.strokeRect(18,31,17,17);
 c.beginPath();c.moveTo(26,39);c.lineTo(40,39);c.lineTo(47,28);c.lineTo(53,28);c.stroke();
 c.fillStyle='#955841';c.fillRect(23,36,7,7);c.fillRect(49,25,9,7);
 c.beginPath();c.moveTo(70,20);c.lineTo(70,63);c.moveTo(89,20);c.lineTo(89,63);c.stroke();
 c.beginPath();c.moveTo(61,28);c.lineTo(103,28);c.moveTo(61,59);c.lineTo(103,59);c.stroke();
 c.fillStyle='#947044';c.fillRect(73,40,13,12);
 c.strokeStyle='#6d644a';c.lineWidth=2;
 c.beginPath();c.moveTo(80,32);c.lineTo(80,40);c.moveTo(96,36);c.lineTo(96,50);c.stroke();
 c.fillStyle='#6d644a';
 c.beginPath();c.moveTo(92,37);c.lineTo(100,37);c.lineTo(96,32);c.fill();
 c.beginPath();c.moveTo(92,49);c.lineTo(100,49);c.lineTo(96,54);c.fill();
 for(const [x,y] of [[10,12],[108,12],[10,68],[108,68]])c.fillRect(x,y,3,3);
 for(let i=0;i<13;i++){
  c.fillStyle=i%2?'#877351':'#b39a6c';
  c.fillRect(6+(i*37)%108,7+(i*19)%68,1+i%3,1);
 }
 const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;
 map.magFilter=THREE.NearestFilter;
 windingHouseDiagramMaterial=new THREE.MeshLambertMaterial({map});
 return windingHouseDiagramMaterial;
}
function buildWindingHouseArt(r){
 const paint=windingHousePaintMaterial,wood=windingHouseWoodMaterial;
 windingHousePanel(world,'floor light',paint,face=>{
  // Four dry swathes follow the rear louvres onto the upper flagstones.
  for(let i=0;i<4;i++){
   const x=-4.53+i*.64,to=x+.87,end=-4.85+(i%3)*.25;
   face([[x,2.808,-9.04],[x+.58,2.808,-9.04],[to+.81,2.808,end-.24],
    [to+.61,2.808,end],[to+.15,2.808,end-.16]],i%2?0xb4aa87:0xbcb18b);
   face([[to+.15,2.809,end-.16],[to+.61,2.809,end],[to+.39,2.809,end+.27],[to+.24,2.809,end+.26]],0xa79f80);
  }
  // Rubbed brush marks off the active track at the approach threshold.
  for(let i=0;i<6;i++){
   const x=1.89+i*.25,z=3.53+i*.022,w=.095+(i%2)*.035;
   face([[x,.009,z],[x+w,.009,z-.036],[x+w+.13,.009,z+.31],[x+.13,.009,z+.33]],i%2?0xa08a57:0xbaa06a);
  }
 });
 windingHousePanel(world,'slab scars',paint,face=>{
  // Parallel scars stop at the counterweight cheek, where the old packer failed.
  for(let i=0;i<5;i++){
   const x=-3.76+i*.135,y=.83+i*.13;
   face([[x,y,-1.358],[x+.037,y+.19,-1.358],[x+.42,y+1.12,-1.358],
    [x+.52,y+1.18,-1.358],[x+.48,y+.96,-1.358],[x+.075,y+.11,-1.358]],i%2?0x655d4c:0x736954);
  }
  // Two coats of lime and the old brake travel arrows, worn through at the ends.
  face([[2.16,1.67,-1.356],[3.36,1.67,-1.356],[3.30,2.06,-1.356],[2.14,2.10,-1.356]],0x918257);
  for(let i=0;i<2;i++){
   const x=2.28+i*.59;
   face([[x,1.83,-1.353],[x+.26,1.83,-1.353],[x+.26,1.94,-1.353],[x,1.94,-1.353]],0xd0b77c);
   face([[x+.26,1.76,-1.353],[x+.45,1.89,-1.353],[x+.26,2.01,-1.353]],0xd0b77c);
  }
 });
 windingHousePanel(r.balance,'weight tallies',paint,face=>{
  for(let i=0;i<3;i++){
   const y=i*.27,z=.329;
   face([[-.24,y-.077,z],[.22,y-.068,z],[.20,y+.071,z],[-.25,y+.070,z]],0xa89162);
   for(let j=0;j<=i;j++){
    const x=-.16+j*.115;
    face([[x,y-.053,z+.002],[x+.047,y-.049,z+.002],[x+.026,y+.050,z+.002],[x-.016,y+.048,z+.002]],0x5e5746);
   }
  }
 });
 windingHousePanel(world,'crushed packing case',wood,face=>{
  // A slumped side and split packing battens are tucked outside the walking lane.
  face([[-5.60,2.805,-3.63],[-5.22,2.805,-3.54],[-5.31,2.805,-2.71],[-5.60,2.805,-2.63]],0x726047);
  face([[-5.58,2.812,-3.68],[-5.50,3.17,-3.63],[-5.55,3.06,-2.74],[-5.61,2.812,-2.61]],0x947449);
  face([[-5.51,3.16,-3.63],[-5.20,2.838,-3.50],[-5.28,2.851,-3.30],[-5.50,3.10,-3.36]],0x856443);
  face([[-5.54,3.08,-3.05],[-5.31,2.866,-2.83],[-5.38,2.832,-2.64],[-5.53,3.03,-2.77]],0xa08359);
  for(let i=0;i<4;i++){
   const z=-3.57+i*.22;
   face([[-5.48,2.850,z],[-5.19+(i%2)*.075,2.830,z+.037],
    [-5.25+(i%3)*.035,2.845,z+.111],[-5.45,2.89,z+.09]],i%2?0x7b604b:0xa58a5c);
  }
  face([[-5.57,3.001,-3.45],[-5.47,2.903,-3.28],[-5.44,2.931,-3.23],[-5.53,3.03,-3.44]],0x4a514b);
 });
 const frame=group(2.54,1.19,2.77);
 windingHousePanel(frame,'enamel mount',wood,face=>{
  face([[-.04,-.53,-.032],[.04,-.53,-.032],[.04,.18,-.032],[-.04,.18,-.032]],0x675645);
  face([[-.68,-.46,.032],[.68,-.46,.032],[.68,.46,.032],[-.68,.46,.032]],0x6d5942);
  face([[-.68,-.46,-.035],[-.68,-.46,.032],[-.68,.46,.032],[-.68,.46,-.035]],0x79634a);
  face([[.68,-.46,.032],[.68,-.46,-.035],[.68,.46,-.035],[.68,.46,.032]],0x5c5141);
 });

 const enamel=new THREE.Mesh(geo('winding-house enamel operating plate',()=>new THREE.PlaneGeometry(1.31,.89)),windingHouseDiagram());
 enamel.position.z=.037;frame.add(enamel);
}
