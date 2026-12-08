'use strict';

// Field Station's software rasterizer. Pixel centres and the top/left fill rule
// make adjacent triangles meet exactly, including when blending a split quad.
class FieldRaster {
 constructor(width = 320, height = 240) {
  if (!Number.isSafeInteger(width * height) || !Number.isInteger(width) || !Number.isInteger(height) ||
      width < 1 || height < 1) throw new RangeError('Invalid field raster dimensions');
  this.width = width;
  this.height = height;
  this.pixels = new Uint16Array(width * height);
  this.depth = new Float32Array(width * height);
  this.registers = new Uint32Array(12);
  this.clearColor = 0;
  this.drawControl = 0;
  this.triangles = 0;
 }

 clear(rgb555) {
  this.clearColor = rgb555 & 0x7fff;
  this.pixels.fill(this.clearColor);
  this.depth.fill(0);
  this.triangles = 0;
 }

 triangle(a, b, c, texture = null, opacity = 1, writeDepth = true) {
  if (!(opacity > 0 && a.z > 0 && b.z > 0 && c.z > 0)) return;
  let area = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  if (!Number.isFinite(area) || area === 0) return;
  if (area < 0) {
   const swap = b; b = c; c = swap; area = -area;
  }
  const x0 = Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x) - .5));
  const x1 = Math.min(this.width - 1, Math.floor(Math.max(a.x, b.x, c.x) - .5));
  const y0 = Math.max(0, Math.ceil(Math.min(a.y, b.y, c.y) - .5));
  const y1 = Math.min(this.height - 1, Math.floor(Math.max(a.y, b.y, c.y) - .5));
  if (x1 < x0 || y1 < y0) return;
  this.triangles++;

  // Edge B measures area opposite vertex B (C -> A), and likewise for C and A.
  const dxB = c.y - a.y, dyB = a.x - c.x;
  const dxC = a.y - b.y, dyC = b.x - a.x;
  const dxA = b.y - c.y, dyA = c.x - b.x;
  const includeA = dxA > 0 || (dxA === 0 && dyA > 0);
  const includeB = dxB > 0 || (dxB === 0 && dyB > 0);
  const includeC = dxC > 0 || (dxC === 0 && dyC > 0);
  let rowA = dxA * (x0 + .5 - b.x) + dyA * (y0 + .5 - b.y);
  let rowB = dxB * (x0 + .5 - c.x) + dyB * (y0 + .5 - c.y);
  let rowC = dxC * (x0 + .5 - a.x) + dyC * (y0 + .5 - a.y);

  const invArea = 1 / area, za = 1 / a.z, zb = (1 / b.z - za) * invArea, zc = (1 / c.z - za) * invArea;
  const ra = 31 * a.r, ga = 31 * a.g, ba = 31 * a.b;
  const rb = 31 * (b.r - a.r) * invArea, gb = 31 * (b.g - a.g) * invArea, bb = 31 * (b.b - a.b) * invArea;
  const rc = 31 * (c.r - a.r) * invArea, gc = 31 * (c.g - a.g) * invArea, bc = 31 * (c.b - a.b) * invArea;
  opacity = Math.min(1, opacity);
  const flat = !texture && opacity === 1 && !rb && !rc && !gb && !gc && !bb && !bc;
  const solid = ((ra + .5) << 10) | ((ga + .5) << 5) | ((ba + .5) | 0);
  const tw = texture?.width, th = texture?.height, texels = texture?.pixels;
  const u0 = a.u * tw, uB = (b.u - a.u) * tw * invArea, uC = (c.u - a.u) * tw * invArea;
  const v0 = a.v * th, vB = (b.v - a.v) * th * invArea, vC = (c.v - a.v) * th * invArea;
  const output = this.pixels, depth = this.depth;
  for (let y = y0; y <= y1; y++, rowA += dyA, rowB += dyB, rowC += dyC) {
   let ea = rowA, eb = rowB, ec = rowC, index = y * this.width + x0;
   for (let x = x0; x <= x1; x++, index++, ea += dxA, eb += dxB, ec += dxC) {
    if (ea < 0 || eb < 0 || ec < 0 || (ea === 0 && !includeA) || (eb === 0 && !includeB) || (ec === 0 && !includeC)) continue;
    const z = Math.fround(za + eb * zb + ec * zc);
    if (z < depth[index]) continue;
    if (flat) {
     output[index] = solid;
    } else {
     let red = ra + eb * rb + ec * rc, green = ga + eb * gb + ec * gc, blue = ba + eb * bb + ec * bc;
     let alpha = opacity;
     if (texture) {
      let tx = Math.floor(u0 + eb * uB + ec * uC), ty = Math.floor(v0 + eb * vB + ec * vC);
      if (texture.repeat) {
       tx %= tw; if (tx < 0) tx += tw;
       ty %= th; if (ty < 0) ty += th;
      } else {
       tx = Math.max(0, Math.min(tw - 1, tx)); ty = Math.max(0, Math.min(th - 1, ty));
      }
      const t = ((th - 1 - ty) * tw + tx) * 4;
      const coverage = texels[t + 3]; if (!coverage) continue;
      red *= texels[t] / 255; green *= texels[t + 1] / 255; blue *= texels[t + 2] / 255;
      alpha *= coverage / 255;
     }
     if (alpha < 1) {
      const dst = output[index], under = 1 - alpha;
      red = red * alpha + ((dst >> 10) & 31) * under;
      green = green * alpha + ((dst >> 5) & 31) * under;
      blue = blue * alpha + (dst & 31) * under;
     }
     output[index] = ((red + .5) << 10) | ((green + .5) << 5) | ((blue + .5) | 0);
    }
    if (writeDepth) depth[index] = z;
   }
  }
 }

 // Guest command ports. XY are signed 12.4, Z is unsigned 16.16;
 // colour is RGB555, and UV are signed 8.8 (first coordinate in low half).
 read(offset) {
  if (offset >= 0x220 && offset < 0x250 && (offset & 3) === 0) return this.registers[(offset - 0x220) >>> 2];
  if (offset === 0x200) return this.clearColor;
  if (offset === 0x204) return this.drawControl;
  if (offset === 0x208) return this.triangles >>> 0;
  return 0;
 }

 write(offset, value) {
  if (offset >= 0x220 && offset < 0x250 && (offset & 3) === 0) {
   this.registers[(offset - 0x220) >>> 2] = value;
  } else if (offset === 0x200) {
   this.clear(value);
  } else if (offset === 0x204) {
   this.drawControl = value >>> 0;
   this.triangle(this.vertex(0), this.vertex(4), this.vertex(8), null, (value & 255) / 255, !!(value & 256));
  }
 }

 vertex(i) {
  const regs = this.registers, xy = regs[i], color = regs[i + 2], uv = regs[i + 3];
  return { x: ((xy << 16) >> 16) / 16, y: (xy >> 16) / 16, z: regs[i + 1] / 65536,
   r: ((color >> 10) & 31) / 31, g: ((color >> 5) & 31) / 31, b: (color & 31) / 31,
   u: ((uv << 16) >> 16) / 256, v: (uv >> 16) / 256 };
 }
}

if (typeof module !== 'undefined' && module.exports) module.exports = { FieldRaster };
if (typeof globalThis !== 'undefined') globalThis.FieldRaster = FieldRaster;
