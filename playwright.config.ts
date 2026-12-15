import { defineConfig } from '@playwright/test';

/** Browser tests run against the production build (run "npm run build" first). They use the Edge that is already installed; set PW_CHANNEL=chrome to use Chrome. */
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 45_000,
  expect: { timeout: 8_000 },
  fullyParallel: true,
  workers: 4,
  reporter: [['list'], ['json', { outputFile: '.tmp/e2e-results.json' }]],
  outputDir: '.tmp/e2e',
  use: { baseURL: 'http://localhost:8091', channel: process.env['PW_CHANNEL'] ?? 'msedge', headless: true, viewport: { width: 1440, height: 900 }, acceptDownloads: true, screenshot: 'only-on-failure' },
  webServer: { command: 'node scripts/serve-dist.mjs', url: 'http://localhost:8091', env: { PORT: '8091' }, reuseExistingServer: false },
});
