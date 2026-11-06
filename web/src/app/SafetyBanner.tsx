import { bannerText, type BannerInput, type BannerText } from '@cloudbox/core';
import type { ReactElement } from 'react';
import { Link } from 'react-router';
import {
  ChevronIcon,
  NoSignalIcon,
  ShieldCheckIcon,
  ShieldClockIcon,
  ShieldSyncIcon,
  WarningIcon,
} from './icons.tsx';

export type { BannerInput } from '@cloudbox/core';

type Icon = (p: { size?: number }) => ReactElement;
type Model = Omit<BannerText, 'icon'> & { icon: Icon };

const ICONS: Record<BannerText['icon'], Icon> = {
  checking: ShieldClockIcon,
  unreachable: NoSignalIcon,
  warning: WarningIcon,
  copying: ShieldSyncIcon,
  safe: ShieldCheckIcon,
};

/** The banner's words (core's bannerText, M2 Copy table) with its icon. */
export function bannerModel(input: BannerInput, now: Date, photoCount?: number | null): Model {
  const t = bannerText(input, { now, photoCount });
  return { ...t, icon: ICONS[t.icon] };
}

export type SafetyBannerProps = {
  input: BannerInput;
  now: Date;
  /** On Photos: the count for "All {n} photos are safe". */
  photoCount?: number | null;
  /** The whole banner links to Box, except on Box itself. */
  linkToBox: boolean;
  /** On Box it is the screen's status card: the same states, larger. */
  large?: boolean | undefined;
};

export function SafetyBanner({ input, now, photoCount, linkToBox, large }: SafetyBannerProps) {
  const m = bannerModel(input, now, photoCount);
  const body = (
    <>
      <m.icon size={large ? 34 : m.tone === 'attention' ? 28 : 22} />
      <span className="banner__text">
        <span className="banner__title">{m.title}</span>
        {m.detail && <span className="banner__detail">{m.detail}</span>}
      </span>
      {linkToBox && <ChevronIcon size={20} className="banner__chevron" />}
    </>
  );
  const className = `banner banner--${m.tone}${large ? ' banner--large' : ''}`;
  // The live region wraps the banner so its words are announced when they
  // change; the link inside stays an ordinary link.
  return (
    <div role={m.role} aria-live={m.role === 'alert' ? 'assertive' : 'polite'} data-banner="">
      {linkToBox ? (
        <Link to="/box" className={className}>
          {body}
        </Link>
      ) : (
        <div className={className}>{body}</div>
      )}
    </div>
  );
}
