# AI Handoff — Portal-Drive

> Dokumen ini ditujukan untuk **AI assistant atau developer baru** yang
> melanjutkan repo ini. Baca sampai habis sebelum menulis kode. Banyak
> keputusan di sini terlihat aneh kalau konteksnya hilang, dan beberapa di
> antaranya sudah pernah "diperbaiki" secara salah sebelumnya.

---

## 1. Ringkasan 30 detik

Portal internal static site (HTML + Tailwind + vanilla JS) untuk tim Midnorth
/ MR DIY Indonesia. Tidak ada server, tidak ada build step. Data tinggal di
Google Sheets: **dibaca** sebagai CSV publik, **ditulis** lewat Google Apps
Script Web App (`backend/Code.gs`).

Fitur paling kompleks dan paling sering berubah: **Upload PDF laporan →
Google Sheet** di `js/sales-dashboard.js` + `backend/Code.gs`.

---

## 2. Urutan baca yang disarankan

1. `README.md` — gambaran umum & cara deploy
2. `docs/ARCHITECTURE.md` — struktur & peta modul
3. `docs/OFFICIAL_IT_REPORT.md` — **wajib** kalau menyentuh fitur upload PDF
4. `docs/CHANGELOG.md` — kenapa kode jadi seperti sekarang
5. `docs/TROUBLESHOOTING.md` — saat ada laporan bug
6. `docs/MAINTENANCE_DASHBOARD.md` — **wajib** kalau menyentuh menu Layout Toko
7. Bagian `§3.9` dokumen ini — **wajib** sebelum menyentuh grafik Sales MTD/Trend atau tampilan Sales di mobile
8. Bagian `§3.10` — wajib sebelum mengubah sticky table UPT atau efek tilt/reveal Portal-Drive
9. `docs/HANDOVER_PENGAJUAN.md` — **wajib** kalau menyentuh menu Pengajuan (Pengajuan SC / Initiative TF); berisi plan, status per bagian, dan risiko terbuka
10. Bagian `§3.13` — ringkasan aturan menu Pengajuan

---

## 3. Hal yang HARUS dipahami sebelum mengubah apa pun

### 3.1 Jangan ubah urutan filter di `extractStoreRowsFromText_()`

Parser mengambil batas segmen dari **semua** kemunculan pola Store Code —
valid maupun tidak terdaftar — **baru setelah itu** membuang segmen yang
kodenya tidak ada di `DATA_STORE`.

Kelihatannya tidak efisien ("kenapa tidak filter dulu saja?"). Jangan dibalik.
PDF-nya bertata letak 2 kolom per halaman; toko di kolom kanan sering tidak
terdaftar. Kalau difilter lebih dulu, data toko kolom-kanan akan tersedot jadi
bagian dari baris toko kiri sebelumnya dan **mencemari angka penjualannya**
secara diam-diam.

### 3.2 Jangan ganti parsing full-text jadi per-baris

Satu baris logis di PDF bisa terpecah jadi beberapa baris fisik saat konversi,
terutama di sekitar pergantian halaman. Pendekatan full-text scan sengaja
dipilih supaya kebal terhadap itu. Parsing per-baris akan terlihat lebih rapi
dan akan langsung memunculkan bug "toko hilang" yang dulu sudah selesai.

### 3.3 Jangan hapus pemecahan PDF di frontend

Google Docs (dipakai di balik `convert:true`) punya batas keras **~1 juta
karakter**. PDF bulanan bisa 7,7 juta karakter. Yang berbahaya: konversi
**tidak error** — teksnya cuma terpotong diam-diam.

Memecah di backend tidak mungkin, karena backend harus menerima file utuhnya
dulu, dan file utuh itu sendiri sudah terlalu besar.

### 3.4 Jangan sederhanakan `valuesEqual_()`

Fungsi ini sengaja toleran terhadap perbedaan **tipe** yang nilainya sebenarnya
sama: Date vs Date beda instance tapi hari sama; angka `42383500` vs string
`"42383500"`; `""` vs `null` vs `undefined`.

Kalau diganti jadi `===` biasa, **setiap** upload ulang akan salah terdeteksi
sebagai "data berubah" dan menimpa seluruh sheet tanpa perlu.

### 3.5 Jangan sisipkan kolom baru di tengah `LOG_CANONICAL_HEADER`

Selalu tambahkan di **ujung array**. Header `UPLOAD_LOG` bersifat self-healing
dan mencocokkan berdasarkan nama; menyisipkan di tengah akan membuat data
historis bergeser dan salah label. Ini pernah terjadi.

### 3.6 Upload multi-file harus tetap berurutan

Jangan "optimasi" jadi `Promise.all()`. Apps Script punya `LockService` dengan
timeout 30 detik dan batas eksekusi. Paralel akan membuat upload saling
menggagalkan.

### 3.7 Warna, sudut, dan bayangan: sistem tema berbasis variabel CSS

Pemilik **menolak palet dari logo** dan meminta arah yang lebih kreatif, jadi warna dibuat
sebagai tema yang bisa dipilih (cobalt / laut / anggur). Sumber kebenarannya hanya dua:

1. `css/theme.css`: satu blok variabel per tema + aturan tampilan.
2. `tailwind.config` di `index.html` (tepat setelah CDN Tailwind): membaca variabel itu, plus
   `borderRadius`, `boxShadow`, `letterSpacing`.

Aturan yang harus dipatuhi:

- **Nama kelas Tailwind sengaja tidak sama dengan warna aslinya.** `slate`/`gray` = netral tema,
  `amber`/`orange` = aksen tema, `indigo`/`blue`/`cyan`/`violet` = sekunder tema. Jangan
  "memperbaikinya" ke warna lain atau mengganti nama kelasnya; ubah variabelnya di `theme.css`.
- **Jangan menulis hex baru** di HTML/JS. Di CSS/HTML pakai `rgb(var(--a-500))`, `var(--accent)`,
  dst. Di JS (Chart.js) pakai `themeRgb_('--a-500', alpha)` dari `sales-dashboard.js`; hex tetap
  tidak ikut berganti saat tema diganti.
- **Menambah tema:** salin satu blok `html[data-theme="…"]` di `theme.css`, ganti 5 nilai dasar
  (netral, aksen, sekunder, sorot, latar). Skala 50–950 dibuat dengan mencampur warna dasar
  dengan putih/hitam. Tambahkan juga satu `.theme-dot` di sidebar. Warna dasar aksen dan
  sekunder harus kontras ≥ 4,5:1 di atas putih (teks putih di `bg-amber-500` dipakai di banyak
  tempat).
- **`localStorage 'portalTheme'`** menyimpan pilihan; `<html data-theme>` dipasang oleh skrip kecil
  di `<head>` sebelum render. Mengganti tema memuat ulang halaman (supaya chart ikut berubah).
  **Pemilih tema di sidebar adalah alat uji**; kalau pemilik sudah memilih satu tema, hapus
  pemilih + tema lain dan jadikan tema itu satu-satunya di `:root`.
- **Sudut:** kartu 8px (`rounded-2xl/3xl`), kontrol 6px (`rounded-lg/xl`). `rounded-full` hanya
  untuk pil status kecil dan bar progres. **Bayangan:** `shadow-sm` = none, sisanya tipis;
  kartu dibedakan dengan garis tipis.
- **Tanpa gradien dekoratif.** Satu-satunya gradien yang tersisa adalah animasi `.skeleton`.
- **Penanda level bukan emoji.** `getAchievementLevel_()` mengembalikan `icon` berupa HTML
  (`<span class="level-dot">`); jangan dikembalikan ke emoji. Saat ini hanya dipakai di tabel
  achievement, jadi hati-hati kalau dipakai di tempat yang menganggapnya teks (mis. ekspor).
- **Hijau neon `#39FF14` di AI SOP sengaja dipertahankan** (keputusan pemilik).
- Hijau = sukses, merah/rose = gagal atau telat. Itu warna status, bukan bagian tema.
- Blok `<style id="professional-visual-refresh">` lama sudah dihapus; jangan menambah blok
  `<style>` baru di `index.html`.
- Setelah mengubah `theme.css`/`style.css`, naikkan angka `?v…` di tag `<link>`.

### 3.8 Menu Layout Toko (Maintenance Progress Dashboard)

