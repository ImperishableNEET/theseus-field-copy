'use strict';

const EX = {
  Interrupt: 0, AddressLoad: 4, AddressStore: 5, BusFetch: 6, BusData: 7,
  Syscall: 8, Break: 9, Reserved: 10, Coprocessor: 11, Overflow: 12
};
const BEV = 0x00400000;
const IRQ_MASK = 0xff00;
const signed16 = value => (value << 16) >> 16;
const signed32 = value => value | 0;
const unsigned32 = value => value >>> 0;

class CPUFault {
  constructor(code, address, coprocessor = 0) {
    this.code = code;
    this.address = address;
    this.coprocessor = coprocessor;
  }
}

class N32CPU {
  constructor(bus) {
    this.bus = bus;
    this.regs = new Uint32Array(32);
    this.cop0 = new Uint32Array(32);
    this.cop2Data = new Uint32Array(32);
    this.cop2Control = new Uint32Array(32);
    this.reset();
  }

  reset() {
    this.regs.fill(0);
    this.cop0.fill(0);
    this.cop2Data.fill(0);
    this.cop2Control.fill(0);
    this.pc = 0xbfc00000;
    this.hi = 0;
    this.lo = 0;
    this.cop0[12] = BEV;
    this.branch = null;
    this.load = null;
    this.inFlight = null;
    this.sleeping = false;
    this.cycles = 0;
    this.activeCycles = 0;
    this.idleCycles = 0;
    this.lastDiagnostic = null;
  }

  setIRQ(line, asserted) {
    if (!Number.isInteger(line) || line < 0 || line > 7) throw new RangeError('Invalid CPU IRQ line');
    const mask = 1 << (line + 8);
    this.cop0[13] = asserted ? this.cop0[13] | mask : this.cop0[13] & ~mask;
  }

  getIRQ(line) {
    if (!Number.isInteger(line) || line < 0 || line > 7) throw new RangeError('Invalid CPU IRQ line');
    return Boolean(this.cop0[13] & (1 << (line + 8)));
  }

  hasEnabledIRQ() {
    const status = this.cop0[12];
    return Boolean((status & 1) && (status & this.cop0[13] & IRQ_MASK));
  }

  halt() {
    this.sleeping = !this.hasEnabledIRQ();
  }

  translate(address, alignment, store, virtualAddress) {
    if (address % alignment !== 0 || address >= 0xc0000000 ||
        (address >= 0x80000000 && (this.cop0[12] & 2))) {
      throw new CPUFault(store ? EX.AddressStore : EX.AddressLoad, virtualAddress);
    }
    return address < 0x80000000 ? address : address & 0x1fffffff;
  }

  transfer(address, width, op, value, virtualAddress = address, byteMask = 15) {
    const store = op === 'write';
    const physical = this.translate(address, width, store, virtualAddress);
    const direction = store ? 'write' : 'read';
    const context = { pc: this.pc, address: physical, virtualAddress, width, direction, fetch: op === 'fetch' };
    try {
      if (store && byteMask !== 15) {
        context.byteMask = byteMask;
        // Masked writes must accept or reject all selected lanes together.
        if (this.bus.writeMaskedWord && this.bus.writeMaskedWord(physical, value, byteMask, context) !== false) return;
      } else if (store) {
        if (this.bus.write(physical, width, value, context) !== false) return;
      } else {
        const result = this.bus.read(physical, width, context);
        if (Number.isInteger(result)) return result >>> 0;
      }
    } catch (error) {
      context.message = error instanceof Error ? error.message : String(error);
    }
    this.lastDiagnostic = context;
    if (typeof this.bus?.diagnostic === 'function') this.bus.diagnostic(context);
    throw new CPUFault(op === 'fetch' ? EX.BusFetch : EX.BusData);
  }

  exception(fault, branch = this.branch) {
    const status = this.cop0[12];
    this.cop0[12] = (status & ~0x3f) | ((status << 2) & 0x3f);
    this.cop0[13] = (this.cop0[13] & IRQ_MASK) | (fault.code << 2) |
      (fault.coprocessor << 28) | (branch ? 0x80000000 : 0);
    this.cop0[14] = branch ? branch.pc : this.pc;
    if (fault.address !== undefined) this.cop0[8] = fault.address;
    this.pc = status & BEV ? 0xbfc00180 : 0x80000080;
    this.branch = null;
    this.sleeping = false;
  }

