## 2027-01-02 — Report Layout: format per shift
- Field baru Shift 1/2 di form rak (perlu deploy ulang backend maintenance; sekalian memuat `resetAddresses`).
- JPG hanya layout; teks mengikuti format user; popup bila tidak ada progress.

## 2027-01-02 — Layout Toko: report disederhanakan
- Satu tombol Report: JPG (teks ala chat + capture layout) terunduh otomatis, teks bisa disalin. PDF dan tabel detail dihapus.

## 2027-01-02 — Layout Toko: Report PDF / JPG
- Semua user: ringkasan, denah berwarna per lantai, PIC/verificator, rekap ceklis, detail alamat pada tanggal terpilih.
- Baru: `js/layout-report.js`. Diubah: `js/maintenance.js`, `index.html`. Backend tidak berubah.

## 2027-01-01 — Weekly Audit: minggu lintas bulan/tahun
- Mode Mingguan menggabungkan Summary + History dan mencocokkan tanggal section ke minggu terpilih.
- Slicer minggu kini berisi minggu-minggu lampau (maks. 26), bukan hanya minggu di bulan berjalan.

## 2027-01-01 — Beranda: susunan card & Ranking ABM
- Perbaikan: urutan tersimpan kembali ke default; drag tidak jalan (diganti pointer events, mouse + sentuh); logout menghapus susunan (`portalHomeLayout_*` kini dipertahankan).
- Ukuran S/W/T/L: tinggi baris tetap 260px (>=768px), isi panjang di-scroll. Default Layout Toko jadi L.
- Ranking ABM: nomor urut mengalir ke bawah (2 kolom).

## 2027-01-01 — Sales Dashboard: slicer bulan & level
- Slicer bulan pilihan manual tidak lagi kembali ke bulan berjalan saat tab aktif lagi.
- Level: <100 Failure, 100–<110 Not achieve, >=110 L1, >=120 L2, >=130 L3, >=130 + sales Rp700 juta L4; tanpa target = Belum ada data.

## 2026-12-31 — Superior Visit: Enter menyimpan
- Enter = simpan baris itu + pindah ke baris baru; Shift+Enter = baris baru di dalam kolom temuan. Tombol Simpan menyimpan semua baris tersisa.
- Diubah: `js/superior-visit.js`, `index.html`. Backend tidak berubah.

## 2026-12-31 — Superior Visit: isian temuan per baris
- Kotak teks tunggal diganti daftar bernomor (temuan + PIC per baris), tombol Tambah/Hapus, Enter = baris baru, tempel banyak baris otomatis dipecah.
- Diubah: `js/superior-visit.js`, `index.html`. Backend tidak berubah.

## 2026-12-31 — Menu baru: Superior Visit
- Pilih toko, admin mencatat tanggal visit + temuan; tim toko/ABM/BM mengisi PIC + date solved. Tidak ada hapus.
- Baru: `js/superior-visit.js`, `backend/superior-visit-backend.gs`. Diubah: `index.html`, `js/app.js`, `js/stock-take.js` (`window.tokoAkun`).
- Perlu: jalankan `setupSuperiorVisit()`, deploy Web App, isi `SV_API_URL`.

## 2026-12-31 — Layout Toko: daftar toko sesuai akun
- admin: semua; staff (akun toko): tokonya sendiri, langsung terbuka; ABM/BM: toko di bawah BM-nya (aturan `scope()` Jadwal Stock Take).
- `js/stock-take.js`: `activeStores`, `filterStores`, `window.aksesToko`. Kode Layout Toko dicocokkan dengan Store Code / Store Name.
- Penyaringan hanya di browser; backend maintenance belum memeriksa token.

## 2026-12-31 — Layout Toko: reset semua alamat rak
- Kotak baru (admin): konfirmasi dengan mengetik kode toko, berlaku untuk semua lantai.
- Backend aksi `resetAddresses`: kosongkan `DENAH.address`, set `RACKS.active = FALSE`. `MAINTENANCE` tidak disentuh.
- Alamat lama dicadangkan di `MAINTENANCE_LOG` (status `DENAH`, payload `resetAddresses`). Belum ada tombol pulihkan.
- Perlu deploy ulang Web App maintenance. Belum diuji pada deploy nyata.

## 2026-12-30 — Layout Toko: checklist maintenance baru
- 7 cek (Kebersihan, 1 hook 1 SKU, Price label, Rack Number, Greentag Full, No Damage, SBC) + Remark: Total SKU, SKU Tally, SKU Not Tally (angka, wajib).
- Catatan bebas dan 3 cek lama tidak tampil lagi; kolomnya tetap ada di sheet. Kolom baru ditambahkan otomatis di ujung kanan.
- Rak yang dulu COMPLETE menjadi PENDING sampai field baru diisi. Deploy backend dulu (daftar field berasal dari backend).

## 2026-12-30 — Layout Toko: konverter v3.1 digabung ke versi repo terbaru
- `js/denah-converter.js`: diganti konverter v3.1 (7 langkah: area, tabel, garis, rak, alamat pola ular, banding, simpan).
- `js/maintenance.js`: kirim `linesPng` + alamat pra-isi, pesan selisih tabel, rak miring, gambar garis. Pilih-toko-dulu dan hak upload admin dipertahankan.
- `backend/maintenance-backend.gs`: sheet `DENAH_LINES` (GET `denahLines`), kolom `angle`, alamat pra-isi + RACKS massal. `DENAH_LAYOUT` tetap ada. ID Drive/Sheet tetap kosong di repo.
- Kompatibel mundur: lantai lama ber-`layout` tetap digambar `js/layout-spec.js`; impor baru memakai gambar garis.
- Diuji: cek sintaks, saveDenah dengan Apps Script tiruan, konverter terbuka di Chromium (gambar sintetis). Belum: PDF asli, deploy, GitHub Pages.

## 2026-12 — Menu Pengajuan (Pengajuan SC & Initiative TF) menggantikan Google Form

### Kenapa
Pengajuan SC (ke BM/DM) dan Initiative TF sebelumnya lewat dua Google Form. Form dipindah ke portal
(dibangun langsung di repo, bukan embed) supaya satu pintu masuk, nama toko terisi otomatis dari `Database`,
dan salah ketik kode toko tercegah sebelum terkirim. Rekap tetap di spreadsheet respons yang sama sehingga
Recap / Helper / Log / rumus lama tidak berubah.

### Apa yang berubah
- **`backend/pengajuan-backend.gs` (baru):** Web App Apps Script TERPISAH. Menyimpan file ke Drive lalu menulis
  satu baris ke spreadsheet gabungan: tab `Form Responses 1` (SC) dan `TF Responses` (TF). `GET ?action=stores`
  memberi daftar toko. Nama toko selalu dari tab `Database` di server. Anti dobel kirim lewat `requestId`.
