/* ============================================================
   پارسیس — آلارم رویدادهای تقویم (✅ v2.7.11 — بازنویسی اساسی)
   مسیر: js/modules/calendar-notifications.js

   ✅ v2.7.11 — درخواست کاربر:
     «آلارم رویدادها کار نمی‌کنه، درستش کن، اساسی درستش کن»

   چرا آلارم‌های قبلی ناپایدار بود؟
     • زمان‌بندی با پلاگین Capacitor LocalNotifications انجام می‌شد که:
       - channelId داخل schedule{} قرار می‌گرفت (جایگاه اشتباه) → نوتیف‌ها
         به کانال پیش‌فرض می‌رفتند (بدون پاپ‌آپ/صدا در خیلی از گوشی‌ها)
       - روی اندروید ۱۲+ بدون «آلارم دقیق» بی‌صدا به حالت inexact
         می‌افتاد و آلارم‌ها ساعت‌ها تأخیر می‌خوردند یا کلاً نمی‌آمدند
       - کنترلی روی Doze/بهینه‌سازی باتری و ری‌استارت گوشی نداشت
       - صدای آلارم قابل انتخاب نبود

   معماری جدید (نیتیو، مستقل از اپ):
     • زمان‌بندی: Parsis.calAlarmSchedule → AlarmManager.setAlarmClock
       (دقیق حتی در Doze، آیکن آلارم در استاتوس‌بار مثل ساعت گوشی)
     • در لحظهٔ آلارم: CalAlarmReceiver → نوتیفیکیشن اهمیت بالا +
       Full-Screen Intent روی صفحهٔ قفل + CalAlarmService (سرویس
       پیش‌زمینه) که صدای انتخابی کاربر را تا ۶۰ ثانیه تکرار می‌کند
     • پس از ری‌استارت گوشی: CalAlarmBootReceiver دوباره همهٔ آلارم‌های
       آینده را ثبت می‌کند
     • صدای آلارم: از آلارم‌های سیستم یا فایل منیجر/موزیک‌های گوشی —
       در «⚙️ تنظیمات» ماژول تقویم
   ============================================================ */
'use strict';

