'use strict';
const assert = require('node:assert/strict');
require('./devices.js');
const context = {
 createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
 putImageData(){}, drawImage(){}
};
const canvas = {hasAttribute:()=>false,getContext:()=>context,ownerDocument:{createElement:()=>({getContext:()=>context})}};
const d = new FieldDevices(canvas);
const pixel = (x,y)=>Array.from(d.image.data.slice(4*(320*y+x),4*(320*y+x+1)));
assert.equal(d.read(0x120),0);
d.write(0x120,1);
d.write(0x124,255);
d.write(0x128,0x030507);
assert.equal(d.read(0x124),0);
d.write(0x124,255);
assert.equal(d.read(0x128),0x030507);
d.write(0x10c,255);
d.writeVRAM(0,0x818200ff);
assert.equal(d.readVRAM(0),0x818200ff);
d.writeVRAM(64000,1);
assert.equal(d.readVRAM(64000),0);
d.write(0x104,1);
assert.deepEqual(pixel(0,0),[3,5,7,255]);
assert.deepEqual(pixel(1,0),[0,0,0,255]);
assert.deepEqual(pixel(319,239),[3,5,7,255]);
const src = Uint8Array.from({length:64000},(_,i)=>Math.floor(i/320));
const rgb = Uint8Array.from({length:768},(_,i)=>Math.floor(i/3));
d.indexedFrame(src,rgb);
assert.equal(d.frontBank,1);
for(let y=0;y<240;y++)assert.equal(pixel(0,y)[0],Math.floor((y+.5)*5/6));
rgb.set([231,31,27]);
d.indexedFrame(src,rgb);
assert.equal(d.frontBank,0);
assert.deepEqual(pixel(0,0),[231,31,27,255]);
src.fill(42);rgb.fill(0);
d.flip();
assert.deepEqual(pixel(0,0),[231,31,27,255]);
d.write(0x120,0);
d.writeVRAM(0,0x001f7c00);
d.flip();
assert.deepEqual(pixel(0,0),[255,0,0,255]);
assert.deepEqual(pixel(1,0),[0,0,255,255]);
console.log('Indexed mode, palette changes, VRAM, aspect correction and RGB555 restore passed');

// A black/white staircase carries its corner into just the upper-left
// quadrant. Straight edges and isolated points retain all four samples.
d.banks[d.drawBank].fill(0);
const center=320*20+10;
d.banks[d.drawBank][center-320]=d.banks[d.drawBank][center-1]=0x7fff;
d.banks[d.drawBank][center+4]=0x7fff;
d.write(0x138,1);
assert.equal(d.nativeFrame.width,320);
d.flip();
assert.equal(d.nativeFrame.width,640);
const quad=(x,y)=>{
 const i=2*y*640+2*x,out=d.doubleWords;
 return [out[i],out[i+1],out[i+640],out[i+641]];
};
const black=d.rgba[center],white=d.rgba[center-1];
assert.deepEqual(quad(10,20),[white,black,black,black]);
assert.deepEqual(quad(14,20),[white,white,white,white]);
assert.equal(d.banks[d.drawBank][center],0);
// A tap just beyond the left or right edge must clamp to the center.
// Give it an adversarial colour on the adjacent row in linear VRAM.
const edgeRow=320*23;
const edgeFrame=d.banks[d.drawBank];
edgeFrame[edgeRow-320]=edgeFrame[edgeRow-1]=edgeFrame[edgeRow+320]=0x7fff;
d.flip();
assert.deepEqual(quad(0,23),[black,black,black,black]);
assert.deepEqual(quad(319,23),[black,black,black,black]);
d.write(0x138,0);
assert.equal(d.nativeFrame.width,640);
d.flip();
assert.equal(d.nativeFrame.width,320);
console.log('Edge-directed quadrants, isolated detail and scanout latching passed');

for (const indexed of [0,1]) {
 d.write(0x120,indexed);
 d.write(0x10c,0);
 d.write(0x124,0);
 d.write(0x128,0);
 d.write(0x128,0xff0000);
 if (indexed) d.indices[d.drawBank].fill(1,0,1);
 else d.banks[d.drawBank][0]=0x7c00;
 d.write(0x140,239);
 d.write(0x144,7);
 assert.equal(d.read(0x140),0);
 d.write(0x144,-1);
 d.write(0x140,0);
 assert.equal(d.read(0x144),511);
 d.write(0x13c,1);
 d.flip();
 assert.deepEqual(pixel(319,0),[255,0,0,255]);
 assert.deepEqual(pixel(0,0),[0,0,0,255]);
 d.write(0x144,3);
 assert.deepEqual(pixel(319,0),[255,0,0,255]);
 d.flip();
 assert.deepEqual(pixel(3,0),[255,0,0,255]);
 d.write(0x13c,0);
 d.flip();
 assert.deepEqual(pixel(0,0),[255,0,0,255]);
}
console.log('Signed scanline scroll, wrap, cursor and flip latch passed in both display modes');
