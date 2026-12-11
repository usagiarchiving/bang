/* site-bgm.js — 사이트 어디서나 듣는 브금 (다이어리 → YouTube 와 같은 목록: 김민정 Library 의 YouTube)
   - 왼쪽 메뉴 아이콘 줄의 ♪ 로 켜기 · 다시 누르면 최소화 ↔ 펼치기
   - 떠 있기(끌어서 옮기기) 또는 메뉴 안(프로필과 카테고리 사이)에 붙이기 — 둘 다 소리는 안 끊김 (유튜브는 화면에 안 보이는 칸에서 따로 재생)
   - 꾹 누르면(PC는 오른쪽 클릭도): 링크 · 모양 · 아이콘 한 줄(떠 있기/메뉴 안 · 제자리 · 끄기) · 아래 노래 목록(누르면 재생 · 꾹 눌러 순서) · 완료 (같이 하기 타이머와 같은 방식)
   - 설정은 이 기기에만 (localStorage site_bgm) */
(function () {
    'use strict';
    if (window.siteBgm) return;
    var KEY = 'site_bgm', LOOKS = [['white', '화이트'], ['gray', '그레이'], ['glass', '글라스'], ['clear', '투명']], FORMS = ['big', 'bar', 'dot'];
    var S = (function () { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } })();
    S = Object.assign({ on: false, mode: 'float', look: 'white' }, S);
    if (FORMS.indexOf(S.form) < 0) S.form = S.min ? 'bar' : 'big';   // 큰 카드 → 줄 → 원 (누를 때마다)
    var lib = [], lists = [], wasOn = false, list = [], cur = 0, player = null, ready = false, playing = false, wantPlay = false, apiP = null, card = null, pick = null, edit = false, draft = null, swallow = false;
    var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
    var ytId = function (u) { var m = /(?:youtu\.be\/|v=|shorts\/|embed\/|live\/)([\w-]{11})/.exec(u || ''); return m ? m[1] : ''; };
    var thumb = function (v) { return v ? 'https://i.ytimg.com/vi/' + v + '/mqdefault.jpg' : ''; };
    // 유튜브 플레이리스트 링크 (영상 없이 list= 만): 한 칸으로 저장 → 재생하면 그 목록 전체를 차례로
    var ytPl = function (u) { if (ytId(u)) return ''; var m = /[?&]list=([\w-]+)/.exec(u || ''); return m ? m[1] : ''; };
    var okUrl = function (u) { return !!(ytId(u) || ytPl(u)); };
    var tOf = function (x) { return x ? (ytId(x.url) ? thumb(ytId(x.url)) : x.thumb || '') : ''; };
    var vTitle = '';   // 플레이리스트 재생 중인 지금 영상 제목
    function save() { try { localStorage.setItem(KEY, JSON.stringify({ on: S.on, mode: S.mode, form: S.form, look: S.look, pl: S.pl, x: S.x, y: S.y, id: S.id })); } catch (e) {} }
    var I = {
        prev: '<svg viewBox="0 0 24 24"><path d="M7 5v14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M19 5.5v13L9 12z" fill="currentColor"/></svg>',
        next: '<svg viewBox="0 0 24 24"><path d="M17 5v14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M5 5.5v13L15 12z" fill="currentColor"/></svg>',
        play: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13L19 12z" fill="currentColor"/></svg>',
        pause: '<svg viewBox="0 0 24 24"><rect x="6.5" y="5" width="3.6" height="14" rx="1.2" fill="currentColor"/><rect x="13.9" y="5" width="3.6" height="14" rx="1.2" fill="currentColor"/></svg>',
        yt: '<svg viewBox="0 0 24 24"><rect x="2.5" y="5.5" width="19" height="13" rx="4" fill="currentColor"/><path d="M10 9v6l5-3z" fill="var(--bgm-bg, #b3b3b3)"/></svg>',
        link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
        plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 6v12M6 12h12"/></svg>',
        chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m7 10 5 5 5-5"/></svg>',
        right: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m10 7 5 5-5 5"/></svg>',
        back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m14 7-5 5 5 5"/></svg>',
        check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 12.5 4 4 8-9"/></svg>',
        up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m7 14 5-5 5 5"/></svg>',
        down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m7 10 5 5 5-5"/></svg>',
        minus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M7 12h10"/></svg>',
        x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M7 7l10 10M17 7 7 17"/></svg>',
        float: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3.5" y="4.5" width="17" height="15" rx="3"/><rect x="11.5" y="11.5" width="6.5" height="5" rx="1.4" fill="currentColor" stroke="none"/></svg>',
        dock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3.5" y="4.5" width="17" height="15" rx="3"/><path d="M9.5 4.5v15"/><path d="M5.8 8.5h1.6M5.8 11.5h1.6" stroke-linecap="round"/></svg>',
        reset: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4.5v3.7h3.7"/></svg>',
        power: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M12 4v7"/><path d="M7.2 7.2a7 7 0 1 0 9.6 0"/></svg>',
        pen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17v3z"/></svg>',
        min: '<svg viewBox="0 0 24 24"><path d="M6 12h12" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>'
    };

    /* ---- 목록: 김민정 Library 의 YouTube 전체(기본 · 다이어리와 연동) + 내가 만든 플레이리스트 (minjung.json bgm.lists = [{id, name, ids}]) ---- */
    var byNew = function (a, b) { var ka = (a.date || '') + (a.time || '') + (a.at || ''), kb = (b.date || '') + (b.time || '') + (b.at || ''); return ka < kb ? 1 : ka > kb ? -1 : 0; };
    function plOf(id) { return lists.find(function (l) { return l.id === id; }); }
    function plName(id) { var l = plOf(id); return l ? l.name || '이름 없음' : '전체'; }
    function songsOf(id) {
        var l = plOf(id); if (!l) return lib;
        return (l.ids || []).map(function (i) { return lib.find(function (x) { return x.id === i; }); }).filter(Boolean);
    }
    function rebuild() {   // 지금 고른 플레이리스트로 재생 목록 다시 (지금 곡은 그대로 이어서)
        if (S.pl && S.pl !== 'all' && !plOf(S.pl)) S.pl = 'all';
        list = songsOf(S.pl || 'all');
        var i = list.findIndex(function (x) { return x.id === S.id; }); cur = i >= 0 ? i : 0;
    }
    function load() {
        if (!window.ghdb || !window.ghdb.repo) return Promise.resolve();
        return window.ghdb.repo().readJSON('minjung/minjung.json', {}).then(function (d) {
            lib = ((d && d.library) || []).filter(function (x) { return x && x.type === 'youtube' && okUrl(x.url); }).sort(byNew);
            lists = (((d && d.bgm) || {}).lists || []).filter(function (l) { return l && l.id; });
            rebuild(); draw(); if (edit) drawSongs(); if (ed) edDraw();
        }).catch(function () {});
    }
    function commitMj(msg, fn) {
        if (!window.ghdb || !window.ghdb.repo) return Promise.reject(new Error('저장소 없음'));
        return window.ghdb.repo().commit(msg, {}, { 'minjung/minjung.json': { fallback: {}, mutate: function (d) { d = d && typeof d === 'object' ? d : {}; fn(d); d.updated_at = stamp(); return d; } } });
    }
    var saveT = 0;
    function saveLists() {   // 플레이리스트 고친 건 잠깐 모았다가 한 번에 저장
        clearTimeout(saveT);
        saveT = setTimeout(function () { var v = JSON.parse(JSON.stringify(lists)); commitMj('브금: 플레이리스트', function (d) { d.bgm = Object.assign({}, d.bgm, { lists: v }); }).catch(function (e) { console.warn('bgm', e); }); }, 700);
    }

    function ytInfo(url) {   // 영상 제목 · 채널 (다이어리와 같은 방법)
        var us = ['https://www.youtube.com/oembed?format=json&url=', 'https://noembed.com/embed?url='];
        return us.reduce(function (p, u) { return p.then(function (r) { return r || fetch(u + encodeURIComponent(url)).then(function (x) { return x.ok ? x.json() : null; }).then(function (j) { return j && j.title ? { title: j.title, author: j.author_name || '', thumb: j.thumbnail_url || '' } : null; }).catch(function () { return null; }); }); }, Promise.resolve(null));
    }
    function stamp() { var d = new Date(), o = -d.getTimezoneOffset(), p = function (n) { return String(n).padStart(2, '0'); }; return new Date(d.getTime() + o * 60000).toISOString().slice(0, 19) + (o >= 0 ? '+' : '-') + p(Math.floor(Math.abs(o) / 60)) + ':' + p(Math.abs(o) % 60); }
    // 유튜브 플레이리스트 안 영상 id 목록: 화면 밖 임시 플레이어에 목록을 걸어 두고 읽음 (API 키 없이 · 최대 200곡)
    function plVideos(listId) {
        return api().then(function () {
            return new Promise(function (res) {
                var host = document.createElement('div'); host.className = 'bgm-yt-tmp'; host.setAttribute('aria-hidden', 'true');
                host.style.cssText = 'position:fixed;left:-9999px;top:0;width:200px;height:200px;opacity:0;pointer-events:none';
                var el = document.createElement('div'); host.appendChild(el); document.body.appendChild(host);
                var done = false, p = null, tries = 0;
                var end = function (ids) { if (done) return; done = true; try { p && p.destroy(); } catch (e) {} host.remove(); res(ids || []); };
                var poll = function () { var ids = []; try { ids = p.getPlaylist() || []; } catch (e) {} if (ids.length || ++tries > 40) end(ids); else setTimeout(poll, 250); };
                p = new window.YT.Player(el, { width: 200, height: 200, host: 'https://www.youtube-nocookie.com',
                    playerVars: { listType: 'playlist', list: listId, autoplay: 0, playsinline: 1, mute: 1 },
                    events: { onReady: function () { try { p.cuePlaylist({ list: listId, listType: 'playlist', index: 0 }); } catch (e) {} poll(); }, onError: function () { poll(); } } });
                setTimeout(function () { end([]); }, 15000);
            });
        });
    }
    // 플레이리스트 링크 → 새 플레이리스트 (이름 = 유튜브 목록 이름) + 노래 하나하나 Library 에 (이미 있는 곡은 그대로 씀)
    function addPlaylist(url, inf, note) {
        note = note || function () {};
        note('플레이리스트 노래 불러오는 중…');
        return plVideos(ytPl(url)).then(function (vids) {
            if (!vids.length) throw new Error('목록을 못 읽었어요 (비공개 · 없는 목록일 수 있어요)');
            note(vids.length + '곡 정보 가져오는 중…');
            var have = {}; lib.forEach(function (x) { var v = ytId(x.url); if (v && !have[v]) have[v] = x; });
            var rows = [], ids = [], i = 0;
            var next = function () {   // 4개씩 차례로 제목 · 채널
                if (i >= vids.length) return Promise.resolve();
                var part = vids.slice(i, i + 4); i += 4;
                return Promise.all(part.map(function (v) {
                    if (have[v]) return Promise.resolve(have[v]);
                    var u = 'https://youtu.be/' + v;
                    return ytInfo(u).then(function (f) {
                        var t = stamp(), r = { id: 'lb' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), type: 'youtube', title: (f && f.title) || 'YouTube', url: u, status: 'done', date: t.slice(0, 10), time: t.slice(11, 16), at: t };
                        if (f && f.author) r.creator = f.author;
                        have[v] = r; rows.push(r); return r;
                    });
                })).then(function (got) { got.forEach(function (r) { if (ids.indexOf(r.id) < 0) ids.push(r.id); }); note(Math.min(i, vids.length) + ' / ' + vids.length + '곡'); return next(); });
            };
            return next().then(function () {
                var l = { id: 'pl' + Date.now().toString(36), name: String((inf && inf.title) || 'YouTube 플레이리스트').slice(0, 30), ids: ids };
                lists.push(l);
                var v = JSON.parse(JSON.stringify(lists));
                return commitMj('브금: 플레이리스트 가져오기', function (d) { d.library = (d.library || []).concat(rows); d.bgm = Object.assign({}, d.bgm, { lists: v }); })
                    .then(function () {
                        lib = rows.slice().reverse().concat(lib);
                        S.pl = l.id; S.id = ids[0]; save(); rebuild(); force = true; playIdx(0, true);
                        if (pick && !pick.hidden) drawPick(); if (ed) { edAt = l.id; edDraw(); }
                        return l;
                    }, function (e) { lists = lists.filter(function (x) { return x !== l; }); throw e; });
            });
        });
    }
    function addLink(url, inf, plId, note) {   // 김민정 Library 에 YouTube 로 저장 (다이어리 → YouTube 와 같은 곳) · 고른 플레이리스트에도 · 바로 재생
        if (ytPl(url)) return addPlaylist(url, inf, note);
        var t = stamp(), row = { id: 'lb' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), type: 'youtube', title: (inf && inf.title) || 'YouTube', url: url, status: 'done', date: t.slice(0, 10), time: t.slice(11, 16), at: t };
        if (inf && inf.author) row.creator = inf.author;
        var l = plOf(plId);
        if (l) { l.ids = (l.ids || []).concat(row.id); }
        var v = JSON.parse(JSON.stringify(lists));
        return commitMj('브금: YouTube 추가', function (d) { d.library = d.library || []; d.library.push(row); if (l) d.bgm = Object.assign({}, d.bgm, { lists: v }); })
            .then(function () { lib.unshift(row); S.id = row.id; rebuild(); force = true; playIdx(cur, true); if (pick && !pick.hidden) drawPick(); if (ed) edDraw(); });
    }

    /* ---- 유튜브: 화면 밖 작은 칸 하나 (자리 옮겨도 그대로라 안 끊김) ---- */
    function api() {
        if (window.YT && window.YT.Player) return Promise.resolve();
        if (apiP) return apiP;
        apiP = new Promise(function (res) {
            var prev = window.onYouTubeIframeAPIReady;
            window.onYouTubeIframeAPIReady = function () { if (prev) try { prev(); } catch (e) {} res(); };
            var sc = document.createElement('script'); sc.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(sc);
        });
        return apiP;
    }
    function ensurePlayer() {
        if (player) return Promise.resolve();
        return api().then(function () {
            if (player) return;
            var host = document.createElement('div'); host.id = 'bgm-yt-host'; host.setAttribute('aria-hidden', 'true');
            var el = document.createElement('div'); host.appendChild(el); document.body.appendChild(host);
            var x = list[cur];
            player = new window.YT.Player(el, {
                width: 200, height: 200, videoId: x ? ytId(x.url) : '', host: 'https://www.youtube-nocookie.com',
                playerVars: Object.assign({ autoplay: 0, playsinline: 1, rel: 0, controls: 0, modestbranding: 1, iv_load_policy: 3 }, x && ytPl(x.url) ? { listType: 'playlist', list: ytPl(x.url) } : {}),
                events: {
                    onReady: function () { ready = true; if (wantPlay) { try { player.playVideo(); } catch (e) {} } },
                    onStateChange: function (e) {
                        playing = e.data === 1; if (e.data === 1) wantPlay = false;
                        var q = pick && pick.querySelector('.sg .eq'); if (q) q.classList.toggle('go', playing);
                        if (e.data === 1 || (e.data === 2 && !document.hidden)) wasOn = e.data === 1;   // 백그라운드에서 멈춘 건 내가 멈춘 게 아님
                        if (e.data === 1 && list[cur] && ytPl(list[cur].url)) { try { var t = (player.getVideoData() || {}).title || ''; if (t !== vTitle) { vTitle = t; if (!edit) draw(); media(); } } catch (er) {} }
                        if (e.data === 0) { if (!plStep(1)) step(1, true); }
                        drawState();
                    }
                }
            });
        });
    }
    function plStep(d) {   // 플레이리스트 칸 안에서 앞뒤 영상 (끝이면 false → 다음 칸)
        var x = list[cur]; if (!x || !ytPl(x.url) || !player || !ready) return false;
        try { var i = player.getPlaylistIndex(), n = (player.getPlaylist() || []).length; if (i + d < 0 || i + d >= n) return false; d > 0 ? player.nextVideo() : player.previousVideo(); return true; } catch (e) { return false; }
    }
    function playIdx(i, go) {
        if (!list.length) return;
        cur = (i % list.length + list.length) % list.length; S.id = list[cur].id; save(); vTitle = '';
        var v = ytId(list[cur].url), pl = ytPl(list[cur].url);
        if (player && ready) { try { if (pl) go ? player.loadPlaylist({ list: pl, listType: 'playlist', index: 0 }) : player.cuePlaylist({ list: pl, listType: 'playlist', index: 0 }); else go ? player.loadVideoById(v) : player.cueVideoById(v); } catch (e) {} }
        else if (go) { wantPlay = true; ensurePlayer(); }
        draw(); if (edit) drawSongs();
    }
    function toggle() {
        if (!list.length) return;
        if (player && ready) { try { playing ? player.pauseVideo() : player.playVideo(); } catch (e) {} return; }
        wantPlay = true; ensurePlayer();
    }
    function step(d, auto) { if (!list.length) return; playIdx(cur + d, auto || playing || wantPlay); }

    /* ---- 화면 ---- */
    function slot() {   // 메뉴 안 자리: 프로필 바로 아래
        var s = document.getElementById('sb-bgm');
        if (!s) {
            var prof = document.querySelector('#side .sb-tools') || document.querySelector('#side .sb-profile'); if (!prof) return null;
            s = document.createElement('div'); s.id = 'sb-bgm'; s.className = 'sb-el sb-bgm'; prof.insertAdjacentElement('afterend', s);
        }
        return s;
    }
    function build() {
        card = document.createElement('div'); card.className = 'bgm';
        card.addEventListener('contextmenu', function (e) { e.preventDefault(); editOn(); });
        var hold = 0;
        card.addEventListener('pointerdown', function (e) {
            if (edit) {
                if (S.mode !== 'float' || e.target.closest('button')) return;
                var r = card.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
                var mv = function (ev) { draft = Object.assign(ui(), { x: (ev.clientX - dx) / innerWidth, y: (ev.clientY - dy) / innerHeight }); place(); };
                var up = function () { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
                addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up); e.preventDefault(); return;
            }
            var x0 = e.clientX, y0 = e.clientY; clearTimeout(hold); hold = setTimeout(editOn, 480);
            var mv2 = function (ev) { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8) cancel(); };
            var cancel = function () { clearTimeout(hold); removeEventListener('pointermove', mv2); removeEventListener('pointerup', cancel); removeEventListener('pointercancel', cancel); };
            addEventListener('pointermove', mv2); addEventListener('pointerup', cancel); addEventListener('pointercancel', cancel);
        });
        card.addEventListener('click', function (e) {
            if (swallow) { swallow = false; return; }
            if (edit) { editOff(); return; }   // 설정 열려 있을 때 브금 창을 누르면 닫힘
            var b = e.target.closest('[data-b]'); if (!b) { cycle(); return; }
            var k = b.dataset.b;
            if (k === 'pp') toggle();
            else if (k === 'prev') { if (!plStep(-1)) step(-1); }
            else if (k === 'next') { if (!plStep(1)) step(1); }
            else if (k === 'yt') { var x = list[cur]; if (x) window.open(x.url, '_blank', 'noopener'); }
            else if (k === 'i') playIdx(+b.dataset.i, true);
        });
        pick = document.createElement('div'); pick.className = 'bgm-pick'; pick.hidden = true; pick.setAttribute('role', 'dialog'); pick.setAttribute('aria-label', '브금 설정');
        pick.innerHTML = '<div class="ph"><button type="button" class="plb" data-p="pl" aria-haspopup="listbox"><span></span>' + I.chev + '</button><span class="phr"><button type="button" class="edb" data-p="pled" aria-label="플레이리스트 편집" title="플레이리스트 편집">' + I.pen + '</button><button type="button" class="done" data-p="done">완료</button></span></div>' +
            '<div class="pld"><div class="in" role="listbox"></div></div>' +
            '<form class="lk"><span class="li" aria-hidden="true">' + I.link + '</span><input type="url" inputmode="url" enterkeyhint="done" aria-label="유튜브 링크" autocomplete="off"><button type="button" class="pst" tabindex="-1">붙여넣기</button><button type="submit" class="add" aria-label="추가" disabled>' + I.plus + '</button>' +
            '<div class="lkp"><div class="in"><span class="th"></span><span class="mt"><b></b><small></small></span></div></div></form>' +
            '<div class="sw">' + LOOKS.map(function (l) { return '<button type="button" data-p="look" data-v="' + l[0] + '" aria-label="' + l[1] + '" title="' + l[1] + '"><i></i></button>'; }).join('') + '</div>' +
            '<div class="ir"><div class="seg"><button type="button" data-p="float" aria-label="떠 있기" title="떠 있기">' + I.float + '</button><button type="button" data-p="dock" aria-label="메뉴 안" title="메뉴 안">' + I.dock + '</button></div>' +
            '<button type="button" class="ic" data-p="reset" aria-label="제자리로" title="제자리로">' + I.reset + '</button><button type="button" class="ic warn" data-p="close" aria-label="브금 끄기" title="브금 끄기">' + I.power + '</button></div>' +
            '<div class="sg" role="list" aria-label="노래 목록"></div>';
        pick.addEventListener('click', function (e) {
            var sr = e.target.closest('.sg [data-i]');
            if (sr) { if (!dragJust) playIdx(+sr.dataset.i, true); return; }   // 노래 누르면 그 노래 재생
            var b = e.target.closest('button[data-p]'); if (!b) return;
            var a = b.dataset.p;
            if (a === 'look') { draft = Object.assign(ui(), { look: b.dataset.v }); place(); }
            else if (a === 'float' || a === 'dock') { draft = Object.assign(ui(), { mode: a }); place(); }
            else if (a === 'reset') { var u = ui(); delete u.x; delete u.y; draft = u; place(); }
            else if (a === 'close') { editOff(); close(); return; }
            else if (a === 'done') { editOff(); return; }
            else if (a === 'pl') { pick.classList.toggle('plo'); return; }
            else if (a === 'plset') { S.pl = b.dataset.v; save(); rebuild(); pick.classList.remove('plo'); draw(); if (playing || wantPlay) playIdx(cur, true); }
            else if (a === 'pled') { pick.classList.remove('plo'); edOpen(b); return; }
            drawPick();
        });
        pick.addEventListener('pointerdown', function (e) {   // 내 플레이리스트 노래: 꾹 눌러 자리 바꾸기
            var it = e.target.closest('.sg [data-drag]'); if (!it) return;
            holdDrag(e, it, function (from, to) { var l = plOf(S.pl); if (!l) return; var ids = l.ids || []; ids.splice(to, 0, ids.splice(from, 1)[0]); saveLists(); rebuild(); draw(); drawSongs(); });
        });
        pick.addEventListener('contextmenu', function (e) { if (e.target.closest('.sg [data-i]')) e.preventDefault(); });
        pick.addEventListener('touchmove', function (e) { if (dragNow) e.preventDefault(); }, { passive: false });
        // 링크 추가: 붙여넣으면 아래로 자라며 영상 미리보기 → 추가 (다이어리 → YouTube 목록에 같이 들어감)
        var lk = pick.querySelector('.lk'), inp = lk.querySelector('input'), addB = lk.querySelector('.add'), info = null, seq = 0;
        // 칸을 누르면 (비어 있을 때) '붙여넣기' 버튼 → 누르면 클립보드 글을 바로 넣음
        var pst = lk.querySelector('.pst'), auto = false;   // 붙여넣은 링크가 맞으면 바로 저장
        inp.addEventListener('paste', function () { auto = true; });
        var pstShow = function () { lk.classList.toggle('pst-on', document.activeElement === inp && !inp.value && !!(navigator.clipboard && navigator.clipboard.readText)); };
        inp.addEventListener('focus', pstShow); inp.addEventListener('blur', function () { setTimeout(pstShow, 120); });
        pst.addEventListener('pointerdown', function (e) { e.preventDefault(); });   // 칸에서 포커스 안 빠지게
        pst.addEventListener('click', function () {
            navigator.clipboard.readText().then(function (t) {
                t = String(t || '').trim(); if (!t) return;
                auto = true; inp.value = t; inp.dispatchEvent(new Event('input', { bubbles: true })); pstShow();
            }, function () { lk.classList.remove('pst-on'); });
        });
        inp.addEventListener('input', function () {
            var v = okUrl(inp.value.trim()), my = ++seq; info = null; pstShow();
            addB.disabled = !v; lk.classList.toggle('has', !!v); lk.classList.remove('done');
            if (!v) { auto = false; return; }
            lk.querySelector('.th').innerHTML = ytId(inp.value.trim()) ? '<img src="' + thumb(ytId(inp.value.trim())) + '" alt="">' : '';
            lk.querySelector('.mt b').textContent = '영상 정보 가져오는 중…'; lk.querySelector('.mt small').textContent = '';
            ytInfo(inp.value.trim()).then(function (r) {
                if (my !== seq) return; info = r || { title: 'YouTube', author: '' };
                lk.querySelector('.mt b').textContent = info.title; lk.querySelector('.mt small').textContent = (ytPl(inp.value.trim()) ? '플레이리스트 · ' : '') + (info.author || '');
                if (info.thumb && !ytId(inp.value.trim())) lk.querySelector('.th').innerHTML = '<img src="' + esc(info.thumb) + '" alt="">';
                if (auto) { auto = false; if (lk.requestSubmit) lk.requestSubmit(); else lk.dispatchEvent(new Event('submit', { cancelable: true })); }
            });
        });
        lk.addEventListener('submit', function (e) {
            e.preventDefault(); var url = inp.value.trim(); if (!okUrl(url) || addB.disabled) return;
            addB.disabled = true; lk.querySelector('.mt small').textContent = '저장 중…';
            addLink(url, info, S.pl, function (m) { lk.querySelector('.mt small').textContent = m; }).then(function (r) {
                lk.classList.add('done'); lk.querySelector('.mt small').textContent = r && r.ids ? '새 플레이리스트 · ' + r.ids.length + '곡 · 지금 재생' : '추가했어요 · 지금 재생';
                if (!edit) editOn(); inp.blur();   // 추가해도 설정창은 그대로 열려 있게
                setTimeout(function () { inp.value = ''; lk.classList.remove('has', 'done'); }, 1400);
            }, function (er) { addB.disabled = false; lk.querySelector('.mt small').textContent = '저장 못 했어요 · ' + ((er && er.message) || er); });
        });
        document.body.appendChild(pick);
        document.addEventListener('pointerdown', function (e) { if (edit && !e.target.closest('.bgm, .bgm-pick, .bgm-ed')) editOff(); }, true);
        addEventListener('resize', place);
    }
    var ui = function () { return Object.assign({ mode: S.mode, look: S.look, x: S.x, y: S.y }, draft || {}); };
    function editOn() {
        if (edit) return; edit = true; swallow = true; draft = ui(); card.classList.add('edit');
        clearTimeout(pick._t); pick.classList.remove('out'); pick.hidden = false; drawPick(); place();
        pick.classList.remove('in'); void pick.offsetWidth; pick.classList.add('in');   // 브금 창 자리에서 펼쳐짐
        try { navigator.vibrate && navigator.vibrate(12); } catch (e) {}
    }
    function editOff() {
        if (!edit) return; edit = false; card.classList.remove('edit');
        pick.classList.remove('in', 'plo'); pick.classList.add('out'); edClose(); clearTimeout(pick._t); pick._t = setTimeout(function () { pick.hidden = true; pick.classList.remove('out'); }, 200);   // 다시 접혀 들어감
        if (document.activeElement && pick.contains(document.activeElement)) document.activeElement.blur();
        var u = draft; draft = null; if (u) { S.mode = u.mode; S.look = u.look; S.x = u.x; S.y = u.y; save(); }
        draw(); setTimeout(function () { swallow = false; }, 0);
    }
    function drawPick() {
        var u = ui();
        pick.querySelectorAll('[data-p="look"]').forEach(function (b) { b.classList.toggle('on', b.dataset.v === u.look); });
        pick.querySelectorAll('[data-p="float"],[data-p="dock"]').forEach(function (b) { b.classList.toggle('on', b.dataset.p === u.mode); });
        pick.querySelector('[data-p="reset"]').hidden = u.mode !== 'float';
        pick.querySelector('.plb span').textContent = plName(S.pl || 'all');
        pick.querySelector('.pld .in').innerHTML = [{ id: 'all', name: '전체' }].concat(lists).map(function (l) {
            var on = (S.pl || 'all') === l.id;
            return '<button type="button" role="option" aria-selected="' + on + '" class="' + (on ? 'on' : '') + '" data-p="plset" data-v="' + esc(l.id) + '"><span>' + esc(l.name || '이름 없음') + '</span><small>' + songsOf(l.id).length + '</small>' + (on ? I.check : '') + '</button>';
        }).join('');
        drawSongs(true);
        placePick();
    }
    function drawSongs(scroll) {   // 설정창 아래: 지금 플레이리스트 노래 (누르면 재생 · 내 목록은 꾹 눌러 순서 바꾸기)
        if (!pick) return; var box = pick.querySelector('.sg'); if (!box) return;
        var mine = !!plOf(S.pl);
        box.innerHTML = list.length ? list.map(function (x, i) {
            return '<div class="sr' + (i === cur ? ' on' : '') + '" role="listitem" data-i="' + i + '"' + (mine ? ' data-drag' : '') + '><span class="th"><img src="' + esc(tOf(x)) + '" alt="" loading="lazy"></span><span class="mt"><b>' + esc(x.title || 'YouTube') + '</b><small>' + esc(x.creator || '') + '</small></span>' + (i === cur ? '<i class="eq' + (playing ? ' go' : '') + '"><em></em><em></em><em></em></i>' : '') + '</div>';
        }).join('') : '<p class="emp">아직 노래가 없어요 · 위에 유튜브 링크를 붙여넣어요</p>';
        if (scroll) { var on = box.querySelector('.on'); if (on) box.scrollTop = on.offsetTop - box.clientHeight / 2 + on.offsetHeight / 2; }
    }
    function place() {
        if (!card) return;
        var u = ui();
        card.dataset.look = u.look;
        var host = u.mode === 'dock' ? slot() : document.body;
        if (!host) host = document.body;
        card.classList.toggle('dock', host !== document.body);
        if (card.parentNode !== host) host.appendChild(card);
        var s = document.getElementById('sb-bgm'); if (s) s.hidden = !(S.on && host === s);
        if (host === document.body && u.x != null) {
            card.classList.add('moved');
            var w = card.offsetWidth, h = card.offsetHeight;
            card.style.left = Math.max(6, Math.min(innerWidth - w - 6, u.x * innerWidth)) + 'px';
            card.style.top = Math.max(6, Math.min(innerHeight - h - 6, u.y * innerHeight)) + 'px';
        } else { card.classList.remove('moved'); card.style.left = card.style.top = ''; }
        placePick();
    }
    function placePick() {
        if (!pick || pick.hidden || !card) return;
        var r = card.getBoundingClientRect(), pw = pick.offsetWidth, ph = pick.offsetHeight;
        var L = Math.max(8, Math.min(innerWidth - pw - 8, r.left + r.width / 2 - pw / 2)), up = r.top - ph - 10 > 8 || r.top > innerHeight / 2, ox = r.left + r.width / 2 - L;
        pick.style.left = L + 'px';
        if (up) {   // 브금 창 위: 아래쪽을 붙여 둬서 목록이 펼쳐지면 위로 자람
            pick.style.top = 'auto'; pick.style.bottom = (innerHeight - r.top + 10) + 'px'; pick.style.maxHeight = Math.min(r.top - 18, 540) + 'px';
            pick.style.transformOrigin = ox + 'px calc(100% + ' + (10 + r.height / 2) + 'px)';
        } else {
            pick.style.bottom = 'auto'; pick.style.top = (r.bottom + 10) + 'px'; pick.style.maxHeight = Math.min(innerHeight - r.bottom - 18, 540) + 'px';
            pick.style.transformOrigin = ox + 'px ' + (-10 - r.height / 2) + 'px';
        }   // 브금 창 한가운데에서 펼쳐지고 접힘
    }
    function setForm(f) {   // 모양 바꿀 때 살짝 줄었다 펴지게 (자리는 오른쪽 아래 기준 그대로)
        if (!card || f === S.form) return;
        S.form = f; save(); draw();
        card.classList.remove('morph'); void card.offsetWidth; card.classList.add('morph');
    }
    function cycle() { setForm(FORMS[(FORMS.indexOf(S.form) + 1) % FORMS.length]); }
    function ctl(big) {
        return '<div class="ctl"><button type="button" class="sk" data-b="prev" aria-label="이전">' + I.prev + '</button><button type="button" class="pp" data-b="pp" aria-label="' + (playing ? '멈춤' : '재생') + '">' + (playing ? I.pause : I.play) + '</button><button type="button" class="sk" data-b="next" aria-label="다음">' + I.next + '</button></div>';
    }
    var force = false;   // 설정 열려 있어도 창을 새로 그림 (노래를 넣었을 때)
    function draw() {
        if (!S.on) { if (card) card.hidden = true; var s0 = document.getElementById('sb-bgm'); if (s0) s0.hidden = true; markBtn(); return; }
        if (!card) build();
        if (edit && !card.hidden && !force) { card.classList.toggle('playing', playing); markBtn(); media(); return; }
        force = false;   // 설정 열려 있는 동안엔 창 모양 그대로 (설정창이 안 흔들리게) · 닫을 때 다시 그림
        card.hidden = false;
        var x = list[cur], f = S.form, isPl = x && ytPl(x.url), vid = isPl && player && ready ? (function () { try { return (player.getVideoData() || {}).video_id; } catch (e) { return ''; } })() : '';
        var tt = esc(x ? (isPl && vTitle) || x.title || 'YouTube' : '목록이 비었어요'), ar = esc(x ? (isPl && vTitle ? x.title : x.creator) || 'YouTube' : '다이어리 → YouTube 에서 추가');
        var src = vid ? thumb(vid) : tOf(x);
        var art = '<span class="art">' + (src ? '<img src="' + esc(src) + '" alt="">' : '') + '</span>';
        FORMS.forEach(function (k) { card.classList.toggle('f-' + k, k === f); });
        if (f === 'dot') card.innerHTML = art + '<i class="eq" aria-hidden="true"><b></b><b></b><b></b></i>';
        else if (f === 'bar') card.innerHTML = '<div class="info"><b class="tt">' + tt + '</b><span class="ar">' + ar + '</span></div>' + ctl();
        else {
            card.innerHTML = '<div class="top">' + art + '<div class="info"><b class="tt">' + tt + '</b><span class="ar">' + ar + '</span>' + ctl() + '</div>' +
                '<button type="button" class="yt" data-b="yt" aria-label="유튜브에서 열기">' + I.yt + '</button></div>' +
                (list.length > 1 ? '<div class="strip">' + list.slice(0, 30).map(function (y, i) { return '<button type="button" data-b="i" data-i="' + i + '" class="' + (i === cur ? 'on' : '') + '" title="' + esc(y.title || '') + '"><img src="' + esc(tOf(y)) + '" alt="" loading="lazy"></button>'; }).join('') + '</div>' : '');
            var st = card.querySelector('.strip'), on = st && st.querySelector('.on');   // 지금 곡 썸네일이 보이게 (페이지는 안 움직임)
            if (on) st.scrollLeft = on.offsetLeft - st.clientWidth / 2 + on.offsetWidth / 2;
        }
        card.setAttribute('aria-label', '브금: ' + (x ? x.title || '' : ''));
        card.classList.toggle('playing', playing);
        place(); markBtn(); media();
    }
    function media() {   // 잠금화면 · 제어 센터에 곡 이름 (되는 기기에서만)
        var ms = navigator.mediaSession, x = list[cur]; if (!ms || !x || !window.MediaMetadata) return;
        try {
            ms.metadata = new MediaMetadata({ title: x.title || 'YouTube', artist: x.creator || '', artwork: [{ src: tOf(x), sizes: '320x180', type: 'image/jpeg' }] });
            ms.setActionHandler('play', function () { if (!playing) toggle(); });
            ms.setActionHandler('pause', function () { if (playing) toggle(); });
            ms.setActionHandler('previoustrack', function () { step(-1); });
            ms.setActionHandler('nexttrack', function () { step(1); });
        } catch (e) {}
    }
    function drawState() { if (!card) return; card.classList.toggle('playing', playing); try { navigator.mediaSession && (navigator.mediaSession.playbackState = playing ? 'playing' : 'paused'); } catch (e) {} card.querySelectorAll('[data-b="pp"]').forEach(function (b) { b.innerHTML = playing ? I.pause : I.play; }); markBtn(); }
    function markBtn() { document.querySelectorAll('.bgm-btn').forEach(function (b) { b.classList.toggle('on', !!S.on); b.classList.toggle('playing', playing); }); }
    function open() { S.on = true; S.form = 'big'; save(); if (!list.length) load(); draw(); ensurePlayer(); }
    function close() { S.on = false; save(); if (player && ready) { try { player.pauseVideo(); } catch (e) {} } draw(); }

    /* ---- 플레이리스트 편집 카드: 목록 만들기 · 이름 · 지우기 / 목록 안 노래 순서 · 빼기 · 라이브러리에서 넣기 ---- */
    var ed = null, edAt = 'lists', dragNow = false, dragJust = false;
    // 꾹 누르면(0.38초) 들려서 위아래로 끌어 자리 바꾸기 → done(from, to) (같은 줄의 [data-drag] 끼리)
    function holdDrag(e, it, done) {
        var y0 = e.clientY, x0 = e.clientX, lift = null;
        var hold = setTimeout(function () {
            var box = it.parentNode, rows = Array.prototype.slice.call(box.children).filter(function (r) { return r.hasAttribute('data-drag'); });
            var from = rows.indexOf(it), hgt = it.offsetHeight + 2, to = from;
            lift = true; it.classList.add('lift'); box.classList.add('dragging'); try { navigator.vibrate && navigator.vibrate(10); } catch (er) {}
            // 끄는 줄이 목록 위 · 아래 끝에 닿으면 목록이 같이 스르르 흘러감 (끝에 가까울수록 빠르게)
            var sc = box; while (sc && sc !== document.body && !(sc.scrollHeight > sc.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement;
            if (!sc || sc === document.body) sc = null;
            var st0 = sc ? sc.scrollTop : 0, cy = y0, raf = 0, v = 0;
            var place = function () {
                var dy = cy - y0 + (sc ? sc.scrollTop - st0 : 0); it.style.transform = 'translateY(' + dy + 'px) scale(1.02)';
                to = Math.max(0, Math.min(rows.length - 1, from + Math.round(dy / hgt)));
                rows.forEach(function (r, i) { if (r === it) return; var sh = (from < to && i > from && i <= to) ? -hgt : (from > to && i < from && i >= to) ? hgt : 0; r.style.transform = sh ? 'translateY(' + sh + 'px)' : ''; });
            };
            var tick = function () {
                raf = 0; if (!sc) return;
                var R = sc.getBoundingClientRect(), E = Math.min(64, R.height / 4), want = 0;
                if (cy > R.bottom - E) want = Math.min(1, (cy - (R.bottom - E)) / E);
                else if (cy < R.top + E) want = -Math.min(1, ((R.top + E) - cy) / E);
                want = want * Math.abs(want) * 14;                   // 최대 초당 ~840px · 살짝 들어가면 천천히
                v += (want - v) * .18;                               // 속도도 부드럽게 붙었다 풀림
                if (Math.abs(v) < .1 && !want) { v = 0; return; }
                var b0 = sc.scrollTop; sc.scrollTop = b0 + v;
                if (sc.scrollTop !== b0) place();
                raf = requestAnimationFrame(tick);
            };
            var move = function (ev) {
                cy = ev.clientY; place();
                if (!raf) raf = requestAnimationFrame(tick);
                ev.preventDefault();
            };
            var end = function () {
                cancelAnimationFrame(raf); raf = 0;
                removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
                dragNow = false; dragJust = true; setTimeout(function () { dragJust = false; }, 60);   // 끝난 뒤 눌림(재생)으로 안 잡히게
                box.classList.remove('dragging'); it.classList.remove('lift'); rows.forEach(function (r) { r.style.transform = ''; });
                if (to !== from) done(from, to);
            };
            dragNow = true; addEventListener('pointermove', move, { passive: false }); addEventListener('pointerup', end); addEventListener('pointercancel', end);
        }, 380);
        var cancel = function (ev) {
            if (lift) return;
            if (ev.type === 'pointermove' && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 8) return;
            clearTimeout(hold); removeEventListener('pointermove', cancel); removeEventListener('pointerup', cancel); removeEventListener('pointercancel', cancel);
        };
        addEventListener('pointermove', cancel); addEventListener('pointerup', cancel); addEventListener('pointercancel', cancel);
    }
    function edOpen(from) {
        if (ed) return;
        ed = document.createElement('div'); ed.className = 'bgm-ed'; ed.setAttribute('role', 'dialog'); ed.setAttribute('aria-label', '플레이리스트 편집');
        ed.innerHTML = '<div class="eb"></div><div class="ec"></div>';
        document.body.appendChild(ed); edAt = 'lists'; edSnap = JSON.parse(JSON.stringify(lists)); edChanged = false; edDraw();
        var c = ed.querySelector('.ec'), r = from && from.getBoundingClientRect(), cr = c.getBoundingClientRect();
        if (r) c.style.transformOrigin = (r.left + r.width / 2 - cr.left) + 'px ' + (r.top + r.height / 2 - cr.top) + 'px';   // + 자리에서 펼쳐짐
        requestAnimationFrame(function () { ed && ed.classList.add('on'); });
        ed.addEventListener('click', edClick);
        // 내 플레이리스트 노래: 꾹 누르면 들려서 위아래로 끌어 자리 바꾸기
        ed.addEventListener('pointerdown', function (e) {
            var it = e.target.closest('.es[data-drag]'); if (!it || e.target.closest('button')) return;
            holdDrag(e, it, function (from, to) { var l = plOf(edAt); if (l) { var ids = l.ids || []; ids.splice(to, 0, ids.splice(from, 1)[0]); edDirty(); rebuild(); draw(); drawSongs(); } edDraw(); });
        });
        ed.addEventListener('contextmenu', function (e) { if (e.target.closest('.es[data-drag]')) e.preventDefault(); });
        ed.addEventListener('touchmove', function (e) { if (dragNow) e.preventDefault(); }, { passive: false });   // 끄는 동안 화면이 같이 안 밀리게
        ed.addEventListener('submit', edSubmit);
        ed.addEventListener('paste', function (e) {   // 링크를 붙여넣으면 바로 넣기
            var inp = e.target.closest && e.target.closest('.enew input'); if (!inp) return;
            setTimeout(function () { if (okUrl(inp.value.trim())) { var f = inp.form; if (f.requestSubmit) f.requestSubmit(); else edSubmit({ preventDefault: function () {}, target: f }); } }, 0);
        });
        ed.addEventListener('input', function (e) { if (e.target.matches('.ename')) edDirty(); });
        ed.addEventListener('change', function (e) {
            if (e.target.matches('.ename')) { var l = plOf(edAt); if (l) { l.name = e.target.value.trim() || l.name; edDirty(); drawPick(); } }
        });
    }
    // 플레이리스트 편집은 '저장'을 눌러야 저장 (닫으면 그 전으로)
    var edSnap = null, edChanged = false;
    function edDirty() { edChanged = true; var b = ed && ed.querySelector('[data-e="save"]'); if (b) b.disabled = false; }
    function edSave() {
        if (!edChanged) return; clearTimeout(saveT); edChanged = false;
        var v = JSON.parse(JSON.stringify(lists)); edSnap = JSON.parse(JSON.stringify(lists));
        var b = ed && ed.querySelector('[data-e="save"]'); if (b) { b.disabled = true; b.textContent = '저장 중…'; }
        commitMj('브금: 플레이리스트', function (d) { d.bgm = Object.assign({}, d.bgm, { lists: v }); })
            .then(function () { if (b) b.textContent = '저장했어요'; setTimeout(function () { if (b && !edChanged) b.textContent = '저장'; }, 1400); },
                  function (er) { edChanged = true; if (b) { b.disabled = false; b.textContent = '저장'; } alert('저장하지 못했어요.\n' + ((er && er.message) || er)); });
    }
    function edClose() {
        if (!ed) return;
        if (edChanged) {
            if (!confirm('플레이리스트에 저장 안 한 게 있어요.\n저장하지 않고 닫을까요?')) return;
            lists = edSnap || lists; edChanged = false; rebuild(); draw(); drawPick();
        }
        var el = ed; ed = null;
        el.classList.remove('on'); el.classList.add('out'); setTimeout(function () { el.remove(); }, 200);
    }
    function row(x, i, n, mine) {
        return '<div class="es" data-id="' + esc(x.id) + '"' + (mine ? ' data-drag' : '') + '><span class="th"><img src="' + esc(tOf(x)) + '" alt="" loading="lazy"></span><span class="mt"><b>' + esc(x.title || 'YouTube') + '</b><small>' + (ytPl(x.url) ? '플레이리스트 · ' : '') + esc(x.creator || '') + '</small></span>' +
            (mine ? '<button type="button" class="ib" data-e="up" aria-label="위로"' + (i ? '' : ' disabled') + '>' + I.up + '</button><button type="button" class="ib" data-e="down" aria-label="아래로"' + (i < n - 1 ? '' : ' disabled') + '>' + I.down + '</button>' : '') +
            '<button type="button" class="ib rm" data-e="rm" aria-label="' + (mine ? '목록에서 빼기' : '지우기') + '">' + I.minus + '</button></div>';
    }
    function edDraw() {
        if (!ed) return;
        var c = ed.querySelector('.ec'), h;
        if (edAt === 'lists') {
            h = '<div class="eh"><b>플레이리스트</b>' + '<button type="button" class="esave" data-e="save"' + (edChanged ? '' : ' disabled') + '>저장</button>' + '<button type="button" class="ib" data-e="x" aria-label="닫기">' + I.x + '</button></div><div class="el">' +
                [{ id: 'all', name: '전체' }].concat(lists).map(function (l) {
                    return '<div class="er"><button type="button" class="go" data-e="open" data-id="' + esc(l.id) + '"><span>' + esc(l.name || '이름 없음') + '</span><small>' + songsOf(l.id).length + '곡' + (l.id === 'all' ? ' · 다이어리 연동' : '') + '</small>' + I.right + '</button>' +
                        (l.id === 'all' ? '' : '<button type="button" class="ib rm" data-e="del" data-id="' + esc(l.id) + '" aria-label="플레이리스트 지우기">' + I.minus + '</button>') + '</div>';
                }).join('') + '</div><form class="enew" data-f="new"><input name="n" placeholder="새 플레이리스트 · 유튜브 링크" aria-label="새 플레이리스트 이름 또는 유튜브 링크" autocomplete="off"><button type="submit" class="ib" aria-label="새 플레이리스트">' + I.plus + '</button></form>';
        } else {
            var mine = edAt !== 'all', l = plOf(edAt), songs = songsOf(edAt);
            h = '<div class="eh"><button type="button" class="ib" data-e="back" aria-label="뒤로">' + I.back + '</button>' +
                (mine ? '<input class="ename" value="' + esc(l.name || '') + '" maxlength="30" aria-label="플레이리스트 이름">' : '<b>전체</b>') +
                '<button type="button" class="esave" data-e="save"' + (edChanged ? '' : ' disabled') + '>저장</button>' + '<button type="button" class="ib" data-e="x" aria-label="닫기">' + I.x + '</button></div>' +
                '<form class="enew" data-f="new"><input name="n" placeholder="유튜브 링크 붙여넣기" aria-label="유튜브 링크" inputmode="url" autocomplete="off"><button type="submit" class="ib" aria-label="넣기">' + I.plus + '</button></form>' +
                '<div class="el">' + (songs.length ? songs.map(function (x, i) { return row(x, i, songs.length, mine); }).join('') : '<p class="emp">아직 노래가 없어요</p>') + '</div>';
            if (mine) {
                var rest = lib.filter(function (x) { return (l.ids || []).indexOf(x.id) < 0; });
                if (rest.length) h += '<div class="esub">넣을 수 있는 노래</div><div class="el more">' + rest.map(function (x) {
                    return '<div class="es" data-id="' + esc(x.id) + '"><span class="th"><img src="' + esc(tOf(x)) + '" alt="" loading="lazy"></span><span class="mt"><b>' + esc(x.title || 'YouTube') + '</b><small>' + esc(x.creator || '') + '</small></span><button type="button" class="ib" data-e="put" aria-label="넣기">' + I.plus + '</button></div>';
                }).join('') + '</div>';
            }
        }
        c.innerHTML = h;
    }
    function edClick(e) {
        if (e.target.classList.contains('eb')) return edClose();
        var b = e.target.closest('[data-e]'); if (!b) return;
        var k = b.dataset.e, l = plOf(edAt), it = b.closest('.es'), id = it && it.dataset.id;
        if (k === 'x') return edClose();
        if (k === 'save') return edSave();
        if (k === 'back') { edAt = 'lists'; return edDraw(); }
        if (k === 'open') { edAt = b.dataset.id; return edDraw(); }
        if (k === 'del') {
            var d = plOf(b.dataset.id); if (!d || !confirm('‘' + (d.name || '이름 없음') + '’ 플레이리스트를 지울까요? (노래는 그대로)')) return;
            lists = lists.filter(function (x) { return x !== d; }); edDirty(); rebuild(); draw(); drawPick(); return edDraw();
        }
        if (k === 'rm' && !l) {   // 전체에서 지우기 = 다이어리 YouTube 에서도 지워짐
            var x = lib.find(function (y) { return y.id === id; }); if (!x || !confirm('‘' + (x.title || 'YouTube') + '’ 을(를) 지울까요?\n다이어리 YouTube 에서도 지워져요.')) return;
            lib = lib.filter(function (y) { return y !== x; }); lists.forEach(function (q) { q.ids = (q.ids || []).filter(function (i) { return i !== id; }); });
            commitMj('브금: YouTube 지우기', function (d) { d.library = (d.library || []).filter(function (y) { return y.id !== id; }); if (d.bgm && d.bgm.lists) d.bgm.lists.forEach(function (q) { q.ids = (q.ids || []).filter(function (i) { return i !== id; }); }); }).catch(function (er) { alert('지우지 못했어요.\n' + (er.message || er)); });
            rebuild(); draw(); drawPick(); return edDraw();
        }
        if (!l) return;
        var ids = l.ids = l.ids || [], p = ids.indexOf(id);
        if (k === 'rm' && p >= 0) ids.splice(p, 1);
        else if (k === 'put' && p < 0) ids.push(id);
        else if ((k === 'up' && p > 0) || (k === 'down' && p >= 0 && p < ids.length - 1)) { var q = k === 'up' ? p - 1 : p + 1, t = ids[p]; ids[p] = ids[q]; ids[q] = t; }
        else return;
        edDirty(); rebuild(); draw(); drawPick(); edDraw();
    }
    function edSubmit(e) {
        e.preventDefault();
        if (e.target.dataset.f !== 'new') return;
        var n = (e.target.n.value || '').trim(); if (!n) return;
        if (okUrl(n)) { var f = e.target; f.n.value = ''; ytInfo(n).then(function (inf) { return addLink(n, inf, edAt !== 'lists' ? edAt : S.pl); }).catch(function (er) { alert('저장하지 못했어요.\n' + ((er && er.message) || er)); }); return; }
        if (edAt !== 'lists') return;   // 목록 안 칸은 링크만
        var l = { id: 'pl' + Date.now().toString(36), name: n.slice(0, 30), ids: [] };
        lists.push(l); edDirty(); drawPick(); edAt = l.id; edDraw();
    }

    window.siteBgm = {
        button: function () { if (!S.on) open(); else setForm(S.form === 'big' ? 'dot' : 'big'); },
        redraw: function () { if (S.on) draw(); else markBtn(); },
        isOn: function () { return !!S.on; }
    };
    // 웹앱을 뒤로 보냈다 돌아오면 이어서 (아이폰은 유튜브를 백그라운드에서 멈춤)
    document.addEventListener('visibilitychange', function () {
        if (!document.hidden && S.on && wasOn && player && ready && !playing) { try { player.playVideo(); } catch (e) {} }
    });
    window.addEventListener('load', function () { if (S.on) { load(); draw(); } });
})();
