# Changelog - Kedai Cle and Gema POS

Semua perubahan dan pembaruan penting pada aplikasi POS Kedai Cle and Gema dicatat dalam dokumen ini.

---

## [v1.6.0] - 2026-10-09

### 🚀 Ditambahkan (Added)
- **Seleksi & Filter Tanggal di Menu Riwayat Order (`HistoryView`)**:
  - **Toolbar Pemilih Tanggal Terdedikasi**: Pengguna dapat memilih tanggal spesifik melalui pemilih tanggal (*Date Picker*) bawaan kalender.
  - **Tombol Pintas Tanggal Cepat**: Tersedia tombol cepat **"Hari Ini"**, **"Kemarin"**, dan **"Semua Tanggal"** serta tombol **"Reset"**.
  - **Bawaan Default "Hari Ini"**: Secara otomatis menampilkan pesanan hari ini saat menu dibuka agar kasir/admin langsung fokus ke transaksi operasional harian.
  - **Sinkronisasi Otomatis Kartu Statistik (Omset, Tunai, QRIS)**: Nilai total omset, transaksi tunai, dan QRIS pada kartu ringkasan di atas otomatis terhitung sesuai tanggal yang sedang dipilih, sangat praktis untuk *closing shift* harian.
  - **Status & Banner Tanggal Aktif**: Menampilkan label tanggal yang sedang dipantau serta jumlah order yang ditemukan.
  - **Umpan Balik Status Kosong Cerdas**: Jika tanggal tertentu belum memiliki order, sistem menyediakan pesan informatif dan tombol langsung untuk kembali ke *"Tampilkan Semua Riwayat Tanggal"*.
- **Pembukaan Akses Menu Riwayat Order untuk Kasir (Non-Admin)**:
  - Menu **"Riwayat Order"** kini ditampilkan di sidebar kasir di samping menu **"Kasir" (POS)**, baik di desktop maupun drawer navigasi HP/tablet.
  - **Hak Akses Kasir**: Kasir diizinkan untuk melihat daftar transaksi, membuka detail struk pesanan, dan mencetak ulang struk kasir atau struk dapur.
  - **Proteksi Keamanan Admin (Role Guard)**: Tombol **"Edit"** dan **"Hapus"** disembunyikan untuk kasir dan diproteksi ketat pada kode program sehingga hanya Admin yang dapat mengubah atau menghapus transaksi.

---

## [v1.5.0] - 2026-10-08

### 🚀 Ditambahkan (Added)
- **Menu Log Aktivitas Sistem (Audit Trail) Terdedikasi Khusus Admin**:
  - Menu **"Log Aktivitas"** ditambahkan di sidebar khusus untuk peran **Admin**. Akun kasir tidak dapat melihat menu ini di sidebar desktop maupun drawer mobile.
  - Penjagaan keamanan ganda (*strict access control*) pada `App.tsx` dan `LogsView.tsx` memastikan jika akun non-admin mencoba membuka halaman ini, sistem langsung menampilkan blokade *"Akses Terbatas"*.
- **Pencatatan Audit Log Lengkap (Real-Time Firestore `activity_logs`)**:
  - **Login Kasir & Admin**: Mencatat setiap kali pengguna (nama, username, peran) berhasil login ke aplikasi.
  - **Transaksi & Order Baru**: Mencatat nomor order, tipe pesanan (Dine-in, Takeaway, Online Grab/Gojek/Shopee), nama pelanggan, nominal, serta metode pembayaran (Tunai / QRIS).
  - **Aksi Kritikal (Edit & Hapus Transaksi)**: Mencatat secara mendalam perubahan kuantiti/nominal dan penghapusan transaksi permanen beserta detail nominal sebelumnya.
  - **Cetak & Cetak Ulang Struk**: Mencatat setiap kali kasir mencetak struk kasir, struk dapur, atau cetak ulang via browser/USB.
  - **Pengeluaran & Belanja Bahan Baku**: Mencatat pencatatan nota belanja kas keluar.
  - **Transaksi Modal & Gaji**: Mencatat mutasi kas penambahan modal, penarikan dana, dan pembayaran gaji karyawan.
  - **Katalog Menu**: Mencatat penambahan, perubahan harga/kategori, dan penghapusan menu makanan/minuman.
  - **Manajemen Karyawan**: Mencatat pendaftaran karyawan baru, perbaruan akun/akses kasir, dan penghapusan karyawan.
