import { createContext, useContext } from 'react';
import { type, type Mode } from './tokens';

export type ModeValue = { mode: Mode; setMode: (m: Mode) => Promise<void> };

/** Full or simple mode for every screen (settings.tsx provides it). Full by default. */
export const ModeContext = createContext<ModeValue>({ mode: 'full', setMode: async () => {} });

/** The type scale for the phone's mode: body 17 pt, or 20 pt in simple mode. */
export function useType() {
  return type(useContext(ModeContext).mode);
}
