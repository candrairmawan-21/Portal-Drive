/**
 * Jawaban bergambar SWIFT. Satu project dengan ai-sop-backend.gs.
 * Script Property IMAGE_FOLDER_ID = folder Drive berisi katalog.json + gambar.
 * Folder HARUS di luar folder pustaka SOP dan tidak perlu dibagikan.
 */
const IMG_AUTH_URL = 'https://script.google.com/macros/s/AKfycbzhYQE332GrF29WtmOutpjQ-relOqbYiVSDQ_ic-whWSAuErJM28Xn5H7oOQ2k2ZpG5/exec';
const IMG_MAX = 3;
const IMG_TAG = /\[\[\s*GAMBAR\s*:([^\]]*)\]\]/gi;

function imgCatalog_() {
  const id = PropertiesService.getScriptProperties().getProperty('IMAGE_FOLDER_ID');
  if (!id) return null;
  try {
    const cache = CacheService.getScriptCache();
    let raw = cache.get('img_catalog');
    if (!raw) {
      raw = DriveApp.getFolderById(id).getFilesByName('katalog.json').next().getBlob().getDataAsString();
      cache.put('img_catalog', raw, 300);
    }
    return { folder: id, data: JSON.parse(raw) };
  } catch (e) {
    console.log('Katalog gambar gagal dibaca: ' + e.message);
    return null; // jawaban teks tetap jalan
  }
}

function imgInstruction_() {
  const c = imgCatalog_();
  if (!c) return '';
  return '\n\nKATALOG GAMBAR (ID | status | nama | SKU | keterangan):\n' +
    c.data.items.map(function (x) { return [x.id, x.status, x.nama, x.sku, x.ket].join(' | '); }).join('\n') +
    '\nCATATAN RESMI: ' + c.data.notes.join(' ') +
    '\nJika gambar membantu menjawab, tulis di baris paling akhir: [[GAMBAR:ID1,ID2]] (maksimal ' + IMG_MAX + ').' +
    ' Pilih hanya yang benar-benar relevan. Gambar berstatus SALAH hanya boleh dipakai sebagai contoh yang dilarang.' +
    ' Jangan menampilkan gambar untuk pertanyaan di luar isi katalog, dan jangan menyebut ID di dalam teks jawaban.';
}

function imgTokenValid_(token) {
  if (!token) return false;
  try {
    const res = UrlFetchApp.fetch(IMG_AUTH_URL, {
      method: 'post', contentType: 'text/plain;charset=utf-8',
      payload: JSON.stringify({ action: 'verify', token: token }), muteHttpExceptions: true
    });
    return JSON.parse(res.getContentText()).ok === true;
  } catch (e) {
    return false;
  }
}

/** Buang tag dari jawaban; lampirkan gambar hanya untuk sesi portal yang sah. */
function imgAttach_(answer, token) {
  const ids = [];
  const text = String(answer).replace(IMG_TAG, function (m, list) {
    list.split(',').forEach(function (s) { if (s.trim()) ids.push(s.trim().toUpperCase()); });
    return '';
  }).trim();
  const out = { answer: text, images: [] };
  const c = ids.length ? imgCatalog_() : null;
  if (!c || !imgTokenValid_(token)) return out;
  try {
    const folder = DriveApp.getFolderById(c.folder);
    c.data.items.filter(function (x) { return ids.indexOf(x.id) >= 0; }).slice(0, IMG_MAX).forEach(function (x) {
      const files = folder.getFilesByName(x.id + '.jpg');
      if (!files.hasNext()) return;
      out.images.push({
        nama: x.nama, status: x.status, ket: x.ket, sku: x.sku,
        src: 'data:image/jpeg;base64,' + Utilities.base64Encode(files.next().getBlob().getBytes())
      });
    });
  } catch (e) {
    console.log('Gambar gagal dilampirkan: ' + e.message);
  }
  return out;
}
