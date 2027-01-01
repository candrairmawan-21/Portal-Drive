/* ==========================================================================
   1. KONFIGURASI GLOBAL & MAPPING GID SHEETS
   ========================================================================== */
const SALES_BASE_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSKeatOjhIzr5g8A0umcfsB-ve_YwoyiF3mG9rk_DZKlg6li4v01JKrFg2FnFTk9ot7WIOfjDNXvOvN/pub?output=csv';
const WEB_APP_URL = "https://script.google.com/macros/s/AKfycbz0OP_PZzwnj5LJFfus99KyLSqwiD5PFDQK6QX9Br2FTHrEFOM8pMgEXZpsLhd26ZWz/exec";

// Disinkronkan dengan SPREADSHEET_ID pada Code.gs (Single Source of Truth)
const SPREADSHEET_ID_OFFICIAL = "1P70howhagUA_H4H0cSXUWB5MjDhCKuOirVLSmh39Z_E";

let salesData = [];
let salesChartInstance = null;
let currentSalesChartMode = 'mtd';
let currentSalesSource = 'SUBMISSION'; // 'SUBMISSION' atau 'OFFICIAL_IT_REPORT'

// State khusus Official IT Report. Tidak mengubah state Store Submission.
let officialRawData = [];
let officialDataHealth = {
    totalSourceRows: 0,
    validSourceRows: 0,
    selectedMonthRows: 0,
    invalidDateRows: 0,
    invalidStoreRows: 0,
    missingHeaders: []
};
let submissionComparisonData = [];
let officialRankingPanel = null;
let officialSlicerReference = [];
let currentTrendRequestId = 0;

// State untuk toggle "Banding Submission vs Official" pada tabel (Poin 3).
// officialComparisonData diisi dengan cara berbeda tergantung menu aktif:
//  - Saat di Official IT Report: cukup referensi `salesData` yang sedang
//    aktif (sudah official, tidak perlu fetch tambahan).
//  - Saat di Store Submission: fetch+parse terpisah dari GID Official IT
//    Report untuk bulan yang sama (lihat ensureOfficialComparisonData_),
//    di-cache per bulan supaya tidak fetch berulang tanpa perlu.
let compareModeActive = false;
let officialComparisonData = [];
let officialComparisonMonthKey = null;

// Sort state per dashboard source. The table UI is shared, but each menu
// remembers its own sort selection so switching source does not corrupt it.
const salesTableSortState = {
    SUBMISSION: { key: 'store', dir: 'asc' },
    OFFICIAL_IT: { key: 'store', dir: 'asc' }
};
let salesTableSortBound = false;


// Warna chart dibaca dari variabel CSS tema aktif (css/theme.css), bukan hex tetap.
// themeRgb_('--a-500') -> 'rgb(r,g,b)'; themeRgb_('--a-500', .5) -> 'rgba(r,g,b,.5)'.
function themeRgb_(name, alpha) {
    const v = (getComputedStyle(document.documentElement).getPropertyValue(name) || '0 0 0').trim().split(/\s+/).join(',');
    return alpha === undefined ? `rgb(${v})` : `rgba(${v},${alpha})`;
}

// GID Sheet Lengkap (Termasuk Alias untuk Official IT Report)
//
// PENTING -- ini SATU-SATUNYA tempat daftar bulan didefinisikan. Dropdown
// "Slicer Bulan" diisi otomatis dari objek ini oleh populateSalesMonthSlicer_(),
// jadi JANGAN menulis ulang daftar bulan di index.html.
//
// Menambah bulan baru = tambah SATU baris di sini. GID-nya tidak bisa ditebak
// otomatis karena Google yang menentukannya saat tab sheet baru dibuat; ambil
// dari URL sheet (bagian `#gid=...`). Selama bulan berjalan belum ditambahkan,
// dashboard akan menampilkan bulan terbaru yang tersedia dan memberi catatan
// di UI + peringatan di console -- bukan diam-diam menampilkan bulan lama.
const SHEET_GIDS = {
    'OFFICIAL_IT_REPORT': '1129267198',
    'OFFICIAL_IT': '1129267198', // Alias agar aman dari bug pemanggilan key
    'Jan27': '1245472835',
    'Dec26': '1681902748',
    'Nov26': '498715833',
    'Oct26': '1682478488', 
    'Sep26': '432381843', 
    'Aug26': '1766415704', 
    'Jul26': '1248782513', 
    'Jun26': '511605214', 
    'May26': '2012772985',
    'Apr26': '544207481', 
    'Mar26': '90936589', 
    'Feb26': '472876079',
    'Jan26': '171319040', 
    'Dec25': '236016326', 
    'Nov25': '564328385'
};

/* ==========================================================================
   2. INITIALIZATION & SOURCE SWITCHER
   ========================================================================== */
document.addEventListener('DOMContentLoaded', () => {
    populateSalesMonthSlicer_();
    setDefaultBulanSlicer_();
    displayUpdateDate();
    initSalesSlicers();
    initSalesTableSort_();
    injectSalesDashboardTableStyles_();
    initStickySalesHeader_();
    fetchSalesData();
});

// Jaga-jaga tab dibiarkan terbuka melewati pergantian bulan (mis. dibuka
// tanggal 31 Agustus, dibiarkan terbuka, dibuka lagi tanggal 1 September):
// begitu tab kembali terlihat/aktif, cek ulang apakah bulan berjalan sudah
// berbeda dari slicer saat ini -- kalau ya, pindahkan otomatis & refresh data.
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    const el = document.getElementById('slicerBulanSales');
    // Bulan yang dipilih manual tidak boleh ditarik balik ke bulan berjalan.
    if (!el || el.dataset.userPicked === 'true') return;
    const currentKey = getCurrentMonthKey_();
    if (el.value !== currentKey && [...el.options].some(o => o.value === currentKey)) {
        el.value = currentKey;
        fetchSalesData();
    }
});

/** Kunci bulan (mis. "Sep26") untuk bulan kalender yang sedang berjalan. */
function getCurrentMonthKey_() {
    return monthKeyFromDate_(new Date());
}

/** Ubah key bulan ("Sep26") jadi label Indonesia ("September 2026"). */
function monthKeyToLabel_(key) {
    const abbr = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    const labels = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
    const m = String(key).match(/^([A-Za-z]{3})(\d{2})$/);
    if (!m) return key;
    const idx = abbr.findIndex(a => a.toLowerCase() === m[1].toLowerCase());
    if (idx === -1) return key;
    return `${labels[idx]} 20${m[2]}`;
}

/** Nilai urut untuk key bulan, supaya bisa di-sort kronologis. */
function monthKeySortValue_(key) {
    const abbr = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    const m = String(key).match(/^([A-Za-z]{3})(\d{2})$/);
    if (!m) return -1;
    const idx = abbr.findIndex(a => a.toLowerCase() === m[1].toLowerCase());
    if (idx === -1) return -1;
    return (2000 + parseInt(m[2], 10)) * 12 + idx;
}

/**
 * Isi dropdown bulan dari SHEET_GIDS -- satu-satunya sumber kebenaran soal
 * bulan mana yang datanya benar-benar ada. Sebelumnya daftar bulan ditulis
 * dua kali (di HTML dan di SHEET_GIDS), jadi keduanya bisa tidak sinkron.
 * Sekarang: menambah satu entri di SHEET_GIDS = otomatis muncul di dropdown.
 */
function populateSalesMonthSlicer_() {
    const el = document.getElementById('slicerBulanSales');
    if (!el) return;

    const monthKeys = Object.keys(SHEET_GIDS)
        .filter(k => monthKeySortValue_(k) > 0)
        .sort((a, b) => monthKeySortValue_(b) - monthKeySortValue_(a)); // terbaru di atas

    if (monthKeys.length === 0) return;

    const previousValue = el.dataset.userPicked === 'true' ? el.value : null;

    el.innerHTML = '';
    monthKeys.forEach(k => {
        const opt = document.createElement('option');
        opt.value = k;
        opt.textContent = monthKeyToLabel_(k);
        el.appendChild(opt);
    });

    if (previousValue && monthKeys.includes(previousValue)) el.value = previousValue;
}

/**
 * Slicer 1 (Bulan) harus default ke bulan yang sedang berjalan saat halaman
 * dibuka, bukan bulan yang di-hardcode (mis. Agustus).
 *
 * PENTING: kalau GID untuk bulan berjalan BELUM ditambahkan ke SHEET_GIDS,
 * jangan diam-diam jatuh ke nilai default lama (dulu selalu Agustus 2026 --
 * makin lama makin menyesatkan). Sekarang jatuh ke bulan TERBARU yang
 * datanya tersedia, plus peringatan di console supaya ketahuan bahwa ada
 * GID yang perlu ditambahkan.
 */
function setDefaultBulanSlicer_() {
    const el = document.getElementById('slicerBulanSales');
    if (!el || !el.options || el.options.length === 0) return;

    const currentKey = getCurrentMonthKey_();
    const available = [...el.options].map(o => o.value);

    if (available.includes(currentKey)) {
        el.value = currentKey;
        return;
    }

    // Bulan berjalan belum punya GID -> pakai bulan terbaru yang tersedia.
    const newest = available
        .filter(k => monthKeySortValue_(k) > 0)
        .sort((a, b) => monthKeySortValue_(b) - monthKeySortValue_(a))[0];

    if (newest) {
        el.value = newest;
        console.warn(
            `[Sales] GID untuk bulan berjalan (${currentKey}) belum ada di SHEET_GIDS. ` +
            `Menampilkan bulan terbaru yang tersedia: ${newest}. ` +
            `Tambahkan '${currentKey}': '<gid sheet>' ke SHEET_GIDS di js/sales-dashboard.js.`
        );
        showMissingMonthGidNotice_(currentKey);
    }
}

/**
 * Tampilkan catatan kecil di UI kalau bulan berjalan belum punya sheet/GID,
 * supaya user tidak mengira data bulan ini hilang padahal memang belum
 * didaftarkan. Tidak menghalangi apa pun -- murni informasi.
 */
function showMissingMonthGidNotice_(missingKey) {
    const el = document.getElementById('slicerBulanSales');
    if (!el || !el.parentNode) return;
    if (document.getElementById('sales-month-gid-notice')) return;

    const note = document.createElement('p');
    note.id = 'sales-month-gid-notice';
    note.className = 'mt-1 text-[10px] font-bold text-amber-600';
    note.textContent = `Data ${monthKeyToLabel_(missingKey)} belum tersedia — menampilkan bulan terbaru yang ada.`;
    el.parentNode.appendChild(note);
}

function displayUpdateDate() {
    const dateEl = document.getElementById('update-date');
    if (!dateEl) return;
    const d = new Date();
    if (!isOfficialSource_()) {
        // Store Submission: "Update Terakhir" selalu H-1 dari hari ini
        // (data submission ditutup/dikonsolidasi untuk hari sebelumnya).
        d.setDate(d.getDate() - 1);
    }
    const formatted = d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
    dateEl.innerText = "Update Terakhir: " + formatted;
}

/**
 * Fungsi Ganti Sumber Data (Store Submission vs Official IT Report)
 */
window.switchSalesSource = function(sourceType) {
    currentSalesSource = sourceType;

    const btnSub = document.getElementById('btn-src-submission');
    const btnOff = document.getElementById('btn-src-official');
    const slicerBulan = document.getElementById('slicerBulanSales');

    if (isOfficialSource_()) {
        if (btnOff) btnOff.className = "px-4 py-2 rounded-xl text-xs font-black bg-white text-slate-800 shadow-sm transition-all";
        if (btnSub) btnSub.className = "px-4 py-2 rounded-xl text-xs font-bold text-slate-500 hover:text-slate-800 transition-all";
        if (slicerBulan) slicerBulan.disabled = false;
        setOfficialRankingVisibility_(true);
    } else {
        if (btnSub) btnSub.className = "px-4 py-2 rounded-xl text-xs font-black bg-white text-slate-800 shadow-sm transition-all";
        if (btnOff) btnOff.className = "px-4 py-2 rounded-xl text-xs font-bold text-slate-500 hover:text-slate-800 transition-all";
        if (slicerBulan) slicerBulan.disabled = false;
        setOfficialRankingVisibility_(false);
    }

    resetSpecificSlicer_();
    displayUpdateDate();
    const stickyClone = document.getElementById('sales-table-sticky-clone');
    if (stickyClone) stickyClone.style.display = 'none';
    if (salesChartInstance) { try { salesChartInstance.destroy(); } catch(e) {} salesChartInstance=null; }
    fetchSalesData();
};

function initSalesSlicers() {
    const slicerBulan = document.getElementById('slicerBulanSales');
    const slicerKategori = document.getElementById('slicerKategoriSales');
    const slicerSpesifik = document.getElementById('slicerSpesifikSales');

    if (!slicerKategori || !slicerSpesifik) return;

    slicerKategori.addEventListener('change', () => {
        populateSpecificSlicer_();
        applySalesFilters();
    });

    slicerSpesifik.addEventListener('change', applySalesFilters);

    if (slicerBulan) {
        slicerBulan.addEventListener('change', async () => {
            // Tandai pilihan manual supaya populateSalesMonthSlicer_() tidak
            // menariknya balik ke bulan berjalan saat dropdown diisi ulang.
            slicerBulan.dataset.userPicked = 'true';
            await fetchSalesData();
            if (!isOfficialSource_() && typeof fetchAndRenderUptSalesTable === "function") {
                fetchAndRenderUptSalesTable();
            }
        });
    }

    if (isOfficialSource_()) setOfficialRankingVisibility_(true);
    else setOfficialRankingVisibility_(false);
}

function isOfficialSource_() {
    return currentSalesSource === 'OFFICIAL_IT' || currentSalesSource === 'OFFICIAL_IT_REPORT';
}

function resetSpecificSlicer_() {
    const el = document.getElementById('slicerSpesifikSales');
    if (!el) return;
    el.innerHTML = '<option value="all">-- Semua --</option>';
    el.value = 'all';
    el.disabled = true;
    el.classList.add('bg-slate-100', 'cursor-not-allowed');
}

function normalizeStoreKey_(value) {
    return String(value ?? '').trim().toUpperCase().replace(/\s+/g, '');
}

/* Nama lengkap toko dari Data Store Solo > Store Information Active.
   Key menerima Store Name (kode singkat) maupun Store Code. */
