import { pairLink, parsePairLink } from '@cloudbox/core';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SessionProvider, type SessionDeps } from '../session';
import { LaunchScreen } from './Launch';
import { linkFromParams } from './pair/linkFromParams';

jest.mock('expo-router', () => {
  const { Text: T } = jest.requireActual('react-native');
  return { Redirect: ({ href }: { href: string }) => <T>{`redirect ${href}`}</T> };
});

const RECORD = { addresses: ['192.168.1.20:8443'], certSha256: 'ab'.repeat(32) };

function deps(resume: () => Promise<unknown>, saved = true): SessionDeps {
  return {
    readBox: async () => (saved ? RECORD : undefined),
    writeBox: async () => {},
    deleteBox: async () => {},
    connect: () =>
      ({ resume, pair: async () => {}, unlock: async () => ({}), forget: async () => {} }) as never,
  };
}

async function launch(d: SessionDeps) {
  await render(
    <SessionProvider deps={d}>
      <LaunchScreen />
    </SessionProvider>,
  );
}

describe('LaunchScreen', () => {
  it('unpaired: to pairing', async () => {
    await launch(deps(async () => null, false));
    expect(await screen.findByText('redirect /pair')).toBeOnTheScreen();
  });

  it('remembered keys: straight to Photos, no password', async () => {
    await launch(deps(async () => ({})));
    expect(await screen.findByText('redirect /photos')).toBeOnTheScreen();
  });

  it("a box that doesn't answer: says so, and Try again asks again", async () => {
    let up = false;
    const { ClientError } = jest.requireActual('@cloudbox/core');
    await launch(
      deps(async () => {
        if (!up) throw new ClientError('box_unreachable');
        return {};
      }),
    );
    expect(await screen.findByRole('header', { name: "Can't reach your box" })).toBeOnTheScreen();
    expect(screen.getByText('Make sure this iPhone is on your home Wi-Fi.')).toBeOnTheScreen();
    up = true;
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('redirect /photos')).toBeOnTheScreen();
  });
});

describe('linkFromParams', () => {
  const LINK = pairLink({
    v: 1,
    addresses: ['192.168.1.20:8443', '[fd00::1]:8443', 'cloudbox.local:8443'],
    certSha256: 'ab'.repeat(32),
    code: 'Q2xvdWRCb3gtcGFpcmluZy1jb2RlXzEyMzQ1Njc4OWE',
  });

  it("rebuilds the opened link from Expo Router's decoded params", () => {
    const decoded = Object.fromEntries(
      LINK.slice('cloudbox://pair?'.length)
        .split('&')
        .map((kv) => kv.split('=').map(decodeURIComponent)),
    );
    expect(parsePairLink(linkFromParams(decoded)!)).toEqual(parsePairLink(LINK));
  });

  it('no link params: none', () => {
    expect(linkFromParams({})).toBeUndefined();
  });

  it('a repeated param is kept repeated, so the link is refused', () => {
    expect(linkFromParams({ v: ['1', '1'] })).toBe('cloudbox://pair?v=1&v=1');
  });
});
