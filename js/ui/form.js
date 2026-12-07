/* ============================================================
   پارسیس — سیستم تب‌های پیشرفته (نسخه با دابل‌کلیک بستن بقیه)
   مسیر: js/ui/form.js
   ============================================================ */
'use strict';

(function patchGetElementById() {
    if (window._getByIdPatched) return;
    window._getByIdPatched = true;
    var origGet = document.getElementById;
    document.getElementById = function(id) {
        if (!id) return origGet.call(document, id);
        var activePage = document.querySelector('.page.active');
        if (activePage) {
            if (activePage.id === id || activePage.id.indexOf(id + '-') === 0) return activePage;
            if (activePage.querySelector) {
                var el = activePage.querySelector('#' + id);
                if (el) return el;
            }
        }
        return origGet.call(document, id);
    };
})();

(function injectFormTabsCss() {
    if (document.getElementById('form-tabs-style')) return;
    var s = document.createElement('style');
    s.id = 'form-tabs-style';
    s.textContent = ''
    + '.form-tabs-bar{display:flex;gap:4px;padding:6px 10px;background:var(--card-solid);'
    + 'border-bottom:1px solid var(--border);overflow-x:auto;overflow-y:hidden;'
    + 'position:sticky;z-index:49;scrollbar-width:thin;-webkit-overflow-scrolling:touch;'
    + 'box-shadow:0 2px 6px rgba(15,23,42,.04)}'
    + '.form-tabs-bar::-webkit-scrollbar{height:4px}'
    + '.form-tabs-bar::-webkit-scrollbar-thumb{background:var(--primary-light);border-radius:2px}'
    + '.form-tab{display:flex;align-items:center;gap:6px;padding:6px 10px;'
    + 'background:var(--card-alt);border:1px solid var(--border);border-radius:8px;'
    + 'font-family:inherit;font-size:.78rem;font-weight:700;color:var(--text-muted);'
    + 'cursor:pointer;white-space:nowrap;flex-shrink:0;transition:all .2s;'
    + 'user-select:none;max-width:220px}'
    + '.form-tab:hover{background:var(--primary-soft);border-color:var(--primary);'
    + 'color:var(--primary-dark);transform:translateY(-1px)}'
    + '.form-tab.active{background:var(--gradient-accent);color:#fff;'
    + 'border-color:transparent;box-shadow:0 2px 8px rgba(99,102,241,.25)}'
    + '.form-tab.dragging { opacity: 0.5; transform: scale(0.95); }'
    + '.form-tab .ft-icon{font-size:.9rem;line-height:1}'
    + '.form-tab .ft-title{overflow:hidden;text-overflow:ellipsis;max-width:130px}'
    + '.form-tab .ft-close{background:rgba(0,0,0,.08);color:inherit;border:none;'
    + 'width:18px;height:18px;border-radius:4px;font-size:.9rem;line-height:1;'
    + 'cursor:pointer;padding:0;display:flex;align-items:center;justify-content:center;'
    + 'margin-right:-4px;transition:background .15s}'
    + '/* ✅ v2.8.9 — دکمهٔ «＋»: باز کردن نسخهٔ جدیدی از همین فرم */'
    + '.form-tab .ft-new{background:rgba(0,0,0,.08);color:inherit;border:none;'
    + 'width:18px;height:18px;border-radius:4px;font-size:.95rem;line-height:1;'
    + 'cursor:pointer;padding:0;display:flex;align-items:center;justify-content:center;'
    + 'margin-right:-4px;transition:background .15s,transform .15s;font-weight:900}'
    + '.form-tab .ft-new:hover{background:#dcfce7;color:#15803d;transform:scale(1.12)}'
    + '.form-tab.active .ft-new{background:rgba(255,255,255,.25)}'
    + '.form-tab.active .ft-close{background:rgba(255,255,255,.25)}'
    + '.form-tab .ft-close:hover{background:rgba(220,38,38,.85);color:#fff}'
    + '@media (max-width:480px){.form-tab .ft-title{max-width:80px}'
    + '.form-tab{padding:5px 8px;font-size:.72rem}}';
    document.head.appendChild(s);
})();

var TAB_STATE = {
    tabs: [{ id: 'home', page: 'home', domId: 'page-home', title: 'صفحه اصلی', icon: '🏠', pageEl: null }],
    active: 'home',
    max: 15
};

