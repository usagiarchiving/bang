/* ==========================================================================
   simple — 김민정 · Status · 마이홈 · 다이어리 · 하시온을 한 화면에
   - 저장소는 하나: ghdb.js (GitHub 저장소 + vault.js 암호화). 다른 화면들이 쓰는 파일을 그대로 읽고 씀
       minjung/minjung.json   HP · 대사 · Condition · Diary(일기) · Quest · settings(status, simple)
       minjung/letters.json   하시온 메시지(chat) · 편지(letters) · Status(status.sion / me / talk)
       minjung/sion.json      하시온 설정 (이름 · 프사 이모지)
       diary/calendar.json    아이폰 캘린더(events) + 여기서 넣은 일정(local → events 에도 펼쳐 둠)
       diary/memos.json       메모
       data/todos.json        할 일 (Todo · 다이어리와 같은 파일, 같은 분류 색)
       myhome/myhome.json     집안일 · 장바구니 · 현관 메모
   - 실시간: ghdb.live (토끼굴 모든 카테고리가 같이 쓰는 감시) — 저장소가 바뀌면 바뀐 파일만 다시 받음
   - 쓰기: 화면 먼저 바꾸고 → 커밋 (다른 기기와 겹치면 최신본 위에서 다시)
   ========================================================================== */

/* ---------------- 파일 ---------------- */
const FILES = {
    mj: 'minjung/minjung.json', sion: 'minjung/letters.json', scfg: 'minjung/sion.json',
    cal: 'diary/calendar.json', memos: 'diary/memos.json', todos: 'data/todos.json', mh: 'myhome/myhome.json'
};
const KEY_OF = Object.fromEntries(Object.entries(FILES).map(([k, p]) => [p, k]));
const SION_WF = '/actions/workflows/letter.yml';
const SION_SEEN = 'mj_sion_seen';                  // 김민정 화면과 같은 '읽음' 기억

/* 다이어리 · Todo 와 같은 분류 색 · 이름 */
const TODO_COLORS = { gray: '#bdb7b9', red: '#f08a8a', orange: '#f5b17a', yellow: '#f0cf62', green: '#b7dc8a', mint: '#6fbf8e', blue: '#8cc8ec', navy: '#6b7fb8', purple: '#b79be0', pink: '#f4a3b8' };
const TODO_CAT = { gray: '기본', red: '공부', orange: '', yellow: '일상', green: '기록', mint: '자기돌봄', blue: '운동', navy: '작업', purple: '학업', pink: '취미' };
/* Status 와 같은 하는 일 · 기분 */
const ACTS = ['숙면', '공부', '독서', '마음', '운동', '작업', '취미', '집안일', '요리', '식사', '장보기'];
const SION_MOODS = { calm: '평온', happy: '행복', love: '애정', surprised: '놀람', sleepy: '졸림', bored: '지루함', sulky: '삐짐', tired: '피곤' };
const MOODS_DEF = [['love', '🥰', 'love'], ['good', '😊', 'good'], ['okay', '🙂', 'okay'], ['meh', '😐', 'meh'], ['tired', '😪', 'tired'], ['sad', '😢', 'sad'], ['anxious', '😰', 'anxious'], ['angry', '😠', 'angry']];
const MEAL_SLOTS = [['breakfast', '아침'], ['lunch', '점심'], ['dinner', '저녁'], ['snack', '간식'], ['night', '야식']];
const DEFAULT_CAL_COLORS = { friends: '#C77DDB', health: '#7ED957', home: '#F09A37', live: '#E4405F', study: '#A48B78', travel: '#F7CE46', work: '#5AB0F0' };
const PHOTO_RE = /^\(사진\s*[:：]\s*([\s\S]*)\)$/;
const OOC_RE = /\*\s*OOC\s*[:：][\s\S]*?\*/gi;
const LIVE_RE = /live|라이브|ライブ|공연|콘서트/i;
const BACK = 60, AHEAD = 120;   // calendar_sync.py 와 같은 범위로 펼침

/* ---------------- 작은 도우미 ---------------- */
const pad = n => String(n).padStart(2, '0');
const keyOf = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const todayKey = () => keyOf(new Date());
const hmOf = d => pad(d.getHours()) + ':' + pad(d.getMinutes());
const parseKey = k => { const [y, m, d] = String(k).split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (k, n) => { const d = parseKey(k); d.setDate(d.getDate() + n); return keyOf(d); };
const daysBetween = (a, b) => Math.round((parseKey(b) - parseKey(a)) / 86400000);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const clone = o => o == null ? o : JSON.parse(JSON.stringify(o));
const noOoc = t => String(t || '').replace(OOC_RE, ' ').replace(/[ \t]{2,}/g, ' ').trim();
const stripHtml = h => { const d = document.createElement('div'); d.innerHTML = String(h || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li)>/gi, '\n'); return (d.textContent || '').replace(/\n{3,}/g, '\n\n').trim(); };
function stamp() { const d = new Date(), o = -d.getTimezoneOffset(); return new Date(d.getTime() + o * 60000).toISOString().slice(0, 19) + (o >= 0 ? '+' : '-') + pad(Math.floor(Math.abs(o) / 60)) + ':' + pad(Math.abs(o) % 60); }
const KDOW = '일월화수목금토';
const MON_EN = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MON_SHORT = ['jan.', 'feb.', 'mar.', 'apr.', 'may.', 'jun.', 'jul.', 'aug.', 'sep.', 'oct.', 'nov.', 'dec.'];
const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} } };
const atMs = at => Date.parse(at) || 0;
const dayLabel = k => { const d = parseKey(k); return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + KDOW[d.getDay()] + '요일'; };
const ampm = at => { const d = new Date(at || ''); if (isNaN(d)) return ''; const h = d.getHours(); return (h < 12 ? '오전 ' : '오후 ') + (h % 12 || 12) + ':' + pad(d.getMinutes()); };

