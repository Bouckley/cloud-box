import type { LibrarySnapshot, Scope } from '@cloudbox/core';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { library } from '../../../test/albums';
import { photo } from '../../../test/photos';
import type { Thumbs } from '../../thumbs';
import { AlbumView } from './AlbumView';

const thumbs: Thumbs = { get: async () => null, peek: () => undefined, size: () => 0 };

async function show(scope: Scope, snapshot: LibrarySnapshot | null = library(), over = {}) {
  const props = {
    scope,
    snapshot,
    thumbs,
    now: new Date('2026-11-03T15:00:00Z'),
    onBack: jest.fn(),
    onOpen: jest.fn(),
    onAlbum: jest.fn(),
    onDelete: jest.fn(),
    onSave: jest.fn(),
    canSave: true,
    said: '',
    ...over,
  };
  await render(<AlbumView {...props} />);
  return props;
}

describe('AlbumView', () => {
  it('an album: Back to Albums, its name and count, its photos newest first', async () => {
    const p = await show({ kind: 'album', id: 'garden' });
    expect(screen.getByRole('header', { name: 'Garden' })).toBeOnTheScreen();
    expect(screen.getByTestId('scope-count')).toHaveTextContent('2 photos');
    expect(screen.getAllByRole('imagebutton')).toHaveLength(2);
    await fireEvent.press(screen.getByRole('button', { name: 'Albums' }));
    expect(p.onBack).toHaveBeenCalled();
    await fireEvent.press(screen.getAllByRole('imagebutton')[0]!);
    expect(p.onOpen).toHaveBeenCalledWith('g2');
  });

  it('Videos counts videos', async () => {
    await show({ kind: 'videos' });
    expect(screen.getByRole('header', { name: 'Videos' })).toBeOnTheScreen();
    expect(screen.getByTestId('scope-count')).toHaveTextContent('1 video');
    const two = library([
      photo('v2', '2026-09-05T10:00:00Z', { collectionId: 'root' }, { mime: 'video/quicktime' }),
    ]);
    await show({ kind: 'videos' }, two);
    expect(screen.getByTestId('scope-count')).toHaveTextContent('2 videos');
  });

  it('Favourites holds the photos with the heart set, from every album', async () => {
    await show({ kind: 'favourites' });
    expect(screen.getByRole('header', { name: 'Favourites' })).toBeOnTheScreen();
    expect(screen.getByTestId('scope-count')).toHaveTextContent('1 photo');
    expect(screen.getAllByRole('imagebutton')).toHaveLength(1);
  });

  it('each empty page says how photos get there', async () => {
    await show({ kind: 'album', id: 'empty' });
    expect(screen.getByRole('header', { name: 'No photos in this album yet' })).toBeOnTheScreen();
    expect(screen.getByTestId('scope-count')).toHaveTextContent('0 photos');
    const s = library();
    s.items.clear();
    await show({ kind: 'favourites' }, s);
    expect(screen.getByRole('header', { name: 'No favourites yet' })).toBeOnTheScreen();
    expect(
      screen.getByText('Open a photo and choose Favourite to keep it here too.'),
    ).toBeOnTheScreen();
    await show({ kind: 'videos' }, s);
    expect(screen.getByRole('header', { name: 'No videos yet' })).toBeOnTheScreen();
  });

  it('an album that is gone says so, with the way back', async () => {
    await show({ kind: 'album', id: 'nope' });
    expect(screen.getByRole('header', { name: "This album isn't here" })).toBeOnTheScreen();
    expect(screen.getByText('It may have been deleted on another device.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Albums' })).toBeOnTheScreen();
  });

  it('before the first sync: opening, never "isn\'t here"', async () => {
    await show({ kind: 'album', id: 'garden' }, null);
    expect(screen.getByText('Opening your photos…')).toBeOnTheScreen();
    expect(screen.queryByText("This album isn't here")).toBeNull();
  });

  it('selecting inside an album moves photos out of it', async () => {
    const p = await show({ kind: 'album', id: 'garden' });
    await fireEvent.press(screen.getByRole('button', { name: 'Select' }));
    await fireEvent.press(screen.getAllByRole('imagebutton')[1]!);
    await fireEvent.press(screen.getByRole('button', { name: 'Move to album' }));
    expect(p.onAlbum).toHaveBeenCalledWith([expect.objectContaining({ id: 'g1' })]);
  });

  it('Delete the chosen photos from an album page', async () => {
    const p = await show({ kind: 'album', id: 'garden' });
    await fireEvent.press(screen.getByRole('button', { name: 'Select' }));
    await fireEvent.press(screen.getAllByRole('imagebutton')[0]!);
    await fireEvent.press(screen.getByRole('button', { name: 'Delete' }));
    expect(p.onDelete).toHaveBeenCalledWith([expect.objectContaining({ id: 'g2' })]);
  });

  it('in Favourites, the select bar adds to an album', async () => {
    await show({ kind: 'favourites' }, library(), { canSave: false });
    await fireEvent.press(screen.getByRole('button', { name: 'Select' }));
    expect(screen.getByRole('button', { name: 'Add to album' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  });

  it('says what just happened', async () => {
    await show({ kind: 'album', id: 'garden' }, library(), { said: 'Moved to Family' });
    expect(screen.getByText('Moved to Family')).toBeOnTheScreen();
  });
});
