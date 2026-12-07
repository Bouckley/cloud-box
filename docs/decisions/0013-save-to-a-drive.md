# ADR 0013: Save photos to this iPhone or to a drive on the box

Date: 2026-11-07 · Status: Accepted. The owner asked for it on 2026-11-07
("if I connect an external hard drive, I can see it and move photos/files
to it"). They then set the shape: "the option should only come up if a
drive is detected being connected to the box … it should only ask you if
you want to save the photo to your device, or if uploading to it".

## Context

The owner wants to plug an external drive into the box, see it in the
app, and put photos on it. The box only holds ciphertext and never has
the keys (zero knowledge). So anything the box writes to a drive is
encrypted. A readable copy can only be made on a device the owner holds.

A first build had the drive plug into the iPhone, through iOS's folder
picker. The owner rejected it: the drive belongs on the box.

## Decision

- **Detection.** The box's HAL lists a third drive role, `external`. This
  is a drive in the box's spare USB port, apart from its own main and
  backup drives. `sim` simulates it, and devsim plugs it in and out.
  `GET /v1/drives/external` returns its model, size and free space, or
  404 `drive_missing`. `/v1/status` leaves it out, so it never counts
  toward safety. The phone asks for it with every status poll (30 s while
  open, and on return).
- **Download is always there** (amended 2026-11-07; the owner: "in photos
  there should be an option to download the photo too"). The button is
  `Download` in the viewer and the select bar. With no drive on the box it
  saves straight to this iPhone. With a drive plugged in, the sheet asks
  where; if the drive is pulled out, the sheet closes. In the viewer the
  button itself shows it (amended 2026-11-07, owner request): a spinner
  while saving, a check mark for 1.5 s when everything saved, then
  Download again; a line of text shows only when something didn't save.
- **The sheet asks one thing: where.**
  - `Save to this iPhone`: decrypts each original on the phone and adds
    it to the iPhone's Photos, under its own name. A Live Photo saves its
    still only, because expo-media-library can't hand Photos the pair; the
    motion stays on the box.
  - `Copy to {drive}`: the box copies the items' blobs and their
    encrypted records onto the drive, under `Cloud Box/`.
    - It copies with hash checks (`blobs.CopyVerified`, shared with the
      backup copy) and writes each item's record last. A half-copied item
      never looks whole.
    - Items in Trash, items that don't exist, and other people's items
      are skipped and counted.
    - At most 1,000 items per request; the client batches.
    - Owner only.
    - The copy is encrypted, like everything on the box. It can only be
      read with the account's keys: by Cloud Box, and by M4's decrypt
      tool.
- **No Move.** The owner asked only for "save to your device, or
  uploading to it". The box keeps everything. Deleting stays where it is,
  in Trash.
- **Disk on the phone.** Photos can only take a file. So
  `Save to this iPhone` writes each decrypted original to
  `Caches/cloudbox-save/`, hands it to Photos, and deletes it straight
  away, whether or not Photos took it. The folder is also cleared before
  every run, in case a save was cut short. This extends scope ruling S4's
  temporary-copy exception (made for uploads) to saving.
- **Size.** The phone's pinned connection holds a whole blob in memory.
  An original over 1 GiB isn't saved to the iPhone, and the result line
  says to copy it to the drive instead.

## Consequences

- M4's "export to USB" (`POST /v1/box/export`: everything, plus a decrypt
  tool) builds on this drive role and the folder layout. The decrypt tool
  is still M4's.
- The web app is unchanged. It still downloads one photo at a time to
  the computer.
- Files (not photos) join when Files comes to the phone (deferred, S2).
- Replica rows aren't checked again when the backup drive is swapped.
  That is a separate open question for the owner.
