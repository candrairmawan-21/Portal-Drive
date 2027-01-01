<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <script>
        /* Tema dipasang sebelum halaman digambar agar tidak berkedip. Default: cobalt. */
        (function () {
            var t = 'cobalt';
            try { t = localStorage.getItem('portalTheme') || t; } catch (e) {}
            document.documentElement.setAttribute('data-theme', t);
        })();
        window.setPortalTheme = function (t) {
            document.documentElement.setAttribute('data-theme', t);
            try { localStorage.setItem('portalTheme', t); } catch (e) {}
            location.reload(); // chart & komponen dibuat ulang dengan warna tema baru
        };
    </script>
    <title>Midnorth Data Portal - Sales Intelligence Center</title>
    <link rel="icon" type="image/png" href="assets/logo-midnorth.png">
    
    <!-- Dependensi Pihak Ketiga (Tailwind, Lucide Icons, Chart.js, Excel & FileSaver) -->
    <script src="https://cdn.tailwindcss.com"></script>
    <!-- Warna dibaca dari variabel CSS tema (css/theme.css). Ganti tema = ganti <html data-theme>. Detail: docs/AI_HANDOFF.md §3.7 -->
    <script>
        (function () {
            var ramp = function (p) {
                var o = {};
                [50,100,200,300,400,500,600,700,800,900,950].forEach(function (k) { o[k] = 'rgb(var(--' + p + '-' + k + ') / <alpha-value>)'; });
                return o;
            };
            tailwind.config = {
                theme: { extend: {
                    colors: { slate: ramp('n'), gray: ramp('n'), amber: ramp('a'), orange: ramp('a'),
                              indigo: ramp('s'), blue: ramp('s'), cyan: ramp('s'), violet: ramp('s') },
                    borderRadius: { lg:'6px', xl:'6px', '2xl':'8px', '3xl':'8px' },
                    boxShadow: {
                        sm:'none',
                        DEFAULT:'0 1px 2px rgb(var(--n-900) / .06)',
                        md:'0 1px 2px rgb(var(--n-900) / .06)',
                        lg:'0 1px 3px rgb(var(--n-900) / .08)',
                        xl:'0 2px 6px rgb(var(--n-900) / .08)',
                        '2xl':'0 4px 12px rgb(var(--n-900) / .14)'
                    },
                    letterSpacing: { wider:'0.04em', widest:'0.06em' }
                } }
            };
        })();
    </script>
    
    <!-- FONT BARU: GENERAL SANS (Fontshare) - Tidak umum digunakan AI, sangat nyaman dibaca -->
    <link href="https://api.fontshare.com/v2/css?f[]=general-sans@300,400,500,600,700&display=swap" rel="stylesheet">
    <style>
        body, input, select, button, textarea, table {
            font-family: 'General Sans', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
        }
        /* RTM Center flyout: panel dipindah ke body agar tidak terpotong sidebar */
        .rtm-flyout-panel {
            display: none;
            position: fixed;
            z-index: 99999;
            width: 220px;
            margin: 0;
        }
        .rtm-flyout-panel.rtm-visible {
            display: block !important;
        }
    </style>

    <script src="https://unpkg.com/lucide@latest"></script>
    <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.3.0/exceljs.min.js"></script>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/FileSaver.js/2.0.5/FileSaver.min.js"></script>
    <script src="https://cdn.sheetjs.com/xlsx-latest/package/dist/xlsx.full.min.js"></script>
    
    <!-- Menghubungkan Style Khusus -->
    <link rel="stylesheet" href="css/style.css?v=20270101b">

    <link rel="stylesheet" href="css/theme.css?v20261229">


<style id="logo-render-fix">
  img[src^="assets/logo-midnorth"] {
    object-fit: contain;
    display: block;
    max-width: 100%;
    height: auto;
  }
</style>

    <link rel="stylesheet" href="css/login.css?v=2">
<link rel="stylesheet" href="css/audit.css?v=10">
<style>
body:not([data-role="admin"]) .only-admin,
body:not([data-role="admin"]):not([data-role="bm"]) .only-bm-admin { display: none !important; }
</style>
    <link rel="stylesheet" href="css/stock-take.css?v=1">
