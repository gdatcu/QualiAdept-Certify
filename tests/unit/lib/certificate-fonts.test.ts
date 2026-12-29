import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/** Unicode code points a TrueType font maps (cmap formats 4 and 12). */
function cmapCodes(buf: Buffer): Set<number> {
  const codes = new Set<number>();
  const numTables = buf.readUInt16BE(4);
  let cmap = -1;
  for (let i = 0; i < numTables; i++) {
    const r = 12 + 16 * i;
    if (buf.toString('latin1', r, r + 4) === 'cmap') cmap = buf.readUInt32BE(r + 8);
  }
  if (cmap < 0) return codes;
  const subtables = buf.readUInt16BE(cmap + 2);
  for (let i = 0; i < subtables; i++) {
    const s = cmap + buf.readUInt32BE(cmap + 4 + 8 * i + 4);
    const format = buf.readUInt16BE(s);
    if (format === 4) {
      const segX2 = buf.readUInt16BE(s + 6);
      for (let j = 0; j < segX2 / 2; j++) {
        const end = buf.readUInt16BE(s + 14 + 2 * j);
        const start = buf.readUInt16BE(s + 16 + segX2 + 2 * j);
        for (let c = start; c <= end && c !== 0xffff; c++) codes.add(c);
      }
    } else if (format === 12) {
      const groups = buf.readUInt32BE(s + 12);
      for (let j = 0; j < groups; j++) {
        const start = buf.readUInt32BE(s + 16 + 12 * j);
        const end = buf.readUInt32BE(s + 20 + 12 * j);
        for (let c = start; c <= end; c++) codes.add(c);
      }
    }
  }
  return codes;
}

const FONTS = ['Roboto-Regular.ttf', 'Roboto-Bold.ttf', 'Roboto-Italic.ttf', 'Roboto-BoldItalic.ttf'];
const ROMANIAN = 'ĂăÂâÎîȘșȚț';

describe('PDF certificate fonts cover Romanian (comma-below Ș/ș and Ț/ț)', () => {
  for (const font of FONTS) {
    it(`${font} has every Romanian letter`, () => {
      const codes = cmapCodes(fs.readFileSync(path.resolve(process.cwd(), 'public/fonts', font)));
      const missing = [...ROMANIAN].filter((ch) => !codes.has(ch.codePointAt(0)!));
      expect(missing, `${font} is missing ${missing.join(' ')}`).toEqual([]);
    });
  }
});
