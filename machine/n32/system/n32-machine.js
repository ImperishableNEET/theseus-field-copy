'use strict';

const MachineCPU = typeof module !== 'undefined' && module.exports
  ? require('./cpu.js').N32CPU : globalThis.N32CPU;

const N32_FRAME_CYCLES = 564480;
const RAM_BYTES = 0x200000;
const CART_BASE = 0x08000000;
const CART_BYTES = 0x10000000;
const BATTERY_BASE = 0x1e000000;
const BATTERY_BYTES = 0x80000;
const VIDEO_BASE = 0x1f000000;
const VIDEO_OFFSETS = [0x00000, 0x28000, 0x50000, 0x63000, 0x76000, 0x89000];
const VIDEO_SIZES = [153600, 153600, 76800, 76800, 76800, 76800];
const MMIO_BASE = 0x1f800000;
const MONITOR_BASE = 0x1fc00000;
const MONITOR_BYTES = 0x10000;

function validateN32Cartridge(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 32 || bytes.length > CART_BYTES) {
    throw new RangeError('Invalid N32 cartridge image size');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const word = offset => view.getUint32(offset, true);
  if (word(0) !== 0x4332334e || word(4) !== 1) throw new Error('Unsupported N32 cartridge header');
  const imageBytes = word(8), entryOffset = word(12), batteryBytes = word(16), flags = word(20);
  if (imageBytes !== bytes.length) throw new Error('N32 cartridge length does not match header');
  if (entryOffset < 32 || entryOffset % 4 !== 0 || entryOffset + 4 > imageBytes) {
    throw new Error('Invalid N32 cartridge entry offset');
  }
  if (batteryBytes > BATTERY_BYTES) throw new Error('Invalid N32 battery RAM length');
  if ((flags & ~1) || word(24) || word(28)) throw new Error('Invalid N32 cartridge flags or reserved header words');
  return Object.freeze({ imageBytes, entryOffset, batteryBytes, flags });
}

function validTransfer(address, width) {
  return Number.isInteger(address) && address >= 0 && address <= 0x1fffffff &&
    (width === 1 || width === 2 || width === 4) && address % width === 0;
}

function readMemory(bytes, offset, width) {
  if (width === 1) return bytes[offset];
  const low = bytes[offset] | bytes[offset + 1] << 8;
  if (width === 2) return low;
  return (low | bytes[offset + 2] << 16 | bytes[offset + 3] << 24) >>> 0;
}

function writeMemory(bytes, offset, value, mask) {
  for (let lane = 0; mask; lane++, mask >>>= 1) {
    if (mask & 1) bytes[offset + lane] = value >>> (lane * 8);
  }
}

function projectCop2(count, data, control) {
  const signed16 = value => value << 16 >> 16;
  const saturate = value => value < -32768n ? -32768 : value > 32767n ? 32767 : Number(value);
  const rotation = Array.from(control.subarray(0, 9), value => BigInt(signed16(value)));
  const translation = Array.from(control.subarray(9, 12), value => BigInt(value | 0));
  const originX = BigInt(control[12] | 0), originY = BigInt(control[13] | 0);
  const focal = BigInt(control[14]);
  let clip = 0;
  for (let vertex = 0; vertex < count; vertex++) {
    const xyz = Array.from(data.subarray(vertex * 3, vertex * 3 + 3), value => BigInt(signed16(value)));
    const camera = translation.map((translate, index) => {
      const row = index * 3;
      const dot = rotation[row] * xyz[0] + rotation[row + 1] * xyz[1] + rotation[row + 2] * xyz[2];
      return (dot >> 12n) + translate;
    });
    const [x, y, z] = camera;
    if (z < 1n) {
      data[9 + vertex] = 0;
      data[12 + vertex] = 0;
      clip |= 1 << vertex;
    } else {
      const screenX = saturate(originX + focal * x / z);
      const screenY = saturate(originY + focal * y / z);
      data[9 + vertex] = (screenX & 0xffff) | screenY << 16;
      data[12 + vertex] = Number(65535n / z);
    }
  }
  data[15] = clip;
}

