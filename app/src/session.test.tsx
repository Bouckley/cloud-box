import { BoxError, ClientError, type PairLink, type Unlocked } from '@cloudbox/core';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { SessionProvider, useSession, type BoxRecord, type SessionDeps } from './session';

const LINK: PairLink = {
  v: 1,
  addresses: ['192.168.1.20:8443', 'cloudbox.local:8443'],
  certSha256: 'ab'.repeat(32),
  code: 'Q2xvdWRCb3gtcGFpcmluZy1jb2RlXzEyMzQ1Njc4OWE',
};
const UNLOCKED = { userId: 'u', deviceId: 'd' } as unknown as Unlocked;

type FakeBox = { pair: jest.Mock; unlock: jest.Mock; resume: jest.Mock; forget: jest.Mock };

function fakeBox(over: Partial<FakeBox> = {}): FakeBox {
  return {
    pair: jest.fn(async () => {}),
    unlock: jest.fn(async () => UNLOCKED),
    resume: jest.fn(async () => UNLOCKED),
    forget: jest.fn(async () => {}),
    ...over,
  };
}

function deps(box: FakeBox, saved?: BoxRecord) {
  let record = saved;
  const d = {
    readBox: jest.fn(async () => record),
    writeBox: jest.fn(async (r: BoxRecord) => {
      record = r;
    }),
    deleteBox: jest.fn(async () => {
      record = undefined;
    }),
    connect: jest.fn<FakeBox, [BoxRecord]>(() => box),
  };
  return { d: d as unknown as SessionDeps & typeof d, saved: () => record };
}

async function start(d: SessionDeps) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <SessionProvider deps={d}>{children}</SessionProvider>
  );
  return renderHook(() => useSession(), { wrapper });
}

/** Runs f inside act and returns what it threw (act itself never rejects). */
async function failure(f: () => Promise<unknown>): Promise<unknown> {
  let thrown: unknown;
  await act(async () => {
    try {
      await f();
    } catch (e) {
      thrown = e;
    }
  });
  return thrown;
}

const SAVED: BoxRecord = { addresses: LINK.addresses, certSha256: LINK.certSha256 };

