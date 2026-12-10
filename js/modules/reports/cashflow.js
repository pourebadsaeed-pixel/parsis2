/* ============================================================
   پارسیس — گزارش نقدینگی و گردش وجه نقد
   مسیر: js/modules/reports/cashflow.js
   ============================================================ */
'use strict';

var _cfdBuckets = {};
var _cfdAllDescs = [];
var _cfdSelectedDescs = null;
var _cfdSearchText = '';
var _cfdSort = { col: 'name', dir: 'asc' };

function moneyHtml(n, key) {
    if (key && typeof getHideState === 'function' && getHideState(key)) return '—';
    n = Number(n) || 0;
    var mode = state.currencyDisplay || 'rial';
    var v = n;
    var decimals = 0;
    if (mode === 'toman') v = n / 10;
    else if (mode === 'million') { v = n / 1000000; decimals = 3; }

    var abs = Math.abs(v);
    var str = abs.toLocaleString('fa-IR', { maximumFractionDigits: decimals }).replace(/\u066C/g, ',');
    if (v < 0) return '<span class="neg-money">(' + str + ')</span>';
    return str;
}

function moneyText(n) {
    n = Number(n) || 0;
    var mode = state.currencyDisplay || 'rial';
    var v = n;
    if (mode === 'toman') v = n / 10;
    else if (mode === 'million') v = n / 1000000;
    var abs = Math.abs(v);
    var str = abs.toLocaleString('fa-IR', { maximumFractionDigits: mode === 'million' ? 3 : 0 }).replace(/\u066C/g, ',');
    return v < 0 ? '(' + str + ')' : str;
}

function computeBankBalanceLatest() {
    var vouchers = (typeof permsFilterVouchers === 'function' ? permsFilterVouchers(DB.load('vouchers', [])) : DB.load('vouchers', []));
    var banks = DB.load('bankAccounts', []);
    var bankIds = banks.map(function (b) { return b.id; });
    var total = 0;

    vouchers.forEach(function (v) {
        if (v.status !== 'approved') return;
        (v.lines || []).forEach(function (line) {
            if (line.details && line.details.bank && bankIds.indexOf(line.details.bank) !== -1) {
                total += (Number(line.debit) || 0) - (Number(line.credit) || 0);
            }
        });
    });
    return total;
}

function computeBankBalanceAtDate() {
    return computeBankBalanceLatest();
}

/* ✅ v2.8.6 — مانده لحظه‌ای صندوق‌ها (جمع همهٔ صندوق‌ها)؛ دقیقاً با همان منطقِ
   computeBankBalanceLatest (فقط اسناد تأییدشده + رعایت مجوزها) تا با کارت خزانه هم‌خوان باشد. */
function computeCashBoxBalanceLatest() {
    var vouchers = (typeof permsFilterVouchers === 'function' ? permsFilterVouchers(DB.load('vouchers', [])) : DB.load('vouchers', []));
    var cashBoxes = DB.load('cashBoxes', []);
    var cbIds = cashBoxes.map(function (c) { return c.id; });
    var total = 0;

    vouchers.forEach(function (v) {
        if (v.status !== 'approved') return;
        (v.lines || []).forEach(function (line) {
            if (line.details && line.details.cashbox && cbIds.indexOf(line.details.cashbox) !== -1) {
                total += (Number(line.debit) || 0) - (Number(line.credit) || 0);
            }
        });
    });
    return total;
}

function getActiveFiscalYearStart() {
    var periods = DB.load('fiscalPeriods', []);
    var p = periods.find(function (x) { return x.id === state.activePeriodId; });
    if (!p || !p.from) return '';
    var parts = String(p.from).split('/');
    if (parts.length !== 3) return '';
    return parts[0] + '/01/01';
}

/* ============================================================
   ✅ تزریق CSS — دکمه Collapse + مخفی‌سازی در پرینت
   ============================================================ */
function injectCfCollapseStyle() {
    if (document.getElementById('cf-collapse-style')) return;
    var s = document.createElement('style');
    s.id = 'cf-collapse-style';
    s.textContent = ''
    + '.cf-filter-toggle {'
    +   'display:inline-flex !important;'
    +   'align-items:center;'
    +   'gap:8px;'
    +   'padding:9px 16px;'
    +   'margin-bottom:14px;'
    +   'border-radius:10px;'
    +   'background:linear-gradient(135deg,#4a90e2,#6366f1);'
    +   'color:#fff;'
    +   'border:none;'
    +   'cursor:pointer;'
    +   'font-size:0.85rem;'
    +   'font-weight:800;'
    +   'font-family:inherit;'
    +   'box-shadow:0 3px 10px rgba(74,144,226,0.35);'
    +   'transition:all 0.2s;'
    +   'user-select:none;'
    +   '-webkit-tap-highlight-color:transparent;'
    + '}'
    + '.cf-filter-toggle:hover {'
    +   'transform:translateY(-1px);'
    +   'box-shadow:0 5px 14px rgba(74,144,226,0.5);'
    + '}'
    + '.cf-filter-toggle:active { transform:scale(0.97); }'
    + '.cf-toggle-icon {'
    +   'display:inline-block;'
    +   'transition:transform 0.25s;'
    +   'line-height:1;'
    +   'font-size:0.8rem;'
    + '}'
    + '.cf-filter-card.cf-collapsed .cf-toggle-icon {'
    +   'transform:rotate(-90deg);'
    + '}'
    + '.cf-filter-card.cf-collapsed .cf-filter-body {'
    +   'display:none !important;'
    + '}'
    + '.cf-filter-card.cf-collapsed .cf-filter-toggle {'
    +   'margin-bottom:0 !important;'
    + '}'
    + '.cf-filter-card.collapsed .cf-filter-toggle {'
    +   'display:inline-flex !important;'
    +   'visibility:visible !important;'
    +   'opacity:1 !important;'
    + '}'
    /* ✅ استایل اختصاصی پرینت برای حذف لیست و فیلترها */
    + '@media print {'
    +   '.cfd-multi-wrap, .cfd-multi-btn, .cfd-multi-dropdown,'
    +   '.cf-filter-card, .cf-filter-toggle, .cf-filter-body,'
    +   '.list-header, .tabs, .no-print, .card-collapse-btn,'
    +   '.col-toggle-btn, .eye-toggle-btn, .share-btn, .export-btn {'
    +     'display: none !important;'
    +   '}'
    +   '.cfd-details {'
    +     'display: block !important;'
    +   '}'
    + '}';
    document.head.appendChild(s);
}

/* ============================================================
   ✅ Global Delegation — روی کل سند (یک‌بار، capture phase)
   ============================================================ */
(function installCfToggleDelegation() {
    if (window._cfToggleDelegated) return;
    window._cfToggleDelegated = true;

    document.addEventListener('click', function (e) {
        var btn = e.target && e.target.closest && e.target.closest('.cf-filter-toggle');
        if (!btn) return;
        e.preventDefault();
        e.stopPropagation();

        var card = btn.closest('.cf-filter-card');
        if (!card) return;

        var isCollapsed = card.classList.toggle('cf-collapsed');
        var key = card.id === 'cfd-filter-card' ? 'cfd.filterCollapsed' : 'cf.filterCollapsed';
        try { DB.save(key, isCollapsed); } catch (er) {}
    }, true);
})();

function initCfFilterCollapse() {
    injectCfCollapseStyle();

    var cfCollapsed = false;
    try { cfCollapsed = DB.load('cf.filterCollapsed', false); } catch (e) {}
    var cfCards = document.querySelectorAll('#cf-filter-card');
    for (var i = 0; i < cfCards.length; i++) {
        if (cfCollapsed) cfCards[i].classList.add('cf-collapsed');
        else cfCards[i].classList.remove('cf-collapsed');
    }

    var cfdCollapsed = false;
    try { cfdCollapsed = DB.load('cfd.filterCollapsed', false); } catch (e) {}
    var cfdCards = document.querySelectorAll('#cfd-filter-card');
    for (var j = 0; j < cfdCards.length; j++) {
        if (cfdCollapsed) cfdCards[j].classList.add('cf-collapsed');
        else cfdCards[j].classList.remove('cf-collapsed');
    }
}

/* ============================================================
   ✅ v2.8.6 — فیلتر دسته‌بندی‌های گزارش پیش‌بینی روزانه نقدینگی
   (مالتی‌سلکت؛ پیش‌فرض همه انتخاب‌شده — مانده بانک / مانده صندوق /
   برآورد منابع / برآورد هزینه / قسط). انتخاب‌ها در DOM می‌مانند و هر تغییر،
   گزارش را فوری بازسازی می‌کند.
   ============================================================ */
