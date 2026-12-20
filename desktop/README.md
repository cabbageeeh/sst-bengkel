# Membuka SST Bengkel di Windows

Untuk laptop tanpa Node.js (atau instalasi mandiri yang paling cepat), gunakan installer di `release/SST-Bengkel-Setup-1.2.0-x64.exe` yang dijelaskan di [INSTALL-WINDOWS.md](INSTALL-WINDOWS.md).

## Launcher lokal di folder proyek

Klik dua kali `SST Bengkel.exe` di folder proyek. Launcher native Windows akan:
- Langsung menampilkan splash screen saat server lokal belum menyala.
- Menyalakan server backend hasil bundle (`build/server.bundle.cjs`) secara langsung tanpa PowerShell dan tanpa proses Node ganda.
- Membuka aplikasi pada jendela Chrome atau Edge tanpa kolom alamat (`--app=`).

Data tetap menggunakan database proyek saat ini (`dev.sqlite3`). Setelah mengubah kode sumber, perbarui bundle dengan:

```powershell
npm run desktop:bundle
```

Untuk membangun ulang `SST Bengkel.exe` lokal:

```powershell
& 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe' /nologo /platform:x64 /optimize+ /target:winexe /reference:System.Windows.Forms.dll /reference:System.Drawing.dll /reference:System.Web.Extensions.dll '/win32icon:public\images\sst-bengkel.ico' '/out:SST Bengkel.exe' '.\desktop\SstDesktopApp.cs'
```

Opsi baris perintah pada `SST Bengkel.exe`:
- `--prewarm` — menyalakan server diam-diam di background tanpa membuka jendela.
- `--stop` — menghentikan server lokal yang sedang berjalan.

## Membangun installer mandiri (v1.2.0)

Pasang dependensi proyek dan Inno Setup 6.4.3 pada mesin pembuat, lalu jalankan dengan Node.js 22:

```powershell
npm run desktop:build
```

Atau secara eksplisit:

```powershell
node desktop/build-installer.cjs --node-root 'C:\path\node22' --iscc 'C:\path\Inno Setup 6\ISCC.exe'
```

Installer dan checksum SHA-256 dibuat di `release/` (tidak masuk Git). Backend dibundel dengan `esbuild` menjadi satu file utama (`app/server.bundle.cjs`) + modul PDF lazy-load (`app/pdf-service.bundle.cjs`) + migrasi terpisah (`app/migrations.bundle.cjs`), sehingga payload hanya membawa 2 modul native (`better-sqlite3` dan `uWebSockets.js`) alih-alih ribuan file `node_modules`.

## Pengujian paket (data uji terisolasi di `tmp/`)

```powershell
& '.\tmp\installer-build\payload\runtime\node.exe' tests/desktop-package.cjs
```
