/* ==========================================================================
   BERANDA "HARI INI" + NAVIGASI BAWAH (HP)  --  Roadmap Tahap 2
   --------------------------------------------------------------------------
   Halaman pertama setelah login (kecuali role guest). Berisi tiga kartu:
     1. Sales MTD       -> dihitung dari tab Store Submission bulan berjalan
     2. UPT             -> rata-rata UPT staff bulan berjalan (sheet Summary UPT)
     3. Tugas           -> tugas monitoring yang belum dikerjakan (BM/ABM/admin)

   Prinsip yang dijaga file ini:
   - TIDAK mengubah state modul lain. Data diambil lewat fetch sendiri dan
     diparse dengan parser yang sudah ada (parseSalesCSV, parseDashboardCSV).
     Satu-satunya state global yang disentuh adalah `dashboardMonthColumns`
     (diisi parseDashboardCSV) -- nilainya disimpan & dipulihkan di tempat.
   - Setiap kartu gagal sendiri-sendiri: kalau satu sumber error, kartu itu
     menampilkan pesan + tombol "Coba lagi", kartu lain tetap jalan.
   - Semua teks dari sheet di-escape sebelum masuk innerHTML.
   - Seluruh kode ada di dalam IIFE, jadi tidak ada nama yang bentrok dengan
     file JS lain. Yang diekspos ke window hanya 3 fungsi (di akhir file).
   - Tidak ada interval/timer baru. Kartu Tugas ikut diperbarui oleh polling
     5 detik milik monitoring.js (lewat hook renderHomeTasksCard).
   ========================================================================== */
