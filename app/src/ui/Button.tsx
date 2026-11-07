import { Pressable, StyleSheet, Text } from 'react-native';
import { color, radius, space, target } from '@/theme/tokens';
import { useType } from '@/theme/mode';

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
  kind?: 'primary' | 'secondary' | 'ink';
  busy?: boolean;
  busyLabel?: string;
  disabled?: boolean;
}) {
  const off = !!disabled || !!busy;
  const shown = busy && busyLabel ? busyLabel : label;
  const t = useType();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={shown}
      accessibilityState={{ disabled: off, busy: !!busy }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        styles[kind],
        pressed && styles[`${kind}Pressed`],
        off && styles.off,
      ]}
    >
      <Text
        style={[
          styles.label,
          { fontSize: t.body },
          kind === 'secondary' ? styles.secondaryLabel : styles.primaryLabel,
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
  // Firm and reversible, not red (DESIGN.md: Move to Trash, Remove a device).
  ink: { backgroundColor: color.ink },
  inkPressed: { backgroundColor: color.ink3 },
  off: { opacity: 0.55 },
  label: { fontWeight: '700', textAlign: 'center' },
  primaryLabel: { color: color.surface },
  secondaryLabel: { color: color.ink, fontWeight: '600' },
});
