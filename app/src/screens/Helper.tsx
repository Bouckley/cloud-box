import { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { color, radius, space, target, type Mode } from '@/theme/tokens';
import { useType } from '@/theme/mode';
import { Button } from '../ui/Button';
import { Field, FieldError } from '../ui/Field';
import { Page } from '../ui/Page';

// M3 Copy table, "Helper settings"; the field, Continue and the box-down
// line are the phone's (Task 14).
export const COPY = {
  title: 'Helper settings',
  gate: 'Type the box password to continue.',
  field: 'Box password',
  go: 'Continue',
  checking: 'Checking…',
  wrong: "That password isn't right.",
  down: "Couldn't check it with your box. Try again.",
  simple: 'Simple mode',
  simpleDetail: 'Photos and Albums only, with larger text.',
};

/**
 * Helper settings: settings a helper sets up for someone, behind the box
 * password so a tap by mistake can't change them. The password is checked
 * on this phone against the box's wrapped key; it is never stored.
 */
export function HelperView({
  mode,
  checkPassword,
  onMode,
  onClose,
}: {
  mode: Mode;
  checkPassword: (p: string) => Promise<boolean>;
  onMode: (m: Mode) => Promise<void>;
  onClose: () => void;
}) {
  const t = useType();
  const [password, setPassword] = useState('');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const check = async () => {
    setBusy(true);
    setError(null);
    try {
      if (await checkPassword(password)) {
        setPassword('');
        setOpen(true);
      } else setError(COPY.wrong);
    } catch {
      setError(COPY.down);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page title={COPY.title} onClose={onClose} busy={busy}>
      {!open ? (
        <>
          <Text style={[styles.lede, { fontSize: t.body }]}>{COPY.gate}</Text>
          <Field
            label={COPY.field}
            value={password}
            secureTextEntry
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="go"
            onSubmitEditing={() => void check()}
            onChangeText={(v) => {
              setPassword(v);
              setError(null);
            }}
          />
          {error ? <FieldError>{error}</FieldError> : null}
          <Button
            kind="primary"
            label={COPY.go}
            busy={busy}
            busyLabel={COPY.checking}
            disabled={!password}
            onPress={() => void check()}
          />
        </>
      ) : (
        <View style={styles.card}>
          <View style={styles.row}>
            <View style={styles.words}>
              <Text style={[styles.title, { fontSize: t.body }]}>{COPY.simple}</Text>
              <Text style={[styles.detail, { fontSize: t.sm }]}>{COPY.simpleDetail}</Text>
            </View>
            <Switch
              accessibilityLabel={COPY.simple}
              accessibilityHint={COPY.simpleDetail}
              value={mode === 'simple'}
              onValueChange={(on) => void onMode(on ? 'simple' : 'full')}
              trackColor={{ true: color.safe, false: color.track }}
            />
          </View>
        </View>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  lede: { color: color.ink2, lineHeight: 24 },
  card: { backgroundColor: color.surface, borderRadius: radius.md, padding: space[4] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: target },
  words: { flex: 1, gap: 2 },
  title: { color: color.ink, fontWeight: '600', lineHeight: 24 },
  detail: { color: color.ink2, lineHeight: 21 },
});
