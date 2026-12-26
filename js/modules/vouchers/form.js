/* ============================================================
   پارسیس — فرم سند (نسخه نهایی، ضد تکرار و با ساعت جاری)
   مسیر: js/modules/vouchers/form.js
   
   ✅ تغییر: refreshStdDescDatalist() در renderVoucherLines() صدا زده می‌شود
      (رفع باگ خالی بودن datalist شرح‌های استاندارد در صدور سند)
   ============================================================ */
'use strict';

var voucherLines = [];
var currentVoucherStatus = 'draft';

window._voucherFormSavedAndClean = false;
window._voucherSaved_backup = null;

function getCurrentTimeHHMM() {
    var now = new Date();
    return pad2(now.getHours()) + ':' + pad2(now.getMinutes());
}

(function injectVoucherSearchableCss() {
    if (document.getElementById('cs-voucher-style')) return;
    var s = document.createElement('style');
    s.id = 'cs-voucher-style';
    s.textContent = `
        .cs-wrapper { position: relative; width: 100%; margin-top: 8px; }
        .cs-trigger { padding:10px; font-size:0.82rem; border:1.5px solid var(--border); border-radius:10px; background:var(--card-solid); cursor:pointer; display:flex; justify-content:space-between; align-items:center; user-select:none; min-height:40px; }
        .cs-trigger:hover { border-color:var(--primary); }
        .cs-trigger::after { content:'▼'; font-size:0.7rem; color:var(--text-muted); }
        .cs-trigger.disabled { pointer-events: none; opacity: 0.6; background: var(--primary-soft); }
        .cs-dropdown { position:absolute; top:calc(100% + 4px); left:0; right:0; background:var(--card-solid); border:1.5px solid var(--primary); border-radius:10px; z-index:100; display:none; box-shadow:var(--shadow-md); overflow:hidden; }
        .cs-wrapper.open .cs-dropdown { display:block; }
        .cs-search-box { padding:8px; border-bottom:1px solid var(--border); background:var(--card-alt); }
        .cs-search-input { width:100%; padding:8px 10px; border:1.5px solid var(--border); border-radius:8px; font-family:inherit; font-size:0.8rem; outline:none; }
        .cs-search-input:focus { border-color:var(--primary); }
        .cs-options { list-style:none; margin:0; padding:0; max-height:200px; overflow-y:auto; }
        .cs-options li { padding:10px 12px; font-size:0.82rem; cursor:pointer; border-bottom:1px solid var(--border); transition:background 0.15s; }
        .cs-options li:last-child { border-bottom:none; }
        .cs-options li:hover { background:var(--primary-soft); color:var(--primary-dark); }
        .cs-options li.selected { background:var(--primary-light); font-weight:800; color:var(--primary-dark); }
        .cs-options li.empty { text-align:center; color:var(--text-muted); font-size:0.75rem; cursor:default; }
    `;
    document.head.appendChild(s);
})();

if (!window._csGlobalListenerAdded) {
    window._csGlobalListenerAdded = true;
    document.addEventListener('click', function(e) {
        if (!e.target.closest('.cs-wrapper')) document.querySelectorAll('.cs-wrapper.open').forEach(function(el) { el.classList.remove('open'); });
    });
}

function createSearchableSelect(items, selectedValue, placeholder, onChange, disabled) {
    var wrap = document.createElement('div');
    wrap.className = 'cs-wrapper';

    var trigger = document.createElement('div');
    trigger.className = 'cs-trigger' + (disabled ? ' disabled' : '');
    var selItem = items.find(function(i) { return i.value === selectedValue; });
    trigger.textContent = selItem ? selItem.text : placeholder;
    wrap.appendChild(trigger);

    var dropdown = document.createElement('div');
    dropdown.className = 'cs-dropdown';

    var searchBox = document.createElement('div');
    searchBox.className = 'cs-search-box';
    var searchInp = document.createElement('input');
    searchInp.type = 'text'; searchInp.className = 'cs-search-input'; searchInp.placeholder = 'جستجو...';
    searchBox.appendChild(searchInp); dropdown.appendChild(searchBox);

    var list = document.createElement('ul');
    list.className = 'cs-options'; dropdown.appendChild(list); wrap.appendChild(dropdown);

    function renderOptions(q) {
        list.innerHTML = '';
        q = (q || '').toLowerCase();
        var filtered = items.filter(function(i) { return !q || i.text.toLowerCase().indexOf(q) !== -1; });
        if (filtered.length === 0) { list.innerHTML = '<li class="empty">یافت نشد</li>'; return; }
        filtered.forEach(function(i) {
            var li = document.createElement('li');
            li.textContent = i.text;
            if (i.value === selectedValue) li.className = 'selected';
            li.onclick = function(e) {
                e.stopPropagation();
                selectedValue = i.value; trigger.textContent = i.text;
                wrap.classList.remove('open'); searchInp.value = ''; renderOptions('');
                if (onChange) onChange(i.value);
            };
            list.appendChild(li);
        });
    }
    renderOptions('');

    if (!disabled) {
        trigger.addEventListener('click', function(e) {
            e.stopPropagation();
            var isOpen = wrap.classList.contains('open');
            document.querySelectorAll('.cs-wrapper.open').forEach(function(el) { if (el !== wrap) el.classList.remove('open'); });
            if (!isOpen) { wrap.classList.add('open'); setTimeout(function() { searchInp.focus(); }, 50); }
            else wrap.classList.remove('open');
        });
        searchInp.addEventListener('input', function() { renderOptions(this.value); });
    }

    return wrap;
}

