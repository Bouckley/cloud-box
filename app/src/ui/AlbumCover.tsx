import type { ItemView } from '@cloudbox/core';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { color } from '@/theme/tokens';
import type { Thumbs } from '../thumbs';
import { AlbumsIcon } from './icons';
import { useThumb } from './useThumb';

/**
 * An album's face: its newest photo, or the album icon when it's empty
 * (DESIGN.md, Album Shelf). Decorative: the name beside it says which.
 */
export function AlbumCover({
  cover,
  thumbs,
  icon,
  style,
}: {
  cover: ItemView | null;
  thumbs: Thumbs;
  /** The album icon's size when there's no photo. */
  icon: number;
  style: StyleProp<ViewStyle>;
}) {
  const uri = useThumb(cover, thumbs);
  return (
    <View
      style={[styles.cover, style]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {uri ? (
        <Image
          accessibilityIgnoresInvertColors
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
        />
      ) : cover ? null : (
        <AlbumsIcon size={icon} stroke={color.ink2} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  cover: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.track,
  },
});
