/* ============================================================
   پارسیس — احراز هویت + قفل بیومتریک
   مسیر: js/modules/auth.js   (✅ v2.4.0 — در اپ اندروید همیشه مسیر نیتیو مقدم است)
   ✅ v2.0.5 — دو مسیر پشتیبانی:
     • اپ اندروید: قفل بیومتریک نیتیو از طریق BiometricPrompt سیستم‌عامل
       (WebView اندروید استاندارد WebAuthn را پیاده‌سازی نمی‌کند و پیش‌تر
       همین باعث پیام «پشتیبانی نمی‌شود» می‌شد)
     • مرورگر: استاندارد WebAuthn (فقط با HTTPS یا localhost)
   ============================================================ */
'use strict';

(function ensureDefaultUsers() {
    try {
        var users = DB.load('users', null);
        if (!users || !Array.isArray(users) || users.length === 0) {
            /* ✅ v2.7.4 — اصلاح امنیتی: هیچ رمز پیش‌فرض معروفی دیگر ساخته نمی‌شود.
               حساب سرپرست با یک رمز تصادفیِ نامعلوم ساخته می‌شود (فقط هش) و کاربر
               باید بار اول از پنجرهٔ «تنظیم رمز سرپرست» رمز خودش را تعیین کند. */
            if (typeof getDefaultUsers === 'function') {
                DB.save('users', getDefaultUsers());
            } else {
                var admin = { id: 'u_admin', username: 'سرپرست', personId: '', isAdmin: true, active: true, passSet: false };
                if (typeof parsisMakePasswordRecord === 'function') {
                    var secret = 'rnd-' + Date.now() + '-' + Math.random().toString(36).slice(2) + '-parsis';
                    var rec = parsisMakePasswordRecord(secret);
                    admin.passHash = rec.passHash; admin.salt = rec.salt;
                } else {
                    admin.password = secret;
                }
                DB.save('users', [admin]);
            }
        }
    } catch (e) {}
})();

/* ============================================================
   ✅ v2.7.4 — تنظیم/تغییر اجباری رمز سرپرست
   دو حالت:
     • first  — نصب تازه: رمز سرپرست هنوز تنظیم نشده (پنجره روی صفحهٔ ورود)
     • forced — حساب قدیمی که هنوز با رمز پیش‌فرض «گویندگان» وارد می‌شود؛
       بعد از ورود موفق، اجباراً رمز جدید تعیین می‌کند و بدون آن وارد اپ نمی‌شود
   ============================================================ */
var _adminSetupMode = null;

function openAdminPassSetup(mode) {
    _adminSetupMode = mode || 'first';
    var oldOv = document.getElementById('admin-setup-overlay');
    var oldM = document.getElementById('admin-setup-modal');
    if (oldOv) oldOv.parentNode.removeChild(oldOv);
    if (oldM) oldM.parentNode.removeChild(oldM);

    var forced = (_adminSetupMode === 'forced');
    var ov = document.createElement('div');
    ov.id = 'admin-setup-overlay';
    ov.className = 'overlay show';
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.72);opacity:1;visibility:visible;display:block;z-index:2147483000;';
    var m = document.createElement('div');
    m.id = 'admin-setup-modal';
    m.className = 'modal show';
    /* نمایش مستقل از قواعد پوسته/اورلی؛ مخصوصاً در WebView اندروید */
    m.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);display:flex;flex-direction:column;opacity:1;visibility:visible;z-index:2147483001;width:94%;max-width:420px;max-height:90vh;overflow:auto;background:#fff;color:#1e293b;border-radius:18px;box-shadow:0 20px 60px rgba(0,0,0,.35);';
    m.innerHTML = ''
        + '<div class="modal-head"><h2>🔐 ' + (forced ? 'تغییر اجباری رمز سرپرست' : (_adminSetupMode === 'recovery' ? 'بازیابی رمز سرپرست' : 'تنظیم رمز سرپرست')) + '</h2></div>'
        + '<div class="modal-body">'
        +   '<div style="background:' + (forced ? '#fef2f2' : '#eff6ff') + ';border:1px solid ' + (forced ? '#fecaca' : '#bfdbfe') + ';border-radius:10px;padding:10px 12px;font-size:.74rem;color:#334155;line-height:1.9;margin-bottom:12px">'
        +     (forced
        ?     '⚠️ حساب سرپرست هنوز از رمز پیش‌فرض استفاده می‌کند. لطفاً یک رمز شخصی انتخاب کنید.'
        : (_adminSetupMode === 'recovery'
          ? '🔑 رمز جدید برای حساب سرپرست همین دستگاه تعیین می‌شود. اگر اطلاعات برنامه قبلاً حذف شده باشد، بازیابی رمز اطلاعات قبلی را برنمی‌گرداند.'
          : 'این اولین اجرای برنامه است. برای امنیت، یک رمز شخصی برای سرپرست تعیین کنید؛ سپس با نام کاربری «سرپرست» وارد شوید.'))
        +   '</div>'
        +   '<div style="margin-bottom:10px"><label style="font-size:.75rem;font-weight:800;color:#334155;display:block;margin-bottom:4px">رمز جدید (حداقل ۶ کاراکتر)</label>'
        +   '<input type="password" id="admin-new-pass" dir="ltr" autocomplete="new-password" style="width:100%;padding:10px 12px;border:1.5px solid #cbd5e1;border-radius:10px;font-size:.9rem;box-sizing:border-box"></div>'
        +   '<div style="margin-bottom:10px"><label style="font-size:.75rem;font-weight:800;color:#334155;display:block;margin-bottom:4px">تکرار رمز جدید</label>'
        +   '<input type="password" id="admin-new-pass2" dir="ltr" autocomplete="new-password" style="width:100%;padding:10px 12px;border:1.5px solid #cbd5e1;border-radius:10px;font-size:.9rem;box-sizing:border-box"></div>'
        +   '<div id="admin-setup-err" style="display:none;color:#dc2626;font-size:.72rem;font-weight:800"></div>'
        + '</div>'
        + '<div class="modal-foot"><button id="admin-setup-save" class="btn-primary" style="width:100%">💾 ذخیره رمز' + (forced ? ' و ورود به برنامه' : '') + '</button></div>';
    document.body.appendChild(ov);
    document.body.appendChild(m);

    document.getElementById('admin-setup-save').onclick = submitAdminPassSetup;
    setTimeout(function () {
        var inp = document.getElementById('admin-new-pass');
        if (inp) inp.focus();
    }, 100);
}

