import { maskHp, tierFor } from './config.js';
import { layout, esc, angka } from './views.js';

const tanggal = (iso) =>
  iso ? new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

function produkTeks(p) {
  const bagian = [];
  if (p.qty_1l) bagian.push(`1 L x${p.qty_1l}`);
  if (p.qty_100ml) bagian.push(`100 ml x${p.qty_100ml}`);
  if (p.qty_60ml) bagian.push(`60 ml x${p.qty_60ml}`);
  return bagian.join(' · ') || '—';
}

const accountBar = (user, pelanggan) =>
  pelanggan
    ? `<p class="account-bar">Masuk sebagai <strong>${esc(user.username)}</strong> · HP ${esc(maskHp(pelanggan.hp))} · ${esc(tierFor(pelanggan.total_poin).nama)}</p>`
    : '';

const alert = (error, pesan, ok) => `
    ${error ? `<p class="alert alert-error" role="alert">${esc(error)}</p>` : ''}
    ${pesan ? `<p class="alert ${ok ? 'alert-ok' : 'alert-error'}" role="status">${esc(pesan)}</p>` : ''}`;

// Daftar kode redeem Shopee milik pelanggan.
const daftarKode = (vouchers) =>
  vouchers.length
    ? `<ul class="voucher-list">${vouchers
        .map(
          (v) => `<li class="voucher">
              <div class="voucher-info">
                <p class="voucher-name">${esc(v.nama)}</p>
                <p class="voucher-meta">${tanggal(v.dibuat_pada)} · ${angka(v.poin)} poin</p>
              </div>
              <div class="code-box">
                <code class="voucher-code">${esc(v.kode)}</code>
                <button class="btn-copy" type="button" data-copy="${esc(v.kode)}" aria-label="Salin kode ${esc(v.kode)}">Salin</button>
              </div>
            </li>`
        )
        .join('')}</ul>
      <p class="form-note form-note-left">Tekan <strong>Salin</strong>, lalu tukarkan di aplikasi Shopee:
      Akun → Voucher Saya → Tukar Kode.</p>`
    : `<div class="panel empty-state">
        <h3 class="h3">Belum ada kode redeem</h3>
        <p>Tukarkan poin Anda dengan reward di halaman Poin &amp; Reward.</p>
        <a class="btn btn-gold btn-sm" href="/poin">Tukar poin</a>
      </div>`;

