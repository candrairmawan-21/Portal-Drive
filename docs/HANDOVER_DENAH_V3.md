# HANDOVER — Denah v3: alur konverter meniru skill `layout-rak-excel`

> RIWAYAT: ditulis di atas versi repo lama (20 Des 2026). Sudah digabung ke repo terbaru pada 30 Des 2026; keadaan sekarang ada di `AI_HANDOFF.md` bagian "Layout Toko v3.1". Daftar file dan rujukan harness uji di bawah tidak berlaku lagi.

> Dokumen serah-terima / rencana kerja untuk AI atau engineer lain bila sesi ini kena limit. Baca ini dulu, lalu
> `HANDOVER_DENAH_V2.md` (riwayat tahap 1-8 v2, masih berlaku), `docs/AI_HANDOFF.md` §3.8, `docs/MAINTENANCE_DASHBOARD.md`.
> Bahasa pemilik: Indonesia. Preferensi pemilik: tiap serah kode jelaskan **Files changed** vs **Not touched**, dan selalu sertakan
> handover `.md` yang diperbarui. Skill sumber: `layout-rak-excel_skill.zip` (diunggah pemilik; salinan kerja di `/home/claude/skill/` hanya ada di sandbox).

**STATUS TERKINI (setelah eksekusi): SEMUA TAHAP §8 SELESAI & TERUJI di sandbox (Node + Chromium + Apps Script tiruan, PDF XLWU asli). Tersisa hanya verifikasi di luar sandbox (deploy ulang Apps Script, coba di GitHub Pages dengan Tailwind asli, coba denah toko lain) dan perbaikan opsional di §11.**

---

## 1. Permintaan pemilik (kutipan ringkas)
"Tahap 1 pada konverter denah sudah baik, tapi tahap selanjutnya masih banyak ketidaksesuaian. Copy **cara dan tahapan dari skill** yang saya upload lalu
terapkan pada cara dan tahapan/susunan kerja pada js. Buat dulu plan + ai cutoff handover.md, baru eksekusi."
- **Tahap 1 (area/lantai otomatis) = BAGUS, jangan diubah** (kecuali menambah pilihan rotasi).
- Yang tidak sesuai = langkah 2 (bersihkan garis) dan langkah 3 (kotak rak) versi v2: kotak tidak bertipe, jumlah tidak dicocokkan ke tabel gambar, alamat diisi
  manual satu-satu, tidak ada perbandingan per area.

## 2. Apa yang dilakukan skill (cara + tahapan yang harus ditiru)
Skill = pekerjaan AI yang membaca gambar layout MR DIY, mengukur, menulis `spec.json`, lalu `build_html.py` merender denah interaktif. Intinya (bukan kodenya):
1. **Catatan dulu**: sebelum menggambar, tanya user catatan jumlah rak (mis. AW01 = 5 rak). Catatan menang atas gambar/tabel; selisih dilaporkan.
2. **Kenali simbol**: *arsir = 3ft, putih = 4ft, ujung gondola = end stop (label `End`, polos tanpa arsir), dua kolom kotak = dua sisi satu gondola.* Cek end stop **per ujung**.
3. **Ukur dalam piksel gambar asli**: panjang tiap ukuran rak (3ft/4ft), kedalaman rak, tinggi end stop, posisi awal tiap gondola & deretan dinding.
   Prinsip segmentasi: **"panjang deretan dibagi panjang satu rak"** (garis dimensi sering menutupi garis rak). Tiap baris dihitung sendiri, tidak diseragamkan.
4. **Spec bertipe**: `gondolas` (G, dua sisi + 2 end), `walls` (W, deretan menempel dinding/partisi, termasuk rak tunggal & pojok), `boxes` (lepas), `fills` (dinding hitam =
   DINDING; kolom K1/K2 `222222`), `areas` (C01.. counter, WC, OB01.., FD01..), `lines`, `stairs`, `texts`.