- **Fitur Interaktif & Analitik di Log Aktivitas**:
  - **Kartu Ringkasan KPI**: Menampilkan jumlah aktivitas hari ini, total order penjualan, aksi kritikal (hapus & edit), dan pengeluaran kas.
  - **Filter Kategori Komprehensif**: Tab filter instan (*Semua, Penjualan, ⚠️ Edit & Hapus Kritikal, Pengeluaran & Kas, Katalog Menu, Karyawan, Login & Akses*).
  - **Filter Berdasarkan Pelaku (User)**: Dropdown dinamis untuk melacak aktivitas kasir atau admin tertentu.
  - **Filter Rentang Waktu**: Pilihan cepat Hari Ini, 7 Hari Terakhir, Bulan Ini, dan Semua Riwayat.
  - **Pencarian Real-Time (Search Bar)**: Mencari nomor order, nama pelanggan, keterangan, atau username pelaku secara instan.
  - **Modal Detail Log**: Mengklik kartu log membuka detail kejadian lengkap beserta rekaman JSON metadata teknis.
  - **Ekspor Laporan Log ke CSV**: Tombol *"Ekspor CSV"* dengan penanganan format UTF-8 BOM untuk diunduh dan dibuka rapi di Microsoft Excel atau Google Sheets.

---

## [v1.4.0] - 2026-10-08

### 🚀 Ditambahkan (Added)
- **Implementasi Cetak Logo pada Struk Thermal Bluetooth (ESC/POS 58mm)**:
  - Mengimplementasikan raster bitmap converter menggunakan perintah standar `GS v 0` (`0x1D 0x76 0x30 0x00`) untuk mencetak logo Kedai Cle and Gema ("Masakan Penuh Cinta") langsung ke printer thermal mini Bluetooth 58mm.
  - Menerapkan algoritma **Floyd-Steinberg dithering** sehingga detail ilustrasi ibu dan anak, mangkuk masakan, dan bayangan tetap halus dan artistik (seperti cetak foto koran) tanpa menjadi blok hitam pekat.
  - Teks *"KEDAI CLE & GEMA"* dan *"MASAKAN PENUH CINTA"* serta garis tepi diperkuat dengan *contrast thresholding* agar tercetak tebal, tajam, dan sangat mudah dibaca.
  - Gambar diposisikan presisi di tengah (*centered*) dengan lebar kanvas standar 384 dot.
- **Implementasi Cetak Logo pada Struk Browser / USB (`window.print`)**:
  - Mengonversi logo menjadi format *inline Base64 data URL* instan saat pratinjau struk dimuat sehingga logo langsung tersedia di memori tanpa jeda unduh jaringan.
  - Memperbarui sistem `iframe` cetak agar otomatis menunggu aset gambar selesai dimuat dan dirender sebelum memanggil fungsi `print()`, memastikan logo tidak lagi hilang atau blank saat dicetak via PC/USB/Kabel.
- **Pengaturan & Saklar (Toggle) Cetak Logo**:
  - Menyediakan opsi *"Cetak Logo pada Struk"* di modal struk pembayaran kasir (`PosView`) dan riwayat transaksi (`HistoryView`).
  - Preferensi disimpan otomatis ke penyimpanan lokal (`localStorage`) sehingga kasir bebas memilih mencetak dengan logo atau teks standar untuk menghemat kertas saat antrean ramai.
