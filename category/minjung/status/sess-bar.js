/* 같이 하기 타이머를 Status 밖(마이홈·다이어리)에도 띄움
   데이터: minjung/minjung.json → settings.status.session { act, name, at, paused, pausedMs } · settings.status.sessUi { look, x, y }
   끝내면 Status 와 똑같이 minjung/letters.json status.talk 에 '■ … 끝' 줄 + 시온 반응(letter.yml status)
   사용: import { mountSess } from '…/sess-bar.js'; mountSess(이 페이지의 아무 요소) — 그 요소가 사라지면 같이 사라짐 */
const DATA = 'minjung/minjung.json', TALK = 'minjung/letters.json';
const LOOKS = [['cap', '미니 캡슐'], ['glass', '글라스 카드'], ['clear', '투명 미니멀']];
const GROUP = { 숙면: 'sleep', 공부: 'study', 작업: 'work', 독서: 'mind', 마음: 'mind', 운동: 'body', 집안일: 'life', 요리: 'life', 식사: 'life', 장보기: 'life', 취미: 'fun' };
const pad = n => String(n).padStart(2, '0');
const durTxt = ms => { const m = Math.round(ms / 60000), h = Math.floor(m / 60); return h ? `${h}시간${m % 60 ? ' ' + (m % 60) + '분' : ''}` : `${m}분`; };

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
let live = null;   // 페이지를 옮겨 다녀도 하나만
export function reloadSess() { if (live) live.load(); }

