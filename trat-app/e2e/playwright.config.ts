// End-to-end tests in a real browser, against a mocked /api/agent. Not part of `npm run build` (Vercel has no browser).
// First time on a machine: npx playwright install chromium. Then: npm run test:e2e
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  timeout: 30_000,
  retries: 0,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4319', trace: 'retain-on-failure', launchOptions: process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM, args: ['--no-sandbox', '--headless=shell'] } : {} },
  // In core.spec.ts sign-in stays off: the Supabase variables are blanked so the app runs on this device only.
  webServer: [
    { command: 'npx vite --port 4319 --strictPort', cwd: '..', url: 'http://localhost:4319', reuseExistingServer: false, env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' } },
    // The signed-in tests use a practice copy of the whole site with stand-ins for Supabase and the AI. See server.mjs.
    { command: 'npx vite build --outDir .practice && node e2e/server.mjs', cwd: '..', url: 'http://localhost:4320', reuseExistingServer: false, env: { VITE_SUPABASE_URL: 'http://localhost:4320', VITE_SUPABASE_ANON_KEY: 'practice' } },
  ],
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    { name: 'tablet', use: { ...devices['Desktop Chrome'], viewport: { width: 768, height: 1024 } } },
    { name: 'phone', use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
  ],
});
