/* ============================================================
   پارسیس — ناوبری (نسخه کامل با قابلیت باز کردن چندین تب همزمان)
   مسیر: js/ui/nav.js
   ============================================================ */
'use strict';

/* ✅ v2.7.1 — خودترمیمی منو: اگر به هر دلیل (خطای بارگذاری/داده خراب) گروه‌ها
   ساخته نشده بودند، با باز شدن سایدبار دوباره ساخته می‌شوند تا کاربر هرگز
   سایدبار خالی نبیند و مجبور به زدن «ترتیب پیش‌فرض» نشود. */
function openSidebar() {
    var sb = document.getElementById('sidebar'); var ov = document.getElementById('overlay');
    try {
        var nav = document.getElementById('sidebar-nav');
        if (nav && nav.querySelectorAll('.nav-group[data-nav-group]').length === 0
            && typeof buildNavMenu === 'function' && typeof NAV_MENU_GROUPS !== 'undefined'
            && NAV_MENU_GROUPS.length > 0) {
            buildNavMenu();
        }
    } catch (eNav) {}
    if (sb) sb.classList.add('open'); if (ov) ov.classList.add('show');
}

function closeSidebar() {
    var sb = document.getElementById('sidebar'); var ov = document.getElementById('overlay');
    if (sb) sb.classList.remove('open'); if (ov) ov.classList.remove('show');
}

function closeSettings() {
    var m = document.getElementById('settings-modal'); var o = document.getElementById('settings-overlay');
    if (m) m.classList.remove('show'); if (o) o.classList.remove('show');
}

function trackFormUsage(pageName) {
    if (!pageName || pageName === 'home') return;
    state.formUsage[pageName] = (state.formUsage[pageName] || 0) + 1;
    DB.save(LS_KEYS.FORM_USAGE, state.formUsage);
    renderFrequentNav();
}

function renderFrequentNav() {
    var container = document.getElementById('nav-frequent-items'); var group = document.getElementById('nav-frequent-group');
    if (!container || !group) return;
    var usage = state.formUsage || {};
    var entries = Object.keys(usage).map(function (k) { return { page: k, count: usage[k] }; })
        .sort(function (a, b) { return b.count - a.count; }).slice(0, 6);

    if (entries.length === 0) { group.style.display = 'none'; return; }
    group.style.display = ''; container.innerHTML = '';

    var clearBtn = document.createElement('button');
    clearBtn.className = 'clear-freq-btn'; clearBtn.type = 'button'; clearBtn.textContent = '🗑 خالی کردن تاریخچه';
    clearBtn.onclick = function () {
        if (!confirm('تاریخچه پاک شود؟')) return;
        state.formUsage = {}; DB.save(LS_KEYS.FORM_USAGE, {}); renderFrequentNav();
    };
    container.appendChild(clearBtn);

    entries.forEach(function (e) {
        var m = '';
        // ✅ استفاده از PAGE_TITLES_FA برای نام فارسی
        if (typeof PAGE_TITLES_FA !== 'undefined' && PAGE_TITLES_FA[e.page]) {
            m = PAGE_TITLES_FA[e.page].icon + ' ' + PAGE_TITLES_FA[e.page].title;
        } else if (typeof NAVIGABLE_PAGES !== 'undefined' && NAVIGABLE_PAGES[e.page]) {
            m = '📄 ' + NAVIGABLE_PAGES[e.page];
        } else {
            m = '📄 ' + e.page;
        }
        
        var b = document.createElement('button');
        b.innerHTML = '<span>' + m + '</span>';
        b.onclick = function () { if (typeof goToPage === 'function') goToPage(e.page, true); };
        container.appendChild(b);
    });
}

