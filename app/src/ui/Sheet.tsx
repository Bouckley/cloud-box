import type React from 'react';
import { useEffect, useRef, type ReactNode } from 'react';
import { AccessibilityInfo, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { color, radius, space, target } from '@/theme/tokens';
import { useType } from '@/theme/mode';

/** One choice in a sheet: its name, then one line on what it does. */
export function Choice({
  title,
  detail,
  note,
  danger,
  disabled,
  onPress,
}: {
  title: string;
  detail: string;
  /** Replaces the detail when the choice isn't available (why not). */
  note?: string | null;
  danger?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const t = useType();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${note ?? detail}`}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.choice, pressed && styles.pressed]}
    >
      <Text
        style={[
          styles.choiceTitle,
          { fontSize: t.body },
          danger && styles.danger,
          disabled && styles.off,
        ]}
      >
        {title}
      </Text>
      <Text style={[styles.choiceDetail, { fontSize: t.sm }, disabled && styles.off]}>
        {note ?? detail}
      </Text>
    </Pressable>
  );
}

/** Choices in one white group, a hairline between each. */
export function Choices({ children }: { children: ReactNode[] }) {
  return (
    <View style={styles.group}>
      {children.flatMap((c, i) =>
        i === 0 ? [c] : [<View key={`rule${i}`} style={styles.rule} />, c],
      )}
    </View>
  );
}

/**
 * A bottom sheet with a question, its choices and Cancel. Focus starts on
 * Cancel, the safe choice.
 */
export function Sheet({
  title,
  cancel,
  onClose,
  children,
}: {
  title: string;
  cancel: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const t = useType();
  const ref = useRef<React.ComponentRef<typeof Pressable>>(null);
  useEffect(() => {
    if (ref.current) AccessibilityInfo.sendAccessibilityEvent(ref.current, 'focus');
  }, []);
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable
        style={styles.scrim}
        accessibilityRole="none"
        onPress={onClose}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      />
      <SafeAreaView edges={['bottom']} style={styles.sheet} accessibilityViewIsModal>
        <Text accessibilityRole="header" style={[styles.title, { fontSize: t.lg }]}>
          {title}
        </Text>
        {children}
        <Pressable
          ref={ref}
          accessibilityRole="button"
          accessibilityLabel={cancel}
          onPress={onClose}
          style={({ pressed }) => [styles.cancel, pressed && styles.pressed]}
        >
          <Text style={[styles.cancelText, { fontSize: t.body }]}>{cancel}</Text>
        </Pressable>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(22, 24, 27, 0.4)' },
  sheet: {
    backgroundColor: color.ground,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingHorizontal: space[4],
    paddingTop: space[5],
    gap: space[3],
  },
  title: { color: color.ink, fontWeight: '700', textAlign: 'center', lineHeight: 26 },
  group: { backgroundColor: color.surface, borderRadius: radius.md, overflow: 'hidden' },
  rule: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: color.lineStrong,
    marginLeft: space[4],
  },
  choice: {
    minHeight: target + 16,
    paddingVertical: space[3],
    paddingHorizontal: space[4],
    gap: 2,
  },
  choiceTitle: { color: color.ink, fontWeight: '600', lineHeight: 24 },
  choiceDetail: { color: color.ink2, lineHeight: 21 },
  danger: { color: color.danger },
  off: { color: color.ink2, opacity: 0.6 },
  cancel: {
    minHeight: target + 4,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.surface,
    borderRadius: radius.md,
    marginBottom: space[2],
  },
  cancelText: { color: color.ink, fontWeight: '600' },
  pressed: { opacity: 0.6 },
});
