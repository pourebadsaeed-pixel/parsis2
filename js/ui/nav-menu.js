/* ============================================================
   پارسیس — سیستم منوی کناری ERP (چندسطحی + جابه‌جایی) ✅ v2.7.0
   مسیر: js/ui/nav-menu.js

   ✅ v2.7.0 — بازطراحی کامل منوی کناری به سبک ERPهای روز دنیا:
     • ساختار داده‌محور: منو از پیکربندی (NAV_MENU_GROUPS) ساخته می‌شود
     • گروه‌بندی جدید: عمومی (ادغام اطلاعات اولیه + اطلاعات پایه + امنیت)،
       خزانه (+ مدیریت نقدینگی)، برنامه‌ریزی (تقویم + یادداشت) و…
     • جابه‌جایی گروه‌ها و آیتم‌ها با کشیدن و رها کردن (Drag & Drop)
       — هم در شاخهٔ اصلی و هم در زیرشاخه‌ها؛ ترتیب ذخیره می‌شود
     • آیکون‌های رنگی مربعی به سبک ERP + خطوط جداکننده + تورفتگی
     • حفظ وضعیت باز/بستهٔ گروه‌ها (navMenuCollapsed)
   ذخیره: 'navMenuOrder' (ترتیب) و 'navMenuCollapsed' (وضعیت گروه‌ها)
   سازگاری: همان کلاس‌های nav-group / nav-group-title / nav-group-items
   را نگه می‌دارد تا جستجو، پرکاربردها، بستن/باز کردن همه و ناوبری
   فعلی بدون تغییر کار کنند.
   ============================================================ */
'use strict';

/* ---------- پیکربندی منو ---------- */
/* هر آیتم: { page, tab?, preset?, icon, color, label, extraHtml? }
   کلید پایدار آیتم = page|tab|preset  (برای ذخیرهٔ ترتیب) */

