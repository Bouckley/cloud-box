import type { AlbumEntry, AlbumHome } from '@cloudbox/core';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { coll } from '../../test/photos';
import type { Thumbs } from '../thumbs';
import { AlbumPicker } from './AlbumPicker';

const thumbs: Thumbs = { get: async () => null, peek: () => undefined, size: () => 0 };
const entry = (id: string, name: string, count: number): AlbumEntry => ({
  album: coll(id, 'album', { name }),
  count,
  cover: null,
});
const FAMILY = entry('family', 'Family', 1);
const GARDEN = entry('garden', 'Garden', 2);
const home = (e: AlbumEntry, count: number): AlbumHome => ({ entry: e, count });

async function show(over: Partial<Parameters<typeof AlbumPicker>[0]> = {}) {
  const props = {
    albums: [FAMILY, GARDEN],
    count: 1,
    homes: [] as AlbumHome[],
    onlyInPhotos: 1,
    thumbs,
    onAdd: jest.fn(async () => {}),
    onClose: jest.fn(),
    ...over,
  };
  await render(<AlbumPicker {...props} />);
  return props;
}

const press = async (name: string | RegExp) => {
  await act(async () => {
    await fireEvent.press(screen.getByRole('button', { name }));
  });
};

describe('AlbumPicker', () => {
  it('offers each album with its count, then New album; the first is chosen', async () => {
    const p = await show();
    expect(screen.getByRole('header', { name: 'Add to album' })).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'Family, 1 photo' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Garden, 2 photos' })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: 'New album' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('radio', { name: 'Garden, 2 photos' }));
    await press('Add');
    expect(p.onAdd).toHaveBeenCalledWith({ id: 'garden', name: 'Garden' });
    expect(p.onClose).toHaveBeenCalled();
  });

  it('New album asks for a name, and needs one', async () => {
    const p = await show({ albums: [] });
    expect(screen.getByRole('radio', { name: 'New album' })).toBeChecked();
    await press('Add');
    expect(screen.getByText('Give the album a name.')).toBeOnTheScreen();
    expect(p.onAdd).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByLabelText('Album name'), '  Trip  ');
    await press('Add');
    expect(p.onAdd).toHaveBeenCalledWith({ newName: 'Trip' });
  });

  it('a photo leaving another album: asks first, in the M2 words', async () => {
    const p = await show({ homes: [home(GARDEN, 1)], onlyInPhotos: 0 });
    await press('Add');
    expect(p.onAdd).not.toHaveBeenCalled();
    expect(screen.getByRole('header', { name: 'Move this photo?' })).toBeOnTheScreen();
    expect(
      screen.getByText('A photo lives in one album, so it will only be in the new one.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Leaving')).toBeOnTheScreen();
    expect(screen.getByText('Moving to')).toBeOnTheScreen();
    expect(screen.getByText('Garden')).toBeOnTheScreen();
    expect(screen.getByText('Family')).toBeOnTheScreen();
    await press('Move photo');
    expect(p.onAdd).toHaveBeenCalledWith({ id: 'family', name: 'Family' });
  });

  it('several: counts, photos from Photos, and Cancel goes back to the list', async () => {
    const p = await show({ count: 4, homes: [home(GARDEN, 2), home(FAMILY, 1)], onlyInPhotos: 1 });
    await fireEvent.press(screen.getByRole('radio', { name: 'New album' }));
    await fireEvent.changeText(screen.getByLabelText('Album name'), 'Trip');
    await press('Add');
    expect(screen.getByRole('header', { name: 'Move 3 photos?' })).toBeOnTheScreen();
    expect(
      screen.getByText('A photo lives in one album, so these will only be in the new one.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('4 photos in all')).toBeOnTheScreen();
    expect(screen.getByText('1 photo from Photos is added too.')).toBeOnTheScreen();
    await press('Cancel');
    expect(screen.getByRole('header', { name: 'Add to album' })).toBeOnTheScreen();
    expect(p.onAdd).not.toHaveBeenCalled();
    expect(p.onClose).not.toHaveBeenCalled();
  });

  it('more than four albums left: three, then the rest in one row', async () => {
    const e = (n: number) => entry(`a${n}`, `A${n}`, 1);
    await show({
      albums: [GARDEN],
      count: 5,
      homes: [1, 2, 3, 4, 5].map((n) => home(e(n), 1)),
      onlyInPhotos: 0,
    });
    await press('Add');
    expect(screen.getByText('A3')).toBeOnTheScreen();
    expect(screen.queryByText('A4')).toBeNull();
    expect(screen.getByText('2 more albums')).toBeOnTheScreen();
  });

  it('inside an album: Move to album, that album marked, no second question', async () => {
    const p = await show({ from: 'garden', homes: [home(GARDEN, 1)], onlyInPhotos: 0 });
    expect(screen.getByRole('header', { name: 'Move to album' })).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: "Garden, It's here now" })).toBeDisabled();
    await press('Move');
    expect(p.onAdd).toHaveBeenCalledWith({ id: 'family', name: 'Family' });
  });

  it('a failed add says so and stays open', async () => {
    const p = await show({ onAdd: jest.fn(async () => Promise.reject(new Error('box'))) });
    await press('Add');
    expect(screen.getByText("Couldn't add it to the album. Try again.")).toBeOnTheScreen();
    expect(p.onClose).not.toHaveBeenCalled();
  });

  it('photos whose album can’t be read are said apart', async () => {
    await show({ count: 3, unmovable: 2 });
    expect(
      screen.getByText("2 photos can't be moved because their album can't be read."),
    ).toBeOnTheScreen();
  });
});
