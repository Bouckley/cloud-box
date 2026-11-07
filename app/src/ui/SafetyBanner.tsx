import { bannerText, numberText, type BannerInput, type BannerText } from '@cloudbox/core';
import type { ReactElement } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { BackupState } from '@/backup/runner';
import { color, radius, space, target } from '@/theme/tokens';
import { useType } from '@/theme/mode';
import {
  NoSignalIcon,
  ShieldCheckIcon,
  ShieldClockIcon,
  ShieldSyncIcon,
  WarningIcon,
} from './icons';

type IconFor = (p: { size?: number; stroke?: string }) => ReactElement;
const ICONS: Record<BannerText['icon'], IconFor> = {
  checking: ShieldClockIcon,
  unreachable: NoSignalIcon,
  warning: WarningIcon,
  copying: ShieldSyncIcon,
  safe: ShieldCheckIcon,
};

const TONE = {
  safe: { bg: color.safeTint, title: color.safeInk, detail: color.safeInk2, icon: color.safe },
  quiet: { bg: color.surface, title: color.ink2, detail: color.ink2, icon: color.ink2 },
  copying: { bg: color.surface, title: color.ink, detail: color.ink2, icon: color.ink },
  attention: {
    bg: color.attentionTint,
    title: color.attentionInk,
    detail: color.attentionInk2,
    icon: color.attentionStrong,
  },
} as const;

/**
 * The safety banner (M2 Copy table, core's bannerText): whether every photo
 * is on the box and its backup copy. Icon and words, never colour alone;
 * alerts are announced at once.
 */
export function SafetyBanner({
  input,
  now,
  photoCount,
  onPress,
}: {
  input: BannerInput;
  now: Date;
  photoCount?: number | null;
  /** Opens the Backup page (spec, Modes). */
  onPress?: () => void;
}) {
  const b = bannerText(input, { now, photoCount, device: 'iPhone' });
  const tone = TONE[b.tone];
  const t = useType();
  const Icon = ICONS[b.icon];
  const attention = b.tone === 'attention';
  const Box = onPress ? Pressable : View;
  return (
    <Box
      testID="safety-banner"
      accessible
      // A button when it opens Backup; iOS reads its words as the label.
      accessibilityRole={onPress ? 'button' : b.role === 'alert' ? 'alert' : 'summary'}
      accessibilityLabel={onPress ? [b.title, b.detail].filter(Boolean).join('. ') : undefined}
      accessibilityHint={onPress ? 'Opens Backup' : undefined}
      accessibilityLiveRegion={b.role === 'alert' ? 'assertive' : 'polite'}
      onPress={onPress}
      style={[
        styles.banner,
        { backgroundColor: tone.bg },
        attention ? styles.attention : b.tone === 'safe' ? null : styles.hairline,
      ]}
    >
      <View testID={`banner-${b.tone}`} style={styles.icon}>
        <Icon size={attention ? 26 : 22} stroke={tone.icon} />
      </View>
      <View style={styles.words}>
        <Text style={[styles.title, { fontSize: t.body, color: tone.title }]}>{b.title}</Text>
        {b.detail ? (
          <Text style={[styles.detail, { fontSize: t.sm, color: tone.detail }]}>{b.detail}</Text>
        ) : null}
      </View>
    </Box>
  );
}

/**
 * Under the banner: photos on this iPhone the box doesn't have yet (M3 Copy
 * table, "Timeline line"). Nothing at 0, or before the backup has counted.
 */
export function BackupLine({
  state,
  onPress,
}: {
  state: BackupState | null;
  /** Opens the Backup page. */
  onPress?: () => void;
}) {
  const t = useType();
  const n = state ? state.total - state.done : 0;
  if (n <= 0) return null;
  const words =
    n === 1
      ? "1 photo on this iPhone isn't backed up yet"
      : `${numberText(n)} photos on this iPhone aren't backed up yet`;
  const text = <Text style={[styles.line, { fontSize: t.sm }]}>{words}</Text>;
  if (!onPress) return text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={words}
      accessibilityHint="Opens Backup"
      onPress={onPress}
      style={({ pressed }) => [styles.lineButton, pressed && styles.pressed]}
    >
      {text}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space[3],
    minHeight: target,
    paddingVertical: space[3],
    paddingHorizontal: space[4],
    borderRadius: radius.md,
  },
  hairline: { borderWidth: StyleSheet.hairlineWidth, borderColor: color.lineStrong },
  attention: { borderWidth: 2, borderColor: color.attention, borderRadius: radius.lg },
  icon: { paddingTop: 1 },
  words: { flex: 1, gap: 2 },
  title: { fontWeight: '600', lineHeight: 24 },
  detail: { lineHeight: 21 },
  line: { color: color.ink2, lineHeight: 21, paddingHorizontal: space[1] },
  lineButton: { minHeight: target, justifyContent: 'center' },
  pressed: { opacity: 0.6 },
});
