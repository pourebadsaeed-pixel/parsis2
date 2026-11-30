/* ============================================================
   پارسیس — مدیریت کاربران (نسخه ۲ — کامل)
   مسیر: js/modules/users.js   (✅ v2.4.0 — گروه کاربری + تاریخچه تغییر وضعیت + انتقال به بخش امنیت)
   
   ویژگی‌ها:
     ✅ رفرنس به شخص
     ✅ سرپرست اصلی همیشه در لیست (غیرقابل حذف)
     ✅ پسورد مخفی + دکمه نمایش
     ✅ تکرار کلمه عبور
     ✅ تیک سرپرست (دسترسی کامل)
     ✅ تیک فعال/غیرفعال
     ✅ سرپرست می‌تواند همه را ویرایش کند
     ✅ کاربر عادی فقط خودش را
     ✅ حداقل یک سرپرست همیشه باید باقی بماند
   ============================================================ */
'use strict';

var ADMIN_USERNAME = 'سرپرست';
/* ✅ v2.7.4 — این رشته دیگر «رمز» نیست؛ فقط برای تشخیص حساب‌های قدیمی
   که هنوز رمز پیش‌فرض دارند و باید به‌صورت اجباری تغییرش دهند استفاده می‌شود.
   هیچ کاربر جدیدی با این رشته ساخته نمی‌شود. */
var ADMIN_DEFAULT_PASSWORD = 'گویندگان';
var ADMIN_MAIN_ID = 'u_admin';

/* ============================================================
   بخش ۱ — Defaults + Migration
   ============================================================ */
function getDefaultUsers() {
    /* ✅ v2.7.4 — اصلاح امنیتی مهم:
       قبلاً سرپرست با رمز پیش‌فرض معروف «گویندگان» ساخته می‌شد و هر کسی که
       اپ را نصب می‌کرد (یا لینک رله را داشت) با همان رمز به دیتای کامل
       دسترسی داشت. حالا حساب سرپرست با یک رمز تصادفیِ نامعلوم ساخته
       می‌شود (فقط هشش ذخیره می‌شود) و کاربر باید بار اول، رمز سرپرست را
       خودش از پنجرهٔ «تنظیم رمز سرپرست» تعیین کند.
       حساب‌های قدیمی هم بعد از ورود با رمز پیش‌فرض، اجباراً به تغییر رمز
       هدایت می‌شوند (تغییر اجباری رمز). */
    var admin = {
        id: ADMIN_MAIN_ID,
        username: ADMIN_USERNAME,
        personId: '',
        isAdmin: true,
        active: true,
        passSet: false   /* رمز هنوز توسط کاربر تنظیم نشده */
    };
    if (typeof parsisMakePasswordRecord === 'function') {
        /* رمز تصادفی نامعلوم — فقط هش ذخیره می‌شود و به هیچ‌کس نشان داده نمی‌شود */
        var secret = 'rnd-' + Date.now() + '-' + Math.random().toString(36).slice(2) + '-parsis';
        var rec = parsisMakePasswordRecord(secret);
        admin.passHash = rec.passHash;
        admin.salt = rec.salt;
    } else {
        admin.password = 'rnd-' + Date.now() + '-' + Math.random().toString(36).slice(2) + '-parsis';
    }
    return [admin];
}

/* ✅ v2.7.5 — آیا این کاربر هنوز رمز خودش را تنظیم نکرده؟
   قاعدهٔ اصلی: اگر رمز حساب هنوز همان رمز پیش‌فرض قدیمی باشد — حتی اگر
   passSet=true شده باشد — حساب «نیازمند تنظیم رمز» است. این باعث می‌شود
   هیچ مسیری (ورود با نام کاربری، بازیابی نشست، اثر انگشت) نتواند با رمز
   پیش‌فرض وارد برنامه شود. */
