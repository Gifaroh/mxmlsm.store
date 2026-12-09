import { TIERS, VARIAN, nextTier, tierFor, maskHp } from './config.js';

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const angka = (n) =>
  new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(Number(n) || 0);
const cap = (s) => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);
const tanggal = (iso) =>
  iso ? new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

// Menu pelanggan dan menu admin dipisah. Satu akun hanya melihat satu jenis menu.
const NAV_PELANGGAN = [
  ['/', 'Beranda'],
  ['/poin', 'Poin & Reward'],
  ['/klaim', 'Klaim Poin'],
  ['/riwayat', 'Riwayat'],
];
const NAV_ADMIN = [
  ['/', 'Beranda'],
  ['/admin', 'Panel Admin'],
];
const isAdmin = (user) => user?.peran === 'admin';

export function layout({ title, active, body, user = null }) {
  // Admin tidak melihat menu pelanggan, dan sebaliknya.
  const nav = isAdmin(user) ? NAV_ADMIN : NAV_PELANGGAN;
  return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · mxmlsm rewards</title>
<meta name="description" content="Program loyalitas mxmlsm. Klaim poin dari pesanan Shopee dan TikTok, tukar dengan kode redeem Shopee.">
<meta name="theme-color" content="#f9f9f7">
<link rel="icon" href="/logo.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,300;0,400;0,500;0,600;1,300;1,400&family=Jost:wght@300;400;500&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/style.css">
</head>
<body>
<div class="page-progress" aria-hidden="true"></div>
<a class="skip" href="#main">Lewati ke isi</a>
<header class="site-header">
  <div class="wrap header-inner">
    <a class="brand" href="/" aria-label="mxmlsm rewards, beranda">
      <span class="brand-mark"><img src="/logo.png" alt="Logo mxmlsm" width="48" height="48"></span>
      <span class="brand-text">mxmlsm<em>rewards</em></span>
    </a>
    <nav class="nav" aria-label="Navigasi utama">
      ${nav.map(
        ([href, label]) =>
          `<a href="${href}"${href === active ? ' class="is-active" aria-current="page"' : ''}>${label}</a>`
      ).join('')}
    </nav>
    <div class="header-actions">
      ${
        user
          ? `<span class="header-hi">Hai, ${esc(user.nama || user.username)}</span>
      <form method="post" action="/keluar"><button class="btn btn-ghost btn-sm" type="submit">Keluar</button></form>`
          : `<a class="btn btn-ghost btn-sm" href="/masuk">Masuk</a>
      <a class="btn btn-gold btn-sm" href="/daftar">Daftar</a>`
      }
    </div>
  </div>
</header>
<main id="main">
${body}
</main>
<footer class="site-footer">
  <div class="wrap footer-inner">
    <div class="footer-brand">
      <span class="brand-mark brand-mark-sm"><img src="/logo.png" alt="" width="40" height="40"></span>
      <div>
        <p class="footer-title">mxmlsm rewards</p>
        <p class="footer-sub">Program loyalitas untuk pelanggan mxmlsm di Shopee dan TikTok.</p>
      </div>
    </div>
    <nav class="footer-nav" aria-label="Navigasi kaki halaman">
      ${nav.map(([href, label]) => `<a href="${href}"${href === active ? ' class="is-active" aria-current="page"' : ''}>${label}</a>`).join('')}
    </nav>
    <p class="footer-copy">© ${new Date().getFullYear()} mxmlsm. Semua hak dilindungi.</p>
  </div>
</footer>
<script>
// Pindah halaman dengan halus: halaman lama memudar, lalu halaman baru dimuat.
(function () {
  var root = document.documentElement;
  var kurangiGerak = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var pergi = false;

  function pindah(url) {
    if (pergi) return;
    pergi = true;
    root.classList.add('is-leaving');
    var selesai = function () { window.location.href = url; };
    if (kurangiGerak) selesai();
    else setTimeout(selesai, 190);
  }

  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest('a[href]');
    if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
    var href = a.getAttribute('href') || '';
    if (!href || href.charAt(0) === '#' || href.indexOf('/') !== 0 || href.indexOf('//') === 0) return;
    if (a.origin !== window.location.origin) return;
    if (a.href === window.location.href) return;
    e.preventDefault();
    pindah(a.href);
  });

  // Tombol kirim form juga memudar, supaya peralihan terasa sama.
  document.addEventListener('submit', function (e) {
    var form = e.target;
    if (!(form instanceof HTMLFormElement)) return;
    if (form.target === '_blank') return;
    var tombol = form.querySelector('button[type="submit"], button:not([type])');
    if (tombol) {
      tombol.classList.add('is-busy');
      tombol.setAttribute('aria-busy', 'true');
    }
    if (!kurangiGerak) root.classList.add('is-leaving');
  });

  // Kembali dari cache browser: pulihkan tampilan normal.
  window.addEventListener('pageshow', function () {
    pergi = false;
    root.classList.remove('is-leaving');
  });
})();

