/**
 * ============================================================================
 *  MAINTENANCE PROGRESS — BACKEND OTOMATIS (Google Apps Script Web App)
 * ============================================================================
 *  Dipakai oleh menu "Layout Toko" (js/maintenance.js).
 *
 *  YANG ANDA SIAPKAN HANYA 3 HAL (lalu isi 2 ID di bawah):
 *   1. Satu folder Google Drive kosong  -> MAINT_ROOT_FOLDER_ID
 *   2. Spreadsheet Master berisi daftar toko (kode + nama) -> MAINT_MASTER_SPREADSHEET_ID
 *   3. Project Apps Script ini (tempel file ini + appsscript.json)
 *  Lalu jalankan SEKALI: setupSemuaOtomatis(). Sisanya otomatis.
 *
 *  YANG DIBUAT OTOMATIS OLEH BACKEND:
 *   - Per toko (26 toko dari Master, dan toko baru kapan pun):
 *       <ROOT>/KODE - Nama Toko/
 *           KODE - Nama Toko        (Spreadsheet database: RACKS, MAINTENANCE,
 *                                    MAINTENANCE_LOG, INFO)
 *           Denah/                  (arsip PDF denah)
 *           Foto Maintenance/
 *           Laporan/
 *   - <ROOT>/_INBOX_DENAH/   : jatuhkan PDF denah di sini (nama: "KODE - Nama Toko.pdf")
 *   - <ROOT>/_GAGAL/         : PDF yang tidak bisa diproses (alasan ada di deskripsi file)
 *   - Di Master: sheet MAINT_STORES (registri toko) & MAINT_AUTOMATION_LOG
 *   - Trigger waktu tiap 5 menit: menyiapkan toko yang belum ada + memproses inbox denah
 *
 *  PDF DENAH BARU (toko lama maupun toko baru):
 *   Upload dari menu Layout Toko, atau taruh di _INBOX_DENAH. Backend: membuat folder
 *   + database toko bila belum ada, membaca teks PDF (OCR Google Drive), mengekstrak
 *   alamat rak (MAINT_RACK_REGEX), mengisi sheet RACKS (hanya menambah, tidak
 *   menghapus), lalu mengarsipkan PDF ke folder Denah toko itu.
 *
 *  Status rak (COMPLETE / PENDING) SELALU dihitung ulang di backend dari data
 *  tersimpan (maintEvaluateRack_). Rak SELESAI bila seluruh field wajib
 *  (MAINT_FIELDS.required) tersimpan DAN lolos validasi.
 *
 *  DENAH INTERAKTIF (cara utama mengisi daftar rak):
 *   Denah toko (PDF/gambar) dikonversi DI BROWSER (js/denah-converter.js) menjadi kotak-kotak
 *   rak bersih (tanpa ukuran/keterangan). Backend menyimpan kotak di sheet DENAH (+ DENAH_FLOORS)
 *   dan alamat rak diisi dengan KLIK 1x pada kotak (assignAddress) -> otomatis masuk sheet RACKS.
 *   Alasan konversi di browser: PDF denah umumnya gambar/scan tanpa teks, jadi OCR + regex
 *   (uploadDenah di bawah) tidak menemukan alamat; kotaknya harus dideteksi dari gambar.
 *
 *  API (satu URL /exec):
 *   GET  ?action=stores
 *   GET  ?action=overview&store=KODE            (termasuk denah: lantai + kotak + hasLines)
 *   GET  ?action=denahLines&store=KODE&floor=1  (gambar garis bersih sebagai data URL PNG)
 *   POST {action:"save", store, address, data:{...}, user, role}        (text/plain)
 *   POST {action:"saveDenah", store, floor, width, height, shapes:[{x,y,w,h,size?,kind?}], layout?:{fills,lines,texts}, user, role}
 *   POST {action:"assignAddress", store, floor, shapeId, address, user, role}   (address "" = hapus)
 *   POST {action:"addShape", store, floor, x, y, w, h, user, role}
 *   POST {action:"deleteShape", store, floor, shapeId, user, role}
 *   POST {action:"createStore", store, storeName, user, role}
 *   POST {action:"archiveDenah", store, fileName, base64, user, role}   (arsip file asli ke folder Denah)
 *   POST {action:"uploadDenah", ...}   (jalur lama OCR teks PDF; tidak dipakai UI lagi)
 *
 *  CATATAN: letakkan di project Apps Script TERSENDIRI (bukan digabung dengan
 *  Code.gs / ai-sop-backend.gs: ketiganya punya doGet/doPost).
 * ============================================================================
 */

// ---------------------------------------------------------------------------
// KONFIGURASI — ISI 2 BARIS INI SAJA
// ---------------------------------------------------------------------------
// ID folder Drive induk (bagian terakhir URL: drive.google.com/drive/folders/<ID>).
const MAINT_ROOT_FOLDER_ID = '1tVkEBDu6uhU5-ZrIglfXiJOJnIIQ1ISZ';
// ID Spreadsheet Master (bagian di antara /d/ dan /edit pada URL).
const MAINT_MASTER_SPREADSHEET_ID = '1FujtCPXLweG9AtcmCTDvjwXtB3lW9rLR-jCd3yuhKHs';

// Sheet di Master yang berisi daftar toko. Kolom dikenali dari JUDULNYA
// (mis. "Store Code"/"Kode Toko"/"Kode" dan "Store Name"/"Nama Toko"/"Nama");
// bila tidak ketemu: kolom A = kode, kolom B = nama. Bila sheet tidak ada, sheet pertama dipakai.
const MAINT_MASTER_SHEET_NAME = 'DATA_STORE';

// Pola alamat rak di teks denah. Grup 1 = lantai (+ awalan opsional), grup 2 = lorong/zona,
// grup 3 = nomor. Contoh yang cocok: L1-A-01, L2-C-12, B1-D-03, 1-A-01.
// SESUAIKAN bila format alamat rak Anda berbeda (lihat docs/MAINTENANCE_DASHBOARD.md).
const MAINT_RACK_REGEX = '\\b([A-Z]{0,2}\\d{1,2})-([A-Z]{1,3})-(\\d{1,3})\\b';
const MAINT_MAX_PDF_MB = 18;       // batas ukuran PDF lewat portal (lebih besar: pakai _INBOX_DENAH)

const MAINT_TZ = 'Asia/Jakarta';
const MAINT_STORES_CACHE_KEY = 'maint_registry_v2';
const MAINT_STORES_CACHE_SEC = 300;
const MAINT_TICK_BUDGET_MS = 4.2 * 60 * 1000; // batas aman < 6 menit Apps Script
const MAINT_BUSY_STALE_MS = 7 * 60 * 1000;

const MAINT_SHEET_RACKS = 'RACKS';
const MAINT_SHEET_DATA = 'MAINTENANCE';
const MAINT_SHEET_LOG = 'MAINTENANCE_LOG';
const MAINT_SHEET_INFO = 'INFO';
const MAINT_SHEET_DENAH = 'DENAH';                 // 1 baris = 1 kotak rak pada denah
const MAINT_SHEET_DENAH_FLOORS = 'DENAH_FLOORS';   // ukuran kanvas denah per lantai
const MAINT_SHEET_DENAH_LAYOUT = 'DENAH_LAYOUT';   // lapisan layout (dinding, garis, teks) per lantai, JSON dipecah per baris
const MAINT_MAX_SHAPES_PER_FLOOR = 1500;
const MAINT_LINES_CHUNK = 40000;                   // batas sel Sheets 50.000 karakter
const MAINT_MAX_LAYOUT_CHARS = 240000;             // maks. ukuran JSON layout per lantai
const MAINT_RACK_SIZES = ['4ft', '3ft', 'End'];
const MAINT_RACK_KINDS = ['G', 'W', 'B'];          // G gondola (dua sisi), W dinding, B bebas
const MAINT_SHEET_REGISTRY = 'MAINT_STORES';
const MAINT_SHEET_AUTOLOG = 'MAINT_AUTOMATION_LOG';
const MAINT_FOLDER_INBOX = '_INBOX_DENAH';
const MAINT_FOLDER_FAILED = '_GAGAL';
const MAINT_SUBFOLDERS = ['Denah', 'Foto Maintenance', 'Laporan'];

// Nilai yang sah untuk field bertipe "check".
const MAINT_CHECK_VALUES = ['OK', 'Diperbaiki', 'N/A'];

// Definisi field maintenance. Frontend membaca daftar ini dari backend (sumber tunggal).
// Menambah field: tambahkan di sini DAN di MAINT_DATA_HEADER (selalu di ujung array).
const MAINT_FIELDS = [
  { key: 'maintenance_date', label: 'Tanggal maintenance', type: 'date', required: true },
  { key: 'pic', label: 'PIC', type: 'text', required: true },
  { key: 'verificator', label: 'Verificator', type: 'text', required: true },
  { key: 'cleaning', label: 'Kebersihan', type: 'check', required: true },
  { key: 'hook_sku', label: '1 hook 1 SKU', type: 'check', required: true },
  { key: 'price_label', label: 'Price label update dan sesuai', type: 'check', required: true },
  { key: 'rack_number', label: 'Rack Number update dan sesuai', type: 'check', required: true },
  { key: 'greentag', label: 'Greentag Full', type: 'check', required: true },
  { key: 'no_damage', label: 'No Damage', type: 'check', required: true },
  { key: 'sbc', label: 'SBC', type: 'check', required: true },
  { key: 'total_sku', label: 'Total SKU', type: 'number', required: true, group: 'Remark' },
  { key: 'sku_tally', label: 'SKU Tally', type: 'number', required: true },
  { key: 'sku_not_tally', label: 'SKU Not Tally', type: 'number', required: true }
];

