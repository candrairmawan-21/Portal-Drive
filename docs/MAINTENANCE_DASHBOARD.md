# Layout Toko — Maintenance Progress Dashboard

Menu **Layout Toko** (sidebar, di bawah Monitoring Tugas). Saat dibuka, bagian atas halaman
menampilkan dashboard ringkasan maintenance rak; di bawahnya layout rak per lantai/zona dan
panel detail untuk mengisi maintenance.

| File | Peran |
|---|---|
| `js/maintenance.js` | UI dashboard, denah interaktif, isi alamat, form maintenance, export (IIFE; hanya `loadMaintenance` yang diekspos) |
| `js/denah-converter.js` | Konverter denah PDF/gambar **di browser**: lantai otomatis, pembersihan garis, OCR label, editor (mengekspos `DenahConverter`) |
| `js/layout-spec.js` | Port skill `layout-rak-excel`: `buildLayout` (= `build_html.py`), `stairLines`, `checkTable`, `classifyCells`/`layoutFromImage`, gambar SVG (mengekspos `LayoutSpec`) |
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

## Denah interaktif — layout bergaya skill `layout-rak-excel` (cara utama mengisi daftar rak)

PDF denah toko umumnya **gambar/scan tanpa teks** (contoh: `Layout_XLWU.pdf` = 3 gambar raster, 0 vektor, 0 teks),
jadi alamat rak tidak bisa dibaca dari PDF; rak harus **dikenali dari gambarnya**. Konverter di browser meniru
tahapan skill `layout-rak-excel` (yang aslinya dikerjakan AI dengan melihat gambar) supaya hasilnya layout yang sama:

| Tahap skill | Di portal (fungsi) |
|---|---|
| 1. Lihat & perbesar gambar | PDF.js render lebar 2400 px, zoom, pembanding gambar asli (`js/denah-converter.js`) |
| 2. Kenali simbol: arsir = 3ft, putih = 4ft, ujung gondola = End, dua kolom = gondola | `classifyCells` (`js/layout-spec.js`): kepadatan arsiran >= 0,2 = 3ft; End = sel 2d x d polos di ujung pasangan; pasangan kolom = gondola; sisanya dinding |
| 3. Ukur dalam piksel | `calibrate`: kedalaman satu sisi (modus), panjang 4ft dan 3ft (rasio 0,75), skala ke satuan skill (4ft = 36) |
| 4. Tulis spec (gondola, dinding, fills, garis, tangga, teks) | `layoutFromImage`: rak bertipe, dinding tebal (`fills`), garis H/V berwarna dari gambar asli, tangga (`findStairs`), label teks |
| 5. Build (rotasi landscape, offset, pembulatan) | `finalizeFloor` / `buildLayout` — **identik dengan `build_html.py` skill** (uji paritas pada spec acuan skill) |
| 6. Cocokkan dengan tabel di gambar | panel *cek tabel* langkah 3 (`checkTable`, aturan skill: gondola = 2 sisi per unit) |
| 7. Bandingkan visual | pembanding langkah 2 + layout langkah 3 |

Alur di modal (*Buka konverter denah* pada panel *Impor denah toko*):
1. **Area/lantai** — tiap **kotak besar = 1 lantai**, diusulkan otomatis (`detectFloors`); tabel/legenda/kop dibuang.
2. **Bersihkan garis** — angka, huruf, dan garis dimensi yang berangka dihapus (merah); **semua garis tanpa angka
   dipertahankan** (hitam). Label **UTILITY + luas** dan **CCTV ROOM + luas** dilindungi otomatis (OCR Tesseract.js,
   dimuat malas dari jsDelivr). Alat: **Pulihkan** (klik garis merah -> seluruh garis kembali, tanpa angka/hurufnya),
   **Hapus garis**, **Teks** (pertahankan/hapus blok teks), **Urungkan**; tampilan Pembanding (asli + merah) / Hasil bersih.
3. **Susun layout** — rak dikenali dari garis ASLI (tepi gondola yang berimpit dengan garis dimensi tetap utuh),
   digambar bersih: 4ft putih, 3ft berarsir, End polos, dinding tebal abu-abu, garis berwarna, tangga, label.
   Denah portrait otomatis diputar landscape (aturan skill). Isi angka **NOS dari tabel gambar** untuk cek selisih
   (SESUAI / +n / −n). Perbaiki dengan alat: **Hapus**, **Ukuran** (4ft→3ft→End), **Jenis** (gondola⇄dinding), **Tambah**.
