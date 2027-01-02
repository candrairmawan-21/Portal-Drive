/* Report Layout Toko: teks ala chat + capture layout berwarna, diunduh sebagai JPG.
   Digambar di canvas, tanpa library. Dipanggil dari js/maintenance.js. */
(function (root) {
    'use strict';
    const TZ = 'Asia/Jakarta';
    const ymdOf = iso => isNaN(Date.parse(iso)) ? '' : new Date(iso).toLocaleDateString('en-CA', { timeZone: TZ });
    const fmtDate = ymd => new Date(ymd + 'T00:00:00Z').toLocaleDateString('id-ID', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const fmtTime = iso => isNaN(Date.parse(iso)) ? '-' : new Date(iso).toLocaleString('id-ID', { timeZone: TZ, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    const pct = (a, b) => b ? (Math.round(a / b * 1000) / 10).toLocaleString('id-ID') + '%' : '0%';
    const nat = (a, b) => String(a).localeCompare(String(b), 'id', { numeric: true });

    // Rak yang dikerjakan pada tanggal itu: tanggal maintenance ATAU waktu update terakhirnya.
    function workedOn(racks, date) {
        return racks.filter(r => r.record.maintenance_date === date || ymdOf(r.updatedAt) === date)
            .sort((a, b) => nat(a.floor, b.floor) || nat(a.address, b.address));
    }

    const loadImage = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Gambar denah gagal dibuat.')); i.src = src; });
    const esc = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

    function floorSvg(fl, d, todaySet, w, h) {
        const LS = root.LayoutSpec;
        const lay = fl.layout && LS ? { w: fl.w, h: fl.h, fills: fl.layout.fills || [], lines: fl.layout.lines || [], texts: fl.layout.texts || [] } : null;
        const byAddr = {};
        d.overview.racks.forEach(r => { byAddr[String(r.address).toUpperCase()] = r; });
        const line = !lay && d.lineUrl(fl);
        let shapes = '';
        fl.shapes.forEach(s => {
            const r = s.address ? byAddr[s.address] : null, cx = s.x + s.w / 2, cy = s.y + s.h / 2;
            const isToday = r && todaySet.has(r.address), done = r && r.status === 'COMPLETE';
            const fill = done ? '#6ee7b7' : r ? '#e2e8f0' : s.size === '3ft' && lay ? 'url(#rphatch)' : '#ffffff';
            shapes += '<g' + (s.angle ? ' transform="rotate(' + Number(s.angle) + ' ' + cx + ' ' + cy + ')"' : '') + '><rect x="' + s.x + '" y="' + s.y + '" width="' + s.w + '" height="' + s.h + '" fill="' + fill + '"' + (line ? ' fill-opacity="0.7"' : '') +
                ' stroke="' + (isToday ? '#d97706' : done ? '#059669' : '#64748b') + '" stroke-width="' + (isToday ? 2.6 : 0.8) + '"/></g>';
            if (r) {
                const horiz = Math.min(s.h * 0.6, s.w * 0.92 / (r.address.length * 0.6)), vert = Math.min(s.w * 0.6, s.h * 0.92 / (r.address.length * 0.6));
                const rot = vert > horiz * 1.25, fs = rot ? vert : horiz;
                shapes += '<text x="' + cx + '" y="' + cy + '" text-anchor="middle" dominant-baseline="central" font-family="Arial" font-weight="bold" font-size="' + fs.toFixed(1) + '" fill="#0f172a"' + (rot ? ' transform="rotate(-90 ' + cx + ' ' + cy + ')"' : '') + '>' + esc(r.address) + '</text>';
            }
        });
        return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + fl.w + ' ' + fl.h + '" width="' + w + '" height="' + h + '">' +
            (lay ? LS.hatchDefs('rphatch') + LS.staticLayerSvg(lay) : '') +
            (line ? '<image href="' + esc(line) + '" x="0" y="0" width="' + fl.w + '" height="' + fl.h + '" preserveAspectRatio="none"/>' : '') +
            shapes + (lay ? LS.topLayerSvg(lay) : '') + '</svg>';
    }

    // "AG01-01, AG01-02, AG01-03" -> "AG01: 01-03"
    function ranges(addresses) {
        const groups = {}, out = [];
        addresses.forEach(a => {
            const m = /^(.*)-(\d+)$/.exec(a);
            if (m) (groups[m[1]] = groups[m[1]] || []).push(m[2]); else out.push(a);
        });
        Object.keys(groups).sort(nat).forEach(p => {
            const n = groups[p].sort(nat), parts = [];
            for (let i = 0, j; i < n.length; i = j + 1) {
                for (j = i; j + 1 < n.length && Number(n[j + 1]) === Number(n[j]) + 1;) j++;
                parts.push(j > i ? n[i] + '-' + n[j] : n[i]);
            }
            out.push(p + ': ' + parts.join(', '));
        });
        return out;
    }

    // Teks report ala chat, dipakai di gambar JPG dan di kotak salin.
    function reportText(d) {
        const racks = d.overview.racks, today = workedOn(racks, d.date);
        const done = racks.filter(r => r.status === 'COMPLETE').length;
        const ok = today.filter(r => r.status === 'COMPLETE'), not = today.filter(r => r.status !== 'COMPLETE');
        const people = key => {
            const map = {};
            today.forEach(r => {
                const n = (r.record[key] || '').trim() || '(belum diisi)';
                const e = map[n.toLowerCase()] = map[n.toLowerCase()] || { n, c: 0 };
                e.c++;
            });
            return Object.values(map).sort((a, b) => b.c - a.c).map(e => e.n + ' (' + e.c + ' rak)').join(', ') || '-';
        };
        const lines = ['REPORT MAINTENANCE LAYOUT', d.overview.storeName + ' (' + d.overview.store + ')', fmtDate(d.date), '',
            'Progres total: ' + done + '/' + racks.length + ' rak (' + pct(done, racks.length) + ')',
            'Dikerjakan hari itu: ' + today.length + ' rak (' + ok.length + ' selesai, ' + not.length + ' belum lengkap)'];
        if (!today.length) return lines.join('\n');
        lines.push('PIC: ' + people('pic'), 'Verifikator: ' + people('verificator'), '', 'Ceklis:');
        d.overview.fields.filter(f => f.type === 'check').forEach(f => {
            const count = v => today.filter(r => (r.record[f.key] || '') === v).length;
            const blank = count(''), fixed = count('Diperbaiki'), note = [];
            if (blank) note.push(blank + ' belum diisi');
            if (fixed) note.push(fixed + ' diperbaiki');
            lines.push('- ' + f.label + ': ' + (note.join(', ') || (count('N/A') === today.length ? 'N/A' : 'OK')));
        });
        [['Alamat selesai', ok], ['Alamat belum lengkap', not]].forEach(g => {
            if (g[1].length) lines.push('', g[0] + ':', ...ranges(g[1].map(r => r.address)));
        });
        return lines.join('\n');
    }

    // Satu gambar: teks di atas, capture layout berwarna tiap lantai di bawahnya.
    async function buildImage(d) {
        const todaySet = new Set(workedOn(d.overview.racks, d.date).map(r => r.address));
        const W = 1400, M = 40, LH = 34, inner = W - 2 * M;
        const canvas = document.createElement('canvas');
        let g = canvas.getContext('2d');
        g.font = '24px Arial';
        const lines = [];
        reportText(d).split('\n').forEach(row => {
            let cur = '';
            row.split(' ').forEach(word => {
                if (cur && g.measureText(cur + ' ' + word).width > inner) { lines.push(cur); cur = word; }
                else cur = cur ? cur + ' ' + word : word;
            });
            lines.push(cur);
        });
        const floors = [];
        for (const fl of (d.overview.denah || []).filter(f => f.shapes.length)) {
            const k = Math.min(inner / fl.w, 1500 / fl.h), w = Math.round(fl.w * k), h = Math.round(fl.h * k);
            const img = await loadImage('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(floorSvg(fl, d, todaySet, w, h)));
            floors.push({ fl, img, w, h });
        }
        canvas.width = W;
        canvas.height = M + lines.length * LH + floors.reduce((n, f) => n + f.h + 60, 0) + 60 + M;
        g = canvas.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, W, canvas.height);
        const write = (t, x, y, size, bold) => { g.font = (bold ? 'bold ' : '') + size + 'px Arial'; g.fillStyle = '#0f172a'; g.fillText(t, x, y); };
        let y = M;
        lines.forEach((t, i) => { y += LH; write(t, M, y, i ? 24 : 30, i < 2); });
        floors.forEach(f => {
            y += 50; write('Layout lantai ' + f.fl.floor, M, y, 26, true);
            g.drawImage(f.img, M + (inner - f.w) / 2, y + 10, f.w, f.h);
            y += f.h + 10;
        });
        y += 45;
        [['#6ee7b7', '#059669', 'Selesai'], ['#e2e8f0', '#64748b', 'Belum selesai'], ['#fff', '#d97706', 'Dikerjakan hari itu']].forEach((c, i) => {
            const x = M + i * 260;
            g.fillStyle = c[0]; g.fillRect(x, y - 20, 24, 24); g.strokeStyle = c[1]; g.lineWidth = i === 2 ? 4 : 2; g.strokeRect(x, y - 20, 24, 24);
            write(c[2], x + 34, y, 20);
        });
        return canvas;
    }

    // Unduh JPG otomatis; mengembalikan teksnya untuk disalin ke chat.
    async function make(d) {
        const canvas = await buildImage(d);
        const blob = await new Promise((res, rej) => canvas.toBlob(b => b ? res(b) : rej(new Error('Gambar terlalu besar untuk perangkat ini.')), 'image/jpeg', 0.92));
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'Report_Layout_' + String(d.overview.store).replace(/[^A-Za-z0-9_-]/g, '') + '_' + d.date + '.jpg';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
        return reportText(d);
    }

    root.LayoutReport = { make, buildImage, reportText, workedOn };
})(window);
