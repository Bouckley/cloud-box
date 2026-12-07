import { NetworkStateType } from 'expo-network';
import { homeNetwork } from './network';

describe('homeNetwork', () => {
  it('backs up on Wi-Fi', () => {
    expect(homeNetwork({ type: NetworkStateType.WIFI, isConnected: true })).toBe(true);
  });

  it('backs up on a wired connection (not mobile data)', () => {
    expect(homeNetwork({ type: NetworkStateType.ETHERNET, isConnected: true })).toBe(true);
  });

  it('waits on mobile data', () => {
    expect(homeNetwork({ type: NetworkStateType.CELLULAR, isConnected: true })).toBe(false);
  });

  it('waits when not connected, or the type is unknown', () => {
    expect(homeNetwork({ type: NetworkStateType.WIFI, isConnected: false })).toBe(false);
    expect(homeNetwork({ type: NetworkStateType.UNKNOWN, isConnected: true })).toBe(false);
    expect(homeNetwork({ type: NetworkStateType.OTHER, isConnected: true })).toBe(false);
    expect(homeNetwork({})).toBe(false);
  });
});
