import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { TIERS, tierFor, tierIndex, hitungPoin, round2, REWARDS, KATEGORI_REWARD } from './config.js';

import { createClient } from '@libsql/client';
import { AsyncLocalStorage } from 'node:async_hooks';
const url = process.env.TURSO_DATABASE_URL;
const authToken = process.env.TURSO_AUTH_TOKEN;
if (!url || !authToken) throw new Error('Turso configuration missing');
const client = createClient({ url, authToken });
const context = new AsyncLocalStorage();
const execute = (sql, args = []) => (context.getStore() || client).execute({sql,args});
const statement = sql => ({
  all: async (...args) => (await execute(sql,args)).rows,
  get: async (...args) => (await execute(sql,args)).rows[0],
  run: async (...args) => { const r = await execute(sql,args); return {changes:r.rowsAffected,lastInsertRowid:r.lastInsertRowid}; }
});
export const db = {
  query: statement, prepare: statement,
  exec: async sql => { for (const q of sql.split(';').map(x=>x.trim()).filter(Boolean)) await execute(q); },
  transaction: fn => async () => { const tx = await client.transaction('write'); try { const result = await context.run(tx,fn); await tx.commit(); return result; } catch(e) { await tx.rollback(); throw e; } finally { tx.close(); } }
};

await db.exec(`
CREATE TABLE IF NOT EXISTS pesanan (
  nomor TEXT PRIMARY KEY,
  qty_1l INTEGER NOT NULL DEFAULT 0,
  qty_100ml INTEGER NOT NULL DEFAULT 0,
  qty_60ml INTEGER NOT NULL DEFAULT 0,
  poin REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'belum',
  hp_klaim TEXT,
  diklaim_pada TEXT,
  dibuat_pada TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS pelanggan (
  hp TEXT PRIMARY KEY,
  nama TEXT,
  poin REAL NOT NULL DEFAULT 0,
  total_poin REAL NOT NULL DEFAULT 0,
  dibuat_pada TEXT NOT NULL,
  diperbarui_pada TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS klaim (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nomor TEXT NOT NULL,
  hp TEXT NOT NULL,
  poin REAL NOT NULL,
  dibuat_pada TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS reward (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nama TEXT NOT NULL,
  deskripsi TEXT NOT NULL,
  poin REAL NOT NULL,
  min_tier TEXT NOT NULL DEFAULT 'silver',
  kategori TEXT NOT NULL DEFAULT 'rp10',
  stok_teks TEXT
);
CREATE TABLE IF NOT EXISTS kode_redeem (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kode TEXT NOT NULL UNIQUE,
  kategori TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'tersedia',
  hp TEXT,
  dibuat_pada TEXT NOT NULL,
  dipakai_pada TEXT
);
CREATE TABLE IF NOT EXISTS voucher (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hp TEXT NOT NULL,
  reward_id INTEGER NOT NULL,
  nama TEXT NOT NULL,
  poin REAL NOT NULL,
  kategori TEXT NOT NULL,
  kode TEXT NOT NULL,
  dibuat_pada TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS akun (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password TEXT NOT NULL,
  nama TEXT,
  hp TEXT NOT NULL UNIQUE,
  peran TEXT NOT NULL DEFAULT 'pelanggan',
  dibuat_pada TEXT NOT NULL,
  terakhir_masuk TEXT
);
CREATE TABLE IF NOT EXISTS sesi (
  token TEXT PRIMARY KEY,
  akun_id INTEGER NOT NULL REFERENCES akun(id) ON DELETE CASCADE,
  dibuat_pada TEXT NOT NULL,
  kedaluwarsa TEXT NOT NULL
);
`);

await execute("DELETE FROM sesi WHERE kedaluwarsa <= ?", [new Date().toISOString()]);

