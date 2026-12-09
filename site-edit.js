/* ==========================================================================
   site-edit.js — 편집 모드: 글자와 사진을 화면에서 바로 고치기
   --------------------------------------------------------------------------
   · 헤더 연필(✎) 또는 메뉴 → 편집 모드
     - 점선 상자 글자: 눌러서 바로 고쳐요 (엔터 = 줄바꿈)
     - 점선 상자 사진: 누르면 '사진 올리기 · 주소로 바꾸기 · 원래대로'
     - 아래 막대에서 저장 (모든 기기에) · 취소
   · 저장: data/content.json  { items: { 키: { t: '글' } | { src: '사진' } } }
     올린 사진: data/images/site/ (잠금이 켜져 있으면 다른 사진처럼 암호화)
   · 고칠 수 있게 하려면 HTML 에 붙이기만 하면 돼요:
       글  →  <p data-edit="home.hello">안녕하세요</p>
       사진 →  <img data-edit-img="home.photo" src="...">
     키(home.hello)는 사이트 안에서 겹치지 않게. 원래 적힌 글 · 사진이 '원래대로'의 값이에요.
   ========================================================================== */
(function () {
    var FILE = 'data/content.json';
    var CACHE = 'site_content';
    var IMG_DIR = 'data/images/site/';
    var items = {};           // 저장된 값
    var draft = null;         // 편집 중 바뀐 것 { 키: { t } | { src, file, preview } | null(원래대로) }
    var on = false, bar = null;

    var PEN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17v3z"/><path d="m14.5 7.5 3 3"/></svg>';
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function readCache() { try { return JSON.parse(localStorage.getItem(CACHE) || 'null'); } catch (e) { return null; } }
    function writeCache(v) { try { localStorage.setItem(CACHE, JSON.stringify(v)); } catch (e) {} }
    function token() { return !!(window.ghdb && window.ghdb.hasToken()); }
    var plainOk = (function () { var d = document.createElement('div'); try { d.contentEditable = 'plaintext-only'; return d.contentEditable === 'plaintext-only'; } catch (e) { return false; } })();

    /* ---------------- 적용 ---------------- */
    // 처음 그려진 값을 '원래대로' 값으로 기억
    function remember(el) {
        if (el.hasAttribute('data-edit-img')) { if (el.dataset.edDef == null) el.dataset.edDef = el.getAttribute('src') || ''; }
        else if (el.dataset.edDef == null) el.dataset.edDef = el.innerHTML;
    }
    function setText(el, t) { el.innerHTML = esc(t).replace(/\n/g, '<br>'); }
    function getText(el) { return (el.innerText || el.textContent || '').replace(/\r/g, '').replace(/ /g, ' ').replace(/\n+$/, ''); }
    function valueFor(key) {
        if (draft && Object.prototype.hasOwnProperty.call(draft, key)) return draft[key];
        return items[key];
    }
    function applyEl(el) {
        remember(el);
        var img = el.hasAttribute('data-edit-img'), key = img ? el.dataset.editImg : el.dataset.edit;
        var v = valueFor(key);
        if (img) {
            var src = v && (v.preview || v.src) ? (v.preview || v.src) : el.dataset.edDef;
            if (el.getAttribute('src') !== src) el.setAttribute('src', src);
        } else if (document.activeElement !== el) {
            if (v && typeof v.t === 'string') setText(el, v.t);
            else if (el.innerHTML !== el.dataset.edDef) el.innerHTML = el.dataset.edDef;
        }
        el.classList.toggle('ed-dirty', !!(draft && Object.prototype.hasOwnProperty.call(draft, key)));
    }
    function apply(scope) {
        (scope || document).querySelectorAll('[data-edit],[data-edit-img]').forEach(function (el) {
            applyEl(el);
            if (on) arm(el);
        });
    }

    /* ---------------- 편집 켜기 · 끄기 ---------------- */
    function arm(el) {
        if (el.hasAttribute('data-edit-img')) return;
        if (el.isContentEditable) return;
        el.setAttribute('contenteditable', plainOk ? 'plaintext-only' : 'true');
        el.setAttribute('spellcheck', 'false');
    }
    function disarm(el) { el.removeAttribute('contenteditable'); el.removeAttribute('spellcheck'); }
    function start() {
        if (on) return;
        on = true; draft = {};
        document.documentElement.classList.add('editing');
        apply();
        showBar();
        syncBtn();
    }
    function stop(keep) {
        if (!on) return;
        on = false;
        document.documentElement.classList.remove('editing');
        document.querySelectorAll('[data-edit]').forEach(disarm);
        if (!keep && draft) Object.keys(draft).forEach(function (k) { var v = draft[k]; if (v && v.preview) URL.revokeObjectURL(v.preview); });
        draft = null;
        apply();
        hideBar(); closePop();
        syncBtn();
    }
    function syncBtn() {
        var b = document.getElementById('btn-edit');
        if (b) b.setAttribute('aria-pressed', on ? 'true' : 'false');
        if (window.renderSideTools) window.renderSideTools();
    }
    function count() { return draft ? Object.keys(draft).length : 0; }

    /* ---------------- 아래 막대 ---------------- */
    function showBar() {
        if (!bar) {
            bar = document.createElement('div');
            bar.className = 'ed-bar out';
            bar.setAttribute('role', 'toolbar');
            bar.innerHTML = '<span class="ed-msg"></span><button class="ed-btn" data-ed="cancel" type="button">취소</button><button class="ed-btn pri" data-ed="save" type="button">저장</button>';
            document.body.appendChild(bar);
            bar.addEventListener('click', function (e) {
                var b = e.target.closest('[data-ed]'); if (!b) return;
                if (b.dataset.ed === 'cancel') {
                    if (count() && !confirm('고친 ' + count() + '곳을 저장하지 않고 끝낼까요?')) return;
                    return stop(false);
                }
                if (b.dataset.ed === 'save') save();
            });
        }
        updateBar();
        requestAnimationFrame(function () { requestAnimationFrame(function () { bar.classList.remove('out'); }); });
    }
    function hideBar() { if (bar) bar.classList.add('out'); }
    function updateBar(msg) {
        if (!bar) return;
        var n = count();
        bar.querySelector('.ed-msg').innerHTML = msg || (n ? '<b>' + n + '곳</b> 고쳤어요' : '글자 · 사진을 눌러서 고쳐요');
        bar.querySelector('[data-ed=save]').textContent = n ? '저장' : '끝내기';
    }

    /* ---------------- 글자 ---------------- */
    function onInput(e) {
        if (!on) return;
        var el = e.target.closest && e.target.closest('[data-edit]'); if (!el) return;
        var key = el.dataset.edit, t = getText(el);
        var orig = items[key] && typeof items[key].t === 'string' ? items[key].t : null;
        var defText = (function () { var d = document.createElement('div'); d.innerHTML = el.dataset.edDef || ''; d.style.cssText = 'position:absolute;left:-9999px;white-space:pre-wrap'; document.body.appendChild(d); var x = getText(d); d.remove(); return x; })();
        if ((orig != null ? orig : defText) === t) delete draft[key];
        else draft[key] = { t: t };
        // 같은 키가 여러 곳에 있으면 같이 (예: 헤더 이름)
        document.querySelectorAll('[data-edit="' + key + '"]').forEach(function (o) { if (o !== el) setText(o, t); o.classList.toggle('ed-dirty', !!draft[key]); });
        el.classList.toggle('ed-dirty', !!draft[key]);
        updateBar();
    }
    // 붙여넣기는 글자만
    function onPaste(e) {
        if (!on || !e.target.closest || !e.target.closest('[data-edit]') || plainOk) return;
        e.preventDefault();
        var t = (e.clipboardData || window.clipboardData).getData('text/plain');
        document.execCommand('insertText', false, t);
    }

    /* ---------------- 누르기: 편집 중에는 링크 · 버튼 대신 고치기 ---------------- */
    function onClickCapture(e) {
        if (!on) return;
        if (e.target.closest('.ed-bar, .ed-pop, .ss-bg, .hd-acts, .hd-menu, .sb-top, #side-tools')) return;
        var img = e.target.closest('[data-edit-img]');
        var txt = e.target.closest('[data-edit]');
        if (img || txt || e.target.closest('a, button, [onclick]')) { e.preventDefault(); e.stopPropagation(); }
        if (img) return imgMenu(img, e.clientX, e.clientY);
        if (txt && document.activeElement !== txt) txt.focus();
    }

    /* ---------------- 사진 ---------------- */
    var pop = null;
    function closePop() { if (pop) { pop.remove(); pop = null; } }
    function imgMenu(el, x, y) {
        closePop();
        var key = el.dataset.editImg, has = (draft && draft[key] !== undefined) ? draft[key] !== null : !!items[key];
        pop = document.createElement('div');
        pop.className = 'ed-pop';
        pop.innerHTML = '<button type="button" data-p="file">사진 올리기</button><button type="button" data-p="url">주소로 바꾸기</button>' +
            (has || (draft && draft[key]) ? '<button type="button" data-p="reset" class="danger">원래대로</button>' : '');
        document.body.appendChild(pop);
        var w = pop.offsetWidth, h = pop.offsetHeight;
        var left = Math.min(Math.max(8, x), innerWidth - w - 8), top = Math.min(Math.max(8, y), innerHeight - h - 8);
        pop.style.left = left + 'px'; pop.style.top = top + 'px';
        pop.style.setProperty('--ox', (x - left) + 'px'); pop.style.setProperty('--oy', (y - top) + 'px');
        pop.addEventListener('click', function (e) {
            var b = e.target.closest('[data-p]'); if (!b) return;
            closePop();
            var p = b.dataset.p;
            if (p === 'reset') { setImg(key, items[key] ? null : undefined); return; }
            if (p === 'url') {
                var u = prompt('사진 주소 (https://…)', (items[key] && /^https?:/.test(items[key].src)) ? items[key].src : '');
                if (u == null) return;
                u = u.trim();
                if (!/^https?:\/\//.test(u)) return alert('https:// 로 시작하는 주소를 넣어 주세요.');
                return setImg(key, { src: u });
            }
            var inp = document.createElement('input');
            inp.type = 'file'; inp.accept = 'image/*';
            inp.onchange = function () {
                var f = inp.files && inp.files[0]; if (!f) return;
                shrink(f).then(function (out) { setImg(key, { file: out, preview: URL.createObjectURL(new Blob([out.bytes], { type: out.type })) }); }, function () { alert('사진을 읽지 못했어요.'); });
            };
            inp.click();
        });
        setTimeout(function () {
            document.addEventListener('pointerdown', function off(e) { if (pop && !pop.contains(e.target)) closePop(); document.removeEventListener('pointerdown', off, true); }, true);
        }, 0);
    }
    // v: 값 · null(저장된 것을 지우고 원래대로) · undefined(바뀐 것 없음)
    function setImg(key, v) {
        var old = draft[key]; if (old && old.preview) URL.revokeObjectURL(old.preview);
        if (v === undefined) delete draft[key]; else draft[key] = v;
        document.querySelectorAll('[data-edit-img="' + key + '"]').forEach(applyEl);
        updateBar();
    }
    // 긴 쪽 2000px · JPEG (움짤 · 작은 PNG 는 그대로)
    function shrink(file) {
        return new Promise(function (ok, fail) {
            if (/gif/.test(file.type) || (/png|webp/.test(file.type) && file.size < 600 * 1024)) {
                return file.arrayBuffer().then(function (b) { ok({ bytes: new Uint8Array(b), type: file.type, ext: (file.type.split('/')[1] || 'png').replace('jpeg', 'jpg') }); }, fail);
            }
            var img = new Image(), url = URL.createObjectURL(file);
            img.onload = function () {
                var k = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
                c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
                var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
                URL.revokeObjectURL(url);
                c.toBlob(function (b) { if (!b) return fail(); b.arrayBuffer().then(function (a) { ok({ bytes: new Uint8Array(a), type: 'image/jpeg', ext: 'jpg' }); }); }, 'image/jpeg', 0.88);
            };
            img.onerror = function () { URL.revokeObjectURL(url); fail(); };
            img.src = url;
        });
    }

    /* ---------------- 저장 ---------------- */
    var saving = false;
    function save() {
        if (saving) return;
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
        if (!count()) return stop(false);
        if (!token()) return alert('저장하려면 오른쪽 위 자물쇠에 GitHub 토큰을 넣어 주세요.\n(고친 내용은 편집 모드를 끝내기 전까지 그대로 있어요)');
        saving = true;
        var btn = bar.querySelector('[data-ed=save]'); btn.disabled = true;
        updateBar('저장 중…');
        var repo = window.ghdb.repo(), files = {}, d = draft;
        var ups = Object.keys(d).filter(function (k) { return d[k] && d[k].file; });
        Promise.all(ups.map(function (k) { return repo.putBlob(d[k].file.bytes); })).then(function (shas) {
            ups.forEach(function (k, i) {
                var p = IMG_DIR + k.replace(/[^a-z0-9_-]+/gi, '-') + '-' + Date.now().toString(36) + '.' + d[k].file.ext;
                files[p] = shas[i];
                d[k] = { src: p, preview: d[k].preview };
            });
            // 바꾸거나 지운 사진 중 여기서 올렸던 옛 파일은 지움
            Object.keys(d).forEach(function (k) { var o = items[k]; if (o && o.src && o.src.indexOf(IMG_DIR) === 0 && (!d[k] || d[k].src !== o.src)) files[o.src] = null; });
            var j = {}; j[FILE] = { fallback: { version: 1, items: {} }, mutate: function (cur) {
                cur = cur && typeof cur === 'object' ? cur : {};
                var it = cur.items && typeof cur.items === 'object' ? cur.items : {};
                Object.keys(d).forEach(function (k) { if (d[k] === null) delete it[k]; else it[k] = d[k].src ? { src: d[k].src } : { t: d[k].t }; });
                return { version: 1, items: it, updated_at: new Date().toISOString() };
            } };
            return repo.commit('편집: ' + Object.keys(d).join(', ').slice(0, 60), files, j);
        }).then(function (res) {
            items = (res && res[FILE] && res[FILE].items) || items;
            writeCache(items);
            // 방금 올린 사진은 사이트에 반영되기 전까지 미리보기 주소로 보여 줌
            var keepPrev = {};
            Object.keys(d).forEach(function (k) { if (d[k] && d[k].preview) keepPrev[k] = d[k].preview; });
            saving = false; btn.disabled = false;
            stop(true);
            Object.keys(keepPrev).forEach(function (k) { document.querySelectorAll('[data-edit-img="' + k + '"]').forEach(function (el) { el.src = keepPrev[k]; }); });
        }).catch(function (e) {
            console.error(e);
            saving = false; btn.disabled = false; updateBar();
            alert('저장하지 못했어요.\n' + (e.message || e));
        });
    }

    /* ---------------- 불러오기 ---------------- */
    function load() {
        if (!window.ghdb) return;
        window.ghdb.repo().readJSON(FILE, null).then(function (c) {
            if (!c || !c.items) return;
            if (JSON.stringify(c.items) === JSON.stringify(items)) return;
            items = c.items; writeCache(items); apply();
        }).catch(function (e) { console.warn('site content', e); });
    }
    items = readCache() || {};

    document.addEventListener('DOMContentLoaded', function () {
        var b = document.getElementById('btn-edit');
        if (b) { b.innerHTML = PEN; b.addEventListener('click', function () { on ? (count() ? save() : stop(false)) : start(); }); }
        apply();
        document.addEventListener('click', onClickCapture, true);
        document.addEventListener('input', onInput, true);
        document.addEventListener('paste', onPaste, true);
        document.addEventListener('keydown', function (e) { if (on && e.key === 'Escape') { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); closePop(); } });
        (window.vault ? window.vault.ready : Promise.resolve()).then(load);
        // 다른 기기에서 고치면 같이
        if (token() && window.ghdb.live && window.ghdb.live.on) try { window.ghdb.live.on([FILE], function () { if (!on) load(); }); } catch (e) {}
    });

    window.siteEdit = { apply: apply, start: start, stop: stop, isOn: function () { return on; }, toggle: function () { on ? (count() ? save() : stop(false)) : start(); } };
})();
