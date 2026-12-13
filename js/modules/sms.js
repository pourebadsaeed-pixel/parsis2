/* ============================================================
   پارسیس — پیامک بانکی (نسخه ۱۸.۵)
   مسیر: js/modules/sms.js

   تغییرات v18.5:
     ✅ FIX: رفرش خودکار ویجت‌های داشبورد (بانک و صندوق) بعد از صدور سند
     ✅ FIX: رفع مشکل پر نشدن سطح ۴ بانک در سند تکی
     ✅ FIX: هدایت خودکار به تب "ثبت نشده" هنگام خواندن کلیپ‌بورد
     ✅ FIX: پشتیبانی از DOM تکراری و جلوگیری از اجرای همزمان (Multi-Click)
   ============================================================ */
'use strict';

/* ✅ v2.8.3 — کلمات عمومی نام بانک‌ها: وقتی نامِ حساب کاربر چندکلمه‌ای است
   (مثل «ایران زمین»)، این کلمات به‌تنهایی نباید حسابی را انتخاب کنند —
   چون مثلاً «ایران» در «بانک ملی ایران» هم هست و قبلاً حساب غلط می‌آمد */
var SMS_GENERIC_BANK_WORDS_LIST = 'ملی|پاسارگاد|صادرات|تجارت|ملت|سپه|کشاورزی|مسکن|پارسیان|سامان|رفاه|اقتصاد|نوین|آینده|شهر|سینا|گردشگری|صنعت|معدن|توسعه|قوامین|حکمت|ایران|زمین|مهر|خاورمیانه|کارآفرین|پست|رسالت|بلو|سرمایه|بانک|شعبه|حساب|کارت|شبا|انواع|صندوق'.split('|');

function matchBankAccountByBankName(text) {
    /* ✅ v2.8.3 — تطبیق نام بانک فقط «آخرین راه‌حل» است (تطبیق شمارهٔ حساب
       اولویت دارد) و کلمات عمومی برند بانک دیگر به‌تنهایی حسابی را
       انتخاب نمی‌کنند (رفع باگ «بانک ملی ایران» → حساب «ایران زمین») */
    if (!text) return null;
    var t = String(text).replace(/[يى]/g, 'ی').replace(/[ك]/g, 'ک');
    var ba = DB.load('bankAccounts', []);
    var best = null, bestScore = 0;
    for (var i = 0; i < ba.length; i++) {
        var b = ba[i];
        var bankName = String(b.bank || '').trim().replace(/[يى]/g, 'ی').replace(/[ك]/g, 'ک');
        if (bankName.length < 3) continue;
        /* ۱) نام کامل حساب به‌صورت یک عبارت در متن پیامک → تطبیق قوی */
        if (t.indexOf(bankName) !== -1) {
            var score = bankName.length * 2;
            if (score > bestScore) { bestScore = score; best = b; }
            continue;
        }
        /* ۲) کلمه‌به‌کلمه — فقط کلمات خاصِ این حساب (نه برندهای عمومی بانک) */
        var parts = bankName.split(/[\s\-–—]+/).filter(function (w) {
            return w.length >= 4 && SMS_GENERIC_BANK_WORDS_LIST.indexOf(w) === -1;
        });
        for (var p = 0; p < parts.length; p++) {
            if (t.indexOf(parts[p]) !== -1) {
                var sc = parts[p].length;
                if (sc > bestScore) { bestScore = sc; best = b; }
            }
        }
    }
    return bestScore >= 4 ? best : null;
}

function findMatchingBankAccount(text) {
    if (!text) return null;
    var rawText = String(text);
    /* ✅ v2.8.3 — اول تطبیق عددی شمارهٔ حساب/کارت/شبا (هوشمند)،
       بعد نام بانک (فال‌بک) — درخواست کاربر: «بر اساس شماره حسابی
       که در پیامک وجود دارد شناسایی کن» */
    var t = normalizeDigits(rawText).replace(/\D/g, '');
    if (t.length >= 6) {
        var ba = DB.load('bankAccounts', []);
        var best = null, bestScore = 0;
        for (var j = 0; j < ba.length; j++) {
            var bj = ba[j];
            /* ✅ v2.8.4 — شبای حل‌شده (ذخیره‌شده یا ساخته‌شده از شمارهٔ حساب)
               هم کاندیدای تطبیق است تا پیامکی که شبای کامل دارد مطابقت شود */
            var _ibanDigits284 = '';
            if (typeof resolveAccountIban === 'function') {
                var _res284 = resolveAccountIban(bj);
                if (_res284 && _res284.iban) _ibanDigits284 = String(_res284.iban).replace(/\D/g, '');
            }
            var cands = [
                { v: (bj.account || '').replace(/\D/g, ''), w: 3 },
                { v: (bj.card || '').replace(/\D/g, ''), w: 2 },
                { v: (bj.iban || '').replace(/\D/g, ''), w: 2 },
                { v: _ibanDigits284, w: 2 }
            ];
            for (var k = 0; k < cands.length; k++) {
                var n = cands[k].v;
                if (n.length < 5) continue;
                var maxLen = Math.min(n.length, 16);
                for (var len = maxLen; len >= 5; len--) {
                    var sub = n.slice(-len);
                    if (t.indexOf(sub) !== -1) {
                        var score = len * cands[k].w;
                        if (score > bestScore) { bestScore = score; best = bj; }
                        break;
                    }
                }
            }
        }
        if (best) return best;
    }
    return matchBankAccountByBankName(rawText);
}

function parseBankSms(text) {
    var result = {
        amount: 0, direction: '', balance: 0,
        accountCandidates: [], matchedAccount: null, bankName: '', raw: text
    };
    if (!text) return result;
    var t = normalizeDigits(text);

    var knownBanks = ['ملی','پاسارگاد','صادرات','تجارت','ملت','سپه','کشاورزی','مسکن','پارسیان','سامان','رفاه','اقتصاد نوین','آینده','شهر','دی','سینا','گردشگری','صنعت و معدن','توسعه صادرات','قوامین','حکمت','ایران زمین','مهر ایران','خاورمیانه','کارآفرین','پست بانک','رسالت','بلو','سرمایه'];
    for (var b = 0; b < knownBanks.length; b++) {
        if (t.indexOf(knownBanks[b]) !== -1) { result.bankName = 'بانک ' + knownBanks[b]; break; }
    }

    var bm = t.match(/مانده\s*(?:حساب)?\s*[:ـ]?\s*([\d,]+)/);
    if (bm) result.balance = Number(bm[1].replace(/,/g, '')) || 0;
    if (!result.balance) {
        var mo = t.match(/موجودی\s*(?:قابل\s*استفاده)?\s*[:ـ]?\s*([\d,]+)/);
        if (mo) result.balance = Number(mo[1].replace(/,/g, '')) || 0;
    }

    var bigNums = [];
    var numRe = /\d{1,3}(?:,\d{3})+|\d{4,}/g, nm;
    while ((nm = numRe.exec(t)) !== null) {
        var val = Number(nm[0].replace(/,/g, ''));
        if (val < 1000) continue;
        var idx = nm.index;
        var cb = idx > 0 ? t.charAt(idx - 1) : '';
        var ca = idx + nm[0].length < t.length ? t.charAt(idx + nm[0].length) : '';
        var neg = /[-−\u2212]/.test(cb) || /[-−\u2212]/.test(ca);
        var pos = cb === '+' || ca === '+';
        var existing = bigNums.find(function (x) { return x.value === val; });
        if (existing) {
            if (pos && !existing.pos) { existing.pos = true; existing.idx = idx; }
            if (neg && !existing.neg) { existing.neg = true; existing.idx = idx; }
            continue;
        }
        bigNums.push({ value: val, neg: neg, pos: pos, idx: idx });
    }

    var chosen = null, bestScore = -1;
    var keywords = ['مبلغ','برداشت','واریز','خرید','پرداخت','انتقال','مانده‌گیری','برداشت وجه','کسر'];
    for (var k = 0; k < bigNums.length; k++) {
        var bn = bigNums[k];
        var ctx = t.substring(Math.max(0, bn.idx - 30), Math.min(t.length, bn.idx + 30));
        var score = 0;
        for (var ki = 0; ki < keywords.length; ki++) if (ctx.indexOf(keywords[ki]) !== -1) score += 10;
        if (bn.neg) score += 5;
        if (bn.pos) score += 5;
        score += Math.min(bn.value.toString().length, 10) * 0.5;
        if (result.balance && bn.value === result.balance) score -= 3;
        if (score > bestScore) { bestScore = score; chosen = bn; }
    }
    if (chosen) {
        result.amount = chosen.value;
        if (chosen.neg) result.direction = 'out';
        else if (chosen.pos) result.direction = 'in';
    }

    var candidates = [], seen = {};
    function addC(s) {
        s = String(s).replace(/[*\s\-\.]/g, '');
        if (s.length < 3 || seen[s]) return;
        seen[s] = true;
        candidates.push({ value: s });
    }
    var labelRe = /(?:حساب|کارت|شبا|شماره\s*حساب|شماره\s*کارت|IR)\s*[:ـ]?\s*([\d*.\-]{3,30})/gi, lm;
    while ((lm = labelRe.exec(t)) !== null) addC(lm[1]);
    var pasRe = /(\d{3})[.\-](\d{3})[.\-](\d{5,})(?:[.\-](\d{1,3}))?/g, pm;
    while ((pm = pasRe.exec(t)) !== null) { addC(pm[3]); addC(pm[1] + pm[2] + pm[3] + (pm[4] || '')); }
    var allD = t.match(/\d{5,25}/g) || [];
    for (var ad = 0; ad < allD.length; ad++) {
        if (Number(allD[ad]) === result.balance || Number(allD[ad]) === result.amount) continue;
        addC(allD[ad]);
    }
    result.accountCandidates = candidates;

    /* ✅ v2.8.3 — تطبیق هوشمند بر اساس شمارهٔ حسابِ موجود در پیامک
       (درخواست کاربر): اول تطبیق عددی حساب/کارت/شبا؛ نام بانک فقط
       فال‌بک است. قبلاً نام بانک اول بود و «بانک ملی ایران» به‌اشتباه
       حساب «ایران زمین» را انتخاب می‌کرد (کلمهٔ «ایران»!). */
    var ba = DB.load('bankAccounts', []);
    var bestAcc = null, bestMS = 0;
    for (var bi = 0; bi < ba.length; bi++) {
        var bak = ba[bi];
        var fields = [
            { v: (bak.account || '').replace(/\D/g, ''), w: 10, name: 'حساب' },
            { v: (bak.card || '').replace(/\D/g, ''), w: 7, name: 'کارت' },
            { v: (bak.iban || '').replace(/\D/g, ''), w: 5, name: 'شبا' }
        ];
        for (var fi = 0; fi < fields.length; fi++) {
            var fv = fields[fi].v, w = fields[fi].w;
            if (fv.length < 4) continue;
            for (var ci2 = 0; ci2 < candidates.length; ci2++) {
                var cand = candidates[ci2].value;
                if (cand.length < 4) continue;
                var sc = 0;
                if (fv === cand) sc = 100 * w;
                else if (fv.indexOf(cand) !== -1) sc = (50 + cand.length * 3) * w;
                else if (cand.indexOf(fv) !== -1) sc = (50 + fv.length * 3) * w;
                else {
                    var ml = Math.min(fv.length, cand.length, 10);
                    for (var sl = ml; sl >= 4; sl--) {
                        if (fv.slice(-sl) === cand.slice(-sl)) { sc = (20 + sl * 8) * w; break; }
                    }
                }
                if (sc > bestMS) { bestMS = sc; bestAcc = { account: bak, matchedField: fields[fi].name }; }
            }
        }
    }
    if (bestAcc && bestMS >= 200) {
        result.matchedAccount = bestAcc.account;
        result.matchedField = bestAcc.matchedField;
        return result;
    }

    /* فال‌بک: تطبیق نام بانک (فقط با کلمات خاص، نه برند عمومی) */
    var byName = matchBankAccountByBankName(text);
    if (byName) {
        result.matchedAccount = byName;
        result.matchedField = 'نام بانک';
    }
    return result;
}

function getSmsInbox() { var l = DB.load('smsInbox', []); return Array.isArray(l) ? l : []; }
function saveSmsInbox(list) { DB.save('smsInbox', list); }
function getUnreadSmsCount() {
    var l = getSmsInbox(), c = 0;
    l.forEach(function (s) { if (s.status === 'new') c++; });
    return c;
}

function updateSmsBadge() {
    var total = getPendingSmsCount();
    var b = document.querySelectorAll('#sms-nav-badge');
    b.forEach(function(el) {
        if (total > 0) { el.textContent = toFa(total); el.classList.remove('hidden'); }
        else { el.classList.add('hidden'); }
    });
}

function addSmsToInbox(rawText, source) {
    var text = String(rawText || '').trim();
    if (!text) return { ok: false, reason: 'empty' };
    var list = getSmsInbox();
    if (list.some(function (s) { return s.rawText === text; })) return { ok: false, reason: 'duplicate' };
    var parsed = parseBankSms(text);
    if (!isBankSms(text)) return { ok: false, reason: 'not-bank' };
    var item = {
        id: uid(), rawText: text, source: source || 'manual', receivedAt: Date.now(),
        parsed: {
            amount: parsed.amount, direction: parsed.direction, balance: parsed.balance, bankName: parsed.bankName,
            matchedAccountId: parsed.matchedAccount ? parsed.matchedAccount.id : '',
            matchedAccountTitle: parsed.matchedAccount ? ((parsed.matchedAccount.bank || '') + ' - ' + (parsed.matchedAccount.account || '')) : '',
            matchedField: parsed.matchedField || '', accountCandidates: parsed.accountCandidates
        },
        status: 'new', voucherId: ''
    };
    list.unshift(item);
    saveSmsInbox(list);
    return { ok: true, item: item };
}

var SMS_PATTERNS_KEY = 'smsPatterns';
var SMS_PENDING_KEY = 'smsPending';
var SMS_PENDING_MAX = 200;
var SMS_PATTERN_THRESHOLD = 0.65;

function loadSmsPatterns() { var l = DB.load(SMS_PATTERNS_KEY, []); return Array.isArray(l) ? l : []; }
function saveSmsPatterns(list) { DB.save(SMS_PATTERNS_KEY, list); }
function getPendingSms() { var l = DB.load(SMS_PENDING_KEY, []); return Array.isArray(l) ? l : []; }
function savePendingSms(list) { DB.save(SMS_PENDING_KEY, list.slice(-SMS_PENDING_MAX)); }
function getPendingSmsCount() { return getPendingSms().length; }

function runSmsMigrations() {
    try {
        var patterns = loadSmsPatterns();
        var changed = false;
        patterns.forEach(function (p) {
            if (typeof p.voucherDesc === 'undefined') { p.voucherDesc = p.label || ''; changed = true; }
            if (typeof p.bankLineDesc === 'undefined') { p.bankLineDesc = p.lineDesc || p.label || ''; changed = true; }
            if (typeof p.counterLineDesc === 'undefined') { p.counterLineDesc = p.lineDesc || p.label || ''; changed = true; }
            if (typeof p.lineDesc !== 'undefined') { delete p.lineDesc; changed = true; }
            if (typeof p.blocked === 'undefined') { p.blocked = false; changed = true; }
            if (typeof p.keywords === 'undefined') { p.keywords = extractKeywords(p.raw || ''); changed = true; }
            if (typeof p.counterAccount === 'undefined') { p.counterAccount = ''; changed = true; }
            if (typeof p.counterDetails === 'undefined') { p.counterDetails = {}; changed = true; }
        });
        if (changed) saveSmsPatterns(patterns);
    } catch (e) { console.warn('[sms migrations]', e); }

    /* پیامک‌های جدیدِ صندوق ورودی دادهٔ کاربر هستند؛ در شروع برنامه
       نباید به‌صورت خودکار ignored شوند یا حذف شوند. پاک‌سازی قبلی باعث
       ناپدیدشدن پیامک‌های تازه پس از راه‌اندازی مجدد می‌شد. */
}

function parseSignNumber(str) {
    var s = String(str).replace(/\s+/g, '').trim();
    var sign = '';
    if (s.charAt(0) === '+') { sign = '+'; s = s.slice(1); }
    else if (s.charAt(0) === '-') { sign = '-'; s = s.slice(1); }
    if (!sign && s.charAt(s.length - 1) === '+') { sign = '+'; s = s.slice(0, -1); }
    else if (!sign && s.charAt(s.length - 1) === '-') { sign = '-'; s = s.slice(0, -1); }
    var num = Number(s.replace(/,/g, ''));
    return { amount: (isFinite(num) && num > 0) ? num : 0, sign: sign };
}

function extractAmountWithSign(text) {
    var t = normalizeDigits(String(text || '')).replace(/[−–—]/g, '-').replace(/[＋]/g, '+');
    var labeled = t.match(/(?:انتقالي|انتقالی|مبلغ|برداشت|واریز|خرید|پرداخت|افزایش|کسر|موجودي|موجودی|حقوق|قسط)\s*[:ـ]?\s*([+\-]?\s*[\d][\d,]*(?:\s*[+\-])?)/);
    if (labeled) { var res = parseSignNumber(labeled[1]); if (res.amount > 0) return res; }
    var m1 = t.match(/([+\-])\s*([\d]{1,3}(?:,[\d]{3})+)/);
    if (m1) return { amount: Number(m1[2].replace(/,/g, '')), sign: m1[1] };
    var m2 = t.match(/([\d]{1,3}(?:,[\d]{3})+)\s*([+\-])/);
    if (m2) return { amount: Number(m2[1].replace(/,/g, '')), sign: m2[2] };
    var m3 = t.match(/([\d]{1,3}(?:,[\d]{3})+)/);
    if (m3) return { amount: Number(m3[1].replace(/,/g, '')), sign: '' };
    return { amount: 0, sign: '' };
}

function detectSmsDirection(text) {
    var t = normalizeDigits(String(text || '')).replace(/[−–—]/g, '-');
    var amtRes = extractAmountWithSign(t);
    if (amtRes.sign === '+') return 'in';
    if (amtRes.sign === '-') return 'out';
    if (/واریز\s*به/.test(t)) return 'in';
    if (/برداشت\s*از/.test(t)) return 'out';
    if (/پرداخت\s*از/.test(t)) return 'out';
    if (/انتقال\s*به\s*حساب/.test(t)) return 'in';
    if (/انتقال\s*از\s*حساب/.test(t)) return 'out';
    if (/انتقال\s*به/.test(t)) return 'in';
    if (/انتقال\s*از/.test(t)) return 'out';
    if (/افزایش\s*موجودی/.test(t)) return 'in';
    if (/کسر\s*از/.test(t)) return 'out';
    if (/دریافت\s*از/.test(t)) return 'in';
    if (/بستانکار/.test(t) && !/بدهکار/.test(t)) return 'in';
    if (/بدهکار/.test(t) && !/بستانکار/.test(t)) return 'out';
    if (/واریز|افزایش|دریافت|حقوق|سود\s*بانکی/.test(t)) return 'in';
    if (/برداشت|خرید|کسر|قسط|پرداخت/.test(t)) return 'out';
    return '';
}

function smsNormalizeForPattern(text) {
    var s = normalizeDigits(String(text || ''));
    s = s.replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\u061C\uFEFF\u00AD]/g, '');
    s = s.replace(/[\u00A0\u2028\u2029\u1680\u2000-\u200A\u202F\u205F\u3000]/g, ' ');
    s = s.replace(/[،,]/g, ' ');
    s = s.replace(/\s+/g, ' ').trim();
    return s;
}

function buildSmsPattern(raw) {
    var normalized = smsNormalizeForPattern(raw);
    var parts = normalized.split(' ').filter(Boolean);
    var tokens = [], mapping = {}, n = 0;
    for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        var signBefore = p.match(/^([+\-−])(\d.*)$/);
        var signAfter  = p.match(/^(\d.*?)([+\-−])$/);
        if (signBefore) {
            n++; var s = signBefore[1] === '−' ? '-' : signBefore[1];
            var slot = '#' + n;
            tokens.push(s + slot); mapping[slot] = p;
        } else if (signAfter) {
            n++; var s2 = signAfter[2] === '−' ? '-' : signAfter[2];
            var slot2 = '#' + n;
            tokens.push(slot2 + s2); mapping[slot2] = p;
        } else if (/\d/.test(p)) {
            n++; var slot3 = '#' + n;
            tokens.push(slot3); mapping[slot3] = p;
        } else {
            tokens.push(p);
        }
    }
    return { raw: normalized, tokens: tokens, mapping: mapping, key: tokens.join(' ') };
}

function isWild(t) { return typeof t === 'string' && t.indexOf('#') !== -1; }

function tokensShapeCollapsed(tokens) {
    var out = [], prevWild = false;
    for (var i = 0; i < tokens.length; i++) {
        if (isWild(tokens[i])) {
            if (!prevWild) { out.push('#'); prevWild = true; }
        } else { out.push(tokens[i]); prevWild = false; }
    }
    return out;
}

function extractCardKey(raw) {
    var t = smsNormalizeForPattern(raw);
    var mAcc = t.match(/(?:حساب|کارت|سپرده|شماره\s*حساب|شماره\s*کارت)\s*(?:شماره)?\s*[:ـ]?\s*([\d*.\-_٫ـ]{4,})/i);
    if (mAcc) {
        var digits = mAcc[1].replace(/[^\d]/g, '');
        if (digits.length >= 4) return 'ACC:' + digits;
    }
    var mIban = t.match(/IR\s*([\d*]{22,26})/i);
    if (mIban) {
        var ib = mIban[1].replace(/[^\d]/g, '');
        if (ib.length >= 4) return 'IBAN:' + ib;
    }
    var groups = t.match(/\d[\d.\-_٫ـ]{6,}/g);
    if (groups && groups.length) {
        var best = '', bestLen = 0;
        for (var i = 0; i < groups.length; i++) {
            var d = groups[i].replace(/[^\d]/g, '');
            if (d.length > bestLen) { bestLen = d.length; best = d; }
        }
        if (bestLen >= 6) return 'CARD:' + (best.length > 10 ? best.slice(-10) : best);
    }
    return '';
}

function normalizeAccountKey(k) {
    if (!k) return '';
    return String(k).replace(/^(ACC|CARD|IBAN|NUM):/, '');
}

function extractKeywords(raw) {
    var cleaned = smsNormalizeForPattern(raw)
        .replace(/\d+/g, ' ')
        .replace(/[^\u0600-\u06FF\s]/g, ' ')
        .replace(/\s+/g, ' ').trim();
    if (!cleaned) return [];
    var words = cleaned.split(' ').filter(function(w) { return w.length >= 2; });
    var unique = [];
    for (var i = 0; i < words.length; i++) {
        if (unique.indexOf(words[i]) === -1) unique.push(words[i]);
    }
    return unique;
}

function countNumberGroups(tokens) {
    var count = 0, inGroup = false;
    for (var i = 0; i < tokens.length; i++) {
        if (isWild(tokens[i])) { if (!inGroup) { count++; inGroup = true; } }
        else { inGroup = false; }
    }
    return count;
}

function compareAccountKeys(norm1, norm2) {
    if (!norm1 || !norm2) return { match: false, score: 0, reason: 'empty' };
    if (norm1 === norm2) return { match: true, score: 1.0, reason: 'exact' };

    var shorter = norm1.length <= norm2.length ? norm1 : norm2;
    var longer  = norm1.length <= norm2.length ? norm2 : norm1;

    if (shorter.length >= 5 && longer.slice(-shorter.length) === shorter) {
        return { match: true, score: 1.0, reason: 'suffix' };
    }
    if (shorter.length === 4 && longer.slice(-4) === shorter) {
        return { match: true, score: 0.85, reason: 'last4' };
    }
    return { match: false, score: 0, reason: 'mismatch' };
}

function signatureMatch(sig1, sig2) {
    var norm1 = normalizeAccountKey(sig1.card);
    var norm2 = normalizeAccountKey(sig2.card);
    var cardScore, cardReason = '';

    if (norm1 && norm2) {
        var cmp = compareAccountKeys(norm1, norm2);
        if (!cmp.match) return { match: false, score: 0, reason: 'account-' + cmp.reason };
        cardScore = cmp.score;
        cardReason = 'account-' + cmp.reason;
    } else if (!norm1 && !norm2) {
        cardScore = 0.5;
        cardReason = 'no-accounts';
    } else {
        cardScore = 0.3;
        cardReason = 'one-account-missing';
    }

    if (sig1.keywords.length === 0 && sig2.keywords.length === 0) {
        return { match: cardScore >= 1.0, score: cardScore, reason: cardReason + '|no-keywords' };
    }

    var common = 0;
    for (var i = 0; i < sig1.keywords.length; i++) {
        if (sig2.keywords.indexOf(sig1.keywords[i]) !== -1) common++;
    }
    var union = sig1.keywords.length + sig2.keywords.length - common;
    var jaccard = union > 0 ? common / union : 0;
    var numDiff = Math.abs((sig1.numberGroups || 0) - (sig2.numberGroups || 0));
    var numScore = numDiff <= 1 ? 1.0 : (numDiff === 2 ? 0.5 : 0.0);
    var totalScore = cardScore * 0.5 + jaccard * 0.4 + numScore * 0.1;

    var isMatch = false;
    if (cardScore >= 1.0) isMatch = true;
    else if (cardScore >= 0.5) isMatch = jaccard >= 0.7;
    else isMatch = jaccard >= 0.9;

    return { match: isMatch, score: totalScore, reason: cardReason + '|kw=' + jaccard.toFixed(2) + '|ng=' + numScore };
}

function findMatchingSmsPattern(raw) {
    var active = loadSmsPatterns().filter(function (p) { return !p.blocked; });
    if (active.length === 0) return null;

    var built = buildSmsPattern(raw);
    var liveCard = extractCardKey(raw);
    var liveKeywords = extractKeywords(raw);
    var liveNumGroups = countNumberGroups(built.tokens);
    var liveDir = detectSmsDirection(raw);
    var liveSig = { card: liveCard, keywords: liveKeywords, numberGroups: liveNumGroups };

    var best = null, bestScore = 0, bestReason = '';

    for (var i = 0; i < active.length; i++) {
        var p = active[i];
        var patDir = p.direction || '';
        if (patDir && liveDir && patDir !== liveDir) continue;

        var patSig = {
            card: p.cardKey || extractCardKey(p.raw || ''),
            keywords: (p.keywords && p.keywords.length > 0) ? p.keywords : extractKeywords(p.raw || ''),
            numberGroups: countNumberGroups(p.tokens || [])
        };
        var res = signatureMatch(liveSig, patSig);
        if (res.match && res.score > bestScore) {
            bestScore = res.score; best = p; bestReason = res.reason;
        }
    }

    return best ? { pattern: best, score: bestScore, built: built, reason: bestReason } : null;
}