/* ---------------- 아이콘 (선 1.6) ---------------- */
const sv = (b, s = 18) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${b}</svg>`;
const I = {
    search: sv('<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>'),
    menu: sv('<path d="M5 7.5h14M5 12h14M5 16.5h14"/>'),
    plus: sv('<path d="M12 5v14M5 12h14"/>', 20),
    x: sv('<path d="M18 6 6 18M6 6l12 12"/>'),
    ok: sv('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
    check: sv('<path d="m6 12.5 4 4 8-9"/>', 12),
    chev: sv('<path d="m9 6 6 6-6 6"/>', 14),
    left: sv('<path d="m15 6-6 6 6 6"/>', 16),
    right: sv('<path d="m9 6 6 6-6 6"/>', 16),
    send: sv('<path d="M12 19V5M6 11l6-6 6 6"/>', 16),
    heart: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M12 20.5s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.8a4.2 4.2 0 0 1 7.5 2.5c0 5.6-7.5 10.2-7.5 10.2z"/></svg>',
    clock: sv('<circle cx="12" cy="12" r="8"/><path d="M12 8v4l2.5 2"/>', 16),
    repeat: sv('<path d="M5 9h11l-3-3M19 15H8l3 3"/>', 16),
    bell: sv('<path d="M6.5 16.5h11l-1.3-1.8V10.5a4.2 4.2 0 0 0-8.4 0v4.2z"/><path d="M10.5 19a1.6 1.6 0 0 0 3 0"/>', 16),
    pin: sv('<path d="M12 21s-6-5.4-6-10.5a6 6 0 0 1 12 0C18 15.6 12 21 12 21z"/><circle cx="12" cy="10.5" r="2"/>', 16),
    note: sv('<path d="M6 4h9l3 3v13H6z"/><path d="M15 4v3h3"/>', 16),
    photo: sv('<rect x="4" y="5.5" width="16" height="13" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="m4 16 4.5-4 4 3.5 2.5-2 5 4"/>', 16),
    // 카테고리
    today: sv('<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>', 17),
    calendar: sv('<rect x="4" y="5.5" width="16" height="14" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>', 17),
    message: sv('<path d="M5 6h14a1.5 1.5 0 0 1 1.5 1.5v7A1.5 1.5 0 0 1 19 16h-8l-4 3v-3H5a1.5 1.5 0 0 1-1.5-1.5v-7A1.5 1.5 0 0 1 5 6z"/>', 17),
    talk: sv('<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5h7A2.5 2.5 0 0 1 16 7.5v4a2.5 2.5 0 0 1-2.5 2.5H10l-3 2.5V14h-.5A2.5 2.5 0 0 1 4 11.5z"/><path d="M16 9.5h1.5A2.5 2.5 0 0 1 20 12v3.5a2.5 2.5 0 0 1-2.5 2.5H17v2l-2.5-2h-2"/>', 17),
    status: sv('<path d="M12 20s-7-4.4-7-9.6A3.9 3.9 0 0 1 12 8a3.9 3.9 0 0 1 7 2.4C19 15.6 12 20 12 20z"/>', 17),
    diary: sv('<path d="M6 4.5h10.5a1.5 1.5 0 0 1 1.5 1.5v13.5H7.5A1.5 1.5 0 0 1 6 18z"/><path d="M6 17.5a1.5 1.5 0 0 1 1.5-1.5H18M9.5 8.5h5"/>', 17),
    todo: sv('<circle cx="12" cy="12" r="8"/><path d="m8.5 12.3 2.4 2.4 4.6-5"/>', 17),
    home: sv('<path d="M4.5 10.5 12 4.5l7.5 6V19a1 1 0 0 1-1 1h-4v-5h-5v5h-4a1 1 0 0 1-1-1z"/>', 17),
    live: sv('<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>', 17),
    instagram: sv('<rect x="4" y="4" width="16" height="16" rx="4.5"/><circle cx="12" cy="12" r="3.6"/><circle cx="16.8" cy="7.2" r=".6" fill="currentColor"/>', 17),
    key: sv('<circle cx="8" cy="15" r="3.5"/><path d="m10.5 12.5 8-8M16 7l2 2M14 9l1.5 1.5"/>', 17),
    back: sv('<path d="M14 6 8 12l6 6"/>', 17)
};

/* ---------------- 카테고리 ---------------- */
const VIEWS = [
    { id: 'today', name: '오늘', title: 'today.' },
    { id: 'calendar', name: '캘린더', title: '' },
    { id: 'message', name: '메시지', title: 'message.' },
    { id: 'talk', name: '대화', title: 'talk.' },
    { id: 'status', name: '상태', title: 'status.' },
    { id: 'diary', name: '다이어리', title: 'diary.' },
    { id: 'todo', name: '할 일', title: 'todo.' },
    { id: 'home', name: '마이홈', title: 'home.' },
    { id: 'live', name: '라이브', title: 'live.' },
    { id: 'instagram', name: '인스타그램', title: 'instagram.' }
];
// 원래 화면들 (토끼굴 메뉴와 같은 주소)
const ORIGINALS = [['minjung', '김민정'], ['status', 'Status'], ['myhome', '마이홈'], ['diary', '다이어리'], ['home', '토끼굴']];

/* ==========================================================================
   저장소 허브 — 모든 기능이 이것 하나로 읽고 씀
   ========================================================================== */
function prep(k, cur) {
    const obj = cur && typeof cur === 'object' && !Array.isArray(cur) ? cur : {};
    if (k === 'todos') return Array.isArray(cur) ? cur : [];
    if (k === 'mj') {
        ['profile', 'hp', 'lines', 'library', 'condition', 'beauty', 'outfit', 'diary', 'quests'].forEach(f => { if (!Array.isArray(obj[f])) obj[f] = []; });
        if (!obj.quest_log || typeof obj.quest_log !== 'object') obj.quest_log = {};
        if (!obj.settings || typeof obj.settings !== 'object') obj.settings = {};
        if (!obj.version) obj.version = 1;
        return obj;
    }
    if (k === 'sion') { if (!obj.letters || typeof obj.letters !== 'object') obj.letters = {}; if (!Array.isArray(obj.chat)) obj.chat = []; if (!obj.status || typeof obj.status !== 'object') obj.status = {}; return obj; }
    if (k === 'cal') { if (!Array.isArray(obj.events)) obj.events = []; if (!Array.isArray(obj.local)) obj.local = []; if (!Array.isArray(obj.calendars)) obj.calendars = []; if (!obj.colors) obj.colors = {}; return obj; }
    if (k === 'memos') { if (!Array.isArray(obj.tabs) || !obj.tabs.length) obj.tabs = [{ id: 't1', name: '1' }, { id: 't2', name: '2' }]; if (!Array.isArray(obj.items)) obj.items = []; if (!obj.version) obj.version = 1; return obj; }
    if (k === 'mh') { if (!obj.log || typeof obj.log !== 'object') obj.log = {}; if (!obj.objects || typeof obj.objects !== 'object') obj.objects = {}; if (!Array.isArray(obj.shopping)) obj.shopping = []; if (!Array.isArray(obj.notes)) obj.notes = []; return obj; }
    return obj;
}
const FALLBACK = { mj: {}, sion: { letters: {}, chat: [] }, scfg: {}, cal: { events: [] }, memos: {}, todos: [], mh: {} };

const Hub = {
    repo: null, data: {}, sig: {}, pending: {}, fns: new Set(), offLive: null, alive: true, busy: 0, err: false,
    ok(k) { return this.data[k] !== undefined; },
    get(k) { return this.data[k] !== undefined ? this.data[k] : prep(k, clone(FALLBACK[k])); },
    on(fn) { this.fns.add(fn); },
    emit(keys) { this.fns.forEach(fn => { try { fn(keys); } catch (e) { console.error(e); } }); },
    set(k, v, quiet) {
        const s = JSON.stringify(v);
        if (this.sig[k] === s) return false;
        this.sig[k] = s; this.data[k] = prep(k, v);
        if (!quiet) this.emit([k]);
        return true;
    },
    canWrite() { return !!(window.ghdb && window.ghdb.hasToken()); },
    syncDot() {},

    async load(k, ref) {
        const v = await this.repo.readJSON(FILES[k], clone(FALLBACK[k]), ref);
        if (this.pending[k]) return false;          // 내가 저장하는 중이면 화면을 되돌리지 않음
        return this.set(k, v, true);
    },
    async loadAll(ref) {
        const keys = Object.keys(FILES), changed = [];
        await Promise.all(keys.map(k => this.load(k, ref).then(c => { if (c) changed.push(k); }).catch(e => console.warn('[simple] read', k, e))));
        if (changed.length) this.emit(changed);
        return changed;
    },
    // 실시간은 ghdb.live (모든 카테고리가 같이 쓰는 감시) — 바뀐 파일만 알려 줌
    async onFiles(files) {
        const keys = [...new Set(files.map(f => KEY_OF[f]).filter(Boolean))], changed = [];
        await Promise.all(keys.map(k => this.load(k).then(c => { if (c) changed.push(k); }).catch(e => console.warn('[simple] read', k, e))));
        this.err = false; this.syncDot();
        if (changed.length) this.emit(changed);
    },
    // 쓰기: fn(현재값) 으로 바꿈 → 화면 먼저 → 커밋 (겹치면 ghdb 가 최신본 위에서 다시)
    write(k, msg, fn, files) {
        if (!this.canWrite()) { needToken(); return Promise.reject(new Error('no token')); }
        const local = prep(k, clone(this.get(k)));
        fn(local); this.stampFile(k, local);
        this.data[k] = local; this.sig[k] = JSON.stringify(local);
        this.emit([k]);
        this.pending[k] = (this.pending[k] || 0) + 1; this.busy++; this.syncDot();
        const path = FILES[k];
        return this.repo.commit('simple: ' + msg, files || {}, { [path]: { fallback: clone(FALLBACK[k]), mutate: cur => { cur = prep(k, cur); fn(cur); this.stampFile(k, cur); return cur; } } })
            .then(res => {
                this.pending[k]--;
                if (!this.pending[k] && res && res[path]) this.set(k, res[path]);
                return res;
            }, e => {
                this.pending[k]--; this.err = true;
                toast('저장하지 못했어요 · ' + (e.message || e));
                this.load(k).then(c => c && this.emit([k]));
                throw e;
            })
            .finally(() => { this.busy--; this.syncDot(); });
    },
    stampFile(k, cur) { if (k === 'mj' || k === 'mh') cur.updated_at = stamp(); },

    start() {
        this.repo = window.ghdb.repo();
        try { const c = JSON.parse(sessionStorage.getItem('simple-cache') || 'null'); if (c) Object.keys(c).forEach(k => { this.data[k] = prep(k, c[k]); this.sig[k] = JSON.stringify(c[k]); }); } catch (e) {}
        this.loadAll().then(() => this.emit(Object.keys(FILES)));
        if (window.ghdb.live) this.offLive = window.ghdb.live.on(Object.values(FILES), files => this.onFiles(files), root);
        window.addEventListener('pagehide', () => this.saveCache());
    },
    saveCache() { try { sessionStorage.setItem('simple-cache', JSON.stringify(this.data)); } catch (e) {} },
    stop() {
        this.alive = false; this.saveCache();
        if (this.offLive) this.offLive();
    }
};

/* ==========================================================================
   하시온 AI 실행 (GitHub Actions letter.yml) — 김민정 · Status 화면과 같은 방식
   ========================================================================== */
const AI = { wait: {} };
async function runSion(mode, date) {
    if (!Hub.canWrite()) return needToken();
    AI.wait[mode] = Date.now(); rerender();
    try {
        await Hub.repo.queue;   // 내 글이 먼저 저장된 뒤에
        await Hub.repo.api(SION_WF + '/dispatches', { method: 'POST', body: { ref: 'main', inputs: Object.assign({ mode, date: date || '' }) } });
    } catch (e) {
        console.error(e); delete AI.wait[mode]; rerender();
        toast(e.status === 403 || e.status === 404 ? '토큰에 Actions 읽기·쓰기 권한을 켜 주세요' : '시온을 깨우지 못했어요');
        return;
    }
    // 새 답은 실시간 확인(poll)으로 들어옴 → 들어오면 기다림 표시를 끔. 6분 넘으면 그냥 끔
    setTimeout(() => { if (AI.wait[mode]) { delete AI.wait[mode]; rerender(); } }, 6 * 60000);
}
function settleWaits(keys) {
    if (!keys.includes('sion')) return;
    const d = Hub.get('sion');
    const lastAi = list => { for (let i = list.length - 1; i >= 0; i--) if (list[i].from === 'ai') return atMs(list[i].at); return 0; };
    if (AI.wait.chat && lastAi(d.chat) > AI.wait.chat - 5000) delete AI.wait.chat;
    if (AI.wait.status && atMs((d.status.sion || {}).at) > AI.wait.status - 5000) delete AI.wait.status;
    if (AI.wait.reply) { const lt = d.letters[AI.waitReplyDay] || {}; if ((lt.replies || []).some(r => r.from !== 'me' && atMs(r.at) > AI.wait.reply - 5000)) delete AI.wait.reply; }
}
const phaseNow = () => { const h = new Date().getHours(); return h < 5 ? 'night' : h < 7 ? 'dawn' : h < 17 ? 'day' : h < 19 ? 'dusk' : h < 22 ? 'eve' : 'night'; };
function situationCtx(why) {
    const cfg = (Hub.get('mj').settings || {}).status || {};
    return { mode: cfg.mode === 'together' || cfg.mode === 'sleep' ? cfg.mode : 'home', ph: phaseNow(), at: new Date().toISOString(), why: why || '시온 상태' };
}

/* ==========================================================================
   화면
   ========================================================================== */
let root, main, V;
const $ = id => document.getElementById(id);

function needToken() {
    toast('저장하려면 메뉴 → 기기 연결에서 GitHub 토큰을 넣어 주세요');
}
let toastT = null;
function toast(t) {
    const el = $('sp-toast'); if (!el) return;
    el.textContent = t; el.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2600);
}
let raf = 0;
function rerender() { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; if (root && root.isConnected) render(); }); }

const sionName = () => Hub.get('scfg').contact || '내 여보♡';   // 김민정 화면과 같은 이름
const sionEmoji = () => Hub.get('scfg').call_emoji || '🐱';
// 프사: 저장소 사진은 잠겨 있어서 vault 로 풀어서 넣음 (못 풀면 이모티콘)
const avCache = {};
const sionAvatar = () => {
    const c = Hub.get('scfg'), p = c.photo || c.call_photo;
    if (!p) return esc(sionEmoji());
    if (/^(https?:|data:)/.test(p)) return `<img src="${esc(p)}" alt="" onerror="this.replaceWith('${esc(sionEmoji())}')">`;
    if (avCache[p]) return `<img src="${esc(avCache[p])}" alt="">`;
    if (avCache[p] !== '' && window.vault && window.vault.pageUrl) {
        avCache[p] = '';
        window.vault.pageUrl(p).then(u => { avCache[p] = u; rerender(); }, () => { avCache[p] = null; });
    }
    return esc(sionEmoji());
};
function sionUnread() {
    const c = Hub.get('sion').chat;
    for (let i = c.length - 1; i >= 0; i--) if (c[i].from === 'ai') return c[i].at > (ls.get(SION_SEEN) || '');
    return false;
}

/* ---------------- 일정 ---------------- */
function calColor(name) {
    const c = Hub.get('cal').colors || {};
    if (c[name]) return c[name];
    if (DEFAULT_CAL_COLORS[String(name).toLowerCase()]) return DEFAULT_CAL_COLORS[String(name).toLowerCase()];
    let h = 0; for (const ch of String(name)) h = (h * 31 + ch.charCodeAt(0)) % 360;
    return `hsl(${h} 55% 60%)`;
}
function calNames() {
    const cal = Hub.get('cal'), set = new Set(cal.calendars || []);
    cal.events.forEach(e => e.cal && set.add(e.cal));
    (cal.local || []).forEach(e => e.cal && set.add(e.cal));
    return [...set];
}
const hiddenCals = () => new Set((((Hub.get('mj').settings || {}).simple || {}).hiddenCals) || []);
function eventsOn(k) {
    const hide = hiddenCals();
    return Hub.get('cal').events.filter(e => !hide.has(e.cal) && (e.date || '') <= k && k <= (e.endDate || e.date || ''))
        .sort((a, b) => (b.allDay ? 1 : 0) - (a.allDay ? 1 : 0) || String(a.start || '').localeCompare(String(b.start || '')));
}
// 여기서 넣은 일정(local)을 날짜마다 펼침 — calendar_sync.py 의 expand_local 과 같은 규칙
function expandLocal(list) {
    const t = todayKey(), from = addDays(t, -BACK), to = addDays(t, AHEAD), out = [];
    (list || []).forEach(x => {
        const span = x.endDate && x.endDate > x.date ? daysBetween(x.date, x.endDate) : 0;
        const until = x.until && x.until < to ? x.until : to;
        const push = d => {
            if (addDays(d, span) < from || d > to) return;
            const row = { id: x.repeat ? x.id + '-' + d : x.id, lid: x.id, local: true, cal: x.cal || '', title: x.title || '', date: d, endDate: addDays(d, span) };
            if (x.allDay) row.allDay = true; else { row.start = x.start || '09:00'; row.end = x.end || x.start || '10:00'; }
            ['loc', 'note', 'alert', 'repeat'].forEach(f => { if (x[f]) row[f] = x[f]; });
            out.push(row);
        };
        if (!x.repeat) return push(x.date);
        const base = parseKey(x.date);
        for (let i = 0; i < 800; i++) {
            let d;
            if (x.repeat === 'daily') d = addDays(x.date, i);
            else if (x.repeat === 'weekly') d = addDays(x.date, i * 7);
            else if (x.repeat === 'monthly') { const n = new Date(base.getFullYear(), base.getMonth() + i, base.getDate()); if (n.getDate() !== base.getDate()) continue; d = keyOf(n); }
            else if (x.repeat === 'yearly') { const n = new Date(base.getFullYear() + i, base.getMonth(), base.getDate()); if (n.getMonth() !== base.getMonth()) continue; d = keyOf(n); }
            else break;
            if (d > until) break;
            push(d);
        }
    });
    return out;
}
function saveLocal(msg, fn) {
    return Hub.write('cal', msg, cur => {
        fn(cur.local);
        cur.events = cur.events.filter(e => !e.local).concat(expandLocal(cur.local))
            .sort((a, b) => (a.date + (a.start || '') + a.title).localeCompare(b.date + (b.start || '') + b.title));
    });
}

/* ---------------- 할 일 (다이어리와 같은 규칙) ---------------- */
function todosFor(k) {
    const t = todayKey();
    return Hub.get('todos').filter(x => !x.parent_id && (k === t
        ? (!x.is_completed && (!x.target_date || x.target_date <= t)) || (x.is_completed && (x.completed_date || x.target_date) === t)
        : x.is_completed ? (x.completed_date || x.target_date) === k : x.target_date === k))
        .sort((a, b) => (a.is_completed - b.is_completed) || ((a.sort_order || 0) - (b.sort_order || 0)));
}
const findTodo = (L, id) => L.find(x => String(x.id) === String(id));
function toggleTodo(id) {
    const x0 = findTodo(Hub.get('todos'), id); if (!x0) return;
    const on = !x0.is_completed, day = todayKey(), at = stamp();
    Hub.write('todos', '할 일 ' + (on ? '완료' : '취소'), L => {
        const x = findTodo(L, id); if (!x) return;
        x.is_completed = on; x.completed_date = on ? day : null;
        if (on) x.completed_at = at; else delete x.completed_at;
        if (Array.isArray(x.subtasks)) x.subtasks.forEach(st => { st.is_completed = on; });
    }).catch(() => {});
}

/* ---------------- 퀘스트 (김민정과 같은 규칙) ---------------- */
function questsToday() {
    const mj = Hub.get('mj'), k = todayKey(), dow = new Date().getDay(), log = mj.quest_log || {};
    const lastDone = id => { let best = ''; Object.keys(log).forEach(d => { if (d < k && log[d] && log[d][id] && d > best) best = d; }); return best; };
    return (mj.quests || []).filter(q => {
        if (q.kind === 'daily') return true;
        if (q.mode === 'week') return (q.days || []).includes(dow);
        if (q.mode === 'every') { const l = lastDone(q.id); return !l || daysBetween(l, k) >= (q.every || 1) || (log[k] && log[k][q.id]); }
        return true;
    }).map(q => ({ q, done: !!(log[k] && log[k][q.id]) }));
}
function toggleQuest(id) {
    const k = todayKey(), at = hmOf(new Date());
    Hub.write('mj', '퀘스트', d => {
        d.quest_log[k] = d.quest_log[k] || {};
        if (d.quest_log[k][id]) { delete d.quest_log[k][id]; if (!Object.keys(d.quest_log[k]).length) delete d.quest_log[k]; }
        else d.quest_log[k][id] = at;
    }).catch(() => {});
}

/* ==========================================================================
   그리기
   ========================================================================== */
function render() {
    const v = VIEWS.find(x => x.id === V.view) || VIEWS[0];
    const t = new Date();
    $('sp-title').textContent = v.id === 'calendar' ? MON_SHORT[V.m] : v.title;
    $('sp-today').textContent = t.getDate();
    document.title = 'simple · ' + v.name;
    drawNav();
    const keepTop = main.dataset.view === v.id ? root.scrollTop : 0;
    main.classList.toggle('still', main.dataset.view === v.id);   // 같은 화면을 다시 그릴 때는 움직이지 않게 (화면을 옮길 때만 살짝)
    const html = (VIEW_FN[v.id] || (() => ''))();
    main.innerHTML = html;
    main.dataset.view = v.id;
    $('sp-fab').hidden = !FAB[v.id];
    root.scrollTop = keepTop;
    root.style.setProperty('--hdr', $('sp-top').offsetHeight + 'px');
}
// simple 안의 화면 목록 — PC: 왼쪽 (Gravity 사이드바) / 휴대폰: 제목 아래 탭. 사이트 카테고리 이동은 사이트 사이드바(왼쪽 손잡이)가 맡음
function navBadge(id) {
    if (id === 'message' && sionUnread()) return '<span class="dot" aria-label="새 메시지"></span>';
    if (id === 'todo') { const n = todosFor(todayKey()).filter(x => !x.is_completed).length; return n ? `<span class="cnt-b">${n}</span>` : ''; }
    return '';
}
function navItems() {
    return VIEWS.map(v => `<a href="#simple" data-a="go" data-v="${v.id}" class="nv${v.id === V.view ? ' on' : ''}"${v.id === V.view ? ' aria-current="page"' : ''}><span class="ic">${I[v.id]}</span><span class="lb">${esc(v.name)}</span>${navBadge(v.id)}</a>`).join('');
}
function drawNav() {
    const t = new Date();
    $('sp-side').innerHTML =
        `<div class="sd-day"><b>${t.getDate()}</b><span><em>${KDOW[t.getDay()]}요일</em><small>${t.getFullYear()}. ${t.getMonth() + 1}</small></span></div>` +
        `<h4 class="sd-title">MENU</h4><div class="sd-list">${navItems()}</div>`;
    const tabs = $('sp-tabs');
    tabs.innerHTML = navItems();
    // 고른 탭이 보이게 가운데로
    const on = tabs.querySelector('.on');
    if (on && tabs.dataset.view !== V.view) {
        tabs.dataset.view = V.view;
        const x = on.offsetLeft - (tabs.clientWidth - on.offsetWidth) / 2;
        tabs.scrollTo({ left: Math.max(0, x), behavior: tabs.dataset.ready ? 'smooth' : 'auto' });
        tabs.dataset.ready = '1';
    }
}
function menuHtml() { return ''; }

/* ---------------- 오늘 ---------------- */
function viewToday() {
    const k = todayKey(), d = Hub.get('sion'), st = d.status || {}, si = st.sion || {}, mj = Hub.get('mj');
    let h = `<p class="hello">${esc(dayLabel(k))}${Hub.ok('sion') ? '' : ' · 불러오는 중…'}</p>`;
    // 시온 지금
    const mood = SION_MOODS[si.mood] || '';
    h += `<div class="sec"><div class="grp"><button class="sion-card" data-a="go" data-v="talk"><span class="av">${sionAvatar()}</span><span class="m">
        <span class="nm"><b>${esc(sionName())}</b>${mood ? `<span class="mood">${esc(mood)}</span>` : ''}<span class="muted" style="margin-left:auto">${si.at ? esc(ampm(si.at)) : ''}</span></span>
        <span class="line">${esc(si.line || '오늘 아직 말이 없어요')}</span>${si.act ? `<span class="act">${esc(si.act)}</span>` : ''}</span></button>`;
    // 마지막 메시지
    const c = d.chat.filter(r => r.img || noOoc(r.text)), last = c[c.length - 1];
    if (last) {
        const tx = last.img ? '사진' : PHOTO_RE.test(noOoc(last.text)) ? '사진' : noOoc(last.text);
        h += `<button class="row tap" data-a="go" data-v="message"><span class="m"><b>메시지</b><small>${last.from === 'me' ? '나: ' : ''}${esc(tx)}</small></span>${sionUnread() ? '<span class="dot"></span>' : ''}<span class="r">${esc(ampm(last.at))}</span><span class="chev">${I.chev}</span></button>`;
    }
    const lt = d.letters[k] || d.letters[addDays(k, -1)];
    if (lt && lt.body) h += `<button class="row tap" data-a="letter" data-v="${esc(d.letters[k] ? k : addDays(k, -1))}"><span class="m"><b>편지</b><small>${esc(lt.body.slice(0, 60))}</small></span><span class="chev">${I.chev}</span></button>`;
    h += '</div></div>';

    // 내 몸 상태: HP · 기분
    const hp = mj.hp.slice().sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).pop();
    const hpV = hp && hp.date === k ? hp.v : hp ? hp.v : 0;
    const moodsList = (mj.settings.mood_list && mj.settings.mood_list.length ? mj.settings.mood_list.map(m => [m.key, m.emoji, m.label]) : MOODS_DEF);
    const lastMood = mj.condition.filter(x => x.type === 'mood' && x.date === k).sort((a, b) => (a.time || '').localeCompare(b.time || '')).pop();
    h += `<div class="sec"><div class="sec-h"><b>나</b><button data-a="go" data-v="status">상태</button></div><div class="grp">
        <div class="row"><span class="m"><b>HP</b><small>${hp ? esc(hp.date === k ? hp.time : hp.date.slice(5).replace('-', '/')) + (hp.memo ? ' · ' + esc(hp.memo) : '') : '기록 없음'}</small></span>
        <span class="hearts">${[1, 2, 3, 4, 5].map(i => `<button type="button" class="${i <= hpV ? 'on' : ''}" data-a="hp" data-v="${i}" aria-label="하트 ${i}">${I.heart}</button>`).join('')}</span></div>
        <div class="row"><span class="m"><b>기분</b><small>${lastMood ? esc(lastMood.time) : '오늘 기록 없음'}</small></span></div>
        <div class="pad" style="padding-top:0"><div class="moods">${moodsList.map(([key, e, l]) => `<button type="button" class="${lastMood && lastMood.mood === key ? 'on' : ''}" data-a="mood" data-v="${esc(key)}" title="${esc(l)}" aria-label="${esc(l)}">${esc(e)}</button>`).join('')}</div></div>
    </div></div>`;

    // 오늘 일정
    const evs = eventsOn(k);
    h += `<div class="sec"><div class="sec-h"><b>일정</b><button data-a="go" data-v="calendar">캘린더</button></div><div class="grp agenda">` +
        (evs.length ? evs.map(evRow).join('') : '<div class="empty">오늘은 일정이 없어요</div>') + '</div></div>';

    // 퀘스트 · 할 일
    const qs = questsToday();
    if (qs.length) h += `<div class="sec"><div class="sec-h"><b>루틴</b><span>${qs.filter(x => x.done).length}/${qs.length}</span></div><div class="grp">` +
        qs.map(({ q, done }) => `<div class="row"><button type="button" class="chk${done ? ' on' : ''}" style="--c:${TODO_COLORS.mint}" data-a="quest" data-v="${esc(q.id)}" aria-pressed="${done}" aria-label="${esc(q.title)}">${I.check}</button><span class="m"><b class="${done ? 'done-t' : ''}">${esc(q.title)}</b></span></div>`).join('') + '</div></div>';
    const td = todosFor(k);
    h += `<div class="sec"><div class="sec-h"><b>할 일</b><button data-a="go" data-v="todo">전체</button></div><div class="grp">` +
        (td.length ? td.slice(0, 8).map(x => todoRow(x)).join('') : '<div class="empty">할 일이 없어요</div>') + '</div></div>';

    // 집안일
    const mh = Hub.get('mh'), doneObjs = Object.keys(mh.log).filter(id => mh.log[id] && mh.log[id][k] && mh.log[id][k].done && mh.objects[id]);
    h += `<div class="sec"><div class="sec-h"><b>집안일</b><button data-a="go" data-v="home">마이홈</button></div><div class="grp"><div class="pad">` +
        (doneObjs.length ? `<div class="sp-chips" style="padding:0">${doneObjs.map(id => `<span class="chip">${esc(mh.objects[id].emoji || '')} ${esc(mh.objects[id].act || mh.objects[id].name)}${mh.log[id][k].count > 1 ? ' ×' + mh.log[id][k].count : ''}</span>`).join('')}</div>` : '<span class="muted">아직 한 게 없어요</span>') +
        '</div></div></div>';
    return h;
}
function evRow(e) {
    const c = calColor(e.cal);
    const when = e.allDay ? '하루 종일' : `${esc(e.start || '')}<br><span style="color:var(--ink-3)">${esc(e.end || '')}</span>`;
    return `<button class="row tap" data-a="ev" data-v="${esc(e.id)}" data-lp="ev:${esc(e.id)}"><span class="when">${when}</span><span class="bar" style="--c:${c}"></span><span class="m"><b>${esc(e.title || '(제목 없음)')}</b><small>${esc(e.cal || '')}${e.loc ? ' · ' + esc(e.loc) : ''}</small></span></button>`;
}
function todoRow(x, extra) {
    const c = TODO_COLORS[x.category] || TODO_COLORS.gray, subs = (x.subtasks || []);
    const sub = subs.length ? ` · ${subs.filter(s => s.is_completed).length}/${subs.length}` : '';
    const late = (!x.is_completed && x.target_date && x.target_date < todayKey() ? ' · ' + x.target_date.slice(5).replace('-', '/') : '') + (extra || '');
    return `<div class="row" data-lp="todo:${esc(x.id)}"><button type="button" class="chk${x.is_completed ? ' on' : ''}" style="--c:${c}" data-a="todo-chk" data-v="${esc(x.id)}" aria-pressed="${!!x.is_completed}" aria-label="${esc(x.content)}">${I.check}</button>
        <button class="m" style="text-align:left" data-a="todo-edit" data-v="${esc(x.id)}"><b class="${x.is_completed ? 'done-t' : ''}">${esc(x.content)}</b>${TODO_CAT[x.category] || sub || late ? `<small>${esc(TODO_CAT[x.category] || '')}${sub}${late}</small>` : ''}</button></div>`;
}

/* ---------------- 캘린더 ---------------- */
function dayPanel(k) {
    const evs = eventsOn(k), dy = Hub.get('mj').diary.filter(x => x.date === k);
    return `<div class="day-open" role="region" aria-label="${esc(dayLabel(k))}"><div class="dh"><b>${esc(dayLabel(k))}</b><button data-a="ev-new" data-v="${k}">+ 일정</button></div>` +
        (evs.length || dy.length ? '<div class="agenda">' + evs.map(evRow).join('') +
            dy.map(x => `<button class="row tap" data-a="dy-open" data-v="${esc(x.id)}" data-lp="diary:${esc(x.id)}"><span class="when">일기</span><span class="m"><b>${esc(x.title || (x.body || '').split('\n')[0] || '일기')}</b></span></button>`).join('') + '</div>'
            : '<div class="empty">일정이 없어요</div>') + '</div>';
}
function monthGrid(y, m) {
    const first = new Date(y, m, 1), start = new Date(y, m, 1 - first.getDay()), tk = todayKey();
    const last = new Date(y, m + 1, 0).getDate(), cells = Math.ceil((first.getDay() + last) / 7) * 7;
    const diaryDays = new Set(Hub.get('mj').diary.map(x => x.date));
    let h = '<div class="month"><div class="wk"><span>s</span><span>m</span><span>t</span><span>w</span><span>t</span><span>f</span><span>s</span></div><div class="days">', openAt = '';
    for (let i = 0; i < cells; i++) {
        const d = new Date(start); d.setDate(start.getDate() + i);
        const k = keyOf(d), inM = d.getMonth() === m;
        if (inM && k === V.sel) openAt = k;
        if (!inM) h += '<span class="dc" aria-hidden="true"></span>';
        else {
            const evs = eventsOn(k), max = 3;
            h += `<button class="dc${d.getDay() % 6 === 0 ? ' we' : ''}${k === tk ? ' today' : ''}${k === V.sel ? ' sel' : ''}" data-a="day" data-v="${k}" aria-expanded="${k === V.sel}" aria-label="${esc(dayLabel(k))}${evs.length ? ', 일정 ' + evs.length + '개' : ''}${diaryDays.has(k) ? ', 일기' : ''}"><span class="n">${d.getDate()}${diaryDays.has(k) ? '<i class="dy"></i>' : ''}</span>` +
                evs.slice(0, max).map(e => e.allDay ? `<span class="ev all" style="--c:${calColor(e.cal)}"><span>${esc(e.title)}</span></span>` : `<span class="ev"><i class="cdot" style="--c:${calColor(e.cal)}"></i><span>${esc(e.title)}</span></span>`).join('') +
                (evs.length > max ? `<span class="ev more">+${evs.length - max}</span>` : '') + '</button>';
        }
        if (i % 7 === 6 && openAt) { h += dayPanel(openAt); openAt = ''; }   // 그 주 바로 밑
    }
    return h + '</div></div>';
}
function viewCalendar() {
    const y = V.y, m = V.m;
    let h = `<div class="cal-bar"><span>${y} · <button class="link" data-a="cals">캘린더 ${calNames().length}</button></span><span class="nav"><button data-a="mon" data-v="-1" aria-label="이전 달">${I.left}</button><button data-a="mon" data-v="1" aria-label="다음 달">${I.right}</button></span></div>`;
    h += monthGrid(y, m);
    // 다음 달 (사진처럼 이어서)
    const ny = m === 11 ? y + 1 : y, nm = (m + 1) % 12;
    h += `<div class="month-h" style="margin-top:26px"><b>${MON_EN[nm]}</b><sup>${nm + 1}</sup></div>` + monthGrid(ny, nm);
    return h;
}

/* ---------------- 라이브 ---------------- */
function viewLive() {
    const hide = hiddenCals(), tk = todayKey();
    const evs = Hub.get('cal').events.filter(e => LIVE_RE.test(e.cal || '') && !hide.has(e.cal)).sort((a, b) => (a.date + (a.start || '')).localeCompare(b.date + (b.start || '')));
    const seen = new Set(), list = evs.filter(e => { const s = e.date + e.title; if (seen.has(s)) return false; seen.add(s); return true; });
    if (!list.length) return '<div class="empty" style="padding-top:60px">라이브 캘린더에 일정이 없어요.<br>+ 로 공연을 넣어 보세요.</div>';
    const byM = {};
    list.forEach(e => { (byM[e.date.slice(0, 7)] = byM[e.date.slice(0, 7)] || []).push(e); });
    let h = '', divDone = false;
    Object.keys(byM).sort().forEach(ym => {
        const [yy, mm] = ym.split('-').map(Number);
        h += `<section class="live-sec"><div class="live-m"><span><b>${MON_EN[mm - 1]}</b><sup>${mm}</sup></span><span class="y">${yy}</span></div>`;
        byM[ym].forEach(e => {
            const past = e.endDate ? e.endDate < tk : e.date < tk;
            if (!past && !divDone) { divDone = true; h += '<div class="live-div">다가오는 공연</div>'; }
            h += `<button class="live-row${past ? ' past' : ''}" data-a="ev" data-v="${esc(e.id)}" data-lp="ev:${esc(e.id)}"><span class="d">( ${pad(+e.date.slice(8))} )</span><span>${esc(e.title)}</span></button>`;
        });
        h += '</section>';
    });
    return h;
}

/* ---------------- 메시지 · 대화: 김민정 화면의 메시지 창 · Status 대화를 그대로 ----------------
   처음 열 때 한 번 불러 두고(방은 안 그림), 닫으면 숨겨만 둠 → 다시 열 때 바로 · 실시간은 김민정 코드가 그대로 */
function openEmbed(mode) {
    toggleMenu(false); toggleSearch(false);
    let el = $('sp-embed');
    window.__mjEmbedClose = closeEmbed;
    if (el && document.getElementById('mj-root') && el.contains(document.getElementById('mj-root'))) {
        el.hidden = false;
        if (window.__openSion) window.__openSion(mode === 'talk' ? 'Status' : 'Message');
        return;
    }
    if (!el) { el = document.createElement('div'); el.id = 'sp-embed'; el.className = 'sp-embed'; root.appendChild(el); }
    el.hidden = false;
    el.innerHTML = '<div class="ld">불러오는 중…</div>';
    window.__mjOnly = mode === 'talk' ? 'talk' : 'sion';
    fetch('category/minjung/index.html?v=137', { cache: 'no-cache' }).then(r => r.text()).then(html => {
        if (!root.isConnected) return;
        if (window.jQuery) return window.jQuery(el).html(html);
        el.innerHTML = html;   // jQuery 가 없으면 스크립트를 직접 다시 넣어서 실행
        el.querySelectorAll('script').forEach(o => { const n = document.createElement('script'); [...o.attributes].forEach(a => n.setAttribute(a.name, a.value)); n.textContent = o.textContent; o.replaceWith(n); });
    }).catch(() => { el.innerHTML = '<div class="ld">불러오지 못했어요</div>'; });
}
function closeEmbed() {
    const el = $('sp-embed'); if (el) el.hidden = true;
    rerender();
}

/* ---------------- 상태 ---------------- */
function viewStatus() {
    const d = Hub.get('sion'), st = d.status || {}, si = st.sion || {}, me = st.me || {}, mj = Hub.get('mj');
    const cfg = (mj.settings || {}).status || {}, mode = cfg.mode === 'together' || cfg.mode === 'sleep' ? cfg.mode : 'home';
    const fresh = me.at && Date.now() - atMs(me.at) < 6 * 3600000;
    const myActs = new Set(V.acts || (fresh ? (me.acts || []).filter(a => a !== 'etc.') : []));
    let h = `<div class="sec"><div class="sec-h"><b>${esc(sionName())}</b><span>${si.at ? esc(ampm(si.at)) : ''}</span></div><div class="grp">
        <div class="sion-card" style="cursor:default"><span class="av">${sionAvatar()}</span><span class="m"><span class="nm"><b>${esc(si.act || '쉬는 중')}</b>${SION_MOODS[si.mood] ? `<span class="mood">${esc(SION_MOODS[si.mood])}</span>` : ''}</span><span class="line">${esc(si.line || '')}</span></span></div>
        <div class="row"><span class="m muted">${AI.wait.status ? '생각하는 중…' : '지금 상황으로 다시 물어볼 수 있어요'}</span><button class="btn" data-a="ask-sion" ${AI.wait.status ? 'disabled' : ''}>물어보기</button></div>
    </div></div>`;
    h += `<div class="sec"><div class="sec-h"><b>지금</b></div><div class="grp"><div class="pad"><div class="seg" role="radiogroup" aria-label="지금 상황">` +
        [['home', '집'], ['together', '같이 외출'], ['sleep', '잠']].map(([k2, n]) => `<button type="button" role="radio" aria-checked="${mode === k2}" class="${mode === k2 ? 'on' : ''}" data-a="mode" data-v="${k2}">${n}</button>`).join('') + '</div></div></div></div>';
    h += `<div class="sec"><div class="sec-h"><b>민정이 하는 일</b><span>${fresh ? esc(ampm(me.at)) : ''}</span></div><div class="grp">
        <div class="acts">${ACTS.map(a => `<button type="button" class="chip${myActs.has(a) ? ' on' : ''}" data-a="act" data-v="${esc(a)}" aria-pressed="${myActs.has(a)}">${esc(a)}</button>`).join('')}</div>
        <div class="pad" style="padding-top:0;display:flex;gap:8px"><input class="field" id="sp-me-memo" placeholder="메모 (안 써도 돼요)" value="${esc(V.memo != null ? V.memo : fresh ? me.memo || '' : '')}" style="flex:1"><button class="btn dark" data-a="act-save">저장</button></div>
    </div></div>`;
    // Condition 빠른 기록
    const k = todayKey(), cond = mj.condition.filter(x => x.date === k).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
    h += `<div class="sec"><div class="sec-h"><b>오늘 기록</b><button data-a="cond-new">+ 기록</button></div><div class="grp">` +
        (cond.length ? cond.map(x => {
            const what = x.type === 'meal' ? (MEAL_SLOTS.find(s => s[0] === x.slot) || [0, '식사'])[1] + (x.memo ? ' · ' + x.memo : '')
                : x.type === 'medicine' ? '💊 ' + (x.name || (x.meds || []).join(', '))
                : x.type === 'symptom' ? '🤕 ' + (x.tags || []).join(', ') + (x.level ? ' · ' + x.level : '')
                : x.type === 'mood' ? ((MOODS_DEF.find(m2 => m2[0] === x.mood) || [0, ''])[1] + ' ' + (x.mood || '')) : x.type;
            return `<div class="row" data-lp="cond:${esc(x.id)}"><span class="m"><b>${esc(what)}</b>${x.memo && x.type !== 'meal' ? `<small>${esc(x.memo)}</small>` : ''}</span><span class="r">${esc(x.time || '')}</span></div>`;
        }).join('') : '<div class="empty">아직 기록이 없어요</div>') + '</div></div>';
    return h;
}

/* ---------------- 다이어리 ---------------- */
function viewDiary() {
    const tab = V.dtab || 'diary';
    let h = `<div class="tabs" role="tablist">${[['diary', '일기'], ['memo', '메모'], ['letter', '편지']].map(([k2, n]) => `<button role="tab" aria-selected="${tab === k2}" class="${tab === k2 ? 'on' : ''}" data-a="dtab" data-v="${k2}">${n}</button>`).join('')}</div>`;
    if (tab === 'diary') {
        const list = Hub.get('mj').diary.slice().sort((a, b) => ((b.date || '') + (b.time || '')).localeCompare((a.date || '') + (a.time || '')));
        h += '<div class="grp">' + (list.length ? list.slice(0, V.limit).map(x => {
            const d = parseKey(x.date), body = String(x.body || '').replace(/!\[\]\([^)]*\)/g, '').trim(), th = (x.imgs || [])[0];
            return `<button class="row tap dy-row" data-a="dy-open" data-v="${esc(x.id)}" data-lp="diary:${esc(x.id)}"><span class="date"><b>${d.getDate()}</b><small>${d.getMonth() + 1}월 ${KDOW[d.getDay()]}</small></span><span class="m"><b>${esc(x.title || body.split('\n')[0] || '일기')}</b><small>${esc(x.title ? body.slice(0, 90) : body.split('\n').slice(1).join(' ').slice(0, 90))}</small></span>${th ? `<img class="th" src="${esc(th)}" alt="" loading="lazy">` : ''}</button>`;
        }).join('') : '<div class="empty">아직 일기가 없어요</div>') + '</div>';
        if (list.length > V.limit) h += '<p style="text-align:center;margin-top:12px"><button class="btn" data-a="older">더 보기</button></p>';
    } else if (tab === 'memo') {
        const mm = Hub.get('memos'), mt = V.mtab || 'all';
        h += `<div class="chips-x">${[['all', '전체']].concat(mm.tabs.map(t => [t.id, t.name])).map(([id, n]) => `<button class="chip${mt === id ? ' on' : ''}" data-a="mtab" data-v="${esc(id)}">${esc(n)}</button>`).join('')}</div>`;
        const list = mm.items.filter(x => mt === 'all' || x.tab === mt).sort((a, b) => ((b.date || '') + (b.time || '')).localeCompare((a.date || '') + (a.time || '')));
        h += '<div class="grp">' + (list.length ? list.slice(0, V.limit).map(x => {
            const tx = stripHtml(x.html || x.body || '');
            return `<button class="row tap" data-a="memo-open" data-v="${esc(x.id)}" data-lp="memo:${esc(x.id)}"><span class="m"><b>${esc(x.title || tx.split('\n')[0] || '메모')}</b><small>${esc((x.date || '').slice(5).replace('-', '/'))} · ${esc(tx.split('\n').slice(x.title ? 0 : 1).join(' ').slice(0, 80))}</small></span></button>`;
        }).join('') : '<div class="empty">메모가 없어요</div>') + '</div>';
    } else {
        const L = Hub.get('sion').letters, days = Object.keys(L).sort().reverse();
        h += '<div class="grp">' + (days.length ? days.slice(0, V.limit).map(k2 => `<button class="row tap" data-a="letter" data-v="${esc(k2)}"><span class="m"><b>${esc(dayLabel(k2))}</b><small>${esc(String(L[k2].body || '').slice(0, 80))}</small></span>${(L[k2].replies || []).length ? `<span class="r">답장 ${(L[k2].replies || []).length}</span>` : ''}<span class="chev">${I.chev}</span></button>`).join('') : '<div class="empty">밤마다 ' + esc(sionName()) + '의 편지가 와요</div>') + '</div>';
    }
    return h;
}

/* ---------------- 할 일: 다이어리 할 일 창과 같은 구성 (날짜 · 주 · 진행 · 추가 · 분류별 묶음) ---------------- */
const QUAD_OPT = [[0, '미지정'], [1, '실행'], [2, '계획'], [3, '위임'], [4, '제거']];
const HRT = c => `<svg class="hrt" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 13.6S2.4 10.4 2.4 6.3A2.8 2.8 0 0 1 8 4.6a2.8 2.8 0 0 1 5.6 1.7c0 4.1-5.6 7.3-5.6 7.3z" fill="${c}"></path></svg>`;
const hexA = (h, a) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };
const inkOf = h => { const n = parseInt(h.slice(1), 16), f = v => Math.round(v * .55); return `rgb(${f(n >> 16 & 255)},${f(n >> 8 & 255)},${f(n & 255)})`; };
function viewTodo() {
    const k = V.tdate || todayKey(), list = todosFor(k), tk = todayKey(), d = parseKey(k);
    const done = list.filter(t => t.is_completed).length, pct = list.length ? Math.round(done / list.length * 100) : 0;
    const sun = addDays(k, -d.getDay());
    let week = '';
    for (let i = 0; i < 7; i++) { const kk = addDays(sun, i); week += `<button data-a="tdate" data-v="${kk}" class="${kk === k ? 'on ' : ''}${kk === tk ? 'today' : ''}" aria-pressed="${kk === k}">${KDOW[i]}<small>${parseKey(kk).getDate()}</small></button>`; }
    let h = `<div class="td">
        <div class="td-nav"><button class="rb round" data-a="tdate" data-v="${addDays(k, -1)}" aria-label="전날">${I.left}</button><div class="d">${d.getMonth() + 1}월 ${d.getDate()}일 ${KDOW[d.getDay()]}요일</div><button class="rb round" data-a="tdate" data-v="${addDays(k, 1)}" aria-label="다음 날">${I.right}</button><button class="rb" data-a="tdate" data-v="${tk}">오늘</button></div>
        <div class="td-week">${week}</div>
        <div class="td-prog"><div class="bar"><i style="width:${pct}%"></i></div><span>${done} / ${list.length}</span></div>
        <form class="t-add" data-f="todo"><button type="button" class="t-cat" data-a="t-pick" data-v="cat" aria-label="분류: ${esc(TODO_CAT[V.tCat] || '기본')}" aria-expanded="${V.tPick === 'cat'}">${HRT(TODO_COLORS[V.tCat] || TODO_COLORS.gray)}</button>
            <input name="v" data-k="tDraft" value="${esc(V.tDraft || '')}" placeholder="할 일" autocomplete="off" enterkeyhint="done" aria-label="할 일">
            <button type="button" class="t-quad" data-a="t-pick" data-v="quad" aria-expanded="${V.tPick === 'quad'}">${esc((QUAD_OPT.find(x => x[0] === (V.tQuad || 0)) || QUAD_OPT[0])[1])}</button>
            <button type="submit" class="plus" aria-label="추가">${I.plus}</button></form>` +
        (V.tPick === 'cat' ? '<div class="t-pop">' + Object.keys(TODO_COLORS).map(c => `<button type="button" data-a="t-set" data-v="cat:${c}" class="${V.tCat === c ? 'on' : ''}"><i style="background:${TODO_COLORS[c]}"></i>${esc(TODO_CAT[c] || '')}</button>`).join('') + '</div>' : '') +
        (V.tPick === 'quad' ? '<div class="t-pop">' + QUAD_OPT.map(([q, n]) => `<button type="button" data-a="t-set" data-v="quad:${q}" class="${(V.tQuad || 0) === q ? 'on' : ''}">${n}</button>`).join('') + '</div>' : '');
    // 분류별로 묶고, 오른쪽 네모 체크는 그 분류 색
    h += Object.keys(TODO_COLORS).map(c => {
        const L = list.filter(t => (t.category || 'gray') === c); if (!L.length) return '';
        const col = TODO_COLORS[c];
        return `<div class="t-grp" style="--c:${col}"><span class="pill" style="background:${hexA(col, .22)};color:${inkOf(col)}">${HRT(col)}${esc(TODO_CAT[c] || '')}</span><div class="gl">` + L.map(t => {
            const late = !t.is_completed && t.target_date && t.target_date < k;
            const meta = [late ? `<span class="late">${t.target_date.slice(5).replace('-', '.')}</span>` : '', (t.subtasks || []).length ? t.subtasks.filter(x => x.is_completed).length + '/' + t.subtasks.length : ''].filter(Boolean).join(' · ');
            return `<div class="t-row${t.is_completed ? ' done' : ''}" data-lp="todo:${esc(t.id)}"><button class="tx" data-a="todo-edit" data-v="${esc(t.id)}"><span class="t">${esc(t.content)}</span>${meta ? `<span class="mm">${meta}</span>` : ''}</button>
                <button class="t-box${t.is_completed ? ' on' : ''}" data-a="todo-chk" data-v="${esc(t.id)}" aria-pressed="${!!t.is_completed}" aria-label="${esc(t.content)} ${t.is_completed ? '안 한 걸로' : '했어요'}">${t.is_completed ? I.check : ''}</button></div>`;
        }).join('') + '</div></div>';
    }).join('');
    if (!list.length) h += '<div class="empty">할 일이 없어요</div>';
    if (k < tk && list.some(t => !t.is_completed)) h += '<button class="btn td-carry" data-a="t-carry">못 한 일 오늘로 옮기기</button>';
    return h + '</div>';
}

