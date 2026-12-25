// Login 2 langkah: username -> 6 kotak PIN. Memakai AUTH_WEB_APP_URL, panggilAuth, dll. dari app.js.
(function () {
    const $ = id => document.getElementById(id);
    if (!$('loginOverlay')) return;
    const card = $('lgCard'), pin = $('pinInput'), boxes = [...card.querySelectorAll('.lg-box')];
    const jeda = ms => new Promise(r => setTimeout(r, ms));
    let user = '', tahap = 'masuk', sesi = null, pinLama = '', pinBaru = '', sibuk = false;
    const judul = { masuk: 'Masukkan PIN Anda', baru: 'Buat PIN baru Anda', ulang: 'Ulangi PIN baru' };

    function gambar() {
        const v = pin.value, lihat = $('lgShow').checked;
        boxes.forEach((b, i) => {
            b.textContent = v[i] ? (lihat ? v[i] : '●') : '';
            b.classList.toggle('isi', !!v[i]);
            b.classList.toggle('aktif', i === Math.min(v.length, 5));
        });
    }
    function status(kelas, pesan) {
        card.classList.remove('lg-ok', 'lg-no', 'lg-wait');
        void card.offsetWidth; // ulang animasi
        if (kelas) card.classList.add(kelas);
        $('lgMsg').textContent = pesan || '';
    }
    function kosongkan() { pin.value = ''; gambar(); pin.focus(); }
    function ganti(t, pesan) {
        tahap = t; $('lgTitle').textContent = judul[t];
        status('', pesan); kosongkan();
    }
    function langkah(n) {
        $('lgStep1').hidden = n !== 1; $('lgStep2').hidden = n !== 2;
        if (n === 2) { $('lgName').textContent = user; sesi = null; ganti('masuk'); }
        else $('usernameInput').focus();
    }
    async function gagal(pesan) {
        status('lg-no', pesan);
        await jeda(650);
        card.classList.remove('lg-no'); // pesan tetap tampil
        kosongkan();
    }
    // Listrik hijau menyambung 6 kotak, lalu memudar. Total ±1 detik sampai popup.
    function listrik(durasi) {
        const wadah = card.querySelector('.lg-pin'), cv = document.createElement('canvas');
        cv.width = wadah.clientWidth + 20; cv.height = wadah.clientHeight + 40;
        wadah.appendChild(cv);
        const x = cv.getContext('2d');
        const titik = boxes.map(b => ({ x: b.offsetLeft + b.offsetWidth / 2 + 10, y: b.offsetTop + b.offsetHeight / 2 + 20 }));
        const petir = (a, b) => {
            x.beginPath(); x.moveTo(a.x, a.y);
            for (let i = 1; i < 7; i++) x.lineTo(a.x + (b.x - a.x) * i / 7, a.y + (b.y - a.y) * i / 7 + (Math.random() - .5) * 22);
            x.lineTo(b.x, b.y);
            x.strokeStyle = x.shadowColor = '#22c55e'; x.lineWidth = 3.5; x.shadowBlur = 6; x.stroke();
            x.strokeStyle = '#fff'; x.lineWidth = 1.2; x.stroke();
        };
        const mulai = performance.now();
        (function frame(now) {
            const t = now - mulai;
            const n = Math.max(1, Math.min(6, Math.floor(t / 50) + 1));
            boxes.slice(0, n).forEach(b => b.classList.add('nyala'));
            x.clearRect(0, 0, cv.width, cv.height);
            for (let i = 1; i < n; i++) petir(titik[i - 1], titik[i]);
            if (t > 260) petir(titik[0], titik[5]);
            if (t < durasi && cv.isConnected) requestAnimationFrame(frame);
        })(mulai);
    }
    async function masuk() {
        sessionStorage.setItem('portalToken', sesi.token);
        sessionStorage.setItem('portalLoggedIn', 'true');
        sessionStorage.setItem('portalUser', sesi.username);
        sessionStorage.setItem('portalRole', sesi.role);
        $('mainBody').classList.remove('overflow-hidden');
        renderLoggedInUser();
        applyGuestRestrictions();
        switchView(sesi.role === 'guest' ? 'damage' : 'home');
        status('lg-listrik', 'PIN benar. Selamat datang!');
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) listrik(500);
        await jeda(400);
        $('loginOverlay').classList.add('lg-out');
        await jeda(200);
        $('loginOverlay').remove();
        showAttitudeModal();
        // Data dimuat setelah animasi selesai agar animasi tidak patah.
        setTimeout(() => {
            fetchData();
            if (typeof fetchMonitoringData === 'function') fetchMonitoringData();
        }, 200);
    }
    async function kirim() {
        const nilai = pin.value;
        if (tahap === 'baru') {
            if (nilai === pinLama) return gagal('PIN baru harus berbeda dari PIN awal.');
            pinBaru = nilai; return ganti('ulang');
        }
        if (tahap === 'ulang' && nilai !== pinBaru) {
            await gagal('PIN tidak sama.');
            return ganti('baru', 'PIN tidak sama. Buat ulang.');
        }
        status('lg-wait', 'Memeriksa...');
        try {
            if (tahap === 'masuk') {
                const d = await panggilAuth({ action: 'login', username: user, pin: nilai });
                if (!d.ok) return gagal(d.error + (d.sisa > 0 ? ' Sisa percobaan: ' + d.sisa + '.' : ''));
                sesi = d;
                if (d.gantiPin) {
                    pinLama = nilai;
                    status('lg-ok', 'PIN benar.');
                    await jeda(600);
                    return ganti('baru');
                }
            } else {
                const d = await panggilAuth({ action: 'gantiPin', token: sesi.token, pinLama, pinBaru });
                if (!d.ok) return gagal(d.error);
            }
            await masuk();
        } catch (e) {
            await gagal('Tidak bisa terhubung ke server login.');
        }
    }

    $('lgStep1').addEventListener('submit', e => {
        e.preventDefault();
        user = $('usernameInput').value.trim().toLowerCase();
        if (user) langkah(2);
    });
    $('lgBack').addEventListener('click', () => { if (!sibuk) langkah(1); });
    $('lgShow').addEventListener('change', () => { gambar(); pin.focus(); });
    pin.addEventListener('input', async () => {
        if (sibuk) return;
        pin.value = pin.value.replace(/\D/g, '').slice(0, 6);
        if (pin.value) status('', '');
        gambar();
        if (pin.value.length < 6) return;
        sibuk = true; pin.readOnly = true;
        try { await kirim(); } finally { sibuk = false; pin.readOnly = false; }
    });
})();
