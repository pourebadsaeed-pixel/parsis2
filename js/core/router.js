/* ============================================================
   پارسیس — ناوبری بین صفحات
   مسیر: js/core/router.js
   ✅ v7: اضافه شدن گزارش دفاتر
   ============================================================ */
'use strict';

function goToPage(name) {
    if (!name) return;

    /* ✅ v2.3.0 — نگهبان دسترسی داخل خود روتر (دفاع در عمق):
       حتی اگر wrapper بیرونی از دست برود، هیچ صفحه‌ای بدون مجوز «دیدن» باز نمی‌شود.
       کاربر بدون دسترسی به خانه برگردانده می‌شود. */
    if (name !== 'home' && typeof window.permsCanSee === 'function' && !window.permsCanSee(name)) {
        try {
            var _pt = (typeof window.permsPageTitle === 'function') ? window.permsPageTitle(name) : name;
            showToast('⛔ دسترسی دیدن صفحه «' + _pt + '» برای شما ندارید');
        } catch (e0) {}
        name = 'home';
    }

    var pages = document.querySelectorAll('.page');
    for (var i = 0; i < pages.length; i++) pages[i].classList.remove('active');
    var target = document.getElementById('page-' + name);
    if (target) target.classList.add('active');

    var btns = document.querySelectorAll('.nav-group-items button');
    for (var j = 0; j < btns.length; j++) {
        btns[j].classList.toggle('active',
            btns[j].getAttribute('data-page') === name);
    }

    if (typeof closeSidebar === 'function') closeSidebar();
    if (typeof trackFormUsage === 'function') trackFormUsage(name);

    runPageRenderer(name);
    applyPageHelpers();
}