</head>
<body class="min-h-screen text-slate-800 antialiased selection:bg-amber-500 selection:text-white overflow-hidden flex" id="mainBody">

    <!-- MODAL 1: OVERLAY LOGIN PORTAL -->
    <div id="loginOverlay" class="fixed inset-0 bg-slate-900 flex items-center justify-center z-[9999] p-4 transition-all duration-500">
        <div id="lgCard" class="lg-card">
            <img src="assets/logo-midnorth.png" alt="Logo" class="lg-logo">
            <h2 class="text-xl font-extrabold">Midnorth <span style="color:#fbbf24">Data Portal</span></h2>
            <form id="lgStep1" class="lg-step">
                <input type="text" id="usernameInput" class="lg-input" required autocomplete="username" autocapitalize="none" aria-label="Username" placeholder="Ketik username Anda">
                <button type="submit" class="lg-btn">Lanjut</button>
            </form>
            <div id="lgStep2" class="lg-step" hidden>
                <div class="lg-user" style="margin-top:1rem"><span id="lgName"></span><button type="button" id="lgBack">Ganti</button></div>
                <p id="lgTitle" class="lg-title"></p>
                <div class="lg-pin">
                    <input id="pinInput" type="text" inputmode="numeric" autocomplete="off" maxlength="6" aria-label="PIN 6 digit">
                    <div class="lg-box"></div><div class="lg-box"></div><div class="lg-box"></div><div class="lg-box"></div><div class="lg-box"></div><div class="lg-box"></div>
                </div>
                <p id="lgMsg" class="lg-msg" aria-live="polite"></p>
                <label class="lg-show"><input type="checkbox" id="lgShow"> Tampilkan PIN</label>
            </div>
        </div>
    </div>

    <!-- MODAL 2: KONFIRMASI PASSWORD AKSES EKSTERNAL -->
    <div id="passwordModal" class="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-[9998] p-4 hidden">
        <div class="bg-white w-full max-w-sm rounded-3xl shadow-2xl border border-slate-100 p-6 text-center relative">
            <button onclick="closePasswordModal()" class="absolute top-4 right-4 text-slate-400 hover:text-slate-700 p-1.5 rounded-xl hover:bg-slate-100 transition">
                <i data-lucide="x" class="w-4 h-4"></i>
            </button>
            <div class="w-12 h-12 bg-amber-50 text-amber-500 rounded-2xl flex items-center justify-center mx-auto mb-4">
                <i data-lucide="key-round" class="w-6 h-6"></i>
            </div>
            <h3 class="text-base font-black text-slate-800 mb-1">Akses Memerlukan Password</h3>
            <p class="text-xs text-slate-500 font-medium mb-4">Catat, silahkan login lagi untuk akses menu ini</p>
            
            <div class="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 flex items-center justify-between mb-5">
                <span id="modalPasswordText" class="text-sm font-extrabold text-slate-700 tracking-wider"></span>
                <button onclick="copyModalPassword()" class="px-3 py-1.5 bg-slate-900 hover:bg-amber-500 text-white text-xs font-bold rounded-xl transition flex items-center gap-1.5">
                    <i data-lucide="copy" class="w-3.5 h-3.5"></i> <span id="copyBtnText">Copy</span>
                </button>
            </div>

            <button onclick="confirmAndOpenLink()" class="w-full py-3 bg-slate-900 hover:bg-amber-500 text-white text-sm font-bold rounded-2xl shadow-md transition-all">
                Lanjutkan ke Tab Baru
            </button>
        </div>
    </div>

    <!-- MODAL 3: HANDBOOK ATTITUDE QUOTE POP-UP -->
    <div id="attitudeModal" class="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-[10000] p-4 hidden">
        <div class="bg-white w-full max-w-lg rounded-3xl shadow-2xl border border-slate-100 p-6 sm:p-8 text-center relative animate-[fadeIn_0.3s_ease-out]">
            <div class="w-12 h-12 bg-amber-50 text-amber-500 rounded-2xl flex items-center justify-center mx-auto mb-3">
                <i data-lucide="quote" class="w-6 h-6"></i>
            </div>
            <h3 class="text-base sm:text-lg font-black text-slate-800 mb-1">Pesan Buku Panduan Portal</h3>
            <p class="text-xs text-slate-400 font-medium mb-4">Pesan penting untuk seluruh anggota tim</p>
            
            <div class="flex justify-end mb-3">
                <select id="attitudeLangSelect" onchange="changeAttitudeLanguage(this.value)" class="text-xs font-bold bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 focus:outline-none focus:border-amber-500 text-slate-700 cursor-pointer">
                    <option value="en">🇬🇧 English (Original)</option>
                    <option value="id">🇮🇩 Bahasa Indonesia</option>
                    <option value="su">🟢 Basa Sunda</option>
                    <option value="jv">🟠 Basa Jawa</option>
                </select>
            </div>

            <div class="bg-amber-50/60 border border-amber-100 rounded-2xl p-4 sm:p-5 mb-6 text-left shadow-inner">
                <p id="attitudeQuoteText" class="text-xs sm:text-sm font-semibold text-slate-700 italic leading-relaxed"></p>
            </div>

            <button onclick="closeAttitudeModal()" class="w-full py-3.5 bg-slate-900 hover:bg-amber-500 text-white text-sm font-bold rounded-2xl shadow-md transition-all flex items-center justify-center gap-2">
                <i data-lucide="check-circle-2" class="w-4 h-4"></i> Saya Mengerti & Lanjutkan
            </button>
        </div>
    </div>

    <!-- NAVIGASI: SIDEBAR UTAMA -->
    <aside id="sidebarMenu" class="w-64 sidebar-transition bg-slate-900 text-slate-400 h-screen flex-shrink-0 flex flex-col justify-between p-4 border-r border-slate-800 z-40 fixed md:static -translate-x-full md:translate-x-0 overflow-hidden">
        <div class="w-full">
            <div class="flex items-center justify-between border-b border-slate-800 pb-4 mb-6 header-container">
                <div class="flex items-center gap-3 logo-text-group">
                    <img src="assets/logo-midnorth.png" alt="Logo" class="h-10 w-auto object-contain bg-white rounded-lg p-1 flex-shrink-0">
                    <div class="sidebar-text-element">
                        <h1 class="font-black text-white tracking-tight leading-none"><span class="block text-[22px]">Midnorth</span><span class="block text-[13px] mt-0.5">Portal</span></h1>
                    </div>
                </div>
                <button onclick="toggleSidebarCollapse()" class="hidden md:flex p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700 transition">
                    <i data-lucide="chevron-left" id="collapseBtnIcon" class="w-4 h-4"></i>
                </button>
            </div>

            <nav class="space-y-2">
                <button onclick="switchView('home')" id="menu-home" class="w-full flex items-center gap-3 px-4 py-3 rounded-xl font-bold text-sm text-slate-400 hover:bg-slate-800 hover:text-white transition-all whitespace-nowrap">
                    <i data-lucide="home" class="w-4 h-4 flex-shrink-0"></i> 
                    <span class="sidebar-text-element">Beranda</span>
                </button>
                <button onclick="switchView('files')" id="menu-files" class="w-full flex items-center gap-3 px-4 py-3 rounded-xl font-bold text-sm text-slate-400 hover:bg-slate-800 hover:text-white transition-all whitespace-nowrap">
                    <i data-lucide="folder-open" class="w-4 h-4 flex-shrink-0"></i> 
                    <span class="sidebar-text-element">File Manager</span>
                </button>
                

                <!-- MENU MONITORING (flyout: UPT, Sales, Audit, Tugas) -->
                <div id="menu-monitoring-group" class="w-full rtm-flyout">
                    <button type="button" id="nav-monitoring-dropdown" aria-expanded="false" aria-controls="monitoringSubMenu"
                        class="w-full flex items-center gap-3 px-4 py-3 rounded-xl font-bold text-sm text-slate-400 hover:bg-slate-800 hover:text-white transition-all whitespace-nowrap group">
                        <i data-lucide="activity" class="w-4 h-4 flex-shrink-0 group-hover:text-amber-500 transition-colors"></i>
                        <span class="sidebar-text-element flex items-center justify-between w-full">
                            <span>Monitoring</span>
                            <i data-lucide="chevron-right" class="w-3.5 h-3.5 transition-transform duration-200"></i>
                        </span>
                    </button>
                    <div id="monitoringSubMenu" class="rtm-flyout-panel min-w-[220px] rounded-xl border border-slate-700 bg-slate-900 p-2 shadow-2xl space-y-1">
                        <button type="button" id="menu-dashboard" onclick="switchView('dashboard')"
                            class="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-semibold text-slate-400 hover:bg-slate-800 hover:text-white transition-all group whitespace-nowrap">
                            <i data-lucide="bar-chart-3" class="w-4 h-4 flex-shrink-0 group-hover:text-amber-500 transition-colors"></i>
                            <span>Performa UPT</span>
                        </button>
                        <button type="button" id="menu-sales" onclick="switchView('sales')"
                            class="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-semibold text-slate-400 hover:bg-slate-800 hover:text-white transition-all group whitespace-nowrap">
                            <i data-lucide="trending-up" class="w-4 h-4 flex-shrink-0 group-hover:text-amber-500 transition-colors"></i>
                            <span>Sales Monitoring</span>
                        </button>
                        <button type="button" id="menu-audit" onclick="switchView('audit')"
                            class="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-semibold text-slate-400 hover:bg-slate-800 hover:text-white transition-all group whitespace-nowrap">
                            <i data-lucide="clipboard-check" class="w-4 h-4 flex-shrink-0 group-hover:text-amber-500 transition-colors"></i>
                            <span>Weekly Audit</span>
                        </button>
                        <button type="button" id="menu-monitoring" onclick="switchView('monitoring')"
                            class="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-semibold text-slate-400 hover:bg-slate-800 hover:text-white transition-all group whitespace-nowrap">
                            <i data-lucide="list-checks" class="w-4 h-4 flex-shrink-0 group-hover:text-amber-500 transition-colors"></i>
                            <span>Monitoring Tugas</span>
                        </button>
                        <button type="button" id="menu-stocktake" onclick="switchView('stocktake')"
                            class="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-semibold text-slate-400 hover:bg-slate-800 hover:text-white transition-all group whitespace-nowrap">
                            <i data-lucide="calendar-clock" class="w-4 h-4 flex-shrink-0 group-hover:text-amber-500 transition-colors"></i>
                            <span>Jadwal Stock Take</span>
                        </button>
                    </div>
                </div>

                <button onclick="switchView('damage')" id="nav-damage" class="w-full flex items-center gap-3 px-4 py-3 rounded-xl font-bold text-sm text-slate-400 hover:bg-slate-800/50 hover:text-white transition-all group">
                    <i data-lucide="file-warning" class="w-4 h-4 text-slate-500 group-hover:text-amber-500 transition-colors flex-shrink-0"></i>
                    <span class="sidebar-text-element">F003 Builder</span>
                </button>
                
                <!-- MENU PENGAJUAN (flyout: Pengajuan SC, Initiative TF) -->
                <div id="menu-pengajuan-group" class="w-full rtm-flyout">
                    <button type="button" id="nav-pengajuan-dropdown" aria-expanded="false" aria-controls="pengajuanSubMenu"
                        class="w-full flex items-center gap-3 px-4 py-3 rounded-xl font-bold text-sm text-slate-400 hover:bg-slate-800 hover:text-white transition-all whitespace-nowrap group">
                        <i data-lucide="send" class="w-4 h-4 flex-shrink-0 group-hover:text-amber-500 transition-colors"></i>
                        <span class="sidebar-text-element flex items-center justify-between w-full">
                            <span>Pengajuan</span>
                            <i data-lucide="chevron-right" class="w-3.5 h-3.5 transition-transform duration-200"></i>
                        </span>
                    </button>
                    <div id="pengajuanSubMenu" class="rtm-flyout-panel min-w-[220px] rounded-xl border border-slate-700 bg-slate-900 p-2 shadow-2xl space-y-1">
                        <button type="button" id="nav-pengajuan-sc" onclick="switchView('pengajuan-sc')"
                            class="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-semibold text-slate-400 hover:bg-slate-800 hover:text-white transition-all group whitespace-nowrap">
                            <i data-lucide="file-up" class="w-4 h-4 flex-shrink-0 group-hover:text-amber-500 transition-colors"></i>
                            <span>Pengajuan SC</span>
                        </button>
                        <button type="button" id="nav-pengajuan-tf" onclick="switchView('pengajuan-tf')"
                            class="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-semibold text-slate-400 hover:bg-slate-800 hover:text-white transition-all group whitespace-nowrap">
                            <i data-lucide="arrow-left-right" class="w-4 h-4 flex-shrink-0 group-hover:text-amber-500 transition-colors"></i>
                            <span>Initiative TF</span>
                        </button>
                    </div>
                </div>


                <button onclick="switchView('maintenance')" id="menu-maintenance" class="w-full flex items-center gap-3 px-4 py-3 rounded-xl font-bold text-sm text-slate-400 hover:bg-slate-800 hover:text-white transition-all whitespace-nowrap">
                    <i data-lucide="layout-grid" class="w-4 h-4 flex-shrink-0"></i> 
                    <span class="sidebar-text-element">Layout Toko</span>
                </button>

                <button onclick="switchView('superior-visit')" id="menu-superior-visit" class="w-full flex items-center gap-3 px-4 py-3 rounded-xl font-bold text-sm text-slate-400 hover:bg-slate-800 hover:text-white transition-all whitespace-nowrap">
                    <i data-lucide="clipboard-check" class="w-4 h-4 flex-shrink-0"></i>
                    <span class="sidebar-text-element">Superior Visit</span>
                </button>

                <button onclick="switchView('ai-sop')" id="menu-ai-sop" class="w-full flex items-center gap-3 px-4 py-3 rounded-xl font-bold text-sm text-slate-400 hover:bg-slate-800 hover:text-white transition-all whitespace-nowrap group relative overflow-hidden">
                    <div class="absolute inset-0 bg-emerald-500/10 opacity-0 group-hover:opacity-100 transition-opacity"></div>
                    <i data-lucide="bot" class="w-4 h-4 flex-shrink-0 text-[#39FF14] animate-pulse"></i> 
                    <span class="sidebar-text-element flex items-center justify-between w-full">
                        <span class="group-hover:text-[#39FF14] transition-colors">S.W.I.F.T.</span>
                        <span class="text-[9px] bg-[#39FF14]/20 text-[#39FF14] border border-[#39FF14]/30 px-1.5 py-0.5 rounded font-black uppercase tracking-wider animate-bounce">NEW</span>
                    </span>
                </button>

                <!-- RTM CENTER: QUICK LINKS -->
                <div id="menu-rtm-center-group" class="w-full rtm-flyout">
                    <button type="button" id="nav-rtm-dropdown" aria-expanded="false" aria-controls="rtmSubMenu"
                        class="w-full flex items-center gap-3 px-4 py-3 rounded-xl font-bold text-sm text-slate-400 hover:bg-slate-800 hover:text-white transition-all whitespace-nowrap group">
                        <i data-lucide="layers" class="w-4 h-4 flex-shrink-0 group-hover:text-amber-500 transition-colors"></i>
                        <span class="sidebar-text-element flex items-center justify-between w-full">
                            <span>RTM Center</span>
                            <i id="rtmChevron" data-lucide="chevron-right" class="w-3.5 h-3.5 transition-transform duration-200"></i>
                        </span>
                    </button>
                    <div id="rtmSubMenu" class="rtm-flyout-panel min-w-[220px] rounded-xl border border-slate-700 bg-slate-900 p-2 shadow-2xl space-y-1">
                        <a href="https://script.google.com/a/macros/mrdiy.com/s/AKfycbzMJ9vSrf0vtwkL8WU47XDPaDVZqecQs2YAtrtip5UtAB4wGyff33LKokTwsodbRRDbKw/exec"
                           target="_blank" rel="noopener noreferrer"
                           class="flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-semibold text-slate-400 hover:bg-slate-800 hover:text-white transition-all group whitespace-nowrap">
                            <i data-lucide="file-warning" class="w-4 h-4 flex-shrink-0 group-hover:text-amber-500 transition-colors"></i>
                            <span class="sidebar-text-element">QM Damage</span>
                        </a>
                        <a href="https://script.google.com/a/macros/mrdiy.com/s/AKfycbwKBq1zlFGwD8uk3gU1obO74WkGIQkYtB7sFwwS8xXWofNyTAVLBr96Ujt4ShGMxynBsA/exec"
                           target="_blank" rel="noopener noreferrer"
                           class="flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-semibold text-slate-400 hover:bg-slate-800 hover:text-white transition-all group whitespace-nowrap">
                            <i data-lucide="package-search" class="w-4 h-4 flex-shrink-0 group-hover:text-amber-500 transition-colors"></i>
                            <span class="sidebar-text-element">IB Pending</span>
                        </a>
                        <a href="https://sites.google.com/mrdiy.com/createdbylp/home"
                           target="_blank" rel="noopener noreferrer"
                           class="flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-semibold text-slate-400 hover:bg-slate-800 hover:text-white transition-all group whitespace-nowrap">
                            <i data-lucide="shield-check" class="w-4 h-4 flex-shrink-0 group-hover:text-amber-500 transition-colors"></i>
                            <span class="sidebar-text-element">Loss Prevention</span>
                        </a>
                    </div>
                </div>

                <!-- MENU ANALYZE CENTER (GABUNGAN BARU) -->
                <button onclick="switchView('analyze')" id="menu-analyze" class="w-full flex items-center gap-3 px-4 py-3 rounded-xl font-bold text-sm text-slate-400 hover:bg-slate-800 hover:text-white transition-all whitespace-nowrap group">
                    <i data-lucide="pie-chart" class="w-4 h-4 text-amber-500 flex-shrink-0"></i>
                    <span class="sidebar-text-element flex items-center gap-2">
                        Analyze Center 
                        <span class="text-[9px] bg-amber-500/20 text-amber-400 px-1.5 py-0.5 rounded font-bold uppercase tracking-wider">Beta</span>
                    </span>
                </button>
                
                <!-- JAWARA CENTER: QUICK TOOLS -->
                <div id="menu-jawara-center-group" class="w-full rtm-flyout">
                    <button type="button" id="nav-jawara-dropdown" aria-expanded="false" aria-controls="jawaraSubMenu"
                        class="w-full flex items-center gap-3 px-4 py-3 rounded-xl font-bold text-sm text-slate-400 hover:bg-slate-800 hover:text-white transition-all whitespace-nowrap group">
                        <i data-lucide="award" class="w-4 h-4 flex-shrink-0 group-hover:text-amber-500 transition-colors"></i>
                        <span class="sidebar-text-element flex items-center justify-between w-full">
                            <span>JAWARA Center</span>
                            <i id="jawaraChevron" data-lucide="chevron-right" class="w-3.5 h-3.5 transition-transform duration-200"></i>
                        </span>
                    </button>
                    <div id="jawaraSubMenu" class="rtm-flyout-panel min-w-[220px] rounded-xl border border-slate-700 bg-slate-900 p-2 shadow-2xl space-y-1">
                        <a href="#" id="menu-cek-pengiriman" onclick="openCekPengiriman(event)"
                           class="flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-semibold text-slate-400 hover:bg-slate-800 hover:text-white transition-all group whitespace-nowrap">
                            <i data-lucide="truck" class="w-4 h-4 flex-shrink-0 group-hover:text-amber-500 transition-colors"></i>
                            <span class="sidebar-text-element">Cek Pengiriman Barang</span>
                        </a>
                        <a href="#" id="menu-cek-barcode" onclick="openCekBarcode(event)"
                           class="flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-semibold text-slate-400 hover:bg-slate-800 hover:text-white transition-all group whitespace-nowrap">
                            <i data-lucide="scan-barcode" class="w-4 h-4 flex-shrink-0 group-hover:text-amber-500 transition-colors"></i>
                            <span class="sidebar-text-element">Cek Barcode</span>
                        </a>
                        <a href="#" id="menu-cek-sku" onclick="openCekDataSKU(event)"
                           class="flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-semibold text-slate-400 hover:bg-slate-800 hover:text-white transition-all group whitespace-nowrap">
                            <i data-lucide="search" class="w-4 h-4 flex-shrink-0 group-hover:text-amber-500 transition-colors"></i>
                            <span class="sidebar-text-element">Cek Data SKU</span>
                        </a>
                        <a href="https://www.jawara26.biz.id/" id="menu-portal-jawara" target="_blank" rel="noopener noreferrer"
                           class="flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-semibold text-slate-400 hover:bg-slate-800 hover:text-white transition-all group whitespace-nowrap">
                            <i data-lucide="globe" class="w-4 h-4 flex-shrink-0 group-hover:text-amber-500 transition-colors"></i>
                            <span class="sidebar-text-element">Portal Jawara</span>
                        </a>
                        <a href="https://jawaranya.my.id/#/login" id="menu-absensi-team-support" target="_blank" rel="noopener noreferrer"
                           class="flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-semibold text-slate-400 hover:bg-slate-800 hover:text-white transition-all group whitespace-nowrap">
                            <i data-lucide="calendar-check" class="w-4 h-4 flex-shrink-0 group-hover:text-amber-500 transition-colors"></i>
                            <span class="sidebar-text-element">Absensi Team Support</span>
                        </a>
                    </div>
                </div>
            </nav>
        </div>

        <div class="border-t border-slate-800 pt-4">
            <div class="mt-4 pt-3 border-t border-slate-800/60 text-center sidebar-text-element">
                <p class="text-[10px] font-bold text-slate-500 tracking-wider uppercase">
                    Engineered by <span class="text-amber-500 font-extrabold">Irmawan Labs</span>
                </p>
                <p class="text-[9px] text-slate-600 font-medium mt-0.5">© 2026 Irmawan Labs. All Rights Reserved.</p>
            </div>
            <div class="theme-picker sidebar-text-element"><span>Tema</span><span class="theme-dot" data-theme-btn="cobalt" role="button" tabindex="0" title="Cobalt" onclick="setPortalTheme('cobalt')" onkeydown="if(event.key==='Enter')setPortalTheme('cobalt')" style="background-image:linear-gradient(135deg,#2F4FE0 50%,#FFC533 50%)"></span><span class="theme-dot" data-theme-btn="laut" role="button" tabindex="0" title="Laut" onclick="setPortalTheme('laut')" onkeydown="if(event.key==='Enter')setPortalTheme('laut')" style="background-image:linear-gradient(135deg,#0E7490 50%,#FF8A5B 50%)"></span><span class="theme-dot" data-theme-btn="anggur" role="button" tabindex="0" title="Anggur" onclick="setPortalTheme('anggur')" onkeydown="if(event.key==='Enter')setPortalTheme('anggur')" style="background-image:linear-gradient(135deg,#A21CAF 50%,#F9C74F 50%)"></span></div>
            <button onclick="logoutPortal()" class="w-full flex items-center gap-3 px-4 py-3 rounded-xl font-bold text-sm text-rose-400 hover:bg-rose-500/10 transition-all whitespace-nowrap mt-2">
                <i data-lucide="log-out" class="w-4 h-4 flex-shrink-0"></i> 
                <span class="sidebar-text-element">Keluar Portal</span>
            </button>
        </div>
    </aside>

    <div id="sidebarBackdrop" onclick="toggleSidebarMobile()" class="fixed inset-0 bg-black/40 z-30 hidden md:hidden"></div>

    <!-- NAVIGASI BAWAH (HP): tampil hanya < 768px lewat class `has-bottom-nav` di <body> (lihat css/style.css & js/home.js) -->
    <nav id="bottomNav" aria-label="Navigasi bawah" class="fixed bottom-0 inset-x-0 z-[25] bg-white border-t border-slate-200">
        <button type="button" data-bn-view="home" onclick="switchView('home')" class="flex-1 flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-bold text-slate-500">
            <i data-lucide="home" class="w-5 h-5"></i><span>Beranda</span>
        </button>
        <button type="button" data-bn-view="sales" onclick="switchView('sales')" class="flex-1 flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-bold text-slate-500">
            <i data-lucide="trending-up" class="w-5 h-5"></i><span>Sales</span>
        </button>
        <button type="button" data-bn-view="dashboard" onclick="switchView('dashboard')" class="flex-1 flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-bold text-slate-500">
            <i data-lucide="bar-chart-3" class="w-5 h-5"></i><span>UPT</span>
        </button>
        <button type="button" id="bn-monitoring" data-bn-view="monitoring" onclick="switchView('monitoring')" class="flex-1 flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-bold text-slate-500">
            <i data-lucide="clipboard-check" class="w-5 h-5"></i><span>Tugas</span>
        </button>
        <button type="button" onclick="toggleSidebarMobile()" class="flex-1 flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-bold text-slate-500">
            <i data-lucide="menu" class="w-5 h-5"></i><span>Menu</span>
        </button>
    </nav>

    <!-- AREA KERJA UTAMA & HEADER -->
    <div class="flex-1 flex flex-col h-screen overflow-y-auto w-full min-w-0 relative">
        <header class="bg-white/70 backdrop-blur-xl shadow-sm sticky top-0 z-20 border-b border-slate-200/50">
            <div class="container mx-auto px-6 py-4 flex justify-between items-center gap-4">
                <div class="flex items-center gap-3">
                    <button onclick="toggleSidebarMobile()" class="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl md:hidden">
                        <i data-lucide="menu" class="w-5 h-5"></i>
                    </button>
                    <div class="min-w-0">
                        <h2 id="pageTitle" class="text-base font-extrabold tracking-tight text-slate-800">File Manager</h2>
                        <time id="headerClock" class="block text-[11px] font-bold text-slate-500 tabular-nums whitespace-nowrap"></time>
                    </div>
                </div>
                
                <div class="flex items-center gap-3">
                    <div id="userInfoDisplay" class="hidden sm:flex items-center gap-2 px-3.5 py-2 bg-slate-100/80 border border-slate-200/80 rounded-2xl text-xs font-bold text-slate-600 shadow-inner"></div>

                    <button onclick="toggleInboxModal()" class="relative p-2.5 rounded-2xl bg-slate-100 hover:bg-amber-50 text-slate-600 hover:text-amber-600 transition-all flex items-center justify-center">
                        <i data-lucide="bell" class="w-5 h-5"></i>
                        <span id="inboxBadge" class="absolute -top-1 -right-1 bg-rose-500 text-white text-[9px] font-bold w-4 h-4 rounded-full flex items-center justify-center hidden">0</span>
                    </button>

                    <div id="fileTools" class="flex items-center gap-3">
                        <div class="relative w-40 sm:w-64">
                            <span class="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                                <i data-lucide="search" class="h-4 w-4 text-slate-400"></i>
                            </span>
                            <input type="text" id="searchInput" placeholder="Cari berkas..." class="block w-full pl-11 pr-4 py-2 border border-slate-200/80 rounded-2xl bg-slate-50/50 placeholder-slate-400 focus:outline-none focus:bg-white focus:ring-4 focus:ring-amber-500/10 focus:border-amber-500 transition-all text-sm font-medium text-slate-700">
                        </div>
                        <button onclick="toggleViewLayout()" class="p-2 bg-white hover:bg-slate-50 border border-slate-200 rounded-2xl transition text-slate-600">
                            <i data-lucide="layout-list" id="viewToggleIcon" class="w-4 h-4"></i>
                        </button>
                    </div>
                </div>
            </div>
        </header>

        <!-- SEKSI 0: BERANDA "HARI INI" (isi diisi js/home.js) -->
        <main id="section-home" class="container mx-auto px-6 py-8 flex-1 hidden">
            <div class="flex flex-wrap items-end justify-between gap-3 mb-6">
                <div>
                    <p id="homeDate" class="text-xs font-bold text-slate-500 uppercase tracking-wider"></p>
                    <h3 id="homeGreeting" class="text-xl font-black text-slate-800 mt-1">Beranda</h3>
                </div>
                <div class="flex items-center gap-2 flex-wrap">
                    <button type="button" id="homeLayoutEditBtn" onclick="toggleHomeLayoutEdit()" class="flex items-center gap-2 px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 transition">
                        <i data-lucide="sliders-horizontal" class="w-4 h-4"></i> Atur Beranda
                    </button>
                    <button type="button" id="homeLayoutSaveBtn" onclick="saveHomeLayout()" class="hidden items-center gap-2 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 border border-emerald-600 rounded-xl text-xs font-bold text-white transition">
                        <i data-lucide="check" class="w-4 h-4"></i> Simpan
                    </button>
                    <button type="button" id="homeLayoutCancelBtn" onclick="cancelHomeLayoutEdit()" class="hidden items-center gap-2 px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 transition">Batal</button>
                    <button type="button" id="homeLayoutResetBtn" onclick="resetHomeLayout()" class="hidden items-center gap-2 px-3.5 py-2 bg-white hover:bg-rose-50 border border-slate-200 rounded-xl text-xs font-bold text-rose-600 transition">Reset</button>
                    <button type="button" id="homeRefreshBtn" onclick="loadHomeDashboard(true)" class="flex items-center gap-2 px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 transition">
                        <i data-lucide="refresh-cw" class="w-4 h-4"></i> Muat ulang
                    </button>
                </div>
            </div>

            <div id="home-bento-grid" class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
                <!-- 1. Stock Take: compact, content-fit card -->
                <section id="home-card-st" class="sm:col-span-2 xl:col-span-2 self-start bg-white border border-slate-200/80 rounded-2xl p-4 flex flex-col shadow-sm hover:shadow-md transition-shadow">
                    <div class="flex items-center justify-between gap-2 mb-2">
                        <h4 class="text-sm font-black text-slate-800">Menuju Stock Take (≤ 90 hari)</h4>
                        <button type="button" onclick="switchView('stocktake')" class="shrink-0 text-xs font-bold text-amber-600 hover:text-amber-700">Lihat detail &rarr;</button>
                    </div>
                    <div id="home-st-body"><div class="skeleton h-20 rounded-xl"></div></div>
                </section>

                <!-- 2. Sales -->
                <section id="home-card-sales" class="xl:col-span-1 bg-white border border-slate-200/80 rounded-2xl p-4 flex flex-col shadow-sm hover:shadow-md transition-shadow">
                    <div class="flex items-center justify-between gap-2 mb-2">
                        <div class="flex items-center gap-2">
                            <i data-lucide="trending-up" class="w-4 h-4 text-amber-500"></i>
                            <h4 class="text-sm font-black text-slate-800">Sales MTD</h4>
                        </div>
                        <span id="home-sales-period" class="text-[11px] font-bold text-slate-400"></span>
                    </div>
                    <div id="home-sales-body"><div class="skeleton h-20 rounded-xl"></div></div>
                    <button type="button" onclick="switchView('sales')" class="mt-3 self-start text-xs font-bold text-amber-600 hover:text-amber-700">Lihat detail &rarr;</button>
                </section>

                <!-- 3. UPT -->
                <section id="home-card-upt" class="xl:col-span-1 bg-white border border-slate-200/80 rounded-2xl p-4 flex flex-col shadow-sm hover:shadow-md transition-shadow">
                    <div class="flex items-center justify-between gap-2 mb-2">
                        <div class="flex items-center gap-2">
                            <i data-lucide="bar-chart-3" class="w-4 h-4 text-amber-500"></i>
                            <h4 class="text-sm font-black text-slate-800">UPT</h4>
                        </div>
                        <span id="home-upt-period" class="text-[11px] font-bold text-slate-400"></span>
                    </div>
                    <div id="home-upt-body"><div class="skeleton h-20 rounded-xl"></div></div>
                    <button type="button" onclick="switchView('dashboard')" class="mt-3 self-start text-xs font-bold text-amber-600 hover:text-amber-700">Lihat detail &rarr;</button>
                </section>

                <!-- 4. Store Layout Maintenance -->
                <section id="home-card-layout" class="hidden sm:col-span-2 xl:col-span-2 self-start bg-white border border-slate-200/80 rounded-2xl p-4 flex flex-col shadow-sm hover:shadow-md transition-shadow">
                    <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <div class="flex items-center gap-2">
                            <i data-lucide="layout-grid" class="w-4 h-4 text-amber-500"></i>
                            <h4 class="text-sm font-black text-slate-800">Store Layout Maintenance</h4>
                            <span class="text-[9px] font-black uppercase tracking-wider px-2 py-1 rounded-md bg-amber-50 text-amber-700">Admin</span>
                        </div>
                        <button type="button" onclick="switchView('maintenance')" class="shrink-0 text-xs font-bold text-amber-600 hover:text-amber-700">Buka Layout Toko &rarr;</button>
                    </div>
                    <div id="home-layout-body" class="min-h-20"><div class="skeleton h-28 rounded-xl"></div></div>
                </section>

                <!-- 5. Monitoring tugas -->
                <section id="home-card-tasks" class="sm:col-span-2 xl:col-span-2 self-start bg-white border border-slate-200/80 rounded-2xl p-4 flex flex-col shadow-sm hover:shadow-md transition-shadow">
                    <div class="flex items-center gap-2 mb-2">
                        <i data-lucide="clipboard-check" class="w-4 h-4 text-amber-500"></i>
                        <h4 class="text-sm font-black text-slate-800">Monitoring Tugas</h4>
                    </div>
                    <div id="home-tasks-body"><div class="skeleton h-20 rounded-xl"></div></div>
                    <button type="button" onclick="switchView('monitoring')" class="mt-3 self-start text-xs font-bold text-amber-600 hover:text-amber-700">Lihat detail &rarr;</button>
                </section>
            </div>
        </main>

        <!-- SEKSI 1: FILE MANAGER -->
        <main id="section-files" class="container mx-auto px-6 py-8 flex-1 hidden">
            <div class="flex items-center flex-wrap gap-2 text-sm text-slate-600 mb-6 bg-white/80 backdrop-blur-md p-4 rounded-2xl border border-slate-200/40 shadow-sm" id="breadcrumbs"></div>
            <div id="portalGrid" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                <div class="skeleton h-24 rounded-2xl"></div>
                <div class="skeleton h-24 rounded-2xl"></div>
            </div>
            <div id="noResults" class="hidden text-center py-20 bg-white/80 backdrop-blur-md rounded-3xl border border-slate-200/50 mt-4">
                <i data-lucide="folder-search" class="w-8 h-8 text-slate-400 mx-auto mb-3"></i>
                <h3 class="text-sm font-bold text-slate-700">Tidak ada folder atau berkas</h3>
            </div>
        </main>

        <!-- SEKSI 2: DASHBOARD UPT -->
        <main id="section-dashboard" class="container mx-auto px-6 py-8 flex-1 hidden">
            <div class="bg-white border border-slate-200/60 rounded-3xl p-5 shadow-sm mb-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                    <label class="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5">Slicer 1: Bulan</label>
                    <select id="slicerBulan" class="block w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-sm text-slate-700 focus:outline-none focus:border-amber-500">
                        <!-- Opsi bulan diisi OTOMATIS oleh dashboard.js dari kolom bulan
                             yang ada di sheet Summary (populateDashboardMonthSlicer_),
                             dan default-nya mengikuti bulan berjalan. Jangan hardcode
                             bulan di sini -- menambah kolom bulan baru di sheet sudah
                             cukup, tanpa mengubah kode. -->
                        <option value="">Memuat bulan...</option>
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5">Slicer 2: Kategori Grup</label>
                    <select id="slicerKategori" class="block w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-sm text-slate-700 focus:outline-none focus:border-amber-500">
                        <option value="all">All Data (Semua)</option>
                        <option value="bm">Branch Manager (BM)</option>
                        <option value="abm">Asst. Branch Manager (ABM)</option>
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5">Slicer 3: Pilih Nama</label>
                    <select id="slicerSpesifik" disabled class="block w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-xl font-semibold text-sm text-slate-700 focus:outline-none focus:border-amber-500 cursor-not-allowed">
                        <option value="all">-- Semua --</option>
                    </select>
                </div>
            </div>

            <div id="dashboard-loading" class="text-center py-12 skeleton rounded-3xl mb-6 hidden">
                <p class="text-sm font-bold text-slate-500">Mengkalkulasi matriks & grafik...</p>
            </div>
            
            <div class="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
                <div class="bg-white border border-slate-200/60 rounded-3xl p-6 shadow-sm flex flex-col justify-between">
                    <div>
                        <h3 class="text-sm font-black text-slate-800 flex items-center gap-2"><i data-lucide="trophy" class="w-4 h-4 text-amber-500"></i> Top 3 Performa Staff</h3>
                        <p class="text-xs text-slate-400 mt-0.5">Peringkat tertinggi nilai pencapaian UPT.</p>
                    </div>
                    <div id="podium-top-content"></div>
                </div>

                <div class="bg-white border border-slate-200/60 rounded-3xl p-6 shadow-sm flex flex-col justify-between">
                    <div>
                        <h3 class="text-sm font-black text-slate-800 flex items-center gap-2"><i data-lucide="alert-triangle" class="w-4 h-4 text-rose-500"></i> Bottom 3 Performa Staff</h3>
                        <p class="text-xs text-slate-400 mt-0.5">3 Nilai terendah evaluasi pencapaian UPT.</p>
                    </div>
                    <div id="podium-bottom-content"></div>
                </div>

                <div class="bg-white border border-slate-200/60 rounded-3xl p-6 shadow-sm flex flex-col justify-between">
                    <div>
                        <h3 class="text-sm font-black text-slate-800 flex items-center gap-2"><i data-lucide="bar-chart-4" class="w-4 h-4 text-amber-500"></i> Grafik Bar Chart Evaluasi</h3>
                        <p class="text-xs text-slate-400 mt-0.5">Akumulasi total poin nilai berdasarkan filter.</p>
                    </div>
                    <div class="h-56 w-full mt-4 relative">
                        <canvas id="bmChart"></canvas>
                    </div>
                </div>
            </div>

            <div class="bg-white border border-slate-200/60 rounded-3xl shadow-sm overflow-hidden mb-6">
                <div class="p-6 border-b border-slate-100 flex justify-between items-center">
                    <div>
                        <h3 class="text-sm font-black text-slate-800 flex items-center gap-2"><i data-lucide="table" class="w-4 h-4 text-amber-500"></i> Rangkuman UPT Sales</h3>
                        <p class="text-xs text-slate-400 mt-0.5">Data MTD UPT, Target UPT Lv 1, dan Achievement berdasarkan kolom CSV Sales.</p>
                    </div>
                </div>
                <div class="upt-table-scroll">
                    <table class="w-full text-left whitespace-nowrap">
                        <thead class="bg-slate-50 text-slate-500 border-b border-slate-200/60">
                            <tr>
                                <th class="px-5 py-4 text-center text-xs font-bold uppercase tracking-wider w-16">No</th>
                                <th class="px-5 py-4 text-xs font-bold uppercase tracking-wider">Store</th>
                                <th class="px-5 py-4 text-right text-xs font-bold uppercase tracking-wider">MTD UPT</th>
                                <th class="px-5 py-4 text-right text-xs font-bold uppercase tracking-wider">Target UPT Lv 1</th>
                                <th class="px-5 py-4 text-center text-xs font-bold uppercase tracking-wider">% Ach</th>
                            </tr>
                        </thead>
                        <tbody id="upt-sales-table-body" class="divide-y divide-slate-100">
                            <tr><td colspan="5" class="text-center py-6 text-sm font-bold text-slate-400">Memuat data UPT...</td></tr>
                        </tbody>
                    </table>
                </div>
            </div>
        </main>

        <!-- SEKSI 3: DASHBOARD SALES -->
        <main id="section-sales" class="container mx-auto px-6 py-8 flex-1 hidden">
            
            <!-- A. LANDING PAGE STATUS BANNER + SOURCE SELECTOR + UPLOAD BUTTON -->
            <div class="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl mb-6 text-white flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">
                <div class="space-y-1.5">
                    <div class="flex items-center gap-3">
                        <span class="px-3 py-1 bg-amber-500/20 border border-amber-500/40 text-amber-400 text-[10px] font-black rounded-full uppercase tracking-wider">
                            Sales Intelligence Center
                        </span>
                    </div>
                    <h1 class="text-2xl font-black tracking-tight text-white">Sales & Revenue Performance Monitoring</h1>
                    <p id="update-date" class="text-[10px] text-amber-400 font-bold uppercase tracking-widest mt-1"></p>
                </div>

                <!-- SELECTOR REALTIME DATA SOURCE + TOMBOL UPLOAD PDF -->
                <div class="inline-flex flex-wrap items-center gap-2">
                    <div class="inline-flex items-center bg-slate-800/80 p-1.5 rounded-2xl border border-slate-700/80 shadow-inner">
                        <button id="btn-src-submission" onclick="switchSalesSource('SUBMISSION')" 
                                class="px-4 py-2 rounded-xl text-xs font-black bg-white text-slate-900 shadow-sm transition-all">
                            Store Submission
                        </button>
                        <button id="btn-src-official" onclick="switchSalesSource('OFFICIAL_IT')" 
                                class="px-4 py-2 rounded-xl text-xs font-bold text-slate-400 hover:text-white transition-all">
                            Official IT Report
                        </button>
                    </div>

                    <!-- TOMBOL UPLOAD PDF OFFICIAL -->
                    <button onclick="openUploadPdfModal()" data-upload="pdf" 
                            class="only-admin flex items-center gap-2 px-4 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-black rounded-2xl shadow-md transition-all">
                        <i data-lucide="upload-cloud" class="w-4 h-4"></i>
                        <span>Upload PDF IT</span>
                    </button>
                </div>
            </div>

            <!-- B. FILTER PANEL -->
            <div class="bg-white border border-slate-200/60 rounded-3xl p-5 shadow-sm mb-6">
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-2">
                    <div>
                        <label class="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5">Slicer 1: Bulan</label>
                        <select id="slicerBulanSales" class="block w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-sm text-slate-700 focus:outline-none focus:border-amber-500">
                            <!-- Opsi bulan diisi OTOMATIS oleh sales-dashboard.js dari
                                 SHEET_GIDS (populateSalesMonthSlicer_), dan default-nya
                                 mengikuti bulan berjalan. Jangan hardcode bulan di sini --
                                 cukup tambah satu baris di SHEET_GIDS. -->
                            <option value="">Memuat bulan...</option>
                        </select>
                    </div>
                    <div>
                        <label class="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5">Slicer 2: Kategori Grup</label>
                        <select id="slicerKategoriSales" class="block w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-sm text-slate-700 focus:outline-none focus:border-amber-500">
                            <option value="all">All Data (Semua)</option>
                            <option value="bm">Branch Manager (BM)</option>
                            <option value="abm">Asst. Branch Manager (ABM)</option>
                            <option value="store">Spesifik Store (Toko)</option>
                        </select>
                    </div>
                    <div>
                        <label class="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5">Slicer 3: Pilih Nama</label>
                        <select id="slicerSpesifikSales" disabled class="block w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-xl font-semibold text-sm text-slate-700 focus:outline-none focus:border-amber-500 cursor-not-allowed">
                            <option value="all">-- Semua --</option>
                        </select>
                    </div>
                </div>
            </div>

            <div id="sales-loading" class="hidden text-center py-8 skeleton rounded-3xl mb-6">
                <p class="text-sm font-bold text-slate-500">Memuat data sales...</p>
            </div>

            <!-- C. KPI CARDS -->
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 mb-6">
                <div class="bg-white border border-slate-200/60 rounded-3xl p-5 shadow-sm hover-lift transition-all">
                    <p class="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">TOTAL MTD SALES</p>
                    <h3 id="summary-total-sales" class="text-xl font-black text-slate-700">Rp 0</h3>
                </div>
                <div class="bg-white border border-slate-200/60 rounded-3xl p-5 shadow-sm hover-lift transition-all">
                    <p class="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">TOTAL MTD TARGET</p>
                    <h3 id="summary-total-target" class="text-xl font-black text-slate-700">Rp 0</h3>
                </div>
                <div class="bg-white border border-slate-200/60 rounded-3xl p-5 shadow-sm hover-lift transition-all">
                    <p class="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">% ACHIEVEMENT</p>
                    <h3 id="summary-avg-ach" class="text-xl font-black text-indigo-500">0%</h3>
                </div>
                <div class="bg-white border border-slate-200/60 rounded-3xl p-5 shadow-sm hover-lift transition-all">
                    <p class="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">TOTAL SALES LY</p>
                    <h3 id="summary-total-ly" class="text-xl font-black text-slate-700">Rp 0</h3>
                </div>
                <div class="bg-white border border-slate-200/60 rounded-3xl p-5 shadow-sm hover-lift transition-all">
                    <p class="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">% ACH SSSG</p>
                    <h3 id="summary-sssg" class="text-xl font-black text-emerald-500">0%</h3>
                </div>
                <div class="bg-white border border-slate-200/60 rounded-3xl p-5 shadow-sm hover-lift transition-all">
                    <p class="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">% PROJ SSSG</p>
                    <h3 id="summary-proj-sssg" class="text-xl font-black text-amber-500">0%</h3>
                </div>
            </div>

            <!-- D. CHART SECTION -->
            <div class="bg-white border border-slate-200/60 rounded-3xl p-6 shadow-sm mb-6">
                <div class="flex flex-wrap justify-between items-center gap-4 mb-6">
                    <div>
                        <h3 class="text-base font-black text-slate-800">Sales Trend & Target Realtime</h3>
                        <p class="text-xs text-slate-400">Grafik otomatis menyesuaikan pilihan Data Source.</p>
                    </div>
                    <div class="bg-slate-100 p-1 rounded-xl inline-flex flex-wrap gap-1 relative shadow-inner">
                        <button id="btnModeMtd" onclick="setSalesChartMode('mtd')" class="px-5 py-2 rounded-lg text-sm font-extrabold bg-white text-slate-800 shadow-sm transition-all">MTD vs Target</button>
                        <button id="btnModeTrend" onclick="setSalesChartMode('trend')" class="px-5 py-2 rounded-lg text-sm font-bold text-slate-500 hover:text-slate-800 transition-all">Trend 6 Bulan</button>
                    </div>
                </div>
                <div id="salesChartScroll" class="sales-chart-scroll w-full">
                    <div id="salesChartCanvasWrap" class="h-96 w-full relative">
                        <canvas id="salesTargetChart"></canvas>
                    </div>
                </div>
            </div>

            <!-- E. TABLE SECTION -->
            <div class="bg-white border border-slate-200/60 rounded-3xl shadow-sm overflow-hidden mb-6">
                <div class="p-5 border-b border-slate-100 flex flex-wrap gap-3 justify-between items-center">
                    <h3 class="text-sm font-black text-slate-800">Rincian Performa per Toko</h3>
                    <div class="flex items-center gap-4">
                        <button id="btnCompareMode" onclick="toggleCompareMode()" type="button"
                            class="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 transition-all text-xs font-bold">
                            <span id="compareModeSwitchTrack" class="relative inline-flex h-5 w-9 items-center rounded-full bg-slate-300 transition-colors">
                                <span id="compareModeSwitchThumb" class="inline-block h-3.5 w-3.5 translate-x-1 rounded-full bg-white shadow transition-transform"></span>
                            </span>
                            <span>Banding Submission vs Official</span>
                        </button>
                        <span id="table-record-count" class="text-xs font-bold text-slate-400">Menampilkan 0 Toko</span>
                    </div>
                </div>
                <div class="overflow-x-auto">
                    <table class="w-full text-left whitespace-nowrap">
                        <thead class="bg-slate-50 text-slate-500 border-b border-slate-200/60">
                            <tr>
                                <th class="px-4 py-4 text-center text-xs font-bold uppercase tracking-wider w-12">No</th>
                                <th class="px-5 py-4 text-xs font-bold uppercase tracking-wider">Store</th>
                                <th class="px-5 py-4 text-right text-xs font-bold uppercase tracking-wider">MTD Sales</th>
                                <th class="px-5 py-4 text-right text-xs font-bold uppercase tracking-wider">MTD Target</th>
                                <th class="px-5 py-4 text-center text-xs font-bold uppercase tracking-wider">Best Estimate</th>
                                <th class="px-5 py-4 text-center text-xs font-bold uppercase tracking-wider">Achv %</th>
                            </tr>
                        </thead>
                        <tbody id="sales-table-body" class="divide-y divide-slate-100"></tbody>
                    </table>
                </div>
            </div>
        </main>

        <!-- SEKSI 4: F003 BUILDER -->
        <main id="section-damage" class="container mx-auto px-6 py-8 flex-1 hidden">
            <div class="mb-6">
                <h2 class="text-2xl font-black text-slate-800">Form Pengajuan Damage Items</h2>
                <p class="text-sm font-semibold text-slate-500 mt-1">Gunakan scanner PDT untuk input SKU. Bukti foto akan otomatis masuk ke file Excel.</p>
            </div>

            <div id="damage-form-container" class="bg-white border border-slate-200/60 rounded-3xl p-6 shadow-sm">
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6 p-5 bg-slate-50/50 rounded-2xl border border-slate-100">
                    <div>
                        <label class="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Store Code</label>
                        <input type="text" id="f003-store-code" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-700 focus:outline-none focus:border-amber-500" placeholder="Contoh: JC2001">
                    </div>
                    <div>
                        <label class="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Store Name</label>
                        <input type="text" id="f003-store-name" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-700 focus:outline-none focus:border-amber-500" placeholder="Contoh: SLGD">
                    </div>
                    <div>
                        <label class="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Tanggal File</label>
                        <input type="date" id="f003-date" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-700 focus:outline-none focus:border-amber-500">
                    </div>
                </div>

                <div class="overflow-x-auto mb-2 border border-slate-200 rounded-2xl">
                    <table class="w-full text-left whitespace-nowrap min-w-max">
                        <thead class="bg-slate-800 text-white">
                            <tr>
                                <th class="px-4 py-3 text-center text-xs font-bold uppercase tracking-wider w-12">No</th>
                                <th class="px-4 py-3 text-xs font-bold uppercase tracking-wider w-48">Barcode / SKU</th>
                                <th class="px-4 py-3 text-center text-xs font-bold uppercase tracking-wider w-24">Qty</th>
                                <th class="px-4 py-3 text-xs font-bold uppercase tracking-wider w-40">Kategori</th>
                                <th class="px-4 py-3 text-xs font-bold uppercase tracking-wider w-48">Alasan Rusak</th>
                                <th class="px-4 py-3 text-center text-xs font-bold uppercase tracking-wider w-32">Foto Bukti</th>
                                <th class="px-4 py-3 text-center text-xs font-bold uppercase tracking-wider w-16">Aksi</th>
                            </tr>
                        </thead>
                        <tbody id="f003-tbody" class="divide-y divide-slate-100 bg-white"></tbody>
                    </table>
                </div>
                <p class="text-[10px] text-slate-400 font-bold mb-6">*Arahkan kursor/fokus ke kolom Barcode lalu tembak menggunakan laser scanner.</p>

                <div class="flex flex-col sm:flex-row justify-between items-center gap-4 pt-4 border-t border-slate-100">
                    <button onclick="addF003Row()" class="flex items-center gap-2 px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold rounded-xl transition-all shadow-sm">
                        <i data-lucide="plus" class="w-4 h-4"></i> Tambah Baris Barang
                    </button>
                    <button type="button" onclick="resetF003Table()" class="px-4 py-2 bg-red-50 hover:bg-red-100 text-red-600 rounded-lg text-xs font-bold transition-all border border-red-200">
                        Reset Semua Baris
                    </button>
                    <button onclick="generateF003Excel()" class="flex items-center gap-2 px-6 py-3 bg-amber-500 hover:bg-amber-600 text-white text-sm font-black rounded-xl shadow-md transition-all">
                        <i data-lucide="file-spreadsheet" class="w-5 h-5"></i> Generate Excel File
                    </button>
                </div>
            </div>
        </main>

        <!-- SEKSI: PENGAJUAN SC (pengganti Google Form "Upload SC Request to BM/DM") -> docs/HANDOVER_PENGAJUAN.md -->
        <main id="section-pengajuan-sc" class="container mx-auto px-6 py-8 flex-1 hidden">
            <div class="mb-6">
                <h2 class="text-2xl font-black text-slate-800">Pengajuan SC</h2>
                <p class="text-sm font-semibold text-slate-500 mt-1">Unggah file SC untuk diajukan ke BM/DM. Data otomatis tercatat di rekap pengajuan SC.</p>
            </div>
            <datalist id="pengajuan-store-list"></datalist>
            <div class="bg-white border border-slate-200/60 rounded-3xl p-6 shadow-sm max-w-3xl">
                <div id="pengajuan-sc-notice" class="hidden"></div>
                <a href="https://docs.google.com/spreadsheets/d/1qUUCD44XvOIh735tgiMAT1kFhaToWqgz/edit?gid=839538962#gid=839538962" target="_blank" rel="noopener" class="inline-flex items-center gap-2 mb-5 px-4 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-sm shadow-md hover:shadow-lg transition-all focus:outline-none focus:ring-4 focus:ring-amber-200"><i data-lucide="file-spreadsheet" class="w-5 h-5"></i><span>Buka Template Excel SC</span><i data-lucide="external-link" class="w-4 h-4"></i></a>
                <form id="pengajuan-sc-form" onsubmit="event.preventDefault(); submitPengajuan('sc');" autocomplete="off">
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                        <div class="sm:col-span-2">
                            <label class="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5" for="pengajuan-sc-email">Email Submitter</label>
                            <input type="email" id="pengajuan-sc-email" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-700 focus:outline-none focus:border-amber-500" placeholder="email submitter" required>
                        </div>
                        <div>
                            <label class="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5" for="pengajuan-sc-code">Store Code</label>
                            <input type="text" id="pengajuan-sc-code" list="pengajuan-store-list" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-700 focus:outline-none focus:border-amber-500" placeholder="Contoh: JC2001" required>
                        </div>
                        <div>
                            <label class="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5" for="pengajuan-sc-name">Store Name</label>
                            <input type="text" id="pengajuan-sc-name" maxlength="60" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-700 focus:outline-none focus:border-amber-500" placeholder="Otomatis, bisa diisi manual" required>
                        </div>
                        <div>
                            <label class="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5" for="pengajuan-sc-jenis">Jenis SC yang diajukan?</label>
                            <select id="pengajuan-sc-jenis" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-700 focus:outline-none focus:border-amber-500" required>
                                <option value="">- Pilih -</option>
                                <option>Regular</option>
                                <option>VIP-A</option>
                                <option>VIP-B</option>
                                <option>VIP-C</option>
                                <option>VIP-D</option>
                            </select>
                        </div>
                        <div>
                            <label class="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5" for="pengajuan-sc-file">Upload File SC</label>
                            <input type="file" id="pengajuan-sc-file" accept=".xlsx,.xls,.csv" class="w-full text-sm font-semibold text-slate-600 file:mr-3 file:px-4 file:py-2 file:rounded-xl file:border-0 file:bg-slate-800 file:text-white file:text-xs file:font-bold hover:file:bg-slate-700" required>
                            <p class="text-[10px] text-slate-400 font-bold mt-1">Format xlsx / xls / csv, maksimal 10 MB.</p>
                        </div>
                    </div>
                    <div class="flex flex-col sm:flex-row justify-end items-center gap-3 pt-5 mt-2 border-t border-slate-100">
                        <button type="button" onclick="resetPengajuan('sc')" class="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg text-xs font-bold transition-all">Kosongkan Form</button>
                        <button type="submit" id="pengajuan-sc-submit" class="flex items-center gap-2 px-6 py-3 bg-amber-500 hover:bg-amber-600 text-white text-sm font-black rounded-xl shadow-md transition-all">
                            <i data-lucide="send" class="w-5 h-5"></i> <span class="pengajuan-btn-label">Kirim Pengajuan</span>
                        </button>
                    </div>
                </form>
            </div>
        </main>

        <!-- SEKSI: INITIATIVE TF (pengganti Google Form "Pengajuan TF inisiatif") -> docs/HANDOVER_PENGAJUAN.md -->
        <main id="section-pengajuan-tf" class="container mx-auto px-6 py-8 flex-1 hidden">
            <div class="mb-6">
                <h2 class="text-2xl font-black text-slate-800">Initiative TF</h2>
                <p class="text-sm font-semibold text-slate-500 mt-1">Unggah file transfer yang sudah di-double check dan sesuai template. Data otomatis tercatat di rekap Initiative TF.</p>
            </div>
            <div class="bg-white border border-slate-200/60 rounded-3xl p-6 shadow-sm max-w-3xl">
                <div id="pengajuan-tf-notice" class="hidden"></div>
                <a href="https://docs.google.com/spreadsheets/d/16sXvspdam3QP8Am5J4uQ-rFmR7OmcJz1/edit?gid=1724485140#gid=1724485140" target="_blank" rel="noopener" class="inline-flex items-center gap-2 mb-5 px-4 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-sm shadow-md hover:shadow-lg transition-all focus:outline-none focus:ring-4 focus:ring-amber-200"><i data-lucide="file-spreadsheet" class="w-5 h-5"></i><span>Buka Template Excel TF</span><i data-lucide="external-link" class="w-4 h-4"></i></a>
                <form id="pengajuan-tf-form" onsubmit="event.preventDefault(); submitPengajuan('tf');" autocomplete="off">
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                        <div class="sm:col-span-2">
                            <label class="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5" for="pengajuan-tf-email">Email Submitter</label>
                            <input type="email" id="pengajuan-tf-email" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-700 focus:outline-none focus:border-amber-500" placeholder="email submitter" required>
                        </div>
                        <div>
                            <label class="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5" for="pengajuan-tf-sender">Store Code Sender</label>
                            <input type="text" id="pengajuan-tf-sender" list="pengajuan-store-list" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-700 focus:outline-none focus:border-amber-500" placeholder="Contoh: JC2008" required>
                        </div>
                        <div>
                            <label class="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5" for="pengajuan-tf-sender-name">Store Name Sender</label>
                            <input type="text" id="pengajuan-tf-sender-name" maxlength="60" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-700 focus:outline-none focus:border-amber-500" placeholder="Otomatis, bisa diisi manual" required>
                        </div>
                        <div>
                            <label class="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5" for="pengajuan-tf-receiver">Store Code Receiver</label>
                            <input type="text" id="pengajuan-tf-receiver" list="pengajuan-store-list" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-700 focus:outline-none focus:border-amber-500" placeholder="Contoh: JC3003" required>
                        </div>
                        <div>
                            <label class="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5" for="pengajuan-tf-receiver-name">Store Name Receiver</label>
                            <input type="text" id="pengajuan-tf-receiver-name" maxlength="60" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-700 focus:outline-none focus:border-amber-500" placeholder="Otomatis, bisa diisi manual" required>
                        </div>
                        <div>
                            <label class="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5" for="pengajuan-tf-date">Tanggal Tugasan</label>
                            <input type="date" id="pengajuan-tf-date" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-700 focus:outline-none focus:border-amber-500" required>
                        </div>
                        <div>
                            <label class="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5" for="pengajuan-tf-task">Nama Tugasan <span class="normal-case text-slate-400">(opsional)</span></label>
                            <input type="text" id="pengajuan-tf-task" maxlength="60" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-700 focus:outline-none focus:border-amber-500" placeholder="Contoh: XMAS">
                        </div>
                        <div class="sm:col-span-2 -mt-2">
                            <p class="text-[11px] text-slate-400 font-bold">Tercatat di rekap sebagai: <span id="pengajuan-tf-preview" class="text-slate-600">-</span> (format yyyymmdd + nama tugasan)</p>
                        </div>
                        <div class="sm:col-span-2">
                            <label class="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5" for="pengajuan-tf-file">Upload File Transfer</label>
                            <input type="file" id="pengajuan-tf-file" accept=".xlsx,.xls,.csv" class="w-full text-sm font-semibold text-slate-600 file:mr-3 file:px-4 file:py-2 file:rounded-xl file:border-0 file:bg-slate-800 file:text-white file:text-xs file:font-bold hover:file:bg-slate-700" required>
                            <p class="text-[10px] text-slate-400 font-bold mt-1">Format xlsx / xls / csv, maksimal 10 MB.</p>
                        </div>
                    </div>
                    <div class="flex flex-col sm:flex-row justify-end items-center gap-3 pt-5 mt-2 border-t border-slate-100">
                        <button type="button" onclick="resetPengajuan('tf')" class="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg text-xs font-bold transition-all">Kosongkan Form</button>
                        <button type="submit" id="pengajuan-tf-submit" class="flex items-center gap-2 px-6 py-3 bg-amber-500 hover:bg-amber-600 text-white text-sm font-black rounded-xl shadow-md transition-all">
                            <i data-lucide="send" class="w-5 h-5"></i> <span class="pengajuan-btn-label">Kirim Pengajuan</span>
                        </button>
                    </div>
                </form>
            </div>
        </main>

        <!-- SEKSI 5: MONITORING PROGRESS TUGASAN -->
