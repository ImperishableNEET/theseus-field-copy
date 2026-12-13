'use strict';

(() => {
  const commonJS = typeof module !== 'undefined' && module.exports;
  const { N32Machine, N32_FRAME_CYCLES, validateN32Cartridge } = commonJS
    ? require('./system/n32-machine.js') : globalThis;
  const MAILBOX = 0x1cfe00;
  const ARGUMENT_COUNT = 12;
  const ARGUMENTS = 4;
  const EDGES = ARGUMENTS + ARGUMENT_COUNT * 4;
  const MAILBOX_BYTES = EDGES + ARGUMENT_COUNT * 4;
  const EDGES_PER_FRAME = 48;
  const EDGE_CYCLE_RESERVE = 4096;
  const COMPLETE = 0xffffffff;
  const INPUT_EDGES = COMPLETE - 1;
  const FINISH_CYCLES = 128;
  const EVENT_TYPES = ['', 'mount', 'frame', 'result', 'complete', 'inputEdges'];

  function readTheseusN32Assets(cart) {
    const header = validateN32Cartridge(cart);
    if (header.flags !== 1 || header.batteryBytes !== 0x80000) {
      throw new Error('Invalid Theseus N32 cartridge configuration');
    }
    const data = new DataView(cart.buffer, cart.byteOffset, cart.byteLength);
    const tail = cart.length - 16;
    if (tail < 36 || data.getUint32(tail, true) !== 0x44534854 ||
        data.getUint32(tail + 4, true) !== 1) {
      throw new Error('Missing Theseus N32 scene directory');
    }
    let offset = data.getUint32(tail + 8, true);
    const count = data.getUint32(tail + 12, true);
    if (offset <= header.entryOffset || offset > tail || count < 1 || count > 256) {
      throw new Error('Invalid Theseus N32 scene directory');
    }
    const files = new Map();
    const decoder = new TextDecoder('utf-8', { fatal: true });
    for (let i = 0; i < count; i++) {
      if (tail - offset < 6) throw new Error('Truncated Theseus N32 file header');
      const nameBytes = data.getUint16(offset, true);
      const size = data.getUint32(offset + 2, true);
      offset += 6;
      if (!nameBytes || size + nameBytes > tail - offset) {
        throw new Error('Truncated Theseus N32 file');
      }
      const name = decoder.decode(cart.subarray(offset, offset + nameBytes));
      if (!/^[\w./-]+$/.test(name) || name.split('/').some(part => !part || part === '.' || part === '..') ||
          files.has(name)) {
        throw new Error('Invalid or duplicate Theseus N32 file name');
      }
      offset += nameBytes;
      files.set(name, Uint8Array.from(cart.subarray(offset, offset + size)));
      offset += size;
    }
    if (offset !== tail || !files.has('index.html')) throw new Error('Invalid Theseus N32 scene volume');
    return files;
  }

  async function verifyTheseusN32Cartridge(cart, expectedSha256) {
    const expected = expectedSha256.trim().toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(expected)) throw new Error('Invalid approved Theseus cartridge SHA-256');
    const checked = Uint8Array.from(cart);
    const crypto = commonJS ? require('node:crypto').webcrypto : globalThis.crypto;
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', checked));
    const actual = Array.from(hash, value => value.toString(16).padStart(2, '0')).join('');
    if (expected !== actual) throw new Error('Theseus cartridge SHA-256 does not match the approved image');
    return image => image.length === checked.length && checked.every((value, i) => value === image[i]);
  }

  class TheseusN32Runtime {
    constructor({ monitor, cart, devices, battery, approvedDevCart, onFault, onDebug }) {
      this.event = null;
      this.frameOpen = false;
      this.mounted = false;
      this.failed = null;
      this.fallbackPad = 0;
      this.operation = 0;
      this.serviceCounts = { mount: 0, frame: 0, result: 0, complete: 0, inputEdges: 0 };
      const descriptor = new Uint32Array(3);
      const devLink = {
        read: offset => {
          if (offset === 12) return this.operation;
          return descriptor[offset >>> 2];
        },
        write: (offset, data) => {
          if (offset < 12) {
            descriptor[offset >>> 2] = data;
            return true;
          }
          const [id, address, length] = descriptor;
          const type = EVENT_TYPES[id];
          if (offset !== 12 || data !== 1 || address !== MAILBOX || length !== MAILBOX_BYTES ||
              !type || this.event !== null ||
              (type === 'mount' && this.mounted) ||
              (type === 'frame' && (!this.mounted || this.frameOpen)) ||
              (type === 'result' && (this.operation < 1 || this.operation > 199)) ||
              (type === 'complete' && this.operation !== COMPLETE) ||
              (type === 'inputEdges' && this.operation !== INPUT_EDGES)) return false;
          const value = this.mail.getUint32(0, true);
          this.event = { type, frame: this.machine.frame, ...(id <= 2 ? { input: value } : { value }) };
          this.serviceCounts[type]++;
          if (id >= 3) this.operation = 0;
          return true;
        }
      };
      const busDevices = typeof devices?.read === 'function' ? devices : Object.assign(
        Object.create(devices ?? null), { read: offset => offset === 0x108 ? this.fallbackPad : undefined }
      );
      this.machine = new N32Machine({
        monitor, cart, devices: busDevices, battery, onFault, onDebug,
        devKit: true, approvedDevCart, devLink
      });
      if (this.machine.devLink !== devLink) throw new Error('Theseus requires an approved N32 cartridge');
      this.assets = readTheseusN32Assets(this.machine.cart);
      this.mail = new DataView(this.machine.ram.buffer, MAILBOX, MAILBOX_BYTES);
    }

    get remainingCycles() {
      return this.frameOpen ? this.limit - this.machine.cpu.cycles : 0;
    }

    advance(end, chunk) {
      if (this.failed) throw this.failed;
      const machine = this.machine;
      if (machine.lastDiagnostic) this.fail('N32 fault', machine.lastDiagnostic);
      while (this.event === null && machine.cpu.cycles < end) {
        machine.runCycles(Math.min(chunk, end - machine.cpu.cycles));
        if (machine.lastDiagnostic) this.fail('N32 fault', machine.lastDiagnostic);
      }
    }

    fail(message, detail) {
      this.failed = new Error(message, { cause: detail });
      throw this.failed;
    }

    expect(type, end) {
      this.advance(end, 32);
      if (this.event?.type !== type) {
        this.fail(`Expected Theseus N32 ${type} event within frame ${this.machine.frame}`, this.event);
      }
      return this.event;
    }

    boot() {
      if (this.failed) throw this.failed;
      if (this.mounted) return true;
      const edge = (this.machine.frame + 1) * N32_FRAME_CYCLES;
      // The production monitor holds its service card for 72 blanks.
      this.advance(edge, this.machine.frame < 72 ? N32_FRAME_CYCLES : 128);
      if (this.event === null) {
        if (this.machine.frame > 73) this.fail('Theseus N32 cartridge did not issue a mount event');
        return false;
      }
      if (this.event.type !== 'mount') this.fail('Unexpected Theseus N32 boot event', this.event);
      this.mounted = this.frameOpen = true;
      this.edgesLeft = EDGES_PER_FRAME;
      this.limit = (this.event.frame + 1) * N32_FRAME_CYCLES;
      return true;
    }

    beginFrame(input = 0) {
      if (!this.mounted || this.frameOpen) throw new Error('Theseus N32 frame is already open or booting');
      this.event = null;
      this.fallbackPad = input >>> 0;
      this.limit = (this.machine.frame + 1) * N32_FRAME_CYCLES;
      const event = this.expect('frame', this.limit - FINISH_CYCLES);
      this.frameOpen = true;
      this.edgesLeft = EDGES_PER_FRAME;
      return event;
    }

    command(op, args = []) {
      if (!this.frameOpen) throw new Error('Theseus N32 command requires an open frame');
      if (!Number.isInteger(op) || op < 1 || op > 199 || args.length > ARGUMENT_COUNT) {
        throw new RangeError('Invalid Theseus N32 command');
      }
      for (let i = 0; i < ARGUMENT_COUNT; i++) this.mail.setUint32(ARGUMENTS + i * 4, args[i] ?? 0, true);
      this.event = null;
      this.operation = op;
      return this.expect('result', this.limit - FINISH_CYCLES).value;
    }

    inputEdges(queue, deliver) {
      if (!this.frameOpen) throw new Error('Theseus N32 input requires an open frame');
      let delivered = 0;
      while (queue.length && this.edgesLeft && this.remainingCycles >= EDGE_CYCLE_RESERVE) {
        const count = Math.min(queue.length, this.edgesLeft, ARGUMENT_COUNT);
        this.mail.setUint32(0, count, true);
        for (let i = 0; i < count; i++) this.mail.setUint32(ARGUMENTS + i * 4, queue[i], true);
        this.event = null;
        this.operation = INPUT_EDGES;
        const result = this.expect('inputEdges', this.limit - FINISH_CYCLES);
        if (result.value !== count) this.fail('Theseus N32 input relay returned an invalid batch length');
        const received = Array.from({ length: count }, (_, i) => this.mail.getUint32(EDGES + i * 4, true));
        queue.splice(0, count);
        delivered += count;
        this.edgesLeft -= count;
        for (const token of received) deliver(token);
      }
      return delivered;
    }

    endFrame() {
      if (!this.frameOpen) throw new Error('No open Theseus N32 frame to close');
      this.event = null;
      this.operation = COMPLETE;
      this.expect('complete', this.limit - FINISH_CYCLES / 2);
      this.machine.runCycles(this.remainingCycles);
      if (this.machine.lastDiagnostic) this.fail('N32 fault', this.machine.lastDiagnostic);
      this.frameOpen = false;
      return this.machine.lastFrame;
    }
  }

  const exports = { TheseusN32Runtime, readTheseusN32Assets, verifyTheseusN32Cartridge };
  if (commonJS) module.exports = exports;
  Object.assign(globalThis, exports);
})();
