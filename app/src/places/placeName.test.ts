import { placeName, placeText, resetPlaceNames } from './placeName';

const mockGeocode = jest.fn();
jest.mock('expo-location', () => ({
  reverseGeocodeAsync: (l: unknown) => mockGeocode(l),
}));

const BRIGHTON = { lat: 50.8225, lon: -0.1372 };

beforeEach(() => {
  mockGeocode.mockReset();
  resetPlaceNames();
});

describe('placeText', () => {
  it('town and country', () => {
    expect(placeText({ city: 'Brighton', country: 'United Kingdom' })).toBe(
      'Brighton, United Kingdom',
    );
  });

  it('no town: the area, else the region; no country: the town alone', () => {
    expect(placeText({ city: null, subregion: 'Snowdonia', country: 'United Kingdom' })).toBe(
      'Snowdonia, United Kingdom',
    );
    expect(placeText({ city: null, region: 'Wales', country: 'United Kingdom' })).toBe(
      'Wales, United Kingdom',
    );
    expect(placeText({ city: 'Brighton', country: null })).toBe('Brighton');
    expect(placeText({ country: 'France' })).toBe('France');
    expect(placeText({})).toBeNull();
  });
});

describe('placeName', () => {
  it('asks Apple once per place, then remembers (in memory only)', async () => {
    mockGeocode.mockResolvedValue([{ city: 'Brighton', country: 'United Kingdom' }]);
    expect(await placeName(BRIGHTON)).toBe('Brighton, United Kingdom');
    // A few metres away is the same place.
    expect(await placeName({ lat: 50.82249, lon: -0.13721 })).toBe('Brighton, United Kingdom');
    expect(mockGeocode).toHaveBeenCalledTimes(1);
    expect(mockGeocode).toHaveBeenCalledWith({ latitude: 50.8225, longitude: -0.1372 });
  });

  it('one lookup at a time (Apple limits how fast they can come)', async () => {
    let running = 0;
    let most = 0;
    mockGeocode.mockImplementation(async () => {
      most = Math.max(most, ++running);
      await new Promise((r) => setTimeout(r, 5));
      running--;
      return [{ city: 'X', country: 'Y' }];
    });
    await Promise.all([placeName({ lat: 1, lon: 1 }), placeName({ lat: 2, lon: 2 })]);
    expect(most).toBe(1);
  });

  it('a failed lookup is null, and is tried again later', async () => {
    mockGeocode.mockRejectedValueOnce(new Error('offline'));
    expect(await placeName(BRIGHTON)).toBeNull();
    mockGeocode.mockResolvedValueOnce([{ city: 'Brighton', country: 'United Kingdom' }]);
    expect(await placeName(BRIGHTON)).toBe('Brighton, United Kingdom');
  });

  it('nowhere Apple can name: null, remembered', async () => {
    mockGeocode.mockResolvedValue([]);
    expect(await placeName({ lat: 0, lon: -30 })).toBeNull();
    expect(await placeName({ lat: 0, lon: -30 })).toBeNull();
    expect(mockGeocode).toHaveBeenCalledTimes(1);
  });

  it('a lookup that hangs gives up, and the next one still runs', async () => {
    jest.useFakeTimers();
    try {
      mockGeocode.mockImplementationOnce(() => new Promise(() => {}));
      mockGeocode.mockResolvedValueOnce([{ city: 'Paris', country: 'France' }]);
      const hung = placeName({ lat: 5, lon: 5 });
      const next = placeName({ lat: 48.85, lon: 2.35 });
      await jest.advanceTimersByTimeAsync(10_000);
      expect(await hung).toBeNull();
      expect(await next).toBe('Paris, France');
    } finally {
      jest.useRealTimers();
    }
  });

  it('a lookup no longer wanted (swiped past) is skipped', async () => {
    mockGeocode.mockResolvedValue([{ city: 'X', country: 'Y' }]);
    expect(await placeName({ lat: 7, lon: 7 }, () => false)).toBeNull();
    expect(mockGeocode).not.toHaveBeenCalled();
  });
});
