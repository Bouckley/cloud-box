import type { ReactNode } from 'react';
import Svg, { Path, Rect } from 'react-native-svg';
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

/** The product mark. */
export const BoxIcon = (p: IconProps) => (
  <Icon {...p}>
    <Rect x="4" y="4" width="16" height="16" rx="3" />
    <Path d="M4 14h16" />
    <Path d="M8 17h2" />
  </Icon>
);
