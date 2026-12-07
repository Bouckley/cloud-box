// The phone's needs from core (ADR 0011): libsodium device keys, keys
// remembered in the Keychain so the app opens straight in, forgetting them
// when the box revokes the phone, and Live Photo / favourite uploads.
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ready } from '@cloudbox/crypto';
import { startBoxd, type RunningBox } from '@cloudbox/testbox';
import {
  Box,
  ClientError,
  noMedia,
  type KeyValueStore,
  type Platform,
  type SourceFile,
} from '../src/index.ts';
import { nodePlatform } from '../src/testing.ts';
import { PASSWORD, setUpOwner } from './helpers.ts';

let box: RunningBox;
beforeAll(ready);
beforeEach(async () => {
  box = await startBoxd();
});
afterEach(async () => {
  await box?.stop();
});

function file(name: string, bytes: Uint8Array, type: string): SourceFile {
  return {
    name,
    type,
    size: bytes.length,
    lastModified: Date.parse('2026-07-04T12:00:00Z'),
    slice: async (s, e) => bytes.slice(s, e),
  };
}

/**
 * A store that keeps only what survives JSON, like the phone's Keychain
 * store (expo-secure-store holds strings): a Uint8Array would come back as
 * a plain object.
 */
function jsonStore(): KeyValueStore {
  const m = new Map<string, string>();
  return {
    get: async (k) => (m.has(k) ? JSON.parse(m.get(k)!) : undefined),
    set: async (k, v) => void m.set(k, JSON.stringify(v)),
    delete: async (k) => void m.delete(k),
  };
}

/** A phone: libsodium device keys and a Keychain-like secrets store. */
function phonePlatform(): Platform {
  const p = nodePlatform(box.fetch, { deviceKeys: 'sodium', secrets: jsonStore() });
  p.store = jsonStore();
  return p;
}

/** Sets up an owner on a laptop, then pairs a phone and unlocks it once with the password. */
async function pairedPhone() {
  const owner = await setUpOwner(box);
  const p = phonePlatform();
  const { code } = await owner.me.createPairingCode();
  const phone = Box.connect(box.baseUrl, p);
  await phone.pair(code, 'iPhone');
  const first = await phone.unlock(PASSWORD);
  return { owner, p, phone, first };
}

describe('remembered keys', () => {
  it('pair with remembered keys then resume without a password', async () => {
    const { p, first } = await pairedPhone();
    expect(typeof (await p.secrets!.get('master'))).toBe('string');
    first.lock();

    // A fresh start of the app: a new Box over the same stores.
    const again = await Box.connect(box.baseUrl, p).resume();
    expect(again).not.toBeNull();
    expect(again!.userId).toBe(first.userId);
    // Owner power: only an owner session may make pairing codes (ADR 0010).
    await expect(again!.createPairingCode()).resolves.toMatchObject({ code: expect.any(String) });
    expect(again!.library.roots().photos).toBe(first.library.roots().photos);
  });

  it('resume on the web platform returns null', async () => {
    const { p, me } = await setUpOwner(box);
    expect(p.secrets).toBeUndefined();
    me.lock();
    await expect(Box.connect(box.baseUrl, p).resume()).resolves.toBeNull();
  });

  it('resume before the first unlock returns null', async () => {
    const owner = await setUpOwner(box);
    const p = phonePlatform();
    const { code } = await owner.me.createPairingCode();
    await Box.connect(box.baseUrl, p).pair(code, 'iPhone');
    await expect(Box.connect(box.baseUrl, p).resume()).resolves.toBeNull();
  });

  it('a revoked device forgets its keys', async () => {
    const { owner, p, first } = await pairedPhone();
    first.lock();
    await owner.me.revokeDevice(first.deviceId);

    await expect(Box.connect(box.baseUrl, p).resume()).rejects.toEqual(new ClientError('revoked'));
    expect(await p.secrets!.get('master')).toBeUndefined();
    expect(await p.secrets!.get('device')).toBeUndefined();
    expect(await p.store.get('device')).toBeUndefined();
    await expect(Box.connect(box.baseUrl, p).resume()).resolves.toBeNull();
  });

  it('pairing again forgets the old master: resume returns null, not an error', async () => {
    const { owner, p, first } = await pairedPhone();
    first.lock();
    const { code } = await owner.me.createPairingCode();
    await Box.connect(box.baseUrl, p).pair(code, 'iPhone again');
    expect(await p.secrets!.get('master')).toBeUndefined();
    await expect(Box.connect(box.baseUrl, p).resume()).resolves.toBeNull();
  });

  it("a master that is not this account's is forgotten: resume returns null", async () => {
    const { p, first } = await pairedPhone();
    first.lock();
    await p.secrets!.set('master', Buffer.from(new Uint8Array(32).fill(9)).toString('base64'));
    await expect(Box.connect(box.baseUrl, p).resume()).resolves.toBeNull();
    expect(await p.secrets!.get('master')).toBeUndefined();
    // The device itself still works with the password.
    await expect(Box.connect(box.baseUrl, p).unlock(PASSWORD)).resolves.toBeTruthy();
  });

  it('a damaged device record reads as not paired', async () => {
    const { p } = await pairedPhone();
    await p.secrets!.set('device', { kind: 'sodium', deviceId: 'x', publicKey: 1, secretKey: {} });
    await expect(Box.connect(box.baseUrl, p).login()).resolves.toBe('not_paired');
    await expect(Box.connect(box.baseUrl, p).resume()).resolves.toBeNull();
  });

  it('forget wipes both', async () => {
    const { p, phone } = await pairedPhone();
    await phone.forget();
    expect(await p.secrets!.get('master')).toBeUndefined();
    expect(await p.secrets!.get('device')).toBeUndefined();
    await expect(Box.connect(box.baseUrl, p).resume()).resolves.toBeNull();
    await expect(Box.connect(box.baseUrl, p).login()).resolves.toBe('not_paired');
  });
});