/* ============================================================
   ✅ v2.8.1/v2.8.3 — تطبیق سخت‌گیرانهٔ شمارهٔ حساب/کارت/شبا
   (کمکیِ isBankSms — فقط بعد از عبور از دو شرط «مانده» و
   «سیگنال تراکنش» به عنوان تأیید نهایی صدا زده می‌شود)
   ============================================================ */
function _digitsRunPresent(t, probe) {
    /* آیا probe به‌صورت یک رشتهٔ رقمِ کامل با مرزِ غیررقمی داخل t هست؟ */
    if (!probe) return false;
    var digitRe = /[\d]/;
    var idx = t.indexOf(probe);
    while (idx !== -1) {
        var before = idx > 0 ? t.charAt(idx - 1) : '';
        var after = (idx + probe.length) < t.length ? t.charAt(idx + probe.length) : '';
        if (!digitRe.test(before) && !digitRe.test(after)) return true;
        idx = t.indexOf(probe, idx + 1);
    }
    return false;
}

function bankAccountDigitsPresent(text) {
    /* فقط وقتی شمارهٔ حساب/کارت/شبای ذخیره‌شدهٔ خود کاربر به‌صورت
       یک عدد کامل (با مرز عددی) در متن بیاید → سیگنال بانکی */
    var t = normalizeDigits(String(text || ''));
    if (!t) return false;
    /* ارقامی که با فاصله/خط‌تیره/نقطه جدا شده‌اند به هم می‌چسبند
       (مثل 6037-9911-1222-3334)؛ تاریخ‌ها با «/» دست‌نخورده می‌مانند */
    var t2 = t.replace(/(\d)[\s\-\.]+(?=\d)/g, '$1');
    var ba = DB.load('bankAccounts', []);
    for (var i = 0; i < ba.length; i++) {
        var b = ba[i] || {};
        var fields = [b.account, b.card, b.iban];
        for (var f = 0; f < fields.length; f++) {
            var n = String(fields[f] || '').replace(/\D/g, '');
            if (n.length < 6) continue;
            var probe = n.length > 12 ? n.slice(-12) : n;
            if (_digitsRunPresent(t, probe) || _digitsRunPresent(t2, probe)) return true;
        }
    }
    return false;
}

/* ============================================================
   ✅ v2.8.3 — مدل تشخیص بر اساس قواعد صریح کاربر (سفت‌وسخت):
     «یک پیامک بانکی دو ویژگی دارد:
        ۱) کلمهٔ «مانده» حتماً در متن هست — بقیهٔ پیام‌ها اصلاً
           نباید شناسایی شوند، چه برسد به مسدود شدن!
        ۲) یا واژهٔ واریز/برداشت/انتقال/انتقالی دارد یا نشانهٔ + و −
           (یا ترکیبی از هر دو)»
   پس هر پیامکی که «مانده/موجودی» ندارد، فارغ از فرستنده/الگو/ساختار،
   غیربانکی است و هیچ‌جای اپ (نه ثبت‌نشده، نه ردشده، نه مسدود) نمی‌رود.
   ============================================================ */
/* پیامک فقط وقتی بانکی است که هم «مانده» داشته باشد و هم هویت حساب/بانک در متن مشخص باشد.
   فرستنده، کد پیگیری، مبلغ یا الگوی ذخیره‌شده به‌تنهایی مجوز شناسایی نیست. */
function hasBankAccountIdentity(text) {
    var t = String(text || '').replace(/[يى]/g, 'ی').replace(/[ك]/g, 'ک');
    if (!t) return false;

    /* نام صریح بانک در متن */
    var bankNames = 'ملی|سپهر|صادرات|تجارت|ملت|سپه|کشاورزی|مسکن|پارسیان|سامان|رفاه|اقتصاد\\s*نوین|آینده|شهر|دی|سینا|گردشگری|صنعت\\s*و\\s*معدن|توسعه\\s*صادرات|قوامین|حکمت|ایران\\s*زمین|مهر\\s*ایران|خاورمیانه|کارآفرین|پست\\s*بانک|رسالت|بلو|سرمایه';
    if (new RegExp('بانک[\\s‌]?(?:' + bankNames + ')').test(t)) return true;

    /* شماره/شناسهٔ حساب بانکی با برچسب مشخص؛ کد پیگیری بدون برچسب حساب پذیرفته نیست */
    if (/(?:شماره[\s‌]*حساب|شماره[\s‌]*کارت|شماره[\s‌]*شبا|حساب|کارت|شبا|\bIR)\s*[:：ـ-]?\s*(?:IR)?[\d۰-۹٠-٩][\d۰-۹٠-٩\s*.\-]{3,}/i.test(t)) return true;

    /* شمارهٔ حساب/کارت/شبای ثبت‌شده در تنظیمات کاربر */
    try { if (typeof bankAccountDigitsPresent === 'function' && bankAccountDigitsPresent(t)) return true; } catch (e) {}
    try { if (typeof matchBankAccountByBankName === 'function' && matchBankAccountByBankName(t)) return true; } catch (e2) {}
    try { if (typeof findMatchingBankAccount === 'function' && findMatchingBankAccount(t)) return true; } catch (e3) {}
    return false;
}

function isBankSms(text, sender) {
    if (text == null) return false;
    /* قانون قطعی شناسایی پیامک بانکی: وجود «مانده» در متن.
       نویسه‌های نامرئی و شکل عربی حروف/اعداد پیش از بررسی یکسان‌سازی می‌شوند. */
    var raw = String(text)
        .replace(/[يى]/g, 'ی')
        .replace(/[ك]/g, 'ک')
        .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\u061C\uFEFF\u00AD\u0640]/g, '');
    var num = normalizeDigits(raw);
    if (!num || !/مانده/.test(num)) return false;

    /* پیامک‌های رمز، ورود، تبلیغات و پیام‌های غیرتراکنشی همچنان رد می‌شوند. */
    if (/کد\s*(ورود|تایید|تأیید|فعال\s*سازی|فعالسازی|احراز|ثبت\s*نام|امنیت)/.test(num)) return false;
    if (/رمز\s*(یک\s*بار|یکبار|پویا|دوم|موقت)/.test(num)) return false;
    if (/\bOTP\b/i.test(num) || /one[\s-]?time\s*(password|code)/i.test(num)) return false;
    if (/کد\s*(تخفیف|معرف|هدیه|پنل|سفارش|اشتراک|بازاریابی|ویژه)/.test(num)) return false;
    if (/قرعه\s*کشی|جایزه|هدیه|تخفیف|حراج|فروش\s*ویژه|پیشنهاد\s*ویژه|تبلیغ/.test(num)) return false;
    if (/نصب\s*اپلیکیشن|دانلود\s*اپلیکیشن|اپلیکیشن\s*را\s*دریافت|لینک\s*زیر|دانلود\s*از/.test(num)) return false;
    return true;
}


function suggestAmount(text) {
    var t = normalizeDigits(String(text || ''));
    var m1 = t.match(/مبلغ\s*[:ـ]?\s*([\d,]+)/);
    if (m1) { var v1 = Number(m1[1].replace(/,/g, '')); if (v1 > 0) return v1; }
    var m2 = t.match(/([\d]{1,3}(?:,[\d]{3})+)/);
    if (m2) { var v2 = Number(m2[1].replace(/,/g, '')); if (v2 > 0) return v2; }
    var m3 = t.match(/\b(\d{6,})\b/);
    if (m3) return Number(m3[1]);
    return 0;
}

function suggestDate(text) {
    var t = normalizeDigits(String(text || ''));
    var m1 = t.match(/(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})/);
    if (m1) {
        var y1 = Number(m1[1]), mo1 = Number(m1[2]), d1 = Number(m1[3]);
        if (y1 > 1300 && y1 < 1500 && mo1 >= 1 && mo1 <= 12 && d1 >= 1 && d1 <= 31) return y1 + '/' + pad2(mo1) + '/' + pad2(d1);
    }
    var m2 = t.match(/(?:^|[^\d])(\d{2})[\/\-](\d{1,2})[\/\-](\d{1,2})(?![\d\/\-])/);
    if (m2) {
        var y2 = Number(m2[1]), mo2 = Number(m2[2]), d2 = Number(m2[3]);
        if (mo2 >= 1 && mo2 <= 12 && d2 >= 1 && d2 <= 31) {
            var cy2 = toJalali(new Date().getFullYear(), new Date().getMonth() + 1, new Date().getDate())[0];
            if (y2 < 100) y2 += Math.floor(cy2 / 100) * 100;
            if (y2 > 1300 && y2 < 1500) return y2 + '/' + pad2(mo2) + '/' + pad2(d2);
        }
    }
    var m3 = t.match(/(?:^|[^\d])(\d{2})(\d{2})[\-\s]+(\d{1,2}):(\d{2})(?![\d:])/);
    if (m3) {
        var mm = Number(m3[1]), dd = Number(m3[2]);
        if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) return _smsBuildDateFromMMDD(mm, dd);
    }
    var m4 = t.match(/(?:^|[^\d])(\d{1,2})[\/\-](\d{1,2})(?![\d\/\-:])/);
    if (m4) {
        var a = Number(m4[1]), b = Number(m4[2]);
        if (a >= 1 && a <= 12 && b >= 1 && b <= 31) return _smsBuildDateFromMMDD(a, b);
        if (b >= 1 && b <= 12 && a >= 1 && a <= 31) return _smsBuildDateFromMMDD(b, a);
    }
    return todayJalaliStr();
}

function _smsBuildDateFromMMDD(mm, dd) {
    if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return todayJalaliStr();
    var today = toJalali(new Date().getFullYear(), new Date().getMonth() + 1, new Date().getDate());
    var cy = today[0];
    var todayStr = cy + '/' + pad2(today[1]) + '/' + pad2(today[2]);
    var cand = cy + '/' + pad2(mm) + '/' + pad2(dd);
    if (cand > todayStr) {
        var diff = jalaliDiff(today[0], today[1], today[2], cy, mm, dd);
        var daysAhead = Math.abs(diff);
        if (daysAhead > 15) return (cy - 1) + '/' + pad2(mm) + '/' + pad2(dd);
    }
    return cand;
}

function suggestTime(text) {
    var t = normalizeDigits(String(text || ''));
    var m1 = t.match(/(?:^|[^\d])\d{4}[\-\s]+(\d{1,2}):(\d{2})(?![\d:])/);
    if (m1) {
        var h = Number(m1[1]), mn = Number(m1[2]);
        if (h >= 0 && h <= 23 && mn >= 0 && mn <= 59) return pad2(h) + ':' + pad2(mn);
    }
    var m2 = t.match(/(?:ساعت|ساعت\s*:?)\s*(\d{1,2})\s*[:.]\s*(\d{1,2})/);
    if (m2) {
        var h2 = Number(m2[1]), mn2 = Number(m2[2]);
        if (h2 >= 0 && h2 <= 23 && mn2 >= 0 && mn2 <= 59) return pad2(h2) + ':' + pad2(mn2);
    }
    var m3 = t.match(/(?:^|[^\d:])(\d{1,2}):(\d{2})(?![\d:])/);
    if (m3) {
        var h3 = Number(m3[1]), mn3 = Number(m3[2]);
        if (h3 >= 0 && h3 <= 23 && mn3 >= 0 && mn3 <= 59) return pad2(h3) + ':' + pad2(mn3);
    }
    return '';
}

function suggestDescription(text) {
    var lines = String(text || '').split('\n');
    for (var i = 0; i < lines.length; i++) {
        var line = lines[i].trim().replace(/^\*+|\*+$/g, '').trim();
        if (!line || line.length > 40) continue;
        if (/\d/.test(line)) continue;
        if (/بانک|حساب|کارت|شبا|ریال|تومان|مبلغ|موجودی/.test(line)) continue;
        return line;
    }
    return '';
}

function suggestLabel(text, bankName, dir) {
    var bank = bankName || '';
    if (!bank) {
        var m = String(text || '').match(/بانک\s+([^\s*،,\n]+)/);
        if (m) bank = 'بانک ' + m[1];
    }
    var dirLabel = dir === 'out' ? 'برداشت' : (dir === 'in' ? 'واریز' : 'تراکنش');
    return (bank ? bank + ' — ' : '') + dirLabel;
}

function addSmsPattern(opts) {
    var patterns = loadSmsPatterns();
    var built = buildSmsPattern(opts.raw || '');
    var newCardKey = extractCardKey(opts.raw || '');
    var newKeywords = extractKeywords(opts.raw || '');
    var newNumGroups = countNumberGroups(built.tokens);
    var newDir = opts.direction || '';

    var existing = patterns.find(function (p) { return p.key === (opts.key || built.key); });

    if (!existing && newCardKey) {
        existing = patterns.find(function (p) {
            var pDir = p.direction || '';
            if (pDir && newDir && pDir !== newDir) return false;
            var pCard = p.cardKey || extractCardKey(p.raw || '');
            var normP = normalizeAccountKey(pCard);
            var normN = normalizeAccountKey(newCardKey);
            var cmp = compareAccountKeys(normP, normN);
            if (!cmp.match) return false;
            var pKw = (p.keywords && p.keywords.length > 0) ? p.keywords : extractKeywords(p.raw || '');
            var common = 0;
            for (var i = 0; i < newKeywords.length; i++) {
                if (pKw.indexOf(newKeywords[i]) !== -1) common++;
            }
            var union = newKeywords.length + pKw.length - common;
            var jaccard = union > 0 ? common / union : 0;
            return jaccard >= 0.5;
        });
    }

    if (existing) {
        existing.uses = (existing.uses || 0) + 1;
        existing.lastUsed = Date.now();
        if (opts.label) existing.label = opts.label;
        if (opts.direction) existing.direction = opts.direction;
        if (opts.linkedAccountId) existing.linkedAccountId = opts.linkedAccountId;
        if (opts.slots) existing.slots = opts.slots;
        if (typeof opts.voucherDesc !== 'undefined') existing.voucherDesc = opts.voucherDesc;
        if (typeof opts.counterLineDesc !== 'undefined') existing.counterLineDesc = opts.counterLineDesc;
        if (typeof opts.bankLineDesc !== 'undefined') existing.bankLineDesc = opts.bankLineDesc;
        if (opts.counterAccount) {
            existing.counterAccount = opts.counterAccount;
            existing.counterDetails = JSON.parse(JSON.stringify(opts.counterDetails || {}));
        }
        /* ✅ v2.7.5 — ادغام سرشماره‌های فرستنده پیامک */
        if (Array.isArray(opts.senders) && opts.senders.length > 0) {
            var sSet = Array.isArray(existing.senders) ? existing.senders : [];
            opts.senders.forEach(function (s) { if (s && sSet.indexOf(s) === -1) sSet.push(s); });
            existing.senders = sSet;
        }
        if (!existing.cardKey && newCardKey) existing.cardKey = newCardKey;
        if ((!existing.keywords || existing.keywords.length === 0) && newKeywords.length > 0) {
            existing.keywords = newKeywords;
        }
        saveSmsPatterns(patterns);
        return existing;
    }

    var rec = {
        id: 'sp_' + uid(), key: opts.key || built.key, raw: built.raw, tokens: built.tokens,
        mapping: opts.mapping || built.mapping, slots: opts.slots || {},
        label: opts.label || 'الگوی پیامک', direction: opts.direction || '',
        linkedAccountId: opts.linkedAccountId || '', blocked: false,
        cardKey: newCardKey, keywords: newKeywords, numberGroups: newNumGroups,
        voucherDesc: (typeof opts.voucherDesc === 'string') ? opts.voucherDesc : '',
        counterLineDesc: (typeof opts.counterLineDesc === 'string') ? opts.counterLineDesc : '',
        bankLineDesc: (typeof opts.bankLineDesc === 'string') ? opts.bankLineDesc : '',
        counterAccount: opts.counterAccount || '',
        counterDetails: JSON.parse(JSON.stringify(opts.counterDetails || {})),
        /* ✅ v2.7.5 — سرشماره(های) فرستندهٔ این نوع پیامک — مبنای فیلتر ورود */
        senders: (Array.isArray(opts.senders) ? opts.senders.filter(Boolean) : []),
        uses: 1, createdAt: Date.now(), lastUsed: Date.now()
    };
    patterns.push(rec);
    saveSmsPatterns(patterns);
    return rec;
}

function bumpSmsPatternUsage(id) {
    var all = loadSmsPatterns();
    var p = all.find(function (x) { return x.id === id; });
    if (!p) return;
    p.uses = (p.uses || 0) + 1;
    p.lastUsed = Date.now();
    saveSmsPatterns(all);
}

function deleteSmsPattern(id) {
    saveSmsPatterns(loadSmsPatterns().filter(function (p) { return p.id !== id; }));
}

function addPendingSms(raw, source, force, extraData, sender) {
    var text = String(raw || '').trim();
    if (!text) return null;
    var list = getPendingSms();
    if (list.some(function (p) { return p.raw === text; })) return null;
    if (!force && !isBankSms(text, sender)) return null;

    var amount    = suggestAmount(text);
    var direction = detectSmsDirection(text) || '';
    var date      = suggestDate(text);
    var time      = suggestTime(text);
    var desc      = suggestDescription(text);
    var matched   = findMatchingBankAccount(text);
    var bankM     = text.match(/بانک\s+([^\s*،,\n]+)/);

    /* ✅ v2.7.5 — پیش‌فرض معین و هر سه شرح «خالی» است؛ فقط اگر الگویی
       مقدار مشخصی تعریف کرده باشد آن مقدار می‌آید (درخواست کاربر) */
    var rec = {
        id: 'pd_' + uid(),
        raw: text,
        sender: String(sender || ''),
        source: source || 'clipboard',
        createdAt: Date.now(),
        forced: !!force,
        suggestion: {
            amount: amount, direction: direction, date: date, time: time, description: desc,
            bankName: bankM ? 'بانک ' + bankM[1] : '',
            linkedAccountId: matched ? matched.id : '',
            voucherDesc: '',
            counterLineDesc: '',
            bankLineDesc: '',
            counterAccount: '', counterDetails: {}, trackingNumber: '', trackingDate: '', detailComplete: false
        }
    };

    if (extraData) {
        if (extraData.patternMatchedId) rec.patternMatchedId = extraData.patternMatchedId;
        if (extraData.patternLabel) rec.patternLabel = extraData.patternLabel;
        if (extraData.amount) rec.suggestion.amount = extraData.amount;
        if (extraData.direction) rec.suggestion.direction = extraData.direction;
        if (extraData.linkedAccountId) rec.suggestion.linkedAccountId = extraData.linkedAccountId;
        if (typeof extraData.voucherDesc !== 'undefined') rec.suggestion.voucherDesc = extraData.voucherDesc;
        if (typeof extraData.counterLineDesc !== 'undefined')    rec.suggestion.counterLineDesc    = extraData.counterLineDesc;
        if (typeof extraData.bankLineDesc !== 'undefined')    rec.suggestion.bankLineDesc    = extraData.bankLineDesc;
        if (extraData.counterAccount) {
            rec.suggestion.counterAccount = extraData.counterAccount;
            rec.suggestion.counterDetails = JSON.parse(JSON.stringify(extraData.counterDetails || {}));
            if (extraData.counterAccount) rec.suggestion.detailComplete = true;
        }
        if (extraData.trackingNumber) rec.suggestion.trackingNumber = extraData.trackingNumber;
        if (extraData.trackingDate) rec.suggestion.trackingDate = extraData.trackingDate;
        if (typeof extraData.detailComplete !== 'undefined') rec.suggestion.detailComplete = !!extraData.detailComplete;
    }

    list.push(rec);
    savePendingSms(list);
    return rec;
}

function removePendingSms(id) {
    savePendingSms(getPendingSms().filter(function (p) { return p.id !== id; }));
}

function clearPendingSms() { savePendingSms([]); }

function splitMultipleSms(text) {
    var t = String(text || '').trim();
    if (!t) return [];
    var blocks = t.split(/\r?\n\s*\r?\n+/).map(function (b) { return b.trim(); }).filter(Boolean);
    var result = [];
    var headerRe = /\r?\n(?=\s*(?:\d{3}[.\-\s]?\d{3}[.\-\s]?\d{5,}|\d{16}|IR\s*\d{24}|\*{3,}\d{4}))/;
    blocks.forEach(function (block) {
        var parts = block.split(headerRe).map(function (b) { return b.trim(); }).filter(Boolean);
        if (parts.length > 1) result = result.concat(parts);
        else result.push(block);
    });
    return result;
}

function handleMultipleIncomingSms(text, source, force, sender) {
    var blocks = splitMultipleSms(text);
    if (blocks.length === 0) return { ok: false, reason: 'empty', total: 0, matched: 0, unmatched: 0, duplicate: 0, notBank: 0 };
    
    if (blocks.length === 1) {
        var single = handleIncomingSms(blocks[0], source, force, sender);
        var resSingle = {
            ok: single.ok, reason: single.reason, total: 1,
            matched: single.ok && single.matched ? 1 : 0, unmatched: single.ok && !single.matched ? 1 : 0,
            duplicate: single.reason === 'duplicate' ? 1 : 0, notBank: single.reason === 'not-bank' ? 1 : 0,
            senderBlocked: single.reason === 'sender-not-registered' ? 1 : 0,
            silentBlocked: single.reason === 'sender-blocked' ? 1 : 0,
            items: single.ok ? [single] : []
        };
        _afterSmsIncoming(resSingle);
        return resSingle;
    }
    
    var results = { ok: true, total: blocks.length, matched: 0, unmatched: 0, duplicate: 0, notBank: 0, senderBlocked: 0, silentBlocked: 0, items: [] };
    blocks.forEach(function (block) {
        var r = handleIncomingSms(block, source || 'paste-multi', force, sender);
        if (r.ok) {
            if (r.matched) results.matched++;
            else results.unmatched++;
            results.items.push(r);
        } else if (r.reason === 'duplicate') results.duplicate++;
        else if (r.reason === 'sender-not-registered') results.senderBlocked++;
        else if (r.reason === 'sender-blocked') results.silentBlocked++;
        else if (r.reason === 'not-bank') results.notBank++;
    });

    _afterSmsIncoming(results);
    return results;
}

function _afterSmsIncoming(results) {
    var totalAdded = results.matched + results.unmatched;
    if (totalAdded > 0) {
        showToast('✅ ' + toFa(totalAdded) + ' پیامک اضافه شد', 4500);
        var pendingTab = document.querySelector('[data-tab="sms-pending"]');
        if (pendingTab && !pendingTab.classList.contains('active')) {
            pendingTab.click();
        } else {
            renderPendingSmsBox();
        }
    } else if (results.duplicate > 0) {
        showToast('⚠️ همه پیامک‌ها قبلاً ثبت شده بودند');
    } else if (results.senderBlocked > 0) {
        showToast('🚫 ' + toFa(results.senderBlocked) + ' پیامک از سرشمارهٔ ثبت‌نشده رد شد — در «ردشده‌ها» ردیف همان سرشماره را باز کنید و «ثبت در الگو» بزنید', 6000);
    } else if (results.silentBlocked > 0 && results.duplicate === 0 && results.notBank === 0) {
        /* ✅ v2.7.6 — پیامک‌های سرشمارهٔ مسدود بی‌صدا رد شدند */
        showToast('🔒 ' + toFa(results.silentBlocked) + ' پیامک از سرشمارهٔ مسدود رد شد');
    } else if (results.notBank > 0) {
        showToast('❌ هیچ پیامک بانکی معتبری یافت نشد');
    }
    updateSmsBadge();
}

/* ============================================================
   ✅ v2.7.5 — پیامک‌های ردشده (سرشمارهٔ ثبت‌نشده)
   هر پیامکی که فرستنده‌اش در الگوها ثبت نیست اینجا نگه داشته می‌شود
   تا کاربر بتواند سرشماره را به الگوی مناسب اضافه کند.
   ============================================================ */
var SMS_REJECTED_KEY = 'smsRejected';
function getSmsRejected() { var l = DB.load(SMS_REJECTED_KEY, []); return Array.isArray(l) ? l : []; }

/* ============================================================
   ✅ v2.7.6 — نرمال‌سازی و تطبیق سرشماره‌ها
   ============================================================
   رفع اشکال بزرگ: سرشماره‌ای که در الگو ثبت شده بود، به‌خاطر تفاوتِ
   قالب نوشتاری رد می‌شد. مثال‌ها:
     «B.Pasargad» / «b.pasargad» / «Pasargad»
     «+98500033003» / «98500033003» / «500033003» / «0500033003»
     «9820009000» / «20009000» / «+9820009000»
   حالا هر دو سمت (سرشمارهٔ ثبت‌شده در الگو و سرشمارهٔ پیامک ورودی)
   نرمال می‌شوند و با قواعد زیر مقایسه:
     ۱) حروف بزرگ، حذف فاصله/خط‌تیره/پرانتز/نقطه (برای فرستنده‌های
        الفبایی مثل B.Pasargad → BPASARGAD)
     ۲) عددی: حذف + و ۰۰ و پیشوند ۹۸ و صفرهای ابتدایی
     ۳) برابری دقیق پس از نرمال‌سازی
     ۴) فرستندهٔ الفبایی: شمول یکی در دیگری (PASARGAD ⊂ BPASARGAD)
     ۵) عددی: اگر هر دو ≥۱۰ رقم باشند، ۱۰ رقم آخر (شمارهٔ موبایل)
   ============================================================ */