var NAV_MENU_GROUPS = [
    /* ✅ v2.8.0 — ساختار درختی الگوی راهکاران:
       «فهرست‌ها» ← «اطلاعات پایه»، حذف کامل «عملیات»،
       حسابداری ← «دفتر مالی»، اقلام پایهٔ بانک/صندوق ← خزانه،
       تسهیلات مالی زیربخش خزانه، دفترچه تلفن ← برنامه‌ریزی،
       ایجادها زیرمجموعهٔ فهرست خودشان (children) */
    {
        id: 'general', icon: '🗂', color: '#3b82f6', title: 'عمومی',
        secs: [
            { id: 'base', label: 'اطلاعات پایه', icon: 'ℹ️', color: '#0891b2', subLabel: 'فهرست‌ها' },
            { id: 'security', label: 'امنیت', icon: '🛡️', color: '#22c55e', subLabel: 'فهرست‌ها' }
        ],
        items: [
            { page: 'language', icon: '🌐', color: '#0ea5e9', label: 'زبان', list: true, sec: 'base' },
            { page: 'account-types', icon: '📑', color: '#6366f1', label: 'لیست نوع حساب', list: true, sec: 'base' },
            { page: 'currency', icon: '💱', color: '#8b5cf6', label: 'ارز و واحد پول', list: true, sec: 'base' },
            { page: 'persons', tab: 'persons-list', icon: '👥', color: '#3b82f6', label: 'فهرست اشخاص', list: true, sec: 'base' },
            { page: 'companies', tab: 'comp-list', icon: '🏢', color: '#6366f1', label: 'فهرست شرکت‌ها', list: true, sec: 'base' },
            { page: 'projects', tab: 'proj-list', icon: '📁', color: '#a855f7', label: 'فهرست پروژه‌ها', list: true, sec: 'base' },
            { page: 'persons', tab: 'persons-add', icon: '➕', color: '#06b6d4', label: 'ایجاد شخص', sec: 'base' },
            { page: 'companies', tab: 'comp-add', icon: '➕', color: '#8b5cf6', label: 'ایجاد شرکت', sec: 'base' },
            { page: 'projects', tab: 'proj-add', icon: '➕', color: '#d946ef', label: 'ایجاد پروژه', sec: 'base' },
            { page: 'users', tab: 'users-list', icon: '👤', color: '#3b82f6', label: 'فهرست کاربران', list: true, sec: 'security' },
            { page: 'sec-groups', tab: 'sg-list', icon: '👥', color: '#8b5cf6', label: 'فهرست گروه‌های کاربری', list: true, sec: 'security' },
            { page: 'sec-perms', icon: '🔐', color: '#d97706', label: 'حقوق دسترسی', sec: 'security' },
            { page: 'sec-limits', icon: '🚫', color: '#dc2626', label: 'محدودیت حقوق دسترسی', sec: 'security' },
            { page: 'users', tab: 'users-add', icon: '➕', color: '#2563eb', label: 'ایجاد کاربر', sec: 'security' },
            { page: 'sec-groups', tab: 'sg-add', icon: '➕', color: '#7c3aed', label: 'ایجاد گروه کاربری', sec: 'security' }
        ]
    },
    {
        id: 'ledger', icon: '📝', color: '#f59e0b', title: 'دفتر مالی',
        secs: [ { id: 'docs', label: 'اسناد حسابداری', icon: '📄', color: '#d97706', subLabel: 'فهرست‌ها' }, { id: 'base', label: 'اطلاعات پایه', icon: '📋', color: '#0891b2', subLabel: 'فهرست‌ها' }, { id: 'tools', label: 'ابزارها', icon: '🧰', color: '#0d9488' }, { id: 'rep', label: 'گزارش‌ها', icon: '📊', color: '#6366f1' } ],
        items: [
            { page: 'voucher-list', icon: '📄', color: '#d97706', label: 'فهرست اسناد حسابداری', list: true, sec: 'docs' },
            { page: 'voucher-new',  icon: '✏️', color: '#dc2626', label: 'صدور سند حسابداری', sec: 'docs' },
            { page: 'templates', tab: 'tpl-list', icon: '🧩', color: '#f59e0b', label: 'فهرست الگوهای سند', list: true, sec: 'base' },
            { page: 'fiscal', tab: 'fiscal-list', icon: '📅', color: '#f97316', label: 'فهرست دوره‌های مالی', list: true, sec: 'base' },
            { page: 'templates', tab: 'tpl-add', icon: '➕', color: '#f97316', label: 'ایجاد الگوی سند', sec: 'base' },
            { page: 'fiscal', tab: 'fiscal-add', icon: '➕', color: '#22c55e', label: 'ایجاد دوره مالی', sec: 'base' },
            { page: 'templates', tab: 'desc-list', icon: '💬', color: '#eab308', label: 'شرح‌های استاندارد', sec: 'base' },
            { page: 'chart-define',        icon: '✏️', color: '#ef4444', label: 'تعریف حساب‌ها', sec: 'base' },
            { page: 'sms', icon: '📱', color: '#22c55e', label: 'پیامک بانکی', sec: 'tools',
              extraHtml: ' <span class="nav-badge hidden" id="sms-nav-badge">۰</span>' },
            { page: 'dashboard',            icon: '🎯', color: '#0891b2', label: 'داشبورد مالی', sec: 'rep' },
            { page: 'report-cashflow',      icon: '💵', color: '#059669', label: 'پیش‌بینی روزانه نقدینگی', sec: 'rep' },
            { page: 'report-cashflow-desc', icon: '💸', color: '#dc2626', label: 'گردش وجه نقد', sec: 'rep' },
            { page: 'report-account',      icon: '📒', color: '#3b82f6', label: 'مرور حساب‌ها', sec: 'rep' },
            { page: 'report-trial',        icon: '⚖️', color: '#7c3aed', label: 'تراز آزمایشی', sec: 'rep' },
            { page: 'report-incomplete',   icon: '🔍', color: '#f59e0b', label: 'تراکنش‌های تکمیل نشده', sec: 'rep' },
            { page: 'report-compare',      icon: '📈', color: '#16a34a', label: 'گزارش مقایسه‌ای', sec: 'rep' },
            { page: 'report-ledger',       icon: '📚', color: '#4f46e5', label: 'گزارش دفاتر', sec: 'rep' }
        ]
    },
    {
        id: 'treasury', icon: '💧', color: '#14b8a6', title: 'خزانه',
        secs: [ { id: 'pay', label: 'دریافت و پرداخت', icon: '💳', color: '#0d9488', subLabel: 'فهرست‌ها' }, { id: 'fac', label: 'تسهیلات مالی', icon: '🏦', color: '#0891b2', subLabel: 'فهرست‌ها' }, { id: 'base', label: 'اطلاعات پایه', icon: '📋', color: '#0891b2', subLabel: 'فهرست‌ها' }, { id: 'plan', label: 'برآوردها', icon: '🧮', color: '#d97706' }, { id: 'rep', label: 'گزارش‌های خزانه', icon: '📊', color: '#6366f1' } ],
        items: [
            { page: 'treasury', tab: 'tr-list', icon: '📄', color: '#0d9488', label: 'فهرست دریافت و پرداخت', list: true, sec: 'pay' },
            { page: 'treasury', tab: 'tr-add', preset: 'in',  icon: '📥', color: '#059669', label: 'ثبت دریافت', sec: 'pay' },
            { page: 'treasury', tab: 'tr-add', preset: 'out', icon: '📤', color: '#dc2626', label: 'ثبت پرداخت', sec: 'pay' },
            { page: 'facilities', tab: 'fac-list', icon: '🏦', color: '#0891b2', label: 'فهرست تسهیلات', list: true, sec: 'fac' },
            { page: 'facilities', tab: 'fac-add',  icon: '➕', color: '#06b6d4', label: 'ایجاد تسهیلات', sec: 'fac' },
            { page: 'bank-types',          icon: '🏦', color: '#f59e0b', label: 'انواع حساب بانکی', list: true, sec: 'base' },
            { page: 'cash-types',          icon: '💰', color: '#10b981', label: 'انواع صندوق', list: true, sec: 'base' },
            /* ✅ v2.8.10 — ابزار تبدیل کارت/حساب/شبا برای همهٔ بانک‌ها */
            { page: 'sheba-convert',       icon: '🔄', color: '#0ea5e9', label: 'عملیات تبدیل شبا', sec: 'base' },
            { page: 'bank-accounts', tab: 'ba-list', icon: '🏦', color: '#f59e0b', label: 'فهرست حساب‌های بانکی', list: true, sec: 'base',
              children: [
                { page: 'bank-accounts', tab: 'ba-add', icon: '➕', color: '#f97316', label: 'ایجاد حساب بانکی' }
              ] },
            { page: 'cash-boxes', tab: 'cb-list', icon: '💰', color: '#10b981', label: 'فهرست صندوق‌ها', list: true, sec: 'base',
              children: [
                { page: 'cash-boxes', tab: 'cb-add', icon: '➕', color: '#22c55e', label: 'ایجاد صندوق' }
              ] },
            { page: 'estimate-daily',   icon: '📝', color: '#f59e0b', label: 'برآورد هزینه‌های روزانه', sec: 'plan' },
            { page: 'cashflow-sources', icon: '📌', color: '#f97316', label: 'برآورد منابع دریافتنی', sec: 'plan' },
            { page: 'report-facility',      icon: '🏦', color: '#0891b2', label: 'خلاصه تسهیلات', sec: 'rep' },
            { page: 'report-facility-full', icon: '📊', color: '#06b6d4', label: 'گزارش جامع تسهیلات', sec: 'rep' }
        ]
    },
    {
        id: 'planning', icon: '🗓', color: '#8b5cf6', title: 'برنامه‌ریزی',
        secs: [ { id: 'tools', label: 'ابزارها', icon: '🧰', color: '#8b5cf6' } ],
        items: [
            { page: 'jalali-calendar', icon: '📅', color: '#8b5cf6', label: 'مدیریت تقویم', sec: 'tools' },
            /* ✅ v2.8.0 — دفترچه تلفن از عمومی به برنامه‌ریزی منتقل شد */
            { page: 'phonebook', icon: '📞', color: '#14b8a6', label: 'دفترچه تلفن', sec: 'tools' },
            { page: 'notes', icon: '📔', color: '#a855f7', label: 'دفترچه یادداشت', sec: 'tools' },
            { page: 'calculator', icon: '🧮', color: '#0ea5e9', label: 'ماشین‌حساب حرفه‌ای', sec: 'tools' }
        ]
    },
    {
        id: 'assets', icon: '🏗', color: '#e11d48', title: 'اموال',
        secs: [ { id: 'assets', label: 'اموال', icon: '🏗️', color: '#e11d48', subLabel: 'فهرست‌ها' } ],
        items: [
            { page: 'assets', tab: 'as-list', icon: '📋', color: '#e11d48', label: 'فهرست اموال', list: true, sec: 'assets' },
            { page: 'assets', tab: 'as-add',  icon: '➕', color: '#f43f5e', label: 'ثبت دارایی', sec: 'assets' }
        ]
    },
    {
        id: 'purchase', icon: '🛒', color: '#059669', title: 'خرید و انبار',
        secs: [ { id: 'buy', label: 'خرید', icon: '🛒', color: '#059669', subLabel: 'فهرست‌ها' }, { id: 'store', label: 'انبار', icon: '📦', color: '#2563eb', subLabel: 'فهرست‌ها' }, { id: 'rep', label: 'گزارش‌ها و تنظیمات', icon: '📊', color: '#6366f1' } ],
        items: [
            { page: 'purchase-req',      icon: '📝', color: '#059669', label: 'درخواست خرید', list: true, sec: 'buy' },
            { page: 'purchase-orders',   icon: '🧾', color: '#047857', label: 'سفارش خرید', list: true, sec: 'buy' },
            { page: 'purchase-invoices', icon: '📄', color: '#065f46', label: 'فاکتور خرید', list: true, sec: 'buy' },
            { page: 'purchase-returns',  icon: '↩️', color: '#dc2626', label: 'برگشت از خرید', list: true, sec: 'buy' },
            { page: 'inventory-items',  icon: '📦', color: '#2563eb', label: 'کالاها', list: true, sec: 'store' },
            { page: 'stock-requests',   icon: '📋', color: '#0891b2', label: 'درخواست کالا', list: true, sec: 'store' },
            { page: 'inventory-moves',  icon: '🔄', color: '#d97706', label: 'رسید و حواله انبار', list: true, sec: 'store' },
            { page: 'stock-card',       icon: '📚', color: '#4f46e5', label: 'کارت موجودی', list: true, sec: 'store' },
            { page: 'stock-valuation',  icon: '💰', color: '#16a34a', label: 'ارزش‌گذاری و قیمت‌گذاری', list: true, sec: 'store' },
            { page: 'purchase-reports',  icon: '📊', color: '#7c3aed', label: 'گزارش‌های خرید', sec: 'rep' },
            { page: 'purchase-settings', icon: '⚙️', color: '#64748b', label: 'اتصال به حسابداری', sec: 'rep' }
        ]
    },
    {
        id: 'sales', icon: '🛍', color: '#6366f1', title: 'فروش',
        secs: [ { id: 'invoices', label: 'فاکتورها', icon: '🧾', color: '#4f46e5', subLabel: 'فهرست‌ها' } ],
        items: [
            { page: 'sales', tab: 'si-list', icon: '📄', color: '#4f46e5', label: 'فهرست فاکتورها', list: true, sec: 'invoices' },
            { page: 'sales', tab: 'si-add',  icon: '➕', color: '#4338ca', label: 'صدور فاکتور', sec: 'invoices' }
        ]
    }
];

