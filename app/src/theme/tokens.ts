// Doc 12's design tokens for the phone, matching web/src/styles/tokens.css
// (the web app is the incumbent look). Light only, as on the web.

export const color = {
  ground: '#F4F4F1',
  surface: '#FFFFFF',
  surfaceSunk: '#F2F2EF',
  line: '#E4E4E0',
  lineStrong: '#D5D6D2',
  track: '#E2E2DE',
  ink: '#16181B',
  /** Secondary text: 5.9:1 on ground. */
  ink2: '#5C6066',
  ink3: '#4A4E54',
  /** The one green: only "safe" or the primary action. */
  safe: '#2E7D5B',
  safeStrong: '#1F5A41',
  safeTint: '#E6F1EB',
  safeInk: '#1F4A38',
  /** Secondary text on the safe tint. */
  safeInk2: '#3F5F51',
  attention: '#E0A33A',
  attentionTint: '#FBF0D9',
  attentionInk: '#3B2800',
  /** Secondary text on the attention tint. */
  attentionInk2: '#4A3200',
  attentionStrong: '#8A5A00',
  danger: '#B3261E',
  dangerTint: '#FBE9E7',
  focus: '#1F5A41',
  /** Storage bar parts (the web's usage colours). */
  usageVideos: '#7FB89B',
  usageOther: '#9A9D98',
} as const;

/** 4-based spacing, in points. */
export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 14: 56 } as const;

export const radius = { xs: 6, sm: 10, md: 14, lg: 18, pill: 999 } as const;

/** Every control is at least this tall and wide (WCAG 2.2 AA, doc 12). */
export const target = 48;

export type Mode = 'simple' | 'full';

/** Type sizes in points. Simple mode (doc 12) sets body at 20 instead of 17. */
export function type(mode: Mode) {
  const simple = mode === 'simple';
  return {
    xs: simple ? 15 : 13,
    sm: simple ? 17 : 15,
    body: simple ? 20 : 17,
    lg: simple ? 22 : 19,
    xl: simple ? 26 : 22,
  } as const;
}

export const tokens = { color, space, radius, target, type } as const;