class N32Machine {
  constructor({ monitor, cart = null, devices = {}, onFault, onDebug, battery,
                devKit = false, approvedDevCart, devLink } = {}) {
    if (!(monitor instanceof Uint8Array) || monitor.length === 0 || monitor.length > MONITOR_BYTES) {
      throw new RangeError('N32 requires a boot monitor of at most 64 KiB');
    }
    this.monitor = new Uint8Array(MONITOR_BYTES);
    this.monitor.set(monitor);
    this.header = cart === null ? null : validateN32Cartridge(cart);
    this.cart = cart === null ? null : new Uint8Array(cart);
    this.ram = new Uint8Array(RAM_BYTES);
    this.battery = new Uint8Array(this.header?.batteryBytes ?? 0);
    this.batteryDirty = false;
    if (battery !== undefined) {
      if (!(battery instanceof Uint8Array) || battery.length !== this.battery.length) {
        throw new RangeError('Saved data does not match the N32 battery RAM size');
      }
      this.battery.set(battery);
    }
    this.devices = devices;
    this.videoBanks = devices.videoBanks ?? VIDEO_SIZES.map(size => new Uint8Array(size));
    if (this.videoBanks.length !== VIDEO_SIZES.length ||
        VIDEO_SIZES.some((size, index) => !(this.videoBanks[index] instanceof Uint8Array) ||
          this.videoBanks[index].length !== size)) {
      throw new RangeError('Invalid N32 video banks');
    }
    this.devLink = devKit && (this.header?.flags & 1) && typeof approvedDevCart === 'function' &&
      approvedDevCart(this.cart, this.header) ? devLink : undefined;
    this.onFault = onFault;
    this.onDebug = onDebug;
    this.lastDiagnostic = null;
    this.frame = 0;
    this.deadline = null;
    this.overruns = 0;
    this.lastFrame = null;
    this.frameActiveStart = 0;
    this.frameIdleStart = 0;
    this.cpu = new MachineCPU(this);
    this.devices.attach?.(this);
  }

  read(address, width, context) {
    if (!validTransfer(address, width)) return undefined;
    if (address < RAM_BYTES && address + width <= RAM_BYTES) return readMemory(this.ram, address, width);
    if (address >= CART_BASE && address < CART_BASE + CART_BYTES) {
      const offset = address - CART_BASE;
      if (this.cart && offset + width <= this.cart.length) return readMemory(this.cart, offset, width);
      return undefined;
    }
    if (address >= MONITOR_BASE && address + width <= MONITOR_BASE + MONITOR_BYTES) {
      return readMemory(this.monitor, address - MONITOR_BASE, width);
    }
    const mapped = this.writableMapping(address, width);
    if (mapped) return readMemory(mapped.bytes, mapped.offset, width);
    if (width === 4 && !context?.fetch && address >= MMIO_BASE && address < MMIO_BASE + 0x10000) {
      return this.readRegister(address - MMIO_BASE);
    }
    return undefined;
  }

  write(address, width, value) {
    if (!validTransfer(address, width)) return false;
    if (address < RAM_BYTES && address + width <= RAM_BYTES) {
      writeMemory(this.ram, address, value, (1 << width) - 1);
      return true;
    }
    const mapped = this.writableMapping(address, width);
    if (mapped) {
      writeMemory(mapped.bytes, mapped.offset, value, (1 << width) - 1);
      if (mapped.bytes === this.battery) this.batteryDirty = true;
      return true;
    }
    if (width === 4 && address >= MMIO_BASE && address < MMIO_BASE + 0x10000) {
      return this.writeRegister(address - MMIO_BASE, value >>> 0);
    }
    return false;
  }

  writeMaskedWord(address, value, mask) {
    if (!validTransfer(address, 4) || !Number.isInteger(mask) || mask < 1 || mask > 15) return false;
    const width = 32 - Math.clz32(mask);
    if (address < RAM_BYTES && address + width <= RAM_BYTES) {
      writeMemory(this.ram, address, value, mask);
      return true;
    }
    const mapped = this.writableMapping(address, width);
    if (!mapped) return false;
    writeMemory(mapped.bytes, mapped.offset, value, mask);
    if (mapped.bytes === this.battery) this.batteryDirty = true;
    return true;
  }

  writableMapping(address, width) {
    if (address >= BATTERY_BASE && address + width <= BATTERY_BASE + this.battery.length) {
      return { bytes: this.battery, offset: address - BATTERY_BASE };
    }
    if (address < VIDEO_BASE || address >= VIDEO_BASE + 0x100000) return undefined;
    for (let index = 0; index < VIDEO_OFFSETS.length; index++) {
      const offset = address - VIDEO_BASE - VIDEO_OFFSETS[index];
      const bytes = this.videoBanks[index];
      if (offset >= 0 && offset + width <= bytes.length) return { bytes, offset };
    }
    return undefined;
  }

