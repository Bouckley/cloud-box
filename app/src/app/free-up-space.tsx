import { Redirect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { deletePhoneAssets, listAssets } from '@/backup/assets';
import { freeUp, planFreeUp, type FreeUpDeps, type FreeUpPlan } from '@/backup/freeUpSpace';
import { BackupIndex } from '@/backup/index';
import { setSharedLibrary, sharedLibrary } from '@/backup/sharedLibrary';
import { backupPresentNow, useLibrary } from '@/library';
import { FreeUpSpaceView } from '@/screens/FreeUpSpace';
import { useSession } from '@/session';

export default function FreeUpSpace() {
  const router = useRouter();
  const lib = useLibrary();
  const { unlocked } = useSession();
  const library = lib?.library;
  // Undefined until the stored answer has been read.
  const [shared, setShared] = useState<boolean | null | undefined>(undefined);
  const last = useRef<FreeUpPlan>({ assetIds: [], count: 0 });

  useEffect(() => {
    void sharedLibrary()
      .then(setShared)
      .catch(() => setShared(null));
  }, []);

  const deps = useCallback(
    async (): Promise<FreeUpDeps> => ({
      library: library!,
      index: await BackupIndex.open(),
      assets: listAssets,
      deleteAssets: deletePhoneAssets,
      sharedLibrary: await sharedLibrary(),
      backupPresent: async () => (unlocked ? backupPresentNow(unlocked) : false),
    }),
    [library, unlocked],
  );

  const plan = useCallback(async () => {
    last.current = await planFreeUp(new Date(), await deps());
    return last.current;
  }, [deps]);

  const remove = useCallback(async () => freeUp(last.current, new Date(), await deps()), [deps]);

  if (!lib) return <Redirect href="/" />;
  if (shared === undefined) return null;
  return (
    <FreeUpSpaceView
      plan={plan}
      remove={remove}
      sharedLibrary={shared}
      onAnswerShared={setSharedLibrary}
      onClose={() => router.back()}
    />
  );
}
