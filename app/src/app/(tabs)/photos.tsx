import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useBackup } from '@/backup/useBackup';
import { useLibrary } from '@/library';
import { PhotosView } from '@/screens/photos/Photos';
import { useSession } from '@/session';

export default function Photos() {
  const router = useRouter();
  const { banner, refreshStatus } = useSession();
  const lib = useLibrary();
  const backup = useBackup();
  const [refreshing, setRefreshing] = useState(false);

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
    <PhotosView
      snapshot={lib.snapshot}
      banner={banner}
      backup={backup}
      thumbs={lib.thumbs}
      now={new Date()}
      onOpen={(id) => router.push({ pathname: '/photo/[id]', params: { id } })}
      onRefresh={() => void onRefresh()}
      onTrash={() => router.push('/trash')}
      onBackup={() => router.push('/backup')}
      refreshing={refreshing}
    />
  );
}
