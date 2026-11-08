import { useEventListener } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { StyleSheet } from 'react-native';

/**
 * Plays a Live Photo's motion once, over its still, with its sound (as
 * Photos does). `onEnd` when it finishes.
 */
export function LivePlayer({ uri, onEnd }: { uri: string; onEnd: () => void }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
    p.play();
  });
  useEventListener(player, 'playToEnd', onEnd);
  // A clip that can't play ends too, so its file is deleted.
  useEventListener(player, 'statusChange', ({ status }) => {
    if (status === 'error') onEnd();
  });
  return (
    <VideoView
      player={player}
      style={StyleSheet.absoluteFill}
      contentFit="contain"
      nativeControls={false}
      accessible={false}
      pointerEvents="none"
    />
  );
}