/* ============================================================
   ✅ v2.8.9 — زیرساخت «چند-نسخه‌ایِ امن» فرم‌ها
   (درخواست کاربر: «قبلاً امکان باز کردن همزمان یک فرم وجود داشت، مثلاً
   فهرست سند را سه بار باز کنم — الآن وجود نداره»)
   -----------------------------------------------------------
   چرا نسخه‌های قبلی خراب می‌شدند؟ v2.8.0 صفحات را با cloneNode(true)
   کلون می‌کرد و «idهای تکراری» هم‌زمان در DOM می‌ماندند؛ نتیجه:
   getElementById/querySelector عنصر نسخهٔ پنهان را برمی‌گرداند و
   جستجو/فرم/لیست‌ها به نسخهٔ اشتباه وصل می‌شدند (رفع v2.8.1 = حذف کلون).
   راه‌حل جدید: هر تب «نمونهٔ (pageEl) خودش» را دارد اما:
   • در هر لحظه حداکثر «یک» نمونهٔ هر صفحه در document چسبیده است؛
     بقیه (از جمله صفحهٔ ایستای اصلی = الگوی تمیز) detach می‌شوند —
     عنصرِ detach شده در document.querySelector دیده نمی‌شود پس
     id تکراریِ فعال هرگز پیش نمی‌آید؛
   • کلون‌ها شناسهٔ صفحهٔ یکتای «page-<name>-<uid>» می‌گیرند که پچ
     getElementById (اول فایل) از قبل می‌شناسد؛
   • تب اول همان عنصر ایستای اصلی است ⇒ رفتار تک‌نسخه‌ای‌ها دقیقاً
     مثل v2.8.1 می‌ماند؛ فقط forceNew (کلیک دوباره روی آیتم منو وقتی
     همان صفحه فعال است، یا دکمهٔ «＋» روی تب) کلون می‌سازد.
   ============================================================ */
var _PAGE_TPL = {}; /* نام صفحه → عنصر ایستای اصلی (منبع کلونِ تمیز) */

function _pageTemplate(name) {
    if (_PAGE_TPL[name]) return _PAGE_TPL[name];
    /* ⚠️ با querySelectorAll (نه getElementByIdِ پچ‌شده که ممکن است
       صفحهٔ فعالِ کلون‌شده را برگرداند) — عنصر ایستای اصلی همیشه
       اولین نتیجه در ترتیب document است. */
    var all = document.querySelectorAll('#page-' + name);
    if (all.length) _PAGE_TPL[name] = all[0];
    return _PAGE_TPL[name] || null;
}

function _pagesParent() {
    var probe = document.getElementById('page-home');
    var p = (probe && probe.parentNode) || document.querySelector('main.content') || document.body;
    return p;
}

/* چسباندن نمونهٔ صفحهٔ تب فعال + جدا کردن هر نمونهٔ دیگری از همان صفحه */
function _attachTabDom(tab) {
    if (!tab || !tab.pageEl || tab.page === 'home') return;
    var el = tab.pageEl;
    try {
        TAB_STATE.tabs.forEach(function (t) {
            if (t.page === tab.page && t.id !== tab.id && t.pageEl && t.pageEl.parentNode) {
                t.pageEl.classList.remove('active');
                t.pageEl.parentNode.removeChild(t.pageEl);
            }
        });
        var tpl = _PAGE_TPL[tab.page];
        if (tpl && tpl !== el && tpl.parentNode) {
            tpl.classList.remove('active');
            tpl.parentNode.removeChild(tpl);
        }
        if (!el.parentNode) _pagesParent().appendChild(el);
    } catch (eAt) { console.warn('[attachTabDom]', eAt); }
}

/* پس از بسته شدن تب: حذف کلون از DOM / بازگرداندن صفحهٔ اصلی مخفی */
function _disposeTabDom(tab) {
    if (!tab || !tab.pageEl || tab.page === 'home') return;
    var name = tab.page;
    var isTpl = (_PAGE_TPL[name] === tab.pageEl);
    var anyLeft = TAB_STATE.tabs.some(function (t) { return t.page === name; });
    try {
        if (isTpl) {
            /* آخرین تبِ صفحه نبود → الگو detach بماند؛ آخرین تب بود →
               دوباره چسبیده و مخفی (رفتار v2.8.1 برای صفحه‌های بسته) */
            if (!anyLeft && !tab.pageEl.parentNode) _pagesParent().appendChild(tab.pageEl);
        } else {
            if (tab.pageEl.parentNode) tab.pageEl.parentNode.removeChild(tab.pageEl);
            if (!anyLeft) {
                var tpl = _PAGE_TPL[name];
                if (tpl && !tpl.parentNode) { tpl.classList.remove('active'); _pagesParent().appendChild(tpl); }
            }
        }
    } catch (eDs) { console.warn('[disposeTabDom]', eDs); }
}