describe('session', () => {
  it('with no box saved, the phone is unpaired', async () => {
    const { d } = deps(fakeBox());
    const { result } = await start(d);
    await waitFor(() => expect(result.current.state).toBe('unpaired'));
    expect(d.connect).not.toHaveBeenCalled();
  });

  it('opens straight in with the remembered keys', async () => {
    const box = fakeBox();
    const { d } = deps(box, SAVED);
    const { result } = await start(d);
    await waitFor(() => expect(result.current.state).toBe('ready'));
    expect(result.current.unlocked).toBe(UNLOCKED);
    expect(d.connect).toHaveBeenCalledWith(SAVED);
  });

  it('paired but never unlocked here: back to pairing', async () => {
    const { d } = deps(fakeBox({ resume: jest.fn(async () => null) }), SAVED);
    const { result } = await start(d);
    await waitFor(() => expect(result.current.state).toBe('unpaired'));
  });

  it('a revoked phone forgets the box and says so', async () => {
    const box = fakeBox({
      resume: jest.fn(async () => {
        throw new ClientError('revoked');
      }),
    });
    const { d, saved } = deps(box, SAVED);
    const { result } = await start(d);
    await waitFor(() => expect(result.current.state).toBe('revoked'));
    expect(saved()).toBeUndefined();
    expect(result.current.unlocked).toBeNull();
  });

  it("a box that doesn't answer at launch can be tried again", async () => {
    let answer = false;
    const box = fakeBox({
      resume: jest.fn(async () => {
        if (!answer) throw new ClientError('box_unreachable');
        return UNLOCKED;
      }),
    });
    const { d, saved } = deps(box, SAVED);
    const { result } = await start(d);
    await waitFor(() => expect(result.current.state).toBe('unreachable'));
    expect(saved()).toEqual(SAVED);
    answer = true;
    await act(() => result.current.retry());
    await waitFor(() => expect(result.current.state).toBe('ready'));
  });

  it('pairing: the code with the name iPhone, then the password, then the box is saved', async () => {
    const box = fakeBox();
    const { d, saved } = deps(box);
    const { result } = await start(d);
    await waitFor(() => expect(result.current.state).toBe('unpaired'));

    await act(() => result.current.pair(LINK, 'pw'));

    expect(d.connect).toHaveBeenCalledWith(SAVED);
    expect(box.pair).toHaveBeenCalledWith(LINK.code, 'iPhone');
    expect(box.unlock).toHaveBeenCalledWith('pw');
    expect(saved()).toEqual(SAVED);
    expect(result.current.state).toBe('ready');
    expect(result.current.unlocked).toBe(UNLOCKED);
  });

  it('a wrong password keeps the pairing: trying again does not use the code twice', async () => {
    let tries = 0;
    const box = fakeBox({
      unlock: jest.fn(async () => {
        if (tries++ === 0) throw new ClientError('wrong_password');
        return UNLOCKED;
      }),
    });
    const { d } = deps(box);
    const { result } = await start(d);
    await waitFor(() => expect(result.current.state).toBe('unpaired'));

    expect(await failure(() => result.current.pair(LINK, 'wrong'))).toMatchObject({
      code: 'wrong_password',
    });
    expect(result.current.state).toBe('unpaired');
    await act(() => result.current.pair(LINK, 'right'));

    expect(box.pair).toHaveBeenCalledTimes(1);
    expect(result.current.state).toBe('ready');
  });

  it('a used or expired code fails without saving anything', async () => {
    const box = fakeBox({
      pair: jest.fn(async () => {
        throw new BoxError(401, { code: 'unauthorized', message: 'm', action: 'a' });
      }),
    });
    const { d, saved } = deps(box);
    const { result } = await start(d);
    await waitFor(() => expect(result.current.state).toBe('unpaired'));

    expect(await failure(() => result.current.pair(LINK, 'pw'))).toBeInstanceOf(BoxError);
    expect(box.unlock).not.toHaveBeenCalled();
    expect(saved()).toBeUndefined();
  });

  it('a phone that is working refuses a pair link: its pairing stays', async () => {
    const box = fakeBox();
    const { d, saved } = deps(box, SAVED);
    const { result } = await start(d);
    await waitFor(() => expect(result.current.state).toBe('ready'));
    d.connect.mockClear();

    const other = { ...LINK, certSha256: 'cd'.repeat(32) };
    expect(await failure(() => result.current.pair(other, 'pw'))).toBeInstanceOf(Error);
    expect(d.connect).not.toHaveBeenCalled();
    expect(saved()).toEqual(SAVED);
    expect(result.current.state).toBe('ready');
  });

  it('a Keychain failure at launch is a problem to try again, not a blank screen', async () => {
    const { d } = deps(fakeBox(), SAVED);
    let broken = true;
    d.readBox.mockImplementation(async () => {
      if (broken) throw new Error('keychain');
      return SAVED;
    });
    const { result } = await start(d);
    await waitFor(() => expect(result.current.state).toBe('problem'));
    broken = false;
    await act(() => result.current.retry());
    await waitFor(() => expect(result.current.state).toBe('ready'));
  });

  it('a box that answered with an error is a problem, not a Wi-Fi one', async () => {
    const box = fakeBox({
      resume: jest.fn(async () => {
        throw new BoxError(500, { code: 'internal', message: 'm', action: 'a' });
      }),
    });
    const { d } = deps(box, SAVED);
    const { result } = await start(d);
    await waitFor(() => expect(result.current.state).toBe('problem'));
  });

  it('revoked even if forgetting the box fails', async () => {
    const box = fakeBox({
      resume: jest.fn(async () => {
        throw new ClientError('revoked');
      }),
    });
    const { d } = deps(box, SAVED);
    d.deleteBox.mockImplementation(async () => {
      throw new Error('keychain');
    });
    const { result } = await start(d);
    await waitFor(() => expect(result.current.state).toBe('revoked'));
  });

  it('two Connects at once send the code once and share the outcome', async () => {
    let release = () => {};
    const box = fakeBox({
      pair: jest.fn(() => new Promise<void>((r) => (release = r))),
      unlock: jest.fn(async () => {
        throw new ClientError('wrong_password');
      }),
    });
    const { d } = deps(box);
    const { result } = await start(d);
    await waitFor(() => expect(result.current.state).toBe('unpaired'));

    let first: unknown;
    let second: unknown;
    await act(async () => {
      const a = result.current.pair(LINK, 'pw').catch((e: unknown) => (first = e));
      const b = result.current.pair(LINK, 'pw').catch((e: unknown) => (second = e));
      release();
      await Promise.all([a, b]);
    });
    expect(box.pair).toHaveBeenCalledTimes(1);
    expect(first).toMatchObject({ code: 'wrong_password' });
    expect(second).toMatchObject({ code: 'wrong_password' });
  });
});
