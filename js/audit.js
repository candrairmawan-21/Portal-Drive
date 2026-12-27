// Weekly Audit Control Center. Data dari audit.gs (lewat AUTH_WEB_APP_URL).
(function () {
    const $ = id => document.getElementById(id);
    const SEK = ['Cash Management', 'Stock Management', 'Store Operations', 'Compliance', 'Documentation'];
    const esc = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    let D = null, sibuk = false, pilih = '', dimuat = 0;

    const senin = ms => { const d = new Date(ms); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d; };
    const tgl = d => d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
    const jam = ms => `${tgl(new Date(ms))} ${new Date(ms).toTimeString().slice(0, 5)}`;
    // Skor "a/b" -> [a, b]. Format lain = null (ditandai "tidak terbaca" di detail, bukan dianggap 0).
    const pecah = sc => { const m = String(sc).match(/^\s*(\d+(?:[.,]\d+)?)\s*\/\s*(\d+(?:[.,]\d+)?)\s*$/); return m ? [m[1], m[2]].map(v => Number(v.replace(',', '.'))) : null; };
    const persen = sc => { const s = pecah(sc); return s && s[1] ? s[0] / s[1] * 100 : null; };
    const warna = p => p >= 100 ? 'au-g' : p >= 50 ? 'au-y' : 'au-r';
    // Bobot FINAL per section (tab Criteria di spreadsheet audit), urut sesuai SEK.
    const BOBOT = [15, 30, 40, 10, 5];
    const dua = n => Math.round((n + 1e-9) * 100) / 100;
    // Sama dengan kolom FINAL tab Summary: persen section (2 desimal) x bobot; section kosong = 0.
    const final = sub => !sub.length || sub.some(x => persen(x.sc) === null) ? null : dua(sub.reduce((s, x) => s + dua(persen(x.sc)) * BOBOT[x.k] / 100, 0));
    const teksSkor = r => r.skor === null ? '–' : r.skor.toFixed(2) + '%' + (r.status === 'complete' ? '' : ' (partial)');
    const rata = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
    const fmt = n => n === null ? '–' : n.toFixed(1) + '%';

    const NAMA = ['Cash Management', 'Stock Management', 'Store Operations', 'Compliance', 'Documentation'];
    // Skala skor akhir: [batas bawah %, Grade, Rating, warna]. Sesuaikan dengan standar resmi di sini.
    // Celah 50-59% tidak ada di standar; sementara masuk E.
    const SKALA = [[90, 'A', 'Good', 'au-g'], [80, 'B', 'Satisfactory', 'au-g'], [70, 'C', 'Requires Improvement', 'au-y'], [60, 'D', 'Unsatisfactory', 'au-r'], [0, 'E', 'Unsatisfactory', 'au-r']];
    const nilai = s => s === null ? null : SKALA.find(x => s >= x[0]);
    const lencana = (r, i) => {
        const g = nilai(r.skor);
        return g && r.status === 'complete' ? `<i class="au-gr-${g[1]}">${g[i]}</i>` : '–';
    };
    const fn = x => x.filter(v => v !== null);
    const temuan = x => { const s = pecah(x.sc); return s && s[1] ? s[1] - s[0] : 0; };
    const STATUS = { complete: ['Lengkap', 'au-g'], partial: ['Sebagian', 'au-y'], missing: ['Belum', 'au-r'] };
    const label = p => p >= 90 ? ['Konsisten', 'au-g'] : p >= 80 ? ['Pantau', 'au-y'] : ['Perlu tindakan', 'au-r'];
    const patuh = f => f.length ? f.reduce((s, r) => s + r.isi, 0) / f.reduce((s, r) => s + r.target, 0) * 100 : null;
    const saring = r => [['au_bm', 'bm'], ['au_abm', 'abm'], ['auStore', 'code'], ['auStatus', 'status']].every(([id, k]) => !$(id).value || r[k] === $(id).value);
    const urut = { auAbm: { k: 'p', naik: true }, auStoreTbl: { k: 'isi', naik: true } };
    let P = [];

    // Kunci periode: bulan kalender (bulanan) atau tanggal Senin (mingguan).
    const kunci = t => $('auMode').value === 'bulan' ? `${new Date(t).getFullYear()}-${new Date(t).getMonth()}` : String(senin(t).getTime());

    function isiPeriode() {
        const bulanan = $('auMode').value === 'bulan', kini = new Date();
        P = Array.from({ length: bulanan ? 6 : 8 }, (_, i) => {
            if (bulanan) {
                const a = new Date(kini.getFullYear(), kini.getMonth() - i, 1);
                return { key: kunci(a.getTime()), teks: a.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' }) };
            }
            const a = senin(kini); a.setDate(a.getDate() - i * 7);
            const b = new Date(a); b.setDate(b.getDate() + 6);
            return { key: kunci(a.getTime()), teks: `${tgl(a)} – ${tgl(b)}` };
        });
        $('auWeek').innerHTML = P.map((p, i) => `<option value="${i}">${p.teks}</option>`).join('');
        $('auWeekLabel').textContent = bulanan ? 'Bulan' : 'Minggu';
    }

    function ringkas(p) {
        const per = {};
        D.data.forEach(x => {
            if (kunci(x.t) === p.key) (per[x.s] = per[x.s] || []).push(x);
        });
        return Object.entries(D.toko).map(([jc, t]) => {
            // sek = riwayat per section (maks. 1 per minggu); yang dinilai hanya yang paling baru.
            const u = {};
            (per[jc] || []).sort((a, b) => a.t - b.t).forEach(x => { u[x.k + '|' + senin(x.t).getTime()] = x; });
            const sek = NAMA.map((_, k) => Object.values(u).filter(x => x.k === k));
            const sub = sek.filter(l => l.length).map(l => l[l.length - 1]);
            const isi = sub.length, target = 5;
            return { jc, ...t, sek, sub, isi, target, skor: final(sub), status: isi >= target ? 'complete' : isi ? 'partial' : 'missing' };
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
        const i = Number($('auWeek').value), p = P[i];
        const f = ringkas(p).filter(saring), semua = f.flatMap(r => r.sub);
        const lalu = P[i + 1] ? ringkas(P[i + 1]).filter(r => f.some(x => x.jc === r.jc)) : null;
        const beda = lalu && f.length ? patuh(f) - patuh(lalu) : null;
        const hitung = s => f.filter(r => r.status === s).length;
        $('auKpi').innerHTML = [
            ['Kepatuhan submit', fmt(patuh(f)), beda === null ? 'Tidak ada data pembanding' : `${beda >= 0 ? 'Naik' : 'Turun'} ${Math.abs(beda).toFixed(1)}% dari periode sebelumnya`],
            ['Rata-rata skor', fmt(rata(fn(f.filter(r => r.status === 'complete').map(r => r.skor)))), 'FINAL berbobot, toko lengkap'],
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
                const n = r.sek[k].length;
                return `<i class="${n ? 'au-g' : 'au-r'}">${n ? '✓' + (n > 1 ? ' ' + n + 'x' : '') : '✕'}</i>`;
            } })),
            { k: 'skor', j: 'Skor', v: r => r.skor === null ? -1 : r.skor, h: teksSkor },
            { k: 'grade', j: 'Grade', v: r => r.skor === null ? -1 : r.skor, h: r => lencana(r, 1) },
            { k: 'rating', j: 'Rating', c: 'au-x au-rating', v: r => r.skor === null ? -1 : r.skor, h: r => lencana(r, 2) },
            { k: 'isi', j: 'Status', c: 'au-x', v: r => r.isi, h: r => `<i class="${STATUS[r.status][1]}">${STATUS[r.status][0]}</i>` }],
            f.slice(), r => `data-jc="${esc(r.jc)}" tabindex="0" class="${r.jc === pilih ? 'au-on' : ''}"`);

        const r = f.find(x => x.jc === pilih);
        $('auDetail').hidden = !r;
        if (!r) return;
        const isiSubmit = x => {
            const selisih = temuan(x), poinDaftar = (x.nc || []).reduce((s, n) => s + (n[2] || 1), 0);
            const poin = persen(x.sc) === null && !(x.nc && x.nc.length) ? '' : !x.nc ? '<p>Perbarui audit.gs untuk melihat temuan.</p>' : x.nc.length ? `<ul>${x.nc.map(([q, a]) => `<li>${esc(q)}${a ? ` <i class="au-r">${esc(a)}</i>` : ''}</li>`).join('')}</ul>`
                : `<p>${selisih ? 'Ada poin kurang, tetapi jawabannya tidak dikenali.' : 'Tidak ada temuan.'}</p>`;
            const cek = persen(x.sc) === null ? '<p><i class="au-y">Format skor tidak terbaca, tidak ikut dihitung. Cek spreadsheet.</i></p>'
                : x.nc && poinDaftar !== selisih ? `<p><i class="au-y">Selisih skor ${selisih} poin, daftar tidak patuh ${poinDaftar} poin. Cek spreadsheet.</i></p>` : '';
            return `<p><b>${esc(x.sc)}</b> · ${jam(x.t)} · ${esc(x.by.split('@')[0])}</p>${cek}${poin}`;
        };
        $('auDetail').innerHTML = `<h3>Detail ${esc(r.code)} (${esc(r.jc)})</h3><p>ABM ${esc(r.abm)}, BM ${esc(r.bm)}, ${p.teks}</p><p>Skor FINAL ${teksSkor(r)}. Memakai submission terbaru tiap section.</p><div class="au-detail">` +
            r.sek.map((list, k) => `<div><h4>${NAMA[k]}</h4>${list.length ? isiSubmit(list[list.length - 1]) +
                (list.length > 1 ? `<details><summary>Riwayat, tidak dihitung (${list.length - 1})</summary>${list.slice(0, -1).reverse().map(isiSubmit).join('')}</details>` : '')
                : '<i class="au-r">Belum submit</i>'}</div>`).join('') + '</div>';
    }

    // Tanggal terakhir toko mengisi kelima section dalam satu periode (minggu / bulan).
    function lengkapTerakhir(jc) {
        const w = {};
        D.data.filter(x => x.s === jc).forEach(x => {
            const k = kunci(x.t), m = w[k] = w[k] || { sek: new Set(), t: 0 };
            m.sek.add(x.k); m.t = Math.max(m.t, x.t);
        });
        const t = Math.max(0, ...Object.values(w).filter(m => m.sek.size === 5).map(m => m.t));
        return t ? tgl(new Date(t)) : 'belum pernah lengkap';
    }

    // Teks recap untuk WhatsApp (*teks* = tebal). Mengikuti slicer periode, BM, ABM, Toko.
    function laporan() {
        const p = P[Number($('auWeek').value)];
        const f = ringkas(p).filter(r => [['au_bm', 'bm'], ['au_abm', 'abm'], ['auStore', 'code']].every(([id, k]) => !$(id).value || r[k] === $(id).value))
            .sort((a, b) => a.code.localeCompare(b.code));
        const semua = f.flatMap(r => r.sub), grup = {};
        f.forEach(r => (grup[r.abm] = grup[r.abm] || []).push(r));
        const kosong = Object.keys(grup).filter(n => grup[n].every(r => !r.isi)).sort();
        const daftar = (list, teks) => list.length ? list.map((r, i) => `${i + 1}. ${teks(r)}`) : ['-'];
        const toko = s => f.filter(r => r.status === s);
        return [`*${$('auMode').value === 'bulan' ? 'MONTHLY' : 'WEEKLY'} AUDIT RECAP*`, `Periode: ${p.teks}`, `Update: ${jam(Date.now())}`, '',
            '*ABM belum ada submission*', ...daftar(kosong, n => n), '',
            '*Performa section*', ...NAMA.map((n, k) => `• ${n}: ${fmt(rata(fn(semua.filter(x => x.k === k).map(x => persen(x.sc)))))}`), '',
            '*Toko sudah lengkap submit*', ...daftar(toko('complete').sort((a, b) => b.skor - a.skor), r => {
                const g = nilai(r.skor);
                return `${r.code} : ${g ? `${r.skor.toFixed(2)}% [${g[1]} : ${g[2]}]` : '-'}`;
            }), '',
            '*Toko submit sebagian*', ...daftar(toko('partial').sort((a, b) => b.isi - a.isi), r => `${r.code} : ${r.isi}/${r.target}`), '',
            '*Toko belum ada submission* (terakhir lengkap)', ...daftar(toko('missing'), r => `${r.code} : ${lengkapTerakhir(r.jc)}`), '',
            'Mohon yang belum lengkap segera dilengkapi. Terima kasih.'].join('\n');
    }

    async function muat() {
        const token = sessionStorage.getItem('portalToken');
        if (sibuk || !token) return;
        sibuk = true; $('auInfo').textContent = 'Memuat data...';
        try {
            const h = await panggilAuth({ action: 'audit', token })
                .catch(() => { throw new Error('Server tidak bisa dihubungi. Cek koneksi atau deployment Apps Script.'); });
            if (!h.ok) throw new Error(h.error || 'Gagal memuat.');
            D = h; dimuat = Date.now();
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
    // Muat ulang bila data sudah lebih dari 5 menit, agar tidak tertinggal dari spreadsheet.
    window.muatAudit = () => { if (Date.now() - dimuat > 5 * 60000) { isiPeriode(); muat(); } };

    isiPeriode();
    $('auMode').addEventListener('change', () => { isiPeriode(); gambar(); });
    ['auWeek', 'auStore', 'au_bm', 'au_abm', 'auStatus'].forEach(i => $(i).addEventListener('change', gambar));
    $('auRefresh').addEventListener('click', muat);
    $('auReport').addEventListener('click', () => {
        if (!D || !['admin', 'bm'].includes(document.body.dataset.role)) return;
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
