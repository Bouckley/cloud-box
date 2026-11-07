import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { HelperView } from './Helper';

async function show(right = 'the box password') {
  const props = {
    mode: 'full' as const,
    checkPassword: jest.fn(async (p: string) => p === right),
    onMode: jest.fn(async () => {}),
    onClose: jest.fn(),
  };
  await render(<HelperView {...props} />);
  return props;
}

const unlock = async (password: string) => {
  await fireEvent.changeText(screen.getByLabelText('Box password'), password);
  await act(async () => {
    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  });
};

describe('HelperView', () => {
  it('the helper gate refuses a wrong password', async () => {
    await show();
    expect(screen.getByRole('header', { name: 'Helper settings' })).toBeOnTheScreen();
    expect(screen.getByText('Type the box password to continue.')).toBeOnTheScreen();
    await unlock('not it');
    expect(screen.getByText("That password isn't right.")).toBeOnTheScreen();
    expect(screen.queryByRole('switch', { name: 'Simple mode' })).toBeNull();
  });

  it('opens settings with the right one', async () => {
    const p = await show();
    await unlock('the box password');
    expect(p.checkPassword).toHaveBeenCalledWith('the box password');
    expect(screen.getByText('Photos and Albums only, with larger text.')).toBeOnTheScreen();
    await fireEvent(screen.getByRole('switch', { name: 'Simple mode' }), 'valueChange', true);
    expect(p.onMode).toHaveBeenCalledWith('simple');
  });

  it("can't reach the box: says so, not a wrong password", async () => {
    await render(
      <HelperView
        mode="full"
        checkPassword={async () => Promise.reject(new Error('down'))}
        onMode={async () => {}}
        onClose={() => {}}
      />,
    );
    await unlock('anything');
    expect(screen.getByText("Couldn't check it with your box. Try again.")).toBeOnTheScreen();
  });
});
