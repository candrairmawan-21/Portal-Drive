/* ==========================================================================
   MODUL MONITORING TUGAS & INBOX (PREMIUM EXECUTIVE UI & FIXED ACCORDION STATE)
   ========================================================================== */
const MONITORING_API_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSLSxNv5RprtBuF1wZEylbpaO0hVA3M67_9-zdIrv5pX7lyKV1duYNfQKgcRIOD6_aATKTWjC3dSYyQ/pub?gid=1912450864&single=true&output=csv';
const LOG_API_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vRbZXekvj6nyo6N6zuniiKEpmWXiXN-i3oWLN3oJth83nN28ENCibYOFy_cFgx1_GvULPrBHUJVDrcO/pub?gid=2043519577&single=true&output=csv';
const UPDATE_API_URL = 'https://script.google.com/macros/s/AKfycbylA9zPOniiBscbANH-8jzjpEuEPM1yCF8hQFGUOCqnZYyr0xGwq7AqqPweeK6OSFHarw/exec';

let allMonitoringTasks = [];
let allTaskLogs = [];
let currentTaskFilter = 'today'; 
let monitoringInterval = null;

// Memori state untuk mencatat ID baris collapse yang sedang dibuka user agar tidak tertutup sendiri saat refresh
let openTaskAccordions = new Set();

// Daftar ABM & BM diambil dari tab Users lewat auth.gs (tidak ditulis di kode).
const SYSTEM_TEAM = [];
let teamLoadPromise = null;

// Selalu sinkronkan daftar anggota dari Auth saat data Monitoring dimuat.
// Cache lama tidak dijadikan sumber utama agar user yang dihapus segera hilang.
async function muatTim() {
    if (teamLoadPromise) return teamLoadPromise;

    const token = sessionStorage.getItem('portalToken');
    if (!token) return;

    teamLoadPromise = (async () => {
        try {
            const hasil = await panggilAuth({ action: 'tim', token });
            if (!hasil || !hasil.ok || !Array.isArray(hasil.tim)) {
                console.warn('Daftar tim Auth tidak dapat diperbarui; data terakhir dipertahankan.');
                return;
            }

            const timTerbaru = hasil.tim
                .map(u => ({
                    username: String(u.username || '').trim().toLowerCase(),
                    role: String(u.role || '').trim().toUpperCase(),
                    name: String(u.fullName || '').trim() || String(u.username || '').trim()
                }))
                .filter(u => u.username && (u.role === 'BM' || u.role === 'ABM'));

            timTerbaru.sort((x, y) => (x.role === 'BM' ? 0 : 1) - (y.role === 'BM' ? 0 : 1));

            SYSTEM_TEAM.splice(0, SYSTEM_TEAM.length, ...timTerbaru);
            sessionStorage.setItem('portalTim', JSON.stringify(timTerbaru));
        } catch (error) {
            console.error('Gagal mengambil daftar tim:', error);
        } finally {
            teamLoadPromise = null;
        }
    })();

    return teamLoadPromise;
}

// Parser CSV Aman (Mengatasi teks yang mengandung koma di dalam tanda kutip)
function parseCSV(text) {
    const lines = text.split('\n');
    if (lines.length === 0) return [];
    
    const headers = parseCSVLine(lines[0]);
    const result = [];
    
    for (let i = 1; i < lines.length; i++) {
        if (!lines[i].trim()) continue;
        const currentLine = parseCSVLine(lines[i]);
        const obj = {};
        for (let j = 0; j < headers.length; j++) {
            obj[headers[j].trim()] = currentLine[j] ? currentLine[j].trim() : '';
        }
        result.push(obj);
    }
    return result;
}

function parseCSVLine(text) {
    const result = [];
    let insideQuotes = false;
    let entry = '';
    
    for (let i = 0; i < text.length; i++) {
        let c = text[i];
        if (c === '"') {
            insideQuotes = !insideQuotes;
        } else if (c === ',' && !insideQuotes) {
            result.push(entry);
            entry = '';
        } else {
            entry += c;
        }
    }
    result.push(entry);
    return result.map(item => item.replace(/^"|"$/g, '').trim());
}

function getIndonesianDayIndex(dayName) {
    const map = { 'senin': 1, 'selasa': 2, 'rabu': 3, 'kamis': 4, 'jumat': 5, 'sabtu': 6, 'minggu': 7 };
    return map[(dayName || '').toLowerCase().trim()] || 0;
}

function getCurrentIndonesianDayIndex() {
    const d = new Date().getDay();
    return d === 0 ? 7 : d;
}

function getIndonesianDayName() {
    const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    return days[new Date().getDay()];
}

function getFormattedTimestamp() {
    const now = new Date();
    return `${now.toLocaleDateString('id-ID')} ${now.toLocaleTimeString('id-ID')}`;
}

function getCurrentWeekKey() {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + 4 - (d.getDay() || 7));
    const yearStart = new Date(d.getFullYear(), 0, 1);
    const weekNo = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
    return `${d.getFullYear()}-W${weekNo}`;
}

function checkAndResetWeeklyStatus() {
    const currentWeek = getCurrentWeekKey();
    const storedWeek = localStorage.getItem('portal_task_week');
    
    if (storedWeek !== currentWeek) {
        localStorage.setItem('portal_task_week', currentWeek);
        localStorage.removeItem('portal_completed_tasks');
    }
}

/* ==========================================================================
   HELPER: VALIDASI TANGGAL KETAT (HANYA HARI INI, ABAIKAN MINGGU LALU)
   ========================================================================== */
function isLogFromToday(timestampStr) {
    if (!timestampStr) return false;
    const now = new Date();
    const todayDay = now.getDate();
    const todayMonth = now.getMonth();
    const todayYear = now.getFullYear();

    const datePart = timestampStr.split(' ')[0].trim();
    const todayIdStr = now.toLocaleDateString('id-ID');
    if (datePart === todayIdStr) return true;

    if (datePart.includes('/')) {
        const parts = datePart.split('/');
        if (parts.length >= 3) {
            const logDay = parseInt(parts[0], 10);
            const logMonth = parseInt(parts[1], 10) - 1;
            const logYear = parseInt(parts[2].substring(0, 4), 10);
            return (logDay === todayDay && logMonth === todayMonth && logYear === todayYear);
        }
    }

    if (datePart.includes('-')) {
        const parts = datePart.split('-');
        if (parts.length >= 3 && parts[0].length === 4) {
            const logYear = parseInt(parts[0], 10);
            const logMonth = parseInt(parts[1], 10) - 1;
            const logDay = parseInt(parts[2], 10);
            return (logDay === todayDay && logMonth === todayMonth && logYear === todayYear);
        }
    }

    return false;
}

/* ==========================================================================
   HELPER: GENERATOR KUNCI UNIK TUGAS
   ========================================================================== */
function getTaskUniqueKey(task) {
    if (task.ID_Tugas && task.ID_Tugas.trim() !== '') {
        return task.ID_Tugas.trim();
    }
    return `${(task.Judul_Tugas || '').trim()}_${(task.Detail_Jadwal || '').trim()}`.toLowerCase();
}

function isTaskCompletedByUser(task, userObj) {
    if (!userObj) return false;
    
    checkAndResetWeeklyStatus();
    const taskTitle = (task.Judul_Tugas || '').toLowerCase().trim();
    const targetName = (userObj.name || '').toLowerCase().trim();
    const targetUsername = (userObj.username || '').toLowerCase().trim();
    const todayDateStr = new Date().toLocaleDateString('id-ID');

    const completedTasksMap = JSON.parse(localStorage.getItem('portal_completed_tasks') || '{}');
    const taskIdKey = getTaskUniqueKey(task);
    
    if (completedTasksMap[taskIdKey] && completedTasksMap[taskIdKey].date === todayDateStr) {
        return true;
    }

    return allTaskLogs.some(log => {
        const logUser = (log['Nama User'] || log.Nama_User || '').toLowerCase().trim();
        const logTugas = (log['Tugas yang Selesai'] || log.Tugas_yang_Selesai || log.TugasYangSelesai || '').toLowerCase().trim();
        const logTimestamp = (log['Tanggal & Jam Respons'] || log.Tanggal_Jam_Respons || log.Timestamp || '').trim();
        
        const matchUser = (logUser === targetName || logUser === targetUsername);
        const matchTugas = (logTugas === taskTitle);
        const matchDate = isLogFromToday(logTimestamp);

        return matchUser && matchTugas && matchDate;
    });
}