/* ---------------- 마이홈 ---------------- */
function viewHome() {
    const mh = Hub.get('mh'), k = todayKey(), zones = mh.zones && mh.zones.length ? mh.zones : [...new Set(Object.values(mh.objects).map(o => o.zone).filter(Boolean))];
    const z = V.zone || 'all';
    let h = `<p class="hello">${esc(mh.place || '')}</p>`;
    h += `<div class="chips-x">${[['all', '전체']].concat(zones.map(x => [x, x])).map(([id, n]) => `<button class="chip${z === id ? ' on' : ''}" data-a="zone" data-v="${esc(id)}">${esc(n)}</button>`).join('')}</div>`;
    const objs = Object.entries(mh.objects).filter(([id, o]) => o && (z === 'all' || o.zone === z) && id !== 'cook');
    h += '<div class="sec"><div class="grp">' + (objs.length ? objs.map(([id, o]) => {
        const r = (mh.log[id] || {})[k] || {}, n = r.count || (r.done ? 1 : 0);
        return `<div class="row" data-lp="mh:${esc(id)}"><span class="emo">${esc(o.emoji || '·')}</span><span class="m"><b>${esc(o.act || o.name)}</b><small>${esc(o.zone || '')} · ${esc(o.name || '')}${r.memo ? ' · ' + esc(r.memo) : ''}</small></span>
            <span class="cnt"><button type="button" data-a="mh" data-v="${esc(id)}" data-n="-1" aria-label="${esc(o.act || o.name)} 빼기" ${n ? '' : 'disabled style="opacity:.3"'}>−</button><b>${n || ''}</b><button type="button" data-a="mh" data-v="${esc(id)}" data-n="1" aria-label="${esc(o.act || o.name)} 했어요">+</button></span></div>`;
    }).join('') : '<div class="empty">마이홈에 가구가 없어요</div>') + '</div></div>';
    // 장바구니
    const shop = mh.shopping.slice().sort((a, b) => (a.done - b.done) || String(b.at || '').localeCompare(String(a.at || '')));
    h += `<div class="sec"><div class="sec-h"><b>장바구니</b><span>${shop.filter(s => !s.done).length}</span></div><div class="grp">
        <form class="add-line" data-f="shop"><input name="v" placeholder="살 것" autocomplete="off" enterkeyhint="done"><button class="btn dark" type="submit">추가</button></form>` +
        shop.slice(0, 30).map(s => `<div class="row" data-lp="shop:${esc(s.id)}"><button type="button" class="chk${s.done ? ' on' : ''}" data-a="shop" data-v="${esc(s.id)}" aria-pressed="${!!s.done}" aria-label="${esc(s.name)}">${I.check}</button><span class="m"><b class="${s.done ? 'done-t' : ''}">${esc(s.name)}</b>${s.tag ? `<small>${esc(s.tag)}</small>` : ''}</span><button class="link" data-a="shop-del" data-v="${esc(s.id)}" aria-label="지우기">${I.x}</button></div>`).join('') + '</div></div>';
    // 현관 메모
    if (mh.notes.length) h += `<div class="sec"><div class="sec-h"><b>현관 메모</b></div><div class="grp">${mh.notes.map(n => `<div class="row"><span class="m"><b>${esc(n.title || '메모')}</b><small>${esc(n.body || '')}</small></span><span class="r">${esc((n.date || '').slice(5).replace('-', '/'))}</span></div>`).join('')}</div></div>`;
    return h;
}

