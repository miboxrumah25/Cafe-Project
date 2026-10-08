/**
 * Konfigurasi Feature Flags Aplikasi Kedai Cle and Gema.
 * 
 * Pengaturan operasional simple cafe:
 * - ENABLE_CAPITAL_MANAGEMENT: false
 *   Mengunci dan menyembunyikan fitur penambahan modal dari UI,
 *   sehingga pengguna tidak bingung dan kalkulasi keuangan fokus murni pada:
 *   Omset Penjualan, Total Pengeluaran, dan Laba Bersih (Per Hari, Minggu, Bulan, Tahun).
 * 
 * - ENABLE_CASH_BALANCE: false
 *   Mengunci dan menyembunyikan fitur saldo kas, menggantikannya dengan Laba / Keuntungan Sampai Saat Ini.
 * 
 * - Jika developer membutuhkan fitur ini kembali, cukup ubah nilai menjadi `true`.
 */
export const FEATURE_FLAGS = {
  ENABLE_CAPITAL_MANAGEMENT: false,
  ENABLE_CASH_BALANCE: false,
};
