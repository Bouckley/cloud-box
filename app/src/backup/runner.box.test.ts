// The runner over core against a real boxd (Vitest, like core's own box
// tests): an interrupted pass resumes without making a second item, because
// core's dedupe lookup finds what the box already has.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ready } from '@cloudbox/crypto';
import { Box, noMedia, type Unlocked } from '@cloudbox/core';
import { nodePlatform } from '@cloudbox/core/testing';
import { startBoxd, type RunningBox } from '@cloudbox/testbox';
import type { OpenedAsset, PhoneAsset } from './assets';
import { BackupIndex } from './index';
import { BackupRunner } from './runner';

vi.mock('expo-sqlite', () => import('../../test/mocks/expoSqlite'));

const FAST_KDF = { opsLimit: 2, memLimitBytes: 67108864 };

let box: RunningBox;
let me: Unlocked;
beforeAll(ready);
beforeEach(async () => {
  const { mockResetDatabases } = await import('../../test/mocks/expoSqlite');
  mockResetDatabases();
  box = await startBoxd();
  await box.pressButton();
  const prepared = await Box.connect(box.baseUrl, nodePlatform(box.fetch)).prepareSetup({
    password: 'correct horse battery staple',
    kdf: FAST_KDF,
  });
  me = await prepared.commit('Laptop');
});
afterEach(async () => {
  await box?.stop();
});

const asset = (id: string): PhoneAsset => ({
  id,
  mediaType: 'photo',
  creationTime: 1_700_000_000_000,
  modificationTime: 1_700_000_100_000,
  isFavorite: false,
  isLivePhoto: false,
  width: 4,
  height: 3,
  durationMs: null,
});

describe('BackupRunner against a box', () => {
  it('an interrupted pass resumes without a second item', async () => {
    const bytes = new Map(
      ['A1', 'A2', 'A3'].map((id) => [id, crypto.getRandomValues(new Uint8Array(4096))]),
    );
    let ac = new AbortController();
    let interrupt = true;
    const opened: string[] = [];
    const open = async (a: PhoneAsset): Promise<OpenedAsset> => {
      opened.push(a.id);
      const b = bytes.get(a.id)!;
      return {
        file: {
          name: `${a.id}.jpg`,
          type: 'image/jpeg',
          size: b.length,
          lastModified: a.modificationTime,
          uri: `file:///lib/${a.id}.jpg`,
          mediaType: 'photo',
          takenAt: a.creationTime,
          width: 4,
          height: 3,
          durationMs: null,
          async slice(s, e) {
            // The app is backgrounded while the second photo is being read.
            if (a.id === 'A2' && interrupt) {
              interrupt = false;
              ac.abort();
            }
            return b.slice(s, e);
          },
        },
        cleanup: async () => {},
      };
    };
    const runner = new BackupRunner({
      library: me.library,
      index: await BackupIndex.open(),
      assets: async function* () {
        yield* ['A1', 'A2', 'A3'].map(asset);
      },
      open,
      media: noMedia,
      onWifi: async () => true,
      boxAnswers: async () => true,
      forget: async () => {},
    });

    expect(await runner.run({ signal: ac.signal })).toMatchObject({
      uploaded: 1,
      failed: 0,
      stoppedEarly: true,
    });

    ac = new AbortController();
    expect(await runner.run({ signal: ac.signal })).toMatchObject({
      uploaded: 2,
      skipped: 1,
      failed: 0,
      stoppedEarly: false,
    });
    // Opened again for the interrupted photo only (and the one never reached).
    expect(opened).toEqual(['A1', 'A2', 'A2', 'A3']);

    await me.library.sync();
    expect(me.library.snapshot().items.size).toBe(3);
    expect(runner.state()).toMatchObject({ total: 3, done: 3 });
  });
});
