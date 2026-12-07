import type { NativeRequest, NativeResponse } from '../../modules/cloudbox-native';
import { pinnedFetch } from './pinnedFetch';

const PIN = { certSha256: 'ab'.repeat(32) };

function fakeNative(answer: (r: NativeRequest) => NativeResponse | Promise<NativeResponse>) {
  const calls: NativeRequest[] = [];
  const native = jest.fn(async (r: NativeRequest) => {
    calls.push(r);
    return answer(r);
  });
  return { native, calls };
}

const ok = (
  body: Uint8Array = new Uint8Array(),
  headers: Record<string, string> = {},
): NativeResponse => ({
  status: 200,
  headers,
  body,
});

describe('pinnedFetch', () => {
  it('passes method, headers and body bytes, and the pin', async () => {
    const { native, calls } = fakeNative(() => ok());
    const f = pinnedFetch(PIN, native);
    const body = Uint8Array.from([0, 1, 2, 255]);
    await f('https://10.0.0.5:8443/v1/uploads/u1/parts/0', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/octet-stream', Authorization: 'Bearer t' },
      body,
    });
    expect(calls).toHaveLength(1);
    const r = calls[0]!;
    expect(r.url).toBe('https://10.0.0.5:8443/v1/uploads/u1/parts/0');
    expect(r.method).toBe('PUT');
    expect(r.headers['content-type']).toBe('application/octet-stream');
    expect(r.headers.authorization).toBe('Bearer t');
    expect(Array.from(r.body!)).toEqual([0, 1, 2, 255]);
    expect(r.certSha256).toBe(PIN.certSha256);
    expect(r.timeoutMs).toBeGreaterThan(0);
  });

  it('accepts a Request and sends no body for a GET', async () => {
    const { native, calls } = fakeNative(() => ok());
    await pinnedFetch(PIN, native)(new Request('https://box.test/v1/info'));
    expect(calls[0]!.method).toBe('GET');
    expect(calls[0]!.body).toBeUndefined();
  });

  it('returns status, headers and JSON', async () => {
    const json = new TextEncoder().encode('{"setUp":true}');
    const { native } = fakeNative(() => ({
      status: 201,
      headers: { 'content-type': 'application/json' },
      body: json,
    }));
    const res = await pinnedFetch(PIN, native)('https://box.test/v1/x', { method: 'POST' });
    expect(res.status).toBe(201);
    expect(res.ok).toBe(true);
    expect(res.headers.get('Content-Type')).toBe('application/json');
    expect(await res.json()).toEqual({ setUp: true });
  });

  it('JSON is decoded as UTF-8', async () => {
    const { native } = fakeNative(() => ({
      status: 200,
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body: new TextEncoder().encode('{"name":"Zoë 📷"}'),
    }));
    const res = await pinnedFetch(PIN, native)('https://box.test/v1/x');
    expect(await res.json()).toEqual({ name: 'Zoë 📷' });
  });

  it('a JSON string body is sent as UTF-8 bytes', async () => {
    const { native, calls } = fakeNative(() => ok());
    await pinnedFetch(
      PIN,
      native,
    )(new Request('https://box.test/v1/x', { method: 'POST', body: '{"a":"é"}' }));
    expect(new TextDecoder().decode(calls[0]!.body)).toBe('{"a":"é"}');
  });

  it('a 204 has an empty body', async () => {
    const { native } = fakeNative(() => ({ status: 204, headers: {}, body: new Uint8Array() }));
    const res = await pinnedFetch(PIN, native)('https://box.test/v1/x', { method: 'DELETE' });
    expect(res.status).toBe(204);
    expect(await res.text()).toBe('');
  });

  it('binary responses survive (8 MiB)', async () => {
    const big = new Uint8Array(8 * 1024 * 1024);
    for (let i = 0; i < big.length; i++) big[i] = (i * 31) & 0xff;
    const { native } = fakeNative((r) => ok(r.body!));
    const res = await pinnedFetch(PIN, native)('https://box.test/echo', {
      method: 'PUT',
      body: big,
    });
    const back = new Uint8Array(await res.arrayBuffer());
    expect(back.length).toBe(big.length);
    expect(back.every((b, i) => b === big[i])).toBe(true);
  });

  it('a native trust failure becomes a TypeError (core maps it to box_unreachable)', async () => {
    const { native } = fakeNative(() => {
      throw Object.assign(new Error('certificate does not match the box'), {
        code: 'ERR_CONNECT',
      });
    });
    const p = pinnedFetch(PIN, native)('https://box.test/v1/info');
    await expect(p).rejects.toBeInstanceOf(TypeError);
    // The native message (it may name the host) is not passed on.
    await expect(p).rejects.toThrow('Network request failed');
  });

  it('an aborted request rejects with AbortError and does not call native', async () => {
    const { native } = fakeNative(() => ok());
    const c = new AbortController();
    c.abort();
    const p = pinnedFetch(PIN, native)('https://box.test/v1/info', { signal: c.signal });
    await expect(p).rejects.toMatchObject({ name: 'AbortError' });
    expect(native).not.toHaveBeenCalled();
  });

  it('aborting while native runs rejects with AbortError', async () => {
    let finish: (r: NativeResponse) => void = () => {};
    const { native } = fakeNative(() => new Promise<NativeResponse>((r) => (finish = r)));
    const c = new AbortController();
    const p = pinnedFetch(PIN, native)('https://box.test/v1/info', { signal: c.signal });
    await Promise.resolve();
    c.abort();
    await expect(p).rejects.toMatchObject({ name: 'AbortError' });
    finish(ok());
  });

  it('refuses a pin that is not 64 lowercase hex', () => {
    expect(() => pinnedFetch({ certSha256: 'AB'.repeat(32) })).toThrow();
    expect(() => pinnedFetch({ certSha256: '' })).toThrow();
  });
});
