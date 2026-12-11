'use strict';
const assert=require('node:assert/strict');
require('./devices.js');
const {FieldOverlays}=require('./field-overlays.js');
const ctx={createImageData:(w,h)=>({data:new Uint8ClampedArray(4*w*h)}),putImageData(){}};
const d=new FieldDevices({hidden:true,hasAttribute:()=>false,getContext:()=>ctx,ownerDocument:{createElement:()=>({getContext:()=>ctx})}});
const bank=d.banks[0], pixels=new Uint16Array(bank.length);
const overlay=new FieldOverlays({pixels,width:320,height:240});
for(let i=0;i<32768;i++)bank[i]=i;
const expand=i=>(i<<3)|(i>>2);
assert.equal(d.read(0x12c),0);
d.write(0x12c,1);
for(let level=0;level<32;level++){
 pixels.set(bank);
 overlay.hud(null,{wash:level/31});
 for(let i=0;i<32;i++){
  d.write(0x130,expand(i));
  d.write(0x134,overlay.washColor(i,level));
 }
 assert.equal(d.read(0x130),0);
 d.flip();
 for(let i=0;i<32768;i++){
  const c=pixels[i], data=d.image.data;
  assert.equal(bank[i],i);
  assert.equal(data[4*i],expand(c>>10));
  assert.equal(data[4*i+1],expand(c>>5&31));
  assert.equal(data[4*i+2],expand(c&31));
  assert.equal(data[4*i+3],255);
 }
}
const rgb=new Uint8Array(768);
rgb.set([3,5,7]);
d.write(0x130,0);
for(let i=0;i<256;i++)d.write(0x134,(255-i)<<16|i<<8|42);
d.indexedFrame(new Uint8Array(64000),rgb);
const first=()=>Array.from(d.image.data.slice(0,4));
assert.deepEqual(first(),[252,5,42,255]);
assert.equal(d.read(0x128),0x030507);
d.write(0x12c,0);
assert.deepEqual(first(),[252,5,42,255]);
d.flip();
assert.deepEqual(first(),[3,5,7,255]);
console.log('All 1,048,576 Theseus wash cases, raw VRAM, indexed transfer, readback and flip latch passed');
