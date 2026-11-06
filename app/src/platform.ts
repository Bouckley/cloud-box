import { deriveKek, ready } from '@cloudbox/crypto';
import type { KeyValueStore, Platform } from '@cloudbox/core';
import * as SecureStore from 'expo-secure-store';

// Everything is kept in the Keychain (Android: the Keystore), on this phone
// only, out of backups, and readable after the first unlock since boot, so
// the overnight backup task can use it (ADR 0011).
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

/** A KeyValueStore over expo-secure-store. Values are JSON; keys get a prefix. */
export function secureStore(prefix: string): KeyValueStore {
  const key = (k: string) => {
    if (!/^[A-Za-z0-9._-]+$/.test(k)) throw new Error('invalid store key');
    return `cloudbox.${prefix}.${k}`;
  };
  return {
    async get(k) {
      const v = await SecureStore.getItemAsync(key(k), OPTIONS);
      return v === null ? undefined : JSON.parse(v);
    },
    async set(k, v) {
      await SecureStore.setItemAsync(key(k), JSON.stringify(v), OPTIONS);
    },
    async delete(k) {
      await SecureStore.deleteItemAsync(key(k), OPTIONS);
    },
  };
}

/**
 * The phone's Platform for @cloudbox/core: libsodium device keys, keys kept
 * in the Keychain (so the app opens straight in), Argon2id via libsodium.
 * fetch must be the pinned one (Task 6): secrets are wiped when whatever
 * answers says the device is unknown.
 */
export function phonePlatform(fetchImpl: typeof fetch): Platform {
  return {
    fetch: fetchImpl,
    store: secureStore('store'),
    secrets: secureStore('secret'),
    deviceKeys: 'sodium',
    async deriveKek(password, salt, kdf) {
      await ready();
      return deriveKek(password, salt, kdf);
    },
  };
}