> **Versi yang berlaku: layout bergaya skill `layout-rak-excel`** (`js/layout-spec.js`, sheet `DENAH_LAYOUT`).
> Pendekatan PNG garis (`linesPng`, `DENAH_LINES`, `denahLines`) sudah digantikan. `index.html` WAJIB memuat
> `layout-spec.js` sebelum `denah-converter.js`; tanpa itu langkah 3 konverter gagal. Detail: `docs/HANDOVER_DENAH_V2.md`.

File: `js/maintenance.js`, `js/denah-converter.js`, `backend/maintenance-backend.gs` (Apps Script **terpisah** dari
`Code.gs` dan `ai-sop-backend.gs`; ketiganya punya `doGet`/`doPost`, jangan digabung), section `section-maintenance`
di `index.html`, cabang `'maintenance'` di `switchView` (`app.js`). Aturan lengkap + cara pasang: `docs/MAINTENANCE_DASHBOARD.md`.

Keputusan yang jangan dibalik tanpa alasan kuat:

- **Status rak dihitung backend** (`maintEvaluateRack_`) dari data tersimpan setiap kali dibaca. Frontend
  hanya menjumlahkan (`computeStats`). Jangan hitung kelengkapan di frontend dan jangan percaya kolom
  `status` di sheet: menambah field wajib harus otomatis mengubah status rak lama.
- **Toko & database otomatis**: folder induk (`MAINT_ROOT_FOLDER_ID`) + Spreadsheet Master (`MAINT_MASTER_SPREADSHEET_ID`,
  sheet `DATA_STORE`), registri `MAINT_STORES`, trigger 5 menit (`maintAutoTick`). Pemilik menolak mendaftarkan 26
  ID spreadsheet manual; jangan kembalikan ke daftar hardcoded.
- **PDF denah itu GAMBAR, bukan teks.** `Layout_XLWU.pdf` = 3 gambar raster, 0 vektor, 0 teks; alamat rak tidak
  ada di PDF. Jalur lama (OCR + `MAINT_RACK_REGEX`, aksi `uploadDenah`, `_INBOX_DENAH`) selalu menghasilkan
  "0 alamat terbaca" dan **sudah tidak dipakai UI**. Jangan menghidupkannya lagi sebagai cara utama.
- **Denah interaktif = layout bergaya skill `layout-rak-excel`** (pemilik meminta hasil yang SAMA dengan skill; skill aslinya
  alur "AI melihat gambar -> spec -> build"). Dikerjakan di BROWSER: `DenahConverter` (PDF.js 2400 px -> lantai otomatis:
  tiap kotak besar = 1 lantai -> pembersihan garis berangka + OCR label terlindungi -> pengenalan rak dari garis ASLI ->
  layout + cek tabel -> simpan). Pengenalan rak ada di `js/layout-spec.js` (`calibrate`, `classifyCells`, `layoutFromImage`);
  `buildLayout` adalah port `build_html.py` dan **harus tetap identik** dengan skill (uji `parity-skill.js` pada spec acuan
  skill). Aturan skill yang ditiru: arsir = 3ft, putih = 4ft, ujung gondola = End (2d x d polos), dua kolom = gondola, sisanya
  dinding; satuan 4ft = 36; portrait diputar landscape; cek jumlah dengan tabel di gambar (gondola = 2 sisi per unit).
  Sel dideteksi dari garis ASLI (bukan garis bersih): pembersihan garis dimensi bisa memotong tepi gondola yang berimpit.
  Backend hanya menyimpan (`saveDenah`: rak + `size` + `kind` + `layout`; sheet `DENAH`, `DENAH_FLOORS`, `DENAH_LAYOUT`).
  Alamat rak diisi **klik 1x pada rak** (`assignAddress`), BUKAN pola ular otomatis milik skill (keputusan pemilik).
- Perilaku alamat: unik per toko; ubah alamat = *rename* (RACKS + MAINTENANCE ikut pindah); hapus alamat/kotak =
  `active=FALSE` (riwayat tetap); impor ulang mewarisi alamat: pergeseran kanvas dicari dengan suara terbanyak selisih posisi lalu IoU >= 0.5 (`maintSaveDenah_`; seri persis pada denah periodik sempurna bisa menggeser alamat satu rak).
- Kolom/sheet baru ditambah di **ujung** header (self-healing `maintEnsureSheet_`, alasan sama dengan §3.5).
  Kolom teks (`floor`, `shape_id`, `address`) dipaksa format `@` agar "01"/"1" tidak berubah.
- **Progress = rak selesai / total rak aktif x 100%**; `active = FALSE` tidak dihitung.
- **Save parsial boleh** (rak tetap pending); nilai tidak valid ditolak seluruhnya. Field didefinisikan di
  `MAINT_FIELDS` (backend), frontend membaca daftarnya dari backend.
- Semua teks dari sheet di-escape (`esc`) sebelum `innerHTML`; jangan menambah render tanpa `esc`.
- Tidak ada auto-refresh (hemat kuota Apps Script); data dimuat saat menu dibuka (>60 dtk), tombol Muat
  ulang, dan setelah aksi tulis. Tidak ada autentikasi sungguhan (`user`/`role` dari browser, hanya log + tolak guest).
- Styling mengikuti §3.7: kelas netral `slate`, hijau `emerald` = selesai (warna status), selected = `border-slate-900`,
  kotak belum beralamat = garis putus-putus. SVG memakai kelas Tailwind (`fill-*`, `stroke-*`), tanpa hex baru.
- Setelah mengubah backend: **deploy ulang Web App (versi baru)**; portal memanggil `/exec` yang sama.

Status pengujian: logika backend diuji dengan Apps Script tiruan di Node (denah: simpan/validasi, alamat unik, rename,
hapus, impor ulang + pewarisan alamat, tambah/hapus kotak) dan UI diuji dengan Chromium + PDF asli `Layout_XLWU.pdf`
(pilih area, deteksi 103 + 249 kotak, edit, simpan, klik kotak, Enter berantai, maintenance, filter, zoom, mode Atur
kotak). Detektor JS diuji setara dengan prototipe OpenCV (93 vs 94, 260 vs 260 kotak). **Belum diuji** di Apps
Script/Google Sheets sungguhan, dengan data 26 toko, dan pada denah selain XLWU (cek akurasi deteksi per toko).

Ide lanjutan yang belum dikerjakan: seret/ubah ukuran kotak, kotak berotasi, tipe kotak (4ft/3ft/FD seperti contoh
Brebes), mode "pandu" alamat per deret, ekspor denah ke PDF/JPG.

---

### 3.9 Sales Intelligence Center — grafik MTD mobile (DESAIN DIKUNCI)

**Status:** Pendekatan A telah diimplementasikan dan di-commit ke `main`. Tujuan perubahan hanya memperbaiki keterbacaan grafik di HP. **Tampilan desktop harus dipertahankan seperti sebelum perubahan.** Ini bukan persetujuan untuk redesign grafik atau dashboard.

#### Keputusan desain yang disetujui pemilik

1. **Desktop tidak diubah secara visual.** Grafik tetap menggunakan lebar kontainer, tinggi, jenis chart, dataset, urutan toko, warna, legend, dan interaksi yang sudah ada.
2. **Mobile — mode MTD vs Target:** grafik tetap berupa mixed chart (Achievement line + MTD Target bar + MTD Sales bar), tetapi kanvas dibuat lebih lebar daripada viewport agar seluruh toko tetap tersedia dan pengguna dapat menggeser grafik secara horizontal.
3. Lebar kanvas mobile dihitung `max(640px, jumlah_toko × 92px)`. Ini memberi ruang per toko; bukan menghapus atau meringkas data.
4. Scroll horizontal hanya aktif pada breakpoint mobile `max-width: 767px`. Desktop tetap `width: 100%` dan tidak mendapat scroll horizontal.
5. Label angka Achievement yang digambar permanen di atas titik garis disembunyikan pada mobile untuk mencegah tabrakan. Dataset Achievement **tidak dihapus**; tooltip Chart.js tetap menjadi cara melihat nilainya. Label persentase desktop tetap tampil.
6. **Trend 6 Bulan / mode trend:** tidak memakai kanvas lebar dan tidak memakai scroll horizontal. Mode ini tetap responsif seperti sebelumnya.
7. Tinggi chart tetap 24rem (`h-96`). Legend tetap di bawah. Tidak ada perubahan pada sumber data, rumus sales/target/achievement, filter, tabel, KPI, atau backend.

