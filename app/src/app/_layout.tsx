import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { registerBackupTask } from '@/backup/background';
import { phoneDeps, SessionProvider } from '@/session';
import { color } from '@/theme/tokens';

// At module scope: iOS may start the app in the background only to run the
// overnight backup, before any screen renders.
registerBackupTask(phoneDeps);

export default function RootLayout() {
  return (
    <SessionProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.ground } }}
      />
    </SessionProvider>
  );
}
