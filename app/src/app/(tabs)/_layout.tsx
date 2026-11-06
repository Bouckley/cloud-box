import { Redirect, Tabs } from 'expo-router';
import { useSession } from '@/session';
import { color } from '@/theme/tokens';

// The main screens. Photos is the only one built so far (Albums and Box come
// in Tasks 13–14): the tab bar stays hidden until there is a second tab.
export default function TabsLayout() {
  const { state } = useSession();
  if (state !== 'ready') return <Redirect href="/" />;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: { display: 'none' },
        sceneStyle: { backgroundColor: color.ground },
      }}
    >
      <Tabs.Screen name="photos" options={{ title: 'Photos' }} />
    </Tabs>
  );
}
