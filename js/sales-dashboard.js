/* ==========================================================
   1. REGULASI DASAR VISUAL (TYPOGRAPHY & GLOBAL RULES)
   Ubah ukuran font dasar atau warna latar belakang di sini.
   ========================================================== */
html { 
    font-size: 13.5px; 
}

body { 
    font-family: 'Plus Jakarta Sans', sans-serif; 
    background-color: var(--page, #F6F2EC); 
}

/* ==========================================================
   2. EFEK VISUAL KHUSUS (SKELETON LOADING & HOVER LIFT)
   Digunakan untuk animasi loading data di seluruh dashboard.
   ========================================================== */
.skeleton {
    background: linear-gradient(90deg, rgb(var(--n-100, 243 238 231)) 25%, rgb(var(--n-200, 231 223 212)) 50%, rgb(var(--n-100, 243 238 231)) 75%);
    background-size: 200% 100%;
    animation: loading 1.5s infinite;
}

@keyframes loading { 
    0% { background-position: 200% 0; } 
    100% { background-position: -200% 0; } 
}

.hover-lift { 
    transition: transform 0.35s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.35s ease; 
}

.hover-lift:hover { 
    transform: translateY(-2px); 
}

/* ==========================================================
   3. ANIMASI TRANSISI MENU SIDEBAR & LAYOUT
   ========================================================== */
.sidebar-transition { 
    transition: width 0.3s cubic-bezier(0.4, 0, 0.2, 1); 
}


/* ==========================================================
   NAVIGASI BAWAH (HP) -- Roadmap Tahap 2
   Disembunyikan secara default. Class `has-bottom-nav` dipasang di <body>
   oleh updateBottomNav() (js/home.js) hanya untuk user non-guest, bukan di
   halaman AI SOP, dan layar < 768px. Konten diberi ruang di bawah supaya
   baris terakhir tidak tertutup bar.
   ========================================================== */
#bottomNav { display: none; padding-bottom: env(safe-area-inset-bottom, 0px); }

@media (max-width: 767px) {
    body.has-bottom-nav #bottomNav { display: flex; }
    body.has-bottom-nav main[id^="section-"] { padding-bottom: calc(4.5rem + env(safe-area-inset-bottom, 0px)); }
}


/* Portal Drive — visual refresh experiment
   Branch: ui-refresh-experiment
   Intent: bold editorial workspace, warm canvas, deep pine navigation, vivid lime accent.
   This file changes presentation only; existing view IDs and JS behavior remain untouched.
*/
:root {
  --refresh-ink: #17231e;
  --refresh-muted: #758078;
  --refresh-line: #e4e9e3;
  --refresh-paper: #f4f6f1;
  --refresh-card: #ffffff;
  --refresh-pine: #142a22;
  --refresh-pine-2: #1d3a2e;
  --refresh-lime: #c7f36b;
  --refresh-lime-ink: #243719;
  --refresh-radius: 18px;
}
html, body#mainBody {
  background: var(--refresh-paper) !important;
  color: var(--refresh-ink) !important;
  font-family: 'Plus Jakarta Sans', sans-serif;
}
#sidebarMenu {
  background: var(--refresh-pine) !important;
  border-right: 0 !important;
  padding: 22px 14px !important;
  box-shadow: 12px 0 32px rgba(20,42,34,.08);
}
#sidebarMenu .header-container { margin: 2px 4px 28px !important; }
#sidebarMenu .logo-text-group img {
  border-radius: 13px !important;
  padding: 5px !important;
  width: 44px !important;
  height: 44px !important;
}
#sidebarMenu nav { gap: 5px !important; }
#sidebarMenu nav > * { margin-bottom: 5px !important; }
#sidebarMenu button, #sidebarMenu a {
  min-height: 46px !important;
  padding: 0 13px !important;
  border-radius: 12px !important;
  border: 1px solid transparent !important;
  color: #a8b9ae !important;
  font-weight: 650 !important;
  letter-spacing: -.01em;
}
#sidebarMenu button:hover, #sidebarMenu a:hover {
  color: #fff !important;
  background: rgba(255,255,255,.075) !important;
  border-color: rgba(255,255,255,.07) !important;
}
#sidebarMenu [id^="menu-"].bg-slate-800,
#sidebarMenu [id^="nav-"].bg-slate-800 {
  color: var(--refresh-lime) !important;
  background: rgba(199,243,107,.13) !important;
  border-color: rgba(199,243,107,.18) !important;
  box-shadow: inset 3px 0 0 var(--refresh-lime);
}
#sidebarMenu [id^="menu-"].bg-slate-800 i { color: var(--refresh-lime) !important; }
#sidebarMenu .theme-picker { margin-top: 18px; opacity: .78; }
#sidebarMenu .border-b, #sidebarMenu .border-t {
  border-color: rgba(255,255,255,.1) !important;
}
header {
  background: rgba(255,255,255,.88) !important;
  backdrop-filter: blur(18px);
  border-bottom: 1px solid var(--refresh-line) !important;
  box-shadow: 0 5px 24px rgba(26,43,34,.035) !important;
}
header .container { padding-top: 17px !important; padding-bottom: 17px !important; }
#pageTitle {
  color: var(--refresh-ink) !important;
  font-size: 19px !important;
  font-weight: 800 !important;
  letter-spacing: -.045em !important;
}
#userInfoDisplay {
  border: 1px solid var(--refresh-line) !important;
  border-radius: 999px !important;
  background: #fff !important;
  padding: 7px 12px !important;
}
main.container {
  max-width: 1720px !important;
  padding-top: 34px !important;
  padding-bottom: 52px !important;
}
main[id^="section-"] { color: var(--refresh-ink); }
main h1, main h2, main h3 {
  letter-spacing: -.035em;
}
main h2 { font-weight: 800 !important; }
main .bg-white.border,
main .bg-white.border.shadow-sm,
main .bg-white.border.rounded-xl {
  background: var(--refresh-card) !important;
  border: 1px solid var(--refresh-line) !important;
  border-radius: var(--refresh-radius) !important;
  box-shadow: 0 7px 24px rgba(28,48,36,.045) !important;
}
main .bg-white.border:hover { border-color: #d1ddce !important; }
main .bg-slate-50 {
  background: #f7f9f5 !important;
}
main input, main select, main textarea {
  border: 1px solid #dce4dc !important;
  border-radius: 11px !important;
  background: #fff !important;
  min-height: 40px;
}
main input:focus, main select:focus, main textarea:focus {
  outline: none !important;
  border-color: #8fbd4e !important;
  box-shadow: 0 0 0 3px rgba(143,189,78,.16) !important;
}
main button, main a {
  transition: transform .18s ease, background .18s ease, box-shadow .18s ease !important;
}
main button:hover { transform: translateY(-1px); }
main .bg-slate-900 {
  background: var(--refresh-pine) !important;
  border-color: var(--refresh-pine) !important;
}
main .bg-amber-500, main .bg-amber-600 {
  background: var(--refresh-lime) !important;
  color: var(--refresh-lime-ink) !important;
  border-color: var(--refresh-lime) !important;
}
main .text-amber-500, main .text-amber-600 { color: #628b2d !important; }
main table {
  border-collapse: separate !important;
  border-spacing: 0;
  overflow: hidden;
}
main table thead { background: #f2f6ef !important; }
main table thead th {
  color: #6b786e !important;
  font-size: 10px !important;
  font-weight: 800 !important;
  letter-spacing: .08em !important;
  text-transform: uppercase;
  border-bottom: 1px solid var(--refresh-line) !important;
}
main table tbody td { border-color: #edf0eb !important; }
main table tbody tr:hover { background: #f7faf4 !important; }
#breadcrumbs {
  border: 1px solid var(--refresh-line) !important;
  background: rgba(255,255,255,.88) !important;
  border-radius: 14px !important;
}
#portalGrid > * {
  border-radius: 16px !important;
  border-color: var(--refresh-line) !important;
  box-shadow: 0 5px 18px rgba(28,48,36,.035);
}
#portalGrid > *:hover {
  border-color: #a9ce73 !important;
  box-shadow: 0 12px 26px rgba(28,48,36,.08);
  transform: translateY(-3px);
}
#section-sales > .bg-slate-900 {
  background: linear-gradient(125deg, #142a22 0%, #214c38 100%) !important;
  border: 0 !important;
  border-radius: 24px !important;
  box-shadow: 0 16px 34px rgba(20,42,34,.14) !important;
}
#section-sales .grid > .bg-white.border {
  border-radius: 16px !important;
  min-height: 112px;
}
#section-sales .grid > .bg-white.border::before {
  width: 4px !important;
  background: var(--refresh-lime) !important;
}
#section-sales [id^="summary-"] {
  font-size: clamp(1.45rem, 2vw, 2rem) !important;
  font-weight: 850 !important;
  letter-spacing: -.055em !important;
}
#section-damage table thead { background: var(--refresh-pine) !important; }
#loginOverlay {
  background: radial-gradient(circle at 75% 15%, #315b42 0, #142a22 48%, #0d1e18 100%) !important;
}
#loginOverlay > .bg-white {
  border: 1px solid rgba(255,255,255,.5) !important;
  border-radius: 24px !important;
  box-shadow: 0 24px 70px rgba(0,0,0,.25) !important;
}
#bottomNav {
  background: rgba(20,42,34,.96) !important;
  backdrop-filter: blur(18px);
  border-top: 1px solid rgba(255,255,255,.1) !important;
}
@media (max-width: 767px) {
  main.container { padding: 22px 15px 46px !important; }
  header .container { padding-left: 15px !important; padding-right: 15px !important; }
  #section-sales > .bg-slate-900 { border-radius: 19px !important; }
  #sidebarMenu { box-shadow: 18px 0 44px rgba(0,0,0,.18); }
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { scroll-behavior: auto !important; transition-duration: .01ms !important; animation-duration: .01ms !important; }
}


