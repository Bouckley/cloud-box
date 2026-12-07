import * as MediaLibrary from 'expo-media-library';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Linking } from 'react-native';
import { Button } from '../ui/Button';
import { Notice } from '../ui/Notice';
import { Solo } from '../ui/Solo';

// M3 Copy table, "Photos access".
export const COPY = {
  title: 'Back up all your photos',
  lede: 'Choose Allow Full Access so no photo is missed.',
  continue: 'Continue',
  limited: 'Cloud Box can only see some of your photos.',
  settings: 'Open Settings',
};

/**
 * Straight after pairing: asks iOS for the whole photo library. With less
 * than full access it says so and offers Settings, but never blocks: what
 * it can see still gets backed up.
 */
export function PhotoAccessScreen() {
  const router = useRouter();
  const [limited, setLimited] = useState(false);
  const [busy, setBusy] = useState(false);

  const next = async () => {
    if (limited) {
      router.replace('/auto-backup');
      return;
    }
    setBusy(true);
    try {
      const p = await MediaLibrary.requestPermissionsAsync();
      if (p.granted && p.accessPrivileges === 'all') router.replace('/auto-backup');
      else setLimited(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Solo title={COPY.title} lede={COPY.lede} busy={busy}>
      {limited ? <Notice title={COPY.limited} /> : null}
      {limited ? (
        <Button label={COPY.settings} onPress={() => void Linking.openSettings()} />
      ) : null}
      <Button kind="primary" label={COPY.continue} busy={busy} onPress={() => void next()} />
    </Solo>
  );
}
