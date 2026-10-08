# Kebijakan Keamanan (Security Policy) - Kedai Cle and Gema POS

Dokumen ini menjelaskan arsitektur keamanan, perlindungan data pengguna, hak akses, serta rekomendasi penguatan (*hardening*) pada aplikasi **Kedai Cle and Gema Point of Sale**.

---

## 🛡️ Model Hak Akses (Role-Based Access Control - RBAC)

Aplikasi mengimplementasikan pemisahan wewenang yang tegas antara **Admin** dan **Kasir**:

```
┌────────────────────────────────────────────────────────────────┐
│                       SISTEM OTENTIKASI                        │
└───────────────────────────────┬────────────────────────────────┘
                                │
        ┌───────────────────────┴───────────────────────┐
        ▼                                               ▼
┌───────────────────────────────┐       ┌───────────────────────────────┐
│          ROLE ADMIN           │       │          ROLE KASIR           │
│   (Owner, Ferdy Agusta)       │       │    (Staf Karyawan Kasir)      │
├───────────────────────────────┤       ├───────────────────────────────┤
│ • Akses POS Kasir             │       │ • Akses POS Kasir             │
│ • Lihat Riwayat & Hapus       │       │ • Cetak Struk Transaksi       │
│ • Kelola Menu & Harga         │       │ ❌ Tidak bisa buka Laporan    │
│ • Kelola Biaya & Pengeluaran  │       │ ❌ Tidak bisa buka Keuangan   │
│ • Kelola Data Karyawan & Gaji │       │ ❌ Tidak bisa ubah Menu/Harga │
│ • Laporan Finansial & Ekspor  │       │ ❌ Tidak bisa kelola Karyawan │
└───────────────────────────────┘       └───────────────────────────────┘
```

### 1. Pembatasan di Level Antarmuka (UI Guard)
- Pengguna yang masuk dengan peran `cashier` secara otomatis dikunci pada modul kasir (`PosView`). Navigasi ke modul manajemen, data karyawan, pengeluaran, dan laporan finansial dinonaktifkan secara programatis di komponen `App.tsx` dan `Sidebar.tsx`.
- Kasir tidak dapat melihat total omzet bulanan, data gaji rekan kerja, atau mengubah harga menu di katalog.

### 2. Sanitasi Sesi Penyimpanan Lokal (Session Sanitization)
- Informasi sesi pengguna aktif disimpan di `localStorage` melalui fungsi `setActiveUser`.
- Sebelum disimpan, **bidang kata sandi (`password`) secara eksplisit dihapus/dibersihkan** dari objek sesi untuk mencegah pencurian kredensial melalui inspeksi storage browser:
  ```typescript
  export function setActiveUser(user: AppUser | null): void {
    if (user) {
      const { password, ...safeUser } = user;
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(safeUser));
    } else {
      localStorage.removeItem(USER_STORAGE_KEY);
    }
  }
  ```

---

## 🔒 Keamanan Database Cloud Firestore

### Status Aturan Firestore (`firestore.rules`)
Struktur aturan saat ini dirancang untuk kemudahan operasional kasir multi-device di area toko:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read, write: if true;
    }
  }
}
```

### Validasi Skema Data (`firebase-blueprint.json`)
Setiap data yang masuk ke database divalidasi strukturnya di sisi aplikasi mengikuti skema `firebase-blueprint.json`:
- **`transactions`**: Memeriksa tipe data angka untuk `totalAmount`, validasi array `items`, tipe transaksi enum (`sale`, `purchase`, `capital_in`, dsb), dan timestamp `createdAt`.
- **`catalog`**: Memeriksa batasan panjang nama produk, kepatuhan harga positif, dan kategori yang sah.
- **`employees`**: Melindungi integritas data staf dan penanda akses kasir `hasKasirAccess`.

---

## 🖨️ Keamanan Perangkat Keras & Web Bluetooth

1. **Eksplisit User Gesture**:
   - Web Bluetooth API menerapkan batasan keamanan browser W3C di mana dialog pemindaian printer Bluetooth (`navigator.bluetooth.requestDevice`) hanya dapat dipicu melalui interaksi klik langsung pengguna (*user gesture*).
2. **Isolasi Frame Cetak (Isolated IFrame)**:
   - Pencetakan struk HTML dijalankan dalam iframe tersembunyi yang dibuat secara dinamis dan dibersihkan dari DOM setelah dialog cetak dipicu, mencegah injeksi dokumen lintas dokumen.
3. **Filter Service UUID**:
   - Permintaan koneksi Bluetooth dikunci hanya pada UUID layanan printer thermal standar (`000018f0-0000-1000-8000-00805f9b34fb`) untuk mencegah aplikasi tersambung ke perangkat BLE yang tidak diizinkan.

---

## 🚀 Rekomendasi Penguatan Keamanan untuk Skala Produksi (Hardening Checklist)

Bagi pengembang yang ingin meningkatkan tingkat keamanan ke standar enterprise:

1. **Integrasi Firebase Authentication Resmi**:
   - Beralih dari autentikasi dokumen Firestore kustom ke Firebase Auth (Email/Password atau Phone Auth).
2. **Kriptografi & Hashing Kata Sandi**:
   - Gunakan fungsi hashing satu arah berbasis industri (seperti bcrypt atau Argon2) pada kredensial kasir/admin sebelum disimpan ke database.
3. **Aturan Firestore Berbasis Token Autentikasi**:
   - Perbarui `firestore.rules` agar hanya pengguna terotentikasi dengan custom claim admin yang dapat menulis data pada koleksi `employees`, `catalog`, dan membaca seluruh laporan pengeluaran.
4. **Content Security Policy (CSP)**:
   - Terapkan header CSP ketat pada server web untuk mencegah serangan Cross-Site Scripting (XSS).

---

## 📬 Pelaporan Kerentanan Keamanan (Vulnerability Disclosure)

Jika Anda menemukan potensi celah keamanan atau bug terkait privasi data dalam aplikasi ini:
1. Hubungi administrator sistem atau pemilik aplikasi melalui email: `mibox.rumah25@gmail.com`.
2. Mohon sertakan langkah-langkah reproduksi masalah secara detail (*Proof of Concept*).
3. Tim pengembang akan meninjau dan merilis perbaikan prioritas dalam tempo 1-3 hari kerja.
