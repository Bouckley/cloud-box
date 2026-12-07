import { BoxError, ClientError, parsePairLink, type PairLink } from '@cloudbox/core';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { useSession } from '../../session';
import { Button } from '../../ui/Button';
import { Field, FieldError } from '../../ui/Field';
import { Solo } from '../../ui/Solo';

// M3 Copy table, "Pair, password".
export const COPY = {
  title: 'Type your box password',
  connect: 'Connect',
  connecting: 'Connecting…',
  wrong: "That password isn't right.",
  expired: 'This code has expired. Make a new one on your computer.',
  newer: 'This code is for a newer version of Cloud Box. Update the app.',
  unreachable: "Can't reach your box. Make sure this iPhone is on your home Wi-Fi.",
  // M3 Copy table, "Pair, more" (owner approved 2026-11-06).
  empty: 'Type your box password.',
  general: 'Something went wrong. Try again.',
  invalid: "That isn't a Cloud Box code. Scan the code under Box › Add a device.",
};

export function pairProblem(e: unknown): string {
  if (e instanceof ClientError) {
    switch (e.code) {
      case 'wrong_password':
        return COPY.wrong;
      case 'box_unreachable':
        return COPY.unreachable;
      case 'pair_link_newer':
        return COPY.newer;
      case 'pair_link_invalid':
        return COPY.invalid;
      default:
        return COPY.general;
    }
  }
  // The box answers a used, expired or unknown code with 401 (400 if malformed).
  if (e instanceof BoxError && (e.status === 400 || e.status === 401)) return COPY.expired;
  return COPY.general;
}

function read(link: string | undefined): { link: PairLink } | { problem: string } {
  try {
    return { link: parsePairLink(link ?? '') };
  } catch (e) {
    return { problem: pairProblem(e) };
  }
}

/**
 * After the code is scanned (or its link opened): the box password, typed
 * once. Pairing and the first unlock happen together; from then on the app
 * opens straight in.
 */
export function PasswordScreen({ link }: { link: string | undefined }) {
  const router = useRouter();
  const { pair } = useSession();
  const parsed = useMemo(() => read(link), [link]);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if ('problem' in parsed) {
    return (
      <Solo title={COPY.title}>
        <FieldError>{parsed.problem}</FieldError>
        <Button label="Back" onPress={() => router.replace('/pair')} />
      </Solo>
    );
  }

  const connect = async () => {
    if (!password) {
      setError(COPY.empty);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await pair(parsed.link, password);
      router.replace('/photo-access');
    } catch (e) {
      setError(pairProblem(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Solo title={COPY.title} busy={busy}>
      <Field
        testID="pair-password"
        label="Password"
        value={password}
        onChangeText={(v) => {
          setPassword(v);
          setError(null);
        }}
        error={error}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={() => void connect()}
        autoFocus
      />
      <Button
        kind="primary"
        label={COPY.connect}
        busyLabel={COPY.connecting}
        busy={busy}
        onPress={() => void connect()}
      />
    </Solo>
  );
}