describe('sodium device keys', () => {
  it('sodium device keys sign logins', async () => {
    const { p, phone } = await pairedPhone();
    // Kept with the secrets (the Keychain), not the ordinary store.
    expect(await p.store.get('device')).toBeUndefined();
    const rec = (await p.secrets!.get('device')) as { kind: string; secretKey: string };
    expect(rec.kind).toBe('sodium');
    expect(Buffer.from(rec.secretKey, 'base64').length).toBe(64);
    await expect(phone.login()).resolves.toBe('ok');
    await expect(Box.connect(box.baseUrl, p).login()).resolves.toBe('ok');
  });
});

describe('phone uploads', () => {
  const still = crypto.getRandomValues(new Uint8Array(3000));
  const motion = crypto.getRandomValues(new Uint8Array(60000));

  it('upload with a live video', async () => {
    const { first: me } = await pairedPhone();
    const r = await me.library.upload(
      file('IMG_0001.HEIC', still, 'image/heic'),
      me.library.roots().photos,
      noMedia,
      { live: file('IMG_0001.MOV', motion, 'video/quicktime') },
    );
    expect(r.kind).toBe('uploaded');
    const item = me.library.snapshot().items.get(r.itemId)!;
    expect(item.blobs.live).toBeDefined();
    expect(item.meta?.mime).toBe('image/heic');
    expect(await me.library.readBlob(item, 'live')).toEqual(motion);
    expect(await me.library.readBlob(item, 'original')).toEqual(still);

    // The video is bound to its role: read as the original, it fails.
    const swapped = { ...item, blobs: { ...item.blobs, original: item.blobs.live! } };
    await expect(me.library.readBlob(swapped, 'original')).rejects.toThrow();
  });

  it('a still the box already has, sent with a video, says the video is missing', async () => {
    const { first: me } = await pairedPhone();
    const roots = me.library.roots().photos;
    await me.library.upload(file('IMG_0003.HEIC', still, 'image/heic'), roots, noMedia);
    const r = await me.library.upload(file('IMG_0003.HEIC', still, 'image/heic'), roots, noMedia, {
      live: file('IMG_0003.MOV', motion, 'video/quicktime'),
    });
    expect(r).toMatchObject({ kind: 'duplicate', missingLive: true });
    // Without a video, a duplicate is just a duplicate.
    const plain = await me.library.upload(
      file('IMG_0003.HEIC', still, 'image/heic'),
      roots,
      noMedia,
    );
    expect(plain).toMatchObject({ kind: 'duplicate' });
    expect('missingLive' in plain).toBe(false);
  });

  it('a Live Photo the box already has whole is a plain duplicate', async () => {
    const { first: me } = await pairedPhone();
    const roots = me.library.roots().photos;
    const send = () =>
      me.library.upload(file('IMG_0004.HEIC', still, 'image/heic'), roots, noMedia, {
        live: file('IMG_0004.MOV', motion, 'video/quicktime'),
      });
    expect((await send()).kind).toBe('uploaded');
    const again = await send();
    expect(again.kind).toBe('duplicate');
    expect('missingLive' in again).toBe(false);
  });

  it('upload as favourite', async () => {
    const { first: me } = await pairedPhone();
    const r = await me.library.upload(
      file('IMG_0002.JPG', still, 'image/jpeg'),
      me.library.roots().photos,
      noMedia,
      { favourite: true },
    );
    expect(me.library.snapshot().items.get(r.itemId)!.meta?.favourite).toBe(true);
  });
});
