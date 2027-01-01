/* ============================================================
   پارسیس — دفترچه یادداشت (نسخه ۳ — رفع باگ دکمه بازگشت)
   مسیر: js/modules/notes.js
   ============================================================ */
'use strict';

var noteChecklist = [];
var noteImageRefs = [];

function getNoteCategoryMeta(key) {
    if (typeof NOTE_CATEGORIES === 'undefined') {
        return { key: key, label: 'شخصی', icon: '⭐', color: '#8b5cf6', bg: '#f3e8ff' };
    }
    for (var i = 0; i < NOTE_CATEGORIES.length; i++) {
        if (NOTE_CATEGORIES[i].key === key) return NOTE_CATEGORIES[i];
    }
    return NOTE_CATEGORIES[0];
}

/* ============================================================
   ✅ سوئیچ بین «فهرست» و «فرم جدید» (بدون تب)
   ============================================================ */
function switchNotesTab(tabName) {
    var activePage = document.querySelector('.page.active');
    if (!activePage || activePage.id.indexOf('page-notes') === -1) {
        activePage = document.getElementById('page-notes');
    }
    if (!activePage) return;

    var listContent = activePage.querySelector('#tab-notes-list');
    var addContent = activePage.querySelector('#tab-notes-add');

    if (tabName === 'add') {
        if (listContent) listContent.classList.remove('active');
        if (addContent) addContent.classList.add('active');
        setTimeout(function () {
            if (typeof attachDatePickers === 'function') attachDatePickers();
            var titleInp = activePage.querySelector('#nt-title');
            if (titleInp) titleInp.focus();
        }, 120);
        /* ✅ v2.7.5 — هم‌اندازه‌سازی بوم نقاشی وقتی فرم باز می‌شود */
        setTimeout(function () { _ntResizeCanvas(); _ntRedraw(); }, 220);
    } else {
        if (addContent) addContent.classList.remove('active');
        if (listContent) listContent.classList.add('active');
    }
}

var _noteImageDB = {
    _db: null,
    open: function () {
        if (this._db) return Promise.resolve(this._db);
        var self = this;
        return new Promise(function (resolve, reject) {
            if (!window.indexedDB) { reject(new Error('IndexedDB نیست')); return; }
            var req = indexedDB.open('parsisNoteImages', 1);
            req.onupgradeneeded = function (e) {
                var db = e.target.result;
                if (!db.objectStoreNames.contains('handles')) db.createObjectStore('handles', { keyPath: 'id' });
            };
            req.onsuccess = function (e) { self._db = e.target.result; resolve(self._db); };
            req.onerror = function (e) { reject(e.target.error); };
        });
    },
    put: function (id, handle) {
        return this.open().then(function (db) {
            return new Promise(function (resolve, reject) {
                var tx = db.transaction('handles', 'readwrite');
                tx.objectStore('handles').put({ id: id, handle: handle, savedAt: Date.now() });
                tx.oncomplete = function () { resolve(id); };
                tx.onerror = function (e) { reject(e.target.error); };
            });
        });
    },
    get: function (id) {
        return this.open().then(function (db) {
            return new Promise(function (resolve, reject) {
                var tx = db.transaction('handles', 'readonly');
                var req = tx.objectStore('handles').get(id);
                req.onsuccess = function () { resolve(req.result); };
                req.onerror = function (e) { reject(e.target.error); };
            });
        });
    },
    del: function (id) {
        return this.open().then(function (db) {
            return new Promise(function (resolve, reject) {
                var tx = db.transaction('handles', 'readwrite');
                tx.objectStore('handles').delete(id);
                tx.oncomplete = function () { resolve(); };
                tx.onerror = function (e) { reject(e.target.error); };
            });
        });
    }
};

var _noteImageUrlCache = {};

