'use strict';
const assert=require('node:assert/strict');
const {FieldReliefPlane}=require('./relief-plane.js');
const ram=new Uint8Array(196608),plane=new FieldReliefPlane(ram);
const camera={matrixWorld:{elements:[1,0,0,0,0,1,0,0,0,0,1,0,128,5,240,1]},
 projectionMatrix:{elements:[2,0,0,0,0,2,0,0,0,0]}};
for(const [p,v] of [[0x264,2],[0x270,1],[0x274,43],[0x284,0x21ae],[0x288,0x7f76]])plane.write(p,v);
function render(control){
 const r={width:320,height:240,pixels:new Uint16Array(76800),depth:new Float32Array(76800)};
 plane.write(0x280,control);
 plane.draw(r,camera,{r:.5,g:.5,b:.5});
 return {...r,seams:plane.read(0x28c),reads:plane.samples,coverage:plane.covered};
}
function bank(gap){
 for(let i=0;i<65536;i++){
  const z=i>>8;
  ram[2*i]=z>170?26:z>150?36:48;
  ram[2*i+1]=gap&&z>=140&&z<=180?0:0x95;
 }
}
bank(false);
const baseline=render(0),on=render(30<<8|255),repeat=render(30<<8|10);
assert.equal(on.seams,160);
assert.equal(repeat.seams,320);
assert.equal(on.reads,baseline.reads);
assert.equal(on.coverage,baseline.coverage);
assert.deepEqual(on.depth,baseline.depth);
assert.deepEqual(render(0),baseline);
const changed=on.pixels.reduce((n,p,i)=>n+Number(p!==baseline.pixels[i]),0);
assert.ok(changed>320&&changed<on.coverage);
bank(true);
assert.equal(render(30<<8|255).seams,0);
const snow=(24<<10)|(25<<5)|26;
for(let i=0;i<65536;i++){
 const z=i>>8;
 ram[i*3]=z>170?26:z>150?36:48;
 ram[i*3+1]=snow&255;
 ram[i*3+2]=snow>>8;
}
plane.write(0x270,0x101);
const snowy=render(0),snowContours=render(30<<8|255);
assert.deepEqual(snowy.depth,baseline.depth);
assert.equal(snowy.reads,baseline.reads);
assert.equal(snowContours.seams,on.seams);
const snowPixel=snowy.pixels.find(pixel=>pixel!==0);
assert.ok((snowPixel&31)>((snowPixel>>5)&31),'snow retains its blue channel');
plane.write(0x260,1);
assert.equal(render(30<<8|255).coverage,0);
console.log({changed,seams:on.seams,reads:on.reads,coverage:on.coverage});
