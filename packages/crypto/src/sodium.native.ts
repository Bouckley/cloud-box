// The phone's libsodium (ADR 0011): react-native-libsodium for what it has,
// plus the calls our pnpm patch adds to its C++ JSI file (secretstream,
// streaming SHA-256 and BLAKE2b). Exports the same names as sodium.ts;
// Metro is pointed here instead of sodium.ts. Every function keeps
// libsodium-wrappers' arguments and results, so callers cannot tell.
import rn from 'react-native-libsodium';
import type sodium from 'libsodium-wrappers-sumo';
import { CryptoError } from './errors.ts';

export { isZero, requireAd, requireKey, requireLength } from './sodium-checks.ts';
export { SODIUM_FUNCTIONS } from './sodium-names.ts';

/** The JSI functions the patch installs. States are ArrayBuffers the C++ updates in place. */
type PatchedJsi = {
  jsi_crypto_secretstream_xchacha20poly1305_TAG_MESSAGE: number;
  jsi_crypto_secretstream_xchacha20poly1305_TAG_FINAL: number;
  jsi_crypto_secretstream_xchacha20poly1305_init_push(key: ArrayBuffer): {
    state: ArrayBuffer;
    header: ArrayBuffer;
  };
  jsi_crypto_secretstream_xchacha20poly1305_push(
    state: ArrayBuffer,
    message: ArrayBuffer,
    ad: ArrayBuffer | null,
    tag: number,
  ): ArrayBuffer;
  jsi_crypto_secretstream_xchacha20poly1305_init_pull(
    header: ArrayBuffer,
    key: ArrayBuffer,
  ): ArrayBuffer;
  jsi_crypto_secretstream_xchacha20poly1305_pull(
    state: ArrayBuffer,
    ciphertext: ArrayBuffer,
    ad: ArrayBuffer | null,
  ): { message: ArrayBuffer; tag: number };
  jsi_crypto_hash_sha256(message: ArrayBuffer): ArrayBuffer;
  jsi_crypto_hash_sha256_init(): ArrayBuffer;
  jsi_crypto_hash_sha256_update(state: ArrayBuffer, message: ArrayBuffer): void;
  jsi_crypto_hash_sha256_final(state: ArrayBuffer): ArrayBuffer;
  jsi_crypto_generichash_init(key: ArrayBuffer | null, hashLength: number): ArrayBuffer;
  jsi_crypto_generichash_update(state: ArrayBuffer, message: ArrayBuffer): void;
  jsi_crypto_generichash_final(state: ArrayBuffer, hashLength: number): ArrayBuffer;
};

const PATCHED: readonly (keyof PatchedJsi)[] = [
  'jsi_crypto_secretstream_xchacha20poly1305_TAG_MESSAGE',
  'jsi_crypto_secretstream_xchacha20poly1305_TAG_FINAL',
  'jsi_crypto_secretstream_xchacha20poly1305_init_push',
  'jsi_crypto_secretstream_xchacha20poly1305_push',
  'jsi_crypto_secretstream_xchacha20poly1305_init_pull',
  'jsi_crypto_secretstream_xchacha20poly1305_pull',
  'jsi_crypto_hash_sha256',
  'jsi_crypto_hash_sha256_init',
  'jsi_crypto_hash_sha256_update',
  'jsi_crypto_hash_sha256_final',
  'jsi_crypto_generichash_init',
  'jsi_crypto_generichash_update',
  'jsi_crypto_generichash_final',
];

const jsi = globalThis as unknown as PatchedJsi;

/** An ArrayBuffer holding exactly the view's bytes (a copy unless the view spans its buffer). */
function ab(v: Uint8Array): ArrayBuffer {
  if (
    v.byteOffset === 0 &&
    v.byteLength === v.buffer.byteLength &&
    v.buffer instanceof ArrayBuffer
  ) {
    return v.buffer;
  }
  return v.slice().buffer;
}

/**
 * react-native-libsodium takes AEAD associated data only as a string, which
 * its C++ reads as UTF-8. Our associated data is always printable ASCII
 * (ADR 0003), whose UTF-8 is the same bytes; anything else is refused rather
 * than silently re-encoded.
 */
function adString(ad: Uint8Array): string {
  let out = '';
  for (const c of ad) {
    if (c < 0x20 || c > 0x7e) throw new CryptoError('invalid_input');
    out += String.fromCharCode(c);
  }
  return out;
}