function getTaskTemporalStatusForUser(task, userObj) {
    if (isTaskCompletedByUser(task, userObj)) {
        return { code: 'DONE', label: 'Selesai', colorClass: 'bg-emerald-500 text-white', isActionable: false };
    }

    const jenis = (task.Jenis_Tugas || '').toLowerCase().trim();
    const jadwalStr = (task.Detail_Jadwal || '').trim().toLowerCase();
    const now = new Date();
    const currentDayIdx = getCurrentIndonesianDayIndex();
    const currentDateNum = now.getDate();

    if (jenis.includes('mingguan')) {
        const targetDayIdx = getIndonesianDayIndex(jadwalStr);
        if (targetDayIdx === 0 || targetDayIdx === currentDayIdx) {
            return { code: 'TODAY', label: 'Hari Ini (On Going)', colorClass: 'bg-emerald-500 text-white', isActionable: true };
        } else if (targetDayIdx < currentDayIdx) {
            return { code: 'OVERDUE', label: 'Terlambat', colorClass: 'bg-rose-500 text-white', isActionable: true };
        } else {
            return { code: 'UPCOMING', label: 'Mendatang', colorClass: 'bg-slate-500 text-white', isActionable: false };
        }
    }

    if (jenis.includes('bulanan')) {
        const targetDateNum = parseInt(jadwalStr);
        if (!isNaN(targetDateNum)) {
            if (targetDateNum === currentDateNum) {
                return { code: 'TODAY', label: 'Hari Ini (On Going)', colorClass: 'bg-emerald-500 text-white', isActionable: true };
            } else if (targetDateNum < currentDateNum) {
                return { code: 'OVERDUE', label: 'Terlambat', colorClass: 'bg-rose-500 text-white', isActionable: true };
            } else {
                return { code: 'UPCOMING', label: 'Mendatang', colorClass: 'bg-slate-500 text-white', isActionable: false };
            }
        }
    }

    return { code: 'TODAY', label: 'Hari Ini (On Going)', colorClass: 'bg-emerald-500 text-white', isActionable: true };
}

function getTaskTemporalStatus(task) {
    return getTaskTemporalStatusForUser(task, SYSTEM_TEAM[0]);
}

function isTaskForToday(task) {
    const status = getTaskTemporalStatus(task);
    return status.code === 'TODAY' || status.code === 'OVERDUE';
}

