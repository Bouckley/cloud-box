// Every check over testdata/crypto-vectors.json, with no test framework, so
// Vitest (vectors.suite.ts) and the phone's E2E screen run the same checks.
// Each check throws on a mismatch. The vectors are passed in: Node, Vitest
// and Metro import JSON differently.
import { ad as adFor, type BlobRole } from './ad.ts';
import { aeadDecrypt, aeadEncryptWithNonce } from './aead.ts';
import { authMessage, recoverMessage } from './auth.ts';
import { createDedupeHasher, dedupeHash } from './dedupe.ts';
import { createSha256, sha256 } from './hash.ts';
import { deriveKek } from './kdf.ts';
import { ownerMessage, ownerSigningKeyPair } from './owner.ts';
import { recoverySigningKeyPair, recoveryWrapKey } from './recovery.ts';
import { boxKeyPairFromSeed, openSealed } from './sealed.ts';
import { sign, signingKeyPairFromSeed, verify } from './sign.ts';
import { decryptFile, encryptFile } from './stream.ts';

type Row = Record<string, unknown>;
/** The shape of crypto-vectors.json, loosely: each section is a list of rows. */
export type Vectors = { version: number } & Record<string, unknown>;
export type Check = { name: string; run(): void };

const b = (hex: string) => Uint8Array.from(hex.match(/../g) ?? [], (h) => parseInt(h, 16));
const text = (u: Uint8Array) => new TextDecoder().decode(u);
const s = (v: unknown) => v as string;

function same(a: unknown, e: unknown): boolean {
  if (a instanceof Uint8Array && e instanceof Uint8Array) {
    return a.length === e.length && a.every((x, i) => x === e[i]);
  }
  return a === e;
}

function eq(what: string, actual: unknown, expected: unknown): void {
  if (!same(actual, expected)) throw new Error(`${what} differs`);
}

function rows(v: Vectors, section: string): Row[] {
  const r = v[section];
  if (!Array.isArray(r) || r.length === 0) throw new Error(`no ${section} vectors`);
  return r as Row[];
}

