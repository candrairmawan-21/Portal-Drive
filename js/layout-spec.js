/* ==========================================================================
   LAYOUT SPEC — port JS dari skill "layout-rak-excel" (scripts/build_html.py, tangga.py, cek_tabel.py)
   ==========================================================================
   Tujuan: menghasilkan layout yang SAMA dengan skill. Skill bekerja dengan alur:
     1. lihat gambar, 2. kenali simbol (arsir = 3ft, putih = 4ft, ujung gondola = End stop,
     dua kolom kotak = dua sisi gondola), 3. ukur dalam piksel, 4. tulis spec
     (gondolas / walls / boxes / fills / lines / texts / areas / stairs),
     5. build (rotasi landscape, alamat), 6. cocokkan dengan tabel di gambar, 7. bandingkan visual.
   File ini memuat bagian yang bisa dikerjakan mesin:
     - buildLayout(spec)     = build_html.py (spec -> data lantai: racks, fills, lines, texts, areas)
     - stairLines(floor)     = tangga.py (model tangga standar)
     - checkTable(F, tabel)  = cek_tabel.py (jumlah rak denah vs tabel di gambar)
     - classifyCells(...)    = langkah 2-3 (kenali simbol + ukur) otomatis dari sel hasil deteksi
     - renderFloorSvg(...)   = gaya gambar template skill (rak 4ft putih, 3ft arsir, End polos,
                               dinding hitam digepengkan "DINDING", garis berwarna, teks, area)
   Semua murni (tanpa DOM) kecuali renderFloorSvg yang hanya menghasilkan string SVG. Diuji di Node.
   Satuan koordinat = satuan skill: rak 4ft = 36, 3ft = 27, kedalaman satu sisi = 14, tinggi End = 14.
   ========================================================================== */