5. **Cek tabel (WAJIB)** `cek_tabel.py`: tabel "TOTAL DISPLAY AREA" di gambar: gondola dihitung per unit dua sisi (**sisi = 2 x NOS**), wall unit & end stop 1:1;
   `total sqft = sum(NOS x {g4:56,g3:42,w4:32,w3:24,end:21})`. Selisih -> periksa pojok ruangan, samping tangga/CCTV, rak arsir berdiri sendiri; **jangan menambah rak karangan supaya pas**.
6. **Bandingkan per area (WAJIB)**: potongan gambar asli dan hasil berdampingan: tiap gondola (kedua ujung), dinding keliling, sekitar tangga, toilet, CCTV/utility, kasir, semua lantai.
7. **Alamat pola ular**: huruf depan = lantai (A=1, B=2); `G` island, `W` wall. Gondola: nomori per kolom kiri->kanan, arah vertikal bergantian tiap kolom. Dinding: satu jalur searah jarum jam
   (atas kiri->kanan, kanan atas->bawah, bawah kanan->kiri, kiri bawah->atas). Dalam satu gondola: end depan = `-01`, naik sisi kiri, end belakang, turun sisi kanan. Tampilan **landscape** (denah portrait diputar 90°, pintu di kiri).
8. **Aturan tampilan**: ukuran & jarak rak mirip gambar asli; area tanpa rak (pintu, jendela, toilet, tangga, utility) diperkecil; teks rak vertikal diputar; label `End` bukan `3ft`.
9. **Revisi**: ubah data yang ada, jangan gambar ulang; tidak ada alamat ganda; laporan hasil: pola yang dipakai + hasil cek tabel per lantai.

Konstanta skill pada gambar XKTI (px): `sizes 3ft=27, 4ft=36, depth=14, end_stop=14` -> rasio **4ft:3ft = 4:3**, end stop = **2d x d**, 4ft = 2.57d, 3ft = 1.93d.

## 3. Temuan terukur pada `Layout_XLWU.pdf` (render 2400 px; dasar rencana — jangan diasumsikan, ukur ulang)
- Tabel di gambar (dibaca OCR Tesseract dengan keyakinan 90%; total sqft memverifikasi bacaan: sum(NOS x sqft) = TOTAL):
  - Lantai 1: g4=12, g3=5, w4=11, w3=4, end=15, total 1645 -> **sisi rak target: 4ft = 24+11 = 35, 3ft = 10+4 = 14, End = 15; total 64.**
  - Lantai 2: g4=70, g3=12, w4=35, w3=16, end=40, total 6768 -> **target: 4ft = 175, 3ft = 40, End = 40; total 255.**
- Ukuran di piksel render: **d ≈ 18, 4ft ≈ 49-50, 3ft ≈ 37 (= 0.75 x 4ft), End ≈ 38 x 18 (= 2d x d)**. 3ft berarsir (diagonal), 4ft putih, End polos.
- Deteksi kotak v2 (`detect()` pada gambar bersih): L1 ≈ 72-75 kotak, L2 ≈ 253-259 (target 64 dan 255). Klasifikasi cepat (prototipe Python): L2 -> 4ft 166 (target 175), 3ft 33 (40), End 37 (40),
  17 "bukan rak/ragu"; **L1 -> 4ft 19 (35), 3ft 12 (14), End 9 (15), 35 "ragu"** (banyak anak tangga 11x24, kasir, dan sel panjang yang menyatu seperti 18x88 = 4ft+3ft, 18x100 = 2x4ft).
  Kesimpulan: pengenalan sudah dekat di L2; L1 butuh **pemecahan sel panjang menurut satuan panjang** dan pengecualian area non-rak.
- Tabel tidak ikut dalam area lantai (sudah dibuang `detectFloors`); letaknya tepat di bawah denah tiap lantai (L1 sekitar x380-780,y1140-1450; L2 x1290-1700) pada halaman 2400 px.
- Anak tangga pada L1 terbaca sebagai kotak 11x24 (jangan jadi End): End harus mendekati **2d x d**, bukan sekadar "pendek".

