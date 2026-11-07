import {
  albumName,
  photoCountText,
  type AlbumEntry,
  type AlbumHome,
  type AlbumTarget,
} from '@cloudbox/core';
import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { color, radius, space, target } from '@/theme/tokens';
import { useType } from '@/theme/mode';
import type { Thumbs } from '../thumbs';
import { AlbumCover } from './AlbumCover';
import { Button } from './Button';
import { Field, FieldError } from './Field';
import { MoveSummary } from './MoveSummary';

export const NAME_NEEDED = 'Give the album a name.';
const NEW = '';

type Focusable = React.ComponentRef<typeof Pressable>;

function Row({
  label,
  detail,
  checked,
  disabled,
  cover,
  onPress,
  rowRef,
}: {
  label: string;
  detail?: string;
  checked: boolean;
  disabled?: boolean;
  cover: React.ReactElement;
  onPress: () => void;
  rowRef?: React.Ref<Focusable>;
}) {
  const t = useType();
  return (
    <Pressable
      ref={rowRef}
      accessibilityRole="radio"
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      accessibilityState={{ checked, disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        checked && styles.rowOn,
        pressed && styles.rowPressed,
        disabled && styles.off,
      ]}
    >
      <View style={[styles.radio, checked && styles.radioOn]}>
        {checked ? <View style={styles.dot} /> : null}
      </View>
      {cover}
      <View style={styles.rowWords}>
        <Text style={[styles.rowLabel, { fontSize: t.body }]}>{label}</Text>
        {detail ? <Text style={[styles.rowDetail, { fontSize: t.sm }]}>{detail}</Text> : null}
      </View>
    </Pressable>
  );
}

/**
 * Add to album (or Move to album inside one, see `from`), DESIGN.md Album
 * Picker: the user's albums plus New album. A photo lives in one album, so
 * when some would leave another album the sheet first shows the move
 * (Leaving → Moving to) and asks; Cancel goes back to the list.
 */