function smsNormSender(s) {
    var v = String(s || '').trim().toUpperCase().replace(/[\s\-_()[\]{}]/g, '');
    if (!v) return '';
    var d = v.replace(/^\+/, '');
    if (/^\d+$/.test(d)) {
        if (d.indexOf('00') === 0) d = d.slice(2);
        if (d.indexOf('98') === 0 && d.length >= 9) d = d.slice(2);
        d = d.replace(/^0+/, '');
        return d;
    }
    return d.replace(/[.]/g, '');
}
/* فاصلهٔ ویرایشی (Levenshtein) — برای غلط‌های املایی فرستنده‌های الفبایی */
function smsLev(a, b) {
    if (a === b) return 0;
    var m = a.length, n = b.length;
    if (!m) return n; if (!n) return m;
    var prev = new Array(n + 1), cur = new Array(n + 1);
    for (var j0 = 0; j0 <= n; j0++) prev[j0] = j0;
    for (var i = 1; i <= m; i++) {
        cur[0] = i;
        for (var j = 1; j <= n; j++) {
            var cost = (a.charAt(i - 1) === b.charAt(j - 1)) ? 0 : 1;
            cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
        }
        var tmp = prev; prev = cur; cur = tmp;
    }
    return prev[n];
}
function smsSendersMatch(a, b) {
    var A = smsNormSender(a), B = smsNormSender(b);
    if (!A || !B) return false;
    if (A === B) return true;
    var ANum = /^\d+$/.test(A), BNum = /^\d+$/.test(B);
    /* فرستندهٔ الفبایی (نام بانک): شمول با حداقل ۴ حرف */
    if (!ANum && !BNum) {
        if (A.length >= 4 && B.length >= 4 && (A.indexOf(B) !== -1 || B.indexOf(A) !== -1)) return true;
        /* غلط املایی کوچک (مثل Pasargad / Pasargard): فاصلهٔ ویرایشی ≤۲
           برای نام‌های ≥۶ حرف */
        var shorter = Math.min(A.length, B.length);
        if (shorter >= 6 && smsLev(A, B) <= 2) return true;
        return false;
    }
    /* عددی: ۱۰ رقم آخر برای شمارهٔ موبایل‌ها */
    if (ANum && BNum && A.length >= 10 && B.length >= 10) return A.slice(-10) === B.slice(-10);
    return false;
}
/* آیا این سرشماره در یکی از الگوهای فعال ثبت شده؟ */
function smsSenderRegistered(patterns, sender) {
    if (!sender) return false;
    return (patterns || []).some(function (p) {
        if (p.blocked) return false;
        if (!Array.isArray(p.senders) || !p.senders.length) return false;
        return p.senders.some(function (s) { return smsSendersMatch(s, sender); });
    });
}

/* ============================================================
   ✅ v2.7.6 — سرشماره‌های مسدود (درخواست کاربر)
   «امکان مسدود کردن و لغو مسدودیت سرشماره — دیگر از آن سرشماره
    پیامک شناسایی نشود»
   پیامکِ سرشمارهٔ مسدود، بی‌صدا رد می‌شود (نه وارد لیست می‌شود،
   نه در ردشده‌ها جایی می‌گیرد).
   ============================================================ */
var SMS_BLOCKED_SENDERS_KEY = 'smsBlockedSenders';
function getSmsBlockedSenders() {
    var l = DB.load(SMS_BLOCKED_SENDERS_KEY, []);
    return Array.isArray(l) ? l : [];
}
function isSmsSenderBlocked(sender) {
    if (!sender) return false;
    var snd = String(sender);
    return getSmsBlockedSenders().some(function (b) { return smsSendersMatch(b, snd); });
}
function blockSmsSender(sender) {
    var s = String(sender || '').trim();
    if (!s) return false;
    var l = getSmsBlockedSenders();
    if (l.some(function (b) { return smsSendersMatch(b, s); })) return true;
    l.push(s);
    DB.save(SMS_BLOCKED_SENDERS_KEY, l);
    /* پیامک‌های ردشدهٔ همین سرشماره هم پاک شوند (مسدود شده) */
    purgeRejectedBySender(s);
    return true;
}
function unblockSmsSender(sender) {
    var s = String(sender || '').trim();
    if (!s) return false;
    var l = getSmsBlockedSenders().filter(function (b) { return !smsSendersMatch(b, s); });
    DB.save(SMS_BLOCKED_SENDERS_KEY, l);
    return true;
}
/* پاک‌کردن همهٔ پیامک‌های ردشده از یک سرشماره (بعد از ثبت در الگو یا مسدودی) */
function purgeRejectedBySender(sender) {
    if (!sender) return;
    DB.save(SMS_REJECTED_KEY, getSmsRejected().filter(function (x) { return !smsSendersMatch(x.sender, sender); }));
    renderSmsRejectedBox();
}
window.blockSmsSender = blockSmsSender;
window.unblockSmsSender = unblockSmsSender;
window.getSmsBlockedSenders = getSmsBlockedSenders;
window.smsSendersMatch = smsSendersMatch;
window.purgeRejectedBySender = purgeRejectedBySender;

function addSmsRejected(item) {
    try {
        var raw = String(item && item.raw || '');
        if (!raw) return;
        /* ✅ v2.7.7 — درخواست کاربر: «پیامک‌های ثبت‌شده را نادیده بگیر».
           اگر این متن قبلاً در لیست ثبت‌نشده‌هاست یا سندش صادر شده
           (در پیامک‌های ثبت‌شده), اصلاً به ردشده‌ها اضافه نمی‌شود */
        if (smsRawAlreadyKnown(raw)) return;
        var l = getSmsRejected();
        if (l.some(function (x) { return x.raw === raw; })) return;
        item.id = 'sr_' + uid();
        item.ts = Date.now();
        l.unshift(item);
        while (l.length > 60) l.pop();
        DB.save(SMS_REJECTED_KEY, l);
        renderSmsRejectedBox();
    } catch (e) {}
}

/* ✅ v2.7.7 — آیا این پیامک قبلاً وارد سیستم شده؟ (لیست ثبت‌نشده یا ثبت‌شده‌ها) */
function smsRawAlreadyKnown(raw) {
    var t = String(raw || '');
    if (!t) return true;
    try {
        if (getPendingSms().some(function (p) { return p.raw === t; })) return true;
    } catch (e1) {}
    try {
        if (getSmsInbox().some(function (s) { return s.rawText === t; })) return true;
    } catch (e2) {}
    return false;
}
window.smsRawAlreadyKnown = smsRawAlreadyKnown;
window.purgeRejectedAlreadyKnown = purgeRejectedAlreadyKnown;

/* ✅ v2.7.7 — حذف یکتای ردشده‌هایی که دیگر «ردشده» نیستند:
   متن‌شان در ثبت‌نشده‌ها/ثبت‌شده‌ها موجود است (درخواست کاربر:
   «پیامک‌های ثبت‌شده را نادیده بگیر») — هنگام رندر، پاک‌سازی می‌شوند */
function purgeRejectedAlreadyKnown() {
    var l = getSmsRejected();
    var keep = l.filter(function (x) { return !smsRawAlreadyKnown(x.raw); });
    if (keep.length !== l.length) DB.save(SMS_REJECTED_KEY, keep);
    return keep;
}
function deleteSmsRejected(id) {
    DB.save(SMS_REJECTED_KEY, getSmsRejected().filter(function (x) { return x.id !== id; }));
    renderSmsRejectedBox();
}
/* افزودن سرشماره به الگوی انتخابی + پاک‌کردن از ردشده‌ها */
function addSenderToPattern(sender, patternId) {
    var all = loadSmsPatterns();
    var p = all.find(function (x) { return x.id === patternId; });
    if (!p) return false;
    if (!Array.isArray(p.senders)) p.senders = [];
    if (p.senders.indexOf(sender) === -1) p.senders.push(sender);
    saveSmsPatterns(all);
    return true;
}
window.addSenderToPattern = addSenderToPattern;

/* ============================================================
   ✅ v2.7.7 — بازپرداخت پیامک‌های ردشدهٔ یک سرشماره بعد از ثبت
   (درخواست کاربر: «در تراکنش بعدی اگر حساب بانکی با شماره حساب و
   سرشماره مشخص شناسایی کنه») → پیامک‌های ردشدهٔ همین سرشماره که
   قبلاً وارد نشده بودند، حالا خودکار شناسایی و به لیست «ثبت نشده»
   با پیشنهاد الگو/حساب اضافه می‌شوند؛ متن‌های تکراری نادیده گرفته
   می‌شوند. سپس از جعبهٔ ردشده‌ها پاک می‌شوند.
   ============================================================ */
function reprocessRejectedForSender(sender) {
    var res = { added: 0, dup: 0, total: 0 };
    try {
        var rej = getSmsRejected().filter(function (x) { return smsSendersMatch(x.sender, sender); });
        res.total = rej.length;
        rej.forEach(function (r) {
            var out = handleIncomingSms(String(r.raw || ''), 'rejected-import', false, sender);
            if (out.ok) res.added++;
            else if (out.reason === 'duplicate') res.dup++;
        });
        purgeRejectedBySender(sender);
        renderPendingSmsBox();
        updateSmsBadge();
    } catch (e) { console.warn('[sms] reprocessRejectedForSender', e); }
    return res;
}
window.reprocessRejectedForSender = reprocessRejectedForSender;

/* ============================================================
   ✅ v2.7.7 — مودال مدیریت سرشماره — بازطراحی کامل (درخواست کاربر):
   «ثبت سرشماره فقط به الگوهای از قبل تعریف‌شده تخصیص می‌دهد؛ امکان
   تخصیص و تعریف الگوی جدید وجود ندارد!!! ضمنا اگر اولین بار باشه چی؟»
   حالا دو مسیر دارد:
     ۱) تخصیص به یکی از الگوهای موجود (با جست‌وجو)
     ۲) تعریف الگوی جدید از دل همین پیامک (اگر الگویی پیدا نشد یا
        هیچ الگویی وجود نداشت — حالت اولین‌بار بدون بن‌بست)
   ============================================================ */
window.openAddSenderModal = function (sender, rejId) {
    try {
        var all = loadSmsPatterns();
        var rejList = getSmsRejected().filter(function (x) { return smsSendersMatch(x.sender, sender); });
        var sampleRaw = (rejList[0] && rejList[0].raw) || '';

        var old = document.getElementById('sms-rej-modal'); if (old) old.remove();
        var oldO = document.getElementById('sms-rej-overlay'); if (oldO) oldO.remove();

        /* --- بخش ۱: الگوهای موجود --- */
        var existingHtml = '';
        if (all.length) {
            var opts = all.map(function (p) {
                var sds = (Array.isArray(p.senders) && p.senders.length) ? '<div style="font-size:.68rem;font-weight:600;color:#64748b;margin-top:3px" dir="ltr">📱 ' + esc(p.senders.join(' ، ')) + '</div>' : '';
                var dirIc = p.direction === 'in' ? '📥' : (p.direction === 'out' ? '📤' : '🔁');
                return '<button type="button" class="sms-rej-pick" data-pid="' + p.id + '" style="width:100%;text-align:right;padding:9px 12px;margin-bottom:6px;border:1.5px solid var(--border);border-radius:10px;background:var(--card-alt);font-family:inherit;font-weight:800;font-size:.78rem;cursor:pointer">'
                    + dirIc + ' ' + esc(p.label || p.key) + sds + '</button>';
            }).join('');
            existingHtml = ''
                + '<div style="font-weight:900;font-size:.8rem;color:#1e40af;margin:4px 0 6px">۱) تخصیص به الگوی موجود</div>'
                + '<input type="text" id="sms-rej-search" placeholder="🔍 جست‌وجوی الگو…" style="width:100%;padding:8px 10px;border:1px solid var(--border);border-radius:9px;font-family:inherit;font-size:.75rem;margin-bottom:8px">'
                + '<div id="sms-rej-patlist" style="max-height:200px;overflow-y:auto">' + opts + '</div>';
        } else {
            existingHtml = ''
                + '<div style="font-weight:900;font-size:.8rem;color:#1e40af;margin:4px 0 6px">۱) تخصیص به الگوی موجود</div>'
                + '<div style="background:#fef3c7;color:#92400e;border-radius:10px;padding:10px;font-size:.72rem;line-height:1.9">هنوز هیچ الگویی ثبت نشده‌است — مشکلی نیست! از بخش ۲ زیر، الگوی جدید را از دل همین پیامک بسازید؛ سرشماره هم خودکار به آن تعلق می‌گیرد.</div>';
        }

        /* --- بخش ۲: تعریف الگوی جدید --- */
        var dir = detectSmsDirection(sampleRaw) || '';
        var bankM = String(sampleRaw).match(/بانک\s+([^\s*،,\n]+)/);
        var defLabel = (bankM ? 'بانک ' + bankM[1] : 'الگوی ' + String(sender).slice(0, 20)) + (dir === 'in' ? ' — واریز' : (dir === 'out' ? ' — برداشت' : ''));
        var matchedAcc = null;
        try { matchedAcc = findMatchingBankAccount(sampleRaw); } catch (eM) {}
        var bankOpts = _buildPendingBankOptions(matchedAcc ? matchedAcc.id : '');
        var accounts = DB.load('accounts', []);
        var leaves = accounts.filter(function (a) { return !accounts.some(function (x) { return x.parent === a.id; }); });
        var counterOpts = '<option value="">— بدون معین (بعداً قابل تکمیل) —</option>' + leaves.map(function (a) {
            return '<option value="' + a.id + '">' + esc(getAccountLabel(a.id, accounts)) + '</option>';
        }).join('');

        var newHtml = ''
            + '<div style="border-top:1.5px dashed var(--border);margin:12px 0 10px"></div>'
            + '<div style="font-weight:900;font-size:.8rem;color:#059669;margin-bottom:6px">۲) تعریف الگوی جدید از این پیامک</div>'
            + '<p style="font-size:.72rem;color:var(--text-muted);margin-bottom:8px;line-height:1.9">اگر هیچ‌کدام از الگوهای بالا به این پیامک نمی‌خورند، همین پیامک را مبنای یک الگوی تازه کنید؛ از پیامک‌های بعدیِ همین سرشماره، مبلغ/جهت/حساب خودکار پیشنهاد می‌شود.</p>'
            + '<div class="field"><label>عنوان الگو *</label><input type="text" id="sms-rej-new-label" value="' + esc(defLabel) + '"></div>'
            + '<div class="field"><label>جهت تراکنش *</label><div style="display:flex;gap:8px">'
            +   '<button type="button" id="sms-rej-new-in" style="flex:1;padding:9px;border:2px solid ' + (dir === 'in' ? '#059669' : 'var(--border)') + ';border-radius:10px;background:' + (dir === 'in' ? '#d1fae5' : '#fff') + ';font-family:inherit;font-weight:800;font-size:.75rem;cursor:pointer;color:' + (dir === 'in' ? '#065f46' : 'inherit') + '">📥 واریز</button>'
            +   '<button type="button" id="sms-rej-new-out" style="flex:1;padding:9px;border:2px solid ' + (dir === 'out' ? '#dc2626' : 'var(--border)') + ';border-radius:10px;background:' + (dir === 'out' ? '#fee2e2' : '#fff') + ';font-family:inherit;font-weight:800;font-size:.75rem;cursor:pointer;color:' + (dir === 'out' ? '#991b1b' : 'inherit') + '">📤 برداشت</button>'
            + '</div></div>'
            + '<div class="field"><label>حساب بانکی مرتبط</label><select id="sms-rej-new-bank" style="width:100%;padding:9px 10px;border:1px solid var(--border);border-radius:9px;font-family:inherit;font-size:.78rem">' + bankOpts + '</select></div>'
            + '<div class="field"><label>حساب معین طرف مقابل (اختیاری)</label><select id="sms-rej-new-counter" style="width:100%;padding:9px 10px;border:1px solid var(--border);border-radius:9px;font-family:inherit;font-size:.78rem">' + counterOpts + '</select></div>'
            + '<div class="field"><label>📝 شرح سند</label><input type="text" id="sms-rej-new-vdesc" list="std-desc-list" placeholder="خالی = بدون شرح ثابت"></div>'
            + '<div class="grid-2">'
            +   '<div class="field"><label>📝 شرح قلم (بانک)</label><input type="text" id="sms-rej-new-bdesc" placeholder="خالی"></div>'
            +   '<div class="field"><label>📝 شرح قلم (طرف مقابل)</label><input type="text" id="sms-rej-new-cdesc" placeholder="خالی"></div>'
            + '</div>'
            + '<button type="button" id="sms-rej-new-save" class="btn-primary" style="width:100%;margin-top:4px">✅ تعریف الگوی جدید + ثبت سرشماره</button>';

        var html = '<div id="sms-rej-overlay" class="overlay show" style="z-index:99990"></div>'
            + '<div id="sms-rej-modal" class="modal show" style="max-width:500px;z-index:99995">'
            +   '<div class="modal-head"><h2>📱 مدیریت سرشماره</h2><button type="button" class="close-btn" id="sms-rej-close">×</button></div>'
            +   '<div class="modal-body" style="max-height:75vh;overflow-y:auto">'
            +     '<div style="background:var(--card-alt);border-radius:10px;padding:10px;margin-bottom:10px;font-size:.8rem"><b>سرشماره:</b> <span dir="ltr" style="font-weight:900">' + esc(sender) + '</span>'
            +       (sampleRaw ? '<div style="font-size:.7rem;color:var(--text-muted);margin-top:6px;max-height:70px;overflow-y:auto;line-height:1.8;word-break:break-word">📄 ' + esc(sampleRaw) + '</div>' : '')
            +     '</div>'
            +     existingHtml
            +     newHtml
            +   '</div>'
            + '</div>';
        document.body.insertAdjacentHTML('beforeend', html);

        var modalDir = dir;
        function close() { var m = document.getElementById('sms-rej-modal'); if (m) m.remove(); var o = document.getElementById('sms-rej-overlay'); if (o) o.remove(); }
        function afterRegister(okMsg) {
            /* ✅ v2.7.7 — پیامک‌های ردشدهٔ همین سرشماره حالا خودکار شناسایی و
               به «ثبت نشده» اضافه می‌شوند (با پیشنهاد الگو/حساب) — نه حذف بی‌جواب */
            var rp = reprocessRejectedForSender(sender);
            showToast(okMsg + (rp.added ? ' — ' + toFa(rp.added) + ' پیامک ردشدهٔ همین شماره شناسایی و به «ثبت نشده» اضافه شد' : ''), 6000);
            renderSmsPatternsTab();
            renderSmsRejectedBox();
            close();
        }

        document.getElementById('sms-rej-close').onclick = close;
        document.getElementById('sms-rej-overlay').onclick = close;

        /* جست‌وجوی الگوها */
        var searchEl = document.getElementById('sms-rej-search');
        if (searchEl) {
            searchEl.addEventListener('input', function () {
                var q = smsNormalizeForPattern(this.value || '');
                document.querySelectorAll('#sms-rej-patlist .sms-rej-pick').forEach(function (b) {
                    var txt = b.textContent || '';
                    b.style.display = (!q || smsNormalizeForPattern(txt).indexOf(q) !== -1) ? '' : 'none';
                });
            });
        }

        /* انتخاب الگوی موجود */
        document.querySelectorAll('.sms-rej-pick').forEach(function (b) {
            b.onclick = function () {
                var pid = this.getAttribute('data-pid');
                if (addSenderToPattern(sender, pid)) afterRegister('✅ سرشماره به الگو تخصیص یافت');
                else showToast('⚠️ افزودن ناموفق بود');
            };
        });

        /* جهت الگوی جدید */
        function markDirBtns() {
            var bi = document.getElementById('sms-rej-new-in'), bo = document.getElementById('sms-rej-new-out');
            if (bi) {
                bi.style.borderColor = modalDir === 'in' ? '#059669' : 'var(--border)';
                bi.style.background = modalDir === 'in' ? '#d1fae5' : '#fff';
                bi.style.color = modalDir === 'in' ? '#065f46' : 'inherit';
            }
            if (bo) {
                bo.style.borderColor = modalDir === 'out' ? '#dc2626' : 'var(--border)';
                bo.style.background = modalDir === 'out' ? '#fee2e2' : '#fff';
                bo.style.color = modalDir === 'out' ? '#991b1b' : 'inherit';
            }
        }
        var bin = document.getElementById('sms-rej-new-in');
        var bout = document.getElementById('sms-rej-new-out');
        if (bin) bin.onclick = function () { modalDir = 'in'; markDirBtns(); };
        if (bout) bout.onclick = function () { modalDir = 'out'; markDirBtns(); };

        /* تعریف الگوی جدید از همین پیامک */
        var saveBtn = document.getElementById('sms-rej-new-save');
        if (saveBtn) {
            saveBtn.onclick = function () {
                var label = (document.getElementById('sms-rej-new-label') || {}).value || '';
                label = String(label).trim();
                if (!label) { showToast('⚠️ عنوان الگو را وارد کنید'); return; }
                if (!modalDir) { showToast('⚠️ جهت تراکنش را انتخاب کنید'); return; }
                var bankAcc = (document.getElementById('sms-rej-new-bank') || {}).value || '';
                var counterAcc = (document.getElementById('sms-rej-new-counter') || {}).value || '';
                var vdesc = String(((document.getElementById('sms-rej-new-vdesc') || {}).value) || '').trim();
                var bdesc = String(((document.getElementById('sms-rej-new-bdesc') || {}).value) || '').trim();
                var cdesc = String(((document.getElementById('sms-rej-new-cdesc') || {}).value) || '').trim();
                var base = sampleRaw || '';
                if (!base) { showToast('⚠️ متن پیامکی برای ساخت الگو در دسترس نیست'); return; }
                var rec = addSmsPattern({
                    raw: base,
                    label: label,
                    direction: modalDir,
                    linkedAccountId: bankAcc,
                    voucherDesc: vdesc,
                    bankLineDesc: bdesc,
                    counterLineDesc: cdesc,
                    counterAccount: counterAcc,
                    counterDetails: {},
                    senders: [sender]
                });
                if (rec) afterRegister('✅ الگوی «' + label + '» تعریف شد و سرشماره به آن تعلق گرفت');
                else showToast('⚠️ ساخت الگو ناموفق بود');
            };
        }

        setTimeout(function () {
            if (typeof attachDatePickers === 'function') { /* noop */ }
            if (typeof refreshStdDescDatalist === 'function') refreshStdDescDatalist();
        }, 80);
    } catch (e) { console.warn('[sms] openAddSenderModal', e); }
};

/* ✅ v2.7.7 — بازطراحی کامل جعبهٔ ردشده‌ها (درخواست کاربر):
   ۱) «باید در ردیف‌های جدا بیان» → هر سرشماره یک ردیف (گروه) مستقل
      با دکمه‌های خودش؛ مسدود یا ثبت کردنِ یک گروه، فقط همان سرشماره را
      مدیریت می‌کند و بقیهٔ ردیف‌ها دست‌نخورده می‌مانند.
   ۲) «پیامک‌های ثبت‌شده را نادیده بگیر» → متن‌هایی که قبلاً در
      ثبت‌نشده‌ها/ثبت‌شده‌ها هستند، هنگام رندر پاک‌سازی و نمایش داده نمی‌شوند. */
function renderSmsRejectedBox() {
    var boxes = document.querySelectorAll('#pending-sms-list');
    if (boxes.length === 0) return;
    var old = document.getElementById('sms-rejected-box');
    if (old) old.remove();

    var rej = purgeRejectedAlreadyKnown();
    if (!rej.length) return;

    /* گروه‌بندی بر اساس سرشماره — ترتیب: جدیدترین پیامک هر گروه */
    var groups = [], bySender = {};
    rej.forEach(function (r) {
        var key = String(r.sender || '—');
        if (!bySender[key]) { bySender[key] = { sender: key, items: [], blocked: false, latest: 0 }; groups.push(bySender[key]); }
        bySender[key].items.push(r);
        var ts = Number(r.ts) || 0;
        if (ts > bySender[key].latest) bySender[key].latest = ts;
        if (isSmsSenderBlocked(key)) bySender[key].blocked = true;
    });
    /* گروه‌های سرشمارهٔ مسدود اصلاً نمایش داده نمی‌شوند (مسدود = بی‌صدا) */
    groups = groups.filter(function (g) { return !g.blocked; });
    if (!groups.length) return;
    groups.sort(function (a, b) { return b.latest - a.latest; });

    var totalSms = rej.length;
    var items = groups.map(function (g, gi) {
        var rows = g.items.map(function (r) {
            var full = String(r.raw || '');
            return '<div style="display:flex;align-items:flex-start;gap:6px;padding:6px 0;border-top:1px dashed rgba(180,83,9,.25)">'
                +   '<span style="flex:1;font-size:.72rem;color:#57534e;line-height:1.8;word-break:break-word;white-space:pre-wrap;max-height:110px;overflow-y:auto">' + esc(full) + '</span>'
                +   '<button type="button" class="sms-rej-del" data-id="' + esc(r.id) + '" title="حذف این پیامک" style="background:#fee2e2;color:#dc2626;border:none;border-radius:8px;padding:5px 9px;font-family:inherit;font-size:.75rem;cursor:pointer;flex-shrink:0">🗑</button>'
                + '</div>';
        }).join('');
        var n = g.items.length;
        return '<details class="sms-rej-group"' + (gi === 0 ? ' open' : '') + ' data-sender="' + esc(g.sender) + '" style="background:rgba(255,255,255,.6);border:1px solid #fcd34d;border-radius:10px;margin-bottom:8px;overflow:hidden">'
            +   '<summary style="cursor:pointer;list-style:none;display:flex;align-items:center;gap:8px;padding:9px 10px;user-select:none">'
            +     '<span style="font-size:.9rem">▸</span>'
            +     '<span dir="ltr" style="font-weight:900;color:#b45309;min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(g.sender) + '</span>'
            +     '<span style="background:#fef3c7;color:#92400e;border-radius:8px;padding:2px 8px;font-size:.68rem;font-weight:800;flex-shrink:0">' + toFa(n) + ' پیامک</span>'
            +   '</summary>'
            +   '<div style="padding:4px 10px 10px">'
            +     rows
            +     '<div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">'
            +       '<button type="button" class="sms-rej-add" data-sender="' + esc(g.sender) + '" style="flex:1;min-width:120px;background:#dbeafe;color:#1e40af;border:none;border-radius:9px;padding:8px 10px;font-family:inherit;font-weight:800;font-size:.72rem;cursor:pointer">➕ ثبت در الگو</button>'
            +       '<button type="button" class="sms-rej-block" data-sender="' + esc(g.sender) + '" style="background:#fee2e2;color:#991b1b;border:none;border-radius:9px;padding:8px 10px;font-family:inherit;font-weight:800;font-size:.72rem;cursor:pointer">🔒 مسدود ' + (n > 1 ? '(' + toFa(n) + ')' : '') + '</button>'
            +       '<button type="button" class="sms-rej-delg" data-sender="' + esc(g.sender) + '" style="background:#f1f5f9;color:#475569;border:none;border-radius:9px;padding:8px 10px;font-family:inherit;font-weight:800;font-size:.72rem;cursor:pointer">🗑 حذف گروه</button>'
            +     '</div>'
            +   '</div>'
            + '</details>';
    }).join('');

    var box = document.createElement('div');
    box.id = 'sms-rejected-box';
    box.style.cssText = 'background:#fffbeb;border:1.5px solid #fcd34d;border-radius:12px;padding:10px 12px;margin-bottom:10px';
    box.innerHTML = '<div style="font-weight:900;color:#92400e;font-size:.8rem;margin-bottom:4px">🚫 پیامک‌های ردشده (سرشمارهٔ ثبت‌نشده) — ' + toFa(groups.length) + ' سرشماره / ' + toFa(totalSms) + ' پیامک</div>'
        + '<div style="font-size:.7rem;color:#92400e;margin-bottom:8px">هر سرشماره یک ردیف جداگانه است؛ «مسدود» یا «ثبت در الگو» فقط همان ردیف را مدیریت می‌کند و بقیه دست‌نخورده می‌مانند.</div>'
        + items;
    var first = boxes[0].parentNode;
    if (first) first.insertBefore(box, boxes[0]);
}
window.renderSmsRejectedBox = renderSmsRejectedBox;

