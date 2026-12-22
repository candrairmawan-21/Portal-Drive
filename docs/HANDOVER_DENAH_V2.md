# HANDOVER — Denah Interaktif v2 (pembersihan garis + pemulihan garis + lantai otomatis)

> **Dokumen ini yang berlaku** (menggantikan `HANDOVER_DENAH_V2.md` di akar repo). Penggabungan 2026-12: kode JS dan
> backend sudah terpasang; yang tertinggal hanya tag `layout-spec.js` di `index.html`, kini sudah ditambahkan.

> Dokumen serah-terima untuk AI/engineer lain bila sesi ini kena limit. Baca ini dulu, lalu
> `docs/AI_HANDOFF.md` §3.8 dan `docs/MAINTENANCE_DASHBOARD.md`. Bahasa pemilik: Indonesia.
> Preferensi pemilik: setiap serah kode jelaskan **Files changed** vs **Not touched**, dan selalu sertakan
> file handover `.md` yang diperbarui.

**STATUS TERKINI (sesi ke-5): SEMUA TAHAP SELESAI & teruji (tahap 1-8), PLUS pivot ke alur skill `layout-rak-excel` (lihat §00). Yang tersisa hanya ide lanjutan di §00.5.**
Bagian "Progress" (§4) adalah sumber kebenaran status; §3.5 (PNG garis) sudah DIGANTIKAN §00.

## 00. SESI KE-5 — pivot ke alur skill `layout-rak-excel` (BACA DULU)

### 00.1 Permintaan pemilik
Deteksi layout dinilai "masih sangat kurang proper". Pemilik mengunggah skill `layout-rak-excel` dan minta **cara + tahapannya
diterapkan pada JS repo agar hasilnya SAMA dengan skill**. Fakta skill: ia alur AI-manual (lihat gambar -> kenali simbol: arsir =
3ft, putih = 4ft, ujung gondola = End, dua kolom = dua sisi gondola -> ukur piksel -> tulis spec: gondolas/walls/boxes/fills/lines/
texts/areas/stairs -> `build_html.py` (rotasi landscape, alamat) -> `cek_tabel.py` cocokkan dengan tabel di gambar -> bandingkan).
Jadi "meniru" = mengotomatiskan pengenalan simbol/ukur dengan heuristik + membawa builder & cek tabel skill ke JS.

### 00.2 Yang dikerjakan (kode di repo)
- `js/layout-spec.js` (BARU): `buildLayout` = port `build_html.py` (**identik** dengan Python pada `acuan_xkti_denah_lama.json` dan
  `contoh_spec.json`; uji `parity_skill/parity-skill.js`), `stairLines` (= `tangga.py`), `checkTable`/`countRacks` (= `cek_tabel.py`),
  `calibrate` (modus kedalaman d, L4, L3 = 0,75 L4, skala 36/L4), `classifyCells` (arsir >= 0,2 = 3ft; End = 2d x d polos di ujung pasangan
  kolom; pasangan kolom = G; sisanya W; sel panjang gabungan dipecah `splitLong`), `layoutFromImage` (fills tebal, garis H/V berwarna
  dari gambar asli, tangga, label, filter sel di luar dinding, buang garis di luar bangunan & potongan menggantung, skala, rotasi),
  `staticLayerSvg`/`topLayerSvg`/`renderFloorSvg` (gaya template skill: 3ft arsir, End polos, dinding "DINDING").
- `js/denah-converter.js`: 3 langkah (Area otomatis -> Bersihkan garis [Pulihkan/Hapus garis/Teks/Urungkan, pembanding asli, OCR
  label] -> Susun layout [cek tabel, Hapus/Ukuran/Jenis/Tambah]); preset normal/tipis/tebal dihapus; `makeCleanModel` (tahap 3c).
- `backend/maintenance-backend.gs`: `DENAH.size/kind`, sheet `DENAH_LAYOUT` (JSON chunk 40.000), `saveDenah.layout`, `addShape` size/kind,
  `overview.denah[].layout`, suara terbanyak untuk pergeseran impor ulang. (PNG garis / `DENAH_LINES` / `denahLines` TIDAK dipakai lagi.)
- `js/maintenance.js`: render denah = layout skill + warna status portal; kompatibel mundur (denah v1 tanpa `layout`).
- Wawasan kunci: **sel rak dideteksi dari garis ASLI**, bukan garis bersih — pembersihan garis dimensi memotong tepi gondola yang
  berimpit (lantai 1 kehilangan 5 gondola bawah). Garis bersih dipakai untuk menggambar (fills/lines), bukan untuk sel.

