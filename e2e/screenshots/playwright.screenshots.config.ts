import { defineConfig } from '@playwright/test'

/** Regenerates the store screenshots and the demo footage with `pnpm screenshots`. */
export default defineConfig({
  reporter: 'list',
  testDir: '.',
  testMatch: '*.screenshots.ts',
  timeout: 180_000,
  use: {
    contextOptions: { deviceScaleFactor: 2, locale: 'en-US', timezoneId: 'UTC', viewport: { height: 600, width: 800 } },
  },
  workers: 1,
})
