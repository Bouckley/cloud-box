import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { PhoneAsset } from '../../backup/assets';
import type { PassResult } from '../../backup/runner';
import { ChoosePhotosView, resultText } from './ChoosePhotos';

const asset = (id: string, over: Partial<PhoneAsset> = {}): PhoneAsset => ({
  id,
  mediaType: 'photo',
  creationTime: new Date('2026-10-01T10:00:00Z').getTime(),
  modificationTime: 0,
  isFavorite: false,
  isLivePhoto: false,
  width: 4,
  height: 3,
  durationMs: null,
  ...over,
});

const done = (over: Partial<PassResult> = {}): PassResult => ({
  uploaded: 0,
  skipped: 0,
  failed: 0,
  stoppedEarly: false,
  ...over,
});

async function show(over: Partial<Parameters<typeof ChoosePhotosView>[0]> = {}) {
  const props = {
    assets: [asset('A1'), asset('A2', { mediaType: 'video' as const }), asset('A3')],
    onBox: new Set(['A3']),
    onUpload: jest.fn(async (ids: string[]) => done({ uploaded: ids.length })),
    onClose: jest.fn(),
    ...over,
  };
  await render(<ChoosePhotosView {...props} />);
  return props;
}

const tap = async (name: string | RegExp) => {
  await act(async () => {
    await fireEvent.press(screen.getByRole('button', { name }));
  });
};
const PHOTO = /^Photo, .*2026$/;
const VIDEO = /^Video, /;
const choose = async (name: RegExp) => {
  await act(async () => {
    await fireEvent.press(screen.getByRole('imagebutton', { name }));
  });
};

describe('ChoosePhotosView', () => {
  it('shows this iPhone’s photos; ones on the box are marked and can’t be chosen', async () => {
    await show();
    expect(screen.getByRole('header', { name: 'Upload photos' })).toBeOnTheScreen();
    expect(
      screen.getByText('Choose photos and videos from this iPhone to put on your box.'),
    ).toBeOnTheScreen();
    expect(screen.getByRole('imagebutton', { name: /^Photo, .*2026$/ })).toBeOnTheScreen();
    expect(screen.getByRole('imagebutton', { name: /^Video, / })).toBeOnTheScreen();
    expect(screen.getByRole('imagebutton', { name: /, on your box$/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Upload' })).toBeDisabled();
  });

  it('choose two, upload them, and say so', async () => {
    const p = await show();
    await choose(PHOTO);
    await choose(VIDEO);
    expect(screen.getByRole('imagebutton', { name: /^Photo, .*2026$/ })).toBeSelected();
    await tap('Upload 2');
    expect(p.onUpload).toHaveBeenCalledWith(['A1', 'A2']);
    expect(screen.getByText('Uploaded 2 photos to your box.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Upload' })).toBeDisabled();
  });

  it('tapping a chosen one again unchooses it', async () => {
    await show();
    await choose(PHOTO);
    await choose(PHOTO);
    expect(screen.getByRole('button', { name: 'Upload' })).toBeDisabled();
  });

  it('while it uploads, the button says so', async () => {
    let finish: (r: PassResult) => void = () => {};
    await show({ onUpload: jest.fn(() => new Promise<PassResult>((r) => (finish = r))) });
    await choose(PHOTO);
    await tap('Upload 1');
    expect(screen.getByRole('button', { name: 'Uploading…' })).toBeDisabled();
    await act(async () => finish(done({ uploaded: 1 })));
    expect(screen.getByText('Uploaded 1 photo to your box.')).toBeOnTheScreen();
  });

  it('opening, and an iPhone with no photos', async () => {
    await show({ assets: null });
    expect(screen.getByText('Opening your photos…')).toBeOnTheScreen();
    await show({ assets: [] });
    expect(screen.getByText('No photos on this iPhone')).toBeOnTheScreen();
  });

  it('Back closes', async () => {
    const p = await show();
    await tap('Back');
    expect(p.onClose).toHaveBeenCalled();
  });
});

describe('resultText', () => {
  it('says what went up and what didn’t', () => {
    expect(resultText(done({ uploaded: 3 }), 3, null)).toBe('Uploaded 3 photos to your box.');
    expect(resultText(done({ uploaded: 0, skipped: 1 }), 1, null)).toBe(
      "It's already on your box.",
    );
    expect(resultText(done({ uploaded: 1, failed: 2 }), 3, null)).toBe(
      "Uploaded 1 photo to your box. Couldn't upload 2 photos. Try again.",
    );
  });

  it('stopped early says why', () => {
    expect(resultText(done({ stoppedEarly: true }), 2, 'wifi')).toBe(
      'Connect to your home Wi-Fi, then try again.',
    );
    expect(resultText(done({ uploaded: 1, stoppedEarly: true }), 2, 'box')).toBe(
      "Uploaded 1 photo to your box. Can't reach your box. Try again.",
    );
    expect(resultText(done({ stoppedEarly: true }), 2, null)).toBe(
      'Stopped before finishing. Try again.',
    );
  });

  it('a failure to start says so', () => {
    expect(resultText(null, 2, null)).toBe("Couldn't upload them. Try again.");
  });
});