function sortAccountsByCode(arr) {
    return arr.slice().sort(function (a, b) {
        var ca = String(a.code || ''); var cb = String(b.code || '');
        var pa = ca.split('-').map(function (x) { return parseInt(x, 10) || 0; }); var pb = cb.split('-').map(function (x) { return parseInt(x, 10) || 0; });
        var n = Math.max(pa.length, pb.length);
        for (var i = 0; i < n; i++) { var va = pa[i] || 0; var vb = pb[i] || 0; if (va !== vb) return va - vb; }
        return ca.localeCompare(cb, 'fa');
    });
}

function getLeafAccountsSortedByCode() {
    var accounts = DB.load('accounts', []);
    var leaves = accounts.filter(function (a) { return !accounts.some(function (x) { return x.parent === a.id; }); });
    return sortAccountsByCode(leaves);
}

function getOrCreateVoucherStatusBar() {
    var bar = document.getElementById('voucher-status-bar');
    if (bar) return bar;
    var card = document.getElementById('voucher-head-card');
    if (!card) return null;
    bar = document.createElement('div');
    bar.id = 'voucher-status-bar';
    bar.style.cssText = 'display:none;margin-bottom:12px;padding:10px 14px;border-radius:12px;font-weight:800;align-items:center;gap:10px;border:1px solid var(--border)';
    bar.innerHTML = '<span class="vsb-icon" style="font-size:1.1rem"></span><span class="vsb-text"></span><span class="vsb-id" style="font-size:.72rem;opacity:.7;margin-right:auto"></span>';
    card.insertBefore(bar, card.firstChild);
    return bar;
}

function setVoucherStatusBar(status, vId) {
    var bar = getOrCreateVoucherStatusBar();
    if (!bar) return;
    if (!status) { bar.style.display = 'none'; return; }
    bar.style.display = 'flex';
    var icon = bar.querySelector('.vsb-icon'); var text = bar.querySelector('.vsb-text'); var idEl = bar.querySelector('.vsb-id');
    if (status === 'approved') {
        bar.style.background = 'linear-gradient(135deg,#d1fae5,#a7f3d0)'; bar.style.color = '#065f46'; bar.style.borderColor = '#059669';
        icon.textContent = '✅'; text.textContent = 'سند تأیید شده';
    } else if (status === 'draft') {
        bar.style.background = 'linear-gradient(135deg,#fef3c7,#fde68a)'; bar.style.color = '#92400e'; bar.style.borderColor = '#f59e0b';
        icon.textContent = '📝'; text.textContent = 'سند به‌عنوان پیش‌نویس ذخیره شد';
    } else if (status === 'dirty') {
        bar.style.background = 'linear-gradient(135deg,#dbeafe,#bfdbfe)'; bar.style.color = '#1e40af'; bar.style.borderColor = '#3b82f6';
        icon.textContent = '✏️'; text.textContent = 'سند در حال ویرایش — ذخیره نشده';
    }
    idEl.textContent = vId ? ('شناسه: ' + String(vId).substring(0, 8)) : '';
}

function getNextVoucherNumberForPeriod(periodId) {
    var vouchers = DB.load('vouchers', []);
    var pid = periodId || '';
    var filtered = vouchers.filter(function (v) { return (v.periodId || '') === pid; });
    var maxN = 0;
    filtered.forEach(function (v) {
        var n = parseInt(normalizeDigits(String(v.number || '0')).replace(/\D/g, '')) || 0;
        if (n > maxN) maxN = n;
    });
    return String(maxN + 1);
}

function validateDateInActivePeriod(dateStr) {
    if (!dateStr) return { ok: false, msg: 'تاریخ خالی است' };
    var periods = DB.load('fiscalPeriods', []);
    if (!state.activePeriodId) return { ok: true };
    var ap = periods.find(function (p) { return p.id === state.activePeriodId; });
    if (!ap) return { ok: true };
    if (dateStr < ap.from || dateStr > ap.to) return { ok: false, msg: 'تاریخ باید در بازه دوره فعال («' + ap.from + ' تا ' + ap.to + '») باشد' };
    return { ok: true };
}

function getVoucherAmount(v) {
    var t = 0;
    (v.lines || []).forEach(function (l) { t += Number(l.debit) || 0; });
    return t;
}

function findVoucherById(id) {
    var l = DB.load('vouchers', []);
    for (var i = 0; i < l.length; i++) { if (l[i].id === id) return l[i]; }
    return null;
}

function getVoucherIssues(v) {
    var issues = [];
    if (!v) return ['سند نامعتبر'];
    var accounts = DB.load('accounts', []);
    var lines = v.lines || [];
    if (!v.number) issues.push('شماره سند خالی است');
    if (!v.date) issues.push('تاریخ سند خالی است');
    if (!v.desc || !String(v.desc).trim()) issues.push('شرح سند خالی است');
    var valid = lines.filter(function (l) { return (Number(l.debit) || 0) > 0 || (Number(l.credit) || 0) > 0; });
    if (valid.length < 2) issues.push('حداقل دو ردیف با مبلغ لازم است');
    var lineIssues = [];
    for (var i = 0; i < lines.length; i++) {
        var line = lines[i]; var d = Number(line.debit) || 0; var c = Number(line.credit) || 0;
        if (d === 0 && c === 0) continue;
        var ln = toFa(i + 1);
        if (!line.account) { lineIssues.push('ردیف ' + ln + ': حساب معین تعیین نشده'); continue; }
        var acc = accounts.find(function (a) { return a.id === line.account; });
        if (!acc) { lineIssues.push('ردیف ' + ln + ': حساب معین نامعتبر'); continue; }
        if (acc.links && acc.links.length > 0) {
            var validLinks = acc.links.filter(function (lt) { return getLinkedItems(lt).length > 0; });
            if (validLinks.length > 0) {
                var hasAnyDetail = validLinks.some(function (lt) { return line.details && line.details[lt]; });
                if (!hasAnyDetail) { var linkNames = validLinks.map(linkTypeName).join(' یا '); lineIssues.push('ردیف ' + ln + ': یکی از تفصیلی‌های «' + linkNames + '» باید انتخاب شود'); }
            }
        }
        if (!line.description || !String(line.description).trim()) lineIssues.push('ردیف ' + ln + ': شرح قلم خالی است');
    }
    var td = 0, tc = 0;
    lines.forEach(function (l) { td += Number(l.debit) || 0; tc += Number(l.credit) || 0; });
    if (td !== tc) issues.push('سند متوازن نیست (اختلاف: ' + formatMoney(Math.abs(td - tc)) + ' ' + currencyLabel() + ')');
    return issues.concat(lineIssues);
}

