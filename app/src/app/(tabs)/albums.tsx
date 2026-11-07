import { useRouter } from 'expo-router';
import { useLibrary } from '@/library';
import { AlbumsView } from '@/screens/albums/Albums';
import { useSession } from '@/session';

export default function Albums() {
  const router = useRouter();
  const { banner } = useSession();
  const lib = useLibrary();
  if (!lib) return null;
  return (
    <AlbumsView
      snapshot={lib.snapshot}
      banner={banner}
      now={new Date()}
      thumbs={lib.thumbs}
      onOpen={(scope) =>
        router.push({
          pathname: '/album/[id]',
          params: { id: scope.kind === 'album' ? scope.id : scope.kind },
        })
      }
      onTrash={() => router.push('/trash')}
      onBackup={() => router.push('/backup')}
    />
  );
}