var PAGE_BINDERS = {
    'persons':          'bindPersonsForm',
    'companies':        'bindCompaniesForm',
    'bank-accounts':    'bindBanksForm',
    'cash-boxes':       'bindCashBoxesForm',
    'projects':         'bindProjectsForm',
    'fiscal':           'bindFiscalForm',
    'chart-define':     'bindChartForm',
    'bank-types':       'bindBankCashTypes',
    'cash-types':       'bindBankCashTypes',
    'currency':         'bindCurrencyHide',
    'language':         'bindCurrencyHide',
    'estimate-daily':   'bindEstimatesForm',
    'cashflow-sources': 'bindSourcesForm',
    'facilities':       'bindFacilitiesForm',
    'voucher-new':      'bindVoucherForm',
    'voucher-list':     'bindVoucherListFilters',
    'templates':        'bindTemplatesForm',
    'notes':            'bindNotesForm',
    'users':            'bindUsersForm',
    'sms':              'bindSmsButtons',
    /* ✅ v2.4.0 — بخش امنیت + ماژول‌های جدید */
    'sec-groups':       'bindSecGroupsForm',
    'treasury':         'bindTreasuryForm',
    'assets':           'bindAssetsForm',
    'inventory-items':  'bindInvItemsForm',
    'inventory-moves':  'bindInvMovesForm',
    'sales':            'bindSalesForm'
};

function getPageMeta(pageId) {
    if (typeof PAGE_TITLES_FA !== 'undefined' && PAGE_TITLES_FA[pageId]) return PAGE_TITLES_FA[pageId];
    var btn = document.querySelector('.nav-group-items button[data-page="' + pageId + '"]');
    if (!btn) return { title: pageId, icon: '📄' };
    var clone = btn.cloneNode(true);
    var badge = clone.querySelector('.nav-badge'); if (badge) badge.remove();
    var txt = (clone.textContent || '').trim().replace(/\s+/g, ' ');
    if (!txt) return { title: pageId, icon: '📄' };
    var parts = txt.split(' '); var icon = parts[0]; var title = parts.slice(1).join(' ') || txt;
    var cc = icon && icon.charCodeAt(0);
    if (!cc || cc < 0x2000) { icon = '📄'; title = txt; }
    return { title: title, icon: icon };
}

function getGlobalContext() {
    var ctx = {};
    try {
        if (typeof voucherLines !== 'undefined') ctx.voucherLines = JSON.parse(JSON.stringify(voucherLines));
        if (typeof currentVoucherStatus !== 'undefined') ctx.currentVoucherStatus = currentVoucherStatus;
        if (typeof templateLines !== 'undefined') ctx.templateLines = JSON.parse(JSON.stringify(templateLines));
        if (typeof estimateItems !== 'undefined') ctx.estimateItems = JSON.parse(JSON.stringify(estimateItems));
        if (typeof _AR !== 'undefined') ctx._AR = JSON.parse(JSON.stringify(_AR));
        if (typeof window._vlistPg !== 'undefined') ctx._vlistPg = JSON.parse(JSON.stringify(window._vlistPg));
        if (typeof _rtSort !== 'undefined') ctx._rtSort = JSON.parse(JSON.stringify(_rtSort));
        if (typeof _rcSort !== 'undefined') ctx._rcSort = JSON.parse(JSON.stringify(_rcSort));
    } catch(e) {}
    return ctx;
}

function applyGlobalContext(ctx) {
    if (!ctx) return;
    try {
        if (ctx.voucherLines) voucherLines = ctx.voucherLines;
        if (ctx.currentVoucherStatus) currentVoucherStatus = ctx.currentVoucherStatus;
        if (ctx.templateLines) templateLines = ctx.templateLines;
        if (ctx.estimateItems) estimateItems = ctx.estimateItems;
        if (ctx._AR) _AR = ctx._AR;
        if (ctx._vlistPg) window._vlistPg = ctx._vlistPg;
        if (ctx._rtSort) _rtSort = ctx._rtSort;
        if (ctx._rcSort) _rcSort = ctx._rcSort;
    } catch(e) {}
}

function hasUnsavedData(pageId) {
    if (pageId === 'voucher-new') {
        if (window._voucherFormSavedAndClean) return false;
        try {
            var desc = document.getElementById('v-desc');
            if (desc && desc.value && desc.value.trim()) return true;
            if (typeof voucherLines !== 'undefined' && Array.isArray(voucherLines)) {
                var meaningful = voucherLines.filter(function (l) {
                    if (!l) return false;
                    if (l.account) return true;
                    if (Number(l.debit) > 0) return true;
                    if (Number(l.credit) > 0) return true;
                    if (l.description && String(l.description).trim()) return true;
                    return false;
                });
                return meaningful.length > 0;
            }
        } catch (e) {}
    }
    return false;
}

function clearFormData(pageId) {
    if (pageId === 'voucher-new') {
        try { if (typeof newVoucherForm === 'function') newVoucherForm(); } catch (e) {}
    }
}

function ensureTabBar() {
    var bar = document.getElementById('form-tabs-bar');
    if (bar) return bar;
    var topbar = document.querySelector('.topbar');
    if (!topbar) return null;
    bar = document.createElement('div');
    bar.id = 'form-tabs-bar'; bar.className = 'form-tabs-bar'; bar.style.display = 'none';
    topbar.parentNode.insertBefore(bar, topbar.nextSibling);
    function setStickyTop() { try { bar.style.top = topbar.offsetHeight + 'px'; } catch (e) {} }
    setStickyTop();
    window.addEventListener('resize', setStickyTop);
    return bar;
}

