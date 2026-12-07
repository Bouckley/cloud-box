import { numberText } from '@cloudbox/core';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import type { BackupState } from '@/backup/runner';
import { color, radius, space, target, type } from '@/theme/tokens';
import { ChevronLeftIcon, NoSignalIcon, ShieldCheckIcon } from '../ui/icons';
import { Button } from '../ui/Button';
import { Page } from '../ui/Page';
import { ProgressBar } from '../ui/ProgressBar';

// M3 Copy table, "Backup page".
export const COPY = {
  title: 'Backup',
  progress: (done: number, total: number) =>
    `${numberText(done)} of ${numberText(total)} backed up`,
  done: 'All photos on this iPhone are backed up',
  away: 'Waiting for your home Wi-Fi',
  auto: 'Back up automatically',
  autoDetail: 'On your home Wi-Fi, mostly at night while charging.',
  autoOff: 'Automatic backup is off. Turn it on to back up new photos.',
  freeUp: 'Free up space',
  upload: 'Upload photos',
  now: 'Back up now',
  running: 'Backing up…',
};

/**
 * The Backup page: how much of this iPhone is on the box, whether it backs
 * up by itself, and Free up space. Opened from the safety banner.
 */
export function BackupView({
  state,
  auto,
  onAuto,
  onFreeUp,
  onBackUpNow,
  onUpload,
  uploading = false,
  progress = null,
  said = '',
  onClose,
}: {
  /** Null until the backup has counted the phone's photos. */
  state: BackupState | null;
  /** Null until the setting has been read. */
  auto: boolean | null;
  onAuto: (on: boolean) => void;
  onFreeUp: () => void;
  /** Uploads what's left now, whether or not automatic backup is on. */
  onBackUpNow: () => void;
  /** Opens the iOS photo picker to upload chosen photos now. */
  onUpload: () => void;
  /** While picked photos upload. */
  uploading?: boolean;
  /** While picked photos upload: how far, 0 to 1. */
  progress?: number | null;
  /** How the upload went ("Uploaded 3 photos to your box."). */
  said?: string;
  onClose: () => void;
}) {
  const t = type();
  // Until the phone's photos are counted, 0 of 0 is not "all backed up".
  const allDone = !!state && state.counted && state.done >= state.total;
  const share = state && state.total > 0 ? Math.min(1, state.done / state.total) : 0;

  return (
    <Page title={COPY.title} onClose={onClose}>
      {state && state.counted ? (
        <View style={styles.card} accessible accessibilityLiveRegion="polite">
          {allDone ? (
            <View style={styles.doneRow}>
              <ShieldCheckIcon size={22} stroke={color.safe} />
              <Text style={[styles.lead, { fontSize: t.body }]}>{COPY.done}</Text>
            </View>
          ) : (
            <>
              <Text style={[styles.lead, { fontSize: t.body }]}>
                {COPY.progress(state.done, state.total)}
              </Text>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${share * 100}%` }]} />
              </View>
            </>
          )}
          {state.waiting && !allDone ? (
            <View style={styles.awayRow}>
              <NoSignalIcon size={18} stroke={color.ink2} />
              <Text style={[styles.secondary, { fontSize: t.sm }]}>{COPY.away}</Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {allDone ? null : (
        <Button
          kind="primary"
          label={COPY.now}
          busy={!!state?.running}
          busyLabel={COPY.running}
          onPress={onBackUpNow}
        />
      )}

      <View style={styles.card}>
        <View style={styles.settingRow}>
          <View style={styles.settingWords}>
            <Text style={[styles.settingTitle, { fontSize: t.body }]}>{COPY.auto}</Text>
            <Text style={[styles.secondary, { fontSize: t.sm }]}>{COPY.autoDetail}</Text>
          </View>
          <Switch
            testID="auto-backup-switch"
            accessibilityLabel={COPY.auto}
            accessibilityHint={COPY.autoDetail}
            value={auto === true}
            disabled={auto === null}
            onValueChange={onAuto}
            trackColor={{ true: color.safe, false: color.track }}
          />
        </View>
      </View>
      {auto === false ? (
        <Text style={[styles.offLine, { fontSize: t.sm }]}>{COPY.autoOff}</Text>
      ) : null}

      {[
        { label: COPY.upload, onPress: onUpload, off: uploading },
        { label: COPY.freeUp, onPress: onFreeUp, off: false },
      ].map((l) => (
        <Pressable
          key={l.label}
          accessibilityRole="button"
          accessibilityLabel={l.label}
          accessibilityState={{ disabled: l.off, busy: l.off }}
          disabled={l.off}
          onPress={l.onPress}
          style={({ pressed }) => [
            styles.card,
            styles.linkRow,
            (pressed || l.off) && styles.pressed,
          ]}
        >
          <Text style={[styles.settingTitle, { fontSize: t.body }]}>{l.label}</Text>
          <View style={styles.chevron}>
            <ChevronLeftIcon size={20} stroke={color.ink2} />
          </View>
        </Pressable>
      ))}
      {said ? (
        <Text accessibilityLiveRegion="polite" style={[styles.said, { fontSize: t.body }]}>
          {said}
        </Text>
      ) : null}
      {uploading && progress !== null ? (
        <ProgressBar value={progress} label="Upload progress" />
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: color.surface,
    borderRadius: radius.md,
    padding: space[4],
    gap: space[3],
  },
  lead: { color: color.ink, fontWeight: '600', lineHeight: 24, flexShrink: 1 },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  track: { height: 8, borderRadius: 4, backgroundColor: color.track, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: color.safe },
  awayRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  secondary: { color: color.ink2, lineHeight: 21, flexShrink: 1 },
  settingRow: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: target },
  settingWords: { flex: 1, gap: 2 },
  settingTitle: { color: color.ink, fontWeight: '600', lineHeight: 24, flexShrink: 1 },
  offLine: { color: color.ink2, lineHeight: 21, paddingHorizontal: space[1] },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: target + space[4],
    paddingVertical: space[3],
  },
  chevron: { transform: [{ rotate: '180deg' }] },
  pressed: { opacity: 0.6 },
  said: { color: color.ink, fontWeight: '600', lineHeight: 24, paddingHorizontal: space[1] },
});