function pickNoteImagesFS() {
    if (!window.showOpenFilePicker) return Promise.resolve(null);
    return window.showOpenFilePicker({
        multiple: true,
        types: [{ description: 'تصاویر', accept: { 'image/*': ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp'] } }]
    }).then(function (handles) { return handles; }).catch(function (e) { if (e.name !== 'AbortError') console.warn(e); return null; });
}

function loadNoteImageRef(ref) {
    if (!ref || !ref.id) return Promise.resolve(null);
    if (_noteImageUrlCache[ref.id]) return Promise.resolve(_noteImageUrlCache[ref.id]);
    return _noteImageDB.get(ref.id).then(function (rec) {
        if (!rec || !rec.handle) return null;
        return rec.handle.getFile().then(function (file) {
            var url = URL.createObjectURL(file);
            _noteImageUrlCache[ref.id] = url;
            return url;
        });
    }).catch(function () { return null; });
}

async function addNoteImageHandles(handles) {
    if (!handles || !handles.length) return;
    for (var i = 0; i < handles.length; i++) {
        try {
            var h = handles[i];
            var file = await h.getFile();
            if (!file.type.startsWith('image/')) continue;
            var id = 'img-' + uid();
            await _noteImageDB.put(id, h);
            noteImageRefs.push({ id: id, name: file.name, size: file.size, type: file.type });
        } catch (e) { console.warn('image add failed', e); }
    }
    renderNoteImages();
}

async function addNoteImageFromFile(file) {
    if (!file.type.startsWith('image/')) return;
    if (file.size > 2 * 1024 * 1024) { if (!confirm('حجم تصویر بیشتر از ۲ مگابایت است. ادامه؟')) return; }
    var id = 'img-' + uid();
    var rec = { id: id, blob: file, name: file.name, size: file.size, type: file.type, isBlob: true };
    await _noteImageDB.open().then(function (db) {
        return new Promise(function (resolve, reject) {
            var tx = db.transaction('handles', 'readwrite');
            tx.objectStore('handles').put(rec);
            tx.oncomplete = resolve;
            tx.onerror = function (e) { reject(e.target.error); };
        });
    });
    noteImageRefs.push({ id: id, name: file.name, size: file.size, type: file.type, isBlob: true });
}

async function loadNoteImageRefBlob(ref) {
    if (_noteImageUrlCache[ref.id]) return _noteImageUrlCache[ref.id];
    var rec = await _noteImageDB.get(ref.id);
    if (!rec) return null;
    if (rec.blob) { var u = URL.createObjectURL(rec.blob); _noteImageUrlCache[ref.id] = u; return u; }
    return null;
}

async function handleNoteImagesFS() {
    var handles = await pickNoteImagesFS();
    if (handles) { await addNoteImageHandles(handles); } 
    else {
        var inp = document.createElement('input');
        inp.type = 'file'; inp.accept = 'image/*'; inp.multiple = true;
        inp.onchange = async function () {
            if (inp.files && inp.files.length) {
                for (var i = 0; i < inp.files.length; i++) await addNoteImageFromFile(inp.files[i]);
                renderNoteImages();
            }
        };
        inp.click();
    }
}

function handleNoteImages(files) {
    if (!files || files.length === 0) return;
    for (var i = 0; i < files.length; i++) addNoteImageFromFile(files[i]).then(renderNoteImages);
}

function renderNoteImages() {
    var box = document.getElementById('nt-images-preview');
    if (!box) return;
    box.innerHTML = '';
    if (noteImageRefs.length === 0) {
        box.innerHTML = '<div class="muted" style="font-size:0.75rem">تصویری اضافه نشده.</div>';
        return;
    }
    for (var i = 0; i < noteImageRefs.length; i++) {
        (function (idx) {
            var ref = noteImageRefs[idx];
            var wrap = document.createElement('div');
            wrap.className = 'note-img-thumb';
            var loading = document.createElement('div');
            loading.className = 'note-img-loading'; loading.textContent = '⏳'; wrap.appendChild(loading);
            var rm = document.createElement('button');
            rm.className = 'rm-img'; rm.textContent = '×'; rm.title = 'حذف';
            rm.addEventListener('click', function (e) {
                e.stopPropagation();
                _noteImageDB.del(ref.id).catch(function () {});
                delete _noteImageUrlCache[ref.id];
                noteImageRefs.splice(idx, 1);
                renderNoteImages();
            });
            wrap.appendChild(rm);
            box.appendChild(wrap);
            var loader = ref.isBlob ? loadNoteImageRefBlob(ref) : loadNoteImageRef(ref);
            loader.then(function (url) {
                loading.remove();
                if (url) {
                    var img = document.createElement('img');
                    img.src = url; img.alt = ref.name || ''; img.title = ref.name || '';
                    img.addEventListener('click', function () { openImageView(url); });
                    wrap.insertBefore(img, rm);
                } else {
                    var ph = document.createElement('div');
                    ph.className = 'note-img-missing'; ph.textContent = '❌'; ph.title = 'فایل «' + (ref.name || '') + '» یافت نشد';
                    wrap.insertBefore(ph, rm);
                }
            });
        })(i);
    }
}

function openImageView(src) {
    var srcEl = document.getElementById('imgview-src');
    if (srcEl) srcEl.src = src;
    var m = document.getElementById('imgview-modal');
    var o = document.getElementById('imgview-overlay');
    if (m) m.classList.add('show');
    if (o) o.classList.add('show');
}

function renderNoteChecklist() {
    var box = document.getElementById('nt-checklist');
    if (!box) return;
    box.innerHTML = '';
    if (noteChecklist.length === 0) noteChecklist.push({ id: uid(), text: '', done: false });
    for (var i = 0; i < noteChecklist.length; i++) {
        (function (idx) {
            var it = noteChecklist[idx];
            var row = document.createElement('div');
            row.className = 'cl-item-row';

            var cb = document.createElement('input');
            cb.type = 'checkbox'; cb.checked = !!it.done;
            cb.addEventListener('change', function () { it.done = this.checked; });

            var ta = document.createElement('textarea');
            ta.rows = 1; ta.placeholder = 'آیتم ' + toFa(idx + 1); ta.value = it.text || '';
            function autoResize() { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 200) + 'px'; }
            ta.addEventListener('input', function () { it.text = this.value; autoResize(); });
            ta.addEventListener('focus', autoResize);
            setTimeout(autoResize, 0);

            var upBtn = document.createElement('button');
            upBtn.type = 'button'; upBtn.className = 'cl-move-btn'; upBtn.textContent = '↑'; upBtn.title = 'انتقال به بالا';
            if (idx === 0) upBtn.disabled = true;
            upBtn.addEventListener('click', function () { var tmp = noteChecklist[idx]; noteChecklist[idx] = noteChecklist[idx - 1]; noteChecklist[idx - 1] = tmp; renderNoteChecklist(); });

            var downBtn = document.createElement('button');
            downBtn.type = 'button'; downBtn.className = 'cl-move-btn'; downBtn.textContent = '↓'; downBtn.title = 'انتقال به پایین';
            if (idx === noteChecklist.length - 1) downBtn.disabled = true;
            downBtn.addEventListener('click', function () { var tmp = noteChecklist[idx]; noteChecklist[idx] = noteChecklist[idx + 1]; noteChecklist[idx + 1] = tmp; renderNoteChecklist(); });

            var del = document.createElement('button');
            del.className = 'row-btn del'; del.textContent = '×';
            del.addEventListener('click', function () { noteChecklist.splice(idx, 1); renderNoteChecklist(); });

            row.appendChild(cb); row.appendChild(ta); row.appendChild(upBtn); row.appendChild(downBtn); row.appendChild(del);
            box.appendChild(row);
        })(i);
    }
}

/* ============================================================
   ✅ v2.7.5 — نقاشی با انگشت (دست‌نویس) در یادداشت
   بعد از ذخیرهٔ یادداشت، در صفحهٔ مشاهده، دکمهٔ «تبدیل به متن» هست.
   ✅ v2.7.8 — تبدیل حالا کاملاً «روی دستگاه» انجام می‌شود (درخواست کاربر:
   «می‌خوام تبدیل نقاشی به متن در خود نرم‌افزار باشه نه دستیار هوش مصنوعی»):
   خطوط قلم (stroke) با یادداشت ذخیره و به موتور تشخیص نوشتار داخلی اندروید
   (ML Kit Digital Ink — مدل رسمی فارسی «fa») پاس داده می‌شود؛ بدون هیچ سرویس
   ابری، بدون کلید دستیار و بعد از دانلود یک‌بارهٔ مدل، همیشه آفلاین.
   ============================================================ */
var _ntDraw = { strokes: [], tool: 'pen', width: 4, drawing: false, baseImg: null, dirty: false };
var _ntDrawRef = null; /* ref نقاشی ذخیره‌شدهٔ یادداشت جاری */

function _ntCanvas() { return document.getElementById('nt-draw-canvas'); }

function _ntResizeCanvas() {
    var c = _ntCanvas(); if (!c) return;
    var dpr = window.devicePixelRatio || 1;
    var w = c.clientWidth || 600, h = c.clientHeight || 260;
    if (!w || !h) return;
    var needW = Math.max(1, Math.round(w * dpr)), needH = Math.max(1, Math.round(h * dpr));
    if (c.width !== needW || c.height !== needH) {
        var tmp = document.createElement('canvas');
        tmp.width = Math.max(1, c.width); tmp.height = Math.max(1, c.height);
        try { tmp.getContext('2d').drawImage(c, 0, 0); } catch (eT) {}
        c.width = needW; c.height = needH;
        _ntRedraw();
        /* بازکشیدن تصویر پایه (ویرایش نقاشی قبلی) */
        try { var x = c.getContext('2d'); if (_ntDraw.baseImg) x.drawImage(_ntDraw.baseImg, 0, 0, c.width, c.height); } catch (eB) {}
    }
}

function _ntRedraw() {
    var c = _ntCanvas(); if (!c) return;
    var x = c.getContext('2d');
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height);
    if (_ntDraw.baseImg) { try { x.drawImage(_ntDraw.baseImg, 0, 0, c.width, c.height); } catch (eB) {} }
    _ntDraw.strokes.forEach(function (s) {
        if (!s || s.pts.length < 1) return;
        x.strokeStyle = (s.tool === 'eraser') ? '#ffffff' : (s.color || '#111827');
        x.lineWidth = (s.tool === 'eraser') ? s.w * 3 : s.w;
        x.lineCap = 'round'; x.lineJoin = 'round';
        x.beginPath();
        s.pts.forEach(function (p, i) {
            var px = p.nx * c.width, py = p.ny * c.height;
            if (i === 0) { x.moveTo(px, py); x.lineTo(px + 0.01, py); } else x.lineTo(px, py);
        });
        x.stroke();
    });
}

function _ntBindCanvas() {
    var c = _ntCanvas(); if (!c || c._ntBound) return;
    c._ntBound = true;
    function pos(e) {
        var r = c.getBoundingClientRect();
        return {
            nx: Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width))),
            ny: Math.max(0, Math.min(1, (e.clientY - r.top) / Math.max(1, r.height))),
            t: Date.now() // timestamp واقعی برای ترتیب و تشخیص دقیق‌تر strokeها
        };
    }
    c.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        _ntResizeCanvas();
        _ntDraw.drawing = true;
        try { c.setPointerCapture(e.pointerId); } catch (ec) {}
        _ntDraw.strokes.push({ tool: _ntDraw.tool, w: _ntDraw.width, color: '#111827', pts: [pos(e)] });
        _ntRedraw();
    });
    c.addEventListener('pointermove', function (e) {
        if (!_ntDraw.drawing) return;
        e.preventDefault();
        var s = _ntDraw.strokes[_ntDraw.strokes.length - 1]; if (!s) return;
        var p = pos(e);
        var lp = s.pts[s.pts.length - 1];
        if (lp && Math.abs(lp.nx - p.nx) < 0.002 && Math.abs(lp.ny - p.ny) < 0.002) return;
        s.pts.push(p);
        var x = c.getContext('2d');
        x.strokeStyle = (s.tool === 'eraser') ? '#ffffff' : (s.color || '#111827');
        x.lineWidth = ((s.tool === 'eraser') ? s.w * 3 : s.w);
        x.lineCap = 'round'; x.lineJoin = 'round';
        x.beginPath();
        x.moveTo((lp ? lp.nx : p.nx) * c.width, (lp ? lp.ny : p.ny) * c.height);
        x.lineTo(p.nx * c.width, p.ny * c.height);
        x.stroke();
        _ntDraw.dirty = true;
    });
    function finishDrawing(e) {
        if (!_ntDraw.drawing) return;
        /* آخرین مختصات قبل از رهاکردن انگشت هم باید در دادهٔ برداری ثبت شود. */
        if (e && e.type === 'pointerup') {
            var s = _ntDraw.strokes[_ntDraw.strokes.length - 1];
            if (s && s.pts && s.pts.length) {
                var p = pos(e);
                var lp = s.pts[s.pts.length - 1];
                var dx = lp ? Math.abs(lp.nx - p.nx) : 1;
                var dy = lp ? Math.abs(lp.ny - p.ny) : 1;
                if (dx >= 0.0005 || dy >= 0.0005) {
                    s.pts.push(p);
                    var ctx = c.getContext('2d');
                    ctx.strokeStyle = (s.tool === 'eraser') ? '#ffffff' : (s.color || '#111827');
                    ctx.lineWidth = (s.tool === 'eraser') ? s.w * 3 : s.w;
                    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
                    ctx.beginPath();
                    ctx.moveTo(lp.nx * c.width, lp.ny * c.height);
                    ctx.lineTo(p.nx * c.width, p.ny * c.height);
                    ctx.stroke();
                    _ntDraw.dirty = true;
                }
            }
        }
        _ntDraw.drawing = false;
    }
    /* pointerleave در بعضی WebViewها با وجود pointer capture هم زودتر می‌رسد؛
       پایان stroke را فقط به رویدادهای واقعی پایان/لغو قلم بسپار. */
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (ev) {
        c.addEventListener(ev, finishDrawing);
    });
    var penB = document.getElementById('nt-draw-pen');
    var erB = document.getElementById('nt-draw-eraser');
    var unB = document.getElementById('nt-draw-undo');
    var clB = document.getElementById('nt-draw-clear');
    var wR = document.getElementById('nt-draw-width');
    function markTool() {
        if (penB) penB.style.background = (_ntDraw.tool === 'pen') ? 'var(--primary-light)' : '';
        if (erB) erB.style.background = (_ntDraw.tool === 'eraser') ? 'var(--primary-light)' : '';
    }
    if (penB) penB.onclick = function () { _ntDraw.tool = 'pen'; markTool(); };
    if (erB) erB.onclick = function () { _ntDraw.tool = 'eraser'; markTool(); };
    if (unB) unB.onclick = function () { _ntDraw.strokes.pop(); _ntDraw.dirty = true; _ntRedraw(); };
    if (clB) clB.onclick = function () {
        if (!_ntDraw.strokes.length && !_ntDraw.baseImg) return;
        if (!confirm('کل نقاشی پاک شود؟')) return;
        _ntDraw.strokes = []; _ntDraw.baseImg = null; _ntDraw.dirty = true; _ntRedraw();
    };
    if (wR) wR.oninput = function () { _ntDraw.width = Number(this.value) || 4; };
    markTool();
    window.addEventListener('resize', function () { setTimeout(_ntResizeCanvas, 120); });
}

