'use strict';
const assert = require('node:assert/strict');
const { FieldCPU } = require('./cpu.js');
const { FieldKernels: k } = require('./kernels.js');
const cpu = new FieldCPU(k.program);
const lcg = seed => (Math.imul(seed,1664525)+1013904223)>>>0;
let seed=0xfffffe11;
for(let i=0;i<8192;i++){
 assert.equal(k.random(cpu,seed),lcg(seed));seed=lcg(seed);
}
function host(old,goal,dt){
 const delta=goal-old;
 return old+Math.sign(delta)*Math.min(Math.abs(delta),dt*(delta>0?(old<5?40:27):80));
}
for(const old of [0,.03,2.2,2.8,4.999,5,5.001,7,10])
 for(const goal of [0,2.2,5,7,10])
  for(const dt of [0,.001,1/60,1/30,.05]){
   const actual=k.accelerate(cpu,old,goal,dt),want=host(old,goal,dt);
   if(want===goal)assert.equal(actual,goal);
   assert.ok(Math.abs(actual-want)<0.000003,[old,goal,dt,actual,want].join(','));
  }
console.log('FieldKernels: 8192 RNG steps and 225 movement cases passed');
