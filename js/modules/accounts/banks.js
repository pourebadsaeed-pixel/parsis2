/* ============================================================
   پارسیس — حساب‌های بانکی
   مسیر: js/modules/accounts/banks.js
   نسخه اصلاح‌شده: bind idempotent با onclick (رفع باگ ذخیره چندباره)
   ============================================================ */
'use strict';

function refreshBankTypeSelect() {
    var sel = document.getElementById('ba-type');
    if (!sel) return;
    sel.innerHTML = '<option value="">— نوع —</option>';
    for (var i = 0; i < state.bankTypes.length; i++) {
        var o = document.createElement('option');
        o.value = state.bankTypes[i];
        o.textContent = state.bankTypes[i];
        sel.appendChild(o);
    }
}

/* helper: نمایش مبلغ با پرانتز برای منفی */
function _fmtMoneyParen(n) {
    n = Number(n) || 0;
    if (n < 0) return '(' + formatMoney(Math.abs(n)) + ')';
    return formatMoney(n);
}

function renderBankAccountsList() {
    var list = (typeof permsFilterList === 'function' ? permsFilterList('bank', DB.load('bankAccounts', [])) : DB.load('bankAccounts', []));
    if (!Array.isArray(list)) list = [];
    list = list.filter(function(x) { return x && typeof x === 'object'; });

    var filterEl = document.getElementById('ba-filter');
    var filter = (filterEl ? filterEl.value : '').toLowerCase();
    var tb = document.getElementById('ba-list-body');
    if (!tb) return;
    tb.innerHTML = '';

    var shown = 0;
    var filtered = list.filter(function (b) {
        if (filter) {
            var hay = ((b.bank || '') + ' '
                     + (b.branchName || '') + ' '
                     + (b.card || '') + ' '
                     + (b.account || '') + ' '
                     + (b.iban || '')).toLowerCase();
            if (hay.indexOf(filter) === -1) return false;
        }
        return true;
    });

    /* Pre-compute balances */
    var balanceCache = {};
    var balFn = (typeof getBankBalance === 'function') ? getBankBalance : function() { return 0; };
    filtered.forEach(function(b) { balanceCache[b.id] = balFn(b.id); });

    try {
        filtered = applyTableSort('ba-table', filtered, function (b, k) {
            if (k === 'order') return Number(b.order) || 9999;
            if (k === 'minBalance') return Number(b.minBalance) || 0;
            if (k === 'balance') return balanceCache[b.id] || 0;
            if (k === 'diff') return (balanceCache[b.id] || 0) - (Number(b.minBalance) || 0);
            return b[k] || '';
        });
    } catch(e) {}

    var hide = (typeof getHideState === 'function') ? getHideState('ba-list') : false;

    for (var i = 0; i < filtered.length; i++) {
        var b = filtered[i];
        shown++;

        var minBal = Number(b.minBalance) || 0;
        var bal = balanceCache[b.id] || 0;
        var diff = bal - minBal;

        var mbText = hide ? '—' : (minBal ? formatMoney(minBal) + ' ' + currencyLabel() : '—');
        var balText = hide ? '—' : (_fmtMoneyParen(bal) + ' ' + currencyLabel());
        var diffText = hide ? '—' : (minBal ? (_fmtMoneyParen(diff) + ' ' + currencyLabel()) : '—');

        var balColor = bal >= 0 ? '#1e9e6a' : '#dc2626';
        var diffColor = (minBal && diff < 0) ? '#dc2626' : '#1e9e6a';
        var diffWeight = minBal ? 'bold' : 'normal';

        var tr = document.createElement('tr');
        tr.innerHTML = '<td dir="ltr">' + (b.order != null ? toFa(esc(b.order)) : '—') + '</td>'
            + '<td>' + esc(b.bank) + '</td>'
            + '<td>' + esc(b.branchName) + '</td>'
            + '<td dir="ltr">' + toFa(esc(b.card || '—')) + '</td>'
            + '<td dir="ltr">' + toFa(esc(b.account || '—')) + '</td>'
            + '<td dir="ltr" style="font-size:0.72rem">' + _baIbanCellHtml(b) + '</td>'
            + '<td dir="ltr">' + mbText + '</td>'
            + '<td dir="ltr" style="color:' + balColor + ';font-weight:bold">' + balText + '</td>'
            + '<td dir="ltr" style="color:' + diffColor + ';font-weight:' + diffWeight + '">' + diffText + '</td>'
            + '<td><div class="row-actions">'
            + '<label style="display:inline-flex;align-items:center;cursor:pointer" title="نمایش در ویجت حساب‌های بانکی">'
            +   '<input type="checkbox" class="ba-widget-cb" data-id="' + b.id + '"' + (b.showInBankWidget !== false ? ' checked' : '')
            +   ' style="width:16px;height:16px;accent-color:var(--primary);cursor:pointer;flex-shrink:0">'
            + '</label>'
            + '<button class="row-btn edit" data-id="' + b.id + '">✎</button>'
            + '<button class="row-btn del" data-id="' + b.id + '">×</button>'
            + '</div></td>';
        tb.appendChild(tr);
    }

    if (shown === 0) {
        tb.innerHTML = '<tr><td colspan="11" class="empty-row">یافت نشد.</td></tr>';
    }

    var countEl = document.getElementById('ba-count');
    if (countEl) countEl.textContent = toFa(shown);

    attachRowActions(tb, 'bankAccounts', renderBankAccountsList, function (b) {
        document.getElementById('ba-id').value = b.id;
        document.getElementById('ba-bank').value = b.bank || '';
        document.getElementById('ba-type').value = b.type || '';
        document.getElementById('ba-branch-code').value = b.branchCode || '';
        document.getElementById('ba-branch-name').value = b.branchName || '';
        document.getElementById('ba-account').value = b.account || '';
        document.getElementById('ba-iban').value = b.iban || '';
        document.getElementById('ba-card').value = b.card || '';
        document.getElementById('ba-order').value = (b.order != null ? b.order : '');
        document.getElementById('ba-min-balance').value = b.minBalance ? formatRaw(b.minBalance) : '';
        var wEl = document.getElementById('ba-show-in-widget');
        if (wEl) wEl.checked = (b.showInBankWidget !== false);

        var activePage = document.querySelector('.page.active');
        var addTab = activePage ? activePage.querySelector('[data-tab="ba-add"]') : null;
        if (addTab) addTab.click();
    });

    /* ✅ بایند چک‌باکس‌های «نمایش در ویجت» هر ردیف */
    tb.querySelectorAll('.ba-widget-cb').forEach(function (cb) {
        cb.addEventListener('click', function (e) { e.stopPropagation(); });
        cb.addEventListener('change', function (e) {
            e.stopPropagation();
            var id = this.getAttribute('data-id');
            var checked = this.checked;
            var all = DB.load('bankAccounts', []);
            if (!Array.isArray(all)) all = [];
            for (var k = 0; k < all.length; k++) {
                if (all[k].id === id) {
                    all[k].showInBankWidget = checked;
                    break;
                }
            }
            DB.save('bankAccounts', all);
            if (typeof updateHomeWidgets === 'function') updateHomeWidgets();
            if (typeof showToast === 'function') {
                showToast(checked
                    ? '🏦 در ویجت حساب‌های بانکی نمایش داده می‌شود'
                    : '🚫 از ویجت حساب‌های بانکی حذف شد');
            }
        });
    });

    if (typeof applyColVisibility === 'function') applyColVisibility('ba-table');
    if (typeof makeTableResizable === 'function') makeTableResizable(document.getElementById('ba-table'));
    if (typeof attachTableSorting === 'function') attachTableSorting('ba-table', renderBankAccountsList);
    if (typeof applySortIndicator === 'function') applySortIndicator('ba-table');
    if (typeof buildFilterRow === 'function') buildFilterRow(document.getElementById('ba-table'));
}