function runPageRenderer(name) {
    var dispatch = {
        'chart-define':         function () { if (typeof renderChartTree === 'function') renderChartTree('chart-tree', true); },
        'fiscal':               function () { if (typeof renderFiscalList === 'function') renderFiscalList(); if (typeof Hist !== 'undefined' && Hist.renderTab) Hist.renderTab('fiscalPeriods', '#fiscal-id', '#hist-fiscal'); },
        'persons':              function () { if (typeof renderPersonsList === 'function') renderPersonsList(); if (typeof Hist !== 'undefined' && Hist.renderTab) Hist.renderTab('persons', '#pr-id', '#hist-persons'); },
        'companies':            function () { if (typeof renderCompaniesList === 'function') renderCompaniesList(); if (typeof Hist !== 'undefined' && Hist.renderTab) Hist.renderTab('companies', '#co-id', '#hist-comp'); },
        'bank-accounts':        function () { if (typeof renderBankAccountsList === 'function') renderBankAccountsList(); if (typeof refreshBankTypeSelect === 'function') refreshBankTypeSelect(); if (typeof Hist !== 'undefined' && Hist.renderTab) Hist.renderTab('bankAccounts', '#ba-id', '#hist-ba'); },
        'cash-boxes':           function () { if (typeof renderCashBoxesList === 'function') renderCashBoxesList(); if (typeof refreshCashTypeSelect === 'function') refreshCashTypeSelect(); if (typeof Hist !== 'undefined' && Hist.renderTab) Hist.renderTab('cashBoxes', '#cb-id', '#hist-cb'); },
        'projects':             function () { if (typeof renderProjectsList === 'function') renderProjectsList(); if (typeof Hist !== 'undefined' && Hist.renderTab) Hist.renderTab('projects', '#pj-id', '#hist-proj'); },
        'phonebook':            function () { if (typeof initPhonebookPage === 'function') initPhonebookPage(); },
        'users':                function () { if (typeof initUsersPage === 'function') initUsersPage(); },
        /* ✅ v2.4.0 — بخش امنیت + ماژول‌های جدید */
        'sec-groups':           function () { if (typeof initSecGroupsPage === 'function') initSecGroupsPage(); },
        'sec-perms':            function () { if (typeof initSecPermsPage === 'function') initSecPermsPage(); },
        'sec-limits':           function () { if (typeof initSecLimitsPage === 'function') initSecLimitsPage(); },
        'treasury':             function () { if (typeof initTreasuryPage === 'function') initTreasuryPage(); },
        'assets':               function () { if (typeof initAssetsPage === 'function') initAssetsPage(); },
        'inventory-items':      function () { if (typeof initInvItemsPage === 'function') initInvItemsPage(); },
        'inventory-moves':      function () { if (typeof initInvMovesPage === 'function') initInvMovesPage(); },
        'sales':                function () { if (typeof initSalesPage === 'function') initSalesPage(); },
        /* ✅ v2.7.0 — ماژول خرید و انبار */
        'purchase-req':          function () { if (typeof initPreqPage === 'function') initPreqPage(); },
        'purchase-orders':       function () { if (typeof initPoPage === 'function') initPoPage(); },
        'purchase-invoices':     function () { if (typeof initPinvPage === 'function') initPinvPage(); },
        'purchase-returns':      function () { if (typeof initPretPage === 'function') initPretPage(); },
        'purchase-reports':      function () { if (typeof initPurchaseReportsPage === 'function') initPurchaseReportsPage(); },
        'purchase-settings':    function () { if (typeof initPurchaseSettingsPage === 'function') initPurchaseSettingsPage(); },
        'stock-requests':       function () { if (typeof initSreqPage === 'function') initSreqPage(); },
        'stock-card':           function () { if (typeof initStockCardPage === 'function') initStockCardPage(); },
        'stock-valuation':      function () { if (typeof initStockValuationPage === 'function') initStockValuationPage(); },
        'bank-types':           function () {
            if (typeof renderChips === 'function') renderChips('bank-types-list', state.bankTypes, 'bankTypes');
        },
        'cash-types':           function () {
            if (typeof renderChips === 'function') renderChips('cash-types-list', state.cashTypes, 'cashTypes');
        },
        /* ✅ v2.8.10 — خزانه ▸ اطلاعات پایه ▸ عملیات تبدیل شبا */
        'sheba-convert':        function () { if (typeof initShebaConvertPage === 'function') initShebaConvertPage(); },
        'estimate-daily':       function () { if (typeof refreshEstPeriodSelect === 'function') refreshEstPeriodSelect(); if (typeof renderEstimateList === 'function') renderEstimateList(); },
        'cashflow-sources':     function () { if (typeof refreshCfsMoeinSelect === 'function') refreshCfsMoeinSelect(); if (typeof renderCfsList === 'function') renderCfsList(); },
        'facilities':           function () { if (typeof renderFacilitiesList === 'function') renderFacilitiesList(); if (typeof refreshFacBankSelect === 'function') refreshFacBankSelect(); if (typeof refreshFacMoeinSelect === 'function') refreshFacMoeinSelect(); if (typeof Hist !== 'undefined' && Hist.renderTab) Hist.renderTab('facilities', '#fc-id', '#hist-fac'); },
        'voucher-list':         function () {
            if (typeof updateTopbarPeriod === 'function') updateTopbarPeriod();
            if (typeof renderVoucherList === 'function') renderVoucherList();
        },
        'voucher-new':          function () {
            if (typeof refreshTemplateSelect === 'function') refreshTemplateSelect();
            if (typeof Hist !== 'undefined' && Hist.renderTab) Hist.renderTab('vouchers', '#v-id', '#hist-vouchers'); /* ✅ v2.4.0 */
            if (typeof voucherLines !== 'undefined' && Array.isArray(voucherLines) && voucherLines.length === 0) {
                if (typeof newVoucherForm === 'function') newVoucherForm();
            } else if (typeof renderVoucherLines === 'function') {
                renderVoucherLines();
            }
        },
        'templates':            function () {
            if (typeof renderTemplateList === 'function') renderTemplateList();
            if (typeof renderTemplateLines === 'function') renderTemplateLines();
            if (typeof renderStdDescChips === 'function') renderStdDescChips();
            if (typeof refreshStdDescDatalist === 'function') refreshStdDescDatalist();
            if (typeof Hist !== 'undefined' && Hist.renderTab) Hist.renderTab('voucherTemplates', '#tpl-id', '#hist-tpl');
        },
        'notes':                function () { if (typeof renderNotesList === 'function') renderNotesList(); },
        'sms':                  function () {
            if (typeof renderSmsInbox === 'function') renderSmsInbox();
            if (typeof updateSmsBadge === 'function') updateSmsBadge();
            if (typeof renderPendingSmsBox === 'function') renderPendingSmsBox();
            /* ✅ v2.8.0 — فهرست الگوها هم با ورود به صفحهٔ پیامک تازه می‌شود */
            if (typeof renderSmsPatternsTab === 'function') renderSmsPatternsTab();
            if (typeof renderSmsBlockedTab === 'function') renderSmsBlockedTab();
        },
        'dashboard':            function () { if (typeof renderDashboard === 'function') renderDashboard(); },
        'report-cashflow': function () {
            var fromEl = document.getElementById('cf-from');
            var toEl = document.getElementById('cf-to');
            var t = todayJalaliStr();
            var active = DB.load('fiscalPeriods', []).find(function (p) { return p.id === state.activePeriodId; });
            if (fromEl) fromEl.value = t;
            if (toEl) toEl.value = active && active.to ? active.to : t;
            if (typeof runCashFlowReport === 'function') setTimeout(runCashFlowReport, 50);
        },
        'report-cashflow-desc': function () {
            var fromEl2 = document.getElementById('cfd-from');
            if (fromEl2 && !fromEl2.value) {
                var start2 = getActiveFiscalYearStart();
                var t2 = todayJalaliStr();
                fromEl2.value = start2 || t2;
                var toEl2 = document.getElementById('cfd-to');
                if (toEl2) toEl2.value = addJalaliDays(t2, 30);
            }
            if (typeof runCashFlowByDescReport === 'function') setTimeout(runCashFlowByDescReport, 50);
        },
        'report-account':       function () {
            if (typeof refreshReportPeriodSelects === 'function') refreshReportPeriodSelects();
            if (typeof updateUnitChips === 'function') updateUnitChips();
            if (typeof rebuildAccountFilterPanel === 'function') rebuildAccountFilterPanel();
            if (typeof renderAccountReview === 'function') setTimeout(renderAccountReview, 50);
        },
        'report-ledger':        function () {
            if (typeof updateUnitChips === 'function') updateUnitChips();
            if (typeof bindLedgerButtons === 'function') bindLedgerButtons();
            if (typeof runLedgerReport === 'function') setTimeout(runLedgerReport, 50);
        },
        'report-trial':         function () {
            if (typeof refreshReportPeriodSelects === 'function') refreshReportPeriodSelects();
            if (typeof updateUnitChips === 'function') updateUnitChips();
            if (typeof runTrialBalance === 'function') setTimeout(runTrialBalance, 50);
        },
        'report-incomplete':    function () {
            if (typeof refreshReportPeriodSelects === 'function') refreshReportPeriodSelects();
            if (typeof updateUnitChips === 'function') updateUnitChips();
            if (typeof runIncompleteReport === 'function') setTimeout(runIncompleteReport, 50);
        },
        'report-facility':      function () {
            if (typeof runFacilityReport === 'function') setTimeout(runFacilityReport, 50);
        },
        'report-facility-full': function () {
            if (typeof refreshRffBankSelect === 'function') refreshRffBankSelect();
            if (typeof runFacilityFullReport === 'function') setTimeout(runFacilityFullReport, 50);
        },
        'report-compare':       function () {
            if (typeof runComparisonReport === 'function') setTimeout(runComparisonReport, 50);
        },
        'home':                 function () { if (typeof updateHomeWidgets === 'function') updateHomeWidgets(); },
        'jalali-calendar':      function () { if (typeof calRender === 'function') setTimeout(calRender, 80); },
        /* ✅ v2.7.2 — ماشین‌حساب حرفه‌ای (برنامه‌ریزی) */
        'calculator':           function () { if (typeof initCalculatorPage === 'function') initCalculatorPage(); }
    };

    if (dispatch[name]) dispatch[name]();
}