export function vectorChecks(v: Vectors): Check[] {
  const checks: Check[] = [];
  const add = (name: string, run: () => void) => checks.push({ name, run });
  const each = (section: string, label: (r: Row) => string, run: (r: Row) => void) => {
    for (const r of rows(v, section)) add(`${section}: ${label(r)}`, () => run(r));
  };

  add('version 1', () => eq('version', v.version, 1));

  each(
    'kdf',
    (r) => s(r.password),
    (r) =>
      eq(
        'key',
        deriveKek(s(r.password), b(s(r.salt)), {
          opsLimit: r.opsLimit as number,
          memLimitBytes: r.memLimitBytes as number,
        }),
        b(s(r.key)),
      ),
  );
  each(
    'aead',
    (r) => `ad=${s(r.ad)}`,
    (r) => {
      eq(
        'box',
        aeadEncryptWithNonce(b(s(r.key)), b(s(r.nonce)), b(s(r.plaintext)), b(s(r.ad))),
        b(s(r.box)),
      );
      eq('plaintext', aeadDecrypt(b(s(r.key)), b(s(r.box)), b(s(r.ad))), b(s(r.plaintext)));
    },
  );
  each(
    'secretstream',
    (r) => `${r.chunkBytes}-byte chunks`,
    (r) =>
      eq(
        'plaintext',
        decryptFile(b(s(r.key)), b(s(r.ciphertext)), b(s(r.ad)), r.chunkBytes as number),
        b(s(r.plaintext)),
      ),
  );
  each(
    'secretstream',
    (r) => `round trip, ${r.chunkBytes}-byte chunks`,
    (r) => {
      const ad = b(s(r.ad));
      const ct = encryptFile(b(s(r.key)), b(s(r.plaintext)), ad, r.chunkBytes as number);
      eq('round trip', decryptFile(b(s(r.key)), ct, ad, r.chunkBytes as number), b(s(r.plaintext)));
    },
  );
  each(
    'sealed',
    (r) => `seed ${s(r.seed).slice(0, 8)}`,
    (r) => {
      const kp = boxKeyPairFromSeed(b(s(r.seed)));
      eq('publicKey', kp.publicKey, b(s(r.publicKey)));
      eq('privateKey', kp.privateKey, b(s(r.privateKey)));
      eq('plaintext', openSealed(kp, b(s(r.ciphertext))), b(s(r.plaintext)));
    },
  );
  each(
    'ed25519',
    (r) => `valid=${r.valid} message=${s(r.message)}`,
    (r) => {
      const kp = signingKeyPairFromSeed(b(s(r.seed)));
      if (r.valid) {
        eq('publicKey', kp.publicKey, b(s(r.publicKey)));
        eq('signature', sign(kp.privateKey, b(s(r.message))), b(s(r.signature)));
      }
      eq('verify', verify(b(s(r.publicKey)), b(s(r.message)), b(s(r.signature))), r.valid);
    },
  );
  each(
    'sha256',
    (r) => s(r.input).slice(0, 16),
    (r) => {
      eq('digest', sha256(b(s(r.input))), b(s(r.digest)));
      // The same input fed in uneven pieces through the streaming hash.
      const h = createSha256();
      const input = b(s(r.input));
      for (let i = 0; i < input.length; i += 7) h.update(input.subarray(i, i + 7));
      eq('streamed digest', h.digest(), b(s(r.digest)));
    },
  );
  add('sha256 covers the empty input', () =>
    eq(
      'empty',
      rows(v, 'sha256').some((r) => r.input === '' && s(r.digest).startsWith('e3b0c442')),
      true,
    ),
  );
  each(
    'ad',
    (r) => `${s(r.fn)} ${(r.args as string[]).join(' ')}`,
    (r) => {
      const [id, role] = r.args as [string, BlobRole?];
      const bytes =
        r.fn === 'itemBlob'
          ? adFor.itemBlob(id, role!)
          : (adFor[r.fn as Exclude<keyof typeof adFor, 'itemBlob'>] as (id: string) => Uint8Array)(
              id,
            );
      eq('ad', text(bytes), r.ad);
    },
  );
  add('every blob role has an ad row', () => {
    const roles = rows(v, 'ad')
      .filter((r) => r.fn === 'itemBlob')
      .map((r) => (r.args as string[])[1]);
    eq('roles', [...new Set(roles)].sort().join(), ['live', 'original', 'preview', 'thumb'].join());
  });
  add('ad covers every builder', () =>
    eq(
      'builders',
      [...new Set(rows(v, 'ad').map((r) => s(r.fn)))].sort().join(),
      Object.keys(adFor).sort().join(),
    ),
  );
  each(
    'authMessage',
    (r) => s(r.deviceId),
    (r) => {
      const message = authMessage(s(r.deviceId), s(r.challenge));
      eq('message', message, b(s(r.message)));
      const kp = signingKeyPairFromSeed(b(s(r.seed)));
      eq('publicKey', kp.publicKey, b(s(r.publicKey)));
      eq('signature', sign(kp.privateKey, message), b(s(r.signature)));
    },
  );
  each(
    'dedupe',
    (r) => s(r.input).slice(0, 16),
    (r) => {
      eq('hash', dedupeHash(b(s(r.key)), b(s(r.input))), r.hash);
      const h = createDedupeHasher(b(s(r.key)));
      const input = b(s(r.input));
      for (let i = 0; i < input.length; i += 5) h.update(input.subarray(i, i + 5));
      eq('streamed hash', h.digest(), r.hash);
    },
  );
  each(
    'recover',
    (r) => s(r.deviceId),
    (r) => {
      const message = recoverMessage(s(r.deviceId), b(s(r.signPublicKey)), s(r.challenge));
      eq('message', text(message), r.message);
      const kp = signingKeyPairFromSeed(b(s(r.seed)));
      eq('publicKey', kp.publicKey, b(s(r.publicKey)));
      eq('signature', sign(kp.privateKey, message), b(s(r.signature)));
    },
  );
  each(
    'recovery',
    (r) => (r.words as string[]).slice(0, 2).join(' '),
    (r) => {
      const rk = { entropy: b(s(r.entropy)), words: r.words as string[] };
      eq('wrapKey', recoveryWrapKey(rk), b(s(r.wrapKey)));
      eq('signPublicKey', recoverySigningKeyPair(rk).publicKey, b(s(r.signPublicKey)));
    },
  );
  each(
    'owner',
    (r) => s(r.deviceId),
    (r) => {
      const kp = ownerSigningKeyPair(b(s(r.master)));
      eq('publicKey', kp.publicKey, b(s(r.publicKey)));
      const message = ownerMessage(s(r.deviceId), s(r.challenge));
      eq('message', text(message), r.message);
      eq('signature', sign(kp.privateKey, message), b(s(r.signature)));
    },
  );
  return checks;
}

/** Runs every check; returns the names of those that failed (empty: all passed). */
export function runVectorChecks(v: Vectors): string[] {
  const failed: string[] = [];
  for (const c of vectorChecks(v)) {
    try {
      c.run();
    } catch {
      failed.push(c.name);
    }
  }
  return failed;
}
