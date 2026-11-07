import type React from 'react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Modal, Pressable, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { color, radius, space, target } from '@/theme/tokens';
import { useType } from '@/theme/mode';
import { Button } from './Button';
import { FieldError } from './Field';

/**
 * A bottom sheet that asks one thing and does it: a question, what happens,
 * any fields, then the action and Cancel. `onConfirm` resolves to close; a
 * throw keeps the sheet open and says `failed`. Focus starts on Cancel.
 */
export function FormSheet({
  title,
  lede,
  action,
  busyLabel,
  kind = 'primary',
  failed,
  onConfirm,
  onClose,
  children,
}: {
  title: string;
  lede?: string;
  action: string;
  busyLabel: string;
  kind?: 'primary' | 'ink';
  failed: string;
  /** Return false to stay open without saying anything went wrong (a field said why). */
  onConfirm: () => Promise<boolean | void>;
  onClose: () => void;
  children?: ReactNode;
}) {
  const t = useType();
  const [busy, setBusy] = useState(false);
  const [broke, setBroke] = useState(false);
  const cancel = useRef<React.ComponentRef<typeof Pressable>>(null);
  useEffect(() => {
    if (cancel.current) AccessibilityInfo.sendAccessibilityEvent(cancel.current, 'focus');
  }, []);

  const confirm = async () => {
    setBusy(true);
    setBroke(false);
    try {
      const stay = (await onConfirm()) === false;
      setBusy(false);
      if (!stay) onClose();
    } catch {
      setBroke(true);
      setBusy(false);
    }
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={busy ? () => {} : onClose}>
      <Pressable
        style={styles.scrim}
        accessibilityRole="none"
        onPress={busy ? undefined : onClose}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      />
      <SafeAreaView edges={['bottom']} style={styles.sheet} accessibilityViewIsModal>
        <Text accessibilityRole="header" style={[styles.title, { fontSize: t.lg }]}>
          {title}
        </Text>
        {lede ? <Text style={[styles.lede, { fontSize: t.body }]}>{lede}</Text> : null}
        {children}
        {broke ? <FieldError>{failed}</FieldError> : null}
        <Button
          kind={kind}
          label={action}
          busy={busy}
          busyLabel={busyLabel}
          onPress={() => void confirm()}
        />
        <Pressable
          ref={cancel}
          accessibilityRole="button"
          accessibilityLabel="Cancel"
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          onPress={onClose}
          style={({ pressed }) => [styles.cancel, pressed && styles.pressed]}
        >
          <Text style={[styles.cancelText, { fontSize: t.body }]}>Cancel</Text>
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
    gap: space[4],
  },
  title: { color: color.ink, fontWeight: '700', textAlign: 'center', lineHeight: 26 },
  lede: { color: color.ink2, lineHeight: 24, textAlign: 'center' },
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