const FULL_STORE_NAME_BY_KEY_ = {
    XGSS: 'FS Ruko Grogol Sukoharjo Solo', JC2017: 'FS Ruko Grogol Sukoharjo Solo',
    XWDR: 'FS Ruko Honggowongso Sriwedari Laweyan Surakarta', JC3001: 'FS Ruko Honggowongso Sriwedari Laweyan Surakarta',
    XJLB: 'FS Ruko Triyagan Mojolaban Sukoharjo', JC6003: 'FS Ruko Triyagan Mojolaban Sukoharjo',
    XLWU: 'FS Ruko Lawu Karanganyar', JC5005: 'FS Ruko Lawu Karanganyar',
    XSRA: 'FS Ruko Kalijambe Sragen', JC4006: 'FS Ruko Kalijambe Sragen',
    XRES: 'FS Ruko Urip Sumoharjo Jebres Surakarta', JC1020: 'FS Ruko Urip Sumoharjo Jebres Surakarta',
    EPPKA: 'Palur Plaza', JC2008: 'Palur Plaza',
    XSRS: 'FS Ruko Sragen Surakarta', JC2018: 'FS Ruko Sragen Surakarta',
    XSRG: 'FS Ruko Puro Karangmalang Sragen', JC8005: 'FS Ruko Puro Karangmalang Sragen',
    XPKL: 'FS Ruko Pemuda 3A Klaten', JC2016: 'FS Ruko Pemuda 3A Klaten',
    XKLA: 'FS Ruko Raya Selatan Gadungan Wedi Klaten', JC1027: 'FS Ruko Raya Selatan Gadungan Wedi Klaten',
    XPRC: 'FS Ruko Pracimantoro Wonogiri', JC1029: 'FS Ruko Pracimantoro Wonogiri',
    XLYO: 'FS Ruko Agus Salim Tegalmulyo Wonosari Gunung Kidul', JY1004: 'FS Ruko Agus Salim Tegalmulyo Wonosari Gunung Kidul',
    XBDS: 'FS Ruko Toriyo Bendosari Sukoharjo', JC8001: 'FS Ruko Toriyo Bendosari Sukoharjo',
    XWGN: 'FS Ruko Wonogiri', JC2021: 'FS Ruko Wonogiri',
    XKLN: 'FS Ruko Belangwetan Klaten Utara', JC8004: 'FS Ruko Belangwetan Klaten Utara',
    XDLU: 'FS Ruko Gatak Delanggu Klaten', JC8006: 'FS Ruko Gatak Delanggu Klaten',
    SLGD: 'Solo Grand Mall', JC2001: 'Solo Grand Mall',
    XRMO: 'FS Ruko Adi Sumarmo Banyuanyar Banjarsari Surakarta', JC3003: 'FS Ruko Adi Sumarmo Banyuanyar Banjarsari Surakarta',
    XCLM: 'FS Ruko Blulukan Colomadu Karanganyar', JC1030: 'FS Ruko Blulukan Colomadu Karanganyar',
    XKTR: 'FS Ruko Sudirman Kartasura', JC1005: 'FS Ruko Sudirman Kartasura',
    SLSQ: 'Solo Square', JC2002: 'Solo Square',
    XKTS: 'FS Ruko Makamhaji Kartosuro Sukoharjo', JC5003: 'FS Ruko Makamhaji Kartosuro Sukoharjo',
    XOYO: 'FS Ruko Raya Boyolali', JC1012: 'FS Ruko Raya Boyolali',
    XPMH: 'FS Ruko Pandanaran Pomah Mojosongo Boyolali', JC5002: 'FS Ruko Pandanaran Pomah Mojosongo Boyolali'
};
function getFullStoreName_(item) {
    const keys = [item?.store, item?.storeCode]
        .map(normalizeStoreKey_)
        .filter(Boolean);
    for (const key of keys) {
        if (FULL_STORE_NAME_BY_KEY_[key]) return FULL_STORE_NAME_BY_KEY_[key];
    }
    return String(item?.storeCode || item?.store || '-').trim() || '-';
}

function getSlicerReferenceData_() {
    // Slicer spesifik toko cukup mengandalkan NAMA TOKO -- Store Code
    // dihilangkan dari identitas slicer karena parsingnya rawan meleset
    // (mis. Nama BM ikut terbaca sebagai Store Code kalau header sheet
    // berubah/tidak terbaca), yang sebelumnya membuat slicer Store
    // Submission tidak berfungsi.
    const source = officialSlicerReference.length ? officialSlicerReference : salesData;
    const map = new Map();
    source.forEach(item => {
        const name = String(item.store || '').trim();
        if (!name) return;
        const key = normalizeStoreKey_(name);
        const existing = map.get(key) || { store: name, bm: '-', abm: '-' };
        existing.store = name;
        if (item.bm && item.bm !== '-') existing.bm = String(item.bm).trim();
        if (item.abm && item.abm !== '-') existing.abm = String(item.abm).trim();
        map.set(key, existing);
    });
    return [...map.values()];
}
function populateSpecificSlicer_() {
    const kategori = document.getElementById('slicerKategoriSales');
    const spesifik = document.getElementById('slicerSpesifikSales');
    if (!kategori || !spesifik) return;

    const type = kategori.value || 'all';
    const previous = spesifik.value || 'all';
    spesifik.innerHTML = '<option value="all">-- Semua --</option>';

    if (type === 'all') {
        spesifik.value = 'all';
        spesifik.disabled = true;
        spesifik.classList.add('bg-slate-100', 'cursor-not-allowed');
        return;
    }

    const values = new Map();
    getSlicerReferenceData_().forEach(item => {
        let value = '', label = '';
        if (type === 'store') {
            // Cukup Nama Toko -- Store Code dihilangkan dari tampilan slicer.
            value = normalizeStoreKey_(item.store);
            label = String(item.store || '').trim();
        } else if (type === 'bm') {
            value = String(item.bm || '').trim(); label = value;
        } else if (type === 'abm') {
            value = String(item.abm || '').trim(); label = value;
        }
        if (!value || value === '-' || !label || label === '-') return;
        const key = value.toLowerCase();
        if (!values.has(key)) values.set(key, { value, label });
    });

    [...values.values()].sort((a,b) => a.label.localeCompare(b.label, 'id')).forEach(item => {
        const option = document.createElement('option');
        option.value = item.value;
        option.textContent = item.label;
        spesifik.appendChild(option);
    });

    spesifik.disabled = values.size === 0;
    spesifik.classList.toggle('bg-slate-100', values.size === 0);
    spesifik.classList.toggle('cursor-not-allowed', values.size === 0);
    if ([...spesifik.options].some(o => o.value.toLowerCase() === previous.toLowerCase())) spesifik.value = previous;
    else spesifik.value = 'all';
}



/* ==========================================================================
   3. DATA FETCHING & SMART PARSER CSV
   ========================================================================== */