  commitLoad() {
    if (this.load?.reg) this.regs[this.load.reg] = this.load.value;
    this.load = null;
  }

  issue() {
    if (this.sleeping && !this.hasEnabledIRQ()) return false;
    this.sleeping = false;
    if (!this.branch && this.hasEnabledIRQ()) {
      this.commitLoad();
      this.exception(new CPUFault(EX.Interrupt));
    }
    try {
      const instruction = this.transfer(this.pc, 4, 'fetch');
      this.inFlight = { instruction, remaining: this.cost(instruction) };
    } catch (fault) {
      if (!(fault instanceof CPUFault)) throw fault;
      this.inFlight = { fault, remaining: 1 };
    }
    return true;
  }

  cost(instruction) {
    const op = instruction >>> 26;
    const fn = instruction & 63;
    if (op === 0) {
      if (fn === 24 || fn === 25) return 8;
      if (fn === 26 || fn === 27) return 36;
    }
    if (op === 16 || op === 18) {
      const rs = (instruction >>> 21) & 31;
      if (rs === 0 || (op === 18 && rs === 2)) return 2;
      if (op === 18 && rs >= 16 && this.cop0[12] & 0x40000000) {
        if (fn === 1) return 12;
        if (fn === 3) return 32;
      }
    }
    if ((op >= 32 && op <= 38) || (op >= 48 && op <= 51)) return 2;
    return 1;
  }

  advance(cycles) {
    if (!this.inFlight && !this.issue()) {
      this.cycles += cycles;
      this.idleCycles += cycles;
      return cycles;
    }
    const used = Math.min(cycles, this.inFlight.remaining);
    this.cycles += used;
    this.activeCycles += used;
    this.inFlight.remaining -= used;
    if (this.inFlight.remaining === 0) {
      const { instruction, fault } = this.inFlight;
      this.inFlight = null;
      this.retire(instruction, fault);
    }
    return used;
  }

  step() {
    if (!this.inFlight && !this.issue()) return this.advance(1);
    return this.advance(this.inFlight.remaining);
  }

  runCycles(cycles) {
    if (!Number.isSafeInteger(cycles) || cycles < 0) throw new RangeError('Invalid CPU cycle count');
    let remaining = cycles;
    while (remaining > 0) remaining -= this.advance(remaining);
    return cycles;
  }

  retire(instruction, fetchFault) {
    const branch = this.branch;
    this.branch = null;
    const rs = (instruction >>> 21) & 31;
    const rt = (instruction >>> 16) & 31;
    const a = rs ? this.regs[rs] : 0;
    const b = rt ? this.regs[rt] : 0;
    const sameLoadTarget = this.load?.reg === rt;
    const merge = sameLoadTarget ? this.load.value : b;
    this.commitLoad();
    try {
      if (fetchFault) throw fetchFault;
      this.execute(instruction, a, b, merge);
      // A second successful load replaces the first before either reaches this GPR.
      if (sameLoadTarget && this.load) this.regs[rt] = b;
      this.pc = branch ? branch.target : unsigned32(this.pc + 4);
    } catch (fault) {
      if (!(fault instanceof CPUFault)) throw fault;
      this.exception(fault, branch);
    }
    this.regs[0] = 0;
  }

  scheduleBranch(target) {
    this.branch = { pc: this.pc, target: unsigned32(target) };
  }

  checked(result) {
    if (result < -0x80000000 || result > 0x7fffffff) throw new CPUFault(EX.Overflow);
    return result;
  }

