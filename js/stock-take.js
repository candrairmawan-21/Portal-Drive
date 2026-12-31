// Jadwal Stock Take 2027. Semua kolom dicari lewat nama header, bukan posisi.
const STOCKTAKE_API_URL = 'https://script.google.com/macros/s/AKfycbxJAuTRCJDaNh24lHl__cgG-vZC4HC8wpnAt4CNwKBTdSJGbgkpNYsY6qW-1Q3XWxwF/exec'; // isi URL Web App (/exec) dari backend/stocktake-backend.gs

(function () {
    const SC_DAYS = 31, DMO_DAYS = 15, DAY = 86400000;
    const norm = v => String(v ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
    const esc = v => String(v ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const BULAN = { jan: 0, feb: 1, mar: 2, apr: 3, mei: 4, may: 4, jun: 5, jul: 6, agu: 7, aug: 7, sep: 8, okt: 9, oct: 9, nov: 10, des: 11, dec: 11 };

    // "2027-01-14" atau "Kam, 14-Jan-27" -> timestamp UTC (tanpa jam)
    function parseDate(v) {
        let m = String(v).match(/(\d{4})-(\d{2})-(\d{2})/);
        if (m) return Date.UTC(+m[1], m[2] - 1, +m[3]);
        m = String(v).match(/(\d{1,2})[-\s]([A-Za-z]{3})[A-Za-z]*[-\s](\d{2,4})/);
        if (!m || BULAN[m[2].toLowerCase()] === undefined) return null;
        return Date.UTC(m[3].length === 2 ? 2000 + +m[3] : +m[3], BULAN[m[2].toLowerCase()], +m[1]);
    }

    // Sheet punya tabel rekap dengan header kembar ("Store Name", "BM"):
    // ambil kolom yang PALING DEKAT dengan kolom acuan.
    function findCol(header, name, near) {
        const hits = header.map((h, i) => norm(h) === norm(name) ? i : -1).filter(i => i >= 0);
        if (!hits.length) return -1;
        // Utamakan yang berada di blok tabel yang sama (tanpa kolom kosong di antaranya).
        const sameBlock = hits.filter(i => header.slice(Math.min(i, near), Math.max(i, near) + 1).every(h => norm(h)));
        return (sameBlock.length ? sameBlock : hits).sort((a, b) => Math.abs(a - near) - Math.abs(b - near))[0];
    }

    function columns(rows, anchor, wanted, required) {
        const r = rows.findIndex(row => row.some(h => norm(h) === norm(anchor)));
        if (r < 0) throw new Error(`Header "${anchor}" tidak ditemukan.`);
        const header = rows[r], a = header.findIndex(h => norm(h) === norm(anchor)), col = {};
        wanted.forEach(n => { col[n] = findCol(header, n, a); });
        required.forEach(n => { if (col[n] < 0) throw new Error(`Header "${n}" tidak ditemukan.`); });
        return { col, body: rows.slice(r + 1) };
    }

    // Toko aktif dari tab Store Information Active: dipakai jadwal ini dan akses menu Layout Toko.
    function activeStores(stores) {
        const s = columns(stores, 'Store Code', ['Store Code', 'Store Name', 'Full Name', 'BM', 'ABM'], ['Store Name']);
        const list = [];
        // Toko aktif = TRUE di kolom status (header "Status", atau kolom tanpa judul berisi TRUE/Inactive).
        const width = Math.max(...s.body.map(r => r.length));
        const header = stores.find(r => r.some(h => norm(h) === 'store code'));
        let status = header.findIndex(h => norm(h) === 'status');
        if (status < 0) status = [...Array(width).keys()].find(c => s.body.some(r => ['true', 'inactive'].includes(norm(r[c]))));
        if (status === undefined) throw new Error('Kolom status toko aktif (TRUE/Inactive) tidak ditemukan.');
        s.body.filter(r => ['true', 'aktif', 'active'].includes(norm(r[status]))).forEach(r => {
            const item = { code: String(r[s.col['Store Code']] ?? '').trim(), name: r[s.col['Store Name']], full: r[s.col['Full Name']] || '', bm: String(r[s.col.BM] ?? '').trim(), abm: String(r[s.col.ABM] ?? '').trim() };
            if (!norm(item.name)) return;
            list.push(item);
        });
        return list;
    }

    function build(schedule, stores, today) {
        const active = activeStores(stores);
        const byCode = new Map(active.map(x => [norm(x.code), x])), byName = new Map(active.map(x => [norm(x.name), x]));
        const t = columns(schedule, '2027 ST Schedule', ['New Store Code', 'Store Name', '2027 ST Schedule', 'BM', 'ABM', 'REMARK'], ['Store Name']);
        const get = (r, n) => t.col[n] < 0 ? '' : String(r[t.col[n]] ?? '').trim();
        const list = [], missing = [];
        t.body.forEach(r => {
            const code = get(r, 'New Store Code'), name = get(r, 'Store Name');
            if (!name) return;
            const store = (code && byCode.get(norm(code))) || byName.get(norm(name));
            if (!store) { missing.push(name); return; }
            const st = parseDate(get(r, '2027 ST Schedule'));
            list.push({
                code, name: store.name, full: store.full, bm: store.bm || get(r, 'BM'), abm: store.abm || get(r, 'ABM'), remark: get(r, 'REMARK'),
                st, days: st === null ? null : Math.round((st - today) / DAY),
                sc: st === null ? null : st - SC_DAYS * DAY, dmo: st === null ? null : st - DMO_DAYS * DAY
            });
        });
        // Jadwal terdekat di atas; yang sudah lewat / tanpa tanggal di bawah.
        const key = x => x.days === null ? 1e9 : x.days < 0 ? 1e6 - x.days : x.days;
        return { list: list.sort((a, b) => key(a) - key(b)), missing };
    }

    // Cocokkan nama akun dengan nama di sheet: tiap kata akun harus mengawali kata di nama sheet (atau sebaliknya).
    function findName(names, who) {
        const words = v => norm(v).replace(/[^a-z ]/g, ' ').split(' ').filter(w => w && w !== 'abm' && w !== 'bm');
        const w = words(who);
        if (!w.length) return null;
        const all = [...new Set(names.filter(Boolean))];
        const fits = (x, y) => x.every(p => y.some(q => q.startsWith(p)));
        const exact = all.filter(n => words(n).join(' ') === w.join(' '));
        const hits = exact.length ? exact : all.filter(n => fits(w, words(n)) || fits(words(n), w));
        return hits.length === 1 ? hits[0] : null; // ambigu = tidak ditampilkan
    }

    // Admin: semua. BM: toko di bawahnya. ABM: semua toko BM-nya (toko sendiri ditandai). Akun toko: tokonya saja.
    function scope(list, user, role, fullName) {
        const u = norm(user), r = norm(role);
        const none = note => ({ list: [], note });
        if (r === 'guest') return none('Akun guest tidak memiliki akses jadwal.');
        if (r === 'admin' || u === 'admin') return { list, note: 'Semua toko' };
        const own = list.filter(x => norm(x.code) === u || norm(x.name) === u);
        if (own.length) return { list: own, note: `Toko ${own[0].name}` };
        if (r === 'bm' || (r !== 'abm' && /^bm\b|^bm[_.-]/.test(u))) {
            const bm = findName(list.map(x => x.bm), fullName || u);
            return bm ? { list: list.filter(x => x.bm === bm), note: `Area BM ${bm}` } : none('Nama akun BM ini tidak cocok dengan kolom BM di data store.');
        }
        if (r === 'abm' || u.startsWith('abm')) {
            const abm = findName(list.map(x => x.abm), fullName || u);
            if (!abm) return none('Nama akun ABM ini tidak cocok dengan kolom ABM di data store.');
            const bms = new Set(list.filter(x => x.abm === abm).map(x => x.bm));
            return { list: list.filter(x => bms.has(x.bm)).map(x => ({ ...x, mine: x.abm === abm })), note: `ABM ${abm}` };
        }
        return none('Akun ini belum terhubung ke toko, ABM, atau BM.');
    }

    // Saring daftar toko Layout Toko ([{code, name}]) menurut toko yang boleh dilihat akun.
    function filterStores(layout, allowed) {
        const key = v => norm(v).replace(/[^a-z0-9]/g, '');
        const codes = new Set(allowed.flatMap(x => [key(x.code), key(x.name)]).filter(Boolean));
        const fulls = new Set(allowed.map(x => key(x.full)).filter(Boolean));
        return layout.filter(s => codes.has(key(s.code)) || fulls.has(key(s.name)));
    }

    if (typeof module !== 'undefined') { module.exports = { build, parseDate, scope, activeStores, filterStores }; return; }

    const HOME_DAYS = 90, TTL = 5 * 60000;
    const $ = id => document.getElementById(id);
    let cache = null, at = 0, inflight = null;
    const todayWIB = () => parseDate(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' }));
    const fmt = (t, opt) => new Date(t).toLocaleDateString('id-ID', { timeZone: 'UTC', ...(opt || { day: 'numeric', month: 'short', year: 'numeric' }) });
    const session = k => sessionStorage.getItem(k) || '';

    async function myName() {
        const u = norm(session('portalUser'));
        try {
            const h = await panggilAuth({ action: 'tim', token: session('portalToken') });
            const me = h.tim.find(x => norm(x.username) === u);
            return me ? me.fullName : '';
        } catch (e) { return ''; }
    }

    function fetchData(force) {
        if (!STOCKTAKE_API_URL) return Promise.reject(new Error('Belum dikonfigurasi (STOCKTAKE_API_URL).'));
        if (!force && cache && Date.now() - at < TTL) return Promise.resolve(cache);
        return inflight || (inflight = (async () => {
            const [json, name] = await Promise.all([fetch(STOCKTAKE_API_URL, { cache: 'no-store' }).then(r => r.json()), myName()]);
            if (!json.ok) throw new Error(json.error);
            const today = todayWIB(), data = build(json.schedule, json.stores, today);
            cache = { ...scope(data.list, session('portalUser'), session('portalRole'), name), today, missing: data.missing };
            at = Date.now();
            return cache;
        })().finally(() => { inflight = null; }));
    }

    // Kartu kalender sobek: angka besar = sisa hari.
    function card(x, today) {
        const d = x.days, past = d !== null && d < 0;
        const tone = d === null || past ? 'st-off' : d <= DMO_DAYS ? 'st-red' : d <= SC_DAYS ? 'st-amber' : 'st-green';
        const rule = (label, date) => {
            if (date === null) return '';
            const on = !past && today >= date;
            return `<li class="${on ? 'on' : ''}"><span>${label}</span><b>${on ? 'DILARANG' : 'mulai ' + fmt(date, { day: 'numeric', month: 'short' })}</b></li>`;
        };
        return `<article class="st-card ${tone}${x.mine ? ' st-mine' : ''}">
            <div class="st-cal">
                <div class="st-top">${x.st === null ? 'BELUM ADA' : fmt(x.st, { month: 'long', year: 'numeric' })}</div>
                <div class="st-num">${d === null ? '–' : past ? '✓' : d}</div>
                <div class="st-sub">${d === null ? 'jadwal' : past ? 'sudah lewat' : d === 0 ? 'HARI INI' : 'hari lagi'}</div>
                <div class="st-date">${x.st === null ? '' : fmt(x.st, { weekday: 'long', day: 'numeric', month: 'short' })}</div>
            </div>
            <h5>${esc(x.name)}${x.mine ? ' <i>Toko saya</i>' : ''}${x.remark ? ' <i>' + esc(x.remark) + '</i>' : ''}</h5>
            <p title="${esc(x.full)}">${esc(x.full)}</p>
            <p>ABM: ${esc(x.abm || '–')}</p>
            <ul>${rule('SC', x.sc)}${rule('DMO', x.dmo)}</ul>
        </article>`;
    }
    const grid = (list, today) => `<div class="st-grid">${list.map(x => card(x, today)).join('')}</div>`;

    function render() {
        if (!cache) return;
        const q = norm($('stSearch').value);
        const rows = cache.list.filter(x => !q || norm([x.name, x.full, x.bm, x.abm, x.code].join(' ')).includes(q));
        const groups = new Map();
        rows.forEach(x => { if (!groups.has(x.bm)) groups.set(x.bm, []); groups.get(x.bm).push(x); });
        $('stBody').innerHTML = [...groups].sort((a, b) => a[0].localeCompare(b[0]))
            .map(([bm, l]) => `<h4 class="st-bm">BM ${esc(bm || '–')} <span>${l.length} toko</span></h4>${grid(l, cache.today)}`).join('')
            || '<p class="text-xs text-slate-400 py-6 text-center">Tidak ada data.</p>';
    }

    async function load(force) {
        $('stInfo').textContent = 'Memuat jadwal...';
        try {
            const d = await fetchData(force);
            $('stInfo').textContent = d.list.length ? `${d.note} · ${d.list.length} toko` : d.note;
            render();
        } catch (e) {
            $('stInfo').textContent = 'Gagal memuat: ' + e.message;
        }
    }

    async function loadHome(force) {
        const box = $('home-st-body');
        if (!box) return;
        $('home-card-st').hidden = norm(session('portalRole')) === 'guest';
        try {
            const d = await fetchData(force);
            const soon = d.list.filter(x => x.days !== null && x.days >= 0 && x.days <= HOME_DAYS).sort((a, b) => a.days - b.days);
            const next = d.list.find(x => x.days !== null && x.days >= 0);
            box.innerHTML = soon.length ? grid(soon, d.today)
                : `<p class="text-sm font-semibold text-slate-400">${!d.list.length ? esc(d.note) : `Tidak ada stock take dalam ${HOME_DAYS} hari.` + (next ? ` Berikutnya ${esc(next.name)}, ${fmt(next.st)} (${next.days} hari lagi).` : '')}</p>`;
        } catch (e) {
            box.innerHTML = `<p class="text-sm font-semibold text-rose-600">Gagal memuat: ${esc(e.message)}</p>`;
        }
    }

    // Toko aktif yang boleh dilihat akun ini. Admin: semua. Lainnya: aturan scope().
    window.tokoAkun = async function () {
        const user = session('portalUser'), role = norm(session('portalRole'));
        const admin = role === 'admin' || norm(user) === 'admin';
        const [json, name] = await Promise.all([fetch(STOCKTAKE_API_URL, { cache: 'no-store' }).then(r => r.json()), admin ? '' : myName()]);
        if (!json.ok) throw new Error(json.error || 'Data akses toko gagal dimuat.');
        const a = scope(activeStores(json.stores), user, role, name);
        return { stores: a.list, note: a.note };
    };

    // Saring daftar Layout Toko. Admin tidak bergantung pada data Stock Take.
    window.aksesToko = async function (layout) {
        if (norm(session('portalRole')) === 'admin' || norm(session('portalUser')) === 'admin') return { stores: layout, note: 'Semua toko' };
        const a = await window.tokoAkun();
        const stores = filterStores(layout, a.stores);
        return { stores, note: a.stores.length && !stores.length ? 'Toko akun ini belum ada di daftar Layout Toko.' : a.note };
    };

    window.loadStockTake = () => load(false);
    window.loadStockTakeHome = loadHome;
    $('stSearch').addEventListener('input', render);
    $('stRefresh').addEventListener('click', () => load(true));
})();
