const assert=require('node:assert/strict');
require('./devices.js');
const ctx={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)})};
const d=new FieldDevices({hidden:true,hasAttribute:()=>true,getContext:()=>ctx,
 ownerDocument:{createElement:()=>({getContext:()=>ctx})}});
assert.equal(d.shadeRGB.byteLength+d.shadeIndices.byteLength,320);
// Every direct input round-trips through the power-on curves, including mixed channels.
const bank=d.banks[1],page=1<<24;
for(let i=0;i<32768;i++)bank[i]=i;
for(let y=0;y<103;y++)d.shadeSpan(page|(y<<16),320,1,true);
for(let i=0;i<32768;i++)assert.equal(bank[i],i);
// Different component indices each contribute only their corresponding output channel.
for(const [index,ink] of [[3,30<<10],[17,6<<5],[23,8]])d.write(0x18c,0x80000000|(index<<16)|ink);
const input=(3<<10)|(17<<5)|23;
bank.fill(input,0,4);
d.tagSpan(1,2,3);
d.write(0x174,page);d.write(0x190,(8<<16)|0x8000|4);
assert.equal(d.read(0x17c),2);
assert.deepEqual([...bank.slice(0,4)],[input,(30<<10)|(6<<5)|8,(30<<10)|(6<<5)|8,input]);
assert.equal(d.surfaceTags[0],60);
assert.equal(d.shadeSpan(3<<24,320,15,true),0);
assert.equal(d.shadeSpan(200<<16,320,15),0);
// Programmable palette index remaps run once per invocation; overlaps with other
// spans therefore compose. Indexed lookup RAM and direct ramps are independent.
d.sheets[3].set([7,7,7,7]);
d.write(0x18c,(7<<16)|249);d.write(0x18c,(249<<16)|19);
d.write(0x174,(3<<24)|65535);d.write(0x190,(8<<16)|4);
assert.equal(d.read(0x17c),2);assert.deepEqual([...d.sheets[3].slice(0,4)],[7,249,249,7]);
d.shadeSpan(3<<24,4,8);
assert.deepEqual([...d.sheets[3].slice(0,4)],[7,19,19,7]);
assert.equal(d.shadeSpan(3<<24,4,0),0);
console.log('Tag-gated shade RAM, full RGB555 identity, independent component ramps and indexed MMIO passed.');
