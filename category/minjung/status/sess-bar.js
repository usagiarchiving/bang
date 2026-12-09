/* 같이 하기 타이머 — Status · 김민정 메인 · 마이홈 · 다이어리가 다 이 하나를 씀 (window.SessBar)
   데이터: minjung/minjung.json → settings.status.session { act, name, at, paused, pausedMs } · .sessUi { look, x, y } · .eatStop
   타이머는 '같이 하기'를 켰을 때만. 하는 일·식사 같은 기록은 기록일 뿐 (타이머 안 켬)
   실시간: 같은 폰(메인 ↔ Status ↔ 다른 탭) = BroadcastChannel 로 바로 · 다른 기기 = 화면이 보일 때 20초마다 다시 읽음
   SessBar.create(host)  : 타이머 화면만 (host 가 데이터·저장을 맡음 — Status 가 이걸 씀)
   SessBar.mount(anchor, opts) : 파일에서 읽고 쓰는 타이머 (메인·마이홈·다이어리) — anchor 가 화면에서 사라지면 같이 사라짐 */
(function () {
    if (window.SessBar) return;
    const DATA = 'minjung/minjung.json', TALK = 'minjung/letters.json';
    const LOOKS = [['cap', '미니 캡슐'], ['glass', '글라스 카드'], ['clear', '투명 미니멀']];
    const GROUP = { 숙면: 'sleep', 공부: 'study', 작업: 'work', 독서: 'mind', 마음: 'mind', 운동: 'body', 집안일: 'life', 요리: 'life', 식사: 'life', 장보기: 'life', 취미: 'fun' };
    const SYNC = ['session', 'sessUi', 'eatStop'];   // 실시간으로 맞추는 settings.status 칸
    const pad = n => String(n).padStart(2, '0');
    const durTxt = ms => { const m = Math.round(ms / 60000), h = Math.floor(m / 60); return h ? `${h}시간${m % 60 ? ' ' + (m % 60) + '분' : ''}` : `${m}분`; };
    const sessMs = x => { if (!x) return 0; const now = x.paused ? Date.parse(x.paused) : Date.now(); return Math.max(0, now - Date.parse(x.at) - (x.pausedMs || 0)); };
    const pick = s => { const o = {}; SYNC.forEach(k => { o[k] = s ? s[k] : undefined; }); return o; };
    // 잠깐 ↔ 계속 (멈춘 시간은 pausedMs 에 모음)
    const togglePause = x => x.paused
        ? Object.assign({}, x, { paused: undefined, pausedMs: (x.pausedMs || 0) + (Date.now() - Date.parse(x.paused)) })
        : Object.assign({}, x, { paused: new Date().toISOString() });
    // 끝낼 때 대화에 남는 줄 (Status 와 같은 모양)
    const endRow = (x, ms, at, id) => Object.assign({ id, prevSess: x, from: 'me', kind: 'act', src: 'record',
        text: x.act === '숙면' ? '■ ' + durTxt(ms) + ' 잠 · 일어남' : '■ ' + (x.name || x.act) + ' ' + durTxt(ms) + ' 끝' + (x.solo ? ' (혼자)' : ''),
        act: x.act, name: x.name || '', mins: Math.round(ms / 60000), start: x.at, at }, x.solo ? { solo: true } : {});

    /* ---- 같은 폰 안 실시간 (메인 · Status iframe · 다른 탭) ---- */
    const bus = (() => { try { return new BroadcastChannel('mj-sess'); } catch (e) { return null; } })();
    const subs = new Set();
    if (bus) bus.onmessage = e => { const d = e.data || {}; subs.forEach(f => { try { f(d); } catch (er) { console.warn(er); } }); };
    const post = status => { if (bus) try { bus.postMessage(pick(status)); } catch (e) {} };
    const listen = f => { subs.add(f); return () => subs.delete(f); };

    // 예쁜 확인 창 (브라우저 기본 팝업 대신): ask(글, 확인 버튼) → Promise<boolean> · 확인 버튼이 없으면 알림만
    function ask(msg, okText) {
        return new Promise(res => {
            const bg = document.createElement('div'); bg.className = 'st-sess-ask st-sess-out';
            bg.innerHTML = `<div class="box" role="dialog" aria-modal="true"><i class="ht"></i><p></p><div class="row">${okText ? '<button type="button" data-no>취소</button>' : ''}<button type="button" data-ok class="ok">${okText || '알겠어요'}</button></div></div>`;
            bg.querySelector('p').textContent = msg;
            document.body.appendChild(bg);
            requestAnimationFrame(() => bg.classList.add('on'));
            const fin = v => { bg.classList.remove('on'); setTimeout(() => bg.remove(), 200); res(v); };
            bg.addEventListener('click', e => { if (e.target.closest('[data-ok]')) fin(true); else if (e.target.closest('[data-no]') || e.target === bg) fin(false); });
            bg.querySelector('[data-ok]').focus();
        });
    }

    /* ---- 타이머 화면 (모양 3가지 · 꾹 눌러 고르기·옮기기) ----
       host: { get() → { session, sessUi }, pause(), end(), saveUi(ui), fix?(), out?: 다른 화면용 클래스 } */
    function create(host) {
        const bar = document.createElement('div'), sel = document.createElement('div');
        bar.className = 'st-sess' + (host.out ? ' st-sess-out' : ''); bar.hidden = true;
        bar.innerHTML = '<div class="hd"><i class="ht"></i><span class="n"></span></div><b class="tm"></b><small class="cap">WITH SION</small>'
            + '<div class="bt"><button type="button" data-sp><i>Ⅱ</i><span>잠깐</span></button><button type="button" data-se><i>■</i><span>끝</span></button></div>';
        sel.className = 'st-sess-pick' + (host.out ? ' st-sess-out' : ''); sel.hidden = true;
        sel.innerHTML = LOOKS.map(([k, t]) => `<button type="button" data-look="${k}">${t}</button>`).join('') + '<button type="button" data-sreset>제자리</button><button type="button" data-sdone>완료</button>';
        document.body.append(bar, sel);
        let draft = null;   // 고르는 중인 모양·자리 (완료 전까지는 저장 안 함)
        const ui = () => Object.assign({ look: 'cap' }, draft || host.get().sessUi || {});
        function place() {
            const u = ui(); bar.dataset.look = LOOKS.some(l => l[0] === u.look) ? u.look : 'cap';
            if (u.x == null) { bar.classList.remove('moved'); bar.style.left = bar.style.top = ''; }
            else {
                bar.classList.add('moved');
                const w = bar.offsetWidth, h = bar.offsetHeight;
                bar.style.left = Math.max(4, Math.min(innerWidth - w - 4, u.x * innerWidth - w / 2)) + 'px';
                bar.style.top = Math.max(4, Math.min(innerHeight - h - 4, u.y * innerHeight)) + 'px';
            }
            sel.querySelectorAll('[data-look]').forEach(b => b.classList.toggle('on', b.dataset.look === bar.dataset.look));
            if (!sel.hidden) {
                const r = bar.getBoundingClientRect(), pw = sel.offsetWidth, ph = sel.offsetHeight;
                sel.style.left = Math.max(6, Math.min(innerWidth - pw - 6, r.left + r.width / 2 - pw / 2)) + 'px';
                sel.style.top = (r.bottom + 8 + ph < innerHeight ? r.bottom + 8 : Math.max(6, r.top - ph - 8)) + 'px';
            }
        }
        let lastLook = '';
        function draw() {
            const x = host.get().session, was = bar.hidden;
            bar.hidden = !x; if (!x) { editOff(); return; }
            bar.querySelector('.n').textContent = x.name || (x.act === '숙면' ? '자는 중' : x.act);
            const sec = Math.floor(sessMs(x) / 1000), h = Math.floor(sec / 3600);
            bar.querySelector('.tm').textContent = (h ? h + ':' : '') + pad(Math.floor(sec / 60) % 60) + ':' + pad(sec % 60);
            const sp = bar.querySelector('[data-sp]'); sp.firstChild.textContent = x.paused ? '▶' : 'Ⅱ'; sp.lastChild.textContent = x.paused ? '계속' : '잠깐';
            bar.querySelector('.cap').textContent = x.paused ? '잠깐 쉬는 중' : (x.act === '숙면' ? 'GOOD NIGHT' : x.solo ? 'SOLO' : 'WITH SION');
            bar.classList.toggle('solo', !!x.solo);
            bar.classList.toggle('paused', !!x.paused); bar.dataset.g = GROUP[x.act] || 'etc';
            const key = JSON.stringify(ui());
            if (was || key !== lastLook) { lastLook = key; place(); }
        }
        // 꾹 누르면 모양 고르기 + 끌어서 옮기기
        let edit = false, hold = 0, swallow = false, drag = null;
        function editOn() { edit = true; swallow = true; draft = ui(); bar.classList.add('edit'); sel.hidden = false; place(); try { navigator.vibrate && navigator.vibrate(12); } catch (e) {} }
        function editOff() {
            swallow = false; if (!edit) return; edit = false; bar.classList.remove('edit'); sel.hidden = true;
            const u = draft; draft = null;
            if (u && JSON.stringify(u) !== JSON.stringify(Object.assign({ look: 'cap' }, host.get().sessUi || {}))) host.saveUi(u);
            place();
        }
        bar.addEventListener('contextmenu', e => e.preventDefault());
        bar.addEventListener('pointerdown', e => {
            if (edit) { const r = bar.getBoundingClientRect(); drag = { id: e.pointerId, dx: e.clientX - (r.left + r.width / 2), dy: e.clientY - r.top }; try { bar.setPointerCapture(e.pointerId); } catch (er) {} e.preventDefault(); return; }
            const x0 = e.clientX, y0 = e.clientY; clearTimeout(hold); hold = setTimeout(editOn, 480);
            const mv = ev => { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8) cancel(); };
            const cancel = () => { clearTimeout(hold); removeEventListener('pointermove', mv); removeEventListener('pointerup', cancel); removeEventListener('pointercancel', cancel); };
            addEventListener('pointermove', mv); addEventListener('pointerup', cancel); addEventListener('pointercancel', cancel);
        });
        bar.addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id) return; draft = Object.assign(ui(), { x: (e.clientX - drag.dx) / innerWidth, y: (e.clientY - drag.dy) / innerHeight }); place(); });
        const drop = () => { drag = null; }; bar.addEventListener('pointerup', drop); bar.addEventListener('pointercancel', drop);
        sel.addEventListener('click', e => {
            const b = e.target.closest('button'); if (!b) return;
            if (b.dataset.look) { draft = Object.assign(ui(), { look: b.dataset.look }); place(); requestAnimationFrame(place); return; }
            if (b.hasAttribute('data-sreset')) { const u = ui(); delete u.x; delete u.y; draft = u; place(); requestAnimationFrame(place); return; }
            if (b.hasAttribute('data-sdone')) editOff();
        });
        const outside = e => { if (edit && !e.target.closest('.st-sess, .st-sess-pick')) editOff(); };
        document.addEventListener('pointerdown', outside, true);
        bar.addEventListener('click', e => {
            if (edit || swallow) { swallow = false; return; }
            if (!host.get().session) return;
            if (e.target.closest('[data-sp]')) host.pause();
            else if (e.target.closest('[data-se]')) host.end();
            else if (host.fix && e.target.closest('.n, .tm')) host.fix();   // 이름·시간을 누르면 시간 고치기 (Status)
        });
        addEventListener('resize', place);
        const tick = setInterval(() => { if (host.alive && !host.alive()) return destroy(); draw(); }, 1000);
        function destroy() {
            clearInterval(tick); document.removeEventListener('pointerdown', outside, true); removeEventListener('resize', place);
            bar.remove(); sel.remove();
        }
        draw();
        return { draw, destroy, el: bar };
    }

    /* ---- 파일에서 읽고 쓰는 타이머 (메인 · 마이홈 · 다이어리) ----
       opts.peek(): 이 화면이 들고 있는 settings.status (메인) · opts.local(fn): 그 사본도 같이 고침
       opts.letters(fn): 이 화면이 들고 있는 대화 데이터도 바로 · opts.after(): 저장 뒤 */
    let live = null;   // 화면을 옮겨 다녀도 하나만
    // 사이트 전체 타이머 (index.html → script.js 가 한 번 붙임): 카테고리를 옮겨 다녀도 그대로 · 화면마다 따로 띄우지 않음
    //   그 뒤에 화면(김민정 · 마이홈 · 다이어리)이 mount 를 부르면 새로 띄우지 않고, 그 화면의 사본 고치기(local · letters · after)만 붙여 둠
    let global = null;
    const hooks = new Set();
    const hookList = own => [own].concat([...hooks].filter(h => { if (h.anchor.isConnected) return true; hooks.delete(h); return false; }).map(h => h.opts));
    function mount(anchor, opts) {
        opts = opts || {};
        if (global && !opts.global) {
            if (opts.local || opts.letters || opts.after) hooks.add({ anchor, opts });
            global.load();
            return;
        }
        if (live) live.stop();
        const gh = window.ghdb; if (!gh || !anchor) return;
        const repo = gh.repo();
        if (!document.getElementById('st-sessbar-css')) {
            const l = document.createElement('link'); l.id = 'st-sessbar-css'; l.rel = 'stylesheet';
            l.href = 'category/minjung/status/sess-bar.css?v=4'; document.head.appendChild(l);
        }
        let st = opts.peek ? pick(opts.peek()) : {}, busy = 0;
        const setSt = s => { st = pick(s); ui.draw(); };
        async function load() {
            if (busy) return;
            try { const d = await repo.readJSON(DATA, {}); if (busy) return; const s = ((d || {}).settings || {}).status || {};
                hookList(opts).forEach(o2 => { if (o2.local) try { o2.local(o => { SYNC.forEach(k => { if (s[k] === undefined) delete o[k]; else o[k] = s[k]; }); }); } catch (e) { console.warn(e); } });
                setSt(s); } catch (e) { console.warn('sess', e); }
        }
        // settings.status 만 고쳐서 저장 (가져온 최신 파일 위에) · 바로 화면·다른 창에도
        async function save(msg, fn, extra) {
            if (!gh.hasToken()) { ask('저장하려면 GitHub 토큰이 필요해요.'); return; }
            const fix = s => { fn(s); Object.keys(s).forEach(k => s[k] === undefined && delete s[k]); return s; };
            const next = fix(Object.assign({}, st)); setSt(next); post(next);
            hookList(opts).forEach(o2 => { if (o2.local) try { o2.local(fix); } catch (e) { console.warn(e); } });
            busy++;
            try {
                await repo.commit(msg, {}, Object.assign({ [DATA]: { fallback: {}, mutate: c => { c = c || {}; c.settings = c.settings || {}; c.settings.status = fix(Object.assign({}, c.settings.status || {})); return c; } } }, extra || {}));
            } catch (e) { console.warn(e); ask('저장하지 못했어요. 다시 해 주세요.'); busy--; return load(); }
            busy--;
            hookList(opts).forEach(o2 => { if (o2.after) try { o2.after(); } catch (e) {} });
        }
        const ui = create({
            out: true,
            get: () => st,
            alive: () => anchor.isConnected,
            saveUi: u => save('Status: 같이 하기 타이머 모양·자리', s => { s.sessUi = u; }),
            pause: () => { const x = st.session; if (!x) return; const nx = togglePause(x);
                save(x.paused ? 'Status: 같이 하기 다시' : 'Status: 같이 하기 잠깐 멈춤', s => { if (s.session && s.session.at === x.at) s.session = nx; }); },
            end: () => { const x = st.session; if (!x) return;
                ask(x.solo ? '타이머를 끝낼까요?' : '같이 하기를 끝낼까요?', '끝내기').then(ok => {
                    if (!ok) return;
                    const at = new Date().toISOString(), rid = 'a' + Date.now().toString(36), row = endRow(x, sessMs(x), at, rid);
                    const talkFn = c => { c = c || {}; const t = c.status = c.status || {}; if ((t.talk || []).some(r => r.id === rid)) return c; row.prevMe = t.me || null; t.me = { acts: [], etc: '', at, row: rid }; t.talk = (t.talk || []).concat([row]).slice(-3000); return c; };
                    hookList(opts).forEach(o2 => { if (o2.letters) try { o2.letters(talkFn); } catch (e) { console.warn(e); } });
                    save('Status: ' + (x.solo ? '혼자 하기' : '같이 하기') + ' 끝', s => { if (s.session && s.session.at === x.at) s.session = undefined; if (x.act === '식사') s.eatStop = at; },   // 식사를 끝내면 밥 먹는 장면도 끝
                        { [TALK]: { fallback: {}, mutate: talkFn } })
                        .then(() => repo.api('/actions/workflows/letter.yml/dispatches', { method: 'POST', body: { ref: 'main', inputs: { mode: 'status', date: '' } } }).catch(e => console.warn('sion', e)));
                });
            }
        });
        const off = listen(d => { if (!busy) setSt(d); });   // 다른 창(Status 등)에서 바꾸면 바로
        const vis = () => { if (document.visibilityState === 'visible') load(); };
        // 다른 기기: 저장소의 minjung.json 이 바뀌면 바로 (ghdb.live) · 없으면 예전처럼 20초마다
        let poll = null, offLive = null;
        if (gh.live) offLive = gh.live.on(DATA, () => { if (!anchor.isConnected) return stop(); load(); }, anchor);
        else { document.addEventListener('visibilitychange', vis); poll = setInterval(() => { if (!anchor.isConnected) return stop(); if (document.visibilityState === 'visible') load(); }, 20000); }
        function stop() { clearInterval(poll); if (offLive) offLive(); off(); document.removeEventListener('visibilitychange', vis); ui.destroy(); if (live && live.stop === stop) live = null; }
        live = { stop, load, refresh: () => { if (opts.peek) setSt(opts.peek()); } };
        if (opts.global) global = live;
        if (!opts.peek) load(); else setTimeout(load, 1500);
    }
    const reload = () => { if (global) global.load(); else if (live) live.refresh(); };
    const hasGlobal = () => !!global;

    window.SessBar = { create, mount, reload, post, listen, ask, togglePause, sessMs, endRow, durTxt, hasGlobal };
})();
