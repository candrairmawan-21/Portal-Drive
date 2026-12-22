/* Portal-Drive UI interaction effects: progressive enhancement only. */
(function () {
    'use strict';
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const CARD_SELECTOR = [
        '#portalGrid > *',
        'main[id^="section-"] .bg-white.border',
        '#section-home .bg-white.border'
    ].join(',');
    let revealObserver = null;

    function prepare(el) {
        if (!(el instanceof HTMLElement) || el.dataset.pdEffectsReady === 'true') return;
        if (el.classList.contains('skeleton') || el.closest('[role="dialog"], .modal, #loginOverlay')) return;
        el.dataset.pdEffectsReady = 'true';
        if (revealObserver) {
            el.classList.add('pd-scroll-reveal');
            revealObserver.observe(el);
        }
    }
    function scan(root) {
        if (!root || !(root instanceof Element || root instanceof Document)) return;
        if (root instanceof Element && root.matches(CARD_SELECTOR)) prepare(root);
        root.querySelectorAll(CARD_SELECTOR).forEach(prepare);
    }
    function init() {
        if (reduceMotion) return;
        if ('IntersectionObserver' in window) {
            revealObserver = new IntersectionObserver(entries => {
                entries.forEach(entry => {
                    if (!entry.isIntersecting) return;
                    entry.target.classList.add('pd-revealed');
                    revealObserver.unobserve(entry.target);
                });
            }, { threshold: 0.08, rootMargin: '0px 0px -36px 0px' });
            document.documentElement.classList.add('pd-reveal-ready');
        }
        scan(document);
        if ('MutationObserver' in window) {
            const observer = new MutationObserver(records => records.forEach(record =>
                record.addedNodes.forEach(node => { if (node.nodeType === 1) scan(node); })
            ));
            observer.observe(document.body, { childList: true, subtree: true });
        }
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
    else init();
})();
