// Sesi login: logout otomatis setelah 60 menit tanpa aktivitas, dan cek token ke server.
(function () {
    const BATAS_DIAM = 60 * 60 * 1000;
    const masuk = () => sessionStorage.getItem('portalLoggedIn') === 'true';
    const terakhir = () => Number(sessionStorage.getItem('portalAktif')) || 0;
    const catat = () => sessionStorage.setItem('portalAktif', String(Date.now()));
    let keluarJalan = false;

    async function keluar(pesan) {
        if (keluarJalan) return;
        keluarJalan = true;
        const token = sessionStorage.getItem('portalToken');
        // Sesi lokal dihapus dulu; localStorage (catatan tugas) sengaja dibiarkan.
        sessionStorage.clear();
        if (token) panggilAuth({ action: 'logout', token }).catch(() => {});
        alert(pesan);
        window.location.href = 'index.html';
    }

    function cekDiam() {
        if (masuk() && terakhir() && Date.now() - terakhir() > BATAS_DIAM) {
            keluar('Anda otomatis logout karena 60 menit tidak ada aktivitas.');
            return true;
        }
        return false;
    }

    async function cekServer() {
        if (!masuk() || keluarJalan) return;
        const token = sessionStorage.getItem('portalToken');
        try {
            const hasil = token ? await panggilAuth({ action: 'verify', token }) : null;
            // Gangguan jaringan/server tidak mengeluarkan user; hanya sesi yang habis.
            if (!token || (hasil && !hasil.ok && /^Sesi habis/.test(hasil.error || ''))) {
                keluar('Sesi Anda sudah habis. Silakan login ulang.');
            }
        } catch (e) { /* offline: dicek lagi nanti */ }
    }

    function aktivitas() {
        if (cekDiam()) return; // jangan hidupkan lagi sesi yang sudah lewat batas
        if (Date.now() - terakhir() > 10000) catat();
    }

    ['pointerdown', 'pointermove', 'keydown', 'scroll', 'touchstart'].forEach(ev =>
        window.addEventListener(ev, aktivitas, { capture: true, passive: true }));
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden && !cekDiam()) cekServer();
    });
    setInterval(() => { if (!cekDiam()) cekServer(); }, 5 * 60 * 1000);

    if (!cekDiam()) {
        if (masuk() && !terakhir()) catat();
        cekServer();
    }
})();
