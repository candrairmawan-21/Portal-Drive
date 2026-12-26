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

    function mingguan(awal = Number($('auWeek').value)) {
        const akhir = awal + 7 * 864e5;
        return Object.entries(D.toko).map(([jc, t]) => {
            const sek = SEK.map((_, k) => D.data.filter(x => x.s === jc && x.k === k && x.t >= awal && x.t < akhir).sort((a, b) => b.t - a.t)[0]);
            const n = sek.filter(Boolean).length;
            return { jc, ...t, sek, n, skor: rata(sek.filter(Boolean).map(x => persen(x.sc)).filter(x => x !== null)), status: n === 5 ? 'complete' : n ? 'partial' : 'missing' };
        });
    }

    const fn = x => x.filter(v => v !== null);
    const temuan = x => { const [a, b] = String(x.sc).split('/').map(Number); return b ? b - a : 0; };
    const STATUS = { complete: ['Lengkap', 'au-g'], partial: ['Sebagian', 'au-y'], missing: ['Belum', 'au-r'] };
    const label = (p) => p >= 90 ? ['Konsisten', 'au-g'] : p >= 80 ? ['Pantau', 'au-y'] : ['Perlu tindakan', 'au-r'];
    const level = p => p === null ? '' : label(p)[1];
    const saring = r => [['au_bm', 'bm'], ['au_abm', 'abm'], ['auStore', 'code'], ['auStatus', 'status']].every(([id, k]) => !$(id).value || r[k] === $(id).value);
    const patuh = f => f.length ? f.reduce((s, r) => s + r.n, 0) / (f.length * 5) * 100 : null;

    function gambar() {
        if (!D) return;
        const f = mingguan().filter(saring).sort((a, b) => a.n - b.n || a.code.localeCompare(b.code));
        const lalu = mingguan(Number($('auWeek').value) - 7 * 864e5).filter(r => f.some(x => x.jc === r.jc));
        const semua = f.flatMap(r => r.sek.filter(Boolean));
        const beda = f.length ? patuh(f) - patuh(lalu) : 0;
        const hitung = s => f.filter(r => r.status === s).length;
        $('auKpi').innerHTML = [
            ['Kepatuhan submit', fmt(patuh(f)), $('auWeek').selectedIndex === 7 ? 'Tidak ada data pembanding' : `${beda >= 0 ? 'Naik' : 'Turun'} ${Math.abs(beda).toFixed(1)}% dari minggu sebelumnya`],
            ['Rata-rata skor', fmt(rata(fn(f.map(r => r.skor)))), 'Dari section yang terkirim'],
            ['Toko lengkap', `${hitung('complete')} / ${f.length}`, `${f.length - hitung('complete')} toko belum lengkap`],
            ['Poin temuan', semua.reduce((s, x) => s + temuan(x), 0), 'Poin skor yang tidak terpenuhi']]
            .map(([a, b, c]) => `<div class="au-card au-kpi"><span>${a}</span><b>${b}</b><small>${c}</small></div>`).join('');

        const nama = ['Cash Management', 'Stock Management', 'Store Operations', 'Compliance', 'Documentation'];
        $('auPerf').innerHTML = nama.map((n, k) => {
            const p = rata(fn(semua.filter(x => x.k === k).map(x => persen(x.sc))));
            return `<div class="au-bar"><span>${n}</span><div><u class="${level(p)}" style="width:${p || 0}%"></u></div><b>${fmt(p)}</b></div>`;
        }).join('') + '<small>Hijau 90% ke atas, kuning 80–89%, merah di bawah 80%.</small>';

        const t = f.length || 1, c = hitung('complete') / t * 100, p = hitung('partial') / t * 100;
        $('auDonut').innerHTML = `<div class="au-donut" style="background:conic-gradient(#16a34a 0 ${c}%,#f59e0b 0 ${c + p}%,${f.length ? '#dc2626' : '#e5e7eb'} 0)"><div><b>${fmt(patuh(f))}</b><small>Terkirim</small></div></div><ul>` +
            Object.entries(STATUS).map(([k, [n, w]]) => `<li><i class="${w}">${n}</i><b>${hitung(k)} toko</b></li>`).join('') + '</ul>';

        const grup = {};
        f.forEach(r => (grup[r.abm] = grup[r.abm] || []).push(r));
        $('auAbm').innerHTML = '<tr><th>ABM</th><th class="au-x">Toko</th><th>Lengkap</th><th>Sebagian</th><th>Belum</th><th>Submit</th><th class="au-x">Performa</th></tr>' +
            Object.entries(grup).sort((a, b) => patuh(a[1]) - patuh(b[1])).map(([n, a]) => {
                const n2 = s => a.filter(r => r.status === s).length, [teks, w] = label(patuh(a));
                return `<tr><td title="${esc(n)}">${esc(n)}</td><td class="au-x">${a.length}</td><td>${n2('complete')}</td><td>${n2('partial')}</td><td>${n2('missing')}</td><td><b>${Math.round(patuh(a))}%</b></td><td class="au-x"><i class="${w}">${teks}</i></td></tr>`;
            }).join('');

        $('auStoreTbl').innerHTML = `<tr><th>Toko</th><th class="au-x">ABM</th>${SEK.map(s => `<th title="${s}">${s}</th>`).join('')}<th>Skor</th><th class="au-x">Status</th></tr>` +
            f.map(r => `<tr data-jc="${esc(r.jc)}" tabindex="0" class="${r.jc === pilih ? 'au-on' : ''}"><td><b>${esc(r.code)}</b></td><td class="au-x" title="${esc(r.abm)}">${esc(r.abm.split(' ')[0])}</td>` +
                r.sek.map(x => `<td><i class="${x ? 'au-g' : 'au-r'}" title="${x ? jam(x.t) : 'Belum submit'}">${x ? '✓' : '✕'}</i></td>`).join('') +
                `<td><b>${r.skor === null ? '–' : Math.round(r.skor) + '%'}</b></td><td class="au-x"><i class="${STATUS[r.status][1]}">${STATUS[r.status][0]}</i></td></tr>`).join('');

        const r = f.find(x => x.jc === pilih);
        $('auDetail').hidden = !r;
        if (r) $('auDetail').innerHTML = `<h3>Detail ${esc(r.code)}</h3><p>ABM ${esc(r.abm)}, BM ${esc(r.bm)}</p><div class="au-detail">` +
            r.sek.map((x, k) => `<div class="${x ? '' : 'au-r'}"><span>${nama[k]}</span><b>${x ? esc(x.sc) : 'Belum submit'}</b><small>${x ? `${jam(x.t)}<br>${esc(x.by.split('@')[0])}<br>${temuan(x)} poin temuan` : ''}</small></div>`).join('') + '</div>';
    }

    async function muat() {
        const token = sessionStorage.getItem('portalToken');
        if (sibuk || !token) return;
        sibuk = true; $('auInfo').textContent = 'Memuat data...';
        try {
            const h = await panggilAuth({ action: 'audit', token })
                .catch(() => { throw new Error('Server tidak bisa dihubungi. Cek koneksi atau deployment Apps Script.'); });
            if (!h.ok) throw new Error(h.error || 'Gagal memuat.');
            D = h;
            ['bm', 'abm'].forEach(k => {
                const v = $('au_' + k).value;
                $('au_' + k).innerHTML = `<option value="">Semua ${k.toUpperCase()}</option>` + [...new Set(Object.values(D.toko).map(t => t[k]))].sort().map(n => `<option>${esc(n)}</option>`).join('');
                $('au_' + k).value = v;
            });
            const s = $('auStore').value;
            $('auStore').innerHTML = '<option value="">Semua toko</option>' + Object.values(D.toko).map(t => t.code).sort().map(n => `<option>${esc(n)}</option>`).join('');
            $('auStore').value = s;
            $('auInfo').textContent = Object.keys(D.toko).length ? 'Diperbarui ' + jam(Date.now()) : 'Belum ada toko yang terhubung ke akun ini.';
            gambar();
        } catch (e) { $('auInfo').textContent = e.message; }
        finally { sibuk = false; }
    }
    window.muatAudit = () => { if (!D) muat(); };

    $('auWeek').innerHTML = [0, 1, 2, 3, 4, 5, 6, 7].map(i => {
        const a = senin(Date.now()); a.setDate(a.getDate() - i * 7);
        const b = new Date(a); b.setDate(b.getDate() + 6);
        return `<option value="${a.getTime()}">${tgl(a)} – ${tgl(b)}</option>`;
    }).join('');
    ['auWeek', 'auStore', 'au_bm', 'au_abm', 'auStatus'].forEach(i => $(i).addEventListener('change', gambar));
    $('auRefresh').addEventListener('click', muat);
    $('auOpen').addEventListener('click', () => { if (D) window.open(D.sheet, '_blank', 'noopener'); });
    $('section-audit').addEventListener('click', e => { const t = e.target.closest('tr[data-jc]'); if (t) { pilih = t.dataset.jc; gambar(); $('auDetail').scrollIntoView({ block: 'nearest' }); } });
    $('section-audit').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.jc) e.target.click(); });
    // Data dimuat secara lazy saat menu Weekly Audit dibuka.
})();
