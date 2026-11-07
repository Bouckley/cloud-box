import { scopeParam, type Scope } from '@cloudbox/core';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useAlbumPicker } from '@/albums/useAlbumPicker';
import { phoneRemoveDeps } from '@/backup/removeDeps';
import { useDelete } from '@/backup/useDelete';
import { useSessionSave } from '@/export/useSave';
import { useLibrary } from '@/library';
import { AlbumView } from '@/screens/albums/AlbumView';
import { useSession } from '@/session';

/** `/album/<id>`, `/album/favourites` or `/album/videos` (album ids are random, never these words). */
export function albumScope(id: string): Scope {
  return id === 'favourites' || id === 'videos' ? { kind: id } : { kind: 'album', id };
}

export default function Album() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const scope = albumScope(id ?? '');
  const router = useRouter();
  const { boxDrive, unlocked } = useSession();
  const lib = useLibrary();
  const picker = useAlbumPicker(lib?.library, lib?.thumbs ?? NO_THUMBS);
  const save = useSessionSave(lib?.library);
  const del = useDelete(() =>
    lib ? phoneRemoveDeps(lib.library, unlocked) : Promise.reject(new Error('locked')),
  );
  const [last, setLast] = useState<'album' | 'save' | 'delete'>('album');
  if (!lib) return <Redirect href="/" />;
  const from = scope.kind === 'album' ? scope.id : undefined;
  return (
    <>
      <AlbumView
        scope={scope}
        snapshot={lib.snapshot}
        thumbs={lib.thumbs}
        now={new Date()}
        onBack={() => router.back()}
        onOpen={(photo) =>
          router.push({
            pathname: '/photo/[id]',
            params: { id: photo, in: scopeParam(scope) ?? undefined },
          })
        }
        onAlbum={(items) => {
          setLast('album');
          picker.start(items, from);
        }}
        onSave={(items) => {
          setLast('save');
          save.start(items);
        }}
        onDelete={(items) => {
          setLast('delete');
          void del.start(items);
        }}
        canSave={boxDrive !== null}
        said={last === 'album' ? picker.said : last === 'delete' ? del.said : save.said}
      />
      {picker.sheet}
      {del.sheet}
      {save.sheet}
    </>
  );
}

const NO_THUMBS = { get: async () => null, peek: () => undefined, size: () => 0 };