function setupTabs() {
    if (window._tabsDelegated) return;
    window._tabsDelegated = true;
    document.addEventListener('click', function (e) {
        var btn = e.target.closest('.tab-btn');
        if (!btn) return;
        var tn = btn.getAttribute('data-tab'); if (!tn) return;
        e.preventDefault(); e.stopPropagation();

        var parent = btn.parentElement; if (!parent) return;
        parent.querySelectorAll('.tab-btn').forEach(function(b) { b.classList.remove('active'); });
        btn.classList.add('active');

        var sec = parent.parentElement; if (!sec) return;
        sec.querySelectorAll('.tab-content').forEach(function(c) { c.classList.remove('active'); });

        var currentPage = btn.closest('.page');
        var target = currentPage ? currentPage.querySelector('#tab-' + tn) : document.getElementById('tab-' + tn);
        if (target) target.classList.add('active');
        
        if (typeof attachDatePickers === 'function') attachDatePickers();
    });
}

/* ✅ v2.7.12 — نرمال‌سازی فارسی برای جستجوی دقیق نوار کناری:
   ی/ي، ک/ك، أ/إ/آ، ه/ة، اعراب، نیم‌فاصله/کاراکترهای کنترل،
   ارقام فارسی/عربی و فاصله‌های تکراری — همه یکسان می‌شوند */
function _normFaSearch(s) {
    return String(s || '')
        .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')       /* أ إ آ ٱ → ا */
        .replace(/[\u064A\u0649]/g, '\u06CC')                   /* ي ى → ی */
        .replace(/[\u0643]/g, '\u06A9')                         /* ك → ک */
        .replace(/[\u0629]/g, '\u0647')                         /* ة → ه */
        .replace(/[\u064B-\u0652\u0670\u0640]/g, '')            /* اعراب + کشیده */
        .replace(/[\u200B-\u200F\u202A-\u202E\uFEFF]/g, '')     /* نیم‌فاصله/کنترل */
        .replace(/[۰-۹]/g, function (d) { return String.fromCharCode(d.charCodeAt(0) - 0x06F0 + 0x30); })
        .replace(/[٠-٩]/g, function (d) { return String.fromCharCode(d.charCodeAt(0) - 0x0660 + 0x30); })
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
}

function initSidebarSearch() {
    var inp = document.getElementById('sidebar-search-input');
    if (!inp || inp.dataset.boundSearch) return;
    inp.dataset.boundSearch = '1';
    inp.addEventListener('input', function () {
        var raw = this.value;
        var q = _normFaSearch(raw);
        var snapshot = inp._collapsedSnapshot;
        document.querySelectorAll('#sidebar-nav .nav-group').forEach(function (group) {
            /* ذخیرهٔ وضعیت جمع‌شدگی برای بازیابی هنگام پاک‌کردن جستجو */
            if (!snapshot) {
                snapshot = {};
                inp._collapsedSnapshot = snapshot;
            }
            var gid = group.getAttribute('data-nav-group') || group.id || '';
            if (!(gid in snapshot)) snapshot[gid] = group.classList.contains('collapsed');

            /* ✅ v2.7.12 — عنوان گروه هم جستجو می‌شود («حسابداری»، «خزانه»، ...)
               + برچسب بخش‌ها («فهرست‌ها»/«عملیات») هم */
            var gTitle = _normFaSearch((group.querySelector('.nav-group-title .nav-item-label') || {}).textContent);
            var titleMatch = q && gTitle && gTitle.indexOf(q) !== -1;
            var secMatch = {};
            group.querySelectorAll('.nav-group-items .nav-sec-label').forEach(function (lb) {
                var key = lb.getAttribute('data-nav-group-sec') || lb.getAttribute('data-nav-sec') || '';
                var t = _normFaSearch((lb.querySelector('.nav-sec-txt') || {}).textContent);
                if (q && t && t.indexOf(q) !== -1) secMatch[key] = true;
                lb.style.display = q ? 'none' : '';
            });

            var anyMatch = !q || titleMatch;
            group.querySelectorAll('.nav-group-items button[data-page]').forEach(function (btn) {
                var label = _normFaSearch((btn.querySelector('.nav-item-label') || {}).textContent);
                var secKey = btn.getAttribute('data-nav-group-sec') || (btn.getAttribute('data-sec') ? (gid + ':' + btn.getAttribute('data-sec')) : '');
                var match = !q || titleMatch || secMatch[secKey]
                    || (label && label.indexOf(q) !== -1);
                btn.style.display = match ? '' : 'none';
                if (match) anyMatch = true;
            });

            group.style.display = anyMatch ? '' : 'none';
            if (q && anyMatch) group.classList.remove('collapsed');
            else if (!q) {
                /* پاک‌کردن جستجو → وضعیت قبلی باز/بسته بازگردانده می‌شود */
                group.classList.toggle('collapsed', !!snapshot[gid]);
                group.querySelectorAll('.nav-group-items button[data-page]').forEach(function (btn) { btn.style.display = ''; });
                group.querySelectorAll('.nav-sec-label').forEach(function (lb) { lb.style.display = ''; });
            }
        });
    });
}