/* ==========================================================
   UI FIT & COMPACT NAV — Dec 2026
   Ukuran kartu mengikuti kepadatan konten; sidebar lebih ringkas.
   ========================================================== */

/* Sidebar: rapatkan navigasi agar menu utama muat dalam tinggi layar. */
#sidebarMenu {
    padding: 12px 10px !important;
    overflow-y: auto !important;
    overflow-x: hidden !important;
    scrollbar-width: thin;
    scrollbar-color: rgb(255 255 255 / .2) transparent;
}
#sidebarMenu .header-container {
    margin: 0 3px 12px !important;
    padding-bottom: 10px !important;
}
#sidebarMenu .logo-text-group img {
    width: 36px !important;
    height: 36px !important;
    max-width: 36px !important;
    max-height: 36px !important;
}
#sidebarMenu nav { gap: 2px !important; }
#sidebarMenu nav > * { margin-bottom: 2px !important; }
#sidebarMenu button, #sidebarMenu a {
    min-height: 36px !important;
    height: auto;
    padding: 6px 10px !important;
    border-radius: 7px !important;
    font-size: 11px !important;
    line-height: 1.2 !important;
}
#sidebarMenu button i, #sidebarMenu a i {
    width: 15px !important;
    height: 15px !important;
}
#sidebarMenu .theme-picker {
    margin-top: 8px !important;
    padding: 6px 0 0 !important;
    gap: 7px !important;
}
#sidebarMenu .theme-dot { width: 14px !important; height: 14px !important; }