function applyPageHelpers() {
    if (typeof attachDatePickers === 'function') attachDatePickers();
    updateTopbarPeriod();
    if (typeof applyColVisibilityAll === 'function') applyColVisibilityAll();
    if (typeof makeAllTablesResizable === 'function') makeAllTablesResizable();
    if (typeof buildHeaderButtons === 'function') buildHeaderButtons();
    if (typeof updateEyeButtons === 'function') updateEyeButtons();
    if (typeof attachFilterRowsToAllTables === 'function') attachFilterRowsToAllTables();
    if (typeof window._enhanceGlobalSorting === 'function') window._enhanceGlobalSorting();
    if (typeof buildShareButtons === 'function') setTimeout(buildShareButtons, 80);

    if (typeof bindReportButtons === 'function') bindReportButtons();
    if (typeof bindTrialReportButtons === 'function') bindTrialReportButtons();
    if (typeof bindFacilityReportButtons === 'function') bindFacilityReportButtons();
    if (typeof bindCashFlowReportButtons === 'function') bindCashFlowReportButtons();

    setTimeout(function () {
        var allTables = document.querySelectorAll('table[data-table-id]');
        for (var i = 0; i < allTables.length; i++) {
            if (typeof applyColumnOrder === 'function') applyColumnOrder(allTables[i].id);
        }
    }, 100);
}

