import {
  groupItems,
  photoItems,
  type BannerInput,
  type Grouping,
  type ItemView,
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
import { color, space, target, type } from '@/theme/tokens';
import type { Thumbs } from '../../thumbs';
import { PhotoGrid } from '../../ui/PhotoGrid';
import { ProgressBar } from '../../ui/ProgressBar';
import { AlbumsIcon, SaveIcon, TrashIcon } from '../../ui/icons';
import { COPY as SAVE } from '../../ui/SaveSheet';
import { BackupLine, SafetyBanner } from '../../ui/SafetyBanner';
import { Segmented } from '../../ui/Segmented';
import { SelectBar, useSelection, type BarAction } from '../../ui/SelectBar';

export const ADD_TO_ALBUM = 'Add to album';
export const MOVE_TO_ALBUM = 'Move to album';

/** What the select bar offers: the album action, Delete, then Download. */
export function barActions(
  album: string,
  onAlbum: (items: ItemView[]) => void,
  onDelete: (items: ItemView[]) => void,
  onSave: (items: ItemView[]) => void,
): BarAction[] {
  return [
    { label: album, icon: (s) => <AlbumsIcon size={18} stroke={s} />, onPress: onAlbum },
    { label: 'Delete', icon: (s) => <TrashIcon size={18} stroke={s} />, onPress: onDelete },
    { label: SAVE.button, icon: (s) => <SaveIcon size={18} stroke={s} />, onPress: onSave },
  ];
}

/**
 * The Photos tab: every photo in every album, newest first, under the
 * safety banner. Upload chooses photos from this iPhone to send now.
 */
export function PhotosView({
  snapshot,
  banner,
  backup,
  thumbs,
  now,
  onOpen,
  onRefresh,
  onBackup,
  onAddToAlbum,
  onDelete,
  onUpload,
  uploading = false,
  progress = null,
  onSave,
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
  /** The banner and the not-backed-up line open Backup. */
  onBackup: () => void;
  /** Opens the album picker for the photos chosen while selecting. */
  onAddToAlbum: (items: ItemView[]) => void;
  /** Opens the delete sheet for the chosen photos. */
  onDelete: (items: ItemView[]) => void;
  /** Opens the iOS photo picker to upload chosen photos now. */
  onUpload: () => void;
  /** While picked photos upload: Upload waits. */
  uploading?: boolean;
  /** While picked photos upload: how far, 0 to 1. */
  progress?: number | null;
  /** Save (ADR 0013) the photos chosen while selecting. */
  onSave: (items: ItemView[]) => void;
  /** What just happened ("Added to Garden", "Saving 3 of 40…"). */
  said: string;
  refreshing: boolean;
}) {
  const { width } = useWindowDimensions();
  const [grouping, setGrouping] = useState<Grouping>('days');
  const items = useMemo(() => (snapshot ? photoItems(snapshot) : []), [snapshot]);
  const groups = useMemo(() => groupItems(items, grouping, { now }), [items, grouping, now]);
  const t = type();
  const { selected, start, stop, toggle } = useSelection();

  const header = (
    <View style={styles.header}>
      <View style={styles.titleRow}>
        <Text accessibilityRole="header" style={[styles.title, { fontSize: t.xl + 6 }]}>
          Photos
        </Text>
        {!selected ? (
          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={uploading ? 'Uploading…' : 'Upload'}
              accessibilityState={{ disabled: uploading, busy: uploading }}
              disabled={uploading}
              onPress={onUpload}
              style={({ pressed }) => [styles.select, (pressed || uploading) && styles.pressed]}
            >
              <Text style={[styles.selectText, { fontSize: t.body }]}>
                {uploading ? 'Uploading…' : 'Upload'}
              </Text>
            </Pressable>
            {items.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Select"
                onPress={start}
                style={({ pressed }) => [styles.select, pressed && styles.pressed]}
              >
                <Text style={[styles.selectText, { fontSize: t.body }]}>Select</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>
      {said ? (
        <Text accessibilityLiveRegion="polite" style={[styles.said, { fontSize: t.sm }]}>
          {said}
        </Text>
      ) : null}
      {uploading && progress !== null ? (
        <ProgressBar value={progress} label="Upload progress" />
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
        <SelectBar
          items={items}
          selected={selected}
          actions={barActions(ADD_TO_ALBUM, onAddToAlbum, onDelete, onSave)}
          onDone={stop}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.ground },
  pad: { paddingHorizontal: space[4] },
  header: { gap: space[3], paddingTop: space[2] },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: target,
  },
  title: { color: color.ink, fontWeight: '700', letterSpacing: -0.4, marginBottom: space[1] },
  pressed: { opacity: 0.6 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  select: { minHeight: target, justifyContent: 'center', paddingHorizontal: space[3] },
  selectText: { color: color.safeStrong, fontWeight: '600' },
  said: { color: color.ink2, lineHeight: 21, paddingHorizontal: space[1] },
  empty: { color: color.ink2, lineHeight: 24, paddingTop: space[8], textAlign: 'center' },
});