/* Sales KPI cards share the same dimensions, spacing and typography. */

/* Ranking ABM: beri ruang vertikal lebih besar agar seluruh daftar terbaca. */
#official-manager-ranking-panel .manager-ranking-abm {
    height: auto !important;
    min-height: 300px !important;
    overflow: visible !important;
}
#official-manager-ranking-panel .manager-ranking-abm .manager-ranking-list-abm {
    row-gap: 2px !important;
}
#official-manager-ranking-panel .manager-ranking-abm .manager-ranking-row {
    height: 38px !important;
    min-height: 38px !important;
}

/* Ganti ikon robot dengan kepala panda: wajah putih, mata hitam transparan/terbuka. */
#menu-ai-sop > i[data-lucide],
#menu-ai-sop > svg {
    display: none !important;
}
#menu-ai-sop::before {
    content: "";
    display: block;
    flex: 0 0 23px;
    width: 23px;
    height: 23px;
    background-repeat: no-repeat;
    background-position: center;
    background-size: contain;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Ccircle cx='13' cy='15' r='12' fill='%23111827'/%3E%3Ccircle cx='51' cy='15' r='12' fill='%23111827'/%3E%3Cpath d='M32 7c-17 0-27 12-27 29 0 16 12 25 27 25s27-9 27-25C59 19 49 7 32 7Z' fill='%23fff' stroke='%23d1d5db' stroke-width='2'/%3E%3Cellipse cx='20' cy='31' rx='8' ry='11' fill='%23111827'/%3E%3Cellipse cx='44' cy='31' rx='8' ry='11' fill='%23111827'/%3E%3Ccircle cx='22' cy='29' r='2.4' fill='%23fff'/%3E%3Ccircle cx='42' cy='29' r='2.4' fill='%23fff'/%3E%3Cellipse cx='32' cy='44' rx='7' ry='5' fill='%23111827'/%3E%3Cpath d='M27 49q5 5 10 0' fill='none' stroke='%23111827' stroke-width='2' stroke-linecap='round'/%3E%3C/svg%3E");
}
#menu-ai-sop:hover::before { transform: scale(1.06); }
#menu-ai-sop > span.sidebar-text-element { min-width: 0; }
#menu-ai-sop > span.sidebar-text-element > span:last-child {
    font-size: 8px !important;
    padding: 2px 4px !important;
}
@media (max-height: 800px) and (min-width: 768px) {
    #sidebarMenu { padding-top: 8px !important; padding-bottom: 8px !important; }
    #sidebarMenu .header-container { margin-bottom: 8px !important; padding-bottom: 8px !important; }
    #sidebarMenu button, #sidebarMenu a {
        min-height: 32px !important;
        padding-top: 4px !important;
        padding-bottom: 4px !important;
    }
    #sidebarMenu nav > * { margin-bottom: 1px !important; }
    #sidebarMenu .theme-picker { margin-top: 4px !important; }
}
@media (max-width: 767px) {
    #sidebarMenu { padding: 14px 12px !important; }
}


