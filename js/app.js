/* ==========================================================================
   1. KONFIGURASI API & DATA GLOBAL PORTAL
   ========================================================================== */
const API_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSLSxNv5RprtBuF1wZEylbpaO0hVA3M67_9-zdIrv5pX7lyKV1duYNfQKgcRIOD6_aATKTWjC3dSYyQ/pub?gid=119812050&single=true&output=csv';
let allFiles = []; 
let accessibleFiles = []; 
let currentPath = []; 
let currentViewLayout = 'grid'; 
let isSidebarCollapsed = false;
let pendingUrl = ''; 
let pendingPassword = '';

// Login diperiksa di backend/auth.gs (Apps Script). Daftar user TIDAK ada di kode.
// Isi dengan URL Web App auth (akhiran /exec) setelah deploy.
const AUTH_WEB_APP_URL = 'https://script.google.com/macros/s/AKfycbzhYQE332GrF29WtmOutpjQ-relOqbYiVSDQ_ic-whWSAuErJM28Xn5H7oOQ2k2ZpG5/exec';

/* ==========================================================================
   2. SISTEM NAVIGASI & SIDEBAR CONTROLLER
   ========================================================================== */
function toggleSidebarCollapse() {
    const sidebar=document.getElementById('sidebarMenu');
    const labels=document.querySelectorAll('.sidebar-text-element');
    const icon=document.getElementById('collapseBtnIcon');
    if(!sidebar)return;
    isSidebarCollapsed=!isSidebarCollapsed;
    sidebar.classList.toggle('sidebar-is-collapsed',isSidebarCollapsed);
    sidebar.classList.toggle('w-20',isSidebarCollapsed);
    sidebar.classList.toggle('w-64',!isSidebarCollapsed);
    labels.forEach(el=>{
        el.classList.toggle('sidebar-label-hidden',isSidebarCollapsed);
        el.setAttribute('aria-hidden',String(isSidebarCollapsed));
    });
    if(icon)icon.setAttribute('data-lucide',isSidebarCollapsed?'chevron-right':'chevron-left');
    if(typeof lucide!=='undefined')lucide.createIcons();
}

function toggleSidebarMobile() {
    const sidebar = document.getElementById('sidebarMenu');
    const backdrop = document.getElementById('sidebarBackdrop');
    sidebar.classList.toggle('-translate-x-full');
    backdrop.classList.toggle('hidden');
}

// Tutup (bukan toggle) sidebar di HP. Dipakai switchView: dulu memakai toggle,
// akibatnya sidebar justru TERBUKA saat halaman pertama kali dimuat di HP
// (state awalnya sudah tertutup) dan salah buka/tutup kalau pindah halaman
// lewat navigasi bawah. Menutup hanya kalau memang sedang terbuka.
function closeSidebarMobile() {
    const sidebar = document.getElementById('sidebarMenu');
    const backdrop = document.getElementById('sidebarBackdrop');
    if (sidebar) sidebar.classList.add('-translate-x-full');
    if (backdrop) backdrop.classList.add('hidden');
}

/* ==========================================================================
   3. PENGATUR MODAL AKSES EKSTERNAL BER-PASSWORD
   ========================================================================== */
function showPasswordModal(password, url) {
    pendingPassword = password;
    pendingUrl = url;
    document.getElementById('modalPasswordText').innerText = password;
    document.getElementById('copyBtnText').innerText = 'Copy';
    document.getElementById('passwordModal').classList.remove('hidden');
    lucide.createIcons();
}

function copyModalPassword() {
    navigator.clipboard.writeText(pendingPassword).then(() => {
        const btnText = document.getElementById('copyBtnText');
        btnText.innerText = 'Tersalin!';
        setTimeout(() => { btnText.innerText = 'Copy'; }, 2000);
    });
}

function confirmAndOpenLink() {
    document.getElementById('passwordModal').classList.add('hidden');
    if (pendingUrl) window.open(pendingUrl, '_blank');
}

function closePasswordModal() {
    document.getElementById('passwordModal').classList.add('hidden');
}

function openCekPengiriman(event) {
    event.preventDefault();
    showPasswordModal('jabarjatengjuara', 'https://www.jawara26.biz.id/2026/04/cek-pengiriman-barang-dm-candra.html');
}

function openCekBarcode(event) {
    event.preventDefault();
    showPasswordModal('cekskujawara', 'https://sku.jawara26.biz.id');
}

function openCekDataSKU(event) {
    event.preventDefault();
    showPasswordModal('cekdatasku', 'https://cari.jawara26.biz.id/');
}

/* ==========================================================================
   4. HANDBOOK ATTITUDE POP-UP & 4 PILIHAN BAHASA (EN, ID, SU, JV)
   ========================================================================== */
const attitudeTranslations = {
    en: "Remember that our handbook said : Attitude is more important than the past, than education, than money, than circumstances, than what people do or say. It is more important than appearance, giftedness or skill",
    id: "Ingatlah bahwa buku panduan kita mengatakan: Sikap jauh lebih penting daripada masa lalu, daripada pendidikan, daripada uang, daripada keadaan, daripada apa yang orang lakukan atau katakan. Sikap lebih penting daripada penampilan, bakat, atau keterampilan.",
    su: "Inget yén buku panduan urang nyarios: Sikap langkung penting tibatan emutan jaman baheula, tibatan pendidikan, tibatan artos, tibatan kaayaan, tibatan naon anu dilakukeun atanapi diucapkeun ku jalma. Éta langkung penting tibatan penampilan, bakat, atanapi katerampilan.",
    jv: "Elinga, jarene buku pandhuan kita: Sikap kuwi luwih penting tinimbang biyen, tinimbang sekolah, tinimbang dhuwit, tinimbang kahanan, utawa apa sing dilakoni lan diomongake wong liyo. Sikap kuwi luwih penting tinimbang penampilan, bakat, utawa keahlian."
};

