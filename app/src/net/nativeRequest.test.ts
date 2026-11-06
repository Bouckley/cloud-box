import { request } from '../../modules/cloudbox-native';

// Expo converts a Uint8Array to ByteArray (Android) or Data (iOS) only as a
// function argument; nested in the request record it fails on Android
// ("DynamicFromMap cannot be cast to byte[]"). So the body travels as its
// own argument and the record never carries it.
const mockNative = jest.fn<Promise<unknown>, unknown[]>(async () => ({
  status: 200,
  headers: {},
  body: new Uint8Array(),
}));
jest.mock('expo', () => ({ requireNativeModule: () => ({ request: mockNative }) }));

const BASE = {
  url: 'https://10.0.2.2:8443/v1/devices/pair',
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  certSha256: 'ab'.repeat(32),
  timeoutMs: 1000,
};

beforeEach(() => mockNative.mockClear());

it('sends the body as its own argument, not inside the record', async () => {
  const body = Uint8Array.from([123, 125]);
  await request({ ...BASE, body });
  const [record, sent] = mockNative.mock.calls[0]!;
  expect(record).toEqual(BASE);
  expect(record).not.toHaveProperty('body');
  expect(sent).toBe(body);
});

it('no body: null', async () => {
  await request({ ...BASE, method: 'GET' });
  const [record, sent] = mockNative.mock.calls[0]!;
  expect(record).toEqual({ ...BASE, method: 'GET' });
  expect(sent).toBeNull();
});