async function ensureOfficialSlicerReference_() {
    if (officialSlicerReference.length) return;
    const gid = SHEET_GIDS['OFFICIAL_IT_REPORT'] || '1129267198';
    try {
        const res = await fetch(`${SALES_BASE_URL}&gid=${gid}&t=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) return;
        const text = await res.text();
        const rows = parseCSVRecords_(text);
        if (rows.length < 2) return;
        const headers = rows[0];
        const fallback = { storeCode: 0, storeName: 1, bm: 14, abm: 15 };
        const ref = [];
        for (let r = 1; r < rows.length; r++) {
            const row = rows[r];
            if (!row.some(v => String(v || '').trim() !== '')) continue;
            const code = normalizeStoreKey_(getOfficialField_(row, headers, OFFICIAL_HEADERS.storeCode, fallback.storeCode));
            const store = String(getOfficialField_(row, headers, OFFICIAL_HEADERS.storeName, fallback.storeName) || '').trim();
            if (!code && !store) continue;
            ref.push({
                storeCode: code || store.toUpperCase(),
                store: store || code,
                bm: String(getOfficialField_(row, headers, OFFICIAL_HEADERS.bm, fallback.bm) || '').trim() || '-',
                abm: String(getOfficialField_(row, headers, OFFICIAL_HEADERS.abm, fallback.abm) || '').trim() || '-'
            });
        }
        officialSlicerReference = ref;
    } catch (e) {
        console.warn('Official IT slicer reference gagal dimuat:', e);
    }
}

/**
 * Ambil GID untuk sebuah key bulan. Kalau bulan itu belum terdaftar di
 * SHEET_GIDS, jatuh ke bulan TERBARU yang tersedia -- bukan ke GID Agustus
 * 2026 yang dulu di-hardcode sebagai fallback (nilai itu akan makin salah
 * seiring waktu berjalan).
 */
function resolveMonthGid_(monthKey) {
    if (SHEET_GIDS[monthKey]) return SHEET_GIDS[monthKey];

    const newest = Object.keys(SHEET_GIDS)
        .filter(k => monthKeySortValue_(k) > 0)
        .sort((a, b) => monthKeySortValue_(b) - monthKeySortValue_(a))[0];

    if (newest) {
        console.warn(`[Sales] GID untuk ${monthKey} tidak ada; memakai bulan terbaru: ${newest}.`);
        return SHEET_GIDS[newest];
    }
    return SHEET_GIDS['OFFICIAL_IT_REPORT'] || '1129267198';
}

async function fetchSalesData() {
    const loader = document.getElementById('sales-loading');
    if (loader) loader.classList.remove('hidden');

    try {
        const selectedKey = document.getElementById('slicerBulanSales')?.value || getCurrentMonthKey_();
        const gid = isOfficialSource_()
            ? (SHEET_GIDS['OFFICIAL_IT_REPORT'] || '1129267198')
            : resolveMonthGid_(selectedKey);
        const finalUrl = `${SALES_BASE_URL}&gid=${gid}&t=${Date.now()}`;

        const response = await fetch(finalUrl, { cache: 'no-store' });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const csvText = await response.text();
        if (!csvText.trim()) throw new Error('CSV source kosong.');

        if (isOfficialSource_()) {
            salesData = parseOfficialITCSV_(csvText);
            officialSlicerReference = salesData.map(x => ({storeCode:x.storeCode, store:x.store, bm:x.bm, abm:x.abm}));
            await fetchSubmissionComparisonData_(selectedKey);
            applyOfficialComparisonFallbacks_();
        } else {
            salesData = parseSalesCSV(csvText, 'SUBMISSION');
            submissionComparisonData = [...salesData];
            await ensureOfficialSlicerReference_();
        }

        populateSpecificSlicer_();
        if (compareModeActive) await ensureOfficialComparisonData_(selectedKey);
        applySalesFilters();
    } catch (error) {
        console.error('Error fetching data:', error);
        salesData = [];
        officialRawData = [];
        if (isOfficialSource_()) {
            officialDataHealth = { totalSourceRows: 0, validSourceRows: 0, selectedMonthRows: 0, invalidDateRows: 0, invalidStoreRows: 0, missingHeaders: [] };
        }
        renderSalesLoadError_(error.message || 'Gagal mengambil data.');
        applySalesFilters();
    } finally {
        if (loader) loader.classList.add('hidden');
    }
}


/**
 * Loads Store Submission for the selected month WITHOUT replacing the active
 * Official IT dataset. This comparison dataset is the source of:
 *   - MTD Target
 *   - Total Sales LY
 *   - Projection SSSG
 * for Official IT KPI calculations.
 */
async function fetchSubmissionComparisonData_(selectedKey) {
    const gid = SHEET_GIDS[selectedKey];
    if (!gid) throw new Error(`GID Store Submission untuk ${selectedKey} tidak ditemukan.`);

    const url = `${SALES_BASE_URL}&gid=${gid}&t=${Date.now()}`;
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) throw new Error(`Gagal mengambil Store Submission (${selectedKey}): HTTP ${response.status}`);

    const csvText = await response.text();
    if (!csvText.trim()) throw new Error(`Store Submission ${selectedKey} kosong.`);

    const parsed = parseSalesCSV(csvText, 'SUBMISSION');
    if (!parsed.length) throw new Error(`Store Submission ${selectedKey} tidak memiliki data yang dapat dibaca.`);

    submissionComparisonData = parsed;
    return parsed;
}


function findHeaderIndexSubmission_(headers, aliases) {
    const normalized = headers.map(h => normalizeHeader_(h));
    for (const alias of aliases) {
        const idx = normalized.indexOf(normalizeHeader_(alias));
        if (idx !== -1) return idx;
    }
    return -1;
}

function parseSalesCSV(text, sourceMode) {
    if (sourceMode === 'OFFICIAL_IT' || sourceMode === 'OFFICIAL_IT_REPORT') return parseOfficialITCSV_(text);

    const records = parseCSVRecords_(text);
    if (records.length < 2) return [];

    // Submission exports have historically had two metadata rows before headers.
    // Detect the header row instead of assuming row index 2.
    let headerRowIdx = records.findIndex(r => {
        const h = r.map(normalizeHeader_);
        return h.some(x => x === 'store name' || x === 'store_name' || x === 'nama toko')
            && h.some(x => x === 'mtd sales' || x === 'net sales' || x === 'sales');
    });
    if (headerRowIdx < 0) headerRowIdx = records.length > 2 ? 2 : 0;

    const headers = records[headerRowIdx];
    const idx = {
        storeCode: findHeaderIndexSubmission_(headers, ['store code','store_code','kode toko']),
        store: findHeaderIndexSubmission_(headers, ['store name','store_name','store','nama toko']),
        bm: findHeaderIndexSubmission_(headers, ['nama bm','bm','branch manager','branch_manager']),
        abm: findHeaderIndexSubmission_(headers, ['nama abm','abm','asst branch manager','assistant branch manager']),
        mtdSales: findHeaderIndexSubmission_(headers, ['net sales','net_sales','mtd sales','sales mtd']),
        mtdTarget: findHeaderIndexSubmission_(headers, ['target sales','target_sales','mtd target','sales target','target']),
        bestEstimate: findHeaderIndexSubmission_(headers, ['best estimate','best_estimate','estimate']),
        achievement: findHeaderIndexSubmission_(headers, ['achievement','ach percent','% ach','ach','achievement %']),
        salesLY: findHeaderIndexSubmission_(headers, ['sales ly','ly sales','ly']),
        sssg: findHeaderIndexSubmission_(headers, ['sssg','ach sssg']),
        projSssg: findHeaderIndexSubmission_(headers, ['projection sssg','proj sssg','projection']),
        qtySold: findHeaderIndexSubmission_(headers, ['qty sold','qty_sold','qty','quantity','quantity sold']),
        trxCount: findHeaderIndexSubmission_(headers, ['trx count','trx_count','trx','transaction count','transactions'])
    };
    const fallback = {storeCode:0, store:1, bm:2, abm:3, mtdSales:4, mtdTarget:5, qtySold:11, trxCount:12, bestEstimate:16, achievement:17, salesLY:18, sssg:20, projSssg:21};
    const getRaw = (key, row) => { const i=idx[key] >= 0 ? idx[key] : fallback[key]; return i !== undefined ? (row[i] ?? '') : ''; };
    const getStr = (key,row) => String(getRaw(key,row)).trim();
    const getNum = (key,row) => parseOfficialNumber_(getRaw(key,row));
    const result=[];

    for (let i=headerRowIdx+1;i<records.length;i++) {
        const row=records[i]; if(!row.some(v=>String(v||'').trim()!=='')) continue;
        const storeName=getStr('store',row); if(!storeName || storeName==='-') continue;
        const bmVal=getStr('bm',row)||'-', abmVal=getStr('abm',row)||'-';
        let storeCode=normalizeStoreKey_(getStr('storeCode',row));
        // Poin 1 (pertahanan lini kedua): kalau nilai yang terbaca sebagai
        // Store Code TERNYATA identik dengan Nama BM/ABM di baris yang sama,
        // itu tanda kolom tertukar (header tidak terbaca dgn benar) -- jangan
        // dipakai. Dikosongkan (bukan diisi '-') supaya fallback ke Nama Toko
        // di getSlicerReferenceData_/applySalesFilters/sortir tetap benar.
        if (storeCode && (storeCode===normalizeStoreKey_(bmVal) || storeCode===normalizeStoreKey_(abmVal))) storeCode='';
        const sales=getNum('mtdSales',row), target=getNum('mtdTarget',row);
        let ach=getNum('achievement',row); if(ach===0 && target>0) ach=sales/target*100;
        const qty=getNum('qtySold',row), trx=getNum('trxCount',row);
        const salesLY=getNum('salesLY',row);
        // Poin 3: kalau Sales LY = 0 (toko baru / tidak ada histori tahun
        // lalu), Ach SSSG & Proj SSSG dipaksa 0 -- persentase pertumbuhan
        // tidak bermakna tanpa basis pembanding.
        const sssg = salesLY>0 ? getNum('sssg',row) : 0;
        const projSssg = salesLY>0 ? getNum('projSssg',row) : 0;
        result.push({
            storeCode, store:storeName, bm:bmVal, abm:abmVal,
            mtdSales:sales, mtdTarget:target,
            // Poin 5: Best Estimate (proyeksi total sales akhir bulan) perlu
            // berupa angka -- dipakai untuk hitung %PROJ SSSG level ringkasan.
            bestEstimate:getNum('bestEstimate',row),
            achPercent:ach, salesLY, sssg, projSssg,
            qtySold:qty, trxCount:trx, atv:trx?sales/trx:0, upt:trx?qty/trx:0
        });
    }
    return result;
}



function parseCSVLine(textLine) {
    const row = [];
    let inQuotes = false;
    let current = '';
    for (let i = 0; i < String(textLine).length; i++) {
        const ch = textLine[i];
        const next = textLine[i + 1];
        if (ch === '"' && inQuotes && next === '"') {
            current += '"';
            i++;
        } else if (ch === '"') {
            inQuotes = !inQuotes;
        } else if (ch === ',' && !inQuotes) {
            row.push(current.trim());
            current = '';
        } else {
            current += ch;
        }
    }
    row.push(current.trim());
    return row.map(v => v.replace(/^"|"$/g, '').trim());
}


/* ==========================================================================
   4. SYSTEM FILTERING SALES
   ========================================================================== */
function applySalesFilters() {
    const kategori = document.getElementById('slicerKategoriSales')?.value || 'all';
    const spesifik = document.getElementById('slicerSpesifikSales')?.value || 'all';
    let filteredSales = [...salesData];

    if (kategori !== 'all' && spesifik !== 'all') {
        const selected = String(spesifik).trim();
        const selectedLower = selected.toLowerCase();
        const selectedNorm = normalizeStoreKey_(selected).toLowerCase();
        filteredSales = salesData.filter(item => {
            if (kategori === 'store') {
                const nameNorm = normalizeStoreKey_(item.store || '').toLowerCase();
                return nameNorm === selectedNorm;
            }
            if (kategori === 'bm') return String(item.bm || '').trim().toLowerCase() === selectedLower;
            if (kategori === 'abm') return String(item.abm || '').trim().toLowerCase() === selectedLower;
            return true;
        });
    }

    if (isOfficialSource_()) {
        setOfficialRankingVisibility_(true);
        renderOfficialDashboard_(filteredSales);
    } else {
        setOfficialRankingVisibility_(true);
        renderSubmissionRankingCards_(filteredSales);
        renderSalesSummaryFiltered(filteredSales);
        renderSalesTableFiltered(filteredSales);
        if (currentSalesChartMode === 'mtd') renderSalesChartFiltered(filteredSales);
        else fetchAndRenderTrendChart(kategori, spesifik);
    }
}


window.setSalesChartMode = function(mode) {
    currentSalesChartMode = mode;
    const btnMtd = document.getElementById('btnModeMtd');
    const btnTrend = document.getElementById('btnModeTrend');
    
    if (mode === 'mtd') {
        if (btnMtd) btnMtd.className = "px-5 py-2 rounded-lg text-sm font-extrabold bg-white text-slate-800 shadow-sm transition-all";
        if (btnTrend) btnTrend.className = "px-5 py-2 rounded-lg text-sm font-bold text-slate-500 hover:text-slate-800 transition-all";
    } else {
        if (btnTrend) btnTrend.className = "px-5 py-2 rounded-lg text-sm font-extrabold bg-white text-slate-800 shadow-sm transition-all";
        if (btnMtd) btnMtd.className = "px-5 py-2 rounded-lg text-sm font-bold text-slate-500 hover:text-slate-800 transition-all";
    }
    applySalesFilters();
};


/* ============================================================================
   OFFICIAL IT REPORT - DATA MODEL, COMPARISON, RANKING & VISUALIZATION
   ============================================================================ */
const OFFICIAL_HEADERS = {
    storeCode: ['store code','store_code','kode toko'],
    storeName: ['store name','store_name','store','nama toko'],
    date: ['date','tanggal','business date','transaction date'],
    netSales: ['net sales','net_sales','sales','mtd sales','mtd net sales'],
    target: ['mtd target','target sales','target_sales','sales target','target'],
    achievement: ['achievement','ach percent','% ach','ach','achievement %'],
    qtySold: ['qty sold','qty_sold','qty','quantity','quantity sold'],
    trxCount: ['trx count','trx_count','trx','transaction count','transactions'],
    bm: ['bm','branch manager','nama bm','branch_manager'],
    abm: ['abm','assistant branch manager','asst branch manager','nama abm','assistant_bm']
};

function normalizeHeader_(value) {
    return String(value ?? '').replace(/^\uFEFF/,'').trim().toLowerCase().replace(/\s+/g,' ');
}
function normalizeHeaders_(headers) { return headers.map(normalizeHeader_); }
function headerIndex_(headers, aliases) {
    const normalized = normalizeHeaders_(headers);
    for (const alias of aliases) {
        const idx = normalized.indexOf(normalizeHeader_(alias));
        if (idx !== -1) return idx;
    }
    return -1;
}
function parseOfficialNumber_(value) {
    if (value === null || value === undefined || String(value).trim() === '') return 0;
    let s = String(value).trim().replace(/[^0-9,.-]/g,'');
    if (!s) return 0;
    if (s.includes(',') && s.includes('.')) {
        if (s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g,'').replace(',','.');
        else s = s.replace(/,/g,'');
    } else if (s.includes(',')) {
        const p=s.split(','); s=(p.length>2 || p[p.length-1].length===3) ? s.replace(/,/g,'') : s.replace(',','.');
    } else if (s.includes('.')) {
        const p=s.split('.'); if (p.length>2 || p[p.length-1].length===3) s=s.replace(/\./g,'');
    }
    const n=Number(s); return Number.isFinite(n)?n:0;
}
function parseOfficialDate_(value) {
    const raw=String(value??'').trim(); if(!raw)return null;
    let m=raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if(m){const d=new Date(+m[1],+m[2]-1,+m[3]);return d.getFullYear()===+m[1]&&d.getMonth()===+m[2]-1&&d.getDate()===+m[3]?d:null;}
    m=raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if(m){const d=new Date(+m[3],+m[2]-1,+m[1]);return d.getFullYear()===+m[3]&&d.getMonth()===+m[2]-1&&d.getDate()===+m[1]?d:null;}
    const d=new Date(raw); return Number.isNaN(d.getTime())?null:new Date(d.getFullYear(),d.getMonth(),d.getDate());
}
function selectedMonthInfo_() {
    const key=document.getElementById('slicerBulanSales')?.value||getCurrentMonthKey_();
    const months={Jan:0,Feb:1,Mar:2,Apr:3,May:4,Jun:5,Jul:6,Aug:7,Sep:8,Oct:9,Nov:10,Dec:11};
    return {key,month:months[key.substring(0,3)],year:2000+parseInt(key.substring(3),10)};
}
function getOfficialField_(row, headers, aliases, fallbackIndex) {
    const idx=headerIndex_(headers,aliases);
    if(idx!==-1 && row[idx]!==undefined) return row[idx];
    return fallbackIndex!==undefined ? (row[fallbackIndex]??'') : '';
}
function parseCSVRecords_(text) {
    const records=[]; let current=''; let inQuotes=false;
    const str=String(text||'');
    for(let i=0;i<str.length;i++){
        const ch=str[i], next=str[i+1];
        if(ch==='"' && inQuotes && next==='"'){current+='""';i++;}
        else if(ch==='"'){inQuotes=!inQuotes;current+=ch;}
        else if((ch==='\n'||ch==='\r')&&!inQuotes){if(ch==='\r'&&next==='\n')i++;if(current.trim())records.push(parseCSVLine(current));current='';}
        else current+=ch;
    }
    if(current.trim())records.push(parseCSVLine(current));
    return records;
}
function parseOfficialITCSV_(text, opts) {
    // trackGlobalState=false dipakai saat fungsi ini dipanggil HANYA untuk
    // mengambil data pembanding (mode banding di Store Submission) -- supaya
    // tidak menimpa officialRawData/officialDataHealth milik tampilan
    // Official IT Report yang sedang aktif (kalau ada).
    const trackGlobalState = !opts || opts.trackGlobalState !== false;
    const rows=parseCSVRecords_(text); if(rows.length<2)return [];
    const headers=rows[0]; const sel=selectedMonthInfo_();
    const fallback={storeCode:0,storeName:1,date:2,netSales:4,target:5,achievement:17,qtySold:11,trxCount:12,bm:14,abm:15};
    const idx={
        storeCode:headerIndex_(headers,OFFICIAL_HEADERS.storeCode),storeName:headerIndex_(headers,OFFICIAL_HEADERS.storeName),date:headerIndex_(headers,OFFICIAL_HEADERS.date),
        netSales:headerIndex_(headers,OFFICIAL_HEADERS.netSales),target:headerIndex_(headers,OFFICIAL_HEADERS.target),achievement:headerIndex_(headers,OFFICIAL_HEADERS.achievement),
        qtySold:headerIndex_(headers,OFFICIAL_HEADERS.qtySold),trxCount:headerIndex_(headers,OFFICIAL_HEADERS.trxCount),bm:headerIndex_(headers,OFFICIAL_HEADERS.bm),abm:headerIndex_(headers,OFFICIAL_HEADERS.abm)
    };
    const missing=[]; ['storeCode','storeName','date','netSales','qtySold','trxCount','bm','abm'].forEach(k=>{if(idx[k]===-1&&fallback[k]===undefined)missing.push(k);});
    const health={totalSourceRows:0,validSourceRows:0,selectedMonthRows:0,invalidDateRows:0,invalidStoreRows:0,missingHeaders:missing};
    if (trackGlobalState) officialDataHealth = health; // referensi objek yang sama -> mutasi health.x++ di bawah otomatis ikut ter-refleksi
    if(missing.length){ if (trackGlobalState) officialRawData=[]; return []; }

    const map=new Map();
    const rawDataLocal=[];
    if (trackGlobalState) officialRawData = rawDataLocal; // referensi objek yang sama -> push di bawah otomatis ikut ter-refleksi
    for(let r=1;r<rows.length;r++){
        const row=rows[r]; if(!row.some(v=>String(v||'').trim()!==''))continue; health.totalSourceRows++;
        const date=parseOfficialDate_(getOfficialField_(row,headers,OFFICIAL_HEADERS.date,fallback.date));
        if(!date){health.invalidDateRows++;continue;}
        let code=normalizeStoreKey_(getOfficialField_(row,headers,OFFICIAL_HEADERS.storeCode,fallback.storeCode));
        const store=String(getOfficialField_(row,headers,OFFICIAL_HEADERS.storeName,fallback.storeName)||'').trim().replace(/\s+/g,' ');
        const bm=String(getOfficialField_(row,headers,OFFICIAL_HEADERS.bm,fallback.bm)||'').trim()||'-';
        const abm=String(getOfficialField_(row,headers,OFFICIAL_HEADERS.abm,fallback.abm)||'').trim()||'-';
        // Poin 1 (pertahanan lini kedua): sama seperti Store Submission --
        // kalau Store Code yang terbaca identik dengan Nama BM/ABM, kosongkan.
        if (code && (code===normalizeStoreKey_(bm) || code===normalizeStoreKey_(abm))) code='';
        if(!code&&!store){health.invalidStoreRows++;continue;}
        const sales=parseOfficialNumber_(getOfficialField_(row,headers,OFFICIAL_HEADERS.netSales,fallback.netSales));
        const rawTarget=parseOfficialNumber_(getOfficialField_(row,headers,OFFICIAL_HEADERS.target,fallback.target));
        const reportedAch=parseOfficialNumber_(getOfficialField_(row,headers,OFFICIAL_HEADERS.achievement,fallback.achievement));
        const qty=parseOfficialNumber_(getOfficialField_(row,headers,OFFICIAL_HEADERS.qtySold,fallback.qtySold));
        const trx=parseOfficialNumber_(getOfficialField_(row,headers,OFFICIAL_HEADERS.trxCount,fallback.trxCount));
        health.validSourceRows++;
        const raw={storeCode:code||store.toUpperCase(),store:store||code,date,netSales:sales,rawTarget,reportedAch,qtySold:qty,trxCount:trx,bm,abm};
        rawDataLocal.push(raw);
        if(date.getMonth()!==sel.month||date.getFullYear()!==sel.year)continue;
        health.selectedMonthRows++;
        const key=code||store.toUpperCase();
        if(!map.has(key))map.set(key,{storeCode:code||store.toUpperCase(),store:store||code,bm:'-',abm:'-',mtdSales:0,mtdTarget:0,qtySold:0,trxCount:0,latestDate:null,latestReportedAch:0});
        const item=map.get(key); if(store)item.store=store; if(bm!=='-')item.bm=bm;if(abm!=='-')item.abm=abm;
        item.mtdSales+=sales; item.qtySold+=qty; item.trxCount+=trx;
        // Official IT target/achievement fields are retained only as raw audit data.
        // They are intentionally not used for dashboard target/achievement.
    }
    return [...map.values()].map(item=>{
        // Official IT supplies MTD Sales. Target comes from Store Submission.
        // The target and achievement columns in Official IT are audit-only.
        item.mtdTarget=0;
        item.achPercent=0;
        item.atv=item.trxCount?item.mtdSales/item.trxCount:0;
        item.upt=item.trxCount?item.qtySold/item.trxCount:0;
        delete item.latestDate; delete item.latestReportedAch;
        return item;
    });
}
function findSubmissionForOfficial_(item) {
    const code=normalizeStoreKey_(item.storeCode), name=String(item.store||'').trim().toLowerCase();
    return submissionComparisonData.find(s=>{
        const sc=normalizeStoreKey_(s.storeCode), sn=String(s.store||'').trim().toLowerCase();
        return (code&&sc&&code===sc)||(name&&sn&&name===sn);
    })||null;
}

/**
 * Simetris dengan findSubmissionForOfficial_, tapi mencari ke arah
 * sebaliknya: dari sebuah baris Store Submission, cari padanannya di data
 * Official IT Report (officialComparisonData). Dipakai oleh mode banding
 * (Poin 3) saat menu aktif adalah Store Submission.
 */
function findOfficialCounterpart_(item) {
    const code=normalizeStoreKey_(item.storeCode), name=String(item.store||'').trim().toLowerCase();
    return officialComparisonData.find(o=>{
        const oc=normalizeStoreKey_(o.storeCode), on=String(o.store||'').trim().toLowerCase();
        return (code&&oc&&code===oc)||(name&&on&&name===on);
    })||null;
}

/**
 * Pastikan officialComparisonData berisi data Official IT Report untuk
 * bulan `selectedKey` yang SAMA dengan yang sedang tampil, terlepas dari
 * menu mana yang sedang aktif. Di-cache per bulan supaya tidak fetch ulang
 * tanpa perlu (mis. toggle mode banding dimatikan-nyalakan berkali-kali).
 */
async function ensureOfficialComparisonData_(selectedKey) {
    if (isOfficialSource_()) {
        // Data yang sedang aktif SUDAH official -- tidak perlu fetch lagi.
        officialComparisonData = salesData;
        officialComparisonMonthKey = selectedKey;
        return;
    }
    if (officialComparisonMonthKey === selectedKey && officialComparisonData.length) return;
    try {
        const gid = SHEET_GIDS['OFFICIAL_IT_REPORT'] || '1129267198';
        const res = await fetch(`${SALES_BASE_URL}&gid=${gid}&t=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const text = await res.text();
        officialComparisonData = parseOfficialITCSV_(text, { trackGlobalState: false });
        officialComparisonMonthKey = selectedKey;
    } catch (e) {
        console.warn('Gagal memuat data pembanding Official IT Report:', e);
        officialComparisonData = [];
    }
}

/**
 * Ambil pasangan nilai MTD Sales (Submission & Official) untuk satu baris
 * tabel, terlepas dari menu mana yang sedang aktif. Nilai null berarti
 * padanannya tidak ditemukan di sumber lain (mis. toko baru yang belum
 * pernah submit, atau belum pernah muncul di Official IT Report bulan ini).
 */
function getMtdSalesComparisonPair_(item) {
    if (isOfficialSource_()) {
        const sub = findSubmissionForOfficial_(item);
        return { submission: sub ? (Number(sub.mtdSales) || 0) : null, official: Number(item.mtdSales) || 0 };
    }
    const off = findOfficialCounterpart_(item);
    return { submission: Number(item.mtdSales) || 0, official: off ? (Number(off.mtdSales) || 0) : null };
}

/** Tombol toggle "Banding Submission vs Official" di atas tabel (Poin 3). */
window.toggleCompareMode = async function () {
    compareModeActive = !compareModeActive;

    const track = document.getElementById('compareModeSwitchTrack');
    const thumb = document.getElementById('compareModeSwitchThumb');
    const btn = document.getElementById('btnCompareMode');
    if (track) track.classList.toggle('bg-cyan-500', compareModeActive);
    if (track) track.classList.toggle('bg-slate-300', !compareModeActive);
    if (thumb) thumb.classList.toggle('translate-x-4', compareModeActive);
    if (thumb) thumb.classList.toggle('translate-x-1', !compareModeActive);
    if (btn) btn.classList.toggle('border-cyan-200', compareModeActive);
    if (btn) btn.classList.toggle('bg-cyan-50', compareModeActive);
    if (btn) btn.classList.toggle('text-cyan-700', compareModeActive);

    if (compareModeActive) {
        const selectedKey = document.getElementById('slicerBulanSales')?.value || getCurrentMonthKey_();
        const loader = document.getElementById('sales-loading');
        if (loader) loader.classList.remove('hidden');
        try {
            await ensureOfficialComparisonData_(selectedKey);
        } finally {
            if (loader) loader.classList.add('hidden');
        }
    }
    applySalesFilters();
};
function applyOfficialComparisonFallbacks_() {
    // Official IT = authoritative MTD Sales + BM/ABM hierarchy.
    // Store Submission = authoritative MTD Target, Sales LY and Projection SSSG.
    salesData.forEach(item=>{
        const sub=findSubmissionForOfficial_(item);
        item.mtdTarget=sub ? (Number(sub.mtdTarget)||0) : 0;
        item.achPercent=item.mtdTarget>0 ? (Number(item.mtdSales)||0)/item.mtdTarget*100 : 0;
        item.salesLY=sub ? (Number(sub.salesLY)||0) : 0;
        // Poin 3: item.sssg (Ach SSSG per toko) SEBELUMNYA TIDAK PERNAH
        // DIHITUNG di sini -- field-nya tidak pernah di-set sehingga selalu
        // terbaca 0 di tabel. Ach SSSG = (Sales MTD - Sales LY) / Sales LY.
        // Kalau Sales LY = 0 (toko baru), Ach SSSG & Proj SSSG dipaksa 0.
        item.sssg = item.salesLY>0 ? ((Number(item.mtdSales)||0) - item.salesLY)/item.salesLY*100 : 0;
        item.projSssg = item.salesLY>0 ? (sub ? (Number(sub.projSssg)||0) : 0) : 0;
    });
}
function getOfficialComparison_(data) {
    let totalSales=0,totalTarget=0,totalLY=0;
    // Poin 4: %ACH SSSG = pertumbuhan (total MTD Sales vs total Sales LY),
    // TAPI hanya untuk toko yang PUNYA histori Sales LY. Toko baru (Sales LY
    // = 0, tidak ada basis pembanding) dikecualikan dari KEDUA sisi -- baik
    // MTD Sales-nya maupun (otomatis) Sales LY-nya -- supaya tidak membiaskan
    // angka pertumbuhan toko-toko lama.
    // Poin 5: %PROJ SSSG = pertumbuhan (total proyeksi akhir bulan / Best
    // Estimate vs total Sales LY), dihitung dari TOTAL agregat (bukan
    // rata-rata persentase per toko), hanya utk toko yang punya histori
    // Sales LY DAN punya nilai Best Estimate yang valid (>0). Kalau Best
    // Estimate kosong/tidak terbaca (0) untuk sebuah toko, toko itu
    // dikecualikan dari agregat Proj SSSG -- BUKAN dianggap proyeksinya
    // benar-benar Rp0 (yang sebelumnya membuat hasilnya -100%, jelas salah
    // untuk toko yang masih beroperasi normal).
    let salesWithHistory=0, lyWithHistory=0;
    let bestEstWithHistory=0, lyWithValidBestEst=0;
    data.forEach(item=>{
        totalSales+=item.mtdSales||0;
        totalTarget+=item.mtdTarget||0;
        const sub=findSubmissionForOfficial_(item);
        const ly = sub ? (Number(sub.salesLY)||0) : 0;
        totalLY += ly;
        if (ly>0) {
            lyWithHistory += ly;
            salesWithHistory += item.mtdSales||0;
            const bestEst = sub ? (Number(sub.bestEstimate)||0) : 0;
            if (bestEst>0) {
                bestEstWithHistory += bestEst;
                lyWithValidBestEst += ly;
            }
        }
    });
    const achievement=totalTarget>0?totalSales/totalTarget*100:0;
    const achSssg=lyWithHistory>0?(salesWithHistory-lyWithHistory)/lyWithHistory*100:0;
    const projSssg=lyWithValidBestEst>0?(bestEstWithHistory-lyWithValidBestEst)/lyWithValidBestEst*100:0;
    return {totalSales,totalTarget,totalLY,achievement,achSssg,projSssg};
}
function setSummaryValue_(id,value,className){const el=document.getElementById(id);if(!el)return;el.innerText=value;if(className)el.className=className;}
function renderOfficialSummary_(data){
    const k=getOfficialComparison_(data);
    setSummaryValue_('summary-total-sales',`Rp ${Math.round(k.totalSales).toLocaleString('id-ID')}`,'text-xl font-black text-slate-800');
    setSummaryValue_('summary-total-target',`Rp ${Math.round(k.totalTarget).toLocaleString('id-ID')}`,'text-xl font-black text-slate-800');
    setSummaryValue_('summary-avg-ach',`${k.achievement.toFixed(1)}%`,k.achievement<90?'text-xl font-black text-rose-500':'text-xl font-black text-emerald-500');
    setSummaryValue_('summary-total-ly',`Rp ${Math.round(k.totalLY).toLocaleString('id-ID')}`,'text-xl font-black text-slate-800');
    setSummaryValue_('summary-sssg',`${k.achSssg.toFixed(2)}%`,k.achSssg>=0?'text-xl font-black text-emerald-500':'text-xl font-black text-rose-500');
    setSummaryValue_('summary-proj-sssg',`${k.projSssg.toFixed(2)}%`,k.projSssg>=0?'text-xl font-black text-cyan-600':'text-xl font-black text-rose-500');
    renderOfficialRankingCards_(data); renderOfficialDataHealth_();
}
function aggregateManagerRanking_(data, field) {
    const map = new Map();
    data.forEach(item => {
        const name = String(item[field] || '').trim();
        if (!name || name === '-') return;
        if (!map.has(name)) map.set(name, { name, sales: 0, target: 0, stores: 0 });
        const x = map.get(name);
        x.sales += Number(item.mtdSales || 0);
        x.target += Number(item.mtdTarget || 0);
        x.stores += 1;
    });
    return [...map.values()]
        .map(x => ({ ...x, achievement: x.target > 0 ? x.sales / x.target * 100 : 0 }))
        .sort((a, b) => b.achievement - a.achievement || b.sales - a.sales || a.name.localeCompare(b.name, 'id'));
}
function setOfficialRankingVisibility_(visible) {
    const panel = document.getElementById('official-manager-ranking-panel');
    if (!panel) return;
    panel.classList.toggle('hidden', !visible);
    if (!visible) panel.innerHTML = '';
}
function ensureOfficialRankingPanel_() {
    let panel = document.getElementById('official-manager-ranking-panel');
    if (panel) return panel;
    const anchor = document.getElementById('summary-proj-sssg');
    if (!anchor) return null;
    const card = anchor.closest('.grid') || anchor.closest('.flex') || anchor.parentElement?.parentElement?.parentElement;
    if (!card || !card.parentElement) return null;
    panel = document.createElement('div');
    panel.id = 'official-manager-ranking-panel';
    panel.className = 'mt-4 grid grid-cols-1 lg:grid-cols-2 gap-4';
    card.parentElement.insertBefore(panel, card.nextSibling);
    return panel;
}
function formatCompactOfficial_(value) {
    const n = Number(value || 0), a = Math.abs(n);
    if (a >= 1e9) return (n / 1e9).toFixed(1).replace('.0', '') + 'B';
    if (a >= 1e6) return (n / 1e6).toFixed(1).replace('.0', '') + 'M';
    if (a >= 1e3) return (n / 1e3).toFixed(1).replace('.0', '') + 'K';
    return Math.round(n).toLocaleString('id-ID');
}
function managerRankingHtml_(title, data, accent) {
    const safe = data.filter(x => x && x.name && x.name !== '-');
    const isBM = /\bBM\b/i.test(title) && !/ABM/i.test(title);
    const cardClass = isBM ? 'manager-ranking-card manager-ranking-bm' : 'manager-ranking-card manager-ranking-abm';
    if (!safe.length) {
        return `<div class="${cardClass} rounded-2xl border border-slate-200 bg-white p-3 shadow-sm"><div class="flex items-center justify-between"><div class="font-black text-slate-800 text-sm">${title}</div><span class="text-[9px] font-black ${accent} uppercase tracking-wider">0</span></div><div class="text-[10px] text-slate-400 py-4">Belum ada mapping ${title}.</div></div>`;
    }
    const rows = safe.map((x, i) => {
        const medal = `${i + 1}`; // angka saja; tiga teratas dibedakan lewat kelas .top (bukan emoji)
        const achClass = x.achievement >= 130 ? 'text-emerald-700' : x.achievement >= 100 ? 'text-emerald-600' : 'text-orange-600';
        return `<div class="manager-ranking-row">
            <span class="manager-rank-badge ${i < 3 ? 'top' : ''}">${medal}</span>
            <div class="min-w-0 flex-1"><div class="manager-rank-name">${escapeHtml_(x.name)}</div><div class="manager-rank-meta">${x.stores} store · Rp ${formatCompactOfficial_(x.sales)} / Rp ${formatCompactOfficial_(x.target)}</div></div>
            <div class="manager-rank-ach ${achClass}">${x.achievement.toFixed(1)}%</div>
        </div>`;
    }).join('');
    const listClass = isBM ? 'manager-ranking-list' : 'manager-ranking-list manager-ranking-list-abm';
    return `<div class="${cardClass} rounded-2xl border border-slate-200 bg-white p-3 shadow-sm"><div class="flex items-center justify-between mb-1"><div class="font-black text-slate-800 text-sm">${title}</div><span class="text-[9px] font-black ${accent} uppercase tracking-wider">${safe.length} PEOPLE</span></div><div class="${listClass}">${rows}</div></div>`;
}
function renderOfficialRankingCards_(data) {
    const panel = ensureOfficialRankingPanel_();
    if (!panel) return;
    panel.classList.remove('hidden');
    panel.innerHTML = managerRankingHtml_('Ranking BM', aggregateManagerRanking_(data, 'bm'), 'text-cyan-600') + managerRankingHtml_('Ranking ABM', aggregateManagerRanking_(data, 'abm'), 'text-violet-600');
}
function renderSubmissionRankingCards_(data) {
    const panel = ensureOfficialRankingPanel_();
    if (!panel) return;
    panel.classList.remove('hidden');
    panel.innerHTML = managerRankingHtml_('Ranking BM', aggregateManagerRanking_(data, 'bm'), 'text-orange-600') + managerRankingHtml_('Ranking ABM', aggregateManagerRanking_(data, 'abm'), 'text-rose-600');
}
function escapeHtml_(value){return String(value??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#039;');}
function renderOfficialDataHealth_(){
    let node=document.getElementById('official-it-data-health'),count=document.getElementById('table-record-count');
    if(!node&&count?.parentElement){node=document.createElement('div');node.id='official-it-data-health';node.className='mt-2 text-[10px] font-semibold';count.parentElement.appendChild(node);}if(!node)return;
    const h=officialDataHealth;
    node.className='mt-2 text-[10px] font-semibold '+((h.invalidDateRows||h.invalidStoreRows||h.missingHeaders.length)?'text-amber-500':'text-slate-400');
    node.textContent=h.missingHeaders.length?`Format Official IT tidak sesuai. Kolom wajib hilang: ${h.missingHeaders.join(', ')}.`:`Audit: ${h.selectedMonthRows} row bulan terpilih • ${h.validSourceRows}/${h.totalSourceRows} row source valid${h.invalidDateRows||h.invalidStoreRows?` • ${h.invalidDateRows} tanggal invalid • ${h.invalidStoreRows} store invalid`:''}.`;
}
function renderOfficialTable_(data){
    // Official IT table intentionally uses the same information layout as Store Submission.
    renderSalesTableFiltered(data);
    renderOfficialDataHealth_();
}

function getCanonicalStoreOrder_(data) {
    // One canonical order is shared by both menus. Store Submission is the reference
    // because it is also the comparison source for Official IT targets.
    const ref = submissionComparisonData.length ? submissionComparisonData : data;
    const order = new Map();
    ref.forEach((item, index) => {
        const key = normalizeStoreKey_(item.storeCode || item.store);
        if (key && !order.has(key)) order.set(key, index);
    });
    return [...data].sort((a, b) => {
        const ak = normalizeStoreKey_(a.storeCode || a.store);
        const bk = normalizeStoreKey_(b.storeCode || b.store);
        const ai = order.has(ak) ? order.get(ak) : 999999;
        const bi = order.has(bk) ? order.get(bk) : 999999;
        return ai - bi || String(a.store || '').localeCompare(String(b.store || ''), 'id');
    });
}


/* Mobile MTD chart: preserve every store label and allow horizontal scrolling. */
function configureSalesChartViewport_(labelCount, horizontalScroll = false) {
    const viewport = document.getElementById('salesChartScroll');
    const chartWrap = document.getElementById('salesChartCanvasWrap');
    if (!viewport || !chartWrap) return;
    const isMobile = window.matchMedia('(max-width: 767px)').matches;
    const useScroll = horizontalScroll && isMobile;
    chartWrap.style.width = useScroll ? `${Math.max(640, labelCount * 92)}px` : '100%';
    chartWrap.style.minWidth = useScroll ? '640px' : '0';
    viewport.scrollLeft = 0;
    viewport.classList.toggle('sales-chart-scroll-active', useScroll);
}

function renderOfficialChart_(data){
    const ctx=document.getElementById('salesTargetChart');if(!ctx)return;if(salesChartInstance)salesChartInstance.destroy();
    const sorted=getCanonicalStoreOrder_(data);
    configureSalesChartViewport_(sorted.length,true);
    salesChartInstance=new Chart(ctx,{type:'bar',data:{labels:sorted.map(i=>i.store),datasets:[
        {type:'line',label:'Achievement (%)',data:sorted.map(i=>i.achPercent||0),borderColor:themeRgb_('--a-500'),backgroundColor:themeRgb_('--a-500'),borderWidth:2.5,pointRadius:4,pointBackgroundColor:'#fff',pointBorderColor:themeRgb_('--a-500'),pointBorderWidth:2,fill:false,tension:.35,yAxisID:'y1'},
        {type:'bar',label:'MTD Target',data:sorted.map(i=>i.mtdTarget||0),backgroundColor:themeRgb_('--s-500',.78),borderColor:themeRgb_('--s-500'),borderWidth:1,borderRadius:6,yAxisID:'y'},
        {type:'bar',label:'MTD Sales',data:sorted.map(i=>i.mtdSales||0),backgroundColor:themeRgb_('--a-500',.88),borderColor:themeRgb_('--a-500'),borderWidth:1,borderRadius:6,yAxisID:'y'}
    ]},options:{responsive:true,maintainAspectRatio:false,layout:{padding:{top:38}},interaction:{mode:'index',intersect:false},scales:{x:{grid:{display:false},ticks:{maxRotation:55,minRotation:35,autoSkip:false}},y:{beginAtZero:true,ticks:{callback:v=>'Rp '+formatCompactOfficial_(v)}},y1:{beginAtZero:true,position:'right',grid:{drawOnChartArea:false},ticks:{callback:v=>v+'%'}}},plugins:{legend:{position:'bottom'},tooltip:{callbacks:{label:c=>c.dataset.label==='Achievement (%)'?`${c.dataset.label}: ${Number(c.raw||0).toFixed(1)}%`:`${c.dataset.label}: Rp ${Math.round(c.raw||0).toLocaleString('id-ID')}`}}}},plugins:[{id:'officialAchievementLabels',afterDatasetsDraw:chart=>{const ds=chart.data.datasets[0],meta=chart.getDatasetMeta(0);if(meta.hidden)return;if (window.matchMedia('(max-width: 767px)').matches) return;
         meta.data.forEach((el,i)=>{const c=chart.ctx;c.save();c.fillStyle=themeRgb_('--s-700');c.font='bold 10px "Plus Jakarta Sans",sans-serif';c.textAlign='center';c.textBaseline='bottom';c.fillText(Number(ds.data[i]||0).toFixed(1)+'%',el.x,el.y-7);c.restore();});}}]});
}
function renderOfficialTrendChart_(data){
    const ctx=document.getElementById('salesTargetChart');if(!ctx)return;if(salesChartInstance)salesChartInstance.destroy();
    const sel=selectedMonthInfo_(),allowed=new Set(data.map(i=>normalizeStoreKey_(i.storeCode||i.store))),daily=new Map();
    officialRawData.forEach(r=>{if(r.date.getMonth()!==sel.month||r.date.getFullYear()!==sel.year)return;if(!allowed.has(normalizeStoreKey_(r.storeCode||r.store)))return;const d=r.date.getDate();if(!daily.has(d))daily.set(d,{sales:0});daily.get(d).sales+=r.netSales||0;});
    configureSalesChartViewport_(0,false);
     const days=new Date(sel.year,sel.month+1,0).getDate(),labels=[],sales=[];let running=0;for(let d=1;d<=days;d++){running+=(daily.get(d)?.sales||0);labels.push(String(d));sales.push(running);}
    salesChartInstance=new Chart(ctx,{type:'line',data:{labels,datasets:[{label:'Cumulative MTD Sales',data:sales,borderColor:themeRgb_('--a-500'),backgroundColor:themeRgb_('--a-500',.10),borderWidth:3,pointRadius:3,fill:true,tension:.3}]},options:{responsive:true,maintainAspectRatio:false,interaction:{mode:'index',intersect:false},scales:{x:{grid:{display:false}},y:{beginAtZero:true,ticks:{callback:v=>'Rp '+formatCompactOfficial_(v)}}},plugins:{legend:{position:'bottom'}}}});
}
function renderOfficialDashboard_(data){renderOfficialSummary_(data);renderOfficialTable_(data);if(currentSalesChartMode==='mtd')renderOfficialChart_(data);else renderOfficialTrendChart_(data);}
function renderSalesLoadError_(message){if(salesChartInstance){salesChartInstance.destroy();salesChartInstance=null;}const tbody=document.getElementById('sales-table-body');if(tbody)tbody.innerHTML=`<tr><td colspan="8" class="text-center py-8 text-sm font-bold text-rose-500">${escapeHtml_(message)}</td></tr>`;const count=document.getElementById('table-record-count');if(count)count.textContent='Data gagal dimuat';['summary-total-sales','summary-total-target','summary-avg-ach','summary-total-ly','summary-sssg','summary-proj-sssg'].forEach(id=>{const el=document.getElementById(id);if(el)el.textContent='-';});}

/* ==========================================================================
   5. SUMMARY METRICS & CARDS
   ========================================================================== */
function renderSalesSummaryFiltered(data) {
    let totalSales = 0, totalTarget = 0, totalLY = 0;
    let totalSSSG = 0, totalProjSSSG = 0;
    let count = 0;

    data.forEach(item => {
        totalSales += item.mtdSales || 0;
        totalTarget += item.mtdTarget || 0;
        totalLY += item.salesLY || 0;
        totalSSSG += item.sssg || 0;
        totalProjSSSG += item.projSssg || 0;
        count++;
    });
    
    const avgAch = totalTarget > 0 ? ((totalSales / totalTarget) * 100).toFixed(1) : 0;
    const avgSSSG = count > 0 ? (totalSSSG / count) : 0;
    const avgProjSSSG = count > 0 ? (totalProjSSSG / count) : 0;
    
    const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.innerText = val; };
    
    setTxt('summary-total-sales', "Rp " + totalSales.toLocaleString('id-ID'));
    setTxt('summary-total-target', "Rp " + totalTarget.toLocaleString('id-ID'));
    const elAch = document.getElementById('summary-avg-ach');
    if (elAch) {
        elAch.innerText = avgAch + "%";
        elAch.className = Number(avgAch) < 90 ? "text-xl font-black text-rose-500" : "text-xl font-black text-emerald-500";
    }
    setTxt('summary-total-ly', "Rp " + totalLY.toLocaleString('id-ID'));
    
    const elSSSG = document.getElementById('summary-sssg');
    const elProjSSSG = document.getElementById('summary-proj-sssg');
    
    if (elSSSG) {
        elSSSG.innerText = avgSSSG.toFixed(2) + "%";
        elSSSG.className = avgSSSG >= 0 ? "text-xl font-black text-emerald-500" : "text-xl font-black text-rose-500";
    }
    if (elProjSSSG) {
        elProjSSSG.innerText = avgProjSSSG.toFixed(2) + "%";
        elProjSSSG.className = avgProjSSSG >= 0 ? "text-xl font-black text-amber-500" : "text-xl font-black text-rose-500";
    }
}

/* ==========================================================================
   6. GRAFIK (WARNA ROSE RED & ORANGE MENYALA + LABEL PERSENTASE POLYGON)
   ========================================================================== */
function renderSalesChartFiltered(data) {
    const ctx = document.getElementById('salesTargetChart');
    if (!ctx) return;
    
    if (salesChartInstance) salesChartInstance.destroy();
    const sortedData = getCanonicalStoreOrder_(data);
    configureSalesChartViewport_(sortedData.length,true);
    
    salesChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: sortedData.map(item => item.store),
            datasets: [
                {
                    type: 'line',
                    label: 'Achievement (%)',
                    data: sortedData.map(item => item.achPercent || 0),
                    backgroundColor: themeRgb_('--s-500'), 
                    borderColor: themeRgb_('--s-500'), 
                    borderWidth: 2.5,
                    pointRadius: 5,
                    pointBackgroundColor: '#ffffff',
                    pointBorderColor: themeRgb_('--s-500'),
                    pointBorderWidth: 2,
                    fill: false, 
                    tension: 0.35, 
                    yAxisID: 'y1' 
                },
                {
                    type: 'bar',
                    label: 'MTD Target',
                    backgroundColor: 'rgba(244, 63, 94, 0.85)',
                    borderColor: '#f43f5e',
                    borderWidth: 1,
                    borderRadius: 6,
                    data: sortedData.map(item => item.mtdTarget || 0),
                    yAxisID: 'y'
                },
                {
                    type: 'bar',
                    label: 'MTD Sales',
                    backgroundColor: 'rgba(249, 115, 22, 0.9)',
                    borderColor: themeRgb_('--hl-rgb'),
                    borderWidth: 1,
                    borderRadius: 6,
                    data: sortedData.map(item => item.mtdSales || 0),
                    yAxisID: 'y'
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            layout: { padding: { top: 40 } },
            scales: {
                x: { grid: { display: false } },
                y: { type: 'linear', display: true, position: 'left', beginAtZero: true },
                y1: { type: 'linear', display: false, position: 'right', beginAtZero: true }
            },
            plugins: { legend: { position: 'bottom' } }
        },
        plugins: [{
            id: 'polygonPercentageLabels',
            afterDatasetsDraw: (chart) => {
                const ctx = chart.ctx;
                chart.data.datasets.forEach((dataset, i) => {
                    if (dataset.type === 'line' && !window.matchMedia('(max-width: 767px)').matches) { 
                        const meta = chart.getDatasetMeta(i);
                        if (!meta.hidden) {
                            meta.data.forEach((element, index) => {
                                ctx.fillStyle = themeRgb_('--n-800'); 
                                ctx.font = 'bold 11px "Plus Jakarta Sans", sans-serif';
                                ctx.textAlign = 'center';
                                ctx.textBaseline = 'bottom';
                                const dataString = Number(dataset.data[index]).toFixed(1) + '%';
                                ctx.fillText(dataString, element.x, element.y - 8); 
                            });
                        }
                    }
                });
            }
        }]
    });
}

function monthKeyFromDate_(date) {
    const names=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    return `${names[date.getMonth()]}${String(date.getFullYear()).slice(-2)}`;
}
function getLastSixMonthKeys_() {
    const now=new Date();
    const result=[];
    for(let offset=5;offset>=0;offset--){ const d=new Date(now.getFullYear(),now.getMonth()-offset,1); result.push(monthKeyFromDate_(d)); }
    return result;
}

async function fetchAndRenderTrendChart(kategori, spesifik) {
    const loader=document.getElementById('sales-loading'); if(loader)loader.classList.remove('hidden');
    const ctx=document.getElementById('salesTargetChart'); if(!ctx){if(loader)loader.classList.add('hidden');return;}
    const requestId=++currentTrendRequestId;
    try {
        const monthKeys=getLastSixMonthKeys_();
        const validData=(await Promise.all(monthKeys.map(async mKey=>{
            const gid=SHEET_GIDS[mKey]; if(!gid)return null;
            try {
                const res=await fetch(`${SALES_BASE_URL}&gid=${gid}&t=${Date.now()}`,{cache:'no-store'});
                if(!res.ok)throw new Error(`HTTP ${res.status}`);
                const parsed=parseSalesCSV(await res.text(),'SUBMISSION');
                let totalS=0,totalT=0;
                const selected=kategori!=='all'&&spesifik!=='all'?String(spesifik).trim().toLowerCase():null;
                parsed.forEach(i=>{
                    if(selected){
                        if(kategori==='store'){
                            const nameNorm=normalizeStoreKey_(i.store||'').toLowerCase();
                            const selNorm=normalizeStoreKey_(selected).toLowerCase();
                            if(nameNorm!==selNorm)return;
                        }
                        if(kategori==='bm' && String(i.bm||'').trim().toLowerCase()!==selected)return;
                        if(kategori==='abm' && String(i.abm||'').trim().toLowerCase()!==selected)return;
                    }
                    totalS+=i.mtdSales||0; totalT+=i.mtdTarget||0;
                });
                return {month:mKey,achPercent:totalT>0?totalS/totalT*100:0};
            }catch(e){console.warn('Trend gagal',mKey,e);return null;}
        }))).filter(Boolean);
        if(requestId!==currentTrendRequestId)return;
        if(salesChartInstance)salesChartInstance.destroy();
        salesChartInstance=new Chart(ctx,{type:'line',data:{labels:validData.map(x=>x.month),datasets:[{label:'Trend Achievement (%)',data:validData.map(x=>x.achPercent),borderColor:themeRgb_('--hl-rgb'),backgroundColor:'rgba(249,115,22,.10)',borderWidth:3,pointRadius:5,pointBackgroundColor:'#fff',pointBorderColor:themeRgb_('--hl-rgb'),pointBorderWidth:2,fill:true,tension:.3}]},options:{responsive:true,maintainAspectRatio:false,layout:{padding:{top:37}},interaction:{mode:'index',intersect:false},scales:{x:{grid:{display:false}},y:{beginAtZero:true,ticks:{callback:v=>v+'%'}}},plugins:{legend:{position:'bottom'}}}});
    } catch(e) { console.error('Trend error',e); }
    finally { if(loader)loader.classList.add('hidden'); }
}


/* ==========================================================================
   7. TABEL SALES STORE
   ========================================================================== */
// Level dihitung dari % Ach (dibulatkan 2 desimal, sama dengan yang tampil di tabel):
// <100 Failure | 100-<110 Not achieve | >=110 L1 | >=120 L2 | >=130 L3 | >=130 dan sales >= Rp700 juta L4.
function getAchievementLevel_(achPercent, target, salesOverride) {
    const ach = Math.round(Number(achPercent || 0) * 100) / 100;
    const tgt = Number(target || 0);
    const sales = salesOverride !== undefined ? Number(salesOverride || 0) : (tgt * ach / 100);
    const level4MinimumSales = 700000000;
    if (!(tgt > 0) && !ach) return { key: 'no-data', label: 'Belum ada data', icon: '', cls: 'bg-slate-50 text-slate-400 border-slate-200' };
    if (ach >= 130 && sales >= level4MinimumSales) return { key: 'level4', label: 'Level 4', icon: '<span class="level-dot" style="background:rgb(var(--hl-rgb))"></span>', cls: 'bg-slate-900 text-white border-slate-900' };
    if (ach >= 130) return { key: 'level3', label: 'Level 3', icon: '<span class="level-dot" style="background:rgb(var(--a-400))"></span>', cls: 'bg-amber-200 text-amber-900 border-amber-300' };
    if (ach >= 120) return { key: 'level2', label: 'Level 2', icon: '<span class="level-dot" style="background:rgb(var(--a-400))"></span>', cls: 'bg-amber-100 text-amber-800 border-amber-200' };
    if (ach >= 110) return { key: 'level1', label: 'Level 1', icon: '<span class="level-dot" style="background:rgb(var(--hl-rgb))"></span>', cls: 'bg-amber-50 text-amber-700 border-amber-200' };
    if (ach >= 100) return { key: 'not-achieve', label: 'Not achieve', icon: '<span class="level-dot" style="background:rgb(var(--n-300))"></span>', cls: 'bg-slate-50 text-slate-500 border-slate-200' };
    return { key: 'failure', label: 'Failure', icon: '<span class="level-dot" style="background:#f43f5e"></span>', cls: 'bg-rose-50 text-rose-600 border-rose-200' };
}
function getLevelRank_(levelKey) { return ({'no-data':-1, failure:0, 'not-achieve':1, level1:2, level2:3, level3:4, level4:5}[levelKey] ?? -1); }
function getTableSortValue_(item, key) {
    if (key === 'store') return String(item.store || '').toLowerCase();
    if (key === 'storeCode') return String(item.storeCode || '').toLowerCase();
    if (key === 'mtdSales') return Number(item.mtdSales || 0);
    if (key === 'mtdTarget') return Number(item.mtdTarget || 0);
    if (key === 'achPercent') return Number(item.achPercent || 0);
    if (key === 'salesLY') return Number(item.salesLY || 0);
    if (key === 'sssg') return Number(item.sssg || 0);
    if (key === 'projSssg') return Number(item.projSssg || 0);
    if (key === 'level') return getLevelRank_(getAchievementLevel_(item.achPercent, item.mtdTarget, item.mtdSales).key);
    return '';
}
function sortSalesTableData_(data) {
    const sourceKey = isOfficialSource_() ? 'OFFICIAL_IT' : 'SUBMISSION';
    const state = salesTableSortState[sourceKey] || { key: 'store', dir: 'asc' };
    return [...data].sort((a, b) => {
        const av = getTableSortValue_(a, state.key), bv = getTableSortValue_(b, state.key);
        let cmp = 0;
        if (typeof av === 'number' && typeof bv === 'number') cmp = av - bv;
        else cmp = String(av).localeCompare(String(bv), 'id', { numeric: true, sensitivity: 'base' });
        if (cmp === 0) cmp = String(a.storeCode || a.store || '').localeCompare(String(b.storeCode || b.store || ''), 'id', { numeric: true });
        return state.dir === 'desc' ? -cmp : cmp;
    });
}
function tableSortIcon_(key) {
    const sourceKey = isOfficialSource_() ? 'OFFICIAL_IT' : 'SUBMISSION';
    const state = salesTableSortState[sourceKey];
    if (!state || state.key !== key) return '↕';
    return state.dir === 'asc' ? '↑' : '↓';
}
function initSalesTableSort_() {
    initStickySalesHeader_();
    if (salesTableSortBound) return;
    salesTableSortBound = true;
    document.addEventListener('click', e => {
        const th = e.target.closest('#sales-table-head [data-sort-key]');
        if (!th) return;
        const sourceKey = isOfficialSource_() ? 'OFFICIAL_IT' : 'SUBMISSION';
        const key = th.dataset.sortKey;
        const state = salesTableSortState[sourceKey] || (salesTableSortState[sourceKey] = { key: 'store', dir: 'asc' });
        if (state.key === key) state.dir = state.dir === 'asc' ? 'desc' : 'asc';
        else { state.key = key; state.dir = key === 'store' ? 'asc' : 'desc'; }
        applySalesFilters();
    });
}
function injectSalesDashboardTableStyles_() {
    if (document.getElementById('sales-dashboard-table-style')) return;
    const style = document.createElement('style');
    style.id = 'sales-dashboard-table-style';
    style.textContent = `
        #sales-table-head th[data-sort-key]{position:sticky;top:0;z-index:20;background:#f8fafc;cursor:pointer;user-select:none;white-space:nowrap;box-shadow:inset 0 -1px 0 #e2e8f0}
        #sales-table-head th[data-sort-key]:hover{background:#f1f5f9}
        .table-sort-icon{display:inline-block;margin-left:5px;font-size:10px;color:#94a3b8}
        .sales-table-sticky-clone{position:fixed;top:0;z-index:9999;display:none;pointer-events:auto;background:#f8fafc;box-shadow:0 2px 8px rgba(15,23,42,.10);overflow:hidden}
        .sales-table-sticky-clone table{width:100%;table-layout:fixed;border-collapse:collapse}
        .sales-table-sticky-clone th{background:#f8fafc}
        .manager-ranking-card{height:246px;overflow:hidden}
        .manager-ranking-list{display:flex;flex-direction:column}
        .manager-ranking-list-abm{display:block;columns:2;column-gap:14px}
        .manager-ranking-list-abm .manager-ranking-row{break-inside:avoid}
        .manager-ranking-row{height:48px;min-height:48px;display:flex;align-items:center;gap:8px;border-bottom:1px solid #f1f5f9;line-height:1.05;overflow:hidden}
        .manager-ranking-abm .manager-ranking-row{height:34px;min-height:34px;gap:5px}
        .manager-rank-badge{width:24px;height:24px;min-width:24px;border-radius:7px;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:900;background:#f8fafc;color:#64748b}
        .manager-ranking-abm .manager-rank-badge{width:19px;height:19px;min-width:19px;font-size:8px;border-radius:5px}
        .manager-rank-badge.top{background:rgb(var(--a-50));color:rgb(var(--a-700))}
        .manager-rank-name{font-size:12px;font-weight:900;color:#334155;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .manager-rank-meta{font-size:8px;font-weight:700;color:#94a3b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .manager-rank-ach{font-size:12px;font-weight:900;white-space:nowrap}
        .manager-ranking-abm .manager-rank-name{font-size:10px}
        .manager-ranking-abm .manager-rank-meta{font-size:7.5px}
        .manager-ranking-abm .manager-rank-ach{font-size:9.5px}
        .achievement-level-badge{display:inline-flex;align-items:center;gap:4px;padding:4px 7px;border-radius:8px;border-width:1px;font-size:10px;font-weight:900;white-space:nowrap}
    `;
    document.head.appendChild(style);
}
function ensureStickySalesHeader_() {
    const thead = document.getElementById('sales-table-head');
    const table = thead?.closest('table');
    if (!thead || !table) return;
    let clone = document.getElementById('sales-table-sticky-clone');
    if (!clone) {
        clone = document.createElement('div');
        clone.id = 'sales-table-sticky-clone';
        clone.className = 'sales-table-sticky-clone';
        document.body.appendChild(clone);
        clone.addEventListener('click', e => {
            const th = e.target.closest('[data-sort-key]');
            if (!th) return;
            const key = th.dataset.sortKey;
            const sourceKey = isOfficialSource_() ? 'OFFICIAL_IT' : 'SUBMISSION';
            const state = salesTableSortState[sourceKey] || (salesTableSortState[sourceKey] = { key: 'store', dir: 'asc' });
            if (state.key === key) state.dir = state.dir === 'asc' ? 'desc' : 'asc';
            else { state.key = key; state.dir = key === 'store' ? 'asc' : 'desc'; }
            applySalesFilters();
        });
    }

    const tableRect = table.getBoundingClientRect();
    const headRect = thead.getBoundingClientRect();
    const headHeight = Math.max(34, Math.ceil(headRect.height));
    const tableVisibleBelow = tableRect.bottom > headHeight;
    const shouldShow = headRect.top < 0 && tableVisibleBelow;

    if (!shouldShow) {
        clone.style.display = 'none';
        return;
    }

    const sourceCells = [...thead.querySelectorAll('th')];
    const widths = sourceCells.map(c => Math.max(1, c.getBoundingClientRect().width));
    clone.style.left = `${Math.max(0, tableRect.left)}px`;
    clone.style.width = `${Math.max(1, tableRect.width)}px`;
    clone.style.height = `${headHeight}px`;
    clone.innerHTML = `<table><colgroup>${widths.map(w => `<col style=\"width:${w}px\">`).join('')}</colgroup><thead>${thead.innerHTML}</thead></table>`;
    clone.style.display = 'block';
}
function initStickySalesHeader_() {
    if (window.__salesStickyHeaderBound) return;
    window.__salesStickyHeaderBound = true;
    const refresh = () => window.requestAnimationFrame(ensureStickySalesHeader_);
    window.addEventListener('scroll', refresh, { passive: true, capture: true });
    window.addEventListener('resize', refresh);
    document.addEventListener('salesTableRendered', refresh);
}

function renderSalesTableFiltered(data) {
    const tbody = document.getElementById('sales-table-body');
    const count = document.getElementById('table-record-count');
    if (count) count.textContent = `Menampilkan ${data.length} Toko`;
    if (!tbody) return;

    const thead = document.getElementById('sales-table-head') || tbody.previousElementSibling;
    if (thead) {
        thead.id = 'sales-table-head';
        const th = (key, label, cls='text-right') => `<th data-sort-key="${key}" class="px-4 py-3 ${cls} text-xs font-black text-slate-400 uppercase tracking-wider">${label}<span class="table-sort-icon">${tableSortIcon_(key)}</span></th>`;
        // Poin 3: saat mode banding aktif, header "MTD Sales" diberi label
        // tambahan supaya jelas isinya berubah jadi dua angka (bukan
        // menambah kolom baru -- sesuai permintaan agar tabel tetap ringkas).
        const mtdSalesLabel = compareModeActive ? 'MTD Sales (Submission vs Official)' : 'MTD Sales';
        thead.innerHTML = `<tr>
            ${th('storeCode','No / Store','text-left')}
            ${th('mtdSales',mtdSalesLabel)}
            ${th('mtdTarget','MTD Target')}
            ${th('achPercent','Ach %','text-center')}
            ${th('level','Level','text-center')}
            ${th('salesLY','Sales LY')}
            ${th('sssg','Ach SSSG','text-center')}
            ${th('projSssg','Proj SSSG','text-center')}
        </tr>`;
    }
    if (!data.length) {
        tbody.innerHTML = `<tr><td colspan="8" class="text-center py-8 text-sm font-bold text-slate-400">Tidak ada data store untuk filter ini</td></tr>`;
        document.dispatchEvent(new Event('salesTableRendered'));
        return;
    }

    const sorted = sortSalesTableData_(data);
    tbody.innerHTML = sorted.map((item, index) => {
        const ach = Number(item.achPercent || 0), sssg = Number(item.sssg || 0), proj = Number(item.projSssg || 0);
        const level = getAchievementLevel_(ach, item.mtdTarget, item.mtdSales);
        const sssgCls = sssg >= 0 ? 'text-emerald-600' : 'text-rose-500';
        const projCls = proj >= 0 ? 'text-cyan-600' : 'text-rose-500';
        const mtdSalesCellHtml = compareModeActive ? buildMtdSalesCompareCell_(item) : `Rp ${Math.round(item.mtdSales || 0).toLocaleString('id-ID')}`;
        return `<tr class="${index % 2 ? 'bg-slate-50/60' : 'bg-white'} border-b border-slate-100 hover:bg-amber-50/30 transition-colors">
            <td class="px-4 py-3"><div class="flex items-center gap-2"><span class="text-[10px] font-black text-slate-400 w-5">${index + 1}</span><div class="min-w-0"><p class="font-bold text-sm text-slate-800 truncate">${escapeHtml_(item.store)}</p><p class="text-[9px] font-bold text-slate-400 uppercase truncate" title="${escapeHtml_(getFullStoreName_(item))}">${escapeHtml_(getFullStoreName_(item))}</p></div></div></td>
            <td class="px-4 py-3 text-right text-sm font-bold text-slate-700">${mtdSalesCellHtml}</td>
            <td class="px-4 py-3 text-right text-sm font-semibold text-slate-600">Rp ${Math.round(item.mtdTarget || 0).toLocaleString('id-ID')}</td>
            <td class="px-4 py-3 text-center"><span class="px-3 py-1.5 rounded-xl text-[11px] font-black border ${ach >= 100 ? 'bg-emerald-50 text-emerald-600 border-emerald-200' : 'bg-rose-50 text-rose-600 border-rose-200'}">${ach.toFixed(2)}%</span></td>
            <td class="px-4 py-3 text-center"><span class="achievement-level-badge ${level.cls}">${level.icon} ${level.label}</span></td>
            <td class="px-4 py-3 text-right text-sm font-semibold text-slate-600">Rp ${Math.round(item.salesLY || 0).toLocaleString('id-ID')}</td>
            <td class="px-4 py-3 text-center text-sm font-black ${sssgCls}">${sssg.toFixed(2)}%</td>
            <td class="px-4 py-3 text-center text-sm font-black ${projCls}">${proj.toFixed(2)}%</td>
        </tr>`;
    }).join('');
    document.dispatchEvent(new Event('salesTableRendered'));
}

/**
 * Bangun isi sel "MTD Sales" untuk mode banding (Poin 3): angka Submission
 * & Official ditumpuk dalam SATU sel yang sama (tidak menambah kolom baru
 * sama sekali), plus selisih (Δ) berwarna. Kalau salah satu sisi tidak
 * ditemukan padanannya (mis. toko baru), tampilkan "-" dan delta diabaikan.
 */
function buildMtdSalesCompareCell_(item) {
    const pair = getMtdSalesComparisonPair_(item);
    const subVal = pair.submission, offVal = pair.official;
    const hasBoth = subVal !== null && offVal !== null;
    const delta = hasBoth ? (offVal - subVal) : null;
    const deltaPct = hasBoth && subVal !== 0 ? (delta / subVal * 100) : null;
    const deltaCls = delta === null ? 'text-slate-400' : (delta === 0 ? 'text-slate-500' : (delta > 0 ? 'text-emerald-600' : 'text-rose-500'));
    const deltaLabel = delta === null
        ? 'Data tidak lengkap'
        : `${delta >= 0 ? '+' : '-'}Rp ${Math.abs(Math.round(delta)).toLocaleString('id-ID')}${deltaPct !== null ? ' (' + (deltaPct >= 0 ? '+' : '') + deltaPct.toFixed(1) + '%)' : ''}`;

    return `
        <div class="text-right leading-tight">
            <p class="text-[9px] font-bold text-slate-400 uppercase">Submission</p>
            <p class="text-xs font-bold text-slate-700">${subVal !== null ? 'Rp ' + Math.round(subVal).toLocaleString('id-ID') : '-'}</p>
            <p class="text-[9px] font-bold text-slate-400 uppercase mt-1">Official</p>
            <p class="text-xs font-bold text-slate-700">${offVal !== null ? 'Rp ' + Math.round(offVal).toLocaleString('id-ID') : '-'}</p>
            <p class="text-[10px] font-black ${deltaCls} mt-1">${deltaLabel}</p>
        </div>
    `;
}
/* ==========================================================================
   8. MODAL HANDLER & UPLOAD PDF OFFICIAL IT REPORT
   ========================================================================== */
window.openUploadPdfModal = function() {
    if (document.body.dataset.role !== 'admin') return;
    const modal = document.getElementById('uploadPdfModal');
    if (modal) modal.classList.remove('hidden');
    
    const input = document.getElementById('officialPdfInput');
    if (input) input.value = '';
    
    const display = document.getElementById('pdfFileNameDisplay');
    if (display) display.textContent = "Klik atau seret file .PDF laporan ke sini (boleh lebih dari 1)";
    
    const progContainer = document.getElementById('uploadProgressContainer');
    if (progContainer) progContainer.classList.add('hidden');
    
    const statusBox = document.getElementById('pdfUploadStatus');
    if (statusBox) statusBox.classList.add('hidden');
    
    const btnSubmit = document.getElementById('btnSubmitPdf');
    if (btnSubmit) btnSubmit.disabled = false;
    
    const btnText = document.getElementById('btnSubmitText');
    if (btnText) btnText.textContent = "Proses Upload";

    const dateInput = document.getElementById('officialReportDate');
    if (dateInput) dateInput.value = new Date().toISOString().split('T')[0];
    
    if (typeof lucide !== 'undefined') lucide.createIcons();
};

window.closeUploadPdfModal = function() {
    const modal = document.getElementById('uploadPdfModal');
    if (modal) modal.classList.add('hidden');
};

window.previewPdfSelection = function(input) {
    const display = document.getElementById('pdfFileNameDisplay');
    if (!display) return;

    const files = (input && input.files) ? Array.from(input.files) : [];
    if (files.length === 0) {
        display.textContent = "Klik atau seret file .PDF laporan ke sini (boleh lebih dari 1)";
        return;
    }
    if (files.length === 1) {
        display.textContent = `📄 File terpilih: ${files[0].name}`;
        return;
    }
    // Multi-file: tampilkan jumlah + daftar nama, dipotong kalau kebanyakan
    // supaya tidak merusak layout modal.
    const names = files.map(f => f.name);
    const preview = names.length > 4
        ? names.slice(0, 4).join(', ') + `, dan ${names.length - 4} lainnya`
        : names.join(', ');
    display.textContent = `📄 ${files.length} file terpilih: ${preview}`;
};

/**
 * Helper: Membaca file PDF dan mengonversinya ke format Data URL (Base64)
 * agar backend Google Apps Script dapat melakukan parsing, konversi,
 * lookup ke sheet DATA_STORE berdasarkan Store Code (Kolom A), 
 * dan menyimpan hasilnya ke Google Sheet Master.
 */
function readFileAsDataURL_(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve(e.target.result);
        reader.onerror = () => reject(new Error("Gagal membaca file dari perangkat."));
        reader.readAsDataURL(file);
    });
}

