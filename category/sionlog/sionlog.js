/* ==========================================================================
   기록 보관함 — 시온이랑 주고받은 것 날짜별로 다시 보기 · 찾기 (읽기만)
   - minjung/letters.json (요즘) + minjung/archive/chat-YYYY-MM.json (지난달까지 · letter.py archive_chat)
   - 목록 미리보기: diary/receipt.json notes[날짜] (다이어리 영수증의 시온 한마디)
   - 본문 위: 김민정 → 다이어리 → Daily 카드 (letters.json briefs) · 아래: 그날 시온이랑 한 것 시간순
   ========================================================================== */
import { esc, noOoc, KDOW } from '../common.js?v=1';

const WX = { '맑음': '☀︎', '구름 조금': '⛅︎', '흐림': '☁︎', '안개': '≋', '이슬비': '☂︎', '비': '☂︎', '눈': '❄︎', '소나기': '☔︎', '뇌우': 'ϟ' };
const KIND = { chat: '메시지', talk: '옆에서', call: '통화', letter: '편지', insta: '인스타' };
const D = { days: {}, keys: [], notes: {}, ready: false };
let st = { day: null, q: '', fold: new Set(), y: 0 };
try { st.fold = new Set(JSON.parse(localStorage.getItem('sl_fold') || '[]')); } catch (e) {}
let root, main;

/* ---------------- 날짜 ---------------- */
// 저장된 시각(+09:00 또는 Z) → 한국 날짜 · 시각
const kst = at => { const t = Date.parse(at); return isNaN(t) ? null : new Date(t + 9 * 3600e3).toISOString(); };
const dayOf = at => { const s = kst(at); return s ? s.slice(0, 10) : String(at || '').slice(0, 10); };
const hm = at => { const s = kst(at); return s ? s.slice(11, 16) : ''; };
const kDate = k => { const [y, m, d] = k.split('-').map(Number); return `${m}월 ${d}일 (${KDOW[new Date(y, m - 1, d).getDay()]})`; };
const short = k => { const [, m, d] = k.split('-'); return `${m}.${d}`; };
const dow = k => { const [y, m, d] = k.split('-').map(Number); return KDOW[new Date(y, m - 1, d).getDay()]; };
const sItem = x => typeof x === 'string' ? { text: x } : (x || { text: '' });

/* ---------------- 불러오기 ---------------- */
async function load() {
    const repo = window.ghdb.repo();
    const [L, R, I, idx] = await Promise.all([
        repo.readJSON('minjung/letters.json', {}),
        repo.readJSON('diary/receipt.json', {}).catch(() => ({})),
        repo.readJSON('minjung/insta.json', {}).catch(() => ({})),
        repo.readJSON('minjung/archive/index.json', { months: [] }).catch(() => ({ months: [] }))
    ]);
    let months = (idx && idx.months) || [];
    if (!months.length) months = ['2026-11'];   // index.json 생기기 전 (예전 기록)
    const arcs = await Promise.all(months.map(m => repo.readJSON(`minjung/archive/chat-${m}.json`, null).catch(() => null)));
    const seen = new Set(), days = {};
    const day = k => days[k] || (days[k] = { k, rows: [], brief: null, letter: null, digest: null });
    const add = (kind, r, extra) => {
        const id = kind + ':' + (r.id || r.at + (r.text || '').slice(0, 20));
        if (seen.has(id) || !r.at) return; seen.add(id);
        day(dayOf(r.at)).rows.push(Object.assign({ kind, at: r.at, from: r.from }, extra));
    };
    // 말 속 *행동* 은 말풍선에서 빼서 가운데 행동 줄로 (대화창처럼)
    const say = (kind, r, text, extra) => {
        const acts = [];
        const t = String(text || '').replace(/\*([^*\n]+)\*/g, (m, a) => { acts.push(a.trim()); return ' '; }).replace(/[ \t]{2,}/g, ' ').replace(/ *\n */g, '\n').trim();
        if (acts.filter(Boolean).length) add(kind, Object.assign({}, r, { id: (r.id || r.at) + '.act' }), { text: acts.filter(Boolean).join(' '), act: true });
        if (t || extra.img) add(kind, r, Object.assign({ text: t }, extra));
    };
    const chatRow = r => {
        if (r.kind === 'call') return add('call', r, { text: r.status === 'missed' ? '부재중 전화' : (r.text || '전화'), note: true });
        say('chat', r, noOoc(r.text), { img: r.img || '', stk: !!r.stk });
    };
    const talkRow = r => r.kind === 'act' ? add('talk', r, { text: noOoc(r.text).replace(/^\*+|\*+$/g, ''), act: true }) : say('talk', r, noOoc(r.text), { line: r.kind === 'line', img: r.img || '', stk: !!r.stk });
    const callRows = c => (c.lines || []).forEach((x, i) => x.text && add('call', Object.assign({ id: (c.id || c.at) + '.' + i, at: x.at || c.at }, x), { text: x.text }));
    const digest = (k, v) => { if (v && v.text && !day(k).digest) day(k).digest = v.text; };
    // 요즘 것 먼저 (같은 id 면 요즘 것이 이김)
    (L.chat || []).forEach(chatRow);
    ((L.status || {}).talk || []).forEach(talkRow);
    (L.calls || []).forEach(callRows);
    Object.entries(L.days || {}).forEach(([k, v]) => digest(k, v));
    arcs.forEach(a => {
        if (!a) return;
        (a.chat || []).forEach(chatRow);
        (a.talk || []).forEach(talkRow);
        (a.calls || []).forEach(callRows);
        (a.days || []).forEach(v => digest(v.date, v));
    });
    Object.entries(L.briefs || {}).forEach(([k, b]) => { day(k).brief = b; });
    Object.entries(L.letters || {}).forEach(([k, lt]) => { if (lt && lt.body) day(k).letter = lt; });
    (I.posts || []).forEach(p => {
        if (p.fr) return;
        if (p.by === 'sion' || p.by === 'minjung') add('insta', p, { from: p.by === 'sion' ? 'ai' : 'me', text: noOoc(p.text), img: p.img || p.fimg || '', post: true });
        (p.comments || []).forEach(c => { if (c.by === 'sion' || c.by === 'minjung') add('insta', c, { from: c.by === 'sion' ? 'ai' : 'me', text: noOoc(c.text) }); });
    });
    Object.values(days).forEach(d => d.rows.sort((a, b) => Date.parse(a.at) - Date.parse(b.at)));
    D.days = days;
    D.keys = Object.keys(days).filter(k => /^\d{4}-\d{2}-\d{2}$/.test(k)).sort().reverse();
    D.notes = (R && R.notes) || {};
    D.ready = true;
}