function userPassNeedsSetup(u) {
    if (!u) return false;
    var isDefault = false;
    try {
        isDefault = (typeof parsisVerifyPassword === 'function'
            && parsisVerifyPassword(u, ADMIN_DEFAULT_PASSWORD));
    } catch (e) {}
    if (isDefault) return true;
    if (u.passSet === false) return true;
    if (!u.passHash && !u.password) return true;
    return false;
}
window.userPassNeedsSetup = userPassNeedsSetup;

function runUserMigrations() {
    try {
        var users = DB.load('users', null);
        if (!Array.isArray(users)) users = [];

        var changed = false;

        /* افزودن فیلدهای جدید به کاربران قدیمی */
        users.forEach(function (u) {
            if (!u.id) { u.id = uid(); changed = true; }
            if (typeof u.isAdmin === 'undefined') { u.isAdmin = false; changed = true; }
            if (typeof u.active === 'undefined') { u.active = true; changed = true; }
            if (typeof u.personId === 'undefined') { u.personId = ''; changed = true; }
            /* ✅ v2.4.0 — عضویت گروه کاربری */
            if (typeof u.groupId === 'undefined') { u.groupId = ''; changed = true; }
        });

        /* ✅ v2.0.1 — migration امنیتی: هش کردن رمزهای متن‌ساده قدیمی.
           چون متن رمز در رکورد موجود است، مستقیماً هش و حذف می‌شود. */
        if (typeof parsisHasLegacyPassword === 'function') {
            users.forEach(function (u) {
                if (parsisHasLegacyPassword(u)) {
                    try {
                        parsisUpgradeUserPassword(u, u.password);
                        changed = true;
                    } catch (e) { console.warn('[users] hash migration failed', e); }
                }
            });
        }

        /* ✅ v2.7.8 — ریشه‌کنی باگ «با سرپرست لاگین می‌کنم، سرپرست2 وارد می‌شود»:
           اگر به هر دلیل تاریخی چند رکورد id یکسان داشته باشند (مثلاً دو کاربر
           با id='u_admin')، بازخوانی نشست (checkAuth) به‌جای رکورد درست، اولین
           رکورد هم‌id را برمی‌گرداند و نام کاربر عوض می‌شود. اینجا idهای تکراری
           اصلاح می‌شوند: برای id اصلی سرپرست ('u_admin') اولویت با رکوردی است
           که نامش دقیقاً «سرپرست» است؛ بقیه id تازه می‌گیرند. */
        (function dedupeUserIds() {
            var keepIdx = -1, firstAdminIdx = -1;
            for (var di = 0; di < users.length; di++) {
                var du = users[di];
                if (du.id !== ADMIN_MAIN_ID) continue;
                if (firstAdminIdx === -1) firstAdminIdx = di;
                if ((typeof normalizeFaLogin === 'function'
                        ? normalizeFaLogin(du.username) === normalizeFaLogin(ADMIN_USERNAME)
                        : (du.username || '').trim() === ADMIN_USERNAME)) { keepIdx = di; break; }
            }
            /* اگر هیچ رکوردی با نام «سرپرست» این id را ندارد، اولین رکوردِ دارای
               id اصلی نگه داشته می‌شود تا منطق تغییر نام آن مختل نشود */
            if (keepIdx === -1) keepIdx = firstAdminIdx;
            var seenIds = {};
            users.forEach(function (u, ix) {
                if (u.id === ADMIN_MAIN_ID) {
                    if (ix === keepIdx) return; /* رکورد رسمی «سرپرست» — id اصلی می‌ماند */
                    var freshA = uid() + '-' + (ix + 1);
                    try {
                        if (typeof Hist !== 'undefined' && Hist.log) Hist.log('users', freshA, 'اصلاح شناسهٔ تکراری', { oldId: u.id }, { newId: freshA }, u.username || '');
                    } catch (eH1) {}
                    console.warn('[users migration] شناسهٔ تکراری اصلاح شد: ' + u.id + ' → ' + freshA + ' (' + (u.username || '') + ')');
                    u.id = freshA;
                    changed = true;
                    return;
                }
                if (!seenIds[u.id]) { seenIds[u.id] = true; return; }
                var fresh = uid() + '-' + (ix + 1);
                try {
                    if (typeof Hist !== 'undefined' && Hist.log) Hist.log('users', fresh, 'اصلاح شناسهٔ تکراری', { oldId: u.id }, { newId: fresh }, u.username || '');
                } catch (eH) {}
                console.warn('[users migration] شناسهٔ تکراری اصلاح شد: ' + u.id + ' → ' + fresh + ' (' + (u.username || '') + ')');
                u.id = fresh;
                changed = true;
            });
        })();

        /* اطمینان از وجود سرپرست اصلی */
        var adminById = users.find(function (u) { return u.id === ADMIN_MAIN_ID; });
        var adminByName = users.find(function (u) {
            return typeof normalizeFaLogin === 'function'
                ? normalizeFaLogin(u.username) === normalizeFaLogin(ADMIN_USERNAME)
                : (u.username || '').trim() === ADMIN_USERNAME;
        });

        if (!adminById && !adminByName) {
            users.unshift(getDefaultUsers()[0]);
            changed = true;
        } else if (adminById && !adminByName) {
            adminById.username = ADMIN_USERNAME;
            changed = true;
        }

        /* اطمینان از isAdmin برای اصلی */
        if (adminById && adminById.isAdmin !== true) {
            adminById.isAdmin = true;
            changed = true;
        }

        /* اطمینان از حداقل یک سرپرست */
        var hasAnyAdmin = users.some(function (u) { return u.isAdmin === true; });
        if (!hasAnyAdmin) {
            if (adminById) { adminById.isAdmin = true; }
            else if (adminByName) { adminByName.isAdmin = true; }
            else { users.unshift(getDefaultUsers()[0]); }
            changed = true;
        }

        if (changed || !DB.load('users', null)) {
            DB.save('users', users);
            console.log('[users migration] total: ' + users.length);
        }
    } catch (e) {
        console.warn('[users migration]', e);
    }
}

