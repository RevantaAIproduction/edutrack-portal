import { defineConfig, devices } from '@playwright/test'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const root = dirname(fileURLToPath(import.meta.url))
export default defineConfig({
  testDir:'./e2e', fullyParallel:true, reporter:'list', use:{baseURL:process.env.PLAYWRIGHT_BASE_URL||'http://127.0.0.1:4173',trace:'retain-on-failure'},
  projects:[{name:'chromium',use:{...devices['Desktop Chrome'],channel:'msedge'}}],
  webServer:process.env.PLAYWRIGHT_BASE_URL?undefined:{command:`"${process.execPath}" "${resolve(root,'node_modules/vite/bin/vite.js')}" --host 127.0.0.1 --port 4173`,url:'http://127.0.0.1:4173',reuseExistingServer:!process.env.CI},
})
