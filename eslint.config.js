import js from '@eslint/js';
import pluginQuery from '@tanstack/eslint-plugin-query';
import eslintConfigPrettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const noWorkerInClient = {
  group: ['**/worker/**', '../worker/**', '../../worker/**'],
  message: 'Client code must not import Worker runtime code directly.',
};
const noClientInWorker = {
  group: ['**/client/**', '../client/**', '../../client/**', 'react', 'react-dom'],
  message: 'Worker code must not import client/React modules.',
};
// Applies inside a module: another module is reachable only through its index.ts.
const noModuleInternals = {
  regex: '^(\\.\\./)+(?!(components|lib|routes|test)/)[^./][^/]*/.+|(^|/)modules/[^/]+/.+',
  message: "Import another module only through its index.ts, for example '../customers'.",
};
const noModules = {
  regex: '(^|/)modules(/|$)',
  message: 'Shared code must not depend on a module. Move the code into that module instead.',
};

const noInterpolatedSql = {
  selector:
    "CallExpression[callee.property.name='prepare'] > TemplateLiteral[expressions.length>0]",
  message: 'Do not build SQL from strings. Use ?1 placeholders with .bind(...).',
};
const sqlOnlyInRepository = {
  selector: "CallExpression[callee.property.name='prepare']",
  message: "Write SQL only in a module's repository.ts.",
};

export default tseslint.config(
  {
    ignores: ['dist/**', '.cloudflare/**', 'coverage/**', '.agents/**', '.impeccable/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...pluginQuery.configs['flat/recommended'],
  {
    files: ['src/client/**/*.{ts,tsx}'],
    languageOptions: {
      globals: globals.browser,
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      'no-restricted-imports': [
        'error',
        {
          patterns: [noWorkerInClient],
        },
      ],
    },
  },
  {
    files: ['src/client/components/ui/**/*.{ts,tsx}'],
    rules: {
      'react-refresh/only-export-components': 'off',
    },
  },
  {
    files: ['src/client/modules/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [noWorkerInClient, noModuleInternals] }],
    },
  },
  {
    files: ['src/client/{components,lib}/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [noWorkerInClient, noModules] }],
    },
  },
  {
    files: ['src/client/lib/api.ts'],
    rules: {
      'no-restricted-imports': 'off',
    },
  },
  {
    files: ['src/worker/**/*.ts'],
    languageOptions: {
      globals: globals.worker,
    },
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [noClientInWorker],
        },
      ],
    },
  },
  {
    files: ['src/worker/modules/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [noClientInWorker, noModuleInternals] }],
    },
  },
  {
    files: ['src/worker/lib/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [noClientInWorker, noModules] }],
    },
  },
  {
    files: ['src/worker/**/*.ts'],
    ignores: ['src/worker/**/*.test.ts', 'src/worker/test/**'],
    rules: {
      'no-restricted-syntax': ['error', noInterpolatedSql, sqlOnlyInRepository],
    },
  },
  {
    files: ['src/worker/modules/*/repository.ts'],
    rules: {
      'no-restricted-syntax': ['error', noInterpolatedSql],
    },
  },
  {
    // The runtime can cancel work that nothing waits for once the response is sent.
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.client.json', './tsconfig.worker.json'],
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-floating-promises': 'error',
    },
  },
  {
    files: ['src/shared/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/client/**', '**/worker/**', 'react', 'react-dom', 'hono'],
              message: 'Shared code must remain runtime-agnostic.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['scripts/**/*.{mjs,ts}', '*.config.{js,ts}'],
    languageOptions: {
      globals: globals.node,
    },
  },
  eslintConfigPrettier,
);