export function AlbumPicker({
  albums,
  count,
  homes,
  onlyInPhotos,
  unmovable = 0,
  from,
  thumbs,
  onAdd,
  onClose,
}: {
  /** The albums to offer, in order. */
  albums: AlbumEntry[];
  /** How many photos are being added. */
  count: number;
  /** The user's albums holding some of them now, most first. */
  homes: AlbumHome[];
  /** How many of them are only in Photos. */
  onlyInPhotos: number;
  /** How many sit in an album whose key can't be read: they stay put. */
  unmovable?: number;
  /** The album they're being moved out of, when opened inside it. */
  from?: string;
  thumbs: Thumbs;
  /** Adds them; the picker closes when it resolves. */
  onAdd: (target: AlbumTarget) => Promise<void>;
  onClose: () => void;
}) {
  const t = useType();
  const { height } = useWindowDimensions();
  const moveOut = from !== undefined;
  const choosable = albums.filter((a) => a.album.id !== from);
  const [chosen, setChosen] = useState(choosable[0]?.album.id ?? NEW);
  const [name, setName] = useState('');
  const [problem, setProblem] = useState('');
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [move, setMove] = useState<{ target: AlbumTarget; leaving: AlbumHome[] } | null>(null);
  const first = useRef<Focusable>(null);
  const them = count === 1 ? 'it' : 'them';

  useEffect(() => {
    if (first.current) AccessibilityInfo.sendAccessibilityEvent(first.current, 'focus');
  }, []);

  const run = async (target: AlbumTarget) => {
    setBusy(true);
    setFailed(false);
    try {
      await onAdd(target);
      onClose();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  const add = async () => {
    if (move) return run(move.target);
    let target: AlbumTarget;
    if (chosen === NEW) {
      const trimmed = name.trim();
      if (!trimmed) {
        setProblem(NAME_NEEDED);
        return;
      }
      target = { newName: trimmed };
    } else {
      const entry = albums.find((a) => a.album.id === chosen)!;
      target = { id: chosen, name: albumName(entry.album) };
    }
    const leaving = homes.filter((h) => h.entry.album.id !== chosen);
    if (leaving.length && !moveOut) setMove({ target, leaving });
    else await run(target);
  };

  const moving = move ? move.leaving.reduce((n, h) => n + h.count, 0) : 0;
  const title = !move
    ? moveOut
      ? 'Move to album'
      : 'Add to album'
    : moving === 1
      ? 'Move this photo?'
      : `Move ${moving.toLocaleString()} photos?`;
  const confirm = moveOut ? 'Move' : !move ? 'Add' : moving === 1 ? 'Move photo' : 'Move photos';
  const busyLabel = moveOut || move ? 'Moving…' : 'Adding…';

  return (
    <Modal visible transparent animationType="slide" onRequestClose={busy ? () => {} : onClose}>
      <Pressable
        style={styles.scrim}
        accessibilityRole="none"
        onPress={busy ? undefined : onClose}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      />
      <KeyboardAvoidingView behavior="padding">
        <SafeAreaView edges={['bottom']} style={styles.sheet} accessibilityViewIsModal>
          <Text accessibilityRole="header" style={[styles.title, { fontSize: t.lg }]}>
            {title}
          </Text>
          <ScrollView
            style={{ maxHeight: height * 0.55 }}
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
          >
            {move ? (
              <>
                <Text style={[styles.lede, { fontSize: t.body }]}>
                  {moving === 1
                    ? 'A photo lives in one album, so it will only be in the new one.'
                    : 'A photo lives in one album, so these will only be in the new one.'}
                </Text>
                <MoveSummary
                  leaving={move.leaving}
                  target={
                    'id' in move.target
                      ? {
                          entry: albums.find((a) => a.album.id === chosen) ?? null,
                          name: move.target.name,
                        }
                      : { entry: null, name: move.target.newName }
                  }
                  incoming={moving + onlyInPhotos}
                  fromPhotos={onlyInPhotos}
                  thumbs={thumbs}
                />
              </>
            ) : (
              <>
                {unmovable > 0 ? (
                  <Text style={[styles.lede, { fontSize: t.body }]}>
                    {unmovable === 1
                      ? "1 photo can't be moved because its album can't be read."
                      : `${unmovable.toLocaleString()} photos can't be moved because their album can't be read.`}
                  </Text>
                ) : null}
                <View
                  accessibilityRole="radiogroup"
                  accessibilityLabel="Albums"
                  style={styles.rows}
                >
                  {albums.map((entry) => {
                    const here = entry.album.id === from;
                    return (
                      <Row
                        key={entry.album.id}
                        rowRef={entry === choosable[0] ? first : undefined}
                        label={albumName(entry.album)}
                        detail={here ? "It's here now" : photoCountText(entry.count)}
                        checked={chosen === entry.album.id}
                        disabled={busy || here}
                        cover={
                          <AlbumCover
                            cover={entry.cover}
                            thumbs={thumbs}
                            icon={20}
                            style={styles.cover}
                          />
                        }
                        onPress={() => setChosen(entry.album.id)}
                      />
                    );
                  })}
                  <Row
                    rowRef={choosable.length === 0 ? first : undefined}
                    label="New album"
                    checked={chosen === NEW}
                    disabled={busy}
                    cover={
                      <AlbumCover cover={null} thumbs={thumbs} icon={20} style={styles.cover} />
                    }
                    onPress={() => setChosen(NEW)}
                  />
                </View>
                {chosen === NEW ? (
                  <Field
                    label="Album name"
                    value={name}
                    maxLength={255}
                    autoComplete="off"
                    autoFocus={choosable.length > 0}
                    error={problem || null}
                    editable={!busy}
                    returnKeyType="done"
                    onSubmitEditing={() => void add()}
                    onChangeText={(v) => {
                      setName(v);
                      setProblem('');
                    }}
                  />
                ) : null}
              </>
            )}
            {failed ? (
              <FieldError>
                Couldn&apos;t {moveOut || move ? 'move' : 'add'} {them} to the album. Try again.
              </FieldError>
            ) : null}
          </ScrollView>
          <View style={styles.actions}>
            <View style={styles.action}>
              <Button
                label="Cancel"
                disabled={busy}
                onPress={() => {
                  if (!move) return onClose();
                  setMove(null);
                  setFailed(false);
                }}
              />
            </View>
            <View style={styles.action}>
              <Button
                kind="primary"
                label={confirm}
                busy={busy}
                busyLabel={busyLabel}
                onPress={() => void add()}
              />
            </View>
          </View>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(22, 24, 27, 0.45)' },
  sheet: {
    backgroundColor: color.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingHorizontal: space[4],
    paddingTop: space[5],
    gap: space[4],
  },
  title: { color: color.ink, fontWeight: '700', textAlign: 'center', lineHeight: 26 },
  body: { gap: space[4] },
  lede: { color: color.ink2, lineHeight: 24 },
  rows: { gap: space[2] },
  row: {
    minHeight: target,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    padding: space[3],
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.lineStrong,
  },
  rowOn: { borderColor: color.ink, borderWidth: 2, padding: space[3] - 1 },
  rowPressed: { backgroundColor: color.surfaceSunk },
  off: { opacity: 0.55 },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: color.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: { borderColor: color.ink },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: color.ink },
  cover: { width: 40, height: 40, borderRadius: radius.xs, backgroundColor: color.surfaceSunk },
  rowWords: { flex: 1, gap: 2 },
  rowLabel: { color: color.ink, fontWeight: '600' },
  rowDetail: { color: color.ink2, fontVariant: ['tabular-nums'] },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space[3], paddingBottom: space[2] },
  action: { flexGrow: 1, flexBasis: 140 },
});
