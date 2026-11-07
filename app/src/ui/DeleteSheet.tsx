import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NotRemovable } from '@/backup/removeFromPhone';
import { color, radius, space, target } from '@/theme/tokens';
import { useType } from '@/theme/mode';
import { Choice } from './Sheet';

// M3 Copy table, "Delete sheet (phone)"; the Shared Library question is
// the owner's ruling (Task 11), its words proposed at the design review.
export const COPY = {
  one: 'Delete this photo?',
  many: (n: number) => `Delete ${n.toLocaleString()} photos?`,
  remove: 'Remove from iPhone and iCloud',
  removeDetail: (n: number, kept = 0) =>
    (n === 1 ? 'It stays safe on your box.' : 'They stay safe on your box.') +
    (kept === 0
      ? ''
      : kept === 1
        ? " 1 can't come off this iPhone yet, so it stays."
        : ` ${kept.toLocaleString()} can't come off this iPhone yet, so they stay.`),
  removing: 'Removing…',
  trash: 'Move to Trash',
  trashDetail: (n: number) =>
    n === 1
      ? "It's removed from your box too. You can restore it from Trash for 30 days."
      : "They're removed from your box too. You can restore them from Trash for 30 days.",
  trashing: 'Moving to Trash…',
  cancel: 'Cancel',
  why: {
    not_replicated: 'Not on the backup copy yet',
    not_on_phone: 'Not on this iPhone',
    shared: 'Shared library photo',
  } satisfies Record<NotRemovable, string>,
  sharedTitle: 'Do you use an iCloud Shared Library?',
  sharedDetail:
    "Photos in a Shared Library belong to everyone in it, and Cloud Box can't tell which ones are shared. If you use one, Cloud Box won't remove photos from this iPhone.",
  sharedNo: "No, I don't",
  sharedYes: 'Yes, I do',
  failed: 'Something went wrong. Try again.',
};

export type DeleteSheetProps = {
  count: number;
  /** Of several, how many can't come off the iPhone yet (the rest can). */
  kept?: number;
  /** Why removing from the iPhone isn't offered; `ask_shared` asks first; null: offered. */
  reason: NotRemovable | 'ask_shared' | null;
  /** Resolves with a reason when the box's recheck refused: the sheet stays and says why. */
  onRemove: () => Promise<NotRemovable | null | void>;
  onTrash: () => Promise<void>;
  onAnswerShared: (uses: boolean) => Promise<void>;
  onClose: () => void;
};

/**
 * Deleting from the phone: take the photo off the iPhone (it stays on the
 * box) or move it to Trash (gone from both, restorable for 30 days). Focus
 * starts on Cancel, the safe choice.
 */
export function DeleteSheet({
  count,
  kept = 0,
  reason,
  onRemove,
  onTrash,
  onAnswerShared,
  onClose,
}: DeleteSheetProps) {
  const t = useType();
  const [step, setStep] = useState<'choose' | 'shared'>('choose');
  const [busy, setBusy] = useState<'remove' | 'trash' | null>(null);
  const [failed, setFailed] = useState(false);
  const [refused, setRefused] = useState<NotRemovable | null>(null);
  const cancel = useRef<React.ComponentRef<typeof Pressable>>(null);

  useEffect(() => {
    if (cancel.current) AccessibilityInfo.sendAccessibilityEvent(cancel.current, 'focus');
  }, [step]);

  const act = async (what: 'remove' | 'trash', f: () => Promise<NotRemovable | null | void>) => {
    setBusy(what);
    setFailed(false);
    try {
      const why = await f();
      if (why) {
        setStep('choose');
        setRefused(why);
        return;
      }
      onClose();
    } catch {
      setFailed(true);
    } finally {
      setBusy(null);
    }
  };

  const remove = () => {
    if (reason === 'ask_shared') setStep('shared');
    else void act('remove', onRemove);
  };

  const answer = async (uses: boolean) => {
    await onAnswerShared(uses);
    if (uses) onClose();
    else await act('remove', onRemove);
  };

  const why = refused ?? (reason && reason !== 'ask_shared' ? reason : null);
  const unavailable = why ? COPY.why[why] : null;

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
        {step === 'choose' ? (
          <>
            <Text accessibilityRole="header" style={[styles.title, { fontSize: t.lg }]}>
              {count === 1 ? COPY.one : COPY.many(count)}
            </Text>
            <View style={styles.group}>
              <Choice
                title={busy === 'remove' ? COPY.removing : COPY.remove}
                detail={COPY.removeDetail(count, kept)}
                note={unavailable}
                disabled={!!unavailable || busy !== null}
                onPress={remove}
              />
              <View style={styles.rule} />
              <Choice
                title={busy === 'trash' ? COPY.trashing : COPY.trash}
                detail={COPY.trashDetail(count)}
                danger
                disabled={busy !== null}
                onPress={() => void act('trash', onTrash)}
              />
            </View>
          </>
        ) : (
          <>
            <Text accessibilityRole="header" style={[styles.title, { fontSize: t.lg }]}>
              {COPY.sharedTitle}
            </Text>
            <Text style={[styles.lede, { fontSize: t.sm }]}>{COPY.sharedDetail}</Text>
            <View style={styles.group}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={COPY.sharedNo}
                onPress={() => void answer(false)}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              >
                <Text style={[styles.rowText, { fontSize: t.body }]}>{COPY.sharedNo}</Text>
              </Pressable>
              <View style={styles.rule} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={COPY.sharedYes}
                onPress={() => void answer(true)}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              >
                <Text style={[styles.rowText, { fontSize: t.body }]}>{COPY.sharedYes}</Text>
              </Pressable>
            </View>
          </>
        )}
        {failed ? (
          <Text accessibilityRole="alert" style={[styles.failed, { fontSize: t.sm }]}>
            {COPY.failed}
          </Text>
        ) : null}
        <Pressable
          ref={cancel}
          accessibilityRole="button"
          accessibilityLabel={COPY.cancel}
          onPress={onClose}
          style={({ pressed }) => [styles.cancel, pressed && styles.pressed]}
        >
          <Text style={[styles.cancelText, { fontSize: t.body }]}>{COPY.cancel}</Text>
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
  lede: { color: color.ink2, lineHeight: 21, textAlign: 'center' },
  group: { backgroundColor: color.surface, borderRadius: radius.md, overflow: 'hidden' },
  rule: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: color.lineStrong,
    marginLeft: space[4],
  },
  row: { minHeight: target + 4, justifyContent: 'center', paddingHorizontal: space[4] },
  rowText: { color: color.ink, fontWeight: '600', textAlign: 'center' },
  failed: { color: color.danger, textAlign: 'center', lineHeight: 21 },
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
