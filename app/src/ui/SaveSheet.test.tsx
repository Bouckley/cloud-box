import { fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { copyText, SaveSheet, saveText } from './SaveSheet';

async function show(count: number) {
  const props = { count, drive: 'Samsung T7', onChoose: jest.fn(), onClose: jest.fn() };
  await render(<SaveSheet {...props} />);
  return props;
}

afterEach(() => jest.restoreAllMocks());

describe('SaveSheet', () => {
  it('one photo: this iPhone or the drive on the box, each explained', async () => {
    await show(1);
    expect(screen.getByRole('header', { name: 'Download this photo' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: /^Save to this iPhone/ })).toBeOnTheScreen();
    expect(screen.getByText("Adds it to this iPhone's Photos.")).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: /^Copy to Samsung T7/ })).toBeOnTheScreen();
    expect(
      screen.getByText('The drive plugged into your box. Copied encrypted, as on your box.'),
    ).toBeOnTheScreen();
  });

  it('several photos read as several', async () => {
    await show(40);
    expect(screen.getByRole('header', { name: 'Download 40 photos' })).toBeOnTheScreen();
    expect(screen.getByText("Adds them to this iPhone's Photos.")).toBeOnTheScreen();
  });

  it('each choice says which; Cancel closes', async () => {
    const p = await show(2);
    await fireEvent.press(screen.getByRole('button', { name: /^Save to this iPhone/ }));
    expect(p.onChoose).toHaveBeenCalledWith('phone');
    await fireEvent.press(screen.getByRole('button', { name: /^Copy to/ }));
    expect(p.onChoose).toHaveBeenCalledWith('drive');
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(p.onClose).toHaveBeenCalled();
  });

  it('focus starts on Cancel', async () => {
    const focus = jest
      .spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
      .mockImplementation(() => {});
    await show(1);
    expect(focus).toHaveBeenCalledWith(expect.anything(), 'focus');
  });
});

describe('saveText', () => {
  const r = (over = {}) => ({ saved: 3, failed: 0, tooBig: 0, ...over });

  it('says they went to this iPhone', () => {
    expect(saveText(r())).toBe('Saved 3 photos to this iPhone.');
    expect(saveText(r({ saved: 1 }))).toBe('Saved 1 photo to this iPhone.');
  });

  it('says what didn’t go', () => {
    expect(saveText(r({ saved: 1, failed: 2 }))).toBe(
      "Saved 1 photo to this iPhone. Couldn't save 2 photos. Try those again.",
    );
    expect(saveText(r({ saved: 0, tooBig: 1 }))).toBe(
      '1 photo is too big to save to this iPhone. Copy it to the drive instead.',
    );
  });
});

describe('copyText', () => {
  it('says they went to the drive', () => {
    expect(copyText({ copied: 3, skipped: 0 }, 'Samsung T7')).toBe(
      'Copied 3 photos to Samsung T7.',
    );
    expect(copyText({ copied: 1, skipped: 2 }, 'D')).toBe(
      "Copied 1 photo to D. Couldn't copy 2 photos.",
    );
  });
});