// database lama belum punya kolom peran (pelanggan / admin)
const kolomAkun = (await db.query('PRAGMA table_info(akun)').all()).map((k) => k.name);
if (!kolomAkun.includes('peran'))
  await db.exec("ALTER TABLE akun ADD COLUMN peran TEXT NOT NULL DEFAULT 'pelanggan'");

const now = () => new Date().toISOString();

// Daftar reward mengikuti config.js: 3 pilihan untuk setiap tier.
// Baris reward lama yang kategorinya tidak dipakai lagi dibuang.
const daftarKategori = KATEGORI_REWARD.map((k) => `'${k}'`).join(', ');

{
  const cari = db.prepare('SELECT id FROM reward WHERE kategori = ? AND poin = ? AND min_tier = ?');
  const ubah = db.prepare('UPDATE reward SET nama = ?, deskripsi = ?, stok_teks = ? WHERE id = ?');
  const ins = db.prepare(
    'INSERT INTO reward (nama, deskripsi, poin, min_tier, kategori, stok_teks) VALUES (?, ?, ?, ?, ?, ?)'
  );
  for (const r of REWARDS) {
    const ada = (await cari.get(r.kategori, r.poin, r.min_tier));
    if (ada) (await ubah.run(r.nama, r.deskripsi, 'Sesuai stok', ada.id));
    else (await ins.run(r.nama, r.deskripsi, r.poin, r.min_tier, r.kategori, 'Sesuai stok'));
  }
}

// ---- pesanan ----
export const listPesanan = async (limit = 100) =>
  (await db.query('SELECT * FROM pesanan ORDER BY dibuat_pada DESC, nomor DESC LIMIT ?').all(limit));

export const listPesananPelanggan = async (hp) =>
  (await db.query('SELECT * FROM pesanan WHERE hp_klaim = ? ORDER BY dibuat_pada DESC').all(hp));

export const getPesanan = async (nomor) =>
  (await db.query('SELECT * FROM pesanan WHERE nomor = ?').get(nomor)) || null;

