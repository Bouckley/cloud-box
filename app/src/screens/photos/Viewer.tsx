import { isVideo, tileLabel, whenOf, type ItemView } from '@cloudbox/core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  PanResponder,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { space, target, type } from '@/theme/tokens';
import type { LiveClip } from '../../live/liveClip';
import { LivePlayer } from '../../live/LivePlayer';
import { usePlaceName } from '../../places/placeName';
import type { Thumbs } from '../../thumbs';
import {
  AlbumsIcon,
  CheckIcon,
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

const CLOSE_AT = 120; // pt dragged down
const FLICK = 0.8; // pt per ms downward

/** A drag that is clearly downward (not the sideways swipe to the next photo). */
export function claimsSwipeDown(dx: number, dy: number): boolean {
  return dy > 10 && dy > Math.abs(dx) * 1.5;
}

/** Let go: close when far enough down, or flicked down; else spring back. */
export function closesOnRelease(dy: number, vy: number): boolean {
  if (vy < -0.2) return false;
  return dy > CLOSE_AT || vy > FLICK;
}

type Where = { locale?: string; timeZone?: string };

/** The viewer's top line: "Sunday, November 1, 2026" and "10:05 AM". */
export function viewerWhen(item: ItemView, o: Where = {}): { day: string; time: string } {
  const when = whenOf(item);
  const day = new Intl.DateTimeFormat(o.locale, {
    timeZone: o.timeZone,
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const time = new Intl.DateTimeFormat(o.locale, { timeZone: o.timeZone, timeStyle: 'short' });
  return { day: day.format(when), time: time.format(when) };
}

type OnLive = ((item: ItemView) => Promise<LiveClip>) | undefined;

/**
 * Hold to play a Live Photo's motion (ADR 0016): the clip plays while held
 * and is deleted when let go; VoiceOver's action plays it through once.
 */
function useLiveHold(item: ItemView, onLive: OnLive) {
  const [clip, setClip] = useState<LiveClip | null>(null);
  const want = useRef<'held' | 'through' | null>(null);
  const current = useRef<LiveClip | null>(null);

  // Each hold gets a number; a clip that arrives for an older hold is
  // deleted, never played (a fast let-go-and-hold-again).
  const gen = useRef(0);

  const stop = useCallback(() => {
    gen.current++;
    want.current = null;
    current.current?.release();
    current.current = null;
    setClip(null);
  }, []);

  const start = useCallback(
    async (how: 'held' | 'through') => {
      if (!onLive || want.current) return;
      want.current = how;
      const mine = ++gen.current;
      let c: LiveClip;
      try {
        c = await onLive(item);
      } catch {
        if (mine === gen.current) want.current = null;
        return;
      }
      // Let go (or held again, or moved on) before it was ready: never play it.
      if (mine !== gen.current || !want.current) {
        c.release();
        return;
      }
      current.current?.release();
      current.current = c;
      setClip(c);
    },
    [item, onLive],
  );

  // Swiped away or closed mid-play: the clip goes too.
  useEffect(() => stop, [stop]);

  return { clip, start, stop, holdEnds: () => want.current === 'held' && stop() };
}

function Page({
  item,
  width,
  previews,
  thumbs,
  onLive,
  active,
}: {
  item: ItemView;
  width: number;
  previews: Thumbs;
  thumbs: Thumbs;
  onLive: OnLive;
  /** The photo on screen; a page swiped away (but still mounted) stops playing. */
  active: boolean;
}) {
  const isLive = !!item.blobs.live && !!onLive;
  const live = useLiveHold(item, onLive);
  const { stop } = live;
  useEffect(() => {
    if (!active) stop();
  }, [active, stop]);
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
  const picture = (
    <>
      {uri ? (
        <Image
          accessibilityIgnoresInvertColors
          source={{ uri }}
          style={styles.image}
          resizeMode="contain"
        />
      ) : null}
      {live.clip ? <LivePlayer uri={live.clip.uri} onEnd={live.stop} /> : null}
      {isVideo(item) ? (
        <View style={styles.play}>
          <PlayIcon size={28} />
        </View>
      ) : null}
    </>
  );
  if (!isLive) {
    return (
      <View
        style={[styles.page, { width }]}
        accessible
        accessibilityRole="image"
        accessibilityLabel={tileLabel(item)}
      >
        {picture}
      </View>
    );
  }
  return (
    <Pressable
      style={[styles.page, { width }]}
      accessibilityRole="image"
      accessibilityLabel={`${tileLabel(item)}, Live Photo`}
      accessibilityHint="Hold to play."
      accessibilityActions={[{ name: 'play', label: 'Play Live Photo' }]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'play') void live.start('through');
      }}
      delayLongPress={200}
      onLongPress={() => void live.start('held')}
      onPressOut={live.holdEnds}
    >
      {picture}
    </Pressable>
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
  onAlbum,
  inAlbum = false,
  onLive,
  said = '',
  download = null,
  downloadId,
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
  /** Opens the album picker for the photo on screen. */
  onAlbum: (item: ItemView) => void;
  /** A Live Photo's motion as a file to play (ADR 0016). */
  onLive?: (item: ItemView) => Promise<LiveClip>;
  /** Opened inside an album: the button moves the photo out of it. */
  inAlbum?: boolean;
  /** What happened (album moves, or a Download that didn't fully work). */
  said?: string;
  /** Download in progress, or just done: the button shows it, not a line. */
  download?: 'saving' | 'saved' | null;
  /** The photo `download` is for: it shows only on that one. */
  downloadId?: string;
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
  const t = type();
  const place = usePlaceName(item?.meta?.place);
  // A download's spinner or check mark stays with the photo it was for.
  const shown = download && (!downloadId || downloadId === item?.id) ? download : null;

  // Swipe down to close: the photo follows the finger and the black fades.
  const drag = useRef(new Animated.Value(0)).current;
  const close = useRef(onClose);
  close.current = onClose;
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => claimsSwipeDown(g.dx, g.dy),
      onPanResponderMove: (_, g) => drag.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_, g) => {
        if (closesOnRelease(g.dy, g.vy)) {
          close.current();
        } else {
          Animated.spring(drag, { toValue: 0, useNativeDriver: false }).start();
        }
      },
      onPanResponderTerminate: () =>
        Animated.spring(drag, { toValue: 0, useNativeDriver: false }).start(),
    }),
  ).current;
  const fade = drag.interpolate({
    inputRange: [0, 300],
    outputRange: [1, 0.2],
    extrapolate: 'clamp',
  });

  // The check mark has no words on screen, so VoiceOver hears it.
  useEffect(() => {
    if (shown === 'saved') AccessibilityInfo.announceForAccessibility('Downloaded');
  }, [shown]);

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
  const when = viewerWhen(item);

  return (
    <View style={styles.root} testID="viewer" onAccessibilityEscape={onClose} {...pan.panHandlers}>
      <Animated.View style={[styles.black, { opacity: fade }]} pointerEvents="none" />
      <Animated.View style={[styles.photos, { transform: [{ translateY: drag }] }]}>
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
          extraData={index}
          renderItem={({ item: i, index: n }) => (
            <Page
              item={i}
              width={width}
              previews={previews}
              thumbs={thumbs}
              onLive={onLive}
              active={n === index}
            />
          )}
        />
      </Animated.View>
      <SafeAreaView style={styles.top} edges={['top']} pointerEvents="box-none" testID="top-bar">
        <View style={styles.topRow} pointerEvents="box-none">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close"
            onPress={onClose}
            hitSlop={4}
            style={({ pressed }) => [styles.round, pressed && styles.pressed]}
          >
            <CloseIcon size={22} stroke={WHITE} />
          </Pressable>
          <View style={styles.when} accessible accessibilityRole="header" pointerEvents="none">
            <Text style={[styles.day, { fontSize: t.body }]} numberOfLines={1}>
              {when.day}
            </Text>
            <Text style={[styles.time, { fontSize: t.sm }]} numberOfLines={1}>
              {place ? `${when.time} · ${place}` : when.time}
            </Text>
          </View>
          {/* Balances the Close button, so the date sits in the middle; a Live
              Photo's badge goes here, top right, as in Photos. */}
          <View style={styles.balance} pointerEvents="none">
            {item.blobs.live && onLive ? (
              <View style={styles.liveBadge}>
                <Text style={styles.liveText} numberOfLines={1}>
                  LIVE
                </Text>
              </View>
            ) : null}
          </View>
        </View>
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
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            shown === 'saving' ? 'Downloading…' : shown === 'saved' ? 'Downloaded' : SAVE.button
          }
          accessibilityState={{ disabled: shown !== null, busy: shown === 'saving' }}
          disabled={shown !== null}
          onPress={() => onSave(item)}
          style={({ pressed }) => [styles.round, pressed && styles.pressed]}
        >
          {shown === 'saving' ? (
            <ActivityIndicator color={WHITE} />
          ) : shown === 'saved' ? (
            <View testID="download-check">
              <CheckIcon size={22} stroke={WHITE} />
            </View>
          ) : (
            <SaveIcon size={22} stroke={WHITE} />
          )}
        </Pressable>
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
  root: { flex: 1 },
  black: { ...StyleSheet.absoluteFill, backgroundColor: '#000000' },
  photos: { flex: 1 },
  page: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  image: { width: '100%', height: '100%' },
  liveBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    // Dark enough for 4.5:1 white text over the brightest photo.
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
  },
  liveText: { color: WHITE, fontSize: 12, fontWeight: '700', letterSpacing: 1 },
  play: {
    position: 'absolute',
    padding: space[4],
    borderRadius: 999,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  top: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: space[3],
    paddingBottom: space[2],
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  when: { flex: 1, alignItems: 'center' },
  day: { color: WHITE, fontWeight: '600', lineHeight: 22 },
  time: { color: DIM, lineHeight: 20 },
  balance: { width: target, alignItems: 'flex-end', justifyContent: 'center' },
  // Floats over the photo, like the top bar: a longer safety line or a
  // message never resizes the photo or moves it.
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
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
