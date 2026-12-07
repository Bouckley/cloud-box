import { BoxError, ClientError, pairLink, type PairLink, type Unlocked } from '@cloudbox/core';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SessionProvider, type SessionDeps } from '../../session';
import { PasswordScreen } from './Password';

const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, back: jest.fn() }),
}));

const LINK: PairLink = {
  v: 1,
  addresses: ['192.168.1.20:8443'],
  certSha256: 'ab'.repeat(32),
  code: 'Q2xvdWRCb3gtcGFpcmluZy1jb2RlXzEyMzQ1Njc4OWE',
};

function withBox(box: { pair?: () => Promise<void>; unlock?: () => Promise<Unlocked> }) {
  const deps: SessionDeps = {
    readBox: async () => undefined,
    writeBox: async () => {},
    deleteBox: async () => {},
    connect: () => ({
      pair: box.pair ?? (async () => {}),
      unlock: box.unlock ?? (async () => ({}) as Unlocked),
      resume: async () => null,
      forget: async () => {},
      info: async () => {
        throw new Error('not used');
      },
    }),
  };
  return deps;
}

async function show(deps: SessionDeps, link = pairLink(LINK)) {
  await render(
    <SessionProvider deps={deps}>
      <PasswordScreen link={link} />
    </SessionProvider>,
  );
}

async function connect(password = 'some password') {
  await fireEvent.changeText(screen.getByLabelText('Password'), password);
  await fireEvent.press(screen.getByRole('button', { name: 'Connect' }));
}

beforeEach(() => mockReplace.mockClear());

describe('PasswordScreen', () => {
  it('asks for the box password with one Connect button', async () => {
    await show(withBox({}));
    expect(screen.getByRole('header', { name: 'Type your box password' })).toBeOnTheScreen();
    const button = screen.getByRole('button', { name: 'Connect' });
    expect(button).toHaveStyle({ minHeight: 48 });
  });

  it("password screen shows That password isn't right.", async () => {
    await show(
      withBox({
        unlock: async () => {
          throw new ClientError('wrong_password');
        },
      }),
    );
    await connect();
    expect(await screen.findByText("That password isn't right.")).toBeOnTheScreen();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('an expired code shows This code has expired.', async () => {
    await show(
      withBox({
        pair: async () => {
          throw new BoxError(401, { code: 'unauthorized', message: 'm', action: 'a' });
        },
      }),
    );
    await connect();
    expect(
      await screen.findByText('This code has expired. Make a new one on your computer.'),
    ).toBeOnTheScreen();
  });

  it("a box that doesn't answer says to use the home Wi-Fi", async () => {
    await show(
      withBox({
        pair: async () => {
          throw new ClientError('box_unreachable');
        },
      }),
    );
    await connect();
    expect(
      await screen.findByText("Can't reach your box. Make sure this iPhone is on your home Wi-Fi."),
    ).toBeOnTheScreen();
  });

  it('a link from a newer version asks for an app update, with no password field', async () => {
    await show(withBox({}), pairLink(LINK).replace('v=1', 'v=2'));
    expect(
      screen.getByText('This code is for a newer version of Cloud Box. Update the app.'),
    ).toBeOnTheScreen();
    expect(screen.queryByLabelText('Password')).toBeNull();
  });

  it('an empty password is not sent', async () => {
    const pair = jest.fn(async () => {});
    await show(withBox({ pair }));
    await connect('');
    expect(pair).not.toHaveBeenCalled();
    expect(screen.getByText('Type your box password.')).toBeOnTheScreen();
  });

  it('connected: on to photo access', async () => {
    await show(withBox({}));
    await connect();
    expect(mockReplace).toHaveBeenCalledWith('/photo-access');
  });
});
