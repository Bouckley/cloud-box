# ADR 0012: Live Photos keep their motion — blob role `live`

Date: 2026-11-05 · Status: Accepted (owner, 2026-11-05)

## Context

Most iPhone photos are Live Photos: a still image plus a short paired video.
An item had three blob roles (`original`, `preview`, `thumb`). Backing up
only the still and then freeing up space would throw the motion away for
good once Recently Deleted empties. The owner chose to keep it.

## Decision

- A fourth role, `live`: the paired video of a Live Photo, encrypted with
  the item's file key like every blob, associated data
  `cloudbox/v1/item/<itemId>/live` (ADR 0003's pattern, as for `/original`,
  `/preview` and `/thumb`).
- Optional, and only on an item that also has an `original` (the still).
  The box refuses `live` without `original` (`400 invalid_request`).
- One item, one dedupe hash (of the still), one metadata record; `mime` is
  the still's. The phone uploads both in one item or neither.
- Migration `0004_live_role.sql` rebuilds `item_blobs` with the new role in
  its `CHECK` (SQLite cannot alter a check), copying every row.
- The crypto vectors gain an `itemBlob` row for `live` (additions only:
  `gen-vectors --add-missing` appends rows to a section it reproduces
  byte-for-byte).

## Consequences

- The web shows the still; playing the motion is later work. The phone
  plays it when you hold the photo (ADR 0016).
- Status, replication and Trash already work per blob, so a `live` blob is
  copied and purged with its item.
