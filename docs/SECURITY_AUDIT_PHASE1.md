# Audit Keamanan Portal-Drive — Fase 1

Tanggal pemeriksaan: 23 Desember 2026  
Repository: `candrairmawan-21/Portal-Drive`  
Branch audit: `security-migration` (dibuat dari `main`)  
Visibilitas repository: Public  
Keputusan arsitektur: satu domain Google Workspace; semua akun domain dapat masuk; otorisasi berbasis role; migrasi bertahap dengan pilot satu modul; target tanpa biaya tambahan.

## 1. Ruang lingkup dan batas audit

Pemeriksaan ini meninjau source code dan dokumentasi yang tersedia pada branch `main`. Audit belum memeriksa konfigurasi aktual di Google Apps Script Deployments, Script Properties, Google Drive, Google Sheets sharing/publishing, Admin Console, maupun riwayat Git lengkap. Karena itu, status konfigurasi cloud harus dikonfirmasi oleh pemilik project.

Tidak ada endpoint yang dinonaktifkan, sheet yang di-unpublish, kredensial yang diubah, atau file operasional yang dimigrasikan dalam audit ini. Perubahan layanan ditahan agar tidak memutus kegiatan operasional.

## 2. Ringkasan risiko

| ID | Risiko | Tingkat | Bukti source |
|---|---|---|---|
| SEC-01 | Login portal bukan autentikasi; daftar username dan role berada di frontend, tanpa verifikasi identitas | Kritis | `js/app.js` |
| SEC-02 | Password layanan eksternal ditanam langsung di JavaScript publik dan ditampilkan pada modal | Kritis | `js/app.js` |
| SEC-03 | Manifest Apps Script yang ada mengizinkan akses anonim dan eksekusi sebagai pemilik | Kritis | `backend/appsscript.json` |
| SEC-04 | Data Google Sheets dipublikasikan sebagai CSV dan dibaca langsung dari browser | Kritis | `js/app.js`, `js/dashboard.js`, `js/monitoring.js`, `js/sales-dashboard.js`, `docs/ARCHITECTURE.md` |
| SEC-05 | Backend Maintenance mempercayai `body.role` dari browser untuk menolak guest; role tersebut dapat dipalsukan | Kritis | `backend/maintenance-backend.gs` |
| SEC-06 | Backend Pengajuan menerima SC/TF, file upload, dan mengirim email tanpa autentikasi/otorisasi server-side yang terlihat pada entry point | Kritis | `backend/pengajuan-backend.gs` |
| SEC-07 | Backend SWIFT menerima prompt tanpa autentikasi; backend membaca pustaka SOP dan menggunakan kuota Gemini milik pemilik script | Tinggi | `backend/ai-sop-backend.gs` |
| SEC-08 | Monitoring menggunakan identitas dan role dari sessionStorage untuk filter tampilan; endpoint update perlu pemeriksaan otorisasi server-side | Tinggi | `js/monitoring.js` |
| SEC-09 | F003 mengirim `userRole` dari browser; backend sumber tidak tersedia di repository untuk diverifikasi | Tinggi / belum terverifikasi | `js/f003-builder.js`, README |
| SEC-10 | Endpoint Apps Script, Spreadsheet ID, dan tautan folder dapat ditemukan di source publik | Sedang sebagai eksposur metadata; menjadi kritis bila akses cloud terlalu terbuka | Beberapa file `js/` |
| SEC-11 | Backend resmi Upload PDF disebut di README tetapi `backend/Code.gs` tidak ada di branch yang diperiksa | Belum dapat dinilai | `README.md`, `backend/Code.gs` tidak ditemukan |

## 3. Temuan terperinci

### SEC-01 — Login frontend bukan autentikasi sungguhan
- `js/app.js` mendefinisikan `userDatabase` beserta username dan role.
- Form login hanya memeriksa apakah username ada di object tersebut; tidak meminta password atau membuktikan identitas akun Workspace.
- Nilai `portalLoggedIn`, `portalUser`, dan `portalRole` disimpan di `sessionStorage`.
- Fungsi pembatasan menu menggunakan role di browser. Pengguna dapat memodifikasi nilai tersebut melalui Developer Tools.
- Dampak: siapa pun yang dapat membuka portal berpotensi menyamar sebagai pengguna/role lain pada lapisan frontend. Ini bukan kontrol akses yang layak untuk data internal.

### SEC-02 — Password layanan eksternal berada di source publik
- `js/app.js` memuat password untuk tiga layanan eksternal melalui fungsi pembuka modal.
- Password juga ditampilkan ke layar dan dapat disalin.
- Dampak: siapa pun yang membaca repository publik dapat memperoleh nilai tersebut. Hapus dari source saja tidak cukup; pemilik layanan harus mengganti/merotasi password yang masih berlaku dan meninjau aktivitas akun terkait.
- Nilai password sengaja tidak dicantumkan dalam dokumen audit ini.

