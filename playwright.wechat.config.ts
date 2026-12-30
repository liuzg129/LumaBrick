import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'tests/minigame',
  outputDir: '.local/wechat-results',
  testMatch: '**/*.minigame.ts',
  projects: [{ name: 'wechat' }],
  workers: 1,
  use: { channel: process.env.BROWSER_CHANNEL || 'chrome' },
})
