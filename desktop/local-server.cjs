'use strict';
// Fast single-process desktop server runner for the local project launcher.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '..');
process.chdir(root);

const logDir = path.join(root, 'tmp/desktop');
fs.mkdirSync(logDir, { recursive: true });

if (process.env.SST_LOG_FILE) {
  const logFile = process.env.SST_LOG_FILE;
  fs.mkdirSync(path.dirname(logFile), { recursive: true });
  const writeLog = (level, args) => {
    try {
      const line = `${new Date().toISOString()} [${level}] ${args.map(a => (a instanceof Error ? a.stack || a.message : String(a))).join(' ')}\n`;
      fs.appendFileSync(logFile, line);
    } catch {}
  };
  const origLog = console.log.bind(console);
  const origError = console.error.bind(console);
  console.log = (...args) => { writeLog('INFO', args); try { origLog(...args); } catch {} };
  console.error = (...args) => { writeLog('ERROR', args); try { origError(...args); } catch {} };
}

const bundleEntry = path.join(root, 'build/server.bundle.cjs');
const viewsEntry = path.join(root, 'dist/views/inertia.html');
if (!fs.existsSync(bundleEntry) || !fs.existsSync(viewsEntry)) {
  console.error('Build SST Bengkel belum tersedia. Jalankan npm run build atau node desktop/bundle-server.cjs terlebih dahulu.');
  process.exit(1);
}

const readyFile = path.join(logDir, 'running.json');
const instance = crypto.randomUUID();

// Force compiled production assets while keeping .env DB_CONNECTION & PORT intact.
process.env.NODE_ENV = 'production';
process.env.SST_DESKTOP = '1';
process.env.SST_INSTANCE_ID = instance;

function removeReadyFile() {
  try {
    if (JSON.parse(fs.readFileSync(readyFile, 'utf8')).instance === instance) {
      fs.unlinkSync(readyFile);
    }
  } catch {}
}
process.on('exit', removeReadyFile);

(async () => {
  await require(bundleEntry).serverReady;
  const port = parseInt(process.env.PORT, 10) || 5555;
  const state = {
    pid: process.pid,
    instance,
    url: `http://127.0.0.1:${port}`,
    root,
  };
  const tempFile = path.join(logDir, `running-${process.pid}.tmp`);
  fs.writeFileSync(tempFile, JSON.stringify(state));
  fs.renameSync(tempFile, readyFile);
  console.log('SST Bengkel local server ready:', state.url);
})().catch(error => {
  console.error('Gagal menjalankan server SST Bengkel:', error);
  process.exit(1);
});