function changeAttitudeLanguage(lang) {
    const textElement = document.getElementById('attitudeQuoteText');
    if (textElement && attitudeTranslations[lang]) {
        textElement.innerText = `"${attitudeTranslations[lang]}"`;
    }
}

function showAttitudeModal() {
    const modal = document.getElementById('attitudeModal');
    if (modal) {
        const select = document.getElementById('attitudeLangSelect');
        if (select) select.value = 'jv';
        changeAttitudeLanguage('jv');

        modal.classList.remove('hidden');
        lucide.createIcons();
    }
}

function closeAttitudeModal() {
    const modal = document.getElementById('attitudeModal');
    if (modal) {
        modal.classList.add('hidden');
    }
}

/* ==========================================================================
   5. FUNGSI MENAMPILKAN SAPAAN USER & ROLE STATIS DI KANAN ATAS
   ========================================================================== */
function renderLoggedInUser() {
    const displayEl = document.getElementById('userInfoDisplay');
    if (!displayEl) return;

    const loggedInUser = sessionStorage.getItem('portalUser') || 'User';
    const userRole = sessionStorage.getItem('portalRole') || 'Guest';

    displayEl.innerHTML = `
        <i data-lucide="user-check" class="w-4 h-4 text-amber-500 flex-shrink-0"></i>
        <span>Hi, <strong class="text-slate-800 capitalize">${loggedInUser}</strong> | Role Anda: <strong class="text-amber-600 uppercase">${userRole}</strong></span>
    `;
    lucide.createIcons();
}

/* ==========================================================================
   6. SISTEM PERPINDAHAN HALAMAN & OTORISASI GUEST / ROLE RESTRICTIONS
   ========================================================================== */
function applyGuestRestrictions() {
    document.body.dataset.role = (sessionStorage.getItem('portalRole') || '').toLowerCase();
    if (['staff', 'guest'].includes(sessionStorage.getItem('portalRole'))) document.getElementById('menu-audit')?.classList.add('hidden');
    const role = sessionStorage.getItem('portalRole');
    const hiddenForGuest = [
        'menu-home', 'menu-files', 'menu-monitoring-group', 'menu-dashboard', 'menu-sales',
        'menu-cek-pengiriman', 'menu-cek-barcode', 'menu-cek-sku', 'menu-maintenance', 'menu-superior-visit', 'menu-pengajuan-group', 'menu-rtm-center-group', 'menu-jawara-center-group'
    ];
    
    hiddenForGuest.forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            if (role === 'guest') el.classList.add('hidden');
            else el.classList.remove('hidden');
        }
    });

    const menuMonitoring = document.getElementById('menu-monitoring');
    if (menuMonitoring) {
        if (role === 'staff' || role === 'guest') {
            menuMonitoring.classList.add('hidden');
        } else {
            menuMonitoring.classList.remove('hidden');
        }
    }
}

