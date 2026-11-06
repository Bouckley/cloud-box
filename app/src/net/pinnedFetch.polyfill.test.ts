import * as polyfill from 'whatwg-fetch';
import type { NativeRequest, NativeResponse } from '../../modules/cloudbox-native';
import { pinnedFetch } from './pinnedFetch';

// React Native's fetch classes are whatwg-fetch, not Node's: they read
// arrayBuffer() only from binary bodies and decode bytes as Latin-1 in
// text(). These run pinnedFetch on the classes the phone has.

const PIN = { certSha256: 'ef'.repeat(32) };
const saved = { Request, Response, Headers };

beforeAll(() => {
  Object.assign(globalThis, {
    Request: polyfill.Request,
    Response: polyfill.Response,
    Headers: polyfill.Headers,
  });
});
afterAll(() => {
  Object.assign(globalThis, saved);
});

function native(answer: NativeResponse) {
  const calls: NativeRequest[] = [];
  const fn = jest.fn(async (r: NativeRequest) => {
    calls.push(r);
    return answer;
  });
  return { fn, calls };
}

it('uses the polyfill', () => {
  expect(new Request('https://box.test/')).toBeInstanceOf(polyfill.Request);
});

it('sends a JSON string body (as openapi-fetch builds it) as UTF-8 bytes', async () => {
  const { fn, calls } = native({ status: 200, headers: {}, body: new Uint8Array() });
  const req = new Request('https://box.test/v1/x', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Zoë' }),
  });
  await pinnedFetch(PIN, fn)(req);
  expect(new TextDecoder().decode(calls[0]!.body)).toBe('{"name":"Zoë"}');
  expect(calls[0]!.headers['content-type']).toBe('application/json');
});

it('sends a binary body unchanged', async () => {
  const { fn, calls } = native({ status: 200, headers: {}, body: new Uint8Array() });
  const bytes = Uint8Array.from([0, 200, 255, 1]);
  await pinnedFetch(PIN, fn)('https://box.test/v1/parts/0', { method: 'PUT', body: bytes });
  expect(Array.from(calls[0]!.body!)).toEqual([0, 200, 255, 1]);
});

it('reads UTF-8 JSON, not Latin-1', async () => {
  const { fn } = native({
    status: 200,
    headers: { 'content-type': 'application/json' },
    body: new TextEncoder().encode('{"name":"Zoë 📷"}'),
  });
  const res = await pinnedFetch(PIN, fn)('https://box.test/v1/x');
  expect(await res.json()).toEqual({ name: 'Zoë 📷' });
});

it('keeps binary responses as bytes', async () => {
  const body = Uint8Array.from({ length: 256 }, (_, i) => i);
  const { fn } = native({
    status: 200,
    headers: { 'content-type': 'application/octet-stream' },
    body,
  });
  const res = await pinnedFetch(PIN, fn)('https://box.test/v1/blob');
  expect(Array.from(new Uint8Array(await res.arrayBuffer()))).toEqual(Array.from(body));
});

it('a 204 has no body', async () => {
  const { fn } = native({ status: 204, headers: {}, body: new Uint8Array() });
  const res = await pinnedFetch(PIN, fn)('https://box.test/v1/x', { method: 'DELETE' });
  expect(res.status).toBe(204);
  expect(await res.text()).toBe('');
});
