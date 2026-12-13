'use strict';
const assert=require('node:assert/strict');
const {FieldCPU}=require('./cpu.js');
const {FieldRaster}=require('./raster.js');

const fixed=n=>Math.round(n*65536);
const control=0x5ff, width=160,height=120;
const faces=[];
for(let i=0;i<8;i++){
 const j=(i+1)%8;
 faces.push([i,i+8,j+8],[i,j+8,j]);
}

// Both drivers stream precomputed operand words from guest RAM. The direct
// driver gets its projected and clipped geometry for free in this comparison.
function execute(writes){
 const code=[],emit=(...bytes)=>code.push(...bytes);
 emit(1,1,255,255);emit(1,2,16,0);emit(7,1,1,2);
 emit(1,2,128,2);emit(2,1,1,2); // graphics port base 0xffff0280
 emit(1,3,4,0);
 for(const [address] of writes){
  emit(9,4,0,0);emit(10,4,1,(address-0x280)&255);emit(2,0,0,3);
 }
 emit(0,0,0,0);
 const raster=new FieldRaster(width,height);
 const cpu=new FieldCPU(Uint8Array.from(code),{write:(addr,value)=>raster.write(addr&65535,value)});
 writes.forEach(([,value],i)=>cpu.data.setUint32(i*4,value,true));
 assert.equal(cpu.run(100000),'halt');
 return {raster,instructions:cpu.pc};
}
function compare(bend,distance){
 const buffered=[],direct=[],points=[];
 for(let ring=0;ring<2;ring++){
  const angle=ring*bend,c=fixed(Math.cos(angle)),s=fixed(Math.sin(angle));
  const matrix=[65536,0,0,0,0,c,-s,fixed(ring?.35:-.35),0,s,c,fixed(distance)];
  matrix.forEach((word,i)=>buffered.push([0x2b0+4*i,word]));
  for(let i=0;i<8;i++){
   const phase=i*Math.PI/4,x=Math.round(90*Math.cos(phase)),z=fixed(.35*Math.sin(phase));
   points.push([x/256,(Math.round(matrix[7]-s*z/65536))/65536,
    Math.round(matrix[11]+c*z/65536)/65536]);
   buffered.push([0x220,x&65535],[0x224,z],[0x228,0x5b46],[0x2e0,ring*8+i]);
  }
 }
 let submitted=0;
 for(const [i,j,k] of faces){
  buffered.push([0x2e4,i|(j<<4)|(k<<8)|(control<<12)]);
  const polygon=[];
  const corners=[points[i],points[j],points[k]];
  for(let n=0;n<3;n++){
   const a=corners[n],b=corners[(n+1)%3];
   if(a[2]>=1)polygon.push(a);
   if((a[2]-1)*(b[2]-1)<0){
    const t=(1-a[2])/(b[2]-a[2]);
    polygon.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,1]);
   }
  }
  for(let n=1;n+1<polygon.length;n++){
   [polygon[0],polygon[n],polygon[n+1]].forEach(([x,y,z],corner)=>{
    const sx=Math.round(16*(width/2+x*height/(2*z)));
    const sy=Math.round(16*(height/2-y*height/(2*z)));
    const port=0x220+corner*16;
    direct.push([port,(sx&65535)|(sy<<16)],[port+4,fixed(z)],[port+8,0x5b46]);
   });
   direct.push([0x204,control]);submitted++;
  }
 }
 const a=execute(buffered),b=execute(direct);
 assert.deepEqual(a.raster.pixels,b.raster.pixels);
 assert.deepEqual(a.raster.depth,b.raster.depth);
 assert.deepEqual(a.raster.surfaceTags,b.raster.surfaceTags);
 assert.ok(a.raster.pixels.some(Boolean));
 // Both interfaces latch their operands. Also measure drivers that retain them.
 const retained=writes=>{
  const last=new Map();
  return writes.filter(([port,value])=>{
   if(port===0x204||port===0x2e0||port===0x2e4)return true;
   if(last.get(port)===value)return false;
   last.set(port,value);return true;
  });
 };
 const leanBuffer=execute(retained(buffered)),leanDirect=execute(retained(direct));
 assert.deepEqual(leanBuffer.raster.pixels,b.raster.pixels);
 assert.deepEqual(leanDirect.raster.pixels,b.raster.pixels);
 return {bend,distance,buffered:a.instructions,direct:b.instructions,
  retainedBuffer:leanBuffer.instructions,retainedDirect:leanDirect.instructions,matrixWords:24,
  transforms:16,indexedTriangles:faces.length,directTriangles:submitted};
}
for(const bend of [0,.5,1.72])for(const distance of [1.05,2])
 console.log(compare(bend,distance));
const empty=execute([[0x2e4,control<<12]]);
assert.equal(empty.raster.triangles,0);
