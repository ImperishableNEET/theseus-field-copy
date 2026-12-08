'use strict';

// Field Copy 043 video, controller and tone-generator I/O. All addresses here
// are byte offsets within the device or draw-bank aperture supplied by the bus.
(() => {
 const width = 320;
 const height = 240;
 const pixels = width * height;
 const waveforms = ['square', 'triangle', 'sawtooth', 'sine'];
 const buttons = new Map();
 for (const [bit, keys] of [
  [0, ['arrowup', 'w']], [1, ['arrowdown', 's']], [2, ['arrowleft', 'a']], [3, ['arrowright', 'd']],
  [4, ['e']], [5, [' ', 'space']], [6, ['f']], [7, ['enter', 'escape']], [8, ['shift', 'shiftleft', 'shiftright']],
  [9, ['q']], [10, ['r']], [11, ['m']], [12, ['z']], [13, ['x']]
 ]) {
  for (const key of keys) buttons.set(key, 1 << bit);
 }

 // Pack the native-order ImageData word once per palette entry.
 const littleEndian = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
 const palette = new Uint32Array(32768);
 for (let color = 0; color < palette.length; color++) {
  const r = (color >> 10) & 31, g = (color >> 5) & 31, b = color & 31;
  const red = (r << 3) | (r >> 2), green = (g << 3) | (g >> 2), blue = (b << 3) | (b >> 2);
  palette[color] = littleEndian ? (0xff000000 | blue << 16 | green << 8 | red)
                                : (red << 24 | green << 16 | blue << 8 | 0xff);
 }

 class FieldDevices {
  constructor(canvas, options = {}) {
   this.canvas = canvas;
   if (!canvas.hasAttribute('width')) canvas.width = width;
   if (!canvas.hasAttribute('height')) canvas.height = height;
   this.output = canvas.getContext('2d', { alpha: false });
   this.nativeFrame = canvas.ownerDocument.createElement('canvas');
   this.nativeFrame.width = width;
   this.nativeFrame.height = height;
   this.nativeContext = this.nativeFrame.getContext('2d', { alpha: false });
   this.image = this.nativeContext.createImageData(width, height);
   this.rgba = new Uint32Array(this.image.data.buffer);
   this.banks = [new Uint16Array(pixels), new Uint16Array(pixels)];
   this.drawBank = 0;
   this.frontBank = 0;
   this.integerScale = options.integerScale !== false;
   this.smoothing = options.smoothing === true;
   this.pad = 0;
   this.pressed = new Set();
   this.audio = null;
   this.disposed = false;
   this.voices = Array.from({ length: 2 }, () => ({ hz: 0, control: 0, oscillator: null, gain: null }));
  }

  // 320x240 RGB555. The first of the two pixels is the low halfword.
  readVRAM(offset) {
   if ((offset & 3) || offset < 0 || offset >= pixels * 2) return 0;
   const bank = this.banks[this.drawBank], index = offset >>> 1;
   return (bank[index] | bank[index + 1] << 16) >>> 0;
  }

  writeVRAM(offset, value) {
   if ((offset & 3) || offset < 0 || offset >= pixels * 2) return;
   const bank = this.banks[this.drawBank], index = offset >>> 1;
   bank[index] = value & 0x7fff;
   bank[index + 1] = (value >>> 16) & 0x7fff;
  }

  flip() {
   this.frontBank = this.drawBank;
   const bank = this.banks[this.frontBank], rgba = this.rgba;
   for (let i = 0; i < pixels; i++) rgba[i] = palette[bank[i]];
   this.nativeContext.putImageData(this.image, 0, 0);
   this.present();
  }

  // Re-present the latched image after a panel resize, without another guest flip.
  present() {
   const w = this.canvas.width, h = this.canvas.height;
   const fit = Math.min(w / width, h / height);
   if (fit <= 0) return;
   const scale = this.integerScale && fit >= 1 ? Math.floor(fit) : fit;
   const dw = Math.round(width * scale), dh = Math.round(height * scale);
   const ctx = this.output;
   ctx.imageSmoothingEnabled = this.smoothing;
   if (dw !== w || dh !== h) {
    ctx.fillStyle = '#080b10';
    ctx.fillRect(0, 0, w, h);
   }
   ctx.drawImage(this.nativeFrame, Math.floor((w - dw) / 2), Math.floor((h - dh) / 2), dw, dh);
  }

  setKey(key, down) {
   let id = String(key).toLowerCase();
   if (/^key[a-z]$/.test(id)) id = id.slice(3);
   const mask = buttons.get(id);
   if (!mask) return false;
   if (down) {
    this.pressed.add(id);
    this.pad |= mask;
   } else {
    this.pressed.delete(id);
    this.pad = 0;
    for (const active of this.pressed) this.pad |= buttons.get(active);
   }
   return true;
  }

  clearKeys() {
   this.pressed.clear();
   this.pad = 0;
  }

  // Call directly from a host gesture. Register writes never open an audio device.
  async enableAudio() {
   if (this.disposed) return false;
   if (!this.audio) {
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Audio) return false;
    this.audio = new Audio();
    for (const voice of this.voices) {
     voice.oscillator = this.audio.createOscillator();
     voice.gain = this.audio.createGain();
     voice.gain.gain.value = 0;
     voice.oscillator.connect(voice.gain).connect(this.audio.destination);
     voice.oscillator.start();
     this.updateVoice(voice);
    }
   }
   if (this.audio.state === 'suspended') await this.audio.resume();
   return this.audio?.state === 'running';
  }

  updateVoice(voice) {
   if (!voice.oscillator) return;
   const time = this.audio.currentTime;
   voice.oscillator.type = waveforms[(voice.control >>> 8) & 3];
   voice.oscillator.frequency.setValueAtTime(Math.min(voice.hz, this.audio.sampleRate / 2), time);
   const level = (voice.control >>> 31) && voice.hz ? (voice.control & 0xff) / 255 : 0;
   voice.gain.gain.setTargetAtTime(level * .09, time, .003);
  }

  read(offset) {
   switch (offset) {
    case 0x100: return this.drawBank;
    case 0x104: return this.frontBank;
    case 0x108: return this.pad;
    case 0x110: return this.voices[0].hz;
    case 0x114: return this.voices[0].control;
    case 0x118: return this.voices[1].hz;
    case 0x11c: return this.voices[1].control;
    default: return 0;
   }
  }

  write(offset, value) {
   switch (offset) {
    case 0x100: this.drawBank = value & 1; break;
    case 0x104: this.flip(); break;
    case 0x10c: this.banks[this.drawBank].fill(value & 0x7fff); break;
    case 0x110: case 0x114: case 0x118: case 0x11c: {
     const voice = this.voices[(offset - 0x110) >> 3];
     if (offset & 4) voice.control = value >>> 0;
     else voice.hz = value & 0xffff;
     this.updateVoice(voice);
     break;
    }
   }
  }

  dispose() {
   this.disposed = true;
   this.clearKeys();
   for (const voice of this.voices) {
    if (voice.oscillator) {
     voice.oscillator.stop();
     voice.oscillator.disconnect();
     voice.gain.disconnect();
     voice.oscillator = voice.gain = null;
    }
   }
   const audio = this.audio;
   this.audio = null;
   return audio && audio.state !== 'closed' ? audio.close() : Promise.resolve();
  }
 }

 globalThis.FieldDevices = FieldDevices;
})();