<main id="section-audit" class="container mx-auto px-6 py-8 flex-1 min-w-0 w-full hidden">
  <div class="au-head"><div><p>Pantau kedisiplinan submit, skor, dan temuan audit toko.</p><small id="auInfo" role="status"></small></div><div class="au-actions"><button id="auRefresh">Refresh</button><button id="auReport" class="only-bm-admin">Buat Report</button><button id="auOpen">Open Sheet</button></div></div>
  <dialog id="auDialog" aria-label="Report recap"><h3>Report recap</h3><textarea id="auText" rows="16"></textarea><div class="au-actions"><button id="auCopy">Salin</button><button id="auWa">Buka WhatsApp</button><button id="auClose">Tutup</button></div></dialog>
  <div class="au-card au-filter"><label>Tampilan<select id="auMode"><option value="minggu">Mingguan</option><option value="bulan">Bulanan</option></select></label><label><span id="auWeekLabel">Minggu</span><select id="auWeek"></select></label><label>ABM<select id="au_abm"><option value="">Semua ABM</option></select></label><label>BM<select id="au_bm"><option value="">Semua BM</option></select></label><label>Toko<select id="auStore"><option value="">Semua toko</option></select></label><label>Status<select id="auStatus"><option value="">Semua status</option><option value="complete">Lengkap</option><option value="partial">Sebagian</option><option value="missing">Belum mengisi</option></select></label></div>
  <div class="au-bento">
    <div class="au-card" id="auKpi"></div>
    <div class="au-card au-w8 au-dense"><h3>Konsistensi ABM</h3><div class="au-scroll"><table id="auAbm"></table></div></div>
    <div class="au-card au-w4"><h3>ABM belum submit</h3><div id="auNone"></div></div>
    <div class="au-card au-w8"><h3>Performa per section</h3><div id="auPerf"></div></div>
    <div class="au-card au-w4"><h3>Status submit ABM</h3><div id="auDonut"></div></div>
    <div class="au-card"><h3>Store Audit Scorecard &amp; Section Submission</h3><p>Klik toko untuk melihat detail.</p><div class="au-scroll"><table id="auStoreTbl"></table></div></div>
    <div class="au-card" id="auDetail" hidden></div>
  </div>