/* ==========================================================================
   8b. PEMECAH PDF OTOMATIS UNTUK LAPORAN BESAR (mis. rekap bulanan)
   --------------------------------------------------------------------------
   Backend membaca teks PDF lewat konversi ke Google Docs, yang punya batas
   keras ~1 juta karakter per dokumen. PDF laporan harian (±50 halaman)
   jauh di bawah itu, tapi PDF bulanan bisa 1000+ halaman dan berjuta-juta
   karakter -> konversi gagal/kepotong diam-diam kalau dikirim utuh.
   Solusinya: PDF dipecah di sini (browser) jadi beberapa bagian berukuran
   aman pakai pdf-lib (pustaka PDF yang sudah teruji luas), lalu setiap
   bagian diunggah berurutan ke endpoint yang sama seperti biasa. Backend
   punya pengecekan anti-duplikat (Store Code + Tanggal), jadi proses ini
   aman diulang kalau salah satu bagian gagal di tengah jalan.
   ========================================================================== */
const PDF_CHUNK_MAX_PAGES = 150; // ≈770rb karakter/chunk, aman di bawah batas ~1 juta Google Docs

function loadPdfLibScript_() {
    return new Promise((resolve, reject) => {
        if (window.PDFLib) return resolve(window.PDFLib);
        const existing = document.querySelector('script[data-pdf-lib]');
        if (existing) {
            existing.addEventListener('load', () => resolve(window.PDFLib));
            existing.addEventListener('error', () => reject(new Error("Gagal memuat pustaka pemecah PDF (pdf-lib).")));
            return;
        }
        const script = document.createElement('script');
        script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js';
        script.dataset.pdfLib = "true";
        script.onload = () => resolve(window.PDFLib);
        script.onerror = () => reject(new Error("Gagal memuat pustaka pemecah PDF (pdf-lib). Periksa koneksi internet."));
        document.head.appendChild(script);
    });
}

