/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  // FlashList measures its layout natively; this gives it a 400 x 900 window.
  setupFiles: ['@shopify/flash-list/jestSetup'],
  // jest-expo's list, plus the ESM-only packages @cloudbox/crypto uses.
  transformIgnorePatterns: [
    '/node_modules/(?!(.pnpm|react-native|@react-native|@react-native-community|expo|@expo|@expo-google-fonts|react-navigation|@react-navigation|@scure|@noble|@shopify))',
    '/node_modules/react-native-reanimated/plugin/',
    '/node_modules/@react-native/babel-preset/',
  ],
  // *.box.test.ts run under Vitest against a real boxd (vitest.config.ts).
  testPathIgnorePatterns: ['/node_modules/', '/android/', '/ios/', '\\.box\\.test\\.ts$'],
};