const MAINT_RACK_HEADER = ['address', 'floor', 'zone', 'active'];
const MAINT_DATA_HEADER = ['address', 'floor', 'status', 'maintenance_date', 'pic', 'verificator',
  'cleaning', 'structure', 'labeling', 'stability', 'notes', 'updated_at', 'updated_by',
  'hook_sku', 'price_label', 'rack_number', 'greentag', 'no_damage', 'sbc', 'total_sku', 'sku_tally', 'sku_not_tally'];   // structure/labeling/stability/notes = kolom lama, data historis disimpan
const MAINT_DENAH_HEADER = ['floor', 'shape_id', 'x', 'y', 'w', 'h', 'address', 'size', 'kind', 'angle'];
const MAINT_DENAH_FLOORS_HEADER = ['floor', 'width', 'height', 'updated_at', 'updated_by', 'layout'];
const MAINT_DENAH_LAYOUT_HEADER = ['floor', 'seq', 'data'];
const MAINT_SHEET_DENAH_LINES = 'DENAH_LINES';     // PNG garis bersih per lantai, dipecah per baris
const MAINT_DENAH_LINES_HEADER = ['floor', 'seq', 'data'];
const MAINT_MAX_LINES_BYTES = 400 * 1024;
const MAINT_LOG_HEADER = ['timestamp', 'store', 'address', 'user', 'status', 'payload'];
// Registri toko (di Master). Kolom baru selalu di ujung.
const MAINT_REGISTRY_HEADER = ['code', 'name', 'status', 'source', 'folder_id', 'db_spreadsheet_id',
  'denah_folder_id', 'foto_folder_id', 'laporan_folder_id', 'rack_count', 'last_denah_at', 'created_at', 'error'];
const MAINT_AUTOLOG_HEADER = ['timestamp', 'level', 'store', 'message'];

// ---------------------------------------------------------------------------
// ENTRY POINT
// ---------------------------------------------------------------------------
function doGet(e) {
  try {
    const p = (e && e.parameter) || {};
    if (p.action === 'denahLines') return maintJson_(maintGetDenahLines_(maintStore_(p.store), p.floor));
    if (p.action === 'stores') return maintJson_(maintStoresResponse_());
    if (p.action === 'layoutSummary') return maintJson_(maintLayoutSummary_());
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
    if (body.action === 'saveDenah') return maintJson_(maintSaveDenah_(body));
    if (body.action === 'assignAddress') return maintJson_(maintAssignAddress_(body));
    if (body.action === 'addShape') return maintJson_(maintAddShape_(body));
    if (body.action === 'deleteShape') return maintJson_(maintDeleteShape_(body));
    if (body.action === 'createStore') return maintJson_(maintCreateStore_(body));
    if (body.action === 'archiveDenah') return maintJson_(maintArchiveDenah_(body));
    if (body.action === 'uploadDenah') return maintJson_(maintUploadDenah_(body));
    return maintJson_({ ok: false, error: 'Action tidak dikenal.' });
  } catch (err) {
    return maintJson_({ ok: false, error: String(err && err.message || err) });
  }
}

function maintJson_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ---------------------------------------------------------------------------
// UTIL UMUM
// ---------------------------------------------------------------------------
function maintNow_() { return Utilities.formatDate(new Date(), MAINT_TZ, "yyyy-MM-dd'T'HH:mm:ssXXX"); }

function maintCheckConfig_() {
  if (!MAINT_ROOT_FOLDER_ID) throw new Error('MAINT_ROOT_FOLDER_ID belum diisi di backend/maintenance-backend.gs.');
  if (!MAINT_MASTER_SPREADSHEET_ID) throw new Error('MAINT_MASTER_SPREADSHEET_ID belum diisi di backend/maintenance-backend.gs.');
}

function maintNormCode_(v) { return String(v === null || v === undefined ? '' : v).trim().toUpperCase().replace(/[^A-Z0-9]/g, ''); }
function maintValidCode_(c) { return /^[A-Z0-9]{2,10}$/.test(c); }

/** Nama file/folder -> {code, name}. "SLSQ - MR DIY Solo Square" / "SLSQ_Denah.pdf" / "SLSQ". */
function maintParseStoreFile_(fileName) {
  const base = String(fileName || '').replace(/\.pdf$/i, '').trim();
  const m = base.match(/^([A-Za-z0-9]+)[\s_\-–—:]*(.*)$/);
  if (!m) return null;
  return { code: m[1].toUpperCase(), name: m[2].trim() || m[1].toUpperCase() };
}

function maintSafeName_(s) { return String(s || '').replace(/[\\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80); }
function maintStoreLabel_(code, name) { return maintSafeName_(code + ' - ' + (name || code)); }

function maintLog_(level, store, message) {
  try {
    const ss = SpreadsheetApp.openById(MAINT_MASTER_SPREADSHEET_ID);
    const sh = maintEnsureSheet_(ss, MAINT_SHEET_AUTOLOG, MAINT_AUTOLOG_HEADER);
    sh.appendRow([maintNow_(), level, store || '', String(message).slice(0, 900)]);
  } catch (e) { /* log tidak boleh menjatuhkan proses utama */ }
  Logger.log('[' + level + '] ' + (store || '-') + ' ' + message);
}

// Mutex untuk pekerjaan panjang (provisioning / inbox / upload denah). Terpisah dari kunci
// penyimpanan rak supaya Save tidak ikut tertahan berminit-menit.
function maintBusyAcquire_() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return false;
  try {
    const p = PropertiesService.getScriptProperties();
    const t = Number(p.getProperty('maint_busy') || 0);
    if (t && Date.now() - t < MAINT_BUSY_STALE_MS) return false;
    p.setProperty('maint_busy', String(Date.now()));
    return true;
  } finally { lock.releaseLock(); }
}
function maintBusyRelease_() { PropertiesService.getScriptProperties().deleteProperty('maint_busy'); }

// ---------------------------------------------------------------------------
// REGISTRI TOKO (sheet MAINT_STORES di Master) — sumber kebenaran daftar toko
// ---------------------------------------------------------------------------
function maintRegistrySheet_() {
  maintCheckConfig_();
  return maintEnsureSheet_(SpreadsheetApp.openById(MAINT_MASTER_SPREADSHEET_ID), MAINT_SHEET_REGISTRY, MAINT_REGISTRY_HEADER);
}

function maintRegistryRead_(bypassCache) {
  const cache = CacheService.getScriptCache();
  if (!bypassCache) {
    const hit = cache.get(MAINT_STORES_CACHE_KEY);
    if (hit) return JSON.parse(hit);
  }
  const rows = maintReadSheet_(maintRegistrySheet_()).rows;
  const list = [];
  const byCode = {};
  rows.forEach(function (r) {
    const code = maintNormCode_(r.code);
    if (!code || byCode[code]) return;
    const o = {
      code: code, name: String(r.name || code), status: String(r.status || ''), source: String(r.source || ''),
      folder_id: String(r.folder_id || ''), db_spreadsheet_id: String(r.db_spreadsheet_id || ''),
      denah_folder_id: String(r.denah_folder_id || ''), foto_folder_id: String(r.foto_folder_id || ''),
      laporan_folder_id: String(r.laporan_folder_id || ''), rack_count: Number(r.rack_count) || 0,
      last_denah_at: String(r.last_denah_at || ''), created_at: String(r.created_at || ''), error: String(r.error || ''),
      _row: r._row
    };
    byCode[code] = o;
    list.push(o);
  });
  const out = { list: list, byCode: byCode };
  try { cache.put(MAINT_STORES_CACHE_KEY, JSON.stringify(out), MAINT_STORES_CACHE_SEC); } catch (e) { /* terlalu besar: abaikan cache */ }
  return out;
}

function maintRegistryUpsert_(entry) {
  const sh = maintRegistrySheet_();
  const header = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(function (h) { return String(h).trim(); });
  const cur = maintRegistryRead_(true).byCode[entry.code];
  const merged = Object.assign({}, cur || {}, entry);
  const rowArr = header.map(function (h) { return merged[h] === undefined || merged[h] === null ? '' : merged[h]; });
  const row = cur ? cur._row : sh.getLastRow() + 1;
  const range = sh.getRange(row, 1, 1, header.length);
  range.setNumberFormat('@');
  range.setValues([rowArr]);
  SpreadsheetApp.flush();
  CacheService.getScriptCache().remove(MAINT_STORES_CACHE_KEY);
}

/**
 * Ringkasan progress Layout Toko untuk Beranda Admin.
 * Cache singkat mencegah pembacaan seluruh spreadsheet toko pada setiap kunjungan.
 */