function _smsBuildDescField(opts) {
    var inputId     = opts.id;
    var value       = opts.value || '';
    var placeholder = opts.placeholder || 'شرح';
    var labelText   = opts.label || '📝 شرح';
    return '<div class="field">'
        +  '<label>' + labelText + '</label>'
        +  '<div style="display:flex;gap:6px;align-items:stretch">'
        +    '<input type="text" id="' + inputId + '" value="' + esc(value) + '" list="std-desc-list" placeholder="' + esc(placeholder) + '" style="flex:1;min-width:0">'
        +    '<button type="button" class="sms-desc-clear" data-target="' + inputId + '" title="پاک کردن شرح" style="min-width:38px;padding:0 10px;background:#fee2e2;color:#dc2626;border:none;border-radius:10px;font-size:1rem;cursor:pointer;flex-shrink:0">🧹</button>'
        +    '<button type="button" class="sms-desc-add" data-target="' + inputId + '" title="افزودن به شرح‌های استاندارد" style="min-width:38px;padding:0 10px;background:#d1fae5;color:#065f46;border:none;border-radius:10px;font-size:1.15rem;font-weight:900;cursor:pointer;flex-shrink:0">＋</button>'
        +  '</div>'
        +  '</div>';
}

function _smsBindDescIcons() {
    if (window._smsDescDelegationBound) return;
    window._smsDescDelegationBound = true;

    document.addEventListener('click', function (e) {
        var clearBtn = e.target.closest && e.target.closest('.sms-desc-clear');
        if (clearBtn) {
            e.preventDefault(); e.stopPropagation();
            var t = document.getElementById(clearBtn.getAttribute('data-target'));
            if (t) { t.value = ''; try { t.dispatchEvent(new Event('input', { bubbles: true })); } catch (er) {} t.focus(); showToast('🧹 پاک شد'); }
            return;
        }
        var addBtn = e.target.closest && e.target.closest('.sms-desc-add');
        if (addBtn) {
            e.preventDefault(); e.stopPropagation();
            var t2 = document.getElementById(addBtn.getAttribute('data-target'));
            if (!t2) return;
            var v = (t2.value || '').trim();
            if (!v) { showToast('⚠️ ابتدا شرح را وارد کنید'); return; }
            if (typeof addDescriptionToStandard === 'function') addDescriptionToStandard(v);
            else {
                var list = DB.load('standardDescriptions', []);
                if (list.indexOf(v) === -1) {
                    list.push(v);
                    DB.save('standardDescriptions', list);
                    if (typeof refreshStdDescDatalist === 'function') refreshStdDescDatalist();
                    if (typeof renderStdDescChips === 'function') renderStdDescChips();
                    showToast('✅ به شرح‌های استاندارد اضافه شد');
                } else showToast('قبلاً در لیست است');
            }
            return;
        }
    }, true);
}

function _buildMatchedCardHtml(p, s) {
    var pid = p.id;
    var liveDir = detectSmsDirection(p.raw) || s.direction || '';
    var liveAmt = extractAmountWithSign(p.raw).amount || s.amount || 0;
    var accountId = s.linkedAccountId || '';
    var accounts = DB.load('bankAccounts', []);
    var account = accounts.find(function (a) { return a.id === accountId; });
    var accountLabel = account ? ((account.bank || '') + ' — ' + (account.account || '')) : '—';
    var date = s.date || todayJalaliStr();
    var dirLabel = liveDir === 'in' ? '📥 واریز' : (liveDir === 'out' ? '📤 برداشت' : '❔ نامشخص');
    var patternLabel = p.patternLabel || 'شناسایی‌شده';
    var isComplete = !!s.detailComplete && !!s.counterAccount;
    var completeBadge = isComplete
        ? '<span style="background:#fff;color:#059669;padding:2px 8px;border-radius:8px;font-size:.68rem;font-weight:800">✅ تکمیل شد</span>'
        : '<span style="background:rgba(255,255,255,0.25);color:#fff;padding:2px 8px;border-radius:8px;font-size:.68rem;font-weight:800">⏳ تکمیل نشده</span>';

    return '<div class="pending-sms-card psm-matched" data-pid="' + pid + '" style="border:2px solid #10b981;background:linear-gradient(180deg,#ecfdf5 0%,#ffffff 100%);border-radius:16px;overflow:hidden;margin-bottom:14px;box-shadow:0 4px 16px rgba(16,185,129,0.12);">'
        + '<div style="background:linear-gradient(135deg,#10b981,#059669);color:#fff;padding:12px 16px;display:flex;align-items:center;gap:10px;flex-wrap:wrap;">'
        +   '<input type="checkbox" class="psm-select-cb" data-pid="' + pid + '" style="width:20px;height:20px;cursor:pointer;accent-color:#fff;flex-shrink:0;">'
        +   '<div style="flex:1;min-width:0;">'
        +     '<div style="font-weight:900;font-size:.95rem;display:flex;align-items:center;gap:8px;flex-wrap:wrap;">🧠 الگو: «' + esc(patternLabel) + '» ' + completeBadge + '</div>'
        +     '<div style="font-size:.72rem;opacity:.9;margin-top:2px;">📅 ' + toFa(tsToJalaliDate(p.createdAt)) + ' — ' + toFa(tsToJalaliTime(p.createdAt)) + '</div>'
        +   '</div>'
        +   '<button type="button" class="psm-detail-btn" data-action="open-detail" data-id="' + pid + '" style="background:#fff;color:#059669;border:none;padding:8px 14px;border-radius:10px;font-family:inherit;font-weight:800;font-size:.82rem;cursor:pointer;flex-shrink:0">' + (isComplete ? '✏️ ویرایش' : '📝 تکمیل جزئیات') + '</button>'
        + '</div>'
        + '<div style="padding:14px;">'
        +   '<details style="margin-bottom:10px;">'
        +     '<summary style="cursor:pointer;font-size:.8rem;font-weight:700;color:var(--primary-dark);padding:4px 0;user-select:none;">📄 متن پیامک</summary>'
        +     '<div style="background:var(--card-alt);padding:10px;border-radius:8px;font-size:.75rem;margin-top:6px;direction:rtl;white-space:pre-wrap;word-break:break-word;border:1px solid var(--border);max-height:120px;overflow-y:auto;">' + esc(p.raw) + '</div>'
        +   '</details>'
        +   '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;background:var(--card-alt);padding:12px;border-radius:10px;border:1px solid var(--border);font-size:.85rem;">'
        +     '<div><b>💰 مبلغ:</b> ' + formatMoney(liveAmt) + ' ریال</div>'
        +     '<div><b>' + dirLabel + '</b></div>'
        +     '<div style="grid-column:1/-1;"><b>🏦 حساب:</b> ' + esc(accountLabel) + '</div>'
        +     '<div style="grid-column:1/-1;"><b>📅 تاریخ:</b> ' + toFa(date) + '</div>'
        +     (s.counterAccount ? '<div style="grid-column:1/-1;color:#059669;"><b>🎯 معین طرف مقابل:</b> ' + esc(getAccountLabel(s.counterAccount, DB.load('accounts', []))) + '</div>' : '')
        +   '</div>'
        + '</div>'
        + '<div style="padding:12px 14px;background:var(--card-alt);border-top:1px solid var(--border);display:flex;gap:8px;">'
        +   '<button class="psm-btn-primary" data-action="save-with-voucher" data-id="' + pid + '" style="flex:1;font-size:.95rem;padding:12px;background:linear-gradient(135deg,#10b981,#059669);">✅ تأیید و ساخت سند</button>'
        +   '<button class="psm-btn-danger" data-action="drop" data-id="' + pid + '" title="حذف">🗑</button>'
        + '</div>'
        + '</div>';
}

function _buildUnmatchedCardHtml(p, s) {
    var pid = p.id;
    var liveDir = detectSmsDirection(p.raw);
    var effectiveDir = liveDir || s.direction || '';
    var liveAmt = extractAmountWithSign(p.raw);
    var clsIn = (effectiveDir === 'in') ? ' active-in' : '';
    var clsOut = (effectiveDir === 'out') ? ' active-out' : '';
    var forcedBadge = p.forced ? '<span class="badge">دستی</span>' : '';
    var meta = '📅 ' + toFa(tsToJalaliDate(p.createdAt)) + ' — ' + toFa(tsToJalaliTime(p.createdAt));
    var voucherDescVal = (typeof s.voucherDesc === 'string') ? s.voucherDesc : '';
    var counterLineDescVal = (typeof s.counterLineDesc === 'string') ? s.counterLineDesc : '';
    var bankLineDescVal = (typeof s.bankLineDesc === 'string') ? s.bankLineDesc : '';
    var isComplete = !!s.detailComplete && !!s.counterAccount;
    var completeBadge = isComplete
        ? '<span style="background:#d1fae5;color:#065f46;padding:2px 8px;border-radius:8px;font-size:.68rem;font-weight:800">✅ تکمیل شد</span>'
        : '<span style="background:#fef3c7;color:#92400e;padding:2px 8px;border-radius:8px;font-size:.68rem;font-weight:800">⏳ تکمیل نشده</span>';

    return '<div class="pending-sms-card psm-new" data-pid="' + pid + '">'
        + '<div class="psm-head">'
        +   '<label style="display:flex;align-items:center;gap:10px;cursor:pointer;flex:1">'
        +     '<input type="checkbox" class="psm-select-cb" data-pid="' + pid + '" style="width:20px;height:20px;accent-color:var(--primary);cursor:pointer">'
        +     '<div style="flex:1">'
        +       '<div class="title">🔔 پیامک جدید' + forcedBadge + ' ' + completeBadge + '</div>'
        +       '<div class="meta">' + esc(meta) + '</div>'
        +     '</div>'
        +   '</label>'
        +   '<button type="button" class="psm-detail-btn" data-action="open-detail" data-id="' + pid + '" style="background:linear-gradient(135deg,#6366f1,#4f46e5);color:#fff;border:none;padding:8px 14px;border-radius:10px;font-family:inherit;font-weight:800;font-size:.82rem;cursor:pointer;flex-shrink:0">' + (isComplete ? '✏️ ویرایش' : '📝 تکمیل جزئیات') + '</button>'
        + '</div>'
        + '<div class="psm-text-wrap">'
        +   '<div class="psm-text-toggle" data-toggle="text"><span>📄 متن پیامک</span><span class="arrow">◀</span></div>'
        +   '<div class="psm-text-body">' + esc(p.raw) + '</div>'
        + '</div>'
        + '<div class="psm-body">'
        +   '<div class="psm-dir-box">'
        +     '<button type="button" class="psm-dir-btn' + clsIn + '" data-dir="in" data-pid="' + pid + '"><span class="icon">📥</span><span class="lbl">واریز</span></button>'
        +     '<button type="button" class="psm-dir-btn' + clsOut + '" data-dir="out" data-pid="' + pid + '"><span class="icon">📤</span><span class="lbl">برداشت</span></button>'
        +   '</div>'
        +   '<input type="hidden" data-field="direction" value="' + effectiveDir + '">'
        +   '<div class="psm-field"><label>💰 مبلغ (ریال)</label>'
        +     '<input type="text" class="amount-input" inputmode="numeric" dir="ltr" data-field="amount" value="' + ((liveAmt.amount || s.amount) ? formatRaw(liveAmt.amount || s.amount) : '') + '">'
        +   '</div>'
        +   '<div class="psm-field"><label>🏦 حساب بانکی</label>'
        +     '<select data-field="account">' + _buildPendingBankOptions(s.linkedAccountId || '') + '</select>'
        +   '</div>'
        +   '<div class="psm-row-2">'
        +     '<div class="psm-field"><label>📅 تاریخ</label>'
        +       '<input type="text" dir="ltr" class="date-picker" data-field="date" value="' + esc(s.date || todayJalaliStr()) + '"></div>'
        +     '<div class="psm-field"><label>📝 شرح سند</label>'
        +       '<input type="text" data-field="voucherDesc" value="' + esc(voucherDescVal) + '"></div>'
        +   '</div>'
        +   '<div class="psm-row-2">'
        +     '<div class="psm-field"><label>📝 شرح قلم (طرف مقابل)</label>'
        +       '<input type="text" data-field="counterLineDesc" value="' + esc(counterLineDescVal) + '"></div>'
        +     '<div class="psm-field"><label>📝 شرح قلم (بانک)</label>'
        +       '<input type="text" data-field="bankLineDesc" value="' + esc(bankLineDescVal) + '"></div>'
        +   '</div>'
        +   '<div class="psm-field"><label>🏷 نام الگو (اختیاری)</label>'
        +     '<input type="text" data-field="label" value="' + esc(suggestLabel(p.raw, s.bankName, effectiveDir)) + '">'
        +   '</div>'
        + '</div>'
        + '<div class="psm-actions">'
        +   '<button class="psm-btn-primary" data-action="save-with-voucher" data-id="' + pid + '">✅ ثبت + ساخت سند</button>'
        +   '<button class="psm-btn-secondary" data-action="save-pattern-only" data-id="' + pid + '">🧠 فقط ثبت الگو</button>'
        +   '<button class="psm-btn-danger" data-action="drop" data-id="' + pid + '">🗑</button>'
        + '</div>'
        + '</div>';
}

function _buildPendingBankOptions(selectedId) {
    var accounts = DB.load('bankAccounts', []);
    var html = '<option value="">— انتخاب —</option>';
    accounts.forEach(function (acc) {
        var sel = (selectedId === acc.id) ? ' selected' : '';
        html += '<option value="' + acc.id + '"' + sel + '>' + esc((acc.bank || '') + ' — ' + (acc.account || '')) + '</option>';
    });
    return html;
}

function renderPendingSmsBox() {
    var boxes = document.querySelectorAll('#pending-sms-list');
    if (boxes.length === 0) return;

    var list = getPendingSms();
    var countEls = document.querySelectorAll('#pending-sms-count');
    countEls.forEach(function(el) { el.textContent = toFa(list.length); });

    var searchEl = document.getElementById('pending-sms-search');
    var q = searchEl ? (searchEl.value || '').trim() : '';

    if (list.length === 0) {
        boxes.forEach(function(box) {
            box.innerHTML = '<div class="widget-empty">📭 پیامک ثبت‌نشده‌ای وجود ندارد.<br><span style="font-size:.72rem;opacity:.8">یک یا چند پیامک را در کادر بالا پیست کن.</span></div>';
        });
        updateSmsBadge();
        _injectSmsActionButtons();
        return;
    }

    var sorted = list.slice().sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
    var shown = 0, html = '';

    for (var i = 0; i < sorted.length; i++) {
        var p = sorted[i];
        if (q) {
            var hay = ((p.raw || '') + ' ' + ((p.suggestion && p.suggestion.description) || '') + ' ' + ((p.suggestion && p.suggestion.bankName) || '') + ' ' + (p.patternLabel || ''));
            if (!(typeof faMatch === 'function' ? faMatch(hay, q) : hay.toLowerCase().indexOf(q.toLowerCase()) !== -1)) continue;
        }
        shown++;
        var s = p.suggestion || {};
        if (p.patternMatchedId) html += _buildMatchedCardHtml(p, s);
        else html += _buildUnmatchedCardHtml(p, s);
    }

    if (shown === 0) html = '<div class="widget-empty">🔍 نتیجه‌ای با این جستجو یافت نشد.</div>';

    boxes.forEach(function(box) {
        box.innerHTML = html;
        if (typeof attachDatePickers === 'function') attachDatePickers();
        bindPendingEventsNew(box);
    });

    updateSmsBadge();
    _injectSmsActionButtons();
    _injectPendingSelectAllBtn();
    /* ✅ v2.7.5 — جعبه پیامک‌های ردشده بالای لیست */
    renderSmsRejectedBox();
}

function bindPendingEventsNew(box) {
    box.querySelectorAll('.psm-text-toggle').forEach(function (t) {
        t.onclick = function () {
            var body = this.nextElementSibling;
            if (!body) return;
            var isOpen = body.classList.toggle('show');
            this.classList.toggle('open', isOpen);
        };
    });
    box.querySelectorAll('.psm-dir-btn').forEach(function (btn) {
        btn.onclick = function () {
            var card = this.closest('.pending-sms-card');
            if (!card) return;
            var dir = this.getAttribute('data-dir');
            card.querySelectorAll('.psm-dir-btn').forEach(function (b) { b.classList.remove('active-in', 'active-out'); });
            this.classList.add(dir === 'in' ? 'active-in' : 'active-out');
            var hidden = card.querySelector('[data-field="direction"]');
            if (hidden) hidden.value = dir;
            var pid = card.getAttribute('data-pid');
            var list = getPendingSms();
            var pending = list.find(function(x) { return x.id === pid; });
            if (pending) {
                if (!pending.suggestion) pending.suggestion = {};
                pending.suggestion.direction = dir;
                savePendingSms(list);
            }
        };
    });
    box.querySelectorAll('[data-field="amount"]').forEach(function (inp) {
        inp.oninput = function () { this.value = normalizeDigits(this.value).replace(/[^\d]/g, ''); };
        inp.onblur = function () {
            var v = Number(normalizeDigits(this.value).replace(/[^\d]/g, '')) || 0;
            this.value = v ? formatRaw(v) : '';
        };
    });
    box.querySelectorAll('[data-action]').forEach(function (btn) {
        btn.onclick = function () {
            var action = this.getAttribute('data-action');
            var pid = this.getAttribute('data-id');
            if (action === 'open-detail') { openPendingSmsDetailModal(pid); return; }
            if (action === 'drop') {
                if (!confirm('این پیامک حذف شود؟')) return;
                removePendingSms(pid); renderPendingSmsBox(); return;
            }
            if (action === 'save-pattern-only') return savePendingAsPattern(pid, false);
            if (action === 'save-with-voucher')  return savePendingAsPattern(pid, true);
        };
    });
}

function openPendingSmsDetailModal(pid) {
    var pending = getPendingSms().find(function (p) { return p.id === pid; });
    if (!pending) { alert('پیامک یافت نشد'); return; }

    var s = pending.suggestion || {};
    var ctx = {
        pid: pid, account: s.counterAccount || '', details: JSON.parse(JSON.stringify(s.counterDetails || {})),
        counterLineDesc: s.counterLineDesc || '', bankLineDesc: s.bankLineDesc || '', voucherDesc: s.voucherDesc || '',
        trackingNumber: s.trackingNumber || '', trackingDate: s.trackingDate || '', date: s.date || todayJalaliStr(),
        time: s.time || '', amount: Number(s.amount) || 0, direction: s.direction || detectSmsDirection(pending.raw) || '',
        bankAccountId: s.linkedAccountId || ''
    };
    window._pmsDetailCtx = ctx;

    var old = document.getElementById('pms-detail-modal'); if (old) old.remove();
    var oldO = document.getElementById('pms-detail-overlay'); if (oldO) oldO.remove();

    var html = ''
        + '<div id="pms-detail-overlay" class="overlay show" style="z-index:99990"></div>'
        + '<div id="pms-detail-modal" class="modal show" style="max-width:680px;z-index:99995">'
        +   '<div class="modal-head" style="background:linear-gradient(135deg,#6366f1,#4f46e5)">'
        +     '<h2>📝 تکمیل جزئیات سند</h2>'
        +     '<button class="close-btn" id="pms-detail-close" type="button">×</button>'
        +   '</div>'
        +   '<div class="modal-body" style="max-height:75vh;overflow-y:auto" id="pms-detail-body"></div>'
        +   '<div style="padding:12px 20px;border-top:1px solid var(--border);display:flex;gap:8px;justify-content:flex-end">'
        +     '<button class="btn-secondary" id="pms-detail-cancel" type="button">انصراف</button>'
        +     '<button class="btn-primary" id="pms-detail-save" type="button">💾 ذخیره</button>'
        +   '</div>'
        + '</div>';

    document.body.insertAdjacentHTML('beforeend', html);
    renderPendingSmsDetailBody();

    document.getElementById('pms-detail-close').onclick = closePendingSmsDetailModal;
    document.getElementById('pms-detail-cancel').onclick = closePendingSmsDetailModal;
    document.getElementById('pms-detail-overlay').onclick = closePendingSmsDetailModal;
    document.getElementById('pms-detail-save').onclick = function () { savePendingSmsDetail(pid); };

    setTimeout(function () {
        if (typeof attachDatePickers === 'function') attachDatePickers();
        if (typeof refreshStdDescDatalist === 'function') refreshStdDescDatalist();
    }, 100);
}

function renderPendingSmsDetailBody() {
    var ctx = window._pmsDetailCtx;
    if (!ctx) return;
    var box = document.getElementById('pms-detail-body');
    if (!box) return;

    var accounts = DB.load('accounts', []);
    var leaves = accounts.filter(function (a) { return !accounts.some(function (x) { return x.parent === a.id; }); });
    var accItems = leaves.map(function (a) { return { value: a.id, text: getAccountLabel(a.id, accounts) }; });

    var html = '';
    var pending = getPendingSms().find(function (p) { return p.id === ctx.pid; });
    if (pending) {
        html += '<details style="margin-bottom:12px"><summary style="cursor:pointer;font-size:.8rem;color:var(--primary-dark);font-weight:700;padding:6px 0">📄 متن اصلی پیامک</summary>'
             +  '<div style="background:var(--card-alt);padding:10px;border-radius:8px;font-size:.75rem;margin-top:6px;direction:rtl;white-space:pre-wrap;border:1px solid var(--border);max-height:100px;overflow-y:auto">' + esc(pending.raw) + '</div></details>';
    }

    html += '<div class="field"><label>جهت تراکنش</label>'
         +  '<div style="display:flex;gap:8px">'
         +    '<button type="button" class="pms-dir-btn2" data-dir2="in" style="flex:1;padding:12px;border:2px solid ' + (ctx.direction === 'in' ? '#059669' : 'var(--border)') + ';border-radius:10px;background:' + (ctx.direction === 'in' ? '#d1fae5' : '#fff') + ';font-family:inherit;font-weight:800;cursor:pointer;color:' + (ctx.direction === 'in' ? '#065f46' : 'inherit') + '">📥 واریز</button>'
         +    '<button type="button" class="pms-dir-btn2" data-dir2="out" style="flex:1;padding:12px;border:2px solid ' + (ctx.direction === 'out' ? '#dc2626' : 'var(--border)') + ';border-radius:10px;background:' + (ctx.direction === 'out' ? '#fee2e2' : '#fff') + ';font-family:inherit;font-weight:800;cursor:pointer;color:' + (ctx.direction === 'out' ? '#991b1b' : 'inherit') + '">📤 برداشت</button>'
         +  '</div></div>';

    html += '<div class="grid-2">'
         +    '<div class="field"><label>مبلغ (ریال)</label><input type="text" id="pms-d-amount" inputmode="numeric" dir="ltr" value="' + (ctx.amount ? formatRaw(ctx.amount) : '') + '" style="text-align:center;font-weight:800"></div>'
         +    '<div class="field"><label>حساب بانکی</label><select id="pms-d-bank">' + _buildPendingBankOptions(ctx.bankAccountId) + '</select></div>'
         +  '</div>';

    html += '<div class="grid-2">'
         +    '<div class="field"><label>تاریخ</label><input type="text" id="pms-d-date" class="date-picker" dir="ltr" value="' + esc(ctx.date) + '"></div>'
         +    '<div class="field"><label>ساعت</label><input type="text" id="pms-d-time" dir="ltr" placeholder="HH:MM" value="' + esc(ctx.time) + '" style="text-align:center;font-family:monospace"></div>'
         +  '</div>';

    html += '<div class="field" style="padding:12px;background:#eef2ff;border:1.5px solid #818cf8;border-radius:12px">'
         +    '<label style="color:#3730a3;font-weight:900;font-size:.88rem;margin-bottom:8px">🎯 حساب معین طرف مقابل * <span style="font-size:.72rem;font-weight:600;color:#64748b">(طرف بدهکار/بستانکار سند)</span></label>'
         +    '<div id="pms-d-account-wrap"></div>'
         +  '</div>';

    html += '<div id="pms-d-details-wrap"></div>';

    html += '<div style="margin-top:12px">'
         +    _smsBuildDescField({ id: 'pms-d-counterdesc', value: ctx.counterLineDesc, label: '📝 شرح قلم (طرف مقابل) *', placeholder: 'مثلاً: خرید ملزومات' })
         +    _smsBuildDescField({ id: 'pms-d-bankdesc', value: ctx.bankLineDesc, label: '📝 شرح قلم (حساب بانک)', placeholder: 'مثلاً: برداشت از بانک ملی' })
         +  '</div>';

    html += _smsBuildDescField({ id: 'pms-d-voucherdesc', value: ctx.voucherDesc, label: '📝 شرح سند (بالای سند)', placeholder: 'مثلاً: هزینه‌های جاری' });

    html += '<div class="grid-2">'
         +    '<div class="field"><label>شماره پیگیری</label><input type="text" id="pms-d-tracking" dir="ltr" value="' + esc(ctx.trackingNumber) + '" placeholder="اختیاری"></div>'
         +    '<div class="field"><label>تاریخ پیگیری</label><input type="text" id="pms-d-trackingdate" class="date-picker" dir="ltr" value="' + esc(ctx.trackingDate) + '"></div>'
         +  '</div>';

    box.innerHTML = html;

    setTimeout(function () {
        _renderPmsAccountSearchable(accItems);
        _renderPmsDetailsSearchable(accounts);
        if (typeof attachDatePickers === 'function') attachDatePickers();
    }, 50);

    box.querySelectorAll('.pms-dir-btn2').forEach(function (btn) {
        btn.onclick = function () {
            ctx.direction = this.getAttribute('data-dir2');
            renderPendingSmsDetailBody();
        };
    });

    var amtInp = document.getElementById('pms-d-amount');
    if (amtInp) {
        amtInp.addEventListener('input', function () { var v = normalizeDigits(this.value).replace(/[^\d]/g, ''); this.value = v; ctx.amount = Number(v) || 0; });
        amtInp.addEventListener('blur', function () { var v = Number(normalizeDigits(this.value).replace(/[^\d]/g, '')) || 0; this.value = v ? formatRaw(v) : ''; ctx.amount = v; });
    }

    var bankSel = document.getElementById('pms-d-bank'); if (bankSel) bankSel.onchange = function () { ctx.bankAccountId = this.value; };
    var dInp = document.getElementById('pms-d-date'); if (dInp) dInp.addEventListener('input', function () { ctx.date = normalizeDigits(this.value); });
    var tInp = document.getElementById('pms-d-time'); if (tInp) tInp.addEventListener('input', function () { ctx.time = this.value; });
    var cInp = document.getElementById('pms-d-counterdesc'); if (cInp) cInp.addEventListener('input', function () { ctx.counterLineDesc = this.value; });
    var bInp = document.getElementById('pms-d-bankdesc'); if (bInp) bInp.addEventListener('input', function () { ctx.bankLineDesc = this.value; });
    var vInp = document.getElementById('pms-d-voucherdesc'); if (vInp) vInp.addEventListener('input', function () { ctx.voucherDesc = this.value; });
    var trInp = document.getElementById('pms-d-tracking'); if (trInp) trInp.addEventListener('input', function () { ctx.trackingNumber = this.value; });
    var trdInp = document.getElementById('pms-d-trackingdate'); if (trdInp) trdInp.addEventListener('input', function () { ctx.trackingDate = normalizeDigits(this.value); });
}