var CF_BASE_CATS = [
    { key: 'bank',     label: '💰 مانده بانک' },
    { key: 'cash',     label: '💰 مانده صندوق' },
    { key: 'source',   label: '📥 برآورد منابع' },
    { key: 'facility', label: '💸 قسط' }
];

function cfCategories() {
    var cats = CF_BASE_CATS.slice();
    var types = typeof getEstimateTypes === 'function' ? getEstimateTypes() : [
        { id: 'asset_purchase', name: 'خرید اموال' },
        { id: 'daily_expense', name: 'هزینه‌های روزانه' },
        { id: 'repairs', name: 'تعمیرات' }
    ];
    types.forEach(function (type) {
        cats.push({ key: 'estimate:' + type.id, label: '📝 برآورد هزینه‌های روزانه - ' + type.name });
    });
    return cats;
}

function renderCfCategoryOptions() {
    var list = document.getElementById('cf-ms-list');
    if (!list) return;
    var previous = {};
    list.querySelectorAll('.cf-ms-cb').forEach(function (cb) { previous[cb.value] = cb.checked; });
    var cats = cfCategories();
    var signature = cats.map(function (c) { return c.key + '|' + c.label; }).join('||');
    if (list.dataset.signature === signature) return;
    list.innerHTML = '';
    cats.forEach(function (cat) {
        var label = document.createElement('label');
        label.className = 'cfd-multi-item';
        var cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.className = 'cf-ms-cb';
        cb.value = cat.key;
        cb.checked = Object.prototype.hasOwnProperty.call(previous, cat.key) ? previous[cat.key] : true;
        var span = document.createElement('span');
        span.textContent = cat.label;
        label.appendChild(cb);
        label.appendChild(span);
        list.appendChild(label);
    });
    list.dataset.signature = signature;
}

function cfSelectedCats() {
    var boxes = document.querySelectorAll('.cf-ms-cb');
    if (!boxes || boxes.length === 0) {
        /* بدون UI (مثلاً چاپ) → همه فعال */
        var all = {}; cfCategories().forEach(function (c) { all[c.key] = true; });
        return all;
    }
    var sel = {};
    boxes.forEach(function (cb) { sel[cb.value] = cb.checked; });
    return sel;
}

function cfUpdateMsBtnText() {
    var boxes = document.querySelectorAll('.cf-ms-cb');
    var txt = document.getElementById('cf-ms-btn-text');
    if (!boxes.length || !txt) return;
    var n = 0; boxes.forEach(function (cb) { if (cb.checked) n++; });
    txt.textContent = n === boxes.length
        ? '🏷 همهٔ دسته‌بندی‌ها (' + toFa(n) + ' از ' + toFa(boxes.length) + ')'
        : '🏷 دسته‌بندی‌ها (' + toFa(n) + ' از ' + toFa(boxes.length) + ')';
}

function initCfCategoryMultiSelect() {
    var btn = document.getElementById('cf-ms-btn');
    var dd = document.getElementById('cf-ms-dropdown');
    if (!btn || !dd || btn.dataset.boundCfMs) return;
    btn.dataset.boundCfMs = '1';

    btn.addEventListener('click', function (e) {
        e.stopPropagation();
        dd.classList.toggle('show');
    });

    document.addEventListener('click', function (e) {
        if (!e.target.closest || !e.target.closest('#cf-ms-wrap')) dd.classList.remove('show');
    });

    var list = document.getElementById('cf-ms-list');
    if (list && !list.dataset.boundDelegated) {
        list.dataset.boundDelegated = '1';
        list.addEventListener('change', function (e) {
            if (e.target && e.target.classList.contains('cf-ms-cb')) {
                cfUpdateMsBtnText();
                runCashFlowReport();
            }
        });
    }

    var all = document.getElementById('cf-ms-all');
    if (all) all.addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        document.querySelectorAll('.cf-ms-cb').forEach(function (cb) { cb.checked = true; });
        cfUpdateMsBtnText();
        runCashFlowReport();
    });

    var none = document.getElementById('cf-ms-none');
    if (none) none.addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        document.querySelectorAll('.cf-ms-cb').forEach(function (cb) { cb.checked = false; });
        cfUpdateMsBtnText();
        runCashFlowReport();
    });

    cfUpdateMsBtnText();
}

