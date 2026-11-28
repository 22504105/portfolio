// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const prettierConfig = require('eslint-config-prettier');

module.exports = defineConfig([
  expoConfig,
  prettierConfig,
  {
    ignores: [
      'dist/*',
      '.expo/*',
      'node_modules/*',
      'design/*',
      'supabase/functions/*',
      'coverage/*',
      'android/*',
      'ios/*',
    ],
  },
  {
    rules: {
      // Colours, sizes and spacing come from theme tokens (CLAUDE.md, SPEC §6).
      'no-restricted-syntax': [
        'error',
        {
          selector: 'Literal[value=/^#[0-9a-fA-F]{3,8}$/]',
          message: 'Use theme colour tokens instead of hex literals.',
        },
      ],
    },
  },
  {
    // Token definitions, app config and tests may contain raw hex values.
    files: ['src/theme/**', 'app.config.ts', 'tests/**', '**/*.test.ts', '**/*.test.tsx'],
    rules: { 'no-restricted-syntax': 'off' },
  },
]);
