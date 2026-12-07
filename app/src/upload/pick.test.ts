import { exifDate, exifPlace, pickPhotos, PickerMissing } from './pick';

// Whether this app build has the picker's native module.
let mockHasPicker = true;
jest.mock('expo', () => ({
  requireOptionalNativeModule: (name: string) =>
    name === 'ExponentImagePicker' && mockHasPicker ? {} : null,
}));

jest.mock('expo-file-system', () => jest.requireActual('../../test/mocks/expoFileSystem'));
const { mockFiles, CONTAINER } = jest.requireMock('expo-file-system');

let mockResult: unknown = { canceled: true, assets: null };
// Files the fake picker writes while it is open, as the real one does.
let mockWrites: [string, number][] = [];
const mockLaunch = jest.fn<Promise<unknown>, [unknown]>(async () => {
  for (const [uri, n] of mockWrites) mockFiles.set(uri, new Uint8Array(n));
  mockWrites = [];
  return mockResult;
});
jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: (o: unknown) => mockLaunch(o),
  UIImagePickerPreferredAssetRepresentationMode: { Current: 'current' },
}));

const mockCreated = new Map<string, number>();
const mockLocations = new Map<string, { latitude: number; longitude: number }>();
jest.mock('expo-media-library', () => ({
  Asset: class {
    mockId: string;
    constructor(id: string) {
      this.mockId = id;
    }
    async getCreationTime() {
      const t = mockCreated.get(this.mockId);
      if (t === undefined) throw new Error('not allowed');
      return t;
    }
    async getLocation() {
      if (!mockCreated.has(this.mockId)) throw new Error('not allowed');
      return mockLocations.get(this.mockId) ?? null;
    }
  },
}));

const PICKED = `${CONTAINER}Library/Caches/ImagePicker/`;
const put = (uri: string, n = 5) => mockFiles.set(uri, new Uint8Array(n));
const pickerWrites = (uri: string, n = 5) => mockWrites.push([uri, n]);

beforeEach(() => {
  mockFiles.clear();
  mockCreated.clear();
  mockLocations.clear();
  mockLaunch.mockClear();
  mockWrites = [];
});

describe('exifPlace', () => {
  it('reads GPS, south and west negative', () => {
    expect(
      exifPlace({
        GPSLatitude: 50.8225,
        GPSLatitudeRef: 'N',
        GPSLongitude: 0.1372,
        GPSLongitudeRef: 'W',
      }),
    ).toEqual({ lat: 50.8225, lon: -0.1372 });
    expect(
      exifPlace({
        GPSLatitude: 33.86,
        GPSLatitudeRef: 'S',
        GPSLongitude: 151.21,
        GPSLongitudeRef: 'E',
      }),
    ).toEqual({ lat: -33.86, lon: 151.21 });
  });

  it('no GPS, or broken GPS: null', () => {
    expect(exifPlace(null)).toBeNull();
    expect(exifPlace({ GPSLatitude: 50 })).toBeNull();
    expect(exifPlace({ GPSLatitude: 'x', GPSLongitude: 1 })).toBeNull();
    expect(exifPlace({ GPSLatitude: 95, GPSLongitude: 1 })).toBeNull();
  });
});

describe('exifDate', () => {
  it('reads the camera’s date, with its offset when given', () => {
    expect(
      exifDate({ DateTimeOriginal: '2026:10:01 10:30:00', OffsetTimeOriginal: '+01:00' }),
    ).toBe(Date.UTC(2026, 9, 1, 9, 30));
    expect(exifDate({ DateTimeOriginal: '2026:10:01 10:30:00' })).toBe(
      new Date(2026, 9, 1, 10, 30).getTime(),
    );
  });

  it('no date, or a broken one: null', () => {
    expect(exifDate(null)).toBeNull();
    expect(exifDate({ DateTimeOriginal: 'yesterday' })).toBeNull();
  });
});

