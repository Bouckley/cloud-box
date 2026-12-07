# M3 Phone App: design

Date: 2026-11-05 · Status: draft for owner review

## Intent

Cloud Box is meant to replace iCloud Photos for the owner's mother, who uses
an iPhone with iCloud Photos turned on. M3 builds the iPhone app that backs
her photos up to the box on its own, lets her browse them, delete safely and
free up space on her phone, in a simple mode she can use without help. The
owner uses the same app in full mode.

Roadmap exit (doc 10): journeys 2, 3, 5 and 10 (doc 08) pass in Maestro on
the emulator. Pilot gate 6 later needs her to do journeys 3 and 5 alone.

## Goals

- **iPhone is the product.** Android exists only as the local test bed:
  the app must build and pass the Maestro journeys on an Android emulator,
  nothing more (no Android-specific polish, permissions UX or store build).
- **Automatic backup** of every photo and video on the phone, including the
  whole existing library at first pairing.
- **Browse:** Photos timeline, photo viewer, Albums (Favourites, Videos,
  add/move to album), Trash, safety banner, as on the web.
- **Safe delete (journey 3, iCloud form)** and **Free up space (journey 5).**
- **Simple mode (journey 10)** for the mother; **full mode** for the owner.
- **QR pairing** with a pinned certificate.

## Non-goals (M3)

- Files on the phone (folders, upload sheet, PDF viewer): a later milestone.
- Helping turn iCloud Photos off: done by hand with her during the pilot.
- Backup away from home (M8), shorter pairing code (ADR 0009), family roles
  (M7), `/v1/events` (still polling), cleanup assistant (M10).
- A real Android product.

## Anti-goals (a failure even if it "works")

- Anything that removes a photo from her iPhone/iCloud before it is
  `replicated` (on the box and the backup copy).
- Wording that suggests "this phone only" when iOS will delete from iCloud too.
- Asking her for a password, Face ID or a certificate profile in daily use.
- Plaintext (names, dates, locations, thumbnails, keys) reaching the box, or
  secrets in logs (CLAUDE.md rules apply unchanged).

## Constraints

- **Dev machine is Linux; no Mac.** iOS builds come from EAS cloud builds;
  the owner has a paid Apple Developer account and has shipped an Expo/EAS
  app before. Day-to-day: an EAS development build on the owner's iPhone with
  JS reloading from the laptop; the mother's phone gets TestFlight builds.
  Every native change costs a cloud build (~15–20 min): keep native code small.
- **Maestro:** Android emulator locally; iOS simulator via EAS Workflows'
  Maestro job in the cloud. Both run journeys 2, 3, 5, 10.
- **The box is reachable only on home Wi-Fi** (until M8).
- **iOS background limits:** the app runs in the background only when iOS
  lets it (typically overnight on the charger, a few minutes at a time).
- **iCloud Photos is on:** deleting a photo from the phone deletes it from
  iCloud and all her Apple devices (it sits in Recently Deleted for 30 days);
  many originals may live only in iCloud ("Optimize iPhone Storage") and must
  be downloaded before upload.
- Everything in CLAUDE.md: zero knowledge, never log secrets, deletes go to
  Trash, truthful safety status, WCAG 2.2 AA with 48 pt targets and labels,
  test first, crypto vectors pass in Go and TS, API changes start in
  `api/openapi.yaml`, significant choices as ADRs.

## Approaches considered

- **A. Shared TypeScript plus one small native module (chosen).** The app
  reuses `@cloudbox/core` for login, sync, encryption and uploads. One Expo
  module of our own (Swift; Kotlin for the Android test bed) performs HTTPS
  requests that trust only the pinned box certificate. Overnight backup runs
  the shared code inside Expo's background task. Trade-off: the first big
  backup happens mostly while the app is open or charging, so it may take a
  few days.
- **B. iOS background URLSession uploads.** Encrypt to temp files and let
  iOS upload while the app sleeps. Faster first backup, but much more Swift
  testable only through cloud builds, and the box's 1-hour sessions expire
  under uploads iOS schedules itself. Revisit only if the pilot shows A's
  first backup is too slow.
- **Dropped: install the box certificate as an iOS profile.** No native code,
  but she would have to tap through Apple's trust warnings in Settings.

Owner chose A (2026-11-05).

## What the owner decided

### Automatic backup
- New Camera photos reach the box **overnight or whenever she opens the
  app**; within minutes is not required.
- A setting **"Back up automatically"** (on by default) turns it off; while
  off, nothing uploads unless she chooses photos herself.
- **Every photo and video already on the phone** is backed up after pairing.

Proposals the owner accepted in playback:
- Only on home Wi-Fi (the only place the box is reachable).
- Skip what the box already has, via the existing dedupe lookup, so a
  reinstall or re-pair does not upload twice.
- Videos included; an interrupted upload resumes by part next time.
- Progress shown ("1,240 of 8,000 backed up"); originals in iCloud are
  downloaded first, then uploaded.
- The banner stays truthful: "safe" only for `replicated`, as on the web.

Owner decisions after the builder check (2026-11-05):
- **Live Photos keep their motion.** The still and the paired video are both
  backed up; this needs a new blob role (schema migration, a new AD name per
  ADR 0003, new crypto vectors in Go and TS, recorded in an ADR).