- **`js/pengajuan.js` (baru):** flyout sub menu + dua form. Konstanta `PENGAJUAN_WEB_APP_URL` harus diisi URL `/exec`.
- **`index.html`:** menu sidebar "Pengajuan" (flyout seperti RTM Center) dengan sub menu "Pengajuan SC" dan
  "Initiative TF", dua section form, tag script, cache-buster `app.js`.
- **`js/app.js`:** `switchView` mengenal `pengajuan-sc` / `pengajuan-tf`; menu disembunyikan untuk role `guest`.
- **`docs/HANDOVER_PENGAJUAN.md` (baru):** plan, fakta sheet, status per bagian, risiko terbuka.

### Hal yang perlu diingat
- Kolom rumus (SC: G:I; TF: I dan M) dan kolom manual TIDAK ditulis script. Baris baru dicari dari kolom A
  yang terakhir terisi; jangan diganti `appendRow()` (ARRAYFORMULA membuat last row = baris paling bawah sheet).
- Kolom F sheet TF = tanggal `yyyymmdd` + nama tugasan opsional (`20260930 XMAS`). Jangan buang nama tugasan:
  script email lama memakainya untuk nama file lampiran.
- Baris yang ditulis script TIDAK memicu trigger `onFormSubmit`. Automasi email lama perlu disambungkan
  (risiko R1 di `docs/HANDOVER_PENGAJUAN.md`).

---

## 2026-12 — Perbaikan Layout Toko: `layout-spec.js` dimuat kembali

- `index.html` belum memuat `js/layout-spec.js`, padahal konverter denah dan tampilan denah membutuhkannya.
- Tag script ditambahkan, cache-buster `maintenance.js` dan `denah-converter.js` diperbarui, legenda denah dilengkapi.
- Menu, sidebar, dan modul lain tidak diubah. Dokumen Layout Toko diselaraskan dengan kode yang terpasang.

---

## 2026-12 — Ganti ikon header S.W.I.F.T. menjadi kepala panda

- Ikon robot Lucide pada header halaman S.W.I.F.T. diganti dengan ilustrasi kepala panda SVG inline.
- Ikon memakai wajah putih, telinga dan patch mata hitam, serta detail mata putih.
- Ikon sidebar tidak diubah.

Detail: docs/AI_HANDOFF.md §3.14.

---

## 2026-12 — Rebrand AI SOP Assistant menjadi S.W.I.F.T.

- Header halaman dan menu sidebar diubah menjadi S.W.I.F.T. — Standard Workflow & Instruction Fast Track.
- Welcome card, indikator status, dan pesan UI menyebut asisten sebagai SWIFT.
- System instruction backend menetapkan identitas percakapan SWIFT dan melarang penyebutan diri sebagai "AI"/"asisten AI".
- Alur dokumen, sumber jawaban SOP, sitasi, API, dan model tidak diubah.
- **Penting:** backend Apps Script perlu disalin/deploy ulang sebagai versi baru agar instruksi persona terbaru aktif.

Detail: docs/AI_HANDOFF.md §3.13.

---

## 2026-12 — Samakan ukuran dan spacing seluruh Sales KPI cards

- Hapus CSS khusus `:first-child` yang sebelumnya mengecilkan padding, tinggi kartu, font angka, dan jarak label hanya pada TOTAL MTD SALES.
- Keenam kartu sekarang kembali mengikuti aturan layout/typography yang sama.
- Warna nominal dan conditional formatting Achievement tidak diubah.
- Cache-buster CSS diperbarui.

Detail: docs/AI_HANDOFF.md §3.12.

---

## 2026-12 — Sales KPI: samakan MTD Sales dan conditional Achievement

- Warna nominal TOTAL MTD SALES disamakan dengan TOTAL MTD TARGET dan TOTAL SALES LY (slate).
- % ACHIEVEMENT merah jika di bawah 90%, hijau jika 90% atau lebih.
- Conditional formatting diterapkan pada render Official Summary dan Summary Filtered agar tetap konsisten setelah pergantian sumber data/filter.
- Tidak mengubah rumus, agregasi, atau sumber data.

Detail: docs/AI_HANDOFF.md §3.11.

---

## 2026-12 — Fix card tilt tertimpa scroll reveal

### Penyebab
Selector scroll reveal memiliki specificity lebih tinggi dan sama-sama mengatur CSS transform, sehingga transform tilt tidak terlihat pada kartu yang sudah reveal.

### Perbaikan
- Tambahkan selector hover gabungan dengan specificity lebih tinggi agar tilt menang setelah reveal.
- Tingkat kemiringan disesuaikan sedikit agar lebih mudah terlihat, tetap dibatasi untuk pointer desktop.
- Tidak mengubah warna atau perhitungan KPI. Warna TOTAL MTD SALES tetap mengikuti class text-emerald-500 yang memang ditetapkan pada markup.

---

## 2026-12 — Portal UI: sticky UPT header, card tilt & scroll reveal

### Perubahan
- Tabel Rangkuman UPT Sales memakai area scroll vertikal/horizontal dengan header kolom sticky.
- Kartu utama mendapat tilt 3D ringan hanya untuk mouse/trackpad desktop.
- Scroll reveal memakai IntersectionObserver; MutationObserver menangani kartu dinamis.
- Efek nonaktif pada perangkat touch dan saat prefers-reduced-motion aktif.
- Tidak ada perubahan data, rumus, filter, navigasi, atau backend.

### File
- index.html — wrapper tabel UPT, pemuatan script UI effects, cache-buster CSS.
- css/style.css — sticky header dan styling animasi.
- js/ui-effects.js — logika tilt dan reveal.

Detail dan guardrail: docs/AI_HANDOFF.md §3.10.

---

# Changelog

Riwayat perubahan penting beserta **alasannya**. Bagian "kenapa" sama
pentingnya dengan "apa" — banyak keputusan di repo ini tampak aneh kalau
konteksnya hilang.

Urutan dari terbaru ke terlama.

---

## 2026-12 — Sales Intelligence Center: optimasi grafik MTD untuk mobile (pendekatan A)

### Kenapa
Grafik Sales MTD vs Target terlalu padat pada layar HP: label banyak toko dan angka Achievement saling bertumpuk. Pemilik memilih **pendekatan A**: pertahankan grafik campuran yang sudah ada, sediakan ruang horizontal untuk semua toko, dan jangan mengubah tampilan desktop.

### Apa yang berubah
- `index.html`: canvas grafik dibungkus `#salesChartScroll` dan `#salesChartCanvasWrap`.
- `css/style.css`: wrapper overflow horizontal hanya aktif pada mobile ketika kelas `.sales-chart-scroll-active` dipasang; tinggi grafik tetap 24rem.
- `js/sales-dashboard.js`: `configureSalesChartViewport_` mengatur lebar kanvas mobile menjadi minimal 640px atau 92px per toko. Dipakai oleh jalur Official IT dan Submission pada mode MTD. Mode Trend mengembalikan lebar ke 100% dan menonaktifkan scroll.
- Label Achievement yang digambar di atas titik garis disembunyikan pada mobile agar tidak bertumpuk; dataset dan tooltip tetap tersedia. Label persentase desktop dipertahankan.
- Koreksi breakpoint plugin menggunakan lebar viewport (767px), bukan lebar kanvas, karena kanvas mobile memang sengaja diperlebar.

