import { generateSigningKeyPair, newId, sign as sodiumSign } from '@cloudbox/crypto';
import type { KeyValueStore } from './platform.ts';
import { b64, fromB64 } from './transport.ts';

const STORE_KEY = 'device';
const ED25519 = { name: 'Ed25519' } as const;

// Names waiting for the first unlock (the master key is needed to encrypt
// them). Memory only: no plaintext name is ever written to the store.
const pendingNames = new WeakMap<KeyValueStore, string>();

/**
 * How a device signs in. 'webcrypto': a non-extractable WebCrypto key
 * (scripts can sign with it but never read it). 'sodium': a libsodium
 * Ed25519 secret key, kept in the phone's Keychain (ADR 0011).
 */
export type DeviceKeyKind = 'webcrypto' | 'sodium';

/** This device's identity on the box. */
export type DeviceRecord = {
  deviceId: string;
  publicKey: Uint8Array;
  /** A name to encrypt and send after the next unlock. Held in memory, never stored. */
  pendingName?: string;
} & ({ kind: 'webcrypto'; keyPair: CryptoKeyPair } | { kind: 'sodium'; secretKey: Uint8Array });

// A sodium record is kept as base64 strings: the phone's Keychain store
// holds JSON, where a Uint8Array would not survive. A WebCrypto record holds
// a CryptoKeyPair, which IndexedDB stores as is.
type Stored =
  | { kind?: 'webcrypto'; deviceId: string; publicKey: Uint8Array; keyPair: CryptoKeyPair }
  | { kind: 'sodium'; deviceId: string; publicKey: string; secretKey: string };

const ID = /^[0-9a-f]{32}$/;

function bytes(v: unknown, length: number): Uint8Array | null {
  if (typeof v !== 'string') return null;
  try {
    const b = fromB64(v);
    return b.length === length ? b : null;
  } catch {
    return null;
  }
}

/** The stored record, or null when it is missing or damaged (then: not paired). */
function parse(v: unknown): DeviceRecord | null {
  if (typeof v !== 'object' || v === null) return null;
  const r = v as Record<string, unknown>;
  if (typeof r.deviceId !== 'string' || !ID.test(r.deviceId)) return null;
  if (r.kind === 'sodium') {
    const publicKey = bytes(r.publicKey, 32);
    const secretKey = bytes(r.secretKey, 64);
    if (!publicKey || !secretKey) return null;
    return { kind: 'sodium', deviceId: r.deviceId, publicKey, secretKey };
  }
  // Records from before M3 have no kind: they are WebCrypto keys.
  if (r.kind !== undefined && r.kind !== 'webcrypto') return null;
  const kp = r.keyPair as CryptoKeyPair | undefined;
  if (!(r.publicKey instanceof Uint8Array) || !kp?.privateKey) return null;
  return { kind: 'webcrypto', deviceId: r.deviceId, publicKey: r.publicKey, keyPair: kp };
}

export class DeviceKeys {
  readonly #store: KeyValueStore;
  readonly #kind: DeviceKeyKind;

  /** store holds the record; kind is what generate() makes. */
  constructor(store: KeyValueStore, kind: DeviceKeyKind = 'webcrypto') {
    this.#store = store;
    this.#kind = kind;
  }

  async load(): Promise<DeviceRecord | null> {
    const rec = parse(await this.#store.get(STORE_KEY));
    if (!rec) return null;
    const name = pendingNames.get(this.#store);
    if (name !== undefined) rec.pendingName = name;
    return rec;
  }

  /**
   * Makes a new device id and key pair in memory only. Call save() once the
   * box has accepted it, so a failed pairing never replaces a working key.
   */
  async generate(): Promise<DeviceRecord> {
    if (this.#kind === 'sodium') {
      const kp = generateSigningKeyPair();
      return {
        kind: 'sodium',
        deviceId: newId(),
        publicKey: kp.publicKey,
        secretKey: kp.privateKey,
      };
    }
    const keyPair = (await crypto.subtle.generateKey(ED25519, false, [
      'sign',
      'verify',
    ])) as CryptoKeyPair;
    const publicKey = new Uint8Array(await crypto.subtle.exportKey('raw', keyPair.publicKey));
    return { kind: 'webcrypto', deviceId: newId(), keyPair, publicKey };
  }

  /** Stores the record (never a pending name), replacing any old one. */
  async save(rec: DeviceRecord): Promise<void> {
    pendingNames.delete(this.#store);
    const stored: Stored =
      rec.kind === 'sodium'
        ? {
            kind: 'sodium',
            deviceId: rec.deviceId,
            publicKey: b64(rec.publicKey),
            secretKey: b64(rec.secretKey),
          }
        : {
            kind: 'webcrypto',
            deviceId: rec.deviceId,
            publicKey: rec.publicKey,
            keyPair: rec.keyPair,
          };
    await this.#store.set(STORE_KEY, stored);
  }

  /** generate() then save(). */
  async create(): Promise<DeviceRecord> {
    const rec = await this.generate();
    await this.save(rec);
    return rec;
  }

  async setPendingName(name: string | undefined): Promise<void> {
    if (name === undefined) pendingNames.delete(this.#store);
    else pendingNames.set(this.#store, name);
  }

  async clear(): Promise<void> {
    pendingNames.delete(this.#store);
    await this.#store.delete(STORE_KEY);
  }

  /** A detached Ed25519 signature (64 bytes) that libsodium verifies. */
  async sign(rec: DeviceRecord, msg: Uint8Array): Promise<Uint8Array> {
    if (rec.kind === 'sodium') return sodiumSign(rec.secretKey, msg);
    return new Uint8Array(
      await crypto.subtle.sign(ED25519, rec.keyPair.privateKey, new Uint8Array(msg)),
    );
  }
}
