/*!
 * insta-friends — insta-kit 에 끼우는 "친구 코드" 기능 (이 파일 하나)
 * 코드를 주고받은 사람끼리 서로의 피드를 보고, 좋아요 · 댓글을 주고받아요. t · cotalk 과 같은 형식이라 서로 친구가 돼요.
 *
 *   <script src="insta-kit.js"></script>
 *   <script src="insta-friends.js"></script>
 *   InstaKit.mount(el, { ..., plugins: [InstaFriends({ repo: '아이디/저장소' })] });
 *
 * 필요한 것: 공개(public) GitHub 저장소 하나 + 그 저장소에 쓸 수 있는 내 GitHub 토큰.
 *   토큰은 코드에 넣지 않아요. 피드 → 친구 버튼 → 'GitHub 연결'에 넣으면 이 기기(localStorage)에만 저장돼요.
 *   내 공유 파일(data/share/feed.enc)은 '공유 열쇠'로 잠겨서, 내 친구 코드를 받은 사람만 열 수 있어요.
 *
 * 토끼굴에서 고친 곳 (옵션 · 원래 동작은 그대로):
 *   token: () => 토큰     이 사이트 토큰을 같이 씀 (친구 화면에서 따로 넣은 토큰이 있으면 그게 먼저)
 *   bytes: (경로) => Promise<Uint8Array>   잠긴 내 사진을 풀어서 공유 (없으면 그냥 fetch)
 *   hash: 'insta'         요청 링크(#ffreq=…)를 읽은 뒤 주소를 이 카테고리로 · 방문 기록은 그대로
 *   화면을 떠나면(피드가 문서에서 빠지면) 1분마다 받기 · 주소 감시를 멈춤
 */
