import { addToPhotos, clearSaveTemp, SAVE_TEMP } from './addToPhotos';

jest.mock('expo-file-system', () => jest.requireActual('../../test/mocks/expoFileSystem'));
const { mockFiles } = jest.requireMock(
  'expo-file-system',
) as typeof import('../../test/mocks/expoFileSystem');

const mockCreate = jest.fn();
jest.mock('expo-media-library', () => ({ Asset: { create: (uri: string) => mockCreate(uri) } }));

beforeEach(() => {
  mockFiles.clear();
  mockCreate.mockReset();
});

const inTemp = () => [...mockFiles.keys()].filter((k) => k.startsWith(SAVE_TEMP));

describe('addToPhotos', () => {
  it('hands Photos a file under its own name, then deletes it', async () => {
    let seen: { uri: string; body: number[] } | null = null;
    mockCreate.mockImplementation(async (uri: string) => {
      seen = { uri, body: [...mockFiles.get(uri)!] };
    });
    await addToPhotos('IMG_1.HEIC', new Uint8Array([1, 2, 3]));
    expect(seen!.uri.startsWith(SAVE_TEMP)).toBe(true);
    expect(seen!.uri.endsWith('/IMG_1.HEIC')).toBe(true);
    expect(seen!.body).toEqual([1, 2, 3]);
    expect(inTemp()).toEqual([]);
  });

  it('deletes the file when Photos refuses, and says so', async () => {
    mockCreate.mockRejectedValue(new Error('no access'));
    await expect(addToPhotos('a.jpg', new Uint8Array([1]))).rejects.toThrow('no access');
    expect(inTemp()).toEqual([]);
  });

  it('two saves with the same name never meet', async () => {
    const uris: string[] = [];
    mockCreate.mockImplementation(async (uri: string) => uris.push(uri));
    await addToPhotos('a.jpg', new Uint8Array([1]));
    await addToPhotos('a.jpg', new Uint8Array([2]));
    expect(new Set(uris).size).toBe(2);
  });

  it('a name with a path in it stays inside the temp folder', async () => {
    const uris: string[] = [];
    mockCreate.mockImplementation(async (uri: string) => uris.push(uri));
    await addToPhotos('../../evil.jpg', new Uint8Array([1]));
    expect(uris[0]!.startsWith(SAVE_TEMP)).toBe(true);
    expect(uris[0]!).not.toContain('..');
  });
});

describe('clearSaveTemp', () => {
  it('removes anything left from a save cut short, and nothing else', async () => {
    mockFiles.set(`${SAVE_TEMP}1-0/IMG_1.HEIC`, new Uint8Array([1]));
    mockFiles.set('file:///app/Library/Caches/other.bin', new Uint8Array([2]));
    clearSaveTemp();
    expect([...mockFiles.keys()]).toEqual(['file:///app/Library/Caches/other.bin']);
  });

  it('nothing there is fine', () => {
    expect(() => clearSaveTemp()).not.toThrow();
  });
});
