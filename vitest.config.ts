import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { checkEnv } from './vite.config';

export default defineConfig(({ mode }) => {
  checkEnv(mode);
  return {
    plugins: [react()],
    test: {
      environment: 'jsdom',
      globals: true,
      include: ['tests/unit/**/*.test.{ts,tsx}', 'src/**/*.test.{ts,tsx}'],
      setupFiles: ['tests/unit/setup.ts'],
    },
  };
});
