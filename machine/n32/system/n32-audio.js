'use strict';

// One 735-sample stereo block per native blank. Source samples stay on the guest bus.
class N32Audio {
  constructor(output, mixerRegisters) {
    this.mixerRegisters = mixerRegisters;
    this.mixer = new FieldMixer(44100, mixerRegisters?.mixGains ?? 0x404040);
    this.output = output;
    this.voices = Array.from({length: 24}, () => ({regs: new Uint32Array(9), source: null, phase: 0}));
    this.room = new FieldRoom(44100);
    this.room.configure(0x1001, 0);
    this.taps = 0x1001;
    this.mix = 0;
    this.position = 0;
    this.origin = 0;
    this.left = new Float32Array(735);
    this.right = new Float32Array(735);
    this.send = new Float32Array(735);
    this.wetLeft = new Float32Array(735);
    this.wetRight = new Float32Array(735);
  }

  attach(machine) { this.machine = machine; }

  decode(offset) {
    const relative = offset - 0x1000;
    const index = Math.floor(relative / 64);
    const reg = (relative % 64) / 4;
    if (index < 0 || index >= 24 || !Number.isInteger(reg) || reg > 8) throw Error('Unmapped PCM register');
    return [this.voices[index], reg];
  }

  read(offset) {
    this.sync();
    const [voice, reg] = this.decode(offset);
    return voice.regs[reg];
  }

  write(offset, value) {
    const [voice, reg] = this.decode(offset);
    this.sync();
    if (reg === 8 && (value & 1)) {
      const [address, length, start, end] = voice.regs;
      const rom = address >= 0x08000000;
      const offset = rom ? address - 0x08000000 : address;
      const memory = rom ? this.machine.cart : this.machine.ram;
      if (!memory || (offset & 1) || !length || length * 2 > memory.length - offset ||
          ((value & 2) && !(start < end && end <= length))) throw Error('Invalid N32 PCM source or loop');
      voice.source = new DataView(memory.buffer, memory.byteOffset + offset, length * 2);
      voice.length = length;
      voice.start = start;
      voice.end = end;
      voice.phase = 0;
    } else if (reg === 8) {
      voice.source = null;
    }
    voice.regs[reg] = value >>> 0;
  }

  sync() {
    const elapsed = this.machine.cpu.cycles - this.origin;
    this.renderTo(Math.max(0, Math.min(735, Math.floor(elapsed / 768))));
  }

  renderTo(limit) {
    for (const voice of this.voices) {
      if (!voice.source) continue;
      const regs = voice.regs;
      const loop = Boolean(regs[8] & 2);
      const end = loop ? voice.end : voice.length;
      const step = regs[4] / 65536;
      const left = (regs[5] & 65535) / 256, right = (regs[6] & 65535) / 256;
      const send = (regs[7] & 65535) / 256;
      for (let i = this.position; i < limit; i++) {
        const index = Math.floor(voice.phase);
        const fraction = voice.phase - index;
        const first = voice.source.getInt16(index * 2, true);
        const next = index + 1 < end ? voice.source.getInt16((index + 1) * 2, true) :
          loop ? voice.source.getInt16(voice.start * 2, true) : 0;
        const sample = (first + fraction * (next - first)) / 32768;
        this.left[i] += sample * left;
        this.right[i] += sample * right;
        this.send[i] += sample * (left + right) * 0.5 * send;
        voice.phase += step;
        if (voice.phase >= end) {
          if (loop) voice.phase = voice.start + (voice.phase - end) % (end - voice.start);
          else { regs[8] &= ~1; voice.source = null; break; }
        }
      }
    }
    if (limit <= this.position) return;
    const slice = buffer => buffer.subarray(this.position, limit);
    this.room.render(slice(this.send), slice(this.wetLeft), slice(this.wetRight));
    for (let i = this.position; i < limit; i++) {
      this.left[i] += this.wetLeft[i];
      this.right[i] += this.wetRight[i];
      if (this.mixerRegisters) {
        const {stemPeaks, stemTrims} = this.mixerRegisters;
        // The native sample bus feeds the effects strip.
        const trim = (stemTrims >>> 16) / 256;
        this.left[i] *= trim;
        this.right[i] *= trim;
        stemPeaks[2] = Math.max(stemPeaks[2], Math.min(65535, Math.round(Math.abs(this.left[i]) * 4096)));
        stemPeaks[3] = Math.max(stemPeaks[3], Math.min(65535, Math.round(Math.abs(this.right[i]) * 4096)));
      }
    }
    const stereo = [slice(this.left), slice(this.right)];
    this.mixer.render(stereo, stereo);
    this.position = limit;
  }

  setRoom(offset, value) {
    this.sync();
    if (offset === 0x150) this.taps = value;
    else this.mix = value;
    this.room.change(this.taps, this.mix);
  }

  vblank() {
    this.renderTo(735);
    this.output?.(this.left, this.right);
    this.position = 0;
    this.origin += 564480;
    this.left.fill(0);
    this.right.fill(0);
    this.send.fill(0);
  }
}

globalThis.N32Audio = N32Audio;
if (typeof module !== 'undefined') module.exports = {N32Audio};
