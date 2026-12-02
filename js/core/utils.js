/* ============================================================
   پارسیس — ابزارهای پایه (اعداد، ارقام، پول، تاریخ شمسی)
   مسیر: js/core/utils.js
   وابستگی: constants.js
   ============================================================ */
'use strict';

/* ============================================================
   بخش ۱ — اعداد و ارقام فارسی
   ============================================================ */

function toFa(x) {
    if (x === undefined || x === null) return '';
    return String(x).replace(/\d/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'[d]; });
}

function toFaSimple(x) {
    return String(x).replace(/\d/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'[d]; });
}

function normalizeDigits(s) {
    if (s === undefined || s === null) return '';
    s = String(s);
    s = s.replace(/[\u06F0-\u06F9]/g, function (d) {
        return String(d.charCodeAt(0) - 0x06F0);
    });
    s = s.replace(/[\u0660-\u0669]/g, function (d) {
        return String(d.charCodeAt(0) - 0x0660);
    });
    s = s.replace(/\u066B/g, '.');
    s = s.replace(/\u060C/g, ',');
    s = s.replace(/\u066C/g, ',');
    return s;
}

function pad2(n) {
    return String(n).length < 2 ? '0' + n : String(n);
}

/* ============================================================
   ✅ v2.8.1 — نرمال‌سازی فارسی برای جستجو (مشترک بین همهٔ ماژول‌ها)
   ی/ي، ک/ك، أ/إ/آ/ٱ، ه/ة، اعراب، نیم‌فاصله/کاراکترهای کنترل،
   ارقام فارسی/عربی → همه یکسان می‌شوند.
   normFaStrict: فاصله‌ها هم حذف می‌شوند تا «ماشین حساب» با
   «ماشین‌حساب» و «ماشینحساب» یکی شود.
   ============================================================ */
function normFa(s) {
    return String(s === undefined || s === null ? '' : s)
        .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')       /* أ إ آ ٱ → ا */
        .replace(/[\u064A\u0649]/g, '\u06CC')                   /* ي ى → ی */
        .replace(/[\u0643]/g, '\u06A9')                         /* ك → ک */
        .replace(/[\u0629]/g, '\u0647')                         /* ة → ه */
        .replace(/[\u064B-\u0652\u0670\u0640]/g, '')            /* اعراب + کشیده */
        .replace(/[\u200B-\u200F\u202A-\u202E\uFEFF]/g, '')     /* نیم‌فاصله/کنترل */
        .replace(/[۰-۹]/g, function (d) { return String.fromCharCode(d.charCodeAt(0) - 0x06F0 + 0x30); })
        .replace(/[٠-٩]/g, function (d) { return String.fromCharCode(d.charCodeAt(0) - 0x0660 + 0x30); })
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
}

function normFaStrict(s) {
    return normFa(s).replace(/\s+/g, '');
}

/* آیا hay شامل عبارت جستجوی q هست؟ (نرمال فارسی + بی‌توجه به فاصله)
   ✅ v2.8.1 — چندکلمه‌ای: همهٔ کلمات باید باشند ولی «ترتیب مهم نیست»
   تا جستجوی «رضایی علی» هم «علی رضایی» را پیدا کند */
function faMatch(hay, q) {
    if (!q) return true;
    var H = normFaStrict(hay);
    if (!H) return false;
    var words = normFa(q).split(' ').filter(Boolean).map(function (w) { return w.replace(/\s+/g, ''); }).filter(Boolean);
    if (words.length === 0) return true;
    if (words.length === 1) return H.indexOf(words[0]) !== -1;
    return words.every(function (w) { return H.indexOf(w) !== -1; });
}

function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

/* ============================================================
   ✅ v2.8.2 — کپی متن خام در کلیپ‌بورد
   مقدار ارقام فارسی/عربی به انگلیسی، جداکننده‌ها/فاصله‌ها/نویسه‌های
   کنترلی حذف می‌شوند تا خروجی همیشه «متن تمیز» باشد و در هر جای
   دیگر (مثل باکس مبلغ یا شبا در اپ همراه بانک) قابل پیست شود.
   ============================================================ */
function copyPlainText(text, okMsg) {
    var clean = normalizeDigits(String(text === undefined || text === null ? '' : text))
        .replace(/[\u200B-\u200F\u202A-\u202E\uFEFF]/g, '')
        .replace(/[٬,\u066C\s]/g, '');
    var promise;
    if (navigator.clipboard && navigator.clipboard.writeText) {
        promise = navigator.clipboard.writeText(clean);
    } else {
        var ta = document.createElement('textarea');
        ta.value = clean;
        ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); } catch (e) {}
        document.body.removeChild(ta);
        promise = Promise.resolve();
    }
    promise.then(function () {
        if (typeof showToast === 'function') showToast(okMsg || ('📋 کپی شد: ' + clean));
    }).catch(function () {
        if (typeof showToast === 'function') showToast('⚠️ کپی نشد — دستی انتخاب و کپی کنید');
    });
    return clean;
}

