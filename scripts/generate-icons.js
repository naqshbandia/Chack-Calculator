import fs from 'fs';
import zlib from 'zlib';

function createPNG(width, height, isMaskable = false) {
  // Simple uncompressed or deflate PNG generator
  // Color palette: Emerald green #0f3d2e and gold #ffd700
  const bytesPerPixel = 4; // RGBA
  const rawData = Buffer.alloc((width * bytesPerPixel + 1) * height);

  const centerX = width / 2;
  const centerY = height / 2;
  const outerRadius = width * (isMaskable ? 0.38 : 0.46);
  const innerRadius = width * (isMaskable ? 0.35 : 0.42);

  let pos = 0;
  for (let y = 0; y < height; y++) {
    rawData[pos++] = 0; // Filter type 0 (None)
    for (let x = 0; x < width; x++) {
      const dx = x - centerX;
      const dy = y - centerY;
      const dist = Math.sqrt(dx * dx + dy * dy);

      // Background color: #072218 -> #03110c gradient
      const bgR = Math.round(7 + (y / height) * 6);
      const bgG = Math.round(34 - (y / height) * 16);
      const bgB = Math.round(24 - (y / height) * 12);

      let r = bgR, g = bgG, b = bgB, a = 255;

      // Outer gold circle ring
      if (dist <= outerRadius && dist >= innerRadius) {
        // Gold #ffd700 with shading
        r = 255;
        g = 215;
        b = 0;
      } else if (dist < innerRadius) {
        // Inner badge emerald #0f3d2e
        r = 15;
        g = 61;
        b = 46;

        // Simple calc grid motif
        const relX = (x - centerX) / innerRadius;
        const relY = (y - centerY) / innerRadius;

        // Draw a golden calculator glyph in center
        if (Math.abs(relX) < 0.55 && Math.abs(relY) < 0.6) {
          // Calculator frame
          if (
            Math.abs(relX) > 0.48 ||
            Math.abs(relY) > 0.54 ||
            (relY > -0.22 && relY < -0.16) // screen separator
          ) {
            r = 255; g = 215; b = 0;
          } else if (relY < -0.2) {
            // LCD screen
            r = 180; g = 240; b = 210;
          } else {
            // Calculator buttons
            const col = Math.floor((relX + 0.4) / 0.28);
            const row = Math.floor((relY + 0.1) / 0.22);
            const bX = (relX + 0.4) % 0.28;
            const bY = (relY + 0.1) % 0.22;
            if (bX > 0.04 && bX < 0.24 && bY > 0.04 && bY < 0.18) {
              r = 255; g = 215; b = 0;
            }
          }
        }
      }

      rawData[pos++] = r;
      rawData[pos++] = g;
      rawData[pos++] = b;
      rawData[pos++] = a;
    }
  }

  // Deflate compressed data
  const compressedData = zlib.deflateSync(rawData, { level: 9 });

  // Build PNG chunks
  function crc32(buf) {
    let crc = 0 ^ -1;
    for (let i = 0; i < buf.length; i++) {
      crc = (crc >>> 8) ^ table[(crc ^ buf[i]) & 0xff];
    }
    return (crc ^ -1) >>> 0;
  }

  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c;
  }

  function makeChunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, 'ascii');
    const crcBuf = Buffer.alloc(4);
    const crc = crc32(Buffer.concat([typeBuf, data]));
    crcBuf.writeUInt32BE(crc, 0);
    return Buffer.concat([len, typeBuf, data, crcBuf]);
  }

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const ihdrChunk = makeChunk('IHDR', ihdr);
  const idatChunk = makeChunk('IDAT', compressedData);
  const iendChunk = makeChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);
}

if (!fs.existsSync('./public')) {
  fs.mkdirSync('./public', { recursive: true });
}

fs.writeFileSync('./public/pwa-192x192.png', createPNG(192, 192, false));
fs.writeFileSync('./public/pwa-512x512.png', createPNG(512, 512, false));
fs.writeFileSync('./public/pwa-maskable-512x512.png', createPNG(512, 512, true));
fs.writeFileSync('./public/apple-touch-icon.png', createPNG(180, 180, false));
console.log('Icons generated successfully!');
