// Aturan poin dan tier mxmlsm.
// Poin dihitung dari varian produk yang dibeli, bukan dari harga.
// Tier based on total poin (lifetime): Silver 0-24, Gold 25-69, Platinum 70-149, Diamond 150+.

export const VARIAN = [
  {
    key: 'qty_1l',
    label: 'Deodorant 1 Liter',
    nama: '1 Liter Deodorant Tawas',
    gambar: '/produk/deodorant-1-liter.webp',
    poin: 1,
    singkat: '1 L',
  },
  {
    key: 'qty_100ml',
    label: 'Deodorant 100 ml',
    nama: '100 ml Deodorant Tawas',
    gambar: '/produk/deodorant-100-ml.webp',
    poin: 0.75,
    singkat: '100 ml',
  },
  {
    key: 'qty_60ml',
    label: 'Deodorant 60 ml',
    nama: '60 ml Deodorant Tawas',
    gambar: '/produk/deodorant-60-ml.webp',
    poin: 0.5,
    singkat: '60 ml',
  },
];

export const PLATFORM = ['shopee', 'tiktok'];

export const TIERS = [
  {
    id: 'silver',
    nama: 'Silver',
    min: 0,
    bonus: 1,
    benefit: 'Penukaran 2 sampai 10 poin: Rp1.000, Rp4.000, Rp10.000.'
  },
  {
    id: 'gold',
    nama: 'Gold',
    min: 25,
    bonus: 1.05,
    benefit: 'Bonus 5% poin dan penukaran sampai Rp15.000.'
  },
  {
    id: 'platinum',
    nama: 'Platinum',
    min: 70,
    bonus: 1.1,
    benefit: 'Bonus 10% poin dan penukaran sampai Rp30.000.'
  },
  {
    id: 'diamond',
    nama: 'Diamond',
    min: 150,
    bonus: 1.15,
    benefit: 'Bonus 15% poin. 10 poin ditukar Rp30.000.'
  },
];

// Reward dibagi per tier. Setiap tier punya 3 pilihan penukaran.
// Pelanggan hanya bisa menukar reward pada tier yang sudah dicapai.
export const REWARDS = [
  // Silver
  { nama: 'Voucher Shopee Rp10.000', deskripsi: 'Kode redeem Shopee Rp10.000. Ditukar 10 poin.', poin: 10, min_tier: 'silver', kategori: 'rp10000' },
  { nama: 'Voucher Shopee Rp4.000', deskripsi: 'Kode redeem Shopee Rp4.000. Ditukar 5 poin.', poin: 5, min_tier: 'silver', kategori: 'rp4000' },
  { nama: 'Voucher Shopee Rp1.000', deskripsi: 'Kode redeem Shopee Rp1.000. Ditukar 2 poin.', poin: 2, min_tier: 'silver', kategori: 'rp1000' },
  // Gold
  { nama: 'Voucher Shopee Rp15.000', deskripsi: 'Kode redeem Shopee Rp15.000. Ditukar 13 poin.', poin: 13, min_tier: 'gold', kategori: 'rp15000' },
  { nama: 'Voucher Shopee Rp6.000', deskripsi: 'Kode redeem Shopee Rp6.000. Ditukar 6 poin.', poin: 6, min_tier: 'gold', kategori: 'rp6000' },
  { nama: 'Voucher Shopee Rp2.500', deskripsi: 'Kode redeem Shopee Rp2.500. Ditukar 3 poin.', poin: 3, min_tier: 'gold', kategori: 'rp2500' },
  // Platinum
  { nama: 'Voucher Shopee Rp30.000', deskripsi: 'Kode redeem Shopee Rp30.000. Ditukar 20 poin.', poin: 20, min_tier: 'platinum', kategori: 'rp30000' },
  { nama: 'Voucher Shopee Rp14.000', deskripsi: 'Kode redeem Shopee Rp14.000. Ditukar 10 poin.', poin: 10, min_tier: 'platinum', kategori: 'rp14000' },
  { nama: 'Voucher Shopee Rp6.000', deskripsi: 'Kode redeem Shopee Rp6.000. Ditukar 5 poin.', poin: 5, min_tier: 'platinum', kategori: 'rp6000' },
  // Diamond
  { nama: 'Voucher Shopee Rp30.000', deskripsi: 'Kode redeem Shopee Rp30.000. Ditukar 10 poin.', poin: 10, min_tier: 'diamond', kategori: 'rp30000' },
  { nama: 'Voucher Shopee Rp20.000', deskripsi: 'Kode redeem Shopee Rp20.000. Ditukar 5 poin.', poin: 5, min_tier: 'diamond', kategori: 'rp20000' },
  { nama: 'Voucher Shopee Rp10.000', deskripsi: 'Kode redeem Shopee Rp10.000. Ditukar 3 poin.', poin: 3, min_tier: 'diamond', kategori: 'rp10000' },
];

// Daftar kategori stok kode redeem yang masih dipakai reward.
export const KATEGORI_REWARD = [...new Set(REWARDS.map((r) => r.kategori))];

export function tierFor(totalPoin = 0) {
  let current = TIERS[0];
  for (const t of TIERS) if (totalPoin >= t.min) current = t;
  return current;
}

export function nextTier(totalPoin = 0) {
  const current = tierFor(totalPoin);
  const idx = TIERS.findIndex((t) => t.id === current.id);
  return TIERS[idx + 1] || null;
}

// Teks rentang tier, contoh: "0–24 poin", "25–69 poin", "150+ poin".
export function rentangTier(tier) {
  const idx = TIERS.findIndex((t) => t.id === tier.id);
  const next = TIERS[idx + 1];
  if (!next) return `${angkaBulat(tier.min)}+ poin`;
  return `${angkaBulat(tier.min)}–${angkaBulat(next.min - 1)} poin`;
}

const angkaBulat = (n) => String(Math.round(Number(n) || 0));

export function tierIndex(id) {
  const i = TIERS.findIndex((t) => t.id === id);
  return i < 0 ? 0 : i;
}

export const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

// Tampilkan nomor HP tanpa membuka semuanya: 0812••••890.
export const maskHp = (hp) => {
  const s = String(hp || '');
  if (!s) return '—';
  if (s.length < 7) return '•'.repeat(s.length);
  return `${s.slice(0, 4)}${'•'.repeat(Math.max(2, s.length - 7))}${s.slice(-3)}`;
};

export function hitungPoin({ qty_1l = 0, qty_100ml = 0, qty_60ml = 0 }) {
  return round2(qty_1l * 1 + qty_100ml * 0.75 + qty_60ml * 0.5);
}
