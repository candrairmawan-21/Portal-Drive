/* ==========================================================================
   MODUL LAYOUT TOKO — MAINTENANCE PROGRESS DASHBOARD
   ==========================================================================
   Menu: "Layout Toko" (section-maintenance di index.html).
   Backend: backend/maintenance-backend.gs (Apps Script terpisah).
   Data   : database masing-masing toko (1 Google Spreadsheet per toko).

   Aturan penting:
   - Status rak (COMPLETE / PENDING) ditentukan BACKEND. Frontend tidak pernah
     menghitung ulang kelengkapan; ia hanya menghitung agregat dari status itu:
         Progress = Rak Selesai / Total Rak Aktif x 100%
   - Semua teks dari spreadsheet di-escape (esc) sebelum masuk innerHTML.
   - Seluruh kode dibungkus IIFE; satu-satunya yang diekspos ke window adalah
     loadMaintenance (dipanggil switchView di app.js).
   ========================================================================== */
(function () {
    'use strict';

    // ISI dengan URL /exec hasil deploy backend/maintenance-backend.gs
    const MAINTENANCE_WEB_APP_URL = 'https://script.google.com/macros/s/AKfycby6jpE4Glj7Yh8Oz7IoQUyOzgFbpBYIHaMRH5YJmB4e0_F8mxxJ67BQJFqO_Y_r3E-4/exec';

    const TZ = 'Asia/Jakarta';
    const STALE_MS = 60 * 1000;        // buka menu lagi < 60 dtk: tidak fetch ulang
    const FETCH_TIMEOUT_MS = 45000;
    const SAVE_TIMEOUT_MS = 60000;

    const state = {
        stores: [],
        store: '',
        overview: null,
        racks: [],
        byAddr: {},
        status: 'all',       // all | complete | pending
        floor: null,         // null = semua lantai
        query: '',
        selected: null,      // alamat rak terpilih
        detailMsg: null,     // {kind:'ok'|'warn'|'err', text}
        fieldErrors: {},
        draft: null,         // {address, data}: isian yang belum berhasil disimpan
        saving: false,
        loading: false,
        reqId: 0,
        syncedAt: 0,
        initialized: false,
        pendingStores: 0,
        uploading: false,
        lines: {},            // cache gambar garis: 'toko|lantai|updatedAt' -> data URL ('' = gagal)
        linesLoading: {},
        denah: [],            // [{floor,w,h,shapes:[{id,x,y,w,h,address}]}] dari backend
        byAddrU: {},          // alamat KAPITAL -> rak
        view: 'denah',        // denah | daftar
        viewTouched: false,   // true bila pengguna memilih tampilan sendiri
        denahFloor: null,
        selShape: null,       // id kotak terpilih (denah)
        editBoxes: false,     // mode Atur kotak (tambah/hapus kotak)
        zoom: 1,
        addrBusy: false,
        addrMsg: null,        // {kind:'ok'|'err', text}
        focusAddr: false,
        lastAddr: '',
        resetBusy: false,
        accessNote: ''
    };

    /* ---------------------------------------------------------------------
       UTIL
       --------------------------------------------------------------------- */
    const $ = function (id) { return document.getElementById(id); };

    function esc(v) {
        return String(v === null || v === undefined ? '' : v)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function natCompare(a, b) {
        return String(a).localeCompare(String(b), 'id', { numeric: true, sensitivity: 'base' });
    }

    function fmtPct(n) {
        return (Math.round(n * 10) / 10).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + '%';
    }

    function fmtDateTime(iso) {
        const t = Date.parse(iso);
        if (!iso || isNaN(t)) return '-';
        return new Date(t).toLocaleString('id-ID', {
            timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
        });
    }

    function fmtDate(ymd) {
        if (!ymd) return '-';
        const t = Date.parse(ymd + 'T00:00:00+07:00');
        if (isNaN(t)) return ymd;
        return new Date(t).toLocaleDateString('id-ID', { timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric' });
    }

    function user() { return sessionStorage.getItem('portalUser') || ''; }
    function role() { return sessionStorage.getItem('portalRole') || ''; }
    function canEdit() { return role() !== 'guest'; }

    function icons() { if (window.lucide && typeof window.lucide.createIcons === 'function') window.lucide.createIcons(); }

    let noticeTimer = null;
    function notice(text, kind, sticky) {
        const el = $('mt-notice');
        if (!el) return;
        clearTimeout(noticeTimer);
        if (!text) { el.classList.add('hidden'); el.textContent = ''; return; }
        const tone = kind === 'err' ? 'border-rose-300 bg-rose-50 text-rose-800'
            : kind === 'ok' ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
            : 'border-slate-300 bg-slate-50 text-slate-700';
        el.className = 'mb-4 px-4 py-3 border rounded-xl text-xs font-semibold ' + tone;
        el.textContent = text;
        if (!sticky) noticeTimer = setTimeout(function () { el.classList.add('hidden'); }, 7000);
    }

    async function fetchJson(url, opts, timeoutMs) {
        const ctrl = new AbortController();
        const timer = setTimeout(function () { ctrl.abort(); }, timeoutMs);
        try {
            const res = await fetch(url, Object.assign({}, opts || {}, { signal: ctrl.signal }));
            const raw = await res.text();
            let json;
            try { json = JSON.parse(raw); }
            catch (e) { throw new Error('Respons backend bukan JSON. Pastikan deploy Web App: Execute as Me, akses Anyone.'); }
            return json;
        } catch (err) {
            if (err && err.name === 'AbortError') throw new Error('Backend tidak merespons (timeout).');
            throw err;
        } finally {
            clearTimeout(timer);
        }
    }

    /* ---------------------------------------------------------------------
       DATA
       --------------------------------------------------------------------- */
    function applyOverview(ov) {
        state.overview = ov;
        state.racks = ov.racks || [];
        state.byAddr = {};
        state.byAddrU = {};
        state.racks.forEach(function (r) { state.byAddr[r.address] = r; state.byAddrU[String(r.address).toUpperCase()] = r; });
        state.denah = ov.denah || [];
        if (!state.viewTouched) state.view = hasDenah() ? 'denah' : 'daftar';
        updateResetPanel();
        if (state.selShape && !findShape(state.selShape)) state.selShape = null;
        if (state.selected && !state.byAddr[state.selected]) state.selected = null;
        if (state.floor !== null && !state.racks.some(function (r) { return r.floor === state.floor; })) state.floor = null;
        state.syncedAt = Date.now();
    }

    function fieldDefs() { return (state.overview && state.overview.fields) || []; }

    function computeStats() {
        const racks = state.racks;
        const total = racks.length;
        let completed = 0;
        const floors = {};
        const pics = {};
        const vers = {};

        function bump(map, name, rack) {
            const key = name.toLowerCase();
            const e = map[key] || (map[key] = { name: name, total: 0, complete: 0, last: '' });
            e.total++;
            if (rack.status === 'COMPLETE') e.complete++;
            if (rack.updatedAt && (!e.last || Date.parse(rack.updatedAt) > Date.parse(e.last))) e.last = rack.updatedAt;
        }

        racks.forEach(function (r) {
            const done = r.status === 'COMPLETE';
            if (done) completed++;
            const f = floors[r.floor] || (floors[r.floor] = { floor: r.floor, total: 0, complete: 0 });
            f.total++;
            if (done) f.complete++;
            const pic = (r.record.pic || '').trim();
            const ver = (r.record.verificator || '').trim();
            if (pic) bump(pics, pic, r);
            if (ver) bump(vers, ver, r);
        });

        const latest = racks.filter(function (r) { return r.updatedAt && !isNaN(Date.parse(r.updatedAt)); })
            .sort(function (a, b) { return Date.parse(b.updatedAt) - Date.parse(a.updatedAt); })
            .slice(0, 6);

        return {
            total: total,
            completed: completed,
            pending: total - completed,
            pct: total > 0 ? (completed / total) * 100 : 0,
            floors: Object.keys(floors).map(function (k) { return floors[k]; }).sort(function (a, b) { return natCompare(a.floor, b.floor); }),
            pics: Object.keys(pics).map(function (k) { return pics[k]; }).sort(function (a, b) { return b.total - a.total || natCompare(a.name, b.name); }),
            vers: Object.keys(vers).map(function (k) { return vers[k]; }).sort(function (a, b) { return b.total - a.total || natCompare(a.name, b.name); }),
            latest: latest
        };
    }

    async function loadStores() {
        const j = await fetchJson(MAINTENANCE_WEB_APP_URL + '?action=stores', {}, FETCH_TIMEOUT_MS);
        if (!j.ok) throw new Error(j.error || 'Gagal memuat daftar toko.');
        if (!window.aksesToko) throw new Error('Modul akses toko belum termuat. Muat ulang halaman (Ctrl+F5).');
        const akses = await window.aksesToko(j.stores || []);
        state.stores = akses.stores;
        state.accessNote = akses.note;
        state.pendingStores = j.pending || 0;
        // Selalu minta pengguna memilih toko saat membuka menu Layout Toko.
        state.store = '';
        renderStoreSelect();
        setStoreSelectedUI(false);
    }

    async function loadOverview(opts) {
        opts = opts || {};
        if (!state.store) return;
        const myReq = ++state.reqId;
        state.loading = true;
        setBusy(true);
        try {
            const j = await fetchJson(MAINTENANCE_WEB_APP_URL + '?action=overview&store=' + encodeURIComponent(state.store), {}, FETCH_TIMEOUT_MS);
            if (myReq !== state.reqId) return; // sudah ada permintaan yang lebih baru
            if (!j.ok) throw new Error(j.error || 'Gagal memuat data toko.');
            applyOverview(j.overview);
            if (opts.resetView) { state.draft = null; state.selected = null; state.detailMsg = null; state.fieldErrors = {}; }
            renderAll();
            notice('');
        } catch (err) {
            if (myReq !== state.reqId) return;
            notice('Gagal memuat data: ' + err.message, 'err', true);
        } finally {
            if (myReq === state.reqId) { state.loading = false; setBusy(false); }
        }
    }

    /** Dipanggil switchView('maintenance'). */
    async function loadMaintenance(force) {
        bindOnce();
        const empty = $('mt-empty');
        const content = $('mt-content');
        if (!MAINTENANCE_WEB_APP_URL) {
            content.classList.add('hidden');
            empty.classList.remove('hidden');
            $('mt-empty-title').textContent = 'Backend Layout Toko belum dihubungkan';
            $('mt-empty-text').textContent = 'Isi konstanta MAINTENANCE_WEB_APP_URL di js/maintenance.js dengan URL /exec hasil deploy backend/maintenance-backend.gs. Langkah lengkap ada di docs/MAINTENANCE_DASHBOARD.md.';
            return;
        }
        empty.classList.add('hidden');
        if (canEdit()) $('mt-denah').classList.remove('hidden');

        if (state.initialized && state.store && !force && state.overview && (Date.now() - state.syncedAt) < STALE_MS) {
            setStoreSelectedUI(true);
            renderAll();
            return;
        }

        try {
            if (!state.stores.length) {
                setBusy(true);
                await loadStores();
                if (state.pendingStores) notice(state.pendingStores + ' toko sedang disiapkan otomatis oleh sistem (folder + database). Muat ulang beberapa menit lagi.', 'info');
            }
            // Akun yang hanya punya satu toko (staff) langsung dibukakan.
            const only = state.stores.length === 1 && role().toLowerCase() !== 'admin' ? state.stores[0].code : '';
            const requestedStore = sessionStorage.getItem('maintenanceSelectedStore') || (!state.store && only) || '';
            if (requestedStore) {
                sessionStorage.removeItem('maintenanceSelectedStore');
                const target = state.stores.find(function (s) { return s.configured && s.code === requestedStore; });
                if (target) {
                    state.store = target.code;
                    const selector = $('mt-store');
                    if (selector) selector.value = target.code;
                    await loadOverview({ resetView: true });
                    return;
                }
            }
            if (!state.stores.some(function (s) { return s.configured; })) {
                content.classList.add('hidden');
                empty.classList.remove('hidden');
                const limited = role().toLowerCase() !== 'admin' && !state.stores.length;
                $('mt-empty-title').textContent = limited ? 'Tidak ada toko untuk akun ini' : 'Belum ada toko yang terhubung';
                $('mt-empty-text').textContent = limited ? state.accessNote : 'Backend belum menyiapkan database toko. Jalankan setupSemuaOtomatis() di Apps Script, lalu muat ulang halaman.';
                setBusy(false);
                return;
            }
            setStoreSelectedUI(false);
            setBusy(false);
            return;
        } catch (err) {
            setBusy(false);
            content.classList.add('hidden');
            empty.classList.remove('hidden');
            $('mt-empty-title').textContent = 'Layout Toko tidak dapat dimuat';
            $('mt-empty-text').textContent = err.message;
        }
    }


    /* ---------------------------------------------------------------------
       IMPOR DENAH (PDF / gambar) -> konversi di browser (js/denah-converter.js) -> simpan kotak ke backend
       --------------------------------------------------------------------- */
    const MAX_FILE_BYTES = 14 * 1024 * 1024; // arsip file asli: base64 +33% harus muat di batas backend (18 MB)

    function fileToBase64(file) {
        return new Promise(function (resolve, reject) {
            const fr = new FileReader();
            fr.onload = function () { resolve(String(fr.result).split(',')[1] || ''); };
            fr.onerror = function () { reject(new Error('File tidak bisa dibaca.')); };
            fr.readAsDataURL(file);
        });
    }

    function openConverter() {
        if (state.uploading || role().toLowerCase() !== 'admin') return;
        const file = $('mt-denah-file').files[0];
        const isNew = $('mt-denah-new').checked;
        const code = isNew ? $('mt-denah-code').value.trim().toUpperCase() : state.store;
        const name = isNew ? $('mt-denah-name').value.trim() : '';
        if (!file) { notice('Pilih file denah (PDF, PNG, atau JPG) dulu.', 'err'); return; }
        if (!/\.(pdf|png|jpe?g)$/i.test(file.name)) { notice('File harus berformat PDF, PNG, atau JPG.', 'err'); return; }
        if (!code) { notice('Pilih toko terlebih dulu.', 'err'); return; }
        if (isNew && (!/^[A-Z0-9]{2,10}$/.test(code) || name.length < 2)) { notice('Toko baru: isi kode (2-10 huruf/angka) dan nama toko.', 'err'); return; }
        if (!window.DenahConverter) { notice('Modul konverter belum termuat. Muat ulang halaman (Ctrl+F5).', 'err'); return; }
        notice('');
        window.DenahConverter.open({
            file: file,
            onSave: function (payload) { return commitDenah(payload, file, code, name, isNew); }
        });
    }

    /** Ringkasan selisih jumlah rak vs tabel gambar dari konverter (meta.table x meta.counts); '' bila sesuai/tidak ada. */
    function tableDiffText(meta) {
        if (!Array.isArray(meta)) return '';
        const L = { g4: 'gondola 4ft', g3: 'gondola 3ft', w4: 'dinding 4ft', w3: 'dinding 3ft', end: 'end stop' };
        const out = [];
        meta.forEach(function (m) {
            if (!m || !m.table || !m.counts) return;
            const d = [];
            Object.keys(L).forEach(function (k) {
                const tab = (m.table[k] || 0) * (k === 'g4' || k === 'g3' ? 2 : 1), den = m.counts[k] || 0;
                if (tab !== den) d.push(L[k] + ' ' + (den - tab > 0 ? '+' : '') + (den - tab));
            });
            if (d.length) out.push('lantai ' + m.floor + ' (' + d.join(', ') + ')');
        });
        return out.join('; ');
    }

    async function commitDenah(payload, file, code, name, isNew) {
        state.uploading = true;
        try {
            if (isNew) {
                const c = await fetchJson(MAINTENANCE_WEB_APP_URL, {
                    method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                    body: JSON.stringify({ action: 'createStore', store: code, storeName: name, user: user(), role: role() })
                }, 150000);
                if (!c.ok) throw new Error(c.error || 'Gagal membuat toko baru.');
            }
            let last = null, carried = 0, dropped = 0, count = 0, prefilled = 0;
            for (let i = 0; i < payload.floors.length; i++) {
                const f = payload.floors[i];
                const j = await fetchJson(MAINTENANCE_WEB_APP_URL, {
                    method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                    body: JSON.stringify({ action: 'saveDenah', store: code, floor: f.floor, width: f.width, height: f.height, shapes: f.shapes, layout: f.layout, linesPng: f.linesPng, user: user(), role: role() })
                }, 150000);
                if (!j.ok) throw new Error('Lantai ' + f.floor + ': ' + (j.error || 'gagal menyimpan'));
                last = j; carried += j.carried; dropped += j.dropped; count += j.count; prefilled += j.prefilled || 0;
            }
            let archived = false;
            if (file.size <= MAX_FILE_BYTES) {
                try {
                    const a = await fetchJson(MAINTENANCE_WEB_APP_URL, {
                        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                        body: JSON.stringify({ action: 'archiveDenah', store: code, fileName: file.name, base64: await fileToBase64(file), user: user(), role: role() })
                    }, 150000);
                    archived = !!a.ok;
                } catch (e) { /* arsip tidak boleh menggagalkan simpan denah */ }
            }
            if (isNew) await loadStores(); // toko baru muncul di dropdown
            state.store = code;
            try { localStorage.setItem('maintStore', state.store); } catch (e) { /* abaikan */ }
            renderStoreSelect();
            state.viewTouched = false; state.selShape = null; state.selected = null;
            state.draft = null; state.status = 'all'; state.floor = null; state.query = ''; state.denahFloor = null; state.zoom = 1;
            $('mt-search').value = '';
            applyOverview(last.overview);
            $('mt-content').classList.remove('hidden');
            $('mt-empty').classList.add('hidden');
            $('mt-denah-file').value = '';
            renderAll();
            $('mt-denah').open = false; // panel impor menutup; langkah berikutnya ada di denah
            const info = $('mt-info');
            if (info && info.scrollIntoView) setTimeout(function () { info.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 50);
            payload.floors.forEach(function (pf) {   // gambar yang baru dikirim langsung dipakai, tanpa unduh ulang
                const o = state.denah.filter(function (d) { return d.floor === String(pf.floor).toUpperCase(); })[0];
                if (o && o.hasLines && pf.linesPng) state.lines[linesKey(o)] = pf.linesPng;
            });
            notice('Denah tersimpan: ' + count + ' kotak rak di ' + payload.floors.length + ' lantai' +
                (carried ? ', ' + carried + ' alamat lama dipertahankan' : '') + (dropped ? ', ' + dropped + ' alamat dilepas karena kotaknya tidak ada lagi' : '') +
                (prefilled ? ', ' + prefilled + ' alamat terisi otomatis (pola ular)' : '') +
                '.' + (archived ? ' File asli diarsipkan ke folder Denah toko.' : '') +
                (tableDiffText(payload.meta) ? ' Selisih dengan tabel gambar: ' + tableDiffText(payload.meta) + '.' : '') +
                (prefilled ? ' Alamat bisa diubah dengan klik kotak.' : ' Sekarang klik kotak untuk mengisi alamat rak.'), 'ok', true);
        } finally {
            state.uploading = false;
        }
    }

    function updateDenahPanel() {
        const ov = state.overview;
        const link = $('mt-denah-link');
        const hint = $('mt-denah-hint');
        if (ov && ov.denahFolderUrl) { link.href = ov.denahFolderUrl; link.classList.remove('hidden'); } else { link.classList.add('hidden'); }
        if (hint) hint.textContent = ov && ov.lastDenahAt ? 'Denah terakhir: ' + fmtDateTime(ov.lastDenahAt) : (ov ? 'Belum ada denah untuk toko ini' : '');
        // belum ada rak: buka panel otomatis supaya langkah berikutnya jelas
        if (ov && !hasDenah() && !state.racks.length) $('mt-denah').open = true;
    }

    /* ---------------------------------------------------------------------
       RESET ALAMAT RAK (admin). Konfirmasi: ketik kode toko.
       --------------------------------------------------------------------- */
    function assignedCount() {
        return state.denah.reduce(function (n, f) { return n + f.shapes.filter(function (s) { return s.address; }).length; }, 0);
    }

    function updateResetPanel() {
        const input = $('mt-reset-code');
        const btn = $('mt-reset-btn');
        if (!input || !btn) return;
        const n = assignedCount();
        $('mt-reset-hint').textContent = n ? n.toLocaleString('id-ID') + ' alamat terisi' : 'Belum ada alamat';
        input.placeholder = 'Ketik ' + state.store + ' untuk konfirmasi';
        input.disabled = state.resetBusy || !n;
        btn.disabled = state.resetBusy || !n || input.value.trim().toUpperCase() !== String(state.store).toUpperCase();
        btn.textContent = state.resetBusy ? 'Menghapus…' : 'Hapus semua alamat';
    }

    async function resetAddresses() {
        if (state.resetBusy || role().toLowerCase() !== 'admin') return;
        const store = state.store;
        const confirmCode = $('mt-reset-code').value.trim().toUpperCase();
        if (!store || confirmCode !== store.toUpperCase()) return;
        state.resetBusy = true;
        updateResetPanel();
        notice('Menghapus alamat rak toko ' + store + '…', 'info', true);
        try {
            const j = await postJson({ action: 'resetAddresses', confirm: confirmCode }, FETCH_TIMEOUT_MS);
            if (state.store !== store) return; // pengguna sudah pindah toko
            if (!j.ok) { notice(j.error || 'Gagal mereset alamat.', 'err', true); return; }
            state.selShape = null; state.selected = null; state.draft = null; state.addrMsg = null;
            state.detailMsg = null; state.fieldErrors = {}; state.lastAddr = '';
            state.status = 'all'; state.floor = null; state.query = ''; $('mt-search').value = '';
            $('mt-reset-code').value = '';
            applyOverview(j.overview);
            renderAll();
            notice(j.cleared + ' alamat rak toko ' + store + ' dihapus. Data maintenance tetap tersimpan.', 'ok', true);
        } catch (err) {
            if (state.store === store) notice('Gagal mereset alamat: ' + err.message + ' Tekan Muat ulang untuk memeriksa hasilnya.', 'err', true);
        } finally {
            state.resetBusy = false;
            updateResetPanel();
        }
    }

    /* ---------------------------------------------------------------------
       RENDER
       --------------------------------------------------------------------- */
    function setBusy(b) {
        const btn = $('mt-refresh');
        if (btn) { btn.disabled = b; btn.classList.toggle('opacity-50', b); }
        const sync = $('mt-sync');
        if (sync && b) sync.textContent = 'Memuat data…';
    }

    function renderStoreSelect() {
        const sel = $('mt-store');
        sel.innerHTML = '<option value="" selected disabled>— Pilih toko terlebih dahulu —</option>' + state.stores.map(function (s) {
            return '<option value="' + esc(s.code) + '"' + (s.configured ? '' : ' disabled') + '>' +
                esc(s.code + ' — ' + s.name + (s.configured ? '' : ' (belum terhubung)')) + '</option>';
        }).join('');
    }

    function setStoreSelectedUI(selected) {
        const meta = $('mt-header-meta');
        const actions = $('mt-header-actions');
        const noticeEl = $('mt-notice');
        const denah = $('mt-denah');
        const empty = $('mt-empty');
        const content = $('mt-content');
        if (meta) meta.classList.toggle('hidden', !selected);
        if (actions) { actions.classList.toggle('hidden', !selected); actions.classList.toggle('flex', selected); }
        if (noticeEl) noticeEl.classList.toggle('hidden', !selected || !noticeEl.textContent.trim());
        if (denah) denah.classList.toggle('hidden', !selected || !canEdit());
        const reset = $('mt-reset');
        if (reset) reset.classList.toggle('hidden', !selected || !canEdit());
        if (empty) empty.classList.add('hidden');
        if (content) content.classList.toggle('hidden', !selected);
        const selectorWrap = $('mt-store-wrap');
        if (selectorWrap) {
            selectorWrap.classList.toggle('w-full', !selected);
            selectorWrap.classList.toggle('sm:w-72', !selected);
            selectorWrap.classList.toggle('justify-center', !selected);
        }
    }

    function renderAll() {
        updateDenahPanel();
        updateResetPanel();
        renderDashboard();
        renderLayout();
        renderDetail();
        const sync = $('mt-sync');
        if (sync) sync.textContent = 'Diperbarui ' + fmtDateTime(new Date(state.syncedAt).toISOString());
        icons();
    }

    function bar(pct, h) {
        return '<div class="w-full bg-slate-100 rounded-full overflow-hidden ' + (h || 'h-2') + '">' +
            '<div class="h-full bg-emerald-600 rounded-full" style="width:' + Math.max(0, Math.min(100, pct)).toFixed(1) + '%"></div></div>';
    }

    function renderDashboard() {
        const s = computeStats();

        // 1-4: ringkasan
        $('mt-overall-pct').textContent = fmtPct(s.pct);
        $('mt-overall-bar').innerHTML = bar(s.pct, 'h-2.5');
        $('mt-overall-sub').textContent = s.completed.toLocaleString('id-ID') + ' dari ' + s.total.toLocaleString('id-ID') + ' rak aktif selesai maintenance';
        $('mt-total').textContent = s.total.toLocaleString('id-ID');
        $('mt-completed').textContent = s.completed.toLocaleString('id-ID');
        $('mt-pending').textContent = s.pending.toLocaleString('id-ID');
        $('mt-inactive').textContent = state.overview.inactiveCount
            ? state.overview.inactiveCount.toLocaleString('id-ID') + ' rak nonaktif tidak dihitung'
            : 'Hanya rak aktif';

        [['mt-card-total', 'all'], ['mt-card-completed', 'complete'], ['mt-card-pending', 'pending']].forEach(function (p) {
            const el = $(p[0]);
            const on = p[1] !== 'all' && state.status === p[1]; // 'Total' = tanpa filter, tidak ditandai
            el.classList.toggle('border-slate-900', on);
            el.classList.toggle('border-slate-200', !on);
            el.setAttribute('aria-pressed', on ? 'true' : 'false');
        });

        // 5: progress per lantai
        $('mt-floors').innerHTML = s.floors.length ? s.floors.map(function (f) {
            const pct = f.total ? (f.complete / f.total) * 100 : 0;
            const on = state.floor === f.floor;
            return '<button type="button" data-act="floor" data-v="' + esc(f.floor) + '" aria-pressed="' + on + '" ' +
                'class="w-full text-left border-2 ' + (on ? 'border-slate-900' : 'border-slate-200 hover:border-slate-400') + ' rounded-xl px-3 py-2.5 bg-white transition-colors">' +
                '<div class="flex items-center justify-between gap-3 mb-1.5">' +
                '<span class="text-xs font-black text-slate-800">Lantai ' + esc(f.floor) + '</span>' +
                '<span class="text-[11px] font-bold text-slate-500 tabular-nums">' + f.complete + '/' + f.total + ' · ' + fmtPct(pct) + '</span></div>' +
                bar(pct, 'h-1.5') + '</button>';
        }).join('') : emptyLine('Belum ada data lantai.');

        // 6: update terakhir
        $('mt-latest').innerHTML = s.latest.length ? s.latest.map(function (r) {
            const done = r.status === 'COMPLETE';
            return '<button type="button" data-act="rack" data-v="' + esc(r.address) + '" class="w-full text-left flex items-start gap-3 px-1 py-2 border-b border-slate-100 last:border-0 hover:bg-slate-50 rounded-lg">' +
                '<span class="mt-1 w-2.5 h-2.5 rounded-sm flex-shrink-0 ' + (done ? 'bg-emerald-600' : 'bg-slate-300') + '"></span>' +
                '<span class="min-w-0 flex-1"><span class="block text-xs font-black text-slate-800">' + esc(r.address) +
                ' <span class="font-semibold text-slate-400">· Lantai ' + esc(r.floor) + '</span></span>' +
                '<span class="block text-[11px] text-slate-500 truncate">' + esc(r.record.pic || '-') + ' · ' + esc(fmtDateTime(r.updatedAt)) + '</span></span>' +
                '<span class="text-[10px] font-bold uppercase tracking-wider ' + (done ? 'text-emerald-700' : 'text-slate-400') + '">' + (done ? 'Selesai' : 'Belum') + '</span></button>';
        }).join('') : emptyLine('Belum ada update maintenance.');

        // 7-8: PIC & verificator
        $('mt-pic').innerHTML = personTable(s.pics, 'PIC');
        $('mt-ver').innerHTML = personTable(s.vers, 'Verificator');
    }

    function emptyLine(t) { return '<p class="text-xs font-medium text-slate-400 py-3">' + esc(t) + '</p>'; }

    function personTable(list, label) {
        if (!list.length) return emptyLine('Belum ada ' + label + ' tercatat.');
        return '<table class="w-full text-xs"><thead><tr class="text-left text-[10px] uppercase tracking-wider text-slate-400">' +
            '<th class="font-bold pb-2">' + esc(label) + '</th><th class="font-bold pb-2 text-right">Rak</th><th class="font-bold pb-2 text-right">Selesai</th><th class="font-bold pb-2 text-right">Terakhir</th></tr></thead><tbody>' +
            list.map(function (p) {
                return '<tr class="border-t border-slate-100"><td class="py-2 font-bold text-slate-800 pr-2">' + esc(p.name) + '</td>' +
                    '<td class="py-2 text-right tabular-nums text-slate-600">' + p.total + '</td>' +
                    '<td class="py-2 text-right tabular-nums font-bold text-emerald-700">' + p.complete + '</td>' +
                    '<td class="py-2 text-right text-slate-500 whitespace-nowrap">' + esc(p.last ? fmtDateTime(p.last).replace(/ \d{4}/, '') : '-') + '</td></tr>';
            }).join('') + '</tbody></table>';
    }

    function filteredRacks() {
        const q = state.query.replace(/\s+/g, '').toLowerCase();
        return state.racks.filter(function (r) {
            if (state.floor !== null && r.floor !== state.floor) return false;
            if (state.status === 'complete' && r.status !== 'COMPLETE') return false;
            if (state.status === 'pending' && r.status === 'COMPLETE') return false;
            if (q && r.address.replace(/\s+/g, '').toLowerCase().indexOf(q) === -1) return false;
            return true;
        });
    }

    function chipHtml(r) {
        const done = r.status === 'COMPLETE';
        const sel = state.selected === r.address;
        const tone = done ? 'bg-emerald-100 text-emerald-900' : 'bg-slate-100 text-slate-600';
        const border = sel ? 'border-slate-900' : (done ? 'border-emerald-100 hover:border-emerald-600' : 'border-slate-100 hover:border-slate-400');
        return '<button type="button" data-act="rack" data-v="' + esc(r.address) + '" aria-pressed="' + sel + '" ' +
            'title="' + esc(r.address + ' — ' + (done ? 'Selesai maintenance' : 'Belum selesai')) + '" ' +
            'class="px-2.5 py-1.5 rounded-lg border-2 text-xs font-bold tabular-nums transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 ' + tone + ' ' + border + '">' +
            esc(r.address) + '</button>';
    }

    function renderChips() {
        const list = filteredRacks();
        const total = state.racks.length;

        // tombol filter status
        document.querySelectorAll('#mt-filters [data-act="filter"]').forEach(function (b) {
            const on = b.getAttribute('data-v') === state.status;
            b.classList.toggle('bg-slate-900', on);
            b.classList.toggle('text-white', on);
            b.classList.toggle('bg-white', !on);
            b.classList.toggle('text-slate-600', !on);
        });

        const bits = [];
        if (state.floor !== null) bits.push('Lantai ' + state.floor);
        if (state.status === 'complete') bits.push('Selesai');
        if (state.status === 'pending') bits.push('Belum selesai');
        if (state.query) bits.push('Alamat “' + state.query + '”');
        $('mt-info').innerHTML = '<span class="font-bold text-slate-700">' + list.length.toLocaleString('id-ID') + '</span> dari ' + total.toLocaleString('id-ID') + ' rak' +
            (bits.length ? ' · ' + esc(bits.join(' · ')) + ' <button type="button" data-act="reset" class="underline font-bold text-slate-700 hover:text-slate-900">Reset filter</button>' : '');

        if (!total) {
            $('mt-layout').innerHTML = '<div class="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs font-semibold text-slate-500">Toko ini belum punya rak beralamat. Impor denah toko (panel “Impor denah toko” di atas), lalu klik tiap kotak pada denah untuk mengisi alamat rak.</div>';
            return;
        }
        if (!list.length) {
            $('mt-layout').innerHTML = '<div class="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs font-semibold text-slate-400">Tidak ada rak yang cocok dengan filter.</div>';
            return;
        }

        // kelompokkan lantai -> zona
        const floors = {};
        list.forEach(function (r) {
            const f = floors[r.floor] || (floors[r.floor] = {});
            const z = r.zone || 'Tanpa zona';
            (f[z] || (f[z] = [])).push(r);
        });

        $('mt-layout').innerHTML = Object.keys(floors).sort(natCompare).map(function (fl) {
            const zones = floors[fl];
            const all = state.racks.filter(function (r) { return r.floor === fl; });
            const done = all.filter(function (r) { return r.status === 'COMPLETE'; }).length;
            return '<section class="bg-white border border-slate-200 rounded-2xl p-4">' +
                '<div class="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">' +
                '<h4 class="text-sm font-black text-slate-800">Lantai ' + esc(fl) + '</h4>' +
                '<span class="text-[11px] font-bold text-slate-500 tabular-nums">' + done + '/' + all.length + ' selesai</span></div>' +
                Object.keys(zones).sort(natCompare).map(function (z) {
                    return '<div class="mt-3"><p class="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">' + esc(z) + '</p>' +
                        '<div class="flex flex-wrap gap-1.5">' +
                        zones[z].sort(function (a, b) { return natCompare(a.address, b.address); }).map(chipHtml).join('') +
                        '</div></div>';
                }).join('') + '</section>';
        }).join('');
    }

    /* ---------------------------------------------------------------------
       DENAH INTERAKTIF (kotak rak hasil konversi; klik kotak = isi alamat / buka maintenance)
       --------------------------------------------------------------------- */
    const ADDR_RE = /^[A-Z0-9][A-Z0-9._\/-]{0,23}$/;

    function floorsWithShapes() { return state.denah.filter(function (f) { return f.shapes.length; }); }
    function hasDenah() { return floorsWithShapes().length > 0; }
    function useDenah() { return state.view === 'denah' && hasDenah(); }

    function activeDenahFloor() {
        const fl = floorsWithShapes();
        if (!fl.length) return null;
        if (state.floor !== null) {
            const m = fl.filter(function (f) { return f.floor === state.floor; })[0];
            if (m) return m;
        }
        return fl.filter(function (f) { return f.floor === state.denahFloor; })[0] || fl[0];
    }

    function findShape(id) {
        for (let i = 0; i < state.denah.length; i++) {
            const s = state.denah[i].shapes.filter(function (x) { return x.id === id; })[0];
            if (s) return { fl: state.denah[i], s: s };
        }
        return null;
    }
    function findShapeByAddress(addr) {
        const u = String(addr || '').toUpperCase();
        for (let i = 0; i < state.denah.length; i++) {
            const s = state.denah[i].shapes.filter(function (x) { return x.address === u; })[0];
            if (s) return { fl: state.denah[i], s: s };
        }
        return null;
    }
    function currentShape() { return state.selShape ? findShape(state.selShape) : null; }
    function shapeRack(s) { return s.address ? (state.byAddrU[s.address] || null) : null; }
    function filtersActive() { return state.status !== 'all' || !!state.query; }

    function shapeMatches(s) {
        if (!filtersActive()) return true;
        const r = shapeRack(s);
        if (!r) return false;
        if (state.status === 'complete' && r.status !== 'COMPLETE') return false;
        if (state.status === 'pending' && r.status === 'COMPLETE') return false;
        const q = state.query.replace(/\s+/g, '').toLowerCase();
        if (q && r.address.replace(/\s+/g, '').toLowerCase().indexOf(q) === -1) return false;
        return true;
    }

    /** Urutan baca kotak: per kolom (rak berderet vertikal), atas ke bawah. */
    function readingOrder(shapes) {
        const ws = shapes.map(function (s) { return s.w; }).sort(function (a, b) { return a - b; });
        const bucket = Math.max(4, (ws[ws.length >> 1] || 20) * 0.8);
        return shapes.slice().sort(function (a, b) {
            return Math.round((a.x + a.w / 2) / bucket) - Math.round((b.x + b.w / 2) / bucket) || a.y - b.y;
        });
    }
    function nextUnassigned(fl, fromId) {
        const ord = readingOrder(fl.shapes);
        const i = ord.map(function (s) { return s.id; }).indexOf(fromId);
        for (let k = 1; k <= ord.length; k++) {
            const s = ord[(i + k) % ord.length];
            if (!s.address && s.id !== fromId) return s;
        }
        return null;
    }

    /** Saran alamat berikutnya: naikkan angka di ujung alamat terakhir (AG20-01 -> AG20-02), lewati yang sudah dipakai. */
    function suggestAddress() {
        const m = /^(.*?)(\d+)$/.exec(state.lastAddr || '');
        if (!m) return '';
        const taken = {};
        state.denah.forEach(function (f) { f.shapes.forEach(function (s) { if (s.address) taken[s.address] = true; }); });
        let n = Number(m[2]);
        for (let i = 0; i < 500; i++) {
            n++;
            const cand = m[1] + String(n).padStart(m[2].length, '0');
            if (!taken[cand] && ADDR_RE.test(cand)) return cand;
        }
        return '';
    }

    function labelFit(w, h, len) {
        const k = 0.6;
        const fsH = Math.min(h * 0.6, (w * 0.92) / (len * k));
        const fsV = Math.min(w * 0.6, (h * 0.92) / (len * k));
        return fsV > fsH * 1.25 ? { fs: fsV, rot: true } : { fs: fsH, rot: false };
    }

    function syncViewToggle() {
        const wrap = $('mt-views');
        if (!wrap) return;
        wrap.classList.toggle('hidden', !hasDenah());
        wrap.querySelectorAll('[data-act="view"]').forEach(function (b) {
            const on = b.getAttribute('data-v') === state.view;
            b.classList.toggle('bg-slate-900', on); b.classList.toggle('text-white', on);
            b.classList.toggle('bg-white', !on); b.classList.toggle('text-slate-600', !on);
        });
    }

    function syncFilterButtons() {
        document.querySelectorAll('#mt-filters [data-act="filter"]').forEach(function (b) {
            const on = b.getAttribute('data-v') === state.status;
            b.classList.toggle('bg-slate-900', on);
            b.classList.toggle('text-white', on);
            b.classList.toggle('bg-white', !on);
            b.classList.toggle('text-slate-600', !on);
        });
    }

    function renderLayout() {
        syncViewToggle();
        if (useDenah()) renderDenah(); else renderChips();
    }

    /* gambar garis bersih per lantai (PNG transparan) — diambil malas, di-cache per versi (updatedAt) */
    function linesKey(fl) { return state.store + '|' + fl.floor + '|' + (fl.updatedAt || ''); }

    async function loadLines(fl) {
        const key = linesKey(fl), forStore = state.store;
        if (key in state.lines || state.linesLoading[key]) return;
        state.linesLoading[key] = true;
        try {
            const j = await fetchJson(MAINTENANCE_WEB_APP_URL + '?action=denahLines&store=' + encodeURIComponent(forStore) + '&floor=' + encodeURIComponent(fl.floor), {}, FETCH_TIMEOUT_MS);
            if (!j.ok || !/^data:image\/png;base64,/.test(String(j.dataUrl || ''))) throw new Error(j.error || 'Gambar garis tidak valid.');
            state.lines[key] = j.dataUrl;
        } catch (err) {
            state.lines[key] = '';     // tampilan kotak saja; tidak diulang sampai halaman dimuat ulang
            notice('Gambar garis denah lantai ' + fl.floor + ' gagal dimuat (' + err.message + '). Kotak rak tetap bisa dipakai.', 'err');
        } finally {
            delete state.linesLoading[key];
        }
        if (state.store === forStore && useDenah() && activeDenahFloor().floor === fl.floor) renderLayout();
    }

    function renderDenah() {
        syncFilterButtons();
        const fl = activeDenahFloor();
        const box = $('mt-layout');
        const prev = $('mt-canvas');
        const keep = prev && prev.getAttribute('data-floor') === fl.floor ? { l: prev.scrollLeft, t: prev.scrollTop } : null;

        const assigned = fl.shapes.filter(function (s) { return s.address; }).length;
        const unassigned = fl.shapes.length - assigned;
        const bits = [];
        if (state.status === 'complete') bits.push('Selesai');
        if (state.status === 'pending') bits.push('Belum selesai');
        if (state.query) bits.push('Alamat “' + state.query + '”');
        if (state.floor !== null) bits.push('Lantai ' + state.floor);
        $('mt-info').innerHTML = '<span class="font-bold text-slate-700">' + assigned.toLocaleString('id-ID') + '</span> rak beralamat dari ' + fl.shapes.length.toLocaleString('id-ID') + ' kotak (Lantai ' + esc(fl.floor) + ')' +
            (unassigned ? ' · <span class="font-bold text-slate-700">' + unassigned.toLocaleString('id-ID') + '</span> belum diberi alamat' : '') +
            (bits.length ? ' · ' + esc(bits.join(' · ')) + ' <button type="button" data-act="reset" class="underline font-bold text-slate-700 hover:text-slate-900">Reset filter</button>' : '');

        const tabs = floorsWithShapes().map(function (f) {
            const on = f.floor === fl.floor;
            return '<button type="button" data-act="dfloor" data-v="' + esc(f.floor) + '" aria-pressed="' + on + '" class="px-3 py-1.5 rounded-lg text-xs font-bold border ' +
                (on ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400') + '">Lantai ' + esc(f.floor) + '</button>';
        }).join('');

        const fade = filtersActive();
        const LS = window.LayoutSpec;
        const lineUrl = !fl.layout && fl.hasLines ? (state.lines[linesKey(fl)] || '') : '';
        if (!fl.layout && fl.hasLines && !(linesKey(fl) in state.lines)) loadLines(fl);
        const lay = fl.layout && LS ? { w: fl.w, h: fl.h, fills: fl.layout.fills || [], lines: fl.layout.lines || [], texts: fl.layout.texts || [] } : null;
        let shapesSvg = '';
        let selSvg = '';
        fl.shapes.forEach(function (s) {
            const r = shapeRack(s);
            const sel = state.selShape === s.id;
            const dim = fade && !shapeMatches(s);
            const done = r && r.status === 'COMPLETE';
            let tone, fillAttr = '', dash = false;
            if (lay) {
                // gaya skill: 4ft putih, 3ft berarsir, End polos; status portal menimpa isi warna
                tone = !r ? 'stroke-slate-500' : done ? 'fill-emerald-100 stroke-emerald-600' : 'fill-slate-200 stroke-slate-600';
                if (!r) { if (s.size === '3ft') fillAttr = ' fill="url(#mthatch)"'; else tone += ' fill-white'; }
            } else {
                tone = !r ? (lineUrl ? 'fill-slate-100 stroke-slate-400' : 'fill-white stroke-slate-400') : done ? 'fill-emerald-100 stroke-emerald-600' : 'fill-slate-100 stroke-slate-500';
                dash = !r && !sel;
            }
            let label = '';
            if (r) {
                const fit = labelFit(s.w, s.h, r.address.length);
                if (fit.fs >= (lay ? 3.2 : 5)) {
                    const cx = s.x + s.w / 2, cy = s.y + s.h / 2;
                    label = '<text x="' + cx + '" y="' + cy + '" text-anchor="middle" dominant-baseline="central" font-size="' + fit.fs.toFixed(1) + '" font-weight="700" class="pointer-events-none ' + (done ? 'fill-emerald-900' : 'fill-slate-700') + '"' +
                        (fit.rot ? ' transform="rotate(-90 ' + cx + ' ' + cy + ')"' : '') + '>' + esc(r.address) + '</text>';
                }
            }
            const sz = s.size ? ' · ' + s.size + (s.kind === 'G' ? ' · gondola' : s.kind === 'W' ? ' · dinding' : '') : '';
            const g = '<g data-act="shape" data-v="' + esc(s.id) + '" tabindex="0" role="button" aria-label="' + esc(s.address ? 'Rak ' + s.address : 'Kotak belum beralamat') + '"' + (dim ? ' opacity="0.25"' : '') + ' class="cursor-pointer focus:outline-none">' +
                '<title>' + esc(s.address ? s.address + (done ? ' — selesai' : ' — belum selesai') + sz : 'Belum ada alamat' + sz + ' (klik untuk mengisi)') + '</title>' +
                '<rect' + (s.angle ? ' transform="rotate(' + Number(s.angle) + ' ' + (s.x + s.w / 2) + ' ' + (s.y + s.h / 2) + ')"' : '') + ' x="' + s.x + '" y="' + s.y + '" width="' + s.w + '" height="' + s.h + '"' + fillAttr + ' class="' + (sel ? tone.replace(/stroke-\S+/, 'stroke-slate-900') : tone) + '" stroke-width="' + (sel ? 2.5 : (lay ? 0.8 : 1)) + '"' +
                (lineUrl ? ' fill-opacity="' + (!r ? 0.12 : done ? 0.75 : 0.45) + '"' : '') + (dash ? ' stroke-dasharray="4 3"' : '') + ' vector-effect="non-scaling-stroke"/>' + label + '</g>';
            if (sel) selSvg = g; else shapesSvg += g;
        });
        const layerUnder = lay ? LS.hatchDefs('mthatch') + LS.staticLayerSvg(lay) : '';
        const layerOver = lay ? LS.topLayerSvg(lay) : '';

        box.innerHTML =
            '<div class="bg-white border border-slate-200 rounded-2xl p-3">' +
            '<div class="flex flex-wrap items-center gap-2 mb-3">' + tabs +
            '<span class="mx-1 w-px h-5 bg-slate-200"></span>' +
            '<button type="button" data-act="zoom" data-v="-" class="px-2.5 py-1.5 rounded-lg text-xs font-bold border border-slate-200 bg-white text-slate-600 hover:border-slate-400" aria-label="Perkecil">−</button>' +
            '<button type="button" data-act="zoom" data-v="+" class="px-2.5 py-1.5 rounded-lg text-xs font-bold border border-slate-200 bg-white text-slate-600 hover:border-slate-400" aria-label="Perbesar">+</button>' +
            '<button type="button" data-act="zoom" data-v="0" class="px-2.5 py-1.5 rounded-lg text-xs font-bold border border-slate-200 bg-white text-slate-600 hover:border-slate-400">Pas layar</button>' +
            (canEdit() ? '<button type="button" data-act="edit-boxes" aria-pressed="' + state.editBoxes + '" class="ml-auto px-3 py-1.5 rounded-lg text-xs font-bold border ' + (state.editBoxes ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400') + '">Atur kotak</button>' : '') +
            '</div>' +
            '<div id="mt-canvas" data-floor="' + esc(fl.floor) + '" class="overflow-auto max-h-[70vh] border border-slate-100 rounded-xl bg-white">' +
            '<svg id="mt-svg" viewBox="0 0 ' + fl.w + ' ' + fl.h + '" style="width:' + (state.zoom * 100) + '%" class="block touch-none select-none">' +
            '<rect data-bg="1" x="0" y="0" width="' + fl.w + '" height="' + fl.h + '" class="fill-white"/>' + layerUnder + (lineUrl ? '<image href="' + esc(lineUrl) + '" x="0" y="0" width="' + fl.w + '" height="' + fl.h + '" preserveAspectRatio="none" pointer-events="none"/>' : '') + shapesSvg + selSvg + layerOver + '</svg></div>' +
            '<p class="text-[10px] font-medium text-slate-400 mt-2">' + (state.editBoxes
                ? 'Mode Atur kotak: tarik pada area kosong untuk menambah kotak; pilih kotak lalu “Hapus kotak” di panel kanan.'
                : (canEdit() ? (lay ? 'Klik rak yang belum beralamat (putih; arsir = 3ft) untuk mengisi alamat. Klik rak beralamat untuk mengisi maintenance.' : 'Klik kotak yang belum beralamat (garis putus-putus) untuk mengisi alamat. Klik rak beralamat untuk mengisi maintenance.') : 'Klik rak untuk melihat detail maintenance.')) + '</p></div>';

        const cv = $('mt-canvas');
        if (keep && cv) { cv.scrollLeft = keep.l; cv.scrollTop = keep.t; }
        bindCanvas();
    }

    /** Mode Atur kotak: tarik pada area kosong = tambah kotak baru. */
    function bindCanvas() {
        const svg = $('mt-svg');
        if (!svg || !state.editBoxes || !canEdit()) return;
        const NS = 'http://www.w3.org/2000/svg';
        let start = null, tmp = null;
        function pt(e) {
            const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
            const m = svg.getScreenCTM();
            return m ? p.matrixTransform(m.inverse()) : { x: 0, y: 0 };
        }
        svg.addEventListener('pointerdown', function (e) {
            if (!e.target.getAttribute || e.target.getAttribute('data-bg') !== '1') return;
            start = pt(e);
            tmp = document.createElementNS(NS, 'rect');
            tmp.setAttribute('class', 'fill-slate-200 stroke-slate-900');
            tmp.setAttribute('stroke-width', '2'); tmp.setAttribute('stroke-dasharray', '4 3');
            tmp.setAttribute('vector-effect', 'non-scaling-stroke'); tmp.setAttribute('opacity', '0.6');
            svg.appendChild(tmp);
            try { svg.setPointerCapture(e.pointerId); } catch (err) { /* abaikan */ }
            e.preventDefault();
        });
        svg.addEventListener('pointermove', function (e) {
            if (!start) return;
            const p = pt(e);
            tmp.setAttribute('x', Math.min(start.x, p.x)); tmp.setAttribute('y', Math.min(start.y, p.y));
            tmp.setAttribute('width', Math.abs(p.x - start.x)); tmp.setAttribute('height', Math.abs(p.y - start.y));
        });
        svg.addEventListener('pointerup', function (e) {
            if (!start) return;
            const p = pt(e);
            const fl = activeDenahFloor();
            const x = Math.max(0, Math.min(start.x, p.x)), y = Math.max(0, Math.min(start.y, p.y));
            const w = Math.min(fl.w - x, Math.abs(p.x - start.x)), h = Math.min(fl.h - y, Math.abs(p.y - start.y));
            if (tmp && tmp.parentNode) tmp.parentNode.removeChild(tmp);
            start = null; tmp = null;
            if (w >= 6 && h >= 6) addShape(fl.floor, x, y, w, h);
        });
    }

    function selectShape(id, scroll) {
        const hit = findShape(id);
        if (!hit) return;
        state.selShape = id;
        const r = shapeRack(hit.s);
        state.selected = r ? r.address : null;
        state.detailMsg = null; state.fieldErrors = {}; state.draft = null; state.addrMsg = null;
        state.focusAddr = !hit.s.address;
        renderLayout();
        renderDetail();
        icons();
        if (scroll && window.innerWidth < 1024) {
            const d = $('mt-detail');
            if (d) d.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }

    function postJson(body, timeout) {
        return fetchJson(MAINTENANCE_WEB_APP_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // simple request: tanpa preflight CORS
            body: JSON.stringify(Object.assign({ store: state.store, user: user(), role: role() }, body))
        }, timeout || SAVE_TIMEOUT_MS);
    }

    function addressBlockHtml(hit) {
        const s = hit.s;
        const msg = state.addrMsg
            ? '<p class="mt-2 px-3 py-2 border rounded-lg text-xs font-semibold ' + (state.addrMsg.kind === 'err' ? 'border-rose-300 bg-rose-50 text-rose-800' : 'border-emerald-300 bg-emerald-50 text-emerald-900') + '">' + esc(state.addrMsg.text) + '</p>'
            : '';
        const head = '<div class="flex items-start justify-between gap-3"><div><p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Kotak rak · Lantai ' + esc(hit.fl.floor) + '</p>' +
            '<p class="text-[11px] font-semibold text-slate-500 mt-0.5">' + (s.address ? 'Alamat rak' : 'Belum ada alamat') + '</p></div>' +
            (!state.selected ? '<button type="button" data-act="close-detail" class="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100" aria-label="Tutup"><i data-lucide="x" class="w-4 h-4"></i></button>' : '') + '</div>';
        if (!canEdit()) {
            return '<div class="pb-4 mb-4 border-b border-slate-100">' + head + '<h4 class="text-lg font-black text-slate-900">' + esc(s.address || '—') + '</h4></div>';
        }
        const sug = s.address ? '' : suggestAddress();
        const val = s.address || sug;
        const dis = state.addrBusy ? ' disabled' : '';
        return '<div class="pb-4 mb-4 border-b border-slate-100">' + head +
            '<form id="mt-addr-form" class="mt-2 flex gap-2" novalidate>' +
            '<input id="mt-addr" type="text" maxlength="24" value="' + esc(val) + '" placeholder="mis. AG20-01" autocomplete="off" spellcheck="false" aria-label="Alamat rak"' + dis + ' class="min-w-0 flex-1 px-3 py-2 border border-slate-200 rounded-lg text-sm font-black uppercase text-slate-900 focus:outline-none focus:border-slate-900">' +
            '<button type="submit"' + dis + ' class="px-3.5 py-2 bg-slate-900 hover:bg-slate-700 text-white text-xs font-bold rounded-lg transition disabled:opacity-60">' + (state.addrBusy ? 'Menyimpan…' : 'Simpan') + '</button></form>' + msg +
            '<p class="text-[10px] text-slate-400 font-medium mt-2">' + (s.address
                ? 'Ubah untuk koreksi alamat; riwayat maintenance ikut pindah ke alamat baru.'
                : (sug ? 'Saran alamat berikutnya sudah diisi; ubah bila perlu. ' : '') + 'Tekan Enter: tersimpan, lalu otomatis pindah ke kotak berikutnya.') + '</p>' +
            (s.address || state.editBoxes ? '<div class="flex flex-wrap gap-3 mt-2">' +
                (s.address ? '<button type="button" data-act="addr-clear" class="text-[11px] font-bold text-slate-600 underline hover:text-slate-900">Hapus alamat</button>' : '') +
                (state.editBoxes ? '<button type="button" data-act="shape-del" class="text-[11px] font-bold text-rose-700 underline hover:text-rose-900">Hapus kotak</button>' : '') + '</div>' : '') +
            '</div>';
    }

    function focusAddrInput() {
        if (!state.focusAddr) return;
        state.focusAddr = false;
        const el = $('mt-addr');
        if (el && !el.disabled) { el.focus(); el.select(); }
    }

    async function submitAddress() {
        const hit = currentShape();
        const input = $('mt-addr');
        if (!hit || !input) return;
        await saveAddress(hit, input.value, true);
    }

    async function saveAddress(hit, raw, advance) {
        if (state.addrBusy || !canEdit()) return;
        const addr = String(raw || '').trim().toUpperCase();
        if (addr && !ADDR_RE.test(addr)) {
            state.addrMsg = { kind: 'err', text: 'Alamat tidak valid. Pakai huruf/angka, boleh - . _ / (maks. 24 karakter, tanpa spasi).' };
            renderDetail(); icons(); return;
        }
        if (!addr && !hit.s.address) { state.addrMsg = { kind: 'err', text: 'Isi alamat rak dulu.' }; renderDetail(); icons(); return; }
        const wasNew = !hit.s.address;
        state.addrBusy = true; state.addrMsg = null;
        renderDetail(); icons();
        try {
            const j = await postJson({ action: 'assignAddress', floor: hit.fl.floor, shapeId: hit.s.id, address: addr });
            if (!j.ok) { state.addrMsg = { kind: 'err', text: j.error || 'Gagal menyimpan alamat.' }; return; }
            applyOverview(j.overview);
            if (addr) state.lastAddr = addr;
            const now = findShape(hit.s.id);
            const next = (advance && wasNew && addr && now) ? nextUnassigned(now.fl, now.s.id) : null;
            renderDashboard();
            if (next) {
                selectShape(next.id, false);
                state.addrMsg = { kind: 'ok', text: 'Alamat ' + addr + ' tersimpan.' };
                renderDetail(); icons();
            } else {
                state.selected = now && now.s.address && state.byAddrU[now.s.address] ? state.byAddrU[now.s.address].address : null;
                state.addrMsg = { kind: 'ok', text: !addr ? 'Alamat dihapus. Rak tidak dihitung lagi.' : (wasNew && advance ? 'Alamat ' + addr + ' tersimpan. Semua kotak di lantai ini sudah beralamat.' : 'Alamat tersimpan.') };
                renderLayout();
            }
        } catch (err) {
            state.addrMsg = { kind: 'err', text: 'Gagal menyimpan alamat: ' + err.message };
        } finally {
            state.addrBusy = false;
            renderLayout(); renderDetail(); icons();
        }
    }

    async function clearAddress() {
        const hit = currentShape();
        if (!hit || !hit.s.address) return;
        if (!window.confirm('Hapus alamat ' + hit.s.address + ' dari kotak ini? Rak ini tidak dihitung lagi (riwayat maintenance tetap tersimpan).')) return;
        await saveAddress(hit, '', false);
    }

    async function addShape(floor, x, y, w, h) {
        try {
            const j = await postJson({ action: 'addShape', floor: floor, x: x, y: y, w: w, h: h });
            if (!j.ok) { notice(j.error || 'Gagal menambah kotak.', 'err'); return; }
            applyOverview(j.overview);
            renderDashboard();
            selectShape(j.shapeId, false);
        } catch (err) { notice('Gagal menambah kotak: ' + err.message, 'err'); }
    }

    async function deleteShape() {
        const hit = currentShape();
        if (!hit) return;
        if (!window.confirm('Hapus kotak ini' + (hit.s.address ? ' beserta alamat ' + hit.s.address + ' (rak tidak dihitung lagi)' : '') + '?')) return;
        try {
            const j = await postJson({ action: 'deleteShape', floor: hit.fl.floor, shapeId: hit.s.id });
            if (!j.ok) { notice(j.error || 'Gagal menghapus kotak.', 'err'); return; }
            state.selShape = null; state.selected = null; state.addrMsg = null;
            applyOverview(j.overview);
            renderDashboard(); renderLayout(); renderDetail(); icons();
        } catch (err) { notice('Gagal menghapus kotak: ' + err.message, 'err'); }
    }

    function fieldHtml(f, rack, disabled) {
        const src = (state.draft && state.draft.address === rack.address) ? state.draft.data : rack.record;
        let val = src[f.key] || '';
        // Shift dari hari sebelumnya tidak dipakai ulang: harus dipilih lagi.
        if (f.type === 'choice' && src === rack.record && src.maintenance_date !== new Date().toLocaleDateString('en-CA', { timeZone: TZ })) val = '';
        const err = state.fieldErrors[f.key];
        const req = f.required ? ' <span class="text-rose-500">*</span>' : '';
        const label = '<label class="block text-[11px] font-bold text-slate-500 mb-1.5"' + (f.type === 'check' ? '' : ' for="mt-f-' + esc(f.key) + '"') + '>' + esc(f.label) + req + '</label>';
        const errHtml = err ? '<p class="text-[11px] font-semibold text-rose-600 mt-1">' + esc(err) + '</p>' : '';
        const inputCls = 'w-full px-3 py-2 border rounded-lg bg-white text-sm font-semibold text-slate-800 focus:outline-none focus:border-slate-900 ' + (err ? 'border-rose-400' : 'border-slate-200');
        let ctl;
        if (f.type === 'check' || f.type === 'choice') {
            const values = f.options || state.overview.checkValues || ['OK', 'Diperbaiki', 'N/A'];
            ctl = '<div class="grid grid-cols-' + values.length + ' gap-1.5" role="radiogroup" aria-label="' + esc(f.label) + '">' + values.map(function (v) {
                return '<label class="cursor-pointer"><input type="radio" class="sr-only peer" name="' + esc(f.key) + '" value="' + esc(v) + '"' + (val === v ? ' checked' : '') + (disabled ? ' disabled' : '') + '>' +
                    '<span class="block text-center text-xs font-bold py-2 border border-slate-200 rounded-lg bg-white text-slate-600 peer-checked:bg-slate-900 peer-checked:text-white peer-checked:border-slate-900 peer-focus-visible:ring-2 peer-focus-visible:ring-slate-400 peer-disabled:opacity-60">' + esc(v) + '</span></label>';
            }).join('') + '</div>';
        } else if (f.type === 'textarea') {
            ctl = '<textarea id="mt-f-' + esc(f.key) + '" name="' + esc(f.key) + '" rows="3" maxlength="500"' + (disabled ? ' disabled' : '') + ' class="' + inputCls + '">' + esc(val) + '</textarea>';
        } else if (f.type === 'number') {
            ctl = '<input type="number" min="0" step="1" inputmode="numeric" id="mt-f-' + esc(f.key) + '" name="' + esc(f.key) + '" value="' + esc(val) + '"' + (disabled ? ' disabled' : '') + ' class="' + inputCls + '">';
        } else if (f.type === 'date') {
            ctl = '<input type="date" id="mt-f-' + esc(f.key) + '" name="' + esc(f.key) + '" value="' + esc(val) + '"' + (disabled ? ' disabled' : '') + ' class="' + inputCls + '">';
        } else {
            ctl = '<input type="text" id="mt-f-' + esc(f.key) + '" name="' + esc(f.key) + '" value="' + esc(val) + '" maxlength="60" autocomplete="off"' + (disabled ? ' disabled' : '') + ' class="' + inputCls + '">';
        }
        const group = f.group ? '<p class="text-xs font-black text-slate-800 pt-2 mb-2 border-t border-slate-100">' + esc(f.group) + '</p>' : '';
        return '<div>' + group + label + ctl + errHtml + '</div>';
    }

    function renderDetail() {
        const box = $('mt-detail');
        const rack = state.selected ? state.byAddr[state.selected] : null;
        const shapeHit = currentShape();
        const addrHtml = shapeHit ? addressBlockHtml(shapeHit) : '';
        if (!rack) {
            box.innerHTML = addrHtml
                ? addrHtml + '<p class="text-xs font-medium text-slate-400">Setelah kotak diberi alamat, form maintenance rak muncul di sini.</p>'
                : '<div class="py-10 text-center"><p class="text-sm font-black text-slate-800">Detail maintenance</p>' +
                  '<p class="text-xs font-medium text-slate-400 mt-1">Pilih rak pada layout untuk melihat atau mengisi maintenance.</p></div>';
            focusAddrInput();
            return;
        }
        const done = rack.status === 'COMPLETE';
        const defs = fieldDefs();
        const labelOf = {};
        defs.forEach(function (f) { labelOf[f.key] = f.label; });
        const disabled = !canEdit() || state.saving;

        const msg = state.detailMsg
            ? '<div class="mb-3 px-3 py-2.5 border rounded-lg text-xs font-semibold ' +
              (state.detailMsg.kind === 'err' ? 'border-rose-300 bg-rose-50 text-rose-800' : state.detailMsg.kind === 'ok' ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : 'border-slate-300 bg-slate-50 text-slate-700') + '">' + esc(state.detailMsg.text) + '</div>'
            : '';

        box.innerHTML = addrHtml +
            '<div class="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">' +
            '<div><p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Alamat rak</p>' +
            '<h4 class="text-lg font-black text-slate-900 leading-tight">' + esc(rack.address) + '</h4>' +
            '<p class="text-[11px] font-semibold text-slate-500 mt-0.5">Lantai ' + esc(rack.floor) + (rack.zone ? ' · ' + esc(rack.zone) : '') + '</p></div>' +
            '<div class="flex items-center gap-2"><span class="px-2 py-1 rounded-md text-[10px] font-black uppercase tracking-wider ' + (done ? 'bg-emerald-100 text-emerald-900' : 'bg-slate-100 text-slate-600') + '">' + (done ? 'Selesai' : 'Belum selesai') + '</span>' +
            '<button type="button" data-act="close-detail" class="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100" aria-label="Tutup detail"><i data-lucide="x" class="w-4 h-4"></i></button></div></div>' +
            '<p class="text-[11px] text-slate-400 font-medium mt-2">Update terakhir: ' + (rack.updatedAt ? esc(fmtDateTime(rack.updatedAt) + (rack.updatedBy ? ' oleh ' + rack.updatedBy : '')) : 'belum pernah') + '</p>' +
            (!done && rack.missing.length ? '<p class="text-[11px] text-slate-500 font-semibold mt-1">Belum lengkap: ' + esc(rack.missing.map(function (k) { return labelOf[k] || k; }).join(', ')) + '</p>' : '') +
            '<form id="mt-form" class="mt-4 space-y-3.5" novalidate>' + msg +
            defs.map(function (f) { return fieldHtml(f, rack, disabled); }).join('') +
            (canEdit()
                ? '<button type="submit" id="mt-save" ' + (state.saving ? 'disabled' : '') + ' class="w-full py-3 bg-slate-900 hover:bg-slate-700 text-white text-sm font-bold rounded-xl transition disabled:opacity-60">' + (state.saving ? 'Menyimpan…' : 'Save') + '</button>'
                : '<p class="text-[11px] font-semibold text-slate-400">Akun guest hanya dapat melihat.</p>') +
            '<p class="text-[10px] text-slate-400 font-medium">* wajib. Rak dihitung selesai setelah semua field wajib tersimpan dan lolos validasi backend.</p></form>';
    }

    /* ---------------------------------------------------------------------
       AKSI
       --------------------------------------------------------------------- */
    function selectRack(addr, scroll) {
        if (!state.byAddr[addr]) return;
        state.selected = addr;
        const hit = findShapeByAddress(addr);
        state.selShape = hit ? hit.s.id : null;
        if (hit) {
            state.denahFloor = hit.fl.floor;
            if (state.floor !== null && state.floor !== hit.fl.floor) { state.floor = null; renderDashboard(); }
        }
        state.addrMsg = null; state.focusAddr = false;
        state.detailMsg = null;
        state.fieldErrors = {};
        state.draft = null;
        renderLayout();
        renderDetail();
        icons();
        if (scroll && window.innerWidth < 1024) {
            const d = $('mt-detail');
            if (d) d.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }

    function setStatus(v) {
        state.status = (state.status === v && v !== 'all') ? 'all' : v;
        renderDashboard();
        renderLayout();
    }

    function setFloor(v) {
        state.floor = (state.floor === v) ? null : v;
        renderDashboard();
        renderLayout();
    }

    function readForm() {
        const form = $('mt-form');
        const out = {};
        fieldDefs().forEach(function (f) {
            if (f.type === 'check' || f.type === 'choice') {
                const c = form.querySelector('input[name="' + f.key + '"]:checked');
                out[f.key] = c ? c.value : '';
            } else {
                const el = form.elements[f.key];
                out[f.key] = el ? String(el.value).trim() : '';
            }
        });
        return out;
    }

    async function saveRack() {
        if (state.saving || !state.selected || !canEdit()) return;
        const address = state.selected;
        const data = readForm();
        state.draft = { address: address, data: data }; // tetap di form bila gagal
        if (fieldDefs().some(function (f) { return f.key === 'shift'; }) && !data.shift) {
            state.fieldErrors = { shift: 'Pilih shift.' };
            state.detailMsg = { kind: 'err', text: 'Shift belum dipilih.' };
            renderDetail(); icons();
            return;
        }

        state.saving = true;
        state.detailMsg = null;
        state.fieldErrors = {};
        renderDetail();
        icons();

        try {
            const j = await fetchJson(MAINTENANCE_WEB_APP_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // simple request: tanpa preflight CORS
                body: JSON.stringify({ action: 'save', store: state.store, address: address, data: data, user: user(), role: role() })
            }, SAVE_TIMEOUT_MS);

            if (!j.ok) {
                state.fieldErrors = j.errors || {};
                state.detailMsg = { kind: 'err', text: j.error || 'Gagal menyimpan.' };
                return;
            }

            state.draft = null;
            applyOverview(j.overview); // progress otomatis diperbarui dari data backend
            if (j.status === 'COMPLETE') {
                state.detailMsg = { kind: 'ok', text: 'Tersimpan. Rak ' + address + ' dinyatakan selesai maintenance.' };
            } else {
                const labelOf = {};
                fieldDefs().forEach(function (f) { labelOf[f.key] = f.label; });
                state.detailMsg = { kind: 'warn', text: 'Tersimpan, tetapi rak belum selesai. Belum lengkap: ' + (j.missing || []).map(function (k) { return labelOf[k] || k; }).join(', ') + '.' };
            }
            renderDashboard();
            renderLayout();
        } catch (err) {
            state.detailMsg = { kind: 'err', text: 'Gagal menyimpan: ' + err.message };
        } finally {
            state.saving = false;
            renderDetail();
            icons();
        }
    }

    /* ---------------------------------------------------------------------
       EXPORT
       --------------------------------------------------------------------- */
    function exportReport() {
        if (!state.overview) { notice('Belum ada data untuk diekspor.', 'err'); return; }
        if (!window.XLSX) { notice('Library Excel (SheetJS) belum termuat. Coba lagi sebentar.', 'err'); return; }

        const s = computeStats();
        const defs = fieldDefs();
        const ov = state.overview;
        const XL = window.XLSX;
        const wb = XL.utils.book_new();

        function addSheet(name, aoa, widths) {
            const ws = XL.utils.aoa_to_sheet(aoa);
            ws['!cols'] = widths.map(function (w) { return { wch: w }; });
            XL.utils.book_append_sheet(wb, ws, name);
        }
        const pct1 = function (n) { return Math.round(n * 10) / 10; };

        addSheet('Ringkasan', [
            ['Laporan Maintenance Progress'],
            ['Toko', ov.storeName + ' (' + ov.store + ')'],
            ['Data per', fmtDateTime(ov.generatedAt)],
            ['Total rak aktif', s.total],
            ['Rak selesai', s.completed],
            ['Rak belum selesai', s.pending],
            ['Progress (%)', pct1(s.pct)],
            ['Rak nonaktif (tidak dihitung)', ov.inactiveCount || 0],
            [],
            ['Rumus', 'Progress = Rak selesai / Total rak aktif x 100%']
        ], [30, 48]);

        addSheet('Per Lantai', [['Lantai', 'Total rak', 'Selesai', 'Belum selesai', 'Progress (%)']].concat(
            s.floors.map(function (f) { return [f.floor, f.total, f.complete, f.total - f.complete, pct1(f.total ? (f.complete / f.total) * 100 : 0)]; })
        ), [12, 12, 12, 14, 14]);

        addSheet('Detail Rak', [['Alamat', 'Lantai', 'Zona', 'Status'].concat(defs.map(function (f) { return f.label; }), ['Update terakhir', 'Diupdate oleh', 'Belum lengkap'])].concat(
            state.racks.slice().sort(function (a, b) { return natCompare(a.floor, b.floor) || natCompare(a.address, b.address); }).map(function (r) {
                const labelOf = {};
                defs.forEach(function (f) { labelOf[f.key] = f.label; });
                return [r.address, r.floor, r.zone, r.status === 'COMPLETE' ? 'Selesai' : 'Belum selesai']
                    .concat(defs.map(function (f) { return r.record[f.key] || ''; }),
                        [r.updatedAt ? fmtDateTime(r.updatedAt) : '', r.updatedBy, r.missing.map(function (k) { return labelOf[k] || k; }).join(', ')]);
            })
        ), [16, 8, 16, 14].concat(defs.map(function () { return 18; }), [22, 16, 40]));

        function personRows(list) {
            return list.map(function (p) { return [p.name, p.total, p.complete, p.total - p.complete, p.last ? fmtDateTime(p.last) : '']; });
        }
        addSheet('PIC', [['PIC', 'Rak diproses', 'Selesai', 'Belum selesai', 'Update terakhir']].concat(personRows(s.pics)), [24, 14, 10, 14, 22]);
        addSheet('Verificator', [['Verificator', 'Rak diverifikasi', 'Selesai', 'Belum selesai', 'Update terakhir']].concat(personRows(s.vers)), [24, 16, 10, 14, 22]);

        const ymd = new Date().toLocaleDateString('en-CA', { timeZone: TZ });
        XL.writeFile(wb, 'Maintenance_Progress_' + String(ov.store).replace(/[^A-Za-z0-9_-]/g, '') + '_' + ymd + '.xlsx');
        notice('Laporan diekspor.', 'ok');
    }

    /* ---------------------------------------------------------------------
       REPORT PDF / JPG (semua user) -> js/layout-report.js
       --------------------------------------------------------------------- */
    let reportBusy = false;
    // Kotak teks report supaya bisa disalin ke chat.
    function showReportText(text) {
        const old = $('mt-report-text');
        if (old) old.remove();
        const d = document.createElement('dialog');
        d.id = 'mt-report-text';
        d.className = 'rounded-2xl p-4 w-full max-w-md shadow-xl';
        d.innerHTML = '<p class="text-xs font-black text-slate-800 mb-2">Teks report (gambar layout JPG sudah diunduh)</p>' +
            '<textarea readonly rows="16" class="w-full border border-slate-200 rounded-xl p-3 text-xs text-slate-700"></textarea>' +
            '<div class="flex justify-end gap-2 mt-3"><button type="button" data-x="close" class="px-4 py-2 border border-slate-200 rounded-xl text-xs font-bold text-slate-600">Tutup</button>' +
            '<button type="button" data-x="copy" class="px-4 py-2 bg-slate-900 text-white rounded-xl text-xs font-bold">Salin teks</button></div>';
        const area = d.querySelector('textarea');
        area.value = text;
        d.addEventListener('click', async function (e) {
            const b = e.target.closest('[data-x]');
            if (!b) return;
            if (b.getAttribute('data-x') === 'close') { d.close(); d.remove(); return; }
            try { await navigator.clipboard.writeText(text); b.textContent = 'Tersalin'; }
            catch (err) { area.select(); b.textContent = document.execCommand('copy') ? 'Tersalin' : 'Blok teks lalu salin manual'; }
        });
        d.addEventListener('close', function () { d.remove(); });
        document.body.appendChild(d);
        d.showModal();
    }

    // Judul report "XPRC (JC1029)": kode JC diambil dari data toko Stock Take; bila gagal pakai nama & kode Layout.
    async function reportStoreLabel(ov) {
        const key = function (v) { return String(v || '').toLowerCase().replace(/[^a-z0-9]/g, ''); };
        try {
            const list = (await window.tokoAkun()).stores;
            const mine = [key(ov.store), key(ov.storeName)];
            const hit = list.find(function (s) { return [s.code, s.name, s.full].some(function (v) { return key(v) && mine.indexOf(key(v)) !== -1; }); });
            if (hit && hit.code && hit.name) return hit.name + ' (' + hit.code + ')';
        } catch (err) { console.warn('Kode JC tidak termuat:', err); }
        return ov.storeName + ' (' + ov.store + ')';
    }

    function showNoProgress(date) {
        const d = document.createElement('dialog');
        d.className = 'rounded-2xl p-5 w-full max-w-sm shadow-xl text-center';
        d.innerHTML = '<p class="text-sm font-black text-slate-800">Tidak ada progress</p>' +
            '<p class="text-xs font-semibold text-slate-500 mt-2">Belum ada rak yang di-maintenance pada ' + esc(date.split('-').reverse().join('/')) + '.</p>' +
            '<form method="dialog"><button class="mt-4 px-5 py-2 bg-slate-900 text-white rounded-xl text-xs font-bold">OK</button></form>';
        d.addEventListener('close', function () { d.remove(); });
        document.body.appendChild(d);
        d.showModal();
    }

    async function makeReport() {
        if (reportBusy || !state.store) return;
        if (!window.LayoutReport) { notice('Modul report belum termuat. Muat ulang halaman (Ctrl+F5).', 'err'); return; }
        const date = $('mt-report-date').value;
        if (!date) { notice('Pilih tanggal report dulu.', 'err'); return; }
        const store = state.store;
        reportBusy = true;
        notice('Menyiapkan report…', 'info', true);
        try {
            const before = state.syncedAt;
            await loadOverview(); // data terbaru dulu
            // gagal memuat: pesan errornya sudah tampil, jangan membuat report dari data lama
            if (state.store !== store || state.syncedAt === before) return;
            if (!window.LayoutReport.workedOn(state.overview.racks, date).length) { notice(''); showNoProgress(date); return; }
            const floors = state.denah.filter(function (f) { return f.shapes.length && !f.layout && f.hasLines; });
            for (let i = 0; i < floors.length; i++) await loadLines(floors[i]);
            const text = await window.LayoutReport.make({
                overview: state.overview, date: date, storeLabel: await reportStoreLabel(state.overview),
                lineUrl: function (fl) { return state.lines[linesKey(fl)] || ''; }
            });
            notice('Report diunduh.', 'ok');
            showReportText(text);
        } catch (err) {
            notice('Gagal membuat report: ' + err.message, 'err', true);
        } finally {
            reportBusy = false;
        }
    }

    /* ---------------------------------------------------------------------
       EVENT
       --------------------------------------------------------------------- */
    let bound = false;
    function bindOnce() {
        if (bound) return;
        const root = $('section-maintenance');
        if (!root) return;
        bound = true;

        root.addEventListener('click', function (e) {
            const t = e.target.closest('[data-act]');
            if (!t || !root.contains(t)) return;
            const act = t.getAttribute('data-act');
            const v = t.getAttribute('data-v');
            if (act === 'filter') setStatus(v);
            else if (act === 'floor') setFloor(v);
            else if (act === 'rack') selectRack(v, true);
            else if (act === 'reset') { state.status = 'all'; state.floor = null; state.query = ''; $('mt-search').value = ''; renderDashboard(); renderLayout(); }
            else if (act === 'close-detail') { state.draft = null; state.selShape = null; state.addrMsg = null; state.selected = null; state.detailMsg = null; state.fieldErrors = {}; renderLayout(); renderDetail(); }
            else if (act === 'refresh') loadOverview();
            else if (act === 'export') exportReport();
            else if (act === 'report') makeReport();
            else if (act === 'denah-upload') openConverter();
            else if (act === 'view') { state.view = v; state.viewTouched = true; renderLayout(); }
            else if (act === 'dfloor') { state.floor = null; state.denahFloor = v; renderDashboard(); renderLayout(); }
            else if (act === 'zoom') { state.zoom = v === '0' ? 1 : Math.max(1, Math.min(8, state.zoom * (v === '+' ? 1.5 : 1 / 1.5))); renderLayout(); }
            else if (act === 'edit-boxes') { state.editBoxes = !state.editBoxes; renderLayout(); renderDetail(); icons(); }
            else if (act === 'shape') selectShape(v, true);
            else if (act === 'addr-clear') clearAddress();
            else if (act === 'shape-del') deleteShape();
            else if (act === 'addr-reset') resetAddresses();
        });

        root.addEventListener('submit', function (e) {
            if (e.target && e.target.id === 'mt-form') { e.preventDefault(); saveRack(); }
            else if (e.target && e.target.id === 'mt-addr-form') { e.preventDefault(); submitAddress(); }
        });

        root.addEventListener('keydown', function (e) {
            const g = e.target && e.target.closest ? e.target.closest('[data-act="shape"]') : null;
            if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); selectShape(g.getAttribute('data-v'), true); }
        });

        $('mt-search').addEventListener('input', function (e) {
            state.query = e.target.value.trim();
            renderLayout();
        });
        $('mt-search').addEventListener('keydown', function (e) {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            const list = filteredRacks();
            if (list.length >= 1) selectRack(list.slice().sort(function (a, b) { return natCompare(a.address, b.address); })[0].address, true);
        });

        $('mt-reset-code').addEventListener('input', updateResetPanel);
        $('mt-report-date').value = $('mt-report-date').max = new Date().toLocaleDateString('en-CA', { timeZone: TZ });

        $('mt-denah-new').addEventListener('change', function (e) {
            $('mt-denah-newfields').classList.toggle('hidden', !e.target.checked);
        });

        $('mt-store').addEventListener('change', function (e) {
            state.store = e.target.value;
            if (!state.store) {
                setStoreSelectedUI(false);
                return;
            }
            try { localStorage.setItem('maintStore', state.store); } catch (err) { /* abaikan */ }
            state.status = 'all'; state.floor = null; state.query = ''; $('mt-search').value = '';
            state.viewTouched = false; state.selShape = null; state.denahFloor = null; state.zoom = 1; state.editBoxes = false; state.lastAddr = '';
            $('mt-reset-code').value = '';
            $('mt-reset').open = false;
            setStoreSelectedUI(true);
            loadOverview({ resetView: true });
        });
    }

    window.loadMaintenance = loadMaintenance;
})();
