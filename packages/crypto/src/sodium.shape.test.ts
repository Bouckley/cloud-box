import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sodium from 'libsodium-wrappers-sumo';
import { beforeAll, describe, expect, it } from 'vitest';
import { isZero, lib, ready, SODIUM_FUNCTIONS } from './sodium.ts';

beforeAll(ready);

const SRC = fileURLToPath(new URL('.', import.meta.url));
const NAME = /\.((?:crypto|randombytes)_\w+|to_hex|from_hex|is_zero|memzero|memcmp|compare)\b/g;

/** Every libsodium name the package's sources reach through lib(). */
function namesUsed(): Set<string> {
  const used = new Set<string>();
  for (const f of readdirSync(SRC)) {
    if (!f.endsWith('.ts') || f.includes('.test.') || f.startsWith('sodium')) continue;
    for (const m of readFileSync(join(SRC, f), 'utf8').matchAll(NAME)) used.add(m[1]!);
  }
  return used;
}

describe('sodium shape (the contract sodium.native.ts must meet)', () => {
  it('every function the package calls is listed', () => {
    expect(namesUsed()).toEqual(new Set(SODIUM_FUNCTIONS));
  });

  it('nothing calls is_zero (react-native-libsodium has none; use isZero)', () => {
    expect(SODIUM_FUNCTIONS).not.toContain('is_zero');
  });

  it('every listed name exists on libsodium-wrappers', () => {
    const s = lib() as unknown as Record<string, unknown>;
    for (const name of SODIUM_FUNCTIONS) expect(s[name], name).toBeDefined();
  });

  it('isZero matches libsodium', () => {
    const cases: Uint8Array[] = [new Uint8Array(0), new Uint8Array(1), new Uint8Array(32)];
    for (let i = 0; i < 500; i++) {
      const a = sodium.randombytes_buf(1 + (i % 64));
      // Mostly-zero arrays: one non-zero byte somewhere, or none.
      if (i % 3 === 0) a.fill(0);
      if (i % 3 === 1) {
        a.fill(0);
        a[i % a.length] = 1 + (i % 255);
      }
      cases.push(a);
    }
    for (const a of cases) expect(isZero(a)).toBe(sodium.is_zero(a));
  });
});
