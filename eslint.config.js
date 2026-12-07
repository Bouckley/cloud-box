import jsxA11y from 'eslint-plugin-jsx-a11y';
import rnA11y from 'eslint-plugin-react-native-a11y';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      'packages/api-client/src/schema.ts',
      '.superpowers/**',
      'e2e/.cache/**',
      'e2e/playwright-report/**',
      'e2e/test-results/**',
      'app/android/**',
      'app/ios/**',
      'app/.expo/**',
      'app/expo-env.d.ts',
      'app/modules/*/android/build/**',
    ],
  },
  ...tseslint.configs.recommended,
  {
    // The phone app's Metro and Jest configs are CommonJS, run by Node.
    files: ['app/*.js'],
    languageOptions: { sourceType: 'commonjs', globals: { ...globals.node } },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  {
    files: ['web/**/*.{ts,tsx}'],
    ...react.configs.flat.recommended,
    ...react.configs.flat['jsx-runtime'],
    languageOptions: {
      ...react.configs.flat.recommended.languageOptions,
      globals: { ...globals.browser },
    },
    settings: { react: { version: 'detect' } },
  },
  {
    files: ['web/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  {
    files: ['web/**/*.tsx'],
    ...jsxA11y.flatConfigs.strict,
  },
  {
    // The phone app: every React Native a11y rule (M3 Task 15), except
    // has-accessibility-hint. Hints are optional on iOS and VoiceOver reads
    // each one aloud, so they go only where a label can't say what happens.
    files: ['app/src/**/*.tsx'],
    plugins: { 'react-native-a11y': rnA11y },
    rules: {
      ...rnA11y.configs.all.rules,
      'react-native-a11y/has-accessibility-hint': 'off',
    },
  },
  {
    // Playwright fixtures destructure an empty object by convention.
    files: ['e2e/**/*.ts'],
    rules: { 'no-empty-pattern': 'off' },
  },
);