## 4. Pemetaan: tahapan skill -> tahapan konverter JS (susunan kerja baru, 7 langkah)
| # | Langkah konverter | Meniru skill | Status v2 |
|---|---|---|---|
| 1 | **Area lantai** (otomatis) + arah tampilan (rotasi) | langkah 1 (lihat gambar), preferensi landscape | ada (BAGUS) + tambah rotasi |
| 2 | **Catatan & tabel**: baca tabel TOTAL DISPLAY AREA (OCR) per lantai, bisa diedit; kolom catatan opsional | alur percakapan "catatan" + `tabel.json` | BARU |
| 3 | **Bersihkan garis** | (skill menggambar ulang garis di `lines`/`fills`; di sini versi raster bersih) | ada (v2) |
| 4 | **Kenali & ukur**: ukur d/L4/L3, pecah sel menurut panjang satuan, klasifikasi 4ft/3ft(arsir)/End/bukan rak, kelompok G/W | langkah 2-4 skill | BARU |
| 5 | **Cek tabel**: Tabel vs Denah vs Selisih per jenis; sorot lokasi dicurigai; koreksi jenis/hapus/tambah/pecah/gabung | langkah 6 skill (wajib) | BARU |
| 6 | **Alamat otomatis (pola ular)** + prefix lantai | bagian "Alamat rak" skill | BARU (v2: isi manual 1x klik) |
| 7 | **Bandingkan & simpan**: asli vs hasil berdampingan per area; simpan | langkah 7 skill (wajib) | BARU |

## 5. Rancangan teknis (fungsi murni di `js/denah-converter.js`, wajib bisa diuji di Node lewat `module.exports`)
### 5.1 Pengenalan (langkah 4)
- `measureUnits(cells)` -> `{d, L4, L3, E}`: `d` = median sisi pendek sel yang sisi panjangnya 44-53 px (skala render 2400); `L4` = median sisi panjangnya; `L3 = 0.75*L4`; `End = 2d x d`.
  Semua ambang relatif (`near(a,b,tol)`), bukan angka mati, supaya denah skala lain (render 3600 px, toko lain) tetap jalan; angka boleh diedit pengguna.
- `splitCells(cells, units)`: sel dengan sisi panjang > 1.35*L4 (bukan 2d) dipecah: cari kombinasi `a*L4 + b*L3` (a,b >= 0) yang paling dekat panjang; pilih urutan menurut arsir
  per segmen (arsir -> 3ft). Sel yang tak bisa dijelaskan -> tandai "ragu", jangan dikarang.
- `classifyCells`: `4ft` (lo≈d, hi≈L4), `3ft` (lo≈d, hi≈L3, **berarsir**), `End` (lo≈d, hi≈2d, polos, di ujung deretan), `3ft?` (lo≈d, hi≈L3, polos, ragu), `bukan rak` (lainnya; anak tangga, kasir, kotak legenda).
  Arsir = rasio piksel garis diagonal (buka diagonal 19 px, sama dengan topeng arsiran v2) di dalam sel.
