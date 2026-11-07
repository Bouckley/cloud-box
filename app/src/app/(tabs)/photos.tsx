import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useAlbumPicker } from '@/albums/useAlbumPicker';
import { useBackup } from '@/backup/useBackup';
import { useSessionSave } from '@/export/useSave';
import { useLibrary } from '@/library';
import { PhotosView } from '@/screens/photos/Photos';
import { useSession } from '@/session';

export default function Photos() {
  const router = useRouter();
  const { banner, refreshStatus, boxDrive } = useSession();
  const lib = useLibrary();
  const backup = useBackup();
  const [refreshing, setRefreshing] = useState(false);
  const save = useSessionSave(lib?.library);
  const picker = useAlbumPicker(lib?.library, lib?.thumbs ?? NO_THUMBS);
  const [last, setLast] = useState<'album' | 'save'>('album');

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([lib?.library.sync(), refreshStatus()]);
    } catch {
      // The banner says when the box can't be reached.
    } finally {
      setRefreshing(false);
    }
  }, [lib?.library, refreshStatus]);

  if (!lib) return null;
  return (
    <>
      <PhotosView
        snapshot={lib.snapshot}
        banner={banner}
        backup={backup}
        thumbs={lib.thumbs}
        now={new Date()}
        onOpen={(id) => router.push({ pathname: '/photo/[id]', params: { id } })}
        onRefresh={() => void onRefresh()}
        onBackup={() => router.push('/backup')}
        onAddToAlbum={(items) => {
          setLast('album');
          picker.start(items);
        }}
        onSave={(items) => {
          setLast('save');
          save.start(items);
        }}
        canSave={boxDrive !== null}
        said={last === 'album' ? picker.said : save.said}
        refreshing={refreshing}
      />
      {save.sheet}
      {picker.sheet}
    </>
  );
}

const NO_THUMBS = { get: async () => null, peek: () => undefined, size: () => 0 };
