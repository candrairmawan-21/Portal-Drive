// Weekly Audit Control Center. Data dari audit.gs: nilai dari tab Summary/History, temuan dari tab section.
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
    const rata = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
    const fmt = n => n === null ? '–' : n.toFixed(1) + '%';

    // Grade & Rating diambil apa adanya dari spreadsheet ("A | Good"); warna hanya untuk toko lengkap.
    const lencana = (r, i) => r.status === 'complete' && r.grade.includes('|') ? `<i class="au-gr-${r.grade[0]}">${esc((r.grade.split('|')[i - 1] || '').trim())}</i>` : '–';
    const fn = x => x.filter(v => v !== null);
    const temuan = x => { const s = pecah(x.sc); return s && s[1] ? s[1] - s[0] : 0; };
    const STATUS = { complete: ['Lengkap', 'au-g'], partial: ['Sebagian', 'au-y'], missing: ['Belum', 'au-r'] };
    const label = p => p >= 90 ? ['Konsisten', 'au-g'] : p >= 80 ? ['Pantau', 'au-y'] : ['Perlu tindakan', 'au-r'];
    const patuh = f => f.length ? f.reduce((s, r) => s + r.isi, 0) / f.reduce((s, r) => s + r.target, 0) * 100 : null;
    const saring = r => [['au_bm', 'bm'], ['au_abm', 'abm'], ['auStore', 'code'], ['auStatus', 'status']].every(([id, k]) => !$(id).value || r[k] === $(id).value);
    const urut = { auAbm: { k: 'p', naik: true }, auStoreTbl: { k: 'isi', naik: true } };
    let P = [];

    const bulanKe = t => `${new Date(t).getFullYear()}-${String(new Date(t).getMonth() + 1).padStart(2, '0')}`;

    // Mingguan: dari minggu berjalan mundur sampai data tertua (Summary + History), maks. 26 minggu.
    function isiPeriode() {
        const bulanan = $('auMode').value === 'bulan', lama = P[$('auWeek').selectedIndex];
        if (bulanan) {
            const ada = [...new Set([bulanKe(Date.now()), ...(D ? D.data.map(r => r.bulan) : [])])].sort().reverse();
            P = ada.map(key => ({ key, teks: new Date(key + '-01T00:00').toLocaleDateString('id-ID', { month: 'long', year: 'numeric' }) }));
        } else {
            const waktu = D ? D.data.flatMap(r => r.sek.filter(Boolean).map(x => x.t)).filter(t => t > 0) : [];
            const batas = senin(waktu.length ? waktu.reduce((a, b) => Math.min(a, b)) : Date.now()).getTime();
            P = [];
            for (const a = senin(Date.now()); a.getTime() >= batas && P.length < 26; a.setDate(a.getDate() - 7)) {
                const b = new Date(a); b.setDate(b.getDate() + 6);
                const akhir = new Date(a); akhir.setDate(akhir.getDate() + 7);
                P.push({ awal: a.getTime(), akhir: akhir.getTime(), teks: `${P.length ? '' : 'Minggu ini: '}${tgl(a)} – ${tgl(b)}` });
            }
        }
        $('auWeek').innerHTML = P.map((p, i) => `<option value="${i}">${p.teks}</option>`).join('');
        // Minggu berjalan tetap mengikuti hari ini; pilihan periode lama dipertahankan.
        const i = lama ? P.findIndex(p => lama.key ? p.key === lama.key : p.awal === lama.awal && !lama.teks.startsWith('Minggu ini')) : -1;
        if (i > 0) $('auWeek').selectedIndex = i;
        $('auWeekLabel').textContent = bulanan ? 'Bulan' : 'Minggu';
    }

    // Bulanan = satu baris Summary/History per toko. Mingguan = section dari SEMUA baris (Summary + History)
    // yang tanggalnya masuk minggu itu, karena satu minggu bisa menyeberang bulan/tahun.
    const BOBOT = [15, 30, 40, 10, 5]; // bobot FINAL (tab Criteria), urut sesuai SEK
    const dua = n => Math.round((n + 1e-9) * 100) / 100;
    // Dipakai hanya bila kelima section berasal dari dua baris (beda bulan), sehingga spreadsheet belum punya grade.
    const gradeDari = n => n >= 90 ? 'A | Good' : n >= 80 ? 'B | Satisfactory' : n >= 70 ? 'C | Requires Improvement' : n >= 60 ? 'D | Unsatisfactory' : 'E | Unsatisfactory';
    const terbaru = a => a.reduce((m, c) => !m || c.x.t > m.x.t ? c : m, null);
    function ringkas(p) {
        const per = {};
        D.data.forEach(r => (per[r.s] = per[r.s] || []).push(r));
        return Object.entries(D.toko).map(([jc, t]) => {
            const baris = per[jc] || [];
            const bulan = p.key ? [p.key] : [bulanKe(p.awal), bulanKe(p.akhir - 1)];
            const pilihan = SEK.map((_, k) => {
                const calon = baris.filter(r => r.sek[k] && (p.key ? r.bulan === p.key : r.sek[k].t >= p.awal && r.sek[k].t < p.akhir)).map(r => ({ r, x: r.sek[k] }));
                return terbaru(calon);
            });
            const sek = pilihan.map((c, k) => c ? { ...c.x, k } : null), sub = sek.filter(Boolean);
            // Tanggal section di luar minggu itu, hanya untuk keterangan di detail.
            const lain = sek.map((x, k) => x ? 0 : Math.max(0, ...baris.filter(r => r.sek[k] && bulan.includes(r.bulan)).map(r => r.sek[k].t)));
            // FINAL & grade spreadsheet dipakai bila semua section berasal dari satu baris yang utuh masuk periode.
            const asal = [...new Set(pilihan.filter(Boolean).map(c => c.r))], b = asal[0];
            const utuh = asal.length === 1 && sub.length === b.sek.filter(Boolean).length;
            const nilai = dua(sub.reduce((n, x) => n + dua(persen(x.sc) || 0) * BOBOT[x.k] / 100, 0));
            const final = !sub.length ? '' : utuh ? b.final : sub.length === SEK.length ? `${nilai}%` : `(partial) ${nilai}%`;
            const grade = utuh ? b.grade : sub.length === SEK.length ? gradeDari(nilai) : '';
            // Bulanan: jumlah submission per section (maks. 1 per minggu). Minimal 1 bila tercatat di Summary/History.
            const kali = sek.map((x, k) => x ? Math.max(1, (p.key && b.jumlah && pilihan[k].r.jumlah && pilihan[k].r.jumlah[k]) || 1) : 0);
            const isi = sub.length, m = final.match(/(\d+(?:[.,]\d+)?)\s*%/);
            return { jc, ...t, sek, sub, kali, lain, isi, target: 5, final, grade, skor: m ? Number(m[1].replace(',', '.')) : null, status: isi >= 5 ? 'complete' : isi ? 'partial' : 'missing' };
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

    // Animasi KPI dan grafik. Hanya diputar saat angkanya berubah atau menu dibuka, bukan saat sortir/klik toko.
    let jejak = '', bingkai = 0;
    function gerak(irisan) {
        const sidik = $('auKpi').textContent + $('auPerf').innerHTML + $('auDonut').innerHTML;
        if (window.cancelAnimationFrame) cancelAnimationFrame(bingkai);
        if (sidik === jejak) return;
        jejak = sidik;
        if (!window.requestAnimationFrame || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
        // Angka pertama di tiap KPI dihitung naik; jumlah desimalnya dipertahankan.
        const angka = [...$('auKpi').querySelectorAll('b')].map(el => {
            const teks = el.textContent, m = teks.match(/\d+(\.\d+)?/);
            return m && { el, teks, m };
        }).filter(Boolean);
        const batang = [...$('auPerf').querySelectorAll('u')].map(el => [el, parseFloat(el.style.width) || 0]);
        const donat = $('auDonut').querySelector('.au-donut'), akhir = donat.style.background;
        let awal = 0;
        const langkah = kini => {
            awal = awal || kini;
            const t = Math.min(1, (kini - awal) / 900), p = 1 - (1 - t) ** 3;
            angka.forEach(({ el, teks, m }) => { el.textContent = t < 1 ? teks.replace(m[0], (Number(m[0]) * p).toFixed(m[1] ? m[1].length - 1 : 0)) : teks; });
            batang.forEach(([el, w]) => { el.style.width = w * p + '%'; });
            let a = 0;
            donat.style.background = t < 1 && irisan.length ? `conic-gradient(${irisan.map(([hex, pct]) => { const dari = a; a += pct * p; return `${hex} ${dari}% ${a}%`; }).join(',')},#e5e7eb ${a}% 100%)` : akhir;
            if (t < 1) bingkai = requestAnimationFrame(langkah);
        };
        langkah(performance.now());
    }

    function gambar() {
        if (!D) return;
        const i = Number($('auWeek').value), p = P[i];
        const f = ringkas(p).filter(saring), semua = f.flatMap(r => r.sub);
        const lalu = P[i + 1] ? ringkas(P[i + 1]).filter(r => f.some(x => x.jc === r.jc)) : null;
        const beda = lalu && f.length ? patuh(f) - patuh(lalu) : null;
        const hitung = s => f.filter(r => r.status === s).length;
        $('auKpi').innerHTML = [
            ['Kepatuhan submit', fmt(patuh(f)), beda === null ? (p.key ? 'Tidak ada data pembanding' : 'Tidak ada data pembanding') : `${beda >= 0 ? 'Naik' : 'Turun'} ${Math.abs(beda).toFixed(1)}% dari periode sebelumnya`],
            ['Rata-rata skor', fmt(rata(fn(f.filter(r => r.status === 'complete').map(r => r.skor)))), 'FINAL toko lengkap (Summary/History)'],
            ['Toko lengkap', `${hitung('complete')} / ${f.length}`, `${f.length - hitung('complete')} toko belum lengkap`],
            ['Poin temuan', semua.reduce((s, x) => s + temuan(x), 0), 'Poin skor yang tidak terpenuhi']]
            .map(([a, b, c]) => `<div><span>${a}</span><b>${b}</b><small>${c}</small></div>`).join('');

        $('auPerf').innerHTML = SEK.map((n, k) => {
            const v = rata(fn(semua.filter(x => x.k === k).map(x => persen(x.sc))));
            return `<div class="au-bar"><span>${n}</span><div><u class="${v === null ? '' : label(v)[1]}" style="width:${v || 0}%"></u></div><b>${fmt(v)}</b></div>`;
        }).join('');
        // Tidak terpengaruh filter Status dan Toko lain di luar pilihan: ABM dihitung dari seluruh tokonya.
        const perAbm = {};
        ringkas(p).filter(r => [['au_bm', 'bm'], ['au_abm', 'abm'], ['auStore', 'code']].every(([id, k]) => !$(id).value || r[k] === $(id).value))
            .forEach(r => (perAbm[r.abm] = perAbm[r.abm] || []).push(r));
        const jenis = [['Lengkap minimal 1 toko', 'au-g', '#16a34a', a => a.some(r => r.status === 'complete')],
            ['Baru submit sebagian', 'au-y', '#f59e0b', a => a.some(r => r.isi) && !a.some(r => r.status === 'complete')],
            ['Belum ada submission', 'au-r', '#dc2626', a => !a.some(r => r.isi)]]
            .map(([teks, w, hex, cocok]) => ({ teks, w, hex, nama: Object.keys(perAbm).filter(n => cocok(perAbm[n])).sort() }));
        const total = Object.keys(perAbm).length;
        let mulai = 0;
        const irisan = jenis.map(j => { const a = mulai; mulai += j.nama.length / (total || 1) * 100; return `${j.hex} ${a}% ${mulai}%`; }).join(',');
        $('auDonut').innerHTML = `<div class="au-donut" style="background:${total ? `conic-gradient(${irisan})` : '#e5e7eb'}"><div><b>${total}</b><small>ABM</small></div></div><ul>` +
            jenis.map(j => `<li tabindex="0"><i class="${j.w}">${j.teks}</i><b>${j.nama.length} ABM</b><span>${j.nama.map(esc).join('<br>') || '-'}</span></li>`).join('') + '</ul>';

        const kosong = jenis[2].nama.map(n => [n, perAbm[n]]).sort((a, b) => b[1].length - a[1].length);
        $('auNone').innerHTML = `<p><b>${kosong.length}</b> dari ${total} ABM, ${p.teks}</p>` +
            (kosong.length ? `<ol>${kosong.map(([n, a]) => `<li><span>${esc(n)}</span><i class="au-r">${a.length} toko</i></li>`).join('')}</ol>`
                : total ? '<i class="au-g">Semua ABM sudah ada submission</i>' : '<p>Tidak ada data untuk filter ini.</p>');
        gerak(total ? jenis.map(j => [j.hex, j.nama.length / total * 100]) : []);

        const grup = {};
        f.forEach(r => (grup[r.abm] = grup[r.abm] || []).push(r));
        const abm = Object.entries(grup).map(([n, a]) => ({ n, toko: a.length, p: patuh(a), ...Object.fromEntries(Object.keys(STATUS).map(k => [k, a.filter(r => r.status === k).length])) }));
        tabel('auAbm', [{ k: 'n', j: 'ABM', c: 'au-nama', v: r => r.n }, { k: 'toko', j: 'Toko', c: 'au-x', v: r => r.toko },
            ...Object.entries(STATUS).map(([k, [j]]) => ({ k, j, v: r => r[k] })),
            { k: 'p', j: 'Submit', v: r => r.p, h: r => `<i class="${label(r.p)[1]}" title="${label(r.p)[0]}">${Math.round(r.p)}%</i>` }], abm);

        tabel('auStoreTbl', [{ k: 'code', j: 'Toko', v: r => r.code, h: r => `<b title="${esc(r.kode || r.jc)}">${esc(r.code)}</b>` },
            { k: 'abm', j: 'ABM', c: 'au-x', v: r => r.abm },
            ...SEK.map((j, k) => ({ k: 's' + k, j, v: r => r.kali[k], h: r => r.sek[k] ? `<i class="au-g" title="Terakhir ${jam(r.sek[k].t)}">✓${r.kali[k] > 1 ? ' ' + r.kali[k] + 'x' : ''}</i>` : '<i class="au-r">✕</i>' })),
            { k: 'skor', j: 'Skor', v: r => r.skor === null ? -1 : r.skor, h: r => esc(r.final || '–') },
            { k: 'grade', j: 'Grade', v: r => r.skor === null ? -1 : r.skor, h: r => lencana(r, 1) },
            { k: 'rating', j: 'Rating', c: 'au-x au-rating', v: r => r.skor === null ? -1 : r.skor, h: r => lencana(r, 2) },
            { k: 'isi', j: 'Status', c: 'au-x', v: r => r.isi, h: r => `<i class="${STATUS[r.status][1]}">${STATUS[r.status][0]}</i>` }],
            f.slice(), r => `data-jc="${esc(r.jc)}" tabindex="0" class="${r.jc === pilih ? 'au-on' : ''}"`);

        const r = f.find(x => x.jc === pilih);
        $('auDetail').hidden = !r;
        if (!r) return;
        const isiSubmit = x => {
            const selisih = temuan(x), poinDaftar = (x.nc || []).reduce((s, n) => s + (n[2] || 1), 0);
            const poin = !x.nc ? '<p><i class="au-y">Baris sumber di tab section tidak ditemukan.</i></p>'
                : x.nc.length ? `<ul>${x.nc.map(([q, a]) => `<li>${esc(q)}${a ? ` <i class="au-r">${esc(a)}</i>` : ''}</li>`).join('')}</ul>`
                : `<p>${selisih ? 'Ada poin kurang, tetapi kolom FINDINGS kosong.' : 'Tidak ada temuan.'}</p>`;
            const cek = x.nc && poinDaftar !== selisih ? `<p><i class="au-y">Selisih skor ${selisih} poin, daftar tidak patuh ${poinDaftar} poin. Cek spreadsheet.</i></p>` : '';
            return `<p><b>${esc(x.sc)}</b> · ${jam(x.t)}${x.by ? ' · ' + esc(x.by.split('@')[0]) : ''}</p>${cek}${poin}`;
        };
        $('auDetail').innerHTML = `<h3>Detail ${esc(r.code)} (${esc(r.jc)})</h3><p>ABM ${esc(r.abm)}, BM ${esc(r.bm)}, ${p.teks}</p><p>FINAL ${esc(r.final || '–')}${p.key ? ', sesuai tab Summary/History' : ', dari section di minggu tersebut'}.</p><div class="au-detail">` +
            r.sek.map((x, k) => `<div><h4>${SEK[k]}</h4>${x ? isiSubmit(x) : `<i class="au-r">Belum submit${p.key ? '' : ' di minggu ini'}</i>${r.lain[k] ? `<p>Di Summary/History tercatat ${jam(r.lain[k])}</p>` : ''}`}</div>`).join('') + '</div>';
    }

    // Tanggal terakhir toko punya kelima section dalam satu periode (minggu / bulan), lintas baris Summary/History.
    function lengkapTerakhir(jc) {
        const satu = x => $('auMode').value === 'bulan' ? bulanKe(x.t) : senin(x.t).getTime();
        const periode = {};
        D.data.filter(r => r.s === jc).forEach(r => r.sek.forEach((x, k) => {
            if (!x) return;
            const g = periode[satu(x)] = periode[satu(x)] || [];
            g[k] = Math.max(g[k] || 0, x.t);
        }));
        const t = Math.max(0, ...Object.values(periode).filter(g => SEK.every((_, k) => g[k])).flatMap(g => g));
        return t ? tgl(new Date(t)) : '-';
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
            '*Performa section*', ...SEK.map((n, k) => `• ${n}: ${fmt(rata(fn(semua.filter(x => x.k === k).map(x => persen(x.sc)))))}`), '',
            '*Toko sudah lengkap submit*', ...daftar(toko('complete').sort((a, b) => b.skor - a.skor), r => {
                return `${r.code} : ${r.final} [${r.grade.replace(' | ', ' : ')}]`;
            }), '',
            '*Toko submit sebagian*', ...daftar(toko('partial').sort((a, b) => b.isi - a.isi), r => `${r.code} : ${r.isi}/${r.target}`), '',
            '*Toko belum ada submission* (terakhir lengkap tercatat)', ...daftar(toko('missing'), r => `${r.code} : ${lengkapTerakhir(r.jc)}`), '',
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
            D = h; dimuat = Date.now(); isiPeriode();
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
    window.muatAudit = () => { jejak = ''; if (Date.now() - dimuat > 5 * 60000) { isiPeriode(); muat(); } else gambar(); };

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