function clearNoteForm() {
    document.getElementById('nt-id').value = '';
    document.getElementById('nt-title').value = '';
    document.getElementById('nt-date').value = todayJalaliStr();
    document.getElementById('nt-content').value = '';
    var catEl = document.getElementById('nt-category');
    if (catEl) catEl.value = 'personal';
    noteChecklist = []; renderNoteChecklist();
    noteImageRefs = []; renderNoteImages();
    /* ✅ v2.7.5 — پاک‌کردن بوم نقاشی */
    _ntDraw.strokes = []; _ntDraw.baseImg = null; _ntDraw.dirty = false; _ntDraw.tool = 'pen';
    _ntDrawRef = null;
    _ntResizeCanvas(); _ntRedraw();
}

async function saveNote() {
    var id = document.getElementById('nt-id').value;
    var title = document.getElementById('nt-title').value.trim();
    if (!title) { alert('عنوان اجباری است.'); return; }

    var date = normalizeDigits(document.getElementById('nt-date').value.trim());
    var content = document.getElementById('nt-content').value;
    var categoryEl = document.getElementById('nt-category');
    var category = categoryEl ? (categoryEl.value || 'personal') : 'personal';
    var checklist = noteChecklist.filter(function (c) { return c.text && c.text.trim(); });
    var existing = id ? DB.load('notes', []).find(function (x) { return x.id === id; }) : null;

    /* ✅ v2.7.5 — ذخیرهٔ نقاشی دست‌نویس به‌صورت تصویر در حافظهٔ تصاویر یادداشت */
    /* ✅ v2.7.8 — ذخیرهٔ خطوط قلم (stroke) برای تبدیلِ روی دستگاه */
    var _ntTouched = !!(_ntDraw.strokes.length > 0 || _ntDraw.dirty);
    var _ntStrokesOut = null;
    var _ntAspect = 0.26;
    try {
        var ccA = _ntCanvas();
        if (ccA && ccA.width > 0) _ntAspect = ccA.height / Math.max(1, ccA.width);
    } catch (eAsp) { _ntAspect = 0.26; }
    var _ntHasPen = false;
    _ntDraw.strokes.forEach(function (s) { if (s && s.tool !== 'eraser' && s.pts && s.pts.length) _ntHasPen = true; });
    if (_ntHasPen) {
        _ntStrokesOut = [];
        _ntDraw.strokes.forEach(function (s) {
            if (!s || s.tool === 'eraser' || !s.pts || !s.pts.length) return;
            var sx = [], sy = [], st = [];
            s.pts.forEach(function (p, pi) {
                sx.push(Math.round(p.nx * 1000 * 100) / 100);
                sy.push(Math.round(p.ny * 1000 * _ntAspect * 100) / 100);
                st.push(Number(p.t) || (Date.now() - (s.pts.length - pi) * 16));
            });
            _ntStrokesOut.push({ x: sx, y: sy, t: st });
        });
    }
    try {
        var cc = _ntCanvas();
        if (cc && (_ntDraw.strokes.length > 0 || _ntDraw.dirty)) {
            if (_ntDrawRef && _ntDrawRef.id) { _noteImageDB.del(_ntDrawRef.id).catch(function () {}); }
            _ntDrawRef = null;
            if (_ntDraw.strokes.length > 0) {
                var b64 = cc.toDataURL('image/jpeg', 0.92);
                var bin = atob(b64.split(',')[1]);
                var arr = new Uint8Array(bin.length);
                for (var ib = 0; ib < bin.length; ib++) arr[ib] = bin.charCodeAt(ib);
                var blob2 = new Blob([arr], { type: 'image/jpeg' });
                var id2 = 'drw-' + uid();
                await _noteImageDB.open().then(function (db) {
                    return new Promise(function (res2, rej2) {
                        var tx = db.transaction('handles', 'readwrite');
                        tx.objectStore('handles').put({ id: id2, blob: blob2, name: 'handwriting', type: 'image/jpeg', isBlob: true, savedAt: Date.now() });
                        tx.oncomplete = function () { res2(); };
                        tx.onerror = function (e3) { rej2(e3.target.error); };
                    });
                });
                _ntDrawRef = { id: id2, name: 'handwriting', isBlob: true, type: 'image/jpeg' };
            }
        }
    } catch (eD) { console.warn('[notes] drawing save failed', eD); }

    var note = {
        id: id || uid(), title: title, date: date, content: content, category: category,
        checklist: checklist, imageRefs: noteImageRefs.slice(),
        drawingRef: _ntDrawRef ? JSON.parse(JSON.stringify(_ntDrawRef)) : (existing && existing.drawingRef && !_ntDraw.dirty ? existing.drawingRef : null),
        /* ✅ v2.7.8 — خطوط قلم برای تبدیل روی دستگاه (بدون دستیار هوشمند) */
        drawingStrokes: _ntTouched ? (_ntStrokesOut || []) : ((existing && existing.drawingStrokes) || null),
        drawingAspect: (_ntStrokesOut ? _ntAspect : ((existing && existing.drawingAspect) || 0)),
        archived: existing ? !!existing.archived : false, savedAt: Date.now()
    };

    var l = DB.load('notes', []);
    if (id) {
        for (var i = 0; i < l.length; i++) { if (l[i].id === id) l[i] = note; }
    } else {
        l.push(note);
    }
    /* ✅ v2.7.1 — ثبت ایجاد/ویرایش یادداشت در تاریخچه تغییر وضعیت */
    try { if (typeof Hist !== 'undefined' && Hist.log) Hist.log('notes', note.id, existing ? 'ویرایش' : 'ایجاد', existing || null, note, note.title || ''); } catch (eH) {}
    DB.save('notes', l);

    showToast('✅ یادداشت ذخیره شد.');
    clearNoteForm();
    renderNotesList();
    if (typeof updateHomeWidgets === 'function') updateHomeWidgets();

    /* ✅ برگشت به فهرست */
    switchNotesTab('list');
}