describe('pickPhotos', () => {
  it('opens the iOS picker for photos, videos and Live Photos, many at once', async () => {
    await pickPhotos();
    expect(mockLaunch).toHaveBeenCalledWith(
      expect.objectContaining({
        mediaTypes: ['images', 'videos', 'livePhotos'],
        allowsMultipleSelection: true,
        selectionLimit: 0,
        preferredAssetRepresentationMode: 'current',
        shouldDownloadFromNetwork: true,
      }),
    );
  });

  it('cancelled: null', async () => {
    mockResult = { canceled: true, assets: null };
    expect(await pickPhotos()).toBeNull();
  });

  it('a photo, a video and a Live Photo, ready to upload', async () => {
    pickerWrites(`${PICKED}a.heic`, 7);
    pickerWrites(`${PICKED}b.mov`, 9);
    pickerWrites(`${PICKED}c.heic`);
    pickerWrites(`${PICKED}c.mov`);
    mockCreated.set('id-b', 1_700_000_000_000);
    mockLocations.set('id-b', { latitude: 48.8584, longitude: 2.2945 });
    mockResult = {
      canceled: false,
      assets: [
        {
          uri: `${PICKED}a.heic`,
          fileName: 'IMG_0001.HEIC',
          mimeType: 'image/heic',
          type: 'image',
          width: 4032,
          height: 3024,
          assetId: 'id-a',
          exif: {
            DateTimeOriginal: '2026:10:01 10:30:00',
            OffsetTimeOriginal: '+00:00',
            GPSLatitude: 50.8225,
            GPSLatitudeRef: 'N',
            GPSLongitude: 0.1372,
            GPSLongitudeRef: 'W',
          },
        },
        {
          uri: `${PICKED}b.mov`,
          fileName: 'IMG_0002.MOV',
          mimeType: 'video/quicktime',
          type: 'video',
          width: 1920,
          height: 1080,
          duration: 4200,
          assetId: 'id-b',
        },
        {
          uri: `${PICKED}c.heic`,
          fileName: null,
          mimeType: 'image/heic',
          type: 'livePhoto',
          width: 4032,
          height: 3024,
          assetId: null,
          pairedVideoAsset: {
            uri: `${PICKED}c.mov`,
            mimeType: 'video/quicktime',
            type: 'pairedVideo',
          },
        },
      ],
    };
    const { files: got, unreadable } = (await pickPhotos())!;
    expect(unreadable).toBe(0);
    expect(got).toHaveLength(3);
    expect(got[0]!.file).toMatchObject({
      name: 'IMG_0001.HEIC',
      type: 'image/heic',
      size: 7,
      mediaType: 'photo',
      width: 4032,
      height: 3024,
      takenAt: Date.UTC(2026, 9, 1, 10, 30),
    });
    expect(await got[0]!.file.slice(0, 3)).toHaveLength(3);
    // A video's date comes from Photos (it has no EXIF).
    expect(got[1]!.file).toMatchObject({
      name: 'IMG_0002.MOV',
      mediaType: 'video',
      durationMs: 4200,
      takenAt: 1_700_000_000_000,
    });
    expect(got[2]!.file).toMatchObject({ name: 'c.heic', mediaType: 'photo', takenAt: null });
    // Where: Photos' own place when the app may read it, else the camera's GPS.
    expect(got[0]!.file.place).toEqual({ lat: 50.8225, lon: -0.1372 });
    expect(got[1]!.file.place).toEqual({ lat: 48.8584, lon: 2.2945 });
    expect(got[2]!.file.place).toBeNull();
    expect(got[2]!.live).toMatchObject({
      name: 'c.mov',
      type: 'video/quicktime',
      mediaType: 'video',
    });
  });

  it('cleanup deletes the picker’s copies, never a file outside the app', async () => {
    pickerWrites(`${PICKED}c.heic`);
    pickerWrites(`${PICKED}c.mov`);
    put('file:///photos/elsewhere.jpg');
    mockResult = {
      canceled: false,
      assets: [
        {
          uri: `${PICKED}c.heic`,
          type: 'livePhoto',
          width: 1,
          height: 1,
          pairedVideoAsset: { uri: `${PICKED}c.mov`, type: 'pairedVideo' },
        },
        { uri: 'file:///photos/elsewhere.jpg', type: 'image', width: 1, height: 1 },
      ],
    };
    const { files: got } = (await pickPhotos())!;
    for (const g of got) await g.cleanup();
    expect([...mockFiles.keys()]).toEqual(['file:///photos/elsewhere.jpg']);
  });

  it('one that can’t be read is counted, the rest go on', async () => {
    pickerWrites(`${PICKED}a.jpg`);
    mockResult = {
      canceled: false,
      assets: [
        { uri: `${PICKED}gone.jpg`, type: 'image', width: 1, height: 1 },
        { uri: `${PICKED}a.jpg`, type: 'image', width: 1, height: 1 },
      ],
    };
    const r = (await pickPhotos())!;
    expect(r.unreadable).toBe(1);
    expect(r.files.map((f) => f.file.name)).toEqual(['a.jpg']);
  });

  it('leftovers from an earlier pick are cleared, but not while one is still uploading', async () => {
    put(`${PICKED}left-over.jpg`);
    mockResult = {
      canceled: false,
      assets: [{ uri: `${PICKED}fresh.jpg`, type: 'image', width: 1, height: 1 }],
    };
    // The picker writes its copy while open, after leftovers are cleared.
    mockLaunch.mockImplementationOnce(async () => {
      put(`${PICKED}fresh.jpg`);
      return mockResult;
    });
    const first = (await pickPhotos())!;
    expect(mockFiles.has(`${PICKED}left-over.jpg`)).toBe(false);
    expect(mockFiles.has(`${PICKED}fresh.jpg`)).toBe(true);
    // fresh.jpg is still waiting to upload: a second pick leaves it alone.
    mockResult = { canceled: true, assets: null };
    await pickPhotos();
    expect(mockFiles.has(`${PICKED}fresh.jpg`)).toBe(true);
    await first.files[0]!.cleanup();
    expect(mockFiles.has(`${PICKED}fresh.jpg`)).toBe(false);
  });
});

describe('an app build without the picker module', () => {
  afterEach(() => {
    mockHasPicker = true;
    jest.dontMock('expo-image-picker');
    jest.resetModules();
  });

  it('still loads, never touches the picker, and says the app needs updating', async () => {
    // Loading the picker on a build without it shows a red error in dev
    // (Metro reports a module that throws while loading), so it mustn't load.
    jest.resetModules();
    const loaded = jest.fn();
    jest.doMock('expo-image-picker', () => {
      loaded();
      throw new Error("Cannot find native module 'ExponentImagePicker'");
    });
    mockHasPicker = false;
    let mod: typeof import('./pick') | undefined;
    expect(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- fresh load under doMock
      mod = require('./pick');
    }).not.toThrow();
    await expect(mod!.pickPhotos()).rejects.toBeInstanceOf(mod!.PickerMissing);
    expect(loaded).not.toHaveBeenCalled();
  });

  it('PickerMissing is an Error', () => {
    expect(new PickerMissing()).toBeInstanceOf(Error);
  });
});
