---
version: 1
slug: "app-src-app-trash-tsx"
primary_target: "app/src/app/trash.tsx"
related_targets: ["app/src/ui/DeleteSheet.tsx","app/src/screens/Trash.tsx","app/src/screens/AutoBackup.tsx","app/src/app/photo/[id].tsx"]
---

# Surface brief: phone delete sheet, Trash and the auto-backup question (M3 Task 11)

## Scope and mode

Operate, native iOS. The delete sheet opened from the viewer's Delete, the
Trash screen (full mode), and the one-time `Back up automatically?` question
after photo access. Incumbent: the web Delete sheet and Trash brief
(behaviour and M2 words); visual authority: doc 12 tokens
(app/src/theme/tokens.ts). Words: M3 Copy table "Delete sheet (phone)", M2
Copy table for Trash.

## Audience, job, action

- Older, less confident users first. Their two fears: losing a photo, and a
  full iPhone.
- Sheet job: offer the two different deletes plainly. `Remove from iPhone
  and iCloud` frees space and keeps the photo on the box; `Move to Trash`
  removes it from the box too, restorable for 30 days. Focus starts on
  `Cancel`.
- Removal is offered only when it is safe: the item is `replicated` (checked
  again against a fresh sync just before iOS asks), the photo is on this
  iPhone, and the owner has said they don't use an iCloud Shared Library.
  Otherwise the option is shown disabled with its reason: `Not on the backup
  copy yet`, `Not on this iPhone`, `Shared library photo`.
- First removal asks once: `Do you use an iCloud Shared Library?`
  (`Yes, I do` turns removal off on this phone; `No, I don't` allows it).
- Trash job: as on the web: days left, `Restore` in one press, `Delete
  forever` and `Empty Trash` only after a confirm.
- Auto-backup question: after photo access, `Back up automatically?` with
  when it runs; `Turn on` / `Not now`; changeable later on the Backup page.

## States

- Sheet: one photo / several; remove unavailable (each reason); Shared Library
  question; busy (`Removing…`, `Moving to Trash…`); failure (stays open,
  `Something went wrong. Try again.`); iOS's own prompt declined (nothing
  changes, sheet closes).
- Trash: loading, failed to load (`Couldn't open Trash…`, `Try again`, never
  `Trash is empty`), empty, rows with days left (`Less than a day left`),
  restoring, restored (announced), confirm dialogs, failures per action.

## Ranges

0 to thousands of items in Trash; iPhone SE to Pro Max; largest accessibility
text sizes (options' descriptions wrap; buttons stay 48 pt or taller).

## Layout intent

Sheet: a bottom sheet over a dimmed page, white with large top corners; title,
then two option rows (label + one-line description), each a 48 pt+ target;
`Move to Trash` is red here, as iOS styles a destructive sheet
choice (the web keeps it ink, owner M2: open question at this task's design
review); `Cancel` last, in its own row. Trash: large
`Trash` title with `Empty Trash` (red) at the end, a white card list of rows
(thumb, name, days left, `Restore`, `Delete forever` in red). Until the Box
tab exists (Task 14), Trash opens from a 48 pt trash icon beside the Photos
title.

## Not here (rulings)

- Free up space and the Backup page: Task 12.
- Selecting several photos in the grid: not in M3's journeys; the sheet
  already handles a count.
