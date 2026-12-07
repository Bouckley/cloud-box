import { parseScope } from '@cloudbox/core';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAlbumPicker } from '@/albums/useAlbumPicker';
import { walkItems } from '@/albums/walk';
import { phoneRemoveDeps } from '@/backup/removeDeps';
import {
  moveToTrash,
  removability,
  removeFromPhone,
  type NotRemovable,
} from '@/backup/removeFromPhone';
import { setSharedLibrary } from '@/backup/sharedLibrary';
import { useSessionSave } from '@/export/useSave';
import { backupOk, useLibrary } from '@/library';
import { clearLiveTemp, openLiveClip } from '@/live/liveClip';
import { Viewer } from '@/screens/photos/Viewer';
import { useSession } from '@/session';
import { DeleteSheet } from '@/ui/DeleteSheet';

type Sheet = { id: string; reason: NotRemovable | 'ask_shared' | null };

export default function Photo() {
  // `in`: where it was opened (an album, Favourites, Videos); Photos has none.
  const { id, in: within } = useLocalSearchParams<{ id: string; in?: string }>();
  const scope = useMemo(() => parseScope(within ?? null), [within]);
  const router = useRouter();
  const { banner, unlocked } = useSession();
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
  const [savingId, setSavingId] = useState<string | undefined>();
  // Live Photo clips left by a viewer that closed mid-play (ADR 0016).
  useEffect(() => {
    clearLiveTemp();
    return clearLiveTemp;
  }, []);
  if (!lib) return <Redirect href="/" />;
  if (!items.some((i) => i.id === id)) return null;

  const deps = () => phoneRemoveDeps(lib.library, unlocked);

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
          setSavingId(item.id);
          save.start([item]);
        }}
        onAlbum={(item) => {
          setLast('album');
          picker.start([item], scope.kind === 'album' ? scope.id : undefined);
        }}
        inAlbum={scope.kind === 'album'}
        onLive={(item) => openLiveClip(item, lib.library)}
        // A Download shows on its button; words only when it didn't fully work.
        said={last === 'album' ? picker.said : save.phase === 'problem' ? save.said : ''}
        download={
          last === 'save' && (save.phase === 'saving' || save.phase === 'saved') ? save.phase : null
        }
        downloadId={savingId}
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
