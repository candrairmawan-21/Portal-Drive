// Superior Visit: temuan kunjungan superior per toko. Data di backend/superior-visit-backend.gs.
const SV_API_URL = 'https://script.google.com/macros/s/AKfycbxTyamxObRY2uhw8LHf3ncmwCRH-VjgblMfrGIB2bEx9nfsr_he1rZoS5gSsW6kg8XNZA/exec'; // isi URL Web App (/exec)

(function () {
    const $ = id => document.getElementById(id);
    const esc = v => String(v ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const session = k => sessionStorage.getItem(k) || '';
    const isAdmin = () => session('portalRole').toLowerCase() === 'admin';
    const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
    const fmt = d => d ? new Date(d + 'T00:00:00Z').toLocaleDateString('id-ID', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' }) : '';
    const input = 'px-3 py-2 border border-slate-200 rounded-xl text-xs font-semibold bg-white focus:outline-none focus:border-slate-900';
    let stores = [], store = null, rows = [], status = 'open', pending = null, busy = false;

    function info(text, bad) {
        $('svInfo').textContent = text || '';
        $('svInfo').className = 'text-xs font-semibold mb-3 ' + (bad ? 'text-rose-600' : 'text-slate-500');
    }

    async function api(data) {
        const res = await fetch(SV_API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ ...data, token: session('portalToken'), user: session('portalUser'), role: session('portalRole') })
        });
        const out = await res.json();
        if (!out.ok) throw new Error(out.error);
        return out;
    }

    const MAX_ITEMS = 50;
    const itemRows = () => [...$('svItems').children];

    // Nomor urut, label tombol simpan, dan batas maksimum mengikuti jumlah baris.
    function renumber() {
        const list = itemRows();
        list.forEach((li, i) => {
            li.querySelector('b').textContent = i + 1;
            li.querySelector('[data-new="finding"]').setAttribute('aria-label', 'Temuan ' + (i + 1));
        });
        const filled = list.filter(li => li.querySelector('[data-new="finding"]').value.trim()).length;
        $('svAdd').textContent = filled ? `Simpan ${filled} temuan` : 'Simpan temuan';
        $('svMore').disabled = list.length >= MAX_ITEMS;
    }

    function addRow(text = '', after = null) {
        if (itemRows().length >= MAX_ITEMS) return null;
        const li = document.createElement('li');
        li.className = 'flex flex-wrap sm:flex-nowrap items-center gap-2';
        li.innerHTML = `<b class="w-6 shrink-0 text-right text-xs font-black text-slate-500"></b>
            <input data-new="finding" maxlength="500" placeholder="Apa yang perlu diperbaiki?" class="${input} flex-1 min-w-0">
            <input data-new="pic" maxlength="60" placeholder="PIC" aria-label="PIC" class="${input} w-full sm:w-44">
            <button type="button" data-remove class="shrink-0 px-2 py-2 text-[11px] font-bold text-slate-500 underline hover:text-rose-700">Hapus</button>`;
        li.querySelector('[data-new="finding"]').value = text;
        $('svItems').insertBefore(li, after ? after.nextSibling : null);
        renumber();
        return li;
    }

    function resetItems() { $('svItems').innerHTML = ''; addRow(); }

    function onKey(e) {
        if (e.key !== 'Enter' || !e.target.matches('[data-new]')) return;
        e.preventDefault(); // Enter = baris baru, bukan langsung simpan
        const li = e.target.closest('li');
        const next = li.nextElementSibling || addRow('', li);
        next?.querySelector('[data-new="finding"]').focus();
    }

    // Tempel banyak baris sekaligus (mis. dari catatan WhatsApp) -> otomatis jadi beberapa temuan.
    function onPaste(e) {
        if (!e.target.matches('[data-new="finding"]')) return;
        const lines = (e.clipboardData?.getData('text') || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
        if (lines.length < 2) return;
        e.preventDefault();
        let li = e.target.closest('li'), skipped = 0;
        if (e.target.value.trim()) li = addRow('', li);
        lines.forEach((line, i) => {
            if (i && li) li = addRow('', li);
            if (li) li.querySelector('[data-new="finding"]').value = line.slice(0, 500);
            else skipped++;
        });
        renumber();
        if (skipped) info(`Maksimum ${MAX_ITEMS} temuan sekali simpan; ${skipped} baris tidak ditempel.`, true);
    }

    async function open() {
        if (!SV_API_URL) return info('Backend belum dihubungkan: isi SV_API_URL di js/superior-visit.js.', true);
        if (stores.length) return;
        info('Memuat daftar toko...');
        try {
            const akses = await window.tokoAkun();
            stores = akses.stores.sort((a, b) => String(a.name).localeCompare(String(b.name)));
            $('svStore').innerHTML = '<option value="">— Pilih toko —</option>' +
                stores.map((s, i) => `<option value="${i}">${esc(s.name)}${s.full ? ' — ' + esc(s.full) : ''}</option>`).join('');
            info(stores.length ? 'Pilih toko untuk melihat temuan.' : akses.note);
            if (stores.length === 1) { $('svStore').value = '0'; pick(); }
        } catch (e) { info('Gagal memuat daftar toko: ' + e.message, true); }
    }

    async function pick() {
        const chosen = stores[$('svStore').value] || null;
        store = chosen; rows = []; pending = null;
        $('svContent').classList.toggle('hidden', !chosen);
        $('svForm').reset();
        resetItems();
        $('svDate').value = $('svDate').max = today();
        if (!chosen) return info('Pilih toko untuk melihat temuan.');
        $('svList').innerHTML = ''; $('svCount').textContent = '';
        await refresh();
    }

    async function refresh() {
        const chosen = store;
        if (!chosen) return;
        info('Memuat temuan...');
        try {
            const out = await api({ action: 'list', store: chosen.code || chosen.name });
            if (chosen !== store) return; // sudah pindah toko
            rows = out.rows; info(''); render();
        } catch (e) { if (chosen === store) info('Gagal memuat: ' + e.message, true); }
    }

    function card(r) {
        const lock = r.date_solved && !isAdmin() ? ' disabled' : '';
        const days = Math.round((Date.parse(r.date_solved || today()) - Date.parse(r.visit_date)) / 86400000);
        return `<li class="border border-slate-200 rounded-2xl p-4" data-id="${esc(r.id)}">
            <div class="flex items-start justify-between gap-3">
                ${isAdmin() ? `<textarea data-f="finding" rows="2" maxlength="500" aria-label="Temuan" class="${input} flex-1">${esc(r.finding)}</textarea>`
                : `<p class="text-sm font-bold text-slate-800 whitespace-pre-wrap break-words flex-1">${esc(r.finding)}</p>`}
                <span class="shrink-0 px-2.5 py-1 rounded-full text-[10px] font-bold ${r.date_solved ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">${r.date_solved ? 'Solved ' + days + ' hari' : 'Open ' + days + ' hari'}</span>
            </div>
            <div class="flex flex-wrap items-end gap-2 mt-3">
                <label class="text-[10px] font-bold text-slate-500">PIC<input data-f="pic" maxlength="60" value="${esc(r.pic)}"${lock} class="${input} block mt-1 w-40"></label>
                <label class="text-[10px] font-bold text-slate-500">Date solved<input data-f="dateSolved" type="date" min="${esc(r.visit_date)}" max="${today()}" value="${esc(r.date_solved)}"${lock} class="${input} block mt-1"></label>
                ${lock ? '' : '<button type="button" data-save class="px-4 py-2 bg-slate-900 hover:bg-slate-700 text-white text-xs font-bold rounded-xl disabled:opacity-50">Simpan</button>'}
            </div>
        </li>`;
    }

    function render() {
        const openN = rows.filter(r => !r.date_solved).length;
        $('svCount').textContent = `${openN} open · ${rows.length - openN} solved · ${new Set(rows.map(r => r.visit_date)).size} kali visit`;
        const list = rows.filter(r => status === 'all' || (status === 'open') === !r.date_solved);
        const groups = {};
        list.forEach(r => (groups[r.visit_date] = groups[r.visit_date] || []).push(r));
        $('svList').innerHTML = Object.keys(groups).sort().reverse().map(d =>
            `<h4 class="text-xs font-black text-slate-800 mt-5 mb-2">Visit ${esc(fmt(d))}</h4><ul class="space-y-2">${groups[d].map(card).join('')}</ul>`).join('')
            || `<p class="text-xs font-semibold text-slate-400 py-6 text-center">${rows.length ? 'Tidak ada temuan pada filter ini.' : 'Belum ada temuan untuk toko ini.'}</p>`;
    }

    async function add(e) {
        e.preventDefault();
        if (busy || !store) return;
        const chosen = store;
        const entries = itemRows().map(li => ({ finding: li.querySelector('[data-new="finding"]').value.trim(), pic: li.querySelector('[data-new="pic"]').value.trim() }));
        if (entries.some(x => !x.finding && x.pic)) return info('Ada baris berisi PIC tetapi temuannya kosong.', true);
        const items = entries.filter(x => x.finding);
        if (!items.length) return info('Isi minimal satu temuan.', true);
        const key = JSON.stringify([$('svDate').value, items]);
        // id dipertahankan bila kirim ulang setelah gagal, supaya tidak tersimpan dobel
        if (!pending || pending.key !== key) pending = { key, items: items.map(x => ({ id: crypto.randomUUID(), ...x })) };
        busy = true; $('svAdd').disabled = true; info('Menyimpan...');
        try {
            const out = await api({ action: 'add', store: chosen.code || chosen.name, storeName: chosen.name, visitDate: $('svDate').value, items: pending.items });
            pending = null;
            if (chosen !== store) return;
            rows = out.rows; resetItems(); status = 'open'; $('svStatus').value = 'open';
            render(); info(`${items.length} temuan tersimpan.`);
        } catch (err) { info('Gagal menyimpan: ' + err.message, true); }
        finally { busy = false; $('svAdd').disabled = false; }
    }

    async function save(button) {
        const li = button.closest('[data-id]'), chosen = store;
        const val = f => li.querySelector(`[data-f="${f}"]`)?.value;
        button.disabled = true; info('Menyimpan...');
        try {
            const out = await api({ action: 'update', id: li.dataset.id, pic: val('pic'), dateSolved: val('dateSolved'), finding: val('finding') });
            if (chosen !== store) return;
            rows = out.rows; render(); info('Tersimpan.');
        } catch (e) { button.disabled = false; info('Gagal menyimpan: ' + e.message, true); }
    }

    $('svStore').addEventListener('change', pick);
    $('svStatus').addEventListener('change', e => { status = e.target.value; render(); });
    $('svRefresh').addEventListener('click', refresh);
    $('svForm').addEventListener('submit', add);
    $('svMore').addEventListener('click', () => addRow()?.querySelector('[data-new="finding"]').focus());
    $('svItems').addEventListener('keydown', onKey);
    $('svItems').addEventListener('paste', onPaste);
    $('svItems').addEventListener('input', renumber);
    $('svItems').addEventListener('click', e => {
        if (!e.target.closest('[data-remove]')) return;
        e.target.closest('li').remove();
        if (!itemRows().length) addRow(); else renumber();
    });
    $('svList').addEventListener('click', e => { const b = e.target.closest('[data-save]'); if (b) save(b); });
    window.loadSuperiorVisit = open;
})();