function runCashFlowReport() {
    injectCfCollapseStyle();
    initCfFilterCollapse();
    renderCfCategoryOptions();
    initCfCategoryMultiSelect();

    var activePeriod = DB.load('fiscalPeriods', []).find(function(p) { return p.id === state.activePeriodId; });
    var cfFromEl = document.getElementById('cf-from');
    var cfToEl = document.getElementById('cf-to');
    if (cfFromEl && !cfFromEl.value) cfFromEl.value = todayJalaliStr();
    if (cfToEl && !cfToEl.value) cfToEl.value = activePeriod && activePeriod.to ? activePeriod.to : todayJalaliStr();

    var fromDate = normalizeDigits((document.getElementById('cf-from').value || '').trim());
    var toDate = normalizeDigits((document.getElementById('cf-to').value || '').trim());

    if (!fromDate) fromDate = todayJalaliStr();
    if (!toDate) toDate = activePeriod && activePeriod.to ? activePeriod.to : todayJalaliStr();

    document.getElementById('cf-from').value = fromDate;
    document.getElementById('cf-to').value = toDate;

    if (fromDate > toDate) {
        alert('تاریخ شروع باید قبل از پایان باشد.');
        return;
    }

    var hide = getHideState('cf');
    var bankBalance = computeBankBalanceLatest();

    var sources = DB.load('cashFlowSources', []);
    var sourcesInRange = sources.filter(function (s) {
        if (!s.expectedDate) return true;
        return s.expectedDate >= fromDate && s.expectedDate <= toDate;
    });

    var facilities = (typeof permsFilterFacilities === 'function' ? permsFilterFacilities(DB.load('facilities', [])) : DB.load('facilities', []));
    var facilityInsts = [];
    facilities.forEach(function (f) {
        (f.installments || []).forEach(function (inst) {
            if (inst.status === 'paid') return;
            if (!inst.date) return;
            if (inst.date < fromDate || inst.date > toDate) return;
            facilityInsts.push({ f: f, inst: inst });
        });
    });

    var estimates = DB.load('dailyEstimates', []);
    var estimateItemsArr = [];
    estimates.forEach(function (est) {
        (est.items || []).forEach(function (it) {
            if (!it.date) return;
            if (it.date < fromDate || it.date > toDate) return;
            var typeId = est.typeId || 'daily_expense';
            estimateItemsArr.push({ est: est, item: it, categoryKey: 'estimate:' + typeId, typeName: getEstimateTypeName(typeId) });
        });
    });

    var items = [];

    sourcesInRange.forEach(function (s) {
        var sourceLabel = getSourceLabel(s);
        var titleFromNotes = (s.notes && String(s.notes).trim()) ? String(s.notes).trim() : '';
        var displayTitle = titleFromNotes || sourceLabel;
        var metaLine = titleFromNotes
            ? ' <span class="muted" style="font-size:0.72rem">(' + esc(sourceLabel) + ')</span>'
            : '';
        items.push({
            type: 'source',
            date: s.expectedDate || fromDate,
            sortDate: s.expectedDate || (fromDate + '~'),
            amount: Number(s.amount) || 0,
            label: '📥 ' + esc(displayTitle) + metaLine,
            notes: ''
        });
    });

    facilityInsts.forEach(function (item) {
        items.push({
            type: 'facility',
            date: item.inst.date,
            sortDate: item.inst.date,
            amount: -Number(item.inst.amount || 0),
            label: '💸 قسط ' + esc(item.f.name),
            notes: ''
        });
    });

    estimateItemsArr.forEach(function (item) {
        items.push({
            type: 'estimate',
            categoryKey: item.categoryKey,
            date: item.item.date,
            sortDate: item.item.date,
            amount: -Number(item.item.amount || 0),
            label: '📝 برآورد هزینه‌های روزانه - ' + esc(item.typeName) + ' — ' + esc(item.est.title || item.est.desc || 'برآورد'),
            notes: ''
        });
    });

    items.sort(function (a, b) { return compareVals(a.sortDate, b.sortDate); });

    /* ✅ v2.8.6 — فیلتر دسته‌بندی‌ها (پیش‌فرض: همه) */
    var cats = cfSelectedCats();
    var useBank = cats.bank !== false;
    var useCash = cats.cash !== false;
    items = items.filter(function (it) {
        if (it.type === 'source')   return cats.source   !== false;
        if (it.type === 'facility') return cats.facility !== false;
        if (it.type === 'estimate') return cats[it.categoryKey] !== false;
        return true;
    });

    /* ✅ v2.8.6 — بازگشت به منطق قبلی (طبق درخواست کاربر):
       ردیف اولِ جدول = «مانده بانک ها»، ردیف دوم = «مانده صندوق ها»، بقیه طبق قبل.
       ستون «مانده در خط» از همین دو مانده بذرگذاری می‌شود و فقط با ردیف‌های
       نمایانِ همین فیلتر (دسته‌بندی + بازهٔ تاریخ) جلو می‌رود؛ یعنی ماندهٔ
       هر خط متعلق به همان فیلتر اجراشده است، نه ماندهٔ پنهانِ خارج از فیلتر. */
    var cashBalance = computeCashBoxBalanceLatest();
    var running = 0;

    var html = '<div class="cf-report"><div class="table-wrap">';
    html += '<table class="cf-table data-table" id="cf-table" data-table-id="cf-table"><thead><tr>'
         +  '<th>عنوان دسته</th>'
         +  '<th>تاریخ</th>'
         +  '<th>مبلغ</th>'
         +  '<th>مانده در خط</th>'
         +  '</tr></thead><tbody>';

    /* ردیف ۱ — مانده فعلی بانک‌ها (طبق قبل) */
    if (useBank) {
        var bbCls = bankBalance < 0 ? 'cf-neg' : '';
        var bbText = hide ? '—'
            : (bankBalance < 0 ? '(' + formatMoney(Math.abs(bankBalance)) + ')' : formatMoney(bankBalance));

        running += bankBalance;

        html += '<tr class="cf-bank-row">'
             +  '<td class="cf-cat">💰 مانده بانک ها (آخرین مانده لحظه‌ای)</td>'
             +  '<td dir="ltr">' + toFa(fromDate) + '</td>'
             +  '<td class="num ' + bbCls + '">' + bbText + '</td>'
             +  '<td class="num ' + bbCls + '">' + bbText + '</td>'
             +  '</tr>';
    }

    /* ردیف ۲ — مانده فعلی صندوق‌ها (جدید؛ «مانده در خط» = بانک + صندوق) */
    if (useCash) {
        var cbCls = cashBalance < 0 ? 'cf-neg' : '';
        var cbText = hide ? '—'
            : (cashBalance < 0 ? '(' + formatMoney(Math.abs(cashBalance)) + ')' : formatMoney(cashBalance));

        running += cashBalance;
        var cbBalCls = running < 0 ? 'cf-neg' : '';
        var cbBalText = hide ? '—'
            : (running < 0 ? '(' + formatMoney(Math.abs(running)) + ')' : formatMoney(running));

        html += '<tr class="cf-cash-row">'
             +  '<td class="cf-cat">💰 مانده صندوق ها (آخرین مانده لحظه‌ای)</td>'
             +  '<td dir="ltr">' + toFa(fromDate) + '</td>'
             +  '<td class="num ' + cbCls + '">' + cbText + '</td>'
             +  '<td class="num ' + cbBalCls + '">' + cbBalText + '</td>'
             +  '</tr>';
    }

    items.forEach(function (it) {
        running += it.amount;

        var amtCls = '';
        var amtText = '';
        if (it.type === 'facility' || it.type === 'estimate') {
            amtCls = 'cf-neg';
            amtText = hide ? '—' : '(' + formatMoney(Math.abs(it.amount)) + ')';
        } else {
            amtCls = 'cf-pos';
            amtText = hide ? '—' : formatMoney(it.amount);
        }

        var balCls = running < 0 ? 'cf-neg' : '';
        var balText = hide ? '—'
            : (running < 0 ? '(' + formatMoney(Math.abs(running)) + ')' : formatMoney(running));

        var rowCls = it.type === 'facility' ? 'cf-fac-row'
                   : (it.type === 'estimate' ? 'cf-est-row' : 'cf-source-row');

        var label = it.label;
        if (it.notes) {
            label += ' <span class="muted" style="font-size:0.72rem">(' + esc(it.notes) + ')</span>';
        }

        html += '<tr class="' + rowCls + '">'
             +  '<td class="cf-cat">' + label + '</td>'
             +  '<td dir="ltr">' + toFa(esc(it.date)) + '</td>'
             +  '<td class="num ' + amtCls + '">' + amtText + '</td>'
             +  '<td class="num ' + balCls + '">' + balText + '</td>'
             +  '</tr>';
    });

    html += '</tbody>';
    html += '</table></div></div>';

    document.getElementById('cf-result').innerHTML = html;
    document.getElementById('cf-count').textContent = toFa(items.length + (useBank ? 1 : 0) + (useCash ? 1 : 0)) + ' ردیف';

    var unitEl = document.getElementById('cf-unit');
    if (unitEl) unitEl.textContent = 'واحد: ' + currencyLabel();

    setTimeout(function () {
        var t = document.getElementById('cf-table');
        if (t && typeof makeTableResizable === 'function') {
            makeTableResizable(t);
        }
        if (typeof applyColVisibility === 'function') applyColVisibility('cf-table');
        if (typeof applyColWidths === 'function') applyColWidths('cf-table');
        if (typeof buildHeaderButtons === 'function') buildHeaderButtons();
    }, 30);

    if (typeof autoAttachReportHelpers === 'function') autoAttachReportHelpers();
}

(function injectCfdStyle() {
    if (document.getElementById('cfd-style-v6')) return;
    var s = document.createElement('style');
    s.id = 'cfd-style-v6';
    s.textContent = `
        .cfd-multi-wrap { position:relative; margin: 0 14px 14px 14px; z-index:50; }
        .cfd-multi-btn { width:100%; padding:10px 14px; background:var(--card-solid); border:1.5px solid var(--border); border-radius:12px; text-align:right; display:flex; justify-content:space-between; align-items:center; cursor:pointer; font-family:inherit; font-weight:700; color:var(--text); box-shadow:var(--shadow-sm); }
        .cfd-multi-btn:hover { border-color:var(--primary); }
        .cfd-multi-dropdown { position:absolute; top:calc(100% + 4px); left:0; right:0; background:var(--card-solid); border:1.5px solid var(--primary); border-radius:12px; box-shadow:var(--shadow-lg); display:none; flex-direction:column; max-height:320px; z-index:100; }
        .cfd-multi-dropdown.show { display:flex; }
        .cfd-multi-search { padding:8px; border-bottom:1px solid var(--border); background:var(--card-alt); }
        .cfd-multi-search input { width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:8px; font-family:inherit; outline:none; }
        .cfd-multi-search input:focus { border-color:var(--primary); }
        .cfd-multi-actions { display:flex; gap:8px; padding:8px; border-bottom:1px solid var(--border); background:var(--card-alt); }
        .cfd-multi-actions button { flex:1; padding:6px; background:var(--primary-light); color:var(--primary-dark); border:none; border-radius:6px; font-family:inherit; font-weight:700; cursor:pointer; font-size:0.8rem; }
        .cfd-multi-actions button:hover { background:var(--primary); color:#fff; }
        .cfd-multi-list { overflow-y:auto; padding:8px; display:flex; flex-direction:column; gap:4px; }
        .cfd-multi-item { display:flex; align-items:center; gap:8px; padding:6px 8px; border-radius:6px; cursor:pointer; font-size:0.85rem; }
        .cfd-multi-item:hover { background:var(--primary-soft); }
        .cfd-multi-item input[type=checkbox] { accent-color:var(--primary); width:16px; height:16px; }
        
        .cfd-sort-th { cursor:pointer; user-select:none; }
        .cfd-sort-th:hover { background:#c8dcef !important; }
    `;
    document.head.appendChild(s);
})();