  isDeviceRegister(offset) {
    return (offset >= 0x100 && offset < 0x300) ||
      (offset >= 0x1000 && offset < 0x1600 && (offset & 0x3f) <= 0x20);
  }

  readRegister(offset) {
    switch (offset) {
      case 0x00: return Number(this.cpu.getIRQ(2));
      case 0x0c: return this.frame >>> 0;
      case 0x10: return this.cpu.cycles % N32_FRAME_CYCLES;
      case 0x40: return this.cart?.length ?? 0;
    }
    if (offset >= 0x4000 && offset < 0x4100) return 0;
    if (offset >= 0x2000 && offset < 0x2010) return this.devLink?.read?.(offset - 0x2000);
    if (this.isDeviceRegister(offset)) return this.devices.read?.(offset);
    return undefined;
  }

  writeRegister(offset, value) {
    switch (offset) {
      case 0x04:
        if (value & 1) this.cpu.setIRQ(2, false);
        return true;
      case 0x08:
        this.cpu.halt();
        return true;
      case 0x14: {
        this.checkDeadline();
        const frame = Math.floor(this.cpu.cycles / N32_FRAME_CYCLES) + value;
        this.deadline = { frame, cycles: frame * N32_FRAME_CYCLES };
        this.checkDeadline();
        return true;
      }
      case 0x18:
        this.checkDeadline();
        this.deadline = null;
        return true;
      case 0x1c:
        this.onDebug?.(String.fromCharCode(value & 0xff));
        return true;
    }
    if (offset >= 0x4000 && offset < 0x4100) return true;
    if (offset >= 0x2000 && offset < 0x2010) {
      return !!this.devLink?.write && this.devLink.write(offset - 0x2000, value) !== false;
    }
    if (this.isDeviceRegister(offset)) return !!this.devices.write && this.devices.write(offset, value) !== false;
    return false;
  }

  projectCop2(count, data, control) {
    projectCop2(count, data, control);
  }

  diagnostic(detail) {
    this.lastDiagnostic = detail;
    this.onFault?.(detail);
  }

  checkDeadline() {
    if (!this.deadline || this.cpu.cycles <= this.deadline.cycles) return;
    const { frame, cycles } = this.deadline;
    this.deadline = null;
    this.overruns++;
    this.diagnostic({
      type: 'overrun', pc: this.cpu.pc, deadline: frame, cyclesLate: this.cpu.cycles - cycles
    });
  }

  runCycles(cycles) {
    if (!Number.isSafeInteger(cycles) || cycles < 0) throw new RangeError('Invalid N32 cycle count');
    if (!Number.isSafeInteger(this.cpu.cycles + cycles)) throw new RangeError('N32 cycle counter overflow');
    let remaining = cycles;
    while (remaining > 0) {
      const edge = (this.frame + 1) * N32_FRAME_CYCLES;
      let slice = Math.min(remaining, edge - this.cpu.cycles);
      if (this.deadline?.cycles === this.cpu.cycles) slice = 1;
      // At an edge, the instruction that uses the last cycle has already retired.
      this.cpu.runCycles(slice);
      remaining -= slice;
      this.checkDeadline();
      if (this.cpu.cycles === edge) this.vblank();
    }
    return cycles;
  }

  vblank() {
    this.frame++;
    this.lastFrame = {
      frame: this.frame,
      elapsedCycles: N32_FRAME_CYCLES,
      activeCycles: this.cpu.activeCycles - this.frameActiveStart,
      idleCycles: this.cpu.idleCycles - this.frameIdleStart,
      overruns: this.overruns
    };
    this.frameActiveStart = this.cpu.activeCycles;
    this.frameIdleStart = this.cpu.idleCycles;
    this.devices.vblank?.();
    this.cpu.setIRQ(2, true);
  }

  runFrame() {
    this.runCycles((this.frame + 1) * N32_FRAME_CYCLES - this.cpu.cycles);
    return this.lastFrame;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { N32Machine, N32_FRAME_CYCLES, validateN32Cartridge };
}
if (typeof globalThis !== 'undefined') {
  Object.assign(globalThis, { N32Machine, N32_FRAME_CYCLES, validateN32Cartridge });
}
