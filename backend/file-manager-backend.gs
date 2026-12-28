/* File Manager: baca isi & nama folder Drive secara live.
 * Project Apps Script TERSENDIRI. Deploy: Web App, Execute as: Me, Access: Anyone,
 * lalu tempel URL /exec ke FM_URL di js/drive-folder.js.
 * Hanya folder yang linknya ada di spreadsheet sumber (beserta subfoldernya) yang bisa dibaca. */
const CSV_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSLSxNv5RprtBuF1wZEylbpaO0hVA3M67_9-zdIrv5pX7lyKV1duYNfQKgcRIOD6_aATKTWjC3dSYyQ/pub?gid=119812050&single=true&output=csv';
const AUTH_URL = 'https://script.google.com/macros/s/AKfycbzhYQE332GrF29WtmOutpjQ-relOqbYiVSDQ_ic-whWSAuErJM28Xn5H7oOQ2k2ZpG5/exec';
const FOLDER_MIME = 'application/vnd.google-apps.folder';

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    if (!sesiSah_(body.token)) return json_({ ok: false, error: 'Sesi habis. Silakan login ulang.' });
    const terdaftar = idTerdaftar_();
    const boleh = id => terdaftar.indexOf(id) !== -1 || CacheService.getScriptCache().get('ok_' + id);

    if (body.action === 'names') {
      const names = {};
      (body.ids || []).slice(0, 200).filter(boleh).forEach(id => {
        try { names[id] = DriveApp.getFolderById(id).getName(); } catch (err) { /* bukan folder / tanpa akses */ }
      });
      return json_({ ok: true, names: names });
    }
    if (body.action === 'list') {
      if (!boleh(body.id)) return json_({ ok: false, error: 'Folder tidak terdaftar. Buka ulang dari Home.' });
      return json_(isiFolder_(body.id));
    }
    return json_({ ok: false, error: 'Aksi tidak dikenal.' });
  } catch (err) {
    return json_({ ok: false, error: 'Folder tidak bisa dibaca: ' + err.message });
  }
}

function isiFolder_(id) {
  const folder = DriveApp.getFolderById(id);
  const folders = [], files = [], izin = {};
  const addFolder = (fid, name) => { folders.push({ id: fid, name: name }); izin['ok_' + fid] = '1'; };

  const subs = folder.getFolders();
  while (subs.hasNext()) { const f = subs.next(); addFolder(f.getId(), f.getName()); }

  const it = folder.getFiles();
  while (it.hasNext()) {
    const f = it.next();
    if (f.getMimeType() === 'application/vnd.google-apps.shortcut' && f.getTargetMimeType() === FOLDER_MIME) {
      addFolder(f.getTargetId(), f.getName());
    } else {
      files.push({ name: f.getName(), url: f.getUrl() });
    }
  }
  if (folders.length) CacheService.getScriptCache().putAll(izin, 21600);
  const urut = (a, b) => a.name.localeCompare(b.name, 'id', { numeric: true });
  return { ok: true, name: folder.getName(), folders: folders.sort(urut), files: files.sort(urut) };
}

function sesiSah_(token) {
  if (!token) return false;
  const cache = CacheService.getScriptCache();
  const key = 't_' + Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, token));
  if (cache.get(key)) return true;
  const res = UrlFetchApp.fetch(AUTH_URL, {
    method: 'post', contentType: 'text/plain',
    payload: JSON.stringify({ action: 'verify', token: token })
  });
  const ok = JSON.parse(res.getContentText()).ok === true;
  if (ok) cache.put(key, '1', 300);
  return ok;
}

/** Semua ID Drive yang tertulis di spreadsheet sumber (cache 5 menit). */
function idTerdaftar_() {
  const cache = CacheService.getScriptCache();
  const simpan = cache.get('ids');
  if (simpan) return JSON.parse(simpan);
  const csv = UrlFetchApp.fetch(CSV_URL).getContentText();
  const ids = (csv.match(/(?:folders\/|[?&]id=)[\w-]{10,}/g) || []).map(s => s.replace(/^.*[\/=]/, ''));
  cache.put('ids', JSON.stringify(ids), 300);
  return ids;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
