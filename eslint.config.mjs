import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      'node_modules/**',
      'android/**',
      'ios/**',
      '.expo/**',
      'plugins/**',
      'jest.config.js',
      'index.js',
    ],
  },
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.ts', 'src/**/*.tsx', 'tests/**/*.ts', 'tests/**/*.tsx'],
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
  {
    // OD-006 / APPLICATION_ARCHITECTURE Rule 2: Pure Domain Isolation
    files: ['src/**/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'react', message: 'Domain modules must stay pure TypeScript.' },
            { name: 'react-native', message: 'Domain modules must not depend on React Native.' },
            { name: 'zustand', message: 'Domain modules must not import Zustand session store.' },
            { name: 'expo-sqlite', message: 'Domain modules must not import SQLite drivers.' },
            { name: 'expo-file-system', message: 'Domain modules must not import filesystem adapters.' },
            { name: 'expo-secure-store', message: 'Domain modules must not import secure storage.' },
            { name: 'expo-notifications', message: 'Domain modules must not import notification APIs.' },
          ],
          patterns: [
            {
              group: ['@database/*', '@infra/*', '@app/*', '@navigation/*', '@features/*/repositories/*'],
              message: 'Domain layer cannot depend on infrastructure, database, or repository modules.',
            },
          ],
        },
      ],
    },
  },
  {
    // OD-006 / APPLICATION_ARCHITECTURE Rule 1: Presentation Isolation (Screens cannot import repositories directly)
    files: ['src/features/**/screens/**/*.tsx', 'src/features/**/screens/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@features/*/repositories/*', '**/repositories/*', '@database/*'],
              message: 'Presentation screens must call use-cases/hooks rather than repositories or raw DB.',
            },
          ],
        },
      ],
    },
  }
);
