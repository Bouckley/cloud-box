import { defineConfig } from 'vitest/config';

// Only the app's tests against a real boxd (built with the sim tag by
// @cloudbox/testbox); everything else runs under Jest.
export default defineConfig({
  test: {
    include: ['src/**/*.box.test.ts'],
    testTimeout: 120_000,
    hookTimeout: 180_000,
  },
});