window.triggerManualRefresh = async function() {
    const btn = document.getElementById('refreshDataBtn');
    if (btn) {
        btn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i> Memperbarui...`;
    }
    await fetchMonitoringData();
    if (btn) {
        btn.innerHTML = `<i data-lucide="refresh-cw" class="w-4 h-4"></i> Refresh Data`;
        lucide.createIcons();
    }
};

let monitoringFetchPromise = null;

function fetchMonitoringData() {
    // Satukan pemanggilan bersamaan (startup + perpindahan menu) agar CSV tidak diunduh dua kali.
    if (monitoringFetchPromise) return monitoringFetchPromise;

    monitoringFetchPromise = (async () => {
        try {
            await muatTim();
            await ensureMonitoringTeamRelations();
            const [taskRes, logRes] = await Promise.all([
                fetch(`${MONITORING_API_URL}&t=${Date.now()}`),
                fetch(`${LOG_API_URL}&t=${Date.now()}`).catch(() => null)
            ]);

            if (!taskRes.ok) throw new Error(`HTTP error monitoring: ${taskRes.status}`);

            const taskCsv = await taskRes.text();
            const newTasks = parseCSV(taskCsv);

            let newLogs = [];
            if (logRes && logRes.ok) {
                const logCsv = await logRes.text();
                newLogs = parseCSV(logCsv);
            }

            allMonitoringTasks = newTasks;
            allTaskLogs = newLogs;
            renderMonitoringTable();
            updateInboxBadge();
            // Beranda (js/home.js): perbarui kartu "Tugas Hari Ini" bila sedang tampil.
            if (typeof renderHomeTasksCard === 'function') renderHomeTasksCard();
        } catch (error) {
            console.error('Gagal mengambil data monitoring:', error);
        } finally {
            monitoringFetchPromise = null;
        }
    })();

    return monitoringFetchPromise;
}

function initRealtimeMonitoring() {
    if (monitoringInterval) clearInterval(monitoringInterval);
    monitoringInterval = setInterval(() => {
        if (!document.hidden && sessionStorage.getItem('portalLoggedIn')) fetchMonitoringData();
    }, 60000);
}

function removeTampilanTugasUI() {
    const allElements = document.querySelectorAll('*');
    allElements.forEach(el => {
        if (el.childNodes.length === 1 && el.textContent.includes('Tampilan Tugas')) {
            const parentContainer = el.closest('div.flex, div.bg-white, div');
            if (parentContainer) parentContainer.style.display = 'none';
        }
    });
}

document.addEventListener('DOMContentLoaded', () => {
    initRealtimeMonitoring();
    fetchMonitoringData();
    setTimeout(removeTampilanTugasUI, 100);
    // Tidak lagi dijalankan tiap detik (memindai seluruh halaman); sudah dipanggil saat render.
});

function getAssignedUsersForTask(task) {
    const target = String(task.Target_User || '').toLowerCase().trim();
    if (target === 'abm') return SYSTEM_TEAM.filter(u => u.role === 'ABM');
    if (target === 'bm') return SYSTEM_TEAM.filter(u => u.role === 'BM');
    if (target === '' || target === 'umum') return [...SYSTEM_TEAM];

    // Cocokkan ID terlebih dahulu. Nama lengkap hanya dipakai untuk data tugas lama
    // dan harus unik agar tidak salah mengarahkan tugas ke orang yang keliru.
    const byUsername = SYSTEM_TEAM.find(u => u.username.toLowerCase() === target);
    if (byUsername) return [byUsername];

    const byFullName = SYSTEM_TEAM.filter(u => u.name.toLowerCase().trim() === target);
    return byFullName.length === 1 ? [byFullName[0]] : [];
}

function getUnmappedTaskTargets(tasks) {
    const knownTargets = new Set(['', 'umum', 'bm', 'abm']);
    const unknown = new Set();

    tasks.forEach(task => {
        const rawTarget = String(task.Target_User || '').trim();
        const target = rawTarget.toLowerCase();
        if (knownTargets.has(target)) return;

        const matchedByUsername = SYSTEM_TEAM.some(u => u.username.toLowerCase() === target);
        const matchedByName = SYSTEM_TEAM.filter(u => u.name.toLowerCase().trim() === target).length === 1;
        if (!matchedByUsername && !matchedByName) unknown.add(rawTarget);
    });

    return [...unknown];
}

function renderMonitoringTable() {
    const tbody = document.getElementById('monitoringTableBody');
    if (!tbody) return;

    const loggedInUser = (sessionStorage.getItem('portalUser') || '').toLowerCase().trim();
    const userRole = (sessionStorage.getItem('portalRole') || '').toLowerCase().trim();

    if (userRole === 'admin' || loggedInUser === 'admin') {
        renderSuperiorDashboard(tbody);
        return;
    }

    renderUserTaskTable(tbody, loggedInUser, userRole);
}

window.resetAllTasksCache = async function() {
    const loggedInUser = (sessionStorage.getItem('portalUser') || '').toLowerCase().trim();
    const userRole = (sessionStorage.getItem('portalRole') || '').toLowerCase().trim();
    
    if (userRole !== 'admin' && loggedInUser !== 'admin') {
        alert('Akses ditolak. Fitur ini khusus untuk Admin.');
        return;
    }

    if (confirm('Yakin ingin mereset seluruh status tugas hari ini? Reset Button akan mengaktifkan kembali tombol pengerjaan tim.')) {
        localStorage.removeItem('portal_completed_tasks');
        allTaskLogs = [];

        try {
            await fetch(UPDATE_API_URL, {
                method: 'POST',
                mode: 'no-cors',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: "reset" })
            });
        } catch (err) {
            console.error('Gagal mereset server:', err);
        }

        setTimeout(() => {
            fetchMonitoringData();
            alert('Berhasil! Tombol pengerjaan tim telah aktif kembali.');
        }, 1200);
    }
};

function renderSuperiorDashboard(tbody) {
    removeTampilanTugasUI();
    let tasks = [...allMonitoringTasks].filter(task => task.Jenis_Tugas && task.Jenis_Tugas.trim() !== '');

    if (currentTaskFilter === 'today') {
        tasks = tasks.filter(task => isTaskForToday(task));
    }

    tbody.innerHTML = '';

    if (tasks.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" class="py-12 text-center text-slate-400 font-medium">Belum ada data tugas yang tersedia.</td></tr>`;
        const existingSummary = document.getElementById('superiorSummaryContainer');
        if (existingSummary) existingSummary.remove();
        return;
    }

    const attentionList = tasks.filter(t => getTaskTemporalStatus(t).code === 'OVERDUE');
    const todayList = tasks.filter(t => getTaskTemporalStatus(t).code === 'TODAY');
    const unmappedTaskTargets = getUnmappedTaskTargets(tasks);
    
    let totalAssignments = 0;
    let totalDoneAssignments = 0;

    const personalStats = {};
    SYSTEM_TEAM.forEach(user => {
        personalStats[user.username] = { name: user.name, role: user.role, total: 0, done: 0 };
    });

    tasks.forEach(task => {
        const assignedUsers = getAssignedUsersForTask(task);
        assignedUsers.forEach(u => {
            if (!personalStats[u.username]) {
                personalStats[u.username] = { name: u.name, role: u.role || 'ABM', total: 0, done: 0 };
            }
            personalStats[u.username].total += 1;
            totalAssignments += 1;

            if (isTaskCompletedByUser(task, u)) {
                personalStats[u.username].done += 1;
                totalDoneAssignments += 1;
            }
        });
    });

    const overallPercentage = totalAssignments > 0 ? Math.round((totalDoneAssignments / totalAssignments) * 100) : 0;
    const doneListCount = tasks.filter(t => {
        const assigned = getAssignedUsersForTask(t);
        return assigned.length > 0 && assigned.every(u => isTaskCompletedByUser(t, u));
    }).length;

    let kpiHTML = `
    <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 w-full bg-slate-900 p-6 rounded-3xl text-white shadow-xl border border-slate-800">
        <div class="space-y-1">
            <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/10 text-amber-400 text-xs font-black tracking-wider uppercase border border-amber-400/20">
                <span class="w-2 h-2 rounded-full bg-amber-400 animate-pulse"></span> Mode Pengawas Aktif
            </div>
            <h4 class="text-base font-black tracking-wide text-white">Pusat Kendali Operasional Tim Lapangan</h4>
            <p class="text-xs text-slate-300">Memantau tingkat penyelesaian tugas seluruh ABM & BM secara langsung dan akurat.</p>
        </div>
        <div class="flex flex-wrap items-center gap-2.5">
            <a href="https://docs.google.com/spreadsheets/d/1DwQNbu8KstZnm8PKE7d0Wtdf7Ox9pH4IgdSu3KQnemc/edit?gid=1742374499#gid=1742374499" target="_blank" rel="noopener noreferrer" class="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-2xl shadow-lg shadow-emerald-900/30 transition-all flex items-center gap-2 border border-emerald-500/30 active:scale-95">
                <i data-lucide="file-spreadsheet" class="w-4 h-4"></i> Rekap Google Sheet
            </a>
            <button onclick="resetAllTasksCache()" class="px-5 py-2.5 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded-2xl shadow-lg shadow-rose-900/30 transition-all flex items-center gap-2 border border-rose-500/30 active:scale-95">
                <i data-lucide="rotate-ccw" class="w-4 h-4"></i> Reset Button
            </button>
        </div>
    </div>
    
    ${unmappedTaskTargets.length ? `
    <div class="mb-5 p-4 rounded-2xl border border-amber-200 bg-amber-50 text-amber-900">
        <p class="text-xs font-extrabold flex items-center gap-2"><i data-lucide="alert-triangle" class="w-4 h-4"></i> Target tugas belum terpetakan (${unmappedTaskTargets.length})</p>
        <p class="text-xs mt-1">Target berikut tidak cocok dengan anggota BM/ABM yang masih tercatat di Auth sehingga tidak dimasukkan ke statistik anggota aktif: ${unmappedTaskTargets.map(name => name.replace(/</g, '&lt;').replace(/>/g, '&gt;')).join(', ')}. Periksa kembali kolom Target_User pada data tugas.</p>
    </div>` : ''}

    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-8 w-full">
        <div class="bg-white border border-rose-200/80 rounded-3xl p-5 shadow-lg shadow-rose-900/5 relative overflow-hidden group">
            <div class="flex justify-between items-start mb-3">
                <p class="text-xs font-extrabold uppercase tracking-wider text-rose-600 flex items-center gap-2">
                    <span class="p-2 rounded-xl bg-rose-100 text-rose-600 shadow-inner"><i data-lucide="alert-circle" class="w-4 h-4"></i></span> Tugas Terlambat
                </p>
            </div>
            <h3 class="text-3xl font-black text-rose-900 tracking-tight">${attentionList.length} <span class="text-xs font-bold text-rose-500">Agenda</span></h3>
            <p class="text-[11px] text-slate-500 mt-2 font-medium">Memerlukan tindak lanjut segera.</p>
        </div>

        <div class="bg-white border border-indigo-100 rounded-3xl p-5 shadow-lg relative overflow-hidden group">
            <div class="flex justify-between items-start mb-3">
                <p class="text-xs font-extrabold uppercase tracking-wider text-indigo-600 flex items-center gap-2">
                    <span class="p-2 rounded-xl bg-indigo-100 text-indigo-600 shadow-inner"><i data-lucide="calendar-days" class="w-4 h-4"></i></span> Agenda Hari Ini
                </p>
            </div>
            <h3 class="text-3xl font-black text-slate-900 tracking-tight">${todayList.length} <span class="text-xs font-bold text-indigo-500">Tugas Aktif</span></h3>
            <p class="text-[11px] text-slate-500 mt-2 font-medium">Target operasional hari ini.</p>
        </div>

        <div class="bg-white border border-emerald-200/80 rounded-3xl p-5 shadow-lg relative overflow-hidden group">
            <div class="flex justify-between items-start mb-3">
                <p class="text-xs font-extrabold uppercase tracking-wider text-emerald-600 flex items-center gap-2">
                    <span class="p-2 rounded-xl bg-emerald-100 text-emerald-600 shadow-inner"><i data-lucide="check-circle-2" class="w-4 h-4"></i></span> Tuntas Sempurna
                </p>
            </div>
            <h3 class="text-3xl font-black text-emerald-900 tracking-tight">${doneListCount} <span class="text-xs font-bold text-emerald-500">Tugas Selesai</span></h3>
            <p class="text-[11px] text-slate-500 mt-2 font-medium">Diselesaikan penuh oleh tim.</p>
        </div>

        <div class="bg-white border border-amber-200/80 rounded-3xl p-5 shadow-lg relative overflow-hidden group">
            <div class="flex justify-between items-start mb-3">
                <p class="text-xs font-extrabold uppercase tracking-wider text-amber-600 flex items-center gap-2">
                    <span class="p-2 rounded-xl bg-amber-100 text-amber-600 shadow-inner"><i data-lucide="activity" class="w-4 h-4"></i></span> Efektivitas Kinerja
                </p>
            </div>
            <h3 class="text-3xl font-black text-slate-900 tracking-tight">${overallPercentage}%</h3>
            <p class="text-[11px] text-slate-500 mt-2 font-medium">Rasio penyelesaian keseluruhan.</p>
        </div>
    </div>`;

    let teamProgressHTML = `
    <div class="bg-white border border-slate-200/80 rounded-3xl p-6 shadow-xl mb-8 w-full">
        <h4 class="text-xs font-black uppercase tracking-wider text-slate-800 mb-5 flex items-center gap-2.5">
            <span class="p-2 rounded-xl bg-amber-500 text-white shadow-md"><i data-lucide="award" class="w-4 h-4"></i></span> Progress & Pencapaian Kinerja Personil
        </h4>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">`;

    Object.keys(personalStats).sort().forEach(key => {
        const p = personalStats[key];
        const pct = p.total > 0 ? Math.round((p.done / p.total) * 100) : 0;
        
        let barGradient = 'bg-rose-500';
        let badgeStyle = 'bg-rose-50 text-rose-700 border-rose-200';
        if (pct >= 100) {
            barGradient = 'bg-emerald-500';
            badgeStyle = 'bg-emerald-50 text-emerald-700 border-emerald-200';
        } else if (pct >= 50) {
            barGradient = 'bg-amber-500';
            badgeStyle = 'bg-amber-50 text-amber-700 border-amber-200';
        }

        teamProgressHTML += `
            <div class="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-md flex flex-col justify-between group">
                <div>
                    <div class="flex justify-between items-center text-xs font-bold text-slate-800 mb-2">
                        <span class="truncate font-black text-slate-900">${p.name}</span>
                        <span class="px-2.5 py-1 ${badgeStyle} border rounded-xl text-[10px] font-black">${pct}%</span>
                    </div>
                    <p class="text-[11px] text-slate-500 font-medium mb-3">Tuntas: <strong class="text-slate-800">${p.done}</strong> dari ${p.total} tugas</p>
                </div>
                <div class="w-full bg-slate-200/80 h-2.5 rounded-full overflow-hidden p-0.5 border border-slate-200/60">
                    <div class="${barGradient} h-full rounded-full transition-all duration-700" style="width: ${pct}%"></div>
                </div>
            </div>`;
    });
    teamProgressHTML += `</div></div>`;

    let rowsHTML = '';

    const renderRowWithCollapse = (task, index) => {
        const assignedUsers = getAssignedUsersForTask(task);
        const doneCount = assignedUsers.filter(u => isTaskCompletedByUser(task, u)).length;
        const taskPct = assignedUsers.length > 0 ? Math.round((doneCount / assignedUsers.length) * 100) : 0;
        const isAllDone = taskPct === 100;
        
        const statusObj = getTaskTemporalStatus(task);
        const isUrgent = statusObj.code === 'OVERDUE' && !isAllDone;

        const statusBadge = isAllDone 
            ? `<span class="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 text-emerald-700 font-extrabold rounded-xl border border-emerald-200 text-xs"><i data-lucide="check-circle-2" class="w-3.5 h-3.5"></i> SELESAI (${doneCount}/${assignedUsers.length})</span>`
            : (isUrgent 
                ? `<span class="inline-flex items-center gap-1.5 px-3 py-1 bg-rose-50 text-rose-700 font-extrabold rounded-xl border border-rose-200 text-xs"><i data-lucide="alert-triangle" class="w-3.5 h-3.5"></i> TERLAMBAT</span>`
                : `<span class="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-50 text-amber-700 font-extrabold rounded-xl border border-amber-200 text-xs"><i data-lucide="clock" class="w-3.5 h-3.5"></i> BERJALAN (${doneCount}/${assignedUsers.length})</span>`);

        let collapseHtml = assignedUsers.map(user => {
            const userDone = isTaskCompletedByUser(task, user);
            return `
                <div class="flex items-center justify-between py-2 px-3.5 bg-white rounded-xl border border-slate-200/80 text-xs shadow-xs">
                    <span class="font-bold text-slate-800">${user.name}</span>
                    <span class="px-2.5 py-0.5 rounded-lg text-[10px] font-black ${userDone ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}">
                        ${userDone ? 'Selesai' : 'Pending'}
                    </span>
                </div>
            `;
        }).join('');

        const isCurrentlyOpen = openTaskAccordions.has(index);
        const collapseClass = isCurrentlyOpen ? '' : 'hidden';

        return `
            <tr class="${isUrgent ? 'bg-rose-50/20' : 'bg-white'} hover:bg-slate-50/80 transition-all border-b border-slate-100 cursor-pointer shadow-2xs" onclick="toggleTaskCollapse('${index}')">
                <td class="py-4 px-5 font-bold text-slate-800">${task.Jenis_Tugas || '-'}</td>
                <td class="py-4 px-5 font-extrabold text-amber-600 uppercase tracking-wide">${task.Target_User || 'Umum'}</td>
                <td class="py-4 px-5">
                    <p class="font-extrabold text-slate-900">${task.Judul_Tugas || '-'}</p>
                    <p class="text-[11px] text-amber-600 font-semibold mt-0.5">Klik untuk rincian ${assignedUsers.length} personil &or;</p>
                </td>
                <td class="py-4 px-5">
                    <div class="flex items-center gap-2.5">
                        <div class="w-24 bg-slate-100 h-2.5 rounded-full overflow-hidden border border-slate-200/60 shadow-inner">
                            <div class="${isAllDone ? 'bg-emerald-500' : (isUrgent ? 'bg-rose-500' : 'bg-amber-400')} h-full rounded-full transition-all" style="width: ${taskPct}%"></div>
                        </div>
                        <span class="text-[11px] font-black text-slate-600">${taskPct}%</span>
                    </div>
                </td>
                <td class="py-4 px-5 text-xs font-semibold ${isUrgent ? 'text-rose-600 font-bold' : 'text-slate-600'}">
                    Tgl ${task.Detail_Jadwal}
                </td>
                <td class="py-4 px-5">
                    <p class="text-xs font-semibold text-slate-700 italic bg-slate-50 px-3.5 py-2 rounded-2xl border border-slate-100">
                        "Progres: ${doneCount} dari ${assignedUsers.length} selesai"
                    </p>
                </td>
                <td class="py-4 px-5 text-center">${statusBadge}</td>
            </tr>
            <tr id="collapse-row-${index}" class="${collapseClass} bg-slate-50/80 border-b border-slate-200">
                <td colspan="7" class="p-5">
                    <div class="bg-white p-5 rounded-3xl border border-slate-200/90 shadow-lg">
                        <p class="text-xs font-black text-slate-800 mb-3.5 uppercase tracking-wide flex items-center gap-2">
                            <i data-lucide="users" class="w-4 h-4 text-amber-500"></i> Rincian Status Personil Ter-Assign (${assignedUsers.length} Orang):
                        </p>
                        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                            ${collapseHtml}
                        </div>
                    </div>
                </td>
            </tr>
        `;
    };

    if (attentionList.length > 0) {
        rowsHTML += `<tr class="bg-rose-100/90 font-black text-rose-900 border-y border-rose-200"><td colspan="7" class="py-3 px-5 text-xs uppercase tracking-wider">⚠️ Perhatian Khusus: Tugas Terlambat / Overdue (${attentionList.length})</td></tr>`;
        attentionList.forEach((task, idx) => { rowsHTML += renderRowWithCollapse(task, 'att-' + idx); });
    }

    rowsHTML += `<tr class="bg-slate-100 font-black text-slate-800 border-y border-slate-200"><td colspan="7" class="py-3 px-5 text-xs uppercase tracking-wider">📅 Daftar Tugas Berjalan & Aktif</td></tr>`;
    
    let activeTasks = todayList;
    if (activeTasks.length === 0) {
        rowsHTML += `<tr><td colspan="7" class="py-8 text-center text-slate-400 text-xs">Tidak ada tugas aktif dalam kategori ini.</td></tr>`;
    } else {
        activeTasks.forEach((task, idx) => { rowsHTML += renderRowWithCollapse(task, 'act-' + idx); });
    }

    const tableContainer = tbody.closest('table').parentElement;
    const existingSummary = document.getElementById('superiorSummaryContainer');
    if (existingSummary) existingSummary.remove();

    const summaryDiv = document.createElement('div');
    summaryDiv.id = 'superiorSummaryContainer';
    summaryDiv.innerHTML = kpiHTML + teamProgressHTML;
    tableContainer.parentNode.insertBefore(summaryDiv, tableContainer);

    tbody.innerHTML = rowsHTML;
    lucide.createIcons();
}

