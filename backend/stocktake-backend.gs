/**
 * Jadwal Stock Take — Web App read-only (project Apps Script TERPISAH).
 * Deploy > New deployment > Web app > Execute as: Me, Who has access: Anyone.
 * Tempel URL /exec ke STOCKTAKE_API_URL di js/stock-take.js.
 * Hanya isi kolom di ST_ALLOWED yang dikirim; kolom lain dikosongkan.
 */
const ST_SPREADSHEET_ID = '1soCKrs0rPAXe-4ggONbplRt83TqI1dsP0jsfXU51SA8';
const ST_ALLOWED = {
  'Schedule ST 2027': ['new store code', 'store name', '2027 st schedule', 'bm', 'abm', 'remark'],
  'Store Information Active': ['store code', 'store name', 'full name', 'bm', 'abm']
};

function doGet() {
  let out;
  try {
    const ss = SpreadsheetApp.openById(ST_SPREADSHEET_ID);
    const tz = ss.getSpreadsheetTimeZone();
    const read = function (name) {
      const sh = ss.getSheetByName(name);
      if (!sh) throw new Error('Sheet "' + name + '" tidak ditemukan');
      const rows = sh.getDataRange().getValues();
      const clean = function (v) { return String(v).trim().replace(/\s+/g, ' ').toLowerCase(); };
      const allowed = rows[0].map(function (h, c) {
        if (ST_ALLOWED[name].indexOf(clean(h)) >= 0) return true;
        // Kolom status toko aktif: berjudul "Status" atau berisi TRUE/Inactive.
        return name === 'Store Information Active' && (clean(h) === 'status' ||
          rows.some(function (r) { return ['true', 'inactive'].indexOf(clean(r[c])) >= 0; }));
      });
      return rows.map(function (r, i) {
        return r.map(function (v, c) {
          if (i > 0 && !allowed[c]) return '';
          return v instanceof Date ? Utilities.formatDate(v, tz, 'yyyy-MM-dd') : String(v);
        });
      });
    };
    out = { ok: true, schedule: read('Schedule ST 2027'), stores: read('Store Information Active') };
  } catch (e) {
    out = { ok: false, error: e.message };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}
