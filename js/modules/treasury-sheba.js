/* ============================================================
   پارسیس — خزانه ▸ اطلاعات پایه ▸ «عملیات تبدیل شبا»   ✅ v2.8.14
   مسیر: js/modules/treasury-sheba.js

   درخواست کاربر (v2.8.10): «زیرمجموعه ماژول خزانه، اطلاعات پایه یه
   عملیات تبدیل شبایی میخوام که برای همه بانک ها بتونه کارت به شبا،
   حساب به شبا، شبا به حساب، کارت به حساب و حساب به کارت رو
   تبدیل کنه و اسم بانک و شعبه رو هم می تونه نشون بده»

   درخواست کاربر (v2.8.13): «در خصوص عملیات تبدیل شبا لطفا از سایت
   خود بانک ها استفاده کن چون اکثر بانک ها در سایتشون این قابلیت رو
   گذاشتن؛ و حالت ها و راهنما های دیگه رو حذف کن؛ نمیخوام تنظیمات
   یا چیز اضافه دیگه ای باشه.»

   درخواست کاربر (v2.8.14): «میخوام برای محاسبه شبا و کارت هر بانک
   به صورت هوشمند مستقیما به اون صفحه بره نه به صفحه اولیه بانک»

   توانایی‌ها (کاملاً آفلاین، بدون هیچ سرویس واسطه و بدون هیچ کلید):
     • کارت ←→ بانک: جدول BIN (پیش‌شمارهٔ رسمی کارت‌های بانکی ایران)
     • حساب ←→ شبا: ساخت استاندارد MOD-97 (کد بانک + حساب ۱۹ رقمی)
       — همان موتور ibanGenerate که از v2.8.4 در ویجت‌ها استفاده می‌شود
     • شبا ←→ حساب + نام بانک: تجزیهٔ استاندارد IBAN ایران
     • کارت ←→ حساب/شبا و حساب ←→ کارت: اگر ورودی با یکی از
       «حساب‌های بانکی ذخیره‌شدهٔ» کاربر (یا حافظهٔ استعلام قدیمی
       v2.8.11-12 روی همین دستگاه) مطابق باشد، تبدیل کامل انجام می‌شود
     • 🌐 «محاسبهٔ شبا در سایت …»: ✅ v2.8.14 هوشمند و مستقیم —
       برای هر بانک، نشانیِ صفحهٔ خودِ ابزار تبدیل همان بانک (نه صفحهٔ
       اولیهٔ سایت): فهرست راستی‌آزمایی‌شدهٔ SC_BANK_SITES؛ برای بانک‌های
       ابزار عمومی، عمیق‌ترین نشانیِ ممکن + راهنمای دقیق منو — روی
       دستگاه کاربر در مرورگر باز می‌شود
   ============================================================ */
'use strict';

/* ---------- جدول BIN کارت‌های بانکی ایران (منبع: جدول عمومی شاپرک) ----------
   [BIN شش‌رقمی، کد شبا، نام بانک] — کد شبا برای اتصال به سایت همان بانک */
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
    /* ✅ v2.8.13 — رفع خطای v2.8.10: قوامین 019 نبود (۰۱۹ = صادرات)؛
       قوامین در بانک سپه ادغام شده و حساب‌هایش امروز با کد ۰۱۵ است */
    ['639599', '015', 'بانک قوامین (ادغام در سپه)'],
    ['504172', '070', 'بانک قرض‌الحسنه رسالت'],
    ['505801', '068', 'بانک کوثر'],
    ['504706', '061', 'بانک شهر'],
    ['505432', '066', 'بانک دی'],
    ['636214', '062', 'بانک آینده'],
    ['505857', '063', 'بانک انصار (ادغام در سپه)'],
    ['636949', '065', 'بانک حکمت ایرانیان (ادغام در سپه)']
];

/* ✅ v2.8.13/14 — سایت رسمی خود بانک‌ها (بدون واسطه)
   tool    : ✅ v2.8.14 صفحهٔ مستقیم «محاسبهٔ شبا / تبدیل کارت به شبا» همان بانک
   toolAcc : صفحهٔ مستقیم «سپرده/حساب به شبا» همان بانک (وقتی از کارت جدا است)
   home    : وب‌سایت رسمی بانک — برای بانک‌هایی که ابزارشان در منوی سایت است،
             hint دقیقاً می‌گوید کدام منو (عمیق‌ترین نشانیِ در دسترس) */