/* Sales chart: horizontal scroll is enabled only for the mobile MTD view. */
.sales-chart-scroll {
    width: 100%;
    overflow-x: hidden;
    overflow-y: hidden;
    -webkit-overflow-scrolling: touch;
}
.sales-chart-scroll > #salesChartCanvasWrap {
    position: relative;
    height: 24rem;
}
@media (max-width: 767px) {
    #section-sales .sales-chart-scroll.sales-chart-scroll-active {
        overflow-x: auto;
        overscroll-behavior-x: contain;
        scrollbar-width: thin;
        scrollbar-color: #cbd5e1 transparent;
    }
    #section-sales .sales-chart-scroll.sales-chart-scroll-active::-webkit-scrollbar {
        height: 5px;
    }
    #section-sales .sales-chart-scroll.sales-chart-scroll-active::-webkit-scrollbar-thumb {
        background: #cbd5e1;
        border-radius: 999px;
    }
    #section-sales #salesChartCanvasWrap {
        height: 24rem;
    }
}


/* PORTAL UI — sticky UPT header, subtle tilt and scroll reveal */
#section-dashboard .upt-table-scroll {
    max-height: min(68vh, 720px);
    overflow: auto;
    overscroll-behavior: contain;
    -webkit-overflow-scrolling: touch;
}
#section-dashboard .upt-table-scroll thead th {
    position: sticky;
    top: 0;
    z-index: 5;
    background: rgb(var(--n-50));
    box-shadow: 0 1px 0 rgb(20 42 34 / .10);
}
.pd-reveal-ready .pd-scroll-reveal {
    opacity: 0;
    transform: translate3d(0, 16px, 0);
    transition: opacity .48s ease, transform .48s cubic-bezier(.2,.7,.2,1);
    will-change: opacity, transform;
}
.pd-reveal-ready .pd-scroll-reveal.pd-revealed {
    opacity: 1;
    transform: translate3d(0,0,0);
}
@media (prefers-reduced-motion: reduce) {
    .pd-reveal-ready .pd-scroll-reveal {
        opacity: 1 !important;
        transform: none !important;
        transition: none !important;
    }
}


