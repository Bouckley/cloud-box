import { albumName, photoCountText, type AlbumEntry, type AlbumHome } from '@cloudbox/core';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { color, radius, space } from '@/theme/tokens';
import { useType } from '@/theme/mode';
import type { Thumbs } from '../thumbs';
import { AlbumCover } from './AlbumCover';

/** Up to four rows show as they are; past that, three and one row for the rest. */
const SHOWN = 4;

/**
 * The picture of a move between albums (DESIGN.md, move confirm): where
 * the photos leave, an arrow, and the album they go to. A photo lives in
 * one album (scope ruling S6), so this is what the user confirms.
 */
export function MoveSummary({
  leaving,
  target,
  incoming,
  fromPhotos,
  thumbs,
}: {
  /** The albums the photos leave, most first (never the target). */
  leaving: AlbumHome[];
  /** Where they go; `entry` is null for an album made in this step. */
  target: { entry: AlbumEntry | null; name: string };
  /** How many go in: those leaving plus those only in Photos. */
  incoming: number;
  /** How many of them are only in Photos now. */
  fromPhotos: number;
  thumbs: Thumbs;
}) {
  const t = useType();
  const shown = leaving.length <= SHOWN ? leaving : leaving.slice(0, SHOWN - 1);
  const rest = leaving.slice(shown.length);
  const restCount = rest.reduce((n, h) => n + h.count, 0);
  return (
    <View style={styles.move}>
      <View style={styles.leaving}>
        <Text accessibilityRole="header" style={[styles.label, { fontSize: t.sm }]}>
          Leaving
        </Text>
        {shown.map((h) => (
          <View key={h.entry.album.id} style={styles.row}>
            <AlbumCover
              cover={h.entry.cover}
              thumbs={thumbs}
              icon={22}
              style={[styles.cover, styles.faded]}
            />
            <View style={styles.words}>
              <Text style={[styles.leftName, { fontSize: t.body }]}>
                {albumName(h.entry.album)}
              </Text>
              <Text style={[styles.leftCount, { fontSize: t.sm }]}>{photoCountText(h.count)}</Text>
            </View>
          </View>
        ))}
        {rest.length > 0 ? (
          <View style={styles.row}>
            <View
              style={[styles.cover, styles.more]}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <Text style={[styles.moreText, { fontSize: t.sm }]}>+{rest.length}</Text>
            </View>
            <View style={styles.words}>
              <Text style={[styles.leftName, { fontSize: t.body }]}>
                {rest.length === 1 ? '1 more album' : `${rest.length} more albums`}
              </Text>
              <Text style={[styles.leftCount, { fontSize: t.sm }]}>
                {photoCountText(restCount)}
              </Text>
            </View>
          </View>
        ) : null}
      </View>
      <View
        style={styles.arrow}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Svg
          width={30}
          height={30}
          viewBox="0 0 24 24"
          fill="none"
          stroke={color.safe}
          strokeWidth={2.4}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <Path d="M12 4v15M6 13l6 6 6-6" />
        </Svg>
      </View>
      <View style={[styles.row, styles.to]}>
        <AlbumCover
          cover={target.entry?.cover ?? null}
          thumbs={thumbs}
          icon={22}
          style={styles.cover}
        />
        <View style={styles.words}>
          <Text accessibilityRole="header" style={[styles.toLabel, { fontSize: t.sm }]}>
            Moving to
          </Text>
          <Text style={[styles.toName, { fontSize: t.body }]}>{target.name}</Text>
          {incoming > 1 ? (
            <Text style={[styles.toCount, { fontSize: t.sm }]}>
              {photoCountText(incoming)}
              {fromPhotos > 0 ? ' in all' : ''}
            </Text>
          ) : null}
        </View>
      </View>
      {fromPhotos > 0 ? (
        <Text style={[styles.note, { fontSize: t.sm }]}>
          {fromPhotos === 1
            ? '1 photo from Photos is added too.'
            : `${fromPhotos.toLocaleString()} photos from Photos are added too.`}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  move: { gap: space[2] },
  leaving: {
    backgroundColor: color.ground,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.line,
    paddingTop: space[2],
    paddingHorizontal: space[3],
    paddingBottom: space[3],
    gap: space[2],
  },
  label: { color: color.ink2, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  cover: { width: 52, height: 52, borderRadius: radius.md, backgroundColor: color.surfaceSunk },
  faded: { opacity: 0.6 },
  more: { alignItems: 'center', justifyContent: 'center', backgroundColor: color.track },
  moreText: { color: color.ink2, fontWeight: '700' },
  words: { flex: 1, gap: 2 },
  leftName: { color: color.ink2, fontWeight: '600' },
  leftCount: { color: color.ink2, fontVariant: ['tabular-nums'] },
  arrow: { alignItems: 'center' },
  to: {
    backgroundColor: color.safeTint,
    borderWidth: 2,
    borderColor: color.safe,
    borderRadius: radius.md,
    padding: space[3],
  },
  toLabel: { color: color.safeStrong, fontWeight: '600' },
  toName: { color: color.ink, fontWeight: '700' },
  toCount: { color: color.safeInk, fontVariant: ['tabular-nums'] },
  note: { color: color.ink2, lineHeight: 21 },
});
