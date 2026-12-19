/**
 * ============================================================================
 *  MAINTENANCE PROGRESS — BACKEND (Google Apps Script Web App)
 * ============================================================================
 *  Dipakai oleh menu "Layout Toko" (js/maintenance.js).
 *
 *  Prinsip:
 *   - Setiap toko punya DATABASE SENDIRI = satu Google Spreadsheet per toko.
 *   - Toko DITEMUKAN OTOMATIS: semua spreadsheet di folder MAINT_DB_FOLDER_ID dianggap
 *     database toko. Nama file = "KODE - Nama Toko" (mis. "SLSQ - MR DIY Solo Square")
 *     atau cukup "KODE". Toko baru = taruh spreadsheet baru di folder itu; TANPA edit kode.
 *   - Sheet RACKS / MAINTENANCE / MAINTENANCE_LOG dibuat otomatis bila belum ada.
 *   - Status rak (COMPLETE / PENDING) SELALU dihitung ulang di backend dari data
 *     yang tersimpan (evaluateRack_). Kolom "status" di sheet hanya salinan
 *     agar mudah dibaca manusia; frontend tidak pernah menentukan status sendiri.
 *   - Rak dianggap SELESAI bila seluruh field wajib (MAINT_FIELDS.required)
 *     sudah tersimpan DAN lolos validasi. Mengubah daftar field wajib otomatis
 *     mengubah status rak lama pada pembacaan berikutnya.
 *
 *  Sheet di tiap spreadsheet toko (dibuat otomatis oleh setupStoreDatabase()):
 *   RACKS            : address | floor | zone | active
 *   MAINTENANCE      : address | floor | status | maintenance_date | pic | verificator
 *                      | cleaning | structure | labeling | stability | notes
 *                      | updated_at | updated_by
 *   MAINTENANCE_LOG  : timestamp | store | address | user | status | payload
 *
 *  API (satu URL /exec):
 *   GET  ?action=stores
 *   GET  ?action=overview&store=KODE
 *   POST {action:"save", store, address, data:{...}, user, role}   (Content-Type: text/plain)
 *
 *  Cara pasang: lihat docs/MAINTENANCE_DASHBOARD.md
 *  CATATAN: file ini diletakkan di project Apps Script TERSENDIRI (deploy sendiri),
 *  bukan digabung dengan Code.gs / ai-sop-backend.gs, karena ketiganya punya doGet/doPost.
 * ============================================================================
 */

// ---------------------------------------------------------------------------
// KONFIGURASI — ISI DI SINI
// ---------------------------------------------------------------------------
// ID folder Google Drive yang berisi satu spreadsheet per toko
// (ID = bagian terakhir URL folder: drive.google.com/drive/folders/<ID>).
const MAINT_DB_FOLDER_ID = '';
const MAINT_STORES_CACHE_KEY = 'maint_stores_v1';
const MAINT_STORES_CACHE_SEC = 300; // daftar toko di-cache 5 menit (Drive lambat); toko baru tetap terbaca (lihat maintStore_)

const MAINT_TZ = 'Asia/Jakarta';
const MAINT_SHEET_RACKS = 'RACKS';
const MAINT_SHEET_DATA = 'MAINTENANCE';
const MAINT_SHEET_LOG = 'MAINTENANCE_LOG';

// Nilai yang sah untuk field bertipe "check".
const MAINT_CHECK_VALUES = ['OK', 'Diperbaiki', 'N/A'];

// Definisi field maintenance. Frontend membaca daftar ini dari backend (sumber tunggal).
// Menambah field: tambahkan di sini DAN di MAINT_DATA_HEADER (selalu di ujung array).
const MAINT_FIELDS = [
  { key: 'maintenance_date', label: 'Tanggal maintenance', type: 'date', required: true },
  { key: 'pic', label: 'PIC', type: 'text', required: true },
  { key: 'verificator', label: 'Verificator', type: 'text', required: true },
  { key: 'cleaning', label: 'Kebersihan rak', type: 'check', required: true },
  { key: 'structure', label: 'Struktur & baut', type: 'check', required: true },
  { key: 'labeling', label: 'Label harga & alamat rak', type: 'check', required: true },
  { key: 'stability', label: 'Kestabilan & beban rak', type: 'check', required: true },
  { key: 'notes', label: 'Catatan', type: 'textarea', required: false }
];

const MAINT_RACK_HEADER = ['address', 'floor', 'zone', 'active'];
const MAINT_DATA_HEADER = ['address', 'floor', 'status', 'maintenance_date', 'pic', 'verificator',
  'cleaning', 'structure', 'labeling', 'stability', 'notes', 'updated_at', 'updated_by'];
const MAINT_LOG_HEADER = ['timestamp', 'store', 'address', 'user', 'status', 'payload'];

