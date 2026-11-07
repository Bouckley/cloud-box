// Screen by screen (M3 Task 15): every control has a role and a name and
// is at least 48 pt (WCAG 2.2 AA, doc 12).
import { fireEvent, render, screen, type RenderResult } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { library } from '../../test/albums';
import { photo } from '../../test/photos';
import { BackupView } from '../screens/Backup';
import { FreeUpSpaceView } from '../screens/FreeUpSpace';
import { AlbumsView } from '../screens/albums/Albums';
import { AlbumView } from '../screens/albums/AlbumView';
import { PhotosView } from '../screens/photos/Photos';
import { ChoosePhotosView } from '../screens/upload/ChoosePhotos';
import { Viewer } from '../screens/photos/Viewer';
import type { Thumbs } from '../thumbs';
import { DeleteSheet } from './DeleteSheet';

type TestInstance = RenderResult['container'];

const thumbs: Thumbs = { get: async () => null, peek: () => undefined, size: () => 0 };
const NOW = new Date('2026-11-03T15:00:00Z');
const noop = () => {};
const later = async () => {};

const SCREENS: Record<string, () => ReactElement> = {
  Photos: () => (
    <PhotosView
      snapshot={library()}
      banner={{ kind: 'checking' }}
      backup={null}
      thumbs={thumbs}
      now={NOW}
      onOpen={noop}
      onRefresh={noop}
      onBackup={noop}
      onSave={noop}
      onAddToAlbum={noop}
      onDelete={noop}
      onUpload={noop}
      canSave={false}
      said=""
      refreshing={false}
    />
  ),
  Viewer: () => (
    <Viewer
      items={[photo('a', '2026-11-01T10:00:00Z', { state: 'replicated' })]}
      startId="a"
      backupOk
      previews={thumbs}
      thumbs={thumbs}
      onFavourite={noop}
      onDelete={noop}
      onSave={noop}
      canSave={false}
      onAlbum={noop}
      onClose={noop}
    />
  ),
  'Delete sheet': () => (
    <DeleteSheet
      count={1}
      reason={null}
      onRemove={later}
      onTrash={later}
      onAnswerShared={later}
      onClose={noop}
    />
  ),
  Albums: () => (
    <AlbumsView
      snapshot={library()}
      banner={{ kind: 'checking' }}
      now={NOW}
      thumbs={thumbs}
      onOpen={noop}
      onTrash={noop}
      onBackup={noop}
    />
  ),
  Album: () => (
    <AlbumView
      scope={{ kind: 'album', id: 'garden' }}
      snapshot={library()}
      thumbs={thumbs}
      now={NOW}
      onBack={noop}
      onOpen={noop}
      onAlbum={noop}
      onDelete={noop}
      onSave={noop}
      canSave={false}
      said=""
    />
  ),
  'Upload photos': () => (
    <ChoosePhotosView
      assets={[
        {
          id: 'A1',
          mediaType: 'photo' as const,
          creationTime: 0,
          modificationTime: 0,
          isFavorite: false,
          isLivePhoto: false,
          width: 4,
          height: 3,
          durationMs: null,
        },
      ]}
      onBox={new Set()}
      onUpload={async () => ({ uploaded: 0, skipped: 0, failed: 0, stoppedEarly: false })}
      onClose={noop}
    />
  ),
  Backup: () => (
    <BackupView
      state={{ total: 120, done: 40, waiting: null, running: false }}
      auto
      onAuto={noop}
      onFreeUp={noop}
      onBackUpNow={noop}
      onUpload={noop}
      onClose={noop}
    />
  ),
  'Free up space': () => (
    <FreeUpSpaceView
      plan={async () => ({ count: 12 })}
      remove={async () => ({ removed: 12, kept: 0 })}
      sharedLibrary={false}
      onAnswerShared={later}
      onClose={noop}
    />
  ),
};

/** Host views that act on a press: what Pressable and Switch render. */
function controls(root: TestInstance): TestInstance[] {
  return root.queryAll(
    (n: TestInstance) =>
      typeof n.type === 'string' &&
      // Hidden from VoiceOver on purpose (a sheet's scrim; Cancel closes it).
      !n.props.accessibilityElementsHidden &&
      (typeof n.props.onClick === 'function' ||
        typeof n.props.onResponderRelease === 'function' ||
        typeof n.props.onChange === 'function' ||
        n.type === 'RCTSwitch'),
  );
}

const named = (n: TestInstance) =>
  !!n.props.accessibilityLabel ||
  n.queryAll((c: TestInstance) => typeof c.props.children === 'string' && !!c.props.children.trim())
    .length > 0;

/** At least 48 pt high, or sized by the layout (grid tiles, stretched rows). */
function tallEnough(n: TestInstance) {
  if (n.type === 'RCTSwitch') return true; // UISwitch, with iOS's own 48 pt hit area
  const s = StyleSheet.flatten(n.props.style) ?? {};
  const h = (s.minHeight ?? s.height) as number | undefined;
  return (
    (typeof h === 'number' && h >= 48) ||
    s.flex === 1 ||
    !!s.aspectRatio ||
    s.position === 'absolute'
  );
}

describe('every screen', () => {
  it.each(Object.keys(SCREENS))('%s: every control has a role, a name and 48 pt', async (name) => {
    const { container } = await render(SCREENS[name]!());
    const found = controls(container);
    expect(found.length).toBeGreaterThan(0);
    for (const n of found) {
      const what = `${name}: ${n.props.accessibilityLabel ?? n.props.testID ?? n.type}`;
      expect({ what, role: n.props.accessibilityRole ?? n.props.role ?? null }).toEqual({
        what,
        role: expect.any(String),
      });
      expect({ what, named: named(n) }).toEqual({ what, named: true });
      expect({ what, tall: tallEnough(n) }).toEqual({ what, tall: true });
    }
  });

  it('the banner opens Backup', async () => {
    const onBackup = jest.fn();
    await render(
      <AlbumsView
        snapshot={library()}
        banner={{ kind: 'checking' }}
        now={NOW}
        thumbs={thumbs}
        onOpen={noop}
        onTrash={noop}
        onBackup={onBackup}
      />,
    );
    await fireEvent.press(screen.getByTestId('safety-banner'));
    expect(onBackup).toHaveBeenCalled();
  });
});
