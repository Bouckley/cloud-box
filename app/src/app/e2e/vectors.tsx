import { ready, runVectorChecks } from '@cloudbox/crypto';
import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import vectors from '../../../../testdata/crypto-vectors.json';
import { color, space } from '@/theme/tokens';

const E2E = process.env.EXPO_PUBLIC_E2E === '1';

/**
 * E2E builds only: runs every crypto vector through the phone's libsodium
 * (react-native-libsodium plus our patch) and says whether all passed.
 */
export default function VectorsScreen() {
  const [result, setResult] = useState('Crypto vectors: running…');
  useEffect(() => {
    if (!E2E) return;
    let live = true;
    (async () => {
      try {
        await ready();
        const failed = runVectorChecks(vectors as never);
        if (live) {
          setResult(
            failed.length === 0
              ? 'Crypto vectors: all passed'
              : `Crypto vectors: ${failed.length} failed: ${failed.join(', ')}`,
          );
        }
      } catch (e) {
        if (live)
          setResult(`Crypto vectors: could not run (${e instanceof Error ? e.message : 'error'})`);
      }
    })();
    return () => {
      live = false;
    };
  }, []);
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