function initUsers() {
    runUserMigrations();
}

/* ============================================================
   بخش ۲ — Helper
   ============================================================ */
function _upEl(id) {
    var activePage = document.querySelector('.page.active');
    if (activePage) {
        var el = activePage.querySelector('#' + id);
        if (el) return el;
    }
    return document.getElementById(id);
}

function _upSetVal(id, val) {
    var el = _upEl(id);
    if (el) el.value = (val === undefined || val === null) ? '' : val;
}

function _upSetCheck(id, val) {
    var el = _upEl(id);
    if (el) el.checked = !!val;
}

function _upGetVal(id) {
    var el = _upEl(id);
    return el ? el.value : '';
}

function _upGetCheck(id) {
    var el = _upEl(id);
    return el ? el.checked : false;
}

function _upCurrentUser() {
    return (typeof state !== 'undefined' && state.currentUser) ? state.currentUser : {};
}

function _upIsAdmin() {
    var cu = _upCurrentUser();
    if (cu.isAdmin === true) return true;
    /* fallback: اگه session قدیمی است، از DB چک کن */
    try {
        var users = DB.load('users', []);
        var found = users.find(function (u) { return u.id === cu.id; });
        return found && found.isAdmin === true;
    } catch (e) { return false; }
}

/* ============================================================
   بخش ۳ — پر کردن dropdown اشخاص
   ============================================================ */
function populatePersonSelect() {
    var pSel = _upEl('user-person');
    if (!pSel) return;

    var currentVal = pSel.value;
    var persons = DB.load('persons', []);
    if (!Array.isArray(persons)) persons = [];

    pSel.innerHTML = '<option value="">— بدون شخص —</option>';

    if (persons.length === 0) {
        pSel.innerHTML = '<option value="">— ابتدا از «اشخاص» تعریف کنید —</option>';
        return;
    }

    persons.forEach(function (p) {
        var o = document.createElement('option');
        o.value = p.id;
        o.textContent = ((p.first || '') + ' ' + (p.last || '')).trim() || ('شخص ' + String(p.id).substr(0, 4));
        pSel.appendChild(o);
    });

    if (currentVal) pSel.value = currentVal;
}