- **Edited photos:** back up the version she sees (the current rendering),
  not the unedited original.
- **iCloud Shared Library photos** are backed up but never offered by Free up
  space or "Remove from iPhone and iCloud" (deleting them removes them for
  everyone in that library).
- **Favourites carry over** to the box's existing `favourite` flag (and stay
  in step on later passes). Her iOS albums do not carry over in M3.
- **Automatic backup defaults:** on in simple mode, off in full mode, so the
  owner's own phone does not fill his mother's box (builder's call, owner
  accepted).

### Delete and free up space (the box replaces iCloud eventually)
- **Free up space** removes only `replicated` photos and says so honestly,
  e.g. "Remove 2,140 photos from your iPhone and iCloud. They stay safe on
  your box." iOS then shows its own confirmation, which cannot be skipped.
  Removed photos sit in Recently Deleted for 30 days. **It keeps the last 30
  days and her Favourites on the phone** (and never offers Shared Library
  photos), so she still has recent photos to show and share.
- **Delete sheet** on a photo, Cancel focused by default:
  - "Remove from iPhone and iCloud" — it stays on the box (journey 3,
    reworded from "this phone only", which iOS cannot do with iCloud Photos).
    Offered only for photos that are on the phone; only when `replicated`.
  - "Move to Trash" — removed from the box (restorable from Trash for 30
    days) **and from the iPhone and iCloud** if it is still there (iOS shows
    its own confirmation). The phone records the photo as "never back up
    again", so neither the 30 days in Trash nor the purge brings it back.
    Restoring from Trash returns it to the box only.
- The sheet is the same in simple and full mode (gate 6 needs her to do
  journey 3 alone).

### Unlock
- **The app opens straight in, like Photos.** The password is typed once, at
  pairing. Keys are kept in the iOS Keychain, this device only, not in
  backups, protected by the phone's passcode (needed anyway so the overnight
  task can encrypt). No Face ID gate.
- A lost phone is handled by revoking it from Box (journey 9).
- Consequence (ADR 0010): a phone holding the master key acts as owner, with
  the same power as an unlocked browser. Family roles arrive in M7.

### Timeline
- The Photos timeline shows what is on the box (as on the web), with a line
  at the top such as "12 photos on this iPhone aren't backed up yet" while
  any are waiting. Merging the phone's own library into the timeline is not
  in M3; she still has the iPhone Photos app for today's photos.

### Modes
- **Simple mode (mother):** two tabs, Photos and Albums; larger text (20 pt,
  doc 12) and big targets. The safety banner on top opens one plain page with
  backup progress, "Back up automatically" and "Free up space". No Files,
  devices, password change or "delete forever". The owner restores from
  Trash on his phone or the web.
- **Full mode (owner):** Photos, Albums, Box tabs (Files deferred) with
  everything the web app has there, including Trash and Add a device.
- Switching modes lives in full mode's settings, so she cannot leave simple
  mode by accident. From simple mode, a small "Helper settings" link at the
  bottom of her backup page asks for the box password, then opens full
  mode's settings (builder's call, owner accepted).
- **No Lock, setup, unlock or forgot-password screens on the phone**: it
  opens straight in, and setup and recovery stay on the web. Full mode keeps
  Change password. Doc 03's "biometric lock" line is corrected (builder's
  call, owner accepted).

### Pairing (journey 1, "pair a phone")
1. On the laptop: web app › Box › Add a device shows the QR.
2. On the iPhone: the app says "Scan the code from Box › Add a device" and
   opens the camera.
3. The QR carries the box's home-network address, its certificate
   fingerprint, and the one-time pairing code. (Today's QR holds only the
   code: a small API and web change.) The phone then trusts only that
   certificate: no warning, no impostor on the Wi-Fi.
4. iOS asks once for local-network access; she types the box password once.
5. The app asks for full photo access; the first backup starts; the owner
   switches the app to simple mode before handing it back.
- If the box's address changes, the app looks it up again by name
  (`cloudbox.local`) where it can.

## Left to the builder (the plan decides)

- Expo SDK version, navigation, list virtualisation, image decoding and
  thumbnail generation on the phone (same sizes and formats as the web
  where possible), libsodium binding (must pass the existing crypto vectors),
  photo-library and background-task libraries.
- How `@cloudbox/core` gains persisted keys (a stored-unlock path) without
  weakening the web, where keys stay memory-only; the Keychain access class.
- How the box learns and publishes its address and certificate fingerprint
  for the QR (API change first in `openapi.yaml`), and the QR payload format
  (versioned).
- How the phone remembers which local photo maps to which item (needed for
  "Remove from iPhone" and Free up space), stored without plaintext leaving
  the phone and without plaintext names in any box-visible place.
- How journey 2 seeds 500 photos into the emulator / simulator, and how
  journey 10's "passes axe" is met natively (axe is web-only): an equivalent
  automated accessibility check per platform plus 200% text (iOS largest
  Dynamic Type; Android font scale 2.0). Record the choice in an ADR.
- Wording beyond the strings above goes into an M3 Copy table for owner
  approval before tests assert it.