### 00.3 Hasil terukur (XLWU, kriteria penerimaan)
| | G 4ft | G 3ft | End | W 4ft | W 3ft |
|---|---|---|---|---|---|
| Lantai 1 tabel -> denah | 24 -> 24 | 10 -> 10 | 15 -> 15 | 11 -> 10 | 4 -> 4 |
| Lantai 2 tabel -> denah | 140 -> 140 | 24 -> 24 | 40 -> 40 | 35 -> 30 | 16 -> 14 |
Tabel gambar: L1 g4=12 g3=5 w4=11 w3=4 end=15; L2 g4=70 g3=12 w4=35 w3=16 end=40 (gondola = unit dua sisi -> x2).
Semua gondola & End cocok persis (`layout-test.js` GAGAL bila tidak). Kekurangan diketahui: rak dinding pada **dinding miring**
(lantai 2 kanan, ±7 rak) tidak terdeteksi (sel tak tertutup garis H/V); pengguna menambah dengan alat Tambah; panel cek tabel menunjukkan selisih.
Waktu: analisis+layout ~0,2-0,3 dtk/lantai; OCR 2 label ~4 dtk (Chromium, model lokal).

### 00.4 Cara uji (harness di `handover_tests.zip`, sejajar folder `repo`)
`model-test.js` (13, unit garis), `parity.js` (vs OpenCV), `floors-test.js`, `layout-test.js` (akurasi vs tabel), `classify-test*.js`,
`parity_skill/parity-skill.js` (JS vs `build_html.py` skill), `backend2-test.js` + `gas2.js` (backend asli di Node, 40+ uji), `e2e3.js`
(Chromium + PDF asli + Tesseract lokal: area otomatis, OCR, Pulihkan/Urungkan, layout, cek tabel, simpan, tampil di portal, alamat).
Setup: `npm i pdfjs-dist@3.11.174 xlsx@0.18.5 tailwindcss@3 tesseract.js@5 @tesseract.js-data/eng` (lokasi `NM` di `e2e3.js`), bangun
`tw.css` dengan `tw.config.js`; `pip install pymupdf` untuk `xlwu_page.rgb` (render 2400 px). Skill ada di `layout-rak-excel_skill.zip` (milik pemilik).

### 00.5 Ide lanjutan (belum dikerjakan)
Rak di dinding miring (deteksi sel non-H/V); impor langsung spec.json hasil skill (builder sudah ada: `buildLayout`) + alamat dari skill;
area OB/C/WC/FD otomatis (skill punya, portal belum); pola ular alamat otomatis; baca tabel gambar dengan OCR (sekarang diketik);
seret/ubah ukuran rak; ekspor denah ke PDF/JPG.

## 0. Serah-terima cepat (baca ini kalau Anda AI pengganti)

**Sudah selesai & teruji (sesi ke-2):**
- `detectFloors(gray, W, H, o)` ada di `js/denah-converter.js`, diekspor (`module.exports.detectFloors`) dan dipakai
  `renderPage()` untuk mengisi `S.regions` otomatis. Catatan biru "N lantai terdeteksi otomatis" ada di sisi langkah 1.
- Hasil pada `Layout_XLWU.pdf` (render lebar 2400 -> 2400x1855): tepat **2 area**, urut kiri->kanan:
  `(x284,y182,w682,h936)` dan `(x1050,y180,w1010,h914)`. Tabel, legenda, NOTE MARKS, kop gambar & bingkai tidak ikut.
  "UTILITY 430.45 sqft" dan "CCTV ROOM" ada di dalam area Lantai 1. 150 ms. Tanpa error JS di Chromium.
- Docs yang sudah diperbarui: `docs/CHANGELOG.md` (entri baru paling atas), `docs/AI_HANDOFF.md` (catatan di §3.8).
  `index.html`: hanya `?v20261222` pada `denah-converter.js`.

**TEMUAN PENTING (menyimpang dari §3.4 awal — jangan diulang kesalahannya):**
Komponen terhubung dari SEMUA piksel gelap menggabungkan Lantai 1 + 2 jadi **satu** kotak (bbox 162..2066 x 154..1122),
karena label "NEW HEBEL WALL" dan garis dimensi di celah antar-lantai saling menyentuh. Solusi yang dipakai: hanya
**garis lurus H/V panjang (>= 40 px)** yang dihitung (teks/angka tidak), tebalkan, komponen terhubung. Prinsip ini
(garis lurus panjang != goresan teks) juga dasar langkah §3.2 (mask `M`).


