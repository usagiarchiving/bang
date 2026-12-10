/* site-noti.js — 왼쪽 메뉴 알림 (종 버튼 → 옆에 팝업 카드)
   시온 메시지 · 대화 · 편지 · 인스타 · 오늘의 알림을 한 목록으로 (minjung/letters.json · minjung/insta.json 을 읽기만 함)
   안 읽음: 메시지는 김민정 창과 같은 기준(mj_sion_seen), 오늘의 알림은 mj_brief_seen, 나머지는 이 카드를 마지막으로 연 때(site_noti_seen) 이후 */
(function () {
    'use strict';
    var SEEN = 'site_noti_seen', DAYS = 4, MAX = 40, lastChat = '', briefKeys = [];
    var items = null, at = 0, loading = null, pop = null, anchor = null;
    var ls = function (k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } };
    var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
    var ts = function (v) { var t = Date.parse(v || ''); return isNaN(t) ? 0 : t; };
    var clip = function (s, n) { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '…' : s; };
    var KIND = { msg: ['메시지', 'message'], talk: ['대화', 'talk'], letter: ['편지', 'minjung'], insta: ['인스타', 'insta'], brief: ['오늘의 알림', 'minjung'] };

    function build(L, I) {
        var out = [], cut = Date.now() - DAYS * 864e5, me = ls(SEEN, ''), chatSeen = ls('mj_sion_seen', '');
        lastChat = ''; briefKeys = [];
        var bseen = {}; try { JSON.parse(ls('mj_brief_seen', '[]')).forEach(function (k) { bseen[k] = 1; }); } catch (e) {}
        var add = function (k, text, when, unread, extra) { var t = ts(when); if (!t || t < cut || !String(text || '').trim()) return; out.push({ k: k, text: clip(text, 70), t: t, unread: unread, extra: extra || '' }); };
        (L.chat || []).forEach(function (r) {
            if (r.from !== 'ai' || r.kind === 'act') return;
            if ((r.at || '') > lastChat) lastChat = r.at;
            add('msg', r.kind === 'call' ? '📞 ' + (r.status === 'missed' ? '부재중 전화' : '전화') : r.stk ? '(이모티콘)' : r.img ? '(사진)' : r.text, r.at, (r.at || '') > chatSeen);
        });
        ((L.status || {}).talk || []).forEach(function (r) {
            if (r.from !== 'ai' || r.kind === 'act' || r.ooc) return;
            add('talk', r.text, r.at, (r.at || '') > me);
        });
        var lt = L.letters || {};
        Object.keys(lt).forEach(function (d) {
            var x = lt[d] || {}, w = x.at || d + 'T23:00:00+09:00';
            if (x.body) add('letter', x.body, w, w > me, d.slice(5).replace('-', '.'));
            (x.replies || []).forEach(function (r) { if (r.from === 'ai') add('letter', '답글 · ' + r.text, r.at, (r.at || '') > me); });
        });
        (I.posts || []).forEach(function (p) {
            if (p.by === 'sion') add('insta', '새 게시물 · ' + (p.text || '사진'), p.at, (p.at || '') > me);
            if (p.by !== 'minjung') return;
            var la = (p.likeAt || {}).sion; if (la) add('insta', '내 게시물에 좋아요 ♡', la, la > me);
            (p.comments || []).forEach(function (c) { if (c.by === 'sion') add('insta', '댓글 · ' + c.text, c.at, (c.at || '') > me); });
        });
        var br = L.briefs || {};
        Object.keys(br).forEach(function (d) {
            var b = br[d] || {}, lines = (b.sion || []).map(function (x) { return typeof x === 'string' ? x : (x && x.text) || ''; }).filter(Boolean);
            var text = lines.join(' ') || (b.weather ? (b.weather.desc || '') + ' ' + (b.weather.max != null ? b.weather.max + '°' : '') : '') || '오늘의 알림';
            briefKeys.push(d + ':' + ((b.alerts || []).length));
            add('brief', text, b.at || d + 'T08:00:00+09:00', !bseen[d + ':' + ((b.alerts || []).length)], d.slice(5).replace('-', '.'));
        });
        return out.sort(function (a, b) { return b.t - a.t; }).slice(0, MAX);
    }
    function load(force) {
        if (!window.ghdb || !window.ghdb.repo) return Promise.resolve([]);
        if (!force && items && Date.now() - at < 60e3) return Promise.resolve(items);
        if (loading) return loading;
        var repo = window.ghdb.repo();
        loading = Promise.all([repo.readJSON('minjung/letters.json', {}).catch(function () { return {}; }), repo.readJSON('minjung/insta.json', {}).catch(function () { return {}; })])
            .then(function (r) { items = build(r[0] || {}, r[1] || {}); at = Date.now(); return items; })
            .catch(function () { return items || []; })
            .finally(function () { loading = null; dot(); });
        return loading;
    }
    function dot() {
        var n = (items || []).filter(function (x) { return x.unread; }).length;
        document.querySelectorAll('.noti-btn .nb-dot').forEach(function (d) { d.hidden = !n; });
    }
    function ago(t) {
        var m = Math.max(0, Math.round((Date.now() - t) / 60000));
        return m < 1 ? '방금' : m < 60 ? m + '분 전' : m < 1440 ? Math.floor(m / 60) + '시간 전' : Math.floor(m / 1440) + '일 전';
    }
    function html() {
        if (!items) return '<p class="np-empty">불러오는 중…</p>';
        if (!items.length) return '<p class="np-empty">새 알림이 없어요</p>';
        return items.map(function (x, i) {
            var k = KIND[x.k];
            return '<button type="button" class="np-it' + (x.unread ? ' new' : '') + '" data-i="' + i + '"><span class="np-k np-' + x.k + '">' + esc(k[0]) + '</span>' +
                '<span class="np-tx">' + esc(x.text) + '</span><span class="np-t">' + esc(x.extra || ago(x.t)) + '</span></button>';
        }).join('');
    }
    function place() {
        if (!pop || !anchor) return;
        var side = document.getElementById('side'), sr = side ? side.getBoundingClientRect() : { right: 0, left: 0, width: 0 }, br = anchor.getBoundingClientRect();
        var w = Math.min(300, window.innerWidth - 24), room = window.innerWidth - sr.right - 12;
        pop.style.width = w + 'px';
        if (room >= w) { pop.style.left = (sr.right + 10) + 'px'; pop.style.top = Math.max(12, Math.min(br.top - 8, window.innerHeight - pop.offsetHeight - 12)) + 'px'; pop.classList.add('side-r'); }
        else { pop.style.left = Math.max(12, Math.min(br.left, window.innerWidth - w - 12)) + 'px'; pop.style.top = (br.bottom + 8) + 'px'; pop.classList.remove('side-r'); }
    }
    function open(btn) {
        anchor = btn;
        if (!pop) {
            pop = document.createElement('div'); pop.className = 'noti-pop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', '알림');
            document.body.appendChild(pop);
            pop.addEventListener('click', function (e) {
                if (e.target.closest('.np-all')) return readAll();
                var b = e.target.closest('.np-it'); if (!b) return;
                var x = items && items[+b.dataset.i]; if (!x) return;
                close(); if (window.closeSide) window.closeSide();
                if (window.loadPageByHash) window.loadPageByHash(KIND[x.k][1]);
            });
        }
        pop.innerHTML = '<div class="np-hd"><span>알림</span><button type="button" class="np-all">모두 읽기</button></div><div class="np-list">' + html() + '</div>';
        place(); requestAnimationFrame(function () { pop.classList.add('on'); });
        btn.classList.add('on');
        load(true).then(function () {
            if (!pop || !pop.classList.contains('on')) return;
            pop.querySelector('.np-list').innerHTML = html(); place();
            try { localStorage.setItem(SEEN, new Date().toISOString()); } catch (e) {}   // 이번에 본 것: 다음에 열면 읽음으로
        });
    }
    function readAll() {   // 메시지 · 오늘의 알림까지 전부 읽음으로 (김민정 화면과 같은 기억)
        try {
            localStorage.setItem(SEEN, new Date().toISOString());
            if (lastChat && lastChat > (localStorage.getItem('mj_sion_seen') || '')) localStorage.setItem('mj_sion_seen', lastChat);
            var bs = []; try { bs = JSON.parse(localStorage.getItem('mj_brief_seen') || '[]'); } catch (e) {}
            localStorage.setItem('mj_brief_seen', JSON.stringify(Array.from(new Set(bs.concat(briefKeys))).sort().slice(-80)));
        } catch (e) {}
        (items || []).forEach(function (x) { x.unread = false; });
        if (pop) pop.querySelector('.np-list').innerHTML = html();
        dot();
    }
    function close() {
        if (!pop || !pop.classList.contains('on')) return;
        pop.classList.remove('on');
        if (anchor) anchor.classList.remove('on');
        if (items) { var me = ls(SEEN, ''); items.forEach(function (x) { if (x.k !== 'msg' && x.k !== 'brief' && new Date(x.t).toISOString() <= me) x.unread = false; }); dot(); }
    }
    document.addEventListener('pointerdown', function (e) { if (pop && pop.classList.contains('on') && !pop.contains(e.target) && !e.target.closest('.noti-btn')) close(); }, true);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    window.addEventListener('resize', place);
    window.siteNoti = {
        toggle: function (btn) { pop && pop.classList.contains('on') ? close() : open(btn); },
        close: close,
        refresh: function () { load(false).then(dot); }
    };
    window.addEventListener('load', function () { setTimeout(function () { load(false); }, 1500); });
})();