(function (root) {
    'use strict';

    const SKILL_UNITS = { sizes: { '3ft': 27, '4ft': 36 }, end_stop: 14, depth: 14 };

    function r1(v) { return Math.round(v * 10) / 10; }
    // Python round() = pembulatan banker; pakai agar identik dengan build_html.py
    function pyRound1(v) {
        const x = v * 10, f = Math.floor(x), d = x - f;
        let r;
        if (Math.abs(d - 0.5) < 1e-9) r = (f % 2 === 0) ? f : f + 1; else r = Math.round(x);
        return r / 10;
    }

    /* ---------------------------------------------------------------------
       tangga.py
       --------------------------------------------------------------------- */
    function stairLines(fl) {
        const out = [];
        (fl.stairs || []).forEach(function (s) {
            const pts = s.outline, col = s.color || '1F4E9A';
            for (let i = 0; i < pts.length; i++) {
                const a = pts[i], b = pts[(i + 1) % pts.length];
                out.push({ pts: [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])], color: col, style: 'medium' });
            }
            (s.treads || []).forEach(function (t) {
                const x1 = t.rect[0], y1 = t.rect[1], x2 = t.rect[2], y2 = t.rect[3], st = t.step || 10;
                const lo = t.axis === 'x' ? x1 : y1, hi = t.axis === 'x' ? x2 : y2;
                let p = lo + st;
                while (p <= hi + 0.01) {
                    out.push({ pts: t.axis === 'x' ? [p, y1, p, y2] : [x1, p, x2, p], color: 'AAAAAA', style: 'thin' });
                    p += st;
                }
            });
        });
        return out;
    }

    /* ---------------------------------------------------------------------
       build_html.py  (spec -> data lantai)
       --------------------------------------------------------------------- */
    function buildLayout(spec) {
        const SIZES = spec.sizes, CAP = spec.end_stop, DEPTH = spec.depth;
        const data = [], areas = {}, seen = {};
        spec.floors.forEach(function (fl, fi) {
            const racks = [];
            function box(x1, y1, x2, y2, size, code, no) {
                const al = code + '-' + (no < 10 ? '0' : '') + no;
                if (seen[al]) throw new Error('ALAMAT GANDA: ' + al);
                seen[al] = true;
                racks.push([x1, y1, x2, y2, al, size]);
            }
            (fl.gondolas || []).forEach(function (g) {
                const x = g.x, y = g.y, code = g.code, sz = g.sizes;
                const d = g.depth !== undefined ? g.depth : DEPTH, n = sz.length, end = g.end_size || 'End';
                let total = 0; sz.forEach(function (s) { total += SIZES[s]; });
                box(x, y + CAP + total, x + 2 * d, y + 2 * CAP + total, end, code, 1);
                let q = y + CAP;
                sz.forEach(function (s, i) { box(x, q, x + d, q + SIZES[s], s, code, 1 + n - i); q += SIZES[s]; });
                box(x, y, x + 2 * d, y + CAP, end, code, n + 2);
                q = y + CAP;
                sz.forEach(function (s, i) { box(x + d, q, x + 2 * d, q + SIZES[s], s, code, n + 3 + i); q += SIZES[s]; });
            });
            (fl.walls || []).forEach(function (w) {
                let no = 0; w.runs.forEach(function (r) { no += r.sizes.length; });
                const d = w.depth !== undefined ? w.depth : DEPTH;
                w.runs.forEach(function (r) {
                    let x = r.x, y = r.y;
                    r.sizes.forEach(function (s) {
                        const ln = SIZES[s];
                        if ((r.axis || 'v') === 'v') { box(x, y, x + d, y + ln, s, w.code, no); y += ln; }
                        else { box(x, y, x + ln, y + d, s, w.code, no); x += ln; }
                        no -= 1;
                    });
                });
            });
            (fl.boxes || []).forEach(function (b) { box(b.rect[0], b.rect[1], b.rect[2], b.rect[3], b.size, b.code, b.no); });
            const fills = (fl.fills || []).map(function (f) { return [f.rect[0], f.rect[1], f.rect[2], f.rect[3], f.color || '000000']; });
            const lines = (fl.lines || []).concat(stairLines(fl)).map(function (l) { return [l.pts[0], l.pts[1], l.pts[2], l.pts[3], l.color || '808080', l.style || 'thin']; });
            const texts = (fl.texts || []).map(function (t) { return [t.rect[0], t.rect[1], t.rect[2], t.rect[3], t.text]; });
            const extra = (fl.areas || []).map(function (a) { return [a.rect[0], a.rect[1], a.rect[2], a.rect[3], a.code, a.type]; });
            const every = racks.concat(fills, lines, texts, extra);
            const zones = fl.compress || [];
            const fy = function (y) {
                let s = 0;
                zones.forEach(function (z) { if (y > z[0]) s += (Math.min(y, z[1]) - z[0]) * (1 - z[2]); });
                return y - s;
            };
            let endY = -Infinity; every.forEach(function (i) { if (i[3] > endY) endY = i[3]; });
            endY = fy(endY);
            const rot = fl.rotate !== false;
            every.forEach(function (i) {
                const x1 = i[0], y1 = i[1], x2 = i[2], y2 = i[3];
                if (rot) { i[0] = endY - fy(y2); i[1] = x1; i[2] = endY - fy(y1); i[3] = x2; }
                else { i[0] = x1; i[1] = fy(y1); i[2] = x2; i[3] = fy(y2); }
            });
            let ox = Infinity, oy = Infinity;
            every.forEach(function (i) { if (i[0] < ox) ox = i[0]; if (i[1] < oy) oy = i[1]; });
            ox -= 4; oy -= 4;
            every.forEach(function (i) {
                const a = pyRound1(i[0] - ox), b = pyRound1(i[1] - oy), c = pyRound1(i[2] - ox), d = pyRound1(i[3] - oy);
                i[0] = a; i[1] = b; i[2] = c; i[3] = d;
            });
            const xywh = function (i) { return [i[0], i[1], pyRound1(i[2] - i[0]), pyRound1(i[3] - i[1])]; };
            let W = -Infinity, H = -Infinity;
            every.forEach(function (i) { if (i[2] > W) W = i[2]; if (i[3] > H) H = i[3]; });
            data.push({
                name: fl.name, w: W + 4, h: H + 4,
                racks: racks.map(function (i) { return xywh(i).concat(i.slice(4)); }),
                fills: fills.map(function (i) { return xywh(i).concat(i.slice(4)); }),
                lines: lines,
                texts: texts.map(function (i) { return xywh(i).concat(i.slice(4)); })
            });
            extra.forEach(function (i) { areas['n' + fi + '_' + i[4]] = [fi].concat(xywh(i), i.slice(4)); });
        });
        return { floors: data, areas: areas };
    }

    /* ---------------------------------------------------------------------
       cek_tabel.py
       --------------------------------------------------------------------- */
    const TABEL_NAMA = { g4: 'Loose gondola 4ft', g3: 'Loose gondola 3ft', w4: 'Wall unit 4ft', w3: 'Wall unit 3ft', end: 'End stop' };
    const TABEL_SQFT = { g4: 56, g3: 42, w4: 32, w3: 24, end: 21 };

    /**
     * racks = [{kind:'G'|'W'|'B', size:'4ft'|'3ft'|'End'}] (atau array skill [x,y,w,h,kode,ukuran] bila kode berawalan ?G / ?W).
     * tabel = {g4,g3,w4,w3,end,total?} angka NOS persis seperti di gambar (gondola = unit dua sisi).
     */
    function countRacks(racks) {
        const n = { g4: 0, g3: 0, w4: 0, w3: 0, end: 0 };
        racks.forEach(function (r) {
            let kind, size;
            if (Array.isArray(r)) {
                const code = String(r[4] || ''); size = r[5];
                kind = /^[A-Z]W/.test(code) ? 'W' : /^[A-Z]G/.test(code) ? 'G' : 'B';
            } else { kind = r.kind; size = r.size; }
            const s = size === '4ft' ? '4' : '3';
            if (size === 'End') n.end++;
            else if (kind === 'W') n['w' + s]++;
            else if (kind === 'G') n['g' + s]++;
        });
        return n;
    }

    function checkTable(racks, tabel) {
        const n = countRacks(racks), rows = [];
        let beda = 0;
        Object.keys(TABEL_NAMA).forEach(function (k) {
            if (tabel[k] === undefined || tabel[k] === null || tabel[k] === '') return;
            const target = Number(tabel[k]) * ((k === 'g4' || k === 'g3') ? 2 : 1); // gondola: sisi = 2 x unit
            const d = n[k] - target;
            if (d !== 0) beda++;
            rows.push({ key: k, label: TABEL_NAMA[k], tabel: target, denah: n[k], selisih: d });
        });
        let total = null;
        if (tabel.total !== undefined && tabel.total !== null && tabel.total !== '') {
            let hit = 0;
            Object.keys(TABEL_NAMA).forEach(function (k) { hit += (Number(tabel[k]) || 0) * TABEL_SQFT[k]; });
            total = { tabel: Number(tabel.total), hitungan: hit };
            if (hit !== total.tabel) beda++;
        }
        return { rows: rows, counts: n, beda: beda, total: total, sesuai: beda === 0 };
    }

    /* ---------------------------------------------------------------------
       LANGKAH 2-3 SKILL (kenali simbol + ukur) otomatis dari sel hasil deteksi
       Aturan skill yang ditiru:
         - kedalaman satu sisi rak (depth) dan panjang 4ft/3ft diukur dari gambar (modus), bukan ditebak;
           rasio 3ft : 4ft = 27 : 36 = 0,75
         - gondola = DUA kolom kotak berdampingan (dua sisi), ujungnya End stop (lebar dua sisi x tinggi satu sisi,
           polos, label "End"); gondola tidak seragam: tiap deretan dihitung sendiri
         - rak yang tidak berada di gondola tengah = dinding (kode W)
         - panjang deretan dibagi panjang satu rak: sel gabungan (garis pemisah tertutup garis dimensi) dipecah
       ------------------------------------------------------------------- */
    function histPeaks(vals, bin) {
        const m = {};
        vals.forEach(function (v) { const k = Math.round(v / bin); m[k] = (m[k] || 0) + 1; });
        return Object.keys(m).map(function (k) {
            const c = Number(k); // pusat berbobot dengan tetangga
            const tot = (m[c - 1] || 0) + m[c] + (m[c + 1] || 0);
            const val = (((m[c - 1] || 0) * (c - 1) + m[c] * c + (m[c + 1] || 0) * (c + 1)) / tot) * bin;
            return { v: val, n: tot, own: m[c] };
        }).sort(function (a, b) { return b.n - a.n; });
    }

    /** Ukur kedalaman (d), panjang 4ft (L4) dan 3ft (L3) dalam piksel sumber. null bila tidak cukup rak. */
    function calibrate(cells) {
        const sh = [];
        cells.forEach(function (c) {
            const lo = Math.min(c.w, c.h), hi = Math.max(c.w, c.h);
            if (hi / lo >= 1.6 && hi <= 160 && lo >= 8) sh.push(lo);
        });
        if (sh.length < 6) return null;
        const d = histPeaks(sh, 2)[0].v;
        const tol = Math.max(3, 0.2 * d), lg = [];
        cells.forEach(function (c) {
            const lo = Math.min(c.w, c.h), hi = Math.max(c.w, c.h);
            if (Math.abs(lo - d) <= tol && hi >= 1.5 * d && hi <= 7 * d) lg.push(hi);
        });
        if (lg.length < 4) return null;
        const pk = histPeaks(lg, 2).filter(function (p) { return p.n >= 3; });
        if (!pk.length) return null;
        const best = pk[0].n;
        const strong = pk.filter(function (p) { return p.n >= Math.max(3, 0.25 * best); });
        let L4 = Math.max.apply(null, strong.map(function (p) { return p.v; }));
        // pastikan ada pasangan 0,75 x; bila puncak terbesar justru 3ft (tidak ada 4ft), 4ft = 3ft / 0,75
        const has34 = strong.some(function (p) { return Math.abs(p.v - 0.75 * L4) <= 0.06 * L4; });
        if (!has34 && strong.length === 1 && Math.abs(L4 - 2 * d) <= 0.12 * d) L4 = L4 / 0.75;
        const L3 = 0.75 * L4;
        return { d: d, L4: L4, L3: L3, scale: 36 / L4 };
    }

    function nearSize(v, cal) {
        const t4 = Math.max(4, 0.09 * cal.L4), t3 = Math.max(4, 0.09 * cal.L3);
        const d4 = Math.abs(v - cal.L4), d3 = Math.abs(v - cal.L3);
        if (d4 <= t4 && d4 <= d3) return '4ft';
        if (d3 <= t3) return '3ft';
        return null;
    }

    /** Pecah sel panjang gabungan menjadi rak 3ft/4ft bila panjangnya = jumlah ukuran (galat <= 6%). */
    function splitLong(len, cal) {
        let best = null;
        for (let a = 0; a <= 8; a++) for (let b = 0; b <= 8; b++) {
            const n = a + b; if (n < 2) continue;
            const tot = a * cal.L4 + b * cal.L3, err = Math.abs(tot - len) / len;
            if (err <= 0.06 && (!best || err < best.err - 0.004 || (Math.abs(err - best.err) <= 0.004 && n < best.n))) best = { a: a, b: b, n: n, err: err };
        }
        if (!best) return null;
        // urutan: 4ft dulu lalu 3ft (urutan asli tidak diketahui dari panjang saja)
        const out = [];
        for (let i = 0; i < best.a; i++) out.push(cal.L4);
        for (let i = 0; i < best.b; i++) out.push(cal.L3);
        const tot = out.reduce(function (s, v) { return s + v; }, 0), k = len / tot;
        return out.map(function (v) { return v * k; });
    }

    /**
     * Kenali tiap sel: rak 4ft/3ft, End stop, gondola (pasangan dua kolom) vs dinding, atau bukan rak.
     * cells = [{x,y,w,h}] dalam piksel sumber. Hasil: {cal, racks:[{x,y,w,h,size,kind,axis}], other:[cell]}
     * kind: 'G' sisi gondola, 'W' dinding, 'E' End stop. axis: 'v' (rak berdiri) | 'h'.
     */
    function classifyCells(cells, cal, inkFn) {
        cal = cal || calibrate(cells);
        if (!cal) return { cal: null, racks: [], other: cells.slice() };
        const d = cal.d, td = Math.max(3, 0.25 * d);
        // arsir = 3ft; polos = 4ft atau End (aturan skill). inkFn(cell) = kepadatan goresan di dalam sel (0..1).
        const hatchOf = function (c) { return inkFn ? inkFn(c) >= 0.2 : null; };
        const racks = [], other = [];
        // 1) sel yang berdimensi rak (d x L3|L4) atau panjang gabungan -> pecah
        cells.forEach(function (c) {
            const lo = Math.min(c.w, c.h), hi = Math.max(c.w, c.h);
            if (Math.abs(lo - d) <= td) {
                const axis = c.h >= c.w ? 'v' : 'h';
                const sz = nearSize(hi, cal);
                if (sz) { racks.push({ x: c.x, y: c.y, w: c.w, h: c.h, size: sz, axis: axis, kind: 'W', hatch: hatchOf(c) }); return; }
                if (hi > 1.4 * cal.L4) {
                    const parts = splitLong(hi, cal);
                    if (parts) {
                        let pos = axis === 'v' ? c.y : c.x;
                        parts.forEach(function (len) {
                            const s = nearSize(len, cal) || '4ft';
                            racks.push(axis === 'v' ? { x: c.x, y: pos, w: c.w, h: len, size: s, axis: axis, kind: 'W' } : { x: pos, y: c.y, w: len, h: c.h, size: s, axis: axis, kind: 'W' });
                            pos += len;
                        });
                        return;
                    }
                }
            }
            other.push(c);
        });

        const near = function (a, b, t) { return Math.abs(a - b) <= t; };
        const gap = Math.max(3, 0.2 * d);
        // 2) pasangan sisi gondola: dua rak sejajar yang bersisian (kolom kiri-kanan atau baris atas-bawah)
        racks.forEach(function (a, i) {
            for (let j = i + 1; j < racks.length; j++) {
                const b = racks[j];
                if (a.axis !== b.axis) continue;
                if (a.axis === 'v') {
                    if (!(near(a.x + a.w, b.x, gap) || near(b.x + b.w, a.x, gap))) continue;
                    const ov = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
                    if (ov < 0.7 * Math.min(a.h, b.h)) continue;
                } else {
                    if (!(near(a.y + a.h, b.y, gap) || near(b.y + b.h, a.y, gap))) continue;
                    const ov = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
                    if (ov < 0.7 * Math.min(a.w, b.w)) continue;
                }
                a.kind = 'G'; b.kind = 'G';
            }
        });
        // 3) End stop = kotak selebar DUA sisi x setinggi SATU sisi (2d x d), polos (tanpa arsir), di ujung deretan gondola.
        //    Tanpa data arsir (inkFn): wajib menempel ujung pasangan gondola. Dengan arsir: polos 2d x d = End,
        //    berarsir 2d x d = rak 3ft.
        const ends = [], used = {}, removeRack = {};
        function isEndShape(c) { return (near(c.w, 2 * d, 2 * td) && near(c.h, d, td)) || (near(c.h, 2 * d, 2 * td) && near(c.w, d, td)); }
        function touchesStack(c) {
            for (let g = 0; g < racks.length; g++) {
                const r = racks[g];
                if (r.kind !== 'G' || r.axis === undefined) continue;
                if (r.axis === 'v' && c.w > c.h) {
                    if ((near(c.y + c.h, r.y, gap) || near(c.y, r.y + r.h, gap)) && c.x <= r.x + gap && c.x + c.w >= r.x + r.w - gap) return true;
                } else if (r.axis === 'h' && c.h > c.w) {
                    if ((near(c.x + c.w, r.x, gap) || near(c.x, r.x + r.w, gap)) && c.y <= r.y + gap && c.y + c.h >= r.y + r.h - gap) return true;
                }
            }
            return false;
        }
        function asEnd(c) { return { x: c.x, y: c.y, w: c.w, h: c.h, size: 'End', axis: 'e', kind: 'E', hatch: false }; }
        racks.forEach(function (r, i) {
            if (!isEndShape(r)) return;
            if (r.kind === 'G' && r.size === '4ft') return;
            const plain = r.hatch === null ? null : !r.hatch;
            // sisi gondola yang polos berukuran 2d x d bukan End kecuali menempel ujung pasangan lain
            if (plain === false) return;
            if (plain === true || touchesStack(r)) { ends.push(asEnd(r)); removeRack[i] = true; }
        });
        other.forEach(function (c, i) {
            if (!isEndShape(c)) return;
            const plain = inkFn ? inkFn(c) < 0.2 : true;
            if (plain && touchesStack(c)) { ends.push(asEnd(c)); used['o' + i] = true; }
        });
        const keepRacks = racks.filter(function (_, i) { return !removeRack[i]; });
        const keepOther = other.filter(function (_, i) { return !used['o' + i]; });
        return { cal: cal, racks: keepRacks.concat(ends), other: keepOther };
    }

    /* ---------------------------------------------------------------------
       LANGKAH 3-5 SKILL dari gambar: fills (dinding/kolom), lines (garis berwarna), stairs, texts, lalu build
       --------------------------------------------------------------------- */
    function ccComponents(mask, W, H) {
        const N = W * H, seen = new Uint8Array(N), stack = new Int32Array(N), comps = [];
        for (let s = 0; s < N; s++) {
            if (!mask[s] || seen[s]) continue;
            let sp = 0, minx = W, maxx = 0, miny = H, maxy = 0, n = 0;
            stack[sp++] = s; seen[s] = 1;
            const pix = [];
            while (sp) {
                const p = stack[--sp], px = p % W, py = (p - px) / W;
                n++; pix.push(p);
                if (px < minx) minx = px; if (px > maxx) maxx = px; if (py < miny) miny = py; if (py > maxy) maxy = py;
                for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
                    if (!dx && !dy) continue;
                    const nx = px + dx, ny = py + dy;
                    if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
                    const q = ny * W + nx;
                    if (mask[q] && !seen[q]) { seen[q] = 1; stack[sp++] = q; }
                }
            }
            comps.push({ x: minx, y: miny, w: maxx - minx + 1, h: maxy - miny + 1, n: n, pix: pix });
        }
        return comps;
    }
    function runMask(src, W, H, L, horiz) {
        const out = new Uint8Array(W * H);
        const A = horiz ? H : W, B = horiz ? W : H;
        for (let a = 0; a < A; a++) {
            let run = 0;
            for (let b = 0; b <= B; b++) {
                const i = horiz ? a * W + b : b * W + a;
                if (b < B && src[i]) { run++; continue; }
                if (run >= L) for (let k = b - run; k < b; k++) out[horiz ? a * W + k : k * W + a] = 1;
                run = 0;
            }
        }
        return out;
    }
    function boxMorph(mask, W, H, r, dilate) {
        const N = W * H, t = new Uint8Array(N), o = new Uint8Array(N);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            let v = dilate ? 0 : 1;
            for (let k = -r; k <= r && (dilate ? !v : v); k++) {
                const xx = x + k, m = (xx >= 0 && xx < W) ? mask[y * W + xx] : 0;
                if (dilate) { if (m) v = 1; } else if (!m) v = 0;
            }
            t[y * W + x] = v;
        }
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            let v = dilate ? 0 : 1;
            for (let k = -r; k <= r && (dilate ? !v : v); k++) {
                const yy = y + k, m = (yy >= 0 && yy < H) ? t[yy * W + x] : 0;
                if (dilate) { if (m) v = 1; } else if (!m) v = 0;
            }
            o[y * W + x] = v;
        }
        return o;
    }

    /** Warna garis dari gambar asli (RGBA) -> heks gaya skill. Tanpa gambar berwarna: abu-abu. */
    function lineColor(rgb, pix) {
        if (!rgb) return '808080';
        const rs = [], gs = [], bs = [], step = Math.max(1, Math.floor(pix.length / 40));
        for (let k = 0; k < pix.length; k += step) { const p = pix[k] * 4; rs.push(rgb[p]); gs.push(rgb[p + 1]); bs.push(rgb[p + 2]); }
        const med = function (a) { a.sort(function (x, y) { return x - y; }); return a[a.length >> 1]; };
        const r = med(rs), g = med(gs), b = med(bs), mx = Math.max(r, g, b), mn = Math.min(r, g, b);
        if (mx - mn < 45) return (r + g + b) / 3 < 110 ? '333333' : '808080';
        if (r > 150 && g < 115 && b < 115) return 'FF0000';
        if (g > 100 && g > r + 25 && g >= b - 10) return '00B050';
        if (b > 110 && r < 120) return '1F4E9A';
        if (r > 100 && b > 100 && g < 100) return '7030A0';
        if (r > 170 && g > 110 && b < 90) return 'FFC000';
        return '808080';
    }

    /** Tangga: tumpukan >= 5 garis sejajar berjarak teratur 6-14 px dengan rentang sama (anak tangga). */
    function findStairs(lines) {
        const stairs = [], used = {};
        [['h', 'y'], ['v', 'x']].forEach(function (cfg) {
            const horiz = cfg[0] === 'h';
            const arr = lines.map(function (l, i) { return { l: l, i: i }; }).filter(function (o) {
                return horiz ? (o.l.pts[1] === o.l.pts[3]) : (o.l.pts[0] === o.l.pts[2]);
            }).sort(function (a, b) { return horiz ? (a.l.pts[1] - b.l.pts[1]) : (a.l.pts[0] - b.l.pts[0]); });
            const lo = function (o) { return horiz ? o.l.pts[0] : o.l.pts[1]; }, hi = function (o) { return horiz ? o.l.pts[2] : o.l.pts[3]; };
            const pos = function (o) { return horiz ? o.l.pts[1] : o.l.pts[0]; };
            for (let s = 0; s < arr.length; s++) {
                if (used[arr[s].i]) continue;
                const grp = [arr[s]];
                for (let t = s + 1; t < arr.length; t++) {
                    const last = grp[grp.length - 1], gp = pos(arr[t]) - pos(last);
                    if (gp > 15) break;
                    if (gp >= 6 && Math.abs(lo(arr[t]) - lo(grp[0])) <= 4 && Math.abs(hi(arr[t]) - hi(grp[0])) <= 4 && !used[arr[t].i]) {
                        if (grp.length >= 2) { const prev = pos(last) - pos(grp[grp.length - 2]); if (Math.abs(gp - prev) > 3) continue; }
                        grp.push(arr[t]);
                    }
                }
                // tangga nyata: >= 5 anak tangga berjarak >= 8 px, panjang anak tangga >= 40 px, dan kedalaman total >= 40 px
                const span = pos(grp[grp.length - 1]) - pos(grp[0]), tread = hi(grp[0]) - lo(grp[0]);
                if (grp.length >= 5 && span >= 40 && tread >= 40 && span / (grp.length - 1) >= 8) {
                    const gaps = []; for (let k = 1; k < grp.length; k++) gaps.push(pos(grp[k]) - pos(grp[k - 1]));
                    gaps.sort(function (a, b) { return a - b; });
                    const step = gaps[gaps.length >> 1], a0 = pos(grp[0]), a1 = pos(grp[grp.length - 1]), b0 = lo(grp[0]), b1 = hi(grp[0]);
                    const rect = horiz ? [b0, a0 - step, b1, a1] : [a0 - step, b0, a1, b1];
                    stairs.push({ outline: [[rect[0], rect[1]], [rect[2], rect[1]], [rect[2], rect[3]], [rect[0], rect[3]]],
                        treads: [{ rect: rect, axis: horiz ? 'y' : 'x', step: step }] });
                    grp.forEach(function (o) { used[o.i] = true; });
                }
            }
        });
        return { stairs: stairs, used: used };
    }

    /** Pembulatan/rotasi/offset akhir ala build_html.py untuk satu lantai. Elemen racks = [x1,y1,x2,y2,alamat,ukuran,...]. */
    function finalizeFloor(name, rotate, racks, fills, lines, texts, extra) {
        const every = racks.concat(fills, lines, texts, extra);
        let endY = -Infinity; every.forEach(function (i) { if (i[3] > endY) endY = i[3]; });
        every.forEach(function (i) {
            const x1 = i[0], y1 = i[1], x2 = i[2], y2 = i[3];
            if (rotate) { i[0] = endY - y2; i[1] = x1; i[2] = endY - y1; i[3] = x2; } else { i[0] = x1; i[1] = y1; i[2] = x2; i[3] = y2; }
        });
        let ox = Infinity, oy = Infinity;
        every.forEach(function (i) { if (i[0] < ox) ox = i[0]; if (i[1] < oy) oy = i[1]; });
        ox -= 4; oy -= 4;
        every.forEach(function (i) { const a = pyRound1(i[0] - ox), b = pyRound1(i[1] - oy), c = pyRound1(i[2] - ox), d = pyRound1(i[3] - oy); i[0] = a; i[1] = b; i[2] = c; i[3] = d; });
        const xywh = function (i) { return [i[0], i[1], pyRound1(i[2] - i[0]), pyRound1(i[3] - i[1])]; };
        let W = -Infinity, H = -Infinity;
        every.forEach(function (i) { if (i[2] > W) W = i[2]; if (i[3] > H) H = i[3]; });
        return {
            name: name, w: W + 4, h: H + 4,
            racks: racks.map(function (i) { return xywh(i).concat(i.slice(4)); }),
            fills: fills.map(function (i) { return xywh(i).concat(i.slice(4)); }),
            lines: lines,
            texts: texts.map(function (i) { return xywh(i).concat(i.slice(4)); })
        };
    }

    /**
     * Seluruh alur skill pada satu lantai hasil gambar.
     * p = { name, W, H, out, D, cells, rgb?, texts?:[{x,y,w,h,text}], rotate? }
     *   out = garis yang dipertahankan (hasil pembersihan), D = semua piksel gelap, cells = sel dari deteksi garis ASLI.
     * Hasil: { floor (data siap simpan/gambar), cal, counts, warnings } atau { error }.
     */
    function layoutFromImage(p) {
        const W = p.W, H = p.H, out = p.out, D = p.D;
        const ink = function (c) {
            let n = 0, t = 0;
            for (let y = c.y + 3; y < c.y + c.h - 3; y++) for (let x = c.x + 3; x < c.x + c.w - 3; x++) { t++; if (D[y * W + x]) n++; }
            return t ? n / t : 0;
        };
        const cl = classifyCells(p.cells, null, ink);
        if (!cl.cal) return { error: 'Ukuran rak tidak dapat diukur: terlalu sedikit sel berukuran seragam pada area ini.' };
        const cal = cl.cal, s = cal.scale, warnings = [];

        // dinding/kolom tebal -> fills; kotak bangunan = gabungan batang tebal panjang (sel di luar dinding bukan rak)
        const thick = boxMorph(boxMorph(out, W, H, 2, false), W, H, 2, true);
        // batang tebal = deretan lurus piksel tebal (L/U dipecah jadi batang); komponen berbentuk blok tidak dijadikan fill
        const bars = [];
        [true, false].forEach(function (horiz) {
            ccComponents(runMask(thick, W, H, 10, horiz), W, H).forEach(function (c) {
                const thin = Math.min(c.w, c.h);
                if (c.n >= 30 && Math.max(c.w, c.h) >= 12 && thin <= 14 && c.n / (c.w * c.h) >= 0.8) bars.push(c);
            });
        });
        // batas bangunan = dinding lurus PANJANG (>= 60% lebar/tinggi) pada hasil bersih; garis dimensi sudah terhapus di `out`.
        // Tiap sisi dinilai sendiri: dinding di separuh kiri/atas = batas kiri/atas, di separuh kanan/bawah = batas kanan/bawah.
        // Sisi tanpa dinding lurus (mis. dinding miring) tidak dipakai memotong.
        const hRun = runMask(out, W, H, Math.round(0.6 * W), true), vRun = runMask(out, W, H, Math.round(0.6 * H), false);
        let bx0 = -Infinity, by0 = -Infinity, bx1 = Infinity, by1 = Infinity;
        let lx = Infinity, rx = -Infinity, ty = Infinity, bYY = -Infinity;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            if (vRun[y * W + x]) { if (x < W / 2) { if (x < lx) lx = x; } else if (x > rx) rx = x; }
            if (hRun[y * W + x]) { if (y < H / 2) { if (y < ty) ty = y; } else if (y > bYY) bYY = y; }
        }
        if (isFinite(lx)) bx0 = lx;
        if (isFinite(rx)) bx1 = rx;
        if (isFinite(ty)) by0 = ty;
        if (isFinite(bYY)) by1 = bYY;
        const hasBuilding = isFinite(bx0) || isFinite(bx1) || isFinite(by0) || isFinite(by1);
        let racks = cl.racks;
        const outside = [];
        if (hasBuilding) {
            const before = racks.length;
            racks = racks.filter(function (r) {
                const cx = r.x + r.w / 2, cy = r.y + r.h / 2, inside = cx >= bx0 - 2 && cx <= bx1 + 2 && cy >= by0 - 2 && cy <= by1 + 2;
                if (!inside) outside.push(r);
                return inside;
            });
            if (racks.length < before) warnings.push((before - racks.length) + ' sel di luar dinding bangunan diabaikan.');
        }

        // footprint rak + fills untuk menyingkirkan garis yang sudah digambar sebagai rak/dinding
        const mask = new Uint8Array(W * H);
        function paint(x0, y0, x1, y1, pad) {
            for (let y = Math.max(0, Math.floor(y0 - pad)); y < Math.min(H, Math.ceil(y1 + pad)); y++)
                for (let x = Math.max(0, Math.floor(x0 - pad)); x < Math.min(W, Math.ceil(x1 + pad)); x++) mask[y * W + x] = 1;
        }
        racks.forEach(function (r) { paint(r.x, r.y, r.x + r.w, r.y + r.h, 2); });
        (p.texts || []).forEach(function (t) { paint(t.x, t.y, t.x + t.w, t.y + t.h, 3); });   // goresan huruf label bukan garis
        const fillsPx = [];
        bars.forEach(function (c) {
            const square = c.w <= 1.3 * cal.d && c.h <= 1.3 * cal.d;
            fillsPx.push({ x: c.x, y: c.y, w: c.w, h: c.h, color: square ? '222222' : '808080' });
            paint(c.x, c.y, c.x + c.w, c.y + c.h, 2);
        });

        // garis tersisa: hanya horizontal/vertikal (aturan skill), warna dari gambar asli, gaya dari ketebalan
        const rest = new Uint8Array(W * H);
        for (let i = 0; i < rest.length; i++) rest[i] = out[i] && !mask[i] ? 1 : 0;
        const linesPx = [];
        [[true, runMask(rest, W, H, 10, true)], [false, runMask(rest, W, H, 10, false)]].forEach(function (pair) {
            ccComponents(pair[1], W, H).forEach(function (c) {
                const horiz = pair[0], th = horiz ? c.h : c.w, len = horiz ? c.w : c.h;
                if (th > 7 || len < 10) return;
                const style = th >= 4 ? 'thick' : th >= 2 ? 'medium' : 'thin';
                const pts = horiz ? [c.x, c.y + Math.floor(th / 2), c.x + c.w, c.y + Math.floor(th / 2)] : [c.x + Math.floor(th / 2), c.y, c.x + Math.floor(th / 2), c.y + c.h];
                linesPx.push({ pts: pts, color: lineColor(p.rgb, c.pix), style: style });
            });
        });
        // garis ekstensi/leader di luar dinding bangunan dibuang (hanya pada sisi yang dindingnya diketahui)
        const M = 8;
        const outsideLine = function (l) {
            const x0 = Math.min(l.pts[0], l.pts[2]), x1 = Math.max(l.pts[0], l.pts[2]), y0 = Math.min(l.pts[1], l.pts[3]), y1 = Math.max(l.pts[1], l.pts[3]);
            return (isFinite(bx0) && x1 < bx0 - M) || (isFinite(bx1) && x0 > bx1 + M) || (isFinite(by0) && y1 < by0 - M) || (isFinite(by1) && y0 > by1 + M);
        };
        const dropped0 = linesPx.length;
        for (let i = linesPx.length - 1; i >= 0; i--) if (outsideLine(linesPx[i])) linesPx.splice(i, 1);
        // potongan pendek yang tidak menyentuh rak/dinding/garis lain (sisa garis ekstensi dimensi) dibuang
        const lab = new Int32Array(W * H);
        linesPx.forEach(function (l, i) {
            const x0 = Math.min(l.pts[0], l.pts[2]), x1 = Math.max(l.pts[0], l.pts[2]), y0 = Math.min(l.pts[1], l.pts[3]), y1 = Math.max(l.pts[1], l.pts[3]);
            for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (y >= 0 && y < H && x >= 0 && x < W) lab[y * W + x] = i + 1;
        });
        const touching = function (l, i) {
            const ends = [[l.pts[0], l.pts[1]], [l.pts[2], l.pts[3]]];
            for (let e = 0; e < 2; e++) for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
                const x = ends[e][0] + dx, y = ends[e][1] + dy;
                if (x < 0 || y < 0 || x >= W || y >= H) continue;
                if (mask[y * W + x] || (lab[y * W + x] && lab[y * W + x] !== i + 1)) return true;
            }
            return false;
        };
        const isolated = {};
        linesPx.forEach(function (l, i) {
            const len = Math.max(Math.abs(l.pts[2] - l.pts[0]), Math.abs(l.pts[3] - l.pts[1]));
            if (len < 2 * cal.d && !touching(l, i)) isolated[i] = true;
        });
        const prunedIso = Object.keys(isolated).length;
        for (let i = linesPx.length - 1; i >= 0; i--) if (isolated[i]) linesPx.splice(i, 1);
        if (dropped0 - linesPx.length > 0) warnings.push((dropped0 - linesPx.length) + ' garis di luar dinding / potongan menggantung dibuang (' + prunedIso + ' potongan pendek).');
        const st = findStairs(linesPx);
        const keepLines = linesPx.filter(function (_, i) { return !st.used[i]; });

        // satuan skill: 4ft = 36
        const sc = function (v) { return v * s; };
        const rackArr = racks.map(function (r) { return [sc(r.x), sc(r.y), sc(r.x + r.w), sc(r.y + r.h), '', r.size, r.kind]; });
        const fillArr = fillsPx.map(function (f) { return [sc(f.x), sc(f.y), sc(f.x + f.w), sc(f.y + f.h), f.color]; });
        const stairSpec = st.stairs.map(function (t) {
            return { outline: t.outline.map(function (q) { return [sc(q[0]), sc(q[1])]; }), treads: t.treads.map(function (r) { return { rect: r.rect.map(sc), axis: r.axis, step: sc(r.step) }; }) };
        });
        const lineArr = keepLines.map(function (l) { return [sc(l.pts[0]), sc(l.pts[1]), sc(l.pts[2]), sc(l.pts[3]), l.color, l.style]; })
            .concat(stairLines({ stairs: stairSpec }).map(function (l) { return [l.pts[0], l.pts[1], l.pts[2], l.pts[3], l.color, l.style]; }));
        const textArr = (p.texts || []).map(function (t) { return [sc(t.x), sc(t.y), sc(t.x + t.w), sc(t.y + t.h), t.text]; });
        if (!rackArr.length) return { error: 'Tidak ada rak yang dikenali.' };
        const rotate = p.rotate !== undefined ? p.rotate : H > 1.05 * W;
        const floor = finalizeFloor(p.name || 'Lantai', rotate, rackArr, fillArr, lineArr, textArr, []);
        return { floor: floor, cal: cal, counts: countRacks(racks), warnings: warnings, rotated: rotate, stairs: stairSpec.length, outside: outside, building: hasBuilding ? { x0: isFinite(bx0) ? bx0 : null, y0: isFinite(by0) ? by0 : null, x1: isFinite(bx1) ? bx1 : null, y1: isFinite(by1) ? by1 : null } : null };
    }

    /* ---------------------------------------------------------------------
       GAMBAR (gaya template skill: assets/denah_template.html -> build())
       Lapisan statis: fills abu-abu, garis berwarna (tebal 2,5 / lainnya 1), teks area (7, miring bila tinggi).
       Lapisan atas: potongan dinding hitam digepengkan abu-abu bertuliskan DINDING.
       Rak digambar oleh pemanggil (portal memberi warna status); renderFloorSvg = versi lengkap untuk pratinjau.
       --------------------------------------------------------------------- */
    function escXml(v) { return String(v === null || v === undefined ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    function hexOk(c) { return /^[0-9A-Fa-f]{6}$/.test(c) ? c : '808080'; }

    function staticLayerSvg(F) {
        let s = '';
        F.fills.forEach(function (f) { if (f[4] !== '000000') s += '<rect x="' + f[0] + '" y="' + f[1] + '" width="' + f[2] + '" height="' + f[3] + '" fill="#808080"/>'; });
        F.lines.forEach(function (l) { s += '<line x1="' + l[0] + '" y1="' + l[1] + '" x2="' + l[2] + '" y2="' + l[3] + '" stroke="#' + hexOk(l[4]) + '" stroke-width="' + (l[5] === 'thick' ? 2.5 : 1) + '"/>'; });
        F.texts.forEach(function (t) {
            const cx = t[0] + t[2] / 2, cy = t[1] + t[3] / 2;
            s += '<text x="' + cx + '" y="' + cy + '" text-anchor="middle" dominant-baseline="central" font-size="7" fill="#6b6b6b"' + (t[3] > t[2] * 1.3 ? ' transform="rotate(-90 ' + cx + ' ' + cy + ')"' : '') + '>' + escXml(t[4]) + '</text>';
        });
        return s;
    }

    function topLayerSvg(F) {
        let s = '';
        F.fills.forEach(function (f) {
            if (f[4] !== '000000') return;
            const x = f[0], y = f[1], w = f[2], h = f[3];
            const up = y >= 10 && y + h <= F.h - 10, W = up ? 7 : Math.max(w, 24), H = up ? 24 : 7;
            const X = up ? x + w - 7 : Math.max(0, Math.min(F.w - W, x + (w - W) / 2)), Y = up ? y + (h - H) / 2 : (y < F.h / 2 ? y : y + h - H);
            const cx = X + W / 2, cy = Y + H / 2;
            s += '<rect x="' + X + '" y="' + Y + '" width="' + W + '" height="' + H + '" fill="#808080"/>' +
                '<text x="' + cx + '" y="' + (cy + 1.6) + '" text-anchor="middle" font-family="Arial" font-size="4.5" font-weight="bold" fill="#fff"' + (up ? ' transform="rotate(-90 ' + cx + ' ' + cy + ')"' : '') + '>DINDING</text>';
        });
        return s;
    }

    function hatchDefs(id) {
        return '<defs><pattern id="' + id + '" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="1.5" height="4" fill="#d9d9d9"/></pattern></defs>';
    }

    /** Pratinjau lengkap satu lantai (tanpa status portal). */
    function renderFloorSvg(F, opts) {
        opts = opts || {};
        const z = opts.zoom || 2, id = opts.patId || 'hatch';
        let s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + F.w + ' ' + F.h + '" width="' + F.w * z + '" height="' + F.h * z + '">' + hatchDefs(id) + staticLayerSvg(F);
        F.racks.forEach(function (r) {
            const hatched = r[5] === '3ft';
            s += '<rect x="' + r[0] + '" y="' + r[1] + '" width="' + r[2] + '" height="' + r[3] + '" fill="' + (hatched ? 'url(#' + id + ')' : '#fff') + '" stroke="#333" stroke-width="0.6"/>';
            if (r[4]) s += '<text x="' + (r[0] + r[2] / 2) + '" y="' + (r[1] + r[3] / 2) + '" text-anchor="middle" dominant-baseline="central" font-size="5" font-weight="bold" font-family="Arial">' + escXml(r[4]) + '</text>';
        });
        return s + topLayerSvg(F) + '</svg>';
    }

    const api = { staticLayerSvg: staticLayerSvg, topLayerSvg: topLayerSvg, hatchDefs: hatchDefs, renderFloorSvg: renderFloorSvg, layoutFromImage: layoutFromImage, finalizeFloor: finalizeFloor, findStairs: findStairs, lineColor: lineColor, calibrate: calibrate, classifyCells: classifyCells, splitLong: splitLong, SKILL_UNITS: SKILL_UNITS, buildLayout: buildLayout, stairLines: stairLines, checkTable: checkTable, countRacks: countRacks, pyRound1: pyRound1, r1: r1 };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.LayoutSpec = api;
})(typeof window !== 'undefined' ? window : globalThis);
