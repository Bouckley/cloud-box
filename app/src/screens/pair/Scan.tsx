import { parsePairLink } from '@cloudbox/core';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { color, radius, space, type } from '@/theme/tokens';
import { Button } from '../../ui/Button';
import { FieldError } from '../../ui/Field';
import { Notice } from '../../ui/Notice';
import { pairProblem } from './Password';

// M3 Copy table, "Pair, start" (camera hint). The refused-camera lines are
// not in the table yet (owner to approve).
export const COPY = {
  hint: 'Point the camera at the code on your computer.',
  noCamera: "Cloud Box can't use the camera.",
  noCameraNext: 'Turn on Camera for Cloud Box in Settings, then come back.',
  settings: 'Open Settings',
  back: 'Back',
};

/**
 * The camera, scanning QR codes only. The first pair link goes on to the
 * password; any other code says what's wrong and scanning carries on.
 */
export function ScanScreen() {
  const router = useRouter();
  const [permission, request] = useCameraPermissions();
  const [problem, setProblem] = useState<string | null>(null);
  const done = useRef(false);
  const t = type('full');

  const canAsk = permission !== null && !permission.granted && permission.canAskAgain;
  useEffect(() => {
    if (canAsk) void request();
  }, [canAsk, request]);

  const onScan = ({ data }: { data: string }) => {
    // The camera reports the same code many times a second.
    if (done.current) return;
    try {
      parsePairLink(data);
    } catch (e) {
      setProblem(pairProblem(e));
      return;
    }
    done.current = true;
    router.replace({ pathname: '/pair/password', params: { link: data } });
  };

  const refused = permission !== null && !permission.granted && !permission.canAskAgain;

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.body}>
        {permission?.granted ? (
          <>
            <View style={styles.frame}>
              <CameraView
                style={StyleSheet.absoluteFill}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={onScan}
                accessibilityLabel="Camera"
              />
            </View>
            <Text style={[styles.hint, { fontSize: t.body }]}>{COPY.hint}</Text>
            {problem ? <FieldError>{problem}</FieldError> : null}
          </>
        ) : refused ? (
          <>
            <Notice title={COPY.noCamera}>{COPY.noCameraNext}</Notice>
            <Button
              kind="primary"
              label={COPY.settings}
              onPress={() => void Linking.openSettings()}
            />
          </>
        ) : null}
        <Button label={COPY.back} onPress={() => router.back()} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.ground },
  body: { flex: 1, padding: space[4], gap: space[5] },
  frame: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: color.ink,
  },
  hint: { color: color.ink, lineHeight: 26 },
});
