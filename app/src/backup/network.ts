import { NetworkStateType, type NetworkState } from 'expo-network';

/**
 * Whether the phone is on a network backup may use: Wi-Fi, or a wired
 * connection (an iPhone on an Ethernet adapter, or the simulator in CI).
 * Never mobile data (ADR 0011), and not an unknown network.
 */
export function homeNetwork(s: Pick<NetworkState, 'type' | 'isConnected'>): boolean {
  if (s.isConnected !== true) return false;
  return s.type === NetworkStateType.WIFI || s.type === NetworkStateType.ETHERNET;
}