function maintLayoutSummary_() {
  const cache = CacheService.getScriptCache();
  const cacheKey = 'maint_layout_home_summary_v1';
  const hit = cache.get(cacheKey);
  if (hit) {
    try { return JSON.parse(hit); } catch (e) { /* cache rusak: hitung ulang */ }
  }

  const reg = maintRegistryRead_(false);
  const stores = [];
  let withDenah = 0, withoutDenah = 0, totalRacks = 0, completedRacks = 0;

  reg.list.forEach(function (s) {
    if (s.status !== 'READY' || !s.db_spreadsheet_id) { withoutDenah++; return; }
    try {
      const ss = SpreadsheetApp.openById(s.db_spreadsheet_id);
      const denah = maintReadDenah_(ss, true);
      if (!denah.length) { withoutDenah++; return; }
      const rackSheet = ss.getSheetByName(MAINT_SHEET_RACKS);
      const dataSheet = ss.getSheetByName(MAINT_SHEET_DATA);
      const rackRows = rackSheet ? maintReadSheet_(rackSheet).rows : [];
      const dataRows = dataSheet ? maintReadSheet_(dataSheet).rows : [];
      const dataByAddr = {};
      dataRows.forEach(function (r) { dataByAddr[maintAddr_(r.address)] = r; });
      const seen = {};
      let total = 0, complete = 0;
      rackRows.forEach(function (r) {
        const address = maintAddr_(r.address);
        if (!address || seen[address] || !maintIsActive_(r.active)) return;
        seen[address] = true;
        total++;
        if (maintEvaluateRack_(dataByAddr[address] || null).status === 'COMPLETE') complete++;
      });
      const progress = total ? Math.round((complete / total) * 1000) / 10 : 0;
      withDenah++;
      totalRacks += total;
      completedRacks += complete;
      stores.push({ code: s.code, name: s.name, floorCount: denah.length, totalRacks: total, completedRacks: complete, progress: progress });
    } catch (err) {
      stores.push({ code: s.code, name: s.name, floorCount: 0, totalRacks: 0, completedRacks: 0, progress: 0, error: 'Data toko tidak dapat dibaca' });
    }
  });
  stores.sort(function (a, b) { return a.progress !== b.progress ? a.progress - b.progress : (a.code < b.code ? -1 : 1); });
  const out = {
    ok: true, generatedAt: maintNow_(), totalStores: reg.list.length, withDenah: withDenah, withoutDenah: withoutDenah,
    totalRacks: totalRacks, completedRacks: completedRacks,
    overallProgress: totalRacks ? Math.round((completedRacks / totalRacks) * 1000) / 10 : 0,
    stores: stores
  };
  try { cache.put(cacheKey, JSON.stringify(out), 120); } catch (e) { /* ringkasan tetap dikirim */ }
  return out;
}

function maintStoresResponse_() {
  const reg = maintRegistryRead_(false);
  const stores = reg.list.map(function (s) {
    return { code: s.code, name: s.name, configured: s.status === 'READY', rackCount: s.rack_count, lastDenahAt: s.last_denah_at };
  }).sort(function (a, b) { return a.code < b.code ? -1 : 1; });
  let pending = 0;
  try {
    maintReadMasterStores_().forEach(function (m) { const r = reg.byCode[m.code]; if (!r || r.status !== 'READY') pending++; });
  } catch (e) { /* master tidak terbaca: jangan gagalkan daftar toko */ }
  return { ok: true, stores: stores, pending: pending };
}

function maintStore_(code) {
  const key = maintNormCode_(code);
  let s = maintRegistryRead_(false).byCode[key];
  if (!s || s.status !== 'READY') s = maintRegistryRead_(true).byCode[key];
  if (!s || s.status !== 'READY' || !s.db_spreadsheet_id) throw new Error('Toko "' + code + '" belum siap. Tunggu penyiapan otomatis (maks. 5 menit) atau upload denah toko tersebut.');
  return { code: s.code, name: s.name, spreadsheetId: s.db_spreadsheet_id, reg: s };
}

