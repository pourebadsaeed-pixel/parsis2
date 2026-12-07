/* ============================================================
   پارسیس — خزانه ▸ اطلاعات پایه ▸ «عملیات تبدیل شبا»   ✅ v2.8.10
   مسیر: js/modules/treasury-sheba.js

   درخواست کاربر: «زیرمجموعه ماژول خزانه، اطلاعات پایه یه عملیات
   تبدیل شبایی میخوام که برای همه بانک ها بتونه کارت به شبا،
   حساب به شبا، شبا به حساب، کارت به حساب و حساب به کارت رو
   تبدیل کنه و اسم بانک و شعبه رو هم می تونه نشون بده»

   توانایی‌ها (کاملاً آفلاین، بدون هیچ سرویس بیرونی):
     • کارت ←→ بانک: جدول BIN (پیش‌شمارهٔ رسمی کارت‌های بانکی ایران)
     • حساب ←→ شبا: ساخت استاندارد MOD-97 (کد بانک + حساب ۱۹ رقمی)
       — همان موتور ibanGenerate که از v2.8.4 در ویجت‌ها استفاده می‌شود
     • شبا ←→ حساب + نام بانک: تجزیهٔ استاندارد IBAN ایران
     • کارت ←→ حساب/شبا و حساب ←→ کارت: اگر ورودی با یکی از
       «حساب‌های بانکی ذخیره‌شدهٔ» کاربر مطابق باشد، تبدیل کامل
       (شبا/حساب/کارت + نام بانک + شعبه) انجام می‌شود؛ در غیر این
       صورت نام بانک از BIN تشخیص داده می‌شود و صادقانه توضیح داده
       می‌شود که شمارهٔ کارت به‌تنهایی شمارهٔ حساب را در بر ندارد.
   ============================================================ */
'use strict';

/* ---------- جدول BIN کارت‌های بانکی ایران (منبع: جدول عمومی شاپرک) ----------
   [BIN شش‌رقمی، کد شبا، نام بانک] — کد شبا برای نمایش/اتصال به ابزار شبا */
var SC_CARD_BINS = [
    ['603799', '017', 'بانک ملی ایران'],
    ['610433', '012', 'بانک ملت'],
    ['589210', '015', 'بانک سپه'],
    ['627353', '018', 'بانک تجارت'],
    ['585983', '018', 'بانک تجارت'],
    ['627648', '020', 'بانک توسعه صادرات'],
    ['207177', '020', 'بانک توسعه صادرات'],
    ['639346', '021', 'پست بانک ایران'],
    ['502908', '022', 'بانک توسعه تعاون'],
    ['603770', '016', 'بانک کشاورزی'],
    ['639217', '016', 'بانک کشاورزی'],
    ['627884', '054', 'بانک پارسیان'],
    ['622015', '055', 'بانک اقتصاد نوین'],
    ['627412', '055', 'بانک اقتصاد نوین'],
    ['502229', '057', 'بانک پاسارگاد'],
    ['639347', '057', 'بانک پاسارگاد'],
    ['621986', '056', 'بانک سامان'],
    ['605364', '058', 'بانک سرمایه'],
    ['505785', '069', 'بانک ایران زمین'],
    ['505416', '064', 'بانک گردشگری'],
    ['606373', '060', 'بانک قرض‌الحسنه مهر ایران'],
    ['502938', '053', 'بانک کارآفرین'],
    ['627488', '053', 'بانک کارآفرین'],
    ['585949', '051', 'بانک خاورمیانه'],
    ['639599', '019', 'بانک قوامین'],
    ['504172', '070', 'بانک قرض‌الحسنه رسالت'],
    ['505801', '068', 'بانک کوثر'],
    ['504706', '061', 'بانک شهر'],
    ['505432', '066', 'بانک دی'],
    ['636214', '062', 'بانک آینده'],
    ['505857', '063', 'بانک انصار'],
    ['636949', '065', 'بانک حکمت ایرانیان']
];

