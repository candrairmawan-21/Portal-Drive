# HANDOVER — Menu Pengajuan (Pengajuan SC & Initiative TF)

> Dokumen ini adalah **sumber kebenaran** untuk fitur Pengajuan. Ditulis supaya
> AI/developer lain bisa melanjutkan kalau sesi sebelumnya kena limit.
> **Selalu perbarui bagian "STATUS" dan "LOG SESI" setiap selesai satu bagian kerja.**
> Baca juga `docs/AI_HANDOFF.md` (aturan umum repo) sebelum menulis kode.

---

## 0. PLAN SESI 2 (baca ini dulu; menggantikan §2.1 dan §7 bila berbeda)

Script email sudah diterima: Pengajuan SC.gs, Get Email Thread.gs, Reminder.gs, Pengajuan tf.gs.

**Keputusan:** `pengajuan-backend.gs` ditempel ke project Apps Script yang TERIKAT spreadsheet gabungan
(bukan standalone), supaya bisa memanggil `sendSCEmail_()` langsung. Web App di-deploy dari project itu.
`onFormSubmit` Google Form lama tetap jalan.

| Bagian | Isi | Status |
|---|---|---|
| B0 | Plan + handover | selesai |
| B1 | Backend: folder Drive (R2), panggil email SC/TF, buang konstanta bentrok | selesai |
| B2 | `Email_TF.gs` (adaptasi Pengajuan tf.gs untuk tab `TF Responses` / `TF Log`) | selesai (uji mock) |
| B3 | `js/pengajuan.js`: tampilkan peringatan bila `emailSent:false`, isi URL Web App, naikkan versi | sebagian: peringatan + versi selesai; URL menunggu pemilik (deploy dulu) |
| B4 | Pemilik: deploy + uji kirim nyata (SC dan TF), cek thread ID dan reminder | belum |

### Cara pasang (B4)
1. Buka spreadsheet gabungan > Extensions > Apps Script (project yang berisi Pengajuan SC.gs).
2. Tambah file `Backend.gs` (isi `backend/pengajuan-backend.gs`) dan `Email_TF.gs`. JANGAN tempel `Pengajuan tf.gs` asli ke sini (nama konstanta bentrok, menunjuk tab SC).
3. Timezone project `Asia/Jakarta`. Jalankan `testSetup()`; akun harus bisa EDIT kedua folder Drive.
4. Deploy > Web app (Execute as Me, access Anyone), salin URL `/exec` untuk B3.
5. Cek header `TF Log` = 17 kolom seperti di `tulisLog()`.
6. Trigger harian `dailyMaintenance` (opsional): menghapus baris TF berstatus Done (kolom J), log, dan file > 7 hari. Cek dulu apakah Recap masih butuh data itu.
7. Jalankan `setupAllTriggers()` bila trigger thread ID + reminder belum ada.

Belum diuji ke Google asli. Uji mock: gabungan 5 file .gs termuat tanpa bentrok, `kirimEmailTF_` mengirim email; jalur email SC belum dijalankan.
Update: uji mock alur penuh `doPost` LULUS (email SC + lampiran, email TF, dedup requestId, email gagal -> `emailSent:false` dan baris tetap tersimpan).
Catatan keamanan: URL Web App ada di repo publik dan bisa memicu email; pertimbangkan token / batas kirim.
Belum ada: reminder dan thread ID untuk TF (memang tidak ada di script lama).

---

### Revisi form (sesi 2)
Label "Email Submitter"; nama toko bisa diisi manual (Database tetap diutamakan); link template Excel SC/TF di form.
Berubah: `index.html`, `js/pengajuan.js` (?v20261223d), `backend/pengajuan-backend.gs` (perlu New version). URL Web App di `js/pengajuan.js` harus diisi ulang bila file ditimpa.

---

## 1. Tujuan

Tambah menu sidebar **Pengajuan** dengan dua sub menu:

| Sub menu | View id | Pengganti Google Form |
|---|---|---|
| **Pengajuan SC** | `pengajuan-sc` | "Upload SC Request to BM/DM" |
| **Initiative TF** | `pengajuan-tf` | "Pengajuan TF inisiatif" |

