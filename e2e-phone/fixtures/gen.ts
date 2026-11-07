// Renders N JPEGs (1200×900, default 500) into fixtures/out/, each with its
// own EXIF DateTimeOriginal a day apart, for journey 2's backup of a whole
// library. Output is generated on demand (gitignored), not committed.
// Options (journey 5): `recent` makes the last N dated now instead, `out`
// writes elsewhere, `from` starts the numbering (and dates) later.
//   node fixtures/gen.ts [count]
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

export const OUT = join(dirname(fileURLToPath(import.meta.url)), 'out');

/** An APP1 Exif segment holding only DateTimeOriginal ("YYYY:MM:DD HH:MM:SS"). */
export function exifDate(date: Date): Uint8Array {
  const p = (n: number) => String(n).padStart(2, '0');
  const text =
    `${date.getUTCFullYear()}:${p(date.getUTCMonth() + 1)}:${p(date.getUTCDate())} ` +
    `${p(date.getUTCHours())}:${p(date.getUTCMinutes())}:${p(date.getUTCSeconds())}\0`;
  const tiff = new Uint8Array(64);
  const v = new DataView(tiff.buffer);
  tiff.set([0x49, 0x49, 0x2a, 0x00]); // little-endian TIFF
  v.setUint32(4, 8, true); // IFD0 at 8
  v.setUint16(8, 1, true); // one entry: the Exif IFD pointer
  v.setUint16(10, 0x8769, true);
  v.setUint16(12, 4, true); // LONG
  v.setUint32(14, 1, true);
  v.setUint32(18, 26, true); // Exif IFD at 26
  v.setUint32(22, 0, true);
  v.setUint16(26, 1, true); // one entry: DateTimeOriginal
  v.setUint16(28, 0x9003, true);
  v.setUint16(30, 2, true); // ASCII
  v.setUint32(32, 20, true);
  v.setUint32(36, 44, true); // its text at 44
  v.setUint32(40, 0, true);
  tiff.set(new TextEncoder().encode(text), 44);
  const header = new TextEncoder().encode('Exif\0\0');
  const len = 2 + header.length + tiff.length;
  const seg = new Uint8Array(2 + len);
  seg.set([0xff, 0xe1, len >> 8, len & 0xff]);
  seg.set(header, 4);
  seg.set(tiff, 4 + header.length);
  return seg;
}

/** Inserts the segment right after the JPEG's SOI marker. */
export function withExif(jpeg: Uint8Array, seg: Uint8Array): Uint8Array {
  if (jpeg[0] !== 0xff || jpeg[1] !== 0xd8) throw new Error('not a JPEG');
  const out = new Uint8Array(jpeg.length + seg.length);
  out.set(jpeg.subarray(0, 2));
  out.set(seg, 2);
  out.set(jpeg.subarray(2), 2 + seg.length);
  return out;
}

export async function generate(
  count = 500,
  { recent = 0, out = OUT, from = 0 }: { recent?: number; out?: string; from?: number } = {},
): Promise<string[]> {
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const names: string[] = [];
  const start = Date.UTC(2024, 0, 1, 9, 30, 0);
  for (let i = from; i < from + count; i++) {
    const dataUrl = await page.evaluate((n) => {
      const c = document.createElement('canvas');
      c.width = 1200;
      c.height = 900;
      const ctx = c.getContext('2d')!;
      const hue = (n * 47) % 360;
      const g = ctx.createLinearGradient(0, 0, 1200, 900);
      g.addColorStop(0, `hsl(${hue} 40% 70%)`);
      g.addColorStop(1, `hsl(${(hue + 60) % 360} 35% 40%)`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 1200, 900);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = 'bold 200px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(n + 1), 600, 450);
      return c.toDataURL('image/jpeg', 0.8);
    }, i);
    const jpeg = Buffer.from(dataUrl.split(',')[1]!, 'base64');
    const name = `IMG_${String(i + 1).padStart(4, '0')}.jpg`;
    const taken = i - from >= count - recent ? new Date() : new Date(start + i * 86_400_000);
    await writeFile(join(out, name), withExif(jpeg, exifDate(taken)));
    names.push(name);
  }
  await browser.close();
  return names;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const n = Number(process.argv[2] ?? 500);
  const names = await generate(n);
  console.log(`wrote ${names.length} photos to ${OUT}`);
}