/* ============================================================
   ✅ renderTabs — با دابل‌کلیک بستن بقیه تب‌ها
   ============================================================ */
function renderTabs() {
    var bar = ensureTabBar();
    if (!bar) return;
    if (TAB_STATE.tabs.length <= 1) { bar.style.display = 'none'; return; }
    bar.style.display = ''; bar.innerHTML = '';
    TAB_STATE.tabs.forEach(function (t) {
        var tab = document.createElement('div');
        tab.className = 'form-tab' + (t.id === TAB_STATE.active ? ' active' : '');
        tab.dataset.id = t.id; tab.dataset.page = t.page; tab.title = t.title; tab.draggable = true;
        var icon = document.createElement('span'); icon.className = 'ft-icon'; icon.textContent = t.icon || '📄';
        var title = document.createElement('span'); title.className = 'ft-title'; title.textContent = t.title || t.page;
        tab.appendChild(icon); tab.appendChild(title);

        if (t.id !== 'home') {
            /* ✅ v2.8.9 — دکمهٔ «＋»: باز کردن نسخهٔ جدیدی از همین فرم
               (بازگرداندن قابلیت چند-نسخه‌ای — درخواست کاربر) */
            var newBtn = document.createElement('button');
            newBtn.type = 'button'; newBtn.className = 'ft-new'; newBtn.textContent = '＋';
            newBtn.title = 'باز کردن نسخهٔ جدیدی از «' + (t.title || t.page) + '»';
            newBtn.setAttribute('aria-label', 'نسخهٔ جدید');
            newBtn.addEventListener('click', function (e) {
                e.preventDefault();
                e.stopPropagation();
                if (typeof window.goToPage === 'function') window.goToPage(t.page, true);
            });
            tab.appendChild(newBtn);

            var closeBtn = document.createElement('button');
            closeBtn.type = 'button'; closeBtn.className = 'ft-close'; closeBtn.textContent = '×'; closeBtn.title = 'بستن این تب';
            closeBtn.addEventListener('click', function (e) { e.stopPropagation(); closeTab(t.id); });
            tab.appendChild(closeBtn);
        }

        tab.addEventListener('click', function () { if (TAB_STATE.active !== t.id) switchToTab(t.id); });

        /* ✅ دابل‌کلیک: بستن بقیه تب‌ها */
        tab.addEventListener('dblclick', function (e) {
            e.preventDefault();
            e.stopPropagation();
            closeOtherTabs(t.id);
        });

        tab.addEventListener('dragover', function (e) { e.preventDefault(); });
        tab.addEventListener('drop', function (e) {
            e.preventDefault();
            var draggedId = e.dataTransfer.getData('text/plain'); var targetId = t.id;
            if (draggedId === targetId) return;
            var draggedIdx = TAB_STATE.tabs.findIndex(function(x) { return x.id === draggedId; });
            var targetIdx = TAB_STATE.tabs.findIndex(function(x) { return x.id === targetId; });
            if (draggedIdx === -1 || targetIdx === -1) return;
            var dragged = TAB_STATE.tabs.splice(draggedIdx, 1)[0];
            TAB_STATE.tabs.splice(targetIdx, 0, dragged); renderTabs();
        });
        tab.addEventListener('dragstart', function (e) { e.dataTransfer.setData('text/plain', t.id); this.classList.add('dragging'); });
        tab.addEventListener('dragend', function () { this.classList.remove('dragging'); });

        bar.appendChild(tab);
    });
    setTimeout(function () {
        var activeEl = bar.querySelector('.form-tab.active');
        if (activeEl && activeEl.scrollIntoView) { try { activeEl.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) {} }
    }, 30);
}

/* ============================================================
   ✅ closeOtherTabs — بستن همه تب‌های دیگر به جز انتخاب‌شده
   ============================================================ */