function clearBAForm() {
    ['ba-id', 'ba-bank', 'ba-branch-code', 'ba-branch-name', 'ba-account', 'ba-iban', 'ba-card', 'ba-order', 'ba-min-balance'].forEach(function (i) {
        var el = document.getElementById(i);
        if (el) el.value = '';
    });
    var typeEl = document.getElementById('ba-type');
    if (typeEl) typeEl.value = '';
    /* چک‌باکس «نمایش در ویجت» به حالت پیش‌فرض (تیک‌خورده) برمی‌گردد */
    var wEl = document.getElementById('ba-show-in-widget');
    if (wEl) wEl.checked = true;
    _baUpdateIbanHint();
}

/* ============================================================
   ✅ v2.8.4 — شبا برای همه (درخواست کاربر: «همشون شبا باشه»)
   ستون شبا در فهرست، شبای حل‌شده را نشان می‌دهد؛ اگر حساب شبا
   نداشته باشد، از شمارهٔ حساب + کد بانک تولید شده و کنارش دکمهٔ
   کپی هست (همان چیزی که ویجت مانده هم نشان می‌دهد).
   ============================================================ */
function _baIbanCellHtml(b) {
    var res = (typeof resolveAccountIban === 'function') ? resolveAccountIban(b) : null;
    if (!res || !res.iban) {
        return toFa(esc(b.iban || '—'));
    }
    var gen = res.source === 'generated';
    var txt = esc(ibanFormat(res.iban)) + (gen ? ' <span class="iban-gen-tag">ساخته‌شده از حساب</span>' : '')
            + (res.source === 'stored' && res.valid === false ? ' <span class="iban-bad-tag">رقم کنترل نامعتبر</span>' : '');
    var btn = '<button type="button" class="row-btn open copy-btn cp-ico" data-copy="' + esc(res.iban)
            + '" title="کپی شبا (متن خام)" aria-label="کپی شبا">'
            + '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2.5"/><path d="M5 15H4.5A2.5 2.5 0 0 1 2 12.5v-8A2.5 2.5 0 0 1 4.5 2h8A2.5 2.5 0 0 1 15 4.5V5"/></svg>'
            + '</button>';
    return '<span dir="ltr" class="iban-cell' + (gen ? ' iban-cell-gen' : '') + '">' + txt + '</span> ' + btn;
}

