import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import pg from 'pg';

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL('..', import.meta.url));
const scratch = join(root, '.local');
const playwright = require.resolve('@playwright/test/cli');
const args = process.argv.slice(2);

let interrupted;
for (const [signal, status] of [
  ['SIGINT', 130],
  ['SIGTERM', 143],
]) {
  process.once(signal, () => {
    interrupted = { signal, status };
  });
}

async function run(command, args, env = process.env) {
  if (interrupted) throw new Error('Browser test interrupted');
  const child = spawn(command, args, { cwd: root, env, stdio: 'inherit' });
  const forward = () => {
    if (process.platform !== 'win32') child.kill(interrupted.signal);
  };
  process.once('SIGINT', forward);
  process.once('SIGTERM', forward);
  try {
    const [status, signal] = await once(child, 'close');
    if (status !== 0) throw new Error(`${command} exited with ${signal ?? status}`);
  } finally {
    process.removeListener('SIGINT', forward);
    process.removeListener('SIGTERM', forward);
  }
}

async function openDatabase(url) {
  const client = new pg.Client({ connectionString: String(url), connectionTimeoutMillis: 3000 });
  try {
    await client.connect();
    return client;
  } catch (error) {
    await client.end();
    throw error;
  }
}

async function connectPostgres(url) {
  try {
    return await openDatabase(url);
  } catch (error) {
    const port = url.searchParams.getAll('port').at(-1) || url.port;
    if (!['ECONNREFUSED', '57P03'].includes(error.code) || port !== '2345') throw error;
    console.log('Starting local PostgreSQL with Docker Compose…');
    await run('docker', ['compose', 'up', '-d', '--wait', 'db']);
    return openDatabase(url);
  }
}

async function freePort() {
  const server = createServer();
  const listening = once(server, 'listening');
  server.listen(0, '127.0.0.1');
  await listening;
  const { port } = server.address();
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  return port;
}

async function runIsolated() {
  const postgres = new URL('postgresql://qolym@127.0.0.1:2345/postgres');
  postgres.password = process.env.POSTGRES_PASSWORD ?? 'qolym_local';
  const databaseURL = new URL(process.env.DATABASE_URL ?? postgres);
  const host = databaseURL.searchParams.getAll('host').at(-1) || databaseURL.hostname;
  if (
    !['postgres:', 'postgresql:'].includes(databaseURL.protocol) ||
    !['127.0.0.1', 'localhost', '[::1]', '::1'].includes(host)
  ) {
    throw new Error('The browser test requires a local PostgreSQL server in DATABASE_URL');
  }
  databaseURL.pathname = '/postgres';
  const admin = await connectPostgres(databaseURL);
  const database = `qolym_e2e_${randomUUID().replaceAll('-', '')}`;
  let created = false;
  let workspace;
  try {
    await admin.query(`CREATE DATABASE ${database}`);
    created = true;
    databaseURL.pathname = `/${database}`;
    const env = { ...process.env, DATABASE_URL: String(databaseURL) };
    console.log('Preparing a temporary PostgreSQL database…');
    await run(process.execPath, ['scripts/migrate.mjs'], env);

    await mkdir(scratch, { recursive: true });
    workspace = await mkdtemp(join(scratch, 'e2e-'));
    const api = join(workspace, 'api');
    const web = join(workspace, 'web');
    await mkdir(web);
    // Next.js compiles the test app separately from an already running dev server.
    for (const path of ['src', 'public', 'package.json', 'next.config.ts', 'tsconfig.json']) {
      await cp(join(root, 'apps', 'web', path), join(web, path), { recursive: true });
    }
    await run(process.execPath, [
      require.resolve('typescript/bin/tsc'),
      '-p',
      'apps/api/tsconfig.json',
      '--outDir',
      api,
    ]);

    const apiPort = await freePort();
    let webPort;
    do {
      webPort = await freePort();
    } while (webPort === apiPort);
    await run(process.execPath, [playwright, 'test', ...args], {
      ...env,
      QOLYM_E2E_WORKSPACE: workspace,
      QOLYM_E2E_API_PORT: String(apiPort),
      E2E_BASE_URL: `http://127.0.0.1:${webPort}`,
    });
  } finally {
    try {
      if (created) await admin.query(`DROP DATABASE ${database} WITH (FORCE)`);
    } finally {
      await admin.end();
      if (workspace && dirname(resolve(workspace)) === scratch) {
        await rm(workspace, { recursive: true, force: true, maxRetries: 3 });
      }
    }
  }
}

try {
  const envFile = join(root, '.env');
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  if (args.some((arg) => ['--list', '--help', '-h', '--version', '-V'].includes(arg))) {
    await run(process.execPath, [playwright, 'test', ...args]);
  } else {
    if (!existsSync(chromium.executablePath())) {
      console.log('Installing Chromium for Playwright…');
      await run(process.execPath, [playwright, 'install', '--no-shell', 'chromium']);
    }
    if (process.env.E2E_BASE_URL) {
      await run(process.execPath, [playwright, 'test', ...args]);
    } else {
      await runIsolated();
    }
  }
} catch (error) {
  console.error(`E2E: ${error.message}`);
  process.exitCode = 1;
} finally {
  if (interrupted) process.exitCode = interrupted.status;
}