function _adminSetupError(msg) {
    var el = document.getElementById('admin-setup-err');
    if (el) { el.textContent = msg; el.style.display = 'block'; }
}

function submitAdminPassSetup() {
    var p1 = (document.getElementById('admin-new-pass') || {}).value || '';
    var p2 = (document.getElementById('admin-new-pass2') || {}).value || '';
    if (p1.length < 6) return _adminSetupError('⚠️ رمز باید حداقل ۶ کاراکتر باشد.');
    if (p1 !== p2) return _adminSetupError('⚠️ تکرار رمز با رمز جدید یکسان نیست.');
    try {
        if (typeof ADMIN_DEFAULT_PASSWORD !== 'undefined' && p1 === ADMIN_DEFAULT_PASSWORD) {
            return _adminSetupError('⛔ نمی‌توانید همان رمز پیش‌فرض قدیمی را انتخاب کنید.');
        }
    } catch (eC) {}

    var users = DB.load('users', []);
    if (!Array.isArray(users)) users = [];
    /* در بازیابی، اگر رکورد کاربر به هر دلیل وجود نداشت، حساب اصلی سرپرست را
       با همان ساختار استاندارد برنامه دوباره می‌سازیم؛ سایر داده‌ها دست‌نخورده می‌مانند. */
    /* ✅ v2.7.8 — اولویت با رکوردی که نامش دقیقاً «سرپرست» است؛ چون idهای تکراری
       در runUserMigrations حذف شده‌اند، تغییر رمز همیشه روی حساب درست اعمال می‌شود. */
    var _adminMatches = users.filter(function (u) {
        return u.id === 'u_admin' || u.username === 'سرپرست' || normalizeFaLogin(u.username) === normalizeFaLogin('سرپرست');
    });
    var found = _adminMatches.find(function (u) { return normalizeFaLogin(u.username) === normalizeFaLogin('سرپرست'); }) || _adminMatches[0] || null;
    if (!found && (_adminSetupMode === 'recovery' || _adminSetupMode === 'first')) {
        try {
            found = (typeof getDefaultUsers === 'function' && getDefaultUsers()[0]) || {
                id: 'u_admin', username: 'سرپرست', personId: '', isAdmin: true, active: true
            };
            found.id = found.id || 'u_admin';
            found.username = found.username || 'سرپرست';
            found.isAdmin = true;
            found.active = true;
            users.unshift(found);
        } catch (eCreate) { return _adminSetupError('ساخت حساب سرپرست انجام نشد. صفحه را تازه‌سازی کنید.'); }
    }
    if (!found) return _adminSetupError('حساب سرپرست یافت نشد.');

    if (typeof parsisMakePasswordRecord === 'function') {
        var rec = parsisMakePasswordRecord(p1);
        found.passHash = rec.passHash;
        found.salt = rec.salt;
        try { delete found.password; } catch (e) { found.password = undefined; }
    } else {
        found.password = p1;
    }
    found.passSet = true;
    DB.save('users', users);

    var ov = document.getElementById('admin-setup-overlay');
    var m = document.getElementById('admin-setup-modal');
    if (ov && ov.parentNode) ov.parentNode.removeChild(ov);
    if (m && m.parentNode) m.parentNode.removeChild(m);

    if (_adminSetupMode === 'forced') {
        /* ✅ v2.7.8 — نشست حداقلی با شناسهٔ رکورد درستِ سرپرست */
        var _sessS = { id: found.id, username: found.username, personId: found.personId || '', groupId: found.groupId || '', isAdmin: found.isAdmin === true, active: found.active !== false };
        try { sessionStorage.setItem('parsis.session', JSON.stringify(_sessS)); } catch (e) {}
        try { DB.save(LS_KEYS.LAST_USER_ID, found.id); } catch (e2) {}
        try { window.dispatchEvent(new Event('parsisUserChanged')); } catch (e3) {}
        if (typeof showToast === 'function') showToast('✅ رمز سرپرست تغییر کرد — به برنامه خوش آمدید');
        setTimeout(function () { location.reload(); }, 250);
    } else {
        if (typeof showToast === 'function') showToast('✅ رمز سرپرست تنظیم شد — حالا وارد شوید');
        setTimeout(function () { location.reload(); }, 250);
    }
}

