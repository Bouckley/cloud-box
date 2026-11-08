import { deletePhoneAssets, listAssets, openAsset, phoneAssetNow, type PhoneAsset } from './assets';

jest.mock('expo-file-system', () => jest.requireActual('../../test/mocks/expoFileSystem'));

// expo-media-library's new API: Query lists metadata in pages; Asset resolves
// files. The fake library is a list of metadata plus per-asset file uris.
jest.mock('expo-media-library', () => {
  class Query {
    private n = 0;
    private skip = 0;
    private filter: string[] = [];
    private order: unknown;
    within(_f: string, v: string[]) {
      this.filter = v;
      return this;
    }
    orderBy(o: unknown) {
      this.order = o;
      return this;
    }
    limit(n: number) {
      this.n = n;
      return this;
    }
    offset(n: number) {
      this.skip = n;
      return this;
    }
    async exeForMetadata() {
      mockLibrary.queries.push({
        filter: this.filter,
        order: this.order,
        limit: this.n,
        offset: this.skip,
      });
      return mockLibrary.items.slice(this.skip, this.skip + this.n);
    }
  }
  class Asset {
    id: string;
    constructor(id: string) {
      this.id = id;
    }
    async getUri(options?: unknown) {
      mockLibrary.uriCalls.push({ id: this.id, options });
      const f = mockLibrary.files[this.id];
      if (!f) throw new Error('no file');
      return f.uri;
    }
    // Throws for an asset that isn't in the library, as PhotoKit does.
    private meta() {
      const m = mockLibrary.items.find((i: { id: string }) => i.id === this.id);
      if (!m) throw new Error('no asset');
      return m;
    }
    async getModificationTime() {
      return this.meta().modificationTime ?? null;
    }
    async getCreationTime() {
      return this.meta().creationTime ?? null;
    }
    async getFilename() {
      return mockLibrary.files[this.id]?.filename ?? 'IMG.HEIC';
    }
    async getLocation() {
      const f = mockLibrary.files[this.id];
      if (f?.locationError) throw new Error('no location access');
      return f?.location ?? null;
    }
    static async delete(assets: Asset[]) {
      if (mockLibrary.declineDelete) throw new Error('User declined');
      mockLibrary.deleted.push(...assets.map((a) => a.id));
    }
    async getLivePhotoVideoUri() {
      const f = mockLibrary.files[this.id];
      if (f?.liveError) throw new Error('live failed');
      return f?.live ?? null;
    }
  }
  return {
    Query,
    Asset,
    AssetField: { CREATION_TIME: 'creationTime', MEDIA_TYPE: 'mediaType' },
    MediaType: { IMAGE: 'image', VIDEO: 'video' },
    MediaSubtype: { LIVE_PHOTO: 'livePhoto' },
    AssetUriVersion: { CURRENT: 'current', ORIGINAL: 'original' },
  };
});

type Meta = {
  id: string;
  mediaType: string;
  creationTime: number | null;
  modificationTime: number | null;
  isFavorite: boolean;
  width: number | null;
  height: number | null;
  duration: number | null;
  mediaSubtypes?: string[];
};
const mockLibrary = {
  items: [] as Meta[],
  queries: [] as { filter: string[]; order: unknown; limit: number; offset: number }[],
  uriCalls: [] as { id: string; options: unknown }[],
  deleted: [] as string[],
  declineDelete: false,
  files: {} as Record<
    string,
    {
      uri: string;
      filename?: string;
      live?: string;
      liveError?: boolean;
      location?: { latitude: number; longitude: number };
      locationError?: boolean;
    }
  >,
};

const fs = jest.requireMock('expo-file-system') as typeof import('../../test/mocks/expoFileSystem');

const TMP = 'file:///app/tmp/';
const LIBRARY = 'file:///var/mobile/Media/DCIM/100APPLE/';

function meta(i: number, over: Partial<Meta> = {}): Meta {
  return {
    id: `A${i}`,
    mediaType: 'image',
    creationTime: 1_700_000_000_000 - i,
    modificationTime: 1_700_000_100_000 - i,
    isFavorite: false,
    width: 4032,
    height: 3024,
    duration: null,
    ...over,
  };
}