function getActiveFiscalYearStart() {
    var periods = DB.load('fiscalPeriods', []);
    var p = periods.find(function (x) { return x.id === state.activePeriodId; });
    if (!p || !p.from) return '';
    var parts = String(p.from).split('/');
    if (parts.length !== 3) return '';
    return parts[0] + '/01/01';
}

function updateTopbarPeriod() {
    var el = document.getElementById('topbar-period');
    if (!el) return;

    var list = DB.load('fiscalPeriods', []);
    if (!Array.isArray(list)) list = [];

    list = list.slice().sort(function (a, b) {
        return String(b.from || '').localeCompare(String(a.from || ''));
    });

    var current = state.activePeriodId || '';
    if (list.length > 0 && !list.some(function (x) { return x.id === current; })) {
        current = list[0].id;
        state.activePeriodId = current;
        saveState(LS_KEYS.ACTIVE_PERIOD);
    }

    if (el.tagName === 'SELECT') {
        var html = '';
        if (list.length === 0) {
            html = '<option value="">— بدون دوره —</option>';
        } else {
            list.forEach(function (p) {
                var sel = (p.id === current) ? ' selected' : '';
                var label = p.title || 'دوره';
                html += '<option value="' + esc(p.id) + '"' + sel + '>' + esc(label) + '</option>';
            });
        }
        el.innerHTML = html;

        if (!el.dataset.boundChange) {
            el.dataset.boundChange = '1';
            el.addEventListener('change', function () {
                var newId = this.value;
                if (!newId) return;
                state.activePeriodId = newId;
                saveState(LS_KEYS.ACTIVE_PERIOD);

                if (typeof window.renderVoucherList === 'function') {
                    window._vlistPg = window._vlistPg || { page: 1 };
                    window._vlistPg.page = 1;
                    try { window.renderVoucherList(); } catch (e) {}
                }
                if (typeof updateHomeWidgets === 'function') {
                    try { updateHomeWidgets(); } catch (e) {}
                }
                if (typeof showToast === 'function') {
                    var pp = list.find(function (x) { return x.id === newId; });
                    showToast('📅 دوره فعال: ' + (pp ? pp.title : newId));
                }
            });
        }
    } else {
        var p = list.find(function (x) { return x.id === current; });
        el.textContent = p ? p.title : 'دوره: —';
    }
}

