# ADR 0011: The phone app (M3)

Date: 2026-11-05 · Status: Accepted (owner, 2026-11-05: design and plan approved)

## Context

M3 builds the iPhone app the owner's mother will use instead of iCloud
Photos (design: `docs/superpowers/specs/2026-11-05-m3-phone-app-design.md`).
Development happens on Linux with no Mac: iOS builds come from EAS, and the
Android emulator is the local test bed. The app reuses `@cloudbox/core`.
Several things the web never needed have to be decided.

## Decision

- **iPhone is the product; Android is only the test bed.** Android builds
  and passes the Maestro journeys; nothing more.
- **Keys in the Keychain.** The device key (Ed25519 from libsodium, core's
  `'sodium'` device-key kind) and the master key are kept in the Keychain
  with `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`: on this phone only, not in
  backups, readable by the overnight task once the phone has been unlocked
  since boot. The password is typed once, at pairing; the app opens straight
  in (no Face ID gate, owner's choice). `Box.resume()` rebuilds the unlocked
  account from the stored master key and logs in as owner (ADR 0010). A
  revoked phone wipes both keys. The web keeps every key in memory only.
- **Nothing decrypted on disk.** The phone writes only the backup index
  (asset ids, item ids, keyed hashes and flags; no names, dates or places)
  and temporary copies of originals during an upload, deleted straight
  after. Thumbnails stay in memory.
- **libsodium on React Native.** `@cloudbox/crypto` gets
  `sodium.native.ts` over `react-native-libsodium`, patched with `pnpm patch`
  to add the calls it lacks (secretstream push/pull, streaming SHA-256 and
  BLAKE2b) in its shared C++ JSI file, so one patch serves iOS and Android.
  `is_zero` is plain TypeScript. Metro does not swap `.native.ts` in for an
  import that names `./sodium.ts`, so the app's `metro.config.js` redirects
  that one file. react-native-libsodium takes AEAD associated data only as a
  string; ours is always printable ASCII (ADR 0003), so the binding passes it
  as a string and refuses anything else. The same patch fixes the iOS module
  for React Native 0.88, which removed `RCTCxxBridge`: `Libsodium` becomes a
  TurboModule (an `ObjCInteropTurboModule` over its existing methods) and
  installs the JSI functions in `installJSIBindingsWithRuntime:callInvoker:`,
  which React Native calls when JavaScript first reads
  `NativeModules.Libsodium`; `install()` is kept as a no-op. Vitest runs every vector through
  `sodium.native.ts` over a fake of the library; an E2E-only screen in the
  app runs every crypto vector on the device.
- **Pinned HTTPS.** Browsers cannot pin the box's self-signed certificate;
  the app can. Our Expo module `cloudbox-native` makes each request through
  a session that accepts the server only when SHA-256 of its leaf
  certificate's DER equals the pinned fingerprint, ignoring the host name
  (the box is reached by IP or `cloudbox.local`). A mismatch is a network
  failure, never a fallback to normal trust.
- **Pairing QR.** `GET /v1/info` publishes `certSha256` and `addresses`. The
  web's Add a device QR encodes
  `cloudbox://pair?v=1&a=<host:port,…>&f=<certSha256>&c=<code>`; the app
  registers the `cloudbox` scheme, so scanning and a test's `openLink` use
  the same parser. The phone tries the last address that worked first, then
  the rest, and never accepts a different certificate.
- **Backup runner.** The app walks the photo library newest first and keeps
  an index in SQLite (`assets`: asset id, modified time, dedupe hash, item
  id, state `pending | uploaded | never`, favourite, shared, last error).
  It uploads through `Library.upload` (so the dedupe lookup skips what the
  box has), only on Wi-Fi (or a wired connection: never mobile data;
  amended 2026-11-08, see below) and only when the box answers, on launch, on
  return to the foreground, and from `expo-background-task` (iOS chooses
  when; typically overnight while charging). iCloud originals are
  downloaded first. `never` marks a photo moved to Trash from the phone so
  it is never uploaded again. Automatic backup is off until chosen (ADR 0014
  dropped simple mode, which defaulted it on).
- **Removing from the phone.** Only photos whose item is `replicated` and
  not in an iCloud Shared Library, re-checked against a fresh sync
  immediately before iOS's own delete prompt. Free up space also keeps the
  last 30 days and Favourites.
- **Accessibility checks.** axe is web-only. Journey 10 is met by
  `eslint-plugin-react-native-a11y`, a test per screen asserting a role, a
  label and a 48 pt target on every control, and a Maestro run of every
  screen at 200% text (simple mode dropped, ADR 0014) (Android `font_scale 2.0`, iOS largest
  accessibility size).
- **E2E driver.** `e2e-phone/run.ts` starts a sim `boxd`, sets up an account
  through core, makes a pairing link for the emulator's view of the host,
  seeds photos (`adb`, or `xcrun simctl addmedia`) and runs Maestro. iOS
  runs in an EAS Workflow custom job.

## Consequences

- Someone with her unlocked iPhone (or its passcode) can open her photos in
  the app and act as owner, as with an unlocked browser; revoking the phone
  from the web is the answer.
- The first backup of a large library takes a few nights plus app-open time.
  iOS background URLSession uploads remain the option if that proves too
  slow in the pilot.
- A patched native dependency must be re-checked on every
  `react-native-libsodium` upgrade (the patch file pins the version).

## Amendment 2026-11-08: wired counts as Wi-Fi

"Only on Wi-Fi" is there to keep backup off mobile data. A wired
connection (an iPhone on an Ethernet adapter) is not mobile data, so it now
counts too (`app/src/backup/network.ts`). Mobile data, no connection, and an
unknown network type still wait. Found when the iOS journeys (M3 Task 16)
never backed up on the EAS simulator, whose network is probably wired; that
cause is not yet confirmed by a passing run.