### 0.1 Hasil PROTOTIPE tahap 1 (Python/OpenCV, skrip: `handover_tests.zip` -> `proto/clean_proto.py` + `clean_proto2.py`)
Jalankan: `cd proto && python3 clean_proto2.py 1` (atau `2`) -> menulis `clean_<lantai>_review.png`
(hitam = dipertahankan, MERAH = dihapus) dan `clean_<lantai>_final.png`. Butuh `xlwu_page.gray` di `..` (ada di zip).
Area lantai (piksel halaman 2400 px) = hasil `detectFloors` di §0. Algoritma yang TERBUKTI (urutan):
1. `thr` = Otsu+30 dibatasi 190..235 (L1: 204, L2: 218). `D` = gray < thr.
2. `M` = garis lurus H/V: `morphologyEx(D, OPEN, kernel 1xL / Lx1)` dengan L=24.
3. `R` = `D` dikurangi `dilate(M,3x3)`; komponen 8-tetangga = kandidat glyph. Filter glyph memakai **persegi panjang
   terputar** (`cv2.minAreaRect` pada piksel komponen): sisi pendek >= 3.5, sisi panjang <= 44, fill (= area / luas persegi
   panjang terputar) >= 0.25. (Filter bbox sumbu-x/y GAGAL untuk teks miring; jangan dipakai.)
4. **Topeng arsiran**: `OPEN(D, diagonal 19 px 45°)` OR `OPEN(D, diagonal 135°)` -> dilasi 3 -> close 11. Glyph yang >= 50%
   bbox-nya di dalam topeng dibuang (kalau tidak, arsiran gondola ikut terhapus sebagai "teks"). Topeng juga mencegah
   penghapusan piksel koridor & teks di dalam arsiran.
5. Blok teks = glyph yang bbox-nya (digelembungkan 6 px) bersentuhan. Blok sah bila >= 2 glyph, ATAU 1 glyph padat
   (fill >= 0.45, sisi pendek >= 6, sisi panjang >= 14 — untuk angka yang menyatu seperti "1450").
6. Hapus teks = piksel gelap bukan-`M`, bukan-arsiran, di dalam bbox blok (+2 px).
7. Hapus garis berangka: dari pusat blok, arah = PCA pusat glyph (dibulatkan ke H/V bila < ~12°), jalan ke kedua arah mulai
   dari `half` (setengah panjang teks), koridor lebar 3 px; lompati celah <= 10 px sebelum menemukan garis, <= 3 px sesudahnya;
   piksel yang tegak-lurusnya juga gelap (>= 4 piksel di ±2..5) = persilangan -> tidak dihapus. Hentikan saat celah habis.
8. Tick/panah: komponen sisa dengan bbox <= 14 px yang menyentuh area garis terhapus (dilasi 7) dihapus.
9. Ulangi 2-3 pass (pass ke-2 menangkap angka yang tadinya menempel garis).
10. Blok terlindungi (UTILITY…sqft, CCTV ROOM) dilewati sama sekali. **Di prototipe kotaknya masih ditulis manual**
    (`PROTECT` L1: (318,770,90,52) & (552,768,52,46) dalam koordinat area) — tahap 2 menggantinya dengan OCR.
**Angka (XLWU):** L1: 62 blok teks dihapus, ±3.8 rb piksel garis dihapus, selisih piksel kotak terlindungi = **0** (kedua kotak);
L2: 78 blok teks, ±2.7 rb piksel garis. Visual: dinding, kontur gondola, pintu, tangga, arsiran, kotak OFFER BIN utuh;
hampir semua angka + garis dimensinya hilang; garis ekstensi tanpa angka dipertahankan (sesuai aturan pemilik).
**Sisa masalah yang diketahui (belum selesai — jadi bahan tahap 3b/4):**
- Angka MIRING yang kecil dan rapat masih lolos: L1 "984"; L2 "964", "940", "1049", "1038", "961", sebagian "ACCESS" dan
  potongan "ALL" di tepi area. Ide: longgarkan fill/lo untuk blok yang berada di dekat garis dimensi diagonal; atau andalkan alat Hapus garis/Teks.
- Beberapa garis dimensi luar yang panjang (mis. di sisi kiri L1) masih menyisakan potongan karena koridor berhenti di celah > 3 px.
- Teks yang terpotong tepi area (mis. "TRAH" sisa dari "ENTRANCE") — kurangi dengan menambah padding area atau hapus blok yang menyentuh tepi.
- Hasil L1 sudah baik tetapi `thr` Otsu per lantai berbeda (204 vs 218); jaga agar tidak melewati 235.
- Tidak ada ground-truth otomatis; satu-satunya ukuran = tinjauan visual `clean_*_review.png`. Metrik "blok teks tersisa = 0" MENYESATKAN
  (detektor buta terhadap teks yang lolos). Buat metrik lain bila memungkinkan (mis. OCR sisa teks) sebelum porting.
