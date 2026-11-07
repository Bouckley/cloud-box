import type { TrashView } from '@cloudbox/core';
import { Redirect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useLibrary } from '@/library';
import { TrashList } from '@/screens/Trash';

export default function Trash() {
  const router = useRouter();
  const lib = useLibrary();
  const library = lib?.library;
  const [items, setItems] = useState<TrashView[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    if (!library) return;
    setFailed(false);
    try {
      setItems(await library.trashList());
    } catch {
      setFailed(true);
    }
  }, [library]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!lib) return <Redirect href="/" />;
  return (
    <TrashList
      items={items}
      thumbs={lib.thumbs}
      onRestore={async (itemId) => {
        await lib.library.restore([itemId]);
        await load();
      }}
      onDeleteForever={async (ids) => {
        await lib.library.deleteForever(ids);
        await load();
      }}
      onClose={() => router.back()}
      loadFailed={failed && items === null}
      onRetry={() => void load()}
    />
  );
}
