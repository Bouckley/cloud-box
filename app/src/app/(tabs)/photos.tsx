import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useAlbumPicker } from '@/albums/useAlbumPicker';
import { phoneRemoveDeps } from '@/backup/removeDeps';
import { useDelete } from '@/backup/useDelete';
import { useBackup } from '@/backup/useBackup';
import { useSessionSave } from '@/export/useSave';
import { useLibrary } from '@/library';
import { PhotosView } from '@/screens/photos/Photos';
import { useSession } from '@/session';
import { useSessionUpload } from '@/upload/useUpload';

export default function Photos() {
  const router = useRouter();
  const { banner, refreshStatus, unlocked } = useSession();
  const lib = useLibrary();
  const backup = useBackup();
  const [refreshing, setRefreshing] = useState(false);
  const save = useSessionSave(lib?.library);
  const upload = useSessionUpload();
  const picker = useAlbumPicker(lib?.library, lib?.thumbs ?? NO_THUMBS);
  const del = useDelete(() =>
    lib ? phoneRemoveDeps(lib.library, unlocked) : Promise.reject(new Error('locked')),
  );
  const [last, setLast] = useState<'album' | 'save' | 'delete' | 'upload'>('album');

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
        onUpload={() => {
          setLast('upload');
          upload.start();
        }}
        uploading={upload.busy}
        progress={upload.progress}
        onAddToAlbum={(items) => {
          setLast('album');
          picker.start(items);
        }}
        onSave={(items) => {
          setLast('save');
          save.start(items);
        }}
        onDelete={(items) => {
          setLast('delete');
          void del.start(items);
        }}
        said={
          last === 'album'
            ? picker.said
            : last === 'delete'
              ? del.said
              : last === 'upload'
                ? upload.said
                : save.said
        }
        refreshing={refreshing}
      />
      {save.sheet}
      {picker.sheet}
      {del.sheet}
    </>
  );
}

const NO_THUMBS = { get: async () => null, peek: () => undefined, size: () => 0 };
