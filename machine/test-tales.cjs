'use strict';
const assert = require('node:assert/strict');
const { FieldSave } = require('./save.js');
const { TaleRecorder, pack, unpack, capacity } = require('../game/tales.js');

const seed = 341;
const sample = { category: 2, place: 3, entity: 4, time: 0x12345678, concepts: 0x35,
 base: 93, uses: 17, decay: 2, outcome: 7 };
const packed = pack(sample);
assert(packed instanceof Uint8Array);
assert.equal(pack({ ...sample, time: 0 }).byteLength, packed.byteLength);
assert.deepEqual(unpack(packed), sample);

const full = new TaleRecorder(seed, null, false);
full.observe('drain', 'intake');
assert.equal(full.records.length, 1);
const drain = { ...full.records[0] };
const freshInterest = full.interest(drain);
assert(full.interest({ ...drain, uses: drain.uses + 1 }) < freshInterest);
for (let i = 1; i < capacity; i++) {
 full.observe('fork', 'quay', { roofVisible: true, familiar: false });
}
assert.equal(full.records.length, capacity);
assert(full.interest(drain) < freshInterest);
const lowest = full.records.reduce((left, right) => full.interest(left) <= full.interest(right) ? left : right);
assert.notEqual(lowest.category, drain.category);
const before = [...full.records];
full.observe('fork', 'quay', { roofVisible: true, familiar: false });
assert.equal(full.records.length, capacity);
assert(full.records.some(record => record.category === drain.category && record.time === drain.time));
const retainedTimes = new Set(full.records.map(record => record.time));
const evicted = before.filter(record => !retainedTimes.has(record.time));
assert.equal(evicted.length, 1);
assert(full.interest(evicted[0]) <= full.interest(lowest));

// Compare every cull and normalized vote against the original host formulas.
const baseline = new TaleRecorder(seed, null);
const script = [
 ['pair', 'wood'], ['leave', 'wood'], ['return', 'wood'], ['repeat', 'wood'], ['wait', 'wood'],
 ['fork', 'quay', { looked: true }], ['fork', 'quay', { familiar: true }],
 ['fork', 'quay', { looked: true, familiar: true }], ['ride', 'landing'],
 ['fork', 'quay'], ['drain', 'intake'], ['shaft', 'shaft'], ['leave', 'sand']
];
const culls = [];
for (let i = 0; i < 180; i++) {
 const [kind, place, options] = script[i % script.length];
 const nextClock = baseline.clock + 1;
 const oldInterest = r => r.base / ((1 + r.uses) * (1 + (nextClock - r.time) / (16 * 2 ** r.decay)));
 const retained = baseline.records.slice();
 if (retained.length === capacity) {
  const lowest = retained.reduce((a, b) => oldInterest(a) <= oldInterest(b) ? a : b);
  retained.splice(retained.indexOf(lowest), 1);
  culls.push(lowest.time);
 }
 baseline.observe(kind, place, options);
 const observed = baseline.records.at(-1);
 assert.deepEqual(baseline.records.map(r => r.time), [...retained, observed].map(r => r.time));
 const counts = {
  repeat: baseline.records.filter(r => r.category === 4).length,
  look: baseline.records.filter(r => r.concepts & 16).length,
  return: baseline.records.filter(r => r.category === 6 && (r.concepts & 4)).length
 };
 const total = 3 + counts.repeat + counts.look + counts.return;
 for (const [name, count] of Object.entries(counts)) {
  assert.equal(baseline.model.votes[name] / baseline.model.total, (1 + count) / total);
 }
}
assert.equal(culls.length, 116);