// Halaman Klaim Poin: formulir nomor pesanan, hasil klaim, dan kode redeem Anda.
export function klaimPage({
  user = null,
  pelanggan = null,
  result = null,
  vouchers = [],
  values = {},
  error = '',
  pesan = '',
  ok = false,
}) {
  const body = `
  <section class="page-head">
    <div class="wrap">
      <p class="eyebrow">Klaim Poin</p>
      <h1 class="display-sm">Masukkan nomor pesanan.</h1>
      <p class="lede lede-sm">Poin dihitung otomatis dari jumlah produk di pesanan Shopee atau TikTok Anda.
      Satu nomor pesanan hanya bisa diklaim satu kali.</p>
      ${accountBar(user, pelanggan)}
    </div>
  </section>

  <section class="wrap poin-page">
    ${alert(error, pesan, ok)}
    <div class="klaim-grid">
      <form class="panel form" method="post" action="/poin/klaim" novalidate>
        <div class="field">
          <label for="nomor">Nomor pesanan</label>
          <input id="nomor" name="nomor" type="text" inputmode="text" autocomplete="off" spellcheck="false"
            placeholder="250901MXA1B2C" value="${esc(values.nomor || '')}" required>
          <p class="hint">Contoh Shopee: 250901MXA1B2C · Contoh TikTok: 5789123456789012345</p>
        </div>
        <button class="btn btn-gold btn-block" type="submit">Klaim Poin</button>
        <p class="form-note">Satu nomor pesanan hanya bisa diklaim satu kali.</p>
      </form>
      ${
        result
          ? `<div class="panel result" role="status">
        <p class="eyebrow">Klaim berhasil</p>
        <p class="result-points">+${angka(result.poin)}<small>poin</small></p>
        <ul class="result-list">
          <li><span>Nomor pesanan</span><strong>${esc(result.nomor)}</strong></li>
          <li><span>Poin dari produk</span><strong>${angka(result.dasar)} poin</strong></li>
          <li><span>Bonus tier ${esc(result.tierLama.nama)}</span><strong>+${angka(result.bonus)} poin</strong></li>
          <li><span>Total poin Anda</span><strong>${angka(result.totalBaru)} poin</strong></li>
          <li><span>Tier saat ini</span><strong>${esc(result.tierBaru.nama)}</strong></li>
        </ul>
        <a class="btn btn-ghost btn-sm" href="/riwayat">Lihat riwayat pesanan</a>
      </div>`
          : `<aside class="panel aside">
        <h3>Belum bisa klaim?</h3>
        <p>Data pesanan diunggah admin secara berkala. Kalau nomor pesanan belum ditemukan,
        tunggu 1x24 jam setelah pesanan selesai, lalu coba lagi.</p>
        <h3>Aturan singkat</h3>
        <ul class="bullets">
          <li>1 botol 1 Liter = ${angka(1)} poin.</li>
          <li>1 botol 100 ml = ${angka(0.75)} poin.</li>
          <li>1 botol 60 ml = ${angka(0.5)} poin.</li>
          <li>Poin masuk ke akun yang sedang masuk.</li>
        </ul>
      </aside>`
      }
    </div>

    <div class="kode-blok">
      <div class="reward-head">
        <h2 class="h3">Kode redeem Anda</h2>
        <p class="form-note form-note-left">Kode dari poin yang sudah Anda tukar.</p>
      </div>
      ${daftarKode(vouchers)}
    </div>
  </section>`;
  return layout({ title: 'Klaim Poin', active: '/klaim', body, user });
}

// Halaman Riwayat Pesanan: daftar pesanan yang sudah diklaim akun ini.
export function riwayatPage({ user = null, pelanggan = null, pesanan = [] }) {
  const totalPoin = pesanan.reduce((n, p) => n + (Number(p.poin) || 0), 0);
  const body = `
  <section class="page-head">
    <div class="wrap">
      <p class="eyebrow">Riwayat Pesanan</p>
      <h1 class="display-sm">Pesanan yang sudah diklaim.</h1>
      <p class="lede lede-sm">Semua nomor pesanan yang pernah Anda klaim dengan akun ini.
      Total ${angka(pesanan.length)} pesanan dan ${angka(totalPoin)} poin.</p>
      ${accountBar(user, pelanggan)}
    </div>
  </section>

  <section class="wrap poin-page">
    ${
      pesanan.length
        ? `<div class="panel table-scroll"><table>
        <thead><tr><th>Nomor pesanan</th><th>Produk</th><th>Poin</th><th>Tanggal</th></tr></thead>
        <tbody>${pesanan
          .map(
            (p) => `<tr>
            <td><code>${esc(p.nomor)}</code></td>
            <td>${esc(produkTeks(p))}</td>
            <td>${angka(p.poin)}</td>
            <td>${tanggal(p.diklaim_pada || p.dibuat_pada)}</td>
          </tr>`
          )
          .join('')}</tbody></table></div>`
        : `<div class="panel empty-state">
        <h3 class="h3">Belum ada pesanan yang diklaim</h3>
        <p>Masukkan nomor pesanan Shopee atau TikTok Anda di halaman Klaim Poin.</p>
        <a class="btn btn-gold btn-sm" href="/klaim">Klaim poin</a>
      </div>`
    }
  </section>`;
  return layout({ title: 'Riwayat Pesanan', active: '/riwayat', body, user });
}
