import type { ReactNode } from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { color } from '@/theme/tokens';

type IconProps = { size?: number; stroke?: string };

/**
 * The web's line icons (web/src/app/icons.tsx): 24 grid, 2 px stroke, round
 * joins. Always beside words, so hidden from screen readers.
 */
function Icon({ size = 20, stroke = color.ink, children }: IconProps & { children: ReactNode }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={stroke}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {children}
    </Svg>
  );
}

export const WarningIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M12 3l10 18H2z" />
    <Path d="M12 10v5" />
    <Path d="M12 18h.01" />
  </Icon>
);

/** A drive on the box (Copies). */
export const DriveIcon = (p: IconProps) => (
  <Icon {...p}>
    <Rect x="3" y="6" width="18" height="12" rx="2" />
    <Path d="M7 12h6" />
  </Icon>
);

/** The product mark. */
export const BoxIcon = (p: IconProps) => (
  <Icon {...p}>
    <Rect x="4" y="4" width="16" height="16" rx="3" />
    <Path d="M4 14h16" />
    <Path d="M8 17h2" />
  </Icon>
);

const SHIELD = 'M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z';

/** Safe: a shield with a tick. */
export const ShieldCheckIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d={SHIELD} />
    <Path d="M8.5 12l2.5 2.5 4.5-5" />
  </Icon>
);

/** Checking: a shield with a clock hand. */
export const ShieldClockIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d={SHIELD} />
    <Path d="M12 8.5V12l2.5 1.5" />
  </Icon>
);

/** Copying to the backup drive: a shield with arrows going round. */
export const ShieldSyncIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d={SHIELD} />
    <Path d="M9 11.5a3 3 0 0 1 5.2-1.6L15 11" />
    <Path d="M15 8.5V11h-2.5" />
    <Path d="M15 13a3 3 0 0 1-5.2 1.6L9 14" />
    <Path d="M9 16.5V14h2.5" />
  </Icon>
);

/** The box doesn't answer: Wi-Fi struck through. */
export const NoSignalIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M2 8.8a15 15 0 0 1 4.2-2.6" />
    <Path d="M10.7 5.1A15 15 0 0 1 22 8.8" />
    <Path d="M5 12.5a10 10 0 0 1 3.3-2" />
    <Path d="M15.4 10.6A10 10 0 0 1 19 12.5" />
    <Path d="M8.5 16.1a5 5 0 0 1 7 0" />
    <Path d="M12 20h.01" />
    <Path d="M3 3l18 18" />
  </Icon>
);

/** A video tile's mark: a filled triangle. */
export const PlayIcon = ({ size = 16, stroke = '#FFFFFF' }: IconProps) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    accessibilityElementsHidden
    importantForAccessibility="no-hide-descendants"
  >
    <Path d="M7 4.5v15l12-7.5z" fill={stroke} />
  </Svg>
);

/** Favourite: a heart, filled when on. */
export const HeartIcon = ({
  size = 24,
  stroke = color.ink,
  filled = false,
}: IconProps & { filled?: boolean }) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill={filled ? stroke : 'none'}
    stroke={stroke}
    strokeWidth={2}
    strokeLinejoin="round"
    accessibilityElementsHidden
    importantForAccessibility="no-hide-descendants"
  >
    <Path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
  </Svg>
);

/** Close: a cross. */
export const CloseIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M6 6l12 12" />
    <Path d="M18 6L6 18" />
  </Icon>
);

export const TrashIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M4 7h16" />
    <Path d="M10 11v6M14 11v6" />
    <Path d="M6 7l1 12a2 2 0 002 2h6a2 2 0 002-2l1-12" />
    <Path d="M9 7V4h6v3" />
  </Icon>
);

export const RestoreIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M4 12a8 8 0 108-8 8 8 0 00-6 2.7L4 9" />
    <Path d="M4 4v5h5" />
  </Icon>
);

export const ChevronLeftIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M15 5l-7 7 7 7" />
  </Icon>
);

export const CheckIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M5 12.5l4.5 4.5L19 7.5" />
  </Icon>
);

/** Save to a drive: an arrow down into a tray. */
export const SaveIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M12 4v11" />
    <Path d="M7.5 10.5L12 15l4.5-4.5" />
    <Path d="M4 15v3a2 2 0 002 2h12a2 2 0 002-2v-3" />
  </Icon>
);

export const PhotosIcon = (p: IconProps) => (
  <Icon {...p}>
    <Rect x="3" y="4" width="18" height="16" rx="3" />
    <Circle cx="9" cy="10" r="2" />
    <Path d="M21 16l-5-5-9 9" />
  </Icon>
);

export const AlbumsIcon = (p: IconProps) => (
  <Icon {...p}>
    <Rect x="4" y="8" width="16" height="12" rx="2" />
    <Path d="M7 5h10" />
  </Icon>
);

export const VideoIcon = (p: IconProps) => (
  <Icon {...p}>
    <Rect x="3" y="6" width="13" height="12" rx="2" />
    <Path d="M16 10l5-3v10l-5-3" />
  </Icon>
);

export const ChevronRightIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M9 5l7 7-7 7" />
  </Icon>
);
