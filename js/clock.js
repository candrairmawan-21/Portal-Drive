// Jam dan tanggal berjalan di header (mengikuti waktu perangkat).
(function () {
    const el = document.getElementById('headerClock');
    if (!el) return;
    function tik() {
        const d = new Date();
        el.dateTime = d.toISOString();
        el.textContent = d.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) +
            ' · ' + d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    }
    tik();
    setInterval(tik, 1000);
})();
