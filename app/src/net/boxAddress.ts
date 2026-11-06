import { request } from '../../modules/cloudbox-native';
import { checkPin, isConnectError, prepare, send, type Native, type Pin } from './pinnedFetch';

/**
 * The box's addresses from /v1/info (private IPv4s, then cloudbox.local),
 * tried with the one that last answered first (ADR 0011). The certificate
 * pin is the same whichever address answers.
 */
export class BoxAddress {
  readonly #all: string[];
  #good: string | undefined;
  readonly #onGood: ((a: string) => void) | undefined;

  constructor(addresses: string[], lastGood?: string, onGood?: (a: string) => void) {
    if (addresses.length === 0) throw new Error('no box addresses');
    this.#all = [...addresses];
    this.#good = lastGood !== undefined && addresses.includes(lastGood) ? lastGood : undefined;
    this.#onGood = onGood;
  }

  candidates(): string[] {
    const g = this.#good;
    return g === undefined ? [...this.#all] : [g, ...this.#all.filter((a) => a !== g)];
  }

  markGood(a: string): void {
    if (a === this.#good || !this.#all.includes(a)) return;
    this.#good = a;
    this.#onGood?.(a);
  }
}

/**
 * A pinned fetch for whatever origin core uses: the origin is replaced by
 * each box address in turn. Only a failure to connect moves on to the next
 * address: a failure after sending is thrown at once (the box may have acted
 * on it), and any HTTP answer, error or not, is the box's answer.
 */
export function addressedFetch(addr: BoxAddress, pin: Pin, native: Native = request): typeof fetch {
  checkPin(pin);
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const p = await prepare(input, init);
    const u = new URL(p.url);
    const rest = `${u.pathname}${u.search}`;
    let last: unknown = new TypeError('Network request failed');
    for (const a of addr.candidates()) {
      try {
        const res = await send(p, `https://${a}${rest}`, pin, native);
        addr.markGood(a);
        return res;
      } catch (e) {
        if (!isConnectError(e)) throw e;
        last = e;
      }
    }
    throw last;
  }) as typeof fetch;
}
