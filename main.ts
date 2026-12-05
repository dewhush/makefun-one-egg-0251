// One Egg One Legendary Breakfast entry: copies entry.png to /output/entry.png.
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const src = new URL('./entry.png', import.meta.url);
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const dest = join(outDir, 'entry.png');

mkdirSync(outDir, { recursive: true });
copyFileSync(src, dest);

const bytes = readFileSync(src);

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

if (bytes.length > 1048576) fail('entry.png exceeds 1048576 bytes');

const isPng = bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8;

if (isPng) {
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  if (width > 1024 || height > 1024) fail(`entry.png is ${width}x${height}, exceeds 1024x1024`);
} else if (!isJpeg) {
  fail('entry.png is not a PNG or JPEG');
}