### Batas perubahan / keputusan yang dikunci
Desktop, jenis grafik, dataset, urutan toko, rumus, filter, KPI, tabel, dan backend tidak menjadi target perubahan. Jangan mengganti pendekatan A dengan horizontal bar, pemilih metrik, atau desain lain tanpa persetujuan pemilik. Detail teknis dan instruksi AI lanjutan ada di `docs/AI_HANDOFF.md` §3.9.

### File & commit
- `index.html`: `a695016531ceafcb9f66c242f25700acd7328739`
- `css/style.css`: `169c9733e469a6d965a97a040c7ffcae9af82b9b`
- `js/sales-dashboard.js`: `887a4dcdc65973079d23af58510f12a990ca8726` dan koreksi breakpoint `72939eef1c508a28fbe73f75ca252129d27ea917`

### Verifikasi
Kode sudah diperiksa kembali setelah integrasi. Pengujian browser nyata pada beberapa ukuran HP/desktop tetap perlu dilakukan. Jangan menyatakan seluruh skenario visual sudah lulus sebelum tes tersebut dilakukan.

---


## 2026-12 — Layout Toko: layout bergaya skill (rak bertipe, dinding, garis, cek tabel)

### Kenapa
Pemilik: deteksi layout "masih sangat kurang proper"; minta cara dan tahapan skill `layout-rak-excel` diterapkan di JS agar
hasilnya sama dengan skill. Skill itu alur manual-AI (lihat gambar -> kenali simbol -> ukur -> spec -> build -> cek tabel).

### Apa yang berubah
- **Baru:** `js/layout-spec.js` — port skill: `buildLayout` (= `build_html.py`, identik pada spec acuan skill), `stairLines`
  (= `tangga.py`), `checkTable` (= `cek_tabel.py`), pengenalan rak otomatis (`calibrate`, `classifyCells`, `layoutFromImage`),
  gambar SVG gaya template skill.
- **`js/denah-converter.js`:** alur 3 langkah (Area -> Bersihkan garis -> Susun layout); preset normal/tipis/tebal dihapus;
  alat Pulihkan / Hapus garis / Teks + Urungkan (`makeCleanModel`); OCR label UTILITY/CCTV ROOM (Tesseract.js malas);
  langkah 3 = layout + cek tabel + alat Hapus/Ukuran/Jenis/Tambah.
- **`backend/maintenance-backend.gs`:** kolom `size`, `kind` pada `DENAH`; sheet `DENAH_LAYOUT` (JSON dipecah per baris);
  `saveDenah` menerima `layout` dan `shapes[].size/kind` (divalidasi); `addShape` membawa ukuran/jenis; pergeseran kanvas pada
  impor ulang dicari dengan suara terbanyak. `overview.denah[].layout` dibawa langsung.
- **`js/maintenance.js`:** denah memakai layout (dinding, garis, tangga, label) dengan warna status portal; kompatibel mundur.
- **`index.html`:** tag `layout-spec.js`, versi script, legenda.

### Hasil terukur (XLWU)
Semua gondola 4ft/3ft dan End stop cocok persis dengan tabel di gambar di kedua lantai; rak dinding L1 14/15, L2 44/51
(dinding miring tidak terdeteksi). Backend 40+ uji, paritas skill 2/2, E2E Chromium 22 pemeriksaan dengan OCR sungguhan.

### Catatan
Backend wajib di-deploy ulang (versi baru). Alamat tetap diisi klik manual (bukan pola ular skill).

---

## 2026-12 — Denah v2 selesai: pembersihan garis, alat koreksi, gambar garis tersimpan di backend

> Pendekatan PNG garis di entri ini sudah digantikan oleh layout bergaya skill (entri di atas).

### Kenapa
`HANDOVER_DENAH_V2.md`: tampilan denah harus bersih (tanpa angka/keterangan) tetapi **semua garis tanpa angka dipertahankan**;
pengguna bisa memulihkan garis yang salah hapus dengan layout asli sebagai pembanding; label UTILITY dan CCTV ROOM wajib utuh;
tiap kotak besar pada lembar = 1 lantai.

### Apa yang berubah
- `js/denah-converter.js`: `detectFloors` (lantai otomatis), `analyzeFloor` (teks + garis berangka + tick; port dari prototipe OpenCV),
  `findProtectedRects` (OCR Tesseract.js, malas, dengan peringatan bila gagal), alat `restoreAt` / `deleteAt` / `toggleTextAt` / `undoClean`,
  UI 3 langkah (area -> bersihkan garis -> kotak rak). Preset sensitivitas normal/tipis/tebal tidak lagi ada di UI.
  Warna "teks terhapus" memakai `slate` (bukan `sky`) agar sesuai palet.
- `backend/maintenance-backend.gs`: sheet `DENAH_LINES`; `saveDenah` menerima `linesPng` (validasi: data URL PNG asli, maks. 400 KB; klien tanpa
  `linesPng` menghapus gambar lama lantai itu); GET `denahLines`; `overview.denah[].hasLines`; pewarisan alamat menormalkan pergeseran origin
  (pergeseran hanya dipakai bila meloloskan >= 60% alamat lama). **Perlu deploy ulang Apps Script.**
- `js/maintenance.js`: mengirim `linesPng`, memuat gambar garis malas + cache per versi (`updatedAt`), menggambarnya di bawah kotak; kotak transparan
  (isi tipis; hijau bila selesai; border gelap bila dipilih). Denah lama tanpa gambar tampil seperti sebelumnya.
- `index.html`: hanya nomor versi script.

### Hasil uji (XLWU, Chromium + Node + Apps Script tiruan)
Paritas JS vs prototipe Python IoU 0.993/0.998; label terlindungi selisih piksel 0; 22 pemeriksaan alat koreksi (undo mengembalikan persis);
20 pemeriksaan backend (pecah/gabung PNG, validasi, guest, pergeseran origin, kotak berbeda tidak mewarisi alamat); uji terpadu portal +
konverter + backend: impor XLWU -> 331 kotak di 2 lantai, gambar garis tampil, muat ulang mengambil gambar dari backend, alamat tampil, nol error JS.

### Batas yang diketahui
Angka miring yang kecil dan rapat serta potongan garis dimensi luar yang panjang kadang tersisa (alat Hapus garis/Teks mengatasinya). OCR butuh
internet saat pertama dipakai. Diuji pada satu denah (XLWU); denah toko lain perlu dicoba.

---

## 2026-12 — Denah v2, sub-tahap 3a: deteksi lantai otomatis (`detectFloors`)

