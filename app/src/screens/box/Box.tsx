import {
  backupRow,
  bytesText,
  codeGroups,
  MIN_PASSWORD,
  photoItems,
  sinceText,
  storageParts,
  storageSegments,
  type BannerInput,
  type CopyRow,
  type DeviceView,
  type LibrarySnapshot,
  type StorageSegment,
} from '@cloudbox/core';
import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { color, radius, space, target } from '@/theme/tokens';
import { useType } from '@/theme/mode';
import { Button } from '../../ui/Button';
import { Field } from '../../ui/Field';
import { FormSheet } from '../../ui/FormSheet';
import { DriveIcon, WarningIcon } from '../../ui/icons';
import { QrCode } from '../../ui/QrCode';
import { SafetyBanner } from '../../ui/SafetyBanner';

// M2 Copy table (Box screen), as the web words it; "This iPhone" and the
// line on revoking this iPhone are the phone's (Task 14).
export const COPY = {
  title: 'Box',
  checking: 'Checking your box…',
  storage: 'Storage',
  used: (used: string, size: string) => `${used} of ${size} used`,
  copies: 'Copies',
  main: 'Main drive',
  connected: 'Connected',
  attention: 'Needs attention',
  devices: 'Devices',
  loadingDevices: 'Loading devices…',
  unnamed: 'Unnamed device',
  thisOne: 'This iPhone',
  lastSeen: (since: string) => `Last seen ${since}`,
  rename: 'Rename',
  renameTitle: 'Rename iPhone',
  renaming: 'Renaming…',
  name: 'Name',
  nameNeeded: 'Give the iPhone a name.',
  renameFailed: "Couldn't rename it. Try again.",
  revoke: 'Revoke',
  revokeTitle: (name: string) => `Remove ${name}?`,
  revokeOther: 'It will need to be added again.',
  revokeThis: 'This iPhone will stop backing up and will need to be added again.',
  remove: 'Remove',
  removing: 'Removing…',
  removeFailed: "Couldn't remove it. Try again.",
  onlyDevice: "It's the only device that can open your box. Add another first.",
  add: 'Add a device',
  addDetail:
    'On the new phone or browser, choose “Add this device”, then scan this code or type it.',
  again: 'Make a new code',
  making: 'Making a code…',
  validUntil: (time: string) => `Valid until ${time}. It works once.`,
  password: 'Change password',
  newPassword: 'New password',
  again2: 'Type it again',
  short: `Use at least ${MIN_PASSWORD} characters.`,
  mismatch: "The passwords don't match.",
  changing: 'Changing…',
  passwordFailed: "Couldn't change the password. Try again.",
  settings: 'Settings',
  auto: 'Back up automatically',
  autoDetail: 'On your home Wi-Fi, mostly at night while charging.',
  simple: 'Simple mode',
  simpleDetail: 'Photos and Albums only, with larger text.',
};

const SWATCH: Record<StorageSegment['key'], string> = {
  photos: color.safe,
  videos: color.usageVideos,
  files: color.ink3,
  other: color.usageOther,
};

export type Pairing = { code: string; expiresAt: Date; link: string };

export type BoxViewProps = {
  banner: BannerInput;
  now: Date;
  /** Null until the first sync. */
  snapshot: LibrarySnapshot | null;
  /** Null while loading. */
  devices: DeviceView[] | null;
  /** The code made by `Add a device`, until it is used or replaced. */
  pairing: Pairing | null;
  /** Null until the setting has been read. */
  auto: boolean | null;
  /** What just happened (`Password changed.`), read out once. */
  said: string;
  onBackup: () => void;
  onAddDevice: () => Promise<void>;
  onRename: (d: DeviceView, name: string) => Promise<void>;
  onRevoke: (d: DeviceView) => Promise<void>;
  onChangePassword: (password: string) => Promise<void>;
  onAuto: (on: boolean) => void;
  onSimpleMode: () => void;
};

const shown = (d: DeviceView) => d.name ?? COPY.unnamed;

function Section({
  title,
  children,
  testID,
}: {
  title: string;
  children: ReactNode;
  testID?: string;
}) {
  const t = useType();
  return (
    <View style={styles.section} testID={testID}>
      <Text accessibilityRole="header" style={[styles.heading, { fontSize: t.lg }]}>
        {title}
      </Text>
      <View style={styles.card}>{children}</View>
    </View>
  );
}

function Waiting({ children }: { children: string }) {
  const t = useType();
  return (
    <Text accessibilityLiveRegion="polite" style={[styles.secondary, { fontSize: t.body }]}>
      {children}
    </Text>
  );
}

