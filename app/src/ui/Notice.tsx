import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { color, radius, space } from '@/theme/tokens';
import { useType } from '@/theme/mode';
import { WarningIcon } from './icons';

/**
 * DESIGN.md Notice: a white strip with a hairline, a warning icon beside the
 * words. Ink on white, never amber: it is not one of amber's meanings.
 */
export function Notice({ title, children }: { title: string; children?: ReactNode }) {
  const t = useType();
  return (
    <View style={styles.notice} accessibilityRole="alert">
      <WarningIcon size={20} />
      <View style={styles.words}>
        <Text style={[styles.title, { fontSize: t.body }]}>{title}</Text>
        {children ? <Text style={[styles.body, { fontSize: t.sm }]}>{children}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space[3],
    padding: space[4],
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.lineStrong,
    backgroundColor: color.surface,
  },
  words: { flex: 1, gap: space[1] },
  title: { color: color.ink, fontWeight: '600', lineHeight: 24 },
  body: { color: color.ink2, lineHeight: 22 },
});
