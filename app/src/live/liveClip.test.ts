import { photo } from '../../test/photos';
import { clearLiveTemp, LIVE_TEMP, openLiveClip } from './liveClip';

jest.mock('expo-file-system', () => jest.requireActual('../../test/mocks/expoFileSystem'));
const { mockFiles } = jest.requireMock(
  'expo-file-system',
) as typeof import('../../test/mocks/expoFileSystem');

const live = photo('a', '2026-11-01T10:00:00Z', {
  blobs: { original: { id: 'o', size: 3 }, live: { id: 'l', size: 3 } },
});
const inTemp = () => [...mockFiles.keys()].filter((k) => k.startsWith(LIVE_TEMP));

beforeEach(() => mockFiles.clear());

describe('openLiveClip', () => {
  it('decrypts the motion into a temporary file, deleted on release', async () => {
    const readBlob = jest.fn(async () => new Uint8Array([7, 8, 9]));
    const clip = await openLiveClip(live, { readBlob });
    expect(readBlob).toHaveBeenCalledWith(live, 'live');
    expect(clip.uri.startsWith(LIVE_TEMP)).toBe(true);
    expect(clip.uri.endsWith('.mov')).toBe(true);
    expect([...mockFiles.get(clip.uri)!]).toEqual([7, 8, 9]);
    clip.release();
    expect(inTemp()).toEqual([]);
  });

  it('a second hold reads from memory, not the box again', async () => {
    const readBlob = jest.fn(async () => new Uint8Array([1]));
    const again = { ...live, id: 'd' };
    const library = { readBlob };
    (await openLiveClip(again, library)).release();
    (await openLiveClip(again, library)).release();
    expect(readBlob).toHaveBeenCalledTimes(1);
  });

  it('kept clips belong to their library: another library (locked, re-paired) reads again', async () => {
    const one = { readBlob: jest.fn(async () => new Uint8Array([1])) };
    const two = { readBlob: jest.fn(async () => new Uint8Array([2])) };
    const item = { ...live, id: 'e' };
    (await openLiveClip(item, one)).release();
    const clip = await openLiveClip(item, two);
    expect(two.readBlob).toHaveBeenCalledTimes(1);
    expect([...mockFiles.get(clip.uri)!]).toEqual([2]);
    clip.release();
  });

  it('a read that fails writes nothing', async () => {
    const other = { ...live, id: 'b' };
    await expect(
      openLiveClip(other, { readBlob: async () => Promise.reject(new Error('offline')) }),
    ).rejects.toThrow('offline');
    expect(inTemp()).toEqual([]);
  });
});

describe('clearLiveTemp', () => {
  it('clears clips left by a viewer that closed mid-play', async () => {
    const clip = await openLiveClip(
      { ...live, id: 'c' },
      { readBlob: async () => new Uint8Array([1]) },
    );
    expect(inTemp()).toHaveLength(1);
    clearLiveTemp();
    expect(inTemp()).toEqual([]);
    expect(() => clip.release()).not.toThrow();
  });
});