#### Implementasi teknis saat ini

- `index.html`: canvas dibungkus `#salesChartScroll` dan `#salesChartCanvasWrap`. Jangan menghapus ID ini tanpa mengganti seluruh referensi JS/CSS yang terkait.
- `css/style.css`: `.sales-chart-scroll` mengatur overflow; kelas `.sales-chart-scroll-active` mengaktifkan scroll hanya pada mobile. Tinggi wrapper 24rem.
- `js/sales-dashboard.js`:
  - `configureSalesChartViewport_(labelCount, horizontalScroll)` mengatur lebar wrapper, minimum width, posisi scroll ke awal, dan kelas aktif.
  - `renderOfficialChart_(data)` dan `renderSalesChartFiltered(data)` mengaktifkan viewport scroll untuk MTD.
  - `renderOfficialTrendChart_(data)` dan `fetchAndRenderTrendChart(kategori, spesifik)` menonaktifkan scroll untuk mode trend.
  - Plugin label Achievement pada kedua jalur MTD memeriksa breakpoint viewport `window.matchMedia('(max-width: 767px)')`, bukan lebar kanvas. Jangan menggantinya dengan `chart.width`: kanvas memang sengaja lebih lebar dari layar di mobile.
  - Tooltip tetap memuat nilai Achievement (%), Target, dan Sales sesuai konfigurasi masing-masing jalur.

#### Aturan wajib untuk AI/developer berikutnya

- **Jangan mengubah desain, pendekatan A, breakpoint 767px, perhitungan lebar 92px/toko, minimum 640px, tinggi 24rem, posisi legend, maupun aturan menyembunyikan label persentase mobile tanpa persetujuan eksplisit pemilik.**
- Jangan mengganti grafik dengan horizontal bar, dropdown metrik, carousel, atau pendekatan B/C. Opsi tersebut pernah dibahas tetapi **tidak dipilih**.
- Jangan menyamakan lebar kanvas dengan lebar layar pada mobile; itu menghilangkan manfaat horizontal scroll.
- Jangan menghapus data toko, dataset Achievement, tooltip, atau mengubah perhitungan hanya untuk merapikan tampilan.
- Jangan mengubah desktop demi memperbaiki mobile. Perubahan harus dibatasi oleh breakpoint mobile.
- Sebelum mengedit, baca bagian ini dan cek source aktual di branch `main`. Jangan mengandalkan screenshot, salinan kode, atau asumsi dari percakapan lama.
- Jika pemilik meminta perubahan lanjutan, jelaskan dampaknya pada desktop dan mobile terlebih dahulu. Implementasi/commit hanya setelah ruang lingkupnya jelas.
- Verifikasi minimal: mode MTD pada mobile (geser sampai toko terakhir, tooltip Achievement/Target/Sales), mode Trend pada mobile, kedua mode pada desktop. Catat jika verifikasi browser nyata belum dilakukan; jangan mengklaim sudah teruji hanya karena kode berhasil di-commit.

#### File dan commit implementasi

- `index.html` — wrapper scroll grafik. Commit: `a695016531ceafcb9f66c242f25700acd7328739`.
- `css/style.css` — styling viewport scroll mobile. Commit: `169c9733e469a6d965a97a040c7ffcae9af82b9b`.
- `js/sales-dashboard.js` — helper dan integrasi dua jalur MTD serta reset pada mode trend. Commit integrasi: `887a4dcdc65973079d23af58510f12a990ca8726`; koreksi breakpoint plugin label: `72939eef1c508a28fbe73f75ca252129d27ea917`.
- File lain tidak termasuk dalam perubahan grafik ini. Perubahan dashboard lain yang sudah ada sebelum pekerjaan ini bukan bagian dari scope.


### 3.10 Portal UI interactions — sticky UPT, card tilt, scroll reveal (2026-12)

**Status:** Implementasi presentasi progresif; tidak mengubah data, kalkulasi, navigasi, atau aksi bisnis.

#### Keputusan implementasi
1. **Sticky header menu UPT:** tabel "Rangkuman UPT Sales" memakai wrapper .upt-table-scroll dengan scroll vertikal maksimum min(68vh, 720px) dan horizontal bila diperlukan. Semua header kolom (th) sticky di bagian atas area tabel. Judul kartu di atas tabel tetap berada di luar area scroll.
2. **Card tilt:** tilt 3D ringan (maksimum sekitar 3 derajat) hanya pada desktop dengan mouse/trackpad. Tidak aktif pada touch/mobile atau prefers-reduced-motion.
3. **Scroll reveal:** kartu/panel masuk dengan transisi opacity dan pergeseran vertikal kecil ketika terlihat. IntersectionObserver menangani viewport; MutationObserver menangani kartu yang dirender ulang/dinamis.
4. **Reduced motion:** jika pengguna mengaktifkan prefers-reduced-motion, konten tampil langsung tanpa animasi.
5. Selector mencakup kartu berbingkai di seluruh section Portal-Drive dan setiap item Portal Grid. Skeleton dan modal dikecualikan.

#### Catatan konflik CSS
Scroll reveal dan tilt sama-sama menggunakan properti CSS `transform`. Selector hover tilt harus memiliki specificity lebih tinggi daripada selector reveal agar kemiringan tetap terlihat setelah kartu selesai dianimasikan. Jangan menghapus aturan gabungan `.pd-reveal-ready .pd-scroll-reveal.pd-tilt-card:hover`.

#### File dan guardrail
- index.html: wrapper tabel UPT, pemuatan js/ui-effects.js, cache-buster CSS.
- css/style.css: sticky header, area scroll tabel, tilt, dan reveal.
- js/ui-effects.js: inisialisasi efek, observer untuk konten dinamis.
- Jangan aktifkan tilt pada touch; jangan hilangkan reduced-motion; jangan membuat konten tersembunyi bila JS/observer tidak tersedia.
- Jangan memperluas selector secara membabi buta ke semua elemen bg-white atau semua anaknya. Hindari input, tabel isi, modal, skeleton, dan kontrol kecil.
- Sticky header hanya mengubah cara daftar toko digulir. Jangan ubah kolom, urutan data, filter, sumber CSV, atau backend.


### 3.11 Sales KPI card style & achievement threshold (2026-12)

- Kartu **TOTAL MTD SALES** memakai style teks nominal yang sama dengan **TOTAL MTD TARGET** dan **TOTAL SALES LY**: `text-xl font-black text-slate-700`. Jangan beri warna hijau khusus pada nominal MTD Sales.
- **% ACHIEVEMENT** memakai conditional formatting berdasarkan nilai agregat:
  - Di bawah 90%: teks merah (`text-rose-500`).
  - 90% atau lebih: teks hijau (`text-emerald-500`).
- Aturan threshold 90% harus diterapkan pada kedua jalur render Sales: Official Summary dan Summary Filtered. Jangan hanya mengubah class awal HTML karena JavaScript dapat mengganti nilainya saat data dimuat atau filter berubah.
- Perubahan ini hanya presentasi; jangan mengubah rumus agregasi, sumber data, atau angka yang ditampilkan.


### 3.12 Sales KPI cards — konsistensi dimensi dan spacing (2026-12)

- Keenam kartu KPI di Sales harus memiliki ukuran, padding, tinggi minimum, jarak label ke angka, dan tipografi yang konsisten.
- Jangan memberi aturan khusus pada kartu pertama menggunakan selector `:first-child`. Pengecualian tersebut sebelumnya membuat TOTAL MTD SALES lebih kecil/rapat dibanding lima kartu lainnya.
- Perubahan angka/warna dilakukan pada elemen nilai KPI saja; jangan mengubah padding atau dimensi parent card untuk satu KPI.
- Warna TOTAL MTD SALES tetap slate dan conditional formatting % ACHIEVEMENT tetap merah jika <90%, hijau jika >=90%.


### 3.13 S.W.I.F.T. — identitas AI SOP Assistant (2026-12)

