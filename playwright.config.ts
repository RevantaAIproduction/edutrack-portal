import { defineConfig, devices } from '@playwright/test'
export default defineConfig({
  testDir:'./e2e', fullyParallel:true, reporter:'list', use:{baseURL:process.env.PLAYWRIGHT_BASE_URL||'http://127.0.0.1:4173',trace:'retain-on-failure'},
  projects:[{name:'chromium',use:{...devices['Desktop Chrome'],channel:'msedge'}}],
  webServer:process.env.PLAYWRIGHT_BASE_URL?undefined:{command:process.platform==='win32'?'.\\node_modules\\.bin\\vite.cmd --host 127.0.0.1 --port 4173':'./node_modules/.bin/vite --host 127.0.0.1 --port 4173',url:'http://127.0.0.1:4173',reuseExistingServer:!process.env.CI,timeout:30_000},
})