function renderNotesList() {
    var list = DB.load('notes', []);
    var filterEl = document.getElementById('notes-filter');
    /* ✅ v2.8.1 — جستجوی نرمال‌شدهٔ فارسی */
    var filter = filterEl ? (filterEl.value || '') : '';
    var box = document.getElementById('notes-list-body');
    if (!box) return;
    box.innerHTML = '';

    var view = state.notesView || 'all';
    var catFilterEl = document.getElementById('notes-cat-filter');
    var catFilter = catFilterEl ? (catFilterEl.value || '') : '';

    var tabs = document.querySelectorAll('[data-notes-view]');
    for (var ti = 0; ti < tabs.length; ti++) tabs[ti].classList.toggle('active', tabs[ti].getAttribute('data-notes-view') === view);

    list.sort(function (a, b) { return compareVals(b.date || '', a.date || ''); });
    var shown = 0;

    list.forEach(function (n) {
        if (view === 'archived' && !n.archived) return;
        if (view === 'all' && n.archived) return;
        var noteCat = n.category || 'personal';
        if (catFilter && noteCat !== catFilter) return;
        var txt = ((n.title || '') + ' ' + (n.content || ''));
        if (filter && !(typeof faMatch === 'function' ? faMatch(txt, filter) : txt.toLowerCase().indexOf(filter.toLowerCase()) !== -1)) return;
        shown++;

        var catMeta = getNoteCategoryMeta(noteCat);
        var catBadge = '<span class="note-cat-badge" style="background:' + catMeta.bg + ';color:' + catMeta.color + ';border:1px solid ' + catMeta.color + '40;padding:2px 8px;border-radius:8px;font-size:0.72rem;font-weight:800">' + catMeta.icon + ' ' + catMeta.label + '</span>';
        var row = document.createElement('div');
        row.className = 'note-compact-row' + (n.archived ? ' archived' : '');
        var archBadge = n.archived ? '<span class="nc-badge">📦 آرشیو</span>' : '';

        row.innerHTML = '<span style="font-size:1.1rem">📔</span>'
            + '<span class="nc-title">' + esc(n.title || 'بدون عنوان') + '</span>' + catBadge + archBadge
            + '<span class="nc-date">' + toFa(esc(n.date || '—')) + '</span>'
            + '<span class="nc-actions">'
            + '<button data-nt-view="' + n.id + '" title="مشاهده">👁</button>'
            + '<button data-nt-edit="' + n.id + '" title="ویرایش">✎</button>'
            + '<button data-nt-arch="' + n.id + '" title="' + (n.archived ? 'خروج از آرشیو' : 'آرشیو') + '">' + (n.archived ? '↩' : '📦') + '</button>'
            + '<button data-nt-del="' + n.id + '" title="حذف">×</button>'
            + '</span>';

        row.addEventListener('click', function (e) { if (e.target.closest('button')) return; openNoteView(n.id); });
        box.appendChild(row);
    });

    if (shown === 0) box.innerHTML = '<div class="widget-empty">📔 ' + (view === 'archived' ? 'آرشیوی وجود ندارد.' : 'هنوز یادداشتی ثبت نشده.') + '</div>';
    var countEl = document.getElementById('notes-count');
    if (countEl) countEl.textContent = toFa(shown);

    var viewBtns = box.querySelectorAll('[data-nt-view]');
    for (var v = 0; v < viewBtns.length; v++) {
        viewBtns[v].addEventListener('click', function (e) { e.stopPropagation(); openNoteView(this.getAttribute('data-nt-view')); });
    }

    var editBtns = box.querySelectorAll('[data-nt-edit]');
    for (var e2 = 0; e2 < editBtns.length; e2++) {
        editBtns[e2].addEventListener('click', function (e) {
            e.stopPropagation();
            var id = this.getAttribute('data-nt-edit');
            var n = DB.load('notes', []).find(function (x) { return x.id === id; });
            if (!n) return;
            document.getElementById('nt-id').value = n.id;
            document.getElementById('nt-title').value = n.title || '';
            document.getElementById('nt-date').value = n.date || '';
            document.getElementById('nt-content').value = n.content || '';
            var catEl = document.getElementById('nt-category');
            if (catEl) catEl.value = n.category || 'personal';
            noteChecklist = JSON.parse(JSON.stringify(n.checklist || []));
            noteImageRefs = (n.imageRefs || []).slice();
            renderNoteChecklist(); renderNoteImages();

            /* ✅ برگشت به فرم ویرایش */
            switchNotesTab('add');
        });
    }

    var archBtns = box.querySelectorAll('[data-nt-arch]');
    for (var a = 0; a < archBtns.length; a++) {
        archBtns[a].addEventListener('click', function (e) {
            e.stopPropagation();
            var id = this.getAttribute('data-nt-arch');
            var l = DB.load('notes', []);
            var _archBefore = null;
            for (var i = 0; i < l.length; i++) { if (l[i].id === id) { _archBefore = JSON.parse(JSON.stringify(l[i])); l[i].archived = !l[i].archived; } }
            /* ✅ v2.7.1 — ثبت تغییر وضعیت آرشیو در تاریخچه */
            var found = l.find(function (x) { return x.id === id; });
            try { if (typeof Hist !== 'undefined' && Hist.log && _archBefore && found) Hist.log('notes', id, found.archived ? 'آرشیو' : 'خروج از آرشیو', _archBefore, found, found.title || ''); } catch (eH4) {}
            DB.save('notes', l);
            renderNotesList();
            showToast(found && found.archived ? '📦 به آرشیو منتقل شد' : '↩ از آرشیو خارج شد');
        });
    }

    var delBtns = box.querySelectorAll('[data-nt-del]');
    for (var d = 0; d < delBtns.length; d++) {
        delBtns[d].addEventListener('click', function (e) {
            e.stopPropagation();
            var id = this.getAttribute('data-nt-del');
            if (!confirm('حذف شود؟')) return;
            var l = DB.load('notes', []).filter(function (x) { return x.id !== id; });
            /* ✅ v2.7.1 — ثبت حذف یادداشت در تاریخچه */
            try {
                var _ntDel = DB.load('notes', []).filter(function (x) { return x.id === id; })[0];
                if (_ntDel && typeof Hist !== 'undefined' && Hist.log) Hist.log('notes', id, 'حذف', _ntDel, null, _ntDel.title || '');
            } catch (eH5) {}
            DB.save('notes', l);
            renderNotesList();
            if (typeof updateHomeWidgets === 'function') updateHomeWidgets();
        });
    }
}