- Nama tampilan resmi menu dan halaman adalah **S.W.I.F.T. — Standard Workflow & Instruction Fast Track**.
- Dalam percakapan, model harus memperkenalkan/menyebut dirinya sebagai **SWIFT**, bukan "AI", "asisten AI", atau nama model.
- Identitas ini diatur pada UI `index.html` + `js/app.js` dan system instruction di `backend/ai-sop-backend.gs`.
- Jika system instruction backend diubah, perubahan file repo saja belum mengubah Apps Script yang sudah live: salin/deploy ulang project Apps Script AI SOP sebagai versi baru agar persona SWIFT aktif.
- Jangan mengganti nama teknis file, variabel, endpoint, maupun istilah AI pada dokumentasi arsitektur bila konteksnya memang teknis. Perubahan nama hanya untuk identitas yang terlihat/didengar pengguna.


### 3.14 S.W.I.F.T. header icon — panda (2026-12)

- Ikon pada header halaman S.W.I.F.T. harus berupa kepala panda SVG inline, bukan ikon Lucide `bot`.
- Pertahankan wajah putih, telinga dan patch mata hitam, serta detail mata putih; ikon berada dalam container emerald ukuran 40×40 px.
- Ikon menu sidebar tidak diubah kecuali diminta terpisah.

### 3.13 Menu Pengajuan — Pengajuan SC & Initiative TF (2026-12)

Detail lengkap + status pengerjaan: `docs/HANDOVER_PENGAJUAN.md`. Aturan yang tidak boleh dilanggar:

- Form dibangun di repo (`index.html` + `js/pengajuan.js`), **bukan** embed/link Google Form.
- Backend `backend/pengajuan-backend.gs` adalah Web App **terpisah**; jangan digabung ke `Code.gs`.
- Menulis ke sheet respons lama: SC -> `Form Responses 1` (hanya kolom A:F), TF -> `TF Responses`
  (hanya kolom A:H). **Jangan tulis kolom ARRAYFORMULA/manual** dan **jangan pakai `appendRow()`**.
- Kolom F sheet TF = `yyyymmdd` (angka) atau `yyyymmdd NAMA` (teks). Jangan buang nama tugasan.
- Nama toko diambil server dari tab `Database`, bukan dari isian browser.
- Menu memakai pola flyout RTM Center; logika flyout Pengajuan ada di `pengajuan.js`, bukan di `app.js`.
- Risiko terbuka: baris dari portal tidak memicu trigger `onFormSubmit`, jadi automasi email lama belum tersambung
  (lihat R1 di dokumen handover).

## 4. Jebakan yang paling sering menyesatkan

### "Toko X tidak ketemu di PDF"

Kolom **"Kode Toko Tidak Ketemu di PDF" di `UPLOAD_LOG` hanya berlaku
per-chunk**, bukan per-file utuh. Laporan bulanan mencakup ribuan toko lintas
cabang yang tersebar di rentang halaman berbeda — sangat wajar sebuah toko
"hilang" di chunk 3 tapi ada di chunk 7.

Status hilang yang **sebenarnya** cuma ada di ringkasan akhir dashboard
(`⚠️ N toko TIDAK ketemu di seluruh file`), setelah `foundStoreCodes` dari
semua file & chunk di-union.

Sebelum menyimpulkan ada bug parsing, **selalu cek yang ini dulu.** Lihat
`docs/TROUBLESHOOTING.md` untuk alur diagnosis lengkap.

### "Perubahan `Code.gs` tidak ada efeknya"

Hampir selalu karena belum **deploy ulang**. Save saja tidak mengubah apa yang
dijalankan URL `/exec`.

### "Data masih masuk ke kolom O+"

Batas kolom hanya berlaku untuk baris yang **sedang diproses**. Baris lama dari
sebelum batas ini ada akan ikut bersih saat ter-update oleh upload berikutnya —
bukan sekaligus. Pembersihan menyeluruh harus manual di sheet.

---

## 5. Konvensi kode

- **Bahasa komentar & UI: Indonesia.** Pertahankan. Tim penggunanya berbahasa
  Indonesia.
- **Komentar menjelaskan "kenapa", bukan "apa".** Kode di repo ini penuh
  komentar panjang yang menjelaskan alasan keputusan. Itu disengaja — jangan
  dipangkas jadi ringkas.
- Fungsi privat di Apps Script diakhiri underscore (`namaFungsi_`), mengikuti
  konvensi Apps Script agar tidak muncul di daftar fungsi yang bisa dipanggil.
- Fungsi yang dipanggil dari atribut HTML (`onclick`, `onchange`) harus
  dideklarasikan sebagai `window.namaFungsi = ...`.
- Tidak ada module system di frontend — semua file `js/` berbagi satu global
  scope. Hati-hati tabrakan nama variabel global.
- `index.html` besar (~1,8 MB) karena memuat aset base64. **Jangan
  reformat/prettify seluruh file** — edit setempat saja.

---

## 6. Preferensi pemilik repo

Berdasarkan sesi-sesi sebelumnya:

- Ingin **daftar eksplisit file mana yang berubah** vs mana yang bisa
  dibiarkan, setiap kali ada perubahan.
- Kadang menerima paket kode dari sesi AI lain — **verifikasi dulu terhadap
  source yang sebenarnya** sebelum mengadopsi. Jangan asumsikan kode yang
  disodorkan sesuai dengan isi repo saat ini.
- Prioritas pada kecepatan/responsivitas sistem.
- Lebih suka membangun di dalam sistem yang sudah ada daripada pindah stack.
- Hijau neon di menu AI SOP adalah pilihan sadar, bukan sisa template.
- **Tidak mau warna terpaku pada logo Midnorth** dan menolak palet cokelat/oranye. Ingin yang lebih kreatif.
- Menyetujui perubahan tampilan **bertahap** (tahap 1 selesai: palet & komponen dasar; tahap 2 selesai: Beranda + navigasi bawah). Jangan
  mengerjakan semua rekomendasi sekaligus.

---

- Setiap selesai mengubah kode/fitur di repo, **selalu sertakan `docs/AI_HANDOFF.md` yang diperbarui** (dan dokumen
  handover fitur terkait) supaya pekerjaan bisa dilanjutkan di AI lain bila sesi kena limit.
- Untuk pekerjaan besar: **buat plan + dokumen handover dulu**, pecah per bagian, dan perbarui dokumen itu setiap
  selesai satu bagian (contoh: `docs/HANDOVER_PENGAJUAN.md`).

---

## 7. Checklist sebelum menyerahkan perubahan

- [ ] `node --check` pada file JS yang diubah (untuk `Code.gs`, salin dulu ke
      `.js` — Node tidak mengenali ekstensi `.gs`)
- [ ] Kalau `Code.gs` berubah: ingatkan pemilik untuk **deploy ulang**
- [ ] Kalau payload API berubah: pastikan frontend & backend diperbarui
      bersamaan
- [ ] Kalau konstanta konfigurasi berubah: cek tabel sinkronisasi di `README.md`
- [ ] Update `docs/CHANGELOG.md` dengan **apa** dan **kenapa**
- [ ] Beri daftar eksplisit file yang berubah vs yang tidak disentuh
- [ ] Kalau menyentuh tampilan: cek di browser untuk Sales Monitoring, UPT (podium), Monitoring
      Tugas, AI SOP, dan modal login (perubahan tahap 1 hanya diperiksa lewat `node --check`)
- [ ] Naikkan `?v…` pada `<link>` CSS yang berubah

---

## 8. Yang belum dikerjakan / kandidat perbaikan

- **Kredensial hardcoded** di `app.js` (`userDatabase`). Portal internal, tapi
  tetap bukan praktik yang baik.
- **Pembersihan kolom O+ menyeluruh** untuk data historis belum ada — saat ini
  bertahap mengikuti update.
- **`sales-dashboard.js` sudah ~1.700 baris.** Kandidat dipecah (bagian upload
  PDF bisa jadi file sendiri), tapi harus hati-hati karena tidak ada module
  system.
- **Belum ada retry otomatis** kalau satu chunk gagal — user harus klik "Coba
  Lagi" manual (aman, karena anti-duplikat).
- **Belum ada tes otomatis** sama sekali. Verifikasi masih manual lewat upload
  file sungguhan.

### Roadmap tampilan & fitur (disetujui bertahap)

- **Tahap 1 — SELESAI (pemilik memutuskan tema tetap 3 opsi, pemilih tema dipertahankan):** tiga tema warna, skala sudut/bayangan, tanpa gradien/emoji, `tabular-nums`.
  Sisa kecil tahap 1: kode toko monospace baru di satu tabel; warna hex abu dingin
  (`#f1f5f9` dst.) masih ada di `<style>` yang disuntik `sales-dashboard.js` (ranking BM/ABM).
