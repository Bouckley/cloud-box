import type { LibrarySnapshot } from '@cloudbox/core';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { library } from '../../../test/albums';
import { coll } from '../../../test/photos';
import type { Thumbs } from '../../thumbs';
import { AlbumsView } from './Albums';

const thumbs: Thumbs = { get: async () => null, peek: () => undefined, size: () => 0 };

async function show(snapshot: LibrarySnapshot | null) {
  const props = {
    snapshot,
    banner: { kind: 'checking' as const },
    now: new Date('2026-11-03T15:00:00Z'),
    thumbs,
    onOpen: jest.fn(),
    onTrash: jest.fn(),
    onBackup: jest.fn(),
  };
  await render(<AlbumsView {...props} />);
  return props;
}

describe('AlbumsView', () => {
  it('my albums by name, then Favourites, Videos and Trash', async () => {
    await show(library());
    expect(screen.getByRole('header', { name: 'Albums' })).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'My albums' })).toBeOnTheScreen();
    const names = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel);
    expect(names.slice(1)).toEqual([
      'empty one, 0 photos',
      'Family, 1 photo',
      'Garden, 2 photos',
      'Favourites',
      'Videos',
      'Trash, 1',
    ]);
    expect(screen.getByText('Trash · 1')).toBeOnTheScreen();
  });

  it('opens an album, Favourites, Videos and Trash', async () => {
    const p = await show(library());
    await fireEvent.press(screen.getByRole('button', { name: 'Garden, 2 photos' }));
    expect(p.onOpen).toHaveBeenCalledWith({ kind: 'album', id: 'garden' });
    await fireEvent.press(screen.getByRole('button', { name: 'Favourites' }));
    expect(p.onOpen).toHaveBeenCalledWith({ kind: 'favourites' });
    await fireEvent.press(screen.getByRole('button', { name: 'Videos' }));
    expect(p.onOpen).toHaveBeenCalledWith({ kind: 'videos' });
    await fireEvent.press(screen.getByRole('button', { name: 'Trash, 1' }));
    expect(p.onTrash).toHaveBeenCalled();
  });

  it('no albums yet says how to make one; More is still there', async () => {
    const s = library();
    s.collections = new Map([['root', coll('root', 'album', { name: 'Photos', role: 'photos' })]]);
    await show(s);
    expect(screen.getByRole('header', { name: 'No albums yet' })).toBeOnTheScreen();
    expect(
      screen.getByText('In Photos, choose Select, pick some photos, then Add to album.'),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('header', { name: 'My albums' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Favourites' })).toBeOnTheScreen();
  });

  it('before the first sync: opening', async () => {
    await show(null);
    expect(screen.getByText('Opening your albums…')).toBeOnTheScreen();
  });

  it('an album that can’t be read still shows, named so', async () => {
    const s = library();
    s.collections.set('secret', coll('secret', 'album', { name: null }));
    await show(s);
    const shelf = screen.getByTestId('album-shelf');
    expect(
      within(shelf).getByRole('button', { name: "Album that can't be read, 0 photos" }),
    ).toBeOnTheScreen();
  });
});