async function openNoteView(noteId) {
    var n = DB.load('notes', []).find(function (x) { return x.id === noteId; });
    if (!n) { showToast('یادداشت یافت نشد.'); return; }

    document.getElementById('noteview-title').textContent = '📔 ' + (n.title || 'یادداشت');
    var body = document.getElementById('noteview-body');
    var noteCat = n.category || 'personal';
    var catMeta = getNoteCategoryMeta(noteCat);

    var html = '<div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:14px"><div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><b>📅 ' + toFa(esc(n.date || '—')) + '</b><span class="note-cat-badge" style="background:' + catMeta.bg + ';color:' + catMeta.color + ';border:1px solid ' + catMeta.color + '40;padding:2px 8px;border-radius:8px;font-size:0.72rem;font-weight:800">' + catMeta.icon + ' ' + catMeta.label + '</span></div>' + (n.archived ? '<span class="badge badge-archived">📦 آرشیو شده</span>' : '') + '</div>';

    if (n.content) html += '<div style="background:var(--card-alt);padding:14px;border-radius:12px;font-size:0.9rem;white-space:pre-wrap;line-height:2;margin-bottom:14px;border:1px solid var(--border)">' + esc(n.content) + '</div>';

    if (n.checklist && n.checklist.length > 0) {
        var done = n.checklist.filter(function (c) { return c.done; }).length;
        html += '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><h3 style="color:var(--primary-dark);font-size:0.95rem;margin:0">✅ چک‌لیست (' + toFa(done) + '/' + toFa(n.checklist.length) + ')</h3><button class="note-share-sel" id="note-sel-all" style="padding:6px 12px;border-radius:10px;font-size:0.75rem">انتخاب همه</button></div>';
        html += '<ul class="note-checklist" id="note-checklist-ul">';
        n.checklist.forEach(function (c, i) {
            if (!c.text) return;
            html += '<li class="' + (c.done ? 'done' : '') + '"><input type="checkbox" class="item-select" data-item-idx="' + i + '"><input type="checkbox" disabled ' + (c.done ? 'checked' : '') + ' style="width:16px;height:16px;accent-color:var(--primary);flex-shrink:0"><span style="flex:1;word-break:break-word">' + esc(c.text) + '</span></li>';
        });
        html += '</ul>';
        html += '<div class="note-share-bar"><label>📤 اشتراک‌گذاری:</label><button class="note-share-btn" id="note-share-selected" disabled>ارسال موارد انتخابی</button><span id="note-sel-count" style="font-size:0.75rem;color:var(--text-muted)">۰ مورد انتخاب شده</span></div>';
    }

    if (n.imageRefs && n.imageRefs.length > 0) {
        html += '<h3 style="margin:14px 0 10px;color:var(--primary-dark);font-size:0.95rem">🖼 تصاویر (' + toFa(n.imageRefs.length) + ')</h3><div class="note-images" id="note-view-images"></div>';
    }

    /* ✅ v2.7.8 — نقاشی دست‌نویس + دکمهٔ تبدیل به متن (روی دستگاه) */
    if (n.drawingRef) {
        html += '<h3 style="margin:14px 0 10px;color:var(--primary-dark);font-size:0.95rem">✍️ نقاشی دست‌نویس</h3>'
            + '<div class="note-images" id="note-view-draw"></div>';
        if (n.drawingStrokes && n.drawingStrokes.length) {
            html += '<button type="button" id="note-convert-btn" class="btn-primary" style="margin-top:10px;width:100%">🔤 تبدیل به متن (روی دستگاه — بدون اینترنت)</button>';
        } else {
            html += '<div style="margin-top:10px;font-size:0.78rem;color:#92400e;background:#fef3c7;border:1px solid #fde68a;border-radius:10px;padding:10px">ℹ️ این نقاشی در نسخهٔ قبل فقط به‌صورت تصویر ذخیره شده و خطِ قلم ندارد. برای تبدیلِ روی دستگاه، یادداشت را ویرایش کنید، دوباره بنویسید و ذخیره کنید.</div>';
        }
    }

    body.innerHTML = html;

    var archBtn = document.getElementById('noteview-archive');
    archBtn.textContent = n.archived ? '↩ خارج از آرشیو' : '📦 آرشیو';
    archBtn.onclick = function () {
        var l = DB.load('notes', []);
        for (var i = 0; i < l.length; i++) { if (l[i].id === n.id) l[i].archived = !l[i].archived; }
        DB.save('notes', l);
        renderNotesList(); closeNoteView();
        var updated = l.find(function (x) { return x.id === n.id; });
        showToast(updated && updated.archived ? '📦 به آرشیو رفت' : '↩ از آرشیو خارج شد');
        if (typeof updateHomeWidgets === 'function') updateHomeWidgets();
    };

    document.getElementById('noteview-edit').onclick = function () {
        closeNoteView();
        goToPage('notes');
        var note = DB.load('notes', []).find(function (x) { return x.id === n.id; });
        if (!note) return;
        setTimeout(function () {
            document.getElementById('nt-id').value = note.id;
            document.getElementById('nt-title').value = note.title || '';
            document.getElementById('nt-date').value = note.date || '';
            document.getElementById('nt-content').value = note.content || '';
            var catEl = document.getElementById('nt-category');
            if (catEl) catEl.value = note.category || 'personal';
            noteChecklist = JSON.parse(JSON.stringify(note.checklist || []));
            noteImageRefs = (note.imageRefs || []).slice();
            renderNoteChecklist(); renderNoteImages();
            /* ✅ v2.7.5 — بارگذاری نقاشی قبلی روی بوم برای ویرایش */
            _ntDrawRef = note.drawingRef || null;
            _ntDraw.strokes = []; _ntDraw.dirty = false; _ntDraw.baseImg = null;
            switchNotesTab('add');
            setTimeout(function () {
                _ntResizeCanvas(); _ntRedraw();
                if (_ntDrawRef) {
                    var dLoader = _ntDrawRef.isBlob ? loadNoteImageRefBlob(_ntDrawRef) : loadNoteImageRef(_ntDrawRef);
                    dLoader.then(function (du) {
                        if (!du) { _ntRedraw(); return; }
                        var dimg = new Image();
                        dimg.onload = function () { _ntDraw.baseImg = dimg; _ntRedraw(); };
                        dimg.src = du;
                    }).catch(function () { _ntRedraw(); });
                }
            }, 200);
        }, 150);
    };

    document.getElementById('noteview-share').onclick = function () {
        var list = (n.checklist || []).filter(function (c) { return c.text && c.text.trim(); });
        if (list.length === 0) { showToast('چک‌لیستی وجود ندارد.'); return; }
        var catMeta2 = getNoteCategoryMeta(n.category || 'personal');
        var text = '📔 ' + (n.title || 'یادداشت') + '\n' + catMeta2.icon + ' ' + catMeta2.label + '\n' + '📅 ' + toFa(n.date || '') + '\n\n' + list.map(function (c) { return (c.done ? '✅' : '⬜') + ' ' + c.text; }).join('\n');
        if (navigator.share) navigator.share({ title: n.title || 'یادداشت', text: text }).catch(function () {});
        else if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { showToast('📋 متن کپی شد.'); }).catch(function () { alert(text); });
        else alert(text);
    };

    document.getElementById('noteview-close-btn').onclick = closeNoteView;

    if (n.imageRefs && n.imageRefs.length > 0) {
        var imgBox = document.getElementById('note-view-images');
        for (var ii = 0; ii < n.imageRefs.length; ii++) {
            (function (ref) {
                var loading = document.createElement('div'); loading.className = 'note-img-loading'; loading.textContent = '⏳'; imgBox.appendChild(loading);
                var loader = ref.isBlob ? loadNoteImageRefBlob(ref) : loadNoteImageRef(ref);
                loader.then(function (url) {
                    if (loading.parentNode) loading.parentNode.removeChild(loading);
                    if (url) {
                        var img = document.createElement('img');
                        img.src = url; img.alt = ref.name;
                        img.addEventListener('click', function () { openImageView(url); });
                        imgBox.appendChild(img);
                    } else {
                        var ph = document.createElement('div'); ph.className = 'note-img-missing'; ph.textContent = '❌'; ph.title = 'فایل حذف شده: ' + (ref.name || '');
                        imgBox.appendChild(ph);
                    }
                });
            })(n.imageRefs[ii]);
        }
    }

    /* ✅ v2.7.5 — نمایش نقاشی دست‌نویس + دکمهٔ تبدیل به متن */
    if (n.drawingRef) {
        var dBox = document.getElementById('note-view-draw');
        if (dBox) {
            var dLoading = document.createElement('div'); dLoading.className = 'note-img-loading'; dLoading.textContent = '⏳'; dBox.appendChild(dLoading);
            var dLoader = n.drawingRef.isBlob ? loadNoteImageRefBlob(n.drawingRef) : loadNoteImageRef(n.drawingRef);
            dLoader.then(function (dUrl) {
                if (dLoading.parentNode) dLoading.parentNode.removeChild(dLoading);
                if (dUrl) {
                    var dImg = document.createElement('img');
                    dImg.src = dUrl; dImg.alt = 'نقاشی دست‌نویس';
                    dImg.style.cssText = 'max-width:100%;border-radius:10px;border:1px solid var(--border);cursor:zoom-in';
                    dImg.addEventListener('click', function () { openImageView(dUrl); });
                    dBox.appendChild(dImg);
                } else {
                    var dPh = document.createElement('div'); dPh.className = 'note-img-missing'; dPh.textContent = '❌'; dPh.title = 'تصویر نقاشی یافت نشد';
                    dBox.appendChild(dPh);
                }
            });
        }
        var convBtn = document.getElementById('note-convert-btn');
        if (convBtn) convBtn.onclick = function () { convertNoteDrawingToText(n.id); };
    }

    var selAllBtn = document.getElementById('note-sel-all');
    if (selAllBtn) {
        selAllBtn.onclick = function () {
            var boxes = body.querySelectorAll('.item-select');
            var allChecked = Array.from(boxes).every(function (b) { return b.checked; });
            boxes.forEach(function (b) { b.checked = !allChecked; });
            updateShareState();
        };
    }

    function updateShareState() {
        var boxes = body.querySelectorAll('.item-select');
        var selected = [];
        boxes.forEach(function (b) { if (b.checked) selected.push(Number(b.getAttribute('data-item-idx'))); });
        var shareBtn = document.getElementById('note-share-selected');
        var cnt = document.getElementById('note-sel-count');
        if (shareBtn) shareBtn.disabled = selected.length === 0;
        if (cnt) cnt.textContent = toFa(selected.length) + ' مورد انتخاب شده';
        return selected;
    }

    body.querySelectorAll('.item-select').forEach(function (cb) { cb.addEventListener('change', updateShareState); });

    var shareBtn = document.getElementById('note-share-selected');
    if (shareBtn) {
        shareBtn.onclick = function () {
            var selected = updateShareState();
            if (selected.length === 0) return;
            var items = selected.map(function (i) { return n.checklist[i]; }).filter(Boolean);
            var catMeta3 = getNoteCategoryMeta(n.category || 'personal');
            var text = '📔 ' + (n.title || 'یادداشت') + '\n' + catMeta3.icon + ' ' + catMeta3.label + '\n' + '📅 ' + toFa(n.date || '') + '\n\n' + items.map(function (c, i) { return (i + 1) + '. ' + (c.done ? '✅' : '⬜') + ' ' + c.text; }).join('\n');
            if (navigator.share) navigator.share({ title: n.title || 'یادداشت', text: text }).catch(function () {});
            else if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { showToast('📋 متن کپی شد.'); }).catch(function () { alert(text); });
            else alert(text);
        };
    }

    document.getElementById('noteview-modal').classList.add('show');
    document.getElementById('noteview-overlay').classList.add('show');
}

