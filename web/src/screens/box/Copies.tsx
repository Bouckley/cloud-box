import { backupRow, type CopyRow as Row, type Status } from '@cloudbox/core';

export { backupRow } from '@cloudbox/core';
import { useId } from 'react';
import { DriveIcon, WarningIcon } from '../../app/icons.tsx';

export function Copies({ status, now }: { status: Status | null; now: Date }) {
  const id = useId();
  const rows: Row[] | null = status
    ? [{ label: 'Main drive', value: 'Connected', tone: 'ok' }, backupRow(status, now)]
    : null;
  return (
    <section className="card box-section" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`}>Copies</h2>
      {!rows ? (
        <p className="box-section__waiting">Checking your box…</p>
      ) : (
        <ul className="copies">
          {rows.map((r, i) => (
            <li
              key={r.label}
              className={`copy copy--${r.tone}`}
              data-tone={r.tone}
              aria-labelledby={`${id}-${i}`}
            >
              {r.tone === 'attention' ? (
                <span className="copy__icon" role="img" aria-label="Needs attention">
                  <WarningIcon size={24} />
                </span>
              ) : (
                <span className="copy__icon">
                  <DriveIcon size={24} />
                </span>
              )}
              <span id={`${id}-${i}`} className="copy__label">
                {r.label}
              </span>
              <span className="copy__value">{r.value}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