function closeOtherTabs(keepTabId) {
    var keepTab = TAB_STATE.tabs.find(function (t) { return t.id === keepTabId; });
    if (!keepTab) return;

    var others = TAB_STATE.tabs.filter(function (t) { return t.id !== keepTabId && t.id !== 'home'; });
    if (others.length === 0) {
        if (typeof showToast === 'function') showToast('تب دیگری برای بستن نیست.');
        return;
    }

    var hasUnsaved = others.some(function (t) { return hasUnsavedData(t.page); });
    var msg = 'همه تب‌های دیگر بسته شوند؟' + (hasUnsaved ? '\n(بعضی تب‌ها داده ذخیره‌نشده دارند)' : '');
    if (!confirm(msg)) return;

    others.forEach(function (t) {
        try { _clearStaleSearchInputs(document.getElementById(t.domId)); } catch (eC) {}
        clearFormData(t.page);
    });

    TAB_STATE.tabs = TAB_STATE.tabs.filter(function (t) {
        return t.id === keepTabId || t.id === 'home';
    });

    /* ✅ v2.8.9 — کلون‌های بسته‌شده از DOM حذف/برگردانده شوند */
    others.forEach(_disposeTabDom);

    /* اگر تب فعال جزو بسته‌شده‌ها بود، به تب نگه‌داشته برو */
    if (!TAB_STATE.tabs.some(function (t) { return t.id === TAB_STATE.active; })) {
        switchToTab(keepTabId);
    } else {
        renderTabs();
    }

    if (typeof showToast === 'function') showToast('🧹 ' + toFa(others.length) + ' تب بسته شد');
}

function cleanClonedPage(clone) {
    ['data-bound', 'data-bound-collapse', 'data-picker', 'data-picker-bound', 'data-resizable', 'data-sort-attached', 'data-collapsible', 'data-money', 'data-cs-bound'].forEach(function(attr) {
        var els = clone.querySelectorAll('[' + attr + ']');
        for (var i = 0; i < els.length; i++) els[i].removeAttribute(attr);
    });
    clone.removeAttribute('data-rebound'); clone.removeAttribute('data-filter-collapse-init');
    var toRemove = clone.querySelectorAll('.col-resizer, .col-filter-btn, tr.column-filter-row, .share-btn, .widget-share-btn, .eye-toggle-btn, .col-toggle-btn, .col-reset-btn');
    for (var r = 0; r < toRemove.length; r++) toRemove[r].remove();
    return clone;
}

function switchToTab(tabId) {
    var tab = TAB_STATE.tabs.find(function(t) { return t.id === tabId; });
    if (!tab) return;

    /* ✅ v2.8.9 — نمونهٔ DOM تب‌ها با مرجع مستقیم نگه داشته می‌شود (pageEl)
       — تب‌های قدیمی/خانه یک‌بار resolve می‌شوند. با querySelectorAll
       (رفتار native) تا صفحهٔ فعالِ کلون‌شده، عنصر اصلی را نپوشاند. */
    if (!tab.pageEl && tab.domId) {
        var _pe = document.querySelectorAll('#' + tab.domId);
        if (_pe.length) tab.pageEl = _pe[0];
    }

    var currentTab = TAB_STATE.tabs.find(function(t) { return t.id === TAB_STATE.active; });
    if (currentTab && currentTab.id !== 'home') currentTab.context = getGlobalContext();

    document.querySelectorAll('.page').forEach(function(p) { p.classList.remove('active'); });
    applyGlobalContext(tab.context);

    var targetPage = tab.pageEl || document.getElementById(tab.domId);
    if (targetPage) {
        /* ✅ v2.8.9 — چند-نسخه‌ای: نمونهٔ همین تب چسبانده می‌شود و هر نمونهٔ
           دیگری از همان صفحه (کلون‌ها یا صفحهٔ اصلی) detach می‌شود تا
           id تکراری فعال در document هرگز پیش نیاید. */
        _attachTabDom(tab);
        targetPage.classList.add('active');
        targetPage.classList.remove('page-template');
    } else {
        var origPage = document.getElementById('page-' + tab.page);
        if (origPage) { origPage.classList.add('active'); origPage.classList.remove('page-template'); }
    }

    /* ✅ v2.8.1 — پاک‌سازی «جستجوی کهنه»: وقتی کاربر به تب برمی‌گردد،
       کادر جستجو باید خالی باشد و لیست کامل نمایش داده شود؛ در غیر این
       صورت تایپ جدید به عبارت قبلی می‌چسبید و «جستجو کار نمی‌کرد» */
    _clearStaleSearchInputs(targetPage || origPage);

    TAB_STATE.active = tabId;
    renderTabs();

    if (tab.page !== 'home') {
        setTimeout(function() {
            try {
                if (typeof runPageRenderer === 'function') runPageRenderer(tab.page);
                if (typeof applyPageHelpers === 'function') applyPageHelpers();

                var fnName = PAGE_BINDERS[tab.page];
                if (fnName && typeof window[fnName] === 'function') window[fnName]();
                if (typeof bindFilterInputs === 'function') bindFilterInputs();
                if (typeof bindExportButtons === 'function') bindExportButtons();
            } catch(e) { console.warn('[switchToTab bind]', e); }
        }, 50);
    }
}

/* ============================================================
   ✅ v2.8.1 — خالی کردن کادرهای جستجوی متنی یک صفحه
   (فقط ورودی‌های متنی جستجو — تاریخ‌ها و کمبوها دست‌نخورده می‌مانند)
   ============================================================ */