export function mountSess(anchor, opts) {
    opts = opts || {};   // peek(): 이 페이지가 들고 있는 settings.status (있으면 파일 대신) · local(fn): 그 사본도 같이 고침 · after(): 저장 뒤
    if (live) live.stop();
    const gh = window.ghdb; if (!gh || !anchor) return;
    const repo = gh.repo();
    if (!document.getElementById('st-sessbar-css')) {
        const l = document.createElement('link'); l.id = 'st-sessbar-css'; l.rel = 'stylesheet';
        l.href = 'category/minjung/status/sess-bar.css?v=2'; document.head.appendChild(l);
    }
    let st = {};   // settings.status 중 session · sessUi
    const bar = document.createElement('div');
    bar.className = 'st-sess st-sess-out'; bar.hidden = true;
    bar.innerHTML = '<div class="hd"><i class="ht"></i><span class="n"></span></div><b class="tm"></b><small class="cap">WITH SION</small>'
        + '<div class="bt"><button type="button" data-sp><i>Ⅱ</i><span>잠깐</span></button><button type="button" data-se><i>■</i><span>끝</span></button></div>';
    const pick = document.createElement('div');
    pick.className = 'st-sess-pick st-sess-out'; pick.hidden = true;
    pick.innerHTML = LOOKS.map(([k, t]) => `<button type="button" data-look="${k}">${t}</button>`).join('') + '<button type="button" data-sreset>제자리</button><button type="button" data-sdone>완료</button>';
    document.body.append(bar, pick);

    const ui = () => Object.assign({ look: 'cap' }, st.sessUi || {});
    const ms = () => { const x = st.session; if (!x) return 0; const now = x.paused ? Date.parse(x.paused) : Date.now(); return Math.max(0, now - Date.parse(x.at) - (x.pausedMs || 0)); };
    function place() {
        const u = ui(); bar.dataset.look = LOOKS.some(l => l[0] === u.look) ? u.look : 'cap';
        if (u.x == null) { bar.classList.remove('moved'); bar.style.left = bar.style.top = ''; }
        else {
            bar.classList.add('moved');
            const w = bar.offsetWidth, h = bar.offsetHeight;
            bar.style.left = Math.max(4, Math.min(innerWidth - w - 4, u.x * innerWidth - w / 2)) + 'px';
            bar.style.top = Math.max(4, Math.min(innerHeight - h - 4, u.y * innerHeight)) + 'px';
        }
        pick.querySelectorAll('[data-look]').forEach(b => b.classList.toggle('on', b.dataset.look === bar.dataset.look));
        if (!pick.hidden) { const r = bar.getBoundingClientRect(), pw = pick.offsetWidth, ph = pick.offsetHeight;
            pick.style.left = Math.max(6, Math.min(innerWidth - pw - 6, r.left + r.width / 2 - pw / 2)) + 'px';
            pick.style.top = (r.bottom + 8 + ph < innerHeight ? r.bottom + 8 : Math.max(6, r.top - ph - 8)) + 'px'; }
    }
    function draw() {
        if (!anchor.isConnected) return stop();
        const x = st.session, was = bar.hidden; bar.hidden = !x; if (!x) { editOff(); return; }
        bar.querySelector('.n').textContent = x.name || (x.act === '숙면' ? '자는 중' : x.act);
        const sec = Math.floor(ms() / 1000), h = Math.floor(sec / 3600);
        bar.querySelector('.tm').textContent = (h ? h + ':' : '') + pad(Math.floor(sec / 60) % 60) + ':' + pad(sec % 60);
        const sp = bar.querySelector('[data-sp]'); sp.firstChild.textContent = x.paused ? '▶' : 'Ⅱ'; sp.lastChild.textContent = x.paused ? '계속' : '잠깐';
        bar.querySelector('.cap').textContent = x.paused ? '잠깐 쉬는 중' : (x.act === '숙면' ? 'GOOD NIGHT' : 'WITH SION');
        bar.classList.toggle('paused', !!x.paused); bar.dataset.g = GROUP[x.act] || 'etc';
        if (was || bar.dataset.look !== ui().look) place();
    }
    let busy = false;
    async function load() {
        if (busy) return;
        try { const s = opts.peek ? (opts.peek() || {}) : ((((await repo.readJSON(DATA, {})) || {}).settings || {}).status || {}); st = { session: s.session, sessUi: s.sessUi }; } catch (e) { console.warn('sess', e); }
        draw();
    }
    // settings.status 만 고쳐서 저장 (가져온 최신 파일 위에)
    async function save(msg, fn, extra) {
        if (!gh.hasToken()) { ask('저장하려면 GitHub 토큰이 필요해요.'); return load(); }
        busy = true;
        if (opts.local) try { opts.local(s => { fn(s); Object.keys(s).forEach(k => s[k] === undefined && delete s[k]); }); } catch (e) { console.warn(e); }
        try {
            await repo.commit(msg, {}, Object.assign({ [DATA]: { fallback: {}, mutate: c => { c = c || {}; c.settings = c.settings || {}; const s = c.settings.status = Object.assign({}, c.settings.status || {}); fn(s); Object.keys(s).forEach(k => s[k] === undefined && delete s[k]); return c; } } }, extra || {}));
        } catch (e) { console.warn(e); ask('저장하지 못했어요. 다시 해 주세요.'); }
        busy = false; load(); if (opts.after) try { opts.after(); } catch (e) {}
    }
    function pause() {
        const x = st.session; if (!x) return;
        const nx = x.paused ? Object.assign({}, x, { paused: undefined, pausedMs: (x.pausedMs || 0) + (Date.now() - Date.parse(x.paused)) }) : Object.assign({}, x, { paused: new Date().toISOString() });
        if (!nx.paused) delete nx.paused;
        st.session = nx; draw();
        save(x.paused ? 'Status: 같이 하기 다시' : 'Status: 같이 하기 잠깐 멈춤', s => { if (s.session && s.session.at === x.at) s.session = nx; });
    }
    function end() {
        const x = st.session; if (!x) return;
        ask('같이 하기를 끝낼까요?', '끝내기').then(ok => { if (ok) endNow(x); });
    }
    function endNow(x) {
        const m = ms(), at = new Date().toISOString(), rid = 'a' + Date.now().toString(36);
        st.session = undefined; draw();
        const row = { id: rid, prevSess: x, from: 'me', kind: 'act', src: 'record', text: x.act === '숙면' ? '■ ' + durTxt(m) + ' 잠 · 일어남' : '■ ' + (x.name || x.act) + ' ' + durTxt(m) + ' 끝', act: x.act, name: x.name || '', mins: Math.round(m / 60000), start: x.at, at };
        const talkFn = c => { c = c || {}; const t = c.status = c.status || {}; row.prevMe = t.me || null; t.me = { acts: [], etc: '', at, row: rid }; t.talk = (t.talk || []).concat([row]).slice(-200); return c; };
        if (opts.letters) try { opts.letters(talkFn); } catch (e) { console.warn(e); }   // 이 화면이 들고 있는 대화 데이터도 바로 (Status 를 열면 곧바로 끝난 상태)
        save('Status: 같이 하기 끝', s => { if (s.session && s.session.at === x.at) s.session = undefined; s.sessEndAt = at; if (x.act === '식사') s.eatStop = at; }, {
            [TALK]: { fallback: {}, mutate: c => { c = c || {}; const t = c.status = c.status || {}; if ((t.talk || []).some(r => r.id === rid)) return c; row.prevMe = t.me || null; t.me = { acts: [], etc: '', at, row: rid }; t.talk = (t.talk || []).concat([row]).slice(-200); return c; } }
        }).then(() => repo.api('/actions/workflows/letter.yml/dispatches', { method: 'POST', body: { ref: 'main', inputs: { mode: 'status', date: '' } } }).catch(e => console.warn('sion', e)));
    }

    // 꾹 누르면 모양 고르기 + 끌어서 옮기기 (Status 와 같은 설정)
    let edit = false, hold = 0, swallow = false, drag = null, before = '';
    function editOn() { edit = true; swallow = true; before = JSON.stringify(ui()); bar.classList.add('edit'); pick.hidden = false; place(); try { navigator.vibrate && navigator.vibrate(12); } catch (e) {} }
    function editOff() {
        swallow = false; if (!edit) return; edit = false; bar.classList.remove('edit'); pick.hidden = true;
        const u = ui(); if (JSON.stringify(u) !== before) save('Status: 같이 하기 타이머 모양·자리', s => { s.sessUi = u; });
    }
    bar.addEventListener('contextmenu', e => e.preventDefault());
    bar.addEventListener('pointerdown', e => {
        if (edit) { const r = bar.getBoundingClientRect(); drag = { id: e.pointerId, dx: e.clientX - (r.left + r.width / 2), dy: e.clientY - r.top }; try { bar.setPointerCapture(e.pointerId); } catch (er) {} e.preventDefault(); return; }
        const x0 = e.clientX, y0 = e.clientY; clearTimeout(hold); hold = setTimeout(editOn, 480);
        const mv = ev => { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8) cancel(); };
        const cancel = () => { clearTimeout(hold); removeEventListener('pointermove', mv); removeEventListener('pointerup', cancel); removeEventListener('pointercancel', cancel); };
        addEventListener('pointermove', mv); addEventListener('pointerup', cancel); addEventListener('pointercancel', cancel);
    });
    bar.addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id) return; st.sessUi = Object.assign(ui(), { x: (e.clientX - drag.dx) / innerWidth, y: (e.clientY - drag.dy) / innerHeight }); place(); });
    const drop = () => { drag = null; }; bar.addEventListener('pointerup', drop); bar.addEventListener('pointercancel', drop);
    pick.addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.look) { st.sessUi = Object.assign(ui(), { look: b.dataset.look }); place(); requestAnimationFrame(place); return; }
        if (b.hasAttribute('data-sreset')) { const u = ui(); delete u.x; delete u.y; st.sessUi = u; place(); requestAnimationFrame(place); return; }
        if (b.hasAttribute('data-sdone')) editOff();
    });
    const outside = e => { if (edit && !e.target.closest('.st-sess, .st-sess-pick')) editOff(); };
    document.addEventListener('pointerdown', outside, true);
    bar.addEventListener('click', e => {
        if (edit || swallow) { swallow = false; return; }
        if (e.target.closest('[data-sp]')) pause();
        else if (e.target.closest('[data-se]')) end();
    });

    const vis = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', vis);
    addEventListener('resize', place);
    const tick = setInterval(draw, 1000), poll = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 60000);
    function stop() {
        clearInterval(tick); clearInterval(poll);
        document.removeEventListener('visibilitychange', vis); document.removeEventListener('pointerdown', outside, true); removeEventListener('resize', place);
        bar.remove(); pick.remove(); if (live && live.stop === stop) live = null;
    }
    live = { stop, load };
    load();
}
