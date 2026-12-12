'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const THREE=require('../three.min.js');
const {FieldVideo}=require('./field-video.js');
const {FieldRaster}=require('./raster.js');

const raster=new FieldRaster(80,60),video=new FieldVideo(raster);
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(55,80/60,.1,100);
const bank=new THREE.Group();
scene.add(bank);
bank.position.set(1,0,-12);
bank.scale.set(1.5,.9,1.1);
bank.rotation.y=.31;
const material=new THREE.MeshLambertMaterial({color:0xcd835e});
const cube=new THREE.BoxGeometry();
const sdk={
 THREE,geo:(_,build)=>build(),Math,
 group(x,y,z,parent){
  const node=new THREE.Group();
  node.position.set(x,y,z);parent.add(node);return node;
 },
 mesh(geometry,color,x,y,z,parent){
  const node=new THREE.Mesh(geometry,material);
  node.position.set(x,y,z);parent.add(node);return node;
 },
 box(x,y,z,w,h,d,color,parent){
  const node=sdk.mesh(cube,color,x,y,z,parent);
  node.scale.set(w,h,d);return node;
 }
};
vm.createContext(sdk);
for(const file of ['field-primitives.js','district-art.js']){
 vm.runInContext(fs.readFileSync(path.join(__dirname,'..','game',file),'utf8'),sdk);
}

const grove=new THREE.Scene(),farCamera=new THREE.PerspectiveCamera(55,80/60,.1,255);
const tree=new THREE.InstancedMesh(cube,new THREE.MeshBasicMaterial({color:0x55aa55}),1);
tree.userData.sceneryFade=true;
grove.add(tree);
for(const [distance,expect] of [[50,'solid'],[118,'fade'],[155,'gone']]){
 const placement=new THREE.Matrix4().makeScale(9,9,9);
 placement.setPosition(0,0,-distance);tree.setMatrixAt(0,placement);
 tree.computeBoundingSphere();
 video.draw(grove,farCamera,THREE);
 const visible=raster.depth.reduce((n,z)=>n+(z>0),0);
 tree.userData.sceneryFade=false;
 video.draw(grove,farCamera,THREE);
 const unmasked=raster.depth.reduce((n,z)=>n+(z>0),0);
 tree.userData.sceneryFade=true;
 assert.ok(unmasked>0,distance);
 if(expect==='solid')assert.equal(visible,unmasked);
 if(expect==='fade')assert.ok(visible>0&&visible<unmasked,{distance,visible,unmasked});
 if(expect==='gone')assert.equal(visible,0);
}
const houses=[];
for(const style of ['clay','timber','stone']){
 for(const ruined of [false,true]){
  const house=sdk.districtHouse(bank,houses.length*5,0,0,.4,style,ruined,2);
  const depth=4.5;
  sdk.box(0,-depth/2-.05,0,3.65,depth+.09,3.04,0,house);
  const bound=new THREE.Box3(new THREE.Vector3(-3,-depth-.15,-3),new THREE.Vector3(3,4.25,3));
  for(const child of house.children){
   child.updateMatrix();
   child.geometry.computeBoundingBox();
   assert.ok(bound.containsBox(child.geometry.boundingBox.clone().applyMatrix4(child.matrix)));
  }
  houses.push({house,bound});
 }
}
scene.add(new THREE.HemisphereLight(0xffffff,0x555555,1));
for(const x of [0,6,40,-100]){
 camera.position.set(x,2,0);
 houses[0].house.children[0].visible=x!==6;
 for(const {house} of houses)delete house.userData.fieldSceneryBox;
 const normal=video.draw(scene,camera,THREE);
 const pixels=raster.pixels.slice(),depth=raster.depth.slice();
 for(const {house,bound} of houses)house.userData.fieldSceneryBox=bound;
 const grouped=video.draw(scene,camera,THREE);
 assert.deepEqual(raster.pixels,pixels);
 assert.deepEqual(raster.depth,depth);
 if(x===0)assert.ok(depth.some(v=>v>0));
 if(x===-100){
  assert.equal(grouped.groupsCulled,houses.length);
  assert.ok(grouped.visited<normal.visited);
  console.log('Offscreen scene visits:',normal.visited,'->',grouped.visited);
 }
}