function _renderPmsAccountSearchable(accItems) {
    var wrap = document.getElementById('pms-d-account-wrap');
    if (!wrap) return;
    wrap.innerHTML = '';
    var ctx = window._pmsDetailCtx;

    if (typeof createSearchableSelect === 'function') {
        wrap.appendChild(createSearchableSelect(accItems, ctx.account, '— انتخاب معین —', function (val) {
            ctx.account = val; ctx.details = {};
            _renderPmsDetailsSearchable(DB.load('accounts', []));
        }));
    } else {
        var nativeSel = document.createElement('select');
        nativeSel.innerHTML = '<option value="">— انتخاب معین —</option>';
        accItems.forEach(function (it) {
            var o = document.createElement('option'); o.value = it.value; o.textContent = it.text;
            if (it.value === ctx.account) o.selected = true;
            nativeSel.appendChild(o);
        });
        nativeSel.style.cssText = 'width:100%;padding:11px;border:1.5px solid var(--border);border-radius:10px;font-family:inherit';
        nativeSel.addEventListener('change', function () { ctx.account = this.value; ctx.details = {}; _renderPmsDetailsSearchable(DB.load('accounts', [])); });
        wrap.appendChild(nativeSel);
    }
}

function _renderPmsDetailsSearchable(accounts) {
    var wrap = document.getElementById('pms-d-details-wrap');
    if (!wrap) return;
    wrap.innerHTML = '';
    var ctx = window._pmsDetailCtx;
    if (!ctx || !ctx.account) return;

    var acc = accounts.find(function (a) { return a.id === ctx.account; });
    if (!acc || !acc.links || acc.links.length === 0) return;

    var uniqueLinks = [];
    acc.links.forEach(function (lt) { if (uniqueLinks.indexOf(lt) === -1) uniqueLinks.push(lt); });
    var combined = [];
    uniqueLinks.forEach(function (lt) {
        getLinkedItems(lt).forEach(function (it) { combined.push({ value: lt + '::' + it.id, text: linkTypeName(lt) + ': ' + getLinkedItemLabel(lt, it) }); });
    });
    if (combined.length === 0) return;

    var curVal = null;
    uniqueLinks.forEach(function (lt) { if (ctx.details[lt]) curVal = lt + '::' + ctx.details[lt]; });

    var fieldDiv = document.createElement('div');
    fieldDiv.className = 'field';
    var lbl = document.createElement('label');
    lbl.textContent = '🏷 تفصیلی (' + uniqueLinks.map(linkTypeName).join(' / ') + ')';
    fieldDiv.appendChild(lbl);

    if (typeof createSearchableSelect === 'function') {
        fieldDiv.appendChild(createSearchableSelect(combined, curVal, '— انتخاب تفصیلی —', function (val) {
            ctx.details = {};
            if (val) { var parts = val.split('::'); ctx.details[parts[0]] = parts[1]; }
        }));
    } else {
        var nativeSel = document.createElement('select');
        nativeSel.innerHTML = '<option value="">— انتخاب تفصیلی —</option>';
        combined.forEach(function (it) {
            var o = document.createElement('option'); o.value = it.value; o.textContent = it.text;
            if (it.value === curVal) o.selected = true;
            nativeSel.appendChild(o);
        });
        nativeSel.style.cssText = 'width:100%;padding:11px;border:1.5px solid var(--border);border-radius:10px;font-family:inherit';
        nativeSel.addEventListener('change', function () { ctx.details = {}; if (this.value) { var parts = this.value.split('::'); ctx.details[parts[0]] = parts[1]; } });
        fieldDiv.appendChild(nativeSel);
    }
    wrap.appendChild(fieldDiv);
}

function savePendingSmsDetail(pid) {
    var ctx = window._pmsDetailCtx;
    if (!ctx) return;
    if (!ctx.amount || ctx.amount <= 0) { alert('⚠️ مبلغ را وارد کنید'); return; }
    if (!ctx.direction) { alert('⚠️ جهت تراکنش را انتخاب کنید'); return; }
    if (!ctx.account) { alert('⚠️ حساب معین طرف مقابل را انتخاب کنید'); return; }

    var list = getPendingSms();
    var pending = list.find(function (p) { return p.id === pid; });
    if (!pending) { alert('پیامک یافت نشد'); return; }

    if (!pending.suggestion) pending.suggestion = {};
    pending.suggestion.counterAccount = ctx.account;
    pending.suggestion.counterDetails = JSON.parse(JSON.stringify(ctx.details));
    pending.suggestion.counterLineDesc = ctx.counterLineDesc;
    pending.suggestion.bankLineDesc = ctx.bankLineDesc;
    pending.suggestion.voucherDesc = ctx.voucherDesc;
    pending.suggestion.trackingNumber = ctx.trackingNumber;
    pending.suggestion.trackingDate = ctx.trackingDate;
    pending.suggestion.date = ctx.date;
    pending.suggestion.time = ctx.time;
    pending.suggestion.amount = ctx.amount;
    pending.suggestion.direction = ctx.direction;
    pending.suggestion.linkedAccountId = ctx.bankAccountId;
    pending.suggestion.detailComplete = true;

    /* ✅ v2.8.0 — زمان ویرایش جزئیات برای مقایسهٔ تازگی با الگو ذخیره می‌شود */
    pending.suggestion.editedAt = Date.now();
    savePendingSms(list);

    /* ✅ v2.8.0 — رفع «فهرست الگوها مقدار کهنه نشان می‌دهد»: اگر پیامک با الگو
       تطبیق خورده باشد، معین/شرح‌های تازه همان لحظه روی خودِ الگو هم اعمال
       و فهرست الگوها دوباره رندر می‌شود (قبلاً فقط پیشنهادِ پیامک به‌روز می‌شد). */
    var patSynced = false;
    try {
        if (pending.patternMatchedId) {
            var allPats = loadSmsPatterns();
            var pat = allPats.find(function (p2) { return p2.id === pending.patternMatchedId; });
            if (pat) {
                pat.counterAccount  = ctx.account;
                pat.counterDetails  = JSON.parse(JSON.stringify(ctx.details || {}));
                pat.counterLineDesc = ctx.counterLineDesc;
                pat.bankLineDesc    = ctx.bankLineDesc;
                pat.voucherDesc     = ctx.voucherDesc;
                pat.lastEdited      = Date.now();
                saveSmsPatterns(allPats);
                patSynced = true;
            }
        }
    } catch (ePatSync) { console.warn('[sms] pattern sync on detail save failed', ePatSync); }

    closePendingSmsDetailModal();
    renderPendingSmsBox();
    if (patSynced && typeof renderSmsPatternsTab === 'function') renderSmsPatternsTab();
    showToast(patSynced ? '✅ جزئیات و الگوی مرتبط به‌روز شد — آماده صدور سند' : '✅ جزئیات ذخیره شد — آماده صدور سند');
}

function closePendingSmsDetailModal() {
    var m = document.getElementById('pms-detail-modal'); if (m) m.remove();
    var o = document.getElementById('pms-detail-overlay'); if (o) o.remove();
    window._pmsDetailCtx = null;
}

function savePendingAsPattern(pid, withVoucher, opts) {
    var card = document.querySelector('.pending-sms-card[data-pid="' + pid + '"]');
    var pending = getPendingSms().find(function (p) { return p.id === pid; });
    if (!pending) return;

    var accountId = '', amountStr = '', dirHidden = '', dateStr = '';
    var voucherDesc = '', counterLineDesc = '', bankLineDesc = '', labelStr = '';
    var s = pending.suggestion || {};

    if (card) {
        amountStr = (card.querySelector('[data-field="amount"]') || {}).value || '';
        dirHidden = (card.querySelector('[data-field="direction"]') || {}).value || '';
        accountId = (card.querySelector('[data-field="account"]') || {}).value || '';
        dateStr = (card.querySelector('[data-field="date"]') || {}).value || '';
        voucherDesc = (card.querySelector('[data-field="voucherDesc"]') || {}).value || '';
        counterLineDesc = (card.querySelector('[data-field="counterLineDesc"]') || {}).value || '';
        bankLineDesc = (card.querySelector('[data-field="bankLineDesc"]') || {}).value || '';
        labelStr = (card.querySelector('[data-field="label"]') || {}).value || '';
    }
    if (!accountId) accountId = s.linkedAccountId || '';

    var amount = Number(normalizeDigits(amountStr).replace(/[^\d]/g, '')) || Number(s.amount) || 0;
    var direction = dirHidden || s.direction || '';
    if (!amount)    { alert('⚠️ مبلغ را وارد کنید.'); return; }
    if (!direction) { alert('⚠️ واریز یا برداشت را انتخاب کنید.'); return; }
    if (withVoucher && !accountId) { alert('⚠️ برای ساخت سند، حساب بانکی را انتخاب کنید.'); return; }

    if (pending.patternMatchedId) {
        var allPatterns = loadSmsPatterns();
        var matched = allPatterns.find(function (p2) { return p2.id === pending.patternMatchedId; });
        if (matched) {
            if (labelStr.trim()) matched.label = labelStr.trim();
            matched.direction = direction;
            matched.linkedAccountId = accountId;
            /* ✅ v2.8.0 — شرح‌ها/معینِ الگو فقط وقتی از جزئیاتِ پیامک تازه‌ترند
               بازنویسی می‌شوند تا ویرایش‌های مستقیم الگو (تب الگوها) برنگردند */
            var sNewer = (s.editedAt || pending.createdAt || 0) >= (matched.lastEdited || 0);
            if (sNewer) {
                matched.voucherDesc = voucherDesc.trim() || s.voucherDesc || matched.voucherDesc || '';
                matched.counterLineDesc = counterLineDesc.trim() || s.counterLineDesc || matched.counterLineDesc || '';
                matched.bankLineDesc = bankLineDesc.trim() || s.bankLineDesc || matched.bankLineDesc || '';
                if (s.counterAccount) {
                    matched.counterAccount = s.counterAccount;
                    matched.counterDetails = JSON.parse(JSON.stringify(s.counterDetails || {}));
                }
            } else {
                if (voucherDesc.trim())     matched.voucherDesc = voucherDesc.trim();
                if (counterLineDesc.trim()) matched.counterLineDesc = counterLineDesc.trim();
                if (bankLineDesc.trim())    matched.bankLineDesc = bankLineDesc.trim();
            }
            matched.lastUsed = Date.now();
            matched.uses = (matched.uses || 0) + 1;
            /* ✅ v2.7.5 — اگر پیامک از سرشمارهٔ ثبت‌نشده‌ای آمده، به همین الگو ضمیمه شود */
            if (pending.sender) {
                if (!Array.isArray(matched.senders)) matched.senders = [];
                if (matched.senders.indexOf(pending.sender) === -1) matched.senders.push(pending.sender);
            }
            saveSmsPatterns(allPatterns);
        }
    } else if (labelStr.trim()) {
        var built2 = buildSmsPattern(pending.raw);
        var amountSlot2 = null;
        for (var slot2 in built2.mapping) {
            var numVal2 = Number(String(built2.mapping[slot2]).replace(/[^\d]/g, ''));
            if (numVal2 === amount) { amountSlot2 = parseInt(slot2.slice(1), 10); break; }
        }
        addSmsPattern({
            raw: pending.raw, key: built2.key, tokens: built2.tokens, mapping: built2.mapping,
            slots: { amount: amountSlot2 }, label: labelStr.trim(), direction: direction,
            linkedAccountId: accountId, voucherDesc: voucherDesc.trim(),
            counterLineDesc: counterLineDesc.trim(), bankLineDesc: bankLineDesc.trim(),
            counterAccount: s.counterAccount || '', counterDetails: s.counterDetails || {},
            /* ✅ v2.7.5 — سرشمارهٔ فرستندهٔ همین پیامک هم با الگو ذخیره می‌شود */
            senders: (pending.sender ? [pending.sender] : [])
        });
    }

    if (withVoucher) {
        var inbox = getSmsInbox();
        var parsed = parseBankSms(pending.raw);
        var inboxItem = {
            id: uid(), rawText: pending.raw, source: pending.source, receivedAt: pending.createdAt || Date.now(),
            parsed: {
                amount: amount, direction: direction, balance: parsed.balance, bankName: parsed.bankName,
                matchedAccountId: accountId,
                matchedAccountTitle: (function () {
                    var acc = DB.load('bankAccounts', []).find(function (b) { return b.id === accountId; });
                    return acc ? ((acc.bank || '') + ' - ' + (acc.account || '')) : '';
                })(),
                matchedField: '', accountCandidates: parsed.accountCandidates
            },
            status: 'converted', voucherId: ''
        };
        inbox.unshift(inboxItem);

        var voucherResult = _createVoucherSmart({
            bankAccountId: accountId, amount: amount, direction: direction,
            date: normalizeDigits(dateStr).trim() || s.date || todayJalaliStr(), time: s.time || '',
            voucherDesc: voucherDesc.trim() || s.voucherDesc || '',
            counterLineDesc: counterLineDesc.trim() || s.counterLineDesc || '',
            bankLineDesc: bankLineDesc.trim() || s.bankLineDesc || '',
            counterAccount: s.counterAccount || '', counterDetails: s.counterDetails || {},
            trackingNumber: s.trackingNumber || '', trackingDate: s.trackingDate || ''
        }, opts);

        if (voucherResult && voucherResult.voucher) inboxItem.voucherId = voucherResult.voucher.id;
        saveSmsInbox(inbox);
    }

    removePendingSms(pid);
    renderPendingSmsBox(); renderSmsInbox(); renderSmsPatternsTab(); updateSmsBadge();

    if (!withVoucher) { showToast('🧠 الگو ثبت شد (پیامک از لیست انتظار حذف شد)', 3500); return; }

    var wasApproved = true;
    try {
        var lastV = DB.load('vouchers', []).slice(-1)[0];
        if (lastV && lastV.status === 'draft') wasApproved = false;
    } catch (e) {}

    if (!wasApproved) showToast('📝 سند به‌عنوان پیش‌نویس باز شد — لطفاً تکمیل و تأیید کنید', 4000);
    else showToast('✅ سند تأیید شد');
}

function _tryCreateApprovedVoucher(voucher) {
    try {
        if (typeof getVoucherIssues === 'function') {
            var issues = getVoucherIssues(voucher);
            if (issues.length === 0) { voucher.status = 'approved'; return { approved: true, voucher: voucher }; }
            voucher.status = 'draft';
            return { approved: false, voucher: voucher, issues: issues };
        }
    } catch (e) {}
    voucher.status = 'draft';
    return { approved: false, voucher: voucher };
}

function _createVoucherSmart(data, opts) {
    var bankMoein = getBankMoeinId();
    if (!bankMoein) { alert('⚠️ معین بانک تعریف نشده.'); return null; }

    var alwaysEdit = !!(opts && opts.alwaysEdit); /* ✅ v2.8.16 — همیشه صفحهٔ صدور سند باز شود (ثبت از نوتیف) */

    var bankDetail = data.bankAccountId ? { bank: data.bankAccountId } : {};
    var lines = [];
    var vDesc = (typeof data.voucherDesc === 'string') ? data.voucherDesc : '';
    var cDesc = (typeof data.counterLineDesc === 'string') ? data.counterLineDesc : vDesc;
    var bDesc = (typeof data.bankLineDesc === 'string') ? data.bankLineDesc : vDesc;
    var counterAccount = data.counterAccount || '';
    var counterDetails = data.counterDetails || {};

    if (data.direction === 'out') {
        lines.push({ id: uid(), account: counterAccount, details: JSON.parse(JSON.stringify(counterDetails)), debit: data.amount, credit: 0, description: cDesc, trackingNumber: data.trackingNumber || '', trackingDate: data.trackingDate || '' });
        lines.push({ id: uid(), account: bankMoein, details: bankDetail, debit: 0, credit: data.amount, description: bDesc, locked: true });
    } else {
        lines.push({ id: uid(), account: bankMoein, details: bankDetail, debit: data.amount, credit: 0, description: bDesc, locked: true });
        lines.push({ id: uid(), account: counterAccount, details: JSON.parse(JSON.stringify(counterDetails)), debit: 0, credit: data.amount, description: cDesc, trackingNumber: data.trackingNumber || '', trackingDate: data.trackingDate || '' });
    }

    var vl = DB.load('vouchers', []);
    var num = (typeof getNextVoucherNumberForPeriod === 'function') ? getNextVoucherNumberForPeriod(state.activePeriodId || '') : String(vl.length + 1);

    var v = { id: uid(), number: num, date: data.date || todayJalaliStr(), time: data.time || '', type: 'general', periodId: state.activePeriodId || '', desc: vDesc, lines: lines, status: 'draft' };
    var res = _tryCreateApprovedVoucher(v);
    vl.push(v); DB.save('vouchers', vl);
    
    // ✅ FIX v18.5: رفرش ویجت‌ها
    if (typeof updateHomeWidgets === 'function') updateHomeWidgets();

    if (res.approved && !alwaysEdit) setTimeout(function () { goToPage('voucher-list'); }, 100);
    else setTimeout(function () { if (typeof loadVoucherForEdit === 'function') loadVoucherForEdit(v); }, 100);

    return res;
}

function convertMultiplePendingToVoucher() {
    if (window._smsProcessing) return; window._smsProcessing = true;
    try {
        var checked = document.querySelectorAll('.psm-select-cb:checked');
        var uniquePids = [];
        checked.forEach(function(cb) { var pid = cb.getAttribute('data-pid'); if (pid && uniquePids.indexOf(pid) === -1) uniquePids.push(pid); });
        
        if (uniquePids.length === 0) { alert('⚠️ ابتدا یک یا چند پیامک را تیک بزنید.'); return; }

        var bankMoein = getBankMoeinId();
        if (!bankMoein) { alert('⚠️ معین بانک تعریف نشده.'); return; }

        var allPending = getPendingSms();
        var lines = [], usedIds = [], descSet = {}, skippedCount = 0;

        for (var i = 0; i < uniquePids.length; i++) {
            var pid = uniquePids[i];
            var s = allPending.find(function (x) { return x.id === pid; });
            if (!s) continue;

            var card = document.querySelector('.pending-sms-card[data-pid="' + pid + '"]');
            var sug = s.suggestion || {};

            var amountStr = '', dirHidden = '', accountId = '';
            var cLineDescEl = null, bLineDescEl = null, voucherDescEl = null;

            if (card) {
                amountStr = (card.querySelector('[data-field="amount"]') || {}).value || '';
                dirHidden = (card.querySelector('[data-field="direction"]') || {}).value || '';
                accountId = (card.querySelector('[data-field="account"]') || {}).value || '';
                cLineDescEl = card.querySelector('[data-field="counterLineDesc"]');
                bLineDescEl = card.querySelector('[data-field="bankLineDesc"]');
                voucherDescEl = card.querySelector('[data-field="voucherDesc"]');
            }
            if (!accountId) accountId = sug.linkedAccountId || '';

            var amount = Number(normalizeDigits(amountStr).replace(/[^\d]/g, '')) || Number(sug.amount) || 0;
            var direction = dirHidden || sug.direction || detectSmsDirection(s.raw);
            var counterLineDesc = cLineDescEl ? cLineDescEl.value.trim() : (sug.counterLineDesc || '');
            var bankLineDesc = bLineDescEl ? bLineDescEl.value.trim() : (sug.bankLineDesc || '');
            var voucherDesc = voucherDescEl ? voucherDescEl.value.trim() : (sug.voucherDesc || '');
            var counterAccount = sug.counterAccount || '';
            var counterDetails = sug.counterDetails || {};

            if (!amount) { skippedCount++; continue; }
            if (!direction) direction = detectSmsDirection(s.raw);
            if (!direction) { skippedCount++; continue; }

            var bankDetail = accountId ? { bank: accountId } : {};

            if (direction === 'out') {
                lines.push({ id: uid(), account: counterAccount, details: JSON.parse(JSON.stringify(counterDetails)), debit: amount, credit: 0, description: counterLineDesc, trackingNumber: sug.trackingNumber || '', trackingDate: sug.trackingDate || '' });
                lines.push({ id: uid(), account: bankMoein, details: bankDetail, debit: 0, credit: amount, description: bankLineDesc, locked: true });
            } else {
                lines.push({ id: uid(), account: bankMoein, details: bankDetail, debit: amount, credit: 0, description: bankLineDesc, locked: true });
                lines.push({ id: uid(), account: counterAccount, details: JSON.parse(JSON.stringify(counterDetails)), debit: 0, credit: amount, description: counterLineDesc, trackingNumber: sug.trackingNumber || '', trackingDate: sug.trackingDate || '' });
            }

            if (voucherDesc) descSet[voucherDesc] = true;
            usedIds.push(pid);
        }

        if (lines.length === 0) { alert('⚠️ هیچ‌کدام قابل تبدیل نیستند.'); return; }

        var descArr = Object.keys(descSet);
        var voucherDescFinal = descArr.length > 0 ? descArr.join(' - ') : '';

        var vl = DB.load('vouchers', []);
        var num = (typeof getNextVoucherNumberForPeriod === 'function') ? getNextVoucherNumberForPeriod(state.activePeriodId || '') : String(vl.length + 1);

        var v = { id: uid(), number: num, date: todayJalaliStr(), type: 'general', periodId: state.activePeriodId || '', desc: voucherDescFinal, lines: lines, status: 'draft' };
        var res = _tryCreateApprovedVoucher(v);
        vl.push(v); DB.save('vouchers', vl);
        
        // ✅ FIX v18.5: رفرش ویجت‌ها
        if (typeof updateHomeWidgets === 'function') updateHomeWidgets();

        var inbox = getSmsInbox();
        usedIds.forEach(function (pid) {
            var p = allPending.find(function (x) { return x.id === pid; });
            if (!p) return;
            var parsed = parseBankSms(p.raw);
            inbox.unshift({
                id: uid(), rawText: p.raw, source: p.source, receivedAt: p.createdAt || Date.now(),
                parsed: { amount: parsed.amount, direction: parsed.direction, balance: parsed.balance, bankName: parsed.bankName, matchedAccountId: parsed.matchedAccount ? parsed.matchedAccount.id : '', matchedAccountTitle: parsed.matchedAccount ? ((parsed.matchedAccount.bank || '') + ' - ' + (parsed.matchedAccount.account || '')) : '', matchedField: parsed.matchedField || '', accountCandidates: parsed.accountCandidates },
                status: 'converted', voucherId: v.id
            });
        });
        saveSmsInbox(inbox);
        savePendingSms(allPending.filter(function (p) { return usedIds.indexOf(p.id) === -1; }));
        renderPendingSmsBox(); renderSmsInbox(); updateSmsBadge();

        var msg = '✅ سند تجمیعی ' + (res.approved ? 'تأیید' : 'پیش‌نویس') + ' ساخته شد — ' + toFa(usedIds.length) + ' پیامک';
        if (skippedCount > 0) msg += '\n⚠️ ' + toFa(skippedCount) + ' پیامک رد شد.';
        alert(msg);

        if (res.approved) setTimeout(function () { goToPage('voucher-list'); }, 200);
        else setTimeout(function () { if (typeof loadVoucherForEdit === 'function') loadVoucherForEdit(v); }, 200);
    } finally { window._smsProcessing = false; }
}

