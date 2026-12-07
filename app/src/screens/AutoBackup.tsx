import { useRouter } from 'expo-router';
import { useState } from 'react';
import { setAutoBackup } from '../backup/autoBackup';
import { useSession } from '../session';
import { Button } from '../ui/Button';
import { Solo } from '../ui/Solo';

// Owner ruling (M3 Task 11): asked once after pairing; changed later on the
// Backup page. Words proposed at the Task 11 design review.
export const COPY = {
  title: 'Back up automatically?',
  lede: 'On your home Wi-Fi, mostly at night while charging. You can turn this off on the Backup page.',
  on: 'Turn on',
  off: 'Not now',
};

export function AutoBackupScreen() {
  const router = useRouter();
  const { backUpNow } = useSession();
  const [busy, setBusy] = useState(false);

  const choose = async (on: boolean) => {
    setBusy(true);
    try {
      await setAutoBackup(on);
      if (on) backUpNow();
    } finally {
      setBusy(false);
      router.replace('/photos');
    }
  };

  return (
    <Solo title={COPY.title} lede={COPY.lede} busy={busy}>
      <Button kind="primary" label={COPY.on} onPress={() => void choose(true)} />
      <Button label={COPY.off} onPress={() => void choose(false)} />
    </Solo>
  );
}
