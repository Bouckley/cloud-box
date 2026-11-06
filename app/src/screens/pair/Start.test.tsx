import { fireEvent, render, screen } from '@testing-library/react-native';
import { StartScreen } from './Start';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));

beforeEach(() => mockPush.mockClear());

describe('StartScreen', () => {
  it('says where the code is and offers to scan it', async () => {
    await render(<StartScreen revoked={false} />);
    expect(screen.getByRole('header', { name: 'Connect to your box' })).toBeOnTheScreen();
    expect(
      screen.getByText('On your computer, open Cloud Box and go to Box › Add a device.'),
    ).toBeOnTheScreen();
    const scan = screen.getByRole('button', { name: 'Scan the code' });
    expect(scan).toHaveStyle({ minHeight: 48 });
    await fireEvent.press(scan);
    expect(mockPush).toHaveBeenCalledWith('/pair/scan');
    expect(screen.queryByText('This iPhone was removed from your box.')).toBeNull();
  });

  it('a revoked phone says so, and how to connect again', async () => {
    await render(<StartScreen revoked />);
    expect(screen.getByText('This iPhone was removed from your box.')).toBeOnTheScreen();
    expect(
      screen.getByText('Connect it again from Box › Add a device on your computer.'),
    ).toBeOnTheScreen();
  });
});