Syarat dari pemilik repo:
- Form **dibangun langsung di repo** (HTML + JS), BUKAN embed iframe / link Google Form.
- Setiap submit **direkap ke Google Sheet** (satu spreadsheet gabungan, lihat §3).
- Pengerjaan dipecah per bagian bila tidak cukup satu sesi; `.md` ini selalu diperbarui.

---

## 2. Keputusan arsitektur (jangan diubah tanpa alasan)

1. **Backend = Apps Script Web App TERPISAH** `backend/pengajuan-backend.gs`
   (pola sama dengan `maintenance-backend.gs` dan `ai-sop-backend.gs`).
   Alasan: tidak menyentuh backend lain yang sudah stabil. Frontend memanggilnya via
   `fetch` POST `Content-Type: text/plain` (simple request, tanpa preflight CORS).
2. **Menulis ke sheet respons yang SUDAH ADA, bukan sheet baru.** Tab respons lama
   berisi ARRAYFORMULA + tab Recap/Helper yang bergantung padanya. Script hanya menulis
   kolom input; kolom rumus **tidak boleh disentuh** (§3).
3. **JANGAN pakai `appendRow()`.** ARRAYFORMULA membuat "last row" = baris paling bawah
   sheet, jadi `appendRow()` menulis jauh di bawah data. Baris berikutnya dicari dari
   kolom A yang terakhir terisi (`nextRow_()`).
4. **Nama toko selalu diambil dari tab `Database` di server**, bukan dari isian browser.
   Dengan begitu kolom "Match/Status Check" selalu cocok.
5. **File diunggah ke Google Drive oleh script**, URL disimpan dengan format yang sama
   seperti Google Form: `https://drive.google.com/open?id=<ID>` (rumus/script lain
   mengandalkan format itu).
6. **Submenu memakai pola flyout** yang sama dengan RTM Center / JAWARA Center
   (panel dipindah ke `<body>`, class `rtm-flyout-panel` / `rtm-visible`). Logika flyout
   Pengajuan ada di `js/pengajuan.js` (IIFE), BUKAN menyalin blok di `app.js`.
7. **Anti dobel kirim:** browser membuat `requestId`, server menyimpannya 10 menit di
   `CacheService`; kirim ulang dengan `requestId` sama mengembalikan hasil lama.
8. Menu disembunyikan untuk role `guest` (guest hanya boleh F003). Role `staff`
   (akun toko `jcXXXX`) dan `admin` melihat menu ini.

---

## 3. Fakta spreadsheet (terverifikasi 2026-12-23)

Spreadsheet gabungan: **"Upload SC Request to BM/DM (Responses)"**
ID: `17Zl4Pekc4OhtfBwtdGX8FetPtzfXwKL4qPNVuFJy9ps`

| Tab | gid | Dipakai untuk |
|---|---|---|
| `Form Responses 1` | 148543463 | Respons **Pengajuan SC** |
| `TF Responses` | 170263609 | Respons **Initiative TF** (salinan dari spreadsheet TF lama) |
| `Database` | 843535366 | Master toko: A Store Code, B Store Name, C Email Toko, D Email ABM, E Email BM, F Nama ABM, G Nama BM |
| `Log`, `TF Log`, `Recap`, `Link`, `Helper_Weekly_SC` | — | Dipakai automasi/rekap lama. **Jangan diubah.** |

### 3.1 `Form Responses 1` (SC) — script menulis **A:F saja**

| Kol | Header | Sumber |
|---|---|---|
| A | Timestamp | script (`new Date()`) |
| B | Email Address | isian form |
| C | Store Code | isian form (dipilih dari Database) |
| D | Store Name | script, lookup Database |
| E | Upload File SC | script, URL Drive |
| F | Jenis SC yang diajukan? | isian form: `Regular`, `VIP-A`, `VIP-B`, `VIP-C`, `VIP-D` |
| G,H,I | Column 1 / Email Toko / Email BM | **ARRAYFORMULA di G2,H2,I2 — JANGAN TULIS** |
| J | Submitted to BSD | manual |
| K,L,M | GMAIL_THREAD_ID / REMINDER COUNT / DATE REMINDER | diisi script email lama — **JANGAN TULIS** |

### 3.2 `TF Responses` — script menulis **A:H saja**