function switchView(view) {
    sessionStorage.setItem('lastActiveView', view); 

    const allSections = ['home', 'files', 'dashboard', 'sales', 'damage', 'monitoring', 'audit', 'maintenance', 'ai-sop', 'itemize', 'fast-moving', 'pengajuan-sc', 'pengajuan-tf', 'stocktake', 'superior-visit'];
    allSections.forEach(id => {
        const el = document.getElementById('section-' + id);
        if(el) el.classList.add('hidden');
    });
              
    const standardButtons = ['home', 'files', 'dashboard', 'sales', 'damage', 'monitoring', 'audit', 'maintenance', 'ai-sop', 'stocktake', 'superior-visit'];
    standardButtons.forEach(id => {
        let btnId;
        if (id === 'damage') btnId = 'nav-damage';
        else if (id === 'monitoring') btnId = 'menu-monitoring';
        else if (id === 'ai-sop') btnId = 'menu-ai-sop';
        else btnId = 'menu-' + id;

        const btn = document.getElementById(btnId);
        
        if(btn) {
            // Reset semua kelas warna aktif sebelumnya
            btn.classList.remove('bg-amber-500', 'text-white', 'bg-slate-800/50', 'bg-[#39FF14]', 'text-slate-950', 'shadow-[0_0_20px_rgba(57,255,20,0.6)]');
            btn.classList.add('text-slate-400');
            
            const icon = btn.querySelector('i');
            if (icon && (id === 'damage' || id === 'monitoring')) icon.classList.remove('text-amber-500');
        }
    });

    const analyzeSubBtns = ['nav-itemize', 'nav-fast-moving'];
    analyzeSubBtns.forEach(btnId => {
        const btn = document.getElementById(btnId);
        if(btn) {
            btn.classList.remove('bg-amber-500', 'text-white');
            btn.classList.add('text-slate-400');
            const icon = btn.querySelector('i');
            if(icon) icon.classList.remove('text-amber-500');
        }
    });

    if (typeof pengajuanNavReset === "function") pengajuanNavReset();

    // Tombol induk "Monitoring" ikut menyala bila salah satu submenunya aktif.
    const monParent = document.getElementById('nav-monitoring-dropdown');
    if (monParent) {
        const aktif = ['dashboard', 'sales', 'audit', 'monitoring', 'stocktake'].includes(view);
        monParent.classList.toggle('bg-slate-800', aktif);
        monParent.classList.toggle('text-white', aktif);
        monParent.classList.toggle('text-slate-400', !aktif);
    }

    const title = document.getElementById('pageTitle');
    const fileTools = document.getElementById('fileTools');

    if (view === 'home') {
        document.getElementById('section-home')?.classList.remove('hidden');
        const homeBtn = document.getElementById('menu-home');
        if (homeBtn) {
            homeBtn.classList.remove('text-slate-400');
            homeBtn.classList.add('bg-amber-500', 'text-white');
        }
        title.innerText = "Beranda";
        if(fileTools) fileTools.classList.add('invisible');
        if (typeof loadHomeDashboard === "function") loadHomeDashboard();

    } else if (view === 'dashboard') {
        document.getElementById('section-dashboard').classList.remove('hidden');
        const btn = document.getElementById('menu-dashboard');
        btn.classList.remove('text-slate-400');
        btn.classList.add('bg-amber-500', 'text-white');
        title.innerText = "Performa UPT Dashboard";
        if(fileTools) fileTools.classList.add('invisible');
        if (typeof fetchDashboardData === "function") fetchDashboardData();
        
        setTimeout(() => {
            if (window.bmChartInstance && typeof window.bmChartInstance.update === 'function') {
                window.bmChartInstance.update();
            }
        }, 200);
        
    } else if (view === 'sales') {
        document.getElementById('section-sales').classList.remove('hidden');
        const btn = document.getElementById('menu-sales');
        btn.classList.remove('text-slate-400');
        btn.classList.add('bg-amber-500', 'text-white');
        title.innerText = "Sales Target Dashboard";
        if(fileTools) fileTools.classList.add('invisible');
        if (typeof fetchSalesData === "function") fetchSalesData();
        
        setTimeout(() => {
            if (window.salesTargetChartInstance && typeof window.salesTargetChartInstance.update === 'function') {
                window.salesTargetChartInstance.update();
            }
        }, 200);
        
    } else if (view === 'damage') {
        document.getElementById('section-damage').classList.remove('hidden');
        const btn = document.getElementById('nav-damage');
        btn.classList.remove('text-slate-400');
        btn.classList.add('bg-slate-800/50', 'text-white');
        
        const icon = btn.querySelector('i');
        if (icon) icon.classList.add('text-amber-500');
        
        title.innerText = "F003 Builder";
        if(fileTools) fileTools.classList.add('invisible');
        
    } else if (view === 'monitoring') {
        document.getElementById('section-monitoring').classList.remove('hidden');
        const monBtn = document.getElementById('menu-monitoring');
        if(monBtn) {
            monBtn.classList.remove('text-slate-400');
            monBtn.classList.add('bg-amber-500', 'text-white');
            const icon = monBtn.querySelector('i');
            if(icon) icon.classList.add('text-amber-500');
        }
        title.innerText = "Monitoring Progress Tugasan Rutin";
        if(fileTools) fileTools.classList.add('invisible');
        if (typeof fetchMonitoringData === "function") fetchMonitoringData();

    } else if (view === 'stocktake') {
        document.getElementById('section-stocktake')?.classList.remove('hidden');
        const stBtn = document.getElementById('menu-stocktake');
        if (stBtn) {
            stBtn.classList.remove('text-slate-400');
            stBtn.classList.add('bg-amber-500', 'text-white');
        }
        title.innerText = "Jadwal Stock Take 2027";
        if (fileTools) fileTools.classList.add('invisible');
        if (typeof window.loadStockTake === "function") window.loadStockTake();

    } else if (view === 'audit') {
        document.getElementById('section-audit')?.classList.remove('hidden');
        const auditBtn = document.getElementById('menu-audit');
        if (auditBtn) {
            auditBtn.classList.remove('text-slate-400');
            auditBtn.classList.add('bg-amber-500', 'text-white');
        }
        title.innerText = "Weekly Audit Control Center";
        if (fileTools) fileTools.classList.add('invisible');
        if (typeof window.muatAudit === "function") window.muatAudit();

    } else if (view === 'maintenance') {
        document.getElementById('section-maintenance')?.classList.remove('hidden');
        const mtBtn = document.getElementById('menu-maintenance');
        if (mtBtn) {
            mtBtn.classList.remove('text-slate-400');
            mtBtn.classList.add('bg-amber-500', 'text-white');
        }
        title.innerText = "Layout Toko - Maintenance Progress";
        if(fileTools) fileTools.classList.add('invisible');
        if (typeof loadMaintenance === "function") loadMaintenance();

    } else if (view === 'superior-visit') {
        document.getElementById('section-superior-visit')?.classList.remove('hidden');
        const svBtn = document.getElementById('menu-superior-visit');
        if (svBtn) {
            svBtn.classList.remove('text-slate-400');
            svBtn.classList.add('bg-amber-500', 'text-white');
        }
        title.innerText = "Superior Visit";
        if (fileTools) fileTools.classList.add('invisible');
        if (typeof window.loadSuperiorVisit === "function") window.loadSuperiorVisit();

    } else if (view === 'pengajuan-sc' || view === 'pengajuan-tf') {
        document.getElementById('section-' + view)?.classList.remove('hidden');
        if (typeof pengajuanNavActivate === "function") pengajuanNavActivate(view);
        title.innerText = (view === 'pengajuan-sc') ? "Pengajuan SC" : "Initiative TF";
        if(fileTools) fileTools.classList.add('invisible');
        if (typeof initPengajuan === "function") initPengajuan();

    } else if (view === 'ai-sop') {
        document.getElementById('section-ai-sop').classList.remove('hidden');
        const aiBtn = document.getElementById('menu-ai-sop');
        if(aiBtn) {
            aiBtn.classList.remove('text-slate-400');
            // KHUSUS MENU AI: Warna Hijau Monster Energy dengan Efek Glow Spesial
            aiBtn.classList.add('bg-[#39FF14]', 'text-slate-950', 'font-black', 'shadow-[0_0_20px_rgba(57,255,20,0.6)]', 'transition-all');
        }
        title.innerText = "S.W.I.F.T. — Standard Workflow & Instruction Fast Track";
        if(fileTools) fileTools.classList.add('invisible');

    } else if (view === 'itemize') {
        document.getElementById('section-itemize')?.classList.remove('hidden');
        const itemizeBtn = document.getElementById('nav-itemize');
        if(itemizeBtn) {
            itemizeBtn.classList.remove('text-slate-400');
            itemizeBtn.classList.add('bg-amber-500', 'text-white');
            const icon = itemizeBtn.querySelector('i');
            if(icon) icon.classList.add('text-amber-500');
        }
        title.innerText = "Itemize - Analisa Anomali Scan";
        if(fileTools) fileTools.classList.add('invisible');

    } else if (view === 'fast-moving') {
        document.getElementById('section-fast-moving')?.classList.remove('hidden');
        const fmBtn = document.getElementById('nav-fast-moving');
        if(fmBtn) {
            fmBtn.classList.remove('text-slate-400');
            fmBtn.classList.add('bg-amber-500', 'text-white');
            const icon = fmBtn.querySelector('i');
            if(icon) icon.classList.add('text-amber-500');
        }
        title.innerText = "Fast moving sku for TF";
        if(fileTools) fileTools.classList.add('invisible');

    } else if (view === 'files') {
        document.getElementById('section-files')?.classList.remove('hidden');
        const btn = document.getElementById('menu-files');
        if (btn) {
            btn.classList.remove('text-slate-400');
            btn.classList.add('bg-amber-500', 'text-white');
        }
        title.innerText = "File Manager";
        if (fileTools) fileTools.classList.remove('invisible');
    } else {
        // View tidak dikenal: kembali ke Beranda, bukan salah mengaktifkan File Manager.
        switchView('home');
        return;
    }

    if (typeof updateBottomNav === "function") updateBottomNav(view);
    if(window.innerWidth < 768) closeSidebarMobile();
}

