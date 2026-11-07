import {
  albumName,
  groupItems,
  photoCountText,
  scopeItems,
  videoCountText,
  type Grouping,
  type ItemView,
  type LibrarySnapshot,
  type Scope,
} from '@cloudbox/core';
import { useMemo, useState, type ReactElement } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { color, space, target } from '@/theme/tokens';
import { useType } from '@/theme/mode';
import type { Thumbs } from '../../thumbs';
import { AlbumsIcon, ChevronLeftIcon, HeartIcon, VideoIcon } from '../../ui/icons';
import { PhotoGrid } from '../../ui/PhotoGrid';
import { Segmented } from '../../ui/Segmented';
import { SelectBar, useSelection } from '../../ui/SelectBar';
import { ADD_TO_ALBUM, barActions, MOVE_TO_ALBUM } from '../photos/Photos';

type Empty = { icon: ReactElement; title: string; text: string };

const EMPTY: Record<Scope['kind'], Empty> = {
  all: { icon: <AlbumsIcon size={40} stroke={color.ink2} />, title: 'No photos yet', text: '' },
  album: {
    icon: <AlbumsIcon size={40} stroke={color.ink2} />,
    title: 'No photos in this album yet',
    text: 'In Photos, choose Select, pick some photos, then Add to album.',
  },
  favourites: {
    icon: <HeartIcon size={40} stroke={color.ink2} />,
    title: 'No favourites yet',
    text: 'Open a photo and choose Favourite to keep it here too.',
  },
  videos: {
    icon: <VideoIcon size={40} stroke={color.ink2} />,
    title: 'No videos yet',
    text: 'Videos backed up from this iPhone show here too.',
  },
};

function BackLink({ onPress }: { onPress: () => void }) {
  const t = useType();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Albums"
      onPress={onPress}
      style={({ pressed }) => [styles.back, pressed && styles.pressed]}
    >
      <ChevronLeftIcon size={18} stroke={color.ink2} />
      <Text style={[styles.backText, { fontSize: t.body }]}>Albums</Text>
    </Pressable>
  );
}

function EmptyState({ empty, page }: { empty: Empty; page?: boolean }) {
  const t = useType();
  return (
    <View style={[styles.empty, page && styles.emptyPage]}>
      {empty.icon}
      <Text accessibilityRole="header" style={[styles.emptyTitle, { fontSize: t.xl }]}>
        {empty.title}
      </Text>
      {empty.text ? (
        <Text style={[styles.emptyText, { fontSize: t.body }]}>{empty.text}</Text>
      ) : null}
    </View>
  );
}

/**
 * One album, Favourites or Videos (DESIGN.md: an album page): Back to
 * Albums, the title with its count, then the Photos timeline. Selecting
 * inside an album moves photos out of it; elsewhere it adds them.
 */
export function AlbumView({
  scope,
  snapshot,
  thumbs,
  now,
  onBack,
  onOpen,
  onAlbum,
  onDelete,
  onSave,
  canSave,
  said,
}: {
  scope: Scope;
  /** Null until the first sync. */
  snapshot: LibrarySnapshot | null;
  thumbs: Thumbs;
  now: Date;
  onBack: () => void;
  onOpen: (id: string) => void;
  /** Opens the album picker (Add, or Move inside an album) for the chosen photos. */
  onAlbum: (items: ItemView[]) => void;
  /** Opens the delete sheet for the chosen photos. */
  onDelete: (items: ItemView[]) => void;
  onSave: (items: ItemView[]) => void;
  /** Save shows only while a drive is plugged into the box. */
  canSave: boolean;
  /** What just happened ("Moved to Family"). */
  said: string;
}) {
  const { width } = useWindowDimensions();
  const t = useType();
  const [grouping, setGrouping] = useState<Grouping>('days');
  const items = useMemo(() => (snapshot ? scopeItems(snapshot, scope) : []), [snapshot, scope]);
  const groups = useMemo(() => groupItems(items, grouping, { now }), [items, grouping, now]);
  const { selected, start, stop, toggle } = useSelection();

  const album = scope.kind === 'album' ? snapshot?.collections.get(scope.id) : undefined;
  const gone =
    scope.kind === 'album' &&
    snapshot !== null &&
    (!album || album.kind !== 'album' || album.role !== null || album.deletedAt !== null);
  if (gone) {
    return (
      <SafeAreaView style={styles.root} edges={['top']}>
        <View style={styles.pad}>
          <BackLink onPress={onBack} />
          <EmptyState
            page
            empty={{
              icon: <AlbumsIcon size={40} stroke={color.ink2} />,
              title: "This album isn't here",
              text: 'It may have been deleted on another device.',
            }}
          />
        </View>
      </SafeAreaView>
    );
  }

  const title =
    scope.kind === 'album'
      ? album
        ? albumName(album)
        : 'Album'
      : scope.kind === 'favourites'
        ? 'Favourites'
        : 'Videos';
  const count = (scope.kind === 'videos' ? videoCountText : photoCountText)(items.length);

  const header = (
    <View style={styles.header}>
      <BackLink onPress={onBack} />
      <View style={styles.titleRow}>
        <View style={styles.titleWords}>
          <Text accessibilityRole="header" style={[styles.title, { fontSize: t.xl + 6 }]}>
            {title}
          </Text>
          {snapshot ? (
            <Text testID="scope-count" style={[styles.count, { fontSize: t.body }]}>
              {count}
            </Text>
          ) : null}
        </View>
        {items.length > 0 && !selected ? (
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
      {said ? (
        <Text accessibilityLiveRegion="polite" style={[styles.said, { fontSize: t.sm }]}>
          {said}
        </Text>
      ) : null}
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
        />
      ) : (
        <ScrollView contentContainerStyle={styles.pad}>
          {header}
          {snapshot ? (
            <EmptyState empty={EMPTY[scope.kind]} />
          ) : (
            <Text accessibilityLiveRegion="polite" style={[styles.waiting, { fontSize: t.body }]}>
              Opening your photos…
            </Text>
          )}
        </ScrollView>
      )}
      {selected ? (
        <SelectBar
          items={items}
          selected={selected}
          actions={barActions(
            scope.kind === 'album' ? MOVE_TO_ALBUM : ADD_TO_ALBUM,
            onAlbum,
            onDelete,
            canSave,
            onSave,
          )}
          onDone={stop}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.ground },
  pad: { paddingHorizontal: space[4] },
  header: { gap: space[2] },
  back: {
    minHeight: target,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space[1],
    paddingRight: space[3],
    marginLeft: -space[1],
  },
  backText: { color: color.ink2, fontWeight: '600' },
  pressed: { opacity: 0.6 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  titleWords: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: space[3],
  },
  title: { color: color.ink, fontWeight: '700', letterSpacing: -0.4, flexShrink: 1 },
  count: { color: color.ink2, fontVariant: ['tabular-nums'] },
  select: { minHeight: target, justifyContent: 'center', paddingHorizontal: space[3] },
  selectText: { color: color.safeStrong, fontWeight: '600' },
  said: { color: color.ink2, lineHeight: 21, paddingHorizontal: space[1] },
  waiting: { color: color.ink2, lineHeight: 24, paddingTop: space[6] },
  empty: { alignItems: 'center', gap: space[2], paddingVertical: space[8] },
  emptyPage: { paddingTop: space[10] },
  emptyTitle: { color: color.ink, fontWeight: '700', marginTop: space[2], textAlign: 'center' },
  emptyText: { color: color.ink2, lineHeight: 24, textAlign: 'center' },
});
