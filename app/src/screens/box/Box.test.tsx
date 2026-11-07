import type { BannerInput, DeviceView, Status } from '@cloudbox/core';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { coll, photo } from '../../../test/photos';
import { BoxView, type BoxViewProps } from './Box';

const GB = 1e9;
const NOW = new Date('2026-11-07T12:00:00Z');

const status = (over: Partial<Status> = {}): Status =>
  ({
    safe: true,
    items: { total: 2, verified: 2, replicated: 2, notYetCopied: 0, trashed: 0 },
    devices: [],
    drives: [
      { role: 'main', present: true, sizeBytes: 1000 * GB, freeBytes: 990 * GB },
      { role: 'backup', present: true, sizeBytes: 1000 * GB, freeBytes: 990 * GB },
    ],
    lastCopyAt: '2026-11-07T11:00:00Z',
    warnings: [],
    ...over,
  }) as unknown as Status;

const snapshot = {
  collections: new Map([
    ['root', coll('root', 'album', { role: 'photos' })],
    ['docs', coll('docs', 'folder', { role: 'files' })],
  ]),
  items: new Map([
    [
      'p',
      photo('p', null, { collectionId: 'root', blobs: { original: { id: 'a', size: 4 * GB } } }),
    ],
    [
      'v',
      photo(
        'v',
        null,
        { collectionId: 'root', blobs: { original: { id: 'b', size: 2 * GB } } },
        {
          mime: 'video/mp4',
        },
      ),
    ],
    ['f', photo('f', null, { collectionId: 'docs', blobs: { original: { id: 'c', size: GB } } })],
  ]),
  syncedAt: new Date(),
};

const device = (id: string, name: string | null, isThis = false): DeviceView => ({
  id,
  name,
  lastSeen: new Date('2026-11-07T11:55:00Z'),
  revokedAt: null,
  isThis,
});

async function show(over: Partial<BoxViewProps> = {}) {
  const props: BoxViewProps = {
    banner: { kind: 'status', status: status() } as BannerInput,
    now: NOW,
    snapshot,
    devices: [device('d', 'Jordan’s iPhone', true), device('w', 'Firefox on Mac')],
    pairing: null,
    auto: true,
    said: '',
    onBackup: jest.fn(),
    onAddDevice: jest.fn(async () => {}),
    onRename: jest.fn(async () => {}),
    onRevoke: jest.fn(async () => {}),
    onChangePassword: jest.fn(async () => {}),
    onAuto: jest.fn(),
    onSimpleMode: jest.fn(),
    ...over,
  };
  await render(<BoxView {...props} />);
  return props;
}

const press = async (name: string | RegExp) => {
  await act(async () => {
    await fireEvent.press(screen.getByRole('button', { name }));
  });
};

