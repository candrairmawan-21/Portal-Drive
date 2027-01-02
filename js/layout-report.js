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

    // Teks report ala chat (hanya disalin, tidak ikut di gambar).
    function reportText(d) {
        const racks = d.overview.racks, today = workedOn(racks, d.date);
        const done = racks.filter(r => r.status === 'COMPLETE').length;
        const lines = ['REPORT PROGRESS MAINTENANCE LAYOUT', d.storeLabel, fmtDate(d.date)];
        const value = (r, key) => String(r.record[key] || '').trim();
        const totalLine = 'Progress total: ' + done + '/' + racks.length + ' rak (' + pct(done, racks.length) + ')';

        ['1', '2', ''].forEach(shift => {
            const list = today.filter(r => value(r, 'shift') === shift);
            if (!list.length) return;
            lines.push('', shift ? 'Shift ' + shift : 'Shift belum diisi');
            if (lines.indexOf(totalLine) === -1) lines.push('', totalLine);
            const ok = list.filter(r => r.status === 'COMPLETE').length;
            lines.push('Dikerjakan hari ini : ' + ok + ' rak selesai' + (list.length > ok ? ' (' + (list.length - ok) + ' belum lengkap)' : ''), 'PIC:');
            const people = {};
            list.forEach(r => {
                const n = value(r, 'pic') || '(belum diisi)';
                (people[n.toLowerCase()] = people[n.toLowerCase()] || { n, a: [] }).a.push(r.address);
            });
            Object.values(people).forEach(p => lines.push('- ' + p.n + ' : ' + ranges(p.a).join('; ')));
            const verif = {};
            list.forEach(r => { const n = value(r, 'verificator'); if (n) verif[n.toLowerCase()] = n; });
            lines.push('Verifikator: ' + (Object.values(verif).join(', ') || '-'));
        });

        lines.push('', 'Ceklis:');
        const sum = key => today.reduce((n, r) => n + (Number(r.record[key]) || 0), 0);
        d.overview.fields.filter(f => f.type === 'check').forEach(f => {
            const count = v => today.filter(r => (r.record[f.key] || '') === v).length;
            const blank = count(''), fixed = count('Diperbaiki'), note = [];
            if (blank) note.push(blank + ' belum diisi');
            if (fixed) note.push(fixed + ' diperbaiki');
            const result = note.join(', ') || (count('N/A') === today.length ? 'N/A' : 'OK');
            if (f.key !== 'sbc') return lines.push('- ' + f.label + ': ' + result);
            lines.push('- SBC:' + (note.length ? ' ' + result : ''), '\t- jumlah sku tally : ' + sum('sku_tally'), '\t- jumlah sku di rak : ' + sum('total_sku'));
        });
        return lines.join('\n');
    }

    // Gambar hanya berisi layout berwarna (label lantai hanya bila lebih dari satu).
    async function buildImage(d) {
        const todaySet = new Set(workedOn(d.overview.racks, d.date).map(r => r.address));
        const W = 1400, M = 40, inner = W - 2 * M;
        const list = (d.overview.denah || []).filter(f => f.shapes.length);
        if (!list.length) throw new Error('Toko ini belum punya denah.');
        const multi = list.length > 1, floors = [];
        for (const fl of list) {
            const k = Math.min(inner / fl.w, 1500 / fl.h), w = Math.round(fl.w * k), h = Math.round(fl.h * k);
            const img = await loadImage('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(floorSvg(fl, d, todaySet, w, h)));
            floors.push({ fl, img, w, h });
        }
        const canvas = document.createElement('canvas');
        canvas.width = W;
        canvas.height = M + floors.reduce((n, f) => n + f.h + (multi ? 50 : 10), 0) + 50 + M;
        const g = canvas.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, W, canvas.height);
        const write = (t, x, y, size, bold) => { g.font = (bold ? 'bold ' : '') + size + 'px Arial'; g.fillStyle = '#0f172a'; g.fillText(t, x, y); };
        let y = M;
        floors.forEach(f => {
            if (multi) { write('Lantai ' + f.fl.floor, M, y + 26, 26, true); y += 40; }
            g.drawImage(f.img, M + (inner - f.w) / 2, y, f.w, f.h);
            y += f.h + 10;
        });
        y += 35;
        [['#6ee7b7', '#059669', 'Selesai'], ['#e2e8f0', '#64748b', 'Belum selesai'], ['#fff', '#d97706', 'Dikerjakan pada tanggal report']].forEach((c, i) => {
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