/* حالت‌های تبدیل — همان پنج عملیاتی که کاربر خواسته است */
var SC_MODES = [
    { id: 'card2sheba',    label: '💳 کارت به شبا',    ph: 'شمارهٔ کارت ۱۶ رقمی',  needBank: false },
    { id: 'account2sheba', label: '🏛 حساب به شبا',    ph: 'شمارهٔ حساب',           needBank: true  },
    { id: 'sheba2account', label: '🔁 شبا به حساب',    ph: 'IR + ۲۴ رقم شبا',      needBank: false },
    { id: 'card2account',  label: '💳 کارت به حساب',   ph: 'شمارهٔ کارت ۱۶ رقمی',  needBank: false },
    { id: 'account2card',  label: '🏛 حساب به کارت',   ph: 'شمارهٔ حساب',           needBank: false }
];

var SC_CUR_MODE = 'card2sheba';

/* ---------- ابزارهای کمکی ---------- */

/* الگوریتم لان (Luhn) برای رقم کنترل کارت‌های بانکی */
function _scLuhnOk(d16) {
    if (!/^\d{16}$/.test(d16)) return false;
    var sum = 0, dbl = false;
    for (var i = d16.length - 1; i >= 0; i--) {
        var n = Number(d16.charAt(i));
        if (dbl) { n *= 2; if (n > 9) n -= 9; }
        sum += n; dbl = !dbl;
    }
    return sum % 10 === 0;
}

/* بانک از روی BIN کارت */
function _scBankFromCard(card16) {
    for (var i = 0; i < SC_CARD_BINS.length; i++) {
        if (card16.indexOf(SC_CARD_BINS[i][0]) === 0) {
            return { bin: SC_CARD_BINS[i][0], code: SC_CARD_BINS[i][1], name: SC_CARD_BINS[i][2] };
        }
    }
    return null;
}

/* تطبیق ورودی با حساب‌های بانکیِ ذخیره‌شدهٔ کاربر.
   خروجی: { rec, field: 'card'|'account'|'iban' } یا null */
function _scSavedMatch(digits) {
    var banks = DB.load('bankAccounts', []) || [];
    var strip = function (d) { return String(d || '').replace(/^0+(?=\d)/, ''); };
    var dIn = strip(digits);
    if (!dIn) return null;
    for (var i = 0; i < banks.length; i++) {
        var b = banks[i] || {};
        var cd = (String(b.card || '').replace(/\D/g, ''));
        var ad = strip(String(b.account || '').replace(/\D/g, ''));
        var bd = strip(ibanDigitsOf(b.iban));
        if (dIn.length === 16 && cd === dIn) return { rec: b, field: 'card' };
        if (dIn.length === 24 && bd === dIn) return { rec: b, field: 'iban' };
        if (dIn.length <= 19 && ad === dIn)  return { rec: b, field: 'account' };
    }
    return null;
}

/* سطر نتیجه */
function _scRow(label, value, copyable) {
    var v = (value === undefined || value === null || value === '') ? '' : String(value);
    return '<div class="sc-row">'
        +  '<span class="sc-lbl">' + esc(label) + '</span>'
        +  '<span class="sc-val" dir="ltr">' + (v ? esc(v) : '—') + '</span>'
        +  (v && copyable !== false ? _copyIcoBtn(v, 'کپی ' + label + ' (متن خام — قابل پیست در همراه بانک)', 'cp-mini') : '')
        +  '</div>';
}

