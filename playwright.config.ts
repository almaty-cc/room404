import { defineConfig } from '@playwright/test';

const base = { baseURL: 'http://localhost:4173/', hasTouch: true, isMobile: true, deviceScaleFactor: 2 } as const;

export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  workers: 2,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4173/' },
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173/',
    reuseExistingServer: true,
    timeout: 180_000,
  },
  projects: [
    { name: 'm360', use: { ...base, viewport: { width: 360, height: 640 } } },
    { name: 'm390', use: { ...base, viewport: { width: 390, height: 844 } } },
    { name: 'm430', use: { ...base, viewport: { width: 430, height: 932 } } },
  ],
});
