'use strict';

// Physical N32 video aperture and device ports. Shared FieldDevices circuitry
// supplies the span, palette, DAC, loupe and scaling operations.
(() => {
 const commonJS = typeof module !== 'undefined' && module.exports;
 if (commonJS) require('./devices.js');
 const Raster = commonJS ? require('./raster.js').FieldRaster : FieldRaster;
 const Relief = commonJS ? require('./relief-plane.js').FieldReliefPlane : FieldReliefPlane;
 const alignedRange = (p, first, last) => !(p & 3) && p >= first && p <= last;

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

  read(p) {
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
