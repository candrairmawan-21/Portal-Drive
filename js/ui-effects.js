/* Portal-Drive UI interaction effects: progressive enhancement only. */
(function () {
    'use strict';
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const finePointer = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine) and (min-width: 768px)').matches;
    const CARD_SELECTOR = [
        '#portalGrid > *',
        '#section-dashboard > div.bg-white.border',
        '#section-dashboard .grid > div.bg-white.border',
        '#section-sales > div.bg-white.border',
        '#section-sales .grid > div.bg-white.border',
        '#section-home section.bg-white.border',
        '#section-home > div > section.bg-white.border',
        '#section-monitoring > div.bg-white.border',
        '#section-maintenance > div.bg-white.border',
        '#section-damage > div.bg-white.border'
    ].join(',');
    let revealObserver = null;

    function handleTiltMove(event) {
        const el = event.currentTarget, rect = el.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const x = (event.clientX - rect.left) / rect.width;
        const y = (event.clientY - rect.top) / rect.height;
        el.style.setProperty('--pd-tilt-x', ((0.5 - y) * 4).toFixed(2) + 'deg');
        el.style.setProperty('--pd-tilt-y', ((x - 0.5) * 4).toFixed(2) + 'deg');
    }
    function resetTilt(event) {
        event.currentTarget.style.setProperty('--pd-tilt-x', '0deg');
        event.currentTarget.style.setProperty('--pd-tilt-y', '0deg');
    }
    function prepare(el) {
        if (!(el instanceof HTMLElement) || el.dataset.pdEffectsReady === 'true') return;
        if (el.classList.contains('skeleton') || el.closest('[role="dialog"], .modal, #loginOverlay')) return;
        el.dataset.pdEffectsReady = 'true';
        if (revealObserver) {
            el.classList.add('pd-scroll-reveal');
            revealObserver.observe(el);
        }
        if (finePointer && !reduceMotion) {
            el.classList.add('pd-tilt-card');
            el.addEventListener('pointermove', handleTiltMove, { passive: true });
            el.addEventListener('pointerleave', resetTilt, { passive: true });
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