- `groupRacks`: dua kolom sel berdampingan dengan end di kedua ujung = **gondola G** (sisi kiri/kanan); sel menempel dinding/partisi = **dinding W**; sisanya `boxes`.
- Hasil: daftar `{x,y,w,h,kind:'G'|'W'|'X', size:'4ft'|'3ft'|'End', col,row,gondola,side,flags}`.
### 5.2 Tabel (langkah 2 & 5)
- `detectTables(gray,W,H)`: kotak sedang (bukan lantai, bukan bingkai), OCR, pilih yang memuat "DISPLAY". `parseTable(text)`: regex `(LOOSE GONDOLA|WALL UNIT|END STOP|...)\s*(\d)\s*x\s*(\d)\s*FEET\s*=\s*(\d+)\s*NOS`; **validasi**: sum(NOS x sqft) = TOTAL, bila beda -> peringatan + input manual.
- `checkTable(counts, table)` = port `cek_tabel.py` (g4/g3 -> sisi x2; w4/w3/end 1:1; total sqft). Keluaran per jenis `{tabel, denah, selisih}` + status "SEMUA SESUAI / ADA n KETIDAKSESUAIAN".
### 5.3 Alamat (langkah 6) `assignAddresses(racks, floorLetter, orientation)` -> `{address}`: aturan §2 butir 7. Tampilan landscape: putar 90° sehingga pintu di kiri (pilihan rotasi per lantai; XLWU pintu masuk di ATAS pada lantai 1).
### 5.4 Backend & portal
- `DENAH` sheet: kolom baru di UJUNG `kind`, `size`; `saveDenah` menerima `shapes[].{address,kind,size}` (alamat pra-isi, unik per toko), membuat/menyalakan baris `RACKS`; kompatibel mundur (klien lama tanpa field -> perilaku v2).
- `DENAH_FLOORS`: kolom `table_json` (tabel hasil baca + hasil cek) opsional. `overview.denah[].shapes[]` membawa `kind,size`.
- `maintenance.js`: kotak bertipe (End polos, 3ft arsir dari gambar garis), alamat sudah terisi; alur klik-1x tetap untuk kotak yang belum beralamat.

## 6. Kriteria penerimaan (XLWU)
(a) tabel terbaca otomatis dan lolos validasi total sqft di kedua lantai; (b) hasil klasifikasi **tepat sama dengan tabel** (L1: 35/14/15 = 64; L2: 175/40/40 = 255) ATAU selisih yang tersisa terlihat jelas di tabel
cek, tersorot di denah, dan bisa dikoreksi manual tanpa menambah rak karangan; (c) End tidak tercampur anak tangga/kasir; (d) alamat pola ular unik, tanpa ganda, sesuai §2 butir 7; (e) langkah bandingkan menampilkan asli vs hasil berdampingan;
(f) simpan -> muat ulang dari backend -> kotak, tipe, alamat, gambar garis tampil; (g) tanpa error JS; paritas pembersihan v2 tidak berubah (`parity.js` OK).
Jujur melapor bila (b) tidak tercapai di satu lantai: tampilkan angka apa adanya.

## 7. Aturan repo & uji
Tailwind netral (`slate`), `emerald` = selesai, **tanpa `sky`**/hex baru/gradien; semua teks dari sheet di-`esc`; IIFE; kolom baru di ujung header; backend terpisah & **deploy ulang**; naikkan `?v` script; update docs + CHANGELOG + handover.
Uji (sandbox): Node (`tools-test`, `parity`, baru: `recog-test`, `table-test`, `address-test`), `backend2-test` (diperluas), Chromium `conv_full`/`portal_e2e` (diperluas). Harness ada di `handover_tests.zip` (`sesi5/`), data XLWU: `xlwu_page.gray/.json`, `Layout_XLWU.pdf`.

## 8. Rencana kerja & progress (centang saat selesai; catat angka hasil)
- [x] 0. Analisis skill + ukur XLWU + tulis dokumen ini.
- [x] 1. `measureUnits`, `splitCells`, `classifyCells`, `groupRacks` + `recog-test.js` (tampilkan hitung per jenis vs tabel L1/L2).
- [x] 2. `detectTables`, `parseTable`, `checkTable` + `table-test.js` (OCR nyata di Node; validasi total sqft).
- [x] 3. `assignAddresses` (pola ular, G/W, rotasi) + `address-test.js` (unik, urutan, landscape).
- [x] 4. UI konverter 7 langkah (stepper) + E2E Chromium dengan PDF asli.
- [x] 5. Backend `kind/size/address` pada `saveDenah` + tes Apps Script tiruan.
- [x] 6. `maintenance.js` tampilkan tipe & alamat pra-isi; kompatibel mundur.
- [x] 7. Docs, CHANGELOG, AI_HANDOFF, handover ini diperbarui; zip file berubah + harness.

