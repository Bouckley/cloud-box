import { Redirect } from 'expo-router';
import { StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSession } from '@/session';
import { color, space, type } from '@/theme/tokens';

// A stand-in until Task 10 builds the timeline: the heading pairing lands on.
export default function Photos() {
  const { state } = useSession();
  if (state !== 'ready') return <Redirect href="/" />;
  return (
    <SafeAreaView style={styles.root}>
      <Text accessibilityRole="header" style={[styles.title, { fontSize: type('full').xl }]}>
        Photos
      </Text>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.ground, padding: space[4] },
  title: { color: color.ink, fontWeight: '700' },
});
