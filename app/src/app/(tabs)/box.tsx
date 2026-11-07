import { pairLink, type DeviceView } from '@cloudbox/core';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { autoBackup, setAutoBackup } from '@/backup/autoBackup';
import { useLibrary } from '@/library';
import { BoxView, type Pairing } from '@/screens/box/Box';
import { useSession } from '@/session';
import { useMode } from '@/settings';

const SAID = {
  password: 'Password changed.',
  noCode: "Couldn't make a code. Try again.",
};

/** Box (full mode only): the box, its copies, devices and this phone's settings. */
export default function Box() {
  const router = useRouter();
  const { unlocked, banner, boxInfo, removeThisPhone, backUpNow } = useSession();
  const { setMode } = useMode();
  const lib = useLibrary();
  const [devices, setDevices] = useState<DeviceView[] | null>(null);
  const [pairing, setPairing] = useState<Pairing | null>(null);
  const [auto, setAuto] = useState<boolean | null>(null);
  const [said, setSaid] = useState('');

  const load = useCallback(async () => {
    if (unlocked) setDevices(await unlocked.devices());
  }, [unlocked]);

  useEffect(() => {
    void load().catch(() => {});
    void autoBackup('full')
      .then(setAuto)
      .catch(() => setAuto(false));
  }, [load]);

  if (!unlocked) return null;
  return (
    <BoxView
      banner={banner}
      now={new Date()}
      snapshot={lib?.snapshot ?? null}
      devices={devices}
      pairing={pairing}
      auto={auto}
      said={said}
      onBackup={() => router.push('/backup')}
      onAddDevice={async () => {
        setSaid('');
        try {
          // The new device also needs where the box answers and which
          // certificate to trust (ADR 0011).
          const [made, info] = await Promise.all([unlocked.createPairingCode(), boxInfo()]);
          const link = pairLink({ v: 1, ...info, code: made.code });
          setPairing({ ...made, link });
        } catch {
          setSaid(SAID.noCode);
        }
      }}
      onRename={async (d, name) => {
        await unlocked.renameDevice(d.id, name);
        await load();
      }}
      onRevoke={async (d) => {
        // Removing this iPhone forgets its keys; the pairing screen shows.
        if (d.isThis) await removeThisPhone();
        else {
          await unlocked.revokeDevice(d.id);
          await load();
        }
      }}
      onChangePassword={async (p) => {
        await unlocked.changePassword(p);
        setSaid(SAID.password);
      }}
      onAuto={(on) => {
        setAuto(on);
        void setAutoBackup(on)
          .then(() => {
            if (on) backUpNow();
          })
          .catch(() => setAuto(!on));
      }}
      onSimpleMode={() => {
        void setMode('simple').then(() => router.replace('/photos'));
      }}
    />
  );
}
