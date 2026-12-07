import { act, renderHook } from '@testing-library/react-native';
import type { OpenedAsset } from '../backup/assets';
import type { PassResult } from '../backup/runner';
import { PickerMissing } from './pick';
import { uploadText, useUpload } from './useUpload';

const file = (name: string): OpenedAsset => ({
  file: { name } as never,
  cleanup: async () => {},
});
const result = (over: Partial<PassResult> = {}): PassResult => ({
  uploaded: 0,
  skipped: 0,
  failed: 0,
  stoppedEarly: false,
  ...over,
});

describe('useUpload', () => {
  it('picks, uploads, and says how it went', async () => {
    let finish: (r: PassResult) => void = () => {};
    const upload = jest.fn(() => new Promise<PassResult>((r) => (finish = r)));
    const { result: h } = await renderHook(() =>
      useUpload({
        pick: async () => ({ files: [file('a'), file('b')], unreadable: 0 }),
        upload,
        waiting: () => null,
      }),
    );
    await act(async () => h.current.start());
    expect(h.current.said).toBe('Uploading 1 of 2…');
    expect(h.current.busy).toBe(true);
    await act(async () => finish(result({ uploaded: 2 })));
    expect(h.current.said).toBe('Uploaded 2 photos to your box.');
    expect(h.current.busy).toBe(false);
  });

  it('shows progress as files and bytes go up', async () => {
    let tell: (p: { done: number; total: number; fraction: number }) => void = () => {};
    let finish: (r: PassResult) => void = () => {};
    const upload = jest.fn(
      (_f: OpenedAsset[], onProgress: typeof tell) =>
        new Promise<PassResult>((r) => {
          tell = onProgress;
          finish = r;
        }),
    );
    const { result: h } = await renderHook(() =>
      useUpload({
        pick: async () => ({ files: [file('a'), file('b'), file('c')], unreadable: 0 }),
        upload,
        waiting: () => null,
      }),
    );
    await act(async () => h.current.start());
    expect(h.current.progress).toBe(0);
    expect(h.current.said).toBe('Uploading 1 of 3…');
    await act(async () => tell({ done: 0, total: 3, fraction: 0.2 }));
    expect(h.current.progress).toBe(0.2);
    expect(h.current.said).toBe('Uploading 1 of 3…');
    await act(async () => tell({ done: 1, total: 3, fraction: 0.4 }));
    expect(h.current.said).toBe('Uploading 2 of 3…');
    await act(async () => finish(result({ uploaded: 3 })));
    expect(h.current.progress).toBeNull();
    expect(h.current.said).toBe('Uploaded 3 photos to your box.');
  });

  it('cancelled: nothing happens', async () => {
    const upload = jest.fn();
    const { result: h } = await renderHook(() =>
      useUpload({ pick: async () => null, upload, waiting: () => null }),
    );
    await act(async () => h.current.start());
    expect(upload).not.toHaveBeenCalled();
    expect(h.current.said).toBe('');
  });

  it('the upload throwing says so', async () => {
    const { result: h } = await renderHook(() =>
      useUpload({
        pick: async () => ({ files: [file('a')], unreadable: 0 }),
        upload: async () => Promise.reject(new Error('down')),
        waiting: () => null,
      }),
    );
    await act(async () => h.current.start());
    expect(h.current.said).toBe("Couldn't upload it. Try again.");
  });

  it('the picker failing to open says so', async () => {
    const { result: h } = await renderHook(() =>
      useUpload({
        pick: async () => Promise.reject(new Error('no')),
        upload: jest.fn(),
        waiting: () => null,
      }),
    );
    await act(async () => h.current.start());
    expect(h.current.said).toBe("Couldn't open your photos. Try again.");
  });

  it('an app build without the picker asks for the latest version', async () => {
    const { result: h } = await renderHook(() =>
      useUpload({
        pick: async () => Promise.reject(new PickerMissing()),
        upload: jest.fn(),
        waiting: () => null,
      }),
    );
    await act(async () => h.current.start());
    expect(h.current.said).toBe(
      'This version of Cloud Box can’t upload photos. Install the latest version, then try again.',
    );
  });
});

describe('uploadText', () => {
  it('says what went up and what didn’t', () => {
    expect(uploadText(result({ uploaded: 3 }), 3, 0, null)).toBe('Uploaded 3 photos to your box.');
    expect(uploadText(result({ uploaded: 1 }), 1, 0, null)).toBe('Uploaded 1 photo to your box.');
    expect(uploadText(result({ skipped: 1 }), 1, 0, null)).toBe("It's already on your box.");
    expect(uploadText(result({ skipped: 2 }), 2, 0, null)).toBe("They're already on your box.");
    expect(uploadText(result({ uploaded: 1, skipped: 1 }), 2, 0, null)).toBe(
      'Uploaded 1 photo to your box. 1 was already there.',
    );
    expect(uploadText(result({ uploaded: 1, failed: 2 }), 3, 0, null)).toBe(
      "Uploaded 1 photo to your box. Couldn't upload 2 photos. Try again.",
    );
    expect(uploadText(result({ uploaded: 1 }), 2, 1, null)).toBe(
      "Uploaded 1 photo to your box. Couldn't read 1 photo from this iPhone.",
    );
  });

  it('stopped early says why', () => {
    expect(uploadText(result({ stoppedEarly: true }), 2, 0, 'wifi')).toBe(
      'Connect to your home Wi-Fi, then try again.',
    );
    expect(uploadText(result({ uploaded: 1, stoppedEarly: true }), 2, 0, 'box')).toBe(
      "Uploaded 1 photo to your box. Can't reach your box. Try again.",
    );
    expect(uploadText(result({ stoppedEarly: true }), 2, 0, null)).toBe(
      'Stopped before finishing. Try again.',
    );
  });

  it('a failure to start says so', () => {
    expect(uploadText(null, 2, 0, null)).toBe("Couldn't upload them. Try again.");
  });
});