/* تبدیل اصلی — خروجی: { rows, warn, note } */
function _scConvert(mode, raw) {
    var digits = normalizeDigits(String(raw || '')).replace(/\D/g, '');
    if (!digits) return null;

    var warn = '', note = '';
    var rows = [];

    if (mode === 'sheba2account') {
        /* شبا به حساب — استاندارد IBAN ایران؛ برای «همه» بانک‌ها کار می‌کند */
        var d = ibanDigitsOf(digits);   /* IR اگر چسبیده باشد هم حذف می‌شود */
        if (d.length === 26) d = d.slice(2);   /* «IR» + ۲۴ رقم → خودِ شبای ۲۴ رقمی */
        if (d.length !== 24) {
            return { rows: [], warn: 'شبا باید ۲۴ رقم (با IR مجموعاً ۲۶ نویسه) باشد — ورودی فعلی ' + toFa(d.length) + ' رقم است.', note: '' };
        }
        var v = ibanValidate('IR' + d);
        var savedI = _scSavedMatch(d);
        rows.push(_scRow('شمارهٔ حساب', v.account));
        rows.push(_scRow('نام بانک', v.bankName || (savedI && savedI.rec.bank) || 'کد ' + toFa(v.bankCode) + ' (نامشخص)', false));
        if (savedI && savedI.rec.branchName) {
            rows.push(_scRow('شعبه', savedI.rec.branchName, false));
            note = 'این شبا با حساب ذخیره‌شدهٔ «' + (savedI.rec.bank || '') + '» شما مطابق بود — شعبه از همان نمایش داده شد.';
        } else {
            note = 'شعبه فقط وقتی نمایش داده می‌شود که شبا با یکی از حساب‌های ذخیره‌شدهٔ شما مطابق باشد.';
        }
        rows.push(_scRow('شبا', 'IR' + d));
        if (!v.ok) warn = 'رقم کنترل شبا (MOD-97) درست نیست — شبا را دوباره بررسی کنید.';
        return { rows: rows, warn: warn, note: note };
    }

    if (mode === 'account2sheba') {
        /* حساب به شبا — ساخت استاندارد MOD-97 از کد بانک + حساب */
        var acct = digits;
        if (acct.length > 19) {
            return { rows: [], warn: 'شمارهٔ حساب بلندتر از استاندارد ۱۹ رقمی است — از حالت «شبا به حساب» استفاده کنید.', note: '' };
        }
        if (acct.length < 4) {
            return { rows: [], warn: 'شمارهٔ حساب باید حداقل ۴ رقم باشد.', note: '' };
        }
        if (/^[456]\d{15}$/.test(acct)) warn = 'این ورودی ۱۶ رقمیِ شبیه کارت است — اگر شمارهٔ کارت را وارد کرده‌اید، از حالت «کارت به شبا» استفاده کنید.';
        var sel = document.getElementById('sc-bank');
        var code = sel ? (sel.value || '') : '';
        var savedA = _scSavedMatch(acct);
        if (savedA) {
            /* حساب ذخیره‌شده: شبای واقعی (ذخیره‌شده یا تولیدشده) برگزیده می‌شود */
            var r284 = resolveAccountIban(savedA.rec);
            rows.push(_scRow('شبا', r284 && r284.iban ? r284.iban : ''));
            rows.push(_scRow('شمارهٔ حساب', acct));
            rows.push(_scRow('نام بانک', savedA.rec.bank || (r284 && r284.bankName) || '—', false));
            rows.push(_scRow('شعبه', savedA.rec.branchName || '', false));
            if (r284 && r284.source === 'generated') note = 'شبا از روی شمارهٔ حساب ساخته شد (حساب ذخیره‌شدهٔ شما — شبای ذخیره‌شده نداشت).';
            else note = 'این حساب در «فهرست حساب‌های بانکی» شما ذخیره است و شبای ذخیره‌شدهٔ آن نمایش داده شد.';
            return { rows: rows, warn: warn, note: note };
        }
        if (!code) {
            return { rows: [], warn: 'برای ساخت شبا، بانک را از فهرست انتخاب کنید (یا اگر این حساب ذخیره‌شده است، دقیقاً همان شماره را وارد کنید).', note: '' };
        }
        var bk = ibanBankByCode(code);
        var gen = ibanGenerate(code, acct);
        if (!gen) {
            return { rows: [], warn: 'ساخت شبا ناموفق بود — شمارهٔ حساب یا بانک انتخابی را بررسی کنید.', note: '' };
        }
        rows.push(_scRow('شبا', gen));
        rows.push(_scRow('شمارهٔ حساب', acct));
        rows.push(_scRow('نام بانک', bk ? bk.name : '—', false));
        note = 'شبا با الگوی استاندارد «کد بانک + حساب صفرپوش ۱۹ رقمی» و رقم کنترل MOD-97 ساخته شد. شعبه از روی شمارهٔ حساب قابل تشخیص نیست (فقط برای حساب‌های ذخیره‌شده نمایش داده می‌شود).';
        return { rows: rows, warn: warn, note: note };
    }

    if (mode === 'card2sheba' || mode === 'card2account') {
        /* کارت به شبا / کارت به حساب — بانک از BIN؛ تبدیل کامل فقط
           وقتی که کارت با حساب ذخیره‌شدهٔ کاربر مطابق باشد */
        if (digits.length !== 16) {
            return { rows: [], warn: 'شمارهٔ کارت باید ۱۶ رقم باشد — ورودی فعلی ' + toFa(digits.length) + ' رقم است.', note: '' };
        }
        var bank = _scBankFromCard(digits);
        if (!bank) {
            return { rows: [], warn: 'پیش‌شمارهٔ (BIN) این کارت در جدول بانک‌های ایران نیست — رقم‌های اول را بررسی کنید.', note: '' };
        }
        if (!_scLuhnOk(digits)) warn = 'رقم کنترل کارت (Luhn) درست نیست — احتمالاً در رقم‌ها اشتباه تایپی هست.';
        var savedC = _scSavedMatch(digits);
        rows.push(_scRow('نام بانک', bank.name, false));
        if (savedC) {
            var r = resolveAccountIban(savedC.rec);
            if (mode === 'card2sheba') {
                rows.unshift(_scRow('شبا', r && r.iban ? r.iban : ''));
                if (r && r.source === 'generated') note = 'شبا از روی شمارهٔ حساب ذخیره‌شدهٔ همین کارت ساخته شد.';
                else note = 'این کارت با حساب ذخیره‌شدهٔ شما مطابق بود — شبای ذخیره‌شدهٔ آن نمایش داده شد.';
            } else {
                rows.unshift(_scRow('شمارهٔ حساب', savedC.rec.account || ''));
                note = 'این کارت با حساب ذخیره‌شدهٔ شما مطابق بود — شمارهٔ حساب از همان برگرفته شد.';
            }
            rows.push(_scRow('شمارهٔ کارت', digits));
            rows.push(_scRow('شعبه', savedC.rec.branchName || '', false));
            return { rows: rows, warn: warn, note: note };
        }
        rows.push(_scRow('شمارهٔ کارت', digits));
        if (mode === 'card2sheba') {
            note = 'شمارهٔ کارت شمارهٔ حساب را در خود ندارد، پس ساخت شبا از کارت به‌صورت استاندارد ممکن نیست. اگر این کارت از حساب‌های شماست، آن را یک‌بار در «فهرست حساب‌های بانکی» ذخیره کنید تا این ابزار تبدیل کامل (شبا/حساب + شعبه) را برایش انجام دهد.';
        } else {
            note = 'شمارهٔ کارت شمارهٔ حساب را در خود ندارد. اگر این کارت در «فهرست حساب‌های بانکی» شما ذخیره شده باشد، این ابزار شمارهٔ حساب و شعبه‌اش را نمایش می‌دهد.';
        }
        return { rows: rows, warn: warn, note: note };
    }

    if (mode === 'account2card') {
        /* حساب به کارت — فقط از حساب‌های ذخیره‌شدهٔ کاربر */
        var acct2 = digits;
        if (acct2.length > 19) warn = 'این طول بیشتر از استاندارد شمارهٔ حساب است.';
        var savedA2 = _scSavedMatch(acct2);
        if (savedA2 && savedA2.rec.card) {
            rows.push(_scRow('شمارهٔ کارت', String(savedA2.rec.card).replace(/\D/g, '')));
            rows.push(_scRow('شمارهٔ حساب', acct2));
            rows.push(_scRow('نام بانک', savedA2.rec.bank || '—', false));
            rows.push(_scRow('شعبه', savedA2.rec.branchName || '', false));
            if (!_scLuhnOk(String(savedA2.rec.card).replace(/\D/g, ''))) warn = 'شمارهٔ کارت ذخیره‌شده رقم کنترل معتبر ندارد — در اطلاعات پایه آن را بررسی کنید.';
            return { rows: rows, warn: warn, note: 'این حساب در «فهرست حساب‌های بانکی» شما با شمارهٔ کارت ذخیره است.' };
        }
        rows.push(_scRow('شمارهٔ حساب', acct2));
        rows.push(_scRow('شمارهٔ کارت', '', true));
        return {
            rows: rows, warn: warn,
            note: 'شمارهٔ کارت از روی شمارهٔ حساب استخراج نمی‌شود. اگر این حساب با کارتش در «فهرست حساب‌های بانکی» ذخیره شده باشد، این ابزار کارت، بانک و شعبه را نمایش می‌دهد.'
        };
    }

    return null;
}