(function () {
    'use strict';

    /* ---------------------------------------------------------------------
       KONFIGURASI
       --------------------------------------------------------------------- */
    const HOME_CACHE_MS = 3 * 60 * 1000;       // data Sales/UPT dipakai ulang 3 menit
    const HOME_TASK_PREVIEW_MAX = 3;

    const MONTH_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const MONTH_LABEL = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

    const cache = {
        sales: { at: 0, data: null, inflight: null },
        upt: { at: 0, data: null, inflight: null }
    };
    let tasksLoadedOnce = false;

    /* ---------------------------------------------------------------------
       HELPER UMUM
       --------------------------------------------------------------------- */
    function byId(id) { return document.getElementById(id); }

    function esc(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function fmtRp(n) { return 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID'); }

    function fmtNum(n, decimals) {
        const d = decimals || 0;
        return (Number(n) || 0).toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
    }

    function getRole() { return (sessionStorage.getItem('portalRole') || '').toLowerCase().trim(); }
    function getUser() { return (sessionStorage.getItem('portalUser') || '').toLowerCase().trim(); }

    function monthKeyOf(date) { return MONTH_ABBR[date.getMonth()] + String(date.getFullYear()).slice(-2); }

    function monthSortOf(key) {
        const m = /^([A-Za-z]{3})(\d{2})$/.exec(String(key || ''));
        if (!m) return 0;
        const idx = MONTH_ABBR.findIndex(a => a.toLowerCase() === m[1].toLowerCase());
        return idx < 0 ? 0 : (2000 + parseInt(m[2], 10)) * 12 + idx;
    }

    function monthLabelOfKey(key) {
        const m = /^([A-Za-z]{3})(\d{2})$/.exec(String(key || ''));
        if (!m) return String(key || '');
        const idx = MONTH_ABBR.findIndex(a => a.toLowerCase() === m[1].toLowerCase());
        return idx < 0 ? String(key) : MONTH_LABEL[idx] + ' 20' + m[2];
    }

    function mutedHtml(text) {
        return '<p class="text-sm font-semibold text-slate-400 py-2">' + esc(text) + '</p>';
    }

    function errorHtml(text) {
        return '<p class="text-sm font-semibold text-rose-600">' + esc(text) + '</p>' +
            '<button type="button" onclick="loadHomeDashboard(true)" ' +
            'class="mt-2 text-xs font-bold text-amber-600 hover:text-amber-700">Coba lagi</button>';
    }

    function refreshIcons() {
        try { if (typeof lucide !== 'undefined' && lucide.createIcons) lucide.createIcons(); } catch (e) { /* ikon tidak kritis */ }
    }

    /** Pakai data cache kalau masih segar; satu request per sumber pada satu waktu. */
    function cached(slot, force, producer) {
        const s = cache[slot];
        if (!force && s.data && (Date.now() - s.at) < HOME_CACHE_MS) return Promise.resolve(s.data);
        if (s.inflight) return s.inflight;
        s.inflight = producer().then(function (data) {
            s.data = data;
            s.at = Date.now();
            return data;
        }).finally(function () { s.inflight = null; });
        return s.inflight;
    }

    /* ---------------------------------------------------------------------
       HEADER: SAPAAN + TANGGAL
       --------------------------------------------------------------------- */
    function prettyName(raw) {
        const name = String(raw || '').trim();
        if (!name) return 'Tim';
        if (/^[a-z]{2}\d{4}$/i.test(name)) return name.toUpperCase();   // kode toko, mis. JC2017
        return name.split(/\s+/).map(function (w) {
            const lower = w.toLowerCase();
            if (lower === 'bm' || lower === 'abm') return lower.toUpperCase();
            return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
        }).join(' ');
    }

    function renderHeader() {
        const now = new Date();
        const h = now.getHours();
        const greeting = h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 19 ? 'Selamat sore' : 'Selamat malam';
        const greetEl = byId('homeGreeting');
        const dateEl = byId('homeDate');
        if (greetEl) greetEl.textContent = greeting + ', ' + prettyName(sessionStorage.getItem('portalUser'));
        if (dateEl) {
            dateEl.textContent = now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
        }
    }

    /* ---------------------------------------------------------------------
       KARTU 1: SALES MTD
       --------------------------------------------------------------------- */
    /** Pilih key bulan yang GID-nya ada: bulan berjalan, atau bulan terbaru yang tidak melewati bulan berjalan. */
    function pickSalesKey(curKey) {
        if (SHEET_GIDS[curKey]) return curKey;
        const curSort = monthSortOf(curKey);
        const keys = Object.keys(SHEET_GIDS)
            .filter(function (k) { return monthSortOf(k) > 0; })
            .sort(function (a, b) { return monthSortOf(b) - monthSortOf(a); });
        return keys.find(function (k) { return monthSortOf(k) <= curSort; }) || keys[0] || null;
    }

    async function fetchSales() {
        if (typeof SALES_BASE_URL === 'undefined' || typeof SHEET_GIDS === 'undefined' || typeof parseSalesCSV !== 'function') {
            throw new Error('Modul Sales belum siap.');
        }
        const curKey = monthKeyOf(new Date());
        const key = pickSalesKey(curKey);
        if (!key) throw new Error('GID bulan Sales tidak ditemukan.');

        const res = await fetch(SALES_BASE_URL + '&gid=' + SHEET_GIDS[key] + '&t=' + Date.now(), { cache: 'no-store' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const text = await res.text();
        if (!text.trim()) throw new Error('CSV Sales kosong.');

        const rows = parseSalesCSV(text, 'SUBMISSION') || [];
        let sales = 0, target = 0, achieved = 0;
        rows.forEach(function (r) {
            sales += Number(r.mtdSales) || 0;
            target += Number(r.mtdTarget) || 0;
            if ((Number(r.achPercent) || 0) >= 100) achieved++;
        });
        return {
            key: key,
            isFallback: key !== curKey,
            sales: sales,
            target: target,
            ach: target > 0 ? (sales / target) * 100 : 0,
            achieved: achieved,
            count: rows.length
        };
    }

    function renderSalesCard(d) {
        const body = byId('home-sales-body');
        const period = byId('home-sales-period');
        if (!body) return;
        if (period) period.textContent = monthLabelOfKey(d.key);

        if (!d.count) {
            body.innerHTML = mutedHtml('Belum ada data sales untuk ' + monthLabelOfKey(d.key) + '.');
            return;
        }
        const barPct = Math.max(0, Math.min(100, d.ach));
        const note = d.isFallback
            ? '<p class="mt-2 text-[11px] font-semibold text-amber-700">Data bulan berjalan belum tersedia; menampilkan ' + esc(monthLabelOfKey(d.key)) + '.</p>'
            : '';
        body.innerHTML =
            '<p class="text-2xl font-black text-slate-900 tabular-nums">' + esc(fmtRp(d.sales)) + '</p>' +
            '<p class="text-xs font-semibold text-slate-500 mt-1">dari target ' + esc(d.target > 0 ? fmtRp(d.target) : '-') + '</p>' +
            '<div class="mt-3 h-2 rounded-full bg-slate-100 overflow-hidden"><div class="h-full bg-amber-500" style="width:' + barPct.toFixed(1) + '%"></div></div>' +
            '<div class="flex items-center justify-between gap-2 mt-2 text-xs font-bold">' +
            '<span class="text-slate-800 tabular-nums">Ach ' + esc(fmtNum(d.ach, 1)) + '%</span>' +
            '<span class="text-slate-500 tabular-nums">' + esc(d.achieved) + ' dari ' + esc(d.count) + ' toko &ge; 100%</span>' +
            '</div>' + note;
    }

    async function loadSalesCard(force) {
        const body = byId('home-sales-body');
        if (!body) return;
        try {
            renderSalesCard(await cached('sales', force, fetchSales));
        } catch (err) {
            console.error('[Beranda] Sales gagal dimuat:', err);
            body.innerHTML = errorHtml('Gagal memuat data sales.');
        }
    }

    /* ---------------------------------------------------------------------
       KARTU 2: UPT
       --------------------------------------------------------------------- */
    async function fetchUpt() {
        if (typeof DASHBOARD_API_URL === 'undefined' || typeof parseDashboardCSV !== 'function') {
            throw new Error('Modul UPT belum siap.');
        }
        const res = await fetch(DASHBOARD_API_URL);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const text = await res.text();
        if (!text.trim()) throw new Error('CSV UPT kosong.');

        // parseDashboardCSV mengisi `dashboardMonthColumns` (state milik halaman Performa UPT).
        // Simpan nilai lama, ambil yang kita butuhkan, lalu pulihkan -- semuanya sinkron,
        // jadi tidak mungkin terselip di antara dua pemanggilan lain.
        const hasColumnsVar = typeof dashboardMonthColumns !== 'undefined';
        const previousColumns = hasColumnsVar ? dashboardMonthColumns : null;
        let rows, columns;
        try {
            rows = parseDashboardCSV(text) || [];
            columns = hasColumnsVar && Array.isArray(dashboardMonthColumns) ? dashboardMonthColumns.slice() : [];
        } finally {
            if (hasColumnsVar) dashboardMonthColumns = previousColumns;
        }

        const key = monthKeyOf(new Date());
        const hasColumn = columns.some(function (c) { return c.key === key; });
        let sum = 0, count = 0, top = null;
        rows.forEach(function (r) {
            const v = (r && r.uptByMonth && Number(r.uptByMonth[key])) || 0;
            if (v > 0) {
                sum += v;
                count++;
                if (!top || v > top.value) top = { value: v, staff: r.namaStaff || '-', store: r.namaStore || '-' };
            }
        });
        return { key: key, hasColumn: hasColumn, count: count, avg: count ? sum / count : 0, top: top };
    }

    function renderUptCard(d) {
        const body = byId('home-upt-body');
        const period = byId('home-upt-period');
        if (!body) return;
        if (period) period.textContent = monthLabelOfKey(d.key);

        if (!d.count) {
            body.innerHTML = mutedHtml(d.hasColumn
                ? 'Belum ada nilai UPT untuk ' + monthLabelOfKey(d.key) + '.'
                : 'Kolom UPT ' + monthLabelOfKey(d.key) + ' belum ada di sheet.');
            return;
        }
        const topHtml = d.top
            ? '<p class="mt-3 text-xs font-semibold text-slate-500">Tertinggi: <span class="font-black text-slate-800">' + esc(d.top.staff) +
              '</span> (' + esc(d.top.store) + ') <span class="tabular-nums font-black text-slate-800">' + esc(fmtNum(d.top.value, 2)) + '</span></p>'
            : '';
        body.innerHTML =
            '<p class="text-2xl font-black text-slate-900 tabular-nums">' + esc(fmtNum(d.avg, 2)) + '</p>' +
            '<p class="text-xs font-semibold text-slate-500 mt-1">rata-rata UPT &middot; ' + esc(d.count) + ' staff terdata</p>' +
            topHtml;
    }

    async function loadUptCard(force) {
        const body = byId('home-upt-body');
        if (!body) return;
        try {
            renderUptCard(await cached('upt', force, fetchUpt));
        } catch (err) {
            console.error('[Beranda] UPT gagal dimuat:', err);
            body.innerHTML = errorHtml('Gagal memuat data UPT.');
        }
    }

    /* ---------------------------------------------------------------------
       STORE LAYOUT MAINTENANCE — ADMIN
       --------------------------------------------------------------------- */
    const LAYOUT_HOME_URL = 'https://script.google.com/macros/s/AKfycby6jpE4Glj7Yh8Oz7IoQUyOzgFbpBYIHaMRH5YJmB4e0_F8mxxJ67BQJFqO_Y_r3E-4/exec';
    let layoutHomeCache = { at: 0, data: null, inflight: null };

    async function fetchLayoutHomeSummary(force) {
        if (!force && layoutHomeCache.data && Date.now() - layoutHomeCache.at < HOME_CACHE_MS) return layoutHomeCache.data;
        if (layoutHomeCache.inflight) return layoutHomeCache.inflight;
        layoutHomeCache.inflight = fetch(LAYOUT_HOME_URL + '?action=layoutSummary&t=' + Date.now(), { cache: 'no-store' })
            .then(async function (res) {
                const raw = await res.text();
                let json;
                try { json = JSON.parse(raw); }
                catch (e) {
                    throw new Error('Respons Apps Script bukan JSON. Periksa deployment Web App (akses Anyone) dan pastikan URL /exec benar.');
                }
                if (!res.ok) throw new Error('HTTP ' + res.status + (json.error ? ': ' + json.error : ''));
                if (!json || !json.ok) {
                    const message = json && json.error ? String(json.error) : 'Data maintenance tidak tersedia.';
                    if (/Action tidak dikenal/i.test(message)) {
                        throw new Error('Backend Apps Script belum memuat action layoutSummary. Update kode backend/maintenance-backend.gs lalu Deploy > Manage deployments > Edit > New version.');
                    }
                    throw new Error(message);
                }
                return json;
            })
            .then(function (json) { layoutHomeCache.data = json; layoutHomeCache.at = Date.now(); return json; })
            .finally(function () { layoutHomeCache.inflight = null; });
        return layoutHomeCache.inflight;
    }

    function renderLayoutHomeSummary(d) {
        const body = byId('home-layout-body');
        if (!body) return;
        const pct = Number(d.overallProgress) || 0;
        const stores = Array.isArray(d.stores) ? d.stores : [];
        const rows = stores.map(function (s) {
            const p = Math.max(0, Math.min(100, Number(s.progress) || 0));
            const bar = p >= 100 ? 'bg-emerald-500' : 'bg-amber-500';
            const note = s.error ? 'Data tidak dapat dibaca' : (s.totalRacks ? esc(s.completedRacks) + ' / ' + esc(s.totalRacks) + ' rak selesai' : 'Belum ada rak aktif');
            return '<button type="button" data-layout-store="' + esc(s.code) + '" class="w-full text-left rounded-xl border border-slate-100 hover:border-amber-200 hover:bg-amber-50/40 px-3 py-2.5 transition">' +
                '<div class="flex items-center justify-between gap-3"><span class="min-w-0"><span class="block text-xs font-black text-slate-800 truncate">' + esc(s.code) + ' · ' + esc(s.name) + '</span><span class="block text-[10px] text-slate-400 mt-0.5">' + note + '</span></span>' +
                '<span class="shrink-0 text-xs font-black tabular-nums ' + (p >= 100 ? 'text-emerald-600' : 'text-slate-700') + '">' + fmtNum(p, 1) + '%</span></div>' +
                '<div class="h-1.5 bg-slate-100 rounded-full overflow-hidden mt-2"><div class="h-full rounded-full ' + bar + '" style="width:' + p + '%"></div></div></button>';
        }).join('');
        body.innerHTML =
            '<div class="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">' +
            '<div class="rounded-xl bg-slate-50 p-3"><p class="text-[10px] font-bold text-slate-400">TOTAL TOKO</p><p class="text-xl font-black text-slate-800 tabular-nums">' + esc(d.totalStores) + '</p></div>' +
            '<div class="rounded-xl bg-emerald-50 p-3"><p class="text-[10px] font-bold text-emerald-700">SUDAH ADA DENAH</p><p class="text-xl font-black text-emerald-700 tabular-nums">' + esc(d.withDenah) + '</p></div>' +
            '<div class="rounded-xl bg-amber-50 p-3"><p class="text-[10px] font-bold text-amber-700">BELUM ADA DENAH</p><p class="text-xl font-black text-amber-700 tabular-nums">' + esc(d.withoutDenah) + '</p></div>' +
            '<div class="rounded-xl bg-slate-50 p-3"><p class="text-[10px] font-bold text-slate-400">PROGRESS GABUNGAN</p><p class="text-xl font-black text-slate-800 tabular-nums">' + fmtNum(pct, 1) + '%</p></div></div>' +
            '<div class="flex items-center justify-between gap-2 mb-2"><p class="text-xs font-bold text-slate-500">PROGRESS PER TOKO · ' + esc(d.completedRacks) + ' / ' + esc(d.totalRacks) + ' rak selesai</p><span class="text-[10px] text-slate-400">Urut dari terendah</span></div>' +
            (rows || mutedHtml('Belum ada toko yang memiliki denah.')) +
            '<p class="text-[10px] text-slate-400 mt-3">Diperbarui: ' + esc(d.generatedAt || '-') + '</p>';
        body.querySelectorAll('[data-layout-store]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                sessionStorage.setItem('maintenanceSelectedStore', btn.getAttribute('data-layout-store') || '');
                switchView('maintenance');
            });
        });
    }

    async function loadLayoutHomeCard(force) {
        const card = byId('home-card-layout'), body = byId('home-layout-body');
        if (!card || !body) return;
        const admin = getRole() === 'admin' || getUser() === 'admin';
        card.classList.toggle('hidden', !admin);
        if (!admin) return;
        try { renderLayoutHomeSummary(await fetchLayoutHomeSummary(force === true)); }
        catch (err) {
            console.error('[Beranda] Progress Layout Toko gagal dimuat:', err);
            body.innerHTML = errorHtml('Gagal memuat progress Layout Toko: ' + (err && err.message ? err.message : 'Periksa koneksi dan deployment Apps Script.'));
        }
    }

    /* ---------------------------------------------------------------------
       KARTU 3: TUGAS  (memakai data & fungsi milik monitoring.js, tanpa fetch sendiri)
       --------------------------------------------------------------------- */
    function taskBadge(label, overdue) {
        const cls = overdue ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200';
        return '<span class="shrink-0 px-2 py-0.5 rounded-md border text-[10px] font-bold ' + cls + '">' + esc(label) + '</span>';
    }

    function renderTasksCard(loaded) {
        try {
            if (loaded === true) tasksLoadedOnce = true;
            const card = byId('home-card-tasks');
            const body = byId('home-tasks-body');
            if (!card || !body) return;

            const role = getRole();
            const me = getUser();
            if (role === 'staff' || role === 'guest') { card.classList.add('hidden'); return; }
            card.classList.remove('hidden');

            const ready = typeof allMonitoringTasks !== 'undefined' && Array.isArray(allMonitoringTasks) &&
                typeof SYSTEM_TEAM !== 'undefined' && typeof getAssignedUsersForTask === 'function' &&
                typeof getTaskTemporalStatusForUser === 'function';
            if (!ready) { body.innerHTML = mutedHtml('Data tugas belum siap.'); return; }
            if (!allMonitoringTasks.length && !tasksLoadedOnce) return;   // biarkan skeleton sampai fetch pertama selesai

            if (role === 'admin' || me === 'admin') {
                renderTasksAdmin(body);
            } else {
                renderTasksPersonal(body, me, role);
            }
        } catch (err) {
            console.error('[Beranda] Kartu tugas gagal dirender:', err);
            const body = byId('home-tasks-body');
            if (body) body.innerHTML = mutedHtml('Tugas tidak dapat ditampilkan saat ini.');
        }
    }

    /** BM/ABM: tugas milik sendiri yang jatuh tempo hari ini / terlambat dan belum selesai. */
    function renderTasksPersonal(body, me, role) {
        const meObj = SYSTEM_TEAM.find(function (u) { return u.username === me; }) || { username: me, name: me, role: role };
        const pending = [];
        allMonitoringTasks.forEach(function (task) {
            if (!task || !task.Jenis_Tugas) return;
            const assigned = getAssignedUsersForTask(task);
            const mine = assigned.some(function (u) { return u.username === me || String(u.role).toLowerCase() === role; });
            if (!mine) return;
            const st = getTaskTemporalStatusForUser(task, meObj);
            if (st.code === 'TODAY' || st.code === 'OVERDUE') pending.push({ task: task, st: st });
        });

        if (!pending.length) {
            body.innerHTML =
                '<p class="text-2xl font-black text-slate-900 tabular-nums">0</p>' +
                '<p class="text-xs font-semibold text-slate-500 mt-1">tidak ada tugas yang menunggu hari ini</p>';
            return;
        }
        pending.sort(function (a, b) { return (a.st.code === 'OVERDUE' ? 0 : 1) - (b.st.code === 'OVERDUE' ? 0 : 1); });
        const overdue = pending.filter(function (p) { return p.st.code === 'OVERDUE'; }).length;
        const today = pending.length - overdue;

        const items = pending.slice(0, HOME_TASK_PREVIEW_MAX).map(function (p) {
            return '<li class="flex items-center justify-between gap-2 py-1.5">' +
                '<span class="min-w-0 text-xs font-bold text-slate-700 truncate">' + esc(p.task.Judul_Tugas || '-') + '</span>' +
                taskBadge(p.st.code === 'OVERDUE' ? 'Terlambat' : 'Hari ini', p.st.code === 'OVERDUE') + '</li>';
        }).join('');
        const more = pending.length > HOME_TASK_PREVIEW_MAX
            ? '<p class="text-[11px] font-semibold text-slate-400 mt-1">+' + (pending.length - HOME_TASK_PREVIEW_MAX) + ' tugas lainnya</p>' : '';

        body.innerHTML =
            '<p class="text-2xl font-black text-slate-900 tabular-nums">' + pending.length + '</p>' +
            '<p class="text-xs font-semibold text-slate-500 mt-1">tugas menunggu &middot; ' + overdue + ' terlambat &middot; ' + today + ' hari ini</p>' +
            '<ul class="mt-3 divide-y divide-slate-100">' + items + '</ul>' + more;
    }

    /** Admin: ringkasan seluruh tim (pasangan tugas-orang yang belum dikerjakan). */
    function renderTasksAdmin(body) {
        let pairs = 0;
        const perUser = {};
        allMonitoringTasks.forEach(function (task) {
            if (!task || !task.Jenis_Tugas) return;
            getAssignedUsersForTask(task).forEach(function (u) {
                const st = getTaskTemporalStatusForUser(task, u);
                if (st.code === 'TODAY' || st.code === 'OVERDUE') {
                    pairs++;
                    const k = u.username || u.name || '-';
                    if (!perUser[k]) perUser[k] = { name: u.name || k, n: 0 };
                    perUser[k].n++;
                }
            });
        });
        const people = Object.keys(perUser).map(function (k) { return perUser[k]; })
            .sort(function (a, b) { return b.n - a.n; });

        if (!pairs) {
            body.innerHTML =
                '<p class="text-2xl font-black text-slate-900 tabular-nums">0</p>' +
                '<p class="text-xs font-semibold text-slate-500 mt-1">semua tugas tim hari ini sudah selesai</p>';
            return;
        }
        const items = people.slice(0, HOME_TASK_PREVIEW_MAX).map(function (p) {
            return '<li class="flex items-center justify-between gap-2 py-1.5">' +
                '<span class="min-w-0 text-xs font-bold text-slate-700 truncate">' + esc(p.name) + '</span>' +
                '<span class="shrink-0 text-xs font-black text-slate-800 tabular-nums">' + p.n + ' tugas</span></li>';
        }).join('');
        const more = people.length > HOME_TASK_PREVIEW_MAX
            ? '<p class="text-[11px] font-semibold text-slate-400 mt-1">+' + (people.length - HOME_TASK_PREVIEW_MAX) + ' orang lainnya</p>' : '';

        body.innerHTML =
            '<p class="text-2xl font-black text-slate-900 tabular-nums">' + pairs + '</p>' +
            '<p class="text-xs font-semibold text-slate-500 mt-1">tugas belum dikerjakan &middot; ' + people.length + ' orang</p>' +
            '<ul class="mt-3 divide-y divide-slate-100">' + items + '</ul>' + more;
    }

    /** Dipanggil dari monitoring.js setiap polling selesai; hanya bekerja kalau Beranda sedang tampil. */
    function renderHomeTasksCardFromPolling() {
        const section = byId('section-home');
        if (!section || section.classList.contains('hidden')) { tasksLoadedOnce = true; return; }
        renderTasksCard(true);
    }


    /* ---------------------------------------------------------------------
       PENGATURAN BENTO BERANDA: urutan + ukuran per user
       --------------------------------------------------------------------- */
    const HOME_CARD_IDS = ['home-card-st', 'home-card-sales', 'home-card-upt', 'home-card-layout', 'home-card-tasks'];
    const HOME_DEFAULT_LAYOUT = {
        'home-card-st': { col: 2, row: 1 },
        'home-card-sales': { col: 1, row: 1 },
        'home-card-upt': { col: 1, row: 1 },
        'home-card-layout': { col: 2, row: 2 },
        'home-card-tasks': { col: 2, row: 1 }
    };
    let homeLayoutEditing = false;
    let homeLayoutDraft = null;
    let homeLayoutDragId = null;

    function homeLayoutKey() {
        const user = (getUser() || 'default').replace(/[^a-z0-9_-]/gi, '_');
        return 'portalHomeLayout_v1_' + user;
    }
    function cloneHomeLayout(value) { return JSON.parse(JSON.stringify(value)); }
    function readHomeLayout() {
        try {
            const saved = JSON.parse(localStorage.getItem(homeLayoutKey()) || 'null');
            if (!saved || !Array.isArray(saved.order) || !saved.sizes) return { order: HOME_CARD_IDS.slice(), sizes: cloneHomeLayout(HOME_DEFAULT_LAYOUT) };
            return {
                order: saved.order.filter(id => HOME_CARD_IDS.includes(id)).concat(HOME_CARD_IDS.filter(id => !saved.order.includes(id))),
                sizes: Object.assign(cloneHomeLayout(HOME_DEFAULT_LAYOUT), saved.sizes)
            };
        } catch (e) { return { order: HOME_CARD_IDS.slice(), sizes: cloneHomeLayout(HOME_DEFAULT_LAYOUT) }; }
    }
    function currentHomeLayout() { return homeLayoutDraft || readHomeLayout(); }

    function applyHomeLayout(layout) {
        const grid = byId('home-bento-grid');
        if (!grid) return;
        layout.order.forEach(function (id) {
            const card = byId(id);
            if (card) grid.appendChild(card);
        });
        HOME_CARD_IDS.forEach(function (id) {
            const card = byId(id);
            if (!card) return;
            const size = layout.sizes[id] || HOME_DEFAULT_LAYOUT[id];
            card.style.gridColumn = 'span ' + Math.max(1, Math.min(4, Number(size.col) || 1));
            card.style.gridRow = 'span ' + Math.max(1, Math.min(2, Number(size.row) || 1));
            card.dataset.homeCol = String(size.col);
            card.dataset.homeRow = String(size.row);
        });
    }

    function setHomeLayoutEditUI(active) {
        homeLayoutEditing = active;
        const edit = byId('homeLayoutEditBtn'), save = byId('homeLayoutSaveBtn');
        const cancel = byId('homeLayoutCancelBtn'), reset = byId('homeLayoutResetBtn');
        if (edit) edit.classList.toggle('hidden', active);
        [save, cancel, reset].forEach(el => { if (el) el.classList.toggle('hidden', !active); });
        if (save) save.classList.toggle('inline-flex', active);
        if (cancel) cancel.classList.toggle('inline-flex', active);
        if (reset) reset.classList.toggle('inline-flex', active);
        const grid = byId('home-bento-grid');
        if (grid) grid.classList.toggle('home-layout-editing', active);
        HOME_CARD_IDS.forEach(function (id) {
            const card = byId(id);
            if (!card) return;
            card.classList.toggle('home-card-editable', active);
            const controls = card.querySelector('.home-card-controls');
            if (controls) controls.classList.toggle('hidden', !active);
        });
        refreshIcons();
    }

    // Geser pakai pointer events: berlaku untuk mouse maupun layar sentuh.
    // Mouse bisa menarik bagian mana pun dari card; sentuhan hanya lewat gagang (agar halaman tetap bisa di-scroll).
    function startHomeDrag(event, id) {
        if (!homeLayoutEditing || homeLayoutDragId || event.button !== 0) return;
        const handle = event.target.closest('.home-drag-handle');
        if (!handle && (event.pointerType !== 'mouse' || event.target.closest('button, a, input, select'))) return;
        event.preventDefault();
        const card = byId(id);
        let target = null;
        homeLayoutDragId = id;
        card.classList.add('home-card-dragging');

        function mark(next) {
            if (target) target.classList.remove('home-card-drop-target');
            target = next;
            if (target) target.classList.add('home-card-drop-target');
        }
        function move(e) {
            if (e.clientY < 80) window.scrollBy(0, -14);
            else if (e.clientY > window.innerHeight - 80) window.scrollBy(0, 14);
            const under = document.elementFromPoint(e.clientX, e.clientY);
            const over = under && under.closest('#home-bento-grid > section');
            mark(over && over !== card ? over : null);
        }
        function end(e) {
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', end);
            window.removeEventListener('pointercancel', end);
            if (e.type === 'pointerup' && target) moveHomeCard(id, target.id);
            mark(null);
            card.classList.remove('home-card-dragging');
            homeLayoutDragId = null;
        }
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', end);
        window.addEventListener('pointercancel', end);
    }

    function moveHomeCard(fromId, toId) {
        if (!homeLayoutDraft) return;
        const from = homeLayoutDraft.order.indexOf(fromId), to = homeLayoutDraft.order.indexOf(toId);
        if (from < 0 || to < 0) return;
        homeLayoutDraft.order.splice(from, 1);
        homeLayoutDraft.order.splice(to, 0, fromId);
        applyHomeLayout(homeLayoutDraft);
    }

    function initHomeLayout() {
        const grid = byId('home-bento-grid');
        if (!grid || grid.dataset.layoutReady === 'true') return;
        grid.dataset.layoutReady = 'true';
        HOME_CARD_IDS.forEach(function (id) {
            const card = byId(id);
            if (!card) return;
            const header = card.firstElementChild;
            if (header) {
                const controls = document.createElement('div');
                controls.className = 'home-card-controls hidden ml-auto shrink-0 items-center gap-1';
                controls.innerHTML =
                    '<button type="button" class="home-drag-handle" title="Geser untuk mengatur posisi" aria-label="Geser card"><i data-lucide="grip-vertical"></i></button>' +
                    '<button type="button" class="home-size-btn" data-home-size="compact" title="Compact">S</button>' +
                    '<button type="button" class="home-size-btn" data-home-size="wide" title="Wide">W</button>' +
                    '<button type="button" class="home-size-btn" data-home-size="tall" title="Tall">T</button>' +
                    '<button type="button" class="home-size-btn" data-home-size="large" title="Large">L</button>';
                header.appendChild(controls);
                controls.addEventListener('click', function (event) {
                    const button = event.target.closest('[data-home-size]');
                    if (!button) return;
                    const size = button.dataset.homeSize;
                    const layout = currentHomeLayout();
                    layout.sizes[id] = size === 'compact' ? { col: 1, row: 1 } : size === 'wide' ? { col: 2, row: 1 } : size === 'tall' ? { col: 1, row: 2 } : { col: 2, row: 2 };
                    applyHomeLayout(layout);
                });
            }
            card.addEventListener('pointerdown', function (event) { startHomeDrag(event, id); });
        });
        applyHomeLayout(readHomeLayout());
        refreshIcons();
    }

    function toggleHomeLayoutEdit() {
        initHomeLayout();
        homeLayoutDraft = cloneHomeLayout(readHomeLayout());
        setHomeLayoutEditUI(true);
    }
    function saveHomeLayout() {
        if (!homeLayoutEditing || !homeLayoutDraft) return;
        try { localStorage.setItem(homeLayoutKey(), JSON.stringify(homeLayoutDraft)); }
        catch (e) { alert('Pengaturan tidak dapat disimpan di browser ini.'); return; }
        setHomeLayoutEditUI(false);
        homeLayoutDraft = null;
        applyHomeLayout(readHomeLayout());
    }
    function cancelHomeLayoutEdit() {
        if (!homeLayoutEditing) return;
        homeLayoutDraft = null;
        applyHomeLayout(readHomeLayout());
        setHomeLayoutEditUI(false);
    }
    function resetHomeLayout() {
        if (!homeLayoutEditing) return;
        homeLayoutDraft = { order: HOME_CARD_IDS.slice(), sizes: cloneHomeLayout(HOME_DEFAULT_LAYOUT) };
        applyHomeLayout(homeLayoutDraft);
    }

    window.toggleHomeLayoutEdit = toggleHomeLayoutEdit;
    window.saveHomeLayout = saveHomeLayout;
    window.cancelHomeLayoutEdit = cancelHomeLayoutEdit;
    window.resetHomeLayout = resetHomeLayout;

    /* ---------------------------------------------------------------------
       PINTU MASUK: dipanggil switchView('home') dan tombol "Muat ulang"
       --------------------------------------------------------------------- */
    async function loadHomeDashboard(force) {
        const refreshBtn = byId('homeRefreshBtn');
        try {
            if (!byId('section-home')) return;
            if (refreshBtn) refreshBtn.classList.add('opacity-50', 'pointer-events-none');
            initHomeLayout();
            if (!homeLayoutEditing) applyHomeLayout(readHomeLayout());
            renderHeader();
            renderTasksCard();
            refreshIcons();
            window.loadStockTakeHome?.(force === true);
            loadLayoutHomeCard(force === true);
            await Promise.all([
                loadSalesCard(force === true),
                loadUptCard(force === true)
            ]);
        } catch (err) {
            console.error('[Beranda] Gagal memuat:', err);
        } finally {
            if (refreshBtn) refreshBtn.classList.remove('opacity-50', 'pointer-events-none');
        }
    }

    /* ---------------------------------------------------------------------
       NAVIGASI BAWAH (HP)
       Tampil hanya di layar < 768px (diatur css/style.css lewat class
       `has-bottom-nav` di <body>). Disembunyikan untuk guest dan untuk
       halaman AI SOP (kolom chat butuh tinggi penuh).
       --------------------------------------------------------------------- */
    function updateBottomNav(view) {
        try {
            const nav = byId('bottomNav');
            if (!nav) return;
            const role = getRole();
            const loggedIn = sessionStorage.getItem('portalLoggedIn') === 'true';
            const show = loggedIn && role !== 'guest' && view !== 'ai-sop';
            document.body.classList.toggle('has-bottom-nav', show);

            const tasksBtn = byId('bn-monitoring');
            if (tasksBtn) tasksBtn.classList.toggle('hidden', role === 'staff' || role === 'guest');

            nav.querySelectorAll('[data-bn-view]').forEach(function (btn) {
                const active = btn.getAttribute('data-bn-view') === view;
                btn.classList.toggle('text-amber-600', active);
                btn.classList.toggle('text-slate-500', !active);
                if (active) btn.setAttribute('aria-current', 'page'); else btn.removeAttribute('aria-current');
            });
        } catch (err) {
            console.error('[Navigasi bawah] Gagal diperbarui:', err);
        }
    }

    /* ---------------------------------------------------------------------
       EKSPOR KE WINDOW (hanya yang dipakai file lain / atribut onclick)
       --------------------------------------------------------------------- */
    window.loadHomeDashboard = loadHomeDashboard;
    window.renderHomeTasksCard = renderHomeTasksCardFromPolling;
    window.updateBottomNav = updateBottomNav;
})();