- Waktu: skrip Python sekitar beberapa detik per lantai; versi JS harus < ~3 detik per lantai (perhatikan morfologi diagonal 19 px).


### 0.2 Tahap 2 + 3b SELESAI (sesi ke-4) — fungsi murni di `js/denah-converter.js` (diekspor untuk Node)
- `analyzeFloor(gray, W, H, {protect:[{x,y,w,h}], thr?, passes?})` -> `{thr, D, out, removed, blocks, passes}`.
  `out`=1 piksel dipertahankan (hitam), `removed`=1 piksel dihapus (merah di pratinjau), `blocks`=blok teks terhapus (untuk alat Teks).
  Port setia dari `proto/clean_proto2.py` (urutan §0.1). Beda yang disengaja: `minAreaRect` dihitung sendiri (convex hull + edge),
  pembulatan "bankers" (`pyRound`) agar sama dengan Python.
- `findProtectedRects(gray, W, H, ocrFn)` (async) -> `{rects, warning, candidates}`. `ocrFn(grayCrop,w,h)` -> teks. Kandidat OCR =
  `selectOcrCandidates` (sisi terpendek blok >= 22 px dan >= 4 glyph; maks 14 blok). Cocok bila ada token (>= 4 huruf) dalam jarak
  Levenshtein <= 2 (kata >= 6 huruf) / <= 1 (kata lebih pendek) dari `PROTECT_WORDS = ['UTILITY','CCTV']`. Blok tetangga (celah vertikal <= 14 px,
  tumpang-tindih horizontal) ikut dilindungi. **Bila OCR melempar error -> `warning` terisi dan `rects` kosong: UI WAJIB menampilkan peringatan
  dan menyediakan alat Teks manual; jangan diam-diam menghapus label.**
- Cara OCR yang TERBUKTI (Node): `tesseract.js@5` + `@tesseract.js-data/eng` (npm), crop blok diperbesar **3x bilinear + bingkai putih 20 px**,
  `tessedit_pageseg_mode=6`. Hasil: "UTILITY\n430.45 sqft" (conf 94), "CCTV\nROOM" (conf 94). OCR seluruh lantai TIDAK dipakai (tidak menemukan UTILITY/CCTV).
  Di browser, muat Tesseract malas dari jsDelivr (`tesseract.js@5`); UI belum menulis loader ini (bagian tahap 4).
- **Hasil uji (XLWU):** paritas JS vs Python — `thr` sama (204/218), mask gelap `D` identik (0 beda), mask hasil IoU **0.9926 (L1)** dan **0.9978 (L2)**
  (±0.4%: batas gambar & fungsi morfologi OpenCV); waktu **425 ms (L1) / 621 ms (L2)**. OCR otomatis: L1 = 9 kandidat -> **tepat 2** blok terlindungi
  (UTILITY+sqft, CCTV ROOM), L2 = 4 kandidat -> 0; selisih piksel di blok terlindungi = **0**; label terbaca utuh di tinjauan visual. OCR dipaksa gagal
  -> `warning:'OCR tidak tersedia: ...'`, `rects:[]`. Konverter v1 tetap terbuka di Chromium dengan 2 lantai otomatis, `errors: []`.
- Uji: `handover_tests.zip` -> `node floors-test.js`, `node parity.js` (harus "PARITAS OK"), `node ocr_full.js` (butuh `npm i tesseract.js@5 @tesseract.js-data/eng pngjs`).
- Batas yang diketahui: sisa angka miring kecil (lihat §0.1) belum hilang; `thr` Otsu dihitung per lantai.

**Yang BELUM ada (kerjakan berurutan):** tahap 2-8 di §4. Tidak ada satu baris pun KODE REPO dari: OCR label terlindungi,
`analyzeFloor()` (glyph/teks/garis berangka; hanya ada PROTOTIPE Python, lihat §0.1), alat Pulihkan/Hapus garis, langkah UI "Bersihkan garis", backend
`DENAH_LINES`/`denahLines`, `maintenance.js` memuat PNG garis. Preset normal/tipis/tebal MASIH ada di UI (belum dihapus,
hapus di tahap 4).