var SC_BANK_SITES = {
    '012': { name: 'بانک ملت',            home: 'https://www.bankmellat.ir', hint: 'منوی خدمات ← «شماره شبا» (نیازمند ورود به اینترنت‌بانک)' },
    '014': { name: 'بانک مسکن',           home: 'https://www.bank-maskan.ir', hint: 'بخش «سامانه شبا» سایت بانک' },
    '015': { name: 'بانک سپه',            home: 'https://www.banksepah.ir', hint: 'منوی سایت ← «آگاهی از شماره شبا» — پوشش بانک‌های ادغام‌شده (انصار، قوامین، حکمت، کوثر)' },
    '016': { name: 'بانک کشاورزی',         tool: 'https://sheba.bki.ir', home: 'https://www.bki.ir' },
    '017': { name: 'بانک ملی ایران',       tool: 'https://bmi.ir/fa/shaba', home: 'https://www.bmi.ir' },
    '018': { name: 'بانک تجارت',          tool: 'https://www.tejaratbank.ir/web_directory/1835.html', home: 'https://www.tejaratbank.ir' },
    '019': { name: 'بانک صادرات ایران',    home: 'https://www.bsi.ir', hint: 'همراه‌بانک/اینترنت‌بانک یا تلفن گویای ۰۹۶۰۲' },
    '020': { name: 'بانک توسعه صادرات',    home: 'https://www.edbi.ir', hint: 'اینترنت‌بانک توسعه صادرات' },
    '021': { name: 'پست بانک ایران',       home: 'https://www.postbank.ir', hint: 'همپا/اینترنت‌بانک پست بانک' },
    '022': { name: 'بانک توسعه تعاون',     home: 'https://www.ttbank.ir', hint: 'اینترنت‌بانک توسعه تعاون' },
    '053': { name: 'بانک کارآفرین',       home: 'https://www.karafarinbnk.ir', hint: 'همراه‌بانک کارآفرین' },
    '054': { name: 'بانک پارسیان',        home: 'https://www.parsian-bank.ir', hint: 'اینترنت‌بانک/«خانهٔ پارسیان» ← محاسبهٔ شبا' },
    '055': { name: 'بانک اقتصاد نوین',     tool: 'https://enbank.ir/fa/page/100678.html', home: 'https://www.enbank.ir' },
    '056': { name: 'بانک سامان',          tool: 'https://www.sb24.com/portal/home/?286147/%D9%85%D8%AD%D8%A7%D8%B3%D8%A8%D9%87-%D8%B4%D8%A8%D8%A7', home: 'https://www.sb24.ir' },
    '057': { name: 'بانک پاسارگاد',        tool: 'https://vbank.bpi.ir/public/inquiries/card-to-iban', toolAcc: 'https://vbank.bpi.ir/public/inquiries/deposit-to-iban', home: 'https://bpi.ir' },
    '058': { name: 'بانک سرمایه',         home: 'https://www.sbank.ir', hint: 'همراه‌بانک سرمایه' },
    '059': { name: 'بانک سینا',           home: 'https://www.sinabank.ir', hint: 'اینترنت‌بانک سینا' },
    '061': { name: 'بانک شهر',            tool: 'https://www.shahr-bank.ir/fa/page/100658-%D9%85%D8%AD%D8%A7%D8%B3%D8%A8%D9%87-%DA%A9%D8%AF-%D8%B4%D8%A8%D8%A7.html', home: 'https://www.shahr-bank.ir' },
    '062': { name: 'بانک آینده',          tool: 'https://bmi.ir/fa/shaba', home: 'https://www.bmi.ir', hint: 'بانک آینده در بانک ملی ادغام شد' },
    '063': { name: 'بانک انصار',          home: 'https://www.banksepah.ir', hint: 'در بانک سپه ادغام شد — منوی «آگاهی از شماره شبا»' },
    '065': { name: 'بانک حکمت ایرانیان',   home: 'https://www.banksepah.ir', hint: 'در بانک سپه ادغام شد — منوی «آگاهی از شماره شبا»' },
    '066': { name: 'بانک دی',             home: 'https://www.bank-day.ir', hint: 'همراه‌بانک دی' },
    '069': { name: 'بانک ایران زمین',      home: 'https://www.izbank.ir', hint: 'اینترنت‌بانک ایران زمین' }
};