- **Tahap 2 — SELESAI (perlu dilihat di browser sungguhan):** Beranda "Hari ini" (`js/home.js`: sales MTD, UPT, tugas) dan navigasi bawah HP. Detail & perubahan perilaku kode lama: lihat CHANGELOG entri "Tahap 2".
  Sisa kecil: item bottom-nav (Beranda · Sales · UPT · Tugas · Menu)
  bisa ditukar di `index.html` (`#bottomNav`).
- **Tahap 3 — belum:** daftar bulan/GID dipindah ke tab "Config" di Google Sheet (sekarang
  `SHEET_GIDS` di `sales-dashboard.js` — sudah satu tempat, tetapi tiap bulan baru masih perlu
  edit kode + unggah ke GitHub). Dashboard membaca tab `DATA_STORE` yang **sudah ada** sebagai
  master toko, bukan membuat tab baru.
- **Tahap 4 — belum:** kunci versi library CDN (`lucide@latest`, `xlsx-latest`, dan Tailwind
  CDN). Mengganti Tailwind CDN dengan CSS hasil build akan menambah build step dan bertentangan
  dengan prinsip di `ARCHITECTURE.md` — jangan dikerjakan tanpa persetujuan eksplisit.
- Setelahnya (tanpa urutan): pengumuman & memo, kalender operasional, perbaikan AI SOP
  (👍/👎, saran pertanyaan, kuis), pencarian global, halaman peringkat.
- **Periksa dulu:** README menyebut `backend/Code.gs`, tetapi berkas itu tidak ada di salinan
  repo yang dipakai pada sesi tahap 1 (hanya `ai-sop-backend.gs`). Minta berkasnya sebelum
  menyentuh fitur upload PDF.


## Pengajuan sesi 2 (2026-12-23): email portal
Backend pindah ke project Apps Script terikat spreadsheet gabungan; file baru `backend/Email_TF.gs`. Status, plan, dan cara pasang: `docs/HANDOVER_PENGAJUAN.md` bagian 0 (sisa: B3, B4).

B3: peringatan `emailSent:false` sudah ada di `js/pengajuan.js`; `PENGAJUAN_WEB_APP_URL` masih kosong, menunggu deploy.

## Pengajuan sesi 3 (2026-12-25): CC email Initiative TF
- `backend/Email_TF.gs`: CC sekarang = email toko, ABM, BM **pengirim** dan **penerima**
  (sebelumnya hanya pengirim). Kontak dicari di tab `Database` lewat kode toko (kolom C dan D `TF Responses`).
- `TF Log` tetap 17 kolom (jangan disisipi; `autoDeleteOldDriveFiles` memakai indeks 14 = File ID).
  Kolom Email/Nama ABM/BM berisi data pengirim, kolom `CC` berisi semua penerima,
  kolom `Message` mencatat email yang kosong di `Database`.
- Status: diuji dengan mock saja. **Belum di-deploy**: tempel `Email_TF.gs` ke project Apps Script,
  lalu Deploy > Manage deployments > Edit > New version, dan uji kirim nyata.

## Login PIN sesi 4 (2026-12-25)
- `backend/auth.gs` (BARU, Web App Apps Script terpisah): login username + PIN 6 digit.
  Data user di spreadsheet PRIVAT, tab `Users` (A Username, B Role, C Salt, D PinHash, E GagalCount, F TerkunciSampai, G GantiPin).
  PIN di-hash SHA-256 berulang + salt per user. 5 kali salah = kunci 15 menit. Token sesi di CacheService (6 jam).
- `js/app.js`: `userDatabase` (username + role hardcoded) DIHAPUS. Login memanggil `AUTH_WEB_APP_URL`.
  Token disimpan di `sessionStorage.portalToken`. Ganti PIN wajib memakai `prompt()` sementara.
- `index.html`: tambah kolom PIN dan pesan error dinamis (`#loginErrorMsg`).
- Status: `auth.gs` diuji dengan mock (login, salah PIN, kunci, ganti PIN, verify, logout). Belum di-deploy.
- SISA, BELUM DIKERJAKAN:
  1. Isi `AUTH_SPREADSHEET_ID` di `auth.gs` dan `AUTH_WEB_APP_URL` di `app.js`.
  2. Jalankan `authSetupSheet()`, lalu `adminBuatUser(...)` untuk tiap user (daftar user sumber lama TIDAK dimasukkan ke repo).
  3. Password akses eksternal (`showPasswordModal('...')`) MASIH tertulis di `app.js`. Belum dipindah.
  4. Semua permintaan data belum memeriksa token; `verify` baru tersedia sebagai endpoint.
  5. Riwayat commit lama masih memuat password & daftar user: ganti semua password dan pertimbangkan membersihkan riwayat.
- JANGAN push `app.js` sebelum langkah 1 dan 2 selesai. Tanpa itu, login portal tidak bisa dipakai sama sekali (fail closed).

### Sesi 5 (2026-12-25)
- Tombol Run Apps Script tidak bisa mengirim argumen: tambah `adminBuatSemuaPin()` (PIN acak, PIN awal di kolom H, hapus setelah dibagikan).
- `AUTH_HASH_ULANG` diturunkan 5000 -> 500 agar tidak lambat / melewati batas waktu (belum ada hash lama).
- Pemilik sudah membuat tab `Users` dan mengisi Username + Role. ID spreadsheet jangan di-commit.

### Sesi 6 (2026-12-25)
- `index.html`: checkbox "Tampilkan PIN" (`#showPinToggle`) di form login. Belum dicek di browser.

### Sesi 7 (2026-12-25): login 2 langkah
- Baru: `js/login.js`, `css/login.css`. `index.html` diganti bagian `#loginOverlay` (6 kotak PIN, ganti PIN awal di layar yang sama).
- `backend/auth.gs`: respons gagal membawa `sisa`; perlu tempel ulang (isi lagi `AUTH_SPREADSHEET_ID`) + deploy New version.
- `js/app.js` tidak diubah; handler `loginForm` dan `gantiPinWajib` di sana kini tidak terpakai (boleh dibersihkan).


### Sesi 8 (2026-12-25): ganti logo
- Logo baru di `index.html` (favicon, login, sidebar; base64 320px), `index (1).html`, `midnorth java (1).png`.
- `index (1).html` tampaknya duplikat tidak sengaja. Sebelum sesi ini, `docs/AI_HANDOFF.md` di GitHub belum memuat sesi 3-7.

### Sesi 9 (2026-12-25): tombol PIN
- Spreadsheet auth: tab `Tutorial Admin` berisi panduan; sel B2 = centang pemicu `adminBuatSemuaPin`.
- `auth.gs`: tambah `pasangTombolPin()` (jalankan sekali) dan `tombolPinDiedit(e)` (installable onEdit). Tidak perlu deploy ulang. Belum diuji di Apps Script.

### Sesi 10 (2026-12-25): animasi masuk portal
- `js/login.js` + `css/login.css`: layar login menutup melingkar (0,6 dtk), `main` naik masuk; popup attitude tampil setelah animasi. `index.html` tidak diubah.
- Catatan review role: ABM dan BM menu sama; staff tanpa Monitoring/Tasks. `SYSTEM_TEAM` di `js/monitoring.js` masih hardcoded (belum dipindah).

### Sesi 11 (2026-12-25): transisi listrik
- Menggantikan efek melingkar sesi 10: garis listrik hijau antar 6 kotak, memudar, popup attitude (~1 dtk).
- `js/app.js`: bahasa default popup attitude jadi Basa Jawa (`jv`). `index.html` tidak diubah.
- `js/app.js` masih memuat password akses eksternal (belum dipindah).

### Sesi 12 (2026-12-25): perbaikan lag
- `js/monitoring.js`: pindai seluruh DOM tiap 1 dtk dihapus; refresh data 5 dtk -> 60 dtk, hanya saat tab aktif dan sudah login.
- `js/login.js`/`css/login.css`: blur dihapus, transisi ~0,6 dtk, data dimuat setelah animasi.
- Logo jadi `assets/logo-midnorth.png` (index.html jauh lebih kecil).
- Belum dikerjakan: lazy-load XLSX/ExcelJS/Chart, ganti Tailwind CDN, blur di style.css/refresh.css. Belum diukur di portal asli.