/**
 * Cek jumlah halaman PDF; kalau melebihi PDF_CHUNK_MAX_PAGES, pecah jadi
 * beberapa PDF terpisah (masing-masing maks PDF_CHUNK_MAX_PAGES halaman).
 * Kalau file cukup kecil, `chunks` dikembalikan null (tidak perlu dipecah,
 * upload berjalan seperti biasa 1x request).
 */
async function splitPdfIntoChunks_(file) {
    const { PDFDocument } = await loadPdfLibScript_();
    const arrayBuffer = await file.arrayBuffer();
    const srcDoc = await PDFDocument.load(arrayBuffer, { updateMetadata: false });
    const totalPages = srcDoc.getPageCount();

    if (totalPages <= PDF_CHUNK_MAX_PAGES) {
        return { totalPages, chunks: null };
    }

    const chunks = [];
    const numChunks = Math.ceil(totalPages / PDF_CHUNK_MAX_PAGES);
    for (let i = 0; i < numChunks; i++) {
        const startPage = i * PDF_CHUNK_MAX_PAGES;
        const endPage = Math.min(startPage + PDF_CHUNK_MAX_PAGES, totalPages);
        const pageIndices = [];
        for (let p = startPage; p < endPage; p++) pageIndices.push(p);

        const newDoc = await PDFDocument.create();
        const copiedPages = await newDoc.copyPages(srcDoc, pageIndices);
        copiedPages.forEach(pg => newDoc.addPage(pg));
        const bytes = await newDoc.save();

        chunks.push({ index: i + 1, total: numChunks, startPage: startPage + 1, endPage, bytes });
    }
    return { totalPages, chunks };
}

