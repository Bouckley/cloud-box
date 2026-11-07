import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { color, space, target, type, type Mode } from '@/theme/tokens';
import { ChevronLeftIcon } from './icons';

/**
 * A pushed page: Back, a large title, then its content in a scroll view so
 * the largest text sizes never clip (as Trash lays out its header).
 */
export function Page({
  title,
  onClose,
  busy,
  mode = 'full',
  children,
}: {
  title: string;
  onClose: () => void;
  busy?: boolean;
  mode?: Mode;
  children?: ReactNode;
}) {
  const t = type(mode);
  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.bar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={onClose}
          style={({ pressed }) => [styles.back, pressed && styles.pressed]}
        >
          <ChevronLeftIcon size={24} stroke={color.ink} />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.content} accessibilityState={{ busy: !!busy }}>
        <Text accessibilityRole="header" style={[styles.title, { fontSize: t.xl + 6 }]}>
          {title}
        </Text>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.ground },
  bar: { flexDirection: 'row', paddingHorizontal: space[2] },
  back: { width: target, height: target, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  content: { paddingHorizontal: space[4], paddingBottom: space[10], gap: space[4] },
  title: { color: color.ink, fontWeight: '700', letterSpacing: -0.4 },
});
