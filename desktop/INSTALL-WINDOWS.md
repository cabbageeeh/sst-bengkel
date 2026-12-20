# SST Bengkel untuk Windows

Installer: SST-Bengkel-Setup-1.2.0-x64.exe

1. Salin installer ke laptop Windows 10/11 64-bit.
2. Jalankan installer, lalu ikuti petunjuknya.
   - Centang **Buat shortcut di Desktop** agar mudah diakses.
   - Centang **Siapkan server otomatis saat Windows menyala** agar saat pertama kali membuka SST Bengkel setelah laptop menyala, aplikasi terbuka secara instan.
3. Klik **SST Bengkel** untuk membuka aplikasi. Node.js sudah disertakan; tidak perlu memasang Node.js, menjalankan npm, atau membuka terminal.

## Pembaruan Versi 1.2.0

- **Startup jauh lebih cepat (tanpa PowerShell & backend ter-bundle):** Launcher native Windows langsung menjalankan server yang sudah dibundel menjadi satu file (tanpa membaca ribuan file `node_modules`), dan hanya memuat modul PDF saat mencetak SPK.
- **Layar loading (Splash Screen):** Tampilan loading muncul seketika saat aplikasi dimulai dari kondisi dingin.
- **Prewarm otomatis saat Windows menyala (opsional):** Menyiapkan server secara diam-diam di background saat login Windows sehingga bukaan pertama langsung terbuka instan.
- **Upgrade aman:** Untuk memperbarui versi lama (1.1.x), jalankan installer ini ke folder instalasi yang sama. Database pengguna tetap tersimpan aman di folder data.

Aplikasi menggunakan jendela Chrome atau Microsoft Edge yang sudah tersedia di Windows (dengan pembaca PDF bawaan untuk pratinjau cetak SPK & invoice secara offline). Browser default akan digunakan jika keduanya tidak ditemukan. Setiap laptop menyimpan datanya sendiri; tidak ada sinkronisasi antar laptop.

## Penyimpanan data

Instalasi baru dimulai dengan data kosong. Installer tidak berisi data pelanggan atau database dari laptop pembuat installer.

Database: `%LOCALAPPDATA%\SSTBengkel\bengkel.sqlite3`
Log: `%LOCALAPPDATA%\SSTBengkel\logs`
Backup sebelum perubahan struktur database: `%LOCALAPPDATA%\SSTBengkel\backups`

Program dipasang di `%LOCALAPPDATA%\Programs\SSTBengkel`. Folder data terpisah dari folder program. Update dan uninstall tidak menghapus database pengguna.

Server lokal tetap menyala setelah jendela ditutup agar bukaan berikutnya instan. Untuk menghentikannya, tutup jendela aplikasi dan pilih **"Hentikan server SST Bengkel"** di Start Menu.

## Memindahkan data

Tutup jendela SST Bengkel dan hentikan server di kedua laptop sebelum menyalin database. Simpan salinan database tujuan terlebih dahulu. Salin file `bengkel.sqlite3` dari folder data laptop asal ke folder data laptop tujuan. Jika masih ada file `bengkel.sqlite3-wal` atau `bengkel.sqlite3-shm`, jangan menyalin database dengan Explorer; lakukan backup SQLite terlebih dahulu untuk memastikan data terakhir ikut tersimpan.

## Catatan distribusi

Installer belum ditandatangani dengan sertifikat penerbit. Windows mungkin menampilkan penerbit tidak dikenal. Verifikasi asal file sebelum menjalankan installer.