**Langkah berikutnya yang disarankan (tahap 3c + 4; tahap 1, 2, 3a, 3b sudah selesai):**
1. (SELESAI, lihat §0.1) Prototipe pembersihan garis. Opsional: kurangi sisa angka miring sebelum porting.
2. (SELESAI, §0.2) OCR + port JS. Berikutnya: **3c** unit pemulihan/penghapusan garis (garis merah = komponen terhubung dari `removed` tanpa piksel teks; garis hitam = deretan H/V maksimal di titik klik), lalu **tahap 4** UI konverter 3 langkah (langkah 2 "Bersihkan garis": pembanding gambar asli, alat Pulihkan/Hapus garis/Teks/Urungkan; loader Tesseract malas dengan peringatan bila gagal; hapus preset normal/tipis/tebal; langkah 3 memakai `detect()` pada gambar bersih).

**Pelajaran dari percobaan sebelumnya (jangan diulang):**
- Mengekstrak "dinding saja" lewat close(5)+open(5)+buang komponen pendek menghasilkan gambar bersih, tetapi
  **menghilangkan kontur gondola tipis** -> bertentangan dengan keinginan pemilik (pertahankan SEMUA garis tanpa angka).
  Jangan dipakai sebagai hasil akhir.
- Mendeteksi rak dari area putih tertutup butuh penutupan celah 1 px (dilasi) dan menggabungkan dua sel kembar
  berdampingan menjadi satu gondola; `detect()` v1 sudah melakukan hal serupa (103 kotak L1, 249 kotak L2).
- Menjalankan beberapa tool sekaligus pada gambar besar di sandbox pernah terputus; lihat gambar yang sudah
  diperkecil (<= ~1000 px) dan simpan tiap prototipe sebagai skrip.

**Harness uji (di `handover_tests.zip`, BUKAN di repo; folder `proto/` = prototipe Python tahap 1):**
- `floors-test.js` — menjalankan `detectFloors` pada `xlwu_page.gray` (jalankan: `node floors-test.js`; hasil harus
  2 area seperti di atas).
- `conv_e2e.js` — Chromium: membuka modal konverter dengan PDF asli, memeriksa 2 lantai "1","2" + catatan otomatis.
  Butuh `npm i pdfjs-dist@3.11.174 playwright` di folder uji; CDN pdf.js di-route ke berkas lokal.
- Tampilan di harness minimal tidak bergaya (tanpa Tailwind); data/DOM tetap bisa diperiksa.


---

## 1. Konteks (apa yang sudah ada — v1, sudah diserahkan & dipakai pemilik)

Repo: `https://github.com/candrairmawan-21/Portal-Drive` (portal statis GitHub Pages + Google Apps Script).
Menu **Layout Toko** (`js/maintenance.js`, `js/denah-converter.js`, `backend/maintenance-backend.gs`).

v1 (zip `Portal-Drive-Denah-Interaktif.zip`): PDF/gambar denah -> dirender di browser (PDF.js, lebar 2400 px) ->
pengguna menarik **area** per lantai -> `detect()` mencari **sel/kotak rak** dari gambar (garis H/V + komponen putih
persegi panjang) -> pengguna periksa (hapus/tambah kotak) -> simpan kotak ke sheet `DENAH` -> **klik 1x kotak =
isi alamat rak** (Enter berantai + saran alamat) -> rak masuk `RACKS` -> maintenance. Tampilan denah v1 =
**kotak-kotak saja** (SVG), bukan gambar garis denah.

Fakta penting file contoh `Layout_XLWU.pdf` (A3 landscape, 792x612 pt):
- **Gambar raster murni**: 3 potongan gambar 2324 px lebar (tinggi 826+413+411), **0 vektor, 0 teks**. OCR/regex di
  backend tidak berguna (jalur lama `uploadDenah` dibiarkan tetapi tidak dipakai UI).
- Halaman memuat 2 denah lantai berdampingan (Lantai 1 kiri, Lantai 2 kanan), tabel "TOTAL DISPLAY AREA", kotak
  "NOTE MARKS", kop gambar, bingkai halaman. Lantai 1 punya ruang **"UTILITY 430.45 sqft"** dan **"CCTV ROOM"**
  (di bawah/kanan-bawah denah lantai 1, dibatasi garis partisi merah).
- Koordinat area pada gambar 2324 px (native): Lantai 1 ≈ (330,230)-(1140,1190); Lantai 2 ≈ (1130,150)-(2200,1260).
  Render 2400 px = skala x1.0327.
- Jumlah kotak terdeteksi v1: Lantai 1 = 103, Lantai 2 = 249.

## 2. Permintaan baru pemilik (v2) — kutipan ringkas, jangan ditafsir longgar

1. **Identifikasi layout salah.** Pemilik ingin **semua garis yang menyambung dan tanpa angka dipertahankan**
   (dinding, kontur gondola, pintu, arsiran, dll.). **Hanya hilangkan garis yang memiliki angka atau keterangan
   (huruf) pada bagian tengah atau ujungnya** — yaitu garis dimensi/leader beserta angka/hurufnya.