/* بررسی خودکار روی صفحهٔ ورود: اگر رمز سرپرست اصلاً تنظیم نشده باشد
   (نصب تازه) پنجرهٔ تنظیم رمز باز می‌شود. */
function checkAdminPassSetupOnLoginScreen() {
    try {
        var users = DB.load('users', []);
        if (!Array.isArray(users) || !users.length) return;
        /* ✅ v2.7.8 — این بررسی مخصوص حسابِ اصلیِ «سرپرست» است؛ دیگر اولین
           کاربرِ سرپرستِ دلخواه (مثلاً سرپرست2) به‌جای آن ارزیابی نمی‌شود. */
        var admin = users.find(function (u) {
            return u.id === 'u_admin' || normalizeFaLogin(u.username) === normalizeFaLogin('سرپرست');
        }) || users.find(function (u) { return u.isAdmin === true; });
        if (!admin) return;
        if (typeof userPassNeedsSetup !== 'function' || !userPassNeedsSetup(admin)) return;
        /* اگر هنوز با رمز پیش‌فرض قدیمی قابل ورود باشد، ورود عادی انجام می‌شود
           و بعد از ورود، تغییر اجباری رمز شروع می‌شود (حالت forced). */
        var legacy = false;
        try { legacy = (typeof ADMIN_DEFAULT_PASSWORD !== 'undefined' && typeof parsisVerifyPassword === 'function' && parsisVerifyPassword(admin, ADMIN_DEFAULT_PASSWORD)); } catch (e2) {}
        if (!legacy) openAdminPassSetup('first');
    } catch (e) {}
}
window.openAdminPassSetup = openAdminPassSetup;
window.resetAdminPassword = function () {
    try {
        openAdminPassSetup('recovery');
        var modal = document.getElementById('admin-setup-modal');
        if (!modal) throw new Error('recovery modal was not created');
        modal.style.display = 'flex';
        modal.style.visibility = 'visible';
        modal.style.opacity = '1';
    } catch (err) {
        console.error('[auth] resetAdminPassword failed', err);
        alert('پنجره بازیابی رمز باز نشد. برنامه را کامل ببندید و دوباره اجرا کنید.');
    }
};

function normalizeFaLogin(s) {
    return String(s || '').replace(/[يى]/g, 'ی').replace(/[ك]/g, 'ک').trim().toLowerCase();
}

function _bufToB64(buf) {
    let binary = '';
    let bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
    return window.btoa(binary);
}

function _b64ToBuf(base64) {
    let binary = window.atob(base64);
    let bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes.buffer;
}
/* ---------- ✅ v2.0.5 — تشخیص مسیر بیومتریک ---------- */

/* پلاگین نیتیو پارسیس (فقط در اپ اندروید موجود است) */
function _parsisNativePlugin() {
    try {
        if (!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform())) return null;
        var P = (window.Capacitor.Plugins && window.Capacitor.Plugins.Parsis) || null;
        return (P && typeof P.authenticate === 'function') ? P : null;
    } catch (e) { return null; }
}

/* آیا سنسور بیومتریک گوشی آماده است؟ (فقط در اپ اندروید معنی‌دار است) */
async function _nativeBiometricAvailable() {
    var P = _parsisNativePlugin();
    if (!P || typeof P.isBiometricAvailable !== 'function') return false;
    try {
        var res = await P.isBiometricAvailable();
        return !!(res && res.available === true);
    } catch (e) { return false; }
}

/* آیا WebAuthn مرورگر در دسترس است؟ (نیازمند secure context) */
function _webauthnAvailable() {
    if (!window.PublicKeyCredential) return false;
    if (!window.isSecureContext) return false;
    return true;
}

/* نتیجه: { ok: true, mode: 'native'|'webauthn' } یا { ok: false, reason: '...' } */
async function getBiometricMode() {
    /* ۱) اول مسیر نیتیو اندروید */
    if (await _nativeBiometricAvailable()) return { ok: true, mode: 'native' };

    /* ۲) اگر داخل اپ اندروید هستیم ولی بیومتریک گوشی فعال نیست */
    if (_parsisNativePlugin()) return { ok: false, reason: 'native-no-biometric' };

    /* ۳) مسیر مرورگر — WebAuthn */
    if (!window.PublicKeyCredential) return { ok: false, reason: 'no-webauthn' };
    if (!window.isSecureContext) return { ok: false, reason: 'insecure-context' };
    try {
        var ok = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
        return ok ? { ok: true, mode: 'webauthn' } : { ok: false, reason: 'no-platform-authenticator' };
    } catch (e) {
        return { ok: false, reason: 'no-platform-authenticator' };
    }
}

