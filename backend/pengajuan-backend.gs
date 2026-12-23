/* ==========================================================================
   PENGAJUAN SC & INITIATIVE TF - MR.DIY  (Backend Google Apps Script)

   Menggantikan Google Form "Upload SC Request to BM/DM" dan
   "Pengajuan TF inisiatif". Form di portal (menu Pengajuan) mengirim data ke
   Web App ini, lalu script:
     1. menyimpan file yang diunggah ke folder Google Drive,
     2. menulis SATU BARIS BARU ke spreadsheet rekap gabungan:
          - Pengajuan SC  -> tab "Form Responses 1"
          - Initiative TF -> tab "TF Responses"
        sehingga tab Recap / Helper / Log / rumus yang sudah ada tetap berjalan.

   Dokumen lengkap + status pengerjaan: docs/HANDOVER_PENGAJUAN.md

   CARA PASANG: tempel sebagai file baru di project Apps Script spreadsheet
   gabungan, bersama Pengajuan SC.gs, Get Email Thread.gs, Reminder.gs dan
   Email_TF.gs. Lihat docs/HANDOVER_PENGAJUAN.md bagian 0 dan 7.

   KOLOM FORMULA / MANUAL TIDAK DISENTUH
   - SC ("Form Responses 1"): script hanya menulis A:F. G:I = ARRAYFORMULA,
     J = manual, K:M = diisi script email lama.
   - TF ("TF Responses"): script hanya menulis A:H. I (Status Check) dan
     M (Filename) = ARRAYFORMULA, J:L dan N:R = manual.
   - Baris berikutnya dicari dari kolom A yang terakhir terisi, BUKAN
     appendRow(): ARRAYFORMULA membuat "last row" sheet = baris paling bawah,
     sehingga appendRow() akan menulis jauh di bawah data.

   Baris dari portal tidak memicu onFormSubmit, jadi email dipanggil langsung.
   ========================================================================== */

/* ------------------------------ KONFIGURASI ------------------------------ */

// Satu spreadsheet gabungan "Upload SC Request to BM/DM (Responses)".
// SPREADSHEET_ID dideklarasikan di "Pengajuan SC.gs" (satu project).

const SC_SHEET_NAME = "Form Responses 1";   // gid 148543463 - respons Pengajuan SC
const TF_SHEET_NAME = "TF Responses";       // gid 170263609 - respons Initiative TF
const DATABASE_SHEET_NAME = "Database";     // A = Store Code, B = Store Name

// Folder tujuan file unggahan. Isi dengan ID folder Drive yang sudah ada
// (bagian akhir URL folder). Kalau dikosongkan, folder dibuat otomatis di
// root Drive pemilik script dengan nama pada FOLDER_NAME_*.
const SC_FOLDER_ID = "1xUT5wIRPdhRNlYdIqHGoIEdXaWAS53GYxmThx12JHlUjUBphE7-eVFnkytAvhPsSvGrjjV4m";
const TF_FOLDER_ID = "1AFkCEEIEhuhQKelBpt36b-3YZdCAr7OsaOC-yK5oekO9eqWIS9UnSpcrR6n19umLu0xiDsHa";
const FOLDER_NAME_SC = "Portal Pengajuan SC (Uploads)";
const FOLDER_NAME_TF = "Portal Pengajuan TF (Uploads)";

const JENIS_SC_OPTIONS = ["Regular", "VIP-A", "VIP-B", "VIP-C", "VIP-D"];
const MAX_FILE_BYTES = 10 * 1024 * 1024;   // batas file asli 10 MB (base64 di kirim ~13 MB)
const ALLOWED_EXT = ["xlsx", "xls", "csv"]; // ubah bila SC/TF boleh format lain
const SHARE_FILE_WITH_DOMAIN = true;        // link file bisa dibuka siapa pun di domain Workspace (gagal diam-diam kalau bukan Workspace)

const STORE_CACHE_SECONDS = 6 * 60 * 60;
const DEDUP_CACHE_SECONDS = 10 * 60;

/* ------------------------------ ENTRY POINT ------------------------------ */

