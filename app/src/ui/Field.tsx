import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { color, radius, space, target } from '@/theme/tokens';
import { useType } from '@/theme/mode';
import { WarningIcon } from './icons';

/**
 * A labelled field (DESIGN.md Inputs): label above, then the input, then
 * any error. The error stays until the text changes and is read with the
 * field. Never timed.
 */
export function Field({
  label,
  error,
  ...input
}: { label: string; error?: string | null } & Omit<TextInputProps, 'accessibilityLabel'>) {
  const [focused, setFocused] = useState(false);
  const t = useType();
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { fontSize: t.sm }]} importantForAccessibility="no">
        {label}
      </Text>
      <TextInput
        {...input}
        accessibilityLabel={label}
        accessibilityHint={error ?? undefined}
        onFocus={(e) => {
          setFocused(true);
          input.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          input.onBlur?.(e);
        }}
        style={[styles.input, { fontSize: t.body }, focused && styles.focused]}
        placeholderTextColor={color.ink2}
      />
      {error ? <FieldError>{error}</FieldError> : null}
    </View>
  );
}

/** The web's form error: warning icon and words, never colour alone. */
export function FieldError({ children }: { children: ReactNode }) {
  const t = useType();
  return (
    <View style={styles.error} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <WarningIcon size={20} stroke={color.danger} />
      <Text style={[styles.errorText, { fontSize: t.sm }]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: space[2] },
  label: { color: color.ink, fontWeight: '600' },
  input: {
    minHeight: target,
    borderWidth: 1,
    borderColor: color.lineStrong,
    borderRadius: radius.md,
    backgroundColor: color.surface,
    paddingHorizontal: space[4],
    paddingVertical: space[2],
    color: color.ink,
  },
  focused: { borderColor: color.focus, borderWidth: 2 },
  error: { flexDirection: 'row', alignItems: 'flex-start', gap: space[2] },
  errorText: { flex: 1, color: color.danger, fontWeight: '600', lineHeight: 22 },
});
