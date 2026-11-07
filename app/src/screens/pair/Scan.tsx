import { parsePairLink } from '@cloudbox/core';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { color, radius, space } from '@/theme/tokens';
import { useType } from '@/theme/mode';
import { Button } from '../../ui/Button';
import { FieldError } from '../../ui/Field';
import { Notice } from '../../ui/Notice';
import { pairProblem } from './Password';

// M3 Copy table, "Pair, start" (camera hint) and "Pair, more" (camera refused).
export const COPY = {
  hint: 'Point the camera at the code on your computer.',
  noCamera: "Cloud Box can't use the camera.",
  noCameraNext: 'Turn on Camera for Cloud Box in Settings, then come back.',
  settings: 'Open Settings',
  back: 'Back',
};

const CORNER = 36;
const STROKE = 4;
const CORNERS = [
  {
    key: 'tl',
    top: 0,
    left: 0,
    borderTopWidth: STROKE,
    borderLeftWidth: STROKE,
    borderTopLeftRadius: 14,
  },
  {
    key: 'tr',
    top: 0,
    right: 0,
    borderTopWidth: STROKE,
    borderRightWidth: STROKE,
    borderTopRightRadius: 14,
  },
  {
    key: 'bl',
    bottom: 0,
    left: 0,
    borderBottomWidth: STROKE,
    borderLeftWidth: STROKE,
    borderBottomLeftRadius: 14,
  },
  {
    key: 'br',
    bottom: 0,
    right: 0,
    borderBottomWidth: STROKE,
    borderRightWidth: STROKE,
    borderBottomRightRadius: 14,
  },
] as const;

/**
 * Where to line the code up: four white corners of a square in the middle
 * of the camera. For the eye only; the camera reads a code anywhere in view.
 */
function Viewfinder() {
  const { width, height } = useWindowDimensions();
  const side = Math.min(280, Math.round(Math.min(width, height) * 0.7));
  return (
    <View
      style={styles.centre}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View testID="viewfinder" style={{ width: side, height: side }}>
        {CORNERS.map(({ key, ...edge }) => (
          <View key={key} testID={`corner-${key}`} style={[styles.corner, edge]} />
        ))}
      </View>
    </View>
  );
}

/**
 * The camera, filling the screen and scanning QR codes only. The first pair link goes on to the
 * password; any other code says what's wrong and scanning carries on.
 */
export function ScanScreen() {
  const router = useRouter();
  const [permission, request] = useCameraPermissions();
  const [problem, setProblem] = useState<string | null>(null);
  const done = useRef(false);
  const t = useType();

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

  if (permission?.granted) {
    return (
      <View style={styles.camera}>
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={onScan}
          accessibilityLabel="Camera"
        />
        <Viewfinder />
        <SafeAreaView edges={['bottom']} style={styles.panel}>
          <Text style={[styles.overHint, { fontSize: t.body }]}>{COPY.hint}</Text>
          {problem ? (
            <View style={styles.problem}>
              <FieldError>{problem}</FieldError>
            </View>
          ) : null}
          <Button label={COPY.back} onPress={() => router.back()} />
        </SafeAreaView>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.body}>
        {refused ? (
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
  camera: { flex: 1, backgroundColor: '#000000' },
  centre: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  corner: {
    position: 'absolute',
    width: CORNER,
    height: CORNER,
    borderColor: '#FFFFFF',
  },
  // Dark enough behind the words to read them over any scene (AA on white text).
  panel: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: space[4],
    paddingTop: space[4],
    gap: space[3],
    backgroundColor: 'rgba(22, 24, 27, 0.72)',
  },
  overHint: { color: '#FFFFFF', lineHeight: 26, textAlign: 'center', fontWeight: '600' },
  problem: { backgroundColor: color.surface, borderRadius: radius.md, padding: space[3] },
});