/* ✅ v2.8.0 — مهاجرت چیدمان: با تغییر ساختار منو، ترتیب/وضعیت ذخیره‌شدهٔ قدیمی
   به‌صورت امن بازنشانی می‌شود (یک‌بار — با کلید navMenuVer) */
(function navMenu280Migrate() {
    try {
        var v = DB.load('navMenuVer', 0);
        if (!v || v < 3) {
            DB.save('navMenuOrder',    { groups: [], items: {} });
            DB.save('navMenuCollapsed', {});
            DB.save('navSecCollapsed',  {});
            DB.save('navSubCollapsed',  {});
            DB.save('navMenuVer', 3);
        }
    } catch (eM280) { /* DB هنوز آماده نیست — در اجرای بعدی دوباره تلاش می‌شود */ }
})();

/* ---------- ابزار ---------- */

function _navItemKey(it) {
    return [it.page, it.tab || '', it.preset || ''].join('|');
}

function _navLoadOrder() {
    var o = DB.load('navMenuOrder', {});
    if (!o || typeof o !== 'object') o = {};
    if (!Array.isArray(o.groups)) o.groups = [];
    if (!o.items || typeof o.items !== 'object') o.items = {};
    return o;
}

function _navLoadCollapsed() {
    var c = DB.load('navMenuCollapsed', {});
    if (!c || typeof c !== 'object') return {};
    return c;
}

/* ✅ v2.7.2 — وضعیت جمع‌شدگی زیرشاخه‌ها (فهرست‌ها / عملیات / ابزارها / ...) */
function _navLoadSecCollapsed() {
    var c = DB.load('navSecCollapsed', {});
    if (!c || typeof c !== 'object') return {};
    return c;
}

function _navSaveSecCollapsed(c) {
    DB.save('navSecCollapsed', c || {});
}

/* ✅ v2.8.0 — وضعیت جمع‌شدگی زیرمجموعه‌های درختی (ایجادها زیر فهرست‌ها) */
function _navLoadSubCollapsed() {
    var c = DB.load('navSubCollapsed', {});
    if (!c || typeof c !== 'object') return {};
    return c;
}

function _navSaveSubCollapsed(c) {
    DB.save('navSubCollapsed', c || {});
}

function _navSubKey(tree) {
    var gEl = tree ? tree.closest('.nav-group') : null;
    return (gEl ? gEl.getAttribute('data-nav-group') : '') + ':' + (tree ? tree.getAttribute('data-nav-sub') : '');
}

function _navApplySubState(tree, collapsed) {
    if (!tree) return;
    /* ✅ v2.8.9 — فرزند مستقیم (نه عمقی) تا درخت‌های تو در تو هم درست جمع شوند */
    var kids = _navDirectChildren(tree, 'nav-sub-children')[0];
    if (kids) kids.classList.toggle('sub-collapsed', !!collapsed);
    var btn = _navDirectChildren(tree, 'nav-sub-btn')[0];
    if (btn) btn.classList.toggle('sub-open', !collapsed);
}

/* باز/بسته کردن یک زیرمجموعه + ذخیره */
function _navToggleSubTree(tree) {
    if (!tree) return;
    var kids = _navDirectChildren(tree, 'nav-sub-children')[0];
    var willCollapse = kids ? !kids.classList.contains('sub-collapsed') : true;
    _navApplySubState(tree, willCollapse);
    var c = _navLoadSubCollapsed();
    c[_navSubKey(tree)] = willCollapse;
    _navSaveSubCollapsed(c);
}

/* ✅ v2.7.2 — قفل ترتیب منو: وقتی فعال باشد جابه‌جایی با کشیدن ممکن نیست
   (پیش‌فرض: قفل — تا جابه‌جایی تصادفی آیتم‌ها اتفاق نیفتد) */
function navIsLocked() {
    return DB.load('navMenuLocked', true) !== false;
}

function navSetLocked(v) {
    DB.save('navMenuLocked', !!v);
    document.body.classList.toggle('nav-order-locked', !!v);
    var btn = document.getElementById('nav-lock-order');
    if (btn) {
        btn.innerHTML = v ? '🔒 ترتیب قفل است' : '🔓 ترتیب آزاد است';
        btn.title = v ? 'قفل فعال است — برای جابه‌جایی منو کلیک کنید' : 'جابه‌جایی آزاد است — برای قفل‌کردن کلیک کنید';
        btn.classList.toggle('mini-btn-active', !!v);
    }
}

/* عنوان سایدبار: نام برنامه + نسخه در پرانتز */
function navSetSidebarTitle() {
    var el = document.getElementById('sidebar-app-title');
    if (!el) return;
    var ver = (typeof APP_VERSION !== 'undefined') ? APP_VERSION : '';
    var name = (typeof APP_NAME !== 'undefined') ? APP_NAME : 'پارسیس';
    el.textContent = name + (ver ? ' (' + toFa(ver) + ')' : '');
}

/* ---------- ساخت منو ---------- */

