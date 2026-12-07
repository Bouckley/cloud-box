# 9. Deploy to Raspberry Pi

Same binary and layout as on the laptop, cross-compiled for arm64 and run as a
systemd service on Raspberry Pi OS Lite (64-bit).

## Build (laptop)

```
make pi-bundle   # web app + boxd for linux/arm64 → dist/cloudbox-pi.tar.gz
```

The bundle holds `boxd` (static, pure-Go SQLite, web app embedded),
`install.sh`, `cloudbox.service`, the logind and watchdog drop-ins and
`cloudbox.default` (ADR 0017).

## 1. Put Raspberry Pi OS on the SD card

In Raspberry Pi Imager: device **Raspberry Pi 5**, OS **Raspberry Pi OS Lite
(64-bit)**, then Edit settings:
- hostname `cloudbox` (gives `cloudbox.local`)
- a username and password for you
- Wi-Fi only if the Pi won't be on Ethernet (Ethernet is better for backups)
- Services: enable SSH, "Allow public-key authentication only", paste your
  laptop's public key (`cat ~/.ssh/id_ed25519.pub`; make one with
  `ssh-keygen -t ed25519` if there is none)

Boot the Pi with the SD card, wait a minute, then from the laptop:

```
ssh <you>@cloudbox.local
sudo apt update && sudo apt full-upgrade -y && sudo reboot
```

The SD card holds only the system. Photos go on the SSD.

## 2. Prepare the drive (once; this erases it)

On the Pi, find the SSD (not `mmcblk0`, which is the SD card):

```
lsblk -o NAME,SIZE,MODEL,MOUNTPOINTS
```

Say it is `sda`. **Everything on it is erased:**

```
sudo wipefs -a /dev/sda
sudo parted -s /dev/sda mklabel gpt mkpart cloudbox ext4 0% 100%
sudo mkfs.ext4 -L cloudbox /dev/sda1
sudo mkdir -p /srv/cloudbox
echo "UUID=$(sudo blkid -s UUID -o value /dev/sda1) /srv/cloudbox ext4 defaults,noatime,nofail 0 2" | sudo tee -a /etc/fstab
sudo systemctl daemon-reload && sudo mount /srv/cloudbox
mountpoint /srv/cloudbox    # "/srv/cloudbox is a mountpoint"
```

A backup drive later: the same steps with label `cloudbox-backup`, mounted at
`/srv/cloudbox-backup`, then rerun `install.sh`. Until there is one, nothing
reads "safe" (safe means on the backup copy) and Free up space offers nothing.

## 3. Install

From the laptop:

```
make pi-bundle
scp dist/cloudbox-pi.tar.gz <you>@cloudbox.local:
ssh <you>@cloudbox.local 'tar xzf cloudbox-pi.tar.gz && sudo cloudbox-pi/install.sh'
```

`install.sh`:
- refuses to run unless a drive is mounted at `/srv/cloudbox`
- installs `avahi-daemon` (for `cloudbox.local`)
- creates the `cloudbox` system user (groups `gpio`, `input`) that owns `/srv/cloudbox*`
- copies `boxd` to `/opt/cloudbox/`, installs `cloudbox.service` and `/etc/default/cloudbox`
- tells logind to ignore a short press of the power button (it opens setup) and power off on a long one
- turns on the hardware watchdog
- starts the service and prints the address and the certificate fingerprint

`boxd` itself also refuses to start when `/srv/cloudbox` is not a mounted
drive, so a drive that didn't mount never fills the SD card. If the SSD was
unplugged at boot, plug it in and run `sudo mount -a`; the service retries
every 15 s and starts once it is there.

The power button: a short press opens setup; holding it 5 s powers the Pi off.

## 4. Set up

Open `https://cloudbox.local:8443` on a computer on the same network. The
box's certificate is its own, so the browser warns once: check the
fingerprint matches the one `install.sh` printed and continue. Real
certificates need a domain (M8). Setup asks for a short press of the Pi's
power button. Then pair the iPhone from Box › Add a device.

## Status light

The box uses the Pi 5's built-in LED, next to the power button:

| Light | Means |
|-------|-------|
| Green, steady | Everything is safe |
| Green, blinking | Busy (backing up, copying) |
| Red and green together | Needs attention |
| Red, blinking | Fault |

While Cloud Box runs, the green LED no longer flickers for SD card activity;
it goes back to normal when the service stops.

An RGB LED wired to GPIO can be used instead: set its pins (BCM numbers:
red, green, blue) in `/etc/default/cloudbox`, then
`sudo systemctl restart cloudbox`:

```
CLOUDBOX_ARGS="--led=17,27,22"                    # common cathode
CLOUDBOX_ARGS="--led=17,27,22 --led-active-low"   # common anode
```

With an RGB LED, busy is blue blinking and attention amber.

## The service

```
systemctl status cloudbox
journalctl -u cloudbox -f
sudo systemctl restart cloudbox
```

The unit (`deploy/systemd/cloudbox.service`) runs `boxd --hal=pi
--data=/srv/cloudbox --backup=/srv/cloudbox-backup
--external=/srv/cloudbox-external $CLOUDBOX_ARGS` as `cloudbox`, hardened
(`ProtectSystem=strict`, writes only under `/srv`). A drive folder that
isn't a mounted drive is treated as an unplugged drive.

## Update to a new build

Same as installing: `make pi-bundle`, copy, rerun `install.sh`. It stops the
service, swaps `boxd`, keeps `/etc/default/cloudbox` and the data, and starts it.

## Updates (later milestone)

- Release = `boxd` + manifest signed with an offline Ed25519 key.
- Box downloads, verifies the signature, keeps the old binary, swaps, restarts.
- If the new version fails its health check within 2 minutes, roll back.

## Before handing it to your mom

- [ ] Full phone library backed up and every item `replicated`
- [ ] Backup drive copy has run at least once
- [ ] Recovery key printed and stored somewhere safe (not with the box)
- [ ] Your phone paired as helper, so you can check status
- [ ] Automatic backup on, iOS Larger Text set to her preference
- [ ] Stage 5 thermal check passed in the closed case