// ---------------------------------------------------------------------------
// ENTRY POINT
// ---------------------------------------------------------------------------
function doGet(e) {
  try {
    const p = (e && e.parameter) || {};
    if (p.action === 'stores') return maintJson_({ ok: true, stores: maintListStores_() });
    if (p.action === 'overview') return maintJson_({ ok: true, overview: maintBuildOverview_(maintStore_(p.store)) });
    return maintJson_({ ok: false, error: 'Action tidak dikenal.' });
  } catch (err) {
    return maintJson_({ ok: false, error: String(err && err.message || err) });
  }
}

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (body.action === 'save') return maintJson_(maintSave_(body));
    return maintJson_({ ok: false, error: 'Action tidak dikenal.' });
  } catch (err) {
    return maintJson_({ ok: false, error: String(err && err.message || err) });
  }
}

function maintJson_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ---------------------------------------------------------------------------
// TOKO & SPREADSHEET
// ---------------------------------------------------------------------------
/** Nama file -> {code, name}. "SLSQ - MR DIY Solo Square" / "SLSQ_Maintenance" / "SLSQ". */
function maintParseStoreFile_(fileName) {
  const m = String(fileName || '').trim().match(/^([A-Za-z0-9]+)[\s_\-–—:]*(.*)$/);
  if (!m) return null;
  return { code: m[1].toUpperCase(), name: m[2].trim() || m[1].toUpperCase() };
}

/** Menemukan toko dari isi folder database. Kode ganda: file urut nama pertama yang dipakai. */
function maintDiscoverStores_(bypassCache) {
  if (!MAINT_DB_FOLDER_ID) throw new Error('MAINT_DB_FOLDER_ID belum diisi di backend/maintenance-backend.gs.');
  const cache = CacheService.getScriptCache();
  if (!bypassCache) {
    const hit = cache.get(MAINT_STORES_CACHE_KEY);
    if (hit) return JSON.parse(hit);
  }
  const folder = DriveApp.getFolderById(MAINT_DB_FOLDER_ID);
  const it = folder.getFilesByType(MimeType.GOOGLE_SHEETS);
  const byCode = {};
  while (it.hasNext()) {
    const f = it.next();
    const parsed = maintParseStoreFile_(f.getName());
    if (!parsed) continue;
    const prev = byCode[parsed.code];
    if (!prev || f.getName() < prev.file) byCode[parsed.code] = { code: parsed.code, name: parsed.name, spreadsheetId: f.getId(), file: f.getName() };
  }
  const list = Object.keys(byCode).sort().map(function (k) { return byCode[k]; });
  cache.put(MAINT_STORES_CACHE_KEY, JSON.stringify(list), MAINT_STORES_CACHE_SEC);
  return list;
}

function maintListStores_() {
  return maintDiscoverStores_(false).map(function (s) { return { code: s.code, name: s.name, configured: true }; });
}

function maintStore_(code) {
  const key = String(code || '').trim().toUpperCase();
  let s = maintDiscoverStores_(false).filter(function (x) { return x.code === key; })[0];
  if (!s) s = maintDiscoverStores_(true).filter(function (x) { return x.code === key; })[0]; // toko yang baru ditambahkan
  if (!s) throw new Error('Toko "' + code + '" tidak ditemukan di folder database (MAINT_DB_FOLDER_ID).');
  return { code: s.code, name: s.name, spreadsheetId: s.spreadsheetId };
}

/** Membaca sheet menjadi array objek berdasarkan NAMA kolom (tahan terhadap urutan kolom berubah). */
function maintReadSheet_(sheet) {
  const values = sheet.getDataRange().getValues();
  if (values.length < 2) return { header: values[0] || [], rows: [] };
  const header = values[0].map(function (h) { return String(h).trim(); });
  const rows = [];
  for (let r = 1; r < values.length; r++) {
    const obj = { _row: r + 1 };
    let empty = true;
    header.forEach(function (h, c) {
      let v = values[r][c];
      if (v instanceof Date) v = Utilities.formatDate(v, MAINT_TZ, h === 'updated_at' ? "yyyy-MM-dd'T'HH:mm:ssXXX" : 'yyyy-MM-dd');
      if (v !== '' && v !== null) empty = false;
      obj[h] = (typeof v === 'string') ? v.trim() : v;
    });
    if (!empty) rows.push(obj);
  }
  return { header: header, rows: rows };
}

function maintEnsureSheet_(ss, name, header) {
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold');
    sh.setFrozenRows(1);
  } else {
    // self-healing: tambahkan kolom yang belum ada di ujung kanan
    const cur = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), 1)).getValues()[0].map(function (h) { return String(h).trim(); });
    header.forEach(function (h) {
      if (cur.indexOf(h) === -1) {
        sh.getRange(1, cur.length + 1).setValue(h).setFontWeight('bold');
        cur.push(h);
      }
    });
  }
  return sh;
}

