/* File Manager: link folder Drive bisa dijelajahi di portal, nama folder ikut Drive.
 * Dimuat setelah app.js. Selama FM_URL kosong / backend gagal, perilaku lama tetap berjalan. */
(function () {
    const FM_URL = 'https://script.google.com/macros/s/AKfycbwmXVDCCpDiKXzfoQRBugX0jA5GvyznahAuk4qmPDNaLuhX0s5lv7ts6y9ToOhd2BpgyA/exec'; // isi URL Web App (/exec) dari backend/file-manager-backend.gs
    if (!FM_URL) return;

    let stack = [];   // folder Drive yang sedang dibuka: {id, name}
    let permintaan = 0;
    const grid = () => document.getElementById('portalGrid');
    const cari = () => document.getElementById('searchInput').value.trim();
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const idFolder = link => (String(link || '').match(/(?:\/folders\/|\/(?:open|folderview)\?(?:[^#]*&)?id=)([\w-]{10,})/) || [])[1];

    async function api(data) {
        const res = await fetch(FM_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ ...data, token: sessionStorage.getItem('portalToken') })
        });
        const hasil = await res.json();
        if (!hasil.ok) throw new Error(hasil.error);
        return hasil;
    }

    function kartu(nama, ikon, ket, atribut) {
        const list = currentViewLayout === 'list';
        return `<div ${atribut} class="group bg-white ${list ? 'p-4 rounded-2xl' : 'p-3.5 rounded-xl'} border border-slate-200/80 hover:border-amber-400/60 hover:shadow-md transition-all flex items-center gap-3 cursor-pointer">
            <div class="w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${ikon.bg}"><i data-lucide="${ikon.name}" class="w-5 h-5"></i></div>
            <div class="min-w-0 flex-1"><h3 class="text-xs font-black text-slate-800 truncate" title="${esc(nama)}">${esc(nama)}</h3>
            <p class="text-[10px] text-slate-400 font-medium truncate mt-0.5">${esc(ket)}</p></div></div>`;
    }
    const kartuFolder = (id, nama) => kartu(nama, getIconByKategori('folder', nama), 'Folder Drive', `data-drive-id="${esc(id)}"`);

    // Baris spreadsheet berupa folder yang sudah dikonfirmasi backend -> kartu folder.
    const renderFilesAsli = renderFilesOnly;
    renderFilesOnly = function (files, container) {
        files.filter(f => f._driveId).forEach(f => container.insertAdjacentHTML('beforeend', kartuFolder(f._driveId, f.Nama)));
        renderFilesAsli(files.filter(f => !f._driveId), container);
    };

    const filterAsli = filterAndRender;
    filterAndRender = async function () {
        stack = [];
        filterAsli();
        const ids = [...new Set(accessibleFiles.map(f => idFolder(f.Link)).filter(Boolean))];
        if (!ids.length) return;
        try {
            const { names } = await api({ action: 'names', ids });
            accessibleFiles.forEach(f => {
                const id = idFolder(f.Link);
                if (names[id]) { f._driveId = id; f.Nama = names[id]; }
            });
            renderPortal();
        } catch (e) { console.error('Folder Drive:', e); }
    };

    const crumbAsli = renderBreadcrumbs;
    renderBreadcrumbs = function () {
        crumbAsli();
        if (cari()) return;
        const el = document.getElementById('breadcrumbs');
        stack.forEach((f, i) => el.insertAdjacentHTML('beforeend',
            ` <span class="text-slate-300">›</span> <span class="cursor-pointer text-slate-500 font-semibold" data-level="${i}">${esc(f.name)}</span>`));
    };

    async function tampilDrive() {
        const folder = stack[stack.length - 1];
        const no = ++permintaan;
        const kosong = document.getElementById('noResults');
        kosong.classList.add('hidden');
        renderBreadcrumbs();
        lucide.createIcons();
        grid().innerHTML = '<p class="text-xs text-slate-400 col-span-full">Memuat isi folder…</p>';
        try {
            const isi = await api({ action: 'list', id: folder.id });
            if (no !== permintaan || stack[stack.length - 1] !== folder || cari()) return;
            grid().innerHTML = isi.folders.map(f => kartuFolder(f.id, f.name)).join('') +
                isi.files.map(f => kartu(f.name, getIconByKategori('', f.name), 'Dokumen', `data-url="${esc(f.url)}"`)).join('');
            if (!isi.folders.length && !isi.files.length) kosong.classList.remove('hidden');
            lucide.createIcons();
        } catch (e) {
            if (no === permintaan) grid().innerHTML = `<p class="text-xs text-rose-600 col-span-full">${esc(e.message)}</p>`;
        }
    }

    const renderAsli = renderPortal;
    renderPortal = function () {
        permintaan++;
        renderAsli();
        if (stack.length && !cari()) tampilDrive();
    };
    // Listener pencarian di app.js masih memegang fungsi lama: render ulang sesudahnya.
    document.getElementById('searchInput').addEventListener('input', () => renderPortal());

    const lompatAsli = jumpToBreadcrumb;
    jumpToBreadcrumb = function (i) { stack = []; lompatAsli(i); };

    grid().addEventListener('click', e => {
        const el = e.target.closest('[data-drive-id], [data-url]');
        if (!el) return;
        if (el.dataset.url) { window.open(el.dataset.url, '_blank', 'noopener'); return; }
        stack.push({ id: el.dataset.driveId, name: el.querySelector('h3').textContent });
        document.getElementById('searchInput').value = '';
        history.pushState({ drive: stack.length }, '');
        renderPortal();
    });
    document.getElementById('breadcrumbs').addEventListener('click', e => {
        const el = e.target.closest('[data-level]');
        if (!el) return;
        stack = stack.slice(0, Number(el.dataset.level) + 1);
        renderPortal();
    });
    // Tombol Back: mundur satu folder Drive dulu (capture = jalan sebelum listener app.js).
    window.addEventListener('popstate', e => {
        if (!stack.length) return;
        e.stopImmediatePropagation();
        stack.pop();
        renderPortal();
    }, true);
})();