function runCashFlowByDescReport() {
    injectCfCollapseStyle();
    initCfFilterCollapse();

    var fromD = normalizeDigits((document.getElementById('cfd-from').value || '').trim());
    var toD   = normalizeDigits((document.getElementById('cfd-to').value || '').trim());

    var yearStart = getActiveFiscalYearStart();
    if (!fromD) fromD = yearStart || todayJalaliStr();
    if (!toD) toD = todayJalaliStr();
    if (fromD > toD) {
        alert('تاریخ شروع باید قبل از پایان باشد.');
        return;
    }

    document.getElementById('cfd-from').value = fromD;
    document.getElementById('cfd-to').value = toD;

    var vtype    = document.getElementById('cfd-vtype').value;
    var stripB   = document.getElementById('cfd-strip-babet').checked;

    var accounts = DB.load('accounts', []);
    var effectiveAccs = {};
    accounts.forEach(function (a) { if (a.cfEffect) effectiveAccs[a.id] = true; });

    if (Object.keys(effectiveAccs).length === 0) {
        document.getElementById('cfd-result').innerHTML =
            '<div class="card"><p class="muted" style="text-align:center;padding:16px">'
            + '⚠️ هیچ معینی با گزینه «موثر در گزارش گردش وجه نقد» تعریف نشده است.</p></div>';
        document.getElementById('cfd-count').textContent = '۰';
        return;
    }

    var vouchers = (typeof permsFilterVouchers === 'function' ? permsFilterVouchers(DB.load('vouchers', [])) : DB.load('vouchers', [])).filter(function (v) {
        if (v.status !== 'approved') return false;
        if (v.date < fromD || v.date > toD) return false;
        if (vtype && v.type !== vtype) return false;
        return true;
    });

    function stripBabet(t) {
        if (!stripB) return t;
        return String(t || '').replace(/^\s*بابت\s*[:\-–]?\s*/, '').trim();
    }

    var buckets = {};
    vouchers.forEach(function (v) {
        (v.lines || []).forEach(function (l) {
            if (!l.account || !effectiveAccs[l.account]) return;
            var desc = stripBabet((l.description || '').trim()) || '(بدون شرح)';
            if (!buckets[desc]) buckets[desc] = { in: 0, out: 0, details: [] };
            var d = Number(l.debit) || 0;
            var c = Number(l.credit) || 0;
            buckets[desc].in += d;
            buckets[desc].out += c;
            buckets[desc].details.push({
                voucherId: v.id,
                date: v.date,
                number: v.number,
                desc: v.desc,
                accLabel: getAccountLabel(l.account, accounts),
                lineDesc: stripBabet(l.description || ''),
                debit: d,
                credit: c
            });
        });
    });

    _cfdBuckets = buckets;
    _cfdAllDescs = Object.keys(buckets).sort();

    if (_cfdSelectedDescs === null) {
        _cfdSelectedDescs = _cfdAllDescs.slice();
    } else {
        var newSel = _cfdAllDescs.filter(function(d) {
            return _cfdSelectedDescs.indexOf(d) !== -1;
        });
        if (_cfdSelectedDescs.length > 0) {
            _cfdAllDescs.forEach(function(d) {
                if (newSel.indexOf(d) === -1) newSel.push(d);
            });
        }
        _cfdSelectedDescs = newSel;
    }

    document.getElementById('cfd-result').innerHTML = '<div id="cfd-ms-container"></div><div id="cfd-tables-container"></div>';
    
    renderCfdMultiSelect();
    renderCfdTables();
}

function renderCfdMultiSelect() {
    var container = document.getElementById('cfd-ms-container');
    if (!container) return;
    
    var html = '<div class="cfd-multi-wrap">';
    html += '<button type="button" class="cfd-multi-btn" id="cfd-ms-btn">';
    html += '<span id="cfd-ms-btn-text">🏷 فیلتر بابت‌ها (' + toFa(_cfdSelectedDescs.length) + ' از ' + toFa(_cfdAllDescs.length) + ')</span>';
    html += '<span style="font-size:0.8rem;color:var(--text-muted)">▼</span>';
    html += '</button>';
    html += '<div class="cfd-multi-dropdown" id="cfd-ms-dropdown">';
    html += '<div class="cfd-multi-search"><input type="text" id="cfd-ms-search" placeholder="جستجو در بابت‌ها..." value="' + esc(_cfdSearchText) + '"></div>';
    html += '<div class="cfd-multi-actions"><button type="button" id="cfd-ms-all">انتخاب همه</button><button type="button" id="cfd-ms-none">لغو انتخاب همه</button></div>';
    html += '<div class="cfd-multi-list" id="cfd-ms-list">';
    
    _cfdAllDescs.forEach(function(desc) {
        var isChecked = _cfdSelectedDescs.indexOf(desc) !== -1 ? 'checked' : '';
        var match = !_cfdSearchText || desc.toLowerCase().indexOf(_cfdSearchText.toLowerCase()) !== -1;
        html += '<label class="cfd-multi-item" style="display:' + (match ? 'flex' : 'none') + '" data-desc="' + esc(desc) + '">';
        html += '<input type="checkbox" class="cfd-ms-cb" value="' + esc(desc) + '" ' + isChecked + '>';
        html += '<span>' + esc(desc) + '</span>';
        html += '</label>';
    });
    html += '</div></div></div>';
    
    container.innerHTML = html;
    
    var msBtn = document.getElementById('cfd-ms-btn');
    var msDd = document.getElementById('cfd-ms-dropdown');
    
    msBtn.onclick = function(e) {
        e.stopPropagation();
        msDd.classList.toggle('show');
        if (msDd.classList.contains('show')) document.getElementById('cfd-ms-search').focus();
    };
    
    if (!window._cfdOutsideBound) {
        window._cfdOutsideBound = true;
        document.addEventListener('click', function(e) {
            if (!e.target.closest('.cfd-multi-wrap')) {
                var dd = document.getElementById('cfd-ms-dropdown');
                if (dd) dd.classList.remove('show');
            }
        });
    }
    
    document.getElementById('cfd-ms-search').oninput = function() {
        _cfdSearchText = this.value;
        var q = _cfdSearchText.toLowerCase();
        document.querySelectorAll('#cfd-ms-list .cfd-multi-item').forEach(function(item) {
            var desc = item.getAttribute('data-desc').toLowerCase();
            item.style.display = desc.indexOf(q) !== -1 ? 'flex' : 'none';
        });
    };
    
    document.querySelectorAll('.cfd-ms-cb').forEach(function(cb) {
        cb.onchange = function(e) {
            if (e) e.stopPropagation();
            var val = this.value;
            if (this.checked) {
                if (_cfdSelectedDescs.indexOf(val) === -1) _cfdSelectedDescs.push(val);
            } else {
                _cfdSelectedDescs = _cfdSelectedDescs.filter(function(d) { return d !== val; });
            }
            document.getElementById('cfd-ms-btn-text').textContent = '🏷 فیلتر بابت‌ها (' + toFa(_cfdSelectedDescs.length) + ' از ' + toFa(_cfdAllDescs.length) + ')';
            renderCfdTables();
        };
    });
    
    document.getElementById('cfd-ms-all').onclick = function(e) {
        if (e) { e.stopPropagation(); e.preventDefault(); }
        _cfdSelectedDescs = _cfdAllDescs.slice();
        document.querySelectorAll('.cfd-ms-cb').forEach(function(cb) { cb.checked = true; });
        document.getElementById('cfd-ms-btn-text').textContent = '🏷 فیلتر بابت‌ها (' + toFa(_cfdSelectedDescs.length) + ' از ' + toFa(_cfdAllDescs.length) + ')';
        renderCfdTables();
    };
    
    document.getElementById('cfd-ms-none').onclick = function(e) {
        if (e) { e.stopPropagation(); e.preventDefault(); }
        _cfdSelectedDescs = [];
        document.querySelectorAll('.cfd-ms-cb').forEach(function(cb) { cb.checked = false; });
        document.getElementById('cfd-ms-btn-text').textContent = '🏷 فیلتر بابت‌ها (' + toFa(_cfdSelectedDescs.length) + ' از ' + toFa(_cfdAllDescs.length) + ')';
        renderCfdTables();
    };
}

