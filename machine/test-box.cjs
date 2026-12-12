'use strict';

const assert=require('node:assert/strict');
const {FieldCPU}=require('./cpu.js');
const {FieldRaster}=require('./raster.js');

const device=new FieldRaster(8,8);
const code=[];
const emit=(op,a=0,b=0,c=0)=>code.push(op,a,b,c);
const immediate=(reg,value)=>emit(1,reg,value&255,(value>>>8)&255);
const word=(reg,value)=>{
 immediate(1,value>>>16);emit(7,1,1,11);
 immediate(reg,value);emit(5,reg,reg,1);
};
immediate(11,16);
word(9,0xffff0290);
const one=65536;
const samples=[
 [[-one,one,-one,one,-one,one,one],1],
 [[one,one+1,0,0,0,0,one],1],
 [[one+1,2*one,0,0,0,0,one],0],
 [[0,0,-2*one,-one-1,0,0,one],0],
 [[0,0,0,0,one+1,2*one,one],0],
 [[-one,one,-one,one,-one,one,-1],0]
];
for(const [bounds] of samples){
 bounds.forEach((v,i)=>{word(2,v);emit(10,2,9,i*4);});
 emit(10,2,9,28);
 emit(9,3,9,28);
}
emit(0);
const results=[];
const cpu=new FieldCPU(Uint8Array.from(code),{
 write(address,value){device.write(address-0xffff0000,value);},
 read(address){const result=device.read(address-0xffff0000);results.push(result);return result;}
});
assert.equal(cpu.run(1000),'halt');
assert.deepEqual(results,samples.map(s=>s[1]));
assert.equal(device.read(0x2a8),0xffffffff);
assert.ok(device.boxVisible(samples[0][0]));
assert.equal(device.read(0x2ac),0);
console.log('Guest box-test commands, signed operands, tangent planes and result latch passed');