### SEC-03 — Manifest Apps Script membuka akses anonim
- `backend/appsscript.json` berisi `executeAs: USER_DEPLOYING` dan `access: ANYONE_ANONYMOUS`.
- Artinya manifest yang diperiksa mengizinkan deployment Web App tanpa autentikasi pengguna dan menjalankan operasi dengan identitas pemilik/deployer.
- Penting: satu manifest di repository tidak otomatis membuktikan konfigurasi setiap project Apps Script yang terpisah. Deployment aktif untuk setiap backend harus diperiksa langsung di Apps Script.
- Jangan mengubah konfigurasi deployment aktif secara massal sebelum pilot pengganti siap.

### SEC-04 — Pembacaan CSV Google Sheets bersifat publik
- `js/app.js`: sumber registry file menggunakan URL publish-to-web CSV.
- `js/dashboard.js`: sumber dashboard UPT menggunakan CSV.
- `js/monitoring.js`: sumber monitoring dan log menggunakan dua CSV berbeda.
- `js/sales-dashboard.js`: sumber Sales Intelligence menggunakan CSV.
- `docs/ARCHITECTURE.md` secara eksplisit menyebut pola baca CSV publik.
- Dampak: siapa pun yang memiliki URL dapat mencoba membaca data tanpa login portal. Menu tersembunyi tidak membatasi URL CSV.
- Tindakan nanti: inventarisasi setiap spreadsheet/GID, klasifikasikan data, buat backend terautentikasi, uji hasil, baru hentikan publikasi CSV secara bertahap.

### SEC-05 — Otorisasi Maintenance mempercayai role dari browser
- `backend/maintenance-backend.gs` menerima `user` dan `role` dalam payload.
- Entry point `doGet` dan `doPost` tidak menunjukkan pemeriksaan identitas Workspace sebelum memproses action.
- Fungsi simpan, upload, ubah denah, dan pembuatan toko memeriksa nilai role dari payload untuk menolak guest pada beberapa jalur. Nilai tersebut dapat dipalsukan.
- Dampak: jika deployment dapat diakses publik, pemanggil langsung dapat mencoba operasi dengan role buatan sendiri. Akses aktual ke data bergantung pada deployment dan izin script.
- Perlu middleware server-side yang memverifikasi identitas pengguna dan role dari sumber tepercaya, bukan payload.

### SEC-06 — Pengajuan SC/TF tidak memverifikasi identitas pada entry point
- `backend/pengajuan-backend.gs` menerima `type`, `email`, data pengajuan, dan file base64.
- `doPost` memvalidasi format dan duplikasi `requestId`, lalu menulis ke spreadsheet, mengunggah file, dan memanggil pengiriman email.
- Tidak terlihat autentikasi atau pemeriksaan domain/allowlist pada awal `doPost`.
- `requestId` hanya membantu deduplikasi, bukan membuktikan siapa pengirimnya. Field email dari browser juga tidak membuktikan identitas.
- Dampak: penyalahgunaan upload, data palsu, email, serta kuota Apps Script/Drive/Mail.

### SEC-07 — SWIFT dapat memakai pustaka SOP dan kuota Gemini tanpa autentikasi
- `backend/ai-sop-backend.gs` menyimpan API key Gemini melalui Script Properties, bukan di frontend; ini praktik yang benar dan perlu dipertahankan.
- Namun `doPost` menerima pertanyaan tanpa pemeriksaan identitas atau role.
- Backend membaca pustaka dokumen SOP dan memanggil Gemini menggunakan kuota milik project.
- Token diagnostik opsional pada `doGet` tidak melindungi endpoint chat `doPost`.
- Dampak: penyalahgunaan kuota dan kemungkinan ekstraksi informasi dari pustaka SOP melalui pertanyaan yang dibuat secara khusus.

### SEC-08 — Monitoring menggunakan role sisi klien
- `js/monitoring.js` memfilter tampilan dan mengirim identitas pengguna berdasarkan `sessionStorage`.
- Endpoint update Apps Script tertanam di frontend. Source yang tersedia belum membuktikan pemeriksaan otorisasi yang kuat pada backend endpoint tersebut.
- Backend update perlu ditemukan dan diperiksa langsung sebelum dinyatakan aman.

### SEC-09 — F003 belum dapat diaudit penuh
- `js/f003-builder.js` mengirim `userRole` di payload.
- README menyebut backend `backend/Code.gs`, tetapi file tersebut tidak ditemukan pada repository branch yang diperiksa.
- Source project Apps Script F003 harus diminta/ditemukan untuk memeriksa autentikasi, validasi, izin Drive/Sheets, dan pembatasan upload.

### SEC-10 — Endpoint dan ID cloud terlihat
- URL Apps Script, Spreadsheet ID, dan tautan folder Drive ditemukan pada beberapa file frontend/dokumentasi.
- URL endpoint dan ID bukan pengganti autentikasi; menyembunyikannya tidak cukup untuk mengamankan layanan.
- Risiko aktual ditentukan oleh siapa yang boleh mengakses deployment, spreadsheet, dan folder terkait.

## 4A. Pembaruan H-01 — 23 Desember 2026