function rerenderCurrentPage() {
    var active = document.querySelector('.page.active');
    if (!active) return;
    var id = active.id.replace('page-', '').split('-').slice(0, 2).join('-');
    if (active.id.indexOf('page-report-account') === 0) id = 'report-account';
    if (active.id.indexOf('page-report-ledger') === 0) id = 'report-ledger';
    if (active.id.indexOf('page-report-cashflow') === 0) id = 'report-cashflow';
    if (active.id.indexOf('page-report-cashflow-desc') === 0) id = 'report-cashflow-desc';
    if (active.id.indexOf('page-report-trial') === 0) id = 'report-trial';
    if (active.id.indexOf('page-report-incomplete') === 0) id = 'report-incomplete';
    if (active.id.indexOf('page-report-facility') === 0) id = 'report-facility';
    if (active.id.indexOf('page-report-facility-full') === 0) id = 'report-facility-full';
    if (active.id.indexOf('page-report-compare') === 0) id = 'report-compare';
    if (active.id.indexOf('page-voucher-list') === 0) id = 'voucher-list';

    var map = {
        'persons':              'renderPersonsList',
        'companies':            'renderCompaniesList',
        'phonebook':            'renderPhonebookList',
        'bank-accounts':        'renderBankAccountsList',
        'cash-boxes':           'renderCashBoxesList',
        'projects':             'renderProjectsList',
        'fiscal':               'renderFiscalList',
        'voucher-list':         'renderVoucherList',
        'estimate-daily':       'renderEstimateList',
        'cashflow-sources':     'renderCfsList',
        'facilities':           'renderFacilitiesList',
        'report-cashflow':      'runCashFlowReport',
        'report-cashflow-desc': 'runCashFlowByDescReport',
        'report-account':       'renderAccountReview',
        'report-ledger':        'runLedgerReport',
        'report-trial':         'runTrialBalance',
        'report-incomplete':    'runIncompleteReport',
        'report-facility':      'runFacilityReport',
        'report-facility-full': 'runFacilityFullReport',
        'report-compare':       'runComparisonReport',
        'notes':                'renderNotesList',
        'users':                'renderUsersList',
        /* ✅ v2.4.0 — ماژول‌های جدید */
        'sec-groups':           'renderSecGroupsList',
        'treasury':             'renderTreasuryList',
        'assets':               'renderAssetsList',
        'inventory-items':      'renderInvItemsList',
        'inventory-moves':      'renderInvMovesList',
        'sales':                'renderSalesList',
        /* ✅ v2.7.0 — ماژول خرید و انبار */
        'purchase-req':          'renderPreqList',
        'purchase-orders':       'renderPoList',
        'purchase-invoices':     'renderPinvList',
        'purchase-returns':      'renderPretList',
        'stock-requests':       'renderSreqList',
        'stock-valuation':      'renderStockValuation',
        'dashboard':            'renderDashboard',
        'home':                 'updateHomeWidgets'
    };
    var fnName = map[id];
    if (fnName && typeof window[fnName] === 'function') window[fnName]();
}

window.goToPage               = goToPage;
window.runPageRenderer        = runPageRenderer;
window.applyPageHelpers       = applyPageHelpers;
window.getActiveFiscalYearStart = getActiveFiscalYearStart;
window.updateTopbarPeriod     = updateTopbarPeriod;
window.rerenderCurrentPage    = rerenderCurrentPage;

console.log('✅ [core/router.js] loaded — v2.4.0 (امنیت + خزانه + اموال + انبار + فروش)');
