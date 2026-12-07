import type { Place } from '@cloudbox/core';
import { reverseGeocodeAsync } from 'expo-location';
import { useEffect, useState } from 'react';

type Address = {
  city?: string | null;
  subregion?: string | null;
  region?: string | null;
  country?: string | null;
};

/** "Brighton, United Kingdom": the town (else the area or region) and the country. */
export function placeText(a: Address): string | null {
  const town = a.city || a.subregion || a.region || null;
  const parts = [town, a.country || null].filter((p): p is string => !!p);
  return parts.length ? parts.join(', ') : null;
}

// Names already looked up, in memory only: a place name is decrypted data,
// so it is never written to disk (scope ruling S4). About 100 m apart is the
// same place.
const names = new Map<string, string | null>();
const key = (p: Place) => `${p.lat.toFixed(3)},${p.lon.toFixed(3)}`;

// Apple's geocoder throttles an app that asks too fast: one at a time, and
// one that hangs gives up so the rest still run.
let queue: Promise<unknown> = Promise.resolve();
const GIVE_UP_MS = 10_000;
const KEEP = 500;

function remember(k: string, name: string | null) {
  names.set(k, name);
  if (names.size > KEEP) names.delete(names.keys().next().value!);
}

function withTimeout<T>(p: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), GIVE_UP_MS);
  });
  return Promise.race([p, late]).finally(() => clearTimeout(timer));
}

/**
 * The place's town and country, from Apple's geocoder (the photo's
 * coordinates go to Apple; the owner agreed, ADR 0016). Null when Apple
 * can't name it, or the lookup fails (tried again next time).
 */
export function placeName(p: Place, wanted: () => boolean = () => true): Promise<string | null> {
  const k = key(p);
  if (names.has(k)) return Promise.resolve(names.get(k) ?? null);
  const next = queue.then(async () => {
    if (names.has(k)) return names.get(k) ?? null;
    // Swiped past while waiting its turn: don't spend Apple's allowance on it.
    if (!wanted()) return null;
    try {
      const [first] = await withTimeout(reverseGeocodeAsync({ latitude: p.lat, longitude: p.lon }));
      const name = first ? placeText(first) : null;
      remember(k, name);
      return name;
    } catch {
      return null;
    }
  });
  queue = next.catch(() => {});
  return next;
}

/** For tests: forget every name. */
export function resetPlaceNames() {
  names.clear();
  queue = Promise.resolve();
}

/** The place's name once looked up; null while looking, or with no place. */
export function usePlaceName(p: Place | undefined): string | null {
  const [name, setName] = useState<string | null>(null);
  const lat = p?.lat;
  const lon = p?.lon;
  useEffect(() => {
    setName(null);
    if (lat === undefined || lon === undefined) return;
    let live = true;
    void placeName({ lat, lon }, () => live).then((n) => {
      if (live) setName(n);
    });
    return () => {
      live = false;
    };
  }, [lat, lon]);
  return name;
}
