'use strict';

// Exercise the actual packed firmware against the same CPU as the browser.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { FieldCPU } = require('./cpu.js');
const cart = fs.readFileSync(process.argv[2] || path.join(__dirname, '..', 'theseus.fc32'));
assert.equal(cart.toString('ascii', 0, 4), 'FC32');
assert.equal(cart.readUInt32LE(4), 1);
let crc = 0xffffffff;
for (const byte of cart.subarray(0, -4)) {
 crc ^= byte;
 for (let b = 0; b < 8; b++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
}
assert.equal((~crc) >>> 0, cart.readUInt32LE(cart.length - 4));
const firmwareBytes = cart.readUInt32LE(8), kernelBytes = cart.readUInt32LE(12);
const imageBytes = cart.readUInt32LE(16), fileCount = cart.readUInt32LE(20);
assert.equal(imageBytes, 0);
const firmware = cart.subarray(24, 24 + firmwareBytes);
const imageAt = 24 + firmwareBytes + kernelBytes, image = cart.subarray(imageAt, imageAt + imageBytes);
const names = new Set();
let at = imageAt + imageBytes;
for (let f = 0; f < fileCount; f++) {
 const pathSize = cart.readUInt16LE(at), dataSize = cart.readUInt32LE(at + 2);
 const name = cart.toString('utf8', at + 6, at + 6 + pathSize);
 assert(!names.has(name) && !name.includes('..') && !name.startsWith('/'));
 names.add(name);
 at += 6 + pathSize + dataSize;
}
assert.equal(at, cart.length - 4);
for (const name of ['index.html', 'three.min.js', 'lettering/Register.woff', 'THIRD-PARTY.md', 'game/game.js']) {
 assert(names.has(name), 'missing ' + name);
}

let seek = -1, flips = 0, mounts = 0, frames = 0;
const queue = [0x10, 0x41], delivered = [];
const bios=fs.readFileSync(path.join(__dirname,'monitor.rom'));
assert.equal(bios.toString('ascii',0,4),'FSBI');
const codeEnd=8+bios.readUInt32LE(4), plate=bios.subarray(codeEnd);
assert.equal(plate.length,320*240*2);
const copied=Buffer.alloc(plate.length);
const monitor=new FieldCPU(bios.subarray(8,codeEnd),{write(address,value){
 const port=address-0xffff0000;
 if(port===0x20)seek=value;
 else if(port===0x24){copied.writeUInt32LE(value,seek);seek+=4}
 else {assert.equal(port,0x104);flips++}
}});
monitor.ram.set(plate);
for(let tick=0;tick<72;tick++)assert.equal(monitor.run(250000),'wait');
assert.equal(monitor.run(250000),'halt');
assert.deepEqual(copied,plate);assert.equal(flips,1);
const cpu = new FieldCPU(firmware, {
 read(address) {
  if (address === 0xffff0010) return queue.length;
  assert.equal(address, 0xffff0014);
  return queue.shift();
 },
 service(id, core) {
  if (id === 0) mounts++;
  else if (id === 1) frames++;
  else { assert.equal(id, 2); delivered.push(core.r[1]); }
 }
});
cpu.ram.set(image);
function vblank() {
 let outcome;
 for (let slices = 0; slices < 1000; slices++) {
  outcome = cpu.run(123);
  if (outcome === 'wait') return;
  assert.equal(outcome, 'budget');
 }
 assert.fail('firmware failed to yield');
}
assert.equal(mounts, 0);
vblank();
assert.equal(mounts, 1);
assert.equal(frames, 1);
assert.deepEqual(delivered, [0x10, 0x41]);
vblank();
assert.equal(frames, 2);
console.log('Field cart: CRC, complete payload, native boot picture, hold, pad dispatch and frame loop passed');