### Sesi 13 (2026-12-25): daftar tim tidak lagi di kode
- `js/monitoring.js`: `SYSTEM_TEAM` diisi dari auth.gs (action `tim`), disimpan di sessionStorage.
- `auth.gs` (di luar repo): tambah `case "tim"` + `daftarTim_`. Deploy New version SEBELUM upload monitoring.js.
- Daftar kini mengikuti tab Users (berbeda dari daftar lama di kode). Riwayat commit masih memuat nama lama.

### Sesi 14 (2026-12-25): batas sesi
- Baru `js/session.js` (dimuat setelah login.js): logout otomatis 60 menit tanpa aktivitas; token dicek (`verify`) saat dibuka, tab aktif lagi, dan tiap 5 menit. Batas maksimum sesi tetap 6 jam.
- Diuji dengan mock, belum di portal asli.

### Sesi 15 (2026-12-26): menu Weekly Audit
- Baru: `js/audit.js`, `css/audit.css`, `audit.gs` (Apps Script, di luar repo; tambah `case "audit"` di doPost auth.gs lalu deploy New version). Diubah: `index.html`, `js/app.js`.
- Minggu Senin-Minggu, 5 section wajib, 8 minggu terakhir. Skor = rata-rata sederhana section (bukan FINAL di Summary). Filter toko ABM/BM: Users kolom I (email) atau nama depan.
- Belum: daftar temuan (findings) dari prototype, tren vs minggu lalu. Diuji dengan data tiruan saja.

### Sesi 16 (2026-12-26): perbaikan server error Weekly Audit
- `audit.gs` (di luar repo): error asli kini dikirim ke UI ("Audit gagal: ..."), nama tab toleran spasi/kapital, cek kolom Store Code/Score, Store Code cocok ke kolom A atau B Database, `cekAudit()` untuk diagnosa.
- Users kolom I = nama lengkap (dipakai `daftarTim_`); audit menganggapnya email hanya bila ada "@".
- `js/audit.js` pesan gagal koneksi; `index.html` versi audit.js = 2. Belum diuji di data asli.

### Sesi 17 (2026-12-26): tampilan Weekly Audit sesuai prototipe
- Bento card mengikuti variabel tema; filter Toko; KPI, performa section, donut status, tabel ABM, satu tabel gabungan Scorecard + Section Submission (tanpa scroll horizontal), detail toko. Export diganti Open Sheet.
- Belum: daftar pertanyaan yang tidak patuh (perlu audit.gs), on-time (belum ada batas waktu), pencarian ABM. Diuji cek sintaks saja.

### Sesi 18 (2026-12-26): revisi Weekly Audit
- audit.gs: Database dibaca per header (sumber = Pengajuan SC/TF), semua kode toko (bukan hanya JC), data 6 bulan, kirim jawaban tidak patuh (regex TIDAK_PATUH). Wajib deploy New version.
- UI: mode Mingguan/Bulanan, sort + nomor + zebra + header sticky, KPI satu card, bento, detail pertanyaan tidak patuh.

### Sesi 19 (2026-12-26)
- Judul ganda dihapus; nama section lengkap (English). Sticky header: penyebabnya `main table {overflow:hidden}` di css/style.css, dilawan di audit.css.
- audit.gs: hanya toko milik ABM/BM di tab Users. Wajib deploy New version.
- Card "ABM belum submit" (ikut slicer periode) di sebelah Status submit.

### Sesi 20 (2026-12-26): grup menu Monitoring
- UPT, Sales, Weekly Audit, Monitoring Tugas jadi submenu flyout "Monitoring" (id tombol tetap). Staff tetap hanya melihat UPT & Sales.

### Sesi 21 (2026-12-26)
- Gaya menu aktif seragam (theme.css). Submenu HP jadi accordion (app.js + theme.css).
- Audit: bento 8/4, tabel ABM dense, tombol "Buat Report" (teks WhatsApp).

### Sesi 22 (2026-12-26)
- Report WhatsApp format baru; Scorecard + kolom Grade/Rating (lebih dense). Skala resmi di SKALA (js/audit.js): A>=90 Good, B>=80 Satisfactory, C>=70 Requires Improvement, D>=60 Unsatisfactory, E<60 Unsatisfactory (50-59 belum dikonfirmasi).

### Sesi 23 (2026-12-26)
- Warna Grade/Rating (hanya status Lengkap): A #00643D, B #FFF200, C #fb6f92, D #ff2c2c, E #c30010; selain Lengkap abu-abu.

### Sesi 24 (2026-12-26): aturan bulanan
- Bulanan = bulan kalender; toko Lengkap bila tiap section terisi minimal 1x dalam bulan itu. Skor/Grade/Rating memakai submission terbaru per section. "2x" = terisi di 2 minggu.

### Sesi 16 (2026-12-27): tombol dibatasi per role
- Upload PDF IT (Sales Dashboard) dan Impor denah (Layout Toko): hanya `admin`. Buat Report (Weekly Audit): hanya `admin` dan `bm`.
- `applyGuestRestrictions` mengisi `body[data-role]`; class `only-admin` / `only-bm-admin` di `index.html`; guard JS di maintenance.js, sales-dashboard.js, audit.js.
- Hanya pembatasan di browser; backend upload belum memeriksa token/role. Diuji hanya visibilitas CSS.


### Sesi 25 (2026-12-27): analisa ketidaksesuaian skor dan temuan Weekly Audit
Keluhan user: skor, poin not comply, dan checklist per toko di portal tidak sama dengan spreadsheet.

Sudah diperbaiki (`js/audit.js`, `index.html` -> audit.js?v=13):
- Detail toko hanya menampilkan submission terbaru per section (yang dihitung); yang lama masuk "Riwayat, tidak dihitung".
- Format skor selain "a/b" tidak dihitung dan diberi peringatan di detail.
- Peringatan bila selisih skor berbeda dengan jumlah poin tidak patuh (bisa juga karena poin berbobot; belum dipastikan).
- Data dimuat ulang bila sudah lebih dari 5 menit saat menu dibuka.
- Diuji dengan jsdom dan data tiruan saja. Belum diuji di data asli.

BELUM selesai (butuh `audit.gs` dan spreadsheet audit, keduanya di luar repo):
- Penarikan skor, jawaban tidak patuh (regex TIDAK_PATUH), tanggal, dan pemetaan section per toko ada di `audit.gs`. Belum diperiksa.
- Skor portal = rata-rata persentase section terbaru, BUKAN nilai FINAL di Summary. Contoh 5/5 dan 10/20: rata-rata 75%, total poin 60%. Rumus resmi belum dikonfirmasi user.
- Semua toko diwajibkan 5 section (`target = 5`). Belum dikonfirmasi apakah checklist berbeda per toko.

### Sesi 26 (2026-12-27): akar masalah Weekly Audit (dicek ke audit.gs + spreadsheet asli)
Penyebab:
1. FINAL di Summary = berbobot (CM 15, SM 30, SO 40, C 10, D 5; tab Criteria), portal memakai rata-rata biasa.
2. `audit.gs` menebak temuan dengan regex: "Tidak ada share ID cashier" dianggap temuan, "Tidak tally" / "UPS tidak berfungsi" terlewat. Spreadsheet sudah punya kolom FINDINGS per tab.
3. `kunci.gs` menimpa temuan dengan tebakan "kunci jawaban".
4. Grade dibulatkan dulu (89.94% jadi A, seharusnya B). Default tampilan mingguan, Summary bulanan.
5. Rumus FINDINGS Store Operations (kolom AU, jawaban kolom AC) tidak mengenali "Tidak ada pintu lain selain pintu utama (main entrance)".
Perbaikan:
- `js/audit.js` (v=14): FINAL berbobot, partial seperti Summary, grade tanpa pembulatan. `index.html`: default Bulanan.
- `audit.gs` (di luar repo): temuan dari kolom FINDINGS, pengecualian TEMUAN_PALSU, cadangan cocokkan Store Name, `cekAudit()` mencatat submission yang tidak cocok.
- `auth.gs` harus: `case "audit": return json_(audit_(body.token));` lalu hapus `kunci.gs`, deploy New version.
Verifikasi: 16 baris Summary cocok dengan hitungan portal (data disalin ke test jsdom); 14 baris SO cocok temuan vs skor setelah pengecualian pintu. Belum diuji di deployment asli.
Terbuka: rumus spreadsheet belum diubah; opsi jawaban lama (data awal) masih bisa membuat selisih; rumus FINDINGS tab lain belum diperiksa menyeluruh.