### Kenapa
Handover `HANDOVER_DENAH_V2.md` §3.4: lembar denah berisi beberapa "kotak besar" (satu per lantai); pengguna tidak
boleh lagi menarik area manual satu per satu. Ini baru **sub-tahap 3a** dari 8 tahap (lihat checklist di handover).

### Apa yang berubah
- `js/denah-converter.js`: fungsi murni baru `detectFloors(gray, W, H)` (diekspor untuk Node). Langkah konverter 1 kini
  **mengisi area lantai otomatis** (urut kiri->kanan, atas->bawah; nama "1","2",..) dan menampilkan catatan; pengguna
  tetap bisa menghapus/mengganti nama/menarik area baru.
- `index.html`: hanya `?v` script `denah-converter.js` dinaikkan.

### Keputusan penting (menyimpang dari §3.4 handover, dengan alasan)
Rencana awal: komponen terhubung dari **semua** piksel gelap. Pada `Layout_XLWU.pdf` ini menyatukan Lantai 1 dan 2
menjadi satu kotak, karena label "NEW HEBEL WALL"/garis dimensi di celah di antara keduanya saling menyentuh.
Sekarang yang dihitung hanya **garis lurus H/V panjang (>= 40 px pada render 2400 px)**; teks dan angka tidak ikut,
sehingga lantai terpisah. Kotak >= 90% lebar/tinggi halaman (bingkai + kop) dibuang; kandidat < 35% luas yang terbesar
(tabel, legenda, NOTE MARKS) dibuang.

### Hasil uji (XLWU, render 2400x1855)
2 area: (284,182,682x936) dan (1050,180,1010x914) piksel halaman, urut kiri->kanan; "UTILITY" dan "CCTV ROOM" berada di
dalam area Lantai 1; tabel/legenda/kop di luar. Waktu 150 ms. Chromium: modal konverter menampilkan lantai "1","2" + catatan; tanpa error JS.

### Tahap 2 + 3b (sesi ke-4): pembersihan garis & label terlindungi (fungsi murni, BELUM dipasang ke UI)
`js/denah-converter.js`: `analyzeFloor`, `findProtectedRects`... lihat HANDOVER §0.2. Ditambahkan tanpa mengubah alur UI yang ada; konverter v1 diuji ulang di Chromium (2 lantai otomatis, tanpa error JS). Paritas vs prototipe Python: IoU 0.993 / 0.998; OCR melindungi tepat "UTILITY…sqft" dan "CCTV ROOM".

### Prototipe (tidak masuk repo)
Tahap 1 handover (pembersihan garis berangka, Python/OpenCV) selesai & tervalidasi pada kedua lantai XLWU; hasil + parameter di `HANDOVER_DENAH_V2.md` §0.1.

### Belum dikerjakan
Tahap 2-8 handover (OCR label terlindungi, pembersihan garis berangka, alat Pulihkan, backend `DENAH_LINES`, dst.).

---

## 2026-12 — Layout Toko: denah interaktif (konversi PDF di browser, klik kotak = alamat rak)

### Kenapa
Upload PDF denah XLWU menghasilkan "0 alamat rak terbaca". Penyebabnya bukan regex: PDF itu hanya berisi 3 gambar
raster (tanpa teks, tanpa vektor), jadi alamat rak memang tidak ada untuk dibaca. Pemilik meminta PDF diubah menjadi
denah interaktif yang bersih (hanya denah utama, tanpa ukuran/keterangan) dan alamat diisi dengan klik 1x pada kotak,
seperti contoh `denah_rak_fs_ruko_brebes_mall`.

### Apa yang berubah
- **Baru:** `js/denah-converter.js` (konverter di browser: PDF.js lazy, pilih area per lantai, deteksi kotak dari gambar,
  editor hapus/tambah, simpan).
- **`backend/maintenance-backend.gs`:** sheet `DENAH` + `DENAH_FLOORS`; aksi `saveDenah`, `assignAddress`, `addShape`,
  `deleteShape`, `createStore`, `archiveDenah`; overview kini membawa `denah`. `uploadDenah` (OCR) dibiarkan tetapi tidak dipakai UI.
- **`js/maintenance.js`:** tampilan Denah/Daftar, tab lantai, zoom, klik kotak -> isi alamat (Enter berantai + saran
  alamat berikutnya), mode Atur kotak, kotak diredupkan oleh filter/pencarian, warna hijau = selesai. Alur upload lama diganti konverter.
- **`index.html`:** panel Impor denah (PDF/PNG/JPG), toggle Denah/Daftar, legenda "Belum beralamat", tag script baru.
- **Docs:** `MAINTENANCE_DASHBOARD.md` ditulis ulang sesuai backend sebenarnya (folder induk + Master) + bagian denah; `AI_HANDOFF.md` §3.8.

### Catatan
Deteksi berbasis garis/komponen (setara prototipe OpenCV), bukan OCR. Hasil perlu diperiksa manual sebelum disimpan.
Backend wajib di-deploy ulang agar aksi baru dikenali.

---

## 2026-12 — Menu baru: Layout Toko (Maintenance Progress Dashboard)

### Kenapa
Butuh pemantauan progress maintenance rak per toko: berapa rak selesai, di lantai mana yang tertinggal,
dan siapa PIC/verificator-nya.

### Apa yang berubah
- **Baru:** `js/maintenance.js`, `backend/maintenance-backend.gs`, `docs/MAINTENANCE_DASHBOARD.md`.
- **`index.html`:** tombol sidebar `menu-maintenance`, `<main id="section-maintenance">`, tag `<script>` `maintenance.js`.
- **`js/app.js`:** `'maintenance'` ditambahkan ke daftar section/tombol `switchView`, cabang `else if` baru,
  dan `menu-maintenance` disembunyikan untuk role guest.
- **`README.md` / `docs/ARCHITECTURE.md`:** daftar dokumen, struktur, dan peta modul.

### Toko terdeteksi otomatis
Awalnya toko didaftarkan manual (nama + ID spreadsheet di kode). Diganti: semua spreadsheet di folder
`MAINT_DB_FOLDER_ID` otomatis menjadi database toko (nama file `KODE - Nama`), sheet dibuat otomatis.
Alasannya: 26 toko + toko baru tidak boleh butuh edit kode dan deploy ulang.

### Catatan
Status rak selalu dihitung backend dari data tersimpan; frontend hanya menjumlahkan. Backend dipasang
sebagai Apps Script terpisah. Detail aturan, skema sheet, dan langkah pasang: `docs/MAINTENANCE_DASHBOARD.md`.

---

## 2026-12 — Upload PDF: baca langsung via pdf.js + perbaikan hasil audit

### Kenapa
Beberapa toko (mis. XBDS, XJLB, XSRG, XDLU, XKLN, XCLM) sering tidak masuk dari PDF bulanan.
Penyebabnya bukan regex: PDF TrxSales menyimpan tiap sel sebagai objek teks terpisah dalam urutan
acak (dan 8 toko punya array teks rusak), sehingga konversi PDF -> teks Google Docs tidak andal.

