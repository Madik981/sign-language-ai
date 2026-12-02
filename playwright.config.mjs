import { defineConfig, devices } from '@playwright/test';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const workspace = process.env.QOLYM_E2E_WORKSPACE;
const baseURL = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:3000';
const apiPort = process.env.QOLYM_E2E_API_PORT;
const apiURL = `http://127.0.0.1:${apiPort}`;
const apiModules = fileURLToPath(new URL('apps/api/node_modules', import.meta.url));

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 45_000,
  webServer: workspace
    ? [
        {
          name: 'NestJS',
          command: 'node main.js',
          cwd: join(workspace, 'api'),
          url: `${apiURL}/v1/health`,
          env: {
            NODE_ENV: 'development',
            NODE_PATH: [apiModules, process.env.NODE_PATH].filter(Boolean).join(delimiter),
            PORT: apiPort,
            WEB_ORIGIN: baseURL,
            ML_URL: 'http://127.0.0.1:1',
          },
        },
        {
          name: 'Next.js',
          command: 'npm run dev',
          cwd: join(workspace, 'web'),
          url: `${baseURL}/translate`,
          env: { NODE_ENV: 'development', PORT: new URL(baseURL).port, API_URL: apiURL },
        },
      ]
    : undefined,
  use: {
    ...devices['Desktop Chrome'],
    channel: 'chromium',
    baseURL,
    trace: 'retain-on-failure',
  },
});