### Sesi 27 (2026-12-27): hasil cekAudit di data asli
- audit.gs baru sudah jalan: 25 toko, 1090 submission; 3 tidak cocok, semuanya CM 11/16 dengan 1 temuan.
- Dicek di spreadsheet: CM 9 (serah terima modal) berbobot 5 poin. Ditambah BOBOT_TEMUAN di audit.gs; js/audit.js (v=15) membandingkan poin, bukan jumlah temuan.
- Terbuka: user "abm satria" tidak punya toko (Users kolom I tidak cocok dengan Nama/Email ABM di Database).

### Sesi 28 (2026-12-27): SLGD tampil Sebagian padahal Summary lengkap
- Baris Documentation 27/12 11:30: Store Code JC3003 (XRMO), Store Name SLGD. Portal memakai kode, Summary memakai nama.
- audit.gs: `tokoBaris_` mendahulukan Store Name; cekAudit mencatat baris yang kode dan namanya tidak sejalan. js tidak berubah.
- Diuji dengan data tiruan; belum diuji di deployment.

### Sesi 29 (2026-12-27): sumber data = tab Summary/History
Menggantikan logika sesi 26-28 (hitung sendiri dari tab section, tokoBaris_, BOBOT di portal).
- audit.gs (di luar repo): nilai, tanggal, FINAL, Grade dari Summary (bulan berjalan) + History (bulan lalu). Tab section hanya untuk FINDINGS, dicocokkan lewat Timestamp + skor. Format respons berubah (bulan, final, grade, sek), jadi audit.gs dan js/audit.js v=16 harus dipasang bersamaan.
- Portal: default Mingguan (minggu berjalan saja). Toko masuk minggu bila ada section bertanggal minggu itu; status dan FINAL mengikuti Summary. Minggu lalu dihapus (tidak bisa disusun dari Summary).
- Grafik "Status submit ABM": lengkap minimal 1 toko / sebagian / belum; nama muncul saat hover atau ketuk.
- Summary punya baris berkode toko (JW4011, JC1023, JW2007, JW2004) akibat salah isi Store Name. Bila ada baris bernama, portal memakai baris bernama; section di baris kode tidak digabung.
- Diuji dengan spreadsheet tiruan + jsdom. Belum diuji di deployment asli.

### Sesi 30 (2026-12-27): aturan mingguan dikonfirmasi user
- Mingguan hanya menghitung section bertanggal minggu berjalan (menggantikan aturan sesi 29). Contoh XKTR 4/5.
- Bila tidak semua section masuk minggu itu: skor "(partial) x%" berbobot, tanpa Grade. Bulanan tidak berubah.
- "Terakhir lengkap" hanya dari data Summary/History yang masih tercatat; '-' bila tidak ada.
- js/audit.js v=17; audit.gs tidak berubah dari sesi 29.

