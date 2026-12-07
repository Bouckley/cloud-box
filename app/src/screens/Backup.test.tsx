import { fireEvent, render, screen } from '@testing-library/react-native';
import type { BackupState } from '../backup/runner';
import { BackupView } from './Backup';

const state = (over: Partial<BackupState> = {}): BackupState => ({
  total: 120,
  done: 40,
  counted: true,
  waiting: null,
  running: true,
  ...over,
});

async function show(over: Partial<Parameters<typeof BackupView>[0]> = {}) {
  const props = {
    state: state(),
    auto: true as boolean | null,
    onAuto: jest.fn(),
    onFreeUp: jest.fn(),
    onBackUpNow: jest.fn(),
    onUpload: jest.fn(),
    onClose: jest.fn(),
    ...over,
  };
  await render(<BackupView {...props} />);
  return props;
}

describe('BackupView', () => {
  it('Back up now uploads what is left, even with automatic backup off', async () => {
    const p = await show({ auto: false, state: state({ running: false }) });
    await fireEvent.press(screen.getByRole('button', { name: 'Back up now' }));
    expect(p.onBackUpNow).toHaveBeenCalled();
  });

  it('while backing up, the button says so and waits', async () => {
    await show({ state: state({ running: true }) });
    expect(screen.getByRole('button', { name: 'Backing up…' })).toBeDisabled();
  });

  it('nothing left: no Back up now', async () => {
    await show({ state: state({ done: 120, running: false }) });
    expect(screen.queryByRole('button', { name: 'Back up now' })).toBeNull();
  });

  it('not counted yet: Back up now is there', async () => {
    await show({ state: null });
    expect(screen.getByRole('button', { name: 'Back up now' })).toBeOnTheScreen();
  });

  it('not counted yet: never says everything is backed up', async () => {
    await show({ state: state({ total: 0, done: 0, counted: false, running: true }) });
    expect(screen.queryByText('All photos on this iPhone are backed up')).toBeNull();
    expect(screen.queryByText(/backed up$/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Backing up…' })).toBeOnTheScreen();
  });

  it('shows {done} of {total} backed up', async () => {
    await show({ state: state({ done: 1234, total: 5000 }) });
    expect(screen.getByRole('header', { name: 'Backup' })).toBeOnTheScreen();
    expect(screen.getByText('1,234 of 5,000 backed up')).toBeOnTheScreen();
  });

  it('says when everything is backed up', async () => {
    await show({ state: state({ done: 120, running: false }) });
    expect(screen.getByText('All photos on this iPhone are backed up')).toBeOnTheScreen();
    expect(screen.queryByText(/of 120 backed up/)).toBeNull();
  });

  it('away from home: Waiting for your home Wi-Fi', async () => {
    for (const waiting of ['wifi', 'box'] as const) {
      await show({ state: state({ waiting, running: false }) });
      expect(screen.getByText('Waiting for your home Wi-Fi')).toBeOnTheScreen();
      expect(screen.getByText('40 of 120 backed up')).toBeOnTheScreen();
    }
  });

  it('before the first count, no numbers', async () => {
    await show({ state: null });
    expect(screen.queryByText(/backed up/)).toBeNull();
  });

  it('Back up automatically is a labelled switch saying when it runs', async () => {
    const p = await show({ auto: false });
    const sw = screen.getByRole('switch', { name: 'Back up automatically' });
    expect(sw.props.value).toBe(false);
    expect(
      screen.getByText('On your home Wi-Fi, mostly at night while charging.'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('Automatic backup is off. Turn it on to back up new photos.'),
    ).toBeOnTheScreen();
    await fireEvent(sw, 'valueChange', true);
    expect(p.onAuto).toHaveBeenCalledWith(true);
  });

  it('on: no off line', async () => {
    await show({ auto: true });
    expect(screen.getByRole('switch', { name: 'Back up automatically' }).props.value).toBe(true);
    expect(screen.queryByText(/Automatic backup is off/)).toBeNull();
  });

  it('Free up space opens its page; Back closes', async () => {
    const p = await show();
    await fireEvent.press(screen.getByRole('button', { name: 'Free up space' }));
    expect(p.onFreeUp).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(p.onClose).toHaveBeenCalled();
  });

  it('Upload photos opens the photo chooser', async () => {
    const p = await show();
    await fireEvent.press(screen.getByRole('button', { name: 'Upload photos' }));
    expect(p.onUpload).toHaveBeenCalled();
  });

  it('while photos upload, the row waits and the page says how it went', async () => {
    await show({ uploading: true, said: 'Uploading 1 of 2…', progress: 0.25 });
    expect(screen.getByRole('button', { name: 'Upload photos' })).toBeDisabled();
    expect(screen.getByText('Uploading 1 of 2…')).toBeOnTheScreen();
    const bar = screen.getByRole('progressbar', { name: 'Upload progress' });
    expect(bar.props.accessibilityValue).toMatchObject({ min: 0, max: 100, now: 25 });
  });
});
