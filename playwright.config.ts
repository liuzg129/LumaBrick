import { defineConfig } from '@playwright/test'

const dev = 'http://127.0.0.1:5180'
const preview = 'http://127.0.0.1:4180'

export default defineConfig({
  testDir: 'tests',
  workers: 1,
  use: {
    channel: process.env.BROWSER_CHANNEL || 'chrome',
    screenshot: 'only-on-failure',
  },
  webServer: [
    { command: 'npm run dev -- --host 127.0.0.1 --port 5180 --strictPort', url: dev },
    {
      command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 4180 --strictPort',
      url: preview,
    },
  ],
  projects: [
    { name: 'dev', use: { baseURL: dev } },
    { name: 'preview', testIgnore: '**/*.dev.spec.ts', use: { baseURL: preview } },
  ],
})
