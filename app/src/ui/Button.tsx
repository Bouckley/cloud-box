import { Pressable, StyleSheet, Text } from 'react-native';
import { color, radius, space, target, type } from '@/theme/tokens';

/**
 * The pill button (DESIGN.md Buttons): at least 48 pt, full row width on a
 * phone. Primary is the one green action on a screen; busy keeps it in place
 * and says what is happening instead of a spinner.
 */
export function Button({
  label,
  onPress,
  kind = 'secondary',
  busy,
  busyLabel,
  disabled,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary';
  busy?: boolean;
  busyLabel?: string;
  disabled?: boolean;
}) {
  const off = !!disabled || !!busy;
  const shown = busy && busyLabel ? busyLabel : label;
  const t = type('full');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={shown}
      accessibilityState={{ disabled: off, busy: !!busy }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        kind === 'primary' ? styles.primary : styles.secondary,
        pressed && (kind === 'primary' ? styles.primaryPressed : styles.secondaryPressed),
        off && styles.off,
      ]}
    >
      <Text
        style={[
          styles.label,
          { fontSize: t.body },
          kind === 'primary' ? styles.primaryLabel : styles.secondaryLabel,
        ]}
      >
        {shown}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: target,
    minWidth: target,
    paddingHorizontal: space[5],
    paddingVertical: space[2],
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'stretch',
  },
  primary: { backgroundColor: color.safe },
  primaryPressed: { backgroundColor: color.safeStrong },
  secondary: { backgroundColor: color.surface, borderWidth: 1, borderColor: color.lineStrong },
  secondaryPressed: { backgroundColor: color.surfaceSunk },
  off: { opacity: 0.55 },
  label: { fontWeight: '700', textAlign: 'center' },
  primaryLabel: { color: color.surface },
  secondaryLabel: { color: color.ink, fontWeight: '600' },
});