/* حالت‌های تبدیل — همان پنج عملیاتی که کاربر خواسته است */
var SC_MODES = [
    { id: 'card2sheba',    label: '💳 کارت به شبا',    ph: 'شمارهٔ کارت ۱۶ رقمی',  needBank: false },
    { id: 'account2sheba', label: '🏛 حساب به شبا',    ph: 'شمارهٔ حساب',           needBank: true  },
    { id: 'sheba2account', label: '🔁 شبا به حساب',    ph: 'IR + ۲۴ رقم شبا',      needBank: false },
    { id: 'card2account',  label: '💳 کارت به حساب',   ph: 'شمارهٔ کارت ۱۶ رقمی',  needBank: false },
    { id: 'account2card',  label: '🏛 حساب به کارت',   ph: 'شمارهٔ حساب',           needBank: true  }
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

/* کد بانک از نام بانک (برای حساب‌های ذخیره‌شده) */
function _scCodeFromBankName(name) {
    var b = ibanBankFromName(name);
    return b ? b.code : '';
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

/* ✅ v2.8.11-12 — حافظهٔ استعلام قدیمی (فقط خواندن):
   نتایجی که کاربران نسخه‌های ۲.۸.۱۱/۱۲ آنلاین گرفته‌اند هنوز روی
   دستگاه‌شان هست و آفلاین جواب می‌دهد — بدون هیچ سرویس بیرونی. */
function _scCacheAll() {
    try { return DB.load('scOnline.cache', []) || []; } catch (e) { return []; }
}
function _scCacheMatch(raw) {
    var d = String(raw || '').replace(/\D/g, '');
    if (!d) return null;
    var dS = d.replace(/^0+(?=\d)/, '');
    var arr = _scCacheAll();
    var dg = function (x) { return String(x || '').replace(/\D/g, ''); };
    var accountHit = null;
    for (var i = 0; i < arr.length; i++) {
        var r = arr[i] || {};
        var c = dg(r.card), ib = dg(r.iban), a = dg(r.account).replace(/^0+(?=\d)/, '');
        if (d.length === 16 && c && c === d) return r;
        if ((d.length === 24 || d.length === 26) && ib && (ib === d || ib === d.slice(-24))) return r;
        if (d.length <= 19 && a && a === dS) {
            if (!accountHit || (!dg(accountHit.card) && c && c.length === 16)) accountHit = r;
        }
    }
    return accountHit;
}

/* سطر نتیجه */
function _scRow(label, value, copyable, rtl) {
    var v = (value === undefined || value === null || value === '') ? '' : String(value);
    return '<div class="sc-row">'
        +  '<span class="sc-lbl">' + esc(label) + '</span>'
        +  '<span class="sc-val" dir="' + (rtl ? 'rtl' : 'ltr') + '">' + (v ? esc(v) : '—') + '</span>'
        +  (v && copyable !== false ? _copyIcoBtn(v, 'کپی ' + label + ' (متن خام — قابل پیست در همراه بانک)', 'cp-mini') : '')
        +  '</div>';
}

/* ✅ v2.8.13 — دکمهٔ «🌐 سایت خود بانک» برای نتیجهٔ فعلی */
function _scSiteLink(bankCode, forAccount) {
    if (!bankCode) return '';
    var site = SC_BANK_SITES[bankCode];
    if (!site) return '';
    var url = forAccount ? (site.toolAcc || site.tool || site.home) : (site.tool || site.home);
    if (!url) return '';
    var isTool = (url === site.tool || url === site.toolAcc);
    var label = isTool ? ('محاسبهٔ شبا در سایت ' + site.name) : ('سایت ' + site.name);
    return '<a class="sc-bank-link" href="' + esc(url) + '" target="_blank" rel="noopener" dir="rtl">'
        + '🌐 ' + esc(label)
        + (site.hint ? ' <span class="sc-bank-hint">— ' + esc(site.hint) + '</span>' : '')
        + ' <span class="sc-bank-arrow">↗</span></a>';
}

/* تبدیل اصلی — خروجی: { rows, warn, note, bankCode } */
function _scConvert(mode, raw) {
    var digits = normalizeDigits(String(raw || '')).replace(/\D/g, '');
    if (!digits) return null;

    var warn = '', note = '';
    var rows = [];
    var bankCode = '';

    if (mode === 'sheba2account') {
        /* شبا به حساب — استاندارد IBAN ایران؛ برای «همه» بانک‌ها کار می‌کند */
        var d = ibanDigitsOf(digits);   /* IR اگر چسبیده باشد هم حذف می‌شود */
        if (d.length === 26) d = d.slice(2);   /* «IR» + ۲۴ رقم → خودِ شبای ۲۴ رقمی */
        if (d.length !== 24) {
            return { rows: [], warn: 'شبا باید ۲۴ رقم (با IR مجموعاً ۲۶ نویسه) باشد — ورودی فعلی ' + toFa(d.length) + ' رقم است.', note: '', bankCode: '' };
        }
        var v = ibanValidate('IR' + d);
        var savedI = _scSavedMatch(d);
        var cachedI = _scCacheMatch(d);   /* v2.8.11-12 — حافظهٔ استعلام قدیمی */
        bankCode = v.bankCode || '';
        rows.push(_scRow('شمارهٔ حساب', v.account));
        rows.push(_scRow('نام بانک', v.bankName || (savedI && savedI.rec.bank) || (cachedI && cachedI.bank) || 'کد ' + toFa(v.bankCode) + ' (نامشخص)', false, true));
        if (cachedI && cachedI.owner) rows.push(_scRow('صاحب حساب', cachedI.owner, false, true));
        if (savedI && savedI.rec.branchName) {
            rows.push(_scRow('شعبه', savedI.rec.branchName, false, true));
            note = 'این شبا با حساب ذخیره‌شدهٔ «' + (savedI.rec.bank || '') + '» شما مطابق بود — شعبه از همان نمایش داده شد.';
        } else {
            note = 'شعبه فقط وقتی نمایش داده می‌شود که شبا با یکی از حساب‌های ذخیره‌شدهٔ شما مطابق باشد.';
        }
        rows.push(_scRow('شبا', 'IR' + d));
        if (!v.ok) warn = 'رقم کنترل شبا (MOD-97) درست نیست — شبا را دوباره بررسی کنید.';
        return { rows: rows, warn: warn, note: note, bankCode: bankCode };
    }

    if (mode === 'account2sheba') {
        /* حساب به شبا — ساخت استاندارد MOD-97 از کد بانک + حساب */
        var acct = digits;
        if (acct.length > 19) {
            return { rows: [], warn: 'شمارهٔ حساب بلندتر از استاندارد ۱۹ رقمی است — از حالت «شبا به حساب» استفاده کنید.', note: '', bankCode: '' };
        }
        if (acct.length < 4) {
            return { rows: [], warn: 'شمارهٔ حساب باید حداقل ۴ رقم باشد.', note: '', bankCode: '' };
        }
        if (/^[456]\d{15}$/.test(acct)) warn = 'این ورودی ۱۶ رقمیِ شبیه کارت است — اگر شمارهٔ کارت را وارد کرده‌اید، از حالت «کارت به شبا» استفاده کنید.';
        var sel = document.getElementById('sc-bank');
        var code = sel ? (sel.value || '') : '';
        var savedA = _scSavedMatch(acct);
        if (savedA) {
            /* حساب ذخیره‌شده: شبای واقعی (ذخیره‌شده یا تولیدشده) برگزیده می‌شود */
            var r284 = resolveAccountIban(savedA.rec);
            bankCode = _scCodeFromBankName(savedA.rec.bank) || (r284 && r284.bankCode) || '';
            rows.push(_scRow('شبا', r284 && r284.iban ? r284.iban : ''));
            rows.push(_scRow('شمارهٔ حساب', acct));
            rows.push(_scRow('نام بانک', savedA.rec.bank || (r284 && r284.bankName) || '—', false, true));
            rows.push(_scRow('شعبه', savedA.rec.branchName || '', false, true));
            if (r284 && r284.source === 'generated') note = 'شبا از روی شمارهٔ حساب ساخته شد (حساب ذخیره‌شدهٔ شما — شبای ذخیره‌شده نداشت).';
            else note = 'این حساب در «فهرست حساب‌های بانکی» شما ذخیره است و شبای ذخیره‌شدهٔ آن نمایش داده شد.';
            return { rows: rows, warn: warn, note: note, bankCode: bankCode };
        }
        if (!code) {
            return { rows: [], warn: 'برای ساخت شبا، بانک را از فهرست انتخاب کنید (یا اگر این حساب ذخیره‌شده است، دقیقاً همان شماره را وارد کنید).', note: '', bankCode: '' };
        }
        var bk = ibanBankByCode(code);
        var gen = ibanGenerate(code, acct);
        if (!gen) {
            return { rows: [], warn: 'ساخت شبا ناموفق بود — شمارهٔ حساب یا بانک انتخابی را بررسی کنید.', note: '', bankCode: '' };
        }
        bankCode = code;
        rows.push(_scRow('شبا', gen));
        rows.push(_scRow('شمارهٔ حساب', acct));
        rows.push(_scRow('نام بانک', bk ? bk.name : '—', false, true));
        note = 'شبا با الگوی استاندارد «کد بانک + حساب صفرپوش ۱۹ رقمی» و رقم کنترل MOD-97 ساخته شد — همان روشی که ابزار سایت خود بانک‌ها به کار می‌برند.';
        return { rows: rows, warn: warn, note: note, bankCode: bankCode };
    }

    if (mode === 'card2sheba' || mode === 'card2account') {
        /* کارت به شبا / کارت به حساب — بانک از BIN؛ تبدیل کامل فقط
           وقتی که کارت با حساب ذخیره‌شدهٔ کاربر مطابق باشد */
        if (digits.length !== 16) {
            return { rows: [], warn: 'شمارهٔ کارت باید ۱۶ رقم باشد — ورودی فعلی ' + toFa(digits.length) + ' رقم است.', note: '', bankCode: '' };
        }
        var bank = _scBankFromCard(digits);
        if (!bank) {
            return { rows: [], warn: 'پیش‌شمارهٔ (BIN) این کارت در جدول بانک‌های ایران نیست — رقم‌های اول را بررسی کنید.', note: '', bankCode: '' };
        }
        if (!_scLuhnOk(digits)) warn = 'رقم کنترل کارت (Luhn) درست نیست — احتمالاً در رقم‌ها اشتباه تایپی هست.';
        bankCode = bank.code;
        var savedC = _scSavedMatch(digits);
        rows.push(_scRow('نام بانک', bank.name, false, true));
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
            rows.push(_scRow('شعبه', savedC.rec.branchName || '', false, true));
            return { rows: rows, warn: warn, note: note, bankCode: bankCode };
        }
        /* v2.8.11-12 — حافظهٔ استعلام قدیمی: این کارت قبلاً استعلام شده است */
        var cachedC = _scCacheMatch(digits);
        if (cachedC) {
            var ci = ibanDigitsOf(cachedC.iban || '');
            var cav = String(cachedC.account || '') || (ci ? String((ibanValidate('IR' + ci) || {}).account || '') : '');
            if (mode === 'card2sheba') rows.unshift(_scRow('شبا', cachedC.iban || ''));
            else rows.unshift(_scRow('شمارهٔ حساب', cav || ''));
            rows.push(_scRow('شمارهٔ کارت', digits));
            if (cachedC.owner) rows.push(_scRow('صاحب حساب', cachedC.owner, false, true));
            note = 'این کارت قبلاً استعلام شده و نتیجه در حافظهٔ همین دستگاه ذخیره است (آفلاین).';
            return { rows: rows, warn: warn, note: note, bankCode: bankCode };
        }
        rows.push(_scRow('شمارهٔ کارت', digits));
        /* ✅ v2.8.14 — مسیر رسمی و مستقیم: صفحهٔ ابزار خودِ بانکِ صادرکنندهٔ کارت */
        var site = SC_BANK_SITES[bank.code];
        var direct = site && (site.tool || site.toolAcc);
        if (mode === 'card2sheba') {
            note = direct
                ? 'شمارهٔ کارت به‌تنهایی شمارهٔ حساب را در خود ندارد، پس ساخت شبا فقط از سامانهٔ خود بانک ممکن است — روی «🌐 محاسبهٔ شبا در سایت ' + site.name + '» بزنید تا مستقیما همان صفحهٔ تبدیل بانک باز شود.'
                : 'شمارهٔ کارت به‌تنهایی شمارهٔ حساب را در خود ندارد — روی «🌐 سایت ' + (site ? site.name : bank.name) + '» بزنید و طبق راهنمای کنار دکمه، بخش شبا را باز کنید.';
        } else {
            note = direct
                ? 'شمارهٔ کارت شمارهٔ حساب را در خود ندارد — روی «🌐 محاسبهٔ شبا در سایت ' + site.name + '» بزنید تا مستقیما همان صفحهٔ تبدیل بانک باز شود و شمارهٔ حساب و شبا را بگیرید.'
                : 'شمارهٔ کارت شمارهٔ حساب را در خود ندارد — روی «🌐 سایت ' + (site ? site.name : bank.name) + '» بزنید و طبق راهنمای کنار دکمه، بخش شبا را باز کنید.';
        }
        return { rows: rows, warn: warn, note: note, bankCode: bankCode };
    }

    if (mode === 'account2card') {
        /* حساب به کارت — از حساب‌های ذخیره‌شدهٔ کاربر یا حافظهٔ قدیمی */
        var acct2 = digits;
        if (acct2.length > 19) warn = 'این طول بیشتر از استاندارد شمارهٔ حساب است.';
        var savedA2 = _scSavedMatch(acct2);
        if (savedA2 && savedA2.rec.card) {
            bankCode = _scCodeFromBankName(savedA2.rec.bank) || '';
            rows.push(_scRow('شمارهٔ کارت', String(savedA2.rec.card).replace(/\D/g, '')));
            rows.push(_scRow('شمارهٔ حساب', acct2));
            rows.push(_scRow('نام بانک', savedA2.rec.bank || '—', false, true));
            rows.push(_scRow('شعبه', savedA2.rec.branchName || '', false, true));
            if (!_scLuhnOk(String(savedA2.rec.card).replace(/\D/g, ''))) warn = 'شمارهٔ کارت ذخیره‌شده رقم کنترل معتبر ندارد — در اطلاعات پایه آن را بررسی کنید.';
            return { rows: rows, warn: warn, note: 'این حساب در «فهرست حساب‌های بانکی» شما با شمارهٔ کارت ذخیره است.', bankCode: bankCode };
        }
        var cachedA = _scCacheMatch(acct2);
        if (cachedA && cachedA.card) {
            var cardA = String(cachedA.card).replace(/\D/g, '');
            bankCode = _scCodeFromBankName(cachedA.bank) || '';
            rows.push(_scRow('شمارهٔ کارت', cardA));
            rows.push(_scRow('شمارهٔ حساب', acct2));
            if (cachedA.bank) rows.push(_scRow('نام بانک', cachedA.bank, false, true));
            if (cachedA.owner) rows.push(_scRow('صاحب حساب', cachedA.owner, false, true));
            if (!_scLuhnOk(cardA)) warn = 'شمارهٔ کارتِ حافظهٔ قدیمی رقم کنترل معتبر ندارد.';
            return { rows: rows, warn: warn, note: 'این حساب قبلاً استعلام شده و کارتش در حافظهٔ همین دستگاه ثبت است (آفلاین).', bankCode: bankCode };
        }
        /* بانکِ انتخابی برای راهنمایی مسیر سایت خود بانک */
        var sel2 = document.getElementById('sc-bank');
        bankCode = sel2 ? (sel2.value || '') : '';
        rows.push(_scRow('شمارهٔ حساب', acct2));
        rows.push(_scRow('شمارهٔ کارت', '', true));
        return {
            rows: rows, warn: warn, bankCode: bankCode,
            note: 'شمارهٔ کارت از روی شمارهٔ حساب استخراج نمی‌شود. راهکار ✅: با ابزار رسمی سایت همان بانک (دکمهٔ 🌐) کارتِ این حساب را به شبا تبدیل کنید و اگر کارتِ خودتان است، آن را در «فهرست حساب‌های بانکی» ذخیره کنید تا همیشه اینجا نمایش داده شود.'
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
    var forAccount = (SC_CUR_MODE === 'account2sheba' || SC_CUR_MODE === 'account2card' || SC_CUR_MODE === 'sheba2account');
    var h = '<div class="sc-result-card">';
    if (res.warn) h += '<div class="sc-warn">⚠️ ' + esc(res.warn) + '</div>';
    res.rows.forEach(function (rHtml) { h += rHtml; });
    h += _scSiteLink(res.bankCode, forAccount);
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
window.SC_BANK_SITES = SC_BANK_SITES;

console.log('✅ [modules/treasury-sheba.js] loaded — عملیات تبدیل شبا (v2.8.14): ۵ حالت آفلاین + لینک مستقیم صفحهٔ ابزار هر بانک');