(function () {

    var CFG_KEY   = 'androidCalNotifs';
    var LINK_KEY  = 'calNotifLinks';   /* نگاشت id عددی → {rawId, date} */
    var MAX_DAYS  = 45;
    var MAX_NOTIFS = 90;

    function isNative() {
        try {
            return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
        } catch (e) { return false; }
    }

    function getParsis() {
        if (!isNative()) return null;
        try {
            return (window.Capacitor.Plugins && window.Capacitor.Plugins.Parsis) || null;
        } catch (e) { return null; }
    }

    function getLN() {
        if (!isNative()) return null;
        try {
            return (window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications) || null;
        } catch (e) { return null; }
    }

    function getCfg() {
        var c = DB.load(CFG_KEY, { enabled: false });
        if (!c || typeof c !== 'object') c = { enabled: false };
        c.enabled = !!c.enabled;
        return c;
    }
    function saveCfg(c) { DB.save(CFG_KEY, c); }

    function hashId(s) {
        var h = 0;
        s = 'parsis-cal-' + s;
        for (var i = 0; i < s.length; i++) {
            h = ((h << 5) - h) + s.charCodeAt(i);
            h |= 0;
        }
        return Math.abs(h) % 1900000000;
    }

    /* تبدیل (تاریخ شمسی + ساعت) → epoch محلی */
    function jalaliTimeToEpoch(dateStr, hhmm) {
        try {
            var p = String(dateStr || '').split('/').map(Number);
            if (p.length !== 3 || isNaN(p[0]) || isNaN(p[1]) || isNaN(p[2])) return null;
            var g = jalaliToGregorian(p[0], p[1], p[2]);
            var t = String(hhmm || '09:00').split(':').map(Number);
            var hh = (t.length === 2 && !isNaN(t[0])) ? t[0] : 9;
            var mm = (t.length === 2 && !isNaN(t[1])) ? t[1] : 0;
            return new Date(g[0], g[1] - 1, g[2], hh, mm, 0).getTime();
        } catch (e) { return null; }
    }

    function toFaTime(s) {
        return String(s || '').replace(/\d/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'[d]; });
    }
    function toFa(v) {
        return String(v).replace(/\d/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'[d]; });
    }

    /* ------------------------------------------------------------
       ساخت فهرست آلارم‌ها از رویدادهای تقویم کاربر
       (فقط رویدادهای خود کاربر — نه اقساط/دریافتنی/تعطیلات)
       ------------------------------------------------------------ */
    function buildAlarmList() {
        var now = Date.now();
        var out = [];
        var links = {};

        try {
            var evs = (typeof calBuildAllEvents === 'function') ? calBuildAllEvents() : [];
            evs.forEach(function (ev) {
                if (!ev.rawId || ev.readonly || ev.builtin) return;

                var rem = Number(ev.reminder) || 0; /* دقیقه قبل؛ ۰ = زمان رویداد */
                var ts = jalaliTimeToEpoch(ev.startDate || ev.date, ev.startTime || ev.time);
                if (ts === null) return;
                ts = ts - rem * 60000;

                if (ts <= now) return;                          /* گذشته */
                if (ts > now + MAX_DAYS * 86400000) return;    /* خیلی دور */

                var id = hashId(ev.rawId + '|' + ev.date + '|' + (ev.time || ''));
                var p = String(ev.date || '').split('/');
                var whenTxt = toFa(p[2]) + '/' + toFa(p[1]) + ' — ' + toFaTime(String(ev.time || ''));
                var body = whenTxt + (ev.location ? ' | 📍 ' + ev.location : '');

                out.push({
                    id: id,
                    at: ts,
                    title: '🔔 ' + (ev.title || 'رویداد تقویم'),
                    body: body,
                    eventId: ev.rawId,
                    date: ev.date
                });
                links[id] = { rawId: ev.rawId, date: ev.date };
            });
        } catch (e) {}

        out.sort(function (a, b) { return a.at - b.at; });
        out = out.slice(0, MAX_NOTIFS);

        /* فقط لینک‌های آلارم‌های نهایی ذخیره شود */
        var finalLinks = {};
        out.forEach(function (n) { if (links[n.id]) finalLinks[n.id] = links[n.id]; });
        DB.save(LINK_KEY, finalLinks);

        return out;
    }

    /* ------------------------------------------------------------
       زمان‌بندی نیتیو کامل (مسیر جدید — AlarmManager نیتیو)
       ------------------------------------------------------------ */
    async function reschedule(silent) {
        var P = getParsis();
        if (!P) { updateStatus(); return; }

        var cfg = getCfg();
        try {
            if (!cfg.enabled) {
                await P.calAlarmClearAll();
                if (!silent && typeof showToast === 'function') showToast('⏸ آلارم رویدادها خاموش شد');
                updateStatus();
                return;
            }

            /* دسترسی نوتیفیکیشن (اندروید ۱۳+) */
            var LN = getLN();
            if (LN && LN.checkPermissions) {
                var st = await LN.checkPermissions();
                var perm = (st && st.notifications) ? st.notifications : 'unknown';
                if (perm !== 'granted' && !silent && LN.requestPermissions) {
                    var rp = await LN.requestPermissions();
                    perm = (rp && rp.notifications) ? rp.notifications : 'unknown';
                    if (perm !== 'granted') {
                        if (typeof showToast === 'function') showToast('⛔ بدون دسترسی نوتیفیکیشن، آلارم نشان داده نمی‌شود');
                        updateStatus();
                        return;
                    }
                }
            }

            var list = buildAlarmList();
            var r = await P.calAlarmSchedule({ alarms: list });

            if (!silent && typeof showToast === 'function') {
                showToast(list.length
                    ? '🔔 ' + toFa(list.length) + ' آلارم رویداد ثبت شد (دقیق — حتی با اپ بسته)'
                    : 'رویدادی برای آلارم نیست');
            }
            updateStatus();
        } catch (e) {
            if (!silent && typeof showToast === 'function') showToast('⚠️ خطا در ثبت آلارم‌ها');
            updateStatus();
        }
    }

    /* ------------------------------------------------------------
       کلید روشن/خاموش (ماژول تقویم + تنظیمات اندروید)
       ------------------------------------------------------------ */
    function setAlarmEnabled(on, fromModule) {
        var cfg = getCfg();
        cfg.enabled = !!on;
        saveCfg(cfg);
        ensureHook();
        reschedule(!fromModule);
        updateStatus();
    }

    /* ------------------------------------------------------------
       کلیک روی آلارم → ورود به همان رویداد
       (نیتیو: intent با calAlarmEventId — از طریق calAlarmConsumeIntent)
       ------------------------------------------------------------ */
    function consumeAlarmIntent() {
        var P = getParsis();
        if (!P || !P.calAlarmConsumeIntent) return;
        P.calAlarmConsumeIntent().then(function (r) {
            if (!r || !r.ok || !r.eventId) return;
            if (r.eventId === '__test__') {
                if (typeof showToast === 'function') showToast('🧪 این آلارم تست بود — همه‌چیز درست کار می‌کند ✅');
                return;
            }
            if (typeof window.goToPage === 'function') window.goToPage('jalali-calendar');
            setTimeout(function () {
                if (typeof window.calOpenEventOccurrence === 'function') {
                    var ok = window.calOpenEventOccurrence(r.eventId, r.date);
                    if (!ok && typeof showToast === 'function')
                        showToast('رویداد یافت نشد — شاید حذف شده باشد');
                }
            }, 350);
        }).catch(function () {});
    }

    /* ------------------------------------------------------------
       هر بار دادهٔ تقویم عوض شد، دوباره زمان‌بندی شود
       ------------------------------------------------------------ */
    function ensureHook() {
        if (!isNative()) return;
        if (DB.save.__calNotifHooked) return;
        DB.save.__calNotifHooked = true;
        var _origSave = DB.save;
        DB.save = function (k, v) {
            var r = _origSave.apply(this, arguments);
            if (k === 'calendarUserEvents' || k === 'calendarRecOverrides') {
                clearTimeout(DB.__calNotifTimer);
                DB.__calNotifTimer = setTimeout(function () {
                    if (getCfg().enabled) reschedule(true);
                }, 2500);
            }
            return r;
        };
    }

    /* ------------------------------------------------------------
       UI بخش تنظیمات قدیمی (تنظیمات ← اندروید) — سازگار با قبل
       ------------------------------------------------------------ */
    function updateStatus() {
        var el = document.getElementById('set-andr-calnotif');
        if (!el) return;
        var cfg = getCfg();
        var box = document.getElementById('set-andr-notif-status');
        if (!cfg.enabled) {
            el.checked = false;
            if (box && !box.textContent) box.textContent = '⏸ نوتیفیکیشن تقویم خاموش است';
            return;
        }
        el.checked = true;
        if (!isNative()) {
            if (box && !box.textContent) box.textContent = '— فقط در اپ اندروید فعال است';
        }
    }

    function bindSettings() {
        var cb = document.getElementById('set-andr-calnotif');
        if (cb && !cb._calNotifBound) {
            cb._calNotifBound = true;
            cb.checked = getCfg().enabled;
            cb.addEventListener('change', function () {
                setAlarmEnabled(!!cb.checked, false);
                updateStatus();
            });
        }
        updateStatus();
    }

    /* ------------------------------------------------------------
       بوت‌استرپ
       ------------------------------------------------------------ */
    function boot() {
        if (isNative()) {
            consumeAlarmIntent();               /* کلیک روی آلارم → ورود به رویداد */
            if (getCfg().enabled) {
                ensureHook();
                setTimeout(function () { reschedule(true); }, 7000);
            }
        }
        setTimeout(bindSettings, 900);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 1200); });
    } else {
        setTimeout(boot, 1200);
    }

    window.ParsisCalNotifs = {
        reschedule: reschedule,
        buildAlarmList: buildAlarmList,
        buildNotifications: buildAlarmList,   /* سازگاری با فراخوانی‌های قبلی */
        getCfg: getCfg,
        saveCfg: saveCfg,
        setAlarmEnabled: setAlarmEnabled,
        consumeAlarmIntent: consumeAlarmIntent,
        openFromNotification: function (id) {
            try {
                var links = DB.load(LINK_KEY, {});
                var info = links[id];
                if (!info || !info.rawId) {
                    if (typeof window.goToPage === 'function') window.goToPage('jalali-calendar');
                    return;
                }
                if (typeof window.goToPage === 'function') window.goToPage('jalali-calendar');
                setTimeout(function () {
                    if (typeof window.calOpenEventOccurrence === 'function') {
                        window.calOpenEventOccurrence(info.rawId, info.date);
                    }
                }, 350);
            } catch (e) {}
        }
    };

    console.log('✅ [modules/calendar-notifications.js] loaded — v2.7.11 (آلارم نیتیو اساسی: setAlarmClock + سرویس صدا + بوت‌ریسیور)');
})();
