// A stand-in for react-native-libsodium 1.7.0 in Vitest, over
// libsodium-wrappers. It keeps the real package's behaviour where ours could
// trip on it: AEAD associated data must be a string (read as UTF-8), and
// results are fresh Uint8Arrays. Only the functions sodium.native.ts uses.
import sodium from 'libsodium-wrappers-sumo';

const utf8 = (s: string) => new TextEncoder().encode(s);
const copy = (b: Uint8Array) => new Uint8Array(b);

function requireStringAd(fn: string, ad: unknown): string {
  if (typeof ad !== 'string') throw new Error(`${fn}: input type not yet implemented`);
  return ad;
}

const fake = {
  get ready() {
    return sodium.ready;
  },
  get crypto_pwhash_ALG_ARGON2ID13() {
    return sodium.crypto_pwhash_ALG_ARGON2ID13;
  },
  crypto_aead_xchacha20poly1305_ietf_keygen: () =>
    sodium.crypto_aead_xchacha20poly1305_ietf_keygen(),
  crypto_aead_xchacha20poly1305_ietf_encrypt: (
    m: Uint8Array,
    ad: unknown,
    _n: null,
    npub: Uint8Array,
    k: Uint8Array,
  ) =>
    copy(
      sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(
        m,
        utf8(requireStringAd('crypto_aead_xchacha20poly1305_ietf_encrypt', ad)),
        null,
        npub,
        k,
      ),
    ),
  crypto_aead_xchacha20poly1305_ietf_decrypt: (
    _n: null,
    c: Uint8Array,
    ad: unknown,
    npub: Uint8Array,
    k: Uint8Array,
  ) =>
    copy(
      sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(
        null,
        c,
        utf8(requireStringAd('crypto_aead_xchacha20poly1305_ietf_decrypt', ad)),
        npub,
        k,
      ),
    ),
  crypto_box_keypair: () => ({ ...sodium.crypto_box_keypair(), keyType: 'x25519' }),
  crypto_box_seed_keypair: (seed: Uint8Array) => ({
    ...sodium.crypto_box_seed_keypair(seed),
    keyType: 'x25519',
  }),
  crypto_box_seal: (m: Uint8Array, pk: Uint8Array) => copy(sodium.crypto_box_seal(m, pk)),
  crypto_box_seal_open: (c: Uint8Array, pk: Uint8Array, sk: Uint8Array) =>
    copy(sodium.crypto_box_seal_open(c, pk, sk)),
  crypto_sign_keypair: () => ({ ...sodium.crypto_sign_keypair(), keyType: 'ed25519' }),
  crypto_sign_seed_keypair: (seed: Uint8Array) => ({
    ...sodium.crypto_sign_seed_keypair(seed),
    keyType: 'ed25519',
  }),
  crypto_sign_detached: (m: Uint8Array, sk: Uint8Array) => copy(sodium.crypto_sign_detached(m, sk)),
  crypto_sign_verify_detached: (sig: Uint8Array, m: Uint8Array, pk: Uint8Array) =>
    sodium.crypto_sign_verify_detached(sig, m, pk),
  crypto_kdf_derive_from_key: (len: number, id: number, ctx: string, key: Uint8Array) =>
    copy(sodium.crypto_kdf_derive_from_key(len, id, ctx, key)),
  crypto_pwhash: (
    len: number,
    pw: Uint8Array,
    salt: Uint8Array,
    ops: number,
    mem: number,
    alg: number,
  ) => copy(sodium.crypto_pwhash(len, pw, salt, ops, mem, alg)),
  crypto_generichash: (len: number, m: Uint8Array, key?: Uint8Array | null) =>
    copy(sodium.crypto_generichash(len, m, key ?? null)),
  randombytes_buf: (n: number) => sodium.randombytes_buf(n),
  to_hex: (b: Uint8Array) => sodium.to_hex(b),
};

export default fake;
