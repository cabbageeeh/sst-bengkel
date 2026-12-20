'use strict';
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const esbuild = require(path.join(root, 'node_modules/vite/node_modules/esbuild'));

/**
 * Strip Knex's 10 unused database dialects so esbuild only bundles better-sqlite3.
 */
function knexSqliteOnlyPlugin() {
  return {
    name: 'knex-sqlite-only',
    setup(build) {
      build.onLoad({ filter: /[\\/]knex[\\/]lib[\\/]dialects[\\/]index\.js$/ }, () => ({
        contents: `
          'use strict';
          const BetterSqlite3 = require('./better-sqlite3');
          function getDialectByNameOrAlias(clientName) {
            if (clientName === 'better-sqlite3' || clientName === 'sqlite3') {
              return BetterSqlite3;
            }
            throw new Error('Unsupported dialect in desktop bundle: ' + clientName);
          }
          module.exports = { getDialectByNameOrAlias };
        `,
        resolveDir: path.join(root, 'node_modules/knex/lib/dialects'),
        loader: 'js',
      }));
    },
  };
}

/**
 * Externalize PdfService from the main server bundle so pdf-lib (~800 KB) is
 * only parsed when the user actually prints/views an SPK PDF.
 */
function lazyPdfServicePlugin() {
  return {
    name: 'lazy-pdf-service',
    setup(build) {
      build.onResolve({ filter: /^\.\.\/services\/PdfService$/ }, () => ({
        path: './pdf-service.bundle.cjs',
        external: true,
      }));
    },
  };
}

/**
 * Build bundled backend files into outDir:
 * - server.bundle.cjs (main HTTP/Inertia/SQLite server)
 * - pdf-service.bundle.cjs (lazy-loaded SPK PDF generator)
 * - migrations.bundle.cjs (static migration runner, only loaded when schema changes)
 */
async function bundleDesktopBackend(outDir) {
  fs.mkdirSync(outDir, { recursive: true });

  const migrationFiles = fs.readdirSync(path.join(root, 'migrations'))
    .filter(name => name.endsWith('.ts'))
    .sort();

  const common = {
    bundle: true,
    platform: 'node',
    target: 'node22',
    format: 'cjs',
    minify: true,
    keepNames: true,
    sourcemap: false,
    logLevel: 'warning',
    external: ['better-sqlite3', 'uWebSockets.js', 'chokidar', 'sqlite3'],
  };

  await Promise.all([
    esbuild.build({
      ...common,
      entryPoints: [path.join(root, 'server.ts')],
      outfile: path.join(outDir, 'server.bundle.cjs'),
      plugins: [knexSqliteOnlyPlugin(), lazyPdfServicePlugin()],
    }),
    esbuild.build({
      ...common,
      entryPoints: [path.join(root, 'app/services/PdfService.ts')],
      outfile: path.join(outDir, 'pdf-service.bundle.cjs'),
    }),
    esbuild.build({
      ...common,
      stdin: {
        contents: [
          `const fs = require('node:fs');`,
          `const path = require('node:path');`,
          `const knex = require('knex');`,
          `const Database = require('better-sqlite3');`,
          `const migrationEntries = [`,
          ...migrationFiles.map(
            name => `  [${JSON.stringify(name)}, () => require(${JSON.stringify('./migrations/' + name)})],`
          ),
          `];`,
          `const migrationMap = new Map(migrationEntries);`,
          `const SCHEMA_VERSION = migrationEntries.length;`,
          `async function runPendingMigrations(database, backupDir) {`,
          `  const db = knex({ client: 'better-sqlite3', connection: { filename: database }, useNullAsDefault: true });`,
          `  try {`,
          `    const source = {`,
          `      getMigrations: () => Promise.resolve(migrationEntries.map(([name]) => name)),`,
          `      getMigrationName: name => name,`,
          `      getMigration: name => migrationMap.get(name)(),`,
          `    };`,
          `    const [, pending] = await db.migrate.list({ migrationSource: source });`,
          `    if (pending.length && fs.existsSync(database) && fs.statSync(database).size > 0) {`,
          `      fs.mkdirSync(backupDir, { recursive: true });`,
          `      const connection = new Database(database);`,
          `      try { await connection.backup(path.join(backupDir, 'before-update-' + Date.now() + '.sqlite3')); }`,
          `      finally { connection.close(); }`,
          `    }`,
          `    if (pending.length) {`,
          `      await db.migrate.latest({ migrationSource: source });`,
          `    }`,
          `  } finally {`,
          `    await db.destroy();`,
          `  }`,
          `  const conn = new Database(database);`,
          `  try { conn.pragma('user_version = ' + SCHEMA_VERSION); }`,
          `  finally { conn.close(); }`,
          `}`,
          `module.exports = { SCHEMA_VERSION, runPendingMigrations };`,
        ].join('\n'),
        resolveDir: root,
        loader: 'js',
      },
      outfile: path.join(outDir, 'migrations.bundle.cjs'),
      plugins: [knexSqliteOnlyPlugin()],
    }),
  ]);

  fs.writeFileSync(
    path.join(outDir, 'schema-version.json'),
    JSON.stringify({ version: migrationFiles.length })
  );

  return { migrationCount: migrationFiles.length };
}

module.exports = { bundleDesktopBackend };

if (require.main === module) {
  const outArgIndex = process.argv.indexOf('--out-dir');
  const outDir = outArgIndex >= 0
    ? path.resolve(process.argv[outArgIndex + 1])
    : path.join(root, 'build');
  const t0 = Date.now();
  bundleDesktopBackend(outDir)
    .then(({ migrationCount }) => {
      console.log(`Bundled desktop backend (${migrationCount} migrations) to ${outDir} in ${Date.now() - t0} ms`);
    })
    .catch(error => {
      console.error('Failed to bundle desktop backend:', error);
      process.exit(1);
    });
}