// GET ?action=stores -> daftar toko untuk dropdown/auto-isi nama di portal.
function doGet(e) {
  try {
    const action = e && e.parameter ? e.parameter.action : "";
    if (action === "stores") return json_({ ok: true, stores: getStores_() });
    return json_({ ok: true, service: "pengajuan-backend", actions: ["stores"] });
  } catch (err) {
    console.error("doGet gagal: " + errMessage_(err));
    return json_({ ok: false, error: errMessage_(err) });
  }
}

// POST (Content-Type text/plain agar tidak kena preflight CORS) body JSON:
// { type: "SC"|"TF", requestId, email, ... , file: {name, mimeType, base64} }
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const body = JSON.parse(e.postData.contents);
    const type = String(body.type || "").toUpperCase();
    if (type !== "SC" && type !== "TF") throw userError_("Jenis pengajuan tidak dikenal.");

    // Anti dobel kirim (klik ganda / retry jaringan) berdasarkan requestId dari browser.
    const cache = CacheService.getScriptCache();
    const dedupKey = "req_" + String(body.requestId || "");
    if (body.requestId) {
      const prev = cache.get(dedupKey);
      if (prev) return json_(Object.assign({ duplicate: true }, JSON.parse(prev)));
    }

    // Validasi SEBELUM mengunggah apa pun ke Drive.
    const data = type === "SC" ? validateSC_(body) : validateTF_(body);

    if (!lock.tryLock(30000)) throw userError_("Server sedang sibuk, coba lagi beberapa detik lagi.");

    const file = saveUploadedFile_(type, body.file, data.fileBaseName);
    const row = type === "SC" ? writeSC_(data, file) : writeTF_(data, file);

    const result = { ok: true, type: type, row: row, fileUrl: file.url };
    if (body.requestId) cache.put(dedupKey, JSON.stringify(result), DEDUP_CACHE_SECONDS);
    lock.releaseLock(); // email dikirim di luar lock agar tidak menahan kiriman lain

    result.emailSent = sendPortalEmail_(type, data, file, row);
    if (body.requestId) cache.put(dedupKey, JSON.stringify(result), DEDUP_CACHE_SECONDS);
    return json_(result);
  } catch (err) {
    console.error("doPost gagal: " + errMessage_(err) + "\n" + (err && err.stack ? err.stack : ""));
    return json_({ ok: false, error: err && err.isUserError ? err.message : "Gagal menyimpan pengajuan: " + errMessage_(err) });
  } finally {
    try { lock.releaseLock(); } catch (x) { /* belum memegang lock */ }
  }
}

/* --------------------------------- EMAIL --------------------------------- */

// Data sudah tersimpan, jadi email gagal TIDAK menggagalkan pengajuan.
function sendPortalEmail_(type, d, file, row) {
  try {
    if (type === "SC") {
      sendSCEmail_({ timestamp: new Date(), storeCode: d.storeCode, storeName: d.storeName,
                     jenisSC: d.jenisSC, fileUrl: file.url }, false);
    } else {
      kirimEmailTF_(row);
    }
    return true;
  } catch (err) {
    console.error("Email " + type + " baris " + row + " gagal: " + errMessage_(err));
    return false;
  }
}

/* ------------------------------- VALIDASI -------------------------------- */

function validateSC_(b) {
  const email = cleanEmail_(b.email);
  const store = requireStore_(b.storeCode, "Store Code", b.storeName);
  const jenis = String(b.jenisSC || "").trim();
  if (JENIS_SC_OPTIONS.indexOf(jenis) === -1) throw userError_("Jenis SC tidak valid.");
  checkFile_(b.file);
  return {
    email: email,
    storeCode: store.code,
    storeName: store.name, // selalu dari Database, bukan dari isian browser
    jenisSC: jenis,
    fileBaseName: store.code + " " + store.name + " SC " + jenis + " " + Utilities.formatDate(new Date(), "Asia/Jakarta", "yyyyMMdd-HHmm")
  };
}

