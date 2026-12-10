/* site-bgm.js — 사이트 어디서나 듣는 브금 (다이어리 → YouTube 와 같은 목록: 김민정 Library 의 YouTube)
   - 왼쪽 메뉴 아이콘 줄의 ♪ 로 켜기 · 다시 누르면 최소화 ↔ 펼치기
   - 떠 있기(끌어서 옮기기) 또는 메뉴 안(프로필과 카테고리 사이)에 붙이기 — 둘 다 소리는 안 끊김 (유튜브는 화면에 안 보이는 칸에서 따로 재생)
   - 꾹 누르면(PC는 오른쪽 클릭도): 모양 · 자리(떠 있기/메뉴 안) · 최소화 · 닫기 · 제자리 · 완료 (같이 하기 타이머와 같은 방식)
   - 설정은 이 기기에만 (localStorage site_bgm) */
(function () {
    'use strict';
    if (window.siteBgm) return;
    var KEY = 'site_bgm', LOOKS = [['white', '화이트'], ['gray', '그레이'], ['glass', '글라스'], ['clear', '투명']], FORMS = ['big', 'bar', 'dot'];
    var S = (function () { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } })();
    S = Object.assign({ on: false, mode: 'float', look: 'white' }, S);
    if (FORMS.indexOf(S.form) < 0) S.form = S.min ? 'bar' : 'big';   // 큰 카드 → 줄 → 원 (누를 때마다)
    var wasOn = false, list = [], cur = 0, player = null, ready = false, playing = false, wantPlay = false, apiP = null, card = null, pick = null, edit = false, draft = null, swallow = false;
    var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
    var ytId = function (u) { var m = /(?:youtu\.be\/|v=|shorts\/|embed\/|live\/)([\w-]{11})/.exec(u || ''); return m ? m[1] : ''; };
    var thumb = function (v) { return v ? 'https://i.ytimg.com/vi/' + v + '/mqdefault.jpg' : ''; };
    function save() { try { localStorage.setItem(KEY, JSON.stringify({ on: S.on, mode: S.mode, form: S.form, look: S.look, x: S.x, y: S.y, id: S.id })); } catch (e) {} }
    var I = {
        prev: '<svg viewBox="0 0 24 24"><path d="M7 5v14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M19 5.5v13L9 12z" fill="currentColor"/></svg>',
        next: '<svg viewBox="0 0 24 24"><path d="M17 5v14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M5 5.5v13L15 12z" fill="currentColor"/></svg>',
        play: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13L19 12z" fill="currentColor"/></svg>',
        pause: '<svg viewBox="0 0 24 24"><rect x="6.5" y="5" width="3.6" height="14" rx="1.2" fill="currentColor"/><rect x="13.9" y="5" width="3.6" height="14" rx="1.2" fill="currentColor"/></svg>',
        yt: '<svg viewBox="0 0 24 24"><rect x="2.5" y="5.5" width="19" height="13" rx="4" fill="currentColor"/><path d="M10 9v6l5-3z" fill="var(--bgm-bg, #b3b3b3)"/></svg>',
        link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
        plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 6v12M6 12h12"/></svg>',
        min: '<svg viewBox="0 0 24 24"><path d="M6 12h12" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>'
    };

    /* ---- 목록: 김민정 Library 의 YouTube (최근 것부터) ---- */
    function load() {
        if (!window.ghdb || !window.ghdb.repo) return Promise.resolve();
        return window.ghdb.repo().readJSON('minjung/minjung.json', {}).then(function (d) {
            list = ((d && d.library) || []).filter(function (x) { return x && x.type === 'youtube' && ytId(x.url); })
                .sort(function (a, b) { var ka = (a.date || '') + (a.time || '') + (a.at || ''), kb = (b.date || '') + (b.time || '') + (b.at || ''); return ka < kb ? 1 : ka > kb ? -1 : 0; });
            var i = list.findIndex(function (x) { return x.id === S.id; }); cur = i >= 0 ? i : 0;
            draw();
        }).catch(function () {});
    }

    function ytInfo(url) {   // 영상 제목 · 채널 (다이어리와 같은 방법)
        var us = ['https://www.youtube.com/oembed?format=json&url=', 'https://noembed.com/embed?url='];
        return us.reduce(function (p, u) { return p.then(function (r) { return r || fetch(u + encodeURIComponent(url)).then(function (x) { return x.ok ? x.json() : null; }).then(function (j) { return j && j.title ? { title: j.title, author: j.author_name || '' } : null; }).catch(function () { return null; }); }); }, Promise.resolve(null));
    }
    function stamp() { var d = new Date(), o = -d.getTimezoneOffset(), p = function (n) { return String(n).padStart(2, '0'); }; return new Date(d.getTime() + o * 60000).toISOString().slice(0, 19) + (o >= 0 ? '+' : '-') + p(Math.floor(Math.abs(o) / 60)) + ':' + p(Math.abs(o) % 60); }
    function addLink(url, inf) {   // 김민정 Library 에 YouTube 로 저장 (다이어리 → YouTube 와 같은 곳) · 맨 앞에 넣고 바로 재생
        if (!window.ghdb || !window.ghdb.repo) return Promise.reject(new Error('저장소 없음'));
        var t = stamp(), row = { id: 'lb' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), type: 'youtube', title: (inf && inf.title) || 'YouTube', url: url, status: 'done', date: t.slice(0, 10), time: t.slice(11, 16), at: t };
        if (inf && inf.author) row.creator = inf.author;
        return window.ghdb.repo().commit('브금: YouTube 추가', {}, { 'minjung/minjung.json': { fallback: {}, mutate: function (d) { d = d || {}; d.library = d.library || []; d.library.push(row); d.updated_at = t; return d; } } })
            .then(function () { list.unshift(row); playIdx(0, true); });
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
                playerVars: { autoplay: 0, playsinline: 1, rel: 0, controls: 0, modestbranding: 1, iv_load_policy: 3 },
                events: {
                    onReady: function () { ready = true; if (wantPlay) { try { player.playVideo(); } catch (e) {} } },
                    onStateChange: function (e) {
                        playing = e.data === 1; if (e.data === 1) wantPlay = false;
                        if (e.data === 1 || (e.data === 2 && !document.hidden)) wasOn = e.data === 1;   // 백그라운드에서 멈춘 건 내가 멈춘 게 아님
                        if (e.data === 0) step(1, true);
                        drawState();
                    }
                }
            });
        });
    }
    function playIdx(i, go) {
        if (!list.length) return;
        cur = (i % list.length + list.length) % list.length; S.id = list[cur].id; save();
        var v = ytId(list[cur].url);
        if (player && ready) { try { go ? player.loadVideoById(v) : player.cueVideoById(v); } catch (e) {} }
        else if (go) { wantPlay = true; ensurePlayer(); }
        draw();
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
            if (edit) return;
            var b = e.target.closest('[data-b]'); if (!b) { cycle(); return; }
            var k = b.dataset.b;
            if (k === 'pp') toggle();
            else if (k === 'prev') step(-1);
            else if (k === 'next') step(1);
            else if (k === 'yt') { var x = list[cur]; if (x) window.open(x.url, '_blank', 'noopener'); }
            else if (k === 'i') playIdx(+b.dataset.i, true);
        });
        pick = document.createElement('div'); pick.className = 'bgm-pick'; pick.hidden = true; pick.setAttribute('role', 'dialog'); pick.setAttribute('aria-label', '브금 설정');
        pick.innerHTML = '<div class="ph"><b>브금</b><button type="button" class="done" data-p="done">완료</button></div>' +
            '<form class="lk"><span class="li" aria-hidden="true">' + I.link + '</span><input type="url" inputmode="url" enterkeyhint="done" placeholder="유튜브 링크 붙여넣기" aria-label="유튜브 링크" autocomplete="off"><button type="submit" class="add" aria-label="추가" disabled>' + I.plus + '</button>' +
            '<div class="lkp"><div class="in"><span class="th"></span><span class="mt"><b></b><small></small></span></div></div></form>' +
            '<div class="grp"><span class="gl">모양</span><div class="seg">' + LOOKS.map(function (l) { return '<button type="button" data-p="look" data-v="' + l[0] + '">' + l[1] + '</button>'; }).join('') + '</div></div>' +
            '<div class="grp"><span class="gl">자리</span><div class="seg"><button type="button" data-p="float">떠 있기</button><button type="button" data-p="dock">메뉴 안</button></div></div>' +
            '<div class="acts"><button type="button" data-p="reset">제자리로</button><button type="button" data-p="close" class="warn">브금 끄기</button></div>';
        pick.addEventListener('click', function (e) {
            var b = e.target.closest('button[data-p]'); if (!b) return;
            var a = b.dataset.p;
            if (a === 'look') { draft = Object.assign(ui(), { look: b.dataset.v }); place(); }
            else if (a === 'float' || a === 'dock') { draft = Object.assign(ui(), { mode: a }); place(); }
            else if (a === 'reset') { var u = ui(); delete u.x; delete u.y; draft = u; place(); }
            else if (a === 'close') { editOff(); close(); return; }
            else if (a === 'done') { editOff(); return; }
            drawPick();
        });
        // 링크 추가: 붙여넣으면 아래로 자라며 영상 미리보기 → 추가 (다이어리 → YouTube 목록에 같이 들어감)
        var lk = pick.querySelector('.lk'), inp = lk.querySelector('input'), addB = lk.querySelector('.add'), info = null, seq = 0;
        inp.addEventListener('input', function () {
            var v = ytId(inp.value.trim()), my = ++seq; info = null;
            addB.disabled = !v; lk.classList.toggle('has', !!v); lk.classList.remove('done');
            if (!v) return;
            lk.querySelector('.th').innerHTML = '<img src="' + thumb(v) + '" alt="">';
            lk.querySelector('.mt b').textContent = '영상 정보 가져오는 중…'; lk.querySelector('.mt small').textContent = '';
            ytInfo(inp.value.trim()).then(function (r) {
                if (my !== seq) return; info = r || { title: 'YouTube', author: '' };
                lk.querySelector('.mt b').textContent = info.title; lk.querySelector('.mt small').textContent = info.author || '';
            });
        });
        lk.addEventListener('submit', function (e) {
            e.preventDefault(); var url = inp.value.trim(); if (!ytId(url) || addB.disabled) return;
            addB.disabled = true; lk.querySelector('.mt small').textContent = '저장 중…';
            addLink(url, info).then(function () {
                lk.classList.add('done'); lk.querySelector('.mt small').textContent = '추가했어요 · 지금 재생';
                setTimeout(function () { inp.value = ''; lk.classList.remove('has', 'done'); }, 1400);
            }, function (er) { addB.disabled = false; lk.querySelector('.mt small').textContent = '저장 못 했어요 · ' + ((er && er.message) || er); });
        });
        document.body.appendChild(pick);
        document.addEventListener('pointerdown', function (e) { if (edit && !e.target.closest('.bgm, .bgm-pick')) editOff(); }, true);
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
        pick.classList.remove('in'); pick.classList.add('out'); clearTimeout(pick._t); pick._t = setTimeout(function () { pick.hidden = true; pick.classList.remove('out'); }, 200);   // 다시 접혀 들어감
        if (document.activeElement && pick.contains(document.activeElement)) document.activeElement.blur();
        var u = draft; draft = null; if (u) { S.mode = u.mode; S.look = u.look; S.x = u.x; S.y = u.y; save(); }
        draw(); setTimeout(function () { swallow = false; }, 0);
    }
    function drawPick() {
        var u = ui();
        pick.querySelectorAll('[data-p="look"]').forEach(function (b) { b.classList.toggle('on', b.dataset.v === u.look); });
        pick.querySelectorAll('[data-p="float"],[data-p="dock"]').forEach(function (b) { b.classList.toggle('on', b.dataset.p === u.mode); });
        pick.querySelector('[data-p="reset"]').hidden = u.mode !== 'float';
        placePick();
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
        var L = Math.max(8, Math.min(innerWidth - pw - 8, r.left + r.width / 2 - pw / 2)), T = r.top - ph - 10 > 8 ? r.top - ph - 10 : Math.min(innerHeight - ph - 8, r.bottom + 10);
        pick.style.left = L + 'px'; pick.style.top = Math.max(8, T) + 'px';
        pick.style.transformOrigin = (r.left + r.width / 2 - L) + 'px ' + (r.top + r.height / 2 - Math.max(8, T)) + 'px';   // 브금 창 한가운데에서 펼쳐지고 접힘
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
    function draw() {
        if (!S.on) { if (card) card.hidden = true; var s0 = document.getElementById('sb-bgm'); if (s0) s0.hidden = true; markBtn(); return; }
        if (!card) build();
        card.hidden = false;
        var x = list[cur], v = x ? ytId(x.url) : '', f = S.form;
        var tt = esc(x ? x.title || 'YouTube' : '목록이 비었어요'), ar = esc(x ? x.creator || 'YouTube' : '다이어리 → YouTube 에서 추가');
        var art = '<span class="art">' + (v ? '<img src="' + thumb(v) + '" alt="">' : '') + '</span>';
        FORMS.forEach(function (k) { card.classList.toggle('f-' + k, k === f); });
        if (f === 'dot') card.innerHTML = art + '<i class="eq" aria-hidden="true"><b></b><b></b><b></b></i>';
        else if (f === 'bar') card.innerHTML = '<div class="info"><b class="tt">' + tt + '</b><span class="ar">' + ar + '</span></div>' + ctl();
        else {
            card.innerHTML = '<div class="top">' + art + '<div class="info"><b class="tt">' + tt + '</b><span class="ar">' + ar + '</span>' + ctl() + '</div>' +
                '<button type="button" class="yt" data-b="yt" aria-label="유튜브에서 열기">' + I.yt + '</button></div>' +
                (list.length > 1 ? '<div class="strip">' + list.slice(0, 30).map(function (y, i) { return '<button type="button" data-b="i" data-i="' + i + '" class="' + (i === cur ? 'on' : '') + '" title="' + esc(y.title || '') + '"><img src="' + thumb(ytId(y.url)) + '" alt="" loading="lazy"></button>'; }).join('') + '</div>' : '');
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
            ms.metadata = new MediaMetadata({ title: x.title || 'YouTube', artist: x.creator || '', artwork: [{ src: thumb(ytId(x.url)), sizes: '320x180', type: 'image/jpeg' }] });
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