/* ---------------- 인스타그램 (자리만) ---------------- */
function viewInstagram() {
    // 나중에 인스타그램 코드를 이 칸(#sp-instagram)에 넣으면 됨
    return `<div id="sp-instagram" class="slot" data-slot="instagram">${I.instagram}<span>인스타그램 자리</span></div>`;
}

const VIEW_FN = { today: viewToday, calendar: viewCalendar, status: viewStatus, diary: viewDiary, todo: viewTodo, home: viewHome, live: viewLive, instagram: viewInstagram };
const FAB = { today: 'todo', calendar: 'ev', diary: 'diary', todo: 'todo', live: 'ev', status: 'cond' };

/* ==========================================================================
   아래에서 올라오는 판
   ========================================================================== */
let sheetClose = null, sheetSubs = [];
const sheetOn = fn => { sheetSubs.push(fn); Hub.on(fn); };   // 판이 열려 있는 동안만 받는 실시간 변화
function openSheet(html, bind, opts) {
    sheetSubs.forEach(fn => Hub.fns.delete(fn)); sheetSubs = [];
    const bg = $('sp-sheet-bg'), sh = $('sp-sheet');
    sh.innerHTML = html; sh.setAttribute('aria-label', (opts && opts.label) || '');
    bg.hidden = false; bg.classList.add('out');
    requestAnimationFrame(() => requestAnimationFrame(() => bg.classList.remove('out')));
    const prevFocus = document.activeElement;
    const close = () => {
        bg.classList.add('out');
        setTimeout(() => { bg.hidden = true; sh.innerHTML = ''; }, 300);
        document.removeEventListener('keydown', key, true);
        sheetSubs.forEach(fn => Hub.fns.delete(fn)); sheetSubs = [];
        sheetClose = null;
        if (prevFocus && prevFocus.focus) try { prevFocus.focus({ preventScroll: true }); } catch (e) {}
    };
    const key = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    document.addEventListener('keydown', key, true);
    bg.onclick = e => { if (e.target === bg) close(); };
    sheetClose = close;
    if (bind) bind(sh, close);
    const f = sh.querySelector('[autofocus]'); if (f) setTimeout(() => f.focus(), 60);
    return close;
}
const sheetTop = (title, okLabel) => `<div class="sh-top"><button class="g-btn" type="button" data-s="x" aria-label="닫기">${I.x}</button><span class="ttl">${esc(title || '')}</span>${okLabel === false ? '<span style="width:36px"></span>' : `<button class="g-btn" type="button" data-s="ok" aria-label="${esc(okLabel || '저장')}">${I.ok}</button>`}</div>`;
function confirmSheet(msg, ok, danger) {
    return new Promise(res => {
        let done = false;
        const close = openSheet(`<p style="font-size:14px;margin:6px 2px 18px;white-space:pre-line">${esc(msg)}</p><div class="sh-foot"><button class="btn" data-s="no">취소</button><button class="btn ${danger ? 'danger' : 'dark'}" data-s="yes">${esc(ok || '확인')}</button></div>`, (sh, c) => {
            sh.addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (!b) return; done = true; c(); res(b.dataset.s === 'yes'); });
        }, { label: '확인' });
        const bg = $('sp-sheet-bg'), was = bg.onclick;
        bg.onclick = e => { if (e.target === bg && !done) { done = true; close(); res(false); } else if (was) was(e); };
    });
}