Pemilik Portal-Drive menyatakan tidak memiliki akses administrator ke tiga layanan eksternal yang password-nya tertanam pada frontend. Pada branch `security-migration`, nilai password dan modal tampil/salin password telah dihapus dari `js/app.js` dan `index.html`; tautan layanan tetap dipertahankan agar menu membuka layanan tujuan secara langsung.

Penghapusan dari file terbaru **tidak** merotasi password lama dan **tidak** menghapus nilai dari riwayat Git. Rotasi harus diminta kepada administrator/pemilik masing-masing layanan. Riwayat Git publik juga masih perlu diperiksa.

Status H-01: penghapusan dari source terbaru selesai pada branch kerja; rotasi oleh pemilik layanan dan pemeriksaan Git history masih tertunda.

## 4. Tindakan darurat yang direkomendasikan

Urutan berikut disarankan sebelum migrasi kode:

1. **Rotasi password layanan eksternal** yang tertanam di `js/app.js`. Konfirmasi pemilik layanan dan pastikan password baru tidak dimasukkan kembali ke repository.
2. **Periksa deployment aktif satu per satu**: Maintenance, Pengajuan, SWIFT, Monitoring update, F003/Official IT Report, serta backend lain. Catat URL, pemilik, execute-as, siapa yang memiliki akses, project ID, dan tanggal deployment. Jangan kirim secret/token ke chat atau repository.
3. **Inventarisasi seluruh CSV publish-to-web**: nama spreadsheet, tab/GID, klasifikasi data, pemilik, siapa yang dapat melihat, dan apakah data masih dibutuhkan.
4. **Periksa sharing Google Sheets dan Drive**: identifikasi `Anyone`, `Anyone with the link`, dan `Domain with link`; jangan cabut akses sebelum dampaknya dipetakan.
5. **Periksa GitHub Secret Scanning dan Push Protection**, lalu lakukan pemeriksaan riwayat Git. Jika secret pernah ter-commit, rotasi/revoke dahulu; menghapus file atau commit terbaru tidak membuat secret lama aman.
6. **Temukan source backend F003 dan Monitoring update** yang belum tersedia untuk audit.
7. **Siapkan salinan/backup konfigurasi** dan catatan deployment sebelum perubahan akses.

## 5. Informasi yang perlu diverifikasi langsung oleh pemilik Workspace

| Area | Pemeriksaan | Status |
|---|---|---|
| Apps Script | Deployment aktif tiap project: Execute as, Who has access, versi, pemilik | Menunggu pemeriksaan cloud |
| Apps Script | Script Properties: API key Gemini, ADMIN_TOKEN, ID folder/sheet; jangan membagikan nilainya | Menunggu pemeriksaan cloud |
| Sheets | Semua publish-to-web CSV, permission file, tab yang berisi data personal/operasional | Menunggu inventaris |
| Drive | Folder SOP, file upload SC/TF, folder Maintenance, arsip, sharing eksternal | Menunggu pemeriksaan |
| Workspace | Pastikan akun seluruh pengguna berada pada domain perusahaan yang sama dan kebijakan akses aplikasi mengizinkan Apps Script | Keputusan pengguna: same domain; validasi admin menunggu |
| GitHub | Secret scanning, push protection, branch protection, collaborator access, history scan | Menunggu pemeriksaan pengaturan |
| F003 | Source Apps Script asli yang menangani submit | Belum tersedia di repository |

## 6. Rencana pilot setelah Fase 1

Tidak ada modul yang dipilih atau dimigrasikan dalam dokumen audit ini. Setelah inventaris dan pemeriksaan deployment selesai, pilih satu modul pilot berdasarkan kombinasi: sensitivitas data, jumlah pengguna, risiko perubahan operasional, dan kemudahan rollback.

Arsitektur target:
1. Frontend GitHub Pages tetap publik dan tidak menyimpan secret atau data internal.
2. Pengguna diverifikasi melalui identitas Google Workspace domain perusahaan.
3. Backend memverifikasi email/domain dan status pengguna di server.
4. Role dan cakupan data diambil dari registry pengguna privat, bukan dari browser.
5. Backend menerapkan autentikasi, otorisasi per action, validasi payload, pembatasan ukuran/jenis file, rate limit, dan audit log.
6. Data Sheets/Drive tidak lagi dipublikasikan sebagai CSV; perpindahan dilakukan setelah jalur backend pilot teruji.

## 7. Kriteria selesai Fase 1

- [ ] Seluruh deployment Apps Script aktif telah diinventarisasi.
- [ ] Seluruh spreadsheet CSV publish-to-web telah diinventarisasi dan diklasifikasikan.
- [ ] Sharing Drive/Sheets telah dipetakan.
- [ ] Password layanan yang terekspos telah dirotasi.
- [ ] GitHub secret scanning/history review selesai dan setiap secret yang terpapar telah dirotasi.
- [ ] Source F003 dan Monitoring update telah ditemukan dan diperiksa.
- [ ] Backup dan prosedur rollback tersedia.
- [ ] Modul pilot disepakati.

**Status Fase 1: audit source code awal selesai; audit cloud dan tindakan darurat masih berjalan.** Jangan menyatakan Portal-Drive aman sebelum seluruh pemeriksaan tertunda diselesaikan.
