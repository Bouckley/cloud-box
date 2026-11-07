import { useRouter } from 'expo-router';
import { HelperView } from '@/screens/Helper';
import { useSession } from '@/session';
import { useMode } from '@/settings';

export default function Helper() {
  const router = useRouter();
  const { unlocked } = useSession();
  const { mode, setMode } = useMode();
  if (!unlocked) return null;
  return (
    <HelperView
      mode={mode}
      checkPassword={(p) => unlocked.checkPassword(p)}
      onMode={setMode}
      onClose={() => router.back()}
    />
  );
}