function convertSelectedPendingToIndividualVouchers() {
    if (window._smsProcessing) return; window._smsProcessing = true;
    try {
        var checked = document.querySelectorAll('.psm-select-cb:checked');
        var uniquePids = [];
        checked.forEach(function(cb) { var pid = cb.getAttribute('data-pid'); if (pid && uniquePids.indexOf(pid) === -1) uniquePids.push(pid); });

        if (uniquePids.length === 0) { alert('⚠️ ابتدا یک یا چند پیامک را تیک بزنید.'); return; }
        if (!confirm('برای هر ' + toFa(uniquePids.length) + ' پیامک، یک سند جداگانه ساخته می‌شود. ادامه؟')) return;

        var bankMoein = getBankMoeinId();
        if (!bankMoein) { alert('⚠️ معین بانک تعریف نشده.'); return; }

        var allPending = getPendingSms();
        var vl = DB.load('vouchers', []);
        var inbox = getSmsInbox();
        var activePeriodId = state.activePeriodId || '';
        var usedIds = [];
        var created = 0, approvedCount = 0, draftCount = 0, skipped = 0;

        for (var i = 0; i < uniquePids.length; i++) {
            var pid = uniquePids[i];
            var s = allPending.find(function (x) { return x.id === pid; });
            if (!s) continue;

            var card = document.querySelector('.pending-sms-card[data-pid="' + pid + '"]');
            var sug = s.suggestion || {};

            var amountStr = '', dirHidden = '', accountId = '';
            var cDescEl = null, bDescEl = null, vDescEl = null, dateEl = null;
            if (card) {
                amountStr = (card.querySelector('[data-field="amount"]') || {}).value || '';
                dirHidden = (card.querySelector('[data-field="direction"]') || {}).value || '';
                accountId = (card.querySelector('[data-field="account"]') || {}).value || '';
                cDescEl = card.querySelector('[data-field="counterLineDesc"]');
                bDescEl = card.querySelector('[data-field="bankLineDesc"]');
                vDescEl = card.querySelector('[data-field="voucherDesc"]');
                dateEl = card.querySelector('[data-field="date"]');
            }
            if (!accountId) accountId = sug.linkedAccountId || '';

            var amount = Number(normalizeDigits(amountStr).replace(/[^\d]/g, '')) || Number(sug.amount) || 0;
            var direction = dirHidden || sug.direction || detectSmsDirection(s.raw);
            var cDesc = cDescEl ? cDescEl.value.trim() : (sug.counterLineDesc || '');
            var bDesc = bDescEl ? bDescEl.value.trim() : (sug.bankLineDesc || '');
            var vDesc = vDescEl ? vDescEl.value.trim() : (sug.voucherDesc || '');
            var counterAcc = sug.counterAccount || '';
            var counterDetails = sug.counterDetails || {};
            var dateVal = sug.date || todayJalaliStr();
            if (dateEl && dateEl.value) dateVal = normalizeDigits(dateEl.value.trim());

            if (!amount || !direction) { skipped++; continue; }

            var bankDetail = accountId ? { bank: accountId } : {};
            var lines = [];
            if (direction === 'out') {
                lines.push({ id: uid(), account: counterAcc, details: JSON.parse(JSON.stringify(counterDetails)), debit: amount, credit: 0, description: cDesc, trackingNumber: sug.trackingNumber || '', trackingDate: sug.trackingDate || '' });
                lines.push({ id: uid(), account: bankMoein, details: bankDetail, debit: 0, credit: amount, description: bDesc, locked: true });
            } else {
                lines.push({ id: uid(), account: bankMoein, details: bankDetail, debit: amount, credit: 0, description: bDesc, locked: true });
                lines.push({ id: uid(), account: counterAcc, details: JSON.parse(JSON.stringify(counterDetails)), debit: 0, credit: amount, description: cDesc, trackingNumber: sug.trackingNumber || '', trackingDate: sug.trackingDate || '' });
            }

            DB.save('vouchers', vl);
            var num = (typeof getNextVoucherNumberForPeriod === 'function') ? getNextVoucherNumberForPeriod(activePeriodId) : String(vl.length + 1);

            var v = { id: uid(), number: num, date: dateVal, time: sug.time || '', type: 'general', periodId: activePeriodId, desc: vDesc, lines: lines, status: 'draft' };
            var res = _tryCreateApprovedVoucher(v);
            vl.push(v);

            var parsed = parseBankSms(s.raw);
            inbox.unshift({
                id: uid(), rawText: s.raw, source: s.source, receivedAt: s.createdAt || Date.now(),
                parsed: { amount: amount, direction: direction, balance: parsed.balance, bankName: parsed.bankName, matchedAccountId: accountId, matchedAccountTitle: (function () { var acc = DB.load('bankAccounts', []).find(function (b) { return b.id === accountId; }); return acc ? ((acc.bank || '') + ' - ' + (acc.account || '')) : ''; })(), matchedField: '', accountCandidates: parsed.accountCandidates },
                status: 'converted', voucherId: v.id
            });

            usedIds.push(pid); created++;
            if (res.approved) approvedCount++; else draftCount++;
        }

        if (created === 0) { alert('⚠️ هیچ پیامکی قابل تبدیل نبود.\n' + toFa(skipped) + ' پیامک ناقص رد شد.'); return; }

        DB.save('vouchers', vl);
        
        // ✅ FIX v18.5: رفرش ویجت‌ها
        if (typeof updateHomeWidgets === 'function') updateHomeWidgets();
        
        saveSmsInbox(inbox);
        savePendingSms(allPending.filter(function (p) { return usedIds.indexOf(p.id) === -1; }));
        renderPendingSmsBox(); renderSmsInbox(); updateSmsBadge();

        var msg = '✅ ' + toFa(created) + ' سند تکی ساخته شد';
        if (approvedCount > 0) msg += '\n✔ ' + toFa(approvedCount) + ' تأیید';
        if (draftCount > 0) msg += '\n📝 ' + toFa(draftCount) + ' پیش‌نویس';
        if (skipped > 0) msg += '\n⚠️ ' + toFa(skipped) + ' رد شد';
        alert(msg);

        if (created > 0) setTimeout(function () { goToPage('voucher-list'); }, 300);
    } finally { window._smsProcessing = false; }
}

function extractValuesFromPattern(newRaw, pattern) {
    var built = buildSmsPattern(newRaw);
    var result = { amount: 0, direction: '', date: '', time: '', bankAccountId: pattern.linkedAccountId || '', counterAccount: pattern.counterAccount || '', counterDetails: JSON.parse(JSON.stringify(pattern.counterDetails || {})), trackingNumber: '', trackingDate: '' };
    if (pattern.slots && pattern.slots.amount) {
        var rawVal = built.mapping['#' + pattern.slots.amount];
        if (rawVal) result.amount = Number(String(rawVal).replace(/[^\d]/g, '')) || 0;
    }
    if (!result.amount) result.amount = suggestAmount(newRaw);
    result.direction = pattern.direction || detectSmsDirection(newRaw);
    result.date = suggestDate(newRaw);
    result.time = suggestTime(newRaw);
    return result;
}

function handleIncomingSms(text, source, force, sender) {
    var t = String(text || '').trim();
    if (!t) return { ok: false, reason: 'empty' };
    var snd = String(sender || '').trim();

    /* ✅ v2.8.1 — سرشمارهٔ مسدود اول از همه چک می‌شود (بی‌صدا رد) */
    if (snd && isSmsSenderBlocked(snd)) {
        return { ok: false, reason: 'sender-blocked', sender: snd };
    }

    /* ✅ v2.8.1 — سرشمارهٔ ثبت‌شده به isBankSms پاس داده می‌شود تا
       پیامک فرستندهٔ معتبر حتی اگر ساختار متنش کامل نبود، رد نشود */
    if (!isBankSms(t, snd)) return { ok: false, reason: 'not-bank' };

    /* ✅ v2.7.5 — فیلتر سرشماره: وقتی حداقل یک الگو سرشمارهٔ ثبت‌شده دارد،
       فقط پیامک‌های فرستنده‌همان سرشماره‌ها وارد می‌شوند؛ بقیه در
       «ردشده‌ها» نگه داشته می‌شوند تا در صورت بانکی‌بودن، سرشماره‌شان
       به الگو اضافه شود (درخواست کاربر: اول الگو ثبت، بعد تراکنش‌ها)
       ✅ v2.7.6 — تطبیق «نرمال‌شده» به‌جای مقایسهٔ متنی دقیق:
       تفاوت قالب (‎+۹۸ / ۹۸ / ۰ / حروف کوچک‌وبزرگ / نقطه) دیگر باعث
       ردشدنِ سرشمارهٔ ثبت‌شده نمی‌شود (رفع اشکال گزارش‌شده) */
    if (!force && snd) {
        var patterns0 = loadSmsPatterns();
        var anySenderDefined = patterns0.some(function (p) {
            return !p.blocked && Array.isArray(p.senders) && p.senders.length > 0;
        });
        if (anySenderDefined && !smsSenderRegistered(patterns0, snd)) {
            addSmsRejected({ sender: snd, raw: t, source: source || '' });
            return { ok: false, reason: 'sender-not-registered', sender: snd };
        }
    }

    var existingPending = getPendingSms();
    if (existingPending.some(function (p) { return p.raw === t; })) return { ok: false, reason: 'duplicate' };
    /* ✅ v2.7.7 — درخواست کاربر: «پیامک‌های ثبت‌شده را نادیده بگیر».
       متن‌هایی که قبلاً سندشان صادر شده یا در پیامک‌های ثبت‌شده هستند،
       دیگر هیچ‌وقت وارد لیست نمی‌شوند */
    try {
        if (getSmsInbox().some(function (s) { return s.rawText === t; })) return { ok: false, reason: 'duplicate' };
    } catch (eDup) {}

    var m = findMatchingSmsPattern(t);
    var extraData = null;
    var matched = false;

    if (m) {
        matched = true;
        var vals = extractValuesFromPattern(t, m.pattern);
        extraData = {
            patternMatchedId: m.pattern.id, patternLabel: m.pattern.label, amount: vals.amount, direction: vals.direction,
            linkedAccountId: vals.bankAccountId, voucherDesc: (typeof m.pattern.voucherDesc === 'string') ? m.pattern.voucherDesc : '',
            counterLineDesc: (typeof m.pattern.counterLineDesc === 'string') ? m.pattern.counterLineDesc : '',
            bankLineDesc: (typeof m.pattern.bankLineDesc === 'string') ? m.pattern.bankLineDesc : '',
            counterAccount: vals.counterAccount, counterDetails: vals.counterDetails, detailComplete: !!vals.counterAccount
        };
        bumpSmsPatternUsage(m.pattern.id);
    }

    var added = addPendingSms(t, source || 'clipboard', force, extraData, snd);
    if (!added) return { ok: false, reason: 'duplicate' };
    return { ok: true, matched: matched, pattern: m ? m.pattern : null, pending: added };
}

var _lastClipboardText = '';

/* ✅ v2.0.6 — خواندن کلیپ‌بورد با پل نیتیو اندروید (WebView اجازه navigator.clipboard را نمی‌دهد) */
function _nativeReadClipboard() {
    try {
        if (!(window.__PARSIS_NATIVE__ && window.Capacitor && window.Capacitor.Plugins)) return null;
        var P = window.Capacitor.Plugins.Parsis;
        if (P && typeof P.readClipboard === 'function') return P.readClipboard();
        return null;
    } catch (e) { return null; }
}

function _processClipboardText(t, auto) {
    var res = handleMultipleIncomingSms(t, auto ? 'auto' : 'clipboard', false);
    if (res.ok && (res.matched + res.unmatched) > 0) { _lastClipboardText = t; return; }
    if (res.duplicate > 0) { if (!auto) showToast('قبلاً ثبت شده.'); return; }
    if (res.notBank > 0) {
        if (auto) return;
        var preview = t.length > 300 ? t.slice(0, 300) + '…' : t;
        if (confirm('❌ این متن به‌عنوان پیامک بانکی شناسایی نشد.\n\n' + preview + '\n\n«OK» = افزودن به‌عنوان پیامک بانکی')) {
            handleMultipleIncomingSms(t, 'manual', true);
            _lastClipboardText = t;
        }
    }
}

function readClipboardAndAdd(auto) {
    /* ۱) مسیر نیتیو اندروید */
    var native = _nativeReadClipboard();
    if (native) {
        native.then(function (res) {
            var t = String((res && res.text) || '').trim();
            if (!t) { if (!auto) alert('کلیپ‌بورد خالی است.'); return; }
            if (auto && t === _lastClipboardText) return;
            _processClipboardText(t, auto);
        }).catch(function () {
            if (!auto) alert('⛔ خواندن کلیپ‌بورد ناموفق بود. لطفاً پیامک را مستقیماً در کادر متنی پیست (Ctrl+V) کنید.');
        });
        return;
    }
    /* ۲) مسیر مرورگر */
    if (!navigator.clipboard || !navigator.clipboard.readText) {
        if (!auto) alert('⚠️ مرورگر شما از کلیپ‌بورد پشتیبانی نمی‌کند.\nلطفاً پیامک را مستقیماً در کادر متنی پیست (Ctrl+V) کنید.');
        return;
    }
    navigator.clipboard.readText().then(function (text) {
        var t = String(text || '').trim();
        if (!t) { if (!auto) alert('کلیپ‌بورد خالی است.'); return; }
        if (auto && t === _lastClipboardText) return;
        _processClipboardText(t, auto);
    }).catch(function (err) {
        if (!auto) alert('⛔ دسترسی به کلیپ‌بورد داده نشد.\nبرای کارکرد این دکمه، به برنامه اجازه دسترسی به کلیپ‌بورد را بدهید یا از دکمه پیست (Ctrl+V) در کادر متنی استفاده کنید.');
    });
}

function renderSmsInbox() {
    var boxes = document.querySelectorAll('#sms-inbox-list');
    if (boxes.length === 0) return;

    var list = getSmsInbox();
    var countEls = document.querySelectorAll('#sms-inbox-count');
    countEls.forEach(function(el) { el.textContent = toFa(list.length); });

    var searchEl = document.getElementById('sms-inbox-search');
    var statusEl = document.getElementById('sms-inbox-status-filter');
    var q = searchEl ? (searchEl.value || '').trim() : '';
    var statusF = statusEl ? statusEl.value : 'converted';
    if (!statusF) statusF = 'converted';

    if (list.length === 0) {
        boxes.forEach(function(box) { box.innerHTML = '<div class="widget-empty">📭 هنوز پیامکی به سند تبدیل نشده.</div>'; });
        _injectSmsActionButtons();
        return;
    }

    var filtered = list.slice();
    if (statusF) filtered = filtered.filter(function (s) { return s.status === statusF; });
    if (q) {
        filtered = filtered.filter(function (s) {
            var p = s.parsed || {};
            var hay = ((s.rawText || '') + ' ' + (p.bankName || '') + ' ' + (p.matchedAccountTitle || ''));
            return (typeof faMatch === 'function' ? faMatch(hay, q) : hay.toLowerCase().indexOf(q.toLowerCase()) !== -1);
        });
    }

    filtered.sort(function (a, b) { return (b.receivedAt || 0) - (a.receivedAt || 0); });
    if (filtered.length === 0) {
        boxes.forEach(function(box) { box.innerHTML = '<div class="widget-empty">🔍 نتیجه‌ای یافت نشد.</div>'; });
        _injectSmsActionButtons(); return;
    }

    var html = '';
    filtered.forEach(function (s) {
        var p = s.parsed || {};
        var dirLabel, dirClass;
        if (p.direction === 'out') { dirLabel = '🔴 برداشت'; dirClass = 'out'; }
        else if (p.direction === 'in') { dirLabel = '🟢 واریز'; dirClass = 'in'; }
        else { dirLabel = '❓'; dirClass = ''; }

        var statusBadge, statusClass;
        if (s.status === 'converted') { statusBadge = '✓ تبدیل‌شده'; statusClass = 'status-converted'; }
        else if (s.status === 'ignored') { statusBadge = '— نادیده'; statusClass = 'status-ignored'; }
        else { statusBadge = '🔔 در انتظار تبدیل'; statusClass = 'status-new'; }

        var meta = '📅 ' + toFa(tsToJalaliDate(s.receivedAt)) + ' — ' + toFa(tsToJalaliTime(s.receivedAt));

        var parsedHtml = '';
        if (p.bankName) parsedHtml += '<span class="pill">🏦 ' + esc(p.bankName) + '</span>';
        if (p.amount) parsedHtml += '<span class="pill ' + dirClass + '">' + dirLabel + ': ' + formatMoney(p.amount) + ' ' + currencyLabel() + '</span>';
        else parsedHtml += '<span class="pill">' + dirLabel + '</span>';
        if (p.matchedAccountTitle) parsedHtml += '<span class="pill" style="background:#d1fae5;color:#065f46">🎯 ' + esc(p.matchedAccountTitle) + '</span>';

        var canConvert = (s.status === 'new');
        var checkboxHtml = '<input type="checkbox" class="sms-select-cb" data-sid="' + s.id + '" style="width:18px;height:18px;accent-color:var(--primary);cursor:pointer;margin-left:8px" title="انتخاب برای سند تکی/تجمیعی">';

        html += '<div class="sms-item ' + statusClass + '">'
            +  '<div class="sms-item-head"><div style="display:flex;align-items:flex-start;gap:4px">'
            +    checkboxHtml
            +    '<div><div class="title">' + statusBadge + '</div><div class="meta">' + esc(meta) + '</div></div>'
            +  '</div></div>'
            +  '<div class="sms-item-parsed">' + parsedHtml + '</div>'
            +  '<div class="sms-item-text">' + esc(s.rawText) + '</div>'
            +  '<div class="sms-item-actions">'
            +    '<button class="btn-convert" data-action="convert" data-id="' + s.id + '"' + (canConvert ? '' : ' disabled') + '>📝 ساخت سند</button>'
            +    '<button class="btn-ignore" data-action="ignore" data-id="' + s.id + '">🚫</button>'
            +    '<button class="btn-delete" data-action="delete" data-id="' + s.id + '">🗑</button>'
            +  '</div>'
            +  '</div>';
    });

    boxes.forEach(function(box) {
        box.innerHTML = html;
        _injectSmsActionButtons();
        box.querySelectorAll('[data-action]').forEach(function (btn) {
            btn.onclick = function () {
                var action = this.getAttribute('data-action');
                var id = this.getAttribute('data-id');
                if (action === 'convert') {
                    if (typeof convertSmsToVoucher === 'function') { try { convertSmsToVoucher(id); } catch (e) { alert('خطا در ساخت سند:\n' + (e.message || e)); } }
                    return;
                }
                if (action === 'ignore') {
                    var l = getSmsInbox();
                    for (var x = 0; x < l.length; x++) if (l[x].id === id) l[x].status = 'ignored';
                    saveSmsInbox(l); renderSmsInbox(); updateSmsBadge(); return;
                }
                if (action === 'delete') {
                    if (!confirm('این پیامک از صندوق حذف شود؟')) return;
                    var l2 = getSmsInbox().filter(function (x) { return x.id !== id; });
                    saveSmsInbox(l2); renderSmsInbox(); updateSmsBadge(); return;
                }
            };
        });
    });
}

function convertMultipleSmsToVoucher() {
    if (window._smsProcessing) return; window._smsProcessing = true;
    try {
        var checked = document.querySelectorAll('.sms-select-cb:checked');
        var uniqueSids = [];
        checked.forEach(function(cb) { var sid = cb.getAttribute('data-sid'); if (sid && uniqueSids.indexOf(sid) === -1) uniqueSids.push(sid); });
        if (uniqueSids.length === 0) { alert('⚠️ ابتدا یک یا چند پیامک را انتخاب کنید.'); return; }

        var bankMoein = getBankMoeinId();
        if (!bankMoein) { alert('⚠️ معین بانک تعریف نشده.'); return; }

        var allInbox = getSmsInbox();
        var lines = [], usedIds = [], descSet = {}, skipped = 0;

        uniqueSids.forEach(function (sid) {
            var s = allInbox.find(function (x) { return x.id === sid; });
            if (!s) return;
            var p = s.parsed || {};
            var amount = Number(p.amount) || 0;
            var direction = p.direction || '';
            var bankAccId = p.matchedAccountId || '';

            if (!amount) amount = suggestAmount(s.rawText);
            if (!direction) direction = detectSmsDirection(s.rawText);
            if (!amount || !direction) { skipped++; return; }

            var matched = findMatchingSmsPattern(s.rawText);
            var voucherDesc = (matched && typeof matched.pattern.voucherDesc === 'string') ? matched.pattern.voucherDesc : '';
            var cLineDesc = (matched && typeof matched.pattern.counterLineDesc === 'string') ? matched.pattern.counterLineDesc : '';
            var bLineDesc = (matched && typeof matched.pattern.bankLineDesc === 'string') ? matched.pattern.bankLineDesc : '';
            var counterAccount = (matched && matched.pattern.counterAccount) ? matched.pattern.counterAccount : '';
            var counterDetails = (matched && matched.pattern.counterDetails) ? matched.pattern.counterDetails : {};

            var bankDetail = bankAccId ? { bank: bankAccId } : {};

            if (direction === 'out') {
                lines.push({ id: uid(), account: counterAccount, details: JSON.parse(JSON.stringify(counterDetails)), debit: amount, credit: 0, description: cLineDesc });
                lines.push({ id: uid(), account: bankMoein, details: bankDetail, debit: 0, credit: amount, description: bLineDesc, locked: true });
            } else {
                lines.push({ id: uid(), account: bankMoein, details: bankDetail, debit: amount, credit: 0, description: bLineDesc, locked: true });
                lines.push({ id: uid(), account: counterAccount, details: JSON.parse(JSON.stringify(counterDetails)), debit: 0, credit: amount, description: cLineDesc });
            }

            if (voucherDesc) descSet[voucherDesc] = true;
            usedIds.push(sid);
        });

        if (lines.length === 0) { alert('⚠️ هیچ‌کدام قابل تبدیل نیستند.'); return; }
        var descArr = Object.keys(descSet);
        var voucherDescFinal = descArr.length > 0 ? descArr.join(' - ') : '';

        var vl = DB.load('vouchers', []);
        var num = (typeof getNextVoucherNumberForPeriod === 'function') ? getNextVoucherNumberForPeriod(state.activePeriodId || '') : String(vl.length + 1);

        var v = { id: uid(), number: num, date: todayJalaliStr(), type: 'general', periodId: state.activePeriodId || '', desc: voucherDescFinal, lines: lines, status: 'draft' };
        var res = _tryCreateApprovedVoucher(v);
        vl.push(v); DB.save('vouchers', vl);
        
        // ✅ FIX v18.5: رفرش ویجت‌ها
        if (typeof updateHomeWidgets === 'function') updateHomeWidgets();

        var inbox = getSmsInbox();
        for (var i = 0; i < inbox.length; i++) {
            if (usedIds.indexOf(inbox[i].id) !== -1) { inbox[i].status = 'converted'; inbox[i].voucherId = v.id; }
        }
        saveSmsInbox(inbox);
        renderSmsInbox(); updateSmsBadge();

        var msg = '✅ سند تجمیعی ' + (res.approved ? 'تأیید' : 'پیش‌نویس') + ' — ' + toFa(usedIds.length) + ' پیامک';
        if (skipped > 0) msg += '\n⚠️ ' + toFa(skipped) + ' پیامک رد شد.';
        alert(msg);

        if (res.approved) setTimeout(function () { goToPage('voucher-list'); }, 200);
        else setTimeout(function () { if (typeof loadVoucherForEdit === 'function') loadVoucherForEdit(v); }, 200);
    } finally { window._smsProcessing = false; }
}

function convertSelectedInboxToIndividualVouchers() {
    if (window._smsProcessing) return; window._smsProcessing = true;
    try {
        var checked = document.querySelectorAll('.sms-select-cb:checked');
        var uniqueSids = [];
        checked.forEach(function(cb) { var sid = cb.getAttribute('data-sid'); if (sid && uniqueSids.indexOf(sid) === -1) uniqueSids.push(sid); });

        if (uniqueSids.length === 0) { alert('⚠️ ابتدا یک یا چند پیامک را انتخاب کنید.'); return; }
        if (!confirm('برای هر ' + toFa(uniqueSids.length) + ' پیامک، یک سند جداگانه ساخته می‌شود. ادامه؟')) return;

        var bankMoein = getBankMoeinId();
        if (!bankMoein) { alert('⚠️ معین بانک تعریف نشده.'); return; }

        var allInbox = getSmsInbox();
        var vl = DB.load('vouchers', []);
        var activePeriodId = state.activePeriodId || '';
        var created = 0, approvedCount = 0, draftCount = 0, skipped = 0;
        var updatedInbox = false;

        uniqueSids.forEach(function (sid) {
            var s = allInbox.find(function (x) { return x.id === sid; });
            if (!s) return;
            if (s.status !== 'new') { skipped++; return; }

            var p = s.parsed || {};
            var amount = Number(p.amount) || suggestAmount(s.rawText);
            var direction = p.direction || detectSmsDirection(s.rawText);
            var bankAccId = p.matchedAccountId || '';
            if (!amount || !direction) { skipped++; return; }

            var matched = findMatchingSmsPattern(s.rawText);
            var voucherDesc = (matched && typeof matched.pattern.voucherDesc === 'string') ? matched.pattern.voucherDesc : '';
            var cLineDesc = (matched && typeof matched.pattern.counterLineDesc === 'string') ? matched.pattern.counterLineDesc : '';
            var bLineDesc = (matched && typeof matched.pattern.bankLineDesc === 'string') ? matched.pattern.bankLineDesc : '';
            var counterAccount = (matched && matched.pattern.counterAccount) ? matched.pattern.counterAccount : '';
            var counterDetails = (matched && matched.pattern.counterDetails) ? matched.pattern.counterDetails : {};

            var bankDetail = bankAccId ? { bank: bankAccId } : {};
            var lines = [];
            if (direction === 'out') {
                lines.push({ id: uid(), account: counterAccount, details: JSON.parse(JSON.stringify(counterDetails)), debit: amount, credit: 0, description: cLineDesc });
                lines.push({ id: uid(), account: bankMoein, details: bankDetail, debit: 0, credit: amount, description: bLineDesc, locked: true });
            } else {
                lines.push({ id: uid(), account: bankMoein, details: bankDetail, debit: amount, credit: 0, description: bLineDesc, locked: true });
                lines.push({ id: uid(), account: counterAccount, details: JSON.parse(JSON.stringify(counterDetails)), debit: 0, credit: amount, description: cLineDesc });
            }

            DB.save('vouchers', vl);
            var num = (typeof getNextVoucherNumberForPeriod === 'function') ? getNextVoucherNumberForPeriod(activePeriodId) : String(vl.length + 1);

            var v = { id: uid(), number: num, date: todayJalaliStr(), type: 'general', periodId: activePeriodId, desc: voucherDesc, lines: lines, status: 'draft' };
            var res = _tryCreateApprovedVoucher(v);
            vl.push(v);

            s.status = 'converted';
            s.voucherId = v.id;
            updatedInbox = true;
            created++;
            if (res.approved) approvedCount++; else draftCount++;
        });

        if (created === 0) { alert('⚠️ هیچ پیامکی قابل تبدیل نبود.\n' + toFa(skipped) + ' پیامک رد شد.'); return; }

        DB.save('vouchers', vl);
        
        // ✅ FIX v18.5: رفرش ویجت‌ها
        if (typeof updateHomeWidgets === 'function') updateHomeWidgets();
        
        if (updatedInbox) saveSmsInbox(allInbox);
        renderSmsInbox(); updateSmsBadge();

        var msg = '✅ ' + toFa(created) + ' سند تکی ساخته شد';
        if (approvedCount > 0) msg += '\n✔ ' + toFa(approvedCount) + ' تأیید';
        if (draftCount > 0) msg += '\n📝 ' + toFa(draftCount) + ' پیش‌نویس';
        if (skipped > 0) msg += '\n⚠️ ' + toFa(skipped) + ' رد شد';
        alert(msg);

        if (created > 0) setTimeout(function () { goToPage('voucher-list'); }, 300);
    } finally { window._smsProcessing = false; }
}