/** Konversi Uint8Array (hasil pdf-lib) jadi Data URL base64, batch per 32KB
 *  supaya tidak overflow call stack untuk file yang cukup besar. */
function pdfBytesToDataURL_(bytes) {
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
    }
    return `data:application/pdf;base64,${btoa(binary)}`;
}

/* ==========================================================================
   8c. PEMBACA PDF LANGSUNG DI BROWSER (pdf.js) -- JALUR UTAMA
   --------------------------------------------------------------------------
   KENAPA: PDF TrxSales dibuat oleh "TExtraDevices": tiap sel (nomor urut,
   kode+desc, tanggal+gross, net, qty, ...) adalah objek teks TERPISAH yang
   dicetak dalam URUTAN ACAK, dan beberapa halaman punya array teks yang
   rusak. Konversi PDF -> teks lewat Google Docs (jalur lama) bergantung pada
   tebakan layout, sehingga ada toko yang kodenya/barisnya tidak ikut terbaca.

   CARA KERJA: pdf.js memberi setiap sel BESERTA koordinat x,y-nya. Tiap baris
   data ditandai oleh sel nomor urut ("10967)") di sisi kiri; semua sel lain
   yang sejajar (y sama) di kanannya diurutkan berdasarkan x -> baris rapi,
   tidak peduli urutan objek teks di file. Hasilnya diaudit: nomor urut harus
   lengkap 1..N tanpa celah, tiap baris harus punya 12 sel yang bentuknya sah.
   Yang lolos dikirim ke backend (action UPLOAD_ROWS_OFFICIAL) per batch.

   Kalau pdf.js gagal dimuat/dibaca atau tidak menemukan satu pun baris, upload
   otomatis memakai jalur lama (pemecahan PDF + konversi Google Docs).
   ========================================================================== */
