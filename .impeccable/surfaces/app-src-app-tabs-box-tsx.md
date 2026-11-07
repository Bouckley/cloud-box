---
version: 1
slug: "app-src-app-tabs-box-tsx"
primary_target: "app/src/app/(tabs)/box.tsx"
related_targets: ["app/src/screens/box/Box.tsx","app/src/ui/FormSheet.tsx","app/src/ui/QrCode.tsx","app/src/app/helper.tsx","app/src/screens/Helper.tsx","app/src/screens/Backup.tsx","app/src/app/(tabs)/_layout.tsx","app/src/settings.tsx"]
---

# Surface brief: phone Box tab and Helper settings (M3 Task 14)

## Scope and mode

Operate, native iOS. The third bottom tab (Box, full mode only) and
Helper settings (Backup › Helper settings, behind the box password).
Words: M2 Copy table (Box screen, as the web ships it) and the M3 Copy
table (Helper settings). Visual authority: doc 12 tokens and DESIGN.md;
the web Box screen is the incumbent behaviour.

## Audience, job, action

- Box: the owner checks the box is healthy (banner, Storage, Copies),
  manages who can open it (Devices: rename this iPhone, revoke any but the
  last), lets a new phone or browser in (Add a device: QR + code in fours),
  changes the password, and sets this phone's settings (Back up
  automatically, Simple mode).
- Helper settings: a helper turns simple mode on or off for someone. The
  password gate keeps a stray tap from changing it; the password is
  checked on the phone (unwrapping the master key), never stored.

## States

- Box: checking (`Checking your box…` in Storage and Copies), devices
  loading (`Loading devices…`), backup copy `Not connected` (warning icon
  labelled `Needs attention`) / `Not copied yet` / `Updated {since}`,
  only device (Revoke disabled + why), pairing code shown (`Valid until
  {time}. It works once.`, `Make a new code`), code failed (`Couldn't make
  a code. Try again.`), `Password changed.`.
- Sheets: Rename iPhone (`Name`, empty → `Give the iPhone a name.`),
  Remove {name}? (this iPhone: `This iPhone will stop backing up and will
  need to be added again.`; failed → `Couldn't remove it. Try again.`),
  Change password (at least 10, typed twice, failed line).
- Helper: gate (`Type the box password to continue.`, wrong → `That
  password isn't right.`, box down → `Couldn't check it with your box. Try
  again.`), then the Simple mode row.

## Layout intent

Large title, the safety banner, then white 14 pt cards under 19 pt bold
headings: Storage (used line, 12 pt bar split by kind in the web's usage
colours, legend for the eye only: the bar's label says it all), Copies
(drive icon rows), Devices (name, `This iPhone` in safe ink, Last seen,
pill Rename / Revoke), Add a device (QR on white with quiet zone, code in
fours, 23 pt bold), Change password (secondary pill), Settings (switch
rows). Sheets share the bottom-sheet shell; the confirm sits above
Cancel; Remove is ink, not red (reversible by adding again).

## Not here (rulings)

- Lock: the phone unlocks with its device key, so there is nothing to lock.
- Simple mode is turned off only in Helper settings; Box's switch only turns it on.