/* ============================================================
   ✅ renderVoucherLines — با refreshStdDescDatalist در شروع
   ============================================================ */
function renderVoucherLines() {
    var box = document.getElementById('voucher-lines');
    if (!box) { console.warn('[renderVoucherLines] #voucher-lines not found'); return; }

    /* ✅ رفع باگ: قبل از هر بار رندر، مطمئن شو datalist پر است */
    if (typeof refreshStdDescDatalist === 'function') {
        try { refreshStdDescDatalist(); } catch (e) { console.warn('[refreshStdDescDatalist]', e); }
    }

    box.innerHTML = '';
    if (!Array.isArray(voucherLines) || voucherLines.length === 0) voucherLines = [{ id: uid(), account: '', details: {}, debit: 0, credit: 0, description: '' }];

    var leaves = getLeafAccountsSortedByCode();
    var accounts = DB.load('accounts', []);
    var accItems = leaves.map(function(a) { return { value: a.id, text: getAccountLabel(a.id, accounts) }; });

    for (var i = 0; i < voucherLines.length; i++) (function (idx) {
        var line = voucherLines[idx];
        if (!line || typeof line !== 'object') { voucherLines[idx] = { id: uid(), account: '', details: {}, debit: 0, credit: 0, description: '' }; line = voucherLines[idx]; }
        if (!line.details) line.details = {};

        var wrap = document.createElement('div');
        wrap.className = 'voucher-line' + (line.locked ? ' locked' : '');
        wrap.setAttribute('data-line-id', line.id);

        var numSpan = document.createElement('span');
        numSpan.className = 'ln-num' + (line.locked ? ' locked-tag' : '');
        /* ✅ v2.8.10 — درخواست کاربر: «اگر سند حسابداری از پیامک بانکی خونده
           میشه معینش هم قفل نباشه و بشه تغییرش داد» — قفل کاملاً برداشته شد؛
           نشان (locked-tag) فقط هویت ردیفِ خودکار را نگه می‌دارد. */
        numSpan.textContent = '#' + toFa(idx + 1);
        if (line.locked) numSpan.title = 'ردیف خودکار سند پیامکی — همهٔ فیلدها (معین، تفصیلی، مبالغ، شرح) قابل ویرایش است';
        wrap.appendChild(numSpan);

        /* ✅ v2.8.10 — معینِ ردیف پیامکی هم مثل بقیهٔ فیلدها آزاد شد
           (قبلاً createSearchableSelect با line.locked غیرفعال می‌شد)؛
           تغییر معین فقط این ردیف را اصلاح می‌کند و ماندهٔ بانک/گزارش‌ها
           طبق انتخاب تازهٔ کاربر محاسبه می‌شوند. */
        var accSelect = createSearchableSelect(accItems, line.account, '— انتخاب معین —', function(val) {
            line.account = val; line.details = {}; renderVoucherLines();
        }, false);
        accSelect.style.marginTop = '14px';
        wrap.appendChild(accSelect);

        var acc = accounts.find(function (a) { return a.id === line.account; });
        if (acc && acc.links && acc.links.length > 0) {
            var uniqueLinks = [];
            acc.links.forEach(function(lt) {
                if (uniqueLinks.indexOf(lt) === -1) uniqueLinks.push(lt);
            });

            var combined = [];
            var seenTexts = {};
            uniqueLinks.forEach(function (lt) {
                getLinkedItems(lt).forEach(function (it) {
                    var val = lt + '::' + it.id;
                    var lbl = getLinkedItemLabel(lt, it);
                    var txt = linkTypeName(lt) + ': ' + lbl;
                    if (!seenTexts[txt]) {
                        seenTexts[txt] = true;
                        combined.push({ value: val, text: txt });
                    }
                });
            });

            var currentDetVal = null;
            uniqueLinks.forEach(function (lt) { if (line.details[lt]) currentDetVal = lt + '::' + line.details[lt]; });

            var detSelect = createSearchableSelect(combined, currentDetVal, '— انتخاب تفصیلی —', function(val) {
                line.details = {};
                if (val) { var parts = val.split('::'); line.details[parts[0]] = parts[1]; }
            }, false);
            detSelect.style.marginTop = '8px';
            wrap.appendChild(detSelect);
        }

        var r3 = document.createElement('div');
        r3.className = 'ln-row r4'; r3.style.marginTop = '10px';

        var wD = document.createElement('div'); wD.className = 'ln-amount-wrap';
        var iD = document.createElement('input');
        iD.type = 'text'; iD.inputMode = 'numeric'; iD.dir = 'ltr'; iD.placeholder = line.quickSide === 'debit' ? 'بدهکار — مبلغ' : 'بدهکار';
        iD.value = line.debit ? formatRaw(line.debit) : '';
        iD.addEventListener('input', function () {
            var v = normalizeDigits(this.value).replace(/[^\d]/g, ''); this.value = v;
            var x = Number(v) || 0; line.debit = x;
            if (x > 0 && line.credit !== 0) { line.credit = 0; iC.value = ''; }
            updateVoucherTotals();
        });
        iD.addEventListener('blur', function () {
            var v = Number(normalizeDigits(this.value).replace(/[^\d]/g, '')) || 0;
            this.value = v ? formatRaw(v) : ''; line.debit = v; updateVoucherTotals();
        });
        var cD = document.createElement('button');
        cD.type = 'button'; cD.className = 'calc-btn'; cD.textContent = '🧮';
        cD.addEventListener('click', function (e) {
            e.preventDefault(); e.stopPropagation();
            calcOpen(function () { return line.debit || 0; }, function (v) { line.debit = v; if (v > 0 && line.credit !== 0) line.credit = 0; renderVoucherLines(); updateVoucherTotals(); }, 'ماشین حساب بدهکار');
        });
        wD.appendChild(iD); wD.appendChild(cD);

        var wC = document.createElement('div'); wC.className = 'ln-amount-wrap';
        var iC = document.createElement('input');
        iC.type = 'text'; iC.inputMode = 'numeric'; iC.dir = 'ltr'; iC.placeholder = line.quickSide === 'credit' ? 'بستانکار — مبلغ' : 'بستانکار';
        iC.value = line.credit ? formatRaw(line.credit) : '';
        iC.addEventListener('input', function () {
            var v = normalizeDigits(this.value).replace(/[^\d]/g, ''); this.value = v;
            var x = Number(v) || 0; line.credit = x;
            if (x > 0 && line.debit !== 0) { line.debit = 0; iD.value = ''; }
            updateVoucherTotals();
        });
        iC.addEventListener('blur', function () {
            var v = Number(normalizeDigits(this.value).replace(/[^\d]/g, '')) || 0;
            this.value = v ? formatRaw(v) : ''; line.credit = v; updateVoucherTotals();
        });
        var cC = document.createElement('button');
        cC.type = 'button'; cC.className = 'calc-btn'; cC.textContent = '🧮';
        cC.addEventListener('click', function (e) {
            e.preventDefault(); e.stopPropagation();
            calcOpen(function () { return line.credit || 0; }, function (v) { line.credit = v; if (v > 0 && line.debit !== 0) line.debit = 0; renderVoucherLines(); updateVoucherTotals(); }, 'ماشین حساب بستانکار');
        });
        wC.appendChild(iC); wC.appendChild(cC);
        r3.appendChild(wD); r3.appendChild(wC);

        var iT = document.createElement('input');
        iT.type = 'text'; iT.dir = 'ltr'; iT.placeholder = 'ش پیگیری';
        iT.value = line.trackingNumber || '';
        iT.addEventListener('input', function () { line.trackingNumber = this.value; });
        r3.appendChild(iT);

        var iTD = document.createElement('input');
        iTD.type = 'text'; iTD.dir = 'ltr'; iTD.placeholder = 'ت پیگیری';
        iTD.value = line.trackingDate || '';
        iTD.classList.add('date-picker');
        iTD.addEventListener('input', function () { line.trackingDate = this.value; });
        r3.appendChild(iTD);
        wrap.appendChild(r3);

        var r4 = document.createElement('div');
        r4.className = 'desc-row'; r4.style.marginTop = '8px'; r4.style.gridTemplateColumns = '1fr auto auto';

        var iDsc = document.createElement('input');
        iDsc.type = 'text'; iDsc.placeholder = 'شرح قلم *'; iDsc.value = line.description || '';
        iDsc.setAttribute('list', 'std-desc-list');
        if (!line.description && (Number(line.debit) > 0 || Number(line.credit) > 0)) iDsc.classList.add('desc-required');
        iDsc.addEventListener('input', function () { line.description = this.value; this.classList.remove('desc-required'); });

        var clearBtn = document.createElement('button');
        clearBtn.type = 'button'; clearBtn.className = 'desc-clear-btn'; clearBtn.title = 'خالی کردن شرح'; clearBtn.textContent = '🧹';
        clearBtn.style.cssText = 'background:#fee2e2;color:#dc2626;border:none;border-radius:10px;width:38px;height:38px;font-size:1.05rem;font-weight:800;cursor:pointer;flex-shrink:0';
        clearBtn.addEventListener('click', function (e) { e.preventDefault(); iDsc.value = ''; line.description = ''; iDsc.classList.remove('desc-required'); iDsc.focus(); });

        var btnAddDesc = document.createElement('button');
        btnAddDesc.type = 'button'; btnAddDesc.className = 'desc-add-btn'; btnAddDesc.textContent = '＋';
        btnAddDesc.addEventListener('click', function () { addDescriptionToStandard(iDsc.value); });

        r4.appendChild(iDsc); r4.appendChild(clearBtn); r4.appendChild(btnAddDesc);
        wrap.appendChild(r4);

        var aW = document.createElement('div');
        aW.className = 'ln-actions';

        var bU = document.createElement('button');
        bU.className = 'ln-btn'; bU.textContent = '↑'; bU.title = 'بالا';
        if (idx === 0) bU.disabled = true;
        bU.addEventListener('click', function () { moveLine(idx, -1); });

        var bD = document.createElement('button');
        bD.className = 'ln-btn'; bD.textContent = '↓'; bD.title = 'پایین';
        if (idx === voucherLines.length - 1) bD.disabled = true;
        bD.addEventListener('click', function () { moveLine(idx, 1); });

        var bCp = document.createElement('button');
        bCp.className = 'ln-btn ln-copy'; bCp.textContent = '📋 کپی';
        bCp.addEventListener('click', function () { copyVoucherLine(idx); });

        var bSwap = document.createElement('button');
        bSwap.className = 'ln-btn ln-swap'; bSwap.textContent = '🔄 جابجایی';
        bSwap.addEventListener('click', function () { var tmp = line.debit; line.debit = line.credit; line.credit = tmp; renderVoucherLines(); showToast('🔄 جابه‌جا شد.'); });

        var bMoveTo = document.createElement('button');
        bMoveTo.className = 'ln-btn ln-moveto'; bMoveTo.textContent = '📍 انتقال';
        bMoveTo.addEventListener('click', function () {
            var total = voucherLines.length; if (total < 2) { showToast('فقط یک ردیف.'); return; }
            var ans = prompt('این ردیف به کدام شماره منتقل شود؟ (۱ تا ' + toFa(total) + ')\nشماره فعلی: ' + toFa(idx + 1), String(idx + 1));
            if (!ans) return; var target = Number(normalizeDigits(ans));
            if (isNaN(target) || target < 1 || target > total) { alert('نامعتبر.'); return; }
            target = target - 1; if (target === idx) return;
            var moved = voucherLines.splice(idx, 1)[0]; voucherLines.splice(target, 0, moved);
            window._focusLineId = moved.id; renderVoucherLines();
        });

        var bX = document.createElement('button');
        bX.className = 'ln-btn ln-del'; bX.textContent = '× حذف';
        bX.addEventListener('click', function () { if (!confirm('این ردیف حذف شود؟')) return; voucherLines.splice(idx, 1); renderVoucherLines(); });

        aW.appendChild(bU); aW.appendChild(bD); aW.appendChild(bCp); aW.appendChild(bSwap); aW.appendChild(bMoveTo); aW.appendChild(bX);
        wrap.appendChild(aW);

        box.appendChild(wrap);
    })(i);

    updateVoucherTotals();

    if (window._focusLineId) {
        var tid = window._focusLineId; window._focusLineId = null;
        setTimeout(function () {
            var t = box.querySelector('[data-line-id="' + tid + '"]');
            if (t) { t.scrollIntoView({ behavior: 'smooth', block: 'center' }); t.classList.add('focus-highlight'); setTimeout(function () { t.classList.remove('focus-highlight'); }, 1200); }
        }, 60);
    }

    if (typeof attachDatePickers === 'function') attachDatePickers();
}

