import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { addressedFetch, BoxAddress } from '@/net/boxAddress';
import { color, space } from '@/theme/tokens';

const E2E = process.env.EXPO_PUBLIC_E2E === '1';

/**
 * E2E builds only: GET /v1/info through cloudbox-native with the addresses
 * (a, comma-separated) and fingerprint (f) given, to prove the pin on device.
 */
export default function PinningScreen() {
  const { a, f } = useLocalSearchParams<{ a?: string; f?: string }>();
  const [result, setResult] = useState('Pinning: running…');
  useEffect(() => {
    if (!E2E) return;
    let live = true;
    (async () => {
      let text: string;
      try {
        const addr = new BoxAddress((a ?? '').split(',').filter(Boolean));
        const res = await addressedFetch(addr, { certSha256: f ?? '' })('https://box/v1/info');
        const info = (await res.json()) as { setUp?: boolean };
        text = `Pinning: box answered ${res.status}, set up ${info.setUp === true ? 'yes' : 'no'}, via ${addr.candidates()[0]}`;
      } catch (e) {
        text = e instanceof TypeError ? "Can't reach your box." : 'Pinning: error';
      }
      if (live) setResult(text);
    })();
    return () => {
      live = false;
    };
  }, [a, f]);
  if (!E2E) return <Redirect href="/" />;
  return (
    <SafeAreaView style={styles.root}>
      <Text accessibilityLiveRegion="polite" style={styles.text}>
        {result}
      </Text>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, padding: space[6], backgroundColor: color.ground },
  text: { color: color.ink, fontSize: 17 },
});
