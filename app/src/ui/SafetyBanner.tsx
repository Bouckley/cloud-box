import { bannerText, numberText, type BannerInput, type BannerText } from '@cloudbox/core';
import type { ReactElement } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { BackupState } from '@/backup/runner';
import { color, radius, space, type } from '@/theme/tokens';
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
}: {
  input: BannerInput;
  now: Date;
  photoCount?: number | null;
}) {
  const b = bannerText(input, { now, photoCount, device: 'iPhone' });
  const tone = TONE[b.tone];
  const t = type('full');
  const Icon = ICONS[b.icon];
  const attention = b.tone === 'attention';
  return (
    <View
      testID="safety-banner"
      accessible
      accessibilityRole={b.role === 'alert' ? 'alert' : 'summary'}
      accessibilityLiveRegion={b.role === 'alert' ? 'assertive' : 'polite'}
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
    </View>
  );
}

/**
 * Under the banner: photos on this iPhone the box doesn't have yet (M3 Copy
 * table, "Timeline line"). Nothing at 0, or before the backup has counted.
 */
export function BackupLine({ state }: { state: BackupState | null }) {
  const n = state ? state.total - state.done : 0;
  if (n <= 0) return null;
  const words =
    n === 1
      ? "1 photo on this iPhone isn't backed up yet"
      : `${numberText(n)} photos on this iPhone aren't backed up yet`;
  return <Text style={[styles.line, { fontSize: type('full').sm }]}>{words}</Text>;
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space[3],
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
});