window.toggleTaskCollapse = function(index) {
    const collapseRow = document.getElementById(`collapse-row-${index}`);
    if (collapseRow) {
        collapseRow.classList.toggle('hidden');
        
        if (collapseRow.classList.contains('hidden')) {
            openTaskAccordions.delete(index);
        } else {
            openTaskAccordions.add(index);
        }
    }
}

function renderUserTaskTable(tbody, loggedInUser, userRole) {
    const existingSummary = document.getElementById('superiorSummaryContainer');
    if (existingSummary) existingSummary.remove();

    const currentUserObj = SYSTEM_TEAM.find(u => u.username === loggedInUser) || { username: loggedInUser, name: loggedInUser, role: userRole };

    let tasks = allMonitoringTasks.filter(task => {
        if (!task.Jenis_Tugas) return false;
        const assigned = getAssignedUsersForTask(task);
        return assigned.some(u => u.username === loggedInUser || u.role.toLowerCase() === userRole);
    });

    if (currentTaskFilter === 'today') {
        tasks = tasks.filter(task => isTaskForToday(task));
    }

    tbody.innerHTML = '';

    if (tasks.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" class="py-12 text-center text-slate-400 font-medium">Tidak ada tugasan aktif untuk Anda saat ini.</td></tr>`;
        return;
    }

    tasks.forEach((task, index) => {
        const isCompleted = isTaskCompletedByUser(task, currentUserObj);
        const statusObj = getTaskTemporalStatusForUser(task, currentUserObj);
        const uniqueKey = getTaskUniqueKey(task);
        
        const statusBadge = isCompleted 
            ? `<span class="px-3 py-1 bg-emerald-50 text-emerald-700 font-bold rounded-xl border border-emerald-200">Selesai</span>`
            : `<span class="px-3 py-1 bg-amber-50 text-amber-700 font-bold rounded-xl border border-amber-200">Pending (${statusObj.label})</span>`;

        const actionButton = isCompleted
            ? `<button disabled class="px-4 py-2 bg-slate-200 text-slate-400 text-xs font-bold rounded-xl cursor-not-allowed">Sudah Selesai</button>`
            : `<button onclick="openResponseModal(this, '${uniqueKey}', '${task.Judul_Tugas}')" class="px-4 py-2 bg-slate-900 hover:bg-amber-500 text-white text-xs font-bold rounded-xl transition-all shadow-md active:scale-95">Selesaikan</button>`;

        tbody.innerHTML += `
            <tr class="hover:bg-slate-50/80 transition-colors border-b border-slate-100 bg-white shadow-2xs">
                <td class="py-4 px-5 font-bold text-slate-800">${task.Jenis_Tugas || '-'}</td>
                <td class="py-4 px-5 text-slate-600 font-semibold">${task.Detail_Jadwal || '-'}</td>
                <td class="py-4 px-5 font-bold text-slate-700 uppercase">${task.Target_User || '-'}</td>
                <td class="py-4 px-5"><p class="font-extrabold text-slate-900">${task.Judul_Tugas || '-'}</p></td>
                <td class="py-4 px-5"><p class="text-xs italic text-slate-600 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-100">"${task.Catatan_User || '-'}"</p></td>
                <td class="py-4 px-5 text-center">${statusBadge}</td>
                <td class="py-4 px-5 text-center">${actionButton}</td>
            </tr>
        `;
    });
    lucide.createIcons();
}