/* ✅ v2.4.0 — پر کردن dropdown گروه‌های کاربری */
function populateGroupSelect() {
    var gSel = _upEl('user-group');
    if (!gSel) return;
    var currentVal = gSel.value;
    var groups = DB.load('userGroups', []);
    if (!Array.isArray(groups)) groups = [];

    gSel.innerHTML = '<option value="">— بدون گروه —</option>';
    groups.forEach(function (g) {
        if (g.active === false) return;
        var o = document.createElement('option');
        o.value = g.id;
        o.textContent = g.name || 'گروه';
        gSel.appendChild(o);
    });
    if (currentVal) gSel.value = currentVal;
}

/* ============================================================
   بخش ۴ — رندر فهرست
   ============================================================ */
function renderUsersList() {
    var list = DB.load('users', []);
    if (!Array.isArray(list)) list = [];

    var tb = _upEl('users-list-body');
    if (!tb) return;
    tb.innerHTML = '';

    var filterEl = _upEl('users-filter');
    var filter = filterEl ? (filterEl.value || '').toLowerCase() : '';

    var persons = DB.load('persons', []);
    var pMap = {};
    if (Array.isArray(persons)) {
        persons.forEach(function (p) { pMap[p.id] = ((p.first || '') + ' ' + (p.last || '')).trim(); });
    }

    /* ✅ v2.4.0 — نقشه نام گروه‌ها */
    var groups = DB.load('userGroups', []);
    var gMap = {};
    if (Array.isArray(groups)) {
        groups.forEach(function (g) { gMap[g.id] = g.name || 'گروه'; });
    }

    var cu = _upCurrentUser();
    var iAmAdmin = _upIsAdmin();

    var shown = 0;
    list.forEach(function (u) {
        var pName = (u.personId && pMap[u.personId]) ? pMap[u.personId] : '—';
        var gName = (u.groupId && gMap[u.groupId]) ? gMap[u.groupId] : '—';

        if (filter) {
            var hay = ((u.username || '') + ' ' + pName + ' ' + gName).toLowerCase();
            if (hay.indexOf(filter) === -1) return;
        }
        shown++;

        var roleBadge = u.isAdmin
            ? '<span class="badge badge-approved">👑 سرپرست</span>'
            : '<span class="badge badge-type">کاربر</span>';

        var activeBadge = (u.active !== false)
            ? '<span class="badge badge-approved">✓ فعال</span>'
            : '<span class="badge badge-draft">غیرفعال</span>';

        var canEdit = iAmAdmin || u.id === cu.id;
        var canDelete = iAmAdmin && u.id !== ADMIN_MAIN_ID && u.id !== cu.id;
        /* ✅ v2.1.0 — فرم دسترسی برای کاربران غیرسرپرست */
        var canPerms = iAmAdmin && u.isAdmin !== true;

        var tr = document.createElement('tr');
        if (u.id === cu.id) tr.style.background = 'linear-gradient(90deg,#dbeafe,#ffffff)';
        if (u.active === false) tr.style.opacity = '0.6';

        tr.innerHTML =
              '<td dir="rtl">' + esc(u.username) + (u.id === cu.id ? ' <span style="font-size:.68rem;color:#1e40af;background:#dbeafe;padding:1px 8px;border-radius:8px;font-weight:800">(شما)</span>' : '') + '</td>'
            + '<td>' + esc(pName) + '</td>'
            + '<td>' + esc(gName) + '</td>'
            + '<td>' + roleBadge + '</td>'
            + '<td>' + activeBadge + '</td>'
            + '<td><div class="row-actions">'
            +   (canPerms ? '<button class="row-btn perms" data-id="' + u.id + '" title="حقوق دسترسی و محدودیت">🔐</button>' : '')
            +   Hist.rowBtn(u.id, u.username || '')
            +   (canEdit ? '<button class="row-btn edit" data-id="' + u.id + '" title="ویرایش">✎</button>' : '')
            +   (canDelete ? '<button class="row-btn del" data-id="' + u.id + '" title="حذف">×</button>' : '')
            + '</div></td>';
        tb.appendChild(tr);
    });

    if (shown === 0) {
        tb.innerHTML = '<tr><td colspan="6" class="empty-row">یافت نشد.</td></tr>';
    }

    /* ✅ v2.4.0 — بایند دکمه‌های تاریخچه */
    if (typeof Hist !== 'undefined' && Hist.bindRowButtons) Hist.bindRowButtons(tb, 'users');

    var countEl = _upEl('users-count');
    if (countEl) countEl.textContent = toFa(shown);

    /* بایند دکمه‌ها */
    tb.querySelectorAll('.row-btn.perms').forEach(function (b) {
        b.onclick = function () {
            var id = this.getAttribute('data-id');
            /* ✅ v2.4.0 — فرم دسترسی به بخش «امنیت» منتقل شد */
            if (typeof openUserPerms === 'function') openUserPerms(id);
        };
    });

    tb.querySelectorAll('.row-btn.edit').forEach(function (b) {
        b.onclick = function () {
            var id = this.getAttribute('data-id');
            var u = DB.load('users', []).find(function (x) { return x.id === id; });
            if (!u) { showToast('کاربر یافت نشد'); return; }
            fillUserForm(u);
            var activePage = document.querySelector('.page.active');
            var addTab = activePage ? activePage.querySelector('[data-tab="users-add"]') : null;
            if (addTab) addTab.click();
        };
    });

    tb.querySelectorAll('.row-btn.del').forEach(function (b) {
        b.onclick = function () {
            var id = this.getAttribute('data-id');
            var u = DB.load('users', []).find(function (x) { return x.id === id; });
            if (!u) return;

            if (u.id === ADMIN_MAIN_ID) {
                alert('❌ کاربر «سرپرست» اصلی قابل حذف نیست.');
                return;
            }

            var cu = _upCurrentUser();
            if (cu.id === id) {
                alert('❌ نمی‌توانید حساب خودتان را حذف کنید.');
                return;
            }

            if (u.isAdmin) {
                var others = DB.load('users', []).filter(function (x) {
                    return x.id !== id && x.isAdmin === true;
                });
                if (others.length === 0) {
                    alert('❌ حداقل یک سرپرست باید باقی بماند. ابتدا کاربر دیگری را سرپرست کنید.');
                    return;
                }
            }

            if (!confirm('حذف کاربر «' + u.username + '»؟')) return;

            var l = DB.load('users', []).filter(function (x) { return x.id !== id; });
            /* ✅ v2.4.0 — ثبت حذف در تاریخچه */
            if (typeof Hist !== 'undefined' && Hist.log) Hist.log('users', id, 'حذف', u, null, u.username || '');
            DB.save('users', l);
            renderUsersList();
            showToast('🗑 کاربر حذف شد');
        };
    });

    if (typeof buildFilterRow === 'function') buildFilterRow(document.getElementById('users-table'));
}

