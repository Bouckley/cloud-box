import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { color, space, type, type Mode } from '@/theme/tokens';
import { BoxIcon } from './icons';

/**
 * The single-task page, as on the web's entry pages (DESIGN.md Entry Pages):
 * the product mark, one heading, one sentence of why, then the job. It
 * scrolls, so 200% text never clips.
 */
export function Solo({
  title,
  lede,
  busy,
  mode = 'full',
  children,
}: {
  title: string;
  lede?: ReactNode;
  busy?: boolean;
  mode?: Mode;
  children?: ReactNode;
}) {
  const t = type(mode);
  return (
    <SafeAreaView style={styles.root}>
      <ScrollView
        contentContainerStyle={styles.panel}
        keyboardShouldPersistTaps="handled"
        accessibilityState={{ busy: !!busy }}
      >
        <View style={styles.brand}>
          <BoxIcon size={24} />
          <Text style={[styles.brandText, { fontSize: t.body }]}>Cloud Box</Text>
        </View>
        <Text accessibilityRole="header" style={[styles.title, { fontSize: t.xl }]}>
          {title}
        </Text>
        {lede ? <Text style={[styles.lede, { fontSize: t.body }]}>{lede}</Text> : null}
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.ground },
  panel: { flexGrow: 1, paddingHorizontal: space[4], paddingVertical: space[6], gap: space[5] },
  brand: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  brandText: { color: color.ink, fontWeight: '700' },
  title: { color: color.ink, fontWeight: '700', letterSpacing: -0.2 },
  lede: { color: color.ink2, lineHeight: 26 },
});