const tie = new TaleRecorder(seed, null);
while (tie.records.length < capacity) tie.observe('drain', 'intake');
// At the next event these two records have equal interest of 16.
Object.assign(tie.records[62], { base: 18, decay: 0 });
Object.assign(tie.records[63], { base: 17, decay: 0 });
tie.observe('drain', 'intake');
assert.match(tie.trace.at(-1).observation, /culled #63\b/);
assert(tie.records.some(r => r.time === 64));

const hostItems = new Map();
const host = {
 getItem(key) { return hostItems.get(key) ?? null; },
 setItem(key, value) { hostItems.set(key, String(value)); }
};
const battery = new FieldSave(host);
battery.setItem('return-copy-043-basin-v1', '{"seed":341}');
const dictionary = battery.ram.slice(0, FieldSave.USER_OFFSET);
const saved = new TaleRecorder(seed, battery, false);
saved.observe('pair', 'wood', { gap: 0.64 });
saved.observe('ride', 'landing');
assert.equal(saved.persistent, true);
const reloadedBattery = new FieldSave(host);
assert.deepEqual(reloadedBattery.ram.slice(0, FieldSave.USER_OFFSET), dictionary);
assert(reloadedBattery.ram.subarray(FieldSave.USER_OFFSET).some(byte => byte !== 0));
const reloaded = new TaleRecorder(seed, reloadedBattery, false);
assert.deepEqual(reloaded.records, saved.records);
reloaded.observe('drain', 'intake');
assert.deepEqual(new TaleRecorder(seed, new FieldSave(host), false).records, reloaded.records);

const unavailable = {
 getItem() { return null; },
 setItem() { throw new DOMException('Storage disabled', 'SecurityError'); }
};
for (const save of [null, new FieldSave(unavailable)]) {
 const volatile = new TaleRecorder(seed, save, false);
 volatile.observe('ride', 'landing');
 assert.equal(volatile.records.length, 1);
 assert.equal(volatile.persistent, false);
}
assert.equal(new TaleRecorder(seed, new FieldSave(unavailable), false).records.length, 0);

const columns = ['event', 'observation', 'hypothesis', 'association', 'eligibility', 'expression'];
function runLatch(debug) {
 const recorder = new TaleRecorder(seed, null, debug);
 recorder.observe('pair', 'wood', { gap: 0.64 });
 recorder.observe('leave', 'wood');
 recorder.observe('return', 'wood');
 recorder.observe('repeat', 'wood', { gap: 0.64 });
 recorder.observe('wait', 'wood');
 assert.equal(recorder.trace.length, 5);
 for (const row of recorder.trace) {
  for (const column of columns) assert.equal(typeof row[column], 'string', column);
 }
 return recorder;
}
const debug = runLatch(true);
assert.equal(debug.trace.filter(row => row.expression !== '—').length, 1);
assert.match(debug.trace.at(-1).expression, /stub/i);
for (const column of columns.slice(1)) {
 assert(debug.trace.some(row => row[column].trim() && row[column] !== '—'), column);
}
const normal = runLatch(false);
assert(normal.trace.every(row => row.expression === '—'));

function returnToLatch(recorder, gap = 0.64) {
 recorder.observe('leave', 'wood');
 recorder.observe('return', 'wood');
 recorder.observe('repeat', 'wood', { gap });
}

const repeated = new TaleRecorder(seed, null, true);
repeated.observe('pair', 'wood', { gap: 0.64 });
returnToLatch(repeated, 0.84);
// This answer was interrupted. The next cycle still uses the original pair.
returnToLatch(repeated, 0.46);
repeated.observe('wait', 'wood', { gap: 0.64 });
assert.match(repeated.trace.at(-1).expression, /stub/);
assert.equal(repeated.model.linked, 1);
repeated.observe('wait', 'wood', { gap: 0.64 });
assert.equal(repeated.trace.at(-1).expression, '—');
assert.equal(repeated.model.linked, 1);

const mismatched = new TaleRecorder(seed, null, true);
mismatched.observe('pair', 'wood', { gap: 0.64 });
mismatched.observe('pair', 'wood', { gap: 0.94 });
returnToLatch(mismatched, 0.94);
mismatched.observe('wait', 'wood', { gap: 0.64 });
assert.match(mismatched.trace.at(-1).eligibility, /Different interval/);

const compacted = new TaleRecorder(seed, null, true);
compacted.observe('pair', 'wood', { gap: 0.64 });
returnToLatch(compacted);
// Keep the first cycle, but cull the second departure and return.
const firstCycle = compacted.records.slice();
compacted.observe('leave', 'wood');
compacted.observe('return', 'wood');
for (const r of compacted.records.slice(4)) r.base = 0;
while (compacted.records.length < capacity) compacted.observe('drain', 'intake');
compacted.observe('repeat', 'wood', { gap: 0.64 });
compacted.observe('wait', 'wood', { gap: 0.64 });
assert(firstCycle.every(r => compacted.records.includes(r)));
assert.match(compacted.trace.at(-1).eligibility, /Incomplete return sequence/);
assert.equal(compacted.model.linked, 1);

const separated = new TaleRecorder(seed, null, true);
separated.observe('pair', 'wood', { gap: 0.64 });
returnToLatch(separated);
separated.observe('pair', 'wood', { gap: 0.94 });
separated.records.at(-1).base = 0;
while (separated.records.length < capacity) separated.observe('drain', 'intake');
// Culling the intervening pair must not associate this wait with an old repeat.
separated.observe('wait', 'wood', { gap: 0.64 });
assert.equal(separated.model.linked, 0);
assert.equal(separated.trace.at(-1).expression, '—');

const latchBattery = new FieldSave(host, 'tale-latch-reload');
const beforeReturnReload = new TaleRecorder(seed, latchBattery, true);
beforeReturnReload.observe('pair', 'wood', { gap: 0.64 });
beforeReturnReload.observe('leave', 'wood');
beforeReturnReload.observe('return', 'wood');
const afterReturnReload = new TaleRecorder(seed, new FieldSave(host, 'tale-latch-reload'), true);
afterReturnReload.observe('return', 'wood');
assert.equal(afterReturnReload.clock, beforeReturnReload.clock);
afterReturnReload.observe('repeat', 'wood', { gap: 0.64 });
afterReturnReload.observe('wait', 'wood', { gap: 0.64 });
assert.match(afterReturnReload.trace.at(-1).expression, /stub/);
const afterWaitReload = new TaleRecorder(seed, new FieldSave(host, 'tale-latch-reload'), true);
assert.equal(afterWaitReload.model.linked, 1);
returnToLatch(afterWaitReload);
afterWaitReload.observe('wait', 'wood', { gap: 0.64 });
assert.match(afterWaitReload.trace.at(-1).eligibility, /Cooldown/);

const legacyBattery = new FieldSave(host, 'tale-v1-history');
const legacy = new Uint8Array(16 + capacity * packed.length);
const legacyHeader = new DataView(legacy.buffer);
legacyHeader.setUint32(0, 0x454c4154, true);
legacyHeader.setUint8(4, 1);
legacyHeader.setUint8(5, debug.records.length);
legacyHeader.setUint32(8, seed, true);
legacyHeader.setUint32(12, debug.clock, true);
debug.records.forEach((r, i) => legacy.set(pack(r), 16 + i * packed.length));
legacyBattery.writeTales(legacyBattery.readTales(legacy.length), legacy);
const upgraded = new TaleRecorder(seed, legacyBattery, true);
assert.deepEqual(upgraded.records.map(pack), debug.records.map(pack));
assert.equal(upgraded.model.linked, 0);
returnToLatch(upgraded);
upgraded.observe('wait', 'wood', { gap: 0.64 });
assert.match(upgraded.trace.at(-1).eligibility, /Cooldown/);
assert.equal(upgraded.model.linked, 1);
assert.equal(new TaleRecorder(seed, new FieldSave(host, 'tale-v1-history'), true).model.linked, 1);

const hidden = new TaleRecorder(seed, null, true);
const exposed = new TaleRecorder(seed, null, true);
const fork = { looked: false, ferryAudible: false, familiar: false };
hidden.observe('fork', 'quay', { ...fork, roofVisible: false });
exposed.observe('fork', 'quay', { ...fork, roofVisible: true });
assert.equal(exposed.trace[0].hypothesis, hidden.trace[0].hypothesis);
assert.equal(exposed.trace[0].expression, '—');
console.log('Tales: binary records, interest culling, reload, volatile saves, latch trace and fork exposure passed');

// Replay timed knocks and movement samples through the actual director.
const vm = require('node:vm');
const source = require('node:fs').readFileSync(require.resolve('../game/director.js'), 'utf8');
function replay(debug) {
 const t = new TaleRecorder(seed, null, debug);
 const position = { x:0, z:0 };
 const c = vm.createContext({ THREE:{ Vector3:class {}, Raycaster:class {} },
  passages:[{ wet:true, latch:{ x:0, z:0 } }], hero:{position}, fieldTales:t,
  phase:'desert', doorOpen:false, taps:[], saveBasin(){}, tone(){}, noise(){} });
 vm.runInContext(source+'\nconductor={memory:{},clock:0};globalThis.d=conductor;playDoorTap=()=>taps.push(conductor.clock)', c);
 function knock(time) { c.d.clock=time; c.knockAtDoor(); }
 function sample(time,x,step) {
  c.d.clock=time; position.x=x; c.updateDoorAnswer(c.d, position, step, false);
 }
 knock(0); knock(.64);
 for (const start of [2,6,10]) {
  sample(start-.5,9,1); sample(start-.1,0,1);
  knock(start); knock(start+.64);
  sample(start+1.2,0,start===10?1:0); sample(start+2,0,0);
 }
 assert.deepEqual(c.taps,[3.2,4,7.2,8]);
 assert.equal(t.trace.length,12);
 assert.equal(t.trace.at(-1).observation,'repeat · 640 ms');
 if(debug) {
  assert.match(t.trace[4].expression,/stub/);
  assert.match(t.trace[8].eligibility,/Cooldown/);
 } else assert(t.records.every(r=>r.uses===0));
 return t.trace;
}
replay(false);
const trace = replay(true);
assert.deepEqual(replay(true),trace);
if(process.argv.includes('--trace'))console.table(trace);
console.log('Director replay passed, including cooldown, movement cancellation and unchanged taps');