</main>
        <main id="section-monitoring" class="w-full max-w-none min-w-0 flex-1 px-4 sm:px-6 lg:px-8 py-6 hidden">
            <div class="bg-white rounded-3xl p-6 sm:p-8 border border-slate-100 shadow-sm">
                <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 pb-4 border-b border-slate-100">
                    <div>
                        <h2 class="text-base sm:text-lg font-black text-slate-800">Monitoring Progress Tugasan Rutin</h2>
                        <p class="text-xs text-slate-400 font-medium mt-0.5">Kelola dan pantau status pengerjaan tugas harian, mingguan, bulanan, dan add-on tim.</p>
                    </div>
                    <button onclick="fetchMonitoringData()" class="px-4 py-2 bg-slate-100 hover:bg-amber-500 hover:text-white text-slate-700 text-xs font-bold rounded-xl transition-all flex items-center gap-2">
                        <i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i> Refresh Data
                    </button>
                </div>

                <div class="flex items-center justify-between gap-4 mb-5 bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                    <div class="flex items-center gap-2">
                        <i data-lucide="filter" class="w-4 h-4 text-amber-500"></i>
                        <span class="text-xs font-bold text-slate-700">Tampilan Tugas:</span>
                    </div>
                    <select id="taskFilterSelect" onchange="changeTaskFilter(this.value)" class="text-xs font-bold bg-white border border-slate-200 rounded-xl px-3 py-1.5 focus:outline-none focus:border-amber-500 text-slate-700 cursor-pointer">
                        <option value="today">📅 Tugas Hari Ini (WIB)</option>
                        <option value="all">📂 Semua Tugas / Hari Lain</option>
                    </select>
                </div>

                <div class="overflow-x-auto">
                    <table class="w-full text-left border-collapse text-xs">
                        <thead>
                            <tr class="border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider">
                                <th class="py-3.5 px-4">Jenis</th>
                                <th class="py-3.5 px-4">Jadwal (WIB)</th>
                                <th class="py-3.5 px-4">Target User</th>
                                <th class="py-3.5 px-4">Judul & Deskripsi</th>
                                <th class="py-3.5 px-4">Remark / Catatan</th>
                                <th class="py-3.5 px-4 text-center">Status</th>
                                <th class="py-3.5 px-4 text-center">Aksi</th>
                            </tr>
                        </thead>
                        <tbody id="monitoringTableBody" class="divide-y divide-slate-50">
                            <tr><td colspan="7" class="py-6 text-center text-slate-400 font-medium">Memuat data monitoring...</td></tr>
                        </tbody>
                    </table>
                </div>
            </div>
        </main>

        <main id="section-superior-visit" class="container mx-auto px-6 py-8 flex-1 min-w-0 w-full hidden">
            <div class="bg-white rounded-3xl p-6 sm:p-8 border border-slate-100 shadow-sm">
                <select id="svStore" aria-label="Pilih toko" class="px-3 py-2 border border-slate-200 rounded-xl text-xs font-semibold bg-white focus:outline-none focus:border-slate-900 w-full sm:w-96 mb-3"><option value="">— Pilih toko —</option></select>
                <p id="svInfo" role="status" class="text-xs font-semibold text-slate-500 mb-3"></p>
                <div id="svContent" class="hidden">
                    <form id="svForm" class="only-admin border border-slate-200 rounded-2xl p-4 mb-4 space-y-3">
                        <label class="inline-block text-[10px] font-bold text-slate-500">Tanggal visit<input id="svDate" type="date" required class="px-3 py-2 border border-slate-200 rounded-xl text-xs font-semibold bg-white focus:outline-none focus:border-slate-900 block mt-1"></label>
                        <div>
                            <p class="text-xs font-black text-slate-800">Daftar temuan</p>
                            <p class="text-[11px] font-medium text-slate-500 mt-0.5">Satu nomor untuk satu temuan. Enter = simpan dan lanjut ke baris baru, Shift+Enter = baris baru di kolom yang sama. PIC boleh diisi nanti.</p>
                        </div>
                        <ol id="svItems" class="space-y-2"></ol>
                        <div class="flex flex-wrap items-center gap-2">
                            <button id="svMore" type="button" class="px-4 py-2 border border-slate-300 hover:border-slate-900 text-slate-700 text-xs font-bold rounded-xl">+ Tambah temuan</button>
                            <button id="svAdd" type="submit" class="px-4 py-2 bg-slate-900 hover:bg-slate-700 text-white text-xs font-bold rounded-xl disabled:opacity-50">Simpan temuan</button>
                        </div>
                    </form>
                    <div class="flex flex-wrap items-center gap-2">
                        <p id="svCount" class="text-xs font-bold text-slate-700 mr-auto"></p>
                        <select id="svStatus" aria-label="Filter status" class="px-3 py-2 border border-slate-200 rounded-xl text-xs font-semibold bg-white focus:outline-none focus:border-slate-900"><option value="open">Open</option><option value="solved">Solved</option><option value="all">Semua</option></select>
                        <button id="svRefresh" type="button" class="px-4 py-2 bg-slate-100 hover:bg-amber-500 hover:text-white text-slate-700 text-xs font-bold rounded-xl">Muat ulang</button>
                    </div>
                    <div id="svList"></div>
                </div>
            </div>
        </main>

        <main id="section-stocktake" class="container mx-auto px-6 py-8 flex-1 min-w-0 w-full hidden">
            <div class="bg-white rounded-3xl p-6 sm:p-8 border border-slate-100 shadow-sm">
                <div class="flex flex-col sm:flex-row justify-between gap-3 mb-5">
                    <p id="stInfo" role="status" class="text-xs text-slate-400 font-medium"></p>
                    <div class="flex gap-2">
                        <input id="stSearch" type="search" placeholder="Cari toko / BM / ABM" aria-label="Cari toko" class="text-xs border border-slate-200 rounded-xl px-3 py-2">
                        <button id="stRefresh" type="button" class="px-4 py-2 bg-slate-100 hover:bg-amber-500 hover:text-white text-slate-700 text-xs font-bold rounded-xl">Refresh Data</button>
                    </div>
                </div>
                <div id="stBody"></div>
            </div>
        </main>

        <!-- SEKSI: AI SOP ASSISTANT -->
        <main id="section-ai-sop" class="w-full px-4 sm:px-6 py-6 flex-1 hidden">
            <div class="bg-slate-50/50 rounded-3xl border border-slate-200/80 shadow-sm w-full flex flex-col h-[calc(100vh-110px)]">
                <div class="p-5 bg-white border-b border-slate-200/60 rounded-t-3xl flex items-center justify-between">
                    <div class="flex items-center gap-3">
                        <div class="w-10 h-10 bg-emerald-500 rounded-xl flex items-center justify-center shadow-sm overflow-hidden" role="img" aria-label="SWIFT panda icon">
                            <svg viewBox="0 0 64 64" class="w-9 h-9" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
                                <circle cx="15" cy="15" r="11" fill="#171717"/>
                                <circle cx="49" cy="15" r="11" fill="#171717"/>
                                <path d="M32 9C17 9 7 20 7 35c0 14 11 24 25 24s25-10 25-24C57 20 47 9 32 9Z" fill="#fff"/>
                                <ellipse cx="21" cy="31" rx="8" ry="11" transform="rotate(28 21 31)" fill="#171717"/>
                                <ellipse cx="43" cy="31" rx="8" ry="11" transform="rotate(-28 43 31)" fill="#171717"/>
                                <ellipse cx="22" cy="31" rx="2.8" ry="4" fill="#fff"/>
                                <ellipse cx="42" cy="31" rx="2.8" ry="4" fill="#fff"/>
                                <path d="M27 43c0-3 2-5 5-5s5 2 5 5c0 3-3 5-5 5s-5-2-5-5Z" fill="#171717"/>
                                <path d="M32 48v3m0 0c-3 3-6 3-8 1m8-1c3 3 6 3 8 1" fill="none" stroke="#171717" stroke-width="2" stroke-linecap="round"/>
                            </svg>
                        </div>
                        <div>
                            <h2 class="text-base font-black text-slate-800">S.W.I.F.T. — Standard Workflow &amp; Instruction Fast Track</h2>
                            <p class="text-xs text-slate-400 font-medium">Terhubung otomatis dengan Pustaka Google Drive perusahaan</p>
                        </div>
                    </div>
                </div>

                <div id="aiChatContainer" class="flex-1 overflow-y-auto p-6 space-y-6">
                    <div id="aiWelcomeBox" class="bg-white border border-slate-200/80 p-6 rounded-2xl max-w-xl shadow-xs">
                        <div class="flex items-center gap-2 mb-2">
                            <span class="w-7 h-7 rounded-lg bg-emerald-500 text-white flex items-center justify-center font-bold text-[9px] tracking-tight">SWIFT</span>
                            <h4 class="text-sm font-black text-slate-800">Halo Tim Operasional!</h4>
                        </div>
                        <p class="text-sm text-slate-600 leading-relaxed">
                            Silakan ketik pertanyaan seputar SOP, pedoman toko, atau penanganan barang. SWIFT akan merespons secara luwes dan akurat berdasarkan dokumen handbook di Google Drive.
                        </p>
                    </div>
                </div>

                <div class="p-5 bg-white border-t border-slate-200/60 rounded-b-3xl">
                    <div class="relative flex items-center">
                        <input type="text" id="aiPromptInput" 
                               placeholder="Ketik pertanyaan SOP atau operasional di sini (Tekan Enter)..." 
                               class="w-full pl-5 pr-14 py-4 border border-slate-200 rounded-2xl bg-slate-50 text-base font-semibold text-slate-800 focus:outline-none focus:border-emerald-500 focus:bg-white transition-all shadow-inner">
                        <button onclick="sendAiPrompt()" class="absolute right-2.5 p-3 bg-slate-900 hover:bg-emerald-600 text-white rounded-xl transition-all shadow-sm flex items-center justify-center">
                            <i data-lucide="send" class="w-5 h-5"></i>
                        </button>
                    </div>
                    <p class="text-[11px] text-center text-slate-400 font-medium mt-2">SWIFT dapat membuat kesalahan. Selalu verifikasi informasi penting dengan dokumen resmi.</p>
                </div>
            </div>
        </main>

        <!-- SEKSI: LAYOUT TOKO + MAINTENANCE PROGRESS DASHBOARD (isi diisi js/maintenance.js) -->
        <main id="section-maintenance" class="container mx-auto px-6 py-8 flex-1 hidden">
            <div class="flex flex-wrap items-end justify-between gap-3 mb-5">
                <div id="mt-header-meta" class="hidden">
                    <h3 class="text-xl font-black text-slate-800">Layout Toko</h3>
                    <p id="mt-sync" class="text-xs font-medium text-slate-400 mt-1"></p>
                </div>
                <div id="mt-store-wrap" class="w-full flex justify-center items-center gap-2">
                    <select id="mt-store" aria-label="Pilih toko" class="text-sm font-bold bg-white border border-slate-200 rounded-xl px-4 py-3 focus:outline-none focus:border-amber-500 text-slate-700 cursor-pointer w-full sm:w-72 shadow-sm"></select>
                </div>
                <div id="mt-header-actions" class="hidden flex-wrap items-center gap-2">
                    <button type="button" id="mt-refresh" data-act="refresh" class="flex items-center gap-2 px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 transition">
                        <i data-lucide="refresh-cw" class="w-4 h-4"></i> Muat ulang
                    </button>
                    <button type="button" id="mt-export" data-act="export" class="flex items-center gap-2 px-3.5 py-2 bg-slate-900 hover:bg-slate-700 text-white rounded-xl text-xs font-bold transition">
                        <i data-lucide="download" class="w-4 h-4"></i> Export laporan
                    </button>
                </div>
            </div>

            <div id="mt-notice" class="hidden" role="status"></div>

            <!-- IMPOR DENAH: PDF/gambar dikonversi di browser menjadi kotak rak interaktif (js/denah-converter.js) -->
            <details id="mt-denah" class="only-admin hidden mb-4 bg-white border border-slate-200 rounded-2xl group">
                <summary class="flex items-center gap-2 px-4 py-3 cursor-pointer text-xs font-bold text-slate-700 list-none">
                    <i data-lucide="file-up" class="w-4 h-4"></i> Impor denah toko (PDF / gambar)
                    <span id="mt-denah-hint" class="ml-auto text-[11px] font-medium text-slate-400"></span>
                </summary>
                <div class="px-4 pb-4 border-t border-slate-100 pt-3 space-y-3">
                    <p class="text-[11px] font-medium text-slate-500 leading-relaxed">Denah dikonversi menjadi kotak-kotak rak yang bersih (tanpa ukuran dan keterangan). Setelah disimpan, <b>klik 1x pada kotak</b> untuk mengisi alamat rak. Impor ulang mempertahankan alamat pada kotak yang posisinya sama.</p>
                    <div class="flex flex-wrap items-center gap-2">
                        <input type="file" id="mt-denah-file" accept="application/pdf,.pdf,image/png,image/jpeg,.png,.jpg,.jpeg" class="text-xs font-semibold text-slate-600 file:mr-3 file:px-3 file:py-2 file:border file:border-slate-200 file:rounded-lg file:bg-white file:text-xs file:font-bold file:text-slate-700">
                        <label class="flex items-center gap-2 text-xs font-bold text-slate-600 cursor-pointer"><input type="checkbox" id="mt-denah-new" class="accent-slate-900"> Toko baru (belum ada di daftar)</label>
                    </div>
                    <div id="mt-denah-newfields" class="hidden flex flex-wrap items-center gap-2">
                        <input type="text" id="mt-denah-code" maxlength="10" placeholder="Kode toko (mis. SLSQ)" autocomplete="off" class="px-3 py-2 border border-slate-200 rounded-xl text-xs font-bold uppercase focus:outline-none focus:border-slate-900 w-44">
                        <input type="text" id="mt-denah-name" maxlength="80" placeholder="Nama toko" autocomplete="off" class="px-3 py-2 border border-slate-200 rounded-xl text-xs font-semibold focus:outline-none focus:border-slate-900 w-64">
                    </div>
                    <div class="flex flex-wrap items-center gap-3">
                        <button type="button" id="mt-denah-btn" data-act="denah-upload" class="flex items-center gap-2 px-3.5 py-2 bg-slate-900 hover:bg-slate-700 text-white rounded-xl text-xs font-bold transition disabled:opacity-50">
                            <i data-lucide="scan-line" class="w-4 h-4"></i> Buka konverter denah
                        </button>
                        <a id="mt-denah-link" href="#" target="_blank" rel="noopener" class="hidden text-[11px] font-bold text-slate-600 underline hover:text-slate-900">Buka folder Drive toko</a>
                    </div>
                </div>
            </details>

            <!-- RESET ALAMAT RAK: hanya alamat yang dikosongkan, data maintenance tetap -->
            <details id="mt-reset" class="only-admin hidden mb-4 bg-white border border-rose-200 rounded-2xl">
                <summary class="flex items-center gap-2 px-4 py-3 cursor-pointer text-xs font-bold text-rose-700 list-none">
                    <i data-lucide="eraser" class="w-4 h-4"></i> Reset semua alamat rak
                    <span id="mt-reset-hint" class="ml-auto text-[11px] font-medium text-slate-400"></span>
                </summary>
                <div class="px-4 pb-4 border-t border-rose-100 pt-3 space-y-3">
                    <p class="text-[11px] font-medium text-slate-500 leading-relaxed">Mengosongkan alamat rak di <b>semua lantai</b> toko ini. Kotak denah dan data maintenance <b>tidak dihapus</b>. Data muncul lagi bila alamat yang sama diisi kembali.</p>
                    <div class="flex flex-wrap items-center gap-2">
                        <input type="text" id="mt-reset-code" maxlength="10" autocomplete="off" spellcheck="false" aria-label="Ketik kode toko untuk konfirmasi" class="px-3 py-2 border border-slate-200 rounded-xl text-xs font-bold uppercase focus:outline-none focus:border-rose-600 w-56">
                        <button type="button" id="mt-reset-btn" data-act="addr-reset" disabled class="px-3.5 py-2 bg-rose-700 hover:bg-rose-800 text-white rounded-xl text-xs font-bold transition disabled:opacity-40 disabled:cursor-not-allowed">Hapus semua alamat</button>
                    </div>
                </div>
            </details>

            <div id="mt-empty" class="hidden bg-white border border-slate-200 rounded-2xl p-10 text-center">
                <h4 id="mt-empty-title" class="text-sm font-black text-slate-800"></h4>
                <p id="mt-empty-text" class="text-xs font-medium text-slate-500 mt-2 max-w-lg mx-auto leading-relaxed"></p>
            </div>

            <div id="mt-content" class="hidden space-y-4">
                <!-- 1-4: RINGKASAN -->
                <div class="grid grid-cols-3 lg:grid-cols-4 gap-3">
                    <div class="col-span-3 lg:col-span-1 bg-white border-2 border-slate-200 rounded-2xl p-4">
                        <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Overall maintenance progress</p>
                        <p id="mt-overall-pct" class="text-3xl font-black text-slate-900 mt-1 tabular-nums">0%</p>
                        <div id="mt-overall-bar" class="mt-2"></div>
                        <p id="mt-overall-sub" class="text-[11px] font-medium text-slate-500 mt-2"></p>
                    </div>
                    <button type="button" id="mt-card-total" data-act="filter" data-v="all" aria-pressed="false" class="text-left bg-white border-2 border-slate-200 hover:border-slate-400 rounded-2xl p-3 sm:p-4 transition-colors">
                        <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Total rack</p>
                        <p id="mt-total" class="text-3xl font-black text-slate-900 mt-1 tabular-nums">0</p>
                        <p id="mt-inactive" class="hidden sm:block text-[11px] font-medium text-slate-500 mt-2"></p>
                    </button>
                    <button type="button" id="mt-card-completed" data-act="filter" data-v="complete" aria-pressed="false" class="text-left bg-white border-2 border-slate-200 hover:border-slate-400 rounded-2xl p-3 sm:p-4 transition-colors">
                        <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-sm bg-emerald-600"></span> Completed rack</p>
                        <p id="mt-completed" class="text-3xl font-black text-emerald-700 mt-1 tabular-nums">0</p>
                        <p class="hidden sm:block text-[11px] font-medium text-slate-500 mt-2">Klik untuk filter rak selesai</p>
                    </button>
                    <button type="button" id="mt-card-pending" data-act="filter" data-v="pending" aria-pressed="false" class="text-left bg-white border-2 border-slate-200 hover:border-slate-400 rounded-2xl p-3 sm:p-4 transition-colors">
                        <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-sm bg-slate-300"></span> Pending rack</p>
                        <p id="mt-pending" class="text-3xl font-black text-slate-900 mt-1 tabular-nums">0</p>
                        <p class="hidden sm:block text-[11px] font-medium text-slate-500 mt-2">Klik untuk filter rak belum selesai</p>
                    </button>
                </div>

                <!-- 5-6: LANTAI & UPDATE TERAKHIR -->
                <div class="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    <section class="bg-white border border-slate-200 rounded-2xl p-4">
                        <h4 class="text-sm font-black text-slate-800">Progress per lantai</h4>
                        <p class="text-[11px] text-slate-400 font-medium mb-3">Klik lantai untuk fokus pada layout lantai tersebut.</p>
                        <div id="mt-floors" class="space-y-2 max-h-72 overflow-y-auto pr-1"></div>
                    </section>
                    <section class="bg-white border border-slate-200 rounded-2xl p-4">
                        <h4 class="text-sm font-black text-slate-800">Latest maintenance update</h4>
                        <p class="text-[11px] text-slate-400 font-medium mb-3">Klik untuk membuka detail rak.</p>
                        <div id="mt-latest" class="max-h-72 overflow-y-auto pr-1"></div>
                    </section>
                </div>

                <!-- 7-8: PIC & VERIFICATOR -->
                <div class="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    <section class="bg-white border border-slate-200 rounded-2xl p-4">
                        <h4 class="text-sm font-black text-slate-800 mb-3">PIC summary</h4>
                        <div id="mt-pic" class="max-h-64 overflow-auto"></div>
                    </section>
                    <section class="bg-white border border-slate-200 rounded-2xl p-4">
                        <h4 class="text-sm font-black text-slate-800 mb-3">Verificator summary</h4>
                        <div id="mt-ver" class="max-h-64 overflow-auto"></div>
                    </section>
                </div>

                <!-- LAYOUT RAK + DETAIL -->
                <div class="pt-2">
                    <div class="flex flex-wrap items-center justify-between gap-3 mb-3">
                        <div class="relative w-full sm:w-72">
                            <span class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none"><i data-lucide="search" class="h-4 w-4 text-slate-400"></i></span>
                            <input type="text" id="mt-search" placeholder="Cari alamat rak…" autocomplete="off" class="block w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl bg-white text-sm font-semibold text-slate-700 focus:outline-none focus:border-slate-900">
                        </div>
                        <div class="flex flex-wrap items-center gap-3">
                            <div id="mt-views" class="hidden inline-flex border border-slate-200 rounded-xl overflow-hidden text-xs font-bold">
                                <button type="button" data-act="view" data-v="denah" class="px-3 py-2 bg-slate-900 text-white">Denah</button>
                                <button type="button" data-act="view" data-v="daftar" class="px-3 py-2 bg-white text-slate-600 border-l border-slate-200">Daftar</button>
                            </div>
                            <div id="mt-filters" class="inline-flex border border-slate-200 rounded-xl overflow-hidden text-xs font-bold">
                                <button type="button" data-act="filter" data-v="all" class="px-3 py-2 bg-slate-900 text-white">Semua</button>
                                <button type="button" data-act="filter" data-v="complete" class="px-3 py-2 bg-white text-slate-600 border-l border-slate-200">Selesai</button>
                                <button type="button" data-act="filter" data-v="pending" class="px-3 py-2 bg-white text-slate-600 border-l border-slate-200">Belum selesai</button>
                            </div>
                            <div class="hidden sm:flex items-center gap-3 text-[11px] font-semibold text-slate-500">
                                <span class="flex items-center gap-1.5"><span class="w-3 h-3 rounded-sm bg-emerald-100 border-2 border-emerald-100"></span>Selesai</span>
                                <span class="flex items-center gap-1.5"><span class="w-3 h-3 rounded-sm bg-slate-100 border-2 border-slate-100"></span>Belum</span>
                                <span class="flex items-center gap-1.5"><span class="w-3 h-3 rounded-sm bg-white border-2 border-dashed border-slate-400"></span>Belum beralamat (putih / arsir = 3ft)</span>
                                <span class="flex items-center gap-1.5"><span class="w-3 h-3 rounded-sm bg-slate-100 border-2 border-slate-900"></span>Dipilih</span>
                            </div>
                        </div>
                    </div>
                    <p id="mt-info" class="text-[11px] font-medium text-slate-500 mb-3"></p>

                    <div class="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_22rem] gap-3 items-start">
                        <div id="mt-layout" class="space-y-3 min-w-0"></div>
                        <aside id="mt-detail" class="bg-white border border-slate-200 rounded-2xl p-4 lg:sticky lg:top-24"></aside>
                    </div>
                </div>
            </div>
        </main>

        <!-- SEKSI 6: ANALYZE CENTER (GABUNGAN ITEMIZE & FAST MOVING) -->
        <main id="section-analyze" class="container mx-auto px-6 py-8 flex-1 hidden">
            <div class="mb-6 max-w-2xl">
                <div class="flex items-center gap-2 mb-1">
                    <h2 class="text-2xl font-black text-slate-800">Analyze Center</h2>
                    <span class="bg-amber-100 text-amber-800 text-[10px] font-extrabold px-2 py-0.5 rounded-full uppercase tracking-wider">Beta</span>
                </div>
                <p class="text-sm font-semibold text-slate-500">Gunakan portal ini untuk melakukan analisa Itemize atau Advanced Inventory Analytics.</p>
            </div>

            <div class="bg-white border border-slate-200/60 rounded-3xl p-6 shadow-sm max-w-2xl">
                
                <!-- BAGIAN 1: DROPDOWN PILIHAN (SELALU MUNCUL DI ATAS) -->
                <div class="mb-2">
                    <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">1. Pilih Jenis Analisa</label>
                    <select id="tipe-analisa" class="w-full text-sm font-bold text-amber-900 border border-slate-300 rounded-xl p-3 bg-amber-50 focus:outline-none focus:border-amber-500 cursor-pointer shadow-sm transition-all">
                        <option value="" disabled selected>-- Tentukan Analisa yang Diperlukan --</option>
                        <option value="itemize">Itemize</option>
                        <option value="fast-moving">Analisa Inventory Store</option>
                    </select>
                </div>

                <!-- BAGIAN 2: CONTAINER FORM (SEMBUNYI SEBELUM USER MEMILIH DROPDOWN) -->
                <div id="form-analisa-container" class="hidden mt-6 pt-6 border-t border-slate-100 transition-all duration-500">
                    <div class="mb-5">
                        <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">2. Nama Toko</label>
                        <input type="text" id="nama-toko-analyze" placeholder="Contoh: SLSQ" class="w-full text-sm text-slate-700 border border-slate-200 rounded-xl p-3 bg-slate-50 focus:outline-none focus:border-amber-500 font-semibold">
                    </div>

                    <div class="mb-5">
                        <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">3. File Database (.txt)</label>
                        <input type="file" id="file-db-analyze" accept=".txt" class="w-full text-sm text-slate-500 file:mr-4 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-slate-900 file:text-white hover:file:bg-amber-500 file:transition-all cursor-pointer border border-slate-200 rounded-2xl p-2 bg-slate-50">
                    </div>

                    <div class="mb-6">
                        <!-- Label dan Hint ini akan berubah secara dinamis melalui JS -->
                        <label id="label-file-kedua" class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">4. File Kedua</label>
                        <p id="hint-file-kedua" class="text-[11px] text-slate-400 mb-2 font-medium">Petunjuk file...</p>
                        <input type="file" id="file-kedua-analyze" class="w-full text-sm text-slate-500 file:mr-4 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-slate-900 file:text-white hover:file:bg-amber-500 file:transition-all cursor-pointer border border-slate-200 rounded-2xl p-2 bg-slate-50">
                    </div>