function copyVoucherLine(idx) {
    var src = voucherLines[idx]; if (!src) return;
    var copyLine = JSON.parse(JSON.stringify(src)); copyLine.id = uid();
    voucherLines.splice(idx + 1, 0, copyLine);
    window._focusLineId = copyLine.id;
    renderVoucherLines();
    showToast('📋 ردیف کپی شد');
}

function moveLine(idx, dir) {
    var ni = idx + dir; if (ni < 0 || ni >= voucherLines.length) return;
    var tmp = voucherLines[idx]; voucherLines[idx] = voucherLines[ni]; voucherLines[ni] = tmp;
    window._focusLineId = voucherLines[ni].id; renderVoucherLines();
}

function updateVoucherTotals() {
    var td = 0, tc = 0;
    for (var i = 0; i < voucherLines.length; i++) { td += Number(voucherLines[i].debit) || 0; tc += Number(voucherLines[i].credit) || 0; }
    var tdEl = document.getElementById('v-total-debit'); var tcEl = document.getElementById('v-total-credit'); var st = document.getElementById('v-balance-status');
    if (tdEl) tdEl.textContent = formatMoney(td);
    if (tcEl) tcEl.textContent = formatMoney(tc);
    if (st) {
        if (td === tc && td > 0) st.innerHTML = '<span class="ok">✓ متوازن</span>';
        else if (td > 0 || tc > 0) st.innerHTML = '<span class="err">اختلاف: ' + formatMoney(Math.abs(td - tc)) + '</span>';
        else st.textContent = '';
    }
}

