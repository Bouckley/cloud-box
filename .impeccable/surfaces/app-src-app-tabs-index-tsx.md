---
version: 1
slug: "app-src-app-tabs-index-tsx"
primary_target: "app/src/app/(tabs)/index.tsx"
related_targets: ["app/src/app/photo/[id].tsx","app/src/ui/SafetyBanner.tsx","app/src/ui/PhotoGrid.tsx"]
---

# Surface brief: phone Photos timeline, safety banner and viewer (M3 Task 10)

## Scope and mode

Operate, native iOS. The Photos tab, its safety banner and "not backed up
yet" line, and the photo viewer. Incumbent: the web Photos surface brief
(behaviour and words); visual authority: doc 12 tokens (app/src/theme/tokens.ts).
Words: core `bannerText`, `groupItems`, `tileLabel` (M2 Copy table) and the
M3 Copy table's Timeline line.

## Audience, job, action

- Older, less confident users first (simple mode later uses the same screen).
- Job: see their photos, newest first, and trust they're safe. Backup is
  automatic: there is no upload button on the phone.
- Actions: Days / Months / Years; open a photo; swipe between photos;
  Favourite; pull to refresh.

## States

- Before the first sync: a quiet "Opening your photos" line, never "No photos".
- Empty: "No photos yet".
- Banner: checking, safe (count), copying, attention (backup missing, almost
  full, can't reach), from `bannerText` with device `iPhone`. Icon plus words,
  never colour alone; alerts announced.
- Not backed up yet: `1 photo on this iPhone isn't backed up yet` /
  `{n} photos on this iPhone aren't backed up yet`; hidden at 0 and before
  the runner knows.
- Tiles: decrypting (sunk tone, no spinner), thumbnail, no thumbnail (sunk
  tile with a photo glyph), video (play mark + duration), unreadable.
- Viewer: preview, decrypting (sunk ground), a video's thumbnail with a play
  mark (playback deferred, ADR 0011 scope), Safe line `Safe: on your box and
  the backup copy` only when replicated and the backup copy is ok, else
  `On your box. Backup copy pending.`; Favourite toggle (pressed state).

## Ranges

0 to 100,000+ photos; a day with 1 or 1,000; iPhone SE to Pro Max widths;
largest accessibility text sizes (the grid keeps its columns; headings wrap).

## Layout intent

Large "Photos" title, then a three-part segmented control (48 pt), then the
banner as a full-width card, then the not-backed-up line, then the grid.
Square tiles with the web's 6 pt corners, 4 pt apart (owner, design review 2026-11-06), columns 3 / 5 / 7 for Days /
Months / Years at 390 pt (aim 128 / 76 / 54 pt, never under 48 pt); group
headings in 17 pt semibold with the count in secondary ink. Virtualised by
row (FlashList 2). Viewer: black ground, edge-to-edge image, close and
Favourite as 48 pt controls on a bottom bar, Safe line under the image.

## Not here (rulings)

- Tab bar: hidden while Photos is the only built tab (Albums, Box come in
  Tasks 13–14); a one-tab bar is noise.
- The banner and the not-backed-up line become links when Box (Task 14) and
  Backup (Task 12) exist; until then they are plain text, not dead buttons.
- Delete in the viewer arrives with its sheet in Task 11.
