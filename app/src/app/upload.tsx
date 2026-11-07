import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { listAssets, type PhoneAsset } from '@/backup/assets';
import { BackupIndex } from '@/backup/index';
import { ChoosePhotosView } from '@/screens/upload/ChoosePhotos';
import { useSession } from '@/session';

// Shown as the library is read, so a big library starts filling at once.
const SHOW_EVERY = 200;

/** Upload photos: choose photos from this iPhone and send them to the box now. */
export default function Upload() {
  const router = useRouter();
  const { uploadChosen, backup } = useSession();
  const [assets, setAssets] = useState<PhoneAsset[] | null>(null);
  const [onBox, setOnBox] = useState<ReadonlySet<string>>(new Set());

  const loadOnBox = useCallback(async () => {
    const rows = await (await BackupIndex.open()).all();
    setOnBox(new Set(rows.filter((r) => r.state === 'uploaded').map((r) => r.assetId)));
  }, []);

  useEffect(() => {
    let live = true;
    void loadOnBox().catch(() => {});
    void (async () => {
      const found: PhoneAsset[] = [];
      for await (const a of listAssets()) {
        if (!live) return;
        found.push(a);
        if (found.length % SHOW_EVERY === 0) setAssets([...found]);
      }
      if (live) setAssets(found);
    })().catch(() => live && setAssets([]));
    return () => {
      live = false;
    };
  }, [loadOnBox]);

  return (
    <ChoosePhotosView
      assets={assets}
      onBox={onBox}
      onUpload={async (ids) => {
        const r = await uploadChosen(ids);
        await loadOnBox().catch(() => {});
        return { ...r, waiting: backup?.state().waiting ?? null };
      }}
      onClose={() => router.back()}
    />
  );
}
