# ADR 0015: Upload chosen photos from the phone

Date: 2026-11-07 · Status: Accepted. The owner asked for it on 2026-11-07:
"I should also be able to select specific photos to upload".

## Context

The phone backs up its whole library (automatic backup, or Back up now).
There was no way to send just some photos, for example with automatic
backup off.

## Decision

- **Upload photos** (Photos header `Upload`, and Backup › `Upload photos`)
  shows this iPhone's photos and videos, newest first. Thumbnails come
  straight from Photos on the phone (`expo-image` `ph://` URIs), never via
  the box. Ones already backed up carry a shield and can't be chosen.
- The chosen ones go through the backup runner (`run({ only })`): the same
  upload, dedupe, Wi-Fi and box checks, Live Photo video and index
  updates as a full pass. A chosen pass waits for a running full pass, and
  a full pass asked for during a chosen one runs after it.
- Choosing a photo that was moved to Trash from this phone backs it up
  again (`BackupIndex.unmarkNever`): the choice is explicit. If the box
  still has it in Trash, it is restored, so it shows in Photos.
- No new native module, so no new EAS build: `expo-image` and
  `expo-media-library` were already in the app.

## Consequences

- Zero knowledge is unchanged: uploads are encrypted on the phone as before.
- Automatic backup stays the main path; this is for one-off uploads.
- Picking files that aren't photos (the iOS Files app) is part of Files on
  the phone, still deferred (M3 S2).
