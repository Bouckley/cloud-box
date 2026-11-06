import type { KdfParams } from '@cloudbox/crypto';

/** Persistent key-value storage (IndexedDB in the browser, SecureStore on the phone). */
export type KeyValueStore = {
  get(k: string): Promise<unknown>;
  set(k: string, v: unknown): Promise<void>;
  delete(k: string): Promise<void>;
};

/** What core needs from the app it runs in. */
export type Platform = {
  fetch: typeof fetch;
  store: KeyValueStore;
  /** Argon2id; the web app runs it in a worker so the page stays responsive. */
  deriveKek(password: string, salt: Uint8Array, kdf: KdfParams): Promise<Uint8Array>;
  /**
   * How the device signs in. 'webcrypto' (the default): a non-extractable
   * WebCrypto key, browsers only. 'sodium': a libsodium Ed25519 key, for the
   * phone, where WebCrypto Ed25519 is missing (ADR 0011).
   */
  deviceKeys?: 'webcrypto' | 'sodium';
  /**
   * Storage for keys that should survive a restart: the phone's Keychain
   * (this device only, not in backups). When present, the device key lives
   * here and the master key is remembered after the first unlock, so
   * Box.resume() opens without a password. The web leaves it out: keys stay
   * in memory only.
   */
  secrets?: KeyValueStore;
};
