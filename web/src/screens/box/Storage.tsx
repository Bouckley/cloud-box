import { storageSegments, type StorageParts } from '@cloudbox/core';

export { storageParts, type StorageParts } from '@cloudbox/core';
import { useId } from 'react';
import { bytesText } from '../../app/format.ts';

/** Sets a width through the CSSOM (allowed by the CSP), never a style attribute. */
const widthOf = (pct: number) => (el: HTMLElement | null) => {
  el?.style.setProperty('width', `${pct}%`);
};

/**
 * The main drive: `{used} of {size} used`, a bar split by kind, and its
 * legend. Space the library doesn't account for (the box's own files, blobs
 * not yet in the index) is `Other`, so the bar adds up to what is used.
 */
export function Storage({
  drive,
  parts,
}: {
  drive: { sizeBytes: number; freeBytes: number } | null;
  parts: StorageParts;
}) {
  const id = useId();
  const { used, segments, label } = drive
    ? storageSegments(drive, parts)
    : { used: 0, segments: [], label: '' };
  const pct = (n: number) => (drive && drive.sizeBytes > 0 ? (n / drive.sizeBytes) * 100 : 0);
  return (
    <section className="card box-section" aria-labelledby={`${id}-h`}>
      <div className="storage-head">
        <h2 id={`${id}-h`}>Storage</h2>
        {drive && (
          <p className="storage-head__used">
            <strong>{bytesText(used)}</strong> of {bytesText(drive.sizeBytes)} used
          </p>
        )}
      </div>
      {!drive ? (
        <p className="box-section__waiting">Checking your box…</p>
      ) : (
        <>
          <div className="usage" role="img" aria-label={label}>
            {/* An empty kind would still cost a gap: leave it out of the bar. */}
            {segments
              .filter((s) => s.bytes > 0)
              .map((s) => (
                <span
                  key={s.key}
                  className={`usage__part usage__part--${s.key}`}
                  ref={widthOf(pct(s.bytes))}
                />
              ))}
          </div>
          <ul className="usage-legend" aria-hidden="true">
            {segments.map((s) => (
              <li key={s.key}>
                <span className={`usage-legend__swatch usage__part--${s.key}`} />
                {s.label} {bytesText(s.bytes)}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
