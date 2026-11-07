import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert, type AlertButton } from 'react-native';
import { FreeUpSpaceView } from './FreeUpSpace';

/** Answers the next native alert by pressing the named button. */
function answer(button: string) {
  return jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons?: AlertButton[]) => {
    buttons?.find((b) => b.text === button)?.onPress?.();
  });
}

async function show(over: Partial<Parameters<typeof FreeUpSpaceView>[0]> = {}) {
  const props = {
    plan: jest.fn(async () => ({ count: 2140 })),
    remove: jest.fn(async () => ({ removed: 2140, kept: 0 })),
    sharedLibrary: false as boolean | null,
    onAnswerShared: jest.fn(async () => {}),
    onClose: jest.fn(),
    ...over,
  };
  await render(<FreeUpSpaceView {...props} />);
  return props;
}

afterEach(() => jest.restoreAllMocks());

describe('FreeUpSpaceView', () => {
  it('says what it will remove and what stays, before iOS asks', async () => {
    await show();
    expect(screen.getByRole('header', { name: 'Free up space' })).toBeOnTheScreen();
    expect(
      await screen.findByText(
        'Remove 2,140 photos from your iPhone and iCloud. They stay safe on your box.',
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('Photos from the last 30 days and your Favourites stay on this iPhone.'),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Remove 2,140 photos' })).toBeOnTheScreen();
  });

  it('one photo reads as one', async () => {
    await show({ plan: jest.fn(async () => ({ count: 1 })) });
    expect(
      await screen.findByText(
        'Remove 1 photo from your iPhone and iCloud. It stays safe on your box.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Remove 1 photo' })).toBeOnTheScreen();
  });

  it('nothing to remove: says why, no button', async () => {
    await show({ plan: jest.fn(async () => ({ count: 0 })) });
    expect(
      await screen.findByText(
        "Nothing to remove yet. Photos can be removed once they're on the backup copy.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^Remove/ })).toBeNull();
  });

  it('after removing: how many, and where they went', async () => {
    let finish: (r: { removed: number; kept: number }) => void = () => {};
    const p = await show({ remove: jest.fn(() => new Promise((r) => (finish = r))) });
    await fireEvent.press(await screen.findByRole('button', { name: 'Remove 2,140 photos' }));
    expect(screen.getByRole('button', { name: 'Removing…' })).toBeDisabled();
    await act(async () => finish({ removed: 2139, kept: 1 }));
    expect(p.remove).toHaveBeenCalledTimes(1);
    expect(
      screen.getByText(
        "Removed 2,139 photos. They're in Recently Deleted on this iPhone for 30 days.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^Remove/ })).toBeNull();
  });

  it('declined in the iOS prompt: the plan is shown again', async () => {
    const p = await show({ remove: jest.fn(async () => ({ removed: 0, kept: 2140 })) });
    await fireEvent.press(await screen.findByRole('button', { name: 'Remove 2,140 photos' }));
    expect(await screen.findByRole('button', { name: 'Remove 2,140 photos' })).toBeOnTheScreen();
    expect(p.plan).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(/^Removed/)).toBeNull();
  });

  it('asks about a Shared Library first; No goes on to remove', async () => {
    const alert = answer("No, I don't");
    const p = await show({ sharedLibrary: null });
    await fireEvent.press(await screen.findByRole('button', { name: 'Remove 2,140 photos' }));
    expect(alert.mock.calls[0][0]).toBe('Do you use an iCloud Shared Library?');
    await screen.findByText(/^Removed 2,140 photos/);
    expect(p.onAnswerShared).toHaveBeenCalledWith(false);
  });

  it('a Shared Library user: nothing is removed, and the page says so', async () => {
    answer('Yes, I do');
    const p = await show({ sharedLibrary: null });
    await fireEvent.press(await screen.findByRole('button', { name: 'Remove 2,140 photos' }));
    expect(
      await screen.findByText(/Cloud Box won't remove photos from this iPhone/),
    ).toBeOnTheScreen();
    expect(p.onAnswerShared).toHaveBeenCalledWith(true);
    expect(p.remove).not.toHaveBeenCalled();
  });

  it('already said they use one: no button', async () => {
    const p = await show({ sharedLibrary: true });
    expect(
      await screen.findByText(/Cloud Box won't remove photos from this iPhone/),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^Remove/ })).toBeNull();
    expect(p.plan).not.toHaveBeenCalled();
  });

  it('a failure says so and can try again', async () => {
    const plan = jest.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValue({ count: 3 });
    await show({ plan });
    expect(await screen.findByText('Something went wrong. Try again.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('button', { name: 'Remove 3 photos' })).toBeOnTheScreen();
  });
});