4. **Simpan** — `saveDenah` per lantai (rak + `layout`) dan arsip file asli ke folder `Denah` (`archiveDenah`).

Lalu **isi alamat dengan klik 1x pada rak** (menu Layout Toko, tampilan *Denah*). Ketik alamat + **Enter**: tersimpan dan
pindah ke rak belum beralamat berikutnya dengan **saran alamat** berikutnya (AG20-01 -> AG20-02). Alamat otomatis
masuk `RACKS` dan langsung dihitung di dashboard. Warna: putih/arsir = belum beralamat, abu = beralamat (belum selesai),
hijau = selesai maintenance, border gelap = dipilih. (Alamat tidak dibuat otomatis oleh pola ular skill; pemilik memilih klik manual.)

Aturan alamat: huruf/angka kapital, boleh `- . _ /`, maks. 24 karakter, tanpa spasi, **unik per toko**. Mengubah alamat =
*rename* (RACKS + riwayat MAINTENANCE ikut pindah). Menghapus alamat/rak menonaktifkan rak (`active = FALSE`).
**Impor ulang**: rak baru yang posisinya cocok dengan rak lama **mewarisi alamatnya**; pergeseran kanvas antar impor dicari
dengan suara terbanyak selisih posisi (lalu IoU >= 0,5); alamat pada rak yang hilang dilepas.

Mode **Atur kotak** (denah): tarik pada area kosong = tambah rak; pilih rak lalu *Hapus kotak*. Tampilan **Daftar** tetap ada.

Sheet di database toko (dibuat otomatis, jangan diedit manual):

| Sheet | Isi |
|---|---|
| `DENAH_FLOORS` | `floor`, `width`, `height` (kanvas, satuan skill), `updated_at`, `updated_by`, `layout` (jumlah potongan) |
| `DENAH` | `floor`, `shape_id`, `x`, `y`, `w`, `h`, `address`, `size` (`4ft`/`3ft`/`End`), `kind` (`G` gondola, `W` dinding, `B` bebas) — satu baris = satu rak |
| `DENAH_LAYOUT` | `floor`, `seq`, `data`: JSON `{fills, lines, texts}` dipecah <= 40.000 karakter/baris (batas sel Sheets 50.000); ikut dibawa `overview` |

Jalur lama `uploadDenah` (OCR teks PDF + regex, folder `_INBOX_DENAH`) **masih ada di backend tetapi tidak dipakai UI**.

### Akurasi yang sudah terukur (XLWU, tabel di gambar)
| | Gondola 4ft | Gondola 3ft | End stop | Dinding 4ft | Dinding 3ft |
|---|---|---|---|---|---|
| Lantai 1 (tabel -> denah) | 24 -> 24 | 10 -> 10 | 15 -> 15 | 11 -> 10 | 4 -> 4 |
| Lantai 2 (tabel -> denah) | 140 -> 140 | 24 -> 24 | 40 -> 40 | 35 -> 30 | 16 -> 14 |

Semua gondola dan End stop cocok persis. Rak dinding yang terlewat (lantai 2: ±7) berada di **dinding miring**
(sel tidak tertutup garis H/V); tambahkan dengan alat *Tambah* (panel cek tabel menunjukkan selisihnya).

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
5. Upload `index.html`, `js/app.js`, `js/maintenance.js`, `js/denah-converter.js`, `js/layout-spec.js` ke GitHub.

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
- Deteksi kotak berbasis gambar: akurat untuk denah CAD yang rapi (diuji pada `Layout_XLWU.pdf`: lantai 1 = 103
  kotak, lantai 2 = 249 kotak, sebagian besar benar), tetapi tidak sempurna. Dinding miring/melengkung, kotak
  yang garisnya putus, dan kotak sangat kecil bisa terlewat; tangga/kasir/legenda bisa ikut terbaca. Selalu
  periksa hasilnya di langkah 2 sebelum menyimpan. Kotak diperlakukan sebagai persegi panjang (tidak ada rotasi).
- Satu lantai maks. 1500 kotak (`MAINT_MAX_SHAPES_PER_FLOOR`). PDF.js dimuat dari cdnjs (perlu internet).
