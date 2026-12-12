'use strict';
const assert = require('node:assert/strict');
const {FieldRaster} = require('./raster.js');

// Encode each texel address as an RGB555 number and read it back from VRAM.
const width=128, raster=new FieldRaster(96,16);
function ramp(vertical) {
 const pixels=new Uint8Array(width*4);
 for(let i=0;i<width;i++) {
  const v=vertical?width-1-i:i;
  pixels.set([0,Math.round((v>>5)*255/31),Math.round((v&31)*255/31),255],i*4);
 }
 return {width:vertical?1:width,height:vertical?width:1,pixels};
}
const vertex=(x,y,z,u,v)=>({x,y,z,u,v,r:1,g:1,b:1});
assert.equal(raster.read(0x20c),0);
let samples=0,maxError=0,changed=0;
for(const depths of [[1,24,9],[32,1,4],[4,4,4],[.125,128,2]]) {
 const [a,b,c]=[vertex(-7,-1,depths[0],.01,.92),vertex(99,0,depths[1],.99,.46),vertex(4,19,depths[2],.29,.01)];
 const area=(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
 for(const vertical of [false,true]) {
  const texture=ramp(vertical);
  raster.write(0x20c,0);raster.clear(0);raster.triangle(a,b,c,texture);
  const affine=raster.pixels.slice(),depth=raster.depth.slice();
  raster.write(0x20c,0xffffffff);assert.equal(raster.read(0x20c),1);
  raster.clear(0);raster.triangle(a,b,c,texture);assert.deepEqual(raster.depth,depth);
  for(let i=0;i<depth.length;i++) {
   if(!depth[i])continue;
   const x=i%raster.width+.5-a.x,y=Math.floor(i/raster.width)+.5-a.y;
   const wb=(x*(c.y-a.y)-y*(c.x-a.x))/area,wc=((b.x-a.x)*y-(b.y-a.y)*x)/area,wa=1-wb-wc;
   const axis=vertical?'v':'u';
   const exact=width*(wa*a[axis]/a.z+wb*b[axis]/b.z+wc*c[axis]/c.z)/(wa/a.z+wb/b.z+wc/c.z);
   const texel=raster.pixels[i];
   // The continuous reference must lie within 0.5 of the sampled texel's interval.
   assert.ok(exact>=texel-.500001 && exact<=texel+1.500001);
   maxError=Math.max(maxError,Math.max(0,texel-exact,exact-texel-1));
   if(texel!==affine[i])changed++;
   if(a.z===b.z&&b.z===c.z)assert.equal(texel,affine[i]);
   samples++;
  }
 }
}
assert.ok(changed>100);
console.log({samples,maxErrorOutsideSampledTexel:maxError,changed});