## 9. Risiko / keputusan terbuka
- Pencocokan tabel eksak tidak dijamin untuk semua toko; tampilan harus jujur soal selisih. Aturan skill: jangan menambah rak karangan.
- Garis bersih v2 sudah menghapus teks `End`/label lain; klasifikasi memakai bentuk+arsir, bukan teks.
- Sel panjang yang menyatu bisa ambigu (mis. 88 px = 4ft+3ft atau 3ft+4ft): arsir per segmen menentukan; bila tak jelas tandai "ragu".
- Rotasi tampilan: tidak ada penanda otomatis "pintu di mana"; sediakan pilihan + saran dari kata ENTRANCE/WINDOW (OCR opsional) — keputusan terbuka.
- Backend lama (di GitHub pemilik) harus diganti utuh; field baru bersifat opsional agar klien lama tidak rusak.


## 10. Hasil eksekusi (sesi ini) — apa yang ADA di kode
**Catatan jujur:** saat eksekusi dimulai, `js/denah-converter.js` di sandbox ternyata sudah berisi kerangka UI 7 langkah dari sesi sebelumnya (state `S.step` 1-6, `renderStageClean`, `tableStatus`, dll.)
dengan dua penanda `@@NEWSTAGES@@` / `@@NEWSIDE@@` yang menandai fungsi yang belum ditulis (file tidak bisa dimuat). Kerangka itu diperlakukan sebagai belum terverifikasi; bagian yang kosong ditulis, lalu semuanya diuji.
Salinan sebelum UI ditulis: tidak ada di repo (hanya di sandbox).
- **Pengenalan (Node-testable, `module.exports`):** `measureUnits` (d, L4 dari kelompok sel terbanyak berasio panjang/kedalaman 2.3-3.1), `splitCells` (dua sisi menyatu -> belah; deretan -> pecah menurut kombinasi a x L4 + b x L3 dengan arsir menentukan urutan),
  `classifyCells` (kedalaman = d +-24%; 4ft = L4 +-11%; 3ft = L3 +-13% **berarsir**; End = 2d x d polos; sel berisi blok teks bukan rak), `groupRacks` (pasangan kolom = gondola G sisi L/R, End dipasang ke ujung, sisanya W),
  `inferMissingEnds` (End yang garis luarnya hilang: kedua sisi panjang + batas dalam >= 0.9, sisi luar < 0.5 -> `end-disimpulkan`), `recognize`, `recognitionMask`.
  **Kunci akurasi:** pengenalan memakai `out | lineDel` (garis dimensi yang dihapus tetap dihitung, teks tidak) - garis dimensi sering berimpit dengan batas end stop / tepi gondola. Dengan ini selisih total turun (L1 13 -> 1-3, L2 12 -> 7-8).
- **Tabel:** `detectTables` (kotak sedang di luar lantai; bisa menyatu dengan NOTE MARKS, tidak masalah), `parseTable` (toleran "70NOS", validasi sum(NOS x sqft) = TOTAL), `checkTable` (port cek_tabel.py), `readFloorTables` (OCR + cocokkan ke lantai menurut rentang-x).
- **Alamat:** `assignAddresses` + `toView` (rot none/cw/ccw/180). Lajur = rentang-x tampilan yang saling menumpuk; baris bergantian arah; gondola melingkar; dinding satu jalur searah jarum jam, segmen putus di pergantian sisi / celah > 1.6 x L4.
- **UI:** `STEPS` 7 langkah; `runTables`, `runClean`, `runRecognize`, `renderStageTable/Clean/Rack/Addr/Compare`, `renderSide`, `packFloor` (putar ke tampilan + potong + PNG <= 400 KB), `save` (menahan sampai tiap lantai dicentang "sudah dibandingkan"), hook uji `DenahConverter._state()`.
- **Backend:** lihat CHANGELOG (alamat pra-isi, kind/size, `maintEnsureRacks_` massal). **maintenance.js:** pesan + selisih tabel + tooltip.