/* ---------------- 일정 판 (사진 3 모양) ---------------- */
function openEvent(ev) {
    if (ev && !ev.local) return showEvent(ev);
    const base = ev ? (Hub.get('cal').local.find(x => x.id === ev.lid) || ev) : null;
    const t = new Date(), k = V.sel || todayKey();
    const startH = pad(Math.min(23, t.getHours() + 1)) + ':00';
    const d = base ? clone(base) : { id: uid('l'), title: '', cal: V.view === 'live' ? (calNames().find(n => LIVE_RE.test(n)) || 'live') : (calNames()[0] || 'work'), date: k, start: startH, endDate: k, end: pad(Math.min(23, t.getHours() + 2)) + ':00', allDay: false, repeat: '', alert: 10, loc: '', note: '' };
    d.hasEnd = d.allDay ? d.endDate !== d.date : true;
    const names = [...new Set(calNames().concat(d.cal ? [d.cal] : []))];
    const durMin = () => { if (d.allDay) return 0; const [a, b] = [d.date + 'T' + d.start, d.endDate + 'T' + d.end].map(x => new Date(x).getTime()); return Math.round((b - a) / 60000); };
    const DURS = [[30, '30m'], [60, '1h'], [90, '1h 30m'], [120, '2h'], [0, '기타']];
    const durTxt = m => m <= 0 ? '' : (m >= 60 ? Math.floor(m / 60) + 'h' : '') + (m % 60 ? ' ' + (m % 60) + 'm' : '');
    const draw = sh => {
        const dm = durMin();
        sh.innerHTML = sheetTop(base ? '일정 고치기' : '새 일정') +
            `<input class="sh-title" data-k="title" placeholder="제목" value="${esc(d.title)}" ${base ? '' : 'autofocus'} aria-label="제목">
            <label class="cal-pick"><i class="cdot" style="--c:${calColor(d.cal)}"></i><select data-k="cal" aria-label="캘린더">${names.map(n => `<option ${n === d.cal ? 'selected' : ''}>${esc(n)}</option>`).join('')}<option value="__new">+ 새 캘린더</option></select>${I.chev}</label>
            <div class="seg" style="margin-bottom:8px"><button type="button" class="${d.allDay ? '' : 'on'}" data-s="timed">시간 지정</button><button type="button" class="${d.allDay ? 'on' : ''}" data-s="allday">하루 종일</button></div>
            <div class="kv"><span>시작</span><span class="vals"><input type="date" data-k="date" value="${esc(d.date)}" aria-label="시작 날짜">${d.allDay ? '' : `<input type="time" data-k="start" value="${esc(d.start)}" aria-label="시작 시각">`}</span></div>
            <div class="kv"><span>${d.allDay ? '여러 날' : '끝나는 시각'}</span><button type="button" class="tog${d.hasEnd ? ' on' : ''}" data-s="hasEnd" role="switch" aria-checked="${d.hasEnd}" aria-label="끝 정하기"></button></div>
            ${d.hasEnd ? `<div class="kv"><span>끝</span><span class="vals"><input type="date" data-k="endDate" value="${esc(d.endDate)}" aria-label="끝 날짜">${d.allDay ? '' : `<input type="time" data-k="end" value="${esc(d.end)}" aria-label="끝 시각">`}</span></div>` : ''}
            ${d.allDay ? '' : `<div class="kv"><span>${I.clock}걸리는 시간</span><span class="muted">${esc(durTxt(dm))}</span></div>
            <div class="durs">${DURS.map(([mn, l]) => `<button type="button" class="${(mn && mn === dm) || (!mn && !DURS.some(x => x[0] === dm)) ? 'on' : ''}" data-s="dur" data-v="${mn}">${l}</button>`).join('')}</div>`}
            <div class="kv"><span>${I.repeat}반복</span><select data-k="repeat" aria-label="반복">${[['', '안 함'], ['daily', '매일'], ['weekly', '매주'], ['monthly', '매월'], ['yearly', '매년']].map(([v, l]) => `<option value="${v}" ${d.repeat === v || (!d.repeat && !v) ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
            <div class="kv"><span>${I.bell}알림</span><select data-k="alert" aria-label="알림">${[[0, '없음'], [5, '5분 전'], [10, '10분 전'], [30, '30분 전'], [60, '1시간 전']].map(([v, l]) => `<option value="${v}" ${+d.alert === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
            <div class="kv"><span>${I.pin}장소</span><input class="txt" data-k="loc" value="${esc(d.loc || '')}" placeholder="없음" aria-label="장소"></div>
            <div class="kv" style="align-items:flex-start"><span style="padding-top:8px">${I.note}메모</span><textarea class="field" data-k="note" rows="2" style="flex:1;margin-top:4px" aria-label="메모">${esc(d.note || '')}</textarea></div>
            ${base ? `<div class="sh-foot"><button class="btn danger" data-s="del">일정 지우기</button></div>` : ''}`;
    };
    openSheet('', (sh, close) => {
        draw(sh);
        sh.addEventListener('input', e => {
            const f = e.target.dataset.k; if (!f) return;
            d[f] = e.target.value;
            if (f === 'date' && (!d.hasEnd || d.endDate < d.date)) d.endDate = d.date;
            if (f === 'start' && !d.allDay) { const s = new Date(d.date + 'T' + d.start), en = new Date(d.endDate + 'T' + d.end); if (!(en > s)) { s.setHours(s.getHours() + 1); d.end = hmOf(s); d.endDate = keyOf(s); } }
            if (['date', 'start', 'end', 'endDate'].includes(f) || f === 'alert') { if (f !== 'alert') draw(sh); }
        });
        sh.addEventListener('change', e => {
            if (e.target.dataset.k === 'cal' && e.target.value === '__new') {
                const n = (prompt('새 캘린더 이름') || '').trim(); d.cal = n || d.cal; if (n && !names.includes(n)) names.push(n); draw(sh);
            } else if (e.target.dataset.k === 'cal') draw(sh);
        });
        sh.addEventListener('click', async e => {
            const b = e.target.closest('[data-s]'); if (!b) return;
            const s = b.dataset.s;
            if (s === 'x') return close();
            if (s === 'timed' || s === 'allday') { d.allDay = s === 'allday'; if (d.allDay && !d.hasEnd) d.endDate = d.date; return draw(sh); }
            if (s === 'hasEnd') { d.hasEnd = !d.hasEnd; if (!d.hasEnd) { d.endDate = d.date; if (!d.allDay) { const s2 = new Date(d.date + 'T' + d.start); s2.setHours(s2.getHours() + 1); d.end = hmOf(s2); d.endDate = keyOf(s2); } } return draw(sh); }
            if (s === 'dur') {
                const mn = +b.dataset.v;
                if (!mn) { const v = parseInt(prompt('몇 분?', String(durMin() || 60)) || '', 10); if (!(v > 0)) return; return setDur(v); }
                return setDur(mn);
            }
            if (s === 'del') {
                if (!(await confirmSheet('"' + (d.title || '일정') + '"' + (d.repeat ? ' (반복 전부)' : '') + '을 지울까요?', '지우기', true))) return;
                saveLocal('일정 지우기', L => { const i = L.findIndex(x => x.id === d.id); if (i > -1) L.splice(i, 1); }).catch(() => {});
                return;
            }
            if (s === 'ok') {
                if (!d.title.trim()) { toast('제목을 적어 주세요'); return; }
                const row = { id: d.id, cal: d.cal, title: d.title.trim(), date: d.date, endDate: d.hasEnd && d.endDate >= d.date ? d.endDate : d.date, at: stamp() };
                if (d.allDay) row.allDay = true; else { row.start = d.start; row.end = d.end; if (row.endDate === row.date && row.end < row.start) row.end = row.start; }
                if (d.repeat) row.repeat = d.repeat;
                if (+d.alert) row.alert = +d.alert;
                if ((d.loc || '').trim()) row.loc = d.loc.trim();
                if ((d.note || '').trim()) row.note = d.note.trim();
                close();
                saveLocal(base ? '일정 고침' : '일정 추가', L => { const i = L.findIndex(x => x.id === row.id); if (i > -1) L[i] = row; else L.push(row); }).catch(() => {});
            }
        });
        function setDur(mn) { const s2 = new Date(d.date + 'T' + d.start); s2.setMinutes(s2.getMinutes() + mn); d.end = hmOf(s2); d.endDate = keyOf(s2); d.hasEnd = true; draw(sh); }
    }, { label: '일정' });
}
function showEvent(e) {
    const c = calColor(e.cal);
    openSheet(sheetTop('', false) +
        `<p class="read-h">${esc(e.title || '(제목 없음)')}</p><p class="cal-pick" style="padding-bottom:8px"><i class="cdot" style="--c:${c}"></i>${esc(e.cal || '')}</p>
        <div class="kv"><span>날짜</span><span>${esc(dayLabel(e.date))}${e.endDate && e.endDate !== e.date ? ' – ' + esc(dayLabel(e.endDate)) : ''}</span></div>
        <div class="kv"><span>시간</span><span>${e.allDay ? '하루 종일' : esc((e.start || '') + ' – ' + (e.end || ''))}</span></div>
        ${e.loc ? `<div class="kv"><span>장소</span><span>${esc(e.loc)}</span></div>` : ''}
        ${e.note ? `<div class="kv" style="align-items:flex-start"><span>메모</span><span class="read" style="text-align:right;flex:1">${esc(e.note)}</span></div>` : ''}
        <p class="ro">아이폰 캘린더에서 온 일정이에요. 고치려면 아이폰에서 고쳐 주세요 (15분마다 들어와요).</p>`,
        (sh, close) => sh.addEventListener('click', ev => { if (ev.target.closest('[data-s=x]')) close(); }), { label: e.title });
}
function openCals() {
    const names = calNames();
    const draw = sh => {
        const hide = hiddenCals();
        sh.innerHTML = sheetTop('캘린더', false) + '<div class="sec-h"><b>iCloud · simple</b></div><div class="grp">' +
            names.map(n => `<div class="row"><i class="cdot" style="--c:${calColor(n)};width:9px;height:9px"></i><span class="m"><b>${esc(n)}</b></span><button type="button" class="tog${hide.has(n) ? '' : ' on'}" data-s="tog" data-v="${esc(n)}" role="switch" aria-checked="${!hide.has(n)}" aria-label="${esc(n)} 보이기"></button></div>`).join('') +
            '</div><p class="ro">켜고 끈 것은 이 저장소에 저장돼서 모든 기기에서 똑같이 보여요.</p>';
    };
    openSheet('', (sh, close) => {
        draw(sh);
        sheetOn(keys => { if (keys.includes('mj') || keys.includes('cal')) draw(sh); });
        sh.addEventListener('click', e => {
            const b = e.target.closest('[data-s]'); if (!b) return;
            if (b.dataset.s === 'x') return close();
            if (b.dataset.s === 'tog') {
                const n = b.dataset.v;
                Hub.write('mj', 'simple: 캘린더 보기', d => {
                    const s = d.settings.simple = d.settings.simple || {}, set = new Set(s.hiddenCals || []);
                    set.has(n) ? set.delete(n) : set.add(n); s.hiddenCals = [...set];
                }).catch(() => {});
            }
        });
    }, { label: '캘린더' });
}

/* ---------------- 할 일 판 ---------------- */
function openTodo(x0) {
    const d = x0 ? clone(x0) : { content: '', category: V.tCat || 'gray', target_date: V.view === 'todo' ? (V.tdate || todayKey()) : todayKey(), subtasks: [] };
    const draw = sh => {
        sh.innerHTML = sheetTop(x0 ? '할 일' : '새 할 일') +
            `<input class="sh-title" data-k="content" placeholder="할 일" value="${esc(d.content)}" ${x0 ? '' : 'autofocus'} aria-label="할 일">
            <div class="kv"><span>분류</span><span class="muted">${esc(TODO_CAT[d.category] || '')}</span></div>
            <div class="cols" role="radiogroup" aria-label="분류">${Object.keys(TODO_COLORS).map(c => `<button type="button" role="radio" aria-checked="${d.category === c}" class="col-btn${d.category === c ? ' on' : ''}" style="--c:${TODO_COLORS[c]}" data-s="cat" data-v="${c}" title="${esc(TODO_CAT[c] || c)}" aria-label="${esc(TODO_CAT[c] || c)}"></button>`).join('')}</div>
            <div class="kv" style="margin-top:10px"><span>날짜</span><input type="date" data-k="target_date" value="${esc(d.target_date || '')}" aria-label="날짜"></div>
            ${(d.subtasks || []).length ? `<div class="kv"><span>하위 할 일</span><span class="muted">${d.subtasks.filter(s => s.is_completed).length}/${d.subtasks.length}</span></div>` +
                d.subtasks.map((s, i) => `<div class="row" style="padding:6px 0"><button type="button" class="chk${s.is_completed ? ' on' : ''}" style="--c:${TODO_COLORS[d.category] || TODO_COLORS.gray}" data-s="sub" data-v="${i}" aria-label="${esc(s.content)}">${I.check}</button><span class="m"><b class="${s.is_completed ? 'done-t' : ''}">${esc(s.content)}</b></span></div>`).join('') : ''}
            ${x0 ? '<div class="sh-foot"><button class="btn danger" data-s="del">지우기</button></div>' : ''}`;
    };
    openSheet('', (sh, close) => {
        draw(sh);
        sh.addEventListener('input', e => { const f = e.target.dataset.k; if (f) d[f] = e.target.value; });
        sh.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.k === 'content' && !e.isComposing) { e.preventDefault(); sh.querySelector('[data-s=ok]').click(); } });
        sh.addEventListener('click', async e => {
            const b = e.target.closest('[data-s]'); if (!b) return;
            const s = b.dataset.s;
            if (s === 'x') return close();
            if (s === 'cat') { d.category = b.dataset.v; return draw(sh); }
            if (s === 'sub') { const st = d.subtasks[+b.dataset.v]; st.is_completed = !st.is_completed; return draw(sh); }
            if (s === 'del') {
                if (!(await confirmSheet('"' + x0.content + '" 을(를) 지울까요?', '지우기', true))) return;
                Hub.write('todos', '할 일 지우기', L => { const i = L.findIndex(x => String(x.id) === String(x0.id)); if (i > -1) L.splice(i, 1); }).catch(() => {});
                return;
            }
            if (s === 'ok') {
                const content = d.content.trim(); if (!content) return toast('할 일을 적어 주세요');
                close();
                if (!x0) {
                    const now = Date.now();
                    const row = { id: now, created_at: new Date().toISOString(), content, category: d.category, matrix_quadrant: 0, is_completed: false,
                        target_date: d.target_date || null, parent_id: null, subtasks: [], repeat_type: null, repeat_days: null, sort_order: now, completed_date: null };
                    Hub.write('todos', '할 일 추가', L => { L.push(row); }).catch(() => {});
                } else {
                    const subs = d.subtasks || [], allSub = subs.length > 0 && subs.every(st => st.is_completed);
                    Hub.write('todos', '할 일 고치기', L => {
                        const x = findTodo(L, x0.id); if (!x) return;
                        Object.assign(x, { content, category: d.category, target_date: d.target_date || null, subtasks: subs });
                        if (allSub && !x.is_completed) { x.is_completed = true; x.completed_date = todayKey(); x.completed_at = stamp(); }
                    }).catch(() => {});
                }
            }
        });
    }, { label: '할 일' });
}

