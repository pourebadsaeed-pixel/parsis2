/* ============================================================
   پارسیس — وضعیت سراسری + migrations اولیه
   مسیر: js/core/state.js
   ============================================================ */
'use strict';

/* ============================================================
   ✅ v2.5.0 — مهاجرتِ یک‌باره به طرحِ نو:
   تمِ «زمردِ مالی» + فونتِ وزیرمتن برای همه
   فقط یک بار اجرا می‌شود؛ بعد از آن، انتخابِ کاربر در تنظیمات حاکم است
   ============================================================ */
(function migrateToV3Design() {
    try {
        if (!DB.load('ui.v3.migrated', 0)) {
            DB.save(LS_KEYS.THEME, 'emerald');
            DB.save(LS_KEYS.FONT, 'vazirmatn');
            DB.save('ui.v3.migrated', 1);
        }
    } catch (e) {}
})();

/* ============================================================
   بخش ۱ — تعریف state مرکزی
   ============================================================ */
var state = {
    /* ظاهر */
    theme:           DB.load(LS_KEYS.THEME, 'emerald'),
    language:        DB.load(LS_KEYS.LANGUAGE, 'fa'),
    font:            DB.load(LS_KEYS.FONT, 'vazirmatn'),

    /* واحد پول و نمایش */
    currency:        DB.load(LS_KEYS.CURRENCY, 'rial'),
    currencyDisplay: DB.load(LS_KEYS.CURRENCY_DISPLAY, 'rial'),
    hideNumbers:     DB.load(LS_KEYS.HIDE_NUMBERS, true),
    reportHide:      DB.load(LS_KEYS.REPORT_HIDE, {}),

    /* انواع پایه */
    bankTypes:       DB.load(LS_KEYS.BANK_TYPES, ['جاری', 'پس‌انداز', 'قرض‌الحسنه']),
    cashTypes:       DB.load(LS_KEYS.CASH_TYPES, ['نقد', 'طلا', 'ارز دیجیتال']),

    /* دوره فعال */
    activePeriodId:  DB.load(LS_KEYS.ACTIVE_PERIOD, ''),

    /* درخت‌های باز شده */
    expandedNodes:       DB.load(LS_KEYS.EXPANDED_NODES, {}),
    reportExpandedNodes: {},

    /* ویجت‌های صفحه اصلی */
    widgets: DB.load(LS_KEYS.WIDGETS, {
        calendar: true,
        todayChecklistPersonal: true,
        todayChecklistFamily:   true,
        todayChecklistWork:     true,
        bankBalances: true,
        cashBalances: true,
        upcomingInstallments: true,
        birthdays: true,
        liveRates: true
        /* ✅ v2.8.2 — ویجت‌های tgjuRates (TGJU)، bankTotal (مانده کل بانک)،
           calendarNext3 (۳ روز آتی)، calendarDay (روز جاری) و
           calendarAgenda (دستورکار) به درخواست کاربر حذف شدند */
    }),

    widgetOrder: DB.load(LS_KEYS.WIDGET_ORDER, [
        'calendar',
        'todayChecklistPersonal', 'todayChecklistFamily', 'todayChecklistWork',
        'cashBalances', 'bankBalances',
        'upcomingInstallments', 'birthdays', 'liveRates'
    ]),

    widgetPages: DB.load(LS_KEYS.WIDGET_PAGES, {
        calendar:               1,
        todayChecklistPersonal: 1,
        todayChecklistFamily:   1,
        todayChecklistWork:     1,
        cashBalances:           2,
        bankBalances:           2,
        upcomingInstallments:   1,
        birthdays:              3,
        liveRates:              3
    }),

    homePage:        DB.load(LS_KEYS.HOME_PAGE, 1),
    smsAutoRead:     DB.load(LS_KEYS.SMS_AUTO_READ, false),
    rffView:         DB.load(LS_KEYS.RFF_VIEW, 'summary'),
    notesView:       DB.load(LS_KEYS.NOTES_VIEW, 'all'),
    formUsage:       DB.load(LS_KEYS.FORM_USAGE, {}),
    aiFabPos:        DB.load(LS_KEYS.AI_FAB_POS, { left: 22, bottom: 22 }),
    cardCollapsed:   DB.load(LS_KEYS.CARD_COLLAPSED, {})
};

/* ============================================================
   بخش ۲ — ذخیره‌سازی state
   ============================================================ */
function saveState(k) {
    if (!k) return;
    DB.save(k, state[k]);
}

/* ============================================================
   بخش ۳ — نرمال‌سازی خودکار
   ============================================================ */
