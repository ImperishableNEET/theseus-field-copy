const assert=require('node:assert/strict');
require('./devices.js');
const {FieldRaster}=require('./raster.js');
const ctx={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)})};
const canvas={hidden:true,hasAttribute:()=>true,getContext:()=>ctx,
 ownerDocument:{createElement:()=>({getContext:()=>ctx})}};
const d=new FieldDevices(canvas),r=new FieldRaster(320,240);
r.surfaceTags=d.surfaceTags;
assert.equal(d.surfaceTags.length,19200);
for(let x=0;x<4;x++)d.tagSpan(x,1,x);
assert.equal(d.surfaceTags[0],0xe4);
d.write(0x174,4);d.write(0x184,(2<<12)|3);assert.equal(d.read(0x17c),3);
d.write(0x174,0);d.write(0x178,52);d.write(0x188,(4<<16)|7);
assert.equal(d.read(0x17c),4);
assert.deepEqual([...d.sheets[0].slice(0,7)],[0,0,52,0,52,52,52]);
d.sheets[0].set([3,8,4,0,7,6]);
assert.equal(d.taggedSpan(3,0,1,5,0,15),4);
assert.deepEqual([...d.sheets[0].slice(0,6)],[3,3,8,4,7,7]);
assert.equal(d.tagSpan((239<<16)|65534,4,3),2);
assert.equal(d.taggedSpan(0,0,239<<16,5,32767,8,true),2);
assert.equal(d.taggedSpan(0,0,239<<16,5,1,8),0);
r.clear(0);
function triangle(z,tag,write=true,tex=null){
 const vertex=(x,y)=>({x,y,z,r:1,g:.5,b:.25,u:0,v:0});
 r.triangle(vertex(0,0),vertex(8,0),vertex(0,8),tex,1,write,null,false,tag);
}
triangle(2,2);triangle(3,1);assert.equal(d.surfaceTags[0],170);
triangle(1,0,false);assert.equal(d.surfaceTags[0],170);
triangle(1,0,true,{width:1,height:1,pixels:[255,255,255,0]});assert.equal(d.surfaceTags[0],170);
triangle(1,0);assert.equal(d.surfaceTags[0],0);
r.clear(0);assert.ok(!d.surfaceTags.some(Boolean));
console.log('Packed surface tags, masked spans, overlap, transparent keys and raster depth ownership passed.');