const photo = (id: string, over: Partial<PhoneAsset> = {}): PhoneAsset => ({
  id,
  mediaType: 'photo',
  creationTime: 1_700_000_000_000,
  modificationTime: 1_700_000_100_000,
  isFavorite: false,
  isLivePhoto: false,
  width: 4032,
  height: 3024,
  durationMs: null,
  ...over,
});

beforeEach(() => {
  mockLibrary.items = [];
  mockLibrary.queries = [];
  mockLibrary.uriCalls = [];
  mockLibrary.files = {};
  fs.mockFiles.clear();
});

describe('listAssets', () => {
  it('lists photos and videos newest first, 200 at a time', async () => {
    mockLibrary.items = Array.from({ length: 450 }, (_, i) => meta(i));
    mockLibrary.items[1] = meta(1, {
      mediaType: 'video',
      duration: 2.5,
      isFavorite: true,
      mediaSubtypes: [],
    });
    mockLibrary.items[2] = meta(2, { mediaSubtypes: ['livePhoto'] });

    const out: PhoneAsset[] = [];
    for await (const a of listAssets()) out.push(a);

    expect(out).toHaveLength(450);
    expect(mockLibrary.queries.map((q) => [q.offset, q.limit])).toEqual([
      [0, 200],
      [200, 200],
      [400, 200],
    ]);
    expect(mockLibrary.queries[0]).toMatchObject({
      filter: ['image', 'video'],
      order: { key: 'creationTime', ascending: false },
    });
    expect(out[0]).toEqual(photo('A0', { creationTime: 1_700_000_000_000 }));
    expect(out[1]).toMatchObject({ mediaType: 'video', isFavorite: true, durationMs: 2500 });
    expect(out[2]).toMatchObject({ isLivePhoto: true });
  });
});

