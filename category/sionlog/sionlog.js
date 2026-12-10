/* ==========================================================================
   기록 보관함 — 시온이랑 주고받은 것 날짜별로 다시 보기 · 찾기 (읽기만)
   - minjung/letters.json (요즘) + minjung/archive/chat-YYYY-MM.json (지난달까지 · letter.py archive_chat)
   - 목록 미리보기: diary/receipt.json notes[날짜] (다이어리 영수증의 시온 한마디)
   - 본문 위: 김민정 → 다이어리 → Daily 카드 (letters.json briefs) · 아래: 그날 시온이랑 한 것 시간순
   - 카톡 반응(fav ❤️ · rm · 시온 rs)은 말풍선 아래 알약 · Log 태그는 따로 tg: [이모지] → 말풍선 오른쪽 위
     말풍선 꾹 → 태그 달기/빼기 · 태그 목록은 sion.json log_tags (꾸미기 모드에서 고침)
   ========================================================================== */
import { esc, noOoc, KDOW } from '../common.js?v=1';

const WX = { '맑음': '☀︎', '구름 조금': '⛅︎', '흐림': '☁︎', '안개': '≋', '이슬비': '☂︎', '비': '☂︎', '눈': '❄︎', '소나기': '☔︎', '뇌우': 'ϟ' };
const KIND = { chat: '메시지', talk: '옆에서', call: '통화', letter: '편지', insta: '인스타' };
const D = { days: {}, keys: [], notes: {}, tags: [], calls: {}, ready: false };
const PHONE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.5 4h3l1.5 4-2 1.3a11 11 0 0 0 6.7 6.7l1.3-2 4 1.5v3a2 2 0 0 1-2.2 2A17 17 0 0 1 3.5 6.2 2 2 0 0 1 5.5 4z"/></svg>';
const TAGS_DEF = ['❤️', '👍', '😆', '😮', '😢', '🥺'];
let st = { day: null, q: '', tag: '', fold: new Set(), y: 0 };
try { st.day = sessionStorage.getItem('sl_day') || null; } catch (e) {}   // 새로고침해도 보던 날 그대로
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
    const [L, R, I, idx, S] = await Promise.all([
        repo.readJSON('minjung/letters.json', {}),
        repo.readJSON('diary/receipt.json', {}).catch(() => ({})),
        repo.readJSON('minjung/insta.json', {}).catch(() => ({})),
        repo.readJSON('minjung/archive/index.json', { months: [] }).catch(() => ({ months: [] })),
        repo.readJSON('minjung/sion.json', {}).catch(() => ({}))
    ]);
    D.tags = Array.isArray(S && S.log_tags) && S.log_tags.length ? S.log_tags : TAGS_DEF.slice();
    let months = (idx && idx.months) || [];
    if (!months.length) months = ['2026-11'];   // index.json 생기기 전 (예전 기록)
    const arcs = await Promise.all(months.map(m => repo.readJSON(`minjung/archive/chat-${m}.json`, null).catch(() => null)));
    const seen = new Set(), days = {};
    const day = k => days[k] || (days[k] = { k, rows: [], brief: null, letter: null, digest: null });
    let file = 'L';   // 어디 저장된 말인지 (반응 달 때 그 파일에)
    const add = (kind, r, extra) => {
        const id = kind + ':' + (r.id || r.at + (r.text || '').slice(0, 20));
        if (seen.has(id) || !r.at) return; seen.add(id);
        const ref = (kind === 'chat' || kind === 'talk') && r.id && !extra.act ? { file, list: kind, id: r.id, raw: r } : null;
        day(dayOf(r.at)).rows.push(Object.assign({ kind, at: r.at, from: r.from, ref }, extra));
    };
    // 말 속 *행동* 은 말풍선에서 빼서 가운데 행동 줄로 (대화창처럼)
    const say = (kind, r, text, extra) => {
        const acts = [];
        const t = String(text || '').replace(/\*([^*\n]+)\*/g, (m, a) => { acts.push(a.trim()); return ' '; }).replace(/[ \t]{2,}/g, ' ').replace(/ *\n */g, '\n').trim();
        if (acts.filter(Boolean).length) add(kind, Object.assign({}, r, { id: (r.id || r.at) + '.act' }), { text: acts.filter(Boolean).join(' '), act: true });
        if (t || extra.img) add(kind, r, Object.assign({ text: extra.stk ? '' : t }, extra));
    };
    const chatRow = r => {
        if (r.kind === 'call') { if (r.call) { linked.add(r.call); if (r.text) dur[r.call] = r.text; } return add('call', r, { call: r.call || '', pill: true, missed: r.status === 'missed', text: r.status === 'missed' ? '부재중 전화' : '통화' + (r.text ? ' ' + r.text : '') }); }
        say('chat', r, noOoc(r.text), { img: r.img || '', stk: !!r.stk });
    };
    const talkRow = r => r.kind === 'act' ? add('talk', r, { text: noOoc(r.text).replace(/^\*+|\*+$/g, ''), act: true }) : say('talk', r, noOoc(r.text), { line: r.kind === 'line', img: r.img || '', stk: !!r.stk });
    // 통화: 메시지 칸의 통화 기록 = 연초록 알약 (누르면 녹취록) · 메시지 칸에 없는 통화도 알약 하나로
    const calls = {}, linked = new Set(), dur = {};
    const callRows = c => { if (c && c.id && !calls[c.id]) calls[c.id] = c; };
    const digest = (k, v) => { if (v && v.text && !day(k).digest) day(k).digest = v.text; };
    // 요즘 것 먼저 (같은 id 면 요즘 것이 이김)
    (L.chat || []).forEach(chatRow);
    ((L.status || {}).talk || []).forEach(talkRow);
    (L.calls || []).forEach(callRows);
    Object.entries(L.days || {}).forEach(([k, v]) => digest(k, v));
    arcs.forEach((a, i) => {
        if (!a) return;
        file = months[i];
        (a.chat || []).forEach(chatRow);
        (a.talk || []).forEach(talkRow);
        (a.calls || []).forEach(callRows);
        (a.days || []).forEach(v => digest(v.date, v));
    });
    file = 'L';
    Object.values(calls).forEach(c => { if (!linked.has(c.id) && (c.lines || []).some(x => x.text)) add('call', { id: 'k.' + c.id, at: c.at, from: c.dir === 'out' ? 'me' : 'ai' }, { call: c.id, pill: true, text: '통화' }); });
    D.calls = calls; D.dur = dur;
    Object.entries(L.briefs || {}).forEach(([k, b]) => { day(k).brief = b; });
    Object.entries(L.letters || {}).forEach(([k, lt]) => { if (lt && lt.body) day(k).letter = lt; });
    // 인스타: 둘의 게시물 · 둘의 댓글 (남한테 단 댓글은 위에 @아이디)
    const acc = I.accounts || {}, us = k => k === 'sion' || k === 'minjung';
    const handle = (k, o) => { const a = acc[k] || {}; return a.handle || (o && (o.handle || o.name)) || a.name || String(k || '').replace(/^f\./, ''); };
    (I.posts || []).forEach(p => {
        if (!p.fr && us(p.by)) add('insta', p, { from: p.by === 'sion' ? 'ai' : 'me', text: noOoc(p.text), img: p.img || p.fimg || '', post: true });
        (p.comments || []).forEach(c => {
            if (!us(c.by) || p.fr || !us(p.by)) return;   // 둘의 게시물에 단 댓글만 (친구한테 단 답글은 @아이디)
            const to = c.to && (p.comments || []).find(x => x.id === c.to), tk = to ? to.by : p.by;
            add('insta', c, { from: c.by === 'sion' ? 'ai' : 'me', text: noOoc(c.text), to: !us(tk) && tk ? '@' + handle(tk, to || p) : '' });
        });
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

// 대화처럼: 시온 왼쪽 · 민정 오른쪽 말풍선 · 종류(메시지/옆에서/통화/인스타)가 바뀌면 가운데 머리 (누르면 그 묶음 접기)
// 행동·전화 기록은 가운데 회색 줄 · 반응(하트 · 이모티콘)은 말풍선 오른쪽 위
const rawOf = r => r.ref ? r.ref.raw : r;
const reOf = r => { const x = rawOf(r); return [x.fav ? '❤️' : '', x.rm, x.rs].filter(Boolean); };   // 카톡 반응
const tgOf = r => { const t = rawOf(r).tg; return Array.isArray(t) ? t : []; };                     // Log 태그
function bubble(r, me, last, ri) {
    const text = r.text, re = reOf(r), tg = tgOf(r);
    const pic = r.img ? `<img class="sl-pic${r.stk ? ' stk' : ''}" src="${esc(r.img)}" alt="" loading="lazy">` : '';
    const body = text || r.post ? `<p>${r.post ? '<i>게시물</i>' : ''}${hl(text)}</p>` : '';
    const cnt = {}; re.forEach(e => { cnt[e] = (cnt[e] || 0) + 1; });
    const pills = re.length ? `<div class="sl-rx ${me ? 'me' : 'ai'}">${Object.keys(cnt).map(e => `<span>${esc(e)}<small>${cnt[e]}</small></span>`).join('')}</div>` : '';
    return `<div class="sl-b ${me ? 'me' : 'ai'}${last && !pills ? ' last' : ''}${tg.length ? ' has-re' : ''}"><div class="sl-bw"${ri != null && r.ref ? ` data-ri="${ri}"` : ''}>${r.to ? `<span class="sl-to">${esc(r.to)}</span>` : ''}${pic}${body}${tg.length ? `<span class="sl-re">${tg.map(esc).join('')}</span>` : ''}</div>${last ? `<span class="tm">${hm(r.at)}</span>` : ''}</div>${pills}`;
}
function rowsHtml(rows, all) {
    let out = '', kind = '', open = false;
    rows.forEach((r, i) => {
        const ri = all ? all.indexOf(r) : i, nx = rows[i + 1], me = r.from !== 'ai' || r.line;
        if (r.pill) {
            const c = D.calls[r.call], has = c && (c.lines || []).some(x => x.text);
            out += `<div class="sl-call"><button type="button" class="${r.missed ? 'miss' : ''}"${has ? ` data-call="${esc(r.call)}"` : ' disabled'}>${PHONE}${hl(r.text)}<small>${hm(r.at)}</small></button></div>`;
            return;
        }
        if (r.kind !== kind) {
            if (open) out += '</div></div>';
            kind = r.kind; open = true;
            out += `<div class="sl-seg"><div class="sl-k"><span>${KIND[r.kind]} · ${hm(r.at)}</span></div><div class="sl-segb">`;
        }
        if (r.act || r.note) { out += `<p class="sl-act">${r.act && !/^[🐰🐱]/u.test(r.text || '') ? `<b>${me ? '🐰' : '🐱'}</b>` : ''}${hl(r.text)}</p>`; return; }
        const last = !nx || nx.kind !== r.kind || (nx.from !== 'ai' || nx.line) !== me || nx.act || nx.note || hm(nx.at) !== hm(r.at);
        out += bubble(r, me, last, ri);
    });
    return out + (open ? '</div></div>' : '');
}

/* ---------------- 반응 (태그) ---------------- */
function tagView() {
    const e = st.tag, out = [];
    D.keys.forEach(k => {
        const rows = D.days[k].rows.filter(r => tgOf(r).includes(e));
        if (rows.length) out.push(`<button class="sl-tday" data-k="${k}">${short(k)}<small>${dow(k)}</small></button><div class="sl-rows">${rows.map(r => bubble(r, r.from !== 'ai' || r.line, true, D.days[k].rows.indexOf(r))).join('')}</div>`);
    });
    return `<div class="sl-head"><button class="sl-back" data-act="untag" aria-label="목록">‹</button><b>${esc(e)}</b></div>` + (out.join('') || '<p class="sl-empty">아직 없어요</p>');
}
function setRe(x, e) {   // 태그 켜고 끄기 (여러 개 가능)
    const t = Array.isArray(x.tg) ? x.tg.filter(y => y !== e) : [];
    if (!(x.tg || []).includes(e)) t.push(e);
    if (t.length) x.tg = t; else delete x.tg;
}
async function react(row, e) {
    if (!window.ghdb.hasToken()) { alert('태그를 달려면 GitHub 토큰이 있어야 해요.'); return; }
    const ref = row.ref;
    setRe(ref.raw, e); render();
    const path = ref.file === 'L' ? 'minjung/letters.json' : `minjung/archive/chat-${ref.file}.json`;
    const pick = cur => ref.list === 'talk' ? (ref.file === 'L' ? ((cur.status || {}).talk || []) : (cur.talk || [])) : (cur.chat || []);
    try {
        await window.ghdb.repo().commit('Log: 태그', {}, { [path]: { fallback: {}, mutate: cur => { const x = pick(cur).find(y => y.id === ref.id); if (x) setRe(x, e); return cur; } } });
    } catch (er) { alert('저장하지 못했어요.\n' + (er.message || er)); }
}
// 통화 녹취록: 가운데 팝업 카드 (바깥 · × 누르면 닫힘)
function callCard(id) {
    const c = D.calls[id]; if (!c) return;
    const lines = (c.lines || []).filter(x => x.text);
    const t0 = Date.parse(lines[0] && lines[0].at || c.at), t1 = Date.parse(lines.length && lines[lines.length - 1].at || c.at);
    const mins = isNaN(t0) || isNaN(t1) ? 0 : Math.max(1, Math.round((t1 - t0) / 60000));
    const bg = document.createElement('div'); bg.className = 'sl-modal';
    bg.innerHTML = `<section class="sl-callcard" role="dialog" aria-modal="true" aria-label="통화 녹취록">
        <header><span class="ic">${PHONE}</span><div><b>${c.dir === 'out' ? '민정 → 시온' : '시온 → 민정'}</b><small>${kDate(dayOf(c.at))} ${hm(c.at)}${D.dur[id] ? ` · ${esc(D.dur[id])}` : lines.length > 1 ? ` · 약 ${mins}분` : ''}</small></div><button type="button" class="x" data-x aria-label="닫기">×</button></header>
        <div class="sl-rows">${lines.map((x, i) => { const me = x.from !== 'ai', nx = lines[i + 1]; return `<div class="sl-b ${me ? 'me' : 'ai'}${!nx || (nx.from !== 'ai') !== me ? ' last' : ''}"><div class="sl-bw"><p>${hl(noOoc(x.text))}</p></div></div>`; }).join('')}</div>
    </section>`;
    document.body.appendChild(bg);
    const close = () => { bg.classList.add('out'); setTimeout(() => bg.remove(), 180); document.removeEventListener('keydown', esc1); };
    const esc1 = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', esc1);
    bg.addEventListener('click', e => { if (e.target === bg || e.target.closest('[data-x]')) close(); });
}
let pickEl = null;
function closePick() { if (pickEl) { pickEl.remove(); pickEl = null; } }
function showReact(el, row) {
    closePick();
    const on = tgOf(row);
    pickEl = document.createElement('div'); pickEl.className = 'sl-pick';
    pickEl.innerHTML = D.tags.map(e => `<button type="button" data-e="${esc(e)}" aria-pressed="${on.includes(e)}">${esc(e)}</button>`).join('');
    root.appendChild(pickEl);
    const b = el.getBoundingClientRect(), w = pickEl.offsetWidth, h = pickEl.offsetHeight;
    pickEl.style.left = Math.max(8, Math.min(innerWidth - w - 8, b.left + b.width / 2 - w / 2)) + 'px';
    pickEl.style.top = (b.top - h - 8 < 8 ? b.bottom + 8 : b.top - h - 8) + 'px';
    pickEl.addEventListener('click', ev => { const x = ev.target.closest('[data-e]'); if (x) { closePick(); react(row, x.dataset.e); } });
}
// 검색 옆 태그 아이콘: 반응 모음 → 하나 누르면 그 반응 단 말 모아 보기 · 꾸미기 모드면 고치기(빼기 · 더하기 · 앞으로)
function tagPanel(btn) {
    if (pickEl) { closePick(); return; }
    const edit = !!(window.siteEdit && window.siteEdit.isOn());
    pickEl = document.createElement('div'); pickEl.className = 'sl-pick sl-tags' + (edit ? ' edit' : '');
    const draw = () => {
        pickEl.innerHTML = D.tags.map((e, i) => `<span class="tg"><button type="button" data-e="${esc(e)}" data-i="${i}" aria-pressed="${e === st.tag}">${esc(e)}</button>${edit ? `<button type="button" class="x" data-x="${i}" aria-label="빼기">×</button>` : ''}</span>`).join('')
            + (edit ? '<button type="button" class="add" data-add aria-label="더하기">+</button>' : '');
    };
    draw(); root.appendChild(pickEl);
    const b = btn.getBoundingClientRect();
    pickEl.style.top = (b.bottom + 6) + 'px'; pickEl.style.right = Math.max(8, innerWidth - b.right) + 'px';
    const save = () => {
        if (!window.ghdb.hasToken()) return;
        const tags = D.tags.slice();
        window.ghdb.repo().commit('Log: 태그', {}, { 'minjung/sion.json': { fallback: {}, mutate: cur => { cur.log_tags = tags; return cur; } } }).catch(er => alert('저장하지 못했어요.\n' + (er.message || er)));
    };
    pickEl.addEventListener('click', ev => {
        const x = ev.target.closest('[data-x]'), a = ev.target.closest('[data-add]'), t = ev.target.closest('[data-e]');
        if (x) { D.tags.splice(+x.dataset.x, 1); draw(); save(); return; }
        if (a) {
            const v = (prompt('이모티콘 하나') || '').trim(); if (!v) return;
            let g = v; try { g = [...new Intl.Segmenter('ko', { granularity: 'grapheme' }).segment(v)][0].segment; } catch (er) {}
            if (!D.tags.includes(g)) { D.tags.push(g); draw(); save(); }
            return;
        }
        if (t && edit) {   // 꾸미기 모드: 누르면 맨 앞으로
            const i = +t.dataset.i; if (i > 0) { D.tags.unshift(D.tags.splice(i, 1)[0]); draw(); save(); }
            return;
        }
        if (t) { closePick(); st.tag = t.dataset.e; st.day = null; remember(); render(); scroller().scrollTop = 0; }
    });
}

function dayView(k) {
    const d = D.days[k]; if (!d) return listView();
    const lt = d.letter;
    return `<div class="sl-head"><button class="sl-back" data-act="back" aria-label="목록">‹</button><b>${kDate(k)}</b></div>
        ${dailyHtml(d.brief, k)}
        ${d.rows.length ? `<div class="sl-fold sl-talk"><button class="sl-sec" data-tg aria-expanded="true">Chat</button><div class="sl-rows sl-fb">${rowsHtml(d.rows)}</div></div>` : ''}
        ${lt ? `<div class="sl-sec">편지</div><section class="sl-card sl-letter"><p class="body">${hl(lt.body)}</p>
            </section>${(lt.replies || []).length ? `<div class="sl-rows">${(lt.replies || []).map(r => `<div class="sl-b ${r.from === 'ai' ? 'ai' : 'me'} last"><p>${hl(noOoc(r.text))}</p><span class="tm">${hm(r.at)}</span></div>`).join('')}</div>` : ''}` : ''}
        ${d.digest ? `<div class="sl-fold"><button class="sl-sec" data-tg aria-expanded="true">하루 결산</button><section class="sl-card sl-dg sl-fb">${hl(d.digest)}</section></div>` : ''}`;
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
    if (st.day && D.ready && !D.days[st.day]) st.day = null;
    main.innerHTML = st.day ? dayView(st.day) : st.tag ? tagView() : st.q ? searchView() : listView();
}
function remember() { try { st.day ? sessionStorage.setItem('sl_day', st.day) : sessionStorage.removeItem('sl_day'); } catch (e) {} }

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
    st.day = k; remember(); render(); scroller().scrollTop = 0;
}
function back() {
    st.day = null; remember(); render();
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
        const cl = e.target.closest('[data-call]');
        if (cl) { callCard(cl.dataset.call); return; }
        const a = e.target.closest('[data-k]');
        if (a) { openDay(a.dataset.k); return; }
        if (e.target.closest('[data-act="back"]')) { back(); return; }
        if (e.target.closest('[data-act="untag"]')) { st.tag = ''; render(); return; }
        const tg = e.target.closest('[data-tg]');   // 묶음 머리 · 하루 결산: 그 자리에서 접었다 펴기
        if (tg) { const f = tg.closest('.sl-fold'); const shut = f.classList.toggle('shut'); tg.setAttribute('aria-expanded', !shut); }
    });
    // 말풍선 꾹 → 반응
    let lp = null;
    main.addEventListener('pointerdown', e => {
        const b = e.target.closest('[data-ri]'); if (!b) return;
        const x0 = e.clientX, y0 = e.clientY;
        lp = { t: setTimeout(() => {
            lp = null;
            const d = D.days[st.day] || (st.tag && D.days[(b.closest('.sl-rows').previousElementSibling || {}).dataset?.k]);
            const row = d && d.rows[+b.dataset.ri];
            if (row && row.ref) { if (navigator.vibrate) try { navigator.vibrate(10); } catch (er) {} showReact(b, row); }
        }, 450), x0, y0 };
    });
    const cancel = e => { if (lp && (!e || e.type !== 'pointermove' || Math.hypot(e.clientX - lp.x0, e.clientY - lp.y0) > 8)) { clearTimeout(lp.t); lp = null; } };
    ['pointerup', 'pointercancel', 'pointermove'].forEach(t => main.addEventListener(t, cancel));
    main.addEventListener('contextmenu', e => { if (e.target.closest('[data-ri]')) e.preventDefault(); });
    document.addEventListener('pointerdown', e => { if (pickEl && !pickEl.contains(e.target) && !e.target.closest('#sl-tagbtn')) closePick(); }, true);
    window.addEventListener('scroll', closePick, { passive: true });
    document.getElementById('sl-tagbtn').addEventListener('click', e => tagPanel(e.currentTarget));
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
