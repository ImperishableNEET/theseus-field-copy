'use strict';

const assert = require('node:assert/strict');
const { FieldCPU } = require('./cpu.js');
const { FieldRaster } = require('./raster.js');

const r = new FieldRaster(8, 8);
const point = (x,y,z=2,r=1,g=1,b=1,u=0,v=0) => ({x,y,z,r,g,b,u,v});
const quad = [point(1,1), point(5,1), point(5,5), point(1,5)];
const tex = {width:2,height:2,pixels:new Uint8ClampedArray([
 255,0,0,255,   0,255,0,255,
 0,0,255,255,   255,255,255,0
]),repeat:false};

// Centre samples on the shared diagonal are shaded exactly once.
r.clear(0);
r.triangle(quad[0],quad[1],quad[2],null,.5,false);
r.triangle(quad[3],quad[2],quad[0],null,.5,false); // opposite winding
assert.equal(r.pixels.filter(x=>x===0x4210).length,16);
assert.equal(r.pixels.filter(x=>x!==0).length,16);
assert.equal(r.depth[9],0);

const big = (z,r,g,b,u=0,v=0) => [point(-1,-1,z,r,g,b,u,v),point(12,-1,z,r,g,b,u,v),point(-1,12,z,r,g,b,u,v)];
r.clear(0);
r.triangle(...big(4,1,0,0)); r.triangle(...big(2,0,1,0)); r.triangle(...big(3,0,0,1));
assert.equal(r.pixels[0],0x03e0);assert.equal(r.depth[0],.5);
r.triangle(...big(1,0,0,1),null,.5,false);assert.equal(r.pixels[0],0x0210);assert.equal(r.depth[0],.5);
r.triangle(...big(-3,1,1,1));assert.equal(r.pixels[0],0x0210);

r.clear(0);
r.triangle(point(0,0,1,1,0,0),point(4,0,2,0,1,0),point(0,4,4,0,0,1));
assert.equal(r.pixels[0],(23<<10)|(4<<5)|4);
assert.equal(r.depth[0],.84375);

r.clear(0);
r.triangle(...big(1,1,1,1,.25,.25),tex);assert.equal(r.pixels[0],0x001f);
r.triangle(...big(.5,1,1,1,1,.0),tex);assert.equal(r.pixels[0],0x001f);assert.equal(r.depth[0],1);
r.triangle(...big(.5,1,1,1,-.25,1.5),tex);assert.equal(r.pixels[0],0x7c00);
tex.repeat=true;r.triangle(...big(.25,1,1,1,-.25,-.25),tex);assert.equal(r.pixels[0],0x03e0);
r.clear(0);
tex.repeat=false;
const fog = {r:12,g:20,b:24};
const fogged = (z,u,v,haze)=>big(z,1,1,1,u,v).map(vertex=>({...vertex,haze}));
r.triangle(...fogged(2,.25,.25,.5),tex,1,true,fog);
assert.equal(r.pixels[0],(6<<10)|(10<<5)|28);
r.triangle(...fogged(1,.25,1,1),tex,1,true,fog);
assert.equal(r.pixels[0],(12<<10)|(20<<5)|24);
r.triangle(...fogged(.5,1,0,1),tex,1,true,fog);
assert.equal(r.pixels[0],(12<<10)|(20<<5)|24);
assert.equal(r.depth[0],1);
r.clear(0);
r.triangle(point(0,0,1,1,1,1,0,1),point(4,0,8,1,1,1,1,1),point(0,4,8,1,1,1,0,1),tex);
assert.equal(r.pixels[2],0x03e0); // affine U=0.625, not the perspective value of ~0.23
r.clear(0);
r.triangle(point(-20,-20),point(-16,-22),point(-1,-1));
r.triangle(point(1,1),point(1,3),point(1,5));
assert(r.pixels.every(n=>n===0));

// A half-coverage object must leave both color and depth open between samples.
for(const [z,coverage] of [[1,8],[2,16]]){
 const vertex=(x,y)=>point(x,y,z,z===1?1:0,z===2?1:0,0);
 r.triangle(vertex(0,0),vertex(4,0),vertex(4,4),null,1,true,null,false,0,coverage);
 r.triangle(vertex(0,0),vertex(4,4),vertex(0,4),null,1,true,null,false,0,coverage);
}
const covered=[0,1,2,3,8,9,10,11,16,17,18,19,24,25,26,27];
assert.equal(covered.filter(i=>r.pixels[i]===0x7c00&&r.depth[i]===1).length,8);
assert.equal(covered.filter(i=>r.pixels[i]===0x03e0&&r.depth[i]===.5).length,8);
r.clear(0);

// Build actual guest code to push a triangle to the graphics ports (rather than invoking the host API).
const code=[];
const emit=(op,a=0,b=0,c=0)=>code.push(op,a,b,c);
const ldi=(reg,v)=>emit(1,reg,v&255,v>>>8);
ldi(10,0xffff);ldi(11,16);emit(7,10,10,11);ldi(9,0x200);emit(2,9,9,10);
const store=(off,val)=>{
 ldi(1,val&0xffff);ldi(2,val>>>16);emit(7,2,2,11);emit(5,1,1,2);emit(10,1,9,off);
};
for(const [i,[x,y]] of [[1,1],[5,1],[1,5]].entries()){
 const off=0x20+i*16;store(off,((y*16)<<16)|(x*16));store(off+4,2<<16);store(off+8,0x7c00);
}
store(4,0x1ff);emit(0);
const vram = new Uint16Array(64);r.pixels=vram;
const cpu=new FieldCPU(Uint8Array.from(code),{write:(addr,value)=>r.write(addr-0xffff0000,value)});
assert.equal(cpu.run(200),'halt');assert.equal(r.read(0x208),1);
assert.equal(vram[9],0x7c00);assert.equal(vram[10],0x7c00);assert.equal(vram[63],0);assert.equal(r.read(0x224),2<<16);
console.log('FieldRaster: winding, seam ownership, reciprocal depth, blending, clipping, affine UV/color, cutouts, texture fog, wrap and guest CPU triangle-to-VRAM passed');
