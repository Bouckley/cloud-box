import { describe, expect, it, vi } from 'vitest';
import { fileSource, webMedia } from './media.ts';

// The camera's EXIF, as exifr reads it: a date and a GPS fix.
const mockGps = vi.fn(async (): Promise<unknown> => ({ latitude: 50.8225, longitude: -0.1372 }));
vi.mock('exifr', () => ({
  default: {
    parse: async () => ({ DateTimeOriginal: new Date('2026-10-01T10:30:00Z') }),
    gps: () => mockGps(),
  },
}));

// Not a decodable image, so describe stops after reading EXIF.
const photo = () =>
  fileSource(new File([new Uint8Array([0xff, 0xd8, 0xff, 0])], 'IMG.jpg', { type: 'image/jpeg' }));

describe('webMedia place', () => {
  it('reads where it was taken from EXIF GPS', async () => {
    const info = await webMedia.describe(photo());
    expect(info.place).toEqual({ lat: 50.8225, lon: -0.1372 });
    expect(info.takenAt).toEqual(new Date('2026-10-01T10:30:00Z'));
  });

  it('no GPS, a broken fix, or a failing reader: no place', async () => {
    for (const r of [
      undefined,
      { latitude: Number.NaN, longitude: 0 },
      { latitude: 99, longitude: 0 },
    ]) {
      mockGps.mockResolvedValueOnce(r);
      expect((await webMedia.describe(photo())).place).toBeNull();
    }
    mockGps.mockRejectedValueOnce(new Error('bad exif'));
    expect((await webMedia.describe(photo())).place).toBeNull();
  });
});
