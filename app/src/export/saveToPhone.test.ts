import type { ItemView, Library } from '@cloudbox/core';
import { photo } from '../../test/photos';
import { MAX_ON_PHONE, saveToPhone } from './saveToPhone';

type BlobRole = Parameters<Library['readBlob']>[1];

const text = (b: Uint8Array) => new TextDecoder().decode(b);

function fakes(failRead: string[] = [], failSave: string[] = []) {
  const saved: { name: string; body: string }[] = [];
  const read: [string, BlobRole][] = [];
  return {
    saved,
    read,
    d: {
      library: {
        async readBlob(item: ItemView, role: BlobRole) {
          read.push([item.id, role]);
          if (failRead.includes(item.id)) throw new Error('read failed');
          return new TextEncoder().encode(`${item.id}/${role}`);
        },
      },
      async addToPhotos(name: string, bytes: Uint8Array) {
        if (failSave.includes(name)) throw new Error('photos said no');
        saved.push({ name, body: text(bytes) });
      },
    },
  };
}

const item = (id: string, name: string, over: Partial<ItemView> = {}) =>
  photo(
    id,
    '2026-01-01T10:00:00Z',
    { blobs: { original: { id: `b-${id}`, size: 10 } }, ...over },
    { name, mime: 'image/jpeg' },
  );

describe('saveToPhone', () => {
  it("adds each original to the iPhone's Photos under its own name", async () => {
    const f = fakes();
    const r = await saveToPhone([item('a', 'IMG_1.HEIC'), item('b', 'IMG_2.jpg')], f.d);
    expect(r).toEqual({ saved: 2, failed: 0, tooBig: 0 });
    expect(f.saved).toEqual([
      { name: 'IMG_1.HEIC', body: 'a/original' },
      { name: 'IMG_2.jpg', body: 'b/original' },
    ]);
  });

  it('a Live Photo saves its still (the motion stays on the box)', async () => {
    const f = fakes();
    const live = item('a', 'IMG_1.HEIC', {
      blobs: { original: { id: 'o', size: 10 }, live: { id: 'l', size: 20 } },
    });
    await saveToPhone([live], f.d);
    expect(f.read).toEqual([['a', 'original']]);
    expect(f.saved.map((s) => s.name)).toEqual(['IMG_1.HEIC']);
  });

  it('too big to hold in memory is skipped and counted', async () => {
    const f = fakes();
    const big = item('v', 'v.mov', { blobs: { original: { id: 'o', size: MAX_ON_PHONE + 1 } } });
    expect(await saveToPhone([big], f.d)).toEqual({ saved: 0, failed: 0, tooBig: 1 });
    expect(f.read).toEqual([]);
  });

  it('one failing (unreadable, read or Photos) does not stop the rest', async () => {
    const f = fakes(['b'], ['c.jpg']);
    const r = await saveToPhone(
      [
        item('x', 'x.jpg', { meta: null }),
        item('b', 'b.jpg'),
        item('c', 'c.jpg'),
        item('d', 'd.jpg'),
      ],
      f.d,
    );
    expect(r).toEqual({ saved: 1, failed: 3, tooBig: 0 });
    expect(f.saved.map((s) => s.name)).toEqual(['d.jpg']);
  });

  it('progress counts up', async () => {
    const seen: [number, number][] = [];
    await saveToPhone([item('a', 'a.jpg'), item('b', 'b.jpg')], fakes().d, (i, n) =>
      seen.push([i, n]),
    );
    expect(seen).toEqual([
      [0, 2],
      [1, 2],
      [2, 2],
    ]);
  });
});