function renderSmsPatternsTab() {
    var boxes = document.querySelectorAll('#sms-patterns-list');
    if (boxes.length === 0) return;

    var patterns;
    try { patterns = loadSmsPatterns(); } catch (e) { console.error('[renderSmsPatternsTab] loadSmsPatterns failed:', e); return; }

    var countEls = document.querySelectorAll('#sms-patterns-count');
    countEls.forEach(function(el) { el.textContent = toFa(patterns.length); });

    var searchEl = document.getElementById('sms-patterns-search');
    var q = searchEl ? (searchEl.value || '').trim() : '';

    /* ✅ v2.8.0 — جعبهٔ «سرشماره‌های مسدود» به تب اختصاصی خودش منتقل شد (تب «شماره‌های مسدود») */
    if (patterns.length === 0) {
        boxes.forEach(function(box) { box.innerHTML = '<div class="widget-empty">📭 هنوز الگویی ثبت نشده.<br><span style="font-size:.72rem;opacity:.8">با تأیید یک پیامک، الگو ذخیره می‌شود.</span></div>'; });
        return;
    }

    var accounts, allAccounts;
    try { accounts = DB.load('bankAccounts', []) || []; } catch (e) { accounts = []; }
    try { allAccounts = DB.load('accounts', []) || []; } catch (e) { allAccounts = []; }

    var accMap = {}; accounts.forEach(function (a) { accMap[a.id] = a; });
    var sorted = patterns.slice().sort(function (a, b) { if (a.blocked !== b.blocked) return a.blocked ? 1 : -1; return (b.lastUsed || 0) - (a.lastUsed || 0); });

    var shown = 0;
    var html = '<div style="display:grid;gap:12px">';

    for (var i = 0; i < sorted.length; i++) {
        var p = sorted[i];
        try {
            var linkedAcc = accMap[p.linkedAccountId];
            var accLabel = linkedAcc ? ((linkedAcc.bank || '') + ' — ' + (linkedAcc.account || '')) : '— (تعیین نشده)';
            var dirLabel = p.direction === 'out' ? '🔴 برداشت' : p.direction === 'in'  ? '🟢 واریز' : '❔ نامشخص';
            var dirCls = p.direction === 'out' ? 'badge-draft' : p.direction === 'in'  ? 'badge-approved' : '';

            if (q) {
                var hay = ((p.label || '') + ' ' + accLabel + ' ' + (p.voucherDesc || '') + ' ' + (p.counterLineDesc || ''));
                if (!(typeof faMatch === 'function' ? faMatch(hay, q) : hay.toLowerCase().indexOf(q.toLowerCase()) !== -1)) continue;
            }
            shown++;

            var preview = (p.tokens || []).join(' ');
            if (preview.length > 140) preview = preview.slice(0, 140) + '…';
            var blockedBadge = p.blocked ? ' <span style="background:#fee2e2;color:#991b1b;padding:2px 8px;border-radius:8px;font-size:.66rem;font-weight:800">🚫 مسدود</span>' : '';
            var opacity = p.blocked ? 'opacity:.65;' : '';

            var vDescShow = (typeof p.voucherDesc === 'string' && p.voucherDesc !== '') ? esc(p.voucherDesc) : '<span style="color:#cbd5e1;font-style:italic">(خالی)</span>';
            var cDescShow = (typeof p.counterLineDesc === 'string' && p.counterLineDesc !== '') ? esc(p.counterLineDesc) : '<span style="color:#cbd5e1;font-style:italic">(خالی)</span>';
            var bDescShow = (typeof p.bankLineDesc === 'string' && p.bankLineDesc !== '') ? esc(p.bankLineDesc) : '<span style="color:#cbd5e1;font-style:italic">(خالی)</span>';
            var cardKeyShow = p.cardKey || extractCardKey(p.raw || '') || '—';
            var kwList = (p.keywords && p.keywords.length > 0) ? p.keywords : extractKeywords(p.raw || '');
            var kwStr = kwList.length > 0 ? kwList.join(' ، ') : '—';
            var counterAccShow = '—';
            try { counterAccShow = p.counterAccount ? getAccountLabel(p.counterAccount, allAccounts) : '—'; } catch (e) { /* ignore */ }

            html += '<div class="card" style="margin:0;padding:14px;' + opacity + '">'
                + '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;margin-bottom:8px">'
                +   '<div style="flex:1;min-width:0">'
                +     '<div style="font-weight:800;color:var(--primary-dark);font-size:.95rem">' + esc(p.label || 'بدون نام') + blockedBadge + '</div>'
                +     '<div style="font-size:.74rem;color:var(--text-muted);margin-top:4px;display:flex;gap:8px;flex-wrap:wrap"><span>🏦 ' + esc(accLabel) + '</span><span class="badge ' + dirCls + '">' + dirLabel + '</span></div>'
                +   '</div>'
                +   '<div style="display:flex;gap:6px;flex-wrap:wrap">'
                +     '<button type="button" class="sms-pat-edit" data-id="' + p.id + '" onclick="if(window.openEditSmsPattern)window.openEditSmsPattern(this.getAttribute(&quot;data-id&quot;))" style="background:#dbeafe;color:#1e40af;border:none;border-radius:9px;padding:8px 12px;font-family:inherit;font-weight:800;font-size:.8rem;cursor:pointer">✏️ ویرایش</button>'
                +     '<button type="button" class="sms-pat-block" data-pattern-block="' + p.id + '" style="background:' + (p.blocked ? '#d1fae5;color:#065f46' : '#fef3c7;color:#92400e') + ';border:none;border-radius:9px;padding:8px 12px;font-family:inherit;font-weight:800;font-size:.8rem;cursor:pointer">' + (p.blocked ? '✅ رفع' : '🚫 مسدود') + '</button>'
                +     '<button type="button" class="sms-pat-del" data-pattern-del="' + p.id + '" style="background:#fee2e2;color:#dc2626;border:none;border-radius:9px;padding:8px 12px;font-family:inherit;font-weight:800;font-size:.8rem;cursor:pointer">🗑</button>'
                +   '</div>'
                + '</div>'
                + '<div style="background:var(--card-alt);border:1px solid var(--border);border-radius:10px;padding:10px;font-size:.76rem;direction:rtl;line-height:1.8;margin-bottom:8px">'
                +   '<div style="color:var(--text-muted);margin-bottom:4px;font-weight:700">نمونهٔ الگو:</div>'
                +   '<div style="font-family:monospace;direction:rtl;white-space:pre-wrap;word-break:break-word;color:var(--primary-dark)">' + esc(preview) + '</div>'
                +   '<div style="margin-top:6px;padding-top:6px;border-top:1px dashed var(--border);color:var(--text-muted)"><b>شناسه حساب:</b> <span style="font-family:monospace">' + esc(cardKeyShow) + '</span></div>'
                +   '<div style="margin-top:2px;color:var(--text-muted)"><b>کلمات کلیدی:</b> ' + esc(kwStr) + '</div>'
                + '</div>'
                + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;font-size:.78rem">'
                +   '<div style="grid-column:1/-1"><span style="color:var(--text-muted);font-weight:700">شرح سند:</span> ' + vDescShow + '</div>'
                +   '<div><span style="color:var(--text-muted);font-weight:700">شرح قلم (مقابل):</span> ' + cDescShow + '</div>'
                +   '<div><span style="color:var(--text-muted);font-weight:700">شرح قلم (بانک):</span> ' + bDescShow + '</div>'
                +   '<div style="grid-column:1/-1"><span style="color:var(--text-muted);font-weight:700">🎯 معین طرف مقابل:</span> ' + esc(counterAccShow) + '</div>'
                + '</div>'
                + '<div style="display:flex;gap:12px;flex-wrap:wrap;font-size:.72rem;color:var(--text-muted)">'
                +   '<span>📊 ' + toFa(p.uses || 0) + ' بار</span>'
                +   '<span>📅 ' + (p.lastUsed ? toFa(tsToJalaliDate(p.lastUsed)) + ' ' + toFa(tsToJalaliTime(p.lastUsed)) : '—') + '</span>'
                + '</div>'
                + '</div>';
        } catch (perr) { console.warn('[renderSmsPatternsTab] card render failed for', p && p.id, perr); }
    }
    html += '</div>';

    if (shown === 0) html = '<div class="widget-empty">🔍 نتیجه‌ای یافت نشد.</div>';
    boxes.forEach(function(box) { box.innerHTML = html; });
}

/* ✅ v2.8.0 — تب اختصاصی «شماره‌های مسدود» (درخواست کاربر: جدا از تب الگوها) */
function renderSmsBlockedTab() {
    var boxes = document.querySelectorAll('#sms-blocked-list');
    if (boxes.length === 0) return;
    var blocked = getSmsBlockedSenders();
    var html = '<div style="background:#fef2f2;border:1.5px solid #fecaca;border-radius:12px;padding:12px 14px">'
        + '<div style="font-weight:900;color:#991b1b;font-size:.85rem;margin-bottom:6px">🔒 سرشماره‌های مسدود — ' + toFa(blocked.length) + '</div>'
        + '<div style="font-size:.72rem;color:#991b1b;margin-bottom:8px">پیامک این سرشماره‌ها هرگز شناسایی نمی‌شود (نه وارد لیست، نه ردشده).</div>'
        + '<div style="display:flex;gap:6px;align-items:stretch">'
        + '<input type="text" id="sms-blk-input" dir="ltr" placeholder="سرشماره برای مسدود کردن، مثلاً +98500033003 یا B.Pasargad" style="flex:1;min-width:0;font-size:.75rem">'
        + '<button type="button" id="sms-blk-add" style="background:#fee2e2;color:#991b1b;border:none;border-radius:10px;padding:6px 12px;font-family:inherit;font-weight:800;font-size:.72rem;cursor:pointer;flex-shrink:0">🔒 مسدود کن</button>'
        + '</div>';
    if (blocked.length) {
        html += blocked.map(function (b) {
            return '<div style="display:flex;align-items:center;gap:8px;padding:8px 0;border-top:1px dashed #fecaca">'
                +   '<span dir="ltr" style="font-weight:900;color:#991b1b;flex:1">🔒 ' + esc(b) + '</span>'
                +   '<button type="button" class="sms-blk-unblock" data-sender="' + esc(b) + '" style="background:#d1fae5;color:#065f46;border:none;border-radius:8px;padding:6px 10px;font-family:inherit;font-weight:800;font-size:.7rem;cursor:pointer">🔓 لغو مسدودیت</button>'
                + '</div>';
        }).join('');
    } else {
        html += '<div style="padding:10px 0;color:var(--text-muted);font-size:.78rem">🔓 هنوز سرشماره‌ای مسدود نشده است.</div>';
    }
    html += '</div>';
    boxes.forEach(function (box) { box.innerHTML = html; });
    _smsBindBlockedBox();
}

/* ✅ v2.7.6 — اتصال جعبهٔ سرشماره‌های مسدود (ورودی + دکمهٔ مسدود + لغو مسدودیت) */
function _smsBindBlockedBox() {
    try {
        var addBtn = document.getElementById('sms-blk-add');
        var inp = document.getElementById('sms-blk-input');
        function doBlock() {
            if (!inp) return;
            var v = (inp.value || '').trim();
            if (!v) { showToast('⚠️ سرشماره را بنویسید'); return; }
            blockSmsSender(v);
            showToast('🔒 سرشمارهٔ «' + v + '» مسدود شد — پیامک‌های آن دیگر شناسایی نمی‌شوند');
            renderSmsBlockedTab();
            renderSmsRejectedBox();
        }
        if (addBtn && !addBtn._blkBound) { addBtn._blkBound = true; addBtn.onclick = doBlock; }
        if (inp && !inp._blkBound) {
            inp._blkBound = true;
            inp.onkeydown = function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); doBlock(); } };
        }
        document.querySelectorAll('.sms-blk-unblock').forEach(function (b) {
            if (b._blkBound) return; b._blkBound = true;
            b.onclick = function () {
                var s = this.getAttribute('data-sender');
                unblockSmsSender(s);
                showToast('🔓 مسدودیت سرشمارهٔ «' + s + '» لغو شد');
                renderSmsBlockedTab();
                renderSmsRejectedBox();
            };
        });
    } catch (e) { console.warn('[sms] _smsBindBlockedBox', e); }
}

function openEditSmsPattern(patternId) {
    try {
        var p = loadSmsPatterns().find(function (x) { return x.id === patternId; });
        if (!p) { showToast('الگو یافت نشد.'); return; }

        var old = document.getElementById('sms-edit-modal'); if (old) old.remove();
        var oldO = document.getElementById('sms-edit-overlay'); if (oldO) oldO.remove();

        var accounts = DB.load('bankAccounts', []);
        var accOpts = '<option value="">— تعیین نشده —</option>';
        accounts.forEach(function (a) { var sel = (p.linkedAccountId === a.id) ? ' selected' : ''; accOpts += '<option value="' + a.id + '"' + sel + '>' + esc((a.bank || '') + ' — ' + (a.account || '')) + '</option>'; });

        var allAccounts = DB.load('accounts', []);
        var leaves = allAccounts.filter(function (a) { return !allAccounts.some(function (x) { return x.parent === a.id; }); });
        var counterAccOpts = '<option value="">— بدون —</option>';
        leaves.forEach(function (a) { var sel = (p.counterAccount === a.id) ? ' selected' : ''; counterAccOpts += '<option value="' + a.id + '"' + sel + '>' + esc(getAccountLabel(a.id, allAccounts)) + '</option>'; });

        var dirIn = p.direction === 'in' ? 'checked' : '';
        var dirOut = p.direction === 'out' ? 'checked' : '';
        var preview = (p.tokens || []).join(' ');
        var cardShow = p.cardKey || extractCardKey(p.raw || '') || '—';
        var kwList = (p.keywords && p.keywords.length > 0) ? p.keywords : extractKeywords(p.raw || '');
        var kwShow = kwList.length > 0 ? kwList.join(' ، ') : '—';

        var voucherDescValue = (typeof p.voucherDesc === 'string') ? p.voucherDesc : '';
        var counterLineDescValue = (typeof p.counterLineDesc === 'string') ? p.counterLineDesc : '';
        var bankLineDescValue = (typeof p.bankLineDesc === 'string') ? p.bankLineDesc : '';

        var html = ''
            + '<div id="sms-edit-overlay" class="overlay show" style="z-index:99990"></div>'
            + '<div id="sms-edit-modal" class="modal show" style="max-width:580px;z-index:99995">'
            +   '<div class="modal-head"><h2>✏️ ویرایش الگو</h2><button type="button" id="sms-edit-close" class="close-btn">×</button></div>'
            +   '<div class="modal-body">'
            +     '<div class="field"><label>نام الگو</label><input type="text" id="se-label" value="' + esc(p.label || '') + '"></div>'
            +     '<div class="field"><label>حساب بانکی (طرف ما)</label><select id="se-account">' + accOpts + '</select></div>'
            +     '<div class="field"><label>جهت تراکنش</label><div style="display:flex;gap:8px">'
            +       '<label style="flex:1;padding:10px;background:var(--card-alt);border-radius:10px;cursor:pointer;border:1.5px solid var(--border);text-align:center"><input type="radio" name="se_dir" value="in" ' + dirIn + '> 📥 واریز</label>'
            +       '<label style="flex:1;padding:10px;background:var(--card-alt);border-radius:10px;cursor:pointer;border:1.5px solid var(--border);text-align:center"><input type="radio" name="se_dir" value="out" ' + dirOut + '> 📤 برداشت</label>'
            +     '</div></div>'
            +     '<div class="field" style="padding:12px;background:#fffbeb;border:1.5px solid #fcd34d;border-radius:12px">'
            +       '<label style="color:#92400e;font-weight:900;font-size:.88rem;margin-bottom:8px">📱 سرشماره‌های فرستنده پیامک <span style="font-size:.7rem;font-weight:600;color:#b45309">(با کاما جدا کنید — پیامک‌های این شماره‌ها وارد بخش پیامک می‌شوند)</span></label>'
            +       '<input type="text" id="se-senders" dir="ltr" placeholder="مثلاً: +98500077 , BKMA" style="width:100%;padding:10px;border:1.5px solid #fcd34d;border-radius:10px;font-family:monospace;box-sizing:border-box">'
            +     '</div>'
            +     '<div class="field" style="padding:12px;background:#eef2ff;border:1.5px solid #818cf8;border-radius:12px">'
            +       '<label style="color:#3730a3;font-weight:900;font-size:.88rem;margin-bottom:8px">🎯 حساب معین طرف مقابل</label>'
            +       '<select id="se-counter-acc">' + counterAccOpts + '</select>'
            +     '</div>'
            +     '<div id="se-counter-details-wrap"></div>'
            +     _smsBuildDescField({ id: 'se-voucherDesc', value: voucherDescValue, label: '📝 شرح سند', placeholder: '(اختیاری)' })
            +     '<div>'
            +       _smsBuildDescField({ id: 'se-counterDesc', value: counterLineDescValue, label: '📝 شرح قلم (طرف مقابل)', placeholder: '(اختیاری)' })
            +       _smsBuildDescField({ id: 'se-bankDesc', value: bankLineDescValue, label: '📝 شرح قلم (بانک)', placeholder: '(اختیاری)' })
            +     '</div>'
            +     '<div class="field"><label>📱 نمونهٔ الگو (متن پیامک — قابل ویرایش)</label>'
            +       '<textarea id="se-raw" rows="4" dir="rtl" style="width:100%;box-sizing:border-box;padding:10px;border:1.5px solid var(--border);border-radius:10px;font-family:monospace;font-size:.78rem;line-height:1.8;resize:vertical">' + esc(p.raw || '') + '</textarea>'
            +       '<div style="font-size:.68rem;color:var(--text-muted);margin-top:4px;line-height:1.7">با ویرایش نمونه، ساختار الگو (توکن‌ها، شناسهٔ حساب و کلمات کلیدی) دوباره ساخته می‌شود.<br><b>شناسهٔ حساب فعلی:</b> <span dir="ltr">' + esc(cardShow) + '</span> — <b>کلمات کلیدی:</b> ' + esc(kwShow) + '</div></div>'
            +     '<div class="field"><label style="padding:10px;background:var(--card-alt);border-radius:10px;cursor:pointer;display:flex;align-items:center;gap:8px"><input type="checkbox" id="se-blocked" ' + (p.blocked ? 'checked' : '') + '> <span>مسدود</span></label></div>'
            +   '</div>'
            +   '<div style="padding:12px 20px;border-top:1px solid var(--border);display:flex;gap:8px;justify-content:flex-end">'
            +     '<button type="button" id="sms-edit-cancel" class="btn-secondary">انصراف</button>'
            +     '<button type="button" id="sms-edit-save" class="btn-primary">💾 ذخیره</button>'
            +   '</div>'
            + '</div>';

        document.body.insertAdjacentHTML('beforeend', html);

        /* ✅ v2.7.5 — پیش‌فرض سرشماره‌ها در ویرایش الگو */
        var sendersInp0 = document.getElementById('se-senders');
        if (sendersInp0) sendersInp0.value = (Array.isArray(p.senders) ? p.senders : []).join(' , ');

        var pCtx = { counterAccount: p.counterAccount || '', counterDetails: JSON.parse(JSON.stringify(p.counterDetails || {})) };
        window._seCtx = pCtx;

        function renderSeDetails() {
            var wrap = document.getElementById('se-counter-details-wrap');
            if (!wrap) return;
            wrap.innerHTML = '';
            if (!pCtx.counterAccount) return;
            var acc = allAccounts.find(function (a) { return a.id === pCtx.counterAccount; });
            if (!acc || !acc.links || acc.links.length === 0) return;
            var uniqueLinks = []; acc.links.forEach(function (lt) { if (uniqueLinks.indexOf(lt) === -1) uniqueLinks.push(lt); });
            var combined = [];
            uniqueLinks.forEach(function (lt) { getLinkedItems(lt).forEach(function (it) { combined.push({ value: lt + '::' + it.id, text: linkTypeName(lt) + ': ' + getLinkedItemLabel(lt, it) }); }); });
            if (combined.length === 0) return;
            var curVal = null; uniqueLinks.forEach(function (lt) { if (pCtx.counterDetails[lt]) curVal = lt + '::' + pCtx.counterDetails[lt]; });
            var opts = '<option value="">— انتخاب تفصیلی —</option>';
            combined.forEach(function (it) { var sel = (it.value === curVal) ? ' selected' : ''; opts += '<option value="' + it.value + '"' + sel + '>' + esc(it.text) + '</option>'; });
            wrap.innerHTML = '<div class="field"><label>🏷 تفصیلی (' + uniqueLinks.map(linkTypeName).join(' / ') + ')</label><select id="se-counter-details">' + opts + '</select></div>';
        }

        var cAccSel = document.getElementById('se-counter-acc');
        if (cAccSel) cAccSel.onchange = function () { pCtx.counterAccount = this.value; pCtx.counterDetails = {}; renderSeDetails(); };
        renderSeDetails();

        var closeFn = function () {
            var m = document.getElementById('sms-edit-modal'); if (m) m.remove();
            var o = document.getElementById('sms-edit-overlay'); if (o) o.remove();
            window._seCtx = null;
        };
        document.getElementById('sms-edit-close').onclick = closeFn;
        document.getElementById('sms-edit-cancel').onclick = closeFn;
        document.getElementById('sms-edit-overlay').onclick = closeFn;

        document.getElementById('sms-edit-save').onclick = function () {
            var all = loadSmsPatterns();
            var idx = -1;
            for (var j = 0; j < all.length; j++) if (all[j].id === patternId) { idx = j; break; }
            if (idx === -1) { closeFn(); return; }

            var newLabel = document.getElementById('se-label').value.trim();
            if (!newLabel) { alert('نام الگو اجباری است.'); return; }

            var dirEl = document.querySelector('input[name="se_dir"]:checked');
            all[idx].label = newLabel;
            all[idx].linkedAccountId = document.getElementById('se-account').value;
            all[idx].direction = dirEl ? dirEl.value : '';
            all[idx].blocked = document.getElementById('se-blocked').checked;
            all[idx].voucherDesc = document.getElementById('se-voucherDesc').value.trim();
            all[idx].counterLineDesc = document.getElementById('se-counterDesc').value.trim();
            all[idx].bankLineDesc = document.getElementById('se-bankDesc').value.trim();

            /* ✅ v2.8.3 — ویرایش «نمونهٔ الگو» (درخواست کاربر): با تغییر متن
               نمونه، ساختار الگو (توکن‌ها/کلید/شناسهٔ حساب/کلمات کلیدی)
               دوباره از روی متن جدید ساخته می‌شود */
            try {
                var rawEl = document.getElementById('se-raw');
                var newRaw = rawEl ? String(rawEl.value || '').trim() : '';
                if (newRaw && newRaw !== String(all[idx].raw || '')) {
                    var rebuilt = buildSmsPattern(newRaw);
                    all[idx].raw = rebuilt.raw;
                    all[idx].tokens = rebuilt.tokens;
                    all[idx].mapping = rebuilt.mapping;
                    all[idx].key = rebuilt.key;
                    all[idx].cardKey = extractCardKey(newRaw);
                    all[idx].keywords = extractKeywords(newRaw);
                    all[idx].numberGroups = countNumberGroups(rebuilt.tokens);
                }
            } catch (eRb) { console.warn('[sms] rebuild pattern from edited raw failed', eRb); }

            var counterAccEl = document.getElementById('se-counter-acc');
            all[idx].counterAccount = counterAccEl ? (counterAccEl.value || '') : '';
            var detSel = document.getElementById('se-counter-details');
            if (detSel) {
                var newDetails = {};
                if (detSel.value) { var parts = detSel.value.split('::'); newDetails[parts[0]] = parts[1]; }
                all[idx].counterDetails = newDetails;
            } else {
                all[idx].counterDetails = JSON.parse(JSON.stringify(pCtx.counterDetails || {}));
            }

            /* ✅ v2.7.5 — ذخیره سرشماره‌های فرستنده */
            try {
                var sv = document.getElementById('se-senders');
                if (sv) {
                    var oldSenders = Array.isArray(all[idx].senders) ? all[idx].senders : [];
                    all[idx].senders = sv.value.split(/[,،;]+/).map(function (s2) { return s2.trim(); }).filter(Boolean);
                    /* ✅ v2.7.7 — سرشماره‌های تازه‌افزوده‌شده از فرم الگو هم
                       پیامک‌های ردشدهٔ خودشان را شناسایی و وارد می‌کنند */
                    var fresh = all[idx].senders.filter(function (s3) {
                        return oldSenders.indexOf(s3) === -1;
                    });
                    fresh.forEach(function (s4) { reprocessRejectedForSender(s4); });
                }
            } catch (eS) {}

            all[idx].lastEdited = Date.now();
            saveSmsPatterns(all);
            closeFn();
            renderSmsPatternsTab();
            showToast('✅ ذخیره شد');
        };
    } catch (err) { console.error('[openEditSmsPattern] ERROR:', err); alert('خطا در باز کردن ویرایش:\n' + (err.message || err)); }
}

