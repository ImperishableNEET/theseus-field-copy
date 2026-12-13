'use strict';

// A tale bank has the existing v2 save layout. Its transient mailbox follows it.
const FieldTaleFirmware = (() => {
  const assemble = typeof module !== 'undefined' && module.exports ?
    require('./assembler.js').createFieldAssembler : createFieldAssembler;
  const { op, ldi, label, branch, labels, finish } = assemble();
  const base = 0x60000, size = 1314, control = 0x60580, ring = 0x60600;
  const ringSize = 32, ringStride = 32, budget = 100000;
  const read = 0, write = 4, changed = 8, culled = 12, culledUses = 16;
  const record = 20, time = 24, properties = 28, outcome = 32, previous = 36;
  const candidate = 40, lowest = 44, count = 48, cursor = 52;
  const high = 56, low = 60;
  const repeat = 64, look = 68, familiar = 72, linked = 76;
  const copy = (a, b) => op(5, a, b, b);
  const add = (a, b, c) => op(2, a, b, c);
  const sub = (a, b, c) => op(3, a, b, c);
  const and = (a, b, c) => op(4, a, b, c);
  const or = (a, b, c) => op(5, a, b, c);
  const xor = (a, b, c) => op(6, a, b, c);
  const mul = (a, b, c) => op(15, a, b, c);
  const load = (a, b, offset = 0) => op(9, a, b, offset & 255);
  const store = (a, b, offset = 0) => op(10, a, b, offset & 255);
  const shl = (a, b, n, t = 11) => { ldi(t, n); op(7, a, b, t); };
  const shr = (a, b, n, t = 11) => { ldi(t, n); op(8, a, b, t); };
  const mask = (a, b, bits, t = 11) => { ldi(t, bits); and(a, b, t); };
  const fromBase = (a, offset) => { ldi(a, offset); add(a, a, 15); };
  const compare = (result, input, value) => { ldi(result, value); xor(result, input, result); };
  const get = (a, offset) => load(a, 12, offset);
  const put = (a, offset) => store(a, 12, offset);
  const indexed = (a, index, shift, offset) => {
    shl(a, index, shift);
    fromBase(11, offset);
    add(a, a, 11);
  };
  function init() {
    ldi(13, 0); ldi(14, 1); ldi(15, 6); shl(15, 15, 16); fromBase(12, control - base);
  }
  function increment(offset) {
    get(9, offset); add(9, 9, 14); put(9, offset);
  }

  label('observe');
  init();
  put(13, changed); put(13, culled); put(13, culledUses);
  get(0, read); get(1, write); xor(1, 1, 0); branch('readEvent', 1); op(0);
  label('readEvent');
  indexed(1, 0, 5, ring - base);
  add(0, 0, 14); mask(0, 0, ringSize - 1); put(0, read);
  load(2, 1);                     // category
  load(3, 1, 4);                 // place
  load(4, 1, 8);                 // interval or outcome
  put(4, outcome);
  load(5, 15, 12); add(5, 5, 14); put(5, time);
  put(13, previous);
  put(13, cursor);                // no latch selected
  // Category supplies entity, decay, tag, and base significance.
  const definitions = [
    [1, 1, 1, 40, 1], [2, 1, 0, 18, 0], [3, 1, 4, 38, 1],
    [4, 1, 5, 70, 2], [5, 1, 2, 56, 1], [6, 2, 0, 18, 0],
    [7, 3, 32, 38, 1], [8, 4, 64, 100, 3], [9, 5, 0, 100, 3],
    [10, 6, 0, 34, 1], [11, 7, 32, 26, 1]
  ];
  for (const [id, entity, tags, significance, decay] of definitions) {
    label('event' + id);
    compare(6, 2, id); branch(id < definitions.length ? 'event' + (id + 1) : 'done', 6);
    ldi(6, entity | decay << 8); ldi(7, tags); ldi(8, significance);
    branch(entity === 1 ? 'latch' : id === 6 ? 'fork' : 'pack');
  }

  label('latch');
  compare(9, 3, 1); fromBase(10, 1296); branch('sand', 9); branch('latchHead');
  label('sand');
  compare(9, 3, 2); branch('pack', 9);
  fromBase(10, 1305);
  label('latchHead');
  load(9, 10, 8); mask(9, 9, 255);
  compare(4, 2, 3); branch('appendLatch', 4);
  xor(9, 9, 2); branch('appendLatch', 9); branch('done');
  label('appendLatch');
  load(9, 10, 4); branch('oldHead', 9);
  compare(4, 2, 1); branch('knownHead', 4);
  store(5, 10); branch('knownHead');
  label('oldHead');
  sub(4, 9, 13); add(4, 4, 14); branch('knownHead', 4);
  copy(9, 13);                   // legacy unknown predecessor
  label('knownHead');
  put(9, previous); store(5, 10, 4);
  // Preserve adjacent bytes when updating the unaligned one-byte category.
  load(9, 10, 8); shr(9, 9, 8); shl(9, 9, 8); or(9, 9, 2); store(9, 10, 8);
  branch('pack');

  label('fork');
  // Raw bit flags, and unshifted exit, arrival, origin IDs.
  load(4, 1, 12); load(9, 1, 16); shl(9, 9, 4); or(4, 4, 9);
  load(9, 1, 20); shl(9, 9, 7); or(4, 4, 9);
  load(9, 1, 24); shl(9, 9, 11); or(4, 4, 9); put(4, outcome);
  load(9, 1, 12); mask(10, 9, 2); shl(10, 10, 3); or(7, 7, 10);
  mask(10, 9, 8); shr(10, 10, 1); or(7, 7, 10);
  load(9, 1, 28); branch('forkGap', 9); branch('pack');
  label('forkGap'); load(9, 1, 8); put(9, outcome);

  label('pack');
  shl(6, 6, 16); shl(3, 3, 8); or(6, 6, 3); or(6, 6, 2); put(6, record);
  shl(8, 8, 16); or(8, 8, 7); put(8, properties);
  store(5, 15, 12);
  load(0, 15, 4); shr(0, 0, 8); mask(0, 0, 255); put(0, count);
  compare(1, 0, 64); branch('append', 1);
  put(13, lowest);
  put(14, cursor);
  label('chooseLowest');
  // Compare candidate vs incumbent by exact unsigned cross products.
  get(0, cursor); indexed(1, 0, 4, 16); put(1, candidate);
  get(0, lowest); indexed(0, 0, 4, 16);
  function product(a, b) {
    // a.base * 2^a.decay * (1+b.uses) * (clock-b.time+decayTicks[b.decay]).
    // Work in 16-bit limbs so the age's final carry and the full product survive.
    load(2, a, 8); shr(2, 2, 16); mask(2, 2, 255);
    load(3, a); shr(3, 3, 24); op(7, 2, 2, 3);
    load(3, b, 8); shr(3, 3, 24); add(3, 3, 14); mul(2, 2, 3);
    load(3, b); shr(3, 3, 24); ldi(4, 16); op(7, 4, 4, 3);
    get(3, time); load(5, b, 4); sub(3, 3, 5);
    mask(5, 3, 65535); add(5, 5, 4); shr(4, 5, 16);
    shr(3, 3, 16); add(3, 3, 4); mask(5, 5, 65535);
    mask(6, 2, 65535); shr(7, 2, 16);
    // The age high limb can be 65536. Split that extra carry before
    // forming the high limb's partial products.
    shr(8, 3, 16); mul(8, 8, 2); mask(3, 3, 65535);
    mul(2, 6, 5); mul(4, 6, 3); mul(5, 7, 5); mul(3, 7, 3);
    shr(6, 2, 16); shr(7, 4, 16);
    mask(4, 4, 65535); add(4, 4, 6); add(4, 4, 5);
    shr(6, 4, 16); add(6, 6, 7); add(6, 6, 3); add(6, 6, 8);
    shl(4, 4, 16); mask(2, 2, 65535); or(2, 2, 4);
    // r6:r2 = full unsigned result.
  }
  product(1, 0); put(6, high); put(2, low);
  product(0, 1);
  get(7, high); sub(8, 7, 6); shr(9, 8, 31);
  branch('newLowest', 9); branch('nextCandidate', 8);
  get(7, low); shr(8, 7, 16); shr(9, 2, 16); sub(8, 8, 9); shr(9, 8, 31);
  branch('newLowest', 9); branch('nextCandidate', 8);
  mask(7, 7, 65535); mask(2, 2, 65535); sub(8, 7, 2); shr(9, 8, 31);
  branch('newLowest', 9); branch('nextCandidate');
  label('newLowest'); get(0, cursor); put(0, lowest);
  label('nextCandidate');
  increment(cursor); compare(0, 9, 64); branch('chooseLowest', 0);

  get(0, lowest); indexed(1, 0, 4, 16); indexed(2, 0, 2, 1040);
  load(3, 1, 4); put(3, culled);
  load(3, 1, 8); shr(3, 3, 24); put(3, culledUses);
  ldi(4, 16); ldi(5, 4); ldi(6, 63);
  label('compact');
  xor(7, 0, 6); branch('moveRecord', 7); branch('compacted');
  label('moveRecord');
  for (const offset of [0, 4, 8, 12]) {
    load(3, 1, offset + 16); store(3, 1, offset);
  }
  load(3, 2, 4); store(3, 2);
  add(1, 1, 4); add(2, 2, 5); add(0, 0, 14); branch('compact');
  label('compacted');
  ldi(0, 63); put(0, count);
  label('append');
  get(0, count); indexed(1, 0, 4, 16); indexed(2, 0, 2, 1040);
  get(3, record); store(3, 1);
  get(3, time); store(3, 1, 4);
  get(3, properties); store(3, 1, 8);
  get(3, outcome); mask(3, 3, 65535); store(3, 1, 12);
  get(3, previous); store(3, 2);
  add(0, 0, 14); put(0, count); shl(0, 0, 8); or(0, 0, 14); add(0, 0, 14);
  store(0, 15, 4); put(14, changed);
  branch('model');

  label('refresh');
  init();
  load(0, 15, 4); shr(0, 0, 8); mask(0, 0, 255); put(0, count);
  label('model');
  put(14, repeat); put(14, look); put(14, familiar); put(13, linked);
  get(0, count); branch('countEvidence', 0); branch('done');
  label('countEvidence');
  fromBase(1, 16); fromBase(2, 1040);
  ldi(8, 16); ldi(10, 4);
  label('scanRecord');
  load(3, 1); mask(4, 3, 255);
  compare(5, 4, 4); branch('scanLook', 5); increment(repeat);
  label('scanLook');
  load(5, 1, 8); and(6, 5, 8); branch('voteLook', 6); branch('scanFork');
  label('voteLook'); increment(look);
  label('scanFork'); compare(6, 4, 6); branch('scanWait', 6);
  and(6, 5, 10); branch('voteFamiliar', 6); branch('nextRecord');
  label('voteFamiliar'); increment(familiar); branch('nextRecord');
  label('scanWait');
  compare(6, 4, 5); branch('nextRecord', 6);
  load(6, 2); branch('scanLinks', 6); branch('nextRecord');
  label('scanLinks');
  // References always point to a strictly older ordinal. Stop at this slot.
  mask(3, 3, 0xff00); or(3, 3, 10);
  fromBase(7, 16);
  label('findPredecessor');
  xor(4, 7, 1); branch('checkPredecessor', 4); branch('nextRecord');
  label('checkPredecessor');
  load(4, 7, 4); xor(4, 4, 6); branch('nextPredecessor', 4);
  load(4, 7); mask(4, 4, 65535); xor(4, 4, 3); branch('nextRecord', 4);
  increment(linked); branch('nextRecord');
  label('nextPredecessor'); add(7, 7, 8); branch('findPredecessor');
  label('nextRecord');
  add(1, 1, 8); add(2, 2, 10); sub(0, 0, 14); branch('scanRecord', 0);
  label('done'); op(0);

  // Host expression selects the slot. The firmware applies its effect.
  label('express');
  init();
  indexed(0, 0, 4, 16); load(1, 0, 8); shl(2, 14, 24);
  add(1, 1, 2); store(1, 0, 8); op(0);

  return { program: finish(), entries: labels, base, size, control, ring, ringSize, ringStride, budget,
    read, write, changed, culled, culledUses, repeat, look, familiar, linked };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = { FieldTaleFirmware };