| Kol | Header | Sumber |
|---|---|---|
| A | Timestamp | script |
| B | Email Address | isian form |
| C | Store Code Sender | isian form |
| D | Store Code Receiver | isian form |
| E | Upload file transfer | script, URL Drive |
| F | Tanggal tugasan dan nama tugasan | lihat §3.3 |
| G | Store Name Sender | script, lookup Database |
| H | Store Name Receiver | script, lookup Database |
| I | Status Check Store | **ARRAYFORMULA di I2 — JANGAN TULIS** |
| J–L | Status request to BSD / Reminder / Date update from BSD | manual |
| M | Filename | **ARRAYFORMULA di M2** (= C & G & " TF " & D & H & F) — JANGAN TULIS |
| N–R | RO / Adj / IB Number, Check on ERP (checkbox) | manual |

### 3.3 Format kolom F (TF) — PENTING

Data asli campuran. Kolom F = **tanggal `yyyymmdd`, opsional diikuti nama tugasan**:
`20260703` (angka), `20260930 XMAS`, `20260812 - NEARBY UNIVERSITY`, `20260922 SERBU 5000`.
Form portal memisahkan jadi dua input (tanggal + nama tugasan opsional). Disimpan:
- tanpa nama → **angka** `20260703`
- dengan nama → teks `"20260930 XMAS"` (tanggal, satu spasi, nama huruf besar)

Script email lama memakai F untuk nama file lampiran, jadi **jangan buang nama tugasan**.

### 3.4 Catatan operasional sheet

- `TF Responses` rowCount = tepat 56 (header + 55 data). Saat penuh, `writeRow_()`
  menambah 10 baris (`insertRowsAfter`). ARRAYFORMULA memakai range terbuka (`C2:C`),
  jadi ikut meluas.
- Kolom timestamp: format angka disalin dari baris sebelumnya.

---

## 4. ⚠️ RISIKO YANG MASIH TERBUKA

**R1 — Script email otomatis tidak terpicu.** Tab `Log` / `TF Log` + kolom
`GMAIL_THREAD_ID`, `REMINDER COUNT` membuktikan ada Apps Script *terikat spreadsheet*
yang mengirim email ke toko/ABM/BM. Script itu:
- untuk SC: terikat ke spreadsheet gabungan ini (kemungkinan trigger `onFormSubmit` atau time-driven);
- untuk TF: **masih terikat ke spreadsheet TF LAMA** (ID `1FLdgxpKaUnbqdgBhBLoKlylXfUy_oRhwDGjogza97g0`),
  tidak ikut tersalin saat tab disalin.

Baris yang ditulis script portal **tidak memicu trigger `onFormSubmit`**
(trigger itu hanya untuk Google Form). Akibatnya email otomatis bisa tidak terkirim untuk
pengajuan dari portal. **Perlu isi kedua script email** (Extensions → Apps Script di
masing-masing spreadsheet) untuk digabung/dipanggil dari `pengajuan-backend.gs`.
Sampai itu ada, tulis di laporan akhir bahwa ini belum teratasi.

**R2 — Folder Drive** (`SC_FOLDER_ID`, `TF_FOLDER_ID`) belum diketahui; default: folder
dibuat otomatis di root Drive pemilik script.

**R3 — Verifikasi email tidak ada** (Google Form mengumpulkan email akun login; portal
hanya input manual). Dicatat, tidak ditangani.

---

## 5. PLAN BERTAHAP

| # | Bagian | Isi | File |
|---|---|---|---|
| P0 | Plan + handover | dokumen ini | `docs/HANDOVER_PENGAJUAN.md` |
| P1 | Backend | `pengajuan-backend.gs` + uji dengan mock Apps Script | `backend/pengajuan-backend.gs` |
| P2 | Frontend | sidebar flyout, 2 section form, `pengajuan.js`, patch `app.js`, uji jsdom | `index.html`, `js/app.js`, `js/pengajuan.js` |
| P3 | Dokumentasi | CHANGELOG, ARCHITECTURE, README, AI_HANDOFF, status dokumen ini | `docs/*`, `README.md` |
| P4 | Paket serah | folder file berubah + zip | `/mnt/user-data/outputs/` |
| P5 | **Oleh pemilik repo** | deploy Web App, isi `PENGAJUAN_WEB_APP_URL`, uji kirim nyata, migrasi script email (R1) | — |

### STATUS (perbarui!)