/* ==========================================================================
   7. LOGIKA FILE MANAGER & DATA PARSING DARI GOOGLE SHEET
   ========================================================================== */
function parseCSV(text) {
    let lines = text.split('\n');
    let headers = lines[0].split(',').map(h => h.replace(/["\r]/g, "").trim());
    let result = [];
    for (let i = 1; i < lines.length; i++) {
        if (!lines[i]) continue;
        let row = []; let inQuotes = false; let currentStr = "";
        for (let char of lines[i]) {
            if (char === '"') { inQuotes = !inQuotes; } 
            else if (char === ',' && !inQuotes) { row.push(currentStr.trim()); currentStr = ""; } 
            else { currentStr += char; }
        }
        row.push(currentStr.trim()); let obj = {};
        headers.forEach((header, index) => { obj[header] = row[index] ? row[index].replace(/[\r"]/g, "") : ""; });
        result.push(obj);
    }
    return result;
}

async function fetchData() {
    try {
        const response = await fetch(API_URL);
        const csvText = await response.text();
        allFiles = parseCSV(csvText);
        filterAndRender(); 
    } catch (error) {
        console.error('Error:', error);
    }
}

function filterAndRender() {
    const loggedInUser = sessionStorage.getItem('portalUser') || localStorage.getItem('username') || '';
    accessibleFiles = allFiles.filter(file => {
        if (loggedInUser === 'admin') return true;
        const fileTargetUser = file.Username ? file.Username.trim().toLowerCase() : '';
        if (fileTargetUser === '') return true;
        if (fileTargetUser === 'abm') return loggedInUser.startsWith('abm') || loggedInUser.startsWith('bm');
        return (fileTargetUser === loggedInUser);
    });
    history.pushState({ pathDepth: 0 }, ""); 
    renderPortal();
}

function getIconByKategori(kategori, itemName = '') {
    const text = ((kategori || '') + ' ' + (itemName || '')).toLowerCase();
    if (text.includes('manpower') || text.includes('hr') || text.includes('karyawan') || text.includes('staff') || text.includes('team')) {
        return { name: 'users', bg: 'bg-indigo-50 text-indigo-600 border-indigo-100' };
    }
    if (text.includes('sales') || text.includes('monitoring') || text.includes('target') || text.includes('revenue') || text.includes('finance')) {
        return { name: 'trending-up', bg: 'bg-emerald-50 text-emerald-600 border-emerald-100' };
    }
    if (text.includes('damage') || text.includes('f003') || text.includes('rusak') || text.includes('retur')) {
        return { name: 'file-warning', bg: 'bg-rose-50 text-rose-600 border-rose-100' };
    }
    if (text.includes('excel') || text.includes('sheet') || text.includes('xls') || text.includes('rekap') || text.includes('template')) {
        return { name: 'file-spreadsheet', bg: 'bg-emerald-50 text-emerald-600 border-emerald-100' };
    }
    if (text.includes('pdf') || text.includes('sop') || text.includes('panduan') || text.includes('doc')) {
        return { name: 'file-text', bg: 'bg-rose-50 text-rose-600 border-rose-100' };
    }
    if (text.includes('folder') || text.includes('drive')) {
        return { name: 'folder-open', bg: 'bg-amber-50 text-amber-600 border-amber-100' };
    }
    return { name: 'folder', bg: 'bg-slate-50 text-slate-600 border-slate-200' };
}

function renderPortal() {
    const grid = document.getElementById('portalGrid');
    const noResults = document.getElementById('noResults');
    const searchTerm = document.getElementById('searchInput').value.toLowerCase();
    renderBreadcrumbs(); 
    grid.innerHTML = '';

    if (currentViewLayout === 'list') { 
        grid.className = "flex flex-col gap-3 w-full animate-[fadeIn_0.2s_ease-out]"; 
    } else { 
        grid.className = "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 animate-[fadeIn_0.3s_ease-out]"; 
    }

    if (searchTerm) {
        const filtered = accessibleFiles.filter(f => (f.Nama && f.Nama.toLowerCase().includes(searchTerm)));
        if(filtered.length === 0) { noResults.classList.remove('hidden'); return; }
        noResults.classList.add('hidden'); renderFilesOnly(filtered, grid); lucide.createIcons(); return;
    }

    const currentFolderStr = currentPath.join(' / ');
    let SubFolders = new Set(); let filesInThisFolder = [];

    accessibleFiles.forEach(file => {
        const itemFolderStr = file.Folder ? file.Folder.trim() : '';
        if (currentPath.length === 0) {
            if (!itemFolderStr) { filesInThisFolder.push(file); } else { SubFolders.add(itemFolderStr.split(' / ')[0]); }
        } else {
            if (itemFolderStr === currentFolderStr) { filesInThisFolder.push(file); } 
            else if (itemFolderStr.startsWith(currentFolderStr + ' / ')) {
                let remainder = itemFolderStr.substring((currentFolderStr + ' / ').length);
                SubFolders.add(remainder.split(' / ')[0]);
            }
        }
    });

    if (SubFolders.size === 0 && filesInThisFolder.length === 0) { noResults.classList.remove('hidden'); return; }
    noResults.classList.add('hidden');

    SubFolders.forEach(folderName => {
        if(!folderName) return;
        const folderIcon = getIconByKategori('', folderName);
        
        if (currentViewLayout === 'list') {
            grid.innerHTML += `<div onclick="navigateToFolder('${folderName}')" class="bg-white rounded-2xl border border-slate-200/60 p-4 flex items-center justify-between cursor-pointer hover:bg-amber-50/10 transition-all group"><div class="flex items-center gap-4"><div class="bg-amber-500/10 text-amber-600 p-2.5 rounded-xl flex items-center justify-center"><i data-lucide="folder" class="w-5 h-5 fill-current"></i></div><div><h3 class="font-extrabold text-slate-700 text-sm group-hover:text-amber-600 transition-colors">${folderName}</h3></div></div><i data-lucide="chevron-right" class="w-4 h-4 text-slate-300"></i></div>`;
        } else {
            grid.innerHTML += `<div onclick="navigateToFolder('${folderName}')" class="group bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-xs hover:shadow-md hover:border-amber-400/60 transition-all flex items-center gap-3 cursor-pointer">
                <div class="w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 group-hover:scale-105 ${folderIcon.bg}">
                    <i data-lucide="${folderIcon.name}" class="w-5 h-5"></i>
                </div>
                <div class="min-w-0 flex-1">
                    <h3 class="text-xs font-black text-slate-800 truncate group-hover:text-amber-600 transition-colors">${folderName}</h3>
                    <p class="text-[10px] text-slate-400 font-medium truncate mt-0.5">Folder Direktori</p>
                </div>
                <div class="text-slate-300 group-hover:text-amber-500 transition-colors">
                    <svg xmlns="http://www.w3.org/2000/svg" class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg>
                </div>
            </div>`;
        }
    });

    renderFilesOnly(filesInThisFolder, grid); lucide.createIcons();
}

function renderFilesOnly(files, container) {
    files.forEach(file => {
        if(!file.Nama) return; 
        const iconConf = getIconByKategori(file.Kategori, file.Nama);
        if (currentViewLayout === 'list') {
            container.innerHTML += `<div onclick="window.open('${file.Link || '#'}', '_blank')" class="bg-white rounded-2xl border border-slate-200/50 p-4 flex items-center justify-between cursor-pointer hover:bg-slate-50 transition-all group"><div class="flex items-center gap-4 text-left min-w-0 flex-1"><div class="${iconConf.bg} p-2.5 rounded-xl border flex items-center justify-center flex-shrink-0"><i data-lucide="${iconConf.name}" class="w-5 h-5"></i></div><div class="min-w-0 flex-1"><h3 class="text-sm font-extrabold text-slate-800 truncate group-hover:text-amber-600" title="${file.Nama}">${file.Nama}</h3></div></div><i data-lucide="external-link" class="w-4 h-4 text-slate-300"></i></div>`;
        } else {
            container.innerHTML += `<div onclick="window.open('${file.Link || '#'}', '_blank')" class="group bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-xs hover:shadow-md hover:border-amber-400/60 transition-all flex items-center gap-3 cursor-pointer relative">
                <div class="w-9 h-9 rounded-lg flex items-center justify-center border shrink-0 group-hover:scale-105 ${iconConf.bg}">
                    <i data-lucide="${iconConf.name}" class="w-5 h-5"></i>
                </div>
                <div class="min-w-0 flex-1">
                    <h3 class="text-xs font-black text-slate-800 truncate group-hover:text-amber-600 transition-colors" title="${file.Nama}">${file.Nama}</h3>
                    <p class="text-[10px] text-slate-400 font-medium truncate mt-0.5">${file.Kategori || 'Dokumen'}</p>
                </div>
                <div class="text-slate-300 group-hover:text-amber-500 transition-colors">
                    <svg xmlns="http://www.w3.org/2000/svg" class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg>
                </div>
            </div>`;
        }
    });
}

function renderBreadcrumbs() {
    const container = document.getElementById('breadcrumbs');
    let html = `<span class="cursor-pointer font-bold text-amber-600 hover:text-amber-700 flex items-center gap-1" onclick="jumpToBreadcrumb(-1)"><i data-lucide="home" class="w-3.5 h-3.5"></i> Home</span>`;
    currentPath.forEach((folder, index) => { html += ` <span class="text-slate-300"><i data-lucide="chevron-right" class="w-3.5 h-3.5"></i></span> <span class="cursor-pointer text-slate-500 font-semibold" onclick="jumpToBreadcrumb(${index})">${folder}</span>`; });
    container.innerHTML = html;
}

function navigateToFolder(name) { 
    currentPath.push(name); 
    history.pushState({ pathDepth: currentPath.length }, ""); 
    renderPortal(); 
}

function jumpToBreadcrumb(index) { 
    currentPath = currentPath.slice(0, index + 1); 
    history.pushState({ pathDepth: currentPath.length }, ""); 
    renderPortal(); 
}

function toggleViewLayout() {
    const icon = document.getElementById('viewToggleIcon');
    currentViewLayout = (currentViewLayout === 'grid') ? 'list' : 'grid';
    icon.setAttribute('data-lucide', currentViewLayout === 'grid' ? 'layout-list' : 'layout-grid');
    lucide.createIcons(); 
    renderPortal();
}

/* ==========================================================================
   8. SISTEM AUTENTIKASI & PENDENGAR AKSI EVENT LISTENERS
   ========================================================================== */
async function logoutPortal() {
    const token = sessionStorage.getItem('portalToken');
    if (token) { try { await panggilAuth({ action: 'logout', token }); } catch (e) { /* abaikan */ } }
    sessionStorage.clear();
    // Susunan card Beranda (per akun) harus bertahan setelah logout.
    const layouts = Object.keys(localStorage).filter(k => k.startsWith('portalHomeLayout_')).map(k => [k, localStorage.getItem(k)]);
    localStorage.clear();
    layouts.forEach(([k, v]) => localStorage.setItem(k, v));
    window.location.href = 'index.html';
}

async function panggilAuth(payload) {
    const res = await fetch(AUTH_WEB_APP_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
    });
    return res.json();
}

function tampilkanErrorLogin(pesan) {
    document.getElementById('loginErrorMsg').textContent = pesan;
    document.getElementById('loginError').classList.remove('hidden');
}

async function gantiPinWajib(token, pinLama) {
    // Sementara memakai prompt bawaan browser; bisa diganti form khusus nanti.
    while (true) {
        const baru = window.prompt('PIN Anda harus diganti. Masukkan PIN baru (6 digit angka):');
        if (baru === null) return false;
        const ulang = window.prompt('Ulangi PIN baru:');
        if (baru !== ulang) { alert('PIN tidak sama. Coba lagi.'); continue; }
        const hasil = await panggilAuth({ action: 'gantiPin', token, pinLama, pinBaru: baru.trim() });
        if (hasil.ok) return baru.trim();
        alert(hasil.error || 'Gagal mengganti PIN.');
        if (hasil.error && hasil.error.indexOf('PIN lama') !== -1) return false;
    }
}

document.getElementById('loginForm')?.addEventListener('submit', async function(e) {
    e.preventDefault();
    const inputUser = document.getElementById('usernameInput').value.trim().toLowerCase();
    const inputPin = document.getElementById('pinInput').value.trim();
    document.getElementById('loginError').classList.add('hidden');

    let data;
    try {
        data = await panggilAuth({ action: 'login', username: inputUser, pin: inputPin });
    } catch (err) {
        tampilkanErrorLogin('Tidak bisa terhubung ke server login. Coba lagi.');
        return;
    }
    if (!data.ok) {
        tampilkanErrorLogin(data.error || 'Login gagal.');
        document.getElementById('pinInput').value = '';
        return;
    }

    if (data.gantiPin) {
        const pinBaru = await gantiPinWajib(data.token, inputPin);
        if (pinBaru === false) {
            tampilkanErrorLogin('Anda harus mengganti PIN untuk melanjutkan. Login dibatalkan.');
            document.getElementById('pinInput').value = '';
            return;
        }
    }

    sessionStorage.setItem('portalToken', data.token);
    sessionStorage.setItem('portalLoggedIn', 'true');
    sessionStorage.setItem('portalUser', data.username);
    sessionStorage.setItem('portalRole', data.role);

    document.getElementById('loginOverlay').remove();
    document.getElementById('mainBody').classList.remove('overflow-hidden');

    renderLoggedInUser();
    applyGuestRestrictions();
    fetchData();
    if (typeof fetchMonitoringData === "function") fetchMonitoringData();

    showAttitudeModal();

    if (data.role === 'guest') switchView('damage');
    else switchView('home');
});

document.getElementById('searchInput')?.addEventListener('input', renderPortal);

window.addEventListener('popstate', function(event) {
    if (sessionStorage.getItem('portalLoggedIn') === 'true' && currentPath.length > 0) {
        currentPath.pop(); 
        renderPortal();
    }
});

document.addEventListener('DOMContentLoaded', () => {
    const overlay = document.getElementById('loginOverlay');
    const mainBody = document.getElementById('mainBody');
    const isLoggedIn = sessionStorage.getItem('portalLoggedIn');
    const role = sessionStorage.getItem('portalRole');

    const analyzeDropdownBtn = document.getElementById('nav-analyze-dropdown');
    const analyzeSubMenu = document.getElementById('analyzeSubMenu');
    const analyzeChevron = document.getElementById('analyzeChevron');

    const rtmDropdownBtn = document.getElementById('nav-rtm-dropdown');
    const rtmSubMenu = document.getElementById('rtmSubMenu');
    const rtmFlyout = document.getElementById('menu-rtm-center-group');
    if (rtmDropdownBtn && rtmSubMenu && rtmFlyout) {
        document.body.appendChild(rtmSubMenu);
        let rtmPinned = false;
        const positionRtmFlyout = () => {
            const rect = rtmDropdownBtn.getBoundingClientRect(), panelWidth = 220, panelHeight = rtmSubMenu.offsetHeight || 150, gap = 6;
            let left = rect.right + gap;
            if (left + panelWidth > window.innerWidth - 8) left = Math.max(8, rect.left - panelWidth - gap);
            rtmSubMenu.style.left = left + 'px';
            rtmSubMenu.style.top = Math.max(8, Math.min(rect.top, window.innerHeight - panelHeight - 8)) + 'px';
        };
        const setRtmFlyout = (open, pin = false) => {
            if (pin) rtmPinned = open;
            rtmSubMenu.classList.toggle('rtm-visible', open);
            rtmDropdownBtn.setAttribute('aria-expanded', String(open));
            if (open) positionRtmFlyout();
        };
        rtmDropdownBtn.addEventListener('mouseenter', () => { if (!rtmPinned) setRtmFlyout(true); });
        rtmDropdownBtn.addEventListener('focus', () => setRtmFlyout(true));
        rtmDropdownBtn.addEventListener('click', (event) => { event.preventDefault(); event.stopPropagation(); setRtmFlyout(!rtmPinned, true); });
        rtmSubMenu.addEventListener('mouseenter', () => setRtmFlyout(true));
        rtmSubMenu.addEventListener('mouseleave', () => { if (!rtmPinned) setRtmFlyout(false); });
        rtmDropdownBtn.addEventListener('mouseleave', (event) => { if (!rtmPinned && event.relatedTarget !== rtmSubMenu && !rtmSubMenu.contains(event.relatedTarget)) setRtmFlyout(false); });
        rtmSubMenu.addEventListener('click', (event) => { if (event.target.closest('a')) setRtmFlyout(false, true); });
        document.addEventListener('click', (event) => { if (!rtmFlyout.contains(event.target) && !rtmSubMenu.contains(event.target)) setRtmFlyout(false, true); });
        document.addEventListener('keydown', (event) => { if (event.key === 'Escape') setRtmFlyout(false, true); });
        window.addEventListener('resize', () => { if (rtmSubMenu.classList.contains('rtm-visible')) positionRtmFlyout(); });
        window.addEventListener('scroll', () => { if (rtmSubMenu.classList.contains('rtm-visible')) positionRtmFlyout(); }, true);
    }


    // JAWARA Center flyout: hover to preview, click to pin until outside click / Escape.
    const jawaraDropdownBtn = document.getElementById('nav-jawara-dropdown');
    const jawaraSubMenu = document.getElementById('jawaraSubMenu');
    const jawaraFlyout = document.getElementById('menu-jawara-center-group');
    if (jawaraDropdownBtn && jawaraSubMenu && jawaraFlyout) {
        document.body.appendChild(jawaraSubMenu);
        let jawaraPinned = false;
        const positionJawaraFlyout = () => {
            const rect = jawaraDropdownBtn.getBoundingClientRect(), panelWidth = 220, panelHeight = jawaraSubMenu.offsetHeight || 150, gap = 6;
            let left = rect.right + gap;
            if (left + panelWidth > window.innerWidth - 8) left = Math.max(8, rect.left - panelWidth - gap);
            jawaraSubMenu.style.left = left + 'px';
            jawaraSubMenu.style.top = Math.max(8, Math.min(rect.top, window.innerHeight - panelHeight - 8)) + 'px';
        };
        const setJawaraFlyout = (open, pin = false) => {
            if (pin) jawaraPinned = open;
            jawaraSubMenu.classList.toggle('rtm-visible', open);
            jawaraDropdownBtn.setAttribute('aria-expanded', String(open));
            if (open) positionJawaraFlyout();
        };
        jawaraDropdownBtn.addEventListener('mouseenter', () => { if (!jawaraPinned) setJawaraFlyout(true); });
        jawaraDropdownBtn.addEventListener('focus', () => setJawaraFlyout(true));
        jawaraDropdownBtn.addEventListener('click', (event) => { event.preventDefault(); event.stopPropagation(); setJawaraFlyout(!jawaraPinned, true); });
        jawaraSubMenu.addEventListener('mouseenter', () => setJawaraFlyout(true));
        jawaraSubMenu.addEventListener('mouseleave', () => { if (!jawaraPinned) setJawaraFlyout(false); });
        jawaraDropdownBtn.addEventListener('mouseleave', (event) => { if (!jawaraPinned && event.relatedTarget !== jawaraSubMenu && !jawaraSubMenu.contains(event.relatedTarget)) setJawaraFlyout(false); });
        jawaraSubMenu.addEventListener('click', (event) => { if (event.target.closest('a')) setJawaraFlyout(false, true); });
        document.addEventListener('click', (event) => { if (!jawaraFlyout.contains(event.target) && !jawaraSubMenu.contains(event.target)) setJawaraFlyout(false, true); });
        document.addEventListener('keydown', (event) => { if (event.key === 'Escape') setJawaraFlyout(false, true); });
        window.addEventListener('resize', () => { if (jawaraSubMenu.classList.contains('rtm-visible')) positionJawaraFlyout(); });
        window.addEventListener('scroll', () => { if (jawaraSubMenu.classList.contains('rtm-visible')) positionJawaraFlyout(); }, true);
    }

    // Monitoring flyout: perilaku sama dengan RTM / JAWARA Center.
    const monBtnGroup = document.getElementById('nav-monitoring-dropdown');
    const monSub = document.getElementById('monitoringSubMenu');
    const monFlyout = document.getElementById('menu-monitoring-group');
    if (monBtnGroup && monSub && monFlyout) {
        document.body.appendChild(monSub);
        let pinned = false;
        const posisi = () => {
            const rect = monBtnGroup.getBoundingClientRect(), lebar = 220, gap = 6;
            let left = rect.right + gap;
            if (left + lebar > window.innerWidth - 8) left = Math.max(8, rect.left - lebar - gap);
            monSub.style.left = left + 'px';
            monSub.style.top = Math.max(8, Math.min(rect.top, window.innerHeight - (monSub.offsetHeight || 190) - 8)) + 'px';
        };
        const buka = (open, pin = false) => {
            if (pin) pinned = open;
            monSub.classList.toggle('rtm-visible', open);
            monBtnGroup.setAttribute('aria-expanded', String(open));
            if (open) posisi();
        };
        monBtnGroup.addEventListener('mouseenter', () => { if (!pinned) buka(true); });
        monBtnGroup.addEventListener('focus', () => buka(true));
        monBtnGroup.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); buka(!pinned, true); });
        monBtnGroup.addEventListener('mouseleave', e => { if (!pinned && !monSub.contains(e.relatedTarget)) buka(false); });
        monSub.addEventListener('mouseenter', () => buka(true));
        monSub.addEventListener('mouseleave', () => { if (!pinned) buka(false); });
        monSub.addEventListener('click', e => { if (e.target.closest('button')) buka(false, true); });
        document.addEventListener('click', e => { if (!monFlyout.contains(e.target) && !monSub.contains(e.target)) buka(false, true); });
        document.addEventListener('keydown', e => { if (e.key === 'Escape') buka(false, true); });
        window.addEventListener('resize', () => { if (monSub.classList.contains('rtm-visible')) posisi(); });
        window.addEventListener('scroll', () => { if (monSub.classList.contains('rtm-visible')) posisi(); }, true);
    }

    if (analyzeDropdownBtn && analyzeSubMenu) {
        analyzeDropdownBtn.addEventListener('click', () => {
            analyzeSubMenu.classList.toggle('hidden');
            analyzeChevron.classList.toggle('rotate-180');
        });
    }

    if (isLoggedIn) {
        if (overlay) overlay.remove(); 
        if (mainBody) mainBody.classList.remove('overflow-hidden');
        
        renderLoggedInUser();
        applyGuestRestrictions();
        fetchData();

        const urlParams = new URLSearchParams(window.location.search);
        const requestedView = urlParams.get('view') || sessionStorage.getItem('lastActiveView') || (role === 'guest' ? 'damage' : 'home');
        
        // View yang tidak punya section (mis. ?view=salah atau sisa sessionStorage lama)
        // dulu membuat halaman kosong; sekarang jatuh ke Beranda.
        const viewExists = !!document.getElementById('section-' + requestedView);
        switchView(role === 'guest' ? 'damage' : (viewExists ? requestedView : 'home'));
    } else {
        if (overlay) overlay.classList.remove('hidden', 'opacity-0', 'pointer-events-none');
    }
});

/* Submenu di HP: flyout samping menutupi tombolnya sendiri, jadi dibuka sebagai accordion. */
(function () {
    const PASANGAN = { 'nav-pengajuan-dropdown': 'pengajuanSubMenu', 'nav-rtm-dropdown': 'rtmSubMenu', 'nav-jawara-dropdown': 'jawaraSubMenu', 'nav-monitoring-dropdown': 'monitoringSubMenu' };
    const hp = () => window.matchMedia('(max-width: 767px)').matches;
    ['mouseenter', 'mouseleave', 'focus', 'click'].forEach(jenis => window.addEventListener(jenis, e => {
        const btn = e.target instanceof Element && e.target.closest('button');
        const panel = btn && document.getElementById(PASANGAN[btn.id]);
        if (!panel) return;
        if (!hp()) {
            if (panel.classList.contains('mobile-open')) { panel.classList.remove('mobile-open'); document.body.appendChild(panel); }
            return;
        }
        e.stopImmediatePropagation();
        if (jenis !== 'click') return;
        e.preventDefault();
        btn.parentElement.appendChild(panel);
        btn.setAttribute('aria-expanded', String(panel.classList.toggle('mobile-open')));
    }, true));
})();
