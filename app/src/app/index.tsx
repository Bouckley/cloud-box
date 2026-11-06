import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { color, space, type } from '@/theme/tokens';

// The first screen of pairing (M3 Copy table). Task 7 adds the camera and
// the rest of the flow.
export default function ConnectScreen() {
  const t = type('full');
  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.body}>
        <Text accessibilityRole="header" style={[styles.title, { fontSize: t.xl }]}>
          Connect to your box
        </Text>
        <Text style={[styles.text, { fontSize: t.body }]}>
          On your computer, open Cloud Box and go to Box › Add a device.
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.ground },
  body: { padding: space[6], gap: space[3] },
  title: { color: color.ink, fontWeight: '700' },
  text: { color: color.ink2, lineHeight: 26 },
});