/* ---------- رندر صفحه ---------- */

function _scRenderModes() {
    var wrap = document.getElementById('sc-modes');
    if (!wrap) return;
    var h = '';
    SC_MODES.forEach(function (m) {
        h += '<button type="button" class="sc-mode-chip' + (m.id === SC_CUR_MODE ? ' active' : '') + '" data-sc-mode="' + m.id + '">' + m.label + '</button>';
    });
    wrap.innerHTML = h;
    wrap.querySelectorAll('.sc-mode-chip').forEach(function (b) {
        b.addEventListener('click', function () {
            SC_CUR_MODE = b.getAttribute('data-sc-mode');
            _scRenderModes();
            _scSyncModeUi();
        });
    });
}

function _scSyncModeUi() {
    var m = SC_MODES.find(function (x) { return x.id === SC_CUR_MODE; }) || SC_MODES[0];
    var lbl = document.getElementById('sc-input-label');
    var inp = document.getElementById('sc-input');
    var bankWrap = document.getElementById('sc-bank-wrap');
    if (lbl) lbl.textContent = 'ورودی — ' + m.label;
    if (inp) inp.placeholder = m.ph;
    if (bankWrap) bankWrap.style.display = m.needBank ? '' : 'none';
    var res = document.getElementById('sc-result');
    if (res) res.innerHTML = '';
}

