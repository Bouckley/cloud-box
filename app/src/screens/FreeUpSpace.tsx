import { numberText } from '@cloudbox/core';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native';
import { color, radius, space } from '@/theme/tokens';
import { useType } from '@/theme/mode';
import { Button } from '../ui/Button';
import { COPY as SHEET } from '../ui/DeleteSheet';
import { Page } from '../ui/Page';

const photos = (n: number) => (n === 1 ? '1 photo' : `${numberText(n)} photos`);

// M3 Copy table, "Free up space"; one photo reads as one.
export const COPY = {
  title: 'Free up space',
  plan: (n: number) =>
    `Remove ${photos(n)} from your iPhone and iCloud. ${
      n === 1 ? 'It stays' : 'They stay'
    } safe on your box.`,
  keeps: 'Photos from the last 30 days and your Favourites stay on this iPhone.',
  button: (n: number) => `Remove ${photos(n)}`,
  removing: 'Removing…',
  none: "Nothing to remove yet. Photos can be removed once they're on the backup copy.",
  after: (n: number) =>
    `Removed ${photos(n)}. ${
      n === 1 ? "It's" : "They're"
    } in Recently Deleted on this iPhone for 30 days.`,
  checking: 'Checking your photos',
  failed: SHEET.failed,
  retry: 'Try again',
};

type View_ =
  | { kind: 'checking' }
  | { kind: 'plan'; count: number }
  | { kind: 'removing'; count: number }
  | { kind: 'removed'; count: number }
  | { kind: 'failed' };

/**
 * Free up space: says how many photos would come off the iPhone (only those
 * on the backup copy, not the last 30 days or Favourites), then iOS asks.
 * Shared Library users are never offered it (owner ruling, Task 11).
 */
export function FreeUpSpaceView({
  plan,
  remove,
  sharedLibrary,
  onAnswerShared,
  onClose,
}: {
  /** Works out what can go now (syncs first). */
  plan: () => Promise<{ count: number }>;
  /** Removes the last plan's photos that still qualify; iOS asks first. */
  remove: () => Promise<{ removed: number; kept: number }>;
  sharedLibrary: boolean | null;
  onAnswerShared: (uses: boolean) => Promise<void>;
  onClose: () => void;
}) {
  const t = useType();
  const [shared, setShared] = useState(sharedLibrary);
  const [view, setView] = useState<View_>({ kind: 'checking' });

  const load = useCallback(async () => {
    setView({ kind: 'checking' });
    try {
      setView({ kind: 'plan', count: (await plan()).count });
    } catch {
      setView({ kind: 'failed' });
    }
  }, [plan]);

  useEffect(() => {
    // The stored answer, not this page's: answering mustn't reload the plan.
    if (sharedLibrary !== true) void load();
  }, [load, sharedLibrary]);

  const doRemove = async (count: number) => {
    setView({ kind: 'removing', count });
    try {
      const { removed } = await remove();
      // Zero: iOS's prompt was declined, or nothing qualified any more.
      if (removed > 0) setView({ kind: 'removed', count: removed });
      else await load();
    } catch {
      setView({ kind: 'failed' });
    }
  };

  const answer = async (uses: boolean, count: number) => {
    try {
      await onAnswerShared(uses);
    } catch {
      setView({ kind: 'failed' });
      return;
    }
    setShared(uses);
    if (!uses) await doRemove(count);
  };

  const start = (count: number) => {
    if (shared === false) {
      void doRemove(count);
      return;
    }
    Alert.alert(SHEET.sharedTitle, SHEET.sharedDetail, [
      { text: SHEET.sharedNo, onPress: () => void answer(false, count) },
      { text: SHEET.sharedYes, onPress: () => void answer(true, count) },
    ]);
  };

  let body;
  if (shared === true) {
    body = <Text style={[styles.lede, { fontSize: t.body }]}>{SHEET.sharedDetail}</Text>;
  } else if (view.kind === 'checking') {
    body = (
      <ActivityIndicator
        accessibilityLabel={COPY.checking}
        color={color.ink2}
        style={styles.spinner}
      />
    );
  } else if (view.kind === 'failed') {
    body = (
      <>
        <Text accessibilityRole="alert" style={[styles.failed, { fontSize: t.body }]}>
          {COPY.failed}
        </Text>
        <Button label={COPY.retry} onPress={() => void load()} />
      </>
    );
  } else if (view.kind === 'removed') {
    body = (
      <Text accessibilityRole="alert" style={[styles.done, { fontSize: t.body }]}>
        {COPY.after(view.count)}
      </Text>
    );
  } else if (view.count === 0) {
    body = <Text style={[styles.lede, { fontSize: t.body }]}>{COPY.none}</Text>;
  } else {
    const busy = view.kind === 'removing';
    body = (
      <>
        <View style={styles.card}>
          <Text style={[styles.plan, { fontSize: t.body }]}>{COPY.plan(view.count)}</Text>
          <Text style={[styles.lede, { fontSize: t.sm }]}>{COPY.keeps}</Text>
        </View>
        <Button
          kind="primary"
          label={COPY.button(view.count)}
          busy={busy}
          busyLabel={COPY.removing}
          onPress={() => start(view.count)}
        />
      </>
    );
  }

  return (
    <Page title={COPY.title} onClose={onClose} busy={view.kind !== 'plan'}>
      {body}
    </Page>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: color.surface,
    borderRadius: radius.md,
    padding: space[4],
    gap: space[2],
  },
  plan: { color: color.ink, fontWeight: '600', lineHeight: 24 },
  lede: { color: color.ink2, lineHeight: 24 },
  done: { color: color.safeInk, lineHeight: 24 },
  failed: { color: color.danger, lineHeight: 24 },
  spinner: { alignSelf: 'flex-start', paddingVertical: space[4] },
});
