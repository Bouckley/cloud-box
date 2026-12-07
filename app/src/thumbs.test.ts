import type { ItemView } from '@cloudbox/core';
import { photo } from '../test/photos';
import { createThumbs, type ThumbSource } from './thumbs';

// Any use of the file system while thumbnails load would put decrypted
// pixels on disk (Global Constraints, S4): every export throws.
jest.mock('expo-file-system', () => {
  const fail = () => {
    throw new Error('thumbnails must never touch the file system');
  };
  return {
    File: jest.fn(fail),
    Directory: jest.fn(fail),
    Paths: new Proxy({}, { get: fail }),
    writeAsStringAsync: jest.fn(fail),
  };
});
const fs = jest.requireMock('expo-file-system');

const withThumb = (id: string, over: Partial<ItemView> = {}) =>
  photo(id, '2026-11-01T10:00:00Z', { blobs: { thumb: { id: `t-${id}`, size: 3 } }, ...over });

function source(): ThumbSource & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    async readBlob(item) {
      calls.push(item.id);
      return new Uint8Array([0xff, 0xd8, 0xff]);
    },
  };
}

describe('thumbs', () => {
  it('thumbs are never written to disk: they come back as in-memory data URIs', async () => {
    const t = createThumbs(source());
    expect(await t.get(withThumb('a'))).toBe('data:image/webp;base64,/9j/');
    expect(fs.File).not.toHaveBeenCalled();
    expect(fs.writeAsStringAsync).not.toHaveBeenCalled();
  });

  it('loads each thumbnail once, even when asked twice at the same time', async () => {
    const s = source();
    const t = createThumbs(s);
    const item = withThumb('a');
    await Promise.all([t.get(item), t.get(item)]);
    await t.get(item);
    expect(s.calls).toEqual(['a']);
    expect(t.peek('a')).toMatch(/^data:/);
  });

  it('keeps at most 300, dropping the least recently used', async () => {
    const s = source();
    const t = createThumbs(s);
    for (let i = 0; i < 301; i++) await t.get(withThumb(`p${i}`));
    expect(t.size()).toBe(300);
    expect(t.peek('p0')).toBeUndefined();
    expect(t.peek('p300')).toBeDefined();
  });

  it('no thumbnail, or one that fails: null, and asked again later', async () => {
    const s = source();
    const t = createThumbs({
      async readBlob(item) {
        s.calls.push(item.id);
        throw new Error('offline');
      },
    });
    expect(await t.get(photo('none', null))).toBeNull();
    expect(await t.get(withThumb('bad'))).toBeNull();
    expect(await t.get(withThumb('bad'))).toBeNull();
    expect(s.calls).toEqual(['bad', 'bad']);
  });
});
