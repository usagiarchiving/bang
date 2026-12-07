/* ==========================================================================
   Javier — 롤플레잉 채팅 (Gemini)
   - 화면: 위(뒤로 · 프로필 · 설정) / 대화 / 입력창
   - 설정 서랍: 채팅 · 모델설정 · 일반설정 (오른쪽에서 열림, 왼쪽 세로 탭)
   - 기록: data/javier.json (설정 + 채팅방 목록) · data/javier/<채팅 id>.json (대화)
     → 사이트 잠금(vault)이 켜져 있으면 암호화돼서 저장됨. 토큰이 없으면 이 기기에만.
   - API 키: 이 기기(localStorage)에만. 저장소에는 절대 안 올림.
   ========================================================================== */

/* ---------------- 설정 ---------------- */
const DATA = 'data/javier.json';
const CHAT_PATH = id => 'data/javier/' + id + '.json';
const LS_STATE = 'jv_state';
const LS_CHAT = 'jv_chat_';
const LS_KEY = 'jv_api_key';
const API = 'https://generativelanguage.googleapis.com/v1beta/models/';
const VERTEX = 'https://aiplatform.googleapis.com/v1/publishers/google/models/';   // Agent Platform(Vertex AI) — 서비스 계정에 묶인 키도 그대로

// 고를 수 있는 Gemini 모델 (김민정 · 시온 설정과 같은 목록). 그 밖은 '직접 입력…'
const MODELS = [
    ['gemini-4-argon', 'Gemini 4 Argon'], ['gemini-2.5-pro', 'Gemini 2.5 Pro'], ['gemini-4-neon', 'Gemini 4 Neon'], ['gemini-4-carbon', 'Gemini 4 Carbon'], ['gemini-4-hydrogen', 'Gemini 4 Hydrogen'],
    ['gemini-3.6-flash', 'Gemini 3.6 Flash'], ['gemini-3.5-flash', 'Gemini 3.5 Flash'],
    ['gemini-3.5-flash-lite', 'Gemini 3.5 Flash Lite'], ['gemini-3.1-flash-lite', 'Gemini 3.1 Flash Lite'],
    ['gemini-2.5-flash', 'Gemini 2.5 Flash']
];
const LONG_EVERY = 20;     // 장기 기억은 20턴마다
const THINK = [['', '모델 기본값'], ['0', '끄기 (Flash 계열만)'], ['1024', '조금 (1,024)'], ['4096', '보통 (4,096)'], ['16384', '많이 (16,384)']];

const DEFAULT_CHAR = `{{char}}: Javier Espinoza (하비에르 에스피노사)
별명: El Comodín
바빌론(Babylon) 시의 갱단 사람. 스페인어 감탄사를 섞어 쓰고("¡Ay, Dios mío!"), 장난스럽고 호탕하게 웃는다.

(여기에 캐릭터 설정 · 세계관 · 관계를 자유롭게 붙여 넣으세요.)`;

const DEFAULT_RULES = `- 지문(서술)은 한국어 3인칭 소설체로 쓴다. 문단 사이에는 빈 줄을 둔다.
- 모든 인물(NPC, {{user}}, 제3자)의 대사는 한 줄에 \`영어 이름 | "원문 대사"\`, 바로 다음 줄에 \`(한국어 번역)\`으로 쓴다. 두 줄 사이에 <br> 같은 태그는 쓰지 않는다.
  예)
  {{char}} | "Okay, boss."
  (알겠어, 보스.)
- {{user}}가 하지 않은 말이나 결정을 새로 지어내지 않는다.
- 같은 표현을 반복하지 않는다.
- (OOC: …) 로 적힌 내용은 장면 밖 지시사항이다. 따르되 답에 OOC를 다시 쓰지 않는다.`;

// 예전 기본값 — 손대지 않은 채 저장돼 있으면 새 기본값으로 바꿈 (migrate)
const OLD_CHAR = `{{char}}: Javier Espinoza (하비에르 에스피노사)
별명: El Comodín
바빌론(Babylon) 시의 갱단 사람. 스페인어 감탄사를 섞어 쓰고("¡Ay, Dios mío!"), 장난스럽고 호탕하게 웃지만 {{user}}에게는 한없이 다정하다.

(여기에 캐릭터 설정 · 세계관 · 관계를 자유롭게 붙여 넣으세요.)`;
const OLD_RULES = `- 지문(서술)은 한국어 3인칭 소설체로 쓴다. 따옴표나 * 없이 문단으로 쓰고, 문단 사이에는 빈 줄을 둔다.
- 대사는 한 줄에 \`이름 | "영어 대사"\` 형식으로 쓰고, 바로 다음 줄에 괄호 안에 자연스러운 한국어 번역을 쓴다.
  예)
  {{char}} | "Okay, boss."
  (알겠어, 보스.)
- {{user}}가 입력한 행동·대사는 지문과 대사 형식으로 자연스럽게 다시 서술해도 되지만, {{user}}가 하지 않은 말이나 결정을 새로 지어내지 않는다.
- 한 번에 지문과 대사를 섞어 4~8문단 정도로 쓴다. 같은 표현을 반복하지 않는다.
- (OOC: …) 로 적힌 내용은 장면 밖 지시사항이다. 따르되 답에 OOC를 다시 쓰지 않는다.`;

const DEFAULTS = () => ({
    v: 4, updated: '',
    char: { name: 'Javier Espinoza', room: 'El Comodín', avatar: '', prompt: DEFAULT_CHAR, rules: DEFAULT_RULES, first: '' },
    persona: { name: 'Ines Hartmann', desc: '' },
    note: '',
    viewer: { fs: 13, lh: 1.75, gap: 14, tr: true },
    model: { id: 'gemini-4-argon', temp: 1, topP: 0.95, maxTok: 8192, think: '', ctx: 60, safety: true, api: '' },   // api: '' = Gemini API · 'vertex' = Agent Platform
    // 기억: recent = 원문으로 보낼 최근 턴 · every = 단기 기억 만드는 주기 · active = 같이 보낼 단기 기억 수 · perTurn = 턴당 요약 글자 수
    mem: { on: true, recent: 5, every: 10, active: 7, perTurn: 75 },
    replace: [],
    chats: [],
    cur: ''
});

/* ---------------- 아이콘 ---------------- */
const SV = (b, w) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w || 1.7}" stroke-linecap="round" stroke-linejoin="round">${b}</svg>`;
const I = {
    back: SV('<path d="m15 5-7 7 7 7"/>', 2),
    gear: SV('<path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>'),
    send: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3.4 20.4 21 12 3.4 3.6l-.01 6.53L15 12 3.39 13.87z"/></svg>',
    stop: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6.5" y="6.5" width="11" height="11" rx="2"/></svg>',
    spark: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5c.5 4.6 2.9 7 7.5 7.5v.01c-4.6.5-7 2.9-7.5 7.5h-.01c-.5-4.6-2.9-7-7.5-7.5V10c4.6-.5 7-2.9 7.5-7.5zM19 15.5c.2 1.8 1.1 2.7 2.9 2.9-1.8.2-2.7 1.1-2.9 2.9-.2-1.8-1.1-2.7-2.9-2.9 1.8-.2 2.7-1.1 2.9-2.9z"/></svg>',
    regen: SV('<path d="M20 11a8 8 0 1 0-2.34 5.66"/><path d="M20 4v7h-7"/>'),
    x: SV('<path d="M18 6 6 18M6 6l12 12"/>', 1.9),
    person: SV('<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c1-3.8 4-5.5 7.5-5.5s6.5 1.7 7.5 5.5"/>'),
    chip: SV('<rect x="6" y="6" width="12" height="12" rx="2"/><rect x="9.5" y="9.5" width="5" height="5" rx=".8"/><path d="M9 2.5V6M15 2.5V6M9 18v3.5M15 18v3.5M2.5 9H6M2.5 15H6M18 9h3.5M18 15h3.5"/>'),
    note: SV('<path d="M15 3.5H6.5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V10"/><path d="M4.5 8h2M4.5 12h2M4.5 16h2"/><path d="m19.8 3.7.5.5a1.5 1.5 0 0 1 0 2.1l-6 6-2.8.6.6-2.8 6-6a1.5 1.5 0 0 1 2.1 0z"/>'),
    mask: SV('<path d="M4 5.5c2.5 1 5.2 1.5 8 1.5s5.5-.5 8-1.5v6c0 4.7-3.6 8-8 8s-8-3.3-8-8z"/><path d="M8 11.5c.6-.8 1.6-.8 2.2 0M13.8 11.5c.6-.8 1.6-.8 2.2 0M9.5 15.5c1.4 1 3.6 1 5 0"/>'),
    eye: SV('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>'),
    rules: SV('<path d="M8 6h12M8 12h12M8 18h12"/><path d="M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>', 2),
    ab: SV('<path d="M4 14.5c0-1.6 1.3-2.5 3-2.5h2v5H6.8C5.2 17 4 16.2 4 14.5zM9 17v-5.2C9 10 8 9 6.3 9 5.4 9 4.6 9.3 4 9.8M13 6v11M13 13.5c0-2 1.2-3.5 3-3.5s3 1.5 3 3.5-1.2 3.5-3 3.5-3-1.5-3-3.5z"/><path d="M3 20.5h18"/>'),
    quote: SV('<path d="M5 6h14a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 17h-7l-4.5 3.5V17H5a1.5 1.5 0 0 1-1.5-1.5v-8A1.5 1.5 0 0 1 5 6z"/><path d="M8 10.5h8M8 13.5h5"/>'),
    bookmark: SV('<path d="M6.5 3.5h11v17l-5.5-4-5.5 4z"/>'),
    bookmarkOn: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6.5 3.5h11v17l-5.5-4-5.5 4z"/></svg>',
    memo: SV('<path d="M15 3.5H6.5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V10"/><path d="M4.5 8h2M4.5 12h2M4.5 16h2"/><path d="m19.8 3.7.5.5a1.5 1.5 0 0 1 0 2.1l-6 6-2.8.6.6-2.8 6-6a1.5 1.5 0 0 1 2.1 0z"/>'),
    pencil: SV('<path d="M16.5 3.8a2.1 2.1 0 0 1 3 3L8 18.3l-4 1 1-4z"/><path d="m14.5 5.8 3 3"/>'),
    download: SV('<path d="M12 4v11M7 10.5l5 5 5-5"/><path d="M4.5 19.5h15"/>'),
    sun: SV('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>'),
    moon: SV('<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>'),
    copy: SV('<rect x="8.5" y="8.5" width="12" height="12" rx="2"/><path d="M15.5 8.5V5.5a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h3"/>'),
    plusc: SV('<path d="M12 21a9 9 0 1 0-8.1-5.1L3 21l5.1-.9A9 9 0 0 0 12 21z"/><path d="M12 8.5v7M8.5 12h7"/>'),
    trash: SV('<path d="M4.5 6.5h15M9.5 6.5V4.5h5v2M6.5 6.5l1 13.5h9l1-13.5"/>'),
    rewind: SV('<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4.5h4.5"/><path d="M12 8v4.5l3 2"/>'),
    left: SV('<path d="m15 6-6 6 6 6"/>', 2),
    right: SV('<path d="m9 6 6 6-6 6"/>', 2),
    plus: SV('<path d="M12 5v14M5 12h14"/>', 2),
    info: SV('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.1"/>', 2),
    key: SV('<circle cx="8" cy="15" r="4.5"/><path d="m11.2 11.8 8.3-8.3M16.5 6.5l2.5 2.5M14 9l2 2"/>')
};

