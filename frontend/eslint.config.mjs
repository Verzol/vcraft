import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const eslintConfig = [
  // src/components/arc is vendored Arc UI source (shadcn registry); it is type-checked, not linted.
  { ignores: ['.next/**', 'node_modules/**', 'next-env.d.ts', 'src/components/arc/**'] },
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Slot components keep their props signature before the owner implements them.
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
];

export default eslintConfig;
