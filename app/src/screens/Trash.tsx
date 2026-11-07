import type { ItemView, TrashView } from '@cloudbox/core';
import { useEffect, useState } from 'react';
import { Alert, FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { color, radius, space, target } from '@/theme/tokens';
import { useType } from '@/theme/mode';
import type { Thumbs } from '../thumbs';
import { ChevronLeftIcon, RestoreIcon, TrashIcon } from '../ui/icons';

// The M2 Copy table's Trash words, as on the web.
const nameOf = (item: ItemView) => item.meta?.name ?? "Item that can't be read";

export function daysLeftText(n: number): string {
  if (n <= 0) return 'Less than a day left';
  return n === 1 ? '1 day left' : `${n} days left`;
}

function Thumb({ item, thumbs }: { item: ItemView; thumbs: Thumbs }) {
  const [uri, setUri] = useState(() => thumbs.peek(item.id) ?? null);
  useEffect(() => {
    if (uri) return;
    let live = true;
    void thumbs.get(item).then((u) => {
      if (live && u) setUri(u);
    });
    return () => {
      live = false;
    };
  }, [item, thumbs, uri]);
  return (
    <View style={styles.thumb}>
      {uri ? (
        <Image accessibilityIgnoresInvertColors source={{ uri }} style={StyleSheet.absoluteFill} />
      ) : null}
    </View>
  );
}

/**
 * Trash (full mode): what was deleted, how long until the box removes it,
 * Restore, and Delete forever or Empty Trash after a native confirm.
 */
export function TrashList({
  items,
  thumbs,
  onRestore,
  onDeleteForever,
  onClose,
  loadFailed = false,
  onRetry,
}: {
  /** Null while loading. */
  items: TrashView[] | null;
  thumbs: Thumbs;
  onRestore: (id: string) => Promise<void>;
  onDeleteForever: (ids: string[]) => Promise<void>;
  onClose: () => void;
  /** The list couldn't be fetched: say so rather than "Trash is empty". */
  loadFailed?: boolean;
  onRetry?: () => void;
}) {
  const t = useType();
  const [said, setSaid] = useState('');
  const [failed, setFailed] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const restore = async (item: ItemView) => {
    setBusy(item.id);
    setFailed('');
    try {
      await onRestore(item.id);
      setSaid(`Restored ${nameOf(item)}`);
    } catch {
      setSaid('');
      setFailed(`Couldn't restore ${nameOf(item)}. Try again.`);
    } finally {
      setBusy(null);
    }
  };

  const confirm = (
    title: string,
    detail: string | undefined,
    button: string,
    ids: string[],
    failure: string,
  ) =>
    Alert.alert(title, detail, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: button,
        style: 'destructive',
        onPress: () => {
          setFailed('');
          setSaid('');
          onDeleteForever(ids).catch(() => setFailed(failure));
        },
      },
    ]);

  const list = items ?? [];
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
        {list.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Empty Trash"
            onPress={() =>
              confirm(
                'Empty Trash?',
                `Delete ${list.length.toLocaleString()} ${
                  list.length === 1 ? 'item' : 'items'
                } forever? This can't be undone.`,
                'Empty Trash',
                list.map((v) => v.item.id),
                "Couldn't empty Trash. Check the list, then try again.",
              )
            }
            style={({ pressed }) => [styles.empty, pressed && styles.pressed]}
          >
            <TrashIcon size={18} stroke={color.danger} />
            <Text style={[styles.emptyText, { fontSize: t.sm }]}>Empty Trash</Text>
          </Pressable>
        ) : null}
      </View>
      <FlatList
        data={list}
        keyExtractor={(v) => v.item.id}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <View style={styles.head}>
            <Text accessibilityRole="header" style={[styles.title, { fontSize: t.xl + 6 }]}>
              Trash
            </Text>
            <Text accessibilityLiveRegion="polite" style={[styles.said, { fontSize: t.sm }]}>
              {said}
            </Text>
            {failed ? (
              <Text accessibilityRole="alert" style={[styles.failed, { fontSize: t.sm }]}>
                {failed}
              </Text>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          loadFailed ? (
            <View style={styles.none}>
              <Text accessibilityRole="alert" style={[styles.noneText, { fontSize: t.body }]}>
                Couldn't open Trash. Check your connection and try again.
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Try again"
                onPress={onRetry}
                style={({ pressed }) => [styles.retry, pressed && { opacity: 0.6 }]}
              >
                <Text style={[styles.retryText, { fontSize: t.body }]}>Try again</Text>
              </Pressable>
            </View>
          ) : items ? (
            <View style={styles.none}>
              <TrashIcon size={40} stroke={color.ink2} />
              <Text style={[styles.noneTitle, { fontSize: t.lg }]}>Trash is empty</Text>
              <Text style={[styles.noneText, { fontSize: t.sm }]}>
                Photos and files you delete wait here for 30 days, then your box removes them.
              </Text>
            </View>
          ) : undefined
        }
        ItemSeparatorComponent={() => <View style={styles.rule} />}
        renderItem={({ item: { item, daysLeft } }) => (
          <View style={styles.row}>
            <Thumb item={item} thumbs={thumbs} />
            <View style={styles.words}>
              <Text numberOfLines={1} style={[styles.name, { fontSize: t.body }]}>
                {nameOf(item)}
              </Text>
              <Text style={[styles.left, { fontSize: t.sm }]}>{daysLeftText(daysLeft)}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Restore ${nameOf(item)}`}
              accessibilityState={{ busy: busy === item.id }}
              disabled={busy !== null}
              onPress={() => void restore(item)}
              style={({ pressed }) => [styles.restore, pressed && styles.pressed]}
            >
              <RestoreIcon size={18} stroke={color.safeStrong} />
              <Text style={[styles.restoreText, { fontSize: t.sm }]}>
                {busy === item.id ? 'Restoring…' : 'Restore'}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Delete forever ${nameOf(item)}`}
              onPress={() =>
                confirm(
                  "Delete forever? This can't be undone.",
                  undefined,
                  'Delete forever',
                  [item.id],
                  `Couldn't delete ${nameOf(item)} forever. Try again.`,
                )
              }
              style={({ pressed }) => [styles.icon, pressed && styles.pressed]}
            >
              <TrashIcon size={20} stroke={color.danger} />
            </Pressable>
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  retry: {
    minHeight: target,
    paddingHorizontal: space[5],
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    backgroundColor: color.surface,
  },
  retryText: { color: color.ink, fontWeight: '600' },
  root: { flex: 1, backgroundColor: color.ground },
  bar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: space[2],
  },
  back: { width: target, height: target, alignItems: 'center', justifyContent: 'center' },
  empty: {
    minHeight: target,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    paddingHorizontal: space[3],
  },
  emptyText: { color: color.danger, fontWeight: '600' },
  content: { paddingHorizontal: space[4], paddingBottom: space[10] },
  head: { gap: space[2], paddingBottom: space[3] },
  title: { color: color.ink, fontWeight: '700', letterSpacing: -0.4 },
  said: { color: color.safeInk, lineHeight: 21 },
  failed: { color: color.danger, lineHeight: 21 },
  none: { alignItems: 'center', gap: space[3], paddingTop: space[10], paddingHorizontal: space[4] },
  noneTitle: { color: color.ink, fontWeight: '600' },
  noneText: { color: color.ink2, lineHeight: 21, textAlign: 'center' },
  rule: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: color.line,
    marginLeft: 56 + space[3],
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[2] },
  thumb: {
    width: 56,
    height: 56,
    borderRadius: radius.xs,
    overflow: 'hidden',
    backgroundColor: color.surfaceSunk,
  },
  words: { flex: 1, gap: 2 },
  name: { color: color.ink, lineHeight: 22 },
  left: { color: color.ink2, lineHeight: 20 },
  restore: {
    minHeight: target,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
    paddingHorizontal: space[3],
    borderRadius: radius.pill,
    backgroundColor: color.safeTint,
  },
  restoreText: { color: color.safeStrong, fontWeight: '600' },
  icon: { width: target, height: target, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
});
