# Layout Toko — Maintenance Progress Dashboard

Menu **Layout Toko** (sidebar, di bawah Monitoring Tugas). Saat dibuka, bagian atas halaman
menampilkan dashboard ringkasan maintenance rak; di bawahnya layout rak per lantai/zona dan
panel detail untuk mengisi maintenance.

| File | Peran |
|---|---|
| `js/maintenance.js` | UI dashboard, denah interaktif, isi alamat, form maintenance, export (IIFE; hanya `loadMaintenance` yang diekspos) |
| `js/denah-converter.js` | Konverter denah PDF/gambar -> kotak rak, **di browser** (deteksi + editor; mengekspos `DenahConverter`) |
| `backend/maintenance-backend.gs` | Apps Script **terpisah**: registri toko, database per toko, denah, validasi, simpan |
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

## Denah interaktif (cara utama mengisi daftar rak)

PDF denah toko umumnya **gambar/scan tanpa teks** (contoh: `Layout_XLWU.pdf` = 3 potongan gambar raster,
tanpa vektor dan tanpa teks). Karena itu membaca alamat rak dari teks PDF (OCR + `MAINT_RACK_REGEX`)
tidak pernah menemukan apa pun: alamat memang tidak ada di gambar. Solusinya dua tahap:

1. **Impor denah** (panel "Impor denah toko" -> *Buka konverter denah*). Di browser, tiga langkah:
   - **Langkah 1, area lantai.** PDF/PNG/JPG dirender ke kanvas lebar 2400 px (PDF.js dari cdnjs, hanya saat dibutuhkan).
     **Lantai terdeteksi otomatis** (`detectFloors`): tiap "kotak besar" pada lembar = 1 lantai, diurut kiri ke kanan lalu atas ke
     bawah; bingkai halaman, kop gambar, tabel, dan legenda tidak ikut. Dasarnya garis lurus H/V panjang (bukan semua piksel gelap,
     karena label di celah antar-lantai bisa menyambungkan dua lantai). Boleh diubah: ganti nama, hapus, atau tarik area baru.
   - **Langkah 2, bersihkan garis.** Aturan: **semua garis tanpa angka dipertahankan** (dinding, kontur gondola, pintu, tangga, arsiran);
     yang dihapus hanya teks (angka/huruf) dan garis dimensi/leader yang berangka beserta tick/panahnya (`analyzeFloor`). Teks
     **"UTILITY…sqft" dan "CCTV ROOM" dilindungi**: blok label besar dibaca OCR (Tesseract.js dari jsDelivr, dimuat malas) dan dicocokkan
     dengan `PROTECT_WORDS`. Bila OCR tidak bisa dimuat, muncul peringatan dan label bisa ikut terhapus: pakai alat **Teks**.
     Tampilan: hitam = dipertahankan, **merah = garis yang dihapus**, kotak abu putus-putus = teks terhapus, hijau = teks dilindungi.
     Alat klik: **Pulihkan** (klik garis merah: seluruh garis itu kembali, tanpa angka/hurufnya), **Hapus garis** (klik garis hitam: seluruh garis
     lurus itu dihapus; garis yang bersilangan tidak ikut), **Teks** (pertahankan/hapus satu blok teks), **Urungkan**, dan
     *Tampilkan layout asli (pembanding)*. Tidak ada lagi pilihan normal/tipis/tebal.
   - **Langkah 3, kotak rak.** `detect()` dijalankan pada gambar yang **sudah bersih**; klik kotak = hapus/pulihkan, *Tambah kotak* = tarik
     kotak baru. Deteksi tidak akan 100% (tangga, kasir, kotak legenda bisa ikut; kotak yang terlewat ditambah manual).
   - *Simpan denah* mengirim per lantai: kotak + **gambar garis bersih** (PNG transparan, dipotong ke isinya, maks. 400 KB) ke
     `saveDenah`, lalu mengarsipkan file asli ke folder `Denah` toko (`archiveDenah`, tidak wajib berhasil).
2. **Isi alamat dengan klik 1x pada kotak** (menu Layout Toko, tampilan *Denah*). Kotak tanpa alamat
   berupa garis putus-putus. Ketik alamat lalu **Enter**: tersimpan dan otomatis pindah ke kotak
   belum beralamat berikutnya (urutan per kolom, atas ke bawah) dengan **saran alamat** berikutnya
   (AG20-01 -> AG20-02, melewati yang sudah dipakai). Alamat otomatis masuk sheet `RACKS` dan langsung
   dihitung di dashboard.

Aturan alamat: huruf/angka kapital, boleh `- . _ /`, maks. 24 karakter, tanpa spasi, **unik per toko**
(lintas lantai). Mengubah alamat sebuah kotak = *rename* (baris `RACKS` dan riwayat `MAINTENANCE` ikut
pindah, jadi koreksi salah ketik tidak menghilangkan data). Menghapus alamat atau kotak menonaktifkan
rak (`active = FALSE`, tidak dihitung; riwayat tetap ada di sheet). Alamat bekas bisa dipakai ulang.

