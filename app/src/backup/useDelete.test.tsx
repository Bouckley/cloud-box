import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { photo } from '../../test/photos';
import type { RemoveDeps } from './removeFromPhone';
import { useDelete } from './useDelete';

jest.mock('./removeFromPhone', () => ({
  removability: jest.fn(),
  removeFromPhone: jest.fn(),
  moveToTrash: jest.fn(),
}));
jest.mock('./sharedLibrary', () => ({ setSharedLibrary: jest.fn(async () => {}) }));
const m = jest.requireMock('./removeFromPhone') as Record<string, jest.Mock>;

const items = ['a', 'b', 'c'].map((id) => photo(id, '2026-01-01T10:00:00Z'));
const deps = async () => ({}) as RemoveDeps;

function Harness() {
  const del = useDelete(deps);
  return (
    <>
      <Text onPress={() => void del.start(items)}>start</Text>
      <Text testID="said">{del.said}</Text>
      {del.sheet}
    </>
  );
}

beforeEach(() => Object.values(m).forEach((f) => f.mockReset()));

async function open() {
  await render(<Harness />);
  await act(async () => {
    await fireEvent.press(screen.getByText('start'));
  });
}

describe('useDelete', () => {
  it('asks about all of them, saying how many stay on the iPhone', async () => {
    m.removability!.mockResolvedValue({ removable: ['a', 'b'], reason: 'not_replicated' });
    await open();
    expect(screen.getByRole('header', { name: 'Delete 3 photos?' })).toBeOnTheScreen();
    expect(
      screen.getByText(
        "They stay safe on your box. 1 can't come off this iPhone yet, so it stays.",
      ),
    ).toBeOnTheScreen();
    expect(m.removability).toHaveBeenCalledWith(['a', 'b', 'c'], expect.anything());
  });

  it('Remove from iPhone takes off those it can and says so', async () => {
    m.removability!.mockResolvedValue({ removable: ['a', 'b', 'c'], reason: null });
    m.removeFromPhone!.mockResolvedValue({ removed: 3, kept: 0, reason: null });
    await open();
    await act(async () => {
      await fireEvent.press(screen.getByRole('button', { name: /^Remove from iPhone/ }));
    });
    expect(m.removeFromPhone).toHaveBeenCalledWith(['a', 'b', 'c'], expect.anything());
    expect(screen.getByTestId('said')).toHaveTextContent('Removed 3 photos from this iPhone.');
    expect(screen.queryByRole('header', { name: 'Delete 3 photos?' })).toBeNull();
  });

  it('none can come off: Remove is unavailable, with why', async () => {
    m.removability!.mockResolvedValue({ removable: [], reason: 'not_replicated' });
    await open();
    expect(screen.getByText('Not on the backup copy yet')).toBeOnTheScreen();
  });

  it('Move to Trash moves them all and says so', async () => {
    m.removability!.mockResolvedValue({ removable: [], reason: 'not_on_phone' });
    m.moveToTrash!.mockResolvedValue(undefined);
    await open();
    await act(async () => {
      await fireEvent.press(screen.getByRole('button', { name: /^Move to Trash/ }));
    });
    expect(m.moveToTrash).toHaveBeenCalledWith(['a', 'b', 'c'], expect.anything());
    expect(screen.getByTestId('said')).toHaveTextContent('Moved 3 photos to Trash.');
  });
});
