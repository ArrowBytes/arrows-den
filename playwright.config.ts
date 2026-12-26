import { defineConfig, devices } from '@playwright/test';

/** Runs against the production build: `npm run build` first. */
const gpu = {
  launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] },
  channel: 'chromium',
};
export default defineConfig({
  testDir: 'tests/browser',
  timeout: 45_000,
  workers: 3,
  reporter: [['list']],
  use: { baseURL: 'http://127.0.0.1:4174', trace: 'retain-on-failure' },
  webServer: {
    command: 'node tests/browser/serve.mjs',
    url: 'http://127.0.0.1:4174',
    reuseExistingServer: false,
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 }, ...gpu } },
    // A window taller than it is wide, as when the browser sits beside something else.
    {
      name: 'tall',
      use: { viewport: { width: 740, height: 930 }, ...gpu },
      grep: /whole table|accessibility/,
    },
    { name: 'phone', use: { ...devices['Pixel 7'], ...gpu } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] }, grep: /@webkit/ },
  ],
});
