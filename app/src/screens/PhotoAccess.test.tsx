import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';
import { PhotoAccessScreen } from './PhotoAccess';

const mockReplace = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: mockReplace }) }));

let mockAnswer: { granted: boolean; accessPrivileges?: 'all' | 'limited' | 'none' };
const mockRequest = jest.fn(async () => mockAnswer);
jest.mock('expo-media-library', () => ({ requestPermissionsAsync: () => mockRequest() }));

beforeEach(() => {
  mockReplace.mockClear();
  mockRequest.mockClear();
});

const cont = () => fireEvent.press(screen.getByRole('button', { name: 'Continue' }));

describe('PhotoAccessScreen', () => {
  it('asks for full access in plain words', async () => {
    await render(<PhotoAccessScreen />);
    expect(screen.getByRole('header', { name: 'Back up all your photos' })).toBeOnTheScreen();
    expect(screen.getByText('Choose Allow Full Access so no photo is missed.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Continue' })).toHaveStyle({ minHeight: 48 });
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('full access: on to Photos', async () => {
    mockAnswer = { granted: true, accessPrivileges: 'all' };
    await render(<PhotoAccessScreen />);
    await cont();
    expect(mockReplace).toHaveBeenCalledWith('/auto-backup');
  });

  it('only some photos: says so, offers Settings, and Continue still goes on', async () => {
    mockAnswer = { granted: true, accessPrivileges: 'limited' };
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    await render(<PhotoAccessScreen />);
    await cont();
    expect(screen.getByText('Cloud Box can only see some of your photos.')).toBeOnTheScreen();
    expect(mockReplace).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Open Settings' }));
    expect(openSettings).toHaveBeenCalled();
    await cont();
    expect(mockReplace).toHaveBeenCalledWith('/auto-backup');
    expect(mockRequest).toHaveBeenCalledTimes(1);
  });

  it('no access is treated like only some', async () => {
    mockAnswer = { granted: false, accessPrivileges: 'none' };
    await render(<PhotoAccessScreen />);
    await cont();
    expect(screen.getByText('Cloud Box can only see some of your photos.')).toBeOnTheScreen();
  });
});
