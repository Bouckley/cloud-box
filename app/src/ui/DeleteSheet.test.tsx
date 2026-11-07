import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { DeleteSheet, type DeleteSheetProps } from './DeleteSheet';

async function show(over: Partial<DeleteSheetProps> = {}) {
  const props: DeleteSheetProps = {
    count: 1,
    reason: null,
    onRemove: jest.fn(async () => {}),
    onTrash: jest.fn(async () => {}),
    onAnswerShared: jest.fn(async () => {}),
    onClose: jest.fn(),
    ...over,
  };
  await render(<DeleteSheet {...props} />);
  return props;
}

const REMOVE = /^Remove from iPhone and iCloud/;
const TRASH = /^Move to Trash/;

describe('DeleteSheet', () => {
  it('asks about one photo or several, with both choices explained', async () => {
    await show();
    expect(screen.getByRole('header', { name: 'Delete this photo?' })).toBeOnTheScreen();
    expect(screen.getByText('It stays safe on your box.')).toBeOnTheScreen();
    expect(
      screen.getByText(
        "It's removed from your box too. You can restore it from Trash for 30 days.",
      ),
    ).toBeOnTheScreen();
    await show({ count: 3 });
    expect(screen.getByRole('header', { name: 'Delete 3 photos?' })).toBeOnTheScreen();
    expect(screen.getByText('They stay safe on your box.')).toBeOnTheScreen();
    expect(
      screen.getByText(
        "They're removed from your box too. You can restore them from Trash for 30 days.",
      ),
    ).toBeOnTheScreen();
  });

  it('several, some can’t come off yet: says how many stay', async () => {
    await show({ count: 5, kept: 2 });
    expect(
      screen.getByText(
        "They stay safe on your box. 2 can't come off this iPhone yet, so they stay.",
      ),
    ).toBeOnTheScreen();
    await show({ count: 5, kept: 1 });
    expect(
      screen.getByText(
        "They stay safe on your box. 1 can't come off this iPhone yet, so it stays.",
      ),
    ).toBeOnTheScreen();
  });

  it('sheet focus starts on Cancel', async () => {
    const focus = jest
      .spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
      .mockImplementation(() => {});
    await show();
    await act(async () => {});
    expect(focus).toHaveBeenCalledWith(expect.anything(), 'focus');
    const target = focus.mock.calls[0]![0] as unknown as { props: { accessibilityLabel?: string } };
    expect(target.props.accessibilityLabel).toBe('Cancel');
    focus.mockRestore();
  });

  it.each([
    ['not_replicated', 'Not on the backup copy yet'],
    ['not_on_phone', 'Not on this iPhone'],
    ['shared', 'Shared library photo'],
  ] as const)('remove unavailable (%s) says why', async (reason, why) => {
    const p = await show({ reason });
    const remove = screen.getByRole('button', { name: REMOVE });
    expect(remove).toBeDisabled();
    expect(screen.getByText(why)).toBeOnTheScreen();
    await fireEvent.press(remove);
    expect(p.onRemove).not.toHaveBeenCalled();
  });

  it('Remove and Move to Trash do their thing, then close', async () => {
    const p = await show();
    await fireEvent.press(screen.getByRole('button', { name: REMOVE }));
    expect(p.onRemove).toHaveBeenCalled();
    expect(p.onClose).toHaveBeenCalled();
    const q = await show();
    await fireEvent.press(screen.getByRole('button', { name: TRASH }));
    expect(q.onTrash).toHaveBeenCalled();
  });

  it('a removal the box refuses on the recheck stays open and says why', async () => {
    const p = await show({ onRemove: jest.fn(async () => 'not_replicated' as const) });
    await fireEvent.press(screen.getByRole('button', { name: REMOVE }));
    expect(p.onClose).not.toHaveBeenCalled();
    expect(screen.getByText('Not on the backup copy yet')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: REMOVE })).toBeDisabled();
  });

  it('asks once about a Shared Library before the first removal', async () => {
    const p = await show({ reason: 'ask_shared' });
    await fireEvent.press(screen.getByRole('button', { name: REMOVE }));
    expect(p.onRemove).not.toHaveBeenCalled();
    expect(
      screen.getByRole('header', { name: 'Do you use an iCloud Shared Library?' }),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: "No, I don't" }));
    expect(p.onAnswerShared).toHaveBeenCalledWith(false);
    expect(p.onRemove).toHaveBeenCalled();
  });

  it('a Shared Library user keeps their photos on the phone', async () => {
    const p = await show({ reason: 'ask_shared' });
    await fireEvent.press(screen.getByRole('button', { name: REMOVE }));
    await fireEvent.press(screen.getByRole('button', { name: 'Yes, I do' }));
    expect(p.onAnswerShared).toHaveBeenCalledWith(true);
    expect(p.onRemove).not.toHaveBeenCalled();
    expect(p.onClose).toHaveBeenCalled();
  });

  it('a failure says so and keeps the sheet open', async () => {
    const p = await show({
      onTrash: jest.fn(async () => {
        throw new Error('offline');
      }),
    });
    await fireEvent.press(screen.getByRole('button', { name: TRASH }));
    expect(screen.getByText('Something went wrong. Try again.')).toBeOnTheScreen();
    expect(p.onClose).not.toHaveBeenCalled();
  });
});
