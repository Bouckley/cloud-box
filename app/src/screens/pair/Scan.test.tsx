import { pairLink } from '@cloudbox/core';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';
import { ScanScreen } from './Scan';

const mockReplace = jest.fn();
const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, back: mockBack }),
}));

type Perm = { granted: boolean; canAskAgain: boolean } | null;
let mockPerm: Perm = { granted: true, canAskAgain: true };
const mockRequest = jest.fn();
let mockOnScan: ((r: { data: string }) => void) | undefined;
jest.mock('expo-camera', () => {
  const { View } = jest.requireActual('react-native');
  return {
    useCameraPermissions: () => [mockPerm, mockRequest],
    CameraView: (p: {
      onBarcodeScanned?: (r: { data: string }) => void;
      barcodeScannerSettings?: { barcodeTypes: string[] };
      style?: object;
    }) => {
      mockOnScan = p.onBarcodeScanned;
      return (
        <View
          testID="camera"
          style={p.style}
          accessibilityHint={p.barcodeScannerSettings?.barcodeTypes.join()}
        />
      );
    },
  };
});

const LINK = pairLink({
  v: 1,
  addresses: ['192.168.1.20:8443'],
  certSha256: 'ab'.repeat(32),
  code: 'Q2xvdWRCb3gtcGFpcmluZy1jb2RlXzEyMzQ1Njc4OWE',
});

beforeEach(() => {
  mockPerm = { granted: true, canAskAgain: true };
  mockReplace.mockClear();
  mockRequest.mockClear();
  mockOnScan = undefined;
});

async function scan(data: string) {
  await act(async () => mockOnScan?.({ data }));
}

describe('ScanScreen', () => {
  it('scans QR codes only, with the hint and a Back button', async () => {
    await render(<ScanScreen />);
    expect(screen.getByTestId('camera').props.accessibilityHint).toBe('qr');
    expect(screen.getByText('Point the camera at the code on your computer.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Back' })).toHaveStyle({ minHeight: 48 });
  });

  it('the camera fills the screen, with four corners to line the code up in', async () => {
    await render(<ScanScreen />);
    expect(screen.getByTestId('camera')).toHaveStyle({
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
    });
    const hidden = { includeHiddenElements: true };
    const guide = screen.getByTestId('viewfinder', hidden);
    expect(guide.props.style).toEqual(
      expect.objectContaining({ width: expect.any(Number), height: expect.any(Number) }),
    );
    expect(guide.props.style.width).toBe(guide.props.style.height);
    expect(screen.getAllByTestId(/^corner-/, hidden)).toHaveLength(4);
  });

  it('a pair link goes on to the password, once', async () => {
    await render(<ScanScreen />);
    await scan(LINK);
    await scan(LINK);
    expect(mockReplace).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledWith({
      pathname: '/pair/password',
      params: { link: LINK },
    });
  });

  it('another QR code says so and keeps scanning', async () => {
    await render(<ScanScreen />);
    await scan('https://example.com');
    expect(
      screen.getByText("That isn't a Cloud Box code. Scan the code under Box › Add a device."),
    ).toBeOnTheScreen();
    expect(mockReplace).not.toHaveBeenCalled();
    await scan(LINK);
    expect(mockReplace).toHaveBeenCalledTimes(1);
  });

  it('a code from a newer version asks for an app update', async () => {
    await render(<ScanScreen />);
    await scan(LINK.replace('v=1', 'v=2'));
    expect(
      screen.getByText('This code is for a newer version of Cloud Box. Update the app.'),
    ).toBeOnTheScreen();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('asks for the camera when it may', async () => {
    mockPerm = { granted: false, canAskAgain: true };
    await render(<ScanScreen />);
    expect(mockRequest).toHaveBeenCalled();
    expect(screen.queryByTestId('camera')).toBeNull();
  });

  it('camera refused: says so and offers Settings', async () => {
    mockPerm = { granted: false, canAskAgain: false };
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    await render(<ScanScreen />);
    expect(screen.queryByTestId('camera')).toBeNull();
    expect(screen.getByText("Cloud Box can't use the camera.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Open Settings' }));
    expect(openSettings).toHaveBeenCalled();
  });
});