2. **Tiga pilihan "normal / garis tipis / garis tebal" harus diganti.** Seharusnya: saat **layout asli ditampilkan
   sebagai pembanding**, pengguna bisa menentukan **garis mana yang ingin di-recovery** dan sistem
   **mengidentifikasi garis itu secara keseluruhan — tanpa huruf atau angka** (yang dipulihkan hanya garisnya,
   angka/hurufnya tidak ikut).
3. **Absolut dipertahankan:** teks **"UTILITY" + keterangan luas (sqft)** dan **"CCTV ROOM" + keterangan luas (sqft)**
   (utuh, tidak boleh terhapus).
4. **Jika layout terdiri dari lebih dari 1 kotak besar, masing-masing kotak besar = 1 lantai** (deteksi lantai otomatis).
5. Tulis handover `.md` **sebelum** eksekusi (dokumen ini).

Tetap berlaku dari v1/permintaan awal: tampilan bersih tanpa angka ukuran & keterangan lain (kecuali butir 3);
alamat rak diisi dengan klik 1x kotak; tampilan Tailwind netral (slate), hijau = selesai, selected = border gelap.

## 3. Desain v2 (keputusan; ubah hanya dengan alasan kuat)

### 3.1 Alur konverter (3 langkah, menggantikan 2 langkah v1)
1. **Area/lantai** — saat file terbuka, **deteksi lantai otomatis** (butir 2.4) mengusulkan area; pengguna boleh
   hapus/rename/tarik area baru (perilaku v1 dipertahankan).
2. **Bersihkan garis** (BARU) — per lantai: hasil otomatis = garis hitam (dipertahankan), garis **merah** (dihapus
   otomatis: garis dimensi/leader), kotak **biru** (blok teks yang dihapus), blok teks terlindungi (hijau). Mode
   pembanding: tampilkan gambar asli di bawah. Alat: **Pulihkan** (klik garis merah -> seluruh garis itu kembali,
   tanpa teks), **Hapus garis** (klik garis hitam -> seluruh garis itu dihapus), **Teks** (klik blok teks untuk
   pertahankan/hapus), Urungkan. Preset normal/tipis/tebal **dihapus**.
3. **Kotak rak** — `detect()` dijalankan pada gambar yang SUDAH bersih; hapus/tambah kotak seperti v1; simpan.

### 3.2 Algoritma pembersihan (fungsi murni di `js/denah-converter.js`, harus bisa diuji di Node: `module.exports`)
Input: gray `W*H` hasil render 2400 px, area satu lantai.
1. `D` = piksel gelap (`gray < thr`, thr dari Otsu+offset, dibatasi 190–235; tanpa preset).
2. `M` = garis lurus H/V panjang (deretan gelap >= ~24 px; lebih panjang dari goresan angka ±13 px).
3. `R` = `D` dikurangi `M` (didilasi 1) -> komponen 8-tetangga = kandidat **glyph** (angka/huruf), tick, potongan arsiran.
   Glyph: bbox maks 6–34 px dan **fill ratio >= ~0.18** (arsiran diagonal punya fill sangat rendah -> bukan teks).
   Kelompokkan glyph berdekatan (jarak <= ~12 px) jadi **blok teks**; blok = teks bila >= 2 glyph atau 1 glyph padat.
   Titik desimal/spasi kecil ditempelkan ke blok terdekat. Berlaku untuk teks tegak, mendatar, dan miring.
4. **Hapus teks** (piksel glyph saja; jangan hapus piksel garis `M` yang kebetulan di dalam bbox), KECUALI blok
   terlindungi (3.3).
5. **Hapus garis berangka**: dari kedua ujung tiap blok teks (arah = PCA pusat glyph; satu glyph: coba H lalu V)
   telusuri koridor lebar ~3 px, lompati celah <= ~8 px (jarak teks-ke-garis), hapus piksel gelap sepanjang koridor
   sampai garis berakhir; piksel garis tegak-lurus yang bersilangan (tepi gondola/dinding) **tidak dihapus**.
   Hapus juga **tick/panah** kecil (bbox <= ~14 px) di ujung garis itu. Garis tanpa angka (garis ekstensi, dinding,
   kontur) tetap.
6. Unit pemulihan/penghapusan:
   - **Garis merah (dihapus otomatis):** komponen terhubung dari piksel garis yang dihapus (tanpa piksel teks) = 1 unit.
     Klik dalam radius ~6 px layar -> pulihkan seluruh unit.
   - **Garis hitam:** unit = deretan H/V maksimal yang melalui titik klik; piksel non-H/V (miring/arsiran/busur) = komponen
     terhubung dari `D - M` di titik itu.