  execute(instruction, a, b, merge) {
    const op = instruction >>> 26;
    const rs = (instruction >>> 21) & 31;
    const rt = (instruction >>> 16) & 31;
    const rd = (instruction >>> 11) & 31;
    const shift = (instruction >>> 6) & 31;
    const fn = instruction & 63;
    const imm = instruction & 65535;
    const offset = signed16(imm);
    const address = unsigned32(a + offset);
    const link = unsigned32(this.pc + 8);
    const branch = taken => this.scheduleBranch(taken ? this.pc + 4 + offset * 4 : link);
    const write = (reg, value) => { if (reg) this.regs[reg] = value; };
    const load = value => { if (rt) this.load = { reg: rt, value: unsigned32(value) }; };

    switch (op) {
      case 0:
        this.special(rs, rt, rd, shift, fn, a, b, link, write);
        return;
      case 1:
        if (rt === 16 || rt === 17) write(31, link);
        if (rt === 0 || rt === 16) return branch(signed32(a) < 0);
        if (rt === 1 || rt === 17) return branch(signed32(a) >= 0);
        break;
      case 3:
        write(31, link);
        // JAL uses the same destination encoding as J.
      case 2:
        return this.scheduleBranch(((this.pc + 4) & 0xf0000000) | ((instruction & 0x03ffffff) << 2));
      case 4: return branch(a === b);
      case 5: return branch(a !== b);
      case 6: if (rt === 0) return branch(signed32(a) <= 0); break;
      case 7: if (rt === 0) return branch(signed32(a) > 0); break;
      case 8: return write(rt, this.checked(signed32(a) + offset));
      case 9: return write(rt, a + offset);
      case 10: return write(rt, Number(signed32(a) < offset));
      case 11: return write(rt, Number(a < unsigned32(offset)));
      case 12: return write(rt, a & imm);
      case 13: return write(rt, a | imm);
      case 14: return write(rt, a ^ imm);
      case 15: if (rs === 0) return write(rt, imm << 16); break;
      case 16: case 17: case 18: case 19:
        return this.coprocessor(op & 3, instruction, rs, rd, b, load);
      case 32: return load((this.transfer(address, 1, 'read') << 24) >> 24);
      case 33: return load(signed16(this.transfer(address, 2, 'read')));
      case 34: return load(this.mergeLoad(address, merge, true));
      case 35: return load(this.transfer(address, 4, 'read'));
      case 36: return load(this.transfer(address, 1, 'read') & 255);
      case 37: return load(this.transfer(address, 2, 'read') & 65535);
      case 38: return load(this.mergeLoad(address, merge, false));
      case 40: this.transfer(address, 1, 'write', b & 255); return;
      case 41: this.transfer(address, 2, 'write', b & 65535); return;
      case 42: this.mergeStore(address, b, true); return;
      case 43: this.transfer(address, 4, 'write', b); return;
      case 46: this.mergeStore(address, b, false); return;
      case 48: case 49: case 50: case 51:
        this.checkCoprocessor(op & 3);
        if (op === 50) {
          this.cop2Data[rt] = this.transfer(address, 4, 'read');
          return;
        }
        break;
      case 56: case 57: case 58: case 59:
        this.checkCoprocessor(op & 3);
        if (op === 58) {
          this.transfer(address, 4, 'write', this.cop2Data[rt]);
          return;
        }
        break;
    }
    throw new CPUFault(EX.Reserved);
  }

  special(rs, rt, rd, shift, fn, a, b, link, write) {
    switch (fn) {
      case 0: if (rs === 0) return write(rd, b << shift); break;
      case 2: if (rs === 0) return write(rd, b >>> shift); break;
      case 3: if (rs === 0) return write(rd, signed32(b) >> shift); break;
      case 4: if (shift === 0) return write(rd, b << (a & 31)); break;
      case 6: if (shift === 0) return write(rd, b >>> (a & 31)); break;
      case 7: if (shift === 0) return write(rd, signed32(b) >> (a & 31)); break;
      case 8: if ((rt | rd | shift) === 0) return this.scheduleBranch(a); break;
      case 9:
        if ((rt | shift) === 0) {
          write(rd, link);
          return this.scheduleBranch(a);
        }
        break;
      case 12: throw new CPUFault(EX.Syscall);
      case 13: throw new CPUFault(EX.Break);
      case 16: if ((rs | rt | shift) === 0) return write(rd, this.hi); break;
      case 17: if ((rt | rd | shift) === 0) { this.hi = a; return; } break;
      case 18: if ((rs | rt | shift) === 0) return write(rd, this.lo); break;
      case 19: if ((rt | rd | shift) === 0) { this.lo = a; return; } break;
      case 24: case 25:
        if ((rd | shift) === 0) return this.multiply(a, b, fn === 24);
        break;
      case 26: case 27:
        if ((rd | shift) === 0) return this.divide(a, b, fn === 26);
        break;
      case 32: if (shift === 0) return write(rd, this.checked(signed32(a) + signed32(b))); break;
      case 33: if (shift === 0) return write(rd, a + b); break;
      case 34: if (shift === 0) return write(rd, this.checked(signed32(a) - signed32(b))); break;
      case 35: if (shift === 0) return write(rd, a - b); break;
      case 36: if (shift === 0) return write(rd, a & b); break;
      case 37: if (shift === 0) return write(rd, a | b); break;
      case 38: if (shift === 0) return write(rd, a ^ b); break;
      case 39: if (shift === 0) return write(rd, ~(a | b)); break;
      case 42: if (shift === 0) return write(rd, Number(signed32(a) < signed32(b))); break;
      case 43: if (shift === 0) return write(rd, Number(a < b)); break;
    }
    throw new CPUFault(EX.Reserved);
  }