/* ---------------- 작은 도우미 ---------------- */
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const clone = o => JSON.parse(JSON.stringify(o));
const stamp = () => new Date().toISOString();
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { console.warn('[javier] localStorage', e); } };
const getKey = () => { try { return localStorage.getItem(LS_KEY) || ''; } catch (e) { return ''; } };
const setKey = v => { try { v ? localStorage.setItem(LS_KEY, v) : localStorage.removeItem(LS_KEY); } catch (e) {} };
const hasToken = () => !!(window.ghdb && window.ghdb.hasToken && window.ghdb.hasToken());
const isDark = () => document.documentElement.classList.contains('theme-dark');
const desk = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches;
function when(iso) {
    if (!iso) return '';
    const d = new Date(iso), n = new Date();
    if (d.toDateString() === n.toDateString()) return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    return (d.getMonth() + 1) + '.' + d.getDate();
}
function merge(base, v) {   // 저장된 값 + 새로 생긴 기본값
    if (!v || typeof v !== 'object' || Array.isArray(v)) return v === undefined ? base : v;
    const out = Array.isArray(base) ? [] : Object.assign({}, base);
    Object.keys(v).forEach(k => { out[k] = base && typeof base[k] === 'object' && !Array.isArray(base[k]) && base[k] ? merge(base[k], v[k]) : v[k]; });
    return out;
}

/* ---------------- 상태 (모듈이 한 번만 실행돼서, 화면을 다시 열어도 유지) ---------------- */
// 저장된 설정을 지금 버전에 맞춤: v2 = 기본 글자 13px · 유저 노트와 겹치지 않는 출력 규칙
function migrate(st) {
    if ((st.v | 0) < 2) {
        if (st.viewer.fs === 16) st.viewer.fs = 13;
        if (st.viewer.gap === 18) st.viewer.gap = 16;
        if (st.char.rules === OLD_RULES) st.char.rules = DEFAULT_RULES;
        if (st.char.prompt === OLD_CHAR) st.char.prompt = DEFAULT_CHAR;
        st.v = 2;
    }
    if (st.v < 3) {   // v3 = 기본 모델 Gemini 4 Argon
        if (st.model.id === 'gemini-2.5-pro') st.model.id = 'gemini-4-argon';
        st.v = 3;
    }
    if (st.v < 4) {   // v4 = 13px에 맞춘 문단 간격 14px
        if (st.viewer.gap === 16) st.viewer.gap = 14;
        st.v = 4;
    }
    return st;
}
let S = migrate(merge(DEFAULTS(), lsGet(LS_STATE, {})));
const chats = {};          // id → 대화
const dirty = new Set();   // 저장할 대화 id
let saveTimer = 0, saving = 0, syncErr = '';
let gen = null;            // 쓰는 중: { ctrl, msgId }
let sel = '';              // 눌러서 고른 메시지 id
let editing = '';          // 고치는 중인 메시지 id
let lastErr = null;        // { text, retry }
let remoteLoaded = false;