/* ✅ v2.8.4 — راهنمای زندهٔ شبا در فرم: وضعیت اعتبار شبای واردشده یا
   پیش‌نمایش شبای ساخته‌شده از «شمارهٔ حساب + نام بانک» */
function _baEnsureHintBox() {
    var ibanEl = document.getElementById('ba-iban');
    if (!ibanEl) return null;
    var hint = document.getElementById('ba-iban-hint');
    if (!hint) {
        hint = document.createElement('div');
        hint.id = 'ba-iban-hint';
        hint.className = 'ba-iban-hint';
        /* داخل همان فیلد (بعد از input) قرار می‌گیرد */
        ibanEl.parentNode.appendChild(hint);
    }
    return hint;
}

function _baUpdateIbanHint() {
    var hint = _baEnsureHintBox();
    if (!hint) return;
    if (typeof resolveAccountIban !== 'function') { hint.innerHTML = ''; return; }

    var ibanRaw = (document.getElementById('ba-iban') || {}).value || '';
    var bank = (document.getElementById('ba-bank') || {}).value || '';
    var acct = String((document.getElementById('ba-account') || {}).value || '').replace(/\D/g, '');
    var ibanD = String(ibanRaw).replace(/\D/g, '');

    var html = '';
    if (ibanD.length === 24) {
        var v = ibanValidate('IR' + ibanD);
        html = v.ok
            ? '<span class="ok">✅ شبای واردشده معتبر است' + (v.bankName ? ' (' + esc(v.bankName) + ')' : '') + '</span>'
            : '<span class="bad">⚠️ رقم کنترلی این شبا درست نیست — یک رقم جا افتاده یا اشتباه است</span>';
    } else if (ibanD.length > 0) {
        html = '<span class="bad">⚠️ شبا باید ۲۴ رقم باشد — ' + toFa(ibanD.length) + ' رقم وارد شده</span>';
    } else if (acct && bank) {
        var bk = ibanBankFromName(bank);
        if (bk) {
            if (acct.length > 19) {
                html = '<span class="bad">⚠️ شمارهٔ حساب بلندتر از ۱۹ رقم است؛ شبا ساخته نمی‌شود</span>';
            } else {
                var gen = ibanGenerate(bk.code, acct);
                html = gen
                    ? '<span dir="ltr">' + esc(ibanFormat(gen)) + '</span>'
                      + '<span class="gen"> ⬅ شبای ' + esc(bk.name) + ' از شمارهٔ حساب ساخته می‌شود</span>'
                      + '<button type="button" id="ba-iban-fill" class="row-btn open">درج در فیلد شبا</button>'
                    : '';
            }
        } else {
            html = '<span class="muted">نام بانک شناخته نمی‌شود؛ برای ساخت خودکار شبا نام بانک را کامل‌تر بنویسید (مثلاً «بانک ملی»)</span>';
        }
    }
    hint.innerHTML = html;

    var fillBtn = document.getElementById('ba-iban-fill');
    if (fillBtn) {
        fillBtn.onclick = function () {
            var b2 = ibanBankFromName((document.getElementById('ba-bank') || {}).value || '');
            var a2 = String((document.getElementById('ba-account') || {}).value || '').replace(/\D/g, '');
            if (b2 && a2 && a2.length <= 19) {
                var g2 = ibanGenerate(b2.code, a2);
                if (g2) {
                    document.getElementById('ba-iban').value = g2;
                    _baUpdateIbanHint();
                    if (typeof showToast === 'function') showToast('✅ شبا در فیلد ثبت شد.');
                }
            }
        };
    }
}

/* ============================================================
   ✅ bindBanksForm — idempotent via onclick/oninput
   دیگر با هر بار switchToTab، لیسنر تکراری اضافه نمی‌شود
   ============================================================ */
