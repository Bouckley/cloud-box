import type { ItemView } from '@cloudbox/core';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { photo } from '../../../test/photos';
import type { Thumbs } from '../../thumbs';
import { claimsSwipeDown, closesOnRelease, Viewer, viewerWhen } from './Viewer';

jest.mock('../../places/placeName', () => ({
  usePlaceName: (p?: { lat: number }) => (p?.lat === 50.8225 ? 'Brighton, United Kingdom' : null),
}));

jest.mock('../../live/LivePlayer', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    LivePlayer: ({ uri, onEnd }: { uri: string; onEnd: () => void }) => (
      <Text testID="live-player" onPress={onEnd}>
        {uri}
      </Text>
    ),
  };
});

/** Swipes the viewer to the photo at `index`, as the list reports it. */
function swipeTo(index: number) {
  const list = screen.container.queryAll(
    (n: { props: Record<string, unknown> }) => typeof n.props.onViewableItemsChanged === 'function',
  )[0]!;
  (list.props.onViewableItemsChanged as (e: unknown) => void)({ viewableItems: [{ index }] });
}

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

  it('Download saves the photo on screen', async () => {
    const items = [photo('a', '2026-11-01T10:00:00Z'), photo('b', '2026-10-01T10:00:00Z')];
    const p = await show(items, true, { startId: 'b' });
    await fireEvent.press(screen.getByRole('button', { name: 'Download' }));
    expect(p.onSave).toHaveBeenCalledWith(expect.objectContaining({ id: 'b' }));
  });

  it('shows how saving is going', async () => {
    await show([photo('a', '2026-11-01T10:00:00Z')], true, { said: 'Saving 1 of 1…' });
    expect(screen.getByText('Saving 1 of 1…')).toBeOnTheScreen();
  });

  it('Download becomes a check mark when saved, with no line that moves the photo', async () => {
    const { rerender } = await render(
      <Viewer
        items={[photo('a', '2026-11-01T10:00:00Z')]}
        startId="a"
        backupOk
        previews={none}
        thumbs={none}
        onFavourite={jest.fn()}
        onDelete={jest.fn()}
        onSave={jest.fn()}
        onAlbum={jest.fn()}
        onClose={jest.fn()}
        download="saving"
      />,
    );
    expect(screen.getByRole('button', { name: 'Downloading…' })).toBeDisabled();
    await rerender(
      <Viewer
        items={[photo('a', '2026-11-01T10:00:00Z')]}
        startId="a"
        backupOk
        previews={none}
        thumbs={none}
        onFavourite={jest.fn()}
        onDelete={jest.fn()}
        onSave={jest.fn()}
        onAlbum={jest.fn()}
        onClose={jest.fn()}
        download="saved"
      />,
    );
    expect(screen.getByRole('button', { name: 'Downloaded' })).toBeOnTheScreen();
    expect(screen.getByTestId('download-check')).toBeOnTheScreen();
  });

  it('the check mark stays with the photo that was downloaded', async () => {
    const items = [photo('a', '2026-11-01T10:00:00Z'), photo('b', '2026-10-01T10:00:00Z')];
    await show(items, true, { download: 'saved', downloadId: 'a' });
    expect(screen.getByRole('button', { name: 'Downloaded' })).toBeOnTheScreen();
    await act(async () => swipeTo(1));
    expect(screen.getByRole('button', { name: 'Download' })).toBeEnabled();
  });

  it('the bars float over the photo, so words appearing never move it', async () => {
    await show([photo('a', '2026-11-01T10:00:00Z')], true, { said: "Couldn't save it." });
    const floats = (text: string | RegExp) => {
      // The bar holding this text: its nearest positioned ancestor.
      type Node = { props: { style?: unknown }; parent: Node | null };
      let n: Node | null = screen.getByText(text) as unknown as Node;
      while (n) {
        const s = StyleSheet.flatten(n.props.style as never) as { position?: string } | undefined;
        if (s?.position === 'absolute') return true;
        n = n.parent;
      }
      return false;
    };
    expect(floats(/backup copy/)).toBe(true);
    expect(floats("Couldn't save it.")).toBe(true);
  });

  it('shows the day and time it was taken at the top', async () => {
    await show([photo('a', '2026-11-01T10:00:00Z')], true);
    const when = viewerWhen(photo('a', '2026-11-01T10:00:00Z'));
    const header = screen.getByRole('header');
    expect(header).toHaveTextContent(when.day, { exact: false });
    expect(header).toHaveTextContent(when.time, { exact: false });
  });
});

describe('where it was taken', () => {
  it('shows the town and country beside the time', async () => {
    const at = photo('a', '2026-11-01T10:00:00Z');
    at.meta = { ...at.meta!, place: { lat: 50.8225, lon: -0.1372 } };
    await show([at], true);
    expect(screen.getByRole('header')).toHaveTextContent('Brighton, United Kingdom', {
      exact: false,
    });
  });

  it('no place: just the time', async () => {
    await show([photo('a', '2026-11-01T10:00:00Z')], true);
    expect(screen.getByRole('header')).not.toHaveTextContent('·', { exact: false });
  });
});

describe('viewerWhen', () => {
  it('the full day, and the time apart', () => {
    expect(
      viewerWhen(photo('a', '2026-11-01T10:05:00Z'), { locale: 'en-US', timeZone: 'UTC' }),
    ).toEqual({ day: 'Sunday, November 1, 2026', time: '10:05 AM' });
  });
});