- [x] P0 plan + handover
- [x] P1 backend (`backend/pengajuan-backend.gs`, 16 uji mock Apps Script lulus; belum diuji ke Google asli)
- [x] P2 frontend (`index.html`, `js/app.js`, `js/pengajuan.js`; 20 uji integrasi jsdom dengan `switchView` asli lulus)
- [x] P3 dokumentasi (CHANGELOG, ARCHITECTURE, README, AI_HANDOFF)
- [x] P4 paket serah (`Portal-Drive-pengajuan-v2.zip`, hanya file yang berubah; belum di-push ke GitHub)
- [ ] P5 deploy & uji nyata oleh pemilik repo
- [ ] R1 migrasi script email (menunggu isi script dari pemilik repo)

---

## 6. Konvensi repo yang harus diikuti

- Tanpa build step. Satu global scope untuk semua `js/*.js` → bungkus modul baru dalam IIFE.
- Tag script di `index.html` memakai query versi: `js/xxx.js?v20261223`. Naikkan versi tiap
  file yang berubah (cache GitHub Pages).
- `index.html` ±1,8 MB, **CRLF/LF harus dipertahankan**: edit dengan `io.open(..., newline='')`
  dan string-replace berjangkar yang dicek unik (`count == 1`). Jangan format ulang file.
- `switchView()` di `js/app.js`: setiap view butuh (1) id di `allSections`, (2) elemen
  `section-<view>`, (3) cabang `else if (view === ...)`. View yang tidak ada section-nya
  dipulihkan ke `home` saat reload (`viewExists`).
- Setiap perubahan kode di repo **wajib** menyertakan `docs/AI_HANDOFF.md` yang diperbarui
  dan penjelasan "Files changed / Not touched" kepada pemilik repo.

---

## 7. Cara deploy backend (untuk P5)

1. https://script.google.com → New project (standalone) → tempel `backend/pengajuan-backend.gs`.
2. Project Settings → centang "Show appsscript.json" → `timeZone` = `Asia/Jakarta`.
3. Jalankan `testSetup()` sekali (beri izin Drive + Spreadsheet). Akun harus punya akses EDIT
   ke spreadsheet gabungan.
4. Deploy → New deployment → Web app → Execute as **Me**, access **Anyone** → salin URL `/exec`.
5. Isi `PENGAJUAN_WEB_APP_URL` di `js/pengajuan.js`, naikkan versi query di `index.html`, push.
6. Setelah mengubah script: Deploy → Manage deployments → Edit → **New version**.

---

## 8. LOG SESI

- **2026-12-23 (sesi 1)** — Bagian P0 selesai. Ditemukan: (a) repo terbaru sudah punya
  menu Layout Toko/maintenance, pola flyout RTM/JAWARA; (b) kolom F TF berisi tanggal +
  nama tugasan (versi draf sebelumnya salah membuangnya — sudah dikoreksi di desain);
  (c) respons SC dan TF kini di satu spreadsheet (tab `TF Responses` = salinan).
- **2026-12-23 (sesi 1)** — P1 selesai: backend menulis ke spreadsheet gabungan
  (`SC_SHEET_NAME`/`TF_SHEET_NAME`), kolom F TF = tanggal + nama tugasan opsional,
  dedup `requestId`, penambahan baris saat tab penuh. Lanjut ke P2 (frontend).
- **2026-12-23 (sesi 1, lanjutan)** — P2 + P3 selesai. Frontend: flyout "Pengajuan" (Pengajuan SC, Initiative TF),
  dua form di repo, prefill kode toko dari akun login `jcXXXX`, pratinjau kolom F TF, lazy-load daftar toko.
  Menunggu P4 (paket serah) lalu P5 oleh pemilik repo. **Cara uji ulang:** lihat §9.

---

## 9. Cara menguji (tanpa Google)

Uji memakai jsdom + mock Apps Script (tidak ikut repo). Yang diuji dan harus tetap lulus:
- Backend: baris SC -> `Form Responses 1` hanya A:F; baris TF -> `TF Responses` A:H; kolom F TF angka/teks;
  `insertRowsAfter` saat tab penuh; dedup `requestId`; semua request invalid TIDAK menulis ke sheet.
- Frontend: `switchView('pengajuan-sc'|'pengajuan-tf')` menampilkan section yang benar, menyorot menu,
  tidak ada request ke backend sebelum menu dibuka, payload benar, guest tidak melihat menu.
Uji nyata ke Google hanya bisa setelah P5 (deploy).
