import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { registerBackupTask } from '@/backup/background';
import { phoneDeps, SessionProvider } from '@/session';
import { color } from '@/theme/tokens';

// At module scope: iOS may start the app in the background only to run the
// overnight backup, before any screen renders.
registerBackupTask(phoneDeps);

// The viewer opens over Photos, even when it is the first screen opened.
export const unstable_settings = { anchor: '(tabs)' };

export default function RootLayout() {
  return (
    <SessionProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.ground } }}
      >
        <Stack.Screen
          name="photo/[id]"
          options={{
            // Transparent, so Photos shows through as the photo is swiped down.
            // The viewer draws its own black.
            presentation: 'transparentModal',
            animation: 'fade',
            contentStyle: { backgroundColor: 'transparent' },
          }}
        />
      </Stack>
    </SessionProvider>
  );
}