const PDFJS_VERSION = '3.11.174';
const PDFJS_SCRIPT_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/' + PDFJS_VERSION + '/pdf.min.js';
const PDFJS_WORKER_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/' + PDFJS_VERSION + '/pdf.worker.min.js';
const OFFICIAL_ROWS_BATCH_SIZE = 1500; // baris per kiriman ke backend (batas backend: 5000)

/* PDFJS-EXTRACT-BEGIN (bagian murni ini diuji otomatis terhadap PDF asli) */
const OFFICIAL_ROW_Y_TOLERANCE = 5; // pt; jarak antar baris ±14pt, sel qty bergeser ±0,75pt
const OFFICIAL_SEQ_RE = /^(\d{1,7})\)(.*)$/;
const OFFICIAL_CODE_RE = /^([A-Z]{2}\d{4})(.*)$/;
const OFFICIAL_DATE_RE = /^\d{2}\/\d{2}\/\d{4}$/;
const OFFICIAL_NUM_RE = /^-?\d[\d,]*$/;
// Sel setelah Desc: tanggal, 7 angka (gross, net, item disc, subtotal disc, item void, trans void, refund),
// terminal (teks, mis. ALL), lalu 3 angka (qty, trx count, trx average).
const OFFICIAL_CELLS_AFTER_DESC = 12;

/**
 * Susun baris-baris data dari sel-sel (item teks) SATU halaman.
 * items: [{ str, x, y }]. Mengembalikan { rows, bad }:
 *   rows: [{ seq, cells: [code, desc, tanggal, 7 angka, terminal, 3 angka] }]  (lolos validasi)
 *   bad:  [{ seq, why, preview }]  (nomor urut ada tapi isinya tidak sah)
 */
function officialRowsFromPageItems_(items) {
    const tol = OFFICIAL_ROW_Y_TOLERANCE;
    const toks = [];
    for (const it of items) {
        const raw = (it && typeof it.str === 'string') ? it.str.trim() : '';
        if (!raw) continue;
        raw.split(/\s+/).forEach(w => toks.push({ s: w, x: it.x, y: it.y }));
    }

    const anchors = [];
    toks.forEach((t, idx) => {
        const m = OFFICIAL_SEQ_RE.exec(t.s);
        if (m) anchors.push({ idx, seq: parseInt(m[1], 10), rest: m[2], x: t.x, y: t.y });
    });

    const rows = [];
    const bad = [];
    anchors.forEach(a => {
        // Kalau ada beberapa kolom per halaman, batas kanan baris = nomor urut berikutnya di y yang sama.
        let nextX = Infinity;
        anchors.forEach(b => {
            if (b !== a && Math.abs(b.y - a.y) <= tol && b.x > a.x + 1 && b.x < nextX) nextX = b.x;
        });

        const rowToks = [];
        toks.forEach((t, idx) => {
            if (idx === a.idx) return;
            if (Math.abs(t.y - a.y) <= tol && t.x >= a.x - 1 && t.x < nextX - 1) rowToks.push({ s: t.s, x: t.x, idx });
        });
        rowToks.sort((p, q) => (p.x - q.x) || (p.idx - q.idx));

        const cells = (a.rest ? [a.rest] : []).concat(rowToks.map(t => t.s));
        const preview = cells.slice(0, 16).join(' ');

        const cm = OFFICIAL_CODE_RE.exec(cells[0] || '');
        if (!cm) { bad.push({ seq: a.seq, why: 'kode toko tidak ditemukan', preview }); return; }
        const code = cm[1];
        let desc, rest;
        if (cm[2]) { desc = cm[2]; rest = cells.slice(1); }          // kode & desc menempel (mis. GD6001TSMC)
        else if (OFFICIAL_DATE_RE.test(cells[1] || '')) { desc = ''; rest = cells.slice(1); } // desc tak terbaca; backend memakai nama dari DATA_STORE, jadi aman
        else { desc = cells[1] || ''; rest = cells.slice(2); }

        let why = '';
        if (rest.length !== OFFICIAL_CELLS_AFTER_DESC) why = 'jumlah sel ' + rest.length + ' (seharusnya ' + OFFICIAL_CELLS_AFTER_DESC + ')';
        else if (!OFFICIAL_DATE_RE.test(rest[0])) why = 'tanggal tidak sah: ' + rest[0];
        else {
            const numIdx = [1, 2, 3, 4, 5, 6, 7, 9, 10, 11];
            const badNum = numIdx.find(i => !OFFICIAL_NUM_RE.test(rest[i]));
            if (badNum !== undefined) why = 'angka tidak sah di sel ke-' + (badNum + 1) + ': ' + rest[badNum];
        }
        if (why) { bad.push({ seq: a.seq, why, preview }); return; }

        rows.push({ seq: a.seq, cells: [code, desc].concat(rest) });
    });

    return { rows, bad };
}

/**
 * Audit kelengkapan satu file: nomor urut harus 1..N tanpa celah/dobel.
 * seqsSeen = SEMUA nomor urut yang terlihat (termasuk baris yang isinya tidak sah),
 * sehingga celah berarti sel nomor urut itu sendiri tidak terbaca.
 */
function auditOfficialRows_(rows, bad) {
    const seen = new Map();
    rows.forEach(r => seen.set(r.seq, (seen.get(r.seq) || 0) + 1));
    bad.forEach(b => seen.set(b.seq, (seen.get(b.seq) || 0) + 1));
    let maxSeq = 0;
    seen.forEach((_, k) => { if (k > maxSeq) maxSeq = k; });
    const missingSeq = [];
    for (let n = 1; n <= maxSeq; n++) if (!seen.has(n)) missingSeq.push(n);
    const duplicateSeq = [];
    seen.forEach((c, k) => { if (c > 1) duplicateSeq.push(k); });
    const stores = new Set(rows.map(r => r.cells[0]));
    return {
        validRows: rows.length,
        badRows: bad.length,
        maxSeq,
        missingSeq,
        duplicateSeq,
        storeCount: stores.size,
        complete: missingSeq.length === 0 && duplicateSeq.length === 0 && bad.length === 0 && rows.length === maxSeq
    };
}
/* PDFJS-EXTRACT-END */

let pdfJsLoadPromise_ = null;

/** Muat pdf.js (UMD) + worker. Worker diambil lewat fetch -> blob supaya lolos aturan cross-origin Worker. */
function loadPdfJsScript_() {
    if (pdfJsLoadPromise_) return pdfJsLoadPromise_;
    pdfJsLoadPromise_ = new Promise((resolve, reject) => {
        const finish = async () => {
            try {
                const lib = window.pdfjsLib;
                if (!lib) throw new Error("pdf.js tidak tersedia setelah dimuat.");
                try {
                    const res = await fetch(PDFJS_WORKER_URL);
                    if (!res.ok) throw new Error('HTTP ' + res.status);
                    const blob = new Blob([await res.text()], { type: 'text/javascript' });
                    lib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(blob);
                } catch (workerErr) {
                    lib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;
                }
                resolve(lib);
            } catch (e) {
                pdfJsLoadPromise_ = null;
                reject(e);
            }
        };
        if (window.pdfjsLib) { finish(); return; }
        const script = document.createElement('script');
        script.src = PDFJS_SCRIPT_URL;
        script.dataset.pdfjs = 'true';
        script.onload = finish;
        script.onerror = () => {
            pdfJsLoadPromise_ = null;
            reject(new Error("Gagal memuat pustaka pembaca PDF (pdf.js). Periksa koneksi internet."));
        };
        document.head.appendChild(script);
    });
    return pdfJsLoadPromise_;
}

/**
 * Baca SEMUA halaman PDF lewat pdf.js, susun baris per halaman, lalu audit.
 * onProgress(halamanSelesai, totalHalaman) dipanggil berkala.
 */
async function extractOfficialRowsFromPdf_(file, onProgress) {
    const pdfjsLib = await loadPdfJsScript_();
    const data = new Uint8Array(await file.arrayBuffer());
    const doc = await pdfjsLib.getDocument({ data }).promise;
    const totalPages = doc.numPages;
    const rows = [];
    const bad = [];
    try {
        for (let p = 1; p <= totalPages; p++) {
            const page = await doc.getPage(p);
            const tc = await page.getTextContent();
            const items = [];
            for (const i of tc.items) {
                if (typeof i.str === 'string') items.push({ str: i.str, x: i.transform[4], y: i.transform[5] });
            }
            const res = officialRowsFromPageItems_(items);
            res.rows.forEach(r => { r.page = p; rows.push(r); });
            res.bad.forEach(b => { b.page = p; bad.push(b); });
            page.cleanup();
            if (onProgress && (p % 20 === 0 || p === totalPages)) onProgress(p, totalPages);
        }
    } finally {
        try { await doc.destroy(); } catch (e) { /* abaikan */ }
    }
    return { totalPages, rows, bad, audit: auditOfficialRows_(rows, bad) };
}

/** Ringkas daftar nomor untuk pesan: "12, 13, 14 ... (+37 lagi)". */
function summarizeNumberList_(list, max) {
    const limit = max || 8;
    if (list.length <= limit) return list.join(', ');
    return list.slice(0, limit).join(', ') + ' ... (+' + (list.length - limit) + ' lagi)';
}

/** Kirim satu payload (jenis action apa pun) ke backend dan validasi hasilnya. */
async function postOfficialPayload_(payload) {
    const response = await fetch(WEB_APP_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload)
    });

    if (!response.ok) {
        throw new Error(`Server merespons dengan status HTTP ${response.status}. Periksa deployment Web App GAS.`);
    }

    const rawText = await response.text();
    let result;
    try {
        result = JSON.parse(rawText);
    } catch (parseErr) {
        throw new Error("Respons server bukan JSON yang valid. Cuplikan: " + rawText.slice(0, 120));
    }

    if (!result.success) {
        const stageLabel = result.stage ? ` [tahap: ${result.stage}]` : '';
        throw new Error((result.message || "Gagal memproses data di Google Sheet.") + stageLabel);
    }

    return result;
}