/* ---------------- 일기 판 ---------------- */
function openDiaryRead(x) {
    const body = esc(x.body || '').replace(/!\[\]\(([^)\s]+)\)/g, (m, p) => `<img src="${p}" alt="" loading="lazy">`);
    openSheet(sheetTop('', false) +
        `<p class="muted">${esc(dayLabel(x.date))} ${esc(x.time || '')}</p>${x.title ? `<p class="read-h">${esc(x.title)}</p>` : ''}
        <div class="read" style="margin-top:8px" data-lb-group>${body}</div>
        ${(x.tags || []).length ? `<p style="margin-top:12px">${x.tags.map(t => `<span class="tag">#${esc(t)}</span>`).join('')}</p>` : ''}
        <div class="sh-foot"><button class="btn danger" data-s="del">지우기</button><button class="btn" data-s="edit">고치기</button></div>`,
        (sh, close) => sh.addEventListener('click', async e => {
            const b = e.target.closest('[data-s]'); if (!b) return;
            if (b.dataset.s === 'x') return close();
            if (b.dataset.s === 'edit') { close(); return setTimeout(() => openDiaryEdit(x), 320); }
            if (b.dataset.s === 'del') {
                if ((x.imgs || []).length && !(await confirmSheet('사진이 있는 일기예요. 글만 지워지고 사진 파일은 남아요. 지울까요?', '지우기', true))) return;
                if (!(x.imgs || []).length && !(await confirmSheet('이 일기를 지울까요?', '지우기', true))) return;
                Hub.write('mj', '일기 지우기', d => { d.diary = d.diary.filter(y => y.id !== x.id); }).catch(() => {});
            }
        }), { label: '일기' });
}
function openDiaryEdit(x0) {
    const now = new Date();
    const d = x0 ? clone(x0) : { id: 'dy' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), date: V.sel || todayKey(), time: hmOf(now), title: '', body: '', tags: [] };
    openSheet(sheetTop(x0 ? '일기 고치기' : '오늘의 일기') +
        `<input class="sh-title" data-k="title" placeholder="제목 (안 써도 돼요)" value="${esc(d.title || '')}" aria-label="제목">
        <div class="kv"><span>날짜</span><span class="vals"><input type="date" data-k="date" value="${esc(d.date)}" aria-label="날짜"><input type="time" data-k="time" value="${esc(d.time || '')}" aria-label="시각"></span></div>
        <textarea class="field" data-k="body" rows="9" placeholder="오늘 있었던 일" style="margin-top:8px" ${x0 ? '' : 'autofocus'} aria-label="본문">${esc(d.body || '')}</textarea>
        <input class="field" data-k="tags" placeholder="#태그 (띄어서)" value="${esc((d.tags || []).map(t => '#' + t).join(' '))}" style="margin-top:8px" aria-label="태그">`,
        (sh, close) => {
            sh.addEventListener('input', e => { const f = e.target.dataset.k; if (f) d[f] = e.target.value; });
            sh.addEventListener('click', e => {
                const b = e.target.closest('[data-s]'); if (!b) return;
                if (b.dataset.s === 'x') return close();
                if (b.dataset.s === 'ok') {
                    if (!String(d.body || '').trim() && !String(d.title || '').trim()) return toast('내용을 적어 주세요');
                    const tags = String(typeof d.tags === 'string' ? d.tags : (d.tags || []).join(' ')).split(/[\s,]+/).map(t => t.replace(/^#/, '').trim()).filter(Boolean);
                    const imgs = [...String(d.body || '').matchAll(/!\[\]\(([^)\s]+)\)/g)].map(m => m[1]);
                    const row = Object.assign({}, x0 || {}, { id: d.id, date: d.date, time: d.time || hmOf(new Date()), body: d.body || '', at: stamp() });
                    if ((d.title || '').trim()) row.title = d.title.trim(); else delete row.title;
                    if (tags.length) row.tags = tags; else delete row.tags;
                    if (imgs.length) row.imgs = imgs; else delete row.imgs;
                    close();
                    Hub.write('mj', x0 ? '일기 고침' : '일기', dd => { const i = dd.diary.findIndex(y => y.id === row.id); if (i > -1) dd.diary[i] = row; else dd.diary.push(row); }).catch(() => {});
                }
            });
        }, { label: '일기' });
}
function openMemo(x0) {
    const mm = Hub.get('memos'), now = stamp();
    const d = x0 ? { id: x0.id, tab: x0.tab, text: stripHtml(x0.html || x0.body || ''), date: x0.date, time: x0.time } : { id: 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), tab: V.mtab && V.mtab !== 'all' ? V.mtab : mm.tabs[0].id, text: '', date: now.slice(0, 10), time: now.slice(11, 16) };
    const rich = x0 && /<(img|a|b|i|u|span|ul|ol|table|mark|font)\b/i.test(x0.html || '');
    openSheet(sheetTop(x0 ? '메모' : '새 메모', rich ? false : undefined) +
        `<div class="sp-chips" style="padding-top:0">${mm.tabs.map(t => `<button type="button" class="chip${t.id === d.tab ? ' on' : ''}" data-s="tab" data-v="${esc(t.id)}">${esc(t.name)}</button>`).join('')}</div>` +
        (rich ? `<div class="read" style="margin-top:8px">${x0.html}</div><p class="ro">꾸민 메모라 여기서는 보기만 해요. 다이어리 → 메모에서 고쳐 주세요.</p>`
            : `<textarea class="field" data-k="text" rows="10" style="margin-top:6px" ${x0 ? '' : 'autofocus'} aria-label="메모">${esc(d.text)}</textarea>`) +
        (x0 ? '<div class="sh-foot"><button class="btn danger" data-s="del">지우기</button></div>' : ''),
        (sh, close) => {
            sh.addEventListener('input', e => { if (e.target.dataset.k) d[e.target.dataset.k] = e.target.value; });
            sh.addEventListener('click', async e => {
                const b = e.target.closest('[data-s]'); if (!b) return;
                const s = b.dataset.s;
                if (s === 'x') return close();
                if (s === 'tab') { d.tab = b.dataset.v; sh.querySelectorAll('[data-s=tab]').forEach(c => c.classList.toggle('on', c.dataset.v === d.tab)); return; }
                if (s === 'del') {
                    if (!(await confirmSheet('이 메모를 지울까요?', '지우기', true))) return;
                    Hub.write('memos', '메모 지우기', dd => { dd.items = dd.items.filter(y => y.id !== d.id); }).catch(() => {});
                    return;
                }
                if (s === 'ok') {
                    if (rich) return close();
                    if (!d.text.trim()) return toast('내용을 적어 주세요');
                    const html = esc(d.text).replace(/\n/g, '<br>');
                    const row = Object.assign({}, x0 || {}, { id: d.id, tab: d.tab, html, date: d.date, time: d.time || '', at: stamp() });
                    close();
                    Hub.write('memos', x0 ? '메모 고침' : '메모', dd => { const i = dd.items.findIndex(y => y.id === row.id); if (i > -1) dd.items[i] = row; else dd.items.unshift(row); }).catch(() => {});
                }
            });
        }, { label: '메모' });
}
function openLetter(k) {
    const draw = sh => {
        const lt = Hub.get('sion').letters[k] || {};
        sh.innerHTML = sheetTop(dayLabel(k), false) + `<div class="letter">${esc(lt.body || '')}</div>` +
            (lt.replies || []).map(r => `<div class="reply${r.from === 'me' ? ' me' : ''}"><small>${r.from === 'me' ? '나' : esc(sionName())} · ${esc(ampm(r.at))}</small>${esc(noOoc(r.text))}</div>`).join('') +
            (AI.wait.reply && AI.waitReplyDay === k ? '<div class="reply"><span class="typing"><i></i><i></i><i></i></span></div>' : '') +
            `<form class="composer" data-f="lreply" style="margin-top:14px;background:var(--fill)"><textarea rows="1" name="t" placeholder="답장 쓰기" aria-label="답장"></textarea><button class="send" type="submit" aria-label="답장 보내기">${I.send}</button></form>`;
    };
    openSheet('', (sh, close) => {
        draw(sh);
        const re = keys => { if (keys.includes('sion') && !sh.contains(document.activeElement)) draw(sh); };
        sheetOn(re);
        sh.addEventListener('click', e => { if (e.target.closest('[data-s=x]')) close(); });
        sh.addEventListener('submit', e => {
            e.preventDefault();
            const ta = sh.querySelector('textarea'), text = ta.value.trim().slice(0, 1000); if (!text) return;
            if (!Hub.canWrite()) return needToken();
            const r = { id: uid('r'), from: 'me', text, at: stamp() };
            ta.value = '';
            AI.waitReplyDay = k;
            Hub.write('sion', '편지 답장', d => { const lt = d.letters[k]; if (lt) { lt.replies = lt.replies || []; if (!lt.replies.some(x => x.id === r.id)) lt.replies.push(r); } })
                .then(() => runSion('reply', k), () => { ta.value = text; });
            draw(sh);
        });
    }, { label: '편지' });
}