// Tombol salin kode redeem.
document.addEventListener('click', function (e) {
  var btn = e.target.closest('[data-copy]');
  if (!btn) return;
  var teks = btn.getAttribute('data-copy') || '';
  var asli = btn.textContent;
  function selesai() {
    btn.textContent = 'Tersalin';
    btn.classList.add('is-copied');
    setTimeout(function () {
      btn.textContent = asli;
      btn.classList.remove('is-copied');
    }, 1600);
  }
  function salinManual() {
    var ta = document.createElement('textarea');
    ta.value = teks;
    ta.setAttribute('readonly', 'readonly');
    ta.style.position = 'fixed';
    ta.style.top = '0';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, teks.length);
    try {
      if (document.execCommand('copy')) selesai();
      else btn.textContent = 'Gagal salin';
    } catch (err) {
      btn.textContent = 'Gagal salin';
    }
    document.body.removeChild(ta);
  }
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(teks).then(selesai, salinManual);
  } else {
    salinManual();
  }
});
</script>
</body>
</html>`;
}

function rewardCard(r, extra = '', { locked = false } = {}) {
  const tier = String(r.min_tier || 'silver').toLowerCase();
  return `<article class="reward-card tier-card tier-${esc(tier)}${locked ? ' is-locked' : ''}">
    <div class="reward-top">
      <span class="chip">${esc(cap(r.min_tier))}</span>
      <span class="reward-points">${angka(r.poin)}<small>poin</small></span>
    </div>
    <h3>${esc(r.nama)}</h3>
    <p class="reward-desc">${esc(r.deskripsi)}</p>
    <div class="reward-foot">
      <span class="reward-stock">${esc(r.stok_teks || 'Sesuai stok')}</span>
      ${extra}
    </div>
  </article>`;
}

export function homePage({ user = null } = {}) {
  const body = `
  <section class="hero">
    <div class="wrap hero-inner">
      <div class="hero-copy">
        <p class="eyebrow">Program Loyalitas mxmlsm</p>
        <h1 class="display">Belanja di Shopee &amp; TikTok,<br><em>kumpulkan poin.</em></h1>
        <p class="lede">Setiap deodorant yang Anda beli bernilai poin. Buat akun, masuk, lalu masukkan
        nomor pesanan Shopee atau TikTok. Poin bisa ditukar dengan kode redeem Shopee.</p>
        <div class="actions">
          <a class="btn btn-gold" href="/poin">Lihat Poin &amp; Reward</a>
          <a class="btn btn-ghost" href="${user ? '/poin' : '/daftar'}">${user ? 'Klaim Poin' : 'Daftar Gratis'}</a>
        </div>
        <ul class="hero-facts">
          <li><strong>3 varian</strong><span>poin per produk</span></li>
          <li><strong>${TIERS.length} tier</strong><span>dengan bonus poin</span></li>
          <li><strong>Shopee</strong><span>kode redeem</span></li>
        </ul>
      </div>
      <div class="hero-mark" aria-hidden="true">
        <span class="hero-mark-ring"></span>
        <img src="/logo.png" alt="">
      </div>
    </div>
  </section>

  <section class="section" id="cara-kerja">
    <div class="wrap">
      <header class="section-head">
        <p class="eyebrow">Cara Kerja</p>
        <h2 class="display-sm">Tiga langkah, selesai.</h2>
      </header>
      <div class="steps">
        <article class="step">
          <span class="step-num">01</span>
          <h3>Belanja di Shopee atau TikTok</h3>
          <p>Selesaikan pesanan deodorant mxmlsm di toko resmi. Simpan nomor pesanan dari aplikasi.</p>
        </article>
        <article class="step">
          <span class="step-num">02</span>
          <h3>Daftar akun</h3>
          <p>Buat akun dengan username, password, dan nomor HP. Nomor HP disimpan privat dan tidak tampil di halaman publik.</p>
        </article>
        <article class="step">
          <span class="step-num">03</span>
          <h3>Klaim poin</h3>
          <p>Masuk, lalu isi nomor pesanan. Poin masuk ke akun Anda. Kumpulkan, naik tier, lalu tukar dengan kode redeem Shopee.</p>
        </article>
      </div>
    </div>
  </section>

  <section class="section" id="tier">
    <div class="wrap">
      <header class="section-head">
        <p class="eyebrow">Tingkatan</p>
        <h2 class="display-sm">Semakin sering belanja, semakin tinggi tier.</h2>
        <p class="section-note">Tier dihitung dari total poin yang pernah Anda kumpulkan.</p>
      </header>
      <ul class="tiers">
        ${TIERS.map(
          (t) => `<li class="tier-row">
          <span class="tier-name">${esc(t.nama)}</span>
          <span class="tier-min">${angka(t.min)} poin</span>
          <span class="tier-benefit">${esc(t.benefit)}</span>
        </li>`
        ).join('')}
      </ul>
    </div>
  </section>

  <section class="section cta-band">
    <div class="wrap cta-inner">
      <h2 class="display-sm">Punya nomor pesanan?</h2>
      <p>Buka halaman Poin &amp; Reward untuk melihat poin per produk, daftar reward,
      dan klaim nomor pesanan Anda. Nomor HP tetap privat.</p>
      <a class="btn btn-gold" href="${user ? '/poin' : '/daftar'}">${user ? 'Buka Poin & Reward' : 'Daftar Sekarang'}</a>
    </div>
  </section>`;
  return layout({ title: 'Program Loyalitas', active: '/', body, user });
}

export function poinPage({
  rewards = [],
  user = null,
  pelanggan = null,
  vouchers = [],
  pesanan = [],
  stok = {},
  pesan = '',
  ok = false,
  error = '',
  result = null,
  values = {},
}) {
  const tier = pelanggan ? tierFor(pelanggan.total_poin) : null;
  const next = pelanggan ? nextTier(pelanggan.total_poin) : null;
  const progress = (() => {
    if (!pelanggan) return 0;
    const min = tier.min;
    const max = next ? next.min : min + 1;
    return Math.max(0, Math.min(100, Math.round(((pelanggan.total_poin - min) / (max - min)) * 100)));
  })();

  const body = `
  <section class="page-head">
    <div class="wrap">
      <p class="eyebrow">Poin &amp; Reward</p>
      <h1 class="display-sm">Poin per produk, reward untuk Anda.</h1>
      <p class="lede lede-sm">Setiap botol deodorant mxmlsm memberi poin. Kumpulkan poin dari
      pesanan Shopee atau TikTok, lalu tukar dengan kode redeem Shopee.</p>
      ${pelanggan ? `<p class="account-bar">Masuk sebagai <strong>${esc(user.username)}</strong> · HP ${esc(maskHp(pelanggan.hp))}</p>` : ''}
    </div>
  </section>

  <section class="wrap poin-page">
    ${error ? `<p class="alert alert-error" role="alert">${esc(error)}</p>` : ''}
    ${pesan ? `<p class="alert ${ok ? 'alert-ok' : 'alert-error'}" role="status">${esc(pesan)}</p>` : ''}

    ${
      pelanggan
        ? `<div class="panel stats poin-card tier-card tier-${esc(tier.id)}">
      <div class="stat">
        <p class="stat-label">Poin aktif</p>
        <p class="stat-value">${angka(pelanggan.poin)}<small>poin</small></p>
        <p class="stat-hint">${angka(pelanggan.total_poin)} poin terkumpul sepanjang waktu</p>
      </div>
      <div class="stat">
        <p class="stat-label">Tier saat ini</p>
        <p class="stat-value stat-tier">${esc(tier.nama)}</p>
                  <p class="stat-hint">${next ? `${angka(next.min - pelanggan.total_poin)} poin lagi ke ${esc(next.nama)}` : 'Tier tertinggi · khusus pelanggan setia'}</p>
        <div class="progress" role="img" aria-label="${progress}% menuju tier berikutnya">
          <span style="width:${progress}%"></span>
        </div>
      </div>
    </div>`
        : ''
    }

    <h2 class="h3">Poin per produk</h2>
    <p class="form-note form-note-left">Poin dihitung dari jumlah produk di setiap pesanan.
    Contoh: 1 botol 1 Liter + 2 botol 100 ml = ${angka(2.5)} poin.</p>
    <div class="produk-grid">
      ${VARIAN.map(
        (v) => `<article class="produk-card">
        <div class="produk-img">
          <img src="${esc(v.gambar)}" alt="${esc(v.nama)}" width="600" height="800" loading="lazy" decoding="async">
        </div>
        <h3 class="produk-nama">${esc(v.nama)}</h3>
        <p class="produk-poin">${angka(v.poin)} <small>poin / botol</small></p>
      </article>`
      ).join('')}
    </div>

    <div class="reward-head">
      <h2 class="h3">Tukar poin dengan reward</h2>
      ${pelanggan ? '' : '<a class="btn btn-ghost btn-sm" href="/masuk?next=/poin">Masuk untuk menukar</a>'}
    </div>
    <p class="form-note form-note-left">Reward dibagi per tier. Setiap tier punya 3 pilihan penukaran.
    Penukaran hanya bisa dilakukan setelah tier tersebut tercapai.</p>
    ${TIERS.map((t) => {
      const daftar = rewards
        .filter((r) => String(r.min_tier).toLowerCase() === t.id)
        .sort((a, b) => b.poin - a.poin);
      if (!daftar.length) return '';
      const cukupTier =
        !pelanggan ||
        TIERS.findIndex((x) => x.id === tier.id) >= TIERS.findIndex((x) => x.id === t.id);
      return `<div class="reward-tier${cukupTier ? '' : ' is-locked'}${t.id === 'diamond' ? ' reward-tier-diamond' : ''}">
        <div class="reward-tier-head${t.id === 'diamond' ? ' reward-tier-head-diamond' : t.id === 'platinum' ? ' reward-tier-head-platinum' : ''}">
          <h3 class="h3">${t.id === 'diamond' ? '<span class="tier-diamond-mark" aria-hidden="true"></span>' : ''}Tier ${esc(t.nama)} <span class="tier-min">${angka(t.min)} poin</span></h3>
          <p class="reward-tier-note">${
            !pelanggan
              ? 'Masuk untuk menukar.'
              : cukupTier
              ? 'Terbuka untuk akun Anda.'
              : `Belum terbuka. Butuh total ${angka(t.min)} poin.`
          }</p>
        </div>
        <div class="reward-grid">
          ${daftar
            .map((r) => {
              if (!pelanggan) return rewardCard(r);
              const cukupPoin = pelanggan.poin >= r.poin;
              const adaStok = (stok[r.kategori] ?? 0) > 0;
              const bisa = cukupTier && cukupPoin && adaStok;
              const alasan = !cukupTier
                ? `Khusus ${esc(t.nama)}`
                : !cukupPoin
                ? `Kurang ${angka(r.poin - pelanggan.poin)} poin`
                : !adaStok
                ? 'Stok habis'
                : 'Tukar';
              return rewardCard(
                r,
                `<form method="post" action="/poin/tukar">
                  <input type="hidden" name="reward_id" value="${r.id}">
                  <button class="btn ${bisa ? 'btn-gold' : 'btn-disabled'} btn-sm" type="submit" ${
                  bisa ? '' : 'disabled'
                }>${esc(alasan)}</button>
                </form>`,
                { locked: !cukupTier }
              );
            })
            .join('')}
        </div>
      </div>`;
    }).join('')}

    ${
      pelanggan && !isAdmin(user)
        ? `<div class="quick-links">
      <a class="quick" href="/klaim"><strong>Klaim Poin</strong><span>Nomor pesanan dan kode redeem Anda</span></a>
      <a class="quick" href="/riwayat"><strong>Riwayat Pesanan</strong><span>Pesanan yang sudah diklaim</span></a>
    </div>`
        : ''
    }
  </section>`;
  return layout({ title: 'Poin & Reward', active: '/poin', body, user });
}

function produkTeks(p) {
  const bagian = [];
  if (p.qty_1l) bagian.push(`1 L x${p.qty_1l}`);
  if (p.qty_100ml) bagian.push(`100 ml x${p.qty_100ml}`);
  if (p.qty_60ml) bagian.push(`60 ml x${p.qty_60ml}`);
  return bagian.join(' · ') || '—';
}

export function adminPage({
  pesanan = [],
  pelanggan = [],
  redeem = [],
  stats = {},
  pesan = '',
  ok = false,
  galat = [],
  user = null,
}) {
  const body = `
  <section class="page-head page-head-sm">
    <div class="wrap">
      <p class="eyebrow">Admin</p>
      <h1 class="display-sm">Panel toko.</h1>
      <p class="lede lede-sm">Unggah data pesanan Shopee dan TikTok, kelola pelanggan, dan simpan stok kode redeem.</p>
    </div>
  </section>

  <section class="wrap admin">
    <div class="admin-stats">
      <div class="stat stat-sm"><p class="stat-label">Pesanan</p><p class="stat-value">${angka(stats.totalPesanan)}</p><p class="stat-hint">${angka(stats.pesananBelum)} belum diklaim</p></div>
      <div class="stat stat-sm"><p class="stat-label">Pelanggan</p><p class="stat-value">${angka(stats.totalPelanggan)}</p><p class="stat-hint">di database</p></div>
      <div class="stat stat-sm"><p class="stat-label">Poin dibagikan</p><p class="stat-value">${angka(stats.totalPoin)}</p><p class="stat-hint">dari klaim</p></div>
      <div class="stat stat-sm"><p class="stat-label">Kode redeem</p><p class="stat-value">${angka(stats.stokTersedia)}</p><p class="stat-hint">siap ditukar</p></div>
    </div>

    ${pesan ? `<p class="alert ${ok ? 'alert-ok' : 'alert-error'}" role="status">${esc(pesan)}</p>` : ''}
    ${
      galat.length
        ? `<ul class="alert alert-error galat">${galat
            .slice(0, 12)
            .map((g) => `<li>${esc(g)}</li>`)
            .join('')}</ul>`
        : ''
    }

    <div class="panel">
      <div class="table-head">
        <h2 class="h3">Unggah data pesanan</h2>
        <a class="link-mini" href="/admin/template-pesanan.csv">Unduh contoh CSV</a>
      </div>
      <p class="form-note form-note-left">Kolom: nomor_pesanan, deodorant_1l, deodorant_100ml, deodorant_60ml.
      Cukup nomor pesanan dan jumlah produk. Bisa unggah file CSV atau tempel langsung dari Excel (format tabel).</p>
      <form class="upload-form" method="post" action="/admin/pesanan/upload" enctype="multipart/form-data">
        <div class="field">
          <label for="file">File CSV</label>
          <input id="file" name="file" type="file" accept=".csv,text/csv,text/plain">
        </div>
        <div class="field">
          <label for="teks">Atau tempel data</label>
          <textarea id="teks" name="teks" rows="5" placeholder="250901MXA1B2C,1,2,0&#10;250902MXB7C3D,0,3,0"></textarea>
        </div>
        <button class="btn btn-gold" type="submit">Unggah Pesanan</button>
      </form>
    </div>

    <div class="panel">
      <h2 class="h3">Tambah pesanan manual</h2>
      <form class="admin-form admin-form-wide" method="post" action="/admin/pesanan">
        <div class="field"><label for="nomor">Nomor pesanan</label><input id="nomor" name="nomor" type="text" placeholder="250901MXA1B2C" required></div>
        <div class="field"><label for="q1">Deodorant 1 L</label><input id="q1" name="qty_1l" type="number" min="0" step="1" value="0"></div>
        <div class="field"><label for="q100">Deodorant 100 ml</label><input id="q100" name="qty_100ml" type="number" min="0" step="1" value="0"></div>
        <div class="field"><label for="q60">Deodorant 60 ml</label><input id="q60" name="qty_60ml" type="number" min="0" step="1" value="0"></div>
        <button class="btn btn-gold" type="submit">Tambah</button>
      </form>
      <p class="form-note form-note-left">Poin dihitung otomatis dari jumlah produk. Satu nomor pesanan hanya bisa diklaim satu kali.</p>
    </div>

    <div class="panel">
      <div class="table-head">
        <h2 class="h3">Daftar pesanan</h2>
        <a class="link-mini" href="/admin/export/pesanan.csv">Unduh CSV pesanan</a>
      </div>
      <div class="table-scroll">
        <table>
          <thead><tr><th>Nomor pesanan</th><th>Deodorant 1 L</th><th>Deodorant 100 ml</th><th>Deodorant 60 ml</th><th>Poin</th><th>Status</th><th>Klaim oleh</th></tr></thead>
          <tbody>
            ${pesanan
              .map(
                (p) => `<tr>
              <td><code>${esc(p.nomor)}</code></td>
              <td>${angka(p.qty_1l)}</td>
              <td>${angka(p.qty_100ml)}</td>
              <td>${angka(p.qty_60ml)}</td>
              <td>${angka(p.poin)}</td>
              <td><span class="badge ${p.status === 'belum' ? 'badge-on' : 'badge-off'}">${p.status === 'belum' ? 'Belum' : 'Diklaim'}</span></td>
              <td>${p.hp_klaim ? esc(p.hp_klaim) : '—'}</td>
            </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>

    <div class="panel">
      <div class="table-head">
        <h2 class="h3">Database pelanggan</h2>
        <a class="link-mini" href="/admin/export/pelanggan.csv">Unduh CSV pelanggan</a>
      </div>
      ${
        pelanggan.length
          ? `<div class="table-scroll"><table>
          <thead><tr><th>Nomor HP</th><th>Nama</th><th>Poin aktif</th><th>Total poin</th><th>Tier</th><th>Pesanan</th><th>Redeem</th><th>Terakhir aktif</th></tr></thead>
          <tbody>
            ${pelanggan
              .map(
                (p) => `<tr>
              <td>${esc(p.hp)}</td>
              <td>${esc(p.nama || '—')}</td>
              <td>${angka(p.poin)}</td>
              <td>${angka(p.total_poin)}</td>
              <td>${esc(tierFor(p.total_poin).nama)}</td>
              <td>${angka(p.jumlah_pesanan)}</td>
              <td>${angka(p.jumlah_redeem)}</td>
              <td>${tanggal(p.diperbarui_pada)}</td>
            </tr>`
              )
              .join('')}
          </tbody>
        </table></div>`
          : `<p class="empty">Belum ada pelanggan yang mengklaim poin.</p>`
      }
    </div>

    <div class="panel">
      <h2 class="h3">Stok kode redeem Shopee</h2>
      <p class="form-note form-note-left">Satu baris satu kode: <code>KODE,kategori</code>.
      Kategori: rp1000, rp2500, rp4000, rp6000, rp10000, rp14000, rp15000, rp20000, rp30000.</p>
      <form class="upload-form" method="post" action="/admin/redeem/upload">
        <div class="field">
          <label for="teksRedeem">Daftar kode</label>
          <textarea id="teksRedeem" name="teks" rows="5" placeholder="CONTOH-KODE,rp10000"></textarea>
        </div>
        <button class="btn btn-gold" type="submit">Simpan Kode</button>
      </form>
      <div class="table-scroll table-top">
        <table>
          <thead><tr><th>Kode</th><th>Kategori</th><th>Status</th><th>Dipakai oleh</th><th>Tanggal</th></tr></thead>
          <tbody>
            ${redeem
              .map(
                (r) => `<tr>
              <td><code>${esc(r.kode)}</code></td>
              <td>${esc(kategoriTeks(r.kategori))}</td>
              <td><span class="badge ${r.status === 'tersedia' ? 'badge-on' : 'badge-off'}">${r.status === 'tersedia' ? 'Tersedia' : 'Terpakai'}</span></td>
              <td>${r.hp ? esc(r.hp) : '—'}</td>
              <td>${tanggal(r.dipakai_pada || r.dibuat_pada)}</td>
            </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  </section>`;
  return layout({ title: 'Panel Admin', active: '/admin', body, user });
}

const kategoriTeks = (k) =>
  ({ rp10: 'Shopee Rp10.000', rp25: 'Shopee Rp25.000', rp50: 'Shopee Rp50.000', rp100: 'Shopee Rp100.000' }[k] || k);

export function authPage({ mode = 'masuk', error = '', values = {}, user = null }) {
  const daftar = mode === 'daftar';
  const aksi = daftar ? '/daftar' : '/masuk';
  const judul = daftar ? 'Buat akun baru.' : 'Masuk ke akun Anda.';
  const lede = daftar
    ? 'Nomor HP Anda disimpan privat. Hanya Anda yang bisa melihat poin dan kode redeem dari akun ini.'
    : 'Masuk dengan username dan password Anda. Admin toko juga masuk lewat halaman ini dan langsung dibawa ke panel admin.';

  const body = `
  <section class="page-head">
    <div class="wrap">
      <p class="eyebrow">Akun</p>
      <h1 class="display-sm">${judul}</h1>
      <p class="lede lede-sm">${lede}</p>
    </div>
  </section>

  <section class="wrap form-wrap form-wrap-single">
    <form class="panel form" method="post" action="${aksi}" novalidate>
      <div class="field">
        <label for="username">Username</label>
        <input id="username" name="username" type="text" autocomplete="username" spellcheck="false"
          autocapitalize="none" placeholder="namapelanggan" value="${esc(values.username || '')}" required>
      </div>
      ${
        daftar
          ? `<div class="field">
        <label for="nama">Nama (opsional)</label>
        <input id="nama" name="nama" type="text" autocomplete="name" placeholder="Nama Anda" value="${esc(values.nama || '')}">
      </div>
      <div class="field">
        <label for="hp">Nomor HP</label>
        <input id="hp" name="hp" type="tel" inputmode="tel" autocomplete="tel"
          placeholder="081234567890" value="${esc(values.hp || '')}" required>
        <p class="hint">Gunakan nomor HP yang Anda pakai saat memesan. Nomor ini tidak tampil di halaman publik.</p>
      </div>`
          : ''
      }
      <div class="field">
        <label for="password">Password</label>
        <input id="password" name="password" type="password" autocomplete="${daftar ? 'new-password' : 'current-password'}" required>
        ${daftar ? '<p class="hint">Minimal 8 karakter.</p>' : ''}
      </div>
      ${
        daftar
          ? `<div class="field">
        <label for="ulangi">Ulangi password</label>
        <input id="ulangi" name="ulangi" type="password" autocomplete="new-password" required>
      </div>`
          : ''
      }
      ${error ? `<p class="alert alert-error" role="alert">${esc(error)}</p>` : ''}
      <button class="btn btn-gold btn-block" type="submit">${daftar ? 'Daftar' : 'Masuk'}</button>
      ${
        daftar
          ? '<p class="form-note">Sudah punya akun? <a class="link-inline" href="/masuk">Masuk di sini</a>.</p>'
          : '<p class="form-note">Belum punya akun? <a class="link-inline" href="/daftar">Daftar gratis</a>.</p>'
      }
    </form>

    <aside class="panel aside">
      <h3>Kenapa perlu akun?</h3>
      <p>Nomor HP dan riwayat pesanan adalah data pribadi. Dengan akun, data itu hanya terbuka
      untuk Anda, bukan untuk siapa pun yang tahu nomor HP Anda.</p>
      ${daftar ? '<p>Aktivitas penukaran kode redeem juga hanya bisa dilakukan dari akun Anda.</p>' : '<p>Lupa password? Hubungi admin mxmlsm lewat chat toko Shopee atau TikTok.</p>'}
    </aside>
  </section>`;
  return layout({ title: daftar ? 'Daftar' : 'Masuk', active: '', body, user });
}

export function forbiddenPage({ user = null } = {}) {
  const body = `
  <section class="page-head">
    <div class="wrap">
      <p class="eyebrow">403</p>
      <h1 class="display-sm">Halaman ini hanya untuk admin.</h1>
      <p class="lede lede-sm">Akun Anda adalah akun pelanggan. Panel toko memakai akun admin yang terpisah.</p>
      <div class="actions">
        <a class="btn btn-gold" href="/poin">Ke Poin &amp; Reward</a>
        <a class="btn btn-ghost" href="/">Beranda</a>
      </div>
    </div>
  </section>`;
  return layout({ title: 'Akses ditolak', active: '', body, user });
}

export function notFoundPage() {
  const body = `<section class="page-head">
    <div class="wrap">
      <p class="eyebrow">404</p>
      <h1 class="display-sm">Halaman tidak ditemukan.</h1>
      <p class="lede lede-sm">Periksa alamat halaman, kembali ke beranda.</p>
      <div class="actions"><a class="btn btn-gold" href="/">Kembali ke Beranda</a></div>
    </div>
  </section>`;
  return layout({ title: 'Tidak ditemukan', active: '', body });
}