/* سازگاری با کد قبلی */
async function checkBiometricSupport() {
    var m = await getBiometricMode();
    return m.ok;
}

/* پیام وضعیت برای هر دلیل عدم پشتیبانی — شفاف و کاربرپسند */
function _bioStatusHtml(reason) {
    switch (reason) {
        case 'native-no-biometric':
            return '<span style="color:#b45309">⚠️ اثر انگشت، چهره یا قفل صفحه هنوز روی این گوشی ثبت نشده است؛ ابتدا از تنظیمات اندروید (Security) یکی از آن‌ها را فعال کنید.</span>';
        case 'insecure-context':
            return '<span style="color:#b45309">⚠️ در مرورگر، این قابلیت فقط وقتی صفحه با HTTPS (یا localhost) باز شود کار می‌کند. در اپ اندروید پارسیس این محدودیت وجود ندارد.</span>';
        case 'no-webauthn':
            return '<span style="color:#b45309">⚠️ مرورگر شما از استاندارد WebAuthn پشتیبانی نمی‌کند. اپ اندروید پارسیس بدون محدودیت از قفل بیومتریک پشتیبانی می‌کند.</span>';
        case 'no-platform-authenticator':
            return '<span style="color:#b45309">⚠️ اثر انگشت یا قفل صفحه روی این دستگاه ثبت نشده است؛ ابتدا در تنظیمات سیستم فعال کنید.</span>';
        default:
            return '<span style="color:#dc2626">⚠️ دستگاه یا مرورگر شما از این قابلیت پشتیبانی نمی‌کند.</span>';
    }
}

/* احراز هویت نیتیو اندروید — پنجره BiometricPrompt سیستم‌عامل */
function nativeAuthenticate(user) {
    var P = _parsisNativePlugin();
    if (!P) return Promise.resolve(false);
    return P.authenticate({
        title: 'ورود به پارسیس',
        subtitle: (user && user.username) ? user.username : '',
        deviceCredential: true
    }).then(function (res) {
        return !!(res && res.success === true);
    }).catch(function () { return false; });
}

/* ✅ v2.0.5 — ثبت قفل بیومتریک (مسیر نیتیو یا WebAuthn) */
async function registerBiometric() {
    var user = state.currentUser;
    if (!user) return false;

    /* ۱) مسیر نیتیو اندروید — BiometricPrompt سیستم‌عامل */
    if (await _nativeBiometricAvailable()) {
        var nativeOk = await nativeAuthenticate(user);
        if (nativeOk) {
            DB.save(LS_KEYS.BIOMETRIC_METHOD, 'native');
            DB.save(LS_KEYS.BIOMETRIC_ENABLED, true);
            DB.save(LS_KEYS.LAST_USER_ID, user.id);
        }
        return nativeOk;
    }

    /* ۲) مسیر مرورگر — WebAuthn */
    if (!_webauthnAvailable()) return false;

    var challenge = new Uint8Array(32);
    window.crypto.getRandomValues(challenge);

    try {
        var cred = await navigator.credentials.create({
            publicKey: {
                challenge: challenge,
                rp: { name: "پارسیس", id: location.hostname },
                user: {
                    id: new Uint8Array(16),
                    name: user.username,
                    displayName: user.username
                },
                pubKeyCredParams: [{ alg: -7, type: "public-key" }],
                authenticatorSelection: { 
                    authenticatorAttachment: "platform", 
                    userVerification: "required" 
                },
                timeout: 60000
            }
        });

        if (cred) {
            DB.save(LS_KEYS.BIOMETRIC_METHOD, 'webauthn');
            DB.save(LS_KEYS.BIOMETRIC_CRED_ID, _bufToB64(cred.rawId));
            DB.save(LS_KEYS.BIOMETRIC_ENABLED, true);
            DB.save(LS_KEYS.LAST_USER_ID, user.id);
            return true;
        }
    } catch (e) {
        console.error('WebAuthn Registration Error:', e);
        return false;
    }
    return false;
}

/* ورود موفق بعد از احراز هویت بیومتریک */
function _finishBiometricLogin(found) {
    /* ✅ v2.7.5 — امنیت: اگر رمز حساب هنوز رمز پیش‌فرض قدیمی باشد، اثر انگشت
       هم اجازهٔ ورود نمی‌دهد؛ پنجرهٔ «تغییر اجباری رمز» باز می‌شود. */
    if (typeof userPassNeedsSetup === 'function' && userPassNeedsSetup(found)) {
        try { showToast('🔐 برای امنیت دیتای شما، ابتدا رمز جدید تعیین کنید.'); } catch (eS) {}
        try { openAdminPassSetup('forced'); } catch (eF) {}
        return;
    }
    /* ✅ v2.7.8 — نشست حداقلی (بدون رمز/هش) با شناسهٔ رکورد واقعی همان کاربر */
    var _sessB = {
        id: found.id, username: found.username,
        personId: found.personId || '', groupId: found.groupId || '',
        isAdmin: found.isAdmin === true, active: found.active !== false
    };
    try { sessionStorage.setItem('parsis.session', JSON.stringify(_sessB)); } catch (e) {}
    /* ✅ v2.3.0 — اعلام تغییر کاربر تا منو/دسترسی‌ها فوراً هم‌تراز شوند */
    try { window.dispatchEvent(new Event('parsisUserChanged')); } catch (eUC) {}
    var btn = document.getElementById('login-bio-btn');
    if (btn) { btn.innerHTML = '⏳ در حال ورود...'; btn.disabled = true; }
    setTimeout(function () { location.reload(); }, 200);
}