### Apa yang berubah
- **`js/sales-dashboard.js`:** blok baru 8c — PDF dibaca langsung di browser dengan pdf.js berbasis
  koordinat sel, diaudit (nomor urut 1..N, 12 sel/baris), dikirim per 1.500 baris ke action baru
  `UPLOAD_ROWS_OFFICIAL`, direkonsiliasi. `uploadPdfPayload_` kini membungkus `postOfficialPayload_`
  (perilaku sama). `submitOfficialPdf`: jalur lama (pecah PDF + Google Docs) menjadi cadangan otomatis;
  ringkasan akhir menampilkan hasil audit; modal tidak menutup otomatis bila ada `⚠️`.
- **`backend/Code.gs`:** action `UPLOAD_ROWS_OFFICIAL`; pipa tulis dipisah menjadi `writeExtractedRows_`
  (dipakai kedua jalur); hasil membawa `receivedRows`/`repeatedKeyCount`/`mode`.
- **`index.html`:** hanya versi cache `sales-dashboard.js` (`?v20261206`).

### Bug lama yang ikut diperbaiki (hasil audit `Code.gs`)
- `rowsDataEqual_` ikut membandingkan kolom O dst (BM/ABM/Achievement milik sheet) -> setiap upload ulang
  menganggap SEMUA baris "berubah" dan menulis ulang satu per satu (lambat, rawan timeout 6 menit).
  Sekarang hanya kolom A..N.
- Update baris kini per blok berurutan (`writeUpdatesCoalesced_`), bukan satu `setValues` per baris.
- `ensureSheetCapacity_`: sheet (dan `UPLOAD_LOG`) otomatis ditambah baris/kolom sebelum menulis;
  sebelumnya `setValues` melewati batas sheet bisa gagal "out of bounds".
- Peringatan `⚠️` di dashboard sebelumnya hilang dalam 2,2 detik karena modal menutup otomatis.

### Catatan
Jalur lama TIDAK dihapus. `dateKey_` memakai zona waktu `Asia/Jakarta`: pastikan zona waktu proyek
Apps Script dan spreadsheet sama-sama Asia/Jakarta.

---

## 2026-11 — Tahap 2: Beranda "Hari ini" + navigasi bawah untuk HP

### Kenapa
Menu pertama sebelumnya File Manager, jadi tidak ada tempat untuk melihat kondisi hari ini sekilas
(sales, UPT, tugas). Di HP, pindah halaman harus membuka sidebar dulu setiap kali.

### Apa yang berubah
- **`js/home.js` (BARU):** halaman Beranda dengan tiga kartu —
  **Sales MTD** (total, target, % ach, jumlah toko ≥ 100% dari tab Store Submission bulan berjalan),
  **UPT** (rata-rata UPT staff bulan berjalan + staff tertinggi),
  **Tugas Hari Ini** (BM/ABM: tugas milik sendiri yang hari ini/terlambat dan belum selesai; admin: ringkasan tim; staff: kartu disembunyikan),
  Tiap kartu gagal sendiri-sendiri dengan tombol "Coba lagi".
  Data Sales/UPT di-cache 3 menit; tombol "Muat ulang" memaksa ambil ulang.
- **`index.html`:** menu "Beranda" paling atas di sidebar, `<main id="section-home">`, `<nav id="bottomNav">`
  (Beranda · Sales · UPT · Tugas · Menu), tag `<script src="js/home.js">`. Versi `?v` app.js, monitoring.js, style.css dinaikkan.
- **`js/app.js`:** `'home'` ditambahkan ke `switchView`; login & reload sekarang default ke Beranda (guest tetap ke F003);
  `menu-home` disembunyikan untuk guest; fungsi baru `closeSidebarMobile()`.
- **`js/monitoring.js`:** satu baris hook (`renderHomeTasksCard`) setelah polling 5 detik, supaya kartu tugas ikut segar.
- **`css/style.css`:** aturan navigasi bawah (hanya < 768px, memberi ruang di bawah konten, memperhitungkan safe-area).

### Perubahan perilaku pada kode lama (disengaja)
- **Sidebar di HP:** `switchView` dulu memakai `toggleSidebarMobile()`, sehingga sidebar justru *terbuka sendiri* saat halaman
  pertama dimuat di HP dan salah buka/tutup lewat navigasi bawah. Sekarang `closeSidebarMobile()` (hanya menutup).
- **View yang tidak ada** (`?view=salah`, atau sisa `sessionStorage`) dulu menghasilkan halaman kosong (patch di index.html
  menyembunyikan semua section); sekarang jatuh ke Beranda. Cabang `itemize`/`fast-moving` di `switchView` mencari elemen yang
  tidak ada di HTML dan melempar error bila dipanggil; diberi `?.` supaya aman.

### Dikeluarkan atas permintaan pemilik
- Kartu **Pengumuman** tidak dibuat (belum diperlukan). Kalau nanti dibutuhkan, perlu satu sumber data baru (mis. tab Google Sheet).
- **Username `guest` dihapus** dari `userDatabase` di `app.js`, jadi tidak ada lagi cara login sebagai guest. Kode penanganan role
  guest (`applyGuestRestrictions`, cabang `'guest'` di `switchView`, `home.js`) sengaja dibiarkan; sekarang tidak terjangkau dan
  tidak berbahaya.
- Sistem tema 3 pilihan (cobalt / laut / anggur) dibiarkan apa adanya, termasuk pemilih tema di bawah sidebar.

### Catatan
- `parseDashboardCSV` mengisi global `dashboardMonthColumns`; Beranda menyimpan & memulihkan nilainya agar halaman Performa UPT tidak terganggu.
- Navigasi bawah disembunyikan di halaman AI SOP (kolom chat butuh tinggi penuh) dan untuk guest.
- Diuji lewat simulasi browser (jsdom) dengan data contoh untuk role admin/BM/ABM/staff/guest, semua view, mobile, kegagalan sumber data,
  dan reload sesi — **belum** diuji di browser sungguhan (tampilan visual perlu dilihat langsung).

---

## 2026-11 — Tampilan tahap 1 (revisi): palet logo diganti sistem tema 3 pilihan

### Kenapa
Palet cokelat/oranye dari logo (entri di bawah) ditolak pemilik: tidak perlu terpaku pada warna
Midnorth, dan arahnya diminta lebih kreatif. Karena tidak jelas warna mana yang akan disukai,
warna dijadikan **tema yang bisa dipilih** alih-alih menebak satu palet lagi.

### Apa yang berubah
- `css/theme.css`: warna sekarang berupa variabel CSS per tema (`--n-*` netral, `--a-*` aksen,
  `--s-*` sekunder, `--hl-rgb` sorot, `--page` latar). Tiga tema: **cobalt** (default; netral
  hangat + biru kobalt + kuning sorot), **laut** (biru-abu + teal samudra + koral), **anggur**
  (mauve + magenta-plum + emas).