function renderCfdTables() {
    var container = document.getElementById('cfd-tables-container');
    if (!container) return;
    
    var keys = _cfdAllDescs.filter(function(k) {
        return _cfdSelectedDescs.indexOf(k) !== -1;
    });
    
    var onlyBalEl = document.getElementById('cfd-only-balance');
    var onlyBal = onlyBalEl ? onlyBalEl.checked : false;
    
    if (onlyBal) {
        keys = keys.filter(function (k) {
            return Math.abs(_cfdBuckets[k].in - _cfdBuckets[k].out) > 0.5;
        });
    }
    
    var viewMode = document.getElementById('cfd-view').value;
    var hide = getHideState('cfd');
    
    if (keys.length === 0) {
        container.innerHTML = '<div class="card" style="margin-top:10px"><p class="muted" style="text-align:center;padding:20px">هیچ بابت موردنظری انتخاب نشده است. (از منوی بالا بابت‌ها را انتخاب کنید)</p></div>';
        document.getElementById('cfd-count').textContent = '۰ دسته';
        var unitEl = document.getElementById('cfd-unit');
        if (unitEl) unitEl.textContent = 'واحد: ' + currencyLabel();
        return;
    }

    keys.sort(function(a, b) {
        var va, vb;
        var col = _cfdSort.col;
        if (col === 'name') { va = a; vb = b; }
        else if (col === 'in') { va = _cfdBuckets[a].in; vb = _cfdBuckets[b].in; }
        else if (col === 'out') { va = _cfdBuckets[a].out; vb = _cfdBuckets[b].out; }
        else if (col === 'bal') { va = _cfdBuckets[a].in - _cfdBuckets[a].out; vb = _cfdBuckets[b].in - _cfdBuckets[b].out; }
        else if (col === 'count') { va = _cfdBuckets[a].details.length; vb = _cfdBuckets[b].details.length; }
        else if (col === 'pct') { va = (_cfdBuckets[a].in - _cfdBuckets[a].out); vb = (_cfdBuckets[b].in - _cfdBuckets[b].out); }
        else { va = a; vb = b; }

        if (typeof va === 'number' && typeof vb === 'number') {
            return _cfdSort.dir === 'asc' ? va - vb : vb - va;
        }
        return _cfdSort.dir === 'asc' ? String(va).localeCompare(String(vb), 'fa') : String(vb).localeCompare(String(va), 'fa');
    });
    
    var html = '';
    
    if (viewMode === 'main' || viewMode === 'full') {
        html += '<div class="cfd-section-title">📋 گزارش اصلی</div>';
        html += '<div class="cfd-scroll-wrap"><div class="table-wrap"><table class="report-table data-table" id="cfd-table" data-table-id="cfd-table"><thead>';
        
        var sortIcon = function(col) { return _cfdSort.col === col ? (_cfdSort.dir === 'asc' ? ' ▲' : ' ▼') : ' ⇅'; };
        
        html += '<tr>';
        html += '<th style="width:40px">#</th>';
        html += '<th class="cfd-sort-th" data-sort="name">بابت / شرح ' + sortIcon('name') + '</th>';
        html += '<th class="cfd-sort-th" data-sort="in">ورود (بدهکار) ' + sortIcon('in') + '</th>';
        html += '<th class="cfd-sort-th" data-sort="out">خروج (بستانکار) ' + sortIcon('out') + '</th>';
        html += '<th class="cfd-sort-th" data-sort="bal">مانده ' + sortIcon('bal') + '</th>';
        html += '<th class="cfd-sort-th" data-sort="count">تعداد ' + sortIcon('count') + '</th>';
        html += '<th class="cfd-sort-th" data-sort="pct">درصد ' + sortIcon('pct') + '</th>';
        html += '</tr></thead><tbody>';

        var tIn = 0, tOut = 0;
        var grandAbs = Object.keys(_cfdBuckets).reduce(function(s, k) { return s + Math.abs(_cfdBuckets[k].in - _cfdBuckets[k].out); }, 0) || 1;

        keys.forEach(function (k, i) {
            var b = _cfdBuckets[k];
            var bal = b.in - b.out;
            tIn += b.in;
            tOut += b.out;
            var pct = (bal / grandAbs) * 100;
            var pctCls = pct >= 0 ? 'cr' : 'dr';
            var pctText = pct < 0 ? '(' + toFa(Math.abs(pct).toFixed(2)) + '٪)' : '+' + toFa(Math.abs(pct).toFixed(2)) + '٪';

            html += '<tr>';
            html += '<td class="num">' + toFa(i + 1) + '</td>';
            html += '<td><strong>' + esc(k) + '</strong></td>';
            html += '<td class="num" style="color:#1e9e6a">' + (hide ? '—' : (b.in ? moneyHtml(b.in) : '—')) + '</td>';
            html += '<td class="num" style="color:#c0392b">' + (hide ? '—' : (b.out ? moneyHtml(b.out) : '—')) + '</td>';
            html += '<td class="num" style="font-weight:bold">' + (hide ? '—' : moneyHtml(bal)) + '</td>';
            html += '<td class="num">' + toFa(b.details.length) + '</td>';
            html += '<td class="num ' + pctCls + '">' + (hide ? '—' : pctText) + '</td>';
            html += '</tr>';
        });

        html += '</tbody><tfoot><tr><td colspan="2" style="text-align:left">جمع کل</td>';
        html += '<td class="num" style="color:#1e9e6a">' + (hide ? '—' : moneyHtml(tIn)) + '</td>';
        html += '<td class="num" style="color:#c0392b">' + (hide ? '—' : moneyHtml(tOut)) + '</td>';
        html += '<td class="num">' + (hide ? '—' : moneyHtml(tIn - tOut)) + '</td><td></td>';
        html += '<td class="num">' + (hide ? '—' : (tIn - tOut < 0 ? '(۱۰۰.۰۰٪)' : '+۱۰۰.۰۰٪')) + '</td></tr></tfoot>';
        html += '</table></div></div>';
    }

    if (viewMode === 'details' || viewMode === 'full') {
        if (viewMode === 'full') {
            html += '<div class="cfd-section-title" style="margin-top:22px">📖 جزئیات اسناد</div>';
        } else {
            html += '<div class="cfd-section-title">📖 جزئیات اسناد</div>';
        }

        keys.forEach(function (k2, j) {
            var b2 = _cfdBuckets[k2];

            html += '<div class="cfd-group" style="margin-top:14px">'
                 +   '<div class="cfd-head" onclick="this.nextElementSibling.classList.toggle(\'show\')">'
                 +     '<div class="cfd-title">' + esc(k2) + '</div>'
                 +     '<div class="cfd-nums">'
                 +       '<span class="n in">ورود: ' + (hide ? '—' : moneyHtml(b2.in)) + '</span>'
                 +       '<span class="n out">خروج: ' + (hide ? '—' : moneyHtml(b2.out)) + '</span>'
                 +       '<span class="n bal">مانده: ' + (hide ? '—' : moneyHtml(b2.in - b2.out)) + '</span>'
                 +     '</div>'
                 +   '</div>'
                 +   '<div class="cfd-details">'
                 +     '<div class="cfd-hscroll">'
                 +       '<table class="data-table cfd-detail-table" data-table-id="cfd-detail-' + j + '">'
                 +         '<thead><tr><th>#</th>'
                 +         '<th>تاریخ</th>'
                 +         '<th>شماره</th>'
                 +         '<th>شرح سند</th>'
                 +         '<th>حساب</th>'
                 +         '<th>شرح قلم</th>'
                 +         '<th>بدهکار</th>'
                 +         '<th>بستانکار</th>'
                 +         '<th>عملیات</th></tr></thead><tbody>';

            for (var di = 0; di < b2.details.length; di++) {
                var d2 = b2.details[di];
                html += '<tr class="cfd-row" data-vid="' + d2.voucherId + '" style="cursor:pointer">'
                     +   '<td>' + toFa(di + 1) + '</td>'
                     +   '<td dir="ltr">' + toFa(d2.date) + '</td>'
                     +   '<td dir="ltr">' + toFa(d2.number) + '</td>'
                     +   '<td>' + esc(d2.desc || '') + '</td>'
                     +   '<td>' + esc(d2.accLabel) + '</td>'
                     +   '<td>' + esc(d2.lineDesc) + '</td>'
                     +   '<td class="num dr">' + (hide ? '—' : (d2.debit ? moneyHtml(d2.debit) : '—')) + '</td>'
                     +   '<td class="num cr">' + (hide ? '—' : (d2.credit ? moneyHtml(d2.credit) : '—')) + '</td>'
                     +   '<td><button class="row-btn edit" data-vid="' + d2.voucherId + '" title="ویرایش سند">✎</button></td>'
                     + '</tr>';
            }
            html += '</tbody></table></div></div></div>';
        });
    }

    container.innerHTML = html;
    
    document.getElementById('cfd-count').textContent = toFa(keys.length) + ' دسته';
    var unitEl = document.getElementById('cfd-unit');
    if (unitEl) unitEl.textContent = 'واحد: ' + currencyLabel();

    bindCfdTableEvents();
}