function initHomeSwipe() {
    var grid = document.getElementById('home-grid');
    if (!grid || grid.dataset.swipeBound) return;
    grid.dataset.swipeBound = '1';
    var startX = 0, startY = 0, tracking = false;
    grid.addEventListener('touchstart', function (e) { if (e.touches.length === 1) { startX = e.touches[0].clientX; startY = e.touches[0].clientY; tracking = true; } }, { passive: true });
    grid.addEventListener('touchend', function (e) {
        if (!tracking) return; tracking = false;
        var dx = e.changedTouches[0].clientX - startX; var dy = e.changedTouches[0].clientY - startY;
        if (Math.abs(dx) < 60 || Math.abs(dy) > Math.abs(dx)) return;
        if (dx < 0) { if (state.homePage < MAX_HOME_PAGES) { state.homePage++; saveState(LS_KEYS.HOME_PAGE); if (typeof applyWidgetVisibility === 'function') applyWidgetVisibility(); } } 
        else { if (state.homePage > 1) { state.homePage--; saveState(LS_KEYS.HOME_PAGE); if (typeof applyWidgetVisibility === 'function') applyWidgetVisibility(); } }
    }, { passive: true });
}

function setHomePage(p) {
    if (p < 1 || p > MAX_HOME_PAGES) return;
    state.homePage = p; saveState(LS_KEYS.HOME_PAGE);
    if (typeof applyWidgetVisibility === 'function') applyWidgetVisibility();
}

function isHomePageEmpty(pageNum) {
    var widgets = state.widgets || {}; var pages = state.widgetPages || {}; var order = state.widgetOrder || [];
    for (var i = 0; i < order.length; i++) { if (widgets[order[i]] && (pages[order[i]] || 1) === pageNum) return false; }
    return true;
}

function getMaxActiveHomePage() {
    var maxP = 0; for (var p = 1; p <= MAX_HOME_PAGES; p++) { if (!isHomePageEmpty(p)) maxP = p; }
    return maxP;
}

function renderHomePageTabs() {
    var tabs = document.querySelectorAll('.home-page-tab'); var maxActive = getMaxActiveHomePage();
    tabs.forEach(function(t) {
        var pg = Number(t.getAttribute('data-home-page'));
        t.style.display = !isHomePageEmpty(pg) ? '' : 'none';
        t.classList.toggle('active', pg === state.homePage);
    });
    if (state.homePage > maxActive) { state.homePage = Math.max(1, maxActive); saveState(LS_KEYS.HOME_PAGE); }
}

function renderHomePageDots() {
    var box = document.getElementById('home-page-dots'); if (!box) return;
    box.innerHTML = '';
    for (var p = 1; p <= MAX_HOME_PAGES; p++) {
        if (isHomePageEmpty(p)) continue;
        var d = document.createElement('div'); d.className = 'home-page-dot' + (p === state.homePage ? ' active' : '');
        d.onclick = function(pg) { return function() { setHomePage(pg); }; }(p);
        box.appendChild(d);
    }
}