const native = {
  crypto_aead_xchacha20poly1305_ietf_keygen: () => rn.crypto_aead_xchacha20poly1305_ietf_keygen(),
  crypto_aead_xchacha20poly1305_ietf_encrypt: (
    message: Uint8Array,
    ad: Uint8Array,
    _nsec: null,
    nonce: Uint8Array,
    key: Uint8Array,
  ) => rn.crypto_aead_xchacha20poly1305_ietf_encrypt(message, adString(ad), null, nonce, key),
  crypto_aead_xchacha20poly1305_ietf_decrypt: (
    _nsec: null,
    ciphertext: Uint8Array,
    ad: Uint8Array,
    nonce: Uint8Array,
    key: Uint8Array,
  ) => rn.crypto_aead_xchacha20poly1305_ietf_decrypt(null, ciphertext, adString(ad), nonce, key),

  crypto_box_keypair: () => rn.crypto_box_keypair(),
  crypto_box_seed_keypair: (seed: Uint8Array) => rn.crypto_box_seed_keypair(seed),
  crypto_box_seal: (message: Uint8Array, publicKey: Uint8Array) =>
    rn.crypto_box_seal(message, publicKey),
  crypto_box_seal_open: (ciphertext: Uint8Array, publicKey: Uint8Array, privateKey: Uint8Array) =>
    rn.crypto_box_seal_open(ciphertext, publicKey, privateKey),

  crypto_sign_keypair: () => rn.crypto_sign_keypair(),
  crypto_sign_seed_keypair: (seed: Uint8Array) => rn.crypto_sign_seed_keypair(seed),
  crypto_sign_detached: (message: Uint8Array, privateKey: Uint8Array) =>
    rn.crypto_sign_detached(message, privateKey),
  crypto_sign_verify_detached: (
    signature: Uint8Array,
    message: Uint8Array,
    publicKey: Uint8Array,
  ) => rn.crypto_sign_verify_detached(signature, message, publicKey),

  crypto_kdf_derive_from_key: (length: number, id: number, context: string, key: Uint8Array) =>
    rn.crypto_kdf_derive_from_key(length, id, context, key),
  crypto_pwhash: (
    length: number,
    password: Uint8Array,
    salt: Uint8Array,
    opsLimit: number,
    memLimit: number,
    algorithm: number,
  ) => rn.crypto_pwhash(length, password, salt, opsLimit, memLimit, algorithm),
  get crypto_pwhash_ALG_ARGON2ID13() {
    return rn.crypto_pwhash_ALG_ARGON2ID13;
  },

  randombytes_buf: (length: number) => rn.randombytes_buf(length),
  to_hex: (bytes: Uint8Array) => rn.to_hex(bytes),

  crypto_generichash: (length: number, message: Uint8Array, key?: Uint8Array | null) =>
    rn.crypto_generichash(length, message, key ?? null),
  crypto_generichash_init: (key: Uint8Array | null, length: number) =>
    jsi.jsi_crypto_generichash_init(key ? ab(key) : null, length),
  crypto_generichash_update: (state: ArrayBuffer, message: Uint8Array) =>
    jsi.jsi_crypto_generichash_update(state, ab(message)),
  crypto_generichash_final: (state: ArrayBuffer, length: number) =>
    new Uint8Array(jsi.jsi_crypto_generichash_final(state, length)),

  crypto_hash_sha256: (message: Uint8Array) =>
    new Uint8Array(jsi.jsi_crypto_hash_sha256(ab(message))),
  crypto_hash_sha256_init: () => jsi.jsi_crypto_hash_sha256_init(),
  crypto_hash_sha256_update: (state: ArrayBuffer, message: Uint8Array) =>
    jsi.jsi_crypto_hash_sha256_update(state, ab(message)),
  crypto_hash_sha256_final: (state: ArrayBuffer) =>
    new Uint8Array(jsi.jsi_crypto_hash_sha256_final(state)),

  get crypto_secretstream_xchacha20poly1305_TAG_MESSAGE() {
    return jsi.jsi_crypto_secretstream_xchacha20poly1305_TAG_MESSAGE;
  },
  get crypto_secretstream_xchacha20poly1305_TAG_FINAL() {
    return jsi.jsi_crypto_secretstream_xchacha20poly1305_TAG_FINAL;
  },
  crypto_secretstream_xchacha20poly1305_init_push: (key: Uint8Array) => {
    const { state, header } = jsi.jsi_crypto_secretstream_xchacha20poly1305_init_push(ab(key));
    return { state, header: new Uint8Array(header) };
  },
  crypto_secretstream_xchacha20poly1305_push: (
    state: ArrayBuffer,
    message: Uint8Array,
    ad: Uint8Array | null,
    tag: number,
  ) =>
    new Uint8Array(
      jsi.jsi_crypto_secretstream_xchacha20poly1305_push(
        state,
        ab(message),
        ad ? ab(ad) : null,
        tag,
      ),
    ),
  crypto_secretstream_xchacha20poly1305_init_pull: (header: Uint8Array, key: Uint8Array) =>
    jsi.jsi_crypto_secretstream_xchacha20poly1305_init_pull(ab(header), ab(key)),
  crypto_secretstream_xchacha20poly1305_pull: (
    state: ArrayBuffer,
    ciphertext: Uint8Array,
    ad: Uint8Array | null,
  ) => {
    const { message, tag } = jsi.jsi_crypto_secretstream_xchacha20poly1305_pull(
      state,
      ab(ciphertext),
      ad ? ab(ad) : null,
    );
    return { message: new Uint8Array(message), tag };
  },
};

let isReady = false;

/**
 * Waits for react-native-libsodium and checks the patched calls are there:
 * an app built without the patch fails here, not halfway through an upload.
 */
export async function ready(): Promise<void> {
  await rn.ready;
  const g = globalThis as Record<string, unknown>;
  if (PATCHED.some((name) => g[name] === undefined)) throw new CryptoError('not_ready');
  isReady = true;
}

/** The loaded binding, typed as libsodium-wrappers; throws not_ready before ready() resolves. */
export function lib(): typeof sodium {
  if (!isReady) throw new CryptoError('not_ready');
  return native as unknown as typeof sodium;
}
