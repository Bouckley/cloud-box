import { Redirect, Tabs } from 'expo-router';
import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSession } from '@/session';
import { tabsFor, useMode } from '@/settings';
import { color, space } from '@/theme/tokens';
import { AlbumsIcon, BoxIcon, PhotosIcon } from '@/ui/icons';

/** The active tab's icon sits in a green-tint pill: a shape cue, not colour alone (DESIGN.md). */
function TabIcon({ focused, icon }: { focused: boolean; icon: (stroke: string) => ReactElement }) {
  return (
    <View style={[styles.pill, focused && styles.pillOn]}>
      {icon(focused ? color.safeStrong : color.ink2)}
    </View>
  );
}

// The main screens. Simple mode hides Box (doc 12); Files joins in M4.
export default function TabsLayout() {
  const { state } = useSession();
  const { mode } = useMode();
  const shown = tabsFor(mode);
  if (state !== 'ready') return <Redirect href="/" />;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: color.ground },
        tabBarActiveTintColor: color.safeStrong,
        tabBarInactiveTintColor: color.ink2,
        tabBarStyle: {
          backgroundColor: color.surface,
          borderTopColor: color.line,
          borderTopWidth: StyleSheet.hairlineWidth,
        },
        tabBarLabelStyle: { fontSize: 13, fontWeight: '600' },
        tabBarItemStyle: { minHeight: 48, paddingTop: space[1] },
      }}
    >
      <Tabs.Screen
        name="photos"
        options={{
          title: 'Photos',
          tabBarAccessibilityLabel: 'Photos',
          tabBarIcon: ({ focused }) => (
            <TabIcon focused={focused} icon={(s) => <PhotosIcon size={24} stroke={s} />} />
          ),
        }}
      />
      <Tabs.Screen
        name="albums"
        options={{
          title: 'Albums',
          tabBarAccessibilityLabel: 'Albums',
          tabBarIcon: ({ focused }) => (
            <TabIcon focused={focused} icon={(s) => <AlbumsIcon size={24} stroke={s} />} />
          ),
        }}
      />
      <Tabs.Screen
        name="box"
        options={{
          title: 'Box',
          tabBarAccessibilityLabel: 'Box',
          href: shown.includes('box') ? undefined : null,
          tabBarIcon: ({ focused }) => (
            <TabIcon focused={focused} icon={(s) => <BoxIcon size={24} stroke={s} />} />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  pill: { paddingHorizontal: 14, paddingVertical: 2, borderRadius: 999 },
  pillOn: { backgroundColor: color.safeTint },
});
