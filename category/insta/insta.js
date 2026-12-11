/* 인스타 카테고리 (#insta) — insta-kit 화면을 토끼굴 저장소 · 하시온에 연결
 *   나 = 김민정(@minjung) · 상대 = 하시온(@bang, 사진은 minjung/sion.json 의 시온 사진)
 *   프로필 편집: 위 막대 오른쪽 끝 내 사진 → 프로필 편집 (시온 프로필도 그 화면의 '프로필 편집')
 *   기록: minjung/insta.json (잠금) · 사진: minjung/images/insta/ (잠금)
 *   시온 반응: .github/workflows/insta.yml (메시지와 같은 캐릭터 · 키) — 토큰에 Actions 읽기·쓰기 권한 필요
 *   다른 기기 · 시온이 바꾸면 실시간으로 다시 그림 (ghdb.live)
 *   친구: 내 프로필 '프로필 편집 · 프로필 공유' 옆 사람+ 버튼 → 친구 코드(FEED1.…) 주고받기 · 요청 링크는 #ffreq=… 로 열리면 여기로 (script.js)
 */
(function () {
    'use strict';
    var PATH = 'minjung/insta.json', IMG = 'minjung/images/insta/', WF = '/actions/workflows/insta.yml', CACHE = 'ig_cache';
    var root = document.getElementById('ig-feed');
    if (!root || !window.InstaKit || !window.ghdb) return;
    var repo = window.ghdb.repo();
    var local = {}, opened = {}, upFiles = {}, pending = 0, known = {}, snap = '', kit = null;

    // ---------- 기본 세팅: 민정 ↔ 하시온 (프로필 편집에서 바꾸면 그게 저장돼서 위에 덮임)
    var ACCOUNTS = {
        minjung: { name: '김민정', handle: 'minjung', bio: '♡ @bang' },
        sion: { name: '하시온', handle: 'bang', bio: '♡ @minjung' }
    };

    function toast(t) { if (kit) kit.toast(t); }
    function needToken() { toast('저장하려면 오른쪽 위 자물쇠에 GitHub 토큰을 넣어 주세요'); }
    function norm(d) {
        d = d && typeof d === 'object' ? d : {};
        if (!Array.isArray(d.posts)) d.posts = [];
        if (!d.accounts || typeof d.accounts !== 'object') d.accounts = {};
        return d;
    }
    // 이 기록이 쓰는 사진 (지운 게시물 · 바꾼 프로필 사진은 저장소에서도 지움)
    function imgs(d) {
        var o = {};
        d.posts.forEach(function (p) { [p.img].concat(Array.isArray(p.imgs) ? p.imgs : []).forEach(function (x) { if (x && x.indexOf(IMG) === 0) o[x] = 1; }); });
        Object.keys(d.accounts).forEach(function (k) { var ph = d.accounts[k] && d.accounts[k].photo; if (ph && ph.indexOf(IMG) === 0) o[ph] = 1; });
        return o;
    }
    function sig(d) { return JSON.stringify(Object.assign({}, d, { actSeen: 0, updated_at: 0 })); }
    function remember(d) {
        known = imgs(d); snap = sig(d);
        try { localStorage.setItem(CACHE, JSON.stringify(d)); } catch (e) {}
    }
    function cached() { try { var v = JSON.parse(localStorage.getItem(CACHE) || 'null'); return v && typeof v === 'object' ? norm(v) : null; } catch (e) { return null; } }
    function fresh() { return repo.readJSON(PATH, {}).then(norm); }
    function show(d) { if (pending) return; var same = sig(d) === snap; remember(d); if (kit && !same) kit.setData(d); }

    // ---------- 사진: 저장소 경로 → 화면 주소 · 잠긴 사진은 화면에서 풀기
    function src(p) { return local[p] || opened[p] || (/^(https?:|data:|blob:)/.test(p) ? p : repo.url(p)); }
    function openImg(p) {
        if (window.vault && window.vault.pageUrl && window.vault.unlocked()) return window.vault.pageUrl(p).then(function (u) { return (opened[p] = u); });   // 방금 올린 사진도 (API · 다시 시도)
        return fetch(repo.url(p), { cache: 'no-store' }).then(function (r) {
            if (!r.ok) throw new Error(r.status);
            return r.arrayBuffer();
        }).then(function (buf) {
            var bytes = new Uint8Array(buf), v = window.vault;
            if (v && v.isSealed(bytes) && !v.unlocked()) throw new Error('locked');
            return v ? v.open(bytes) : bytes;
        }).then(function (out) {
            var type = /\.png$/i.test(p) ? 'image/png' : /\.webp$/i.test(p) ? 'image/webp' : /\.gif$/i.test(p) ? 'image/gif' : 'image/jpeg';
            return (opened[p] = URL.createObjectURL(new Blob([out], { type: type })));
        });
    }
    function onImgError(img, p) {
        if (/^(https?:|data:|blob:)/.test(p)) return;
        openImg(p).then(function (u) { img.src = u; }).catch(function () {});
    }
    function shrink(file, max) {
        return new Promise(function (ok, no) {
            var im = new Image(), u = URL.createObjectURL(file);
            im.onload = function () {
                var s = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
                c.width = Math.round(im.naturalWidth * s); c.height = Math.round(im.naturalHeight * s);
                var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
                URL.revokeObjectURL(u);
                c.toBlob(function (b) { b ? ok(b) : no(new Error('사진')); }, 'image/jpeg', 0.86);
            };
            im.onerror = function () { URL.revokeObjectURL(u); no(new Error('사진을 못 읽었어요')); };
            im.src = u;
        });
    }
    async function uploadImage(file) {
        if (!window.ghdb.hasToken()) { needToken(); throw new Error('token'); }
        var blob = await shrink(file, 1080);
        var d = new Date(), ymd = d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
        var path = IMG + ymd + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) + '.jpg';
        upFiles[path] = await repo.putBlob(new Uint8Array(await blob.arrayBuffer()));   // 다음 저장 커밋에 같이 들어감
        local[path] = URL.createObjectURL(blob);
        return path;
    }

    // ---------- 저장: 바꾼 것(fn)만 저장소 최신본에 다시 얹어서 (다른 기기 · 시온과 안 겹치게)
    var storage = {
        load: function () {
            var c = cached(), f = fresh();
            if (!c) return f.then(function (d) { remember(d); return d; });
            remember(c);
            f.then(show).catch(function () {});
            return Promise.resolve(c);
        },
        save: function (data, fn) {
            if (sig(data) === snap) {            // 알림 읽음만 바뀜: 토큰 없는 기기는 이 기기에만
                try { localStorage.setItem(CACHE, JSON.stringify(data)); } catch (e) {}
                if (!window.ghdb.hasToken()) return Promise.resolve();
            } else if (!window.ghdb.hasToken()) {
                needToken();
                setTimeout(function () { var c = cached(); if (c && kit) kit.setData(c); }, 900);   // 화면도 되돌림
                return Promise.resolve();
            }
            var now = imgs(data), files = {};
            Object.keys(upFiles).forEach(function (p) { if (now[p]) { files[p] = upFiles[p]; delete upFiles[p]; } });
            Object.keys(known).forEach(function (p) { if (!now[p]) files[p] = null; });
            known = now; snap = sig(data);
            var json = {};
            json[PATH] = { fallback: {}, mutate: function (cur) { cur = norm(cur); fn(cur); cur.updated_at = new Date().toISOString(); return cur; } };
            pending++;
            var go = function (f) { return repo.commit('인스타: 저장', f, json); };
            return go(files).catch(function (e) {
                // 이미 없는 사진을 지우려다 막혔으면 지우기는 빼고 한 번 더
                var keep = {}, drop = false;
                Object.keys(files).forEach(function (p) { if (files[p]) keep[p] = files[p]; else drop = true; });
                if (drop) return go(keep);
                throw e;
            }).then(function (res) {
                pending--;
                if (res && res[PATH]) show(norm(res[PATH]));
            }, function (e) {
                pending--;
                Object.keys(files).forEach(function (p) { if (files[p]) upFiles[p] = files[p]; });
                fresh().then(function (d) { remember(d); if (kit) kit.setData(d); }).catch(function () {});
                throw e;
            });
        }
    };

    // ---------- 하시온 반응 (GitHub Actions → 끝나면 새로 불러옴)
    // 내 글 · 댓글: 50초 기다렸다가 시온 반응 (그 사이 고치거나 지울 수 있게 · 지웠으면 안 부름 · 고친 건 고친 대로 봄)
    var WAIT = 50000;
    function sionLater(inputs) {
        setTimeout(async function () {
            if (!root.isConnected || !kit) return;
            try {
                await repo.queue;
                var d0 = await fresh(), p0 = (d0.posts || []).filter(function (x) { return x.id === inputs.id; })[0];
                if (!p0 || (inputs.cid && !(p0.comments || []).some(function (c) { return c.id === inputs.cid; }))) return;
            } catch (e) {}
            kit.run(function () { return runSion(inputs); }, '보는 중…');
        }, WAIT);
    }
    async function runSion(inputs) {
        if (!window.ghdb.hasToken()) return needToken();
        try {
            await repo.queue;                     // 내 글이 먼저 저장된 뒤에
            var since = Date.now() - 5000;
            await repo.api(WF + '/dispatches', { method: 'POST', body: { ref: 'main', inputs: inputs } });
            for (var i = 0; i < 90; i++) {        // 4초마다 확인 (6분까지)
                await new Promise(function (r) { setTimeout(r, 4000); });
                if (!root.isConnected) return;
                var run = null;
                try { var j = await repo.api(WF + '/runs?event=workflow_dispatch&per_page=5'); run = (j.workflow_runs || []).filter(function (x) { return new Date(x.created_at).getTime() >= since; })[0]; } catch (e) {}
                if (!run || run.status !== 'completed') continue;
                if (run.conclusion !== 'success') return toast('시온이 답하지 못했어요 · GitHub → Actions → insta 기록 확인');
                var d = await fresh(); remember(d); kit.setData(d);
                return;
            }
            toast('시온이 아직 보는 중이에요. 잠시 뒤 다시 열어 주세요');
        } catch (e) {
            console.error(e);
            toast(e.status === 403 || e.status === 404 ? '토큰에 Actions 읽기·쓰기 권한을 켜 주세요' : '시온을 부르지 못했어요');
        }
    }
    // 외국어 글 · 댓글 번역: 저장해 둔 AI 번역(원문 말투) → 없으면 바로 Actions 에 부탁 (insta.yml tr) · 토큰 없거나 실패하면 무료 번역기
    var trAsked = {}, trFail = {}, trQ = {}, trT = 0, trBusy = false;
    function translate(s, k, tr) {
        if (tr[k] != null) return tr[k] ? { t: tr[k] } : { none: 1 };
        if (trFail[k] || !window.ghdb.hasToken()) return null;
        if (!trAsked[k]) { trAsked[k] = 1; trQ[k] = s; clearTimeout(trT); trT = setTimeout(runTr, 1200); }
        return { wait: 1 };
    }
    async function runTr() {
        if (trBusy) { clearTimeout(trT); trT = setTimeout(runTr, 4000); return; }
        var ks = Object.keys(trQ).slice(0, 30); if (!ks.length) return;
        var m = {}, n = 0; ks.forEach(function (k) { if (n < 15000) { m[k] = String(trQ[k]).slice(0, 1500); n += m[k].length; } delete trQ[k]; });
        var give = function () { var d = kit && kit.data(); Object.keys(m).forEach(function (k) { if (!(d && d.tr && d.tr[k] != null)) trFail[k] = 1; }); if (kit) kit.render(); };
        trBusy = true;
        try {
            await repo.queue;
            var since = Date.now() - 5000;
            await repo.api(WF + '/dispatches', { method: 'POST', body: { ref: 'main', inputs: { task: 'tr', text: JSON.stringify(m) } } });
            for (var i = 0; i < 60; i++) {
                await new Promise(function (r) { setTimeout(r, 4000); });
                if (!root.isConnected) return;
                var run = null;
                try { var j = await repo.api(WF + '/runs?event=workflow_dispatch&per_page=5'); run = (j.workflow_runs || []).filter(function (x) { return new Date(x.created_at).getTime() >= since; })[0]; } catch (e) {}
                if (!run || run.status !== 'completed') continue;
                var d = await fresh(); remember(d); kit.setData(d);
                break;
            }
        } catch (e) { console.error(e); }
        trBusy = false; give();
        if (Object.keys(trQ).length) runTr();
    }
    function forSion(post, c) {               // 시온 게시물 · 시온 댓글에 단 답글 · 시온을 부른 댓글만
        if (post.by === 'sion') return true;
        var to = c.to && (post.comments || []).filter(function (x) { return x.id === c.to; })[0];
        return !!(to && to.by === 'sion') || /시온|@bang\b/.test(c.text || '');
    }

    kit = window.InstaKit.mount(root, {
        me: 'minjung',
        accounts: ACCOUNTS,
        title: 'Instagram',
        logoImg: 'category/insta/ig-logo.png',   // 가운데 로고 (글자색을 따라감)
        storage: storage,
        uploadImage: uploadImage,
        src: src,
        onImgError: onImgError,
        onExit: function () { if (window.goBackCat) window.goBackCat(); },   // 뒤로 = 들어오기 전 화면
        canExit: function () { return !!(window.catCanBack && window.catCanBack()); },
        translate: translate,
        onDM: function () { if (window.loadPageByHash) window.loadPageByHash('message'); },
        onDMEmbed: function (host, close) {   // 아래 종이비행기 = 시온 메시지를 이 안에 (처음 한 번만 불러 두고 다음엔 바로)
            window.__mjEmbedClose = close;
            if (host.dataset.loaded && host.querySelector('.mj-win')) return;   // 창을 닫았으면 다시 불러옴
            host.dataset.loaded = '1';
            try { var c = ((JSON.parse(localStorage.getItem('mj_kk_theme') || 'null') || {}).colors || {}).bg; if (c) host.style.setProperty('--ik-dm-bg', c); } catch (e) {}
            window.__mjOnly = 'sion'; window.__mjCat = 'insta';
            $(host).load('category/minjung/index.html?v=173');
        },
        logoMenu: function () {          // 왼쪽 위 이름 = 토끼굴 메뉴 (위 틀을 없애서 여기로)
            var cats = typeof CATEGORIES !== 'undefined' ? CATEGORIES : [];
            return cats.filter(function (c) { return c.active && c.hash !== 'insta'; }).map(function (c) {
                return [c.hash === 'home' ? '토끼굴' : c.name, function () { window.loadPageByHash(c.hash); }];
            });
        },
        onMessage: function (k) { if (k === 'sion' && kit) kit.openDM(); },
        // 친구 코드 (insta-friends.js): 코드를 주고받은 사람끼리 서로 피드 · 좋아요 · 댓글
        //   내 공유 파일 data/share/feed.enc (친구 코드 열쇠로 잠김 · 사이트 잠금과 별개) · 토큰은 이 사이트 토큰을 같이 씀
        plugins: window.InstaFriends ? [window.InstaFriends({
            repo: window.ghdb.owner + '/' + window.ghdb.repoName, branch: 'main', hash: 'insta',
            token: function () { try { return localStorage.getItem('gh_token') || ''; } catch (e) { return ''; } },
            onFriends: function (list) { loreFriends(list); },
            settings: function () {      // 내 프로필 ☰ → 설정 아래 칸: AI 카테고리 → Setting → Insta 로 바로
                var go = function (tab) { return function () { try { sessionStorage.setItem('ai_tab', tab === 'AI' ? 'setting' : 'prompt'); } catch (e) {} window.__bangTabInit = tab; if (window.loadPageByHash) window.loadPageByHash('ai'); }; };
                return [['인스타 AI 설정', '모델 · 생각 단계 · 시온이 올리는 빈도 · 사진 · 답글 · 친구', go('Insta')], ['AI 키 · 예비 모델', '키 · 유저 노트 · 생성 옵션', go('AI')]];
            },   // 친구 → 시온 로어북 (minjung/sion.json lore)
            bytes: function (p) {        // 잠긴 내 사진은 풀어서 (친구에게는 공유 열쇠로 다시 잠가 보냄)
                if (/^(https?:|data:|blob:)/.test(p)) return null;
                var u = local[p] || opened[p];
                return (u ? Promise.resolve(u) : openImg(p)).then(function (x) { return fetch(x); }).then(function (r) { return r.arrayBuffer(); }).then(function (b) { return new Uint8Array(b); });
            }
        })] : [],
        ai: {
            askLabel: '시온에게 게시물 부탁하기',
            onPost: function (p) { if (p.by === 'minjung') sionLater({ task: 'post', id: p.id, cid: '' }); },
            onComment: function (p, c) { if (c.by === 'minjung' && forSion(p, c)) sionLater({ task: 'comment', id: p.id, cid: c.id }); },
            onAskPost: function () { return runSion({ task: 'ask', id: '', cid: '' }); },
            onReroll: function (p) { if (p.pic) return runSion({ task: 'reroll', id: p.id, cid: '' }); },   // 시온 사진 다시 만들기 (사진 설명대로)
            // 친구가 시온 게시물 · 시온 댓글에 단 댓글, 시온을 부른 댓글, 민정 게시물에 단 댓글 → 시온이 답글 (친구 댓글은 친구 파일에 있어서 글을 같이 보냄)
            //   민정 게시물에 단 댓글은 Prompt → Insta '친구 댓글 답글' % 만큼 (insta.py 가 정함)
            onFriendComment: function (p, c) {
                if (p.fr || !kit || !(forSion(p, c) || p.by === 'minjung')) return;
                return runSion({ task: 'fcomment', id: p.id, cid: c.id, text: String(c.text || '').slice(0, 500), who: (function (a) { return [a.name, a.handle && a.handle !== a.name ? '@' + String(a.handle).replace(/^@/, '') : ''].filter(Boolean).join(' ') || '친구'; })(kit.account(c.by) || {}) });
            }
        }
    });

    // 인스타 친구 → 시온 로어북 (BANG → Lore): 친구 계정마다 한 칸 (id 'ig-친구-계정' · auto 'insta')
    //   키워드 = 아이디 · 이름 · '인스타' (인스타 얘기 · 그 친구 얘기가 나오면 시온이 읽음)
    //   내가 고친 칸(글이 자동 글과 다르면)은 안 덮음 · 친구를 끊어도 칸은 남김 (지우는 건 직접)
    function loreFriends(list) {
        if (!window.ghdb.hasToken() || !list || !list.length) return;
        // 친구 한 명 = 로어북 한 칸: 본인 계정 + 그 친구의 다른 계정(친구가 만든 캐릭터 · 남편 등)을 같이 → 누가 누구랑 이어지는지 시온이 앎
        var want = [], gone = [];
        list.forEach(function (fr) {
            var ks = Object.keys(fr.accounts || {}), main = fr.accounts.me ? 'me' : ks[0];
            var lab = function (a) { var h = String(a.handle || '').replace(/^@/, '').trim(), nm = String(a.name || '').trim(); return (h ? '@' + h : nm) + (h && nm ? ' (' + nm + ')' : ''); };
            var info = function (a) { return (a.bio ? ' · 소개: ' + String(a.bio).trim().replace(/\s*\n\s*/g, ' / ') : '') + (a.category ? ' · ' + a.category : ''); };
            var m = fr.accounts[main] || {}; if (!m.handle && !m.name) return;
            var others = ks.filter(function (k) { return k !== main && (fr.accounts[k].handle || fr.accounts[k].name); });
            var text = lab(m) + ' — 민정의 인스타 친구' + (fr.fol ? ' (서로 맞팔)' : '') + '. 시온도 인스타에서 알아.' + info(m)
                + (others.length ? '\n이 친구의 다른 계정 (친구가 함께 키우는 캐릭터 · 짝 등, 이 친구 쪽 사람):\n' + others.map(function (k) { return '- ' + lab(fr.accounts[k]) + info(fr.accounts[k]); }).join('\n') : '');
            var keys = []; ks.forEach(function (k) { var a = fr.accounts[k]; [String(a.handle || '').replace(/^@/, ''), a.name].forEach(function (x) { x = String(x || '').trim(); if (x && keys.indexOf(x) < 0) keys.push(x); }); });
            want.push({ h: String(m.handle || m.name || '').replace(/^@/, '').trim().toLowerCase(), id: 'igf-' + fr.id, auto: 'insta', name: '인스타 친구 · ' + lab(m), keys: keys.concat('인스타').join(', '), text: text, src: text, on: true, order: 120 });
            gone.push('ig-' + fr.id + '-');   // 예전 계정마다 한 칸 (안 고친 것만 정리)
        });
        // 같은 친구 칸이 계속 늘지 않게: 아이디(@handle)로 찾음 · 내가 직접 쓴 칸(그 아이디가 들어 있음)이 있으면 자동 칸은 안 만듦
        //   한 번 만든 친구는 기억 (lore_ig) → 내가 지운 자동 칸은 다시 안 생김
        var has = function (x, h) { if (!x || !h) return false; var t = (String(x.name || '') + ' ' + String(x.keys || '') + ' ' + String(x.text || '')).toLowerCase(); return t.indexOf('@' + h) >= 0 || String(x.keys || '').toLowerCase().split(/\s*,\s*/).indexOf(h) >= 0; };
        var auto = function (x, w, h) { return x && x.auto === 'insta' && (x.id === w.id || (!!h && String(x.name || '').toLowerCase().indexOf('@' + h) >= 0)); };   // 같은 친구 자동 칸 (이름으로)
        var mine = function (x) { return x && !(x.auto === 'insta' && x.text === x.src); };   // 내가 쓰거나 고친 칸
        var merge = function (c) {
            var lore = Array.isArray(c.lore) ? c.lore : (c.lore = []), changed = false;
            var seen = Array.isArray(c.lore_ig) ? c.lore_ig : [];
            var n0 = lore.length;
            lore = lore.filter(function (x) { return !(x && x.auto === 'insta' && x.text === x.src && gone.some(function (g) { return String(x.id || '').indexOf(g) === 0; })); });
            // 이미 늘어난 것 정리: 안 고친 자동 칸은 같은 친구 칸이 (내 칸이든 먼저 생긴 자동 칸이든) 있으면 뺌
            want.forEach(function (w) {
                var same = lore.filter(function (x) { return auto(x, w, w.h); });
                var keep = lore.find(function (x) { return mine(x) && has(x, w.h); }) || same[0];
                lore = lore.filter(function (x) { return x === keep || !(auto(x, w, w.h) && x.text === x.src); });
            });
            if (lore.length !== n0) changed = true;
            c.lore = lore;
            want.forEach(function (w) {
                var h = w.h, was = !!h && seen.indexOf(h) >= 0;
                if (h && !was) { seen.push(h); c.lore_ig = seen; changed = true; }
                var cur = lore.find(function (x) { return auto(x, w, h) && x.text === x.src; });
                if (!cur) {
                    if (was || lore.some(function (x) { return has(x, h); })) return;   // 이미 칸이 있거나, 예전에 만들었는데 내가 지움
                    var add = Object.assign({}, w); delete add.h; lore.push(add); changed = true; return;
                }
                if (cur.src !== w.src) { cur.text = w.text; cur.src = w.src; cur.keys = w.keys; cur.name = w.name; changed = true; }   // 안 고친 칸만 새 소개로
            });
            return changed;
        };
        repo.readJSON('minjung/sion.json', null).then(function (c) {
            if (!c || !merge(JSON.parse(JSON.stringify(c)))) return;   // 바뀐 게 없으면 저장 안 함
            return repo.commit('인스타: 로어북 친구', {}, { 'minjung/sion.json': { fallback: {}, mutate: function (cur) { merge(cur); return cur; } } });
        }).catch(function (e) { console.warn('lore friends', e); });
    }

    // 시온 사진 · 이름은 메시지에서 쓰는 그대로 (minjung/sion.json)
    repo.readJSON('minjung/sion.json', null).then(function (c) {
        if (!c) return;
        var ph = c.photo || c.call_photo;
        if (ph) { ACCOUNTS.sion.photo = ph; kit.render(); }
    }).catch(function () {});

    // 실시간: 다른 기기 · 시온이 바꾸면 (쓰는 중 · 저장 중에는 기다림)
    if (window.ghdb.live) window.ghdb.live.on([PATH], function () {
        if (pending) return;
        var a = document.activeElement;
        if (a && root.contains(a) && /^(TEXTAREA|INPUT)$/.test(a.tagName) && a.value) return;
        fresh().then(show).catch(function () {});
    }, root);
})();
