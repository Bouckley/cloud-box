import { Redirect, useLocalSearchParams } from 'expo-router';
import { StartScreen } from '@/screens/pair/Start';
import { linkFromParams } from '@/screens/pair/linkFromParams';
import { useSession } from '@/session';

// cloudbox://pair?… (the QR's link, or Maestro's openLink) lands here with
// its query as params: straight on to the password, as a scan would.
export default function Pair() {
  const link = linkFromParams(useLocalSearchParams());
  const { state } = useSession();
  if (link) return <Redirect href={{ pathname: '/pair/password', params: { link } }} />;
  return <StartScreen revoked={state === 'revoked'} />;
}
