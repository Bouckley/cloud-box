#!/usr/bin/env bash
# Installs or updates Cloud Box on a Raspberry Pi 5 running Raspberry Pi OS
# Lite (64-bit). Run on the Pi from the unpacked bundle (make pi-bundle):
#   sudo ./install.sh
# The main drive must already be mounted at /srv/cloudbox (docs/09).
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
DATA=/srv/cloudbox

die() { echo "install: $*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || die "run with sudo"
[ "$(uname -m)" = aarch64 ] || die "this is for a 64-bit Raspberry Pi OS (aarch64), not $(uname -m)"
[ -x "$HERE/boxd" ] || die "boxd is missing next to install.sh"
mountpoint -q "$DATA" || die "no drive is mounted at $DATA. Mount the main drive first (docs/09, 'Prepare the drive'): photos must not go on the SD card"
findmnt --fstab "$DATA" >/dev/null || die "$DATA is mounted but not in /etc/fstab, so it won't be after a reboot (docs/09, 'Prepare the drive')"

echo "== packages"
apt-get update -qq
apt-get install -y -qq avahi-daemon >/dev/null

echo "== cloudbox user"
if ! id cloudbox >/dev/null 2>&1; then
  useradd --system --home-dir "$DATA" --no-create-home --shell /usr/sbin/nologin cloudbox
fi
# The unit's SupplementaryGroups fails the service if a group is missing.
for g in gpio input; do
  groupadd -f -r "$g"
  usermod -aG "$g" cloudbox
done

echo "== drives"
chown cloudbox:cloudbox "$DATA"
chmod 700 "$DATA"
for d in /srv/cloudbox-backup /srv/cloudbox-external; do
  mkdir -p "$d"
  if mountpoint -q "$d"; then
    chown cloudbox:cloudbox "$d"
    chmod 700 "$d"
    echo "$d: mounted"
  else
    echo "$d: no drive (fine; plug one in and mount it here later)"
  fi
done

echo "== power button and watchdog"
install -D -m 0644 "$HERE/logind-power-button.conf" /etc/systemd/logind.conf.d/cloudbox.conf
install -D -m 0644 "$HERE/watchdog.conf" /etc/systemd/system.conf.d/cloudbox-watchdog.conf
systemctl daemon-reexec
systemctl restart systemd-logind

echo "== status light"
install -m 0644 "$HERE/99-cloudbox-leds.rules" /etc/udev/rules.d/99-cloudbox-leds.rules
udevadm control --reload
udevadm trigger --subsystem-match=leds --action=add

echo "== boxd"
# Stopped only while the binary is swapped, on an update.
systemctl stop cloudbox 2>/dev/null || true
install -D -m 0755 "$HERE/boxd" /opt/cloudbox/boxd
install -m 0644 "$HERE/cloudbox.service" /etc/systemd/system/cloudbox.service
[ -f /etc/default/cloudbox ] || install -m 0644 "$HERE/cloudbox.default" /etc/default/cloudbox

echo "== start"
systemctl daemon-reload
systemctl enable --now cloudbox
sleep 3
if ! systemctl is-active --quiet cloudbox; then
  journalctl -u cloudbox -n 20 --no-pager
  die "cloudbox did not start (log above)"
fi

host="$(hostname).local"
echo
echo "Cloud Box is running."
echo "  Open https://$host:8443 (or https://cloudbox.local:8443) on a computer on this network."
echo "  The browser warns once about the box's own certificate. Check the fingerprint matches:"
journalctl -u cloudbox -n 50 --no-pager -o cat | grep -o 'cert_sha256=[0-9a-f]*' | tail -1 || true
echo "  Setup asks you to press the Pi's power button once, briefly."
