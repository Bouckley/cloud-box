---
version: 1
slug: "app-src-app-backup-tsx"
primary_target: "app/src/app/backup.tsx"
related_targets: ["app/src/screens/Backup.tsx","app/src/screens/FreeUpSpace.tsx","app/src/app/free-up-space.tsx","app/src/ui/Page.tsx","app/src/ui/SafetyBanner.tsx"]
---

# Surface brief: phone Backup page and Free up space (M3 Task 12)

## Scope and mode

Operate, native iOS. The Backup page (opened from the safety banner and the
"not backed up yet" line) and Free up space. Words: M3 Copy table "Backup
page" and "Free up space". Visual authority: doc 12 tokens.

## Audience, job, action

- Simple mode's one plain page (spec, Modes): how much of the iPhone is on
  the box, whether it backs up by itself, and freeing space. Full mode uses
  the same page.
- Free up space job: say honestly how many photos would come off the iPhone
  and that they stay safe on the box, and what stays (last 30 days,
  Favourites), before iOS's own prompt.

## States

- Backup: not counted yet (no numbers), `{done} of {total} backed up` with a
  bar, all done (`All photos on this iPhone are backed up` with the safe
  shield), away (`Waiting for your home Wi-Fi`), automatic on / off (the
  off line under the switch).
- Free up space: checking (spinner labelled `Checking your photos`), plan
  (count, what stays, green `Remove {n} photos`), removing (`Removing…`),
  none (`Nothing to remove yet…`), removed (`Removed {n} photos…`), iOS
  prompt declined (plan again), Shared Library question (native alert),
  Shared Library user (the sentence, no button), failure (`Something went
  wrong. Try again.` + `Try again`).

## Ranges

0 to 100,000+ photos (numbers grouped: 2,140); largest text sizes (rows wrap,
switch stays beside its words, controls ≥ 48 pt).

## Layout intent

Back chevron, large title, then white cards on the paper ground: progress
card, the `Back up automatically` row with its one-line detail and a green
switch, then `Free up space` as a full-width row with a chevron. Free up
space: a card with the plan sentence and what stays, then the one green
pill button. The banner and the line are buttons (hint `Opens Backup`).

## Not here (rulings)

- Helper settings link: Task 14.
- Back up now button: not in the Copy table; turning automatic backup on
  starts a pass.
