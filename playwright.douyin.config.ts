import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'tests/minigame',
  outputDir: '.local/douyin-results',
  testMatch: '**/*.minigame.ts',
  projects: [{ name: 'douyin' }],
  workers: 1,
  use: { channel: process.env.BROWSER_CHANNEL || 'chrome' },
})
