'use strict';

// The station and cartridge kernels share this four-byte instruction assembler.
function createFieldAssembler() {
  const code = [], labels = new Map(), fixups = [];
  const op = (opcode, a = 0, b = 0, c = 0) => code.push(opcode, a, b, c);
  const label = name => labels.set(name, code.length / 4);
  const ldi = (reg, value) => op(1, reg, value & 255, (value >>> 8) & 255);
  function branch(name, condition) {
    fixups.push({ at: code.length, name, conditional: condition !== undefined });
    if (condition === undefined) op(11);
    else op(12, condition);
  }
  function finish() {
    for (const { at, name, conditional } of fixups) {
      const target = labels.get(name);
      if (target === undefined || target > 0xffff) throw Error('Invalid kernel branch ' + name);
      const operand = at + (conditional ? 2 : 1);
      code[operand] = target & 255;
      code[operand + 1] = target >>> 8;
    }
    return Uint8Array.from(code);
  }
  return { op, ldi, label, branch, labels, finish };
}
if (typeof module !== 'undefined' && module.exports) module.exports = { createFieldAssembler };