- **Optimasi UI/UX Khusus Layar Smartphone / Mobile Portrait**:
  - **Menu Layar Penuh di Mobile**: Area katalog menu kasir kini dapat digulir 100% tinggi layar ponsel tanpa terhimpit keranjang di bawah.
  - **Floating Action Bar Keranjang**: Saat item dipilih, muncul bilah aksi melayang (*floating action bar*) di bagian bawah layar ponsel yang menampilkan total item, nominal belanja, dan tombol *"Lihat & Bayar"*.
  - **Bottom Sheet Drawer Keranjang**: Mengetuk bilah aksi akan membuka laci keranjang layar penuh dari bawah (*bottom sheet*) dengan pegangan tarik, input nama pelanggan, daftar item lengkap dengan catatan, dan tombol pembayaran Tunai & QRIS yang besar dan mudah ditekan.
  - **Perbaikan Rasio Logo**: Seluruh kontainer logo (Login Screen, Sidebar Desktop, dan Top Bar Mobile) diperbarui dengan kontainer `rounded-2xl` dan `object-contain` agar teks nama kedai dan slogan tidak terpotong.
  - **Tombol Aksi Riwayat Transaksi**: Ditata ulang agar nyaman untuk sentuhan jempol di layar HP tanpa risiko salah tekan.
- **Favicon & Brand Icon Kedai Cle and Gema**:
  - Memasang logo resmi Kedai Cle and Gema sebagai favicon browser (`favicon.ico` dan `/logo.jpeg`) serta `apple-touch-icon` pada `index.html`.
  - Tab browser kini menampilkan ikon logo kedai dengan jelas dan profesional di samping judul halaman.

---

## [v1.3.0] - 2026-10-08

### 🚀 Ditambahkan (Added)
- **Alur Wajib Pilih Tipe Pesanan**:
  - Kasir kini diwajibkan menentukan tipe pesanan terlebih dahulu sebelum mengakses daftar menu:
    - **Makan di Tempat** (Dine-in)
    - **Dibungkus** (Takeaway)
    - **Pesanan Online Aplikasi (grab, gojek, atau shopee)**
  - Tampilan visual layar pilihan tipe pesanan dilengkapi kartu interaktif dan ikon yang informatif.
- **Pemisah Ribuan Titik pada Input Pembayaran**:
  - Input nominal uang tunai kini otomatis memformat angka dengan tanda titik pemisah ribuan (contoh: `50.000`, `100.000`) demi kemudahan pembacaan dan pencegahan salah input nominal.
- **Tampilan Struk Otomatis Pasca-QRIS**:
  - Saat kasir menekan tombol **"Selesai"** pada modal QRIS, struk transaksi kini **langsung muncul seketika di layar**, siap untuk dicetak tanpa tertunda atau kembali ke layar pilihan tipe pesanan.
- **Tombol Cetak Browser / USB Terdedikasi**:
  - Tombol alternatif *"Cetak Browser / USB"* disematkan di modal struk kasir untuk perangkat yang tidak menggunakan printer Bluetooth.

### 🔧 Diperbaiki (Fixed)
- **Perbaikan Penyimpanan Transaksi QRIS & Tampilan Struk Kasir**:
  - Memperbaiki bug pada payload dokumen Firestore saat metode pembayaran QRIS dipilih. Sebelumnya, `cashPaid` dan `changeAmount` bernilai `undefined`, yang menyebabkan Firestore SDK menolak dokumen dengan error `Unsupported field value: undefined`.
  - Field dokumen kini disanitasi secara ketat sehingga transaksi QRIS tersimpan sukses 100% dan modal struk nota pembayaran langsung muncul di layar seketika setelah kasir menekan tombol **"Selesai"**.
  - Ditambahkan badge dan status cetak `LUNAS (QRIS)` pada struk kasir, baik di layar, cetak browser/USB, maupun printer thermal Bluetooth ESC/POS.
