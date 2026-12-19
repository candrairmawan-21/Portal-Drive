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

    if (typeof module !== 'undefined' && module.exports) module.exports = { detect: detect, PRESETS: PRESETS };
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
