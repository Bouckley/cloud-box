import { describe, expect, it } from 'vitest';
import { ClientError } from '../src/errors.ts';
import { pairLink, parsePairLink, type PairLink } from '../src/pairLink.ts';

const LINK: PairLink = {
  v: 1,
  addresses: ['192.168.1.20:8443', 'cloudbox.local:8443'],
  certSha256: 'ab'.repeat(32),
  // 32 random bytes, base64url without padding, as the box makes them.
  code: 'Q2xvdWRCb3gtcGFpcmluZy1jb2RlXzEyMzQ1Njc4OWE',
};

function codeOf(f: () => unknown): string | undefined {
  try {
    f();
  } catch (e) {
    return e instanceof ClientError ? e.code : `not a ClientError: ${String(e)}`;
  }
  return undefined;
}

describe('pair link', () => {
  it('pairLink round-trips', () => {
    const s = pairLink(LINK);
    expect(s.startsWith('cloudbox://pair?')).toBe(true);
    expect(parsePairLink(s)).toEqual(LINK);
  });

  it('keeps an IPv6 address and a code with - and _', () => {
    const l = { ...LINK, addresses: ['[fd00::1]:8443'], code: `${'a-_'.repeat(14)}b` };
    expect(parsePairLink(pairLink(l))).toEqual(l);
  });

  it('parsePairLink rejects v=2 as newer', () => {
    const s = pairLink(LINK).replace('v=1', 'v=2');
    expect(codeOf(() => parsePairLink(s))).toBe('pair_link_newer');
  });

  it("rejects a fingerprint that isn't 64 hex", () => {
    for (const f of ['ab'.repeat(31), 'AB'.repeat(32), 'zz'.repeat(32), '']) {
      const s = pairLink(LINK).replace(LINK.certSha256, f);
      expect(codeOf(() => parsePairLink(s))).toBe('pair_link_invalid');
    }
  });

  it('rejects a missing code', () => {
    const s = pairLink(LINK).replace(/&c=[^&]*/, '');
    expect(codeOf(() => parsePairLink(s))).toBe('pair_link_invalid');
  });

  it('rejects anything that is not a cloudbox pair link', () => {
    for (const s of [
      '',
      'hello',
      'https://example.com/pair?v=1',
      'cloudbox://other?v=1',
      pairLink(LINK).replace(/&a=[^&]*/, ''),
      pairLink(LINK).replace(/a=[^&]*/, 'a='),
      pairLink(LINK).replace(/c=[^&]*/, 'c=not%20a%20code'),
      pairLink(LINK).replace(/a=[^&]*/, 'a=no-port'),
    ]) {
      expect(codeOf(() => parsePairLink(s))).toBe('pair_link_invalid');
    }
  });

  it('an old link without v is invalid, not newer', () => {
    // M2's QR was cloudbox://pair?code=…, with no addresses or fingerprint.
    expect(codeOf(() => parsePairLink(`cloudbox://pair?code=${LINK.code}`))).toBe(
      'pair_link_invalid',
    );
  });
});