function maintAddr_(v) { return String(v === null || v === undefined ? '' : v).trim().toUpperCase(); }

function maintIsActive_(v) {
  if (v === '' || v === null || v === undefined) return true; // kosong = aktif
  const s = String(v).trim().toUpperCase();
  return !(s === 'FALSE' || s === 'NO' || s === 'N' || s === '0' || s === 'TIDAK' || s === 'NONAKTIF' || s === 'INACTIVE');
}

// ---------------------------------------------------------------------------
// VALIDASI & STATUS
// ---------------------------------------------------------------------------
/** Validasi nilai satu field. Mengembalikan pesan error, atau '' bila valid / kosong. */
function maintValidateField_(f, value) {
  const v = (value === null || value === undefined) ? '' : String(value).trim();
  if (v === '') return '';
  if (f.type === 'date') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return 'Format tanggal harus YYYY-MM-DD.';
    const d = new Date(v + 'T00:00:00+07:00');
    if (isNaN(d.getTime())) return 'Tanggal tidak valid.';
    const maxOk = new Date(Date.now() + 24 * 3600 * 1000);
    if (d.getTime() > maxOk.getTime()) return 'Tanggal tidak boleh di masa depan.';
    return '';
  }
  if (f.type === 'check') {
    return MAINT_CHECK_VALUES.indexOf(v) === -1 ? 'Pilihan tidak valid.' : '';
  }
  if (f.type === 'text') {
    if (v.length < 2) return 'Minimal 2 karakter.';
    if (v.length > 60) return 'Maksimal 60 karakter.';
    return '';
  }
  if (f.type === 'textarea') return v.length > 500 ? 'Maksimal 500 karakter.' : '';
  return '';
}

/** Status rak dari data tersimpan: lengkap & valid -> COMPLETE, selain itu PENDING. */
function maintEvaluateRack_(record) {
  const missing = [];
  MAINT_FIELDS.forEach(function (f) {
    if (!f.required) return;
    const v = record ? record[f.key] : '';
    const empty = (v === '' || v === null || v === undefined);
    if (empty || maintValidateField_(f, v)) missing.push(f.key);
  });
  return { status: missing.length === 0 ? 'COMPLETE' : 'PENDING', missing: missing };
}

// ---------------------------------------------------------------------------
// OVERVIEW (dibaca dashboard)
// ---------------------------------------------------------------------------
function maintBuildOverview_(store) {
  const ss = SpreadsheetApp.openById(store.spreadsheetId);
  // Database toko baru (spreadsheet kosong): sheet dibuat otomatis, RACKS dibiarkan kosong untuk diisi.
  const rackSheet = ss.getSheetByName(MAINT_SHEET_RACKS) || maintEnsureSheet_(ss, MAINT_SHEET_RACKS, MAINT_RACK_HEADER);
  const dataSheet = ss.getSheetByName(MAINT_SHEET_DATA);

  const rackRows = maintReadSheet_(rackSheet).rows;
  const dataRows = dataSheet ? maintReadSheet_(dataSheet).rows : [];

  const dataByAddr = {};
  dataRows.forEach(function (r) { dataByAddr[maintAddr_(r.address)] = r; });

  const seen = {};
  const racks = [];
  let inactive = 0;
  rackRows.forEach(function (r) {
    const key = maintAddr_(r.address);
    if (!key || seen[key]) return; // alamat kosong / duplikat diabaikan
    seen[key] = true;
    if (!maintIsActive_(r.active)) { inactive++; return; }

    const rec = dataByAddr[key] || null;
    const ev = maintEvaluateRack_(rec);
    const record = {};
    MAINT_FIELDS.forEach(function (f) { record[f.key] = rec && rec[f.key] !== undefined && rec[f.key] !== null ? String(rec[f.key]) : ''; });
    racks.push({
      address: String(r.address).trim(),
      floor: String(r.floor === '' ? '-' : r.floor).trim(),
      zone: String(r.zone || '').trim(),
      status: ev.status,
      missing: ev.missing,
      record: record,
      updatedAt: rec && rec.updated_at ? String(rec.updated_at) : '',
      updatedBy: rec && rec.updated_by ? String(rec.updated_by) : ''
    });
  });

  return {
    store: store.code,
    storeName: store.name,
    generatedAt: Utilities.formatDate(new Date(), MAINT_TZ, "yyyy-MM-dd'T'HH:mm:ssXXX"),
    fields: MAINT_FIELDS,
    checkValues: MAINT_CHECK_VALUES,
    inactiveCount: inactive,
    racks: racks
  };
}

