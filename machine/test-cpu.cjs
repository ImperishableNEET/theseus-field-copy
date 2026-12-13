'use strict';
const assert = require('node:assert/strict');
const { FieldCPU } = require('./cpu.js');
const rom = (...rows) => Uint8Array.from(rows.flat());
const program = rom(
  [1, 0, 0xaa, 0x55], [1, 1, 1, 0], [1, 2, 3, 0], [15, 3, 2, 2],
  [2, 4, 3, 1], [3, 5, 1, 2], [4, 6, 4, 3], [5, 7, 3, 1],
  [6, 8, 4, 3], [7, 9, 1, 2], [8, 10, 5, 1],
  [10, 0, 4, 0xfd], [9, 11, 4, 0xfd], [12, 1, 15, 0], [255, 0, 0, 0],
  [13, 0, 0, 0], [12, 12, 14, 0], [11, 19, 0, 0], [255, 0, 0, 0],
  [14, 31, 0, 0], [10, 0, 13, 4], [9, 14, 13, 4], [0, 0, 0, 0]
);
let io = 0;
const cpu = new FieldCPU(program, {
  service(id, machine) {
    assert.equal(id, 31); machine.r[13] = 0xffff0000;
  },
  write(address, value) { assert.equal(address, 0xffff0004); io = value; },
  read(address) { assert.equal(address, 0xffff0004); return io + 1; }
});
assert.equal(cpu.run(0), 'budget');
assert.equal(cpu.run(4), 'budget');
assert.equal(cpu.pc, 4);
assert.equal(cpu.run(100), 'wait');
assert.equal(cpu.pc, 16);
assert.deepEqual([...cpu.r.slice(0, 12)], [0x55aa, 1, 3, 9, 10, 0xfffffffe, 8, 9, 3, 8, 0x7fffffff, 0x55aa]);
assert.deepEqual([...cpu.ram.slice(7, 11)], [0xaa, 0x55, 0, 0]);
assert.equal(cpu.run(100), 'halt');
assert.equal(cpu.halted, true);
assert.equal(cpu.r[14], 0x55ab);
assert.equal(cpu.run(1), 'halt');
assert.throws(() => new FieldCPU(new Uint8Array(3)), /four-byte/);
assert.throws(() => new FieldCPU(rom([2, 16, 0, 0])).run(1), /register 16/);
assert.throws(() => new FieldCPU(rom([11, 8, 0, 0])).run(1), /branch outside/);
assert.throws(() => new FieldCPU(rom([255, 0, 0, 0])).run(1), /opcode 255/);
const outside = new FieldCPU(rom([9, 0, 1, 0]));
outside.r[1] = outside.ram.length - 2;
assert.throws(() => outside.run(1), /unmapped word/);

// A firmware SYS can invoke a cartridge kernel on the same CPU. Both runs
// spend from the same blank, including the SYS and WAIT or HALT instructions.
const firmware = rom([14, 0, 0, 0], [13, 0, 0, 0], [0, 0, 0, 0]);
const kernel = rom([1, 0, 42, 0], [0, 0, 0, 0]);
const nested = new FieldCPU(firmware, {
  service(id, machine) {
    const returnPC = machine.pc;
    machine.program = kernel;
    machine.pc = 0;
    assert.equal(machine.run(40), 'halt');
    machine.program = firmware;
    machine.pc = returnPC;
    machine.halted = false;
  }
});
nested.dispatchBudget = { remaining: 3 };
assert.equal(nested.run(100000), 'budget');
assert.equal(nested.dispatchBudget.remaining, 0);
assert.equal(nested.pc, 1);
assert.equal(nested.r[0], 42);
nested.dispatchBudget.remaining = 1;
assert.equal(nested.run(100000), 'wait');
assert.equal(nested.dispatchBudget.remaining, 0);
assert.equal(nested.pc, 2);
console.log('FieldCPU: all 16 opcodes, RAM, MMIO, instruction budgeting, vblank and faults passed');
