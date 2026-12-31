/**
 * Superior Visit: catatan temuan saat superior mengunjungi toko.
 * Project Apps Script TERSENDIRI. Pasang:
 *  1. Tempel file ini, jalankan sekali setupSuperiorVisit() (membuat spreadsheet database, ID disimpan di Script Properties).
 *  2. Deploy > Web app > Execute as: Me, Who has access: Anyone.
 *  3. Tempel URL /exec ke SV_API_URL di js/superior-visit.js.
 * Catatan tidak pernah dihapus; setiap perubahan juga dicatat di tab LOG.
 */
const SV_AUTH_URL = 'https://script.google.com/macros/s/AKfycbzhYQE332GrF29WtmOutpjQ-relOqbYiVSDQ_ic-whWSAuErJM28Xn5H7oOQ2k2ZpG5/exec';
const SV_HEADER = ['id', 'store_code', 'store_name', 'visit_date', 'finding', 'pic', 'date_solved', 'created_at', 'created_by', 'updated_at', 'updated_by'];
const SV_LOG_HEADER = ['timestamp', 'user', 'action', 'data'];

function setupSuperiorVisit() {
  const props = PropertiesService.getScriptProperties();
  let id = props.getProperty('SV_SHEET_ID');
  if (!id) {
    id = SpreadsheetApp.create('Database Superior Visit').getId();
    props.setProperty('SV_SHEET_ID', id);
  }
  svSheet_('VISIT', SV_HEADER);
  svSheet_('LOG', SV_LOG_HEADER);
  UrlFetchApp.fetch(SV_AUTH_URL, { muteHttpExceptions: true }); // memicu izin akses eksternal
  Logger.log('Database: https://docs.google.com/spreadsheets/d/' + id);
}

function svSheet_(name, header) {
  const id = PropertiesService.getScriptProperties().getProperty('SV_SHEET_ID');
  if (!id) throw new Error('Jalankan setupSuperiorVisit() dulu.');
  const ss = SpreadsheetApp.openById(id);
  const sh = ss.getSheetByName(name) || ss.insertSheet(name);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    const user = svUser_(body);
    if (!user) return svJson_({ ok: false, error: 'Sesi habis. Silakan login ulang.' });
    if (user.role === 'guest') return svJson_({ ok: false, error: 'Akun guest tidak memiliki akses.' });
    if (body.action === 'list') return svJson_({ ok: true, rows: svRows_(body.store) });
    if (body.action === 'add') return svJson_(svAdd_(body, user));
    if (body.action === 'update') return svJson_(svUpdate_(body, user));
    return svJson_({ ok: false, error: 'Aksi tidak dikenal.' });
  } catch (err) {
    return svJson_({ ok: false, error: String(err && err.message || err) });
  }
}

/** Token wajib sah. Role/username dari server login bila dikirim; bila tidak, dari browser. */
function svUser_(body) {
  if (!body.token) return null;
  const res = JSON.parse(UrlFetchApp.fetch(SV_AUTH_URL, {
    method: 'post', contentType: 'text/plain', payload: JSON.stringify({ action: 'verify', token: body.token })
  }).getContentText());
  if (res.ok !== true) return null;
  return {
    name: String(res.username || body.user || '').slice(0, 60),
    role: String(res.role || body.role || '').toLowerCase()
  };
}

