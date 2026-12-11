/*!
 * insta-kit — 인스타그램 같은 피드를 아무 웹사이트에 붙이는 독립 모듈
 * 홈(스토리 · 게시물) · 게시물 화면 · 프로필(격자) · 댓글/답글 · 좋아요(두 번 탭) · 저장 · 새 게시물 · 프로필 편집 · 알림
 * 외부 라이브러리 · 서버 · 토큰 없음. 저장 방법과 AI(캐릭터) 반응은 옵션으로 직접 연결.
 *
 *   const feed = InstaKit.mount(document.getElementById('feed'), { accounts: {...}, me: 'me' });
 *
 * 자세한 건 README.md
 *
 * 토끼굴(white)에 붙이면서 고친 곳 — category/insta/insta.js 가 씀
 *   - src(경로) 옵션: 저장소 사진 경로 → 화면 주소 · onImgError(img, 경로): 사진을 못 불러오면 (잠긴 사진을 화면에서 풀기)
 *   - storage.save(data, fn): 바꾼 내용(fn)도 같이 넘김 → 최신 파일에 그 바뀐 것만 다시 얹어서 저장 (다른 기기 · 시온 AI 와 안 겹치게)
 *   - api.setData(data): 저장소에서 받은 최신본으로 바꾸기 (실시간)
 *   - onExit · canExit: 첫 화면 왼쪽 위 뒤로 버튼 (사이트의 그 전 화면으로)
 *   - 게시물 pic: '사진 설명' — 실제 사진 대신 설명 카드로 보이는 사진 게시물 (AI 캐릭터가 올린 사진)
 */
