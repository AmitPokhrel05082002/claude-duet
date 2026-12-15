// Generates assets/icon.png (256px) and assets/tray.png (32px): two overlapping
// rounded "speech" circles, coral and teal. Pure Node, no dependencies.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, pixel) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = pixel(x + 0.5, y + 0.5, size);
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; raw[o + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]);
}
const A = [217, 119, 87], B = [47, 158, 148];
function pixel(x, y, s) {
  const u = x / s, v = y / s;
  // anti-aliased disc coverage, edge measured in pixels
  const ca = Math.max(0, Math.min(1, (0.30 - Math.hypot(u - 0.38, v - 0.42)) * s + 0.5));
  const cb = Math.max(0, Math.min(1, (0.30 - Math.hypot(u - 0.62, v - 0.58)) * s + 0.5));
  // B drawn over A, with a thin light gap where they overlap
  const gap = Math.max(0, Math.min(1, (0.33 - Math.hypot(u - 0.62, v - 0.58)) * s + 0.5));
  let r = A[0], g = A[1], bl = A[2], al = ca * (1 - gap);
  const mix = cb;
  r = r * (1 - mix) + B[0] * mix; g = g * (1 - mix) + B[1] * mix; bl = bl * (1 - mix) + B[2] * mix;
  al = al + mix * (1 - al);
  return [Math.round(r), Math.round(g), Math.round(bl), Math.round(al * 255)];
}
const out = path.join(__dirname, '..', 'assets');
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'icon.png'), png(256, pixel));
fs.writeFileSync(path.join(out, 'tray.png'), png(32, pixel));
fs.writeFileSync(path.join(out, 'tray@2x.png'), png(64, pixel));
console.log('icons written to', out);
