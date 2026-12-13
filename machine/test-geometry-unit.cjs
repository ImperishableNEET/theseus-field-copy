'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const THREE=require('../three.min.js');
const {FieldRaster}=require('./raster.js');
const {FieldVideo}=require('./field-video.js');
const {FieldGeometryUnit}=require('./geometry-unit.js');
const moduleBytes=fs.readFileSync(path.join(__dirname,'geometry-unit.wasm'));
const unit=new FieldGeometryUnit(new WebAssembly.Instance(new WebAssembly.Module(moduleBytes),{env:{exp:Math.exp,atan2:Math.atan2}}));
const reference=new FieldVideo(new FieldRaster()),accelerated=new FieldVideo(new FieldRaster());
accelerated.geometryUnit=unit;unit.inks.set(accelerated.srgb);
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(58,4/3,.4,12);
scene.background=new THREE.Color(0x142736);scene.fog=new THREE.FogExp2(0x837162,.073);
scene.add(new THREE.HemisphereLight(0xffe3c0,0x344668,1.5));
const lamp=new THREE.PointLight(0xefb972,6,9);lamp.position.set(1,1,-2);scene.add(lamp);
const sun=new THREE.DirectionalLight(0xd0e0ff,1.3);sun.position.set(3,5,1);scene.add(sun);
const bytes=Uint8Array.from({length:8*8*4},(_,i)=>i%4===3?(i%11?255:0):(i*41)&255);
const map=new THREE.DataTexture(bytes,8,8);
map.wrapS=map.wrapT=THREE.RepeatWrapping;map.repeat.set(5,4);map.needsUpdate=true;
const geometry=new THREE.BoxGeometry(3,2,3,3,2,3),count=geometry.attributes.position.count;
const colors=new THREE.Uint8BufferAttribute(Uint8Array.from({length:count*3},(_,i)=>(127+7*i)&255),3,true);
geometry.setAttribute('color',colors);
const material=new THREE.MeshLambertMaterial({color:0xbed6c9,vertexColors:true,map,side:THREE.DoubleSide});
const cube=new THREE.Mesh(geometry,material);cube.userData.surfaceTag=2;scene.add(cube);
const pane=new THREE.Mesh(new THREE.PlaneGeometry(5,3),new THREE.MeshBasicMaterial({color:0x954f7d,transparent:true,opacity:.65,depthWrite:false}));
pane.position.z=-1.1;scene.add(pane);
for(const perspective of [0,1]){
 for(const z of [-.6,-3,-11]){
  cube.position.set(.4,-.2,z);cube.rotation.set(.17,.57,-.27);
  reference.raster.textureControl=accelerated.raster.textureControl=perspective;
  const a=reference.draw(scene,camera,THREE),b=accelerated.draw(scene,camera,THREE);
  assert.equal(b.triangles,a.triangles);assert.equal(b.rasterized,a.rasterized);
  for(const key of ['pixels','depth','surfaceTags'])assert.deepEqual(accelerated.raster[key],reference.raster[key],key);
 }
 colors.setXYZ(0,.22,.4,.9);colors.needsUpdate=true;
 bytes[15]^=255;map.needsUpdate=true;
}
// A GLSL hook alone must never put a transparent mesh in the water depth plane.
cube.visible=false;
pane.material.onBeforeCompile=()=>{};
for(const video of [reference,accelerated]){
 const depthSamples=()=>{
  video.draw(scene,camera,THREE,{groundMist:true});
  return video.raster.waterDepth.filter(Boolean).length;
 };
 delete pane.userData.waterSurface;
 delete pane.material.userData.waterSurface;
 assert.equal(depthSamples(),0);
 pane.userData.waterSurface=true;
 const tagged=depthSamples();
 assert.ok(tagged>0);
 delete pane.userData.waterSurface;
 pane.material.userData.waterSurface=true;
 assert.equal(depthSamples(),tagged);
}
console.log('Compiled geometry matches the SDK for clipping, lighting, normalized color, texture filtering, transparency, depth and surface tags.');