function _smsBindGlobalDelegation() {
    if (window._smsGlobalDelegationBound) return;
    window._smsGlobalDelegationBound = true;

    document.addEventListener('click', function (e) {
        if (!e.target || !e.target.closest) return;

        var editBtn = e.target.closest('.sms-pat-edit');
        if (editBtn) {
            e.preventDefault(); e.stopPropagation();
            var id = editBtn.getAttribute('data-id');
            if (typeof openEditSmsPattern === 'function') openEditSmsPattern(id);
            else if (typeof window.openEditSmsPattern === 'function') window.openEditSmsPattern(id);
            else alert('تابع openEditSmsPattern تعریف نشده');
            return;
        }

        var blockBtn = e.target.closest('.sms-pat-block');
        if (blockBtn) {
            e.preventDefault(); e.stopPropagation();
            var id2 = blockBtn.getAttribute('data-pattern-block');
            var all = loadSmsPatterns();
            for (var j = 0; j < all.length; j++) { if (all[j].id === id2) { all[j].blocked = !all[j].blocked; break; } }
            saveSmsPatterns(all); renderSmsPatternsTab(); showToast('✅ ذخیره شد'); return;
        }

        var delBtn = e.target.closest('.sms-pat-del');
        if (delBtn) {
            e.preventDefault(); e.stopPropagation();
            var id3 = delBtn.getAttribute('data-pattern-del');
            var pat = loadSmsPatterns().find(function (x) { return x.id === id3; });
            if (!pat) return;
            if (!confirm('الگوی «' + (pat.label || '') + '» حذف شود؟')) return;
            deleteSmsPattern(id3); renderSmsPatternsTab(); showToast('🗑 حذف شد'); return;
        }

        var delAllBtn = e.target.closest('#sms-patterns-del-all');
        if (delAllBtn) {
            e.preventDefault(); e.stopPropagation();
            if (!confirm('همه الگوها حذف شوند؟')) return;
            saveSmsPatterns([]); renderSmsPatternsTab(); return;
        }

        var selectAllBtn = e.target.closest('#pending-sms-select-all-btn');
        if (selectAllBtn) {
            e.preventDefault(); e.stopPropagation();
            var cbs = document.querySelectorAll('#pending-sms-list .psm-select-cb');
            if (cbs.length === 0) return;
            var allChecked = Array.prototype.every.call(cbs, function (cb) { return cb.checked; });
            cbs.forEach(function (cb) { cb.checked = !allChecked; });
            selectAllBtn.textContent = allChecked ? '☑ انتخاب همه' : '☐ لغو انتخاب';
            return;
        }

        var indPending = e.target.closest('#pending-sms-individual-voucher');
        if (indPending) { e.preventDefault(); e.stopPropagation(); convertSelectedPendingToIndividualVouchers(); return; }
        var aggPending = e.target.closest('#pending-sms-bulk-voucher');
        if (aggPending) { e.preventDefault(); e.stopPropagation(); convertMultiplePendingToVoucher(); return; }

        var indInbox = e.target.closest('#sms-individual-voucher');
        if (indInbox) { e.preventDefault(); e.stopPropagation(); convertSelectedInboxToIndividualVouchers(); return; }
        var aggInbox = e.target.closest('#sms-bulk-create-voucher');
        if (aggInbox) { e.preventDefault(); e.stopPropagation(); convertMultipleSmsToVoucher(); return; }

        var parseBtn = e.target.closest('#parse-sms');
        if (parseBtn) {
            e.preventDefault(); e.stopPropagation();
            var ta = document.getElementById('sms-text');
            if (!ta || !ta.value.trim()) { showToast('⚠️ متن پیامک خالی است'); return; }
            handleMultipleIncomingSms(ta.value, 'manual', false);
            ta.value = '';
            return;
        }
        
        var clearBtn = e.target.closest('#clear-sms');
        if (clearBtn) {
            e.preventDefault(); e.stopPropagation();
            var ta2 = document.getElementById('sms-text'); if (ta2) ta2.value = '';
            var r = document.getElementById('sms-result'); if (r) r.innerHTML = '';
            return;
        }

        var readClip = e.target.closest('#sms-read-clip');
        if (readClip) { e.preventDefault(); e.stopPropagation(); readClipboardAndAdd(false); return; }

        var clearPend = e.target.closest('#pending-sms-clear');
        if (clearPend) {
            e.preventDefault(); e.stopPropagation();
            if (!confirm('همه پیامک‌های ثبت‌نشده پاک شوند؟')) return;
            clearPendingSms(); renderPendingSmsBox(); return;
        }

        var clearConv = e.target.closest('#sms-clear-converted');
        if (clearConv) {
            e.preventDefault(); e.stopPropagation();
            if (!confirm('همه پیامک‌های تبدیل‌شده حذف شوند؟')) return;
            var list = getSmsInbox().filter(function (s) { return s.status !== 'converted'; });
            saveSmsInbox(list); renderSmsInbox(); return;
        }

        /* ✅ v2.7.5/2.7.7 — پیامک‌های ردشده: مدیریت سرشماره (گروه‌ها) / حذف */
        var rejAdd = e.target.closest('.sms-rej-add');
        if (rejAdd) {
            e.preventDefault(); e.stopPropagation();
            if (typeof window.openAddSenderModal === 'function') {
                window.openAddSenderModal(rejAdd.getAttribute('data-sender'), rejAdd.getAttribute('data-rej'));
            }
            return;
        }
        /* ✅ v2.7.7 — مسدود کردن سرشماره از جعبهٔ ردشده‌ها — فقط همین سرشماره */
        var rejBlk = e.target.closest('.sms-rej-block');
        if (rejBlk) {
            e.preventDefault(); e.stopPropagation();
            var blkSender = rejBlk.getAttribute('data-sender');
            var blkGrp = getSmsRejected().filter(function (x) { return smsSendersMatch(x.sender, blkSender); }).length;
            if (blkSender && confirm('سرشماره «' + blkSender + '» مسدود شود؟\n\nفقط همین سرشماره مسدود می‌شود و بقیهٔ ردیف‌ها دست‌نخورده می‌مانند.\n' + (blkGrp > 1 ? toFa(blkGrp) + ' پیامک ردشدهٔ همین سرشماره از جعبه پاک می‌شود.\n' : '') + 'از این پس پیامک این سرشماره اصلاً شناسایی نمی‌شود (نه وارد، نه ردشده).\nلغو مسدودیت: تب «شماره‌های مسدود».')) {
                blockSmsSender(blkSender);
                renderSmsRejectedBox();
                showToast('🔒 سرشماره مسدود شد — پیامک‌های آن دیگر شناسایی نمی‌شوند');
            }
            return;
        }
        /* ✅ v2.7.6 — لغو مسدودیت سرشماره از جعبهٔ ردشده‌ها */
        var rejUnblk = e.target.closest('.sms-rej-unblock');
        if (rejUnblk) {
            e.preventDefault(); e.stopPropagation();
            unblockSmsSender(rejUnblk.getAttribute('data-sender'));
            renderSmsRejectedBox();
            showToast('🔓 مسدودیت لغو شد');
            return;
        }
        /* ✅ v2.7.7 — حذف کل گروه یک سرشماره (فقط همان ردیف) */
        var rejDelG = e.target.closest('.sms-rej-delg');
        if (rejDelG) {
            e.preventDefault(); e.stopPropagation();
            var gSender = rejDelG.getAttribute('data-sender');
            if (gSender && confirm('همهٔ پیامک‌های ردشدهٔ «' + gSender + '» حذف شوند؟\n(فقط همین ردیف حذف می‌شود؛ بقیهٔ ردیف‌ها می‌مانند)')) {
                purgeRejectedBySender(gSender);
                showToast('🗑 حذف شد');
            }
            return;
        }
        var rejDel = e.target.closest('.sms-rej-del');
        if (rejDel) {
            e.preventDefault(); e.stopPropagation();
            if (!confirm('این پیامک ردشده حذف شود؟')) return;
            deleteSmsRejected(rejDel.getAttribute('data-id'));
            return;
        }
    }, true);
}

function _injectSmsActionButtons() {
    var pendingAggBtn = document.getElementById('pending-sms-bulk-voucher');
    if (pendingAggBtn && !pendingAggBtn.dataset.v15Renamed) {
        pendingAggBtn.textContent = '📝 صدور سند تجمیعی';
        pendingAggBtn.dataset.v15Renamed = '1';
    }
    if (pendingAggBtn && !document.getElementById('pending-sms-individual-voucher')) {
        var indBtn = document.createElement('button');
        indBtn.type = 'button'; indBtn.id = 'pending-sms-individual-voucher'; indBtn.className = 'export-btn';
        indBtn.style.cssText = 'background:linear-gradient(135deg,#f59e0b,#d97706);color:#fff;border:none';
        indBtn.textContent = '📝 صدور سند تکی';
        pendingAggBtn.parentNode.insertBefore(indBtn, pendingAggBtn);
    }

    /* ✅ v2.7.5 — درخواست کاربر: صدور سند تکی/تجمیعی در بخش «ثبت شده» اضافی است
       → دکمه‌های آن بخش حذف می‌شوند؛ صدور سند فقط از «ثبت نشده‌ها» انجام می‌شود */
    var inboxAggBtn = document.getElementById('sms-bulk-create-voucher');
    if (inboxAggBtn) { inboxAggBtn.style.display = 'none'; }
    var inboxIndBtn = document.getElementById('sms-individual-voucher');
    if (inboxIndBtn) { inboxIndBtn.style.display = 'none'; }
}

function _injectPendingSelectAllBtn() {
    if (document.getElementById('pending-sms-select-all-btn')) return;
    var countEl = document.getElementById('pending-sms-count');
    if (!countEl) return;
    var btn = document.createElement('button');
    btn.type = 'button'; btn.id = 'pending-sms-select-all-btn'; btn.textContent = '☑ انتخاب همه';
    btn.style.cssText = 'padding:6px 10px;background:var(--primary-light);color:var(--primary-dark);border:none;border-radius:8px;font-family:inherit;font-weight:700;font-size:0.75rem;cursor:pointer;margin-right:8px';
    countEl.parentNode.insertBefore(btn, countEl.nextSibling);
}

function _smsBindSearchInputs() {
    var watchers = [
        { id: 'pending-sms-search', render: 'renderPendingSmsBox' },
        { id: 'sms-inbox-search', render: 'renderSmsInbox' },
        { id: 'sms-patterns-search', render: 'renderSmsPatternsTab' }
    ];

    watchers.forEach(function (w) {
        var el = document.getElementById(w.id);
        if (!el) return;
        if (el._smsV18Bound) return;
        el._smsV18Bound = true;

        var lastVal = el.value || '';
        var lastFire = 0;

        function trigger(source) {
            try {
                var now = Date.now();
                if (now - lastFire < 80) return;
                var cur = el.value || '';
                if (cur === lastVal) return;
                lastVal = cur; lastFire = now;
                console.log('[sms search] (' + source + ')', w.id, '→', cur);
                var fn = window[w.render];
                if (typeof fn === 'function') fn();
            } catch (e) { console.error('[sms search error]', w.id, e); }
        }

        el.oninput = function () { trigger('input-prop'); };
        el.onkeyup = function () { trigger('keyup-prop'); };
        el.onchange = function () { trigger('change-prop'); };
        el.onpaste = function () { setTimeout(function () { trigger('paste'); }, 20); };
        el.oncut = function () { setTimeout(function () { trigger('cut'); }, 20); };
        el.addEventListener('input', function () { trigger('input-event'); });
        el.addEventListener('keyup', function () { trigger('keyup-event'); });

        if (el._smsPollId) clearInterval(el._smsPollId);
        el._smsPollId = setInterval(function () { trigger('poll'); }, 300);
        console.log('[sms search] ✓ watcher attached:', w.id);
    });

    var statusInbox = document.getElementById('sms-inbox-status-filter');
    if (statusInbox && !statusInbox._smsV18Bound) {
        statusInbox._smsV18Bound = true;
        statusInbox.addEventListener('change', function () { try { renderSmsInbox(); } catch (e) { console.warn('[status inbox]', e); } }, true);
    }
}

function bindSmsGlobalButtons() {
    var autoRead = document.getElementById('sms-auto-read');
    if (autoRead) {
        autoRead.checked = !!state.smsAutoRead;
        autoRead.onchange = function () { state.smsAutoRead = this.checked; saveState(LS_KEYS.SMS_AUTO_READ); };
    }
}

function initSmsModule() {
    try { runSmsMigrations(); } catch (e) { console.warn('[sms init: migrations]', e); }
    try { _smsBindGlobalDelegation(); } catch (e) { console.warn('[sms init: delegation]', e); }
    try { _smsBindDescIcons(); } catch (e) { console.warn('[sms init: desc-icons]', e); }
    try { bindSmsGlobalButtons(); } catch (e) { console.warn('[sms init: form-bindings]', e); }
    try { _smsBindSearchInputs(); } catch (e) { console.warn('[sms init: search #1]', e); }
    try { _injectSmsActionButtons(); } catch (e) { console.warn('[sms init: buttons]', e); }
    try { _injectPendingSelectAllBtn(); } catch (e) { console.warn('[sms init: selectall]', e); }
    try { updateSmsBadge(); } catch (e) { console.warn('[sms init: badge]', e); }

    try {
        document.querySelectorAll('.tab-btn[data-tab]').forEach(function (btn) {
            var tabId = btn.getAttribute('data-tab');
            if (!tabId || tabId.indexOf('sms-') !== 0) return;
            if (btn.dataset.smsTabBound) return;
            btn.dataset.smsTabBound = '1';
            btn.addEventListener('click', function () {
                setTimeout(function () {
                    try {
                        if (tabId === 'sms-pending')       renderPendingSmsBox();
                        else if (tabId === 'sms-inbox')    renderSmsInbox();
                        else if (tabId === 'sms-patterns') renderSmsPatternsTab();
                        else if (tabId === 'sms-blocked')  renderSmsBlockedTab();
                        _smsBindSearchInputs();
                    } catch (e) { console.warn('[sms tab render]', tabId, e); }
                }, 100);
            });
        });
    } catch (e) { console.warn('[sms init: tab-bindings]', e); }

    try { renderPendingSmsBox(); } catch (e) { console.warn('[sms init: render-pending]', e); }
    try { renderSmsInbox(); } catch (e) { console.warn('[sms init: render-inbox]', e); }
    try { renderSmsPatternsTab(); } catch (e) { console.warn('[sms init: render-patterns]', e); }

    if (typeof refreshStdDescDatalist === 'function') {
        try { refreshStdDescDatalist(); } catch (e) {}
    }

    setTimeout(function () { try { _smsBindSearchInputs(); } catch (e) { console.warn('[sms init: search #2]', e); } }, 500);
    console.log('✅ [sms] initSmsModule done — v18.5');
}

function _smsDiagnose() {
    console.group('=== SMS Module Diagnostics v18.5 ===');
    console.log('patterns count:', loadSmsPatterns().length);
    console.log('patterns boxes:', document.querySelectorAll('#sms-patterns-list').length);
    console.log('edit buttons in DOM:', document.querySelectorAll('.sms-pat-edit').length);
    ['pending-sms-search','sms-inbox-search','sms-patterns-search'].forEach(function (id) {
        var el = document.getElementById(id);
        console.log('🔍', id, ':', el ? '✅ EXISTS' : '❌ MISSING', '| bound:', el ? el._smsV18Bound : '—');
    });
    console.log('delegation bound:', !!window._smsGlobalDelegationBound);
    console.groupEnd();
}
window._smsDiagnose = _smsDiagnose;

/* ============================================================
   ✅ v2.8.16 — ثبت پیامک بانکی از نوتیفیکیشن گوشی
   کاربر روی دکمهٔ «ثبت سند» نوتیف کلیک می‌کند → نیتیو intent با
   action=ir.parsis.app.SMS_REGISTER می‌فرستد → native-bridge آن را
   به smsRegisterFromNotification می‌دهد → اینجا:
     • اگر الگو کامل است (مبلغ/جهت/حساب/معین طرف) سند فوراً صادر
       می‌شود و «صفحهٔ صدور سند حسابداری» باز می‌شود (پیش‌نویس آمادهٔ تأیید)
     • اگر پیامک قبلاً سند صادر کرده، همان سند باز می‌شود
     • اگر جزئیات ناقص است، پیامک به «ثبت نشده‌ها» می‌رود تا تکمیل شود
   ============================================================ */
function smsOpenPendingTab() {
    if (typeof goToPage === 'function') goToPage('sms');
    setTimeout(function () {
        try {
            var t = document.querySelector('[data-tab="sms-pending"]');
            if (t && !t.classList.contains('active')) t.click();
            else if (typeof renderPendingSmsBox === 'function') renderPendingSmsBox();
        } catch (e) { /* بی‌اثر */ }
    }, 300);
}

function smsRegisterFromNotification(payload) {
    var d = (payload && typeof payload === 'object') ? payload : {};
    var body = String(d.body || '');
    var sender = String(d.sender || '').trim();
    if (!body) return false;

    var r = null;
    try { r = handleIncomingSms(body, 'notification', false, sender); } catch (e1) { r = null; }

    var pending = (r && r.ok && r.pending) ? r.pending : null;
    if (!pending) {
        /* شاید قبلاً (رویداد زنده/بافر) به لیست انتظار اضافه شده است */
        try { pending = getPendingSms().find(function (p) { return p.raw === body; }) || null; } catch (e2) { pending = null; }
    }

    /* قبلاً سندش صادر شده؟ همان سند باز شود */
    var inboxHit = null;
    try { inboxHit = getSmsInbox().find(function (s) { return s.rawText === body; }) || null; } catch (e3) {}
    if (inboxHit && inboxHit.status === 'converted') {
        var v = null;
        try {
            var vid = inboxHit.voucherId || '';
            if (vid) v = DB.load('vouchers', []).find(function (x) { return x.id === vid; }) || null;
        } catch (e4) {}
        if (v && typeof loadVoucherForEdit === 'function') {
            showToast('📄 این پیامک قبلاً ثبت شده — سند حسابداری‌اش باز می‌شود', 4000);
            setTimeout(function () { try { loadVoucherForEdit(v); } catch (e5) { smsOpenPendingTab(); } }, 250);
        } else {
            showToast('ℹ️ این پیامک قبلاً ثبت شده است', 4000);
            smsOpenPendingTab();
        }
        try { renderPendingSmsBox(); renderSmsInbox(); updateSmsBadge(); } catch (e6) {}
        return true;
    }

    var sug = (pending && pending.suggestion) ? pending.suggestion : {};
    var complete = pending
        && Number(sug.amount) > 0
        && (sug.direction === 'in' || sug.direction === 'out')
        && sug.linkedAccountId
        && sug.counterAccount;

    if (complete) {
        /* ✅ ثبت مستقیم: سند صادر و صفحهٔ صدور سند حسابداری باز می‌شود */
        try {
            savePendingAsPattern(pending.id, true, { alwaysEdit: true, fromNotification: true });
            try { updateSmsBadge(); } catch (e7) {}
            return true;
        } catch (e8) {
            showToast('⚠️ صدور سند ناموفق بود — پیامک در «ثبت نشده‌ها» در انتظار تکمیل است', 5000);
            smsOpenPendingTab();
            return false;
        }
    }

    /* جزئیات ناقص یا الگو ناموجود → «ثبت نشده‌ها» برای تکمیل دستی */
    smsOpenPendingTab();
    try { updateSmsBadge(); } catch (e9) {}
    if (r && r.reason === 'sender-not-registered') {
        showToast('🚫 سرشمارهٔ این پیامک در الگوها ثبت نشده — در «ردشده‌ها» سرشماره را با «ثبت در الگو» اضافه کنید', 6500);
    } else if (r && r.reason === 'sender-blocked') {
        showToast('🔒 پیامک از سرشمارهٔ مسدود رد شد', 5000);
    } else if (r && r.reason === 'not-bank') {
        showToast('❌ این متن به‌عنوان پیامک بانکی شناسایی نشد', 5000);
    } else {
        showToast('📝 پیامک بانکی آمادهٔ ثبت است — جزئیات را تکمیل و «ثبت» بزنید', 6000);
    }
    return false;
}
window.smsRegisterFromNotification = smsRegisterFromNotification;
window.smsOpenPendingTab = smsOpenPendingTab;
/* رویداد زنده‌ای که پیش از آماده‌شدن ماژول رسیده بود، اکنون پردازش شود. */
setTimeout(function () {
    try {
        var queued = window.__PARSIS_QUEUED_SMS_EVENTS || [];
        window.__PARSIS_QUEUED_SMS_EVENTS = [];
        queued.forEach(function (item) {
            handleMultipleIncomingSms(String(item.body || ''), 'android-queued', false, String(item.sender || ''));
        });
        if (queued.length) updateSmsBadge();
    } catch (e) { console.warn('[sms queued events]', e); }
}, 0);
/* intent اعلان ممکن است پیش از آماده‌شدن ماژول SMS برسد؛ پس از تعریف توابع
   آن را دقیقاً یک‌بار تحویل می‌گیریم. */
setTimeout(function () {
    try {
        var pendingIntent = window.__PARSIS_PENDING_SMS_INTENT;
        if (pendingIntent) {
            window.__PARSIS_PENDING_SMS_INTENT = null;
            smsRegisterFromNotification(pendingIntent);
        }
        if (window.__PARSIS_PENDING_SMS_OPEN) {
            window.__PARSIS_PENDING_SMS_OPEN = false;
            smsOpenPendingTab();
        }
    } catch (e) { console.warn('[sms notification intent]', e); }
}, 0);

window.matchBankAccountByBankName = matchBankAccountByBankName;
window.findMatchingBankAccount = findMatchingBankAccount;
window.parseBankSms = parseBankSms;
window.getSmsInbox = getSmsInbox;
window.saveSmsInbox = saveSmsInbox;
window.getUnreadSmsCount = getUnreadSmsCount;
window.updateSmsBadge = updateSmsBadge;
window.addSmsToInbox = addSmsToInbox;
window.loadSmsPatterns = loadSmsPatterns;
window.saveSmsPatterns = saveSmsPatterns;
window.getPendingSms = getPendingSms;
window.savePendingSms = savePendingSms;
window.getPendingSmsCount = getPendingSmsCount;
window.runSmsMigrations = runSmsMigrations;
window.extractAmountWithSign = extractAmountWithSign;
window.detectSmsDirection = detectSmsDirection;
window.buildSmsPattern = buildSmsPattern;
window.extractCardKey = extractCardKey;
window.extractKeywords = extractKeywords;
window.findMatchingSmsPattern = findMatchingSmsPattern;
window.isBankSms = isBankSms;
window.suggestAmount = suggestAmount;
window.suggestDate = suggestDate;
window.suggestTime = suggestTime;
window.suggestDescription = suggestDescription;
window.suggestLabel = suggestLabel;
window.addSmsPattern = addSmsPattern;
window.bumpSmsPatternUsage = bumpSmsPatternUsage;
window.deleteSmsPattern = deleteSmsPattern;
window.addPendingSms = addPendingSms;
window.removePendingSms = removePendingSms;
window.clearPendingSms = clearPendingSms;
window.splitMultipleSms = splitMultipleSms;
window.handleMultipleIncomingSms = handleMultipleIncomingSms;
window.renderPendingSmsBox = renderPendingSmsBox;
window.openPendingSmsDetailModal = openPendingSmsDetailModal;
window.renderPendingSmsDetailBody = renderPendingSmsDetailBody;
window.savePendingSmsDetail = savePendingSmsDetail;
window.closePendingSmsDetailModal = closePendingSmsDetailModal;
window.savePendingAsPattern = savePendingAsPattern;
window._tryCreateApprovedVoucher = _tryCreateApprovedVoucher;
window._createVoucherSmart = _createVoucherSmart;
window.convertMultiplePendingToVoucher = convertMultiplePendingToVoucher;
window.convertSelectedPendingToIndividualVouchers = convertSelectedPendingToIndividualVouchers;
window.extractValuesFromPattern = extractValuesFromPattern;
window.handleIncomingSms = handleIncomingSms;
window.readClipboardAndAdd = readClipboardAndAdd;
window.renderSmsInbox = renderSmsInbox;
window.convertMultipleSmsToVoucher = convertMultipleSmsToVoucher;
window.convertSelectedInboxToIndividualVouchers = convertSelectedInboxToIndividualVouchers;
window.renderSmsPatternsTab = renderSmsPatternsTab;
window.openEditSmsPattern = openEditSmsPattern;
window._smsBuildDescField = _smsBuildDescField;
window._smsBindDescIcons = _smsBindDescIcons;
window._injectSmsActionButtons = _injectSmsActionButtons;
window._injectPendingSelectAllBtn = _injectPendingSelectAllBtn;
window.bindSmsGlobalButtons = bindSmsGlobalButtons;
window.initSmsModule = initSmsModule;
window._smsBindSearchInputs = _smsBindSearchInputs;
window._smsBindGlobalDelegation = _smsBindGlobalDelegation;

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSmsModule);
} else {
    initSmsModule();
}

console.log('✅ [modules/sms.js] loaded — v18.5 (Fixed widgets refresh + duplicates + clipboard)');

/* ============================================================
   ✅ v18.5 — Auto-rebind watcher
   ============================================================ */
(function _smsWatchForSmsPage() {
    if (window._smsWatchBound) return;
    window._smsWatchBound = true;

    setInterval(function () {
        try {
            var smsPage = document.getElementById('page-sms');
            if (!smsPage) return;
            if (!smsPage.classList.contains('active')) return;

            var searchIds = ['pending-sms-search', 'sms-inbox-search', 'sms-patterns-search'];
            for (var i = 0; i < searchIds.length; i++) {
                var el = document.getElementById(searchIds[i]);
                if (el && !el._smsV18Bound) {
                    console.log('🔄 [sms-watch] rebinding:', searchIds[i]);
                    if (typeof _smsBindSearchInputs === 'function') _smsBindSearchInputs();
                    break;
                }
            }
        } catch (e) { console.error('[sms-watch] error:', e); }
    }, 800);
})();
