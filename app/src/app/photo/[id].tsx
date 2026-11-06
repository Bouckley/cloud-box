import { photoItems } from '@cloudbox/core';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo } from 'react';
import { backupOk, useLibrary } from '@/library';
import { Viewer } from '@/screens/photos/Viewer';
import { useSession } from '@/session';

export default function Photo() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { banner } = useSession();
  const lib = useLibrary();
  const items = useMemo(() => (lib?.snapshot ? photoItems(lib.snapshot) : []), [lib?.snapshot]);
  if (!lib) return <Redirect href="/" />;
  if (!items.some((i) => i.id === id)) return null;
  return (
    <Viewer
      items={items}
      startId={id}
      backupOk={backupOk(banner)}
      previews={lib.previews}
      thumbs={lib.thumbs}
      onFavourite={(item, on) => void lib.library.setFavourite(item.id, on).catch(() => {})}
      onClose={() => router.back()}
    />
  );
}
