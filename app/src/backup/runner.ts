import { BoxError, ClientError, type Library, type MediaAdapter } from '@cloudbox/core';
// Types only: the runner runs under Vitest against a real box too, where
// Expo's native modules don't exist.
import type { OpenedAsset, PhoneAsset } from './assets';
import type { BackupIndex, Row } from './index';

export type BackupState = {
  /** Photos and videos to back up (all but those trashed from the phone). */
  total: number;
  done: number;
  /**
   * True once a pass has walked the phone's library. Until then total and
   * done are not a count of the phone's photos, so nothing may say they are
   * all backed up.
   */
  counted: boolean;
  waiting: 'wifi' | 'box' | null;
  running: boolean;
};

export type PassResult = {
  uploaded: number;
  skipped: number;
  failed: number;
  stoppedEarly: boolean;
};

/** How far through the picked files a pass is; `fraction` counts bytes too. */
export type PickedProgress = { done: number; total: number; fraction: number };

export type RunnerDeps = {
  library: Pick<Library, 'upload' | 'setFavourite' | 'roots' | 'restore'>;
  index: Pick<BackupIndex, 'get' | 'put' | 'counts'>;
  assets: () => AsyncIterable<PhoneAsset>;
  open: (a: PhoneAsset) => Promise<OpenedAsset>;
  media: MediaAdapter;
  onWifi: () => Promise<boolean>;
  boxAnswers: () => Promise<boolean>;
  /** The box revoked this phone: forget its keys and box. */
  forget: () => Promise<void>;
  now?: () => number;
};

type Job =
  | { kind: 'upload'; a: PhoneAsset }
  | { kind: 'favourite'; a: PhoneAsset; row: Row }
  | { kind: 'picked'; f: OpenedAsset };

export type RunOptions = {
  deadline?: number;
  signal?: AbortSignal;
  /**
   * Files the person picked in the iOS photo picker: upload only these
   * (not the library), and clean each up when the pass ends.
   */
  files?: OpenedAsset[];
  /** With `files`: progress through them, from 0 to 1, never backwards. */
  onProgress?: (p: PickedProgress) => void;
};

const isAbort = (e: unknown) => e instanceof Error && e.name === 'AbortError';

/** A short code for the index, never a message (which could name a photo). */
function errorCode(e: unknown): string {
  if (e instanceof ClientError) return e.code;
  if (e instanceof BoxError) return `box_${e.status}`;
  return 'read_failed';
}

function pendingRow(a: PhoneAsset): Row {
  return {
    assetId: a.id,
    modifiedAt: a.modificationTime,
    dedupeHash: null,
    itemId: null,
    state: 'pending',
    favourite: a.isFavorite,
    shared: null,
    lastError: null,
  };
}

/**
 * Backs up the phone's library into the box's Photos, one file at a time:
 * only on Wi-Fi and only when the box answers. A pass stops between files
 * at its deadline or when aborted; the next pass picks up where it left
 * off (core's dedupe lookup skips what the box already has).
 */
export class BackupRunner {
  #d: RunnerDeps;
  #state: BackupState = { total: 0, done: 0, counted: false, waiting: null, running: false };
  #listeners = new Set<() => void>();
  #pass: Promise<PassResult> | null = null;
  #kind: 'all' | 'picked' | null = null;

  constructor(d: RunnerDeps) {
    this.#d = d;
  }

  state(): BackupState {
    return this.#state;
  }

  subscribe(fn: () => void): () => void {
    this.#listeners.add(fn);
    return () => this.#listeners.delete(fn);
  }