function buildNavMenu() {
    var nav = document.getElementById('sidebar-nav');
    if (!nav) return;

    var order = _navLoadOrder();
    var collapsed = _navLoadCollapsed();

    /* ایندکس پیکربندی‌ها */
    var cfgById = {};
    var allItems = {};
    NAV_MENU_GROUPS.forEach(function (g) {
        cfgById[g.id] = g;
        (g.items || []).forEach(function (it) { allItems[_navItemKey(it)] = it; });
    });

    /* ترتیب گروه‌ها: ذخیره‌شده + گروه‌های جدید در انتها */
    var groupIds = order.groups.filter(function (id) { return !!cfgById[id]; });
    NAV_MENU_GROUPS.forEach(function (g) {
        if (groupIds.indexOf(g.id) === -1) groupIds.push(g.id);
    });

    /* آیتم‌های تخصیص‌یافته در ترتیب ذخیره‌شده */
    var assigned = {};
    groupIds.forEach(function (gid) {
        (order.items[gid] || []).forEach(function (k) { assigned[k] = gid; });
    });

    /* پاک‌سازی گروه‌های ساخته‌شدهٔ قبلی (گروه پرکاربرد دست‌نخورده می‌ماند) */
    Array.prototype.slice.call(nav.querySelectorAll('.nav-group[data-nav-group]')).forEach(function (el) {
        el.remove();
    });

    var frag = document.createDocumentFragment();

    groupIds.forEach(function (gid) {
        var g = cfgById[gid];

        var list = [];
        (order.items[gid] || []).forEach(function (k) {
            if (allItems[k]) list.push(allItems[k]);
        });
        (g.items || []).forEach(function (it) {
            var k = _navItemKey(it);
            if (!assigned[k]) list.push(it); /* آیتم جدید/باقی‌مانده در انتها */
        });

        /* برچسب بخش‌های داخل گروه («فهرست‌ها» / «عملیات» / ...) — ✅ v2.7.1 */
        var secsMap = {};
        var secsSubMap = {};
        (g.secs || []).forEach(function (s) {
            secsMap[s.id] = s.label;
            if (s.subLabel) secsSubMap[s.id] = s.subLabel;
        });

        var groupEl = document.createElement('div');
        groupEl.className = 'nav-group' + (collapsed[gid] ? ' collapsed' : '');
        groupEl.setAttribute('data-nav-group', gid);

        var head = document.createElement('div');
        head.className = 'nav-group-head';
        head.innerHTML =
            '<span class="nav-drag" data-drag="group" title="جابه‌جایی گروه">⋮⋮</span>' +
            '<button type="button" class="nav-group-title">' +
                '<span class="nav-g-ico" style="background:' + g.color + '">' + g.icon + '</span>' +
                '<span class="nav-item-label">' + esc(g.title) + '</span>' +
                '<span class="caret">▾</span>' +
            '</button>';
        groupEl.appendChild(head);

        var itemsBox = document.createElement('div');
        itemsBox.className = 'nav-group-items';

        /* ✅ v2.7.2 — وضعیت جمع‌شدگی زیرشاخه‌ها */
        var secCollapsed = _navLoadSecCollapsed();
        /* ✅ v2.8.0 — وضعیت جمع‌شدگی زیرمجموعه‌های درختی */
        var subCollapsed = _navLoadSubCollapsed();

        var lastSec = null;
        var lastListSec = null;
        var listCollapsed = DB.load('navListCollapsed', {}) || {};
        var seenKeys = {};
        list = list.filter(function (it) { var k = _navItemKey(it); if (seenKeys[k]) return false; seenKeys[k] = true; return true; });
        /* گروه‌بندی قطعی: آیتم‌های هر بخش کنار هم و فهرست‌ها پیش از فرم‌های عملیاتی.
           ترتیب سفارشی داخل هر بخش حفظ می‌شود، اما بخش‌ها دیگر در هم نمی‌آمیزند. */
        var secRank = {};
        (g.secs || []).forEach(function (s, i) { secRank[s.id] = i; });
        list = list.map(function (it, index) { return { item: it, index: index }; })
            .sort(function (a, b) {
                var ar = Object.prototype.hasOwnProperty.call(secRank, a.item.sec) ? secRank[a.item.sec] : 999;
                var br = Object.prototype.hasOwnProperty.call(secRank, b.item.sec) ? secRank[b.item.sec] : 999;
                if (ar !== br) return ar - br;
                if (!!a.item.list !== !!b.item.list) return a.item.list ? -1 : 1;
                return a.index - b.index;
            }).map(function (x) { return x.item; });
        list.forEach(function (it) {
            /* ✅ v2.7.1 — درخواست کاربر: «فهرست‌ها در یک بخش و عملیات زیر بخش کلی
               فهرست‌ها» — هر گروه به بخش‌های کوچکِ نام‌دار تقسیم می‌شود */
            var sec = it.sec || null;
            if (sec && secsMap[sec] && sec !== lastSec) {
                var lb = document.createElement('button');
                lb.type = 'button';
                lb.className = 'nav-sec-label' + (secCollapsed[gid + ':' + sec] ? ' sec-collapsed' : '');
                lb.setAttribute('data-nav-sec', sec);
                lb.setAttribute('data-nav-group-sec', gid + ':' + sec);
                lb.title = 'باز/بسته کردن «' + secsMap[sec] + '»';
                var secCfg = (g.secs || []).filter(function (s) { return s.id === sec; })[0] || {};
                lb.innerHTML =
                    '<span class="nav-sec-ico" style="background:' + (secCfg.color || '#64748b') + '">' + (secCfg.icon || '•') + '</span>' +
                    '<span class="nav-sec-txt">' + esc(secsMap[sec]) + '</span>' +
                    '<span class="nav-sec-caret">▾</span>';
                itemsBox.appendChild(lb);
                lastListSec = null;
            }
            if (sec && it.list && secsSubMap[sec] && lastListSec !== sec) {
                var listKey = gid + ':' + sec;
                var listHead = document.createElement('button');
                listHead.type = 'button';
                listHead.className = 'nav-list-label' + (listCollapsed[listKey] ? ' list-collapsed' : '');
                listHead.setAttribute('data-nav-list-sec', sec);
                listHead.setAttribute('data-nav-sec', sec);
                listHead.setAttribute('data-nav-group-list', listKey);
                listHead.setAttribute('data-sec', sec);
                listHead.setAttribute('data-list-sec', sec);
                listHead.innerHTML = '<span class="nav-list-txt">' + esc(secsSubMap[sec]) + '</span><span class="nav-list-caret">▾</span>';
                listHead.title = 'باز/بسته کردن ' + secsSubMap[sec];
                itemsBox.appendChild(listHead);
                lastListSec = sec;
            }
            if (sec) lastSec = sec;

            /* ✅ v2.8.0 — آیتم‌های دارای children به‌صورت درخت رندر می‌شوند:
               دکمهٔ فهرست (ناوبری) + زیرمجموعهٔ تاشو (ایجادها) */
            var hasKids = Array.isArray(it.children) && it.children.length > 0;

            if (hasKids) {
                var tree = document.createElement('div');
                tree.className = 'nav-sub-tree' + ((sec && secCollapsed[gid + ':' + sec]) ? ' nav-sec-hidden' : '');
                tree.setAttribute('data-nav-sub', _navItemKey(it));
                if (sec) tree.setAttribute('data-sec', sec);
                if (it.list && sec) tree.setAttribute('data-list-sec', sec);
                if (it.list && sec && listCollapsed[gid + ':' + sec]) tree.classList.add('nav-list-hidden');

                var nb = document.createElement('button');
                nb.type = 'button';
                nb.className = 'nav-item-btn nav-sub-btn';
                nb.setAttribute('data-page', it.page);
                nb.setAttribute('data-nav-key', _navItemKey(it));
                if (it.tab) nb.setAttribute('data-tab', it.tab);
                if (it.preset) nb.setAttribute('data-preset', it.preset);
                nb.innerHTML =
                    '<span class="nav-ico" style="background:' + it.color + '">' + it.icon + '</span>' +
                    '<span class="nav-item-label">' + esc(it.label) + '</span>' +
                    (it.extraHtml || '') +
                    '<span class="nav-sub-caret" title="باز/بسته کردن">▾</span>';
                tree.appendChild(nb);

                var sKey = gid + ':' + _navItemKey(it);
                var kidsOpen = !subCollapsed[sKey];
                if (kidsOpen) nb.classList.add('sub-open');

                var kids = document.createElement('div');
                kids.className = 'nav-sub-children' + (kidsOpen ? '' : ' sub-collapsed');
                it.children.forEach(function (c) {
                    var cb = document.createElement('button');
                    cb.type = 'button';
                    cb.className = 'nav-item-btn nav-sub-child';
                    cb.setAttribute('data-page', c.page);
                    cb.setAttribute('data-nav-key', _navItemKey(c));
                    if (c.tab) cb.setAttribute('data-tab', c.tab);
                    if (c.preset) cb.setAttribute('data-preset', c.preset);
                    cb.innerHTML =
                        '<span class="nav-ico" style="background:' + c.color + '">' + c.icon + '</span>' +
                        '<span class="nav-item-label">' + esc(c.label) + '</span>' +
                        (c.extraHtml || '');
                    kids.appendChild(cb);
                });
                tree.appendChild(kids);
                itemsBox.appendChild(tree);
            } else {
                var b = document.createElement('button');
                b.type = 'button';
                b.className = 'nav-item-btn' + ((sec && secCollapsed[gid + ':' + sec]) ? ' nav-sec-hidden' : '') + ((it.list && sec && listCollapsed[gid + ':' + sec]) ? ' nav-list-hidden' : '');
                b.setAttribute('data-page', it.page);
                b.setAttribute('data-nav-key', _navItemKey(it));
                if (it.tab) b.setAttribute('data-tab', it.tab);
                if (it.preset) b.setAttribute('data-preset', it.preset);
                if (sec) b.setAttribute('data-sec', sec);
                if (it.list && sec) b.setAttribute('data-list-sec', sec);
                b.innerHTML =
                    '<span class="nav-drag" data-drag="item" title="جابه‌جایی">⋮⋮</span>' +
                    '<span class="nav-ico" style="background:' + it.color + '">' + it.icon + '</span>' +
                    '<span class="nav-item-label">' + esc(it.label) + '</span>' +
                    (it.extraHtml || '');
                itemsBox.appendChild(b);
            }
        });

        groupEl.appendChild(itemsBox);
        frag.appendChild(groupEl);
    });

    nav.appendChild(frag);
    navApplyGroupVisibility();
    navSetSidebarTitle();

    /* ✅ v2.8.3 — بعد از بازسازی منو، جستجوی فعالِ باکسِ جستجو دوباره
       اعمال می‌شود: قبلاً متن جستجو می‌مانست ولی فیلتر می‌پرید و همهٔ
       آیتم‌ها (حتی نامطابق‌ها) دیده می‌شدند (گزارش کاربر روی v2.8.2) */
    try {
        if (window.applySidebarSearch) window.applySidebarSearch();
    } catch (eNavSearch) { /* بی‌خطر — جستجو اختیاری است */ }

    /* ✅ v2.7.2 — همگام‌سازی وضعیت قفل با دکمه و بدنه */
    navSetLocked(navIsLocked());

    /* ✅ v2.7.1 — خودترمیمی: اگر به هر دلیل هیچ گروهی رندر نشد (دادهٔ خراب و...)
       ترتیب ذخیره‌شده کنار گذاشته می‌شود و منو یک بار دیگر از پیکربندی پیش‌فرض
       ساخته می‌شود (با گارد حلقهٔ بی‌نهایت) */
    if (nav.querySelectorAll('.nav-group[data-nav-group]').length === 0 && NAV_MENU_GROUPS.length > 0
        && !buildNavMenu._healed) {
        buildNavMenu._healed = true;
        try { DB.save('navMenuOrder', { groups: [], items: {} }); } catch (eSh) {}
        try { DB.save('navMenuCollapsed', {}); } catch (eSh2) {}
        try { buildNavMenu(); } catch (eSh3) {}
    }
}