export async function tambahPesanan({ nomor, qty_1l, qty_100ml, qty_60ml }) {
  const bersih = String(nomor || '').trim().toUpperCase();
  if (bersih.length < 4) return { ok: false, pesan: 'Nomor pesanan minimal 4 karakter.' };
  if (!/^[A-Z0-9-]+$/.test(bersih))
    return { ok: false, pesan: 'Nomor pesanan hanya boleh huruf, angka, dan tanda minus.' };
  if (await getPesanan(bersih)) return { ok: false, pesan: `Nomor pesanan ${bersih} sudah ada.` };

  const q = [qty_1l, qty_100ml, qty_60ml].map((v) => Math.max(0, Math.floor(Number(v) || 0)));
  if (q[0] + q[1] + q[2] === 0) return { ok: false, pesan: 'Isi jumlah produk minimal 1.' };

  (await db.prepare(
    `INSERT INTO pesanan (nomor, qty_1l, qty_100ml, qty_60ml, poin, dibuat_pada)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    bersih,
    q[0],
    q[1],
    q[2],
    hitungPoin({ qty_1l: q[0], qty_100ml: q[1], qty_60ml: q[2] }),
    now()
  ));
  return { ok: true, nomor: bersih };
}

// ---- import CSV / tempel dari Excel ----
function pecahBaris(line, delim) {
  const out = [];
  let cur = '';
  let dalamKutip = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (dalamKutip && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else dalamKutip = !dalamKutip;
    } else if (ch === delim && !dalamKutip) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

// Data pesanan hanya dikenali dari nomor pesanan dan jumlah produk.
const ALIAS = {
  nomor: ['nomor', 'order', 'pesanan', 'invoice', 'no pesanan', 'order id'],
  q1l: ['1l', '1 l', '1liter', '1 liter', 'deodorant 1 liter', 'qty 1l'],
  q100: ['100ml', '100 ml', 'deodorant 100 ml', 'qty 100ml'],
  q60: ['60ml', '60 ml', 'deodorant 60 ml', 'qty 60ml'],
};

const cocok = (judul, kunci) => ALIAS[kunci].some((a) => judul.includes(a));

export async function importPesanan(teks) {
  const baris = String(teks || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (!baris.length) return { ok: false, pesan: 'Tidak ada baris data.', ditambah: 0, dilewati: 0, galat: [] };

  const tab = (baris[0].match(/\t/g) || []).length;
  const koma = (baris[0].match(/,/g) || []).length;
  const delim = tab >= koma && tab > 0 ? '\t' : koma > 0 ? ',' : '\t';

  let kolom = null;
  let mulai = 0;
  const kepala = pecahBaris(baris[0], delim).map((h) => h.toLowerCase());
  const punyaJudul = kepala.some((h) => cocok(h, 'nomor') || cocok(h, 'q1l') || cocok(h, 'q60'));
  if (punyaJudul) {
    kolom = {};
    kepala.forEach((h, i) => {
      for (const k of ['nomor', 'q1l', 'q100', 'q60']) {
        if (kolom[k] === undefined && cocok(h, k)) kolom[k] = i;
      }
    });
    mulai = 1;
  }

  let ditambah = 0;
  let dilewati = 0;
  const galat = [];

  for (let i = mulai; i < baris.length; i++) {
    const sel = pecahBaris(baris[i], delim);
    // Ada judul kolom: baca kolom bernama saja. Tanpa judul: pakai urutan tetap.
    const ambil = (k, urutan) => {
      const idx = kolom ? kolom[k] : urutan;
      return idx === undefined ? '' : (sel[idx] || '').trim();
    };
    const nomor = ambil('nomor', 0);
    if (!nomor) {
      dilewati++;
      galat.push(`Baris ${i + 1}: nomor pesanan kosong.`);
      continue;
    }
    const hasil = await tambahPesanan({
      nomor,
      qty_1l: ambil('q1l', 1),
      qty_100ml: ambil('q100', 2),
      qty_60ml: ambil('q60', 3),
    });
    if (hasil.ok) ditambah++;
    else {
      dilewati++;
      galat.push(`Baris ${i + 1}: ${hasil.pesan}`);
    }
  }

  return { ok: ditambah > 0, ditambah, dilewati, galat };
}

// ---- kode redeem Shopee ----
export const listKodeRedeem = async (limit = 200) =>
  (await db.query('SELECT * FROM kode_redeem ORDER BY status ASC, id DESC LIMIT ?').all(limit));

export const stokKategori = async (kategori) =>
  (await db.query("SELECT COUNT(*) AS n FROM kode_redeem WHERE status = 'tersedia' AND kategori = ?").get(kategori)).n;

export async function importKodeRedeem(teks) {
  const baris = String(teks || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!baris.length) return { ok: false, pesan: 'Tidak ada kode.', ditambah: 0, dilewati: 0 };

  const ins = db.prepare('INSERT OR IGNORE INTO kode_redeem (kode, kategori, dibuat_pada) VALUES (?, ?, ?)');
  let ditambah = 0;
  let dilewati = 0;
  const galat = [];
  for (const line of baris) {
    const [kodeRaw, katRaw] = pecahBaris(line, line.includes('\t') ? '\t' : line.includes(';') ? ';' : ',');
    const kode = String(kodeRaw || '').toUpperCase().replace(/\s+/g, '');
    if (!kode) {
      dilewati++;
      continue;
    }
    if (/^KODE$/i.test(kode)) continue;
    const kategori = normalKategori(katRaw || kodeRaw);
    if (!kategori) {
      dilewati++;
      galat.push(`"${kode}": kategori tidak dikenal (pakai ${KATEGORI_REWARD.join(', ')}).`);
      continue;
    }
    const hasil = (await ins.run(kode, kategori, now()));
    if (hasil.changes) ditambah++;
    else dilewati++;
  }
  return { ok: ditambah > 0, ditambah, dilewati, galat, pesan: ditambah ? '' : 'Tidak ada kode baru yang masuk.' };
}

// Kategori sekarang memakai nominal rupiah: rp1000, rp4000, ... rp30000.
// "rp10", "10.000", dan "Shopee 10000" semuanya berarti Rp10.000.
function normalKategori(s) {
  const digit = String(s || '').replace(/[^0-9]/g, '');
  if (!digit) return null;
  const n = Number(digit);
  const nilai = n > 0 && n < 1000 ? n * 1000 : n;
  return KATEGORI_REWARD.includes(`rp${nilai}`) ? `rp${nilai}` : null;
}

// ---- pelanggan ----
export const getPelanggan = async (hp) =>
  (await db.query('SELECT * FROM pelanggan WHERE hp = ?').get(hp)) || null;

export const listPelanggan = async () =>
  (await db.query(
    `SELECT p.*,
      (SELECT COUNT(*) FROM pesanan o WHERE o.hp_klaim = p.hp) AS jumlah_pesanan,
      (SELECT COUNT(*) FROM voucher v WHERE v.hp = p.hp) AS jumlah_redeem
     FROM pelanggan p ORDER BY p.total_poin DESC`
  ).all());

export const listVoucher = async (hp) =>
  (await db.query('SELECT * FROM voucher WHERE hp = ? ORDER BY id DESC').all(hp));

export const listRewards = async () => (await db.query('SELECT * FROM reward ORDER BY poin ASC').all());

export const statistik = async () => ({
  totalPesanan: (await db.query('SELECT COUNT(*) AS n FROM pesanan').get()).n,
  pesananBelum: (await db.query("SELECT COUNT(*) AS n FROM pesanan WHERE status = 'belum'").get()).n,
  totalPelanggan: (await db.query('SELECT COUNT(*) AS n FROM pelanggan').get()).n,
  totalVoucher: (await db.query('SELECT COUNT(*) AS n FROM voucher').get()).n,
  totalPoin: round2((await db.query('SELECT COALESCE(SUM(poin),0) AS n FROM klaim').get()).n),
  stokTersedia: (await db.query("SELECT COUNT(*) AS n FROM kode_redeem WHERE status = 'tersedia'").get()).n,
});

// ---- klaim ----
const cap = (s) => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);

export function normalisasiHp(input) {
  let s = String(input || '').replace(/[^0-9+]/g, '');
  if (!s) return { ok: false, pesan: 'Masukkan nomor HP.' };
  s = s.replace(/^\+?62/, '0');
  if (!/^0[0-9]{8,13}$/.test(s))
    return { ok: false, pesan: 'Nomor HP tidak valid. Contoh: 081234567890.' };
  return { ok: true, nilai: s };
}

export async function klaimPoin(nomorInput, hpInput) {
  const nomor = String(nomorInput || '').trim().toUpperCase().replace(/\s+/g, '');
  const hp = normalisasiHp(hpInput);

  if (!nomor) return { ok: false, pesan: 'Masukkan nomor pesanan Shopee atau TikTok.' };
  if (!hp.ok) return { ok: false, pesan: hp.pesan };

  const pesanan = await getPesanan(nomor);
  if (!pesanan)
    return {
      ok: false,
      pesan: `Nomor pesanan "${nomor}" tidak ada di data kami. Pastikan nomor pesanan Shopee atau TikTok benar, atau tunggu data pesanan diunggah admin.`,
    };
  if (pesanan.status === 'diklaim')
    return {
      ok: false,
      pesan: `Pesanan "${nomor}" sudah pernah diklaim. Setiap nomor pesanan hanya bisa dipakai satu kali.`,
    };
  // Kunci sekali pakai: penanda 'diklaim' diambil lebih dulu dengan syarat
  // status masih 'belum'. Kalau dua klaim datang bersamaan, hanya satu yang lolos.
  const sudahDiklaim = new Error('NOMOR_SUDAH_DIKLAIM');
  let hasil;
  try {
    hasil = await db.transaction(async () => {
      const waktu = now();
      const kunci = (await db
        .prepare("UPDATE pesanan SET status = 'diklaim', hp_klaim = ?, diklaim_pada = ? WHERE nomor = ? AND status = 'belum'")
        .run(hp.nilai, waktu, nomor));
      if (kunci.changes !== 1) throw sudahDiklaim;

      const lama = await getPelanggan(hp.nilai);
      const totalLama = lama ? lama.total_poin : 0;
      const tier = tierFor(totalLama);
      const dasar = round2(pesanan.poin);
      const bonus = round2(dasar * (tier.bonus - 1));
      const poin = round2(dasar + bonus);

      if (lama) {
        (await db.prepare(
          'UPDATE pelanggan SET poin = poin + ?, total_poin = total_poin + ?, diperbarui_pada = ? WHERE hp = ?'
        ).run(poin, poin, waktu, hp.nilai));
      } else {
        const akun = (await db.query('SELECT nama FROM akun WHERE hp = ?').get(hp.nilai));
        (await db.prepare(
          'INSERT INTO pelanggan (hp, nama, poin, total_poin, dibuat_pada, diperbarui_pada) VALUES (?, ?, ?, ?, ?, ?)'
        ).run(hp.nilai, akun?.nama || null, poin, poin, waktu, waktu));
      }
      (await db.prepare('INSERT INTO klaim (nomor, hp, poin, dibuat_pada) VALUES (?, ?, ?, ?)').run(
        nomor,
        hp.nilai,
        poin,
        waktu
      ));

      return { totalBaru: round2(totalLama + poin), dasar, bonus, poin, tierLama: tier };
    })();
  } catch (e) {
    if (e === sudahDiklaim)
      return {
        ok: false,
        pesan: `Pesanan "${nomor}" sudah pernah diklaim. Setiap nomor pesanan hanya bisa dipakai satu kali.`,
      };
    throw e;
  }

  return { ok: true, nomor, ...hasil, tierBaru: tierFor(hasil.totalBaru), hp: hp.nilai };
}

export async function tukarReward(hpInput, rewardId) {
  return db.transaction(async () => {
  const hp = normalisasiHp(hpInput);
  if (!hp.ok) return { ok: false, pesan: hp.pesan };
  const pelanggan = await getPelanggan(hp.nilai);
  if (!pelanggan) return { ok: false, pesan: 'Nomor HP belum terdaftar. Klaim poin dulu.' };

  const reward = (await db.query('SELECT * FROM reward WHERE id = ?').get(Number(rewardId)));
  if (!reward) return { ok: false, pesan: 'Reward tidak ditemukan.' };
  const tierSekarang = tierFor(pelanggan.total_poin);
  if (tierIndex(tierSekarang.id) < tierIndex(reward.min_tier)) {
    const syarat = TIERS.find((t) => t.id === reward.min_tier) || TIERS[0];
    return {
      ok: false,
      pesan: `Penukaran ini untuk tier ${cap(reward.min_tier)}. Total poin Anda ${round2(
        pelanggan.total_poin
      )} poin (${tierSekarang.nama}). Kumpulkan ${round2(
        Math.max(0, syarat.min - pelanggan.total_poin)
      )} poin lagi untuk membuka tier ${cap(reward.min_tier)}.`,
    };
  }
  if (pelanggan.poin < reward.poin)
    return {
      ok: false,
      pesan: `Poin belum cukup. Butuh ${round2(reward.poin)} poin, poin Anda ${round2(pelanggan.poin)}.`,
    };

  const kode = (await db
    .query("SELECT * FROM kode_redeem WHERE status = 'tersedia' AND kategori = ? ORDER BY id ASC LIMIT 1")
    .get(reward.kategori));
  if (!kode)
    return { ok: false, pesan: 'Stok kode redeem untuk reward ini habis. Hubungi admin mxmlsm.' };

  {
    (await db.prepare('UPDATE pelanggan SET poin = poin - ?, diperbarui_pada = ? WHERE hp = ?').run(
      reward.poin,
      now(),
      hp.nilai
    ));
    (await db.prepare("UPDATE kode_redeem SET status = 'terpakai', hp = ?, dipakai_pada = ? WHERE id = ?").run(
      hp.nilai,
      now(),
      kode.id
    ));
    (await db.prepare(
      'INSERT INTO voucher (hp, reward_id, nama, poin, kategori, kode, dibuat_pada) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(hp.nilai, reward.id, reward.nama, reward.poin, reward.kategori, kode.kode, now()));
  }

  return { ok: true, kodeVoucher: kode.kode, reward };
  })();
}

// ---- akun pelanggan (username + password) ----
const USERNAME_RE = /^[A-Za-z0-9._]{3,20}$/;
const MIN_PASSWORD = 8;
export const DURASI_SESI = 60 * 60 * 24 * 30; // 30 hari

function hashSandi(sandi) {
  const salt = randomBytes(16).toString('hex');
  const kunci = scryptSync(String(sandi), salt, 32).toString('hex');
  return `scrypt$${salt}$${kunci}`;
}

function cocokSandi(sandi, tersimpan) {
  const bagian = String(tersimpan || '').split('$');
  if (bagian.length !== 3 || bagian[0] !== 'scrypt') return false;
  const kunci = scryptSync(String(sandi), bagian[1], 32);
  const asli = Buffer.from(bagian[2], 'hex');
  return kunci.length === asli.length && timingSafeEqual(kunci, asli);
}

const akunPublik = (row) =>
  row
    ? {
        id: row.id,
        username: row.username,
        nama: row.nama,
        hp: row.hp,
        peran: row.peran === 'admin' ? 'admin' : 'pelanggan',
      }
    : null;

// username yang dipakai sistem, tidak boleh diambil pelanggan
const USERNAME_SISTEM = new Set(['admin', 'administrator', 'mxmlsm']);

export const getAkunByHp = async (hp) =>
  akunPublik((await db.query('SELECT * FROM akun WHERE hp = ?').get(hp)));

export async function buatAkun({ username, nama, hp, password, ulangi }) {
  const user = String(username || '').trim();
  const sandi = String(password || '');
  const namaBersih = String(nama || '').trim().slice(0, 60) || null;

  if (!USERNAME_RE.test(user))
    return { ok: false, pesan: 'Username 3 sampai 20 karakter. Pakai huruf, angka, titik, atau garis bawah.' };
  if (USERNAME_SISTEM.has(user.toLowerCase()))
    return { ok: false, pesan: 'Username ini dipakai sistem. Pilih username lain.' };
  if (sandi.length < MIN_PASSWORD)
    return { ok: false, pesan: `Password minimal ${MIN_PASSWORD} karakter.` };
  if (ulangi !== undefined && sandi !== String(ulangi))
    return { ok: false, pesan: 'Ulangi password tidak sama.' };

  const cekHp = normalisasiHp(hp);
  if (!cekHp.ok) return { ok: false, pesan: cekHp.pesan };

  if ((await db.query('SELECT id FROM akun WHERE username = ?').get(user)))
    return { ok: false, pesan: 'Username sudah dipakai. Pilih username lain.' };
  if ((await db.query('SELECT id FROM akun WHERE hp = ?').get(cekHp.nilai)))
    return { ok: false, pesan: 'Nomor HP ini sudah terdaftar. Masuk dengan akun itu.' };

  const waktu = now();
  const akunId = await db.transaction(async () => {
    const hasil = (await db
      .prepare('INSERT INTO akun (username, password, nama, hp, dibuat_pada) VALUES (?, ?, ?, ?, ?)')
      .run(user, hashSandi(sandi), namaBersih, cekHp.nilai, waktu));

    const pelanggan = await getPelanggan(cekHp.nilai);
    if (!pelanggan) {
      (await db.prepare(
        'INSERT INTO pelanggan (hp, nama, poin, total_poin, dibuat_pada, diperbarui_pada) VALUES (?, ?, 0, 0, ?, ?)'
      ).run(cekHp.nilai, namaBersih, waktu, waktu));
    } else if (!pelanggan.nama && namaBersih) {
      (await db.prepare('UPDATE pelanggan SET nama = ? WHERE hp = ?').run(namaBersih, cekHp.nilai));
    }
    return Number(hasil.lastInsertRowid);
  })();

  return {
    ok: true,
    akun: await getAkunByHp(cekHp.nilai) || {
      id: akunId,
      username: user,
      nama: namaBersih,
      hp: cekHp.nilai,
      peran: 'pelanggan',
    },
  };
}

export async function masukAkun({ username, password }) {
  const user = String(username || '').trim();
  const row = (await db.query('SELECT * FROM akun WHERE username = ?').get(user));
  if (!row || !cocokSandi(String(password || ''), row.password))
    return { ok: false, pesan: 'Username atau password salah.' };
  (await db.prepare('UPDATE akun SET terakhir_masuk = ? WHERE id = ?').run(now(), row.id));
  return { ok: true, akun: akunPublik(row) };
}

export async function buatSesi(akunId) {
  const token = randomBytes(32).toString('hex');
  const kedaluwarsa = new Date(Date.now() + DURASI_SESI * 1000).toISOString();
  (await db.prepare('INSERT INTO sesi (token, akun_id, dibuat_pada, kedaluwarsa) VALUES (?, ?, ?, ?)').run(
    token,
    akunId,
    now(),
    kedaluwarsa
  ));
  return token;
}

export async function akunDariSesi(token) {
  if (!token) return null;
  const row = (await db
    .query(
      `SELECT a.id, a.username, a.nama, a.hp, a.peran, s.kedaluwarsa
       FROM sesi s JOIN akun a ON a.id = s.akun_id WHERE s.token = ?`
    )
    .get(token));
  if (!row) return null;
  if (row.kedaluwarsa <= now()) {
    await hapusSesi(token);
    return null;
  }
  return akunPublik(row);
}

export async function hapusSesi(token) {
  if (token) (await db.prepare('DELETE FROM sesi WHERE token = ?').run(token));
}

export const jumlahAkun = async () => (await db.query('SELECT COUNT(*) AS n FROM akun').get()).n;

// Akun admin memakai tabel akun yang sama dengan pelanggan, hanya beda peran.
// Password admin selalu diambil dari ADMIN_PASSWORD, jadi bisa diganti kapan saja.
export async function pastikanAdmin({ username, password }) {
  const user = String(username || '').trim();
  const sandi = String(password || '');
  if (!USERNAME_RE.test(user)) return { ok: false, pesan: 'ADMIN_USERNAME tidak valid.' };
  if (sandi.length < MIN_PASSWORD) return { ok: false, pesan: 'ADMIN_PASSWORD minimal 8 karakter.' };

  const ada = (await db.query('SELECT id, peran FROM akun WHERE username = ?').get(user));
  if (!ada) {
    (await db.prepare(
      `INSERT INTO akun (username, password, nama, hp, peran, dibuat_pada)
       VALUES (?, ?, ?, ?, 'admin', ?)`
    ).run(user, hashSandi(sandi), 'Admin Toko', '', now()));
    return { ok: true, dibuat: true };
  }
  if (ada.peran !== 'admin') return {ok:false,pesan:'Username admin sudah dipakai pelanggan.'};
  (await db.prepare("UPDATE akun SET peran = 'admin', password = ? WHERE id = ?").run(
    hashSandi(sandi),
    ada.id
  ));
  return { ok: true, dibuat: false };
}

