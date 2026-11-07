import {
  albumList,
  albumName,
  photoCountText,
  photoItems,
  type AlbumEntry,
  type BannerInput,
  type LibrarySnapshot,
  type Scope,
} from '@cloudbox/core';
import type { ReactElement } from 'react';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { color, radius, space, target } from '@/theme/tokens';
import { useType } from '@/theme/mode';
import type { Thumbs } from '../../thumbs';
import { AlbumCover } from '../../ui/AlbumCover';
import { AlbumsIcon, ChevronRightIcon, HeartIcon, TrashIcon, VideoIcon } from '../../ui/icons';
import { SafetyBanner } from '../../ui/SafetyBanner';

export const COPY = {
  title: 'Albums',
  mine: 'My albums',
  more: 'More',
  opening: 'Opening your albums…',
  none: 'No albums yet',
  noneDetail: 'In Photos, choose Select, pick some photos, then Add to album.',
  favourites: 'Favourites',
  videos: 'Videos',
  trash: 'Trash',
};

const GAP = space[3];

function AlbumCard({
  entry,
  width,
  thumbs,
  onPress,
}: {
  entry: AlbumEntry;
  width: number;
  thumbs: Thumbs;
  onPress: () => void;
}) {
  const t = useType();
  const name = albumName(entry.album);
  const count = photoCountText(entry.count);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${count}`}
      onPress={onPress}
      style={({ pressed }) => [{ width }, styles.card, pressed && styles.pressed]}
    >
      <AlbumCover
        cover={entry.cover}
        thumbs={thumbs}
        icon={32}
        style={[styles.cover, { width, height: (width * 3) / 4 }]}
      />
      <Text style={[styles.cardName, { fontSize: t.body }]}>{name}</Text>
      <Text style={[styles.cardCount, { fontSize: t.sm }]}>{count}</Text>
    </Pressable>
  );
}

function MoreRow({
  icon,
  label,
  accessibilityLabel,
  onPress,
}: {
  icon: ReactElement;
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
}) {
  const t = useType();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      style={({ pressed }) => [styles.more, pressed && styles.morePressed]}
    >
      {icon}
      <Text style={[styles.moreLabel, { fontSize: t.body }]}>{label}</Text>
      <ChevronRightIcon size={20} stroke={color.ink2} />
    </Pressable>
  );
}

/**
 * The Albums tab (DESIGN.md, Albums): the user's albums as a shelf of
 * covers, by name, then Favourites, Videos and Trash. Albums are made from
 * the album picker (Add to album), so there is no New album here.
 */
export function AlbumsView({
  snapshot,
  banner,
  now,
  thumbs,
  onOpen,
  onTrash,
  onBackup,
}: {
  /** Null until the first sync. */
  snapshot: LibrarySnapshot | null;
  banner: BannerInput;
  now: Date;
  thumbs: Thumbs;
  onOpen: (scope: Scope) => void;
  onTrash: () => void;
  onBackup: () => void;
}) {
  const { width, fontScale } = useWindowDimensions();
  const t = useType();
  const albums = useMemo(() => (snapshot ? albumList(snapshot) : []), [snapshot]);
  const photoCount = useMemo(() => (snapshot ? photoItems(snapshot).length : 0), [snapshot]);
  let trashed = 0;
  if (snapshot) for (const i of snapshot.items.values()) if (i.trashedAt) trashed++;
  // Two covers across; one at large text, so names keep their room.
  const cols = fontScale >= 1.6 ? 1 : 2;
  const cardWidth = (width - space[4] * 2 - GAP * (cols - 1)) / cols;

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView contentContainerStyle={styles.page}>
        <Text accessibilityRole="header" style={[styles.title, { fontSize: t.xl + 6 }]}>
          {COPY.title}
        </Text>
        <SafetyBanner input={banner} now={now} photoCount={photoCount} onPress={onBackup} />
        {!snapshot ? (
          <Text accessibilityLiveRegion="polite" style={[styles.waiting, { fontSize: t.body }]}>
            {COPY.opening}
          </Text>
        ) : albums.length === 0 ? (
          <View style={styles.empty}>
            <AlbumsIcon size={40} stroke={color.ink2} />
            <Text accessibilityRole="header" style={[styles.emptyTitle, { fontSize: t.xl }]}>
              {COPY.none}
            </Text>
            <Text style={[styles.emptyText, { fontSize: t.body }]}>{COPY.noneDetail}</Text>
          </View>
        ) : (
          <View style={styles.section}>
            <Text accessibilityRole="header" style={[styles.heading, { fontSize: t.lg }]}>
              {COPY.mine}
            </Text>
            <View testID="album-shelf" style={styles.shelf}>
              {albums.map((entry) => (
                <AlbumCard
                  key={entry.album.id}
                  entry={entry}
                  width={cardWidth}
                  thumbs={thumbs}
                  onPress={() => onOpen({ kind: 'album', id: entry.album.id })}
                />
              ))}
            </View>
          </View>
        )}
        <View style={styles.section}>
          <Text accessibilityRole="header" style={[styles.heading, { fontSize: t.lg }]}>
            {COPY.more}
          </Text>
          <View style={styles.moreList}>
            <MoreRow
              icon={<HeartIcon size={22} />}
              label={COPY.favourites}
              onPress={() => onOpen({ kind: 'favourites' })}
            />
            <MoreRow
              icon={<VideoIcon size={22} />}
              label={COPY.videos}
              onPress={() => onOpen({ kind: 'videos' })}
            />
            <MoreRow
              icon={<TrashIcon size={22} />}
              label={`${COPY.trash} · ${trashed.toLocaleString()}`}
              accessibilityLabel={`${COPY.trash}, ${trashed.toLocaleString()}`}
              onPress={onTrash}
            />
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.ground },
  page: {
    paddingHorizontal: space[4],
    paddingTop: space[2],
    paddingBottom: space[8],
    gap: space[5],
  },
  title: { color: color.ink, fontWeight: '700', letterSpacing: -0.4 },
  waiting: { color: color.ink2, lineHeight: 24 },
  section: { gap: space[3] },
  heading: { color: color.ink, fontWeight: '700' },
  shelf: { flexDirection: 'row', flexWrap: 'wrap', columnGap: GAP, rowGap: space[4] },
  card: { gap: space[1], minHeight: target },
  cover: { borderRadius: radius.md, marginBottom: space[1] },
  cardName: { color: color.ink, fontWeight: '600', lineHeight: 22 },
  cardCount: { color: color.ink2, lineHeight: 20, fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.6 },
  empty: { alignItems: 'center', gap: space[2], paddingVertical: space[6] },
  emptyTitle: { color: color.ink, fontWeight: '700', marginTop: space[2] },
  emptyText: { color: color.ink2, lineHeight: 24, textAlign: 'center' },
  moreList: { gap: space[2] },
  more: {
    minHeight: target,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingVertical: space[3],
    paddingHorizontal: space[4],
    borderRadius: radius.md,
    backgroundColor: color.surface,
  },
  morePressed: { backgroundColor: color.surfaceSunk },
  moreLabel: { flex: 1, color: color.ink, fontWeight: '600' },
});