/* ذخیرهٔ ترتیب از DOM فعلی */
function _navSaveOrderFromDOM() {
    var nav = document.getElementById('sidebar-nav');
    if (!nav) return;
    var order = { groups: [], items: {} };
    Array.prototype.slice.call(nav.querySelectorAll('.nav-group[data-nav-group]')).forEach(function (gEl) {
        var gid = gEl.getAttribute('data-nav-group');
        order.groups.push(gid);
        var keys = [];
        var box = gEl.querySelector('.nav-group-items');
        if (box) {
            /* ✅ v2.8.0 — فقط ردیف‌های سطح بالا (آیتم ساده یا درختِ زیرمجموعه)؛
               ترتیب فرزندانِ درخت ثابت است و در DOM داخل والدش می‌ماند */
            Array.prototype.slice.call(box.children).forEach(function (ch) {
                if (ch.classList && ch.classList.contains('nav-item-btn')) keys.push(ch.getAttribute('data-nav-key'));
                else if (ch.classList && ch.classList.contains('nav-sub-tree')) keys.push(ch.getAttribute('data-nav-sub'));
            });
        }
        order.items[gid] = keys;
    });
    DB.save('navMenuOrder', order);
}

/* ذخیرهٔ وضعیت باز/بستهٔ گروه‌ها از DOM */
function _navSaveCollapsedFromDOM() {
    var nav = document.getElementById('sidebar-nav');
    if (!nav) return;
    var c = {};
    Array.prototype.slice.call(nav.querySelectorAll('.nav-group[data-nav-group]')).forEach(function (gEl) {
        c[gEl.getAttribute('data-nav-group')] = gEl.classList.contains('collapsed');
    });
    DB.save('navMenuCollapsed', c);
    /* ✅ v2.8.9 — وضعیت برچسب بخش‌ها و زیرمجموعه‌های درختی هم ذخیره می‌شود تا
       «باز/بستن همه» بعد از بازسازی منو (ری‌استارت، تغییر زبان و...) پایدار بماند؛
       قبلاً فقط گروه‌ها ذخیره می‌شدند و زیرشاخه‌های درختی دوباره باز می‌آمدند. */
    try { _navSaveSecAndSubFromDOM(nav); } catch (eNavSave) {}
}

/* ✅ v2.8.9 — استخراج وضعیت sec/sub از DOM و ذخیره (navSecCollapsed + navSubCollapsed) */
function _navSaveSecAndSubFromDOM(nav) {
    var secs = {}, subs = {};
    Array.prototype.slice.call((nav || document.getElementById('sidebar-nav')).querySelectorAll('.nav-group[data-nav-group]')).forEach(function (gEl) {
        var gid = gEl.getAttribute('data-nav-group') || '';
        gEl.querySelectorAll('.nav-sec-label').forEach(function (lb) {
            var k = lb.getAttribute('data-nav-group-sec');
            if (k) secs[k] = lb.classList.contains('sec-collapsed');
        });
        gEl.querySelectorAll('.nav-sub-tree').forEach(function (t) {
            var k = _navSubKey(t);
            var kids = _navDirectChildren(t, 'nav-sub-children')[0];
            if (kids) subs[k] = kids.classList.contains('sub-collapsed');
        });
    });
    DB.save('navSecCollapsed', secs);
    DB.save('navSubCollapsed', subs);
}

/* ✅ v2.8.9 — فرزندانِ مستقیمِ یک درخت با کلاس مشخص (برای درخت‌های تو در تو
   هم درست کار می‌کند؛ querySelector ساده در تو در تو اولین نتیجهٔ عمقی را
   می‌داد که ممکن بود متعلق به زیردرخت باشد نه خودِ درخت). */
function _navDirectChildren(el, cls) {
    var out = [];
    if (!el || !el.children) return out;
    Array.prototype.slice.call(el.children).forEach(function (ch) {
        if (ch.classList && ch.classList.contains(cls)) out.push(ch);
    });
    return out;
}

/* بازنشانی ترتیب به حالت پیش‌فرض */
function navResetOrder() {
    if (!confirm('ترتیب منو به حالت پیش‌فرض بازگردانده شود؟')) return;
    DB.save('navMenuOrder', { groups: [], items: {} });
    DB.save('navMenuCollapsed', {});
    DB.save('navSecCollapsed', {}); /* ✅ v2.7.2 — زیرشاخه‌ها هم باز شود */
    buildNavMenu();
    /* ✅ v2.7.1 — اگر بازسازی اول کامل نشده بود، یک بار دیگر با تاخیر تلاش می‌شود */
    setTimeout(function () {
        try {
            var nav = document.getElementById('sidebar-nav');
            if (nav && nav.querySelectorAll('.nav-group[data-nav-group]').length === 0) buildNavMenu();
        } catch (eR) {}
    }, 250);
    showToast('✅ ترتیب منو بازنشانی شد');
}

/* ============================================================
   جابه‌جایی با کشیدن و رها کردن (Pointer Events — موبایل + دسکتاپ)
   ============================================================ */

var _navDrag = null;        /* وضعیت درگ جاری */
var _navClickSuppress = false;

function _navDropLine() {
    var nav = document.getElementById('sidebar-nav');
    if (!nav) return null;
    var line = nav.querySelector('.nav-drop-line');
    if (!line) {
        line = document.createElement('div');
        line.className = 'nav-drop-line';
        nav.appendChild(line);
    }
    return line;
}

function _navShowLineAt(y) {
    var line = _navDropLine();
    if (!line) return;
    line.style.display = 'block';
    line.style.top = (y - 4) + 'px';
}

function _navHideLine() {
    var nav = document.getElementById('sidebar-nav');
    if (!nav) return;
    var line = nav.querySelector('.nav-drop-line');
    if (line) line.style.display = 'none';
}

/* محل درج بر اساس موقعیت عمودی — targets = آرایه‌ای از {el, y} */
function _navFindInsertion(cands, y) {
    if (!cands.length) return { before: null };
    for (var i = 0; i < cands.length; i++) {
        if (y < cands[i].mid) return { before: cands[i].el };
    }
    return { before: null }; /* بعد از آخری */
}

function _navVisibleGroupEls() {
    var nav = document.getElementById('sidebar-nav');
    if (!nav) return [];
    return Array.prototype.slice.call(nav.querySelectorAll('.nav-group[data-nav-group]')).filter(function (g) {
        return g.offsetParent !== null; /* قابل مشاهده */
    });
}