/* ✅ v2.0.5 — ورود با اثر انگشت (مسیر نیتیو اندروید یا WebAuthn مرورگر) */
async function loginWithBiometric() {
    if (!DB.load(LS_KEYS.BIOMETRIC_ENABLED, false)) return;

    var users = DB.load('users', []);
    var userId = DB.load(LS_KEYS.LAST_USER_ID, '');
    var found = users.find(function (u) { return u.id === userId; });
    if (!found) {
        showToast('⚠️ کاربر ذخیره‌شده یافت نشد؛ لطفاً با نام کاربری وارد شوید.');
        return;
    }

    var P = _parsisNativePlugin();
    var method = DB.load(LS_KEYS.BIOMETRIC_METHOD, '');

    /* ۱) مسیر نیتیو اندروید — BiometricPrompt سیستم‌عامل
       ✅ v2.4.0 — در اپ اندروید همیشه اول مسیر نیتیو امتحان می‌شود؛
       قبلاً اگر کاربر قبلاً بیومتریک را در «مرورگر» فعال کرده بود
       (method = webauthn) در اپ اندروید به WebAuthn می‌رفت که داخل
       WebView اندروید پشتیبانی نمی‌شود و دکمه بی‌عملکرد می‌ماند. */
    if (P) {
        var nativeOk = await nativeAuthenticate(found);
        if (nativeOk) {
            _finishBiometricLogin(found);
        } else {
            showToast('❌ ورود با اثر انگشت ناموفق بود یا لغو شد. اگر اثر انگشت/چهره یا قفل صفحه روی گوشی ثبت نشده، از تنظیمات اندروید فعالش کنید.');
        }
        return;
    }

    /* ۲) مسیر مرورگر — WebAuthn (فقط وقتی پلاگین نیتیو موجود نیست) */
    var storedId = DB.load(LS_KEYS.BIOMETRIC_CRED_ID, null);
    if (!storedId) {
        showToast('⚠️ اطلاعات اثر انگشت یافت نشد؛ یک‌بار از تنظیمات دوباره فعال کنید یا با نام کاربری وارد شوید.');
        return;
    }
    if (!_webauthnAvailable()) return;

    var challenge = new Uint8Array(32);
    window.crypto.getRandomValues(challenge);

    try {
        var assert = await navigator.credentials.get({
            publicKey: {
                challenge: challenge,
                allowCredentials: [{ id: _b64ToBuf(storedId), type: 'public-key' }],
                userVerification: "required",
                timeout: 60000
            }
        });

        if (assert) {
            _finishBiometricLogin(found);
        }
    } catch (e) {
        console.error('WebAuthn Login Error:', e);
        showToast('❌ ورود با اثر انگشت ناموفق بود یا لغو شد.');
    }
}

/* بررسی نشست معتبر برای جلوگیری از درخواست تکراری اثر انگشت پس از ورود */
function _hasValidAuthenticatedSession() {
    try {
        var raw = sessionStorage.getItem('parsis.session');
        if (!raw) return false;
        var session = JSON.parse(raw);
        if (!session || !session.id) return false;
        var users = DB.load('users', []);
        var user = Array.isArray(users) ? users.find(function (u) { return u && u.id === session.id; }) : null;
        if (!user || user.active === false) return false;
        if (typeof userPassNeedsSetup === 'function' && userPassNeedsSetup(user)) return false;
        return true;
    } catch (e) { return false; }
}

