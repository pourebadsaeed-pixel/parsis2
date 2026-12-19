/* ============================================================
   پارسیس — ویجت‌های صفحه اصلی گوشی (اندروید) + تنظیمات اندروید
   مسیر: js/modules/native-widgets.js

   قابلیت‌ها:
     • ساخت اسنپ‌شات داده (بانک‌ها/صندوق‌ها/یادآورها) از همان منابع
       ویجت‌های داخل برنامه و ارسال به لایه نیتیو برای نمایش
       در ویجت‌های صفحه اصلی گوشی
     • اتصال رابط تنظیمات «🤖 اندروید»: دسترسی پیامک، ایمپورت
       پیامک‌های اینباکس، دریافت زنده پیامک، رفرش ویجت‌ها
   روی مرورگر بی‌اثر است (فقط بایند کردن تنظیمات با پیام راهنما).
   ============================================================ */
'use strict';

(function () {

    function isNative() {
        try {
            return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
        } catch (e) { return false; }
    }

    function getParsis() {
        if (!isNative()) return null;
        var p = window.Capacitor.Plugins && window.Capacitor.Plugins.Parsis;
        return p || null;
    }

    function moneyStr(v) {
        return (typeof formatMoney === 'function') ? formatMoney(v) : String(v || 0);
    }

    /* ============================================================
       ساخت اسنپ‌شات ویجت‌ها — از همان منطق ویجت‌های داشبورد
       ============================================================ */
    function buildSnapshot() {
        var snap = { updatedAt: '', bank: { total: '—', rows: [] }, cash: { total: '—', rows: [] }, agenda: { rows: [] },
            summary: { rows: [] }, notes: { rows: [] }, facility: { rows: [] } };
        try { snap.updatedAt = todayJalaliStr() + ' — ' + tsToJalaliTime(Date.now()); } catch (e) {}

        /* ---------- بانک‌ها (همان فیلتر ویجت داشبورد) ---------- */
        try {
            var banks = DB.load('bankAccounts', []).filter(isVisibleInDash)
                .filter(function (b) { return b.showInBankWidget !== false; })
                .filter(function (b) { return !(b.status === 'inactive' || b.active === false); })
                .sort(function (a, b) {
                    var oa = Number(a.order) || 9999, ob = Number(b.order) || 9999;
                    if (oa !== ob) return oa - ob;
                    return (a.bank || '').localeCompare(b.bank || '', 'fa');
                });
            var total = 0, shown = 0;
            banks.forEach(function (b) {
                var bal = getBankBalance(b.id);
                if (bal === 0 && !(Number(b.minBalance) || 0)) return;
                shown++; total += bal;
                /* ✅ v2.8.4 — چهار رقم آخر «شبا» (ذخیره‌شده یا ساخته‌شده از حساب) */
                var _iban284 = (typeof resolveAccountIban === 'function' && resolveAccountIban(b) || {}).iban || '';
                snap.bank.rows.push({
                    t: String(b.bank || '—'),
                    v: moneyStr(bal) + ' ' + currencyLabel(),
                    s: _iban284 ? ('...' + String(_iban284).slice(-4)) : ''
                });
                if (snap.bank.rows.length >= 8) return;
            });
            snap.bank.total = shown ? moneyStr(total) + ' ' + currencyLabel() : '—';
        } catch (e) {}

        /* ---------- صندوق‌ها ---------- */
        try {
            var cbs = DB.load('cashBoxes', []).filter(isVisibleInDash)
                .filter(function (c) { return !(c.status === 'inactive' || c.active === false); })
                .sort(function (a, b) {
                    var oa = Number(a.order) || 9999, ob = Number(b.order) || 9999;
                    if (oa !== ob) return oa - ob;
                    return (a.title || '').localeCompare(b.title || '', 'fa');
                });
            var cTotal = 0, cShown = 0;
            cbs.forEach(function (c) {
                var bal = getCashBoxBalance(c.id);
                if (bal === 0) return;
                cShown++; cTotal += bal;
                if (snap.cash.rows.length < 6) {
                    snap.cash.rows.push({ t: String(c.title || '—'), v: moneyStr(bal) + ' ' + currencyLabel(), s: '' });
                }
            });
            snap.cash.total = cShown ? moneyStr(cTotal) + ' ' + currencyLabel() : '—';
        } catch (e) {}

        /* ---------- ✅ v2.1.0 — ویجت خلاصه داشبورد ---------- */
        try {
            var sumRows = [];
            sumRows.push({ t: '🏦 بانک‌ها', v: snap.bank.total || '—', s: '' });
            sumRows.push({ t: '💰 صندوق‌ها', v: snap.cash.total || '—', s: '' });
            var monthPrefix = String(todayJalaliStr() || '').slice(0, 7);
            var vCount = 0;
            DB.load('vouchers', []).forEach(function (v) {
                if (!v || v.status !== 'approved') return;
                if (String(v.date || '').indexOf(monthPrefix) === 0) vCount++;
            });
            sumRows.push({ t: '📄 اسناد این ماه', v: toFa(vCount) + ' سند', s: '' });
            try {
                var pend = 0;
                var inbox = DB.load('smsInbox', []);
                if (Array.isArray(inbox)) inbox.forEach(function (m) { if (m && !m.matched && !m.ignored) pend++; });
                if (pend > 0) sumRows.push({ t: '📱 پیامک ثبت‌نشده', v: toFa(pend) + ' پیام', s: '' });
            } catch (e6) {}
            snap.summary.rows = sumRows.slice(0, 4);
        } catch (e5) {}

        /* ---------- ✅ v2.1.0 — ویجت اقساط پیش‌رو ---------- */
        try {
            var facRows = [];
            var todayF = toJalali(new Date().getFullYear(), new Date().getMonth() + 1, new Date().getDate());
            var fY = todayF[0], fM = todayF[1], fD = todayF[2];
            DB.load('facilities', []).forEach(function (f) {
                if (!f || f.status === 'settled' || f.status === 'inactive') return;
                (f.installments || []).forEach(function (inst) {
                    if (!inst || inst.status === 'paid' || !inst.date) return;
                    var p = normalizeDigits(inst.date).split('/').map(Number);
                    if (p.length !== 3 || isNaN(p[0]) || isNaN(p[1]) || isNaN(p[2])) return;
                    var diff = jalaliDiff(fY, fM, fD, p[0], p[1], p[2]);
                    if (diff < 0 || diff > 30) return;
                    facRows.push({
                        d: diff,
                        t: (f.name || 'قسط'),
                        v: moneyStr(inst.amount || 0) + ' ' + currencyLabel(),
                        s: toFa(inst.date) + (diff === 0 ? ' — امروز' : diff === 1 ? ' — فردا' : ' — ' + toFa(diff) + ' روز دیگر')
                    });
                });
            });
            facRows.sort(function (a, b) { return a.d - b.d; });
            snap.facility.rows = facRows.slice(0, 6);
        } catch (e4) {}

        /* ---------- ✅ v2.1.0 — ویجت یادداشت‌ها و چک‌لیست ---------- */
        try {
            var noteRows = [];
            var todayStr = todayJalaliStr();
            [['personal', '⭐ شخصی'], ['family', '🏠 خانواده'], ['work', '💼 شغلی']].forEach(function (pair) {
                var cnt = 0;
                DB.load('notes', []).forEach(function (n) {
                    if (!n || n.archived || (n.category || 'personal') !== pair[0]) return;
                    (n.checklist || []).forEach(function (c) {
                        if (c.text && !c.done && n.date === todayStr) cnt++;
                    });
                });
                if (cnt > 0) noteRows.push({ t: pair[1] + ' امروز', v: toFa(cnt) + ' مورد', s: '' });
            });
            var recent = DB.load('notes', []).filter(function (n) { return n && !n.archived && n.title; })
                .sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); })
                .slice(0, 3);
            recent.forEach(function (n) {
                noteRows.push({ t: String(n.title || '').slice(0, 28), v: toFa(n.date || ''), s: '' });
            });
            snap.notes.rows = noteRows.slice(0, 6);
        } catch (e7) {}

        /* ---------- یادآورها: اقساط + تولدها + چک‌لیست ---------- */
        try {
            var agenda = [];
            var today = toJalali(new Date().getFullYear(), new Date().getMonth() + 1, new Date().getDate());
            var tY = today[0], tM = today[1], tD = today[2];

            DB.load('facilities', []).forEach(function (f) {
                if (!f || f.status === 'settled' || f.status === 'inactive') return;
                (f.installments || []).forEach(function (inst) {
                    if (!inst || inst.status === 'paid' || !inst.date) return;
                    var p = normalizeDigits(inst.date).split('/').map(Number);
                    if (p.length !== 3 || isNaN(p[0]) || isNaN(p[1]) || isNaN(p[2])) return;
                    var diff = jalaliDiff(tY, tM, tD, p[0], p[1], p[2]);
                    if (diff < 0 || diff > 7) return;
                    agenda.push({
                        d: diff,
                        t: '⏰ ' + (f.name || 'قسط'),
                        v: moneyStr(inst.amount || 0) + ' ' + currencyLabel(),
                        s: toFa(inst.date) + (diff === 0 ? ' — امروز' : diff === 1 ? ' — فردا' : ' — ' + toFa(diff) + ' روز دیگر')
                    });
                });
            });

            DB.load('persons', []).forEach(function (p) {
                if (!p || !p.birth || p.showInBirthdayWidget === false || !isVisibleInDash(p)) return;
                var info = getBirthdayInfo(p.birth);
                if (!info || info.daysRemaining < 0 || info.daysRemaining > 14) return;
                agenda.push({
                    d: 100 + info.daysRemaining,
                    t: '🎂 ' + ((p.first || '') + ' ' + (p.last || '')).trim(),
                    v: toFa(info.birthMonth) + '/' + toFa(info.birthDay),
                    s: info.dow + (info.daysRemaining === 0 ? ' — امروز' : info.daysRemaining === 1 ? ' — فردا' : ' — ' + toFa(info.daysRemaining) + ' روز دیگر')
                });
            });

            [['personal', '⭐ شخصی'], ['family', '🏠 خانواده'], ['work', '💼 شغلی']].forEach(function (pair) {
                try {
                    var todayStr = todayJalaliStr();
                    var cnt = 0;
                    DB.load('notes', []).forEach(function (n) {
                        if (n.archived || (n.category || 'personal') !== pair[0]) return;
                        (n.checklist || []).forEach(function (c) {
                            if (c.text && !c.done && n.date !== todayStr) cnt++;
                        });
                    });
                    if (cnt > 0) agenda.push({ d: 200, t: pair[1] + ' چک‌لیست', v: toFa(cnt) + ' مورد', s: '' });
                } catch (e2) {}
            });

            agenda.sort(function (a, b) { return a.d - b.d; });
            snap.agenda.rows = agenda.slice(0, 8);
        } catch (e3) {}

        return snap;
    }

    function pushWidgets(silent) {
        var P = getParsis();
        if (!P || !P.pushWidgetData) return;
        try {
            P.pushWidgetData({ json: JSON.stringify(buildSnapshot()) }).then(function () {
                if (!silent && typeof showToast === 'function') showToast('📱 ویجت‌های صفحه اصلی به‌روزرسانی شد');
                updateWidgetStatus();
            }).catch(function () {});
        } catch (e) {}
    }

    /* ============================================================
       ✅ v2.7.3 — ویجت نیتیو «تقویم هفتگی» صفحه اصلی گوشی
       (درخواست کاربر: انتقال ویجت تقویم هفته به صفحه اصلی گوشی + ساعت لحظه‌ای)
       داده از buildCalendarWidgetData (در widgets.js) ساخته و با
       ParsisPlugin.pushCalendarWidgetData برای ویجت اندروید ارسال می‌شود.
       ساعت در ویجت نیتیو با TextClock سیستمی به‌صورت زنده تیک می‌زند.
       ============================================================ */
    function buildCalendarNativeData() {
        if (typeof window.buildCalendarWidgetData !== 'function') return null;
        var d = window.buildCalendarWidgetData(0);
        if (!d || !d.days || !d.days.length) return null;
        var aJ = d.anchorJ, aG = d.anchorG;
        var data = {
            updatedAt: '',
            /* ✅ v2.8.14 — تاریخ امروز (ارقام لاتین) برای باز-لنگر خودکارِ روز در جاوا:
               اگر گوشی چند روز اپ را باز نکرده باشد، ویجت اندروید خودش هفتهٔ جاری را
               از weeks برمی‌گرداند و این فیلد را مقایسه می‌کند */
            today: '',
            jDate: WEEKDAYS_FA[aJ.wd] + ' ' + toFa(aJ.d) + ' ' + JALALI_MONTHS[aJ.m - 1] + ' ' + toFa(aJ.y),
            gDate: String(aG.d) + ' ' + GREG_MONTHS[aG.m] + ' ' + String(aG.y),
            days: [],
            events: [],
            /* ✅ v2.7.5 — پنج هفته (‎-۲ تا +۲) برای دکمه‌های «هفتهٔ قبل/بعد» ویجت */
            weeks: []
        };
        try { data.updatedAt = todayJalaliStr() + ' — ' + tsToJalaliTime(Date.now()); } catch (eT) {}
        try { data.today = todayJalaliStr(); } catch (eTd) {}
        /* ✅ v2.7.7 — خط «مناسبت‌های امروز» برای ویجت زندهٔ صفحهٔ قفل (نوتیفیکیشن) */
        try {
            var tEv = (d.events || []).filter(function (ev) { return String(ev.date) === todayJalaliStr(); }).slice(0, 2);
            data.todayLine = tEv.length ? '🎉 ' + tEv.map(function (ev) { return String(ev.title || ''); }).join(' ، ') : '';
        } catch (eTL) { data.todayLine = ''; }
        d.days.forEach(function (dd) {
            data.days.push({
                n: dd.name, jd: dd.jd, gd: dd.gd, hol: !!dd.isHoliday, today: !!dd.isToday,
                /* ✅ v2.8.14 — تاریخ کامل هر روز برای باز-لنگر روز در جاوا */
                jdate: dd.jdate || '', gf: dd.gfull || ''
            });
        });
        d.events.slice(0, 40).forEach(function (ev) {
            var dd = String(ev.date).split('/');
            data.events.push({
                d: toFa(dd[2]) + ' ' + JALALI_MONTHS[Number(dd[1]) - 1],
                t: String(ev.title || ''),
                tm: ev.time ? toFaTime(ev.time) : '',
                hol: !!ev.isHoliday
            });
        });
        /* ✅ v2.7.5 — هفته‌های مجاور برای ناوبری ویجت
           ✅ v2.7.12 — ۲۵ هفته (‎-۱۲ تا +۱۲): درخواست کاربر:
           «ویجت تقویم صفحهٔ اصلی گوشی بیشتر از ۲ هفته جلوتر نمی‌ره» */
        for (var off = -12; off <= 12; off++) {
            var w;
            try { w = window.buildCalendarWidgetData(off); } catch (eW) { continue; }
            if (!w || !w.days || !w.days.length) continue;
            var week = {
                off: off,
                label: WEEKDAYS_FA[w.anchorJ.wd] + ' ' + toFa(w.anchorJ.d) + ' ' + JALALI_MONTHS[w.anchorJ.m - 1] + ' ' + toFa(w.anchorJ.y),
                days: [],
                events: []
            };
            w.days.forEach(function (dd) {
                week.days.push({
                    n: dd.name, jd: dd.jd, gd: dd.gd, hol: !!dd.isHoliday, today: !!dd.isToday,
                    /* ✅ v2.8.14 — تاریخ کامل هر روز برای باز-لنگر روز در جاوا */
                    jdate: dd.jdate || '', gf: dd.gfull || ''
                });
            });
            /* ✅ v2.8.15 — سقف ۴۰ رویداد در هر هفته: ویجت گوشی همهٔ رویدادها را
               با اسکرول نشان می‌دهد (ListView)؛ در حالت پشتیبان تا ۱۶ ردیف استاتیک */
            w.events.slice(0, 40).forEach(function (ev) {
                var dd = String(ev.date).split('/');
                week.events.push({
                    d: toFa(dd[2]) + ' ' + JALALI_MONTHS[Number(dd[1]) - 1],
                    t: String(ev.title || ''),
                    tm: ev.time ? toFaTime(ev.time) : '',
                    hol: !!ev.isHoliday
                });
            });
            data.weeks.push(week);
        }
        return data;
    }

    function pushCalendarWidget(silent) {
        var P = getParsis();
        if (!P || !P.pushCalendarWidgetData) return;
        try {
            var data = buildCalendarNativeData();
            if (!data) return;
            P.pushCalendarWidgetData({ json: JSON.stringify(data) }).then(function () {
                if (!silent && typeof showToast === 'function') showToast('📅 ویجت تقویم هفتگی گوشی به‌روزرسانی شد');
                updateCalWidgetStatus();
            }).catch(function () {});
        } catch (e) {}
    }

    function updateCalWidgetStatus() {
        var el = document.getElementById('set-calw-status');
        if (!el) return;
        var P = getParsis();
        if (!P || !P.pushCalendarWidgetData) { el.textContent = '— فقط در اپ اندروید'; el.style.color = '#64748b'; return; }
        var data = buildCalendarNativeData();
        el.textContent = data
            ? '✅ آماده — ' + toFa(data.events.length) + ' رویداد این هفته ارسال شد (همهٔ رویدادها + اسکرول در ویجت گوشی)'
            : '…';
        el.style.color = '#166534';
    }

    /* ---------- 📌 افزودن ویجت تقویم به صفحه اصلی (اندروید ۸+) ---------- */
    async function pinCalendarWidget() {
        var P = getParsis();
        if (!P || !P.pinCalendarWidget) {
            toast('این قابلیت فقط در اپ اندروید است.');
            return;
        }
        try {
            var r = await P.pinCalendarWidget();
            if (r && r.ok) toast('📌 پنجرهٔ افزودن ویجت باز شد — «افزودن ویجت» را بزنید');
            else toast('این لانچر پین خودکار را پشتیبانی نمی‌کند — روی صفحه اصلی انگشت نگه دارید ← Widgets ← پارسیس ← تقویم هفتگی');
        } catch (e) {
            toast('پین ویجت ناموفق بود — از راه دستی (Widgets) اضافه کنید');
        }
    }

    /* ============================================================
       ✅ v2.7.3 — پس‌زمینهٔ «تقویم هفتگی» برای صفحه قفل / صفحه اصلی
       درخواست کاربر: ویجت تقویم به صفحه قفل هم «به‌عنوان پس‌زمینه» برود.
       اندروید (۵ به بعد) اجازهٔ ویجت روی قفل را نمی‌دهد؛ راه استاندارد =
       رندر تقویم هفته (ساعت + تاریخ + روزها + رویدادها) به تصویر PNG و
       تنظیم به‌عنوان Wallpaper قفل (WallpaperManager + FLAG_LOCK).
       ============================================================ */
    function drawCalendarWallpaper(scale) {
        scale = scale || 1;
        var W = 1080 * scale, H = 2160 * scale;
        var d = (typeof window.buildCalendarWidgetData === 'function') ? window.buildCalendarWidgetData(0) : null;
        if (!d || !d.days) return null;
        var canvas = document.createElement('canvas');
        canvas.width = W; canvas.height = H;
        var x = canvas.getContext('2d');

        /* پس‌زمینه */
        var g = x.createLinearGradient(0, 0, W, H);
        g.addColorStop(0, '#04241b');
        g.addColorStop(0.5, '#033528');
        g.addColorStop(1, '#02160f');
        x.fillStyle = g;
        x.fillRect(0, 0, W, H);

        /* الگوی نقطه‌ای */
        x.fillStyle = 'rgba(255,255,255,0.045)';
        var dotGap = 34 * scale;
        for (var py = dotGap / 2; py < H; py += dotGap) {
            for (var px = dotGap / 2; px < W; px += dotGap) {
                x.beginPath();
                x.arc(px, py, 1.6 * scale, 0, Math.PI * 2);
                x.fill();
            }
        }

        var faFont = '"Vazirmatn", Tahoma, sans-serif';
        var aJ = d.anchorJ, aG = d.anchorG;
        var now = new Date();
        var hh = pad2(now.getHours()), mm = pad2(now.getMinutes());

        var cx = W / 2;
        x.textAlign = 'center';
        x.textBaseline = 'middle';

        /* ساعت بزرگ */
        x.fillStyle = '#ffffff';
        x.font = '900 ' + Math.round(150 * scale) + 'px ' + faFont;
        x.fillText(toFa(hh) + ':' + toFa(mm), cx, 300 * scale);

        /* تاریخ شمسی */
        x.fillStyle = '#d1fae5';
        x.font = '900 ' + Math.round(52 * scale) + 'px ' + faFont;
        x.fillText(WEEKDAYS_FA[aJ.wd] + ' ' + toFa(aJ.d) + ' ' + JALALI_MONTHS[aJ.m - 1] + ' ' + toFa(aJ.y), cx, 430 * scale);

        /* تاریخ میلادی */
        x.fillStyle = 'rgba(209,250,229,0.65)';
        x.font = '700 ' + Math.round(34 * scale) + 'px ' + faFont;
        x.fillText(WEEKDAYS_FA[aJ.wd] + ' ' + toFa(aG.d) + ' ' + GREG_MONTHS[aG.m] + ' ' + toFa(aG.y), cx, 492 * scale);

        /* خط جداکننده */
        x.strokeStyle = 'rgba(255,255,255,0.18)';
        x.lineWidth = 2 * scale;
        x.beginPath();
        x.moveTo(90 * scale, 560 * scale);
        x.lineTo(W - 90 * scale, 560 * scale);
        x.stroke();

        /* روزهای هفته — از راست (شنبه) */
        var cellW = (W - 120 * scale - 6 * 12 * scale) / 7;
        var cellH = 190 * scale;
        var cellY = 610 * scale;
        for (var i = 0; i < 7; i++) {
            var dd = d.days[i];
            var col = 6 - i; /* راست = شنبه در بوم LTR */
            var cellX = 60 * scale + col * (cellW + 12 * scale);
            var nameCol = 'rgba(255,255,255,0.75)';
            var numCol = '#f8fafc';
            if (dd.isHoliday) {
                x.fillStyle = 'rgba(220,38,38,0.30)';
                roundedRect(x, cellX, cellY, cellW, cellH, 22 * scale);
                x.fill();
                x.strokeStyle = 'rgba(248,113,113,0.55)';
                x.lineWidth = 2 * scale;
                roundedRect(x, cellX, cellY, cellW, cellH, 22 * scale);
                x.stroke();
                nameCol = '#fecaca';
                numCol = '#fecaca';
            } else {
                x.fillStyle = 'rgba(255,255,255,0.09)';
                roundedRect(x, cellX, cellY, cellW, cellH, 22 * scale);
                x.fill();
            }
            if (dd.isToday) {
                x.strokeStyle = '#34d399';
                x.lineWidth = 4 * scale;
                roundedRect(x, cellX, cellY, cellW, cellH, 22 * scale);
                x.stroke();
                nameCol = '#6ee7b7';
                numCol = '#ffffff';
            }
            x.textAlign = 'center';
            x.fillStyle = nameCol;
            x.font = '800 ' + Math.round(34 * scale) + 'px ' + faFont;
            x.fillText(dd.name, cellX + cellW / 2, cellY + 52 * scale);
            x.fillStyle = numCol;
            x.font = '900 ' + Math.round(62 * scale) + 'px ' + faFont;
            x.fillText(dd.jd, cellX + cellW / 2, cellY + 122 * scale);
            x.fillStyle = 'rgba(255,255,255,0.38)';
            x.font = '600 ' + Math.round(26 * scale) + 'px ' + faFont;
            x.fillText(dd.gd, cellX + cellW / 2, cellY + 166 * scale);
        }

        /* رویدادها */
        var evY = 870 * scale;
        var evs = d.events.slice(0, 9);
        x.textAlign = 'right';
        x.fillStyle = 'rgba(255,255,255,0.8)';
        x.font = '900 ' + Math.round(40 * scale) + 'px ' + faFont;
        var title = 'تعطیلات و رویدادهای این هفته' + (d.events.length > 9 ? ' (' + toFa(d.events.length) + ')' : '');
        x.fillText(title, W - 90 * scale, evY);
        evY += 46 * scale;

        if (evs.length === 0) {
            x.fillStyle = 'rgba(255,255,255,0.45)';
            x.font = '700 ' + Math.round(32 * scale) + 'px ' + faFont;
            x.fillText('— تعطیلی یا رویداد ویژه‌ای در این هفته نیست', W - 90 * scale, evY + 30 * scale);
        }
        for (var k = 0; k < evs.length; k++) {
            var ev = evs[k];
            var rowH = 92 * scale;
            var rowY = evY + k * (rowH + 14 * scale);
            if (ev.hol) {
                x.fillStyle = 'rgba(220,38,38,0.24)';
                roundedRect(x, 60 * scale, rowY, W - 120 * scale, rowH, 18 * scale);
                x.fill();
                x.strokeStyle = 'rgba(248,113,113,0.45)';
                x.lineWidth = 2 * scale;
                roundedRect(x, 60 * scale, rowY, W - 120 * scale, rowH, 18 * scale);
                x.stroke();
            } else {
                x.fillStyle = 'rgba(255,255,255,0.07)';
                roundedRect(x, 60 * scale, rowY, W - 120 * scale, rowH, 18 * scale);
                x.fill();
            }
            /* تاریخ (سمت راست) */
            x.textAlign = 'right';
            x.fillStyle = ev.hol ? '#fca5a5' : '#6ee7b7';
            x.font = '900 ' + Math.round(30 * scale) + 'px ' + faFont;
            x.fillText(ev.date.split('/')[2] ? toFa(ev.date.split('/')[2]) + ' ' + (JALALI_MONTHS[Number(ev.date.split('/')[1]) - 1] || '') : '', W - 100 * scale, rowY + rowH / 2);
            /* عنوان */
            x.fillStyle = '#f1f5f9';
            x.font = '800 ' + Math.round(34 * scale) + 'px ' + faFont;
            var maxTw = W - 120 * scale - 260 * scale;
            x.fillText(truncateCanvasText(x, ev.title, maxTw), W - 100 * scale - 250 * scale, rowY + rowH / 2);
        }

        /* امضا */
        x.textAlign = 'center';
        x.fillStyle = 'rgba(255,255,255,0.35)';
        x.font = '700 ' + Math.round(30 * scale) + 'px ' + faFont;
        x.fillText('پارسیس — حسابداری هوشمند' + (typeof APP_VERSION !== 'undefined' ? ' (' + toFa(APP_VERSION) + ')' : ''), cx, H - 80 * scale);

        return canvas;
    }

    function roundedRect(x, rx, ry, rw, rh, r) {
        x.beginPath();
        x.moveTo(rx + r, ry);
        x.lineTo(rx + rw - r, ry);
        x.quadraticCurveTo(rx + rw, ry, rx + rw, ry + r);
        x.lineTo(rx + rw, ry + rh - r);
        x.quadraticCurveTo(rx + rw, ry + rh, rx + rw - r, ry + rh);
        x.lineTo(rx + r, ry + rh);
        x.quadraticCurveTo(rx, ry + rh, rx, ry + rh - r);
        x.lineTo(rx, ry + r);
        x.quadraticCurveTo(rx, ry, rx + r, ry);
        x.closePath();
    }

    function truncateCanvasText(x, txt, maxW) {
        txt = String(txt || '');
        if (x.measureText(txt).width <= maxW) return txt;
        var s = txt;
        while (s.length > 3 && x.measureText(s + '…').width > maxW) s = s.slice(0, -1);
        return s + '…';
    }

    /* ✅ v2.7.4 — پس‌زمینهٔ «ماه کامل» برای صفحهٔ قفل — درخواست کاربر:
       «می‌خوام از این ویجت لایو به عنوان لاک اسکرین گوشم استفاده کنم».
       اندروید ۱۳ اجازهٔ ویجت زنده روی صفحهٔ قفل را نمی‌دهد (از اندروید ۵ حذف شده)؛
       بهترین راه‌حل استاندارد: رندر کل ماه (شبکهٔ روزها + امروز + تعطیل‌ها +
       مناسبت‌های امروز) به تصویر PNG و تنظیم روی Wallpaper قفل (FLAG_LOCK). */
    function drawCalendarMonthWallpaper(scale) {
        scale = scale || 1;
        var W = 1080 * scale, H = 2160 * scale;
        var PE = window.ParsisCalendarEvents;
        if (!PE || typeof toJalali !== 'function') return null;

        var now = new Date();
        var tJ = toJalali(now.getFullYear(), now.getMonth() + 1, now.getDate());
        var jy = tJ[0], jm = tJ[1];

        /* مرزهای ماه جاری شمسی */
        var firstG = PE.jalaliToGregorianLocal(jy, jm, 1);
        var nm = jm + 1, ny = jy;
        if (nm > 12) { nm = 1; ny++; }
        var nextG = PE.jalaliToGregorianLocal(ny, nm, 1);
        var gEndD = new Date(nextG[0], nextG[1] - 1, nextG[2]);
        gEndD.setDate(gEndD.getDate() - 1);
        var eJ = toJalali(gEndD.getFullYear(), gEndD.getMonth() + 1, gEndD.getDate());
        var lastDay = eJ[2];

        var startStr = jy + '/' + pad2(jm) + '/' + pad2(1);
        var endStr = jy + '/' + pad2(jm) + '/' + pad2(lastDay);

        /* رویدادهای ماه (پیش‌فرض + ثبت‌شدهٔ کاربر) به تفکیک روز */
        var evByDay = {};
        var allEv = [];
        try { allEv = allEv.concat(PE.getEventsInRange(startStr, endStr) || []); } catch (e1) {}
        try {
            if (typeof calBuildAllEvents === 'function') {
                calBuildAllEvents().forEach(function (ev) {
                    if (ev.builtin) return;
                    if (ev.date < startStr || ev.date > endStr) return;
                    allEv.push(ev);
                });
            }
        } catch (e2) {}
        allEv.forEach(function (ev) {
            if (!evByDay[ev.date]) evByDay[ev.date] = [];
            evByDay[ev.date].push(ev);
        });

        var canvas = document.createElement('canvas');
        canvas.width = W; canvas.height = H;
        var x = canvas.getContext('2d');

        /* پس‌زمینه — همان زبان بصری ویجت هفتگی */
        var g = x.createLinearGradient(0, 0, W, H);
        g.addColorStop(0, '#04241b');
        g.addColorStop(0.5, '#033528');
        g.addColorStop(1, '#02160f');
        x.fillStyle = g;
        x.fillRect(0, 0, W, H);
        x.fillStyle = 'rgba(255,255,255,0.045)';
        var dotGap = 34 * scale;
        for (var py = dotGap / 2; py < H; py += dotGap) {
            for (var px = dotGap / 2; px < W; px += dotGap) {
                x.beginPath();
                x.arc(px, py, 1.6 * scale, 0, Math.PI * 2);
                x.fill();
            }
        }

        var faFont = '"Vazirmatn", Tahoma, sans-serif';
        var cx = W / 2;
        x.textAlign = 'center';
        x.textBaseline = 'middle';

        /* سربرگ: نام ماه + سال */
        x.fillStyle = '#ffffff';
        x.font = '900 ' + Math.round(96 * scale) + 'px ' + faFont;
        x.fillText(JALALI_MONTHS[jm - 1] + ' ' + toFa(jy), cx, 220 * scale);
        x.fillStyle = 'rgba(209,250,229,0.6)';
        x.font = '700 ' + Math.round(34 * scale) + 'px ' + faFont;
        x.fillText('تقویم ماه — پارسیس', cx, 300 * scale);

        /* امروز — نوار سبز */
        var todayStr = tJ[0] + '/' + pad2(tJ[1]) + '/' + pad2(tJ[2]);
        var todayEvents = evByDay[todayStr] || [];
        x.textAlign = 'center';
        x.fillStyle = 'rgba(16,185,129,0.22)';
        roundedRect(x, 90 * scale, 350 * scale, W - 180 * scale, 120 * scale, 26 * scale);
        x.fill();
        x.strokeStyle = 'rgba(52,211,153,0.55)';
        x.lineWidth = 2.5 * scale;
        roundedRect(x, 90 * scale, 350 * scale, W - 180 * scale, 120 * scale, 26 * scale);
        x.stroke();
        x.fillStyle = '#6ee7b7';
        x.font = '900 ' + Math.round(42 * scale) + 'px ' + faFont;
        x.fillText(WEEKDAYS_FA[tJ.wd === undefined ? new Date().getDay() : tJ.wd] + ' ' + toFa(tJ[2]) + ' ' + JALALI_MONTHS[tJ[1] - 1] + ' ' + toFa(tJ[0]), cx, 412 * scale);

        /* سطر نام روزها — از راست: شنبه */
        var gridTop = 530 * scale;
        var gridPad = 70 * scale;
        var gap = 10 * scale;
        var cellW = (W - 2 * gridPad - 6 * gap) / 7;
        var cellH = 130 * scale;
        var FA_WD = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];
        x.font = '800 ' + Math.round(34 * scale) + 'px ' + faFont;
        for (var w = 0; w < 7; w++) {
            var wcol = 6 - w;
            var wx = gridPad + wcol * (cellW + gap) + cellW / 2;
            x.fillStyle = (w === 6) ? '#fca5a5' : 'rgba(255,255,255,0.65)';
            x.fillText(FA_WD[w], wx, gridTop + 20 * scale);
        }
        gridTop += 60 * scale;

        /* شبکهٔ روزها — ردیف‌ها از بالا */
        var maxRows = 6;
        var firstG = new Date(firstG[0], firstG[1] - 1, firstG[2]);
        var firstWd = (firstG.getDay() + 1) % 7; /* شنبه = 0 */
        for (var row = 0; row < maxRows; row++) {
            var rowY = gridTop + row * (cellH + gap);
            if (rowY + cellH > 1540 * scale) break;
            for (var colIdx = 0; colIdx < 7; colIdx++) {
                var col = 6 - colIdx; /* راست = شنبه */
                var dayNum = row * 7 + colIdx + 1 - firstWd;
                if (dayNum < 1 || dayNum > lastDay) continue;
                var dateStr = jy + '/' + pad2(jm) + '/' + pad2(dayNum);
                var cellX = gridPad + col * (cellW + gap);
                var dayEvs = evByDay[dateStr] || [];
                var isHol = false;
                for (var q = 0; q < dayEvs.length; q++) { if (dayEvs[q].cat === 'holiday') { isHol = true; break; } }
                var isFri = (((dayNum - 1 + firstWd) % 7) === 6);
                var isToday = (dateStr === todayStr);

                if (isToday) {
                    x.fillStyle = 'rgba(16,185,129,0.32)';
                    roundedRect(x, cellX, rowY, cellW, cellH, 18 * scale);
                    x.fill();
                    x.strokeStyle = '#34d399';
                    x.lineWidth = 3.5 * scale;
                    roundedRect(x, cellX, rowY, cellW, cellH, 18 * scale);
                    x.stroke();
                } else if (isHol || isFri) {
                    x.fillStyle = 'rgba(220,38,38,0.18)';
                    roundedRect(x, cellX, rowY, cellW, cellH, 18 * scale);
                    x.fill();
                } else {
                    x.fillStyle = 'rgba(255,255,255,0.06)';
                    roundedRect(x, cellX, rowY, cellW, cellH, 18 * scale);
                    x.fill();
                }

                x.textAlign = 'center';
                x.fillStyle = isToday ? '#ffffff' : (isHol || isFri ? '#fda4a4' : '#f1f5f9');
                x.font = '900 ' + Math.round(46 * scale) + 'px ' + faFont;
                x.fillText(toFa(dayNum), cellX + cellW / 2, rowY + cellH / 2 - 12 * scale);

                /* نقطه‌های رویداد زیر عدد (حداکثر ۵ نقطه) */
                var dots = dayEvs.slice(0, 5);
                if (dots.length) {
                    var dGap = 18 * scale;
                    var dStart = cellX + cellW / 2 - ((dots.length - 1) * dGap) / 2;
                    for (var dq = 0; dq < dots.length; dq++) {
                        var dc = dots[dq].cat === 'holiday' ? '#f87171'
                               : dots[dq].cat === 'lunar' ? '#a78bfa'
                               : dots[dq].cat === 'iran' ? '#2dd4bf'
                               : dots[dq].cat === 'world' ? '#c4b5fd'
                               : dots[dq].cat === 'ancient' ? '#fbbf24'
                               : '#60a5fa';
                        x.fillStyle = dc;
                        x.beginPath();
                        x.arc(dStart + dq * dGap, rowY + cellH / 2 + 34 * scale, 5 * scale, 0, Math.PI * 2);
                        x.fill();
                    }
                }
            }
        }

        /* مناسبت‌های امروز */
        x.textAlign = 'right';
        x.fillStyle = 'rgba(255,255,255,0.8)';
        x.font = '900 ' + Math.round(40 * scale) + 'px ' + faFont;
        x.fillText('مناسبت‌های امروز', W - 90 * scale, 1620 * scale);
        var sigY = 1700 * scale;
        if (!todayEvents.length) {
            x.fillStyle = 'rgba(255,255,255,0.45)';
            x.font = '700 ' + Math.round(32 * scale) + 'px ' + faFont;
            x.fillText('— مناسبت ویژه‌ای امروز نیست', W - 90 * scale, sigY);
        } else {
            var tEvs = todayEvents.slice(0, 4);
            for (var tq = 0; tq < tEvs.length; tq++) {
                var tRowY = sigY + tq * 74 * scale;
                var tEv = tEvs[tq];
                var holB = tEv.cat === 'holiday';
                x.fillStyle = holB ? 'rgba(220,38,38,0.24)' : 'rgba(255,255,255,0.07)';
                roundedRect(x, 60 * scale, tRowY, W - 120 * scale, 62 * scale, 16 * scale);
                x.fill();
                x.fillStyle = holB ? '#fca5a5' : '#6ee7b7';
                x.font = '800 ' + Math.round(30 * scale) + 'px ' + faFont;
                x.fillText(tEv.title, W - 100 * scale, tRowY + 31 * scale);
            }
        }

        /* امضا */
        x.textAlign = 'center';
        x.fillStyle = 'rgba(255,255,255,0.35)';
        x.font = '700 ' + Math.round(30 * scale) + 'px ' + faFont;
        x.fillText('پارسیس — حسابداری هوشمند' + (typeof APP_VERSION !== 'undefined' ? ' (' + toFa(APP_VERSION) + ')' : ''), cx, H - 70 * scale);

        return canvas;
    }

    /* پیش‌نمایش پس‌زمینه (در مرورگر هم کار می‌کند — با دانلود تصویر)
       ✅ v2.7.4 — دو نمای هفتگی/ماه کامل + دکمهٔ «هر دو» + توضیح اندروید ۱۳ */
    function openWallpaperPreview() {
        var __view = 'week';
        var ov = document.createElement('div');
        ov.id = 'calw-wp-overlay';
        ov.className = 'overlay show';
        ov.style.zIndex = '960';
        var m = document.createElement('div');
        m.id = 'calw-wp-modal';
        m.className = 'modal show';
        m.style.maxWidth = '380px';
        m.style.zIndex = '965';
        m.innerHTML = ''
            + '<div class="modal-head"><h2>🖼 پس‌زمینهٔ تقویم — صفحه قفل / صفحه اصلی</h2><button id="calw-wp-close" class="close-btn">×</button></div>'
            + '<div class="modal-body" style="text-align:center">'
            +   '<div style="display:flex;gap:8px;margin-bottom:10px">'
            +     '<button id="calw-wp-vw" class="btn-secondary" style="flex:1">🗓 نمای هفتگی</button>'
            +     '<button id="calw-wp-vm" class="btn-secondary" style="flex:1">📅 ماه کامل</button>'
            +   '</div>'
            +   '<div id="calw-wp-imgbox"><img id="calw-wp-img" alt="پیش‌نمایش" style="width:100%;max-width:260px;border-radius:14px;box-shadow:0 12px 40px rgba(0,0,0,.35)"></div>'
            +   '<p style="font-size:.72rem;color:#64748b;line-height:1.9;margin-top:10px">'
            +     '💡 <b>ویجت زندهٔ صفحهٔ قفل</b> (اندروید ۱۳+) از تنظیمات ← بخش «🤖 اندروید» ← «ویجت تقویم هفتگی روی گوشی» با کلید «📱 ویجت زندهٔ صفحهٔ قفل» روشن می‌شود و با دکمهٔ پاور روی صفحهٔ قفل می‌ماند. این تصویرِ پس‌زمینه، گزینهٔ ثابت و زیبای مکمل است — برای مناسبت‌های تازه هر چند روز یک‌بار دوباره تنظیمش کنید (فقط یک لمس).'
            +   '</p>'
            + '</div>'
            + '<div class="modal-foot" style="display:flex;gap:8px;flex-wrap:wrap">'
            +   '<button id="calw-wp-close2" class="btn-secondary" style="flex:1">بستن</button>'
            +   '<a id="calw-wp-dl" class="btn-secondary" style="flex:1;text-decoration:none;text-align:center;padding:10px 12px" download="parsis-calendar-wallpaper.png" href="#">⬇️ دانلود</a>'
            +   '<button id="calw-wp-lock" class="btn-primary" style="flex:1">🖼 صفحه قفل</button>'
            +   '<button id="calw-wp-home" class="btn-primary" style="flex:1">🖼 صفحه اصلی</button>'
            +   '<button id="calw-wp-both" class="btn-primary" style="flex:1;min-width:120px">🖼 هر دو</button>'
            + '</div>';
        document.body.appendChild(ov);
        document.body.appendChild(m);

        function draw() {
            var canvas = (__view === 'month') ? drawCalendarMonthWallpaper(0.5) : drawCalendarWallpaper(0.5);
            if (!canvas) {
                document.getElementById('calw-wp-imgbox').innerHTML = '<p style="color:#b45309;font-size:.75rem">داده‌ای برای ساخت تصویر نیست</p>';
                return;
            }
            var url = canvas.toDataURL('image/png');
            var img = document.getElementById('calw-wp-img');
            if (img) { img.src = url; img.style.display = ''; }
            var dl = document.getElementById('calw-wp-dl');
            if (dl) dl.href = url;
        }
        function markViewBtns() {
            var bw = document.getElementById('calw-wp-vw');
            var bm = document.getElementById('calw-wp-vm');
            if (bw) bw.style.background = (__view === 'week') ? 'var(--primary,#0ea5e9)' : '';
            if (bm) bm.style.background = (__view === 'month') ? 'var(--primary,#0ea5e9)' : '';
        }
        function close() {
            if (ov.parentNode) ov.parentNode.removeChild(ov);
            if (m.parentNode) m.parentNode.removeChild(m);
        }
        document.getElementById('calw-wp-close').onclick = close;
        document.getElementById('calw-wp-close2').onclick = close;
        ov.onclick = close;
        document.getElementById('calw-wp-vw').onclick = function () { __view = 'week'; markViewBtns(); draw(); };
        document.getElementById('calw-wp-vm').onclick = function () { __view = 'month'; markViewBtns(); draw(); };
        document.getElementById('calw-wp-lock').onclick = function () { setCalendarWallpaper(__view, 'lock'); };
        document.getElementById('calw-wp-home').onclick = function () { setCalendarWallpaper(__view, 'system'); };
        document.getElementById('calw-wp-both').onclick = function () { setCalendarWallpaper(__view, 'both'); };
        markViewBtns();
        draw();
    }

    async function setCalendarWallpaper(view, target) {
        var P = getParsis();
        if (!P || !P.setWallpaperFromBase64) {
            toast('تنظیم پس‌زمینه فقط در اپ اندروید است — می‌توانید تصویر را دانلود کنید.');
            return;
        }
        try {
            var canvas = (view === 'month') ? drawCalendarMonthWallpaper(1) : drawCalendarWallpaper(1);
            if (!canvas) { toast('ساخت تصویر ناموفق بود'); return; }
            /* ✅ v2.7.5 — JPEG با کیفیت بالا: حجم پل چند برابر کمتر و تنظیم سریع‌تر */
            var b64 = canvas.toDataURL('image/jpeg', 0.92).split(',')[1];
            var label = target === 'lock' ? 'صفحهٔ قفل' : (target === 'system' ? 'صفحهٔ اصلی' : 'قفل و صفحهٔ اصلی');
            toast('⏳ در حال تنظیم پس‌زمینهٔ ' + label + '…');
            var r = await P.setWallpaperFromBase64({ base64: b64, target: target || 'lock' });
            if (!r) { toast('⚠️ تنظیم پس‌زمینه پاسخ نداد — دوباره تلاش کنید'); return; }
            var lockOk = r.lockOk === true, sysOk = r.systemOk === true;
            var wantLock = (target === 'lock' || target === 'both');
            var wantSys = (target === 'system' || target === 'both');
            if (r.ok && ((wantLock && lockOk) || (wantSys && sysOk))) {
                if (wantLock && wantSys && lockOk && sysOk) toast('✅ پس‌زمینهٔ قفل و صفحهٔ اصلی تنظیم شد');
                else if (wantLock && lockOk) toast('✅ پس‌زمینهٔ صفحهٔ قفل تنظیم شد — قفل گوشی را باز کنید و ببینید');
                else if (wantSys && sysOk) toast('✅ پس‌زمینهٔ صفحهٔ اصلی تنظیم شد');
                /* اگر یکی از دو مسیر رد شد، راهنمای دستگاه نشان داده می‌شود */
                if (wantLock && !lockOk && wantSys && sysOk) {
                    toast('⚠️ صفحهٔ اصلی تنظیم شد؛ ولی قفل رد شد — راهنمای پایین را ببینید');
                    setTimeout(function () { showLockWallpaperHelp(view); }, 900);
                }
            } else {
                toast('⚠️ تنظیم پس‌زمینهٔ ' + label + ' ناموفق بود');
                if (wantLock) setTimeout(function () { showLockWallpaperHelp(view); }, 700);
            }
        } catch (e) {
            toast('⚠️ خطا در ساخت/تنظیم تصویر' + (e && e.message ? ' — ' + e.message : ''));
        }
    }

    /* ✅ v2.7.5 — راهنمای گوشی‌هایی که والپیپر قفل را از سرویس خودشان می‌گیرند */
    function showLockWallpaperHelp(view) {
        try {
            var old = document.getElementById('calw-wp-help');
            if (old) old.remove();
            var box = document.createElement('div');
            box.id = 'calw-wp-help';
            box.style.cssText = 'position:fixed;inset:0;background:rgba(2,6,23,.65);z-index:9999;display:flex;align-items:center;justify-content:center;padding:18px;backdrop-filter:blur(3px)';
            box.innerHTML = '<div style="background:#fff;border-radius:18px;max-width:420px;width:100%;padding:18px 16px;max-height:80vh;overflow:auto">'
                + '<div style="font-weight:900;color:#b91c1c;font-size:.95rem;margin-bottom:8px">🖼 والپیپر صفحهٔ قفل اعمال نشد؟</div>'
                + '<div style="font-size:.78rem;color:#334155;line-height:2">'
                + 'بسیاری از گوشی‌ها روی صفحهٔ قفل از «سرویس پس‌زمینهٔ خودشان» استفاده می‌کنند و والپیپر برنامه را نادیده می‌گیرند. بسته به برند گوشی:'
                + '<ul style="margin:8px 0 8px 0;padding-inline-start:20px">'
                + '<li><b>سامسونگ:</b> تنظیمات ← صفحهٔ قفل ← اگر «Dynamic Lock Screen / Wallpapers» یا «Wallpaper Carousel» فعال است خاموشش کنید و دوباره دکمهٔ «صفحه قفل» را بزنید.</li>'
                + '<li><b>شیائومی (MIUI):</b> تنظیمات ← Always-on display &amp; Lock screen ← گزینهٔ «Carousel / مجلهٔ قفل» را خاموش کنید.</li>'
                + '<li><b>هواوی/جی‌بلاگ:</b> تنظیمات ← Home &amp; Wallpaper ← Lock screen magazine را خاموش کنید.</li>'
                + '</ul>'
                + 'همچنین گاهی لازم است گوشی را یک بار قفل و باز کنید تا تصویر نو شود. اگر باز هم نشد، تصویر را «دانلود» کنید و از خود اپ تنظیم تصویر گوشی روی قفل بگذارید.'
                + '</div>'
                + '<button id="calw-wp-help-close" class="btn-primary" style="width:100%;margin-top:12px">فهمیدم</button>'
                + '</div>';
            document.body.appendChild(box);
            box.onclick = function (ev) { if (ev.target === box) box.remove(); };
            var btn = document.getElementById('calw-wp-help-close');
            if (btn) btn.onclick = function () { box.remove(); };
        } catch (e) {}
    }

    /* ============================================================
       رابط تنظیمات «🤖 اندروید»
       ============================================================ */
    function toast(msg) {
        if (typeof showToast === 'function') showToast(msg);
    }

    function updateWidgetStatus() {
        var el = document.getElementById('set-andr-widgets-status');
        if (!el) return;
        var P = getParsis();
        if (!P) { el.textContent = '— فقط در اپ اندروید'; el.style.color = '#64748b'; return; }
        el.textContent = '✅ داده ویجت‌ها ارسال شد (' + buildSnapshot().bank.rows.length + ' حساب بانکی)';
        el.style.color = '#166534';
    }

    async function requestSmsPerm() {
        var P = getParsis();
        if (!P || !P.requestSmsPermissions) { toast('این قابلیت فقط در اپ اندروید است.'); return 'browser'; }
        try {
            var r = await P.requestSmsPermissions();
            return r && r.granted ? 'granted' : 'denied';
        } catch (e) { return 'denied'; }
    }

    async function checkSmsPerm() {
        var P = getParsis();
        if (!P || !P.hasSmsPermission) return 'browser';
        try {
            var r = await P.hasSmsPermission();
            return r && r.granted ? 'granted' : 'denied';
        } catch (e) { return 'unknown'; }
    }

    function updateSmsStatus() {
        var el = document.getElementById('set-andr-sms-status');
        if (!el) return;
        var P = getParsis();
        if (!P) { el.textContent = '— فقط در اپ اندروید'; el.style.color = '#64748b'; return; }
        P.hasSmsPermission().then(function (r) {
            var smsOk = !!(r && r.granted);
            var notifOk = !!(r && r.notificationsGranted && r.notificationsEnabled);
            if (!smsOk) {
                el.textContent = '⛔ دسترسی دریافت/خواندن پیامک فعال نیست';
                el.style.color = '#b91c1c';
            } else if (!notifOk) {
                el.textContent = '⚠️ دریافت پیامک فعال است؛ اعلان‌ها مجوز یا اجازه نمایش ندارند';
                el.style.color = '#b45309';
            } else {
                el.textContent = '✅ دریافت پیامک و اعلان بانکی فعال است';
                el.style.color = '#166534';
            }
        }).catch(function () {
            el.textContent = '⚠️ وضعیت دسترسی پیامک قابل بررسی نیست';
            el.style.color = '#b45309';
        });
    }

    /* ============================================================
       ✅ v2.7.2 — دسترسی دوربین و آلارم دقیق (درخواست کاربر:
       «نرم‌افزار اندروید به فایل‌ها، دوربین و آلارم دسترسی داشته باشه»)
       ============================================================ */
    async function requestCameraPerm() {
        var P = getParsis();
        if (!P || !P.requestCameraAndMediaPermissions) {
            if (typeof showToast === 'function') showToast('این قابلیت فقط در اپ اندروید است.');
            return 'browser';
        }
        try {
            var r = await P.requestCameraAndMediaPermissions();
            return r && r.granted ? 'granted' : 'requested';
        } catch (e) { return 'denied'; }
    }

    async function checkCameraPerm() {
        var P = getParsis();
        if (!P || !P.hasCameraPermission) return 'browser';
        try {
            var r = await P.hasCameraPermission();
            return r && r.granted ? 'granted' : 'denied';
        } catch (e) { return 'unknown'; }
    }

    async function checkAlarmPerm() {
        var P = getParsis();
        if (!P || !P.hasExactAlarmPermission) return 'browser';
        try {
            var r = await P.hasExactAlarmPermission();
            return r && r.granted ? 'granted' : 'denied';
        } catch (e) { return 'unknown'; }
    }

    function requestAlarmPerm() {
        var P = getParsis();
        if (!P || !P.requestExactAlarmPermission) {
            if (typeof showToast === 'function') showToast('این قابلیت فقط در اپ اندروید است.');
            return;
        }
        try {
            P.requestExactAlarmPermission().then(function () {
                if (typeof showToast === 'function') showToast('⏰ صفحهٔ اجازهٔ آلارم دقیق باز شد — اجازه را فعال کنید');
                setTimeout(updateAlarmStatus, 2500);
            }).catch(function () {});
        } catch (e) {}
    }

    function updateCameraStatus() {
        var el = document.getElementById('set-andr-camera-status');
        if (!el) return;
        var P = getParsis();
        if (!P) { el.textContent = '— فقط در اپ اندروید'; el.style.color = '#64748b'; return; }
        checkCameraPerm().then(function (st) {
            if (st === 'granted') { el.textContent = '✅ دسترسی دوربین فعال است'; el.style.color = '#166534'; }
            else { el.textContent = '⛔ دسترسی دوربین داده نشده (برای عکس پیوست اسناد)'; el.style.color = '#b91c1c'; }
        });
    }

    function updateAlarmStatus() {
        var el = document.getElementById('set-andr-alarm-status');
        if (!el) return;
        var P = getParsis();
        if (!P) { el.textContent = '— فقط در اپ اندروید'; el.style.color = '#64748b'; return; }
        checkAlarmPerm().then(function (st) {
            if (st === 'granted') { el.textContent = '✅ آلارم دقیق فعال است (یادآورها سر وقت می‌آیند)'; el.style.color = '#166534'; }
            else { el.textContent = '⛔ آلارم دقیق فعال نیست (اندروید ۱۲+ — برای یادآورهای دقیق)'; el.style.color = '#b91c1c'; }
        });
    }

    /* ============================================================
       ✅ v2.7.7 — ویجت زندهٔ صفحهٔ قفل (نوتیفیکیشن همیشه‌روشن)
       اندروید ۱۳+ ویجتِ لاک‌اسکرین را حذف کرده؛ راه استاندارد = یک
       نوتیفیکیشنِ بی‌صدا و همیشه‌روشن با RemoteViews همان ویجت طراحی‌شده
       که روی صفحهٔ قفل دیده می‌شود (با دکمهٔ پاور، بلافاصله).
       ============================================================ */
    function updateLockNotifStatus() {
        var el = document.getElementById('set-calw-locknotif-status');
        if (!el) return;
        var P = getParsis();
        if (!P || !P.getLockCalStatus) { el.textContent = '— فقط در اپ اندروید'; el.style.color = '#64748b'; return; }
        P.getLockCalStatus().then(function (r) {
            r = r || {};
            var cb = document.getElementById('set-calw-locknotif-cb');
            if (cb && typeof cb.checked !== 'undefined' && r.enabled !== undefined) cb.checked = !!r.enabled;
            if (r.enabled && r.granted !== false) { el.textContent = '✅ فعال است — با قفل‌کردن گوشی (دکمهٔ پاور) ویجت تقویم روی صفحهٔ قفل دیده می‌شود'; el.style.color = '#166534'; }
            else if (r.enabled && r.granted === false) { el.textContent = '⛔ اجازهٔ نوتیفیکیشن داده نشده — فعال‌سازی دسترسی نوتیفیکیشن لازم است'; el.style.color = '#b91c1c'; }
            else { el.textContent = 'خاموش است'; el.style.color = '#64748b'; }
        }).catch(function () { el.textContent = '—'; });
    }

    function showNotifPermissionHelp() {
        try {
            var old = document.getElementById('calw-notif-help');
            if (old) old.remove();
            var box = document.createElement('div');
            box.id = 'calw-notif-help';
            box.style.cssText = 'position:fixed;inset:0;background:rgba(2,6,23,.65);z-index:9999;display:flex;align-items:center;justify-content:center;padding:18px;backdrop-filter:blur(3px)';
            box.innerHTML = '<div style="background:#fff;border-radius:18px;max-width:420px;width:100%;padding:18px 16px;max-height:80vh;overflow:auto">'
                + '<div style="font-weight:900;color:#b91c1c;font-size:.95rem;margin-bottom:8px">🔔 اجازهٔ نوتیفیکیشن داده نشده؟</div>'
                + '<div style="font-size:.78rem;color:#334155;line-height:2">'
                + 'ویجت زندهٔ صفحهٔ قفل از یک «نوتیفیکیشن همیشه‌روشن» ساخته می‌شود؛ پس اندروید به آن اجازهٔ نوتیفیکیشن می‌خواهد:'
                + '<ul style="margin:8px 0;padding-inline-start:20px">'
                + '<li>تنظیمات اندروید ← Applications ← <b>پارسیس</b> ← Notifications را روشن کنید.</li>'
                + '<li>اگر گزینهٔ «Lock screen notifications / نوتیفیکیشن‌های صفحهٔ قفل» جداگانه است، آن را روی <b>Show</b> بگذارید.</li>'
                + '<li>کانال «تقویم روی صفحهٔ قفل» هم باید روشن باشد.</li>'
                + '</ul>'
                + 'بعد از دادن اجازه، یک‌بار این کلید را خاموش و دوباره روشن کنید.'
                + '</div>'
                + '<button id="calw-notif-help-close" class="btn-primary" style="width:100%;margin-top:12px">فهمیدم</button>'
                + '</div>';
            document.body.appendChild(box);
            box.onclick = function (ev) { if (ev.target === box) box.remove(); };
            var btn = document.getElementById('calw-notif-help-close');
            if (btn) btn.onclick = function () { box.remove(); };
        } catch (e) {}
    }

    function bindSettings() {
        var smsBtn = document.getElementById('set-andr-sms-btn');
        if (smsBtn && !smsBtn._awBound) {
            smsBtn._awBound = true;
            smsBtn.addEventListener('click', async function () {
                var st = await requestSmsPerm();
                if (st === 'granted') toast('✅ دسترسی پیامک فعال شد');
                /* اجازه بده پنجره سیستم بسته شود بعد وضعیت را چک کن */
                setTimeout(updateSmsStatus, 1200);
            });
        }

        var impBtn = document.getElementById('set-andr-import-btn');
        if (impBtn && !impBtn._awBound) {
            impBtn._awBound = true;
            impBtn.addEventListener('click', async function () {
                var P = getParsis();
                if (!P || !P.readInboxSms) { toast('این قابلیت فقط در اپ اندروید است.'); return; }
                var st = await checkSmsPerm();
                if (st !== 'granted') { toast('ابتدا دسترسی پیامک را فعال کنید.'); return; }
                try {
                    var r = await P.readInboxSms({ days: 30, limit: 500 });
                    var items = (r && r.items) || [];
                    var added = 0;
                    if (typeof window.addSmsToInbox === 'function') {
                        for (var i = 0; i < items.length; i++) {
                            if (window.addSmsToInbox(String(items[i].body || ''), 'android-inbox').ok) added++;
                        }
                    }
                    if (typeof window.updateSmsBadge === 'function') window.updateSmsBadge();
                    toast(added ? '📥 ' + toFa(added) + ' پیامک بانکی از اینباکس اضافه شد' : 'پیامک بانکی جدیدی در اینباکس نیست');
                } catch (e) { toast('⚠️ خواندن اینباکس ناموفق بود'); }
            });
        }

        var liveCb = document.getElementById('set-andr-sms-live');
        if (liveCb && !liveCb._awBound) {
            liveCb._awBound = true;
            liveCb.checked = DB.load('androidSmsLive', true) !== false;
            liveCb.addEventListener('change', function () {
                DB.save('androidSmsLive', !!liveCb.checked);
                toast(liveCb.checked ? '📱 دریافت زنده پیامک فعال شد' : 'دریافت زنده پیامک خاموش شد');
            });
        }

        var wBtn = document.getElementById('set-andr-widgets-btn');
        if (wBtn && !wBtn._awBound) {
            wBtn._awBound = true;
            wBtn.addEventListener('click', function () {
                if (!getParsis()) { toast('این قابلیت فقط در اپ اندروید است.'); return; }
                pushWidgets(false);
            });
        }

        /* ✅ v2.7.2 — دوربین و آلارم دقیق */
        var camBtn = document.getElementById('set-andr-camera-btn');
        if (camBtn && !camBtn._awBound) {
            camBtn._awBound = true;
            camBtn.addEventListener('click', async function () {
                var st = await requestCameraPerm();
                if (st === 'granted') toast('✅ دسترسی دوربین و رسانه فعال است');
                else if (st === 'requested') toast('📱 پنجرهٔ اجازه باز شد — دسترسی را تأیید کنید');
                setTimeout(updateCameraStatus, 1600);
            });
        }

        var alarmBtn = document.getElementById('set-andr-alarm-btn');
        if (alarmBtn && !alarmBtn._awBound) {
            alarmBtn._awBound = true;
            alarmBtn.addEventListener('click', function () {
                requestAlarmPerm();
            });
        }

        /* ✅ v2.7.3 — ویجت نیتیو «تقویم هفتگی» + پس‌زمینهٔ قفل/صفحه اصلی */
        var calPinBtn = document.getElementById('set-calw-pin-btn');
        if (calPinBtn && !calPinBtn._awBound) {
            calPinBtn._awBound = true;
            calPinBtn.addEventListener('click', function () { pinCalendarWidget(); });
        }
        var calRefreshBtn = document.getElementById('set-calw-refresh-btn');
        if (calRefreshBtn && !calRefreshBtn._awBound) {
            calRefreshBtn._awBound = true;
            calRefreshBtn.addEventListener('click', function () {
                if (!getParsis()) { toast('این قابلیت فقط در اپ اندروید است.'); return; }
                pushCalendarWidget(false);
            });
        }
        var calPreviewBtn = document.getElementById('set-calw-preview-btn');
        if (calPreviewBtn && !calPreviewBtn._awBound) {
            calPreviewBtn._awBound = true;
            calPreviewBtn.addEventListener('click', function () { openWallpaperPreview(); });
        }
        var calLockWpBtn = document.getElementById('set-calw-lock-btn');
        if (calLockWpBtn && !calLockWpBtn._awBound) {
            calLockWpBtn._awBound = true;
            /* ✅ v2.7.4 — نمای ماه کامل (زیباتر و کاربردی‌تر برای قفل) */
            calLockWpBtn.addEventListener('click', function () { setCalendarWallpaper('month', 'lock'); });
        }
        var calHomeWpBtn = document.getElementById('set-calw-home-btn');
        if (calHomeWpBtn && !calHomeWpBtn._awBound) {
            calHomeWpBtn._awBound = true;
            calHomeWpBtn.addEventListener('click', function () { setCalendarWallpaper('week', 'system'); });
        }

        /* ✅ v2.7.7 — ویجت زندهٔ صفحهٔ قفل (نوتیفیکیشن همیشه‌روشن) — درخواست کاربر:
           «می‌خوام وقتی گوشیمو قفل می‌کنم با دکمهٔ پاور همان ویجت طراحی شده قابل دیدن باشد» */
        var lockNotifCb = document.getElementById('set-calw-locknotif-cb');
        if (lockNotifCb && !lockNotifCb._awBound) {
            lockNotifCb._awBound = true;
            lockNotifCb.addEventListener('change', async function () {
                var P = getParsis();
                if (!P || !P.setLockCalNotification) {
                    toast('این قابلیت فقط در اپ اندروید است.');
                    lockNotifCb.checked = false;
                    return;
                }
                try {
                    var r = await P.setLockCalNotification({ enabled: !!lockNotifCb.checked });
                    var granted = r && r.granted !== false;
                    if (lockNotifCb.checked) {
                        if (granted) toast('✅ ویجت زندهٔ تقویم روی صفحهٔ قفل فعال شد — گوشی را قفل کنید و ببینید');
                        else {
                            toast('⚠️ ابتدا اجازهٔ نوتیفیکیشن را در تنظیمات اندروید بدهید');
                            showNotifPermissionHelp();
                        }
                    } else toast('ویجت صفحهٔ قفل خاموش شد');
                } catch (e) { toast('⚠️ تنظیم ناموفق بود — دوباره تلاش کنید'); }
                updateLockNotifStatus();
            });
            updateLockNotifStatus();
        }

        /* وضعیت اولیه بخش‌ها */
        updateSmsStatus();
        updateWidgetStatus();
        updateCameraStatus();
        updateAlarmStatus();
        updateCalWidgetStatus();
    }

    /* اتصال پس از آماده شدن DOM */
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', function () { setTimeout(bindSettings, 900); });
    } else {
        setTimeout(bindSettings, 900);
    }

    /* ============================================================
       هک روی updateHomeWidgets — هر تغییر داده → ارسال اسنپ‌شات
       ============================================================ */
    function wrapUpdateHomeWidgets() {
        if (typeof window.updateHomeWidgets !== 'function') {
            setTimeout(wrapUpdateHomeWidgets, 400);
            return;
        }
        if (window.updateHomeWidgets.__widgetPushWrapped) return;
        var orig = window.updateHomeWidgets;
        window.updateHomeWidgets = function () {
            try { orig.apply(this, arguments); } catch (e) {}
            try { pushWidgets(true); } catch (e2) {}
            try { pushCalendarWidget(true); } catch (e3) {}   /* ✅ v2.7.3 */
        };
        window.updateHomeWidgets.__widgetPushWrapped = true;
        /* ارسال اولیه */
        setTimeout(function () { pushWidgets(true); }, 2500);
        setTimeout(function () { pushCalendarWidget(true); }, 3200);
    }
    wrapUpdateHomeWidgets();

    /* همگام‌سازی ویجت صفحهٔ اصلی پس از بازگشت برنامه به پیش‌زمینه؛
       تغییر رویدادها نباید به حذف و افزودن دوبارهٔ ویجت وابسته باشد. */
    function refreshNativeCalendarOnResume() {
        if (document.visibilityState === 'visible') {
            setTimeout(function () { pushCalendarWidget(true); }, 500);
            setTimeout(function () { pushCalendarWidget(true); }, 1800);
        }
    }
    document.addEventListener('visibilitychange', refreshNativeCalendarOnResume);
    window.addEventListener('pageshow', refreshNativeCalendarOnResume);
    window.addEventListener('focus', refreshNativeCalendarOnResume);

    /* رفرش دوره‌ای (هر ۱۰ دقیقه هنگام باز بودن اپ) */
    setInterval(function () { pushWidgets(true); }, 600000);
    setInterval(function () { pushCalendarWidget(true); }, 600000);

    window.ParsisNativeWidgets = {
        buildSnapshot: buildSnapshot,
        pushWidgets: pushWidgets,
        buildCalendarNativeData: buildCalendarNativeData,
        pushCalendarWidget: pushCalendarWidget,
        updateCalWidgetStatus: updateCalWidgetStatus,
        pinCalendarWidget: pinCalendarWidget,
        openWallpaperPreview: openWallpaperPreview,
        setCalendarWallpaper: setCalendarWallpaper,
        drawCalendarWallpaper: drawCalendarWallpaper,
        drawCalendarMonthWallpaper: drawCalendarMonthWallpaper,
        updateWidgetStatus: updateWidgetStatus,
        updateSmsStatus: updateSmsStatus,
        updateCameraStatus: updateCameraStatus,
        updateAlarmStatus: updateAlarmStatus,
        requestAlarmPerm: requestAlarmPerm,
        updateLockNotifStatus: updateLockNotifStatus,
        showNotifPermissionHelp: showNotifPermissionHelp
    };

    console.log('✅ [modules/native-widgets.js] loaded — v2.7.7 (ویجت زندهٔ صفحهٔ قفل با نوتیفیکیشن همیشه‌روشن)');
})();
