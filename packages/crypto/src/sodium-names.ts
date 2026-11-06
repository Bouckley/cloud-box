/**
 * Every libsodium name this package reaches through lib(). sodium.native.ts
 * must provide each one with libsodium-wrappers' arguments and results;
 * sodium.shape.test.ts keeps this list equal to what the sources call.
 */
export const SODIUM_FUNCTIONS: readonly string[] = [
  'crypto_aead_xchacha20poly1305_ietf_decrypt',
  'crypto_aead_xchacha20poly1305_ietf_encrypt',
  'crypto_aead_xchacha20poly1305_ietf_keygen',
  'crypto_box_keypair',
  'crypto_box_seal',
  'crypto_box_seal_open',
  'crypto_box_seed_keypair',
  'crypto_generichash',
  'crypto_generichash_final',
  'crypto_generichash_init',
  'crypto_generichash_update',
  'crypto_hash_sha256',
  'crypto_hash_sha256_final',
  'crypto_hash_sha256_init',
  'crypto_hash_sha256_update',
  'crypto_kdf_derive_from_key',
  'crypto_pwhash',
  'crypto_pwhash_ALG_ARGON2ID13',
  'crypto_secretstream_xchacha20poly1305_TAG_FINAL',
  'crypto_secretstream_xchacha20poly1305_TAG_MESSAGE',
  'crypto_secretstream_xchacha20poly1305_init_pull',
  'crypto_secretstream_xchacha20poly1305_init_push',
  'crypto_secretstream_xchacha20poly1305_pull',
  'crypto_secretstream_xchacha20poly1305_push',
  'crypto_sign_detached',
  'crypto_sign_keypair',
  'crypto_sign_seed_keypair',
  'crypto_sign_verify_detached',
  'randombytes_buf',
  'to_hex',
];
