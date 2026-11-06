// The phone's needs from core (ADR 0011): libsodium device keys, keys
// remembered in the Keychain so the app opens straight in, forgetting them
// when the box revokes the phone, and Live Photo / favourite uploads.
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ready } from '@cloudbox/crypto';
import { startBoxd, type RunningBox } from '@cloudbox/testbox';
import { Box, ClientError, noMedia, type Platform, type SourceFile } from '../src/index.ts';
import { memoryStore, nodePlatform } from '../src/testing.ts';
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

/** A phone: libsodium device keys and a Keychain-like secrets store. */
function phonePlatform(): Platform {
  return nodePlatform(box.fetch, { deviceKeys: 'sodium', secrets: memoryStore() });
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
    const rec = (await p.secrets!.get('device')) as { kind: string; secretKey: Uint8Array };
    expect(rec.kind).toBe('sodium');
    expect(rec.secretKey).toBeInstanceOf(Uint8Array);
    expect(rec.secretKey.length).toBe(64);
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