function closeNoteView() {
    var m = document.getElementById('noteview-modal');
    var o = document.getElementById('noteview-overlay');
    if (m) m.classList.remove('show');
    if (o) o.classList.remove('show');
}

function bindNotesForm() {
    /* ✅ دکمه یادداشت جدید در فهرست */
    var openNewBtn = document.getElementById('notes-open-new-btn');
    if (openNewBtn && !openNewBtn.dataset.bound) {
        openNewBtn.dataset.bound = '1';
        openNewBtn.onclick = function () {
            clearNoteForm();
            switchNotesTab('add');
        };
    }

    /* ✅ دکمه بازگشت به فهرست */
    var backBtn = document.getElementById('notes-back-btn');
    if (backBtn && !backBtn.dataset.bound) {
        backBtn.dataset.bound = '1';
        backBtn.onclick = function () {
            clearNoteForm();
            switchNotesTab('list');
        };
    }

    var addItemBtn = document.getElementById('nt-add-item');
    if (addItemBtn && !addItemBtn.dataset.bound) {
        addItemBtn.dataset.bound = '1';
        addItemBtn.addEventListener('click', function () { noteChecklist.push({ id: uid(), text: '', done: false }); renderNoteChecklist(); });
    }

    var saveBtn = document.getElementById('nt-save');
    if (saveBtn && !saveBtn.dataset.bound) {
        saveBtn.dataset.bound = '1';
        saveBtn.addEventListener('click', saveNote);
    }
    /* ✅ v2.7.5 — اتصال بوم نقاشی با انگشت */
    _ntBindCanvas();

    var newBtn = document.getElementById('nt-new');
    if (newBtn && !newBtn.dataset.bound) {
        newBtn.dataset.bound = '1';
        newBtn.addEventListener('click', clearNoteForm);
    }

    var cancelBtn = document.getElementById('nt-cancel');
    if (cancelBtn && !cancelBtn.dataset.bound) {
        cancelBtn.dataset.bound = '1';
        cancelBtn.addEventListener('click', function () {
            clearNoteForm();
            switchNotesTab('list');
        });
    }

    var imgInput = document.getElementById('nt-image-input');
    if (imgInput && !imgInput.dataset.bound) {
        imgInput.dataset.bound = '1';
        imgInput.addEventListener('click', function (e) { if (window.showOpenFilePicker) { e.preventDefault(); handleNoteImagesFS(); } });
        imgInput.addEventListener('change', function () {
            if (!window.showOpenFilePicker && this.files && this.files.length) handleNoteImages(this.files);
            this.value = '';
        });
    }

    var filterEl = document.getElementById('notes-filter');
    if (filterEl && !filterEl.dataset.bound) {
        filterEl.dataset.bound = '1';
        filterEl.addEventListener('input', renderNotesList);
    }

    var catFilter = document.getElementById('notes-cat-filter');
    if (catFilter && !catFilter.dataset.bound) {
        catFilter.dataset.bound = '1';
        catFilter.addEventListener('change', renderNotesList);
    }

    var viewBtns = document.querySelectorAll('[data-notes-view]');
    for (var nv = 0; nv < viewBtns.length; nv++) {
        if (viewBtns[nv].dataset.bound) continue;
        viewBtns[nv].dataset.bound = '1';
        viewBtns[nv].addEventListener('click', function () {
            state.notesView = this.getAttribute('data-notes-view');
            saveState(LS_KEYS.NOTES_VIEW);
            renderNotesList();
        });
    }
}

