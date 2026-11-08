import { StyleSheet, View } from 'react-native';
import { color } from '@/theme/tokens';

/** A thin bar, 0 to 1, read by VoiceOver as a percentage. */
export function ProgressBar({ value, label }: { value: number; label: string }) {
  const share = Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(share * 100) }}
      style={styles.track}
    >
      <View style={[styles.fill, { width: `${share * 100}%` }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 8, borderRadius: 4, backgroundColor: color.track, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: color.safe },
});