/* ✅ v2.0.5 — وضعیت قفل بیومتریک با پیام شفاف برای هر حالت */
async function updateBiometricUI() {
    var mode = await getBiometricMode();
    var isEnabled = DB.load(LS_KEYS.BIOMETRIC_ENABLED, false);

    var authenticatedSession = _hasValidAuthenticatedSession();
    var showBio = !!(mode.ok && isEnabled && !authenticatedSession);
    var useCredentials = window.__loginUseCredentials === true;
    var bioScreen = document.getElementById('login-biometric-screen');
    var credentials = document.getElementById('login-credentials');
    var overlay = document.getElementById('login-overlay');
    var bioBtn = document.getElementById('login-bio-btn');
    var usePasswordBtn = document.getElementById('login-use-password');
    var backBioBtn = document.getElementById('login-back-biometric');

    if (bioScreen) bioScreen.classList.toggle('hidden', !showBio || useCredentials);
    if (credentials) credentials.classList.toggle('hidden', showBio && !useCredentials);
    if (overlay) overlay.classList.toggle('biometric-active', showBio && !useCredentials);
    if (bioBtn) {
        bioBtn.classList.toggle('hidden', !showBio);
        bioBtn.onclick = function (e) {
            if (e) { e.preventDefault(); e.stopPropagation(); }
            loginWithBiometric();
        };
    }
    if (usePasswordBtn) {
        usePasswordBtn.onclick = function (e) {
            if (e) { e.preventDefault(); e.stopPropagation(); }
            window.__loginUseCredentials = true;
            updateBiometricUI().then(function () {
                setTimeout(function () { var u = document.getElementById('login-username'); if (u) u.focus(); }, 80);
            });
        };
    }
    if (backBioBtn) {
        backBioBtn.classList.toggle('hidden', !showBio);
        backBioBtn.onclick = function (e) {
            if (e) { e.preventDefault(); e.stopPropagation(); }
            window.__loginUseCredentials = false;
            updateBiometricUI();
        };
    }
    /* در اندروید، با نمایش صفحهٔ اثر انگشت فوراً BiometricPrompt سیستم باز می‌شود؛
       در صورت لغو، صفحه و راه ورود با نام کاربری همچنان در دسترس می‌ماند. */
    if (showBio && !authenticatedSession && mode.mode === 'native' && !window.__loginBioAutoStarted) {
        window.__loginBioAutoStarted = true;
        setTimeout(function () {
            var screen = document.getElementById('login-biometric-screen');
            if (screen && !screen.classList.contains('hidden') && window.__loginUseCredentials !== true && !_hasValidAuthenticatedSession()) loginWithBiometric();
        }, 1100);
    }

    var cb = document.getElementById('set-biometric');
    var status = document.getElementById('bio-settings-status');
    if (cb) {
        cb.checked = isEnabled;
        cb.disabled = !mode.ok;

        if (!mode.ok) {
            if (status) status.innerHTML = _bioStatusHtml(mode.reason);
        } else if (isEnabled) {
            var tag = (mode.mode === 'native') ? ' — نیتیو اندروید' : ' — مرورگر';
            if (status) status.innerHTML = '<span style="color:#059669">✅ فعال است' + tag + '</span>';
        } else {
            var hint = (mode.mode === 'native') ? 'نیتیو اندروید' : 'مرورگر';
            if (status) status.innerHTML = '<span style="color:#64748b">غیرفعال</span> <span style="color:#94a3b8">(مسیر: ' + hint + ')</span>';
        }

        cb.onchange = async function() {
            if (this.checked) {
                var success = await registerBiometric();
                if (!success) {
                    this.checked = false;
                    var cur = await getBiometricMode();
                    alert(cur.ok ? 'خطا در فعال‌سازی اثر انگشت. لطفاً مطمئن شوید اثر انگشت یا رمز صفحه گوشی را تنظیم کرده‌اید.'
                                 : _bioStatusHtml(cur.reason).replace(/<[^>]+>/g, ''));
                } else {
                    var m2 = await getBiometricMode();
                    var tag2 = (m2.ok && m2.mode === 'native') ? ' — نیتیو اندروید' : ' — مرورگر';
                    if (status) status.innerHTML = '<span style="color:#059669">✅ فعال است' + tag2 + '</span>';
                    showToast('✅ قفل بیومتریک فعال شد');
                }
            } else {
                DB.save(LS_KEYS.BIOMETRIC_ENABLED, false);
                window.__loginUseCredentials = false;
                DB.save(LS_KEYS.BIOMETRIC_CRED_ID, null);
                DB.save(LS_KEYS.BIOMETRIC_METHOD, '');
                if (status) status.innerHTML = '<span style="color:#64748b">غیرفعال</span>';
                showToast('🔒 قفل بیومتریک غیرفعال شد');
            }
        };
    }
}

function renderCurrentUserUI() {
    var user = state.currentUser;
    if (!user || !user.username) return;

    var old = document.getElementById('sidebar-user-card');
    if (old) old.remove();

    var sidebarFoot = document.querySelector('.sidebar-foot');
    if (!sidebarFoot) {
        setTimeout(renderCurrentUserUI, 300);
        return;
    }

    var isAdmin = user.isAdmin === true;
    var icon = isAdmin ? '👑' : '👤';
    var roleLabel = isAdmin ? '👑 سرپرست' : '👤 کاربر عادی';
    var bgGradient = isAdmin ? 'linear-gradient(135deg,#fef3c7,#fde68a)' : 'linear-gradient(135deg,#dbeafe,#bfdbfe)';
    var borderColor = isAdmin ? '#f59e0b' : '#3b82f6';
    var iconBg = isAdmin ? 'linear-gradient(135deg,#fbbf24,#f59e0b)' : 'linear-gradient(135deg,#60a5fa,#3b82f6)';
    var textColor = isAdmin ? '#92400e' : '#1e40af';

    var card = document.createElement('div');
    card.id = 'sidebar-user-card';
    card.style.cssText = 'padding:12px;margin-bottom:8px;background:' + bgGradient + ';border-radius:12px;border:1.5px solid ' + borderColor + ';box-shadow:0 2px 8px rgba(0,0,0,0.06);';
    card.innerHTML = '<div style="display:flex;align-items:center;gap:10px">'
        + '<div style="width:40px;height:40px;border-radius:50%;background:' + iconBg + ';color:#fff;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:1.15rem;flex-shrink:0;">' + icon + '</div>'
        + '<div style="flex:1;min-width:0;text-align:right">'
        + '<div style="font-weight:900;color:' + textColor + ';font-size:0.88rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(user.username) + '</div>'
        + '<div style="font-size:0.7rem;color:#64748b;font-weight:700;margin-top:2px">' + roleLabel + '</div>'
        + '</div></div>';

    sidebarFoot.insertBefore(card, sidebarFoot.firstChild);
}

