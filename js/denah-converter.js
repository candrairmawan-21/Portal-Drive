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
        // 1) hanya GARIS LURUS panjang (H/V) yang dihitung, bukan semua piksel gelap: teks/label
        //    di celah antar-lantai (mis. "NEW HEBEL WALL") bisa menyambungkan dua lantai bila ikut dihitung.
        //    Lalu perkecil 2x (kalau ada garis di blok 2x2 -> 1) supaya cepat.
        const L = o.L || 40;
        let m = new Uint8Array(w2 * h2);
        for (let y = 0; y < H; y++) {
            const row = y * W, orow = (y >> 1) * w2;
            let run = 0;
            for (let x = 0; x <= W; x++) {
                const dark = x < W && gray[row + x] < thr;
                if (dark) { run++; continue; }
                if (run >= L) for (let k = x - run; k < x; k++) m[orow + (k >> 1)] = 1;
                run = 0;
            }
        }
        for (let x = 0; x < W; x++) {
            let run = 0;
            for (let y = 0; y <= H; y++) {
                const dark = y < H && gray[y * W + x] < thr;
                if (dark) { run++; continue; }
                if (run >= L) for (let k = y - run; k < y; k++) m[(k >> 1) * w2 + (x >> 1)] = 1;
                run = 0;
            }
        }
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
        // 4) buang bingkai halaman / kop gambar (hampir selebar atau setinggi halaman)
        let cand = boxes.filter(function (b) { return b.w < 0.9 * w2 && b.h < 0.9 * h2; });
        // 5) pertahankan yang cukup besar dibanding yang terbesar (tabel & legenda jauh lebih kecil)
        let biggest = 0;
        cand.forEach(function (b) { biggest = Math.max(biggest, b.w * b.h); });
        cand = cand.filter(function (b) { return b.w * b.h >= 0.35 * biggest; });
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
    function analyzeFloor(gray, W, H, opts) {
        opts = opts || {};
        const thr = opts.thr || Math.min(235, Math.max(190, otsuThreshold(gray) + 30));
        let r = cleanPass(gray, W, H, thr, opts.protect);
        const D0 = r.D;
        let out = r.out, total = r.blocks.slice(), per = [r.blocks.length];
        const passes = opts.passes || 3;
        for (let p = 1; p < passes; p++) {
            const g2 = new Uint8Array(W * H);
            for (let i = 0; i < g2.length; i++) g2[i] = out[i] ? 0 : 255;
            const r2 = cleanPass(g2, W, H, 128, opts.protect);
            per.push(r2.blocks.length);
            if (!r2.blocks.length) break;
            out = r2.out; total = total.concat(r2.blocks);
        }
        const removed = new Uint8Array(W * H);
        for (let i = 0; i < removed.length; i++) removed[i] = D0[i] && !out[i] ? 1 : 0;
        return { thr: thr, D: D0, out: out, removed: removed, blocks: total, passes: per };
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

    if (typeof module !== 'undefined' && module.exports) module.exports = { detect: detect, detectFloors: detectFloors, analyzeFloor: analyzeFloor, findProtectedRects: findProtectedRects, selectOcrCandidates: selectOcrCandidates, matchesProtectWord: matchesProtectWord, otsuThreshold: otsuThreshold, PRESETS: PRESETS };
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

    const SENS_LABEL = { normal: 'Normal', tipis: 'Garis tipis / pudar', tebal: 'Garis tebal' };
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
            sens: 'normal',
            results: [],            // {floor,w,h,boxes:[{x,y,w,h,del}]}
            active: 0,
            mode: 'hapus',          // hapus | tambah
            showBg: false,
            zoom1: 1, zoom2: 1,
            saving: false
        };
        buildShell();
        loadFile();
    }

    function close() {
        if (!S) return;
        document.removeEventListener('keydown', onKey);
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
        S.busy = 'Menggambar halaman…'; S.regions = []; S.results = []; S.step = 1;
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
        if (S.step === 1) renderStage1(st); else renderStage2(st);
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

    /* ===== LANGKAH 2: periksa hasil ===== */
    function renderStage2(st) {
        const res = S.results[S.active];
        if (!res) { st.innerHTML = ''; return; }
        const tabs = S.results.map(function (r, i) {
            const n = r.boxes.filter(function (b) { return !b.del; }).length;
            return '<button type="button" data-dc="tab" data-v="' + i + '" class="' + (i === S.active ? BTN_DARK : BTN_LIGHT) + '">Lantai ' + esc(r.floor) + ' · ' + n + '</button>';
        }).join('');
        const base = Math.max(0.05, (st.clientWidth - 24) / res.w);
        const disp = base * S.zoom2;
        const w = res.w * disp, h = res.h * disp;
        const bg = S.showBg && res.bg ? '<image href="' + res.bg + '" x="0" y="0" width="' + res.w + '" height="' + res.h + '" opacity="0.35"/>' : '';
        const rects = res.boxes.map(function (b, i) {
            const cls = b.del ? 'fill-rose-50 stroke-rose-400' : 'fill-white stroke-slate-800';
            return '<rect data-i="' + i + '" x="' + b.x + '" y="' + b.y + '" width="' + b.w + '" height="' + b.h + '" class="' + cls + (S.mode === 'hapus' ? ' cursor-pointer' : '') + '" stroke-width="1" vector-effect="non-scaling-stroke"' + (b.del ? ' stroke-dasharray="3 2" opacity="0.7"' : '') + '/>';
        }).join('');
        st.innerHTML =
            '<div class="flex flex-wrap items-center gap-2 mb-2 sticky left-0">' + tabs +
            '<span class="mx-1 w-px h-5 bg-slate-200"></span>' +
            '<button type="button" data-dc="zoom2" data-v="-" class="' + BTN_LIGHT + '" aria-label="Perkecil">−</button>' +
            '<button type="button" data-dc="zoom2" data-v="+" class="' + BTN_LIGHT + '" aria-label="Perbesar">+</button>' +
            '<button type="button" data-dc="zoom2" data-v="0" class="' + BTN_LIGHT + '">Pas layar</button></div>' +
            '<div id="dc-wrap2" class="relative inline-block bg-white border border-slate-200 touch-none" style="width:' + w + 'px;height:' + h + 'px">' +
            '<svg id="dc-svg" viewBox="0 0 ' + res.w + ' ' + res.h + '" style="width:' + w + 'px;height:' + h + 'px" class="block">' +
            '<rect x="0" y="0" width="' + res.w + '" height="' + res.h + '" class="fill-white"/>' + bg + rects + '</svg>' +
            (S.mode === 'tambah' ? '<div id="dc-ov2" class="absolute inset-0 cursor-crosshair"></div>' : '') + '</div>';

        if (S.mode === 'tambah') {
            bindDraw($('dc-ov2'), disp, function (box) {
                if (box.w < 6 || box.h < 6) return;
                res.boxes.push({ x: r1(box.x), y: r1(box.y), w: r1(Math.min(box.w, res.w - box.x)), h: r1(Math.min(box.h, res.h - box.y)), del: false });
                renderStage(); renderSide();
            });
        }
    }

    /* ----- panel samping ----- */
    function renderSide() {
        const sd = $('dc-side');
        if (!sd) return;
        const busy = S.busy ? '<p class="mb-3 px-3 py-2 border border-slate-300 bg-slate-50 rounded-lg text-xs font-semibold text-slate-700">' + esc(S.busy) + '</p>' : '';
        const err = S.error ? '<p class="mb-3 px-3 py-2 border border-rose-300 bg-rose-50 rounded-lg text-xs font-semibold text-rose-800">' + esc(S.error) + '</p>' : '';
        if (S.step === 1) {
            const pageSel = S.pages > 1
                ? '<label class="block text-[11px] font-bold text-slate-500 mb-1">Halaman PDF</label><select data-dc="page" class="w-full mb-3 px-3 py-2 border border-slate-200 rounded-xl text-xs font-bold bg-white">' +
                  Array.from({ length: S.pages }, function (_, i) { return '<option value="' + (i + 1) + '"' + (S.page === i + 1 ? ' selected' : '') + '>Halaman ' + (i + 1) + '</option>'; }).join('') + '</select>'
                : '';
            const regs = S.regions.length
                ? S.regions.map(function (r) {
                    return '<div class="flex items-center gap-2 mb-2"><span class="text-[11px] font-bold text-slate-500 w-14">Lantai</span>' +
                        '<input type="text" data-dc="floor" data-id="' + r.id + '" value="' + esc(r.floor) + '" maxlength="10" class="w-20 px-2 py-1.5 border border-slate-200 rounded-lg text-xs font-bold uppercase focus:outline-none focus:border-slate-900" aria-label="Nama lantai">' +
                        '<button type="button" data-dc="del-region" data-id="' + r.id + '" class="ml-auto px-2 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-50 rounded-lg">Hapus</button></div>';
                }).join('')
                : '<p class="text-[11px] font-medium text-slate-400">Belum ada area. Tarik pada gambar di kiri.</p>';
            sd.innerHTML = busy + err +
                '<h4 class="text-xs font-black text-slate-800 mb-1">1. Pilih area denah</h4>' +
                '<p class="text-[11px] font-medium text-slate-500 leading-relaxed mb-3">Tarik kotak di sekitar <b>denah utama</b> tiap lantai. Cukup bagian denahnya: tabel keterangan, legenda, dan kop gambar jangan ikut agar tidak terbaca sebagai rak. Satu lembar berisi dua lantai? Buat dua area.</p>' +
                (S.autoFloors ? '<p class="mb-3 px-3 py-2 border border-slate-200 bg-slate-50 rounded-lg text-[11px] font-semibold text-slate-700">' + S.autoFloors + ' lantai terdeteksi otomatis (urut kiri ke kanan, atas ke bawah). Periksa nama lantai; hapus atau tarik area baru bila ada yang salah.</p>' : '') +
                pageSel +
                '<label class="block text-[11px] font-bold text-slate-500 mb-1">Ketajaman gambar</label>' +
                '<select data-dc="quality" class="w-full mb-3 px-3 py-2 border border-slate-200 rounded-xl text-xs font-bold bg-white"><option value="2400"' + (S.quality === 2400 ? ' selected' : '') + '>Normal (disarankan)</option><option value="3600"' + (S.quality === 3600 ? ' selected' : '') + '>Tinggi (denah sangat padat)</option></select>' +
                '<div class="mb-3">' + regs + '</div>' +
                '<button type="button" data-dc="detect" class="w-full ' + BTN_DARK + '"' + (S.regions.length && !S.busy ? '' : ' disabled') + '>Deteksi rak →</button>';
        } else {
            const res = S.results[S.active];
            const rows = S.results.map(function (r) {
                const n = r.boxes.filter(function (b) { return !b.del; }).length;
                const del = r.boxes.length - n;
                return '<p class="text-xs font-semibold text-slate-700">Lantai ' + esc(r.floor) + ': <b>' + n + '</b> kotak' + (del ? ' <span class="text-slate-400">(' + del + ' dihapus)</span>' : '') + '</p>';
            }).join('');
            const total = S.results.reduce(function (a, r) { return a + r.boxes.filter(function (b) { return !b.del; }).length; }, 0);
            sd.innerHTML = busy + err +
                '<h4 class="text-xs font-black text-slate-800 mb-1">2. Periksa hasil</h4>' +
                '<p class="text-[11px] font-medium text-slate-500 leading-relaxed mb-3">Tampilan ini sudah bersih (kotak saja). Alamat rak diisi nanti dengan klik kotak di menu Layout Toko.</p>' +
                '<div class="mb-3 space-y-1">' + rows + '</div>' +
                '<label class="block text-[11px] font-bold text-slate-500 mb-1">Aksi klik pada denah</label>' +
                '<div class="inline-flex w-full border border-slate-200 rounded-xl overflow-hidden text-xs font-bold mb-3">' +
                '<button type="button" data-dc="mode" data-v="hapus" class="flex-1 px-3 py-2 ' + (S.mode === 'hapus' ? 'bg-slate-900 text-white' : 'bg-white text-slate-600') + '">Hapus / pulihkan</button>' +
                '<button type="button" data-dc="mode" data-v="tambah" class="flex-1 px-3 py-2 border-l border-slate-200 ' + (S.mode === 'tambah' ? 'bg-slate-900 text-white' : 'bg-white text-slate-600') + '">Tambah kotak</button></div>' +
                '<label class="block text-[11px] font-bold text-slate-500 mb-1">Sensitivitas deteksi</label>' +
                '<select data-dc="sens" class="w-full mb-1 px-3 py-2 border border-slate-200 rounded-xl text-xs font-bold bg-white">' +
                Object.keys(SENS_LABEL).map(function (k) { return '<option value="' + k + '"' + (S.sens === k ? ' selected' : '') + '>' + SENS_LABEL[k] + '</option>'; }).join('') + '</select>' +
                '<p class="text-[10px] font-medium text-slate-400 mb-3">Mengubah sensitivitas mendeteksi ulang dan membatalkan hapus/tambah manual.</p>' +
                '<label class="flex items-center gap-2 text-xs font-bold text-slate-600 cursor-pointer mb-4"><input type="checkbox" data-dc="bg" class="accent-slate-900"' + (S.showBg ? ' checked' : '') + '> Tampilkan gambar asli samar (untuk mencocokkan)</label>' +
                '<div class="flex gap-2"><button type="button" data-dc="back" class="' + BTN_LIGHT + '"' + (S.saving ? ' disabled' : '') + '>← Ubah area</button>' +
                '<button type="button" data-dc="save" class="flex-1 ' + BTN_DARK + '"' + (S.saving || !total ? ' disabled' : '') + '>' + (S.saving ? 'Menyimpan…' : 'Simpan denah (' + total + ' kotak)') + '</button></div>' +
                (res ? '' : '');
        }
    }

    /* ----- deteksi ----- */
    async function runDetect() {
        S.error = ''; S.busy = 'Mendeteksi rak…'; renderSide();
        const ctx = S.canvas.getContext('2d', { willReadFrequently: true });
        const preset = PRESETS[S.sens] || PRESETS.normal;
        const results = [];
        try {
            for (let i = 0; i < S.regions.length; i++) {
                const rg = S.regions[i];
                S.busy = 'Mendeteksi rak lantai ' + rg.floor + '… (' + (i + 1) + '/' + S.regions.length + ')'; renderSide();
                await tick();
                const x = Math.max(0, Math.min(S.canvas.width - 1, rg.x)), y = Math.max(0, Math.min(S.canvas.height - 1, rg.y));
                const w = Math.max(1, Math.min(S.canvas.width - x, rg.w)), h = Math.max(1, Math.min(S.canvas.height - y, rg.h));
                const img = ctx.getImageData(x, y, w, h).data;
                const gray = new Uint8Array(w * h);
                for (let p = 0, q = 0; p < gray.length; p++, q += 4) gray[p] = (img[q] * 299 + img[q + 1] * 587 + img[q + 2] * 114) / 1000;
                const boxes = detect(gray, w, h, preset).map(function (b) { return { x: b.x, y: b.y, w: b.w, h: b.h, del: false }; });
                results.push({ floor: String(rg.floor).trim().toUpperCase(), w: w, h: h, boxes: boxes, rx: x, ry: y, bg: null });
            }
        } catch (err) {
            S.busy = ''; S.error = 'Deteksi gagal: ' + (err && err.message || err); render(); return;
        }
        S.results = results; S.active = 0; S.step = 2; S.busy = '';
        if (S.showBg) makeBackgrounds();
        render();
    }

    function makeBackgrounds() {
        S.results.forEach(function (r) {
            if (r.bg) return;
            const c = document.createElement('canvas');
            c.width = r.w; c.height = r.h;
            c.getContext('2d').drawImage(S.canvas, r.rx, r.ry, r.w, r.h, 0, 0, r.w, r.h);
            r.bg = c.toDataURL('image/jpeg', 0.6);
        });
    }

    /* ----- simpan ----- */
    async function save() {
        const floors = [];
        const seen = {};
        for (let i = 0; i < S.results.length; i++) {
            const r = S.results[i];
            const shapes = r.boxes.filter(function (b) { return !b.del; }).map(function (b) { return { x: r1(b.x), y: r1(b.y), w: r1(b.w), h: r1(b.h) }; });
            if (!/^[A-Z0-9][A-Z0-9._-]{0,9}$/.test(r.floor)) { S.error = 'Nama lantai "' + r.floor + '" tidak valid (1-10 huruf/angka, mis. 1, 2, B1). Kembali ke langkah 1 dan perbaiki.'; renderSide(); return; }
            if (seen[r.floor]) { S.error = 'Nama lantai "' + r.floor + '" dipakai dua area. Beri nama berbeda.'; renderSide(); return; }
            seen[r.floor] = true;
            if (shapes.length) floors.push({ floor: r.floor, width: r.w, height: r.h, shapes: shapes });
        }
        if (!floors.length) { S.error = 'Tidak ada kotak untuk disimpan.'; renderSide(); return; }
        S.saving = true; S.error = ''; S.busy = 'Menyimpan denah ke database toko…'; renderSide();
        try {
            await S.opts.onSave({ floors: floors, file: S.file });
            close();
        } catch (err) {
            S.saving = false; S.busy = ''; S.error = 'Gagal menyimpan: ' + (err && err.message || err); renderSide();
        }
    }

    /* ----- event ----- */
    function onClick(e) {
        if (!S) return;
        const svgRect = e.target.closest && e.target.closest('rect[data-i]');
        if (svgRect && S.mode === 'hapus' && S.step === 2) {
            const b = S.results[S.active].boxes[Number(svgRect.getAttribute('data-i'))];
            if (b) { b.del = !b.del; renderStage(); renderSide(); }
            return;
        }
        const t = e.target.closest('[data-dc]');
        if (!t) return;
        const a = t.getAttribute('data-dc'), v = t.getAttribute('data-v');
        if (a === 'close') { if (!S.saving) close(); }
        else if (a === 'zoom1') { S.zoom1 = v === '0' ? 1 : Math.max(0.5, Math.min(5, S.zoom1 * (v === '+' ? 1.4 : 1 / 1.4))); renderStage(); }
        else if (a === 'zoom2') { S.zoom2 = v === '0' ? 1 : Math.max(0.5, Math.min(6, S.zoom2 * (v === '+' ? 1.4 : 1 / 1.4))); renderStage(); }
        else if (a === 'del-region') { S.regions = S.regions.filter(function (r) { return String(r.id) !== t.getAttribute('data-id'); }); renderStage(); renderSide(); }
        else if (a === 'detect') runDetect();
        else if (a === 'back') { S.step = 1; S.error = ''; render(); }
        else if (a === 'tab') { S.active = Number(v); S.zoom2 = 1; renderStage(); }
        else if (a === 'mode') { S.mode = v; renderStage(); renderSide(); }
        else if (a === 'save') save();
    }

    function onChange(e) {
        if (!S) return;
        const t = e.target, a = t.getAttribute && t.getAttribute('data-dc');
        if (a === 'page') { S.page = Number(t.value); renderPage(); }
        else if (a === 'quality') { S.quality = Number(t.value); renderPage(); }
        else if (a === 'sens') { S.sens = t.value; runDetect(); }
        else if (a === 'bg') { S.showBg = t.checked; if (S.showBg) makeBackgrounds(); renderStage(); }
    }

    function onInput(e) {
        if (!S) return;
        const t = e.target;
        if (t.getAttribute && t.getAttribute('data-dc') === 'floor') {
            const r = S.regions.filter(function (x) { return String(x.id) === t.getAttribute('data-id'); })[0];
            if (r) { r.floor = t.value.trim(); const ov = $('dc-ov'); if (ov) { ov.innerHTML = ''; drawRegions(Math.max(0.05, ($('dc-stage').clientWidth - 24) / S.canvas.width) * S.zoom1); } }
        }
    }

    window.DenahConverter = { open: open, close: close, detect: detect };
})();