### 3.3 Teks yang WAJIB dipertahankan (butir 2.3)
- Otomatis lewat **OCR Tesseract.js** (dimuat malas dari jsDelivr: `tesseract.js@5`, core + `eng` traineddata) hanya pada
  blok teks "besar" (>= ~5 glyph, jumlahnya sedikit). Cocok bila mengandung `UTILITY`, `CCTV` (toleran salah baca;
  daftar kata di konstanta `PROTECT_WORDS`). Seluruh **blok label** di sekitarnya (baris di bawah/atas dalam jarak ~3x
  tinggi huruf, mis. "430.45 sqft", "ROOM") ikut dilindungi. Piksel di dalam bbox blok terlindungi **tidak boleh
  berubah** (uji: selisih piksel = 0).
- Jika OCR gagal dimuat (offline/diblokir): tampilkan peringatan jelas dan andalkan alat **Teks** (klik blok untuk
  melindungi). Jangan diam-diam menghapus label.

### 3.4 Lantai otomatis (butir 2.4)
Pada halaman penuh (diperkecil ~/2): `D` didilasi 3 -> komponen terhubung -> bbox. **Abaikan** bbox >= 90% halaman
(bingkai halaman + kop gambar). Kandidat = bbox dengan luas >= 35% dari kandidat terbesar (tabel/legenda jauh lebih
kecil). Urut kiri->kanan lalu atas->bawah, nama otomatis "1","2",... Jika hanya 1 kotak besar = 1 lantai. Jika tidak
ada kandidat: pengguna menarik area manual (v1). Harus bisa diedit pengguna.

### 3.5 Penyimpanan
- Gambar garis bersih tiap lantai = **PNG 1-bit/transparan** (garis hitam di latar transparan), dipotong ke bbox piksel
  yang dipertahankan; kotak rak memakai koordinat pada kanvas hasil potong itu.
- Backend: sheet baru **`DENAH_LINES`** (`floor`, `seq`, `data`; PNG base64 dipecah <= 45.000 karakter/baris karena batas
  sel Sheets 50.000). `saveDenah` menerima `linesPng` (data URL png, maks ~400 KB, divalidasi). Aksi GET baru
  **`denahLines`** (`store`, `floor`) mengembalikan data URL; `overview.denah[].hasLines` + `updatedAt` sebagai versi
  cache. Overview **tidak** membawa PNG (supaya tetap ringan).
- Frontend `maintenance.js`: ambil PNG malas saat lantai ditampilkan, cache per `store|floor|updatedAt`; gambar sebagai
  `<image>` di bawah kotak; kotak jadi **transparan** (isi tipis abu-abu bila belum beralamat; hijau bila selesai;
  border gelap bila dipilih). Denah v1 tanpa PNG tetap tampil seperti sekarang (kompatibel mundur).
- Impor ulang: pewarisan alamat via IoU harus **menormalkan translasi** (kurangi pojok kiri-atas bbox kedua himpunan)
  karena pemotongan ke konten menggeser origin.

### 3.6 Aturan repo yang harus dipatuhi
Kelas Tailwind netral (`slate`), `emerald` = selesai, tanpa hex baru/gradien; semua teks dari sheet di-`esc` sebelum
`innerHTML`; IIFE; kolom baru di ujung header; backend = Apps Script **terpisah** & wajib **deploy ulang** setelah
diubah; naikkan `?v...` pada tag `<script>` yang berubah; update `docs/` + `AI_HANDOFF.md` + `CHANGELOG.md`.

## 4. Rencana kerja & progress (centang saat selesai; catat hasil angka di sini)

- [x] 1. Prototipe Python/OpenCV algoritma 3.2 pada kedua lantai XLWU — SELESAI & tervalidasi visual (lihat §0.1; label terlindungi masih manual, OCR = tahap 2; ada sisa angka miring).
- [x] 2. OCR (tesseract.js di Node) menemukan "UTILITY" & "CCTV" — SELESAI: `findProtectedRects`, `PROTECT_WORDS`, ambang kandidat (lihat §0.2).
- [x] 3a. `detectFloors()` — SELESAI & teruji (XLWU: 2 lantai). Lihat §0 untuk hasil angka dan perubahan metode.
- [x] 3b. `analyzeFloor()` port JS + ekspor Node + uji paritas — SELESAI (IoU 0.993/0.998). **Masih kurang:** unit pemulihan/penghapusan garis (tahap 3c, lihat §3.2 butir 6) — kerjakan bersama tahap 4.
- [x] 4. (SELESAI sesi 5, versi skill §00) UI konverter 3 langkah (area otomatis, bersihkan garis + pembanding + alat, kotak rak); hapus preset sensitivitas.
- [x] 5. (SELESAI sesi 5; diganti `DENAH_LAYOUT` JSON, bukan PNG) Backend: `DENAH_LINES`, `saveDenah.linesPng`, GET `denahLines`, `hasLines`, normalisasi translasi IoU; uji dengan Apps Script tiruan.
- [x] 6. (SELESAI sesi 5; layout ikut overview, tanpa fetch malas) `maintenance.js`: muat/cache PNG, render `<image>` + kotak transparan, kompatibel mundur.
- [x] 7. Uji E2E Chromium dengan PDF asli (lihat §5) + tinjau tangkapan layar.
- [x] 8. Docs, CHANGELOG, handover ini diperbarui; zip hanya file yang berubah.

