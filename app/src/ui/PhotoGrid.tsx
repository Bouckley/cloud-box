import {
  countText,
  isVideo,
  tileLabel,
  type Group,
  type Grouping,
  type ItemView,
} from '@cloudbox/core';
import { FlashList } from '@shopify/flash-list';
import { memo, useEffect, useMemo, useState, type ReactElement } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { color, radius, space, target } from '@/theme/tokens';
import { useType } from '@/theme/mode';
import type { Thumbs } from '../thumbs';
import { CheckIcon, PlayIcon } from './icons';

// Rounded like the web's tiles (radius xs), with room between them to read as separate.
const GAP = 4;
// Aimed tile size and fewest columns, per grouping (surface brief).
const AIM: Record<Grouping, number> = { days: 128, months: 76, years: 54 };
const MIN: Record<Grouping, number> = { days: 3, months: 4, years: 6 };

/** Columns for a width: near the aimed size, at least the minimum, tiles never under 48 pt. */
export function columnsFor(grouping: Grouping, width: number): number {
  const cols = Math.max(MIN[grouping], Math.floor(width / AIM[grouping]));
  return Math.max(1, Math.min(cols, Math.floor((width + GAP) / (target + GAP))));
}

type Row =
  { kind: 'header'; key: string; group: Group } | { kind: 'tiles'; key: string; items: ItemView[] };

function rowsFor(groups: Group[], cols: number): Row[] {
  const rows: Row[] = [];
  for (const g of groups) {
    rows.push({ kind: 'header', key: `h-${g.key}`, group: g });
    for (let i = 0; i < g.items.length; i += cols) {
      rows.push({ kind: 'tiles', key: `${g.key}-${i}`, items: g.items.slice(i, i + cols) });
    }
  }
  return rows;
}

function duration(ms: number | null | undefined): string | null {
  if (!ms) return null;
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const Tile = memo(function Tile({
  item,
  size,
  thumbs,
  onOpen,
  selected,
}: {
  item: ItemView;
  size: number;
  thumbs: Thumbs;
  onOpen: (item: ItemView) => void;
  /** Undefined unless selecting. */
  selected?: boolean | undefined;
}) {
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
  const video = isVideo(item);
  const length = video ? duration(item.meta?.durationMs) : null;
  return (
    <Pressable
      accessibilityRole="imagebutton"
      accessibilityLabel={tileLabel(item)}
      {...(selected === undefined ? {} : { accessibilityState: { selected } })}
      onPress={() => onOpen(item)}
      style={({ pressed }) => [
        styles.tile,
        { width: size, height: size },
        pressed && styles.pressed,
      ]}
    >
      {uri ? (
        <Image
          accessibilityIgnoresInvertColors
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
        />
      ) : null}
      {video ? (
        <View style={styles.video}>
          <PlayIcon size={12} />
          {length ? <Text style={styles.length}>{length}</Text> : null}
        </View>
      ) : null}
      {selected ? <View style={styles.chosenTint} /> : null}
      {selected !== undefined ? (
        <View style={[styles.mark, selected && styles.markOn]}>
          {selected ? <CheckIcon size={14} stroke="#FFFFFF" /> : null}
        </View>
      ) : null}
    </Pressable>
  );
});

/**
 * The timeline's grid: each group's heading (date and count), then rows of
 * square tiles, virtualised by row (FlashList 2). Tiles show the decrypted
 * thumbnail from memory, a sunk square until it arrives.
 */
export function PhotoGrid({
  groups,
  grouping,
  width,
  thumbs,
  onOpen,
  header,
  refreshing,
  onRefresh,
  selected,
}: {
  groups: Group[];
  grouping: Grouping;
  width: number;
  thumbs: Thumbs;
  onOpen: (item: ItemView) => void;
  /** Above the grid, scrolling with it (title, banner). */
  header?: ReactElement;
  refreshing?: boolean;
  onRefresh?: () => void;
  /** While selecting: the chosen item ids (tiles show a mark). */
  selected?: ReadonlySet<string> | null | undefined;
}) {
  const inner = width - 2 * space[4];
  const cols = columnsFor(grouping, inner);
  const size = Math.floor((inner - GAP * (cols - 1)) / cols);
  const rows = useMemo(() => rowsFor(groups, cols), [groups, cols]);
  const t = useType();

  return (
    <FlashList
      data={rows}
      keyExtractor={(r) => r.key}
      getItemType={(r) => r.kind}
      ListHeaderComponent={header}
      extraData={selected}
      {...(onRefresh ? { onRefresh, refreshing: refreshing ?? false } : {})}
      contentContainerStyle={styles.content}
      renderItem={({ item: row }) =>
        row.kind === 'header' ? (
          <View
            accessible
            accessibilityRole="header"
            accessibilityLabel={`${row.group.label}, ${countText(row.group.items)}`}
            style={styles.heading}
          >
            <Text style={[styles.label, { fontSize: t.body }]}>{row.group.label}</Text>
            <Text style={[styles.count, { fontSize: t.sm }]}>{countText(row.group.items)}</Text>
          </View>
        ) : (
          <View style={styles.row}>
            {row.items.map((item) => (
              <Tile
                key={item.id}
                item={item}
                size={size}
                thumbs={thumbs}
                onOpen={onOpen}
                selected={selected ? selected.has(item.id) : undefined}
              />
            ))}
          </View>
        )
      }
    />
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: space[4], paddingBottom: space[10] },
  heading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: space[2],
    paddingTop: space[6],
    paddingBottom: space[2],
  },
  label: { color: color.ink, fontWeight: '600', lineHeight: 24 },
  count: { color: color.ink2, lineHeight: 21 },
  row: { flexDirection: 'row', gap: GAP, marginBottom: GAP },
  tile: { backgroundColor: color.surfaceSunk, overflow: 'hidden', borderRadius: radius.xs },
  pressed: { opacity: 0.7 },
  video: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: 'rgba(22, 24, 27, 0.6)',
  },
  chosenTint: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
  },
  mark: {
    position: 'absolute',
    right: 5,
    top: 5,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    backgroundColor: 'rgba(22, 24, 27, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  markOn: { backgroundColor: color.safe, borderColor: '#FFFFFF' },
  length: { color: '#FFFFFF', fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
});