describe('swipe down to close', () => {
  it('takes a clearly downward drag, never a sideways one or an upward one', () => {
    expect(claimsSwipeDown(2, 20)).toBe(true);
    expect(claimsSwipeDown(30, 20)).toBe(false); // mostly sideways: the next photo
    expect(claimsSwipeDown(0, -30)).toBe(false); // upward
    expect(claimsSwipeDown(0, 4)).toBe(false); // a tap's wobble
  });

  it('closes past the threshold or on a flick; else springs back', () => {
    expect(closesOnRelease(150, 0.1)).toBe(true);
    expect(closesOnRelease(40, 1.2)).toBe(true);
    expect(closesOnRelease(60, 0.2)).toBe(false);
    expect(closesOnRelease(150, -1)).toBe(false); // dragged down, then flung back up
  });

  it('VoiceOver’s escape gesture closes it', async () => {
    const p = await show([photo('a', '2026-11-01T10:00:00Z')], true);
    // Called directly: the testing library skips events on a view that
    // declines touch starts, as this swipe surface does.
    await act(async () => screen.getByTestId('viewer').props.onAccessibilityEscape());
    expect(p.onClose).toHaveBeenCalled();
  });
});

describe('Live Photos', () => {
  const livePhoto = () =>
    photo('a', '2026-11-01T10:00:00Z', {
      blobs: { original: { id: 'o', size: 3 }, live: { id: 'l', size: 3 } },
    });
  const clip = () => {
    const release = jest.fn();
    return { onLive: jest.fn(async () => ({ uri: 'file:///clip.mov', release })), release };
  };

  it('holding plays the motion; letting go stops it and deletes the clip', async () => {
    const c = clip();
    await show([livePhoto()], true, { onLive: c.onLive });
    // In the top bar's right corner, opposite Close: never under the date.
    expect(within(screen.getByTestId('top-bar')).getByText('LIVE')).toBeOnTheScreen();
    const page = screen.getByRole('image', { name: /Live Photo/ });
    await act(async () => fireEvent(page, 'longPress'));
    expect(c.onLive).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }));
    expect(screen.getByTestId('live-player')).toHaveTextContent('file:///clip.mov');
    await act(async () => fireEvent(page, 'pressOut'));
    expect(screen.queryByTestId('live-player')).toBeNull();
    expect(c.release).toHaveBeenCalled();
  });

  it('let go before the clip is ready: it never plays, and is deleted', async () => {
    let ready: (v: { uri: string; release: () => void }) => void = () => {};
    const release = jest.fn();
    const onLive = jest.fn(
      () => new Promise<{ uri: string; release: () => void }>((r) => (ready = r)),
    );
    await show([livePhoto()], true, { onLive });
    const page = screen.getByRole('image', { name: /Live Photo/ });
    await act(async () => fireEvent(page, 'longPress'));
    await act(async () => fireEvent(page, 'pressOut'));
    await act(async () => ready({ uri: 'file:///late.mov', release }));
    expect(screen.queryByTestId('live-player')).toBeNull();
    expect(release).toHaveBeenCalled();
  });

  it('hold, let go and hold again before the clip is ready: one plays, none is left', async () => {
    const pending: ((v: { uri: string; release: () => void }) => void)[] = [];
    const onLive = jest.fn(
      () => new Promise<{ uri: string; release: () => void }>((r) => pending.push(r)),
    );
    await show([livePhoto()], true, { onLive });
    const page = screen.getByRole('image', { name: /Live Photo/ });
    await act(async () => fireEvent(page, 'longPress'));
    await act(async () => fireEvent(page, 'pressOut'));
    await act(async () => fireEvent(page, 'longPress'));
    const first = jest.fn();
    const second = jest.fn();
    await act(async () => pending[0]!({ uri: 'file:///1.mov', release: first }));
    await act(async () => pending[1]!({ uri: 'file:///2.mov', release: second }));
    expect(screen.getAllByTestId('live-player')).toHaveLength(1);
    expect(screen.getByTestId('live-player')).toHaveTextContent('file:///2.mov');
    expect(first).toHaveBeenCalled();
    await act(async () => fireEvent(page, 'pressOut'));
    expect(second).toHaveBeenCalled();
  });

  it('swiping to another photo stops the clip and deletes it', async () => {
    const c = clip();
    const items = [livePhoto(), photo('b', '2026-10-01T10:00:00Z')];
    const p = await show(items, true, { onLive: c.onLive });
    const page = screen.getByRole('image', { name: /Live Photo/ });
    await act(async () =>
      page.props.onAccessibilityAction({ nativeEvent: { actionName: 'play' } }),
    );
    expect(screen.getByTestId('live-player')).toBeOnTheScreen();
    await act(async () => swipeTo(1));
    expect(screen.queryByTestId('live-player')).toBeNull();
    expect(c.release).toHaveBeenCalled();
    expect(p.onClose).not.toHaveBeenCalled();
  });

  it('VoiceOver: an action plays it through to the end', async () => {
    const c = clip();
    await show([livePhoto()], true, { onLive: c.onLive });
    const page = screen.getByRole('image', { name: /Live Photo/ });
    expect(page.props.accessibilityActions).toContainEqual({
      name: 'play',
      label: 'Play Live Photo',
    });
    await act(async () =>
      page.props.onAccessibilityAction({ nativeEvent: { actionName: 'play' } }),
    );
    expect(screen.getByTestId('live-player')).toBeOnTheScreen();
    // The clip ends: back to the still.
    await act(async () => fireEvent.press(screen.getByTestId('live-player')));
    expect(screen.queryByTestId('live-player')).toBeNull();
    expect(c.release).toHaveBeenCalled();
  });

  it('a plain photo has no LIVE badge and nothing to hold', async () => {
    const c = clip();
    await show([photo('a', '2026-11-01T10:00:00Z')], true, { onLive: c.onLive });
    expect(screen.queryByText('LIVE')).toBeNull();
    expect(screen.queryByRole('image', { name: /Live Photo/ })).toBeNull();
  });
});
