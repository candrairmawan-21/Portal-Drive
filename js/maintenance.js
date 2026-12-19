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
        uploading: false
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
        state.racks.forEach(function (r) { state.byAddr[r.address] = r; });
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
        state.stores = j.stores || [];
        state.pendingStores = j.pending || 0;
        const saved = (function () { try { return localStorage.getItem('maintStore') || ''; } catch (e) { return ''; } })();
        const usable = state.stores.filter(function (s) { return s.configured; });
        const pick = usable.filter(function (s) { return s.code === saved; })[0] || usable[0] || null;
        state.store = pick ? pick.code : '';
        renderStoreSelect();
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

        if (state.initialized && !force && state.overview && (Date.now() - state.syncedAt) < STALE_MS) {
            content.classList.remove('hidden');
            renderAll();
            return;
        }

        try {
            if (!state.stores.length) {
                setBusy(true);
                await loadStores();
                if (state.pendingStores) notice(state.pendingStores + ' toko sedang disiapkan otomatis oleh sistem (folder + database). Muat ulang beberapa menit lagi.', 'info');
            }
            if (!state.store) {
                content.classList.add('hidden');
                empty.classList.remove('hidden');
                $('mt-empty-title').textContent = 'Belum ada toko yang terhubung';
                $('mt-empty-text').textContent = 'Backend sedang/belum menyiapkan database toko. Jalankan setupSemuaOtomatis() di Apps Script (sekali), tunggu maksimal 5 menit, lalu muat ulang halaman. Toko baru juga bisa dibuat dengan upload denah PDF.';
                setBusy(false);
                return;
            }
            content.classList.remove('hidden');
            state.initialized = true;
            await loadOverview();
        } catch (err) {
            setBusy(false);
            content.classList.add('hidden');
            empty.classList.remove('hidden');
            $('mt-empty-title').textContent = 'Layout Toko tidak dapat dimuat';
            $('mt-empty-text').textContent = err.message;
        }
    }


    /* ---------------------------------------------------------------------
       UPLOAD DENAH PDF (backend membuat folder, database, dan daftar rak)
       --------------------------------------------------------------------- */
    const MAX_PDF_BYTES = 14 * 1024 * 1024; // base64 +33% harus muat di batas backend (18 MB)

    function fileToBase64(file) {
        return new Promise(function (resolve, reject) {
            const fr = new FileReader();
            fr.onload = function () { resolve(String(fr.result).split(',')[1] || ''); };
            fr.onerror = function () { reject(new Error('File tidak bisa dibaca.')); };
            fr.readAsDataURL(file);
        });
    }

    async function uploadDenah() {
        if (state.uploading || !canEdit()) return;
        const file = $('mt-denah-file').files[0];
        const isNew = $('mt-denah-new').checked;
        const code = isNew ? $('mt-denah-code').value.trim().toUpperCase() : state.store;
        const name = isNew ? $('mt-denah-name').value.trim() : '';
        if (!file) { notice('Pilih file PDF denah dulu.', 'err'); return; }
        if (!/\.pdf$/i.test(file.name)) { notice('File harus berformat PDF.', 'err'); return; }
        if (file.size > MAX_PDF_BYTES) { notice('PDF lebih dari 14 MB. Taruh langsung di folder _INBOX_DENAH di Google Drive (nama file: KODE - Nama Toko.pdf).', 'err', true); return; }
        if (!code) { notice('Pilih toko terlebih dulu.', 'err'); return; }
        if (isNew && (!/^[A-Z0-9]{2,10}$/.test(code) || name.length < 2)) { notice('Toko baru: isi kode (2-10 huruf/angka) dan nama toko.', 'err'); return; }

        state.uploading = true;
        const btn = $('mt-denah-btn');
        btn.disabled = true;
        notice('Memproses denah… (membaca PDF bisa 30-60 detik)', 'info', true);
        try {
            const b64 = await fileToBase64(file);
            const j = await fetchJson(MAINTENANCE_WEB_APP_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({ action: 'uploadDenah', store: code, storeName: name, fileName: file.name, base64: b64, user: user(), role: role() })
            }, 150000);
            if (!j.ok) throw new Error(j.error || 'Upload gagal.');
            const r = j.result;
            await loadStores(); // toko baru muncul di dropdown
            state.store = r.code;
            try { localStorage.setItem('maintStore', state.store); } catch (e) { /* abaikan */ }
            renderStoreSelect();
            applyOverview(j.overview);
            state.draft = null; state.selected = null; state.status = 'all'; state.floor = null; state.query = '';
            $('mt-search').value = '';
            $('mt-content').classList.remove('hidden');
            $('mt-empty').classList.add('hidden');
            renderAll();
            $('mt-denah-file').value = '';
            const msg = (r.newStore ? 'Toko baru disiapkan. ' : '') + r.found + ' alamat rak terbaca, ' + r.added + ' rak baru ditambahkan (total ' + r.total + ').' +
                (r.warnings && r.warnings.length ? ' ' + r.warnings.join(' ') : '');
            notice(msg, r.warnings && r.warnings.length ? 'info' : 'ok', true);
        } catch (err) {
            notice('Upload denah gagal: ' + err.message, 'err', true);
        } finally {
            state.uploading = false;
            btn.disabled = false;
        }
    }

    function updateDenahPanel() {
        const ov = state.overview;
        const link = $('mt-denah-link');
        const hint = $('mt-denah-hint');
        if (ov && ov.denahFolderUrl) { link.href = ov.denahFolderUrl; link.classList.remove('hidden'); } else { link.classList.add('hidden'); }
        if (hint) hint.textContent = ov && ov.lastDenahAt ? 'Denah terakhir: ' + fmtDateTime(ov.lastDenahAt) : (ov ? 'Belum ada denah untuk toko ini' : '');
        // belum ada rak: buka panel otomatis supaya langkah berikutnya jelas
        if (ov && !state.racks.length) $('mt-denah').open = true;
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
        sel.innerHTML = state.stores.map(function (s) {
            return '<option value="' + esc(s.code) + '"' + (s.configured ? '' : ' disabled') + (s.code === state.store ? ' selected' : '') + '>' +
                esc(s.code + ' — ' + s.name + (s.configured ? '' : ' (belum terhubung)')) + '</option>';
        }).join('');
    }

    function renderAll() {
        updateDenahPanel();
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

    function renderLayout() {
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
            $('mt-layout').innerHTML = '<div class="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs font-semibold text-slate-500">Toko ini belum punya daftar rak. Upload denah PDF toko (panel “Upload denah toko” di atas) agar daftar rak terisi otomatis.</div>';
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

    function fieldHtml(f, rack, disabled) {
        const src = (state.draft && state.draft.address === rack.address) ? state.draft.data : rack.record;
        const val = src[f.key] || '';
        const err = state.fieldErrors[f.key];
        const req = f.required ? ' <span class="text-rose-500">*</span>' : '';
        const label = '<label class="block text-[11px] font-bold text-slate-500 mb-1.5"' + (f.type === 'check' ? '' : ' for="mt-f-' + esc(f.key) + '"') + '>' + esc(f.label) + req + '</label>';
        const errHtml = err ? '<p class="text-[11px] font-semibold text-rose-600 mt-1">' + esc(err) + '</p>' : '';
        const inputCls = 'w-full px-3 py-2 border rounded-lg bg-white text-sm font-semibold text-slate-800 focus:outline-none focus:border-slate-900 ' + (err ? 'border-rose-400' : 'border-slate-200');
        let ctl;
        if (f.type === 'check') {
            const values = (state.overview.checkValues || ['OK', 'Diperbaiki', 'N/A']);
            ctl = '<div class="grid grid-cols-' + values.length + ' gap-1.5" role="radiogroup" aria-label="' + esc(f.label) + '">' + values.map(function (v) {
                return '<label class="cursor-pointer"><input type="radio" class="sr-only peer" name="' + esc(f.key) + '" value="' + esc(v) + '"' + (val === v ? ' checked' : '') + (disabled ? ' disabled' : '') + '>' +
                    '<span class="block text-center text-xs font-bold py-2 border border-slate-200 rounded-lg bg-white text-slate-600 peer-checked:bg-slate-900 peer-checked:text-white peer-checked:border-slate-900 peer-focus-visible:ring-2 peer-focus-visible:ring-slate-400 peer-disabled:opacity-60">' + esc(v) + '</span></label>';
            }).join('') + '</div>';
        } else if (f.type === 'textarea') {
            ctl = '<textarea id="mt-f-' + esc(f.key) + '" name="' + esc(f.key) + '" rows="3" maxlength="500"' + (disabled ? ' disabled' : '') + ' class="' + inputCls + '">' + esc(val) + '</textarea>';
        } else if (f.type === 'date') {
            ctl = '<input type="date" id="mt-f-' + esc(f.key) + '" name="' + esc(f.key) + '" value="' + esc(val) + '"' + (disabled ? ' disabled' : '') + ' class="' + inputCls + '">';
        } else {
            ctl = '<input type="text" id="mt-f-' + esc(f.key) + '" name="' + esc(f.key) + '" value="' + esc(val) + '" maxlength="60" autocomplete="off"' + (disabled ? ' disabled' : '') + ' class="' + inputCls + '">';
        }
        return '<div>' + label + ctl + errHtml + '</div>';
    }

    function renderDetail() {
        const box = $('mt-detail');
        const rack = state.selected ? state.byAddr[state.selected] : null;
        if (!rack) {
            box.innerHTML = '<div class="py-10 text-center"><p class="text-sm font-black text-slate-800">Detail maintenance</p>' +
                '<p class="text-xs font-medium text-slate-400 mt-1">Pilih rak pada layout untuk melihat atau mengisi maintenance.</p></div>';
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

        box.innerHTML =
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
            if (f.type === 'check') {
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
            else if (act === 'close-detail') { state.draft = null; state.selected = null; state.detailMsg = null; state.fieldErrors = {}; renderLayout(); renderDetail(); }
            else if (act === 'refresh') loadOverview();
            else if (act === 'export') exportReport();
            else if (act === 'denah-upload') uploadDenah();
        });

        root.addEventListener('submit', function (e) {
            if (e.target && e.target.id === 'mt-form') { e.preventDefault(); saveRack(); }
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

        $('mt-denah-new').addEventListener('change', function (e) {
            $('mt-denah-newfields').classList.toggle('hidden', !e.target.checked);
        });

        $('mt-store').addEventListener('change', function (e) {
            state.store = e.target.value;
            try { localStorage.setItem('maintStore', state.store); } catch (err) { /* abaikan */ }
            state.status = 'all'; state.floor = null; state.query = ''; $('mt-search').value = '';
            loadOverview({ resetView: true });
        });
    }

    window.loadMaintenance = loadMaintenance;
})();