// ---------------------------------------------------------------------------
// MASTER DATA TOKO
// ---------------------------------------------------------------------------
function maintReadMasterStores_() {
  maintCheckConfig_();
  const ss = SpreadsheetApp.openById(MAINT_MASTER_SPREADSHEET_ID);
  const sh = ss.getSheetByName(MAINT_MASTER_SHEET_NAME) || ss.getSheets()[0];
  const values = sh.getDataRange().getValues();
  if (values.length < 2) return [];
  const norm = function (s) { return String(s).toLowerCase().replace(/[^a-z0-9]/g, ''); };
  const hdr = values[0].map(norm);
  const find = function (aliases) { for (let i = 0; i < aliases.length; i++) { const ix = hdr.indexOf(aliases[i]); if (ix !== -1) return ix; } return -1; };
  let cCode = find(['storecode', 'kodetoko', 'kodestore', 'kode', 'code', 'storeid']);
  let cName = find(['storename', 'namatoko', 'namastore', 'nama', 'name', 'toko', 'store']);
  const cAct = find(['active', 'aktif', 'status']);
  const hasHeader = cCode !== -1;
  if (cCode === -1) cCode = 0;
  if (cName === -1) cName = (cCode === 0 ? 1 : 0);
  const out = [];
  const seen = {};
  for (let r = hasHeader ? 1 : 0; r < values.length; r++) {
    const code = maintNormCode_(values[r][cCode]);
    if (!maintValidCode_(code) || seen[code]) continue;
    if (cAct !== -1 && !maintIsActive_(values[r][cAct]) && String(values[r][cAct]).trim() !== '') continue;
    seen[code] = true;
    out.push({ code: code, name: String(values[r][cName] || '').trim() || code });
  }
  return out;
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
      if (v instanceof Date) v = Utilities.formatDate(v, MAINT_TZ, /_at$/.test(h) ? "yyyy-MM-dd'T'HH:mm:ssXXX" : 'yyyy-MM-dd');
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
  if (f.type === 'number') return /^\d{1,6}$/.test(v) ? '' : 'Isi angka bulat (0 atau lebih).';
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
    racks: racks,
    denah: maintReadDenah_(ss, true),
    lastDenahAt: store.reg ? store.reg.last_denah_at : '',
    storeFolderUrl: store.reg && store.reg.folder_id ? 'https://drive.google.com/drive/folders/' + store.reg.folder_id : '',
    denahFolderUrl: store.reg && store.reg.denah_folder_id ? 'https://drive.google.com/drive/folders/' + store.reg.denah_folder_id : ''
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
// PROVISIONING OTOMATIS: folder + database + file pendukung per toko
// ---------------------------------------------------------------------------
function maintSubFolder_(parent, name) {
  const it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}

function maintSystemFolder_(name) { return maintSubFolder_(DriveApp.getFolderById(MAINT_ROOT_FOLDER_ID), name); }

function maintTryFolder_(id) {
  if (!id) return null;
  try { const f = DriveApp.getFolderById(id); return f.isTrashed() ? null : f; } catch (e) { return null; }
}
function maintTryFile_(id) {
  if (!id) return null;
  try { const f = DriveApp.getFileById(id); return f.isTrashed() ? null : f; } catch (e) { return null; }
}

/** Folder toko: pakai yang sudah ada (id registri, atau nama "KODE - ..."/"KODE" di folder induk) sebelum membuat baru. */
function maintFindOrCreateStoreFolder_(root, code, label) {
  const it = root.getFolders();
  while (it.hasNext()) {
    const f = it.next();
    const n = f.getName().trim().toUpperCase();
    if (n === label.toUpperCase() || n === code || n.indexOf(code + ' - ') === 0) return f;
  }
  return root.createFolder(label);
}

/**
 * Menyiapkan SEMUA yang dibutuhkan satu toko. Idempotent: aman dipanggil berulang,
 * tidak membuat duplikat (registri -> pencarian nama -> baru).
 */
function maintProvisionStore_(code, name, source) {
  maintCheckConfig_();
  code = maintNormCode_(code);
  name = maintSafeName_(name) || code;
  const label = maintStoreLabel_(code, name);
  const reg = maintRegistryRead_(true).byCode[code] || {};
  if (reg.name && source === 'DENAH') { name = reg.name; } // toko sudah terdaftar: jangan ubah nama dari nama file PDF
  const finalLabel = maintStoreLabel_(code, name);
  try {
    const root = DriveApp.getFolderById(MAINT_ROOT_FOLDER_ID);
    let folder = maintTryFolder_(reg.folder_id) || maintFindOrCreateStoreFolder_(root, code, finalLabel);
    const denah = maintSubFolder_(folder, MAINT_SUBFOLDERS[0]);
    const foto = maintSubFolder_(folder, MAINT_SUBFOLDERS[1]);
    const lap = maintSubFolder_(folder, MAINT_SUBFOLDERS[2]);

    // database toko: id registri -> spreadsheet di folder toko -> buat baru
    let dbFile = maintTryFile_(reg.db_spreadsheet_id);
    if (!dbFile) {
      const fit = folder.getFilesByType(MimeType.GOOGLE_SHEETS);
      while (fit.hasNext()) { const f = fit.next(); const pf = maintParseStoreFile_(f.getName()); if (pf && pf.code === code) { dbFile = f; break; } }
    }
    let ss;
    if (dbFile) {
      ss = SpreadsheetApp.openById(dbFile.getId());
    } else {
      ss = SpreadsheetApp.create(finalLabel);
      DriveApp.getFileById(ss.getId()).moveTo(folder);
      const first = ss.getSheets()[0];
      first.setName(MAINT_SHEET_RACKS);
    }
    const racks = maintEnsureSheet_(ss, MAINT_SHEET_RACKS, MAINT_RACK_HEADER);
    racks.getRange('A:C').setNumberFormat('@');
    maintEnsureSheet_(ss, MAINT_SHEET_DATA, MAINT_DATA_HEADER);
    maintEnsureSheet_(ss, MAINT_SHEET_LOG, MAINT_LOG_HEADER);
    maintWriteInfoSheet_(ss, code, name, folder, denah);

    maintRegistryUpsert_({
      code: code, name: name, status: 'READY', source: reg.source || source || 'MASTER',
      folder_id: folder.getId(), db_spreadsheet_id: ss.getId(), denah_folder_id: denah.getId(),
      foto_folder_id: foto.getId(), laporan_folder_id: lap.getId(),
      rack_count: Math.max(0, racks.getLastRow() - 1), created_at: reg.created_at || maintNow_(), error: ''
    });
    if (!reg.status || reg.status !== 'READY') maintLog_('INFO', code, 'Toko disiapkan: ' + finalLabel);
    return maintRegistryRead_(true).byCode[code];
  } catch (err) {
    maintRegistryUpsert_({ code: code, name: name, status: 'ERROR', source: reg.source || source || 'MASTER', error: String(err && err.message || err).slice(0, 300) });
    maintLog_('ERROR', code, 'Gagal menyiapkan toko: ' + (err && err.message || err));
    throw err;
  }
}

function maintWriteInfoSheet_(ss, code, name, folder, denahFolder) {
  const sh = ss.getSheetByName(MAINT_SHEET_INFO) || ss.insertSheet(MAINT_SHEET_INFO);
  sh.clear();
  const rows = [
    ['Database maintenance rak (dibuat otomatis oleh Portal Layout Toko)', ''],
    ['Kode toko', code],
    ['Nama toko', name],
    ['Folder toko', folder.getUrl()],
    ['Folder denah (PDF)', denahFolder.getUrl()],
    ['', ''],
    ['RACKS', 'Diisi otomatis saat alamat rak diberikan pada denah interaktif (klik kotak). Boleh diubah manual (active: FALSE = tidak dihitung).'],
    ['DENAH / DENAH_FLOORS / DENAH_LAYOUT', 'Rak bertipe (4ft/3ft/End, gondola/dinding) hasil konversi denah, ukuran kanvas per lantai, dan lapisan layout (dinding, garis, teks). Diatur dari portal; jangan diedit manual.'],
    ['MAINTENANCE', 'Diisi otomatis oleh portal saat Save. Jangan diedit manual.'],
    ['MAINTENANCE_LOG', 'Snapshot setiap Save. Jangan diedit manual.']
  ];
  sh.getRange(1, 1, rows.length, 2).setValues(rows);
  sh.getRange(1, 1).setFontWeight('bold');
  sh.setColumnWidth(1, 180); sh.setColumnWidth(2, 520);
}

/** Menyiapkan toko dari Master yang belum READY, dibatasi waktu. Mengembalikan jumlah yang diselesaikan. */
function maintProvisionPending_(budgetMs) {
  const t0 = Date.now();
  const master = maintReadMasterStores_();
  const reg = maintRegistryRead_(true).byCode;
  let done = 0, failed = 0, left = 0;
  master.forEach(function (m) {
    const r = reg[m.code];
    if (r && r.status === 'READY') return;
    if (Date.now() - t0 > budgetMs) { left++; return; }
    try { maintProvisionStore_(m.code, m.name, 'MASTER'); done++; } catch (e) { failed++; }
  });
  if (done || failed || left) maintLog_('INFO', '', 'Provisioning: ' + done + ' siap, ' + failed + ' gagal, ' + left + ' menunggu giliran berikutnya.');
  return { done: done, failed: failed, left: left };
}

// ---------------------------------------------------------------------------
// DENAH PDF -> RACKS
// ---------------------------------------------------------------------------
/** OCR/ekstraksi teks PDF lewat konversi Google Docs (butuh layanan lanjutan Drive: lihat appsscript.json). */
function maintExtractPdfText_(blob) {
  if (typeof Drive === 'undefined' || !Drive.Files) throw new Error('Layanan Drive API belum aktif. Pakai appsscript.json dari repo (atau Services > Tambah > Drive API, v3).');
  const tmp = Drive.Files.create({ name: 'tmp-denah-ocr-' + Date.now(), mimeType: 'application/vnd.google-apps.document' },
    blob.setContentType('application/pdf'), { ocrLanguage: 'id' });
  try {
    return DocumentApp.openById(tmp.id).getBody().getText();
  } finally {
    try { DriveApp.getFileById(tmp.id).setTrashed(true); } catch (e) { /* abaikan */ }
  }
}

/** Teks -> daftar rak unik {address, floor, zone}. */
function maintParseRacks_(text) {
  const re = new RegExp(MAINT_RACK_REGEX, 'g');
  const up = String(text || '').toUpperCase();
  const seen = {};
  const out = [];
  let m;
  while ((m = re.exec(up)) !== null) {
    const a = m[1] + '-' + m[2] + '-' + m[3];
    if (seen[a]) continue;
    seen[a] = true;
    let floor = m[1].replace(/^L(?=\d)/, '');   // L1 -> 1; B1 tetap B1
    if (!floor) floor = '-';
    out.push({ address: a, floor: floor, zone: 'Lorong ' + m[2] });
  }
  return out;
}

/** Hanya MENAMBAH rak baru; rak lama (dan data maintenance-nya) tidak pernah dihapus/diubah. */
function maintMergeRacks_(ss, found) {
  const sh = maintEnsureSheet_(ss, MAINT_SHEET_RACKS, MAINT_RACK_HEADER);
  const header = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(function (h) { return String(h).trim(); });
  const existing = {};
  maintReadSheet_(sh).rows.forEach(function (r) { existing[maintAddr_(r.address)] = true; });
  const fresh = found.filter(function (r) { return !existing[maintAddr_(r.address)]; });
  if (fresh.length) {
    const start = sh.getLastRow() + 1;
    const arr = fresh.map(function (r) { return header.map(function (h) { return h === 'address' ? r.address : h === 'floor' ? r.floor : h === 'zone' ? r.zone : h === 'active' ? 'TRUE' : ''; }); });
    const range = sh.getRange(start, 1, arr.length, header.length);
    range.setNumberFormat('@');
    range.setValues(arr);
    SpreadsheetApp.flush();
  }
  const total = Math.max(0, sh.getLastRow() - 1);
  return { added: fresh.length, kept: found.length - fresh.length, total: total };
}

/**
 * Inti alur denah. srcFile (opsional) = file di _INBOX_DENAH yang akan DIPINDAH ke folder Denah toko;
 * tanpa srcFile, salinan dibuat dari blob. Mengembalikan ringkasan.
 */
function maintIngestDenah_(blob, code, name, srcFile) {
  const known = maintRegistryRead_(true).byCode[code];
  const isNew = !known || known.status !== 'READY';
  let source = 'DENAH';
  try { source = maintReadMasterStores_().some(function (m) { return m.code === code; }) ? 'MASTER' : 'DENAH'; } catch (e) { /* abaikan */ }
  const reg = maintProvisionStore_(code, name, source);
  const ss = SpreadsheetApp.openById(reg.db_spreadsheet_id);

  const text = maintExtractPdfText_(blob);
  const found = maintParseRacks_(text);
  const merge = maintMergeRacks_(ss, found);

  const stamp = Utilities.formatDate(new Date(), MAINT_TZ, 'yyyyMMdd-HHmm');
  const denahFolder = DriveApp.getFolderById(reg.denah_folder_id);
  const archiveName = 'Denah_' + code + '_' + stamp + '.pdf';
  if (srcFile) { srcFile.setName(archiveName); srcFile.moveTo(denahFolder); }
  else { denahFolder.createFile(blob.setName(archiveName)); }

  maintRegistryUpsert_({ code: code, rack_count: merge.total, last_denah_at: maintNow_() });
  const warnings = [];
  if (!found.length) warnings.push('Tidak ada alamat rak yang terbaca dari PDF. PDF tersimpan di folder Denah. Periksa MAINT_RACK_REGEX (format alamat) atau isi sheet RACKS manual.');
  maintLog_(found.length ? 'INFO' : 'WARN', code, 'Denah diproses: ' + found.length + ' alamat terbaca, ' + merge.added + ' rak baru, total ' + merge.total + (isNew ? ' (toko baru)' : ''));
  return { code: code, name: reg.name, newStore: isNew, found: found.length, added: merge.added, kept: merge.kept, total: merge.total, warnings: warnings };
}

function maintMoveToFailed_(file, reason) {
  try {
    file.setDescription(('GAGAL ' + maintNow_() + ': ' + reason).slice(0, 500));
    file.moveTo(maintSystemFolder_(MAINT_FOLDER_FAILED));
  } catch (e) { /* abaikan */ }
}

const MAINT_RESERVED_CODES = ['DENAH', 'LAYOUT', 'TOKO', 'STORE', 'SCAN', 'FILE', 'PDF', 'NEW', 'BARU', 'FLOOR', 'LANTAI', 'COPY', 'FINAL', 'REVISI', 'MR', 'DIY', 'UPDATE'];
function maintIsPlausibleNewStore_(fileName, code) {
  if (MAINT_RESERVED_CODES.indexOf(code) !== -1) return false;
  return /^[A-Za-z0-9]{2,10}\s*[-–—_]\s*\S/.test(String(fileName).trim());
}

/** Memproses semua PDF di _INBOX_DENAH. */
function maintProcessInbox_(budgetMs) {
  const t0 = Date.now();
  const inbox = maintSystemFolder_(MAINT_FOLDER_INBOX);
  const it = inbox.getFiles();
  const results = [];
  while (it.hasNext()) {
    const f = it.next();
    if (Date.now() - t0 > budgetMs) break;
    if (f.getMimeType() !== MimeType.PDF && !/\.pdf$/i.test(f.getName())) continue;
    const parsed = maintParseStoreFile_(f.getName());
    const code = parsed ? parsed.code : '';
    if (!maintValidCode_(code)) { maintMoveToFailed_(f, 'Nama file tidak diawali kode toko. Pakai "KODE - Nama Toko.pdf".'); maintLog_('ERROR', '', 'Nama file tidak valid: ' + f.getName()); continue; }
    // Toko BARU hanya dibuat bila nama file jelas "KODE - Nama" dan kode bukan kata umum:
    // mencegah "Denah Solo Square.pdf" membuat toko palsu berkode DENAH.
    if (!maintRegistryRead_(false).byCode[code] && !maintIsPlausibleNewStore_(f.getName(), code)) {
      maintMoveToFailed_(f, 'Kode "' + code + '" tidak terdaftar dan nama file bukan format "KODE - Nama Toko.pdf".');
      maintLog_('ERROR', '', 'Toko baru ditolak (format nama file): ' + f.getName());
      continue;
    }
    try {
      results.push(maintIngestDenah_(f.getBlob(), code, parsed.name, f));
    } catch (err) {
      maintMoveToFailed_(f, String(err && err.message || err));
      maintLog_('ERROR', code, 'Denah gagal (' + f.getName() + '): ' + (err && err.message || err));
    }
  }
  return results;
}

/** Upload denah dari portal. */
function maintUploadDenah_(body) {
  if (String(body.role || '').toLowerCase() === 'guest') return { ok: false, error: 'Akun guest tidak boleh upload denah.' };
  const code = maintNormCode_(body.store);
  if (!maintValidCode_(code)) return { ok: false, error: 'Kode toko tidak valid (2-10 huruf/angka).' };
  if (!body.base64) return { ok: false, error: 'File kosong.' };
  const bytes = Utilities.base64Decode(String(body.base64));
  if (bytes.length > MAINT_MAX_PDF_MB * 1024 * 1024) return { ok: false, error: 'PDF lebih dari ' + MAINT_MAX_PDF_MB + ' MB. Taruh langsung di folder _INBOX_DENAH di Drive.' };
  if (String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) !== '%PDF') return { ok: false, error: 'File bukan PDF yang valid.' };

  const known = maintRegistryRead_(true).byCode[code];
  const name = (known && known.name) || maintSafeName_(body.storeName) || code;
  if (!known && !maintSafeName_(body.storeName)) return { ok: false, error: 'Toko baru: isi nama toko.' };

  if (!maintBusyAcquire_()) return { ok: false, error: 'Sistem sedang menyiapkan folder toko. Coba lagi 1-2 menit.' };
  try {
    const blob = Utilities.newBlob(bytes, 'application/pdf', maintSafeName_(body.fileName) || ('Denah_' + code + '.pdf'));
    const r = maintIngestDenah_(blob, code, name, null);
    return { ok: true, result: r, overview: maintBuildOverview_(maintStore_(code)) };
  } finally {
    maintBusyRelease_();
  }
}