(function (global) {
    'use strict';

    // ------------------------------------------------------------ 아이콘 (선 그림)
    var FI = {
        heart: '<path d="M12 20.3S3.6 15.4 3.6 9.3A4.6 4.6 0 0 1 12 6.8a4.6 4.6 0 0 1 8.4 2.5c0 6.1-8.4 11-8.4 11z"/>',
        comment: '<path d="M20.6 12a8.6 8.6 0 0 1-12.4 7.7L3.5 21l1.3-4.6A8.6 8.6 0 1 1 20.6 12z"/>',
        send: '<path d="M21.2 3.2 10.4 13.9M21.2 3.2l-6.9 18-3.9-7.3-7.3-3.9z"/>',
        save: '<path d="M18.5 20.8 12 15.2l-6.5 5.6V4.6a1.4 1.4 0 0 1 1.4-1.4h10.2a1.4 1.4 0 0 1 1.4 1.4z"/>',
        copy: '<rect x="8.5" y="8.5" width="12" height="12" rx="2.6"/><path d="M15.5 8.5V6.1a2.6 2.6 0 0 0-2.6-2.6H6.1a2.6 2.6 0 0 0-2.6 2.6v6.8a2.6 2.6 0 0 0 2.6 2.6h2.4"/>',
        dl: '<path d="M12 3.8v11.4M7.2 10.6 12 15.4l4.8-4.8"/><path d="M4.5 16.6v1.6a2.3 2.3 0 0 0 2.3 2.3h10.4a2.3 2.3 0 0 0 2.3-2.3v-1.6"/>',
        more: '<circle cx="5.5" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="18.5" cy="12" r="1.3" fill="currentColor"/>',
        plus: '<rect x="3.2" y="3.2" width="17.6" height="17.6" rx="5"/><path d="M12 7.8v8.4M7.8 12h8.4"/>',
        back: '<path d="m15 4.5-7.5 7.5 7.5 7.5"/>',
        grid: '<rect x="3.5" y="3.5" width="17" height="17" rx="1.5"/><path d="M9.2 3.5v17M14.8 3.5v17M3.5 9.2h17M3.5 14.8h17"/>',
        spark: '<path d="M12 3.2l1.9 5 5.1.4-3.9 3.3 1.2 5L12 14.2l-4.3 2.7 1.2-5L5 8.6l5.1-.4z"/>',
        cam: '<path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.6l1.4-2h5l1.4 2h1.6A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5z"/><circle cx="12" cy="12.5" r="3.6"/>',
        link: '<path d="M10 14a4.2 4.2 0 0 0 6 0l3-3a4.2 4.2 0 0 0-6-6l-1 1"/><path d="M14 10a4.2 4.2 0 0 0-6 0l-3 3a4.2 4.2 0 0 0 6 6l1-1"/>',
        tag: '<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><circle cx="12" cy="10" r="3"/><path d="M6.8 20.4a5.6 5.6 0 0 1 10.4 0"/>',
        close: '<path d="M6 6l12 12M18 6 6 18"/>',
        text: '<path d="M5 6.5h14M5 12h14M5 17.5h8.5"/>',
        home: '<path d="M4 10.4 12 4l8 6.4v8.4a1.7 1.7 0 0 1-1.7 1.7H15v-5.2a3 3 0 0 0-6 0v5.2H5.7A1.7 1.7 0 0 1 4 18.8z"/>',
        reels: '<rect x="3.6" y="3.6" width="16.8" height="16.8" rx="5"/><path d="M10.2 8.9v6.2l5-3.1z"/>',
        search: '<circle cx="10.8" cy="10.8" r="6.6"/><path d="m15.8 15.8 4.6 4.6"/>',
        down: '<path d="m7.5 10 4.5 4.5 4.5-4.5"/>',
        addp: '<circle cx="9.5" cy="8" r="3.8"/><path d="M2.8 20a6.7 6.7 0 0 1 13.4 0M19 8v6M16 11h6"/>',
        add: '<path d="M12 4.5v15M4.5 12h15"/>',
        menu: '<path d="M4 6.5h16M4 12h16M4 17.5h16"/>',
        addpf: '<circle cx="14.2" cy="8.2" r="3.7" fill="currentColor" stroke="none"/><path d="M7.4 20.2a6.8 6.8 0 0 1 13.6 0z" fill="currentColor" stroke="none"/><path d="M5 9.6v5M2.5 12.1h5"/>'
    };
    function fi(n) { return '<svg viewBox="0 0 24 24" class="ik-i" aria-hidden="true">' + FI[n] + '</svg>'; }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    // 글: 주소는 링크로, @아이디는 언급(파란 글씨 · 누르면 그 프로필)
    var AT = /(^|[^\w.@])@([A-Za-z0-9._]{0,29}[A-Za-z0-9_])/g;
    function mention(t) { return t.replace(AT, function (m, pre, h) { return pre + '<a class="ik-at" data-at="' + h.toLowerCase() + '">@' + h + '</a>'; }); }
    function ats(t) { var o = [], m; AT.lastIndex = 0; t = String(t || ''); while ((m = AT.exec(t))) o.push(m[2].toLowerCase()); return o; }   // 글에 나온 @아이디들
    function linkify(s) {
        var re = /https?:\/\/[^\s<]+[^\s<.,!?)\]'"]/g, out = '', last = 0, m; s = String(s == null ? '' : s);
        while ((m = re.exec(s))) { out += mention(esc(s.slice(last, m.index))) + '<a href="' + esc(m[0]) + '" target="_blank" rel="noopener">' + esc(m[0]) + '</a>'; last = re.lastIndex; }
        return out + mention(esc(s.slice(last)));
    }
    // 외국어 글 밑에 한국어 번역 (무료: 구글 번역 공개 주소 → 안 되면 MyMemory) · 결과는 기기에 저장
    var TR = (function () { try { return JSON.parse(localStorage.getItem('ik_tr') || '{}'); } catch (e) { return {}; } })(), trQ = {}, trCb = [], trT = 0;
    function trKey(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return 't' + (h >>> 0).toString(36) + s.length; }
    function trNeed(s) {
        s = String(s || '').replace(/https?:\/\/\S+/g, '').replace(/@[\w.]+/g, '');
        var ko = (s.match(/[가-힣ㄱ-ㆎ]/g) || []).length, fo = (s.match(/[^\s\d가-힣ㄱ-ㆎ\p{P}\p{S}]/gu) || []).length;
        return fo >= 4 && fo > ko * 2;
    }
    function trGet(s) {
        var src = String(s).replace(/https?:\/\/\S+/g, ' ').trim(), q = encodeURIComponent(src);
        return fetch('https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=ko&dt=t&q=' + q).then(function (r) { if (!r.ok) throw 0; return r.json(); })
            .then(function (j) { if (j[2] === 'ko') return ''; return (j[0] || []).map(function (x) { return x[0] || ''; }).join('').trim(); })
            .catch(function () {
                return fetch('https://api.mymemory.translated.net/get?langpair=en|ko&q=' + q).then(function (r) { return r.json(); })
                    .then(function (j) { var t = j && j.responseData && j.responseData.translatedText; return t && !/MYMEMORY WARNING/i.test(t) ? t : null; });
            });
    }
    var trHook = null;   // 사이트가 저장해 둔 번역 (AI · 원문 말투): {t: 번역} · {none: 1} · {wait: 1} · null 이면 무료 번역기
    function trHtml(s, cut) {
        if (!trNeed(s)) return '';
        var cls = 'ik-tr' + (cut ? ' cut' : '');
        if (trHook) {
            var r = null; try { r = trHook(String(s), trKey(String(s))); } catch (e) {}
            if (r && r.t) return '<p class="' + cls + '">' + mention(esc(r.t)) + '</p>';
            if (r && r.none) return '';
            if (r && r.wait) return '<p class="ik-tr wait">번역 중…</p>';
        }
        var k = trKey(String(s)), v = TR[k];
        if (v === '') return '';
        if (v) return '<p class="' + cls + '">' + mention(esc(v)) + '</p>';
        if (!trQ[k]) {
            trQ[k] = 1;
            trGet(s).then(function (t) {
                if (t == null) return;
                TR[k] = t; var ks = Object.keys(TR); if (ks.length > 600) ks.slice(0, 200).forEach(function (x) { delete TR[x]; });
                try { localStorage.setItem('ik_tr', JSON.stringify(TR)); } catch (e) {}
                clearTimeout(trT); trT = setTimeout(function () { trCb.forEach(function (f) { try { f(); } catch (e) {} }); }, 120);
            }).catch(function () {});
        }
        return '<p class="ik-tr wait">번역 중…</p>';
    }
    function clip(s, n) { s = String(s || ''); return s.length > n ? s.slice(0, n) + '…' : s; }
    function uid(p) { return (p || 'x') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
    function stamp() { return new Date().toISOString(); }
    function clone(o) { return JSON.parse(JSON.stringify(o)); }
    function when(at) {
        var s = (Date.now() - new Date(at)) / 1000;
        if (s < 60) return '방금 전'; if (s < 3600) return Math.floor(s / 60) + '분 전'; if (s < 86400) return Math.floor(s / 3600) + '시간 전';
        if (s < 7 * 86400) return Math.floor(s / 86400) + '일 전';
        var d = new Date(at), y = d.getFullYear() !== new Date().getFullYear();
        return (y ? d.getFullYear() + '년 ' : '') + (d.getMonth() + 1) + '월 ' + d.getDate() + '일';
    }
    function short(at) {
        var s = (Date.now() - new Date(at)) / 1000;
        return s < 60 ? '방금' : s < 3600 ? Math.floor(s / 60) + '분' : s < 86400 ? Math.floor(s / 3600) + '시간' : s < 7 * 86400 ? Math.floor(s / 86400) + '일' : Math.floor(s / 604800) + '주';
    }
    function josa(w, a, b) {      // 받침 따라 조사: josa('민지', '이', '가')
        var c = String(w).charCodeAt(String(w).length - 1);
        return w + (c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? a : b);
    }

    // ------------------------------------------------------------ 저장 방법
    // 기본: 이 브라우저의 localStorage (사진까지 넣으면 5MB 안팎에서 꽉 참 → 실제 서비스는 서버 저장소로 바꾸기)
    function localStore(key) {
        key = key || 'insta-kit';
        return {
            load: function () { try { return Promise.resolve(JSON.parse(localStorage.getItem(key) || 'null')); } catch (e) { return Promise.resolve(null); } },
            save: function (d) { try { localStorage.setItem(key, JSON.stringify(d)); return Promise.resolve(); } catch (e) { return Promise.reject(e); } }
        };
    }
    function memoryStore(init) {
        var d = init ? clone(init) : null;
        return { load: function () { return Promise.resolve(d && clone(d)); }, save: function (x) { d = clone(x); return Promise.resolve(); } };
    }
    // 기본 사진 올리기: 긴 변 1080px JPEG 로 줄여서 data URL (서버가 있으면 uploadImage 옵션으로 바꾸기)
    function fileToDataURL(file, max) {
        max = max || 1080;
        return new Promise(function (ok, no) {
            var img = new Image(), url = URL.createObjectURL(file);
            img.onload = function () {
                var r = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
                c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
                c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
                URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', 0.85));
            };
            img.onerror = function () { URL.revokeObjectURL(url); no(new Error('사진을 못 읽었어요')); };
            img.src = url;
        });
    }

    // ------------------------------------------------------------ 붙이기
    function mount(root, opt) {
        opt = Object.assign({
            me: 'me',                      // 지금 쓰는 사람의 계정 키
            accounts: {},                  // { 키: { name, handle, photo, bio, category, links, followers, following } }
            storage: localStore('insta-kit'),
            uploadImage: function (f) { return fileToDataURL(f); },   // (file) => Promise<이미지 주소>
            title: '피드',
            ai: {},                        // { onPost(post, kit), onComment(post, comment, kit), onAskPost(kit), askLabel }
            onMessage: null,               // (계정 키) => {}  있으면 남의 프로필에 '메시지' 버튼
            onChange: null,                // (data) => {}  저장할 때마다
            src: function (p) { return p; },   // 사진 경로 → 화면에 쓸 주소
            onImgError: null,              // (img, 경로) => {}  사진을 못 불러왔을 때
            onExit: null,                  // () => {}  있으면 첫 화면 왼쪽 위에 뒤로 버튼 (붙인 사이트의 그 전 화면으로)
            canExit: null,                 // () => true/false  뒤로 버튼을 보일지 (없으면 늘)
            onDM: null,                    // () => {}  있으면 아래 메뉴에 메시지(종이비행기)
            logoMenu: null,                // () => [[이름, fn], …]  있으면 왼쪽 위 이름을 누르면 그 메뉴 (붙인 사이트 메뉴 등)
            plugins: []                    // [InstaFriends({...}), …]  끼우는 기능 (아래 '끼우는 기능' 참고)
        }, opt || {});
        var ME = opt.me, data = { posts: [], accounts: {}, actSeen: '' }, page = null, stack = [], more = {}, tap = 0, anim = '', tabKey = 'home', q = '',
            busy = 0, busyText = '', cmPid = null, reply = null, draft = '', P = [], cOpen = {}, cTap = null;

        root.classList.add('ik');
        root.innerHTML = '<div class="ik-top"></div><div class="ik-list"></div><nav class="ik-nav"></nav><div class="ik-layer"></div>';
        var top = root.querySelector('.ik-top'), list = root.querySelector('.ik-list'), nav = root.querySelector('.ik-nav'), layer = root.querySelector('.ik-layer');
        root.addEventListener('scroll', function (e) {   // 사진 여러 장: 몇 번째인지 (1/3 · 점)
            var tr = e.target; if (!tr.classList || !tr.classList.contains('ik-car-tr')) return;
            var i = Math.round(tr.scrollLeft / Math.max(1, tr.clientWidth)), c = tr.parentNode, n = c.querySelectorAll('.ik-car-dots i');
            c.querySelector('.ik-car-n').textContent = (i + 1) + '/' + n.length;
            n.forEach(function (d, j) { d.classList.toggle('on', j === i); });
        }, true);
        root.addEventListener('error', function (e) {   // 사진을 못 불러오면 붙인 쪽에 맡김 (한 번만)
            var im = e.target; if (!opt.onImgError || !im || im.tagName !== 'IMG' || !im.dataset.src || im.dataset.fixed) return;
            im.dataset.fixed = '1'; opt.onImgError(im, im.dataset.src);
        }, true);

        // ---------- 데이터
        function A(k) { if (!own(k)) return Object.assign({}, first('account', [k]) || {}); return Object.assign({}, opt.accounts[k] || {}, data.accounts[k] || {}); }
        function own(k) { return !/^f\./.test(k || ''); }      // 끼운 기능이 데려온 남의 계정은 'f.…'
        function keys() { var o = {}; Object.keys(opt.accounts).concat(Object.keys(data.accounts)).forEach(function (k) { o[k] = 1; }); o[ME] = 1; return Object.keys(o); }
        function name(k) { return A(k).name || A(k).handle || k; }
        function handle(k) { return A(k).handle || String(A(k).name || k).replace(/\s+/g, '').toLowerCase(); }
        function initial(k) { var n = String(name(k)).trim() || '?'; return n.length >= 3 && /^[가-힣]+$/.test(n) ? n[1] : n[0]; }
        function av(k, cls) {
            var ph = P.length && first('avatar', [k, cls]); if (ph) return ph;
            var p = A(k).photo;
            return p ? '<img class="ik-av ' + (cls || '') + '" src="' + esc(opt.src(p)) + '" data-src="' + esc(p) + '" alt="">' : '<span class="ik-av ik-av-l ' + (cls || '') + '">' + esc(initial(k)) + '</span>';
        }
        function recent(k) { return views(true).some(function (p) { return p.by === k && Date.now() - new Date(p.at) < 864e5; }); }
        function ring(k, cls, seen) { return '<span class="ik-ring ' + (cls || '') + (seen ? ' seen' : '') + '" data-prof="' + esc(k) + '">' + av(k) + '</span>'; }
        function post(id) { return views(true).filter(function (p) { return p.id === id; })[0]; }
        // 화면에 쓰는 게시물: 내 기록 + 끼운 기능이 더한 것 (친구 게시물 · 내 게시물에 단 친구 반응). every: 팔로우 안 한 계정 것까지
        var vc = {};
        function views(every) {
            if (!P.length) return data.posts;
            var key = every ? 'all' : 'feed'; if (vc[key]) return vc[key];
            var out = data.posts.map(function (p) { var v = clone(p); call('mergeOwn', [v]); return v; });
            P.forEach(function (x) { if (x.posts) try { out = out.concat(x.posts(!!every) || []); } catch (e) { console.error(e); } });
            var hs = seeHandles(); out.forEach(function (p) { cmFilter(p, hs); });
            return (vc[key] = out.map(function (p, i) { return [p, i]; }).sort(function (a, b) { return a[0].at < b[0].at ? -1 : a[0].at > b[0].at ? 1 : a[1] - b[1]; }).map(function (x) { return x[0]; }));
        }
        // 댓글: 맞팔 아닌 사람이 쓴 것 · 맞팔 아닌 사람을 @태그한 것 · 그 밑 답글은 숨김 (맞팔하면 다시 보임)
        //   맞팔 = 끼운 기능의 mutual(k) (없으면 내가 팔로우한 계정) · 내 계정 · 시온은 늘 보임
        function seeAcc(k) {
            if (own(k)) return true;
            var r = P.filter(function (x) { return typeof x.mutual === 'function'; }).map(function (x) { try { return x.mutual(k); } catch (e) { return null; } }).filter(function (v) { return v != null; });
            return r.length ? r.some(Boolean) : fkeys().indexOf(k) >= 0;
        }
        function seeHandles() { var o = {}; keys().concat(fkeys()).forEach(function (k) { if (seeAcc(k)) o[String(handle(k)).toLowerCase()] = 1; }); return o; }
        function cmFilter(p, hs) {
            var cm = p.comments || [], gone = {}; if (!cm.length) return;
            p.comments = cm.filter(function (c) {
                var bad = (c.by && !seeAcc(c.by)) || (c.to && gone[c.to]) || ats(c.text).some(function (h) { return !hs[h]; });
                if (bad) gone[c.id] = 1;
                return !bad;
            });
        }
        // 친구 게시물(fr)에 단 내 반응은 끼운 기능이 따로 저장
        function editFr(p, fn) { P.some(function (x) { if (!x.edit) return false; x.edit(p, fn); return true; }); }
        function media(p, cls) {         // 게시물 사진 태그 (내 사진 · 친구 사진)
            if (p.img) return '<img' + (cls ? ' class="' + cls + '"' : '') + ' src="' + esc(opt.src(p.img)) + '" data-src="' + esc(p.img) + '" alt="" loading="lazy">';
            if (p.fimg) { var h = first('img', [p]) || ''; return cls ? h.replace('class="', 'class="' + cls + ' ') : h; }
            return '';
        }
        // 사진 여러 장: 옆으로 밀어서 넘기기 (p.imgs = 모든 사진 · p.img = 첫 장)
        function many(p) { return Array.isArray(p.imgs) && p.imgs.length > 1 ? p.imgs : null; }
        function carousel(p) {
            var l = many(p);
            return '<div class="ik-car"><div class="ik-car-tr">' + l.map(function (x) { return '<img src="' + esc(opt.src(x)) + '" data-src="' + esc(x) + '" alt="" loading="lazy" draggable="false">'; }).join('') + '</div>' +
                '<span class="ik-car-n">1/' + l.length + '</span><div class="ik-car-dots">' + l.map(function (_, i) { return '<i' + (i ? '' : ' class="on"') + '></i>'; }).join('') + '</div></div>';
        }
        function links(k) {
            return String(A(k).links || '').split('\n').map(function (l) {
                l = l.trim(); var m = /(\S+\.[a-z]{2,}\S*)\s*$/i.exec(l); if (!m) return null;
                var u = m[1]; return { title: l.slice(0, m.index).trim(), url: /^https?:\/\//i.test(u) ? u : 'https://' + u, short: u.replace(/^https?:\/\//i, '').replace(/\/$/, '') };
            }).filter(Boolean).slice(0, 5);
        }
        function likes(p) { return (p.likes || []); }
        async function save(fn) {
            fn(data); vc = {}; render();
            try { await opt.storage.save(data, fn); } catch (e) { toast('저장하지 못했어요' + (e && e.name === 'QuotaExceededError' ? ' (저장 공간이 꽉 찼어요)' : '')); }
            if (opt.onChange) try { opt.onChange(clone(data)); } catch (e) {}
            call('onSave', []);
        }

        // ---------- 겉 (창 · 메뉴 · 알림)
        function toast(t, ms) {
            var el = document.createElement('div'); el.className = 'ik-toast'; el.textContent = t; layer.appendChild(el);
            setTimeout(function () { el.classList.add('out'); setTimeout(function () { el.remove(); }, 300); }, ms || 1800);
        }
        // ---------- 공유 메뉴: 보내기 버튼의 유리가 아래로 흘러내리듯 펼쳐짐 (공유 · 이미지 복사 · 저장) · 밖을 누르면 버튼으로 다시 빨려 들어감
        var shareEl = null;
        function shareClose(now) {
            var el = shareEl; if (!el) return; shareEl = null;
            if (now === true) return el.remove();
            el.classList.remove('on'); el.classList.add('out');
            setTimeout(function () { el.remove(); }, 200);
        }
        function shareMenu(btn, p) {
            if (shareEl) return shareClose();
            var art = btn.closest('[data-pid], .ik-reel') || btn.parentNode, img0 = null, mk = function () { return img0 || (img0 = postImage(p, art)); };
            setTimeout(function () { if (shareEl === el) mk(); }, 360);   // 그림은 메뉴가 다 펼쳐진 뒤에 미리 만듦 (펼치는 동안 버벅이지 않게)
            var el = document.createElement('div'); el.className = 'ik-gm';
            el.innerHTML = '<div class="ik-gm-bg"></div><div class="ik-gm-card" role="menu">' +
                [['share', 'send', '공유'], ['copy', 'copy', '이미지 복사'], ['dl', 'dl', '이미지 저장']].map(function (m, i) {
                    return '<button type="button" role="menuitem" data-gm="' + m[0] + '" style="--d:' + i + '">' + fi(m[1]) + '<span>' + m[2] + '</span></button>';
                }).join('') + '</div>';
            layer.appendChild(el); shareEl = el;
            var card = el.querySelector('.ik-gm-card'), R = root.getBoundingClientRect(), b = btn.getBoundingClientRect(), w = card.offsetWidth, h = card.offsetHeight;
            var x = Math.max(10, Math.min(b.left - R.left - 6, R.width - w - 10)), up = b.top - R.top - h - 8 > 10, y = up ? b.top - R.top - h - 6 : b.bottom - R.top + 6;
            card.style.left = x + 'px'; card.style.top = y + 'px';
            // 버튼 자리에서 커짐
            var t = b.top - R.top - y, l = b.left - R.left - x;
            card.style.transformOrigin = (l + b.width / 2) + 'px ' + (t + b.height / 2) + 'px';
            void card.offsetWidth; el.classList.add('on');
            el.querySelector('.ik-gm-bg').addEventListener('pointerdown', function (e) { e.preventDefault(); shareClose(); });
            card.addEventListener('click', function (e) {
                var it = e.target.closest('[data-gm]'); if (!it) return; var k = it.dataset.gm;
                shareClose();
                if (k === 'share') { if (navigator.share) navigator.share({ text: p.text || '' }).catch(function () {}); else copy(p.text || ''); return; }
                if (k === 'copy') {
                    var img = mk(), pr = img.then(function (r) { return r.blob; });
                    if (navigator.clipboard && window.ClipboardItem) navigator.clipboard.write([new ClipboardItem({ 'image/png': pr })]).then(function () { toast('이미지를 복사했어요'); }, function () { toast('복사하지 못했어요'); });
                    else toast('이 브라우저는 이미지 복사가 안 돼요');
                    return;
                }
                var go = function (r) {
                    var f = new File([r.blob], 'insta-' + (p.id || Date.now()) + '.png', { type: 'image/png' });
                    var dl = function () { var a = document.createElement('a'); a.href = URL.createObjectURL(r.blob); a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000); toast('이미지를 저장했어요'); };
                    if (navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f] }).catch(function (er) { if (er && er.name === 'NotAllowedError') dl(); });   // 아이폰: 공유 창 → 이미지 저장
                    else dl();
                };
                var img = mk(); if (img.ready) go(img.ready); else img.then(go, function () { toast('이미지를 만들지 못했어요'); });
            });
        }
        addEventListener('keydown', function (e) { if (e.key === 'Escape' && shareEl) shareClose(); });
        // 게시물 한 장을 그대로 그림으로 (머리 · 사진 · 반응 막대 · 좋아요 · 글 · 날짜) · 1080px
        function postImage(p, art) {
            var W = 360, S = 3, F = '"Pretendard Variable", Pretendard, -apple-system, "Apple SD Gothic Neo", sans-serif', FG = '#0c1014', SUB = '#737373';
            var load = function (src) {
                if (!src) return Promise.resolve(null);
                return fetch(src).then(function (r) { if (!r.ok) throw 0; return r.blob(); }).then(function (b) { return createImageBitmap(b); })
                    .catch(function () { return new Promise(function (ok) { var im = new Image(); im.crossOrigin = 'anonymous'; im.onload = function () { ok(im); }; im.onerror = function () { ok(null); }; im.src = src; }); });
            };
            var icon = function (n, on) {
                var c = n === 'heart' && on ? '#ff3040' : FG, fill = on ? c : 'none';
                var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="96" height="96" fill="' + fill + '" stroke="' + c + '" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" style="color:' + c + '">' + FI[n] + '</svg>';
                return load('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
            };
            var avSrc = function (k) { var d = document.createElement('div'); d.innerHTML = av(k, 'xs'); var i = d.querySelector('img'); return i ? i.src : ''; };
            var pics = art ? [].slice.call(art.querySelectorAll('.ik-car-tr img')) : [], tr = art && art.querySelector('.ik-car-tr');
            var cur = pics.length ? pics[Math.round(tr.scrollLeft / Math.max(1, tr.clientWidth))] || pics[0] : art && art.querySelector('.ik-pic img, img.fg');
            var lk = likes(p), on = lk.indexOf(ME) >= 0, cm = p.comments || [], sv = (p.saved || []).indexOf(ME) >= 0;
            var first = lk.length ? (on && lk.length > 1 ? lk.filter(function (k) { return k !== ME; })[0] : lk[0]) : null;
            var pr = Promise.all([load(avSrc(p.by)), load(cur && cur.src), Promise.all(lk.slice(0, 3).map(function (k) { return load(avSrc(k)); })),
                icon('heart', on), icon('comment'), icon('send'), icon('save', sv), document.fonts ? document.fonts.ready : null]).then(function (r) {
                var pa = r[0], ph = r[1], la = r[2], ic = r.slice(3, 7);
                var cv = document.createElement('canvas'), x = cv.getContext('2d');
                var font = function (w, z) { x.font = w + ' ' + z + 'px ' + F; };
                // 글 줄 나누기 (굵은 이름 + 글)
                var segs = [[handle(p.by) + ' ', '600'], [String(p.text || ''), '400']], lines = [[]], lw = 0, MW = W - 28;
                if (p.text) segs.forEach(function (sg) {
                    font(sg[1], 12.5);
                    Array.from(sg[0]).forEach(function (ch) {
                        if (ch === '\n') { lines.push([]); lw = 0; return; }
                        var cw = x.measureText(ch).width;
                        if (lw + cw > MW && lines[lines.length - 1].length) { lines.push([]); lw = 0; if (ch === ' ') return; }
                        var L = lines[lines.length - 1], last = L[L.length - 1];
                        if (last && last[1] === sg[1]) last[0] += ch; else L.push([ch, sg[1]]);
                        lw += cw;
                    });
                });
                if (!p.text) lines = [];
                var ih = ph ? Math.min(W * 1.6, W * ph.height / ph.width) : 0, LH = 18;
                var H = 52 + ih + 44 + (first ? 24 : 0) + lines.length * LH + 26 + 14;
                cv.width = W * S; cv.height = Math.round(H * S); x.scale(S, S);
                x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.textBaseline = 'middle';
                var circ = function (im, cx, cy, rr, k) {
                    x.save(); x.beginPath(); x.arc(cx, cy, rr, 0, 7); x.closePath();
                    if (im) { x.clip(); x.drawImage(im, cx - rr, cy - rr, rr * 2, rr * 2); }
                    else { x.fillStyle = '#efefef'; x.fill(); x.fillStyle = SUB; font('600', rr); x.textAlign = 'center'; x.fillText(String(name(k) || '?').slice(0, 1), cx, cy + .5); x.textAlign = 'left'; }
                    x.restore();
                };
                circ(pa, 30, 26, 16, p.by); x.fillStyle = FG; font('600', 13); x.fillText(handle(p.by), 54, 26);
                var y = 52;
                if (ph) { var sh = Math.min(ph.height, ph.width * 1.6); x.drawImage(ph, 0, (ph.height - sh) / 2, ph.width, sh, 0, y, W, ih); y += ih; }
                else { x.fillStyle = '#efefef'; x.fillRect(0, y - .5, W, .5); }
                // 반응 막대
                var cy = y + 22, ax = 12, I = 24;
                var put = function (im, n) { if (im) x.drawImage(im, ax, cy - I / 2, I, I); ax += I + 4; if (n) { font('600', 13); x.fillStyle = FG; x.fillText(n, ax, cy + .5); ax += x.measureText(n).width + 10; } else ax += 8; };
                put(ic[0], lk.length ? String(lk.length) : ''); put(ic[1], cm.length ? String(cm.length) : ''); put(ic[2], '');
                if (ic[3]) x.drawImage(ic[3], W - 12 - I, cy - I / 2, I, I);
                y += 44;
                if (first) {
                    var lx = 14, cy2 = y + 9;
                    la.forEach(function (im, i) { x.save(); x.beginPath(); x.arc(lx + 9 + i * 12, cy2, 10, 0, 7); x.fillStyle = '#fff'; x.fill(); x.restore(); circ(im, lx + 9 + i * 12, cy2, 8.6, lk[i]); });
                    lx += 18 + (la.length - 1) * 12 + 7;
                    [[handle(first), '600'], ['님' + (lk.length > 1 ? ' 외 ' : '이 좋아합니다'), '400']].concat(lk.length > 1 ? [[(lk.length - 1) + '명', '600'], ['이 좋아합니다', '400']] : []).forEach(function (t) {
                        font(t[1], 12.5); x.fillStyle = FG; x.fillText(t[0], lx, cy2 + .5); lx += x.measureText(t[0]).width;
                    });
                    y += 24;
                }
                lines.forEach(function (L) {
                    var lx = 14; L.forEach(function (t) { font(t[1], 12.5); x.fillStyle = FG; x.fillText(t[0], lx, y + LH / 2); lx += x.measureText(t[0]).width; });
                    y += LH;
                });
                var d = new Date(p.at), yy = d.getFullYear() !== new Date().getFullYear();
                font('400', 10.5); x.fillStyle = SUB; x.fillText((yy ? d.getFullYear() + '년 ' : '') + (d.getMonth() + 1) + '월 ' + d.getDate() + '일', 14, y + 14);
                return new Promise(function (ok, no) { cv.toBlob(function (b) { b ? ok({ blob: b }) : no(); }, 'image/png'); });
            });
            pr.then(function (r) { pr.ready = r; }, function () {});
            return pr;
        }
        function sheet(title, html, cls) {
            closeSheet(true);
            var el = document.createElement('div'); el.className = 'ik-sheet ' + (cls || '');
            el.innerHTML = '<div class="ik-sheet-bg"></div><div class="ik-sheet-card"><header>' + esc(title) + '<button type="button" class="ik-x" aria-label="닫기">' + fi('close') + '</button></header><div class="ik-sheet-body">' + html + '</div></div>';
            layer.appendChild(el);
            el.querySelector('.ik-sheet-bg').onclick = el.querySelector('.ik-x').onclick = closeSheet;
            dragSheet(el);
            requestAnimationFrame(function () { el.classList.add('on'); });
            return el.querySelector('.ik-sheet-body');
        }
        // 끌어서 올리고 내리기 (진짜 인스타처럼): 손잡이 · 제목은 언제나, 목록은 맨 위에서 아래로 / 반만 열렸을 때 위로
        // tall 창은 반 ↔ 가득 두 칸에 멈추고, 반보다 더 내리거나 휙 내리면 닫힘. 다른 창은 내리면 닫힘
        function dragSheet(el) {
            var card = el.querySelector('.ik-sheet-card'), bg = el.querySelector('.ik-sheet-bg'), tall = el.classList.contains('tall');
            var g = null, moved = false;
            var scrollerOf = function (t) {
                for (var n = t; n && n !== card; n = n.parentNode)
                    if (n.scrollHeight > n.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(n).overflowY)) return n;
                return null;
            };
            var start = function (y, t, mouse) {
                if (!el.classList.contains('on') || el.classList.contains('out')) return;
                var head = t.closest('header');
                if (mouse && !head) return;                       // 마우스는 제목 줄에서만 (글자 고르기 · 목록 스크롤은 그대로)
                if (!head && t.closest('textarea, input, select')) return;
                var r = card.getBoundingClientRect(), H = el.clientHeight;
                var room = H - (parseFloat(getComputedStyle(el).paddingTop) || 0);       // 위 여백(상태줄) 뺀 만큼 = 가득
                var half = tall ? Math.round(room * 0.62) : r.height, full = tall ? room : r.height;    // css .ik-sheet.tall 높이와 같게
                g = { y: y, head: !!head, sc: head ? null : scrollerOf(t), h0: r.height, half: half, full: Math.max(half, full), on: false, pts: [[y, Date.now()]] };
                moved = false;
            };
            var move = function (y, e) {
                if (!g) return;
                var dy = y - g.y;
                if (!g.on) {
                    if (Math.abs(dy) < 6) return;
                    var ok = g.head || !g.sc || (dy > 0 && g.sc.scrollTop <= 0) || (dy < 0 && tall && g.h0 < g.full - 2);
                    if (!ok) { g = null; return; }               // 목록 스크롤에 맡김
                    g.on = moved = true; g.y = y; dy = 0;
                    el.classList.add('drag');
                    var a = document.activeElement; if (a && card.contains(a) && a.blur) a.blur();
                }
                if (e && e.cancelable) e.preventDefault();
                g.pts.push([y, Date.now()]); if (g.pts.length > 12) g.pts.shift();
                var pos = g.h0 - dy, base = g.half, h, off = 0;
                if (pos > g.full) pos = g.full + Math.min(40, (pos - g.full) * 0.2);     // 끝에서 살짝 버팀
                if (tall) { h = Math.max(pos, base); off = Math.max(0, base - pos); card.style.height = Math.min(h, g.full + 40) + 'px'; }
                else off = Math.max(0, base - pos);
                card.style.transform = 'translateY(' + off + 'px)';
                bg.style.opacity = Math.max(0, Math.min(1, 1 - off / base));
                g.pos = pos;
            };
            var end = function () {
                if (!g) return;
                var s = g; g = null;
                if (!s.on) return;
                el.classList.remove('drag');
                var b = s.pts[s.pts.length - 1], a = s.pts.filter(function (q) { return b[1] - q[1] <= 100; })[0];        // 마지막 0.1초 빠르기
                var v = b[1] - a[1] > 0 && Date.now() - b[1] < 120 ? (b[0] - a[0]) / (b[1] - a[1]) : 0;                  // px/ms, + 는 아래로 · 멈췄다 떼면 0
                var pos = s.pos == null ? s.h0 : s.pos;
                card.style.transform = ''; bg.style.opacity = ''; card.style.height = '';
                var aim = pos - v * 200;          // 손 뗀 빠르기로 0.2초 뒤 갈 곳을 보고 가까운 칸으로 (iOS 시트처럼)
                if (!tall) { if (aim < s.half * 0.65) closeSheet(); return; }
                var to = aim < s.half * 0.65 ? 0 : (aim > (s.half + s.full) / 2 ? s.full : s.half);
                if (to === 0) {          // 닫힘: 지금 높이를 잠깐 붙들고 아래로
                    card.style.height = Math.max(pos, s.half) + 'px';
                    return closeSheet();
                }
                el.classList.toggle('full', to === s.full && s.full > s.half);
            };
            card.addEventListener('touchstart', function (e) { if (e.touches.length === 1) start(e.touches[0].clientY, e.target); else g = null; }, { passive: true });
            card.addEventListener('touchmove', function (e) { if (g) move(e.touches[0].clientY, e); }, { passive: false });
            card.addEventListener('touchend', end); card.addEventListener('touchcancel', end);
            card.addEventListener('mousedown', function (e) {
                if (e.button) return;
                start(e.clientY, e.target, true); if (!g) return;
                var mm = function (ev) { move(ev.clientY, ev); }, mu = function () { window.removeEventListener('mousemove', mm); window.removeEventListener('mouseup', mu); end(); };
                window.addEventListener('mousemove', mm); window.addEventListener('mouseup', mu);
            });
            card.addEventListener('click', function (e) { if (moved) { moved = false; e.stopPropagation(); e.preventDefault(); } }, true);
        }
        function closeSheet(now) {        // 내려가며 닫힘 (now === true: 바로 · 다른 창으로 바꿀 때)
            var s = layer.querySelector('.ik-sheet:not(.out)'); cmPid = null; if (!s) return;
            if (now === true) return s.remove();
            s.classList.remove('on'); s.classList.add('out'); setTimeout(function () { s.remove(); }, 380);
        }
        function menu(anchor, items) {
            var old = layer.querySelector('.ik-menu'); if (old) old.remove();
            var r = anchor.getBoundingClientRect(), rr = root.getBoundingClientRect();
            var m = document.createElement('div'); m.className = 'ik-menu';
            m.style.setProperty('--o', (r.left + r.width / 2 - rr.left < rr.width / 2 ? 'left' : 'right') + ' top');
            m.innerHTML = items.map(function (it, i) { return '<button type="button" data-i="' + i + '"' + (it[2] ? ' class="bad"' : '') + '>' + esc(it[0]) + '</button>'; }).join('');
            layer.appendChild(m);
            var x = Math.min(Math.max(8, r.right - rr.left - m.offsetWidth), rr.width - m.offsetWidth - 8), y = r.bottom - rr.top + 4;
            if (y + m.offsetHeight > rr.height - 8) y = Math.max(8, r.top - rr.top - m.offsetHeight - 4);
            m.style.left = x + 'px'; m.style.top = y + 'px';
            var off = function (e) { if (!m.contains(e.target)) { m.remove(); document.removeEventListener('pointerdown', off, true); } };
            setTimeout(function () { document.addEventListener('pointerdown', off, true); });
            m.onclick = function (e) { var b = e.target.closest('[data-i]'); if (!b) return; m.remove(); document.removeEventListener('pointerdown', off, true); items[+b.dataset.i][1](); };
        }
        function ask(text, okLabel, bad, input) {          // 확인 · 글 고치기 창
            return new Promise(function (done) {
                var el = document.createElement('div'); el.className = 'ik-dlg';
                el.innerHTML = '<div class="ik-dlg-card"><p>' + esc(text) + '</p>' + (input != null ? '<textarea rows="4">' + esc(input) + '</textarea>' : '') +
                    '<div><button type="button" data-v="0">취소</button><button type="button" data-v="1" class="' + (bad ? 'bad' : 'pri') + '">' + esc(okLabel) + '</button></div></div>';
                layer.appendChild(el);
                el.onclick = function (e) {
                    var b = e.target.closest('[data-v]'); if (!b && e.target !== el) return;
                    var ta = el.querySelector('textarea'), v = b && b.dataset.v === '1';
                    el.remove(); done(input != null ? (v ? ta.value : null) : v);
                };
            });
        }
        function copy(t) { (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { toast('복사했어요'); }, function () { toast('복사하지 못했어요'); }); }
        function grow(ta) { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 110) + 'px'; }

        // ---------- AI · 바깥 연결
        async function hook(fn, label, args) {
            if (typeof fn !== 'function') return;
            busy++; busyText = label || ''; render(); refreshComments();
            try { await fn.apply(null, args.concat([api])); } catch (e) { toast('반응을 못 받았어요'); }
            busy = Math.max(0, busy - 1); render(); refreshComments();
        }

        // ---------- 화면
        function go(p) { stack.push({ page: page, y: list.scrollTop }); page = p; anim = 'fwd'; render(); list.scrollTop = 0; }
        function back() {
            var from = page, s = stack.pop() || { page: null, y: 0 }, vid = from && from.p === 'feed' ? seenPost() : null;
            page = s.page; anim = vid ? 'unzoom' : 'back'; render(); list.scrollTop = s.y;
            if (vid) origin(list.querySelector('.ik-tile[data-post="' + vid + '"]'));     // 보던 게시물 칸으로 줄어들며 돌아감
        }
        // 사진 칸(탐색 · 프로필) → 그 칸들을 게시물로 죽 이어 보기, 누른 게시물부터 · 칸에서 커지며 열림 (인스타처럼)
        function openFeed(tileEl) {
            var ids = [].map.call(list.querySelectorAll('.ik-tile[data-post]'), function (b) { return b.dataset.post; });
            origin(tileEl);
            stack.push({ page: page, y: list.scrollTop });
            page = { p: 'feed', ids: ids, who: page && page.p === 'prof' ? page.who : null, at: tileEl.dataset.post };
            anim = 'zoom'; render();
        }
        function origin(el) {            // 애니메이션 중심 = 그 칸 가운데 (목록 화면 기준)
            if (!el) { list.style.removeProperty('--zx'); list.style.removeProperty('--zy'); return; }
            var x = el.offsetWidth / 2, y = el.offsetHeight / 2, n = el;
            while (n && n !== list) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; }
            list.style.setProperty('--zx', Math.round(x) + 'px'); list.style.setProperty('--zy', Math.round(y - list.scrollTop) + 'px');
        }
        function seenPost() {            // 지금 화면에 걸친 게시물
            var lt = list.getBoundingClientRect().top + 60, a = list.querySelectorAll('[data-pid]');
            for (var i = 0; i < a.length; i++) if (a[i].getBoundingClientRect().bottom > lt) return a[i].dataset.pid;
            return null;
        }
        // 아래 메뉴: 같은 칸을 또 누르면 맨 위로
        // 메시지: opt.onDMEmbed(자리, 닫기) 가 있으면 화면을 떠나지 않고 이 안에 띄움 (아래 메뉴는 그대로)
        var dmHost = null, dmOn = false;
        function openDM() {
            if (!opt.onDMEmbed) return opt.onDM && opt.onDM();
            if (dmOn) return;
            closeSheet(); dmOn = true;
            if (!dmHost) { dmHost = document.createElement('div'); dmHost.className = 'ik-dm'; root.insertBefore(dmHost, nav); }
            void dmHost.offsetWidth; dmHost.classList.add('on'); root.classList.add('ik-dm-open');
            try { opt.onDMEmbed(dmHost, closeDM); } catch (e) { console.error(e); }
            renderNav();
        }
        function closeDM() {
            if (!dmOn) return; dmOn = false;
            if (dmHost) dmHost.classList.remove('on'); root.classList.remove('ik-dm-open');
            renderNav();
        }
        function tabTo(key) {
            if (dmOn) { closeDM(); if (tabKey === key) return; }
            var p = key === 'home' ? null : key === 'me' ? { p: 'prof', who: ME } : { p: key };
            if (tabKey === key && !stack.length) { list.scrollTo({ top: 0, behavior: 'smooth' }); return; }
            closeSheet(); tabKey = key; stack = []; page = p; anim = 'fade'; render(); list.scrollTop = 0;
        }
        var NAV = [['home', '홈'], ['reels', '릴스'], ['dm', '메시지'], ['search', '검색'], ['me', '프로필']];
        function renderNav() {
            var items = NAV.filter(function (n) { return n[0] !== 'dm' || opt.onDM || opt.onDMEmbed; });
            if (!nav.firstChild) {
                nav.style.setProperty('--n', items.length);
                nav.innerHTML = '<i class="ik-nav-ind"></i>' + items.map(function (n) {
                    return '<button type="button" data-nav="' + n[0] + '" aria-label="' + n[1] + '">' + (n[0] === 'me' ? '' : fi(n[0] === 'dm' ? 'send' : n[0])) + '</button>';
                }).join('');
            }
            var cur = dmOn ? 'dm' : tabKey, i = items.map(function (n) { return n[0]; }).indexOf(cur);
            nav.style.setProperty('--i', Math.max(0, i));
            nav.querySelectorAll('[data-nav]').forEach(function (b) { b.classList.toggle('on', b.dataset.nav === cur); });
            var me = nav.querySelector('[data-nav="me"]'), mh = av(ME, 'xs') + (actNew() ? '<i class="ik-dot"></i>' : '');
            if (me.innerHTML !== mh) me.innerHTML = mh;
        }
        // 스크롤 내리면 아래 메뉴가 스르르 내려가 숨고, 조금이라도 올리면 다시 올라옴 (실제 앱처럼)
        var navY = 0, navAcc = 0, navHid = false, navRaf = 0;
        function navHide(h) { if (navHid === h) return; navHid = h; nav.classList.toggle('ik-hide', h); }
        list.addEventListener('scroll', function () {
            if (shareEl) shareClose();
            if (navRaf) return;
            navRaf = requestAnimationFrame(function () {
                navRaf = 0;
                var y = list.scrollTop, max = list.scrollHeight - list.clientHeight, d = y - navY; navY = y;
                if (y <= 40) { navAcc = 0; return navHide(false); }   // 맨 위 근처: 늘 보임
                if (y >= max - 2) return;                              // 맨 아래 튕김은 무시
                if (d * navAcc < 0) navAcc = 0;                        // 방향 바뀌면 다시 셈
                navAcc += d;
                if (navAcc > 14) navHide(true); else if (navAcc < -10) navHide(false);
            });
        }, { passive: true });
        nav.addEventListener('click', function (e) {
            var b = e.target.closest('[data-nav]'); if (!b) return;
            if (b.dataset.nav === 'dm') return openDM();
            tabTo(b.dataset.nav);
        });
        // 팔로워 · 팔로잉 (계정끼리 서로 팔로우 · opt.follows(키, 'followers'|'following') 로 바꿀 수 있음)
        function follows(k, kind) {
            if (opt.follows) return opt.follows(k, kind) || [];
            return keys().filter(function (x) { return x !== k; }).concat(k === ME ? fkeys() : []);
        }
        function followRows(k, kind, w) {
            w = String(w || '').trim().toLowerCase();
            var ks = follows(k, kind).filter(function (x) { return !w || (handle(x) + ' ' + name(x)).toLowerCase().indexOf(w) >= 0; });
            if (!ks.length) return '<p class="ik-fnone">' + (w ? '검색 결과가 없어요' : kind === 'followers' ? '아직 팔로워가 없어요' : '아직 팔로우하는 사람이 없어요') + '</p>';
            return ks.map(function (x) {
                return '<div class="ik-frow" data-prof="' + esc(x) + '">' + ring(x, 'md', !recent(x)) +
                    '<span class="ik-fname"><b>' + esc(handle(x)) + '</b>' + (name(x) !== handle(x) ? '<small>' + esc(name(x)) + '</small>' : '') + '</span>' +
                    (x === ME ? '<button type="button" class="ik-fbtn" data-edit="' + esc(x) + '">프로필 편집</button>' : opt.onMessage && own(x) ? '<button type="button" class="ik-fbtn" data-dm="' + esc(x) + '">메시지 보내기</button>' : '') +
                    '<button type="button" class="ik-fmore" data-fmore="' + esc(x) + '" aria-label="더 보기">' + fi('more') + '</button></div>';
            }).join('');
        }
        function followHTML() {
            var k = page.who, t = page.tab || 'followers';
            return '<div class="ik-ftabs" style="--fi:' + (t === 'followers' ? 0 : 1) + '"><button type="button" data-ftab="followers" class="' + (t === 'followers' ? 'on' : '') + '">' + follows(k, 'followers').length + ' 팔로워</button>' +
                '<button type="button" data-ftab="following" class="' + (t === 'following' ? 'on' : '') + '">' + follows(k, 'following').length + ' 팔로잉</button><i class="ik-ftab-ind"></i></div>' +
                '<label class="ik-search ik-fsearch">' + fi('search') + '<input type="search" placeholder="사용자 이름 또는 표시 이름 검색" enterkeyhint="search" value="' + esc(page.q || '') + '"></label>' +
                '<div class="ik-fsort">정렬 기준 <b>기본</b></div><div class="ik-flist">' + followRows(k, t, page.q) + '</div>';
        }
        list.addEventListener('input', function (e) {
            if (!e.target.closest('.ik-fsearch') || !page || page.p !== 'follow') return;
            page.q = e.target.value;
            var fl = list.querySelector('.ik-flist'); if (fl) fl.innerHTML = followRows(page.who, page.tab || 'followers', page.q);
        });
        function reelsHTML() {
            var ps = views().filter(isPhoto).reverse();
            if (!ps.length) return empty('reels', '아직 사진이 없어요', '사진 게시물을 올리면 여기서 한 장씩 넘겨 볼 수 있어요.');
            return ps.map(function (p) {
                var lk = likes(p), on = lk.indexOf(ME) >= 0, cm = p.comments || [], id = esc(p.id);
                return '<section class="ik-reel" data-like="' + id + '">' + (p.img || p.fimg ? media(p, 'bg') + media(p, 'fg') : pcard(p, 'full')) +
                    '<div class="ik-reel-side"><button type="button" class="ik-heart' + (on ? ' on' : '') + '" data-heart="' + id + '" aria-label="좋아요">' + fi('heart') + '<span>' + (lk.length || '') + '</span></button>' +
                    '<button type="button" data-cm="' + id + '" aria-label="댓글">' + fi('comment') + '<span>' + (cm.length || '') + '</span></button>' +
                    '<button type="button" data-sendp="' + id + '" aria-label="공유">' + fi('send') + '</button>' +
                    '<button type="button" class="ik-save' + ((p.saved || []).indexOf(ME) >= 0 ? ' on' : '') + '" data-save="' + id + '" aria-label="저장">' + fi('save') + '</button>' +
                    '<button type="button" data-more="' + id + '" aria-label="더 보기">' + fi('more') + '</button></div>' +
                    '<div class="ik-reel-cap"><p class="ik-reel-who">' + ring(p.by, 'sm', true) + '<b data-prof="' + esc(p.by) + '">' + esc(handle(p.by)) + '</b><time>' + short(p.at) + '</time></p>' +
                    (p.text ? '<p class="ik-reel-tx">' + linkify(p.text) + '</p>' : '') + '</div></section>';
            }).join('');
        }
        function searchHTML() {
            var w = q.trim().toLowerCase();
            if (!w) { var all = views().slice().reverse(); return all.length ? '<div class="ik-grid">' + all.map(tile).join('') + '</div>' : empty('search', '둘러볼 게시물이 없어요', ''); }
            var has = function (t) { return String(t || '').toLowerCase().indexOf(w) >= 0; };
            var acc = keys().concat(fkeys()).filter(function (k) { return has(name(k)) || has(handle(k)); });
            var ps = views().filter(function (p) { return has(p.text) || (p.comments || []).some(function (c) { return has(c.text); }); }).reverse();
            if (!acc.length && !ps.length) return empty('search', '결과 없음', '‘' + q.trim() + '’에 맞는 게 없어요');
            return (acc.length ? '<div class="ik-accs">' + acc.map(function (k) { return '<button type="button" class="ik-accrow" data-prof="' + esc(k) + '">' + av(k) + '<span><b>' + esc(handle(k)) + '</b><small>' + esc(name(k)) + '</small></span></button>'; }).join('') + '</div>' : '') +
                (ps.length ? '<h3 class="ik-sh">게시물</h3><div class="ik-grid">' + ps.map(tile).join('') + '</div>' : '');
        }
        top.addEventListener('input', function (e) {
            if (!e.target.closest('.ik-search')) return;
            q = e.target.value; list.innerHTML = searchHTML();
        });
        function busyLine() { return busy ? '<div class="ik-busy"><span class="ik-dots"><i></i><i></i><i></i></span>' + esc(busyText || '보는 중…') + '</div>' : ''; }
        function render() {
            if (page && page.p === 'post' && !post(page.id)) { page = null; stack = []; tabKey = 'home'; }
            var y = list.scrollTop, a = anim, sf = document.activeElement && document.activeElement.closest && document.activeElement.closest('.ik-search');
            anim = ''; vc = {};
            if (a || !list.firstChild) draw();
            else {                       // 같은 화면을 다시 그릴 때 (좋아요 · 댓글 · 새로 받음): 바뀐 곳만 고침 → 사진 · 하트가 깜빡이지 않고 스크롤도 그대로
                var rl = list, rt = top;
                list = document.createElement('div'); list.className = rl.className; top = document.createElement('div');
                try { draw(); } finally { var nl = list, nt = top; list = rl; top = rt; }
                list.classList.toggle('ik-reels-on', nl.classList.contains('ik-reels-on'));
                morph(top, nt); morph(list, nl);
            }
            var at = page && page.at, el = at && list.querySelector('[data-pid="' + at + '"]');
            if (at) { delete page.at; list.scrollTop = el ? el.offsetTop - (list.querySelector('[data-pid]') || el).offsetTop : 0; }   // 누른 게시물부터
            else if (!a) list.scrollTop = y;   // 좋아요 · 실시간으로 다시 그릴 때는 보던 자리 그대로
            if (a) {
                list.classList.remove('in-fwd', 'in-back', 'in-fade', 'in-zoom', 'in-unzoom'); void list.offsetWidth; list.classList.add('in-' + a);
                top.classList.remove('in-fade'); void top.offsetWidth; top.classList.add('in-fade');
            }
            if (sf) { var si = top.querySelector('.ik-search input'); if (si) { si.focus(); si.setSelectionRange(si.value.length, si.value.length); } }
            if (a) { navY = list.scrollTop; navAcc = 0; navHide(false); }   // 다른 화면으로 넘어가면 다시 보임
            renderNav();
            call('afterRender', [root]);
        }
        // ---------- 바뀐 곳만 고치기 (작은 morphdom): 같은 칸은 그대로 두고 글 · 속성만 맞춤. 키(data-pid 등)가 같은 칸끼리 짝지음
        function mkey(n) { return n.nodeType === 1 ? (n.getAttribute('data-pid') || n.getAttribute('data-cid') || n.getAttribute('data-prof') && n.className === 'ik-story' && n.getAttribute('data-prof') || '') : ''; }
        function morph(a, b) {
            var olds = Array.prototype.slice.call(a.childNodes), news = Array.prototype.slice.call(b.childNodes), keyed = {};
            olds.forEach(function (n) { var k = mkey(n); if (k) keyed[k] = n; });
            var used = new Set();
            news.forEach(function (nb, i) {
                var k = mkey(nb), cur = a.childNodes[i], m = k ? keyed[k] : (cur && !used.has(cur) && !mkey(cur) && cur.nodeName === nb.nodeName ? cur : null);
                if (m && !used.has(m) && m.nodeName === nb.nodeName) {
                    used.add(m);
                    if (m !== cur) a.insertBefore(m, cur || null);
                    patch(m, nb);
                } else a.insertBefore(nb, cur || null);
            });
            Array.prototype.slice.call(a.childNodes, news.length).forEach(function (n) { if (!(n.classList && n.classList.contains('ik-pop'))) n.remove(); });   // 큰 하트는 끝까지 보이게
        }
        function patch(a, b) {
            if (a.nodeType === 3 || a.nodeType === 8) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
            if (a.nodeType !== 1) return;
            var img = a.tagName === 'IMG', wasOn = a.classList.contains('ik-heart') && a.classList.contains('on');
            Array.prototype.slice.call(b.attributes).forEach(function (t) { if (a.getAttribute(t.name) !== t.value && !(img && t.name === 'src' && a.dataset.fixed)) a.setAttribute(t.name, t.value); });
            Array.prototype.slice.call(a.attributes).forEach(function (t) { if (!b.hasAttribute(t.name) && !(img && (t.name === 'src' || t.name === 'data-fixed'))) a.removeAttribute(t.name); });   // 받아 둔 사진은 그대로
            if (!wasOn && a.classList.contains('ik-heart') && a.classList.contains('on')) { a.classList.add('beat'); setTimeout(function () { a.classList.remove('beat'); }, 450); }   // 방금 누른 하트만 톡
            if (img) return;
            if (a.tagName === 'TEXTAREA' || a.tagName === 'INPUT') return;
            if (a.innerHTML !== b.innerHTML) morph(a, b);
        }
        function draw() {
            var dark = !!(page && page.p === 'reels');
            root.classList.toggle('ik-dark', dark); list.classList.toggle('ik-reels-on', dark);
            var hb = function (id, ic, lb, dot) { return '<button type="button" class="ik-hb" data-top="' + id + '" aria-label="' + lb + '">' + fi(ic) + (dot ? '<i class="ik-dot"></i>' : '') + '</button>'; };
            var exit = opt.exitButton && opt.onExit && (!opt.canExit || opt.canExit()) ? hb('exit', 'back', '뒤로') : '';   // 첫 화면 '<' 는 exitButton 일 때만
            var bk = stack.length ? '<button type="button" class="ik-hb" data-top="back" aria-label="뒤로">' + fi('back') + '</button>' : (tabKey === 'home' && exit) || '<span class="ik-hb"></span>';
            if (!page) {
                // 인스타처럼: 왼쪽 ＋ · 가운데 로고 · 오른쪽 알림 (친구 추가는 내 프로필 버튼 줄로)
                var mark = opt.logoImg ? '<i class="ik-mark" style="--ik-mark:url(\'' + esc(new URL(opt.logoImg, document.baseURI).href) + '\')" role="img" aria-label="' + esc(opt.title) + '"></i>' : esc(opt.title);
                top.innerHTML = '<span class="ik-side">' + exit + hb('new', 'add', '새 게시물') + '</span>' +
                    (opt.logoMenu ? '<button type="button" class="ik-logo ik-logo-c" data-top="logo">' + mark + '</button>' : '<b class="ik-logo ik-logo-c">' + mark + '</b>') +
                    '<span class="ik-side r">' + (opt.ai.onAskPost ? hb('ask', 'spark', opt.ai.askLabel || '게시물 올려 달라고 하기') : '') + hb('act', 'heart', '알림', actNew()) + '</span>';
                var ps = views().slice().reverse();
                list.innerHTML = '<div class="ik-stories">' + [ME].concat(keys().filter(function (k) { return k !== ME; }), fkeys()).map(function (k) {
                    return '<button type="button" class="ik-story" data-prof="' + esc(k) + '">' + ring(k, 'big', !recent(k)) + (k === ME ? '<i class="ik-add" data-new="1">+</i><span>내 프로필</span>' : '<span>' + esc(handle(k)) + '</span>') + '</button>';
                }).join('') + '</div>' + busyLine() +
                    (ps.length ? ps.map(postHTML).join('') : empty('cam', '아직 게시물이 없어요', '오른쪽 위 ＋로 첫 게시물을 올려 보세요.'));
            } else if (page.p === 'prof') {
                var k = page.who, a = A(k), all = views(true), mine = all.filter(function (p) { return p.by === k; }).reverse(), ls = links(k);
                var pp = (P.length && first('profile', [k])) || {}, st = pp.stats, fo = own(k);
                var stat = function (kind, i, lb) {
                    var n = st ? st[i] : follows(k, kind).length;
                    return fo ? '<button type="button" data-follow="' + kind + '" data-fwho="' + esc(k) + '"><b>' + n + '</b>' + lb + '</button>' : '<span><b>' + (st ? n : '–') + '</b>' + lb + '</span>';
                };
                var tagged = all.filter(function (p) { return p.by !== k && (p.comments || []).some(function (c) { return c.by === k; }); }).reverse();
                var pics = mine.filter(isPhoto), texts = mine.filter(function (p) { return !isPhoto(p); });
                var tab = page.tab || (pics.length || !texts.length ? 'grid' : 'th');
                var show = tab === 'tag' ? tagged : tab === 'th' ? texts : pics;
                top.innerHTML = k === ME && !stack.length   // 내 프로필: ＋ · 아이디 ⌄ · ☰
                    ? '<span class="ik-side">' + hb('new', 'add', '새 게시물') + '</span>' + (opt.logoMenu ? '<button type="button" class="ik-title ik-me" data-top="logo">' + esc(handle(k)) + fi('down') + '</button>' : '<b class="ik-title">' + esc(handle(k)) + '</b>') + '<span class="ik-side r">' + hb('pmenu', 'menu', '메뉴') + '</span>'
                    : bk + '<b class="ik-title">' + esc(handle(k)) + '</b>' + hb('pmenu', 'more', '더 보기');
                list.innerHTML = '<div class="ik-prof"><div class="ik-prof-head">' + ring(k, 'huge', false) +
                    '<div class="ik-stats"><span><b>' + mine.length + '</b>게시물</span>' +
                    stat('followers', 0, '팔로워') + stat('following', 1, '팔로잉') + '</div></div>' +
                    '<b class="ik-name">' + esc(name(k)) + '</b>' + (a.category ? '<p class="ik-cat">' + esc(a.category) + '</p>' : '') + (a.bio ? '<p class="ik-bio">' + linkify(a.bio) + '</p>' : '') + (pp.by || '') +
                    (ls.length ? '<button type="button" class="ik-link" data-links="' + esc(k) + '">' + fi('link') + '<span><b>' + esc(ls[0].short) + '</b>' + (ls.length > 1 ? ' 외 링크 ' + (ls.length - 1) + '개' : '') + '</span></button>' : '') +
                    '<div class="ik-btns">' + (pp.buttons ? pp.buttons : !fo ? '<button type="button" data-share="' + esc(k) + '">프로필 공유</button>' : k === ME ? '<button type="button" data-edit="' + esc(k) + '">프로필 편집</button><button type="button" data-share="' + esc(k) + '">프로필 공유</button>' +
                        collect('topButtons').map(function (b) { return '<button type="button" class="ik-sq" data-pl="' + esc(b.id) + '" aria-label="' + esc(b.label) + '">' + fi(b.icon === 'addp' ? 'addpf' : b.icon) + '</button>'; }).join('')
                        : '<button type="button" data-edit="' + esc(k) + '">프로필 편집</button>' + (opt.onMessage ? '<button type="button" data-dm="' + esc(k) + '">메시지</button>' : '<button type="button" data-share="' + esc(k) + '">프로필 공유</button>')) + '</div></div>' + (pp.extra || '') +
                    '<div class="ik-tabs"><button type="button" data-ptab="grid" class="' + (tab === 'grid' ? 'on' : '') + '" aria-label="사진">' + fi('grid') + '</button>' +
                    '<button type="button" data-ptab="th" class="' + (tab === 'th' ? 'on' : '') + '" aria-label="글">' + fi('text') + '</button><button type="button" data-ptab="tag" class="' + (tab === 'tag' ? 'on' : '') + '" aria-label="댓글 단 게시물">' + fi('tag') + '</button></div>' +
                    (!show.length ? empty(tab === 'tag' ? 'tag' : tab === 'th' ? 'text' : 'cam', tab === 'tag' ? '댓글 단 게시물 없음' : tab === 'th' ? '글 없음' : '사진 없음', '')
                        : tab === 'th' ? show.map(postHTML).join('') : '<div class="ik-grid">' + show.map(tile).join('') + '</div>');
            } else if (page.p === 'feed') {
                var fps = page.ids.map(post).filter(Boolean);
                top.innerHTML = bk + '<span class="ik-title ik-title2">' + (page.who ? '<small>' + esc(handle(page.who)) + '</small><b>게시물</b>' : '<b>탐색</b>') + '</span><span class="ik-hb"></span>';
                list.innerHTML = fps.length ? fps.map(postHTML).join('') : empty('cam', '게시물이 없어요', '');
            } else if (page.p === 'follow') {
                top.innerHTML = bk + '<b class="ik-title">' + esc(handle(page.who)) + '</b><span class="ik-hb"></span>';
                list.innerHTML = followHTML();
            } else if (page.p === 'reels') {
                top.innerHTML = (stack.length ? bk : '') + '<b class="ik-logo">릴스</b>' + hb('new', 'plus', '새 게시물');
                list.innerHTML = reelsHTML();
            } else if (page.p === 'search') {
                top.innerHTML = (stack.length ? bk : '') + '<label class="ik-search">' + fi('search') + '<input type="search" placeholder="검색" enterkeyhint="search" value="' + esc(q) + '"></label>';
                list.innerHTML = searchHTML();
            } else if (page.p === 'act') {
                top.innerHTML = bk + '<b class="ik-title">알림</b><span class="ik-hb"></span>';
                list.innerHTML = actHTML();
                var e0 = events()[0]; if (e0 && e0.at > (data.actSeen || '')) { var seen = function (d) { d.actSeen = e0.at; }; seen(data); opt.storage.save(data, seen).catch(function () {}); }
            } else {
                top.innerHTML = bk + '<b class="ik-title">게시물</b><span class="ik-hb"></span>';
                list.innerHTML = postHTML(post(page.id));
            }
        }
        function pcard(p, cls) { return '<div class="ik-pcard ' + (cls || '') + '"><span class="ik-pcard-ic">' + fi('cam') + '</span><p>' + esc(p.pic) + '</p></div>'; }
        function isPhoto(p) { return !!(p.img || p.pic || p.fimg); }
        function empty(ic, b, s) { return '<div class="ik-empty"><span class="ik-empty-ic">' + fi(ic) + '</span><b>' + esc(b) + '</b>' + (s ? '<small>' + esc(s) + '</small>' : '') + '</div>'; }
        function tile(p) {
            var inner = p.img || p.fimg ? media(p) : p.pic ? pcard({ pic: clip(p.pic, 60) }, 'sm') : '<span class="ik-tile-tx">' + esc(clip(p.text, 80)) + '</span>';
            return '<button type="button" class="ik-tile" data-post="' + esc(p.id) + '">' + inner + (many(p) ? '<b class="ik-tmulti" aria-label="사진 여러 장"><svg viewBox="0 0 24 24"><rect x="7" y="3" width="14" height="14" rx="3" fill="currentColor"/><path d="M4 7v11a3 3 0 0 0 3 3h11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></b>' : '') + ((p.comments || []).length ? '<i>' + fi('comment') + p.comments.length + '</i>' : '') + '</button>';
        }
        // 글만 올린 게시물: 스레드처럼 (사진 칸 없이 프로필 옆에 글 · 아래 반응)
        function threadHTML(p) {
            var lk = likes(p), on = lk.indexOf(ME) >= 0, cm = p.comments || [];
            var long = p.text.length > 280 || (p.text.match(/\n/g) || []).length > 7, open = more[p.id];
            var meta = [cm.length ? '<button type="button" data-cm="' + esc(p.id) + '">답글 ' + cm.length + '개</button>' : '', lk.length ? '<span>좋아요 ' + lk.length + '개</span>' : ''].filter(Boolean).join('<i>·</i>');
            return '<article class="ik-post ik-th" data-pid="' + esc(p.id) + '"><div class="ik-th-side">' + ring(p.by, 'sm', true) + '</div><div class="ik-th-main">' +
                '<header><b data-prof="' + esc(p.by) + '">' + esc(handle(p.by)) + '</b><time>' + short(p.at) + '</time><button type="button" class="ik-more" data-more="' + esc(p.id) + '" aria-label="더 보기">' + fi('more') + '</button></header>' +
                '<p class="ik-th-tx' + (long && !open ? ' cut' : '') + '" data-like="' + esc(p.id) + '">' + linkify(p.text) + '</p>' + trHtml(p.text, long && !open) + (long && !open ? '<button type="button" class="ik-moretx" data-moretx="' + esc(p.id) + '">더 보기</button>' : '') +
                '<div class="ik-act"><button type="button" class="ik-heart' + (on ? ' on' : '') + '" data-heart="' + esc(p.id) + '" aria-label="좋아요">' + fi('heart') + '</button>' +
                '<button type="button" data-cm="' + esc(p.id) + '" aria-label="답글">' + fi('comment') + '</button>' +
                '<button type="button" data-sendp="' + esc(p.id) + '" aria-label="공유">' + fi('send') + '</button>' +
                '<button type="button" class="ik-save' + ((p.saved || []).indexOf(ME) >= 0 ? ' on' : '') + '" data-save="' + esc(p.id) + '" aria-label="저장">' + fi('save') + '</button></div>' +
                (meta ? '<p class="ik-th-meta">' + meta + '</p>' : '') + '</div></article>';
        }
        function postHTML(p) {
            if (!isPhoto(p)) return threadHTML(p);
            var lk = likes(p), on = lk.indexOf(ME) >= 0, cm = p.comments || [];
            var orig = page && (page.p === 'post' || page.p === 'feed') && (p.img || p.fimg);      // 게시물 화면: 원본 비율
            var pic = '<div class="ik-pic' + (orig ? ' orig' : '') + (many(p) ? ' car' : '') + '" data-like="' + esc(p.id) + '">' + (many(p) ? carousel(p) : p.img || p.fimg ? media(p) : pcard(p)) + '</div>';
            var who = '';
            if (lk.length) {
                var first = on && lk.length > 1 ? lk.filter(function (x) { return x !== ME; })[0] : lk[0];
                who = '<p class="ik-likes"><span class="ik-lkav">' + lk.slice(0, 3).map(function (k) { return av(k, 'xs'); }).join('') + '</span><span><b data-prof="' + esc(first) + '">' + esc(handle(first)) + '</b>님' + (lk.length > 1 ? ' 외 <b>' + (lk.length - 1) + '명</b>이' : '이') + ' 좋아합니다</span></p>';
            }
            var cap = '';
            if (p.text) {
                var long = p.text.length > 90 || (p.text.match(/\n/g) || []).length > 1, open = more[p.id];
                cap = '<p class="ik-cap' + (long && !open ? ' cut' : '') + '"><b data-prof="' + esc(p.by) + '">' + esc(handle(p.by)) + '</b> ' + linkify(p.text) + '</p>' + (long && !open ? '<button type="button" class="ik-moretx" data-moretx="' + esc(p.id) + '">더 보기</button>' : '') + trHtml(p.text, long && !open);
            }
            return '<article class="ik-post" data-pid="' + esc(p.id) + '">' +
                '<header>' + ring(p.by, 'sm', true) + '<b data-prof="' + esc(p.by) + '">' + esc(handle(p.by)) + '</b><button type="button" class="ik-more" data-more="' + esc(p.id) + '" aria-label="더 보기">' + fi('more') + '</button></header>' + pic +
                '<div class="ik-act"><button type="button" class="ik-heart' + (on ? ' on' : '') + '" data-heart="' + esc(p.id) + '" aria-label="좋아요">' + fi('heart') + (lk.length ? '<span>' + lk.length + '</span>' : '') + '</button>' +
                '<button type="button" data-cm="' + esc(p.id) + '" aria-label="댓글">' + fi('comment') + (cm.length ? '<span>' + cm.length + '</span>' : '') + '</button>' +
                '<button type="button" data-sendp="' + esc(p.id) + '" aria-label="공유">' + fi('send') + '</button>' +
                '<button type="button" class="ik-save' + ((p.saved || []).indexOf(ME) >= 0 ? ' on' : '') + '" data-save="' + esc(p.id) + '" aria-label="저장">' + fi('save') + '</button></div>' +
                who + cap + (cm.length > 2 ? '<button type="button" class="ik-allc" data-cm="' + esc(p.id) + '">댓글 ' + cm.length + '개 모두 보기</button>' : '') +
                cm.slice(-2).map(function (c) { return '<p class="ik-cprev" data-cm="' + esc(p.id) + '"><b data-prof="' + esc(c.by) + '">' + esc(handle(c.by)) + '</b> ' + linkify(c.text) + '</p>' + trHtml(c.text, true); }).join('') +
                '<button type="button" class="ik-addc" data-cm="' + esc(p.id) + '">' + av(ME, 'xs') + '<span>댓글 달기…</span></button><p class="ik-time">' + when(p.at) + '</p></article>';
        }

        // ---------- 댓글 창
        function refreshComments() { if (cmPid && layer.querySelector('.ik-sheet:not(.out)')) comments(cmPid, true); }
        trCb.push(function () { if (!root.isConnected) return; render(); refreshComments(); });
        if (opt.translate) trHook = function (t, k) { return opt.translate(t, k, (data && data.tr) || {}); };
        function comments(pid, keep) {
            var p = post(pid); if (!p) return;
            var ta0 = layer.querySelector('#ikCmIn'); if (keep && ta0) draft = ta0.value;
            var cm = p.comments || [], byId = {};
            cm.forEach(function (c) { byId[c.id] = c; });
            var rootOf = function (c) { var n = 0; while (c.to && byId[c.to] && n++ < 50) c = byId[c.to]; return c; };     // 답글의 답글도 맨 위 댓글 밑에
            var one = function (c, sub) {
                return '<div class="ik-c' + (sub ? ' sub' : '') + (cOpen[c.id] ? ' x' : '') + '" data-cid="' + esc(c.id) + '">' + av(c.by, 'sm') + '<div class="ik-c-b"><p class="ik-c-h"><b data-prof="' + esc(c.by) + '">' + esc(handle(c.by)) + '</b><span>' + when(c.at) + '</span></p>' +
                    '<p class="ik-c-t">' + (sub && c.to && byId[c.to] && byId[c.to].by !== c.by && ats(c.text)[0] !== String(handle(byId[c.to].by)).toLowerCase() ? '<a class="ik-at" data-at="' + esc(String(handle(byId[c.to].by)).toLowerCase()) + '">@' + esc(handle(byId[c.to].by)) + '</a> ' : '') + linkify(c.text) + '</p>' + trHtml(c.text) +
                    '<button type="button" data-rep="' + esc(c.id) + '">답글 달기</button>' +
                    (own(c.by) && (!p.fr || c.by === ME) ? '<span class="ik-c-x"><button type="button" data-cedit="' + esc(c.id) + '">수정</button><button type="button" data-cdel="' + esc(c.id) + '">삭제</button></span>' : '') + '</div></div>';
            };
            var rows = [];
            if (p.text && (p.img || p.fimg)) rows.push('<div class="ik-c cap">' + av(p.by, 'sm') + '<div class="ik-c-b"><p class="ik-c-h"><b>' + esc(handle(p.by)) + '</b><span>' + when(p.at) + '</span></p><p class="ik-c-t">' + linkify(p.text) + '</p>' + trHtml(p.text) + '</div></div>');
            // 답글은 그 댓글 밑에 그대로 · 그 안에서는 늦게 단 게 아래로 (시각은 글자 말고 진짜 시각으로: 사이트 …Z · 시온 …+09:00)
            var tm = function (c) { var t = Date.parse(c.at); return isNaN(t) ? 0 : t; };
            var late = cm.map(function (c, i) { return [c, i]; }).sort(function (a, b) { return tm(a[0]) - tm(b[0]) || a[1] - b[1]; }).map(function (x) { return x[0]; });
            cm.filter(function (c) { return rootOf(c) === c; }).forEach(function (c) {
                rows.push(one(c)); late.forEach(function (k) { if (k !== c && rootOf(k) === c) rows.push(one(k, true)); });
            });
            var rep = reply && byId[reply];
            var html = '<div class="ik-cl">' + (rows.length ? rows.join('') : '<p class="ik-none"><b>아직 댓글이 없습니다</b>대화를 시작하세요.</p>') +
                (busy ? '<div class="ik-c typing"><span class="ik-dots"><i></i><i></i><i></i></span></div>' : '') + '</div>' +
                (rep ? '<div class="ik-to">' + esc(handle(rep.by)) + '님에게 남기는 답글<button type="button" data-unrep="1" aria-label="취소">✕</button></div>' : '') +
                '<div class="ik-cin">' + av(ME, 'sm') + '<textarea id="ikCmIn" rows="1" placeholder="' + esc(rep ? handle(rep.by) + '님에게 답글 남기기…' : handle(p.by) + '님에게 댓글 추가…') + '">' + esc(draft) + '</textarea><button type="button" data-cgo="1">게시</button></div>';
            var body = keep && layer.querySelector('.ik-sheet:not(.out) .ik-sheet-body');
            if (body) body.innerHTML = html; else body = sheet('댓글', html, 'tall');
            cmPid = pid;
            var l = body.querySelector('.ik-cl'); l.scrollTop = l.scrollHeight;
            var ta = body.querySelector('#ikCmIn');
            ta.oninput = function () { grow(ta); draft = ta.value; };
            ta.onkeydown = function (e) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); addMyComment(pid, ta.value); } };
            body.onclick = function (e) {
                var b;
                if (e.target.closest('[data-cgo]')) return addMyComment(pid, ta.value);
                if (e.target.closest('[data-unrep]')) { reply = null; return comments(pid, true); }
                if ((b = e.target.closest('[data-at]'))) {   // @아이디 → 댓글 닫고 그 프로필
                    var h1 = b.dataset.at, k1 = keys().concat(fkeys()).filter(function (k) { return String(handle(k)).toLowerCase() === h1; })[0];
                    if (k1) { closeSheet(true); go({ p: 'prof', who: k1 }); } return;
                }
                if ((b = e.target.closest('[data-rep]'))) { reply = b.dataset.rep; comments(pid, true); return body.querySelector('#ikCmIn').focus(); }
                if ((b = e.target.closest('[data-cedit]'))) {          // 댓글 고치기 (두 번 눌러야 보임)
                    var eid = b.dataset.cedit, ec = (p.comments || []).filter(function (z) { return z.id === eid; })[0]; if (!ec) return;
                    return ask('댓글 수정', '완료', false, ec.text || '').then(function (v) {
                        v = v == null ? '' : v.trim(); if (!v || v === ec.text) return;
                        var fix = function (a) { (a || []).forEach(function (z) { if (z.id === eid) { z.text = v.slice(0, 500); z.edited = stamp(); } }); };
                        if (p.fr) { editFr(p, function (a) { fix(a.comments); }); return refreshComments(); }
                        save(function (d) { d.posts.forEach(function (q) { if (q.id === pid) fix(q.comments); }); }); refreshComments();
                    });
                }
                if ((b = e.target.closest('[data-cdel]'))) {
                    var id = b.dataset.cdel, cut = function (a) { return (a || []).filter(function (z) { return z.id !== id && z.to !== id; }); };
                    if (p.fr) return editFr(p, function (a) { a.comments = cut(a.comments); });
                    return save(function (d) { d.posts.forEach(function (q) { if (q.id === pid) q.comments = (q.comments || []).filter(function (z) { return z.id !== id && z.to !== id; }); }); }); }
                if ((b = e.target.closest('[data-prof]'))) { closeSheet(); go({ p: 'prof', who: b.dataset.prof }); return; }
                if ((b = e.target.closest('.ik-c[data-cid]')) && !e.target.closest('button, a')) {      // 댓글 두 번 누르기 → 수정 · 삭제
                    var now = Date.now(), cid = b.dataset.cid;
                    if (cTap && cTap[0] === cid && now - cTap[1] < 400) { cTap = null; cOpen[cid] = !cOpen[cid]; b.classList.toggle('x', !!cOpen[cid]); }
                    else cTap = [cid, now];
                }
            };
            call('afterRender', [body]);
            if (!keep && !matchMedia('(pointer: coarse)').matches) setTimeout(function () { ta.focus(); }, 250);     // 폰은 자판 없이 반만 열림 (인스타처럼)
        }
        function addMyComment(pid, v) {
            v = String(v || '').trim(); if (!v) return;
            var c = { id: uid('c'), by: ME, text: v.slice(0, 500), at: stamp() };
            if (reply) c.to = reply;
            reply = null; draft = '';
            var ta = layer.querySelector('#ikCmIn'); if (ta) ta.value = '';
            var fp = post(pid);
            if (fp && fp.fr) { editFr(fp, function (a) { (a.comments = a.comments || []).push(c); }); return refreshComments(); }      // 친구 게시물
            save(function (d) { d.posts.forEach(function (p) { if (p.id === pid) (p.comments = p.comments || []).push(c); }); });
            refreshComments();
            hook(opt.ai.onComment, '보는 중…', [clone(post(pid)), clone(c)]);
        }

        // ---------- 새 게시물 · 프로필 편집
        function newPost() {
            var files = [], body = sheet('새 게시물', '<div class="ik-new"><div class="ik-newcap">' + av(ME, 'sm') + '<textarea rows="3" maxlength="2200" placeholder="문구를 작성하세요…"></textarea></div>' +
                '<button type="button" class="ik-pick">' + fi('cam') + '<span>사진 고르기 (여러 장 · 없어도 돼요)</span></button><input type="file" accept="image/*" multiple hidden><button type="button" class="ik-pri">공유</button></div>', 'tall');
            var pick = body.querySelector('.ik-pick'), inp = body.querySelector('input'), go1 = body.querySelector('.ik-pri');
            pick.onclick = function () { inp.click(); };
            inp.onchange = function () {   // 여러 장 고르면 옆으로 미리보기 (최대 10장)
                files = Array.prototype.slice.call(inp.files || []).slice(0, 10); if (!files.length) return;
                pick.innerHTML = files.length > 1 ? '<span class="ik-pstrip">' + files.map(function (f) { return '<img src="' + URL.createObjectURL(f) + '" alt="">'; }).join('') + '</span><b class="ik-pcount">' + files.length + '장</b>' : '<img src="' + URL.createObjectURL(files[0]) + '" alt="">';
                pick.classList.add('has'); pick.classList.toggle('multi', files.length > 1);
            };
            go1.onclick = async function () {
                var cap = body.querySelector('textarea').value.trim(); if (!cap && !files.length) return toast('사진이나 글을 넣어 주세요');
                go1.disabled = true; go1.textContent = files.length ? '사진 올리는 중…' : '올리는 중…';
                var p = { id: uid('p'), by: ME, at: stamp(), text: cap.slice(0, 2200), likes: [], comments: [] };
                if (files.length) {
                    var up = [];
                    try { for (var i = 0; i < files.length; i++) { if (files.length > 1) go1.textContent = '사진 올리는 중… ' + (i + 1) + '/' + files.length; up.push(await opt.uploadImage(files[i])); } }
                    catch (e) { go1.disabled = false; go1.textContent = '공유'; return toast('사진을 올리지 못했어요'); }
                    p.img = up[0]; if (up.length > 1) p.imgs = up;
                }
                closeSheet(); page = null; stack = []; tabKey = 'home';
                await save(function (d) { d.posts.push(p); });
                list.scrollTop = 0;
                hook(opt.ai.onPost, '보는 중…', [clone(p)]);
            };
        }
        // 게시물 고치기: 글 · 사진 바꾸기/빼기 · (AI 사진) 사진 설명 · 다시 만들기
        function editPost(pid) {
            var po = post(pid); if (!po) return;
            var file = null, img = po.img || '', canRe = !!(opt.ai.onReroll && (po.pic || po.by !== ME));
            var prev = function () { return file ? '<img src="' + URL.createObjectURL(file) + '" alt="">' : img ? '<img src="' + esc(opt.src(img)) + '" data-src="' + esc(img) + '" alt="">' : fi('cam') + '<span>사진 넣기</span>'; };
            var body = sheet('게시물 수정', '<div class="ik-new"><div class="ik-newcap">' + av(po.by, 'sm') + '<textarea data-e="text" rows="3" maxlength="2200" placeholder="문구">' + esc(po.text || '') + '</textarea></div>' +
                '<button type="button" class="ik-pick' + (img ? ' has' : '') + '" data-epick="1">' + prev() + '</button><input type="file" accept="image/*" hidden>' +
                '<div class="ik-ebtns">' + (img ? '<button type="button" data-eclr="1">사진 빼기</button>' : '') + (canRe ? '<button type="button" data-ere="1">' + fi('spark') + '사진 다시 만들기</button>' : '') + '</div>' +
                (canRe ? '<label class="ik-row"><span>사진 설명 (다시 만들 때 이대로 그려요)</span><textarea data-e="pic" rows="3" maxlength="400" placeholder="무엇을 찍은 사진인지">' + esc(po.pic || '') + '</textarea></label>' : '') +
                '<button type="button" class="ik-pri" data-edone="1">완료</button></div>', 'tall');
            var inp = body.querySelector('input[type=file]'), pick = body.querySelector('.ik-pick');
            inp.onchange = function () { file = inp.files[0] || null; if (file) { pick.innerHTML = prev(); pick.classList.add('has'); } };
            body.onclick = async function (e) {
                if (e.target.closest('[data-epick]')) return inp.click();
                if (e.target.closest('[data-eclr]')) { file = null; img = ''; pick.innerHTML = prev(); pick.classList.remove('has'); e.target.closest('[data-eclr]').remove(); return; }
                var re = e.target.closest('[data-ere]'), b = e.target.closest('[data-edone]'); if (!re && !b) return;
                (re || b).disabled = true;
                if (file) { try { img = await opt.uploadImage(file); file = null; } catch (x) { (re || b).disabled = false; return toast('사진을 올리지 못했어요'); } }
                var tx = body.querySelector('[data-e=text]').value.trim().slice(0, 2200), pe = body.querySelector('[data-e=pic]'), pc = pe ? pe.value.trim().slice(0, 400) : null;
                closeSheet();
                await save(function (d) { d.posts.forEach(function (y) {
                    if (y.id !== pid) return; y.text = tx; if (img !== y.img) delete y.imgs; if (img) y.img = img; else delete y.img;   // 사진을 바꾸거나 빼면 여러 장도 같이
                    if (pc != null) { if (pc) y.pic = pc; else delete y.pic; }
                }); });
                if (re) hook(opt.ai.onReroll, '사진 다시 만드는 중…', [clone(post(pid))]);
                else toast('고쳤어요');
            };
        }
        function editProfile(k) {
            var a = A(k), photo = a.photo || '', file = null;
            var f = function (id, label, v, ph, area) {
                return '<label class="ik-row"><span>' + label + '</span>' + (area ? '<textarea data-f="' + id + '" rows="3" maxlength="' + (id === 'links' ? 400 : 150) + '" placeholder="' + esc(ph) + '">' + esc(v || '') + '</textarea>'
                    : '<input data-f="' + id + '" value="' + esc(v || '') + '" placeholder="' + esc(ph) + '" maxlength="40">') + '</label>';
            };
            var body = sheet('프로필 편집', '<div class="ik-edit"><div class="ik-edit-av"><span class="ik-avbox">' + av(k, 'huge') + '</span><button type="button" data-av="1">사진 수정</button>' +
                '<button type="button" data-avclr="1" class="sub">기본 사진으로</button><input type="file" accept="image/*" hidden></div>' +
                f('name', '이름', a.name, name(k)) + f('handle', '사용자 이름', a.handle, handle(k)) + f('bio', '소개', a.bio, '소개를 써 보세요', true) +
                f('category', '카테고리', a.category, '예: 사진가 · 대학생') + f('links', '링크 (한 줄에 하나: 이름 주소)', a.links, '블로그 blog.example.com', true) +
                '<button type="button" class="ik-pri" data-done="1">완료</button></div>', 'tall');
            var inp = body.querySelector('input[type=file]');
            body.onclick = async function (e) {
                if (e.target.closest('[data-av]')) return inp.click();
                if (e.target.closest('[data-avclr]')) { photo = ''; file = null; body.querySelector('.ik-avbox').innerHTML = '<span class="ik-av ik-av-l huge">' + esc(initial(k)) + '</span>'; return; }
                var b = e.target.closest('[data-done]'); if (!b) return;
                b.disabled = true;
                if (file) { try { photo = await opt.uploadImage(file); } catch (x) { b.disabled = false; return toast('사진을 올리지 못했어요'); } }
                var v = { photo: photo };
                body.querySelectorAll('[data-f]').forEach(function (x) { v[x.dataset.f] = x.value.trim(); });
                v.handle = v.handle.replace(/\s+/g, '');
                closeSheet();
                save(function (d) { d.accounts[k] = Object.assign({}, d.accounts[k] || {}, v); });
                toast('프로필을 바꿨어요');
            };
            inp.onchange = function () { file = inp.files[0] || null; if (file) body.querySelector('.ik-avbox').innerHTML = '<img class="ik-av huge" src="' + URL.createObjectURL(file) + '" alt="">'; };
        }

        // ---------- 알림 (남이 내 게시물에 좋아요 · 댓글, 내 댓글에 답글)
        function events() {
            var out = collect('events');
            views(true).forEach(function (p) {
                var mine = p.by === ME, myC = {};
                (p.comments || []).forEach(function (c) { if (c.by === ME) myC[c.id] = 1; });
                if (mine && !p.fr) Object.keys(p.likeAt || {}).forEach(function (k) { if (k !== ME) out.push({ t: 'like', p: p, who: k, at: p.likeAt[k] }); });
                (p.comments || []).forEach(function (c) {
                    if (c.by === ME) return;
                    if (c.to && myC[c.to]) out.push({ t: 'reply', p: p, who: c.by, at: c.at, text: c.text });
                    else if (mine && !p.fr) out.push({ t: 'cm', p: p, who: c.by, at: c.at, text: c.text });
                });
            });
            return out.filter(function (e) { return e && e.at; }).sort(function (a, b) { return a.at < b.at ? 1 : -1; });
        }
        function actNew() { var e = events()[0]; return !!(e && e.at > (data.actSeen || '')); }
        function actHTML() {
            var ev = events(), seen = data.actSeen || '', now = Date.now();
            if (!ev.length) return empty('heart', '아직 알림이 없어요', '누가 내 게시물에 좋아요나 댓글을 남기면 여기 보여요.');
            var groups = [['오늘', []], ['이번 주', []], ['이전 활동', []]];
            ev.slice(0, 80).forEach(function (e) { var d = (now - new Date(e.at)) / 864e5; groups[d < 1 ? 0 : d < 7 ? 1 : 2][1].push(e); });
            return '<div class="ik-act-l">' + groups.filter(function (g) { return g[1].length; }).map(function (g) {
                return '<h3>' + g[0] + '</h3>' + g[1].map(function (e) {
                    var th = !e.p ? '' : e.p.img || e.p.fimg ? media(e.p) : e.p.pic ? pcard({ pic: '' }, 'sm') : '<span>' + esc(clip(e.p.text, 24)) + '</span>';
                    var txt = e.msg || (e.t === 'like' ? '님이 회원님의 게시물을 좋아합니다.' : e.t === 'reply' ? '님이 회원님의 댓글에 답글을 남겼어요: ' + clip(e.text, 60) : '님이 댓글을 남겼어요: ' + clip(e.text, 60));
                    var who = e.who ? '<span class="ik-aav" data-prof="' + esc(e.who) + '">' + av(e.who) + '</span>' : '<span class="ik-aav"><span class="ik-av ik-av-l">' + esc(String(e.whoName || '?').replace(/^@/, '').charAt(0)) + '</span></span>';
                    return '<div class="ik-arow' + (e.at > seen ? ' new' : '') + '"' + (e.p ? ' data-post="' + esc(e.p.id) + '"' : '') + '>' + who + '<p><b>' + esc(e.who ? handle(e.who) : e.whoName || '') + '</b>' + esc(txt) + ' <span>' + short(e.at) + '</span></p>' +
                        (e.right ? e.right : th ? '<span class="ik-ath">' + th + '</span>' : '') + '</div>';
                }).join('');
            }).join('') + '</div>';
        }

        // ---------- 누르기
        top.addEventListener('click', function (e) {
            var b = e.target.closest('[data-top]'); if (!b) return;
            var t = b.dataset.top;
            if (t === 'back') return back();
            if (t === 'exit') return opt.onExit && opt.onExit();
            if (t === 'act') return go({ p: 'act' });
            if (t === 'logo') return opt.logoMenu && menu(b, opt.logoMenu());
            if (t === 'new') return newPost();
            if (t === 'ask') return hook(opt.ai.onAskPost, '게시물 올리는 중…', []);
            if (t.indexOf('pl:') === 0) { var id = t.slice(3); P.some(function (x) { return x.onTop && x.onTop(id); }); return; }
            if (t === 'pmenu') {
                var k = page.who;
                if (k === ME && P.some(function (pl) { return pl.settings && (pl.settings(), true); })) return;   // 내 프로필 ☰ → 설정 (플러그인)
                menu(b, (own(k) ? [['프로필 편집', function () { editProfile(k); }]] : []).concat([['프로필 정보 복사', function () { copy(name(k) + ' (@' + handle(k) + ')' + (A(k).bio ? '\n' + A(k).bio : '')); }]]));
            }
        });
        list.addEventListener('click', function (e) {
            var t = e.target, x;
            if (P.some(function (pl) { try { return pl.onClick && pl.onClick(t); } catch (er) { console.error(er); return false; } })) return;
            if ((x = t.closest('[data-pl]'))) { var pid0 = x.dataset.pl; P.some(function (pl) { return pl.onTop && pl.onTop(pid0); }); return; }   // 프로필 줄의 친구 추가 등
            if ((x = t.closest('[data-at]'))) {   // @아이디 → 그 프로필 (아는 계정만)
                var h0 = x.dataset.at, hit = keys().concat(fkeys()).filter(function (k) { return String(handle(k)).toLowerCase() === h0; })[0];
                if (hit) go({ p: 'prof', who: hit }); return;
            }
            if ((x = t.closest('[data-new]'))) { e.stopPropagation(); return newPost(); }
            if ((x = t.closest('[data-heart]'))) { var p = post(x.dataset.heart); if (p) likeIt(p, likes(p).indexOf(ME) < 0); return; }
            if ((x = t.closest('[data-like]'))) {               // 사진 두 번 누르면 좋아요
                if (Date.now() - tap < 350) {
                    tap = 0; var q = post(x.dataset.like); if (q && likes(q).indexOf(ME) < 0) likeIt(q, true);
                    var pic = /ik-(pic|reel)\b/.test(x.className) ? x : null; if (pic) pic.insertAdjacentHTML('beforeend', '<i class="ik-pop">' + fi('heart') + '</i>');
                    return;
                }
                tap = Date.now(); return;
            }
            if ((x = t.closest('[data-follow]'))) return go({ p: 'follow', who: x.dataset.fwho, tab: x.dataset.follow });
            if ((x = t.closest('[data-ftab]'))) {          // 팔로워 ↔ 팔로잉: 밑줄이 미끄러지고 목록만 바뀜
                if (page.tab === x.dataset.ftab) return;
                page.tab = x.dataset.ftab;
                var ft = list.querySelector('.ik-ftabs'); ft.style.setProperty('--fi', page.tab === 'followers' ? 0 : 1);
                ft.querySelectorAll('[data-ftab]').forEach(function (b) { b.classList.toggle('on', b === x); });
                var fl = list.querySelector('.ik-flist'); fl.innerHTML = followRows(page.who, page.tab, page.q);
                fl.classList.remove('in-fade'); void fl.offsetWidth; fl.classList.add('in-fade');
                return;
            }
            if ((x = t.closest('[data-fmore]'))) {
                var fk = x.dataset.fmore;
                return menu(x, [['프로필 보기', function () { go({ p: 'prof', who: fk }); }], ['프로필 정보 복사', function () { copy(name(fk) + ' (@' + handle(fk) + ')' + (A(fk).bio ? '\n' + A(fk).bio : '')); }]]);
            }
            if (t.closest('.ik-fsearch')) return;
            if ((x = t.closest('[data-dm]'))) return opt.onMessage && opt.onMessage(x.dataset.dm);
            if ((x = t.closest('[data-edit]'))) return editProfile(x.dataset.edit);
            if ((x = t.closest('[data-cm]'))) { reply = null; return comments(x.dataset.cm); }
            if ((x = t.closest('[data-save]'))) {
                var id = x.dataset.save, sp = post(id);
                if (sp && sp.fr) return editFr(sp, function (a) { a.saved = !a.saved; });
                return save(function (d) { d.posts.forEach(function (y) { if (y.id === id) { var s = (y.saved || []).filter(function (k) { return k !== ME; }); if (s.length === (y.saved || []).length) s.push(ME); y.saved = s; } }); }); }
            if ((x = t.closest('[data-sendp]'))) { var pp = post(x.dataset.sendp); if (pp) shareMenu(x, pp); return; }
            if ((x = t.closest('[data-moretx]'))) { more[x.dataset.moretx] = 1; return render(); }
            if ((x = t.closest('[data-prof]'))) { var k = x.dataset.prof; if (!page || page.p !== 'prof' || page.who !== k) go({ p: 'prof', who: k }); return; }
            if ((x = t.closest('.ik-tile[data-post]'))) return openFeed(x);
            if ((x = t.closest('[data-post]'))) return go({ p: 'post', id: x.dataset.post });
            if ((x = t.closest('[data-ptab]'))) { page.tab = x.dataset.ptab; return render(); }
            if ((x = t.closest('[data-share]'))) { var k2 = x.dataset.share, tx = name(k2) + ' (@' + handle(k2) + ')' + (A(k2).bio ? '\n' + A(k2).bio : ''); if (navigator.share) navigator.share({ text: tx }).catch(function () {}); else copy(tx); return; }
            if ((x = t.closest('[data-links]'))) {
                sheet('링크', '<div class="ik-ll">' + links(x.dataset.links).map(function (l) {
                    return '<a href="' + esc(l.url) + '" target="_blank" rel="noopener"><span class="ik-lic">' + fi('link') + '</span><span><b>' + esc(l.title || l.short) + '</b>' + (l.title ? '<small>' + esc(l.short) + '</small>' : '') + '</span></a>';
                }).join('') + '</div>');
                return;
            }
            if ((x = t.closest('[data-more]'))) {
                var pid = x.dataset.more, po = post(pid); if (!po) return;
                var it = [];
                if (po.text) it.push(['글 복사', function () { copy(po.text); }]);
                if (own(po.by) && !po.fr) it.push(['수정', function () { editPost(pid); }]);
                if (!po.fr) it.push(['삭제', function () {
                    ask('게시물을 삭제할까요? 댓글도 같이 지워져요.', '삭제', true).then(function (ok) {
                        if (!ok) return; if (page && page.p === 'post' && page.id === pid) back();
                        save(function (d) { d.posts = d.posts.filter(function (y) { return y.id !== pid; }); });
                    });
                }, true]);
                menu(x, it);
            }
        });

        function likeIt(p, on) {
            if (!p.fr) return api.like(p.id, ME, on);
            editFr(p, function (a) { a.likes = (a.likes || []).filter(function (k) { return k !== ME; }); if (on) a.likes.push(ME); });
        }

        // ---------- 바깥에서 쓰는 함수 (AI 반응 · 다른 기능과 연결)
        var api = {
            openDM: openDM, closeDM: closeDM,
            data: function () { return clone(data); },
            account: function (k) { return A(k); },
            me: function () { return ME; },
            render: render,
            toast: toast,
            run: function (fn, label) { return hook(fn, label, []); },   // 나중에 부르는 반응도 '보는 중…' 표시
            setAccount: function (k, v) { return save(function (d) { d.accounts[k] = Object.assign({}, d.accounts[k] || {}, v); }); },
            addPost: function (p) {          // { by, text, img }  → 만든 게시물
                var n = { id: p.id || uid('p'), by: p.by, at: p.at || stamp(), text: String(p.text || '').slice(0, 2200), likes: [], comments: [] };
                if (p.img) n.img = p.img;
                return save(function (d) { d.posts.push(n); }).then(function () { return n; });
            },
            addComment: function (pid, c) {  // { by, text, to? }  to = 답글 달 댓글 id
                var n = { id: c.id || uid('c'), by: c.by, text: String(c.text || '').slice(0, 500), at: c.at || stamp() };
                if (c.to) n.to = c.to;
                return save(function (d) { d.posts.forEach(function (p) { if (p.id === pid) (p.comments = p.comments || []).push(n); }); }).then(function () { refreshComments(); return n; });
            },
            like: function (pid, by, on) {
                return save(function (d) {
                    d.posts.forEach(function (p) {
                        if (p.id !== pid) return;
                        p.likes = (p.likes || []).filter(function (k) { return k !== by; }); p.likeAt = p.likeAt || {};
                        if (on !== false) { p.likes.push(by); p.likeAt[by] = stamp(); } else delete p.likeAt[by];
                    });
                });
            },
            posts: function () { return views(true); },          // 화면에 보이는 그대로 (친구 게시물 포함)
            post: function (id) { return post(id); },
            removePost: function (pid) { return save(function (d) { d.posts = d.posts.filter(function (y) { return y.id !== pid; }); }); },
            setBusy: function (on, text) { busy = on ? 1 : 0; busyText = text || ''; render(); refreshComments(); },
            open: function (p) { page = null; stack = []; tabKey = 'home'; if (p) go(p); else render(); },   // open({p:'prof', who:'me'}) · open({p:'post', id}) · open({p:'act'})
            reload: function () { return opt.storage.load().then(function (d) { setData(d); render(); refreshComments(); }); },
            setData: function (d) { setData(clone(d)); render(); refreshComments(); }
        };
        function setData(d) {
            vc = {};
            data = d && typeof d === 'object' ? d : {};
            data.posts = Array.isArray(data.posts) ? data.posts : [];
            data.accounts = data.accounts && typeof data.accounts === 'object' ? data.accounts : {};
        }
        // ---------- 끼우는 기능 (plugins): opt.plugins = [function (H) { return { 훅… } }]
        //   훅: onReady · onSave · afterRender(root) · topButtons() · onTop(id) · account(k) · avatar(k, cls) · img(p) · posts(every)
        //       mergeOwn(v) · edit(p, fn) · storyKeys() · profile(k) · events() · onClick(target)
        //   기능이 데려온 남의 계정 키는 'f.…' 로 시작 · 기능의 저장 칸은 data.ff (H.save 로 저장)
        var PKEYS = ['ff'];
        var H = {
            me: ME, opt: opt, root: root, api: api,
            esc: esc, fi: fi, av: av, name: name, handle: handle, stamp: stamp,
            toast: toast, sheet: sheet, closeSheet: closeSheet, menu: menu, ask: ask, copy: copy, hook: hook, render: render,
            data: function () { return data; },                 // 지금 기록 (그대로 고쳐도 됨 → H.save 로 저장)
            posts: function () { return data.posts; },          // 내 기록의 게시물만
            own: own,
            ownKeys: function () { return keys(); },
            save: function (fn) {        // 저장소 최신본에 다시 얹을 때는 기능 칸만 지금 것으로
                return save(function (d) {
                    if (d === data) return fn(d);
                    PKEYS.forEach(function (k) { if (data[k] !== undefined) d[k] = clone(data[k]); });
                });
            }
        };
        function call(n, args) { P.forEach(function (x) { if (typeof x[n] === 'function') try { x[n].apply(null, args || []); } catch (e) { console.error(e); } }); }
        function first(n, args) { for (var i = 0; i < P.length; i++) if (typeof P[i][n] === 'function') { try { var v = P[i][n].apply(null, args || []); if (v != null && v !== '') return v; } catch (e) { console.error(e); } } return null; }
        function collect(n) { var o = []; P.forEach(function (x) { if (typeof x[n] === 'function') try { o = o.concat(x[n]() || []); } catch (e) { console.error(e); } }); return o; }
        function fkeys() { var seen = {}; return collect('storyKeys').filter(function (k) { return !seen[k] && (seen[k] = 1); }); }

        setData(null);
        P = (opt.plugins || []).map(function (f) { try { return f(H) || {}; } catch (e) { console.error(e); return {}; } });
        render();
        api.ready = opt.storage.load().then(function (d) { setData(d); render(); return api; }).catch(function () { render(); return api; })
            .then(function (a) { call('onReady', []); return a; });
        return api;
    }

    global.InstaKit = { mount: mount, localStore: localStore, memoryStore: memoryStore, fileToDataURL: fileToDataURL, josa: josa };
})(typeof window !== 'undefined' ? window : this);