/* موقعیت‌های مجاز درج آیتم: همهٔ دکمه‌های آیتم در گروه‌های باز */
function _navItemCandidates() {
    var out = [];
    _navVisibleGroupEls().forEach(function (gEl) {
        if (gEl.classList.contains('collapsed')) return;
        Array.prototype.slice.call(gEl.querySelectorAll('.nav-group-items > .nav-item-btn')).forEach(function (b) {
            var r = b.getBoundingClientRect();
            out.push({ el: b, mid: (r.top + r.bottom) / 2 });
        });
    });
    return out;
}

function _navGroupCandidates() {
    var out = [];
    _navVisibleGroupEls().forEach(function (gEl) {
        var r = gEl.getBoundingClientRect();
        out.push({ el: gEl, mid: (r.top + r.bottom) / 2 });
    });
    return out;
}

function _navBeginDrag(e) {
    document.body.classList.add('nav-dragging-body');
    _navDrag.el.classList.add('nav-dragging');
    _navDragStartAutoOpenTimer(e);
}

/* درگ روی سرگروهِ بسته: بعد از مکث کوتاه باز شود */
function _navDragStartAutoOpenTimer(e) {
    clearTimeout(_navDrag._openTimer);
    if (_navDrag.type !== 'item') return;
    var g = _navOverCollapsedGroup(e.clientY);
    if (g) {
        _navDrag._openTimer = setTimeout(function () {
            g.classList.remove('collapsed');
            _navSaveCollapsedFromDOM();
        }, 550);
    }
}

function _navOverCollapsedGroup(y) {
    var over = null;
    _navVisibleGroupEls().forEach(function (gEl) {
        var r = gEl.getBoundingClientRect();
        if (y >= r.top && y <= r.bottom && gEl.classList.contains('collapsed')) over = gEl;
    });
    return over;
}

function _navMoveDrag(e) {
    var y = e.clientY;
    var nav = document.getElementById('sidebar-nav');
    if (!nav) return;

    /* اسکرول خودکار نزدیک لبه‌ها */
    var nr = nav.getBoundingClientRect();
    if (y < nr.top + 44) nav.scrollTop -= 9;
    else if (y > nr.bottom - 44) nav.scrollTop += 9;

    if (_navDrag.type === 'group') {
        var cands = _navGroupCandidates().filter(function (c) { return c.el !== _navDrag.el; });
        var ins = _navFindInsertion(cands, y);
        _navDrag.target = ins.before; /* null = انتهای لیست */
        var lineY = ins.before ? ins.before.getBoundingClientRect().top : null;
        if (lineY === null) {
            var last = cands.length ? cands[cands.length - 1].el : null;
            lineY = last ? last.getBoundingClientRect().bottom : nr.top + 10;
        }
        _navShowLineAt(lineY);
    } else {
        var cands2 = _navItemCandidates().filter(function (c) { return c.el !== _navDrag.el; });
        var ins2 = _navFindInsertion(cands2, y);
        _navDrag.target = ins2.before;
        var lineY2 = ins2.before ? ins2.before.getBoundingClientRect().top : null;
        if (lineY2 === null) {
            var last2 = cands2.length ? cands2[cands2.length - 1].el : null;
            if (last2) lineY2 = last2.getBoundingClientRect().bottom;
            else {
                var cg = _navOverCollapsedGroup(y) || _navVisibleGroupEls()[0];
                lineY2 = cg ? cg.getBoundingClientRect().bottom : nr.top + 10;
            }
        }
        _navShowLineAt(lineY2);
    }
    _navDragStartAutoOpenTimer(e);
}

function _navFinishDrag() {
    var nav = document.getElementById('sidebar-nav');
    if (!nav) return;
    var target = _navDrag.target; /* عنصری که باید قبل از آن درج شود (یا null) */

    if (_navDrag.type === 'group') {
        if (target) nav.insertBefore(_navDrag.el, target);
        else nav.appendChild(_navDrag.el);
    } else {
        var itemEl = _navDrag.el;
        if (target) {
            var destGroup = target.closest('.nav-group');
            if (destGroup && destGroup.classList.contains('nav-frequent')) return; /* پرکاربرد ممنوع */
            target.parentNode.insertBefore(itemEl, target);
        } else {
            /* انتها: داخل آخرین گروه باز */
            var groups = _navVisibleGroupEls().filter(function (g) { return !g.classList.contains('collapsed'); });
            var last = groups.length ? groups[groups.length - 1] : null;
            if (last) last.querySelector('.nav-group-items').appendChild(itemEl);
        }
    }

    _navSaveOrderFromDOM();
    _navSaveCollapsedFromDOM();
    buildNavMenu(); /* رندر تمیز بر اساس ترتیب جدید */
    showToast('✅ ترتیب منو ذخیره شد');
}

/* ---------- بایند رویدادهای درگ ---------- */

(function navMenuDragInit() {
    document.addEventListener('pointerdown', function (e) {
        var handle = e.target.closest ? e.target.closest('.nav-drag') : null;
        if (!handle) return;
        /* ✅ v2.7.2 — قفل ترتیب: اگر فعال باشد هیچ جابه‌جایی‌ای شروع نمی‌شود */
        if (navIsLocked()) {
            try { e.preventDefault(); e.stopPropagation(); } catch (eLk) {}
            if (typeof showToast === 'function')
                showToast('🔒 ترتیب منو قفل است — از دکمه «ترتیب قفل» در بالای منو بازش کنید');
            return;
        }
        var groupEl = handle.closest('.nav-group');
        if (!groupEl || groupEl.classList.contains('nav-frequent')) return;
        if (e.button !== undefined && e.button !== 0) return;

        _navDrag = {
            type: handle.getAttribute('data-drag') === 'group' ? 'group' : 'item',
            el: handle.getAttribute('data-drag') === 'group' ? groupEl : handle.closest('.nav-item-btn'),
            startX: e.clientX,
            startY: e.clientY,
            started: false,
            target: null,
            pid: e.pointerId
        };
        _navClickSuppress = true;
    });

    document.addEventListener('pointermove', function (e) {
        if (!_navDrag || e.pointerId !== _navDrag.pid) return;
        if (!_navDrag.started) {
            if (Math.abs(e.clientY - _navDrag.startY) < 7 && Math.abs(e.clientX - _navDrag.startX) < 7) return;
            _navDrag.started = true;
            _navBeginDrag(e);
        }
        e.preventDefault();
        _navMoveDrag(e);
    }, { passive: false });

    function endDrag(e) {
        if (!_navDrag || (e && e.pointerId !== undefined && e.pointerId !== _navDrag.pid)) return;
        var wasDrag = _navDrag.started;
        if (_navDrag.started) {
            _navHideLine();
            try { _navFinishDrag(); } catch (err) { console.warn('[nav-menu] drag error:', err); }
        }
        document.body.classList.remove('nav-dragging-body');
        if (_navDrag && _navDrag.el) _navDrag.el.classList.remove('nav-dragging');
        clearTimeout(_navDrag ? _navDrag._openTimer : 0);
        _navDrag = null;
        _navDragWasDrag = wasDrag;
        /* کلیکِ بلافاصله بعد از درگ را بلع */
        setTimeout(function () { _navClickSuppress = false; _navDragWasDrag = false; }, 350);
    }

    document.addEventListener('pointerup', endDrag);
    document.addEventListener('pointercancel', endDrag);

    /* جلوگیری از ناوبری/تاشگی هنگام تعامل با دستگیرهٔ جابه‌جایی */
    document.addEventListener('click', function (e) {
        if (!_navClickSuppress) return;
        var onHandle = e.target.closest && e.target.closest('.nav-drag');
        if (onHandle) { e.preventDefault(); e.stopPropagation(); return; }
        if (_navDragWasDrag && e.target.closest && e.target.closest('.nav-group-items button')) {
            e.preventDefault();
            e.stopPropagation();
        }
    }, true);

    /* خشک‌کردن انتخاب متن هنگام درگ */
    document.addEventListener('selectstart', function (e) {
        if (_navDrag && _navDrag.started) e.preventDefault();
    });
})();

