import type { ItemView } from '@cloudbox/core';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { photo } from '../../../test/photos';
import type { Thumbs } from '../../thumbs';
import { Viewer } from './Viewer';

const none: Thumbs = { get: async () => null, peek: () => undefined, size: () => 0 };
const SAFE = 'Safe: on your box and the backup copy';
const PENDING = 'On your box. Backup copy pending.';

async function show(items: ItemView[], backupOk: boolean, over = {}) {
  const props = {
    items,
    startId: items[0]!.id,
    backupOk,
    previews: none,
    thumbs: none,
    onFavourite: jest.fn(),
    onDelete: jest.fn(),
    onSave: jest.fn(),
    canSave: true,
    onAlbum: jest.fn(),
    onClose: jest.fn(),
    ...over,
  };
  await render(<Viewer {...props} />);
  return props;
}

describe('Viewer', () => {
  it('viewer says Safe only when replicated and the backup is ok', async () => {
    await show([photo('a', '2026-11-01T10:00:00Z', { state: 'replicated' })], true);
    expect(screen.getByText(SAFE)).toBeOnTheScreen();
  });

  it('replicated, but the backup drive is missing: pending, not safe', async () => {
    await show([photo('a', '2026-11-01T10:00:00Z', { state: 'replicated' })], false);
    expect(screen.getByText(PENDING)).toBeOnTheScreen();
    expect(screen.queryByText(SAFE)).toBeNull();
  });

  it('only on the box so far: pending', async () => {
    await show([photo('a', '2026-11-01T10:00:00Z', { state: 'verified' })], true);
    expect(screen.getByText(PENDING)).toBeOnTheScreen();
  });

  it('Favourite toggles and says whether it is on', async () => {
    const p = await show([photo('a', '2026-11-01T10:00:00Z')], true);
    const fav = screen.getByRole('button', { name: 'Favourite' });
    expect(fav).not.toBeSelected();
    await fireEvent.press(fav);
    expect(screen.getByRole('button', { name: 'Favourite' })).toBeSelected();
    expect(p.onFavourite).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }), true);
  });

  it('opens at the chosen photo, which is named for screen readers, and closes', async () => {
    const items = [photo('a', '2026-11-01T10:00:00Z'), photo('b', '2026-10-01T10:00:00Z')];
    const p = await show(items, true, { startId: 'b' });
    expect(screen.getByLabelText(/^Photo, October 1, 2026, /)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(p.onClose).toHaveBeenCalled();
  });

  it('Delete asks what to do with the photo on screen', async () => {
    const items = [photo('a', '2026-11-01T10:00:00Z'), photo('b', '2026-10-01T10:00:00Z')];
    const p = await show(items, true, { startId: 'b' });
    await fireEvent.press(screen.getByRole('button', { name: 'Delete' }));
    expect(p.onDelete).toHaveBeenCalledWith(expect.objectContaining({ id: 'b' }));
  });

  it('Add to album opens the picker for the photo on screen', async () => {
    const items = [photo('a', '2026-11-01T10:00:00Z'), photo('b', '2026-10-01T10:00:00Z')];
    const p = await show(items, true, { startId: 'b' });
    await fireEvent.press(screen.getByRole('button', { name: 'Add to album' }));
    expect(p.onAlbum).toHaveBeenCalledWith(expect.objectContaining({ id: 'b' }));
  });

  it('opened inside an album, it says Move to album', async () => {
    await show([photo('a', '2026-11-01T10:00:00Z')], true, { inAlbum: true });
    expect(screen.queryByRole('button', { name: 'Add to album' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Move to album' })).toBeOnTheScreen();
  });

  it('Save saves the photo on screen', async () => {
    const items = [photo('a', '2026-11-01T10:00:00Z'), photo('b', '2026-10-01T10:00:00Z')];
    const p = await show(items, true, { startId: 'b' });
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(p.onSave).toHaveBeenCalledWith(expect.objectContaining({ id: 'b' }));
  });

  it('no drive on the box: no Save', async () => {
    await show([photo('a', '2026-11-01T10:00:00Z')], true, { canSave: false });
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  });

  it('shows how saving is going', async () => {
    await show([photo('a', '2026-11-01T10:00:00Z')], true, { said: 'Saving 1 of 1…' });
    expect(screen.getByText('Saving 1 of 1…')).toBeOnTheScreen();
  });
});