// ---------------------------------------------------------------------------
// SIMPAN
// ---------------------------------------------------------------------------
function maintSave_(body) {
  const store = maintStore_(body.store);
  const role = String(body.role || '').toLowerCase();
  if (role === 'guest') return { ok: false, error: 'Akun guest tidak boleh menyimpan maintenance.' };

  const address = maintAddr_(body.address);
  if (!address) return { ok: false, error: 'Alamat rak kosong.' };
  const incoming = body.data || {};

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = SpreadsheetApp.openById(store.spreadsheetId);
    const rackSheet = ss.getSheetByName(MAINT_SHEET_RACKS) || maintEnsureSheet_(ss, MAINT_SHEET_RACKS, MAINT_RACK_HEADER);

    // 1) rak harus ada & aktif
    const rack = maintReadSheet_(rackSheet).rows.filter(function (r) { return maintAddr_(r.address) === address; })[0];
    if (!rack) return { ok: false, error: 'Rak ' + address + ' tidak ditemukan di database toko.' };
    if (!maintIsActive_(rack.active)) return { ok: false, error: 'Rak ' + address + ' tidak aktif.' };

    // 2) validasi tiap field yang dikirim (field kosong boleh: disimpan sebagai belum lengkap)
    const dataSheet = maintEnsureSheet_(ss, MAINT_SHEET_DATA, MAINT_DATA_HEADER);
    const existingRows = maintReadSheet_(dataSheet).rows;
    const existing = existingRows.filter(function (r) { return maintAddr_(r.address) === address; })[0] || null;

    const merged = {};
    const errors = {};
    MAINT_FIELDS.forEach(function (f) {
      let v;
      if (Object.prototype.hasOwnProperty.call(incoming, f.key)) v = incoming[f.key];
      else v = existing ? existing[f.key] : '';
      v = (v === null || v === undefined) ? '' : String(v).trim();
      const err = maintValidateField_(f, v);
      if (err) errors[f.key] = err;
      merged[f.key] = v;
    });
    if (Object.keys(errors).length) return { ok: false, error: 'Data tidak lolos validasi.', errors: errors };

    // 3) hitung status & tulis (upsert)
    const ev = maintEvaluateRack_(merged);
    const nowIso = Utilities.formatDate(new Date(), MAINT_TZ, "yyyy-MM-dd'T'HH:mm:ssXXX");
    const user = String(body.user || '').slice(0, 60);

    const header = dataSheet.getRange(1, 1, 1, dataSheet.getLastColumn()).getValues()[0].map(function (h) { return String(h).trim(); });
    const rowObj = {
      address: String(rack.address).trim(), floor: String(rack.floor === '' ? '-' : rack.floor).trim(),
      status: ev.status, updated_at: nowIso, updated_by: user
    };
    MAINT_FIELDS.forEach(function (f) { rowObj[f.key] = merged[f.key]; });
    const rowArr = header.map(function (h) { return rowObj[h] !== undefined ? rowObj[h] : ''; });

    let targetRow;
    if (existing) targetRow = existing._row;
    else targetRow = dataSheet.getLastRow() + 1;
    const range = dataSheet.getRange(targetRow, 1, 1, header.length);
    range.setNumberFormat('@'); // paksa teks: cegah "2026-12-19" diubah jadi Date oleh Sheets
    range.setValues([rowArr]);

    // 4) log
    const logSheet = maintEnsureSheet_(ss, MAINT_SHEET_LOG, MAINT_LOG_HEADER);
    logSheet.appendRow([nowIso, store.code, rowObj.address, user, ev.status, JSON.stringify(merged)]);

    SpreadsheetApp.flush();
    return {
      ok: true,
      address: rowObj.address,
      status: ev.status,
      missing: ev.missing,
      overview: maintBuildOverview_(store)
    };
  } finally {
    lock.releaseLock();
  }
}

// ---------------------------------------------------------------------------
// SETUP (jalankan manual dari editor Apps Script)
// ---------------------------------------------------------------------------
/** Opsional: menyiapkan sheet + header di SEMUA toko sekaligus (sheet juga dibuat otomatis saat toko dibuka). Aman diulang. */
function setupStoreDatabase() {
  maintDiscoverStores_(true).forEach(function (s) {
    const ss = SpreadsheetApp.openById(s.spreadsheetId);
    maintEnsureSheet_(ss, MAINT_SHEET_RACKS, MAINT_RACK_HEADER);
    maintEnsureSheet_(ss, MAINT_SHEET_DATA, MAINT_DATA_HEADER);
    maintEnsureSheet_(ss, MAINT_SHEET_LOG, MAINT_LOG_HEADER);
    Logger.log('OK ' + s.code + ' (' + s.name + ') <- ' + s.file);
  });
}

/** Diagnosa: toko apa saja yang terbaca dari folder. Jalankan dari editor, lihat Execution log. */
function listDetectedStores() {
  maintDiscoverStores_(true).forEach(function (s) { Logger.log(s.code + ' | ' + s.name + ' | ' + s.file); });
}