describe('openAsset', () => {
  it('openAsset downloads iCloud originals: it asks Photos for the file itself', async () => {
    fs.mockFiles.set(`${LIBRARY}IMG_0001.HEIC`, new Uint8Array([1, 2, 3]));
    mockLibrary.files.A1 = { uri: `${LIBRARY}IMG_0001.HEIC`, filename: 'IMG_0001.HEIC' };

    const opened = await openAsset(photo('A1'));
    expect(mockLibrary.uriCalls).toHaveLength(1);
    expect(opened.file).toMatchObject({
      name: 'IMG_0001.HEIC',
      type: 'image/heic',
      size: 3,
      lastModified: 1_700_000_100_000,
    });
    await opened.cleanup();
    // A Photos library file is never deleted.
    expect(fs.mockFiles.has(`${LIBRARY}IMG_0001.HEIC`)).toBe(true);
  });

  it('where it was taken comes from Photos, on the still and its video', async () => {
    fs.mockFiles.set(`${LIBRARY}IMG_0001.HEIC`, new Uint8Array([1]));
    fs.mockFiles.set(`${TMP}live.MOV`, new Uint8Array([2]));
    mockLibrary.files.A1 = {
      uri: `${LIBRARY}IMG_0001.HEIC`,
      filename: 'IMG_0001.HEIC',
      live: `${TMP}live.MOV`,
      location: { latitude: 50.8225, longitude: -0.1372 },
    };
    const opened = await openAsset(photo('A1', { isLivePhoto: true }));
    expect(opened.file.place).toEqual({ lat: 50.8225, lon: -0.1372 });
    await opened.cleanup();
  });

  it('no location, or none allowed: no place, still opened', async () => {
    fs.mockFiles.set(`${LIBRARY}IMG_0001.HEIC`, new Uint8Array([1]));
    mockLibrary.files.A1 = { uri: `${LIBRARY}IMG_0001.HEIC`, filename: 'IMG_0001.HEIC' };
    expect((await openAsset(photo('A1'))).file.place).toBeNull();
    mockLibrary.files.A1 = {
      uri: `${LIBRARY}IMG_0001.HEIC`,
      filename: 'IMG_0001.HEIC',
      locationError: true,
    };
    expect((await openAsset(photo('A1'))).file.place).toBeNull();
  });

  it('an edited photo uses the rendered image', async () => {
    fs.mockFiles.set(`${TMP}render.JPG`, new Uint8Array([9]));
    mockLibrary.files.A1 = { uri: `${TMP}render.JPG`, filename: 'IMG_0001.HEIC' };

    const opened = await openAsset(photo('A1'));
    expect(mockLibrary.uriCalls[0]!.options).toEqual({ version: 'current' });
    // The name keeps the photo's own, with the rendered file's type.
    expect(opened.file).toMatchObject({ name: 'IMG_0001.JPG', type: 'image/jpeg' });
    await opened.cleanup();
    expect(fs.mockFiles.has(`${TMP}render.JPG`)).toBe(false);
  });

  it('a Live Photo returns its paired video', async () => {
    fs.mockFiles.set(`${LIBRARY}IMG_0002.HEIC`, new Uint8Array([1]));
    fs.mockFiles.set(`${TMP}live.mov`, new Uint8Array([4, 5]));
    mockLibrary.files.A2 = {
      uri: `${LIBRARY}IMG_0002.HEIC`,
      filename: 'IMG_0002.HEIC',
      live: `${TMP}live.mov`,
    };

    const opened = await openAsset(photo('A2', { isLivePhoto: true }));
    expect(opened.live).toMatchObject({ name: 'IMG_0002.mov', type: 'video/quicktime', size: 2 });
    await opened.cleanup();
    expect(fs.mockFiles.has(`${TMP}live.mov`)).toBe(false);
  });

  it('cleanup deletes temp files even after an error', async () => {
    fs.mockFiles.set(`${TMP}render.JPG`, new Uint8Array([9]));
    mockLibrary.files.A3 = { uri: `${TMP}render.JPG`, liveError: true };

    await expect(openAsset(photo('A3', { isLivePhoto: true }))).rejects.toThrow('live failed');
    expect(fs.mockFiles.has(`${TMP}render.JPG`)).toBe(false);
  });

  it('slice reads the right byte range', async () => {
    const bytes = Uint8Array.from({ length: 100 }, (_, i) => i);
    fs.mockFiles.set(`${LIBRARY}big.HEIC`, bytes);
    mockLibrary.files.A4 = { uri: `${LIBRARY}big.HEIC` };

    const opened = await openAsset(photo('A4'));
    expect(Array.from(await opened.file.slice(10, 14))).toEqual([10, 11, 12, 13]);
    expect(Array.from(await opened.file.slice(98, 120))).toEqual([98, 99]);
    expect(fs.mockOpenHandles.size).toBe(0);
  });
});

describe('deletePhoneAssets', () => {
  beforeEach(() => {
    mockLibrary.deleted = [];
    mockLibrary.declineDelete = false;
  });

  it('deletePhoneAssets deletes the assets through iOS and says so', async () => {
    await expect(deletePhoneAssets(['A1', 'A2'])).resolves.toBe(true);
    expect(mockLibrary.deleted).toEqual(['A1', 'A2']);
  });

  it('deletePhoneAssets is false when the person declines the iOS prompt', async () => {
    mockLibrary.declineDelete = true;
    await expect(deletePhoneAssets(['A1'])).resolves.toBe(false);
  });
});

describe('phoneAssetNow', () => {
  it('agrees with the listing on when a photo last changed', async () => {
    mockLibrary.items = [meta(1, { modificationTime: 5000 }), meta(2, { modificationTime: null })];
    const listed = new Map<string, number>();
    for await (const a of listAssets()) listed.set(a.id, a.modificationTime);
    for (const id of ['A1', 'A2']) {
      expect(await phoneAssetNow(id)).toEqual({ modificationTime: listed.get(id) });
    }
  });

  it('a photo gone from the phone is null', async () => {
    mockLibrary.items = [];
    expect(await phoneAssetNow('A1')).toBeNull();
  });
});