function bindCfdTableEvents() {
    document.querySelectorAll('#cfd-result .cfd-row').forEach(function (row) {
        if (row.dataset.bound) return;
        row.dataset.bound = '1';
        row.addEventListener('click', function (e) {
            if (e.target.closest('button')) return;
            var vid = this.getAttribute('data-vid');
            if (typeof openVoucherForEditById === 'function') openVoucherForEditById(vid);
        });
    });

    document.querySelectorAll('#cfd-result .row-btn.edit').forEach(function (btn) {
        if (btn.dataset.bound) return;
        btn.dataset.bound = '1';
        btn.addEventListener('click', function (e) {
            e.stopPropagation();
            var vid = this.getAttribute('data-vid');
            if (typeof openVoucherForEditById === 'function') openVoucherForEditById(vid);
        });
    });

    document.querySelectorAll('#cfd-table .cfd-sort-th').forEach(function(th) {
        if (th.dataset.bound) return;
        th.dataset.bound = '1';
        th.addEventListener('click', function(e) {
            if (e.target.tagName === 'INPUT') return;
            if (e.target.closest('.col-filter-btn')) return;
            var col = this.getAttribute('data-sort');
            if (_cfdSort.col === col) {
                _cfdSort.dir = _cfdSort.dir === 'asc' ? 'desc' : 'asc';
            } else {
                _cfdSort.col = col;
                _cfdSort.dir = 'asc';
            }
            renderCfdTables();
        });
    });

    setTimeout(function () {
        var t = document.getElementById('cfd-table');
        if (t && typeof makeTableResizable === 'function') makeTableResizable(t);

        document.querySelectorAll('#cfd-result .cfd-detail-table').forEach(function (tt) {
            if (typeof makeTableResizable === 'function') makeTableResizable(tt);
        });

        if (typeof applyColVisibility === 'function') applyColVisibility('cfd-table');
        if (typeof applyColWidths === 'function') applyColWidths('cfd-table');
        if (typeof buildHeaderButtons === 'function') buildHeaderButtons();
    }, 50);
}

function buildCashFlowDescSummaryForDash() {
    var d = new Date();
    var j = toJalali(d.getFullYear(), d.getMonth() + 1, d.getDate());
    var fromD = j[0] + '/01/01';
    var today = j[0] + '/' + pad2(j[1]) + '/' + pad2(j[2]);

    var accounts = DB.load('accounts', []);
    var effectiveAccs = {};
    accounts.forEach(function (a) { if (a.cfEffect) effectiveAccs[a.id] = true; });

    var vouchers = DB.load('vouchers', []).filter(function (v) {
        return v.status === 'approved' && v.date >= fromD && v.date <= today;
    });

    var buckets = {};
    vouchers.forEach(function (v) {
        (v.lines || []).forEach(function (l) {
            if (!l.account || !effectiveAccs[l.account]) return;
            var desc = String(l.description || '').trim()
                .replace(/^\s*بابت\s*[:\-–]?\s*/, '').trim() || '(بدون شرح)';
            if (!buckets[desc]) buckets[desc] = { in: 0, out: 0 };
            buckets[desc].in  += Number(l.debit) || 0;
            buckets[desc].out += Number(l.credit) || 0;
        });
    });

    return Object.keys(buckets).map(function (k) {
        return { label: k, bal: buckets[k].in - buckets[k].out };
    }).sort(function (a, b) {
        return Math.abs(b.bal) - Math.abs(a.bal);
    }).slice(0, 8);
}

/* ============================================================
   ✅ v2.8.7 — چاپ اختصاصی با پشتیبانی از افقی/عمودی و Fit to Page
   (همان الگوی گزارش دفاتر — printLedgerReport)
   ✅ v2.8.8 — فونت ۱۲ + فیت کامل ستون‌های تاریخ/مبالغ/مانده در خط
   (بدون شکستن خط) + همهٔ فضای آزادشده به ستون «عنوان دسته»
   ============================================================ */
function cfDateRangeText(fromId, toId) {
    var f = normalizeDigits((document.getElementById(fromId) || {}).value || '').trim();
    var t = normalizeDigits((document.getElementById(toId) || {}).value || '').trim();
    if (!f && !t) return '';
    return 'از تاریخ: ' + toFa(f) + (t ? ' | تا تاریخ: ' + toFa(t) : '');
}

/* نوع ستون بر اساس متن سرستون (پس از حذف آیکون‌های مرتب‌سازی) */
function cfColType(headerText) {
    var h = (headerText || '').replace(/[▲▼⇅↕]/g, ' ').replace(/\s+/g, ' ').trim();
    if (h.indexOf('عملیات') > -1) return 'drop';   /* ستون دکمه‌ها — در چاپ حذف می‌شود */
    if (h.indexOf('تاریخ') > -1) return 'date';
    if (h === '#' || h.indexOf('تعداد') > -1 || h.indexOf('درصد') > -1 || h.indexOf('شماره') > -1) return 'small';
    if (h.indexOf('مبلغ') > -1 || h.indexOf('واریز') > -1 || h.indexOf('برداشت') > -1 ||
        h.indexOf('ورود') > -1 || h.indexOf('خروج') > -1 || h.indexOf('مانده') > -1 ||
        h.indexOf('بدهکار') > -1 || h.indexOf('بستانکار') > -1 || h.indexOf('جمع') > -1) return 'amount';
    return 'text';
}

/* تخمین پهنای متن با فونت ۱۲pt (تقریباً ۹.۵px برای رقم/حرف فارسی) */
function cfTextWidth(s) {
    var w = 0;
    s = (s || '').replace(/\s+/g, ' ').trim();
    for (var i = 0; i < s.length; i++) {
        var ch = s.charAt(i);
        if (', . ( ) /'.indexOf(ch) > -1) w += 4.5;
        else if (ch === '—' || ch === 'ـ') w += 12;
        else w += 9.5;
    }
    return w;
}

var CFP_NUMERIC_RE = /^[+()\u200c،,.\s۰-۹0-9٪%\-]+$/;
function cfIsNumericText(s) {
    s = (s || '').trim();
    return !!s && CFP_NUMERIC_RE.test(s) && /[۰-۹0-9]/.test(s);
}