Kriteria penerimaan (XLWU): (a) lantai otomatis = 2, urut kiri->kanan; (b) teks non-terlindungi yang tersisa setelah
pembersihan ≈ 0; (c) "UTILITY…sqft" & "CCTV ROOM" utuh (selisih piksel 0); (d) dinding/kontur gondola/garis tanpa angka
tetap ada; garis dimensi berangka hilang; (e) klik garis merah memulihkan seluruh garis tanpa angkanya; (f) simpan ->
muat ulang dari backend -> gambar garis + kotak + alamat tampil; (g) tanpa error JS.

## 5. Cara menjalankan uji (lingkungan sandbox; harness TIDAK ada di repo — ikut di `handover_tests.zip`)

- Node + Playwright Chromium tersedia (`/opt/pw-browsers`); `require` Playwright memakai path
  `/opt/npm-global/lib/../../npm-tools/node_modules/playwright` (lihat baris pertama `e2e2.js`; sesuaikan bila beda).
- `npm i tailwindcss@3 xlsx@0.18.5 pdfjs-dist@3.11.174` di folder uji. CDN (tailwind/lucide/chart/pdf.js/xlsx) di-stub
  lewat `page.route`; CSS Tailwind dibangun dari `index.html` + `js/*.js` dengan `tw.config.js` (warna dari `css/theme.css`).
- `gas2.js` menjalankan **`backend/maintenance-backend.gs` asli** di Node dengan Spreadsheet/Lock/Utilities tiruan;
  `backend2-test.js` = 28 pemeriksaan backend denah; `parity.js` = paritas detektor JS vs OpenCV; `e2e2.js` = 43
  pemeriksaan UI dengan PDF asli. Jalankan: `node backend2-test.js && node parity.js && node e2e2.js`.
- Python: `pip install pymupdf --break-system-packages` (OpenCV/numpy/scikit-image sudah ada). Gambar native XLWU:
  stack 3 gambar embedded -> 2324x1650 (lihat `detect_proto.py`/`native.png` di §1).
- Jangan mengubah `MAINTENANCE_WEB_APP_URL` di `js/maintenance.js` (URL asli pemilik); tes memakai server lokal yang
  mengganti string itu saat menyajikan file.

## 6. Risiko / keputusan terbuka
- Garis dimensi **diagonal** (mis. 1049/1027 pada ruang berbentuk wajik) paling rawan; alat Pulihkan/Hapus garis jadi jaring pengaman.
- Garis ekstensi (tanpa angka) sengaja **dipertahankan** (aturan pemilik); sediakan alat Hapus garis, jangan hapus otomatis.
- OCR butuh internet + ±beberapa MB unduhan sekali; tanpa itu pakai alat Teks manual.
- Ukuran PNG per lantai harus dicek (target < 150 KB); bila terlalu besar turunkan ke 1-bit/kurangi dimensi.
- `CCTV ROOM` pada gambar contoh mungkin tidak punya angka sqft sendiri; lindungi blok apa pun yang ada.

## 7. Berkas (rencana perubahan; yang sudah diubah di tahap 1: `js/denah-converter.js`, `index.html` (?v), `docs/CHANGELOG.md`, `docs/AI_HANDOFF.md`)
Diubah: `js/denah-converter.js`, `js/maintenance.js`, `backend/maintenance-backend.gs`, `index.html` (hanya bila perlu:
legenda/versi script), `docs/MAINTENANCE_DASHBOARD.md`, `docs/AI_HANDOFF.md`, `docs/CHANGELOG.md`, `docs/ARCHITECTURE.md`.
Tidak disentuh: `js/app.js`, `css/*`, `backend/ai-sop-backend.gs`, `backend/appsscript.json`, modul lain.