- `tailwind.config` di `index.html` kini membaca variabel itu (`rgb(var(--a-500) / <alpha-value>)`),
  jadi kelas lama (`bg-slate-900`, `text-amber-600`, …) tetap ada dan otomatis mengikuti tema.
- `<html data-theme>` dipasang sebelum render (tanpa kedip) dan disimpan di localStorage
  `portalTheme`. Pemilih tiga titik ada di bawah sidebar; mengganti tema memuat ulang halaman
  supaya chart ikut berwarna baru. **Pemilih ini alat uji** — hapus markup `.theme-picker` dan
  aturan CSS-nya kalau tema sudah dipilih (sisakan satu tema di `:root`).
- `sales-dashboard.js`: warna chart dibaca lewat `themeRgb_('--a-500', alpha)` (bukan hex tetap);
  titik level, badge ranking, dan tombol F003 memakai `var(--…)`.
- Skala tiap warna dibuat otomatis dari satu warna dasar (500) dengan mencampur putih/hitam;
  kontras teks sudah diperiksa ≥ 4,5:1 untuk aksen/sekunder/netral di ketiga tema.

### Tidak berubah
Sudut 8/6px, bayangan tipis, tanpa gradien & emoji, hijau neon AI SOP, warna status
(hijau/merah), serta semua logika data.

---

## 2026-11 — Tampilan tahap 1 (DIGANTIKAN oleh entri di atas untuk soal warna): palet logo, satu skala sudut/bayangan, tanpa gradien & emoji

### Kenapa
Tampilan terasa seperti "template" karena warna bawaan Tailwind (slate dingin + amber + hijau)
tidak berasal dari identitas Midnorth, sudut sangat bulat (`rounded-2xl/3xl` ±76 kali), bayangan
tebal (`shadow-` ±97 kali), gradien (18 kali), dan emoji sebagai penanda level. Fitur dan menu
tidak diubah; ini murni lapisan visual.

### Apa yang berubah
- **`css/theme.css` (BARU)** menggantikan blok inline `<style id="professional-visual-refresh">`
  di `index.html`. Berisi token (`:root`) dan aturan tampilan. Warna logo: cokelat `#6F4A2A`,
  oranye `#D4692B`, kuning `#EFAE38`.
- **`tailwind.config` (di `index.html`, tepat setelah CDN Tailwind)** memetakan ulang skala:
  `slate` = netral hangat, `amber`/`orange` = oranye logo, `indigo`/`blue`/`cyan`/`violet` =
  cokelat logo. Kelas lama (`bg-slate-900`, `text-amber-600`, dst.) TIDAK dihapus dari kode —
  hanya warnanya yang berubah. Config yang sama menetapkan sudut (kartu 8px, kontrol 6px),
  bayangan tipis (`shadow-sm` = none), dan `tracking-wider/widest` lebih rapat.
- **Gradien → warna solid:** hero Sales & Monitoring, kartu ringkasan & bar progres di
  `monitoring.js`, podium di `dashboard.js`, tombol "Live Drive" di `ai-sop.js`.
  (Gradien skeleton loading di `style.css` sengaja dipertahankan; itu animasi, bukan hiasan.)
- **Emoji level → penanda warna:** `getAchievementLevel_()` kini mengembalikan `icon` berupa
  HTML `<span class="level-dot">`, bukan emoji. Ranking BM/ABM memakai angka. Skala level
  dibedakan lewat intensitas oranye → cokelat solid untuk Level 4.
- **Warna chart** di `sales-dashboard.js` (cyan/ungu/indigo) diganti oranye/cokelat logo.
- **Angka rata (`tabular-nums`)** pada tabel & KPI; **kode toko monospace** hanya di tabel
  achievement `sales-dashboard.js` (baris `storeCode`). Tempat lain belum.
- `css/style.css`: warna latar & skeleton disamakan dengan palet; `hover-lift` -4px → -2px.

### Sengaja TIDAK diubah
- Hijau neon `#39FF14` + animasi bounce di menu AI SOP (sudah ditandai "intentionally preserve"
  oleh pemilik). Aturannya dipindah apa adanya ke `theme.css`.
- Hijau (sukses) dan merah/rose (gagal/telat) — itu warna status, bukan dekorasi.
- Logika data, GID, backend, dan urutan menu.

### Catatan verifikasi
Perubahan sudah lolos `node --check`, tetapi **belum dilihat di browser** (tidak ada akses
jaringan saat dikerjakan; Tailwind CDN dibutuhkan untuk merender). Cek manual: Sales Monitoring,
UPT (podium), Monitoring Tugas, AI SOP, dan modal login.

---

## 2026-11 — AI SOP: error "high demand" dari Gemini ditangani dengan retry & fallback model

### Bug: AI SOP selalu menampilkan "This model is currently experiencing high demand"

**Apa terjadi:** Hampir setiap pertanyaan di menu AI SOP berakhir dengan pesan
error mentah dari Gemini API.

**Akar masalah:** Pesan itu adalah HTTP 503 dari Gemini: kapasitas model sedang
penuh (sementara, di sisi Google). Yang membuatnya terasa "selalu error":
1. Frontend dan backend sama-sama menyerah di percobaan pertama, tanpa retry.
2. Backend (Apps Script) hanya memakai satu model dan mengembalikan error Gemini
   sebagai teks jawaban, sehingga retry di frontend tidak pernah terpicu.

**Perbaikan:**
- `js/ai-sop.js`: retry otomatis (maks. 4 percobaan, jeda 2s/4s/8s + jitter) khusus
  error sementara; error permanen (mis. API key salah) tidak diulang. Ada status
  "mencoba lagi (n/4)", timeout 60 detik, tombol **Coba Lagi** tanpa mengetik
  ulang, pesan error berbahasa Indonesia, dan kirim ganda dicegah.
- `js/ai-sop.js`: jawaban AI sekarang di-escape sebelum diformat (sebelumnya masuk
  `innerHTML` mentah); riwayat percakapan hanya menyimpan pertanyaan yang berhasil;
  `innerHTML +=` diganti `insertAdjacentHTML` (tidak membangun ulang seluruh chat).
- `backend/ai-sop-backend.gs` (BARU, pengganti utuh script Apps Script AI SOP):
  - Akar masalah sebenarnya: `callGemini_` lama mengembalikan error Gemini sebagai
    TEKS JAWABAN ("Error dari Gemini API: ..."), sehingga frontend mengira itu
    jawaban normal dan retry tidak pernah terpicu. Sekarang error dilempar dan
    dikirim sebagai `{error, exhausted}`.
  - Retry + exponential backoff, lalu pindah ke model cadangan (urutan bisa diubah
    lewat Script property `GEMINI_MODEL_CHAIN` tanpa deploy ulang kode).
  - Daftar file Drive di-cache 5 menit; cache upload Gemini per file (satu properti
    per file, bukan satu manifest ~9KB); anggaran waktu upload; tunggu status ACTIVE;
    deteksi URI file kedaluwarsa lalu ulang otomatis; LockService anti-upload ganda;
    API key lewat header; system_instruction + riwayat sebagai giliran asli;
    `warmUpLibrary()` / `installWarmupTrigger()` untuk menyiapkan file di latar belakang.
  - **Harus ditempel menggantikan seluruh isi Code.gs AI SOP lalu deploy ulang.**