function _clearStaleSearchInputs(pageEl) {
    if (!pageEl) return;
    try {
        var inputs = pageEl.querySelectorAll('input.filter-input, input[id*="search" i], input[type="search"]');
        inputs.forEach(function (inp) {
            if (!inp.value) return;
            inp.value = '';
            try { inp.dispatchEvent(new Event('input', { bubbles: true })); } catch (eE) {}
        });
    } catch (e) {}
}

function closeTab(tabId) {
    if (tabId === 'home') return;
    var idx = TAB_STATE.tabs.findIndex(function(t) { return t.id === tabId; });
    if (idx === -1) return;
    var tab = TAB_STATE.tabs[idx];
    if (hasUnsavedData(tab.page)) { if (!confirm('این فرم داده ذخیره‌نشده دارد. بسته شود؟')) return; clearFormData(tab.page); }
    var wasActive = TAB_STATE.active === tabId;
    /* ✅ v2.8.1 — دیگر صفحه از DOM حذف نمی‌شود (صفحه‌ها یکتا هستند؛
       فقط ورودی تب پاک می‌شود تا فرم‌ها برای دفعهٔ بعد تازه باز شوند) */
    try { _clearStaleSearchInputs(document.getElementById(tab.domId)); } catch (eC) {}
    clearFormData(tab.page);
    TAB_STATE.tabs.splice(idx, 1);
    /* ✅ v2.8.9 — اگر تب یک «کلون» بود از DOM حذف می‌شود؛ اگر آخرین تبِ
       صفحه بود، صفحهٔ ایستای اصلی مخفی به document برمی‌گردد (رفتار v2.8.1) */
    _disposeTabDom(tab);
    if (wasActive) {
        var prevIdx = Math.max(0, idx - 1);
        var prev = TAB_STATE.tabs[prevIdx];
        if (prev) { switchToTab(prev.id); return; }
    }
    renderTabs();
}

function closeAllTabs() {
    var nonHome = TAB_STATE.tabs.filter(function (t) { return t.id !== 'home'; });
    if (nonHome.length === 0) { if (typeof showToast === 'function') showToast('فرم بازی وجود ندارد'); return; }
    if (nonHome.some(function(t) { return hasUnsavedData(t.page); })) { if (!confirm('بعضی فرم‌ها ذخیره نشده‌اند. بسته شوند؟')) return; }
    /* ✅ v2.8.1 — فقط تب‌ها بسته می‌شوند؛ صفحهٔ اصلی هرگز از DOM حذف نمی‌شود */
    nonHome.forEach(function (t) {
        try { _clearStaleSearchInputs(document.getElementById(t.domId)); } catch (eC) {}
        clearFormData(t.page);
    });
    TAB_STATE.tabs = [{ id: 'home', page: 'home', domId: 'page-home', title: 'صفحه اصلی', icon: '🏠', pageEl: (document.querySelectorAll('#page-home')[0] || null) }];
    TAB_STATE.active = 'home';
    /* ✅ v2.8.9 — همهٔ کلون‌ها حذف و صفحه‌های اصلی مخفی برمی‌گردند */
    nonHome.forEach(_disposeTabDom);
    switchToTab('home');
    if (typeof showToast === 'function') showToast('🧹 همه فرم‌ها بسته شد');
}

/* ✅ v2.7.2 — دکمه «🧹 بستن همه فرم‌ها» بالای منو حذف شد (درخواست کاربر: بلااستفاده بود).
   closeAllTabs برای استفاده‌های دیگر (مثل منوی تب‌ها) حفظ شده است. */
function injectCloseAllButton() {
    /* غیرفعال — دیگر دکمه‌ای تزریق نمی‌شود */
    return true;
}

/* ============================================================
   ✅ v2.7.2 — باکس‌های «الگو» و «شماره و تاریخ» فرم صدور سند:
   چیورن جمع‌شدن (^) — کلیک روی عنوان یا دکمه، بدنهٔ کارت را
   جمع/باز می‌کند؛ وضعیت ذخیره می‌شود (voucherCardCollapsed)
   ============================================================ */
(function injectVoucherCardCollapse() {
    if (document.getElementById('vcard-272-style')) return _bindVoucherCards272();
    var s = document.createElement('style');
    s.id = 'vcard-272-style';
    s.textContent = ''
    + '.vcard-head { display:flex; align-items:center; justify-content:space-between; gap:8px; '
      + 'padding:2px 2px 10px; margin-bottom:10px; border-bottom:1px dashed var(--border); cursor:pointer; user-select:none; }'
    + '.vcard-head-title { font-weight:900; color:var(--primary-dark); font-size:0.92rem; }'
    + '.vcard-toggle { width:34px; height:34px; border-radius:9px; border:1px solid var(--border); '
      + 'background:#f1f5f9; color:var(--primary-dark); font-size:1rem; line-height:1; cursor:pointer; '
      + 'font-family:inherit; display:flex; align-items:center; justify-content:center; transition:all .18s; flex-shrink:0; }'
    + '.vcard-toggle:hover { background:var(--primary-light,#dbeafe); transform:scale(1.06); }'
    + '.card.vcard-collapsed .vcard-toggle { transform:rotate(180deg); }'
    + '.card.vcard-collapsed .vcard-body { display:none !important; }'
    + '.card.vcard-collapsed .vcard-head { border-bottom:none; margin-bottom:0; padding-bottom:2px; }'
    + '.card.vcard-collapsed { padding-bottom:12px; }';
    document.head.appendChild(s);
    return _bindVoucherCards272();
})();

