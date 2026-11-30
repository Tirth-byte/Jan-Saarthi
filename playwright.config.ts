import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  workers: 2,
  use: { baseURL: 'http://localhost:3179', trace: 'retain-on-failure' },
  projects: [{ name: 'Chromium', use: {
    ...devices['Desktop Chrome'],
    launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] },
  } }],
  webServer: {
    command: 'npm run build && tsx tests/browser-server.ts',
    url: 'http://localhost:3179',
    timeout: 35_000,
  },
})