/* Monitoring: expandable task progress with a restrained height/opacity transition. */
.mon-progress-collapse {
  display: grid;
  grid-template-rows: 0fr;
  opacity: 0;
  transition: grid-template-rows .28s ease, opacity .22s ease;
}
.mon-progress-collapse > div { min-height: 0; overflow: hidden; }
.mon-progress-collapse.is-open { grid-template-rows: 1fr; opacity: 1; }
.mon-task-card > button > span:last-child i { transition: transform .22s ease; }
.mon-progress-collapse.is-open + span { transform: rotate(180deg); }

/* Sidebar: smooth desktop width, mobile slide, and label fade. */
#sidebarMenu {
  transition: width .32s cubic-bezier(.22,.61,.36,1), transform .32s cubic-bezier(.22,.61,.36,1);
  will-change: width, transform;
}
#sidebarMenu .sidebar-text-element {
  opacity: 1;
  max-width: 220px;
  overflow: hidden;
  transition: opacity .2s ease, max-width .28s ease, margin .28s ease;
}
#sidebarMenu .sidebar-text-element.sidebar-label-hidden {
  opacity: 0;
  max-width: 0;
  margin-left: 0 !important;
  pointer-events: none;
}
#sidebarMenu button, #sidebarMenu a { transition: background-color .2s ease, color .2s ease, padding .28s ease, border-radius .2s ease; }
#sidebarBackdrop { transition: opacity .28s ease; }
@media (prefers-reduced-motion: reduce) {
  #sidebarMenu, #sidebarMenu *, #sidebarBackdrop, .mon-progress-collapse { transition-duration: .01ms !important; }
}


/* Beranda: personalisasi bento card (drag, reorder, resize). */
#home-bento-grid { grid-auto-flow: row; } /* tanpa dense: urutan tampil = urutan yang disimpan */
#home-bento-grid > section { min-width: 0; transition: grid-column .22s ease, grid-row .22s ease, box-shadow .2s ease, opacity .2s ease; }
#home-bento-grid.home-layout-editing > section {
  outline: 1px dashed #a7b8a8;
  outline-offset: 3px;
  cursor: default;
}
#home-bento-grid .home-card-controls { display: none; }
#home-bento-grid.home-layout-editing .home-card-controls { display: inline-flex; }
.home-card-controls button {
  display: inline-flex; align-items: center; justify-content: center;
  min-width: 25px; height: 25px; padding: 0 6px; border: 1px solid #dce5dc;
  border-radius: 7px; background: #fff; color: #526356; font-size: 10px; font-weight: 800;
}
.home-card-controls button:hover { background: #edf5e8; border-color: #a9c88b; }
.home-card-controls .home-drag-handle { cursor: grab; touch-action: none; }
.home-card-controls .home-drag-handle:active { cursor: grabbing; }
.home-card-controls .home-drag-handle svg { width: 15px; height: 15px; }
#home-bento-grid .home-card-dragging { opacity: .42; transform: scale(.985); }
#home-bento-grid .home-card-drop-target { outline: 2px dashed #82a94c; outline-offset: 3px; background: #f5faef; }
@media (max-width: 767px) {
  #home-bento-grid > section { grid-column: 1 / -1 !important; grid-row: auto !important; }
  #home-bento-grid .home-card-controls button { min-width: 28px; height: 28px; }
}
@media (min-width: 768px) {
  /* Tinggi baris tetap supaya ukuran S/W/T/L benar-benar terlihat; isi yang panjang di-scroll di dalam card. */
  #home-bento-grid { grid-auto-rows: 260px; }
  #home-bento-grid > section { align-self: stretch; overflow: auto; }
}
#home-bento-grid.home-layout-editing > section { cursor: grab; user-select: none; }
#home-bento-grid.home-layout-editing > section > :not(:first-child) { pointer-events: none; }
#home-bento-grid.home-layout-editing > section > :first-child { flex-wrap: wrap; }
@media (max-width: 767px) { #home-bento-grid .home-size-btn { display: none; } }