**Impor ulang** (mis. denah direvisi): kotak baru yang posisinya sama (IoU >= 0.5) dengan kotak lama
**mewarisi alamatnya** (posisi dibandingkan apa adanya, atau digeser menurut pojok kiri-atas bila gambar dipotong berbeda; pergeseran
hanya dipakai bila meloloskan >= 60% alamat lama, supaya satu kotak baru tidak "mencuri" alamat kotak lain); alamat pada kotak yang hilang dilepas (rak dinonaktifkan). Jadi revisi kecil
tidak menghilangkan pekerjaan mengisi alamat.

Mode **Atur kotak** (denah): tarik pada area kosong = tambah kotak; pilih kotak lalu *Hapus kotak*.
Tampilan **Daftar** (chip per zona) tetap ada, berguna untuk rak lama yang belum punya kotak.

Sheet baru di database toko (dibuat otomatis, jangan diedit manual; `DENAH_LINES` = `floor | seq | data`, PNG base64 dipecah <= 45.000 karakter per baris karena batas sel Sheets 50.000):

| Sheet | Isi |
|---|---|
| `DENAH_FLOORS` | `floor`, `width`, `height` (ukuran kanvas), `updated_at`, `updated_by` |
| `DENAH` | `floor`, `shape_id`, `x`, `y`, `w`, `h`, `address` (satu baris = satu kotak) |

Jalur lama `uploadDenah` (OCR teks PDF + regex, folder `_INBOX_DENAH`) **masih ada di backend tetapi
tidak dipakai UI lagi**; hanya berguna bila ada PDF denah yang benar-benar berisi teks alamat rak.

## Database per toko (otomatis oleh backend)

Yang disiapkan pemilik: (1) satu folder Drive induk -> `MAINT_ROOT_FOLDER_ID`; (2) Spreadsheet Master
berisi daftar toko (kode + nama; sheet `DATA_STORE`) -> `MAINT_MASTER_SPREADSHEET_ID`; (3) project Apps
Script + `backend/appsscript.json`. Jalankan **sekali** `setupSemuaOtomatis()`; trigger tiap 5 menit
menyiapkan toko yang belum ada. Toko baru yang tidak ada di Master dibuat dari portal (centang
*Toko baru* pada panel Impor denah -> aksi `createStore`).

Per toko dibuat otomatis: `<ROOT>/KODE - Nama Toko/` berisi spreadsheet database (`RACKS`, `MAINTENANCE`,
`MAINTENANCE_LOG`, `DENAH`, `DENAH_FLOORS`, `INFO`) dan subfolder `Denah`, `Foto Maintenance`, `Laporan`.
Registri toko ada di Master (`MAINT_STORES`, `MAINT_AUTOMATION_LOG`).

**`RACKS`** diisi otomatis saat alamat diberikan pada denah. Boleh juga diisi/diubah manual:

| address | floor | zone | active |
|---|---|---|---|
| L1-A-01 | 1 | Lorong A | TRUE |

`active` kosong = aktif. `FALSE/NO/0/TIDAK/NONAKTIF` = nonaktif. Alamat duplikat: baris pertama dipakai.
**`MAINTENANCE`** dan **`MAINTENANCE_LOG`** diisi otomatis (log menyimpan snapshot tiap Save/aksi denah).

## Pasang

1. Siapkan folder induk + Spreadsheet Master (lihat di atas), isi dua ID di bagian KONFIGURASI backend.
2. Project Apps Script **baru** (bukan `Code.gs` / `ai-sop-backend.gs` — ketiganya punya `doGet`/`doPost`):
   tempel `backend/maintenance-backend.gs` dan `backend/appsscript.json`, jalankan `setupSemuaOtomatis()` sekali.
3. Deploy sebagai **Web App** (Execute as: Me, Who has access: Anyone). **Setiap perubahan kode backend = deploy ulang
   (versi baru)**, jika tidak portal tetap memanggil versi lama dan aksi baru (mis. `saveDenah`) ditolak "Action tidak dikenal".
4. Salin URL `/exec` ke `MAINTENANCE_WEB_APP_URL` di `js/maintenance.js`.
5. Upload `index.html`, `js/app.js`, `js/maintenance.js`, `js/denah-converter.js` ke GitHub.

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
- Pembersihan garis diuji pada `Layout_XLWU.pdf`: hampir semua angka dan garis dimensinya hilang, label UTILITY/CCTV utuh; angka miring yang
  kecil dan rapat (mis. "984", "964", "940") dan potongan garis dimensi luar yang panjang kadang tersisa: pakai alat Hapus garis/Teks. Garis ekstensi
  tanpa angka sengaja dipertahankan. Layar kotak (langkah 3) pada XLWU: lantai 1 = 72 kotak, lantai 2 = 259 kotak.
- Deteksi kotak berbasis gambar: akurat untuk denah CAD yang rapi (sebelum pembersihan: lantai 1 = 103
  kotak, lantai 2 = 249 kotak, sebagian besar benar), tetapi tidak sempurna. Dinding miring/melengkung, kotak
  yang garisnya putus, dan kotak sangat kecil bisa terlewat; tangga/kasir/legenda bisa ikut terbaca. Selalu
  periksa hasilnya di langkah 2 sebelum menyimpan. Kotak diperlakukan sebagai persegi panjang (tidak ada rotasi).
- Satu lantai maks. 1500 kotak (`MAINT_MAX_SHAPES_PER_FLOOR`). PDF.js dimuat dari cdnjs (perlu internet).