function checkAuth() {
    var sessionStr = null;
    try { sessionStr = sessionStorage.getItem('parsis.session'); } catch (e) {}
    if (!sessionStr) return false;

    try { state.currentUser = JSON.parse(sessionStr); } catch (e) { state.currentUser = { username: sessionStr }; }

    try {
        var users = DB.load('users', []);
        var found = users.find(function (u) { return u.id === state.currentUser.id; });
        if (!found) {
            /* ✅ v2.7.8 — نشست بی‌صاحب (کاربر حذف/اصلاح شده) هرگز معتبر نیست؛
               قبلاً اینجا نشست کهنه با نام قدیمی لاگین می‌شد. */
            sessionStorage.removeItem('parsis.session');
            state.currentUser = null;
            return false;
        }
        if (found.active === false) {
            sessionStorage.removeItem('parsis.session');
            return false;
        }
        /* ✅ v2.7.5 — امنیت: حتی اگر نشست قبلی روی دستگاه مانده باشد،
           حسابی که هنوز رمز پیش‌فرض قدیمی دارد اجازه ورود ندارد؛
           نشست باطل و پنجرهٔ «تغییر اجباری رمز» باز می‌شود. */
        if (typeof userPassNeedsSetup === 'function' && userPassNeedsSetup(found)) {
            sessionStorage.removeItem('parsis.session');
            state.currentUser = null;
            setTimeout(function () {
                try { if (typeof openAdminPassSetup === 'function') openAdminPassSetup('forced'); } catch (eF) {}
            }, 350);
            return false;
        }
        /* ✅ v2.7.8 — نام/نقش همیشه از رکورد واقعی همان id تازه می‌شود؛
           چون idهای تکراری در runUserMigrations حذف شده‌اند، دیگر هیچ‌وقت
           «سرپرست2» جای «سرپرست» نشان داده نمی‌شود. */
        state.currentUser.isAdmin = found.isAdmin === true;
        state.currentUser.username = found.username;
        sessionStorage.setItem('parsis.session', JSON.stringify(state.currentUser));
    } catch (e) {}

    setTimeout(renderCurrentUserUI, 500);
    setTimeout(renderCurrentUserUI, 1500);
    return true;
}

