'use strict';

const assert = require('node:assert/strict');
const { TaleRecorder, capacity } = require('../../game/tales.js');
const { createTheseusTales } = require('./tales.js');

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

// The caller supplies a booted production machine with its mount frame open.
function verifyTheseusTales(runtime) {
  let maximum = 0, steps = 0, maximumSlice = 0;
  function nextBlank() {
    runtime.endFrame();
    runtime.beginFrame();
  }
  let allowed = Infinity;
  const adapter = {
    machine: runtime.machine,
    get remainingCycles() { return Math.min(runtime.remainingCycles, allowed); },
    command(op, args) {
      const before = runtime.machine.cpu.cycles;
      const result = runtime.command(op, args);
      const cost = runtime.machine.cpu.cycles - before;
      maximumSlice = Math.max(maximumSlice, cost);
      assert(cost > 0 && cost < 7168, 'bounded tale command retains station reserve');
      allowed -= cost;
      return result;
    }
  };
  function compare(bytes, script) {
    const save = bytes && { readTales: () => bytes.slice(), persisted: false, writeTales: () => true };
    const guest = createTheseusTales(adapter);
    const js = new TaleRecorder(seed, save, true);
    const rom = new TaleRecorder(seed, save, true, guest);
    assert.deepEqual(guest.snapshot(), js.bankImage());
    for (const [kind, place, data] of script) {
      nextBlank();
      const before = runtime.machine.cpu.cycles;
      js.observe(kind, place, data);
      rom.observe(kind, place, data);
      assert.deepEqual(guest.snapshot(), js.bankImage(), kind + ' at event ' + js.clock);
      assert.deepEqual(rom.records, js.records);
      assert.deepEqual(rom.model, js.model);
      assert.deepEqual(rom.trace, js.trace);
      maximum = Math.max(maximum, runtime.machine.cpu.cycles - before);
      steps++;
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

  // Every wait scans the whole older prefix when its predecessor was evicted.
  const missingLinks = new TaleRecorder(seed, null);
  while (missingLinks.records.length < capacity) missingLinks.observe('wait', 'wood');
  for (const record of missingLinks.records) record.previous = 0xfffffff0;
  compare(missingLinks.bankImage(), [['ride', 'landing']]);

  const host = new TaleRecorder(seed, { readTales: () => edge.bankImage() }, true);
  host.clock = 1000;
  const fullBank = host.bankImage();
  const guest = createTheseusTales(adapter);
  const pending = new TaleRecorder(seed, { readTales: () => fullBank }, true, guest);
  // Allow one real slice, then deliver a burst larger than the RAM input ring.
  allowed = 8192;
  const burst = Array.from({ length: 40 }, (_, i) => mixed[i % mixed.length]);
  for (const [kind, place, data] of burst) {
    host.observe(kind, place, data);
    pending.observe(kind, place, data);
  }
  assert(guest.busy);
  assert.equal(pending.clock, 1000);
  let blanks = 0;
  while (guest.busy) {
    assert(++blanks < 30, 'burst must finish');
    nextBlank();
    allowed = 100000;
    guest.drain();
    assert(allowed >= 1024, 'drain preserves station reserve');
  }
  assert.deepEqual(guest.snapshot(), host.bankImage());
  assert.deepEqual(pending.trace, host.trace);
  assert.deepEqual(pending.model, host.model);
  return { steps, maximum, maximumSlice, burst: burst.length, blanks };
}

module.exports = { verifyTheseusTales };