function svText_(v, max) { return String(v === null || v === undefined ? '' : v).trim().slice(0, max); }
function svToday_() { return Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd'); }
function svNow_() { return Utilities.formatDate(new Date(), 'Asia/Jakarta', "yyyy-MM-dd'T'HH:mm:ssXXX"); }
function svValidDate_(d) {
  return /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d && d <= svToday_();
}

function svAll_() {
  const sh = svSheet_('VISIT', SV_HEADER);
  return sh.getDataRange().getValues().slice(1).map(function (v, i) {
    const o = { _row: i + 2 };
    SV_HEADER.forEach(function (h, c) {
      o[h] = v[c] instanceof Date ? Utilities.formatDate(v[c], 'Asia/Jakarta', 'yyyy-MM-dd') : String(v[c]);
    });
    return o;
  });
}

function svRows_(store) {
  const code = svText_(store, 40);
  return svAll_().filter(function (r) { return code && r.store_code === code; });
}

function svWrite_(sh, row, rows) {
  const range = sh.getRange(row, 1, rows.length, SV_HEADER.length);
  range.setNumberFormat('@'); // teks polos: tanggal tidak berubah, isian "=..." tidak jadi rumus
  range.setValues(rows.map(function (o) { return SV_HEADER.map(function (h) { return o[h] || ''; }); }));
}

function svLog_(user, action, data) {
  const sh = svSheet_('LOG', SV_LOG_HEADER);
  const range = sh.getRange(sh.getLastRow() + 1, 1, 1, 4);
  range.setNumberFormat('@');
  range.setValues([[svNow_(), user.name, action, JSON.stringify(data).slice(0, 45000)]]);
}

function svAdd_(body, user) {
  if (user.role !== 'admin') return { ok: false, error: 'Hanya admin yang boleh menambah temuan.' };
  const code = svText_(body.store, 40), date = svText_(body.visitDate, 10);
  if (!code) return { ok: false, error: 'Toko belum dipilih.' };
  if (!svValidDate_(date)) return { ok: false, error: 'Tanggal visit tidak valid atau di masa depan.' };
  const items = Array.isArray(body.items) ? body.items.slice(0, 50) : [];
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const known = {};
    svAll_().forEach(function (r) { known[r.id] = true; });
    const now = svNow_();
    const rows = [];
    items.forEach(function (it) {
      const id = svText_(it.id, 60), finding = svText_(it.finding, 500);
      if (!id || !finding || known[id]) return; // id sama = kiriman ulang, jangan dobel
      known[id] = true;
      rows.push({ id: id, store_code: code, store_name: svText_(body.storeName, 100), visit_date: date,
        finding: finding, pic: svText_(it.pic, 60), created_at: now, created_by: user.name });
    });
    if (rows.length) {
      const sh = svSheet_('VISIT', SV_HEADER);
      svWrite_(sh, sh.getLastRow() + 1, rows);
      svLog_(user, 'add', rows);
    }
    SpreadsheetApp.flush();
    return { ok: true, added: rows.length, rows: svRows_(code) };
  } finally {
    lock.releaseLock();
  }
}

/** Tim toko/ABM/BM: isi PIC & date solved selama belum solved. Admin: boleh mengoreksi semua. */
function svUpdate_(body, user) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const r = svAll_().filter(function (x) { return x.id === String(body.id); })[0];
    if (!r) return { ok: false, error: 'Temuan tidak ditemukan.' };
    const admin = user.role === 'admin';
    if (r.date_solved && !admin) return { ok: false, error: 'Temuan sudah solved. Hanya admin yang boleh mengubah.' };
    const next = Object.assign({}, r);
    if (admin && body.finding !== undefined) next.finding = svText_(body.finding, 500);
    if (admin && body.visitDate !== undefined) next.visit_date = svText_(body.visitDate, 10);
    next.pic = svText_(body.pic, 60);
    next.date_solved = svText_(body.dateSolved, 10);
    if (!next.finding) return { ok: false, error: 'Temuan tidak boleh kosong.' };
    if (!svValidDate_(next.visit_date)) return { ok: false, error: 'Tanggal visit tidak valid.' };
    if (next.date_solved) {
      if (!svValidDate_(next.date_solved) || next.date_solved < next.visit_date) return { ok: false, error: 'Date solved harus di antara tanggal visit dan hari ini.' };
      if (!next.pic) return { ok: false, error: 'Isi PIC sebelum menandai solved.' };
    }
    next.updated_at = svNow_();
    next.updated_by = user.name;
    svWrite_(svSheet_('VISIT', SV_HEADER), r._row, [next]);
    svLog_(user, 'update', { before: r, after: next });
    SpreadsheetApp.flush();
    return { ok: true, rows: svRows_(r.store_code) };
  } finally {
    lock.releaseLock();
  }
}

function svJson_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
