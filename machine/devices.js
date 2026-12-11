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
   // Indexed mode reuses the first 64,000 bytes of each physical bank.
   this.indices = this.banks.map(bank => new Uint8Array(bank.buffer, 0, 320 * 200));
   this.videoMode = 0;
   // Three 256-byte transfer RAMs between the pixel mux and the DAC.
   this.transfer = Uint32Array.from({length:256}, (_,i)=>i*0x010101);
   this.transferIndex = 0;
   this.transferEnabled = false;
   this.mappedColors = new Uint32Array(256);
   this.rails = new Uint32Array(96);
   this.colorIndex = 0;
   this.colors = new Uint32Array(256);
   this.colors.fill(palette[0]);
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
   if (this.videoMode) {
    const b = this.indices[this.drawBank];
    if (offset >= b.length) return 0;
    return (b[offset] | b[offset+1]<<8 | b[offset+2]<<16 | b[offset+3]<<24) >>> 0;
   }
   const bank = this.banks[this.drawBank], index = offset >>> 1;
   return (bank[index] | bank[index + 1] << 16) >>> 0;
  }

  writeVRAM(offset, value) {
   if ((offset & 3) || offset < 0 || offset >= pixels * 2) return;
   if (this.videoMode) {
    const b = this.indices[this.drawBank];
    if (offset >= b.length) return;
    b[offset]=value; b[offset+1]=value>>>8; b[offset+2]=value>>>16; b[offset+3]=value>>>24; return;
   }
   const bank = this.banks[this.drawBank], index = offset >>> 1;
   bank[index] = value & 0x7fff;
   bank[index + 1] = (value >>> 16) & 0x7fff;
  }

  setColor(i, r, g, b) {
   this.colors[i] = littleEndian ? (0xff000000 | b<<16 | g<<8 | r)
                                : (r<<24 | g<<16 | b<<8 | 255);
  }

  // SDK bulk transfer. Snapshot both WASM views before the next game tick.
  indexedFrame(indices, rgb) {
   if (indices.length !== 64000 || rgb.length !== 768) throw Error('Expected 320x200 indexed display');
   this.videoMode = 1;
   this.drawBank = 1 - this.frontBank;
   this.indices[this.drawBank].set(indices);
   for (let i=0, j=0; i<256; i++, j+=3) this.setColor(i, rgb[j], rgb[j+1], rgb[j+2]);
   this.flip();
   return this.nativeFrame;
  }

  // Build only three 32-entry rails for direct color, or remap the 256
  // active CLUT entries. Raw VRAM and palette readback never see the effect.
  mapColor(r,g,b) {
   const t=this.transfer;
   r=t[r]>>>16; g=t[g]>>>8&255; b=t[b]&255;
   return littleEndian ? (0xff000000|b<<16|g<<8|r) : (r<<24|g<<16|b<<8|255);
  }

  flip() {
   this.frontBank = this.drawBank;
   const bank = this.banks[this.frontBank], rgba = this.rgba;
   if (this.videoMode) {
    const src = this.indices[this.frontBank], colors = this.transferEnabled ? this.mappedColors : this.colors;
    if(this.transferEnabled) for(let i=0;i<256;i++){
     const c=this.colors[i];
     colors[i]=littleEndian ? this.mapColor(c&255,c>>>8&255,c>>>16&255)
                            : this.mapColor(c>>>24,c>>>16&255,c>>>8&255);
    }
    // Center-sampled 5:6 line repeat preserves the 4:3 display aperture.
    for (let y=0, dst=0; y<height; y++) {
     const row = Math.floor((y+.5)*5/6)*width;
     for (let x=0; x<width; x++) rgba[dst++] = colors[src[row+x]];
    }
   } else if(this.transferEnabled) {
    const rails=this.rails;
    for(let i=0;i<32;i++){
     const v=(i<<3)|(i>>2),c=this.mapColor(v,v,v);
     rails[i]=c&0xff0000ff;
     rails[32+i]=c&(littleEndian?0xff00:0xff0000);
     rails[64+i]=c&(littleEndian?0xff0000:0xff00);
    }
    for(let i=0;i<pixels;i++){
     const c=bank[i];
     rgba[i]=rails[c>>10&31]|rails[32+(c>>5&31)]|rails[64+(c&31)];
    }
   } else {
    for (let i = 0; i < pixels; i++) rgba[i] = palette[bank[i] & 0x7fff];
   }
   this.nativeContext.putImageData(this.image, 0, 0);
   if (!this.canvas.hidden) this.present();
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
    case 0x12c: return Number(this.transferEnabled);
    case 0x130: return this.transferIndex;
    case 0x134: return this.transfer[this.transferIndex];
    case 0x120: return this.videoMode;
    case 0x124: return this.colorIndex;
    case 0x128: {
     const c = this.colors[this.colorIndex];
     return littleEndian ? ((c & 255)<<16 | (c & 0xff00) | (c>>>16 & 255)) : c>>>8;
    }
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
    case 0x10c:
     if (this.videoMode) this.indices[this.drawBank].fill(value);
     else this.banks[this.drawBank].fill(value & 0x7fff);
     break;
    case 0x12c: this.transferEnabled = !!(value&1); break;
    case 0x130: this.transferIndex = value&255; break;
    case 0x134:
     this.transfer[this.transferIndex]=value&0xffffff;
     this.transferIndex=(this.transferIndex+1)&255;
     break;
    case 0x120: this.videoMode = value & 1; break;
    case 0x124: this.colorIndex = value & 255; break;
    case 0x128:
     this.setColor(this.colorIndex, value>>>16 & 255, value>>>8 & 255, value & 255);
     this.colorIndex = (this.colorIndex + 1) & 255;
     break;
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
