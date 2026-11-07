import {
  groupItems,
  photoItems,
  type BannerInput,
  type Grouping,
  type LibrarySnapshot,
} from '@cloudbox/core';
import { useMemo, useState } from 'react';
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
import { TrashIcon } from '../../ui/icons';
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
  refreshing: boolean;
}) {
  const { width } = useWindowDimensions();
  const [grouping, setGrouping] = useState<Grouping>('days');
  const items = useMemo(() => (snapshot ? photoItems(snapshot) : []), [snapshot]);
  const groups = useMemo(() => groupItems(items, grouping, { now }), [items, grouping, now]);
  const t = type('full');

  const header = (
    <View style={styles.header}>
      <View style={styles.titleRow}>
        <Text accessibilityRole="header" style={[styles.title, { fontSize: t.xl + 6 }]}>
          Photos
        </Text>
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
          onOpen={(item) => onOpen(item.id)}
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
