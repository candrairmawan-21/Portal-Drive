/* ==========================================================================
   KONVERTER DENAH — PDF / GAMBAR  ->  KOTAK RAK BERSIH (dipakai menu Layout Toko)
   ==========================================================================
   Kenapa di browser: PDF denah umumnya GAMBAR/SCAN (tanpa teks, tanpa vektor),
   jadi OCR + regex di backend tidak menemukan alamat rak. Kotak rak harus
   dideteksi dari gambarnya. Backend hanya menyimpan hasilnya (sheet DENAH).

   Alur (modal layar penuh):
     1. Pilih AREA: tarik kotak di sekitar denah utama tiap lantai. Tabel ukuran,
        legenda, kop gambar, dan keterangan lain di luar area otomatis dibuang.
     2. Deteksi kotak rak -> tampil bersih (kotak saja, tanpa angka ukuran).
        Periksa: klik kotak = hapus/pulihkan, mode "Tambah" = tarik kotak baru.
     3. Simpan -> onSave(payload) milik maintenance.js (kirim ke backend).

   Algoritma deteksi (fungsi murni detect(), diuji di Node dan Chromium):
     gelap = piksel < ambang  ->  garis horizontal/vertikal = deretan piksel gelap
     >= L  ->  tebalkan 3x3  ->  sel tertutup = komponen "putih" yang bentuknya
     hampir persegi panjang (fill >= 0.9). Hatch/arsir diagonal tidak ikut sebagai
     garis, jadi kotak berarsir tetap terdeteksi. Gambar dirender ke lebar 2400 px
     agar parameter piksel konsisten antar toko.

   Satu-satunya yang diekspos: window.DenahConverter { open, detect }.
   ========================================================================== */