/* ============================================================
   بخش ۵ — پر کردن فرم (برای ویرایش)
   ============================================================ */
function fillUserForm(u) {
    if (!u) return;

    _upSetVal('user-id', u.id || '');
    _upSetVal('user-username', u.username || '');

    /* ✅ پسورد خالی می‌مونه (امنیت + کاربر خودش تصمیم می‌گیره تغییر بده یا نه) */
    _upSetVal('user-password', '');
    _upSetVal('user-password-confirm', '');

    /* اطمینان از password type */
    var pwEl = _upEl('user-password');
    var cfEl = _upEl('user-password-confirm');
    if (pwEl) pwEl.type = 'password';
    if (cfEl) cfEl.type = 'password';
    var toggleBtn = _upEl('user-password-toggle');
    if (toggleBtn) toggleBtn.textContent = '👁';

    /* پر کردن dropdown اشخاص قبل از ست کردن */
    populatePersonSelect();

    _upSetVal('user-person', u.personId || '');
    /* ✅ v2.4.0 — گروه کاربری */
    populateGroupSelect();
    _upSetVal('user-group', u.groupId || '');
    _upSetCheck('user-is-admin', u.isAdmin === true);
    _upSetCheck('user-active', u.active !== false);

    /* قفل کردن isAdmin اگه کاربر عادی است */
    var isAdminEl = _upEl('user-is-admin');
    if (isAdminEl) {
        isAdminEl.disabled = !_upIsAdmin() || u.id === ADMIN_MAIN_ID;
        if (u.id === ADMIN_MAIN_ID) {
            isAdminEl.title = 'نقش «سرپرست» اصلی قابل تغییر نیست';
        } else if (!_upIsAdmin()) {
            isAdminEl.title = 'فقط سرپرست می‌تواند نقش را تغییر دهد';
        } else {
            isAdminEl.title = '';
        }
    }

    /* غیرفعال کردن active checkbox اگه self است */
    var activeEl = _upEl('user-active');
    if (activeEl) {
        var cu = _upCurrentUser();
        activeEl.disabled = (u.id === ADMIN_MAIN_ID) || (cu.id === u.id);
        if (u.id === ADMIN_MAIN_ID) activeEl.title = 'حساب «سرپرست» اصلی قابل غیرفعال‌سازی نیست';
        else if (cu.id === u.id) activeEl.title = 'نمی‌توانید حساب خودتان را غیرفعال کنید';
        else activeEl.title = '';
    }

    /* برچسب دکمه ذخیره */
    var saveBtn = _upEl('save-user');
    if (saveBtn) saveBtn.innerHTML = '💾 ذخیره تغییرات';
}