function esc(s) {
    if (s === undefined || s === null) return '';
    return String(s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

/* ============================================================
   بخش ۲ — پول و واحد
   ============================================================ */

function formatRaw(n) {
    n = Number(n) || 0;
    return Math.round(n).toLocaleString('fa-IR').replace(/\u066C/g, ',');
}

function formatMoney(n) {
    n = Number(n) || 0;
    var mode = (typeof state !== 'undefined' && state.currencyDisplay) || 'rial';
    if (mode === 'toman') return formatRaw(n / 10);
    if (mode === 'million') {
        var v = n / 1000000;
        return v.toLocaleString('fa-IR', { maximumFractionDigits: 3 })
                .replace(/\u066C/g, ',');
    }
    return formatRaw(n);
}

function formatRial(n) {
    n = Number(n) || 0;
    return formatRaw(n);
}

function currencyLabel() {
    var m = (typeof state !== 'undefined' && state.currencyDisplay) || 'rial';
    if (m === 'toman') return 'تومان';
    if (m === 'million') return 'میلیون ریال';
    return 'ریال';
}

function parseMoney(s) {
    var t = String(s).replace(/[^\d\-]/g, '');
    return Number(t) || 0;
}

/* ============================================================
   بخش ۳ — تبدیل تاریخ شمسی / میلادی
   ============================================================ */

function toJalali(gy, gm, gd) {
    var g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
    var jy = (gy <= 1600) ? 0 : 979;
    gy -= (gy <= 1600) ? 621 : 1600;
    var gy2 = (gm > 2) ? (gy + 1) : gy;
    var days = (365 * gy)
        + Math.floor((gy2 + 3) / 4)
        - Math.floor((gy2 + 99) / 100)
        + Math.floor((gy2 + 399) / 400)
        - 80 + gd + g_d_m[gm - 1];
    jy += 33 * Math.floor(days / 12053);
    days %= 12053;
    jy += 4 * Math.floor(days / 1461);
    days %= 1461;
    if (days > 365) {
        jy += Math.floor((days - 1) / 365);
        days = (days - 1) % 365;
    }
    var jm = (days < 186)
        ? 1 + Math.floor(days / 31)
        : 7 + Math.floor((days - 186) / 30);
    var jd = 1 + ((days < 186) ? (days % 31) : ((days - 186) % 30));
    return [jy, jm, jd];
}

function jalaliToGregorian(jy, jm, jd) {
    jy = parseInt(jy); jm = parseInt(jm); jd = parseInt(jd);
    var gy;
    if (jy > 979) { gy = 1600; jy -= 979; } else { gy = 621; }
    var days = (365 * jy)
        + (Math.floor(jy / 33) * 8)
        + Math.floor(((jy % 33) + 3) / 4)
        + 78 + jd
        + ((jm < 7) ? (jm - 1) * 31 : ((jm - 7) * 30) + 186);
    gy += 400 * Math.floor(days / 146097);
    days %= 146097;
    if (days > 36524) {
        gy += 100 * Math.floor(--days / 36524);
        days %= 36524;
        if (days >= 365) days++;
    }
    gy += 4 * Math.floor(days / 1461);
    days %= 1461;
    if (days > 365) {
        gy += Math.floor((days - 1) / 365);
        days = (days - 1) % 365;
    }
    var gd = days + 1;
    var leap = (gy % 4 === 0 && gy % 100 !== 0) || (gy % 400 === 0);
    var sal_a = [0, 31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    var gm;
    for (gm = 1; gm <= 12 && gd > sal_a[gm]; gm++) gd -= sal_a[gm];
    return [gy, gm, gd];
}

function isJalaliLeap(jy) {
    var r = jy % 33;
    return [1, 5, 9, 13, 17, 22, 26, 30].indexOf(r) !== -1;
}

function daysInJalaliMonth(jy, jm) {
    if (jm <= 6) return 31;
    if (jm <= 11) return 30;
    return isJalaliLeap(jy) ? 30 : 29;
}

function todayJalaliStr() {
    var d = new Date();
    var j = toJalali(d.getFullYear(), d.getMonth() + 1, d.getDate());
    return j[0] + '/' + pad2(j[1]) + '/' + pad2(j[2]);
}

function jalaliDiff(y1, m1, d1, y2, m2, d2) {
    var g1 = jalaliToGregorian(y1, m1, d1);
    var g2 = jalaliToGregorian(y2, m2, d2);
    var date1 = new Date(g1[0], g1[1] - 1, g1[2]);
    var date2 = new Date(g2[0], g2[1] - 1, g2[2]);
    return Math.round((date2 - date1) / (1000 * 60 * 60 * 24));
}

function addJalaliDays(dateStr, days) {
    if (!dateStr) return '';
    var p = normalizeDigits(dateStr).split('/').map(Number);
    if (p.length !== 3) return '';
    var g = jalaliToGregorian(p[0], p[1], p[2]);
    var dt = new Date(g[0], g[1] - 1, g[2]);
    dt.setDate(dt.getDate() + days);
    var j = toJalali(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
    return j[0] + '/' + pad2(j[1]) + '/' + pad2(j[2]);
}

function tsToJalaliDate(ts) {
    var d = new Date(ts);
    var j = toJalali(d.getFullYear(), d.getMonth() + 1, d.getDate());
    return j[0] + '/' + pad2(j[1]) + '/' + pad2(j[2]);
}

function tsToJalaliTime(ts) {
    var d = new Date(ts);
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}

function getJalaliMonthName(m) {
    return JALALI_MONTHS[m - 1] || '';
}

/* ============================================================
   ✅ بخش ۳.۵ — محاسبه سن به سال و ماه و روز (شمسی)
   ============================================================ */

/**
 * سن شمسی را به اجزای سال/ماه/روز محاسبه می‌کند.
 * @param {string} birthStr — تاریخ تولد شمسی (YYYY/MM/DD)
 * @param {string} [refStr] — تاریخ مرجع (پیش‌فرض: امروز)
 * @returns {{years:number, months:number, days:number}|null}
 */
function jalaliAgeParts(birthStr, refStr) {
    if (!birthStr) return null;
    var b = normalizeDigits(String(birthStr)).split('/').map(Number);
    if (b.length !== 3 || isNaN(b[0]) || isNaN(b[1]) || isNaN(b[2])) return null;

    var ref;
    if (refStr) {
        ref = normalizeDigits(String(refStr)).split('/').map(Number);
        if (ref.length !== 3 || isNaN(ref[0]) || isNaN(ref[1]) || isNaN(ref[2])) ref = null;
    }
    if (!ref) {
        var d = new Date();
        ref = toJalali(d.getFullYear(), d.getMonth() + 1, d.getDate());
    }

    var by = b[0], bm = b[1], bd = b[2];
    var ty = ref[0], tm = ref[1], td = ref[2];

    if (bm < 1 || bm > 12 || bd < 1) return null;
    if (bd > daysInJalaliMonth(by, bm)) return null;

    /* اگر تاریخ تولد در آینده باشد نامعتبر است */
    if (jalaliDiff(by, bm, bd, ty, tm, td) < 0) return null;

    var years = ty - by;
    var months = tm - bm;
    var days = td - bd;

    if (days < 0) {
        months--;
        var prevMonth = tm - 1;
        var prevYear = ty;
        if (prevMonth < 1) { prevMonth = 12; prevYear = ty - 1; }
        days += daysInJalaliMonth(prevYear, prevMonth);
    }
    if (months < 0) {
        years--;
        months += 12;
    }

    return { years: years, months: months, days: days };
}

/**
 * سن را به رشته فارسی تبدیل می‌کند: «۶ سال و ۵ ماه و ۱۰ روز»
 * مقادیر صفر حذف می‌شوند.
 */
function formatJalaliAge(birthStr, refStr) {
    var p = jalaliAgeParts(birthStr, refStr);
    if (!p) return '';
    var parts = [];
    if (p.years > 0)  parts.push(toFa(p.years)  + ' سال');
    if (p.months > 0) parts.push(toFa(p.months) + ' ماه');
    if (p.days > 0)   parts.push(toFa(p.days)   + ' روز');
    if (parts.length === 0) return '۰ روز';
    if (parts.length === 1) return parts[0];
    return parts.slice(0, -1).join(' و ') + ' و ' + parts[parts.length - 1];
}

/* ============================================================
   بخش ۴ — نمایش تاریخ در تاپ‌بار
   ============================================================ */

function updateDateDisplay() {
    var d = new Date();
    var j = toJalali(d.getFullYear(), d.getMonth() + 1, d.getDate());
    var el1 = document.getElementById('date-jalali');
    if (el1) {
        el1.textContent = WEEKDAYS_FA[d.getDay()] + ' '
            + toFa(j[2]) + ' ' + JALALI_MONTHS[j[1] - 1] + ' ' + toFa(j[0])
            + ' مصادف با '
            + d.getDate() + ' ' + GREG_MONTHS[d.getMonth()] + ' ' + d.getFullYear();
    }
    var el2 = document.getElementById('date-gregorian');
    if (el2) el2.textContent = '';
}

/* ============================================================
   بخش ۵ — برچسب‌های فارسی (نوع سند، دسته، لینک)
   ============================================================ */

function voucherTypeName(t) {
    if (VOUCHER_TYPE_NAMES[t]) return VOUCHER_TYPE_NAMES[t];
    return t || 'عمومی';
}

function categoryName(c) {
    if (c === 'facility')  return 'تسهیلات';
    if (c === 'scheduled') return 'زمان‌بندی شده';
    return c || '—';
}

function linkTypeName(t) {
    return LINK_TYPE_NAMES[t] || '';
}

/* ============================================================
   بخش ۹ — شبا (IBAN) ایران: کد بانک‌ها، اعتبارسنجی، تولید
   ✅ v2.8.4 — درخواست کاربر: «در ویجت ماندهٔ حساب‌های بانکی همهٔ
   کارت‌ها باید شبا باشند، نه اینکه بعضی‌ها شمارهٔ حساب باشند.»
   اگر شبای حساب ذخیره نشده باشد ولی «شمارهٔ حساب + نام بانک»
   موجود باشد، شبای استاندارد ایرانی ساخته می‌شود:
   ساختار ۲۶ نویسه‌ای: IR + ۲ رقم کنترل (MOD-97 / ISO-7064)
   + ۳ رقم کد بانک + ۱۹ رقم حساب (صفر از چپ تکمیل می‌شود).
   الگوریتم با شبای مستند IR820540102680020817909002 (پارسیان)
   رفت‌وبرگشت کامل راستی‌آزمایی شده است.
   ============================================================ */

/* کد سه‌رقمی بانک‌ها در شبا (منبع: ثبت رسمی شبکه بانکی) */
var IBAN_BANKS = [
    { code: '010', name: 'بانک مرکزی',            keys: ['مرکزی'] },
    { code: '011', name: 'بانک صنعت و معدن',        keys: ['صنعتومعدن'] },
    { code: '012', name: 'بانک ملت',                keys: ['ملت'] },
    { code: '013', name: 'بانک رفاه کارگران',       keys: ['رفاه'] },
    { code: '014', name: 'بانک مسکن',               keys: ['مسکن'] },
    { code: '015', name: 'بانک سپه',                keys: ['سپه'] },
    { code: '016', name: 'بانک کشاورزی',            keys: ['کشاورزی'] },
    { code: '017', name: 'بانک ملی ایران',          keys: ['ملی'] },
    { code: '018', name: 'بانک تجارت',              keys: ['تجارت'] },
    { code: '019', name: 'بانک صادرات ایران',       keys: ['صادرات'] },
    { code: '020', name: 'بانک توسعه صادرات',       keys: ['توسعهصادرات'] },
    { code: '021', name: 'پست بانک ایران',          keys: ['پست'] },
    { code: '022', name: 'بانک توسعه تعاون',        keys: ['توسعهتعاون'] },
    { code: '051', name: 'موسسه اعتباری توسعه',     keys: ['اعتباریتوسعه'] },
    { code: '053', name: 'بانک کارآفرین',           keys: ['کارآفرین'] },
    { code: '054', name: 'بانک پارسیان',            keys: ['پارسیان'] },
    { code: '055', name: 'بانک اقتصاد نوین',        keys: ['اقتصادنوین', 'نوین'] },
    { code: '056', name: 'بانک سامان',              keys: ['سامان'] },
    { code: '057', name: 'بانک پاسارگاد',           keys: ['پاسارگاد'] },
    { code: '058', name: 'بانک سرمایه',             keys: ['سرمایه'] },
    { code: '059', name: 'بانک سینا',               keys: ['سینا'] },
    { code: '060', name: 'بانک قرض‌الحسنه مهر ایران', keys: ['مهرایران', 'مهر'] },
    { code: '061', name: 'بانک شهر',                keys: ['شهر'] },
    { code: '062', name: 'بانک آینده',              keys: ['آینده'] },
    { code: '063', name: 'بانک انصار',              keys: ['انصار'] },
    { code: '064', name: 'بانک گردشگری',            keys: ['گردشگری'] },
    { code: '065', name: 'بانک حکمت ایرانیان',      keys: ['حکمت'] },
    { code: '066', name: 'بانک دی',                 keys: ['دی'] },
    { code: '069', name: 'بانک ایران زمین',         keys: ['ایرانزمین'] },
    { code: '070', name: 'بانک قرض‌الحسنه رسالت',   keys: ['رسالت'] }
];

/* نرمال‌سازی نام بانک برای تطبیق: حذف «بانک»، فاصله‌ها، ی/ک عربی، آ→ا */
function _ibanNormKey(s) {
    s = String(s || '').replace(/[يى]/g, 'ی').replace(/ك/g, 'ک')
        .replace(/[آأإ]/g, 'ا')
        .replace(/[\u200c\u200f\u200e\s\-–—_.,()/\\:;]+/g, '')
        .replace(/بانک/g, '');
    return s;
}

/* کد بانک را از نام/برچسب بانک پیدا می‌کند (مثل «ملی همسر» → 017).
   برچسب می‌تواند نام بانک + توصیف باشد؛ کلیدهای بلندتر اولویت دارند
   تا «توسعه صادرات» (020) با «صادرات» (019) اشتباه نشود. */
function ibanBankFromName(name) {
    var label = _ibanNormKey(name);
    if (!label) return null;
    var best = null, bestLen = 0;
    for (var i = 0; i < IBAN_BANKS.length; i++) {
        var bk = IBAN_BANKS[i];
        for (var k = 0; k < bk.keys.length; k++) {
            var key = bk.keys[k].replace(/[آأإ]/g, 'ا');
            var hit = false;
            if (key.length >= 3) {
                hit = label.indexOf(key) !== -1;
            } else {
                /* کلیدهای خیلی کوتاه (مثل «دی») فقط با تطبیق دقیق/پیشوندی */
                hit = label === key || (label.indexOf(key) === 0 && label.length <= key.length + 3);
            }
            if (hit && key.length > bestLen) { bestLen = key.length; best = bk; }
        }
    }
    return best;
}

function ibanBankByCode(code) {
    code = String(code || '').replace(/\D/g, '');
    for (var i = 0; i < IBAN_BANKS.length; i++) {
        if (IBAN_BANKS[i].code === code) return IBAN_BANKS[i];
    }
    return null;
}

function ibanDigitsOf(s) {
    return String(s === undefined || s === null ? '' : s).replace(/\D/g, '');
}

/* MOD-97 (ISO 7064) روی رشتهٔ فقط-رقمی */
function ibanMod97(numStr) {
    var rem = 0;
    for (var i = 0; i < numStr.length; i++) {
        rem = (rem * 10 + Number(numStr.charAt(i))) % 97;
    }
    return rem;
}

/* اعتبارسنجی شبای ۲۶ نویسه‌ای ایران */
function ibanValidate(iban) {
    var raw = String(iban || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    var m = raw.match(/^IR(\d{24})$/);
    if (!m) return { ok: false, reason: 'فرمت', digits: '' };
    var d = m[1];
    var bban = d.slice(2);              /* کد بانک(3) + حساب(19) */
    var check = d.slice(0, 2);
    var bank = ibanBankByCode(bban.slice(0, 3));
    return {
        ok: ibanMod97(bban + '1827' + check) === 1,
        reason: '',
        digits: d,
        bankCode: bban.slice(0, 3),
        bankName: bank ? bank.name : '',
        account: bban.slice(3).replace(/^0+(?=\d)/, '')
    };
}

/* ساخت شبا از کد بانک + شمارهٔ حساب (صفرپوش تا ۱۹ رقم) */
function ibanGenerate(bankCode, accountNo) {
    var code = String(bankCode || '').replace(/\D/g, '');
    var acct = String(accountNo || '').replace(/\D/g, '');
    if (!/^\d{3}$/.test(code) || !acct) return null;
    var bban;
    if (acct.length === 22 && acct.slice(0, 3) === code) {
        bban = acct;                     /* خودش BBAN کامل است */
    } else if (acct.length <= 19) {
        while (acct.length < 19) acct = '0' + acct;
        bban = code + acct;
    } else {
        return null;                     /* بلندتر از حد — حدس نمی‌زنیم */
    }
    var check = 98 - ibanMod97(bban + '182700');
    var checkStr = check < 10 ? '0' + check : String(check);
    return 'IR' + checkStr + bban;
}

/* نمایش خوانا: IR 8201 7000 … */
function ibanFormat(iban) {
    var d = ibanDigitsOf(String(iban || '').replace(/IR|ir/g, ''));
    if (!d) return '';
    var body = d.length === 24 ? d.slice(0, 2) + ' ' + d.slice(2).replace(/(.{4})/g, '$1 ').trim() : d;
    return 'IR ' + body;
}

/* آیا رقم‌ها شبیه شماره کارت ۱۶ رقمی ایرانی است؟ (4/5/6 شروع) */
function _ibanLooksLikeCard(digits) {
    return digits.length === 16 && /^[456]/.test(digits);
}

/* ✅ حل‌کنندهٔ اصلی: شبا را برای یک حساب بانکی برمی‌گرداند.
   ۱) شبای ذخیره‌شده (۲۴ رقم، با یا بدون IR) → همان
   ۲) نداشته ولی «شمارهٔ حساب + نام بانک شناخته‌شده» → تولید استاندارد
   خروجی: { iban, source: 'stored'|'generated', valid, bankCode, bankName, account } */
function resolveAccountIban(b) {
    if (!b || typeof b !== 'object') return null;
    var ibanD = ibanDigitsOf(b.iban);

    /* ۱) شبای کامل ۲۴ رقمی ذخیره شده */
    if (ibanD.length === 24) {
        var v = ibanValidate('IR' + ibanD);
        return { iban: 'IR' + ibanD, source: 'stored', valid: v.ok,
                 bankCode: v.bankCode, bankName: v.bankName, account: v.account };
    }
    /* ۲) BBAN ۲۲ رقمی بدون رقم کنترل (شبای ناقص) */
    if (ibanD.length === 22) {
        var genB = ibanGenerate(ibanD.slice(0, 3), ibanD);
        if (genB) {
            var bk = ibanBankByCode(ibanD.slice(0, 3));
            return { iban: genB, source: 'stored', valid: true,
                     bankCode: ibanD.slice(0, 3), bankName: bk ? bk.name : '',
                     account: ibanD.slice(3).replace(/^0+(?=\d)/, '') };
        }
    }
    /* ۳) تولید از شمارهٔ حساب (فیلد حساب؛ یا رقم‌های حساب‌مانند فیلد شبا)
       ⚠️ فقط حساب‌های واقعی (≥۶ رقم) منشأ تولید می‌شوند؛ رقم‌های کوتاه
       (مثل قطعهٔ «48003» که در پیامک می‌آید) حساب واقعی نیستند و تولید
       شبای غلط از آن‌ها خطرناک است. */
    var acct = ibanDigitsOf(b.account);
    if (!acct && ibanD.length >= 6 && ibanD.length <= 19 && !_ibanLooksLikeCard(ibanD)) {
        acct = ibanD;   /* شمارهٔ حساب اشتباهی در فیلد شبا تایپ شده */
    }
    if (acct && acct.length >= 6 && acct.length <= 19 && !_ibanLooksLikeCard(acct)) {
        var bank = ibanBankFromName(b.bank);
        if (bank) {
            var gen = ibanGenerate(bank.code, acct);
            if (gen) return { iban: gen, source: 'generated', valid: true,
                              bankCode: bank.code, bankName: bank.name, account: acct };
        }
    }
    return null;
}

/* ============================================================
   صادرسازی روی window
   ============================================================ */
window.toFa              = toFa;
window.toFaSimple        = toFaSimple;
window.normalizeDigits   = normalizeDigits;
window.normFa            = normFa;
window.normFaStrict      = normFaStrict;
window.faMatch           = faMatch;
window.pad2              = pad2;
window.uid               = uid;
window.copyPlainText     = copyPlainText;
window.esc               = esc;
window.formatRaw         = formatRaw;
window.formatMoney       = formatMoney;
window.formatRial        = formatRial;
window.currencyLabel     = currencyLabel;
window.parseMoney        = parseMoney;
window.toJalali          = toJalali;
window.jalaliToGregorian = jalaliToGregorian;
window.isJalaliLeap      = isJalaliLeap;
window.daysInJalaliMonth = daysInJalaliMonth;
window.todayJalaliStr    = todayJalaliStr;
window.jalaliDiff        = jalaliDiff;
window.addJalaliDays     = addJalaliDays;
window.tsToJalaliDate    = tsToJalaliDate;
window.tsToJalaliTime    = tsToJalaliTime;
window.getJalaliMonthName = getJalaliMonthName;
window.jalaliAgeParts    = jalaliAgeParts;   /* ✅ جدید */
window.formatJalaliAge   = formatJalaliAge;  /* ✅ جدید */
window.updateDateDisplay = updateDateDisplay;
window.voucherTypeName   = voucherTypeName;
window.categoryName      = categoryName;
window.linkTypeName      = linkTypeName;

/* ✅ v2.8.4 — جعبه‌ابزار شبا (IBAN) ایران */
window.IBAN_BANKS        = IBAN_BANKS;
window.ibanBankFromName  = ibanBankFromName;
window.ibanBankByCode    = ibanBankByCode;
window.ibanDigitsOf      = ibanDigitsOf;
window.ibanMod97         = ibanMod97;
window.ibanValidate      = ibanValidate;
window.ibanGenerate      = ibanGenerate;
window.ibanFormat        = ibanFormat;
window.resolveAccountIban = resolveAccountIban;

console.log('✅ [core/utils.js] loaded — jalaliAgeParts + formatJalaliAge + IBAN (v2.8.4)');
