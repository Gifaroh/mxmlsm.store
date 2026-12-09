# mxmlsm rewards

Program loyalitas untuk toko **mxmlsm** yang berjualan di Shopee dan TikTok.
Pelanggan membuat akun (username + password), memasukkan nomor pesanan, mendapat poin
dari varian produk, lalu menukar poin dengan **kode redeem Shopee** yang langsung tampil
di website. Nomor HP tetap privat: hanya terlihat oleh pemilik akun dan admin.

## Cara menjalankan

Butuh [Bun](https://bun.sh) (tersedia di Freebuff Desktop).

```bash
cd "G:/Drive Saya/MAXIMALISM/FF"
ADMIN_USERNAME=admin ADMIN_PASSWORD=passwordpilihanAnda bun server.js
```

Buka http://127.0.0.1:3000
Port lain: `PORT=4000 bun server.js`.
Hapus `data/mxmlsm.db` untuk mengulang dari data contoh.

## Akun pelanggan

- `/daftar`: username (3–20 huruf/angka/titik/garis bawah), nama (opsional), nomor HP,
  password minimal 8 karakter.
- `/masuk`: username + password. Sesi disimpan di cookie `HttpOnly` selama 30 hari.
- `/keluar`: keluar dari akun.
- Satu nomor HP hanya untuk satu akun, dan satu username hanya untuk satu akun.
- Nomor HP di halaman ditampilkan tersamar (`0812•••••432`).
- Password disimpan sebagai hash scrypt dengan salt. Password asli tidak disimpan.
- Halaman `/poin` (Poin & Reward) terbuka untuk umum dan menjadi menu kedua di header,
  di samping Beranda. Klaim poin dan penukaran reward butuh akun yang sudah masuk.
- Akun contoh: username `demo`, password `demo1234`, HP `081234567890`.
  Hapus akun ini sebelum toko dipakai sungguhan.

## Panel admin

Admin memakai halaman masuk yang sama dengan pelanggan, yaitu `/masuk`.
Bedanya hanya peran akun: akun admin langsung dibawa ke `/admin`, akun pelanggan ke
`/poin`. Menu di header juga berbeda, jadi panel toko tidak tercampur dengan
halaman pelanggan.

Isi username dan password admin lewat variabel lingkungan:

```bash
ADMIN_USERNAME=pemilik ADMIN_PASSWORD=rahasia-panel bun server.js
```

- `ADMIN_USERNAME` bawaan: `admin`. Hanya huruf, angka, titik, garis bawah (3–20 karakter).
- `ADMIN_PASSWORD` bawaan: `mxmlsm-admin`. Ganti sebelum website dibuka ke publik.
- Saat server mulai, akun admin dibuat atau diperbarui otomatis dari dua variabel itu.
  Jadi ganti password cukup dengan mengganti `ADMIN_PASSWORD` lalu jalankan ulang server.
- Username admin tidak bisa didaftarkan pelanggan lewat `/daftar`.
- Admin keluar lewat tombol "Keluar" yang sama di header. Sesi berlaku 30 hari.
- Akun pelanggan yang membuka `/admin` mendapat halaman 403, bukan data toko.

## Aturan poin

| Produk | Poin per botol |
| --- | --- |
| Deodorant 1 Liter | 1 |
| Deodorant 100 ml | 0,75 |
| Deodorant 60 ml | 0,5 |

Poin dari pesanan = jumlah botol × poin varian. Contoh: 1 × 1 L + 2 × 100 ml = 2,5 poin.

Tier: Silver 0 · Gold 5 · Platinum 15 · Diamond 30 poin (dari total poin).
Bonus tier menambah poin saat klaim: Gold +5%, Platinum +10%, Diamond +15%.

Semua angka ada di `config.js`.

## Cara kerja klaim

1. Admin mengunggah data pesanan (CSV atau tempel dari Excel) di `/admin`.
2. Pelanggan mendaftar di `/daftar`, lalu masuk.
3. Pelanggan membuka `/poin`, mengisi nomor pesanan di bagian "Klaim poin". Nomor HP diambil dari akun.
4. Sistem mencari nomor pesanan. Kalau ada dan belum diklaim, poin masuk ke akun itu.
5. Setiap nomor pesanan hanya bisa diklaim satu kali, dan hanya oleh satu akun.

## Format CSV pesanan

```
nomor_pesanan,deodorant_1l,deodorant_100ml,deodorant_60ml
250901MXA1B2C,1,2,0
250902MXB7C3D,0,3,0
```

- Data pesanan hanya dikenali dari nomor pesanan dan jumlah produk. Kolom lain tidak perlu.
- Satu nomor pesanan hanya bisa diklaim satu kali. Setelah diklaim, nomor itu ditolak untuk seterusnya.
- Bisa juga tempel tabel dari Excel (pemisah tab) langsung ke kotak teks.
- Judul kolom tidak wajib. Kalau ada, urutan kolom boleh berbeda.
- Unduh contoh: http://127.0.0.1:3000/admin/template-pesanan.csv

## Kode redeem Shopee

Reward memakai stok kode redeem. Unggah di `/admin`, satu baris satu kode:

```
SHP10K-L5M8-9NP3,rp10000
SHP1K-A2B4-7CD1,rp1000
```

Kategori memakai nominal rupiah: `rp1000`, `rp2500`, `rp4000`, `rp6000`,
`rp10000`, `rp14000`, `rp15000`, `rp20000`, `rp30000`.

Reward dibagi per tier (lihat `config.js`). Tiap tier punya 3 pilihan:

| Tier | Pilihan penukaran |
| --- | --- |
| Silver | 10 poin = Rp10.000 · 5 poin = Rp4.000 · 2 poin = Rp1.000 |
| Gold | 13 poin = Rp15.000 · 6 poin = Rp6.000 · 3 poin = Rp2.500 |
| Platinum | 20 poin = Rp30.000 · 10 poin = Rp14.000 · 5 poin = Rp6.000 |
| Diamond | 10 poin = Rp30.000 · 5 poin = Rp20.000 · 3 poin = Rp10.000 |

Pelanggan hanya bisa menukar reward pada tier yang sudah dicapai. Reward tier di bawahnya
juga terbuka. Kalau tier belum tercapai, tombol tukar nonaktif dan server menolak penukaran.
Saat pelanggan menukar poin, sistem mengambil satu kode yang belum terpakai
dengan kategori yang sama, lalu menampilkannya di halaman Klaim Poin (`/klaim`).
Kalau stok habis, tombol tukar otomatis nonaktif.

## API untuk integrasi

Bila ingin menyambungkan sistem order sendiri, kirim POST JSON:

```bash
curl -X POST http://127.0.0.1:3000/api/pesanan \
  -H "content-type: application/json" \
  -d '{"nomor_pesanan":"250910MXK1A2B","deodorant_1l":1,"deodorant_100ml":2,"deodorant_60ml":0}'
```

Bisa juga kirim array pesanan sekaligus. Kalau variabel `API_KEY` diisi saat
menjalankan server, header `x-api-key` wajib sama:

```bash
API_KEY=rahasia bun server.js
```

## Data contoh

Pesanan: `250901MXA1B2C` (2,5 poin, HP 081234567890), `250902MXB7C3D` (1,5 poin),
`250903MXC4E8F` (2,25 poin), `250904MXD9F1G`, `250905MXE2H5J`, `250906MXF6K3L`,
`250907MXG8M7N`, `250908MXH1P9Q`, dan `250909MXJ4R2S` (sudah diklaim).

Nomor HP contoh: `081234567890`.

## Struktur

```
server.js        server HTTP (Bun.serve), rute, akun, sesi, API
views.js         template HTML halaman umum (termasuk masuk/daftar)
views-akun.js    halaman pelanggan: klaim poin + kode redeem, riwayat pesanan
db.js            skema SQLite, akun + password hash, sesi, import CSV, logika poin
config.js        varian produk, poin, tier, maskHp
Halaman: /       beranda
         /poin   poin per produk dan reward
         /klaim  klaim nomor pesanan + kode redeem Anda
         /riwayat pesanan yang sudah diklaim
         /admin  panel toko (khusus admin)
public/          style.css, logo.png, produk/ (gambar produk)
assets/          logo asli dari pemilik toko
data/mxmlsm.db   database (dibuat otomatis)
```

## Sebelum dipakai untuk toko

1. Ganti data contoh dengan data pesanan asli.
2. Isi stok kode redeem Shopee yang asli.
3. Sesuaikan daftar reward, poin, dan tier di `config.js`. Tabel `reward` mengikuti
   daftar itu setiap server mulai.
4. Set `ADMIN_USERNAME` dan `ADMIN_PASSWORD` yang kuat, lalu hapus akun contoh `demo` dari tabel `akun`.
5. Pakai HTTPS (lewat reverse proxy) saat website dibuka ke publik, supaya password
   dan cookie sesi tidak lewat jaringan tanpa enkripsi.
6. Simpan `data/mxmlsm.db` di tempat yang di-backup.