/* ============================================================
   بخش ۶ — پاک کردن فرم (کاربر جدید)
   ============================================================ */
function clearUserForm() {
    _upSetVal('user-id', '');
    _upSetVal('user-username', '');
    _upSetVal('user-password', '');
    _upSetVal('user-password-confirm', '');
    _upSetVal('user-person', '');
    /* ✅ v2.4.0 — گروه کاربری */
    populateGroupSelect();
    _upSetVal('user-group', '');
    _upSetCheck('user-is-admin', false);
    _upSetCheck('user-active', true);

    var pwEl = _upEl('user-password');
    var cfEl = _upEl('user-password-confirm');
    if (pwEl) pwEl.type = 'password';
    if (cfEl) cfEl.type = 'password';
    var toggleBtn = _upEl('user-password-toggle');
    if (toggleBtn) toggleBtn.textContent = '👁';

    var isAdminEl = _upEl('user-is-admin');
    if (isAdminEl) {
        isAdminEl.disabled = !_upIsAdmin();
        isAdminEl.title = '';
    }

    var activeEl = _upEl('user-active');
    if (activeEl) { activeEl.disabled = false; activeEl.title = ''; }

    var saveBtn = _upEl('save-user');
    if (saveBtn) saveBtn.innerHTML = '💾 ذخیره';
}

/* ============================================================
   بخش ۷ — بایند فرم
   ============================================================ */
