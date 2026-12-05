// One Egg One Legendary Breakfast entry: validates entry.png, then copies it to /output/entry.png.
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const MAX_BYTES = 1048576;
const MAX_DIM = 1024;
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
// Length 0 + "IEND" + CRC AE 42 60 82: the last chunk of every complete PNG.
const PNG_IEND = Buffer.from([0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);

const src = new URL('./entry.png', import.meta.url);
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const dest = join(outDir, 'entry.png');

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

// Scans JPEG segments after SOI and returns SOF0/SOF1/SOF2 dimensions, or null if absent/truncated.
function jpegSize(b: Buffer): { width: number; height: number } | null {
  let i = 2;
  while (i < b.length) {
    if (b[i] !== 0xff) {
      i++;
      continue;
    }
    while (i < b.length && b[i] === 0xff) i++; // skip 0xFF fill bytes
    if (i >= b.length) break;
    const marker = b[i++];
    if (marker === 0xda || marker === 0xd9) break; // SOS/EOI: no SOF ahead
    if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) continue; // no length field
    if (i + 1 >= b.length) break;
    const length = b.readUInt16BE(i);
    if (length < 2) break;
    if ((marker === 0xc0 || marker === 0xc1 || marker === 0xc2) && i + 7 <= b.length) {
      return { height: b.readUInt16BE(i + 3), width: b.readUInt16BE(i + 5) };
    }
    i += length;
  }
  return null;
}

// Validate the source bytes before anything is written to the output directory.
const bytes = readFileSync(src);

if (bytes.length > MAX_BYTES) {
  fail(`entry.png is ${bytes.length} bytes, exceeds the ${MAX_BYTES}-byte limit`);
}

if (bytes.length >= 8 && bytes.subarray(0, 8).equals(PNG_SIG)) {
  if (bytes.length < 24) {
    fail(`entry.png is a truncated PNG: ${bytes.length} bytes, needs at least 24 for the IHDR dimensions`);
  }
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  if (width > MAX_DIM || height > MAX_DIM) {
    fail(`entry.png is a PNG of ${width}x${height}, exceeds ${MAX_DIM}x${MAX_DIM}`);
  }
  if (!bytes.subarray(bytes.length - PNG_IEND.length).equals(PNG_IEND)) {
    fail(`entry.png is a truncated PNG: ${bytes.length} bytes, missing IEND trailer`);
  }
} else if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8) {
  const size = jpegSize(bytes);
  if (!size) {
    fail(`entry.png is a ${bytes.length}-byte JPEG with no SOF0/SOF1/SOF2 marker before SOS or end of data`);
  }
  if (size.width > MAX_DIM || size.height > MAX_DIM) {
    fail(`entry.png is a JPEG of ${size.width}x${size.height}, exceeds ${MAX_DIM}x${MAX_DIM}`);
  }
  if (bytes[bytes.length - 2] !== 0xff || bytes[bytes.length - 1] !== 0xd9) {
    fail(`entry.png is a truncated JPEG: ${bytes.length} bytes, missing FF D9 EOI trailer`);
  }
} else if (bytes[0] === 0xff) {
  fail(`entry.png is ${bytes.length} bytes and too short or malformed for a JPEG: expected FF D8, got ${bytes.subarray(0, 2).toString('hex')}`);
} else {
  fail(`entry.png has unrecognized format (${bytes.length} bytes, starts with ${bytes.subarray(0, 8).toString('hex')}), expected PNG or JPEG`);
}

mkdirSync(outDir, { recursive: true });
copyFileSync(src, dest);
