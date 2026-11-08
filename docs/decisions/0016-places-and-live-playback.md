# ADR 0016: Where a photo was taken, and Live Photo playback

Date: 2026-11-07 · Status: Accepted. The owner asked for these on
2026-11-07, with the photo viewer changes: "Include location if possible
too", "you should store the coordinates but display the town name and
country", and "hold down in the photo viewer to watch it".

## Context

An item's encrypted metadata (ADR 0005) had a date but no place, so the
viewer could not say where a photo was taken. Live Photos keep their
motion as the `live` blob (ADR 0012), but nothing played it: the app had no
video player.

## Decision

**Places**
- Item metadata gains an optional `place: {"lat","lon"}` (WGS 84 degrees).
  It is left out when unknown, so records written before it are unchanged
  and still read. Like every metadata field it is inside the AEAD
  ciphertext; the box never sees it. A malformed or out-of-range place, or
  exactly 0,0 (what some cameras write for "no fix"), is dropped on read
  and never written; the rest of the photo is kept.
- Where it comes from, on the device: automatic backup asks Photos
  (`Asset.getLocation()`); the photo picker asks Photos when the app may
  read the asset, else the camera's EXIF GPS; the web reads EXIF GPS
  (`exifr`). No location permission: these are the photo's own
  coordinates, not the phone's.
- The viewer shows the town (else area or region) and country, e.g.
  "Brighton, United Kingdom", beside the time. Apple's geocoder
  (`expo-location` `reverseGeocodeAsync`) names it, so **the coordinates of
  the photo on screen go to Apple**. The owner chose this over showing raw
  coordinates. Lookups run one at a time, only for the photo on screen,
  and names are kept in memory only (S4), about 100 m apart counting as one
  place, at most 500, forgotten when the phone locks or is removed. A
  lookup gives up after 10 s, and one for a photo already swiped past is
  skipped. The `expo-location` plugin has every location and motion prompt
  off.

**Live Photo playback**
- The viewer marks a Live Photo `LIVE` in the top bar's right corner,
  opposite Close (as in Photos; the owner: "add it to the top right
  corner"), so it never covers the date. Holding it plays the motion over
  the still, with sound, once; letting go stops it. VoiceOver has a
  "Play Live Photo" action that plays it through.
- iOS's player (`expo-video`) plays only a file, so the decrypted clip is
  written to `Caches/cloudbox-live/` while it plays and deleted when the
  hold ends, the clip ends, or the photo is left. The folder is cleared
  when the viewer opens and closes, in case one was left. This extends
  scope ruling S4's temporary-copy exception, as ADR 0013 did for saving.
  The last three clips' bytes stay in memory, with the unlocked library
  (gone when it locks), so holding again doesn't download again. A clip
  stops when its photo is swiped away, or if it can't play. Only one
  viewer is open at a time; clearing the folder relies on that.
- **Picked Live Photos keep their motion: a patch to `expo-image-picker`
  58.0.10** (`patches/`, as for `react-native-libsodium`). On the owner's
  iPhone the picker's Live Photo check (`UTType.livePhoto` conformance,
  adopted because `canLoadObject(PHLivePhoto)` crashes on iOS 27.1) said
  no, so it returned the still alone. The patch first reads the
  `com.apple.live-photo-bundle` the picker offers (a folder with the
  original still and video) and copies both out unchanged; on anything
  unexpected it falls back to the stock handling. Drop the patch when an
  upstream release detects Live Photos on iOS 27.
- `expo-location` and `expo-video` are new native modules: a new EAS
  development build. `expo-video` has picture-in-picture and background
  playback off.

## Consequences

- Photos backed up before this have no place. They get none unless backed
  up again; filling them in later is possible from the phone (by asset id),
  not from the box.
- Older app versions drop `place` when they rewrite metadata (a Favourite
  toggle). The web is served by the box and the phone app is updated with
  it, so in practice all clients read it.
- Ordinary videos still show their first frame; playing them is later work.