/* ---------------- 그리기 ---------------- */
const note = k => { const n = D.notes[k]; return n ? (typeof n === 'string' ? n : n.text || '') : ''; };

function listView() {
    if (!D.ready) return '<p class="sl-empty">불러오는 중…</p>';
    if (!D.keys.length) return '<p class="sl-empty">아직 기록이 없어요</p>';
    let html = '', mon = '';
    D.keys.forEach(k => {
        if (k.slice(0, 7) !== mon) { mon = k.slice(0, 7); html += `<button class="sl-mon${st.fold.has(mon) ? ' fold' : ''}" data-mon="${mon}" aria-expanded="${!st.fold.has(mon)}">${mon.replace('-', '.')}</button>`; }
        if (st.fold.has(mon)) return;
        const d = D.days[k], pv = note(k) || (d.digest || '').split('\n').find(l => l.trim() && !/^\[/.test(l)) || '';
        html += `<button class="sl-day" data-k="${k}"><span class="d">${short(k)}<small>${dow(k)}</small></span>${pv ? `<span class="pv">${esc(pv)}</span>` : ''}</button>`;
    });
    return `<div class="sl-list">${html}</div>`;
}

function dailyHtml(b, k) {
    const n = note(k), nh = n ? `<p class="sl-note">${esc(n)}</p>` : '';
    if (!b) return nh ? `<section class="sl-card sl-daily"><div class="sl-part">${nh}</div></section>` : '';
    const w = b.weather, f = b.fortune, items = (b.sion || []).map(sItem).filter(x => x.text);
    const card = (t, h) => `<div class="sl-part"><div class="sl-t">${t}</div><div class="sl-pc">${h}</div></div>`;
    const todos = done => (b.todos || []).map(t => typeof t === 'string' ? { text: t } : t).filter(t => !!t.done === done)
        .map(t => `<p class="sl-row${t.done ? ' done' : ''}"><span>To do</span><s>${esc(t.text)}</s></p>`).join('');
    return `${items.length ? `<div class="sl-rows sl-sion">${items.map((x, i) => `<div class="sl-b ai${i === items.length - 1 ? ' last' : ''}"><p>${esc(x.text)}</p>${i === items.length - 1 && b.at ? `<span class="tm">${hm(b.at)}</span>` : ''}</div>`).join('')}</div>` : ''}
        ${(b.alerts || []).map(a => `<div class="sl-alert"><span class="k">${esc(a.kind)}</span><span>${esc(a.text)}</span><span class="tm">${hm(a.at)}</span></div>`).join('')}
        <section class="sl-card sl-daily">${w ? card('Weather', `<div class="sl-wx"><span class="ic">${WX[w.desc] || '·'}</span><div><b>${esc(w.desc)} ${w.now}°</b><span>${w.min}° / ${w.max}° · 비 ${w.rain}% · ${esc(w.place)}</span></div></div>`) : ''}
        ${f ? card('Fortune', `<div class="sl-fo"><span class="rk"><b>${f.rank}</b>위</span><div><span class="sg">${esc(f.sign)} · おは朝</span>
            ${(f.ko && f.ko.length ? f.ko : f.jp || []).map((t, i, a) => `<p${i === a.length - 1 && a.length > 1 ? ' class="lucky"' : ''}>${i === a.length - 1 && a.length > 1 ? '♡ ' : ''}${esc(t)}</p>`).join('')}</div></div>`) : ''}
        ${card('Today', (b.schedule || []).map(e => `<p class="sl-row"><span>${esc(e.time)}</span>${esc(e.title)}</p>`).join('') + todos(false) +
            (b.ddays || []).map(d => `<p class="sl-row"><span>D-${d.left || 'DAY'}</span>${esc(d.title)}</p>`).join('') + todos(true) || '<p class="sl-none">일정이 없었어요</p>')}${nh}</section>`;
}

// 대화처럼: 시온 왼쪽 · 민정 오른쪽 말풍선 · 종류(메시지/옆에서/통화/인스타)가 바뀌면 가운데 작은 머리 · 행동·전화 기록은 가운데 회색 줄
function rowsHtml(rows) {
    let out = '', kind = '';
    rows.forEach((r, i) => {
        const nx = rows[i + 1], me = r.from !== 'ai' || r.line;
        if (r.kind !== kind) { kind = r.kind; out += `<div class="sl-k"><span>${KIND[r.kind]} · ${hm(r.at)}</span></div>`; }
        const text = r.text;
        if (r.act || r.note) { out += `<p class="sl-act">${r.act && !/^[🐰🐱]/u.test(text || '') ? `<b>${me ? '🐰' : '🐱'}</b>` : ''}${hl(text)}</p>`; return; }
        const last = !nx || nx.kind !== r.kind || (nx.from !== 'ai' || nx.line) !== me || nx.act || nx.note || hm(nx.at) !== hm(r.at);
        const pic = r.img ? `<img class="sl-pic${r.stk ? ' stk' : ''}" src="${esc(r.img)}" alt="" loading="lazy">` : '';
        out += `<div class="sl-b ${me ? 'me' : 'ai'}${last ? ' last' : ''}${pic ? ' has-pic' : ''}"><div class="sl-bw">${pic}${text || r.post ? `<p>${r.post ? '<i>게시물</i>' : ''}${hl(text)}</p>` : ''}</div>${last ? `<span class="tm">${hm(r.at)}</span>` : ''}</div>`;
    });
    return out;
}

function dayView(k) {
    const d = D.days[k]; if (!d) return listView();
    const lt = d.letter;
    return `<div class="sl-head"><button class="sl-back" data-act="back" aria-label="목록">‹</button><b>${kDate(k)}</b></div>
        ${dailyHtml(d.brief, k)}
        ${d.rows.length ? `<div class="sl-sec">시온이랑</div><div class="sl-rows">${rowsHtml(d.rows)}</div>` : ''}
        ${lt ? `<div class="sl-sec">편지</div><section class="sl-card sl-letter"><p class="body">${hl(lt.body)}</p>
            </section>${(lt.replies || []).length ? `<div class="sl-rows">${(lt.replies || []).map(r => `<div class="sl-b ${r.from === 'ai' ? 'ai' : 'me'} last"><p>${hl(noOoc(r.text))}</p><span class="tm">${hm(r.at)}</span></div>`).join('')}</div>` : ''}` : ''}
        ${d.digest ? `<div class="sl-sec">하루 결산</div><section class="sl-card sl-dg">${hl(d.digest)}</section>` : ''}`;
}

/* ---------------- 찾기 ---------------- */
const hl = t => {
    const s = esc(t || '');
    if (!st.q) return s;
    const q = esc(st.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return s.replace(new RegExp(q, 'gi'), m => `<mark>${m}</mark>`);
};
function searchView() {
    const q = st.q.toLowerCase(), out = [];
    D.keys.forEach(k => {
        const d = D.days[k], hits = [];
        const see = (label, t) => { if (t && String(t).toLowerCase().includes(q)) hits.push([label, String(t)]); };
        d.rows.forEach(r => see(KIND[r.kind], r.text));
        if (d.letter) { see('편지', d.letter.body); (d.letter.replies || []).forEach(r => see('편지', r.text)); }
        see('결산', d.digest);
        see('영수증', note(k));
        ((d.brief && d.brief.sion) || []).forEach(x => see('Daily', sItem(x).text));
        if (hits.length) out.push([k, hits]);
    });
    if (!out.length) return '<p class="sl-empty">찾는 말이 없어요</p>';
    const cut = t => { const i = t.toLowerCase().indexOf(q); return (i > 24 ? '…' : '') + t.slice(Math.max(0, i - 24), i + q.length + 60); };
    return `<div class="sl-list">${out.map(([k, hits]) => `<button class="sl-day hit" data-k="${k}"><span class="d">${short(k)}<small>${k.slice(0, 4)}</small></span>
        <span class="pv">${hits.slice(0, 3).map(([l, t]) => `<span><i>${l}</i>${hl(cut(t))}</span>`).join('')}${hits.length > 3 ? `<span class="more">+${hits.length - 3}</span>` : ''}</span></button>`).join('')}</div>`;
}

function render() {
    if (!main || !main.isConnected) return;
    main.innerHTML = st.day ? dayView(st.day) : st.q ? searchView() : listView();
}

// 이 화면을 굴리는 상자 (사이트 모양에 따라 창 또는 바깥 상자)
function scroller() {
    for (let el = root && root.parentElement; el && el !== document.body; el = el.parentElement) {
        const o = getComputedStyle(el).overflowY;
        if ((o === 'auto' || o === 'scroll') && el.scrollHeight > el.clientHeight) return el;
    }
    return document.scrollingElement || document.documentElement;
}
function openDay(k) {
    st.y = scroller().scrollTop;   // 목록에서 있던 자리 (‹ 누르면 그대로)
    st.day = k; render(); scroller().scrollTop = 0;
}
function back() {
    st.day = null; render();
    const y = st.y; requestAnimationFrame(() => { scroller().scrollTop = y; });
}

export async function init() {
    root = document.getElementById('sl'); main = document.getElementById('sl-main');
    if (!root) return;
    render();
    main.addEventListener('click', e => {
        const m = e.target.closest('[data-mon]');
        if (m) {
            const v = m.dataset.mon; st.fold.has(v) ? st.fold.delete(v) : st.fold.add(v);
            try { localStorage.setItem('sl_fold', JSON.stringify([...st.fold])); } catch (er) {}
            render(); return;
        }
        const a = e.target.closest('[data-k]');
        if (a) { openDay(a.dataset.k); return; }
        if (e.target.closest('[data-act="back"]')) back();
    });
    // 찾기: 작은 돋보기 → 칸이 열림 · 다시 누르면 닫히고 지워짐
    const q = document.getElementById('sl-q'), qbox = document.getElementById('sl-qbox'), qbtn = document.getElementById('sl-qbtn');
    let t;
    const qShut = () => { qbox.classList.remove('on'); qbtn.setAttribute('aria-expanded', 'false'); q.tabIndex = -1; };
    qbtn.addEventListener('click', () => {
        if (!qbox.classList.contains('on')) { qbox.classList.add('on'); qbtn.setAttribute('aria-expanded', 'true'); q.tabIndex = 0; q.focus(); return; }
        qShut(); q.blur();
        if (q.value) { q.value = ''; st.q = ''; st.day = null; render(); }
    });
    q.addEventListener('blur', () => { if (!q.value) setTimeout(() => { if (document.activeElement !== q && !q.value) qShut(); }, 150); });
    q.addEventListener('keydown', e => { if (e.key === 'Escape') { q.value = ''; st.q = ''; render(); qShut(); q.blur(); } });
    q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { st.q = q.value.trim(); st.day = null; render(); }, 180); });
    // 날짜로 가기: 그날 (없으면 그 전 가장 가까운 날)
    const dt = document.getElementById('sl-date');
    dt.addEventListener('change', () => {
        const v = dt.value; if (!v || !D.ready) return;
        const k = D.keys.find(x => x <= v) || D.keys[D.keys.length - 1];
        if (k) { st.fold.delete(k.slice(0, 7)); openDay(k); }
    });
    try { await load(); } catch (e) { main.innerHTML = `<p class="sl-empty">불러오지 못했어요<br><small>${esc(e.message || e)}</small></p>`; return; }
    render();
}
