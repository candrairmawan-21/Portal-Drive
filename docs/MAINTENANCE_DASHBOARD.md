# Layout Toko — Maintenance Progress Dashboard

Menu **Layout Toko** (sidebar, di bawah Monitoring Tugas). Saat dibuka, bagian atas halaman
menampilkan dashboard ringkasan maintenance rak; di bawahnya layout rak per lantai/zona dan
panel detail untuk mengisi maintenance.

| File | Peran |
|---|---|
| `js/maintenance.js` | UI, filter, form, export (IIFE; hanya `loadMaintenance` yang diekspos) |
| `backend/maintenance-backend.gs` | Apps Script **terpisah**: temukan toko dari folder Drive, baca database toko, validasi, simpan |
| `index.html` | tombol sidebar `menu-maintenance` + `<main id="section-maintenance">` |
| `js/app.js` | `switchView('maintenance')`, daftar section/tombol, sembunyikan menu untuk guest |

## Aturan inti

- **Progress = Rak selesai / Total rak aktif x 100%.** Rak `active = FALSE` tidak dihitung.
- **Rak selesai** bila semua field wajib (`MAINT_FIELDS` dengan `required: true`) tersimpan **dan**
  lolos validasi backend. Status dihitung backend (`maintEvaluateRack_`) setiap kali data dibaca,
  bukan dipercaya dari kolom `status` di sheet atau dari frontend. Jadi menambah field wajib baru
  otomatis mengembalikan rak lama ke "belum selesai" sampai dilengkapi.
- Save **parsial diperbolehkan** (mis. baru PIC dan kebersihan): data tersimpan, rak tetap *pending*,
  UI menyebut field yang belum lengkap. Nilai yang **tidak valid** ditolak seluruhnya (tidak ada yang tersimpan).
- Setelah Save berhasil, backend mengembalikan overview terbaru dan seluruh dashboard dihitung ulang
  tanpa muat ulang halaman.
- Banyak lantai: lantai dikelompokkan otomatis dari kolom `floor` dan diurutkan natural
  (1, 2, 10, B1…); daftar progress lantai bisa di-scroll.

## Database per toko (terdeteksi otomatis)

Satu Google Spreadsheet per toko, semuanya ditaruh di **satu folder Drive** (`MAINT_DB_FOLDER_ID`).
Backend membaca isi folder itu, jadi **tidak ada daftar toko/ID spreadsheet yang diketik di kode**.

- Nama file = `KODE - Nama Toko` (mis. `SLSQ - MR DIY Solo Square`) atau cukup `KODE`. Kode = kata pertama.
- **Toko baru** = taruh/salin spreadsheet baru ke folder. Selesai; tanpa edit kode, tanpa deploy ulang.
  (Daftar toko di-cache 5 menit; toko yang baru ditambahkan tetap langsung terbaca saat dipilih.)
- Dua file dengan kode sama: yang namanya lebih dulu secara alfabet dipakai.
- Sheet `RACKS`, `MAINTENANCE`, `MAINTENANCE_LOG` dibuat otomatis (dengan header) bila belum ada.
  `setupStoreDatabase()` hanya opsional untuk menyiapkan semuanya sekaligus; `listDetectedStores()`
  untuk memeriksa toko apa saja yang terbaca.

**`RACKS`** adalah satu-satunya yang harus diisi per toko (daftar rak toko itu — backend tidak bisa
mengarangnya):

| address | floor | zone | active |
|---|---|---|---|
| L1-A-01 | 1 | Lorong A | TRUE |
| L2-C-12 | 2 | Lorong C | FALSE |

`active` kosong = aktif. `FALSE/NO/0/TIDAK/NONAKTIF` = nonaktif. Alamat duplikat: baris pertama dipakai.
Tip: tempel daftar rak dari file master lewat Copy-Paste atau `IMPORTRANGE` lalu "Paste values only".

**`MAINTENANCE`** dan **`MAINTENANCE_LOG`** diisi otomatis oleh backend (jangan diedit manual;
log menyimpan snapshot tiap Save).

## Pasang

1. Buat folder Drive untuk database toko; salin ID folder dari URL-nya.
2. Buat project Apps Script baru (bukan Code.gs / ai-sop-backend.gs — ketiganya punya `doGet`/`doPost`),
   tempel isi `backend/maintenance-backend.gs`, isi `MAINT_DB_FOLDER_ID`.
3. Taruh spreadsheet toko di folder (nama `KODE - Nama Toko`), lalu isi sheet `RACKS` masing-masing.
4. Deploy sebagai **Web App** (Execute as: Me, Who has access: Anyone) dan izinkan akses Drive & Spreadsheet.
   Setiap perubahan kode = **deploy ulang**.
5. Salin URL `/exec` ke `MAINTENANCE_WEB_APP_URL` di `js/maintenance.js`.
6. Upload `index.html`, `js/app.js`, `js/maintenance.js` ke GitHub.

Sebelum langkah 5 selesai, menu menampilkan pesan "Backend Layout Toko belum dihubungkan" (bukan error).

## Mengubah field maintenance

Edit `MAINT_FIELDS` di backend (satu-satunya sumber; frontend membaca daftarnya dari backend).
Field baru: tambahkan juga ke **ujung** `MAINT_DATA_HEADER` (jangan disisipkan di tengah, lihat
AI_HANDOFF §3.5 — alasannya sama). Header sheet yang kurang ditambahkan otomatis.

## Batasan yang diketahui

- Seperti modul lain, tidak ada autentikasi sungguhan: `user`/`role` dikirim dari browser dan hanya
  dipakai untuk log serta menolak `guest`. Siapa pun yang tahu URL `/exec` secara teknis bisa memanggilnya.
- Dashboard membaca lewat Apps Script (bukan CSV publik) karena status harus dihitung backend. Itu
  memakan kuota Apps Script, jadi **tidak ada auto-refresh**: data dimuat saat menu dibuka (jika data
  lebih tua dari 60 detik), lewat tombol *Muat ulang*, dan setelah Save.
- Dua orang menyimpan rak yang sama bersamaan: yang terakhir menang (dikunci per-Save dengan `LockService`).