function setVoucherFormTab(name, scope) {
    scope = scope || document.querySelector('.page.active .voucher-form-tabs') || document.querySelector('#page-voucher-new .voucher-form-tabs');
    if (!scope) return;
    scope.querySelectorAll('[data-voucher-tab]').forEach(function (b) {
        var active = b.getAttribute('data-voucher-tab') === name;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    scope.querySelectorAll('[data-voucher-panel]').forEach(function (p) {
        var active = p.getAttribute('data-voucher-panel') === name;
        p.classList.toggle('active', active);
        p.hidden = !active;
    });
}
(function bindVoucherFormTabs() {
    if (window.__voucherFormTabsBound) return;
    window.__voucherFormTabsBound = true;
    document.addEventListener('click', function (e) {
        var btn = e.target && e.target.closest ? e.target.closest('[data-voucher-tab]') : null;
        if (!btn) return;
        var scope = btn.closest('.voucher-form-tabs');
        if (!scope) return;
        e.preventDefault();
        setVoucherFormTab(btn.getAttribute('data-voucher-tab'), scope);
    });
})();

function newVoucherForm() {
    document.getElementById('v-id').value = '';
    document.getElementById('v-number').value = getNextVoucherNumberForPeriod(state.activePeriodId || '');
    document.getElementById('v-date').value = todayJalaliStr();
    document.getElementById('v-time').value = getCurrentTimeHHMM();
    document.getElementById('v-type').value = 'general';
    document.getElementById('v-desc').value = '';
    var noteEl = document.getElementById('v-notes');
    if (noteEl) { noteEl.value = ''; noteEl.readOnly = false; noteEl.setAttribute('aria-readonly', 'false'); }
    var attachBtn = document.getElementById('v-attach-btn');
    if (attachBtn) { attachBtn.disabled = false; attachBtn.title = 'افزودن عکس'; }
    setVoucherFormTab('main');
    currentVoucherStatus = 'draft';
    voucherLines = [{ id: uid(), account: '', details: {}, debit: 0, credit: 0, description: '' }];
    renderVoucherLines();
    window._voucherFormSavedAndClean = false;
    setVoucherStatusBar(null);
    if (window.__setVoucherAttachmentsReadOnly) window.__setVoucherAttachmentsReadOnly(false);
    if (window.__resetVoucherAttachments) window.__resetVoucherAttachments();
}

function loadVoucherForEdit(v) {
    if (!v) { showToast('سند یافت نشد.'); return; }

    var srcLines = [];
    if (Array.isArray(v.lines) && v.lines.length > 0) {
        for (var i = 0; i < v.lines.length; i++) {
            var L = v.lines[i]; if (!L || typeof L !== 'object') continue;
            srcLines.push({
                id: uid(), account: L.account || '', details: JSON.parse(JSON.stringify(L.details || {})),
                debit: Number(L.debit) || 0, credit: Number(L.credit) || 0, description: L.description || '',
                trackingNumber: L.trackingNumber || '', trackingDate: L.trackingDate || '', locked: !!L.locked
            });
        }
    }
    if (srcLines.length === 0) srcLines = [{ id: uid(), account: '', details: {}, debit: 0, credit: 0, description: '' }];

    currentVoucherStatus = v.status || 'draft';
    voucherLines = JSON.parse(JSON.stringify(srcLines));
    window._voucherFormSavedAndClean = true;
    if (window.__setVoucherAttachments) window.__setVoucherAttachments(v.attachments || []);
    if (window.__setVoucherAttachmentsReadOnly) window.__setVoucherAttachmentsReadOnly(v.status === 'approved');

    if (typeof TAB_STATE !== 'undefined' && Array.isArray(TAB_STATE.tabs)) {
        TAB_STATE.tabs.forEach(function(t) { if (t.page === 'voucher-new') t.context = null; });
    }

    try { goToPage('voucher-new'); } catch(e) { console.error('[goToPage]', e); }

    var attempts = 0; var MAX = 40;

    function tryRender() {
        attempts++;
        var activePage = document.querySelector('.page.active');
        if (!activePage || activePage.id.indexOf('page-voucher-new') === -1) {
            if (attempts < MAX) setTimeout(tryRender, 50);
            return;
        }
        var linesBox = activePage.querySelector('#voucher-lines');
        if (!linesBox) { if (attempts < MAX) setTimeout(tryRender, 50); return; }

        var needsRestore = !Array.isArray(voucherLines) || voucherLines.length === 0 || (voucherLines.length === 1 && !voucherLines[0].account && !voucherLines[0].debit && !voucherLines[0].credit);
        if (needsRestore && srcLines.length > 0 && (srcLines[0].account || srcLines[0].debit || srcLines[0].credit)) voucherLines = JSON.parse(JSON.stringify(srcLines));

        try { renderVoucherLines(); } catch(e) { console.error('[render]', e); }
        var renderedCount = linesBox.querySelectorAll('.voucher-line').length;

        if (renderedCount > 0) {
            /* صفحهٔ سند ممکن است توسط سیستم تب‌ها clone شود؛ داده‌های پیوست را
               پس از آماده‌شدن clone دوباره روی DOM فعال اعمال می‌کنیم. */
            if (window.__setVoucherAttachments) window.__setVoucherAttachments(v.attachments || []);
            var setVal = function(id, val) { var e = activePage.querySelector('#' + id); if (e) e.value = val; };
            setVal('v-id', v.id); setVal('v-number', v.number); setVal('v-date', v.date);
            setVal('v-time', v.time || getCurrentTimeHHMM()); setVal('v-type', v.type || 'general'); setVal('v-desc', v.desc || ''); setVal('v-notes', v.notes || '');
            /* اسناد تأییدشده برای مشاهده باز می‌شوند؛ تب یادداشت/پیوست در دسترس و فقط‌خواندنی است. */
            var isApprovedReadOnly = v.status === 'approved';
            setVoucherFormTab(isApprovedReadOnly ? 'notes' : 'main', activePage.querySelector('.voucher-form-tabs'));
            /* در حالت مشاهدهٔ سند تأییدشده، پنل اطلاعات اصلی قابل تغییر نباشد؛
               تب‌ها بیرون از این پنل هستند و همچنان قابل استفاده می‌مانند. */
            var mainPanel = activePage.querySelector('[data-voucher-panel="main"]');
            if (mainPanel) {
                mainPanel.style.pointerEvents = isApprovedReadOnly ? 'none' : '';
                mainPanel.style.opacity = isApprovedReadOnly ? '0.92' : '';
                mainPanel.setAttribute('aria-disabled', isApprovedReadOnly ? 'true' : 'false');
                mainPanel.querySelectorAll('.form-buttons').forEach(function (bar) {
                    bar.style.display = isApprovedReadOnly ? 'none' : '';
                });
            }
            var noteField = activePage.querySelector('#v-notes');
            if (noteField) {
                noteField.readOnly = isApprovedReadOnly;
                noteField.setAttribute('aria-readonly', isApprovedReadOnly ? 'true' : 'false');
            }
            if (window.__setVoucherAttachmentsReadOnly) window.__setVoucherAttachmentsReadOnly(isApprovedReadOnly);
            var attachmentButton = activePage.querySelector('#v-attach-btn');
            if (attachmentButton) {
                attachmentButton.disabled = isApprovedReadOnly;
                attachmentButton.title = isApprovedReadOnly ? 'سند تأیید شده است؛ پیوست‌ها فقط قابل مشاهده هستند.' : 'افزودن عکس';
            }

            if (typeof bindVoucherForm === 'function') { activePage.dataset.rebound = '1'; bindVoucherForm(); }
            if (typeof setVoucherStatusBar === 'function') setVoucherStatusBar(v.status === 'approved' ? 'approved' : 'draft', v.id);
            /* ✅ v2.4.0 — رندر تاریخچه سند در کارت اختصاصی */
            try { if (typeof Hist !== 'undefined' && Hist.renderTab) Hist.renderTab('vouchers', '#v-id', '#hist-vouchers'); } catch (eH) {}
            return;
        }
        if (attempts < MAX) setTimeout(tryRender, 50);
        else { showToast('⚠️ خطا در بارگذاری ردیف‌ها.'); }
    }

    setTimeout(tryRender, 80);
}

function persistVoucher(approve) {
    if (currentVoucherStatus === 'approved' && !approve) { alert('سند تأیید شده قابل ذخیره به‌عنوان پیش‌نویس نیست.'); return; }
    var num = normalizeDigits(document.getElementById('v-number').value.trim());
    var d = normalizeDigits(document.getElementById('v-date').value.trim());
    var t = document.getElementById('v-time').value.trim() || getCurrentTimeHHMM();
    var ty = document.getElementById('v-type').value;
    var ds = document.getElementById('v-desc').value.trim();
    var notesText = (document.getElementById('v-notes') || {}).value || '';
    var pid = state.activePeriodId || '';
    if (!num || !d) { alert('شماره و تاریخ اجباری.'); return; }
    var dv = validateDateInActivePeriod(d);
    if (!dv.ok) { alert('⚠️ ' + dv.msg); return; }
    if (!ds) { alert('⚠️ شرح سند اجباری.'); return; }
    var valid = voucherLines.filter(function (l) { return (Number(l.debit) || 0) > 0 || (Number(l.credit) || 0) > 0; });
    if (valid.length < 2) { alert('حداقل دو ردیف با مبلغ.'); return; }
    var id = document.getElementById('v-id').value;
    var status = approve ? 'approved' : 'draft';
    if (!id) num = getNextVoucherNumberForPeriod(pid);
    var vch = { id: id || uid(), number: num, date: d, time: t, type: ty, periodId: pid, desc: ds, lines: valid, status: status,
                attachments: (window.__getVoucherAttachments ? window.__getVoucherAttachments() : []), notes: String(notesText).trim() };
    if (approve) {
        var issues = getVoucherIssues(vch);
        if (issues.length > 0) { alert('⚠️ سند قابل تأیید نیست:\n\n• ' + issues.join('\n• ')); return; }
    }
    var l = DB.load('vouchers', []);
    /* ✅ v2.4.0 — ثبت در تاریخچه تغییر وضعیت سند */
    var _vBefore = null;
    if (id) { var _vb = l.filter(function (x) { return x.id === id; })[0]; if (_vb) _vBefore = JSON.parse(JSON.stringify(_vb)); }
    if (id) {
        var found = false;
        for (var kk = 0; kk < l.length; kk++) { if (l[kk].id === id) { l[kk] = vch; found = true; } }
        if (!found) l.push(vch);
    } else l.push(vch);
    try {
        if (typeof Hist !== 'undefined' && Hist.log) {
            if (_vBefore) {
                var _act = (_vBefore.status !== 'approved' && vch.status === 'approved') ? 'تأیید' : 'ویرایش';
                Hist.log('vouchers', vch.id, _act, _vBefore, vch);
            } else {
                Hist.log('vouchers', vch.id, vch.status === 'approved' ? 'ایجاد و تأیید' : 'ایجاد', null, vch);
            }
        }
    } catch (eH) {}
    DB.save('vouchers', l);
    if (approve) {
        showToast('✅ سند تأیید شد.'); window._voucherFormSavedAndClean = true; setVoucherStatusBar('approved', vch.id); goToPage('voucher-list');
    } else {
        showToast('✅ پیش‌نویس ذخیره شد.');
        document.getElementById('v-id').value = vch.id; document.getElementById('v-number').value = vch.number;
        document.getElementById('v-date').value = vch.date; document.getElementById('v-time').value = vch.time; document.getElementById('v-desc').value = vch.desc;
        currentVoucherStatus = 'draft'; setVoucherStatusBar('draft', vch.id); window._voucherFormSavedAndClean = true;
        try { if (typeof Hist !== 'undefined' && Hist.renderTab) Hist.renderTab('vouchers', '#v-id', '#hist-vouchers'); } catch (eH) {}
    }
    if (typeof updateHomeWidgets === 'function') updateHomeWidgets();
}

(function attachVoucherDirtyListener() {
    function markDirty(e) {
        if (!window._voucherFormSavedAndClean) return;
        if (e.isTrusted === false) return;
        var page = document.getElementById('page-voucher-new');
        if (!page || !page.contains(e.target)) return;
        window._voucherFormSavedAndClean = false;
        var bar = document.getElementById('voucher-status-bar');
        if (bar) {
            bar.style.background = 'linear-gradient(135deg,#dbeafe,#bfdbfe)'; bar.style.color = '#1e40af'; bar.style.borderColor = '#3b82f6';
            var icon = bar.querySelector('.vsb-icon'); var text = bar.querySelector('.vsb-text');
            if (icon) icon.textContent = '✏️'; if (text) text.textContent = 'سند در حال ویرایش — ذخیره نشده';
        }
    }
    document.addEventListener('input', markDirty, true);
    document.addEventListener('change', markDirty, true);
})();

function applyTemplate(tplId) {
    var list = DB.load('voucherTemplates', []);
    var t = list.find(function (x) { return x.id === tplId; });
    if (!t) return;
    voucherLines = [];
    for (var i = 0; i < (t.lines || []).length; i++) {
        var tl = t.lines[i];
        var accId = tl.account || findAccountByNameHint(tl.nameHint) || '';
        var amt = Number(tl.fixedAmount) || 0;
        voucherLines.push({ id: uid(), account: accId, details: tl.details ? JSON.parse(JSON.stringify(tl.details)) : {}, debit: (tl.side === 'debit') ? amt : 0, credit: (tl.side === 'credit') ? amt : 0, description: tl.desc || '' });
    }
    if (voucherLines.length === 0) voucherLines.push({ id: uid(), account: '', details: {}, debit: 0, credit: 0, description: '' });
    if (t.desc && !document.getElementById('v-desc').value.trim()) document.getElementById('v-desc').value = t.desc;
    renderVoucherLines();
    showToast('✅ الگو اعمال شد.');
}

function saveVoucherAsTemplate() {
    var valid = voucherLines.filter(function (l) { return l.account; });
    if (valid.length === 0) { alert('ابتدا حساب انتخاب کن.'); return; }
    var name = prompt('نام الگو:'); if (!name) return; name = name.trim(); if (!name) return;
    var tplDesc = document.getElementById('v-desc').value.trim();
    var tpl = { id: uid(), name: name, desc: tplDesc, lines: valid.map(function (l) { var amt = Number(l.debit) > 0 ? Number(l.debit) : Number(l.credit); return { account: l.account, details: l.details || {}, desc: l.description || '', side: (Number(l.debit) > 0 ? 'debit' : 'credit'), fixedAmount: amt || 0 }; }) };
    var list = DB.load('voucherTemplates', []); list.push(tpl);
    DB.save('voucherTemplates', list);
    if (typeof refreshTemplateSelect === 'function') refreshTemplateSelect();
    if (typeof renderTemplateList === 'function') renderTemplateList();
    showToast('✅ الگو ذخیره شد.');
}

function copyVoucherDescriptionFallback(value) {
    var area = document.createElement('textarea');
    area.value = value;
    area.setAttribute('readonly', 'readonly');
    area.style.position = 'fixed'; area.style.opacity = '0'; area.style.pointerEvents = 'none';
    document.body.appendChild(area); area.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(area);
    return ok;
}

function bindVoucherForm() {
    /* ✅ اطمینان اضافی: در بدنه bind هم datalist را پر کن */
    if (typeof refreshStdDescDatalist === 'function') {
        try { refreshStdDescDatalist(); } catch(e) {}
    }

    var addBtn = document.getElementById('add-line');
    if (addBtn && !addBtn.dataset.bound) { addBtn.dataset.bound = '1'; addBtn.addEventListener('click', function () { voucherLines.push({ id: uid(), account: '', details: {}, debit: 0, credit: 0, description: '' }); renderVoucherLines(); }); }
    var saveBtn = document.getElementById('save-voucher');
    if (saveBtn && !saveBtn.dataset.bound) { saveBtn.dataset.bound = '1'; saveBtn.addEventListener('click', function () { persistVoucher(false); }); }
    var saveApproveBtn = document.getElementById('save-voucher-approve');
    if (saveApproveBtn && !saveApproveBtn.dataset.bound) { saveApproveBtn.dataset.bound = '1'; saveApproveBtn.addEventListener('click', function () { persistVoucher(true); }); }
    var newBtn = document.getElementById('new-voucher');
    if (newBtn && !newBtn.dataset.bound) { newBtn.dataset.bound = '1'; newBtn.addEventListener('click', newVoucherForm); }
    var vDescClearBtn = document.getElementById('v-desc-clear');
    if (vDescClearBtn && !vDescClearBtn.dataset.bound) { vDescClearBtn.dataset.bound = '1'; vDescClearBtn.addEventListener('click', function () { document.getElementById('v-desc').value = ''; document.getElementById('v-desc').focus(); }); }
    var vDescCopyBtn = document.getElementById('v-desc-copy');
    if (vDescCopyBtn && !vDescCopyBtn.dataset.bound) {
        vDescCopyBtn.dataset.bound = '1';
        vDescCopyBtn.addEventListener('click', function () {
            var input = document.getElementById('v-desc');
            var value = input ? String(input.value || '') : '';
            if (!value.trim()) { showToast('متن شرح سند خالی است.'); return; }
            function copied(ok) { showToast(ok ? '📋 متن شرح سند کپی شد.' : 'کپی متن انجام نشد.'); }
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(value).then(function () { copied(true); }).catch(function () { copied(copyVoucherDescriptionFallback(value)); });
            } else copied(copyVoucherDescriptionFallback(value));
        });
    }
    var applyTplBtn = document.getElementById('apply-template');
    if (applyTplBtn && !applyTplBtn.dataset.bound) { applyTplBtn.dataset.bound = '1'; applyTplBtn.addEventListener('click', function () { var id = document.getElementById('v-template').value; if (!id) { alert('الگو انتخاب کن.'); return; } applyTemplate(id); }); }
    var saveAsTplBtn = document.getElementById('save-as-template');
    if (saveAsTplBtn && !saveAsTplBtn.dataset.bound) { saveAsTplBtn.dataset.bound = '1'; saveAsTplBtn.addEventListener('click', saveVoucherAsTemplate); }
    var gotoTplBtn = document.getElementById('goto-templates');
    if (gotoTplBtn && !gotoTplBtn.dataset.bound) { gotoTplBtn.dataset.bound = '1'; gotoTplBtn.addEventListener('click', function () { goToPage('templates'); }); }
    var timeBtn = document.getElementById('v-time-clock');
    if (timeBtn && !timeBtn.dataset.bound) {
        timeBtn.dataset.bound = '1';
        timeBtn.addEventListener('click', function() {
            if (typeof openTimePicker === 'function') { var currentVal = document.getElementById('v-time').value || getCurrentTimeHHMM(); openTimePicker(function(t) { document.getElementById('v-time').value = t; }, currentVal); }
        });
    }
}

window.getCurrentTimeHHMM         = getCurrentTimeHHMM;
window.renderVoucherLines         = renderVoucherLines;
window.copyVoucherLine            = copyVoucherLine;
window.moveLine                   = moveLine;
window.updateVoucherTotals        = updateVoucherTotals;
window.newVoucherForm             = newVoucherForm;
window.loadVoucherForEdit         = loadVoucherForEdit;
window.persistVoucher             = persistVoucher;
window.applyTemplate              = applyTemplate;
window.saveVoucherAsTemplate      = saveVoucherAsTemplate;
window.bindVoucherForm            = bindVoucherForm;

console.log('✅ [modules/vouchers/form.js] loaded — std-desc-datalist fix applied');
