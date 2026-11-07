import {
  groupItems,
  photoItems,
  type BannerInput,
  type Grouping,
  type ItemView,
  type LibrarySnapshot,
} from '@cloudbox/core';
import { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { BackupState } from '@/backup/runner';
import { color, radius, space, target, type } from '@/theme/tokens';
import type { Thumbs } from '../../thumbs';
import { PhotoGrid } from '../../ui/PhotoGrid';
import { SaveIcon, TrashIcon } from '../../ui/icons';
import { COPY as SAVE } from '../../ui/SaveSheet';
import { BackupLine, SafetyBanner } from '../../ui/SafetyBanner';

const GROUPINGS: { value: Grouping; label: string }[] = [
  { value: 'days', label: 'Days' },
  { value: 'months', label: 'Months' },
  { value: 'years', label: 'Years' },
];

function Segmented({ value, onChange }: { value: Grouping; onChange: (g: Grouping) => void }) {
  const t = type('full');
  return (
    <View style={styles.segmented} accessibilityRole="tablist">
      {GROUPINGS.map((g) => {
        const on = g.value === value;
        return (
          <Pressable
            key={g.value}
            accessibilityRole="tab"
            accessibilityLabel={g.label}
            accessibilityState={{ selected: on }}
            onPress={() => onChange(g.value)}
            style={[styles.segment, on && styles.segmentOn]}
          >
            <Text style={[styles.segmentText, { fontSize: t.sm }, on && styles.segmentTextOn]}>
              {g.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * The Photos tab: every photo in every album, newest first, under the
 * safety banner. Backup is automatic, so there is nothing to upload here.
 */
export function PhotosView({
  snapshot,
  banner,
  backup,
  thumbs,
  now,
  onOpen,
  onRefresh,
  onTrash,
  onBackup,
  onSave,
  canSave,
  said,
  refreshing,
}: {
  /** Null until the first sync. */
  snapshot: LibrarySnapshot | null;
  banner: BannerInput;
  backup: BackupState | null;
  thumbs: Thumbs;
  now: Date;
  onOpen: (id: string) => void;
  onRefresh: () => void;
  /** Until the Box tab (Task 14) holds it, Trash opens from here. */
  onTrash: () => void;
  /** The banner and the not-backed-up line open Backup. */
  onBackup: () => void;
  /** Save (ADR 0013) the photos chosen while selecting. */
  onSave: (items: ItemView[]) => void;
  /** Select and Save show only while a drive is plugged into the box. */
  canSave: boolean;
  /** How saving is going, or how it went. */
  said: string;
  refreshing: boolean;
}) {
  const { width } = useWindowDimensions();
  const [grouping, setGrouping] = useState<Grouping>('days');
  const items = useMemo(() => (snapshot ? photoItems(snapshot) : []), [snapshot]);
  const groups = useMemo(() => groupItems(items, grouping, { now }), [items, grouping, now]);
  const t = type('full');
  // Null unless selecting (ids, as the grid marks them).
  const [selected, setSelected] = useState<ReadonlySet<string> | null>(null);
  const toggle = (item: ItemView) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(item.id)) next.delete(item.id);
      else next.add(item.id);
      return next;
    });
  // The drive pulled out of the box mid-selection: nothing to save to.
  useEffect(() => {
    if (!canSave) setSelected(null);
  }, [canSave]);

  const header = (
    <View style={styles.header}>
      <View style={styles.titleRow}>
        <Text accessibilityRole="header" style={[styles.title, { fontSize: t.xl + 6 }]}>
          Photos
        </Text>
        <View style={styles.tools}>
          {canSave && items.length > 0 && !selected ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Select"
              onPress={() => setSelected(new Set())}
              style={({ pressed }) => [styles.select, pressed && styles.pressed]}
            >
              <Text style={[styles.selectText, { fontSize: t.body }]}>Select</Text>
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Trash"
            onPress={onTrash}
            hitSlop={4}
            style={({ pressed }) => [styles.trash, pressed && styles.pressed]}
          >
            <TrashIcon size={22} stroke={color.ink2} />
          </Pressable>
        </View>
      </View>
      {said ? (
        <Text accessibilityLiveRegion="polite" style={[styles.said, { fontSize: t.sm }]}>
          {said}
        </Text>
      ) : null}
      <SafetyBanner input={banner} now={now} photoCount={items.length} onPress={onBackup} />
      <BackupLine state={backup} onPress={onBackup} />
      {items.length > 0 ? <Segmented value={grouping} onChange={setGrouping} /> : null}
    </View>
  );

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      {items.length > 0 ? (
        <PhotoGrid
          groups={groups}
          grouping={grouping}
          width={width}
          thumbs={thumbs}
          onOpen={(item) => (selected ? toggle(item) : onOpen(item.id))}
          selected={selected}
          header={header}
          refreshing={refreshing}
          onRefresh={onRefresh}
        />
      ) : (
        <ScrollView
          contentContainerStyle={styles.pad}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          {header}
          <Text style={[styles.empty, { fontSize: t.body }]}>
            {snapshot ? 'No photos yet' : 'Opening your photos…'}
          </Text>
        </ScrollView>
      )}
      {selected ? (
        <View style={styles.bar} accessibilityLabel="Selection">
          <Text accessibilityLiveRegion="polite" style={[styles.barCount, { fontSize: t.body }]}>
            {selected.size === 0
              ? 'Choose photos'
              : selected.size === 1
                ? '1 selected'
                : `${selected.size.toLocaleString()} selected`}
          </Text>
          <View style={styles.barActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={SAVE.button}
              accessibilityState={{ disabled: selected.size === 0 }}
              disabled={selected.size === 0}
              onPress={() => {
                onSave(items.filter((i) => selected.has(i.id)));
                setSelected(null);
              }}
              style={({ pressed }) => [
                styles.barButton,
                styles.barPrimary,
                pressed && styles.pressed,
                selected.size === 0 && styles.off,
              ]}
            >
              <SaveIcon size={18} stroke={color.surface} />
              <Text style={[styles.barPrimaryText, { fontSize: t.body }]}>{SAVE.button}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel"
              onPress={() => setSelected(null)}
              style={({ pressed }) => [styles.barButton, pressed && styles.pressed]}
            >
              <Text style={[styles.barText, { fontSize: t.body }]}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.ground },
  pad: { paddingHorizontal: space[4] },
  header: { gap: space[3], paddingTop: space[2] },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: color.ink, fontWeight: '700', letterSpacing: -0.4, marginBottom: space[1] },
  trash: {
    width: target,
    height: target,
    borderRadius: target / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.6 },
  tools: { flexDirection: 'row', alignItems: 'center' },
  select: { minHeight: target, justifyContent: 'center', paddingHorizontal: space[3] },
  selectText: { color: color.safeStrong, fontWeight: '600' },
  said: { color: color.ink2, lineHeight: 21, paddingHorizontal: space[1] },
  bar: {
    backgroundColor: color.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.lineStrong,
    paddingHorizontal: space[4],
    paddingTop: space[3],
    paddingBottom: space[6],
    gap: space[3],
  },
  barCount: { color: color.ink, fontWeight: '600', textAlign: 'center' },
  barActions: { flexDirection: 'row', flexWrap: 'wrap', gap: space[3] },
  barButton: {
    flexGrow: 1,
    minHeight: target,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
    paddingHorizontal: space[4],
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.lineStrong,
    backgroundColor: color.surface,
  },
  barPrimary: { backgroundColor: color.ink, borderColor: color.ink },
  barPrimaryText: { color: color.surface, fontWeight: '700' },
  barText: { color: color.ink, fontWeight: '600' },
  off: { opacity: 0.55 },
  segmented: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: radius.md,
    backgroundColor: color.track,
    marginTop: space[2],
  },
  segment: {
    flex: 1,
    minHeight: target - 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
  },
  segmentOn: {
    backgroundColor: color.surface,
    shadowColor: '#000000',
    shadowOpacity: 0.08,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
  },
  segmentText: { color: color.ink2, fontWeight: '500' },
  segmentTextOn: { color: color.ink, fontWeight: '600' },
  empty: { color: color.ink2, lineHeight: 24, paddingTop: space[8], textAlign: 'center' },
});