function bindUsersForm() {
    /* هر بار، dropdown اشخاص را پر کن */
    populatePersonSelect();

    var saveBtn = _upEl('save-user');
    if (saveBtn && !saveBtn.dataset.bound) {
        saveBtn.dataset.bound = '1';
        saveBtn.onclick = function () {
            var id = _upGetVal('user-id');
            var username = (_upGetVal('user-username') || '').trim();
            var password = _upGetVal('user-password') || '';
            var passwordConfirm = _upGetVal('user-password-confirm') || '';
            var personId = _upGetVal('user-person') || '';
            var groupId = _upGetVal('user-group') || ''; /* ✅ v2.4.0 */
            var isAdmin = _upGetCheck('user-is-admin');
            var active = _upGetCheck('user-active');

            var iAmAdmin = _upIsAdmin();
            var cu = _upCurrentUser();

            /* --- ولیدیشن --- */
            if (!username) { alert('⚠️ نام کاربری اجباری است.'); return; }

            var isEditing = !!id;
            if (!isEditing && !iAmAdmin) {
                alert('⚠️ فقط سرپرست می‌تواند کاربر جدید ایجاد کند.');
                return;
            }

            if (!isEditing && !password) { alert('⚠️ کلمه عبور برای کاربر جدید اجباری است.'); return; }
            if (password && password.length < 3) { alert('⚠️ کلمه عبور حداقل ۳ کاراکتر باشد.'); return; }
            if (password && password !== passwordConfirm) {
                alert('⚠️ کلمه عبور و تکرار آن یکسان نیستند.');
                return;
            }

            var list = DB.load('users', []);
            if (!Array.isArray(list)) list = [];

            /* نام کاربری تکراری؟ */
            var dup = list.find(function (x) {
                if (x.id === id) return false;
                return normalizeFaLogin(x.username) === normalizeFaLogin(username);
            });
            if (dup) { alert('⚠️ نام کاربری «' + username + '» قبلاً برای «' + dup.username + '» ثبت شده.'); return; }

            /* --- ویرایش --- */
            if (isEditing) {
                var u = list.find(function (x) { return x.id === id; });
                if (!u) { alert('❌ کاربر یافت نشد.'); return; }

                /* فقط سرپرست می‌تواند نقش را تغییر دهد */
                if (!iAmAdmin) isAdmin = u.isAdmin;
                if (u.id === ADMIN_MAIN_ID) isAdmin = true;

                /* نمی‌توان نقش «سرپرست» اصلی را برداشت */
                if (u.id === ADMIN_MAIN_ID && !isAdmin) {
                    alert('❌ نمی‌توانید نقش «سرپرست» اصلی را بردارید.');
                    return;
                }

                /* نمی‌توان آخرین سرپرست را کاربر عادی کرد */
                if (u.isAdmin && !isAdmin) {
                    var otherAdmins = list.filter(function (x) {
                        return x.id !== id && x.isAdmin === true;
                    });
                    if (otherAdmins.length === 0) {
                        alert('❌ حداقل یک سرپرست باید باقی بماند. ابتدا کاربر دیگری را سرپرست کنید.');
                        return;
                    }
                }

                /* نمی‌توان خودت را غیرفعال کنی */
                if (u.id === ADMIN_MAIN_ID && !active) {
                    alert('❌ حساب «سرپرست» اصلی قابل غیرفعال‌سازی نیست.');
                    return;
                }
                if (cu.id === id && !active) {
                    alert('❌ نمی‌توانید حساب خودتان را غیرفعال کنید.');
                    return;
                }

                var _uBefore = JSON.parse(JSON.stringify(u)); /* ✅ v2.4.0 — برای تاریخچه */
                u.username = username;
                u.personId = personId;
                u.groupId = groupId;
                u.isAdmin = isAdmin;
                u.active = active;
                /* ✅ v2.0.1 — ذخیره امن رمز جدید (هش + salt، حذف متن ساده)
                   ✅ v2.7.4 — پرچم passSet هم ثبت می‌شود */
                if (password) {
                    if (typeof parsisMakePasswordRecord === 'function') {
                        var recE = parsisMakePasswordRecord(password);
                        u.passHash = recE.passHash;
                        u.salt = recE.salt;
                        u.passSet = true;
                        try { delete u.password; } catch (e) { u.password = undefined; }
                    } else {
                        u.password = password;
                        u.passSet = true;
                    }
                }

                /* آپدیت session اگه خودش را ویرایش می‌کند */
                if (cu.id === id) {
                    cu.isAdmin = isAdmin;
                    cu.active = active;
                    state.currentUser = cu;
                    try { sessionStorage.setItem('parsis.session', JSON.stringify(cu)); } catch (e) {}
                }

                /* ✅ v2.4.0 — ثبت در تاریخچه تغییر وضعیت */
                if (typeof Hist !== 'undefined' && Hist.log) Hist.log('users', u.id, 'ویرایش', _uBefore, u);
                showToast('✅ تغییرات ذخیره شد.');

            } else {
                /* --- کاربر جدید --- (✅ v2.0.1 — رمز به‌صورت هش‌شده ذخیره می‌شود) */
                var recN = (typeof parsisMakePasswordRecord === 'function')
                    ? parsisMakePasswordRecord(password) : null;
                var newUser = {
                    id: uid(),
                    username: username,
                    personId: personId,
                    groupId: groupId,
                    isAdmin: iAmAdmin ? isAdmin : false,
                    active: active
                };
                if (recN) { newUser.passHash = recN.passHash; newUser.salt = recN.salt; }
                else { newUser.password = password; }
                newUser.passSet = true;
                list.push(newUser);
                /* ✅ v2.4.0 — ثبت در تاریخچه تغییر وضعیت */
                if (typeof Hist !== 'undefined' && Hist.log) Hist.log('users', newUser.id, 'ایجاد', null, newUser);
                showToast('✅ کاربر جدید «' + username + '» ایجاد شد.');
            }

            DB.save('users', list);
            clearUserForm();
            renderUsersList();

            var activePage = document.querySelector('.page.active');
            var listTab = activePage ? activePage.querySelector('[data-tab="users-list"]') : null;
            if (listTab) listTab.click();
        };
    }

    var newBtn = _upEl('new-user');
    if (newBtn && !newBtn.dataset.bound) {
        newBtn.dataset.bound = '1';
        newBtn.onclick = clearUserForm;
    }

    /* دکمه نمایش/مخفی پسورد */
    var toggleBtn = _upEl('user-password-toggle');
    if (toggleBtn && !toggleBtn.dataset.bound) {
        toggleBtn.dataset.bound = '1';
        toggleBtn.onclick = function () {
            var pwEl = _upEl('user-password');
            var cfEl = _upEl('user-password-confirm');
            if (!pwEl) return;
            var isHidden = pwEl.type === 'password';
            pwEl.type = isHidden ? 'text' : 'password';
            if (cfEl) cfEl.type = isHidden ? 'text' : 'password';
            this.textContent = isHidden ? '🙈' : '👁';
        };
    }
}

/* ============================================================
   بخش ۸ — Init صفحه
   ============================================================ */
function initUsersPage() {
    initUsers();
    populatePersonSelect();
    populateGroupSelect();
    renderUsersList();
    bindUsersForm();
    /* ✅ v2.4.0 — تب تاریخچه تغییر وضعیت کاربران */
    if (typeof Hist !== 'undefined' && Hist.renderTab) Hist.renderTab('users', '#user-id', '#hist-users');
}

/* ============================================================
   صادرسازی
   ============================================================ */
window.renderUsersList      = renderUsersList;
window.initUsersPage        = initUsersPage;
window.initUsers            = initUsers;
window.populatePersonSelect = populatePersonSelect;
window.fillUserForm         = fillUserForm;
window.clearUserForm        = clearUserForm;
window.bindUsersForm        = bindUsersForm;
window.populateGroupSelect  = populateGroupSelect;
window.runUserMigrations    = runUserMigrations;

console.log('✅ [modules/users.js] loaded — complete rewrite');
