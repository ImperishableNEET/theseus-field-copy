'use strict';
const assert=require('node:assert/strict');
require('./devices.js');
const context={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){},drawImage(){}};
const canvas={hidden:true,hasAttribute:()=>true,getContext:()=>context,
 ownerDocument:{createElement:()=>({getContext:()=>context})}};
const d=new FieldDevices(canvas);
const spot=(p,y,x)=>(p<<24)|(y<<16)|(x&65535);
function issue(op,from,to,count,ink=0,direct=false){
 d.write(0x170,from);d.write(0x174,to);d.write(0x178,ink);
 d.write(0x17c,(direct?0x8000:0)|(op<<12)|count);
 return d.read(0x17c);
}
// Clip the source and destination as a pair, without wrapping across rows.
assert.equal(issue(0,0,spot(1,99,-3),10,17),7);
assert.deepEqual([...d.sheets[1].subarray(99*320,99*320+8)],[17,17,17,17,17,17,17,0]);
assert.equal(issue(1,0,spot(1,99,0),2,8),2);
assert.equal(issue(2,spot(1,99,-1),spot(2,5,-3),7),4);
assert.deepEqual([...d.sheets[2].subarray(1600,1604)],[17,17,17,17]);
assert.equal(issue(0,0,spot(2,200,0),320,8),0);
// Stamp a sprite with transparent holes over a terrain row, then move it in-place.
const sprite=[0,64,65,0,66,0];
d.sheets[3].set(sprite,320);
issue(0,0,spot(0,8,8),6,22);
assert.equal(issue(3,spot(3,1,0),spot(0,8,8),6,0),6);
assert.deepEqual([...d.sheets[0].subarray(2568,2574)],[22,64,65,22,66,22]);
issue(3,spot(3,1,0),spot(3,1,1),5,0);
assert.deepEqual([...d.sheets[3].subarray(320,326)],[0,64,64,65,66,66]);
// A short clipped run uses the same alignment as a full row. Page-local
// copy must use the pre-move source pixels for both overlap directions.
d.sheets[1].set([21,22,23,24,25,26],2*320);
assert.equal(issue(2,spot(1,2,0),spot(1,2,1),5),5);
assert.deepEqual([...d.sheets[1].subarray(640,646)],[21,21,22,23,24,25]);
assert.equal(issue(2,spot(1,2,1),spot(1,2,0),5),5);
assert.deepEqual([...d.sheets[1].subarray(640,646)],[21,22,23,24,25,25]);
assert.equal(issue(2,spot(1,2,-1),spot(2,3,-2),7),5);
assert.deepEqual([...d.sheets[2].subarray(960,965)],[22,23,24,25,25]);
// Present an upper sheet and prove all four original physical views survive scanout.
d.write(0x124,64);d.write(0x128,0xfac805);d.write(0x180,3);
assert.equal(d.frontBank,1);
assert.deepEqual([...d.image.data.subarray((320+1)*4,(320+2)*4)],[250,200,5,255]);
// Chart pause keeps the untouched RGB555 bank while the other bank is filtered.
for(let i=0;i<d.banks[0].length;i++)d.banks[0][i]=(37*i)&32767;
for(let y=0;y<240;y++)assert.equal(issue(2,spot(0,y,0),spot(1,y,0),320,0,true),320);
assert.deepEqual(d.banks[0],d.banks[1]);
assert.equal(issue(0,0,spot(1,239,319),511,123,true),1);
assert.equal(d.banks[1].at(-1),123);
assert.notEqual(d.banks[0].at(-1),123);
// Counters report the clipped work even when a key rejects every pixel.
d.videoWork={spans:0,spanPixels:0,uploadPixels:0,presents:0};
assert.equal(issue(0,0,spot(0,0,-3),10,0),7);
assert.equal(issue(3,spot(0,0,0),spot(1,0,319),6,0),1);
assert.equal(d.tagSpan(spot(1,0,318),10,1),2);
assert.equal(d.shadeSpan(spot(1,0,318),10,1),0);
assert.equal(issue(0,0,spot(2,200,0),320,8),0);
d.writeVRAM(0,0x04030201);
d.writeVRAM(64000,0);
d.write(0x180,1);
assert.deepEqual(d.videoWork,{spans:5,spanPixels:12,uploadPixels:4,presents:1});
console.log('FS32 indexed sheets, clipped and keyed row copies, RGB555 pause restore passed');