/* ---------------- 상태 기록 판 ---------------- */
function openCond() {
    const mj = Hub.get('mj'), now = new Date();
    const d = { type: 'meal', slot: (h => h < 10 ? 'breakfast' : h < 15 ? 'lunch' : h < 21 ? 'dinner' : 'night')(now.getHours()), memo: '', tags: [], level: 3, name: '', date: todayKey(), time: hmOf(now) };
    const tags = (mj.symptom_tags && mj.symptom_tags.length ? mj.symptom_tags : ['배아픔', '두통']);
    const meds = (mj.settings.med_list || []).map(m => m.label || m.key);
    const draw = sh => {
        sh.innerHTML = sheetTop('기록') +
            `<div class="seg" style="margin-bottom:12px">${[['meal', '식사'], ['medicine', '약'], ['symptom', '증상']].map(([k2, n]) => `<button type="button" class="${d.type === k2 ? 'on' : ''}" data-s="type" data-v="${k2}">${n}</button>`).join('')}</div>` +
            (d.type === 'meal' ? `<div class="sp-chips">${MEAL_SLOTS.map(([k2, n]) => `<button type="button" class="chip${d.slot === k2 ? ' on' : ''}" data-s="slot" data-v="${k2}">${n}</button>`).join('')}</div>` : '') +
            (d.type === 'medicine' ? `<div class="sp-chips">${meds.map(n => `<button type="button" class="chip${d.tags.includes(n) ? ' on' : ''}" data-s="med" data-v="${esc(n)}">${esc(n)}</button>`).join('')}</div><input class="field" data-k="name" placeholder="그 밖의 약" value="${esc(d.name)}" style="margin-top:6px">` : '') +
            (d.type === 'symptom' ? `<div class="sp-chips">${tags.map(n => `<button type="button" class="chip${d.tags.includes(n) ? ' on' : ''}" data-s="tag" data-v="${esc(n)}">${esc(n)}</button>`).join('')}</div>
                <div class="kv"><span>아픈 정도</span><span class="hearts">${[1, 2, 3, 4, 5].map(i => `<button type="button" class="${i <= d.level ? 'on' : ''}" data-s="lv" data-v="${i}" aria-label="${i}">${I.heart}</button>`).join('')}</span></div>` : '') +
            `<div class="kv"><span>시각</span><input type="time" data-k="time" value="${esc(d.time)}"></div>
            <textarea class="field" data-k="memo" rows="2" placeholder="${d.type === 'meal' ? '무엇을 먹었나요' : '메모'}" style="margin-top:6px">${esc(d.memo)}</textarea>`;
    };
    openSheet('', (sh, close) => {
        draw(sh);
        sh.addEventListener('input', e => { const f = e.target.dataset.k; if (f) d[f] = e.target.value; });
        sh.addEventListener('click', e => {
            const b = e.target.closest('[data-s]'); if (!b) return;
            const s = b.dataset.s, v = b.dataset.v;
            if (s === 'x') return close();
            if (s === 'type') { d.type = v; d.tags = []; return draw(sh); }
            if (s === 'slot') { d.slot = v; return draw(sh); }
            if (s === 'med' || s === 'tag') { d.tags = d.tags.includes(v) ? d.tags.filter(x => x !== v) : d.tags.concat(v); return draw(sh); }
            if (s === 'lv') { d.level = +v; return draw(sh); }
            if (s === 'ok') {
                const row = { id: 'cd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), type: d.type, date: d.date, time: d.time || hmOf(new Date()), at: stamp() };
                if (d.type === 'meal') { row.slot = d.slot; if (!d.memo.trim()) return toast('무엇을 먹었는지 적어 주세요'); }
                if (d.type === 'medicine') { if (d.tags.length) row.meds = d.tags; if (d.name.trim()) row.other = d.name.trim(); row.name = d.tags.concat(d.name.trim() ? [d.name.trim()] : []).join(', '); if (!row.name) return toast('약을 골라 주세요'); }
                if (d.type === 'symptom') { if (!d.tags.length) return toast('증상을 골라 주세요'); row.tags = d.tags; row.level = d.level; }
                if (d.memo.trim()) row.memo = d.memo.trim();
                close();
                Hub.write('mj', '기록 (' + d.type + ')', dd => { dd.condition.push(row); }).catch(() => {});
            }
        });
    }, { label: '기록' });
}

/* ==========================================================================
   찾기 (여러 곳에서 한 번에)
   ========================================================================== */
const LAYERS = [['all', '전체'], ['ev', '일정'], ['msg', '메시지'], ['talk', '대화'], ['diary', '일기'], ['memo', '메모'], ['todo', '할 일']];
function searchAll(q, layer) {
    q = q.trim().toLowerCase(); if (!q) return [];
    const has = s => String(s || '').toLowerCase().includes(q), out = [];
    const want = l => layer === 'all' || layer === l;
    if (want('ev')) Hub.get('cal').events.filter(e => has(e.title) || has(e.loc) || has(e.note)).slice(-40).reverse().forEach(e => out.push({ l: 'ev', k: '일정', t: e.title, s: dayLabel(e.date) + ' · ' + (e.cal || ''), run: () => { go('calendar'); V.sel = e.date; const d = parseKey(e.date); V.y = d.getFullYear(); V.m = d.getMonth(); render(); openEvent(e); } }));
    if (want('msg')) Hub.get('sion').chat.filter(r => has(noOoc(r.text))).slice(-40).reverse().forEach(r => out.push({ l: 'msg', k: '메시지', t: noOoc(r.text), s: (r.from === 'me' ? '나 · ' : sionName() + ' · ') + dayLabel((r.at || '').slice(0, 10)), run: () => openEmbed('message') }));
    if (want('talk')) ((Hub.get('sion').status || {}).talk || []).filter(r => has(noOoc(r.text))).slice(-30).reverse().forEach(r => out.push({ l: 'talk', k: '대화', t: noOoc(r.text), s: dayLabel((r.at || '').slice(0, 10)), run: () => openEmbed('talk') }));
    if (want('diary')) Hub.get('mj').diary.filter(x => has(x.title) || has(x.body) || (x.tags || []).some(has)).slice(-30).reverse().forEach(x => out.push({ l: 'diary', k: '일기', t: x.title || String(x.body || '').split('\n')[0], s: dayLabel(x.date) + ' · ' + String(x.body || '').slice(0, 60), run: () => openDiaryRead(x) }));
    if (want('memo')) Hub.get('memos').items.filter(x => has(stripHtml(x.html)) || has(x.title)).slice(0, 30).forEach(x => out.push({ l: 'memo', k: '메모', t: x.title || stripHtml(x.html).split('\n')[0], s: (x.date || ''), run: () => openMemo(x) }));
    if (want('todo')) Hub.get('todos').filter(x => has(x.content)).slice(-30).reverse().forEach(x => out.push({ l: 'todo', k: '할 일', t: x.content, s: (TODO_CAT[x.category] || '') + (x.target_date ? ' · ' + x.target_date : '') + (x.is_completed ? ' · 완료' : ''), run: () => openTodo(x) }));
    return out.slice(0, 60);
}
function drawSearch() {
    const q = $('sp-q').value, layer = V.slayer || 'all', res = searchAll(q, layer);
    $('sp-search-layers').innerHTML = LAYERS.map(([k2, n]) => `<button type="button" class="chip${layer === k2 ? ' on' : ''}" data-a="slayer" data-v="${k2}" aria-pressed="${layer === k2}">${n}</button>`).join('');
    const mark = s => { const t = esc(s); if (!q.trim()) return t; return t.replace(new RegExp(esc(q.trim()).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), m => `<mark>${m}</mark>`); };
    V.sres = res;
    $('sp-search-res').innerHTML = !q.trim() ? '' : res.length ? res.map((r, i) => `<button class="res" role="option" data-a="sres" data-v="${i}"><span class="k">${esc(r.k)}</span><span class="t"><b>${mark(r.t)}</b><small>${mark(r.s)}</small></span></button>`).join('') : '<div class="none">찾는 게 없어요</div>';
}
function toggleSearch(on) {
    const box = $('sp-search'), btn = $('sp-search-btn');
    on = on == null ? box.hidden : on;
    box.hidden = !on; btn.setAttribute('aria-expanded', on);
    if (on) { toggleMenu(false); drawSearch(); setTimeout(() => $('sp-q').focus(), 30); }
}
function toggleMenu(on) {
    const m = $('sp-menu'), btn = $('sp-menu-btn');
    if (!m || !btn) return;   // 메뉴는 사이트 사이드바 · simple 탭으로 옮김
    on = on == null ? m.hidden || m.classList.contains('closed') : on;
    btn.setAttribute('aria-expanded', on);
    if (on) {
        toggleSearch(false);
        m.innerHTML = menuHtml(); m.hidden = false; m.classList.add('closed');
        requestAnimationFrame(() => requestAnimationFrame(() => m.classList.remove('closed')));
    } else if (!m.hidden) {
        m.classList.add('closed');
        clearTimeout(toggleMenu.t); toggleMenu.t = setTimeout(() => { if (m.classList.contains('closed')) m.hidden = true; }, 260);
    }
}

/* ==========================================================================
   꾹 누르기 → 고치기 · 지우기 등 (유리판이 누른 자리에서 자라남 · PC는 오른쪽 클릭)
   ========================================================================== */
function lpItems(kind, id) {
    const out = [];
    if (kind === 'todo') {
        const x = findTodo(Hub.get('todos'), id); if (!x) return null;
        out.title = x.content;
        out.push(['고치기', () => openTodo(x)], [x.is_completed ? '안 한 걸로' : '했어요', () => toggleTodo(id)],
            ['내일로', () => Hub.write('todos', '할 일 내일로', L => { const y = findTodo(L, id); if (y) y.target_date = addDays(todayKey(), 1); }).catch(() => {})],
            ['-'], ['지우기', async () => { if (await confirmSheet('"' + x.content + '" 을(를) 지울까요?', '지우기', true)) Hub.write('todos', '할 일 지우기', L => { const i = L.findIndex(y => String(y.id) === String(id)); if (i > -1) L.splice(i, 1); }).catch(() => {}); }, 'danger']);
    } else if (kind === 'diary') {
        const x = Hub.get('mj').diary.find(y => y.id === id); if (!x) return null;
        out.title = x.title || dayLabel(x.date);
        out.push(['보기', () => openDiaryRead(x)], ['고치기', () => openDiaryEdit(x)], ['-'],
            ['지우기', async () => { if (await confirmSheet('이 일기를 지울까요?' + ((x.imgs || []).length ? '\n(사진 파일은 남아요)' : ''), '지우기', true)) Hub.write('mj', '일기 지우기', d => { d.diary = d.diary.filter(y => y.id !== id); }).catch(() => {}); }, 'danger']);
    } else if (kind === 'memo') {
        const x = Hub.get('memos').items.find(y => y.id === id); if (!x) return null;
        out.title = stripHtml(x.html).split('\n')[0];
        out.push(['고치기', () => openMemo(x)], ['복사', () => copyText(stripHtml(x.html))], ['-'],
            ['지우기', async () => { if (await confirmSheet('이 메모를 지울까요?', '지우기', true)) Hub.write('memos', '메모 지우기', d => { d.items = d.items.filter(y => y.id !== id); }).catch(() => {}); }, 'danger']);
    } else if (kind === 'cond') {
        const x = Hub.get('mj').condition.find(y => y.id === id); if (!x) return null;
        out.title = x.time + ' 기록';
        out.push(['시각 고치기', () => { const t = prompt('시각 (HH:MM)', x.time || ''); if (t && /^\d\d:\d\d$/.test(t)) Hub.write('mj', '기록 시각', d => { const y = d.condition.find(z => z.id === id); if (y) { y.time = t; y.at = stamp(); } }).catch(() => {}); }],
            ['메모 고치기', () => { const t = prompt('메모', x.memo || ''); if (t != null) Hub.write('mj', '기록 메모', d => { const y = d.condition.find(z => z.id === id); if (y) { if (t.trim()) y.memo = t.trim(); else delete y.memo; y.at = stamp(); } }).catch(() => {}); }],
            ['-'], ['지우기', async () => { if (await confirmSheet('이 기록을 지울까요?', '지우기', true)) Hub.write('mj', '기록 지우기', d => { d.condition = d.condition.filter(y => y.id !== id); }).catch(() => {}); }, 'danger']);
    } else if (kind === 'ev') {
        const e = Hub.get('cal').events.find(y => y.id === id); if (!e) return null;
        out.title = e.title;
        if (!e.local) out.push(['보기', () => openEvent(e)]);
        else out.push(['고치기', () => openEvent(e)], ['-'], ['지우기', async () => { if (await confirmSheet('"' + e.title + '"' + (e.repeat ? ' (반복 전부)' : '') + '을 지울까요?', '지우기', true)) saveLocal('일정 지우기', L => { const i = L.findIndex(x => x.id === e.lid); if (i > -1) L.splice(i, 1); }).catch(() => {}); }, 'danger']);
    } else if (kind === 'shop') {
        const x = Hub.get('mh').shopping.find(y => y.id === id); if (!x) return null;
        out.title = x.name;
        out.push(['이름 고치기', () => { const t = prompt('이름', x.name); if (t && t.trim()) Hub.write('mh', '장바구니 고침', d => { const y = d.shopping.find(z => z.id === id); if (y) { y.name = t.trim(); y.at = stamp(); } }).catch(() => {}); }],
            ['-'], ['지우기', () => Hub.write('mh', '장바구니 지우기', d => { d.shopping = d.shopping.filter(y => y.id !== id); }).catch(() => {}), 'danger']);
    } else if (kind === 'mh') {
        const o = Hub.get('mh').objects[id]; if (!o) return null;
        const r = (Hub.get('mh').log[id] || {})[todayKey()] || {};
        out.title = o.act || o.name;
        out.push(['오늘 메모', () => { const t = prompt('오늘 메모', r.memo || ''); if (t != null) Hub.write('mh', (o.act || o.name) + ' 메모', d => { const day = ((d.log[id] = d.log[id] || {})[todayKey()] = d.log[id][todayKey()] || {}); if (t.trim()) day.memo = t.trim(); else delete day.memo; day.at = stamp(); }).catch(() => {}); }],
            ['오늘 기록 지우기', () => Hub.write('mh', (o.act || o.name) + ' 지우기', d => { if (d.log[id]) delete d.log[id][todayKey()]; }).catch(() => {}), 'danger']);
    }
    return out.length ? out : null;
}
function copyText(t) { try { navigator.clipboard.writeText(t).then(() => toast('복사했어요')); } catch (e) {} }
function openLp(el, x, y) {
    const [kind, ...rest] = (el.dataset.lp || '').split(':'), items = lpItems(kind, rest.join(':'));
    if (!items) return;
    closeLp(true);
    if (navigator.vibrate) try { navigator.vibrate(8); } catch (e) {}
    const bg = document.createElement('div'); bg.className = 'lp-bg';
    const m = document.createElement('div'); m.className = 'lp-menu'; m.setAttribute('role', 'menu');
    m.innerHTML = (items.title ? `<div class="ttl">${esc(items.title)}</div>` : '') + items.map(([label, , cls], i) => label === '-' ? '<hr>' : `<button role="menuitem" class="${cls || ''}" data-i="${i}">${esc(label)}</button>`).join('');
    root.append(bg, m);
    // 누른 자리 옆에 (화면 밖으로 안 나가게) · 자라나는 기준점 = 누른 자리
    const w = m.offsetWidth, h = m.offsetHeight, vw = innerWidth, vh = innerHeight;
    const left = Math.max(10, Math.min(x - 24, vw - w - 10)), top = y + h + 16 < vh ? y + 10 : Math.max(10, y - h - 10);
    m.style.left = left + 'px'; m.style.top = top + 'px';
    m.style.setProperty('--ox', (x - left) + 'px'); m.style.setProperty('--oy', (y - top) + 'px');
    const close = () => closeLp();
    bg.addEventListener('pointerdown', close);
    m.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b) return; const fn = items[+b.dataset.i][1]; closeLp(); setTimeout(fn, 60); });
    lpOpen = { bg, m };
    const first = m.querySelector('button'); if (first) first.focus({ preventScroll: true });
}
let lpOpen = null;
function closeLp(now) {
    if (!lpOpen) return;
    const { bg, m } = lpOpen; lpOpen = null; bg.remove();
    if (now) return m.remove();
    m.classList.add('out'); setTimeout(() => m.remove(), 170);
}
function bindLongPress() {
    let t = null, el = null, sx = 0, sy = 0, fired = false;
    const cancel = () => { clearTimeout(t); t = null; if (el) el.classList.remove('pressing'); el = null; };
    root.addEventListener('pointerdown', e => {
        const target = e.target.closest('[data-lp]'); if (!target || e.button > 0) return;
        cancel(); el = target; sx = e.clientX; sy = e.clientY; fired = false;
        el.classList.add('pressing');
        t = setTimeout(() => { fired = true; const at = el; cancel(); openLp(at, sx, sy); }, 450);
    });
    root.addEventListener('pointermove', e => { if (t && Math.hypot(e.clientX - sx, e.clientY - sy) > 8) cancel(); }, { passive: true });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => root.addEventListener(ev, () => { if (t) cancel(); }));
    root.addEventListener('scroll', cancel, { passive: true });
    // 꾹 누른 뒤 손을 떼면서 생기는 '눌림'은 무시
    root.addEventListener('click', e => { if (fired) { fired = false; e.stopPropagation(); e.preventDefault(); } }, true);
    root.addEventListener('contextmenu', e => { const target = e.target.closest('[data-lp]'); if (!target) return; e.preventDefault(); cancel(); openLp(target, e.clientX, e.clientY); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && lpOpen) closeLp(); });
}

