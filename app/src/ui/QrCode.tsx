import QRCode from 'qrcode';
import { useMemo } from 'react';
import Svg, { Rect } from 'react-native-svg';
import { color } from '@/theme/tokens';

/** Blank modules round the code, as scanners expect. */
const QUIET = 4;

/** A QR code drawn as SVG squares (as the web draws it); dark runs on a row are one rect. */
export function QrCode({ text, size }: { text: string; size: number }) {
  const { modules, runs } = useMemo(() => {
    const m = QRCode.create(text, { errorCorrectionLevel: 'M' }).modules;
    const found: { x: number; y: number; w: number }[] = [];
    for (let y = 0; y < m.size; y++) {
      let start = -1;
      for (let x = 0; x <= m.size; x++) {
        const dark = x < m.size && m.get(y, x);
        if (dark && start < 0) start = x;
        if (!dark && start >= 0) {
          found.push({ x: start, y, w: x - start });
          start = -1;
        }
      }
    }
    return { modules: m.size, runs: found };
  }, [text]);
  const all = modules + QUIET * 2;
  return (
    <Svg
      width={size}
      height={size}
      viewBox={`0 0 ${all} ${all}`}
      accessible
      accessibilityRole="image"
      accessibilityLabel="QR code for the pairing code"
    >
      <Rect width={all} height={all} fill="#FFFFFF" />
      {runs.map((r) => (
        <Rect
          key={`${r.x},${r.y}`}
          x={r.x + QUIET}
          y={r.y + QUIET}
          width={r.w}
          height={1}
          fill={color.ink}
        />
      ))}
    </Svg>
  );
}