// ---------------------------------------------------------------------------
// DENAH INTERAKTIF: kotak rak + alamat (klik kotak -> isi alamat)
// ---------------------------------------------------------------------------
function maintFloorKey_(v) { return String(v === null || v === undefined ? '' : v).trim().toUpperCase(); }
function maintValidFloor_(f) { return /^[A-Z0-9][A-Z0-9._-]{0,9}$/.test(f); }
function maintValidAddress_(a) { return /^[A-Z0-9][A-Z0-9._\/-]{0,23}$/.test(a); }
function maintRound1_(n) { return Math.round(n * 10) / 10; }

/** Membaca denah toko: [{floor, w, h, shapes:[{id,x,y,w,h,address}]}]. Sheet belum ada = []. */
function maintAngle_(v) { const n = Number(v); return isFinite(n) && Math.abs(n) <= 45 ? Math.round(n * 10) / 10 : 0; }

function maintIsActive_(v) {
  if (v === '' || v === null || v === undefined) return true; // kosong = aktif
  const s = String(v).trim().toUpperCase();
  return !(s === 'FALSE' || s === 'NO' || s === 'N' || s === '0' || s === 'TIDAK' || s === 'NONAKTIF' || s === 'INACTIVE');
}

/** Validasi data URL PNG dari klien: harus PNG asli, maks. MAINT_MAX_LINES_BYTES. Mengembalikan {b64} atau {error}. */
function maintCheckLinesPng_(dataUrl) {
  const m = /^data:image\/png;base64,([A-Za-z0-9+\/]+={0,2})$/.exec(String(dataUrl || ''));
  if (!m) return { error: 'Gambar garis harus berupa PNG (data URL base64).' };
  if (m[1].length > Math.ceil(MAINT_MAX_LINES_BYTES * 4 / 3) + 8) return { error: 'Gambar garis terlalu besar (maks. ' + Math.round(MAINT_MAX_LINES_BYTES / 1024) + ' KB).' };
  let bytes;
  try { bytes = Utilities.base64Decode(m[1]); } catch (e) { return { error: 'Gambar garis rusak (base64 tidak valid).' }; }
  if (bytes.length > MAINT_MAX_LINES_BYTES) return { error: 'Gambar garis terlalu besar (maks. ' + Math.round(MAINT_MAX_LINES_BYTES / 1024) + ' KB).' };
  if (!(bytes[0] === -119 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71)) return { error: 'Gambar garis bukan PNG yang valid.' };
  return { b64: m[1] };
}

/** Lantai yang punya gambar garis: hanya kolom `floor` yang dibaca (data PNG besar tidak ikut dimuat tiap overview). */
function maintLinesFloors_(ss) {
  const sh = ss.getSheetByName(MAINT_SHEET_DENAH_LINES);
  const out = {};
  if (!sh || sh.getLastRow() < 2) return out;
  const header = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), 1)).getValues()[0].map(function (h) { return String(h).trim(); });
  const c = header.indexOf('floor');
  if (c < 0) return out;
  sh.getRange(2, c + 1, sh.getLastRow() - 1, 1).getValues().forEach(function (r) { const f = maintFloorKey_(r[0]); if (f) out[f] = true; });
  return out;
}

/** Ganti seluruh gambar garis satu lantai. base64 = null -> hapus gambar lantai itu. */
function maintWriteLines_(ss, floor, base64) {
  const sh = maintEnsureSheet_(ss, MAINT_SHEET_DENAH_LINES, MAINT_DENAH_LINES_HEADER);
  const keep = maintReadSheet_(sh).rows.filter(function (r) { return maintFloorKey_(r.floor) !== floor; })
    .map(function (r) { return { floor: maintFloorKey_(r.floor), seq: Number(r.seq) || 0, data: String(r.data || '') }; });
  if (base64) {
    for (let i = 0, n = 0; i < base64.length; i += MAINT_LINES_CHUNK, n++) keep.push({ floor: floor, seq: n, data: base64.substr(i, MAINT_LINES_CHUNK) });
  }
  maintWriteTable_(sh, keep, ['floor', 'data']);
}

/** GET denahLines: data URL PNG garis bersih satu lantai (potongan digabung berdasarkan seq). */
function maintGetDenahLines_(store, floorRaw) {
  const floor = maintFloorKey_(floorRaw);
  if (!maintValidFloor_(floor)) return { ok: false, error: 'Nama lantai tidak valid.' };
  const ss = SpreadsheetApp.openById(store.spreadsheetId);
  const sh = ss.getSheetByName(MAINT_SHEET_DENAH_LINES);
  if (!sh) return { ok: false, error: 'Lantai ' + floor + ' belum punya gambar garis.' };
  const parts = maintReadSheet_(sh).rows.filter(function (r) { return maintFloorKey_(r.floor) === floor; })
    .sort(function (a, b) { return (Number(a.seq) || 0) - (Number(b.seq) || 0); });
  if (!parts.length) return { ok: false, error: 'Lantai ' + floor + ' belum punya gambar garis.' };
  const fl = maintReadDenah_(ss).filter(function (f) { return f.floor === floor; })[0];
  return { ok: true, floor: floor, updatedAt: fl ? fl.updatedAt : '', dataUrl: 'data:image/png;base64,' + parts.map(function (r) { return String(r.data || ''); }).join('') };
}

/**
 * Pastikan semua alamat pra-isi punya baris di RACKS (satu kali baca + satu kali tulis; per-alamat terlalu lambat untuk 300+ rak).
 * Baris yang sudah ada diaktifkan/dipindah lantai hanya bila perlu. items = [{address, floor, zone}].
 */
function maintEnsureRacks_(ss, items) {
  if (!items.length) return 0;
  const sh = maintEnsureSheet_(ss, MAINT_SHEET_RACKS, MAINT_RACK_HEADER);
  const rd = maintReadSheet_(sh);
  const ci = function (n) { return rd.header.indexOf(n); };
  const byAddr = {};
  rd.rows.forEach(function (r) { const a = maintAddr_(r.address); if (a && !byAddr[a]) byAddr[a] = r; });
  const append = [];
  items.forEach(function (it) {
    const r = byAddr[it.address];
    if (r) {
      if (!maintIsActive_(r.active)) sh.getRange(r._row, ci('active') + 1).setValue('TRUE');
      if (String(r.floor).trim().toUpperCase() !== it.floor) sh.getRange(r._row, ci('floor') + 1).setNumberFormat('@').setValue(it.floor);
    } else {
      const rec = { address: it.address, floor: it.floor, zone: it.zone || '', active: 'TRUE' };
      append.push(rd.header.map(function (h) { return rec[h] === undefined ? '' : rec[h]; }));
      byAddr[it.address] = { _row: -1 };
    }
  });
  if (append.length) {
    const start = sh.getLastRow() + 1;
    const rg = sh.getRange(start, 1, append.length, rd.header.length);
    rg.setNumberFormat('@');
    rg.setValues(append);
  }
  return append.length;
}

function maintReadDenah_(ss, withLayout) {
  const lineFloors = maintLinesFloors_(ss);
  const fsh = ss.getSheetByName(MAINT_SHEET_DENAH_FLOORS);
  const dsh = ss.getSheetByName(MAINT_SHEET_DENAH);
  const byFloor = {};
  const order = [];
  if (fsh) maintReadSheet_(fsh).rows.forEach(function (r) {
    const f = maintFloorKey_(r.floor);
    if (!f || byFloor[f]) return;
    const lc = Number(r.layout) || 0;
    byFloor[f] = { floor: f, hasLines: !!lineFloors[f], w: Number(r.width) || 0, h: Number(r.height) || 0, updatedAt: String(r.updated_at || ''), layoutCount: lc, hasLayout: lc > 0, shapes: [] };
    order.push(f);
  });
  if (dsh) maintReadSheet_(dsh).rows.forEach(function (r) {
    const fl = byFloor[maintFloorKey_(r.floor)];
    if (!fl) return;
    const x = Number(r.x), y = Number(r.y), w = Number(r.w), h = Number(r.h);
    if (!isFinite(x) || !isFinite(y) || !(w > 0) || !(h > 0)) return;
    fl.shapes.push({ id: String(r.shape_id), x: x, y: y, w: w, h: h, address: maintAddr_(r.address), angle: maintAngle_(r.angle),
      size: MAINT_RACK_SIZES.indexOf(String(r.size || '')) >= 0 ? String(r.size) : '', kind: MAINT_RACK_KINDS.indexOf(String(r.kind || '')) >= 0 ? String(r.kind) : '' });
  });
  if (withLayout) {
    const lsh = ss.getSheetByName(MAINT_SHEET_DENAH_LAYOUT);
    if (lsh) {
      const parts = {};
      maintReadSheet_(lsh).rows.forEach(function (r) { (parts[maintFloorKey_(r.floor)] = parts[maintFloorKey_(r.floor)] || []).push({ seq: Number(r.seq) || 0, data: String(r.data || '') }); });
      order.forEach(function (f) {
        const ps = parts[f];
        if (!ps || !byFloor[f].hasLayout) return;
        try { byFloor[f].layout = JSON.parse(ps.sort(function (a, b) { return a.seq - b.seq; }).map(function (q) { return q.data; }).join('')); } catch (e) { byFloor[f].layout = null; }
      });
    }
  }
  return order.map(function (k) { return byFloor[k]; });
}

