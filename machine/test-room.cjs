'use strict';
const assert=require('node:assert/strict');
const {FieldRoom}=require('./devices.js');
for(const rate of [16000,44100,48000]){
 const room=new FieldRoom(rate);
 room.configure(369|(593<<12),34|(46<<8));
 const length=rate,signal=new Float32Array(length),left=new Float32Array(length),right=new Float32Array(length);
 signal.fill(1,0,Math.ceil(rate/16000));
 room.render(signal,left,right);
 assert(Math.abs(left.findIndex(v=>v>0)/rate-.0231)<.0002);
 assert(Math.abs(right.findIndex(v=>v>0)/rate-.0371)<.0002);
 assert(Math.max(...left)>Math.max(...right));
 assert(left.some((v,i)=>i>rate*.045&&v>.001));
 assert(left.slice(rate/2).every(v=>Math.abs(v)<.00001));
 // Same stream split at arbitrary render quantum boundaries.
 const chunked=new FieldRoom(rate);chunked.configure(369|(593<<12),34|(46<<8));
 const l=new Float32Array(length),r=new Float32Array(length);
 for(let i=0;i<length;i+=128)chunked.render(signal.subarray(i,i+128),l.subarray(i,i+128),r.subarray(i,i+128));
 assert.deepEqual(l,left);assert.deepEqual(r,right);
 const negative=new FieldRoom(rate);negative.configure(369|(593<<12),34|(46<<8));
 signal.fill(-1,0,Math.ceil(rate/16000));negative.render(signal,l,r);
 assert(l.slice(rate/2).every(v=>v===0)&&r.slice(rate/2).every(v=>v===0));
 room.configure(0,65535);assert.equal(room.feedback,96);assert.equal(room.tapL,1);
 signal.fill(12);room.render(signal,left,right);
 assert.equal(Math.max(...room.ram),32767);
 room.configure(0,0);room.render(signal,left,right);
 assert(left.every(v=>v===0)&&right.every(v=>v===0));
}
console.log('FS32 stereo return impulse timing, tap shading, decay, saturation, silence and quantum continuity passed');
const {FieldMixer}=require('./devices.js');
const rate=48000,word=111|(48<<8)|(92<<16);
function response(hz){
 const mix=new FieldMixer(rate,word),signal=Float32Array.from({length:rate},(_,i)=>.1*Math.sin(i*hz*2*Math.PI/rate));
 const left=new Float32Array(rate),right=new Float32Array(rate);
 mix.render([signal,new Float32Array(rate)],[left,right]);
 assert(right.every(v=>v===0));
 const rms=a=>Math.sqrt(a.subarray(rate/2).reduce((sum,v)=>sum+v*v,0)/(rate/2));
 return rms(left)/rms(signal);
}
assert(response(50)>1.6);assert(response(800)<1.0);assert(response(6000)>1.3);
const mix=new FieldMixer(rate,word),impulse=new Float32Array(128);impulse[0]=.25;
const first=new Float32Array(128);
mix.render([impulse],[first,new Float32Array(128)]);
assert(first[0]>.38);
const clipped=new Float32Array(4096).fill(4),safe=new Float32Array(4096);
mix.render([clipped],[safe,new Float32Array(4096)]);assert(Math.max(...safe)<1);
const switcher=new FieldRoom(16000),one=new Float32Array(512).fill(.5);
switcher.configure(1|(1<<12),64);switcher.render(one,new Float32Array(512),new Float32Array(512));
switcher.change(3|(5<<12),96);switcher.change(8|(12<<12),48);
const ramp=new Float32Array(256);switcher.render(one,ramp,new Float32Array(256));
assert.equal(ramp[127],0);assert.equal(switcher.tapL,8);assert.equal(switcher.wet,48);
assert(ramp[0]>ramp[64]&&ramp[64]>ramp[126]&&ramp[128]<ramp[192]&&ramp[192]<ramp[255]);
console.log('Field mix band gain, stereo isolation, onset accent, peak limit and tap-change fade passed');

const {FieldStereoReply}=require('./devices.js');
const replySignal=()=>{
 const left=new Float32Array(16000),right=left.slice();
 left[1000]=.5;left[6000]=.5;
 return [left,right];
};
const dry=replySignal(),bypass=new FieldStereoReply(16000,33,57);
bypass.render(dry);
assert.deepEqual(dry,replySignal());
const whole=new FieldStereoReply(16000,33,57),wet=replySignal();
whole.configure(.125);whole.render(wet);
assert.equal(wet[0][1000],.5);
assert.equal(wet[1][1000],0);
assert(wet[0][1000+528]>wet[1][1000+912]*2);
assert(wet[1][1000+912]>0);
assert(wet[1][1000+912]!==wet[1][6000+912]);
const split=new FieldStereoReply(16000,33,57),blocks=replySignal();
split.configure(.125);
for(let start=0;start<16000;start+=127)split.render(blocks.map(channel=>channel.subarray(start,start+127)));
assert.deepEqual(blocks,wet);
split.render([new Float32Array(128).fill(.5),new Float32Array(128)]);
split.configure(0);split.configure(.125);
const cleared=[new Float32Array(1024),new Float32Array(1024)];
split.render(cleared);assert(cleared.every(channel=>channel.every(v=>v===0)));
console.log('Stem reply preserves dry transients, keeps source localization, clocks across blocks and clears stale audio');