**Jangan dibalik:** retry di frontend dan di backend sengaja sama-sama ada, dengan
anggaran waktu backend (45 dtk) < timeout frontend (90 dtk). Kalau backend dibuat
lebih lama dari frontend, browser akan menyerah duluan padahal backend masih bekerja.

---

## 2026-09 — Perbaikan lanjutan: kolom bulan tak berlabel & slicer sampai akhir tahun

### Bug: "Agustus hilang" dari slicer UPT

**Apa terjadi:** Setelah perubahan deteksi header di atas, kolom Agustus
hilang total dari dropdown padahal datanya masih ada di sheet.

**Akar masalah:** Deteksi sebelumnya hanya punya SATU jalur fallback: kalau
**seluruh** header gagal dikenali (`dashboardMonthColumns.length === 0`),
baru dipakai asumsi lama (kolom F=Juli, G=Agustus). Tapi kasus nyatanya
**sebagian** — kolom September baru diberi label teks yang jelas
("September 2026"), sedangkan kolom Juli/Agustus lama headernya generik
(mis. cuma "UPT") dari sebelum fitur deteksi otomatis ada. Karena minimal
satu kolom (September) berhasil dikenali, fallback total tidak pernah aktif,
dan kolom yang gagal dikenali (Juli, Agustus) dibuang begitu saja alih-alih
di-fallback.

**Perbaikan:** kolom yang headernya tidak dikenali sekarang TIDAK dibuang.
Bulannya ditebak dari **posisi relatif** terhadap kolom lain yang berhasil
dikenali (asumsi: satu kolom = satu bulan berurutan, sesuai cara kolom-kolom
ini memang ditambah dari waktu ke waktu). Asumsi lama (kolom pertama = Juli
tahun berjalan) sekarang jadi fallback TERAKHIR, hanya dipakai kalau
benar-benar tidak ada satu pun kolom yang teksnya dikenali.

### Slicer UPT diperluas sampai akhir tahun berjalan

**Apa:** `populateDashboardMonthSlicer_()` sekarang menggabungkan kolom nyata
dari sheet dengan sisa bulan tahun berjalan (dari bulan ini sampai Desember)
yang belum punya kolom — supaya bulan mendatang sudah bisa dipilih di slicer
sebelum kolomnya benar-benar dibuat di sheet. Default tetap selalu bulan
berjalan.

**Kenapa:** Permintaan eksplisit — supaya slicer tidak perlu terus disentuh
tiap kali kolom bulan baru ditambahkan; bulan itu sudah "siap" duluan di
dropdown (datanya 0 sampai kolomnya benar-benar ada).

**Efek samping yang disengaja:** `getSelectedUptValue()` tidak lagi jatuh ke
"bulan terbaru yang tersedia" saat bulan yang dipilih belum punya data —
sekarang menampilkan 0 apa adanya. Ini konsisten dengan slicer yang sekarang
sengaja menampilkan bulan-bulan yang belum ada datanya; diam-diam mengganti
ke bulan lain akan menyesatkan (user pilih "Desember", tapi yang tampil
angka November).

---

## 2026-09 — Slicer bulan otomatis (Dashboard UPT & Sales)

### Dashboard UPT — kolom bulan ditemukan otomatis dari header sheet

**Apa:** `parseDashboardCSV()` sekarang membaca **baris header** sheet Summary
untuk menemukan kolom bulan (index 5 ke kanan) lewat `detectMonthFromHeader_()`.
Tiap baris data menyimpan `uptByMonth` (map key bulan → nilai), bukan lagi
`uptJuly`/`uptAugust`. Dropdown diisi oleh `populateDashboardMonthSlicer_()`
dan default-nya `getDefaultDashboardMonthKey_()` = bulan berjalan.

**Kenapa:** Parser lama hardcode kolom F (Juli) dan G (Agustus). Begitu kolom
September ditambahkan di sheet, dashboard tetap menampilkan Agustus sampai ada
yang mengedit kode. Sekarang menambah kolom bulan baru di sheet sudah cukup.

**Detail:** `detectMonthFromHeader_()` menerima berbagai ejaan — Indonesia &
Inggris, lengkap maupun singkatan ("UPT Agustus", "September 2026", "Sep-26",
"OKT 2026", "2026-11"). Tahun diambil dari header kalau ada; kalau tidak,
diasumsikan tahun berjalan, dengan koreksi mundur setahun bila hasilnya jatuh
lebih dari 6 bulan di masa depan (kasus header "Desember" dibaca pada Januari).
Kalau header sama sekali tidak mengandung nama bulan, ada fallback ke perilaku
lama (kolom F/G) supaya dashboard tidak kosong total.

Opsi bulan di `index.html` dihapus dan diganti placeholder — daftar bulan tidak
lagi ditulis di dua tempat.

### Sales — dropdown bulan bersumber dari `SHEET_GIDS`

**Apa:** `populateSalesMonthSlicer_()` membangun dropdown dari `SHEET_GIDS`.
`setDefaultBulanSlicer_()` kini jatuh ke bulan **terbaru yang tersedia** kalau
bulan berjalan belum terdaftar, disertai catatan di UI dan peringatan console.
Fallback GID `'1766415704'` (Agustus 2026) yang di-hardcode diganti
`resolveMonthGid_()`.

**Kenapa:** Daftar bulan sebelumnya ditulis dua kali (HTML + `SHEET_GIDS`) dan
bisa tidak sinkron. Lebih penting: opsi HTML berhenti di Oktober 2026 dengan
Agustus 2026 sebagai `selected`. Mulai November 2026, `setDefaultBulanSlicer_()`
tidak menemukan opsi bulan berjalan dan **diam-diam kembali ke Agustus 2026** —
makin lama makin menyesatkan. Sekarang gagalnya terlihat, bukan senyap.

**Catatan:** GID sheet tidak bisa ditebak otomatis (Google yang menentukannya
saat tab baru dibuat), jadi menambah bulan baru tetap perlu satu baris di
`SHEET_GIDS`. Yang berubah: kalau lupa, sistem memberi tahu alih-alih
menampilkan bulan lama tanpa penjelasan.

Kedua slicer menandai pilihan manual user (`dataset.userPicked`) supaya
refresh data tidak menarik pilihan balik ke bulan berjalan.

---

## 2026-09 — Batas kolom N, multi-file upload, dokumentasi