- **Perbaikan Isi Pesanan Terpotong pada Cetak Struk Kasir**:
  - Menemukan dan mengatasi masalah paket data biner Bluetooth ESC/POS yang terlalu besar (512-byte) yang menyebabkan *buffer overflow* pada printer thermal mini sehingga baris item pesanan tidak tercetak.
  - Mengimplementasikan pemotongan paket data aman sebesar **64-byte** dengan jeda **pacing delay 35ms** antar pengiriman paket biner.
  - Merapikan penataan baris ESC/POS 32-kolom agar nama item, kuantiti, harga satuan, dan subtotal sejajar dan tercetak utuh.
- **Penanganan Pembatalan Web Bluetooth Chooser**:
  - Menghilangkan pesan error saat kasir menutup atau membatalkan dialog pemilihan perangkat Bluetooth (`User cancelled the requestDevice() chooser` / `NotFoundError` / `AbortError`).
  - Sistem kini secara otomatis dan anggun mengalihkan (*fallback*) pencetakan ke dialog printer bawaan browser.
- **Optimasi Penomoran Order Harian**:
  - Menghindari error kebutuhan indeks komposit Firestore pada query nomor order harian (`CLE-XXX-DDMMYY`) dengan menyederhanakan filter rentang tanggal.

---

## [v1.2.0] - 2026-10-05

### 🚀 Ditambahkan (Added)
- **Dukungan Harga Khusus Aplikasi Online (Grab / Gojek / Shopee)**:
  - Katalog produk kini mendukung kolom `grabFoodPrice` (Harga Pesanan Online).
  - Jika kasir memilih tipe pesanan *"Pesanan Online Aplikasi"*, keranjang belanja otomatis mengaplikasikan harga online.
- **Pemisahan Cetak Struk Kasir vs Struk Dapur**:
  - **Struk Dapur**: Mencetak tiket pesanan dengan ukuran font kuantiti besar (`[2x]`), nama menu tebal, dan catatan khusus tanpa menampilkan harga/nominal uang.
  - **Struk Kasir**: Mencetak nota pembayaran lengkap dengan harga, rincian pembayaran, kembalian, dan ucapan terima kasih.
- **Pembaruan Alamat Resmi Kedai**:
  - Mengintegrasikan alamat resmi: *"Dusun Wagir 1 RT 010/ RW 00. Desa Bengle. Kecamatan Majalaya. Karawang. Jawa Barat."* ke dalam template nota thermal dan tampilan antarmuka.

---

## [v1.1.0] - 2026-10-01

### 🚀 Ditambahkan (Added)
- **Sistem Otentikasi Cepat dengan Pemilihan Akun**:
  - Antarmuka login dengan pemilihan user cepat (Admin Ferdy Agusta, Owner, dan staf kasir).
- **Pembatasan Hak Akses Berbasis Role (RBAC)**:
  - Pengguna dengan peran **Kasir** secara otomatis dikunci hanya pada modul POS Kasir.
  - Pengguna **Admin** memiliki akses penuh ke Laporan, Katalog, Karyawan, Biaya, dan Pengaturan.
- **Modul Pengeluaran Operasional & Kas Masuk/Keluar**:
  - Pencatatan transaksi non-penjualan (Bahan Baku, Operasional, Penarikan, Tambah Modal, dan Gaji).
- **Laporan Keuangan & Ekspor**:
  - Grafik tren pendapatan dan pengeluaran menggunakan Recharts.
  - Ekspor laporan satu klik ke format PDF (A4) dan Excel (.xlsx).

---

## [v1.0.0] - 2026-09-20

### 🚀 Peluncuran Perdana (Initial Release)
- Aplikasi POS kasir berbasis web untuk Kedai Cle and Gema.
- Integrasi database Cloud Firestore untuk penyimpanan data real-time.
- Manajemen katalog menu (makanan & minuman) dengan pilihan varian panas/dingin.
- Pembayaran Tunai dengan tombol pecahan cepat.
- Tampilan QRIS statis untuk pembayaran non-tunai.
- Cetak struk awal melalui Web Bluetooth API.
