# 12. App UI

Designs and research live as shared artifacts:

- [App UI designs (12 screens)](https://claude.ai/artifact/2x7YjedtSmPE9Hb5uqZ1Ly)
- [UI research and plan](https://claude.ai/artifact/4xm47UnmYpwuzTBAuMHLRP)
- [Product spec and business model](https://claude.ai/artifact/WpmeVS9pAgPRuJScVV4JBS)
- [Hardware design concept](https://claude.ai/artifact/S2WtAEiZTP3YnBimVMfoVs)

## Navigation

The web has four fixed tabs (Photos, Albums, Files, Box), a sidebar above
720 px. The phone has three (Photos, Albums, Box): Files on the phone is
deferred (M3 scope ruling S2). The safety banner is on every main screen.
The phone has no simple mode ([ADR 0014](decisions/0014-no-simple-mode.md));
larger text comes from iOS's own Larger Text setting.

## Screens and the milestone that builds them

| Screen | Web (M2) | Phone (M3) |
|--------|----------|------------|
| Setup (button press, password, recovery key), Unlock, Forgot password, Connect a browser, recovery reset | ✓ | web only (S2) |
| Pairing: scan the QR from Box › Add a device, type the password once; photo access; Back up automatically? | | ✓ |
| Photos timeline (Days / Months / Years) + safety banner | ✓ | ✓, plus the line "{n} photos on this iPhone aren't backed up yet" |
| Photo viewer | ✓ | ✓: date and time, town and country (ADR 0016) at the top; swipe down to close; Live Photos play while held (`LIVE` top right); Download turns into a check mark (ADR 0013) |
| Upload (choose photos and videos) | ✓ | ✓, the iOS photo picker with a progress bar (ADR 0015) |
| Save to this device / to a drive on the box | | ✓ (ADR 0013) |
| Safe delete sheet (web form: Move to Trash or Cancel) | ✓ | ✓: remove from iPhone and iCloud, or Move to Trash |
| Trash (restore, delete forever) | ✓ | ✓ |
| Backup page (automatic backup, progress, Free up space) | | ✓ |
| Free up phone space | | ✓ |
| Albums, Favourites, Videos; Add / Move to album | ✓ | ✓ (videos show their first frame) |
| Files + upload sheet, folders, PDF viewer | ✓ | deferred (S2) |
| Box: status, storage, copies, devices, add a device, change password | ✓ | ✓ (no Lock: the phone opens straight in, ADR 0011) |
| Backup paused state | ✓ | ✓ |
| Simple mode | | dropped (ADR 0014) |
| Cleanup assistant | M10 | M10 |

Deferred from the web app (docs/plans/M2.md, scope ruling S7): live updates
over `/v1/events` (the app polls status every 30 s), photo search and the
date scrubber, map and people, edits, sharing and links (M7), "years of
space left" and drive health beyond plugged in or not (M4), streaming video
playback, and a shorter pairing code
([ADR 0009](decisions/0009-pairing-code-length.md)).

Deferred from the phone (docs/plans/M3.md, S2 and S7): Files, her own iOS
albums, helping turn iCloud Photos off, backup away from home (M8), iOS
background URLSession uploads, photo search and the date scrubber, playing
ordinary videos, and adding motion to Live Photos backed up before the
picker patch (ADR 0016). All later work, not yet on a milestone.

## Design tokens

| Token | Value |
|-------|-------|
| Safe / primary | #2E7D5B |
| Safe tint | #E6F1EB |
| Attention | #E0A33A on #FBF0D9, text #3B2800 |
| Danger | #B3261E |
| Text | #16181B, secondary #5C6066 |
| Font | Inter; body 17 pt, scaled by iOS Larger Text |
| Touch target | 48 pt minimum |
