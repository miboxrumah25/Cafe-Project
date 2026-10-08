# Dokumentasi Lengkap Aplikasi - Kedai Cle and Gema POS

Dokumentasi ini mencakup panduan teknis dan panduan operasional pengguna untuk seluruh fitur yang ada dalam aplikasi **Kedai Cle and Gema Point of Sale (POS)**.

---

## 📑 Daftar Isi
1. [Struktur Sistem & Konsep Dasar](#1-struktur-sistem--konsep-dasar)
2. [Panduan Operasional Kasir (POS)](#2-panduan-operasional-kasir-pos)
3. [Panduan Cetak Struk (Thermal ESC/POS & Browser)](#3-panduan-cetak-struk-thermal-escpos--browser)
4. [Panduan Riwayat Transaksi](#4-panduan-riwayat-transaksi)
5. [Panduan Pengeluaran & Mutasi Kas](#5-panduan-pengeluaran--mutasi-kas)
6. [Panduan Manajemen Katalog & Menu](#6-panduan-manajemen-katalog--menu)
7. [Panduan Manajemen Karyawan & Akun Kasir](#7-panduan-manajemen-karyawan--akun-kasir)
8. [Panduan Laporan & Ekspor Data](#8-panduan-laporan--ekspor-data)
9. [Struktur Dokumen Database Firestore](#9-struktur-dokumen-database-firestore)
10. [Panduan Pemecahan Masalah (Troubleshooting)](#10-panduan-pemecahan-masalah-troubleshooting)

---

## 1. Struktur Sistem & Konsep Dasar

Aplikasi ini dibangun menggunakan arsitektur **Single Page Application (SPA)** dengan sinkronisasi basis data real-time berbasis **Google Cloud Firestore**. 

### Peran Pengguna (User Roles)
- **Admin**: Pemilik toko atau manajer umum yang memiliki akses penuh ke seluruh modul sistem (Dashboard, Kasir, Riwayat, Pengeluaran, Jurnal Kas, Katalog, Karyawan, dan Laporan).
- **Kasir**: Staf operasional kafe yang dibatasi hanya untuk mengakses modul kasir utama (`POS`) demi keamanan data finansial dan integritas menu.

---

## 2. Panduan Operasional Kasir (POS)

Layar Kasir dirancang dengan alur intuitif dan cepat agar antrean pelanggan tertangani dengan efisien.

### Langkah 1: Memilih Tipe Pesanan (Order Type)
Saat pesanan baru dimulai, sistem akan mewajibkan kasir memilih salah satu dari 3 tipe pesanan:
1. **Makan di Tempat (Dine-in)**: Pesanan disantap langsung di meja kafe. Menggunakan harga standar kedai.
2. **Dibungkus (Takeaway)**: Pesanan dikemas untuk dibawa pulang. Menggunakan harga standar kedai.
3. **Pesanan Online Aplikasi (grab, gojek, atau shopee)**: Pesanan yang berasal dari kurir aplikasi online. Sistem secara otomatis menerapkan skema **Harga Pesanan Online** jika telah dikonfigurasi di katalog menu.

*Tips: Kasir dapat beralih tipe pesanan kapan saja melalui bilah info di bagian atas layar POS.*

### Langkah 2: Memilih Menu Makanan & Minuman
- Klik item menu dari daftar katalog. Menu dapat disaring berdasarkan kategori **Makanan** atau **Minuman**, atau dicari melalui kotak pencarian nama.
- **Pilihan Varian Dingin / Panas**: Jika item adalah minuman yang memiliki varian suhu, pop-up pilihan suhu akan muncul otomatis.
- **Menambah Catatan Pesanan**: Kasir dapat menambahkan catatan khusus pada masing-masing item (contoh: *"pedas level 2"*, *"tanpa es"*, *"sedikit gula"*). Catatan ini akan dicetak di struk kasir dan struk dapur.

### Langkah 3: Mengisi Nama Pelanggan
- Masukkan nama pemesan di kolom **Nama Pelanggan** (wajib diisi sebagai identifikasi pesanan dan panggilan dapur).

### Langkah 4: Memilih Metode Pembayaran
Klik tombol metode pembayaran di bagian bawah panel keranjang:

#### A. Pembayaran Tunai (Cash)
1. Pilih nominal cepat (contoh: `Rp 20.000`, `Rp 50.000`, `Rp 100.000`, atau `Uang Pas`).
2. Atau ketikkan nominal uang yang diterima pelanggan. Input dilengkapi tanda titik otomatis pemisah ribuan.
3. Sistem secara otomatis menampilkan uang kembalian.
4. Klik tombol **"Selesaikan Pembayaran"**.

#### B. Pembayaran QRIS
1. Klik tombol **"QRIS"**.
2. Modal pop-up akan menampilkan kode QRIS resmi Kedai Cle and Gema beserta total belanja yang harus dibayar pelanggan.
3. Setelah pelanggan berhasil melakukan scan dan pembayaran diverifikasi di mutasi/aplikasi merchant, kasir menekan tombol **"Selesai"**.
4. Transaksi langsung disimpan dan **modal struk resmi seketika muncul di layar**, siap untuk dicetak.

---

## 3. Panduan Cetak Struk (Thermal ESC/POS & Browser)

Setelah transaksi selesai, sistem menampilkan jendela pratinjau struk resmi dengan beberapa opsi cetak:

### 1. Struk Kasir (Customer Receipt)
- Tombol hijau **"Struk Kasir"** mengirimkan data ke printer thermal Bluetooth.
- Berisi header kafe, alamat lengkap, nomor order resmi (`CLE-001-DDMMYY`), nama pelanggan, daftar item belanja, subtotal, total akhir, metode pembayaran, nominal uang & kembalian, serta ucapan terima kasih.
- **Teknologi BLE Safe Chunks**: Data dikirim dalam paket 64 byte dengan jeda 35 milidetik untuk memastikan printer thermal 58mm tidak kehilangan baris teks item pesanan.

### 2. Struk Dapur (Kitchen Ticket)
- Tombol **"Struk Dapur"** mencetak tiket pesanan khusus untuk bagian masak/bar.
- Menonjolkan jumlah pesanan dengan ukuran font besar (`[2x]`), nama menu, dan instruksi catatan khusus. Tidak menyertakan nominal harga demi kesederhanaan tugas dapur.

### 3. Cetak Browser / USB (Fallback)
- Tombol **"Cetak Browser / USB"** membuka jendela dialog cetak standar sistem operasi.
- Digunakan jika kasir menggunakan printer kasir tipe kabel USB atau jika koneksi Bluetooth di perangkat kasir sedang tidak tersedia.

### 4. Tombol "Pesanan Baru"
- Membersihkan keranjang belanja dan mengembalikan antarmuka ke layar pemilihan tipe pesanan untuk melayani pelanggan berikutnya.

---

## 4. Panduan Riwayat Transaksi

Menu **Riwayat** memungkinkan staf berwenang memeriksa seluruh transaksi penjualan yang telah selesai:
- **Filter Rentang Waktu**: Pilih filter cepat seperti *Hari Ini*, *7 Hari Terakhir*, *Bulan Ini*, atau *Rentang Tanggal Custom*.
- **Pencarian Cepat**: Cari transaksi berdasarkan Nomor Order atau Nama Pelanggan.
- **Cetak Ulang**: Setiap kartu transaksi memiliki tombol cetak ulang untuk Struk Kasir maupun Struk Dapur jika pelanggan meminta nota tambahan.
- **Koreksi & Pembatalan**: Admin dapat melakukan pengeditan kuantiti atau pembatalan transaksi dengan alasan yang jelas.

---

## 5. Panduan Pengeluaran & Mutasi Kas

Menu **Pengeluaran** dan **Jurnal Kas** digunakan untuk mencatat aliran kas keluar dan masuk non-penjualan:
- **Bahan Baku**: Pembelian beras, daging, sayuran, bumbu, es batu, dan kemasan.
- **Operasional**: Pembayaran listrik, air, gas LPG, internet/Wi-Fi, dan perbaikan alat.
- **Tambah Modal / Penarikan**: Pencatatan injeksi modal awal kasir (*cash float*) atau penarikan laba oleh pemilik (*owner drawing*).
- **Gaji**: Pembayaran honor dan upah staf kedai.

Setiap catatan dilengkapi tanggal transaksi, kategori pengeluaran, nominal rupiah, dan keterangan tambahan.

---

## 6. Panduan Manajemen Katalog & Menu

Menu **Katalog** digunakan untuk mengelola produk yang dijual di kedai:
- **Tambah Menu**:
  - Nama produk (contoh: *"Nasi Goreng Spesial"*, *"Kopi Susu Cle"*).
  - Kategori: **Makanan** atau **Minuman**.
  - **Harga Standar (Dine-in / Takeaway)**: Harga makan di tempat atau bungkus langsung.
  - **Harga Pesanan Online (Grab/Gojek/Shopee)**: Harga khusus saat pesanan berasal dari kurir online.
  - Foto produk (opsional).
- **Edit & Hapus Menu**: Mengubah harga atau menonaktifkan menu yang sedang habis.

---

## 7. Panduan Manajemen Karyawan & Akun Kasir

Menu **Karyawan** memungkinkan pemilik mengatur data tim:
- **Pencatatan Staf**: Nama lengkap, posisi (Koki, Barista, Kasir, Waiter), nomor telepon WhatsApp, gaji pokok bulanan, dan foto identitas (opsional).
- **Pembuatan Akun Kasir**:
  - Centang opsi **"Beri Akses Kasir"**.
  - Tentukan **Username** dan **Password** khusus untuk staf tersebut.
  - Saat staf login menggunakan akun ini, mereka langsung diarahkan ke layar POS kasir dengan hak akses aman.

---

## 8. Panduan Laporan & Ekspor Data

Menu **Laporan** menyajikan analitik performa finansial kedai secara komprehensif:
- **Ringkasan Finansial**:
  - Total Pendapatan Kotor (Omzet)
  - Total Pengeluaran Operasional & Bahan Baku
  - Laba Kotor & Laba Bersih
  - Total Jumlah Transaksi
- **Grafik Tren**: Grafik visual interaktif omzet harian dan mingguan menggunakan Recharts.
- **Ekspor Dokumen**:
  - **Ekspor PDF**: Menghasilkan dokumen A4 siap cetak dengan logo, tabel rapi (*jspdf-autotable*), dan rincian transaksi lengkap.
  - **Ekspor Excel (.xlsx)**: Menghasilkan lembar spreadsheet untuk analisis akuntansi lebih lanjut di Microsoft Excel atau Google Sheets.

---

## 9. Struktur Dokumen Database Firestore

### Koleksi `transactions`
Menyimpan riwayat penjualan kasir dan mutasi kas:
```typescript
{
  type: 'sale' | 'purchase' | 'capital_in' | 'capital_out' | 'salary',
  orderNumber: "CLE-001-081026",
  orderType: 'dine-in' | 'takeaway' | 'grabfood',
  customerName: "Budi Santoso",
  totalAmount: 45000,
  paymentMethod: 'cash' | 'qris',
  cashPaid: 50000,
  changeAmount: 5000,
  items: [
    {
      name: "Nasi Ayam Bakar",
      qty: 2,
      price: 20000,
      subtotal: 40000,
      notes: "Sambal dipisah"
    },
    {
      name: "Es Teh Manis",
      qty: 1,
      price: 5000,
      subtotal: 5000,
      variant: "dingin"
    }
  ],
  createdAt: Timestamp
}
```

### Koleksi `catalog`
Menyimpan daftar produk:
```typescript
{
  name: "Kopi Susu Cle",
  price: 15000,
  grabFoodPrice: 18000,
  type: 'sale',
  category: 'minuman',
  image: "...",
  createdAt: Timestamp,
  updatedAt: Timestamp
}
```

### Koleksi `employees`
Menyimpan data staf dan kredensial kasir:
```typescript
{
  name: "Siti Rahma",
  role: "Kasir",
  phone: "081234567890",
  salary: 2500000,
  hasKasirAccess: true,
  username: "siti_kasir",
  password: "...",
  createdAt: Timestamp,
  updatedAt: Timestamp
}
```

---

## 10. Panduan Pemecahan Masalah (Troubleshooting)

### Q1: Printer Bluetooth tidak muncul saat menekan tombol "Struk Kasir"?
- Pastikan printer thermal dalam kondisi menyala (lampu indikator aktif) dan memiliki kertas struk.
- Pastikan Bluetooth pada perangkat komputer/tablet/HP Anda telah diaktifkan.
- Pastikan browser yang digunakan mendukung Web Bluetooth API (Google Chrome, Microsoft Edge, atau Opera).
- Jika dialog dibatalkan, sistem akan secara otomatis mengalihkan ke pencetakan browser tanpa pesan error yang mengganggu.

### Q2: Struk tercetak tetapi daftar makanan/minumannya kosong atau terpotong?
- Masalah ini telah diatasi pada versi v1.3.0 dengan membatasi ukuran transmisi Bluetooth ke 64 byte dengan pacing delay 35ms.
- Pastikan menggunakan versi aplikasi terbaru. Jika masih terjadi pada printer thermal tertentu, gunakan tombol **"Cetak Browser / USB"**.

### Q3: Tampilan struk tidak muncul setelah memilih "Selesai" pada QRIS?
- Di versi terbaru v1.3.0, alur telah dioptimalkan agar setelah tombol "Selesai" ditekan, jendela struk resmi langsung tampil di layar beserta tombol cetak instan.

### Q4: Harga menu berbeda saat memilih Pesanan Online Aplikasi?
- Ini adalah fitur otomatis. Jika menu memiliki `Harga Pesanan Online` yang diatur di katalog, sistem akan menerapkan harga tersebut untuk pesanan Grab/Gojek/Shopee. Jika ingin sama dengan harga biasa, samakan nominal kedua harga di menu Katalog.
