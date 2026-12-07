import type { NativeRequest, NativeResponse } from '../../modules/cloudbox-native';
import { addressedFetch, BoxAddress } from './boxAddress';

const PIN = { certSha256: 'cd'.repeat(32) };
const ADDRS = ['192.168.1.20:8443', '10.0.0.7:8443', 'cloudbox.local:8443'];

const reply = (status: number): NativeResponse => ({
  status,
  headers: {},
  body: new TextEncoder().encode('{}'),
});

/** The error cloudbox-native rejects with (Expo's CodedError carries a code). */
const coded = (code: 'ERR_CONNECT' | 'ERR_NETWORK') =>
  Object.assign(new Error('request failed'), { code });

/**
 * A native that cannot connect to the given hosts (or fails with how, e.g.
 * after sending) and answers for the rest.
 */
function network(down: string[], status = 200, how: 'ERR_CONNECT' | 'ERR_NETWORK' = 'ERR_CONNECT') {
  const hosts: string[] = [];
  const native = jest.fn(async (r: NativeRequest) => {
    const host = new URL(r.url).host;
    hosts.push(host);
    if (down.includes(host)) throw coded(how);
    return reply(status);
  });
  return { native, hosts };
}

describe('BoxAddress', () => {
  it('tries the addresses in the order given', () => {
    expect(new BoxAddress(ADDRS).candidates()).toEqual(ADDRS);
  });

  it('tries the last good one first, then the rest in order', () => {
    expect(new BoxAddress(ADDRS, '10.0.0.7:8443').candidates()).toEqual([
      '10.0.0.7:8443',
      '192.168.1.20:8443',
      'cloudbox.local:8443',
    ]);
  });

  it('ignores a last good address that is not in the list', () => {
    expect(new BoxAddress(ADDRS, '8.8.8.8:443').candidates()).toEqual(ADDRS);
  });

  it('markGood moves an address to the front and tells the listener', () => {
    const seen: string[] = [];
    const a = new BoxAddress(ADDRS, undefined, (g) => seen.push(g));
    a.markGood('cloudbox.local:8443');
    expect(a.candidates()[0]).toBe('cloudbox.local:8443');
    expect(seen).toEqual(['cloudbox.local:8443']);
    a.markGood('cloudbox.local:8443');
    expect(seen).toEqual(['cloudbox.local:8443']); // no change, no call
  });

  it('needs at least one address', () => {
    expect(() => new BoxAddress([])).toThrow();
  });
});

describe('addressedFetch', () => {
  it('rewrites the origin to the box address and keeps path and query', async () => {
    const { native } = network([]);
    const f = addressedFetch(new BoxAddress(ADDRS), PIN, native);
    await f('https://box/v1/items?since=5');
    expect(native.mock.calls[0]![0].url).toBe('https://192.168.1.20:8443/v1/items?since=5');
  });

  it('tries the other addresses in order', async () => {
    const { native, hosts } = network(['192.168.1.20:8443', '10.0.0.7:8443']);
    const addr = new BoxAddress(ADDRS);
    const f = addressedFetch(addr, PIN, native);
    const res = await f('https://box/v1/info');
    expect(res.status).toBe(200);
    expect(hosts).toEqual(ADDRS);
    hosts.length = 0;
    await f('https://box/v1/info');
    expect(hosts).toEqual(['cloudbox.local:8443']); // the next call starts with the third
  });

  it('resends the same body to the next address', async () => {
    const { native } = network(['192.168.1.20:8443']);
    const f = addressedFetch(new BoxAddress(ADDRS), PIN, native);
    await f('https://box/v1/uploads', { method: 'POST', body: '{"size":3}' });
    const bodies = native.mock.calls.map((c) => new TextDecoder().decode(c[0].body));
    expect(bodies).toEqual(['{"size":3}', '{"size":3}']);
  });

  it('an HTTP error is not retried on another address', async () => {
    const { native, hosts } = network([], 401);
    const f = addressedFetch(new BoxAddress(ADDRS), PIN, native);
    const res = await f('https://box/v1/account');
    expect(res.status).toBe(401);
    expect(hosts).toEqual(['192.168.1.20:8443']);
  });

  it('a failure after the request was sent is not retried on another address', async () => {
    // A pairing code is single-use: if the box got the POST but the answer
    // was lost, sending it again by another address would spend it twice.
    const { native, hosts } = network(['192.168.1.20:8443'], 200, 'ERR_NETWORK');
    const f = addressedFetch(new BoxAddress(ADDRS), PIN, native);
    await expect(
      f('https://box/v1/devices/pair', { method: 'POST', body: '{}' }),
    ).rejects.toBeInstanceOf(TypeError);
    expect(hosts).toEqual(['192.168.1.20:8443']);
  });

  it('a native error without a code is not retried either', async () => {
    const native = jest.fn(async () => {
      throw new Error('something');
    });
    const f = addressedFetch(new BoxAddress(ADDRS), PIN, native);
    await expect(f('https://box/v1/info')).rejects.toBeInstanceOf(TypeError);
    expect(native).toHaveBeenCalledTimes(1);
  });

  it('a 1xx answer is a failure on that address, not a reason to try another', async () => {
    const native = jest.fn(async (): Promise<NativeResponse> => ({
      status: 103,
      headers: {},
      body: new Uint8Array(),
    }));
    const f = addressedFetch(new BoxAddress(ADDRS), PIN, native);
    await expect(f('https://box/v1/info')).rejects.toBeInstanceOf(TypeError);
    expect(native).toHaveBeenCalledTimes(1);
  });

  it('every address down is a TypeError', async () => {
    const { native, hosts } = network(ADDRS);
    const f = addressedFetch(new BoxAddress(ADDRS), PIN, native);
    await expect(f('https://box/v1/info')).rejects.toBeInstanceOf(TypeError);
    expect(hosts).toEqual(ADDRS);
  });

  it('an abort stops trying', async () => {
    const c = new AbortController();
    const native = jest.fn(async () => {
      c.abort();
      throw coded('ERR_CONNECT');
    });
    const f = addressedFetch(new BoxAddress(ADDRS), PIN, native);
    await expect(f('https://box/v1/info', { signal: c.signal })).rejects.toMatchObject({
      name: 'AbortError',
    });
    expect(native).toHaveBeenCalledTimes(1);
  });
});
