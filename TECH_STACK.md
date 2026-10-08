# Tech Stack - Kedai Cle and Gema POS

Dokumen ini menjelaskan arsitektur teknologi, dependensi, dan alasan pemilihan komponen perangkat lunak yang digunakan dalam pengembangan aplikasi **Kedai Cle and Gema Point of Sale**.

---

## 🏗️ Gambaran Arsitektur

```
┌────────────────────────────────────────────────────────────────────────┐
│                          APLIKASI FRONTEND                             │
│                  React 19 + TypeScript + Vite 6                        │
└──────────────────┬─────────────────────────────────┬───────────────────┘
                   │                                 │
     ┌─────────────▼─────────────┐     ┌─────────────▼─────────────┐
     │      ANTARMUKA & UI       │     │     PERANGKAT KERAS       │
     │ Tailwind CSS v4 + Motion  │     │ Web Bluetooth ESC/POS     │
     │ Lucide Icons + Recharts   │     │ Browser Iframe Print      │
     └─────────────┬─────────────┘     └─────────────┬─────────────┘
                   │                                 │
                   └────────────────┬────────────────┘
                                    │
                      ┌─────────────▼─────────────┐
                      │    BACKEND AS A SERVICE   │
                      │  Firebase Cloud Firestore │
                      │ Real-time Sync & Rules    │
                      └───────────────────────────┘
```

---

## 💻 1. Core Framework & Build Tooling

| Teknologi | Versi | Fungsi & Alasan Pemilihan |
|---|---|---|
| **React** | `19.0.1` | Pustaka UI deklaratif modern. Memanfaatkan hook state lokal, re-rendering cepat, dan komponen modular tanpa beban overhead routing kompleks. |
| **TypeScript** | `~5.8.2` | Menyediakan pengetikan statis yang kuat (*type-safe*), mengurangi bug runtime, mendefinisikan interface transaksi, karyawan, dan katalog dengan presisi. |
| **Vite** | `6.2.3` | Bundler dan *build tool* berkecepatan tinggi dengan Fast Refresh instan untuk produktivitas pengembangan serta bundling produksi yang optimal. |
| **ESBuild / TSX** | `~0.25 / ~4.21` | Transpiler ultra-cepat untuk eksekusi file TypeScript dan skrip backend server. |

---

## 🎨 2. Styling, Ikon, & Animasi

| Pustaka | Versi | Fungsi & Alasan Pemilihan |
|---|---|---|
| **Tailwind CSS** | `4.1.14` | Framework utility-first generasi terbaru dengan compiler `@tailwindcss/vite`. Menghasilkan kode CSS minimal, responsif pada tablet dan smartphone, serta performa rendering tinggi. |
| **Motion** | `12.23.24` | Library animasi fluida untuk modal popup, transisi antar layar, dan feedback visual interaktif tanpa memperlambat antarmuka kasir. |
| **Lucide React** | `0.546.0` | Set ikon SVG modern, ringan, dan konsisten (ikon kasir, struk, printer, makanan, laporan, dan navigasi). |

---

## ☁️ 3. Backend, Database & Sinkronisasi

| Komponen | Versi | Peran |
|---|---|---|
| **Firebase JS SDK** | `12.17.0` | Penghubung utama ke ekosistem Google Cloud Firebase. |
| **Cloud Firestore** | NoSQL Document DB | Database dokumen real-time dengan sinkronisasi instan (*onSnapshot*). Memungkinkan multi-device kasir dan manajer melihat mutasi transaksi secara bersamaan tanpa reload manual. |
| **Firestore Security Rules** | Rules v2 | Menentukan hak akses pembacaan dan penulisan dokumen langsung di level database cloud. |

---

## 🖨️ 4. Hardware I/O & Mesin Cetak Struk

| Modul | Standar / API | Implementasi Teknis |
|---|---|---|
| **Web Bluetooth API** | BLE (Bluetooth Low Energy) | Komunikasi langsung dari browser ke printer thermal 58mm tanpa perlu driver khusus atau server lokal. Menggunakan Service UUID `000018f0-0000-1000-8000-00805f9b34fb`. |
| **ESC/POS Command Engine** | Binary Command Bytes | Konversi struk transaksi ke instruksi biner printer: Text alignment, Bold on/off, Double width, Line feeds, dan pemotongan kertas. |
| **BLE Chunking & Pacing** | Custom Buffer Slicing | Memecah data ESC/POS ke dalam paket 64 byte dengan delay 35ms antar pengiriman untuk menghindari *buffer overflow* pada mikrokontroler printer Bluetooth murah. |
| **Browser Print Engine** | Hidden Isolated IFrame | Mekanisme pencetakan cadangan (*fallback*) dokumen HTML berbasis CSS `@page 58mm` untuk printer USB atau dialog cetak browser bawaan. |

---

## 📊 5. Visualisasi Data & Ekspor Laporan

| Pustaka | Versi | Fungsi |
|---|---|---|
| **Recharts** | `3.10.1` | Visualisasi grafik batang dan garis untuk performa omzet harian, mingguan, dan tren pengeluaran operasional. |
| **jsPDF** | `4.2.1` | Pembangkit dokumen PDF di sisi klien untuk menghasilkan laporan penjualan format cetak A4. |
| **jspdf-autotable** | `5.0.8` | Plugin pembuatan tabel otomatis di PDF dengan penataan kolom rapi, nomor urut, dan format rupiah. |
| **XLSX (SheetJS)** | `0.18.5` | Pembangkit lembar kerja spreadsheet Excel (.xlsx) untuk pembukuan akuntansi dan arsip data toko. |

---

## 🛠️ 6. Format Mata Uang, Waktu & Utilitas

| Pustaka / Modul | Peran |
|---|---|
| **date-fns** (`4.4.0`) | Manipulasi dan formatting tanggal Indonesia (`dd/MM/yyyy HH:mm`) yang ringan dan modular. |
| **formatIDR (Custom)** | Pemformatan angka standar Indonesia menggunakan titik sebagai pemisah ribuan (contoh: `10000` menjadi `10.000`) dan penanganan input form dinamis. |

---

## 🌐 7. Lingkungan Server & Runtime

- **Runtime**: Node.js / Bun
- **Server Framework**: Express (`4.21.2`) untuk penyediaan proxy API dan asset static bila dijalankan sebagai fullstack bundle.
- **Port**: Default port 3000 (dukungan AI Studio preview & iframe hosting).
- **Environment Variables**: Menggunakan prefix `VITE_` untuk variabel frontend.