/** Kirim satu payload PDF (utuh atau 1 chunk) ke backend -- JALUR CADANGAN (konversi Google Docs). */
async function uploadPdfPayload_(fileName, dataUrl, reportDate, extraMeta) {
    const payload = Object.assign({
        action: "UPLOAD_PDF_OFFICIAL",
        fileName,
        fileData: dataUrl,
        reportDate,
        gidDataStore: "1124553459",
        gidOfficialReport: "1129267198"
    }, extraMeta || {});
    return postOfficialPayload_(payload);
}

window.submitOfficialPdf = async function() {
    const input = document.getElementById('officialPdfInput');
    const dateInput = document.getElementById('officialReportDate');
    const statusBox = document.getElementById('pdfUploadStatus');
    const btnSubmit = document.getElementById('btnSubmitPdf');
    const btnText = document.getElementById('btnSubmitText');
    const progContainer = document.getElementById('uploadProgressContainer');
    const progressBar = document.getElementById('uploadProgressBar');
    const progressPct = document.getElementById('uploadProgressPct');
    const statusText = document.getElementById('uploadStatusText');

    const setProgress = (pct, label) => {
        if (progressBar) progressBar.style.width = `${pct}%`;
        if (progressPct) progressPct.textContent = `${pct}%`;
        if (statusText && label) statusText.textContent = label;
    };

    const showStatus = (isSuccess, message) => {
        if (!statusBox) return;
        statusBox.className = isSuccess
            ? "block text-center p-3 rounded-xl text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 mt-3"
            : "block text-center p-3 rounded-xl text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 mt-3";
        statusBox.textContent = message;
        statusBox.classList.remove('hidden');
    };

    if (!input || !input.files || input.files.length === 0) {
        alert("Silakan pilih file PDF terlebih dahulu!");
        return;
    }

    // MULTI-FILE: input sekarang ber-atribut `multiple`, jadi user bisa
    // memilih beberapa PDF sekaligus (mis. TrxSales Juli + Agustus). Semua
    // file diproses BERURUTAN (bukan paralel) supaya tidak menabrak batas
    // eksekusi/kuota Apps Script dan supaya LockService di backend tidak
    // terus-terusan bentrok. Setiap file tetap melewati pemecahan otomatis
    // per-chunk seperti sebelumnya kalau halamannya banyak.
    const files = Array.from(input.files);
    // Tanggal per-baris tetap diambil dari isi PDF itu sendiri (setiap baris
    // punya tanggalnya sendiri, penting untuk PDF bulanan yang mencakup
    // banyak tanggal sekaligus) — input ini cuma label/metadata untuk log.
    const reportDate = (dateInput && dateInput.value) ? dateInput.value : new Date().toISOString().split('T')[0];

    if (statusBox) statusBox.classList.add('hidden');
    if (progContainer) progContainer.classList.remove('hidden');
    if (btnSubmit) btnSubmit.disabled = true;
    if (btnText) btnText.textContent = "Mengunggah...";
    setProgress(5, "Memeriksa ukuran PDF...");

    try {
        // Satu batchId untuk SATU SESI upload, dipakai bersama oleh semua
        // file & semua chunk di sesi ini. Itu yang membuat riwayat di
        // UPLOAD_LOG bisa ditelusuri sebagai satu kesatuan walaupun terdiri
        // dari banyak baris log terpisah.
        const batchId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const aggregate = { count: 0, skippedCount: 0, duplicateCount: 0, updatedCount: 0, repeatedKeyCount: 0 };
        // Toko yang "hilang" di 1 chunk/1 file sangat mungkin justru ketemu
        // di chunk/file lain (laporan bulanan biasa mencakup ribuan toko
        // lintas cabang, tersebar di rentang halaman berbeda; dan sesi
        // multi-file bisa mencakup beberapa bulan sekaligus) — union
        // foundStoreCodes dari SEMUA file & chunk dulu, baru status hilang
        // dihitung di akhir, supaya tidak menyesatkan.
        const foundCodesUnion = new Set();
        let registeredStoreCodes = null;
        const perFileSummary = []; // ringkasan per file untuk pesan akhir

        const trackResult = (result) => {
            aggregate.count += result.count || 0;
            aggregate.skippedCount += result.skippedCount || 0;
            aggregate.duplicateCount += result.duplicateCount || 0;
            aggregate.updatedCount += result.updatedCount || 0;
            aggregate.repeatedKeyCount += result.repeatedKeyCount || 0;
            (result.foundStoreCodes || []).forEach(c => foundCodesUnion.add(c));
            if (!registeredStoreCodes && result.registeredStoreCodes) registeredStoreCodes = result.registeredStoreCodes;
        };

        // Proses file satu per satu, BERURUTAN. Progress bar dibagi rata
        // antar file: file ke-i menempati slot [base, base + span).
        const totalFiles = files.length;
        for (let fileIdx = 0; fileIdx < totalFiles; fileIdx++) {
            const file = files[fileIdx];
            const fileIndex = fileIdx + 1;
            const base = Math.round((fileIdx / totalFiles) * 95);
            const span = Math.round((1 / totalFiles) * 95);
            const filePrefix = totalFiles > 1 ? `[File ${fileIndex}/${totalFiles}] ` : '';

            setProgress(base + 2, `${filePrefix}Memeriksa ukuran PDF...`);

            // 1) JALUR UTAMA: baca PDF langsung di browser (pdf.js, berbasis koordinat sel)
            //    -> audit nomor urut 1..N -> kirim BARIS (bukan file) per batch ke backend.
            //    Tidak ada konversi Google Docs, tidak ada batas 1 juta karakter, tidak ada
            //    pemecahan PDF. Kalau gagal/tidak menemukan baris -> jalur lama di bawah.
            let direct = null;
            try {
                setProgress(base + 2, `${filePrefix}Membaca PDF langsung...`);
                direct = await extractOfficialRowsFromPdf_(file, (done, total) => {
                    setProgress(base + Math.round(span * 0.45 * (done / total)), `${filePrefix}Membaca halaman ${done}/${total}...`);
                });
            } catch (directErr) {
                console.warn("Pembacaan langsung PDF gagal, memakai jalur konversi Google Docs:", directErr);
                direct = null;
            }
            const useDirect = !!(direct && direct.rows.length > 0);

            let splitInfo = { totalPages: direct ? direct.totalPages : null, chunks: null };
            let batchesUsed = 1;
            let reconcile = null;
            const before = {
                count: aggregate.count, updated: aggregate.updatedCount, dup: aggregate.duplicateCount,
                skipped: aggregate.skippedCount, repeated: aggregate.repeatedKeyCount
            };

            if (useDirect) {
                const totalBatches = Math.ceil(direct.rows.length / OFFICIAL_ROWS_BATCH_SIZE);
                batchesUsed = totalBatches;
                for (let b = 0; b < totalBatches; b++) {
                    const startIdx = b * OFFICIAL_ROWS_BATCH_SIZE;
                    const slice = direct.rows.slice(startIdx, startIdx + OFFICIAL_ROWS_BATCH_SIZE);
                    const pct = base + Math.round(span * (0.45 + 0.55 * ((b + 1) / totalBatches)));
                    setProgress(pct, `${filePrefix}Mengirim baris ${startIdx + 1}-${startIdx + slice.length} dari ${direct.rows.length} (kiriman ${b + 1}/${totalBatches})...`);
                    const result = await postOfficialPayload_({
                        action: "UPLOAD_ROWS_OFFICIAL",
                        fileName: `${file.name} (baris ${startIdx + 1}-${startIdx + slice.length})`,
                        rows: slice.map(r => r.cells),
                        reportDate,
                        gidDataStore: "1124553459",
                        gidOfficialReport: "1129267198",
                        batchId, chunkIndex: b + 1, totalChunks: totalBatches, fileIndex, totalFiles
                    });
                    trackResult(result);
                }
                // Rekonsiliasi: setiap baris yang dikirim HARUS tercatat sebagai salah satu dari
                // sukses / diperbarui / duplikat / dilewati (toko tak terdaftar) / kunci kembar.
                const accounted = (aggregate.count - before.count) + (aggregate.updatedCount - before.updated)
                    + (aggregate.duplicateCount - before.dup) + (aggregate.skippedCount - before.skipped)
                    + (aggregate.repeatedKeyCount - before.repeated);
                reconcile = { sent: direct.rows.length, accounted, ok: accounted === direct.rows.length };
            } else {
                // 2) JALUR CADANGAN (lama): pecah PDF di browser + konversi Google Docs di backend.
                //    Cek jumlah halaman & pecah otomatis kalau terlalu besar untuk 1x konversi.
                try {
                    splitInfo = await splitPdfIntoChunks_(file);
                } catch (splitErr) {
                    console.warn("Gagal memeriksa/memecah PDF, lanjut sebagai upload tunggal:", splitErr);
                    splitInfo = { totalPages: null, chunks: null };
                }

                if (!splitInfo.chunks) {
                    // File cukup kecil (atau pdf-lib gagal dimuat) -> upload langsung, 1 request.
                    setProgress(base + Math.round(span * 0.3), `${filePrefix}Membaca dan mengirim file PDF...`);
                    const base64Content = await readFileAsDataURL_(file);
                    setProgress(base + Math.round(span * 0.6), `${filePrefix}Lookup Store Code dan menyimpan ke Master...`);
                    const result = await uploadPdfPayload_(file.name, base64Content, reportDate, {
                        batchId, chunkIndex: 1, totalChunks: 1, fileIndex, totalFiles
                    });
                    trackResult(result);
                } else {
                    // File besar (mis. laporan bulanan) -> otomatis dipecah jadi
                    // beberapa bagian dan diunggah berurutan. Aman diulang kalau
                    // gagal di tengah: anti-duplikat Store Code + Tanggal di
                    // backend otomatis melewati data yang sudah berhasil masuk.
                    const total = splitInfo.chunks.length;
                    for (const chunk of splitInfo.chunks) {
                        const pct = base + Math.round((chunk.index / total) * span);
                        setProgress(pct, `${filePrefix}Mengunggah bagian ${chunk.index}/${total} (halaman ${chunk.startPage}-${chunk.endPage})...`);

                        const dataUrl = pdfBytesToDataURL_(chunk.bytes);
                        const chunkFileName = `${file.name} (hal ${chunk.startPage}-${chunk.endPage})`;
                        const result = await uploadPdfPayload_(chunkFileName, dataUrl, reportDate, {
                            batchId, chunkIndex: chunk.index, totalChunks: total, fileIndex, totalFiles
                        });
                        trackResult(result);
                    }
                }
            }

            perFileSummary.push({
                name: file.name,
                pages: splitInfo.totalPages,
                chunks: useDirect ? batchesUsed : (splitInfo.chunks ? splitInfo.chunks.length : 1),
                mode: useDirect ? 'direct' : 'docs',
                audit: useDirect ? direct.audit : null,
                bad: useDirect ? direct.bad : [],
                reconcile,
                inserted: aggregate.count - before.count,
                updated: aggregate.updatedCount - before.updated,
                duplicates: aggregate.duplicateCount - before.dup
            });
        }

        setProgress(100, "Selesai!");

        const parts = [`${aggregate.count} baris data berhasil disimpan ke Master`];
        if (aggregate.updatedCount > 0) parts.push(`${aggregate.updatedCount} baris diperbarui (data berubah dari sebelumnya)`);
        if (aggregate.duplicateCount > 0) parts.push(`${aggregate.duplicateCount} duplikat dilewati (data identik)`);
        if (aggregate.skippedCount > 0) parts.push(`${aggregate.skippedCount} baris dilewati (kode toko tidak valid/tidak terdaftar)`);

        // Status hilang yang SEBENARNYA: toko terdaftar yang TIDAK ketemu
        // di SATUPUN file/chunk dari batch ini.
        if (registeredStoreCodes) {
            const trulyMissing = registeredStoreCodes.filter(c => !foundCodesUnion.has(c));
            if (trulyMissing.length > 0) {
                parts.push(`⚠️ ${trulyMissing.length} toko TIDAK ketemu di seluruh file: ${trulyMissing.join(', ')}`);
            }
        }

        let prefix = '';
        if (files.length > 1) {
            const detail = perFileSummary
                .map(s => `${s.name}${s.pages ? ` (${s.pages} hal${s.chunks > 1 ? `, ${s.chunks} ${s.mode === 'direct' ? 'kiriman' : 'bagian'}` : ''})` : ''}: +${s.inserted}`)
                .join(' | ');
            prefix = `${files.length} file diproses — ${detail}. `;
        } else if (perFileSummary[0] && perFileSummary[0].mode === 'docs' && perFileSummary[0].chunks > 1) {
            const s = perFileSummary[0];
            prefix = `PDF (${s.pages} halaman) otomatis dipecah jadi ${s.chunks} bagian. `;
        }

        // Hasil audit jalur "baca langsung": bukti bahwa SEMUA baris di PDF terbaca.
        const auditNotes = [];
        perFileSummary.forEach(sum => {
            if (sum.mode !== 'direct' || !sum.audit) return;
            const a = sum.audit;
            const tag = files.length > 1 ? `${sum.name}: ` : '';
            const recOk = !sum.reconcile || sum.reconcile.ok;
            if (a.complete && recOk) {
                auditNotes.push(`✅ ${tag}${a.validRows} baris terbaca & terverifikasi (nomor urut 1–${a.maxSeq} lengkap, ${a.storeCount} toko).`);
                return;
            }
            if (a.missingSeq.length) auditNotes.push(`⚠️ ${tag}${a.missingSeq.length} nomor urut tidak terbaca: ${summarizeNumberList_(a.missingSeq)}.`);
            if (a.duplicateSeq.length) auditNotes.push(`⚠️ ${tag}nomor urut ganda: ${summarizeNumberList_(a.duplicateSeq)}.`);
            if (sum.bad.length) auditNotes.push(`⚠️ ${tag}${sum.bad.length} baris tidak dikirim karena format tidak dikenali (no. ${summarizeNumberList_(sum.bad.map(x => x.seq))}; contoh: ${sum.bad[0].why}).`);
            if (!recOk) auditNotes.push(`⚠️ ${tag}rekonsiliasi tidak cocok: ${sum.reconcile.sent} baris dikirim, ${sum.reconcile.accounted} tercatat di backend.`);
        });

        const hasWarning = parts.concat(auditNotes).some(t => t.indexOf('⚠️') !== -1);
        showStatus(true, prefix + parts.join(', ') + '.' + (auditNotes.length ? ' ' + auditNotes.join(' ') : ''));
        if (btnText) btnText.textContent = "Berhasil Disimpan";

        const refreshOfficialIfActive = () => {
            if (typeof currentSalesSource !== 'undefined' && (currentSalesSource === 'OFFICIAL_IT' || currentSalesSource === 'OFFICIAL_IT_REPORT')) {
                fetchSalesData();
            }
        };
        if (hasWarning) {
            // Ada peringatan: jangan tutup modal otomatis, supaya pesannya sempat dibaca
            // (tutup manual lewat tombol Batal / X). Data tetap di-refresh sekarang.
            refreshOfficialIfActive();
            if (btnSubmit) btnSubmit.disabled = false;
        } else {
            setTimeout(() => {
                closeUploadPdfModal();
                refreshOfficialIfActive();
            }, 2200);
        }

    } catch (error) {
        console.error("Upload Error:", error);
        if (progContainer) progContainer.classList.add('hidden');
        showStatus(false, "Gagal: " + (error.message || "Terjadi kesalahan koneksi.") +
            " Aman untuk klik \"Coba Lagi\" — data yang sudah berhasil tersimpan tidak akan dobel " +
            "(sistem otomatis melewati Store Code + Tanggal yang sama).");
        if (btnSubmit) btnSubmit.disabled = false;
        if (btnText) btnText.textContent = "Coba Lagi";
    }
};