/** Menulis ulang isi tabel (di bawah header) berdasarkan NAMA kolom. Kolom teks dipaksa '@' (cegah "01"/"1" berubah). */
function maintWriteTable_(sheet, rows, textCols) {
  const lastCol = Math.max(sheet.getLastColumn(), 1);
  const header = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) { return String(h).trim(); });
  const last = sheet.getLastRow();
  if (last > 1) sheet.getRange(2, 1, last - 1, header.length).clearContent();
  if (!rows.length) return;
  textCols.forEach(function (name) {
    const c = header.indexOf(name);
    if (c >= 0) sheet.getRange(2, c + 1, rows.length, 1).setNumberFormat('@');
  });
  sheet.getRange(2, 1, rows.length, header.length).setValues(rows.map(function (o) {
    return header.map(function (h) { return o[h] === undefined || o[h] === null ? '' : o[h]; });
  }));
}

function maintWriteDenah_(ss, denah) {
  const fsh = maintEnsureSheet_(ss, MAINT_SHEET_DENAH_FLOORS, MAINT_DENAH_FLOORS_HEADER);
  const dsh = maintEnsureSheet_(ss, MAINT_SHEET_DENAH, MAINT_DENAH_HEADER);
  const frows = [];
  const drows = [];
  denah.forEach(function (f) {
    frows.push({ floor: f.floor, width: f.w, height: f.h, updated_at: f.updatedAt || '', updated_by: f.updatedBy || '', layout: f.layoutCount || 0 });
    f.shapes.forEach(function (s) { drows.push({ floor: f.floor, shape_id: s.id, x: s.x, y: s.y, w: s.w, h: s.h, address: s.address || '', angle: s.angle || 0, size: s.size || '', kind: s.kind || '' }); });
  });
  maintWriteTable_(fsh, frows, ['floor', 'updated_at', 'updated_by']);
  maintWriteTable_(dsh, drows, ['floor', 'shape_id', 'address', 'size', 'kind']);
}

function maintIou_(a, b) {
  const ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const iy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  const inter = ix * iy;
  const uni = a.w * a.h + b.w * b.h - inter;
  return uni > 0 ? inter / uni : 0;
}

/** Aktif/nonaktifkan baris RACKS. Tidak membuat baris baru. */
function maintRackSetActive_(ss, address, active) {
  const sh = ss.getSheetByName(MAINT_SHEET_RACKS);
  if (!sh || !address) return;
  const rd = maintReadSheet_(sh);
  const col = rd.header.indexOf('active');
  if (col < 0) return;
  rd.rows.forEach(function (r) {
    if (maintAddr_(r.address) === address) sh.getRange(r._row, col + 1).setValue(active ? 'TRUE' : 'FALSE');
  });
}

/**
 * Memindahkan alamat pada satu kotak (old -> nu).
 *  - old ada & nu belum ada di RACKS: baris RACKS + riwayat MAINTENANCE di-RENAME (koreksi salah ketik tidak menghilangkan data).
 *  - selain itu: old dinonaktifkan, nu dibuat/diaktifkan.
 */
function maintMoveAddress_(ss, oldAddr, nuAddr, floor) {
  const rackSheet = maintEnsureSheet_(ss, MAINT_SHEET_RACKS, MAINT_RACK_HEADER);
  const rd = maintReadSheet_(rackSheet);
  const ci = function (n) { return rd.header.indexOf(n) + 1; };
  const rowOf = function (a) { return rd.rows.filter(function (r) { return maintAddr_(r.address) === a; })[0] || null; };
  const oldRow = oldAddr ? rowOf(oldAddr) : null;
  const nuRow = nuAddr ? rowOf(nuAddr) : null;

  if (oldRow && nuAddr && !nuRow) {
    rackSheet.getRange(oldRow._row, ci('address')).setNumberFormat('@').setValue(nuAddr);
    rackSheet.getRange(oldRow._row, ci('floor')).setNumberFormat('@').setValue(floor);
    rackSheet.getRange(oldRow._row, ci('active')).setValue('TRUE');
    const dsh = ss.getSheetByName(MAINT_SHEET_DATA);
    if (dsh) {
      const dd = maintReadSheet_(dsh);
      dd.rows.forEach(function (r) {
        if (maintAddr_(r.address) !== oldAddr) return;
        dsh.getRange(r._row, dd.header.indexOf('address') + 1).setNumberFormat('@').setValue(nuAddr);
        const fc = dd.header.indexOf('floor');
        if (fc >= 0) dsh.getRange(r._row, fc + 1).setNumberFormat('@').setValue(floor);
      });
    }
    return;
  }
  if (oldRow) rackSheet.getRange(oldRow._row, ci('active')).setValue('FALSE');
  if (nuAddr) {
    if (nuRow) {
      rackSheet.getRange(nuRow._row, ci('active')).setValue('TRUE');
      rackSheet.getRange(nuRow._row, ci('floor')).setNumberFormat('@').setValue(floor);
    } else {
      const row = rackSheet.getLastRow() + 1;
      const rec = { address: nuAddr, floor: floor, zone: '', active: 'TRUE' };
      rackSheet.getRange(row, 1, 1, rd.header.length).setNumberFormat('@')
        .setValues([rd.header.map(function (h) { return rec[h] === undefined ? '' : rec[h]; })]);
    }
  }
}

/** Pembungkus tulis: tolak guest, kunci, buka database toko, kembalikan overview terbaru bila ok. */
function maintWriteStore_(body, fn) {
  if (String(body.role || '').toLowerCase() === 'guest') return { ok: false, error: 'Akun guest tidak boleh mengubah denah.' };
  const store = maintStore_(body.store);
  const user = String(body.user || '').slice(0, 60);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = SpreadsheetApp.openById(store.spreadsheetId);
    const r = fn(ss, store, user);
    if (r && r.ok) {
      SpreadsheetApp.flush();
      r.overview = maintBuildOverview_(store);
    }
    return r;
  } finally {
    lock.releaseLock();
  }
}

function maintLogDenah_(ss, store, user, address, payload) {
  const log = maintEnsureSheet_(ss, MAINT_SHEET_LOG, MAINT_LOG_HEADER);
  log.appendRow([maintNow_(), store.code, address || '', user, 'DENAH', JSON.stringify(payload)]);
}

