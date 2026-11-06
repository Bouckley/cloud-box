import { parsePairLink, type Unlocked } from '@cloudbox/core';
import { fireEvent, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useUnlocked } from '../../app/session.tsx';
import { fakeUnlocked, PAIRING_INFO, renderWithBox } from '../../test/fakeBox.tsx';
import { AddDevice } from './AddDevice.tsx';

const CODE = 'Q2xvdWRCb3gtcGFpcmluZy1jb2RlXzEyMzQ1Njc4OWE';

function Unlock({ as }: { as: Unlocked }) {
  const { setUnlocked } = useUnlocked();
  useEffect(() => setUnlocked(as), [as, setUnlocked]);
  return <AddDevice />;
}

describe('AddDevice', () => {
  it('the QR carries the pair link', async () => {
    const unlocked = {
      ...fakeUnlocked(),
      createPairingCode: vi.fn(async () => ({
        code: CODE,
        expiresAt: new Date('2026-11-06T12:10:00Z'),
      })),
    } as unknown as Unlocked;
    renderWithBox({}, '/box', <Unlock as={unlocked} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Add a device' }));
    const qr = await screen.findByRole('img', { name: 'QR code for the pairing code' });
    // Shown in groups of four for typing; the link carries it whole.
    expect(screen.getByText('Q2xv', { exact: false })).toBeInTheDocument();

    const link = qr.closest('[data-pair-link]')?.getAttribute('data-pair-link');
    expect(link).toBeTruthy();
    expect(parsePairLink(link!)).toEqual({ v: 1, code: CODE, ...PAIRING_INFO });
  });
});
