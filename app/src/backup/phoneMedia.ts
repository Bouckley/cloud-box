import type { MediaAdapter, MediaInfo, SourceFile } from '@cloudbox/core';
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { getThumbnailAsync } from 'expo-video-thumbnails';
import type { PhoneSourceFile } from './assets';

export type { PhoneSourceFile } from './assets';

const THUMB = 320;
const PREVIEW = 2048;
const QUALITY = 0.85;
const FRAME_MS = 500;

type Image = { bytes: Uint8Array; mime: string };

/** Reads the bytes of a file we wrote, then deletes it: thumbnails stay in memory. */
async function take(uri: string): Promise<Uint8Array> {
  const f = new File(uri);
  try {
    return await f.bytes();
  } finally {
    if (f.exists) f.delete();
  }
}

// Longest side at most `longest`, never enlarged.
function fit(w: number, h: number, longest: number) {
  return w >= h ? { width: Math.min(w, longest) } : { height: Math.min(h, longest) };
}

async function jpeg(source: string, w: number, h: number, longest: number): Promise<Image> {
  const image = await ImageManipulator.manipulate(source)
    .resize(fit(w, h, longest))
    .renderAsync();
  const saved = await image.saveAsync({ compress: QUALITY, format: SaveFormat.JPEG });
  return { bytes: await take(saved.uri), mime: 'image/jpeg' };
}

async function twoSizes(source: string, w: number, h: number) {
  const thumb = await jpeg(source, w, h, THUMB);
  const preview = await jpeg(source, w, h, PREVIEW);
  return { thumb, preview };
}

const isPhone = (f: SourceFile): f is PhoneSourceFile => 'uri' in f && 'mediaType' in f;

/**
 * Dates, sizes and thumbnails, made on the phone: a 320 px thumbnail and a
 * 2048 px preview (longest side, JPEG 0.85); a video's come from its frame
 * at 0.5 s.
 */
export const phoneMedia: MediaAdapter = {
  async describe(f): Promise<MediaInfo> {
    if (!isPhone(f)) return { takenAt: null, width: null, height: null, durationMs: null };
    const base = {
      place: f.place ?? null,
      takenAt: f.takenAt === null ? null : new Date(f.takenAt),
      width: f.width,
      height: f.height,
      durationMs: f.durationMs,
    };
    if (f.mediaType === 'video') {
      const frame = await getThumbnailAsync(f.uri, { time: FRAME_MS, quality: QUALITY });
      try {
        return { ...base, ...(await twoSizes(frame.uri, frame.width, frame.height)) };
      } finally {
        const leftover = new File(frame.uri);
        if (leftover.exists) leftover.delete();
      }
    }
    let w = f.width;
    let h = f.height;
    if (!w || !h) {
      // The library didn't record a size: decode once to learn it.
      const full = await ImageManipulator.manipulate(f.uri).renderAsync();
      w = full.width;
      h = full.height;
    }
    return { ...base, width: w, height: h, ...(await twoSizes(f.uri, w, h)) };
  },
};