(function (global) {
    'use strict';
    var SHARE = 'data/share/feed.enc', IMGDIR = 'data/share/img', ENC = 'ENC1.', API = 'https://api.github.com/repos/';
    var te = new TextEncoder(), td = new TextDecoder();

    // ------------------------------------------------------------ base64 · 잠그기 (AES-256-GCM, 'ENC1.' + base64(iv 12 + 암호문))
    function b64(u8) { var s = ''; for (var i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
    function unb64(s) {
        s = String(s).replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/'); s += '='.repeat((4 - s.length % 4) % 4);
        var bin = atob(s), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u;
    }
    function newKey() { return b64(crypto.getRandomValues(new Uint8Array(32))); }
    function newId() { return Array.from(crypto.getRandomValues(new Uint8Array(6)), function (b) { return b.toString(16).padStart(2, '0'); }).join(''); }
    var keys = {};
    function aes(k) {
        if (keys[k]) return keys[k];
        var raw = unb64(k); if (raw.length !== 32) return Promise.reject(new Error('친구 코드가 이상해요'));
        return (keys[k] = crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']));
    }
    async function seal(k, bytes) {
        var iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, await aes(k), bytes));
        var out = new Uint8Array(12 + ct.length); out.set(iv, 0); out.set(ct, 12); return ENC + b64(out);
    }
    async function unseal(k, text) {
        var raw = unb64(String(text).trim().slice(ENC.length));
        return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.subarray(0, 12) }, await aes(k), raw.subarray(12)));
    }
    function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }

    // ------------------------------------------------------------ 친구 코드: 'FEED1.' + base64url({ r: 저장소, b: 브랜치, k: 공유 열쇠 })
    function codeOf(r, b, k) { return 'FEED1.' + btoa(JSON.stringify({ r: r, b: b, k: k })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
    function codeRead(t) {
        var m = /FEED1\.([A-Za-z0-9_-]+)/.exec(String(t || '')); if (!m) return null;
        try { var j = JSON.parse(td.decode(unb64(m[1]))); if (j && /^[\w.-]+\/[\w.-]+$/.test(j.r) && unb64(j.k).length === 32) return { r: j.r, b: String(j.b || 'main'), k: j.k }; } catch (e) {}
        return null;
    }
    function siteOf(r) { var p = String(r).split('/'), o = p[0].toLowerCase(); return 'https://' + o + '.github.io/' + (p[1].toLowerCase() === o + '.github.io' ? '' : p[1] + '/'); }
    function fParse(k) { var m = /^f\.([a-z0-9]+)\.([a-z0-9_-]+)$/i.exec(k || ''); return m ? { id: m[1], a: m[2] } : null; }

    function InstaFriends(o) {
        o = Object.assign({ repo: '', branch: 'main', site: '', poll: 60000 }, o || {});
        return function (H) {
            var REPO = o.repo, BR = o.branch, ME = H.me, esc = H.esc;
            var TK = 'insta-friends:token:' + REPO, SITE = o.site || (location.origin + location.pathname);
            var friendData = {}, shareData = {}, fidRepo = {}, loading = false, loadedAt = 0, imgs = {}, shareT = null, shareLast = '', shareBusy = false, shareAgain = false, have = null;
            injectCSS();

            // ---------- 저장 (insta-kit 데이터 안 ff 에)
            function F() { var d = H.data(); d.ff = d.ff || {}; var f = d.ff; f.share = f.share || {}; f.list = f.list || []; f.reqs = f.reqs || []; f.acts = f.acts || []; f.seen = f.seen || {}; return f; }
            function setF(fn) { return H.save(function (d) { d.ff = d.ff || {}; fn(F()); }); }
            function token() { var t = ''; try { t = localStorage.getItem(TK) || ''; } catch (e) {} if (!t && o.token) try { t = o.token() || ''; } catch (e) {} return t; }
            function setToken(v) { try { if (v) localStorage.setItem(TK, v); else localStorage.removeItem(TK); } catch (e) {} }

            // ---------- GitHub
            async function gh(path, init) {
                init = init || {};
                var r = await fetch(API + REPO + path, Object.assign({}, init, { cache: 'no-store', headers: Object.assign({ Authorization: 'Bearer ' + token(), Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, init.headers || {}) }));
                if (!r.ok && !init.raw) { var e = new Error('GitHub ' + r.status); e.status = r.status; throw e; }
                return init.raw ? r : r.status === 204 ? null : r.json();
            }
            function enc(p) { return p.split('/').map(encodeURIComponent).join('/'); }
            async function shaOf(p) { var r = await gh('/contents/' + enc(p) + '?ref=' + BR + '&t=' + Date.now(), { raw: true }); if (!r.ok) return null; var j = await r.json(); return j && j.sha; }
            async function putFile(p, text) {
                for (var i = 0; i < 3; i++) {
                    var sha = null; try { sha = await shaOf(p); } catch (e) {}
                    try { return await gh('/contents/' + enc(p), { method: 'PUT', body: JSON.stringify(Object.assign({ message: 'update', content: btoa(text), branch: BR }, sha ? { sha: sha } : {})) }); }
                    catch (e) { if (e.status !== 409 && e.status !== 422) throw e; }
                }
            }
            async function listDir(p) { var r = await gh('/contents/' + enc(p) + '?ref=' + BR + '&t=' + Date.now(), { raw: true }); if (!r.ok) return []; var j = await r.json(); return Array.isArray(j) ? j.map(function (x) { return x.name; }) : []; }
            async function readOther(repo, branch, p) {       // 친구 저장소(공개)의 파일: 내 토큰으로 → 안 되면 raw 주소
                try {
                    if (token()) {
                        var r = await fetch(API + repo + '/contents/' + enc(p) + '?ref=' + encodeURIComponent(branch) + '&t=' + Date.now(), { cache: 'no-store', headers: { Authorization: 'Bearer ' + token(), Accept: 'application/vnd.github.raw' } });
                        if (r.ok) return await r.text(); if (r.status === 404) return null;
                    }
                } catch (e) {}
                try { var r2 = await fetch('https://raw.githubusercontent.com/' + repo + '/' + branch + '/' + enc(p) + '?t=' + Date.now(), { cache: 'no-store' }); if (r2.ok) return await r2.text(); } catch (e) {}
                return null;
            }

            // ---------- 친구 · 팔로우
            function tellFriends() {   // 친구 코드 친구 + 공용 서버 친구 → o.onFriends (토끼굴: 시온 로어북)
                if (!o.onFriends || !Object.keys(friendData).length) return;
                try { o.onFriends(Object.keys(friendData).map(function (id) { return { id: id, accounts: friendData[id].accounts, fol: followsMe(id) }; })); } catch (e) {}
            }
            function fdMerge() { friendData = Object.assign({}, shareData, sbData); }   // 친구 코드 친구 + 공용 서버 친구
            function myId() { return F().share.id || ''; }
            function friendOf(fid) { return F().list.filter(function (f) { return f.id === fid || (fidRepo[fid] && f.r === fidRepo[fid]); })[0] || sbFr.filter(function (f) { return f.id === fid; })[0]; }
            function fOn(fid, a) {       // 친구 본인은 추가하면 팔로우, 친구의 다른 계정(캐릭터)은 따로 눌러야
                var fr = friendOf(fid); if (!fr) return false;
                return a === 'me' ? (fr.off || []).indexOf('me') < 0 : (fr.on || []).indexOf(a) >= 0;
            }
            function fIn(fid, myK) { var d = friendData[fid], x = myId() && d && (d.following || []).filter(function (y) { return y.id === myId(); })[0]; return !!(x && (x.off || []).indexOf(myK) < 0); }
            function followsMe(fid) { var d = friendData[fid]; return !!(myId() && d && (d.following || []).some(function (x) { return x.id === myId(); })); }
            function mainAcc(fid) { var a = (friendData[fid] || {}).accounts || {}; return a.me ? 'me' : Object.keys(a)[0]; }
            function myKeys() { return H.ownKeys().filter(function (k) { return /^[a-z0-9_-]+$/i.test(k); }); }
            async function load(force) {
                var list = F().list;
                if (!list.length) { if (Object.keys(shareData).length) { shareData = {}; fdMerge(); H.render(); } tellFriends(); return; }
                if (loading || (!force && Date.now() - loadedAt < 30000)) return;
                loading = true; loadedAt = Date.now();
                var nd = {};
                await Promise.all(list.map(async function (fr) {
                    try {
                        var t = await readOther(fr.r, fr.b, SHARE); if (!t) { fr.err = 'none'; return; }
                        var d = JSON.parse(td.decode(await unseal(fr.k, t)));
                        if (!d || !/^[a-z0-9]+$/i.test(d.id || '') || d.id === myId()) { fr.err = 'none'; return; }
                        fr.id = d.id; fr.err = d.off ? 'off' : ''; fidRepo[d.id] = fr.r;
                        if (!d.off) nd[d.id] = { accounts: d.accounts || {}, posts: (d.posts || []).slice(-60), acts: (d.acts || []).slice(-400), at: d.at || '', site: /^https:\/\//.test(d.site || '') ? d.site : '',
                            following: Array.isArray(d.following) ? d.following.filter(function (x) { return x && x.id; }) : [], stat: d.stat && typeof d.stat === 'object' ? d.stat : {} };
                    } catch (e) { fr.err = 'key'; }
                }));
                shareData = nd; fdMerge(); loading = false; tellFriends();   // 토끼굴: 친구를 시온 로어북에
                notice(); shareArm(); H.render();
                redraw();
            }
            // 친구가 내 게시물 · 내 댓글에 새로 단 댓글 → ai.onFriendComment (캐릭터가 답하게)
            function notice() {
                var f = F(), cb = H.opt.ai && H.opt.ai.onFriendComment, now = H.stamp();
                if (!f.seen.cm) { f.seen.cm = now; return; }
                var since = f.seen.cm, got = [];
                H.api.posts().forEach(function (p) {
                    var mine = H.own(p.by) && !p.fr, myC = {};
                    (p.comments || []).forEach(function (c) { if (H.own(c.by)) myC[c.id] = 1; });
                    (p.comments || []).forEach(function (c) { if (!H.own(c.by) && c.at > since && (mine || (c.to && myC[c.to]))) got.push([p, c]); });
                });
                if (!got.length) return;
                f.seen.cm = got.reduce(function (m, x) { return x[1].at > m ? x[1].at : m; }, since);
                H.save(function () {});
                if (typeof cb === 'function') got.slice(-3).forEach(function (x) { H.hook(cb, '보는 중…', [x[0], x[1]]); });
            }
            function view(p, fid) {          // 친구 게시물 → 화면용 (계정 키는 'f.친구id.계정')
                var mk = function (by) { return /^f\./.test(by) ? by : 'f.' + fid + '.' + by; };
                var v = Object.assign({}, p, { id: 'f.' + fid + '.' + p.id, oid: p.id, fr: fid, by: mk(p.by), img: '', fimg: p.img ? fid + '|' + p.img : '', saved: [],
                    likes: (p.likes || []).map(mk), comments: (p.comments || []).map(function (c) { return Object.assign({}, c, { by: mk(c.by) }); }) });
                F().acts.forEach(function (a) { if (a.f === fid && a.pid === p.id) { add(v, a, ''); if (a.saved) v.saved = [ME]; } });
                others(v, fid, p.id);
                v.comments.sort(function (a, b) { return a.at < b.at ? -1 : 1; });
                return v;
            }
            function add(v, a, pre) {
                (a.likes || []).forEach(function (x) { x = pre + x; if (v.likes.indexOf(x) < 0) v.likes.push(x); });
                (a.comments || []).forEach(function (c) { if (!v.comments.some(function (y) { return y.id === c.id; })) v.comments.push(Object.assign({}, c, { by: pre + c.by })); });
            }
            function others(v, owner, pid) { Object.keys(friendData).forEach(function (g) { if (g !== owner) (friendData[g].acts || []).forEach(function (a) { if (a.f === owner && a.pid === pid) add(v, a, 'f.' + g + '.'); }); }); }

            // ---------- 내 공유 파일 쓰기
            function shareArm(now) { var s = F().share; if (!s.on || !s.key || !token()) return; clearTimeout(shareT); shareT = setTimeout(sync, now ? 50 : 3000); }
            async function bytesOf(src) {
                if (/^data:/.test(src)) return unb64(src.slice(src.indexOf(',') + 1));
                if (o.bytes) { var ob = await o.bytes(src); if (ob) return ob; }
                var r = await fetch(src); if (!r.ok) throw new Error('img'); return new Uint8Array(await r.arrayBuffer());
            }
            async function sync() {
                var s = F().share; if (!s.on || !s.key || !token()) return;
                if (shareBusy) { shareAgain = true; return; }
                shareBusy = true;
                try {
                    var ks = myKeys(), has = function (k) { return ks.indexOf(k) >= 0; };
                    var img = async function (src) {
                        if (!src) return '';
                        var name = (s.n || 0) + '-' + hash(src) + '.enc', p = IMGDIR + '/' + name;
                        if (!have) have = new Set(await listDir(IMGDIR));
                        if (!have.has(name)) { try { await putFile(p, await seal(s.key, await bytesOf(src))); have.add(name); } catch (e) { return ''; } }
                        return p;
                    };
                    var accounts = {};
                    for (var i = 0; i < ks.length; i++) {
                        var k = ks[i], a = H.api.account(k);
                        accounts[k] = { name: H.name(k), handle: H.handle(k), bio: a.bio || '', category: a.category || '', links: a.links || '', photo: await img(a.photo || '') };
                    }
                    var cm = function (c) { return { id: c.id, by: c.by, text: c.text, at: c.at, to: c.to || '' }; };
                    var mine = H.posts().filter(function (p) { return has(p.by); }).slice(-40), posts = [];
                    for (var j = 0; j < mine.length; j++) {
                        var p = mine[j];
                        posts.push({ id: p.id, by: p.by, at: p.at, text: p.text || '', img: await img(p.img), likes: (p.likes || []).filter(has), comments: (p.comments || []).filter(function (c) { return has(c.by); }).map(cm) });
                    }
                    var acts = F().acts.slice(-300).map(function (a) { return { f: a.f, pid: a.pid, likes: (a.likes || []).filter(has), comments: (a.comments || []).filter(function (c) { return has(c.by); }).map(cm) }; })
                        .filter(function (a) { return a.likes.length || a.comments.length; });
                    if (F().list.length && !loadedAt) await load(true);
                    var following = F().list.filter(function (f) { return f.id; }).map(function (f) {
                        return { id: f.id, at: f.at || '', off: Object.keys((friendData[f.id] || {}).accounts || { me: 1 }).filter(function (a) { return !fOn(f.id, a); }) };
                    });
                    var stat = {}; ks.forEach(function (k) { stat[k] = counts(k); });
                    var body = JSON.stringify({ v: 1, id: s.id, app: 'insta-kit', site: SITE, accounts: accounts, posts: posts, acts: acts, following: following, stat: stat });
                    if (body !== shareLast) {
                        var out = JSON.parse(body); out.at = H.stamp();
                        await putFile(SHARE, await seal(s.key, te.encode(JSON.stringify(out))));
                        shareLast = body;
                    }
                } catch (e) { if (e && (e.status === 401 || e.status === 403 || e.status === 404)) H.toast('공유 파일을 못 올렸어요 (GitHub 토큰 · 저장소 확인)', 2600); }
                shareBusy = false;
                if (shareAgain) { shareAgain = false; shareArm(); }
            }
            function counts(k) {         // [팔로워, 팔로잉]
                var fids = Object.keys(friendData), base = myKeys().length - 1;
                if (k !== ME) { var n = base + fids.filter(function (g) { return fIn(g, k); }).length; return [n, n]; }
                var ing = 0, chr = 0;
                fids.forEach(function (g) { Object.keys(friendData[g].accounts || {}).forEach(function (a) { if (fOn(g, a)) { ing++; if (a !== 'me') chr++; } }); });
                return [base + fids.filter(function (g) { return fIn(g, 'me'); }).length + chr + F().reqs.length, base + ing];
            }


            // ---------- 공용 피드 서버 (Supabase · t · cotalk 키트와 같은 서버): 로그인 → 아이디로 찾아 팔로우 · 서버 친구 게시물 · 댓글 · 좋아요
            //   서버엔 피드만 (내 게시물 · 댓글 · 좋아요 · 팔로우 · 계정 이름 · 사진). 채팅 · 기억 · 설정 · 키는 안 올라감
            //   서버 친구도 친구 코드 친구와 같은 모양으로 friendData 에 들어감 (계정 키 f.친구id.계정)
            var SB_URL = 'https://deduzyzoumbinwynwejz.supabase.co', SB_KEY = 'sb_publishable_TqVe7LddWfTfW8lZ4BJq4A_aMZkMkgj';
            var sbSt = null, sbData = {}, sbFr = [], sbRq = [], sbOutL = [], sbAt = 0, sbBusy = false, sbPushing = false, sbPushT = null, sbErr = '', sbBad = {}, sbAlias = {}, sbMine = {}, sbMail = '', sbLastQ = '';
            function sbTag() { return String(REPO.split('/')[1] || 'site').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12) || 'site'; }
            function sbCk(k) { return sbTag() + '-' + k; }
            function sbLk(ck) { var p = sbTag() + '-'; return String(ck).indexOf(p) === 0 ? ck.slice(p.length) : null; }
            var SBK = 'sb_sess:' + REPO;
            function sbSess() { try { return JSON.parse(localStorage.getItem(SBK) || 'null'); } catch (e) { return null; } }
            function sbSave(s) { try { if (s) localStorage.setItem(SBK, JSON.stringify(s)); else localStorage.removeItem(SBK); } catch (e) {} }
            function sbOn() { var x = sbSess(); return !!(x && !x.dead); }
            function sbGone() { var x = sbSess(); return !!(x && x.dead); }   // 로그인이 풀림 (다시 로그인하면 친구 · 팔로우 그대로)
            function sbE(code, st) { var e = new Error('feed server ' + code); e.code = code; e.status = st; return e; }
            function sbBack() { return location.origin + location.pathname; }
            function sbLogin(pv) { location.href = SB_URL + '/auth/v1/authorize?provider=' + (pv || 'github') + '&redirect_to=' + encodeURIComponent(sbBack()); }
            function sbSetTok(j) { sbSave({ at: j.access_token, rt: j.refresh_token, exp: Date.now() + (+j.expires_in || 3600) * 1000 }); }
            function sbHash() {          // 로그인하고 돌아옴: #access_token=…&refresh_token=… (주소는 #인스타로 정리)
                var h = location.hash || ''; if (!/access_token=|error_description=/.test(h)) return;
                var q = new URLSearchParams(h.slice(1));
                try { history.replaceState(o.hash ? history.state : null, '', location.pathname + location.search + (o.hash ? '#' + o.hash : '')); } catch (e) {}
                if (q.get('access_token') && q.get('refresh_token')) { sbSetTok({ access_token: q.get('access_token'), refresh_token: q.get('refresh_token'), expires_in: q.get('expires_in') }); H.toast('공용 서버에 로그인했어요', 1800); sbLoad(true); }
                else H.toast('로그인을 못 했어요. 다시 해 주세요', 2600);
            }
            async function sbAuth(path, body) {
                var r = await fetch(SB_URL + '/auth/v1/' + path, { method: 'POST', headers: { apikey: SB_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
                var t = await r.text(), j = null; try { j = t ? JSON.parse(t) : null; } catch (e) {}
                if (!r.ok) throw sbE(r.status === 429 ? 'many' : 'auth', r.status);
                return j;
            }
            // 로그인 연장: 탭 · 창이 여러 개여도 한 번에 하나만 (연장 열쇠는 한 번 쓰면 바뀜 → 둘이 동시에 쓰면 하나가 튕겨서 로그아웃되던 것)
            //   튕겨도 바로 지우지 않음: 다른 창이 먼저 연장했으면 그걸 쓰고, 진짜 만료면 '다시 로그인' 안내 (서버의 친구 · 팔로우는 그대로)
            /* 자동 로그인 (모든 기기): 한 기기에서 로그인하면 그 계정에 사이트만 아는 긴 비번을 걸고 (이메일 + 비번)
               인스타 기록(minjung/insta.json · 잠금으로 암호화됨)의 ff.sba 에 둠 → 로그인 안 된 기기는 그걸로 알아서 로그인 */
            var sbAutoAt = 0;
            async function sbAuto() {
                var a = F().sba; if (!a || !a.e || !a.p || Date.now() - sbAutoAt < 300000) return false;
                sbAutoAt = Date.now();
                try { var j = await sbAuth('token?grant_type=password', { email: a.e, password: a.p }); if (!j || !j.access_token) return false; sbSetTok(j); sbErr = ''; sbAutoAt = 0; return true; }
                catch (e) { console.warn('feed server auto login', e.code || e); return false; }
            }
            async function sbKeep() {   // 로그인돼 있으면 한 번: 자동 로그인 열쇠 만들어 두기 (이메일이 있는 계정만)
                if (sbKeep.done || !sbOn()) return; sbKeep.done = true;
                try {
                    var t = await sbTokOnce(); if (!t) return;
                    var h = { apikey: SB_KEY, Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' };
                    var u = await (await fetch(SB_URL + '/auth/v1/user', { headers: h })).json(), em = u && u.email;
                    var a = F().sba; if (!em || (a && a.e === em && a.p)) return;
                    var pw = Array.from(crypto.getRandomValues(new Uint8Array(24)), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('') + 'Aa1!';
                    var r = await fetch(SB_URL + '/auth/v1/user', { method: 'PUT', headers: h, body: JSON.stringify({ password: pw }) });
                    if (!r.ok) { console.warn('feed server keep', r.status); return; }
                    await setF(function (f) { f.sba = { e: em, p: pw, at: H.stamp() }; });
                } catch (e) { console.warn('feed server keep', e); }
            }
            async function sbTokRaw() {
                var s = sbSess(); if (!s) return null;
                if (Date.now() < s.exp - 60000) return s.at;
                var r = await fetch(SB_URL + '/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: { apikey: SB_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: s.rt }) });
                if (r.status === 400 || r.status === 401) {
                    var n = sbSess(); if (n && n.rt !== s.rt && Date.now() < n.exp - 60000) return n.at;   // 그새 다른 창이 연장함
                    if (n) { n.dead = 1; n.exp = 0; sbSave(n); } sbErr = 'login'; return null;
                }
                if (!r.ok) throw sbE('net', r.status);
                var j = await r.json(); sbSetTok(j); return j.access_token;
            }
            function sbTok() { return navigator.locks && navigator.locks.request ? navigator.locks.request('ik-sb-refresh', sbTokRaw) : sbTokRaw(); }
            var sbTokP = null;
            function sbTokOnce() { if (!sbTokP) sbTokP = sbTok().finally(function () { sbTokP = null; }); return sbTokP; }
            async function sbRpc(fn, body) {
                var t = await sbTokOnce(); if (!t) throw sbE('login');
                var r = await fetch(SB_URL + '/rest/v1/rpc/' + fn, { method: 'POST', headers: { apikey: SB_KEY, Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
                if (r.status === 401) { var s = sbSess(); if (s) { s.exp = 0; sbSave(s); } throw sbE('auth', 401); }
                if (!r.ok) throw sbE('http', r.status);
                var txt = await r.text(); return txt ? JSON.parse(txt) : null;
            }
            async function sbB64(src) { if (!src) return ''; try { var u8 = await bytesOf(src); return u8.length > 1100000 ? '' : b64(u8); } catch (e) { return ''; } }
            function sbHandle(k) { return String(H.handle(k) || '').toLowerCase().replace(/[^a-z0-9._가-힣]/g, '').slice(0, 30) || (sbTag() + '.' + k).replace(/[^a-z0-9._]/g, '').slice(0, 30); }
            async function sbSetup() {      // 처음 한 번: 피드 아이디 · 캐릭터 키 (서버엔 키 해시만)
                if (!myId()) await setF(function (f) { if (!f.share.id) f.share.id = newId(); });
                var c = F().sb || {}; if (c.bot && c.tag === sbTag()) return;
                var key = b64(crypto.getRandomValues(new Uint8Array(24))).replace(/[+/=]/g, '');
                var h = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode(key))), function (b) { return b.toString(16).padStart(2, '0'); }).join('');
                await sbRpc('set_bot_key', { h: h, site: sbTag() });
                await setF(function (f) { f.sb = { bot: key, tag: sbTag(), at: H.stamp() }; });
            }
            async function sbAccounts() {   // 내 계정들 (민정 + 시온) 이름 · 아이디 · 소개 · 사진
                var have = {}; (sbSt.accounts || []).forEach(function (a) { have[a.ckey] = a; });
                var todo = [], ks = myKeys();
                for (var i = 0; i < ks.length; i++) {
                    var k = ks[i], ck = sbCk(k), pr = H.api.account(k) || {}, a = have[ck] || {}, ph = pr.photo || '', h = sbHandle(k);
                    var want = { t: 'acc', ckey: ck, handle: a.handle && a.handle.indexOf(h + '_') === 0 ? a.handle : h, name: String(H.name(k)).slice(0, 40), bio: String(pr.bio || '').slice(0, 300),
                        category: String(pr.category || '').slice(0, 40), links: String(pr.links || '').slice(0, 500), site: SITE };
                    var ch = !a.id || ['handle', 'name', 'bio', 'category', 'links', 'site'].some(function (f) { return (a[f] || '') !== want[f]; });
                    var phk = 'sb_ph:' + REPO + ':' + ck, old = ''; try { old = localStorage.getItem(phk) || ''; } catch (e) {}
                    if (ph && (ph !== old || !a.photo)) { want.photo_data = await sbB64(ph); if (!want.photo_data) delete want.photo_data; ch = true; }
                    if (ch && !sbBad['acc:' + ck + ':' + JSON.stringify(want).length]) todo.push({ a: want, phk: phk, ph: ph });
                }
                if (!todo.length) return false;
                var res = await sbRpc('zz_act', { acts: todo.map(function (x) { return x.a; }) });
                for (var j = 0; j < todo.length; j++) {
                    var x = todo[j], r = res && res[j];
                    if (r && r.error === 'handle taken') {
                        x.a.handle = x.a.handle.slice(0, 25) + '_' + Math.floor(1000 + Math.random() * 9000);
                        r = (await sbRpc('zz_act', { acts: [x.a] }))[0];
                        if (!(r && r.error)) H.toast('아이디가 이미 있어서 @' + x.a.handle + ' 로 만들었어요', 4000);
                    }
                    if (r && r.error) sbBad['acc:' + x.a.ckey + ':' + JSON.stringify(x.a).length] = 1;
                    else if (x.ph) try { localStorage.setItem(x.phk, x.ph); } catch (e) {}
                }
                return true;
            }
            async function sbLoad(force) {
                if (!sbOn() && !sbBusy && await sbAuto()) { force = true; redraw(); }   // 로그인 안 됐으면 자동 로그인부터
                if (!sbOn() || sbBusy || (!force && Date.now() - sbAt < 45000)) return;
                sbBusy = true; sbAt = Date.now();
                try {
                    await sbSetup();
                    sbSt = await sbRpc('zz_state', {});
                    if (await sbAccounts()) sbSt = await sbRpc('zz_state', {});
                    sbBuild(); sbErr = ''; sbArm(); sbKeep();
                } catch (e) { sbErr = e.code || 'error'; console.warn('feed server', e.code || 'error', e.status || ''); }
                sbBusy = false; fdMerge(); H.render(); tellFriends();
                redraw();
            }
            // 서버 내용 → 친구 공유 파일과 같은 모양
            function sbBuild() {
                var st = sbSt || {}, my = myId(), mine = {}, acc = {}, byFid = {}, alias = {}, cmap = {}, nd = {};
                (st.accounts || []).forEach(function (a) { var lk = sbLk(a.ckey); if (lk) mine[a.id] = lk; });
                (st.people || []).forEach(function (p) { acc[p.id] = p; (byFid[p.fid] = byFid[p.fid] || []).push(p); });
                Object.keys(byFid).forEach(function (g) {
                    var used = {};
                    byFid[g].slice().sort(function (a, b) { return a.ckey < b.ckey ? -1 : 1; }).forEach(function (p) {
                        var s = String(p.ckey).replace(/^[a-z0-9]+-/, '').toLowerCase().replace(/[^a-z0-9_-]/g, '-') || 'x';
                        alias[p.id] = used[s] ? String(p.ckey).toLowerCase().replace(/[^a-z0-9_-]/g, '-') : s; used[s] = 1;
                    });
                });
                sbAlias = alias; sbMine = mine;
                var D = function (g) {
                    if (!nd[g]) {
                        var a = {}; (byFid[g] || []).forEach(function (p) { a[alias[p.id]] = { name: p.name || '', handle: p.handle, bio: p.bio || '', category: p.category || '', links: p.links || '', photo: p.photo ? 'sb:' + p.photo : '', aid: p.id, site: p.site || '' }; });
                        nd[g] = { sb: 1, accounts: a, posts: [], acts: [], following: [], stat: {}, at: '' };
                    }
                    return nd[g];
                };
                Object.keys(byFid).forEach(D);
                (st.posts || []).forEach(function (p) { (p.comments || []).forEach(function (c) { cmap[c.id] = c.mine && c.lid ? c.lid : c.id; }); });
                var cm = function (c) { return { id: cmap[c.id], by: alias[c.account], text: c.text, at: c.at, to: c.reply_to ? (cmap[c.reply_to] || c.reply_to) : '' }; };
                var act = function (g, f, pid) { var d = D(g), x = d.acts.filter(function (y) { return y.f === f && y.pid === pid; })[0]; if (!x) { x = { f: f, pid: pid, likes: [], comments: [] }; d.acts.push(x); } return x; };
                (st.posts || []).forEach(function (p) {
                    if (p.mine) {                                  // 내 게시물에 남이 단 댓글 · 좋아요
                        var pid = p.lid || p.id;
                        (p.comments || []).forEach(function (c) { if (!c.mine && alias[c.account]) act(c.fid, my, pid).comments.push(cm(c)); });
                        (p.likes || []).forEach(function (l) { if (!l.mine && alias[l.account]) act(l.fid, my, pid).likes.push(alias[l.account]); });
                        return;
                    }
                    if (!alias[p.account]) return;
                    var q = { id: p.id, by: alias[p.account], at: p.at, text: p.text || '', photo: p.photo_desc || '', img: p.photo ? 'sb:' + p.photo : '', likes: [], comments: [] };
                    (p.comments || []).forEach(function (c) { if (c.mine || !alias[c.account]) return; if (c.fid === p.fid) q.comments.push(cm(c)); else act(c.fid, p.fid, p.id).comments.push(cm(c)); });
                    (p.likes || []).forEach(function (l) { if (l.mine || !alias[l.account]) return; if (l.fid === p.fid) q.likes.push(alias[l.account]); else act(l.fid, p.fid, p.id).likes.push(alias[l.account]); });
                    D(p.fid).posts.push(q);
                });
                var fr = {}, rq = [], out = [], cnt = {};
                (st.follows || []).forEach(function (f) {
                    var a = acc[f.follower], b = acc[f.followee], ma = mine[f.follower], mb = mine[f.followee];
                    if (ma && b) {
                        if (f.status === 'ok') { var x = fr[b.fid] = fr[b.fid] || { sb: 1, id: b.fid, r: 'sb:' + b.fid, at: f.created_at, acc: {} }; x.acc[alias[b.id]] = 1; }
                        else if (!out.some(function (o2) { return o2.aid === b.id; })) out.push({ aid: b.id, id: b.fid });
                    }
                    if (mb && a) {
                        if (f.status === 'ok') { var d = D(a.fid), y = d.following.filter(function (z) { return z.id === my; })[0]; if (!y) { y = { id: my, at: f.created_at, ks: {} }; d.following.push(y); } y.ks[mb] = 1; }
                        else if (!rq.some(function (o2) { return o2.aid === a.id; })) rq.push({ aid: a.id, id: a.fid, handle: a.handle, name: a.name, at: f.created_at });
                    }
                    if (f.status !== 'ok') return;
                    if (a && !ma) { cnt[a.id] = cnt[a.id] || [0, 0]; cnt[a.id][1]++; }
                    if (b && !mb) { cnt[b.id] = cnt[b.id] || [0, 0]; cnt[b.id][0]++; }
                });
                Object.keys(nd).forEach(function (g) {
                    var d = nd[g];
                    d.following.forEach(function (y) { y.off = myKeys().filter(function (k) { return !y.ks[k]; }); delete y.ks; });
                    Object.keys(d.accounts).forEach(function (k) { var c = cnt[d.accounts[k].aid]; if (c) d.stat[k] = c; });
                });
                sbFr = Object.keys(fr).map(function (g) { var x = fr[g], ks = Object.keys(x.acc); x.on = ks.filter(function (k) { return k !== 'me'; }); x.off = x.acc.me || !(nd[g] && nd[g].accounts.me) ? [] : ['me']; return x; });
                sbRq = rq; sbOutL = out; sbData = nd;
            }
            function sbArm() { if (!sbOn() || !sbSt) return; clearTimeout(sbPushT); sbPushT = setTimeout(sbPush, 2500); }
            async function sbPush() {       // 서버에 아직 없는 내 게시물 · 댓글 · 좋아요 올리기 (서버가 lid 로 겹침을 막음)
                if (!sbSt || sbPushing || !sbOn()) return; sbPushing = true;
                var sent = 0;
                try {
                    var my = sbSt.my || {}, P = {}, Cm = {}, L = {};
                    (my.posts || []).forEach(function (x) { P[x] = 1; }); (my.comments || []).forEach(function (x) { Cm[x] = 1; }); (my.likes || []).forEach(function (x) { L[x[0] + '|' + x[1]] = 1; });
                    var ks = myKeys(), has = function (k) { return ks.indexOf(k) >= 0; }, bad = function (id) { return sbBad[id]; };
                    var acts = [], posts = [];
                    H.posts().slice(-60).forEach(function (p) {
                        if (!has(p.by)) return;
                        if (!P[p.id] && !bad(p.id)) posts.push(p);
                        (p.comments || []).forEach(function (c) { if (has(c.by) && !Cm[c.id] && !bad(c.id) && String(c.text || '').trim()) acts.push({ t: 'comment', ckey: sbCk(c.by), post_lid: p.id, lid: c.id, reply_to: c.to || '', text: c.text, at: c.at }); });
                        (p.likes || []).forEach(function (k) { if (has(k) && !L[p.id + '|' + sbCk(k)] && !bad(p.id + '|' + k)) acts.push({ t: 'like', ckey: sbCk(k), post_lid: p.id, _b: p.id + '|' + k }); });
                    });
                    F().acts.forEach(function (a) {
                        if (!sbData[a.f] || !/^[0-9a-f-]{36}$/.test(a.pid || '')) return;      // 서버 친구 게시물에 단 것만
                        (a.comments || []).forEach(function (c) { if (has(c.by) && !Cm[c.id] && !bad(c.id) && String(c.text || '').trim()) acts.push({ t: 'comment', ckey: sbCk(c.by), post: a.pid, lid: c.id, reply_to: c.to || '', text: c.text, at: c.at }); });
                        (a.likes || []).forEach(function (k) { if (has(k) && !L[a.pid + '|' + sbCk(k)] && !bad(a.pid + '|' + k)) acts.push({ t: 'like', ckey: sbCk(k), post: a.pid, _b: a.pid + '|' + k }); });
                    });
                    for (var i = 0; i < posts.length; i++) {
                        var p = posts[i], x = { t: 'post', ckey: sbCk(p.by), lid: p.id, text: p.text || '', photo_desc: p.photo || '', at: p.at };
                        if (p.img) { var im = await sbB64(p.img); if (im) x.image = im; }
                        var r = (await sbRpc('zz_act', { acts: [x] }))[0];
                        if (r && r.error) sbBad[p.id] = 1; else sent++;
                    }
                    for (var j = 0; j < acts.length; j += 100) {
                        var part = acts.slice(j, j + 100), res = await sbRpc('zz_act', { acts: part.map(function (a) { var o2 = Object.assign({}, a); delete o2._b; return o2; }) });
                        part.forEach(function (a, n) { if (res && res[n] && res[n].error) sbBad[a._b || a.lid] = 1; else sent++; });
                    }
                } catch (e) { console.warn('feed server push', e.code || 'error'); }
                sbPushing = false;
                if (sent) { sbAt = 0; setTimeout(function () { sbLoad(true); }, 400); }
            }
            var sbImgQ = {}, sbImgT = null, sbImgC = {};
            function sbImg(id) {            // 서버 사진 (여러 장 한 번에)
                if (sbImgC[id]) return sbImgC[id];
                return sbImgC[id] = new Promise(function (ok) {
                    sbImgQ[id] = ok; clearTimeout(sbImgT);
                    sbImgT = setTimeout(async function () {
                        var q = sbImgQ; sbImgQ = {}; var ids = Object.keys(q);
                        for (var i = 0; i < ids.length; i += 30) {
                            var part = ids.slice(i, i + 30), m = {};
                            try { m = await sbRpc('zz_img', { ids: part }) || {}; } catch (e) {}
                            part.forEach(function (x) { if (!m[x]) { delete sbImgC[x]; return q[x](''); } q[x](URL.createObjectURL(new Blob([unb64(m[x])], { type: 'image/jpeg' }))); });
                        }
                    }, 60);
                });
            }
            function sbFail(e) { H.toast(e && e.code === 'login' ? '공용 서버에 다시 로그인해 주세요' : '공용 서버에 연결하지 못했어요', 2400); }
            async function sbFollow(aid) {
                try { var r = (await sbRpc('zz_act', { acts: [{ t: 'follow', ckey: sbCk(ME), to: aid }] }))[0]; if (r && r.error) throw sbE(r.error); }
                catch (e) { return sbFail(e); }
                H.toast('팔로우 요청을 보냈어요. 수락하면 게시물이 보여요', 2200); sbAt = 0; await sbLoad(true);
            }
            async function sbUnfollow(aids) { try { await sbRpc('zz_act', { acts: aids.map(function (a) { return { t: 'unfollow', to: a }; }) }); } catch (e) { return sbFail(e); } sbAt = 0; await sbLoad(true); }
            async function sbAnswer(aid, ok) { try { await sbRpc('zz_act', { acts: [{ t: ok ? 'accept' : 'decline', from: aid }] }); } catch (e) { return sbFail(e); } sbAt = 0; await sbLoad(true); }
            function sbAccOf(k) { var p = fParse(k), d = p && sbData[p.id]; return d && d.accounts[p.a] ? d.accounts[p.a].aid : ''; }
            function sbFidAids(fid) { var d = sbData[fid]; return d ? Object.keys(d.accounts).map(function (k) { return d.accounts[k].aid; }) : []; }
            function sbBox(set) {           // 설정: 로그인 · 로그아웃 / 친구 창: 아이디로 찾기 (로그인 안 했으면 설정으로 안내)
                if (!set && !sbOn()) return '<p class="ikf-h">공용 서버</p><div class="ikf-grp"><div class="ikf-li"><span><b>' + (sbGone() ? '로그인이 풀렸어요 (친구는 서버에 그대로)' : '로그인 안 됨') + '</b><small>내 프로필 오른쪽 위 ☰ → 설정에서 로그인하면 아이디로 친구를 찾아요</small></span></div></div>';
                if (!sbOn()) return '<p class="ikf-h">공용 서버</p><p class="ikf-note" style="margin:0 4px 8px!important">' + (sbGone() ? '<b>로그인이 풀렸어요.</b> 전에 쓰던 방법으로 다시 로그인하면 아이디로 찾은 친구 · 팔로우가 그대로 돌아와요. ' : '') + '로그인하면 아이디로 친구를 찾아 팔로우해요 (t · cotalk 키트 사람들과 같은 서버). 방법마다 서버 계정은 따로예요</p><div class="ikf-grp">' +
                    '<button type="button" class="ikf-li ikf-cs" data-sbin="github"><span><b>GitHub로 로그인</b></span></button>' +
                    '<button type="button" class="ikf-li ikf-cs" data-sbin="kakao"><span><b>카카오로 로그인</b></span></button>' +
                    '<button type="button" class="ikf-li ikf-cs" data-sbmail><span><b>이메일로 로그인</b><small>메일로 온 링크나 코드로</small></span></button></div><div class="ikf-sbmail"' + (sbMail ? '' : ' hidden') + '>' + sbMailHtml() + '</div>';
                var accs = (sbSt && sbSt.accounts || []).filter(function (a) { return sbLk(a.ckey); }).map(function (a) { return '@' + a.handle; }).join(' · ');
                var head = '<p class="ikf-h">공용 서버</p><div class="ikf-grp"><div class="ikf-li"><span><b>로그인됨</b><small>' + esc(sbErr ? '연결이 안 돼요. 잠시 뒤 다시 해 볼게요' : accs || '계정 만드는 중…') + '</small></span>' + (set ? '<button type="button" class="ikf-sm" data-sbout>로그아웃</button>' : '') + '</div></div>';
                if (set) return head;
                return head +
                    '<div class="ikf-add" style="margin-top:8px"><input class="ikf-sbq" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="아이디나 이름으로 찾기"><button type="button" data-sbfind>찾기</button></div><div class="ikf-grp ikf-sbres" style="margin-top:8px" hidden></div>';
            }
            function sbMailHtml() {
                if (!sbMail) return '<div class="ikf-add" style="margin-top:8px"><input class="ikf-sbem" type="email" autocomplete="email" autocapitalize="off" spellcheck="false" placeholder="이메일 주소"><button type="button" data-sbemgo>보내기</button></div><p class="ikf-note">로그인 링크가 담긴 메일이 와요. 안 보이면 스팸함도 봐 주세요.</p>';
                return '<p class="ikf-note"><b>' + esc(sbMail) + '</b> — 메일의 링크를 꾹 눌러 <b>링크 복사</b> → 아래에 붙여넣기 (숫자 코드가 왔으면 코드도 돼요)</p>' +
                    '<div class="ikf-add"><input class="ikf-sbcode" autocomplete="one-time-code" autocapitalize="off" spellcheck="false" placeholder="링크 붙여넣기 또는 숫자 코드"><button type="button" data-sbcodego>확인</button></div><button type="button" class="ikf-link" data-sbemre>다른 주소로 / 다시 보내기</button>';
            }
            function redraw() { if (document.querySelector('.ik-sheet .ikf-set')) sheetSettings(true); else if (document.querySelector('.ik-sheet .ikf')) sheetFriends(true); }
            // 내 프로필 오른쪽 위 ☰ → 설정: 공용 서버 로그인 · 피드 친구 · (붙인 사이트가 주는) AI 설정 등
            function sheetSettings(keep) {
                var extra = typeof o.settings === 'function' ? o.settings() || [] : [];
                var row = function (attr, t, sub) { return '<button type="button" class="ikf-li" ' + attr + '><span><b>' + esc(t) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span><i class="ikf-chev">›</i></button>'; };
                var html = '<div class="ikf ikf-set">' + sbBox(true) +
                    '<p class="ikf-h">피드</p><div class="ikf-grp">' + row('data-set="friends"', '피드 친구', '팔로잉 · 친구 코드 · 아이디로 찾기') + '</div>' +
                    (extra.length ? '<p class="ikf-h">설정</p><div class="ikf-grp">' + extra.map(function (it, i) { return row('data-set="' + i + '"', it[0], it[1]); }).join('') + '</div>' : '') + '</div>';
                var body = keep && document.querySelector('.ik-sheet .ikf-set') ? document.querySelector('.ik-sheet .ik-sheet-body') : null;
                if (body) body.innerHTML = html; else body = H.sheet('설정', html, 'tall');
                body.onclick = function (e) {
                    var y = e.target.closest('[data-sbin],[data-sbmail],[data-sbemre],[data-sbemgo],[data-sbcodego],[data-sbout],[data-sbfind]'); if (y) return sbClick(y, body);
                    var x = e.target.closest('[data-set]'); if (!x) return;
                    if (x.dataset.set === 'friends') { sheetFriends(); load(true); sbLoad(true); return; }
                    var it = extra[+x.dataset.set]; if (it) { H.closeSheet(); setTimeout(it[2], 220); }
                };
            }
            async function sbClick(x, body) {   // 친구 창 안 공용 서버 버튼
                if (x.dataset.sbin) return sbLogin(x.dataset.sbin);
                if (x.hasAttribute('data-sbmail')) { var m = body.querySelector('.ikf-sbmail'); m.hidden = !m.hidden; return; }
                if (x.hasAttribute('data-sbemre')) { sbMail = ''; return redraw(); }
                if (x.hasAttribute('data-sbemgo')) {
                    var v = body.querySelector('.ikf-sbem').value.trim().toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return H.toast('이메일 주소를 확인해 주세요');
                    x.disabled = true;
                    try { await sbAuth('otp?redirect_to=' + encodeURIComponent(sbBack()), { email: v, create_user: true }); sbMail = v; }
                    catch (e) { x.disabled = false; return H.toast(e.code === 'many' ? '메일을 너무 자주 보냈어요. 조금 뒤에 다시 해 주세요' : '메일을 못 보냈어요. 잠시 뒤 다시 해 주세요', 2600); }
                    return redraw();
                }
                if (x.hasAttribute('data-sbcodego')) {
                    var raw = body.querySelector('.ikf-sbcode').value.trim(), bd = null, lk = /[?&#]token=([^&#\s]+)/.exec(raw);
                    if (lk) { var ty = (/[?&#]type=([a-z_]+)/.exec(raw) || [])[1] || 'magiclink'; bd = { type: ty === 'signup' ? 'signup' : ty === 'invite' ? 'invite' : 'magiclink', token_hash: decodeURIComponent(lk[1]) }; }
                    else { var c = raw.replace(/\D/g, ''); if (c.length >= 6 && c.length <= 10) bd = { type: 'email', email: sbMail, token: c }; }
                    if (!bd) return H.toast('메일의 로그인 링크를 복사해서 붙여 넣어 주세요', 1800);
                    x.disabled = true;
                    try { var j = await sbAuth('verify', bd); if (!j || !j.access_token) throw sbE('auth'); sbSetTok(j); sbMail = ''; H.toast('공용 서버에 로그인했어요', 1800); redraw(); sbLoad(true); }
                    catch (e) { x.disabled = false; H.toast(e.code === 'many' ? '너무 여러 번 했어요. 조금 뒤에 다시 해 주세요' : '코드가 맞지 않거나 시간이 지났어요', 2400); }
                    return;
                }
                if (x.hasAttribute('data-sbout')) {
                    if (!(await H.ask('공용 서버에서 로그아웃할까요? 서버 친구 게시물이 안 보여요. (내 게시물은 서버에 그대로 있어요)', '로그아웃', true))) return;
                    sbSave(null); sbSt = null; sbData = {}; sbFr = []; sbRq = []; sbOutL = []; fdMerge(); H.render(); return redraw();
                }
                if (x.hasAttribute('data-sbfind')) return sbFind(body);
            }
            async function sbFind(body) {
                var inp = body.querySelector('.ikf-sbq'), q = inp.value.trim().replace(/^@/, ''); if (!q) return; sbLastQ = q;
                var box = body.querySelector('.ikf-sbres'); box.hidden = false; box.innerHTML = '<p class="ikf-none">찾는 중…</p>';
                var l = []; try { l = await sbRpc('zz_search', { q: q }) || []; } catch (e) { box.innerHTML = '<p class="ikf-none">못 찾았어요. 잠시 뒤 다시 해 주세요</p>'; return; }
                var draw = function () {
                    box.innerHTML = l.length ? l.map(function (a, i) {
                        var key = a.mine ? '' : (sbData[a.fid] && sbAlias[a.id] ? 'f.' + a.fid + '.' + sbAlias[a.id] : '');
                        var p = key && fParse(key), on = p && fOn(p.id, p.a), pend = sbOutL.some(function (o2) { return o2.aid === a.id; }), req = sbRq.some(function (o2) { return o2.aid === a.id; });
                        var btn = a.mine ? '<small>나</small>' : on ? '<small>팔로잉</small>' : pend ? '<button type="button" data-sbx="' + i + '">요청됨</button>'
                            : req ? '<button type="button" class="ikf-pri" data-sbok2="' + i + '">수락</button>' : '<button type="button" class="ikf-pri" data-sbf="' + i + '">' + (a.see ? '팔로우' : '팔로우 요청') + '</button>';
                        var av = a.photo ? imgTag(a.fid + '|sb:' + a.photo, 'ik-av sm') : '<span class="ik-av ik-av-l sm">' + esc(String(a.name || a.handle).slice(0, 1).toUpperCase()) + '</span>';
                        return '<div class="ikf-row"' + (key ? ' data-sbp="' + esc(key) + '"' : '') + '>' + av + '<span class="ikf-t"><b>' + esc(a.handle) + '</b><small>' + esc(a.name || '') + '</small></span>' + btn + '</div>';
                    }).join('') : '<p class="ikf-none">그런 아이디가 없어요</p>';
                    loadImgs(box);
                };
                draw();
                box.onclick = async function (e) {
                    var x = e.target.closest('[data-sbf],[data-sbx],[data-sbok2]');
                    if (x) { e.stopPropagation(); x.disabled = true; var a = l[+(x.dataset.sbf || x.dataset.sbx || x.dataset.sbok2)];
                        if (x.dataset.sbf) await sbFollow(a.id); else if (x.dataset.sbx) await sbUnfollow([a.id]); else await sbAnswer(a.id, true);
                        return; }
                    var r = e.target.closest('[data-sbp]'); if (r) { e.stopPropagation(); H.api.open({ p: 'prof', who: r.dataset.sbp }); }
                };
            }

            // ---------- 친구 추가 · 요청 · 수락
            function myCode() { var s = F().share; return s.key ? codeOf(REPO, BR, s.key) : ''; }
            async function shareOn() { if (F().share.on && F().share.key && F().share.id) return; await setF(function (f) { if (!f.share.id) f.share.id = newId(); if (!f.share.key) f.share.key = newKey(); f.share.on = true; }); shareLast = ''; shareArm(true); }
            async function peek(c) {
                try {
                    var t = await readOther(c.r, c.b, SHARE); if (!t) return {};
                    var d = JSON.parse(td.decode(await unseal(c.k, t))), a = d.accounts || {}, acc = a.me || a[Object.keys(a)[0]] || {};
                    return { handle: acc.handle || '', name: acc.name || '', site: /^https:\/\//.test(d.site || '') ? d.site : '', fol: !!(myId() && (d.following || []).some(function (x) { return x && x.id === myId(); })) };
                } catch (e) { return {}; }
            }
            async function follow(c) {
                await setF(function (f) {
                    var old = f.list.filter(function (x) { return x.r.toLowerCase() === c.r.toLowerCase(); })[0];
                    f.list = f.list.filter(function (x) { return x !== old; }); f.list.push({ r: c.r, b: c.b, k: c.k, at: (old && old.at) || H.stamp(), on: (old && old.on) || [], off: (old && old.off) || [] });
                    f.reqs = f.reqs.filter(function (x) { return x.r.toLowerCase() !== c.r.toLowerCase(); });
                });
            }
            function offer(c, why) {         // 친구에게 요청 링크 보내기
                var nm = c.handle ? '@' + c.handle : c.r;
                var b = H.sheet('팔로우 요청', '<div class="ikf"><div class="ikf-hero"><span class="ikf-hic">' + H.fi('addp') + '</span><b>' + esc(why || '팔로우했어요') + '</b><p>' + esc(nm) + '님에게 요청 링크를 보내 주세요. 링크를 열기 전엔 그쪽은 내가 팔로우한 걸 몰라요.</p></div>' +
                    '<div class="ikf-two"><button type="button" class="pri" data-x="send">팔로우 요청 보내기</button><button type="button" data-x="copy">링크 복사</button></div></div>');
                var link = async function () { await shareOn(); return (c.site || siteOf(c.r)) + '#ffreq=' + myCode(); };
                b.onclick = async function (e) {
                    var x = e.target.closest('[data-x]'); if (!x) return;
                    var u = await link();
                    if (x.dataset.x === 'copy') return H.copy(u);
                    var t = '나랑 피드 맞팔하자! 링크 열면 팔로우 요청이 보여 🙂\n' + u;
                    if (navigator.share) navigator.share({ text: t }).catch(function () {}); else H.copy(t);
                };
            }
            async function hashReq() {       // #ffreq=코드 로 들어옴 → 알림에 팔로우 요청
                if (!alive()) return;
                var m = /#ffreq=([^&]+)/.exec(location.hash || ''); if (!m) return;
                try { history.replaceState(o.hash ? history.state : null, '', location.pathname + location.search + (o.hash ? '#' + o.hash : '')); } catch (e) {}
                var c = codeRead(decodeURIComponent(m[1])); H.api.open({ p: 'act' });
                if (!c) return H.toast('요청 링크가 이상해요');
                if (c.r.toLowerCase() === REPO.toLowerCase()) return H.toast('내가 보낸 요청 링크예요 🙂 친구에게 보내 주세요');
                if (F().list.some(function (x) { return x.r.toLowerCase() === c.r.toLowerCase(); })) return H.toast('이미 팔로우하고 있어요');
                var p = await peek(c);
                await setF(function (f) { f.reqs = f.reqs.filter(function (x) { return x.r.toLowerCase() !== c.r.toLowerCase(); }); f.reqs.push({ r: c.r, b: c.b, k: c.k, at: H.stamp(), handle: p.handle || '', name: p.name || '', site: p.site || '' }); f.reqs = f.reqs.slice(-30); });
                H.toast('팔로우 요청이 왔어요');
            }
            async function accept(r) {
                var q = F().reqs.filter(function (x) { return x.r === r; })[0]; if (!q) return;
                if (!token()) { H.toast('먼저 친구 화면에서 GitHub를 연결해 주세요', 2400); return sheetFriends(); }
                await shareOn(); await follow(q); H.toast('수락했어요. 이제 서로 팔로우해요');
                await load(true);
                var fr = F().list.filter(function (x) { return x.r === r; })[0];
                if (fr && fr.id && !followsMe(fr.id)) offer(q, '맞팔로우했어요');
            }
            function unfollow(r) {
                if (/^sb:/.test(r)) { var g = r.slice(3); return H.ask('팔로우를 취소할까요? 이 친구 게시물이 피드에서 사라져요.', '팔로우 취소', true).then(function (ok) { if (ok) { H.api.open(); sbUnfollow(sbFidAids(g)); } }); }
                H.ask('팔로우를 취소할까요? 이 친구 게시물이 피드에서 사라져요.', '팔로우 취소', true).then(function (ok) {
                    if (!ok) return; H.api.open();
                    setF(function (f) { f.list = f.list.filter(function (x) { return x.r !== r; }); }).then(function () { load(true); if (document.querySelector('.ikf')) sheetFriends(true); });
                });
            }
            function accFollow(k, on) {
                var p = fParse(k), fr = p && friendOf(p.id);
                if (p && sbData[p.id] && !F().list.some(function (x) { return x.id === p.id; })) { var aid = sbAccOf(k); if (aid) { if (on) sbFollow(aid); else sbUnfollow([aid]); } return; }   // 공용 서버 친구
                if (!fr) return;
                setF(function (f) {
                    f.list.forEach(function (x) {
                        if (x.r !== fr.r) return;
                        x.off = (x.off || []).filter(function (a) { return a !== p.a; }); x.on = (x.on || []).filter(function (a) { return a !== p.a; });
                        if (p.a === 'me') { if (!on) x.off.push('me'); } else if (on) x.on.push(p.a);
                    });
                });
                H.toast(on ? '팔로우했어요' : '팔로우를 취소했어요'); shareArm(true);
            }

            // ---------- 친구 화면
            function sheetFriends(keep) {
                var f = F(), s = f.share, tk = token();
                var rows = f.list.map(function (fr, i) {
                    var d = fr.id && friendData[fr.id], a = d && d.accounts[mainAcc(fr.id)];
                    var st = d ? '게시물 ' + (d.posts || []).length + '개 · ' + (followsMe(fr.id) ? '맞팔로우' : '아직 나를 팔로우 안 함') : fr.err === 'key' ? '코드가 바뀌었거나 틀려요' : fr.err === 'off' ? '친구가 공유를 꺼 뒀어요' : fr.err === 'none' ? '아직 공유를 안 켰어요' : '불러오는 중…';
                    return '<div class="ikf-row">' + (d ? H.av('f.' + fr.id + '.' + mainAcc(fr.id), 'sm') : '<span class="ik-av ik-av-l sm">?</span>') + '<span class="ikf-t"><b>' + esc(a ? a.handle : fr.r) + '</b><small>' + esc(st) + '</small></span>' +
                        (d && !followsMe(fr.id) ? '<button type="button" data-rq="' + i + '">요청</button>' : '') + '<button type="button" data-del="' + i + '">삭제</button></div>';
                }).join('');
                var sbRows = sbFr.map(function (fr) {
                    var d = sbData[fr.id], a = d && d.accounts[mainAcc(fr.id)];
                    return '<div class="ikf-row">' + (d ? H.av('f.' + fr.id + '.' + mainAcc(fr.id), 'sm') : '') + '<span class="ikf-t"><b>' + esc(a ? a.handle : '') + '</b><small>공용 서버 · 게시물 ' + (d ? d.posts.length : 0) + '개' + (followsMe(fr.id) ? ' · 맞팔로우' : '') + '</small></span><button type="button" data-sbdel="' + esc(fr.r) + '">삭제</button></div>';
                }).join('');
                var html = '<div class="ikf"><div class="ikf-hero"><span class="ikf-hic">' + H.fi('addp') + '</span><b>친구와 피드 주고받기</b><p>공용 서버에서 아이디로 찾거나, 친구 코드를 주고받아요</p></div>' + sbBox() +
                    '<p class="ikf-h">GitHub 연결</p><div class="ikf-grp"><div class="ikf-li"><span><b>' + esc(REPO || '저장소가 설정 안 됨') + '</b><small>' + (tk ? '토큰 연결됨 (이 기기에만 저장)' : '공유 파일을 올리려면 이 저장소에 쓸 수 있는 토큰이 필요해요') + '</small></span>' +
                    '<button type="button" class="ikf-sm" data-x="token">' + (tk ? '바꾸기' : '연결') + '</button></div></div>' +
                    '<p class="ikf-h">내 피드 공유</p><div class="ikf-grp"><label class="ikf-li"><span><b>친구에게 보여 주기</b><small>내 코드를 받은 사람만 볼 수 있어요</small></span><input type="checkbox" class="ikf-tg" data-x="on"' + (s.on ? ' checked' : '') + '></label></div>' +
                    (s.on && s.key ? '<div class="ikf-code"><small>내 친구 코드</small><code>' + esc(myCode().slice(0, 40)) + '…</code><div class="ikf-two"><button type="button" class="pri" data-x="copy">코드 복사</button><button type="button" data-x="send">보내기</button></div><button type="button" class="ikf-link" data-x="new">코드 바꾸기</button></div>' : '') +
                    '<p class="ikf-h">친구 추가</p><div class="ikf-add"><input autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="받은 코드 (FEED1.…)"><button type="button" data-x="paste">붙여넣기</button></div>' +
                    '<button type="button" class="ikf-go" data-x="add">팔로우</button>' +
                    '<p class="ikf-h">팔로잉 <em>' + (f.list.length + sbFr.length) + '</em></p><div class="ikf-grp">' + (rows + sbRows || '<p class="ikf-none">아직 팔로우한 친구가 없어요</p>') + '</div>' +
                    '<p class="ikf-note">친구 게시물은 피드를 열 때, 열어 두면 1분마다 새로 받아요. t · cotalk · insta-kit 사이트끼리 서로 친구가 돼요.</p></div>';
                var body = keep && document.querySelector('.ik-sheet .ikf') ? document.querySelector('.ik-sheet .ik-sheet-body') : null;
                if (body) body.innerHTML = html; else body = H.sheet('피드 친구', html, 'tall');
                H.root.querySelectorAll('.ikf img[data-fimg]').length && loadImgs(body);
                body.onchange = async function (e) {
                    if (!e.target.matches('[data-x=on]')) return;
                    var on = e.target.checked;
                    if (on && !token()) { e.target.checked = false; H.toast('먼저 GitHub를 연결해 주세요'); return; }
                    await setF(function (f2) { if (!f2.share.id) f2.share.id = newId(); if (!f2.share.key) f2.share.key = newKey(); f2.share.on = on; });
                    if (on) { shareLast = ''; shareArm(true); H.toast('켰어요. 코드를 친구에게 보내 주세요'); }
                    else { try { await putFile(SHARE, await seal(F().share.key, te.encode(JSON.stringify({ v: 1, id: F().share.id, off: true })))); } catch (x) {} shareLast = ''; H.toast('껐어요'); }
                    sheetFriends(true);
                };
                if (sbLastQ && body.querySelector('.ikf-sbq')) { body.querySelector('.ikf-sbq').value = sbLastQ; sbFind(body); }   // 팔로우한 뒤 다시 그려져도 찾던 결과 그대로
                var sq = body.querySelector('.ikf-sbq'); if (sq) sq.onkeydown = function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); sbFind(body); } };
                body.onclick = async function (e) {
                    var y = e.target.closest('[data-sbin],[data-sbmail],[data-sbemre],[data-sbemgo],[data-sbcodego],[data-sbout],[data-sbfind]'); if (y) return sbClick(y, body);
                    var sd = e.target.closest('[data-sbdel]'); if (sd) return unfollow(sd.dataset.sbdel);
                    var x = e.target.closest('[data-x],[data-rq],[data-del]'); if (!x) return;
                    if (x.dataset.rq) { var fr = F().list[+x.dataset.rq], d = fr && friendData[fr.id], a = d && d.accounts[mainAcc(fr.id)]; return offer({ r: fr.r, handle: a && a.handle, site: d && d.site }, '맞팔 요청'); }
                    if (x.dataset.del) return unfollow(F().list[+x.dataset.del].r);
                    var w = x.dataset.x;
                    if (w === 'token') {
                        var v = await H.ask('GitHub 토큰을 넣어 주세요. ' + REPO + ' 저장소의 Contents 읽기·쓰기 권한만 있으면 돼요. 이 기기에만 저장돼요. (비우면 연결 끊기)', '저장', false, '');
                        if (v == null) return sheetFriends(true);
                        v = v.trim(); setToken(v);
                        if (v) { try { await gh(''); H.toast('연결했어요'); shareLast = ''; shareArm(true); } catch (er) { H.toast(er.status === 401 ? '토큰이 틀려요' : er.status === 404 ? '저장소를 못 찾았어요 (이름 · 권한 확인)' : '연결하지 못했어요', 2400); } }
                        return sheetFriends(true);
                    }
                    if (w === 'copy') return H.copy(myCode());
                    if (w === 'send') { var t = '내 피드 친구 코드야. 피드 → 친구 → 친구 추가에 붙여 넣어 줘\n' + myCode(); if (navigator.share) navigator.share({ text: t }).catch(function () {}); else H.copy(t); return; }
                    if (w === 'new') {
                        if (!(await H.ask('코드를 바꿀까요? 지금 친구들은 새 코드를 다시 받아야 내 게시물을 볼 수 있어요.', '바꾸기', true))) return;
                        await setF(function (f2) { f2.share.key = newKey(); f2.share.n = (f2.share.n || 0) + 1; }); have = null; shareLast = ''; shareArm(true); H.toast('바꿨어요. 새 코드를 보내 주세요'); return sheetFriends(true);
                    }
                    var inp = body.querySelector('.ikf-add input');
                    if (w === 'paste') { if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then(function (v) { inp.value = (v || '').trim(); }).catch(function () { H.toast('칸을 길게 눌러 붙여 넣어 주세요'); }); return; }
                    if (w === 'add') {
                        var c = codeRead(inp.value);
                        if (!c) return H.toast('코드가 이상해요. FEED1. 로 시작하는 걸 통째로 붙여 넣어 주세요', 2500);
                        if (c.r.toLowerCase() === REPO.toLowerCase()) return H.toast('내 코드예요 🙂');
                        if (!token()) return H.toast('먼저 GitHub를 연결해 주세요');
                        x.disabled = true;
                        var p = await peek(c); c.handle = p.handle; c.site = p.site;
                        await shareOn(); await follow(c); load(true);
                        if (p.fol) { H.toast('맞팔로우했어요'); sheetFriends(true); } else offer(c);
                    }
                };
            }

            // ---------- 사진 (친구 것은 잠겨 있어서 받아서 풀기)
            function imgTag(v, cls) { return '<img class="' + (cls || '') + '" data-fimg="' + esc(v) + '"' + (imgs[v] ? ' src="' + esc(imgs[v]) + '"' : '') + ' alt="">'; }
            function loadImgs(root) {
                (root || H.root).querySelectorAll('img[data-fimg]').forEach(function (el) {
                    var v = el.dataset.fimg; if (el.getAttribute('src')) return;
                    if (imgs[v]) { el.src = imgs[v]; return; }
                    var i = v.indexOf('|'), path = v.slice(i + 1);
                    if (/^sb:/.test(path)) {         // 공용 서버 사진
                        imgs[v] = '';
                        sbImg(path.slice(3)).then(function (u) { if (!u) { delete imgs[v]; return; } imgs[v] = u; (H.root.ownerDocument || document).querySelectorAll('img[data-fimg]').forEach(function (x) { if (x.dataset.fimg === v) x.src = u; }); });
                        return;
                    }
                    var fr = friendOf(v.slice(0, i)); if (!fr || fr.sb) return;
                    imgs[v] = '';
                    readOther(fr.r, fr.b, v.slice(i + 1)).then(function (t) { return t && unseal(fr.k, t); }).then(function (b) {
                        if (!b) return; imgs[v] = URL.createObjectURL(new Blob([b], { type: 'image/jpeg' }));
                        H.root.querySelectorAll('img[data-fimg]').forEach(function (x) { if (x.dataset.fimg === v) x.src = imgs[v]; });
                    }).catch(function () {});
                });
            }

            // ---------- insta-kit 에 끼우는 부분
            var wake = function () { if (alive() && !document.hidden) { load(); sbLoad(); } };
            var iv = setInterval(wake, o.poll);
            document.addEventListener('visibilitychange', wake);
            window.addEventListener('hashchange', hashReq);
            var started = false;
            function alive() {           // 피드 화면을 떠났으면 정리
                if (H.root.isConnected) { started = true; return true; }
                if (!started) return true;
                clearInterval(iv); document.removeEventListener('visibilitychange', wake); window.removeEventListener('hashchange', hashReq);
                return false;
            }
            return {
                onReady: function () { load(true); hashReq(); shareArm(); sbHash(); sbLoad(true); },
                onSave: function () { shareArm(); sbArm(); },
                afterRender: function (root) { loadImgs(root); },
                settings: function () { sheetSettings(); sbLoad(true); },
                topButtons: function () { return [{ id: 'friends', icon: 'addp', label: '피드 친구' }]; },
                onTop: function (id) { if (id === 'friends') { sheetFriends(); load(true); sbLoad(true); } return true; },
                account: function (k) { var p = fParse(k), d = p && friendData[p.id]; return d ? (d.accounts || {})[p.a] || {} : null; },
                avatar: function (k, cls) {
                    var p = fParse(k), d = p && friendData[p.id], a = d && (d.accounts || {})[p.a];
                    return a && a.photo ? imgTag(p.id + '|' + a.photo, 'ik-av ' + (cls || '')) : null;
                },
                img: function (p) { return p.fimg ? imgTag(p.fimg) : ''; },
                posts: function (every) {
                    var out = [];
                    Object.keys(friendData).forEach(function (fid) { (friendData[fid].posts || []).forEach(function (q) { if (every || fOn(fid, q.by)) out.push(view(q, fid)); }); });
                    return out;
                },
                mergeOwn: function (v) { if (myId()) others(v, myId(), v.id); },
                edit: function (p, fn) {         // 친구 게시물에 단 내 반응 → 내 공유 파일의 acts
                    return setF(function (f) {
                        var a = f.acts.filter(function (x) { return x.f === p.fr && x.pid === p.oid; })[0];
                        if (!a) { a = { f: p.fr, pid: p.oid, likes: [], comments: [] }; f.acts.push(a); }
                        fn(a); if (f.acts.length > 500) f.acts = f.acts.slice(-500);
                    });
                },
                mutual: function (k) { var p = fParse(k); return p ? fOn(p.id, p.a) && followsMe(p.id) : null; },   // 맞팔: 내가 이 계정을 팔로우 + 그 친구도 나를 팔로우
                storyKeys: function () { var ks = []; Object.keys(friendData).forEach(function (fid) { Object.keys(friendData[fid].accounts || {}).forEach(function (a) { if (fOn(fid, a)) ks.push('f.' + fid + '.' + a); }); }); return ks; },
                profile: function (k) {
                    var p = fParse(k);
                    if (!p) { var acc = H.api.account(k); return Object.keys(friendData).length || F().reqs.length ? { stats: acc.followers != null ? null : counts(k) } : null; }
                    var d = friendData[p.id] || {}, st = d.stat && d.stat[p.a], on = fOn(p.id, p.a);
                    var allK = Object.keys(d.accounts || {}).map(function (a) { return 'f.' + p.id + '.' + a; });
                    return {
                        stats: Array.isArray(st) ? st : null,
                        by: on ? '<p class="ikf-fby">' + H.av(ME, 'xs') + '<span><b>' + esc(H.handle(ME)) + '</b>님이 팔로우합니다</span></p>' : '',
                        buttons: (on ? '<button type="button" data-unf="' + esc(k) + '">팔로잉 ▾</button>' : '<button type="button" class="ikf-pri" data-fon="' + esc(k) + '">' + (p.a === 'me' && fIn(p.id, ME) ? '맞팔로우 하기' : '팔로우') + '</button>') + '<button type="button" data-ffopen="1">친구</button>',
                        extra: allK.length > 1 ? '<div class="ikf-accs"><p><b>이 친구의 다른 계정</b><small>계정마다 따로 팔로우해요</small></p><div class="ikf-accrow">' + allK.filter(function (x) { return x !== k; }).map(function (x) {
                            var q = fParse(x), xo = fOn(q.id, q.a);
                            return '<div class="ikf-acc"><span data-prof="' + esc(x) + '">' + H.av(x, 'acc') + '</span><b data-prof="' + esc(x) + '">' + esc(H.handle(x)) + '</b><small>' + esc(H.name(x)) + '</small>' +
                                (xo ? '<button type="button" data-unf="' + esc(x) + '">팔로잉</button>' : '<button type="button" class="ikf-pri" data-fon="' + esc(x) + '">팔로우</button>') + '</div>';
                        }).join('') + '</div></div>' : ''
                    };
                },
                events: function () {
                    var ev = [], f = F();
                    Object.keys(friendData).forEach(function (g) {
                        var x = myId() && (friendData[g].following || []).filter(function (y) { return y.id === myId(); })[0], a = mainAcc(g);
                        if (x && a) { var k = 'fol:' + g; if (!x.at && !f.seen[k]) f.seen[k] = H.stamp(); ev.push({ who: 'f.' + g + '.' + a, at: x.at || f.seen[k], msg: '님이 회원님을 팔로우하기 시작했어요.' }); }
                    });
                    H.posts().forEach(function (p) {      // 친구가 내 게시물에 단 좋아요 (처음 본 때)
                        var v = { likes: [], comments: [] }; if (myId()) others(v, myId(), p.id);
                        v.likes.forEach(function (lk) { var k = 'lk:' + p.id + ':' + lk; if (!f.seen[k]) f.seen[k] = H.stamp(); ev.push({ t: 'like', who: lk, at: f.seen[k], p: H.api.post(p.id) }); });
                    });
                    sbRq.forEach(function (q) {          // 공용 서버 팔로우 요청
                        ev.push({ whoName: q.handle || q.name, at: q.at, msg: '님이 팔로우를 요청했어요. (공용 서버)',
                            right: '<span class="ikf-rq"><button type="button" class="ikf-pri" data-sbok="' + esc(q.aid) + '">수락</button><button type="button" data-sbno="' + esc(q.aid) + '">삭제</button></span>' });
                    });
                    f.reqs.forEach(function (q) {
                        ev.push({ whoName: q.handle || q.name || q.r, at: q.at, msg: '님이 회원님을 팔로우하고 맞팔을 요청했어요.',
                            right: '<span class="ikf-rq"><button type="button" class="ikf-pri" data-ffok="' + esc(q.r) + '">수락</button><button type="button" data-ffno="' + esc(q.r) + '">삭제</button></span>' });
                    });
                    return ev;
                },
                onClick: function (t) {
                    var x;
                    if ((x = t.closest('[data-sbok],[data-sbno]'))) { x.disabled = true; sbAnswer(x.dataset.sbok || x.dataset.sbno, !!x.dataset.sbok); return true; }
                    if ((x = t.closest('[data-ffok]'))) { x.disabled = true; accept(x.dataset.ffok); return true; }
                    if ((x = t.closest('[data-ffno]'))) { var r = x.dataset.ffno; setF(function (f) { f.reqs = f.reqs.filter(function (q) { return q.r !== r; }); }); return true; }
                    if ((x = t.closest('[data-fon]'))) { accFollow(x.dataset.fon, true); return true; }
                    if ((x = t.closest('[data-unf]'))) {
                        var k = x.dataset.unf, fr = friendOf((fParse(k) || {}).id); if (!fr) return true;
                        H.menu(x, [['이 계정 팔로우 취소', function () { accFollow(k, false); }], ['친구 끊기 (모든 계정)', function () { unfollow(fr.r); }, true]]);
                        return true;
                    }
                    if (t.closest('[data-ffopen]')) { sheetFriends(); load(true); return true; }
                    return false;
                }
            };
        };
    }

    function injectCSS() {
        if (document.getElementById('ikf-css')) return;
        var st = document.createElement('style'); st.id = 'ikf-css';
        st.textContent = [
            '.ikf{padding:6px 16px 28px;background:#f2f2f7;min-height:100%;color:#0c1014}',
            '.ikf-hero{text-align:center;padding:14px 8px 6px}.ikf-hic{width:60px;height:60px;border-radius:50%;margin:0 auto 10px;display:grid;place-items:center;color:#fff;background:linear-gradient(135deg,#ffb13b,#ff3f6c 55%,#a64bf4)}',
            '.ikf-hic .ik-i{width:30px;height:30px}.ikf-hero b{display:block;font-size:17px;font-weight:700}.ikf-hero p{margin:4px 0 0!important;font-size:13px;color:#737373;line-height:1.45}',
            '.ikf-h{margin:22px 4px 7px!important;font-size:13px;font-weight:600;color:#6d6d72}.ikf-h em{font-style:normal;color:#a0a0a5}',
            '.ikf-grp{background:#fff;border-radius:14px;overflow:hidden}.ikf-li{display:flex;align-items:center;gap:12px;padding:12px 14px;min-height:52px}',
            '.ikf-li>span,.ikf-t{flex:1;min-width:0}.ikf-li b,.ikf-t b{display:block;font-size:15px;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ikf-li small,.ikf-t small{display:block;color:#8e8e93;font-size:12px;margin-top:2px;line-height:1.35}',
            '.ikf-sm{flex:none;border:0;border-radius:8px;background:#efefef;font-size:13px;font-weight:600;padding:7px 12px}',
            '.ikf-tg{-webkit-appearance:none;appearance:none;flex:none;width:51px;height:31px;border-radius:16px;background:#e9e9ea;position:relative;margin:0;cursor:pointer;transition:background .2s}',
            '.ikf-tg::after{content:"";position:absolute;top:2px;left:2px;width:27px;height:27px;border-radius:50%;background:#fff;box-shadow:0 2px 5px rgba(0,0,0,.18);transition:transform .2s}.ikf-tg:checked{background:#34c759}.ikf-tg:checked::after{transform:translateX(20px)}',
            '.ikf-code{margin-top:10px;background:#fff;border-radius:14px;padding:14px}.ikf-code small{display:block;font-size:12px;color:#8e8e93}',
            '.ikf-code code{display:block;margin:6px 0 12px;padding:10px 12px;background:#f2f2f7;border-radius:10px;font:12.5px ui-monospace,Menlo,monospace;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
            '.ikf-two{display:flex;gap:8px}.ikf-two button{flex:1;height:38px;border:0;border-radius:10px;background:#efefef;font-size:14px;font-weight:600}.ikf-two button.pri{background:#0095f6;color:#fff!important}',
            '.ikf-link{display:block;margin:10px auto 0;border:0;background:none;color:#8e8e93!important;font-size:12.5px}',
            '.ikf-add{display:flex;align-items:center;background:#fff;border-radius:14px;padding:4px 4px 4px 14px}.ikf-add input{flex:1;min-width:0;border:0;outline:0;background:none;font-size:16px;height:40px}',
            '.ikf-add button{flex:none;border:0;border-radius:10px;background:#f2f2f7;color:#0095f6!important;font-size:13px;font-weight:600;padding:9px 12px}',
            '.ikf-go{display:block;width:100%;height:44px;margin-top:8px;border:0;border-radius:12px;background:#0095f6;color:#fff!important;font-size:15px;font-weight:600}.ikf-go:disabled{opacity:.5}',
            '.ikf-row{display:flex;align-items:center;gap:12px;padding:10px 14px}.ikf-row+.ikf-row{border-top:.5px solid #e3e3e8}.ikf-row .ik-av{width:44px;height:44px;font-size:17px}',
            '.ikf-row button{flex:none;border:0;border-radius:8px;background:#efefef;font-size:13px;font-weight:600;padding:7px 12px}',
            '.ikf-none{padding:16px;text-align:center;color:#8e8e93;font-size:13px}.ikf-note{margin:14px 4px 0!important;font-size:12px;color:#8e8e93;line-height:1.5}',
            '.ik .ikf-pri{background:#0095f6!important;color:#fff!important}',
            '.ikf-fby{margin-top:4px!important;font-size:12px;display:flex;align-items:center;gap:6px}.ikf-fby b{font-weight:600}',
            '.ikf-accs{padding:2px 0 16px}.ikf-accs>p{display:flex;align-items:baseline;justify-content:space-between;gap:8px;padding:0 16px 10px}.ikf-accs>p b{font-size:14px;font-weight:600}.ikf-accs>p small{font-size:12px;color:#737373}',
            '.ikf-accrow{display:flex;gap:8px;overflow-x:auto;padding:0 16px;scroll-snap-type:x mandatory;scrollbar-width:none}.ikf-accrow::-webkit-scrollbar{display:none}',
            '.ikf-acc{flex:none;width:140px;scroll-snap-align:start;display:flex;flex-direction:column;align-items:center;text-align:center;padding:16px 10px 12px;border:.5px solid #dbdbdb;border-radius:14px}',
            '.ikf-acc>span{cursor:pointer;margin-bottom:8px}.ik .ik-av.acc{width:64px;height:64px;font-size:24px}',
            '.ikf-acc b,.ikf-acc small{display:block;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ikf-acc b{font-size:13px;font-weight:600;cursor:pointer}.ikf-acc small{font-size:12px;color:#737373;min-height:15px}',
            '.ikf-acc button{width:100%;margin-top:10px;border:0;border-radius:8px;height:30px;font-size:13px;font-weight:600;background:#efefef}',
            '.ikf button.ikf-li{width:100%;border:0;background:none;text-align:left;font:inherit;color:inherit;cursor:pointer}.ikf button.ikf-li+button.ikf-li{border-top:.5px solid #e3e3e8}',
            '.ikf-sbmail{margin-top:8px}.ikf-sbres .ikf-row small{flex:none;font-size:12px;color:#8e8e93}',
            '.ikf-chev{flex:none;font-style:normal;color:#c4c4c7;font-size:20px;line-height:1}',
            '.ikf-rq{flex:none;display:flex;gap:6px}.ikf-rq button{border:0;border-radius:8px;background:#efefef;font-size:13px;font-weight:600;padding:7px 12px}'
        ].join('\n');
        document.head.appendChild(st);
    }

    global.InstaFriends = InstaFriends;
})(typeof window !== 'undefined' ? window : this);
