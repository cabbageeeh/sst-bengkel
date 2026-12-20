'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { bundleDesktopBackend } = require('./bundle-server.cjs');

const root = path.resolve(__dirname, '..');
process.chdir(root);

function arg(name) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : null;
}

const nodeRoot = arg('--node-root') || path.dirname(process.execPath);
const node = path.join(nodeRoot, 'node.exe');
const version = execFileSync(node, ['-p', 'process.versions.node'], { encoding: 'utf8' }).trim();
if (!version.startsWith('22.')) {
  throw Error('Build installer menggunakan Node.js 22: --node-root <folder Node.js 22>');
}

const staging = path.join(root, 'tmp/installer-build');
const payload = path.join(staging, 'payload');
const release = path.join(root, 'release');
const desktopVersion = '1.2.0';

if (!staging.startsWith(root + path.sep)) throw Error('Invalid build directory');

function copyDirClean(src, dest) {
  fs.cpSync(src, dest, { recursive: true });
}

(async () => {
  fs.rmSync(staging, { recursive: true, force: true });
  fs.mkdirSync(payload, { recursive: true });
  fs.mkdirSync(release, { recursive: true });

  const run = (file, args) => execFileSync(file, args, { cwd: root, stdio: 'inherit', windowsHide: true });
  const icon = path.join(root, 'public/images/sst-bengkel.ico');
  if (!fs.existsSync(icon)) {
    throw Error('Ikon belum dibuat. Jalankan powershell -ExecutionPolicy Bypass -File desktop/build-icon.ps1');
  }

  console.log('Building production frontend and bundled backend...');
  run(node, [path.join(root, 'node_modules/vite/bin/vite.js'), 'build', '--outDir', path.join(payload, 'dist')]);
  const { migrationCount } = await bundleDesktopBackend(path.join(payload, 'app'));
  console.log(`Bundled server + lazy PDF + ${migrationCount} migrations.`);

  copyDirClean(path.join(root, 'public'), path.join(payload, 'public'));

  console.log('Collecting minimal native runtime dependencies...');
  // Only native addons and their tiny loader helpers are needed outside the esbuild bundle.
  const bsqlSrc = path.join(root, 'node_modules/better-sqlite3');
  const bsqlDest = path.join(payload, 'node_modules/better-sqlite3');
  fs.mkdirSync(path.join(bsqlDest, 'build/Release'), { recursive: true });
  fs.copyFileSync(path.join(bsqlSrc, 'package.json'), path.join(bsqlDest, 'package.json'));
  fs.copyFileSync(path.join(bsqlSrc, 'LICENSE'), path.join(bsqlDest, 'LICENSE'));
  copyDirClean(path.join(bsqlSrc, 'lib'), path.join(bsqlDest, 'lib'));
  fs.copyFileSync(
    path.join(bsqlSrc, 'build/Release/better_sqlite3.node'),
    path.join(bsqlDest, 'build/Release/better_sqlite3.node')
  );

  for (const helper of ['bindings', 'file-uri-to-path']) {
    copyDirClean(path.join(root, 'node_modules', helper), path.join(payload, 'node_modules', helper));
  }

  // uWebSockets.js: copy only package metadata, JS entrypoint, and the exact ABI native binary.
  const abi = execFileSync(node, ['-p', 'process.versions.modules'], { encoding: 'utf8' }).trim();
  const uwsSrc = path.join(root, 'node_modules/uWebSockets.js');
  const uwsDest = path.join(payload, 'node_modules/uWebSockets.js');
  const uwsBinary = `uws_win32_x64_${abi}.node`;
  if (!fs.existsSync(path.join(uwsSrc, uwsBinary))) {
    throw Error(`Binary uWebSockets.js tidak ditemukan untuk ABI ${abi}: ${uwsBinary}`);
  }
  fs.mkdirSync(uwsDest, { recursive: true });
  for (const file of ['package.json', 'uws.js', 'LICENSE', uwsBinary]) {
    if (fs.existsSync(path.join(uwsSrc, file))) {
      fs.copyFileSync(path.join(uwsSrc, file), path.join(uwsDest, file));
    }
  }

  fs.mkdirSync(path.join(payload, 'runtime'), { recursive: true });
  for (const file of ['node.exe', 'LICENSE']) {
    fs.copyFileSync(path.join(nodeRoot, file), path.join(payload, 'runtime', file));
  }

  fs.copyFileSync(path.join(__dirname, 'installer/bootstrap.cjs'), path.join(payload, 'bootstrap.cjs'));
  fs.copyFileSync(path.join(__dirname, 'INSTALL-WINDOWS.md'), path.join(payload, 'PANDUAN.txt'));
  fs.writeFileSync(
    path.join(payload, 'package.json'),
    JSON.stringify({ name: 'sst-bengkel-desktop', version: desktopVersion, private: true })
  );

  console.log('Compiling native Windows desktop launcher (with splash screen, no PowerShell)...');
  const csc = path.join(process.env.WINDIR || 'C:/Windows', 'Microsoft.NET/Framework64/v4.0.30319/csc.exe');
  run(csc, [
    '/nologo',
    '/platform:x64',
    '/optimize+',
    '/define:INSTALLED_MODE',
    '/target:winexe',
    '/reference:System.Windows.Forms.dll',
    '/reference:System.Drawing.dll',
    '/reference:System.Web.Extensions.dll',
    `/win32icon:${icon}`,
    `/out:${path.join(payload, 'SST Bengkel.exe')}`,
    path.join(__dirname, 'SstDesktopApp.cs'),
  ]);

  // Verify bundled native modules load with the bundled Node runtime.
  run(path.join(payload, 'runtime/node.exe'), [
    '-e',
    `require(${JSON.stringify(path.join(payload, 'node_modules/uWebSockets.js'))});` +
      `const DB=require(${JSON.stringify(path.join(payload, 'node_modules/better-sqlite3'))});` +
      `new DB(':memory:').close();console.log('Bundled native modules OK');`,
  ]);

  if (process.argv.includes('--prepare-only')) {
    console.log('Payload prepared: ' + payload);
    process.exit(0);
  }

  const iscc = arg('--iscc') || path.join(root, 'tmp/installer-tools/InnoSetup643/ISCC.exe');
  if (!fs.existsSync(iscc)) {
    throw Error('Inno Setup compiler belum ditemukan. Gunakan --iscc <path ISCC.exe>. Payload sudah dibuat: ' + payload);
  }

  console.log('Compiling installer...');
  run(iscc, [
    '/Qp',
    `/DAppVersion=${desktopVersion}`,
    `/DPayloadDir=${payload}`,
    `/DReleaseDir=${release}`,
    path.join(__dirname, 'installer.iss'),
  ]);

  const installer = path.join(release, `SST-Bengkel-Setup-${desktopVersion}-x64.exe`);
  const checksum = require('node:crypto').createHash('sha256').update(fs.readFileSync(installer)).digest('hex');
  fs.writeFileSync(installer + '.sha256', checksum + '  ' + path.basename(installer) + '\n');
  fs.copyFileSync(path.join(__dirname, 'INSTALL-WINDOWS.md'), path.join(release, 'PANDUAN-INSTALASI.txt'));
  console.log('Installer completed: ' + installer);
})().catch(error => {
  console.error(error);
  process.exit(1);
});