/** Simpan hasil konversi satu lantai. Alamat lama dipertahankan pada kotak yang posisinya sama (IoU >= 0.5). */
function maintSaveDenah_(body) {
  return maintWriteStore_(body, function (ss, store, user) {
    const floor = maintFloorKey_(body.floor);
    if (!maintValidFloor_(floor)) return { ok: false, error: 'Nama lantai tidak valid (1-10 huruf/angka, mis. 1, 2, B1).' };
    const W = Number(body.width), H = Number(body.height);
    if (!(W >= 50 && W <= 20000 && H >= 50 && H <= 20000)) return { ok: false, error: 'Ukuran denah tidak valid.' };
    const input = Array.isArray(body.shapes) ? body.shapes : [];
    if (!input.length) return { ok: false, error: 'Tidak ada kotak rak untuk disimpan.' };
    if (input.length > MAINT_MAX_SHAPES_PER_FLOOR) return { ok: false, error: 'Kotak terlalu banyak (maks. ' + MAINT_MAX_SHAPES_PER_FLOOR + ' per lantai).' };

    const clean = [];
    const preAddr = {};   // alamat pra-isi dari konverter (pola ular)
    for (let i = 0; i < input.length; i++) {
      const s = input[i] || {};
      const x = Number(s.x), y = Number(s.y), w = Number(s.w), h = Number(s.h);
      if (!isFinite(x) || !isFinite(y) || !isFinite(w) || !isFinite(h) || w < 3 || h < 3 || x < -2 || y < -2 || x + w > W + 2 || y + h > H + 2) {
        return { ok: false, error: 'Kotak ke-' + (i + 1) + ' tidak valid.' };
      }
      const size = String(s.size || ''), kind = String(s.kind || '');
      if (size && MAINT_RACK_SIZES.indexOf(size) < 0) return { ok: false, error: 'Kotak ke-' + (i + 1) + ': ukuran rak tidak dikenal (4ft/3ft/End).' };
      if (kind && MAINT_RACK_KINDS.indexOf(kind) < 0) return { ok: false, error: 'Kotak ke-' + (i + 1) + ': jenis rak tidak dikenal (G/W/B).' };
      const address = maintAddr_(s.address || '');
      if (address) {
        if (!maintValidAddress_(address)) return { ok: false, error: 'Kotak ke-' + (i + 1) + ': alamat "' + address + '" tidak valid.' };
        if (preAddr[address]) return { ok: false, error: 'Alamat ganda pada kiriman: ' + address };
        preAddr[address] = true;
      }
      clean.push({ x: maintRound1_(Math.max(0, x)), y: maintRound1_(Math.max(0, y)), w: maintRound1_(w), h: maintRound1_(h), address: address, size: size, kind: kind, angle: maintAngle_(s.angle), pre: !!address });
    }

    let linesB64 = null;
    if (body.linesPng) {
      const chk = maintCheckLinesPng_(body.linesPng);
      if (chk.error) return { ok: false, error: chk.error };
      linesB64 = chk.b64;
    }

    const denah = maintReadDenah_(ss, true);
    for (let i = 0; i < denah.length; i++) {
      if (denah[i].floor === floor) continue;
      for (let j = 0; j < denah[i].shapes.length; j++) {
        const a = denah[i].shapes[j].address;
        if (a && preAddr[a]) return { ok: false, error: 'Alamat ' + a + ' sudah dipakai di lantai ' + denah[i].floor + '.' };
      }
    }
    const existing = denah.filter(function (f) { return f.floor === floor; })[0];
    const old = existing ? existing.shapes : [];
    const usedOld = {};
    old.forEach(function (o, idx) { if (o.address && preAddr[o.address]) usedOld[idx] = true; });   // diklaim kiriman baru
    let carried = 0;
    // Pemotongan kanvas ke isi menggeser origin antar impor. Pergeseran dicari dengan pemungutan suara: untuk tiap pasangan
    // (kotak lama beralamat, kotak baru) berukuran mirip, hitung selisih posisi; selisih (dibulatkan 3 px) yang paling banyak
    // muncul = pergeseran. Tahan terhadap kotak yang ditambah/dihapus di tepi (tidak seperti membandingkan pojok bbox).
    // Pergeseran = selisih posisi yang paling banyak muncul antar pasangan kotak lama-baru berukuran mirip (suara terbanyak;
    // seri -> yang paling dekat ke nol). Denah nyata tidak periodik sempurna (rak 3ft/4ft, lorong, dinding berselang-seling),
    // sehingga pergeseran sebenarnya hampir selalu menang. Bila tetap ada seri persis, alamat dapat salah tempat: periksa hasilnya.
    const votes = {};
    let maxVotes = 0;
    old.forEach(function (o) {
      clean.forEach(function (n) {
        if (Math.abs(n.w - o.w) > 0.2 * o.w || Math.abs(n.h - o.h) > 0.2 * o.h) return;
        const key = Math.round((o.x - n.x) / 3) + ',' + Math.round((o.y - n.y) / 3);
        votes[key] = (votes[key] || 0) + 1;
        if (votes[key] > maxVotes) maxVotes = votes[key];
      });
    });
    let bestKey = null, bestNorm = 1e9;
    Object.keys(votes).forEach(function (k) {
      if (votes[k] < maxVotes) return;
      const parts = k.split(','), norm = Math.abs(Number(parts[0])) + Math.abs(Number(parts[1]));
      if (norm < bestNorm) { bestNorm = norm; bestKey = k; }
    });
    const off = bestKey ? { x: Number(bestKey.split(',')[0]) * 3, y: Number(bestKey.split(',')[1]) * 3 } : { x: 0, y: 0 };
    const shifted = function (q) { return { x: q.x + off.x, y: q.y + off.y, w: q.w, h: q.h }; };
    clean.forEach(function (n) {
      if (n.pre) return;
      let best = -1, bestIou = 0.5;
      old.forEach(function (o, idx) {
        if (!o.address || usedOld[idx]) return;
        const v = maintIou_(shifted(n), o);
        if (v >= bestIou) { bestIou = v; best = idx; }
      });
      if (best >= 0) { usedOld[best] = true; n.address = old[best].address; carried++; }
    });
    let dropped = 0;
    old.forEach(function (o, idx) {
      if (o.address && !usedOld[idx]) { maintRackSetActive_(ss, o.address, false); dropped++; }
    });
    clean.forEach(function (n, i) { n.id = floor + '-' + ('000' + (i + 1)).slice(-4); });

    // lapisan layout (opsional): dinding (fills), garis berwarna, teks area; JSON dipecah <= 40.000 karakter per baris
    let chunks = [];
    if (body.layout !== undefined && body.layout !== null) {
      const lay = maintCleanLayout_(body.layout, W, H);
      if (lay.error) return { ok: false, error: lay.error };
      const json = JSON.stringify(lay.layout);
      if (json.length > MAINT_MAX_LAYOUT_CHARS) return { ok: false, error: 'Layout terlalu besar (maks. ' + Math.round(MAINT_MAX_LAYOUT_CHARS / 1024) + ' KB).' };
      for (let p = 0; p < json.length; p += MAINT_LINES_CHUNK) chunks.push(json.slice(p, p + MAINT_LINES_CHUNK));
    }
    const lsh = maintEnsureSheet_(ss, MAINT_SHEET_DENAH_LAYOUT, MAINT_DENAH_LAYOUT_HEADER);
    const keepLayout = maintReadSheet_(lsh).rows.filter(function (r) { return maintFloorKey_(r.floor) !== floor; })
      .map(function (r) { return { floor: maintFloorKey_(r.floor), seq: Number(r.seq) || 0, data: String(r.data || '') }; });
    chunks.forEach(function (c, i) { keepLayout.push({ floor: floor, seq: i + 1, data: c }); });
    maintWriteTable_(lsh, keepLayout, ['floor', 'data']);

    const rec = { floor: floor, w: W, h: H, shapes: clean, updatedAt: maintNow_(), updatedBy: user, layoutCount: chunks.length, hasLayout: chunks.length > 0 };
    if (existing) denah[denah.indexOf(existing)] = rec; else denah.push(rec);
    maintEnsureRacks_(ss, clean.filter(function (n) { return n.pre; }).map(function (n) { return { address: n.address, floor: floor, zone: n.address.split('-')[0] }; }));
    maintWriteDenah_(ss, denah);
    maintWriteLines_(ss, floor, linesB64);
    try { maintRegistryUpsert_({ code: store.code, last_denah_at: maintNow_() }); } catch (e) { /* registri tidak boleh menggagalkan simpan */ }
    maintLogDenah_(ss, store, user, '', { action: 'saveDenah', floor: floor, shapes: clean.length, carried: carried, dropped: dropped, layout: chunks.length });
    return { ok: true, floor: floor, count: clean.length, carried: carried, dropped: dropped, hasLines: !!linesB64, prefilled: Object.keys(preAddr).length };
  });
}

/** Validasi lapisan layout dari portal: fills [x,y,w,h,warna], lines [x1,y1,x2,y2,warna,gaya], texts [x,y,w,h,teks]. */
function maintCleanLayout_(lay, W, H) {
  if (!lay || typeof lay !== 'object') return { error: 'Layout tidak valid.' };
  const num = function (v) { return typeof v === 'number' && isFinite(v) && v >= -5 && v <= 20000; };
  const col = function (c) { return /^[0-9A-Fa-f]{6}$/.test(String(c)) ? String(c).toUpperCase() : null; };
  const out = { fills: [], lines: [], texts: [] };
  const fills = Array.isArray(lay.fills) ? lay.fills : [], lines = Array.isArray(lay.lines) ? lay.lines : [], texts = Array.isArray(lay.texts) ? lay.texts : [];
  if (fills.length > 600 || lines.length > 4000 || texts.length > 300) return { error: 'Layout terlalu rumit (fills/garis/teks melebihi batas).' };
  for (let i = 0; i < fills.length; i++) {
    const f = fills[i], c = Array.isArray(f) ? col(f[4]) : null;
    if (!Array.isArray(f) || !num(f[0]) || !num(f[1]) || !num(f[2]) || !num(f[3]) || !c) return { error: 'Dinding ke-' + (i + 1) + ' tidak valid.' };
    out.fills.push([maintRound1_(f[0]), maintRound1_(f[1]), maintRound1_(f[2]), maintRound1_(f[3]), c]);
  }
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i], c = Array.isArray(l) ? col(l[4]) : null;
    if (!Array.isArray(l) || !num(l[0]) || !num(l[1]) || !num(l[2]) || !num(l[3]) || !c || ['thin', 'medium', 'thick'].indexOf(l[5]) < 0) return { error: 'Garis ke-' + (i + 1) + ' tidak valid.' };
    out.lines.push([maintRound1_(l[0]), maintRound1_(l[1]), maintRound1_(l[2]), maintRound1_(l[3]), c, l[5]]);
  }
  for (let i = 0; i < texts.length; i++) {
    const t = texts[i];
    if (!Array.isArray(t) || !num(t[0]) || !num(t[1]) || !num(t[2]) || !num(t[3]) || typeof t[4] !== 'string' || !t[4].trim() || t[4].length > 80) return { error: 'Teks ke-' + (i + 1) + ' tidak valid.' };
    out.texts.push([maintRound1_(t[0]), maintRound1_(t[1]), maintRound1_(t[2]), maintRound1_(t[3]), t[4].trim()]);
  }
  return { layout: out };
}

/** Klik 1x pada kotak -> isi/ubah/hapus alamat rak. Alamat unik per toko. */
function maintAssignAddress_(body) {
  return maintWriteStore_(body, function (ss, store, user) {
    const floor = maintFloorKey_(body.floor);
    const shapeId = String(body.shapeId || '').trim();
    const addr = maintAddr_(body.address); // '' = hapus alamat
    if (addr && !maintValidAddress_(addr)) return { ok: false, error: 'Alamat tidak valid. Pakai huruf/angka, boleh - . _ / (maks. 24 karakter, tanpa spasi).' };

    const denah = maintReadDenah_(ss);
    const fl = denah.filter(function (f) { return f.floor === floor; })[0];
    const shape = fl ? fl.shapes.filter(function (s) { return s.id === shapeId; })[0] : null;
    if (!shape) return { ok: false, error: 'Kotak tidak ditemukan (denah mungkin baru diperbarui). Muat ulang halaman.' };

    if (addr) {
      for (let i = 0; i < denah.length; i++) {
        for (let j = 0; j < denah[i].shapes.length; j++) {
          const o = denah[i].shapes[j];
          if (o.address === addr && o.id !== shapeId) return { ok: false, error: 'Alamat ' + addr + ' sudah dipakai kotak lain (lantai ' + denah[i].floor + ').' };
        }
      }
    }
    const before = shape.address;
    if (before === addr) return { ok: true, address: addr, unchanged: true };

    maintMoveAddress_(ss, before, addr, floor);
    shape.address = addr;
    maintWriteDenah_(ss, denah);
    maintLogDenah_(ss, store, user, addr || before, { action: 'assignAddress', floor: floor, shapeId: shapeId, from: before, to: addr });
    return { ok: true, address: addr };
  });
}

