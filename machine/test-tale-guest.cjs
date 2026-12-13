'use strict';
const assert = require('node:assert/strict');
const { FieldCPU } = require('./cpu.js');
const { FieldTaleFirmware: fw } = require('./tale-firmware.js');
const { FieldTaleGuest } = require('./tale-guest.js');
const { TaleRecorder, capacity } = require('../game/tales.js');

const seed = 341;
const observations = [
  ['pair', 'wood', { gap: 0.64 }],
  ['leave', 'wood'],
  ['return', 'wood'],
  ['return', 'wood'],
  ['repeat', 'wood', { gap: 0.66 }],
  ['wait', 'wood', { gap: 0.64 }]
];
const mixed = [
  ...observations, ['pair', 'sand', { gap: 0.44 }], ['leave', 'sand'], ['return', 'sand'],
  ['repeat', 'sand', { gap: 0.50 }], ['wait', 'sand', { gap: 0.44 }],
  ['fork', 'quay', { origin: 'shelf', exit: 'north', arrival: 'landing', looked: true, familiar: true, ferryAudible: true, roofVisible: true }],
  ['fork', 'shelf', { looked: true }],
  ['ride', 'landing'], ['drain', 'intake'], ['shaft', 'shaft'], ['journey', 'country', { outcome: 2 }],
  ['ford', 'ford', { outcome: 42 }]
];
let maximum = 0, total = 0, steps = 0;
function compare(bytes, script) {
  const save = bytes && { readTales: () => bytes.slice(), persisted: false, writeTales: () => true };
  const cpu = new FieldCPU(new Uint8Array([0, 0, 0, 0]));
  const original = cpu.program;
  cpu.r.fill(17);
  const guest = new FieldTaleGuest(cpu);
  const js = new TaleRecorder(seed, save, true);
  const rom = new TaleRecorder(seed, save, true, guest);
  assert.equal(fw.base, 0x60000);
  assert.deepEqual(guest.snapshot(), js.bankImage());
  for (const [kind, place, data] of script) {
    cpu.dispatchBudget = { remaining: 100000 };
    js.observe(kind, place, data);
    rom.observe(kind, place, data);
    assert.deepEqual(guest.snapshot(), js.bankImage(), kind + ' at event ' + js.clock);
    assert.deepEqual(rom.records, js.records);
    assert.deepEqual(rom.model, js.model);
    assert.deepEqual(rom.trace, js.trace);
    const dispatches = 100000 - cpu.dispatchBudget.remaining;
    assert(dispatches > 0 && dispatches <= 100000);
    maximum = Math.max(maximum, dispatches);
    total += dispatches;
    steps++;
    assert.equal(cpu.program, original);
    assert(cpu.r.every(value => value === 17));
  }
  return rom;
}

const story = compare(null, observations);
assert.equal(story.records.at(-1).uses, 1);
assert.equal(story.model.linked, 1);
assert.equal(story.clock, 5);
assert.equal(compare(null, Array.from({ length: 25 }, () => mixed).flat()).records.length, capacity);

// Reload a full v2 bank containing equal scores and a product whose age
// plus decay constant needs 33 bits. Also exercise byte-sized use penalties.
const edge = new TaleRecorder(seed, null);
while (edge.records.length < capacity) edge.observe('drain', 'intake');
Object.assign(edge.records[62], { base: 18, decay: 0 });
Object.assign(edge.records[63], { base: 17, decay: 0 });
assert.match(compare(edge.bankImage(), [['wait', 'sand']]).trace.at(-1).observation, /culled #63\b/);
edge.clock = 0xfffffffd;
for (const [i, r] of edge.records.entries()) {
  r.time = i + 1;
  r.base = (i * 17) & 255;
  r.uses = (i * 23) & 255;
  r.decay = i % 4;
}
compare(edge.bankImage(), [['fork', 'quay'], ['wait', 'sand']]);

// Leave only 500 instructions beyond the station reserve. The first event
// suspends during culling. More observations than the RAM ring can hold
// arrive before the next blank, which must not drop or reorder them.
const guest = new FieldTaleGuest();
const host = new TaleRecorder(seed, { readTales: () => edge.bankImage() }, true);
host.clock = 1000;
const fullBank = host.bankImage();
const pending = new TaleRecorder(seed, { readTales: () => fullBank }, true, guest);
const cpu = guest.cpu;
cpu.dispatchBudget = { remaining: 1524 };
const burst = Array.from({ length: 40 }, (_, i) => mixed[i % mixed.length]);
for (const [kind, place, data] of burst) {
  host.observe(kind, place, data);
  pending.observe(kind, place, data);
}
assert.equal(pending.clock, 1000);
assert.equal(cpu.dispatchBudget.remaining, 1024);
assert(guest.active && guest.backlog.length);
let blanks = 0, burstDispatches = 500, peakBlank = 500;
while (guest.active || guest.pending.length || guest.backlog.length) {
  assert(++blanks < 10);
  cpu.dispatchBudget = { remaining: 100000 };
  guest.drain();
  assert(cpu.dispatchBudget.remaining >= 1024);
  const used = 100000 - cpu.dispatchBudget.remaining;
  burstDispatches += used;
  peakBlank = Math.max(peakBlank, used);
}
assert.deepEqual(guest.snapshot(), host.bankImage());
assert.deepEqual(pending.trace, host.trace);
console.log('Guest tale replay matched after every observation; ' +
  (total / steps).toFixed(1) + ' mean and ' + maximum + ' peak FieldCPU dispatches per observation.');
console.log('A full-bank burst of ' + burst.length + ' observations drained in ' + blanks +
  ' subsequent blanks; ' + (burstDispatches / (1 + blanks)).toFixed(1) +
  ' mean and ' + peakBlank + ' peak tale dispatches per blank, including the initial constrained blank.');
