import { BoxError } from '@cloudbox/core';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { photo } from '../../test/photos';
import { useSave, type SaveDeps } from './useSave';

jest.mock('./addToPhotos', () => ({ addToPhotos: jest.fn(), clearSaveTemp: jest.fn() }));
const { addToPhotos, clearSaveTemp } = jest.requireMock('./addToPhotos') as {
  addToPhotos: jest.Mock;
  clearSaveTemp: jest.Mock;
};

const DRIVE = { model: 'Samsung T7', sizeBytes: 1e12, freeBytes: 5e11 };
const items = [
  photo('a', '2026-01-01T10:00:00Z', { blobs: { original: { id: 'o', size: 3 } } }),
  photo('b', '2026-01-02T10:00:00Z', { blobs: { original: { id: 'p', size: 3 } } }),
];

function Harness({ d }: { d: SaveDeps }) {
  const save = useSave(d);
  return (
    <>
      <Text onPress={() => save.start(items)}>start</Text>
      <Text testID="said">{save.said}</Text>
      <Text testID="phase">{String(save.phase)}</Text>
      {save.sheet}
    </>
  );
}

const deps = (over: Partial<SaveDeps> = {}): SaveDeps => ({
  library: { readBlob: jest.fn(async () => new Uint8Array([1])) },
  copyToDrive: jest.fn(async (ids: string[]) => ({ copied: ids.length, skipped: 0 })),
  drive: DRIVE,
  ...over,
});

beforeEach(() => {
  addToPhotos.mockReset().mockResolvedValue(undefined);
  clearSaveTemp.mockReset();
});

async function choose(name: RegExp) {
  await fireEvent.press(screen.getByText('start'));
  await act(async () => {
    await fireEvent.press(screen.getByRole('button', { name }));
  });
}

describe('useSave', () => {
  it('Save to this iPhone: clears leftovers, adds each to Photos, and says so', async () => {
    const d = deps();
    await render(<Harness d={d} />);
    await choose(/^Save to this iPhone/);
    expect(clearSaveTemp).toHaveBeenCalled();
    expect(addToPhotos).toHaveBeenCalledTimes(2);
    expect(d.copyToDrive).not.toHaveBeenCalled();
    expect(screen.getByTestId('said')).toHaveTextContent('Saved 2 photos to this iPhone.');
    expect(screen.queryByRole('button', { name: /^Save to this iPhone/ })).toBeNull();
  });

  it('Copy to the drive: the box copies them, and it says where', async () => {
    const d = deps();
    await render(<Harness d={d} />);
    await choose(/^Copy to Samsung T7/);
    expect(d.copyToDrive).toHaveBeenCalledWith(['a', 'b']);
    expect(addToPhotos).not.toHaveBeenCalled();
    expect(screen.getByTestId('said')).toHaveTextContent('Copied 2 photos to Samsung T7.');
  });

  it('the drive pulled out before the copy: says to plug it back in', async () => {
    const d = deps({
      copyToDrive: jest.fn(async () => {
        throw new BoxError(404, { code: 'drive_missing', message: 'm', action: 'a' });
      }),
    });
    await render(<Harness d={d} />);
    await choose(/^Copy to/);
    expect(screen.getByTestId('said')).toHaveTextContent(
      "The drive isn't plugged into your box any more. Plug it in and try again.",
    );
  });

  it('any other failure: something went wrong', async () => {
    const d = deps({
      copyToDrive: jest.fn(async () => {
        throw new Error('network');
      }),
    });
    await render(<Harness d={d} />);
    await choose(/^Copy to/);
    expect(screen.getByTestId('said')).toHaveTextContent('Something went wrong. Try again.');
  });

  it('no drive on the box: Download saves straight to this iPhone, no sheet', async () => {
    const d = deps({ drive: null });
    await render(<Harness d={d} />);
    await act(async () => {
      await fireEvent.press(screen.getByText('start'));
    });
    expect(screen.queryByRole('button', { name: /^Save to this iPhone/ })).toBeNull();
    expect(addToPhotos).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('said')).toHaveTextContent('Saved 2 photos to this iPhone.');
  });

  it('the drive goes while the sheet is open: the sheet closes', async () => {
    const d = deps();
    const view = await render(<Harness d={d} />);
    await fireEvent.press(screen.getByText('start'));
    expect(screen.getByRole('button', { name: /^Copy to/ })).toBeOnTheScreen();
    await view.rerender(<Harness d={{ ...d, drive: null }} />);
    expect(screen.queryByRole('button', { name: /^Copy to/ })).toBeNull();
  });

  describe('phase (the viewer turns Download into a check mark)', () => {
    afterEach(() => jest.useRealTimers());

    it('saving, then saved for a moment, then back to null', async () => {
      jest.useFakeTimers();
      let done: () => void = () => {};
      addToPhotos.mockImplementation(() => new Promise<void>((r) => (done = r)));
      await render(<Harness d={deps({ drive: null })} />);
      await fireEvent.press(screen.getByText('start'));
      expect(screen.getByTestId('phase')).toHaveTextContent('saving');
      await act(async () => done());
      await act(async () => done());
      expect(screen.getByTestId('phase')).toHaveTextContent('saved');
      await act(async () => jest.advanceTimersByTime(1500));
      expect(screen.getByTestId('phase')).toHaveTextContent('null');
    });

    it('a failure is a problem, with its words', async () => {
      addToPhotos.mockRejectedValue(new Error('no'));
      await render(<Harness d={deps({ drive: null })} />);
      await act(async () => {
        await fireEvent.press(screen.getByText('start'));
      });
      expect(screen.getByTestId('phase')).toHaveTextContent('problem');
      expect(screen.getByTestId('said')).toHaveTextContent(/^Couldn't save 2 photos/);
    });
  });
});
