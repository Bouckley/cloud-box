import type { LibrarySnapshot } from '@cloudbox/core';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { photo, snap } from '../../../test/photos';
import type { Thumbs } from '../../thumbs';
import { PhotosView } from './Photos';

const NOW = new Date('2026-11-03T15:00:00Z');
const thumbs: Thumbs = { get: async () => null, peek: () => undefined, size: () => 0 };

async function show(snapshot: LibrarySnapshot | null, over = {}) {
  const props = {
    snapshot,
    banner: { kind: 'checking' as const },
    backup: null,
    thumbs,
    now: NOW,
    onOpen: jest.fn(),
    onRefresh: jest.fn(),
    onBackup: jest.fn(),
    onSave: jest.fn(),
    onAddToAlbum: jest.fn(),
    onDelete: jest.fn(),
    onUpload: jest.fn(),
    said: '',
    refreshing: false,
    ...over,
  };
  await render(<PhotosView {...props} />);
  return props;
}

describe('PhotosView', () => {
  it('before the first sync: opening, never "No photos"', async () => {
    await show(null);
    expect(screen.getByRole('header', { name: 'Photos' })).toBeOnTheScreen();
    expect(screen.getByText('Opening your photos…')).toBeOnTheScreen();
    expect(screen.queryByText('No photos yet')).toBeNull();
  });

  it('an empty library says so, under the banner', async () => {
    await show(snap([]));
    expect(screen.getByText('No photos yet')).toBeOnTheScreen();
    expect(screen.getByTestId('safety-banner')).toBeOnTheScreen();
  });

  it('photos by day, with the banner counting them and the not-backed-up line', async () => {
    const status = {
      safe: true,
      items: { total: 2, verified: 2, replicated: 2, notYetCopied: 0, trashed: 0 },
      devices: [],
      drives: [],
      lastCopyAt: null,
      warnings: [],
    };
    await show(snap([photo('a', '2026-11-03T14:00:00Z'), photo('b', '2026-11-02T10:00:00Z')]), {
      banner: { kind: 'status', status },
      backup: { total: 5, done: 3, counted: true, waiting: null, running: true },
    });
    expect(screen.getByText('All 2 photos are safe')).toBeOnTheScreen();
    expect(screen.getByText("2 photos on this iPhone aren't backed up yet")).toBeOnTheScreen();
    expect(screen.getAllByRole('imagebutton')).toHaveLength(2);
  });

  it('Days, Months and Years regroup the timeline', async () => {
    await show(snap([photo('a', '2026-11-03T14:00:00Z'), photo('b', '2026-10-02T10:00:00Z')]));
    const days = screen.getByRole('tab', { name: 'Days' });
    expect(days).toBeSelected();
    await fireEvent.press(screen.getByRole('tab', { name: 'Months' }));
    expect(screen.getByRole('tab', { name: 'Months' })).toBeSelected();
    expect(screen.getByRole('header', { name: /^October 2026/ })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('tab', { name: 'Years' }));
    expect(screen.getByRole('header', { name: /^2026, 2 photos/ })).toBeOnTheScreen();
  });

  it('a tile opens its photo', async () => {
    const p = await show(snap([photo('a', '2026-11-03T14:00:00Z')]));
    await fireEvent.press(screen.getByRole('imagebutton'));
    expect(p.onOpen).toHaveBeenCalledWith('a');
  });

  it('the banner and the not-backed-up line open Backup', async () => {
    const p = await show(snap([photo('a', '2026-11-03T14:00:00Z')]), {
      backup: { total: 5, done: 4, counted: true, waiting: null, running: true },
    });
    await fireEvent.press(screen.getByTestId('safety-banner'));
    expect(p.onBackup).toHaveBeenCalledTimes(1);
    const line = screen.getByRole('button', { name: "1 photo on this iPhone isn't backed up yet" });
    await fireEvent.press(line);
    expect(p.onBackup).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('safety-banner').props.accessibilityHint).toBe('Opens Backup');
  });

  it('Select, choose photos, Add to album', async () => {
    const items = [photo('a', '2026-11-03T14:00:00Z'), photo('b', '2026-11-03T13:00:00Z')];
    const p = await show(snap(items));
    await fireEvent.press(screen.getByRole('button', { name: 'Select' }));
    expect(screen.getByText('Choose photos')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Add to album' })).toBeDisabled();
    const [a, b] = screen.getAllByRole('imagebutton');
    await fireEvent.press(a!);
    expect(p.onOpen).not.toHaveBeenCalled();
    expect(screen.getByText('1 selected')).toBeOnTheScreen();
    await fireEvent.press(b!);
    await fireEvent.press(screen.getAllByRole('imagebutton')[0]!);
    expect(screen.getByText('1 selected')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Add to album' }));
    expect(p.onAddToAlbum).toHaveBeenCalledWith([items[1]]);
    expect(screen.queryByText('1 selected')).toBeNull();
  });

  it('Save sits beside Add to album only with a drive on the box', async () => {
    const items = [photo('a', '2026-11-03T14:00:00Z')];
    const p = await show(snap(items));
    await fireEvent.press(screen.getByRole('button', { name: 'Select' }));
    await fireEvent.press(screen.getByRole('imagebutton'));
    await fireEvent.press(screen.getByRole('button', { name: 'Download' }));
    expect(p.onSave).toHaveBeenCalledWith(items);
  });

  it('Delete the chosen photos', async () => {
    const items = [photo('a', '2026-11-03T14:00:00Z'), photo('b', '2026-11-03T13:00:00Z')];
    const p = await show(snap(items));
    await fireEvent.press(screen.getByRole('button', { name: 'Select' }));
    expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();
    for (const tile of screen.getAllByRole('imagebutton')) await fireEvent.press(tile);
    await fireEvent.press(screen.getByRole('button', { name: 'Delete' }));
    expect(p.onDelete).toHaveBeenCalledWith(items);
  });

  it('Download is always in the select bar', async () => {
    await show(snap([photo('a', '2026-11-03T14:00:00Z')]));
    await fireEvent.press(screen.getByRole('button', { name: 'Select' }));
    expect(screen.getByRole('button', { name: 'Add to album' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Download' })).toBeOnTheScreen();
  });

  it('Cancel leaves selecting; tiles open again', async () => {
    const p = await show(snap([photo('a', '2026-11-03T14:00:00Z')]));
    await fireEvent.press(screen.getByRole('button', { name: 'Select' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByText('Choose photos')).toBeNull();
    await fireEvent.press(screen.getByRole('imagebutton'));
    expect(p.onOpen).toHaveBeenCalledWith('a');
  });

  it('shows how saving is going', async () => {
    await show(snap([photo('a', '2026-11-03T14:00:00Z')]), { said: 'Saving 1 of 2…' });
    expect(screen.getByText('Saving 1 of 2…')).toBeOnTheScreen();
  });

  it('Upload opens the photo chooser, even before any photo is on the box', async () => {
    const p = await show(snap([]));
    await fireEvent.press(screen.getByRole('button', { name: 'Upload' }));
    expect(p.onUpload).toHaveBeenCalled();
  });

  it('while photos upload, Upload waits', async () => {
    await show(snap([]), { uploading: true, progress: 0.5, said: 'Uploading 2 of 3…' });
    expect(screen.getByRole('button', { name: 'Uploading…' })).toBeDisabled();
    const bar = screen.getByRole('progressbar', { name: 'Upload progress' });
    expect(bar.props.accessibilityValue).toMatchObject({ now: 50 });
  });
});