<!-- Wrapper Periode Penjualan (Sembunyikan default) -->
<div id="wrapper-periode-penjualan" class="hidden mt-8 mb-10 p-5 rounded-lg border border-blue-100 bg-blue-50/50 shadow-sm transition-all duration-300">
  
  <label class="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-3">
    5. Periode Penjualan (Bulan) <span class="text-red-500">*</span>
  </label>
  
  <select id="periode-penjualan" class="block w-full py-3 px-4 rounded-md border-gray-300 shadow-sm focus:border-blue-600 focus:ring-blue-600 sm:text-sm font-medium text-gray-800 bg-white cursor-pointer hover:border-gray-400">
    <option value="3">3 Bulan (Estimasi 90 Hari)</option>
    <option value="6">6 Bulan (Estimasi 180 Hari)</option>
  </select>
  
  <div class="mt-3 flex items-start text-xs text-gray-600">
    <svg class="w-4 h-4 mr-1.5 text-blue-500 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path>
    </svg>
    <p class="italic">
      Pilih periode sesuai tarikan data Excel Penjualan Anda untuk akurasi perhitungan rata-rata harian (AVG/Hari).
    </p>
  </div>
</div>
                    <button id="btn-proses-analyze" class="w-full py-3.5 bg-slate-900 hover:bg-amber-500 text-white text-sm font-bold rounded-2xl shadow-md transition-all flex items-center justify-center gap-2">
                        <i data-lucide="cog" class="w-4 h-4"></i> <span id="btn-text-analyze">Proses Data</span>
                    </button>
                    
                    <p id="status-analyze" class="text-center mt-4 text-xs font-bold text-slate-600"></p>
                </div>

            </div>
        </main>
    </div>

    <!-- MODAL 4: INBOX POP-UP -->
    <div id="inboxModal" class="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-[10000] p-4 hidden">
        <div class="bg-white w-full max-w-lg rounded-3xl shadow-2xl border border-slate-100 p-6 relative animate-[fadeIn_0.3s_ease-out]">
            <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 pb-3 border-b border-slate-100 gap-2">
                <h3 class="text-sm font-black text-slate-800 flex items-center gap-2">
                    <i data-lucide="bell" class="w-4 h-4 text-amber-500"></i> Kotak Masuk Reminder Tugas
                </h3>
                <div class="flex items-center gap-2">
                    <select id="inboxFilterSelect" onchange="changeInboxFilter(this.value)" class="text-[11px] font-bold bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-slate-700 cursor-pointer">
                        <option value="today">Hari Ini (WIB)</option>
                        <option value="all">Semua Hari</option>
                    </select>
                    <button onclick="toggleInboxModal()" class="text-slate-400 hover:text-slate-600 transition-colors p-1">
                        <i data-lucide="x" class="w-5 h-5"></i>
                    </button>
                </div>
            </div>
            <div id="inboxListContainer" class="space-y-3 max-h-[60vh] overflow-y-auto pr-1"></div>
        </div>
    </div>

    <!-- MODAL 5: UPLOAD PDF OFFICIAL IT REPORT (DENGAN INPUT TANGGAL REPORT) -->
    <div id="uploadPdfModal" class="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-[10000] p-4 hidden">
        <div class="bg-white w-full max-w-md rounded-3xl shadow-2xl border border-slate-100 p-6 relative animate-[fadeIn_0.3s_ease-out]">
            <div class="flex items-center justify-between pb-4 border-b border-slate-100 mb-4">
                <div class="flex items-center gap-2">
                    <div class="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
                        <i data-lucide="file-text" class="w-5 h-5"></i>
                    </div>
                    <div>
                        <h3 class="text-sm font-black text-slate-800">Upload Official IT Report</h3>
                        <p class="text-[11px] text-slate-400">Otomatis filter & validasi ke sheet OFFICIAL_IT_REPORT</p>
                    </div>
                </div>
                <button onclick="closeUploadPdfModal()" class="text-slate-400 hover:text-slate-600 p-1">
                    <i data-lucide="x" class="w-5 h-5"></i>
                </button>
            </div>

            <div class="space-y-4">
                <!-- Area Drop Zone -->
                <div class="border-2 border-dashed border-slate-300 hover:border-emerald-500 rounded-2xl p-6 text-center bg-slate-50/50 transition-all relative cursor-pointer">
                    <input type="file" id="officialPdfInput" accept=".pdf" multiple class="absolute inset-0 opacity-0 cursor-pointer w-full h-full z-10" onchange="previewPdfSelection(this)">
                    <i data-lucide="upload-cloud" class="w-8 h-8 text-emerald-500 mx-auto mb-2"></i>
                    <!-- Nama file dinamis: Jika belum dipilih akan kosong/default instruksi -->
                    <p id="pdfFileNameDisplay" class="text-xs font-bold text-slate-700">Klik atau seret file .PDF laporan ke sini</p>
                    <p class="text-[10px] text-slate-400 mt-1">Hanya toko yang ada di DATA_STORE yang akan disimpan.</p>
                </div>

                <!-- BARIS TAMBAHAN: INPUT TANGGAL REPORT -->
                <div>
                    <label class="block text-xs font-bold text-slate-600 mt-3 mb-1">Tanggal Report</label>
                    <input type="date" id="officialReportDate" class="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm">
                </div>

                <!-- Progress Bar Container (Hidden secara default) -->
                <div id="uploadProgressContainer" class="hidden space-y-2">
                    <div class="flex justify-between text-xs font-bold text-slate-700">
                        <span id="uploadStatusText">Mengunggah...</span>
                        <span id="uploadProgressPct">0%</span>
                    </div>
                    <div class="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden border border-slate-200">
                        <div id="uploadProgressBar" class="bg-emerald-500 h-full w-0 transition-all duration-200"></div>
                    </div>
                </div>

                <!-- Notifikasi Status Text -->
                <div id="pdfUploadStatus" class="hidden text-center p-3 rounded-xl text-xs font-bold"></div>

                <div class="flex justify-end gap-2 pt-2">
                    <button type="button" onclick="closeUploadPdfModal()" class="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition">
                        Batal
                    </button>
                    <button type="button" id="btnSubmitPdf" onclick="submitOfficialPdf()" class="px-5 py-2.5 bg-slate-900 hover:bg-emerald-600 text-white text-xs font-black rounded-xl transition flex items-center gap-1.5 shadow-sm">
                        <i data-lucide="send" class="w-3.5 h-3.5"></i> <span id="btnSubmitText">Proses Upload</span>
                    </button>
                </div>
            </div>
        </div>
    </div>

    <!-- PEMUATAN KUMPULAN SKRIP LOGIKA -->
    <script src="js/app.js?v=bento2"></script>
    <script src="js/drive-folder.js?v=1"></script>
    <script src="js/login.js?v=2"></script>
    <script src="js/session.js?v=1"></script>
