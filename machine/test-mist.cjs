'use strict';
const assert=require('node:assert/strict');
require('./devices.js');
const {FieldRaster}=require('./raster.js');
const {FieldOverlays}=require('./field-overlays.js');

const context={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){},drawImage(){}};
const canvas={hidden:true,hasAttribute:()=>true,getContext:()=>context,
 ownerDocument:{createElement:()=>({getContext:()=>context})}};
const device=new FieldDevices(canvas);
const raster=new FieldRaster(),overlays=new FieldOverlays(raster);
device.drawBank=1;raster.pixels=device.banks[1];
raster.watchWater(true);
const camera={near:.1,far:120,
 matrixWorld:{elements:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]},
 projectionMatrix:{elements:[1,0,0,0,0,1,0,0,0,0,0,-1,0,0,-1,0]}};
const volume={x:0,y:0,z:-20,across:10,along:10,height:4,yaw:0,density:.22};
const fog={r:.32,g:.46,b:.52},ink=0x1122;
const at=(x,y)=>y*320+x;
raster.clear(ink);
raster.depth[at(160,120)]=1/5;
raster.depth[at(161,120)]=1/18;
raster.waterDepth[at(162,120)]=Math.round(65535/12);
device.flip();
const alreadyLatched=device.rgba.slice();
device.frontBank=0;device.drawBank=1;
assert.ok(overlays.groundMist(camera,fog,[volume],device)>0);
assert.equal(raster.pixels[at(160,120)],ink,'Foreground must cut off the layer');
assert.equal(raster.pixels[at(0,0)],ink,'Sky above the low volume stays untouched');
assert.notEqual(raster.pixels[at(161,120)],ink,'Terrain inside the fog picks up some tint');
assert.notEqual(raster.pixels[at(161,120)],raster.pixels[at(163,120)],'Fog is denser behind more of the volume');
assert.ok(raster.pixels[at(162,120)]<raster.pixels[at(161,120)],'A nearer water surface truncates the fog path');
assert.deepEqual(device.rgba,alreadyLatched,'VRAM composition does not affect the picture already latched');

raster.clear(ink);
const vertex=(x,y)=>({x,y,z:5,r:.2,g:.4,b:.5});
raster.triangle(vertex(0,0),vertex(6,0),vertex(0,6),null,.8,false,null,true);
assert.equal(raster.depth[at(1,1)],0,'Transparent water keeps regular draw order');
assert.ok(raster.waterDepth[at(1,1)]>0,'Fog has its own visible water depth');
raster.watchWater(false);assert.equal(raster.waterDepth,null);
console.log('Ground mist keyed spans, depth occlusion, water surface clipping and scanout latching passed');
