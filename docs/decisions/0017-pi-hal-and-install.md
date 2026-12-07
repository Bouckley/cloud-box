# ADR 0017: The Pi HAL and installing on the Pi

Date: 2026-12-06 · Status: Accepted. Answers doc 06's open question on the
arm64 default HAL.

## Context

The owner's Pi 5 is built: the Pi 5's own power button, an RGB LED on GPIO,
one SSD (no backup drive yet), no OS installed. They want Cloud Box on it
before the rest of M4. `boxd --hal=pi` exited with "not implemented".

## Decision

- **Drives** are the role folders that are mount points (`/proc/self/mountinfo`)
  of a device other than the root filesystem's:
  main `--data` (`/srv/cloudbox`), backup `--backup` (`/srv/cloudbox-backup`),
  external `--external` (`/srv/cloudbox-external`). A drive that is not
  mounted is not listed, which is how the sim shows an unplugged drive. A
  mount of the SD card's own device is not a drive: systemd's
  `ReadWritePaths` bind-mounts each listed folder onto itself, which would
  otherwise make the empty backup folder on the SD card look like a backup
  drive, and photos read "safe" with their copy on the SD card. The unit
  therefore grants `ReadWritePaths=/srv` as a whole. Size and free space from
  `statfs`, model from sysfs.
- **boxd refuses to start when `--data` is not a mounted drive**, so photos
  never fill the SD card. The unit has no `RequiresMountsFor` (a failed mount
  would stop it for good); it restarts every 15 s until the drive is mounted.
  `install.sh` requires an fstab entry.
- **Power button:** the Pi 5's `pwr_button` input device (KEY_POWER). Release
  under 5 s is a short press (opens setup); 5 s or more is a long press,
  which logind turns into power off (`HandlePowerKeyLongPress=poweroff`,
  systemd 251+, fixed 5 s threshold). logind ignores short presses
  (`HandlePowerKey=ignore`), so a short press no longer shuts the Pi down.
- **Status light:** the Pi 5's built-in LED by default (the owner's box has
  no other): Linux shows it as `PWR` (red) and `ACT` (green) under
  `/sys/class/leds`. boxd sets their triggers to `none` while it runs (so ACT
  no longer flickers for SD card activity) and restores them on stop. Safe
  green, busy green blinking (it has no blue), attention red and green
  together, fault red blinking, off. A udev rule gives the `gpio` group
  write access to those two LEDs; the unit drops `ProtectKernelTunables`,
  which would make `/sys` read-only. An RGB LED on three header GPIOs is
  still supported, set with
  `--led=R,G,B` (`--led-active-low` for common anode) in
  `/etc/default/cloudbox`; lines found on the RP1 chip by its label
  (`pinctrl-rp1`) with `github.com/warthog618/go-gpiocdev` (pure Go, the
  kernel's GPIO character device). Its colours: safe green, busy blue
  blinking, attention amber, fault red blinking, off. A light that can't be
  opened (no chip, no permission) is logged, and the box runs without one.
- **Drive health (SMART)** needs raw disk access, which the service must not
  have; `Health` returns `ErrHealthUnavailable` until M4's health warnings add
  a root-owned helper. Nothing reads it yet.
- **Modules:** none until M9. **Clock:** the system clock.
- **arm64 still defaults to `--hal=pi`**; the unit passes it anyway.
- **Install:** `make pi-bundle` builds `dist/cloudbox-pi.tar.gz` (boxd, unit,
  logind and watchdog drop-ins, `/etc/default/cloudbox`, `install.sh`).
  `install.sh` makes the `cloudbox` user (groups `gpio`, `input`), owns the
  drive folders, installs and starts the hardened unit, and prints the
  address and certificate fingerprint.

## Consequences

- With one drive, nothing reads "safe" and Free up space offers nothing,
  because safe means on the backup copy. That is the truth until a backup
  drive is mounted at `/srv/cloudbox-backup`.
- The LED pins are configuration, not code, so rewiring needs no new build.
- Not covered yet (M4/M5): SMART health, thermal checks (gate 5), the 72 h
  soak (gate 4), shutdown on long press from boxd itself.