function printCashflowReport(selector, title, orientation, dateRange) {
    var activePage = document.querySelector('.page.active');
    var targetEl = activePage ? activePage.querySelector(selector) : null;
    if (!targetEl) targetEl = document.querySelector(selector);
    if (!targetEl) { alert('محتوایی برای چاپ یافت نشد.'); return; }

    var clone = targetEl.cloneNode(true);

    /* پهنای ناحیهٔ چاپ (بدون حاشیه‌ها) بر اساس جهت — برای گارد فیت */
    var pageW = (orientation === 'landscape') ? 1092 : 763;

    // ✅ ۱. برای هر جدول: حذف ستون‌های مخفی + حذف ستون «عملیات» + عرض هوشمند
    var srcTables = targetEl.querySelectorAll('table');
    var cloneTables = clone.querySelectorAll('table');
    for (var t = 0; t < cloneTables.length; t++) {
        var tbl = cloneTables[t];

        /* ۱-الف) حذف ستون‌های مخفی (طبق DOM اصلی) */
        var hiddenIndices = [];
        if (srcTables[t]) {
            var srcThs = srcTables[t].querySelectorAll('thead th');
            for (var i = 0; i < srcThs.length; i++) {
                if (srcThs[i].style.display === 'none') hiddenIndices.push(i);
            }
        }
        if (hiddenIndices.length) {
            var allRows0 = tbl.querySelectorAll('tr');
            for (var r0 = 0; r0 < allRows0.length; r0++) {
                for (var k = hiddenIndices.length - 1; k >= 0; k--) {
                    var idx0 = hiddenIndices[k];
                    if (allRows0[r0].children[idx0]) allRows0[r0].children[idx0].remove();
                }
            }
        }

        /* ۱-ب) حذف ستون «عملیات» (ستون دکمه‌ها — روی کاغذ بی‌معناست) */
        var dropIndices = [];
        var thsNow = tbl.querySelectorAll('thead th');
        for (var d = 0; d < thsNow.length; d++) {
            if (cfColType(thsNow[d].textContent) === 'drop') dropIndices.push(d);
        }
        if (dropIndices.length) {
            var allRowsD = tbl.querySelectorAll('tr');
            for (var rd = 0; rd < allRowsD.length; rd++) {
                for (var kd = dropIndices.length - 1; kd >= 0; kd--) {
                    var idxD = dropIndices[kd];
                    if (allRowsD[rd].children[idxD]) allRowsD[rd].children[idxD].remove();
                }
            }
        }

        /* ۱-ج) رفع فضای خالی در چاپ: کلاس table-wrap روی کانتینر همان جدول */
        var wrap = tbl.closest('.table-wrap');
        if (wrap) {
            wrap.style.overflow = 'visible';
            wrap.style.display = 'block';
            wrap.style.width = '100%';
        }

        /* ✅ ۱-د) عرض هوشمند (v2.8.8):
           - ستون‌های تاریخ/مبالغ/مانده/تعداد/درصد: پهنای «اندازه‌گیری‌شده» + nowrap ⇒ همیشه فیت، در افقی و عمودی
           - ستون‌های متنی (عنوان دسته / بابت / شرح): عرض auto ⇒ تمام فضای آزادشده به آن‌ها می‌رسد */
        tbl.style.tableLayout = 'fixed';
        tbl.style.width = '100%';
        var oldColgroup = tbl.querySelector('colgroup');
        if (oldColgroup) oldColgroup.remove();

        var ths = tbl.querySelectorAll('thead th');
        var nCols = ths.length;
        var newColgroup = document.createElement('colgroup');

        if (nCols > 0) {
            var types = [];
            var colW = [];
            var gi, ci;
            for (gi = 0; gi < nCols; gi++) {
                types.push(cfColType(ths[gi].textContent));
                colW.push(0);
                ths[gi].style.width = '';   /* پاک‌کردن عرض این‌لاین سرستون (#) */
            }

            /* اندازه‌گیری: پهنای هر ستون عددی/تاریخی = ماکسیمم پهنای سرستون و سلول‌های همان ستون */
            var allRows = tbl.querySelectorAll('tr');
            var globalNumFloor = 0;   /* بزرگ‌ترین عدد کل جدول (مثلاً جمع کل tfoot) برای فیت تضمینی مبالغ */
            for (var ri = 0; ri < allRows.length; ri++) {
                var tr = allRows[ri];
                var aligned = tr.children.length === nCols;
                for (ci = 0; ci < tr.children.length; ci++) {
                    var cell = tr.children[ci];
                    if (!cell || (cell.tagName !== 'TD' && cell.tagName !== 'TH')) continue;
                    var txt = (cell.textContent || '').replace(/\s+/g, ' ').trim();
                    if (!txt) continue;
                    var wHere = cfTextWidth(txt) + (cell.tagName === 'TH' ? 8 : 0);
                    if (cfIsNumericText(txt)) {
                        if (wHere > globalNumFloor) globalNumFloor = wHere;
                        if (aligned && (types[ci] === 'date' || types[ci] === 'amount' || types[ci] === 'small')) {
                            if (wHere > colW[ci]) colW[ci] = wHere;
                        }
                    } else if (aligned && (types[ci] === 'date' || types[ci] === 'amount' || types[ci] === 'small')) {
                        /* سرستون‌های متنی مثل «مانده در خط» یا «ورود (بدهکار)» هم نباید بشکنند */
                        if (wHere > colW[ci]) colW[ci] = wHere;
                    }
                }
            }

            /* پهنای نهایی ستون‌های فیت: اندازه‌گیری + پدینگ/حاشیه + حداقل نوع */
            var fixedSum = 0, textCount = 0;
            var PAD = 16;
            for (gi = 0; gi < nCols; gi++) {
                if (types[gi] === 'text') { textCount++; continue; }
                var minW = types[gi] === 'date' ? 78 : (types[gi] === 'small' ? 46 : 84);
                var w = colW[gi] + PAD;
                if (types[gi] === 'amount' && globalNumFloor + PAD > w) w = globalNumFloor + PAD;
                if (w < minW) w = minW;
                if (w > 300) w = 300;
                colW[gi] = w;
                fixedSum += w;
            }

            /* گارد فیت: مجموع ستون‌های فیت حداکثر ۷۸٪ عرض کاغذ — باقی برای ستون‌های متنی */
            var maxFixed = Math.round(pageW * 0.78);
            if (fixedSum > maxFixed && fixedSum > 0) {
                var scale = maxFixed / fixedSum;
                for (gi = 0; gi < nCols; gi++) {
                    if (types[gi] !== 'text') {
                        colW[gi] = Math.round(colW[gi] * scale);
                    }
                }
            }
            /* اگر هیچ ستون متنی نبود، ستون‌های فیت کل عرض را به نسبت بگیرند */
            if (textCount === 0 && fixedSum > 0) {
                var scale2 = pageW / fixedSum;
                for (gi = 0; gi < nCols; gi++) colW[gi] = Math.round(colW[gi] * scale2);
            }

            /* colgroup: ستون‌های فیت px؛ ستون‌های متنی auto (سهم مساوی از فضای آزادشده) */
            for (gi = 0; gi < nCols; gi++) {
                var col = document.createElement('col');
                col.style.width = (types[gi] === 'text') ? 'auto' : Math.round(colW[gi]) + 'px';
                newColgroup.appendChild(col);
            }

            /* کلاس‌گذاری سلول‌ها: cfp-fit (بدون شکستن خط) / cfp-txt (راست‌چین، جذب فضای آزاد) */
            for (ri = 0; ri < allRows.length; ri++) {
                var tr2 = allRows[ri];
                var aligned2 = tr2.children.length === nCols;
                for (ci = 0; ci < tr2.children.length; ci++) {
                    var cell2 = tr2.children[ci];
                    if (!cell2 || (cell2.tagName !== 'TD' && cell2.tagName !== 'TH')) continue;
                    if (aligned2) {
                        if (types[ci] === 'text') {
                            if (cell2.tagName === 'TD') cell2.classList.add('cfp-txt');
                        } else {
                            cell2.classList.add('cfp-fit');
                        }
                    } else {
                        /* ردیف‌های ناهم‌تراز (مثل tfoot با colspan): تشخیص از محتوا */
                        if (cfIsNumericText((cell2.textContent || '').trim())) cell2.classList.add('cfp-fit');
                        else if (cell2.tagName === 'TD') cell2.classList.add('cfp-txt');
                    }
                }
            }
        } else {
            var col1 = document.createElement('col');
            col1.style.width = 'auto';
            newColgroup.appendChild(col1);
        }
        tbl.insertBefore(newColgroup, tbl.firstChild);
    }

    // ✅ ۲. حذف دکمه‌ها و عناصر غیرچاپی
    var toRemove = clone.querySelectorAll('button, .row-actions, .no-print, .print-hide, .col-resizer, .col-filter-btn');
    for (var r = 0; r < toRemove.length; r++) toRemove[r].remove();

    var pageSize = (orientation === 'landscape') ? 'A4 landscape' : 'A4 portrait';

    var htmlContent =
        '<!DOCTYPE html><html dir="rtl" lang="fa"><head><meta charset="UTF-8"><title>' + esc(title) + '</title>' +
        '<style>' +
        '@page { ' +
            'size: ' + pageSize + '; ' +
            'margin: 4mm 4mm 8mm 4mm; ' +
            '@bottom-center { content: "صفحه " counter(page) " از " counter(pages); font-family: Tahoma; font-size: 7pt; color: #475569; font-weight: bold; } ' +
            '@top-center { content: "' + esc(title) + '"; font-family: Tahoma; font-size: 7pt; color: #94a3b8; } ' +
        '}' +
        'body { font-family: Tahoma, Arial, sans-serif; direction: rtl; color: #000; margin: 0; padding: 0; }' +
        '.header { text-align: center; margin-bottom: 6px; padding-bottom: 4px; border-bottom: 2px solid #1e40af; }' +
        '.header h1 { font-size: 14pt; margin: 0 0 3px 0; color: #1e40af; font-weight: 900; }' +
        '.date-range { font-size: 10pt; color: #475569; font-weight: bold; }' +
        '.table-wrap { overflow: visible !important; width: 100% !important; }' +
        'table { width: 100% !important; table-layout: fixed !important; border-collapse: collapse; margin-bottom: 0 !important; page-break-inside: auto !important; }' +
        'th, td { border: 1px solid #64748b; padding: 3px 4px !important; text-align: center; vertical-align: middle; font-size: 12pt !important; overflow-wrap: break-word; line-height: 1.3; }' +
        'th { background-color: #e2e8f0 !important; font-weight: bold !important; color: #1e40af; font-size: 12pt !important; }' +
        '/* ✅ v2.8.8: ستون‌های تاریخ/مبالغ/مانده هرگز نمی‌شکنند — همیشه فیت */' +
        '.cfp-fit { white-space: nowrap !important; overflow-wrap: normal !important; word-wrap: normal !important; word-break: normal !important; hyphens: none !important; }' +
        '/* ✅ v2.8.8: ستون متنی (عنوان دسته / بابت / شرح) — راست‌چین و جاذب فضای آزادشده */' +
        'td.cfp-txt { text-align: right !important; }' +
        'th.cfp-txt { text-align: right !important; }' +
        '.cf-cat .muted { font-size: 9pt !important; }' +
        '.num { direction: ltr; font-family: Arial, Tahoma, sans-serif; font-variant-numeric: tabular-nums; }' +
        'td.cf-neg, .neg-money { color: #dc2626 !important; font-weight: 800; }' +
        'td.cf-pos { color: #059669 !important; }' +
        'tr.cf-bank-row td, tr.cf-cash-row td { background-color: #f1f5f9 !important; font-weight: 800 !important; }' +
        'tr { page-break-inside: avoid !important; page-break-after: auto !important; }' +
        'thead { display: table-header-group; }' +
        '.row-actions, button, .print-hide { display: none !important; }' +
        '</style></head><body>' +
        '<div class="header">' +
            '<h1>' + esc(title) + '</h1>' +
            (dateRange ? '<div class="date-range">' + esc(dateRange) + '</div>' : '') +
        '</div>' +
        '<div>' + clone.innerHTML + '</div>' +
        '</body></html>';

    // ✅ چاپ نیتیو (اندروید) یا iframe مخفی (مرورگر) — همان زیرساخت گزارش دفاتر
    printHtmlContent(htmlContent, { title: title });
}