function maintShapeBox_(body) {
  const x = Number(body.x), y = Number(body.y), w = Number(body.w), h = Number(body.h);
  if (!isFinite(x) || !isFinite(y) || !isFinite(w) || !isFinite(h) || w < 3 || h < 3 || x < 0 || y < 0) return null;
  return { x: maintRound1_(x), y: maintRound1_(y), w: maintRound1_(w), h: maintRound1_(h) };
}

function maintAddShape_(body) {
  return maintWriteStore_(body, function (ss, store, user) {
    const floor = maintFloorKey_(body.floor);
    const box = maintShapeBox_(body);
    if (!box) return { ok: false, error: 'Ukuran kotak tidak valid.' };
    const denah = maintReadDenah_(ss);
    const fl = denah.filter(function (f) { return f.floor === floor; })[0];
    if (!fl) return { ok: false, error: 'Lantai ' + floor + ' belum punya denah.' };
    if (box.x + box.w > fl.w + 2 || box.y + box.h > fl.h + 2) return { ok: false, error: 'Kotak di luar area denah.' };
    if (fl.shapes.length >= MAINT_MAX_SHAPES_PER_FLOOR) return { ok: false, error: 'Kotak terlalu banyak untuk satu lantai.' };
    let max = 0;
    fl.shapes.forEach(function (s) { const n = Number(String(s.id).split('-').pop()); if (n > max) max = n; });
    const id = floor + '-' + ('000' + (max + 1)).slice(-4);
    const size = String(body.size || ''), kind = String(body.kind || '');
    if (size && MAINT_RACK_SIZES.indexOf(size) < 0) return { ok: false, error: 'Ukuran rak tidak dikenal (4ft/3ft/End).' };
    if (kind && MAINT_RACK_KINDS.indexOf(kind) < 0) return { ok: false, error: 'Jenis rak tidak dikenal (G/W/B).' };
    fl.shapes.push({ id: id, x: box.x, y: box.y, w: box.w, h: box.h, address: '', size: size, kind: kind });
    maintWriteDenah_(ss, denah);
    maintLogDenah_(ss, store, user, '', { action: 'addShape', floor: floor, shapeId: id });
    return { ok: true, shapeId: id };
  });
}

function maintDeleteShape_(body) {
  return maintWriteStore_(body, function (ss, store, user) {
    const floor = maintFloorKey_(body.floor);
    const shapeId = String(body.shapeId || '').trim();
    const denah = maintReadDenah_(ss);
    const fl = denah.filter(function (f) { return f.floor === floor; })[0];
    const idx = fl ? fl.shapes.map(function (s) { return s.id; }).indexOf(shapeId) : -1;
    if (idx < 0) return { ok: false, error: 'Kotak tidak ditemukan. Muat ulang halaman.' };
    const gone = fl.shapes.splice(idx, 1)[0];
    if (gone.address) maintRackSetActive_(ss, gone.address, false);
    maintWriteDenah_(ss, denah);
    maintLogDenah_(ss, store, user, gone.address, { action: 'deleteShape', floor: floor, shapeId: shapeId });
    return { ok: true };
  });
}

/** Toko baru lewat portal (belum ada di Master): buat folder + database. */
function maintCreateStore_(body) {
  if (String(body.role || '').toLowerCase() === 'guest') return { ok: false, error: 'Akun guest tidak boleh membuat toko.' };
  const code = maintNormCode_(body.store);
  if (!maintValidCode_(code)) return { ok: false, error: 'Kode toko tidak valid (2-10 huruf/angka).' };
  const known = maintRegistryRead_(true).byCode[code];
  if (known && known.status === 'READY') return { ok: true, existed: true, code: code };
  const name = maintSafeName_(body.storeName);
  if (name.length < 2) return { ok: false, error: 'Toko baru: isi nama toko.' };
  if (!maintBusyAcquire_()) return { ok: false, error: 'Sistem sedang menyiapkan folder toko. Coba lagi 1-2 menit.' };
  try {
    const reg = maintProvisionStore_(code, name, 'DENAH');
    return { ok: true, existed: false, code: reg.code, name: reg.name };
  } finally {
    maintBusyRelease_();
  }
}

/** Arsipkan file denah asli (PDF/PNG/JPG) ke folder Denah toko. Tidak mengubah data. */
function maintArchiveDenah_(body) {
  if (String(body.role || '').toLowerCase() === 'guest') return { ok: false, error: 'Akun guest tidak boleh upload.' };
  const store = maintStore_(body.store);
  if (!body.base64) return { ok: false, error: 'File kosong.' };
  const bytes = Utilities.base64Decode(String(body.base64));
  if (bytes.length > MAINT_MAX_PDF_MB * 1024 * 1024) return { ok: false, error: 'File lebih dari ' + MAINT_MAX_PDF_MB + ' MB.' };
  const b = bytes;
  let ext = '', mime = '';
  if (String.fromCharCode(b[0], b[1], b[2], b[3]) === '%PDF') { ext = 'pdf'; mime = 'application/pdf'; }
  else if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47) { ext = 'png'; mime = 'image/png'; }
  else if (b[0] === 0xFF && b[1] === 0xD8) { ext = 'jpg'; mime = 'image/jpeg'; }
  else return { ok: false, error: 'Format file tidak dikenali (PDF/PNG/JPG).' };
  if (!store.reg || !store.reg.denah_folder_id) return { ok: false, error: 'Folder Denah toko belum ada.' };
  const stamp = Utilities.formatDate(new Date(), MAINT_TZ, 'yyyyMMdd-HHmm');
  const file = DriveApp.getFolderById(store.reg.denah_folder_id).createFile(Utilities.newBlob(bytes, mime, 'Denah_' + store.code + '_' + stamp + '.' + ext));
  return { ok: true, fileName: file.getName() };
}

// ---------------------------------------------------------------------------
// TRIGGER OTOMATIS & SETUP (jalankan dari editor Apps Script)
// ---------------------------------------------------------------------------
/** Dipanggil trigger tiap 5 menit. */
function maintAutoTick() {
  maintCheckConfig_();
  if (!maintBusyAcquire_()) return;
  try {
    const t0 = Date.now();
    const p = maintProvisionPending_(MAINT_TICK_BUDGET_MS * 0.7);
    maintProcessInbox_(Math.max(10000, MAINT_TICK_BUDGET_MS - (Date.now() - t0)));
  } finally {
    maintBusyRelease_();
  }
}

function maintInstallTrigger_() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'maintAutoTick') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('maintAutoTick').timeBased().everyMinutes(5).create();
}

/**
 * JALANKAN SEKALI. Memeriksa konfigurasi, membuat folder sistem + registri + log,
 * memasang trigger 5 menit, lalu langsung menyiapkan toko dari Master (folder + database).
 * Bila toko banyak dan waktu habis, sisanya dilanjutkan trigger otomatis.
 */
function setupSemuaOtomatis() {
  maintCheckConfig_();
  const root = DriveApp.getFolderById(MAINT_ROOT_FOLDER_ID);   // gagal jelas bila ID salah
  const master = maintReadMasterStores_();
  if (!master.length) throw new Error('Tidak ada toko terbaca di Master (sheet "' + MAINT_MASTER_SHEET_NAME + '"). Pastikan ada kolom kode & nama toko.');
  maintSystemFolder_(MAINT_FOLDER_INBOX);
  maintSystemFolder_(MAINT_FOLDER_FAILED);
  maintRegistrySheet_();
  maintEnsureSheet_(SpreadsheetApp.openById(MAINT_MASTER_SPREADSHEET_ID), MAINT_SHEET_AUTOLOG, MAINT_AUTOLOG_HEADER);
  maintInstallTrigger_();
  Logger.log('Root: ' + root.getName() + ' | toko di Master: ' + master.length);
  if (!maintBusyAcquire_()) { Logger.log('Proses lain sedang berjalan; trigger akan melanjutkan.'); return; }
  try {
    const r = maintProvisionPending_(MAINT_TICK_BUDGET_MS);
    Logger.log('Siap: ' + r.done + ' | gagal: ' + r.failed + ' | menunggu trigger: ' + r.left);
  } finally { maintBusyRelease_(); }
  Logger.log('Selesai. Deploy sebagai Web App lalu salin URL /exec ke js/maintenance.js.');
}

/** Diagnosa: status tiap toko. Lihat Execution log. */
function listDetectedStores() {
  maintRegistryRead_(true).list.forEach(function (s) { Logger.log(s.code + ' | ' + s.name + ' | ' + s.status + ' | rak: ' + s.rack_count + (s.error ? ' | ' + s.error : '')); });
}

/** Coba ulang toko berstatus ERROR / yang belum siap sekarang juga. */
function provisionSekarang() {
  maintCheckConfig_();
  if (!maintBusyAcquire_()) { Logger.log('Sedang sibuk.'); return; }
  try { Logger.log(JSON.stringify(maintProvisionPending_(MAINT_TICK_BUDGET_MS))); } finally { maintBusyRelease_(); }
}
