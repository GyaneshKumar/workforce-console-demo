import { defineConfig } from 'vitest/config';

// Front-end unit tests only. Gateway tests run with `npm run test:gateway`.
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    environment: 'node',
  },
});
