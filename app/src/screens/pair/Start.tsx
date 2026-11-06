import { useRouter } from 'expo-router';
import { Button } from '../../ui/Button';
import { Notice } from '../../ui/Notice';
import { Solo } from '../../ui/Solo';

// M3 Copy table, "Pair, start" and "Revoked".
export const COPY = {
  title: 'Connect to your box',
  lede: 'On your computer, open Cloud Box and go to Box › Add a device.',
  scan: 'Scan the code',
  revoked: 'This iPhone was removed from your box.',
  revokedNext: 'Connect it again from Box › Add a device on your computer.',
};

/** The first screen of an unpaired phone: where to find the code, and Scan. */
export function StartScreen({ revoked }: { revoked: boolean }) {
  const router = useRouter();
  return (
    <Solo title={COPY.title} lede={COPY.lede}>
      {revoked ? <Notice title={COPY.revoked}>{COPY.revokedNext}</Notice> : null}
      <Button kind="primary" label={COPY.scan} onPress={() => router.push('/pair/scan')} />
    </Solo>
  );
}