### Hasil uji (angka)
- `recog-test.js` (Node, render PyMuPDF): L1 g4 24/24, g3 10/10, w4 10/11, w3 4/4, end 15/15; L2 g4 142/140, g3 24/24, w4 31/35, w3 14/16, end 40/40.
- Browser (render PDF.js, E2E): L1 selisih hanya w4 -2; L2 g4 +2, w4 -2, w3 -1 (end 40/40). Penyebab sisa: rak dinding terpotong/tertutup tangga (18x30), dinding MIRING kanan L2 (garis tidak H/V), dua sel di sisi tangga L2 terbaca sebagai gondola.
- `address-test.js` 17/17; `table-test.js` 25/25 (OCR nyata); `backend3-test.js` 18/18; `backend2-test.js` 20/20; `conv_v3.js ocr|offline` 17/17 masing-masing; `portal_v3.js` 13/13; `parity.js`, `tools-test.js` (22) tetap lulus.

## 11. Sisa pekerjaan / ide (tidak ada yang memblokir)
1. **Wajib oleh pemilik:** deploy ulang `backend/maintenance-backend.gs`; unggah `index.html`, `js/denah-converter.js`, `js/maintenance.js`; coba satu impor nyata di GitHub Pages (Tailwind asli; di sandbox tampilan tak bergaya) dan denah toko lain (hanya XLWU yang diuji).
2. **Rak dinding miring** (L2 kanan): perlu deteksi sudut dinding lalu putar wilayah itu sebelum `detect()`; sekarang harus ditambah manual (langkah 5, mode "Tambah").
3. **Arah putar default:** `frontRot` hanya menebak (portrait -> `cw`, landscape -> none). XLWU lantai 1 punya pintu di ATAS sehingga pengguna harus memilih "90° berlawanan" di langkah 6. Ide: OCR kata ENTRANCE/WINDOW (label satu baris, belum jadi kandidat OCR) untuk menentukan sisi depan otomatis.
4. **Arah lajur pertama** default: lantai 1 naik, lantai lain turun (dari skill); bisa dipilih. Pola segmen dinding (AW01...) memakai putus otomatis; skill mengizinkan pemilik mengatur lewat catatan (kolom catatan tersimpan di `meta.notes`, belum dipakai untuk memecah segmen).
5. Ambang `depthTol` 0.24 dan kelas ukuran dikalibrasi pada XLWU (rak miring 22 px lolos, OFFER BIN 23-24 px tidak) - tipis; denah dengan skala/gaya lain mungkin perlu "Hitung ulang" (langkah 4) atau koreksi manual.
6. Hasil di browser bisa beda +-1-2 rak dari uji Node. Belum ada ground-truth selain tabel gambar.

## 12. Cara menjalankan uji (harness ada di `handover_tests.zip` -> `sesi6/`, README di dalamnya)
`node recog-test.js`, `node address-test.js`, `node tools-test.js`, `node parity.js` (folder induk); `table-test.js`, `backend3-test.js`, `backend2-test.js`, `conv_v3.js ocr|offline`, `portal_v3.js` (folder sesi6, butuh `npm i pdfjs-dist@3.11.174 playwright tesseract.js@5 @tesseract.js-data/eng pngjs`).
Files changed: `js/denah-converter.js`, `js/maintenance.js`, `backend/maintenance-backend.gs`, `index.html` (?v), `docs/CHANGELOG.md`, `docs/MAINTENANCE_DASHBOARD.md`, `docs/ARCHITECTURE.md`, `docs/AI_HANDOFF.md`, handover ini. Not touched: `js/app.js`, `css/*`, `backend/ai-sop-backend.gs`, `backend/appsscript.json`.


## 13. Sesi v3.1 (JC2001)
Lihat entri teratas `docs/CHANGELOG.md`. Harness: `handover_tests.zip` -> `sesi7/`. Jangan menambahkan garis diagonal sebagai batas sel di `detect()` (merusak sel 3ft berarsir; sudah dicoba). Aturan "semua End tanpa gondola -> 3ft" juga sudah dicoba dan merusak XLWU.
Sisa: jenis rak JC2001 (end +4, dinding 4ft -4, gondola 3ft -2); arah putar otomatis; kolom catatan belum dipakai.
