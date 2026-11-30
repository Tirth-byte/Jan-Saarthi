import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  workers: 2,
  use: { baseURL: 'http://localhost:3179', trace: 'retain-on-failure' },
  projects: [{ name: 'Chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npm run build && npm start',
    env: { NODE_ENV: 'production', PORT: '3179', DB_PATH: ':memory:' },
    url: 'http://localhost:3179',
    timeout: 35_000,
  },
})