async function openResponseModal(buttonElement, taskIdKey, taskTitle) {
    if (buttonElement && buttonElement.disabled) return;

    const catatan = prompt(`Isi nama toko yang tugasannya sudah diselesaikan:\n"${taskTitle}"`, "Isi nama toko yang tugasannya sudah diselesaikan");
    if (catatan !== null && catatan.trim() !== "") {
        if (buttonElement) {
            buttonElement.disabled = true;
            buttonElement.innerText = 'Menyimpan...';
            buttonElement.className = 'px-4 py-2 bg-slate-300 text-slate-600 text-xs font-bold rounded-xl cursor-not-allowed';
        }

        const loggedInUser = (sessionStorage.getItem('portalUser') || 'Unknown').toLowerCase().trim();
        const matchedUser = SYSTEM_TEAM.find(u => u.username === loggedInUser);
        const namaUserLengkap = matchedUser ? matchedUser.name : loggedInUser;
        const todayDateStr = new Date().toLocaleDateString('id-ID');
        const formattedTimestamp = getFormattedTimestamp();

        let completedTasksMap = JSON.parse(localStorage.getItem('portal_completed_tasks') || '{}');
        completedTasksMap[taskIdKey] = { 
            catatan: catatan, 
            date: todayDateStr, 
            timestamp: new Date().toISOString() 
        };
        localStorage.setItem('portal_completed_tasks', JSON.stringify(completedTasksMap));

        allTaskLogs.push({
            'Hari': getIndonesianDayName(),
            'Nama User': namaUserLengkap,
            'Tugas yang Selesai': taskTitle,
            'Remark': catatan,
            'Tanggal & Jam Respons': formattedTimestamp
        });

        renderMonitoringTable();
        updateInboxBadge();

        const payload = {
            hari: getIndonesianDayName(),
            nama_user: namaUserLengkap,
            tugas_selesai: taskTitle,
            remark: catatan,
            timestamp: formattedTimestamp
        };

        try {
            await fetch(UPDATE_API_URL, {
                method: 'POST',
                mode: 'no-cors',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            
            setTimeout(fetchMonitoringData, 2000);
        } catch (err) {
            console.error('Gagal mengirim update ke server:', err);
        }
    }
}

function updateInboxBadge() {
    const badge = document.getElementById('inboxBadge');
    const loggedInUser = (sessionStorage.getItem('portalUser') || '').toLowerCase().trim();
    const userRole = (sessionStorage.getItem('portalRole') || '').toLowerCase().trim();

    if (userRole === 'admin' || loggedInUser === 'admin') {
        if (badge) badge.classList.add('hidden');
        return;
    }

    const currentUserObj = SYSTEM_TEAM.find(u => u.username === loggedInUser) || { username: loggedInUser, name: loggedInUser, role: userRole };

    const pendingCount = allMonitoringTasks.filter(task => {
        if (!task.Jenis_Tugas) return false;
        const assigned = getAssignedUsersForTask(task);
        const isAssignedToUser = assigned.some(u => u.username === loggedInUser);
        if (!isAssignedToUser) return false;

        const temporal = getTaskTemporalStatusForUser(task, currentUserObj);
        if (!temporal.isActionable) return false;

        return !isTaskCompletedByUser(task, currentUserObj);
    }).length;

    if (badge) {
        if (pendingCount > 0) {
            badge.innerText = pendingCount;
            badge.classList.remove('hidden');
        } else {
            badge.classList.add('hidden');
        }
    }

    // Kalau modal inbox sedang terbuka, ikut refresh isinya supaya konsisten
    // dengan badge (mis. saat polling 5 detik jalan sementara modal terbuka).
    const modal = document.getElementById('inboxModal');
    if (modal && !modal.classList.contains('hidden')) renderInboxList();
}

/* ==========================================================================
   MODAL INBOX: TOGGLE, FILTER, DAN RENDER DAFTAR REMINDER
   --------------------------------------------------------------------------
   Sebelumnya, tombol lonceng (onclick="toggleInboxModal()") dan dropdown
   filter di dalam modal (onchange="changeInboxFilter(this.value)") memanggil
   dua fungsi ini, TAPI keduanya tidak pernah didefinisikan di file JS manapun
   -- jadi lonceng terlihat (badge-nya jalan lewat updateInboxBadge di atas),
   tapi mengklik lonceng tidak melakukan apa-apa sama sekali. Fungsi di bawah
   ini melengkapi bagian yang hilang, dengan menggunakan ULANG logika filter
   tugas yang sama persis dengan tabel Monitoring (getAssignedUsersForTask,
   getTaskTemporalStatusForUser, isTaskCompletedByUser) supaya daftar di
   inbox selalu konsisten dengan menu Monitoring dan dengan angka di badge.
   ========================================================================== */

/** Buka/tutup modal Kotak Masuk Reminder Tugas (dipanggil dari tombol lonceng). */
window.toggleInboxModal = function () {
    const modal = document.getElementById('inboxModal');
    if (!modal) return;
    const willOpen = modal.classList.contains('hidden');
    modal.classList.toggle('hidden');
    if (willOpen) {
        const filterSelect = document.getElementById('inboxFilterSelect');
        if (filterSelect) filterSelect.value = currentTaskFilter;
        renderInboxList();
        if (typeof lucide !== 'undefined') lucide.createIcons();
    }
};

/**
 * Ganti filter "Hari Ini" vs "Semua Hari" pada dropdown di dalam modal inbox.
 * Memakai ULANG `currentTaskFilter` yang sama dengan tabel Monitoring (bukan
 * variabel terpisah) supaya kedua tampilan selalu sinkron satu sama lain.
 */
window.changeInboxFilter = function (value) {
    currentTaskFilter = (value === 'all') ? 'all' : 'today';
    renderMonitoringTable();
    renderInboxList();
};

/** Isi #inboxListContainer dengan daftar reminder tugas milik user yang login. */
function renderInboxList() {
    const container = document.getElementById('inboxListContainer');
    if (!container) return;

    const loggedInUser = (sessionStorage.getItem('portalUser') || '').toLowerCase().trim();
    const userRole = (sessionStorage.getItem('portalRole') || '').toLowerCase().trim();

    if (userRole === 'admin' || loggedInUser === 'admin') {
        container.innerHTML = `<p class="text-center text-xs font-semibold text-slate-400 py-8">Admin tidak memiliki tugas personal. Buka menu Monitoring untuk melihat ringkasan seluruh tim.</p>`;
        return;
    }

    const currentUserObj = SYSTEM_TEAM.find(u => u.username === loggedInUser) || { username: loggedInUser, name: loggedInUser, role: userRole };

    let tasks = allMonitoringTasks.filter(task => {
        if (!task.Jenis_Tugas) return false;
        const assigned = getAssignedUsersForTask(task);
        return assigned.some(u => u.username === loggedInUser);
    });

    if (currentTaskFilter === 'today') {
        tasks = tasks.filter(task => isTaskForToday(task));
    }

    if (tasks.length === 0) {
        container.innerHTML = `<p class="text-center text-xs font-semibold text-slate-400 py-8">Tidak ada reminder tugas untuk Anda saat ini.</p>`;
        return;
    }

    // Urutkan: yang belum selesai & actionable (Hari Ini/Terlambat) di atas.
    const withStatus = tasks.map(task => ({
        task,
        isCompleted: isTaskCompletedByUser(task, currentUserObj),
        status: getTaskTemporalStatusForUser(task, currentUserObj)
    }));
    withStatus.sort((a, b) => {
        if (a.isCompleted !== b.isCompleted) return a.isCompleted ? 1 : -1;
        return 0;
    });

    container.innerHTML = withStatus.map(({ task, isCompleted, status }) => {
        const uniqueKey = getTaskUniqueKey(task);
        const statusBadge = isCompleted
            ? `<span class="px-2 py-0.5 bg-emerald-50 text-emerald-700 text-[10px] font-bold rounded-lg border border-emerald-200 whitespace-nowrap">Selesai</span>`
            : `<span class="px-2 py-0.5 ${status.colorClass} text-[10px] font-bold rounded-lg whitespace-nowrap">${status.label}</span>`;
        const actionButton = isCompleted
            ? ''
            : `<button onclick="openResponseModal(this, '${uniqueKey}', '${String(task.Judul_Tugas || '').replace(/'/g, "\\'")}')" class="mt-2 px-3 py-1.5 bg-slate-900 hover:bg-amber-500 text-white text-[10px] font-bold rounded-lg transition-all active:scale-95">Selesaikan</button>`;

        return `
            <div class="p-3 bg-slate-50 border border-slate-100 rounded-2xl">
                <div class="flex items-start justify-between gap-2">
                    <p class="text-xs font-extrabold text-slate-800">${task.Judul_Tugas || '-'}</p>
                    ${statusBadge}
                </div>
                <p class="text-[11px] text-slate-500 font-semibold mt-1">${task.Jenis_Tugas || '-'} &middot; ${task.Detail_Jadwal || '-'}</p>
                ${actionButton}
            </div>
        `;
    }).join('');

    if (typeof lucide !== 'undefined') lucide.createIcons();
}


/* Action-oriented Monitoring: role-based views and BM -> ABM visibility. */
let monitoringTeamRelations = [];
let monitoringRelationsLoadedAt = 0;

function monitoringNormName(value) {
    return String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
        .split(/\s+/).filter(x => x && x !== 'bm' && x !== 'abm').join(' ');
}
function monitoringFindMember(name, role) {
    const key = monitoringNormName(name);
    if (!key) return null;
    const hits = SYSTEM_TEAM.filter(u => (!role || u.role === role) && monitoringNormName(u.name) === key);
    return hits.length === 1 ? hits[0] : null;
}
async function ensureMonitoringTeamRelations() {
    if (monitoringTeamRelations.length && Date.now() - monitoringRelationsLoadedAt < 300000) return monitoringTeamRelations;
    let rows = [];
    try {
        if (typeof submissionComparisonData !== 'undefined' && Array.isArray(submissionComparisonData)) rows = submissionComparisonData;
        if (!rows.length && typeof SHEET_GIDS !== 'undefined' && typeof fetchSubmissionComparisonData_ === 'function') {
            const months = Object.keys(SHEET_GIDS).filter(k => /^[A-Za-z]{3}\d{2}$/.test(k))
                .sort((a,b) => monthKeySortValue_(b)-monthKeySortValue_(a));
            if (months.length) rows = await fetchSubmissionComparisonData_(months[0]);
        }
        if (!rows.length && typeof officialSlicerReference !== 'undefined') rows = officialSlicerReference;
    } catch (e) { console.warn('Relasi BM-ABM belum dapat dimuat:', e); }
    const pairs = new Map();
    rows.forEach(row => {
        const bm = monitoringFindMember(row.bm, 'BM'), abm = monitoringFindMember(row.abm, 'ABM');
        if (!bm || !abm) return;
        if (!pairs.has(bm.username)) pairs.set(bm.username, new Map());
        pairs.get(bm.username).set(abm.username, abm);
    });
    monitoringTeamRelations = [...pairs].map(([bmUsername, map]) => ({
        bmUsername, abms: [...map.values()].sort((a,b) => a.name.localeCompare(b.name,'id'))
    }));
    monitoringRelationsLoadedAt = Date.now();
    return monitoringTeamRelations;
}
function monEsc(v) {
    return String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function monInFilter(task) {
    if (currentTaskFilter !== 'today') return true;
    const kind = String(task.Jenis_Tugas || '').toLowerCase(), schedule = String(task.Detail_Jadwal || '').trim().toLowerCase();
    if (kind.includes('mingguan')) { const d = getIndonesianDayIndex(schedule); return !d || d <= getCurrentIndonesianDayIndex(); }
    if (kind.includes('bulanan')) { const d = parseInt(schedule,10); return !Number.isNaN(d) && d <= new Date().getDate(); }
    return true;
}
function monTasks() { return allMonitoringTasks.filter(t => t.Jenis_Tugas && String(t.Jenis_Tugas).trim() && monInFilter(t)); }
function monStatus(task,user) {
    if (isTaskCompletedByUser(task,user)) return {done:true,label:'Selesai',tone:'emerald'};
    const s = getTaskTemporalStatusForUser(task,user), late = s.code === 'OVERDUE';
    return {done:false,label:late?'Terlambat':s.code==='UPCOMING'?'Mendatang':'Belum selesai',tone:late?'rose':s.code==='UPCOMING'?'slate':'amber'};
}
function monBadge(s) {
    const c={emerald:'bg-emerald-50 text-emerald-700 border-emerald-200',rose:'bg-rose-50 text-rose-700 border-rose-200',amber:'bg-amber-50 text-amber-800 border-amber-200',slate:'bg-slate-100 text-slate-600 border-slate-200'};
    return '<span class="inline-flex px-2.5 py-1 rounded-lg border text-[10px] font-extrabold '+c[s.tone]+'">'+s.label+'</span>';
}
function monKpi(label,value,note,tone,icon) {
    const c={rose:'border-rose-200 bg-rose-50 text-rose-700',amber:'border-amber-200 bg-amber-50 text-amber-700',emerald:'border-emerald-200 bg-emerald-50 text-emerald-700',slate:'border-slate-200 bg-slate-50 text-slate-700'};
    return '<div class="rounded-2xl border '+c[tone]+' p-4"><div class="flex justify-between gap-2"><span class="text-[11px] font-extrabold uppercase tracking-wide">'+label+'</span><i data-lucide="'+icon+'" class="w-4 h-4 opacity-70"></i></div><div class="text-3xl font-black mt-2">'+value+'</div><p class="text-[10px] font-semibold opacity-75 mt-1">'+note+'</p></div>';
}
function monMount(title,subtitle,content) {
    const tbody=document.getElementById('monitoringTableBody'), table=tbody?.closest('table');
    if (!tbody || !table) return;
    table.classList.add('hidden');
    let panel=document.getElementById('superiorSummaryContainer');
    if (!panel) { panel=document.createElement('div'); panel.id='superiorSummaryContainer'; table.parentElement.parentNode.insertBefore(panel,table.parentElement); }
    panel.innerHTML='<div class="mb-5"><h3 class="text-lg font-black text-slate-900">'+title+'</h3><p class="text-xs text-slate-500 mt-1">'+subtitle+'</p></div>'+content;
    tbody.innerHTML='';
    if (typeof lucide!=='undefined') lucide.createIcons();
}
function monTaskCard(task,user,canComplete) {
    const s=monStatus(task,user), key=monEsc(getTaskUniqueKey(task)), title=monEsc(task.Judul_Tugas||'');
    const action=canComplete&&!s.done?'<button type="button" data-task-key="'+key+'" data-task-title="'+title+'" onclick="openResponseModal(this,this.dataset.taskKey,this.dataset.taskTitle)" class="mt-3 px-4 py-2 rounded-xl bg-slate-900 hover:bg-amber-500 text-white text-xs font-bold">Selesaikan Tugas</button>':'';
    return '<article class="rounded-2xl border '+(s.tone==='rose'?'border-rose-200 bg-rose-50/40':'border-slate-200 bg-white')+' p-4 shadow-sm"><div class="flex justify-between items-start gap-3"><div><p class="text-[10px] font-extrabold uppercase text-slate-400">'+monEsc(task.Jenis_Tugas)+' · '+monEsc(task.Detail_Jadwal||'Jadwal fleksibel')+'</p><h4 class="text-sm font-extrabold text-slate-900 mt-1">'+title+'</h4></div>'+monBadge(s)+'</div><p class="text-[11px] text-slate-500 mt-2">'+monEsc(task.Catatan_User||'')+'</p>'+action+'</article>';
}
function renderAdminActionDashboard() {
    const tasks=monTasks(), people=SYSTEM_TEAM.map(u=>{
        const assigned=tasks.filter(t=>getAssignedUsersForTask(t).some(x=>x.username===u.username));
        const done=assigned.filter(t=>isTaskCompletedByUser(t,u)).length;
        return {...u,total:assigned.length,done,pending:assigned.length-done};
    });
    const total=people.reduce((n,p)=>n+p.total,0),done=people.reduce((n,p)=>n+p.done,0);
    const late=tasks.filter(t=>getAssignedUsersForTask(t).some(u=>monStatus(t,u).tone==='rose')).length;
    const team=people.map(p=>{const pct=p.total?Math.round(p.done/p.total*100):0;return '<div class="rounded-2xl border border-slate-200 p-4"><div class="flex justify-between gap-2"><div><p class="text-xs font-extrabold">'+monEsc(p.name)+'</p><p class="text-[10px] text-slate-400">'+p.role+'</p></div><b class="text-sm '+(pct===100?'text-emerald-700':'text-amber-700')+'">'+pct+'%</b></div><p class="text-[11px] text-slate-500 mt-3">'+p.done+'/'+p.total+' selesai · '+p.pending+' belum selesai</p><div class="h-2 bg-slate-100 rounded-full mt-2 overflow-hidden"><div class="h-full '+(pct===100?'bg-emerald-500':'bg-amber-400')+'" style="width:'+pct+'%"></div></div></div>';}).join('');
    const cards=tasks.map(t=>{const assigned=getAssignedUsersForTask(t),states=assigned.map(u=>({u,s:monStatus(t,u)})),d=states.filter(x=>x.s.done).length,p=states.length?Math.round(d/states.length*100):0;return '<article class="rounded-2xl border border-slate-200 p-4 bg-white"><div class="flex justify-between gap-2"><div><p class="text-[10px] font-bold text-slate-400">'+monEsc(t.Jenis_Tugas)+' · '+monEsc(t.Detail_Jadwal||'-')+'</p><h5 class="text-sm font-extrabold mt-1">'+monEsc(t.Judul_Tugas||'-')+'</h5></div><b class="text-xs">'+d+'/'+states.length+'</b></div><div class="h-2 bg-slate-100 rounded-full mt-3 overflow-hidden"><div class="h-full '+(p===100?'bg-emerald-500':'bg-amber-400')+'" style="width:'+p+'%"></div></div><div class="mt-2">'+states.map(x=>'<div class="flex justify-between py-1.5 border-t border-slate-100 text-xs"><span>'+monEsc(x.u.name)+' <small class="text-slate-400">'+x.u.role+'</small></span>'+monBadge(x.s)+'</div>').join('')+'</div></article>';}).join('');
    const content='<div class="grid grid-cols-2 xl:grid-cols-4 gap-3 mb-6">'+monKpi('Total penugasan',total,'Akumulasi per personel','slate','clipboard-list')+monKpi('Sudah selesai',done,'Penugasan tuntas','emerald','check-circle-2')+monKpi('Belum selesai',total-done,'Perlu ditindaklanjuti','amber','clock')+monKpi('Tugas terlambat',late,'Ada personel melewati jadwal','rose','alert-triangle')+'</div><section class="mb-7"><div class="flex justify-between mb-3"><h4 class="text-sm font-black">Progress Tim</h4><span class="text-xs font-bold text-slate-500">'+(total?Math.round(done/total*100):0)+'% selesai</span></div><div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">'+team+'</div></section><section><h4 class="text-sm font-black mb-3">Daftar Tugas & Status Personel</h4><div class="grid grid-cols-1 xl:grid-cols-2 gap-3">'+(cards||'<p class="text-xs text-slate-400">Tidak ada tugas pada filter ini.</p>')+'</div></section><div class="mt-6 flex gap-2 flex-wrap"><a href="https://docs.google.com/spreadsheets/d/1DwQNbu8KstZnm8PKE7d0Wtdf7Ox9pH4IgdSu3KQnemc/edit?gid=1742374499#gid=1742374499" target="_blank" rel="noopener noreferrer" class="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold">Buka Rekap Google Sheet</a><button onclick="resetAllTasksCache()" class="px-4 py-2 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold">Reset Status Tugas</button></div>';
    monMount('Ringkasan Monitoring Tim','Lihat penyelesaian, tugas tertunda, dan personel yang perlu ditindaklanjuti.',content);
}
function renderBmActionDashboard(bm) {
    const relation=monitoringTeamRelations.find(x=>x.bmUsername===bm.username),abms=relation?relation.abms:[];
    const tasks=monTasks(),mine=tasks.filter(t=>getAssignedUsersForTask(t).some(u=>u.username===bm.username)),myDone=mine.filter(t=>isTaskCompletedByUser(t,bm)).length;
    const stats=abms.map(abm=>{const list=tasks.filter(t=>getAssignedUsersForTask(t).some(u=>u.username===abm.username));return {...abm,tasks:list,done:list.filter(t=>isTaskCompletedByUser(t,abm)).length};});
    const abmTotal=stats.reduce((n,a)=>n+a.tasks.length,0),abmDone=stats.reduce((n,a)=>n+a.done,0);
    const abmCards=stats.map(a=>{const pct=a.tasks.length?Math.round(a.done/a.tasks.length*100):0;const pending=a.tasks.filter(t=>!isTaskCompletedByUser(t,a)).map(t=>'<div class="rounded-xl border border-amber-100 bg-amber-50/60 p-3 mt-2"><div class="flex justify-between gap-2"><p class="text-xs font-extrabold">'+monEsc(t.Judul_Tugas||'-')+'</p>'+monBadge(monStatus(t,a))+'</div><p class="text-[10px] text-slate-500 mt-1">'+monEsc(t.Jenis_Tugas)+' · '+monEsc(t.Detail_Jadwal||'-')+'</p><button type="button" data-abm-name="'+monEsc(a.name)+'" data-task-title="'+monEsc(t.Judul_Tugas||'')+'" data-task-schedule="'+monEsc(t.Detail_Jadwal||'')+'" onclick="remindABM(this)" class="mt-2 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[10px] font-extrabold">Ingatkan</button></div>').join('');return '<article class="rounded-2xl border border-slate-200 bg-white p-4"><div class="flex justify-between"><div><h5 class="text-sm font-extrabold">'+monEsc(a.name)+'</h5><p class="text-[11px] text-slate-500 mt-1">'+a.done+'/'+a.tasks.length+' tugas selesai · '+(a.tasks.length-a.done)+' belum selesai</p></div><b class="text-sm '+(pct===100?'text-emerald-700':'text-amber-700')+'">'+pct+'%</b></div><div class="h-2 bg-slate-100 rounded-full mt-3 overflow-hidden"><div class="h-full '+(pct===100?'bg-emerald-500':'bg-amber-400')+'" style="width:'+pct+'%"></div></div><div class="mt-3">'+(pending||'<p class="text-xs text-emerald-700 font-semibold">Semua tugas ABM ini sudah selesai.</p>')+'</div></article>';}).join('');
    const myCards=mine.map(t=>monTaskCard(t,bm,true)).join('');
    const note=!abms.length?'<p class="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">Relasi ABM akun ini belum ditemukan pada data Store Submission. Progress ABM tidak ditampilkan agar tidak salah mengaitkan personel.</p>':'';
    const content='<div class="grid grid-cols-2 xl:grid-cols-4 gap-3 mb-6">'+monKpi('Tugas saya',mine.length,'Penugasan akun BM','slate','clipboard-list')+monKpi('Saya selesai',myDone,'Sudah dituntaskan','emerald','check-circle-2')+monKpi('ABM di bawah saya',abms.length,'Sesuai data store','slate','users')+monKpi('Tugas ABM tertunda',abmTotal-abmDone,'Perlu Anda follow up','amber','bell-ring')+'</div>'+note+'<section class="mb-7"><h4 class="text-sm font-black mb-3">Tugas Saya</h4><div class="grid grid-cols-1 xl:grid-cols-2 gap-3">'+(myCards||'<p class="text-xs text-slate-400">Tidak ada tugas personal pada filter ini.</p>')+'</div></section><section><div class="flex justify-between gap-2 mb-3"><h4 class="text-sm font-black">Progress ABM di Bawah Tanggung Jawab Saya</h4><span class="text-xs font-bold text-slate-500">'+abmDone+'/'+abmTotal+' selesai</span></div><div class="grid grid-cols-1 xl:grid-cols-2 gap-3">'+(abmCards||'<p class="text-xs text-slate-400">Belum ada data ABM yang terhubung dengan BM ini.</p>')+'</div></section>';
    monMount('Monitoring Area BM','Pantau tugas pribadi dan progress ABM tanpa mengubah status penyelesaian mereka.',content);
}
function renderAbmActionDashboard(user) {
    const tasks=monTasks().filter(t=>getAssignedUsersForTask(t).some(u=>u.username===user.username)),done=tasks.filter(t=>isTaskCompletedByUser(t,user)).length;
    const cards=tasks.map(t=>monTaskCard(t,user,true)).join('');
    const content='<div class="grid grid-cols-2 xl:grid-cols-3 gap-3 mb-6">'+monKpi('Total tugas',tasks.length,'Penugasan untuk Anda','slate','clipboard-list')+monKpi('Sudah selesai',done,'Sudah dituntaskan','emerald','check-circle-2')+monKpi('Belum selesai',tasks.length-done,'Perlu diselesaikan','amber','clock')+'</div><h4 class="text-sm font-black mb-3">Daftar Tugas Saya</h4><div class="grid grid-cols-1 xl:grid-cols-2 gap-3">'+(cards||'<p class="text-xs text-slate-400">Tidak ada tugas pada filter ini.</p>')+'</div>';
    monMount('Tugas Saya','Prioritaskan tugas yang belum selesai dan periksa jadwal pengerjaannya.',content);
}
window.remindABM=async function(button) {
    if(!button||button.disabled)return;
    const msg='Halo '+(button.dataset.abmName||'ABM')+', mohon follow up penyelesaian tugas "'+(button.dataset.taskTitle||'Tugas')+'" dengan jadwal '+(button.dataset.taskSchedule||'-')+'. Silakan update status setelah selesai. Terima kasih.';
    try {
        if(navigator.clipboard&&window.isSecureContext){await navigator.clipboard.writeText(msg);alert('Pesan pengingat berhasil disalin. Silakan kirim kepada ABM melalui kanal komunikasi tim.');}
        else window.prompt('Salin pesan pengingat berikut dan kirim kepada ABM:',msg);
    } catch(e){window.prompt('Salin pesan pengingat berikut dan kirim kepada ABM:',msg);}
};
function renderMonitoringTable() {
    const tbody=document.getElementById('monitoringTableBody');if(!tbody)return;
    const username=(sessionStorage.getItem('portalUser')||'').toLowerCase().trim(),role=(sessionStorage.getItem('portalRole')||'').toUpperCase().trim();
    if(role==='ADMIN'||username==='admin'){renderAdminActionDashboard();return;}
    const user=SYSTEM_TEAM.find(u=>u.username===username)||{username,name:username,role};
    if(role==='BM'||user.role==='BM'){renderBmActionDashboard(user);return;}
    if(role==='ABM'||user.role==='ABM'){renderAbmActionDashboard(user);return;}
    const table=tbody.closest('table');if(table)table.classList.remove('hidden');
    const panel=document.getElementById('superiorSummaryContainer');if(panel)panel.remove();
    renderUserTaskTable(tbody,username,role.toLowerCase());
}
