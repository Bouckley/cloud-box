import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { autoBackup, setAutoBackup } from '@/backup/autoBackup';
import { useBackup } from '@/backup/useBackup';
import { BackupView } from '@/screens/Backup';
import { useSession } from '@/session';
import { useSessionUpload } from '@/upload/useUpload';

export default function Backup() {
  const router = useRouter();
  const { backUpNow } = useSession();
  const state = useBackup();
  const upload = useSessionUpload();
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
      onUpload={upload.start}
      uploading={upload.busy}
      progress={upload.progress}
      said={upload.said}
      onBackUpNow={backUpNow}
      onClose={() => router.back()}
    />
  );
}
