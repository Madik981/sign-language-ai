import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const envPython = resolve(
  'apps/ml/.venv',
  process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python',
);
const system = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
function run(command, args) {
  const child = spawnSync(command, args, { stdio: 'inherit' });
  if (child.error) console.error(child.error.message);
  if (child.status !== 0) process.exit(child.status ?? 1);
}
const [action, ...args] = process.argv.slice(2);
if (action === 'setup') {
  if (!existsSync(envPython)) run(system, ['-m', 'venv', 'apps/ml/.venv']);
  run(envPython, ['-m', 'pip', 'install', '--timeout', '120', '-r', 'apps/ml/requirements.txt']);
} else if (action === 'pack' || action === 'pull') {
  run(existsSync(envPython) ? envPython : system, ['scripts/media.py', action, ...args]);
} else {
  const python = process.env.QOLYM_ML_PYTHON || envPython;
  if (!existsSync(python)) {
    console.error('Run npm run ml:setup first (Python 3.11–3.13).');
    process.exit(1);
  }
  run(python, ['apps/ml/server.py']);
}