/* ============================================================
   ✅ bind دکمه‌ها
   ============================================================ */
function bindCashFlowReportButtons() {
    injectCfCollapseStyle();
    initCfFilterCollapse();

    var runCf = document.getElementById('cf-run');
    if (runCf && !runCf.dataset.bound) {
        runCf.dataset.bound = '1';
        runCf.addEventListener('click', runCashFlowReport);
    }

    var todayCf = document.getElementById('cf-today');
    if (todayCf && !todayCf.dataset.bound) {
        todayCf.dataset.bound = '1';
        todayCf.addEventListener('click', function () {
            var t = todayJalaliStr();
            var active = DB.load('fiscalPeriods', []).find(function (p) { return p.id === state.activePeriodId; });
            document.getElementById('cf-from').value = t;
            document.getElementById('cf-to').value = active && active.to ? active.to : t;
            runCashFlowReport();
        });
    }

    var printCf = document.getElementById('cf-print');
    if (printCf) {
        // ✅ v2.8.7 — سلکت جهت چاپ افقی/عمودی (مانند گزارش دفاتر)
        if (!document.getElementById('cf-print-orientation')) {
            var cfSel = document.createElement('select');
            cfSel.id = 'cf-print-orientation';
            cfSel.style.cssText = 'padding: 0 16px; border-radius: 12px; border: 1.5px solid var(--primary); background: var(--primary-light); color: var(--primary-dark); font-family: inherit; font-size: 0.9rem; font-weight: 800; cursor: pointer; height: 42px; display: inline-flex; align-items: center; outline: none;';
            cfSel.innerHTML = '<option value="landscape">🖨 افقی (Fit to Page)</option><option value="portrait">🖨 عمودی (Portrait)</option>';
            printCf.parentNode.insertBefore(cfSel, printCf);
        }
        if (!printCf.dataset.bound) {
            printCf.dataset.bound = '1';
            printCf.addEventListener('click', function () {
                var orientEl = document.getElementById('cf-print-orientation');
                var orient = orientEl ? orientEl.value : 'landscape';
                if (typeof printCashflowReport === 'function') {
                    printCashflowReport('#cf-result', 'پیش‌بینی روزانه نقدینگی', orient, cfDateRangeText('cf-from', 'cf-to'));
                } else if (typeof printHtmlReport === 'function') {
                    printHtmlReport('#cf-result', 'پیش‌بینی روزانه نقدینگی');
                } else {
                    alert('تابع چاپ در دسترس نیست.');
                }
            });
        }
    }

    var exportCf = document.getElementById('cf-export');
    if (exportCf && !exportCf.dataset.bound) {
        exportCf.dataset.bound = '1';
        exportCf.addEventListener('click', function () {
            if (typeof exportReportTable === 'function') {
                exportReportTable('#cf-result', 'پیش‌بینی-روزانه-نقدینگی');
            } else {
                alert('تابع اکسل در دسترس نیست.');
            }
        });
    }

    var runCfd = document.getElementById('cfd-run');
    if (runCfd && !runCfd.dataset.bound) {
        runCfd.dataset.bound = '1';
        runCfd.addEventListener('click', runCashFlowByDescReport);
    }

    var todayCfd = document.getElementById('cfd-today');
    if (todayCfd && !todayCfd.dataset.bound) {
        todayCfd.dataset.bound = '1';
        todayCfd.addEventListener('click', function () {
            var t = todayJalaliStr();
            document.getElementById('cfd-from').value = t;
            document.getElementById('cfd-to').value = addJalaliDays(t, 30);
            runCashFlowByDescReport();
        });
    }

    var printCfd = document.getElementById('cfd-print');
    if (printCfd) {
        // ✅ v2.8.7 — سلکت جهت چاپ افقی/عمودی (مانند گزارش دفاتر)
        if (!document.getElementById('cfd-print-orientation')) {
            var cfdSel = document.createElement('select');
            cfdSel.id = 'cfd-print-orientation';
            cfdSel.style.cssText = 'padding: 0 16px; border-radius: 12px; border: 1.5px solid var(--primary); background: var(--primary-light); color: var(--primary-dark); font-family: inherit; font-size: 0.9rem; font-weight: 800; cursor: pointer; height: 42px; display: inline-flex; align-items: center; outline: none;';
            cfdSel.innerHTML = '<option value="landscape">🖨 افقی (Fit to Page)</option><option value="portrait">🖨 عمودی (Portrait)</option>';
            printCfd.parentNode.insertBefore(cfdSel, printCfd);
        }
        if (!printCfd.dataset.bound) {
            printCfd.dataset.bound = '1';
            printCfd.addEventListener('click', function () {
                var orientEl = document.getElementById('cfd-print-orientation');
                var orient = orientEl ? orientEl.value : 'landscape';
                if (typeof printCashflowReport === 'function') {
                    printCashflowReport('#cfd-result', 'گردش وجه نقد', orient, cfDateRangeText('cfd-from', 'cfd-to'));
                } else if (typeof printHtmlReport === 'function') {
                    printHtmlReport('#cfd-result', 'گردش وجه نقد');
                }
            });
        }
    }

    var exportCfd = document.getElementById('cfd-export');
    if (exportCfd && !exportCfd.dataset.bound) {
        exportCfd.dataset.bound = '1';
        exportCfd.addEventListener('click', function () {
            if (typeof exportReportTable === 'function') {
                exportReportTable('#cfd-result', 'گردش-وجه-نقد');
            }
        });
    }

    var onlyBal = document.getElementById('cfd-only-balance');
    if (onlyBal && !onlyBal.dataset.bound) {
        onlyBal.dataset.bound = '1';
        onlyBal.addEventListener('change', runCashFlowByDescReport);
    }
}

window.moneyHtml                       = moneyHtml;
window.moneyText                       = moneyText;
window.fmtFor                          = function (n, key) {
    if (typeof getHideState === 'function' && getHideState(key)) return '—';
    return moneyHtml(n);
};
window.fmtRep                          = function (n, key) { return window.fmtFor(n, key); };
window.formatMoneyHTML                 = function (n) { return moneyHtml(n); };
window.computeBankBalanceLatest        = computeBankBalanceLatest;
window.computeCashBoxBalanceLatest     = computeCashBoxBalanceLatest;
window.computeBankBalanceAtDate        = computeBankBalanceAtDate;
window.getActiveFiscalYearStart        = getActiveFiscalYearStart;
window.runCashFlowReport               = runCashFlowReport;
window.runCashFlowByDescReport         = runCashFlowByDescReport;
window.buildCashFlowDescSummaryForDash = buildCashFlowDescSummaryForDash;
window.bindCashFlowReportButtons       = bindCashFlowReportButtons;
window.printCashflowReport             = printCashflowReport;

console.log('✅ [modules/reports/cashflow.js] loaded');
