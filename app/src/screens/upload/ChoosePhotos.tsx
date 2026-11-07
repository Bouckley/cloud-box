import { FlashList } from '@shopify/flash-list';
import { Image } from 'expo-image';
import { memo, useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { PhoneAsset } from '@/backup/assets';
import type { BackupState, PassResult } from '@/backup/runner';
import { color, radius, space, target, type } from '@/theme/tokens';
import { Button } from '../../ui/Button';
import { CheckIcon, ChevronLeftIcon, PlayIcon, ShieldCheckIcon } from '../../ui/icons';

// Phone wording (owner request, 2026-11-07: "select specific photos to upload").
export const COPY = {
  title: 'Upload photos',
  lede: 'Choose photos and videos from this iPhone to put on your box.',
  opening: 'Opening your photos…',
  none: 'No photos on this iPhone',
  upload: 'Upload',
  uploadN: (n: number) => `Upload ${n.toLocaleString()}`,
  uploading: 'Uploading…',
  onBox: 'on your box',
};

const photos = (n: number) => (n === 1 ? '1 photo' : `${n.toLocaleString()} photos`);

/** What happened to the chosen photos, in one or two sentences. */
export function resultText(
  r: PassResult | null,
  chosen: number,
  waiting: BackupState['waiting'],
): string {
  if (!r)
    return chosen === 1 ? "Couldn't upload it. Try again." : "Couldn't upload them. Try again.";
  const parts: string[] = [];
  if (r.uploaded > 0) parts.push(`Uploaded ${photos(r.uploaded)} to your box.`);
  if (r.failed > 0) parts.push(`Couldn't upload ${photos(r.failed)}. Try again.`);
  if (r.stoppedEarly) {
    parts.push(
      waiting === 'wifi'
        ? 'Connect to your home Wi-Fi, then try again.'
        : waiting === 'box'
          ? "Can't reach your box. Try again."
          : 'Stopped before finishing. Try again.',
    );
  } else if (parts.length === 0) {
    parts.push(chosen === 1 ? "It's already on your box." : "They're already on your box.");
  }
  return parts.join(' ');
}

/** A pass's result, with why the runner was waiting when it stopped. */
export type Uploaded = PassResult & { waiting?: BackupState['waiting'] };

const GAP = 4;
const COLS = 4;

function label(a: PhoneAsset, onBox: boolean) {
  const date = new Date(a.creationTime).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  return `${a.mediaType === 'video' ? 'Video' : 'Photo'}, ${date}${onBox ? `, ${COPY.onBox}` : ''}`;
}

function duration(ms: number | null) {
  if (!ms) return null;
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const Tile = memo(function Tile({
  asset,
  size,
  onBox,
  selected,
  onToggle,
}: {
  asset: PhoneAsset;
  size: number;
  onBox: boolean;
  selected: boolean;
  onToggle: (id: string) => void;
}) {
  const length = asset.mediaType === 'video' ? duration(asset.durationMs) : null;
  return (
    <Pressable
      accessibilityRole="imagebutton"
      accessibilityLabel={label(asset, onBox)}
      accessibilityState={{ selected, disabled: onBox }}
      disabled={onBox}
      onPress={() => onToggle(asset.id)}
      style={({ pressed }) => [
        styles.tile,
        { width: size, height: size },
        pressed && styles.pressed,
      ]}
    >
      {/* Straight from Photos on this iPhone (PhotoKit), never via the box. */}
      <Image
        accessibilityIgnoresInvertColors
        source={{ uri: `ph://${asset.id}` }}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        recyclingKey={asset.id}
      />
      {asset.mediaType === 'video' ? (
        <View style={styles.video}>
          <PlayIcon size={12} />
          {length ? <Text style={styles.length}>{length}</Text> : null}
        </View>
      ) : null}
      {onBox ? (
        <>
          <View style={styles.dim} />
          <View style={styles.onBox}>
            <ShieldCheckIcon size={14} stroke="#FFFFFF" />
          </View>
        </>
      ) : (
        <View style={[styles.mark, selected && styles.markOn]}>
          {selected ? <CheckIcon size={14} stroke="#FFFFFF" /> : null}
        </View>
      )}
    </Pressable>
  );
});

/**
 * Upload photos: this iPhone's photos and videos, newest first, to choose
 * from. Ones already on the box carry a shield and can't be chosen. Upload
 * sends the chosen ones now, whether or not automatic backup is on.
 */
export function ChoosePhotosView({
  assets,
  onBox,
  onUpload,
  onClose,
}: {
  /** Null while the library is being read. */
  assets: PhoneAsset[] | null;
  /** Asset ids already backed up. */
  onBox: ReadonlySet<string>;
  onUpload: (ids: string[]) => Promise<Uploaded>;
  onClose: () => void;
}) {
  const t = type();
  const { width } = useWindowDimensions();
  const size = Math.floor((width - space[4] * 2 - GAP * (COLS - 1)) / COLS);
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState('');

  const toggle = useCallback((id: string) => {
    setSaid('');
    setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  }, []);

  const upload = async () => {
    // In the library's order (newest first), not the order they were tapped.
    const picked = new Set(chosen);
    const ids = (assets ?? []).filter((a) => picked.has(a.id)).map((a) => a.id);
    setBusy(true);
    setSaid('');
    let r: Uploaded | null = null;
    try {
      r = await onUpload(ids);
    } catch {
      r = null;
    }
    setSaid(resultText(r, ids.length, r?.waiting ?? null));
    if (r && !r.stoppedEarly && r.failed === 0) setChosen([]);
    setBusy(false);
  };

  const rows: PhoneAsset[][] = [];
  for (let i = 0; assets && i < assets.length; i += COLS) rows.push(assets.slice(i, i + COLS));

  const header = (
    <View style={styles.header}>
      <Text accessibilityRole="header" style={[styles.title, { fontSize: t.xl + 6 }]}>
        {COPY.title}
      </Text>
      <Text style={[styles.lede, { fontSize: t.body }]}>{COPY.lede}</Text>
      {!assets ? (
        <Text accessibilityLiveRegion="polite" style={[styles.lede, { fontSize: t.body }]}>
          {COPY.opening}
        </Text>
      ) : assets.length === 0 ? (
        <Text style={[styles.empty, { fontSize: t.lg }]}>{COPY.none}</Text>
      ) : null}
    </View>
  );

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <View style={styles.bar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={onClose}
          style={({ pressed }) => [styles.back, pressed && styles.pressed]}
        >
          <ChevronLeftIcon size={24} stroke={color.ink} />
        </Pressable>
      </View>
      <FlashList
        data={rows}
        keyExtractor={(r) => r[0]!.id}
        ListHeaderComponent={header}
        contentContainerStyle={styles.content}
        extraData={chosen}
        renderItem={({ item: row }) => (
          <View style={styles.row}>
            {row.map((a) => (
              <Tile
                key={a.id}
                asset={a}
                size={size}
                onBox={onBox.has(a.id)}
                selected={chosen.includes(a.id)}
                onToggle={toggle}
              />
            ))}
          </View>
        )}
      />
      <View style={styles.footer}>
        {said ? (
          <Text accessibilityLiveRegion="polite" style={[styles.said, { fontSize: t.body }]}>
            {said}
          </Text>
        ) : null}
        <Button
          kind="primary"
          label={chosen.length ? COPY.uploadN(chosen.length) : COPY.upload}
          busy={busy}
          busyLabel={COPY.uploading}
          disabled={chosen.length === 0}
          onPress={() => void upload()}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.ground },
  bar: { flexDirection: 'row', paddingHorizontal: space[2] },
  back: { width: target, height: target, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  header: { gap: space[3], paddingBottom: space[4] },
  title: { color: color.ink, fontWeight: '700', letterSpacing: -0.4 },
  lede: { color: color.ink2, lineHeight: 24 },
  empty: { color: color.ink, fontWeight: '700', paddingTop: space[6], textAlign: 'center' },
  content: { paddingHorizontal: space[4], paddingBottom: space[6] },
  row: { flexDirection: 'row', gap: GAP, marginBottom: GAP },
  tile: { backgroundColor: color.surfaceSunk, overflow: 'hidden', borderRadius: radius.xs },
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
  length: { color: '#FFFFFF', fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  dim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(22, 24, 27, 0.35)',
  },
  onBox: {
    position: 'absolute',
    left: 5,
    bottom: 5,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: color.safe,
    alignItems: 'center',
    justifyContent: 'center',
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
  markOn: { backgroundColor: color.safe },
  footer: {
    paddingHorizontal: space[4],
    paddingTop: space[3],
    paddingBottom: space[2],
    gap: space[2],
    backgroundColor: color.ground,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.line,
  },
  said: { color: color.ink, fontWeight: '600', lineHeight: 24 },
});