### Batas kolom output (maks. kolom N)

**Apa:** Konstanta `MAX_OUTPUT_COLUMNS = 14` + fungsi `truncateToMaxColumns_()`.
Data yang ditulis ke `OFFICIAL_IT_REPORT` tidak pernah melewati kolom N; yang
seharusnya jatuh di kolom O dst dibuang.

**Kenapa:** Sebelumnya lebar output dinamis mengikuti jumlah token yang
ditemukan di baris PDF. Baris dengan token lebih banyak dari biasanya bisa
meluber ke kolom O+ dan merusak struktur sheet.

**Detail implementasi:** Dipasang di dua jalur tulis — `buildOutputRow_()`
untuk baris baru, dan pembatasan `writeWidth` untuk baris update. Khusus
update, `writeWidth` sekarang `Math.min(Math.max(existingWidth, newWidth),
MAX_OUTPUT_COLUMNS)` — bukan lagi mengikuti yang lebih lebar. Ini disengaja:
baris lama peninggalan versi sebelum batas ini ada (yang mungkin lebih lebar
dari 14 kolom) akan ikut dikosongkan kolom O+-nya saat ter-update.

### Upload multi-file

**Apa:** Input file dapat atribut `multiple`. `submitOfficialPdf()` sekarang
melakukan loop atas semua file terpilih.

**Kenapa:** Sebelumnya hanya `input.files[0]` yang diproses — user harus
mengulang proses upload satu per satu untuk tiap bulan.

**Detail implementasi:**
- File diproses **berurutan, bukan paralel** — mencegah tabrakan
  `LockService` di backend dan menghindari batas eksekusi Apps Script.
- Payload menambah `fileIndex` / `totalFiles`, dicatat di kolom "Berkas ke-"
  pada `UPLOAD_LOG`.
- Progress bar dibagi rata antar file (`base` + `span`), label `[File 2/3]`.
- `foundCodesUnion` sekarang menggabungkan semua file **dan** semua chunk
  sebelum menghitung toko yang hilang — supaya sesi multi-bulan tidak salah
  melaporkan toko sebagai hilang.
- Pesan akhir menampilkan ringkasan per file.

### Dokumentasi

Folder `docs/` dibuat berisi arsitektur, dokumentasi mendalam fitur upload
PDF, panduan troubleshooting, changelog ini, dan AI handoff. `Code.gs`
dipindahkan ke `backend/Code.gs` agar ikut terversi bersama repo — sebelumnya
hanya hidup di editor Apps Script.

---

## Sebelumnya — Update-jika-berbeda

**Apa:** Kalau kombinasi Store Code + Tanggal sudah ada di sheet, isi barisnya
sekarang **dibandingkan** dulu. Identik → dilewati (duplikat). Berbeda →
baris lama ditimpa di tempat (update), bukan ditambahkan sebagai baris baru.

**Kenapa:** Sebelumnya kunci yang sudah ada **selalu** dilewati, tanpa peduli
nilainya berubah atau tidak. Akibatnya koreksi data di PDF yang diunggah ulang
tidak pernah masuk.

**Detail implementasi:** `buildExistingKeySet_` (Set) diganti
`buildExistingKeyMap_` (Map) yang juga menyimpan `rowIndex` dan isi baris.
Perbandingan lewat `valuesEqual_` sengaja toleran terhadap perbedaan tipe yang
nilainya sama (Date vs Date beda instance, angka vs string angka, `""` vs
`null`) — tanpa ini setiap upload ulang akan salah terdeteksi sebagai
"berubah". `pendingByKey` memastikan kunci yang muncul berkali-kali dalam satu
PDF diputuskan dari kemunculan terakhir saja.

---

## Sebelumnya — Dukungan PDF besar (laporan bulanan)

**Apa:** Pemecahan PDF otomatis di browser pakai `pdf-lib`
(`splitPdfIntoChunks_`, maks. 150 halaman/bagian), plus penjaga di backend
(`estimatePdfPageCount_` + `MAX_PAGES_PER_UPLOAD = 160`).

**Kenapa:** Google Docs — yang dipakai di balik `convert:true` untuk membaca
teks PDF — punya batas keras ~1 juta karakter per dokumen. PDF harian (±50
halaman) aman, tapi PDF bulanan (diukur: 1.503 halaman = **7,7 juta
karakter**) jauh melebihinya. Yang berbahaya, konversi tidak error — teksnya
cuma terpotong diam-diam, jadi data seolah hilang tanpa pesan apa pun.

**Kenapa dipecah di frontend, bukan backend:** Backend tidak bisa memecah PDF
tanpa menerima file utuhnya dulu — dan file utuh itu sendiri sudah terlalu
besar untuk diproses. Memecah di browser membuat backend tidak perlu tahu
apa-apa soal chunking; anti-duplikat Store Code + Tanggal yang membuat proses
ini aman diulang.

---

## Sebelumnya — Anti-duplikat Store Code + Tanggal

**Apa:** Sebelum insert, kombinasi Store Code + Tanggal dicek terhadap data
yang sudah ada. Dibungkus `LockService` (timeout 30 detik).

**Kenapa:** Membuat upload aman diulang — penting karena upload multi-chunk
bisa gagal di tengah jalan. Tanggal diambil dari **isi baris PDF**, bukan dari
input tanggal di form, karena PDF bulanan mencakup banyak tanggal sekaligus.

---

## Sebelumnya — UPLOAD_LOG self-healing header

**Apa:** Kolom log dicocokkan berdasarkan **nama**, bukan posisi. Kolom yang
belum ada ditambahkan di ujung kanan. `LOG_HEADER_ALIASES` memetakan nama
lama ke nama kanonik.

**Kenapa:** Versi skrip yang berbeda menulis nama header yang sedikit berbeda
(`"Toko Tidak Ketemu di PDF"` vs `"Kode Toko Tidak Ketemu di PDF"`), sehingga
tercipta kolom dobel dan data historis bergeser/salah label. Penambahan selalu
di ujung kanan — tidak pernah disisipkan di tengah — supaya baris lama tidak
ikut bergeser.

---

## Sebelumnya — Parsing full-text scan

**Apa:** Parser berhenti membaca per-baris; semua teks digabung jadi satu
string, lalu kemunculan pola Store Code dipakai sebagai pembatas antar-baris
data.

**Kenapa:** (a) Satu baris logis bisa terpecah jadi beberapa baris fisik saat
konversi, terutama di sekitar pergantian halaman. (b) PDF bertata letak 2
kolom per halaman, dan toko di kolom kanan bisa tidak terdaftar di
`DATA_STORE`.

**Urutan yang kritis:** batas segmen diambil dari **semua** kemunculan pola
kode (valid maupun tidak) **dulu**, baru setelah itu segmen dengan kode tak
terdaftar dibuang. Kalau dibalik, data toko kolom-kanan akan tersedot jadi
bagian dari baris toko kiri dan mencemari angkanya.
