import type { Status } from '@cloudbox/core';
import { render, screen } from '@testing-library/react-native';
import { BackupLine, SafetyBanner } from './SafetyBanner';

const NOW = new Date('2026-11-03T15:00:00Z');
function status(over: Partial<Status> = {}, items: Partial<Status['items']> = {}): Status {
  return {
    safe: true,
    items: { total: 12, verified: 12, replicated: 12, notYetCopied: 0, trashed: 0, ...items },
    devices: [],
    drives: [],
    lastCopyAt: new Date(NOW.getTime() - 5 * 60_000).toISOString(),
    warnings: [],
    ...over,
  };
}
const warning = (code: string) => ({ code, message: 'x', action: 'y' });

describe('SafetyBanner', () => {
  it.each([
    ['safe', { kind: 'status', status: status() }, 'status', 'All 12 photos are safe'],
    [
      'copying',
      { kind: 'status', status: status({ safe: false }, { notYetCopied: 2, replicated: 10 }) },
      'status',
      '2 waiting for the backup copy',
    ],
    [
      'attention',
      { kind: 'status', status: status({ safe: false, warnings: [warning('backup_missing')] }) },
      'alert',
      'Backup copy paused',
    ],
    ['attention', { kind: 'unreachable' }, 'alert', "Can't reach your box"],
    ['quiet', { kind: 'checking' }, 'status', 'Checking your box…'],
  ] as const)('banner tones match status: %s (%s)', async (tone, input, role, title) => {
    await render(<SafetyBanner input={input} now={NOW} photoCount={12} />);
    const banner = screen.getByTestId('safety-banner');
    expect(screen.getByTestId(`banner-${tone}`)).toBeOnTheScreen();
    expect(screen.getByText(title)).toBeOnTheScreen();
    if (role === 'alert') {
      expect(banner).toHaveProp('accessibilityRole', 'alert');
      expect(banner).toHaveProp('accessibilityLiveRegion', 'assertive');
    } else {
      expect(banner).toHaveProp('accessibilityLiveRegion', 'polite');
    }
  });

  it('on the phone, unreachable says to check the iPhone is on home Wi-Fi', async () => {
    await render(<SafetyBanner input={{ kind: 'unreachable' }} now={NOW} />);
    expect(
      screen.getByText(
        'Check the light on the front of the box is on, and that this iPhone is on your home Wi-Fi.',
      ),
    ).toBeOnTheScreen();
  });
});

describe('BackupLine', () => {
  const state = (total: number, done: number) => ({
    total,
    done,
    counted: true,
    waiting: null,
    running: false,
  });

  it('timeline shows the not-backed-up line', async () => {
    const { rerender } = await render(<BackupLine state={state(10, 9)} />);
    expect(screen.getByText("1 photo on this iPhone isn't backed up yet")).toBeOnTheScreen();
    await rerender(<BackupLine state={state(1300, 100)} />);
    expect(screen.getByText("1,200 photos on this iPhone aren't backed up yet")).toBeOnTheScreen();
  });

  it('hidden at 0, and before the backup knows', async () => {
    const { rerender, toJSON } = await render(<BackupLine state={state(5, 5)} />);
    expect(toJSON()).toBeNull();
    await rerender(<BackupLine state={null} />);
    expect(toJSON()).toBeNull();
  });
});
