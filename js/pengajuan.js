/* ==========================================================================
   PENGAJUAN (Pengajuan SC & Initiative TF)
   Form isian pengganti Google Form. Data + file dikirim ke Apps Script Web App
   (backend/pengajuan-backend.gs) yang menyimpan file ke Drive dan menulis satu
   baris baru ke spreadsheet rekap ("Form Responses 1" untuk SC, "TF Responses"
   untuk TF).

   Dokumen lengkap: docs/HANDOVER_PENGAJUAN.md

   Dibungkus IIFE (semua file js/ berbagi satu global scope). Yang diekspos ke
   window: initPengajuan, submitPengajuan, resetPengajuan,
   pengajuanNavActivate, pengajuanNavReset (dipakai switchView di app.js).
   ========================================================================== */
(function () {
    'use strict';

    // Isi dengan URL /exec hasil deploy backend/pengajuan-backend.gs
    const PENGAJUAN_WEB_APP_URL = 'https://script.google.com/a/macros/mrdiy.com/s/AKfycbwQYNH8wsf4vFFGctR79Z-XDwfnzg8TRIQR3a5GjBAPaNBXApUbp9_byod_RMPYIbAbdw/exec';

    const MAX_FILE_BYTES = 10 * 1024 * 1024;     // samakan dengan MAX_FILE_BYTES di backend
    const ALLOWED_EXT = ['xlsx', 'xls', 'csv'];  // samakan dengan ALLOWED_EXT di backend
    const EMAIL_STORAGE_KEY = 'pengajuanEmail';
    const TITLES = { sc: 'Pengajuan SC', tf: 'Initiative TF' };

    let stores = [];
    let storesLoaded = false;
    let storesLoading = null;
    let sending = false;

    const $ = (id) => document.getElementById(id);
    const isConfigured = () => PENGAJUAN_WEB_APP_URL.indexOf('ISI_URL') !== 0;

    /* ------------------------ FLYOUT SUB MENU SIDEBAR ------------------------ */
    // Pola sama dengan RTM Center / JAWARA Center di app.js: panel dipindah ke
    // <body> agar tidak terpotong overflow sidebar.

    function bindFlyout() {
        const btn = $('nav-pengajuan-dropdown');
        const panel = $('pengajuanSubMenu');
        const group = $('menu-pengajuan-group');
        if (!btn || !panel || !group || btn.dataset.bound) return;
        btn.dataset.bound = '1';
        document.body.appendChild(panel);

        const position = () => {
            const rect = btn.getBoundingClientRect();
            const panelWidth = 220;
            const panelHeight = panel.offsetHeight || 110;
            const gap = 6;
            let left = rect.right + gap;
            if (left + panelWidth > window.innerWidth - 8) left = Math.max(8, rect.left - panelWidth - gap);
            const top = Math.max(8, Math.min(rect.top, window.innerHeight - panelHeight - 8));
            panel.style.left = left + 'px';
            panel.style.top = top + 'px';
        };
        const setOpen = (open) => {
            panel.classList.toggle('rtm-visible', open);
            btn.setAttribute('aria-expanded', String(open));
            if (open) position();
        };

        btn.addEventListener('mouseenter', () => setOpen(true));
        btn.addEventListener('focus', () => setOpen(true));
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            setOpen(!panel.classList.contains('rtm-visible'));
        });
        panel.addEventListener('mouseenter', () => setOpen(true));
        panel.addEventListener('mouseleave', () => setOpen(false));
        btn.addEventListener('mouseleave', (e) => {
            if (e.relatedTarget !== panel && !panel.contains(e.relatedTarget)) setOpen(false);
        });
        panel.addEventListener('click', (e) => {
            if (e.target.closest('button')) setOpen(false);
        });
        document.addEventListener('click', (e) => {
            if (!group.contains(e.target) && !panel.contains(e.target)) setOpen(false);
        });
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); });
        window.addEventListener('resize', () => { if (panel.classList.contains('rtm-visible')) position(); });
        window.addEventListener('scroll', () => { if (panel.classList.contains('rtm-visible')) position(); }, true);
    }

    // Tombol grup + item yang aktif disorot amber (dipanggil dari switchView).
    function navReset() {
        const btn = $('nav-pengajuan-dropdown');
        if (btn) {
            btn.classList.remove('bg-amber-500', 'text-white');
            btn.classList.add('text-slate-400');
        }
        ['nav-pengajuan-sc', 'nav-pengajuan-tf'].forEach((id) => {
            const el = $(id);
            if (!el) return;
            el.classList.remove('bg-amber-500', 'text-white');
            el.classList.add('text-slate-400');
        });
    }

    function navActivate(view) {
        navReset();
        const btn = $('nav-pengajuan-dropdown');
        if (btn) {
            btn.classList.remove('text-slate-400');
            btn.classList.add('bg-amber-500', 'text-white');
        }
        const item = $('nav-' + view);
        if (item) {
            item.classList.remove('text-slate-400');
            item.classList.add('bg-amber-500', 'text-white');
        }
    }

    /* ------------------------------ DATA TOKO -------------------------------- */

    async function loadStores() {
        if (storesLoaded) return;
        if (storesLoading) return storesLoading;
        if (!isConfigured()) {
            const msg = 'Backend Pengajuan belum dipasang: isi PENGAJUAN_WEB_APP_URL di js/pengajuan.js dengan URL /exec hasil deploy backend/pengajuan-backend.gs.';
            setNotice('sc', msg);
            setNotice('tf', msg);
            return;
        }
        storesLoading = (async () => {
            try {
                const res = await fetch(PENGAJUAN_WEB_APP_URL + '?action=stores');
                const data = await res.json();
                if (!data.ok) throw new Error(data.error || 'Gagal memuat toko');
                stores = data.stores || [];
                storesLoaded = true;
                const dl = $('pengajuan-store-list');
                if (dl) dl.innerHTML = stores.map(s => '<option value="' + s.code + '">' + s.name + '</option>').join('');
                ['sc', 'tf'].forEach(f => clearUnlessSuccess(f));
                refreshStoreNames();
            } catch (err) {
                console.error('[Pengajuan] Gagal memuat daftar toko:', err);
                const msg = 'Daftar toko belum bisa dimuat, jadi nama toko tidak terisi otomatis. Muat ulang halaman atau hubungi admin.';
                setNotice('sc', msg);
                setNotice('tf', msg);
            } finally {
                storesLoading = null;
            }
        })();
        return storesLoading;
    }

    function storeNameOf(code) {
        const c = String(code || '').trim().toUpperCase();
        const s = stores.find(x => x.code === c);
        return s ? s.name : '';
    }

    const STORE_FIELDS = [
        ['pengajuan-sc-code', 'pengajuan-sc-name'],
        ['pengajuan-tf-sender', 'pengajuan-tf-sender-name'],
        ['pengajuan-tf-receiver', 'pengajuan-tf-receiver-name']
    ];

    function syncStore(codeEl, nameEl) {
        codeEl.value = codeEl.value.toUpperCase();
        const name = storeNameOf(codeEl.value);
        // isian manual dipertahankan; hanya nilai hasil otomatis yang diganti
        if (name) { nameEl.value = name; nameEl.dataset.auto = name; }
        else if (nameEl.value === nameEl.dataset.auto) { nameEl.value = ''; }
        codeEl.classList.toggle('border-red-400', !!codeEl.value && storesLoaded && !name);
    }

    function refreshStoreNames() {
        STORE_FIELDS.forEach(([c, n]) => { if ($(c) && $(n)) syncStore($(c), $(n)); });
    }

    function bindStoreInputs() {
        STORE_FIELDS.forEach(([c, n]) => {
            const codeEl = $(c), nameEl = $(n);
            if (!codeEl || !nameEl || codeEl.dataset.bound) return;
            codeEl.dataset.bound = '1';
            const handler = () => syncStore(codeEl, nameEl);
            codeEl.addEventListener('input', handler);
            codeEl.addEventListener('change', handler);
        });
    }

    // Akun toko (jcXXXX) login dengan kode toko sebagai username: isi otomatis, tetap bisa diubah.
    function prefillStoreFromLogin() {
        let user = '';
        try { user = (sessionStorage.getItem('portalUser') || '').trim().toUpperCase(); } catch (e) { /* abaikan */ }
        if (!/^JC\d{4}$/.test(user)) return;
        [['pengajuan-sc-code', 'pengajuan-sc-name'], ['pengajuan-tf-sender', 'pengajuan-tf-sender-name']].forEach(([c, n]) => {
            const el = $(c);
            if (el && !el.value) { el.value = user; if ($(n)) syncStore(el, $(n)); }
        });
    }

    /* ------------------------------- UI HELPER ------------------------------- */

    function setNotice(form, msg, kind) {
        const el = $('pengajuan-' + form + '-notice');
        if (!el) return;
        el.dataset.kind = msg ? (kind || 'warn') : '';
        if (!msg) { el.className = 'hidden'; el.textContent = ''; return; }
        const color = kind === 'ok'
            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
            : 'bg-amber-50 border-amber-200 text-amber-700';
        el.className = 'mb-5 px-4 py-3 rounded-xl border text-sm font-bold ' + color;
        el.textContent = msg;
    }

    // Jangan hapus pesan sukses ketika daftar toko selesai dimuat.
    function clearUnlessSuccess(form) {
        const el = $('pengajuan-' + form + '-notice');
        if (el && el.dataset.kind !== 'ok') setNotice(form, '');
    }

    function setBusy(form, busy) {
        sending = busy;
        const btn = $('pengajuan-' + form + '-submit');
        if (!btn) return;
        btn.disabled = busy;
        btn.classList.toggle('opacity-60', busy);
        btn.classList.toggle('cursor-not-allowed', busy);
        const label = btn.querySelector('.pengajuan-btn-label');
        if (label) label.textContent = busy ? 'Mengirim... jangan tutup halaman' : 'Kirim Pengajuan';
    }

    function fileToBase64(file) {
        return new Promise((resolve, reject) => {
            const r = new FileReader();
            r.onload = () => resolve(String(r.result).split(',')[1] || '');
            r.onerror = () => reject(new Error('File tidak bisa dibaca'));
            r.readAsDataURL(file);
        });
    }

    function newRequestId() {
        return 'req-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
    }

    function pickFile(inputId) {
        const input = $(inputId);
        const file = input && input.files && input.files[0];
        if (!file) throw new Error('File wajib diunggah.');
        const ext = file.name.split('.').pop().toLowerCase();
        if (ALLOWED_EXT.indexOf(ext) === -1) throw new Error('Format file harus: ' + ALLOWED_EXT.join(', ') + '.');
        if (file.size > MAX_FILE_BYTES) throw new Error('Ukuran file maksimal ' + (MAX_FILE_BYTES / 1048576) + ' MB.');
        return file;
    }

    function readEmail(id) {
        const v = ($(id).value || '').trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) throw new Error('Email tidak valid.');
        return v;
    }

    function readStore(codeId, nameId, label) {
        const code = ($(codeId).value || '').trim().toUpperCase();
        if (!code) throw new Error(label + ' wajib diisi.');
        if (!storeNameOf(code) && !$(nameId).value.trim()) throw new Error('Isi nama toko untuk ' + label + '.');
        return code;
    }

    function tfLabel() {
        const d = ($('pengajuan-tf-date') && $('pengajuan-tf-date').value || '').replace(/-/g, '');
        const t = (($('pengajuan-tf-task') && $('pengajuan-tf-task').value) || '').trim().toUpperCase();
        return d ? (t ? d + ' ' + t : d) : '';
    }

    function updateTfPreview() {
        const el = $('pengajuan-tf-preview');
        if (el) el.textContent = tfLabel() || '-';
    }

    /* --------------------------------- KIRIM --------------------------------- */

    async function postPengajuan(payload) {
        if (!isConfigured()) throw new Error('Backend Pengajuan belum dipasang (PENGAJUAN_WEB_APP_URL di js/pengajuan.js belum diisi).');
        // text/plain = "simple request" -> tanpa preflight CORS (sama seperti ai-sop.js)
        const res = await fetch(PENGAJUAN_WEB_APP_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!data.ok) throw new Error(data.error || 'Pengajuan gagal disimpan.');
        return data;
    }

    async function submitPengajuan(form) {
        if (sending) return;
        setNotice(form, '');
        try {
            let payload;
            const formEl = $('pengajuan-' + form + '-form');
            if (form === 'sc') {
                const email = readEmail('pengajuan-sc-email');
                const storeCode = readStore('pengajuan-sc-code', 'pengajuan-sc-name', 'Store Code');
                const jenis = $('pengajuan-sc-jenis').value;
                if (!jenis) throw new Error('Jenis SC wajib dipilih.');
                const file = pickFile('pengajuan-sc-file');
                setBusy(form, true);
                payload = {
                    type: 'SC', requestId: formEl.dataset.requestId || newRequestId(),
                    email, storeCode, jenisSC: jenis, storeName: $('pengajuan-sc-name').value.trim(),
                    file: { name: file.name, mimeType: file.type, base64: await fileToBase64(file) }
                };
            } else {
                const email = readEmail('pengajuan-tf-email');
                const senderCode = readStore('pengajuan-tf-sender', 'pengajuan-tf-sender-name', 'Store Code Sender');
                const receiverCode = readStore('pengajuan-tf-receiver', 'pengajuan-tf-receiver-name', 'Store Code Receiver');
                if (senderCode === receiverCode) throw new Error('Store Sender dan Receiver tidak boleh sama.');
                const tgl = $('pengajuan-tf-date').value; // yyyy-mm-dd
                if (!tgl) throw new Error('Tanggal tugasan wajib diisi.');
                const file = pickFile('pengajuan-tf-file');
                setBusy(form, true);
                payload = {
                    type: 'TF', requestId: formEl.dataset.requestId || newRequestId(),
                    email, senderCode, receiverCode,
                    senderName: $('pengajuan-tf-sender-name').value.trim(),
                    receiverName: $('pengajuan-tf-receiver-name').value.trim(),
                    tanggalTugasan: tgl.replace(/-/g, ''),
                    namaTugasan: ($('pengajuan-tf-task').value || '').trim(),
                    file: { name: file.name, mimeType: file.type, base64: await fileToBase64(file) }
                };
            }
            // requestId dipertahankan sampai sukses: kirim ulang setelah gagal jaringan tidak membuat baris dobel.
            formEl.dataset.requestId = payload.requestId;

            try { localStorage.setItem(EMAIL_STORAGE_KEY, payload.email); } catch (e) { /* storage diblokir: abaikan */ }

            const result = await postPengajuan(payload);
            resetPengajuan(form, true);
            const saved = TITLES[form] + ' tercatat di rekap (baris ' + result.row + ')';
            if (result.emailSent === false) {
                setNotice(form, saved + ', tetapi email GAGAL terkirim. Jangan kirim ulang; hubungi admin.');
            } else {
                setNotice(form, saved + ' dan berhasil dikirim.', 'ok');
            }
        } catch (err) {
            console.error('[Pengajuan] Gagal:', err);
            setNotice(form, err && err.message ? err.message : 'Pengajuan gagal dikirim.');
        } finally {
            setBusy(form, false);
        }
    }

    function resetPengajuan(form, keepNotice) {
        const formEl = $('pengajuan-' + form + '-form');
        if (!formEl) return;
        const savedEmail = ($('pengajuan-' + form + '-email').value || '');
        formEl.reset();
        delete formEl.dataset.requestId; // pengajuan berikutnya = permintaan baru
        $('pengajuan-' + form + '-email').value = savedEmail;
        formEl.querySelectorAll('input[readonly]').forEach(i => { i.value = ''; });
        if (!keepNotice) setNotice(form, '');
        if (form === 'tf') { setDefaultDate(); updateTfPreview(); }
        prefillStoreFromLogin();
    }

    function setDefaultDate() {
        const d = $('pengajuan-tf-date');
        if (d && !d.value) {
            const t = new Date();
            const pad = (n) => String(n).padStart(2, '0');
            d.value = t.getFullYear() + '-' + pad(t.getMonth() + 1) + '-' + pad(t.getDate()); // tanggal lokal, bukan UTC
        }
    }

    /* ------------------------------- INISIALISASI ---------------------------- */

    function initPengajuan() {
        bindFlyout();
        bindStoreInputs();
        setDefaultDate();
        let saved = '';
        try { saved = localStorage.getItem(EMAIL_STORAGE_KEY) || ''; } catch (e) { /* abaikan */ }
        ['pengajuan-sc-email', 'pengajuan-tf-email'].forEach(id => {
            const el = $(id);
            if (el && !el.value) el.value = saved;
        });
        ['pengajuan-tf-date', 'pengajuan-tf-task'].forEach(id => {
            const el = $(id);
            if (el && !el.dataset.bound) { el.dataset.bound = '1'; el.addEventListener('input', updateTfPreview); }
        });
        updateTfPreview();
        prefillStoreFromLogin();
        loadStores();
        if (window.lucide) lucide.createIcons();
    }

    window.initPengajuan = initPengajuan;
    window.submitPengajuan = submitPengajuan;
    window.resetPengajuan = resetPengajuan;
    window.pengajuanNavActivate = navActivate;
    window.pengajuanNavReset = navReset;

    // Saat halaman dibuka hanya flyout sidebar yang dipasang. Daftar toko baru dimuat
    // ketika menu Pengajuan dibuka (switchView -> initPengajuan), supaya tidak ada
    // request ke Apps Script untuk pengunjung yang tidak memakai fitur ini.
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bindFlyout);
    else bindFlyout();
})();
