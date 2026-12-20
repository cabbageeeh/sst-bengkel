'use strict';
// Production entry point for the installed desktop app.
// All writable files live outside the installation directory.
const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const crypto = require('node:crypto');

const root = __dirname;
process.chdir(root);

const dataDir = process.env.SST_DATA_DIR || path.join(process.env.LOCALAPPDATA, 'SSTBengkel');
fs.mkdirSync(dataDir, { recursive: true });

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

const database = path.join(dataDir, 'bengkel.sqlite3');
const readyFile = path.join(dataDir, 'running.json');
const instance = crypto.randomUUID();

Object.assign(process.env, {
  NODE_ENV: 'production',
  DB_CONNECTION: 'production',
  SST_DESKTOP: '1',
  SST_DATABASE_PATH: database,
  SST_INSTANCE_ID: instance,
  TITLE: 'SST Bengkel',
});

const Database = require('better-sqlite3');

function removeReadyFile() {
  try {
    if (JSON.parse(fs.readFileSync(readyFile, 'utf8')).instance === instance) {
      fs.unlinkSync(readyFile);
    }
  } catch {}
}
process.on('exit', removeReadyFile);

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.on('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const port = probe.address().port;
      probe.close(error => (error ? reject(error) : resolve(port)));
    });
  });
}

function needsMigration(expectedVersion) {
  if (!fs.existsSync(database) || fs.statSync(database).size === 0) {
    return true;
  }
  const conn = new Database(database, { readonly: true });
  try {
    const currentVersion = Number(conn.pragma('user_version', { simple: true }) || 0);
    return currentVersion !== expectedVersion;
  } catch {
    return true;
  } finally {
    conn.close();
  }
}

(async () => {
  const schemaMeta = JSON.parse(fs.readFileSync(path.join(root, 'app/schema-version.json'), 'utf8'));
  const expectedVersion = Number(schemaMeta.version || 0);

  if (needsMigration(expectedVersion)) {
    const { runPendingMigrations } = require('./app/migrations.bundle.cjs');
    await runPendingMigrations(database, path.join(dataDir, 'backups'));
  }

  process.env.PORT = String(await freePort());
  await require('./app/server.bundle.cjs').serverReady;

  const state = {
    pid: process.pid,
    instance,
    url: `http://127.0.0.1:${process.env.PORT}`,
    root,
    database,
  };
  const tempFile = path.join(dataDir, `running-${process.pid}.tmp`);
  fs.writeFileSync(tempFile, JSON.stringify(state));
  fs.renameSync(tempFile, readyFile);
  console.log('SST Bengkel ready:', state.url);
})().catch(error => {
  console.error(error);
  process.exit(1);
});
