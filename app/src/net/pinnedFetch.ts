import { request, type NativeRequest, type NativeResponse } from '../../modules/cloudbox-native';

// fetch over cloudbox-native: HTTPS that trusts only the box's certificate
// (ADR 0011). A wrong certificate or no answer is a TypeError, as with fetch,
// which core turns into ClientError('box_unreachable'). Never logs: URLs can
// carry ids, bodies carry ciphertext and pairing proofs.

export type Native = (r: NativeRequest) => Promise<NativeResponse>;
export type Pin = { certSha256: string };

/** Long enough for one upload part on slow Wi-Fi; the box answers small requests at once. */
const TIMEOUT_MS = 120_000;
const NULL_BODY = new Set([101, 103, 204, 205, 304]);

/** A request read once into bytes, so it can be sent to several addresses. */
export type Prepared = {
  url: string;
  method: string;
  headers: Record<string, string>;
  body?: Uint8Array;
  signal?: AbortSignal | null;
};

export function checkPin(pin: Pin): void {
  if (!/^[0-9a-f]{64}$/.test(pin.certSha256)) throw new Error('invalid certificate fingerprint');
}

function abortError(): Error {
  const e = new Error('The request was aborted');
  e.name = 'AbortError';
  return e;
}

async function readBody(req: Request): Promise<Uint8Array | undefined> {
  if (req.method === 'GET' || req.method === 'HEAD') return undefined;
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await req.clone().arrayBuffer());
  } catch {
    // React Native's fetch polyfill reads arrayBuffer() only from a binary
    // body; a string body (JSON) is read as text and encoded here.
    bytes = new TextEncoder().encode(await req.text());
  }
  return bytes.length > 0 ? bytes : undefined;
}

export async function prepare(input: RequestInfo | URL, init?: RequestInit): Promise<Prepared> {
  const req = new Request(input, init);
  const headers: Record<string, string> = {};
  req.headers.forEach((v, k) => {
    headers[k.toLowerCase()] = v;
  });
  return {
    url: req.url,
    method: req.method,
    headers,
    body: await readBody(req),
    signal: init?.signal ?? req.signal,
  };
}

/** Sends p to url through native; TypeError on any network or trust failure. */
export async function send(p: Prepared, url: string, pin: Pin, native: Native): Promise<Response> {
  if (p.signal?.aborted) throw abortError();
  const call = native({
    url,
    method: p.method,
    headers: p.headers,
    ...(p.body ? { body: p.body } : {}),
    certSha256: pin.certSha256,
    timeoutMs: TIMEOUT_MS,
  });
  let r: NativeResponse;
  try {
    if (p.signal) {
      const signal = p.signal;
      let onAbort = () => {};
      const aborted = new Promise<never>((_, reject) => {
        onAbort = () => reject(abortError());
        signal.addEventListener('abort', onAbort);
      });
      try {
        r = await Promise.race([call, aborted]);
      } finally {
        signal.removeEventListener('abort', onAbort);
      }
    } else {
      r = await call;
    }
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') throw e;
    // The native message may name the host or the certificate: not passed on.
    throw new TypeError('Network request failed');
  }
  return toResponse(r);
}

function toResponse(r: NativeResponse): Response {
  const headers = new Headers(r.headers);
  if (NULL_BODY.has(r.status)) return new Response(null, { status: r.status, headers });
  // React Native's Response decodes binary bodies as Latin-1 in text()/json(),
  // so text is decoded as UTF-8 here; anything else stays bytes.
  const type = headers.get('content-type') ?? '';
  const body = /json|^text\//i.test(type) ? new TextDecoder().decode(r.body) : r.body;
  return new Response(body as BodyInit, { status: r.status, headers });
}

/** A fetch that reaches the box only if it shows the pinned certificate. */
export function pinnedFetch(pin: Pin, native: Native = request): typeof fetch {
  checkPin(pin);
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const p = await prepare(input, init);
    return send(p, p.url, pin, native);
  }) as typeof fetch;
}