function Storage({
  drive,
  snapshot,
}: {
  drive: { sizeBytes: number; freeBytes: number } | null;
  snapshot: LibrarySnapshot | null;
}) {
  const t = useType();
  const parts = useMemo(
    () => (snapshot ? storageParts(snapshot) : { photos: 0, videos: 0, files: 0 }),
    [snapshot],
  );
  if (!drive) return <Waiting>{COPY.checking}</Waiting>;
  const { used, segments, label } = storageSegments(drive, parts);
  const share = (n: number) => (drive.sizeBytes > 0 ? (n / drive.sizeBytes) * 100 : 0);
  return (
    <>
      <Text style={[styles.lead, { fontSize: t.body }]}>
        {COPY.used(bytesText(used), bytesText(drive.sizeBytes))}
      </Text>
      <View style={styles.bar} accessible accessibilityRole="image" accessibilityLabel={label}>
        {/* An empty kind would still cost a gap: leave it out of the bar. */}
        {segments
          .filter((s) => s.bytes > 0)
          .map((s) => (
            <View
              key={s.key}
              style={{ width: `${share(s.bytes)}%`, backgroundColor: SWATCH[s.key] }}
            />
          ))}
      </View>
      <View
        style={styles.legend}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {segments.map((s) => (
          <View key={s.key} style={styles.legendItem}>
            <View style={[styles.swatch, { backgroundColor: SWATCH[s.key] }]} />
            <Text style={[styles.secondary, { fontSize: t.sm }]}>
              {s.label} {bytesText(s.bytes)}
            </Text>
          </View>
        ))}
      </View>
    </>
  );
}

function Copies({ rows }: { rows: CopyRow[] | null }) {
  const t = useType();
  if (!rows) return <Waiting>{COPY.checking}</Waiting>;
  return rows.map((r, i) => (
    <View key={r.label} style={[styles.row, i > 0 && styles.ruled]} accessible>
      {r.tone === 'attention' ? (
        <View accessible accessibilityRole="image" accessibilityLabel={COPY.attention}>
          <WarningIcon size={22} stroke={color.attentionStrong} />
        </View>
      ) : (
        <DriveIcon size={22} stroke={color.ink2} />
      )}
      <Text style={[styles.rowTitle, { fontSize: t.body }]}>{r.label}</Text>
      <Text
        style={[styles.rowValue, { fontSize: t.sm }, r.tone === 'attention' && styles.attention]}
      >
        {r.value}
      </Text>
    </View>
  ));
}

function Devices({
  devices,
  now,
  onRename,
  onRevoke,
}: Pick<BoxViewProps, 'devices' | 'now' | 'onRename' | 'onRevoke'>) {
  const t = useType();
  const [renaming, setRenaming] = useState<DeviceView | null>(null);
  const [revoking, setRevoking] = useState<DeviceView | null>(null);
  if (!devices) return <Waiting>{COPY.loadingDevices}</Waiting>;
  const active = devices.filter((d) => d.revokedAt === null);
  const only = active.length <= 1;
  return (
    <>
      {active.map((d, i) => (
        <View key={d.id} style={[styles.device, i > 0 && styles.ruled]}>
          <View style={styles.deviceWords}>
            <Text style={[styles.rowTitle, { fontSize: t.body }]}>{shown(d)}</Text>
            {d.isThis ? (
              <Text style={[styles.thisOne, { fontSize: t.sm }]}>{COPY.thisOne}</Text>
            ) : null}
            <Text style={[styles.secondary, { fontSize: t.sm }]}>
              {COPY.lastSeen(sinceText(d.lastSeen, now))}
            </Text>
          </View>
          <View style={styles.deviceActions}>
            {d.isThis ? (
              <SmallButton
                label={COPY.rename}
                a11y={`${COPY.rename} ${shown(d)}`}
                onPress={() => setRenaming(d)}
              />
            ) : null}
            <SmallButton
              label={COPY.revoke}
              a11y={`${COPY.revoke} ${shown(d)}`}
              disabled={only}
              onPress={() => setRevoking(d)}
            />
          </View>
        </View>
      ))}
      {only ? <Text style={[styles.secondary, { fontSize: t.sm }]}>{COPY.onlyDevice}</Text> : null}
      {renaming ? (
        <RenameSheet
          current={renaming.name ?? ''}
          onSave={(name) => onRename(renaming, name)}
          onClose={() => setRenaming(null)}
        />
      ) : null}
      {revoking ? (
        <FormSheet
          title={COPY.revokeTitle(shown(revoking))}
          lede={revoking.isThis ? COPY.revokeThis : COPY.revokeOther}
          action={COPY.remove}
          busyLabel={COPY.removing}
          kind="ink"
          failed={COPY.removeFailed}
          onConfirm={() => onRevoke(revoking)}
          onClose={() => setRevoking(null)}
        />
      ) : null}
    </>
  );
}

