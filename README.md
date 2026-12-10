# MAXIMALISM — Cloudflare Workers + Turso

Paket migrasi untuk database baru (tidak memindahkan akun lama). Tidak ada data demo atau rahasia di paket ini.

## Deploy dari Windows
1. Backup repository lokal. Ekstrak isi ZIP ke root repository, bukan ke subfolder. Hapus lockfile Bun lama bila ada. Jangan hapus .git.
2. Buka terminal di root repository. Pastikan Node.js LTS dan npm tersedia (`node -v`, `npm -v`).
3. `npm install` lalu `npx wrangler login` dan izinkan akses akun Cloudflare yang memiliki Worker.
4. Pastikan nama Worker di wrangler.jsonc persis sama dengan dashboard. Lima variabel production sudah harus tersedia di Worker: TURSO_DATABASE_URL, TURSO_AUTH_TOKEN, ADMIN_USERNAME, ADMIN_PASSWORD (minimal 16 karakter), API_KEY. Jangan masukkan nilainya ke GitHub. keep_vars mempertahankan variabel dashboard.
5. `npm run deploy`. Buka URL workers.dev yang ditampilkan. Schema dan 12 reward dibuat otomatis pada database kosong. Admin dibuat pada percobaan login pertama. Jika gagal, periksa log `npx wrangler tail` tanpa membagikan rahasia.
6. Commit dan push perubahan (termasuk package-lock.json) setelah memeriksa tidak ada rahasia.

## Uji sebelum publikasi
Beranda dan gambar/CSS, daftar akun uji, login/logout, akses admin dan penolakan pelanggan, tambah pesanan uji, klaim sekali dan klaim ulang, stok voucher uji, tukar reward, saldo dan riwayat, ekspor CSV, API tanpa key harus ditolak. Uji dua klaim/penukaran serentak. Jangan gunakan kode voucher asli sebelum lulus.

## Batasan
Sintaks JS dan smoke test tampilan/config diperiksa; instalasi dependensi, bundling Wrangler, transaksi Turso dan deployment aktual belum diuji. Batas CPU Workers Free dapat menghambat PBKDF2 100.000 iterasi atau impor besar; jangan menurunkan keamanan password untuk mengatasi limit. Password lama scrypt tidak kompatibel. Klaim berdasarkan nomor pesanan dan pendaftaran HP belum memverifikasi kepemilikan; perlu mitigasi sebelum pelanggan nyata. Tidak ada rate limiting login khusus; tambahkan sebelum publikasi. Admin menggunakan secret dashboard saat login; sesi lama tidak otomatis dicabut ketika password diganti. Jangan hubungkan domain sebelum pengujian selesai.

Trigger Cloudflare deployment