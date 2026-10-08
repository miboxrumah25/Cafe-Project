# Kedai Cle and Gema - Point of Sale (POS) & Manajemen Kafe

Aplikasi Point of Sale (POS) dan Sistem Manajemen Operasional berbasis web modern yang dirancang khusus untuk **Kedai Cle and Gema** (*"Masakan Penuh Cinta"*). Aplikasi ini menyediakan pengalaman kasir yang sangat cepat, dukungan pembayaran Tunai dan QRIS terintegrasi, cetak struk thermal via Bluetooth ESC/POS & Browser/USB, pembukuan pengeluaran operasional, manajemen katalog produk, manajemen staf/karyawan, serta laporan keuangan analitik lengkap dengan ekspor PDF & Excel.

---

## 📋 Daftar Isi
1. [Fitur Utama](#-fitur-utama)
2. [Alur Kerja Kasir (POS)](#-alur-kerja-kasir-pos)
3. [Perangkat & Cetak Struk Thermal](#-perangkat--cetak-struk-thermal)
4. [Struktur Folder](#-struktur-folder)
5. [Instalasi & Menjalankan Aplikasi](#-instalasi--menjalankan-aplikasi)
6. [Konfigurasi Lingkungan (.env)](#-konfigurasi-lingkungan-env)
7. [Dokumentasi Terkait](#-dokumentasi-terkait)

---

## ✨ Fitur Utama

### 1. Kasir Cepat (Point of Sale)
- **Pemilihan Tipe Pesanan di Awal**: Kasir wajib memilih jenis pesanan sebelum memilih menu:
  - 🍽️ **Makan di Tempat (Dine-in)**
  - 🛍️ **Dibungkus (Takeaway)**
  - 🛵 **Pesanan Online Aplikasi (Grab, Gojek, atau Shopee)** (otomatis menggunakan skema harga aplikasi online jika tersedia).
- **Varian Minuman Otomatis**: Deteksi minuman untuk pilihan varian **Panas** atau **Dingin**.
- **Catatan Pesanan Khusus**: Penambahan catatan per item (contoh: *"pedas sedang"*, *"tanpa es"*, *"gula pisah"*).
- **Format Rupiah Rapi**: Format angka rupiah dengan pemisah titik (contoh: `Rp 15.000`).
- **Pilihan Pembayaran Lengkap**:
  - **Tunai (Cash)**: Dilengkapi tombol nominal cepat, kalkulasi uang kembalian instan, dan validasi uang kurang.
  - **QRIS Dinamis**: Menampilkan kode QR resmi kedai beserta nominal total belanja.
- **Tampilan Struk Otomatis**: Setelah kasir menekan tombol "Selesai" pada transaksi QRIS maupun Tunai, jendela struk resmi langsung muncul seketika di layar lengkap dengan tombol cetak.

### 2. Pencetakan Struk Fleksibel (Thermal & Browser)
- **Struk Kasir (Customer Receipt)**: Menampilkan rincian pesanan, alamat kedai, nomor order unik (`CLE-001-DDMMYY`), metode pembayaran, dan ucapan terima kasih.
- **Struk Dapur (Kitchen Ticket)**: Didesain khusus untuk staf dapur dengan penonjolan kuantiti (`[2x]`), nama menu besar, serta catatan khusus tanpa rincian harga.
- **Dukungan Dual Printer**:
  - **Bluetooth Thermal 58mm (ESC/POS)**: Protokol BLE langsung dengan pengiriman paket 64-byte aman dan *pacing delay* untuk mencegah hilangnya teks pada kertas thermal.
  - **Cetak Browser / USB / Virtual Printer**: Fallback otomatis jika perangkat tidak memiliki Bluetooth atau koneksi dibatalkan kasir.

### 3. Riwayat Transaksi & Pembatalan
- Filter transaksi berdasarkan tanggal (Hari Ini, 7 Hari Terakhir, Bulan Ini, atau Rentang Tanggal Bebas).
- Fitur pencarian instan berdasarkan No. Order atau Nama Pelanggan.
- Cetak ulang struk kasir atau struk dapur kapan saja.
- Fitur edit dan pembatalan pesanan untuk kasir berwenang / admin.

### 4. Manajemen Biaya & Transaksi Operasional
- Pencatatan transaksi non-penjualan:
  - Pembelian Bahan Baku
  - Operasional & Utilitas
  - Tambah Modal / Penarikan Modal
  - Pembayaran Gaji Karyawan

### 5. Manajemen Menu & Katalog
- Tambah, ubah, dan hapus menu makanan dan minuman.
- Pengaturan harga Dine-in/Takeaway dan harga khusus Pesanan Online Aplikasi (Grab/Gojek/Shopee).
- Upload foto menu dan pemilihan kategori.

### 6. Manajemen Karyawan & Hak Akses Kasir
- Data staf lengkap (Nama, Posisi/Role, Kontak Telepon, Gaji).
- Pembuatan akun kasir khusus staf dengan username dan password.
- Role-Based Access Control (RBAC):
  - **Admin**: Akses penuh ke seluruh dashboard, laporan, keuangan, katalog, dan staf.
  - **Kasir**: Antarmuka terkunci khusus POS untuk mencegah manipulasi data master.

### 7. Laporan Keuangan & Analitik Bisnis
- Ringkasan omzet kotor, total pengeluaran, laba kotor, dan laba bersih.
- Grafik visual tren pendapatan harian dan bulanan menggunakan Recharts.
- Ekspor laporan satu klik ke format **PDF (A4 siap cetak)** dan **Excel (.xlsx)**.

---

## 🔄 Alur Kerja Kasir (POS)

```
[Mulai Pesanan Baru]
        ↓
[Pilih Tipe Pesanan: Makan di Tempat / Dibungkus / Online App]
        ↓
[Pilih Menu & Atur Varian / Catatan]
        ↓
[Input Nama Pelanggan]
        ↓
[Pilih Pembayaran: TUNAI atau QRIS]
    ├── TUNAI  → Masukkan nominal / klik pecahan → Selesai
    └── QRIS   → Tampilkan QRIS ke pelanggan → Kasir klik "Selesai"
        ↓
[TAMPILAN STRUK RESMI MUNCUL DI LAYAR]
        ↓
[Klik "Struk Kasir" / "Struk Dapur" / "Cetak Browser"]
        ↓
[Klik "Pesanan Baru" untuk melayani pelanggan berikutnya]
```

---

## 🖨️ Perangkat & Cetak Struk Thermal

1. **Spesifikasi Printer**: Printer Thermal 58mm dengan konektivitas Bluetooth ESC/POS standar (service UUID `000018f0-0000-1000-8000-00805f9b34fb`).
2. **Koneksi Web Bluetooth**:
   - Nyalakan Bluetooth di perangkat (Laptop, Tablet, atau Android Phone).
   - Saat menekan tombol **"Struk Kasir"**, pilih printer thermal dari jendela dialog browser.
   - Sistem akan otomatis mengingat koneksi dan mencetak data.
3. **Cetak Browser / USB**:
   - Jika menggunakan printer kasir USB kabel atau printer desktop, gunakan opsi **"Cetak Browser / USB"**.

---

## 📁 Struktur Folder

```
├── public/                 # Aset statis publik (logo, gambar QRIS, favicon)
│   ├── logo.jpeg           # Logo resmi Kedai Cle and Gema
│   └── qris.jpeg           # Gambar QRIS pembayaran statis
├── src/
│   ├── components/         # Komponen UI global
│   │   ├── LoginScreen.tsx # Layar otentikasi cepat Admin & Kasir
│   │   └── Sidebar.tsx     # Navigasi utama dengan pemisahan role
│   ├── config/             # Konfigurasi aplikasi
│   ├── lib/                # Library dan utility helpers
│   │   ├── auth.ts         # Otentikasi, session storage, admin defaults
│   │   ├── firebase.ts     # Inisialisasi Firebase & error handlers
│   │   ├── format.ts       # Format Rupiah (IDR) & helper angka
│   │   └── printer.ts      # Engine cetak ESC/POS Bluetooth & HTML Iframe
│   ├── views/              # Layar tampilan utama
│   │   ├── CatalogView.tsx # Manajemen katalog & harga produk
│   │   ├── EmployeesView.tsx # Data staf & hak akses kasir
│   │   ├── ExpensesView.tsx# Input pengeluaran operasional
│   │   ├── HistoryView.tsx # Riwayat penjualan & cetak ulang
│   │   ├── HomeView.tsx    # Dashboard ringkasan & quick metrics
│   │   ├── PosView.tsx     # Antarmuka kasir utama (POS)
│   │   ├── ReportsView.tsx # Laporan keuangan, grafik & ekspor PDF/Excel
│   │   └── TransactionsView.tsx # Jurnal mutasi kas masuk/keluar
│   ├── types.ts            # Definisi TypeScript interface & types
│   ├── App.tsx             # Root component & routing state
│   ├── main.tsx            # Entry point React 19
│   └── index.css           # Konfigurasi Tailwind CSS v4
├── firestore.rules         # Security rules database Cloud Firestore
├── firebase-blueprint.json # Skema entitas Firestore
├── metadata.json           # Metadata aplikasi & izin Web Bluetooth
├── package.json            # Daftar dependensi & npm scripts
├── tsconfig.json           # Konfigurasi TypeScript compiler
└── vite.config.ts          # Konfigurasi Vite bundler
```

---

## 🚀 Instalasi & Menjalankan Aplikasi

### Persyaratan Sistem
- Node.js versi 18 atau lebih tinggi
- Paket manager: `npm` atau `bun`

### Langkah-langkah Menjalankan Lokal

1. **Clone atau Buka Direktori Proyek**:
   ```bash
   cd /path/to/project
   ```

2. **Install Dependensi**:
   ```bash
   npm install
   ```

3. **Jalankan Development Server**:
   ```bash
   npm run dev
   ```
   Aplikasi akan berjalan pada `http://localhost:3000`.

4. **Build untuk Production**:
   ```bash
   npm run build
   ```

5. **Linting dan Pengecekan Tipe**:
   ```bash
   npm run lint
   ```

---

## 🔐 Akun Masuk Bawaan (Default Login)

Aplikasi dilengkapi dengan akun administrator awal untuk akses sistem:
- **Akun Owner**:
  - Username: `Owner`
  - Password: `*` (Dikelola oleh pemilik)
- **Akun Ferdy Agusta**:
  - Username: `ferdyagusta`
- **Akun Kasir**:
  - Dibuat dan dikelola oleh Admin melalui menu **Karyawan**.

---

## 📚 Dokumentasi Terkait
- [TECH_STACK.md](./TECH_STACK.md) - Rincian teknologi, library, dan arsitektur teknis.
- [DOCUMENTATION.md](./DOCUMENTATION.md) - Panduan operasional dan dokumentasi fitur lengkap.
- [SECURITY.md](./SECURITY.md) - Kebijakan keamanan, otentikasi, dan aturan data Firestore.
- [CHANGELOG.md](./CHANGELOG.md) - Riwayat pembaruan dan catatan versi aplikasi.