(function normalizeWidgetState() {
    var allKeys = [
        'calendar',
        'todayChecklistPersonal', 'todayChecklistFamily', 'todayChecklistWork',
        'bankBalances', 'cashBalances',
        'upcomingInstallments', 'birthdays', 'liveRates'
    ];

    /* ✅ v2.8.2 — ویجت‌های حذف‌شده از state ذخیره‌شده هم پاک می‌شوند */
    var removedKeys = ['tgjuRates', 'bankTotal', 'calendarNext3', 'calendarDay', 'calendarAgenda'];
    var dirty = false;
    removedKeys.forEach(function (k) {
        if (state.widgets && k in state.widgets)   { delete state.widgets[k];   dirty = true; }
        if (state.widgetPages && k in state.widgetPages) { delete state.widgetPages[k]; dirty = true; }
    });

    var defaultOrder = [
        'calendar',
        'todayChecklistPersonal', 'todayChecklistFamily', 'todayChecklistWork',
        'cashBalances', 'bankBalances',
        'upcomingInstallments', 'birthdays', 'liveRates'
    ];
    var order = (state.widgetOrder || []).filter(function (k) {
        return allKeys.indexOf(k) !== -1;
    });
    defaultOrder.forEach(function (k) {
        if (order.indexOf(k) === -1) order.push(k);
    });
    state.widgetOrder = order;

    allKeys.forEach(function (k) {
        if (typeof state.widgets[k] === 'undefined') {
            state.widgets[k] = true;
        }
    });

    var defaultPages = {
        calendar: 1,
        todayChecklistPersonal: 1,
        todayChecklistFamily: 1,
        todayChecklistWork: 1,
        cashBalances: 2,
        bankBalances: 2,
        upcomingInstallments: 1,
        birthdays: 3,
        liveRates: 3
    };
    allKeys.forEach(function (k) {
        if (typeof state.widgetPages[k] === 'undefined') {
            state.widgetPages[k] = defaultPages[k] || 1;
        }
    });

    DB.save(LS_KEYS.WIDGET_ORDER, state.widgetOrder);
    DB.save(LS_KEYS.WIDGETS, state.widgets);
    DB.save(LS_KEYS.WIDGET_PAGES, state.widgetPages);
    if (dirty) console.log('✅ v2.8.2 — ویجت‌های حذف‌شده از state پاک شدند');
})();

/* ============================================================
   بخش ۴ — Migrations (یکبار در شروع اجرا می‌شوند)
   ============================================================ */
(function runMigrations() {
    try {
        var accounts = DB.load('accounts', []);
        var changed = false;
        for (var i = 0; i < accounts.length; i++) {
            if (accounts[i].link && !accounts[i].links) {
                accounts[i].links = [accounts[i].link];
                delete accounts[i].link;
                changed = true;
            } else if (!accounts[i].links) {
                accounts[i].links = [];
                changed = true;
            }
            if (typeof accounts[i].cfEffect === 'undefined') {
                accounts[i].cfEffect = false;
                changed = true;
            }
        }
        if (changed) DB.save('accounts', accounts);
    } catch (e) {
        console.warn('[migrate accounts]', e);
    }

    try {
        var notes = DB.load('notes', []);
        var nch = false;
        for (var ni = 0; ni < notes.length; ni++) {
            if (typeof notes[ni].archived === 'undefined') {
                notes[ni].archived = false;
                nch = true;
            }
            if (typeof notes[ni].category === 'undefined' || !notes[ni].category) {
                notes[ni].category = 'personal';
                nch = true;
            }
        }
        if (nch) DB.save('notes', notes);
    } catch (e) {
        console.warn('[migrate notes]', e);
    }

    try {
        var hp = Number(state.homePage || 1);
        if (hp < 1 || hp > MAX_HOME_PAGES) {
            state.homePage = 1;
            DB.save(LS_KEYS.HOME_PAGE, 1);
        }
    } catch (e) {
        console.warn('[migrate homePage]', e);
    }

    try {
        var w = DB.load(LS_KEYS.WIDGETS, null);
        if (w && typeof w.todayChecklist !== 'undefined') {
            var oldVal = !!w.todayChecklist;
            if (typeof w.todayChecklistPersonal === 'undefined') w.todayChecklistPersonal = oldVal;
            if (typeof w.todayChecklistFamily === 'undefined')   w.todayChecklistFamily   = oldVal;
            if (typeof w.todayChecklistWork === 'undefined')     w.todayChecklistWork     = oldVal;
            delete w.todayChecklist;
            DB.save(LS_KEYS.WIDGETS, w);
            state.widgets = w;
        }
    } catch (e) {
        console.warn('[migrate todayChecklist]', e);
    }

})();

/* ============================================================
   صادرسازی
   ============================================================ */
window.state     = state;
window.saveState = saveState;

console.log('✅ [core/state.js] loaded');