  multiply(a, b, signed) {
    const result = BigInt(signed ? signed32(a) : a) * BigInt(signed ? signed32(b) : b);
    this.lo = Number(BigInt.asUintN(32, result));
    this.hi = Number(BigInt.asUintN(32, result >> 32n));
  }

  divide(a, b, signed) {
    const dividend = signed ? signed32(a) : a;
    const divisor = signed ? signed32(b) : b;
    if (divisor === 0) {
      this.lo = dividend < 0 ? 1 : 0xffffffff;
      this.hi = a;
      return;
    }
    this.lo = unsigned32(Math.trunc(dividend / divisor));
    this.hi = unsigned32(dividend % divisor);
  }

  mergeLoad(address, value, left) {
    const aligned = unsigned32(address & ~3);
    const word = this.transfer(aligned, 4, 'read', undefined, address);
    const byte = address & 3;
    if (left) {
      const shift = (3 - byte) * 8;
      return (value & ~(0xffffffff << shift)) | (word << shift);
    }
    const shift = byte * 8;
    return (value & ~(0xffffffff >>> shift)) | (word >>> shift);
  }

  mergeStore(address, value, left) {
    const aligned = unsigned32(address & ~3);
    const byte = address & 3;
    const byteMask = left ? 15 >>> (3 - byte) : (15 << byte) & 15;
    const shifted = left ? value >>> ((3 - byte) * 8) : unsigned32(value << (byte * 8));
    this.transfer(aligned, 4, 'write', shifted, address, byteMask);
  }

  checkCoprocessor(cop) {
    const status = this.cop0[12];
    if (cop === 0 && !(status & 2)) return;
    if (cop === 1 || cop === 3 || !(status & (1 << (28 + cop)))) {
      throw new CPUFault(EX.Coprocessor, undefined, cop);
    }
  }

  coprocessor(cop, instruction, rs, rd, value, load) {
    this.checkCoprocessor(cop);
    const registerTransfer = (instruction & 0x7ff) === 0;
    if (cop === 0) {
      if (instruction === 0x42000010) {
        this.cop0[12] = (this.cop0[12] & ~15) | ((this.cop0[12] >>> 2) & 15);
        return;
      }
      if (registerTransfer && (rd === 8 || rd === 12 || rd === 13 || rd === 14)) {
        if (rs === 0) return load(this.cop0[rd]);
        if (rs === 4) {
          if (rd === 13) this.cop0[13] = (this.cop0[13] & ~0x300) | (value & 0x300);
          if (rd === 12 || rd === 14) this.cop0[rd] = value;
          return;
        }
      }
    }
    if (cop === 2) {
      if (registerTransfer) {
        if (rs === 0) return load(this.cop2Data[rd]);
        if (rs === 2) return load(this.cop2Control[rd]);
        if (rs === 4) { this.cop2Data[rd] = value; return; }
        if (rs === 6) { this.cop2Control[rd] = value; return; }
      }
      if ((instruction & 0x03fffffc) === 0x02000000) {
        const fn = instruction & 3;
        if (fn === 1 || fn === 3) return this.project(fn);
      }
    }
    throw new CPUFault(EX.Reserved);
  }

  project(count) {
    if (typeof this.bus.projectCop2 !== 'function') throw new CPUFault(EX.Coprocessor, undefined, 2);
    this.bus.projectCop2(count, this.cop2Data, this.cop2Control);
  }
}

if (typeof module !== 'undefined' && module.exports) module.exports = { N32CPU };
if (typeof globalThis !== 'undefined') globalThis.N32CPU = N32CPU;