function _scRenderResult(res) {
    var box = document.getElementById('sc-result');
    if (!box) return;
    if (!res || !res.rows || res.rows.length === 0) {
        box.innerHTML = res && res.warn
            ? '<div class="sc-result-card"><div class="sc-warn">⚠️ ' + esc(res.warn) + '</div></div>'
            : '';
        return;
    }
    var h = '<div class="sc-result-card">';
    if (res.warn) h += '<div class="sc-warn">⚠️ ' + esc(res.warn) + '</div>';
    res.rows.forEach(function (rHtml) { h += rHtml; });
    if (res.note) h += '<div class="sc-note">ℹ️ ' + esc(res.note) + '</div>';
    h += '</div>';
    box.innerHTML = h;
}

function _scRun() {
    var inp = document.getElementById('sc-input');
    if (!inp) return;
    var raw = String(inp.value || '').trim();
    if (!raw) { _scRenderResult(null); return; }
    _scRenderResult(_scConvert(SC_CUR_MODE, raw));
}

function _scFillBankSelect() {
    var sel = document.getElementById('sc-bank');
    if (!sel) return;
    if (sel.options && sel.options.length > 1) return; /* یک‌بار پر می‌شود */
    var h = '<option value="">— بانک را انتخاب کنید (' + toFa(IBAN_BANKS.length) + ' بانک) —</option>';
    IBAN_BANKS.forEach(function (b) {
        h += '<option value="' + esc(b.code) + '">' + esc(b.name) + ' (' + toFa(b.code) + ')</option>';
    });
    sel.innerHTML = h;
}

/* نقطهٔ ورود روتر — هر بار باز شدن صفحه صدا زده می‌شود */
function initShebaConvertPage() {
    var page = document.getElementById('page-sheba-convert');
    if (!page) return;

    _scRenderModes();
    _scSyncModeUi();
    _scFillBankSelect();

    var inp = document.getElementById('sc-input');
    if (inp && !inp._scBound) {
        inp._scBound = true;
        inp.addEventListener('input', _scRun);
        inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') _scRun(); });
    }
    var btn = document.getElementById('sc-convert');
    if (btn && !btn._scBound) {
        btn._scBound = true;
        btn.addEventListener('click', function () { _scRun(); if (!inp.value.trim()) showToast('مقدار ورودی را وارد کنید'); });
    }
    var sel = document.getElementById('sc-bank');
    if (sel && !sel._scBound) {
        sel._scBound = true;
        sel.addEventListener('change', _scRun);
    }
}

window.initShebaConvertPage = initShebaConvertPage;
window.SC_CARD_BINS = SC_CARD_BINS;

console.log('✅ [modules/treasury-sheba.js] loaded — عملیات تبدیل شبا (v2.8.10): کارت↔شبا، حساب↔شبا، کارت↔حساب + نام بانک/شعبه');
