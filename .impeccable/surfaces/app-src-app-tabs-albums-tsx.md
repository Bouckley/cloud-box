---
version: 1
slug: "app-src-app-tabs-albums-tsx"
primary_target: "app/src/app/(tabs)/albums.tsx"
related_targets: ["app/src/screens/albums/Albums.tsx","app/src/screens/albums/AlbumView.tsx","app/src/app/album/[id].tsx","app/src/ui/AlbumPicker.tsx","app/src/ui/MoveSummary.tsx","app/src/ui/SelectBar.tsx","app/src/app/(tabs)/_layout.tsx","app/src/screens/photos/Photos.tsx","app/src/screens/photos/Viewer.tsx"]
---

# Surface brief: phone Albums, album view, Add / Move to album (M3 Task 13)

## Scope and mode

Operate, native iOS. The second bottom tab (Albums), an album / Favourites /
Videos page, and the album picker with its move confirm, reached from the
Photos select bar and the viewer. Words: M2 Copy table ("Album move") and
DESIGN.md (Albums, Album Shelf, More Links, Album Picker, move confirm),
which the web app ships. Visual authority: doc 12 tokens and DESIGN.md; the
web screens are the incumbent behaviour.

## Audience, job, action

- Find a set of photos again: an album by its cover and name, Favourites,
  Videos. Both audiences; simple mode (Task 15) keeps this tab.
- Put photos in an album: Select on Photos (or an album), Add to album,
  choose or make one. A photo lives in one album (scope ruling S6), so when
  photos would leave another album the picker first shows the move
  (Leaving → Moving to, green by the owner's exception) and asks.
- Trash moves here, under More (as on the web), off the Photos header.

## States

- Albums: opening (`Opening your albums…`), no albums (`No albums yet` ·
  `In Photos, choose Select, pick some photos, then Add to album.`), shelf
  (two covers across at normal text, one at large text), More: Favourites,
  Videos, `Trash · {n}`.
- Album page: photos (Days / Months / Years), empty album (`No photos in
  this album yet`), `No favourites yet`, `No videos yet`, missing album
  (`This album isn't here`).
- Picker: albums (cover, name, count; the current album greyed `It's here
  now` when moving out), New album with an `Album name` field, empty name
  (`Give the album a name.`), adding (`Adding…`), failed (`Couldn't add it
  to the album. Try again.`), move confirm (`Move this photo?` /
  `Move {n} photos?`, Leaving rows up to four then `+k`, Moving to,
  `{n} photos in all`, `1 photo from Photos is added too.`), moving.
- Result line on the page: `Added to {album}` / `Moved to {album}`.

## Ranges

0 to hundreds of albums, names from one letter to 255 characters (wrap
between words), 0 to 100,000+ photos per album; largest text sizes (one
cover across, rows grow, targets ≥ 48 pt).

## Layout intent

Albums: large title, the safety banner, `My albums` (19 pt bold) over a
two-column shelf of 4:3 covers (14 pt radius, newest photo; empty album =
album icon on `track`) with name (17 semibold) and count (15 `ink-2`), then
`More` as white 14 pt rows (icon, label, chevron). Album page: Back
(`Albums`) and large title with its count, then the Photos timeline. The
picker is a bottom sheet (the Sheet shell): radio-style rows, New album, the
green Add; the move confirm replaces the list in the same sheet.

## Not here (rulings)

- New album / Rename / Delete album as page actions: albums are made from
  the picker; rename and delete stay on the web for M3 (owner can ask).
- Save in the select bar shows only with a drive on the box (ADR 0013);
  Select itself is always there now that it also adds to albums.
