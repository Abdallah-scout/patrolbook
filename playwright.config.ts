import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'e2e', workers: 1,
  use: { baseURL: 'http://127.0.0.1:4455', channel: 'chrome', viewport: { width: 412, height: 860 }, locale: 'en-GB' },
  webServer: { command: 'npx vite preview --port 4455 --host 127.0.0.1 --strictPort', url: 'http://127.0.0.1:4455', reuseExistingServer: false },
})