function _bindVoucherCards272() {
    var KEY = 'voucherCardCollapsed';
    var IDS = ['voucher-template-card', 'voucher-head-card'];

    function loadState() {
        var v = DB.load(KEY, {});
        return (v && typeof v === 'object') ? v : {};
    }

    function applyState() {
        var st = loadState();
        IDS.forEach(function (id) {
            /* querySelectorAll — چون تب‌های جدید، کلون صفحه می‌سازند و id تکراری
               به وجود می‌آید، وضعیت روی همهٔ نسخه‌ها اعمال می‌شود */
            Array.prototype.slice.call(document.querySelectorAll('[id="' + id + '"]')).forEach(function (card) {
                card.classList.toggle('vcard-collapsed', !!st[id]);
            });
        });
    }

    document.addEventListener('click', function (e) {
        var tgl = e.target.closest ? (e.target.closest('.vcard-toggle') || e.target.closest('.vcard-head')) : null;
        if (!tgl) return;
        var card = tgl.closest('.card');
        if (!card) return;
        var keyId = null, k;
        for (k = 0; k < IDS.length; k++) {
            if ((card.id || '').indexOf(IDS[k]) === 0) { keyId = IDS[k]; break; }
        }
        if (!keyId) return;
        e.preventDefault();
        e.stopPropagation();
        var willCollapse = !card.classList.contains('vcard-collapsed');
        card.classList.toggle('vcard-collapsed', willCollapse);
        var st = loadState();
        st[keyId] = willCollapse;
        DB.save(KEY, st);
    });

    setTimeout(applyState, 300);
    return true;
}

/* ============================================================
   ✅ v2.8.1 — رفع اشکال بنیادی «صفحهٔ تکراری»:
   قبلاً هر بار باز کردن یک صفحه از منو، کل صفحه با cloneNode(true)
   کلون می‌شد و idهای تکراری به وجود می‌آمد؛ نتیجه اینکه مرورگر
   (getElementById) شروع به برگرداندن «المان اشتباه» می‌کرد و
   جستجوها/فرم‌ها/لیست‌ها به نسخهٔ پنهان صفحه وصل می‌شدند
   (مثلاً جستجوی دفترچه تلفن «کار نمی‌کرد»).
   حالا هر صفحه فقط «یک» نسخهٔ DOM دارد و تب‌ها فقط همان صفحه را
   فعال می‌کنند؛ دادهٔ فرم‌ها هم بین تب‌ها حفظ می‌شود.
   ============================================================ */
