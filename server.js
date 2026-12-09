import {
  listRewards,
  listPesanan,
  listPesananPelanggan,
  listPelanggan,
  getPelanggan,
  listVoucher,
  listKodeRedeem,
  stokKategori,
  statistik,
  klaimPoin,
  tukarReward,
  tambahPesanan,
  importPesanan,
  importKodeRedeem,
  buatAkun,
  masukAkun,
  buatSesi,
  akunDariSesi,
  hapusSesi,
  pastikanAdmin,
  DURASI_SESI,
} from './db.js';
import {
  homePage,
  poinPage,
  adminPage,
  authPage,
  forbiddenPage,
  notFoundPage,
} from './views.js';
import { klaimPage, riwayatPage } from './views-akun.js';

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const PUBLIC = new URL('./public/', import.meta.url);
const API_KEY = process.env.API_KEY || '';

const html = (body, status = 200) =>
  new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8' } });

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });

async function formData(req) {
  try {
    const fd = await req.formData();
    return Object.fromEntries(fd.entries());
  } catch {
    return {};
  }
}

function asset(pathname) {
  const rel = pathname.replace(/^\/+/, '');
  if (!rel || !/^[a-zA-Z0-9._/-]+$/.test(rel) || rel.includes('..')) return null;
  return Bun.file(new URL(rel, PUBLIC));
}

// ---- cookie dan sesi ----
function cookie(req, nama) {
  const raw = req.headers.get('cookie') || '';
  for (const bagian of raw.split(';')) {
    const [k, ...v] = bagian.trim().split('=');
    if (k === nama) return decodeURIComponent(v.join('='));
  }
  return '';
}

const cookieSesi = (token, detik = DURASI_SESI) =>
  `sesi=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${detik}`;

const lihat = (lokasi, setCookie = '') =>
  new Response(null, { status: 303, headers: setCookie ? { location: lokasi, 'set-cookie': setCookie } : { location: lokasi } });

// hanya izinkan alamat lokal, jangan sampai jadi open redirect
const alamatAman = (s) => {
  const t = String(s || '');
  return t.startsWith('/') && !t.startsWith('//') && !t.includes('\\') ? t : '/poin';
};

// ---- akun admin ----
// Admin masuk lewat halaman /masuk yang sama dengan pelanggan. Bedanya hanya peran
// di tabel akun: peran 'admin' membuka /admin/*, peran 'pelanggan' tidak.
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
if (ADMIN_PASSWORD.length < 16 || !API_KEY) throw new Error('Set ADMIN_PASSWORD (16+ chars) and API_KEY');

{
  const hasil = (await pastikanAdmin({ username: ADMIN_USERNAME, password: ADMIN_PASSWORD }));
  if (!hasil.ok) throw new Error(hasil.pesan);
}

const isAdmin = (akun) => akun?.peran === 'admin';
const berandaAkun = (akun) => (isAdmin(akun) ? '/admin' : '/poin');

// pesan singkat untuk halaman admin setelah aksi POST
let flash = null;
const setFlash = (pesan, ok, galat = []) => {
  flash = { pesan, ok, galat };
};
const ambilFlash = () => {
  const f = flash;
  flash = null;
  return f || {};
};

async function renderAdmin(q = {}, user = null) {
  const f = ambilFlash();
  return html(
    adminPage({
      user,
      pesanan: (await listPesanan()),
      pelanggan: (await listPelanggan()),
      redeem: (await listKodeRedeem()),
      stats: (await statistik()),
      pesan: f.pesan || q.pesan || '',
      ok: f.ok ?? q.ok === '1',
      galat: f.galat || [],
    })
  );
}

// Halaman Poin & Reward: satu halaman untuk info poin per produk, reward,
// klaim nomor pesanan, dan kode redeem milik pelanggan yang sedang masuk.
async function renderPoin(akun, { pesan = '', ok = false, error = '', result = null, values = {} } = {}) {
  const stok = {};
  for (const r of (await listRewards())) stok[r.kategori] = (await stokKategori(r.kategori));
  const pelanggan = akun && !isAdmin(akun) ? (await getPelanggan(akun.hp)) : null;
  return html(
    poinPage({
      user: akun,
      pelanggan,
      rewards: (await listRewards()),
      vouchers: pelanggan ? (await listVoucher(akun.hp)) : [],
      pesanan: pelanggan ? (await listPesananPelanggan(akun.hp)) : [],
      stok,
      pesan,
      ok,
      error,
      result,
      values,
    })
  );
}

