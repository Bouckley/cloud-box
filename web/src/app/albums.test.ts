import { describe, expect, it } from 'vitest';
import { parseScope, scopeHome, scopeParam, type Scope } from './albums.ts';

describe('scopes', () => {
  it('round-trips through the viewer’s address, and knows its way back', () => {
    const scopes: Scope[] = [
      { kind: 'all' },
      { kind: 'album', id: 'garden' },
      { kind: 'favourites' },
      { kind: 'videos' },
    ];
    for (const s of scopes) expect(parseScope(scopeParam(s))).toEqual(s);
    expect(scopeParam({ kind: 'all' })).toBeNull();
    expect(parseScope('nonsense')).toEqual({ kind: 'all' });
    expect(scopes.map(scopeHome)).toEqual([
      '/photos',
      '/albums/garden',
      '/albums/favourites',
      '/albums/videos',
    ]);
  });
});
