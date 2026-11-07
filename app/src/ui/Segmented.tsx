import type { Grouping } from '@cloudbox/core';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { color, radius, space, target } from '@/theme/tokens';
import { useType } from '@/theme/mode';

const GROUPINGS: { value: Grouping; label: string }[] = [
  { value: 'days', label: 'Days' },
  { value: 'months', label: 'Months' },
  { value: 'years', label: 'Years' },
];

/** Days / Months / Years above a timeline. */
export function Segmented({
  value,
  onChange,
}: {
  value: Grouping;
  onChange: (g: Grouping) => void;
}) {
  const t = useType();
  return (
    <View style={styles.segmented} accessibilityRole="tablist">
      {GROUPINGS.map((g) => {
        const on = g.value === value;
        return (
          <Pressable
            key={g.value}
            accessibilityRole="tab"
            accessibilityLabel={g.label}
            accessibilityState={{ selected: on }}
            onPress={() => onChange(g.value)}
            style={[styles.segment, on && styles.segmentOn]}
          >
            <Text style={[styles.segmentText, { fontSize: t.sm }, on && styles.segmentTextOn]}>
              {g.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  segmented: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: radius.md,
    backgroundColor: color.track,
    marginTop: space[2],
  },
  segment: {
    flex: 1,
    minHeight: target - 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
  },
  segmentOn: {
    backgroundColor: color.surface,
    shadowColor: '#000000',
    shadowOpacity: 0.08,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
  },
  segmentText: { color: color.ink2, fontWeight: '500' },
  segmentTextOn: { color: color.ink, fontWeight: '600' },
});
