'use strict';

// Physical N32 video aperture and device ports. Shared FieldDevices circuitry
// supplies the span, palette, DAC, loupe and scaling operations.
(() => {
 const commonJS = typeof module !== 'undefined' && module.exports;
 if (commonJS) require('./devices.js');
 const Raster = commonJS ? require('./raster.js').FieldRaster : FieldRaster;
 const Relief = commonJS ? require('./relief-plane.js').FieldReliefPlane : FieldReliefPlane;
 const alignedRange = (p, first, last) => !(p & 3) && p >= first && p <= last;

 const WIDTH = 320, HEIGHT = 240;
 const SCANOUT_CONTROL = 0x194, CLUT_BANK = 0x198, LINE_SELECT = 0x19c;
 const littleEndian = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
 const pack = littleEndian ? (r,g,b) => (0xff000000 | b<<16 | g<<8 | r)
                           : (r,g,b) => (r<<24 | g<<16 | b<<8 | 255);
 const unpack = littleEndian ? c => [c&255, c>>>8&255, c>>>16&255]
                             : c => [c>>>24, c>>>16&255, c>>>8&255];
 const expand5 = c => (c<<3)|(c>>>2);
 const matrix = [0,8,2,10, 12,4,14,6, 3,11,1,9, 15,7,13,5];
 const quantize = (c, max, threshold) => Math.floor((16*c*max + 255*threshold)/(16*255));
 const paletteLevel = (level, max) => Math.round(level*255/max);
 const houseLevels = [7,3].map(max => matrix.map(threshold =>
  Uint8Array.from({length:32}, (_, c) => paletteLevel(quantize(expand5(c),max,threshold),max))));
 const fogTarget = [104,120,136];
 // Four transfer bands, with an identity table for the near band.
 const fogTables = Array.from({length:4}, (_,band) =>
  fogTarget.map(target => Uint8Array.from({length:256}, (_,input) =>
   Math.round(((4-band)*input + band*target)/4))));

 class N32Video extends globalThis.FieldDevices {
  constructor(canvas) {
   super(canvas);
   this.sheets = Array.from({length: 4}, () => new Uint8Array(320 * 240));
   this.indices = [this.sheets[0], this.sheets[2]];
   this.videoBanks = [...this.banks.map(b => new Uint8Array(b.buffer)), ...this.sheets];
   this.raster = new Raster(320, 240, this.surfaceTags, true);
   this.raster.pixels = this.banks[0];
   this.relief = new Relief(new Uint8Array(0));
   this.textureRegisters = new Uint32Array(4);
   this.reliefView = new Uint32Array(7);
   this.reliefView[4] = 0x02000200;
   this.indexedHeight = 200;
   this.edgeDouble = true;
   this.houseConversion = false;
   this.clutBank = 0;
   this.clutBanks = [this.colors, this.colors.slice(), this.colors.slice(), this.colors.slice()];
   this.lineSelect = new Uint8Array(HEIGHT);
   this.latchedLineSelect = new Uint8Array(HEIGHT);
   this.latchedScrollLines = new Int16Array(HEIGHT);
   this.latchedScrollEnabled = false;
   this.scanoutLookup = Array.from({length:16}, () => new Uint32Array(256));
   this.pendingBank = this.pendingSheet = 0;
   this.inputEvents = new AbortController();
   const win = canvas.ownerDocument.defaultView;
   if (win) {
    const options = {signal: this.inputEvents.signal};
    const key = (event, down) => {
     if (event.ctrlKey || event.metaKey || event.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target?.tagName)) return;
     if (this.setKey(event.key, down)) event.preventDefault();
    };
    win.addEventListener('keydown', e => key(e, true), options);
    win.addEventListener('keyup', e => key(e, false), options);
    win.addEventListener('blur', () => this.clearKeys(), options);
   }
  }

  attach(machine) {
   this.machine = machine;
   this.relief.ram = machine.ram;
  }

  // Flat packed texels use low nibble first. CLUT words are little-endian RGB555.
  bindTexture(texels, clut, width, height, bits, repeat = false) {
   if (![4,8].includes(bits) || !Number.isInteger(width) || !Number.isInteger(height) ||
       width < 1 || height < 1 || texels.length < Math.ceil(width*height*bits/8) ||
       clut.byteLength < 2*(1<<bits)) throw new RangeError('Invalid indexed texture');
   this.raster.guestTexture = {native:true, width, height, bits, repeat, indices:texels,
    clut:new DataView(clut.buffer, clut.byteOffset, clut.byteLength)};
  }

  textureBytes(address, count) {
   const inCart = address >= 0x08000000;
   const source = inCart ? this.machine?.cart : this.machine?.ram;
   const offset = inCart ? address - 0x08000000 : address;
   if (!source || offset + count > source.length) throw new RangeError('Texture DMA outside RAM or cartridge');
   return source.subarray(offset, offset + count);
  }

  prepareTexture() {
   const [source, dimensions, palette, control] = this.textureRegisters;
   if (!(control & 1)) {
    this.raster.guestTexture = null;
    return;
   }
   const width = dimensions & 65535, height = dimensions >>> 16;
   if (!width || !height) throw new RangeError('Invalid N32 texture dimensions');
   if (control & 8) {
    if (source & 1) throw new RangeError('Invalid RGB555 texture alignment');
    const texels = this.textureBytes(source, width*height*2);
    this.raster.guestTexture = {native:true, width, height, repeat:!!(control&4),
     direct:new DataView(texels.buffer, texels.byteOffset, texels.byteLength)};
    return;
   }
   const bits = control & 2 ? 8 : 4;
   if (palette & 1) throw new RangeError('Invalid N32 CLUT alignment');
   this.bindTexture(this.textureBytes(source, Math.ceil(width*height*bits/8)),
    this.textureBytes(palette, 2*(1<<bits)), width, height, bits, !!(control&4));
  }

  issueRelief() {
   const [x,y,z,angles,lens,fog,density] = this.reliefView;
   const yaw = (angles << 16 >> 16) * Math.PI / 32768;
   const pitch = (angles >> 16) * Math.PI / 32768;
   const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
   const fx = (lens & 65535)/256, fy = (lens >>> 16)/256;
   if (!fx || !fy) throw new RangeError('Relief lens must be positive');
   const camera = {matrixWorld:{elements:[
    cy,0,sy,0, -sy*sp,cp,cy*sp,0, -sy*cp,-sp,cy*cp,0,
    (x|0)/65536,(y|0)/65536,(z|0)/65536,1]},
    projectionMatrix:{elements:[fx,0,0,0,0,fy,0,0,0,0]}};
   const rgb = {r:(((fog>>10)&31)/31)**2, g:(((fog>>5)&31)/31)**2, b:((fog&31)/31)**2};
   return this.drawRelief(camera,rgb,null,(density&65535)/65536);
  }

  drawRelief(camera, fog, light, density) {
   return this.relief.draw(this.raster, camera, fog, light, density);
  }

  scanoutColor(r, g, b, fog) {
   if (this.transferEnabled) {
    r = this.transfer[r]>>>16;
    g = this.transfer[g]>>>8&255;
    b = this.transfer[b]&255;
   }
   const [red, green, blue] = fogTables[fog];
   return pack(red[r], green[g], blue[b]);
  }

  mapScanout(sheet, bank, rgba) {
   const lines = this.latchedLineSelect;
   if ((!this.houseConversion || this.videoMode) &&
       (!this.videoMode || this.clutBank===0) && !lines.some(Boolean)) {
    super.mapScanout(sheet, bank, rgba);
    return;
   }
   if (this.videoMode) {
    const source = sheet || this.indices[this.frontBank];
    for (const select of new Set(lines)) {
     const colors = this.clutBanks[select&3];
     const lookup = this.scanoutLookup[select];
     for (let i=0; i<256; i++) lookup[i] = this.scanoutColor(...unpack(colors[i]), select>>>2);
    }
    for (let y=0; y<HEIGHT; y++) {
     const row = Math.floor((y+.5)*this.indexedHeight/HEIGHT)*WIDTH;
     const lookup = this.scanoutLookup[lines[y]];
     for (let x=0; x<WIDTH; x++) rgba[y*WIDTH+x] = lookup[source[row+x]];
    }
    return;
   }
   for (let y=0; y<HEIGHT; y++) {
    const fog = lines[y]>>>2;
    for (let x=0; x<WIDTH; x++) {
     const i = y*WIDTH+x, c = bank[i];
     const red = c>>>10&31, green = c>>>5&31, blue = c&31;
     let r = expand5(red), g = expand5(green), b = expand5(blue);
     if (this.houseConversion) {
      const phase = (y&3)*4+(x&3);
      const rg = houseLevels[0][phase];
      r = rg[red];
      g = rg[green];
      b = houseLevels[1][phase][blue];
     }
     rgba[i] = this.scanoutColor(r,g,b,fog);
    }
   }
  }

  applyScanoutScroll() {
   if (this.latchedScrollEnabled) this.scrollScanout(this.latchedScrollLines);
  }

  read(p) {
   if (p===SCANOUT_CONTROL) return Number(this.houseConversion);
   if (p===CLUT_BANK) return this.clutBank;
   if (p===LINE_SELECT) return this.lineSelect[this.scrollIndex];
   if (alignedRange(p,0x210,0x21c)) return this.textureRegisters[(p-0x210)>>2];
   if (alignedRange(p,0x2b0,0x2c8)) return this.reliefView[(p-0x2b0)>>2];
   if (alignedRange(p,0x260,0x28c)) return this.relief.read(p);
   if (alignedRange(p,0x200,0x20c) || alignedRange(p,0x220,0x24c) ||
       alignedRange(p,0x290,0x2ac)) return this.raster.read(p);
   if (p===0x120) return this.videoMode | (this.indexedHeight===240 ? 2 : 0);
   if (alignedRange(p,0x100,0x108) || alignedRange(p,0x110,0x164) ||
       alignedRange(p,0x170,0x17c)) return super.read(p);
   throw new RangeError('Unreadable video register 0x'+p.toString(16));
  }

  write(p, value) {
   if (p===SCANOUT_CONTROL) { this.houseConversion=!!(value&1); return; }
   if (p===CLUT_BANK) {
    this.clutBank=value&3;
    this.colors=this.clutBanks[this.clutBank];
    return;
   }
   if (p===LINE_SELECT) {
    this.lineSelect[this.scrollIndex]=value&15;
    this.scrollIndex=(this.scrollIndex+1)%HEIGHT;
    return;
   }
   if (alignedRange(p,0x210,0x21c)) {
    this.textureRegisters[(p-0x210)>>2]=value;
    return;
   }
   if (alignedRange(p,0x2b0,0x2c8)) {
    this.reliefView[(p-0x2b0)>>2]=value;
    return;
   }
   if (p===0x2cc) { this.issueRelief(); return; }
   if (p===0x204) this.prepareTexture();
   if (alignedRange(p,0x260,0x274) || alignedRange(p,0x280,0x288)) return this.relief.write(p,value);
   if (p===0x200 || p===0x204 || p===0x20c || alignedRange(p,0x220,0x24c) ||
       alignedRange(p,0x290,0x2ac)) return this.raster.write(p,value);
   if (p===0x100) {
    super.write(p,value);
    this.raster.pixels=this.banks[this.drawBank];
   } else if (p===0x104) {
    this.pendingBank=this.drawBank;
    this.pendingSheet=this.drawBank*2;
   } else if (p===0x180) {
    this.videoMode=1;
    this.pendingSheet=value&3;
    this.pendingBank=this.drawBank=this.pendingSheet>>1;
    this.raster.pixels=this.banks[this.drawBank];
   } else if (p===0x120) {
    this.videoMode=value&1;
    this.indexedHeight=(value&2)?240:200;
   } else if (p===0x10c && this.videoMode) {
    this.indices[this.drawBank].fill(value, 0, this.indexedHeight*320);
   } else if (p===0x10c || alignedRange(p,0x110,0x15c) || alignedRange(p,0x170,0x190)) {
    super.write(p,value);
   } else throw new RangeError('Unwritable video register 0x'+p.toString(16));
  }

  vblank() {
   this.latchedLineSelect.set(this.lineSelect);
   this.latchedScrollEnabled=this.scrollEnabled;
   if (this.latchedScrollEnabled) this.latchedScrollLines.set(this.scrollLines);
   const drawBank=this.drawBank;
   this.drawBank=this.pendingBank;
   try { super.flip(this.sheets[this.pendingSheet]); }
   finally { this.drawBank=drawBank; }
  }

  dispose() {
   this.inputEvents.abort();
   return super.dispose();
  }
 }
 globalThis.N32Video=N32Video;
 if(commonJS)module.exports={N32Video};
})();
