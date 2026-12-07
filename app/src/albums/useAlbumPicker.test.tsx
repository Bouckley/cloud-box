import type { ItemView, Library } from '@cloudbox/core';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { library as snapshot } from '../../test/albums';
import type { Thumbs } from '../thumbs';
import { useAlbumPicker } from './useAlbumPicker';

const thumbs: Thumbs = { get: async () => null, peek: () => undefined, size: () => 0 };

function fakeLibrary() {
  const s = snapshot();
  return {
    snapshot: () => s,
    move: jest.fn(async () => {}),
    createCollection: jest.fn(async () => 'new-id'),
  };
}

function Harness({
  lib,
  items,
  from,
}: {
  lib: ReturnType<typeof fakeLibrary>;
  items: ItemView[];
  from?: string;
}) {
  const picker = useAlbumPicker(lib as unknown as Library, thumbs);
  return (
    <>
      <Text onPress={() => picker.start(items, from)}>start</Text>
      <Text testID="said">{picker.said}</Text>
      {picker.sheet}
    </>
  );
}

const item = (id: string) => snapshot().items.get(id)!;

describe('useAlbumPicker', () => {
  it('adds photos from Photos to an album and says so', async () => {
    const lib = fakeLibrary();
    await render(<Harness lib={lib} items={[item('r1')]} />);
    await fireEvent.press(screen.getByText('start'));
    await fireEvent.press(screen.getByRole('radio', { name: 'Garden, 2 photos' }));
    await act(async () => {
      await fireEvent.press(screen.getByRole('button', { name: 'Add' }));
    });
    expect(lib.move).toHaveBeenCalledWith(['r1'], 'garden');
    expect(screen.getByTestId('said')).toHaveTextContent('Added to Garden');
    expect(screen.queryByRole('header', { name: 'Add to album' })).toBeNull();
  });

  it('inside an album, moves them out and says Moved', async () => {
    const lib = fakeLibrary();
    await render(<Harness lib={lib} items={[item('g1')]} from="garden" />);
    await fireEvent.press(screen.getByText('start'));
    expect(screen.getByRole('header', { name: 'Move to album' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('radio', { name: 'Family, 1 photo' }));
    await act(async () => {
      await fireEvent.press(screen.getByRole('button', { name: 'Move' }));
    });
    expect(lib.move).toHaveBeenCalledWith(['g1'], 'family');
    expect(screen.getByTestId('said')).toHaveTextContent('Moved to Family');
  });

  it('a new album is made first', async () => {
    const lib = fakeLibrary();
    await render(<Harness lib={lib} items={[item('r1')]} />);
    await fireEvent.press(screen.getByText('start'));
    await fireEvent.press(screen.getByRole('radio', { name: 'New album' }));
    await fireEvent.changeText(screen.getByLabelText('Album name'), 'Trip');
    await act(async () => {
      await fireEvent.press(screen.getByRole('button', { name: 'Add' }));
    });
    expect(lib.createCollection).toHaveBeenCalledWith('album', 'Trip');
    expect(lib.move).toHaveBeenCalledWith(['r1'], 'new-id');
    expect(screen.getByTestId('said')).toHaveTextContent('Added to Trip');
  });
});