/* ==========================================================================
   누르기
   ========================================================================== */
function go(view) {
    if (view === 'message' || view === 'talk') return openEmbed(view);
    if (!VIEWS.some(v => v.id === view)) view = 'today';
    if (V.view !== view) { V.limit = 40; V.acts = null; V.memo = null; }
    V.view = view;
    try { sessionStorage.setItem('simple-view', view); } catch (e) {}
    toggleMenu(false); toggleSearch(false);
    root.scrollTop = 0;
    render();
}
async function onClick(e) {
    const b = e.target.closest('[data-a]'); if (!b || !root.contains(b)) return;
    const a = b.dataset.a, v = b.dataset.v;
    if (b.tagName === 'A') e.preventDefault();
    switch (a) {
        case 'go': return go(v);
        case 'orig': toggleMenu(false); return window.loadPageByHash ? window.loadPageByHash(v) : (location.hash = v);
        case 'token': {
            toggleMenu(false);
            const k = document.getElementById('btn-key');
            if (k) k.click(); else toast('토큰은 토끼굴 화면 자물쇠에서 넣어요');
            setTimeout(() => { if (window.ghdb.live) window.ghdb.live.check(); render(); }, 500);
            return;
        }
        case 'hp': {
            const n = +v, k = todayKey(), now = new Date();
            return Hub.write('mj', 'HP', d => { d.hp.push({ id: 'hp' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), date: k, time: hmOf(now), v: n, at: stamp() }); }).catch(() => {});
        }
        case 'mood': {
            const now = new Date();
            return Hub.write('mj', '기분', d => { d.condition.push({ id: 'cd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), type: 'mood', date: todayKey(), time: hmOf(now), mood: v, at: stamp() }); }).catch(() => {});
        }
        case 'quest': return toggleQuest(v);
        case 'todo-chk': return toggleTodo(v);
        case 'todo-edit': { const x = findTodo(Hub.get('todos'), v); return x && openTodo(x); }
        case 'tdate': V.tdate = v; V.tPick = null; return render();
        case 't-pick': { const inp = main.querySelector('[data-k=tDraft]'); if (inp) V.tDraft = inp.value; V.tPick = V.tPick === v ? null : v; return render(); }
        case 't-set': {
            const inp = main.querySelector('[data-k=tDraft]'); if (inp) V.tDraft = inp.value;   // 쓰던 할 일 이름은 그대로
            const [kk, val] = v.split(':'); if (kk === 'cat') V.tCat = val; else V.tQuad = Number(val);
            V.tPick = null; render();
            const n = main.querySelector('[data-k=tDraft]'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); }
            return;
        }
        case 't-carry': {
            const k = V.tdate, tk = todayKey(), move = todosFor(k).filter(x => !x.is_completed && x.target_date === k).map(x => String(x.id));
            if (!move.length || !(await confirmSheet('못 한 일 ' + move.length + '개를 오늘로 옮길까요?', '옮기기'))) return;
            V.tdate = tk;
            return Hub.write('todos', '할 일 오늘로', L => { L.forEach(x => { if (move.includes(String(x.id))) x.target_date = tk; }); }).catch(() => {});
        }
        case 'day': V.sel = V.sel === v ? null : v; return render();
        case 'mon': { const n = new Date(V.y, V.m + Number(v), 1); V.y = n.getFullYear(); V.m = n.getMonth(); V.sel = null; return render(); }
        case 'cals': return openCals();
        case 'ev': { const ev = Hub.get('cal').events.find(x => x.id === v); return ev && openEvent(ev); }
        case 'ev-new': V.sel = v; return openEvent(null);
        case 'dtab': V.dtab = v; V.limit = 40; return render();
        case 'mtab': V.mtab = v; return render();
        case 'dy-open': { const x = Hub.get('mj').diary.find(y => y.id === v); return x && openDiaryRead(x); }
        case 'memo-open': { const x = Hub.get('memos').items.find(y => y.id === v); return x && openMemo(x); }
        case 'letter': return openLetter(v);
        case 'older': V.limit += 200; return render();
        case 'ask-sion': return Hub.write('sion', 'Status: 시온 상태', d => { d.status.ctx = Object.assign({}, d.status.ctx || {}, situationCtx()); }).then(() => runSion('status'), () => {});
        case 'mode': return Hub.write('mj', 'Status: 지금 ' + v, d => { const s = d.settings.status = d.settings.status || {}; if (v === 'home') delete s.mode; else s.mode = v; }).catch(() => {});
        case 'act': { const st = Hub.get('sion').status || {}, me = st.me || {}, fresh = me.at && Date.now() - atMs(me.at) < 6 * 3600000; const set = new Set(V.acts || (fresh ? (me.acts || []).filter(x => x !== 'etc.') : [])); set.has(v) ? set.delete(v) : set.add(v); V.acts = [...set]; const mi = $('sp-me-memo'); if (mi) V.memo = mi.value; return render(); }
        case 'act-save': {
            const st = Hub.get('sion').status || {}, me = st.me || {}, fresh = me.at && Date.now() - atMs(me.at) < 6 * 3600000;
            const acts = V.acts || (fresh ? (me.acts || []).filter(x => x !== 'etc.') : []), memo = ($('sp-me-memo') || {}).value || '';
            const t0 = Date.now(), rid = 'a' + t0.toString(36);
            const text = (acts.join(' · ') || '쉬는 중') + (memo.trim() ? ' — ' + memo.trim() : '');
            V.acts = null; V.memo = null;
            return Hub.write('sion', 'Status: 민정 하는 일', d => {
                const prev = d.status.me ? clone(d.status.me) : null;
                d.status.me = Object.assign({ acts, etc: '', at: new Date().toISOString(), row: rid }, memo.trim() ? { memo: memo.trim() } : {});
                d.status.talk = (d.status.talk || []).concat([{ id: rid, from: 'me', kind: 'act', text, at: new Date(t0).toISOString(), prevMe: prev }]).slice(-3000);
                d.status.ctx = Object.assign({}, d.status.ctx || {}, situationCtx('민정 하는 일'));
            }).then(() => { toast('저장했어요'); runSion('status'); }, () => {});
        }
        case 'cond-new': return openCond();
        case 'zone': V.zone = v; return render();
        case 'mh': {
            const n = +b.dataset.n, k = todayKey(), o = Hub.get('mh').objects[v] || {};
            return Hub.write('mh', (o.act || o.name || v) + (n > 0 ? ' +1' : ' -1'), d => {
                const day = ((d.log[v] = d.log[v] || {})[k] = d.log[v][k] || {});
                const c = Math.max(0, (day.count || (day.done ? 1 : 0)) + n);
                if (c) { day.count = c; day.done = true; } else { delete day.count; delete day.done; }
                day.at = stamp();
                if (!Object.keys(day).filter(x => x !== 'at').length) delete d.log[v][k];
                // 지금 설정도 같이 (마이홈이 저장할 때와 같게)
                if (!d.objects[v] && o.name) d.objects[v] = o;
            }).catch(() => {});
        }
        case 'shop': return Hub.write('mh', '장바구니', d => { const s = d.shopping.find(x => x.id === v); if (!s) return; s.done = !s.done; s.at = stamp(); if (s.done) s.done_at = stamp(); else delete s.done_at; }).catch(() => {});
        case 'shop-del': return Hub.write('mh', '장바구니 지우기', d => { d.shopping = d.shopping.filter(x => x.id !== v); }).catch(() => {});
        case 'slayer': V.slayer = v; return drawSearch();
        case 'sres': { const r = (V.sres || [])[+v]; toggleSearch(false); return r && r.run(); }
    }
}
function onSubmit(e) {
    const f = e.target.closest('form[data-f]'); if (!f) return;
    e.preventDefault();
    const kind = f.dataset.f;
    if (kind === 'todo') {
        const inp = f.querySelector('input'), v = inp.value.trim(); if (!v) return inp.focus();
        const now = Date.now();
        const row = { id: now, created_at: new Date().toISOString(), content: v, category: V.tCat || 'gray', matrix_quadrant: V.tQuad || 0, is_completed: false,
            target_date: V.tdate || todayKey(), parent_id: null, subtasks: [], repeat_type: null, repeat_days: null, sort_order: now, completed_date: null };
        V.tDraft = ''; inp.value = '';
        Hub.write('todos', '할 일 추가', L => { L.push(row); }).catch(() => {});
        setTimeout(() => { const n = main.querySelector('form[data-f=todo] input'); n && n.focus(); }, 30);
        return;
    }
    if (kind === 'shop') {
        const inp = f.querySelector('input'), name = inp.value.trim(); if (!name) return;
        inp.value = '';
        Hub.write('mh', '장바구니 추가', d => { d.shopping.push({ id: 'sm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name, tag: '장보기', done: false, at: stamp() }); }).catch(() => {});
        setTimeout(() => { const n = main.querySelector('form[data-f=shop] input'); n && n.focus(); }, 40);
        return;
    }
}
function onFab() {
    const k = FAB[V.view];
    if (k === 'todo') return openTodo(null);
    if (k === 'ev') return openEvent(null);
    if (k === 'cond') return openCond();
    if (k === 'diary') return V.dtab === 'memo' ? openMemo(null) : V.dtab === 'letter' ? openDiaryEdit(null) : openDiaryEdit(null);
}

/* ==========================================================================
   시작
   ========================================================================== */
export function init() {
    root = $('sp'); main = $('sp-main');
    if (!root) return;
    if (window.__simpleHub) window.__simpleHub.stop();   // 다시 들어오면 예전 것은 멈춤
    Hub.alive = true; Hub.fns = new Set();
    window.__simpleHub = Hub;
    const t = new Date();
    let view = 'today'; try { view = sessionStorage.getItem('simple-view') || 'today'; } catch (e) {}
    if (view === 'message' || view === 'talk') view = 'today';
    V = { view, y: t.getFullYear(), m: t.getMonth(), sel: null, limit: 40, dtab: 'diary', mtab: 'all', zone: 'all', slayer: 'all', tdate: todayKey(), tCat: 'gray', tQuad: 0, tDraft: '', tPick: null };

    $('sp-search-btn').innerHTML = I.search;
    $('sp-search-ic').innerHTML = I.search;
    $('sp-fab').innerHTML = I.plus;

    bindLongPress();
    root.addEventListener('click', onClick);
    root.addEventListener('submit', onSubmit);
    $('sp-fab').addEventListener('click', onFab);
    $('sp-search-btn').addEventListener('click', e => { e.stopPropagation(); toggleSearch(); });
    $('sp-today').addEventListener('click', () => {
        const n = new Date(); V.y = n.getFullYear(); V.m = n.getMonth(); V.sel = todayKey(); V.tdate = todayKey();
        if (V.view !== 'calendar' && V.view !== 'todo') go('calendar'); else render();
    });
    $('sp-q').addEventListener('input', drawSearch);
    main.addEventListener('input', e => { if (e.target.dataset && e.target.dataset.k === 'tDraft') V.tDraft = e.target.value; });
    $('sp-q').addEventListener('keydown', e => {
        if (e.key === 'Escape') toggleSearch(false);
        if (e.key === 'Enter' && V.sres && V.sres[0]) { const r = V.sres[0]; toggleSearch(false); r.run(); }
    });
    // 바깥을 누르면 메뉴 · 찾기 닫기
    root.addEventListener('pointerdown', e => {
        if (!e.target.closest('.sp-menu-wrap')) toggleMenu(false);
        if (!e.target.closest('#sp-search, #sp-search-btn')) { const box = $('sp-search'); if (!box.hidden) toggleSearch(false); }
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && root.isConnected && !sheetClose) { toggleMenu(false); toggleSearch(false); } });
    // 날짜가 바뀌면 다시
    let day = todayKey();
    const tick = setInterval(() => { if (!root.isConnected) { clearInterval(tick); Hub.stop(); return; } if (todayKey() !== day) { day = todayKey(); render(); } }, 30000);

    Hub.on(keys => { settleWaits(keys); if (!sheetClose || keys.length) rerender(); });
    render();
    (window.vault ? window.vault.ready : Promise.resolve()).then(() => {
        Hub.start();
    });
}
