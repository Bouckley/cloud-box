import { parseScope } from '@cloudbox/core';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { useAlbumPicker } from '@/albums/useAlbumPicker';
import { walkItems } from '@/albums/walk';
import { deletePhoneAssets, phoneAssetNow } from '@/backup/assets';
import { BackupIndex } from '@/backup/index';
import {
  moveToTrash,
  removability,
  removeFromPhone,
  type NotRemovable,
  type RemoveDeps,
} from '@/backup/removeFromPhone';
import { setSharedLibrary, sharedLibrary } from '@/backup/sharedLibrary';
import { useSessionSave } from '@/export/useSave';
import { backupOk, backupPresentNow, useLibrary } from '@/library';
import { Viewer } from '@/screens/photos/Viewer';
import { useSession } from '@/session';
import { DeleteSheet } from '@/ui/DeleteSheet';

type Sheet = { id: string; reason: NotRemovable | 'ask_shared' | null };

export default function Photo() {
  // `in`: where it was opened (an album, Favourites, Videos); Photos has none.
  const { id, in: within } = useLocalSearchParams<{ id: string; in?: string }>();
  const scope = useMemo(() => parseScope(within ?? null), [within]);
  const router = useRouter();
  const { banner, unlocked, boxDrive } = useSession();
  const lib = useLibrary();
  const opened = useRef<ReadonlySet<string> | null>(null);
  const items = useMemo(() => {
    if (!lib?.snapshot) return [];
    const walk = walkItems(lib.snapshot, scope, opened.current);
    opened.current = walk.ids;
    return walk.items;
  }, [lib?.snapshot, scope]);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const save = useSessionSave(lib?.library);
  const picker = useAlbumPicker(lib?.library, lib?.thumbs ?? NO_THUMBS);
  const [last, setLast] = useState<'album' | 'save'>('album');
  if (!lib) return <Redirect href="/" />;
  if (!items.some((i) => i.id === id)) return null;

  const deps = async (): Promise<RemoveDeps> => ({
    library: lib.library,
    index: await BackupIndex.open(),
    deleteAssets: deletePhoneAssets,
    sharedLibrary: await sharedLibrary(),
    backupPresent: async () => (unlocked ? backupPresentNow(unlocked) : false),
    phoneAsset: phoneAssetNow,
  });

  const openSheet = async (itemId: string) => {
    const { reason } = await removability([itemId], await deps());
    setSheet({ id: itemId, reason });
  };

  return (
    <>
      <Viewer
        items={items}
        startId={id}
        backupOk={backupOk(banner)}
        previews={lib.previews}
        thumbs={lib.thumbs}
        onFavourite={(item, on) => void lib.library.setFavourite(item.id, on).catch(() => {})}
        onDelete={(item) =>
          void openSheet(item.id).catch(() => setSheet({ id: item.id, reason: 'not_on_phone' }))
        }
        onSave={(item) => {
          setLast('save');
          save.start([item]);
        }}
        canSave={boxDrive !== null}
        onAlbum={(item) => {
          setLast('album');
          picker.start([item], scope.kind === 'album' ? scope.id : undefined);
        }}
        inAlbum={scope.kind === 'album'}
        said={last === 'album' ? picker.said : save.said}
        onClose={() => router.back()}
      />
      {save.sheet}
      {picker.sheet}
      {sheet ? (
        <DeleteSheet
          count={1}
          reason={sheet.reason}
          onRemove={async () => (await removeFromPhone([sheet.id], await deps())).reason}
          onTrash={async () => {
            await moveToTrash([sheet.id], await deps());
            router.back();
          }}
          onAnswerShared={setSharedLibrary}
          onClose={() => setSheet(null)}
        />
      ) : null}
    </>
  );
}

const NO_THUMBS = { get: async () => null, peek: () => undefined, size: () => 0 };