/* ============================================================
   ✅ v2.7.5 — تبدیل نقاشی دست‌نویس به متن
   ✅ v2.7.8 — بازنویسی کامل: تبدیل «روی دستگاه» با موتور تشخیص
   نوشتار داخلی اندروید (ML Kit Digital Ink — مدل رسمی فارسی fa).
   دیگر از دستیار هوش مصنوعی، کلید API یا هر سرویس ابری استفاده
   نمی‌شود؛ مدل فارسی یک‌بار دانلود و بعد از آن همیشه آفلاین است.
   ============================================================ */
async function convertNoteDrawingToText(noteId) {
    var n = DB.load('notes', []).find(function (x) { return x.id === noteId; });
    if (!n) { showToast('یادداشت یافت نشد.'); return; }

    /* ✅ v2.7.8 — تبدیل فقط با خطوط قلم (stroke) ممکن است */
    var strokes = (n.drawingStrokes && n.drawingStrokes.length) ? n.drawingStrokes : null;
    if (!strokes) {
        if (n.drawingRef) {
            showToast('⚠️ این نقاشی قبل از این نسخه فقط به‌صورت تصویر ذخیره شده و خطِ قلم ندارد. لطفاً یادداشت را ویرایش کنید، دست‌نوشته را دوباره بکشید و ذخیره کنید تا تبدیلِ روی دستگاه کار کند.', 7000);
        } else {
            showToast('نقاشی‌ای برای تبدیل نیست.');
        }
        return;
    }

    /* فقط در اپ اندروید (موتور تشخیص داخلی اندروید) */
    var P = null;
    try {
        P = (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()
            && window.Capacitor.Plugins && window.Capacitor.Plugins.Parsis) || null;
    } catch (eP) { P = null; }
    if (!P || typeof P.handwritingRecognize !== 'function') {
        showToast('ℹ️ تبدیل روی دستگاه (بدون اینترنت و بدون دستیار) در اپ اندروید پارسیس فعال است؛ نسخهٔ وب از این قابلیت پشتیبانی نمی‌کند.', 6000);
        return;
    }

    try {
        showToast('⏳ در حال خواندن دست‌نویس روی دستگاه…');

        /* آماده‌سازی مدل فارسی: اگر هنوز دانلود نشده، یک‌بار دانلود می‌شود (بعدش آفلاین) */
        if (typeof P.handwritingPrepare === 'function') {
            try {
                var pr = await P.handwritingPrepare({ lang: 'fa' });
                if (pr && pr.fresh) showToast('📥 مدل فارسی یک‌بار دانلود شد — از این به بعد تبدیل کاملاً آفلاین است.');
            } catch (eDl) {
                var dlDetail = String((eDl && (eDl.message || eDl.code)) || eDl || 'خطای نامشخص');
                var diagnostic = null;
                try {
                    if (typeof P.handwritingDiagnostics === 'function') {
                        diagnostic = await P.handwritingDiagnostics({ lang: 'fa' });
                    }
                } catch (eDiag) {
                    console.warn('[notes] handwriting diagnostics failed:', eDiag);
                }
                var diagnosticText = diagnostic ? (
                    ' | مدل فارسی: ' + (diagnostic.modelResolved ? 'شناسایی شد' : 'شناسایی نشد') +
                    ' | مدل نصب: ' + (diagnostic.modelDownloaded ? 'بله' : 'خیر') +
                    ' | Android API: ' + (diagnostic.androidSdk || '?') +
                    ' | Google Play services: ' + (diagnostic.googlePlayServicesInstalled ? (diagnostic.googlePlayServicesVersion || 'نصب') : 'یافت نشد') +
                    (diagnostic.modelStatusError ? ' | وضعیت مدل: ' + diagnostic.modelStatusError : '') +
                    (diagnostic.googlePlayServicesError ? ' | خطای سرویس گوگل: ' + diagnostic.googlePlayServicesError : '')
                ) : '';
                showToast('⚠️ آماده‌سازی مدل فارسی ناموفق بود. خطا: ' + dlDetail + diagnosticText, 12000);
                console.error('[notes] Persian handwriting model preparation failed:', {
                    error: eDl, diagnostic: diagnostic
                });
                return;
            }
        }

        /* مختصات قلم هنگام ذخیره در فضای ۱۰۰۰×(۱۰۰۰×نسبت بوم) نرمال شده‌اند؛
           اعلام WritingArea به ML Kit برای تشخیص چندخطی فارسی مهم است. */
        var drawingAspect = Number(n.drawingAspect) || 0.26;
        var writingHeight = Math.max(120, Math.min(1200, Math.round(1000 * drawingAspect)));
        var r = await P.handwritingRecognize({
            lang: 'fa',
            strokes: strokes,
            // ML Kit Digital Ink در نسخهٔ فعلی context را الزامی می‌داند؛
            // برای یادداشت مستقل، متن پیشین وجود ندارد و رشتهٔ خالی معتبر است.
            preContext: '',
            writingArea: { width: 1000, height: writingHeight }
        });
        var txt = '';
        if (r && typeof r.text === 'string') txt = r.text;
        txt = String(txt || '').trim();
        if (!txt) {
            var alt = (r && r.candidates && r.candidates.length) ? String(r.candidates[0] || '').trim() : '';
            if (!alt) { showToast('متنِ خوانا پیدا نشد — لطفاً درشت‌تر و جدا از هم بنویسید.'); return; }
            txt = alt;
        }
        if (!confirm('متن استخراج‌شده از دست‌نویس (روی دستگاه):\n\n' + txt + '\n\nبه متن یادداشت اضافه شود؟')) return;
        n.content = (n.content ? n.content + '\n' : '') + txt;
        var l = DB.load('notes', []);
        for (var i = 0; i < l.length; i++) { if (l[i].id === n.id) l[i].content = n.content; }
        DB.save('notes', l);
        try { if (typeof Hist !== 'undefined' && Hist.log) Hist.log('notes', n.id, 'تبدیل دست‌نویس به متن (روی دستگاه)', null, null, n.title || ''); } catch (eH) {}
        showToast('✅ متن به یادداشت اضافه شد');
        renderNotesList();
        closeNoteView();
        openNoteView(n.id);
    } catch (e) {
        var msg = String((e && e.message) || e || '');
        if (msg.indexOf('model-not-downloaded') !== -1) {
            showToast('⚠️ مدل فارسی هنوز روی دستگاه نصب نیست. اتصال اینترنت و سرویس‌های Google Play را بررسی کنید و دوباره تلاش کنید.', 8000);
        } else if (msg.indexOf('no-strokes') !== -1) {
            showToast('نقاشی‌ای برای تبدیل نیست.');
        } else {
            showToast('⚠️ تبدیل ناموفق: ' + (msg || 'خطای نامشخص'), 6000);
        }
    }
}
window.convertNoteDrawingToText = convertNoteDrawingToText;

window.noteChecklist      = noteChecklist;
window.noteImageRefs      = noteImageRefs;
window.getNoteCategoryMeta = getNoteCategoryMeta;
window.switchNotesTab     = switchNotesTab;
window.renderNoteChecklist = renderNoteChecklist;
window.renderNoteImages   = renderNoteImages;
window.openImageView      = openImageView;
window.clearNoteForm      = clearNoteForm;
window.saveNote           = saveNote;
window.renderNotesList    = renderNotesList;
window.openNoteView       = openNoteView;
window.closeNoteView      = closeNoteView;
window.bindNotesForm      = bindNotesForm;

console.log('✅ [modules/notes.js] loaded — v3 (back button fixed)');