export function init() {
    const root = document.getElementById('jv-root');
    if (!root) return;
    const $ = id => document.getElementById(id);
    const scroller = $('jv-scroll'), log = $('jv-log'), input = $('jv-input'), sendBtn = $('jv-send');
    const drawer = $('jv-drawer'), dim = $('jv-dim'), fileIn = $('jv-file'), presetIn = $('jv-preset');
    const repo = window.ghdb && window.ghdb.repo ? window.ghdb.repo() : null;

    /* ---- 그리기: 고정 아이콘 ---- */
    $('jv-back').innerHTML = I.back;
    $('jv-gear').innerHTML = I.gear;
    $('jv-cont').innerHTML = I.spark;
    $('jv-regen').innerHTML = I.regen;

    /* ======================= 알림 · 확인 창 ======================= */
    let toastT = 0;
    function toast(msg) {
        const t = $('jv-toast'); if (!t) return;
        t.textContent = msg; t.classList.add('on');
        clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2200);
    }
    function ask(msg, ok, opt) {
        opt = opt || {};
        return new Promise(res => {
            const bg = document.createElement('div');
            bg.className = 'jv-modal-bg';
            bg.innerHTML = `<div class="jv-modal" role="dialog"><p>${esc(msg)}</p>
                ${opt.input != null ? `<input class="jv-in" value="${esc(opt.input)}" maxlength="60">` : ''}
                <div class="jv-row-btns"><button class="jv-btn" data-r="no">취소</button><button class="jv-btn ${opt.danger ? 'danger' : 'pri'}" data-r="yes">${esc(ok || '확인')}</button></div></div>`;
            root.appendChild(bg);
            const inp = bg.querySelector('input');
            const done = v => { bg.remove(); res(v); };
            bg.addEventListener('click', e => {
                const r = e.target.closest('[data-r]');
                if (e.target === bg || (r && r.dataset.r === 'no')) done(opt.input != null ? null : false);
                else if (r) done(opt.input != null ? inp.value.trim() : true);
            });
            if (inp) { inp.addEventListener('keydown', e => { if (e.key === 'Enter') done(inp.value.trim()); }); setTimeout(() => { inp.focus(); inp.select(); }, 30); }
        });
    }

    /* ======================= 불러오기 · 저장 ======================= */
    function curChat() {
        if (!S.cur || !S.chats.some(c => c.id === S.cur)) S.cur = S.chats.length ? S.chats[0].id : '';
        if (!S.cur) return null;
        if (!chats[S.cur]) chats[S.cur] = lsGet(LS_CHAT + S.cur, null) || { id: S.cur, title: (S.chats.find(c => c.id === S.cur) || {}).title || '채팅', messages: [], summary: '', memo: '', updated: '' };
        return chats[S.cur];
    }
    function newChat(title) {
        const id = uid('c');
        const c = { id, title: title || '새 채팅 ' + (S.chats.length + 1), created: stamp(), updated: stamp(), messages: [], summary: '', memo: '' };
        if (S.char.first.trim()) c.messages.push({ id: uid('m'), role: 'model', alts: [S.char.first.trim()], ai: 0, ts: stamp() });
        chats[id] = c;
        S.chats.unshift({ id, title: c.title, updated: c.updated, preview: '' });
        S.cur = id;
        touch(c);
        return c;
    }
    const msgText = m => (m.alts && m.alts[m.ai || 0]) || '';
    // 바뀐 것 기록: 이 기기에 바로, GitHub에는 잠깐 모았다가 한 번에
    function touch(chat) {
        const t = stamp();
        S.updated = t;
        if (chat) {
            chat.updated = t;
            const meta = S.chats.find(c => c.id === chat.id);
            if (meta) {
                const last = chat.messages[chat.messages.length - 1];
                meta.title = chat.title; meta.updated = t;
                meta.preview = last ? msgText(last).replace(/\s+/g, ' ').slice(0, 80) : '';
                meta.count = chat.messages.length;
            }
            S.chats.sort((a, b) => (b.updated || '').localeCompare(a.updated || ''));
            lsSet(LS_CHAT + chat.id, chat);
            dirty.add(chat.id);
        }
        lsSet(LS_STATE, S);
        clearTimeout(saveTimer);
        saveTimer = setTimeout(flush, 1500);
        syncBadge();
    }
    function flush() {
        if (!repo || !hasToken()) { syncBadge(); return; }
        if (gen) { saveTimer = setTimeout(flush, 1500); return; }   // 쓰는 중엔 끝나고
        const json = {};
        json[DATA] = { mutate: () => clone(S), fallback: {} };
        const ids = Array.from(dirty);
        ids.forEach(id => { if (chats[id]) json[CHAT_PATH(id)] = { mutate: () => clone(chats[id]), fallback: {} }; });
        dirty.clear();
        saving++; syncErr = ''; syncBadge();
        return repo.commit('Javier: 저장', {}, json).then(() => { saving--; syncBadge(); }, e => {
            saving--; ids.forEach(id => dirty.add(id));
            syncErr = (e && e.message) || String(e);
            console.error('[javier] 저장 실패', e);
            syncBadge(); toast('GitHub 저장 실패 — 이 기기에는 남아 있어요');
        });
    }
    async function loadRemote() {
        if (!repo || remoteLoaded) return;
        try {
            const r = await repo.readJSON(DATA, null);
            remoteLoaded = true;
            if (r && r.updated && (!S.updated || r.updated > S.updated)) {
                S = migrate(merge(DEFAULTS(), r));
                lsSet(LS_STATE, S);
                applyViewer(); header();
            }
            await loadChatRemote(S.cur);
            render(true);
        } catch (e) { console.warn('[javier] 불러오기', e); }
    }
    async function loadChatRemote(id) {
        if (!repo || !id) return;
        const meta = S.chats.find(c => c.id === id);
        const local = chats[id] || lsGet(LS_CHAT + id, null);
        if (local && meta && local.updated && meta.updated && local.updated >= meta.updated) { chats[id] = local; return; }
        try {
            const r = await repo.readJSON(CHAT_PATH(id), null);
            if (r && (!local || (r.updated || '') > (local.updated || ''))) { chats[id] = r; lsSet(LS_CHAT + id, r); }
            else if (local) chats[id] = local;
        } catch (e) { console.warn('[javier] 대화 불러오기', e); if (local) chats[id] = local; }
    }
    function syncBadge() {
        const b = document.querySelector('.jv-sync');
        if (!b) return;
        const on = !!repo && hasToken();
        b.className = 'jv-sync' + (on ? '' : ' off') + (saving ? ' busy' : '');
        b.innerHTML = `<i></i>${on ? (saving ? '저장 중…' : syncErr ? '저장 실패' : 'GitHub 저장') : '이 기기에만'}`;
    }

    /* ======================= 보기 설정 ======================= */
    function applyViewer() {
        const v = S.viewer;
        root.style.setProperty('--jv-fs', v.fs + 'px');
        root.style.setProperty('--jv-lh', v.lh);
        root.style.setProperty('--jv-gap', v.gap + 'px');
        root.classList.toggle('tr-off', !v.tr);
    }
    function avatarHtml() {
        return S.char.avatar ? `<img src="${esc(S.char.avatar)}" alt="">` : esc((S.char.name || '?').trim().charAt(0).toUpperCase());
    }
    function header() {
        $('jv-ava').innerHTML = avatarHtml();
        const c = S.cur && S.chats.find(x => x.id === S.cur);
        $('jv-title').innerHTML = esc(S.char.room || S.char.name) + (c && S.chats.length > 1 ? `<small>${esc(c.title)}</small>` : '');
    }

    /* ======================= 글 → 화면 (지문 · 대사 · 번역) ======================= */
    const macro = s => String(s || '').replace(/\{\{char\}\}/gi, S.char.name || 'Javier').replace(/\{\{user\}\}/gi, S.persona.name || 'User');
    function replaced(s) {
        (S.replace || []).forEach(p => { if (p && p.from) s = s.split(p.from).join(p.to || ''); });
        return s;
    }
    function inline(s, inNar) {
        s = esc(s)
            .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>')
            .replace(/\*([^*\n]+)\*/g, '<span class="jv-act">$1</span>');
        if (inNar) s = s.replace(/(&quot;[^\n]*?&quot;|“[^”\n]*”)/g, '<span class="jv-q">$1</span>');
        return s;
    }
    const DLG = /^([^|｜"“”()（）\[\]*]{1,40}?)\s*[|｜]\s*(.+)$/;
    const TR = /^\s*[（(]/;
    function fmt(raw) {
        const lines = String(raw || '').replace(/\r/g, '').replace(/<br\s*\/?>/gi, '\n').split('\n');
        const out = [];
        let para = [];
        const flush = () => { if (para.length) { out.push(`<p class="jv-nar">${para.map(l => inline(l, true)).join('<br>')}</p>`); para = []; } };
        for (let i = 0; i < lines.length; i++) {
            const L = lines[i].trim();
            if (!L) { flush(); continue; }
            const m = DLG.exec(L);
            const q = !m && /^["“]/.test(L);
            if (m || q) {
                flush();
                const tr = [];
                while (i + 1 < lines.length && TR.test(lines[i + 1]) && lines[i + 1].trim()) tr.push(lines[++i].trim());
                out.push(`<p class="jv-dlg">${m ? `<span class="jv-who">${esc(m[1].trim())}</span><span class="jv-bar">|</span>${inline(m[2])}` : inline(L)}${tr.map(t => `<span class="jv-tr">${inline(t)}</span>`).join('')}</p>`);
                continue;
            }
            para.push(L);
        }
        flush();
        return out.join('');
    }

    /* ======================= 대화 그리기 ======================= */
    function msgHtml(m, i, list) {
        const me = m.role === 'user';
        const isLast = i === list.length - 1;
        const live = gen && gen.msgId === m.id;
        const text = msgText(m);
        let body;
        if (editing === m.id) {
            body = `<textarea class="jv-edit" data-edit>${esc(text)}</textarea>
                <div class="jv-acts"><button class="jv-act-btn" data-a="edit-cancel">취소</button><button class="jv-act-btn" data-a="edit-save" style="color:var(--jv-acc)">저장</button></div>`;
            return `<div class="jv-msg${me ? ' me' : ''}" data-id="${m.id}">${body}</div>`;
        }
        body = text ? fmt(me ? text : replaced(text)) : (live ? '<span class="jv-typing"><i></i><i></i><i></i></span>' : '<p class="jv-nar" style="color:var(--jv-faint)">(빈 답)</p>');
        const n = (m.alts || []).length;
        const meta = (!me && n > 1) || m.bm
            ? `<div class="jv-meta">${m.bm ? `<span class="jv-bm">${I.bookmarkOn}</span>` : ''}${!me && n > 1 ? `<span class="jv-swipe"><button data-a="prev" ${m.ai <= 0 || gen ? 'disabled' : ''} aria-label="이전">${I.left}</button><span>${(m.ai || 0) + 1}/${n}</span><button data-a="next" ${m.ai >= n - 1 || gen ? 'disabled' : ''} aria-label="다음">${I.right}</button></span>` : ''}</div>` : '';
        const acts = sel === m.id && !live ? `<div class="jv-acts">
                <button class="jv-act-btn" data-a="copy">${I.copy}복사</button>
                <button class="jv-act-btn" data-a="edit">${I.pencil}수정</button>
                ${!me && isLast ? `<button class="jv-act-btn" data-a="regen">${I.regen}다시 쓰기</button>` : ''}
                <button class="jv-act-btn" data-a="bm">${m.bm ? I.bookmarkOn : I.bookmark}${m.bm ? '북마크 해제' : '북마크'}</button>
                ${!isLast ? `<button class="jv-act-btn" data-a="rewind">${I.rewind}여기까지</button>` : ''}
                <button class="jv-act-btn danger" data-a="del">${I.trash}삭제</button>
            </div>` : '';
        return `<div class="jv-msg${me ? ' me' : ''}${sel === m.id ? ' sel' : ''}" data-id="${m.id}"><div class="jv-body">${body}</div>${meta}${acts}</div>`;
    }
    function render(toBottom) {
        header();
        const chat = curChat();
        const nearBottom = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 120;
        if (!chat || !chat.messages.length) {
            const noKey = !getKey();
            log.innerHTML = `<div class="jv-empty"><b>${esc(S.char.name)}</b>${noKey ? '먼저 모델 설정에서 Gemini API 키를 넣어 주세요.<br>키는 이 기기에만 저장돼요.' : '첫 메시지를 보내서 장면을 시작해 보세요.'}
                ${noKey ? `<br><button class="jv-btn pri" data-open="model">${I.key}모델 설정 열기</button>` : ''}</div>`;
        } else {
            log.innerHTML = chat.messages.map(msgHtml).join('') + (lastErr ? `<div class="jv-err"><b>답을 받지 못했어요.</b><br>${esc(lastErr.text)}<div class="jv-row-btns"><button class="jv-btn sm" data-a="err-x">닫기</button><button class="jv-btn sm pri" data-a="retry">다시 시도</button></div></div>` : '');
        }
        if (toBottom || nearBottom) scroller.scrollTop = scroller.scrollHeight;
        tools();
    }
    function tools() {
        const chat = curChat();
        const last = chat && chat.messages[chat.messages.length - 1];
        sendBtn.innerHTML = gen ? I.stop : I.send;
        sendBtn.classList.toggle('stop', !!gen);
        sendBtn.setAttribute('aria-label', gen ? '멈추기' : '보내기');
        $('jv-cont').disabled = !!gen || !chat || !chat.messages.length;
        $('jv-regen').disabled = !!gen || !last || last.role !== 'model';
    }
    function liveUpdate(m) {   // 쓰는 중: 그 메시지만 다시 그림
        const el = log.querySelector(`.jv-msg[data-id="${m.id}"] .jv-body`);
        if (!el) return render(true);
        const stick = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 160;
        el.innerHTML = fmt(replaced(msgText(m))) || '<span class="jv-typing"><i></i><i></i><i></i></span>';
        if (stick) scroller.scrollTop = scroller.scrollHeight;
    }

    /* ======================= 기억 (단기 · 장기) ======================= */
    // 턴 = AI 답 하나. 기억마다 'to'(마지막으로 요약한 메시지 id)를 두고, 그 뒤만 원문으로 보냄
    const isTurnEnd = m => m.role !== 'user' && msgText(m).trim();
    function cutOf(msgs, list) {   // 이 기억들이 덮는 마지막 메시지 위치 (-1 = 없음)
        if (!list || !list.length) return -1;
        const ids = new Set(list.map(e => e.to));
        for (let i = msgs.length - 1; i >= 0; i--) if (ids.has(msgs[i].id)) return i;
        return -1;
    }
    function endsAfter(msgs, cut) { const out = []; for (let i = cut + 1; i < msgs.length; i++) if (isTurnEnd(msgs[i])) out.push(i); return out; }
    function pruneMem(chat) {      // 지운 메시지를 가리키는 기억은 버림
        const ids = new Set(chat.messages.map(m => m.id));
        chat.stm = (chat.stm || []).filter(e => !e.to || ids.has(e.to));   // 직접 넣은 기억(to 없음)은 그대로
    }
    // 장기 기억 = 날짜별로 이어 쓰는 글 하나. lt.to = 어디까지 정리했는지
    function ltOf(chat) {
        if (!chat.lt) {   // 예전(목록) 형식이면 합치기
            const old = chat.ltm || [];
            chat.lt = { text: old.reduce((a, e) => mergeDated(a, e.text), ''), to: old.length ? old[old.length - 1].to : '', at: '' };
            delete chat.ltm;
        }
        return chat.lt;
    }
    function ltCut(msgs, chat) { const to = ltOf(chat).to; if (!to) return -1; for (let i = msgs.length - 1; i >= 0; i--) if (msgs[i].id === to) return i; return -1; }
    function clampLt(chat, keepIdx) {   // 되돌리기 · 삭제로 정리한 지점이 사라지면 남는 지점으로
        const lt = ltOf(chat), i = ltCut(chat.messages, chat);
        if (lt.to && i > keepIdx) lt.to = keepIdx >= 0 ? chat.messages[keepIdx].id : '';
    }
    // 새 정리를 날짜별 글에 붙임: 같은 날짜면 그 날짜 아래로 이어서, 새 날짜면 [MM/DD]부터
    function mergeDated(a, b) {
        a = String(a || '').trim(); b = String(b || '').trim();
        if (!a) return b; if (!b) return a;
        const H = /^\[(\d{1,2})\/(\d{1,2})\]\s*$/;
        const key = l => { const m = l.trim().match(H); return m ? (+m[1]) + '/' + (+m[2]) : ''; };
        const aLines = a.split('\n'), bLines = b.split('\n');
        let lastA = ''; aLines.forEach(l => { lastA = key(l) || lastA; });
        if (lastA && key(bLines[0]) === lastA) bLines.shift();
        return (a + '\n' + bLines.join('\n')).replace(/\n{2,}/g, '\n').trim();
    }
    // AI에게 원문으로 보낼 메시지: 단기 기억이 안 덮은 것 전부 (최소 '최근 대화 기억' 턴)
    function rawWindow(msgs, chat) {
        if (!S.mem.on) return msgs.slice(-Math.max(2, S.model.ctx | 0));
        const cut = cutOf(msgs, chat && chat.stm);
        const ends = endsAfter(msgs, -1), r = Math.max(1, S.mem.recent | 0);
        const recentStart = ends.length > r ? ends[ends.length - r - 1] + 1 : 0;
        return msgs.slice(Math.min(cut + 1, recentStart));
    }
    const mmdd = iso => { const d = iso ? new Date(iso) : new Date(); return isNaN(d) ? '' : String(d.getMonth() + 1).padStart(2, '0') + '/' + String(d.getDate()).padStart(2, '0'); };
    function logText(list) {       // 요약용 대화록: 날짜가 바뀌면 [MM/DD]
        let day = '';
        return list.filter(m => msgText(m).trim()).map(m => {
            const d = mmdd(m.ts), head = d && d !== day ? '[' + d + ']\n' : '';
            if (d) day = d;
            return head + (m.role === 'user' ? S.persona.name || 'User' : S.char.name) + ': ' + msgText(m).trim();
        }).join('\n\n');
    }
    function initials() {          // 장기 기억 약자: I=Ines, J=Javier
        const first = n => (String(n || '').trim().split(/\s+/)[0] || '');
        let u = first(S.persona.name) || 'User', c = first(S.char.name) || 'Char';
        let a = u[0].toUpperCase(), b = c[0].toUpperCase();
        if (a === b) { a = u.slice(0, 2); b = c.slice(0, 2); }
        return { a, b, u, c };
    }
    function stmPrompt(list, turns) {
        const words = Math.max(40, Math.round((S.mem.perTurn | 0) * turns / 3));
        return `Summarize the roleplay log below into an English short-term memory for continuing the story.
Convey information first. Render the Korean faithfully in English. No flourish, no unnecessary modifiers.
Do not add, guess or change anything that is not clearly in the log.
Both characters are adults.
To save tokens, do not use blank lines, # or *.
About ${words} words.
Format:
[MM/DD]
content
Use the dates shown in the log. If the log covers more than one date, start a new [MM/DD] block for each date. Output only the memory.

[Log]
${logText(list)}`;
    }
    function ltmPrompt(list) {
        const n = initials();
        return `AI 채팅 장기기억에 넣을거야.
이걸 아래 지시에 따라 정리요약해줘.
사건을 시간순으로 정리
[mm/dd]
→ : 행동에 따른 결과나 다음 전개
+ : 함께 일어난 행동이나 병렬 정보
( ) : 이유, 관계, 부가 설명
각 줄 앞의 - : 사건 단위 구분
화살표식으로, 사건과 감정선 유지해서 압축 요약해줘. 토큰줄일거라 -나불필요한줄바꿈,공백,샵이나 별표 안씀. 음슴체
nsfw의 경우 그냥 nsfw 라고 쓴다. 특별한 이벤트가 아닐 경우 생략
명확하게 써있는 사실을 정리하며 AI가 임의로 감정선이나 미사여구를 절대 붙이지 않는다.

${n.a}=${n.u}
${n.b}=${n.c}
약자로 쓰기

예시
[mm/dd]
새벽4시I가J잃는악몽후오열하며사과→J가심장박동확인시키며다정히위로→I취침

[mm/dd]는 대화록에 적힌 날짜를 쓴다. 정리한 내용만 출력.

[대화록]
${logText(list)}`;
    }
    async function memAsk(text) {
        return (await once(bodyOf('', [{ role: 'user', parts: [{ text }] }], { temperature: 0.3, maxOutputTokens: Math.max(8192, S.model.maxTok | 0) }))).trim();
    }
    let memBusy = false;
    // 답이 끝날 때마다: 원문이 '최근 + 주기'턴 쌓이면 오래된 '주기'턴을 단기 기억으로, 단기 기억이 덮은 것이 20턴 쌓이면 장기 기억으로
    async function memTick(chat, force) {
        if (memBusy || !chat || !getKey() || (!S.mem.on && !force)) return;
        memBusy = true;
        let made = 0, err = '';
        try {
            for (let k = 0; k < 6; k++) {
                chat.stm = chat.stm || []; const lt = ltOf(chat);
                const msgs = chat.messages, every = Math.max(1, S.mem.every | 0), recent = Math.max(1, S.mem.recent | 0);
                const sCut = cutOf(msgs, chat.stm), sEnds = endsAfter(msgs, sCut);
                if (sEnds.length >= recent + every || (force && k === 0 && sEnds.length > recent)) {
                    const n = Math.min(every, sEnds.length - (force ? recent : 0)), to = sEnds[n - 1];
                    const list = msgs.slice(sCut + 1, to + 1);
                    const text = await memAsk(stmPrompt(list, n));
                    chat.stm.push({ id: uid('s'), to: msgs[to].id, turns: n, text, at: stamp() });
                    made++; touch(chat); continue;
                }
                const lCut = ltCut(msgs, chat), sNow = cutOf(msgs, chat.stm);
                const lEnds = endsAfter(msgs, lCut).filter(i => i <= sNow);
                if (lEnds.length >= LONG_EVERY) {
                    const to = lEnds[LONG_EVERY - 1];
                    const text = await memAsk(ltmPrompt(msgs.slice(lCut + 1, to + 1)));
                    lt.text = mergeDated(lt.text, text); lt.to = msgs[to].id; lt.at = stamp();
                    made++; touch(chat); continue;
                }
                break;
            }
        } catch (e) { err = (e && e.message) || String(e); console.error('[javier] 기억 만들기 실패', e); }
        memBusy = false;
        if (err) toast('기억을 만들지 못했어요 — 요약 메모리에서 다시 시도할 수 있어요');
        else if (made) toast('기억을 저장했어요');
        const sub = drawer.querySelector('.jv-sub[data-sub="summary"]');
        if (sub && made) refreshMemList(sub);
        return { made, err };
    }

    /* ======================= Gemini ======================= */
    function systemText(chat) {
        const p = ['[Settings/Background]\n' + macro(S.char.prompt).trim()];
        if (S.char.rules.trim()) p.push('[출력 규칙]\n' + macro(S.char.rules).trim());
        const per = [S.persona.name && '이름: ' + S.persona.name, S.persona.desc && S.persona.desc.trim()].filter(Boolean).join('\n');
        if (per) p.push('[{{user}} 정보]\n'.replace('{{user}}', S.persona.name || 'User') + macro(per));
        if (chat && chat.summary && chat.summary.trim()) p.push('[지금까지의 이야기 요약]\n' + macro(chat.summary).trim());
        if (chat && S.mem.on) {
            const lt = ltOf(chat).text.trim();
            if (lt) p.push('[장기 기억]\n' + lt);
            const st = (chat.stm || []).slice(-Math.max(1, S.mem.active | 0)).map(e => e.text.trim()).filter(Boolean);
            if (st.length) p.push('[단기 기억 — 최근 사건]\n' + st.join('\n'));
        }
        if (S.note.trim()) p.push('[유저 노트 — 항상 반영할 것]\n' + macro(S.note).trim());
        return p.filter(Boolean).join('\n\n');
    }
    function contentsOf(msgs, extraUser, chat) {
        const list = rawWindow(msgs, chat).filter(m => msgText(m).trim());
        const out = [];
        list.forEach(m => {
            const role = m.role === 'user' ? 'user' : 'model';
            const text = msgText(m);
            const prev = out[out.length - 1];
            if (prev && prev.role === role) prev.parts[0].text += '\n\n' + text;
            else out.push({ role, parts: [{ text }] });
        });
        // 마지막 내 입력 = 이번 장면 지시 (유저 노트의 [Current scene directions])
        const lastOut = out[out.length - 1];
        if (lastOut && lastOut.role === 'user' && list.length && list[list.length - 1].role === 'user') lastOut.parts[0].text = '[Current scene directions]\n' + lastOut.parts[0].text;
        if (extraUser) {
            const prev = out[out.length - 1];
            if (prev && prev.role === 'user') prev.parts[0].text += '\n\n' + extraUser;
            else out.push({ role: 'user', parts: [{ text: extraUser }] });
        }
        if (out.length && out[0].role === 'model') out.unshift({ role: 'user', parts: [{ text: '(장면 시작)' }] });
        if (!out.length) out.push({ role: 'user', parts: [{ text: '(장면 시작)' }] });
        return out;
    }
    function bodyOf(system, contents, over) {
        const m = S.model, cfg = { temperature: +m.temp, topP: +m.topP, maxOutputTokens: m.maxTok | 0 || 8192 };
        if (m.think !== '' && m.think != null) cfg.thinkingConfig = { thinkingBudget: m.think | 0 };
        const b = { contents, generationConfig: Object.assign(cfg, over || {}) };
        if (system) b.systemInstruction = { parts: [{ text: system }] };
        if (m.safety) b.safetySettings = ['HARM_CATEGORY_HARASSMENT', 'HARM_CATEGORY_HATE_SPEECH', 'HARM_CATEGORY_SEXUALLY_EXPLICIT', 'HARM_CATEGORY_DANGEROUS_CONTENT', 'HARM_CATEGORY_CIVIC_INTEGRITY']
            .map(category => ({ category, threshold: 'BLOCK_NONE' }));
        return b;
    }
    async function apiError(res) {
        let msg = 'HTTP ' + res.status;
        try { const j = await res.json(); if (j && j.error && j.error.message) msg = j.error.message; } catch (e) {}
        if (res.status === 400 && /API key/i.test(msg)) msg = 'API 키가 맞지 않아요. 모델 설정에서 확인해 주세요.';
        if (/are blocked/i.test(msg) && /Requests to this API/i.test(msg)) msg = '이 키는 지금 연결 방식으로는 막혀 있어요. 키는 그대로 두고, 모델설정 → 연결 방식을 바꿔 보세요.\n' + msg;
        else if (/referer/i.test(msg) && /blocked/i.test(msg)) msg = '이 API 키에 웹사이트 제한이 걸려 있어요. 키 설정의 웹사이트 제한에 usagiarchiving.github.io/* 를 넣거나 제한을 없애 주세요.\n' + msg;
        if (res.status === 404) msg = (S.model.api === 'vertex' ? 'Agent Platform(프로젝트 ' + (S.model.project || '?') + ', 글로벌)에서 이 모델을 못 찾았어요 (' + S.model.id + '). 모델설정에서 다른 모델(예: Gemini 2.5 Pro)로 바꿔 보세요.\n' : '모델 이름을 찾을 수 없어요 (' + S.model.id + '). 모델 설정에서 바꿔 주세요.\n') + msg;
        if (res.status === 429) msg = '한도를 넘었어요. 잠시 뒤에 다시 하거나 다른 모델·키를 써 주세요.\n' + msg;
        return new Error(msg);
    }
    function blockReason(j) {
        if (j.promptFeedback && j.promptFeedback.blockReason) return '요청이 차단됐어요: ' + j.promptFeedback.blockReason;
        const c = j.candidates && j.candidates[0];
        if (c && /SAFETY|PROHIBITED|BLOCKLIST|SPII|RECITATION/.test(c.finishReason || '')) return '답이 차단됐어요: ' + c.finishReason;
        return '';
    }
    const partsText = j => ((j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || [])
        .filter(p => !p.thought && typeof p.text === 'string').map(p => p.text).join('');
    // 스트리밍: 글자가 오는 대로 onText(지금까지 전부)
    // 키가 Gemini API에 막혀 있으면(다른 곳과 같이 쓰는 Agent Platform 키) 알아서 Agent Platform으로 보내고 기억함
    async function call(method, body, signal, key) {
        const sse = method === 'streamGenerateContent', mid = encodeURIComponent(S.model.id) + ':' + method + (sse ? '?alt=sse' : '');
        const send = url => fetch(url, { method: 'POST', signal, headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body) });
        const textOf = async r => { try { return await r.clone().text(); } catch (e) { return ''; } };
        // Agent Platform: 프로젝트를 알면 글로벌 위치로 (최신 모델은 글로벌에만 있는 경우가 많음)
        async function vertex() {
            const proj = S.model.project, ver = S.model.vver || 'v1';
            let r = await send(proj ? `https://aiplatform.googleapis.com/${ver}/projects/${proj}/locations/global/publishers/google/models/${mid}` : VERTEX + mid);
            if (r.status !== 404) return r;
            const m = (await textOf(r)).match(/projects\/([\w-]+)\/locations\//);
            if (!proj && m) {   // 오류에 적힌 프로젝트 번호로 글로벌에서 다시
                S.model.project = m[1]; touch(null);
                r = await send(`https://aiplatform.googleapis.com/v1/projects/${m[1]}/locations/global/publishers/google/models/${mid}`);
                if (r.status !== 404) return r;
            }
            if (S.model.project && ver === 'v1') {   // 미리보기 모델은 v1beta1에만 있을 때가 있음
                const r2 = await send(`https://aiplatform.googleapis.com/v1beta1/projects/${S.model.project}/locations/global/publishers/google/models/${mid}`);
                if (r2.ok) { S.model.vver = 'v1beta1'; touch(null); }
                if (r2.status !== 404) return r2;
            }
            return r;
        }
        if (S.model.api === 'vertex') return vertex();
        const res = await send(API + mid);
        if (res.ok || res.status !== 403) return res;
        if (!/Requests to this API[\s\S]*are blocked|API_KEY_SERVICE_BLOCKED/i.test(await textOf(res))) return res;
        S.model.api = 'vertex'; touch(null); toast('이 키는 Agent Platform으로 연결했어요');
        return vertex();
    }
    async function stream(body, signal, onText) {
        const key = getKey();
        if (!key) throw new Error('API 키가 없어요. 설정 → 모델설정에서 넣어 주세요.');
        const res = await call('streamGenerateContent', body, signal, key);
        if (!res.ok) throw await apiError(res);
        const reader = res.body.getReader(), dec = new TextDecoder();
        let buf = '', text = '', blocked = '', finish = '';
        for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            buf += dec.decode(value, { stream: true });
            let k;
            while ((k = buf.indexOf('\n')) > -1) {
                const line = buf.slice(0, k).trim(); buf = buf.slice(k + 1);
                if (!line.startsWith('data:')) continue;
                let j; try { j = JSON.parse(line.slice(5)); } catch (e) { continue; }
                if (j.error) throw new Error(j.error.message || 'API 오류');
                blocked = blockReason(j) || blocked;
                const c = j.candidates && j.candidates[0];
                if (c && c.finishReason) finish = c.finishReason;
                const t = partsText(j);
                if (t) { text += t; onText(text); }
            }
        }
        if (!text && blocked) throw new Error(blocked + '\n(모델설정 → 안전 필터 끄기를 켜 보거나 표현을 바꿔 보세요.)');
        if (!text) throw new Error('빈 답이 왔어요' + (finish ? ' (' + finish + ')' : '') + '. 최대 출력 길이를 늘리거나 다시 시도해 주세요.');
        return { text, finish };
    }
    async function once(body) {
        const key = getKey();
        if (!key) throw new Error('API 키가 없어요.');
        const res = await call('generateContent', body, null, key);
        if (!res.ok) throw await apiError(res);
        const j = await res.json();
        const t = partsText(j);
        if (!t) throw new Error(blockReason(j) || '빈 답이 왔어요.');
        return t;
    }

    /* ======================= 보내기 · 다시 쓰기 · 이어 쓰기 ======================= */
    // target: 답을 넣을 메시지 (새 메시지거나 다시 쓰기면 기존 메시지에 버전 추가)
    async function run(chat, target, history, extraUser) {
        lastErr = null;
        const ctrl = new AbortController();
        gen = { ctrl, msgId: target.id };
        const slot = target.alts.length - 1;
        sel = ''; render(true);
        try {
            const { text, finish } = await stream(bodyOf(systemText(chat), contentsOf(history, extraUser, chat)), ctrl.signal, t => { target.alts[slot] = t; liveUpdate(target); });
            target.alts[slot] = text.trim();
            if (finish === 'MAX_TOKENS') toast('최대 출력 길이에서 끊겼어요 — ✦ 로 이어 쓸 수 있어요');
        } catch (e) {
            const aborted = e && e.name === 'AbortError';
            if (!target.alts[slot]) {   // 아무것도 못 받았으면 빈 자리 치우기
                target.alts.splice(slot, 1);
                if (!target.alts.length) chat.messages = chat.messages.filter(m => m !== target);
                else target.ai = Math.min(target.ai, target.alts.length - 1);
            }
            if (!aborted) lastErr = { text: (e && e.message) || String(e), retry: lastRetry };
        }
        gen = null;
        touch(chat);
        render();
        if (!lastErr) memTick(chat);
    }
    let lastRetry = null;
    function send() {
        if (gen) { gen.ctrl.abort(); return; }
        const text = input.value.trim();
        if (!getKey()) { openDrawer('model'); toast('API 키를 먼저 넣어 주세요'); return; }
        let chat = curChat() || newChat();
        if (!text) { toast('메시지를 입력해 주세요'); return; }
        chat.messages.push({ id: uid('m'), role: 'user', alts: [text], ai: 0, ts: stamp() });
        input.value = ''; autosize();
        const history = chat.messages.slice();
        const target = { id: uid('m'), role: 'model', alts: [''], ai: 0, ts: stamp() };
        chat.messages.push(target);
        lastRetry = () => regen();
        touch(chat);
        run(chat, target, history);
    }
    function regen() {
        const chat = curChat();
        if (!chat || gen) return;
        if (!getKey()) { openDrawer('model'); return; }
        let target = chat.messages[chat.messages.length - 1];
        if (!target || target.role !== 'model') {   // 마지막이 내 메시지면(오류 뒤) 새 답
            target = { id: uid('m'), role: 'model', alts: [''], ai: 0, ts: stamp() };
            const history = chat.messages.slice();
            chat.messages.push(target);
            lastRetry = () => regen();
            return run(chat, target, history);
        }
        target.alts.push('');
        target.ai = target.alts.length - 1;
        lastRetry = () => regen();
        run(chat, target, chat.messages.slice(0, -1));
    }
    function cont() {
        const chat = curChat();
        if (!chat || gen || !chat.messages.length) return;
        if (!getKey()) { openDrawer('model'); return; }
        const history = chat.messages.slice();
        const target = { id: uid('m'), role: 'model', alts: [''], ai: 0, ts: stamp() };
        chat.messages.push(target);
        lastRetry = () => regen();
        run(chat, target, history, '(OOC: {{user}}의 새 입력 없이, 바로 앞 장면에서 자연스럽게 이어서 계속 써 줘. 앞 내용을 반복하지 말 것.)'.replace('{{user}}', S.persona.name || 'User'));
    }

    /* ======================= 입력창 ======================= */
    function autosize() {
        input.style.height = 'auto';
        input.style.height = Math.min(input.scrollHeight, 168) + 'px';
    }
    function insertAround(a, b, ph) {
        const s = input.selectionStart, e = input.selectionEnd, v = input.value;
        const mid = v.slice(s, e) || ph || '';
        input.value = v.slice(0, s) + a + mid + b + v.slice(e);
        const cur = s + a.length;
        input.focus();
        input.setSelectionRange(cur, cur + mid.length);
        autosize();
    }
    input.addEventListener('input', autosize);
    input.addEventListener('keydown', e => {
        if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && desk()) { e.preventDefault(); send(); }
    });
    sendBtn.addEventListener('click', send);
    $('jv-cont').addEventListener('click', cont);
    $('jv-regen').addEventListener('click', regen);
    $('jv-ooc').addEventListener('click', () => insertAround('(OOC: ', ')', ''));
    $('jv-star').addEventListener('click', () => insertAround('*', '*', ''));
    $('jv-back').addEventListener('click', () => { if (typeof window.loadPageByHash === 'function') window.loadPageByHash('home'); else history.back(); });
    $('jv-gear').addEventListener('click', () => openDrawer('general'));
    $('jv-who').addEventListener('click', () => openDrawer('chats'));

    /* ======================= 메시지 누르기 ======================= */
    log.addEventListener('click', async e => {
        const open = e.target.closest('[data-open]');
        if (open) return openDrawer(open.dataset.open);
        const chat = curChat(); if (!chat) return;
        const a = e.target.closest('[data-a]');
        if (a && a.dataset.a === 'err-x') { lastErr = null; return render(); }
        if (a && a.dataset.a === 'retry') { lastErr = null; const f = lastRetry || regen; return f(); }
        const el = e.target.closest('.jv-msg'); if (!el) return;
        const m = chat.messages.find(x => x.id === el.dataset.id); if (!m) return;
        if (!a) {
            if (editing || (window.getSelection && String(window.getSelection()).length)) return;
            if (gen && gen.msgId === m.id) return;
            sel = sel === m.id ? '' : m.id;
            return render();
        }
        const i = chat.messages.indexOf(m);
        switch (a.dataset.a) {
            case 'prev': case 'next':
                m.ai = Math.max(0, Math.min(m.alts.length - 1, (m.ai || 0) + (a.dataset.a === 'next' ? 1 : -1)));
                touch(chat); return render();
            case 'copy':
                try { await navigator.clipboard.writeText(msgText(m)); toast('복사했어요'); } catch (err) { toast('복사하지 못했어요'); }
                sel = ''; return render();
            case 'edit': editing = m.id; sel = ''; render(); { const t = log.querySelector('[data-edit]'); if (t) { t.style.height = Math.max(160, t.scrollHeight + 4) + 'px'; t.focus(); } } return;
            case 'edit-cancel': editing = ''; return render();
            case 'edit-save': {
                const t = log.querySelector('[data-edit]');
                m.alts[m.ai || 0] = t ? t.value.trim() : msgText(m);
                editing = ''; touch(chat); return render();
            }
            case 'regen': sel = ''; return regen();
            case 'bm': m.bm = !m.bm; sel = ''; touch(chat); toast(m.bm ? '북마크했어요' : '북마크를 뺐어요'); return render();
            case 'rewind':
                if (!(await ask('이 메시지 뒤의 대화 ' + (chat.messages.length - i - 1) + '개를 지울까요?', '지우기', { danger: true }))) return;
                clampLt(chat, i); chat.messages = chat.messages.slice(0, i + 1); pruneMem(chat); sel = ''; touch(chat); return render();
            case 'del':
                if (!(await ask('이 메시지를 지울까요?', '삭제', { danger: true }))) return;
                if (ltOf(chat).to === m.id) clampLt(chat, i - 1); chat.messages.splice(i, 1); pruneMem(chat); sel = ''; touch(chat); return render();
        }
    });

    /* ======================= 설정 서랍 ======================= */
    let tab = 'general';
    function openDrawer(t) {
        tab = t || tab;
        drawer.hidden = false; dim.hidden = false;
        drawPanel();
        requestAnimationFrame(() => requestAnimationFrame(() => { drawer.classList.add('on'); dim.classList.add('on'); }));
    }
    function closeDrawer() {
        drawer.classList.remove('on'); dim.classList.remove('on');
        setTimeout(() => { if (!drawer.classList.contains('on')) { drawer.hidden = true; dim.hidden = true; drawer.innerHTML = ''; } }, 330);
    }
    dim.addEventListener('click', closeDrawer);
    const TABS = [['chats', '채팅'], ['model', '모델설정'], ['general', '일반설정']];
    function drawPanel() {
        drawer.innerHTML = `<nav class="jv-rail">${TABS.map(([k, l]) => `<button class="jv-tab${tab === k ? ' on' : ''}" data-tab="${k}">${l}</button>`).join('')}</nav>
            <section class="jv-panel">${tab === 'model' ? modelPanel() : tab === 'chats' ? chatsPanel() : generalPanel()}</section>`;
        syncBadge();
        drawer.querySelectorAll('.jv-range').forEach(fillRange);
    }
    function fillRange(r) { r.style.setProperty('--p', ((r.value - r.min) / (r.max - r.min) * 100) + '%'); }
    const head = (title, extra) => `<div class="jv-ph"><h2>${esc(title)}</h2>${extra || ''}<button class="jv-ibtn" data-x aria-label="닫기">${I.x}</button></div>`;
    const footer = () => `<div class="jv-pf"><button class="jv-newchat" data-new>${I.plusc}새 채팅방</button><span class="jv-sync"></span></div>`;

    function generalPanel() {
        const gi = (k, icon, l) => `<button class="jv-gi" data-sheet="${k}"><i>${I[icon]}</i>${l}</button>`;
        const c = curChat();
        return head('설정') + `<div class="jv-pb">
            <div class="jv-sec"><h3 class="jv-sec-t">유저 설정</h3><div class="jv-grid">
                ${gi('persona', 'person', '페르소나')}${gi('summary', 'chip', '요약 메모리')}${gi('note', 'note', '유저 노트')}${gi('char', 'mask', '캐릭터')}
            </div></div>
            <div class="jv-sec"><h3 class="jv-sec-t">채팅방 설정</h3><div class="jv-grid">
                ${gi('viewer', 'eye', '뷰어 설정')}${gi('rules', 'rules', '출력 규칙')}${gi('replace', 'ab', '단어 대체')}${gi('first', 'quote', '첫 메시지')}
            </div></div>
            <div class="jv-sec"><h3 class="jv-sec-t">도구</h3><div class="jv-grid">
                ${gi('bookmarks', 'bookmark', '북마크')}${gi('memo', 'memo', '메모장')}${gi('rename', 'pencil', '이름변경')}${gi('export', 'download', '내보내기')}
            </div></div>
            <div class="jv-sec"><div class="jv-rowbox"><span class="lbl">테마</span><button class="jv-round" data-theme aria-label="테마 바꾸기">${isDark() ? I.moon : I.sun}</button></div>
                <div class="jv-rowbox"><span class="lbl">설정 파일</span><span class="jv-row-btns"><button class="jv-btn sm" data-preset-in>불러오기</button><button class="jv-btn sm" data-preset-out>저장</button></span></div></div>
            ${c ? `<div class="jv-foot-note"><span>${esc(c.title)} · 메시지 ${c.messages.length}개</span><button class="jv-copy" data-copyid>채팅 ID ${esc(c.id)} ${I.copy}</button></div>` : ''}
        </div>` + footer();
    }
    function modelPanel() {
        const m = S.model, known = MODELS.some(x => x[0] === m.id);
        return head('모델 설정') + `<div class="jv-pb">
            <label class="jv-field"><span class="jv-label">Gemini API 키 <small>이 기기에만 저장</small></span>
                <div class="jv-keyrow"><input class="jv-in" type="password" id="jv-key" value="${esc(getKey())}" placeholder="AI Studio에서 받은 키" autocomplete="off" spellcheck="false"><button class="jv-btn sm" data-showkey>보기</button></div>
                <p class="jv-help">GitHub에는 올라가지 않아요. 다른 기기에서는 따로 넣어 주세요.</p></label>
            <label class="jv-field"><span class="jv-label">모델</span>
                <select class="jv-sel" id="jv-model">${MODELS.map(([id, l]) => `<option value="${id}"${id === m.id ? ' selected' : ''}>${l}</option>`).join('')}
                ${known ? '' : `<option value="${esc(m.id)}" selected>${esc(m.id)} (직접)</option>`}<option value="__custom">직접 입력…</option></select></label>
            <label class="jv-field"><span class="jv-label">연결 방식</span>
                <select class="jv-sel" id="jv-api"><option value=""${m.api !== 'vertex' ? ' selected' : ''}>Gemini API (AI Studio 키)</option><option value="vertex"${m.api === 'vertex' ? ' selected' : ''}>Agent Platform (Google Cloud 키)</option></select>
                <p class="jv-help">키를 바꾸지 않아도 돼요. Gemini API에서 막힌 키면 알아서 Agent Platform으로 바꿔요. 요금은 그 키의 프로젝트(크레딧)로 나가요.</p></label>
            <label class="jv-field"><span class="jv-label">창의성 (temperature) <output id="o-temp">${(+m.temp).toFixed(2)}</output></span>
                <input class="jv-range" type="range" min="0" max="2" step="0.05" value="${m.temp}" data-m="temp" data-o="o-temp" data-f="2">
                <p class="jv-help">높을수록 표현이 다양해지고, 낮을수록 차분하고 일관돼요. 롤플레잉은 0.9~1.2 정도.</p></label>
            <label class="jv-field"><span class="jv-label">Top P <output id="o-topp">${(+m.topP).toFixed(2)}</output></span>
                <input class="jv-range" type="range" min="0.5" max="1" step="0.01" value="${m.topP}" data-m="topP" data-o="o-topp" data-f="2"></label>
            <label class="jv-field"><span class="jv-label">최대 출력 길이 <output id="o-max">${(m.maxTok | 0).toLocaleString()} 토큰</output></span>
                <input class="jv-range" type="range" min="1024" max="32768" step="512" value="${m.maxTok}" data-m="maxTok" data-o="o-max" data-u=" 토큰">
                <p class="jv-help">생각(thinking)도 여기서 같이 써요. 답이 끊기면 늘려 주세요.</p></label>
            <label class="jv-field"><span class="jv-label">생각 정도</span>
                <select class="jv-sel" id="jv-think">${THINK.map(([v, l]) => `<option value="${v}"${String(m.think) === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
            <label class="jv-field"><span class="jv-label">기억할 메시지 수 <output id="o-ctx">최근 ${m.ctx}개</output></span>
                <input class="jv-range" type="range" min="10" max="300" step="10" value="${m.ctx}" data-m="ctx" data-o="o-ctx" data-pre="최근 " data-u="개">
                <p class="jv-help">요약 메모리의 자동 기억이 켜져 있으면 대신 ‘최근 대화 기억’ 설정을 따라요.</p></label>
            <div class="jv-rowbox"><span class="lbl" style="color:var(--jv-ink)">안전 필터 끄기<br><small style="color:var(--jv-sub);font-weight:400">BLOCK_NONE으로 보내요</small></span>
                <button class="jv-switch" role="switch" aria-checked="${!!m.safety}" data-safety aria-label="안전 필터 끄기"></button></div>
            <div class="jv-field"><button class="jv-btn block" data-test>${I.spark}연결 테스트</button></div>
        </div>` + footer();
    }
    function chatsPanel() {
        return head('채팅방') + `<div class="jv-pb">${S.chats.length ? S.chats.map(c => `
            <div class="jv-chat${c.id === S.cur ? ' on' : ''}" role="button" tabindex="0" data-chat="${c.id}">
                <span class="jv-ava">${avatarHtml()}</span>
                <span class="tx"><span class="tt">${esc(c.title)}</span><span class="pv">${esc(c.preview || '아직 대화가 없어요')}</span></span>
                <span class="dt">${when(c.updated)}</span>
                <button class="del" data-delchat="${c.id}" aria-label="채팅방 삭제">${I.trash}</button>
            </div>`).join('') : '<div class="jv-none">아직 채팅방이 없어요.</div>'}</div>` + footer();
    }

    /* ---- 하위 화면 ---- */
    const SHEETS = {
        persona: {
            title: '페르소나', html: () => `
                <label class="jv-field"><span class="jv-label">내 이름 <small>{{user}}</small></span><input class="jv-in" name="name" value="${esc(S.persona.name)}"></label>
                <label class="jv-field"><span class="jv-label">나에 대한 설명</span><textarea class="jv-ta tall" name="desc" placeholder="외모, 성격, 관계, 말투 등">${esc(S.persona.desc)}</textarea></label>`,
            save: f => { S.persona.name = f.name.value.trim(); S.persona.desc = f.desc.value; }
        },
        summary: {
            title: '요약 메모리', html: () => { const c = curChat(); const m = S.mem, n = initials(); return `
                <div class="jv-memcard">
                    <div class="jv-memhead"><h3>단기 기억 설정</h3><button type="button" class="jv-info" data-meminfo>${I.info}기억은 이렇게 쌓입니다</button></div>
                    <div class="jv-meminfo" hidden>
                        <p>답이 끝날 때마다 확인해요. 요약 안 된 원문이 <b>최근 대화 기억 + 생성 주기</b>만큼 쌓이면, 가장 오래된 <b>생성 주기</b>만큼을 영어 단기 기억으로 요약해요.</p>
                        <p>그래서 AI는 매번 <b>최근 원문 ${m.recent}~${m.recent + m.every - 1}턴</b> + <b>단기 기억 최근 ${m.active}개</b> + <b>장기 기억 전부</b>를 같이 봐요. 빠지는 턴은 없어요.</p>
                        <p>장기 기억은 단기 기억으로 넘어간 대화가 ${LONG_EVERY}턴 쌓일 때마다 한국어 화살표 형식으로 정리해서, 날짜별로 한 글에 쭉 이어 붙여요. (${esc(n.a)}=${esc(n.u)}, ${esc(n.b)}=${esc(n.c)})</p>
                        <p>기억은 채팅방마다 따로, 대화와 같이 저장돼요. 아래에서 직접 고칠 수 있어요.</p>
                    </div>
                    <div class="jv-rowbox"><span class="lbl" style="color:var(--jv-ink)">자동 기억</span><button type="button" class="jv-switch" role="switch" aria-checked="${!!m.on}" data-memon aria-label="자동 기억"></button></div>
                    <label class="jv-field"><span class="jv-label">최근 대화 기억 설정 <output id="o-mr">${m.recent}턴</output></span>
                        <p class="jv-help top">답변을 만들 때 최근 대화 원문을 요약 없이 얼마나 기억할지 정합니다.</p>
                        <input class="jv-range" type="range" min="1" max="20" step="1" value="${m.recent}" data-mem="recent" data-o="o-mr" data-u="턴"></label>
                    <label class="jv-field"><span class="jv-label">단기 기억 생성 주기 <output id="o-me">${m.every}턴</output></span>
                        <p class="jv-help top">단기 기억을 몇 턴마다 만들지 정합니다. 작을수록 자주 요약하고, 클수록 한 번에 길게 요약합니다.</p>
                        <input class="jv-range" type="range" min="1" max="20" step="1" value="${m.every}" data-mem="every" data-o="o-me" data-u="턴"></label>
                    <label class="jv-field"><span class="jv-label">단기 기억 활성화 개수 <output id="o-ma">${m.active}개</output></span>
                        <p class="jv-help top">답변을 만들 때 최근 단기 기억을 몇 개까지 참고할지 정합니다. 장기 기억은 이 설정과 관계없이 ${LONG_EVERY}턴마다 만들어집니다.</p>
                        <input class="jv-range" type="range" min="1" max="30" step="1" value="${m.active}" data-mem="active" data-o="o-ma" data-u="개"></label>
                    <label class="jv-field"><span class="jv-label">대화 당 요약 글자 수 <output id="o-mp">${m.perTurn}자 / 턴</output></span>
                        <p class="jv-help top">턴 하나를 몇 글자로 요약할지 정합니다. 설정값과 실제값에 차이가 있을 수 있습니다.</p>
                        <input class="jv-range" type="range" min="20" max="200" step="5" value="${m.perTurn}" data-mem="perTurn" data-o="o-mp" data-u="자 / 턴"></label>
                </div>
                ${c ? `<div id="jv-memlist">${memListHtml(c)}</div>
                <label class="jv-field jv-memfixed"><span class="jv-label">고정 요약 <small>직접 적는 요약 · 항상 보냄</small></span><textarea class="jv-ta" name="summary" placeholder="지금까지 있었던 일을 짧게 적어 두면, 오래된 메시지를 잊어도 이어갈 수 있어요.">${esc(c.summary || '')}</textarea></label>
                <div class="jv-field"><button type="button" class="jv-btn block" data-summarize>${I.spark}AI로 고정 요약 만들기</button></div>` : '<div class="jv-none">기억은 채팅방마다 따로 저장돼요.<br>먼저 채팅방을 만들어 주세요.<br><button type="button" class="jv-btn pri" data-memchat style="margin-top:12px">' + I.plusc + '채팅방 만들기</button></div>'}`; },
            save: f => {
                const c = curChat(); if (!c) return;
                if (f.summary) c.summary = f.summary.value;
                (c.stm || []).forEach(e => { const t = f.querySelector(`[data-memtext="${e.id}"]`); if (t) e.text = t.value.trim(); });
                const lt = f.querySelector('[data-memtext="__lt"]'); if (lt) ltOf(c).text = lt.value.trim();
                return c;
            }
        },
        note: {
            title: '유저 노트', html: () => `
                <label class="jv-field"><span class="jv-label">항상 지켜야 할 것</span><textarea class="jv-ta tall" name="note" placeholder="예) 하비에르는 이네스를 'boss'라고 부른다. 장면은 천천히 진행.">${esc(S.note)}</textarea>
                <p class="jv-help">모든 채팅방에 매번 같이 보내요.</p></label>`,
            save: f => { S.note = f.note.value; }
        },
        char: {
            title: '캐릭터', html: () => `
                <div class="jv-field jv-prof"><span class="jv-ava" id="jv-sheet-ava">${avatarHtml()}</span>
                    <div class="jv-row-btns" style="flex:1"><button class="jv-btn sm" data-ava>사진 바꾸기</button>${S.char.avatar ? '<button class="jv-btn sm danger" data-ava-x>지우기</button>' : ''}</div></div>
                <label class="jv-field"><span class="jv-label">캐릭터 이름 <small>{{char}}</small></span><input class="jv-in" name="name" value="${esc(S.char.name)}"></label>
                <label class="jv-field"><span class="jv-label">채팅방 이름 <small>위에 보이는 이름</small></span><input class="jv-in" name="room" value="${esc(S.char.room)}"></label>
                <label class="jv-field"><span class="jv-label">캐릭터 설정 (프롬프트)</span><textarea class="jv-ta tall" name="prompt">${esc(S.char.prompt)}</textarea>
                <p class="jv-help">{{char}}, {{user}} 는 이름으로 바뀌어요.</p></label>`,
            save: f => { S.char.name = f.name.value.trim() || 'Javier'; S.char.room = f.room.value.trim(); S.char.prompt = f.prompt.value; }
        },
        viewer: {
            title: '뷰어 설정', html: () => { const v = S.viewer; return `
                <div class="jv-field jv-preview" id="jv-preview">${fmt(macro('하비에르는 웃음기가 가시지 않은 검은 눈동자를 반짝이며 고개를 번쩍 들었다.\n\n{{char}} | "Okay, boss."\n(알겠어, 보스.)'))}</div>
                <label class="jv-field"><span class="jv-label">글자 크기 <output id="o-fs">${v.fs}px</output></span><input class="jv-range" type="range" min="11" max="20" step="0.5" value="${v.fs}" data-v="fs" data-o="o-fs" data-u="px"></label>
                <label class="jv-field"><span class="jv-label">줄 간격 <output id="o-lh">${v.lh}</output></span><input class="jv-range" type="range" min="1.4" max="2.2" step="0.05" value="${v.lh}" data-v="lh" data-o="o-lh"></label>
                <label class="jv-field"><span class="jv-label">문단 간격 <output id="o-gap">${v.gap}px</output></span><input class="jv-range" type="range" min="4" max="28" step="1" value="${v.gap}" data-v="gap" data-o="o-gap" data-u="px"></label>
                <div class="jv-rowbox" style="margin-top:16px"><span class="lbl" style="color:var(--jv-ink)">번역 보이기 <small style="color:var(--jv-sub);font-weight:400">( ) 줄</small></span><button class="jv-switch" role="switch" aria-checked="${v.tr}" data-tr aria-label="번역 보이기"></button></div>`; },
            save: () => {}   // 바로 반영
        },
        rules: {
            title: '출력 규칙', html: () => `
                <label class="jv-field"><span class="jv-label">답 쓰는 형식</span><textarea class="jv-ta tall" name="rules" style="min-height:300px">${esc(S.char.rules)}</textarea>
                <p class="jv-help">화면은 <b>이름 | "대사"</b> 줄을 대사로, 바로 아래 <b>( )</b> 줄을 번역으로, 나머지를 지문으로 보여 줘요.</p></label>
                <div class="jv-field"><button class="jv-btn sm" data-rules-reset>기본값으로</button></div>`,
            save: f => { S.char.rules = f.rules.value; }
        },
        replace: {
            title: '단어 대체', html: () => `
                <p class="jv-help" style="margin:0 2px 12px">AI 답에서 왼쪽 글자를 오른쪽으로 바꿔서 보여 줘요. (원문은 그대로)</p>
                <div id="jv-pairs">${(S.replace.length ? S.replace : [{ from: '', to: '' }]).map(pairHtml).join('')}</div>
                <div class="jv-field"><button class="jv-btn sm" data-addpair>${I.plus}추가</button></div>`,
            save: f => { S.replace = Array.from(f.querySelectorAll('.jv-pair')).map(p => ({ from: p.querySelector('[name=from]').value, to: p.querySelector('[name=to]').value })).filter(p => p.from); }
        },
        first: {
            title: '첫 메시지', html: () => `
                <label class="jv-field"><span class="jv-label">새 채팅방을 열 때 {{char}}가 먼저 하는 말</span><textarea class="jv-ta tall" name="first" placeholder="비워 두면 내가 먼저 시작해요.">${esc(S.char.first)}</textarea>
                <p class="jv-help">새로 만드는 채팅방부터 적용돼요.</p></label>`,
            save: f => { S.char.first = f.first.value; }
        },
        bookmarks: {
            title: '북마크', noSave: true, html: () => { const c = curChat(); const list = c ? c.messages.filter(m => m.bm) : [];
                return list.length ? list.map(m => `<button class="jv-bmi" data-goto="${m.id}"><small>${m.role === 'user' ? (esc(S.persona.name) || '나') : esc(S.char.name)} · ${when(m.ts)}</small>${esc(msgText(m).replace(/\s+/g, ' ').slice(0, 140))}</button>`).join('')
                    : '<div class="jv-none">메시지를 누르고 ‘북마크’를 고르면 여기에 모여요.</div>'; }
        },
        memo: {
            title: '메모장', html: () => { const c = curChat(); return c ? `<label class="jv-field"><span class="jv-label">이 채팅방 메모 <small>AI에게는 안 보내요</small></span><textarea class="jv-ta tall" name="memo" style="min-height:300px">${esc(c.memo || '')}</textarea></label>` : '<div class="jv-none">채팅방이 없어요.</div>'; },
            save: f => { const c = curChat(); if (c && f.memo) { c.memo = f.memo.value; return c; } }
        },
        rename: {
            title: '이름변경', html: () => { const c = curChat(); return c ? `<label class="jv-field"><span class="jv-label">채팅방 이름</span><input class="jv-in" name="title" value="${esc(c.title)}" maxlength="60"></label>` : '<div class="jv-none">채팅방이 없어요.</div>'; },
            save: f => { const c = curChat(); if (c && f.title) { c.title = f.title.value.trim() || c.title; return c; } }
        },
        export: {
            title: '내보내기', noSave: true, html: () => `
                <p class="jv-help" style="margin:0 2px 12px">지금 채팅방 대화를 글(.txt) 파일로 저장해요.</p>
                <div class="jv-row-btns"><button class="jv-btn" data-copyall>${I.copy}전체 복사</button><button class="jv-btn pri" data-dl>${I.download}파일로 받기</button></div>`
        }
    };
    function memListHtml(c) {
        const msgs = c.messages, st = c.stm || [], lt = ltOf(c), act = Math.max(1, S.mem.active | 0);
        const raw = rawWindow(msgs, c).filter(isTurnEnd).length;
        const pending = endsAfter(msgs, cutOf(msgs, st)).length;
        const ltTurns = endsAfter(msgs, -1).filter(i => i <= ltCut(msgs, c)).length;
        const item = (e, i, list, kind) => {
            const on = kind === 'stm' && i >= list.length - act;
            return `<div class="jv-mem${on ? ' on' : ''}" data-memid="${e.id}">
                <div class="jv-mem-h"><span>${on ? '참고 중' : '쉬는 중'} · ${e.to ? (e.turns || '?') + '턴 요약' : '직접 추가'} · ${when(e.at)}</span><button type="button" class="x" data-memdel="${e.id}" aria-label="이 기억 지우기">${I.x}</button></div>
                <textarea class="jv-ta" data-memtext="${e.id}" spellcheck="false" placeholder="[MM/DD]&#10;내용">${esc(e.text)}</textarea></div>`;
        };
        return `<div class="jv-memstat">원문 ${raw}턴 · 단기 ${st.length}개 · 장기 ${ltTurns}턴${S.mem.on ? '' : ' · 자동 기억 꺼짐'}</div>
            <div class="jv-field"><button type="button" class="jv-btn block" data-memnow ${pending > (S.mem.recent | 0) ? '' : 'disabled'}>${I.spark}지금 단기 기억 만들기</button>
            <p class="jv-help">최근 ${S.mem.recent}턴은 남기고, 그 앞의 요약 안 된 대화를 바로 요약해요.</p></div>
            <div class="jv-sec"><h3 class="jv-sec-t">장기 기억 <small>${ltTurns}턴 정리됨 · 전부 보냄</small></h3>
                <textarea class="jv-ta tall" data-memtext="__lt" spellcheck="false" style="min-height:320px" placeholder="지금까지의 서사를 여기에 붙여 넣으세요.&#10;[MM/DD]&#10;내용&#10;&#10;단기 기억으로 넘어간 대화가 ${LONG_EVERY}턴 쌓이면 이 글 끝에 날짜별로 이어서 정리돼요.">${esc(lt.text)}</textarea>
                <p class="jv-help">날짜별로 쭉 이어지는 글 하나예요. 고치거나 붙여 넣은 뒤 오른쪽 위 저장을 눌러 주세요.</p></div>
            <div class="jv-sec"><h3 class="jv-sec-t">단기 기억 <small>최근 ${act}개 보냄</small></h3>
                <div class="jv-field" style="margin-bottom:12px"><button type="button" class="jv-btn sm" data-memadd>${I.plus}단기 기억 직접 추가</button></div>
                ${st.length ? st.map((e, i) => item(e, i, st, 'stm')).reverse().join('') : '<p class="jv-help">아직 없어요.</p>'}</div>`;
    }
    function refreshMemList(sub) {
        const box = sub.querySelector('#jv-memlist'), c = curChat();
        if (!box || !c) return;
        const typed = {};   // 아직 저장 안 한 글은 지키기
        box.querySelectorAll('[data-memtext]').forEach(t => { typed[t.dataset.memtext] = t.value; });
        const f = document.activeElement, focus = f && f.dataset && f.dataset.memtext, pos = focus ? f.selectionStart : 0;
        box.innerHTML = memListHtml(c);
        box.querySelectorAll('[data-memtext]').forEach(t => { if (typed[t.dataset.memtext] != null) t.value = typed[t.dataset.memtext]; });
        if (focus) { const t = box.querySelector(`[data-memtext="${focus}"]`); if (t) { t.focus(); try { t.setSelectionRange(pos, pos); } catch (e) {} } }
    }
    function pairHtml(p) {
        return `<div class="jv-pair"><input class="jv-in" name="from" value="${esc(p.from)}" placeholder="바꿀 말"><span class="arrow">→</span><input class="jv-in" name="to" value="${esc(p.to)}" placeholder="바뀔 말"><button class="x" data-delpair aria-label="지우기">${I.x}</button></div>`;
    }
    function openSheet(k) {
        const sh = SHEETS[k]; if (!sh) return;
        const panel = drawer.querySelector('.jv-panel');
        const el = document.createElement('form');
        el.className = 'jv-sub'; el.dataset.sub = k;
        el.innerHTML = `<div class="jv-ph"><button type="button" class="jv-ibtn" data-subback aria-label="뒤로">${I.back}</button><h2>${esc(sh.title)}</h2>${sh.noSave || k === 'viewer' ? '' : '<button type="submit" class="jv-txtbtn">저장</button>'}</div><div class="jv-pb">${sh.html()}</div>`;
        el.addEventListener('submit', e => {
            e.preventDefault();
            const chat = sh.save && sh.save(el);
            touch(chat || null);
            if (k === 'char' || k === 'rename') header();
            render(); closeSheet(el); toast('저장했어요');
        });
        el.querySelectorAll('.jv-pb button:not([type])').forEach(b => { b.type = 'button'; });   // 폼 안 버튼이 저장(제출)되지 않게
        panel.appendChild(el);
        el.querySelectorAll('.jv-range').forEach(fillRange);
        requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on')));
    }
    function closeSheet(el) {
        el = el || drawer.querySelector('.jv-sub');
        if (!el) return;
        el.classList.remove('on');
        setTimeout(() => { el.remove(); if (drawer.classList.contains('on')) drawPanel(); }, 280);
    }
    function exportText() {
        const c = curChat(); if (!c) return '';
        return `${c.title}\n${'='.repeat(20)}\n\n` + c.messages.map(m => `[${m.role === 'user' ? (S.persona.name || '나') : S.char.name}]\n${msgText(m)}`).join('\n\n') + '\n';
    }

    drawer.addEventListener('click', async e => {
        const t = e.target;
        const q = s => t.closest(s);
        if (q('[data-x]')) return closeDrawer();
        if (q('[data-tab]')) { tab = q('[data-tab]').dataset.tab; return drawPanel(); }
        if (q('[data-sheet]')) return openSheet(q('[data-sheet]').dataset.sheet);
        if (q('[data-subback]')) {
            const sub = q('.jv-sub');
            if (sub.dataset.dirty && sub.querySelector('[type=submit]')) {
                if (await ask('고친 내용을 저장할까요?', '저장')) return sub.requestSubmit();
            }
            return closeSheet(sub);
        }
        if (q('[data-new]')) {
            if (gen) return toast('답을 받는 중이에요');
            const name = await ask('새 채팅방 이름', '만들기', { input: '새 채팅 ' + (S.chats.length + 1) });
            if (name == null) return;
            newChat(name || undefined); lastErr = null; sel = ''; editing = '';
            render(true); closeDrawer(); toast('새 채팅방을 열었어요'); return;
        }
        if (q('[data-delchat]')) {
            e.stopPropagation();
            const id = q('[data-delchat]').dataset.delchat;
            const meta = S.chats.find(c => c.id === id);
            if (gen || !meta) return;
            if (!(await ask(`‘${meta.title}’ 채팅방을 지울까요?\n대화가 모두 사라져요.`, '삭제', { danger: true }))) return;
            S.chats = S.chats.filter(c => c.id !== id);
            delete chats[id]; dirty.delete(id);
            try { localStorage.removeItem(LS_CHAT + id); } catch (err) {}
            if (S.cur === id) S.cur = S.chats.length ? S.chats[0].id : '';
            touch(null);
            if (repo && hasToken()) repo.commit('Javier: 저장', { [CHAT_PATH(id)]: null }, {}).catch(() => {});   // 저장소 파일도 (없으면 무시)
            lastErr = null; render(true); return drawPanel();
        }
        if (q('[data-chat]')) {
            const id = q('[data-chat]').dataset.chat;
            if (gen) return toast('답을 받는 중이에요');
            S.cur = id; lastErr = null; sel = ''; editing = '';
            lsSet(LS_STATE, S);
            render(true); closeDrawer();
            await loadChatRemote(id); render(true);
            return;
        }
        if (q('[data-theme]')) {
            if (typeof window.toggleTheme === 'function') window.toggleTheme();
            else document.documentElement.className = isDark() ? 'theme-light' : 'theme-dark';
            q('[data-theme]').innerHTML = isDark() ? I.moon : I.sun; return;
        }
        if (q('[data-copyid]')) { try { await navigator.clipboard.writeText(S.cur); toast('채팅 ID를 복사했어요'); } catch (err) {} return; }
        if (q('[data-showkey]')) { const k = $('jv-key'); k.type = k.type === 'password' ? 'text' : 'password'; q('[data-showkey]').textContent = k.type === 'password' ? '보기' : '숨기기'; return; }
        if (q('[data-safety]')) { S.model.safety = !S.model.safety; q('[data-safety]').setAttribute('aria-checked', S.model.safety); touch(null); return; }
        if (q('[data-tr]')) { S.viewer.tr = !S.viewer.tr; q('[data-tr]').setAttribute('aria-checked', S.viewer.tr); applyViewer(); touch(null); return; }
        if (q('[data-test]')) {
            const b = q('[data-test]'); b.disabled = true; b.textContent = '확인 중…';
            try { const r = await once(bodyOf('', [{ role: 'user', parts: [{ text: 'Reply with just: OK' }] }], { maxOutputTokens: 2048 })); toast('연결됐어요 — ' + S.model.id + ': ' + r.trim().slice(0, 20)); }
            catch (err) { ask('연결하지 못했어요.\n\n' + err.message, '확인'); }
            b.disabled = false; b.innerHTML = I.spark + '연결 테스트'; return;
        }
        if (q('[data-meminfo]')) { const b = drawer.querySelector('.jv-meminfo'); if (b) b.hidden = !b.hidden; return; }
        if (q('[data-memon]')) { S.mem.on = !S.mem.on; q('[data-memon]').setAttribute('aria-checked', S.mem.on); touch(null); const sub = q('.jv-sub'); if (sub) refreshMemList(sub); return; }
        if (q('[data-memdel]')) {
            const id = q('[data-memdel]').dataset.memdel, sub = q('.jv-sub'), c = curChat(); if (!c) return;
            if (!(await ask('이 단기 기억을 지울까요?', '지우기', { danger: true }))) return;
            c.stm = (c.stm || []).filter(e => e.id !== id); touch(c); refreshMemList(sub); toast('지웠어요'); return;
        }
        if (q('[data-memadd]')) {
            const c = curChat(), sub = q('.jv-sub'); if (!c) return;
            const e = { id: uid('s'), to: '', turns: 0, text: '', at: stamp() };
            (c.stm = c.stm || []).push(e); touch(c); refreshMemList(sub);
            const t = sub.querySelector(`[data-memtext="${e.id}"]`); if (t) t.focus(); return;
        }
        if (q('[data-memchat]')) {
            const sub = q('.jv-sub'); newChat(); render(true);
            sub.querySelector('.jv-pb').innerHTML = SHEETS.summary.html(); sub.querySelectorAll('.jv-range').forEach(fillRange);
            toast('채팅방을 만들었어요'); return;
        }
        if (q('[data-memnow]')) {
            const c = curChat(); if (!c) return;
            if (!getKey()) return toast('API 키를 먼저 넣어 주세요');
            if (memBusy) return toast('기억을 만드는 중이에요');
            const b = q('[data-memnow]'); b.disabled = true; b.textContent = '요약 중… (조금 걸려요)';
            const r = await memTick(c, true);
            if (r && r.err) ask('기억을 만들지 못했어요.\n\n' + r.err, '확인');
            else if (r && !r.made) toast('요약할 대화가 없어요');
            const sub = drawer.querySelector('.jv-sub[data-sub="summary"]'); if (sub) refreshMemList(sub);
            return;
        }
        if (q('[data-summarize]')) {
            const c = curChat(); if (!c || !c.messages.length) return toast('요약할 대화가 없어요');
            const b = q('[data-summarize]'); b.disabled = true; b.textContent = '요약 중… (조금 걸려요)';
            try {
                let tx = c.messages.map(m => `${m.role === 'user' ? S.persona.name || 'User' : S.char.name}: ${msgText(m)}`).join('\n\n');
                if (tx.length > 120000) tx = tx.slice(-120000);
                const sumPrompt = `아래 롤플레잉 대화를 다음 장면을 이어 쓰는 데 필요한 기억 위주로 한국어로 요약해 줘.\n- 주요 사건을 시간 순서대로 짧은 문장 목록으로\n- 두 사람의 관계·감정 변화, 약속, 호칭, 중요한 디테일(장소·물건·이름)\n- 마지막 장면의 상황\n전체 600~1200자. 요약만 써.\n\n${c.summary ? '[기존 요약]\n' + c.summary + '\n\n' : ''}[대화]\n${tx}`;
                const r = await once(bodyOf('', [{ role: 'user', parts: [{ text: sumPrompt }] }], { temperature: 0.4 }));
                const ta = drawer.querySelector('.jv-sub [name=summary]'); if (ta) { ta.value = r.trim(); q('.jv-sub').dataset.dirty = '1'; }
                toast('고정 요약을 만들었어요 — 저장을 눌러 주세요');
            } catch (err) { ask('요약하지 못했어요.\n\n' + err.message, '확인'); }
            b.disabled = false; b.innerHTML = I.spark + 'AI로 고정 요약 만들기'; return;
        }
        if (q('[data-ava]')) { fileIn.value = ''; fileIn.click(); return; }
        if (q('[data-preset-in]')) { presetIn.value = ''; presetIn.click(); return; }
        if (q('[data-preset-out]')) {
            const out = { javier_preset: 1, char: clone(S.char), persona: clone(S.persona), note: S.note, replace: clone(S.replace), viewer: clone(S.viewer), model: clone(S.model), mem: clone(S.mem) };
            const a = document.createElement('a');
            a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 1)], { type: 'application/json' }));
            a.download = 'javier-settings.json';
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(a.href), 5000); return;
        }
        if (q('[data-ava-x]')) { S.char.avatar = ''; touch(null); header(); const a = $('jv-sheet-ava'); if (a) a.innerHTML = avatarHtml(); q('[data-ava-x]').remove(); return; }
        if (q('[data-rules-reset]')) { const ta = drawer.querySelector('.jv-sub [name=rules]'); if (ta) ta.value = DEFAULT_RULES; return; }
        if (q('[data-addpair]')) { $('jv-pairs').insertAdjacentHTML('beforeend', pairHtml({ from: '', to: '' })); return; }
        if (q('[data-delpair]')) { q('.jv-pair').remove(); return; }
        if (q('[data-goto]')) {
            const id = q('[data-goto]').dataset.goto;
            closeDrawer(); sel = id; render();
            const el = log.querySelector(`.jv-msg[data-id="${id}"]`);
            if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
            return;
        }
        if (q('[data-copyall]')) { try { await navigator.clipboard.writeText(exportText()); toast('전체 복사했어요'); } catch (err) { toast('복사하지 못했어요'); } return; }
        if (q('[data-dl]')) {
            const c = curChat(); if (!c) return;
            const a = document.createElement('a');
            a.href = URL.createObjectURL(new Blob([exportText()], { type: 'text/plain;charset=utf-8' }));
            a.download = (c.title || 'javier').replace(/[\\/:*?"<>|]/g, '_') + '.txt';
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(a.href), 5000); return;
        }
    });
    drawer.addEventListener('keydown', e => {
        const row = e.target.closest && e.target.closest('[data-chat]');
        if (row && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); row.click(); }
    });
    // 슬라이더 · 고르기 · 키
    drawer.addEventListener('input', e => {
        const t = e.target;
        if (t.dataset.m || t.dataset.v || t.dataset.mem) {
            const val = parseFloat(t.value);
            if (t.dataset.m) S.model[t.dataset.m] = val; else if (t.dataset.mem) S.mem[t.dataset.mem] = val; else { S.viewer[t.dataset.v] = val; applyViewer(); }
            const o = $(t.dataset.o);
            if (o) o.textContent = (t.dataset.pre || '') + (t.dataset.f ? val.toFixed(+t.dataset.f) : val >= 1000 ? val.toLocaleString() : val) + (t.dataset.u || '');
        }
        if (t.id === 'jv-key') setKey(t.value.trim());
        { const sub = t.closest && t.closest('.jv-sub'); if (sub && !t.classList.contains('jv-range') && !t.dataset.mem) sub.dataset.dirty = '1'; }
        if (t.classList.contains('jv-range')) fillRange(t);
    });
    drawer.addEventListener('change', async e => {
        const t = e.target;
        if (t.dataset.m || t.dataset.v || t.dataset.mem) touch(null);
        if (t.dataset.mem) { const sub = t.closest('.jv-sub'); if (sub) refreshMemList(sub); }
        if (t.id === 'jv-think') { S.model.think = t.value; touch(null); }
        if (t.id === 'jv-api') { S.model.api = t.value; touch(null); toast('연결: ' + (t.value === 'vertex' ? 'Agent Platform' : 'Gemini API')); }
        if (t.id === 'jv-model') {
            if (t.value === '__custom') {
                const v = await ask('모델 이름 (API에 보내는 id)\n예) gemini-2.5-pro', '저장', { input: S.model.id });
                if (v) { S.model.id = v; S.model.vver = ''; }
                drawPanel();
            } else { S.model.id = t.value; S.model.vver = ''; }
            touch(null); toast('모델: ' + S.model.id);
        }
        if (t.id === 'jv-key') toast(t.value.trim() ? 'API 키를 이 기기에 저장했어요' : 'API 키를 지웠어요');
    });
    // 프로필 사진: 작게 줄여서 설정에 같이 저장
    // 설정 파일 불러오기: 파일에 들어 있는 칸만 바꿈 (API 키는 파일로 오가지 않음)
    const PRESET_LABEL = { char: '캐릭터', persona: '페르소나', note: '유저 노트', replace: '단어 대체', viewer: '뷰어 설정', model: '모델 설정', mem: '기억 설정' };
    presetIn.addEventListener('change', async () => {
        const f = presetIn.files && presetIn.files[0]; if (!f) return;
        let p;
        try { p = JSON.parse(await f.text()); } catch (err) { return toast('설정 파일을 읽지 못했어요'); }
        const keys = Object.keys(PRESET_LABEL).filter(k => p && p[k] != null);
        if (!keys.length) return toast('Javier 설정 파일이 아니에요');
        if (!(await ask('이 파일로 바꿀까요?\n' + keys.map(k => '· ' + PRESET_LABEL[k]).join('\n'), '바꾸기'))) return;
        keys.forEach(k => {
            if (k === 'note') S.note = String(p.note);
            else if (k === 'replace') S.replace = Array.isArray(p.replace) ? p.replace : S.replace;
            else if (typeof p[k] === 'object') Object.assign(S[k], p[k]);
        });
        if (p.model) delete S.model.key;
        touch(null); applyViewer(); header(); render(); drawPanel();
        toast('설정을 불러왔어요');
    });
    fileIn.addEventListener('change', () => {
        const f = fileIn.files && fileIn.files[0]; if (!f) return;
        const img = new Image();
        img.onload = () => {
            const n = 192, c = document.createElement('canvas'); c.width = c.height = n;
            const s = Math.min(img.width, img.height);
            c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, n, n);
            S.char.avatar = c.toDataURL('image/jpeg', 0.85);
            URL.revokeObjectURL(img.src);
            touch(null); header();
            const a = $('jv-sheet-ava'); if (a) a.innerHTML = avatarHtml();
            toast('사진을 바꿨어요');
        };
        img.onerror = () => toast('사진을 읽지 못했어요');
        img.src = URL.createObjectURL(f);
    });

    /* ======================= 아이폰 키보드: 보이는 높이에 맞추기 ======================= */
    const vv = window.visualViewport;
    function fitViewport() {
        const r = document.getElementById('jv-root');
        if (!r || !vv) return;
        const top = r.getBoundingClientRect().top + window.scrollY;
        const kb = window.innerHeight - vv.height > 120;   // 키보드가 올라옴
        r.style.height = kb ? Math.max(260, vv.height - Math.max(0, top - vv.offsetTop - window.scrollY)) + 'px' : '';
        if (kb) scroller.scrollTop = scroller.scrollHeight;
    }
    if (vv && !window.__jvVV) { window.__jvVV = true; vv.addEventListener('resize', () => window.__jvFit && window.__jvFit()); }
    window.__jvFit = fitViewport;

    /* ======================= 시작 ======================= */
    applyViewer();
    render(true);
    syncBadge();
    remoteLoaded = false;
    (window.vault && window.vault.ready ? window.vault.ready : Promise.resolve()).then(loadRemote);
    // 실시간: 다른 기기에서 바꾼 Javier 기록 (ghdb.live) — 저장 중이거나 아직 안 보낸 게 있으면 건너뜀
    if (window.ghdb && window.ghdb.live) window.ghdb.live.on(['data/javier.json', 'data/javier/'], files => {
        if (saving || dirty.size || editing || (input && input.value.trim())) return;
        remoteLoaded = false;
        loadRemote();
    }, root);
}