var _navDragWasDrag = false;

/* ---------- پایدارسازی وضعیت باز/بسته + دکمه‌ها ---------- */

(function navMenuStateInit() {
    /* کلیک روی عنوان گروه → بعد از toggle، وضعیت ذخیره شود */
    document.addEventListener('click', function (e) {
        if (!(e.target.closest && e.target.closest('.nav-group-title'))) return;
        setTimeout(_navSaveCollapsedFromDOM, 30);
    });

    /* ✅ v2.7.2 — کلیک روی زیرشاخه (فهرست‌ها/عملیات/ابزارها/...) →
       اکسپند/کولپسِ همان زیرشاخه + ذخیرهٔ وضعیت */
    document.addEventListener('click', function (e) {
        var secBtn = e.target.closest ? e.target.closest('.nav-sec-label') : null;
        if (!secBtn) return;
        e.preventDefault();
        e.stopPropagation();
        var key = secBtn.getAttribute('data-nav-group-sec');
        if (!key) return;
        var groupId = key.split(':')[0];
        var secId = secBtn.getAttribute('data-nav-sec');
        var gEl = secBtn.closest('.nav-group');
        if (!gEl) return;

        var willCollapse = !secBtn.classList.contains('sec-collapsed');
        secBtn.classList.toggle('sec-collapsed', willCollapse);
        var c = _navLoadSecCollapsed();
        c[key] = willCollapse;
        _navSaveSecCollapsed(c);

        Array.prototype.slice.call(gEl.querySelectorAll('.nav-group-items > .nav-item-btn[data-sec], .nav-group-items > .nav-sub-tree[data-sec], .nav-group-items > .nav-list-label[data-nav-sec]')).forEach(function (b) {
            if (b.getAttribute('data-sec') === secId) b.classList.toggle('nav-sec-hidden', willCollapse);
        });
    });

    /* ✅ v2.8.0 — کلیک روی دکمهٔ فهرستِ دارای زیرمجموعه: علاوه بر ناوبری،
       زیرمجموعه (ایجادها) هم باز می‌شود */
    document.addEventListener('click', function (e) {
        var subBtn = e.target.closest ? e.target.closest('.nav-sub-btn') : null;
        if (!subBtn) return;
        var tree = subBtn.closest('.nav-sub-tree');
        if (tree) {
            var kids = tree.querySelector('.nav-sub-children');
            if (kids && kids.classList.contains('sub-collapsed')) {
                _navApplySubState(tree, false);
                var c = _navLoadSubCollapsed();
                c[_navSubKey(tree)] = false;
                _navSaveSubCollapsed(c);
            }
        }
    });

    /* ✅ v2.8.0 — کلیک روی فلشِ تاشو: فقط باز/بسته می‌کند، ناوبری نمی‌کند.
       (فاز capture + stopPropagation → هندلر ناوبری nav.js آن را نمی‌بیند) */
    document.addEventListener('click', function (e) {
        var caret = e.target.closest ? e.target.closest('.nav-sub-caret') : null;
        if (!caret) return;
        e.preventDefault();
        e.stopPropagation();
        var tree = caret.closest('.nav-sub-tree');
        if (tree) _navToggleSubTree(tree);
    }, true);

    /* فهرست‌ها: فلش مستقل؛ فقط ردیف‌های فهرستی همان بخش را جمع می‌کند */
    document.addEventListener('click', function (e) {
        var listBtn = e.target.closest ? e.target.closest('.nav-list-label') : null;
        if (!listBtn) return;
        e.preventDefault();
        e.stopPropagation();
        var key = listBtn.getAttribute('data-nav-group-list');
        var secId = listBtn.getAttribute('data-nav-list-sec');
        var gEl = listBtn.closest('.nav-group');
        if (!key || !secId || !gEl) return;
        var willCollapse = !listBtn.classList.contains('list-collapsed');
        listBtn.classList.toggle('list-collapsed', willCollapse);
        var state = DB.load('navListCollapsed', {}) || {};
        state[key] = willCollapse;
        DB.save('navListCollapsed', state);
        Array.prototype.slice.call(gEl.querySelectorAll('.nav-group-items > .nav-item-btn[data-list-sec], .nav-group-items > .nav-sub-tree[data-list-sec]')).forEach(function (el) {
            if (el.getAttribute('data-list-sec') === secId) el.classList.toggle('nav-list-hidden', willCollapse);
        });
        /* عنوان «فهرست‌ها» هرگز نباید توسط وضعیت جمع‌شدن آیتم‌ها مخفی شود. */
        listBtn.classList.remove('nav-list-hidden');
    });

    /* ✅ v2.7.2 — قفل/باز کردن ترتیب منو */
    document.addEventListener('click', function (e) {
        var btn = e.target.closest ? e.target.closest('#nav-lock-order') : null;
        if (!btn) return;
        e.preventDefault();
        var locked = navIsLocked();
        navSetLocked(!locked);
        if (typeof showToast === 'function') showToast(!locked
            ? '🔓 ترتیب منو آزاد شد — حالا می‌توانید آیتم‌ها را بکشید'
            : '🔒 ترتیب منو قفل شد — جابه‌جایی تصادفی غیرممکن است');
    });

    /* باز/بستن همه (دکمه‌های داخل سایدبار) → بعد از اجرا ذخیره شود */
    ['side-expand', 'side-collapse'].forEach(function (id) {
        document.addEventListener('click', function (e) {
            if (e.target && e.target.id === id) setTimeout(_navSaveCollapsedFromDOM, 30);
        });
    });

    /* باز/بستن همه: همهٔ سطوح منو، شامل گروه، بخش، فهرست و درخت‌های تو‌در‌تو */
    function _navSetAllExpanded(expanded) {
        var navRoot = document.getElementById('sidebar-nav');
        if (!navRoot) return;
        var secState = _navLoadSecCollapsed();
        var listState = DB.load('navListCollapsed', {}) || {};
        var subState = _navLoadSubCollapsed();

        navRoot.querySelectorAll('.nav-group').forEach(function (g) {
            g.classList.toggle('collapsed', !expanded);
        });
        navRoot.querySelectorAll('.nav-sec-label').forEach(function (lb) {
            var key = lb.getAttribute('data-nav-group-sec');
            var secId = lb.getAttribute('data-nav-sec');
            var gEl = lb.closest('.nav-group');
            lb.classList.toggle('sec-collapsed', !expanded);
            if (key) secState[key] = !expanded;
            if (gEl && secId) {
                gEl.querySelectorAll('.nav-group-items > [data-sec]').forEach(function (el) {
                    if (el.getAttribute('data-sec') === secId) {
                        el.classList.toggle('nav-sec-hidden', !expanded);
                    }
                });
            }
        });
        navRoot.querySelectorAll('.nav-list-label').forEach(function (lb) {
            var key = lb.getAttribute('data-nav-group-list');
            var secId = lb.getAttribute('data-nav-list-sec');
            var gEl = lb.closest('.nav-group');
            lb.classList.toggle('list-collapsed', !expanded);
            if (key) listState[key] = !expanded;
            if (gEl && secId) {
                gEl.querySelectorAll('.nav-group-items > .nav-item-btn[data-list-sec], .nav-group-items > .nav-sub-tree[data-list-sec]').forEach(function (el) {
                    if (el.getAttribute('data-list-sec') === secId) {
                        el.classList.toggle('nav-list-hidden', !expanded);
                    }
                });
                /* پاک‌سازی کلاس قدیمی که در نسخهٔ قبل اشتباهاً روی خود عنوان می‌نشست. */
                lb.classList.remove('nav-list-hidden');
            }
        });
        navRoot.querySelectorAll('.nav-sub-tree').forEach(function (tree) {
            _navApplySubState(tree, !expanded);
            subState[_navSubKey(tree)] = !expanded;
        });

        _navSaveSecCollapsed(secState);
        DB.save('navListCollapsed', listState);
        _navSaveSubCollapsed(subState);
        try { _navSaveCollapsedFromDOM(); } catch (eSaveAll) {}
    }

    document.addEventListener('click', function (e) {
        var expandControl = e.target.closest ? e.target.closest('#side-expand') : null;
        var collapseControl = e.target.closest ? e.target.closest('#side-collapse') : null;
        if (expandControl) _navSetAllExpanded(true);
        else if (collapseControl) _navSetAllExpanded(false);
    });

    /* بازنشانی ترتیب */
    document.addEventListener('click', function (e) {
        var btn = e.target.closest ? e.target.closest('#nav-reset-order') : null;
        if (!btn) return;
        e.preventDefault();
        navResetOrder();
    });
})();