(function () {
    'use strict';

    /* ---------------------------------------------------------------------
       DETEKSI KOTAK (murni, tanpa DOM)
       --------------------------------------------------------------------- */
    const PRESETS = {
        normal: { thr: 215, L: 14 },
        tipis: { thr: 235, L: 12 },   // garis abu-abu/pudar (scan lemah)
        tebal: { thr: 185, L: 18 }    // garis tebal, abaikan arsiran/teks pudar
    };

    /**
     * @param {Uint8Array} gray  W*H, 0=hitam .. 255=putih
     * @returns {{x:number,y:number,w:number,h:number}[]} kotak (koordinat piksel area)
     */
    function detect(gray, W, H, o) {
        o = Object.assign({ thr: 215, L: 14, dil: 3, minSide: 9, minArea: 160, maxArea: 40000, fill: 0.9, maxAspect: 14 }, o || {});
        const N = W * H;
        const lines = new Uint8Array(N);

        // garis horizontal: deretan piksel gelap >= L
        for (let y = 0; y < H; y++) {
            const row = y * W;
            let run = 0;
            for (let x = 0; x <= W; x++) {
                if (x < W && gray[row + x] < o.thr) { run++; continue; }
                if (run >= o.L) for (let k = x - run; k < x; k++) lines[row + k] = 1;
                run = 0;
            }
        }
        // garis vertikal
        for (let x = 0; x < W; x++) {
            let run = 0;
            for (let y = 0; y <= H; y++) {
                if (y < H && gray[y * W + x] < o.thr) { run++; continue; }
                if (run >= o.L) for (let k = y - run; k < y; k++) lines[k * W + x] = 1;
                run = 0;
            }
        }
        // tebalkan (dilasi kotak, dipisah horizontal lalu vertikal)
        const r = (o.dil - 1) >> 1;
        const tmp = new Uint8Array(N);
        for (let y = 0; y < H; y++) {
            const row = y * W;
            for (let x = 0; x < W; x++) {
                if (!lines[row + x]) continue;
                const a = Math.max(0, x - r), b = Math.min(W - 1, x + r);
                for (let k = a; k <= b; k++) tmp[row + k] = 1;
            }
        }
        const thick = new Uint8Array(N);
        for (let x = 0; x < W; x++) {
            for (let y = 0; y < H; y++) {
                if (!tmp[y * W + x]) continue;
                const a = Math.max(0, y - r), b = Math.min(H - 1, y + r);
                for (let k = a; k <= b; k++) thick[k * W + x] = 1;
            }
        }

        // komponen putih (4-tetangga) -> sel tertutup
        const seen = new Uint8Array(N);
        const queue = new Int32Array(N);
        const out = [];
        for (let start = 0; start < N; start++) {
            if (thick[start] || seen[start]) continue;
            let head = 0, tail = 0;
            queue[tail++] = start; seen[start] = 1;
            let minx = W, maxx = 0, miny = H, maxy = 0, area = 0;
            while (head < tail) {
                const p = queue[head++];
                const px = p % W, py = (p - px) / W;
                area++;
                if (px < minx) minx = px; if (px > maxx) maxx = px;
                if (py < miny) miny = py; if (py > maxy) maxy = py;
                if (px > 0) { const q = p - 1; if (!thick[q] && !seen[q]) { seen[q] = 1; queue[tail++] = q; } }
                if (px < W - 1) { const q = p + 1; if (!thick[q] && !seen[q]) { seen[q] = 1; queue[tail++] = q; } }
                if (py > 0) { const q = p - W; if (!thick[q] && !seen[q]) { seen[q] = 1; queue[tail++] = q; } }
                if (py < H - 1) { const q = p + W; if (!thick[q] && !seen[q]) { seen[q] = 1; queue[tail++] = q; } }
            }
            const bw = maxx - minx + 1, bh = maxy - miny + 1;
            if (area < o.minArea || area > o.maxArea) continue;
            if (minx === 0 || miny === 0 || maxx === W - 1 || maxy === H - 1) continue; // menyentuh tepi = latar
            if (area / (bw * bh) < o.fill) continue;
            if (Math.min(bw, bh) < o.minSide || Math.max(bw, bh) / Math.min(bw, bh) > o.maxAspect) continue;
            out.push({ x: minx - r, y: miny - r, w: bw + 2 * r, h: bh + 2 * r });
        }
        return out;
    }

    /* ---------------------------------------------------------------------
       DETEKSI LANTAI OTOMATIS (v2 §3.4) — tiap "kotak besar" pada halaman = 1 lantai
       --------------------------------------------------------------------- */
    /**
     * @param {Uint8Array} gray  halaman penuh W*H (0=hitam..255=putih)
     * @returns {{x:number,y:number,w:number,h:number}[]} area lantai (piksel halaman), urut kiri->kanan lalu atas->bawah
     */
    function detectFloors(gray, W, H, o) {
        o = o || {};
        const thr = o.thr || 215, grow = o.grow || 3;
        const w2 = Math.ceil(W / 2), h2 = Math.ceil(H / 2);
        // 1) hanya GARIS LURUS panjang yang dihitung, bukan semua piksel gelap: teks/label di celah antar-lantai
        //    (mis. "NEW HEBEL WALL") bisa menyambungkan dua lantai bila ikut dihitung. Arah: H, V, dan DIAGONAL
        //    (dinding serong seperti WINDOW DISPLAY memutus kontur bila diagonal tidak dihitung). Garis tipis/putus-putus:
        //    gelap ditebalkan 1 px (bridge) sebelum dihitung. Lalu perkecil 2x (ada garis di blok 2x2 -> 1) supaya cepat.
        const L = o.L || 40;
        let D = new Uint8Array(W * H);
        for (let i = 0; i < D.length; i++) D[i] = gray[i] < thr ? 1 : 0;
        if (o.bridge) D = sqMorph(D, W, H, 1, true);     // opsional (mode sensitif): menyambung garis putus 1 px
        const Lrun = o.bridge ? L + 2 : L;
        const m = new Uint8Array(w2 * h2);
        [[1, 0], [0, 1], [1, 1], [-1, 1]].forEach(function (dir) {
            const r = runsMask(D, W, H, dir[0] && dir[1] ? Math.round(Lrun * 0.8) : Lrun, dir[0], dir[1]);
            for (let y = 0; y < H; y++) { const row = y * W, orow = (y >> 1) * w2; for (let x = 0; x < W; x++) if (r[row + x]) m[orow + (x >> 1)] = 1; }
        });
        // 2) tebalkan (persegi (2*grow+1)), dua lintasan
        const tmp = new Uint8Array(w2 * h2), d = new Uint8Array(w2 * h2);
        for (let y = 0; y < h2; y++) {
            const row = y * w2;
            for (let x = 0; x < w2; x++) {
                let v = 0;
                for (let k = -grow; k <= grow && !v; k++) { const xx = x + k; if (xx >= 0 && xx < w2 && m[row + xx]) v = 1; }
                tmp[row + x] = v;
            }
        }
        for (let x = 0; x < w2; x++) {
            for (let y = 0; y < h2; y++) {
                let v = 0;
                for (let k = -grow; k <= grow && !v; k++) { const yy = y + k; if (yy >= 0 && yy < h2 && tmp[yy * w2 + x]) v = 1; }
                d[y * w2 + x] = v;
            }
        }
        // 3) komponen terhubung (8 tetangga) -> bbox
        const lab = new Uint8Array(w2 * h2), stack = new Int32Array(w2 * h2), boxes = [];
        for (let s0 = 0; s0 < w2 * h2; s0++) {
            if (!d[s0] || lab[s0]) continue;
            let sp = 0, x0 = w2, y0 = h2, x1 = 0, y1 = 0;
            stack[sp++] = s0; lab[s0] = 1;
            while (sp) {
                const p = stack[--sp], x = p % w2, y = (p - x) / w2;
                if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
                for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
                    const nx = x + dx, ny = y + dy;
                    if (nx < 0 || ny < 0 || nx >= w2 || ny >= h2) continue;
                    const q = ny * w2 + nx;
                    if (d[q] && !lab[q]) { lab[q] = 1; stack[sp++] = q; }
                }
            }
            boxes.push({ x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 });
        }
        // 3b) komponen yang hampir seluruhnya berada di dalam komponen lain = bagian dari denah yang sama (mis. blok isi denah)
        const inside = function (a, c) {
            const ix = Math.max(0, Math.min(a.x + a.w, c.x + c.w) - Math.max(a.x, c.x)), iy = Math.max(0, Math.min(a.y + a.h, c.y + c.h) - Math.max(a.y, c.y));
            return ix * iy >= 0.85 * a.w * a.h;
        };
        const bigOnes = boxes.filter(function (b, i) { return !boxes.some(function (c, j) { return j !== i && c.w * c.h > b.w * b.h && inside(b, c) && c.w < 0.9 * w2 && c.h < 0.9 * h2; }); });
        boxes.length = 0; bigOnes.forEach(function (b) { boxes.push(b); });
        // 4) buang bingkai halaman / kop gambar (hampir selebar atau setinggi halaman)
        let cand = boxes.filter(function (b) { return b.w < 0.9 * w2 && b.h < 0.9 * h2; });
        // 5) pertahankan yang cukup besar dibanding yang terbesar (tabel & legenda jauh lebih kecil)
        let biggest = 0;
        cand.forEach(function (b) { biggest = Math.max(biggest, b.w * b.h); });
        if (o.mode === 'tables') cand = cand.filter(function (b) { return b.w * b.h < 0.35 * biggest && b.w * b.h >= 0.015 * w2 * h2 && b.w >= 60 && b.h >= 40; });   // tabel/legenda
        else cand = cand.filter(function (b) { return b.w * b.h >= 0.35 * biggest; });
        // 6) kembali ke piksel halaman + sedikit ruang, urut baca
        const pad = 12;
        let out = cand.map(function (b) {
            const x = Math.max(0, b.x * 2 - grow * 2 - pad), y = Math.max(0, b.y * 2 - grow * 2 - pad);
            const x2 = Math.min(W, (b.x + b.w) * 2 + grow * 2 + pad), y2 = Math.min(H, (b.y + b.h) * 2 + grow * 2 + pad);
            return { x: x, y: y, w: x2 - x, h: y2 - y };
        });
        out.sort(function (a, b) {
            const sameRow = Math.abs((a.y + a.h / 2) - (b.y + b.h / 2)) < 0.5 * Math.min(a.h, b.h);
            return sameRow ? a.x - b.x : a.y - b.y;
        });
        return out;
    }

    /* ---------------------------------------------------------------------
       PEMBERSIHAN GARIS BERANGKA (v2 §3.2) — port dari prototipe Python (proto/clean_proto2.py)
       Aturan pemilik: pertahankan semua garis tanpa angka; hapus HANYA teks dan garis yang
       berangka/berhuruf (garis dimensi/leader) + tick/panah di ujungnya; arsiran utuh;
       blok teks terlindungi (UTILITY, CCTV ROOM) tidak boleh berubah satu piksel pun.
       Semua fungsi murni (tanpa DOM) -> diuji di Node (module.exports).
       --------------------------------------------------------------------- */
    const PROTECT_WORDS = ['UTILITY', 'CCTV'];

    function pyRound(x) {          // pembulatan "bankers" seperti Python/numpy, agar paritas dengan prototipe
        const f = Math.floor(x), d = x - f;
        if (d < 0.5) return f;
        if (d > 0.5) return f + 1;
        return f % 2 === 0 ? f : f + 1;
    }

    function otsuThreshold(gray) {
        const hist = new Float64Array(256);
        for (let i = 0; i < gray.length; i++) hist[gray[i]]++;
        const total = gray.length;
        let sum = 0;
        for (let t = 0; t < 256; t++) sum += t * hist[t];
        let sumB = 0, wB = 0, best = -1, thr = 0;
        for (let t = 0; t < 256; t++) {
            wB += hist[t];
            if (!wB) continue;
            const wF = total - wB;
            if (!wF) break;
            sumB += t * hist[t];
            const mB = sumB / wB, mF = (sum - sumB) / wF;
            const between = wB * wF * (mB - mF) * (mB - mF);
            if (between > best) { best = between; thr = t; }
        }
        return thr;
    }

    /** Pembukaan dengan garis lurus = gabungan semua deretan gelap >= L sepanjang arah (dx,dy). */
    function runsMask(D, W, H, L, dx, dy) {
        const out = new Uint8Array(W * H);
        for (let y = 0; y < H; y++) {
            for (let x = 0; x < W; x++) {
                if (!D[y * W + x]) continue;
                const px = x - dx, py = y - dy;
                if (px >= 0 && px < W && py >= 0 && py < H && D[py * W + px]) continue; // bukan awal deretan
                let n = 0, cx = x, cy = y;
                while (cx >= 0 && cx < W && cy < H && D[cy * W + cx]) { n++; cx += dx; cy += dy; }
                if (n >= L) { cx = x; cy = y; for (let k = 0; k < n; k++) { out[cy * W + cx] = 1; cx += dx; cy += dy; } }
            }
        }
        return out;
    }

    /** Dilasi/erosi persegi (2r+1); piksel di luar gambar diabaikan. */
    function sqMorph(src, W, H, r, isMax) {
        const tmp = new Uint8Array(W * H), out = new Uint8Array(W * H);
        for (let y = 0; y < H; y++) {
            for (let x = 0; x < W; x++) {
                let v = isMax ? 0 : 1;
                for (let k = -r; k <= r; k++) {
                    const xx = x + k;
                    if (xx < 0 || xx >= W) continue;
                    const q = src[y * W + xx];
                    if (isMax ? q : !q) { v = isMax ? 1 : 0; break; }
                }
                tmp[y * W + x] = v;
            }
        }
        for (let x = 0; x < W; x++) {
            for (let y = 0; y < H; y++) {
                let v = isMax ? 0 : 1;
                for (let k = -r; k <= r; k++) {
                    const yy = y + k;
                    if (yy < 0 || yy >= H) continue;
                    const q = tmp[yy * W + x];
                    if (isMax ? q : !q) { v = isMax ? 1 : 0; break; }
                }
                out[y * W + x] = v;
            }
        }
        return out;
    }

    /** Komponen terhubung. Mengembalikan label per piksel dan statistik (bbox, luas). */
    function ccLabel(mask, W, H, eight) {
        const lab = new Int32Array(W * H), stack = new Int32Array(W * H), st = [null];
        let id = 0;
        for (let s0 = 0; s0 < W * H; s0++) {
            if (!mask[s0] || lab[s0]) continue;
            id++;
            let sp = 0, x0 = W, y0 = H, x1 = 0, y1 = 0, a = 0;
            stack[sp++] = s0; lab[s0] = id;
            while (sp) {
                const p = stack[--sp], x = p % W, y = (p - x) / W;
                a++;
                if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
                for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
                    if (!dx && !dy) continue;
                    if (!eight && dx && dy) continue;
                    const nx = x + dx, ny = y + dy;
                    if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
                    const q = ny * W + nx;
                    if (mask[q] && !lab[q]) { lab[q] = id; stack[sp++] = q; }
                }
            }
            st.push({ x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, a: a });
        }
        return { lab: lab, st: st, n: id };
    }

    /** Sisi pendek/panjang persegi panjang berluas minimum (setara cv2.minAreaRect) dari titik-titik piksel. */
    function minAreaRectSides(pts) {
        if (pts.length < 3) return { lo: 0, hi: pts.length === 2 ? Math.hypot(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]) : 0, area: 0 };
        const P = pts.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
        const cross = function (o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); };
        const lower = [], upper = [];
        P.forEach(function (p) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop(); lower.push(p); });
        for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop(); upper.push(p); }
        lower.pop(); upper.pop();
        const hull = lower.concat(upper);
        if (hull.length < 3) {   // semua titik segaris
            const a = P[0], b = P[P.length - 1];
            return { lo: 0, hi: Math.hypot(a[0] - b[0], a[1] - b[1]), area: 0 };
        }
        let best = null;
        for (let i = 0; i < hull.length; i++) {
            const a = hull[i], b = hull[(i + 1) % hull.length];
            const ex = b[0] - a[0], ey = b[1] - a[1], len = Math.hypot(ex, ey);
            if (!len) continue;
            const ux = ex / len, uy = ey / len;
            let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
            for (let j = 0; j < hull.length; j++) {
                const u = hull[j][0] * ux + hull[j][1] * uy, v = -hull[j][0] * uy + hull[j][1] * ux;
                if (u < minU) minU = u; if (u > maxU) maxU = u; if (v < minV) minV = v; if (v > maxV) maxV = v;
            }
            const w = maxU - minU, h = maxV - minV, area = w * h;
            if (!best || area < best.area) best = { lo: Math.min(w, h), hi: Math.max(w, h), area: area };
        }
        return best || { lo: 0, hi: 0, area: 0 };
    }

    /** Glyph (angka/huruf) -> blok teks, plus topeng garis panjang M dan topeng arsiran. */
    function glyphBlocks(gray, W, H, thr) {
        const N = W * H, D = new Uint8Array(N);
        for (let i = 0; i < N; i++) D[i] = gray[i] < thr ? 1 : 0;
        const Lh = runsMask(D, W, H, 24, 1, 0), Lv = runsMask(D, W, H, 24, 0, 1), M = new Uint8Array(N);
        for (let i = 0; i < N; i++) M[i] = Lh[i] | Lv[i];
        const Md = sqMorph(M, W, H, 1, true), R = new Uint8Array(N);
        for (let i = 0; i < N; i++) R[i] = D[i] && !Md[i] ? 1 : 0;
        // topeng arsiran: banyak goresan diagonal panjang sejajar
        const d1 = runsMask(D, W, H, 19, 1, 1), d2 = runsMask(D, W, H, 19, -1, 1), dg = new Uint8Array(N);
        for (let i = 0; i < N; i++) dg[i] = d1[i] | d2[i];
        const hatch = sqMorph(sqMorph(sqMorph(dg, W, H, 1, true), W, H, 5, true), W, H, 5, false);

        const cc = ccLabel(R, W, H, true), gl = [];
        for (let i = 1; i <= cc.n; i++) {
            const c = cc.st[i];
            if (Math.max(c.w, c.h) < 6 || Math.max(c.w, c.h) > 52 || c.a < 8) continue;
            const pts = [];
            for (let y = c.y; y < c.y + c.h; y++) for (let x = c.x; x < c.x + c.w; x++) if (cc.lab[y * W + x] === i) pts.push([x, y]);
            const r = minAreaRectSides(pts);
            if (r.hi > 44 || r.lo < 3.5) continue;                 // goresan tipis 1-2 px = arsiran/garis, bukan huruf
            const fill = c.a / Math.max(1, r.area);
            if (fill < 0.25) continue;
            let hs = 0;
            for (let y = c.y; y < c.y + c.h; y++) for (let x = c.x; x < c.x + c.w; x++) hs += hatch[y * W + x];
            if (hs / (c.w * c.h) >= 0.5) continue;                 // di dalam arsiran
            gl.push({ x: c.x, y: c.y, w: c.w, h: c.h, a: c.a, fill: fill, lo: r.lo, hi: r.hi });
        }
        // kelompokkan glyph berdekatan (bbox digelembungkan 6 px)
        const gm = new Uint8Array(N);
        gl.forEach(function (q) {
            const x0 = Math.max(0, q.x - 6), x1 = Math.min(W - 1, q.x + q.w + 6), y0 = Math.max(0, q.y - 6), y1 = Math.min(H - 1, q.y + q.h + 6);
            for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) gm[y * W + x] = 1;
        });
        const gc = ccLabel(gm, W, H, true), groups = {};
        gl.forEach(function (q) {
            const id = gc.lab[(q.y + (q.h >> 1)) * W + q.x + (q.w >> 1)];
            if (id) (groups[id] = groups[id] || []).push(q);
        });
        const blocks = [];
        Object.keys(groups).forEach(function (k) {
            const mem = groups[k];
            if (mem.length < 2) {                                  // 1 glyph: hanya bila padat & seukuran teks (angka yang menyatu)
                const q = mem[0];
                if (!(q.fill >= 0.45 && q.lo >= 6 && q.hi >= 14)) return;
            }
            let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, cx = 0, cy = 0;
            mem.forEach(function (m) {
                x0 = Math.min(x0, m.x); x1 = Math.max(x1, m.x + m.w); y0 = Math.min(y0, m.y); y1 = Math.max(y1, m.y + m.h);
                cx += m.x + m.w / 2; cy += m.y + m.h / 2;
            });
            cx /= mem.length; cy /= mem.length;
            let dx, dy;
            if (mem.length > 1) {                                  // arah teks = sumbu utama sebaran pusat glyph (PCA)
                let sxx = 0, syy = 0, sxy = 0;
                mem.forEach(function (m) { const a = m.x + m.w / 2 - cx, b = m.y + m.h / 2 - cy; sxx += a * a; syy += b * b; sxy += a * b; });
                const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
                dx = Math.cos(ang); dy = Math.sin(ang);
            } else { dx = mem[0].w >= mem[0].h ? 1 : 0; dy = mem[0].w >= mem[0].h ? 0 : 1; }
            let ext = 0, mw = 0;
            mem.forEach(function (m) { ext = Math.max(ext, Math.abs((m.x + m.w / 2 - cx) * dx + (m.y + m.h / 2 - cy) * dy)); mw = Math.max(mw, m.w); });
            blocks.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0, n: mem.length, cx: cx, cy: cy, dx: dx, dy: dy, half: ext + mw / 2 + 1, mem: mem });
        });
        return { D: D, M: M, hatch: hatch, blocks: blocks };
    }

    function rectsOverlap(b, r) { return b.x < r.x + r.w && b.x + b.w > r.x && b.y < r.y + r.h && b.y + b.h > r.y; }

    function cleanPass(gray, W, H, thr, protect) {
        const g = glyphBlocks(gray, W, H, thr), D = g.D, M = g.M, hatch = g.hatch, N = W * H;
        const out = D.slice(), del = new Uint8Array(N);
        const text = g.blocks.filter(function (b) { return !(protect || []).some(function (r) { return rectsOverlap(b, r); }); });
        // 1) hapus teks (piksel gelap bukan garis panjang, bukan arsiran)
        text.forEach(function (b) {
            const x0 = Math.max(0, b.x - 2), y0 = Math.max(0, b.y - 2), x1 = Math.min(W, b.x + b.w + 3), y1 = Math.min(H, b.y + b.h + 3);
            for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * W + x; if (!M[i] && !hatch[i]) out[i] = 0; }
        });
        // 2) telusuri & hapus garis dari kedua ujung tiap blok teks
        text.forEach(function (b) {
            let dx = b.dx, dy = b.dy; const ln = Math.hypot(dx, dy); dx /= ln; dy /= ln;
            let nx = -dy, ny = dx;
            if (Math.abs(dy) < 0.2) { dx = 1; dy = 0; nx = 0; ny = 1; }
            else if (Math.abs(dx) < 0.2) { dx = 0; dy = 1; nx = 1; ny = 0; }
            [1, -1].forEach(function (sgn) {
                let t = b.half, gap = 0, started = false, steps = 0;
                while (steps < 2500) {
                    const px = pyRound(b.cx + sgn * dx * t), py = pyRound(b.cy + sgn * dy * t);
                    if (px < 1 || py < 1 || px >= W - 1 || py >= H - 1) break;
                    const prof = [];
                    for (let o = -5; o <= 5; o++) {
                        const yy = pyRound(py + ny * o), xx = pyRound(px + nx * o);
                        prof.push(yy >= 0 && yy < H && xx >= 0 && xx < W ? D[yy * W + xx] : 0);
                    }
                    const dark = prof[4] || prof[5] || prof[6];
                    const side = prof[0] + prof[1] + prof[2] + prof[8] + prof[9] + prof[10];
                    const cross = side >= 4 && dark;
                    if (dark) {
                        if (!cross) {
                            for (let o = -1; o <= 1; o++) {
                                const qx = pyRound(px + nx * o), qy = pyRound(py + ny * o);
                                if (qy >= 0 && qy < H && qx >= 0 && qx < W) { const q = qy * W + qx; if (out[q] && !hatch[q]) { out[q] = 0; del[q] = 1; } }
                            }
                        }
                        gap = 0; started = true;
                    } else {
                        gap++;
                        if (gap > (started ? 3 : 10)) break;
                    }
                    t++; steps++;
                }
            });
        });
        // 3) tick/panah kecil yang menempel ujung garis terhapus
        const dl = sqMorph(del, W, H, 3, true), cc = ccLabel(out, W, H, true);
        const kill = new Uint8Array(cc.n + 1);
        for (let i = 1; i <= cc.n; i++) if (Math.max(cc.st[i].w, cc.st[i].h) <= 14) kill[i] = 2;
        for (let i = 0; i < N; i++) { const l = cc.lab[i]; if (l && kill[l] === 2 && dl[i]) kill[l] = 1; }
        for (let i = 0; i < N; i++) { const l = cc.lab[i]; if (l && kill[l] === 1) { out[i] = 0; del[i] = 1; } }
        return { D: D, out: out, del: del, blocks: text, allBlocks: g.blocks };
    }

    /**
     * Bersihkan satu lantai. gray = piksel area lantai (W*H). opts.protect = [{x,y,w,h}] blok teks terlindungi
     * (hasil OCR, lihat findProtectedRects). Mengembalikan:
     *  out  = 1 piksel dipertahankan (garis hitam), removed = 1 piksel yang dihapus (merah di pratinjau),
     *  blocks = blok teks yang dihapus (untuk alat Teks), D = gelap asli.
     */
    /** Sensitivitas garis = tambahan ambang gelap di atas ambang normal (Otsu+30, 190-235). Garis tipis/pudar butuh yang lebih tinggi. */
    const SENS_ADD = { normal: 0, tinggi: 16, maksimum: 28 };
    function lineThresholds(gray, sens) {
        const base = Math.min(235, Math.max(190, otsuThreshold(gray) + 30));
        return { base: base, thr: Math.min(245, base + (SENS_ADD[sens] || 0)) };
    }

    function analyzeFloor(gray, W, H, opts) {
        opts = opts || {};
        const lt = lineThresholds(gray, opts.sens);
        const thr = opts.thr || lt.thr;
        let r = cleanPass(gray, W, H, thr, opts.protect);
        const D0 = r.D, N = W * H;
        let out = r.out, total = r.blocks.slice(), per = [r.blocks.length];
        const lineDel = r.del.slice();
        const passes = opts.passes || 3;
        for (let p = 1; p < passes; p++) {
            const g2 = new Uint8Array(N);
            for (let i = 0; i < N; i++) g2[i] = out[i] ? 0 : 255;
            const r2 = cleanPass(g2, W, H, 128, opts.protect);
            per.push(r2.blocks.length);
            if (!r2.blocks.length) break;
            out = r2.out; total = total.concat(r2.blocks);
            for (let i = 0; i < N; i++) if (r2.del[i]) lineDel[i] = 1;
        }
        const removed = new Uint8Array(N), textDel = new Uint8Array(N);
        for (let i = 0; i < N; i++) {
            removed[i] = D0[i] && !out[i] ? 1 : 0;
            textDel[i] = removed[i] && !lineDel[i] ? 1 : 0;
        }
        // piksel teks terhapus per blok (untuk alat Teks: pertahankan/hapus satu blok)
        const blocks = total.map(function (b) {
            const idx = [], x0 = Math.max(0, b.x - 2), y0 = Math.max(0, b.y - 2), x1 = Math.min(W, b.x + b.w + 3), y1 = Math.min(H, b.y + b.h + 3);
            for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (textDel[y * W + x]) idx.push(y * W + x);
            return { x: b.x, y: b.y, w: b.w, h: b.h, n: b.n, idx: idx };
        });
        // gelap pada ambang NORMAL: dipakai membaca arsir. Ambang tinggi (garis tipis) menebalkan arsir sampai menjadi blok gelap.
        let Dbase = D0;
        if (thr > lt.base) { Dbase = new Uint8Array(N); for (let i = 0; i < N; i++) Dbase[i] = gray[i] < lt.base ? 1 : 0; }
        return { thr: thr, base: lt.base, sens: opts.sens || 'normal', D: D0, Dbase: Dbase, out: out, removed: removed, lineDel: lineDel, textDel: textDel, blocks: blocks, passes: per };
    }

    /* ---------------------------------------------------------------------
       ALAT KOREKSI (v2 §3.2 butir 6): Pulihkan garis merah, Hapus garis hitam, Teks, Urungkan.
       Semua operasi atas status `cs` (createCleanState) dan dapat dibatalkan.
       --------------------------------------------------------------------- */
    /** Tarik garis manual (langkah 3): pratinjau saat ditarik, ditambahkan saat dilepas. */
    function bindLineTool(ov, disp, c) {
        let a = null, prev = null;
        const at = function (e) { const b = ov.getBoundingClientRect(); return { x: (e.clientX - b.left) / disp, y: (e.clientY - b.top) / disp, px: e.clientX - b.left, py: e.clientY - b.top }; };
        ov.style.cursor = 'crosshair';
        ov.addEventListener('pointerdown', function (e) {
            a = at(e); ov.setPointerCapture(e.pointerId);
            prev = document.createElement('div');
            prev.style.cssText = 'position:absolute;height:2px;transform-origin:0 50%;pointer-events:none;left:' + a.px + 'px;top:' + a.py + 'px;width:0';
            prev.className = 'bg-slate-900';
            ov.appendChild(prev);
        });
        ov.addEventListener('pointermove', function (e) {
            if (!a) return;
            const p = at(e), dx = p.px - a.px, dy = p.py - a.py;
            prev.style.width = Math.hypot(dx, dy) + 'px';
            prev.style.transform = 'rotate(' + Math.atan2(dy, dx) + 'rad)';
        });
        ov.addEventListener('pointerup', function (e) {
            if (!a) return;
            const p = at(e), s0 = a; a = null;
            if (Math.hypot(p.px - s0.px, p.py - s0.py) < 5) { prev.remove(); return; }
            const res = addLine(c.cs, s0.x, s0.y, p.x, p.y);
            S.hint = res.ok ? '' : 'Garis tidak ditambahkan' + (res.reason ? ': ' + res.reason : '.');
            renderStage(); renderSide();
        });
    }
    function createCleanState(res, W, H) {
        const N = W * H, lab = new Int32Array(N);
        const cc = ccLabel(res.lineDel, W, H, true);
        for (let i = 0; i < N; i++) lab[i] = cc.lab[i];
        return {
            W: W, H: H, D: res.D, Dbase: res.Dbase, sens: res.sens, out: res.out.slice(), lab: lab, nextUnit: cc.n + 1, textDel: res.textDel, lineDel: res.lineDel,
            blocks: res.blocks.map(function (b) { return { x: b.x, y: b.y, w: b.w, h: b.h, n: b.n, idx: b.idx, restored: false }; }),
            protectRects: [], undo: []
        };
    }

    /** Piksel terdekat (jarak <= r) yang memenuhi pred; null bila tak ada. */
    function nearestPixel(cs, x, y, r, pred) {
        const W = cs.W, H = cs.H;
        x = Math.round(x); y = Math.round(y);
        let best = -1, bd = Infinity;
        for (let yy = Math.max(0, y - r); yy <= Math.min(H - 1, y + r); yy++) {
            for (let xx = Math.max(0, x - r); xx <= Math.min(W - 1, x + r); xx++) {
                const d = (xx - x) * (xx - x) + (yy - y) * (yy - y);
                if (d <= r * r && d < bd && pred(yy * W + xx)) { bd = d; best = yy * W + xx; }
            }
        }
        return best;
    }

    /** Pulihkan: seluruh unit garis merah (komponen terhubung piksel garis terhapus) di dekat titik; teks TIDAK ikut. */
    function restoreAt(cs, x, y, r) {
        const p = nearestPixel(cs, x, y, r || 6, function (i) { return cs.lab[i] > 0 && !cs.out[i]; });
        if (p < 0) return { ok: false, n: 0 };
        const id = cs.lab[p], idx = [];
        for (let i = 0; i < cs.lab.length; i++) if (cs.lab[i] === id && !cs.out[i]) idx.push(i);
        idx.forEach(function (i) { cs.out[i] = 1; });
        cs.undo.push({ kind: 'restore', idx: idx });
        return { ok: true, n: idx.length };
    }

    /** Panjang deretan piksel (arah horizontal/vertikal) yang melalui tiap piksel; 0 bila bukan piksel garis. */
    function runLengths(mask, W, H, vertical) {
        const out = new Uint16Array(W * H), A = vertical ? H : W, B = vertical ? W : H;
        for (let b = 0; b < B; b++) {
            let a = 0;
            while (a < A) {
                const at = function (k) { return vertical ? k * W + b : b * W + k; };
                if (!mask[at(a)]) { a++; continue; }
                let e = a;
                while (e < A && mask[at(e)]) e++;
                for (let k = a; k < e; k++) out[at(k)] = Math.min(65535, e - a);
                a = e;
            }
        }
        return out;
    }

    /**
     * Hapus garis: seluruh garis lurus (H/V) yang dilalui titik klik, atau — bila bukan garis lurus —
     * komponen terhubung bentuk non-lurus (miring/busur/arsiran). Piksel persilangan dengan garis tegak-lurus
     * (deretan tegak-lurus >= 2x tebal garis + 6) tidak dihapus, supaya garis yang bersilangan tetap utuh.
     */
    function deleteAt(cs, x, y, r) {
        const W = cs.W, H = cs.H, out = cs.out;
        const p = nearestPixel(cs, x, y, r || 6, function (i) { return out[i]; });
        if (p < 0) return { ok: false, n: 0 };
        const px = p % W, py = (p - px) / W, L = 12;
        const hr = runLengths(out, W, H, false), vr = runLengths(out, W, H, true);
        const flood = function (allow, limit) {
            const seen = new Set([p]), st = [p], res = [];
            while (st.length) {
                const q = st.pop(); res.push(q);
                const qx = q % W, qy = (q - qx) / W;
                for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
                    const nx = qx + dx, ny = qy + dy;
                    if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
                    const nq = ny * W + nx;
                    if (!seen.has(nq) && out[nq] && allow(nq, nx, ny)) { seen.add(nq); st.push(nq); }
                }
                if (res.length > limit) break;
            }
            return res;
        };
        let idx;
        // arah garis: deretan lebih panjang melalui titik; tebal = deretan tegak-lurus di titik itu
        const horiz = hr[p] >= vr[p];
        const along = horiz ? hr[p] : vr[p], thick = horiz ? vr[p] : hr[p];
        if (along >= L && thick <= 14) {
            const crossLen = 2 * thick + 6, band = Math.max(3, thick);
            // telusuri melewati persilangan (agar garis di seberangnya ikut), tetapi piksel persilangan tidak dihapus
            const run = flood(function (q, nx, ny) {
                return horiz ? (hr[q] >= L && Math.abs(ny - py) <= band) : (vr[q] >= L && Math.abs(nx - px) <= band);
            }, 80000);
            idx = run.filter(function (q) { return horiz ? vr[q] < crossLen : hr[q] < crossLen; });
        } else {
            const hv = new Uint8Array(W * H);
            for (let i = 0; i < hv.length; i++) hv[i] = (hr[i] >= L || vr[i] >= L) ? 1 : 0;
            const hvd = sqMorph(hv, W, H, 1, true);
            idx = flood(function (q) { return !hvd[q]; }, 6000);
        }
        if (!idx.length) idx = [p];
        const id = cs.nextUnit++;
        idx.forEach(function (i) { out[i] = 0; cs.lab[i] = id; });
        cs.undo.push({ kind: 'delete', idx: idx, unit: id });
        return { ok: true, n: idx.length };
    }

    /** Alat Teks: klik di dalam bbox blok teks yang dihapus (-> dipertahankan) atau yang sudah dipertahankan (-> dihapus lagi). */
    function toggleTextAt(cs, x, y) {
        for (let k = cs.blocks.length - 1; k >= 0; k--) {
            const b = cs.blocks[k];
            if (x >= b.x - 3 && x <= b.x + b.w + 3 && y >= b.y - 3 && y <= b.y + b.h + 3) {
                const restore = !b.restored;
                b.idx.forEach(function (i) { cs.out[i] = restore ? 1 : 0; });
                b.restored = restore;
                cs.undo.push({ kind: 'text', block: k });
                return { ok: true, restored: restore, n: b.idx.length };
            }
        }
        return { ok: false, n: 0 };
    }

    /**
     * Tambah garis manual (garis yang hilang/pudar di hasil scan). Titik awal-akhir dalam piksel area lantai.
     * snap (bawaan) meluruskan garis yang hampir H/V (<= 8 derajat). Tebal 2 px. Hanya piksel yang belum hitam dicatat (supaya urungkan tepat).
     */
    function addLine(cs, x0, y0, x1, y1, opts) {
        opts = opts || {};
        const W = cs.W, H = cs.H;
        let ax = Math.round(x0), ay = Math.round(y0), bx = Math.round(x1), by = Math.round(y1);
        const dx0 = Math.abs(bx - ax), dy0 = Math.abs(by - ay);
        if (Math.max(dx0, dy0) < 4) return { ok: false, n: 0, reason: 'terlalu pendek' };
        if (opts.snap !== false) {
            if (dx0 <= 0.14 * dy0) bx = ax;          // hampir tegak -> tegak
            else if (dy0 <= 0.14 * dx0) by = ay;     // hampir mendatar -> mendatar
        }
        const idx = [];
        const put = function (x, y) {
            if (x < 0 || y < 0 || x >= W || y >= H) return;
            const i = y * W + x;
            if (!cs.out[i]) { cs.out[i] = 1; idx.push(i); }
        };
        const dx = Math.abs(bx - ax), dy = Math.abs(by - ay), sx = ax < bx ? 1 : -1, sy = ay < by ? 1 : -1;
        let err = dx - dy, x = ax, y = ay;
        for (let guard = 0; guard < 20000; guard++) {
            put(x, y);
            if (dx >= dy) put(x, y + 1); else put(x + 1, y);       // tebal 2 px
            if (x === bx && y === by) break;
            const e2 = 2 * err;
            if (e2 > -dy) { err -= dy; x += sx; }
            if (e2 < dx) { err += dx; y += sy; }
        }
        if (!idx.length) return { ok: false, n: 0, reason: 'sudah ada garis di situ' };
        cs.undo.push({ kind: 'add', idx: idx });
        return { ok: true, n: idx.length, x0: ax, y0: ay, x1: bx, y1: by };
    }

    /**
     * Sensitivitas OTOMATIS: coba normal -> tinggi -> maksimum, pilih yang jumlah rak-nya paling dekat dengan tabel gambar
     * (jumlah |selisih| terkecil; seri -> sensitivitas lebih rendah). Tanpa tabel valid: normal.
     */
    function pickSensitivity(gray, W, H, protect, table) {
        const levels = ['normal', 'tinggi', 'maksimum'], info = [];
        let best = null;
        for (let li = 0; li < levels.length; li++) {
            const res = analyzeFloor(gray, W, H, { protect: protect, sens: levels[li] });
            let diff = Infinity;
            if (table) {
                const mask = recognitionMask(res.out, res.lineDel), g2 = new Uint8Array(W * H);
                for (let i = 0; i < g2.length; i++) g2[i] = mask[i] ? 0 : 255;
                const rec = recognize(mask, W, H, detect(g2, W, H, PRESETS.normal), { textBlocks: res.blocks, hatchMask: res.Dbase !== res.D ? res.Dbase : null, gray: gray });
                if (rec.ok) diff = checkTable(rec.counts, table).rows.reduce(function (a, r) { return a + Math.abs(r.selisih); }, 0);
            }
            info.push({ sens: levels[li], diff: diff });
            if (!best || diff < best.diff) best = { sens: levels[li], diff: diff, res: res };
            if (!table || diff === 0) break;       // tak ada patokan / sudah persis
        }
        return { sens: best.sens, res: best.res, info: info };
    }

    function undoClean(cs) {
        const a = cs.undo.pop();
        if (!a) return false;
        if (a.kind === 'restore' || a.kind === 'add') a.idx.forEach(function (i) { cs.out[i] = 0; });
        else if (a.kind === 'delete') a.idx.forEach(function (i) { cs.out[i] = 1; cs.lab[i] = 0; });
        else if (a.kind === 'text') {
            const b = cs.blocks[a.block];
            b.restored = !b.restored;
            b.idx.forEach(function (i) { cs.out[i] = b.restored ? 1 : 0; });
        }
        return true;
    }

    /* --- OCR: pilih blok kandidat label (multi-baris & besar), cocokkan kata terlindungi --- */
    function levenshtein(a, b) {
        const m = a.length, n = b.length, d = [];
        for (let i = 0; i <= m; i++) { d[i] = [i]; }
        for (let j = 1; j <= n; j++) d[0][j] = j;
        for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        return d[m][n];
    }
    function matchesProtectWord(text) {
        const toks = String(text || '').toUpperCase().split(/[^A-Z0-9]+/).filter(function (t) { return t.length >= 4; });
        return toks.some(function (t) { return PROTECT_WORDS.some(function (w) { return levenshtein(t, w) <= (w.length >= 6 ? 2 : 1); }); });
    }
    /** Blok yang layak di-OCR: ukuran sisi terpendek >= 22 px dan >= 4 glyph (label, bukan angka dimensi); maks 14. */
    function selectOcrCandidates(blocks) {
        return blocks.filter(function (b) { return Math.min(b.w, b.h) >= 22 && b.n >= 4; })
            .sort(function (a, b) { return b.n - a.n; }).slice(0, 14);
    }
    /**
     * Cari blok terlindungi. ocrFn(grayCrop, w, h) -> Promise<string> (crop sudah diperbesar & diberi bingkai putih).
     * Mengembalikan {rects, warning}; warning terisi bila OCR gagal (jangan diam-diam menghapus label).
     */
    async function findProtectedRects(gray, W, H, ocrFn, opts) {
        opts = opts || {};
        const thr = opts.thr || Math.min(235, Math.max(190, otsuThreshold(gray) + 30));
        const g = glyphBlocks(gray, W, H, thr), rects = [];
        let warning = '';
        const cands = selectOcrCandidates(g.blocks), pad = 6;
        for (let i = 0; i < cands.length; i++) {
            const b = cands[i];
            const x0 = Math.max(0, b.x - pad), y0 = Math.max(0, b.y - pad), x1 = Math.min(W, b.x + b.w + pad), y1 = Math.min(H, b.y + b.h + pad);
            const cw = x1 - x0, ch = y1 - y0, crop = new Uint8Array(cw * ch);
            for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) crop[y * cw + x] = gray[(y0 + y) * W + x0 + x];
            let text = '';
            try { text = await ocrFn(crop, cw, ch); } catch (err) { warning = 'OCR tidak tersedia: ' + (err && err.message || err); break; }
            if (matchesProtectWord(text)) rects.push({ x: b.x - 3, y: b.y - 3, w: b.w + 6, h: b.h + 6 });
        }
        // baris label tetangga (mis. "430.45 sqft" tepat di bawah "UTILITY") ikut dilindungi
        const extra = [];
        g.blocks.forEach(function (b) {
            rects.forEach(function (r) {
                const gapY = Math.max(0, Math.max(b.y - (r.y + r.h), r.y - (b.y + b.h)));
                const overlapX = b.x < r.x + r.w && b.x + b.w > r.x;
                if (overlapX && gapY <= 14 && !rectsOverlap(b, r)) extra.push({ x: b.x - 3, y: b.y - 3, w: b.w + 6, h: b.h + 6 });
            });
        });
        return { rects: rects.concat(extra), warning: warning, candidates: cands.length };
    }

    /* ---------------------------------------------------------------------
       PENGENALAN RAK (v3) — meniru skill `layout-rak-excel`
       arsir = 3ft, putih = 4ft, end stop = kotak polos 2d x d di ujung gondola,
       dua kolom berdampingan = dua sisi satu gondola, sel panjang dipecah menurut panjang satuan.
       Semua fungsi murni; ambang RELATIF terhadap ukuran terukur (d, L4), bukan angka mati.
       --------------------------------------------------------------------- */
    const HATCH_MIN = 0.06;           // rasio piksel diagonal di dalam sel: >= ini = berarsir (3ft)

    function near(a, b, tol) { return Math.abs(a - b) <= tol * b; }
    function median(a) { if (!a.length) return 0; const s = a.slice().sort(function (x, y) { return x - y; }); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }

    /** Topeng arsiran dari gambar garis bersih (deretan diagonal >= 19 px, dua arah). */
    function diagMask(mask, W, H) {
        const a = runsMask(mask, W, H, 19, 1, 1), b = runsMask(mask, W, H, 19, -1, 1), o = new Uint8Array(W * H);
        for (let i = 0; i < o.length; i++) o[i] = a[i] | b[i];
        return o;
    }
    function hatchFrac(diag, W, H, x, y, w, h) {
        const x0 = Math.max(0, Math.round(x)), y0 = Math.max(0, Math.round(y)), x1 = Math.min(W, Math.round(x + w)), y1 = Math.min(H, Math.round(y + h));
        let c = 0, n = 0;
        for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { c += diag[yy * W + xx]; n++; }
        return n ? c / n : 0;
    }

    /**
     * Ukur satuan dari sel hasil detect(): d = kedalaman satu sisi rak, L4 = panjang 4ft, L3 = 0.75 x L4, end stop = 2d x d.
     * Dasar: kelompok sel terbanyak yang rasio panjang/kedalamannya 2.3-3.1 (rak 4ft = 2.7d).
     */
    function measureUnits(cells) {
        const cand = cells.map(function (c) { return { lo: Math.min(c.w, c.h), hi: Math.max(c.w, c.h) }; })
            .filter(function (c) { return c.lo >= 8 && c.hi / c.lo >= 2.3 && c.hi / c.lo <= 3.1; });
        if (cand.length < 4) return null;
        const bins = {};
        cand.forEach(function (c) { const k = Math.round(c.lo / 2); (bins[k] = bins[k] || []).push(c); });
        let best = null;
        Object.keys(bins).forEach(function (k) { if (!best || bins[k].length > best.length) best = bins[k]; });
        const d = median(best.map(function (c) { return c.lo; })), L4 = median(best.map(function (c) { return c.hi; }));
        return { d: d, L4: L4, L3: L4 * 0.75, E: d, n: best.length };
    }

    /** Cari a x L4 + b x L3 yang paling dekat dengan panjang; null bila tak ada yang cukup dekat. */
    function decompose(len, u) {
        let best = null;
        for (let a = 0; a <= 8; a++) for (let b = 0; b <= 8; b++) {
            if (a + b < 2) continue;
            const err = Math.abs(a * u.L4 + b * u.L3 - len);
            if (err <= Math.max(5, 0.06 * len) && (!best || err < best.err - 0.01 || (Math.abs(err - best.err) <= 0.01 && a + b < best.a + best.b))) best = { a: a, b: b, err: err };
        }
        return best;
    }

    /** Urutan segmen (4ft/3ft) yang paling cocok dengan arsir per segmen. */
    function orderSegments(a, b, start, horizontal, c, u, diag, W, H) {
        const n = a + b; let bestOrder = null, bestScore = -1;
        const idx = []; for (let i = 0; i < n; i++) idx.push(i);
        const combos = [];
        (function rec(from, left, cur) { if (!left) { combos.push(cur.slice()); return; } for (let i = from; i <= n - left; i++) { cur.push(i); rec(i + 1, left - 1, cur); cur.pop(); } })(0, b, []);
        combos.forEach(function (set3) {
            let pos = start, score = 0;
            for (let i = 0; i < n; i++) {
                const is3 = set3.indexOf(i) >= 0, len = is3 ? u.L3 : u.L4;
                const hf = horizontal ? hatchFrac(diag, W, H, pos, c.y, len, c.h) : hatchFrac(diag, W, H, c.x, pos, c.w, len);
                score += (hf >= HATCH_MIN) === is3 ? 1 : 0;
                pos += len;
            }
            if (score > bestScore) { bestScore = score; bestOrder = set3; }
        });
        const seq = []; for (let i = 0; i < n; i++) seq.push(bestOrder.indexOf(i) >= 0 ? '3ft' : '4ft');
        return seq;
    }

    /** Pecah sel yang menyatu: dua sisi tanpa garis tengah, dan deretan memanjang (panjang deretan dibagi panjang satu rak). */
    function splitCells(cells, u, diag, W, H) {
        const out = [];
        cells.forEach(function (c0) {
            let parts = [c0];
            const lo0 = Math.min(c0.w, c0.h), hi0 = Math.max(c0.w, c0.h);
            if (near(lo0, 2 * u.d, 0.14) && hi0 >= 0.9 * u.L3 && hi0 > 1.3 * u.d * 2) {   // dua sisi menyatu: belah melintang
                parts = c0.h >= c0.w ? [{ x: c0.x, y: c0.y, w: c0.w / 2, h: c0.h }, { x: c0.x + c0.w / 2, y: c0.y, w: c0.w / 2, h: c0.h }]
                    : [{ x: c0.x, y: c0.y, w: c0.w, h: c0.h / 2 }, { x: c0.x, y: c0.y + c0.h / 2, w: c0.w, h: c0.h / 2 }];
                parts.forEach(function (p) { p.flag = 'dua-sisi-menyatu'; });
            }
            parts.forEach(function (c) {
                const lo = Math.min(c.w, c.h), hi = Math.max(c.w, c.h);
                if (!near(lo, u.d, 0.3) || hi <= 1.3 * u.L4) { out.push(c); return; }
                const dc = decompose(hi, u);
                if (!dc) { out.push(Object.assign({}, c, { flag: 'ragu-panjang' })); return; }
                const horizontal = c.w > c.h;
                const seq = orderSegments(dc.a, dc.b, horizontal ? c.x : c.y, horizontal, c, u, diag, W, H);
                const scale = hi / (dc.a * u.L4 + dc.b * u.L3);
                let pos = horizontal ? c.x : c.y;
                seq.forEach(function (sz) {
                    const len = (sz === '4ft' ? u.L4 : u.L3) * scale;
                    out.push(horizontal ? { x: pos, y: c.y, w: len, h: c.h, flag: 'dipecah', hint: sz } : { x: c.x, y: pos, w: c.w, h: len, flag: 'dipecah', hint: sz });
                    pos += len;
                });
            });
        });
        return out;
    }

    /** Jenis tiap sel: 4ft | 3ft (berarsir) | End (polos 2d x d) | none (bukan rak: tangga, kasir, legenda, dsb.). */
    function classifyCells(cells, u, diag, W, H, textBlocks, depthTol) {
        return cells.map(function (c) {
            const lo = Math.min(c.w, c.h), hi = Math.max(c.w, c.h);
            const hf = hatchFrac(diag, W, H, c.x, c.y, c.w, c.h);
            const r = { x: c.x, y: c.y, w: c.w, h: c.h, hatch: hf, flag: c.flag || '', size: 'none', vertical: c.h >= c.w };
            if (near(lo, u.d, depthTol || 0.24)) {     // kedalaman rak = d (+-24%); kotak lebih lebar (mis. OFFER BIN 23-24 px = +28%) bukan rak
                if (near(hi, u.L4, 0.11)) r.size = '4ft';
                else if (near(hi, u.L3, 0.13) || near(hi, 2 * u.d, 0.13)) {
                    // 3ft dan end stop (2d x d) hampir sama panjang: pembeda = arsir
                    if (hf >= HATCH_MIN) r.size = '3ft';
                    else if (near(hi, 2 * u.d, 0.13)) r.size = 'End';
                    else { r.size = '3ft'; r.flag = r.flag || 'ragu-3ft-polos'; }
                }
            }
            // rak asli tidak berisi tulisan: sel yang memuat blok teks (OFFER BIN, KASIR, dsb.) = area berlabel, bukan rak
            if (r.size !== 'none' && (textBlocks || []).some(function (t) {
                const cx = t.x + t.w / 2, cy = t.y + t.h / 2;
                return t.n >= 2 && cx > c.x + 1 && cx < c.x + c.w - 1 && cy > c.y + 1 && cy < c.y + c.h - 1;
            })) { r.size = 'none'; r.flag = 'berlabel'; }
            return r;
        });
    }

    /**
     * Kelompok: dua kolom sel berdampingan (satu gondola, sisi L/R) = G; sel yang berdiri sendiri menempel dinding/partisi = W;
     * End stop dipasang ke gondola yang ujungnya disentuh. Mengembalikan racks bertipe + daftar gondola.
     */
    function groupRacks(cells, u) {
        const racks = cells.filter(function (c) { return c.size !== 'none'; }).map(function (c, i) { return Object.assign({ id: i, kind: 'W', gondola: -1, side: '' }, c); });
        const tolA = Math.max(4, 0.25 * u.d);
        const sides = racks.filter(function (r) { return r.size === '4ft' || r.size === '3ft'; });
        const pairs = [];
        sides.forEach(function (a) {
            if (a.paired) return;
            sides.forEach(function (b) {
                if (a === b || a.paired || b.paired || a.vertical !== b.vertical) return;
                if (a.vertical) {
                    if (Math.abs(a.y - b.y) <= tolA && Math.abs(a.h - b.h) <= tolA && b.x - (a.x + a.w) >= -2 && b.x - (a.x + a.w) <= 4) { a.paired = b.paired = true; pairs.push({ a: a, b: b, v: true }); }
                } else if (Math.abs(a.x - b.x) <= tolA && Math.abs(a.w - b.w) <= tolA && b.y - (a.y + a.h) >= -2 && b.y - (a.y + a.h) <= 4) { a.paired = b.paired = true; pairs.push({ a: a, b: b, v: false }); }
            });
        });
        // gondola = deretan pasangan yang bersambung sepanjang sumbunya dengan rentang lebar yang sama
        const gons = [];
        pairs.forEach(function (p) {
            const x0 = Math.min(p.a.x, p.b.x), x1 = Math.max(p.a.x + p.a.w, p.b.x + p.b.w), y0 = Math.min(p.a.y, p.b.y), y1 = Math.max(p.a.y + p.a.h, p.b.y + p.b.h);
            const g = gons.filter(function (q) {
                if (q.v !== p.v) return false;
                if (p.v) return Math.abs(q.x0 - x0) <= tolA && Math.abs(q.x1 - x1) <= tolA && (y0 - q.y1 <= 6 && q.y0 - y1 <= 6);
                return Math.abs(q.y0 - y0) <= tolA && Math.abs(q.y1 - y1) <= tolA && (x0 - q.x1 <= 6 && q.x0 - x1 <= 6);
            })[0];
            if (g) { g.x0 = Math.min(g.x0, x0); g.x1 = Math.max(g.x1, x1); g.y0 = Math.min(g.y0, y0); g.y1 = Math.max(g.y1, y1); g.pairs.push(p); }
            else gons.push({ v: p.v, x0: x0, x1: x1, y0: y0, y1: y1, pairs: [p], ends: [] });
        });
        gons.forEach(function (g, gi) {
            g.id = gi;
            g.pairs.forEach(function (p) { p.a.kind = p.b.kind = 'G'; p.a.gondola = p.b.gondola = gi; p.a.side = 'L'; p.b.side = 'R'; });
        });
        racks.filter(function (r) { return r.size === 'End'; }).forEach(function (e) {
            e.kind = 'G';
            const g = gons.filter(function (q) {
                if (q.v) return Math.abs(e.x - q.x0) <= tolA && Math.abs((e.x + e.w) - q.x1) <= tolA && (Math.abs(e.y + e.h - q.y0) <= 6 || Math.abs(e.y - q.y1) <= 6);
                return Math.abs(e.y - q.y0) <= tolA && Math.abs((e.y + e.h) - q.y1) <= tolA && (Math.abs(e.x + e.w - q.x0) <= 6 || Math.abs(e.x - q.x1) <= 6);
            })[0];
            if (g) { e.gondola = g.id; g.ends.push(e); }
            else {
                // End stop selalu di ujung gondola. Yang tak punya gondola tetapi menyambung segaris dengan rak dinding/sisi lain
                // (mis. deret window display polos) adalah rak 3ft tanpa arsir, bukan end stop.
                const along = e.w >= e.h;   // panjang mendatar
                const mate = racks.some(function (q) {
                    if (q === e || q.size === 'End') return false;
                    if (along) return Math.abs(q.y - e.y) <= tolA && Math.abs(q.h - e.h) <= tolA && (Math.abs(q.x + q.w - e.x) <= 5 || Math.abs(e.x + e.w - q.x) <= 5);
                    return Math.abs(q.x - e.x) <= tolA && Math.abs(q.w - e.w) <= tolA && (Math.abs(q.y + q.h - e.y) <= 5 || Math.abs(e.y + e.h - q.y) <= 5);
                });
                if (mate) { e.size = '3ft'; e.kind = 'W'; e.flag = e.flag || 'ragu-3ft-polos'; } else e.flag = e.flag || 'end-tanpa-gondola';
            }
        });
        return { racks: racks, gondolas: gons };
    }

    /* ---------------------------------------------------------------------
       RAK MIRING & PITA BERGARIS (window display): kotak tidak harus horizontal/vertikal.
       Rak miring disimpan sebagai {x,y,w,h,a}: persegi panjang tegak berpusat sama, diputar `a` derajat (searah SVG rotate).
       --------------------------------------------------------------------- */
    /** Sudut garis panjang yang tidak sejajar sumbu, dalam (-45..45] (kisi persegi berulang tiap 90 derajat). Hough sederhana. */
    function slantAngles(mask, W, H, minVotes) {
        const h = runsMask(mask, W, H, 24, 1, 0), v = runsMask(mask, W, H, 24, 0, 1), pts = [];
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (mask[i] && !h[i] && !v[i]) pts.push(x, y); }
        const diag = Math.ceil(Math.hypot(W, H)), nr = diag + 2, scores = [];
        for (let t = 0; t < 180; t++) {
            const m = t % 90;
            if (m < 3 || m > 87) continue;
            const th = t * Math.PI / 180, c = Math.cos(th), sn = Math.sin(th), acc = new Int32Array(nr);
            for (let i = 0; i < pts.length; i += 2) acc[(Math.round(pts[i] * c + pts[i + 1] * sn) + diag) >> 1]++;
            let sc = 0;
            for (let r = 0; r < nr; r++) if (acc[r] >= minVotes) sc += acc[r];
            if (sc) scores.push({ t: t, sc: sc });
        }
        scores.sort(function (a, b) { return b.sc - a.sc; });
        const out = [];
        scores.forEach(function (q) {
            let a = q.t % 90; if (a > 45) a -= 90;
            const near90 = function (b) { const d = Math.abs(a - b) % 90; return Math.min(d, 90 - d) <= 5; };
            if (out.length < 3 && !out.some(near90) && q.sc >= scores[0].sc * 0.35) out.push(a);
        });
        return out;
    }

    /** Putar gambar abu-abu: piksel hasil (u,v) diambil dari asli di R(a)·(u,v). Kembalian {g,w,h,back(u,v)->[x,y]}. */
    function rotateGray(gray, W, H, a) {
        const th = a * Math.PI / 180, c = Math.cos(th), s = Math.sin(th);
        const w = Math.ceil(Math.abs(W * c) + Math.abs(H * s)), h = Math.ceil(Math.abs(W * s) + Math.abs(H * c)), g = new Uint8Array(w * h);
        const back = function (u, v) { const du = u - w / 2, dv = v - h / 2; return [du * c - dv * s + W / 2, du * s + dv * c + H / 2]; };
        for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) {
            const p = back(u, v), x = p[0], y = p[1];
            if (x < 0 || y < 0 || x >= W - 1 || y >= H - 1) { g[v * w + u] = 255; continue; }
            const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = y0 * W + x0;
            g[v * w + u] = gray[i] * (1 - fx) * (1 - fy) + gray[i + 1] * fx * (1 - fy) + gray[i + W] * (1 - fx) * fy + gray[i + W + 1] * fx * fy;
        }
        return { g: g, w: w, h: h, back: back };
    }

    /**
     * Pita bergaris mendatar (window display): >= 3 garis sejajar rapat setebal ~d, dibagi garis pemisah tegak setinggi pita.
     * Tiap ruas yang panjangnya ~4ft / ~3ft = satu rak.
     */
    function stripedCells(D, W, H, u) {
        const R = runsMask(D, W, H, Math.round(u.L3 * 0.6), 1, 0), k = Math.max(2, Math.round(u.d * 0.22));
        const grown = new Uint8Array(W * H);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            if (!R[y * W + x]) continue;
            for (let o = -k; o <= k; o++) { const yy = y + o; if (yy >= 0 && yy < H) grown[yy * W + x] = 1; }
        }
        const cc = ccLabel(grown, W, H, true), out = [];
        for (let id = 1; id <= cc.n; id++) {
            const c = cc.st[id];
            if (c.w < 0.8 * u.L3 || c.h < 0.7 * u.d || c.h > 2.2 * u.d) continue;
            // baris garis di dalam pita
            const rows = [];
            for (let y = c.y; y < c.y + c.h; y++) {
                let n = 0;
                for (let x = c.x; x < c.x + c.w; x++) if (R[y * W + x] && cc.lab[y * W + x] === id) n++;
                if (n >= 0.45 * c.w) rows.push(y);
            }
            const lines = rows.filter(function (y, i) { return !i || y - rows[i - 1] > 1; }).length;
            if (lines < 3) continue;                              // kotak rak biasa hanya punya 2 garis panjang
            const y0 = rows[0], y1 = rows[rows.length - 1], th = y1 - y0 + 1;
            if (th < 0.7 * u.d || th > 1.6 * u.d) continue;
            const cuts = [];
            for (let x = Math.max(0, c.x - 3); x < Math.min(W, c.x + c.w + 3); x++) {
                let n = 0;
                for (let y = y0; y <= y1; y++) if (D[y * W + x] || (x > 0 && D[y * W + x - 1])) n++;
                if (n >= 0.85 * th) { if (cuts.length && x - cuts[cuts.length - 1].b <= 3) cuts[cuts.length - 1].b = x; else cuts.push({ a: x, b: x }); }
            }
            const at = cuts.map(function (q) { return (q.a + q.b) / 2; });
            for (let i = 0; i + 1 < at.length; i++) {
                const len = at[i + 1] - at[i];
                let n = 0, size = '';
                for (let m = 1; m <= 4 && !size; m++) {
                    if (near(len / m, u.L4, 0.12)) { n = m; size = '4ft'; } else if (near(len / m, u.L3, 0.12)) { n = m; size = '3ft'; }
                }
                for (let m = 0; m < n; m++) out.push({ x: at[i] + m * len / n, y: y0, w: len / n, h: th, size: size });
            }
        }
        return out;
    }

    function insideRack(q, cx, cy) {
        const a = -(q.a || 0) * Math.PI / 180, mx = q.x + q.w / 2, my = q.y + q.h / 2, dx = cx - mx, dy = cy - my;
        const lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
        return Math.abs(lx) <= q.w / 2 && Math.abs(ly) <= q.h / 2;
    }

    /** Cari rak miring & pita bergaris yang belum terbaca; kembalikan rak tambahan bertipe (kind W). */
    function findExtraRacks(gray, W, H, u, existing, thr) {
        const extra = [];
        const all = function () { return existing.concat(extra); };
        const add = function (r) {
            const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
            if (cx < 0 || cy < 0 || cx >= W || cy >= H) return;
            if (all().some(function (q) { return insideRack(q, cx, cy) || insideRack(r, q.x + q.w / 2, q.y + q.h / 2); })) return;
            extra.push(Object.assign({ kind: 'W', gondola: -1, side: '', hatch: 0, vertical: r.h >= r.w }, r));
        };
        const bin = function (g) { const D = new Uint8Array(g.length); for (let i = 0; i < g.length; i++) D[i] = g[i] < thr ? 1 : 0; return D; };
        // sudut dari garis TEBAL/gelap (dinding), ditambah 45 derajat yang paling umum
        const darkD = new Uint8Array(W * H);
        for (let i = 0; i < darkD.length; i++) darkD[i] = gray[i] < 140 ? 1 : 0;
        const angles = [0, 45];
        slantAngles(darkD, W, H, 60).forEach(function (a) { if (angles.every(function (b) { const d = Math.abs(a - b) % 90; return Math.min(d, 90 - d) > 3; })) angles.push(a); });
        angles.forEach(function (a) {
            const rot = a ? rotateGray(gray, W, H, a) : { g: gray, w: W, h: H, back: function (x, y) { return [x, y]; } };
            const put = function (b, size) {
                const p = rot.back(b.x + b.w / 2, b.y + b.h / 2);
                add({ x: p[0] - b.w / 2, y: p[1] - b.h / 2, w: b.w, h: b.h, a: a, size: size, flag: a ? 'miring' : 'garis-halus' });
            };
            // beberapa ambang: ambang ketat menghilangkan strip pudar di dalam kotak window display, menyisakan garis tepinya
            [150, 180, 205, thr].forEach(function (t) {
                const g2 = new Uint8Array(rot.g.length);
                for (let i = 0; i < g2.length; i++) g2[i] = rot.g[i] < t ? 0 : 255;
                detect(g2, rot.w, rot.h, PRESETS.normal).forEach(function (b) {
                    const lo = Math.min(b.w, b.h), hi = Math.max(b.w, b.h);
                    if (!near(lo, u.d, 0.24)) return;
                    if (near(hi, u.L4, 0.12)) put(b, '4ft'); else if (near(hi, u.L3, 0.13)) put(b, '3ft');
                });
            });
        });
        return extra;
    }

    /** Fraksi piksel gelap sepanjang segmen (toleransi 1 px tegak lurus). dir 'h' = mendatar di y, 'v' = tegak di x. */
    function edgeCoverage(mask, W, H, dir, fixed, from, to) {
        let hit = 0, n = 0;
        for (let t = Math.max(0, Math.round(from)); t < Math.min(dir === 'h' ? W : H, Math.round(to)); t++) {
            n++;
            for (let o = -1; o <= 1; o++) {
                const x = dir === 'h' ? t : Math.round(fixed) + o, y = dir === 'h' ? Math.round(fixed) + o : t;
                if (x >= 0 && y >= 0 && x < W && y < H && mask[y * W + x]) { hit++; break; }
            }
        }
        return n ? hit / n : 0;
    }

    /**
     * End stop yang garis luarnya hilang (sering berimpit dengan garis dimensi): bila di ujung gondola tanpa end ada ruang 2d x d
     * dengan KEDUA sisi memanjang + batas dengan rak utuh (>= 0.9) tetapi sisi luar tidak ada, simpulkan end stop itu.
     * Diberi flag 'end-disimpulkan' supaya mudah diperiksa/dihapus; ujung yang memang kosong (ketiga sisi tak ada) tidak disentuh.
     */
    function inferMissingEnds(racks, gondolas, mask, W, H, u) {
        let added = 0;
        const overlaps = function (r) { return racks.some(function (q) { return q.x < r.x + r.w - 2 && q.x + q.w > r.x + 2 && q.y < r.y + r.h - 2 && q.y + q.h > r.y + 2; }); };
        gondolas.forEach(function (g) {
            if (g.ends.length >= 2) return;
            const cands = g.v
                ? [{ x: g.x0, y: g.y0 - u.d, w: g.x1 - g.x0, h: u.d, inner: 'bottom', at: g.y0 }, { x: g.x0, y: g.y1, w: g.x1 - g.x0, h: u.d, inner: 'top', at: g.y1 }]
                : [{ x: g.x0 - u.d, y: g.y0, w: u.d, h: g.y1 - g.y0, inner: 'right', at: g.x0 }, { x: g.x1, y: g.y0, w: u.d, h: g.y1 - g.y0, inner: 'left', at: g.x1 }];
            cands.forEach(function (c) {
                const have = g.ends.some(function (e) { return g.v ? Math.abs((e.y + e.h) - (c.inner === 'bottom' ? g.y0 : -1e9)) <= 6 || Math.abs(e.y - (c.inner === 'top' ? g.y1 : 1e9)) <= 6 : Math.abs((e.x + e.w) - (c.inner === 'right' ? g.x0 : -1e9)) <= 6 || Math.abs(e.x - (c.inner === 'left' ? g.x1 : 1e9)) <= 6; });
                if (have || !near(g.v ? c.w : c.h, 2 * u.d, 0.16)) return;
                let sideA, sideB, inner, outer;
                if (g.v) {
                    sideA = edgeCoverage(mask, W, H, 'v', c.x, c.y, c.y + c.h); sideB = edgeCoverage(mask, W, H, 'v', c.x + c.w, c.y, c.y + c.h);
                    inner = edgeCoverage(mask, W, H, 'h', c.inner === 'bottom' ? c.y + c.h : c.y, c.x, c.x + c.w);
                    outer = edgeCoverage(mask, W, H, 'h', c.inner === 'bottom' ? c.y : c.y + c.h, c.x, c.x + c.w);
                } else {
                    sideA = edgeCoverage(mask, W, H, 'h', c.y, c.x, c.x + c.w); sideB = edgeCoverage(mask, W, H, 'h', c.y + c.h, c.x, c.x + c.w);
                    inner = edgeCoverage(mask, W, H, 'v', c.inner === 'right' ? c.x + c.w : c.x, c.y, c.y + c.h);
                    outer = edgeCoverage(mask, W, H, 'v', c.inner === 'right' ? c.x : c.x + c.w, c.y, c.y + c.h);
                }
                if (sideA >= 0.9 && sideB >= 0.9 && inner >= 0.9 && outer < 0.5) {
                    const r = { x: c.x, y: c.y, w: c.w, h: c.h, size: 'End', kind: 'G', gondola: g.id, side: '', flag: 'end-disimpulkan', hatch: 0, vertical: c.h >= c.w, id: racks.length };
                    if (overlaps(r)) return;
                    racks.push(r); g.ends.push(r); added++;
                }
            });
        });
        return added;
    }

    /* ---------------------------------------------------------------------
       SEMUA KOTAK TERTUTUP, SUDUT BERAPA PUN (rak miring / window display / sel yang terbelah arsiran pucat)
       Dibaca dari gambar ASLI pada beberapa tingkat gelap: tingkat ketat menghilangkan arsiran pucat (garis tepi tetap),
       tingkat longgar menangkap garis tepi tipis. Kotak sah = area putih tertutup berbentuk persegi panjang berukuran rak.
       --------------------------------------------------------------------- */
    const RECT_THRESHOLDS = [150, 175, 200, 222, 236];

    /** Persegi panjang luas-minimum lengkap dengan pusat, sisi, dan sudut (derajat, -45..45; w sejajar sudut). */
    function minRect(pts) {
        const P = pts.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
        const cross = function (o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); };
        const lo = [], up = [];
        P.forEach(function (p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); });
        for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
        lo.pop(); up.pop();
        const hull = lo.concat(up);
        if (hull.length < 3) return null;
        let best = null;
        for (let i = 0; i < hull.length; i++) {
            const a = hull[i], b = hull[(i + 1) % hull.length], ex = b[0] - a[0], ey = b[1] - a[1], len = Math.hypot(ex, ey);
            if (!len) continue;
            const ux = ex / len, uy = ey / len;
            let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
            for (let j = 0; j < hull.length; j++) {
                const u = hull[j][0] * ux + hull[j][1] * uy, v = -hull[j][0] * uy + hull[j][1] * ux;
                if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v;
            }
            const area = (u1 - u0) * (v1 - v0);
            if (!best || area < best.area) best = { area: area, ux: ux, uy: uy, w: u1 - u0, h: v1 - v0, cu: (u0 + u1) / 2, cv: (v0 + v1) / 2 };
        }
        if (!best) return null;
        const cx = best.cu * best.ux - best.cv * best.uy, cy = best.cu * best.uy + best.cv * best.ux;
        let ang = Math.atan2(best.uy, best.ux) * 180 / Math.PI, w = best.w, h = best.h;
        while (ang > 45) { ang -= 90; const t = w; w = h; h = t; }
        while (ang <= -45) { ang += 90; const t = w; w = h; h = t; }
        return { cx: cx, cy: cy, w: w, h: h, angle: ang };
    }

    /** Titik (x,y) berada di dalam persegi panjang berputar r {cx,cy,w,h,angle} (dengan kelonggaran). */
    function insideRot(r, x, y, grow) {
        const a = -(r.angle || 0) * Math.PI / 180, dx = x - r.cx, dy = y - r.cy;
        const u = dx * Math.cos(a) - dy * Math.sin(a), v = dx * Math.sin(a) + dy * Math.cos(a);
        return Math.abs(u) <= r.w / 2 + (grow || 0) && Math.abs(v) <= r.h / 2 + (grow || 0);
    }
    function asRot(q) { return { cx: q.x + q.w / 2, cy: q.y + q.h / 2, w: q.w, h: q.h, angle: q.angle || 0 }; }

    /**
     * Temukan kotak rak tertutup yang BELUM ada di `have` (rak hasil pengenalan sumbu). Mengembalikan kotak
     * {x,y,w,h (sebelum diputar),angle,size,hatch}. u = ukuran terukur.
     */
    function findClosedRects(gray, W, H, u, have) {
        const found = [], taken = have.map(asRot);
        const N = W * H;
        RECT_THRESHOLDS.forEach(function (thr) {
            const white = new Uint8Array(N);
            for (let i = 0; i < N; i++) white[i] = gray[i] >= thr ? 1 : 0;
            const cc = ccLabel(white, W, H, false);
            for (let id = 1; id <= cc.n; id++) {
                const c = cc.st[id];
                if (c.a < 0.45 * u.d * u.L3 || c.a > 1.35 * u.d * u.L4) continue;
                if (c.x <= 0 || c.y <= 0 || c.x + c.w >= W || c.y + c.h >= H) continue;
                const pts = [];
                for (let y = c.y; y < c.y + c.h; y++) {           // cukup piksel paling kiri & kanan tiap baris untuk hull
                    let a = -1, b = -1;
                    for (let x = c.x; x < c.x + c.w; x++) if (cc.lab[y * W + x] === id) { if (a < 0) a = x; b = x; }
                    if (a >= 0) { pts.push([a, y]); if (b !== a) pts.push([b, y]); }
                }
                const r = minRect(pts);
                if (!r) continue;
                const fill = c.a / ((r.w + 1) * (r.h + 1));
                if (fill < 0.86) continue;                        // harus benar-benar persegi panjang
                r.w += 2.5; r.h += 2.5;                           // interior -> sampai garis tepi
                const lo = Math.min(r.w, r.h), hi = Math.max(r.w, r.h);
                if (lo < 0.74 * u.d || lo > 1.24 * u.d || hi < 0.86 * u.L3 || hi > 1.12 * u.L4) continue;
                // sudah ada? (pusat saling berada di dalam)
                if (taken.some(function (q) { return insideRot(q, r.cx, r.cy, 1) || insideRot(r, q.cx, q.cy, 1); })) continue;
                const angle = Math.abs(r.angle) < 4 ? 0 : Math.round(r.angle * 10) / 10;
                // arsiran: piksel abu di dalam kotak (dibaca pada ambang longgar, menjauh 3 px dari tepi)
                let ink = 0, n = 0;
                const inner = { cx: r.cx, cy: r.cy, w: r.w - 7, h: r.h - 7, angle: angle };
                for (let y = c.y; y < c.y + c.h; y++) for (let x = c.x; x < c.x + c.w; x++) if (insideRot(inner, x, y, 0)) { n++; if (gray[y * W + x] < 236) ink++; }
                const hatch = n ? ink / n : 0;
                const size = hi >= (u.L3 + u.L4) / 2 ? '4ft' : (hatch >= 0.1 || angle ? '3ft' : 'End');
                taken.push(r);
                found.push({ x: r.cx - r.w / 2, y: r.cy - r.h / 2, w: r.w, h: r.h, angle: angle, size: size, hatch: hatch, flag: angle ? 'miring' : 'kotak-tertutup' });
            }
        });
        return found;
    }

    /** Gabungkan kotak tertutup ke hasil pengenalan: yang tegak ikut dikelompokkan G/W; yang miring = rak dinding. */
    function addClosedRects(racks, extra, u) {
        const straight = racks.filter(function (r) { return !r.angle; }).concat(extra.filter(function (r) { return !r.angle; }));
        const tilted = racks.filter(function (r) { return r.angle; }).concat(extra.filter(function (r) { return r.angle; }));
        const g = groupRacks(straight.map(function (r) { return { x: r.x, y: r.y, w: r.w, h: r.h, size: r.size, hatch: r.hatch || 0, flag: r.flag || '', vertical: r.h >= r.w }; }), u);
        tilted.forEach(function (r) { g.racks.push({ x: r.x, y: r.y, w: r.w, h: r.h, angle: r.angle, size: r.size, hatch: r.hatch || 0, flag: r.flag || 'miring', kind: 'W', gondola: -1, side: '', vertical: r.h >= r.w, id: g.racks.length }); });
        return g;
    }

    /** Hitung per jenis (cek tabel): sisi gondola, wall unit, end stop. */
    function countRacks(racks) {
        const n = { g4: 0, g3: 0, w4: 0, w3: 0, end: 0, none: 0 };
        racks.forEach(function (r) {
            if (r.size === 'End') n.end++;
            else if (r.kind === 'G') n[r.size === '4ft' ? 'g4' : 'g3']++;
            else n[r.size === '4ft' ? 'w4' : 'w3']++;
        });
        return n;
    }

    /**
     * Topeng untuk PENGENALAN = garis yang dipertahankan + garis dimensi yang dihapus otomatis (tanpa teks).
     * Alasan: garis dimensi sering berimpit dengan tepi rak/batas end stop; bila ikut dihapus, sel rak terbuka dan tidak terdeteksi.
     * Tampilan tetap memakai gambar bersih (`out`). Garis yang dihapus MANUAL pengguna tidak ikut (bukan lineDel otomatis).
     */
    function recognitionMask(out, lineDel) {
        const m = new Uint8Array(out.length);
        for (let i = 0; i < m.length; i++) m[i] = out[i] | (lineDel ? lineDel[i] : 0);
        return m;
    }

    /** Orkestrator: gambar bersih -> rak bertipe. `cleanMask` = 1 piksel garis; `boxes` = hasil detect() pada gambar itu. */
    function recognize(cleanMask, W, H, boxes, opts) {
        opts = opts || {};
        const u = opts.units || measureUnits(boxes);
        if (!u) return { ok: false, error: 'Ukuran rak tidak bisa diukur (sel terlalu sedikit).' };
        const diag = diagMask(opts.hatchMask || cleanMask, W, H);     // arsiran dibaca dari gambar ambang NORMAL bila tersedia
        const split = splitCells(boxes, u, diag, W, H);
        const cls = classifyCells(split, u, diag, W, H, opts.textBlocks, opts.depthTol);
        let g = groupRacks(cls, u);
        // semua kotak tertutup (sudut berapa pun) dari gambar asli, yang belum terbaca
        let added = 0;
        if (opts.gray) { const extra = findClosedRects(opts.gray, W, H, u, g.racks); added = extra.length; if (added) g = addClosedRects(g.racks, extra, u); }
        // bukan rak: (a) end stop tambahan yang tidak menempel gondola (mis. kotak di ruang CCTV);
        //            (b) kotak dinding yang memuat angka (bingkai garis dimensi, rak asli tidak berisi tulisan)
        const hasText = function (r) {
            return (opts.textBlocks || []).some(function (t) {
                if (t.n < 3 || r.angle) return false;
                const ix = Math.max(0, Math.min(t.x + t.w, r.x + r.w) - Math.max(t.x, r.x)), iy = Math.max(0, Math.min(t.y + t.h, r.y + r.h) - Math.max(t.y, r.y));
                return ix * iy >= 0.5 * Math.max(1, t.w * t.h);
            });
        };
        g.racks = g.racks.filter(function (r) {
            if (r.size === 'End' && r.gondola < 0 && r.flag === 'kotak-tertutup') return false;
            return !(r.kind === 'W' && hasText(r));
        });
        const inferred = opts.inferEnds === false ? 0 : inferMissingEnds(g.racks, g.gondolas, cleanMask, W, H, u);
        if (opts.gray) findExtraRacks(opts.gray, W, H, u, g.racks, opts.thr || 215).forEach(function (r) { r.id = g.racks.length; g.racks.push(r); });
        const none = cls.filter(function (c) { return c.size === 'none'; });
        // anak tangga = sel tipis berjajar (sisi pendek 0.4-0.85 d): rak yang menempel pada >= 2 anak tangga ditandai (skill: "periksa samping tangga")
        const treads = none.filter(function (c) { const lo = Math.min(c.w, c.h), hi = Math.max(c.w, c.h); return lo >= 0.4 * u.d && lo <= 0.85 * u.d && hi >= 0.9 * u.d && hi <= 4 * u.d; });
        g.racks.forEach(function (r) {
            const nearT = treads.filter(function (t) { return t.x < r.x + r.w + u.d && t.x + t.w > r.x - u.d && t.y < r.y + r.h + u.d && t.y + t.h > r.y - u.d; }).length;
            if (nearT >= 2 && !r.flag) r.flag = 'dekat-tangga';
        });
        return { ok: true, added: added, inferred: inferred, units: u, racks: g.racks, gondolas: g.gondolas, none: none, counts: countRacks(g.racks) };
    }

    /* ---------------------------------------------------------------------
       TABEL "TOTAL DISPLAY AREA" (v3) — jumlah rak menurut gambar, dibaca OCR (skill: tabel.json + cek_tabel.py)
       gondola = per unit DUA sisi (sisi = 2 x NOS); wall unit & end stop 1:1; total sqft = sum(NOS x sqft)
       --------------------------------------------------------------------- */
    const TABLE_SQFT = { g4: 56, g3: 42, w4: 32, w3: 24, end: 21, hang4: 32, hang3: 24, win4: 32, win3: 24 };
    const TABLE_LABEL = { g4: 'Gondola 4ft (sisi)', g3: 'Gondola 3ft (sisi)', w4: 'Dinding 4ft', w3: 'Dinding 3ft', end: 'End stop' };

    /** Kotak tabel/legenda pada halaman penuh (hasil detectFloors mode tabel), urut kiri->kanan. */
    function detectTables(gray, W, H) { return detectFloors(gray, W, H, { mode: 'tables' }).sort(function (a, b) { return a.x - b.x; }); }

    function tableStatus(t) {
        let sum = t.sqftOffset || 0;      // selisih akibat tinggi rak non-standar (mis. 4x5, 4x6) terhadap faktor bawaan
        Object.keys(TABLE_SQFT).forEach(function (k) { sum += (t[k] || 0) * TABLE_SQFT[k]; });
        t.sqft = sum;
        t.ok = t.found >= 5 && t.total !== null && sum === t.total;
        t.warning = t.ok && t.fixed ? 'Satu angka dikoreksi otomatis agar cocok dengan TOTAL (' + t.fixed + '). Periksa dengan gambar.'
            : t.found < 5 ? 'Tabel tidak terbaca lengkap (' + t.found + ' baris). Isi/periksa angkanya manual.'
            : t.total === null ? 'Total sqft tidak terbaca; angka NOS tidak bisa diverifikasi. Periksa manual.'
            : sum !== t.total ? 'Jumlah NOS x sqft (' + sum + ') tidak sama dengan TOTAL di tabel (' + t.total + '): ada angka yang salah baca. Periksa manual.' : '';
        return t;
    }
    /**
     * Teks OCR tabel -> hitungan per jenis. Tabel MR DIY punya banyak baris (tinggi 5/6/7/8 ft); semua tinggi dijumlahkan per panjang rak (4ft/3ft).
     * sqft per baris = panjang x tinggi x (gondola ? 2 sisi : 1) sehingga TOTAL tetap bisa diverifikasi: sum(NOS x sqft) = TOTAL.
     */
    function parseTable(text) {
        const t = { g4: 0, g3: 0, w4: 0, w3: 0, end: 0, hang4: 0, hang3: 0, win4: 0, win3: 0, total: null, found: 0 };
        let actual = 0;
        const rows = [];
        String(text || '').split(/\r?\n/).forEach(function (ln) {
            // toleran: tinggi hilang ("4 x FEET"), nol terbaca huruf O, "=" terbaca "-"
            const m = /(LOOSE\s*GONDOLA|WALL\s*UNIT|WALL\s*HANGING(?:\s*UNIT)?|WINDOWS?\s*DISPLAY|END\s*STOP)\s*(\d)\s*[xX×]\s*(\d)?\s*FEET\s*=\s*([0-9OoQ]+)?\s*NOS(?:\s*[xX]\s*(\d+)\s*[=\-]?\s*(\d+))?/i.exec(ln);
            if (m) {
                const name = m[1].toUpperCase().replace(/\s+/g, ' '), ft = m[2];
                const gond = /LOOSE/.test(name);
                const xf = m[5] !== undefined ? Number(m[5]) : null, prod = m[6] !== undefined ? Number(m[6]) : null;
                const ht = m[3] !== undefined ? Number(m[3]) : (xf ? xf / (Number(ft) * (gond ? 2 : 1)) : (/END/.test(name) || gond ? 7 : 8));
                const f = Number(ft) * ht * (gond ? 2 : 1);
                let n = m[4] !== undefined ? Number(m[4].replace(/[OoQ]/g, '0')) : 0;
                if (!n && prod && f && prod % f === 0) n = prod / f;       // 0 unit tetapi hasil kali > 0 mustahil -> pakai hasil kali
                const key = gond ? 'g' + ft : /WALL UNIT/.test(name) ? 'w' + ft : /HANGING/.test(name) ? 'hang' + ft : /WINDOW/.test(name) ? 'win' + ft : 'end';
                if (key in t && key !== 'total' && key !== 'found') { t[key] += n; t.found++; actual += n * f; rows.push({ key: key, n: n, f: f, p: prod, label: name + ' ' + ft + 'x' + ht }); }
            }
            const tm = /TOTAL\s*[:;.=©]?\s*(\d{3,6})\b/i.exec(ln);   // hanya "TOTAL : 1645" (bukan TOTAL UTILITY / TOTAL FLOOR AREA)
            if (tm) t.total = Number(tm[1]);
        });
        // OCR salah baca? Dua petunjuk, dipakai hanya bila TEPAT SATU baris yang menjelaskan selisih TOTAL:
        //  (a) hasil kali yang tercetak di baris itu (mis. "= 20 NOS X 21 = 609" -> 609 / 21 = 29), atau
        //  (b) perubahan SATU digit pada jumlah NOS (20 -> 29).
        if (t.total !== null && actual !== t.total && t.found >= 5) {
            const delta = t.total - actual;
            const apply = function (c, how) {
                t[c.r.key] += c.nn - c.r.n; actual += (c.nn - c.r.n) * c.r.f;
                t.fixed = c.r.label + ': ' + c.r.n + ' → ' + c.nn + ' (' + how + ')';
            };
            const byProduct = rows.filter(function (r) { return r.p !== null && r.f && r.p % r.f === 0 && r.p / r.f !== r.n && delta === (r.p / r.f - r.n) * r.f; })
                .map(function (r) { return { r: r, nn: r.p / r.f }; });
            if (byProduct.length === 1) apply(byProduct[0], 'dari hasil kali di baris');
            else if (!byProduct.length) {
                const cand = [];
                rows.forEach(function (r) {
                    if (!r.f || delta % r.f) return;
                    const nn = r.n + delta / r.f;
                    if (nn < 0) return;
                    const a = String(r.n), b = String(nn);
                    if (a.length !== b.length) return;
                    let dif = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) dif++;
                    if (dif === 1) cand.push({ r: r, nn: nn });
                });
                const nonZero = cand.filter(function (c) { return c.r.n > 0; });
                if (cand.length === 1) apply(cand[0], 'satu digit');
                else if (nonZero.length === 1) apply(nonZero[0], 'satu digit');
            }
        }
        let def = 0;
        Object.keys(TABLE_SQFT).forEach(function (k) { def += (t[k] || 0) * TABLE_SQFT[k]; });
        t.sqftOffset = actual - def;
        return tableStatus(t);
    }
    /** Port cek_tabel.py: rows per jenis {key,label,tabel,denah,selisih,note} + status. counts = hasil countRacks. */
    function checkTable(counts, table) {
        const rows = [];
        let diff = 0;
        const exp = {
            g4: (table.g4 || 0) * 2, g3: (table.g3 || 0) * 2,                                     // gondola: sisi = 2 x unit
            w4: (table.w4 || 0) + (table.hang4 || 0) + (table.win4 || 0),                         // dinding = wall unit + wall hanging + window display
            w3: (table.w3 || 0) + (table.hang3 || 0) + (table.win3 || 0),
            end: table.end || 0
        };
        const extra = { w4: (table.hang4 || 0) + (table.win4 || 0), w3: (table.hang3 || 0) + (table.win3 || 0) };
        ['g4', 'g3', 'w4', 'w3', 'end'].forEach(function (k) {
            const den = counts[k] || 0;
            rows.push({ key: k, label: TABLE_LABEL[k], tabel: exp[k], denah: den, selisih: den - exp[k], note: extra[k] ? 'termasuk ' + extra[k] + ' wall hanging/window display' : '' });
            if (den !== exp[k]) diff++;
        });
        return { rows: rows, mismatches: diff, allOk: diff === 0, sqftTable: table.total, sqftCount: table.sqft };
    }

    /** Cocokkan tabel ke lantai: tabel milik lantai yang rentang-x nya memuat pusat tabel dan berada di bawahnya (terdekat). */
    function assignTablesToFloors(tableBoxes, floorRects) {
        const map = {}, used = {};
        tableBoxes.forEach(function (t, ti) {
            const cx = t.x + t.w / 2;
            let best = -1, bd = Infinity;
            floorRects.forEach(function (f, fi) {
                if (cx < f.x || cx > f.x + f.w) return;
                const d = t.y - (f.y + f.h);
                if (d > -f.h * 0.2 && d < bd) { bd = d; best = fi; }
            });
            if (best >= 0) { (map[best] = map[best] || []).push(ti); used[ti] = true; }
        });
        // tabel di luar rentang-x lantai mana pun (mis. di pojok kanan atas halaman satu-lantai): pasangkan ke lantai terdekat yang belum bertabel
        tableBoxes.forEach(function (t, ti) {
            if (used[ti]) return;
            const cx = t.x + t.w / 2, cy = t.y + t.h / 2;
            let best = -1, bd = Infinity;
            floorRects.forEach(function (f, fi) {
                if (map[fi]) return;
                const d = Math.hypot(cx - (f.x + f.w / 2), cy - (f.y + f.h / 2));
                if (d < bd) { bd = d; best = fi; }
            });
            if (best >= 0) (map[best] = map[best] || []).push(ti);
        });
        return map;
    }

    /** Baca tabel tiap lantai dengan OCR. ocrFn(grayCrop,w,h) -> Promise<string> (crop diperbesar & berbingkai oleh pemanggil). */
    async function readFloorTables(gray, W, H, floorRects, ocrFn) {
        const boxes = detectTables(gray, W, H), result = {}, warnings = [];
        const texts = [];
        for (let i = 0; i < boxes.length; i++) {
            const b = boxes[i], pad = 4;
            const x0 = Math.max(0, b.x - pad), y0 = Math.max(0, b.y - pad), x1 = Math.min(W, b.x + b.w + pad), y1 = Math.min(H, b.y + b.h + pad);
            const cw = x1 - x0, ch = y1 - y0, crop = new Uint8Array(cw * ch);
            for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) crop[y * cw + x] = gray[(y0 + y) * W + x0 + x];
            let txt = '';
            try {
                txt = await ocrFn(crop, cw, ch);
                // tabel terbaca tidak lengkap / total tidak cocok -> coba perbesaran lain, ambil bacaan terbaik
                if (/DISPLAY/i.test(txt) && /GONDOLA|FEET/i.test(txt)) {
                    const score = function (x) { const p = parseTable(x); return (p.ok ? 1000 : 0) + p.found * 10 + (p.total !== null ? 5 : 0); };
                    const others = [2, 4, 1.5];
                    for (let k = 0; k < others.length && !parseTable(txt).ok; k++) {
                        const alt = await ocrFn(crop, cw, ch, others[k]);
                        if (score(alt) > score(txt)) txt = alt;
                    }
                }
            } catch (err) { warnings.push('OCR tabel tidak tersedia: ' + (err && err.message || err)); break; }
            texts.push(txt);
        }
        const isTable = boxes.map(function (b, i) { return /DISPLAY/i.test(texts[i] || '') && /GONDOLA|FEET/i.test(texts[i] || ''); });
        const tb = boxes.filter(function (b, i) { return isTable[i]; });
        const tt = texts.filter(function (x, i) { return isTable[i]; });
        const map = assignTablesToFloors(tb, floorRects);
        Object.keys(map).forEach(function (fi) { result[fi] = parseTable(tt[map[fi][0]]); result[fi].box = tb[map[fi][0]]; result[fi].raw = tt[map[fi][0]]; });
        return { tables: result, warnings: warnings, found: tb.length };
    }

    /* ---------------------------------------------------------------------
       ALAMAT OTOMATIS — pola ular (skill `layout-rak-excel`, bagian "Alamat rak")
       Huruf depan = lantai (A=1, B=2, ..); G = gondola (island), W = dinding.
       Tampilan LANDSCAPE: denah portrait diputar 90 derajat supaya sisi depan (pintu/window) di KIRI.
       Gondola : satu kode per gondola (AG01..); dinomori melingkar searah jarum jam: end awal = -01,
                 sisi pertama (maju), end ujung, sisi kedua (balik).
       Lajur   : gondola dikelompokkan per lajur (rentang sumbu-x tampilan saling menumpuk), lajur dari kiri ke kanan;
                 arah baris pada lajur pertama = `startDir`, lajur berikutnya bergantian (ular).
       Dinding : satu jalur searah jarum jam (atas kiri->kanan, kanan atas->bawah, bawah kanan->kiri, kiri bawah->atas);
                 satu kode per segmen berurutan (AW01..), putus bila ganti sisi atau ada celah (pintu/jendela/tangga).
       --------------------------------------------------------------------- */
    function floorLetter(label) {
        const n = parseInt(label, 10);
        if (/^\d+$/.test(String(label)) && n >= 1 && n <= 26) return String.fromCharCode(64 + n);
        const m = /[A-Za-z]/.exec(String(label));
        return m ? m[0].toUpperCase() : 'X';
    }

    /** Putar persegi panjang dari koordinat denah ke tampilan. rot: 'none' | 'cw' | 'ccw' | '180'. */
    function toView(r, W, H, rot) {
        if (rot === 'cw') return { x: H - r.y - r.h, y: r.x, w: r.h, h: r.w };
        if (rot === 'ccw') return { x: r.y, y: W - r.x - r.w, w: r.h, h: r.w };
        if (rot === '180') return { x: W - r.x - r.w, y: H - r.y - r.h, w: r.w, h: r.h };
        return { x: r.x, y: r.y, w: r.w, h: r.h };
    }
    function pad2(n) { return (n < 10 ? '0' : '') + n; }

    /** Urutan melingkar satu gondola pada tampilan: mengembalikan racks berurutan. */
    function gondolaLoop(items) {
        const gx0 = Math.min.apply(null, items.map(function (q) { return q.v.x; })), gx1 = Math.max.apply(null, items.map(function (q) { return q.v.x + q.v.w; }));
        const gy0 = Math.min.apply(null, items.map(function (q) { return q.v.y; })), gy1 = Math.max.apply(null, items.map(function (q) { return q.v.y + q.v.h; }));
        const vertical = (gy1 - gy0) >= (gx1 - gx0);
        const cx = (gx0 + gx1) / 2, cy = (gy0 + gy1) / 2;
        const ends = items.filter(function (q) { return q.r.size === 'End'; }), sides = items.filter(function (q) { return q.r.size !== 'End'; });
        const C = function (q) { return { x: q.v.x + q.v.w / 2, y: q.v.y + q.v.h / 2 }; };
        let first = [], far = [], s1 = [], s2 = [];
        if (vertical) {   // awal = bawah, sisi1 = kiri (naik), ujung = atas, sisi2 = kanan (turun)
            s1 = sides.filter(function (q) { return C(q).x < cx; }).sort(function (a, b) { return C(b).y - C(a).y; });
            s2 = sides.filter(function (q) { return C(q).x >= cx; }).sort(function (a, b) { return C(a).y - C(b).y; });
            ends.forEach(function (q) { (C(q).y >= cy ? first : far).push(q); });
        } else {          // awal = kiri, sisi1 = atas (ke kanan), ujung = kanan, sisi2 = bawah (balik)
            s1 = sides.filter(function (q) { return C(q).y < cy; }).sort(function (a, b) { return C(a).x - C(b).x; });
            s2 = sides.filter(function (q) { return C(q).y >= cy; }).sort(function (a, b) { return C(b).x - C(a).x; });
            ends.forEach(function (q) { (C(q).x < cx ? first : far).push(q); });
        }
        return { order: first.concat(s1, far, s2), vertical: vertical, box: { x0: gx0, x1: gx1, y0: gy0, y1: gy1 } };
    }

    /**
     * Beri alamat. racks/gondolas = hasil groupRacks. opts: {floor:'1', W,H (ukuran denah), rot, startDir:'up'|'down', units}.
     * Mengisi r.address, r.code, r.no; mengembalikan {gondolas:n, wallSegments:n, warnings:[]}.
     */
    function assignAddresses(racks, gondolas, opts) {
        const L = floorLetter(opts.floor), u = opts.units || { d: 18, L4: 50 }, warnings = [];
        const view = function (r) { return toView(r, opts.W, opts.H, opts.rot || 'none'); };
        racks.forEach(function (r) { r.address = ''; r.code = ''; r.no = 0; });

        // ---- gondola
        const gl = gondolas.map(function (g) {
            const mem = racks.filter(function (r) { return r.kind === 'G' && r.gondola === g.id; }).map(function (r) { return { r: r, v: view(r) }; });
            return mem.length ? Object.assign({ g: g }, gondolaLoop(mem), { mem: mem }) : null;
        }).filter(Boolean);
        const loose = racks.filter(function (r) { return r.kind === 'G' && r.gondola < 0; });   // end stop tanpa gondola
        loose.forEach(function (r) { const v = view(r); gl.push(Object.assign({ g: null }, gondolaLoop([{ r: r, v: v }]), { mem: [{ r: r, v: v }] })); warnings.push('End stop tanpa gondola diberi kode sendiri.'); });
        // lajur = kelompok gondola yang pusat sumbu-x tampilannya berdekatan (jarak antar-pusat <= laneGap, bawaan 3.5 x kedalaman rak).
        // (Pengelompokan menurut rentang yang menumpuk gagal bila ada satu gondola panjang yang membentang melintasi semua lajur.)
        // Gondola mayoritas TEGAK di tampilan (kolom-kolom) -> lajur = satu kolom (pusat-x hampir sama; gondola bertumpuk satu kolom).
        // Mayoritas MENDATAR (deretan melintang, seperti acuan XKTI) -> lajur = pita lebar (celah antar-pusat 3.5 x kedalaman).
        const vertMajor = gl.filter(function (g) { return g.vertical; }).length * 2 >= gl.length;
        const laneGap = opts.laneGap || (vertMajor ? 0.9 : 3.5) * u.d;
        const byX = gl.slice().sort(function (a, b) { return (a.box.x0 + a.box.x1) - (b.box.x0 + b.box.x1); });
        const stripes = [];
        byX.forEach(function (g) {
            const cx = (g.box.x0 + g.box.x1) / 2, s = stripes[stripes.length - 1];
            if (s && cx - s.lastCx <= laneGap) { s.items.push(g); s.lastCx = cx; } else stripes.push({ items: [g], lastCx: cx });
        });
        let counter = 0, up = (opts.startDir || 'up') === 'up';
        stripes.forEach(function (s) {
            // baris = kelompok pusat-y yang berdekatan; urut sesuai arah lajur; dalam baris kiri->kanan
            const rows = [];
            s.items.slice().sort(function (a, b) { return (a.box.y0 + a.box.y1) - (b.box.y0 + b.box.y1); }).forEach(function (g) {
                const cy = (g.box.y0 + g.box.y1) / 2, row = rows[rows.length - 1];
                if (row && Math.abs(row.cy - cy) <= u.d) { row.items.push(g); row.cy = (row.cy * (row.items.length - 1) + cy) / row.items.length; } else rows.push({ cy: cy, items: [g] });
            });
            if (up) rows.reverse();                                            // 'up' = dari bawah ke atas
            rows.forEach(function (row) {
                row.items.sort(function (a, b) { return a.box.x0 - b.box.x0; }).forEach(function (g) {
                    counter++;
                    const code = L + 'G' + pad2(counter);
                    g.order.forEach(function (q, i) { q.r.code = code; q.r.no = i + 1; q.r.address = code + '-' + pad2(i + 1); });
                });
            });
            up = !up;
        });

        // ---- dinding: jalur searah jarum jam mengelilingi seluruh rak
        const wall = racks.filter(function (r) { return r.kind === 'W'; }).map(function (r) { return { r: r, v: view(r) }; });
        const all = racks.map(view);
        let segs = 0;
        if (wall.length) {
            const minX = Math.min.apply(null, all.map(function (v) { return v.x; })), maxX = Math.max.apply(null, all.map(function (v) { return v.x + v.w; }));
            const minY = Math.min.apply(null, all.map(function (v) { return v.y; })), maxY = Math.max.apply(null, all.map(function (v) { return v.y + v.h; }));
            wall.forEach(function (q) {
                const dT = q.v.y - minY, dB = maxY - (q.v.y + q.v.h), dL = q.v.x - minX, dR = maxX - (q.v.x + q.v.w);
                const m = Math.min(dT, dB, dL, dR);
                q.side = m === dT ? 0 : m === dR ? 1 : m === dB ? 2 : 3;   // 0 atas, 1 kanan, 2 bawah, 3 kiri
                if (m > 2.5 * u.L4) q.r.flag = q.r.flag || 'dinding-di-tengah';
            });
            const key = function (q) {
                const cx = q.v.x + q.v.w / 2, cy = q.v.y + q.v.h / 2;
                return q.side * 1e6 + (q.side === 0 ? cx : q.side === 1 ? cy : q.side === 2 ? (1e5 - cx) : (1e5 - cy));
            };
            wall.sort(function (a, b) { return key(a) - key(b); });
            let prev = null, no = 0, code = '';
            wall.forEach(function (q) {
                const brk = !prev || prev.side !== q.side || (function () {
                    const along = q.side % 2 === 0 ? (q.side === 0 ? q.v.x - (prev.v.x + prev.v.w) : prev.v.x - (q.v.x + q.v.w)) : (q.side === 1 ? q.v.y - (prev.v.y + prev.v.h) : prev.v.y - (q.v.y + q.v.h));
                    return along > 1.6 * u.L4;
                })();
                if (brk) { segs++; no = 0; code = L + 'W' + pad2(segs); }
                no++; q.r.code = code; q.r.no = no; q.r.address = code + '-' + pad2(no);
                prev = q;
            });
        }
        return { gondolas: gl.length, stripes: stripes.length, wallSegments: segs, warnings: warnings };
    }

    if (typeof module !== 'undefined' && module.exports) module.exports = { findClosedRects: findClosedRects, minRect: minRect, slantAngles: slantAngles, stripedCells: stripedCells, findExtraRacks: findExtraRacks, rotateGray: rotateGray, addLine: addLine, pickSensitivity: pickSensitivity, lineThresholds: lineThresholds, createCleanState: createCleanState, undoClean: undoClean, restoreAt: restoreAt, deleteAt: deleteAt, toggleTextAt: toggleTextAt, tableStatus: tableStatus, assignAddresses: assignAddresses, toView: toView, floorLetter: floorLetter, detectTables: detectTables, parseTable: parseTable, checkTable: checkTable, assignTablesToFloors: assignTablesToFloors, readFloorTables: readFloorTables, recognitionMask: recognitionMask, measureUnits: measureUnits, splitCells: splitCells, classifyCells: classifyCells, groupRacks: groupRacks, countRacks: countRacks, recognize: recognize, diagMask: diagMask, detect: detect, detectFloors: detectFloors, analyzeFloor: analyzeFloor, createCleanState: createCleanState, restoreAt: restoreAt, deleteAt: deleteAt, toggleTextAt: toggleTextAt, undoClean: undoClean, findProtectedRects: findProtectedRects, selectOcrCandidates: selectOcrCandidates, matchesProtectWord: matchesProtectWord, otsuThreshold: otsuThreshold, PRESETS: PRESETS };
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    /* ---------------------------------------------------------------------
       PDF.js (dimuat hanya saat konverter dibuka)
       --------------------------------------------------------------------- */
    const PDFJS_VER = '3.11.174';
    const PDFJS_SRC = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/' + PDFJS_VER + '/pdf.min.js';
    const PDFJS_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/' + PDFJS_VER + '/pdf.worker.min.js';

    function ensurePdfJs() {
        if (window.pdfjsLib) return Promise.resolve();
        return new Promise(function (resolve, reject) {
            const s = document.createElement('script');
            s.src = PDFJS_SRC;
            s.onload = function () { window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER; resolve(); };
            s.onerror = function () { reject(new Error('Library PDF.js gagal dimuat. Periksa koneksi internet lalu coba lagi.')); };
            document.head.appendChild(s);
        });
    }

    /* ---------------------------------------------------------------------
       UTIL
       --------------------------------------------------------------------- */
    function esc(v) {
        return String(v === null || v === undefined ? '' : v)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }
    function tick() { return new Promise(function (r) { setTimeout(r, 25); }); }
    function r1(n) { return Math.round(n * 10) / 10; }

    const BTN = 'px-3 py-2 rounded-xl text-xs font-bold border transition disabled:opacity-50 ';
    const BTN_DARK = BTN + 'bg-slate-900 hover:bg-slate-700 text-white border-slate-900';
    const BTN_LIGHT = BTN + 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200';

    /* ---------------------------------------------------------------------
       KONVERTER (UI)
       --------------------------------------------------------------------- */
    let S = null; // state sesi aktif

    function open(opts) {
        if (S) close();
        S = {
            opts: opts,
            file: opts.file,
            pdf: null, page: 1, pages: 1,
            quality: 2400,
            canvas: null,
            regions: [],            // {id,x,y,w,h,floor}
            nextId: 1,
            step: 1,
            busy: '',
            error: '',
            tables: [], tableBoxes: [], tableWarn: '', notes: [],   // langkah 2: tabel TOTAL DISPLAY AREA per lantai (+ catatan)
            clean: [],              // langkah 3, per lantai: {floor,w,h,rx,ry,cs,warn,orig}
            cleanActive: 0,
            tool: 'pulihkan',       // pulihkan | hapus | teks
            showOrig: false,        // layout asli sebagai pembanding (langkah 3)
            rec: [],                // langkah 4-7, per lantai: {floor,w,h,units,racks,gons,none,linesUrl,rot,dir,addr}
            ractive: 0, sel: -1,
            rmode: 'ubah',          // langkah 5: ubah | hapus | tambah
            rsize: '4ft',
            ocrObj: null,
            zoom1: 1, zoom2: 1,
            saving: false
        };
        buildShell();
        loadFile();
    }

    function close() {
        if (!S) return;
        document.removeEventListener('keydown', onKey);
        if (S.ocrObj) { S.ocrObj.close(); S.ocrObj = null; }
        if (S.pdf && S.pdf.destroy) { try { S.pdf.destroy(); } catch (e) { /* abaikan */ } }
        const root = document.getElementById('dc-root');
        if (root) root.remove();
        S = null;
    }

    function onKey(e) { if (e.key === 'Escape' && S && !S.saving) close(); }

    function buildShell() {
        const root = document.createElement('div');
        root.id = 'dc-root';
        root.className = 'fixed inset-0 z-[200] bg-white flex flex-col';
        root.setAttribute('role', 'dialog');
        root.setAttribute('aria-modal', 'true');
        root.setAttribute('aria-label', 'Konversi denah');
        root.innerHTML =
            '<header class="flex items-center gap-3 px-4 py-3 border-b border-slate-200">' +
            '<div class="min-w-0"><h3 class="text-sm font-black text-slate-800 truncate">Konversi denah menjadi layout interaktif</h3>' +
            '<p id="dc-sub" class="text-[11px] font-medium text-slate-500 truncate"></p></div>' +
            '<button type="button" data-dc="close" class="ml-auto ' + BTN_LIGHT + '">Tutup</button></header>' +
            '<div class="flex-1 min-h-0 flex flex-col lg:flex-row">' +
            '<div id="dc-stage" class="flex-1 min-h-0 min-w-0 overflow-auto bg-slate-50 p-3"></div>' +
            '<aside id="dc-side" class="lg:w-80 flex-shrink-0 max-h-[45vh] lg:max-h-none border-t lg:border-t-0 lg:border-l border-slate-200 p-4 overflow-y-auto"></aside></div>';
        document.body.appendChild(root);
        document.addEventListener('keydown', onKey);
        root.addEventListener('click', onClick);
        root.addEventListener('change', onChange);
        root.addEventListener('input', onInput);
    }

    function $(id) { return document.getElementById(id); }

    /* ----- memuat file -> canvas ----- */
    async function loadFile() {
        S.busy = 'Membuka file…'; S.error = ''; renderSide();
        $('dc-sub').textContent = S.file.name;
        try {
            if (/\.pdf$/i.test(S.file.name) || S.file.type === 'application/pdf') {
                await ensurePdfJs();
                const buf = await S.file.arrayBuffer();
                S.pdf = await window.pdfjsLib.getDocument({ data: buf }).promise;
                S.pages = S.pdf.numPages;
            } else {
                S.pdf = null; S.pages = 1;
            }
            await renderPage();
        } catch (err) {
            S.error = 'Gagal membuka file: ' + (err && err.message || err);
            S.busy = '';
            renderStage(); renderSide();
        }
    }

    async function renderPage() {
        S.busy = 'Menggambar halaman…'; S.regions = []; S.results = []; S.clean = []; S.step = 1;
        renderSide();
        await tick();
        const c = document.createElement('canvas');
        const ctx = c.getContext('2d', { willReadFrequently: true });
        if (S.pdf) {
            const page = await S.pdf.getPage(S.page);
            const vp1 = page.getViewport({ scale: 1 });
            let scale = S.quality / vp1.width;
            if (vp1.height * scale > 4200) scale = 4200 / vp1.height;
            const vp = page.getViewport({ scale: scale });
            c.width = Math.round(vp.width); c.height = Math.round(vp.height);
            ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
            await page.render({ canvasContext: ctx, viewport: vp }).promise;
        } else {
            const url = URL.createObjectURL(S.file);
            try {
                const img = await new Promise(function (res, rej) {
                    const im = new Image();
                    im.onload = function () { res(im); };
                    im.onerror = function () { rej(new Error('Gambar tidak bisa dibaca.')); };
                    im.src = url;
                });
                let scale = S.quality / img.naturalWidth;
                if (img.naturalHeight * scale > 4200) scale = 4200 / img.naturalHeight;
                c.width = Math.round(img.naturalWidth * scale); c.height = Math.round(img.naturalHeight * scale);
                ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
                ctx.drawImage(img, 0, 0, c.width, c.height);
            } finally { URL.revokeObjectURL(url); }
        }
        S.canvas = c; S.busy = '';
        // usulan area lantai otomatis (v2 §3.4); pengguna tetap bisa mengubahnya
        S.autoFloors = 0;
        try {
            const id = ctx.getImageData(0, 0, c.width, c.height).data, g = new Uint8Array(c.width * c.height);
            for (let i = 0, p = 0; i < g.length; i++, p += 4) g[i] = (id[p] * 299 + id[p + 1] * 587 + id[p + 2] * 114) / 1000;
            const fl = detectFloors(g, c.width, c.height);
            S.regions = fl.map(function (b, i) { return { id: S.nextId++, x: b.x, y: b.y, w: b.w, h: b.h, floor: String(i + 1) }; });
            S.autoFloors = S.regions.length;
        } catch (err) { S.regions = []; }
        renderStage(); renderSide();
    }

    /* ----- render ----- */
    function render() { renderStage(); renderSide(); }

    function renderStage() {
        const st = $('dc-stage');
        if (!st) return;
        if (S.error) { st.innerHTML = '<p class="text-xs font-semibold text-rose-700 p-4">' + esc(S.error) + '</p>'; return; }
        if (!S.canvas) { st.innerHTML = '<p class="text-xs font-semibold text-slate-500 p-4">' + esc(S.busy || 'Memuat…') + '</p>'; return; }
        if (S.step === 1) renderStage1(st);
        else if (S.step === 2) renderStageTable(st);
        else if (S.step === 3) renderStageClean(st);
        else if (S.step === 4 || S.step === 5) renderStageRack(st);
        else if (S.step === 6) renderStageAddr(st);
        else renderStageCompare(st);
    }

    /* ===== LANGKAH 1: pilih area ===== */
    function renderStage1(st) {
        const disp = Math.max(0.05, (st.clientWidth - 24) / S.canvas.width) * S.zoom1;
        const w = S.canvas.width * disp, h = S.canvas.height * disp;
        st.innerHTML =
            '<div class="flex items-center gap-2 mb-2 sticky left-0">' +
            '<button type="button" data-dc="zoom1" data-v="-" class="' + BTN_LIGHT + '" aria-label="Perkecil">−</button>' +
            '<button type="button" data-dc="zoom1" data-v="+" class="' + BTN_LIGHT + '" aria-label="Perbesar">+</button>' +
            '<button type="button" data-dc="zoom1" data-v="0" class="' + BTN_LIGHT + '">Pas layar</button>' +
            '<span class="text-[11px] font-medium text-slate-500">Tarik kotak di sekitar denah utama tiap lantai.</span></div>' +
            '<div id="dc-wrap" class="relative inline-block bg-white border border-slate-200" style="width:' + w + 'px;height:' + h + 'px">' +
            '<canvas id="dc-cv" class="block" style="width:' + w + 'px;height:' + h + 'px"></canvas>' +
            '<div id="dc-ov" class="absolute inset-0 cursor-crosshair touch-none"></div></div>';
        const cv = $('dc-cv');
        cv.width = S.canvas.width; cv.height = S.canvas.height;
        cv.getContext('2d').drawImage(S.canvas, 0, 0);
        drawRegions(disp);
        bindDraw($('dc-ov'), disp, function (box) {
            if (box.w < 40 || box.h < 40) return;
            S.regions.push({ id: S.nextId++, x: Math.round(box.x), y: Math.round(box.y), w: Math.round(box.w), h: Math.round(box.h), floor: nextFloorName() });
            renderStage(); renderSide();
        });
    }

    function nextFloorName() {
        const used = {};
        S.regions.forEach(function (r) { used[String(r.floor).toUpperCase()] = true; });
        for (let i = 1; i < 60; i++) if (!used[String(i)]) return String(i);
        return '1';
    }

    function drawRegions(disp) {
        const ov = $('dc-ov');
        S.regions.forEach(function (r) {
            const d = document.createElement('div');
            d.className = 'absolute border-2 border-slate-900 bg-slate-900/10 pointer-events-none';
            d.style.cssText = 'left:' + r.x * disp + 'px;top:' + r.y * disp + 'px;width:' + r.w * disp + 'px;height:' + r.h * disp + 'px';
            d.innerHTML = '<span class="absolute -top-0 left-0 bg-slate-900 text-white text-[11px] font-bold px-2 py-0.5">Lantai ' + esc(r.floor) + '</span>';
            ov.appendChild(d);
        });
    }

    /** Tarik-untuk-gambar-kotak pada elemen (pointer events: mouse + sentuh). cb({x,y,w,h}) dalam koordinat sumber. */
    function bindDraw(el, disp, cb) {
        let start = null, tmp = null;
        el.addEventListener('pointerdown', function (e) {
            if (e.button !== undefined && e.button !== 0) return;
            const b = el.getBoundingClientRect();
            start = { x: e.clientX - b.left, y: e.clientY - b.top, b: b };
            tmp = document.createElement('div');
            tmp.className = 'absolute border-2 border-dashed border-slate-900 bg-slate-900/10 pointer-events-none';
            el.appendChild(tmp);
            try { el.setPointerCapture(e.pointerId); } catch (err) { /* abaikan */ }
            e.preventDefault();
        });
        el.addEventListener('pointermove', function (e) {
            if (!start) return;
            const x = Math.max(0, Math.min(start.b.width, e.clientX - start.b.left));
            const y = Math.max(0, Math.min(start.b.height, e.clientY - start.b.top));
            tmp.style.left = Math.min(start.x, x) + 'px'; tmp.style.top = Math.min(start.y, y) + 'px';
            tmp.style.width = Math.abs(x - start.x) + 'px'; tmp.style.height = Math.abs(y - start.y) + 'px';
        });
        function end(e) {
            if (!start) return;
            const x = Math.max(0, Math.min(start.b.width, e.clientX - start.b.left));
            const y = Math.max(0, Math.min(start.b.height, e.clientY - start.b.top));
            const box = { x: Math.min(start.x, x) / disp, y: Math.min(start.y, y) / disp, w: Math.abs(x - start.x) / disp, h: Math.abs(y - start.y) / disp };
            if (tmp && tmp.parentNode) tmp.parentNode.removeChild(tmp);
            start = null; tmp = null;
            cb(box);
        }
        el.addEventListener('pointerup', end);
        el.addEventListener('pointercancel', function () { if (tmp && tmp.parentNode) tmp.parentNode.removeChild(tmp); start = null; tmp = null; });
    }

    /* ===== LANGKAH 2: bersihkan garis ===== */
    const TESS_SRC = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';

    function withTimeout(promise, ms, msg) {
        return new Promise(function (resolve, reject) {
            const t = setTimeout(function () { reject(new Error(msg)); }, ms);
            promise.then(function (v) { clearTimeout(t); resolve(v); }, function (e) { clearTimeout(t); reject(e); });
        });
    }

    function loadScriptOnce(src) {
        return new Promise(function (resolve, reject) {
            const el = document.createElement('script');
            el.src = src; el.onload = resolve;
            el.onerror = function () { reject(new Error('Gagal memuat ' + src)); };
            document.head.appendChild(el);
        });
    }

    /** Pekerja OCR (Tesseract.js dari jsDelivr, dimuat malas). Gagal -> lempar error; pemanggil menampilkan peringatan. */
    async function makeOcr() {
        if (!window.Tesseract) await withTimeout(loadScriptOnce(TESS_SRC), 30000, 'Pustaka OCR tidak termuat (offline/diblokir)');
        const worker = await withTimeout(window.Tesseract.createWorker('eng'), 90000, 'Data bahasa OCR tidak termuat');
        await worker.setParameters({ tessedit_pageseg_mode: '6' });
        return {
            fn: async function (gray, w, h, scale) {       // blok diperbesar (bawaan 3x) + bingkai putih
                const c = document.createElement('canvas'), pad = 20, k = scale || 3;
                c.width = w * k + 2 * pad; c.height = h * k + 2 * pad;
                const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
                const t = document.createElement('canvas'); t.width = w; t.height = h;
                const id = t.getContext('2d').createImageData(w, h);
                for (let i = 0, p = 0; i < gray.length; i++, p += 4) { id.data[p] = id.data[p + 1] = id.data[p + 2] = gray[i]; id.data[p + 3] = 255; }
                t.getContext('2d').putImageData(id, 0, 0);
                x.imageSmoothingEnabled = true; x.drawImage(t, pad, pad, w * k, h * k);
                const r = await worker.recognize(c);
                return r.data.text;
            },
            close: function () { try { worker.terminate(); } catch (e) { /* abaikan */ } }
        };
    }

    function cropGray(rg) {
        const ctx = S.canvas.getContext('2d', { willReadFrequently: true });
        const x = Math.max(0, Math.min(S.canvas.width - 1, rg.x)), y = Math.max(0, Math.min(S.canvas.height - 1, rg.y));
        const w = Math.max(1, Math.min(S.canvas.width - x, rg.w)), h = Math.max(1, Math.min(S.canvas.height - y, rg.h));
        const img = ctx.getImageData(x, y, w, h).data, gray = new Uint8Array(w * h);
        for (let p = 0, q = 0; p < gray.length; p++, q += 4) gray[p] = (img[q] * 299 + img[q + 1] * 587 + img[q + 2] * 114) / 1000;
        return { x: x, y: y, w: w, h: h, gray: gray };
    }

    async function runClean() {
        S.error = ''; S.busy = 'Menyiapkan pembersihan garis…'; renderSide();
        const list = [];
        let ocr = null, ocrWarn = '';
        try {
            S.busy = 'Memuat pembaca teks (OCR) untuk melindungi label…'; renderSide();
            try { ocr = await getOcr(); } catch (err) { ocrWarn = 'OCR tidak tersedia (' + (err && err.message || err) + '). Label seperti UTILITY/CCTV ROOM bisa ikut terhapus: periksa dan pakai alat Teks untuk mengembalikannya.'; }
            for (let i = 0; i < S.regions.length; i++) {
                const rg = S.regions[i];
                S.busy = 'Membersihkan garis lantai ' + rg.floor + '… (' + (i + 1) + '/' + S.regions.length + ')'; renderSide();
                await tick();
                const c = cropGray(rg);
                let prot = { rects: [], warning: ocrWarn };
                if (ocr) prot = await findProtectedRects(c.gray, c.w, c.h, ocr.fn);
                let res, used = S.sens || 'auto', info = null;
                if (used === 'auto') {
                    S.busy = 'Memilih sensitivitas garis lantai ' + rg.floor + ' (dicocokkan ke tabel)…'; renderSide(); await tick();
                    const t = S.tables[i] && S.tables[i].ok ? S.tables[i] : null;
                    const pk = pickSensitivity(c.gray, c.w, c.h, prot.rects, t);
                    res = pk.res; used = pk.sens; info = t ? pk.info : null;
                } else res = analyzeFloor(c.gray, c.w, c.h, { protect: prot.rects, sens: used });
                const cs = createCleanState(res, c.w, c.h);
                cs.protectRects = prot.rects;
                list.push({ floor: String(rg.floor).trim().toUpperCase(), w: c.w, h: c.h, rx: c.x, ry: c.y, cs: cs, gray: c.gray, sensUsed: used, sensInfo: info, warn: prot.warning || '', orig: null });
            }
        } catch (err) {
            S.busy = ''; S.error = 'Pembersihan gagal: ' + (err && err.message || err); render(); return;
        }
        S.clean = list; S.cleanActive = 0; S.step = 3; S.busy = ''; S.zoom2 = 1; S.rec = [];
        render();
    }

    function origCanvas(c) {
        if (!c.orig) {
            const o = document.createElement('canvas'); o.width = c.w; o.height = c.h;
            o.getContext('2d').drawImage(S.canvas, c.rx, c.ry, c.w, c.h, 0, 0, c.w, c.h);
            c.orig = o;
        }
        return c.orig;
    }

    /** Hitam = dipertahankan; merah = garis yang dihapus (bisa dipulihkan); layout asli samar bila pembanding dinyalakan. */
    function paintClean(cv, c) {
        cv.width = c.w; cv.height = c.h;
        const ctx = cv.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.w, c.h);
        if (S.showOrig) { ctx.globalAlpha = 0.3; ctx.drawImage(origCanvas(c), 0, 0); ctx.globalAlpha = 1; }
        const img = ctx.getImageData(0, 0, c.w, c.h), d = img.data, out = c.cs.out, lab = c.cs.lab;
        for (let i = 0, p = 0; i < out.length; i++, p += 4) {
            if (out[i]) { d[p] = 0; d[p + 1] = 0; d[p + 2] = 0; d[p + 3] = 255; }
            else if (lab[i]) { d[p] = 225; d[p + 1] = 29; d[p + 2] = 72; d[p + 3] = 255; }   // rose-600
        }
        ctx.putImageData(img, 0, 0);
    }

    function renderStageClean(st) {
        const c = S.clean[S.cleanActive];
        if (!c) { st.innerHTML = ''; return; }
        const tabs = S.clean.map(function (f, i) {
            return '<button type="button" data-dc="ctab" data-v="' + i + '" class="' + (i === S.cleanActive ? BTN_DARK : BTN_LIGHT) + '">Lantai ' + esc(f.floor) + '</button>';
        }).join('');
        const disp = Math.max(0.05, (st.clientWidth - 24) / c.w) * S.zoom2;
        const w = c.w * disp, h = c.h * disp, cs = c.cs;
        const boxes = cs.blocks.map(function (b) {
            return '<rect x="' + (b.x - 2) + '" y="' + (b.y - 2) + '" width="' + (b.w + 4) + '" height="' + (b.h + 4) + '" fill="none" class="' + (b.restored ? 'stroke-emerald-600' : 'stroke-slate-500') + '" stroke-width="1" vector-effect="non-scaling-stroke"' + (b.restored ? '' : ' stroke-dasharray="3 2"') + '/>';
        }).join('') + cs.protectRects.map(function (r) {
            return '<rect x="' + r.x + '" y="' + r.y + '" width="' + r.w + '" height="' + r.h + '" fill="none" class="stroke-emerald-600" stroke-width="2" vector-effect="non-scaling-stroke"/>';
        }).join('');
        st.innerHTML =
            '<div class="flex flex-wrap items-center gap-2 mb-2 sticky left-0">' + tabs +
            '<span class="mx-1 w-px h-5 bg-slate-200"></span>' +
            '<button type="button" data-dc="zoom2" data-v="-" class="' + BTN_LIGHT + '" aria-label="Perkecil">−</button>' +
            '<button type="button" data-dc="zoom2" data-v="+" class="' + BTN_LIGHT + '" aria-label="Perbesar">+</button>' +
            '<button type="button" data-dc="zoom2" data-v="0" class="' + BTN_LIGHT + '">Pas layar</button></div>' +
            '<div id="dc-wrap3" class="relative inline-block bg-white border border-slate-200 touch-none" style="width:' + w + 'px;height:' + h + 'px">' +
            '<canvas id="dc-cv3" class="block" style="width:' + w + 'px;height:' + h + 'px"></canvas>' +
            '<svg viewBox="0 0 ' + c.w + ' ' + c.h + '" class="absolute inset-0 pointer-events-none" style="width:' + w + 'px;height:' + h + 'px">' + boxes + '</svg>' +
            '<div id="dc-ov3" class="absolute inset-0 cursor-pointer" data-disp="' + disp + '"></div></div>';
        paintClean($('dc-cv3'), c);
        if (S.tool === 'garis') { bindLineTool($('dc-ov3'), disp, c); return; }
        $('dc-ov3').addEventListener('click', function (e) {
            const b = e.currentTarget.getBoundingClientRect();
            const x = (e.clientX - b.left) / disp, y = (e.clientY - b.top) / disp;
            const r = Math.max(3, Math.round(7 / disp));
            let res;
            if (S.tool === 'pulihkan') res = restoreAt(c.cs, x, y, r);
            else if (S.tool === 'hapus') res = deleteAt(c.cs, x, y, r);
            else res = toggleTextAt(c.cs, x, y);
            S.hint = res.ok ? '' : (S.tool === 'pulihkan' ? 'Tidak ada garis merah di titik itu.' : S.tool === 'hapus' ? 'Tidak ada garis hitam di titik itu.' : 'Tidak ada blok teks di titik itu.');
            paintClean($('dc-cv3'), c);
            renderStage(); renderSide();
        });
    }

    /* =====================================================================
       LANGKAH 2, 4-7 (v3): catatan & tabel -> kenali & ukur -> cek tabel -> alamat -> bandingkan & simpan
       (urutan kerja meniru skill `layout-rak-excel`)
       ===================================================================== */
    const STEPS = ['Area lantai', 'Catatan & tabel', 'Bersihkan garis', 'Kenali & ukur', 'Cek tabel', 'Alamat', 'Bandingkan & simpan'];
    const TAB_KEYS = [['g4', 'Gondola 4ft'], ['g3', 'Gondola 3ft'], ['w4', 'Wall unit 4ft'], ['w3', 'Wall unit 3ft'], ['end', 'End stop']];
    const ROTS = [['none', 'Tanpa putar'], ['cw', '90° searah jarum jam'], ['ccw', '90° berlawanan'], ['180', '180°']];

    async function getOcr() {
        if (!S.ocrObj) S.ocrObj = await makeOcr();
        return S.ocrObj;
    }

    function newTable() { return tableStatus({ g4: 0, g3: 0, w4: 0, w3: 0, end: 0, hang4: 0, win4: 0, win3: 0, total: null, found: 0, manual: true }); }

    function pageGray() {
        const c = S.canvas, d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data, g = new Uint8Array(c.width * c.height);
        for (let i = 0, p = 0; i < g.length; i++, p += 4) g[i] = (d[p] * 299 + d[p + 1] * 587 + d[p + 2] * 114) / 1000;
        return g;
    }

    /** Langkah 1 -> 2: baca tabel TOTAL DISPLAY AREA tiap lantai (OCR). Gagal -> peringatan + isi manual. */
    async function runTables() {
        if (!S.regions.length) { S.hint = 'Tandai minimal satu lantai dulu.'; renderSide(); return; }
        S.error = ''; S.hint = ''; S.busy = 'Membaca tabel TOTAL DISPLAY AREA (OCR)…'; renderSide();
        S.tables = S.regions.map(newTable); S.tableWarn = ''; S.tableBoxes = [];
        try {
            await tick();
            const gray = pageGray(), W = S.canvas.width, H = S.canvas.height;
            S.tableBoxes = detectTables(gray, W, H);
            let ocr = null;
            try { ocr = await getOcr(); } catch (err) { S.tableWarn = 'OCR tidak tersedia (' + (err && err.message || err) + '). Isi angka tabel secara manual dari gambar.'; }
            if (ocr) {
                const r = await readFloorTables(gray, W, H, S.regions, ocr.fn);
                if (r.warnings.length) S.tableWarn = r.warnings[0];
                else if (!r.found) S.tableWarn = 'Tabel TOTAL DISPLAY AREA tidak ditemukan di halaman. Isi angka tabel manual dari gambar.';
                Object.keys(r.tables).forEach(function (fi) { S.tables[Number(fi)] = r.tables[fi]; });
            }
        } catch (err) { S.tableWarn = 'Gagal membaca tabel: ' + (err && err.message || err); }
        S.step = 2; S.busy = ''; render();
    }

    function renderStageTable(st) {
        const disp = Math.max(0.05, (st.clientWidth - 24) / S.canvas.width);
        const w = S.canvas.width * disp, h = S.canvas.height * disp;
        const ov = S.regions.map(function (r) {
            return '<div class="absolute border-2 border-slate-900 bg-slate-900/5 pointer-events-none" style="left:' + r.x * disp + 'px;top:' + r.y * disp + 'px;width:' + r.w * disp + 'px;height:' + r.h * disp + 'px"><span class="absolute left-0 top-0 bg-slate-900 text-white text-[11px] font-bold px-2 py-0.5">Lantai ' + esc(r.floor) + '</span></div>';
        }).join('') + (S.tableBoxes || []).map(function (b) {
            return '<div class="absolute border-2 border-dashed border-slate-500 pointer-events-none" style="left:' + b.x * disp + 'px;top:' + b.y * disp + 'px;width:' + b.w * disp + 'px;height:' + b.h * disp + 'px"></div>';
        }).join('');
        st.innerHTML = '<p class="text-[11px] font-medium text-slate-500 mb-2">Kotak hitam = lantai; kotak putus-putus = tabel yang dibaca. Periksa angka di panel kanan dengan gambar.</p>' +
            '<div class="relative inline-block bg-white border border-slate-200" style="width:' + w + 'px;height:' + h + 'px"><canvas id="dc-cvt" class="block" style="width:' + w + 'px;height:' + h + 'px"></canvas>' + ov + '</div>';
        const cv = $('dc-cvt'); cv.width = S.canvas.width; cv.height = S.canvas.height; cv.getContext('2d').drawImage(S.canvas, 0, 0);
    }

    /* ----- pengenalan (langkah 3 -> 4) ----- */
    function frontRot(w, h) { return h > w ? 'cw' : 'none'; }     // aturan skill: denah portrait diputar 90° (pintu di kiri); landscape tetap

    function recognizeFloor(c, units) {
        const mask = recognitionMask(c.cs.out, c.cs.lineDel), W = c.w, H = c.h;
        const gray = new Uint8Array(W * H);
        for (let i = 0; i < gray.length; i++) gray[i] = mask[i] ? 0 : 255;
        const boxes = detect(gray, W, H, PRESETS.normal);
        const textBlocks = c.cs.blocks.filter(function (b) { return !b.restored; });
        const r = recognize(mask, W, H, boxes, { textBlocks: textBlocks, units: units || null, gray: c.gray, hatchMask: c.cs.Dbase !== c.cs.D ? c.cs.Dbase : null });
        return { mask: mask, r: r };
    }

    function runRecognize() {
        S.error = ''; S.hint = ''; S.busy = 'Mengenali rak…'; renderSide();
        setTimeout(function () {
            try {
                const rec = [];
                S.clean.forEach(function (c, i) {
                    const old = S.rec[i];
                    const x = recognizeFloor(c, null);
                    if (!x.r.ok) throw new Error('Lantai ' + c.floor + ': ' + x.r.error);
                    rec.push({ floor: c.floor, w: c.w, h: c.h, units: x.r.units, racks: x.r.racks, gons: x.r.gondolas, none: x.r.none, rot: old ? old.rot : frontRot(c.w, c.h), dir: old ? old.dir : (i === 0 ? 'up' : 'down'), checked: false, mask: x.mask });
                    rec[i].racks.forEach(function (q) { q.hatch = q.hatch || 0; });
                });
                S.rec = rec; S.ractive = 0; S.sel = -1; S.rundo = []; S.step = 4; S.zoom2 = 1; S.busy = '';
                S.rec.forEach(function (rc) { renumber(rc); });
            } catch (err) { S.busy = ''; S.error = 'Pengenalan gagal: ' + (err && err.message || err); }
            render();
        }, 30);
    }

    function counts(rec) { return countRacks(rec.racks); }

    function renumber(rec) {
        const live = { gondolas: rec.gons };
        assignAddresses(rec.racks, rec.gons, { floor: rec.floor, W: rec.w, H: rec.h, rot: rec.rot, startDir: rec.dir, units: rec.units });
        return live;
    }

    /** Susun ulang kelompok G/W setelah pengguna mengubah/menambah/menghapus rak. */
    function regroup(rec) {
        const g = addClosedRects(rec.racks, [], rec.units);     // rak miring tetap miring; yang tegak dikelompokkan ulang
        rec.racks = g.racks; rec.gons = g.gondolas;
        renumber(rec);
    }

    function snapshot() {
        const rec = S.rec[S.ractive];
        S.rundo.push(JSON.stringify(rec.racks.map(function (r) { return { x: r.x, y: r.y, w: r.w, h: r.h, angle: r.angle || 0, size: r.size, hatch: r.hatch, flag: r.flag }; })));
        if (S.rundo.length > 40) S.rundo.shift();
    }

    function undoRack() {
        const rec = S.rec[S.ractive];
        if (!S.rundo.length) return;
        rec.racks = JSON.parse(S.rundo.pop()); rec.racks.forEach(function (r) { r.vertical = r.h >= r.w; });
        S.sel = -1; regroup(rec);
    }

    /* ----- tampilan rak (langkah 4, 5, 6) ----- */
    function rotAttr(v, a) { return a ? ' transform="rotate(' + a + ' ' + (v.x + v.w / 2) + ' ' + (v.y + v.h / 2) + ')"' : ''; }
    const SIZE_CLASS = { '4ft': 'fill-white stroke-slate-900', '3ft': 'fill-slate-300 stroke-slate-900', 'End': 'fill-amber-200 stroke-amber-600' };

    function renderStageRack(st) {
        const rec = S.rec[S.ractive], c = S.clean[S.ractive];
        if (!rec || !c) { st.innerHTML = ''; return; }
        const showAddr = S.step === 6;
        const vw = showAddr && (rec.rot === 'cw' || rec.rot === 'ccw') ? rec.h : rec.w, vh = showAddr && (rec.rot === 'cw' || rec.rot === 'ccw') ? rec.w : rec.h;
        const disp = Math.max(0.05, (st.clientWidth - 24) / vw) * S.zoom2, w = vw * disp, h = vh * disp;
        const tabs = S.rec.map(function (f, i) {
            return '<button type="button" data-dc="rtab" data-v="' + i + '" class="' + (i === S.ractive ? BTN_DARK : BTN_LIGHT) + '">Lantai ' + esc(f.floor) + '</button>';
        }).join('');
        const V = function (r) { return showAddr ? toView(r, rec.w, rec.h, rec.rot) : r; };
        let svg = '';
        if (!showAddr) {
            svg += rec.none.map(function (n) {
                if (Math.max(n.w, n.h) < rec.units.d * 0.8) return '';
                return '<rect x="' + n.x + '" y="' + n.y + '" width="' + n.w + '" height="' + n.h + '" fill="none" class="stroke-slate-400" stroke-dasharray="4 3" stroke-width="1" vector-effect="non-scaling-stroke"/>';
            }).join('');
        }
        svg += rec.racks.map(function (r, i) {
            const v = V(r), on = i === S.sel;
            const cls = (on ? 'fill-slate-900/20 stroke-slate-900' : SIZE_CLASS[r.size]) + (r.flag && !on ? ' stroke-rose-600' : '');
            let t = '<rect data-r="' + i + '"' + rotAttr(v, r.angle) + ' x="' + v.x + '" y="' + v.y + '" width="' + v.w + '" height="' + v.h + '" class="' + cls + '" fill-opacity="' + (showAddr ? 0.5 : 0.55) + '" stroke-width="' + (on ? 3 : 1.5) + '" vector-effect="non-scaling-stroke" style="cursor:pointer"><title>' + esc(r.address + ' · ' + r.size + (r.kind === 'G' ? ' · gondola' : ' · dinding') + (r.flag ? ' · ' + r.flag : '')) + '</title></rect>';
            if (showAddr && r.address) {
                const fs = Math.max(5, Math.min(v.w, v.h) * 0.42);
                const vertical = v.h > v.w * 1.2;
                const cx = v.x + v.w / 2, cy = v.y + v.h / 2;
                t += '<text x="' + cx + '" y="' + cy + '" font-size="' + fs.toFixed(1) + '" text-anchor="middle" dominant-baseline="middle" class="fill-slate-900 pointer-events-none" ' + (r.angle ? 'transform="rotate(' + (vertical ? r.angle - 90 : r.angle) + ' ' + cx + ' ' + cy + ')"' : vertical ? 'transform="rotate(-90 ' + cx + ' ' + cy + ')"' : '') + '>' + esc(r.address.replace(/^[A-Z]/, '')) + '</text>';
            }
            return t;
        }).join('');
        const img = '<canvas id="dc-cvr" class="block" style="width:' + w + 'px;height:' + h + 'px"></canvas>';
        const hint = S.step === 4 || S.step === 5 ? '<span class="text-[11px] font-medium text-slate-500">Putih = 4ft · abu = 3ft (berarsir) · kuning = end stop · putus-putus = bukan rak · merah = ragu.</span>' : '<span class="text-[11px] font-medium text-slate-500">Tampilan landscape (sisi depan di kiri). Alamat: huruf lantai + G/W + nomor.</span>';
        st.innerHTML =
            '<div class="flex flex-wrap items-center gap-2 mb-2 sticky left-0">' + tabs +
            '<span class="mx-1 w-px h-5 bg-slate-200"></span>' +
            '<button type="button" data-dc="zoom2" data-v="-" class="' + BTN_LIGHT + '" aria-label="Perkecil">−</button>' +
            '<button type="button" data-dc="zoom2" data-v="+" class="' + BTN_LIGHT + '" aria-label="Perbesar">+</button>' +
            '<button type="button" data-dc="zoom2" data-v="0" class="' + BTN_LIGHT + '">Pas layar</button>' + hint + '</div>' +
            '<div id="dc-wrapr" class="relative inline-block bg-white border border-slate-200 touch-none" style="width:' + w + 'px;height:' + h + 'px">' + img +
            '<svg id="dc-svgr" viewBox="0 0 ' + vw + ' ' + vh + '" class="absolute inset-0" style="width:' + w + 'px;height:' + h + 'px">' + svg + '</svg>' +
            (S.step === 5 && S.rmode === 'tambah' ? '<div id="dc-ovr" class="absolute inset-0 cursor-crosshair touch-none"></div>' : '') + '</div>';
        paintRackBase($('dc-cvr'), c, rec, showAddr);
        if ($('dc-ovr')) bindDraw($('dc-ovr'), disp, function (b) {
            if (b.w < 8 || b.h < 8) return;
            snapshot();
            rec.racks.push({ x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w), h: Math.round(b.h), size: S.rsize, hatch: S.rsize === '3ft' ? 1 : 0, flag: 'ditambah', vertical: b.h >= b.w });
            S.sel = -1; regroup(rec); render();
        });
    }

    /** Gambar dasar: garis bersih abu-abu (dalam orientasi tampilan bila langkah alamat). */
    function paintRackBase(cv, c, rec, rotated) {
        const rot = rotated ? rec.rot : 'none', W = c.w, H = c.h, swap = rot === 'cw' || rot === 'ccw';
        const vw = swap ? H : W, vh = swap ? W : H;
        cv.width = vw; cv.height = vh;
        const ctx = cv.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, vw, vh);
        const img = ctx.getImageData(0, 0, vw, vh), d = img.data, out = c.cs.out;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            if (!out[y * W + x]) continue;
            const vx = rot === 'cw' ? H - 1 - y : rot === 'ccw' ? y : rot === '180' ? W - 1 - x : x;
            const vy = rot === 'cw' ? x : rot === 'ccw' ? W - 1 - x : rot === '180' ? H - 1 - y : y;
            const p = (vy * vw + vx) * 4; d[p] = 148; d[p + 1] = 163; d[p + 2] = 184; d[p + 3] = 255;   // slate-400
        }
        ctx.putImageData(img, 0, 0);
    }

    function renderStageAddr(st) { renderStageRack(st); }

    /* ----- langkah 7: bandingkan asli vs hasil ----- */
    function renderStageCompare(st) {
        const rec = S.rec[S.ractive], c = S.clean[S.ractive];
        if (!rec || !c) { st.innerHTML = ''; return; }
        const disp = Math.max(0.05, ((st.clientWidth - 40) / 2) / rec.w) * S.zoom2, w = rec.w * disp, h = rec.h * disp;
        const tabs = S.rec.map(function (f, i) {
            return '<button type="button" data-dc="rtab" data-v="' + i + '" class="' + (i === S.ractive ? BTN_DARK : BTN_LIGHT) + '">Lantai ' + esc(f.floor) + (f.checked ? ' ✓' : '') + '</button>';
        }).join('');
        const svg = rec.racks.map(function (r) {
            return '<rect' + rotAttr(r, r.angle) + ' x="' + r.x + '" y="' + r.y + '" width="' + r.w + '" height="' + r.h + '" class="' + SIZE_CLASS[r.size] + '" fill-opacity="0.45" stroke-width="1.2" vector-effect="non-scaling-stroke"/>' +
                (r.address ? '<text x="' + (r.x + r.w / 2) + '" y="' + (r.y + r.h / 2) + '" font-size="' + Math.max(5, Math.min(r.w, r.h) * 0.4).toFixed(1) + '" text-anchor="middle" dominant-baseline="middle" class="fill-slate-900 pointer-events-none"' + (r.angle || r.h > r.w * 1.2 ? ' transform="rotate(' + ((r.angle || 0) - (r.h > r.w * 1.2 ? 90 : 0)) + ' ' + (r.x + r.w / 2) + ' ' + (r.y + r.h / 2) + ')"' : '') + '>' + esc(r.address.replace(/^[A-Z]/, '')) + '</text>' : '');
        }).join('');
        st.innerHTML =
            '<div class="flex flex-wrap items-center gap-2 mb-2 sticky left-0">' + tabs +
            '<span class="mx-1 w-px h-5 bg-slate-200"></span>' +
            '<button type="button" data-dc="zoom2" data-v="-" class="' + BTN_LIGHT + '">−</button><button type="button" data-dc="zoom2" data-v="+" class="' + BTN_LIGHT + '">+</button><button type="button" data-dc="zoom2" data-v="0" class="' + BTN_LIGHT + '">Pas layar</button>' +
            '<span class="text-[11px] font-medium text-slate-500">Kiri: layout asli. Kanan: hasil (tipe + alamat). Periksa tiap gondola (kedua ujung), dinding, sekitar tangga/toilet/CCTV/kasir.</span></div>' +
            '<div class="flex gap-3 items-start">' +
            '<div><p class="text-[11px] font-bold text-slate-600 mb-1">Asli</p><canvas id="dc-cmp-a" class="block border border-slate-200 bg-white" style="width:' + w + 'px;height:' + h + 'px"></canvas></div>' +
            '<div><p class="text-[11px] font-bold text-slate-600 mb-1">Hasil</p><div class="relative bg-white border border-slate-200" style="width:' + w + 'px;height:' + h + 'px"><canvas id="dc-cmp-b" class="block" style="width:' + w + 'px;height:' + h + 'px"></canvas>' +
            '<svg viewBox="0 0 ' + rec.w + ' ' + rec.h + '" class="absolute inset-0" style="width:' + w + 'px;height:' + h + 'px">' + svg + '</svg></div></div></div>';
        const a = $('dc-cmp-a'); a.width = c.w; a.height = c.h; a.getContext('2d').drawImage(origCanvas(c), 0, 0);
        paintRackBase($('dc-cmp-b'), c, rec, false);
    }

    /* ----- simpan ----- */
    const LINES_MAX_W = 1600, LINES_MAX_BYTES = 400 * 1024;

    /** Kemas satu lantai: gambar garis bersih (PNG transparan, diputar ke tampilan, dipotong ke isinya) + kotak rak beralamat. */
    function packFloor(c, rec) {
        const W = c.w, H = c.h, rot = rec.rot, swap = rot === 'cw' || rot === 'ccw', vw = swap ? H : W, vh = swap ? W : H;
        const racks = rec.racks.map(function (r) { return { r: r, v: toView(r, W, H, rot) }; });
        const out = c.cs.out;
        let x0 = vw, y0 = vh, x1 = 0, y1 = 0;
        const pts = [];
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            if (!out[y * W + x]) continue;
            const vx = rot === 'cw' ? H - 1 - y : rot === 'ccw' ? y : rot === '180' ? W - 1 - x : x;
            const vy = rot === 'cw' ? x : rot === 'ccw' ? W - 1 - x : rot === '180' ? H - 1 - y : y;
            pts.push(vx, vy);
            if (vx < x0) x0 = vx; if (vx > x1) x1 = vx; if (vy < y0) y0 = vy; if (vy > y1) y1 = vy;
        }
        racks.forEach(function (q) { x0 = Math.min(x0, q.v.x); y0 = Math.min(y0, q.v.y); x1 = Math.max(x1, q.v.x + q.v.w); y1 = Math.max(y1, q.v.y + q.v.h); });
        x0 = Math.max(0, Math.floor(x0) - 6); y0 = Math.max(0, Math.floor(y0) - 6); x1 = Math.min(vw, Math.ceil(x1) + 6); y1 = Math.min(vh, Math.ceil(y1) + 6);
        const bw = x1 - x0, bh = y1 - y0;
        const full = document.createElement('canvas'); full.width = bw; full.height = bh;
        const fx = full.getContext('2d'), id = fx.createImageData(bw, bh);
        for (let i = 0; i < pts.length; i += 2) {
            const px = pts[i] - x0, py = pts[i + 1] - y0;
            if (px < 0 || py < 0 || px >= bw || py >= bh) continue;
            const p = (py * bw + px) * 4; id.data[p] = 0; id.data[p + 1] = 0; id.data[p + 2] = 0; id.data[p + 3] = 255;
        }
        fx.putImageData(id, 0, 0);
        let k = Math.min(1, LINES_MAX_W / bw), url = '', cw = bw, ch = bh;
        for (let tries = 0; tries < 6; tries++) {
            cw = Math.max(1, Math.round(bw * k)); ch = Math.max(1, Math.round(bh * k));
            const oc = document.createElement('canvas'); oc.width = cw; oc.height = ch;
            const ox = oc.getContext('2d'); ox.imageSmoothingEnabled = true; ox.drawImage(full, 0, 0, cw, ch);
            url = oc.toDataURL('image/png');
            if (url.length * 0.75 <= LINES_MAX_BYTES) break;
            k *= 0.8;
        }
        const sc = cw / bw;
        const shapes = racks.map(function (q) {
            return { x: r1((q.v.x - x0) * sc), y: r1((q.v.y - y0) * sc), w: r1(q.v.w * sc), h: r1(q.v.h * sc), address: q.r.address, kind: q.r.kind, size: q.r.size, angle: q.r.angle || 0 };
        });
        return { floor: rec.floor, width: cw, height: ch, shapes: shapes, linesPng: url };
    }

    async function save() {
        if (S.saving) return;
        if (S.rec.some(function (r) { return !r.checked; })) { S.hint = 'Centang "sudah dibandingkan" untuk tiap lantai dulu.'; renderSide(); return; }
        S.saving = true; S.hint = ''; S.busy = 'Menyimpan…'; renderSide();
        try {
            await tick();
            const floors = S.rec.map(function (rc, i) { return packFloor(S.clean[i], rc); });
            const meta = S.rec.map(function (rc, i) { return { floor: rc.floor, table: S.tables[i] ? { g4: S.tables[i].g4, g3: S.tables[i].g3, w4: S.tables[i].w4, w3: S.tables[i].w3, end: S.tables[i].end, total: S.tables[i].total } : null, counts: counts(rc), notes: (S.notes && S.notes[i]) || '' }; });
            await S.opts.onSave({ floors: floors, file: S.file, meta: meta });
            S.saving = false; close();
        } catch (err) {
            S.saving = false; S.busy = ''; S.error = ''; S.hint = 'Gagal menyimpan: ' + (err && err.message || err); renderSide();
        }
    }

    /* ===== panel samping ===== */
    function numInput(attrs, val, label) {
        return '<label class="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-600">' + label + '<input type="number" min="0" step="1" ' + attrs + ' value="' + (val === null || val === undefined ? '' : val) + '" class="w-20 px-2 py-1 border border-slate-200 rounded-lg text-xs font-bold text-right focus:outline-none focus:border-slate-900"></label>';
    }
    function badge(ok, okText, badText) {
        return '<span class="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ' + (ok ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900') + '">' + (ok ? okText : badText) + '</span>';
    }

    function renderSide() {
        const sd = $('dc-side');
        if (!sd || !S) return;
        const stepBar = '<p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Langkah ' + S.step + ' dari 7</p><h4 class="text-sm font-black text-slate-800 mb-3">' + STEPS[S.step - 1] + '</h4>';
        if (S.busy) { sd.innerHTML = stepBar + '<p class="text-xs font-semibold text-slate-600">' + esc(S.busy) + '</p>'; return; }
        const hint = S.hint ? '<p class="mt-3 px-3 py-2 border border-amber-300 bg-amber-50 rounded-lg text-[11px] font-semibold text-amber-900">' + esc(S.hint) + '</p>' : '';
        const nav = function (back, next, nextAttr, nextDisabled) {
            return '<div class="mt-4 flex gap-2">' + (back ? '<button type="button" data-dc="back" class="' + BTN_LIGHT + '">← Kembali</button>' : '') +
                (next ? '<button type="button" ' + nextAttr + ' class="flex-1 ' + BTN_DARK + '"' + (nextDisabled ? ' disabled' : '') + '>' + next + '</button>' : '') + '</div>';
        };
        let h = stepBar;
        if (S.step === 1) {
            const pg = S.pages > 1 ? '<label class="block text-[11px] font-bold text-slate-500 mb-1">Halaman</label><select data-dc="page" class="w-full mb-3 px-2 py-1.5 border border-slate-200 rounded-lg text-xs font-semibold">' +
                Array.from({ length: S.pages }, function (_, i) { return '<option value="' + (i + 1) + '"' + (S.page === i + 1 ? ' selected' : '') + '>Halaman ' + (i + 1) + '</option>'; }).join('') + '</select>' : '';
            h += pg + '<label class="block text-[11px] font-bold text-slate-500 mb-1">Ketajaman gambar</label><select data-dc="quality" class="w-full mb-3 px-2 py-1.5 border border-slate-200 rounded-lg text-xs font-semibold"><option value="2400"' + (S.quality === 2400 ? ' selected' : '') + '>Normal (2400 px)</option><option value="3600"' + (S.quality === 3600 ? ' selected' : '') + '>Tinggi (3600 px)</option></select>';
            if (S.autoFloors) h += '<p class="mb-3 px-3 py-2 border border-slate-200 bg-slate-50 rounded-lg text-[11px] font-semibold text-slate-700">' + S.autoFloors + ' lantai terdeteksi otomatis (urut kiri ke kanan, atas ke bawah). Periksa nama lantai; hapus atau tarik area baru bila ada yang salah.</p>';
            h += '<p class="text-[11px] font-bold text-slate-500 mb-1">Lantai ditandai</p>' + (S.regions.length ? S.regions.map(function (r) {
                return '<div class="flex items-center gap-2 mb-1.5"><span class="text-[11px] font-semibold text-slate-600">Lantai</span><input data-dc="floor" data-id="' + r.id + '" value="' + esc(r.floor) + '" maxlength="6" class="w-16 px-2 py-1 border border-slate-200 rounded-lg text-xs font-bold uppercase focus:outline-none focus:border-slate-900"><span class="text-[10px] text-slate-400 tabular-nums">' + Math.round(r.w) + '×' + Math.round(r.h) + '</span><button type="button" data-dc="del-region" data-id="' + r.id + '" class="ml-auto text-[11px] font-bold text-slate-400 hover:text-rose-600">Hapus</button></div>';
            }).join('') : '<p class="text-[11px] font-medium text-slate-400">Belum ada. Tarik kotak di sekitar denah tiap lantai.</p>');
            h += hint + nav(false, 'Berikutnya: baca tabel →', 'data-dc="tables"', !S.regions.length);
        } else if (S.step === 2) {
            h += '<p class="text-[11px] font-medium text-slate-500 mb-3 leading-relaxed">Tabel “TOTAL DISPLAY AREA” dipakai untuk mencocokkan jumlah rak (gondola dihitung per unit dua sisi). Periksa angka dengan gambar, ubah bila salah baca.</p>';
            if (S.tableWarn) h += '<p class="mb-3 px-3 py-2 border border-amber-300 bg-amber-50 rounded-lg text-[11px] font-semibold text-amber-900">' + esc(S.tableWarn) + '</p>';
            S.regions.forEach(function (rg, i) {
                const t = S.tables[i] || newTable();
                h += '<div class="mb-3 p-3 border border-slate-200 rounded-xl"><div class="flex items-center justify-between mb-2"><span class="text-xs font-black text-slate-800">Lantai ' + esc(rg.floor) + '</span><span id="dc-tst-' + i + '">' + tableBadge(t) + '</span></div>' +
                    '<div class="space-y-1.5">' + TAB_KEYS.map(function (k) { return numInput('data-dc="tabv" data-f="' + i + '" data-k="' + k[0] + '"', t[k[0]], k[1] + ' (NOS)'); }).join('') +
                    numInput('data-dc="tabv" data-f="' + i + '" data-k="total"', t.total, 'TOTAL sqft') + '</div>' +
                    '<p id="dc-tw-' + i + '" class="mt-2 text-[10px] font-medium text-slate-500">' + esc(t.warning || '') + '</p>' +
                    '<label class="block mt-2 text-[10px] font-bold text-slate-400">Catatan (opsional, mis. “AW01 = 5 rak”)</label><textarea data-dc="note" data-f="' + i + '" rows="2" class="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-slate-900">' + esc((S.notes && S.notes[i]) || '') + '</textarea></div>';
            });
            h += hint + nav(true, 'Berikutnya: bersihkan garis →', 'data-dc="clean"', false);
        } else if (S.step === 3) {
            const c = S.clean[S.cleanActive];
            h += '<p class="text-[11px] font-medium text-slate-500 mb-3 leading-relaxed">Semua garis tanpa angka dipertahankan. Hanya teks dan garis dimensi berangka (beserta panahnya) yang dihapus. “UTILITY…sqft” dan “CCTV ROOM” dilindungi.</p>' +
                '<p class="text-[11px] font-semibold text-slate-700 mb-1">Hitam: dipertahankan</p><p class="text-[11px] font-semibold text-rose-700 mb-1">Merah: garis yang dihapus</p><p class="text-[11px] font-semibold text-slate-600 mb-1">Abu putus-putus: teks terhapus (' + (c ? c.cs.blocks.length : 0) + ')</p><p class="text-[11px] font-semibold text-emerald-700 mb-3">Hijau: teks dilindungi</p>';
            if (c && c.warn) h += '<p class="mb-3 px-3 py-2 border border-amber-300 bg-amber-50 rounded-lg text-[11px] font-semibold text-amber-900">' + esc(c.warn) + '</p>';
            h += '<label class="block text-[11px] font-bold text-slate-500 mb-1">Sensitivitas garis (terpakai: ' + esc(c ? c.sensUsed : '') + ')</label><select data-dc="sens" class="w-full mb-1 px-2 py-1.5 border border-slate-200 rounded-lg text-xs font-semibold">' +
                [['auto', 'Otomatis (cocokkan tabel)'], ['normal', 'Normal'], ['tinggi', 'Tinggi (garis tipis)'], ['maksimum', 'Maksimum']].map(function (o) { return '<option value="' + o[0] + '"' + ((S.sens || 'auto') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') +
                '</select><p class="text-[10px] font-medium text-slate-500 mb-2">Mengganti sensitivitas memproses ulang; koreksi garis di langkah ini diulang.</p>';
            h += '<p class="text-[11px] font-bold text-slate-500 mb-1">Alat klik</p><div class="flex gap-1 mb-2">' + [['pulihkan', 'Pulihkan'], ['hapus', 'Hapus garis'], ['garis', 'Tambah garis'], ['teks', 'Teks']].map(function (t) {
                return '<button type="button" data-dc="tool" data-v="' + t[0] + '" class="flex-1 ' + (S.tool === t[0] ? BTN_DARK : BTN_LIGHT) + '">' + t[1] + '</button>'; }).join('') + '</div>' +
                '<p class="text-[10px] font-medium text-slate-500 mb-2">Pulihkan: klik garis merah, seluruh garis kembali (tanpa angkanya). Hapus garis: klik garis hitam. Teks: klik kotak teks untuk mempertahankan/menghapus. <b>Tambah garis</b>: tarik dari ujung ke ujung untuk menutup kotak rak yang garisnya putus (hampir tegak/mendatar diluruskan).</p>' +
                '<label class="flex items-center gap-2 text-xs font-bold text-slate-600 mb-2"><input type="checkbox" data-dc="orig" class="accent-slate-900"' + (S.showOrig ? ' checked' : '') + '> Tampilkan layout asli (pembanding)</label>' +
                '<button type="button" data-dc="undo" class="' + BTN_LIGHT + '"' + (c && c.cs.undo.length ? '' : ' disabled') + '>Urungkan (' + (c ? c.cs.undo.length : 0) + ')</button>';
            h += hint + nav(true, 'Berikutnya: kenali rak →', 'data-dc="recog"', false);
        } else if (S.step === 4) {
            const rc = S.rec[S.ractive], n = counts(rc);
            h += '<p class="text-[11px] font-medium text-slate-500 mb-3 leading-relaxed">Aturan baca: <b>arsir = 3ft</b>, <b>putih = 4ft</b>, end stop = kotak polos 2d×d di ujung gondola, dua kolom berdampingan = dua sisi satu gondola. Sel panjang dipecah menurut panjang satu rak.</p>' +
                '<p class="text-[11px] font-bold text-slate-500 mb-1">Ukuran terukur (px, lantai ' + esc(rc.floor) + ')</p><div class="space-y-1.5 mb-2">' +
                numInput('data-dc="unit" data-k="d"', r1(rc.units.d), 'Kedalaman rak (d)') + numInput('data-dc="unit" data-k="L4"', r1(rc.units.L4), 'Panjang 4ft') +
                '<p class="text-[10px] text-slate-400">3ft = 0,75 × 4ft = ' + r1(rc.units.L4 * 0.75) + ' px · end stop = 2d × d</p></div>' +
                '<button type="button" data-dc="recalc" class="' + BTN_LIGHT + ' mb-3">Hitung ulang dengan ukuran ini</button>' +
                '<p class="text-[11px] font-bold text-slate-500 mb-1">Hasil pengenalan</p><p class="text-xs font-semibold text-slate-700">Gondola 4ft ' + n.g4 + ' · 3ft ' + n.g3 + ' sisi<br>Dinding 4ft ' + n.w4 + ' · 3ft ' + n.w3 + '<br>End stop ' + n.end + ' · ' + rc.gons.length + ' gondola<br>Bukan rak: ' + rc.none.filter(function (q) { return Math.max(q.w, q.h) >= rc.units.d * 0.8; }).length + ' · ragu: ' + rc.racks.filter(function (q) { return q.flag; }).length + '</p>';
            h += hint + nav(true, 'Berikutnya: cek tabel →', 'data-dc="step" data-v="5"', false);
        } else if (S.step === 5) {
            const rc = S.rec[S.ractive], t = S.tables[S.ractive] || newTable(), ck = checkTable(counts(rc), t);
            h += '<p class="text-[11px] font-medium text-slate-500 mb-2 leading-relaxed">Cocokkan jumlah rak dengan tabel gambar (lantai ' + esc(rc.floor) + '). <b>Jangan menambah rak karangan supaya pas</b>: periksa pojok ruangan, samping tangga/CCTV, dan rak arsir yang berdiri sendiri.</p>' +
                '<table class="w-full text-[11px] mb-2"><thead><tr class="text-left text-slate-400"><th class="py-1">Jenis</th><th class="text-right">Tabel</th><th class="text-right">Denah</th><th class="text-right">Selisih</th></tr></thead><tbody>' +
                ck.rows.map(function (r) { return '<tr class="border-t border-slate-100"><td class="py-1 font-semibold text-slate-700">' + r.label + '</td><td class="text-right tabular-nums">' + r.tabel + '</td><td class="text-right tabular-nums">' + r.denah + '</td><td class="text-right tabular-nums font-bold ' + (r.selisih ? 'text-amber-800' : 'text-emerald-700') + '">' + (r.selisih ? (r.selisih > 0 ? '+' : '') + r.selisih : 'SESUAI') + '</td></tr>'; }).join('') + '</tbody></table>' +
                '<p class="mb-3">' + badge(ck.allOk, 'SEMUA SESUAI', ck.mismatches + ' ketidaksesuaian') + '</p>';
            h += '<p class="text-[11px] font-bold text-slate-500 mb-1">Koreksi</p><div class="flex gap-1 mb-2">' + [['ubah', 'Pilih/ubah'], ['hapus', 'Hapus'], ['tambah', 'Tambah']].map(function (m) {
                return '<button type="button" data-dc="rmode" data-v="' + m[0] + '" class="flex-1 ' + (S.rmode === m[0] ? BTN_DARK : BTN_LIGHT) + '">' + m[1] + '</button>'; }).join('') + '</div>';
            if (S.rmode === 'tambah') h += '<p class="text-[10px] font-medium text-slate-500 mb-1">Tarik kotak di denah. Jenis rak baru:</p><div class="flex gap-1 mb-2">' + ['4ft', '3ft', 'End'].map(function (z) { return '<button type="button" data-dc="rsize" data-v="' + z + '" class="flex-1 ' + (S.rsize === z ? BTN_DARK : BTN_LIGHT) + '">' + z + '</button>'; }).join('') + '</div>';
            else if (S.rmode === 'hapus') h += '<p class="text-[10px] font-medium text-slate-500 mb-2">Klik rak yang bukan rak (tangga, kasir, kotak legenda) untuk menghapusnya.</p>';
            else {
                const q = rc.racks[S.sel];
                h += q ? '<div class="mb-2 p-2 border border-slate-200 rounded-lg"><p class="text-[11px] font-bold text-slate-700 mb-1">Rak terpilih: ' + esc(q.size) + (q.kind === 'G' ? ' · gondola' : ' · dinding') + (q.flag ? ' · <span class="text-rose-700">' + esc(q.flag) + '</span>' : '') + '</p><div class="flex gap-1">' + ['4ft', '3ft', 'End'].map(function (z) { return '<button type="button" data-dc="setsize" data-v="' + z + '" class="flex-1 ' + (q.size === z ? BTN_DARK : BTN_LIGHT) + '">' + z + '</button>'; }).join('') + '</div></div>'
                    : '<p class="text-[10px] font-medium text-slate-500 mb-2">Klik rak di denah untuk mengubah jenisnya.</p>';
            }
            h += '<button type="button" data-dc="undor" class="' + BTN_LIGHT + '"' + (S.rundo.length ? '' : ' disabled') + '>Urungkan (' + S.rundo.length + ')</button>';
            h += hint + nav(true, 'Berikutnya: alamat →', 'data-dc="step" data-v="6"', false);
        } else if (S.step === 6) {
            const rc = S.rec[S.ractive], a = rc.racks.filter(function (r) { return r.address; });
            const codes = {}; a.forEach(function (r) { codes[r.code] = 1; });
            h += '<p class="text-[11px] font-medium text-slate-500 mb-3 leading-relaxed">Alamat otomatis pola ular: huruf lantai + G (gondola) / W (dinding). Tampilan landscape: sisi depan (pintu/window) harus di <b>kiri</b>.</p>' +
                '<label class="block text-[11px] font-bold text-slate-500 mb-1">Putar tampilan lantai ' + esc(rc.floor) + '</label><select data-dc="rot" class="w-full mb-3 px-2 py-1.5 border border-slate-200 rounded-lg text-xs font-semibold">' + ROTS.map(function (o) { return '<option value="' + o[0] + '"' + (rc.rot === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>' +
                '<label class="block text-[11px] font-bold text-slate-500 mb-1">Arah lajur pertama</label><select data-dc="dir" class="w-full mb-3 px-2 py-1.5 border border-slate-200 rounded-lg text-xs font-semibold"><option value="up"' + (rc.dir === 'up' ? ' selected' : '') + '>Naik (dari bawah)</option><option value="down"' + (rc.dir === 'down' ? ' selected' : '') + '>Turun (dari atas)</option></select>' +
                '<p class="text-xs font-semibold text-slate-700">' + a.length + ' rak beralamat · ' + Object.keys(codes).length + ' kode</p><p class="text-[10px] font-medium text-slate-500 mt-1">Lantai 1 (ada kasir) biasanya mulai dari bawah; lantai atas mulai dari atas. Alamat bisa diubah lagi di portal.</p>';
            h += hint + nav(true, 'Berikutnya: bandingkan →', 'data-dc="step" data-v="7"', false);
        } else {
            h += '<p class="text-[11px] font-medium text-slate-500 mb-3 leading-relaxed">Bandingkan layout asli dan hasil, tiap lantai: semua gondola (kedua ujung), dinding keliling, sekitar tangga, toilet, CCTV/utility, kasir.</p>';
            S.rec.forEach(function (rc, i) {
                const ck = checkTable(counts(rc), S.tables[i] || newTable());
                h += '<div class="mb-2 p-3 border border-slate-200 rounded-xl"><div class="flex items-center justify-between mb-1"><span class="text-xs font-black text-slate-800">Lantai ' + esc(rc.floor) + '</span>' + badge(ck.allOk, 'sesuai tabel', ck.mismatches + ' selisih') + '</div>' +
                    '<p class="text-[11px] font-medium text-slate-600">' + rc.racks.length + ' rak · ' + rc.gons.length + ' gondola</p>' +
                    (ck.allOk ? '' : '<p class="text-[10px] font-medium text-amber-900 mt-1">Selisih: ' + ck.rows.filter(function (r) { return r.selisih; }).map(function (r) { return r.label + ' ' + (r.selisih > 0 ? '+' : '') + r.selisih; }).join(', ') + ' (disimpan apa adanya)</p>') +
                    '<label class="flex items-center gap-2 mt-2 text-[11px] font-bold text-slate-600"><input type="checkbox" data-dc="chk" data-f="' + i + '" class="accent-slate-900"' + (rc.checked ? ' checked' : '') + '> Sudah dibandingkan</label></div>';
            });
            h += hint + nav(true, S.saving ? 'Menyimpan…' : 'Simpan denah', 'data-dc="save"', S.saving);
        }
        if (S.error) h += '<p class="mt-3 text-[11px] font-semibold text-rose-700">' + esc(S.error) + '</p>';
        sd.innerHTML = h;
    }

    function tableBadge(t) { return t.manual && !t.found ? badge(false, '', 'isi manual') : badge(t.ok, 'tabel valid', 'periksa'); }

    /* ----- event ----- */
    function onClick(e) {
        if (!S) return;
        const rr = e.target.closest && e.target.closest('rect[data-r]');
        if (rr && (S.step === 4 || S.step === 5 || S.step === 6)) {
            const rec = S.rec[S.ractive], i = Number(rr.getAttribute('data-r'));
            if (S.step === 5 && S.rmode === 'hapus') { snapshot(); rec.racks.splice(i, 1); S.sel = -1; regroup(rec); render(); return; }
            S.sel = i; render(); return;
        }
        const t = e.target.closest('[data-dc]');
        if (!t) return;
        const a = t.getAttribute('data-dc'), v = t.getAttribute('data-v');
        if (a === 'close') { if (!S.saving) close(); }
        else if (a === 'zoom1') { S.zoom1 = v === '0' ? 1 : Math.max(0.5, Math.min(5, S.zoom1 * (v === '+' ? 1.4 : 1 / 1.4))); renderStage(); }
        else if (a === 'zoom2') { S.zoom2 = v === '0' ? 1 : Math.max(0.5, Math.min(6, S.zoom2 * (v === '+' ? 1.4 : 1 / 1.4))); renderStage(); }
        else if (a === 'del-region') { S.regions = S.regions.filter(function (r) { return String(r.id) !== t.getAttribute('data-id'); }); renderStage(); renderSide(); }
        else if (a === 'tables') runTables();
        else if (a === 'clean') runClean();
        else if (a === 'recog') runRecognize();
        else if (a === 'step') { S.step = Number(v); S.sel = -1; S.hint = ''; S.zoom2 = 1; if (S.step === 6) S.rec.forEach(renumber); render(); }
        else if (a === 'back') { S.step = Math.max(1, S.step - 1); S.error = ''; S.hint = ''; S.sel = -1; S.zoom2 = 1; render(); }
        else if (a === 'ctab') { S.cleanActive = Number(v); S.zoom2 = 1; S.hint = ''; renderStage(); renderSide(); }
        else if (a === 'rtab') { S.ractive = Number(v); S.cleanActive = Number(v); S.sel = -1; S.rundo = []; S.zoom2 = 1; render(); }
        else if (a === 'tool') { S.tool = v; S.hint = ''; renderStage(); renderSide(); }
        else if (a === 'undo') { const c = S.clean[S.cleanActive]; if (c) { undoClean(c.cs); S.hint = ''; renderStage(); renderSide(); } }
        else if (a === 'rmode') { S.rmode = v; S.sel = -1; render(); }
        else if (a === 'rsize') { S.rsize = v; renderSide(); }
        else if (a === 'setsize') { const rec = S.rec[S.ractive], q = rec.racks[S.sel]; if (q) { snapshot(); const x = q.x, y = q.y; q.size = v; q.hatch = v === '3ft' ? 1 : 0; q.flag = ''; regroup(rec); S.sel = rec.racks.findIndex(function (r) { return r.x === x && r.y === y; }); render(); } }
        else if (a === 'undor') { undoRack(); render(); }
        else if (a === 'recalc') { recalcUnits(); }
        else if (a === 'save') save();
    }

    function recalcUnits() {
        const i = S.ractive, c = S.clean[i], old = S.rec[i];
        const u = { d: old.units.d, L4: old.units.L4, L3: old.units.L4 * 0.75, E: old.units.d, n: old.units.n };
        const x = recognizeFloor(c, u);
        if (!x.r.ok) { S.hint = x.r.error; renderSide(); return; }
        S.rec[i] = Object.assign({}, old, { units: x.r.units, racks: x.r.racks, gons: x.r.gondolas, none: x.r.none, mask: x.mask });
        S.rundo = []; S.sel = -1; renumber(S.rec[i]); render();
    }

    function onChange(e) {
        if (!S) return;
        const t = e.target, a = t.getAttribute && t.getAttribute('data-dc');
        if (a === 'page') { S.page = Number(t.value); renderPage(); }
        else if (a === 'quality') { S.quality = Number(t.value); renderPage(); }
        else if (a === 'orig') { S.showOrig = t.checked; renderStage(); }
        else if (a === 'sens') { S.sens = t.value; runClean(); }
        else if (a === 'rot') { const rc = S.rec[S.ractive]; rc.rot = t.value; renumber(rc); render(); }
        else if (a === 'dir') { const rc = S.rec[S.ractive]; rc.dir = t.value; renumber(rc); render(); }
        else if (a === 'chk') { S.rec[Number(t.getAttribute('data-f'))].checked = t.checked; }
    }

    function onInput(e) {
        if (!S) return;
        const t = e.target, a = t.getAttribute && t.getAttribute('data-dc');
        if (a === 'floor') {
            const r = S.regions.filter(function (x) { return String(x.id) === t.getAttribute('data-id'); })[0];
            if (r) { r.floor = t.value.trim(); const ov = $('dc-ov'); if (ov) { ov.innerHTML = ''; drawRegions(Math.max(0.05, ($('dc-stage').clientWidth - 24) / S.canvas.width) * S.zoom1); } }
        } else if (a === 'tabv') {
            const i = Number(t.getAttribute('data-f')), k = t.getAttribute('data-k');
            const tb = S.tables[i] || (S.tables[i] = newTable());
            tb[k] = t.value === '' ? (k === 'total' ? null : 0) : Number(t.value);
            tb.found = Math.max(tb.found, 5);
            tableStatus(tb);
            const b = $('dc-tst-' + i), w = $('dc-tw-' + i);
            if (b) b.innerHTML = tableBadge(tb);
            if (w) w.textContent = tb.warning || '';
        } else if (a === 'note') {
            S.notes = S.notes || []; S.notes[Number(t.getAttribute('data-f'))] = t.value;
        } else if (a === 'unit') {
            const rc = S.rec[S.ractive], v = Number(t.value);
            if (v > 4) { rc.units[t.getAttribute('data-k')] = v; rc.units.L3 = rc.units.L4 * 0.75; }
        }
    }

    window.DenahConverter = { open: open, close: close, detect: detect, _state: function () { return S; } };   // _state: hanya untuk uji/diagnosa
})();
