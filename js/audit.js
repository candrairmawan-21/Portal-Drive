// Weekly Audit Control Center. Data dari audit.gs (lewat AUTH_WEB_APP_URL).
(function () {
    const $ = id => document.getElementById(id);
    const SEK = ['Cash Management', 'Stock Management', 'Store Operations', 'Compliance', 'Documentation'];
    const esc = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    let D = null, sibuk = false, pilih = '';

    const senin = ms => { const d = new Date(ms); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d; };
    const tgl = d => d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
    const jam = ms => `${tgl(new Date(ms))} ${new Date(ms).toTimeString().slice(0, 5)}`;
    const persen = sc => { const [a, b] = String(sc).split('/').map(Number); return b ? a / b * 100 : null; };
    const warna = p => p >= 100 ? 'au-g' : p >= 50 ? 'au-y' : 'au-r';
    const rata = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
    const fmt = n => n === null ? '–' : n.toFixed(1) + '%';

    const NAMA = ['Cash Management', 'Stock Management', 'Store Operations', 'Compliance', 'Documentation'];
    const fn = x => x.filter(v => v !== null);
    const temuan = x => { const [a, b] = String(x.sc).split('/').map(Number); return b ? b - a : 0; };
    const STATUS = { complete: ['Lengkap', 'au-g'], partial: ['Sebagian', 'au-y'], missing: ['Belum', 'au-r'] };
    const label = p => p >= 90 ? ['Konsisten', 'au-g'] : p >= 80 ? ['Pantau', 'au-y'] : ['Perlu tindakan', 'au-r'];
    const patuh = f => f.length ? f.reduce((s, r) => s + r.isi, 0) / f.reduce((s, r) => s + r.target, 0) * 100 : null;
    const saring = r => [['au_bm', 'bm'], ['au_abm', 'abm'], ['auStore', 'code'], ['auStatus', 'status']].every(([id, k]) => !$(id).value || r[k] === $(id).value);
    const urut = { auAbm: { k: 'p', naik: true }, auStoreTbl: { k: 'isi', naik: true } };
    let P = [];

    // Minggu masuk ke bulan tempat hari Seninnya berada.
    function isiPeriode() {
        const bulanan = $('auMode').value === 'bulan', kini = new Date();
        P = Array.from({ length: bulanan ? 5 : 8 }, (_, i) => {
            let m;
            if (bulanan) {
                const a = new Date(kini.getFullYear(), kini.getMonth() - i, 1), d = senin(a);
                if (d < a) d.setDate(d.getDate() + 7);
                m = [];
                for (; d.getMonth() === a.getMonth() && d <= kini; d.setDate(d.getDate() + 7)) m.push(d.getTime());
                return { m, teks: a.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' }) };
            }
            const a = senin(kini); a.setDate(a.getDate() - i * 7);
            const b = new Date(a); b.setDate(b.getDate() + 6);
            return { m: [a.getTime()], teks: `${tgl(a)} – ${tgl(b)}` };
        }).filter(p => p.m.length);
        $('auWeek').innerHTML = P.map((p, i) => `<option value="${i}">${p.teks}</option>`).join('');
        $('auWeekLabel').textContent = bulanan ? 'Bulan' : 'Minggu';
    }

    function ringkas(p) {
        const per = {};
        D.data.forEach(x => {
            const w = senin(x.t).getTime();
            if (p.m.includes(w)) (per[x.s] = per[x.s] || []).push({ ...x, w });
        });
        return Object.entries(D.toko).map(([jc, t]) => {
            // Satu submission terbaru per section per minggu.
            const u = {};
            (per[jc] || []).sort((a, b) => a.t - b.t).forEach(x => { u[x.k + '|' + x.w] = x; });
            const sub = Object.values(u), sek = NAMA.map((_, k) => sub.filter(x => x.k === k));
            const isi = sub.length, target = 5 * p.m.length;
            return { jc, ...t, sek, sub, isi, target, skor: rata(fn(sub.map(x => persen(x.sc)))), status: isi >= target ? 'complete' : isi ? 'partial' : 'missing' };
        });
    }

    function tabel(id, kolom, baris, attr) {
        const s = urut[id], kol = kolom.find(c => c.k === s.k) || kolom[0];
        baris.sort((a, b) => {
            const x = kol.v(a), y = kol.v(b);
            return (typeof x === 'string' ? x.localeCompare(y) : x - y) * (s.naik ? 1 : -1);
        });
        $(id).innerHTML = `<thead><tr><th class="au-no">No</th>${kolom.map(c => `<th class="${c.c || ''}" aria-sort="${c.k !== s.k ? 'none' : s.naik ? 'ascending' : 'descending'}"><button data-t="${id}" data-k="${c.k}">${c.j}${c.k === s.k ? (s.naik ? ' ▲' : ' ▼') : ''}</button></th>`).join('')}</tr></thead><tbody>` +
            baris.map((r, i) => `<tr ${attr ? attr(r) : ''}><td class="au-no">${i + 1}</td>${kolom.map(c => `<td class="${c.c || ''}">${c.h ? c.h(r) : esc(c.v(r))}</td>`).join('')}</tr>`).join('') + '</tbody>';
    }

    function gambar() {
        if (!D) return;
        const i = Number($('auWeek').value), p = P[i], bulanan = $('auMode').value === 'bulan';
        const f = ringkas(p).filter(saring), semua = f.flatMap(r => r.sub);
        const lalu = P[i + 1] ? ringkas(P[i + 1]).filter(r => f.some(x => x.jc === r.jc)) : null;
        const beda = lalu && f.length ? patuh(f) - patuh(lalu) : null;
        const hitung = s => f.filter(r => r.status === s).length;
        $('auKpi').innerHTML = [
            ['Kepatuhan submit', fmt(patuh(f)), beda === null ? 'Tidak ada data pembanding' : `${beda >= 0 ? 'Naik' : 'Turun'} ${Math.abs(beda).toFixed(1)}% dari periode sebelumnya`],
            ['Rata-rata skor', fmt(rata(fn(f.map(r => r.skor)))), 'Dari section yang terkirim'],
            ['Toko lengkap', `${hitung('complete')} / ${f.length}`, `${f.length - hitung('complete')} toko belum lengkap`],
            ['Poin temuan', semua.reduce((s, x) => s + temuan(x), 0), 'Poin skor yang tidak terpenuhi']]
            .map(([a, b, c]) => `<div><span>${a}</span><b>${b}</b><small>${c}</small></div>`).join('');

        $('auPerf').innerHTML = NAMA.map((n, k) => {
            const v = rata(fn(semua.filter(x => x.k === k).map(x => persen(x.sc))));
            return `<div class="au-bar"><span>${n}</span><div><u class="${v === null ? '' : label(v)[1]}" style="width:${v || 0}%"></u></div><b>${fmt(v)}</b></div>`;
        }).join('');
        const t = f.length || 1, c = hitung('complete') / t * 100, s = hitung('partial') / t * 100;
        $('auDonut').innerHTML = `<div class="au-donut" style="background:conic-gradient(#16a34a 0 ${c}%,#f59e0b 0 ${c + s}%,${f.length ? '#dc2626' : '#e5e7eb'} 0)"><div><b>${fmt(patuh(f))}</b><small>Terkirim</small></div></div><ul>` +
            Object.entries(STATUS).map(([k, [n, w]]) => `<li><i class="${w}">${n}</i><b>${hitung(k)} toko</b></li>`).join('') + '</ul>';

        // Tidak terpengaruh filter Status: ABM dihitung dari seluruh tokonya.
        const perAbm = {};
        ringkas(p).filter(r => [['au_bm', 'bm'], ['au_abm', 'abm'], ['auStore', 'code']].every(([id, k]) => !$(id).value || r[k] === $(id).value))
            .forEach(r => (perAbm[r.abm] = perAbm[r.abm] || []).push(r));
        const kosong = Object.entries(perAbm).filter(([, a]) => a.every(r => !r.isi)).sort((a, b) => b[1].length - a[1].length);
        $('auNone').innerHTML = `<p><b>${kosong.length}</b> dari ${Object.keys(perAbm).length} ABM, ${p.teks}</p>` +
            (kosong.length ? `<ol>${kosong.map(([n, a]) => `<li><span>${esc(n)}</span><i class="au-r">${a.length} toko</i></li>`).join('')}</ol>`
                : Object.keys(perAbm).length ? '<i class="au-g">Semua ABM sudah ada submission</i>' : '<p>Tidak ada data untuk filter ini.</p>');

        const grup = {};
        f.forEach(r => (grup[r.abm] = grup[r.abm] || []).push(r));
        const abm = Object.entries(grup).map(([n, a]) => ({ n, toko: a.length, p: patuh(a), ...Object.fromEntries(Object.keys(STATUS).map(k => [k, a.filter(r => r.status === k).length])) }));
        tabel('auAbm', [{ k: 'n', j: 'ABM', c: 'au-nama', v: r => r.n }, { k: 'toko', j: 'Toko', c: 'au-x', v: r => r.toko },
            ...Object.entries(STATUS).map(([k, [j]]) => ({ k, j, v: r => r[k] })),
            { k: 'p', j: 'Submit', v: r => r.p, h: r => `<i class="${label(r.p)[1]}" title="${label(r.p)[0]}">${Math.round(r.p)}%</i>` }], abm);

        tabel('auStoreTbl', [{ k: 'code', j: 'Toko', v: r => r.code, h: r => `<b title="${esc(r.kode || r.jc)}">${esc(r.code)}</b>` },
            { k: 'abm', j: 'ABM', c: 'au-x', v: r => r.abm },
            ...SEK.map((j, k) => ({ k: 's' + k, j, v: r => r.sek[k].length, h: r => {
                const n = r.sek[k].length, w = p.m.length;
                return `<i class="${n >= w ? 'au-g' : n ? 'au-y' : 'au-r'}">${bulanan ? n + '/' + w : n ? '✓' : '✕'}</i>`;
            } })),
            { k: 'skor', j: 'Skor', v: r => r.skor === null ? -1 : r.skor, h: r => r.skor === null ? '–' : Math.round(r.skor) + '%' },
            { k: 'isi', j: 'Status', c: 'au-x', v: r => r.isi, h: r => `<i class="${STATUS[r.status][1]}">${STATUS[r.status][0]}</i>` }],
            f.slice(), r => `data-jc="${esc(r.jc)}" tabindex="0" class="${r.jc === pilih ? 'au-on' : ''}"`);

        const r = f.find(x => x.jc === pilih);
        $('auDetail').hidden = !r;
        if (!r) return;
        $('auDetail').innerHTML = `<h3>Detail ${esc(r.code)} (${esc(r.jc)})</h3><p>ABM ${esc(r.abm)}, BM ${esc(r.bm)}, ${p.teks}</p><div class="au-detail">` +
            r.sek.map((list, k) => `<div><h4>${NAMA[k]}</h4>${list.length ? list.slice().reverse().map(x =>
                `<p><b>${esc(x.sc)}</b> · ${jam(x.t)} · ${esc(x.by.split('@')[0])}</p>` +
                (!x.nc ? '<p>Perbarui audit.gs untuk melihat pertanyaan.</p>' : x.nc.length ? `<ul>${x.nc.map(([q, a]) => `<li>${esc(q)} <i class="au-r">${esc(a)}</i></li>`).join('')}</ul>` :
                    `<p>${temuan(x) ? 'Ada poin kurang, tetapi jawabannya tidak dikenali.' : 'Tidak ada temuan.'}</p>`)).join('') : '<i class="au-r">Belum submit</i>'}</div>`).join('') + '</div>';
    }

    // Teks recap untuk WhatsApp (*teks* = tebal). Mengikuti slicer periode, BM, ABM, Toko.
    function laporan() {
        const p = P[Number($('auWeek').value)];
        const f = ringkas(p).filter(r => [['au_bm', 'bm'], ['au_abm', 'abm'], ['auStore', 'code']].every(([id, k]) => !$(id).value || r[k] === $(id).value));
        const semua = f.flatMap(r => r.sub), hitung = s => f.filter(r => r.status === s).length;
        const grup = {};
        f.forEach(r => (grup[r.abm] = grup[r.abm] || []).push(r));
        const abm = Object.entries(grup).sort((a, b) => patuh(b[1]) - patuh(a[1]));
        const kosong = abm.map(([n, a]) => [n, a.filter(r => !r.isi).map(r => r.code)]).filter(x => x[1].length);
        return [`*WEEKLY AUDIT RECAP*`, `Periode: ${p.teks}`, `Update: ${jam(Date.now())}`, '',
            `*Ringkasan*`, `• Kepatuhan submit: ${fmt(patuh(f))}`, `• Rata-rata skor: ${fmt(rata(fn(f.map(r => r.skor))))}`,
            `• Toko lengkap: ${hitung('complete')}/${f.length}`, `• Sebagian: ${hitung('partial')}`, `• Belum submit: ${hitung('missing')}`,
            `• Poin temuan: ${semua.reduce((s, x) => s + temuan(x), 0)}`, '',
            `*Performa section*`, ...NAMA.map((n, k) => `• ${n}: ${fmt(rata(fn(semua.filter(x => x.k === k).map(x => persen(x.sc)))))}`), '',
            `*Submit per ABM*`, ...abm.map(([n, a], i) => `${i + 1}. ${n}: ${Math.round(patuh(a))}% (${a.filter(r => r.status === 'complete').length}/${a.length} toko lengkap)`), '',
            `*Toko belum submit*`, ...(kosong.length ? kosong.map(([n, t]) => `• ${n}: ${t.join(', ')}`) : ['Semua toko sudah ada submission.']),
            '', 'Mohon yang belum lengkap segera dilengkapi. Terima kasih.'].join('\n');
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

    isiPeriode();
    $('auMode').addEventListener('change', () => { isiPeriode(); gambar(); });
    ['auWeek', 'auStore', 'au_bm', 'au_abm', 'auStatus'].forEach(i => $(i).addEventListener('change', gambar));
    $('auRefresh').addEventListener('click', muat);
    $('auReport').addEventListener('click', () => {
        if (!D) return;
        $('auText').value = laporan();
        $('auCopy').textContent = 'Salin';
        $('auDialog').showModal();
    });
    $('auCopy').addEventListener('click', async () => {
        try { await navigator.clipboard.writeText($('auText').value); }
        catch (e) { $('auText').select(); document.execCommand('copy'); }
        $('auCopy').textContent = 'Tersalin';
    });
    $('auWa').addEventListener('click', () => window.open('https://wa.me/?text=' + encodeURIComponent($('auText').value), '_blank', 'noopener'));
    $('auClose').addEventListener('click', () => $('auDialog').close());
    $('auOpen').addEventListener('click', () => { if (D) window.open(D.sheet, '_blank', 'noopener'); });
    $('section-audit').addEventListener('click', e => {
        const h = e.target.closest('button[data-k]');
        if (h) {
            const s = urut[h.dataset.t];
            s.naik = s.k === h.dataset.k ? !s.naik : true;
            s.k = h.dataset.k;
            gambar();
            return;
        }
        const t = e.target.closest('tr[data-jc]');
        if (t) { pilih = t.dataset.jc; gambar(); $('auDetail').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
    });
    $('section-audit').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.jc) e.target.click(); });
    // Data dimuat secara lazy saat menu Weekly Audit dibuka.
})();