<script src="js/audit.js?v=23"></script>
    <script src="js/dashboard.js?v20260904"></script>
    <script src="js/sales-dashboard.js?v=rank2"></script>
    <script src="js/f003-builder.js?v20260904"></script>
    
    <!-- SCRIPT GABUNGAN ANALYZE CENTER -->
    <script src="js/analyze.js?v20260904"></script>
    
    <script src="js/monitoring.js?v=20261229d"></script>
    <script src="js/stock-take.js?v=6"></script>
    <script src="js/superior-visit.js?v=3"></script>
    <script src="js/home.js?v=bento2"></script>
    <script src="js/ai-sop.js?v20261229"></script>
    <script src="js/pengajuan.js?v20261223f"></script>
    <script src="js/maintenance.js?v=20261231b"></script>
    <script src="js/layout-spec.js?v20261223"></script>
    <script src="js/denah-converter.js?v20261223"></script>
    <script src="js/ui-effects.js?v20261222b"></script>
    <script src="js/clock.js?v=1"></script>

    <!-- PATCH: mencegah section menu (khususnya Analyze Center) tetap tampil/"bocor" ke menu lain saat berpindah halaman -->
    <script>
        (function () {
            var originalSwitchView = window.switchView;
            window.switchView = function (view) {
                if (typeof originalSwitchView === 'function') {
                    originalSwitchView.apply(this, arguments);
                }
                // Failsafe: pastikan hanya section aktif yang terlihat, semua section lain dipaksa tersembunyi
                document.querySelectorAll('main[id^="section-"]').forEach(function (section) {
                    if (section.id === 'section-' + view) {
                        section.classList.remove('hidden');
                    } else {
                        section.classList.add('hidden');
                    }
                });
            };
        })();
    </script>

</body>
</html>