function installGoToPageOverride() {
    if (typeof window.goToPage !== 'function' || window._origGoToPage) return false;
    var orig = window.goToPage; window._origGoToPage = orig;
    window.goToPage = function (name, forceNew) {
        if (!name) return;
        if (name === 'home') { var ht = TAB_STATE.tabs.find(function(t) { return t.page === 'home'; }); if (ht) switchToTab(ht.id); return; }

        /* ✅ v2.8.1 — نگهبان دسترسی (قبلاً در override جا مانده بود) */
        if (typeof window.permsCanSee === 'function' && !window.permsCanSee(name)) {
            try {
                var _pt = (typeof window.permsPageTitle === 'function') ? window.permsPageTitle(name) : name;
                showToast('⛔ دسترسی دیدن صفحه «' + _pt + '» برای شما ندارید');
            } catch (e0) {}
            return;
        }

        /* ✅ v2.8.9 — قالب = عنصر ایستای اصلی (با querySelectorAll تا پچ
           getElementById صفحهٔ فعال را ندهد) */
        var origPage = _pageTemplate(name);
        if (!origPage) return;

        /* ✅ v2.8.1 — صفحهٔ اصلی را به حالت عادی برگردان (خودترمیمی
           نسخه‌های قبلی که صفحه به page-template تبدیل شده بود) */
        origPage.classList.remove('page-template');

        /* ✅ v2.8.9 — «هر صفحه = یک تب» هنوز برای ناوبری معمولی برقرار است؛
           اما forceNew (کلیک دوباره روی آیتم منو وقتی همان صفحه فعال است،
           یا دکمهٔ «＋» روی تب) یک «نسخهٔ جدید» باز می‌کند — بازگشت قابلیتِ
           چند-نسخه‌ای به شکل امن (جزئیات در بالای فایل). جستجو بر اساس
           t.page است تا وقتی فقط کلونی از صفحه باز است هم پیدایش شود. */
        var existingTab = TAB_STATE.tabs.find(function(t) { return t.page === name; });
        if (existingTab && !forceNew) {
            if (typeof trackFormUsage === 'function') trackFormUsage(name);
            switchToTab(existingTab.id);
            return;
        }

        /* سقف تب‌ها (جلوگیری از انباشت بی‌رویه) */
        if (TAB_STATE.tabs.length >= TAB_STATE.max) {
            if (typeof showToast === 'function') showToast('⚠️ حداکثر ' + toFa(TAB_STATE.max) + ' تب باز است — اول چند تب را ببندید');
            if (existingTab) switchToTab(existingTab.id);
            return;
        }

        var meta = getPageMeta(name);
        /* ✅ v2.8.1 — شناسهٔ تب یکتا (Date.now() به‌تنهایی در باز شدن
           سریعِ چند صفحه یکسان می‌شد و تب‌ها روی هم می‌افتادند) */
        var newTabId = 'tab_' + uid();
        var domId, pageEl;

        if (!existingTab) {
            /* اولین نسخهٔ صفحه = خودِ عنصر ایستای اصلی (رفتار v2.8.1 دست‌نخورده) */
            pageEl = origPage;
            domId = 'page-' + name;
        } else {
            /* ✅ v2.8.9 — نسخهٔ جدید: کلونِ تمیز از الگوی اصلی + شناسهٔ یکتای
               «page-<name>-<uid>» که پچ getElementById از قبل می‌شناسد؛
               شناسه‌های داخلی کلون با جداسازی DOM هرگز با نسخهٔ دیگری از
               همان صفحه هم‌زمان در document نیستند. */
            pageEl = origPage.cloneNode(true);
            domId = 'page-' + name + '-' + newTabId;
            pageEl.id = domId;
            pageEl.classList.remove('active', 'page-template');
            cleanClonedPage(pageEl);
            try { _clearStaleSearchInputs(pageEl); } catch (eCs) {}
            try {
                pageEl.querySelectorAll('#ra-result, #rt-result, #rc-result, #cf-result, #cfd-result, #ri-result, #rf-result, #rff-result, #dash-grid-container').forEach(function (b) { b.innerHTML = ''; });
            } catch (eRr) {}
        }

        if (name === 'voucher-new') { voucherLines = [{ id: uid(), account: '', details: {}, debit: 0, credit: 0, description: '' }]; currentVoucherStatus = 'draft'; }
        var newTab = { id: newTabId, page: name, domId: domId, title: meta.title, icon: meta.icon, context: null, pageEl: pageEl };
        TAB_STATE.tabs.push(newTab);
        if (typeof trackFormUsage === 'function') trackFormUsage(name);
        switchToTab(newTabId);
    };
    return true;
}

function autoAttachReportHelpers() {
    setTimeout(function () {
        if (typeof makeAllTablesResizable === 'function') makeAllTablesResizable();
        ['cf-table', 'cfd-table', 'rt-table', 'ri-table', 'rf-table', 'rff-table', 'rr-table', 'dc-table', 'turnover-table', 'rc-table'].forEach(function (id) {
            var t = document.getElementById(id); if (!t) return;
            if (typeof applyColVisibility === 'function') applyColVisibility(id);
            if (typeof columnOrders !== 'undefined' && columnOrders[id] && typeof applyColumnOrder === 'function') applyColumnOrder(id);
        });
        if (typeof buildHeaderButtons === 'function') buildHeaderButtons();
        if (typeof attachDatePickers === 'function') attachDatePickers();
        if (typeof attachFilterRowsToAllTables === 'function') attachFilterRowsToAllTables();
        if (typeof buildShareButtons === 'function') buildShareButtons();
    }, 60);
}

function initFormTabs() {
    var tries = 0;
    var interval = setInterval(function () {
        tries++;
        var ok1 = installGoToPageOverride();
        /* ✅ v2.7.2 — دکمه «بستن همه فرم‌ها» حذف شد (درخواست کاربر) */
        var ok2 = true;
        var ok3 = !!ensureTabBar();
        if ((ok1 && ok2 && ok3) || tries > 20) { clearInterval(interval); renderTabs(); }
    }, 300);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(initFormTabs, 500); });
else setTimeout(initFormTabs, 500);

window.TAB_STATE = TAB_STATE;
window.cleanClonedPage = cleanClonedPage;
window.switchToTab = switchToTab;
window.closeTab = closeTab;
window.closeOtherTabs = closeOtherTabs;
window.closeAllTabs = closeAllTabs;
window.autoAttachReportHelpers = autoAttachReportHelpers;