describe('BoxView', () => {
  it('storage: {used} of {size} used, the M2 legend, and the bar says it all', async () => {
    await show();
    expect(screen.getByRole('header', { name: 'Box' })).toBeOnTheScreen();
    expect(screen.getByText('10 GB of 1 TB used')).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Photos 4 GB, videos 2 GB, files 1 GB, other 3 GB, 990 GB free'),
    ).toBeOnTheScreen();
    // The legend is for the eye; the bar's label already says it all.
    const hidden = { includeHiddenElements: true };
    expect(screen.getByText('Photos 4 GB', hidden)).toBeOnTheScreen();
    expect(screen.getByText('Other 3 GB', hidden)).toBeOnTheScreen();
    expect(screen.queryByText('Photos 4 GB')).toBeNull();
  });

  it('copies: main drive Connected, backup copy as M2 words it', async () => {
    await show();
    const copies = screen.getByTestId('copies');
    expect(within(copies).getByText('Main drive')).toBeOnTheScreen();
    expect(within(copies).getByText('Connected')).toBeOnTheScreen();
    expect(within(copies).getByText(/^Updated at /)).toBeOnTheScreen();
    expect(within(copies).queryByText(/Healthy/)).toBeNull();
  });

  it('backup drive out: Not connected, marked as needing attention', async () => {
    await show({
      banner: {
        kind: 'status',
        status: status({ warnings: [{ code: 'backup_missing' }] as never }),
      } as BannerInput,
    });
    const copies = screen.getByTestId('copies');
    expect(within(copies).getByText('Not connected')).toBeOnTheScreen();
    expect(within(copies).getByLabelText('Needs attention')).toBeOnTheScreen();
  });

  it('before the box answers: Checking your box…', async () => {
    await show({ banner: { kind: 'checking' } });
    expect(screen.getAllByText('Checking your box…').length).toBeGreaterThan(0);
  });

  it('devices: this iPhone marked, renamed by itself; another revoked after asking', async () => {
    const p = await show();
    expect(screen.getByText('This iPhone')).toBeOnTheScreen();
    expect(screen.getAllByText('Last seen 5 min ago')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Rename Firefox on Mac' })).toBeNull();
    await press('Rename Jordan’s iPhone');
    expect(screen.getByRole('header', { name: 'Rename iPhone' })).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('Name'), 'Kitchen iPhone');
    await press('Rename');
    expect(p.onRename).toHaveBeenCalledWith(expect.objectContaining({ id: 'd' }), 'Kitchen iPhone');

    await press('Revoke Firefox on Mac');
    expect(screen.getByRole('header', { name: 'Remove Firefox on Mac?' })).toBeOnTheScreen();
    expect(screen.getByText('It will need to be added again.')).toBeOnTheScreen();
    await press('Remove');
    expect(p.onRevoke).toHaveBeenCalledWith(expect.objectContaining({ id: 'w' }));
  });

  it('revoking this iPhone says what happens to it', async () => {
    await show();
    await press('Revoke Jordan’s iPhone');
    expect(
      screen.getByText('This iPhone will stop backing up and will need to be added again.'),
    ).toBeOnTheScreen();
  });

  it('the only device can’t be revoked, and says why', async () => {
    await show({ devices: [device('d', null, true)] });
    expect(screen.getByRole('button', { name: 'Revoke Unnamed device' })).toBeDisabled();
    expect(
      screen.getByText("It's the only device that can open your box. Add another first."),
    ).toBeOnTheScreen();
  });

  it('a failed revoke says so and stays open', async () => {
    await show({ onRevoke: jest.fn(async () => Promise.reject(new Error('box'))) });
    await press('Revoke Firefox on Mac');
    await press('Remove');
    expect(screen.getByText("Couldn't remove it. Try again.")).toBeOnTheScreen();
  });

  it('add a device: a code in fours, the QR, and how long it lasts', async () => {
    const p = await show();
    await press('Add a device');
    expect(p.onAddDevice).toHaveBeenCalled();
    await show({
      pairing: {
        code: 'ABCDEFGHJKLM',
        expiresAt: new Date('2026-11-07T12:10:00Z'),
        link: 'cloudbox://pair?x',
      },
    });
    expect(screen.getByText('ABCD EFGH JKLM')).toBeOnTheScreen();
    expect(screen.getByLabelText('QR code for the pairing code')).toBeOnTheScreen();
    expect(screen.getByText(/^Valid until .+\. It works once\.$/)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Make a new code' })).toBeOnTheScreen();
  });

  it('change password: at least 10, typed twice, then done', async () => {
    const p = await show();
    await press('Change password');
    expect(screen.getByRole('header', { name: 'Change password' })).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('New password'), 'short');
    await fireEvent.changeText(screen.getByLabelText('Type it again'), 'short');
    await act(async () => {
      await fireEvent.press(screen.getAllByRole('button', { name: 'Change password' }).at(-1)!);
    });
    expect(screen.getByText('Use at least 10 characters.')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('New password'), 'long enough now');
    await fireEvent.changeText(screen.getByLabelText('Type it again'), 'long enough not');
    await act(async () => {
      await fireEvent.press(screen.getAllByRole('button', { name: 'Change password' }).at(-1)!);
    });
    expect(screen.getByText("The passwords don't match.")).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('Type it again'), 'long enough now');
    await act(async () => {
      await fireEvent.press(screen.getAllByRole('button', { name: 'Change password' }).at(-1)!);
    });
    expect(p.onChangePassword).toHaveBeenCalledWith('long enough now');
  });

  it('settings: Back up automatically and Simple mode', async () => {
    const p = await show();
    await fireEvent(
      screen.getByRole('switch', { name: 'Back up automatically' }),
      'valueChange',
      false,
    );
    expect(p.onAuto).toHaveBeenCalledWith(false);
    expect(screen.getByText('Photos and Albums only, with larger text.')).toBeOnTheScreen();
    await fireEvent(screen.getByRole('switch', { name: 'Simple mode' }), 'valueChange', true);
    expect(p.onSimpleMode).toHaveBeenCalled();
  });

  it('says what just happened', async () => {
    await show({ said: 'Password changed.' });
    expect(screen.getByText('Password changed.')).toBeOnTheScreen();
  });
});
