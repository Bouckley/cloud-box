import { ClientError } from './errors.ts';

/**
 * What the web's Add a device QR carries to the phone (ADR 0011): where the
 * box answers, the SHA-256 of the certificate it serves, and the single-use
 * pairing code.
 */
export type PairLink = { v: 1; addresses: string[]; certSha256: string; code: string };

const PREFIX = 'cloudbox://pair?';
const FINGERPRINT = /^[0-9a-f]{64}$/;
// The box's codes are 32 random bytes as unpadded base64url (43 characters).
const CODE = /^[A-Za-z0-9_-]{16,128}$/;
const HOST = /^(\[[0-9A-Fa-f:.]+\]|[A-Za-z0-9.-]+):(\d{1,5})$/;

/** cloudbox://pair?v=1&a=<host:port,…>&f=<certSha256>&c=<code> */
export function pairLink(l: PairLink): string {
  return (
    `${PREFIX}v=${l.v}&a=${encodeURIComponent(l.addresses.join(','))}` +
    `&f=${l.certSha256}&c=${encodeURIComponent(l.code)}`
  );
}

/**
 * Reads a pair link from a QR code or an opened URL. Throws
 * ClientError('pair_link_newer') for a later version of the link and
 * ClientError('pair_link_invalid') for anything else that isn't one.
 */
export function parsePairLink(s: string): PairLink {
  const bad = () => new ClientError('pair_link_invalid');
  if (!s.startsWith(PREFIX)) throw bad();
  // Parsed by hand: React Native's URL and URLSearchParams are incomplete.
  const q = new Map<string, string>();
  for (const part of s.slice(PREFIX.length).split('&')) {
    const i = part.indexOf('=');
    if (i <= 0) throw bad();
    const k = part.slice(0, i);
    if (q.has(k)) throw bad();
    let v: string;
    try {
      v = decodeURIComponent(part.slice(i + 1));
    } catch {
      throw bad();
    }
    q.set(k, v);
  }
  const v = q.get('v');
  if (v === undefined || !/^[1-9]\d{0,3}$/.test(v)) throw bad();
  if (v !== '1') throw new ClientError('pair_link_newer');

  const addresses = (q.get('a') ?? '').split(',');
  const certSha256 = q.get('f') ?? '';
  const code = q.get('c') ?? '';
  if (!addresses.every(validAddress)) throw bad();
  if (!FINGERPRINT.test(certSha256) || !CODE.test(code)) throw bad();
  return { v: 1, addresses, certSha256, code };
}

function validAddress(a: string): boolean {
  const m = HOST.exec(a);
  if (!m) return false;
  const port = Number(m[2]);
  return port >= 1 && port <= 65535;
}
