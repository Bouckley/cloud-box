import { library } from '../../test/albums';
import { walkItems } from './walk';

describe('walkItems', () => {
  it('walks the scope newest first, and remembers who was in it', () => {
    const s = library();
    const first = walkItems(s, { kind: 'favourites' }, null);
    expect(first.items.map((i) => i.id)).toEqual(['g2']);
    // Un-hearted while open: it stays in the walk until the viewer closes.
    const g2 = s.items.get('g2')!;
    s.items.set('g2', { ...g2, meta: { ...g2.meta!, favourite: false } });
    const again = walkItems(s, { kind: 'favourites' }, first.ids);
    expect(again.items.map((i) => i.id)).toEqual(['g2']);
    expect(again.items[0]!.meta?.favourite).toBe(false);
  });

  it('a photo moved to Trash leaves the walk', () => {
    const s = library();
    const first = walkItems(s, { kind: 'album', id: 'garden' }, null);
    s.items.set('g1', { ...s.items.get('g1')!, trashedAt: new Date() });
    expect(walkItems(s, { kind: 'album', id: 'garden' }, first.ids).items.map((i) => i.id)).toEqual(
      ['g2'],
    );
  });

  it('all photos when opened from Photos', () => {
    expect(walkItems(library(), { kind: 'all' }, null).items.map((i) => i.id)).toEqual([
      'g2',
      'g1',
      'r1',
      'f1',
    ]);
  });
});
