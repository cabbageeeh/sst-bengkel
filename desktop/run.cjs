const { execFileSync, spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const entry = path.join(root, 'build/server.js');
const views = path.join(root, 'dist/views/inertia.html');

function listFiles(target) {
  if (!fs.existsSync(target)) return [];
  const stat = fs.statSync(target);
  if (stat.isFile()) return [target];
  return fs.readdirSync(target, { withFileTypes: true })
    .flatMap(item => listFiles(path.join(target, item.name)));
}

function ensureFreshBuild() {
  const sources = [
    'server.ts', 'knexfile.ts', 'vite.config.mjs', 'package-lock.json',
    'app', 'routes', 'type', 'resources/js', 'resources/views',
  ].flatMap(item => listFiles(path.join(root, item)));
  const outputs = [entry, views];
  const missingOutput = outputs.some(file => !fs.existsSync(file));
  const newestSource = Math.max(...sources.map(file => fs.statSync(file).mtimeMs));
  const oldestOutput = missingOutput
    ? 0
    : Math.min(...outputs.map(file => fs.statSync(file).mtimeMs));

  if (missingOutput || newestSource > oldestOutput) {
    console.log('Memperbarui build SST Bengkel...');
    execFileSync(process.execPath, [path.join(root, 'node_modules/typescript/bin/tsc'), '--pretty', 'false'], {
      cwd: root,
      stdio: 'inherit',
      windowsHide: true,
    });
    execFileSync(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), 'build'], {
      cwd: root,
      stdio: 'inherit',
      windowsHide: true,
    });
  }
}

try {
  ensureFreshBuild();
} catch (error) {
  console.error('Build SST Bengkel gagal diperbarui:', error.message);
  process.exit(1);
}

if (!fs.existsSync(entry) || !fs.existsSync(views)) {
  console.error('Build SST Bengkel belum tersedia.');
  process.exit(1);
}

process.chdir(root);
const child = spawn(process.execPath, ['-r', 'dotenv/config', entry], {
  cwd: root,
  env: { ...process.env, NODE_ENV: 'production' },
  stdio: 'inherit',
  windowsHide: true,
});

child.on('error', error => {
  console.error('Gagal menjalankan server SST Bengkel:', error);
  process.exitCode = 1;
});
child.on('exit', code => {
  process.exitCode = code ?? 0;
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => child.kill(signal));
}