function login() {
    try {
        var userInput = document.getElementById('login-username');
        var passInput = document.getElementById('login-password');
        var errEl = document.getElementById('login-error');

        var user = (userInput ? userInput.value : '').trim();
        var pass = (passInput ? passInput.value : '').trim();

        if (!user || !pass) {
            if (errEl) { errEl.textContent = 'نام کاربری و کلمه عبور را وارد کنید.'; errEl.style.display = 'block'; }
            return;
        }

        var users = DB.load('users', []);
        if (!Array.isArray(users) || users.length === 0) {
            /* ✅ v2.7.4 — دیگر هیچ کاربر پیش‌فرضی با رمز معروف ساخته نمی‌شود؛
               پنجرهٔ تنظیم رمز سرپرست باز می‌شود. */
            if (errEl) { errEl.textContent = 'برای شروع، ابتدا رمز سرپرست را تنظیم کنید.'; errEl.style.display = 'block'; }
            try { openAdminPassSetup('first'); } catch (eS) {}
            return;
        }

        /* ✅ v2.0.1 — ابتدا کاربر با نام کاربری پیدا می‌شود، سپس رمز به‌صورت
           امن (هش یا legacy) بررسی و در صورت نیاز ارتقا داده می‌شود.
           ✅ v2.7.8 — اگر به هر دلیل چند رکورد با نام یکسان وجود داشته باشد
           (مثلاً «سرپرست» و «سرپرست»)، اولویت با رکورد سرپرست (isAdmin) است
           تا ورود هرگز به کاربر دیگری سرریز نشود. */
        var _matches = users.filter(function (u) {
            return normalizeFaLogin(u.username) === normalizeFaLogin(user);
        });
        var found = _matches.find(function (u) { return u.isAdmin === true; }) || _matches[0] || null;

        if (!found || !(typeof parsisVerifyPassword === 'function' && parsisVerifyPassword(found, pass))) {
            if (errEl) { errEl.textContent = 'نام کاربری یا کلمه عبور اشتباه است.'; errEl.style.display = 'block'; }
            if (passInput) { passInput.value = ''; passInput.focus(); }
            return;
        }

        /* ✅ v2.0.1 — migration شفاف: رمز متن‌ساده قدیمی بعد از ورود موفق هش می‌شود */
        if (typeof parsisHasLegacyPassword === 'function' && parsisHasLegacyPassword(found)) {
            try {
                parsisUpgradeUserPassword(found, pass);
                DB.save('users', users);
                console.log('[auth] ✅ رمز کاربر به حالت هش‌شده ارتقا یافت');
            } catch (e) { console.warn('[auth] password upgrade failed', e); }
        }

        /* ✅ v2.7.4 — امنیت: اگر این حساب هنوز با رمز پیش‌فرض قدیمی کار می‌کند،
           بدون تعیین رمز شخصی جدید اجازه ورود به برنامه داده نمی‌شود. */
        if (typeof userPassNeedsSetup === 'function' && userPassNeedsSetup(found)) {
            if (errEl) { errEl.textContent = '🔐 برای امنیت دیتای شما، ابتدا رمز جدید تعیین کنید.'; errEl.style.display = 'block'; }
            openAdminPassSetup('forced');
            return;
        }

        if (found.active === false) {
            if (errEl) { errEl.textContent = '⚠️ حساب کاربری شما غیرفعال است.'; errEl.style.display = 'block'; }
            return;
        }

        /* ✅ v2.7.8 — نشست حداقلی: هرگز passHash/salt/password در نشست ذخیره
           نمی‌شود و فقط شناسهٔ واقعی همان رکوردِ پیدا‌شده ثبت می‌شود؛
           بازخوانی نشست پس از رفرش دقیقاً همین id را جست‌وجو می‌کند. */
        var _sess = {
            id: found.id,
            username: found.username,
            personId: found.personId || '',
            groupId: found.groupId || '',
            isAdmin: found.isAdmin === true,
            active: found.active !== false
        };
        try { sessionStorage.setItem('parsis.session', JSON.stringify(_sess)); } catch (e) {}
        DB.save(LS_KEYS.LAST_USER_ID, found.id);

        /* ✅ v2.3.0 — اعلام تغییر کاربر تا منو/دسترسی‌ها فوراً هم‌تراز شوند */
        try { window.dispatchEvent(new Event('parsisUserChanged')); } catch (eUC) {}

        var btn = document.getElementById('login-btn');
        if (btn) { btn.innerHTML = '⏳ در حال ورود...'; btn.disabled = true; }
        setTimeout(function () { location.reload(); }, 200);

    } catch (e) {
        console.error('[auth] خطا در login:', e);
        alert('خطا در ورود.');
    }
}

function logout() {
    try { sessionStorage.removeItem('parsis.session'); } catch (e) {}
    if (typeof state !== 'undefined') state.currentUser = null;
    /* ✅ v2.1.0 — قبل از رفرش، آخرین تغییرها ذخیره شود */
    try { if (typeof DB !== 'undefined' && typeof DB.flush === 'function') DB.flush(); } catch (e) {}
    setTimeout(function () { location.reload(); }, 250);
}

function bindAuthUI() {
    if (window._authDelegated) return;
    window._authDelegated = true;

    var loginBtn = document.getElementById('login-btn');
    if (loginBtn) loginBtn.onclick = function (e) { e.preventDefault(); login(); };

    /* اتصال مستقیم دکمه بازیابی؛ به inline onclick وابسته نباشد. */
    var resetBtn = document.getElementById('login-reset-pass-btn');
    if (resetBtn) resetBtn.onclick = function (e) {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        try {
            if (typeof window.resetAdminPassword === 'function') window.resetAdminPassword();
            else if (typeof openAdminPassSetup === 'function') openAdminPassSetup('recovery');
            else alert('ماژول بازیابی رمز بارگذاری نشده است. برنامه را کامل ببندید و دوباره باز کنید.');
        } catch (err) {
            console.error('[auth] password recovery modal failed', err);
            alert('باز کردن پنجره بازیابی رمز با خطا روبه‌رو شد.');
        }
    };

    var logoutBtn = document.getElementById('logout-btn');
    if (logoutBtn) {
        logoutBtn.onclick = function (e) {
            e.preventDefault();
            var u = (state.currentUser && state.currentUser.username) ? state.currentUser.username : '';
            if (confirm('از حساب' + (u ? ' «' + u + '»' : '') + ' خارج می‌شوید؟')) logout();
        };
    }

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && (e.target.id === 'login-password' || e.target.id === 'login-username')) {
            e.preventDefault(); login();
        }
    });

    updateBiometricUI();

    /* ✅ v2.7.4 — نصب تازه: پنجرهٔ تنظیم رمز سرپرست روی صفحهٔ ورود */
    setTimeout(checkAdminPassSetupOnLoginScreen, 400);
}

window.checkAuth = checkAuth;
window.logout = logout;
window.bindAuthUI = bindAuthUI;
window.login = login;
window.renderCurrentUserUI = renderCurrentUserUI;
window.updateBiometricUI = updateBiometricUI;