window.buildNavMenu = buildNavMenu;
window.navResetOrder = navResetOrder;
window.navSetSidebarTitle = navSetSidebarTitle;
window.navIsLocked = navIsLocked;
window.navSetLocked = navSetLocked;
window.NAV_MENU_GROUPS = NAV_MENU_GROUPS;

/* ============================================================
   ✅ v2.7.2 — استایل‌های زیرشاخه + قفل ترتیب
   ============================================================ */
(function injectNav272Css() {
    if (document.getElementById('nav-272-style')) return;
    var s = document.createElement('style');
    s.id = 'nav-272-style';
    s.textContent = ''
    + '.nav-sec-label { display:flex !important; align-items:center; gap:4px; cursor:pointer !important; '
      + 'border:none; background:transparent; font-family:inherit; padding:6px 6px 4px !important; width:100%; '
      + 'text-align:right; color:var(--text-muted); font-weight:900; font-size:.68rem !important; '
      + 'letter-spacing:.2px; transition:color .15s; }'
    + '.nav-sec-label:hover { color:var(--primary-dark,#1e40af); }'
    + '.nav-sec-caret { display:inline-block; font-size:.6rem; color:#94a3b8; transition:transform .18s; width:12px; text-align:center; }'
    + '.nav-sec-label.sec-collapsed .nav-sec-caret { transform:rotate(-90deg); }'
    + '.nav-sec-label.sec-collapsed { opacity:.75; }'
    + '.nav-item-btn.nav-sec-hidden, .nav-list-hidden { display:none !important; }'
    + '.nav-list-label { display:flex; align-items:center; gap:5px; width:calc(100% - 14px); margin:3px 7px; padding:6px 24px 6px 8px; border:0; border-radius:4px; background:rgba(148,163,184,.10); color:#64748b; font-family:inherit; font-size:.72rem; font-weight:800; text-align:right; cursor:pointer; }'
    + '.nav-list-label:hover { color:var(--primary-dark,#1e40af); background:rgba(59,130,246,.08); }'
    + '.nav-list-caret { display:inline-block; width:12px; font-size:.65rem; transition:transform .18s; }'
    + '.nav-list-label.list-collapsed .nav-list-caret { transform:rotate(-90deg); }'
    + '/* چینش تخت و ردیفی مطابق الگوی ویدیوی مرجع */'
    + '.nav-group-items .nav-sec-label { display:flex !important; flex-direction:row; justify-content:flex-start; gap:8px; width:100%; margin:0; padding:7px 9px !important; border:0; border-bottom:1px solid rgba(100,116,139,.22); border-radius:0; background:linear-gradient(180deg,#f8fafc,#e2e8f0); color:#334155; font-size:.78rem !important; font-weight:800; }'
    + '.nav-sec-ico { display:inline-flex; flex:none; width:18px; height:18px; align-items:center; justify-content:center; border-radius:4px; color:#fff; font-size:11px; }'
    + '.nav-sec-label .nav-sec-txt { flex:1; text-align:right; }'
    + '.nav-sec-label .nav-sec-caret { margin-right:auto; color:#64748b; }'
    + '.nav-group-items .nav-list-label { direction:rtl; display:flex; flex-direction:row; justify-content:space-between; align-items:center; width:100%; margin:0; padding:8px 12px; border:0; border-bottom:1px solid rgba(100,116,139,.2); border-radius:0; background:#f8fafc; color:#334155; font-size:.78rem; font-weight:800; text-align:right; }'
    + '.nav-list-txt { flex:1; text-align:right; }'
    + '.nav-list-caret { flex:none; width:14px; text-align:center; color:#64748b; transition:transform .18s; }'
    + '.nav-list-label:hover { background:#fef3c7; color:#713f12; }'
    + '.nav-list-label.nav-sec-hidden { display:none !important; }'
    + '.nav-list-label.list-collapsed { background:#f1f5f9; }'
    + '.nav-group-items .nav-item-btn { border-radius:0; }'
    + '/* قفل ترتیب: دستگیره‌های جابه‌جایی کاملاً پنهان می‌شوند */'
    + 'body.nav-order-locked .nav-drag { display:none !important; }'
    + 'body.nav-order-locked .nav-item-btn { cursor:pointer !important; }'
    + '.mini-btn-active { background:linear-gradient(135deg,#dcfce7,#bbf7d0) !important; color:#166534 !important; border-color:#86efac !important; }'
    /* ✅ v2.8.0 — درخت زیرمجموعهٔ منو (ایجادها زیر فهرست‌ها) */
    + '.nav-sub-tree { width:100%; }'
    + '.nav-sub-tree.nav-sec-hidden { display:none !important; }'
    + '.nav-sub-tree > .nav-sub-btn > .nav-sub-caret { flex:none; width:14px; font-size:.66rem; color:#94a3b8; '
      + 'text-align:center; transition:transform .18s; transform:rotate(-90deg); cursor:pointer; }'
    + '.nav-sub-tree > .nav-sub-btn.sub-open > .nav-sub-caret { transform:rotate(0deg); color:var(--primary-dark,#1e40af); }'
    + '.nav-sub-children { display:flex; flex-direction:column; align-items:flex-start; }'
    + '.nav-sub-children.sub-collapsed { display:none; }'
    + '.nav-sub-children > .nav-sub-child { margin-right:24px !important; margin-left:14px !important; '
      + 'padding-top:7px !important; padding-bottom:7px !important; }'
    + '.nav-sub-children > .nav-sub-child .nav-item-label { font-size:.78rem; font-weight:500; }'
    + '.nav-sub-children > .nav-sub-child .nav-ico { width:17px; height:17px; font-size:9.5px; border-radius:6px; }'
    + '.nav-sub-children > .nav-sub-child { border-top:1px dashed rgba(100,116,139,0.18) !important; }';
    document.head.appendChild(s);
})();

console.log('✅ [ui/nav-menu.js] loaded — v2.8.0 (منوی درختی الگوی راهکاران: اطلاعات پایه + حذف عملیات + دفتر مالی + خزانهٔ کامل)');


/* نمایش/عدم نمایش گروه‌های ماژول از تنظیمات */
function navApplyGroupVisibility() {
    var hidden = DB.load('navHiddenGroups', {});
    if (!hidden || typeof hidden !== 'object' || Array.isArray(hidden)) hidden = {};
    document.querySelectorAll('#sidebar-nav .nav-group[data-nav-group]').forEach(function (el) {
        var isHidden = hidden[el.getAttribute('data-nav-group')] === true;
        el.hidden = isHidden;
        el.style.display = isHidden ? 'none' : '';
        if (isHidden) el.setAttribute('aria-hidden', 'true');
        else el.removeAttribute('aria-hidden');
    });
}
/* تنظیمات نمایش ممکن است در سینکِ دیررس دریافت شوند. */
window.addEventListener('parsis:nav-visibility-updated', navApplyGroupVisibility);