function bindBanksForm() {
    var saveBtn = document.getElementById('save-ba');
    if (saveBtn) {
        saveBtn.onclick = function () {
            var id = document.getElementById('ba-id').value;
            var b = document.getElementById('ba-bank').value.trim();
            if (!b) { alert('نام بانک اجباری.'); return; }

            var oR = normalizeDigits(document.getElementById('ba-order').value.trim());
            var o = oR === '' ? null : Number(oR);
            var mb = parseMoney(normalizeDigits(document.getElementById('ba-min-balance').value));

            var o2 = {
                id: id || uid(),
                bank: b,
                type: document.getElementById('ba-type').value,
                branchCode: normalizeDigits(document.getElementById('ba-branch-code').value.trim()),
                branchName: document.getElementById('ba-branch-name').value.trim(),
                account: normalizeDigits(document.getElementById('ba-account').value.trim()),
                iban: document.getElementById('ba-iban').value.trim(),
                card: normalizeDigits(document.getElementById('ba-card').value.trim()),
                order: o,
                minBalance: mb,
                showInBankWidget: !!(document.getElementById('ba-show-in-widget') && document.getElementById('ba-show-in-widget').checked)
            };

            /* ✅ v2.8.4 — اگر شبا خالی است ولی «شمارهٔ حساب + بانک شناخته‌شده»
               داریم، شبای استاندارد خودکار ساخته و ذخیره می‌شود تا همهٔ
               کارت‌های ویجت شبا داشته باشند (درخواست کاربر). */
            var _ibanWarn = '';
            if (typeof resolveAccountIban === 'function') {
                var ibanDigits = String(o2.iban).replace(/\D/g, '');
                if (!o2.iban) {
                    var res = resolveAccountIban(o2);
                    if (res && res.iban && res.source === 'generated') {
                        o2.iban = res.iban;
                    }
                } else if (ibanDigits.length === 24) {
                    /* نرمال‌سازی: پیشوند IR + حروف بزرگ */
                    o2.iban = 'IR' + ibanDigits;
                    var vv = ibanValidate(o2.iban);
                    if (!vv.ok) {
                        _ibanWarn = '⚠️ رقم کنترلی شبای ذخیره‌شده معتبر نیست — بعداً بازبینی کنید.';
                    }
                }
            }

            var l = DB.load('bankAccounts', []);
            if (!Array.isArray(l)) l = [];
            /* ✅ v2.4.0 — ثبت در تاریخچه تغییر وضعیت */
            var _before = null;
            if (id) { for (var i2 = 0; i2 < l.length; i2++) { if (l[i2].id === id) _before = l[i2]; } }
            if (id) {
                for (var i = 0; i < l.length; i++) { if (l[i].id === id) l[i] = o2; }
            } else {
                l.push(o2);
            }
            try { if (typeof Hist !== 'undefined' && Hist.log) Hist.log('bankAccounts', o2.id, _before ? 'ویرایش' : 'ایجاد', _before, o2); } catch (eH) {}
            DB.save('bankAccounts', l);
            showToast(_ibanWarn || '✅ حساب بانکی ذخیره شد.');
            clearBAForm();
            renderBankAccountsList();
            if (typeof updateHomeWidgets === 'function') updateHomeWidgets();

            var activePage = document.querySelector('.page.active');
            var listTab = activePage ? activePage.querySelector('[data-tab="ba-list"]') : null;
            if (listTab) listTab.click();
        };
    }

    var newBtn = document.getElementById('new-ba');
    if (newBtn) {
        newBtn.onclick = clearBAForm;
    }

    var filterEl = document.getElementById('ba-filter');
    if (filterEl) {
        filterEl.oninput = renderBankAccountsList;
    }

    /* ✅ v2.8.4 — راهنمای زندهٔ شبا: با تایپ نام بانک/شمارهٔ حساب/شبا */
    ['ba-bank', 'ba-account', 'ba-iban'].forEach(function (fid) {
        var el = document.getElementById(fid);
        if (el) el.oninput = _baUpdateIbanHint;
    });
    _baUpdateIbanHint();

    /* attachMoneyInput از dataset.money استفاده می‌کند → idempotent */
    if (typeof attachMoneyInput === 'function') {
        attachMoneyInput(document.getElementById('ba-min-balance'));
    }
}

window.refreshBankTypeSelect  = refreshBankTypeSelect;
window.renderBankAccountsList = renderBankAccountsList;
window.clearBAForm            = clearBAForm;
window.bindBanksForm          = bindBanksForm;
window._fmtMoneyParen         = _fmtMoneyParen;

console.log('✅ [modules/accounts/banks.js] loaded — idempotent binding (onclick)');
