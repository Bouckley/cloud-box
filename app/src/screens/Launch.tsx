import { Redirect } from 'expo-router';
import { useSession } from '../session';
import { Button } from '../ui/Button';
import { Solo } from '../ui/Solo';

/**
 * Where an opened app goes: pairing when the phone isn't paired (or was
 * revoked), Photos when the remembered keys open, and a plain Try again when
 * the box doesn't answer or something else failed. Nothing shows while it checks: the splash covers it.
 */
export function LaunchScreen() {
  const { state, retry } = useSession();
  switch (state) {
    case 'loading':
      return null;
    case 'unpaired':
    case 'revoked':
      return <Redirect href="/pair" />;
    case 'ready':
      return <Redirect href="/photos" />;
    case 'unreachable':
      return (
        // The Copy table's unreachable line, as heading and lede.
        <Solo title="Can't reach your box" lede="Make sure this iPhone is on your home Wi-Fi.">
          <Button kind="primary" label="Try again" onPress={retry} />
        </Solo>
      );
    case 'problem':
      return (
        // The Copy table's general line, as heading and action.
        <Solo title="Something went wrong">
          <Button kind="primary" label="Try again" onPress={retry} />
        </Solo>
      );
  }
}
