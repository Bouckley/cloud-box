import { fireEvent, render, screen } from '@testing-library/react-native';
import { AutoBackupScreen } from './AutoBackup';

const mockReplace = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: mockReplace }) }));
const mockSet = jest.fn<Promise<void>, [boolean]>(async () => {});
jest.mock('../backup/autoBackup', () => ({ setAutoBackup: (on: boolean) => mockSet(on) }));
const mockBackUpNow = jest.fn();
jest.mock('../session', () => ({ useSession: () => ({ backUpNow: mockBackUpNow }) }));

beforeEach(() => jest.clearAllMocks());

describe('AutoBackupScreen', () => {
  it('asks once whether to back up by itself, saying when it runs', async () => {
    await render(<AutoBackupScreen />);
    expect(screen.getByRole('header', { name: 'Back up automatically?' })).toBeOnTheScreen();
    expect(
      screen.getByText(
        'On your home Wi-Fi, mostly at night while charging. You can turn this off on the Backup page.',
      ),
    ).toBeOnTheScreen();
  });

  it('Turn on: saves it, starts backing up, and goes to Photos', async () => {
    await render(<AutoBackupScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Turn on' }));
    expect(mockSet).toHaveBeenCalledWith(true);
    expect(mockBackUpNow).toHaveBeenCalled();
    expect(mockReplace).toHaveBeenCalledWith('/photos');
  });

  it('Not now: saves off, no backup, and goes to Photos', async () => {
    await render(<AutoBackupScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Not now' }));
    expect(mockSet).toHaveBeenCalledWith(false);
    expect(mockBackUpNow).not.toHaveBeenCalled();
    expect(mockReplace).toHaveBeenCalledWith('/photos');
  });
});
