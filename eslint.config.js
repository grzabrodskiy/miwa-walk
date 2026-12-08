import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'node_modules'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  prettier,
  {
    languageOptions: { globals: { ...globals.browser } },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  {
    // The simulation must stay deterministic and renderer-agnostic:
    // no PixiJS, no DOM, no wall-clock time, no Math.random.
    files: ['src/sim/**/*.ts', 'src/core/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: ['pixi.js', '@/view/*', '@/scenes/*', '@/app/*', '@/input/*'] },
      ],
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Use the seeded Rng from core/Rng.' },
        { object: 'Date', property: 'now', message: 'Sim time comes from the fixed-step clock.' },
        {
          object: 'performance',
          property: 'now',
          message: 'Sim time comes from the fixed-step clock.',
        },
      ],
    },
  },
);
