'use strict';
const assert=require('node:assert/strict');
require('./devices.js');
const ctx={createImageData:(w,h)=>({data:new Uint8ClampedArray(4*w*h)}),putImageData(){}};
const device=new FieldDevices({hidden:true,hasAttribute:()=>false,getContext:()=>ctx,ownerDocument:{createElement:()=>({getContext:()=>ctx})}});
const pixel=(x,y)=>y*320+x;
assert.equal(device.read(0x148),0);
assert.equal(device.read(0x14c),(120<<16)|160);
for(const indexed of [false,true]){
 device.write(0x120,Number(indexed));
 for(let i=0;i<256;i++)device.setColor(i,i,128,255-i);
 const bank=indexed?device.indices[0]:device.banks[0];
 for(let i=0;i<bank.length;i++)bank[i]=(i*137+Math.floor(i/320)*41)&0x7fff;
 const saved=bank.slice();
 device.write(0x148,0);
 device.flip();
 const plain=device.rgba.slice();
 device.write(0x148,3);
 assert.equal(device.read(0x148),1);
 for(const [cx,cy] of [[160,120],[0,0],[319,239],[511,255]]){
  device.write(0x14c,0xff00fe00|(cy<<16)|cx);
  assert.equal(device.read(0x14c),(cy<<16)|cx);
  device.flip();
  for(let y=0;y<240;y++)for(let x=0;x<320;x++){
   const dx=x-cx,dy=y-cy;
   const inside=(dx+.5)**2+(dy+.5)**2<=48**2;
   const sx=Math.max(0,Math.min(319,cx+(dx>>1)));
   const sy=Math.max(0,Math.min(239,cy+(dy>>1)));
   assert.equal(device.rgba[pixel(x,y)],plain[inside?pixel(sx,sy):pixel(x,y)]);
  }
 }
 assert.deepEqual(bank,saved);
 device.write(0x148,0);
 device.flip();
 assert.deepEqual(device.rgba,plain);
}
console.log('Loupe scanout, clipping, indexed aspect correction, VRAM and register tests passed');
