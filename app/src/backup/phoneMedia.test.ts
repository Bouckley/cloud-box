import { phoneMedia, type PhoneSourceFile } from './phoneMedia';

jest.mock('expo-file-system', () => jest.requireActual('../../test/mocks/expoFileSystem'));

// The image manipulator: records each resize and save, and writes the
// "JPEG" it saves into the fake file system (cache, as the real one does).
jest.mock('expo-image-manipulator', () => {
  const files = () => jest.requireMock('expo-file-system').mockFiles as Map<string, Uint8Array>;
  return {
    SaveFormat: { JPEG: 'jpeg', PNG: 'png' },
    ImageManipulator: {
      manipulate(source: string) {
        const ctx = {
          size: undefined as { width?: number; height?: number } | undefined,
          resize(s: { width?: number; height?: number }) {
            ctx.size = s;
            return ctx;
          },
          async renderAsync() {
            return {
              async saveAsync(options: unknown) {
                const n = mockCalls.filter((c) => 'resize' in c).length;
                mockCalls.push({ source, resize: ctx.size, options });
                const uri = `file:///app/Library/Caches/ImageManipulator/${n}.jpg`;
                files().set(uri, new Uint8Array([0xff, 0xd8, n]));
                return { uri, width: 0, height: 0 };
              },
            };
          },
        };
        return ctx;
      },
    },
  };
});

jest.mock('expo-video-thumbnails', () => ({
  getThumbnailAsync: jest.fn(async (uri: string, options: unknown) => {
    mockCalls.push({ source: uri, frame: options });
    const files = jest.requireMock('expo-file-system').mockFiles as Map<string, Uint8Array>;
    files.set('file:///app/Library/Caches/VideoThumbnails/f.jpg', new Uint8Array([1]));
    return { uri: 'file:///app/Library/Caches/VideoThumbnails/f.jpg', width: 1920, height: 1080 };
  }),
}));

const mockCalls: Record<string, unknown>[] = [];
const fs = jest.requireMock('expo-file-system') as typeof import('../../test/mocks/expoFileSystem');

function file(over: Partial<PhoneSourceFile> = {}): PhoneSourceFile {
  return {
    name: 'IMG_0001.HEIC',
    type: 'image/heic',
    size: 3,
    lastModified: 1_700_000_100_000,
    slice: async () => new Uint8Array(),
    uri: 'file:///var/mobile/Media/DCIM/100APPLE/IMG_0001.HEIC',
    mediaType: 'photo',
    takenAt: 1_700_000_000_000,
    width: 4032,
    height: 3024,
    durationMs: null,
    ...over,
  };
}

beforeEach(() => {
  mockCalls.length = 0;
  fs.mockFiles.clear();
});

describe('phoneMedia', () => {
  it('phoneMedia makes 320 and 2048 JPEGs', async () => {
    const info = await phoneMedia.describe(file());
    expect(mockCalls).toEqual([
      expect.objectContaining({
        resize: { width: 320 },
        options: { compress: 0.85, format: 'jpeg' },
      }),
      expect.objectContaining({
        resize: { width: 2048 },
        options: { compress: 0.85, format: 'jpeg' },
      }),
    ]);
    expect(info).toEqual({
      place: null,
      takenAt: new Date(1_700_000_000_000),
      width: 4032,
      height: 3024,
      durationMs: null,
      thumb: { bytes: new Uint8Array([0xff, 0xd8, 0]), mime: 'image/jpeg' },
      preview: { bytes: new Uint8Array([0xff, 0xd8, 1]), mime: 'image/jpeg' },
    });
    // Thumbnails stay in memory: the JPEGs written on the way are gone.
    expect(fs.mockFiles.size).toBe(0);
  });

  it('a portrait photo is sized by its height, and a small one is never enlarged', async () => {
    await phoneMedia.describe(file({ width: 3024, height: 4032 }));
    await phoneMedia.describe(file({ width: 300, height: 200 }));
    expect(mockCalls.map((c) => c.resize)).toEqual([
      { height: 320 },
      { height: 2048 },
      { width: 300 },
      { width: 300 },
    ]);
  });

  it("a video's thumbnails come from its frame at 0.5 s", async () => {
    const info = await phoneMedia.describe(
      file({
        name: 'IMG_0003.MOV',
        type: 'video/quicktime',
        uri: 'file:///app/tmp/v.mov',
        mediaType: 'video',
        width: 1920,
        height: 1080,
        durationMs: 2500,
      }),
    );
    expect(mockCalls[0]).toMatchObject({ source: 'file:///app/tmp/v.mov', frame: { time: 500 } });
    expect(mockCalls.slice(1).map((c) => [c.source, c.resize])).toEqual([
      ['file:///app/Library/Caches/VideoThumbnails/f.jpg', { width: 320 }],
      ['file:///app/Library/Caches/VideoThumbnails/f.jpg', { width: 1920 }],
    ]);
    expect(info).toMatchObject({ durationMs: 2500, width: 1920, height: 1080 });
    expect(fs.mockFiles.size).toBe(0);
  });

  it('passes on where it was taken', async () => {
    const info = await phoneMedia.describe(file({ place: { lat: 50.8, lon: -0.1 } }));
    expect(info.place).toEqual({ lat: 50.8, lon: -0.1 });
    expect((await phoneMedia.describe(file())).place).toBeNull();
  });

  it('no date: takenAt is null', async () => {
    expect((await phoneMedia.describe(file({ takenAt: null }))).takenAt).toBeNull();
  });
});