// Halaman pelanggan yang dipisah: klaim poin (dengan kode redeem) dan riwayat pesanan.
async function renderKlaim(akun, { pesan = '', ok = false, error = '', result = null, values = {} } = {}) {
  const pelanggan = (await getPelanggan(akun.hp));
  return html(
    klaimPage({ user: akun, pelanggan, vouchers: (await listVoucher(akun.hp)), pesan, ok, error, result, values })
  );
}

async function renderRiwayat(akun) {
  const pelanggan = (await getPelanggan(akun.hp));
  return html(riwayatPage({ user: akun, pelanggan, pesanan: (await listPesananPelanggan(akun.hp)) }));
}

const server = Bun.serve({
  port: PORT,
  hostname: HOST,
  async fetch(req) {
    const url = new URL(req.url);
    const path = url.pathname;
    const method = req.method;
    try {
      const tokenSesi = cookie(req, 'sesi');
      const user = (await akunDariSesi(tokenSesi));
      if (method === 'POST' && !path.startsWith('/api/') && req.headers.get('sec-fetch-site') === 'cross-site') return new Response('Forbidden', {status:403});
      if (path === '/style.css' || path === '/logo.png' || path.startsWith('/produk/')) {
        const file = asset(path);
        if (file && (await file.exists())) return new Response(file);
        return new Response('Not found', { status: 404 });
      }

      if (path === '/' && method === 'GET') {
        return html(homePage({ user }));
      }

      // ---- akun: daftar, masuk, keluar ----
      if (path === '/daftar' && method === 'GET') {
        if (user) return lihat(berandaAkun(user));
        return html(authPage({ mode: 'daftar', user }));
      }

      if (path === '/daftar' && method === 'POST') {
        const data = await formData(req);
        if (String(data.username || '').trim().toLowerCase() === ADMIN_USERNAME.toLowerCase())
          return html(
            authPage({
              mode: 'daftar',
              error: 'Username ini dipakai sistem. Pilih username lain.',
              values: { username: '', nama: data.nama, hp: data.hp },
            })
          );
        const hasil = (await buatAkun({
          username: data.username,
          nama: data.nama,
          hp: data.hp,
          password: data.password,
          ulangi: data.ulangi,
        }));
        if (!hasil.ok)
          return html(
            authPage({
              mode: 'daftar',
              error: hasil.pesan,
              values: { username: data.username, nama: data.nama, hp: data.hp },
            })
          );
        const token = (await buatSesi(hasil.akun.id));
        return lihat('/poin', cookieSesi(token));
      }

      if (path === '/masuk' && method === 'GET') {
        if (user) return lihat(berandaAkun(user));
        return html(authPage({ mode: 'masuk', user }));
      }

      if (path === '/masuk' && method === 'POST') {
        const data = await formData(req);
        const hasil = (await masukAkun({ username: data.username, password: data.password }));
        if (!hasil.ok)
          return html(authPage({ mode: 'masuk', error: hasil.pesan, values: { username: data.username } }));
        const token = (await buatSesi(hasil.akun.id));
        const next = url.searchParams.get('next') || '';
        const tujuan = isAdmin(hasil.akun)
          ? next.startsWith('/admin')
            ? alamatAman(next)
            : '/admin'
          : alamatAman(next);
        return lihat(tujuan, cookieSesi(token));
      }

      if (path === '/keluar' && method === 'POST') {
        (await hapusSesi(tokenSesi));
        return lihat('/', cookieSesi('', 0));
      }

      // ---- poin & reward (terbuka untuk umum, aksi butuh masuk) ----
      if (path === '/poin' && method === 'GET') {
        return await renderPoin(user, {
          pesan: url.searchParams.get('pesan') || '',
          ok: url.searchParams.get('ok') === '1',
        });
      }

      if (path === '/poin/klaim' && method === 'POST') {
        if (!user) return lihat('/masuk?next=/klaim');
        if (isAdmin(user)) return lihat('/admin');
        const data = await formData(req);
        const hasil = (await klaimPoin(data.nomor, user.hp));
        if (!hasil.ok) return await renderKlaim(user, { error: hasil.pesan, values: { nomor: data.nomor } });
        return await renderKlaim(user, { result: hasil });
      }

      if (path === '/poin/tukar' && method === 'POST') {
        if (!user) return lihat('/masuk?next=/poin');
        if (isAdmin(user)) return lihat('/admin');
        const data = await formData(req);
        const hasil = (await tukarReward(user.hp, data.reward_id));
        const q = new URLSearchParams(
          hasil.ok
            ? { ok: '1', pesan: `${hasil.reward.nama} berhasil ditukar. Lihat kode di halaman Klaim Poin.` }
            : { ok: '0', pesan: hasil.pesan }
        );
        return lihat(`${hasil.ok ? '/klaim' : '/poin'}?${q}`);
      }

      // ---- halaman pelanggan terpisah: klaim, kode redeem, riwayat ----
      if (path === '/klaim' && method === 'GET') {
        if (!user) return lihat('/masuk?next=/klaim');
        if (isAdmin(user)) return lihat('/admin');
        return await renderKlaim(user, {
          pesan: url.searchParams.get('pesan') || '',
          ok: url.searchParams.get('ok') !== '0',
        });
      }

      // kode redeem sekarang satu halaman dengan klaim poin
      if (path === '/kode') return lihat('/klaim');

      if (path === '/riwayat' && method === 'GET') {
        if (!user) return lihat('/masuk?next=/riwayat');
        if (isAdmin(user)) return lihat('/admin');
        return await renderRiwayat(user);
      }

      // alamat lama: Reward Saya sekarang ada di halaman Klaim Poin
      if (path === '/reward-saya' || path === '/reward-saya/tukar') return lihat('/klaim');

      // ---- panel admin ----
      // alamat lama: /admin/masuk sekarang memakai halaman /masuk yang sama
      if (path === '/admin/masuk') return lihat('/masuk?next=/admin');

      if (path.startsWith('/admin') && path !== '/admin/template-pesanan.csv') {
        if (!user) return lihat('/masuk?next=/admin');
        if (!isAdmin(user)) return html(forbiddenPage({ user }), 403);
      }

      if (path === '/admin' && method === 'GET') {
        return await renderAdmin(
          {
            pesan: url.searchParams.get('pesan') || '',
            ok: url.searchParams.get('ok') || '',
          },
          user
        );
      }

      if (path === '/admin/template-pesanan.csv') {
        const csv = [
          'nomor_pesanan,deodorant_1l,deodorant_100ml,deodorant_60ml',
          '250901MXA1B2C,1,2,0',
          '250902MXB7C3D,0,3,0',
          '250903MXC4E8F,2,0,1',
        ].join('\n');
        return new Response(csv, {
          headers: {
            'content-type': 'text/csv; charset=utf-8',
            'content-disposition': 'attachment; filename="contoh-pesanan-mxmlsm.csv"',
          },
        });
      }

      if (path === '/admin/export/pelanggan.csv' || path === '/admin/export/pesanan.csv') {
        const csv = (judul, baris) => [judul, ...baris].map((r) => r.join(',')).join('\n');
        let isi;
        let nama;
        if (path.includes('pelanggan')) {
          isi = csv(
            ['nomor_hp', 'nama', 'poin_aktif', 'total_poin', 'tier', 'jumlah_pesanan', 'terakhir_aktif'],
            (await listPelanggan()).map((p) => [
              p.hp,
              p.nama || '',
              p.poin,
              p.total_poin,
              (p.total_poin >= 30 ? 'Diamond' : p.total_poin >= 15 ? 'Platinum' : p.total_poin >= 5 ? 'Gold' : 'Silver'),
              p.jumlah_pesanan,
              (p.diperbarui_pada || '').slice(0, 10),
            ])
          );
          nama = 'database-pelanggan-mxmlsm.csv';
        } else {
          isi = csv(
            ['nomor_pesanan', 'deodorant_1l', 'deodorant_100ml', 'deodorant_60ml', 'poin', 'status', 'hp_klaim', 'tanggal'],
            (await listPesanan(10000)).map((p) => [
              p.nomor,
              p.qty_1l,
              p.qty_100ml,
              p.qty_60ml,
              p.poin,
              p.status,
              p.hp_klaim || '',
              (p.diklaim_pada || p.dibuat_pada || '').slice(0, 10),
            ])
          );
          nama = 'data-pesanan-mxmlsm.csv';
        }
        return new Response(isi, {
          headers: {
            'content-type': 'text/csv; charset=utf-8',
            'content-disposition': `attachment; filename="${nama}"`,
          },
        });
      }

      if (path === '/admin/pesanan/upload' && method === 'POST') {
        const data = await formData(req);
        let teks = String(data.teks || '');
        const file = data.file;
        if (file && typeof file === 'object' && typeof file.text === 'function') {
          const isi = await file.text();
          if (isi.trim()) teks = isi;
        }
        if (!teks.trim()) {
          setFlash('Tidak ada data. Pilih file CSV atau tempel data pesanan.', false);
          return lihat('/admin');
        }
        const hasil = (await importPesanan(teks));
        setFlash(
          hasil.ditambah
            ? `${hasil.ditambah} pesanan masuk, ${hasil.dilewati} baris dilewati.`
            : `Tidak ada pesanan baru. ${hasil.dilewati} baris dilewati.`,
          hasil.ditambah > 0,
          hasil.galat || []
        );
        return lihat('/admin');
      }

      if (path === '/admin/pesanan' && method === 'POST') {
        const data = await formData(req);
        const hasil = (await tambahPesanan(data));
        setFlash(hasil.ok ? `Pesanan ${hasil.nomor} ditambahkan.` : hasil.pesan, hasil.ok);
        return lihat('/admin');
      }

      if (path === '/admin/redeem/upload' && method === 'POST') {
        const data = await formData(req);
        const hasil = (await importKodeRedeem(data.teks));
        setFlash(
          hasil.ditambah ? `${hasil.ditambah} kode redeem disimpan, ${hasil.dilewati} dilewati.` : hasil.pesan || 'Tidak ada kode baru.',
          hasil.ditambah > 0,
          hasil.galat || []
        );
        return lihat('/admin');
      }

      // ---- API untuk sistem lain (opsional) ----
      if (path === '/api/pesanan' && method === 'POST') {
        if (!API_KEY || req.headers.get('x-api-key') !== API_KEY)
          return json({ ok: false, pesan: 'API key salah.' }, 401);
        let body;
        try {
          body = await req.json();
        } catch {
          return json({ ok: false, pesan: 'Body harus JSON.' }, 400);
        }
        const daftar = Array.isArray(body) ? body : [body];
        const hasil = await Promise.all(daftar.map(async (p) => {
          const r = (await tambahPesanan({
            nomor: p.nomor_pesanan || p.nomor,
            qty_1l: p.deodorant_1l ?? p.qty_1l,
            qty_100ml: p.deodorant_100ml ?? p.qty_100ml,
            qty_60ml: p.deodorant_60ml ?? p.qty_60ml,
          }));
          return { nomor: p.nomor_pesanan || p.nomor, ...r };
        }));
        const sukses = hasil.filter((h) => h.ok).length;
        return json({ ok: sukses > 0, masuk: sukses, total: hasil.length, hasil }, sukses ? 200 : 400);
      }

      if (path === '/favicon.ico') return Response.redirect(`${url.origin}/logo.png`, 302);

      return html(notFoundPage(), 404);
    } catch (err) {
      console.error(err);
      return html(
        `<!doctype html><meta charset="utf-8"><body style="background:#f9f9f7;color:#2e2e2e;font-family:system-ui;padding:40px"><h1>Ada kesalahan</h1><p>Coba lagi sebentar.</p><a href="/" style="color:#c2521f">Beranda</a></body>`,
        500
      );
    }
  },
});

console.log(`mxmlsm rewards siap di http://${HOST}:${server.port}`);
console.log(
  `Panel admin: http://${HOST}:${server.port}/admin · masuk lewat /masuk dengan username "${ADMIN_USERNAME}" dan password ${process.env.ADMIN_PASSWORD ? 'dari ADMIN_PASSWORD' : 'bawaan, segera ganti'}`
);