/** The pill, sized to its words: two sit side by side on a device row. */
function SmallButton({
  label,
  a11y,
  disabled,
  onPress,
}: {
  label: string;
  a11y: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  const t = useType();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.small,
        pressed && styles.smallPressed,
        disabled && styles.off,
      ]}
    >
      <Text style={[styles.smallText, { fontSize: t.body }]}>{label}</Text>
    </Pressable>
  );
}

function RenameSheet({
  current,
  onSave,
  onClose,
}: {
  current: string;
  onSave: (name: string) => Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState(current);
  const [error, setError] = useState<string | null>(null);
  return (
    <FormSheet
      title={COPY.renameTitle}
      action={COPY.rename}
      busyLabel={COPY.renaming}
      failed={COPY.renameFailed}
      onConfirm={async () => {
        const trimmed = name.trim();
        if (!trimmed) {
          setError(COPY.nameNeeded);
          return false;
        }
        await onSave(trimmed);
      }}
      onClose={onClose}
    >
      <Field
        label={COPY.name}
        value={name}
        error={error}
        autoCapitalize="words"
        maxLength={255}
        onChangeText={(v) => {
          setName(v);
          setError(null);
        }}
      />
    </FormSheet>
  );
}

function PasswordSheet({
  onChange,
  onClose,
}: {
  onChange: (password: string) => Promise<void>;
  onClose: () => void;
}) {
  const [first, setFirst] = useState('');
  const [second, setSecond] = useState('');
  const [errors, setErrors] = useState<{ first?: string; second?: string }>({});
  return (
    <FormSheet
      title={COPY.password}
      action={COPY.password}
      busyLabel={COPY.changing}
      failed={COPY.passwordFailed}
      onConfirm={async () => {
        if ([...first].length < MIN_PASSWORD) {
          setErrors({ first: COPY.short });
          return false;
        }
        if (first !== second) {
          setErrors({ second: COPY.mismatch });
          return false;
        }
        await onChange(first);
      }}
      onClose={onClose}
    >
      <Field
        label={COPY.newPassword}
        value={first}
        error={errors.first}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        onChangeText={(v) => {
          setFirst(v);
          setErrors({});
        }}
      />
      <Field
        label={COPY.again2}
        value={second}
        error={errors.second}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        onChangeText={(v) => {
          setSecond(v);
          setErrors({});
        }}
      />
    </FormSheet>
  );
}

function AddDevice({ pairing, onAddDevice }: Pick<BoxViewProps, 'pairing' | 'onAddDevice'>) {
  const t = useType();
  const [busy, setBusy] = useState(false);
  const make = async () => {
    setBusy(true);
    try {
      await onAddDevice();
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      {pairing ? (
        <View style={styles.pairing}>
          <Text style={[styles.secondary, { fontSize: t.sm }]}>{COPY.addDetail}</Text>
          <QrCode text={pairing.link} size={200} />
          <Text selectable style={[styles.code, { fontSize: t.xl }]}>
            {codeGroups(pairing.code).join(' ')}
          </Text>
          <Text style={[styles.secondary, { fontSize: t.sm }]}>
            {COPY.validUntil(
              pairing.expiresAt.toLocaleTimeString(undefined, {
                hour: 'numeric',
                minute: '2-digit',
              }),
            )}
          </Text>
        </View>
      ) : null}
      <Button
        label={pairing ? COPY.again : COPY.add}
        busy={busy}
        busyLabel={COPY.making}
        onPress={() => void make()}
      />
    </>
  );
}

function SettingRow({
  title,
  detail,
  value,
  disabled,
  onChange,
}: {
  title: string;
  detail: string;
  value: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
}) {
  const t = useType();
  return (
    <View style={styles.setting}>
      <View style={styles.deviceWords}>
        <Text style={[styles.rowTitle, { fontSize: t.body }]}>{title}</Text>
        <Text style={[styles.secondary, { fontSize: t.sm }]}>{detail}</Text>
      </View>
      <Switch
        accessibilityLabel={title}
        accessibilityHint={detail}
        value={value}
        disabled={disabled}
        onValueChange={onChange}
        trackColor={{ true: color.safe, false: color.track }}
      />
    </View>
  );
}

/**
 * The Box tab (full mode): the safety banner, then Storage, Copies,
 * Devices, Add a device, Change password and Settings, as the web's Box
 * screen. Revoking this iPhone forgets its keys (the route does that).
 */
export function BoxView(p: BoxViewProps) {
  const t = useType();
  const [changing, setChanging] = useState(false);
  const status = p.banner.kind === 'status' ? p.banner.status : null;
  const main = status?.drives.find((d) => d.role === 'main') ?? null;
  const rows: CopyRow[] | null = status
    ? [{ label: COPY.main, value: COPY.connected, tone: 'ok' }, backupRow(status, p.now)]
    : null;
  const photoCount = useMemo(
    () => (p.snapshot ? photoItems(p.snapshot).length : null),
    [p.snapshot],
  );

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView contentContainerStyle={styles.page}>
        <Text accessibilityRole="header" style={[styles.title, { fontSize: t.xl + 6 }]}>
          {COPY.title}
        </Text>
        <SafetyBanner input={p.banner} now={p.now} photoCount={photoCount} onPress={p.onBackup} />
        {p.said ? (
          <Text accessibilityLiveRegion="polite" style={[styles.said, { fontSize: t.body }]}>
            {p.said}
          </Text>
        ) : null}

        <Section title={COPY.storage}>
          <Storage drive={main} snapshot={p.snapshot} />
        </Section>
        <Section title={COPY.copies} testID="copies">
          <Copies rows={rows} />
        </Section>
        <Section title={COPY.devices}>
          <Devices devices={p.devices} now={p.now} onRename={p.onRename} onRevoke={p.onRevoke} />
        </Section>
        <Section title={COPY.add}>
          <AddDevice pairing={p.pairing} onAddDevice={p.onAddDevice} />
        </Section>

        <Button label={COPY.password} onPress={() => setChanging(true)} />
        {changing ? (
          <PasswordSheet onChange={p.onChangePassword} onClose={() => setChanging(false)} />
        ) : null}

        <Section title={COPY.settings}>
          <SettingRow
            title={COPY.auto}
            detail={COPY.autoDetail}
            value={p.auto === true}
            disabled={p.auto === null}
            onChange={p.onAuto}
          />
          <View style={styles.ruled} />
          <SettingRow
            title={COPY.simple}
            detail={COPY.simpleDetail}
            value={false}
            onChange={(on) => on && p.onSimpleMode()}
          />
        </Section>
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
  said: { color: color.ink, fontWeight: '600', lineHeight: 24 },
  section: { gap: space[3] },
  heading: { color: color.ink, fontWeight: '700' },
  card: {
    backgroundColor: color.surface,
    borderRadius: radius.md,
    padding: space[4],
    gap: space[3],
  },
  lead: { color: color.ink, fontWeight: '600', lineHeight: 24, fontVariant: ['tabular-nums'] },
  secondary: { color: color.ink2, lineHeight: 21, flexShrink: 1 },
  bar: {
    height: 12,
    borderRadius: 6,
    backgroundColor: color.track,
    overflow: 'hidden',
    flexDirection: 'row',
    gap: 2,
  },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space[4], rowGap: space[1] },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  swatch: { width: 10, height: 10, borderRadius: 5 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: target },
  ruled: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.lineStrong,
    paddingTop: space[3],
  },
  rowTitle: { flex: 1, color: color.ink, fontWeight: '600', lineHeight: 24 },
  rowValue: { color: color.ink2, lineHeight: 21, textAlign: 'right', flexShrink: 1 },
  attention: { color: color.attentionInk, fontWeight: '600' },
  device: { gap: space[2] },
  deviceWords: { flex: 1, gap: 2 },
  thisOne: { color: color.safeInk, fontWeight: '600' },
  deviceActions: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  small: {
    minHeight: target,
    minWidth: target,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.lineStrong,
    justifyContent: 'center',
    paddingHorizontal: space[5],
    paddingVertical: space[2],
    backgroundColor: color.surface,
  },
  smallPressed: { backgroundColor: color.surfaceSunk },
  smallText: { color: color.ink, fontWeight: '600', textAlign: 'center' },
  off: { opacity: 0.55 },
  pairing: { alignItems: 'center', gap: space[3] },
  code: {
    color: color.ink,
    fontWeight: '700',
    letterSpacing: 2,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  setting: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: target },
});
