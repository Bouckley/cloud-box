import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { autoBackup, setAutoBackup } from '@/backup/autoBackup';
import { useBackup } from '@/backup/useBackup';
import { BackupView } from '@/screens/Backup';
import { useSession } from '@/session';

export default function Backup() {
  const router = useRouter();
  const { backUpNow } = useSession();
  const state = useBackup();
  const [auto, setAuto] = useState<boolean | null>(null);

  useEffect(() => {
    void autoBackup()
      .then(setAuto)
      .catch(() => setAuto(false));
  }, []);

  return (
    <BackupView
      state={state}
      auto={auto}
      onAuto={(on) => {
        setAuto(on);
        void setAutoBackup(on)
          .then(() => {
            if (on) backUpNow();
          })
          .catch(() => setAuto(!on));
      }}
      onFreeUp={() => router.push('/free-up-space')}
      onUpload={() => router.push('/upload')}
      onBackUpNow={backUpNow}
      onClose={() => router.back()}
    />
  );
}
