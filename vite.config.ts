import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// base './' — относительные пути, работает на GitHub Pages под любым именем репозитория.
export default defineConfig({
  base: './',
  plugins: [react()],
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