function validateTF_(b) {
  const email = cleanEmail_(b.email);
  const sender = requireStore_(b.senderCode, "Store Code Sender", b.senderName);
  const receiver = requireStore_(b.receiverCode, "Store Code Receiver", b.receiverName);
  if (sender.code === receiver.code) throw userError_("Store Sender dan Receiver tidak boleh sama.");
  const tgl = String(b.tanggalTugasan || "").trim();
  if (!/^\d{8}$/.test(tgl)) throw userError_("Tanggal tugasan harus format yyyymmdd.");
  const y = +tgl.slice(0, 4), m = +tgl.slice(4, 6), d = +tgl.slice(6, 8);
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) throw userError_("Tanggal tugasan tidak valid.");
  // Nama tugasan opsional. Hilangkan karakter yang tidak lazim di nama file / sheet.
  const nama = String(b.namaTugasan || "").replace(/[\r\n\t\\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().toUpperCase();
  if (nama.length > 60) throw userError_("Nama tugasan maksimal 60 karakter.");
  // Kolom F sheet TF: "yyyymmdd" (angka) bila tanpa nama, "yyyymmdd NAMA" (teks) bila ada nama.
  const tugasanLabel = nama ? tgl + " " + nama : tgl;
  checkFile_(b.file);
  return {
    email: email,
    senderCode: sender.code, senderName: sender.name,
    receiverCode: receiver.code, receiverName: receiver.name,
    tanggalTugasan: nama ? tugasanLabel : Number(tgl),
    // Sama dengan rumus kolom M ("Filename") di sheet TF.
    fileBaseName: sender.code + " " + sender.name + " TF " + receiver.code + " " + receiver.name + " " + tugasanLabel
  };
}

function cleanEmail_(v) {
  const s = String(v || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) throw userError_("Email tidak valid.");
  return s;
}

function requireStore_(code, label, manualName) {
  const c = String(code || "").trim().toUpperCase();
  if (!c) throw userError_(label + " wajib diisi.");
  const store = getStores_().filter(function (s) { return s.code === c; })[0];
  if (store) return store; // nama dari Database diutamakan
  // Cadangan: nama diisi manual. Karakter dibatasi agar aman untuk sheet, email, dan nama file.
  const name = String(manualName || "").toUpperCase().replace(/[^A-Z0-9 .()&-]/g, " ").replace(/\s+/g, " ").replace(/^[- ]+/, "").trim().slice(0, 60);
  if (!/^[A-Z]{2}\d{4}$/.test(c) || !name) throw userError_(label + " '" + c + "' tidak ada di Database. Periksa kodenya dan isi nama toko.");
  return { code: c, name: name };
}

function checkFile_(f) {
  if (!f || !f.base64 || !f.name) throw userError_("File wajib diunggah.");
  const ext = String(f.name).split(".").pop().toLowerCase();
  if (ALLOWED_EXT.indexOf(ext) === -1) throw userError_("Format file harus: " + ALLOWED_EXT.join(", ") + ".");
  // Perkiraan ukuran asli dari panjang base64 (3 byte per 4 karakter).
  if (f.base64.length * 0.75 > MAX_FILE_BYTES) throw userError_("Ukuran file maksimal " + (MAX_FILE_BYTES / 1048576) + " MB.");
}

/* ------------------------------ DATABASE TOKO ---------------------------- */

function getStores_() {
  const cache = CacheService.getScriptCache();
  const cached = cache.get("stores_v1");
  if (cached) return JSON.parse(cached);

  const sh = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(DATABASE_SHEET_NAME);
  if (!sh) throw new Error("Tab '" + DATABASE_SHEET_NAME + "' tidak ada di spreadsheet rekap.");
  const rows = sh.getRange(2, 1, Math.max(sh.getLastRow() - 1, 1), 2).getValues();
  const stores = [];
  rows.forEach(function (r) {
    const code = String(r[0] || "").trim().toUpperCase();
    const name = String(r[1] || "").trim().toUpperCase();
    if (code && name) stores.push({ code: code, name: name });
  });
  stores.sort(function (a, b) { return a.code < b.code ? -1 : 1; });
  cache.put("stores_v1", JSON.stringify(stores), STORE_CACHE_SECONDS);
  return stores;
}

// Jalankan manual bila Database toko berubah dan ingin langsung terlihat di portal.
function clearStoreCache() {
  CacheService.getScriptCache().remove("stores_v1");
}

/* ------------------------------- FILE DRIVE ------------------------------ */

function getUploadFolder_(type) {
  const id = type === "SC" ? SC_FOLDER_ID : TF_FOLDER_ID;
  if (id) return DriveApp.getFolderById(id);
  const name = type === "SC" ? FOLDER_NAME_SC : FOLDER_NAME_TF;
  const it = DriveApp.getFoldersByName(name);
  return it.hasNext() ? it.next() : DriveApp.createFolder(name);
}

function saveUploadedFile_(type, f, baseName) {
  const ext = String(f.name).split(".").pop().toLowerCase();
  const bytes = Utilities.base64Decode(f.base64);
  const blob = Utilities.newBlob(bytes, f.mimeType || "application/octet-stream", baseName + "." + ext);
  const file = getUploadFolder_(type).createFile(blob);
  if (SHARE_FILE_WITH_DOMAIN) {
    try { file.setSharing(DriveApp.Access.DOMAIN_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { /* bukan Workspace / dibatasi admin */ }
  }
  // Format URL sama persis dengan yang dihasilkan Google Form, supaya rumus/script lain tetap cocok.
  return { id: file.getId(), url: "https://drive.google.com/open?id=" + file.getId() };
}

/* ----------------------------- TULIS KE SHEET ---------------------------- */

// Baris kosong pertama setelah data terakhir di kolom A (abaikan ARRAYFORMULA di kolom lain).
function nextRow_(sh) {
  const colA = sh.getRange(1, 1, sh.getMaxRows(), 1).getValues();
  let last = 1;
  for (let i = colA.length - 1; i >= 1; i--) {
    if (colA[i][0] !== "" && colA[i][0] !== null) { last = i + 1; break; }
  }
  return last + 1;
}

function writeRow_(sheetName, values) {
  const sh = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(sheetName);
  if (!sh) throw new Error("Tab '" + sheetName + "' tidak ditemukan di spreadsheet rekap.");
  const row = nextRow_(sh);
  if (row > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 10);

  const rng = sh.getRange(row, 1, 1, values.length);
  rng.setValues([values]);

  // Timestamp mengikuti format kolom A baris sebelumnya (mis. "dd-MMM-yy | HH:mm").
  if (row > 2) sh.getRange(row, 1).setNumberFormat(sh.getRange(row - 1, 1).getNumberFormat());
  SpreadsheetApp.flush();
  return row;
}

function writeSC_(d, file) {
  // A Timestamp | B Email | C Store Code | D Store Name | E Upload File SC | F Jenis SC
  // G:I (Match, Email Toko, Email BM) = ARRAYFORMULA -> tidak ditulis.
  return writeRow_(SC_SHEET_NAME, [new Date(), d.email, d.storeCode, d.storeName, file.url, d.jenisSC]);
}

function writeTF_(d, file) {
  // A Timestamp | B Email | C Sender | D Receiver | E File | F Tanggal tugasan | G Nama Sender | H Nama Receiver
  // F = "yyyymmdd" (angka) atau "yyyymmdd NAMA" (teks), lihat docs/HANDOVER_PENGAJUAN.md 3.3
  // I (Status Check Store) & M (Filename) = ARRAYFORMULA -> tidak ditulis; J.. dst tidak disentuh.
  return writeRow_(TF_SHEET_NAME, [new Date(), d.email, d.senderCode, d.receiverCode, file.url, d.tanggalTugasan, d.senderName, d.receiverName]);
}

/* -------------------------------- UTILITAS ------------------------------- */

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function userError_(msg) {
  const e = new Error(msg);
  e.isUserError = true;
  return e;
}

function errMessage_(err) {
  return err && err.message ? err.message : String(err);
}

/* ---------------------- TES MANUAL (jalankan dari editor) ---------------- */

// Tidak menulis apa pun: hanya memastikan izin & akses spreadsheet/tab/folder.
function testSetup() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  [SC_SHEET_NAME, TF_SHEET_NAME, DATABASE_SHEET_NAME].forEach(function (n) {
    if (!ss.getSheetByName(n)) throw new Error("Tab '" + n + "' tidak ditemukan.");
  });
  console.log("SC baris berikutnya: " + nextRow_(ss.getSheetByName(SC_SHEET_NAME)) +
              " | TF baris berikutnya: " + nextRow_(ss.getSheetByName(TF_SHEET_NAME)));
  console.log("Jumlah toko di Database: " + getStores_().length);
  console.log("Folder SC: " + getUploadFolder_("SC").getUrl());
  console.log("Folder TF: " + getUploadFolder_("TF").getUrl());
}
