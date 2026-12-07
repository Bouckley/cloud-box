import type { TrashView } from '@cloudbox/core';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Alert, type AlertButton } from 'react-native';
import { photo } from '../../test/photos';
import type { Thumbs } from '../thumbs';
import { TrashList } from './Trash';

const thumbs: Thumbs = { get: async () => null, peek: () => undefined, size: () => 0 };
const tv = (id: string, daysLeft: number): TrashView => ({
  item: photo(id, '2026-10-01T10:00:00Z', { trashedAt: new Date() }),
  daysLeft,
});

/** Answers the next native alert by pressing the named button. */
function answer(button: string) {
  return jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons?: AlertButton[]) => {
    buttons?.find((b) => b.text === button)?.onPress?.();
  });
}

async function show(items: TrashView[] | null, over = {}) {
  const props = {
    items,
    thumbs,
    onRestore: jest.fn(async () => {}),
    onDeleteForever: jest.fn(async () => {}),
    onClose: jest.fn(),
    onRetry: jest.fn(),
    ...over,
  };
  await render(<TrashList {...props} />);
  return props;
}

afterEach(() => jest.restoreAllMocks());

describe('TrashList', () => {
  it('empty: says what Trash is for', async () => {
    await show([]);
    expect(screen.getByRole('header', { name: 'Trash' })).toBeOnTheScreen();
    expect(screen.getByText('Trash is empty')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Photos and files you delete wait here for 30 days, then your box removes them.',
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Empty Trash' })).toBeNull();
  });

  it("a failed load says so, never 'Trash is empty', and can try again", async () => {
    const p = await show(null, { loadFailed: true });
    expect(screen.getByRole('alert')).toHaveTextContent(
      "Couldn't open Trash. Check your connection and try again.",
    );
    expect(screen.queryByText('Trash is empty')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(p.onRetry).toHaveBeenCalled();
  });

  it('rows show days left; Restore brings one back and says so', async () => {
    const p = await show([tv('a', 29), tv('b', 1), tv('c', 0)]);
    expect(screen.getByText('29 days left')).toBeOnTheScreen();
    expect(screen.getByText('1 day left')).toBeOnTheScreen();
    expect(screen.getByText('Less than a day left')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Restore a.jpg' }));
    expect(p.onRestore).toHaveBeenCalledWith('a');
    expect(screen.getByText('Restored a.jpg')).toBeOnTheScreen();
  });

  it('a failed restore says so', async () => {
    await show([tv('a', 3)], {
      onRestore: jest.fn(async () => {
        throw new Error('x');
      }),
    });
    await fireEvent.press(screen.getByRole('button', { name: 'Restore a.jpg' }));
    expect(screen.getByText("Couldn't restore a.jpg. Try again.")).toBeOnTheScreen();
  });

  it('Delete forever asks first; Cancel keeps it', async () => {
    const alert = answer('Cancel');
    const p = await show([tv('a', 3)]);
    await fireEvent.press(screen.getByRole('button', { name: 'Delete forever a.jpg' }));
    expect(alert).toHaveBeenCalledWith(
      "Delete forever? This can't be undone.",
      undefined,
      expect.any(Array),
    );
    expect(p.onDeleteForever).not.toHaveBeenCalled();
  });

  it('Delete forever, confirmed, deletes that item', async () => {
    answer('Delete forever');
    const p = await show([tv('a', 3), tv('b', 3)]);
    await fireEvent.press(screen.getByRole('button', { name: 'Delete forever b.jpg' }));
    expect(p.onDeleteForever).toHaveBeenCalledWith(['b']);
  });

  it('Empty Trash names the count and deletes everything once confirmed', async () => {
    const alert = answer('Empty Trash');
    const p = await show([tv('a', 3), tv('b', 3), tv('c', 3)]);
    await fireEvent.press(screen.getByRole('button', { name: 'Empty Trash' }));
    expect(alert).toHaveBeenCalledWith(
      'Empty Trash?',
      "Delete 3 items forever? This can't be undone.",
      expect.any(Array),
    );
    expect(p.onDeleteForever).toHaveBeenCalledWith(['a', 'b', 'c']);
  });

  it('the destructive buttons are marked destructive', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await show([tv('a', 3)]);
    await fireEvent.press(screen.getByRole('button', { name: 'Empty Trash' }));
    const buttons = alert.mock.calls[0]![2]!;
    expect(buttons.find((b) => b.text === 'Empty Trash')?.style).toBe('destructive');
    expect(buttons.find((b) => b.text === 'Cancel')?.style).toBe('cancel');
  });
});