  /**
   * Runs a pass. While a full pass runs, another full one shares it; chosen
   * photos, or a full pass asked for during a chosen one, wait their turn.
   */
  run(o: RunOptions = {}): Promise<PassResult> {
    if (this.#pass) {
      if (!o.files && this.#kind === 'all') return this.#pass;
      return this.#pass.catch(() => undefined).then(() => this.run(o));
    }
    this.#kind = o.files ? 'picked' : 'all';
    this.#pass = this.#run(o).finally(() => {
      this.#pass = null;
      this.#kind = null;
      this.#set({ running: false });
    });
    return this.#pass;
  }

  #set(s: Partial<BackupState>) {
    this.#state = { ...this.#state, ...s };
    for (const fn of this.#listeners) fn();
  }

  async #refresh() {
    const c = await this.#d.index.counts();
    this.#set({ total: c.total, done: c.uploaded });
  }

  async #run(o: RunOptions): Promise<PassResult> {
    try {
      return await this.#work(o);
    } finally {
      // The picker's copies are deleted however the pass ended.
      for (const f of o.files ?? []) await f.cleanup().catch(() => {});
    }
  }

  async #work(o: RunOptions): Promise<PassResult> {
    const d = this.#d;
    const now = d.now ?? Date.now;
    const r: PassResult = { uploaded: 0, skipped: 0, failed: 0, stoppedEarly: false };
    this.#set({ running: true, waiting: null });

    if (!(await d.onWifi())) {
      this.#set({ waiting: 'wifi' });
      return { ...r, stoppedEarly: true };
    }
    if (!(await d.boxAnswers())) {
      this.#set({ waiting: 'box' });
      return { ...r, stoppedEarly: true };
    }

    // First note every photo, so the count is right from the start.
    const jobs: Job[] = (o.files ?? []).map((f) => ({ kind: 'picked' as const, f }));
    for await (const a of o.files ? [] : d.assets()) {
      const row = await d.index.get(a.id);
      if (row?.state === 'never') {
        r.skipped++;
      } else if (row?.state === 'uploaded' && row.modifiedAt === a.modificationTime) {
        r.skipped++;
        if (row.itemId && row.favourite !== a.isFavorite) jobs.push({ kind: 'favourite', a, row });
      } else {
        // New, or edited since its upload (a new item), or still waiting.
        if (row?.state !== 'pending' || row.modifiedAt !== a.modificationTime) {
          await d.index.put(pendingRow(a));
        }
        jobs.push({ kind: 'upload', a });
      }
    }
    await this.#refresh();
    if (!o.files) this.#set({ counted: true });

    // Progress through picked files: whole files done, plus the current
    // file's share of bytes sent.
    const total = o.files?.length ?? 0;
    let done = 0;
    let shown = 0;
    const tell = (part: number) => {
      if (!o.onProgress || total === 0) return;
      const fraction = Math.min(1, Math.max(shown, (done + part) / total));
      shown = fraction;
      o.onProgress({ done, total, fraction });
    };
    tell(0);

    const photos = d.library.roots().photos;
    for (const job of jobs) {
      if (o.signal?.aborted || (o.deadline !== undefined && now() >= o.deadline)) {
        r.stoppedEarly = true;
        break;
      }
      try {
        if (job.kind === 'picked') {
          const up = await d.library.upload(job.f.file, photos, d.media, {
            ...(job.f.live ? { live: job.f.live } : {}),
            ...(o.signal ? { signal: o.signal } : {}),
            onProgress: (sent, all) => tell(all > 0 ? Math.min(1, sent / all) : 0),
          });
          if (up.kind === 'duplicate') {
            // Picked again while in the box's Trash: bring it back, as asked.
            if (up.trashed) await d.library.restore([up.itemId]);
            r.skipped++;
          } else {
            r.uploaded++;
          }
          done++;
          tell(0);
          continue;
        }
        const { a } = job;
        if (job.kind === 'favourite') {
          await d.library.setFavourite(job.row.itemId!, a.isFavorite);
          await d.index.put({ ...job.row, favourite: a.isFavorite });
          continue;
        }
        const opened = await d.open(a);
        try {
          const up = await d.library.upload(opened.file, photos, d.media, {
            favourite: a.isFavorite,
            ...(opened.live ? { live: opened.live } : {}),
            ...(o.signal ? { signal: o.signal } : {}),
          });
          await d.index.put({
            ...pendingRow(a),
            state: 'uploaded',
            itemId: up.itemId,
            // The box has the still but not the motion: not wholly backed up.
            lastError: up.kind === 'duplicate' && up.missingLive ? 'missing_live' : null,
          });
          r.uploaded++;
        } finally {
          await opened.cleanup();
        }
      } catch (e) {
        if (e instanceof ClientError && e.code === 'revoked') {
          await d.forget();
          throw e;
        }
        if (isAbort(e) || o.signal?.aborted) {
          r.stoppedEarly = true;
          break;
        }
        if (e instanceof ClientError && e.code === 'box_unreachable') {
          // Not the photo's fault: wait for the box, record nothing.
          this.#set({ waiting: 'box' });
          r.stoppedEarly = true;
          break;
        }
        if (e instanceof ClientError && e.code === 'locked') {
          r.stoppedEarly = true;
          break;
        }
        r.failed++;
        if (job.kind === 'picked') {
          done++;
          tell(0);
        }
        if (job.kind === 'upload') {
          await d.index.put({ ...pendingRow(job.a), lastError: errorCode(e) });
        }
      }
      await this.#refresh();
    }
    await this.#refresh();
    return r;
  }
}
