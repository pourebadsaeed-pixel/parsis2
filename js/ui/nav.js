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

function _isFrequentPageValid(pageName) {
    return !!(pageName && pageName !== 'home'
        && ((typeof NAVIGABLE_PAGES !== 'undefined' && NAVIGABLE_PAGES[pageName])
            || (typeof PAGE_TITLES_FA !== 'undefined' && PAGE_TITLES_FA[pageName])));
}

function trackFormUsage(pageName) {
    if (!_isFrequentPageValid(pageName)) return;
    state.formUsage = state.formUsage && typeof state.formUsage === 'object' ? state.formUsage : {};
    state.formUsage[pageName] = Math.max(0, Number(state.formUsage[pageName]) || 0) + 1;
    DB.save(LS_KEYS.FORM_USAGE, state.formUsage);
    renderFrequentNav();
}

function renderFrequentNav() {
    var container = document.getElementById('nav-frequent-items');
    var group = document.getElementById('nav-frequent-group');
    if (!container || !group) return;

    var usage = state.formUsage && typeof state.formUsage === 'object' ? state.formUsage : {};
    var entries = Object.keys(usage).map(function (k) {
        return { page: k, count: Number(usage[k]) || 0 };
    }).filter(function (e) {
        return _isFrequentPageValid(e.page) && e.count > 0;
    }).sort(function (a, b) {
        return b.count - a.count || String(a.page).localeCompare(String(b.page));
    }).slice(0, 6);

    /* پاک‌سازی شناسه‌های قدیمی/نامعتبر تا میانبر خراب نمایش داده نشود. */
    var clean = {};
    entries.forEach(function (e) { clean[e.page] = e.count; });
    if (Object.keys(usage).length !== Object.keys(clean).length) {
        state.formUsage = clean;
        DB.save(LS_KEYS.FORM_USAGE, clean);
    }

    container.innerHTML = '';
    if (entries.length === 0) { group.style.display = 'none'; return; }
    group.style.display = '';

    var clearBtn = document.createElement('button');
    clearBtn.className = 'clear-freq-btn';
    clearBtn.type = 'button';
    clearBtn.textContent = '🗑 خالی کردن تاریخچه';
    clearBtn.onclick = function () {
        if (!confirm('تاریخچه پاک شود؟')) return;
        state.formUsage = {};
        DB.save(LS_KEYS.FORM_USAGE, {});
        renderFrequentNav();
    };
    container.appendChild(clearBtn);

    entries.forEach(function (e) {
        var meta = (typeof PAGE_TITLES_FA !== 'undefined') ? PAGE_TITLES_FA[e.page] : null;
        var label = meta ? ((meta.icon || '📄') + ' ' + meta.title)
            : ('📄 ' + NAVIGABLE_PAGES[e.page]);
        var b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('data-frequent-page', e.page);
        var span = document.createElement('span');
        span.textContent = label;
        b.appendChild(span);
        b.onclick = function () {
            if (_isFrequentPageValid(e.page) && typeof goToPage === 'function') goToPage(e.page, true);
        };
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

/* ✅ v2.8.1 — نرمال‌سازی فارسی برای جستجوی دقیق نوار کناری:
   ی/ي، ک/ك، أ/إ/آ، ه/ة، اعراب، نیم‌فاصله/کاراکترهای کنترل،
   ارقام فارسی/عربی و «حذف کامل فاصله‌ها» — تا «ماشین حساب» هم
   «ماشین‌حساب» را پیدا کند */
function _normFaSearch(s) {
    if (typeof normFa === 'function') return normFaStrict(s);
    return String(s || '')
        .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')       /* أ إ آ ٱ → ا */
        .replace(/[\u064A\u0649]/g, '\u06CC')                   /* ي ى → ی */
        .replace(/[\u0643]/g, '\u06A9')                         /* ك → ک */
        .replace(/[\u0629]/g, '\u0647')                         /* ة → ه */
        .replace(/[\u064B-\u0652\u0670\u0640]/g, '')            /* اعراب + کشیده */
        .replace(/[\u200B-\u200F\u202A-\u202E\uFEFF]/g, '')     /* نیم‌فاصله/کنترل */
        .replace(/[۰-۹]/g, function (d) { return String.fromCharCode(d.charCodeAt(0) - 0x06F0 + 0x30); })
        .replace(/[٠-٩]/g, function (d) { return String.fromCharCode(d.charCodeAt(0) - 0x0660 + 0x30); })
        .replace(/\s+/g, '')
        .trim()
        .toLowerCase();
}

function initSidebarSearch() {
    var inp = document.getElementById('sidebar-search-input');
    if (!inp || inp.dataset.boundSearch) return;
    inp.dataset.boundSearch = '1';

    /* ✅ v2.8.0 — جستجو روی منوی درختی: وضعیت همهٔ سطوح (گروه/زیرشاخه/زیرمجموعه)
       قبل از جستجو ذخیره و بعد از پاک‌شدن دقیقاً بازگردانده می‌شود */
    /* ✅ v2.8.1 — بازسازی nav-sec-hidden از روی وضعیت sec-collapsed
       (کلاس مخفی‌کنندهٔ آیتم‌های بخش جمع‌شده باید همیشه با برچسب بخش
       هم‌راستا باشد؛ در restore قبلی فقط برچسب برمی‌گشت و آیتم‌ها
       مخفی می‌ماندند) */
    function _navReapplySecCollapse() {
        document.querySelectorAll('#sidebar-nav .nav-sec-label').forEach(function (lb) {
            var gid = '';
            var g = lb.closest('.nav-group');
            if (g) gid = g.getAttribute('data-nav-group') || '';
            var secId = lb.getAttribute('data-nav-sec') || '';
            var collapsed = lb.classList.contains('sec-collapsed');
            g.querySelectorAll('.nav-group-items > .nav-item-btn[data-sec], .nav-group-items > .nav-sub-tree[data-sec]').forEach(function (row) {
                if (row.getAttribute('data-sec') === secId) row.classList.toggle('nav-sec-hidden', collapsed);
            });
        });
    }

    function snapshotState() {
        var snap = { groups: {}, secs: {}, subs: {} };
        /* ✅ v2.8.2 — وضعیت گروه پرکاربردها هم ذخیره می‌شود تا بعد از
           پاک‌کردن جستجو دقیقاً برگردد */
        var freq = document.getElementById('nav-frequent-group');
        snap.freqDisplay = freq ? freq.style.display : null;
        document.querySelectorAll('#sidebar-nav .nav-group[data-nav-group]').forEach(function (g) {
            var gid = g.getAttribute('data-nav-group') || g.id || '';
            snap.groups[gid] = g.classList.contains('collapsed');
            g.querySelectorAll('.nav-sec-label').forEach(function (lb) {
                var k = lb.getAttribute('data-nav-group-sec') || '';
                if (k) snap.secs[k] = lb.classList.contains('sec-collapsed');
            });
            g.querySelectorAll('.nav-sub-tree').forEach(function (t) {
                var gEl = t.closest('.nav-group');
                var k = (gEl ? (gEl.getAttribute('data-nav-group') || '') : '') + ':' + (t.getAttribute('data-nav-sub') || '');
                var kids = t.querySelector('.nav-sub-children');
                snap.subs[k] = kids ? kids.classList.contains('sub-collapsed') : false;
            });
        });
        return snap;
    }

    function restoreState(snap) {
        var navRoot = document.getElementById('sidebar-nav');
        if (navRoot) navRoot.classList.remove('search-results-only');

        document.querySelectorAll('#sidebar-nav .nav-group[data-nav-group]').forEach(function (g) {
            g.classList.remove('nav-search-hidden');
            g.querySelectorAll('.nav-search-hidden').forEach(function (el) { el.classList.remove('nav-search-hidden'); });
            var gid = g.getAttribute('data-nav-group') || g.id || '';
            g.classList.toggle('collapsed', !!snap.groups[gid]);
            g.style.display = '';
            g.querySelectorAll('.nav-sec-label').forEach(function (lb) {
                var k = lb.getAttribute('data-nav-group-sec') || '';
                lb.classList.toggle('sec-collapsed', !!snap.secs[k]);
                lb.style.display = '';
            });
            g.querySelectorAll('.nav-sub-tree').forEach(function (t) {
                var gEl = t.closest('.nav-group');
                var k = (gEl ? (gEl.getAttribute('data-nav-group') || '') : '') + ':' + (t.getAttribute('data-nav-sub') || '');
                var collapsed = !!snap.subs[k];
                var kids = t.querySelector('.nav-sub-children');
                if (kids) kids.classList.toggle('sub-collapsed', collapsed);
                var btn = t.querySelector('.nav-sub-btn');
                if (btn) btn.classList.toggle('sub-open', !collapsed);
                if (btn) btn.style.display = '';
                t.style.display = '';
                t.classList.remove('nav-sec-hidden');
                t.querySelectorAll('.nav-sub-child').forEach(function (ch) { ch.style.display = ''; ch.classList.remove('nav-sec-hidden'); });
            });
            g.querySelectorAll('.nav-item-btn').forEach(function (b) { b.style.display = ''; b.classList.remove('nav-sec-hidden'); });
        });
        /* ✅ v2.8.2 — وضعیت گروه پرکاربردها بازگردانی می‌شود */
        var freq = document.getElementById('nav-frequent-group');
        if (freq && inp._navTreeSnap && inp._navTreeSnap.freqDisplay !== null) {
            freq.style.display = inp._navTreeSnap.freqDisplay;
        }
        /* ✅ v2.8.2 — وضعیت بخش‌های جمع‌شده دوباره روی آیتم‌ها اعمال می‌شود */
        _navReapplySecCollapse();
    }

    /* ✅ v2.8.30 — فیلتر پایدار جستجو با MutationObserver و مخفی‌سازی قطعی؛ عنوان پوشه‌ها نتیجه نیستند.
       v2.8.3 — منطق فیلتر جدا شد تا بعد از «بازسازی منو» (buildNavMenu —
       مثلاً با هر بار باز شدن سایدبار) دوباره اعمال شود: قبلاً متن جستجو
       در باکس می‌مانست ولی فیلتر از بین می‌رفت و «همهٔ همسایه‌ها» نمایش
       داده می‌شدند (گزارش کاربر روی v2.8.2) */
    /* قاعدهٔ مخفی‌سازی قطعی؛ از inline style به‌تنهایی استفاده نمی‌کنیم تا
       استایل‌های بعدی/بازسازی DOM نتوانند ردیف نامنطبق را دوباره نشان دهند. */
    if (!document.getElementById('nav-search-persistent-style')) {
        var searchStyle = document.createElement('style');
        searchStyle.id = 'nav-search-persistent-style';
        searchStyle.textContent = '#sidebar-nav .nav-search-hidden{display:none!important}';
        document.head.appendChild(searchStyle);
    }

    function _filterNavByQuery(q) {
        var navRoot = document.getElementById('sidebar-nav');
        if (navRoot) navRoot.classList.add('search-results-only');

        document.querySelectorAll('#sidebar-nav .nav-group[data-nav-group]').forEach(function (group) {
            var anyMatch = false;
            var secHasVisible = {};
            var itemsBox = group.querySelector('.nav-group-items');
            if (!itemsBox) { group.style.display = 'none'; return; }

            Array.prototype.slice.call(itemsBox.children).forEach(function (row) {
                if (!row.classList || row.classList.contains('nav-sec-label')) return;
                var secId = row.getAttribute('data-sec') || '';
                if (row.classList.contains('nav-sub-tree')) {
                    var parentLabel = _normFaSearch((row.querySelector('.nav-sub-btn .nav-item-label') || {}).textContent);
                    var parentMatch = !!(parentLabel && parentLabel.indexOf(q) !== -1);
                    var childMatchAny = false;
                    row.querySelectorAll('.nav-sub-child').forEach(function (ch) {
                        var label = _normFaSearch((ch.querySelector('.nav-item-label') || {}).textContent);
                        var matched = !!(label && label.indexOf(q) !== -1);
                        ch.style.display = matched ? '' : 'none';
                        ch.classList.toggle('nav-search-hidden', !matched);
                        if (matched) childMatchAny = true;
                    });
                    var kids = row.querySelector('.nav-sub-children');
                    var subBtn = row.querySelector('.nav-sub-btn');
                    if (parentMatch || childMatchAny) {
                        row.style.display = '';
                        row.classList.remove('nav-search-hidden');
                        if (kids) {
                            if (childMatchAny && !parentMatch) kids.classList.remove('sub-collapsed');
                            else kids.classList.add('sub-collapsed');
                        }
                        /* تطبیق عنوان خودِ فهرست باید همان ردیف فهرست را نشان دهد؛
                           تطبیق زیرمجموعه فقط فرزند منطبق را نمایش می‌دهد. */
                        if (subBtn) subBtn.style.display = parentMatch ? '' : 'none';
                        anyMatch = true;
                        if (secId) secHasVisible[secId] = true;
                    } else {
                        /* زیرشاخه فقط ظرفِ نتایج است؛ عنوان پوشه/ماژول
                           هرگز خودش نتیجهٔ جستجو محسوب نمی‌شود. */
                        row.style.display = 'none';
                        row.classList.add('nav-search-hidden');
                    }
                    row.classList.remove('nav-sec-hidden');
                } else {
                    var labelEl = row.querySelector('.nav-item-label');
                    var label = _normFaSearch(labelEl ? labelEl.textContent : '');
                    var matched = !!(label && label.indexOf(q) !== -1);
                    row.style.display = matched ? '' : 'none';
                    row.classList.toggle('nav-search-hidden', !matched);
                    row.classList.remove('nav-sec-hidden');
                    if (matched) {
                        anyMatch = true;
                        if (secId) secHasVisible[secId] = true;
                    }
                }
            });

            /* هنگام جستجو عنوان پوشه/بخش هرگز به‌عنوان نتیجه نشان داده نمی‌شود. */
            group.querySelectorAll('.nav-sec-label').forEach(function (lb) {
                lb.style.display = 'none';
                lb.classList.add('nav-search-hidden');
            });
            group.style.display = anyMatch ? '' : 'none';
            group.classList.toggle('nav-search-hidden', !anyMatch);
            group.classList.remove('collapsed');
        });
    }

    /* ✅ v2.8.3 — اعمال دوبارهٔ جستجوی فعلی (مثلاً بعد از buildNavMenu):
       اگر در باکس جستجو متنی مانده باشد، فیلتر همان لحظه دوباره اجرا
       می‌شود تا منوی تازه‌ساخته‌شده فقط موارد مطابق را نشان دهد */
    function applySidebarSearch() {
        var q = _normFaSearch(inp.value);

        if (!q) {
            var navRoot = document.getElementById('sidebar-nav');
            if (navRoot) navRoot.classList.remove('search-results-only');
            if (inp._navTreeSnap) { restoreState(inp._navTreeSnap); inp._navTreeSnap = null; }
            return;
        }
        if (!inp._navTreeSnap) inp._navTreeSnap = snapshotState();

        /* ✅ v2.8.2 — در حین جستجو گروه «پرکاربردها» کاملاً مخفی می‌شود
           تا فقط نتایج جستجو دیده شوند («فقط اون رو بیاره») */
        var freqNow = document.getElementById('nav-frequent-group');
        if (freqNow) freqNow.style.display = 'none';

        _filterNavByQuery(q);
    }

    /* ✅ v2.8.3 — جهانی شود تا buildNavMenu بعد از بازسازی منو صدا بزند */
    window.applySidebarSearch = function () {
        try { applySidebarSearch(); } catch (e) { console.warn('[nav] reapply search failed', e); }
    };

    /* هر بازسازی/جایگزینی بخشی از منو را رصد کن و فیلتر فعال را دوباره
       روی DOM جدید اعمال کن. تغییر کلاس/استایل توسط خود فیلتر childList نیست
       و حلقهٔ بازگشتی ایجاد نمی‌کند. */
    var navRootForSearch = document.getElementById('sidebar-nav');
    if (navRootForSearch && !window._sidebarSearchObserver && typeof MutationObserver !== 'undefined') {
        window._sidebarSearchObserver = new MutationObserver(function () {
            if (_normFaSearch(inp.value)) window.applySidebarSearch();
        });
        window._sidebarSearchObserver.observe(navRootForSearch, { childList: true, subtree: true });
    }

    inp.addEventListener('input', function () {
        applySidebarSearch();
        _syncSearchClearBtn();
    });

    /* ============================================================
       ✅ v2.8.9 — دکمهٔ «🧹 جارو» داخل باکس جستجو (درخواست کاربر:
       «داخل باکس جستجوی بالای نوار یک آیکن جارو بذار برای خالی کردن
       نوار جستجو») — فقط وقتی متنی تایپ شده دیده می‌شود؛ کلیک = خالی
       کردن + بازگرداندن وضعیت قبلی منو (restoreState) + فوکوس مجدد.
       ============================================================ */
    if (!document.getElementById('sidebar-search-clear')) {
        if (!document.getElementById('nav-search-clear-style')) {
            var _sClearCss = document.createElement('style');
            _sClearCss.id = 'nav-search-clear-style';
            _sClearCss.textContent = ''
            + '.sidebar-search { position: relative; }'
            + '#sidebar-search-clear { position:absolute; left:22px; top:50%; transform:translateY(-50%); '
              + 'width:26px; height:26px; border:none; border-radius:9px; background:transparent; color:#94a3b8; '
              + 'font-size:.9rem; line-height:1; cursor:pointer; display:flex; align-items:center; justify-content:center; '
              + 'padding:0; opacity:0; pointer-events:none; transition:opacity .15s, background .15s, color .15s; }'
            + '#sidebar-search-clear.visible { opacity:1; pointer-events:auto; }'
            + '#sidebar-search-clear.visible:hover { background:#fee2e2; color:#dc2626; }'
            + '#sidebar-search-input.search-pad-clear { padding-left:36px; }';
            document.head.appendChild(_sClearCss);
        }
        var _clearBtn = document.createElement('button');
        _clearBtn.type = 'button';
        _clearBtn.id = 'sidebar-search-clear';
        _clearBtn.title = 'خالی کردن جستجو';
        _clearBtn.setAttribute('aria-label', 'خالی کردن جستجو');
        _clearBtn.innerHTML = '🧹';
        if (inp.parentElement) inp.parentElement.appendChild(_clearBtn);
        _clearBtn.addEventListener('click', function (eCl) {
            eCl.preventDefault();
            eCl.stopPropagation();
            inp.value = '';
            try { applySidebarSearch(); } catch (eAs) {}
            _syncSearchClearBtn();
            try { inp.focus(); } catch (eF) {}
            if (typeof showToast === 'function') showToast('🧹 جستجو خالی شد');
        });
        _syncSearchClearBtn();
    }
}

/* ✅ v2.8.9 — نمایش/پنهان‌سازی دکمهٔ جارو بر اساس وجود متن در کادر جستجو */
function _syncSearchClearBtn() {
    var inp = document.getElementById('sidebar-search-input');
    var btn = document.getElementById('sidebar-search-clear');
    if (!inp || !btn) return;
    var hasVal = !!String(inp.value || '').trim();
    btn.classList.toggle('visible', hasVal);
    inp.classList.toggle('search-pad-clear', hasVal);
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
            /* ✅ v2.8.9 — بازگشت «امکان باز کردن همزمان چند نسخه از یک فرم»
               (درخواست کاربر: «قبلاً امکان باز کردن همزمان یک فرم وجود داشت،
               مثلاً فهرست سند را سه بار باز کنم») با حفظ رفع باگ‌های v2.8.1:
               کلیک روی آیتم منو وقتی همان صفحه همین حالا فعال است →
               «نسخهٔ جدید» از همان فرم باز می‌شود (مثل قبل)؛ در غیر این
               صورت به تبِ موجود برمی‌گردد تا تب‌ها تصادفی انباشته نشوند. */
            var _actTab = null;
            try {
                _actTab = (window.TAB_STATE && window.TAB_STATE.tabs || [])
                    .find(function (t) { return t.id === window.TAB_STATE.active; }) || null;
            } catch (eTs) { _actTab = null; }
            var forceNew = !!(_actTab && _actTab.page === pageName && pageName !== 'home');
            if (typeof goToPage === 'function') goToPage(pageName, forceNew);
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

    /* ✅ v2.8.2 — هندلرهای قدیمی «باز/بستن همه» (فقط گروه‌ها) حذف شدند؛
       نسخهٔ کامل در nav-menu.js است: گروه + برچسب بخش + زیرشاخهٔ درختی */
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
