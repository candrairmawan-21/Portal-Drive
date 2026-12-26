// Weekly Audit Control Center. Data dari audit.gs (lewat AUTH_WEB_APP_URL).
(function () {
    const $ = id => document.getElementById(id);
    const SEK = ['Cash', 'Stock', 'Ops', 'Compliance', 'Dokumen'];
    const esc = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    let D = null, sibuk = false, pilih = '';

    const senin = ms => { const d = new Date(ms); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d; };
    const tgl = d => d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
    const jam = ms => `${tgl(new Date(ms))} ${new Date(ms).toTimeString().slice(0, 5)}`;
    const persen = sc => { const [a, b] = String(sc).split('/').map(Number); return b ? a / b * 100 : null; };
    const warna = p => p >= 100 ? 'au-g' : p >= 50 ? 'au-y' : 'au-r';
    const rata = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
    const fmt = n => n === null ? '–' : n.toFixed(1) + '%';

    function mingguan() {
        const awal = Number($('auWeek').value), akhir = awal + 7 * 864e5;
        return Object.entries(D.toko).map(([jc, t]) => {
            const sek = SEK.map((_, k) => D.data.filter(x => x.s === jc && x.k === k && x.t >= awal && x.t < akhir).sort((a, b) => b.t - a.t)[0]);
            const n = sek.filter(Boolean).length;
            return { jc, ...t, sek, n, skor: rata(sek.filter(Boolean).map(x => persen(x.sc)).filter(x => x !== null)), status: n === 5 ? 'complete' : n ? 'partial' : 'missing' };
        });
    }

    function gambar() {
        if (!D) return;
        const f = mingguan().filter(r => ['bm', 'abm'].every(k => !$('au_' + k).value || r[k] === $('au_' + k).value) && (!$('auStatus').value || r.status === $('auStatus').value))
            .sort((a, b) => a.n - b.n || a.code.localeCompare(b.code));
        const kirim = f.reduce((s, r) => s + r.n, 0);
        $('auKpi').innerHTML = [['Kepatuhan submit', fmt(f.length ? kirim / (f.length * 5) * 100 : null), `${kirim} dari ${f.length * 5} section`],
            ['Rata-rata skor', fmt(rata(f.map(r => r.skor).filter(x => x !== null))), 'dari section terkirim'],
            ['Toko lengkap', f.filter(r => r.status === 'complete').length, `dari ${f.length} toko`],
            ['Belum mengisi', f.filter(r => r.status === 'missing').length, 'toko tanpa submission']]
            .map(([a, b, c]) => `<div class="au-card au-kpi"><span>${a}</span><b>${b}</b><small>${c}</small></div>`).join('');
        const baris = isi => f.map(r => `<tr data-jc="${r.jc}" class="${r.jc === pilih ? 'au-on' : ''}"><td><b>${esc(r.code)}</b></td>${isi(r)}</tr>`).join('');
        $('auScore').innerHTML = `<tr><th>Toko</th><th>ABM</th><th>Section</th><th>Skor</th></tr>` +
            baris(r => `<td>${esc(r.abm.split(' ')[0])}</td><td><i class="${warna(r.n * 20)}">${r.n}/5</i></td><td>${fmt(r.skor)}</td>`);
        $('auSec').innerHTML = `<tr><th>Toko</th>${SEK.map(s => `<th>${s}</th>`).join('')}</tr>` +
            baris(r => r.sek.map(x => `<td><i class="${x ? 'au-g' : 'au-r'}">${x ? tgl(new Date(x.t)) : '✕'}</i></td>`).join(''));
        const abm = {};
        f.forEach(r => { (abm[r.abm] = abm[r.abm] || []).push(r.n / 5 * 100); });
        $('auAbm').innerHTML = Object.entries(abm).map(([n, a]) => [n, rata(a), a.length]).sort((a, b) => a[1] - b[1])
            .map(([n, p, j]) => `<div class="au-bar"><span>${esc(n)} (${j})</span><div><u class="${warna(p)}" style="width:${p}%"></u></div><b>${Math.round(p)}%</b></div>`).join('');
        const r = f.find(x => x.jc === pilih);
        $('auDetail').hidden = !r;
        if (r) $('auDetail').innerHTML = `<h3>Detail ${esc(r.code)}</h3><table>${r.sek.map((x, k) => `<tr><td>${SEK[k]}</td><td>${x ? jam(x.t) : 'Belum submit'}</td><td>${x ? esc(x.sc) : '–'}</td><td>${x ? esc(x.by.split('@')[0]) : ''}</td></tr>`).join('')}</table>`;
    }

    async function muat() {
        const token = sessionStorage.getItem('portalToken');
        if (sibuk || !token) return;
        sibuk = true; $('auInfo').textContent = 'Memuat data...';
        try {
            const h = await panggilAuth({ action: 'audit', token });
            if (!h.ok) throw new Error(h.error || 'Gagal memuat.');
            D = h;
            ['bm', 'abm'].forEach(k => {
                const v = $('au_' + k).value;
                $('au_' + k).innerHTML = `<option value="">Semua ${k.toUpperCase()}</option>` + [...new Set(Object.values(D.toko).map(t => t[k]))].sort().map(n => `<option>${esc(n)}</option>`).join('');
                $('au_' + k).value = v;
            });
            $('auInfo').textContent = Object.keys(D.toko).length ? 'Diperbarui ' + jam(Date.now()) : 'Belum ada toko yang terhubung ke akun ini.';
            gambar();
        } catch (e) { $('auInfo').textContent = e.message; }
        sibuk = false;
    }
    window.muatAudit = () => { if (!D) muat(); };

    $('auWeek').innerHTML = [0, 1, 2, 3, 4, 5, 6, 7].map(i => {
        const a = senin(Date.now()); a.setDate(a.getDate() - i * 7);
        const b = new Date(a); b.setDate(b.getDate() + 6);
        return `<option value="${a.getTime()}">${tgl(a)} – ${tgl(b)}</option>`;
    }).join('');
    ['auWeek', 'au_bm', 'au_abm', 'auStatus'].forEach(i => $(i).addEventListener('change', gambar));
    $('auRefresh').addEventListener('click', muat);
    $('auOpen').addEventListener('click', () => { if (D) window.open(D.sheet, '_blank', 'noopener'); });
    $('section-audit').addEventListener('click', e => { const t = e.target.closest('tr[data-jc]'); if (t) { pilih = t.dataset.jc; gambar(); } });
    if (sessionStorage.getItem('lastActiveView') === 'audit') muat();
})();
