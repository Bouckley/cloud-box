# ADR 0015: Upload chosen photos from the phone

Date: 2026-11-07 · Status: Accepted. The owner asked for it on 2026-11-07:
"I should also be able to select specific photos to upload", then, after
trying an in-app grid that couldn't select their photos: "Make sure it has
a photo album library to select from … upload a live photo to see if that
works too".

## Context

The phone backs up its whole library (automatic backup, or Back up now).
There was no way to send just some photos. A first build drew its own
grid from the Photos library; it depended on full Photos access, and with
limited access the owner couldn't pick their photos.

## Decision

- **The iOS photo picker** (`expo-image-picker`, PHPicker): `Upload` in
  the Photos header and `Upload photos` on the Backup page open it. It has
  Photos, Albums and search, picks many at once, and needs no Photos
  permission (iOS hands over only what was picked).
- **Originals, as they are in Photos:** `quality: 1` with the current
  representation, so the picker copies the original file (HEIC, MOV) and
  does not re-encode. iCloud-only originals are downloaded first.
- **Live Photos keep their motion:** with the `livePhotos` media type the
  picker hands over the original still and its paired video. Both go up
  as one item, the video as the `live` blob (ADR 0012).
- **Through the backup runner** (`run({ files })`): the same upload,
  dedupe, Wi-Fi and box checks as a full pass. A picked pass waits for a
  running full pass, and a full pass asked for during a picked one runs
  after it. Picked files aren't written to the local index; automatic
  backup finds them on the box by dedupe and records them then.
- **A picked photo already in the box's Trash is restored**, so it shows
  in Photos: picking it is an explicit ask.
- **Dates:** Photos' own date when the app may read it (by asset id),
  else the camera's EXIF date, else none.
- **Temporary copies:** the picker copies into Caches/ImagePicker. Each is
  deleted when its upload ends, however it ends; leftovers from an upload
  the app didn't finish are cleared before the next pick. These are the
  phone's own originals, never decrypted box data (S4 unchanged).
- New native module, so a new EAS development build. The picker's plugin
  has the camera and microphone off.

## Consequences

- Zero knowledge is unchanged: uploads are encrypted on the phone as before.
- Automatic backup stays the main path; this is for one-off uploads.
- Picking files that aren't photos (the iOS Files app) is part of Files on
  the phone, still deferred (M3 S2).
