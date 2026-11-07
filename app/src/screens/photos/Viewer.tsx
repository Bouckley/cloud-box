import { isVideo, tileLabel, type ItemView } from '@cloudbox/core';
import { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { space, target } from '@/theme/tokens';
import { useType } from '@/theme/mode';
import type { Thumbs } from '../../thumbs';
import {
  AlbumsIcon,
  CloseIcon,
  HeartIcon,
  PlayIcon,
  SaveIcon,
  ShieldCheckIcon,
  TrashIcon,
} from '../../ui/icons';
import { COPY as SAVE } from '../../ui/SaveSheet';

const WHITE = '#FFFFFF';
const DIM = 'rgba(255, 255, 255, 0.78)';

/** The M2 Copy table's viewer lines: Safe only for replicated with the backup copy ok. */
export function safeLine(item: ItemView, backupOk: boolean): string {
  return item.state === 'replicated' && backupOk
    ? 'Safe: on your box and the backup copy'
    : 'On your box. Backup copy pending.';
}

function Page({
  item,
  width,
  previews,
  thumbs,
}: {
  item: ItemView;
  width: number;
  previews: Thumbs;
  thumbs: Thumbs;
}) {
  const [uri, setUri] = useState(() => previews.peek(item.id) ?? thumbs.peek(item.id) ?? null);
  useEffect(() => {
    let live = true;
    void (async () => {
      const small = await thumbs.get(item);
      if (live && small && !previews.peek(item.id)) setUri((u) => u ?? small);
      const big = await previews.get(item);
      if (live && big) setUri(big);
    })();
    return () => {
      live = false;
    };
  }, [item, previews, thumbs]);
  return (
    <View
      style={[styles.page, { width }]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={tileLabel(item)}
    >
      {uri ? (
        <Image
          accessibilityIgnoresInvertColors
          source={{ uri }}
          style={styles.image}
          resizeMode="contain"
        />
      ) : null}
      {isVideo(item) ? (
        <View style={styles.play}>
          <PlayIcon size={28} />
        </View>
      ) : null}
    </View>
  );
}

/**
 * One photo at a time, swiping to the next (newest first, as in the
 * timeline): the preview decrypted in memory, whether it's safe, and
 * Favourite. Video playback is later work; a video shows its thumbnail.
 */
export function Viewer({
  items,
  startId,
  backupOk,
  previews,
  thumbs,
  onFavourite,
  onDelete,
  onSave,
  canSave,
  onAlbum,
  inAlbum = false,
  said = '',
  onClose,
}: {
  items: ItemView[];
  startId: string;
  backupOk: boolean;
  previews: Thumbs;
  thumbs: Thumbs;
  onFavourite: (item: ItemView, on: boolean) => void;
  onDelete: (item: ItemView) => void;
  /** Save to this iPhone or the box's drive (ADR 0013). */
  onSave: (item: ItemView) => void;
  /** Save shows only while a drive is plugged into the box. */
  canSave: boolean;
  /** Opens the album picker for the photo on screen. */
  onAlbum: (item: ItemView) => void;
  /** Opened inside an album: the button moves the photo out of it. */
  inAlbum?: boolean;
  /** How saving is going, or how it went. */
  said?: string;
  onClose: () => void;
}) {
  const { width } = useWindowDimensions();
  const start = Math.max(
    0,
    items.findIndex((i) => i.id === startId),
  );
  const [index, setIndex] = useState(start);
  const item = items[Math.min(index, items.length - 1)];
  const [favourites, setFavourites] = useState<Record<string, boolean>>({});
  const t = useType();

  const onViewable = useMemo(
    () =>
      ({ viewableItems }: { viewableItems: { index?: number | null }[] }) => {
        const first = viewableItems[0];
        if (typeof first?.index === 'number') setIndex(first.index);
      },
    [],
  );

  if (!item) return null;
  const favourite = favourites[item.id] ?? item.meta?.favourite ?? false;
  const safe = item.state === 'replicated' && backupOk;

  return (
    <View style={styles.root}>
      <FlatList
        data={items}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        initialScrollIndex={start}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        keyExtractor={(i) => i.id}
        windowSize={3}
        initialNumToRender={1}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
        renderItem={({ item: i }) => (
          <Page item={i} width={width} previews={previews} thumbs={thumbs} />
        )}
      />
      <SafeAreaView style={styles.top} edges={['top']} pointerEvents="box-none">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close"
          onPress={onClose}
          hitSlop={4}
          style={({ pressed }) => [styles.round, pressed && styles.pressed]}
        >
          <CloseIcon size={22} stroke={WHITE} />
        </Pressable>
      </SafeAreaView>
      <SafeAreaView style={styles.bottom} edges={['bottom']}>
        <View style={styles.words}>
          <View style={styles.status}>
            {safe ? <ShieldCheckIcon size={20} stroke={WHITE} /> : null}
            <Text style={[styles.statusText, { fontSize: t.sm }]}>{safeLine(item, backupOk)}</Text>
          </View>
          {said ? (
            <Text accessibilityLiveRegion="polite" style={[styles.said, { fontSize: t.sm }]}>
              {said}
            </Text>
          ) : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={inAlbum ? 'Move to album' : 'Add to album'}
          onPress={() => onAlbum(item)}
          style={({ pressed }) => [styles.round, pressed && styles.pressed]}
        >
          <AlbumsIcon size={22} stroke={WHITE} />
        </Pressable>
        {canSave ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={SAVE.button}
            onPress={() => onSave(item)}
            style={({ pressed }) => [styles.round, pressed && styles.pressed]}
          >
            <SaveIcon size={22} stroke={WHITE} />
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Delete"
          onPress={() => onDelete(item)}
          style={({ pressed }) => [styles.round, pressed && styles.pressed]}
        >
          <TrashIcon size={22} stroke={WHITE} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Favourite"
          accessibilityState={{ selected: favourite }}
          onPress={() => {
            setFavourites((f) => ({ ...f, [item.id]: !favourite }));
            onFavourite(item, !favourite);
          }}
          style={({ pressed }) => [styles.round, pressed && styles.pressed]}
        >
          <HeartIcon size={24} stroke={WHITE} filled={favourite} />
        </Pressable>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000000' },
  page: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  image: { width: '100%', height: '100%' },
  play: {
    position: 'absolute',
    padding: space[4],
    borderRadius: 999,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  top: { position: 'absolute', top: 0, left: 0, paddingHorizontal: space[3] },
  bottom: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: space[4],
    paddingTop: space[3],
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  words: { flex: 1, gap: space[1] },
  status: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  said: { color: WHITE, lineHeight: 21 },
  statusText: { color: DIM, lineHeight: 21, flexShrink: 1 },
  round: {
    width: target,
    height: target,
    borderRadius: target / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
  },
  pressed: { opacity: 0.6 },
});
