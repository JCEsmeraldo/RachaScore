import { defineConfig, devices } from '@playwright/test'
import { E2E } from './e2e/dados'

// e2e no tamanho de celular contra um Supabase local em Docker.
// Antes: npx supabase start --workdir e2e (ver e2e/README.md).
const PORTA = 5179

export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/global-setup.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 120_000,
  reporter: [['list']],
  use: {
    ...devices['iPhone 13'],
    browserName: 'chromium',
    baseURL: `http://localhost:${PORTA}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: `npx vite --port ${PORTA} --strictPort`,
    url: `http://localhost:${PORTA}`,
    reuseExistingServer: false,
    // variáveis do processo têm prioridade sobre o .env: o app aponta pro banco local
    env: { VITE_SUPABASE_URL: E2E.url, VITE_SUPABASE_ANON_KEY: E2E.anonKey },
  },
})
