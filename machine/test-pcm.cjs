'use strict';
const assert=require('node:assert/strict');
const {FieldPcmVoices,fieldDecodePcm}=require('./pcm.js');

const unit=new FieldPcmVoices(8);
const data={sampleRate:4,pcm:Float32Array.of(0,1,0,-1)};
function render(frames){
 const left=new Float32Array(frames),right=new Float32Array(frames);
 unit.render(left,right);
 return [[...left],[...right]];
}

unit.start(data,{pan:-1});
assert.deepEqual(render(8),[[0,.5,1,.5,0,-.5,-1,-.5],Array(8).fill(0)]);
assert.equal(unit.voices.length,0);

const loop=unit.start({...data,loopStart:1,loopEnd:3},{rate:2,pan:-1});
assert.deepEqual(render(6)[0],[0,1,0,1,0,1]);
unit.stop(loop,3/8);
assert.deepEqual(render(4)[0],[0,Math.fround(2/3),0,0]);
assert.equal(unit.voices.length,0);

const notes=Array.from({length:24},()=>unit.start(data));
unit.stop(notes[12],1);
const newest=unit.start(data);
assert.equal(unit.voices.length,24);
assert(!unit.voices.includes(notes[12]));
assert(unit.voices.includes(notes[0]));
assert(unit.voices.includes(newest));
unit.clear();
assert.deepEqual([...fieldDecodePcm(Uint8Array.of(0,64,128,192),'s8')],[0,.5,-1,-.5]);
assert.deepEqual([...fieldDecodePcm(Uint8Array.of(0,127,129),'log8')],[0,1,-1]);
const ramp={sampleRate:8,pcm:Float32Array.from({length:16},(_,i)=>i/16),loopStart:0,loopEnd:16};
const pattern=[[0,64],[12,32],[0,0]];
const patterned=unit.start(ramp,{pan:-1});
assert(unit.setSequence(patterned,pattern,2));
pattern[0][1]=0; // Writes latch a copy.
assert.deepEqual(render(3)[0],[0,1/16,2/32]);
assert.equal(unit.setSequence(patterned,[[25,64]],1),false);
assert.deepEqual(render(5)[0],[4/32,0,0,8/16,9/16]);
assert(unit.setSequence(patterned,null));
assert.deepEqual(render(1)[0],[10/16]);
unit.clear();
assert.equal(unit.setSequence(patterned,[[0,64]],1),false);
const beacon=unit.start({pcm:Float32Array.of(1,1),sampleRate:8,loopStart:0,loopEnd:2});
unit.setSequence(beacon,[[0,64,-64],[0,16,64]],1);
const [beaconL,beaconR]=render(2);
assert(Math.abs(beaconL[0]-1)<1e-6&&Math.abs(beaconR[0])<1e-6);
assert(Math.abs(beaconL[1])<1e-6&&Math.abs(beaconR[1]-.25)<1e-6);
beacon.pan=1;
assert(Math.abs(render(1)[0][0]-Math.SQRT1_2)<1e-6);
beacon.pan=0;
assert(unit.setSequence(beacon,[[0,64,-64],[0,64,64]],4,2));
assert.deepEqual(render(4)[0],[1,1,1,1]);
const [slewL,slewR]=render(3);
assert.deepEqual(slewL,[1,.5,Math.fround(Math.cos(Math.PI/2))]);
assert.deepEqual(slewR,[0,.5,1]);
console.log('FS32 PCM interpolation, looping, voice release, voice budget signed/logarithmic decoding and pitch/level sequencing passed');
