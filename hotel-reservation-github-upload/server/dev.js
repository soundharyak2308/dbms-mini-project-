import { spawn } from 'node:child_process';

const isWin = process.platform === 'win32';

const api = spawn(process.execPath, ['server/index.js'], { stdio: 'inherit' });
const client = spawn(isWin ? 'npx.cmd' : 'npx', ['vite'], {
  stdio: 'inherit',
  shell: isWin,
});

function shutdown() {
  api.kill();
  client.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