### Sesi 31 (2026-12-27): UI
- Legend "Status submit ABM": pop up absolute (penyebab glitch: daftar inline menggeser layout saat hover).
- Header semua menu: jam + tanggal berjalan (js/clock.js, #headerClock).
- Sidebar: "Secured Hub" dihapus, "Midnorth Portal" diperbesar.

### Sesi 32 (2026-12-28): minggu sebelumnya dikembalikan
- Slicer Mingguan: 8 minggu terakhir, dihitung dari tanggal hari ini (bergeser otomatis saat data dimuat / Refresh).
- Sumber Mingguan = tab section (field `mingguan` dari audit.gs): submission terbaru per section per minggu, FINAL berbobot, Grade dari skala di js/audit.js. Store Name didahulukan.
- Bulanan tetap dari Summary/History. js/audit.js v=19; audit.gs HARUS diperbarui bersamaan.

### Sesi 33 (2026-12-28): aturan periode final dari user (menggantikan sesi 32)
- Summary menyimpan bulan berjalan; saat ganti bulan direset dan dipindah ke History.
- Mingguan: hanya minggu di bulan berjalan, sumber Summary. Bulanan: Summary + semua bulan di History (batas 6 bulan dihapus).
- Keterbatasan: Summary hanya menyimpan tanggal terbaru per section; section yang diisi ulang di minggu lain hilang dari minggu sebelumnya.
- js/audit.js v=20; audit.gs diperbarui (field `mingguan` dihapus).

### Sesi 34 (2026-12-28): animasi menu Audit
- js/audit.js v=21, fungsi `gerak`: KPI count-up, batang performa tumbuh, donut ABM berputar (900 ms). Hanya saat angka berubah / menu dibuka; mati bila prefers-reduced-motion.

### Sesi 35 (2026-12-28)
- Bulanan: kolom section menampilkan jumlah submission (✓ 2x), maks. 1 per minggu, dihitung audit.gs dari tab section (field `jumlah`). audit.gs HARUS diperbarui.
- Sidebar: "Midnorth" (22px) di atas "Portal" (13px).

### Sesi 36 (2026-12-28): File Manager membaca folder Drive
- Masalah: File Manager hanya merender baris CSV; isi folder Drive tidak pernah dibaca, nama folder teks statis.
- Baru: `backend/file-manager-backend.gs` (project Apps Script tersendiri; action `names`, `list`; cek token via auth `verify`;
  whitelist = ID di spreadsheet sumber + subfoldernya). Baru: `js/drive-folder.js` (membungkus fungsi app.js).
  `index.html`: +1 tag script. `app.js` tidak diubah.
- BELUM: deploy backend, isi `FM_URL` di `js/drive-folder.js` (kosong = perilaku lama). Belum diuji di Drive/browser asli.
- Batasan: pencarian tidak menelusuri isi folder Drive; folder "virtual" dari kolom `Folder` tidak ikut rename
  (perlu baris berisi link folder). Filter `Username` tetap di sisi browser seperti sebelumnya.
  Nama file tampil memakai akses akun pemilik script; membuka file tetap butuh izin share Drive.

---

## Menu Jadwal Stock Take (Monitoring > Jadwal Stock Take)

- File: `js/stock-take.js`, `backend/stocktake-backend.gs`, `#section-stocktake` di `index.html`, view `stocktake` di `js/app.js`.
- Sumber: spreadsheet "Data Store Solo", tab `Schedule ST 2027` dan `Store Information Active`.
- Kolom dicari lewat nama header. Header kembar (tabel rekap di kanan): dipakai yang satu blok dengan `2027 ST Schedule`.
- Lookup toko: Store Code dulu, lalu Store Name. Filter toko aktif memakai kolom status (lihat di bawah).
- SC = tanggal ST - 31 hari, DMO = tanggal ST - 15 hari (dihitung di JS, hari ini = WIB).
- **Status:** perlu deploy Web App lalu isi `STOCKTAKE_API_URL`. Spreadsheet tidak perlu dibuka publik. URL Web App bisa diakses siapa pun yang memilikinya (tanpa cek login).

### Revisi: tampilan kalender, Beranda, dan akses per akun
- Menggantikan tabel dengan kartu kalender (`css/stock-take.css`), dikelompokkan per BM.
- Beranda: toko dengan ST 0-90 hari lagi (`js/home.js` memanggil `loadStockTakeHome`).
- Toko aktif (dikonfirmasi user): kolom C `Store Information Active`, TRUE = aktif, "Inactive" = tidak di-handle. Dibaca dari header "Status" bila ada, jika tidak dari isi kolom. Frontend dan backend memakai aturan ini.
- Akses (`scope()` di `js/stock-take.js`): admin = semua; BM = areanya; ABM = semua toko BM-nya, toko sendiri ditandai; akun toko (username = kode/nama toko) = tokonya; lainnya kosong.
- Nama akun dicocokkan lewat `fullName` dari auth `tim`. BM/ABM diambil dari `Store Information Active`.
- Filter hanya di sisi browser; Web App tetap mengirim semua toko.
- `stocktake-backend.gs` kini juga mengirim BM/ABM data aktif: **deploy ulang** (versi baru).

---

## SWIFT menjawab dengan gambar
- File: `backend/ai-sop-images.gs` (baru), `backend/ai-sop-backend.gs` (2 baris), `js/ai-sop.js`.
- Katalog + gambar ada di folder Drive (Script Property `IMAGE_FOLDER_ID`), di luar folder pustaka SOP. Jangan taruh di repo (publik).
- Gemini memilih maks. 3 ID lewat tag `[[GAMBAR:...]]`; gambar hanya dikirim jika token login sah.
- Katalog pertama: Floor Display VM.2026.07-01.REG, 45 gambar, sudah diverifikasi user.
- Aturan user: main walkway min. 1,2 m; jarak floor display ke waterfall table (meja putih) boleh min. 90 cm.
- Dokumen baru: tambah gambar `<ID>.jpg` dan baris di `katalog.json` (cache 5 menit).
- Status: belum di-deploy/dites di lingkungan nyata.

## Layout Toko v3.1 di atas repo terbaru (2026-12-30) — menggantikan alur konverter di §3.8
Ringkasan ada di entri teratas `docs/CHANGELOG.md`; riwayat desain konverter di `docs/HANDOVER_DENAH_V3.md`.
- Dua format lantai: `layout` (lama, DENAH_LAYOUT) dan `hasLines` (baru, DENAH_LINES). Simpan ulang satu lantai menghapus lapisan format lain.
- `js/layout-spec.js` JANGAN dihapus selama masih ada lantai lama.
- Sebelum deploy backend: isi `MAINT_ROOT_FOLDER_ID` dan `MAINT_MASTER_SPREADSHEET_ID` di editor Apps Script (jangan di repo publik).
- Belum diverifikasi: impor PDF asli sampai tersimpan dan tampil di portal.
- Checklist maintenance (2026-12-30): sumber tunggal `MAINT_FIELDS` di backend; kunci baru selalu di ujung `MAINT_DATA_HEADER`. Tidak ada validasi Tally + Not Tally = Total (belum diminta).

## Reset alamat rak (2026-12-31)
- File: `backend/maintenance-backend.gs` (`maintResetAddresses_`), `js/maintenance.js` (`resetAddresses`, `updateResetPanel`), `index.html` (`#mt-reset`).
- Aturan user: hanya alamat rak yang dihapus; data maintenance tidak boleh terhapus.
- Data maintenance terikat ke alamat: alamat sama diisi lagi -> data muncul; penomoran baru -> data lama tetap di sheet tetapi tidak tampil.
- Baris RACKS yang tidak terpasang pada kotak denah (isi manual) tidak ikut direset.
- Cek role admin berasal dari browser (bukan autentikasi sungguhan).
- Status: perlu deploy ulang Web App + upload `index.html`, `js/maintenance.js`; belum dites di deploy nyata.

## Akses toko di Layout Toko (2026-12-31)
- Aturan user: staff hanya tokonya; ABM & BM toko di bawah BM-nya; admin semua.
- File: `js/stock-take.js`, `js/maintenance.js` (`loadStores`), `index.html` (versi script). Tidak perlu deploy ulang Apps Script.
- Sumber akses: tab `Store Information Active` (lewat Web App Stock Take) + nama akun dari auth `tim`. Bila gagal, non-admin tidak melihat toko apa pun.
- Belum dites di portal asli dengan akun nyata. Asumsi: kode Layout Toko = Store Code atau Store Name di tab itu.
- Sisa: batasan server (backend maintenance memverifikasi token) belum ada; `backend/auth.gs` tidak ada di repo saat ini.
- Cek repo 2026-12-31: `backend/maintenance-backend.gs` di GitHub belum berisi `resetAddresses`; perlu diupload/deploy.

## Menu Superior Visit (2026-12-31)
- Tujuan (user): kontrol temuan saat superior (admin) visit toko: tanggal visit, findings, date solved, PIC; disimpan dan terus bertambah.
- Asumsi yang perlu dikonfirmasi user: PIC/date solved diisi tim toko/ABM/BM; setelah solved hanya admin yang boleh mengubah; tidak ada hapus.
- File: `js/superior-visit.js`, `backend/superior-visit-backend.gs` (Web App terpisah; spreadsheet dibuat `setupSuperiorVisit()`, ID di Script Properties), `index.html`, `js/app.js`, `js/stock-take.js` (`tokoAkun`).
- Server: token diverifikasi lewat auth `verify`. Role dipakai dari respons auth bila ada, jika tidak dari browser (isi respons `verify` belum diketahui). Akses per toko hanya disaring di browser.
- Status: belum di-deploy/dites nyata; `SV_API_URL` masih kosong.

## Superior Visit: form per baris (2026-12-31)
- Permintaan user: isian temuan harus jelas saat temuannya banyak.
- `js/superior-visit.js` (`addRow`, `renumber`, `onPaste`), `index.html` (`#svItems`, `#svMore`). Backend sama.
- `SV_API_URL` sudah terisi di repo dan form tampil di portal (screenshot user). Simpan temuan asli belum dikonfirmasi.
- `backend/maintenance-backend.gs` di repo masih belum berisi `resetAddresses`.

## Superior Visit: Enter = simpan (2026-12-31)
- Permintaan user: Enter menyimpan dan menambah baris; Shift+Enter enter di kolom yang sama.
- `js/superior-visit.js` (`onKey`, `saveItems`, `merge`, `grow`). Id disimpan di baris (`data-id`) agar kirim ulang tidak dobel.
- Belum dites di browser asli.

## Sales Dashboard: Rincian Performa per Toko (2027-01-01)
- Bug: handler `visibilitychange` di `js/sales-dashboard.js` menimpa bulan pilihan user -> sekarang menghormati `dataset.userPicked`.
- Level di `getAchievementLevel_` (dihitung di browser dari % Ach). Aturan user: <100 failure, <110 not achieve, 110 L1, 120 L2, 130 L3, Rp700 juta L4.
- Asumsi menunggu konfirmasi: L4 = Ach >=130 DAN sales >= Rp700 juta.
- File: `js/sales-dashboard.js`, `index.html` (versi script). Belum dites di portal asli.

## Beranda bento & Ranking ABM (2027-01-01)
- File: `js/home.js`, `js/app.js` (`logoutPortal`), `css/style.css`, `js/sales-dashboard.js` (CSS ranking), `index.html` (versi).
- Susunan disimpan di localStorage per akun: bertahan setelah logout di browser yang sama, TIDAK ikut ke perangkat/browser lain (perlu backend bila diminta).
- Drag diuji di Chromium headless (tanpa Tailwind CDN); belum diuji di HP dan portal asli.

## Weekly Audit lintas bulan (2027-01-01)
- File: `js/audit.js` (`isiPeriode`, `ringkas`, `lengkapTerakhir`), `index.html` (audit.js?v=23). `audit.gs` tidak diubah (di luar repo).
- Asumsi: respons `audit` sudah memuat baris History (6 bulan, field `bulan`, `sek[].t`). Belum diverifikasi ke data asli.
- Bila 5 section berasal dari dua bulan, FINAL dihitung dari bobot dan grade dari skala A>=90, B>=80, C>=70, D>=60, E<60.

## Report Layout Toko (2027-01-02)
- `js/layout-report.js` (canvas -> PDF/JPG tanpa library), `js/maintenance.js` (`makeReport`), `index.html` (`data-act="report"`).
- "Hari itu" = `maintenance_date` atau tanggal `updated_at` sama dengan tanggal dipilih. Data hanya kondisi terakhir per alamat (report tanggal lampau tidak utuh).
- Diuji di Chromium headless dengan data tiruan; belum di portal asli / HP.

## Report Layout: versi sederhana (2027-01-02, menggantikan bagian report sebelumnya)
- Permintaan user: report sederhana berbentuk chat/teks + capture layout, auto download JPG.
- `js/layout-report.js` (`reportText`, `buildImage`, `make`), `js/maintenance.js` (`makeReport`, `showReportText`), `index.html`. Tidak ada PDF.

## Report Layout format shift (2027-01-02)
- File: `js/layout-report.js`, `js/maintenance.js`, `index.html`, `backend/maintenance-backend.gs` (field `shift`, type `choice`, required false; dicek wajib di form).
- Satu rak menyimpan satu shift (update terakhir). Data lama muncul sebagai "Shift belum diisi".
- Kode JC di judul dari `window.tokoAkun()` (Stock Take), fallback nama+kode Layout.
- Sebelumnya: file pernah terunggah sebagai `js/Layout report.js` (sudah diperbaiki user).
- Status: belum dites di portal asli; backend perlu deploy versi baru.