function bindSidebarNav() {
    if (window._navBound) return; window._navBound = true;

    var menuBtn = document.getElementById('menu-btn'); if (menuBtn) menuBtn.onclick = openSidebar;
    var closeBtn = document.getElementById('close-sidebar'); if (closeBtn) closeBtn.onclick = closeSidebar;
    var overlay = document.getElementById('overlay'); if (overlay) overlay.onclick = function() { closeSidebar(); closeSettings(); };

    /* ✅ v2.7.1 — رفع باگ باز/بسته نشدن گروه‌ها:
       در منوی جدید (v2.7.0) دکمهٔ عنوان داخل یک div با کلاس nav-group-head
       قرار می‌گیرد؛ قبلاً parentElement به همان head کلاس می‌زد نه به گروهِ اصلی،
       برای همین کلیک روی هر بخش هیچ اثری نداشت. حالا closest('.nav-group') استفاده می‌شود. */
    document.addEventListener('click', function (e) {
        var title = e.target.closest('.nav-group-title');
        if (title) {
            var g = title.closest('.nav-group') || title.parentElement;
            if (g) g.classList.toggle('collapsed');
            return;
        }
        
        var btn = e.target.closest('.nav-group-items button[data-page]');
        if (btn) { 
            var pageName = btn.getAttribute('data-page');
            if (pageName === 'home') {
                if (typeof goToPage === 'function') goToPage('home');
            } else {
                // ✅ قابلیت باز کردن تب جدید با true
                if (typeof goToPage === 'function') goToPage(pageName, true);
            }
            /* ✅ v2.4.0 — الگوی «فهرست/ایجاد»: اگر دکمه منو تب مقصد داشت،
               بعد از باز شدن صفحه همان تب فعال می‌شود */
            var tabName = btn.getAttribute('data-tab');
            if (tabName) {
                setTimeout(function () {
                    var page = document.getElementById('page-' + pageName);
                    var tabBtn = page ? page.querySelector('.tab-btn[data-tab="' + tabName + '"]') : null;
                    if (tabBtn) tabBtn.click();
                    /* پیش‌تنظیم نوع (مثلاً «ثبت دریافت» در خزانه) */
                    var preset = btn.getAttribute('data-preset');
                    if (preset) {
                        var kindSel = page ? page.querySelector('.nav-preset-kind') : null;
                        if (kindSel) {
                            kindSel.value = preset;
                            if (typeof kindSel.onchange === 'function') kindSel.onchange();
                        }
                    }
                }, 300);
            }
            closeSidebar(); 
            return; 
        }
        
        var hTab = e.target.closest('.home-page-tab');
        if (hTab) { setHomePage(Number(hTab.getAttribute('data-home-page'))); return; }
    });

    var sideExpand = document.getElementById('side-expand');
    if (sideExpand) sideExpand.onclick = function () { document.querySelectorAll('.nav-group').forEach(function (g) { g.classList.remove('collapsed'); }); };
    var sideCollapse = document.getElementById('side-collapse');
    if (sideCollapse) sideCollapse.onclick = function () { document.querySelectorAll('.nav-group').forEach(function (g) { g.classList.add('collapsed'); }); };
}

window.openSidebar = openSidebar;
window.closeSidebar = closeSidebar;
window.closeSettings = closeSettings;
window.trackFormUsage = trackFormUsage;
window.renderFrequentNav = renderFrequentNav;
window.setupTabs = setupTabs;
window.initSidebarSearch = initSidebarSearch;
window.initHomeSwipe = initHomeSwipe;
window.setHomePage = setHomePage;
window.renderHomePageTabs = renderHomePageTabs;
window.renderHomePageDots = renderHomePageDots;
window.bindSidebarNav = bindSidebarNav;
window.isHomePageEmpty = isHomePageEmpty;
window.getMaxActiveHomePage = getMaxActiveHomePage;
