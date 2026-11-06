import type { ConfigContext, ExpoConfig } from 'expo/config';

// iPhone is the product; Android exists only as the local test bed (ADR 0011).
// Permission strings come from the M3 Copy table (docs/plans/M3.md).
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Cloud Box',
  slug: 'cloud-box',
  version: '0.3.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'cloudbox',
  userInterfaceStyle: 'light',
  ios: {
    bundleIdentifier: 'com.bouckley.cloudbox',
    supportsTablet: false,
    infoPlist: {
      NSCameraUsageDescription:
        'Cloud Box uses the camera only to scan the code from your computer.',
      NSPhotoLibraryUsageDescription:
        'Cloud Box backs up your photos and videos to your own box at home.',
      NSLocalNetworkUsageDescription: 'Cloud Box looks for your box on your home Wi-Fi.',
      NSBonjourServices: ['_https._tcp'],
      UIBackgroundModes: ['fetch', 'processing'],
      BGTaskSchedulerPermittedIdentifiers: ['com.expo.modules.backgroundtask.processing'],
      ITSAppUsesNonExemptEncryption: false,
      // No plain-HTTP loads: the box is pinned HTTPS (ADR 0011). Local
      // networking lets the app reach cloudbox.local and, in development
      // builds, Metro on the home Wi-Fi.
      NSAppTransportSecurity: { NSAllowsArbitraryLoads: false, NSAllowsLocalNetworking: true },
    },
  },
  android: {
    package: 'com.bouckley.cloudbox',
    adaptiveIcon: {
      backgroundColor: '#E6F1EB',
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
  },
  plugins: [
    'expo-router',
    [
      'expo-splash-screen',
      { backgroundColor: '#F4F4F1', image: './assets/images/splash-icon.png', imageWidth: 76 },
    ],
    'expo-secure-store',
    'react-native-libsodium',
    // The local backup index (ids, hashes and flags only; ADR 0011).
    'expo-sqlite',
    // The overnight backup (iOS BGTaskScheduler; ADR 0011).
    'expo-background-task',
    [
      'expo-camera',
      {
        cameraPermission: 'Cloud Box uses the camera only to scan the code from your computer.',
        // Scanning only: no microphone, no recording.
        microphonePermission: false,
        recordAudioAndroid: false,
      },
    ],
    [
      'expo-media-library',
      {
        photosPermission: 'Cloud Box backs up your photos and videos to your own box at home.',
        // The app never saves into the library.
        savePhotosPermission: false,
        isAccessMediaLocationEnabled: true,
      },
    ],
  ],
  experiments: { typedRoutes: true, reactCompiler: true },
  owner: 'bouckley',
  extra: {
    e2e: process.env.EXPO_PUBLIC_E2E === '1',
    eas: { projectId: '2e603855-d1e3-4e96-8571-f2c976e95903' },
  },
});
