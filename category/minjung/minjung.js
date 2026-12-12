import { pad, keyOf, hmOf, todayKey, addDays, esc, uid, clone, DOW, KDOW, stamp, noOoc, withSessBar } from '../common.js?v=1';
/* ==========================================================================
   김민정 — 나를 게임 캐릭터처럼 키우기
   - 화면: 방 배경(옆으로 밀어서 바꾸기) + 캐릭터 + 미연시 대사창 + 하트(HP)
   - 메뉴: Profile / Condition / Daily / Diary / Menu
     모바일은 아래 메뉴 → 화면 가득 창, PC는 바탕화면 아이콘 → 윈도우 창(여러 개, 끌어서 이동)
   - 기록: 이 저장소의 minjung/minjung.json (형식은 minjung/README.md)
   - 사진: minjung/images/<outfit|icons>/...
   ========================================================================== */

/* ---------------- 설정 ---------------- */
const DATA = 'minjung/minjung.json';
const TT_URL = {}, TT_P = {};   // Status 대화 테마 그림: 경로 → 풀어 둔 주소 (iframe 을 다시 열어도 바로)
const IMG_DIR = 'minjung/images/';
/* 하시온(Sion) 메시지·편지: GitHub Actions(.github/workflows/letter.yml)가 Gemini로 쓰고 minjung/letters.json 에 저장 */
const SION_DATA = 'minjung/letters.json';
const SION_CFG = 'minjung/sion.json';
const SION_WF = '/actions/workflows/letter.yml';
const SION_SEEN = 'mj_sion_seen';
const SION_MAX = 1000;
const LISTS = ['hp', 'lines', 'library', 'condition', 'beauty', 'outfit', 'diary'];
const PREFIX = { hp: 'hp', lines: 'ln', library: 'lb', condition: 'cd', beauty: 'bt', outfit: 'of', diary: 'dy' };   // 기록 id 앞글자

const DEFAULT_PROFILE = [
    ['이름', '김민정'], ['생년월일', '2002년생'], ['성별', '여성'], ['외형', ''], ['성격', ''],
    ['좋아하는 것', ''], ['좋아하는 음식', ''], ['싫어하는 것', ''], ['etc.', '']
];
const DEFAULT_SYMPTOMS = ['배아픔', '두통'];
/* 퀘스트(루틴): daily = 매일 / repeat = N일마다(마지막으로 한 날부터) 또는 요일마다 */
const QSLOTS = [['morning', 'Morning'], ['lunch', 'Lunch'], ['evening', 'Evening'], ['etc', 'etc.']];
const DOW_KO = ['일', '월', '화', '수', '목', '금', '토'];
const DEFAULT_QUESTS = [
    { id: 'q1', kind: 'daily', slot: 'morning', title: '이부자리 정리' },
    { id: 'q2', kind: 'daily', slot: 'morning', title: '물 한 잔' },
    { id: 'q3', kind: 'daily', slot: 'lunch', title: '점심 챙겨 먹기' },
    { id: 'q4', kind: 'daily', slot: 'evening', title: '스킨케어' },
    { id: 'q5', kind: 'repeat', mode: 'every', every: 3, title: '빨래' },
    { id: 'q6', kind: 'repeat', mode: 'week', days: [1, 4], title: '분리수거' }
];
const DEFAULT_BGS = [
    { id: 'living', mobile: 'minjung/assets/living-mobile.webp', pc: 'minjung/assets/living-pc.webp' },
    { id: 'bedroom', mobile: 'minjung/assets/bedroom.webp', pc: 'minjung/assets/bedroom.webp' }
];
const DEFAULT_CHAR = 'minjung/assets/character.webp';
const DEFAULT_LAYOUT = { mobile: { x: 50, h: 72 }, pc: { x: 50, h: 90 } };   // 캐릭터 가운데 위치(%) · 높이(%)
// Status 스티커(누르면 Status): 기본은 오른쪽 아래, 대사창 바로 위. x, y = 가운데(%) · w = 너비(화면 너비의 %)
const DEFAULT_HOME_IMG = 'minjung/assets/home.webp';
const DEFAULT_HOME = { mobile: { x: 85, y: 72, w: 17 }, pc: { x: 92, y: 85, w: 6.5 } };
const DEFAULT_STEPS = { morning: ['세안', '토너', '로션', '선크림'], night: ['클렌징', '토너', '세럼', '크림'], etc: ['팩', '각질 케어'], shower: ['샴푸', '트리트먼트', '바디워시', '바디로션'] };

const MEAL_SLOTS = [['breakfast', 'Breakfast'], ['lunch', 'Lunch'], ['dinner', 'Dinner'], ['snack', 'Snack'], ['night', 'Late night']];
const MOODS = [['love', '🥰', 'love'], ['good', '😊', 'good'], ['okay', '🙂', 'okay'], ['meh', '😐', 'meh'], ['tired', '😪', 'tired'], ['sad', '😢', 'sad'], ['anxious', '😰', 'anxious'], ['angry', '😠', 'angry']];
const LIB_TYPES = [['book', 'Book'], ['youtube', 'YouTube'], ['movie', 'Movie'], ['drama', 'Drama'], ['anime', 'Anime'],
    ['webtoon', 'Webtoon'], ['game', 'Game'], ['song', 'Song'], ['show', 'Show'], ['etc', 'etc.']];
// 작품 검색 (예전 '흐린 날의 고백'에서 쓰던 키): 영화·드라마·애니 = TMDB, 책 = 카카오
const TMDB_KEY = 'd6224997a8f1d896b0244b268bcefd54';
const KAKAO_KEY = '261889b87c5bf523ddd8846c0c45ec2e';
const LIB_SEARCH = { movie: 'movie', drama: 'tv', anime: 'tv', book: 'book' };
const LIB_STATUS = [['want', 'Want'], ['now', 'Now'], ['done', 'Done']];
const BEAUTY_SLOTS = [['morning', 'Morning'], ['night', 'Night'], ['etc', 'etc.'], ['shower', 'Shower']];
const COND_TYPES = [['meal', 'Meal'], ['medicine', 'Medicine'], ['symptom', 'Symptom'], ['mood', 'Mood']];

/* ---------------- 아이콘 (기본 그림, 창 위 아이콘을 누르면 내 이미지로 바꿀 수 있음) ---------------- */
const SV = b => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${b}</svg>`;
const ICON = {
    profile: SV('<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="11" r="2.2"/><path d="M5.5 16.5c.6-1.6 1.7-2.4 3-2.4s2.4.8 3 2.4M14 10h4.5M14 13h3.5"/>'),
    condition: SV('<path d="M12 20s-7-4.4-7-9.6A3.9 3.9 0 0 1 12 8a3.9 3.9 0 0 1 7 2.4C19 15.6 12 20 12 20z"/><path d="M12 11v4.4M9.8 13.2h4.4"/>'),
    daily: SV('<path d="M12 11.5c-2-3.2-6.5-4.6-7.4-2.6-.8 1.9 2.4 4.2 7.4 2.6zM12 11.5c2-3.2 6.5-4.6 7.4-2.6.8 1.9-2.4 4.2-7.4 2.6z"/><circle cx="12" cy="11.5" r="1.2"/><path d="M11.2 12.6 8.6 19M12.8 12.6l2.6 6.4"/>'),
    diary: SV('<path d="M5 4.5h11a2 2 0 0 1 2 2v13H7a2 2 0 0 1-2-2z"/><path d="M5 17.5a2 2 0 0 1 2-2h11M9 8.5h5"/><path d="M12 12.6s-2-1.2-2-2.4a1 1 0 0 1 2-.3 1 1 0 0 1 2 .3c0 1.2-2 2.4-2 2.4z"/>'),
    food: SV('<path d="M7 4v6a2 2 0 0 0 4 0V4M9 4v16M16 20V4c-1.8 0-3 2.2-3 5.5S14.2 13 16 13"/>'),
    state: SV('<circle cx="12" cy="12" r="8"/><path d="M9 10h.01M15 10h.01M9 14.5c1.6 1.4 4.4 1.4 6 0"/>'),
    room: SV('<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="m3.5 16 5-5 4 4 3-3 5 5"/><circle cx="15.5" cy="9" r="1.5"/>'),
    library: SV('<path d="M5 5.5h4v13H5zM10 5.5h4v13h-4z"/><path d="m15.2 6.4 3.6-1 3 12.6-3.6 1z"/>'),
    menu: SV('<rect x="4.5" y="4.5" width="6" height="6" rx="1.5"/><rect x="13.5" y="4.5" width="6" height="6" rx="1.5"/><rect x="4.5" y="13.5" width="6" height="6" rx="1.5"/><path d="M16.5 14v5M14 16.5h5"/>'),
    quest: SV('<path d="M7 4.5h10a2 2 0 0 1 2 2V17a2.5 2.5 0 0 1-2.5 2.5H7"/><path d="M7 4.5a2 2 0 0 0-2 2v1.5h4V6.5a2 2 0 0 0-2-2zM7 19.5A2.5 2.5 0 0 0 9.5 17V8M12 9.5l1 1 2.2-2.2M12 14h4"/>'),
    hp: SV('<path d="M12 20s-7-4.4-7-9.6A3.9 3.9 0 0 1 12 8a3.9 3.9 0 0 1 7 2.4C19 15.6 12 20 12 20z"/>'),
    lines: SV('<path d="M5 6h14a1.5 1.5 0 0 1 1.5 1.5v7A1.5 1.5 0 0 1 19 16h-8l-4 3v-3H5a1.5 1.5 0 0 1-1.5-1.5v-7A1.5 1.5 0 0 1 5 6z"/><path d="M8 11h.01M12 11h.01M16 11h.01"/>'),
    schedule: SV('<rect x="4" y="5.5" width="16" height="14" rx="2"/><path d="M4 9.5h16M8.5 3.5v4M15.5 3.5v4M8 13h2M12 13h2M8 16h2"/>'),
    inventory: SV('<path d="M4 8.5 12 5l8 3.5v8L12 20l-8-3.5z"/><path d="M4 8.5 12 12l8-3.5M12 12v8"/>'),
    bag: SV('<path d="M6 8.5h12l-1 11H7z"/><path d="M9 10V7.5a3 3 0 0 1 6 0V10"/>'),
    shop: SV('<path d="M4.5 9.5 6 5h12l1.5 4.5"/><path d="M4.5 9.5a2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0M6 12v7.5h12V12"/><path d="M10 19.5v-4h4v4"/>'),
    workout: SV('<path d="M7 8v8M17 8v8M4.5 10v4M19.5 10v4M7 12h10"/>'),
    sion: SV('<path d="M5 6h14a1.5 1.5 0 0 1 1.5 1.5v7A1.5 1.5 0 0 1 19 16h-8l-4 3v-3H5a1.5 1.5 0 0 1-1.5-1.5v-7A1.5 1.5 0 0 1 5 6z"/><path d="M12 13.2s-2.2-1.3-2.2-2.6a1.1 1.1 0 0 1 2.2-.3 1.1 1.1 0 0 1 2.2.3c0 1.3-2.2 2.6-2.2 2.6z"/>'),
    letter: SV('<rect x="3.5" y="6" width="17" height="12" rx="1.5"/><path d="m4 7 8 6 8-6"/><path d="M12 16.6s-1.6-1-1.6-2a.8.8 0 0 1 1.6-.2.8.8 0 0 1 1.6.2c0 1-1.6 2-1.6 2z"/>'),
    bell: SV('<path d="M6.5 16.5h11l-1.3-1.8V10.5a4.2 4.2 0 0 0-8.4 0v4.2z"/><path d="M10.5 19a1.6 1.6 0 0 0 3 0"/>'),
    bang: SV('<circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="2"/><path d="M12 3v3.5M12 17.5V21M3 12h3.5M17.5 12H21"/>'),
    friends: SV('<circle cx="9" cy="9" r="2.6"/><path d="M4.5 18c.7-2.6 2.4-4 4.5-4s3.8 1.4 4.5 4"/><path d="M17 15.5s-2.6-1.6-2.6-3.2a1.3 1.3 0 0 1 2.6-.4 1.3 1.3 0 0 1 2.6.4c0 1.6-2.6 3.2-2.6 3.2z"/>')
};
const PLUS_SVG = '<svg viewBox="0 0 24 24" width="16" height="16"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.6"><path d="M12 5v14M5 12h14"/></g></svg>';
const X_SVG = '<svg viewBox="0 0 24 24" width="14" height="14"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.6"><path d="M18 6 6 18M6 6l12 12"/></g></svg>';

/* 창 설정 — main: 아래 메뉴/바탕화면 아이콘에 나오는 5개 */
const WIN = {
    profile:   { title: 'Profile',   main: true, w: 360 },
    library:   { title: 'Library',   tabs: ['All'], dyn: true, w: 560 },   // 탭은 settings.lib_types로
    food:      { title: 'Meal · Medicine', tabs: ['All', 'Meal', 'Medicine'], types: ['meal', 'medicine'], w: 380 },
    state:     { title: 'Symptom · Mood',  tabs: ['All', 'Symptom', 'Mood'], types: ['symptom', 'mood'], w: 380 },
    daily:     { title: 'Daily',     tabs: ['Beauty', 'Outfit'], main: true, w: 480 },
    diary:     { title: 'Diary',     tabs: ['Diary', 'Daily', 'Letter'], main: true, w: 400 },
    hp:        { title: 'HP Log',    w: 340 },
    quest:     { title: 'Quest',     tabs: ['Daily', 'Weekly'], w: 400 },
    room:      { title: 'Backgrounds', w: 420 },
    lines:     { title: 'Lines',     w: 360 },
    sion:      { title: '내 여보♡',  tabs: ['Message'], w: 390 },
    bang:      { title: 'BANG',      tabs: ['Profile', 'Prompt', 'Lore', 'Talk', 'Insta', 'Status', 'etc.', 'AI', 'Memory', 'Log'], w: 430 }
};
/* 아래 메뉴 / 바탕화면 아이콘 5개 — pick이 있으면 누를 때 작은 고르기 팝업이 먼저 뜸 */
const NAV = [
    { id: 'profile', title: 'Profile' },
    { id: 'condition', title: 'Condition', pick: [['food', 'Meal · Medicine'], ['state', 'Symptom · Mood']] },
    { id: 'daily', title: 'Daily' },
    { id: 'diary', title: 'Diary' },
    { id: 'menu', title: 'Menu', pick: 'soon' }
];
// 아이패드·PC에서 창이 처음 뜨는 자리 (0~1 비율: 왼쪽→오른쪽, 위→아래)
const SPOT = { quest: [0.12, 0.12], room: [0.5, 0.1], profile: [0, 0], library: [0.3, 0.4], food: [1, 0], state: [0.62, 0.3], diary: [0, 1], daily: [1, 1], hp: [1, 0.08], lines: [0.5, 0.85], sion: [0.78, 0.18], bang: [0.3, 0.2] };
const SOON = [['schedule', 'Schedule'], ['inventory', 'Inventory'], ['bag', 'Bag'], ['shop', 'Shop'], ['workout', 'Workout'], ['friends', 'Friends']];

/* To Do: 기존 투두 카테고리(data/todos.json)를 그대로 씀 */
const TODO_URL = 'https://ofhadtlrsccipnvdohqh.supabase.co';

/* ---------------- 작은 도우미 ---------------- */
const nl = s => esc(s).replace(/\n/g, '<br>');
const label = (list, k) => (list.find(x => x[0] === k) || [k, k])[1];
// 해 뜨는 시각 (위도·경도로 계산, 인터넷 없이). HP는 마지막 기록 뒤로 해가 한 번 뜨면 5칸 다 참 (자고 일어났으니까)
function sunriseOn(d, lat, lon) {
    const rad = Math.PI / 180, day = Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 0)) / 86400000);
    const g = 2 * Math.PI / 365 * (day - 1);
    const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
    const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
    const ha = Math.acos(Math.cos(90.833 * rad) / (Math.cos(lat * rad) * Math.cos(dec)) - Math.tan(lat * rad) * Math.tan(dec)) / rad;
    const min = 720 - 4 * (lon + ha) - eq;   // UTC 분
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) + min * 60000;
}
function lastSunrise(lat, lon) {
    const now = new Date();
    let r = sunriseOn(now, lat, lon);
    if (isNaN(r)) { const x = new Date(now); x.setHours(7, 10, 0, 0); r = x.getTime(); }
    if (r > now.getTime()) { const y = new Date(now.getTime() - 86400000); r = sunriseOn(y, lat, lon); if (isNaN(r)) r = new Date(now).setHours(7, 10, 0, 0) - 86400000; }
    return r;
}
const byNewest = (a, b) => ((b.date || '') + (b.time || '')).localeCompare((a.date || '') + (a.time || ''));
const byOldest = (a, b) => -byNewest(a, b);
function dayTitle(k) { const [y, m, d] = k.split('-').map(Number); return y + '.' + pad(m) + '.' + pad(d) + ' ' + DOW[new Date(y, m - 1, d).getDay()]; }
function ytId(url) { const m = /(?:youtu\.be\/|v=|shorts\/|embed\/)([\w-]{11})/.exec(url || ''); return m ? m[1] : ''; }

/* 픽셀 하트 (7x6 칸) */
const HEART = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'];
function pixelHeart(full) {
    const on = (r, c) => HEART[r] && HEART[r][c] === 'X';
    let s = '';
    HEART.forEach((row, r) => [...row].forEach((ch, c) => {
        if (ch !== 'X') return;
        const inner = on(r - 1, c) && on(r + 1, c) && on(r, c - 1) && on(r, c + 1);
        const fill = full ? (inner ? 'var(--mj-heart)' : 'var(--mj-heart-line)') : (inner ? '#fff' : 'var(--mj-heart-empty)');
        s += `<rect x="${c}" y="${r}" width="1.02" height="1.02" fill="${fill}"/>`;
    }));
    return `<svg class="mj-heart" viewBox="0 0 7 6" shape-rendering="crispEdges">${s}</svg>`;
}
const hearts = (v, n = 5) => Array.from({ length: n }, (_, i) => pixelHeart(i < v)).join('');

/* 저장 형식 — 모든 기록은 { id, date: 'YYYY-MM-DD', time: 'HH:MM', at: 저장 시각 } + 각자 내용 */
function normalize(d) {
    d = d && typeof d === 'object' && !Array.isArray(d) ? d : {};
    d.version = 1;
    if (!Array.isArray(d.profile) || !d.profile.length) d.profile = DEFAULT_PROFILE.map(([l, v], i) => ({ id: 'pf' + i, label: l, value: v }));
    d.icons = d.icons && typeof d.icons === 'object' ? d.icons : {};
    d.settings = d.settings && typeof d.settings === 'object' ? d.settings : {};
    const st = d.settings;                                     // 첫 화면 꾸미기 (README '설정' 참고)
    if (!Array.isArray(st.backgrounds) || !st.backgrounds.length) st.backgrounds = clone(DEFAULT_BGS);
    if (!st.character) st.character = DEFAULT_CHAR;
    st.layout = st.layout && typeof st.layout === 'object' ? st.layout : {};
    st.stickers = st.stickers && typeof st.stickers === 'object' ? st.stickers : {};
    st.home = st.home && typeof st.home === 'object' && !Array.isArray(st.home) ? st.home : {};
    ['mobile', 'pc'].forEach(k => {
        if (!st.layout[k] || typeof st.layout[k].x !== 'number') st.layout[k] = Object.assign({}, DEFAULT_LAYOUT[k]);
        if (!Array.isArray(st.stickers[k])) st.stickers[k] = [];
        if (!st.home[k] || typeof st.home[k].x !== 'number') st.home[k] = Object.assign({}, DEFAULT_HOME[k]);
    });
    LISTS.forEach(k => { d[k] = Array.isArray(d[k]) ? d[k] : []; });
    if (!Array.isArray(d.quests)) d.quests = clone(DEFAULT_QUESTS);
    d.quest_log = d.quest_log && typeof d.quest_log === 'object' && !Array.isArray(d.quest_log) ? d.quest_log : {};   // { 'YYYY-MM-DD': { 퀘스트id: '완료 시각 HH:MM' } }
    d.symptom_tags = Array.isArray(d.symptom_tags) ? d.symptom_tags : DEFAULT_SYMPTOMS.slice();
    d.beauty_steps = d.beauty_steps && typeof d.beauty_steps === 'object' ? d.beauty_steps : {};
    // 초록 버튼으로 고치는 목록: Library 종류, Beauty 구분 (tab: 위 탭에 보일지, false면 + 버튼으로만)
    if (!Array.isArray(st.lib_types) || !st.lib_types.length) st.lib_types = LIB_TYPES.map(([key, label]) => ({ key, label }));
    if (!Array.isArray(st.beauty_slots) || !st.beauty_slots.length) st.beauty_slots = BEAUTY_SLOTS.map(([key, label]) => ({ key, label, tab: key !== 'shower' }));
    if (!Array.isArray(st.mood_list) || !st.mood_list.length) st.mood_list = MOODS.map(([key, emoji, label]) => ({ key, emoji, label }));   // Mood 목록
    if (!Array.isArray(st.med_list)) st.med_list = ['비타민C', '마그네슘'].map(label => ({ key: label, label }));   // Medicine 고르기 목록
    st.beauty_slots.forEach(({ key }) => { if (!Array.isArray(d.beauty_steps[key])) d.beauty_steps[key] = (DEFAULT_STEPS[key] || []).slice(); });
    return d;
}
/* 빈 칸은 저장하지 않음 (파일을 깔끔하게) */
function tidy(o) { Object.keys(o).forEach(k => { const v = o[k]; if (v === '' || v == null || (Array.isArray(v) && !v.length)) delete o[k]; }); return o; }

/* 사진 줄이기 → 바이트 */
function shrink(file, max, type, q) {
    return new Promise((res, rej) => {
        const img = new Image(), url = URL.createObjectURL(file);
        img.onload = () => {
            const s = Math.min(1, max / Math.max(img.width, img.height));
            const c = document.createElement('canvas');
            c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
            const g = c.getContext('2d');
            if (type === 'image/jpeg') { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); }
            g.drawImage(img, 0, 0, c.width, c.height);
            URL.revokeObjectURL(url);
            c.toBlob(b => b ? b.arrayBuffer().then(a => res({ bytes: new Uint8Array(a), blob: b })) : rej(new Error('사진을 바꾸지 못했어요')), type, q);
        };
        img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('사진을 열지 못했어요')); };
        img.src = url;
    });
}

/* ========================================================================== */
// + 시트 (메시지 · 대화 공통 · plus-sheet.js): 미리 불러 둠 (카드 말풍선도 이걸로 그림)
function plusLoad() {
    if (window.PlusSheet) { window.PlusSheet.slashWatch && window.PlusSheet.slashWatch(document, 'textarea[data-sn=msg]'); return; }
    if (document.getElementById('ps-js')) return;
    const sc = document.createElement('script'); sc.id = 'ps-js'; sc.src = 'category/minjung/plus-sheet.js?v=12';
    sc.onload = () => { window.PlusSheet.css(document); window.PlusSheet.config({ tmdb: TMDB_KEY }); window.PlusSheet.slashWatch(document, 'textarea[data-sn=msg]'); window.dispatchEvent(new Event('plussheet')); };
    document.head.appendChild(sc);
}
export function init() {
    plusLoad();
    window.addEventListener('plussheet', () => { try { if (wins.sion) renderWin('sion'); } catch (e) {} });   // 카드 말풍선 다시 그리기
    const root = document.getElementById('mj-root');
    if (!root) return;
    // Status 카테고리(#status)로 들어왔으면: 이 방은 뒤에 두고 Status 만 화면 가득 (닫으면 김민정으로)
    const ONLY = window.__mjOnly; window.__mjOnly = null;
    // 로딩 화면(사이트 막): 메시지 · 대화가 다 그려진 뒤에 걷히게 (그리는 모습이 안 보이게)
    var sionFirstR = null; const sionFirstP = new Promise(r => { sionFirstR = r; });
    const pageReady = () => { const f = window.__pageReady; window.__pageReady = null; if (f) f(); };
    const settle = async (box, wait) => {   // 글꼴 · 그림이 다 놓이고 두 프레임 지난 뒤
        const nap = ms => new Promise(r => setTimeout(r, ms));
        try { await Promise.race([document.fonts.ready, nap(1500)]); } catch (e) {}
        const imgs = box ? [...box.querySelectorAll('img')].filter(i => i.getAttribute('src') && !i.complete) : [];
        await Promise.race([Promise.all(imgs.map(i => new Promise(r => { i.addEventListener('load', r, { once: true }); i.addEventListener('error', r, { once: true }); }))), nap(wait || 2500)]);
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    };
    const ONLY_STATUS = ONLY === 'status';
    // simple 화면 안에서: 방은 그리지 않고 메시지(sion) 창 · Status 대화(talk)만 그대로 띄움 (닫으면 simple 로)
    const EMBED = ONLY === 'sion' || ONLY === 'talk' || ONLY === 'bang' ? ONLY : '';   // bang: AI 카테고리 안에 BANG 설정만
    // 메시지(#message) · 대화(#talk) 카테고리에서 왔으면: 서로 오갈 때도 카테고리로 (simple 안에서는 그 자리에서)
    const CAT = window.__mjCat || ''; window.__mjCat = null;
    let embedOpened = false;
    function embedOpen() {
        if (EMBED === 'talk') openStatus(true);
        else if (EMBED === 'bang') openWin('bang');
        else openSion('Message');
    }
    if (EMBED) root.classList.add('mj-embed');
    const embedClose = () => { if (EMBED && window.__mjEmbedClose) try { window.__mjEmbedClose(); } catch (e) {} };
    // 메시지 · 대화는 김민정 방 위에 겹쳐 열지 않고 각자 카테고리로 (겹친 화면이 반짝이거나 닫을 때 방이 비치지 않게)
    const goCat = (hash, open) => {
        if (open) try { sessionStorage.setItem('sion_open', open); } catch (e) {}
        if (window.loadPageByHash) window.loadPageByHash(hash);
    };
    function goMessage(open) {
        if (EMBED && !CAT) { openSion('Message'); if (document.getElementById('mj-status')) closeStatus({ type: 'swap' }); return; }   // simple 안: 그 자리에서
        if (EMBED === 'sion') { if (open === 'Call') callCheckRing(true); else openSion('Message'); return; }
        goCat('message', open);
    }
    function goTalk() {
        if (EMBED === 'talk' || (EMBED && !CAT)) { openStatus(true); return; }
        goCat('talk');
    }

    /* ---- 화면 안 팝업 (브라우저 기본 alert·confirm·prompt 대신) — 항상 화면 가운데 ---- */
    function mjDialog({ title, msg, input, value, ok, cancel, hint, area }) {
        return new Promise(resolve => {
            const bg = document.createElement('div');
            bg.className = 'mj-dlg-bg';
            bg.innerHTML = `
                <div class="mj-dlg" role="dialog">
                    ${title ? `<div class="mj-dlg-t">${esc(title)}</div>` : ''}
                    ${msg ? `<div class="mj-dlg-m">${nl(msg)}</div>` : ''}
                    ${input ? (area ? `<textarea class="mj-dlg-in mj-dlg-area" rows="10">${esc(value || '')}</textarea>` : `<input class="mj-dlg-in" value="${esc(value || '')}">`) + (hint ? `<div class="mj-dlg-h">${esc(hint)}</div>` : '') : ''}
                    <div class="mj-btns"><span class="sp"></span>
                        ${cancel ? `<button class="mj-btn ghost" data-r="no">${esc(cancel)}</button>` : ''}
                        <button class="mj-btn" data-r="yes">${esc(ok || 'OK')}</button>
                    </div>
                </div>`;
            if (document.getElementById('emo-st')) { bg.classList.add('mj-root', 'mj-dlg-top'); document.body.appendChild(bg); } else root.appendChild(bg);   // 이모티콘 편집(body 위) 열려 있으면 그 위에
            const inp = bg.querySelector('.mj-dlg-in');
            const done = r => { bg.remove(); document.removeEventListener('keydown', key, true); resolve(r); };
            const key = e => {
                if (e.key === 'Escape') { e.preventDefault(); done(input ? null : false); }
                if (e.key === 'Enter' && (!inp || document.activeElement === inp) && (!area || e.metaKey || e.ctrlKey)) { e.preventDefault(); done(input ? inp.value : true); }
            };
            document.addEventListener('keydown', key, true);
            bg.addEventListener('click', e => {
                const b = e.target.closest('[data-r]');
                if (b) done(b.dataset.r === 'yes' ? (input ? inp.value : true) : (input ? null : false));
                else if (e.target === bg && cancel) done(input ? null : false);
            });
            setTimeout(() => (inp || bg.querySelector('[data-r=yes]')).focus(), 30);
        });
    }
    const mjAlert = msg => mjDialog({ msg, ok: 'OK' });
    const mjConfirm = (msg, ok) => mjDialog({ msg, ok: ok || 'OK', cancel: 'Cancel' });
    const mjPrompt = (title, value, hint) => mjDialog({ title, input: true, value, hint, ok: 'Save', cancel: 'Cancel' });
    const mjEdit = (title, value) => mjDialog({ title, input: true, area: true, value, ok: 'Save', cancel: 'Cancel' });   // 여러 줄 고치기
    const repo = window.ghdb.repo();
    const todoDb = window.ghdb.createClient(TODO_URL);
    const $ = id => document.getElementById(id);
    const game = $('mj-game'), layer = $('mj-layer'), fileIn = $('mj-file');
    const isPC = () => window.matchMedia('(min-width: 744px)').matches;   // 아이패드 이상: 윈도우 팝업

    let db = normalize({});
    const wins = {};            // 열린 창: id → { el, st }
    let zTop = 1100, opened = 0, pending = 0;
    const localImg = {};         // 방금 올린 사진: 경로 → 미리보기 주소 (사이트 반영 전까지)
    let todos = null;

    /* ---------------- 이미지 주소 ---------------- */
    const preImg = {};           // 로딩 화면 동안 미리 풀어 둔 그림 (이모티콘 · 최근 사진): 경로 → 주소 (? 그림 안 뜨게)
    const imgSrc = p => localImg[p] || preImg[p] || (/^https?:/.test(p) ? p : repo.url(p));
    // 그림 미리 받기: 풀어서 주소를 만들고 실제로 디코딩까지 (화면에 넣자마자 바로 보이게)
    const preload = (paths, ms) => Promise.race([Promise.all([...new Set(paths.filter(p => p && !/^https?:/.test(p) && !preImg[p] && !localImg[p]))].map(p =>
        pageOpenImg(p).then(u => new Promise(r => { const i = new Image(); i.onload = i.onerror = () => r(); i.src = u; if (i.decode) i.decode().then(r, r); }).then(() => { preImg[p] = u; })).catch(() => {}))), new Promise(r => setTimeout(r, ms || 7000))]);
    // 잠긴 사진을 이 화면에서 직접 풀기 (사진 푸는 일꾼(sw.js)이 안 붙어 있을 때 — 아이패드·강력 새로고침 등)
    const swOn = () => !!(navigator.serviceWorker && navigator.serviceWorker.controller);
    const pageImg = {};
    function pageOpenImg(p) {
        if (localImg[p]) return Promise.resolve(localImg[p]);
        if (window.vault && window.vault.pageUrl && window.vault.unlocked()) return window.vault.pageUrl(p);   // 사이트 → API → 원본, 방금 올린 건 조금 기다렸다 다시
        if (!pageImg[p]) pageImg[p] = (async () => {
            const r = await fetch(repo.url(p), { cache: 'no-store' });
            if (!r.ok) throw new Error(r.status);
            const bytes = new Uint8Array(await r.arrayBuffer());
            if (window.vault && window.vault.isSealed(bytes) && !window.vault.unlocked()) throw new Error('locked');
            const out = window.vault ? await window.vault.open(bytes) : bytes;
            const ext = (p.split('.').pop() || '').toLowerCase();
            const type = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml', ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2' }[ext] || '';
            return URL.createObjectURL(new Blob([out], type ? { type } : {}));
        })().catch(e => { delete pageImg[p]; throw e; });
        return pageImg[p];
    }
    window.__mjImgFix = (el, p) => {   // <img> 를 못 불러오면: 화면에서 풀어 보고, 안 되면 원본 주소
        el.onerror = null;
        pageOpenImg(p).then(u => { el.src = u; }).catch(() => {});   // 잠긴 사진은 원본 주소로 바꿔도 못 보여서 그대로 (vault 가 다시 받음)
    };
    const imgTag = (p, cls) => /^https?:/.test(p) ? `<img class="${cls || ''}" src="${esc(p)}" alt="" loading="lazy">` : `<img class="${cls || ''}" src="${esc(imgSrc(p))}" onerror="window.__mjImgFix(this,'${esc(p).replace(/'/g, '&#39;')}')" alt="" loading="lazy">`;
    const iconHtml = id => db.icons[id] ? imgTag(db.icons[id], 'mj-ico-img') : (ICON[id] || '');

    /* ---------------- 불러오기 / 저장 ---------------- */
    // 첫 화면 꾸미기(배경 끔·배치 등)는 이 기기에도 기억해 둠 → 새로고침 때 기본 화면이 잠깐 튀어나오지 않게
    const ROOM_KEY = 'mj_room_settings';
    // 마지막으로 받은 기록 전체도 기억 → 다음에 열 때 HP·퀘스트 등이 기본값으로 잠깐 보였다 바뀌지 않게
    const DB_KEY = 'mj_db_cache';
    function rememberRoom() {
        try { localStorage.setItem(ROOM_KEY, JSON.stringify(db.settings)); } catch (e) {}
        try { localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch (e) {}
    }
    function recallDb() { try { const v = JSON.parse(localStorage.getItem(DB_KEY) || 'null'); return v && typeof v === 'object' ? v : null; } catch (e) { return null; } }
    function recallRoom() { try { const v = JSON.parse(localStorage.getItem(ROOM_KEY) || 'null'); return v && typeof v === 'object' ? v : null; } catch (e) { return null; } }
    async function load() {
        try { db = normalize(await repo.readJSON(DATA, {})); } catch (e) { console.error(e); }
        loadSion();
        rememberRoom();
        redraw();
        root.classList.remove('mj-booting');
        if (!EMBED) sessMount();   // 메시지 · 대화만 볼 때는 방의 같이 하기 타이머 안 붙임
        if (ONLY_STATUS && !document.getElementById('mj-status')) openStatus();   // 기록을 받은 다음 (옛 사본으로 덮어쓰지 않게)
        if (EMBED && !embedOpened) { embedOpened = true; embedOpen(); }
    }
    // 메인 화면에도 같이 하기 타이머 (Status 와 같은 모양·자리) — 이 화면이 들고 있는 설정으로, 바꾸면 같이 고침
    let sessOn = false;
    function sessMount() {
        if (sessOn) return window.SessBar && SessBar.reload();
        sessOn = true;
        withSessBar(() => SessBar.mount(root, {
            peek: () => (db.settings || {}).status || {},
            local: fn => { db.settings = db.settings || {}; db.settings.status = Object.assign({}, db.settings.status || {}); fn(db.settings.status); },
            letters: fn => { if (sion.data) fn(sion.data); },
            after: () => loadSion()
        }));
    }
    function setPending(n) {
        pending = n;
        const el = $('mj-saving');
        if (el) { el.textContent = pending ? 'saving…' : ''; el.classList.toggle('on', !!pending); }
    }
    // 화면 먼저 바꾸고 GitHub 커밋은 뒤에서 (files: { 경로: blobSha | null(삭제) })
    function save(message, fn, files) {
        fn(db);
        redraw();
        if (!window.ghdb.hasToken()) { mjAlert('저장하려면 오른쪽 위 자물쇠에 GitHub 토큰을 넣어 주세요.'); load(); return Promise.resolve(); }
        setPending(pending + 1);
        const j = {}; j[DATA] = { mutate: cur => { cur = normalize(cur); fn(cur); cur.updated_at = stamp(); return cur; }, fallback: {} };
        return repo.commit('김민정: ' + message, files || {}, j).then(res => {
            setPending(pending - 1);
            if (!pending && res && res[DATA]) { db = normalize(clone(res[DATA])); rememberRoom(); redraw(true); }
        }, e => {
            setPending(pending - 1);
            mjAlert('저장하지 못했어요.\n' + (e.message || e));
            load();
        });
    }
    function upsert(list, item, message, files) {
        return save(message, d => {
            const a = d[list], i = a.findIndex(x => x.id === item.id);
            if (i >= 0) a[i] = clone(item); else a.push(clone(item));
        }, files);
    }
    function remove(list, id, message, files) {
        return save(message, d => { d[list] = d[list].filter(x => x.id !== id); }, files);
    }
    // 그림 지문 (줄인 뒤 바이트 → SHA-256 앞 16자) — 같은 그림 두 번 올리기 막기
    const bytesHash = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].slice(0, 8).map(x => x.toString(16).padStart(2, '0')).join('');
    async function uploadImage(file, folder, max, type, skip) {   // skip(h) 가 true 면 안 올리고 { dup: h }
        const ext = type === 'image/png' ? 'png' : 'jpg';
        const { bytes, blob } = await shrink(file, max, type, 0.86);
        const h = skip ? await bytesHash(bytes) : '';
        if (skip && skip(h)) return { dup: h };
        const path = IMG_DIR + folder + '/' + Date.now() + '_' + Math.random().toString(36).slice(2, 7) + '.' + ext;
        localImg[path] = URL.createObjectURL(blob);
        const sha = await repo.putBlob(bytes);
        return { path, sha, h };
    }

    /* ---------------- 게임 화면 ---------------- */
    // 배치는 모바일·PC(아이패드 포함) 따로 저장: settings.layout.mobile / .pc, settings.stickers.mobile / .pc
    const lay = () => isPC() ? 'pc' : 'mobile';
    const S = () => db.settings;
    const bgOff = () => !!S().bg_off;
    const libTypes = () => S().lib_types.map(x => [x.key, x.label]);
    const moodList = () => S().mood_list.map(x => [x.key, x.emoji || '', x.label]);
    const beautySlots = () => S().beauty_slots.map(x => [x.key, x.label]);
    const beautySubs = () => [['all', 'All']].concat(S().beauty_slots.filter(x => x.tab).map(x => [x.key, x.label]));
    // AI 카테고리: 위 탭(Prompt · Log · Setting)마다 BANG 탭 묶음만 (ai.js 가 window.__bangGroup 으로 고름)
    const BANG_GROUP = { prompt: ['Profile', 'Prompt', 'Lore', 'Talk', 'Insta', 'Status', 'etc.'], log: ['Memory', 'Log'], setting: ['AI'] };
    let bangGroup = EMBED === 'bang' ? BANG_GROUP[window.__bangGroupInit] || null : null;
    window.__bangGroup = g => {
        if (EMBED !== 'bang') return;
        bangGroup = BANG_GROUP[g] || null; const w = wins.bang; if (!w) return;
        if (bangGroup && !bangGroup.includes(w.st.tab)) w.st.tab = bangGroup[0];
        renderWin('bang');
    };
    window.__bangGroupOf = tab => Object.keys(BANG_GROUP).find(g => BANG_GROUP[g].includes(tab));
    const tabsOf = id => WIN[id].dyn ? ['All'].concat(libTypes().map(x => x[1])) : id === 'bang' && bangGroup ? bangGroup : WIN[id].tabs;
    let bgIdx = -1;                 // -1: 아직 안 정함 (밤 20시~아침 7시는 침실로 시작)
    let edit = null;                // 배치 편집 중: { k, char: {x,h}, home: {x,y,w}, stickers: [...], files: {} }

    function bgList() { return S().backgrounds; }
    function bgSrc(b) { return (lay() === 'pc' ? (b.pc || b.mobile) : (b.mobile || b.pc)) || ''; }
    function drawBgs() {
        const list = bgList();
        if (bgIdx < 0) {
            const h = new Date().getHours(), night = h >= 20 || h < 7;
            const bi = list.findIndex(b => b.id === 'bedroom');
            bgIdx = night && bi >= 0 ? bi : 0;
        }
        bgIdx = Math.min(bgIdx, list.length - 1);
        const box = $('mj-bgs');
        box.innerHTML = list.map(b => { const p = bgSrc(b); return `<div class="mj-bg mj-bg-${esc(b.id)}">${p ? imgTag(p, 'mj-bg-img').replace(' loading="lazy"', '') : ''}</div>`; }).join('');
        // 처음 그릴 때·다시 그릴 때는 넘기는 움직임 없이 바로 그 배경 (밀어서 넘길 때만 움직임)
        box.style.transition = 'none';
        box.style.transform = `translateX(${-bgIdx * 100}%)`;
        void box.offsetWidth;
        requestAnimationFrame(() => requestAnimationFrame(() => { box.style.transition = ''; }));
    }
    function goBg(i) {
        const n = bgList().length;
        bgIdx = (i + n) % n;
        $('mj-bgs').style.transform = `translateX(${-bgIdx * 100}%)`;
    }

    // 캐릭터: 아래 빈 공간 없이 항상 바닥에 붙음. x = 가운데 위치(%), h = 높이(화면 높이의 %)
    function charLayout() { return (edit && edit.char) || S().layout[lay()]; }
    function drawChar() {
        const el = $('mj-char'), c = charLayout(), src = imgSrc(S().character);
        if (el.dataset.src !== S().character) { el.dataset.src = S().character; el.src = src; el.onerror = () => { el.onerror = null; el.src = repo.rawUrl(S().character); }; }
        el.style.left = c.x + '%';
        el.style.height = c.h + '%';
    }
    // 스티커: x, y = 가운데 위치(%), w = 너비(화면 너비의 %)
    function stickerList() { return edit ? edit.stickers : S().stickers[lay()]; }
    function drawStickers() {
        $('mj-stickers').innerHTML = stickerList().map(t => `
            <div class="mj-stk" data-id="${esc(t.id)}" style="left:${t.x}%;top:${t.y}%;width:${t.w}%">
                ${imgTag(t.img)}
                ${edit ? '<button class="del" data-sdel="1" aria-label="지우기">✕</button><span class="rz" data-rz="1"></span>' : ''}
            </div>`).join('');
    }
    // Status 스티커: 누르면 Status(시온이랑 같이 있는 방). 그림·위치·크기는 꾹 눌러서 바꿈
    const homeImg = () => (S().home && S().home.img) || DEFAULT_HOME_IMG;
    function homeLayout() { return (edit && edit.home) || (S().home && S().home[lay()]) || DEFAULT_HOME[lay()]; }
    function drawHome() {
        const el = $('mj-home'); if (!el) return;
        const p = homeImg();
        if (el.dataset.src !== p) { el.dataset.src = p; el.innerHTML = imgTag(p).replace(' loading="lazy"', '') + '<span class="rz" data-rz="1"></span>'; }
        const h = homeLayout();
        el.style.left = h.x + '%'; el.style.top = h.y + '%'; el.style.width = h.w + '%';
    }
    function applyRoom() {
        game.classList.toggle('bg-off', bgOff());
        game.classList.toggle('editing', !!edit);
        drawChar();
        drawStickers();
        drawHome();
    }

    // 옆으로 밀어서 배경 바꾸기 + 꾹 누르면(0.6초) 편집 메뉴
    let sw = null, press = 0;
    const stopPress = () => { clearTimeout(press); press = 0; };
    game.addEventListener('pointerdown', e => {
        if (edit) return editDown(e);
        if (e.target.closest('button, .mj-nav, .mj-ask, .mj-edit-bar')) return;
        sw = { x: e.clientX, y: e.clientY };
        stopPress();
        press = setTimeout(() => { press = 0; sw = null; roomMenu(); }, 600);
    });
    game.addEventListener('pointermove', e => {
        if (sw && press && Math.hypot(e.clientX - sw.x, e.clientY - sw.y) > 10) stopPress();
    });
    game.addEventListener('pointerup', e => {
        stopPress();
        if (!sw || edit) return;
        const dx = e.clientX - sw.x, dy = e.clientY - sw.y; sw = null;
        if (!bgOff() && Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) goBg(bgIdx + (dx < 0 ? 1 : -1));
    });
    game.addEventListener('pointercancel', () => { sw = null; stopPress(); });
    game.addEventListener('contextmenu', e => e.preventDefault());       // 꾹 누를 때 폰 메뉴가 뜨지 않게

    // 가운데 작은 창 (메뉴·확인용)
    function sheet(title, sub, items, host) {
        host = host || game;
        const old = host.querySelector(':scope > .mj-ask'); if (old) old.remove();
        const box = document.createElement('div');
        box.className = 'mj-ask';
        box.innerHTML = `
            <div class="mj-ask-card">
                <div class="mj-ask-t">${title}</div>
                ${sub ? `<div class="mj-ask-s">${sub}</div>` : ''}
                <div class="mj-ask-list">${items.map((it, i) => `<button class="${it.cls || ''}" data-i="${i}">${it.label}</button>`).join('')}</div>
            </div>`;
        host.appendChild(box);
        box.addEventListener('click', e => {
            const b = e.target.closest('[data-i]');
            if (!b && e.target.closest('.mj-ask-card')) return;
            box.remove();
            if (b && items[Number(b.dataset.i)].run) items[Number(b.dataset.i)].run();
        });
    }
    function roomMenu() {
        const off = bgOff(), k = lay() === 'pc' ? 'PC' : 'Mobile';
        sheet('Room', off ? 'The room is off — only stickers are showing.' : 'Long-press anytime to come back here.', [
            off ? { label: 'Turn the room on', run: () => sheet('Bring the room back?', 'Background and Minjung will show again.', [
                    { label: 'On', cls: 'main', run: () => save('방 on', d => { d.settings.bg_off = false; }) }, { label: 'Cancel', cls: 'ghost' }]) }
                : { label: 'Turn the room off', run: () => sheet('Turn off the room?', 'Background and Minjung hide. Stickers stay.', [
                    { label: 'Off', cls: 'main', run: () => save('방 off', d => { d.settings.bg_off = true; }) }, { label: 'Cancel', cls: 'ghost' }]) },
            { label: `Edit layout · ${k}`, run: startEdit },
            { label: 'Add sticker', run: () => { startEdit(); addSticker(); } },
            { label: 'Status sticker', run: homeMenu },
            { label: 'Change character', run: () => pickFile(changeChar) },
            { label: 'Backgrounds', run: () => openWin('room') },
            { label: 'Cancel', cls: 'ghost' }
        ]);
    }

    /* ---- 배치 편집: 캐릭터(좌우 이동·크기) + 스티커(이동·크기·삭제) ---- */
    function startEdit() {
        if (edit) return;
        const k = lay();
        edit = { k, char: Object.assign({}, S().layout[k]), home: Object.assign({}, homeLayout()), stickers: clone(S().stickers[k]), files: {} };
        const bar = document.createElement('div');
        bar.className = 'mj-edit-bar';
        bar.innerHTML = `
            <div class="row"><b>Edit · ${k === 'pc' ? 'PC' : 'Mobile'}</b><span class="sp"></span>
                <button class="mj-btn ghost" data-e="cancel">Cancel</button><button class="mj-btn" data-e="done">Done</button></div>
            <div class="row">
                <button class="mj-add" data-e="sticker">+ Sticker</button>
                ${bgOff() ? '' : `<label class="size">Size <input type="range" min="30" max="140" value="${edit.char.h}" data-e="size"></label>
                <button class="mj-link" data-e="reset">reset</button>`}
            </div>
            <div class="hint">${bgOff() ? 'Drag stickers & home · corner to resize' : 'Drag Minjung left/right · drag stickers & home · corner to resize'}</div>`;
        game.appendChild(bar);
        bar.addEventListener('click', e => {
            const b = e.target.closest('[data-e]'); if (!b) return;
            const a = b.dataset.e;
            if (a === 'cancel') endEdit(false);
            if (a === 'done') endEdit(true);
            if (a === 'sticker') addSticker();
            if (a === 'reset') { edit.char = Object.assign({}, DEFAULT_LAYOUT[edit.k]); bar.querySelector('[data-e=size]').value = edit.char.h; drawChar(); }
        });
        bar.addEventListener('input', e => { if (e.target.dataset.e === 'size') { edit.char.h = Number(e.target.value); drawChar(); } });
        applyRoom();
    }
    function endEdit(keep) {
        const ed = edit; edit = null;
        const bar = game.querySelector('.mj-edit-bar'); if (bar) bar.remove();
        if (!keep || !ed) { applyRoom(); return; }
        const k = ed.k, before = S().stickers[k], other = S().stickers[k === 'pc' ? 'mobile' : 'pc'];
        const files = {}, added = [];
        ed.stickers.forEach(t => { if (ed.files[t.img]) { files[t.img] = ed.files[t.img]; added.push(t.img); } });   // 새로 올린 스티커 → 모음에도
        const lib = S().sticker_lib || [];
        before.forEach(t => {                                                                         // 지운 스티커 그림 파일도 지움 (모음에 있는 건 남김)
            if (!ed.stickers.some(x => x.img === t.img) && !other.some(x => x.img === t.img) && !lib.includes(t.img)) files[t.img] = null;
        });
        const round = o => { Object.keys(o).forEach(key => { if (typeof o[key] === 'number') o[key] = Math.round(o[key] * 10) / 10; }); return o; };
        save('배치 수정 (' + k + ')', d => {
            d.settings.layout[k] = round(Object.assign({}, ed.char));
            d.settings.home[k] = round(Object.assign({}, ed.home));
            d.settings.stickers[k] = ed.stickers.map(t => round(Object.assign({}, t)));
            if (added.length) d.settings.sticker_lib = [...new Set((d.settings.sticker_lib || []).concat(added))];
        }, files);
    }
    /* ---- Status 스티커: 누르면 Status / 꾹 → Room → Status sticker 에서 그림·위치·크기 ---- */
    /* Status(시온이랑 같이 있는 방): category/minjung/status/ 를 화면 가득 띄움 (같은 사이트라 아래 __mjStatus 로 기록을 주고받음)
       저장: settings.status = { look: { g, c } 꾸민 모습·화면, me, meAt, si, mode, map, rules, names } — README 'Status' 참고
       시온 AI 상태는 minjung/letters.json 의 status (letter.yml status → letter.py make_status) */
    let lookT = 0, lookNext = null;
    function statusSave(message, fn) {
        if (!window.ghdb.hasToken()) { fn(db); rememberRoom(); return; }   // 토큰이 없으면 이 기기에만
        save(message, fn);
    }
    function flushLook() {
        clearTimeout(lookT);
        const lk = lookNext; lookNext = null;
        if (!lk || JSON.stringify(lk) === JSON.stringify((S().status || {}).look || null)) return;
        statusSave('Status 꾸미기', d => { d.settings.status = Object.assign({}, d.settings.status || {}, { look: lk }); });
    }
    const stLocal = fn => { if (!sion.data) sion.data = { letters: {}, chat: [] }; sion.data.status = sion.data.status || {}; fn(sion.data.status); };
    let statusOnData = null;   // Status 화면이 열려 있으면: 시온 데이터(letters.json)가 새로 오면 바로 다시 그리게
    window.__mjStatus = {
        onData: fn => { statusOnData = fn; },
        goTalk: () => goTalk(),         // Status 메뉴 '대화' → 대화 화면
        goMessage: () => goMessage(),   // 대화 메뉴 '메시지로 가기' → 메시지 화면
        cfg: () => clone(S().status || {}),
        pageReady: () => pageReady(),   // 대화 화면이 다 그렸어요 → 로딩 화면 걷기
        // 세계관 ('' 기본 · 'au' 현대물) — sion.json 을 아직 못 읽었으면 지난번 값
        world: () => { try { if (sion.cfg) localStorage.setItem('sion_world', sion.cfg.world || ''); return sion.cfg ? sion.cfg.world || '' : localStorage.getItem('sion_world') || ''; } catch (e) { return (sion.cfg && sion.cfg.world) || ''; } },
        // 다른 기기에서 바뀐 같이 하기 (session · sessUi · eatStop) 를 파일에서 다시 읽어 이 화면 사본에도 맞춤
        statusPull: () => repo.readJSON(DATA, {}).then(d => { const s = ((d || {}).settings || {}).status || {}, o = S().status = Object.assign({}, S().status || {});
            ['session', 'sessUi', 'eatStop'].forEach(k => { if (s[k] === undefined) delete o[k]; else o[k] = s[k]; }); return clone(o); }),
        // 빠른 AI 설정 (Status → 대화 메뉴 → AI 설정)
        aiQuick: { html: cats => aiQuickHtml(cats, true), change: t => aiQuickChange(t), pick: t => modelPicked(t),
            save: pd => { if (sionNeedToken() || !sion.cfg) return Promise.resolve(false); return bangPromptSave({ pd }).then(() => true); } },
        // Status 대화창 테마 (.ktheme · .apk) — 그림은 minjung/theme-status/ , 모양은 theme.json
        talkTheme: {
            build: f => ktBuild(f, 'minjung/theme-status/'),
            presets: () => KT_PRESETS.map(([id, l]) => [id, l]),
            preset: id => ktPresetFile(id).then(f => ktBuild(f, 'minjung/theme-status/')),
            load: () => repo.readJSON('minjung/theme-status/theme.json', null).then(th => { try { localStorage.setItem('st-talk-theme', JSON.stringify(th || null)); } catch (e) {} return th; }),
            cached: () => { try { return JSON.parse(localStorage.getItem('st-talk-theme') || 'null'); } catch (e) { return null; } },   // 대화를 열자마자 (민트초코 안 비치게)
            peek: p => TT_URL[p] || '',   // 이미 풀어 둔 그림 주소 (두 번째부터는 바로)
            save: (files, theme, msg) => repo.commit('김민정: ' + (msg || 'Status 대화 테마'), files || {}, { 'minjung/theme-status/theme.json': { fallback: {}, mutate: () => theme || {} } }),
            open: p => TT_URL[p] ? Promise.resolve(TT_URL[p]) : (TT_P[p] = TT_P[p] || pageOpenImg(p).catch(() => imgSrc(p)).then(u => { if (u) TT_URL[p] = u; delete TT_P[p]; return u; }))
        },
        // 메시지 채팅방 테마 (Status 대화창 '메시지와 같게')
        msgTheme: () => KT.data && KT.data.bubbles ? JSON.parse(JSON.stringify(KT.data)) : null,
        inputColors: c => ktInputColors(c),
        // 대화 입력칸도 메시지처럼: 이모티콘 목록(같은 것) · + 사진 올리기 (minjung/images/chat/)
        emoG: () => emoGroups().map(([g]) => g),
        emoSwipe: (grid, o) => emoSwipe(grid, o),   // 대화 이모티콘 칸도 밀어서 묶음 넘기기   // 묶음 순서 (편집에서 바꾼 대로)
        emo: () => emoList().map(e => ({ name: e.name, img: e.img, grp: String(e.grp || '').trim() || EMO_ETC })),
        failHtml: id => FAIL_HTML(id), sendingHtml: () => SENDING_HTML, slide: (...a) => slidePanel(...a),   // 대화도 메시지와 같은 ↻ × 모양
        xlock: { open: doc => xlOpen(doc), show: (rid, doc) => xlShow(rid, doc), row: r => xlRowHtml(r), on: () => xlOn() },   // X 비번 맡기기 (대화에서도 같은 것)
        emoAdd: () => emoAdd(), emoSet: () => emoStudio(), stkW: () => stkW(), stkSet: v => { if (sion.cfg) sion.cfg.stk_w = v; try { localStorage.setItem('stk_w', v); } catch (e) {} stkApply(); if (wins.sion) renderWin('sion'); bangPromptSave({}, {}, c => { c.stk_w = v; }).catch(() => {}); },   // 대화 이모티콘 칸도 메시지와 같은 + · 편집
        upPhoto: f => uploadImage(f, 'chat', 1280, 'image/jpeg'),
        // 시온 프사·이름 (메시지·전화와 같은 것) · 대화에서도 바꿀 수 있게
        sionProfile: {
            get: () => ({ photo: sion.cfg && sion.cfg.call_photo || '', emoji: (sion.cfg && sion.cfg.call_emoji) || '🐱', name: contact() }),
            // Status(iframe)에는 data: 주소로 넘김 — 이 창에서 만든 blob: 주소는 아이폰 사파리 iframe 에서 깨질 때가 있음 (프사 ? 표시)
            open: p => (/^https?:/.test(p) ? Promise.resolve(p) : pageOpenImg(p).then(u => fetch(u)).then(r => r.blob()).then(b => new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = no; fr.readAsDataURL(b); })))
                .catch(e => { console.warn('sion photo', p, e); return ''; }),
            setPhoto: f => callCfgSave('call_photo', f)
        },
        // 글꼴 파일 올리기 (저장은 테마와 같이)
        putFont: async f => {
            const ext = (/\.(ttf|otf|woff2?)$/i.exec(f.name) || [, 'ttf'])[1].toLowerCase(), path = 'minjung/theme-status/' + Date.now().toString(36) + '-font.' + ext;
            return { path, name: f.name, sha: await repo.putBlob(new Uint8Array(await f.arrayBuffer())), local: URL.createObjectURL(f) };
        },
        set: (keep, message) => statusSave(message || 'Status 설정', d => {
            const old = d.settings.status || {};
            d.settings.status = Object.assign(clone(keep), old.look ? { look: old.look } : {});
        }),
        look: lk => { lookNext = lk; clearTimeout(lookT); lookT = setTimeout(flushLook, 2500); },
        myLine: () => { const l = db.lines.slice().sort(byNewest)[0]; return l ? l.text : ''; },
        // 토끼를 누르면 나온 민정 대사를 Status 대사창에서 바로 고치기 (없으면 새로)
        myLineObj: () => { const l = db.lines.slice().sort(byNewest)[0]; return l ? { id: l.id, text: l.text } : null; },
        editLine: (id, text) => {
            text = String(text || '').trim(); if (!text) return;
            const old = id && db.lines.find(x => x.id === id);
            if (old) upsert('lines', Object.assign({}, old, { text, at: stamp() }), '대사 고침 (Status)');
            else upsert('lines', { id: uid(PREFIX.lines), date: todayKey(), time: hmOf(new Date()), text, at: stamp() }, '대사 (Status)');
        },
        // 방 뒷벽 액자 사진: settings.status.frames.<방>[0|1] (사진은 minjung/images/status/)
        img: p => imgSrc(p),
        setFrame: async (room, i, file) => {
            if (!window.ghdb.hasToken()) return null;   // Status 카드가 이유를 보여 줌
            const cur = ((S().status || {}).frames || {})[room] || [], old = cur[i], files = {};
            let path = null;
            if (file) { const up = await uploadImage(file, 'status', 1200, 'image/jpeg'); path = up.path; files[path] = up.sha; }
            const used = p => Object.values((S().status || {}).frames || {}).some(list => (list || []).some((x, k) => x === p && !(list === cur && k === i)));
            if (old && old.startsWith(IMG_DIR) && !used(old)) files[old] = null;
            await save('Status 액자 사진', d => {
                const st = d.settings.status = d.settings.status || {}, fr = st.frames = st.frames || {}, list = fr[room] = (fr[room] || []).slice();
                list[i] = path; while (list.length && !list[list.length - 1]) list.pop();
                if (!list.length) delete fr[room];
            }, files);
            return path;
        },
        sionLine: () => { const a = lastAi(); return a && a.kind !== 'call' ? (a.text || '') : ''; },
        place: () => (sion.cfg && sion.cfg.place) || ((localPlace() || {}).p) || null,
        readJSON: (path, fb) => repo.readJSON(path, fb),
        names: () => [((db.profile || []).find(x => x.label === '이름') || {}).value || '김민정', '하시온'],
        close: closeStatus,
        moods: () => clone(statusCfg()),
        since: () => (sion.cfg && sion.cfg.since) || '2026-01-02',
        ai: {
            get: () => clone((sion.data && sion.data.status) || {}),
            local: stLocal,
            // 내 하는 일·시온 지시사항·지금 상황을 letters.json 에 적고
            write: (message, fn, files) => {
                const st0 = (sion.data || {}).status || {}, meAt = (st0.me || {}).at, had = (st0.talk || []).map(r => r.id);
                stLocal(fn);
                const mine = clone(sion.data.status), now = new Set((mine.talk || []).map(r => r.id));
                had.forEach(id => { if (!now.has(id)) pend.del.add(id); }); (mine.talkDel || []).forEach(id => pend.del.add(id));   // 내가 지운 말은 다시 받아도 안 살아나게
                if (mine.me && mine.me.at && mine.me.at !== meAt) pend.me = { me: mine.me, t: Date.now() };
                return sionCommit(message, cur => {
                    const st = cur.status = cur.status || {};
                    ['me', 'ctx'].forEach(k => { if (mine[k]) st[k] = mine[k]; });
                    // Status 대화창: 내가 한 말을 id 기준으로 합침 (그새 시온이 한 말은 그대로)
                    if (mine.talk || mine.talkDel) {
                        const del = new Set(mine.talkDel || []), ids = new Set((st.talk || []).map(r => r.id));
                        const my = new Map((mine.talk || []).filter(r => r.edited).map(r => [r.id, r]));
                        st.talk = (st.talk || []).map(r => { const m = my.get(r.id); return m && m.edited !== r.edited ? Object.assign({}, r, { text: m.text, fav: m.fav, rm: m.rm, edited: m.edited }, m.card ? { card: m.card } : {}, m.ed ? { ed: 1 } : {}, m.del ? { del: 1, q: undefined } : {}, m.mins != null ? { mins: m.mins, start: m.start, at: m.at } : {}, m.sess ? { sess: m.sess, at: m.at } : {}, m.prevSess ? { prevSess: m.prevSess } : {}) : r; })   // 고친 말·하트 · 같이 하기 시간
                            .concat((mine.talk || []).filter(r => !ids.has(r.id))).filter(r => !del.has(r.id)).slice(-3000);   // 지운 말은 빼고
                    }
                    ['sion_note', 'examples'].forEach(k => { if (mine[k]) st[k] = mine[k]; else delete st[k]; });
                }, files || undefined, homeExtra(mine.me));
            },
            // 시온 AI 실행 (GitHub Actions letter.yml status) → 끝나면 새 letters.json 을 받아 둠
            run: () => sionRun('status'),
            busy: () => !!sion.wait.status,   // Actions 가 대화 답을 쓰는 중 (다른 데서 부른 것도) → 대화창 ••• 
            reload: () => loadSion(false, true),   // 다른 데서(마이홈·알림) 바뀐 letters.json 다시 받기
            hasToken: () => window.ghdb.hasToken()
        }
    };
    const stLand = matchMedia('(orientation: landscape) and (max-height: 520px)');
    function stFit(off) {
        const vp = document.querySelector('meta[name="viewport"]'); if (!vp) return;
        const base = vp.dataset.prev || vp.content, want = !off && stLand.matches && document.getElementById('mj-status');
        if (want) { vp.dataset.prev = base; if (!/viewport-fit/.test(vp.content)) vp.content = base + ', viewport-fit=cover'; }
        else if (vp.dataset.prev) { vp.content = vp.dataset.prev; delete vp.dataset.prev; }
    }
    function openStatus(talk) {
        const open = document.getElementById('mj-status');
        if (open) { if (talk) try { open.querySelector('iframe').contentWindow.__openTalk(); } catch (e) {} return; }
        const box = document.createElement('div');
        box.id = 'mj-status';
        box.className = 'mj-status';
        // 불러오는 동안 까맣게 안 보이게: Status 로딩 화면 색 · 대화로 바로면 대화 테마 색
        let th = null; if (talk === true) try { th = JSON.parse(localStorage.getItem('st-talk-theme') || 'null'); } catch (e) {}
        box.style.background = talk === true ? ((th && th.colors && th.colors.bg) || '#fff') : '';
        box.innerHTML = '<iframe src="category/minjung/status/index.html?v=re55' + (talk === true ? '#talk' : '') + '" title="Status"></iframe>';   // #talk = 대화창 바로
        document.body.appendChild(box);
        document.documentElement.classList.add('mj-status-open');
        // 대화도 메시지처럼: 키보드가 떠 있으면 Status 칸을 키보드 위 보이는 칸에 딱 맞춤 (입력칸이 키보드 뒤로 안 내려가게)
        const vv = window.visualViewport;
        if (vv) {
            const fit = () => { if (!box.isConnected) { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); return; }
                const on = window.innerWidth <= 743 && vv.height < window.innerHeight - 40;
                box.style.bottom = on ? 'auto' : ''; box.style.height = on ? vv.height + 'px' : ''; box.style.top = on ? vv.offsetTop + 'px' : ''; };
            vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit);
        }
        // 폰 가로에서 양옆(노치 자리) 흰 여백 없이: Status 열려 있고 가로일 때만 viewport-fit=cover (세로는 그대로 — 아래 버튼 자리 안 바뀌게)
        stFit(); stLand.addEventListener('change', stFit);
        window.addEventListener('hashchange', closeStatus, { once: true });     // 다른 메뉴로 가면 닫음
    }
    function closeStatus(e) {
        flushLook();
        if (ONLY_STATUS && !(e && e.type === 'hashchange') && location.hash === '#status' && window.goBackCat) { window.goBackCat('minjung'); return; }   // Status 카테고리: 닫으면 들어오기 전 화면 (처음 연 거면 김민정 방)
        const box = document.getElementById('mj-status');
        if (box) box.remove();
        document.documentElement.classList.remove('mj-status-open');
        stLand.removeEventListener('change', stFit); stFit(true);
        if (window.SessBar) SessBar.reload();   // Status 에서 같이 하기를 시작·끝냈으면 메인 타이머도 (사본에서 바로)
        if (EMBED && box && !Object.keys(wins).length && !(e && (e.type === 'hashchange' || e.type === 'swap'))) embedClose();   // 다른 화면으로 갈 때는 그대로 두고
    }
    function homeMenu() {
        const k = lay();
        const items = [
            { label: `Move / resize · ${k === 'pc' ? 'PC' : 'Mobile'}`, run: startEdit },
            { label: 'Change image', run: chooseHomeImg },
        ];
        if (S().home.img) items.push({ label: 'Default image', run: () => save('Status 스티커 기본 그림', d => { delete d.settings.home.img; }) });
        items.push({ label: 'Default position & size', run: () => save('Status 스티커 위치 기본 (' + k + ')', d => { d.settings.home[k] = Object.assign({}, DEFAULT_HOME[k]); }) });
        items.push({ label: 'Cancel', cls: 'ghost' });
        sheet('Status sticker', 'Tap it to open Status.', items);
    }
    // 그림 고르기: 내 스티커 모음에서 또는 새로 올리기 (새로 올린 그림은 모음에도 들어가서 나중에 다시 쓸 수 있음)
    function chooseHomeImg() {
        if (!window.ghdb.hasToken()) { mjAlert('저장하려면 오른쪽 위 자물쇠에 GitHub 토큰을 넣어 주세요.'); return; }
        const lib = stickerLib();
        const upload = () => pickFile(async f => {
            try {
                toast('uploading…');
                const { path, sha } = await uploadImage(f, 'stickers', 800, 'image/png');
                const files = {}; files[path] = sha;
                save('Status 스티커 그림', d => {
                    d.settings.home.img = path;
                    d.settings.sticker_lib = [...new Set((d.settings.sticker_lib || []).concat(path))];
                }, files);
            } catch (e) { mjAlert('그림을 올리지 못했어요.\n' + (e.message || e)); }
        });
        if (!lib.length) return upload();
        const old = game.querySelector('.mj-ask'); if (old) old.remove();
        const box = document.createElement('div');
        box.className = 'mj-ask';
        box.innerHTML = `<div class="mj-ask-card"><div class="mj-ask-t">Status image</div><div class="mj-ask-s">My stickers (shared with Diary)</div>
            <div class="mj-stk-lib">${lib.map(p => `<button data-p="${esc(p)}">${imgTag(p)}</button>`).join('')}</div>
            <div class="mj-ask-list"><button class="main" data-up="1">Upload new</button><button class="ghost">Cancel</button></div></div>`;
        game.appendChild(box);
        box.addEventListener('click', e => {
            const b = e.target.closest('[data-p]'), up = e.target.closest('[data-up]');
            if (!b && !up && !e.target.closest('.ghost') && e.target.closest('.mj-ask-card')) return;
            box.remove();
            if (b) { const p = b.dataset.p; save('Status 스티커 그림', d => { d.settings.home.img = p; }); }
            if (up) upload();
        });
    }

    // 내 스티커 모음 = settings.sticker_lib (다이어리 스티커 서랍과 같이 씀) + 방에 붙인 것
    function stickerLib() {
        return [...new Set((S().sticker_lib || []).concat(S().stickers.pc.map(t => t.img), S().stickers.mobile.map(t => t.img)))].filter(Boolean);
    }
    function addSticker() {
        if (!window.ghdb.hasToken()) { mjAlert('저장하려면 오른쪽 위 자물쇠에 GitHub 토큰을 넣어 주세요.'); return; }
        const lib = stickerLib();
        if (!lib.length) return uploadSticker();
        const old = game.querySelector('.mj-ask'); if (old) old.remove();
        const box = document.createElement('div');
        box.className = 'mj-ask';
        box.innerHTML = `<div class="mj-ask-card"><div class="mj-ask-t">Sticker</div><div class="mj-ask-s">My stickers (shared with Diary)</div>
            <div class="mj-stk-lib">${lib.map(p => `<button data-p="${esc(p)}">${imgTag(p)}</button>`).join('')}</div>
            <div class="mj-ask-list"><button class="main" data-up="1">Upload new</button><button class="ghost">Cancel</button></div></div>`;
        game.appendChild(box);
        box.addEventListener('click', e => {
            const b = e.target.closest('[data-p]'), up = e.target.closest('[data-up]');
            if (!b && !up && !e.target.closest('.ghost') && e.target.closest('.mj-ask-card')) return;
            box.remove();
            if (b) { if (!edit) startEdit(); edit.stickers.push({ id: uid('st'), img: b.dataset.p, x: 50, y: 40, w: 28 }); drawStickers(); }
            if (up) uploadSticker();
        });
    }
    function uploadSticker() {
        pickFile(async f => {
            try {
                toast('uploading…');
                const { path, sha } = await uploadImage(f, 'stickers', 800, 'image/png');
                if (!edit) startEdit();
                edit.files[path] = sha;
                edit.stickers.push({ id: uid('st'), img: path, x: 50, y: 40, w: 28 });
                drawStickers();
            } catch (e) { mjAlert('스티커를 올리지 못했어요.\n' + (e.message || e)); }
        });
    }
    // 끌기: 캐릭터는 좌우만, 스티커는 어디든. 모서리 점은 크기
    function editDown(e) {
        if (e.target.closest('.mj-edit-bar, .mj-ask')) return;
        const r = $('mj-scene').getBoundingClientRect();
        const del = e.target.closest('[data-sdel]');
        const stkEl = e.target.closest('.mj-stk');
        const homeEl = e.target.closest('.mj-home');
        if (del && stkEl) { edit.stickers = edit.stickers.filter(t => t.id !== stkEl.dataset.id); drawStickers(); return; }
        let move;
        if (homeEl) {
            const t = edit.home, sx = e.clientX, sy = e.clientY, o = Object.assign({}, t);
            if (e.target.closest('[data-rz]')) move = ev => { t.w = Math.max(3, Math.min(60, o.w + (ev.clientX - sx) / r.width * 200)); homeEl.style.width = t.w + '%'; };
            else move = ev => {
                t.x = Math.max(0, Math.min(100, o.x + (ev.clientX - sx) / r.width * 100));
                t.y = Math.max(0, Math.min(100, o.y + (ev.clientY - sy) / r.height * 100));
                homeEl.style.left = t.x + '%'; homeEl.style.top = t.y + '%';
            };
        } else if (stkEl) {
            const t = edit.stickers.find(x => x.id === stkEl.dataset.id);
            const sx = e.clientX, sy = e.clientY, o = Object.assign({}, t);
            if (e.target.closest('[data-rz]')) move = ev => { t.w = Math.max(5, Math.min(100, o.w + (ev.clientX - sx) / r.width * 200)); stkEl.style.width = t.w + '%'; };
            else move = ev => {
                t.x = Math.max(0, Math.min(100, o.x + (ev.clientX - sx) / r.width * 100));
                t.y = Math.max(0, Math.min(100, o.y + (ev.clientY - sy) / r.height * 100));
                stkEl.style.left = t.x + '%'; stkEl.style.top = t.y + '%';
            };
        } else if (e.target.closest('.mj-char') && !bgOff()) {
            const sx = e.clientX, ox = edit.char.x;
            move = ev => { edit.char.x = Math.max(0, Math.min(100, ox + (ev.clientX - sx) / r.width * 100)); drawChar(); };
        }
        if (!move) return;
        e.preventDefault();
        const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
        window.addEventListener('pointercancel', up);
    }

    /* ---- 캐릭터 그림 바꾸기 (배경이 투명한 PNG 추천) ---- */
    async function changeChar(file) {
        if (!window.ghdb.hasToken()) { mjAlert('저장하려면 오른쪽 위 자물쇠에 GitHub 토큰을 넣어 주세요.'); return; }
        try {
            toast('uploading…');
            const { path, sha } = await uploadImage(file, 'character', 1600, 'image/png');
            const old = S().character, files = {}; files[path] = sha;
            if (old && old.startsWith(IMG_DIR)) files[old] = null;
            save('캐릭터 그림', d => { d.settings.character = path; }, files);
        } catch (e) { mjAlert('그림을 올리지 못했어요.\n' + (e.message || e)); }
    }
    /* ---- 배경 목록 (Backgrounds 창) ---- */
    async function setBgImage(i, which, file) {
        if (!window.ghdb.hasToken()) { mjAlert('저장하려면 오른쪽 위 자물쇠에 GitHub 토큰을 넣어 주세요.'); return; }
        try {
            toast('uploading…');
            const { path, sha } = await uploadImage(file, 'room', 2000, 'image/jpeg');
            const files = {}; files[path] = sha;
            const list = bgList();
            if (i < 0) {
                save('배경 추가', d => { d.settings.backgrounds.push({ id: uid('bg'), mobile: path, pc: path }); }, files);
                return;
            }
            const id = list[i].id, old = list[i][which];
            const usedElsewhere = list.some((b, j) => ['mobile', 'pc'].some(w => !(j === i && w === which) && b[w] === old));
            if (old && old.startsWith(IMG_DIR) && !usedElsewhere) files[old] = null;
            save('배경 ' + which, d => { const b = d.settings.backgrounds.find(x => x.id === id); if (b) b[which] = path; }, files);
        } catch (e) { mjAlert('배경을 올리지 못했어요.\n' + (e.message || e)); }
    }
    async function delBg(i) {
        const list = bgList();
        if (list.length <= 1) { mjAlert('배경은 하나는 남겨 둬야 해요.'); return; }
        if (!await mjConfirm('이 배경을 지울까요?', 'Delete')) return;
        const b = list[i], files = {};
        [b.mobile, b.pc].forEach(p => {
            if (p && p.startsWith(IMG_DIR) && !list.some((x, j) => j !== i && (x.mobile === p || x.pc === p))) files[p] = null;
        });
        if (bgIdx >= i) bgIdx = Math.max(0, bgIdx - 1);
        save('배경 삭제', d => { d.settings.backgrounds = d.settings.backgrounds.filter(x => x.id !== b.id); }, files);
    }

    function drawDate() {
        const el = $('mj-date');
        if (!el) return;
        el.textContent = dayTitle(todayKey());
    }
    // 지금 HP: 마지막 기록 뒤로 해가 떴으면 5 (자고 일어남)
    function hpNow() {
        const hp = db.hp.slice().sort(byNewest)[0];
        if (!hp) return 5;
        let pl = null; try { pl = sion.cfg && sion.cfg.place; } catch (e) {}
        const at = new Date((hp.date || '') + 'T' + (hp.time || '00:00')).getTime();
        return at < lastSunrise(pl && pl.lat || 35.1, pl && pl.lon || 129) ? 5 : hp.v;
    }
    let shownLine = null, typer = 0;
    function drawScreen() {
        drawDate();
        applyRoom();
        $('mj-hp').innerHTML = hearts(hpNow());
        const qt = todayKey(), qs = db.quests.filter(q => qDue(q, qt)), qd = qs.filter(q => qDone(qt, q.id)).length;
        $('mj-quest').innerHTML = `<span class="mj-ico">${ICON.quest}</span><span class="n">${qd}/${qs.length}</span>${qs.length && qd === qs.length ? '<span class="clr">clear</span>' : ''}`;
        $('mj-quest').classList.toggle('done', !!qs.length && qd === qs.length);
        drawSionBtn();
        drawNoti();
        const line = db.lines.slice().sort(byNewest)[0];
        const text = line ? line.text : '…';
        if (text !== shownLine) {
            shownLine = text;
            const say = $('mj-say');
            clearInterval(typer);
            let i = 0;
            say.textContent = '';
            typer = setInterval(() => {
                if (!say.isConnected) return clearInterval(typer);
                i++; say.textContent = text.slice(0, i);
                if (i >= text.length) clearInterval(typer);
            }, 38);
        }
    }
    $('mj-hp').addEventListener('click', () => openWin('hp'));
    $('mj-quest').addEventListener('click', () => openWin('quest'));
    // 왼쪽 위 날짜 = 카테고리 메뉴 (게임 화면이라 ☰ 이 없어서)
    { const d = $('mj-date'); d.setAttribute('role', 'button'); d.tabIndex = 0; d.title = '메뉴';
      const go = () => { if (window.openSide) window.openSide(); };
      d.setAttribute('aria-label', '카테고리 메뉴');
      d.addEventListener('click', go); d.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }); }
    $('mj-sion').addEventListener('click', () => goMessage());                           // 하트 = 메시지 (#message)
    $('mj-talk').addEventListener('click', () => { if (!edit) goTalk(); });             // 고양이 = 시온이랑 대화 (#talk)
    $('mj-home').addEventListener('click', () => { if (!edit) openStatus(); });
    $('mj-noti').addEventListener('click', e => { e.stopPropagation(); if (root.querySelector('.mj-noti-panel')) notiClose(); else notiOpen(); });

    /* ---------------- 퀘스트 ---------------- */
    const qDone = (date, id) => !!(db.quest_log[date] || {})[id];
    const dayDiff = (a, b) => Math.round((new Date(b + 'T00:00') - new Date(a + 'T00:00')) / 864e5);
    function qLastBefore(id, date) {          // date 전날까지 중 마지막으로 한 날
        return Object.keys(db.quest_log).filter(k => k < date && db.quest_log[k][id]).sort().pop() || '';
    }
    function qDue(q, date) {
        if (q.kind !== 'repeat') return true;
        if (qDone(date, q.id)) return true;
        if (q.mode === 'week') return (q.days || []).includes(new Date(date + 'T00:00').getDay());
        const last = qLastBefore(q.id, date);
        return !last || dayDiff(last, date) >= (q.every || 1);
    }
    function qWhen(q, date) {                  // 다음에 할 때까지
        if (q.mode === 'week') {
            for (let n = 1; n <= 7; n++) if ((q.days || []).includes((new Date(date + 'T00:00').getDay() + n) % 7)) return n === 1 ? 'tomorrow' : 'D-' + n;
            return '';
        }
        const last = qLastBefore(q.id, date) || (qDone(date, q.id) ? date : '');
        const left = (q.every || 1) - (last ? dayDiff(last, date) : 0);
        return left <= 1 ? 'tomorrow' : 'D-' + left;
    }
    const qRule = q => q.mode === 'week' ? (q.days || []).slice().sort().map(d => DOW_KO[d]).join('·') : (q.every || 1) + '일마다';
    function toggleQuest(st, id) {
        const q = db.quests.find(x => x.id === id); if (!q) return;
        const date = st.date, on = !qDone(date, id), time = hmOf(new Date());
        save('퀘스트 ' + (on ? '완료 ' : '취소 ') + date + ' ' + q.title, d => {
            d.quest_log[date] = d.quest_log[date] || {};
            if (on) d.quest_log[date][id] = time; else delete d.quest_log[date][id];
            if (!Object.keys(d.quest_log[date]).length) delete d.quest_log[date];
        });
    }
    function questView(st) {
        const daily = st.tab === 'Daily';
        if (st.qedit) return questEdit(st, daily);
        const date = st.date;
        let list = db.quests.filter(q => (q.kind === 'repeat') !== daily);
        if (daily && st.sub !== 'all') list = list.filter(q => (q.slot || 'etc') === st.sub);
        const due = daily ? list : list.filter(q => qDue(q, date));
        const done = due.filter(q => qDone(date, q.id)).length;
        const pct = due.length ? Math.round(done / due.length * 100) : 0;
        const row = q => {
            const ok = qDone(date, q.id), isDue = qDue(q, date);
            return `
                <button class="mj-q ${ok ? 'ok' : ''} ${isDue ? '' : 'rest'}" data-act="q-toggle" data-id="${q.id}">
                    <span class="box">${ok ? '✓' : ''}</span>
                    <span class="tt">${esc(q.title)}</span>
                    ${!daily ? `<span class="rule">${qRule(q)}</span><span class="when">${ok ? (db.quest_log[date][q.id] || '') : isDue ? 'today' : qWhen(q, date)}</span>` : (ok ? `<span class="when">${db.quest_log[date][q.id]}</span>` : '')}
                </button>`;
        };
        let body = '';
        if (daily && st.sub === 'all') {
            body = QSLOTS.map(([k, l]) => { const g = list.filter(q => (q.slot || 'etc') === k); return g.length ? `<div class="mj-log-day">${l}</div>` + g.map(row).join('') : ''; }).join('');
        } else if (daily) body = list.map(row).join('');
        else body = due.map(row).join('') + (list.length > due.length ? `<div class="mj-log-day">later</div>` + list.filter(q => !qDue(q, date)).map(row).join('') : '');
        return `
            ${daily ? `<div class="mj-subs">${[['all', 'All']].concat(QSLOTS).map(([k, l]) => `<button class="${st.sub === k ? 'on' : ''}" data-act="sub" data-v="${k}">${l}</button>`).join('')}</div>` : ''}
            <div class="mj-day">
                <button data-act="day" data-v="-1">‹</button>
                <input type="date" data-day value="${date}">
                <button data-act="day" data-v="1">›</button>
                <button class="today" data-act="day" data-v="0">Today</button>
            </div>
            <div class="mj-qbar"><span class="fill" style="width:${pct}%"></span></div>
            <div class="mj-qstat">${done}/${due.length}${due.length && done === due.length ? ' · clear ♡' : ''}<button class="mj-link" data-act="q-edit">edit</button></div>
            <div class="mj-log">${body || empty('퀘스트가 없어요.')}</div>`;
    }
    function questEdit(st, daily) {
        const list = db.quests.filter(q => (q.kind === 'repeat') !== daily);
        return `
            <div class="mj-sec">${daily ? 'Daily' : 'Weekly'} quests</div>
            <div class="mj-pf-edit mj-qe">${list.map(q => qeRow(q, daily)).join('')}</div>
            <button class="mj-add" data-act="q-add">+ quest</button>
            <div class="mj-btns"><span class="sp"></span><button class="mj-btn ghost" data-act="q-cancel">Cancel</button><button class="mj-btn" data-act="q-save">Save</button></div>`;
    }
    const qeRow = (q, daily) => `
        <div class="mj-qe-row" data-id="${esc(q.id || '')}">
            <div class="top">
                <input data-k="title" value="${esc(q.title || '')}" placeholder="quest">
                <div class="mj-pf-tools"><button data-act="pup">▲</button><button data-act="pdown">▼</button><button data-act="q-del">✕</button></div>
            </div>
            ${daily
                ? `<div class="mj-chips" data-single="slot">${QSLOTS.map(([k, l]) => `<button class="mj-chip ${(q.slot || 'morning') === k ? 'on' : ''}" data-act="chip" data-v="${k}">${l}</button>`).join('')}</div>`
                : `<div class="rep">
                    <div class="mj-chips" data-single="mode">
                        <button class="mj-chip ${q.mode !== 'week' ? 'on' : ''}" data-act="chip" data-v="every">every</button>
                        <button class="mj-chip ${q.mode === 'week' ? 'on' : ''}" data-act="chip" data-v="week">weekday</button>
                    </div>
                    <label class="every"><input data-k="every" type="number" min="1" max="60" value="${q.every || 3}" inputmode="numeric">일마다</label>
                    <div class="mj-chips days" data-multi="days">${DOW_KO.map((d, i) => `<button class="mj-chip ${(q.days || []).includes(i) ? 'on' : ''}" data-act="chip" data-v="${i}">${d}</button>`).join('')}</div>
                </div>`}
        </div>`;
    function saveQuests(id, el, st) {
        const daily = st.tab === 'Daily';
        const rows = [...el.querySelectorAll('.mj-qe-row')].map(r => {
            const title = r.querySelector('[data-k=title]').value.trim(); if (!title) return null;
            const q = { id: r.dataset.id || uid('q'), kind: daily ? 'daily' : 'repeat', title };
            const pick = sel => { const c = r.querySelector(`[data-single=${sel}] .mj-chip.on`); return c ? c.dataset.v : ''; };
            if (daily) q.slot = pick('slot') || 'morning';
            else {
                q.mode = pick('mode') === 'week' ? 'week' : 'every';
                if (q.mode === 'week') q.days = [...r.querySelectorAll('[data-multi=days] .mj-chip.on')].map(c => Number(c.dataset.v));
                else q.every = Math.max(1, Number(r.querySelector('[data-k=every]').value) || 1);
            }
            return q;
        }).filter(Boolean);
        st.qedit = false;
        save((daily ? 'Daily' : 'Weekly') + ' 퀘스트 수정', d => {
            const others = d.quests.filter(q => (q.kind === 'repeat') === daily);
            d.quests = daily ? rows.concat(others) : others.concat(rows);
        });
    }
    $('mj-dialog').addEventListener('click', () => openWin('lines'));

    // 아래 메뉴(모바일) + 바탕화면 아이콘(PC)
    function drawMenus() {
        $('mj-nav').innerHTML = NAV.map(n => `<button data-nav="${n.id}"><span class="mj-ico">${iconHtml(n.id)}</span><span>${n.title}</span></button>`).join('');
        $('mj-icons').innerHTML = NAV.map(n => `<button class="mj-file" data-nav="${n.id}"><span class="mj-ico">${iconHtml(n.id)}</span><span class="mj-file-name">${n.title}</span></button>`).join('');
    }
    root.addEventListener('click', e => {
        const b = e.target.closest('[data-nav]');
        if (!b) return;
        const n = NAV.find(x => x.id === b.dataset.nav);
        if (!n.pick) { closePick(); openWin(n.id); return; }
        const items = n.pick === 'soon'
            ? [{ icon: iconHtml('library'), label: 'Library', run: () => openWin('library') },
               { icon: iconHtml('bang'), label: 'AI', run: () => goCat('ai') }]   // BANG 은 토끼굴 → AI 로 옮김
                .concat(SOON.map(([k, l]) => ({ icon: ICON[k], label: l, run: () => toast(l + ' · Coming soon ♡') })))
            : n.pick.map(([k, l]) => ({ icon: iconHtml(k), label: l, run: () => openWin(k) }));
        showPick(b, items, n.title);
    });

    /* 작은 고르기 팝업: 누른 아이콘 바로 위(모바일)·옆(PC)에 뜨고, 바깥을 누르면 닫힘 */
    let pickEl = null;
    function closePick() { if (pickEl) { const el = pickEl; pickEl = null; el.style.pointerEvents = 'none'; if (window.PourFx) PourFx.close(el.querySelector('.mj-pick'), () => el.remove()); else el.remove(); } }   // 닫을 땐 누른 자리로 되돌아감
    function showPick(anchor, items, title) {
        const same = pickEl && pickEl.dataset.for === (title || '');
        closePick();
        if (same) return;                       // 같은 아이콘을 다시 누르면 닫기만
        pickEl = document.createElement('div');
        pickEl.className = 'mj-pick-bg';
        pickEl.dataset.for = title || '';
        const isRe = items.some(it => it.react != null);   // 말풍선 공감 메뉴: 카톡처럼 작고 하얗게
        if (isRe) pickEl.classList.add('re');
        if (anchor.closest('.mj-win-sion')) { pickEl.style.setProperty('--kk-font', getComputedStyle(anchor).fontFamily); pickEl.classList.add('chat'); }   // 채팅방 메뉴도 채팅방 글꼴
        else if (anchor.closest('.mj-win-food, .mj-win-state, .mj-win-sion, .mj-win-bang')) pickEl.classList.add('dark');   // 블랙·핑크 창에서는 어둡게
        pickEl.innerHTML = `<div class="mj-pick">${title ? `<div class="mj-pick-title">${title}</div>` : ''}${items.map((it, i) => it.react != null
            ? `<div class="mj-react" data-i="${i}">${REACTS.concat(it.react && !REACTS.includes(it.react) ? [it.react] : []).map(e => `<button type="button" data-e="${esc(e)}" aria-pressed="${e === it.react}" aria-label="${esc(e)}">${emoImg(e)}</button>`).join('')}<button type="button" class="mj-re-plus" data-eplus aria-label="내 이모티콘으로"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button></div>
               <form class="mj-re-own" data-i="${i}" hidden><input type="text" enterkeyhint="done" autocomplete="off" aria-label="이모티콘" placeholder="🙂 키보드에서 이모티콘 골라요"><button type="submit">달기</button></form>`
            : `<button class="${it.small ? 'small' : ''}${it.cls ? ' ' + it.cls : ''}" data-i="${i}">${it.icon ? `<span class="mj-ico">${it.icon}</span>` : ''}<span>${it.label}</span></button>`).join('')}</div>`;
        root.appendChild(pickEl);
        const box = pickEl.querySelector('.mj-pick'), a = anchor.getBoundingClientRect(), r = { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
        const bw = box.offsetWidth, bh = box.offsetHeight;
        let left, top;
        if (anchor.closest('.mj-icons')) { left = a.left - r.left - bw - 8; top = a.top - r.top; }                       // PC: 아이콘 왼쪽
        else if (anchor.closest('.mj-nav')) { left = a.left - r.left + a.width / 2 - bw / 2; top = a.top - r.top - bh - 6; }   // 모바일: 아이콘 바로 위
        else if (isRe) {   // 말풍선을 가리지 않게: 위에 자리 있으면 위, 없으면 아래
            left = anchor.closest('.sn-row.you') ? a.left : a.right - bw;
            top = a.top - bh - 6 > 6 ? a.top - bh - 6 : a.bottom + 6;
        }
        else { left = a.right - r.left - bw; top = a.bottom - r.top + 4; }                                                // 창 안 + 버튼: 아래
        left = Math.max(6, Math.min(left, r.width - bw - 6));
        top = Math.max(6, Math.min(top, r.height - bh - 6));
        box.style.left = left + 'px'; box.style.top = top + 'px';
        if (window.PourFx) PourFx.open(box, isRe ? (anchor.querySelector('.sn-b, .sn-img') || anchor) : anchor);   // 누른 버튼·말풍선에서 흘러나오듯 (버튼은 그대로)
        // + : 내 폰 키보드 이모티콘으로 (첫 글자 하나만 · 이모티콘을 누르면 바로 달림)
        const own = pickEl.querySelector('.mj-re-own');
        if (own) {
            const go = v => { v = firstEmo(v); if (!v) return; const it = items[Number(own.dataset.i)]; closePick(); it.run(v); };
            own.addEventListener('submit', e => { e.preventDefault(); go(own.querySelector('input').value); });
            own.addEventListener('input', e => { if (!e.isComposing && /\p{Extended_Pictographic}/u.test(firstEmo(e.target.value))) go(e.target.value); });
        }
        pickEl.addEventListener('click', e => {
            if (e.target.closest('[data-eplus]')) { own.hidden = false; pickEl.querySelector('.mj-react').hidden = true; own.querySelector('input').focus(); return; }
            if (e.target.closest('.mj-re-own')) return;
            const btn = e.target.closest('[data-i]'), emo = e.target.closest('[data-e]');
            if (btn && btn.classList.contains('mj-react') && !emo) return;   // 이모티콘 사이 빈칸
            closePick();
            const it = btn && items[Number(btn.dataset.i)]; if (it && it.run) it.run(emo ? emo.dataset.e : undefined);
        });
    }

    function toast(msg) {
        const t = $('mj-toast');
        t.textContent = msg; t.classList.add('on');
        clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 1600);
    }

    /* ---------------- 창 ---------------- */
    function newState(id) {
        const ti = id === 'bang' && window.__bangTabInit; if (id === 'bang') window.__bangTabInit = null;   // 인스타 설정 → AI › Setting › Insta 처럼 바로 그 탭
        const st = { tab: tabsOf(id) ? (ti && tabsOf(id).includes(ti) ? ti : tabsOf(id)[0]) : null, date: todayKey(), form: null };
        if (id === 'daily' || id === 'quest') st.sub = 'all';
        if (id === 'hp' || id === 'lines') st.form = {};
        return st;
    }
    function openWin(id) {
        if (!WIN[id]) return;
        closePick();
        if (wins[id]) { focusWin(id); return; }
        const el = document.createElement('div');
        el.className = 'mj-win mj-win-' + id;
        el.dataset.win = id;
        wins[id] = { el, st: newState(id) };
        layer.appendChild(el);
        if (isPC()) {
            // 한쪽에 쌓이지 않게 창마다 화면 여기저기 자리를 정해 둠 (가로·세로 비율)
            const w = Math.min(WIN[id].w, window.innerWidth - 40);
            el.style.width = w + 'px';
        }
        bindWin(id);
        renderWin(id);
        if (isPC()) placeWin(id);
        focusWin(id);
        if (id === 'diary') loadTodos();
    }
    function placeWin(id) {
        const el = wins[id].el;
        const [fx, fy] = SPOT[id] || [Math.random(), Math.random()];
        const j = (opened++ % 3) * 14;
        const top0 = Math.max(0, root.getBoundingClientRect().top) + 46;        // 날짜·하트 아래부터
        const roomX = Math.max(0, window.innerWidth - el.offsetWidth - 130);   // 오른쪽 폴더 아이콘 자리는 비움
        const roomY = Math.max(0, window.innerHeight - top0 - el.offsetHeight - 16);
        el.style.left = Math.round(16 + fx * roomX + (fx > .5 ? -j : j)) + 'px';
        el.style.top = Math.round(top0 + fy * roomY + (fy > .5 ? -j : j)) + 'px';
    }
    function closeWin(id) { const w = wins[id]; if (!w) return; w.el.remove(); delete wins[id]; if (EMBED && !Object.keys(wins).length && !document.getElementById('mj-status')) embedClose(); }
    function focusWin(id) {
        const w = wins[id]; if (!w) return;
        w.el.style.zIndex = ++zTop;
        Object.keys(wins).forEach(k => wins[k].el.classList.toggle('front', k === id));
    }
    function listEditView(id) {
        if (id === 'state') return `
            <div class="mj-sec">Symptom tags</div>
            <div class="mj-pf-edit mj-le" data-list="symptom">${db.symptom_tags.map(t => leRow(id, { key: t, label: t })).join('')}</div>
            <button class="mj-add" data-act="le-add" data-v="symptom">+ add</button>
            <div class="mj-sec" style="margin-top:14px">Mood</div>
            <div class="mj-pf-edit mj-le" data-list="mood">${S().mood_list.map(r => leRow(id, r, true)).join('')}</div>
            <button class="mj-add" data-act="le-add" data-v="mood">+ add</button>
            <div class="mj-btns"><span class="sp"></span><button class="mj-btn ghost" data-act="le-cancel">Cancel</button><button class="mj-btn" data-act="le-save">Save</button></div>`;
        const rows = id === 'library' ? S().lib_types : id === 'food' ? S().med_list : S().beauty_slots;
        const name = id === 'library' ? 'Library' : id === 'food' ? 'Medicine' : 'Beauty';
        return `
            <div class="mj-sec">${name} list</div>
            <div class="mj-pf-edit mj-le">${rows.map(r => leRow(id, r)).join('')}</div>
            <button class="mj-add" data-act="le-add">+ add</button>
            <div class="mj-btns"><span class="sp"></span><button class="mj-btn ghost" data-act="le-cancel">Cancel</button><button class="mj-btn" data-act="le-save">Save</button></div>`;
    }
    const leRow = (id, r, mood) => `
        <div class="mj-pf-row mj-le-row${mood ? ' mood' : ''}" data-key="${esc(r.key || '')}">
            ${mood ? `<input data-k="emoji" class="emo-in" value="${esc(r.emoji || '')}" maxlength="4">` : ''}
            <input data-k="label" value="${esc(r.label || '')}">
            ${id === 'daily' ? `<label class="tabchk"><input type="checkbox" data-k="tab" ${r.tab !== false ? 'checked' : ''}>tab</label>` : '<span></span>'}
            <div class="mj-pf-tools"><button data-act="pup">▲</button><button data-act="pdown">▼</button><button data-act="le-del">✕</button></div>
        </div>`;
    async function saveListEdit(id, el) {
        if (id === 'state') {
            const read = sel => [...el.querySelectorAll(`.mj-le[data-list=${sel}] .mj-le-row`)];
            const tags = [...new Set(read('symptom').map(r => r.querySelector('[data-k=label]').value.trim()).filter(Boolean))];
            const moods = read('mood').map(r => ({ key: r.dataset.key || uid('m'), emoji: r.querySelector('[data-k=emoji]').value.trim(), label: r.querySelector('[data-k=label]').value.trim() })).filter(m => m.label);
            if (!moods.length) { mjAlert('Mood는 하나는 남겨 둬야 해요.'); return; }
            wins[id].st.listedit = false;
            save('Symptom·Mood 목록 수정', d => { d.symptom_tags = tags; d.settings.mood_list = moods; });
            return;
        }
        const rows = [...el.querySelectorAll('.mj-le-row')].map(r => ({
            key: r.dataset.key || uid('c'), label: r.querySelector('[data-k=label]').value.trim(),
            tab: r.querySelector('[data-k=tab]') ? r.querySelector('[data-k=tab]').checked : undefined
        })).filter(r => r.label);
        if (!rows.length) { mjAlert('하나는 남겨 둬야 해요.'); return; }
        const list = id === 'library' ? 'lib_types' : id === 'food' ? 'med_list' : 'beauty_slots';
        if (list === 'med_list') rows.forEach(r => { r.key = r.label; });                 // 약은 이름 그대로 기록에 남김
        const records = id === 'library' ? db.library : id === 'food' ? [] : db.beauty, field = id === 'library' ? 'type' : 'slot';
        const gone = S()[list].filter(o => !rows.some(r => r.key === o.key) && records.some(x => x[field] === o.key));
        if (gone.length && !await mjConfirm(gone.map(o => o.label).join(', ') + ' 에 쓴 기록은 지워지지 않고 All에서 계속 보여요. 저장할까요?', 'Save')) return;
        wins[id].st.listedit = false;
        if (id !== 'food') wins[id].st.tab = tabsOf(id)[0];
        if (id === 'daily') wins[id].st.sub = 'all';
        save((id === 'library' ? 'Library' : id === 'food' ? 'Medicine' : 'Beauty') + ' 목록 수정', d => {
            d.settings[list] = rows.map(r => { const o = { key: r.key, label: r.label }; if (list === 'beauty_slots') o.tab = r.tab; return o; });
            if (list === 'beauty_slots') rows.forEach(r => { if (!Array.isArray(d.beauty_steps[r.key])) d.beauty_steps[r.key] = []; });
        });
    }
    function kbHold(scope) {   // 다시 그리기 전: 입력칸에 커서가 있으면 숨은 칸으로 잠깐 옮김 → 폰 키보드가 안 내려감 (카톡처럼 이어 보내기)
      const a = document.activeElement;
      if (!a || !scope || !scope.contains(a) || a.tagName !== 'TEXTAREA') return false;
      let k = document.getElementById('kb-hold');
      if (!k) { k = document.createElement('textarea'); k.id = 'kb-hold'; k.tabIndex = -1; k.setAttribute('aria-hidden', 'true'); k.style.cssText = 'position:fixed;left:0;bottom:0;width:1px;height:1px;opacity:0;font-size:16px;border:0;padding:0;margin:0;resize:none;pointer-events:none'; document.body.appendChild(k); }
      k.focus({ preventScroll: true });
      return true;
    }
    function kbBack(t) { if (!t) return; t.focus(); const n = t.value.length; try { t.setSelectionRange(n, n); } catch (e) {} }   // 그냥 focus: 폰이 입력칸을 키보드 위로 다시 올려 줌
    // 메시지 창: 입력칸에 커서가 있으면 입력칸(.sn-bar)은 그대로 두고 나머지만 바꿔 끼움 (대화 창처럼 · 키보드·스크롤이 안 튐)
    // 다시 그리기: 안 바뀐 줄은 그대로 두고 바뀐 부분만 갈아끼움 (그림이 다시 불러와지며 깜빡이지 않게) · 대화(status.js)에도 같은 것
    function morph(el, html) {
        const tp = el.ownerDocument.createElement('template'); tp.innerHTML = html;
        const nu = [...tp.content.childNodes], nh = nu.map(n => n.nodeType === 1 ? n.outerHTML : '#' + n.nodeType + n.textContent), old = [...el.childNodes];
        if (!old.length || old.some(n => n.__h == null)) { el.replaceChildren(...nu); nu.forEach((n, i) => { n.__h = nh[i]; }); return; }
        let a = 0; while (a < old.length && a < nu.length && old[a].__h === nh[a]) a++;
        let b = 0; while (b < old.length - a && b < nu.length - a && old[old.length - 1 - b].__h === nh[nu.length - 1 - b]) b++;
        const ref = old[old.length - b] || null;
        for (let i = a; i < old.length - b; i++) old[i].remove();
        for (let i = a; i < nu.length - b; i++) { nu[i].__h = nh[i]; el.insertBefore(nu[i], ref); }
    }
    // 통화 화면끼리: 통째로 갈아끼우지 않고 바뀐 칸만 (말 목록은 새 줄만 덧붙임) → 스크롤하는 손가락이 안 끊김
    function callPatch(w, html) {
        const oc = w.el.querySelector(':scope > .kk-callbody > .kk-call'); if (!oc) return false;
        const tp = document.createElement('template'); tp.innerHTML = html;
        const nc = tp.content.querySelector('.kk-call'); if (!nc) return false;
        const ok = [...oc.children], nk = [...nc.children];
        if (ok.length !== nk.length || ok.some((c, i) => c.className.split(' ')[0] !== nk[i].className.split(' ')[0] || c.tagName !== nk[i].tagName)) return false;
        ok.forEach((c, i) => {
            const n = nk[i];
            if (c.classList.contains('kk-lines')) { morph(c, n.innerHTML); return; }
            if (c.outerHTML !== n.outerHTML) c.replaceWith(n);
        });
        return true;
    }
    function sionPatch(w, html) {   // 대화 화면끼리: 입력칸(키보드) 그대로 · 말풍선 · 이모티콘 칸은 바뀐 것만
        const body = w.el.querySelector(':scope > .mj-win-body'), bar = body && body.querySelector(':scope > .sn-bar'), ta = bar && bar.querySelector('[data-sn=msg]');
        if (!ta) return false;
        const tp = document.createElement('template'); tp.innerHTML = html;
        const nb = tp.content.querySelector('.mj-win-body'), nbar = nb && nb.querySelector(':scope > .sn-bar');
        if (!nbar) return false;
        [...w.el.children].forEach(c => { if (c !== body) c.remove(); });
        [...tp.content.children].forEach(c => { if (c !== nb) w.el.insertBefore(c, body); });
        [...nb.attributes].forEach(x => { if (body.getAttribute(x.name) !== x.value) body.setAttribute(x.name, x.value); });
        const olds = [...body.children].filter(c => c !== bar), used = new Set();
        const out = [...nb.childNodes].filter(n => n.nodeType === 1).map(n => {
            if (n === nbar) return bar;
            const o = n.classList.length && olds.find(k => !used.has(k) && k.tagName === n.tagName && k.classList[0] === n.classList[0]);
            if (!o) return n;
            used.add(o);
            if (o.__h !== n.outerHTML) {
                [...o.attributes].forEach(x => { if (!n.hasAttribute(x.name)) o.removeAttribute(x.name); });
                [...n.attributes].forEach(x => { if (o.getAttribute(x.name) !== x.value) o.setAttribute(x.name, x.value); });
                morph(o, n.innerHTML); o.__h = n.outerHTML;
            }
            return o;
        });
        olds.forEach(o => { if (!used.has(o)) o.remove(); });
        [...body.childNodes].forEach(c => { if (c.nodeType !== 1) c.remove(); });
        let cur = body.firstChild;
        out.forEach(n => { if (n === cur) cur = cur.nextSibling; else body.insertBefore(n, cur); });
        ['.sn-send', '.kk-smile', '.kk-plus'].forEach(q => { const a = bar.querySelector(q), b = nbar.querySelector(q); if (a && b) { a.className = b.className; if (a.innerHTML !== b.innerHTML) a.innerHTML = b.innerHTML; } });
        const nv = nbar.querySelector('[data-sn=msg]'); if (nv && ta.value !== nv.value) ta.value = nv.value;
        return true;
    }
    function renderWin(id) {
        const w = wins[id]; if (!w) return;
        let kb = false;
        const def = WIN[id], st = w.st;
        const body = w.el.querySelector('.mj-win-body');
        const top = body ? body.scrollTop : 0;
        const tabsEl = w.el.querySelector('.mj-tabs'), tabsLeft = tabsEl ? tabsEl.scrollLeft : 0;
        const eg = w.el.querySelector('.emo-grid'), egTop = eg ? eg.scrollTop : 0, et = w.el.querySelector('.emo-tabs'), etLeft = et ? et.scrollLeft : 0;   // 이모티콘 칸: 다시 그려도 보던 자리
        const oldChat = w.el.querySelector('.sn-chat');   // 대화창: 아래에서 얼마나 떨어져 있었는지 기억 (다시 그려도 그 자리)
        st.chatFromBottom = oldChat ? oldChat.scrollHeight - oldChat.scrollTop - oldChat.clientHeight : null;
        const oldLines = w.el.querySelector('.kk-lines');   // 통화 중 말: 아래에서 얼마나 떨어져 보고 있었는지
        st.linesFromBottom = oldLines ? oldLines.scrollHeight - oldLines.scrollTop - oldLines.clientHeight : null;
        st.linesN = oldLines ? oldLines.querySelectorAll('p:not(.kk-dots):not(.kk-hear)').length : null;
        st.logTop = oldChat && oldChat.classList.contains('kk-log') ? oldChat.scrollTop : null;   // 통화 기록: 위에서부터 보던 자리
        if (st.logTop != null) { st.chatFromBottom = null; st.stick = true; }   // 통화 기록에서 대화로 돌아가면 대화는 맨 아래
        const tabs = tabsOf(id), canList = id === 'library' || id === 'daily' || id === 'food' || id === 'state';
        if (id === 'sion') w.el.classList.toggle('kk-themed', !!KT.theme);
        const html = id === 'sion' ? (st.view === 'call' || st.view === 'ring' ? `<div class="mj-win-body kk-callbody">${VIEW[id](st)}</div>` : `
            <div class="mj-win-head sn-head kk-head" data-drag${CAT && (!st.view || st.view === 'chat') ? ' data-act="sn-cat"' : ''}>
                <button class="kk-pill kk-back" data-act="sn-back" aria-label="뒤로">${KK.back}${!st.view || st.view === 'chat' ? `<span class="n">${(sion.data && sion.data.chat || []).length}</span>` : ''}</button>
                ${!st.view || st.view === 'chat' ? `<b class="kk-name"${CAT ? '' : ' data-act="sn-prof"'}>${esc(contact())}</b>`
                    : `<b class="kk-name">${esc(st.view === 'kset' ? '채팅방 설정' : st.view === 'cedit' ? '프로필 편집' : '')}</b>`}
                ${!st.view || st.view === 'chat' ? `<span class="kk-pill kk-r"><button data-act="sn-search" aria-label="검색">${KK.search}</button><button data-act="sn-contact" aria-label="전화">${KK.phone}</button><button data-act="sn-menu" aria-label="메뉴">${KK.menu}</button></span>`
                    : st.view === 'contact' ? '<span class="kk-pill kk-r kk-txt"><button data-act="call-edit">편집</button></span>' : '<span class="kk-r"></span>'}
            </div>
            <div class="mj-win-body">${VIEW[id](st)}</div>`) : `
            <div class="mj-win-head" data-drag>
                <button class="mj-badge" ${(id !== 'hp' && id !== 'lines') ? 'data-act="icon" title="아이콘 바꾸기"' : 'tabindex="-1"'}>${iconHtml(id)}</button>
                <div class="mj-title">${def.title}</div>
                <span class="mj-dots3"><i class="y"></i><button class="g${canList ? ' on' : ''}" ${canList ? 'data-act="listedit" title="목록 편집"' : 'tabindex="-1"'}></button></span>
                <button class="mj-x" data-act="close" aria-label="닫기">${X_SVG}</button>
            </div>
            ${tabs ? `<div class="mj-tabs">${tabs.map(t => `<button data-act="tab" data-v="${t}" class="${st.tab === t ? 'on' : ''}">${t}</button>`).join('')}
                <span class="sp"></span>${canAdd(id, st) ? `<button class="mj-plus" data-act="plus" aria-label="추가">${PLUS_SVG}</button>` : ''}</div>` : ''}
            <div class="mj-win-body">${st.listedit ? listEditView(id) : VIEW[id](st)}</div>`;
        if (!(id === 'sion' && ((st.view === 'call' && callPatch(w, html)) || sionPatch(w, html)))) { kb = id === 'sion' && kbHold(w.el); w.el.innerHTML = html; }
        w.el.querySelector('.mj-win-body').scrollTop = top;
        const nt = w.el.querySelector('.mj-tabs'); if (nt) nt.scrollLeft = tabsLeft;
        const ng = w.el.querySelector('.emo-grid'); if (ng) ng.scrollTop = egTop; const nt2 = w.el.querySelector('.emo-tabs'); if (nt2) nt2.scrollLeft = etLeft;
        if (id === 'sion') sionAfterRender(w);
        if (kb) kbBack(w.el.querySelector('[data-sn=msg]'));
    }
    // 탭 줄 오른쪽 + 버튼이 보이는 곳
    function canAdd(id, st) { return id === 'daily' && st.tab === 'Outfit' && !st.form && !st.listedit; }
    function plus(id, st, btn) {
        const fresh = () => renderWin(id);
        if (WIN[id].types) {
            if (st.tab !== 'All') { st.form = { type: st.tab.toLowerCase() }; fresh(); return; }
            showPick(btn, WIN[id].types.map(k => ({ label: label(COND_TYPES, k), run: () => { st.form = { type: k }; fresh(); } })));
            return;
        }
        if (id === 'daily' && st.tab === 'Outfit') { pickFile(f => { st.form = { file: f, preview: URL.createObjectURL(f) }; fresh(); }); return; }
        if (id === 'daily' && st.sub === 'all') {
            showPick(btn, beautySlots().map(([k, l]) => ({ label: l, run: () => { st.form = { slot: k }; fresh(); } })));
            return;
        }
        st.form = {}; fresh();
    }
    // 저장 뒤 다시 그림 (적고 있는 칸이 있는 창은 건드리지 않음)
    let bgSig = '';
    function redraw(fromServer) {
        if (!EMBED) {   // 메시지 · 대화만 볼 때는 방(배경 · 캐릭터 · 스티커 그림)을 아예 안 그림 → 그림도 안 받음
            const sig = JSON.stringify(bgList());
            if (sig !== bgSig) { bgSig = sig; drawBgs(); }
            drawScreen();
            drawMenus();
        }
        Object.keys(wins).forEach(id => {
            const st = wins[id].st;
            const typing = wins[id].el.contains(document.activeElement) || st.pedit || (st.form && st.form.id) ||
                (st.form && Object.keys(st.form).length && id !== 'hp' && id !== 'lines');
            if ((fromServer && typing) || ((id === 'diary' || id === 'library') && st.form) || st.qedit) return;   // 다이어리 쓰는 중엔 안 건드림
            renderWin(id);
        });
    }

    // 창 안 버튼들
    function bindWin(id) {
        const w = wins[id], el = w.el;
        el.addEventListener('pointerdown', () => focusWin(id));
        // 탭 줄: 마우스 휠(위아래)로도 좌우 이동, 마우스로 잡아 끌기
        el.addEventListener('wheel', e => {
            const t = e.target.closest('.mj-tabs');
            if (!t || t.scrollWidth <= t.clientWidth) return;
            t.scrollLeft += Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
            e.preventDefault();
        }, { passive: false });
        let tabDrag = null;
        el.addEventListener('pointerdown', e => {
            const t = e.target.closest('.mj-tabs');
            if (!t || e.pointerType !== 'mouse') return;
            tabDrag = { t, x: e.clientX, left: t.scrollLeft, moved: false };
        });
        window.addEventListener('pointermove', e => {
            if (!tabDrag) return;
            const dx = e.clientX - tabDrag.x;
            if (Math.abs(dx) > 4) tabDrag.moved = true;
            tabDrag.t.scrollLeft = tabDrag.left - dx;
        });
        window.addEventListener('pointerup', () => { if (tabDrag && tabDrag.moved) el.dataset.noclick = '1'; tabDrag = null; setTimeout(() => { delete el.dataset.noclick; }, 0); });
        // PC: 머리 부분 끌어서 옮기기
        el.addEventListener('pointerdown', e => {
            if (!isPC() || !e.target.closest('[data-drag]') || e.target.closest('button, select')) return;
            const r = el.getBoundingClientRect(), ox = e.clientX - r.left, oy = e.clientY - r.top;
            const move = ev => {
                el.style.left = Math.min(window.innerWidth - 60, Math.max(-r.width + 80, ev.clientX - ox)) + 'px';
                el.style.top = Math.min(window.innerHeight - 40, Math.max(0, ev.clientY - oy)) + 'px';
            };
            const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
            window.addEventListener('pointermove', move);
            window.addEventListener('pointerup', up);
            e.preventDefault();
        });
        if (id === 'sion' || id === 'diary') sionBind(w);
        if (id === 'bang') onLongPress(el, '.bg-log[data-lg], .bg-log[data-dk]', b => {   // Memory 하루 결산 · Log 지난 기억: 꾹 → 고치기 · 지우기
            el.dataset.noclick = '1'; setTimeout(() => { delete el.dataset.noclick; }, 400);
            showPick(b, [{ label: '고치기', run: () => bangLogEdit(b) }, { label: '지우기', run: () => bangLogDel(b) }]);
        });
        if (id === 'bang') el.addEventListener('input', e => {
            const t = e.target;
            if (t.matches('[data-bg=mem]')) { w.st.mdraft = t.value; const n = el.querySelector('.bg-count'); if (n) n.textContent = t.value.length + '자'; }
            if (t.matches('[data-lr], [data-rx]')) {   // Lore 칸: 작업본 고치고 → '^lore' · '^regex' 한 줄로 (Save 눌러야 저장)
                const lr = t.dataset.lr != null, f = lr ? t.dataset.lr : t.dataset.rx, o = (lr ? loreList(w.st) : rxList(w.st))[+t.dataset.i];
                if (o) { o[f] = t.type === 'checkbox' ? t.checked : f === 'order' ? (t.value === '' ? undefined : Number(t.value)) : t.value; bangLoreDirty(w); }
                if (!lr) { const out = el.querySelector('.bg-rxout .tx'); if (out) out.innerHTML = nl(rxRun(rxList(w.st), w.st.rxtest || '')); }
                return;
            }
            if (t.matches('[data-rxtest]')) { w.st.rxtest = t.value; const out = el.querySelector('.bg-rxout .tx'); if (out) out.innerHTML = nl(rxRun(rxList(w.st), t.value)); return; }
            if (t.matches('[data-qm]')) { t.dataset.bf = '#' + t.dataset.qm; t.dataset.mv = modelPicked(t); }   // 모델 고르기 → '#이름' 한 줄 (Save 눌러야 저장)
            if (t.matches('[data-an]')) {   // 기념일 카드
                const L = annList(w.st), i = +t.dataset.i; if (L[i]) L[i][t.dataset.an] = t.value;
                if (t.dataset.an === 'date') { const lb = t.closest('.d'); if (lb) { lb.querySelectorAll('b, small').forEach(x => x.remove()); lb.insertAdjacentHTML('afterbegin', annDay(t.value)); } }
                t.dataset.bf = '^annivs'; t.dataset.mv = JSON.stringify(L);
            }
            if (t.matches('[data-bf]')) {
                const first = !(w.st.pd && Object.keys(w.st.pd).length);
                (w.st.pd = w.st.pd || {})[t.dataset.bf] = t.dataset.mv != null ? t.dataset.mv : t.value;
                if (first) { el.querySelectorAll('.bg-bar').forEach(bar => { bar.querySelector('.bg-count').textContent = '고친 내용이 있어요'; const sv = bar.querySelector('[data-act=bg-psave]'); if (sv) sv.disabled = false; }); }
            }
        });
        if (id === 'bang') el.addEventListener('change', e => { if (e.target.type === 'checkbox' && e.target.matches('[data-lr], [data-rx]')) e.target.dispatchEvent(new Event('input', { bubbles: true })); });
        el.addEventListener('click', e => {
            if (el.dataset.noclick) return;
            const b = e.target.closest('[data-act]');
            if (!b || !el.contains(b)) return;
            const st = w.st, act = b.dataset.act, v = b.dataset.v;
            const fresh = () => renderWin(id);
            switch (act) {
                case 'close': closeWin(id); break;
                // 시온 메시지·편지
                case 'sn-photo': sionPlus(st); break;
                case 'sn-prof': sionProfile(); break;
                case 'sn-cat': if (window.openSide) window.openSide(); break;   // 메시지 화면: 위 머리줄 = 카테고리 메뉴 (프로필은 프사)
                case 'sn-emo': emoSlide(w, !st.emo); break;
                case 'emo-add': emoAdd(); break;
                case 'emo-tab': st.emoG = v; fresh(); break;
                case 'emo-set': emoStudio(); break;
                case 'emo-send': if (st.emoPv === v) { st.emoPv = null; emoSend(st, v); } else { st.emoPv = v; fresh(); } break;   // 카톡처럼: 누르면 미리보기 → 미리보기 · 보내기 · 한 번 더 누르면 보냄
                case 'emo-pv-send': { const i = st.emoPv; st.emoPv = null; if (i != null) emoSend(st, i); break; }
                case 'emo-pv-x': st.emoPv = null; fresh(); break;
                case 'sn-send': if (st.emoPv != null) { const i = st.emoPv; st.emoPv = null; emoSend(st, i); if ((st.draft || '').trim()) sionSendChat(st); } else if ((st.draft || '').trim()) sionSendChat(st); else { st.searching = true; st.q = ''; fresh(); const q = el.querySelector('[data-sn=q]'); if (q) q.focus(); } break;
                case 'sn-letter': sionRun('letter', st.ldate); break;
                case 'sn-lsend': sionSendLetterReply(st); break;
                case 'sn-retry': sionRun(v, st.ldate); break;
                case 'bg-save': bangSave(st); break;
                case 'bg-psave': bangPromptSave(st); break;
                case 'bg-pcancel': st.pd = null; st.lore = st.rx = null; fresh(); break;
                case 'card-in': cardImport(w); break;
                case 'io-in': if (v === 'Prompt') cardImport(w); else tabImport(w, v); break;
                case 'io-all': allExport(); break;
                case 'io-out': if (v === 'Prompt') cardExport('json').catch(e => mjAlert('내보내지 못했어요.\n' + (e.message || e))); else tabExport(w, v); break;
                case 'bg-world': {   // 한 번 = 그 세계 내용 보기·고치기 (Save) · 보고 있는 걸 한 번 더 = 그 세계로 바꾸기 (바로 저장)
                    const wv = v || '';
                    const from = isAu(st) ? 'au' : '';
                    if (from !== wv) {
                        st.wview = wv; fresh();
                        const th = w.el.querySelector('.bg-seg'); if (th) { th.classList.toggle('to-au', from === 'au'); void th.offsetWidth; requestAnimationFrame(() => th.classList.toggle('to-au', wv === 'au')); }
                        break;
                    }
                    if (((sion.cfg || {}).world || '') === wv || sionNeedToken()) break;
                    sion.cfg.world = wv; if (st.pd) delete st.pd['@world'];
                    fresh();
                    const sg = w.el.querySelector('.bg-seg'); if (sg) { sg.classList.add('flash'); setTimeout(() => sg.classList.remove('flash'), 1800); }
                    repo.commit('김민정: 시온 세계관', {}, { [SION_CFG]: { fallback: {}, mutate: c => { c.world = wv; return c; } } })
                        .then(() => toast((wv === 'au' ? '현대물' : '기본') + '로 바꿨어요'), e => { mjAlert('저장하지 못했어요.\n' + (e.message || e)); loadSion(true); });
                    break;
                }
                case 'an-add': { const L = annList(st); L.push({ date: '', title: '', desc: '' }); (st.pd = st.pd || {})['^annivs'] = JSON.stringify(L); fresh(); break; }
                case 'an-del': { const L = annList(st); L.splice(+v, 1); (st.pd = st.pd || {})['^annivs'] = JSON.stringify(L); fresh(); break; }
                case 'card-out': cardExport(v).catch(e => mjAlert('내보내지 못했어요.\n' + (e.message || e))); break;
                case 'lr-add': loreList(st).push({ name: '', keys: '', text: '', on: true, _new: 1 }); bangLoreDirty(w); fresh(); break;
                case 'rx-add': rxList(st).push({ name: '', find: '', replace: '', flags: '', on: true, _new: 1 }); bangLoreDirty(w); fresh(); break;
                case 'lr-del': case 'rx-del': mjConfirm('지울까요?', '삭제').then(ok => { if (ok) { (act === 'lr-del' ? loreList(st) : rxList(st)).splice(+v, 1); bangLoreDirty(w); fresh(); } }); break;
                case 'bg-photo': bangPhoto(st); break;
                case 'bg-photo-del': bangPhoto(st, true); break;
                case 'bg-iref': bangIref(st); break;
                case 'bg-iref-del': bangIref(st, v); break;
                case 'bg-reset': st.mdraft = null; fresh(); break;
                // 하루 결산: 만들기·다시 만들기 (그 날짜로 GitHub Actions) · 복사
                case 'bg-dg': if (!sion.wait.digest) sionRun('digest', v, null, null, true).then(() => { if (wins.bang) renderWin('bang'); }); if (wins.bang) setTimeout(() => renderWin('bang'), 50); break;
                case 'tl-add': {   // 사건 연표에 직접 한 줄 (내가 쓴 건 AI가 안 바꿈)
                    if (sionNeedToken()) break;
                    const box = b.closest('.bg-tladd'), d = box.querySelector('.tl-d').value, t = box.querySelector('.tl-t').value.trim().slice(0, 60);
                    if (!d || !t) break;
                    const row = { d, t, me: 1 };
                    const add = c => { c.timeline = (c.timeline || []).concat([row]).sort((a, z) => (a.d || '').localeCompare(z.d || '')); };
                    add(sion.data); fresh(); sionCommit('사건 연표 추가', add).catch(e => { mjAlert('저장하지 못했어요.\n' + (e.message || e)); loadSion(true); });
                    break;
                }
                case 'tl-pin': case 'tl-del': {   // ★ 큰 일정(오래 기억 · 지난달 접을 때도 남음) 켜고 끄기 · 지우기
                    if (sionNeedToken()) break;
                    const x = (sion.data.timeline || [])[+v]; if (!x) break;
                    const same = y => y.d === x.d && y.t === x.t;
                    const fn = act === 'tl-del' ? c => { c.timeline = (c.timeline || []).filter(y => !same(y)); }
                        : c => { (c.timeline || []).forEach(y => { if (same(y)) { if (y.big || y.pin) { delete y.big; delete y.pin; } else y.pin = 1; y.me = 1; } }); };
                    fn(sion.data); fresh(); sionCommit(act === 'tl-del' ? '사건 연표 지우기' : '큰 일정 표시', fn).catch(e => { mjAlert('저장하지 못했어요.\n' + (e.message || e)); loadSion(true); });
                    break;
                }
                case 'tl-mdel': {
                    if (sionNeedToken()) break;
                    mjConfirm(v.replace('-', '.') + ' 접은 기억을 지울까요?', '삭제').then(ok => {
                        if (!ok) return;
                        const fn = c => { if (c.months) delete c.months[v]; };
                        fn(sion.data); fresh(); sionCommit('지난달 기억 지우기', fn).catch(e => { mjAlert('저장하지 못했어요.\n' + (e.message || e)); loadSion(true); });
                    });
                    break;
                }
                case 'bg-dgcp': { const d = (sion.data.days || {})[v]; if (d) navigator.clipboard.writeText(d.text || '').then(() => toast('복사했어요'), () => mjAlert('복사하지 못했어요')); break; }
                case 'bg-dgall': { const D = sion.data.days || {}, t = Object.keys(D).sort().slice(-7).map(k => D[k].text || '').join('\n'); navigator.clipboard.writeText(t).then(() => toast('최근 7일을 복사했어요'), () => mjAlert('복사하지 못했어요')); break; }
                case 'dl-open': st.dday = v; fresh(); break;
                case 'dl-back': st.dday = null; fresh(); break;
                case 'dl-del': dailyDelete(v); break;
                case 'sn-back': if (st.view === 'kset' && KT.saved) { mjConfirm('저장하지 않은 채팅방 설정이 있어요.\n저장하지 않고 나갈까요?', '나가기').then(ok => { if (ok) { ktCancelDraft(); st.view = 'chat'; fresh(); } }); break; }
                    if (st.view === 'cedit' && st.ced) { mjConfirm('저장하지 않은 프사·전화 화면 설정이 있어요.\n저장하지 않고 나갈까요?', '나가기').then(ok => { if (ok) { st.ced = null; st.view = st.from === 'kset' ? 'kset' : 'contact'; fresh(); } }); break; }
                    if (st.view === 'cedit') { st.view = st.from === 'kset' ? 'kset' : 'contact'; fresh(); } else if (st.view === 'calllog') { st.view = st.logFrom === 'chat' ? 'chat' : 'contact'; fresh(); } else if (st.view && st.view !== 'chat') { st.view = 'chat'; fresh(); } else closeWin(id); break;
                case 'sn-contact': st.view = 'contact'; fresh(); break;
                case 'sn-menu': showPick(b, chatMenu({   // 메시지 · 대화 메뉴는 같은 순서 · 같은 모양 (CHAT_MENU)
                        fav: [st.favs, () => { st.favs = !st.favs; st.searching = false; st.q = ''; st.msel = null; st.stick = true; fresh(); }],
                        del: [!!st.msel, () => { st.msel = st.msel ? null : new Set(); st.searching = false; st.favs = false; fresh(); }],
                        push: [sion.push === true, sionPushToggle],
                        set: () => { st.view = 'kset'; fresh(); },
                        go: () => goTalk()
                    }, 'message')); break;
                case 'sn-msel-x': st.msel = null; fresh(); break;
                case 'sn-msel-all': { const ids = (sion.data.chat || []).map(r => r.id); st.msel = st.msel.size === ids.length ? new Set() : new Set(ids); fresh(); break; }
                case 'sn-msel-del': sionDeleteMany(st); break;
                case 'kk-opt': if (sionNeedToken()) break; ktBegin(); KT.opt[v] = !KT.opt[v]; ktSaveOpt(); fresh(); break;
                case 'kk-font':
                    if (sionNeedToken()) break;
                    if (v === 'mine') { pickAny('.ttf,.otf,.woff,.woff2,font/*', async f => { toast('글꼴 올리는 중…'); try { await ktFont(f); toast('미리보기 · Save 를 눌러야 저장돼요'); } catch (err) { mjAlert('글꼴을 넣지 못했어요.\n' + (err.message || err)); } }); break; }
                    ktBegin(); KT.opt.font = v; ktSaveOpt(); break;
                case 'kk-size': ktBegin(); KT.opt.size = v; ktSaveOpt(); fresh(); break;
                case 'kk-dcancel': ktCancelDraft(); fresh(); break;
                case 'kk-theme': if (sionNeedToken()) break; pickAny('.ktheme,.apk,.zip,application/zip,application/vnd.android.package-archive', async f => {
                        toast('테마 읽는 중…');
                        try { const th = await ktImport(f); toast(th.name + ' 미리보기 · Save 를 눌러야 저장돼요'); } catch (err) { console.error(err); mjAlert('테마를 넣지 못했어요.\n' + (err.message || err)); }
                    }); break;
                case 'kk-preset': if (sionNeedToken()) break; (async () => {
                        toast('테마 읽는 중…');
                        try { const th = await ktImport(await ktPresetFile(v)); toast(th.name + ' 미리보기 · Save 를 눌러야 저장돼요'); } catch (err) { console.error(err); mjAlert('테마를 넣지 못했어요.\n' + (err.message || err)); }
                    })(); break;
                case 'kk-theme-del': if (!sionNeedToken()) ktReset().catch(err => mjAlert('되돌리지 못했어요.\n' + (err.message || err))); break;
                case 'kk-save': ktSaveDraft(); break;
                case 'kk-cancel': ktCancelDraft(); break;
                case 'kk-name': (async () => {
                        const t = ((await mjPrompt('대화 상대 이름', contact())) || '').trim(); if (!t || t === contact() || sionNeedToken()) return;
                        sion.cfg.contact = t; WIN.sion.title = t; fresh(); drawSionBtn();
                        repo.commit('김민정: 시온 이름', {}, { [SION_CFG]: { fallback: {}, mutate: c => { c.contact = t; return c; } } }).catch(e => mjAlert('저장하지 못했어요.\n' + (e.message || e)));
                    })(); break;
                case 'call-edit': st.from = st.view; st.view = 'cedit'; fresh(); break;
                // 프사·전화 화면: 고르면 미리보기만 → Save 를 눌러야 저장
                case 'ce-photo': pickFile(f => { st.ced = Object.assign(st.ced || {}, { call_photo: f, call_photo_url: URL.createObjectURL(f) }); fresh(); }); break;
                case 'ce-photo-del': st.ced = Object.assign(st.ced || {}, { call_photo: null }); fresh(); break;
                case 'ce-ring': pickFile(f => { st.ced = Object.assign(st.ced || {}, { ring_bg: f, ring_bg_url: URL.createObjectURL(f) }); fresh(); }); break;
                case 'ce-ring-del': st.ced = Object.assign(st.ced || {}, { ring_bg: null }); fresh(); break;
                case 'ce-cancel': st.ced = null; fresh(); break;
                case 'ce-save': (async () => {
                        const ced = st.ced; if (!ced || sionNeedToken()) return;
                        st.ced = null; fresh();
                        for (const k of ['call_photo', 'ring_bg']) if (ced[k] !== undefined) await callCfgSave(k, ced[k]);
                        if (ced.call_emoji && ced.call_emoji !== (sion.cfg.call_emoji || '🐱')) {
                            const t = ced.call_emoji; sion.cfg.call_emoji = t; fresh();
                            await repo.commit('김민정: 시온 전화 이모티콘', {}, { [SION_CFG]: { fallback: {}, mutate: c => { c.call_emoji = t; return c; } } }).then(() => toast('저장했어요'), e => mjAlert('저장하지 못했어요.\n' + (e.message || e)));
                        }
                    })(); break;
                case 'ce-emoji': (() => {
                        const i = el.querySelector('[data-ce=emoji]'); const t = (i && i.value.trim()) || '🐱';
                        st.ced = Object.assign(st.ced || {}, { call_emoji: t }); fresh();
                    })(); break;
                case 'call-start': startCall(); break;
                case 'call-del': callDelete(v); break;
                case 'call-log': if (!callOf(v)) break; st.logFrom = st.view; st.view = 'calllog'; st.logId = v; fresh(); break;
                case 'call-accept': acceptCall(v); break;
                case 'call-decline': missCall(v, true); break;
                case 'call-end': endCall(); break;
                case 'call-send': callSendTyped(); break;
                case 'sn-callback': startCall(); break;
                case 'sn-xl': xlShow(b.dataset.xl); break;
                case 'sn-retry': sionRetry(); break;
                case 'ps-take': { const row = b.closest('[data-mid]'); if (row) sionCardAct(row.dataset.mid, b.dataset.v); break; }
                case 'sn-drop': sionDrop(b.dataset.v); break;
                case 'kk-xlock': xlOpen(); break;
                case 'sn-re-x': st.reply = null; fresh(); break;
                case 'ps-vote': { const row = b.closest('[data-mid]'); if (row && !sionNeedToken()) {
                    const m0 = (sion.data.chat || []).find(x => x.id === row.dataset.mid), pick = m0 && m0.card && m0.card.me !== +v;
                    sionEditMsg(row.dataset.mid, x => { if (!x.card) return; x.card = Object.assign({}, x.card); if (x.card.me === +v) delete x.card.me; else x.card.me = +v; }, '투표');
                    if (pick && m0.from === 'ai') sionSys(`(시온 투표 '${m0.card.t}'에서 '${(m0.card.o || [])[+v] || ''}' 골랐어)`);   // 시온이 그 결과로 이어서 얘기
                } break; }
                case 'sn-qgo': sionQuoteGo(v); break;
                case 'sn-with': withMenu(); break;
                case 'sn-favs': st.favs = !st.favs; st.stick = true; fresh(); break;
                case 'sn-search': st.searching = !st.searching; st.q = ''; st.who = null; st.ffArrive = st.searching; st.lfavs = false; st.stick = true; fresh(); if (st.searching) { const q = el.querySelector('[data-sn=q]'); if (q) q.focus(); } break;
                case 'sn-push': sionPushToggle(); break;
                case 'sn-lgo': st.ldate = v; st.searching = false; st.q = ''; st.lfavs = false; st.llist = false; fresh(); break;
                case 'sn-llist': st.llist = !st.llist; st.searching = false; st.q = ''; st.lfavs = false; fresh(); break;
                case 'sn-lfavs': st.lfavs = !st.lfavs; st.searching = false; st.q = ''; fresh(); break;
                case 'sn-lfav': sionLetterFav(st.ldate); break;
                case 'sn-lw': { const k = st.ldate || sionLetterDay(), lt = sion.data.letters[k]; st.lw = { date: k, body: lt ? lt.body || '' : '' }; st.searching = false; st.lfavs = false; fresh(); break; }
                case 'sn-lwx': st.lw = null; fresh(); break;
                case 'sn-lwsave': sionLetterWrite(st); break;
                case 'sn-lwdel': sionLetterDelete(st); break;
                case 'sn-ld': { const ks = sionDays(), i = ks.indexOf(st.ldate) + Number(v); if (ks[i]) { st.ldate = ks[i]; fresh(); } break; }
                case 'plus': plus(id, st, b); break;
                // 퀘스트
                case 'q-toggle': toggleQuest(st, b.dataset.id); break;
                case 'q-edit': st.qedit = true; fresh(); break;
                case 'q-cancel': st.qedit = false; fresh(); break;
                case 'q-save': saveQuests(id, el, st); break;
                case 'q-del': b.closest('.mj-qe-row').remove(); break;
                case 'q-add': { const box = el.querySelector('.mj-qe'); box.insertAdjacentHTML('beforeend', qeRow({}, st.tab === 'Daily')); box.lastElementChild.querySelector('input').focus(); break; }
                // 초록 버튼: 목록 편집 (순서·이름·추가·삭제)
                case 'listedit': st.listedit = !st.listedit; st.form = null; fresh(); break;
                case 'le-cancel': st.listedit = false; fresh(); break;
                case 'le-save': saveListEdit(id, el); break;
                case 'le-del': b.closest('.mj-le-row').remove(); break;
                case 'le-add': { const box = el.querySelector(v ? `.mj-le[data-list=${v}]` : '.mj-le'); box.insertAdjacentHTML('beforeend', leRow(id, { key: '', label: '', tab: true }, v === 'mood')); box.lastElementChild.querySelector('input').focus(); break; }
                case 'tab': if (id === 'sion' && v === 'Daily') st.dday = null; st.tab = v; st.form = (id === 'hp' || id === 'lines') ? {} : null; st.pedit = false; st.qedit = false; fresh(); if (v === 'To Do') loadTodos(); break;
                case 'sub': st.sub = v; st.form = null; fresh(); break;
                case 'icon': pickFile(f => setIcon(id, f, WIN[id].title)); break;
                case 'day': st.date = v === '0' ? todayKey() : addDays(st.date, Number(v)); fresh(); break;
                case 'new': st.form = id === 'daily' ? { slot: v || null } : { type: v || null }; fresh(); break;
                case 'edit': {
                    const item = findItem(id, st, b.dataset.id);
                    if (item) { st.form = clone(item); fresh(); }
                    break;
                }
                case 'cancel': st.form = (id === 'hp' || id === 'lines') ? {} : null; fresh(); break;
                case 'save': submit(id, st, el); break;
                case 'del': delItem(id, st); break;
                case 'chip': {
                    const box = b.parentElement;
                    if (box.hasAttribute('data-single')) { [...box.children].forEach(c => c !== b && c.classList.remove('on')); b.classList.add('on'); }
                    else b.classList.toggle('on');
                    break;
                }
                case 'heart': {
                    const box = b.parentElement, n = Number(v), cur = Number(box.dataset.v || 0);
                    const nv = (n === cur) ? n - 1 : n;
                    box.dataset.v = nv;
                    box.innerHTML = Array.from({ length: 5 }, (_, i) => `<button data-act="heart" data-v="${i + 1}">${pixelHeart(i < nv)}</button>`).join('');
                    break;
                }
                case 'add-tag': (async () => {
                    const t = ((await mjPrompt('New tag', '')) || '').trim();
                    if (!t || db.symptom_tags.includes(t)) return;
                    const box = el.querySelector('[data-multi="tags"]'); if (!box) return;
                    const chip = document.createElement('button');
                    chip.className = 'mj-chip on'; chip.dataset.act = 'chip'; chip.dataset.v = t; chip.textContent = t;
                    box.insertBefore(chip, b);
                    keepForm(id);
                    save('Symptom 태그 ' + t, d => { if (!d.symptom_tags.includes(t)) d.symptom_tags.push(t); });
                })(); break;
                case 'add-med': (async () => {
                    const t = ((await mjPrompt('New medicine', '')) || '').trim();
                    if (!t || S().med_list.some(x => x.label === t)) return;
                    const box = el.querySelector('[data-multi="meds"]'); if (!box) return;
                    const chip = document.createElement('button');
                    chip.className = 'mj-chip on'; chip.dataset.act = 'chip'; chip.dataset.v = t; chip.textContent = t;
                    box.insertBefore(chip, b);
                    keepForm(id);
                    save('Medicine 목록 ' + t, d => { if (!d.settings.med_list.some(x => x.label === t)) d.settings.med_list.push({ key: t, label: t }); });
                })(); break;
                case 'steps': (async () => {
                    const slot = (st.form && st.form.slot) || (st.sub === 'all' ? 'morning' : st.sub);
                    const t = await mjPrompt(label(beautySlots(), slot) + ' routine', db.beauty_steps[slot].join(', '), '쉼표(,)로 나눠 적어요');
                    if (t == null) return;
                    const steps = t.split(',').map(s => s.trim()).filter(Boolean);
                    keepForm(id);
                    save('Beauty ' + label(beautySlots(), slot) + ' 루틴', d => { d.beauty_steps[slot] = steps; });
                })(); break;
                // 프로필 고치기
                case 'pedit': st.pedit = true; fresh(); break;
                case 'pcancel': st.pedit = false; fresh(); break;
                case 'padd': {
                    const list = el.querySelector('.mj-pf-edit');
                    list.insertAdjacentHTML('beforeend', pfRow({ id: uid('pf'), label: '', value: '' }));
                    list.lastElementChild.querySelector('input').focus();
                    break;
                }
                case 'pdel': b.closest('.mj-pf-row').remove(); break;
                case 'pup': { const r = b.closest('.mj-pf-row, .mj-qe-row'); if (r.previousElementSibling) r.parentElement.insertBefore(r, r.previousElementSibling); break; }
                case 'pdown': { const r = b.closest('.mj-pf-row, .mj-qe-row'); if (r.nextElementSibling) r.parentElement.insertBefore(r.nextElementSibling, r); break; }
                case 'psave': {
                    const rows = [...el.querySelectorAll('.mj-pf-edit .mj-pf-row')].map(r => ({
                        id: r.dataset.id, label: r.querySelector('[data-k=label]').value.trim(), value: r.querySelector('[data-k=value]').value.trim()
                    })).filter(r => r.label || r.value);
                    st.pedit = false;
                    save('Profile 수정', d => { d.profile = rows; });
                    break;
                }
                // 옷 사진
                case 'pick': pickFile(f => { st.form = Object.assign(st.form || {}, { file: f, preview: URL.createObjectURL(f) }); fresh(); }); break;
                case 'soon': toast(v + ' · Coming soon ♡'); break;
                // 배경 목록
                case 'bg-img': pickFile(f => setBgImage(Number(b.dataset.i), b.dataset.w, f)); break;
                case 'bg-add': pickFile(f => setBgImage(-1, 'mobile', f)); break;
                case 'bg-del': delBg(Number(b.dataset.i)); break;
                // 라이브러리
                case 'dy-photo': pickFile(f => insertDiaryPhoto(el, st, f)); break;
                case 'alllist': st.all = !st.all; fresh(); break;
                case 'lib-add': showPick(b, libTypes().map(([k, l]) => ({ label: l, run: () => { st.form = { type: k }; fresh(); } }))); break;
                case 'lib-cover': pickFile(f => { keepForm(id); st.form.coverFile = f; st.form.cover = ''; st.form.preview = URL.createObjectURL(f); fresh(); }); break;
                case 'lib-uncover': keepForm(id); st.form.cover = ''; st.form.coverFile = null; st.form.preview = ''; fresh(); break;
                case 'lib-go': libSearch(id, st, el); break;
                case 'lib-pick': libPick(id, st, el, Number(b.dataset.i)); break;
            }
        });
        el.addEventListener('change', e => {
            if (e.target.matches('[data-day]') && e.target.value) { w.st.date = e.target.value; renderWin(id); }
        });
        // 라이브러리 안에서 찾기 (목록만 다시 그림)
        el.addEventListener('input', e => {
            if (!e.target.matches('[data-libq]')) return;
            w.st.q = e.target.value;
            const box = el.querySelector('.mj-liblist'); if (box) box.innerHTML = libList(w.st);
        });
        el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('[data-ls]')) { e.preventDefault(); libSearch(id, w.st, el); } });
    }

    /* 블로그식 본문 (다이어리·Library): 글 사이사이 사진.
       저장: 글은 글대로, 사진 한 줄은 `![](경로)` — 한 줄에 여러 개(최대 3)면 나란히 놓인 사진 */
    const MK = /!\[\]\(([^)\s]+)\)/g;
    const ROW_LINE = /^(\s*!\[\]\([^)\s]+\)\s*)+$/;
    const marksOf = t => [...String(t || '').matchAll(MK)].map(m => m[1]);
    function diaryHtml(it) {
        const body = it.body || '', lines = body.split('\n');
        const inline = lines.some(l => ROW_LINE.test(l));
        const img = p => p.startsWith('new:')
            ? `<img class="mj-dimg" data-new="${esc(p.slice(4))}" src="${esc((it.newUrls || {})[p.slice(4)] || '')}" alt="" draggable="false">`
            : `<img class="mj-dimg" data-path="${esc(p)}" src="${esc(imgSrc(p))}" ${/^https?:/.test(p) ? '' : `onerror="this.onerror=null;this.src='${esc(repo.rawUrl(p))}'"`} alt="" draggable="false">`;
        const row = ps => `<div class="mj-irow n${Math.min(ps.length, 3)}" contenteditable="false">${ps.map(img).join('')}</div>`;
        let html = inline ? '' : (it.imgs || []).map(p => row([p])).join('');           // 옛 글: 사진은 맨 위에
        html += lines.map(l => ROW_LINE.test(l) ? row(marksOf(l).slice(0, 3)) : `<div>${l ? esc(l) : '<br>'}</div>`).join('');
        return html;
    }
    function diaryText(editor) {
        let out = '';
        const mark = c => '![](' + (c.dataset.path || ('new:' + c.dataset.new)) + ')';
        const walk = n => {
            n.childNodes.forEach(c => {
                if (c.nodeType === 3) { out += c.nodeValue.replace(/ /g, ' '); return; }
                if (c.nodeType !== 1) return;
                const tag = c.tagName;
                if (c.classList.contains('mj-irow')) {
                    const imgs = [...c.querySelectorAll('img.mj-dimg')];
                    if (imgs.length) out += (out && !out.endsWith('\n') ? '\n' : '') + imgs.map(mark).join(' ') + '\n';
                    return;
                }
                if (tag === 'IMG') { out += '\n' + mark(c) + '\n'; return; }
                if (tag === 'BR') { out += '\n'; return; }
                const block = /^(DIV|P|LI|H\d)$/.test(tag);
                if (block && out && !out.endsWith('\n')) out += '\n';
                walk(c);
                if (block && !out.endsWith('\n')) out += '\n';
            });
        };
        walk(editor);
        return out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n')
            .replace(/\n\n(!\[\]\()/g, '\n$1').replace(/(!\[\]\([^)\n]+\))\n\n/g, '$1\n').trim();   // 사진 앞뒤 빈 줄은 하나로
    }
    // 블로그식 편집기 내용을 본문으로 (새 사진은 올려서 경로로 바꿈). 실패하면 null
    async function editorBody(box, st, folder) {
        let body = diaryText(box.querySelector('.mj-dedit'));
        const add = st.form.addFiles || [], files = {};
        const used = [...new Set([...body.matchAll(/!\[\]\(new:(\d+)\)/g)].map(m => Number(m[1])))];
        if (used.length) {
            if (!window.ghdb.hasToken()) { mjAlert('저장하려면 오른쪽 위 자물쇠에 GitHub 토큰을 넣어 주세요.'); return null; }
            const btn = box.querySelector('[data-act=save]'); btn.disabled = true; btn.textContent = 'Uploading…';
            try {
                for (const k of used) {
                    const up = await uploadImage(add[k], folder, 1600, 'image/jpeg'); files[up.path] = up.sha;
                    body = body.split('![](new:' + k + ')').join('![](' + up.path + ')');
                }
            } catch (e) { mjAlert('사진을 올리지 못했어요.\n' + (e.message || e)); btn.disabled = false; btn.textContent = 'Save'; return null; }
        }
        return { body, files, imgs: marksOf(body) };
    }
    let diaryRange = null;
    document.addEventListener('selectionchange', () => {
        const sel = window.getSelection(); if (!sel.rangeCount) return;
        const r = sel.getRangeAt(0), ed = r.startContainer && (r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement);
        if (ed && ed.closest && ed.closest('.mj-dedit')) diaryRange = r.cloneRange();
    });
    function newRow(img) { const r = document.createElement('div'); r.className = 'mj-irow n1'; r.contentEditable = 'false'; r.appendChild(img); return r; }
    function fixRows(ed) {
        ed.querySelectorAll('.mj-irow').forEach(r => {
            const n = r.querySelectorAll('img').length;
            if (!n) { r.remove(); return; }
            r.className = 'mj-irow n' + Math.min(n, 3);
        });
    }
    function insertDiaryPhoto(el, st, file) {
        const ed = el.querySelector('.mj-dedit'); if (!ed) return;
        st.form.addFiles = st.form.addFiles || [];
        const k = st.form.addFiles.push(file) - 1;
        const img = document.createElement('img');
        st.form.newUrls = st.form.newUrls || {};
        img.className = 'mj-dimg'; img.dataset.new = k; img.draggable = false; img.src = st.form.newUrls[k] = URL.createObjectURL(file);
        const row = newRow(img);
        const after = document.createElement('div'); after.innerHTML = '<br>';
        if (diaryRange && ed.contains(diaryRange.startContainer)) {
            let blk = diaryRange.startContainer; while (blk && blk.parentNode !== ed) blk = blk.parentNode;
            if (blk) { ed.insertBefore(row, blk.nextSibling); ed.insertBefore(after, row.nextSibling); }
            else { ed.appendChild(row); ed.appendChild(after); }
        } else { ed.appendChild(row); ed.appendChild(after); }
        const r = document.createRange(); r.setStart(after, 0); r.collapse(true);
        const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r); diaryRange = r.cloneRange();
    }

    /* 본문 속 사진: 짧게 누르면 크게 보기(+ 삭제), 꾹 누르면 잡아서 옮기기
       — 다른 사진 옆에 놓으면 한 줄에 나란히 (최대 3장), 글 사이에 놓으면 그 자리에 한 줄로 */
    let pdrag = null;
    root.addEventListener('pointerdown', e => {
        const img = e.target.closest && e.target.closest('.mj-dedit img.mj-dimg'); if (!img) return;
        const ed = img.closest('.mj-dedit');
        e.preventDefault();
        pdrag = { img, ed, x: e.clientX, y: e.clientY, on: false, timer: setTimeout(() => startPhotoDrag(e), 420) };
    });
    function startPhotoDrag() {
        if (!pdrag) return;
        pdrag.on = true;
        const g = pdrag.img.cloneNode(); g.className = 'mj-dghost'; g.removeAttribute('data-path'); g.removeAttribute('data-new');
        document.body.appendChild(g); pdrag.ghost = g;
        const mark = document.createElement('div'); mark.className = 'mj-dmark'; document.body.appendChild(mark); pdrag.mark = mark;
        pdrag.img.classList.add('lifting');
        if (navigator.vibrate) try { navigator.vibrate(15); } catch (err) {}
        movePhotoDrag(pdrag.x, pdrag.y);
    }
    function dropTarget(x, y) {
        const d = pdrag, ed = d.ed;
        d.ghost.style.display = 'none';
        const under = document.elementFromPoint(x, y);
        d.ghost.style.display = '';
        if (!under || !ed.contains(under)) return null;
        const tImg = under.closest('img.mj-dimg');
        if (tImg && tImg !== d.img) {
            const row = tImg.closest('.mj-irow');
            const count = row.querySelectorAll('img').length - (d.img.closest('.mj-irow') === row ? 1 : 0);
            if (count < 3) { const r = tImg.getBoundingClientRect(); return { kind: 'side', img: tImg, before: x < r.left + r.width / 2, rect: r }; }
        }
        let blk = under; while (blk && blk.parentNode !== ed) blk = blk.parentNode;
        if (!blk) return null;
        const r = blk.getBoundingClientRect();
        return { kind: 'line', blk, before: y < r.top + r.height / 2, rect: r };
    }
    function movePhotoDrag(x, y) {
        const d = pdrag; if (!d || !d.on) return;
        d.ghost.style.left = x + 'px'; d.ghost.style.top = y + 'px';
        const t = d.target = dropTarget(x, y), m = d.mark;
        if (!t) { m.style.display = 'none'; return; }
        m.style.display = 'block';
        if (t.kind === 'side') Object.assign(m.style, { left: (t.before ? t.rect.left - 3 : t.rect.right - 1) + 'px', top: t.rect.top + 'px', width: '4px', height: t.rect.height + 'px' });
        else Object.assign(m.style, { left: t.rect.left + 'px', top: (t.before ? t.rect.top - 2 : t.rect.bottom - 2) + 'px', width: t.rect.width + 'px', height: '4px' });
    }
    function endPhotoDrag(cancel) {
        const d = pdrag; pdrag = null; if (!d) return;
        clearTimeout(d.timer);
        if (!d.on) {                                   // 짧게 눌렀음 → 크게 보기 (삭제 가능)
            if (cancel) return;
            const imgs = [...d.ed.querySelectorAll('img.mj-dimg')];
            if (window.lightbox) window.lightbox.open(imgs.map(i => i.src), imgs.indexOf(d.img), {
                onDelete: k => { const im = imgs[k]; if (im) { const ed = im.closest('.mj-dedit'); im.remove(); if (ed) fixRows(ed); } }
            });
            return;
        }
        d.ghost.remove(); d.mark.remove(); d.img.classList.remove('lifting');
        const t = d.target; if (cancel || !t) return;
        if (t.kind === 'side') t.img.parentNode.insertBefore(d.img, t.before ? t.img : t.img.nextSibling);
        else if (t.blk !== d.img.closest('.mj-irow') || d.img.closest('.mj-irow').querySelectorAll('img').length > 1) {
            const row = newRow(d.img);                 // newRow가 img를 원래 줄에서 빼 옴
            d.ed.insertBefore(row, t.before ? t.blk : t.blk.nextSibling);
        }
        fixRows(d.ed);
    }
    window.addEventListener('pointermove', e => {
        if (!pdrag) return;
        if (!pdrag.on) { if (Math.hypot(e.clientX - pdrag.x, e.clientY - pdrag.y) > 8) { clearTimeout(pdrag.timer); pdrag = null; } return; }
        e.preventDefault(); movePhotoDrag(e.clientX, e.clientY);
    }, { passive: false });
    window.addEventListener('pointerup', () => endPhotoDrag(false));
    window.addEventListener('pointercancel', () => endPhotoDrag(true));
    // 폰: 사진을 잡고 있는 동안은 화면이 스크롤되지 않게
    window.addEventListener('touchmove', e => { if (pdrag && pdrag.on) e.preventDefault(); }, { passive: false });
    root.addEventListener('contextmenu', e => { if (e.target.closest && e.target.closest('.mj-dedit img')) e.preventDefault(); });

    function pickFile(cb, cap, multi, accept) {   // multi: 여러 장 → cb([파일…]) · accept: 기본 그림
        fileIn.value = ''; fileIn.multiple = !!multi && !cap; fileIn.accept = accept || 'image/*';
        if (cap) fileIn.setAttribute('capture', cap); else fileIn.removeAttribute('capture');   // 카메라로 바로
        fileIn.onchange = () => { const fs = [...(fileIn.files || [])]; if (fs.length) cb(multi ? fs : fs[0]); };
        fileIn.click();
    }
    async function setIcon(id, file, title) {
        if (!window.ghdb.hasToken()) { mjAlert('저장하려면 오른쪽 위 자물쇠에 GitHub 토큰을 넣어 주세요.'); return; }
        try {
            toast('uploading…');
            const { path, sha } = await uploadImage(file, 'icons', 256, 'image/png');
            const old = db.icons[id];
            const files = {}; files[path] = sha; if (old) files[old] = null;
            save(title + ' 아이콘', d => { d.icons[id] = path; }, files);
        } catch (e) { mjAlert('아이콘을 올리지 못했어요.\n' + (e.message || e)); }
    }

    /* ---------------- 폼 ---------------- */
    // 적던 내용을 st.form에 옮겨 둠 (창을 다시 그려도 그대로 남게)
    function keepForm(id) {
        const w = wins[id], box = w && w.el.querySelector('.mj-form');
        if (box && w.st.form) Object.assign(w.st.form, collect(box));
        const ed = w && w.el.querySelector('.mj-dedit');                 // Library 본문(사진 포함)도 그대로 남김
        if (ed && id === 'library' && w.st.form) w.st.form.memo = diaryText(ed);
    }
    function collect(box) {
        const f = {};
        box.querySelectorAll('[data-f]').forEach(i => { f[i.dataset.f] = i.value.trim(); });
        box.querySelectorAll('[data-multi]').forEach(g => { f[g.dataset.multi] = [...g.querySelectorAll('.mj-chip.on')].map(c => c.dataset.v); });
        box.querySelectorAll('[data-single]').forEach(g => { const c = g.querySelector('.mj-chip.on'); f[g.dataset.single] = c ? c.dataset.v : ''; });
        box.querySelectorAll('[data-hearts]').forEach(g => { f[g.dataset.hearts] = Number(g.dataset.v || 0); });
        return f;
    }
    const whenRow = (it) => `
        <div class="mj-when">
            <input type="date" data-f="date" value="${esc(it.date || todayKey())}">
            <input type="time" data-f="time" value="${esc(it.time || hmOf(new Date()))}">
        </div>`;
    const chips = (name, opts, sel, single, extra) => `
        <div class="mj-chips" ${single ? 'data-single' : 'data-multi'}="${name}">
            ${opts.map(([k, l]) => `<button class="mj-chip ${(single ? sel === k : (sel || []).includes(k)) ? 'on' : ''}" data-act="chip" data-v="${esc(k)}">${l}</button>`).join('')}${extra || ''}
        </div>`;
    const formBtns = it => `
        <div class="mj-btns">
            ${it.id ? '<button class="mj-btn ghost danger" data-act="del">Delete</button>' : ''}
            <span class="sp"></span>
            <button class="mj-btn ghost" data-act="cancel">Cancel</button>
            <button class="mj-btn" data-act="save">${it.id ? 'Update' : 'Save'}</button>
        </div>`;
    const LIST_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M8 7h11M8 12h11M8 17h11M4.5 7h.01M4.5 12h.01M4.5 17h.01"/></svg>';
    const dayNav = st => st.all ? `
        <div class="mj-day all"><span class="alllabel">All records</span><button class="lst on" data-act="alllist" title="날짜별로 보기">${LIST_SVG}</button></div>` : `
        <div class="mj-day">
            <button data-act="day" data-v="-1">‹</button>
            <input type="date" data-day value="${st.date}">
            <button data-act="day" data-v="1">›</button>
            <button class="today" data-act="day" data-v="0">Today</button>
            <button class="lst" data-act="alllist" title="모든 기록 최신순">${LIST_SVG}</button>
        </div>`;
    // 달이 바뀌는 곳에 굵은 핑크 가름선 + 'YYYY.MM'
    const monthOf = d => (d || '').slice(0, 7);
    const monthBar = m => `<div class="mj-month"><span>${m.replace('-', '.')}</span></div>`;
    const monthHead = (rows, i) => (i === 0 || monthOf(rows[i].date) !== monthOf(rows[i - 1].date)) ? monthBar(monthOf(rows[i].date)) : '';
    // 날짜별 묶음 (모든 기록 보기)
    function grouped(rows, rowHtml) {
        const g = {}; rows.forEach(r => (g[r.date] = g[r.date] || []).push(r));
        const keys = Object.keys(g).sort().reverse();
        return keys.map((k, i) => (i === 0 || monthOf(k) !== monthOf(keys[i - 1]) ? monthBar(monthOf(k)) : '') +
            `<div class="mj-log-day">${dayTitle(k)}</div>` + g[k].map(rowHtml).join('')).join('');
    }
    const empty = t => `<p class="mj-empty">${t}</p>`;

    function listOf(id, st) {
        if (id === 'hp') return 'hp';
        if (id === 'lines') return 'lines';
        if (id === 'library') return 'library';
        if (WIN[id].types) return 'condition';
        if (id === 'daily') return st.tab === 'Outfit' ? 'outfit' : 'beauty';
        if (id === 'diary') return 'diary';
    }
    function findItem(id, st, itemId) { const l = listOf(id, st); return l && db[l].find(x => x.id === itemId); }

    async function submit(id, st, el) {
        const box = el.querySelector('.mj-form');
        if (!box) return;
        const f = collect(box);
        const list = listOf(id, st);
        const base = { id: st.form.id || uid(PREFIX[list]), date: f.date || todayKey(), time: f.time || hmOf(new Date()), at: stamp() };
        let item, msg;
        const when = base.date + ' ' + base.time;
        if (id === 'hp') {
            item = tidy(Object.assign(base, { v: f.v, memo: f.memo }));
            if (item.v == null) item.v = 0;
            msg = 'HP ' + when + ' ♥' + item.v;
        } else if (id === 'lines') {
            if (!f.text) { mjAlert('대사를 적어 주세요.'); return; }
            item = Object.assign(base, { text: f.text });
            msg = '대사 ' + when;
        } else if (id === 'library') {
            // YouTube는 제목을 비우면 영상 제목·채널을 가져와서 채움 (다이어리 YouTube와 같은 규칙)
            if (!f.title && (st.form.type || libType(st)) === 'youtube' && /^https?:\/\//.test(f.url || '')) {
                toast('loading title…');
                for (const u of ['https://www.youtube.com/oembed?format=json&url=', 'https://noembed.com/embed?url=']) {
                    try { const r = await fetch(u + encodeURIComponent(f.url)); if (r.ok) { const j = await r.json(); if (j.title) { f.title = j.title; if (!f.creator && j.author_name) f.creator = j.author_name; break; } } } catch (e) {}
                }
            }
            if (!f.title) { mjAlert('제목을 적어 주세요.'); return; }
            const files = {}, old = st.form.id ? db.library.find(x => x.id === st.form.id) : null;
            let cover = st.form.cover || '';
            if (st.form.coverFile) {
                if (!window.ghdb.hasToken()) { mjAlert('저장하려면 오른쪽 위 자물쇠에 GitHub 토큰을 넣어 주세요.'); return; }
                try { const up = await uploadImage(st.form.coverFile, 'covers', 900, 'image/jpeg'); files[up.path] = up.sha; cover = up.path; }
                catch (e) { mjAlert('표지를 올리지 못했어요.\n' + (e.message || e)); return; }
            }
            if (old && old.cover && old.cover !== cover && old.cover.startsWith(IMG_DIR)) files[old.cover] = null;
            const eb = await editorBody(box, st, 'library'); if (!eb) return;
            Object.assign(files, eb.files);
            marksOf(old && old.memo).forEach(p => { if (!eb.imgs.includes(p) && p.startsWith(IMG_DIR)) files[p] = null; });
            f.memo = eb.body;
            const tags = (f.tags || '').split(/[\s,]+/).map(t => t.replace(/^#/, '').trim()).filter(Boolean);
            item = tidy(Object.assign(base, { type: st.form.type || libType(st), title: f.title, creator: f.creator, year: f.year, cover, url: f.url,
                status: f.status, rating: f.rating || undefined, tags, memo: f.memo }));
            if (old && old.from) item.from = old.from;
            msg = label(libTypes(), item.type) + ' ' + item.title;
            st.form = null;
            upsert('library', item, msg, files);
            return;
        } else if (WIN[id].types) {
            const type = st.form.type;
            const extra = type === 'meal' ? { slot: f.slot, memo: f.memo }
                : type === 'medicine' ? { meds: f.meds, other: f.other, name: (f.meds || []).concat(f.other ? [f.other] : []).join(', '), memo: f.memo }
                : type === 'symptom' ? { tags: f.tags, level: Number(f.level) || undefined, memo: f.memo }
                : { mood: f.mood, memo: f.memo };
            if (type === 'medicine' && !(f.meds || []).length && !f.other) { mjAlert('약을 고르거나 적어 주세요.'); return; }
            if (type === 'mood' && !f.mood) { mjAlert('기분을 골라 주세요.'); return; }
            const oldC = st.form.id ? db.condition.find(x => x.id === st.form.id) : null;
            if (oldC && oldC.imgs) extra.imgs = oldC.imgs;
            if (oldC && oldC.from) extra.from = oldC.from;
            item = tidy(Object.assign(base, { type }, extra));
            msg = label(COND_TYPES, type) + ' ' + when + ' ' + (extra.name || (f.tags || []).join(',') || f.slot || f.mood || '');
            st.date = item.date;
        } else if (id === 'daily' && st.tab === 'Beauty') {
            item = tidy(Object.assign(base, { slot: st.form.slot || (st.sub === 'all' ? 'etc' : st.sub), steps: f.steps, memo: f.memo }));
            msg = 'Beauty ' + label(beautySlots(), item.slot) + ' ' + when;
            st.date = item.date;
        } else if (id === 'daily') {
            msg = 'Outfit ' + when;
            let files = {};
            const old = st.form.id ? db.outfit.find(x => x.id === st.form.id) : null;
            let img = old ? old.img : '';
            if (st.form.file) {
                if (!window.ghdb.hasToken()) { mjAlert('저장하려면 오른쪽 위 자물쇠에 GitHub 토큰을 넣어 주세요.'); return; }
                const btn = box.querySelector('[data-act=save]');
                btn.disabled = true; btn.textContent = 'Uploading…';
                try {
                    const up = await uploadImage(st.form.file, 'outfit', 1440, 'image/jpeg');
                    files[up.path] = up.sha;
                    if (img) files[img] = null;
                    img = up.path;
                } catch (e) { mjAlert('사진을 올리지 못했어요.\n' + (e.message || e)); btn.disabled = false; btn.textContent = 'Save'; return; }
            }
            if (!img) { mjAlert('사진을 골라 주세요.'); return; }
            item = tidy(Object.assign(base, { img, memo: f.memo }));
            st.form = null;
            upsert('outfit', item, msg, files);
            return;
        } else if (id === 'diary') {
            if (!f.title && !diaryText(box.querySelector('.mj-dedit'))) { mjAlert('내용을 적어 주세요.'); return; }
            const eb = await editorBody(box, st, 'diary'); if (!eb) return;
            const body = eb.body, files = eb.files, imgs = eb.imgs;
            const old = st.form.id ? db.diary.find(x => x.id === st.form.id) : null;
            ((old && old.imgs) || []).forEach(p => { if (!imgs.includes(p) && p.startsWith(IMG_DIR)) files[p] = null; });
            f.body = body;
            const tags = (f.tags || '').split(/[\s,]+/).map(t => t.replace(/^#/, '').trim()).filter(Boolean);
            item = tidy(Object.assign(base, { title: f.title, body: f.body, imgs, tags }));
            if (old && old.from) item.from = old.from;
            msg = '일기 ' + when + (item.title ? ' ' + item.title : '');
            st.form = null;
            upsert('diary', item, msg, files);
            return;
        }
        st.form = (id === 'hp' || id === 'lines') ? {} : null;
        let isNew = !db[list].some(x => x.id === item.id);
        // 마이홈 요리에서 이미 들어온 같은 끼니가 있으면 새로 만들지 않고 그 기록을 고침 (식사가 두 번 들어가지 않게 · 시온한테도 한 번만)
        const twin = isNew && item.type === 'meal' ? db.condition.find(x => x.type === 'meal' && x.from === 'myhome-cook' && x.date === item.date && x.slot === item.slot) : null;
        if (twin) { item.id = twin.id; item.from = twin.from; if (!item.memo) item.memo = twin.memo; isNew = false; }
        upsert(list, item, msg);
        if (item.type === 'meal' && isNew && item.date === todayKey() && window.ghdb.hasToken())
            sionTellRecord('🍽️ ' + (label(MEAL_SLOTS, item.slot || '') || '식사') + (item.memo ? ' ' + String(item.memo).replace(/<[^>]+>/g, ' ').trim().slice(0, 80) : ''), item.id);
    }
    async function delItem(id, st) {
        const list = listOf(id, st), it = st.form;
        if (!it || !it.id || !await mjConfirm('이 기록을 지울까요?', 'Delete')) return;
        const files = {};
        if (list === 'outfit' && it.img) files[it.img] = null;
        if (list === 'library' && it.cover && it.cover.startsWith(IMG_DIR)) files[it.cover] = null;
        st.form = (id === 'hp' || id === 'lines') ? {} : null;
        remove(list, it.id, list + ' 삭제 ' + (it.date || '') + ' ' + (it.time || ''), files);
        if (list === 'condition') sionUntellRecord(it.id);
    }

    /* ---------------- 창 내용 ---------------- */
    const pfRow = r => `
        <div class="mj-pf-row" data-id="${esc(r.id)}">
            <input data-k="label" value="${esc(r.label)}" placeholder="">
            <textarea data-k="value" rows="1" placeholder="">${esc(r.value)}</textarea>
            <div class="mj-pf-tools">
                <button data-act="pup" title="위로">▲</button><button data-act="pdown" title="아래로">▼</button><button data-act="pdel" title="지우기">✕</button>
            </div>
        </div>`;

    const VIEW = {
        /* 하시온: 메시지(iMessage) · 편지 */
        sion(st) { return st.view === 'kset' ? ktSettingsView() : st.view === 'cedit' ? callEditView() : st.view === 'contact' ? callContactView(st) : st.view === 'calllog' ? callLogView(st) : st.view === 'call' ? callView(st) : st.view === 'ring' ? ringView(st) : sionChatView(st); },
        /* BANG: 시온의 기억 (보고 고치기) · 그동안 정리한 기억 */
        bang(st) { return bangView(st); },
        /* 체력 */
        hp(st) {
            const it = st.form || {};
            const v = it.v ?? hpNow();
            const rows = db.hp.slice().sort(byNewest);
            const groups = {};
            rows.forEach(r => { (groups[r.date] = groups[r.date] || []).push(r); });
            return `
                <div class="mj-form mj-card">
                    <div class="mj-hearts-pick" data-hearts="v" data-v="${v}">${Array.from({ length: 5 }, (_, i) => `<button data-act="heart" data-v="${i + 1}">${pixelHeart(i < v)}</button>`).join('')}</div>
                    <input data-f="memo" placeholder="memo" value="${esc(it.memo || '')}">
                    ${whenRow(it)}
                    ${it.id ? formBtns(it) : '<div class="mj-btns"><span class="sp"></span><button class="mj-btn" data-act="save">Save</button></div>'}
                </div>
                <div class="mj-log">
                    ${rows.length ? Object.keys(groups).map((k, i, ks) => (i === 0 || monthOf(k) !== monthOf(ks[i - 1]) ? monthBar(monthOf(k)) : '') + `
                        <div class="mj-log-day">${dayTitle(k)}</div>
                        ${groups[k].map(r => `<button class="mj-row ${it.id === r.id ? 'sel' : ''}" data-act="edit" data-id="${r.id}"><span class="tm">${esc(r.time)}</span><span class="mj-mini">${hearts(r.v)}</span><span class="tx">${esc(r.memo || '')}</span></button>`).join('')}
                    `).join('') : empty('아직 기록이 없어요.')}
                </div>`;
        },
        /* 대사 */
        lines(st) {
            const it = st.form || {};
            const rows = db.lines.slice().sort(byNewest);
            return `
                <div class="mj-form mj-card">
                    <div class="mj-say-name">김민정</div>
                    <textarea data-f="text" rows="3" placeholder="">${esc(it.text || '')}</textarea>
                    ${whenRow(it)}
                    ${it.id ? formBtns(it) : '<div class="mj-btns"><span class="sp"></span><button class="mj-btn" data-act="save">Save</button></div>'}
                </div>
                <div class="mj-sec">Backlog</div>
                <div class="mj-log">
                    ${rows.length ? rows.map((r, i) => monthHead(rows, i) + `
                        <button class="mj-line ${it.id === r.id ? 'sel' : ''}" data-act="edit" data-id="${r.id}">
                            <span class="tm">${dayTitle(r.date)} · ${esc(r.time)}</span>
                            <span class="tx">「${nl(r.text)}」</span>
                        </button>`).join('') : empty('아직 대사가 없어요.')}
                </div>`;
        },
        /* 프로필 + 라이브러리 */
        library(st) { return libraryView(st); },
        quest(st) { return questView(st); },
        room() {
            const list = bgList();
            return `
                                <div class="mj-bglist">
                    ${list.map((b, i) => `
                        <div class="mj-bgrow">
                            <span class="n">${i + 1}</span>
                            <button class="th m" data-act="bg-img" data-i="${i}" data-w="mobile">${b.mobile ? imgTag(b.mobile) : ''}<em>Mobile</em></button>
                            <button class="th p" data-act="bg-img" data-i="${i}" data-w="pc">${b.pc ? imgTag(b.pc) : ''}<em>PC</em></button>
                            <button class="mj-link" data-act="bg-del" data-i="${i}">delete</button>
                        </div>`).join('')}
                </div>
                <div class="mj-newbar"><button class="mj-add" data-act="bg-add">+ background</button></div>`;
        },
        profile(st) {
            if (st.pedit) return `
                <div class="mj-pf-edit">${db.profile.map(pfRow).join('')}</div>
                <button class="mj-add" data-act="padd">+ add field</button>
                <div class="mj-btns"><span class="sp"></span><button class="mj-btn ghost" data-act="pcancel">Cancel</button><button class="mj-btn" data-act="psave">Save</button></div>`;
            return `
                <div class="mj-pf">
                    ${db.profile.map(r => `<div class="mj-pf-item"><span class="k">${esc(r.label)}</span><span class="v">${r.value ? nl(r.value) : '<i>—</i>'}</span></div>`).join('')}
                </div>
                <div class="mj-btns"><span class="sp"></span><button class="mj-btn ghost" data-act="pedit">Edit</button></div>`;
        },
        /* 몸 상태 */
        food(st) { return condView('food', st); },
        state(st) { return condView('state', st); },
        /* 자기관리 */
        daily(st) {
            if (st.tab === 'Outfit') return outfitView(st);
            if (st.form) {
                const it = st.form, slot = it.slot || (st.sub === 'all' ? 'morning' : st.sub);
                return `
                    <div class="mj-form mj-card">
                        <div class="mj-sec">${label(beautySlots(), slot)} routine <button class="mj-link" data-act="steps">edit steps</button></div>
                        ${chips('steps', db.beauty_steps[slot].map(s => [s, s]), it.id ? it.steps : [], false)}
                        <textarea data-f="memo" rows="2" placeholder="memo">${esc(it.memo || '')}</textarea>
                        ${whenRow(it.id ? it : { date: st.date })}
                        ${formBtns(it)}
                    </div>`;
            }
            const rows = db.beauty.filter(x => (st.all || x.date === st.date) && (st.sub === 'all' || x.slot === st.sub)).sort(byNewest);   // 최신순
            const brow = r => `
                        <button class="mj-row" data-act="edit" data-id="${r.id}">
                            <span class="tm">${esc(r.time)}</span>
                            ${st.sub === 'all' ? `<span class="ty">${label(beautySlots(), r.slot)}</span>` : ''}
                            <span class="tx">${(r.steps || []).length ? `<span class="steps">${r.steps.map(esc).join(' · ')}</span> ` : ''}${r.memo ? `<span class="memo">${esc(r.memo)}</span>` : ''}</span>
                        </button>`;
            return `
                <div class="mj-subs">${beautySubs().map(([k, l]) => `<button class="${st.sub === k ? 'on' : ''}" data-act="sub" data-v="${k}">${l}</button>`).join('')}</div>
                ${dayNav(st)}
                <div class="mj-newbar">${(st.sub === 'all' ? beautySlots() : S().beauty_slots.filter(x => x.key === st.sub || !x.tab).map(x => [x.key, x.label])).map(([k, l]) => `<button class="mj-add" data-act="new" data-v="${k}">+ ${l}</button>`).join('')}</div>
                <div class="mj-log">
                    ${rows.length ? (st.all ? grouped(rows, brow) : rows.map(brow).join('')) : empty(st.all ? '아직 기록이 없어요.' : '이 날은 기록이 없어요.')}
                </div>`;
        },
        /* 다이어리 + 투두 */
        diary(st) {
            // Daily(오늘의 알림 아카이브) · Letter(밤 편지)는 시온 기록이라 sion 쪽 화면을 그대로
            if (st.tab === 'Daily') { if (!sion.data) loadSion(); return dailyView(st); }
            if (st.tab === 'Letter') { if (!sion.data) loadSion(); return sionLetterView(st); }
            if (st.form) {
                const it = st.form;
                return `
                    <div class="mj-form mj-card">
                        ${whenRow(it)}
                        <input data-f="title" placeholder="title" value="${esc(it.title || '')}">
                        <div class="mj-dedit" contenteditable="true" spellcheck="false">${diaryHtml(it)}</div>
                        <div class="mj-dtools"><button class="mj-add" data-act="dy-photo">+ photo</button></div>
                        <input data-f="tags" placeholder="#tags" value="${esc(Array.isArray(it.tags) ? it.tags.map(x => '#' + x).join(' ') : (it.tags || ''))}">
                        ${formBtns(it)}
                    </div>`;
            }
            const rows = db.diary.slice().sort(byNewest);
            return `
                <div class="mj-newbar"><button class="mj-add" data-act="new">+ write</button></div>
                <div class="mj-log">
                    ${rows.length ? rows.map((r, i) => monthHead(rows, i) + `
                        <button class="mj-diary${(r.imgs || []).length ? ' has-img' : ''}" data-act="edit" data-id="${r.id}">
                            ${(r.imgs || []).length ? imgTag(r.imgs[0], 'dthumb') : ''}
                            <span class="dbody">
                                <span class="tm">${dayTitle(r.date)} · ${esc(r.time)}${r.imgs && r.imgs.length > 1 ? ` · ${r.imgs.length} photos` : ''}</span>
                                ${r.title ? `<span class="tt">${esc(r.title)}</span>` : ''}
                                ${r.body ? `<span class="tx">${esc(r.body.split('\n').filter(l => !ROW_LINE.test(l)).join(' ').slice(0, 120))}</span>` : ''}
                                ${(r.tags || []).length ? `<span class="tags">${r.tags.map(x => '#' + esc(x)).join(' ')}</span>` : ''}
                            </span>
                        </button>`).join('') : empty('아직 일기가 없어요.')}
                </div>`;
        }
    };

    function condView(id, st) {
        if (st.form) return condForm(st);
        const types = WIN[id].types, type = st.tab === 'All' ? null : st.tab.toLowerCase();
        const rows = db.condition.filter(x => (st.all || x.date === st.date) && types.includes(x.type) && (!type || x.type === type)).sort(byNewest);   // 최신순
        return `
            ${dayNav(st)}
            <div class="mj-newbar">${(type ? [type] : types).map(k => `<button class="mj-add" data-act="new" data-v="${k}">+ ${label(COND_TYPES, k)}</button>`).join('')}</div>
            <div class="mj-log">
                ${rows.length ? (st.all ? grouped(rows, row) : rows.map(row).join('')) : empty(st.all ? '아직 기록이 없어요.' : '이 날은 기록이 없어요.')}
            </div>`;
        function row(r) { return `
                    <button class="mj-row" data-act="edit" data-id="${r.id}">
                        <span class="tm">${esc(r.time)}</span>
                        ${!type ? `<span class="ty ty-${r.type}">${label(COND_TYPES, r.type)}</span>` : ''}
                        <span class="tx">${condText(r)}</span>
                    </button>`; }
    }
    function condText(r) {
        const memo = r.memo ? ` <span class="memo">${esc(r.memo)}</span>` : '';
        if (r.type === 'meal') return `<b>${label(MEAL_SLOTS, r.slot || '') || ''}</b>${memo}${(r.imgs || []).length ? `<span class="mj-cimgs">${r.imgs.map(p => imgTag(p)).join('')}</span>` : ''}`;
        if (r.type === 'medicine') return `<b>${esc(r.name || '')}</b>${memo}`;
        if (r.type === 'symptom') return `<b>${esc((r.tags || []).join(', ') || '—')}</b> ${r.level ? `<span class="lv">${'●'.repeat(r.level)}${'○'.repeat(5 - r.level)}</span>` : ''}${memo}`;
        if (r.type === 'mood') { const m = moodList().find(x => x[0] === r.mood) || ['', '', r.mood]; return `<span class="emo">${m[1]}</span> <b>${esc(m[2])}</b>${memo}`; }
        return memo;
    }
    function condForm(st) {
        const it = st.form, type = it.type;
        let fields = '';
        if (type === 'meal') fields = `
            ${chips('slot', MEAL_SLOTS, it.slot || guessSlot(), true)}
            <textarea data-f="memo" rows="2" placeholder="memo">${esc(it.memo || '')}</textarea>`;
        if (type === 'medicine') {
            const list = S().med_list.map(x => x.label);
            const picked = it.meds || (it.id && !it.meds && it.name ? it.name.split(/,\s*/).filter(n => list.includes(n)) : []);
            const other = it.meds ? (it.other || '') : (it.id && it.name ? it.name.split(/,\s*/).filter(n => !list.includes(n)).join(', ') : '');
            fields = `
                ${chips('meds', list.map(n => [n, n]), picked, false, '<button class="mj-chip add" data-act="add-med">+ add</button>')}
                <input data-f="other" placeholder="other" value="${esc(other)}">
                <textarea data-f="memo" rows="2" placeholder="memo">${esc(it.memo || '')}</textarea>`;
        }
        if (type === 'symptom') fields = `
            ${chips('tags', db.symptom_tags.map(t => [t, t]), it.tags || [], false, '<button class="mj-chip add" data-act="add-tag">+ tag</button>')}
            <div class="mj-sec">level</div>
            ${chips('level', [1, 2, 3, 4, 5].map(n => [String(n), '●'.repeat(n)]), it.level ? String(it.level) : '', true)}
            <textarea data-f="memo" rows="2" placeholder="memo">${esc(it.memo || '')}</textarea>`;
        if (type === 'mood') fields = `
            ${chips('mood', moodList().map(([k, e, l]) => [k, `<span class="emo">${e}</span> ${l}`]), it.mood || '', true)}
            <textarea data-f="memo" rows="2" placeholder="memo">${esc(it.memo || '')}</textarea>`;
        return `
            <div class="mj-form mj-card">
                <div class="mj-sec">${label(COND_TYPES, type)}</div>
                ${fields}
                ${whenRow(it.id ? it : { date: st.date })}
                ${formBtns(it)}
            </div>`;
    }
    function guessSlot() { const h = new Date().getHours(); return h < 11 ? 'breakfast' : h < 16 ? 'lunch' : h < 21 ? 'dinner' : 'night'; }

    const libType = st => (libTypes().find(x => x[1] === st.tab) || ['all'])[0];
    const firstImg = t => marksOf(t)[0] || '';
    const plainMemo = t => (t || '').split('\n').filter(l => !ROW_LINE.test(l)).join(' ').trim();
    const libCover = r => r.cover ? r.cover : (r.type === 'youtube' && ytId(r.url) ? `https://i.ytimg.com/vi/${ytId(r.url)}/mqdefault.jpg` : firstImg(r.memo));
    const titleKey = r => r.type + '|' + String(r.title || '').trim().toLowerCase();
    function libraryView(st) {
        if (st.form) return libForm(st);
        const t = libType(st);
        const year = String(new Date().getFullYear());
        const counts = libTypes().map(([k, l]) => [l, db.library.filter(x => x.type === k && (x.date || '').startsWith(year)).length]).filter(x => x[1]);
        return `
            <div class="mj-libtop">
                <input class="mj-libq" data-libq placeholder="search" value="${esc(st.q || '')}">
            </div>
            ${t === 'all' ? `<div class="mj-libstat">${year} · ${counts.length ? counts.map(([l, n]) => `${l} <b>${n}</b>`).join(' · ') : '아직 기록이 없어요'}</div>` : ''}
            <div class="mj-newbar">${t === 'all' ? '<button class="mj-add" data-act="lib-add">+ add</button>' : `<button class="mj-add" data-act="new" data-v="${t}">+ ${label(libTypes(), t)}</button>`}</div>
            <div class="mj-log mj-liblist">${libList(st)}</div>`;
    }
    function libList(st) {
        const t = libType(st), q = (st.q || '').trim().toLowerCase();
        // N회차: 같은 종류·제목을 날짜 순서대로 셈
        const nth = {}, total = {};
        db.library.slice().sort(byOldest).forEach(r => { const k = titleKey(r); total[k] = (total[k] || 0) + 1; nth[r.id] = total[k]; });
        const rows = db.library.filter(x => (t === 'all' || x.type === t) &&
            (!q || [x.title, x.creator, x.memo, (x.tags || []).join(' ')].join(' ').toLowerCase().includes(q))).sort(byNewest);
        if (!rows.length) return empty(q ? '찾는 기록이 없어요.' : '아직 없어요.');
        return rows.map((r, i) => {
            const cv = libCover(r), k = titleKey(r);
            return monthHead(rows, i) + `
            <button class="mj-lib" data-act="edit" data-id="${r.id}">
                ${cv ? imgTag(cv, 'thumb' + (r.type === 'youtube' && !r.cover ? ' wide' : '')) : ''}
                <span class="body">
                    <span class="tt">${esc(r.title)}${total[k] > 1 ? ` <em class="nth">${nth[r.id]}회차</em>` : ''}</span>
                    <span class="meta">${t === 'all' ? `<em class="mj-tag">${label(libTypes(), r.type)}</em>` : ''}<em class="mj-tag st-${r.status || 'want'}">${label(LIB_STATUS, r.status || 'want')}</em>${[r.creator, r.year].filter(Boolean).map(esc).join(' · ')}</span>
                    ${r.rating ? `<span class="mj-mini">${hearts(r.rating)}</span>` : ''}
                    ${plainMemo(r.memo) ? `<span class="tx">${esc(plainMemo(r.memo).slice(0, 120))}</span>` : ''}
                    ${marksOf(r.memo).length ? `<span class="tm">${marksOf(r.memo).length} photos</span>` : ''}
                    ${(r.tags || []).length ? `<span class="tags">${r.tags.map(x => '#' + esc(x)).join(' ')}</span>` : ''}
                    <span class="tm">${dayTitle(r.date)} · ${esc(r.time)}</span>
                </span>
            </button>`;
        }).join('');
    }
    function libForm(st) {
        const it = st.form, type = it.type || libType(st);
        const cv = it.preview || it.cover || (type === 'youtube' && ytId(it.url) ? `https://i.ytimg.com/vi/${ytId(it.url)}/mqdefault.jpg` : '');
        return `
            <div class="mj-form mj-card">
                <div class="mj-sec">${label(libTypes(), type)}</div>
                ${LIB_SEARCH[type] ? `
                <div class="mj-libsearch"><input data-ls placeholder="search" value=""><button class="mj-btn ghost" data-act="lib-go">Search</button></div>
                <div class="mj-libres"></div>` : ''}
                <div class="mj-libform">
                    <div class="cover">
                        ${cv ? `<img src="${esc(/^https?:|^blob:/.test(cv) ? cv : imgSrc(cv))}" alt="">` : '<span>cover</span>'}
                        <div class="cv-btns"><button class="mj-link" data-act="lib-cover">사진</button>${cv && !(type === 'youtube' && !it.cover && !it.preview) ? '<button class="mj-link" data-act="lib-uncover">빼기</button>' : ''}</div>
                    </div>
                    <div class="fields">
                        <input data-f="title" placeholder="title" value="${esc(it.title || '')}">
                        <div class="two"><input data-f="creator" placeholder="creator" value="${esc(it.creator || '')}"><input data-f="year" placeholder="year" value="${esc(it.year || '')}" inputmode="numeric"></div>
                        ${type === 'youtube' ? `<input data-f="url" placeholder="link" value="${esc(it.url || '')}">` : ''}
                    </div>
                </div>
                ${chips('status', LIB_STATUS, it.status || 'want', true)}
                <div class="mj-hearts-pick sm" data-hearts="rating" data-v="${it.rating || 0}">${Array.from({ length: 5 }, (_, i) => `<button data-act="heart" data-v="${i + 1}">${pixelHeart(i < (it.rating || 0))}</button>`).join('')}</div>
                <input data-f="tags" placeholder="#tags" value="${esc(Array.isArray(it.tags) ? it.tags.map(x => '#' + x).join(' ') : (it.tags || ''))}">
                <div class="mj-dedit" contenteditable="true" spellcheck="false">${diaryHtml({ body: it.memo || '', newUrls: it.newUrls })}</div>
                <div class="mj-dtools"><button class="mj-add" data-act="dy-photo">+ photo</button></div>
                ${whenRow(it)}
                ${formBtns(it)}
            </div>`;
    }
    // 작품 검색
    let libResults = [];
    async function libSearch(id, st, el) {
        const type = st.form.type || libType(st), kind = LIB_SEARCH[type];
        const q = (el.querySelector('[data-ls]') || {}).value;
        const box = el.querySelector('.mj-libres');
        if (!q || !q.trim() || !box) return;
        box.innerHTML = '<p class="mj-empty">searching…</p>';
        try {
            if (kind === 'book') {
                const r = await fetch('https://dapi.kakao.com/v3/search/book?size=8&query=' + encodeURIComponent(q), { headers: { Authorization: 'KakaoAK ' + KAKAO_KEY } });
                libResults = ((await r.json()).documents || []).map(x => ({ title: x.title, year: (x.datetime || '').slice(0, 4), creator: (x.authors || []).join(', '), cover: x.thumbnail || '' }));
            } else {
                const r = await fetch(`https://api.themoviedb.org/3/search/${kind}?api_key=${TMDB_KEY}&language=ko-KR&query=` + encodeURIComponent(q));
                libResults = ((await r.json()).results || []).slice(0, 8).map(x => ({ id: x.id, kind, title: x.title || x.name, year: (x.release_date || x.first_air_date || '').slice(0, 4),
                    creator: '', cover: x.poster_path ? 'https://image.tmdb.org/t/p/w200' + x.poster_path : '' }));
            }
            box.innerHTML = libResults.length ? libResults.map((x, i) => `
                <button class="mj-libres-item" data-act="lib-pick" data-i="${i}">
                    ${x.cover ? `<img src="${esc(x.cover)}" alt="">` : '<span class="no"></span>'}
                    <span><b>${esc(x.title)}</b><small>${[x.year, x.creator].filter(Boolean).map(esc).join(' · ')}</small></span>
                </button>`).join('') : '<p class="mj-empty">결과가 없어요.</p>';
        } catch (e) { box.innerHTML = '<p class="mj-empty">검색하지 못했어요.</p>'; }
    }
    async function libPick(id, st, el, i) {
        const x = libResults[i]; if (!x) return;
        keepForm(id);
        Object.assign(st.form, { title: x.title, year: x.year, creator: x.creator || st.form.creator, cover: x.cover, coverFile: null, preview: '' });
        if (x.kind) {           // 감독(영화) · 만든 사람(드라마·애니)
            try {
                const r = await fetch(`https://api.themoviedb.org/3/${x.kind}/${x.id}?api_key=${TMDB_KEY}&language=ko-KR&append_to_response=credits`);
                const d = await r.json();
                const who = x.kind === 'movie' ? ((d.credits && d.credits.crew) || []).find(c => c.job === 'Director') : (d.created_by || [])[0];
                if (who) st.form.creator = who.name;
            } catch (e) { /* 없으면 비워 둠 */ }
        }
        renderWin(id);
    }

    function outfitView(st) {
        if (st.form) {
            const it = st.form;
            const src = it.preview || (it.img ? imgSrc(it.img) : '');
            return `
                <div class="mj-form mj-card mj-outfit-form">
                    ${src ? `<img class="mj-outfit-big" src="${esc(src)}" ${it.img && !it.preview ? `onerror="this.onerror=null;this.src='${esc(repo.rawUrl(it.img))}'"` : ''} alt="">` : ''}
                    <button class="mj-link" data-act="pick">${it.id ? '사진 바꾸기' : '다른 사진 고르기'}</button>
                    ${whenRow(it)}
                    <textarea data-f="memo" rows="2" placeholder="memo">${esc(it.memo || '')}</textarea>
                    ${formBtns(it)}
                </div>`;
        }
        const rows = db.outfit.slice().sort(byNewest);     // 최신 날짜·시간이 맨 앞
        if (!rows.length) return empty('아직 없어요.');
        return `
            <div class="mj-outfits">
                ${rows.map(r => `
                    <button class="mj-outfit" data-act="edit" data-id="${r.id}">
                        ${imgTag(r.img)}
                        <span class="d">${r.date.slice(5).replace('-', '.')}</span>
                    </button>`).join('')}
            </div>`;
    }

    /* 투두 (Todo 카테고리와 같은 파일) — 오늘의 알림 · Daily 에서 씀 */
    async function loadTodos() {
        if (todos !== null) return;
        const { data, error } = await todoDb.from('todos').select('*').order('created_at', { ascending: true });
        if (error) todos = null;
        else todos = data || [];
        if (wins.diary) renderWin('diary');
        // 오늘의 알림 카드 · Daily 의 할 일도 지금 상태로 다시
        const np = root.querySelector('.mj-noti-panel'); if (np) notiRender(np);
    }

    /* ---------------- 하시온(내 여보♡): 메시지 · 편지 ----------------
       기록은 minjung/letters.json · 캐릭터는 minjung/sion.json
       보내기·편지 받기 = 저장소에 내 글 커밋 → GitHub Actions(letter.yml) 실행 → 끝나면 새로 불러옴
       새 메시지: 화면 위 알림 띠 + 웹앱 알림(sw.js, 켜 두었을 때) */
    const VAPID_PUBLIC = 'BErSE-Jfh-4jLGhteoW66_JV5rrta3rNeHaqBaHNBsS1hLsjVaG9UAtNT5fxYjtwlC5uPay67lYXdzkUF2zG7S4';
    const PUSH_FILE = 'minjung/push.json';
    const sion = { data: null, cfg: null, wait: {}, timer: null, last: Promise.resolve(), lastAi: null, lastLetters: null, push: null };
    const SION_CACHE = 'mj_sion_cache';   // 마지막으로 받은 메시지·설정 (창을 열 때 '불러오는 중' 없이 바로)
    try { const c = JSON.parse(localStorage.getItem(SION_CACHE) || 'null'); if (c && c.data) { sion.data = c.data; sion.cfg = c.cfg || null; } } catch (e) {}
    const contact = () => (sion.cfg && sion.cfg.contact) || '내 여보♡';
    // BANG에서 넣은 시온 프로필 사진 (없으면 기본 아이콘)
    const sionPhoto = () => sion.cfg && sion.cfg.photo ? imgTag(sion.cfg.photo, 'sn-photo-img') : '';
    const sionName = () => (sion.cfg && sion.cfg.short) || '시온';
    const PHOTO_RE = /^\(\s*사진\s*[:：]\s*([\s\S]+?)\s*\)$/;
    const IMG_SVG = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="m3.5 16 5-5 4 4 3-3 5 5"/><circle cx="15.5" cy="9" r="1.5"/></svg>';
    const KK = {   // 카톡처럼 위 헤더 아이콘
        back: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
        search: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6"/><path d="m15.2 15.2 4.8 4.8"/></svg>',
        phone: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z"/></svg>',
        up: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
        hash: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 4 7 20M17 4l-2 16M4 9h16M3 15h16"/></svg>',
        smile: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 9.5v1M15 9.5v1M8.5 14.5c1.9 2 5.1 2 7 0"/></svg>',
        chat: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 4C7 4 3 7.1 3 11c0 2.3 1.4 4.3 3.6 5.6L6 20l4-2.2c.6.1 1.3.2 2 .2 5 0 9-3.1 9-7s-4-7-9-7z"/></svg>',
        menu: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
        mic: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
        keypad: '<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><circle cx="6" cy="5" r="1.6"/><circle cx="12" cy="5" r="1.6"/><circle cx="18" cy="5" r="1.6"/><circle cx="6" cy="11" r="1.6"/><circle cx="12" cy="11" r="1.6"/><circle cx="18" cy="11" r="1.6"/><circle cx="6" cy="17" r="1.6"/><circle cx="12" cy="17" r="1.6"/><circle cx="18" cy="17" r="1.6"/></svg>',
        speaker: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>',
        hang: '<svg viewBox="0 0 24 24" width="30" height="30" fill="#fff"><path d="M12 9c-2.6 0-5.1.5-7.4 1.5-.7.3-1.1 1-1.1 1.8v2.3c0 .8.7 1.4 1.5 1.3l2.9-.4c.7-.1 1.2-.7 1.2-1.4v-1.6c1.9-.6 3.9-.6 5.8 0v1.6c0 .7.5 1.3 1.2 1.4l2.9.4c.8.1 1.5-.5 1.5-1.3v-2.3c0-.8-.4-1.5-1.1-1.8C17.1 9.5 14.6 9 12 9z"/></svg>',
        pick: '<svg viewBox="0 0 24 24" width="30" height="30" fill="#fff"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z"/></svg>'
    };
    const SN_SVG = {
        search: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4.5 4.5"/></svg>',
        heart: on => `<svg viewBox="0 0 24 24" width="16" height="16" fill="${on ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M12 19.5s-7-4.3-7-9.4A3.9 3.9 0 0 1 12 7.8a3.9 3.9 0 0 1 7 2.3c0 5.1-7 9.4-7 9.4z"/></svg>`,
        bell: on => `<svg viewBox="0 0 24 24" width="16" height="16" fill="${on ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 16.5h11l-1.3-1.8V10.5a4.2 4.2 0 0 0-8.4 0v4.2z"/><path d="M10.5 19a1.6 1.6 0 0 0 3 0"/></svg>`
    };
    /* 메시지 · 대화 메뉴 (☰): 두 채팅방이 같은 순서 · 같은 아이콘 — status.js 의 CHAT_MENU 와 똑같이 맞춰 둠
       하트 모아 보기 → 메시지 삭제 → 알림(메시지만) → AI 설정(대화만) → 채팅방 설정 → 건너가기 */
    const CM_SVG = b => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${b}</svg>`;
    const CM_ICON = {
        fav: on => CM_SVG(`<path d="M12 19.5s-7-4.3-7-9.4A3.9 3.9 0 0 1 12 7.8a3.9 3.9 0 0 1 7 2.3c0 5.1-7 9.4-7 9.4z"${on ? ' fill="currentColor"' : ''}/>`),
        del: () => CM_SVG('<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12M10.5 10.5v5.5M13.5 10.5v5.5"/>'),
        push: on => CM_SVG(`<path d="M6.5 16.5h11l-1.3-1.8V10.5a4.2 4.2 0 0 0-8.4 0v4.2z"${on ? ' fill="currentColor"' : ''}/><path d="M10.5 19a1.6 1.6 0 0 0 3 0"/>`),
        ai: () => CM_SVG('<path d="M12 4.5 13.6 9l4.4 1.6-4.4 1.6L12 16.7l-1.6-4.5L6 10.6 10.4 9z"/><path d="M18 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>'),
        set: () => CM_SVG('<path d="M5 7h9M18 7h1M5 12h3M12 12h7M5 17h11M20 17h-1"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="17" r="2"/>'),
        cat: () => CM_SVG('<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>'),
        go: () => CM_SVG('<path d="M12 4.5c-4.7 0-8.5 2.9-8.5 6.5 0 2.1 1.3 4 3.4 5.2L6.3 19.5l3.8-2.1c.6.1 1.2.2 1.9.2 4.7 0 8.5-2.9 8.5-6.6s-3.8-6.5-8.5-6.5z"/>')
    };
    function chatMenu(o, here) {
        const it = [];
        if (o.fav) it.push({ icon: CM_ICON.fav(o.fav[0]), label: o.fav[0] ? '하트 모아 보기 닫기' : '하트 모아 보기', run: o.fav[1] });
        if (o.del) it.push({ icon: CM_ICON.del(), label: o.del[0] ? '삭제 그만' : '메시지 삭제', run: o.del[1] });
        if (o.push) it.push({ icon: CM_ICON.push(o.push[0]), label: o.push[0] ? '알림 끄기' : '알림 켜기', run: o.push[1] });
        if (o.ai) it.push({ icon: CM_ICON.ai(), label: 'AI 설정', run: o.ai });
        if (o.set) it.push({ icon: CM_ICON.set(), label: '채팅방 설정', run: o.set });
        if (o.go) it.push({ icon: CM_ICON.go(), label: here === 'message' ? '대화로 가기' : '메시지로 가기', run: o.go, cls: 'go' });
        if (CAT && window.openSide) it.push({ icon: CM_ICON.cat(), label: '카테고리', run: () => window.openSide(), cls: 'go' });   // 사이트 다른 화면으로
        return it;
    }
    /* 공감(반응) 이모티콘: 카톡처럼 말풍선에 하나씩 · 메시지와 Status 대화 같은 목록
       민정 반응 = fav(❤️, 예전 하트 그대로) 또는 rm · 시온 반응 = rs (시온 AI가 가끔 민정 말에) */
    const REACTS = ['❤️', '👍', '😆', '😮', '😢', '🥺'];
    const myReact = r => (r && (r.rm || (r.fav ? '❤️' : ''))) || '';
    // 이모티콘은 어느 기기에서든 아이폰(애플) 그림으로 · 못 불러오면 그 기기 글자 이모티콘
    const EMO_CDN = 'https://cdn.jsdelivr.net/npm/emoji-datasource-apple@15.1.2/img/apple/64/';
    const emoCode = (e, fe) => [...e].map(c => c.codePointAt(0).toString(16)).filter(h => fe || h !== 'fe0f').join('-');
    const emoImg = e => `<img class="emo" src="${EMO_CDN + emoCode(e, true)}.png" data-n="${EMO_CDN + emoCode(e, false)}.png" alt="${esc(e)}" draggable="false" onerror="var n=this.dataset.n;if(n&&n!==this.src){this.dataset.n='';this.src=n}else this.replaceWith(this.alt)">`;
    // 내 폰 이모티콘(키보드)으로 고른 것: 첫 글자 하나 (합친 이모티콘도 한 글자로)
    const firstEmo = t => { t = String(t || '').trim(); if (!t) return ''; try { return [...new Intl.Segmenter('ko', { granularity: 'grapheme' }).segment(t)][0].segment; } catch (e) { return [...t][0]; } };
    function setReact(x, e) {   // 같은 걸 다시 누르면 빼기
        const cur = myReact(x);
        delete x.rm; delete x.fav;
        if (!e || e === cur) return;
        if (e === '❤️') x.fav = true; else x.rm = e;
    }
    function reactPill(r) {
        const m = myReact(r), s = r.rs || '';
        if (!m && !s) return '';
        const who = [m && '나 ' + m, s && contact() + ' ' + s].filter(Boolean).join(' · ');
        const list = [...new Set([s, m].filter(Boolean))];   // 카톡처럼: 말풍선 밑 회색 알약 [이모티콘 숫자]
        return `<i class="mj-re" title="${esc(who)}" aria-label="${esc(who)}">${list.map(emoImg).join('')}<small>${(m ? 1 : 0) + (s ? 1 : 0)}</small></i>`;
    }
    // 새벽 5시 전은 아직 '어제' 밤 (스크립트와 같은 규칙)
    const sionLetterDay = () => keyOf(new Date(Date.now() - 5 * 3600000));
    function sionSeen() { try { return localStorage.getItem(SION_SEEN) || ''; } catch (e) { return ''; } }
    const lastAi = () => { const c = (sion.data && sion.data.chat) || []; for (let i = c.length - 1; i >= 0; i--) if (c[i].from === 'ai') return c[i]; return null; };
    function sionUnread() { const a = lastAi(); return !!a && a.at > sionSeen(); }
    function sionMarkSeen() {
        const a = lastAi(); if (!a) return;
        try { localStorage.setItem(SION_SEEN, a.at); } catch (e) {}
        drawSionBtn();
    }
    // 첫 화면 퀘스트 아래 버튼
    function drawSionBtn() {
        const b = $('mj-sion'); if (!b) return;
        // 2026.01.02(처음 만난 날)을 1일로 센 날짜
        const [y, m, d] = ((sion.cfg && sion.cfg.since) || '2026-01-02').split('-').map(Number);
        const now = new Date(), days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(y, m - 1, d)) / 86400000) + 1;
        b.innerHTML = `<span class="mj-ico">${pixelHeart(true)}</span><span class="n">${days}</span>`;
        b.title = contact() + ' · ' + days + '일';
        b.classList.toggle('unread', sionUnread());
    }
    async function loadSion(quiet, force) {
        let oldIds = null;   // 시온 새 말풍선 → 하나씩 (sionStagger) · try 밖에서도 씀
        try {
            const [d, c] = await Promise.all([repo.readJSON(SION_DATA, {}), repo.readJSON(SION_CFG, null)]);
            sion.lastServer = d;   // 보내기 줄: 이미 들어간 말 확인용
            // 방금 저장한 직후엔 GitHub가 잠깐 옛 내용을 줄 때가 있음 → 30초 동안은 화면을 되돌리지 않음 (시온 새 글은 force 로 바로)
            oldIds = sion.data ? new Set((sion.data.chat || []).map(r => r.id)) : null;
            if (force || !(sion.writeAt && Date.now() - sion.writeAt < 30000)) { const oldSt = sion.data && sion.data.status; sion.data = Object.assign({ letters: {}, chat: [] }, d || {}); keepPending(oldSt); }
            if (c) { if (emoQ.length) emoQ.forEach(f => f(c)); sion.cfg = c; WIN.sion.title = contact(); stkApply(); }   // 아직 저장 줄에 있는 이모티콘 고친 것은 새로 받은 설정에도
            try { localStorage.setItem(SION_CACHE, JSON.stringify({ data: sion.data, cfg: sion.cfg })); } catch (e) {}
        } catch (e) { console.error(e); if (!sion.data) sion.data = { letters: {}, chat: [] }; }
        outMerge(sion.lastServer); sionFlush(); sionDedupe();
        if (oldIds) sionStagger(oldIds);   // 못 보낸 말 다시 화면에 · 차례대로 이어서 · 연달아 같은 말 지움
        sionCheckNew(quiet);
        sionReplyResume();
        xlRegister();   // X 비번 맡겼으면 이 기기도 쪽지 받게
        drawSionBtn();
        const typingIn = w => w && w.el.contains(document.activeElement) && document.activeElement.matches('[data-sn=q], [data-sn=lreply], [data-sn=lwbody], [data-sn=lwdate], [data-sn=msg], [data-call=in]');
        if (emoSt && !emoSt.el.contains(document.activeElement)) emoSt.draw();   // 이모티콘 편집 화면도 새 키워드 · 묶음으로
        if (wins.sion && !typingIn(wins.sion)) renderWin('sion');
        if (wins.diary && (wins.diary.st.tab === 'Daily' || wins.diary.st.tab === 'Letter') && !typingIn(wins.diary)) renderWin('diary');
        callAfterLoad();
        if (wins.bang && !wins.bang.el.contains(document.activeElement) && wins.bang.st.mdraft == null && !(wins.bang.st.pd && Object.keys(wins.bang.st.pd).length)) renderWin('bang');
        sionOpenFromNotice();
        if (statusOnData) { try { statusOnData(); } catch (e) { statusOnData = null; } }   // 닫힌 Status 화면이면 그만 부름
        if (sionFirstR) { const r = sionFirstR; sionFirstR = null; r(); }
    }
    /* 날씨 위치 — 마이홈과 같은 기억 칸(mh-place: { p, t })과 시온 설정(sion.json place: { name, lat, lon, at })
       t·at = 그 위치로 정한 때. 마이홈·김민정 어디서 바꾸든 더 최근 것을 둘 다 따라감 */
    const WMO_DESC = [[[0], '맑음'], [[1, 2], '구름 조금'], [[3], '흐림'], [[45, 48], '안개'], [[51, 53, 55, 56, 57], '이슬비'],
        [[61, 63, 65, 66, 67], '비'], [[71, 73, 75, 77, 85, 86], '눈'], [[80, 81, 82], '소나기'], [[95, 96, 99], '뇌우']];
    const wdesc = c => (WMO_DESC.find(([cs]) => cs.includes(c)) || [0, ''])[1];
    const localPlace = () => { try { return JSON.parse(localStorage.getItem('mh-place') || 'null') || null; } catch (e) { return null; } };
    const setLocalPlace = (p, t) => { try { localStorage.setItem('mh-place', JSON.stringify({ p, t })); localStorage.setItem('mh-geo-asked', '1'); } catch (e) {} };
    async function placeName(lat, lon) {
        try {
            const r = await fetch('https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=' + lat + '&longitude=' + lon + '&localityLanguage=ko');
            if (r.ok) { const j = await r.json(); const strip = t => String(t || '').replace(/(특별자치시|특별자치도|특별시|광역시)$/, '').trim(); const city = strip(j.city || j.principalSubdivision), loc = String(j.locality || '').trim(); return [city, loc && loc !== j.city ? loc : ''].filter(Boolean).join(' ') || '현재 위치'; }
        } catch (e) {}
        return '현재 위치';
    }
    async function fetchWeather(pl) {   // 서버 아침 알림(letter.py)과 같은 모양
        try {
            const r = await fetch('https://api.open-meteo.com/v1/forecast?latitude=' + pl.lat + '&longitude=' + pl.lon +
                '&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FSeoul&forecast_days=2');
            if (!r.ok) return null;
            const w = await r.json(), d = w.daily;
            const day = i => ({ code: d.weather_code[i], desc: wdesc(d.weather_code[i]), max: Math.round(d.temperature_2m_max[i]), min: Math.round(d.temperature_2m_min[i]), rain: d.precipitation_probability_max[i] });
            return Object.assign(day(0), { place: pl.name, now: Math.round(w.current.temperature_2m), tomorrow: day(1) });
        } catch (e) { return null; }
    }
    function placeMenu(el, after) {
        const cur = (sion.cfg && sion.cfg.place) || {};
        showPick(el, [
            { label: '현재 위치로 다시 설정', run: () => resetPlace(after) },
            { small: true, label: '지금: ' + esc(cur.name || ((localPlace() || {}).p || {}).name || '부산 동구') }
        ], 'Weather');
    }
    function resetPlace(after) {
        if (sionNeedToken()) return;
        if (!navigator.geolocation) { mjAlert('이 기기에서는 위치를 쓸 수 없어요.'); return; }
        toast('위치 찾는 중…');
        navigator.geolocation.getCurrentPosition(async pos => {
            const lat = +pos.coords.latitude.toFixed(3), lon = +pos.coords.longitude.toFixed(3), at = Date.now();
            const name = await placeName(lat, lon);
            setLocalPlace({ name, lat, lon }, at);
            const r1 = v => Math.round(v * 10) / 10, next = { name, lat: r1(lat), lon: r1(lon), at };
            if (sion.cfg) sion.cfg.place = next;
            const k = todayKey(), w = await fetchWeather(next);
            try {
                await repo.commit('김민정: 날씨 위치 다시 설정 ' + name, {}, { [SION_CFG]: { fallback: {}, mutate: c => { c.place = next; return c; } } });
                if (w && briefs()[k]) {
                    const apply = d => { if (d.briefs && d.briefs[k]) d.briefs[k].weather = w; };
                    apply(sion.data); if (after) after(); sionRefresh();
                    sionCommit('오늘 날씨 (' + name + ')', apply).catch(e => console.warn('brief weather', e));
                }
                toast(name + ' 날씨로 바꿨어요');
            } catch (e) { mjAlert('저장하지 못했어요.\n' + (e.message || e)); }
        }, () => mjAlert('위치를 받지 못했어요.\n이 기기 설정에서 위치 권한을 허용해 주세요.'), { enableHighAccuracy: false, timeout: 15000, maximumAge: 0 });
    }
    // 새로 온 메시지·편지 → 화면 위 알림 띠 (지금 보고 있는 탭이면 생략)
    // 날씨 위치: 마이홈에서 허용한 이 기기 위치(동네 정도로 반올림)를 시온 설정에 저장 → 아침 알림·날씨 알림이 그 위치로
    function syncPlace(fresh) {
        if (!sion.cfg || !window.ghdb.hasToken() || syncPlace.busy) return;
        // 위치를 이미 허용한 기기면 조용히 지금 위치를 다시 받아서 (마이홈과 같은 기억 칸에) 반영
        if (!fresh && !syncPlace.asked && navigator.geolocation && navigator.permissions) {
            syncPlace.asked = true;
            navigator.permissions.query({ name: 'geolocation' }).then(st => {
                if (st.state !== 'granted') return;
                navigator.geolocation.getCurrentPosition(async pos => {
                    const lat = +pos.coords.latitude.toFixed(3), lon = +pos.coords.longitude.toFixed(3);
                    const oldC = localPlace() || {}, old = oldC.p;
                    const same = old && Math.abs(old.lat - lat) < 0.01 && Math.abs(old.lon - lon) < 0.01;
                    if (same) { syncPlace(true); return; }                       // 그대로면 '정한 때'를 바꾸지 않음
                    let name = '현재 위치';
                    if (name === '현재 위치') try {
                        const r = await fetch('https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=' + lat + '&longitude=' + lon + '&localityLanguage=ko');
                        if (r.ok) { const j = await r.json(); const strip = t => String(t || '').replace(/(특별자치시|특별자치도|특별시|광역시)$/, '').trim(); const city = strip(j.city || j.principalSubdivision), loc = String(j.locality || '').trim(); name = [city, loc && loc !== j.city ? loc : ''].filter(Boolean).join(' ') || name; }
                    } catch (e) {}
                    try { localStorage.setItem('mh-place', JSON.stringify({ p: { name, lat, lon }, t: Date.now() })); } catch (e) {}
                    syncPlace(true);
                }, () => {}, { enableHighAccuracy: false, timeout: 10000, maximumAge: 30 * 60000 });
            }).catch(() => {});
        }
        const lc = localPlace() || {}, p = lc.p, lt = lc.t || 0;
        const cur = sion.cfg.place || {}, rt = cur.at || 0;
        // 마이홈이나 다른 기기에서 더 최근에 정한 위치면 이 기기도 그걸 따름
        if (cur.lat && cur.lon && (!p || rt > lt)) { setLocalPlace({ name: cur.name || '', lat: cur.lat, lon: cur.lon }, rt); return; }
        if (!p || !p.lat || !p.lon) return;
        const r = v => Math.round(v * 10) / 10;
        const next = { name: p.name || '', lat: r(p.lat), lon: r(p.lon), at: lt };
        if (cur.lat === next.lat && cur.lon === next.lon && cur.name === next.name) return;
        syncPlace.busy = true;
        repo.commit('김민정: 날씨 위치', {}, { [SION_CFG]: { fallback: {}, mutate: c => { c.place = next; return c; } } })
            .then(() => { sion.cfg.place = next; }, e => console.warn('place', e)).finally(() => { syncPlace.busy = false; });
    }
    function sionCheckNew(quiet) {
        syncPlace();
        const a = lastAi(), today = sion.data.letters[sionLetterDay()];
        const first = sion.lastAi === null;
        const viewing = tab => wins.sion && wins.sion.st.tab === tab && document.visibilityState === 'visible';
        drawNoti();
        const briefShown = !quiet && briefBanner();
        if (briefShown) {
            // 아침 알림 띠에 시온 아침 메시지도 같이 보이니까 메시지 띠는 생략
        } else if (a && a.id !== sion.lastAi && !quiet && (first ? sionUnread() : true) && !viewing('Message') && !root.querySelector('.sn-banner.open') && !(a.slot === 'morning' && briefs()[todayKey()])) {
            const run = sion.data.chat.filter(r => r.from === 'ai' && r.at === a.at);
            sionBanner(run.map(r => PHOTO_RE.test(r.text) ? '사진' : r.text).join(' '), 'Message');
        } else if (today && sion.lastLetters !== null && !sion.lastLetters && !(wins.diary && wins.diary.st.tab === 'Letter')) sionBanner('편지가 도착했어요 ♡', null, { run: () => openArchive('Letter') });
        // 대화(Status) 새 말도 화면 위 알림 띠 — Status 를 보고 있으면 생략 (거기서 바로 보이니까)
        const tk = ((sion.data.status || {}).talk || []).filter(r => r.from === 'ai' && r.kind !== 'act' && noOoc(r.text || '')), lt = tk[tk.length - 1];
        if (lt && sion.lastTalk != null && lt.id !== sion.lastTalk && !quiet && !briefShown && !document.getElementById('mj-status') && !root.querySelector('.sn-banner.open')) {
            const run = tk.filter(r => r.at === lt.at || (r.at > (sion.lastTalkAt || '')));
            sionBanner((run.length ? run : [lt]).map(r => r.stk ? '이모티콘' : r.img ? '사진' : noOoc(r.text)).join(' '), null, { run: () => openStatus(true) });
        }
        sion.lastTalk = lt ? lt.id : ''; sion.lastTalkAt = lt ? lt.at : '';
        sion.lastAi = a ? a.id : '';
        sion.lastLetters = !!today;
    }
    // 화면 위 알림 띠 (아이폰 알림처럼): 프사 · 이름 · 내용 한두 줄
    function sionBanner(text, tab, o) {
        o = o || {};
        root.querySelectorAll('.sn-banner').forEach(x => x.remove());
        const el = document.createElement('button');
        el.className = 'sn-banner';
        const ph = sionPhoto();
        el.innerHTML = `<span class="ic${ph ? ' ph' : ''}">${ph || o.icon || iconHtml('sion')}</span><span class="tx"><b>${esc(o.title || contact())}</b><span>${esc(text)}</span></span><span class="tm">지금</span>`;
        el.addEventListener('click', () => { el.remove(); if (o.run) o.run(); else window.__openSion(tab); });
        root.appendChild(el);
        setTimeout(() => el.classList.add('out'), 6200);
        setTimeout(() => el.remove(), 6600);
    }
    // 알림을 눌러서 들어왔으면 그 탭으로 열기
    function sionOpenFromNotice() {
        let tab = null;
        try { tab = sessionStorage.getItem('sion_open'); sessionStorage.removeItem('sion_open'); } catch (e) {}
        if (tab) window.__openSion(tab);
    }
    // 시온 새 글: GitHub가 저장 직후 잠깐 옛 파일을 줄 때가 있어서, 바뀐 게 보일 때까지 몇 번 다시 읽음
    const sionSig = () => {
        const d = sion.data || {}, c = d.chat || [];
        return [c.length, (c[c.length - 1] || {}).id, JSON.stringify((d.calls || []).map(x => [x.status, (x.lines || []).length])),
            JSON.stringify(Object.keys(d.letters || {}).map(k => (d.letters[k].replies || []).length)), Object.keys(d.briefs || {}).length, (d.status && d.status.sion && d.status.sion.at) || '', ((d.status && d.status.talk) || []).length].join('|');
    };
    async function sionFresh(tries) {
        const before = sionSig();
        for (let i = 0; i < (tries || 6); i++) {
            if (i) await new Promise(r => setTimeout(r, 2500));
            if (!root.isConnected) return;
            await loadSion(false, true);
            if (sionSig() !== before) return true;
        }
        return false;
    }
    window.__sionPush = () => { if (root.isConnected) sionFresh(8); };
    // 알림 · 띠 · 버튼에서 여는 곳: 메시지 · 전화 → #message, 대화 → #talk, 편지 · 오늘 알림 → 이 방 (Diary · 알림판)
    window.__openSion = tab => {
        if (!root.isConnected) return;
        if (tab === 'Status') goTalk();
        else if (tab === 'Notice') notiOpen(todayKey());
        else if (tab === 'Letter') openArchive('Letter');
        else if (tab === 'Call') { if (EMBED === 'sion') loadSion(true, true).then(() => callCheckRing(true)); else goMessage('Call'); }
        else goMessage();
    };
    function openSion(tab) {
        if (tab === 'Status') { openStatus(); return; }
        const fresh = !wins.sion;
        openWin('sion');
        const st = wins.sion.st;
        if (fresh) Object.assign(st, { ldate: sionLetterDay(), stick: true, draft: '', ldraft: '', q: '', searching: false, favs: false, lfavs: false });
        st.tab = 'Message'; st.stick = true;
        if (st.view !== 'call' && st.view !== 'ring') st.view = 'chat';   // 통화 중이면 통화 화면 그대로
        renderWin('sion');
        root.querySelectorAll('.sn-banner').forEach(x => x.remove());
        if (!sion.data) loadSion();
    }
    // 시온 창 + Diary 창(Daily·Letter 보고 있을 때) 다시 그리기
    function sionRefresh() {
        if (wins.sion) renderWin('sion');
        if (wins.diary && (wins.diary.st.tab === 'Daily' || wins.diary.st.tab === 'Letter')) renderWin('diary');
    }
    // Daily · Letter 는 Diary 창으로
    function openArchive(tab, extra) {
        openWin('diary');
        const st = wins.diary.st;
        st.tab = tab; Object.assign(st, { ldate: st.ldate || sionLetterDay() }, extra || {});
        renderWin('diary');
        if (!sion.data) loadSion();
    }
    // 공감 알약을 말풍선 '진짜 테두리' 바로 밑에: 테마 말풍선은 그림(토끼·케이크 등)까지 칸에 들어 있어서,
    // 글자 칸 기준으로 위로 끌어올리고 옆도 글자 시작 쪽에 맞춤 (그림 여백은 안 셈)
    function placeRe(box) {
      if (!box) return;
      const rows = [...box.querySelectorAll('.sn-rerow, .st-rerow')];
      rows.forEach(el => { el.style.marginTop = ''; el.style.marginBottom = ''; el.style.paddingLeft = ''; el.style.paddingRight = ''; });
      const plan = rows.map(el => {
        const row = el.previousElementSibling, bub = row && row.querySelector('.st-talk-b, .sn-b, .sn-img');
        if (!bub) return null;
        const cs = getComputedStyle(bub), b = bub.getBoundingClientRect(), r = el.getBoundingClientRect();
        const img = cs.borderImageSource && cs.borderImageSource !== 'none';
        const pb = parseFloat(cs.paddingBottom) || 0, pl = parseFloat(cs.paddingLeft) || 0, pr = parseFloat(cs.paddingRight) || 0;
        const bottom = img ? b.bottom - Math.max(0, pb - 10) : b.bottom;   // 테두리 = 글자 밑 10px 쯤
        const you = el.classList.contains('you') || el.classList.contains('si');
        const left = img ? b.left + Math.max(0, pl - 12) : b.left, right = img ? b.right - Math.max(0, pr - 12) : b.right;
        return { el, dy: bottom + 3 - r.top, you, pad: you ? left - r.left : r.right - right };
      });
      plan.forEach(p => { if (!p) return; p.el.style.marginTop = p.dy + 'px'; if (p.dy < 0) p.el.style.marginBottom = (-p.dy + 4) + 'px';   /* 끌어올린 만큼 아래는 비워 둠 (다음 말풍선이 그림에 안 겹치게) */ if (p.you) p.el.style.paddingLeft = Math.max(0, p.pad) + 'px'; else p.el.style.paddingRight = Math.max(0, p.pad) + 'px'; });
    }
    // 찾기 칸: 유리 물방울 (find-fx.js) — 비워 두면 ♡ · 시온 · 나 물방울이 나와서 그 안에서만 찾기
    const SN_FIND = [{ k: 'fav', icon: '♡', label: '하트' }, { k: 'si', icon: '🐱', label: '시온' }, { k: 'me', icon: '🐰', label: '나' }];
    function sionFindFx(w) {
        const qi = w.el.querySelector('[data-sn=q]'); if (!qi || !window.FindFx) return;
        const st = w.st, chat = st.tab !== 'Letter';
        FindFx.attach(qi, { layers: chat ? SN_FIND : [], cur: () => (chat && st.who) || null, arrive: st.ffArrive, chipNew: st.ffChip,
            pick: k => { st.who = k; st.ffChip = !!k; st.stick = true; renderWin('sion'); const q = w.el.querySelector('[data-sn=q]'); if (q) q.focus(); FindFx.grow(w.el.querySelector('.sn-results')); } });
        st.ffArrive = st.ffChip = false;
    }
    function sionAfterRender(w) {
        const kl = w.el.querySelector('.kk-lines');   // 통화 중: 맨 아래 보고 있었으면 새 말 따라 내려가고, 위로 올려 보던 중이면 그 자리
        if (kl) {   // 새 말(시온 · 내 말)이 들어오면 위를 보던 중이어도 맨 아래로
            const fb = w.st.linesFromBottom, grew = w.st.linesN != null && kl.querySelectorAll('p:not(.kk-dots):not(.kk-hear)').length > w.st.linesN;
            if (grew || fb == null || fb < 40) { if (kl.scrollHeight - kl.scrollTop - kl.clientHeight > 1) kl.scrollTop = kl.scrollHeight; }
            else if (!kl.__k) kl.scrollTop = kl.scrollHeight - kl.clientHeight - fb;   // 통째로 새로 그려졌을 때만 보던 자리로
            kl.__k = true;   // 위로 보는 중엔 손대지 않음 (같은 칸을 그대로 두니 자리도 그대로 · 스크롤이 안 멈춤)
        }
        sionFindFx(w);
        const c = w.el.querySelector('.sn-chat');
        placeRe(c);
        if (c && c.classList.contains('kk-log')) {   // 통화 기록은 대화창처럼 맨 아래에 붙잡지 않음 (처음엔 맨 위부터 · 다시 그려도 보던 자리)
            c.scrollTop = w.st.logTop != null ? w.st.logTop : 0;
            return;
        }
        if (c && w.st.stick === false && w.st.chatFromBottom != null) c.scrollTop = c.scrollHeight - c.clientHeight - w.st.chatFromBottom;
        if (c && w.st.stick !== false) {
            c.scrollTop = c.scrollHeight;
            // 키보드가 올라오거나 창 크기가 바뀌어도 맨 아래 그대로
            if (window.ResizeObserver && !c.__ro) { const ro = c.__ro = new ResizeObserver(() => { if (!c.isConnected) return ro.disconnect(); if (w.st.stick !== false && !c.classList.contains('kk-log')) c.scrollTop = c.scrollHeight; }); ro.observe(c); }
            // 사진·프사가 늦게 불러와져 높이가 바뀌어도 맨 아래 그대로
            c.querySelectorAll('img').forEach(i => { if (!i.complete) i.addEventListener('load', () => { if (w.st.stick !== false && c.isConnected) c.scrollTop = c.scrollHeight; }, { once: true }); });
        }
        if (w.st.tab === 'Message' && sion.data && document.visibilityState === 'visible') sionMarkSeen();
        emoSwipeSion(w);
        const t = w.el.querySelector('[data-sn=msg]');
        if (t && t.value) { t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 110) + 'px'; } else if (t) t.style.height = '';   // 보내고 비면 한 줄로
    }
    // 보낸 말풍선이 입력칸에서 '슉' 올라오게: 화면에 보이는 앞 말풍선들은 새 말풍선 높이만큼 아래에서 같이 밀려 올라가고,
    // 새 말풍선은 오른쪽 아래(입력칸 쪽)에서 살짝 작게 시작해 제자리로 — 다시 그린 뒤 맨 아래로 스크롤한 상태에서 부름 (대화 iframe 도 같이 씀)
    function swoosh(c, ids) {
        if (!c || !ids || !ids.length || !c.animate) return;
        const win = c.ownerDocument.defaultView || window;
        if (win.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const kids = [...c.children], idOf = el => el.dataset && (el.dataset.mid || el.dataset.tid);
        const first = kids.findIndex(el => ids.includes(idOf(el))); if (first < 0) return;
        const cb = c.getBoundingClientRect(), top = kids[first].getBoundingClientRect().top, bottom = kids[kids.length - 1].getBoundingClientRect().bottom;
        // 앞 말풍선이 실제로 밀려 올라간 만큼 (짧은 대화라 스크롤이 없으면 0) · 새 말풍선은 그보다 조금 더 아래에서
        // 아이메시지처럼: 새 말풍선은 입력칸 쪽에서 곧게 위로 (옆으로 안 흔들림) · 앞 말풍선은 같이 밀려 올라감
        // 새 말풍선은 대화칸 밖(아래)으로 안 나가게 조금만 (밖으로 나가면 아이폰이 화면 전체를 밀어 올렸다 내림)
        const H = Math.max(0, bottom - top), shift = Math.min(H, c.scrollTop), from = Math.min(shift, 18);
        const ease = 'cubic-bezier(.22, 1, .36, 1)', dur = 420;
        kids.forEach((el, i) => {
            const r = el.getBoundingClientRect(); if (r.bottom < cb.top - shift || r.top > cb.bottom + 4) return;
            if (i < first) { if (shift >= 2) el.animate([{ transform: `translateY(${shift}px)` }, { transform: 'none' }], { duration: dur, easing: ease }); }
            else el.animate([{ transform: `translateY(${from}px) scale(.96)`, opacity: 0, transformOrigin: '100% 100%' }, { opacity: 1, offset: .4 }, { transform: 'none', opacity: 1, transformOrigin: '100% 100%' }], { duration: dur + (i - first) * 40, easing: ease });
        });
    }
    window.__chSwoosh = swoosh;
    window.__chMorph = morph;
    // 아래 칸(이모티콘) 부드럽게 열고 닫기: 높이를 시트처럼 (+ 시트와 같은 곡선) · 그동안 대화는 맨 아래 따라감
    const SLIDE_EASE = 'cubic-bezier(.32, .72, 0, 1)';
    function slidePanel(p, open, chat, done) {
        const win = (p && p.ownerDocument.defaultView) || window;
        if (!p || !p.animate || win.matchMedia('(prefers-reduced-motion: reduce)').matches) { if (done) done(); return; }
        const h = p.offsetHeight, dur = open ? 340 : 280, t0 = performance.now();
        const stick = chat && chat.scrollHeight - chat.scrollTop - chat.clientHeight < 60;
        const follow = () => { if (stick) chat.scrollTop = chat.scrollHeight; if (performance.now() - t0 < dur + 40) requestAnimationFrame(follow); };
        if (stick) requestAnimationFrame(follow);
        const a = p.animate(open ? [{ height: '0px', opacity: .6 }, { height: h + 'px', opacity: 1 }] : [{ height: h + 'px', opacity: 1 }, { height: '0px', opacity: .6 }],
            { duration: dur, easing: open ? SLIDE_EASE : 'cubic-bezier(.4, 0, .2, 1)', fill: open ? 'none' : 'forwards' });
        a.onfinish = () => { if (done) done(); };
    }
    window.__chSlide = slidePanel;
    function emoSlide(w, open) {
        const st = w.st;
        if (open) {
            st.emo = true; st.emoPv = null; st.stick = true; renderWin('sion');
            slidePanel(w.el.querySelector('.sn-emo'), true, w.el.querySelector('.sn-chat'));
            emoAuto(); return;
        }
        if (!st.emo || w.emoClosing) return;
        w.emoClosing = true;
        slidePanel(w.el.querySelector('.sn-emo'), false, w.el.querySelector('.sn-chat'), () => { w.emoClosing = false; st.emo = false; st.emoPv = null; renderWin('sion'); });
    }
    // 꾹 누르기 (0.55초) — 날씨 위치 다시 정하기 같은 메뉴
    function onLongPress(el, sel, fn) {
        let t = null, sx = 0, sy = 0;
        el.addEventListener('pointerdown', e => {
            const b = e.target.closest(sel); if (!b) return;
            sx = e.clientX; sy = e.clientY;
            clearTimeout(t); t = setTimeout(() => { t = null; if (navigator.vibrate) try { navigator.vibrate(12); } catch (err) {} fn(b); }, 550);
        });
        const stop = () => { clearTimeout(t); t = null; };
        el.addEventListener('pointermove', e => { if (t && Math.hypot(e.clientX - sx, e.clientY - sy) > 10) stop(); });
        el.addEventListener('pointerup', stop); el.addEventListener('pointercancel', stop);
        el.addEventListener('contextmenu', e => { if (e.target.closest(sel)) e.preventDefault(); });
    }
    // 두 번 누르기 (휴대폰 · PC 둘 다). 꾹 누르기는 글자 선택(복사)으로 남겨 둠
    function onDoubleTap(el, sel, fn) {
        let last = null;
        el.addEventListener('pointerup', e => {
            const b = e.target.closest(sel); if (!b) { last = null; return; }
            const now = Date.now();
            if (last && last.b === b && now - last.t < 380 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 24) {
                last = null;
                try { const s = window.getSelection(); if (s) s.removeAllRanges(); } catch (err) {}
                fn(b);
            } else last = { b, t: now, x: e.clientX, y: e.clientY };
        });
    }
    function sionBind(w) {
        w.el.addEventListener('pointerdown', e => { const b = e.target.closest('[data-ctl]'); if (!b) return; e.preventDefault(); callCtl(b.dataset.ctl); });
        const el = w.el;
        // 보내기 버튼: 누르는 순간 입력칸 커서가 빠지지 않게 (키보드·입력칸 그대로 · 대화 창과 같게)
        el.addEventListener('mousedown', e => { if (e.target.closest('.sn-send, .sn-emo-btn, [data-act=emo-pv-send]')) e.preventDefault(); });
        // 이모티콘 칸이 열려 있을 때 위 대화 부분을 누르면 칸만 내려감 (그 누름은 말풍선에 안 감)
        el.addEventListener('pointerdown', e => { if (w.st.emo && e.target.closest('.sn-chat')) { e.preventDefault(); e.stopPropagation(); w.eatClick = Date.now(); emoSlide(w, false); } }, true);
        el.addEventListener('click', e => { if (w.eatClick && Date.now() - w.eatClick < 600) { w.eatClick = 0; e.preventDefault(); e.stopPropagation(); } }, true);
        el.addEventListener('touchend', e => { const b = e.target.closest('.sn-send, [data-act=emo-pv-send]'), t = el.querySelector('[data-sn=msg]'); if (!b || !t || document.activeElement !== t) return; e.preventDefault(); b.click(); if (document.activeElement !== t) kbBack(t); });
        // 적던 글은 다시 그려도 남게, 칸 높이는 글 길이에 맞게, Enter = 보내기 (Shift+Enter 줄바꿈)
        el.addEventListener('input', e => {
            const t = e.target;
            if (t.matches('[data-sn=msg]')) { w.st.draft = t.value; t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 110) + 'px'; el.querySelector('.sn-send').classList.toggle('on', !!t.value.trim()); }
            if (t.matches('[data-sn=lreply]')) w.st.ldraft = t.value;
            if (t.matches('[data-sn=lwbody]') && w.st.lw) w.st.lw.body = t.value;
            if (t.matches('[data-sn=lwdate]') && w.st.lw) {   // 날짜를 바꾸면 그날 편지가 있으면 불러옴 (적던 글이 없을 때만)
                const lw = w.st.lw, prev = sion.data.letters[lw.date], next = sion.data.letters[t.value];
                const untouched = !lw.body.trim() || (prev && lw.body === prev.body);
                lw.date = t.value;
                if (untouched) { lw.body = next ? next.body || '' : ''; renderWin(el.dataset.win); }
            }
            if (t.matches('[data-sn=q]')) {
                const was = (w.st.q || '').trim(); w.st.q = t.value; w.st.stick = true;
                const box = el.querySelector('.sn-results'); if (box) { box.innerHTML = w.st.tab === 'Letter' ? sionLetterResults(w.st) : sionBubbles(w.st); sionAfterRender(w); if (!was && t.value.trim() && window.FindFx) FindFx.grow(box); }
            }
        });
        el.addEventListener('keydown', e => {
            if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229 && e.target.matches('[data-sn=msg]')) { e.preventDefault(); sionSendChat(w.st); }
            if (e.key === 'Escape' && e.target.matches('[data-sn=q]')) { w.st.searching = false; w.st.q = ''; w.st.who = null; renderWin(el.dataset.win); }
            if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229 && e.target.matches('[data-call=in]')) { e.preventDefault(); callSendTyped(); }
        });
        el.addEventListener('scroll', e => { if (e.target.classList && e.target.classList.contains('sn-chat') && !e.target.classList.contains('kk-log')) { const c = e.target; w.st.stick = c.scrollHeight - c.scrollTop - c.clientHeight < 40; } }, true);
        // 메시지 삭제: 고르는 중이면 말풍선을 누를 때마다 고르기·빼기 (사진·통화 기록도)
        el.addEventListener('click', e => {
            const st = w.st; if (!st.msel) return;
            const row = e.target.closest('[data-mid]'); if (!row || !el.contains(row)) return;
            e.preventDefault(); e.stopPropagation();
            const id = row.dataset.mid; if (st.msel.has(id)) st.msel.delete(id); else st.msel.add(id);
            st.stick = false; renderWin('sion');
        }, true);
        // 채팅방 설정의 AI 칸: 고르면 바로 저장
        el.addEventListener('focusin', e => { if (e.target.matches('[data-qm]')) e.target.dataset.was = e.target.value; });
        el.addEventListener('change', e => { const t = e.target; if (t.matches('.kk-model, [data-qai]')) aiQuickChange(t).then(ok => { if (ok && t.matches('.kk-model')) toast('메시지 모델: ' + (GEMINI_MODELS.find(m => m[0] === t.value) || [0, t.value])[1]); }); });
        // 말풍선 두 번 누르기 → 수정 · 하트 · 삭제 (꾹 누르면 글자 선택해서 복사)
        onDoubleTap(el, '.sn-b[data-id], .sn-cardb[data-id], .sn-stk[data-id]', sionBubbleMenu);   // 이모티콘도 두 번 누르기 → 수정 · 삭제 (크게 보기 없음)
        onLongPress(el, '.sn-img[data-id]', sionImgMenu);
        // 사진 누르기 → 크게 (채팅방 사진 전부 좌우로 넘겨 보기)
        let imgDown = 0; el.addEventListener('pointerdown', e => { if (e.target.closest('.sn-img')) imgDown = Date.now(); }, true);
        el.addEventListener('click', e => {
            const im = e.target.closest('.sn-img img'); if (!im || !window.lightbox || (w.st && w.st.msel) || Date.now() - imgDown > 500) return;   // 꾹(메뉴)은 빼고
            e.preventDefault(); e.stopPropagation();
            const all = [...el.querySelectorAll('.sn-img img')];
            window.lightbox.open(all.map(x => x.currentSrc || x.src), all.indexOf(im));
        }, true);
        onDoubleTap(el, '.sn-b[data-bi]', b => briefMenuFor(b.dataset.bk, Number(b.dataset.bi), b, sionRefresh));
        // 메시지 입력 중엔 보내 준 폰처럼 화면 전체를 고정 (아이폰이 위아래로 밀지 않게)
        // 키보드가 떠 있는 동안: 창을 화면에 실제로 보이는 칸(키보드 위)에 딱 맞춤 → 아이폰이 화면을 밀어 올려도 입력칸은 늘 키보드 바로 위 (억지로 맨 위로 끌어내리지 않음)
        const vv = window.visualViewport;
        const kbFit = () => {
            const on = document.documentElement.classList.contains('sn-lock') && window.innerWidth <= 743 && vv;
            el.style.height = on ? vv.height + 'px' : ''; el.style.top = on ? vv.offsetTop + 'px' : '';
        };
        if (vv) { vv.addEventListener('resize', kbFit); vv.addEventListener('scroll', kbFit); }
        el.addEventListener('focusin', e => { if (e.target.matches('[data-sn=msg], [data-call=in]')) { document.documentElement.classList.add('sn-lock'); kbFit(); } });
        el.addEventListener('pointerdown', e => { if (w.st.emo && e.target.closest('[data-sn=msg]')) emoSlide(w, false); });   // 입력칸을 직접 누르면 이모티콘 칸은 부드럽게 내려감 (다시 그릴 때 커서가 돌아오는 건 상관없음)
        // 커서가 잠깐 숨은 칸(kb-hold)으로 갔다 오는 사이(보낼 때 다시 그리기)엔 고정을 풀지 않음 → 입력칸이 내려갔다 올라오지 않게
        el.addEventListener('focusout', e => { if (!e.target.matches('[data-sn=msg], [data-call=in]')) return; setTimeout(() => { const a = document.activeElement; if (a && (a.id === 'kb-hold' || (el.contains(a) && a.matches('[data-sn=msg], [data-call=in]')))) return; document.documentElement.classList.remove('sn-lock'); kbFit(); }, 180); });
        // Daily 목록: 꾹 누르면 그 날 지우기
        let lp = null;
        el.addEventListener('pointerdown', e => {
            const b = e.target.closest('.dl-item'); if (!b) return;
            lp = { x: e.clientX, y: e.clientY, t: setTimeout(() => { lp = null; el.dataset.noclick = '1'; setTimeout(() => { delete el.dataset.noclick; }, 400); showPick(b, [{ label: '이 날 지우기', run: () => dailyDelete(b.dataset.v) }]); }, 520) };
        });
        el.addEventListener('pointermove', e => { if (lp && Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 8) { clearTimeout(lp.t); lp = null; } });
        el.addEventListener('pointerup', () => { if (lp) { clearTimeout(lp.t); lp = null; } });
        el.addEventListener('contextmenu', e => { const b = e.target.closest('.dl-item'); if (!b) return; e.preventDefault(); showPick(b, [{ label: '이 날 지우기', run: () => dailyDelete(b.dataset.v) }]); });
    }
    async function sionDeleteMany(st) {
        const ids = [...(st.msel || [])]; if (!ids.length || sionNeedToken()) return;
        if (!await mjConfirm(ids.length + '개를 지울까요?', '삭제')) return;
        const gone = new Set(ids), drop = cur => { cur.chat = (cur.chat || []).filter(x => !gone.has(x.id)); };
        drop(sion.data); st.msel = null; renderWin('sion'); drawSionBtn();
        sionCommit('메시지 ' + ids.length + '개 삭제', drop).then(() => toast('지웠어요'), e => { mjAlert('지우지 못했어요.\n' + (e.message || e)); loadSion(true); });
    }
    // 시온 사진 · 이모티콘 꾹 누르기: 사진 다시 만들기(인스타 사진 설정 그대로) · 사진 빼기(사진 카드로) · 지우기
    function sionImgMenu(b) {
        const m = (sion.data.chat || []).find(x => x.id === b.dataset.id); if (!m) return;
        const block = e => { e.stopPropagation(); e.preventDefault(); };   // 손 뗄 때 사진이 크게 열리지 않게
        window.addEventListener('click', block, true); setTimeout(() => window.removeEventListener('click', block, true), 500);
        if (navigator.vibrate) try { navigator.vibrate(10); } catch (e) {}
        const extra = [];
        if (!m.stk && m.from !== 'me' && PHOTO_RE.test(m.text || '')) {
            extra.push({ label: '사진 다시 만들기', run: () => { toast('사진 다시 만드는 중… (1~2분)'); sionRun('msgimg', '', '', m.id); } });
            extra.push({ label: '사진 빼기 (사진 카드로)', run: () => sionEditMsg(m.id, x => { delete x.img; delete x.land; }, '시온 사진 빼기') });
        }
        showPick(b, bubbleItems(m, extra));   // 이모티콘과 같은 메뉴 (반응 · 답장 · 수정 · 삭제)
    }
    // 이모티콘 (나 · 시온 둘 다): minjung/sion.json emoticons [{ name, img }] · 그림은 minjung/images/emoticons/
    const emoList = () => ((sion.cfg && sion.cfg.emoticons) || []).filter(e => e && e.img);
    // 묶음(캐릭터별 · AI가 grp 로 정함 → letter.py emotag) · 탭 = 그 묶음 첫 그림
    const EMO_ETC = '기타';
    function emoGroups() {
        const m = new Map();
        emoList().forEach((e, i) => { const g = String(e.grp || '').trim() || EMO_ETC; if (!m.has(g)) m.set(g, []); m.get(g).push(i); });
        if (m.has(EMO_ETC)) { const v = m.get(EMO_ETC); m.delete(EMO_ETC); m.set(EMO_ETC, v); }
        const base = [...m], ord = (sion.cfg && Array.isArray(sion.cfg.emo_gorder)) ? sion.cfg.emo_gorder : [];   // 편집에서 꾹 눌러 바꾼 묶음 순서
        const rank = g => { const i = ord.indexOf(g); return i < 0 ? 1e6 + base.findIndex(x => x[0] === g) : i; };
        return base.sort((a, b) => rank(a[0]) - rank(b[0]));
    }
    const EI = {
        plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
        gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
        x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M7 7l10 10M17 7 7 17"/></svg>',
        check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m6 12.5 4 4 8-9"/></svg>',
        pen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17v3z"/></svg>',
        back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m14 6-6 6 6 6"/></svg>',
        undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9 7 5 11l4 4"/><path d="M5 11h9.5a4.5 4.5 0 0 1 0 9H12"/></svg>',
        spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/></svg>'
    };
    /* 이모티콘 칸 옆으로 밀기 → 이전 · 다음 묶음 (메시지 · 대화 같이 씀)
       손가락을 그대로 따라옴 · 22% 넘게 밀거나 빠르게 튕기면 넘어감 · 양 끝 묶음에선 저항 (벽 대신 마찰)
       나갈 땐 짧게(160ms), 새 묶음은 반대편에서 들어옴(280ms) · 둘 다 ease-out (처음이 빨라 바로 반응하는 느낌) */
    const EMO_EASE = 'cubic-bezier(0.23, 1, 0.32, 1)';
    function emoSwipe(grid, o) {
        if (!grid || grid.__sw) return; grid.__sw = 1;
        let s = null;
        const tabsOn = () => { const t = grid.parentNode && grid.parentNode.querySelector('.emo-tabs'), b = t && t.querySelector('.on'); if (b) t.scrollTo({ left: b.offsetLeft - (t.clientWidth - b.offsetWidth) / 2, behavior: 'smooth' }); };
        grid.addEventListener('pointerdown', e => { if (e.button) return; s = { x: e.clientX, y: e.clientY, t: performance.now(), lock: '', dx: 0, id: e.pointerId, vx: 0, lx: e.clientX, lt: performance.now() }; });
        grid.addEventListener('pointermove', e => {
            if (!s || e.pointerId !== s.id) return;
            const dx = e.clientX - s.x, dy = e.clientY - s.y;
            if (!s.lock) {
                if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
                s.lock = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'y';
                if (s.lock === 'x') { try { grid.setPointerCapture(e.pointerId); } catch (er) {} grid.getAnimations && grid.getAnimations().forEach(a => a.cancel()); }
            }
            if (s.lock !== 'x') return;
            const now = performance.now(); s.vx = (e.clientX - s.lx) / Math.max(1, now - s.lt); s.lx = e.clientX; s.lt = now;
            s.dx = o.can(dx < 0 ? 1 : -1) ? dx : dx / (2.5 + Math.abs(dx) / 60);   // 끝: 갈수록 무거워짐
            grid.style.transform = `translate3d(${s.dx}px,0,0)`;
        });
        const end = () => {
            if (!s) return; const st = s; s = null;
            if (st.lock !== 'x') return;
            grid.__swAt = Date.now();
            const w = grid.clientWidth || 300, dir = st.dx < 0 ? 1 : -1, fling = Math.abs(st.vx) > 0.11 && Math.sign(-st.vx) === dir && Math.abs(st.dx) > 24;
            grid.style.transform = '';
            if (o.can(dir) && (Math.abs(st.dx) > w * 0.22 || fling)) {
                const a = grid.animate([{ transform: `translate3d(${st.dx}px,0,0)`, opacity: 1 }, { transform: `translate3d(${-dir * w * 0.55}px,0,0)`, opacity: 0 }], { duration: 160, easing: EMO_EASE, fill: 'forwards' });
                a.onfinish = () => { const ng = o.go(dir); if (!ng) return; ng.scrollTop = 0; tabsOn();
                    ng.animate([{ transform: `translate3d(${dir * w * 0.45}px,0,0)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 280, easing: EMO_EASE }); };
            } else grid.animate([{ transform: `translate3d(${st.dx}px,0,0)` }, { transform: 'none' }], { duration: 240, easing: EMO_EASE });
        };
        grid.addEventListener('pointerup', end); grid.addEventListener('pointercancel', end);
        grid.addEventListener('click', ev => { if (Date.now() - (grid.__swAt || 0) < 350) { ev.stopPropagation(); ev.preventDefault(); } }, true);   // 밀고 뗀 손이 그림을 보내지 않게
    }
    function emoSwipeSion(w) {
        const eg = w.el.querySelector('.emo-grid'); if (!eg) return;
        const at = () => { const gs = emoGroups(); return [gs, gs.findIndex(([g]) => g === w.st.emoG)]; };
        emoSwipe(eg, { can: d => { const [gs, i] = at(); return i + d >= 0 && i + d < gs.length; },
            go: d => { const [gs, i] = at(); if (!gs[i + d]) return null; w.st.emoG = gs[i + d][0]; renderWin('sion'); return w.el.querySelector('.emo-grid'); } });
    }
    function emoPanel(st) {
        const l = emoList(), gs = emoGroups();
        if (!gs.some(([g]) => g === st.emoG)) st.emoG = gs.length ? gs[0][0] : '';
        const cur = (gs.find(([g]) => g === st.emoG) || [, []])[1];
        return `<div class="sn-emo"><div class="emo-bar"><div class="emo-tabs">${gs.map(([g, ids]) => `<button data-act="emo-tab" data-v="${esc(g)}" class="${g === st.emoG ? 'on' : ''}" title="${esc(g)}" aria-label="${esc(g)}">${imgTag(l[ids[0]].img, '')}</button>`).join('')}</div>
            <button class="emo-ic" data-act="emo-add" aria-label="이모티콘 추가">${EI.plus}</button><button class="emo-ic" data-act="emo-set" aria-label="이모티콘 편집">${EI.gear}</button></div>
            <div class="emo-grid">${cur.map(i => `<button data-act="emo-send" data-v="${i}"${String(i) === String(st.emoPv) ? ' class="pv"' : ''} title="${esc(l[i].name)}">${imgTag(l[i].img, '')}</button>`).join('')}</div>
            ${l.length ? '' : `<button class="emo-first" data-act="emo-add">${EI.plus}</button>`}</div>`;
    }
    /* 이모티콘 편집 화면: 위 묶음 칩 → 그림 눌러 고르기 (하나면 아래에서 이름 · 키워드 · 묶음, 여러 개면 한 번에 옮기기 · 지우기) */
    var emoSt = null;   // var: loadSion 이 먼저 불려도 괜찮게
    function emoStudio() {
        if (document.getElementById('emo-st')) return;
        const S = { g: (wins.sion && wins.sion.st.emoG) || '', sel: new Set(), view: '', scope: 'new' };
        const el = document.createElement('div'); el.id = 'emo-st'; el.className = 'emo-st';
        document.body.appendChild(el); emoSt = { el, S, draw };
        const L = () => emoList(), byImg = img => L().find(e => e.img === img);
        // 고치기: 화면엔 바로 · 저장은 뒤에서 모아서 한 번에 (태그 · 이름 고칠 때 버벅이지 않게)
        // 되돌리기: 고치기 전 모습(이모티콘 목록 · 묶음 순서)을 30개까지 · 지운 그림 파일은 화면을 닫을 때 진짜로 지움
        const hist = [], gone = new Set();
        const mark = () => { const c = sion.cfg || {}; hist.push(JSON.stringify({ e: c.emoticons || [], o: c.emo_gorder || null })); if (hist.length > 30) hist.shift(); };
        const save = (imgs, fn) => { mark(); emoQuick(c => { (c.emoticons || []).forEach(x => { if (x && imgs.has(x.img)) fn(x); }); }); draw(); if (wins.sion) renderWin('sion'); return Promise.resolve(); };
        const AIc = () => Object.assign({ groups: [], free: true }, (sion.cfg && sion.cfg.emo_ai) || {});
        const saveAI = fn => bangPromptSave({}, {}, c => { const a = Object.assign({ groups: [], free: true }, c.emo_ai || {}); fn(a); c.emo_ai = a; }).then(draw);
        function drawAI() {   // AI 묶기 설정: 캐릭터 모음 (AI가 이 중에서 고름) · 없으면 새로 만들지 · 범위
            const a = AIc(), have = emoGroups().map(([g]) => g).filter(g => g !== EMO_ETC && !a.groups.includes(g));
            el.innerHTML = `<div class="es-card">
                <header><button type="button" class="es-ic" data-e="aiback" aria-label="뒤로">${EI.back}</button><b>AI 묶기</b><span class="es-ic"></span></header>
                <div class="es-aip">
                    <section><h4>캐릭터 모음</h4><div class="es-gs">${a.groups.map((g, j) => `<button type="button" class="on x" data-e="aidel" data-v="${j}">${esc(g)}${EI.x}</button>`).join('')}<input class="es-ain" maxlength="16" placeholder="+ 캐릭터" aria-label="캐릭터 추가"></div>
                        ${have.length ? `<div class="es-gs sub">${have.map(g => `<button type="button" data-e="aiput" data-v="${esc(g)}">+ ${esc(g)}</button>`).join('')}</div>` : ''}</section>
                    <section><button type="button" class="es-tg${a.free ? ' on' : ''}" data-e="aifree" role="switch" aria-checked="${a.free}"><span>모음에 없으면 새로 만들기</span><i></i></button></section>
                    <section><h4>범위</h4><div class="es-seg"><button type="button" data-e="aiscope" data-v="new" class="${S.scope === 'new' ? 'on' : ''}">묶음 없는 것</button><button type="button" data-e="aiscope" data-v="all" class="${S.scope === 'all' ? 'on' : ''}">전부 다시</button></div></section>
                </div>
                <div class="es-acts"><button type="button" data-e="airun" class="ink">${EI.spark}지금 묶기</button></div>
            </div>`;
        }
        function draw() {
            if (S.view === 'ai') return drawAI();
            const l = L(), gs = emoGroups(); if (!gs.some(([g]) => g === S.g)) S.g = gs.length ? gs[0][0] : '';
            [...S.sel].forEach(i => { if (!byImg(i)) S.sel.delete(i); });
            const ids = (gs.find(([g]) => g === S.g) || [, []])[1], one = S.sel.size === 1 ? byImg([...S.sel][0]) : null;
            const ae = document.activeElement, af = ae && el.contains(ae) && ae.matches('input') ? '.' + ae.className.trim().split(/\s+/).join('.') : '';   // 적던 칸은 다시 그려도 커서 그대로
            const og = el.querySelector('.es-grid'), oc = el.querySelector('.es-chips'), keep = [og ? og.scrollTop : 0, oc ? oc.scrollLeft : 0], hadSheet = !!el.querySelector('.es-sheet.on');   // 다시 그려도 스크롤 그대로
            const groupChips = (on, act) => gs.map(([g]) => `<button type="button" data-e="${act}" data-v="${esc(g)}" class="${g === on ? 'on' : ''}">${esc(g)}</button>`).join('');
            el.innerHTML = `<div class="es-card">
                <div class="es-top"><nav class="es-chips">${gs.map(([g, v]) => `<button type="button" data-e="g" data-v="${esc(g)}" class="${g === S.g ? 'on' : ''}"><span class="t">${imgTag(l[v[0]].img, '')}</span><span class="n">${esc(g)}</span></button>`).join('')}</nav>
                    <button type="button" class="es-ic es-star${emoPending().length ? ' has' : ''}" data-e="ai" aria-label="AI로 안 된 것 한 번에 분류 (꾹: 묶기 설정)" title="AI 분류 (꾹: 설정)">${EI.spark}</button><button type="button" class="es-ic es-undo" data-e="undo" aria-label="하나 전으로"${hist.length ? '' : ' disabled'}>${EI.undo}</button><button type="button" class="es-ic" data-e="x" aria-label="닫기">${EI.x}</button></div>
                ${S.g ? `<div class="es-gh"><b>${esc(S.g)}</b><small>${ids.length}</small>${S.g !== EMO_ETC ? `<button type="button" class="pen" data-e="gname" aria-label="묶음 이름 바꾸기">${EI.pen}</button>` : ''}</div>` : ''}
                <div class="es-grid${S.multi ? ' multi' : ''}">${ids.map(i => { const e = l[i], on = S.sel.has(e.img); return `<button type="button" data-e="pick" data-v="${esc(e.img)}" class="${on ? 'on' : ''}" aria-pressed="${on}">${imgTag(e.img, '')}<i>${EI.check}</i></button>`; }).join('')}
                    <button type="button" class="add" data-e="add" aria-label="이모티콘 추가">${EI.plus}</button></div>
                <div class="es-sheet${S.sel.size ? ' on' : ''}">${S.sel.size ? `<button type="button" class="es-sx" data-e="none" aria-label="닫기">${EI.x}</button>` : ''}${one ? `
                    <div class="es-one"><span class="pv">${imgTag(one.img, '')}</span><div class="f">
                        <label class="es-lab">이름</label><input class="es-name" value="${esc(one.name)}" maxlength="20" aria-label="이름" enterkeyhint="done">
                        <label class="es-lab">한줄 설명</label><input class="es-name es-look" value="${esc(one.look || '')}" maxlength="30" placeholder="그림 모양 (예: 하트 안은 흰 토끼)" aria-label="한줄 설명" enterkeyhint="done">
                        <label class="es-lab">태그</label>
                        <div class="es-kw">${(one.kw || []).map((k, j) => `<button type="button" data-e="kwdel" data-v="${j}">${esc(k)}${EI.x}</button>`).join('')}<input class="es-kwin" maxlength="12" placeholder="+ 태그" aria-label="태그 추가"></div>
                    </div></div>
                    <div class="es-row"><span>묶음</span><div class="es-gs">${groupChips(String(one.grp || '').trim() || EMO_ETC, 'mv')}<input class="es-gin" maxlength="16" placeholder="+ 새 묶음" aria-label="새 묶음"></div></div>
                    <div class="es-acts"><button type="button" data-e="retag">${EI.spark}AI 다시</button><button type="button" data-e="del" class="bad">삭제</button></div>`
                    : S.sel.size ? `
                    <div class="es-row"><span>${S.sel.size}개 → 묶음</span><div class="es-gs">${groupChips('', 'mv')}<input class="es-gin" maxlength="16" placeholder="+ 새 묶음" aria-label="새 묶음"></div></div>
                    <div class="es-acts"><button type="button" data-e="none">선택 풀기</button><button type="button" data-e="del" class="bad">${S.sel.size}개 삭제</button></div>` : ''}</div>
            </div>`;
            const ng = el.querySelector('.es-grid'), nc = el.querySelector('.es-chips'), sh = el.querySelector('.es-sheet');
            ng.scrollTop = keep[0]; nc.scrollLeft = keep[1];
            if (sh.classList.contains('on') && !hadSheet) { sh.classList.remove('on'); void sh.offsetHeight; sh.classList.add('on'); }   // 처음 고를 때만 아래에서 올라옴
            if (af) { const n = el.querySelector(af); if (n) n.focus({ preventScroll: true }); }
        }
        const close = () => {
            const left = new Set(emoList().map(e => e.img)), files = {};
            gone.forEach(img => { if (!left.has(img) && !((sion.data && sion.data.chat) || []).some(r => r.img === img)) files[img] = null; });   // 보낸 메시지에 쓰였으면 그림은 남김
            emoFlush().then(() => { if (Object.keys(files).length) repo.commit('김민정: 이모티콘 그림 지우기', files, {}).catch(e => console.warn('emo del', e)); });
            el.classList.add('out'); setTimeout(() => el.remove(), 220); emoSt = null; };
        el.addEventListener('click', async ev => {
            if (ev.target === el) return close();
            const b = ev.target.closest('[data-e]'); if (!b) return;
            const k = b.dataset.e, v = b.dataset.v;
            if (k === 'x') return close();
            if (k === 'undo') {
                const h = hist.pop(); if (!h) return;
                const { e, o } = JSON.parse(h);
                emoQuick(c => { c.emoticons = JSON.parse(JSON.stringify(e)); if (o) c.emo_gorder = o.slice(); else delete c.emo_gorder; });
                S.sel.clear(); S.multi = false; draw(); if (wins.sion) renderWin('sion'); return;
            }
            if (k === 'g') { if (S.lp) { S.lp = false; return; } if (ev.target.closest('[data-e="gname"]')) return; S.g = v; S.sel.clear(); S.multi = false; return draw(); }
            if (k === 'gname') {   // 묶음 이름 바꾸기 (그 묶음 전부)
                const n = ((await mjPrompt('묶음 이름', S.g)) ?? '').trim().slice(0, 16); if (!n || n === S.g) return;
                const old = S.g, gOf = e => String(e.grp || '').trim() || EMO_ETC, imgs = new Set(L().filter(e => gOf(e) === old).map(e => e.img)); S.g = n;
                // 비슷한 애들도 같이: 새 이름의 마지막 낱말(예: 흰 강아지 → 강아지)이 들어간 다른 묶음 · 묶음 없는 것 중 생김새(look)·이름·태그에 그 낱말이 있는 것
                const core = n.split(/\s+/).pop().replace(/(이|가|들)$/, ''), has = t => core.length >= 2 && String(t || '').includes(core);
                const sim = new Map();
                L().forEach(e => {
                    const g = gOf(e); if (imgs.has(e.img) || g === n) return;
                    const hit = g !== EMO_ETC ? has(g) : !e.grp_me && (has(e.look) || has(e.name) || (e.kw || []).some(has));
                    if (hit) { if (!sim.has(g)) sim.set(g, []); sim.get(g).push(e.img); }
                });
                if (sim.size && await mjConfirm(`'${core}' 비슷한 것도 '${n}'(으)로 같이 묶을까요?\n` + [...sim].map(([g, v]) => `· ${g === EMO_ETC ? '묶음 없는 것 중' : g} ${v.length}개`).join('\n'), '같이 묶기')) sim.forEach(v => v.forEach(i => imgs.add(i)));
                if (sim.has(n) || L().some(e => gOf(e) === n)) L().forEach(e => { if (gOf(e) === n) imgs.add(e.img); });
                mark();
                return bangPromptSave({}, {}, c => {
                    (c.emoticons || []).forEach(x => { if (x && imgs.has(x.img)) { x.grp = n; x.grp_me = 1; delete x.grp_x; } });
                    if (Array.isArray(c.emo_gorder)) c.emo_gorder = c.emo_gorder.map(g => g === old ? n : g).filter((g, j, l) => l.indexOf(g) === j);
                    const a = c.emo_ai; if (a && Array.isArray(a.groups)) { a.groups = a.groups.map(g => g === old ? n : g).filter((g, j, l) => l.indexOf(g) === j); }   // AI 묶기 모음도 새 이름으로
                }).then(() => { draw(); if (wins.sion) renderWin('sion'); });
            }
            if (k === 'pick') {   // 아이폰 사진처럼: 한 번 누르면 하나만 · 꾹 누르면 그때부터 여러 개
                if (S.lp) { S.lp = false; return; }
                if (S.multi) { S.sel.has(v) ? S.sel.delete(v) : S.sel.add(v); if (!S.sel.size) S.multi = false; }
                else if (S.sel.size === 1 && S.sel.has(v)) S.sel.clear(); else { S.sel.clear(); S.sel.add(v); }
                return draw();
            }
            if (k === 'none') { S.sel.clear(); S.multi = false; return draw(); }
            if (k === 'add') return emoAdd();
            if (k === 'ai') {   // 별: 분류 안 된 것 전부 한 번에 (진행 막대) · 꾹 누르면 묶기 설정
                if (S.lp) { S.lp = false; return; }
                if (sionNeedToken()) return;
                if (!emoPending().length) return toast('분류 안 된 이모티콘이 없어요');
                return emoTag('', false, true);
            }
            if (k === 'aiback') { S.view = ''; return draw(); }
            if (k === 'aidel') return saveAI(a => { a.groups = a.groups.filter((_, j) => j !== +v); });
            if (k === 'aiput') return saveAI(a => { if (!a.groups.includes(v)) a.groups.push(v); });
            if (k === 'aifree') return saveAI(a => { a.free = !a.free; });
            if (k === 'aiscope') { S.scope = v; return draw(); }
            if (k === 'airun') { if (sionNeedToken()) return; toast('AI가 캐릭터별로 묶는 중… (몇 분)'); S.view = ''; draw(); return sionRun('emotag', '', '', S.scope === 'all' ? '*grpall' : '*grp'); }
            if (k === 'mv') { const imgs = new Set(S.sel); S.g = v; S.sel.clear(); S.multi = false; return save(imgs, x => { if (v === EMO_ETC) delete x.grp; else x.grp = v; x.grp_me = 1; }); }
            if (k === 'kwdel') { const e = byImg([...S.sel][0]); if (!e) return; const kw = (e.kw || []).filter((_, j) => j !== +v); return save(new Set([e.img]), x => { if (kw.length) x.kw = kw; else delete x.kw; }); }
            if (k === 'retag') { if (!sionNeedToken()) emoTag([...S.sel][0]); return; }
            if (k === 'del') {
                const imgs = [...S.sel]; if (!imgs.length || !await mjConfirm(imgs.length > 1 ? imgs.length + '개를 지울까요?' : '이 이모티콘을 지울까요?', '삭제')) return;
                const set = new Set(imgs); imgs.forEach(i => gone.add(i));   // 그림 파일은 닫을 때 (그 전엔 되돌리기 가능)
                S.sel.clear(); S.multi = false; mark();
                emoQuick(c => { c.emoticons = (c.emoticons || []).filter(x => !set.has(x.img)); });
                draw(); if (wins.sion) renderWin('sion'); return;
            }
        });
        // 꾹 누르기: 하나 = 끌어서 순서 바꾸기 (그림 · 위 묶음 탭) · 이미 하나 고른 뒤 다른 걸 꾹 = 여러 개 고르기
        let lpT = 0, drag = null;
        const SEL = { g: '[data-e="g"]', pick: '[data-e="pick"]' };
        function dragStart(b, kind, x, y) {
            const r = b.getBoundingClientRect(), gh = b.cloneNode(true);
            gh.classList.add('es-ghost'); gh.style.cssText = `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;margin:0;z-index:3200;pointer-events:none`;
            document.body.appendChild(gh); b.classList.add('es-hole');
            drag = { b, box: b.parentNode, kind, gh, dx: x - r.left, dy: y - r.top, x, y };
            try { navigator.vibrate && navigator.vibrate(10); } catch (er) {}
            const tick = () => { if (!drag) return; const d = drag, br = d.box.getBoundingClientRect();   // 끝에 가면 저절로 넘어감
                if (d.kind === 'pick') { if (d.y < br.top + 36) d.box.scrollTop -= 6; else if (d.y > br.bottom - 36) d.box.scrollTop += 6; }
                else { if (d.x < br.left + 36) d.box.scrollLeft -= 6; else if (d.x > br.right - 36) d.box.scrollLeft += 6; }
                requestAnimationFrame(tick); };
            requestAnimationFrame(tick);
        }
        function dragMove(x, y) {
            const d = drag; d.x = x; d.y = y; d.gh.style.left = (x - d.dx) + 'px'; d.gh.style.top = (y - d.dy) + 'px';
            const t = document.elementFromPoint(x, y), o = t && t.closest(SEL[d.kind]);
            if (!o || o === d.b || o.parentNode !== d.box) return;
            const kids = [...d.box.querySelectorAll(':scope > ' + SEL[d.kind])];
            d.box.insertBefore(d.b, kids.indexOf(o) > kids.indexOf(d.b) ? o.nextSibling : o);
        }
        function dragEnd() {
            const d = drag; drag = null; d.gh.remove(); d.b.classList.remove('es-hole');
            S.lp = true; setTimeout(() => { S.lp = false; }, 120);
            const order = [...d.box.querySelectorAll(':scope > ' + SEL[d.kind])].map(x => x.dataset.v);
            const done = () => { draw(); if (wins.sion) renderWin('sion'); };
            mark();
            if (d.kind === 'g') { emoQuick(c => { c.emo_gorder = order; }); return done(); }
            emoQuick(c => {   // 이 묶음 그림들이 있던 자리 안에서만 순서를 바꿈 (다른 묶음 자리는 그대로)
                const all = c.emoticons || [], set = new Set(order), pos = [];
                all.forEach((x, i) => { if (x && set.has(x.img)) pos.push(i); });
                const items = order.map(img => all.find(x => x && x.img === img)).filter(Boolean);
                if (items.length === pos.length) pos.forEach((p2, j) => { all[p2] = items[j]; });
            }); done();
        }
        el.addEventListener('touchmove', e => { if (drag) e.preventDefault(); }, { passive: false });   // 끄는 동안 화면이 안 밀리게
        el.addEventListener('pointerdown', ev => {
            const st = ev.target.closest('.es-star');
            if (st) { const x0 = ev.clientX, y0 = ev.clientY; clearTimeout(lpT); lpT = setTimeout(() => { S.lp = true; S.view = 'ai'; try { navigator.vibrate && navigator.vibrate(10); } catch (er) {} draw(); }, 480);
                const off = () => { removeEventListener('pointerup', off); removeEventListener('pointercancel', off); removeEventListener('pointermove', mv0); clearTimeout(lpT); }, mv0 = e2 => { if (Math.hypot(e2.clientX - x0, e2.clientY - y0) > 8) off(); };
                addEventListener('pointerup', off); addEventListener('pointercancel', off); addEventListener('pointermove', mv0); return; }
            const b = ev.target.closest('.es-grid [data-e="pick"], .es-chips [data-e="g"]'); if (!b) return;
            const isG = b.dataset.e === 'g', x0 = ev.clientX, y0 = ev.clientY; let lx = x0, ly = y0; clearTimeout(lpT);
            lpT = setTimeout(() => {
                S.lp = true;
                if (!isG && (S.multi || (S.sel.size && !S.sel.has(b.dataset.v)))) { S.multi = true; S.sel.add(b.dataset.v); try { navigator.vibrate && navigator.vibrate(10); } catch (er) {} return draw(); }
                dragStart(b, isG ? 'g' : 'pick', lx, ly);
            }, 420);
            const off = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
            const mv = e2 => { lx = e2.clientX; ly = e2.clientY; if (drag) return dragMove(lx, ly); if (Math.hypot(lx - x0, ly - y0) >= 8) { clearTimeout(lpT); off(); } };
            const up = () => { clearTimeout(lpT); off(); if (drag) dragEnd(); else if (S.lp) setTimeout(() => { S.lp = false; }, 60); };
            addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
        });
        el.addEventListener('contextmenu', ev => { if (ev.target.closest('.es-grid, .es-chips, .es-star')) ev.preventDefault(); });
        el.addEventListener('change', ev => {
            const e = byImg([...S.sel][0]), t = ev.target;
            if (t.matches('.es-look') && e) { const n = t.value.trim().slice(0, 30); if (n !== (e.look || '')) save(new Set([e.img]), x => { if (n) x.look = n; else delete x.look; }); return; }
            if (t.matches('.es-name') && e) { const n = t.value.trim().slice(0, 20); if (n && n !== e.name) save(new Set([e.img]), x => { x.name = n; delete x.auto; }); }
        });
        el.addEventListener('keydown', ev => {
            if (ev.key !== 'Enter' || ev.isComposing) return;
            const t = ev.target, v = t.value.trim(); if (!v) return;
            if (t.matches('.es-name')) { ev.preventDefault(); t.blur(); return; }   // 엔터 = 이름 저장
            if (t.matches('.es-kwin')) { ev.preventDefault(); const e = byImg([...S.sel][0]); if (!e) return; const kw = [...new Set((e.kw || []).concat(v.slice(0, 12)))].slice(0, 8); save(new Set([e.img]), x => { x.kw = kw; }); }
            if (t.matches('.es-ain')) { ev.preventDefault(); const n = v.slice(0, 16); return saveAI(a => { if (!a.groups.includes(n)) a.groups.push(n); }); }
            if (t.matches('.es-gin')) { ev.preventDefault(); const imgs = new Set(S.sel), n = v.slice(0, 16); S.g = n; S.sel.clear(); S.multi = false; save(imgs, x => { x.grp = n; x.grp_me = 1; }); }
        });
        draw(); requestAnimationFrame(() => el.classList.add('on'));
        emoAuto();
    }
    /* 이모티콘 올리기 · AI 분류 진행 막대: 가는 선 하나 + 선 위를 따라가는 아주 작은 % · 꾹 눌러 끌면 자리 옮김 (기억) */
    const EB = { el: null, p: 0, to: 0, t: 0 };
    function ebShow() {
        if (EB.el) return;
        const el = EB.el = document.createElement('div'); el.className = 'emo-pbar';
        el.innerHTML = '<div class="trk"><span class="pct">0%</span><i class="ln"><b></b></i></div>';
        try { const q = JSON.parse(localStorage.getItem('emo_pbar_pos') || 'null'); if (q) { el.style.left = q.x + 'px'; el.style.top = q.y + 'px'; el.style.transform = 'none'; } } catch (e) {}
        document.body.appendChild(el); requestAnimationFrame(() => el.classList.add('on'));
        let lp = 0, dr = null;
        el.addEventListener('pointerdown', e => {
            const r = el.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY;
            lp = setTimeout(() => { dr = { dx: x0 - r.left, dy: y0 - r.top }; el.classList.add('drag'); try { navigator.vibrate && navigator.vibrate(10); } catch (er) {} }, 380);
            const mv = ev => {
                if (!dr) { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8) { clearTimeout(lp); off(); } return; }
                ev.preventDefault();
                const x = Math.max(4, Math.min(innerWidth - el.offsetWidth - 4, ev.clientX - dr.dx)), y = Math.max(4, Math.min(innerHeight - el.offsetHeight - 4, ev.clientY - dr.dy));
                el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.transform = 'none';
            };
            const up = () => { clearTimeout(lp); off(); if (dr) { dr = null; el.classList.remove('drag'); try { localStorage.setItem('emo_pbar_pos', JSON.stringify({ x: parseFloat(el.style.left), y: parseFloat(el.style.top) })); } catch (er) {} } };
            const off = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
            addEventListener('pointermove', mv, { passive: false }); addEventListener('pointerup', up); addEventListener('pointercancel', up);
        });
        el.addEventListener('touchmove', e => { if (el.classList.contains('drag')) e.preventDefault(); }, { passive: false });
        el.addEventListener('contextmenu', e => e.preventDefault());
        clearInterval(EB.t); EB.p = EB.to = 0;
        EB.t = setInterval(() => {   // 목표까지 부드럽게 · 목표가 멀면 천천히 다가감
            if (!EB.el) return clearInterval(EB.t);
            if (EB.creep && EB.to < EB.creep.cap) EB.to = Math.min(EB.creep.cap, EB.to + EB.creep.step);
            EB.p += (EB.to - EB.p) * 0.18; if (Math.abs(EB.to - EB.p) < 0.002) EB.p = EB.to;
            ebDraw();
        }, 120);
    }
    function ebDraw() {
        if (!EB.el) return;
        const v = Math.max(0, Math.min(1, EB.p)), pc = Math.round(v * 100);
        EB.el.querySelector('.ln b').style.width = (v * 100) + '%';
        const t = EB.el.querySelector('.pct'); t.textContent = pc + '%'; t.style.left = (v * 100) + '%';
    }
    const ebSet = v => { ebShow(); EB.creep = null; EB.to = Math.max(EB.to, Math.min(1, v)); };
    const ebCreep = (cap, ms) => { ebShow(); EB.creep = { cap: Math.min(0.97, cap), step: Math.max(0, cap - EB.to) / Math.max(1, ms / 120) }; };   // ms 동안 cap 까지 (어림)
    function ebDone() {
        if (!EB.el) return; EB.creep = null; EB.to = 1;
        const el = EB.el; setTimeout(() => { el.classList.remove('on'); setTimeout(() => { el.remove(); if (EB.el === el) { EB.el = null; clearInterval(EB.t); } }, 300); }, 900);
    }
    // 이모티콘 편집 저장 줄: 바로 이 화면 설정(sion.cfg)에 반영 → 1.2초 동안 더 고친 게 없으면 한 번에 커밋 (순서대로)
    let emoQ = [], emoQT = 0, emoQP = Promise.resolve();
    function emoQuick(fn) { if (!sion.cfg || sionNeedToken()) return; fn(sion.cfg); emoQ.push(fn); clearTimeout(emoQT); emoQT = setTimeout(emoFlush, 1200); }
    function emoFlush() {
        clearTimeout(emoQT); const fns = emoQ; emoQ = []; if (!fns.length) return emoQP;
        sion.writeAt = Date.now();
        return (emoQP = emoQP.then(() => repo.commit('김민정: 이모티콘 편집', {}, { [SION_CFG]: { fallback: {}, mutate: c => { fns.forEach(f => f(c)); return c; } } }))
            .then(() => { try { localStorage.setItem(SION_CACHE, JSON.stringify({ data: sion.data, cfg: sion.cfg })); } catch (e) {} },
                e => { mjAlert('이모티콘 고친 걸 저장하지 못했어요.\n' + (e.message || e)); loadSion(true); }));
    }
    // 있는 이모티콘 지문 모음: 저장된 h 는 그대로 · 없는 예전 것은 그림 받아서 계산 (fill 에 모아 두면 저장할 때 같이 기록)
    async function emoHashes() {
        const m = new Map(), fill = {}, todo = [];
        emoList().forEach(e => { if (e.h) m.set(e.h, 1); else if (e.img) todo.push(e.img); });
        await Promise.all(todo.map(async p => {
            try { const r = await fetch(imgSrc(p)); if (!r.ok) return; const h = await bytesHash(await r.arrayBuffer()); m.set(h, 1); fill[p] = h; } catch (e) {}
        }));
        m.fill = fill; return m;
    }
    function emoAdd() {   // 여러 장 한 번에 · 이름은 안 물어봄 (AI가 이름 · 키워드 · 모양까지 정함 → 편집에서 고치기)
        if (sionNeedToken() || !sion.cfg) return;
        pickFile(async fs => {
            fs = fs.slice(0, 12);
            const add = [], files = {}, names = new Set(emoList().map(e => e.name));
            ebShow(); ebSet(0.02); let k = 0, dup = 0;   // 올리기 0~20% · AI 분류 20~100%
            const seen = await emoHashes();   // 이미 있는 그림 지문 (예전 것은 한 번 계산해서 같이 저장)
            for (const f of fs) {
                try {
                    const up = await uploadImage(f, 'emoticons', 400, 'image/png', h => seen.has(h));
                    if (up.dup) { dup++; ebSet(0.2 * (++k) / fs.length); continue; }
                    seen.set(up.h, 1);
                    let n = names.size + 1; while (names.has('이모티콘' + n)) n++;
                    const name = '이모티콘' + n; names.add(name);
                    files[up.path] = up.sha; add.push({ name, img: up.path, auto: true, h: up.h });
                } catch (e) { mjAlert('올리지 못했어요.\n' + (e.message || e)); }
                ebSet(0.2 * (++k) / fs.length);
            }
            if (dup) mjAlert(`이미 있는 이모티콘 ${dup}개는 빼고 올렸어요.`);
            const fill = c => (c.emoticons || []).forEach(e => { if (!e.h && seen.fill[e.img]) e.h = seen.fill[e.img]; });
            if (!add.length) { ebDone(); if (Object.keys(seen.fill).length) emoQuick(fill); return; }
            try {
                await bangPromptSave({}, files, c => { fill(c); c.emoticons = (c.emoticons || []).concat(add); });
                if (wins.sion) renderWin('sion');
                if (emoSt) emoSt.draw();
                emoTag('', false, true);   // 키워드 없는 것 전부 한 번에 (진행 막대 이어서)
            } catch (e) { ebDone(); mjAlert('저장하지 못했어요.\n' + (e.message || e)); }
        }, '', true);
    }
    // AI가 이모티콘 키워드·모양을 정함 (올릴 때 한 번 · 편집 → 다시 정하기) → letter.py emotag · BANG → AI → 이모티콘 (기본: 무료 키)
    // 아직 안 된 것: 키워드 없음 · 묶음 없음 (내가 옮긴 것 · AI가 기타로 둔 건 빼고)
    const emoPending = () => emoList().filter(e => !(e.kw && e.kw.length) || !e.look || (!String(e.grp || '').trim() && !e.grp_me && !e.grp_x));
    let emoBusy = false;
    async function emoTag(img, quiet, bar) {   // 될 때까지 자동으로 다시 (3번) → 끝나면 '등록 완료' 팝업 · bar: 진행 막대 (20%부터)
        if (emoBusy) {   // 뒤에서 조용히 도는 게 있으면 (편집 열 때 자동 다시) 막대 띄우고 끝날 때까지 기다렸다가 이어서
            if (quiet && !bar) return;
            ebShow(); ebSet(0.02); ebCreep(bar ? 0.3 : 0.15, 60000);
            while (emoBusy) await new Promise(r => setTimeout(r, 1500));
            if (!img && !emoPending().length) { ebDone(); return; }
        }
        emoBusy = true;
        const showBar = bar || !quiet, base = bar ? 0.2 : 0, n0 = Math.max(1, img ? 1 : emoPending().length);
        if (showBar) { ebShow(); ebSet(base + 0.02); }
        const ebReal = () => { if (showBar) ebSet(base + (1 - base) * (img ? 1 : Math.max(0, n0 - emoPending().length) / n0)); };
        try {
            for (let k = 0; k < 1; k++) {   // 다시 하기는 서버(letter.py emotag)가 알아서 (화면 나가도 됨)
                const left0 = img ? 1 : Math.min(30, emoPending().length);   // 한 번에 30개까지 · 시작 40초 + 하나에 8초쯤 (어림)
                if (showBar) { const now = EB.to, room = (1 - base) * (img ? 1 : left0 / n0); ebCreep(now + room * 0.92, 40000 + left0 * 8000); }
                await sionRun('emotag', '', '', img);
                await loadSion(false, true).catch(() => {});
                ebReal();
                if (wins.sion) renderWin('sion'); if (emoSt) emoSt.draw();
                if (img || !emoPending().length) break;
                await new Promise(r => setTimeout(r, 20000));   // 잠깐 쉬고 남은 것 다시
            }
            try { localStorage.setItem('emo_try_at', String(Date.now())); } catch (e) {}
            if (showBar) ebDone();
            const left = img ? [] : emoPending();
            if (left.length) mjAlert(`이모티콘 ${left.length}개는 아직 못 정했어요.\n조금 뒤 다시 열면 자동으로 또 해요.`);
            else if (!quiet || !img) mjAlert('이모티콘 등록 완료 ✓\n' + emoGroups().map(([g, v]) => `· ${g} ${v.length}`).join('\n'));
        } finally { emoBusy = false; if (showBar && EB.el && EB.to < 1) ebDone(); }
    }
    function emoAuto() {   // 안 된 게 남아 있으면 열 때 조용히 다시 (10분에 한 번)
        if (emoBusy || !sion.cfg || !emoPending().length || !window.ghdb.hasToken()) return;
        let at = 0; try { at = +localStorage.getItem('emo_try_at') || 0; } catch (e) {}
        if (Date.now() - at < 600000) return;
        try { localStorage.setItem('emo_try_at', String(Date.now())); } catch (e) {}
        emoTag('', true);
    }
    async function emoDel(i) {
        const e = emoList()[+i]; if (!e || sionNeedToken()) return;
        if (!await mjConfirm(`'${e.name}' 이모티콘을 지울까요?`, '삭제')) return;
        const used = (sion.data.chat || []).some(r => r.img === e.img);   // 보낸 메시지에 쓰였으면 그림은 남김
        bangPromptSave({}, used ? {} : { [e.img]: null }, c => { c.emoticons = (c.emoticons || []).filter(x => x.img !== e.img); }).then(() => { if (wins.sion) renderWin('sion'); });
    }
    function emoSend(st, i) {
        const e = emoList()[+i]; if (!e || !sion.data || sionNeedToken()) return;
        const m = { id: uid('m'), from: 'me', text: '(이모티콘: ' + e.name + ')', img: e.img, stk: e.name, at: stamp() };
        if (st.reply) { m.q = st.reply; st.reply = null; }
        sion.data.chat.push(m);
        st.stick = true; st.favs = false; st.searching = false; st.q = '';
        sionReplyLater(); renderWin('sion');
        sionCommit('시온에게 이모티콘', cur => { if (!cur.chat.some(x => x.id === m.id)) cur.chat.push(m); }).catch(err => {
            sionReplyCancel(); sion.data.chat = sion.data.chat.filter(x => x.id !== m.id); renderWin('sion');
            mjAlert('보내지 못했어요.\n' + (err.message || err));
        });
    }
    // 카톡처럼 프로필: 시온 프사(메시지 프사) · 배경 · 한줄소개 (시온이 가끔 바꿈 · 직접 고칠 수도)
    function sionProfile() {
        const old = document.getElementById('kk-prof'); if (old) old.remove();
        const c = sion.cfg || {}, pm = (sion.data && sion.data.profile_msg) || {};
        const el = document.createElement('div'); el.id = 'kk-prof'; el.className = 'kk-prof';
        el.innerHTML = `<div class="kp-bg">${c.profile_bg ? imgTag(c.profile_bg, 'kp-bgimg') : ''}</div>
            <div class="kp-top"><button data-kp="x" aria-label="닫기">✕</button><span></span><button data-kp="edit">편집</button></div>
            <div class="kp-main"><div class="kp-av">${kkAvatar()}</div><b class="kp-name">${esc(contact())}</b>${pm.text ? `<p class="kp-bio">${esc(pm.text)}</p>` : ''}</div>
            <div class="kp-btns"><button data-kp="chat">${KK.chat}<span>1:1 채팅</span></button><button data-kp="call">${KK.phone}<span>통화하기</span></button></div>`;
        document.body.appendChild(el);
        requestAnimationFrame(() => el.classList.add('on'));
        const close = () => { el.classList.remove('on'); setTimeout(() => el.remove(), 250); };
        el.addEventListener('click', e => {
            const b = e.target.closest('[data-kp]'); if (!b) return;
            const k = b.dataset.kp;
            if (k === 'x' || k === 'chat') return close();
            if (k === 'call') { close(); return startCall(); }
            if (k === 'edit') showPick(b, [
                { label: '배경 사진 바꾸기', run: () => pickFile(async f => {
                    if (sionNeedToken()) return;
                    try {
                        toast('올리는 중…');
                        const up = await uploadImage(f, 'sion', 1600, 'image/jpeg'), o = (sion.cfg || {}).profile_bg;
                        await bangPromptSave({}, Object.assign({ [up.path]: up.sha }, o && o.startsWith(IMG_DIR) ? { [o]: null } : {}), x => { x.profile_bg = up.path; });
                        sionProfile();
                    } catch (er) { mjAlert('올리지 못했어요.\n' + (er.message || er)); }
                }) },
                ...(c.profile_bg ? [{ label: '배경 사진 빼기', run: async () => { const o = c.profile_bg; await bangPromptSave({}, o.startsWith(IMG_DIR) ? { [o]: null } : {}, x => { delete x.profile_bg; }); sionProfile(); } }] : []),
                { label: '한줄소개 고치기', run: async () => {
                    if (sionNeedToken()) return;
                    const t = await mjPrompt('한줄소개 (시온도 가끔 바꿔요)', pm.text || ''); if (t == null) return;
                    const v = { text: t.trim().slice(0, 60), at: stamp(), by: 'me' };
                    sion.data.profile_msg = v; sionProfile();
                    sionCommit('시온 한줄소개', cur => { cur.profile_msg = v; }).catch(er => mjAlert('저장하지 못했어요.\n' + (er.message || er)));
                } }
            ]);
        });
    }
    // 답장(카톡처럼 특정 말에): q = { id, from, t } · 시온도 가끔 [답장: …] 으로 (letter.py QUOTE_RULE)
    const quoteOf = m => ({ id: m.id, from: m.from === 'me' ? 'me' : 'ai', t: m.stk ? '이모티콘' : m.img && !m.text ? '사진' : noOoc(m.text || '').replace(/\s+/g, ' ').slice(0, 60) || '사진' });
    const quoteWho = q => q.from === 'me' ? '나' : contact();
    const quoteHtml = q => `<span class="sn-q" data-act="sn-qgo" data-v="${esc(q.id)}"><b>${esc(quoteWho(q))}에게 답장</b><i>${esc(q.t)}</i></span>`;
    function sionReplyTo(m) {
        const w = wins.sion; if (!w) return;
        w.st.reply = quoteOf(m); w.st.stick = true; renderWin('sion');
        const t = w.el.querySelector('[data-sn=msg]'); if (t) t.focus();
    }
    function sionQuoteGo(id) {   // 인용 누르면 원래 말로 (깜빡)
        const w = wins.sion, el = w && w.el.querySelector(`[data-mid="${CSS.escape(id)}"]`);
        if (!el) return toast('원래 메시지가 너무 위에 있어요');
        el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.remove('sn-flash'); void el.offsetWidth; el.classList.add('sn-flash');
    }
    function sionBubbleMenu(b) {
        if (wins.sion && wins.sion.st.msel) return;
        const m = (sion.data.chat || []).find(x => x.id === b.dataset.id); if (!m) return;
        if (navigator.vibrate) try { navigator.vibrate(10); } catch (e) {}
        showPick(b, bubbleItems(m));
    }
    // 말풍선 · 이모티콘 · 사진 메뉴 (같은 모양): 반응 · 답장 · 복사 · 수정 · (사진이면 다시 만들기 · 빼기) · 삭제
    function bubbleItems(m, extra = []) {
        const cur = myReact(m);
        return [
            { react: cur, run: e => sionEditMsg(m.id, x => setReact(x, e), e === cur ? '반응 빼기' : '반응 ' + e) },
            { label: '답장', run: () => sionReplyTo(m) },
            ...(m.text && !m.img ? [{ label: '복사', run: () => copyText(m.text).then(ok => toast(ok ? '복사했어요' : '복사하지 못했어요')) }] : []),
            { label: '수정', run: async () => {
                const r = await editMsgCard({ who: m.from === 'me' ? '보낸 메시지' : '받은 메시지', text: m.text || '', at: m.at, max: SION_MAX, kst: true });
                if (!r) return;
                sionEditMsg(m.id, x => {
                    if (r.text != null) { x.text = r.text; x.edited = stamp(); }
                    if (r.at) x.at = r.at;
                }, r.at && r.text == null ? '메시지 시간 수정' : '메시지 수정', !!r.at);
            } },
            ...extra,
            { label: '삭제', run: async () => {
                if (!await mjConfirm('이 메시지를 지울까요?', '삭제')) return;
                sionEditMsg(m.id, null, '메시지 삭제');
            } }
        ];
    }
    // 전체 복사 (클립보드 못 쓰는 곳은 예전 방식으로)
    function copyText(t) {
        const old = () => { try { const a = document.createElement('textarea'); a.value = t; a.setAttribute('readonly', ''); a.style.cssText = 'position:fixed;top:0;left:0;opacity:0'; document.body.appendChild(a); a.select(); a.setSelectionRange(0, t.length); const ok = document.execCommand('copy'); a.remove(); return ok; } catch (e) { return false; } };
        if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t).then(() => true, () => old());
        return Promise.resolve(old());
    }
    /* X 비번 맡기기 (시온이 맡아 둠 · 메시지 · 대화 같은 잠금): letters.json xlock
       { pub: 열쇠 공개 절반(spki) · ct: 비번(공개 열쇠로 잠금) · cond: 보상 조건 · at: 잠근 때 · devs: { 기기: 기기 공개 열쇠 }
         rv: 시온이 준 쪽지 { id, at, ct: { 기기: 비번(그 기기 열쇠로) } } · last: 마지막으로 본 때 }
       비밀 절반은 GitHub 비밀값 XLOCK_KEY 에만 (화면엔 안 보이게 복사 → 붙여넣기) → letter.py 가 시온이 줄 때만 풀어서 기기 열쇠로 다시 잠금
       기기 열쇠는 이 기기 IndexedDB (꺼낼 수 없게) · 쪽지를 한 번 열면 쪽지는 지우고 기기 열쇠도 새로 → 다시 못 봄 */
    const XL_ALG = { name: 'RSA-OAEP', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' };
    const xlB64 = buf => { let t = ''; new Uint8Array(buf).forEach(c => { t += String.fromCharCode(c); }); return btoa(t); };
    const xlUnB64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
    function xlIdb(fn) {
        return new Promise((ok, no) => {
            const r = indexedDB.open('xlock', 1);
            r.onupgradeneeded = () => r.result.createObjectStore('k');
            r.onerror = () => no(r.error);
            r.onsuccess = () => { const db = r.result, tx = db.transaction('k', 'readwrite'), q = fn(tx.objectStore('k')); tx.oncomplete = () => { db.close(); ok(q && q.result); }; tx.onerror = () => no(tx.error); };
        });
    }
    async function xlNewDev() {   // 이 기기 열쇠 (비밀 절반은 꺼낼 수 없게)
        const k = await crypto.subtle.generateKey(XL_ALG, false, ['encrypt', 'decrypt']), old = await xlIdb(st => st.get('dev'));
        const d = { id: (old && old.id) || 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), priv: k.privateKey, pub: xlB64(await crypto.subtle.exportKey('spki', k.publicKey)) };
        await xlIdb(st => st.put(d, 'dev'));
        return d;
    }
    const xlDev = async () => (await xlIdb(st => st.get('dev'))) || xlNewDev();
    const xlState = () => (sion.data && sion.data.xlock) || {};
    const xlAccs = x => { x = x || {}; const l = Array.isArray(x.accs) ? x.accs.filter(a => a && a.ct) : []; return !l.length && x.ct ? [{ id: 'a0', handle: '', ct: x.ct, cond: x.cond || '', at: x.at, last: x.last, old: x.old }] : l; };
    const xlOn = () => !!(xlState().pub && xlAccs(xlState()).length);
    // 잠겨 있으면 이 기기도 쪽지를 받을 수 있게 등록 (메시지 · 대화를 열 때)
    async function xlRegister() {
        try {
            if (!xlOn() || !window.ghdb.hasToken() || !window.indexedDB || !crypto.subtle) return;
            const d = await xlDev(); if ((xlState().devs || {})[d.id] === d.pub) return;
            sion.data.xlock.devs = Object.assign({}, sion.data.xlock.devs, { [d.id]: d.pub });
            await sionCommit('X 잠금 기기 등록', cur => { if (cur.xlock) cur.xlock.devs = Object.assign({}, cur.xlock.devs, { [d.id]: d.pub }); });
        } catch (e) { console.warn('xlock dev', e); }
    }
    // 화면 위 카드 (메시지 · 대화(iframe) 어디서든 그 문서 위에) · 설정 카드와 같은 모양: Pretendard 13px 고정
    const XL_CSS = `.xl-bg{position:fixed;inset:0;z-index:2147483000;background:rgba(40,30,34,.32);display:flex;align-items:center;justify-content:center;padding:18px;-webkit-tap-highlight-color:transparent}
.xl-bg,.xl-bg *{font-family:'Pretendard Variable',Pretendard,-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo',sans-serif!important;font-size:13px;line-height:1.55;letter-spacing:0;box-sizing:border-box;-webkit-font-smoothing:antialiased}
.xl-c{width:min(340px,100%);max-height:86vh;overflow:auto;background:#fff;color:#4a4346;border:1px solid #e7dadd;border-radius:14px;padding:16px 16px 14px;box-shadow:0 10px 30px rgba(150,100,115,.18)}
.xl-c .xl-t{font-size:14px;font-weight:600;color:#3a3336;margin:0 0 6px}
.xl-c p{margin:6px 0}.xl-c .xl-s,.xl-c small{font-size:12px;color:#a8979c}.xl-c b{font-weight:600}
.xl-c .xl-lb{font-size:12px;color:#a8979c;margin:10px 0 4px}
.xl-c textarea,.xl-c input{width:100%;border:1px solid #e7dadd;border-radius:10px;padding:8px 10px;background:#fffdfd;color:#4a4346;outline:none;resize:vertical}
.xl-c textarea:focus,.xl-c input:focus{border-color:#f3b3c5}
.xl-c .xl-b{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px}
.xl-c button{appearance:none;border:1px solid #f3b3c5;background:#f3b3c5;color:#fff;font-weight:600;border-radius:9px;padding:7px 12px;cursor:pointer}
.xl-c button[data-ghost]{background:#fff;color:#6a6265;border-color:#e7dadd}
.xl-c button:disabled{opacity:.45;cursor:default}
.xl-c .xl-cp{flex:none;width:32px;height:32px;padding:0;display:grid;place-items:center;background:#fff;color:#e88aa8;border-color:#f3c1cf}
.xl-c .xl-pw{display:flex;align-items:center;gap:8px;margin:6px 0 4px;padding:9px 10px;border-radius:10px;background:#fff6f8}
.xl-c .xl-pw span{flex:1;min-width:0;font-family:ui-monospace,Menlo,monospace!important;font-size:15px;font-weight:600;word-break:break-all;user-select:all;-webkit-user-select:all}
.xl-c .xl-acc{display:flex;align-items:center;gap:8px;padding:9px 0;border-top:1px solid #f1e7ea}
.xl-c .xl-acc:first-of-type{border-top:0}
.xl-c .xl-acc .h{flex:1;min-width:0}.xl-c .xl-acc .h b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.xl-c .xl-acc button{padding:5px 9px;font-size:12px}`;
    function xlBox(doc, html, bind) {
        doc = doc || document;
        if (!doc.getElementById('xl-css')) { const s = doc.createElement('style'); s.id = 'xl-css'; s.textContent = XL_CSS; doc.head.appendChild(s); }
        const bg = doc.createElement('div');
        bg.className = 'xl-bg';
        bg.innerHTML = `<div class="xl-c" role="dialog">${html}</div>`;
        bg.addEventListener('click', e => {   // 비번 옆 복사 아이콘 → 누르면 ✓
            const c = e.target.closest('[data-cp]'); if (!c) return;
            copyText(c.dataset.cp).then(ok => { const was = c.innerHTML; c.textContent = ok ? '✓' : '!'; setTimeout(() => { c.innerHTML = was; }, 1200); });
        });
        const close = () => bg.remove();
        bg.addEventListener('click', e => { if (e.target === bg) close(); });
        doc.body.appendChild(bg);
        if (bind) bind(bg, close);
        return bg;
    }
    // 물어보기 · 알림도 같은 문서 위에 (대화 화면(iframe)에서 열면 거기에)
    const xlAsk = (doc, msg, ok, cancel) => new Promise(res => xlBox(doc, `<p style="margin:0;white-space:pre-line">${esc(msg)}</p><div class="xl-b"><button data-x="y">${esc(ok || 'OK')}</button>${cancel === false ? '' : `<button data-ghost data-x="n">${esc(cancel || '취소')}</button>`}</div>`, (bg, close) => {
        bg.querySelector('[data-x=y]').addEventListener('click', () => { close(); res(true); });
        const n = bg.querySelector('[data-x=n]'); if (n) n.addEventListener('click', () => { close(); res(false); });
    }));
    const XL_CP = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2.5"/><path d="M5 15H4.5A1.5 1.5 0 0 1 3 13.5v-9A1.5 1.5 0 0 1 4.5 3h9A1.5 1.5 0 0 1 15 4.5V5"/></svg>';
    const xlPwBox = pw => `<div class="xl-pw"><span>${esc(pw)}</span><button class="xl-cp" data-cp="${esc(pw)}" aria-label="복사" title="복사">${XL_CP}</button></div>`;
    const XL_SECRET_HOW = 'GitHub 저장소 → Settings → Secrets and variables → Actions → New repository secret · 이름 <b>XLOCK_KEY</b> · 값 붙여넣기';
    function xlNewPw() {   // 13자 (X 비번 규칙에 맞게: 소문자 · 대문자 · 숫자 · 기호 하나씩은 꼭, 자리는 섞어서)
        const sets = ['abcdefghijkmnpqrstuvwxyz', 'ABCDEFGHJKLMNPQRSTUVWXYZ', '23456789', '!@#$%&*?'], all = sets.join('');
        const r = crypto.getRandomValues(new Uint32Array(26)), p = [];
        for (let k = 0; k < 13; k++) { const set = k < 4 ? sets[k] : all; p.push(set[r[k] % set.length]); }
        for (let k = 12; k > 0; k--) { const m = r[13 + k] % (k + 1); [p[k], p[m]] = [p[m], p[k]]; }
        return p.join('');
    }
    async function xlEncrypt(pubB64, text) {
        const k = await crypto.subtle.importKey('spki', xlUnB64(pubB64), XL_ALG, false, ['encrypt']);
        return xlB64(await crypto.subtle.encrypt({ name: 'RSA-OAEP' }, k, new TextEncoder().encode(text)));
    }
    // 계정 여러 개: xlock.accs [{ id, handle(@아이디), ct, cond, at, last, old }] (예전 한 개짜리 xlock.ct 는 첫 계정으로 읽음)
    const xlHandle = h => { h = String(h || '').trim().replace(/^@+/, ''); return h ? '@' + h : ''; };
    const xlName = a => (a && a.handle) || 'X 계정';
    const xlWhen = t => t ? String(t).slice(0, 16).replace('T', ' ') : '';
    function xlPut(fn) {   // accs 고치기 (지금 화면 + 저장소 둘 다 같은 함수로)
        const ap = x => {
            if (!x) return;
            const accs = xlAccs(x).map(a => Object.assign({}, a));
            fn(accs, x);
            x.accs = accs.filter(a => a && a.ct);
            ['ct', 'cond', 'at', 'old'].forEach(k => delete x[k]);
        };
        ap(sion.data.xlock);
        return sionCommit('X 비번 맡기기', cur => ap(cur.xlock));
    }
    const xlEdit = (id, patch) => xlPut(accs => { const a = accs.find(x => x.id === id); if (a) Object.assign(a, patch); });
    // 설정: 열쇠 만들기(처음 한 번) → 계정 목록 (계정 추가 · 조건 · 다시 맡기기)
    function xlOpen(doc) {
        if (sionNeedToken()) return;
        if (!window.indexedDB || !crypto.subtle) { xlAsk(doc, '이 브라우저에선 쓸 수 없어요.', 'OK', false); return; }
        const xl = xlState();
        if (!xl.pub) {   // 1. 열쇠 만들기
            let pem = '', pub = '';
            xlBox(doc, `<div class="xl-t">X 비번 맡기기 · 열쇠 만들기</div>
                <p>시온만 쓸 수 있는 열쇠예요. 화면엔 안 보이고 복사만 돼요.</p>
                <p class="xl-s">${XL_SECRET_HOW}</p>
                <p class="xl-s" data-x="st">열쇠 만드는 중…</p>
                <div class="xl-b"><button data-x="copy" disabled>열쇠 복사</button><button data-x="done" disabled>붙여넣었어요</button><button data-ghost data-x="no">닫기</button></div>`, (bg, close) => {
                const q = k => bg.querySelector(`[data-x=${k}]`);
                crypto.subtle.generateKey(XL_ALG, true, ['encrypt', 'decrypt']).then(async k => {
                    const raw = xlB64(await crypto.subtle.exportKey('pkcs8', k.privateKey));
                    pem = '-----BEGIN PRIVATE KEY-----\n' + raw.match(/.{1,64}/g).join('\n') + '\n-----END PRIVATE KEY-----';
                    pub = xlB64(await crypto.subtle.exportKey('spki', k.publicKey));
                    q('st').textContent = '준비됐어요 · 복사 → GitHub 에 붙여넣기'; q('copy').disabled = false;
                }).catch(e => { q('st').textContent = '만들지 못했어요: ' + (e.message || e); });
                q('copy').addEventListener('click', () => { copyText(pem).then(ok => { q('st').textContent = ok ? '복사했어요 · XLOCK_KEY 에 붙여넣어 주세요' : '복사하지 못했어요'; if (ok) q('done').disabled = false; }); });
                q('no').addEventListener('click', close);
                q('done').addEventListener('click', async () => {
                    if (!await xlAsk(doc, 'GitHub 비밀값 XLOCK_KEY 에 붙여넣었죠?\n(안 넣으면 시온이 나중에 비번을 못 꺼내요)', '넣었어요')) return;
                    copyText(' '); pem = '';
                    sion.data.xlock = { pub };
                    sionCommit('X 잠금 열쇠', cur => { cur.xlock = { pub }; }).then(() => { close(); xlOpen(doc); }).catch(e => xlAsk(doc, '저장하지 못했어요.\n' + (e.message || e), 'OK', false));
                });
            });
            return;
        }
        const accs = xlAccs(xl), rv = xl.rv && xl.rv.ct ? xl.rv : null;
        xlBox(doc, `<div class="xl-t">X 비번 맡기기</div>
            ${rv ? `<p class="xl-s">안 열어 본 쪽지가 있어요 · ${esc(xlName(accs.find(a => a.id === rv.acc) || accs[0]))}</p>` : ''}
            <div>${accs.map(a => `<div class="xl-acc"><div class="h"><b>${esc(xlName(a))}</b><small>맡긴 날 ${esc(xlWhen(a.at))}${a.last ? ' · 본 날 ' + esc(xlWhen(a.last)) : ''}</small></div>
                <button data-ghost data-cond="${esc(a.id)}">조건</button><button data-ghost data-re="${esc(a.id)}">다시 맡기기</button></div>`).join('') || '<p class="xl-s">아직 맡긴 계정이 없어요</p>'}</div>
            <div class="xl-b"><button data-x="add">계정 추가</button><button data-ghost data-x="no">닫기</button></div>`, (bg, close) => {
            bg.querySelector('[data-x=no]').addEventListener('click', close);
            bg.querySelector('[data-x=add]').addEventListener('click', () => { close(); xlAdd(doc); });
            bg.querySelectorAll('[data-re]').forEach(b => b.addEventListener('click', () => { close(); xlRelock(doc, b.dataset.re); }));
            bg.querySelectorAll('[data-cond]').forEach(b => b.addEventListener('click', () => { close(); xlCond(doc, b.dataset.cond); }));
        });
    }
    function xlCond(doc, id) {
        const a = xlAccs(xlState()).find(x => x.id === id); if (!a) return;
        xlBox(doc, `<div class="xl-t">${esc(xlName(a))} · 보상 조건</div>
            <div class="xl-lb">계정</div><input data-x="h" value="${esc(a.handle || '')}" placeholder="@아이디" autocapitalize="off" autocomplete="off" spellcheck="false">
            <div class="xl-lb">보상 조건</div><textarea data-x="cond" rows="3" placeholder="예: 오늘 할 일 다 하기 · 3시간 공부하기">${esc(a.cond || '')}</textarea>
            <div class="xl-b"><button data-x="save">저장</button><button data-ghost data-x="no">닫기</button></div>`, (bg, close) => {
            const q = k => bg.querySelector(`[data-x=${k}]`);
            q('no').addEventListener('click', () => { close(); xlOpen(doc); });
            q('save').addEventListener('click', () => {
                xlEdit(id, { cond: q('cond').value.trim(), handle: xlHandle(q('h').value) }).then(() => { toast('저장했어요'); close(); xlOpen(doc); })
                    .catch(e => xlAsk(doc, '저장하지 못했어요.\n' + (e.message || e), 'OK', false));
            });
        });
    }
    // 계정 추가: @아이디 · 조건 → 새 비번 만들고 복사만 (화면엔 안 보임) → 바로 맡김
    function xlAdd(doc) {
        const xl = xlState();
        xlBox(doc, `<div class="xl-t">계정 추가</div>
            <div class="xl-lb">계정</div><input data-x="h" placeholder="@아이디" autocapitalize="off" autocomplete="off" spellcheck="false">
            <div class="xl-lb">보상 조건</div><textarea data-x="cond" rows="2" placeholder="예: 오늘 할 일 다 하기 · 3시간 공부하기"></textarea>
            <p class="xl-s">새 비번은 복사만 돼요 → X 설정 → 비밀번호 변경 → 새 비밀번호 두 칸에 붙여넣기 → 다른 기기 모두 로그아웃</p>
            <p class="xl-s" data-x="st"></p>
            <div class="xl-b"><button data-x="make">비번 만들고 복사</button><button data-x="again" disabled data-ghost>한 번 더 복사</button><button data-ghost data-x="no">닫기</button></div>`, (bg, close) => {
            const q = k => bg.querySelector(`[data-x=${k}]`);
            let pw = '';
            q('make').addEventListener('click', () => {
                if (pw) return;
                const h = xlHandle(q('h').value); if (!h) { q('st').textContent = '@아이디를 먼저 적어 주세요'; q('h').focus(); return; }
                pw = xlNewPw(); copyText(pw);   // 누른 그 자리에서 복사 (아이폰은 기다렸다 복사하면 막힘)
                const c = q('cond').value.trim(), d0 = xlDev();
                q('make').disabled = true; q('st').textContent = '복사했어요 · 시온한테 맡기는 중…';
                Promise.all([xlEncrypt(xl.pub, pw), d0]).then(([ct, d]) => {
                    const acc = { id: 'a' + Date.now().toString(36), handle: h, ct, cond: c, at: stamp() };
                    sion.data.xlock.devs = Object.assign({}, sion.data.xlock.devs, { [d.id]: d.pub });
                    return xlPut((accs, x) => { accs.push(acc); x.devs = Object.assign({}, x.devs, { [d.id]: d.pub }); });
                }).then(() => { q('st').innerHTML = '시온이 맡았어요 🔒 <b>지금 X에 붙여넣어 바꿔 주세요.</b>'; q('again').disabled = false; q('no').textContent = 'X에서 바꿨어요'; })
                  .catch(e => { pw = ''; q('make').disabled = false; q('st').textContent = '맡기지 못했어요: ' + (e.message || e); });
            });
            q('again').addEventListener('click', () => { if (pw) copyText(pw); });
            q('no').addEventListener('click', () => { if (pw) copyText(' '); pw = ''; close(); xlOpen(doc); });
        });
    }
    // 새 비번으로 다시 맡기기: X '현재 비밀번호' 칸에 넣을 지금 비번을 꼭 보여 줌 → 새 비번은 복사만
    //   지금 비번은 쪽지를 본 뒤에만 풀 수 있음 (acc.old: 쪽지 볼 때 기기마다 잠가 둔 것) — 아니면 아무도 몰라서 못 바꿈
    async function xlRelock(doc, id) {
        const xl = xlState(), a = xlAccs(xl).find(x => x.id === id); if (!a) return;
        let d = null; try { d = await xlIdb(st => st.get('dev')); } catch (e) {}
        if (!a.old) { xlAsk(doc, '아직 바꿀 수 없어요.\n지금 비번은 시온 쪽지로 한 번 받은 뒤에만 다시 볼 수 있어요.', 'OK', false); return; }
        if (!d || !a.old[d.id]) { xlAsk(doc, '쪽지를 본 기기(폰 · PC)에서 바꿔 주세요.', 'OK', false); return; }
        let old = '';
        try { old = new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'RSA-OAEP' }, d.priv, xlUnB64(a.old[d.id]))); }
        catch (e) { xlAsk(doc, '지금 비번을 풀지 못했어요.\n' + (e.message || e), 'OK', false); return; }
        xlBox(doc, `<div class="xl-t">${esc(xlName(a))} · 다시 맡기기</div>
            <div class="xl-lb">지금 비번 (X '현재 비밀번호' 칸에)</div>
            ${xlPwBox(old)}
            <div class="xl-lb">보상 조건</div><textarea data-x="cond" rows="2">${esc(a.cond || '')}</textarea>
            <p class="xl-s">새 비번은 복사만 돼요 → '새 비밀번호' 두 칸에 붙여넣기 → 다른 기기 모두 로그아웃</p>
            <p class="xl-s" data-x="st"></p>
            <div class="xl-b"><button data-x="make">새 비번 만들고 복사</button><button data-x="again" disabled data-ghost>한 번 더 복사</button><button data-ghost data-x="no">닫기</button></div>`, (bg, close) => {
            const q = k => bg.querySelector(`[data-x=${k}]`);
            let pw = '';
            q('make').addEventListener('click', () => {
                if (pw) return;
                pw = xlNewPw(); copyText(pw);
                const c = q('cond').value.trim();
                q('make').disabled = true; q('st').textContent = '복사했어요 · 시온한테 맡기는 중…';
                xlEncrypt(xl.pub, pw).then(ct => xlPut(accs => { const x = accs.find(y => y.id === id); if (x) { Object.assign(x, { ct, cond: c, at: stamp() }); delete x.old; } }))
                    .then(() => { q('st').innerHTML = '시온이 새 비번을 맡았어요 🔒 <b>지금 X에서 바꿔 주세요.</b>'; q('again').disabled = false; q('no').textContent = 'X에서 바꿨어요'; })
                    .catch(e => { pw = ''; q('make').disabled = false; q('st').textContent = '맡기지 못했어요: ' + (e.message || e); });
            });
            q('again').addEventListener('click', () => { if (pw) copyText(pw); });
            q('no').addEventListener('click', () => { if (pw) copyText(' '); pw = old = ''; close(); });
        });
    }
    // 시온이 준 쪽지 열기: 이 기기 열쇠로 풀어서 딱 한 번 (열자마자 쪽지 지우고 기기 열쇠도 새로)
    async function xlShow(rid, doc) {
        const xl = xlState(), rv = xl.rv;
        if (!rv || rv.id !== rid || !rv.ct) { xlBox(doc, `<div class="xl-t">이미 본 쪽지예요 🔒</div><p>시온이 딱 한 번만 보여 준댔어요.</p><div class="xl-b"><button data-x="no">알겠어</button></div>`, (bg, close) => bg.querySelector('[data-x=no]').addEventListener('click', close)); return; }
        if (sionNeedToken()) return;
        let d = null; try { d = await xlIdb(st => st.get('dev')); } catch (e) {}
        if (!d || !rv.ct[d.id]) { xlAsk(doc, '이 기기에 온 쪽지가 아니에요.\n쪽지를 받을 때 쓰던 다른 기기(폰 · PC)에서 열어 주세요.', 'OK', false); return; }
        const acc = xlAccs(xl).find(a => a.id === rv.acc) || xlAccs(xl)[0];
        if (!await xlAsk(doc, `${xlName(acc)} 비번 쪽지를 열까요?\n딱 한 번만 볼 수 있어요. 닫으면 다시 못 봐요.`, '열기')) return;
        let pw = '';
        try { pw = new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'RSA-OAEP' }, d.priv, xlUnB64(rv.ct[d.id]))); }
        catch (e) { xlAsk(doc, '쪽지를 풀지 못했어요.\n' + (e.message || e), 'OK', false); return; }
        const nd = await xlNewDev().catch(() => null), at = stamp();   // 기기 열쇠 새로 (지난 쪽지는 이제 이 기기로도 못 풂)
        const devs = Object.assign({}, xl.devs, nd ? { [nd.id]: nd.pub } : {}), old = {};   // 다시 맡길 때 '지금 비번'으로 보여 줄 것 (기기마다 잠가 둠)
        await Promise.all(Object.entries(devs).map(([k, pub]) => xlEncrypt(pub, pw).then(c => { old[k] = c; }).catch(() => {})));
        const aid = acc && acc.id;
        xlPut((accs, x) => {
            delete x.rv; x.last = at; x.devs = Object.assign({}, x.devs, nd ? { [nd.id]: nd.pub } : {});
            const a = accs.find(y => y.id === aid); if (a) { a.last = at; if (Object.keys(old).length) a.old = old; }
        }).catch(e => console.warn('xlock seen', e));
        sionRefresh();
        xlBox(doc, `<div class="xl-t">${esc(xlName(acc))} · 시온이 한 번만 보여 주는 쪽지 🔑</div>
            ${xlPwBox(pw)}
            <p class="xl-s">닫으면 다시 못 봐요. 바꿀 땐 설정 → X 비번 맡기기 → 다시 맡기기 (그때 이 비번을 한 번 더 보여 줘요).</p>
            <div class="xl-b"><button data-ghost data-x="no">닫기</button></div>`, (bg, close) => {
            bg.querySelector('[data-x=no]').addEventListener('click', () => { pw = ''; close(); });
        });
    }
    // 메시지 · 대화 줄: 시온이 준 쪽지 (안 열었으면 열기 버튼)
    const xlRowHtml = r => { const rv = xlState().rv || {}, live = rv.id === r.xl, acc = xlAccs(xlState()).find(a => a.id === rv.acc); return `<button class="sn-b sn-xlb" data-act="sn-xl" data-xl="${esc(r.xl)}" style="cursor:pointer;text-align:left">${live ? `🔑 ${esc(acc && acc.handle ? acc.handle + ' ' : 'X ')}비번 쪽지<br><small style="opacity:.7">한 번만 볼 수 있어요 · 누르면 열기</small>` : '🔒 이미 본 비번 쪽지'}</button>`; };
    /* 말 고치기 카드 (메시지 · 대화 같은 모양 — chat-ui.css .ch-ed): 글 + 보낸 날짜 · 시각
       at: 기록된 시각 · kst: 메시지처럼 '적힌 시각 그대로'(+09:00 등 붙은 그대로) · 아니면 ISO(기기 시간으로 보여 줌)
       → { text?(바뀐 때만), at?(바뀐 때만) } 또는 null */
    function editMsgCard({ who, text, at, max, hint, kst, doc }) {
        const D = doc || document, W = D.defaultView || window;   // 대화(Status 안쪽 창)는 그 창에 띄움
        return new Promise(resolve => {
            const p2 = n => String(n).padStart(2, '0');
            const had = (text || '').trim();
            let d0 = '', t0 = '', off = '';
            if (kst) { const mm = /^(\d{4}-\d\d-\d\d)T(\d\d:\d\d)(?::\d\d(?:\.\d+)?)?(Z|[+-]\d\d:\d\d)?/.exec(at || ''); if (mm) { d0 = mm[1]; t0 = mm[2]; off = mm[3] || stamp().slice(19); } }
            else { const d = new Date(at); if (!isNaN(d)) { d0 = d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); t0 = p2(d.getHours()) + ':' + p2(d.getMinutes()); } }
            const bg = D.createElement('div');
            bg.className = 'ch-ed-bg';
            bg.innerHTML = `<form class="ch-ed" role="dialog" aria-modal="true" aria-label="메시지 고치기">
                <div class="ch-ed-h"><b>메시지 고치기</b><span>${esc(who || '')}</span></div>
                <textarea class="ch-ed-t" rows="3"${max ? ` maxlength="${max}"` : ''} aria-label="내용">${esc(text || '')}</textarea>
                ${hint ? `<p class="ch-ed-hint">${esc(hint)}</p>` : ''}
                ${d0 ? `<div class="ch-ed-time"><span>보낸 시각</span><input type="date" value="${d0}" aria-label="날짜" required><input type="time" value="${t0}" aria-label="시각" required></div>` : ''}
                <div class="ch-ed-btns"><button type="button" class="no">취소</button><button type="submit" class="main">저장</button></div>
            </form>`;
            D.body.appendChild(bg);
            const f = bg.firstElementChild, ta = f.querySelector('textarea'), [di, ti] = f.querySelectorAll('input'), ok = f.querySelector('.main');
            const fit = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight + 2, W.innerHeight * .4) + 'px'; ok.disabled = !ta.value.trim() && !!had; };
            const done = r => { D.removeEventListener('keydown', key, true); bg.classList.add('out'); setTimeout(() => bg.remove(), 160); resolve(r); };
            const key = e => { if (e.key === 'Escape') { e.preventDefault(); done(null); } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); f.requestSubmit ? f.requestSubmit() : ok.click(); } };
            D.addEventListener('keydown', key, true);
            ta.addEventListener('input', fit); fit();
            bg.addEventListener('click', e => { if (e.target === bg || e.target.closest('.no')) done(null); });
            f.addEventListener('submit', e => {
                e.preventDefault();
                const t = ta.value.trim(); if (!t && had) return;
                const r = {};
                if (t !== had) r.text = t;
                if (di && di.value && ti.value && (di.value !== d0 || ti.value !== t0)) r.at = kst ? `${di.value}T${ti.value}:00${off}` : new Date(`${di.value}T${ti.value}`).toISOString();
                done(r.text != null || r.at ? r : null);
            });
            setTimeout(() => { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }, 60);
        });
    }
    window.__chEdit = editMsgCard; window.__chCopy = copyText;   // 대화(Status)도 같은 카드 · 복사
    // 메시지 하나 고치기(fn) 또는 지우기(fn 없음)
    function sionEditMsg(mid, fn, message, resort) {
        if (sionNeedToken()) return;
        const apply = list => {
            const i = list.findIndex(x => x.id === mid); if (i < 0) return;
            if (!fn) { list.splice(i, 1); return; }
            fn(list[i]);
            if (resort) {   // 시간을 바꿨으면 그 시간 자리로 옮김
                const [x] = list.splice(i, 1), t = Date.parse(x.at);
                let j = list.findIndex(y => Date.parse(y.at) > t); if (j < 0) j = list.length;
                list.splice(j, 0, x);
            }
        };
        apply(sion.data.chat); renderWin('sion'); drawSionBtn();
        sionCommit(message, cur => apply(cur.chat)).catch(e => { mjAlert('저장하지 못했어요.\n' + (e.message || e)); loadSion(true); });
    }

    // 메시지: 시간 차가 1시간 넘으면 날짜·시각 줄, 같은 사람이 이어 보낸 말풍선은 마지막에만 꼬리
    function sionStamp(at) {   // 기록된 한국 시간 그대로 (기기 시간대와 상관없이)
        const [y, mo, d, h, mi] = (at.match(/\d+/g) || []).map(Number);
        return `<b>${mo}월 ${d}일 (${KDOW[new Date(y, mo - 1, d).getDay()]})</b> ${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${pad(mi)}`;
    }
    const kkTime = at => { const [, , , h, mi] = (at.match(/\d+/g) || []).map(Number); return `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${pad(mi)}`; };
    const kkDay = at => { const [y, mo, d] = (at.match(/\d+/g) || []).map(Number); return `${y}년 ${mo}월 ${d}일 ${KDOW[new Date(y, mo - 1, d).getDay()]}요일`; };
    const snMark = (s, q) => { const t = esc(s); if (!q) return t; const qq = esc(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); return t.replace(new RegExp(qq, 'gi'), x => `<mark>${x}</mark>`); };
    function sionBubbles(st) {
        const all = sion.data.chat || [], q = (st.q || '').trim().toLowerCase();
        const who = st.searching && st.who;   // 찾기 물방울: fav · si · me
        const filtered = st.favs || q || who;
        const c = all.filter(r => !sion.rqHide.has(r.id) && (r.img || r.kind || r.del || noOoc(r.text)) && (!st.favs || r.fav) && (!q || noOoc(r.text).toLowerCase().includes(q))
            && (!who || (who === 'fav' ? r.fav : who === 'me' ? r.from === 'me' : r.from !== 'me')));
        const t = r => new Date(r.at).getTime();
        // 테마를 쓰면 카톡처럼: 날이 바뀔 때만 '2026년 12월 6일 일요일 >' · 시간은 말풍선 옆 (같은 사람·같은 분이면 마지막에만)
        const kk = !!KT.theme && !filtered;
        let html = '';
        const reRow = (r, you, pic) => { const p = reactPill(r); return p ? `<div class="sn-rerow ${you ? 'you' : 'me'}${pic ? ' pic' : ''}">${p}</div>` : ''; };
        // 카톡처럼 안 읽음 '1': 시온이 마지막으로 말한 뒤 내가 보낸 것 — 1분 모아 보내는 동안은 그대로, 시온이 읽고 ••• 하면 사라짐
        const waiting = !!(sion.wait.chat || sion.wait.aftercall || sion.rqHide.size);   // 시온 말풍선이 하나씩 오는 중에도 •••
        const lastYou = all.reduce((m, r) => r.from !== 'me' ? Math.max(m, t(r)) : m, 0);
        const unread = r => kk && !waiting && r.from === 'me' && t(r) > lastYou;
        c.forEach((r, i) => {
            const prev = c[i - 1], next = c[i + 1];
            const newDay = !prev || r.at.slice(0, 10) !== prev.at.slice(0, 10);
            const head = filtered || !prev || t(r) - t(prev) > 3600000 || (kk && newDay);
            const tail = filtered || !next || next.from !== r.from || t(next) - t(r) > 3600000 || (kk && next.at.slice(0, 10) !== r.at.slice(0, 10));
            const showT = kk && (!next || next.from !== r.from || next.at.slice(0, 16) !== r.at.slice(0, 16) || next.kind === 'call' || r.kind === 'call');
            const edl = r.ed && !sion.rqFlash.has(r.id) && !r.del ? '<i class="sn-ed">수정됨</i>' : '';
            const tm = sionFailed(r) ? FAIL_HTML(r.id) : sionSending(r) ? SENDING_HTML : showT || unread(r) || edl ? `<span class="sn-t">${edl}${unread(r) ? '<b class="sn-1">1</b>' : ''}${showT ? kkTime(r.at) : ''}</span>` : '';
            if (r.sys) { html += `<div class="sn-sys" data-mid="${esc(r.id)}">${esc(String(r.text || '').replace(/^\(|\)$/g, ''))}</div>`; return; }   // 송금 받음 · 투표 같은 내 쪽 한 줄
            if (r.del && !sion.rqFlash.has(r.id)) {   // 메시지가 삭제되었습니다
                html += `<div data-mid="${esc(r.id)}"${st.msel && st.msel.has(r.id) ? ' data-sel="1"' : ''} class="sn-row ${r.from === 'me' ? 'me' : 'you'} tail"><div class="sn-b sn-del" data-id="${esc(r.id)}"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.3v.2"/></svg>메시지가 삭제되었습니다.</div>${tm}</div>`;
                return;
            }
            if (kk) { if (newDay) html += `<div class="sn-day">${kkDay(r.at)}<svg viewBox="0 0 24 24" width="11" height="11" aria-hidden="true"><path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></div>`; }
            else if (head) html += `<div class="sn-when">${sionStamp(r.at)}</div>`;
            // 사진 · 이모티콘 · 카드 · 통화 · 쪽지도 글 말풍선과 같은 줄에 (프사 칸만큼 들여쓰기 · 묶음 첫 줄이면 프사 · 이름)
            const pYou = r.from !== 'me', pOn = pYou && (KT.opt.showPic || KT.opt.showName), pFirst = head || !prev || prev.from !== r.from || prev.kind === 'call';
            const pCls = pOn ? ' kk-p' + (KT.opt.showPic ? ' pic' : '') + (pFirst ? ' first' : '') : '';
            const pHead = pOn && pFirst ? (KT.opt.showPic ? `<span class="kk-av" data-act="sn-prof">${kkAvatar()}</span>` : '') + (KT.opt.showName ? `<span class="kk-nm">${esc(contact())}</span>` : '') : '';
            if (r.kind === 'call') {   // 통화 기록 말풍선 (부재중이면 눌러서 다시 걸기)
                const missed = r.status === 'missed';
                html += `<div data-mid="${esc(r.id)}"${st.msel && st.msel.has(r.id) ? ' data-sel="1"' : ''} class="sn-row ${r.from === 'me' ? 'me' : 'you'} tail${pCls}">${pHead}<button class="sn-b sn-callb${missed ? ' missed' : ''}" data-act="${missed ? 'sn-callback' : 'call-log'}" data-v="${esc(r.call || '')}">${KK.phone}<span><b>${missed ? '부재중 전화' : r.from === 'me' ? '보이스톡' : '보이스톡'}</b><small>${missed ? '눌러서 다시 걸기' : r.status === 'noanswer' ? '응답 없음' : '통화 ' + esc(r.text || '')}</small></span></button>${tm}</div>`;
                return;
            }
            if (r.xl) {   // 시온이 준 X 비번 쪽지
                html += `<div data-mid="${esc(r.id)}"${st.msel && st.msel.has(r.id) ? ' data-sel="1"' : ''} class="sn-row you tail${pCls}">${pHead}${xlRowHtml(r)}${tm}</div>`;
                return;
            }
            if (r.stk) {   // 이모티콘 (말풍선 없이 그림만 · 꾹 누르면 지우기)
                html += `<div data-mid="${esc(r.id)}"${st.msel && st.msel.has(r.id) ? ' data-sel="1"' : ''} class="sn-row ${r.from === 'me' ? 'me' : 'you'} tail${pCls}">${pHead}<div class="sn-stk" data-id="${esc(r.id)}">${r.q ? quoteHtml(r.q) : ''}${imgTag(r.img, 'sn-stki')}</div>${tm}</div>${reRow(r, r.from !== 'me', false)}`;
                return;
            }
            if (r.img) {   // 사진 (누르면 크게 · 시온 사진은 꾹 → 다시 만들기 · 빼기)
                if (r.from !== 'me') { html += `<div data-mid="${esc(r.id)}"${st.msel && st.msel.has(r.id) ? ' data-sel="1"' : ''} class="sn-row you tail${pCls}">${pHead}<div class="sn-img${r.land ? ' land' : ''}"${/^\d+\/\d+$/.test(r.ar || '') ? ` style="aspect-ratio:${r.ar};width:${(+r.ar.split('/')[0] >= +r.ar.split('/')[1]) ? 240 : 180}px"` : ''} data-id="${esc(r.id)}" data-nolb>${imgTag(r.img, 'sn-imgi').replace(' loading="lazy"', r.land == null && !r.ar ? ' onload="this.parentNode.classList.toggle(\'land\',this.naturalWidth>this.naturalHeight)"' : '')}</div>${tm}</div>${reRow(r, true, false)}`; return; }
                html += `<div data-mid="${esc(r.id)}"${st.msel && st.msel.has(r.id) ? ' data-sel="1"' : ''} class="sn-row ${r.from === 'me' ? 'me' : 'you'} tail${pCls}">${pHead}<div class="sn-img${r.land ? ' land' : ''}"${/^\d+\/\d+$/.test(r.ar || '') ? ` style="aspect-ratio:${r.ar};width:${(+r.ar.split('/')[0] >= +r.ar.split('/')[1]) ? 240 : 180}px"` : ''} data-id="${esc(r.id)}" data-nolb>${imgTag(r.img, 'sn-imgi').replace(' loading="lazy"', r.land == null && !r.ar ? ' onload="this.parentNode.classList.toggle(\'land\',this.naturalWidth>this.naturalHeight)"' : '')}</div>${tm}</div>${reRow(r, r.from !== 'me', false)}`;
                return;
            }
            const cd = r.card || (window.PlusSheet && window.PlusSheet.of(noOoc(r.text)));
            if (cd && window.PlusSheet) {   // 선물 · 송금 · 위치 · 노래 · 일정 카드
                html += `<div data-mid="${esc(r.id)}"${st.msel && st.msel.has(r.id) ? ' data-sel="1"' : ''} class="sn-row ${r.from === 'me' ? 'me' : 'you'} tail${pCls}">${pHead}<div class="sn-cardb" data-id="${esc(r.id)}">${r.q ? quoteHtml(r.q) : ''}${window.PlusSheet.card(cd, r.from === 'me')}</div>${tm}</div>${reRow(r, r.from !== 'me', false)}`;
                return;
            }
            const shown = sion.rqFlash.has(r.id) ? (r.typo || r.was || '') : noOoc(r.text);   // 오타 · 지운 말은 잠깐 원래 글
            const ph = PHOTO_RE.exec(shown);
            const inner = ph ? `<span class="ph">${IMG_SVG}</span><span class="cap">${snMark(ph[1], q)}</span>` : snMark(shown, q);
            const first = head || !prev || prev.from !== r.from || prev.kind === 'call';
            const you = r.from !== 'me', prof = you && (KT.opt.showPic || KT.opt.showName);
            html += `<div data-mid="${esc(r.id)}"${st.msel && st.msel.has(r.id) ? ' data-sel="1"' : ''} class="sn-row ${you ? 'you' : 'me'}${tail && !ph ? ' tail' : ''}${first ? ' first' : ''}${ph ? ' photo' : ''}${prof ? ' kk-p' + (KT.opt.showPic ? ' pic' : '') : ''}">
                ${prof && first && KT.opt.showPic ? `<span class="kk-av" data-act="sn-prof">${kkAvatar()}</span>` : ''}
                ${prof && first && KT.opt.showName ? `<span class="kk-nm">${esc(contact())}</span>` : ''}
                <div class="sn-b${ph ? ' sn-photo' : ''}${r.q ? ' has-q' : ''}" data-id="${esc(r.id)}">${r.q ? quoteHtml(r.q) : ''}${inner}</div>${tm}</div>${reRow(r, you, prof && KT.opt.showPic)}`;
        });
        if (!filtered && waiting) {   // ••• 도 시온 말풍선처럼: 새 묶음이면 프사·이름
            const last = c[c.length - 1], prof = KT.opt.showPic || KT.opt.showName;
            const first = !last || last.from === 'me' || last.kind === 'call' || Date.now() - t(last) > 3600000;
            html += `<div class="sn-row you tail${first ? ' first' : ''}${prof ? ' kk-p' + (KT.opt.showPic ? ' pic' : '') : ''}">${prof && first && KT.opt.showPic ? `<span class="kk-av" data-act="sn-prof">${kkAvatar()}</span>` : ''}${prof && first && KT.opt.showName ? `<span class="kk-nm">${esc(contact())}</span>` : ''}<div class="sn-b sn-typing"><i></i><i></i><i></i></div></div>`;
        }
        if (!filtered && !q && !st.favs) html += withChip();
        if (!c.length && !sion.wait.chat) html += empty(st.favs ? '하트를 누른 메시지가 없어요.<br>말풍선을 꾹 누르면 하트를 줄 수 있어요.' : q ? '찾는 메시지가 없어요.' : `아침 · 점심 · 저녁에 ${esc(contact())}한테서 메시지가 와요`);
        return html;
    }
    /* 같이 있을 때(Status 설정: 민정 집 + 시온 집, 또는 시온이랑 함께): 마지막 메시지 밑 가운데에 시온 카오모지 + 하는 일
       누르면 '지금 어디?' → 위치 바꾸기·함께 끄기 (채팅 기록은 안 남김, 다시 켜는 건 Status에서) */
    const ST_KAO = { calm: '( ˘_˘ )', happy: '(｡•ᴗ•｡)', love: '(˘ᵕ˘)♡', surprised: '( ꒪o꒪ )', sleepy: '( ˘ω˘ )zZ', bored: '( ¬_¬ )', sulky: '( ˘^˘ )', tired: '( ´ー｀)' };
    const ST_PLACES = ['집', '외출', '출근', '학교', '산책'];
    const stPlace = st => ({ home: '집', out: '외출' })[st.me] || st.me || '집';
    function withNow() {
        const st = S().status || {};
        if (st.mode === 'together') return 'out';
        const au = ((sion.cfg || {}).world || '') === 'au';   // 현대물: 시온은 기본 떨어져 있음 (같이 = si 'home')
        return stPlace(st) === '집' && (au ? st.si === 'home' : st.si !== 'out' && st.si !== 'work') ? 'home' : '';   // 시온 외출·출근이면 떨어져 있음
    }
    function withChip() {
        if (!withNow()) return '';
        const s = (sion.data && sion.data.status && sion.data.status.sion) || {}, fresh = h => s.at && Date.now() - Date.parse(s.at) < h * 3600000;
        const m = s.mood && fresh(3) && ST_KAO[s.mood] ? s.mood : 'calm';
        return `<button class="sn-with" data-act="sn-with" type="button"><span class="k">${esc(ST_KAO[m])}</span><span class="a">${esc(s.act && fresh(6) ? s.act : '옆에 있는 중')}</span></button>`;
    }
    function withMenu() {
        const st = S().status || {}, cur = stPlace(st), list = Array.isArray(st.places) && st.places.length ? st.places.filter(Boolean) : ST_PLACES.slice();
        if (!list.includes('집')) list.unshift('집');
        const put = (msg, fn) => statusSave(msg, d => { const o = d.settings.status = Object.assign({}, d.settings.status || {}); fn(o); Object.keys(o).forEach(k => o[k] === undefined && delete o[k]); });
        const done = () => { if (wins.sion) renderWin('sion'); };
        const items = list.map(p => ({ label: (p === cur ? '✓ ' : '') + esc(p), cls: p === cur ? 'main' : '', run: () => {
            if (p === cur) return;
            put('Status: 민정 ' + p, o => { o.me = p; o.meAt = new Date().toISOString(); if (p === '집') o.mode = undefined; });
            done();
        } }));
        items.push({ label: '시온이랑 함께 끄기', run: () => {
            put('Status: 함께 끝', o => { if (stPlace(o) === '집') { o.si = 'out'; o.mode = undefined; } else o.mode = undefined; });
            done();
        } });
        items.push({ label: '닫기', cls: 'ghost' });
        sheet('지금 어디?', withNow() === 'out' ? '시온이랑 같이 ' + esc(cur) : '둘 다 집', items, wins.sion && wins.sion.el);
    }
    function sionTools(st) {
        const pushOn = sion.push === true;
        return `<div class="sn-tools">
            <button class="${st.searching ? 'on' : ''}" data-act="sn-search" title="검색">${SN_SVG.search}</button>
            ${st.searching ? `<input data-sn="q" type="text" enterkeyhint="search" placeholder="${st.tab === 'Letter' ? '편지 검색' : '메시지 검색'}" value="${esc(st.q || '')}" autocomplete="off">` : '<span class="sp"></span>'}
            ${st.tab === 'Message' ? `<button class="${st.favs ? 'on' : ''}" data-act="sn-favs" title="하트 모아 보기">${SN_SVG.heart(st.favs)}</button>`
                : `<button class="${st.lfavs ? 'on' : ''}" data-act="sn-lfavs" title="하트 편지 모아 보기">${SN_SVG.heart(st.lfavs)}</button>`}
            <button class="${pushOn ? 'on' : ''}" data-act="sn-push" title="${pushOn ? '알림 켜짐' : '알림 켜기'}">${SN_SVG.bell(pushOn)}</button>
        </div>`;
    }
    function sionChatView(st) {
        if (!sion.data) return '<div class="sn-chat">' + empty('불러오는 중…') + '</div>';
        if (sion.push === null) sionPushState();
        const top = st.searching ? `<div class="kk-search"><input data-sn="q" type="text" enterkeyhint="search" placeholder="대화 내용 검색" value="${esc(st.q || '')}" autocomplete="off"><button data-act="sn-search">취소</button></div>`
            : st.favs ? `<div class="kk-search kk-fav"><span>♥ 하트 모아 보기</span><button data-act="sn-favs">닫기</button></div>`
            : st.msel ? `<div class="kk-search kk-fav kk-msel"><button data-act="sn-msel-x">취소</button><span>${st.msel.size ? st.msel.size + '개 골랐어요' : '지울 메시지를 눌러요'}</span><button data-act="sn-msel-all">전체</button><button class="del" data-act="sn-msel-del"${st.msel.size ? '' : ' disabled'}>삭제</button></div>` : '';
        return top + `<div class="sn-chat sn-results${st.msel ? ' selecting' : ''}">${sionBubbles(st)}</div>
            ${st.reply ? `<div class="kk-rebar"><div><b>${esc(quoteWho(st.reply))}에게 답장</b><span>${esc(st.reply.t)}</span></div><button data-act="sn-re-x" aria-label="답장 취소">✕</button></div>` : ''}
            ${st.emo && st.emoPv != null && emoList()[+st.emoPv] ? `<div class="emo-pvw"><div class="emo-pv"><button class="emo-pv-img" data-act="emo-pv-send" aria-label="이모티콘 보내기">${imgTag(emoList()[+st.emoPv].img, '')}</button><button class="emo-pv-x" data-act="emo-pv-x" aria-label="미리보기 닫기">${EI.x}</button></div></div>` : ''}
            <div class="sn-bar kk-bar">
                <button class="kk-plus" data-act="sn-photo" aria-label="사진 보내기">+</button>
                <div class="sn-field">
                    <textarea data-sn="msg" rows="1" maxlength="3000" placeholder="메시지 입력">${esc(st.draft || '')}</textarea>
                    <button class="kk-smile${st.emo ? ' on' : ''}" data-act="sn-emo" aria-label="이모티콘">${KK.smile}</button>
                </div>
                <button class="sn-send kk-send${(st.draft || '').trim() || (st.emo && st.emoPv != null) ? ' on' : ''}" data-act="sn-send" aria-label="보내기"><span class="i-up">${KK.up}</span><span class="i-hash">${KK.hash}</span></button>
            </div>${st.emo ? emoPanel(st) : ''}`;
    }
    function sionDays() {
        const ks = Object.keys((sion.data && sion.data.letters) || {});
        if (!ks.includes(sionLetterDay())) ks.push(sionLetterDay());
        return ks.sort();
    }
    function sionLetterResults(st) {
        const q = (st.q || '').trim().toLowerCase();
        if (!q) return empty('편지 내용으로 찾아요.');
        const hits = Object.keys(sion.data.letters).sort().reverse().filter(k => {
            const lt = sion.data.letters[k];
            return (lt.body || '').toLowerCase().includes(q) || (lt.replies || []).some(r => r.text.toLowerCase().includes(q));
        });
        if (!hits.length) return empty('찾는 편지가 없어요.');
        return hits.map(k => {
            const body = sion.data.letters[k].body || '', i = body.toLowerCase().indexOf(q);
            const snip = i < 0 ? body.slice(0, 60) : (i > 20 ? '…' : '') + body.slice(Math.max(0, i - 20), i + 50);
            return `<button class="sn-hit" data-act="sn-lgo" data-v="${k}"><span class="d">${dayTitle(k)}</span><span class="s">${snMark(snip.replace(/\s+/g, ' '), st.q.trim())}</span></button>`;
        }).join('');
    }
    function sionLetterView(st) {
        if (!sion.data) return empty('불러오는 중…');
        if (st.searching) return sionTools(st) + `<div class="sn-results">${sionLetterResults(st)}</div>`;
        if (st.lw) return sionLetterWriter(st);
        if (st.llist && !st.searching && !st.lfavs) return sionLetterList(st);
        if (st.lfavs) {
            const favs = Object.keys(sion.data.letters).sort().reverse().filter(k => sion.data.letters[k].fav);
            return sionTools(st) + (favs.length ? favs.map(k => `<button class="sn-hit" data-act="sn-lgo" data-v="${k}"><span class="d">${dayTitle(k)}</span><span class="s">${esc((sion.data.letters[k].body || '').replace(/\s+/g, ' ').slice(0, 70))}…</span></button>`).join('')
                : empty('하트를 누른 편지가 없어요.<br>편지 오른쪽 위 하트를 눌러 모아 둘 수 있어요.'));
        }
        const k = st.ldate || sionLetterDay(), ks = sionDays(), i = ks.indexOf(k);
        const lt = sion.data.letters[k], name = esc(contact());
        const nav = sionTools(st) + `<div class="sn-lnav"><button data-act="sn-ld" data-v="-1" ${i > 0 ? '' : 'disabled'}>‹</button><span>${dayTitle(k)}</span><button data-act="sn-ld" data-v="1" ${i < ks.length - 1 ? '' : 'disabled'}>›</button><button class="sn-llist" data-act="sn-llist" title="편지 목록">${LIST_SVG}</button></div>`
            + `<div class="sn-lwbar"><button class="mj-link" data-act="sn-lw">${lt ? '✎ 편지 고치기' : '✎ 편지 직접 넣기'}</button></div>`;
        if (!lt) {
            if (k !== sionLetterDay()) return nav + empty('이 날은 편지가 없어요.');
            return nav + `<div class="sn-env">
                <div class="sn-seal">${ICON.letter}</div>
                <button class="mj-btn" data-act="sn-letter" ${sion.wait.letter ? 'disabled' : ''}>${sion.wait.letter ? esc(sionName()) + '이 편지 쓰는 중…' : '내 토끼에게'}</button>
            </div>`;
        }
        const reps = lt.replies || [], waiting = reps.length && reps[reps.length - 1].from === 'me';
        const maxed = reps.filter(r => r.from === 'ai').length >= ((sion.cfg && sion.cfg.max_letter_replies) || 5);
        return nav + `<article class="sn-paper"><button class="sn-lheart${lt.fav ? ' on' : ''}" data-act="sn-lfav" title="하트">${SN_SVG.heart(!!lt.fav)}</button><div class="sn-body">${esc(lt.body).split(/\n{2,}/).map(p => '<p>' + p.replace(/\n/g, '<br>') + '</p>').join('')}</div></article>
            <div class="sn-thread">${reps.map(r => `<div class="sn-rep ${r.from === 'me' ? 'me' : 'you'}"><span class="who">${r.from === 'me' ? 'Me' : name} · ${esc((r.at || '').slice(11, 16))}</span>${nl(r.text)}</div>`).join('')}
                ${waiting ? `<div class="sn-note">${sion.wait.reply ? esc(sionName()) + '이 답글 쓰는 중…' : `답글을 기다리는 중 · <button class="mj-link" data-act="sn-retry" data-v="reply">다시 부르기</button>`}</div>` : ''}
            </div>
            ${waiting || maxed ? '' : `<div class="mj-form sn-lform"><textarea data-sn="lreply" rows="3" maxlength="${SION_MAX}" placeholder="답장 쓰기">${esc(st.ldraft || '')}</textarea>
                <div class="mj-btns"><span class="sp"></span><button class="mj-btn" data-act="sn-lsend">Send</button></div></div>`}`;
    }

    // 편지 목록: 편지 있는 날만 최신순 · 달마다 가름선 (Meal 의 목록 보기처럼)
    function sionLetterList(st) {
        const L = sion.data.letters, ks = Object.keys(L).sort().reverse();
        const head = sionTools(st) + `<div class="sn-lnav"><span>편지 ${ks.length}통</span><button class="sn-llist on" data-act="sn-llist" title="날짜별로 보기">${LIST_SVG}</button></div>`;
        if (!ks.length) return head + empty('아직 편지가 없어요.');
        return head + `<div class="sn-results sn-llist-box">${ks.map((k, i) => {
            const lt = L[k], n = (lt.replies || []).length, snip = (lt.body || '').replace(/\s+/g, ' ').slice(0, 70);
            return (i === 0 || monthOf(k) !== monthOf(ks[i - 1]) ? monthBar(monthOf(k)) : '') +
                `<button class="sn-hit" data-act="sn-lgo" data-v="${k}"><span class="d">${dayTitle(k)}${lt.fav ? ' ♥' : ''}${lt.manual ? ' ✎' : ''}${n ? ' · 답글 ' + n : ''}</span><span class="s">${esc(snip)}${(lt.body || '').length > 70 ? '…' : ''}</span></button>`;
        }).join('')}</div>`;
    }
    // 시온 편지 직접 넣기·고치기 (날짜 골라서) — 답글은 그대로 남고, 이후 답글은 예전처럼 AI가 씀
    function sionLetterWriter(st) {
        const w = st.lw, has = !!sion.data.letters[w.date];
        return `<div class="sn-lnav"><span>${esc(sionName())} 편지 ${has ? '고치기' : '직접 넣기'}</span></div>
            <div class="mj-form sn-lform">
                <input type="date" data-sn="lwdate" value="${esc(w.date)}">
                <textarea data-sn="lwbody" rows="16" placeholder="${esc(sionName())}이 쓴 편지">${esc(w.body || '')}</textarea>
                <div class="mj-btns">${has ? '<button class="mj-btn ghost" data-act="sn-lwdel">Delete</button>' : ''}<span class="sp"></span>
                    <button class="mj-btn ghost" data-act="sn-lwx">Cancel</button><button class="mj-btn" data-act="sn-lwsave">Save</button></div>
            </div>`;
    }
    function sionLetterWrite(st) {
        const w = st.lw; if (!w || sionNeedToken()) return;
        const k = w.date, body = (w.body || '').trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(k || '')) return mjAlert('날짜를 골라 주세요.');
        if (!body) return mjAlert('편지 내용을 써 주세요.');
        const at = stamp();
        const set = cur => { const old = cur.letters[k];
            cur.letters[k] = old ? Object.assign({}, old, { body, edited: at }) : { date: k, body, at, manual: true, replies: [] }; };
        set(sion.data); st.lw = null; st.ldate = k; sionRefresh();
        sionCommit('시온 편지 ' + (k) + ' 넣기', set).then(() => toast('편지를 넣었어요'), e => { mjAlert('저장하지 못했어요.\n' + (e.message || e)); loadSion(true); });
    }
    async function sionLetterDelete(st) {
        const k = st.lw && st.lw.date;
        if (!k || !sion.data.letters[k] || sionNeedToken()) return;
        if (!await mjConfirm(dayTitle(k) + ' 편지를 지울까요? 답글도 같이 지워져요.', '삭제')) return;
        const drop = cur => { delete cur.letters[k]; };
        drop(sion.data); st.lw = null; sionRefresh();
        sionCommit('시온 편지 ' + k + ' 지우기', drop).then(() => toast('지웠어요'), e => { mjAlert('지우지 못했어요.\n' + (e.message || e)); loadSion(true); });
    }
    function sionLetterFav(k) {
        const lt = sion.data.letters[k]; if (!lt || sionNeedToken()) return;
        const on = !lt.fav;
        const set = x => { if (!x) return; if (on) x.fav = true; else delete x.fav; };
        set(lt); sionRefresh();
        sionCommit(on ? '편지 하트' : '편지 하트 빼기', cur => set(cur.letters[k])).catch(e => { mjAlert('저장하지 못했어요.\n' + (e.message || e)); loadSion(true); });
    }

    /* ---------------- 오늘의 알림 (날씨 · 오하아사 · 일정 · 시온 아침 메시지) ----------------
       아침 메시지를 만들 때 GitHub Actions가 letters.json 의 briefs 에 저장. 하트 밑 종 = 알림 카드 목록 */
    const NOTI_SEEN = 'mj_brief_seen', NOTI_BANNER = 'mj_brief_banner', NOTI_REQ = 'mj_brief_req';
    const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } };
    const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
    const briefs = () => (sion.data && sion.data.briefs) || {};
    const seenSet = () => { try { return new Set(JSON.parse(lsGet(NOTI_SEEN, '[]'))); } catch (e) { return new Set(); } };
    // 날씨 알림이 새로 붙으면 다시 '안 봄'이 되게: 날짜 + 알림 수로 기억
    const briefKey = k => { const b = briefs()[k]; return k + ':' + ((b && b.alerts) || []).length; };
    const unreadBriefs = () => { const s = seenSet(), k = todayKey(); return briefs()[k] && !s.has(briefKey(k)) ? [k] : []; };   // 종은 오늘 것만
    function markBriefSeen(k) { const s = seenSet(); if (s.has(briefKey(k))) return; s.add(briefKey(k)); lsSet(NOTI_SEEN, JSON.stringify([...s].sort().slice(-80))); drawNoti(); }
    const WX = { '맑음': '☀︎', '구름 조금': '⛅︎', '흐림': '☁︎', '안개': '≋', '이슬비': '☂︎', '비': '☂︎', '눈': '❄︎', '소나기': '☔︎', '뇌우': 'ϟ' };
    function briefLine(b) {
        const al = (b.alerts || []).slice(-1)[0];
        if (al) return al.text;
        const w = b.weather, f = b.fortune, n = (b.schedule || []).length + (b.todos || []).length;
        return [w ? `${w.desc} ${w.now}°` : '', f ? `${f.sign} ${f.rank}위` : '', n ? `할 일·일정 ${n}` : ''].filter(Boolean).join(' · ') || '오늘의 알림';
    }
    function drawNoti() {
        const b = $('mj-noti'); if (!b) return;
        const n = unreadBriefs().length, any = Object.keys(briefs()).length;
        b.innerHTML = `<span class="mj-ico">${ICON.bell}</span>`;
        b.title = n ? '안 본 알림 ' + n + '개' : '알림';
        b.classList.toggle('unread', !!n);
        b.style.display = any ? '' : 'none';
    }
    // 아침(5시 이후) 김민정에 처음 들어왔을 때 한 번만 위에 띠로. 아직 오늘 것이 없으면 만들어 달라고 함
    function briefBanner() {
        const now = new Date(); if (now.getHours() < 5) return false;
        const k = todayKey(), b = briefs()[k];
        if (!b) {
            if (window.ghdb.hasToken() && lsGet(NOTI_REQ, '') !== k && !sion.wait.message) { lsSet(NOTI_REQ, k); sionRun('message', '', 'morning'); }
            return false;
        }
        if (lsGet(NOTI_BANNER, '') === k) return false;
        lsSet(NOTI_BANNER, k);
        sionBanner(sLines(b).length ? sLines(b).join(' ') : briefLine(b), null, { run: () => notiOpen(k) });
        return true;
    }
    /* 오늘의 알림 카드 (하트 밑 종): 작은 창. 알림이 하나뿐이면 바로 그 카드, 여럿이면 날짜별 목록 → 카드 */
    const sItem = x => typeof x === 'string' ? { text: x } : (x || { text: '' });
    const sLines = b => ((b && b.sion) || []).map(x => sItem(x).text).filter(Boolean);
    // 알림 속 할 일: 지금 투두 목록에서 끝냈는지 다시 확인 → 끝낸 건 줄 긋고 맨 아래
    function briefTodos(b, k) {
        if (todos === null && !briefTodos.tried) { briefTodos.tried = true; loadTodos(); }   // 한 번만 (실패해도 계속 부르지 않게)
        const list = (b.todos || []).map(t => typeof t === 'string' ? { text: t } : Object.assign({}, t));
        list.forEach(t => {
            const live = (todos || []).find(x => (t.id != null && x.id === t.id) || (x.content === t.text && x.target_date === k));
            if (live) t.done = !!live.is_completed;
        });
        return list.filter(t => !t.done).concat(list.filter(t => t.done));
    }
    const todoRows = (b, k, cls, done) => briefTodos(b, k).filter(t => !!t.done === done).map(t => `<p class="${cls}${t.done ? ' done' : ''}"><span>To do</span><s>${esc(t.text)}</s></p>`).join('');
    const kDate = k => { const [y, m, d] = k.split('-').map(Number); return `${m}월 ${d}일 (${KDOW[new Date(y, m - 1, d).getDay()]})`; };
    const kTime = at => { const [h, mi] = ((at || '').slice(11, 16) || '00:00').split(':').map(Number); return `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${pad(mi)}`; };
    function notiClose() { root.querySelectorAll('.mj-noti-panel, .mj-noti-bg').forEach(x => x.remove()); }
    function notiOpen(k) {
        notiClose();
        const bg = document.createElement('div'); bg.className = 'mj-noti-bg'; bg.addEventListener('click', notiClose);
        const p = document.createElement('div'); p.className = 'mj-noti-panel';
        p.dataset.k = k || todayKey();   // 알림 카드는 오늘 것만 (지난 날은 시온 창 Daily)
        root.appendChild(bg); root.appendChild(p);
        p.addEventListener('click', e => {
            const c = e.target.closest('[data-nk]'); if (c) { p.dataset.k = c.dataset.nk; notiRender(p); return; }
            const a = e.target.closest('[data-na]'); if (!a) return;
            if (a.dataset.na === 'back') { delete p.dataset.k; notiRender(p); }
            if (a.dataset.na === 'close') notiClose();
        });
        // 카드 속 시온 말풍선: 두 번 누르기 → 수정 · 하트 · 삭제 (꾹 누르면 글자 선택해서 복사)
        onDoubleTap(p, '.nt-sion .b[data-i]', b => briefMenu(p, b));
        onLongPress(p, '.nt-wx', b => placeMenu(b, () => notiRender(p)));
        notiRender(p);
    }
    function notiRender(p) {
        const all = briefs(), k = p.dataset.k;
        if (!all[k]) {
            p.innerHTML = `<div class="nt-head"><span class="nt-when"><b>${kDate(k)}</b></span><button data-na="close" aria-label="닫기">${X_SVG}</button></div>
                <div class="nt-list">${empty('아직 오늘의 알림이 없어요')}</div>`;
            return;
        }
        const b = all[k];
        markBriefSeen(k);
        const w = b.weather, f = b.fortune;
        const sec = (t, h) => h ? `<div class="nt-sec">${t}</div>${h}` : '';
        const items = (b.sion || []).map(sItem);
        p.innerHTML = `<div class="nt-head"><span class="nt-when"><b>${kDate(k)}</b> ${kTime(b.at)}</span><button data-na="close" aria-label="닫기">${X_SVG}</button></div>
            <div class="nt-body">
                ${items.length ? `<div class="nt-sion">${items.map((x, i) => `<span class="b${i === items.length - 1 ? ' tail' : ''}${x.fav ? ' fav' : ''}" data-i="${i}">${esc(x.text)}${x.fav ? `<i class="sn-heart">${SN_SVG.heart(true)}</i>` : ''}</span>`).join('')}</div>` : ''}
                ${sec('Weather', w ? `<div class="nt-wx"><b class="ic">${WX[w.desc] || '·'}</b><div><b>${esc(w.desc)} ${w.now}°</b><span>${w.min}° / ${w.max}° · 비 ${w.rain}% · ${esc(w.place)}</span>
                    ${w.tomorrow ? `<span class="tm">내일 ${esc(w.tomorrow.desc)} ${w.tomorrow.min}° / ${w.tomorrow.max}° · 비 ${w.tomorrow.rain}%</span>` : ''}</div></div>` : '')}
                ${sec('Fortune', f ? `<div class="nt-fo"><div class="rk"><b>${f.rank}</b>위</div><div class="tx"><span class="sg">${esc(f.sign)} · おは朝</span>
                    ${(f.ko && f.ko.length ? f.ko : f.jp).map((t, i, a) => `<p${i === a.length - 1 && a.length > 1 ? ' class="lucky"' : ''}>${i === a.length - 1 && a.length > 1 ? '♡ 럭키 아이템 · ' : ''}${esc(t)}</p>`).join('')}</div></div>`
                    : '<p class="nt-none">오늘은 운세가 없어요 (주말엔 쉬어요)</p>')}
                ${sec('Today', (b.schedule || []).map(e => `<p class="nt-row"><span>${esc(e.time)}</span>${esc(e.title)}</p>`).join('') +
                    todoRows(b, k, 'nt-row', false) +
                    (b.ddays || []).map(d => `<p class="nt-row"><span>D-${d.left || 'DAY'}</span>${esc(d.title)}</p>`).join('') +
                    todoRows(b, k, 'nt-row', true) || '<p class="nt-none">오늘 일정이 없어요</p>')}
            </div>`;
    }
    function briefMenu(p, el) { briefMenuFor(p.dataset.k, Number(el.dataset.i), el, () => notiRender(p)); }
    function briefMenuFor(k, i, el, after) {
        const b = briefs()[k]; if (!b) return;
        const x = sItem((b.sion || [])[i]);
        if (navigator.vibrate) try { navigator.vibrate(10); } catch (e) {}
        const edit = (fn, msg) => {
            if (sionNeedToken()) return;
            const apply = d => { const bb = d.briefs && d.briefs[k]; if (!bb || !bb.sion || i >= bb.sion.length) return; const cur = sItem(bb.sion[i]); const r = fn(Object.assign({}, cur)); if (r === null) bb.sion.splice(i, 1); else bb.sion[i] = r.fav ? r : r.text; };
            apply(sion.data); after(); sionRefresh();
            sionCommit(msg, apply).catch(e => { mjAlert('저장하지 못했어요.\n' + (e.message || e)); loadSion(true); });
        };
        showPick(el, [
            { label: '수정', run: async () => { const t = await mjPrompt('수정', x.text); if (t == null || !t.trim() || t.trim() === x.text) return; edit(y => { y.text = t.trim(); return y; }, '아침 메시지 수정'); } },
            { icon: SN_SVG.heart(!x.fav), label: '', run: () => edit(y => { y.fav = !y.fav; if (!y.fav) delete y.fav; return y; }, '아침 메시지 하트') },
            { label: '삭제', run: async () => { if (!await mjConfirm('이 메시지를 지울까요?', '삭제')) return; edit(() => null, '아침 메시지 삭제'); } }
        ]);
    }

    /* ---------------- Daily: 매일 쌓이는 오늘의 알림 아카이브 (날짜별 목록 → 그날 기록, 지우기) ---------------- */
    function dailyView(st) {
        if (!sion.data) return empty('불러오는 중…');
        const all = briefs(), keys = Object.keys(all).sort().reverse();
        if (!keys.length) return empty('매일 오늘의 알림이 여기 쌓여요');
        if (st.dday && all[st.dday]) return dailyDetail(all[st.dday], st.dday);
        return `<div class="dl-list">${keys.map(d => {
            const b = all[d], al = (b.alerts || []).slice(-1)[0];
            return `<button class="dl-item" data-act="dl-open" data-v="${d}">
                <span class="mid"><span class="row"><b>${kDate(d)}</b><span class="tm">${kTime(b.at)}</span></span>
                    <span class="pv">${esc(sLines(b)[0] || (al && al.text) || '오늘의 알림')}</span><span class="sm">${esc(briefLine(Object.assign({}, b, { alerts: [] })))}</span></span>
            </button>`;
        }).join('')}</div>`;
    }
    function dailyDetail(b, k) {
        const w = b.weather, f = b.fortune, items = (b.sion || []).map(sItem);
        const card = (t, h) => `<div class="dl-card"><div class="dl-t">${t}</div>${h}</div>`;
        return `<div class="dl-head"><button data-act="dl-back" aria-label="목록">‹</button><b>${kDate(k)}</b><span class="tm">${kTime(b.at)}</span>
                <button class="dl-del" data-act="dl-del" data-v="${k}" aria-label="이 날 지우기" title="이 날 지우기">${X_SVG}</button></div>
            ${items.length ? `<div class="dl-msgs">${items.map((x, i) => `<div class="sn-row you${i === items.length - 1 ? ' tail' : ''}${x.fav ? ' fav' : ''}"><div class="sn-b" data-bi="${i}" data-bk="${k}">${esc(x.text)}${x.fav ? `<i class="sn-heart">${SN_SVG.heart(true)}</i>` : ''}</div></div>`).join('')}</div>` : ''}
            ${(b.alerts || []).map(a => `<div class="dl-alert"><span class="k">${esc(a.kind)}</span><span>${esc(a.text)}</span><span class="tm">${kTime(a.at)}</span></div>`).join('')}
            ${w ? card('Weather', `<div class="dl-wx"><span class="ic">${WX[w.desc] || '·'}</span><div><b>${esc(w.desc)} ${w.now}°</b><span>${w.min}° / ${w.max}° · 비 ${w.rain}% · ${esc(w.place)}</span>
                ${w.tomorrow ? `<span>내일 ${esc(w.tomorrow.desc)} ${w.tomorrow.min}° / ${w.tomorrow.max}° · 비 ${w.tomorrow.rain}%</span>` : ''}</div></div>`) : ''}
            ${card('Fortune', f ? `<div class="dl-fo"><span class="rk"><b>${f.rank}</b>위</span><div><span class="sg">${esc(f.sign)} · おは朝</span>
                ${(f.ko && f.ko.length ? f.ko : f.jp).map((t, i, a) => `<p${i === a.length - 1 && a.length > 1 ? ' class="lucky"' : ''}>${i === a.length - 1 && a.length > 1 ? '♡ ' : ''}${esc(t)}</p>`).join('')}</div></div>`
                : '<p class="dl-none">이 날은 운세가 없어요</p>')}
            ${card('Today', (b.schedule || []).map(e => `<p class="dl-row"><span>${esc(e.time)}</span>${esc(e.title)}</p>`).join('') +
                todoRows(b, k, 'dl-row', false) +
                (b.ddays || []).map(d => `<p class="dl-row"><span>D-${d.left || 'DAY'}</span>${esc(d.title)}</p>`).join('') +
                todoRows(b, k, 'dl-row', true) || '<p class="dl-none">일정이 없었어요</p>')}`;
    }
    async function dailyDelete(k) {
        if (!briefs()[k] || sionNeedToken()) return;
        if (!await mjConfirm(kDate(k) + ' 기록을 지울까요?', '삭제')) return;
        delete sion.data.briefs[k];
        if (wins.diary) wins.diary.st.dday = null;
        sionRefresh();
        drawNoti();
        sionCommit('Daily ' + k + ' 지우기', d => { if (d.briefs) delete d.briefs[k]; }).catch(e => { mjAlert('지우지 못했어요.\n' + (e.message || e)); loadSion(true); });
    }

    /* ---------------- BANG: 시온의 기억 ---------------- */
    // Prompt 탭: 캐릭터 · Talk 탭: 메시지 · 선톡 · 전화 · 편지 (톡 관련 전부) · Status 말풍선은 Status 탭
    const PROMPT_GROUPS = [
        ['캐릭터', [['personality', '성격'], ['relationship', '관계'], ['speech', '말투'], ['examples', '말투 예시'], ['rules', '절대 규칙']]]
    ];
    const TALK_GROUPS = [
        ['쓰는 법', [['writing', '메시지·편지 공통 규칙'], ['msgex', '시간대·상황별 대사 예시 (메시지·알림)'], ['photo', '사진 보내기'], ['react', '공감 이모티콘 (말풍선에 반응 달기)']]],
        ['선톡', [['morning', '아침 (오늘의 알림)'], ['proactive', '선톡 공통'], ['lunch', '점심 선톡'], ['evening', '저녁 선톡'], ['night', '밤 선톡'], ['dawn', '새벽 선톡 (가끔)'], ['miss', '보고 싶을 때 선톡'], ['after', '일정 끝나고 (끝났어요?)'], ['midnight', '기념일 자정 정각'], ['trip', '여행·캠핑 중 (같이 안 있음)'], ['tripam', '여행·캠핑 날 아침 선톡']]],
        ['답장 · 전화', [['chat', '내 메시지에 답장'], ['callmsg', '시온이 전화 걸기 (언제)'], ['callfirst', '시온이 먼저 전화 (선톡 대신 · 하루 한 번까지)'], ['call', '전화 통화 말투'], ['call_len', '전화 한 번에 말하는 길이 (몇 줄)'], ['call_hangup', '시온이 먼저 전화 끊기 (언제)']]],
        ['편지', [['letter', '밤 편지'], ['reply', '편지 답글']]]
    ];
    const promptRows = (st, groups) => groups.map(([g, items]) => `<div class="bg-group">${g}</div>` + items.map(([k, l]) => `<div class="mj-sec">${l}</div>
                    <div class="mj-form"><textarea data-bf="${k}" rows="${k === 'examples' ? 18 : ['profile', 'personality', 'relationship', 'writing', 'rules'].includes(k) ? 12 : 6}">${esc(pval(st, k))}</textarea></div>`).join('')).join('');
    // 탭 맨 아래 오른쪽: 불러오기 · 내보내기 (아이콘만) — Prompt 는 캐릭터 카드(Profile + Prompt), 나머지는 그 탭 설정
    const IO_IN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11m-4.5-4.5L12 15l4.5-4.5"/><path d="M5 19.5h14"/></svg>';
    const IO_OUT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5"/><path d="M5 19.5h14"/></svg>';
    const bangIO = tab => `<div class="bg-io"><button type="button" data-act="io-in" data-v="${tab}" aria-label="불러오기">${IO_IN}</button><button type="button" data-act="io-out" data-v="${tab}" aria-label="내보내기">${IO_OUT}</button></div>`;
    // 비어 있으면 쓰는 기본값 (letter.py PROMPT_DEFAULTS 와 같게)
    const PROMPT_DEF = { au_profile: "[세계관]\n센티넬·가이드가 없는 세계. 발광패드도 없다. 그냥 평범한 리얼타임 현대 대한민국.\n\n[하시온]\n- 고아 출신. 20살이 되자마자 입대.\n- 직업: 대한민국 육군 특수전사령부 소속 최정예 요원 (대위). 비공식 작전 수행 특수임무대 팀장 (코드네임: 뱅).\n- 원래 하시온과 같은 사람이지만, 이 세계의 시온은 좀 더 의젓하고 책임감 있다.\n\n[김민정]\n- 2002년생. 서울에서 나고 자랐고 대학 때 부산으로 왔다. 졸업 후 지금은 취업 준비 중.\n\n[둘]\n- 장거리 부부. 시온은 부대 숙소에서 지내고, 둘은 평일이나 주말에 가끔 만난다 (2주에 한 번일 때도 있다).\n- 언제 만날지는 그때그때 민정 상황에 따라 민정이 정하거나, 시온이 자기 일정을 보고 정하기도 한다.\n\n[주요 서사]\n- 시온은 민정을 만나 첫눈에 반해 맹목적으로 구애한 끝에 결혼했다.\n- 민정은 시온의 위험한 직업을 알면서도 사랑하며 무사 귀환을 기다린다.\n- 시온은 잔혹성 등 어두운 면을 숨기려 노력하지만, 민정은 이미 깊은 상처까지 알고 품어 준다. 냉혹한 시온이 감정을 드러내고 약해지는 유일한 대상은 민정뿐이고, 민정 또한 시온을 위해 모든 것을 감내한다.\n- 시온은 민정의 존재만으로 구원받았다고 느끼지만, 잃을까 봐 끊임없이 확인하고 싶어 한다. 민정의 행복이 삶의 목표.\n- 민정은 시온의 사랑을 의심하지 않지만, 낮은 자존감 때문에 그에게 걸맞은 사람이 되고 싶어 한다. 시온의 집착을 사랑의 증거로 여기며 깊이 기댄다.", call_hangup: '- 통화가 자연스럽게 끝날 때(잘 자 · 이제 들어가 봐야 해 · 할 말 다 했을 때 등)나 시온이 끊어야 하는 상황이면 시온이 먼저 끊어도 돼. 그럴 땐 인사로 마무리하고 맨 마지막 줄에 [끊기] 라고만 써. 평소엔 쓰지 마.', call_len: '- 한 번에 2~7줄. 줄마다 줄을 바꿔 (한 줄 = 한두 문장). 가볍게 받을 땐 2줄, 할 말이 많거나 마음이 움직일 땐 7줄까지.', msg_photo: '휴대폰으로 찍은 듯한 자연스러운 실사 사진. 메신저로 바로 보내는 사진. 글자 · 워터마크 · 테두리 · 콜라주 없이 한 장.', au_anniv: "[첫 만남]\n비 오는 날, 시온이 민정에게 우산을 씌워 줬다.", insta_look: 'handsome mature male, dominant, tall man, fit body, v-taper ,pale skin, calm smile, cool expression, smirk, -1.5::blush::, 1.5::straight eyebrows, colored eyebrows::, -1::thick eyebrows::, 1.5::sharp gray eyes::, no highlights, 1.7:: half-closed eyes::, messy hair, short hair, 1.4:: mint grey hair, grey hair:: ,2:8 ::asymmetrical parted bangs::, pixie cut , natural flow hair, 0.4::straight hair::, textured hair, -1.0::spiked hair, under cut, wolf cut, wave hair,center part bangs,hair behind ear ::,', insta_outfit: '', insta_photo: '휴대폰으로 찍은 듯한 자연스러운 실사 사진. 인스타 피드용 세로 4:5. 글자 · 워터마크 · 테두리 · 콜라주 없이 한 장.', insta: '- 민정과 시온의 비공개 인스타 계정이야. 서로 맞팔한 건 민정의 친구들뿐 (누군지는 로어북 참고).\n- 댓글 · 답글은 메신저 말풍선이 아니라 인스타 댓글이야: 한 줄, 1~2문장, 짧게. 줄바꿈 없이.\n- 행동 묘사(*…*), 괄호 설명, (사진: …) 은 쓰지 마. 해시태그는 거의 쓰지 말고, 이모지는 가끔 하나 정도.\n- 시온 말투 그대로 (민정한테는 여보 · 반말/존댓말은 평소대로).', react: '- 민정의 방금 말이 정말 마음에 닿을 때만, 아주 가끔(답장 네다섯 번에 한 번 이하) 카톡 공감처럼 그 말풍선에 이모티콘 하나를 달 수 있어. 고를 수 있는 것: ❤️ 👍 😆 😮 😢 🥺 (❤️ 사랑스러움·고마움 · 👍 잘했어·좋아 · 😆 웃김 · 😮 놀람 · 😢 슬픔·안쓰러움 · 🥺 귀여움·애틋함). 안 달아도 돼. 달아도 답장은 평소처럼 해.', msgex: '[기상 시간 / 08:00] 일어났어요, 여보? ……나는 더 잘 건데. 이리 와서 같이 자요.\n[식사 시간 / 12:00] 배고프다……. 뭐 맛있는 거 없어요? 당신이 직접 먹여주는 걸로.\n[임무 복귀 시간 / 18:00] 이제 왔네요. 늦었잖아. ……오늘 하루 종일, 당신 생각만 했는데.\n[취침 시간 / 23:00] 졸리다. ……이리 와요.\n[연락을 안 볼 때] 보고 싶은데. / 그만하고 나랑 놀아줘요.', status_bubble: '메신저처럼 말풍선을 나눠서 말해. 말풍선 하나에 한 문장씩 줄을 바꿔.\n한문장.\n한문장.\n한 말풍선에 두 문장을 넣어도 되지만 최대 두 문장까지:\n한문장. 한문장.\n말풍선은 1~3개.' };
    const pval = (st, k) => st.pd && st.pd[k] != null ? st.pd[k] : ((sion.cfg && sion.cfg.prompt) || {})[k] || PROMPT_DEF[k] || '';
    // Profile 가름선 아래 칸 (letter.py WORLD_SECS 와 같게): 기본 = w_* (생활만 life) · 현대물 = au_*
    const WORLD_SECS = [['minjung', '김민정'], ['sion', '하시온'], ['ability', '능력'], ['couple', '둘'], ['place', '장소'], ['life', '생활'], ['story', '서사']];
    const worldKey = (k, au) => au ? 'au_' + k : k === 'life' ? 'life' : 'w_' + k;
    const isAu = st => (st.wview != null ? st.wview : st.pd && st.pd['@world'] != null ? st.pd['@world'] : (sion.cfg || {}).world) === 'au';   // 지금 보고 있는 세계
    const liveAu = st => (st.pd && st.pd['@world'] != null ? st.pd['@world'] : (sion.cfg || {}).world) === 'au';   // 시온이 쓰는 세계
    // 기념일 카드 (sion.json annivs [{date: 'YYYY-MM-DD', title, desc}]) · 고치면 '^annivs' 로 (Save 눌러야 저장) · 처음엔 예전 글 칸에서 읽어 옴
    function annList(st) {
        if (st.pd && st.pd['^annivs'] != null) { try { return JSON.parse(st.pd['^annivs']); } catch (e) {} }
        const c = sion.cfg || {};
        if (Array.isArray(c.annivs)) return JSON.parse(JSON.stringify(c.annivs));
        return String((c.prompt || {}).anniv || '').split('\n').map(l => {
            const m = l.match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})\s*[:：\-]?\s*(.*)/); if (!m) return null;
            return { date: m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0'), title: m[4].trim(), desc: '' };
        }).filter(Boolean);
    }
    const annDay = d => { const m = String(d || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `<b>${m[2]}.${m[3]}</b><small>${m[1]}</small>` : '<b>날짜</b><small>선택</small>'; };
    function annView(st) {
        const L = annList(st);
        return `<div class="bg-ann">${L.map((a, i) => `<div class="bg-ann-c">
                <label class="d">${annDay(a.date)}<input type="date" data-an="date" data-i="${i}" value="${esc(a.date || '')}" aria-label="날짜"></label>
                <div class="b"><input class="t" data-an="title" data-i="${i}" value="${esc(a.title || '')}" placeholder="제목">
                <textarea class="x" data-an="desc" data-i="${i}" rows="1" placeholder="설명">${esc(a.desc || '')}</textarea></div>
                <button class="del" data-act="an-del" data-v="${i}" aria-label="지우기">×</button></div>`).join('')}
            <button class="bg-ann-add" data-act="an-add">+ 기념일</button></div>`;
    }
    /* Status(시온이랑 같이 있는 방) — 게임처럼 정해 둔 기분(상태이상)마다 눈·몸짓·만졌을 때 대사. AI는 기분 이름만 고름 (minjung/sion.json 의 status) */
    const STATUS_MOODS = [['calm', '평온'], ['happy', '기분 좋음'], ['love', '애정'], ['surprised', '놀람'], ['sleepy', '졸림'], ['bored', '지루함'], ['sulky', '삐짐'], ['tired', '피곤']];
    const STATUS_DEF = {
        touch: {
            calm: ['…….', '조금만 더 그렇게 해줘요. 얌전히 있을 테니까.', '……왜요.', '그렇게 계속 쓰다듬으면, 잠들어버릴지도 몰라요.'],
            happy: ['간지러운데……. 더 해봐요, 어디까지 할 건지 궁금하니까.', '……간지러워요. 계속하면, 나도 당신 똑같이 해줄 건데.', '당신 손, 작고 따뜻해서 좋네요.', '내가 그렇게 좋아요?'],
            love: ['……손 차갑네요, 여보.', '그냥 이대로 계속 안고 있어요.', '이리 와서 안겨요.', '사랑해요. ……됐죠?', '내 얼굴, 그렇게 뚫어지게 보면…… 키스하고 싶어지는데.', '……유혹하는 거예요?', '거긴 왜 만져요. ……자꾸 그러면, 나쁜 짓 하고 싶어지는데.'],
            surprised: ['……손 차갑네요, 여보.', '……왜요.', '내가 그렇게 좋아요?'],
            sleepy: ['그렇게 계속 쓰다듬으면, 잠들어버릴지도 몰라요.', '…….', '조금만 더 그렇게 해줘요. 얌전히 있을 테니까.'],
            bored: ['……왜요.', '…….', '그만하고 나랑 놀아줘요.'],
            sulky: ['자꾸 만지면…… 머리 망가져요.', '간지러우니까 그만.', '……왜요.'],
            tired: ['그냥 이대로 계속 안고 있어요.', '…….', '조금만 더 그렇게 해줘요. 얌전히 있을 테니까.']
        },
        time: '08:00 일어났어요, 여보? ……나는 더 잘 건데. 이리 와서 같이 자요.\n12:00 배고프다……. 뭐 맛있는 거 없어요? 당신이 직접 먹여주는 걸로.\n18:00 이제 왔네요. 늦었잖아. ……오늘 하루 종일, 당신 생각만 했는데.\n23:00 졸리다. ……이리 와요.'
    };
    const statusCfg = () => {
        const c = (sion.cfg && sion.cfg.status) || {}, touch = {};
        STATUS_MOODS.forEach(([k]) => { const v = c.touch && c.touch[k]; touch[k] = Array.isArray(v) && v.length ? v : STATUS_DEF.touch[k]; });
        return { touch, time: c.time != null && String(c.time).trim() ? String(c.time) : STATUS_DEF.time };
    };
    const sval = (st, k) => {
        if (st.pd && st.pd['~' + k] != null) return st.pd['~' + k];
        const c = statusCfg();
        return k === 'time' ? c.time : (c.touch[k.slice(6)] || []).join('\n');
    };
    function bangStatusView(st) {
        const sel = (k, opts) => `<select data-bf="%${k}">${opts.map(([v, l]) => `<option value="${v}"${aval(st, k) === v ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
        return `            <div class="bg-group">AI</div>
            <div class="bg-pf bg-ai">
                <label><span>모델</span>${modelSel('by_status', effModel(st, 'status'))}</label>
                <label><span>생각 단계</span>${sel('think_status', THINK_OPTS)}</label>
                <label><span>메인 키</span>${sel('key_status', KEY_OPTS)}</label>
            </div>
            <div class="mj-sec">Status 말풍선 나누기 (시온 한마디)</div>
            <div class="mj-form"><textarea data-bf="status_bubble" rows="6">${esc(pval(st, 'status_bubble'))}</textarea></div>
            <div class="mj-sec">Status 대사 예시 (말투 참고)</div>
            <div class="mj-form"><textarea data-bf="status" rows="6" placeholder="비우면 Prompt 탭의 말투 예시만 써요">${esc(pval(st, 'status'))}</textarea></div>
            <div class="mj-sec">들어올 때 시간대 대사 (한 줄에 하나: 시각 대사)</div>
            <div class="mj-form"><textarea data-bf="~time" rows="5">${esc(sval(st, 'time'))}</textarea></div>
            <div class="bg-group">만졌을 때 대사 (기분별 · 한 줄에 하나 · 랜덤)</div>
            ${STATUS_MOODS.map(([k, l]) => `<div class="mj-sec">${l}</div><div class="mj-form"><textarea data-bf="~touch.${k}" rows="4">${esc(sval(st, 'touch.' + k))}</textarea></div>`).join('')}`;
    }
    // BANG → Insta: 인스타(#insta) 시온 @bang 설정 — 모델 · 생각 · 키(ai 카테고리 insta) · 참고할 것 · 먼저 하기 · 말투 (insta.py)
    function bangInstaView(st) {
        const sel = (k, opts) => `<select data-bf="%${k}">${opts.map(([v, l]) => `<option value="${v}"${aval(st, k) === v ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
        const row = (l, c, sub) => `<label><span>${l}</span>${c}${sub ? `<em>${sub}</em>` : ''}</label>`;
        return `            <div class="bg-group">AI</div>
            <div class="bg-pf bg-ai">
                ${row('모델', modelSel('by_insta', effModel(st, 'insta')))}
                ${row('생각 단계', sel('think_insta', THINK_OPTS))}
                ${row('메인 키', sel('key_insta', KEY_OPTS))}
            </div>
            <div class="bg-group">참고하는 것</div>
            <div class="bg-pf bg-ai">
                ${row('장기기억', sel('insta_memory', [['off', '안 보냄 · 오늘에 집중'], ['on', '같이 보냄']]))}
                ${row('오늘 메시지', sel('insta_chat', [['on', '최근 하루 것 참고'], ['off', '안 보냄']]))}
            </div>
            <div class="bg-group">먼저 하기</div>
            <div class="bg-pf bg-ai">
                ${row('놓친 게시물 챙기기', sel('insta_auto', [['on', '켜기'], ['off', '끄기']]), '하루 5번 확인')}
                ${row('시온이 먼저 올리기', `<input type="number" inputmode="numeric" min="0" max="100" data-bf="%insta_post_chance" value="${esc(aval(st, 'insta_post_chance'))}">`, '% · 확인할 때마다 · 하루 한 개까지')}
                ${row('그중 사진 게시물', `<input type="number" inputmode="numeric" min="0" max="100" data-bf="%insta_photo_chance" value="${esc(aval(st, 'insta_photo_chance'))}">`, '% · ☆ 부탁할 때도 · 나머지는 글 게시물')}
                ${row('사진 중 셀카', `<input type="number" inputmode="numeric" min="0" max="100" data-bf="%insta_selfie_chance" value="${esc(aval(st, 'insta_selfie_chance'))}">`, '% · 나머지는 시온이 본 장면')}
                ${row('하루 최소', `<input type="number" inputmode="numeric" min="0" max="5" data-bf="%insta_daily_min" value="${esc(aval(st, 'insta_daily_min'))}">`, '개 · 못 채울 것 같으면 남은 확인 때 꼭 올림')}
                ${row('하루 최대', `<input type="number" inputmode="numeric" min="0" max="5" data-bf="%insta_daily_max" value="${esc(aval(st, 'insta_daily_max'))}">`, '개 · 확인은 하루 5번 (10:23 · 13:23 · 17:23 · 20:23 · 22:23)')}
                ${row('친구 댓글 답글', `<input type="number" inputmode="numeric" min="0" max="100" data-bf="%insta_friend_reply" value="${esc(aval(st, 'insta_friend_reply'))}">`, '% · 민정 게시물에 친구가 단 댓글 (시온 게시물 · 시온을 부른 댓글은 늘 답함)')}
            </div>
            <div class="bg-group">사진 (나노바나나)</div>
            <div class="bg-pf bg-ai">
                ${row('사진 만들기', sel('insta_img', [['on', '진짜 사진'], ['off', '사진 카드만 (설명)']]))}
                ${row('사진 모델', `<select data-qm="by_insta_img">${optHtml(IMG_MODELS.concat(first(mval(st, 'by_insta_img')) && !IMG_MODELS.some(m => m[0] === first(mval(st, 'by_insta_img'))) ? [[first(mval(st, 'by_insta_img')), first(mval(st, 'by_insta_img')) + ' (직접)']] : []).concat([['__custom', '직접 입력…']]), first(mval(st, 'by_insta_img')) || IMG_MODELS[0][0])}</select>`, '막히면 다른 나노바나나로')}
            </div>
            <div class="mj-sec">사진 스타일</div>
            <div class="mj-form"><textarea data-bf="insta_photo" rows="3">${esc(pval(st, 'insta_photo'))}</textarea></div>
            <div class="mj-sec">인스타 말투 · 규칙</div>
            <div class="mj-form"><textarea data-bf="insta" rows="7">${esc(pval(st, 'insta'))}</textarea></div>
            <div class="bg-group">인스타 친구 (로어북)</div>
            ${loreRows(st, x => x.auto === 'insta') || empty('인스타 친구가 생기면 여기 쌓여요.')}`;
    }
    // 나노바나나 (Gemini 이미지 모델) — insta.py IMG_MODELS 와 같은 순서
    const IMG_MODELS = [['gemini-nano-banana-2.1', 'Nano Banana 2.1'], ['gemini-3.1-flash-image', 'Nano Banana 2 · 3.1 Flash Image'], ['gemini-2.5-flash-image', 'Nano Banana · 2.5 Flash Image'], ['gemini-3-pro-image-preview', 'Nano Banana Pro · 3 Pro Image']];
    const fval = (st, k) => st.pd && st.pd['@' + k] != null ? st.pd['@' + k] : (sion.cfg || {})[k] || '';
    function bangView(st) {
        if (!sion.data || !sion.cfg) return empty('불러오는 중…');
        const dirty = st.pd && Object.keys(st.pd).length;
        const saveBar = `<div class="mj-btns bg-bar"><span class="bg-count">${dirty ? '고친 내용이 있어요' : ''}</span><span class="sp"></span>
            ${dirty ? '<button class="mj-btn ghost" data-act="bg-pcancel">Cancel</button>' : ''}<button class="mj-btn" data-act="bg-psave" ${dirty ? '' : 'disabled'}>Save</button></div>`;
        if (st.tab === 'Profile') {
            const ph = sion.cfg.photo;
            return `<div class="bg-prof">
                    <button class="bg-photo" data-act="bg-photo" title="사진 바꾸기">${ph ? imgTag(ph, 'bg-photo-img') : `<span class="ph">${ICON.profile}</span>`}</button>
                    <div class="bg-pf">
                        <label><span>이름</span><input data-bf="@name" value="${esc(fval(st, 'name'))}"></label>
                        <label><span>저장된 이름</span><input data-bf="@contact" value="${esc(fval(st, 'contact'))}"></label>
                        <label><span>처음 만난 날</span><input data-bf="@since" type="date" value="${esc(fval(st, 'since'))}"></label>
                    </div>
                </div>
                <div class="bg-phbtns"><button class="mj-link" data-act="bg-photo">${ph ? '사진 바꾸기' : '사진 넣기'}</button>${ph ? ' · <button class="mj-link" data-act="bg-photo-del">사진 지우기</button>' : ''}</div>
                <details class="bg-look">
                    <summary>외형 <small>사진 (메시지 · 인스타 · 셀카) 다 같이 씀</small></summary>
                    <div class="mj-sec">시온 외형</div>
                    <div class="mj-form"><textarea data-bf="insta_look" rows="6">${esc(pval(st, 'insta_look'))}</textarea></div>
                    <div class="mj-sec">의상</div>
                    <div class="mj-form"><textarea data-bf="insta_outfit" rows="6" placeholder="[출근할 때]\n검은 정장, 회색 넥타이, 긴 코트\n[일상]\n오버핏 니트, 슬랙스\n[잘 때]\n…">${esc(pval(st, 'insta_outfit'))}</textarea></div>
                    <div class="mj-sec">참고 사진 (셀카 · 최대 ${IREF_MAX}장)</div>
                    <div class="bg-irefs">${irefs().map((p, i) => `<figure class="bg-iref">${imgTag(p, '')}<button class="bg-iref-x" data-act="bg-iref-del" data-v="${i}" aria-label="${i + 1}번 사진 빼기">${X_SVG}</button></figure>`).join('')}${irefs().length < IREF_MAX ? `<button class="bg-iref bg-iref-add" data-act="bg-iref" aria-label="참고 사진 넣기">${PLUS_SVG}<span>사진 넣기</span></button>` : ''}</div>
                    <div class="bg-pf bg-ai"><label><span>셀카 때 참고 사진</span><select data-bf="%insta_photo_ref">${[['on', '참고 사진 (없으면 프로필)'], ['off', '안 씀']].map(([v, l]) => `<option value="${v}"${aval(st, 'insta_photo_ref') === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label></div>
                </details>
                <div class="mj-sec">공통</div>
                <div class="mj-form"><textarea data-bf="profile" rows="12">${esc(pval(st, 'profile'))}</textarea></div>
                <div class="mj-sec">기념일</div>
                ${annView(st)}
                <div class="bg-wsw"><span class="ln"></span><div class="bg-seg${isAu(st) ? ' to-au' : ''}"><i class="th"></i><button data-act="bg-world" data-v="" class="${isAu(st) ? '' : 'on'}${liveAu(st) ? '' : ' live'}">기본</button><button data-act="bg-world" data-v="au" class="${isAu(st) ? 'on' : ''}${liveAu(st) ? ' live' : ''}">현대물</button></div></div>
                ${WORLD_SECS.map(([k, l]) => `<div class="mj-sec">${l}</div>
                <div class="mj-form"><textarea data-bf="${worldKey(k, isAu(st))}" rows="${k === 'life' ? 14 : 6}">${esc(pval(st, worldKey(k, isAu(st))))}</textarea></div>`).join('')}
                ${saveBar}`;
        }
        if (st.tab === 'Prompt') {
            return promptRows(st, PROMPT_GROUPS) + bangIO('Prompt') + saveBar;
        }
        if (st.tab === 'AI') return bangAiView(st) + bangIO('AI') + saveBar;
        if (st.tab === 'Talk') return bangTalkView(st) + bangIO('Talk') + saveBar;
        if (st.tab === 'Status') return bangStatusView(st) + bangIO('Status') + saveBar;
        if (st.tab === 'Insta') return bangInstaView(st) + bangIO('Insta') + saveBar;
        if (st.tab === 'etc.') return bangEtcView(st) + bangIO('etc.') + `<div class="bg-io bg-all"><button type="button" data-act="io-all" aria-label="모든 프롬프트 · 설정 내보내기">ALL 내보내기</button></div>` + saveBar;
        if (st.tab === 'Lore') return bangLoreView(st) + bangIO('Lore') + saveBar;
        const m = sion.data.memory || {}, every = sion.cfg.memory_every || 3;
        if (st.tab === 'Log') {
            const log = (sion.data.memory_log || []).map((x, i) => Object.assign({ _i: i }, x)).reverse();
            return (log.length ? log.map(x => `<div class="bg-log" data-lg="${x._i}"><div class="d">${x.from ? esc(x.from.slice(5).replace('-', '.')) + ' ~ ' : ''}${esc((x.upto || '').slice(5).replace('-', '.'))}${x.edited ? ' · 고침' : ''}</div><div class="tx">${nl(x.summary)}</div></div>`).join('')
                : empty('아직 지난 기억이 없어요.<br>새로 정리될 때마다 예전 기억이 여기 쌓여요.'));
        }
        const left = every - Object.keys(sion.data.letters || {}).filter(k => k > (m.upto || '')).length;
        const val = st.mdraft != null ? st.mdraft : (m.summary || '');
        // 하루 결산 (장기기억): 매일 새벽 4시 넘어 어제 메시지·대화를 정리 → 복사해서 AI 채팅 장기기억에
        const days = sion.data.days || {}, dk = Object.keys(days).sort().reverse(), yday = (() => { const d = new Date(Date.now() - 86400000); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); })();
        const dgBusy = !!sion.wait.digest;
        const digestHtml = `<div class="bg-group">하루 결산 (장기기억)</div>
            <div class="mj-btns"><button class="mj-btn ghost" data-act="bg-dg" data-v="${yday}"${dgBusy ? ' disabled' : ''}>${dgBusy ? '정리하는 중…' : '어제 결산 ' + (days[yday] ? '다시 만들기' : '지금 만들기')}</button>
                ${dk.length ? '<button class="mj-btn ghost" data-act="bg-dgall">최근 7일 복사</button>' : ''}<span class="sp"></span></div>
            ${dk.length ? dk.slice(0, 30).map(k => `<div class="bg-log" data-dk="${k}"><div class="d">${esc(k.replace(/-/g, '.'))} <button class="mj-link" data-act="bg-dgcp" data-v="${k}">복사</button> <button class="mj-link" data-act="bg-dg" data-v="${k}"${dgBusy ? ' disabled' : ''}>다시</button></div><div class="tx">${nl(days[k].text || '')}</div></div>`).join('')
                : empty('아직 하루 결산이 없어요.<br>내일 새벽부터 매일 쌓여요. 지금 어제 것을 만들어 봐도 돼요.')}`;
        // 사건 연표: 하루 결산에서 뽑은 그날 사건 0~3줄 · ★ = 큰 일정(오래 기억 · 시온이 정하거나 내가 고정) · 지난달은 몇 줄로 접힘
        const tl = (sion.data.timeline || []).map((x, i) => Object.assign({ _i: i }, x)).filter(x => x.t).reverse(), mo = sion.data.months || {};
        const tlHtml = `<div class="bg-group">사건 연표</div>
            <div class="bg-tladd"><input type="date" class="tl-d" value="${yday}" aria-label="날짜"><input class="tl-t" maxlength="60" placeholder="기억할 일" aria-label="기억할 일"><button type="button" class="mj-btn ghost" data-act="tl-add">추가</button></div>
            ${tl.length ? `<div class="bg-tl">${tl.slice(0, 120).map(x => `<div class="bg-tlr${x.big || x.pin ? ' on' : ''}"><span class="d">${esc(String(x.d || '').slice(2).replace(/-/g, '.'))}</span><span class="t">${esc(x.t)}</span>
                <button class="pin" data-act="tl-pin" data-v="${x._i}" aria-label="큰 일정 (오래 기억)" title="큰 일정">${x.big || x.pin ? '★' : '☆'}</button><button class="del" data-act="tl-del" data-v="${x._i}" aria-label="지우기">${X_SVG}</button></div>`).join('')}</div>` : empty('하루 결산이 생기면 그날 중요한 일이 여기 쌓여요')}
            ${Object.keys(mo).length ? `<div class="bg-tl months">${Object.keys(mo).sort().reverse().map(k => `<div class="bg-tlr"><span class="d">${esc(k.replace('-', '.'))}</span><span class="t">${esc(mo[k])}</span><button class="del" data-act="tl-mdel" data-v="${esc(k)}" aria-label="지우기">${X_SVG}</button></div>`).join('')}</div>` : ''}`;
        return `            <div class="mj-form"><textarea data-bg="mem" rows="12" placeholder="아직 정리된 기억이 없어요. 직접 적어 둬도 돼요.">${esc(val)}</textarea></div>
            <div class="mj-btns"><span class="bg-count">${val.length}자</span><span class="sp"></span>
                ${st.mdraft != null ? '<button class="mj-btn ghost" data-act="bg-reset">Cancel</button>' : ''}<button class="mj-btn" data-act="bg-save">Save</button></div>
            ${tlHtml}${digestHtml}`;
    }
    // AI 칸: 생각 단계 · 모델 · 한도 · 선톡 켜기/끄기 (minjung/sion.json 의 ai · models · max_*)
    // AI 기능별 설정 (letter.py AI_CATS 와 같은 이름) — 모델 models.by_<기능> · 생각 ai.think_<기능> · 키 ai.key_<기능>
    const AI_CATS = [['chat', '메시지', '답장 · 전화 끝난 뒤 메시지', 'light'], ['proactive', '선톡', '점심·저녁·밤·새벽 · 오늘의 알림 · 일정 알림', 'light'],
        ['letter', '편지', '밤 편지', 'letter'], ['reply', '편지 답글', '', 'light'], ['call', '전화', '', 'both'],
        ['status', 'Status', '같이 있을 때 말 걸기 포함', 'both'], ['etc', '기타', '기억 정리 · 운세 번역 · 영수증', 'light'], ['insta', '인스타', '좋아요 · 댓글 · 답글 · 게시물', 'light'],
        ['emo', '이모티콘', '그림 올릴 때 키워드·모양 정하기 (한 번)', 'emo'], ['tr', '번역', '인스타 외국어 글 · 댓글 → 원문 말투 그대로', 'emo'],
        ['digest', '하루 결산', '기록 보관함 · 일어나서 잠들 때까지 (잠든 때는 AI가 판단)', 'emo']];
    // 고를 수 있는 Gemini 모델 (확인된 이름만 · 그 밖은 '직접 입력…') · Vertex = Vertex AI(크레딧)에서 됨 (2026-12-04 확인), 무료 = AI Studio 무료 키만
    const GEMINI_MODELS = [
        ['gemini-4-argon', 'Gemini 4 Argon · Vertex'], ['gemini-4-neon', 'Gemini 4 Neon · Vertex'], ['gemini-4-carbon', 'Gemini 4 Carbon · Vertex'], ['gemini-4-hydrogen', 'Gemini 4 Hydrogen · Vertex'],
        ['gemini-3.5-flash', 'Gemini 3.5 Flash · Vertex'], ['gemini-3.5-flash-lite', 'Gemini 3.5 Flash Lite · Vertex'], ['gemini-3.1-flash-lite', 'Gemini 3.1 Flash Lite · Vertex'],
        ['gemini-2.5-pro', 'Gemini 2.5 Pro · 무료 키만'], ['gemini-3.6-flash', 'Gemini 3.6 Flash · 무료 키만']];
    // 유저 노트를 쓸 수 있는 모델: 목록 + 설정에 들어 있는 다른 이름(직접 넣은 모델)
    const noteModels = () => {
        const ids = GEMINI_MODELS.map(m => m[0]), c = sion.cfg || {};
        Object.values(c.models || {}).forEach(l => (Array.isArray(l) ? l : []).forEach(m => { if (m && !ids.includes(m)) ids.push(m); }));
        Object.keys(c.notes || {}).forEach(m => { if (m !== 'common' && !ids.includes(m)) ids.push(m); });
        return ids.map(id => [id, (GEMINI_MODELS.find(m => m[0] === id) || [id, id])[1]]);
    };
    const nval = (st, k) => st.pd && st.pd['!' + k] != null ? st.pd['!' + k] : ((sion.cfg || {}).notes || {})[k] || '';
    const THINK_OPTS = [['low', '낮음 · 빠름'], ['medium', '보통'], ['high', '높음 · 느림']];
    const KEY_OPTS = [['', '자동 · Vertex 먼저'], ['free', '무료 키만 (Vertex 안 씀)'], ['vertex', 'Vertex (크레딧)'], ['paid', 'Vertex → 유료 키'], ['1', 'Vertex → 1번'], ['2', 'Vertex → 2번'], ['3', 'Vertex → 3번'], ['4', 'Vertex → 4번']];
    const MSG_RATIO_OPTS = [['9:16', '9:16 (세로 · 폰 화면)'], ['3:4', '3:4 (세로)'], ['4:5', '4:5 (인스타)'], ['2:3', '2:3 (세로)'], ['1:1', '1:1 (정사각)'], ['4:3', '4:3 (가로)'], ['16:9', '16:9 (가로 와이드)']];
    const AI_DEF = { call_silence: '10', msg_selfie_ratio: '9:16', msg_photo_ratio: '3:4', think_chat: 'high', think_proactive: 'high', think_letter: 'high', think_reply: '', think_call: 'medium', call_key: '4', think_status: 'medium', status_key: '3', think_etc: 'medium', think_insta: 'medium',
        insta_memory: 'off', insta_chat: 'on', insta_auto: 'on', insta_post_chance: '30', insta_photo_chance: '50', insta_daily_min: '0', insta_daily_max: '2', insta_friend_reply: '100', insta_selfie_chance: '30', insta_img: 'on', insta_photo_ref: 'on',
        ...Object.fromEntries(AI_CATS.map(([k]) => ['key_' + k, ''])), key_emo: 'free', think_emo: 'low', key_tr: 'free', think_tr: 'low', key_digest: 'free', think_digest: 'medium',
        slot_lunch: 'on', slot_evening: 'on', slot_night: 'on', slot_dawn: 'on', slot_trip: 'on', slot_remind: 'on', dawn_chance: '25', remind_min: '5',
        slot_miss: 'on', slot_nudge: 'on', typo_chance: '7', miss_chance: '20', miss_gap: '2', miss_max: '3', miss_quiet: '',
        msg_img: 'on', msg_photo_chance: '15', emo_chance: '20', emo_mode: 'want', emo_pick: '20', bio_chance: '8', gen_temp: '', gen_top_p: '', gen_top_k: '', gen_max: '', lore_depth: '10', lore_budget: '4000' };
    const aval = (st, k) => st.pd && st.pd['%' + k] != null ? st.pd['%' + k] : String(((sion.cfg || {}).ai || {})[k] ?? AI_DEF[k]);
    const mval = (st, k) => st.pd && st.pd['#' + k] != null ? st.pd['#' + k] : (((sion.cfg || {}).models || {})[k] || []).join('\n');
    const first = v => String(v || '').split(/\s*\n\s*/).filter(Boolean)[0] || '';
    // 지금 이 기능이 쓰는 모델: 고른 것 → 안 골랐으면 예전에 쓰던 모델
    const effModel = (st, k) => {
        const own = first(mval(st, 'by_' + k)), def = (AI_CATS.find(x => x[0] === k) || [])[3];
        if (def === 'emo') return own && !(own.startsWith('gemini-4-') && (aval(st, 'key_' + k) || 'free') === 'free') ? own : 'gemini-3.6-flash';   // 무료 키 기능: Vertex 전용은 안 됨 → 무료로 되는 가장 좋은 모델 (letter.py EMO_MODELS)
        if (own) return own;
        const m = (sion.cfg || {}).models || {};
        return ((def === 'letter' ? m.letter : m.light) || [])[0] || '';
    };
    const optHtml = (opts, v) => opts.map(([id, l]) => `<option value="${esc(id)}"${id === v ? ' selected' : ''}>${esc(l)}</option>`).join('');
    // 모델 고르기 칸 하나 (data-qm = models 의 이름) · 목록에 없는 이름은 '(직접)'으로 · 맨 아래 '직접 입력…'
    function modelSel(name, v, extra, cls) {
        const o = (extra || []).concat(GEMINI_MODELS);
        if (v && !o.some(x => x[0] === v)) o.push([v, v + ' (직접)']);
        return `<select data-qm="${name}"${cls ? ` class="${cls}"` : ''}>${optHtml(o.concat([['__custom', '직접 입력…']]), v)}</select>`;
    }
    // '직접 입력…' 을 고르면 이름을 물어서 넣음 → 고른 값
    function modelPicked(t) {
        if (t.value !== '__custom') return t.value;
        const v = (prompt('모델 이름 (API에 보내는 id, 예: gemini-2.5-pro)') || '').trim();
        if (v && ![...t.options].some(o => o.value === v)) t.add(new Option(v + ' (직접)', v), t.options.length - 1);
        t.value = v || t.dataset.was || '';
        return t.value;
    }
    function bangAiView(st) {
        const sel = (k, opts) => `<select data-bf="%${k}">${opts.map(([v, l]) => `<option value="${v}"${aval(st, k) === v ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
        const think = k => sel(k, (k === 'think_reply' ? [['', '편지와 같게']] : []).concat(THINK_OPTS));
        const onoff = k => sel(k, [['on', '켜기'], ['off', '끄기']]);
        const numIn = (k, src, min, max) => `<input type="number" inputmode="numeric" min="${min}" max="${max}" data-bf="${src}${k}" value="${esc(src === '%' ? aval(st, k) : fval(st, k) || '')}">`;
        const row = (l, c, sub) => `<label><span>${l}</span>${c}${sub ? `<em>${sub}</em>` : ''}</label>`;
        const numDec = (k, min, max, step) => `<input type="number" inputmode="decimal" min="${min}" max="${max}" step="${step}" data-bf="%${k}" placeholder="기본" value="${esc(aval(st, k))}">`;
        return `<div class="bg-group">모델</div>
            <div class="bg-pf bg-ai">
                ${row('예비 모델', modelSel('backup', first(mval(st, 'backup')), [['', '없음']]), '고른 모델이 막히면')}
            </div>
            <details class="bg-note"><summary>키 (고급)</summary>
                <div class="bg-pf bg-ai">${AI_CATS.map(([k, l]) => row(l + ' 키', sel('key_' + k, KEY_OPTS))).join('')}</div>
            </details>
            <div class="bg-group">유저 노트 (지시사항)</div>
            <div class="mj-sec">공통</div><div class="mj-form"><textarea data-bf="!common" rows="4" placeholder="예: 이모티콘은 쓰지 말 것">${esc(nval(st, 'common'))}</textarea></div>
            ${noteModels().map(([id, l]) => { const v = nval(st, id);
                return `<details class="bg-note"${v ? ' open' : ''}><summary>${esc(l)}${v ? ' ·' : ''}</summary><div class="mj-form"><textarea data-bf="!${esc(id)}" rows="4" placeholder="${esc(l)}이 답할 때만 붙는 지시사항">${esc(v)}</textarea></div></details>`; }).join('')}
            <div class="bg-group">생성 옵션</div>
            <div class="bg-pf bg-ai">
                ${row('온도', numDec('gen_temp', 0, 2, 0.05), '0 ~ 2')}${row('Top P', numDec('gen_top_p', 0, 1, 0.05), '0 ~ 1')}
                ${row('Top K', numDec('gen_top_k', 1, 500, 1), '1 이상')}${row('최대 토큰', numDec('gen_max', 256, 65536, 256), '답 길이 한도')}
            </div>`;
    }
    // AI 모델 · 생각 칸 (기능 몇 개만) — Talk · etc. 맨 위
    function aiCatRows(st, cats) {
        const row = (l, c, sub) => `<label><span>${l}</span>${c}${sub ? `<em>${sub}</em>` : ''}</label>`;
        const think = k => `<select data-bf="%${k}">${((k === 'think_reply' ? [['', '편지와 같게']] : []).concat(THINK_OPTS)).map(([v, l]) => `<option value="${v}"${aval(st, k) === v ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
        return `<div class="bg-group">AI</div>` + cats.map(k => { const [, l, sub] = AI_CATS.find(x => x[0] === k);
            return `<div class="mj-sec">${esc(l)}${sub ? ` · <small>${esc(sub)}</small>` : ''}</div><div class="bg-pf bg-ai">${row('모델', modelSel('by_' + k, effModel(st, k)))}${row('생각 단계', think('think_' + k))}</div>`; }).join('');
    }
    // BANG → Talk: 메시지 · 선톡 · 전화 · 편지 — 모델 · 생각 → 한도 · 먼저 보내기 · 사진 → 프롬프트 (맨 아래 편지)
    function bangTalkView(st) {
        const sel = (k, opts) => `<select data-bf="%${k}">${opts.map(([v, l]) => `<option value="${v}"${aval(st, k) === v ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
        const onoff = k => sel(k, [['on', '켜기'], ['off', '끄기']]);
        const numIn = (k, src, min, max) => `<input type="number" inputmode="numeric" min="${min}" max="${max}" data-bf="${src}${k}" value="${esc(src === '%' ? aval(st, k) : fval(st, k) || '')}">`;
        const row = (l, c, sub) => `<label><span>${l}</span>${c}${sub ? `<em>${sub}</em>` : ''}</label>`;
        return aiCatRows(st, ['chat', 'proactive', 'call', 'letter', 'reply']) + `
            <div class="bg-group">한도</div>
            <div class="bg-pf bg-ai">
                ${row('하루 답장', numIn('max_chat_replies_per_day', '@', 1, 500), '번')}
                ${row('편지 답글', numIn('max_letter_replies', '@', 0, 50), '번')}
                ${row('통화 말 기다리기', numIn('call_silence', '%', 2, 30), '초 · 말하기에서 말이 멈추고 이만큼 조용하면 보냄')}
            </div>
            <div class="bg-group">먼저 보내기</div>
            <div class="bg-pf bg-ai">
                ${row('점심', onoff('slot_lunch'))}${row('저녁', onoff('slot_evening'))}${row('밤', onoff('slot_night'))}
                ${row('새벽', onoff('slot_dawn'))}${row('새벽 확률', numIn('dawn_chance', '%', 0, 100), '%')}
                ${row('여행날 아침', onoff('slot_trip'))}
                ${row('일정 알림', onoff('slot_remind'), '시작 전 · 끝나면 "끝났어요?" · 기념일 자정 정각')}${row('일정 몇 분 전', numIn('remind_min', '%', 1, 30), '분')}
                ${row('상황 보고 먼저', onoff('slot_nudge'), '안 받은 송금 · 비 소식 · 밤에 "자요?"')}
                ${row('오타·지우기', numIn('typo_chance', '%', 0, 100), '% (답장마다)')}
                ${row('보고 싶을 때', onoff('slot_miss'), '시간대 상관없이 · 같이 집에 있어도 문자로')}
                ${row('보고 싶을 때 확률', numIn('miss_chance', '%', 0, 100), '% (30분마다)')}
                ${row('조용하면 몇 시간 뒤', numIn('miss_gap', '%', 1, 24), '시간')}${row('보고 싶을 때 하루 최대', numIn('miss_max', '%', 0, 20), '번')}
                ${row('안 보내는 시간', `<input data-bf="%miss_quiet" placeholder="3-7" value="${esc(aval(st, 'miss_quiet'))}" style="flex:none;width:70px">`, '시 (예: 1-8 · 비우면 3-7)')}
            </div>
            <div class="bg-group">메시지 사진</div>
            <div class="bg-pf bg-ai">
                ${row('메시지 사진', sel('msg_img', [['on', '진짜 사진'], ['off', '사진 카드만 (설명)']]))}
                ${row('셀카 비율', sel('msg_selfie_ratio', MSG_RATIO_OPTS), '시온이 나오는 사진')}
                ${row('사진 비율', sel('msg_photo_ratio', MSG_RATIO_OPTS), '시온이 본 장면 (음식 · 하늘 …)')}
                ${row('선톡에 사진', `<input type="number" inputmode="numeric" min="0" max="100" data-bf="%msg_photo_chance" value="${esc(aval(st, 'msg_photo_chance'))}">`, '% · 먼저 보낼 때 사진을 같이 보낼 확률')}
            </div>
            <div class="mj-sec">사진 스타일 (메시지)</div>
            <div class="mj-form"><textarea data-bf="msg_photo" rows="3">${esc(pval(st, 'msg_photo'))}</textarea></div>
            <p class="bg-note" style="font-size:11px;color:var(--mj-sub)">시온 외형 · 의상 · 참고 사진은 Profile 탭 '외형' · 사진 모델은 Insta 탭과 같이 써요.</p>
            <div class="bg-group">이모티콘 · 프사</div>
            <div class="bg-pf bg-ai">
                ${row('이모티콘 보내는 방식', sel('emo_mode', [['want', '시온이 보내고 싶을 때 (기본)'], ['chance', '확률 (아래 %)']]), '보내고 싶을 때: 매번 고를 수 있고 보낼지는 시온 마음 · 확률: 그 %만큼 꼭 하나 곁들임 (메시지 · 대화) · 보내 달라고 하면 어느 쪽이든 시온 판단대로')}
                ${row('이모티콘 확률', `<input type="number" inputmode="numeric" min="0" max="100" data-bf="%emo_chance" value="${esc(aval(st, 'emo_chance'))}">`, '% · 확률 방식일 때만 · 0 = 안 보냄')}
                ${row('이모티콘 후보 수', `<input type="number" inputmode="numeric" min="5" max="80" data-bf="%emo_pick" value="${esc(aval(st, 'emo_pick'))}">`, '개 · 지금 대화 감정으로 찾아서 이만큼만 AI에게 보여 줌 (토큰 절약) · 목록 밖 것도 감정 단어로 찾아 보냄')}
                ${row('한줄소개 바꿀 기회', `<input type="number" inputmode="numeric" min="0" max="100" data-bf="%bio_chance" value="${esc(aval(st, 'bio_chance'))}">`, '% · 메시지마다 · 바꿀지는 시온 마음')}
            </div>` + promptRows(st, TALK_GROUPS);
    }
    // BANG → etc.: 기억 정리 · 운세 번역 · 영수증 · 이모티콘 · 번역 · 하루 결산
    function bangEtcView(st) {
        return aiCatRows(st, ['etc', 'emo', 'tr', 'digest']) + `
            <div class="bg-group">기억</div>
            <div class="bg-pf bg-ai"><label><span>기억 정리</span><input type="number" inputmode="numeric" min="1" max="30" data-bf="@memory_every" value="${esc(fval(st, 'memory_every') || '')}"><em>통마다</em></label></div>`;
    }
    // 바로 바꾸기 (메시지 창 위 모델 · Status → 대화 메뉴 → AI 설정): 고르면 바로 저장 · BANG → AI 와 같은 값
    function aiQuickHtml(cats, withThink) {
        const st = {};
        return cats.map(k => {
            const [, l] = AI_CATS.find(x => x[0] === k);
            return `<div class="qai-cat">${cats.length > 1 ? `<div class="qai-h">${esc(l)}</div>` : ''}
                <label class="qai-row"><span>모델</span>${modelSel('by_' + k, effModel(st, k))}</label>
                ${withThink ? `<label class="qai-row"><span>생각 단계</span><select data-qai="think_${k}">${optHtml((k === 'reply' ? [['', '편지와 같게']] : []).concat(THINK_OPTS), aval(st, 'think_' + k))}</select></label>` : ''}</div>`;
        }).join('');
    }
    function aiQuickChange(t) {
        if (sionNeedToken()) return Promise.resolve(false);
        if (!sion.cfg) { mjAlert('시온 설정을 아직 못 불러왔어요. 잠시 뒤에 다시 해 주세요.'); return Promise.resolve(false); }
        const pd = t.dataset.qm != null ? { ['#' + t.dataset.qm]: modelPicked(t) } : { ['%' + t.dataset.qai]: t.value };
        if (t.dataset.qm != null && !pd['#' + t.dataset.qm] && t.dataset.qm !== 'backup') return Promise.resolve(false);
        t.dataset.was = t.value;
        return bangPromptSave({ pd }).then(() => true);
    }
    function bangLoreDirty(w) {
        const st = w.st, clean = a => JSON.stringify(a.map(x => { const y = Object.assign({}, x); delete y._new; return y; }));
        st.pd = st.pd || {};
        if (st.lore) st.pd['^lore'] = clean(st.lore);
        if (st.rx) st.pd['^regex'] = clean(st.rx);
        w.el.querySelectorAll('.bg-bar').forEach(bar => { bar.querySelector('.bg-count').textContent = '고친 내용이 있어요'; const sv = bar.querySelector('[data-act=bg-psave]'); if (sv) sv.disabled = false; });
    }
    // ---------- 캐릭터 카드 (chara_card_v2 · SillyTavern 등과 같은 모양): 내보내기 JSON · PNG(그림 안에 카드) / 불러오기
    //   우리 칸 → 카드: profile+life = description · personality · relationship = scenario · examples(+msgex) = mes_example · rules = system_prompt · writing = post_history_instructions · lore = character_book
    //   우리 설정 전체는 extensions.white 에도 넣어 둠 (다시 불러오면 그대로)
    const CRC_T = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
    const crc32 = b => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC_T[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
    const b64utf8 = t => { const b = new TextEncoder().encode(t); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };
    const utf8b64 = t => new TextDecoder().decode(Uint8Array.from(atob(t.replace(/\s+/g, '')), c => c.charCodeAt(0)));
    function cardOf() {
        const c = sion.cfg || {}, pr = c.prompt || {}, g = k => (pr[k] || PROMPT_DEF[k] || '').trim(), join = (...a) => a.filter(Boolean).join('\n\n');
        const ai = c.ai || {}, lore = (c.lore || []).filter(x => x && (x.text || '').trim());
        const keys = v => String(v || '').split(/[,\n]/).map(x => x.trim()).filter(Boolean);
        return { spec: 'chara_card_v2', spec_version: '2.0', data: {
            name: c.name || '하시온', description: join(g('profile'), ...WORLD_SECS.map(([k, l]) => g(worldKey(k, false)) && '[' + l + ']\n' + g(worldKey(k, false)))), personality: g('personality'), scenario: g('relationship'),
            first_mes: '', mes_example: join(g('examples'), g('msgex')), creator_notes: '토끼굴(BANG)에서 내보냄', system_prompt: join(g('speech') && '[말투]\n' + g('speech'), g('rules')),
            post_history_instructions: g('writing'), alternate_greetings: [], tags: [], creator: '', character_version: '',
            character_book: lore.length ? { name: (c.name || '하시온') + ' 로어북', scan_depth: Number(ai.lore_depth) || 10, token_budget: Number(ai.lore_budget) || 4000, recursive_scanning: false, extensions: {},
                entries: lore.map((x, i) => ({ id: i, name: x.name || '', keys: keys(x.keys), secondary_keys: keys(x.keys2), selective: !!keys(x.keys2).length, content: x.text, enabled: x.on !== false, constant: !!x.always, insertion_order: x.order != null ? Number(x.order) : 100, extensions: {} })) } : undefined,
            extensions: { white: { v: 1, name: c.name, contact: c.contact, world: c.world || '', annivs: c.annivs || [], prompt: pr, lore: c.lore || [], regex: c.regex || [], notes: c.notes || {} } } } };
    }
    function download(name, blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
    // 카드에 그림도 (프로필 사진 · 외형 참고 사진) → data: 주소로 파일 안에 · 불러오면 다시 올림
    async function imgData(p) {
        const u = /^https?:|^data:/.test(p) ? p : await pageOpenImg(p);
        const b = await (await fetch(u)).blob();
        return await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); });
    }
    async function cardImages(card) {
        const c = sion.cfg || {}, out = { refs: [], photo_ref: String(((c.ai || {}).insta_photo_ref) || 'on') };
        if (c.photo) try { out.photo = await imgData(c.photo); } catch (e) { console.warn('card photo', e); }
        for (const p of irefs()) { try { out.refs.push(await imgData(p)); } catch (e) { console.warn('card ref', p, e); } }
        card.data.extensions.white.images = out;
        return card;
    }
    async function cardImgPut(st, im) {   // 불러온 카드 그림 → 올리고 저장 (프로필 사진 · 참고 사진 바꿈)
        if (!im || sionNeedToken()) return;
        const toFile = (d, n) => fetch(d).then(r => r.blob()).then(b => new File([b], n, { type: b.type || 'image/jpeg' }));
        const files = {}, refs = [], old = sion.cfg || {};
        let photo = null;
        if (im.photo) { const { path, sha } = await uploadImage(await toFile(im.photo, 'photo.jpg'), 'sion', 512, 'image/jpeg'); files[path] = sha; photo = path; }
        for (const d of (im.refs || []).slice(0, IREF_MAX)) { const { path, sha } = await uploadImage(await toFile(d, 'ref.jpg'), 'sion', 1024, 'image/jpeg'); files[path] = sha; refs.push(path); }
        if (photo && old.photo && old.photo.startsWith(IMG_DIR)) files[old.photo] = null;
        if (refs.length) irefs().forEach(p => { if (p.startsWith(IMG_DIR)) files[p] = null; });
        if (!photo && !refs.length) return;
        await bangPromptSave({}, files, c => { if (photo) c.photo = photo; if (refs.length) c.insta_refs = refs; if (im.photo_ref) { c.ai = c.ai || {}; c.ai.insta_photo_ref = im.photo_ref; } });
    }
    async function cardExport(kind) {
        if (!sion.cfg) return;
        toast('내보내는 중…');
        const card = await cardImages(cardOf()), json = JSON.stringify(card), base = (card.data.name || 'sion').replace(/[\\/:*?"<>|]/g, '');
        if (kind === 'json') return download(base + '.json', new Blob([JSON.stringify(card, null, 2)], { type: 'application/json' }));
        // PNG: 시온 프사(없으면 이름 그림)에 카드 글을 tEXt 'chara' 로
        const ph = sion.cfg.photo || sion.cfg.call_photo, cv = document.createElement('canvas'); cv.width = 400; cv.height = 600;
        const g = cv.getContext('2d'); g.fillStyle = '#2b2730'; g.fillRect(0, 0, 400, 600);
        let im = null;
        if (ph) {
            const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:-9999px;top:0;width:10px;height:10px;overflow:hidden'; box.innerHTML = imgTag(ph, ''); document.body.appendChild(box);
            const el = box.querySelector('img'); el.removeAttribute('loading');
            for (let i = 0; i < 50 && !(el.complete && el.naturalWidth); i++) await new Promise(r => setTimeout(r, 100));
            if (el.naturalWidth) im = el; box.remove();
        }
        if (im) { const r = Math.max(400 / im.naturalWidth, 600 / im.naturalHeight), w = im.naturalWidth * r, h = im.naturalHeight * r; try { g.drawImage(im, (400 - w) / 2, (600 - h) / 2, w, h); } catch (e) {} }
        else { g.fillStyle = '#f3b3c5'; g.font = 'bold 40px sans-serif'; g.textAlign = 'center'; g.fillText(card.data.name, 200, 310); }
        let png;
        try { png = new Uint8Array(await (await new Promise(r => cv.toBlob(r, 'image/png'))).arrayBuffer()); }
        catch (e) { const c2 = document.createElement('canvas'); c2.width = 400; c2.height = 600; const g2 = c2.getContext('2d'); g2.fillStyle = '#2b2730'; g2.fillRect(0, 0, 400, 600); png = new Uint8Array(await (await new Promise(r => c2.toBlob(r, 'image/png'))).arrayBuffer()); }
        const text = new TextEncoder().encode('chara\0' + b64utf8(json)), type = new TextEncoder().encode('tEXt');
        const chunk = new Uint8Array(12 + text.length), dv = new DataView(chunk.buffer);
        dv.setUint32(0, text.length); chunk.set(type, 4); chunk.set(text, 8);
        const crcIn = new Uint8Array(4 + text.length); crcIn.set(type, 0); crcIn.set(text, 4); dv.setUint32(8 + text.length, crc32(crcIn));
        const end = png.length - 12, out = new Uint8Array(png.length + chunk.length);   // IEND 앞에
        out.set(png.subarray(0, end), 0); out.set(chunk, end); out.set(png.subarray(end), end + chunk.length);
        download(base + '.png', new Blob([out], { type: 'image/png' }));
    }
    function cardRead(buf) {
        const b = new Uint8Array(buf);
        if (b[0] === 0x89 && b[1] === 0x50) {   // PNG: tEXt chara / ccv3
            const dv = new DataView(buf); let p = 8, got = {};
            while (p + 8 <= b.length) {
                const len = dv.getUint32(p), type = String.fromCharCode(...b.subarray(p + 4, p + 8));
                if (type === 'tEXt') { const d = b.subarray(p + 8, p + 8 + len), z = d.indexOf(0), k = new TextDecoder('latin1').decode(d.subarray(0, z)); got[k] = new TextDecoder('latin1').decode(d.subarray(z + 1)); }
                if (type === 'IEND') break;
                p += 12 + len;
            }
            const t = got.ccv3 || got.chara; if (!t) throw new Error('카드 글이 없는 그림이에요');
            return JSON.parse(utf8b64(t));
        }
        return JSON.parse(new TextDecoder().decode(b).replace(/^\uFEFF/, ''));
    }
    function cardImport(w) {
        pickFile(async f => {
            let card;
            try { card = cardRead(await f.arrayBuffer()); } catch (e) { return mjAlert('카드를 읽지 못했어요.\n' + (e.message || e)); }
            const d = card.data || card, st = w.st, pd = st.pd = st.pd || {};
            const nm = d.name || '', fix = t => String(t || '').replace(/\{\{char\}\}|<BOT>/gi, nm || '시온').replace(/\{\{user\}\}|<USER>/gi, '민정').trim();
            const wh = d.extensions && d.extensions.white;
            if (wh && wh.prompt) {   // 토끼굴에서 내보낸 카드: 그대로
                Object.keys(wh.prompt).forEach(k => { pd[k] = String(wh.prompt[k] || ''); });
                if (wh.name) pd['@name'] = wh.name;
                if (Array.isArray(wh.annivs)) pd['^annivs'] = JSON.stringify(wh.annivs);
                if (wh.world != null) pd['@world'] = String(wh.world || '');
                st.lore = JSON.parse(JSON.stringify(wh.lore || [])); st.rx = JSON.parse(JSON.stringify(wh.regex || []));
                const im = wh.images;
                if (im && (im.photo || (im.refs || []).length) && await mjConfirm(`카드에 사진도 있어요 (프로필 ${im.photo ? 1 : 0}장 · 참고 ${(im.refs || []).length}장).\n지금 사진도 바꿀까요?`, '바꾸기')) {
                    toast('사진 올리는 중…');
                    try { await cardImgPut(st, im); toast('사진 바꿨어요'); } catch (e) { mjAlert('사진을 올리지 못했어요.\n' + (e.message || e)); }
                }
            } else {
                if (nm && await mjConfirm(`이름도 '${nm}'(으)로 바꿀까요?`, '바꾸기')) pd['@name'] = nm;
                const put = (k, v) => { v = fix(v); if (v) pd[k] = v; };
                put('profile', d.description); put('personality', d.personality); put('relationship', d.scenario);
                put('examples', [d.mes_example, d.first_mes && '[첫 메시지]\n' + d.first_mes].filter(Boolean).join('\n\n'));
                put('rules', [d.system_prompt, d.post_history_instructions].filter(Boolean).join('\n\n'));
                const bk = d.character_book;
                if (bk && Array.isArray(bk.entries) && bk.entries.length) {
                    st.lore = loreList(st).concat(bk.entries.filter(e => e && e.content).map(e => ({ name: e.name || e.comment || (e.keys || [])[0] || '', keys: (e.keys || []).join(', '), keys2: e.selective ? (e.secondary_keys || []).join(', ') : '',
                        text: fix(e.content), always: !!e.constant, on: e.enabled !== false, order: e.insertion_order != null ? e.insertion_order : undefined })));
                }
            }
            bangLoreDirty(w);
            renderWin('bang');
            toast(`'${nm || '카드'}' 불러왔어요 · 확인하고 Save`);
        }, null, false, '.json,application/json,text/plain,image/png');
    }
    // Lore · Talk · Insta · Status 탭 설정 내보내기 · 불러오기: 그 탭 칸(data-bf · data-qm) 값 + 로어북 · 정규식 → JSON
    const tabLore = (tab, x) => tab === 'Insta' ? x.auto === 'insta' : x.auto !== 'insta';
    function tabExport(w, tab) {
        if (!sion.cfg) return;
        const body = w.el.querySelector('.mj-win-body'), fields = {}, clean = a => a.map(x => { const y = Object.assign({}, x); delete y._new; return y; });
        if (body) body.querySelectorAll('[data-bf], [data-qm]').forEach(el => {
            if (el.dataset.qm != null) fields['#' + el.dataset.qm] = el.value === '__custom' ? '' : el.value;
            else fields[el.dataset.bf] = el.value;
        });
        const out = { white_tab: tab, v: 1, name: sion.cfg.name || '', fields };
        if (tab === 'Lore' || tab === 'Insta') out.lore = clean(loreList(w.st).filter(x => tabLore(tab, x)));
        if (tab === 'Lore') out.regex = clean(rxList(w.st));
        download(((sion.cfg.name || 'sion') + '-' + tab).replace(/[\\/:*?"<>|]/g, '') + '.json', new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' }));
    }
    // etc. → ALL 내보내기: 저장된 시온 설정 전부 (모든 탭 프롬프트 · AI 설정 · 로어북 · 정규식 · 이모티콘 목록) + 빈 칸이면 쓰는 기본 프롬프트 → JSON 하나
    function allExport() {
        if (!sion.cfg) return mjAlert('설정을 아직 못 불러왔어요.');
        const drop = o => Array.isArray(o) ? o.map(drop) : o && typeof o === 'object'
            ? Object.fromEntries(Object.entries(o).filter(([k]) => !/token|secret|password|apikey|api_key/i.test(k)).map(([k, v]) => [k, drop(v)])) : o;
        const out = { white_all: 1, at: new Date().toISOString(), name: sion.cfg.name || '', cfg: drop(JSON.parse(JSON.stringify(sion.cfg))), prompt_defaults: PROMPT_DEF };
        download(((sion.cfg.name || 'sion') + '-ALL-' + new Date().toISOString().slice(0, 10)).replace(/[\\/:*?"<>|]/g, '') + '.json', new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' }));
    }
    function tabImport(w, tab) {
        pickFile(async f => {
            let j; try { j = JSON.parse((await f.text()).replace(/^\uFEFF/, '')); } catch (e) { return mjAlert('파일을 읽지 못했어요.\n' + (e.message || e)); }
            if (!j || !j.white_tab || typeof j.fields !== 'object') return mjAlert('이 탭에서 내보낸 파일이 아니에요.');
            if (j.white_tab !== tab && !await mjConfirm(`'${j.white_tab}' 탭 파일이에요. 그래도 넣을까요?`, '넣기')) return;
            const st = w.st, pd = st.pd = st.pd || {};
            Object.entries(j.fields).forEach(([k, v]) => { if (k && typeof v === 'string' && !(k[0] === '#' && !v)) pd[k] = v; });
            if (Array.isArray(j.lore)) {   // 그 탭 로어북만 바꿈 (다른 탭 것은 그대로)
                const keep = loreList(st).filter(x => !tabLore(j.white_tab, x));
                st.lore = keep.concat(j.lore.filter(x => x && typeof x === 'object'));
            }
            if (Array.isArray(j.regex)) st.rx = j.regex.filter(x => x && typeof x === 'object');
            bangLoreDirty(w);
            renderWin('bang');
            toast('불러왔어요 · 확인하고 Save');
        }, null, false, '.json,application/json,text/plain');
    }
    // Lore 칸: 로어북 (키워드가 최근 대화에 나오면 그 설정을 프롬프트에) · 정규식 (AI 답을 찾아 바꾸기) — sion.json lore · regex
    const loreList = st => st.lore || (st.lore = JSON.parse(JSON.stringify((sion.cfg || {}).lore || [])));
    const rxList = st => st.rx || (st.rx = JSON.parse(JSON.stringify((sion.cfg || {}).regex || [])));
    function rxRun(list, text) {
        let out = String(text || '');
        list.forEach(r => {
            if (r.on === false || !r.find) return;
            let re; try { re = new RegExp(r.find, 'g' + (r.flags || '').replace(/[^ims]/g, '')); } catch (e) { return; }
            out = out.replace(re, (...m) => { const g = m.slice(0, m.findIndex(x => typeof x === 'number'));
                return String(r.replace || '').replace(/\$\$|\$&|\$\d{1,2}|\\n/g, t => t === '$$' ? '$' : t === '$&' ? g[0] : t === '\\n' ? '\n' : (g[+t.slice(1)] ?? '')); });
        });
        return out;
    }
    // 로어북 칸들 (keep 으로 고른 것만 · 번호는 전체 목록 그대로) — Lore 탭 · Insta 탭(인스타 친구)
    function loreRows(st, keep) {
        const chk = (a, i, f, v, l) => `<label class="bg-chk"><input type="checkbox" data-${a}="${f}" data-i="${i}"${v ? ' checked' : ''}> ${l}</label>`;
        return loreList(st).map((x, i) => !keep(x) ? '' : `<details class="bg-note bg-lore"${x._new ? ' open' : ''}><summary>${esc(x.name || '이름 없음')}${x.on === false ? ' · 꺼짐' : x.always ? ' · 항상' : x.keys ? ' · ' + esc(String(x.keys).split(/[,\n]/)[0].trim()) + '…' : ''}</summary>
                <div class="bg-pf">
                    <label><span>이름</span><input data-lr="name" data-i="${i}" value="${esc(x.name || '')}"></label>
                    <label><span>키워드</span><input data-lr="keys" data-i="${i}" value="${esc(x.keys || '')}" placeholder="쉼표로 · /정규식/ 도 돼요"></label>
                    <label><span>같이 있어야</span><input data-lr="keys2" data-i="${i}" value="${esc(x.keys2 || '')}" placeholder="비우면 상관없음"></label>
                    <label><span>순서</span><input data-lr="order" data-i="${i}" type="number" inputmode="numeric" value="${esc(x.order ?? '')}" placeholder="작을수록 앞"></label>
                </div>
                <div class="mj-form"><textarea data-lr="text" data-i="${i}" rows="5" placeholder="이 키워드가 나오면 시온이 알아야 할 설정">${esc(x.text || '')}</textarea></div>
                <div class="mj-btns">${chk('lr', i, 'on', x.on !== false, '켜기')}${chk('lr', i, 'always', x.always, '항상 넣기')}<span class="sp"></span><button class="mj-link" data-act="lr-del" data-v="${i}">지우기</button></div>
            </details>`).join('');
    }
    function bangLoreView(st) {
        const L = loreList(st), R = rxList(st);
        const row = (l, c, sub) => `<label><span>${l}</span>${c}${sub ? `<em>${sub}</em>` : ''}</label>`;
        const chk = (a, i, f, v, l) => `<label class="bg-chk"><input type="checkbox" data-${a}="${f}" data-i="${i}"${v ? ' checked' : ''}> ${l}</label>`;
        const lore = loreRows(st, x => x.auto !== 'insta');
        const rx = R.map((x, i) => `<details class="bg-note bg-lore"${x._new ? ' open' : ''}><summary>${esc(x.name || x.find || '새 규칙')}${x.on === false ? ' · 꺼짐' : ''}</summary>
                <div class="bg-pf">
                    <label><span>이름</span><input data-rx="name" data-i="${i}" value="${esc(x.name || '')}"></label>
                    <label><span>찾기</span><input data-rx="find" data-i="${i}" value="${esc(x.find || '')}" placeholder="정규식 · 예: \\*[^*]+\\*" autocapitalize="off" spellcheck="false"></label>
                    <label><span>바꾸기</span><input data-rx="replace" data-i="${i}" value="${esc(x.replace || '')}" placeholder="비우면 지우기 · $1 · \\n" autocapitalize="off" spellcheck="false"></label>
                    <label><span>플래그</span><input data-rx="flags" data-i="${i}" value="${esc(x.flags || '')}" placeholder="i m s" autocapitalize="off" spellcheck="false"></label>
                </div>
                <div class="mj-btns">${chk('rx', i, 'on', x.on !== false, '켜기')}<span class="sp"></span><button class="mj-link" data-act="rx-del" data-v="${i}">지우기</button></div>
            </details>`).join('');
        return `<div class="bg-group">로어북</div>
            <div class="bg-pf bg-ai">
                ${row('최근 몇 개', `<input type="number" inputmode="numeric" min="1" max="60" data-bf="%lore_depth" value="${esc(aval(st, 'lore_depth'))}">`, '메시지에서 찾기')}
                ${row('최대 글자', `<input type="number" inputmode="numeric" min="200" max="20000" data-bf="%lore_budget" value="${esc(aval(st, 'lore_budget'))}">`, '넘으면 순서 뒤부터 빼요')}
            </div>
            ${lore || empty('아직 로어북이 없어요.')}
            <div class="mj-btns"><span class="sp"></span><button class="mj-btn ghost" data-act="lr-add">+ 로어북</button></div>
            <div class="bg-group">정규식 (답 고치기)</div>
            ${rx || empty('아직 규칙이 없어요.')}
            <div class="mj-btns"><span class="sp"></span><button class="mj-btn ghost" data-act="rx-add">+ 규칙</button></div>
            <div class="mj-sec">시험해 보기</div>
            <div class="mj-form"><textarea data-rxtest rows="3" placeholder="여기 적으면 규칙을 거친 결과가 아래 나와요">${esc(st.rxtest || '')}</textarea></div>
            <div class="bg-log bg-rxout"><div class="tx">${nl(rxRun(R, st.rxtest || ''))}</div></div>`;
    }
    // 시온 설정(minjung/sion.json) 저장: 고친 칸만 (files = 사진 올리기·지우기)
    function bangPromptSave(st, files, extra) {
        if (sionNeedToken()) return Promise.resolve();
        const pd = Object.assign({}, st.pd || {});
        const apply = c => {
            c.prompt = c.prompt || {};
            Object.keys(pd).forEach(k => {
                const v = pd[k].trim();
                if (k[0] === '^') c[k.slice(1)] = JSON.parse(v);   // Lore 칸: 로어북 · 정규식 통째로
                else if (k[0] === '%') (c.ai = c.ai || {})[k.slice(1)] = v;
                else if (k[0] === '#') {   // 기본 모델은 비우지 못함 · 카테고리별(by_*)은 비우면 기본 모델로
                    const list = v.split(/\s*\n\s*/).filter(Boolean), name = k.slice(1);
                    if (list.length) (c.models = c.models || {})[name] = name.startsWith('by_') || name === 'backup' ? list.slice(0, 1) : list;
                    else if ((name.startsWith('by_') || name === 'backup') && c.models) delete c.models[name];
                }
                else if (k[0] === '@') c[k.slice(1)] = /^\d+$/.test(v) ? Number(v) : v;
                else if (k[0] === '!') { const n = k.slice(1); c.notes = c.notes || {}; if (v) c.notes[n] = v; else delete c.notes[n]; }   // 유저 노트: 공통 · 모델별
                else if (k[0] === '~') {   // Status: 시간대 대사 · 기분별 만졌을 때 대사
                    c.status = c.status || {};
                    if (k === '~time') c.status.time = v;
                    else (c.status.touch = c.status.touch || {})[k.slice(7)] = v.split(/\s*\n\s*/).map(x => x.trim()).filter(Boolean);
                }
                else c.prompt[k] = v;
            });
            if (extra) extra(c);
            return c;
        };
        apply(sion.cfg); st.pd = null; st.lore = st.rx = null; WIN.sion.title = contact();
        renderWin('bang'); drawSionBtn();
        return repo.commit('김민정: 시온 설정', files || {}, { [SION_CFG]: { fallback: {}, mutate: apply } })
            .then(() => toast('저장했어요'), e => { mjAlert('저장하지 못했어요.\n' + (e.message || e)); loadSion(true); });
    }
    // 인스타 · 메시지 셀카 참고 사진 (sion.json insta_refs · 프로필 사진과 따로) — insta.py sion_ref
    const IREF_MAX = 6;
    const irefs = () => (sion.cfg && Array.isArray(sion.cfg.insta_refs) ? sion.cfg.insta_refs : []).filter(Boolean);
    async function bangIref(st, del) {
        if (sionNeedToken()) return;
        if (del != null) {
            const p = irefs()[+del]; if (!p || !await mjConfirm('이 참고 사진을 뺄까요?', '빼기')) return;
            const files = {}; if (p.startsWith(IMG_DIR)) files[p] = null;
            return bangPromptSave(st, files, c => { c.insta_refs = (c.insta_refs || []).filter(x => x !== p); if (!c.insta_refs.length) delete c.insta_refs; });
        }
        fileIn.multiple = true;
        fileIn.value = '';
        fileIn.onchange = async () => {
            fileIn.multiple = false;
            const fs = [...(fileIn.files || [])].slice(0, IREF_MAX - irefs().length); if (!fs.length) return;
            try {
                toast('uploading…');
                const files = {}, paths = [];
                for (const f of fs) { const { path, sha } = await uploadImage(f, 'sion', 1024, 'image/jpeg'); files[path] = sha; paths.push(path); }
                bangPromptSave(st, files, c => { c.insta_refs = (c.insta_refs || []).concat(paths).slice(0, IREF_MAX); });
            } catch (e) { mjAlert('사진을 올리지 못했어요.\n' + (e.message || e)); }
        };
        fileIn.click();
    }
    // AI 카테고리 검색 (Prompt 탭): BANG 탭마다 칸 이름 · 내용에서 찾기 → 누르면 그 탭 · 그 칸으로
    const FIND_SEL = 'textarea, input:not([type=checkbox]):not([type=hidden]):not([type=file]), select, .bg-log, .bg-info';
    function bangFields(tab) {
        const box = document.createElement('div');
        box.innerHTML = bangView(Object.assign({}, wins.bang.st, { tab }));
        return [...box.querySelectorAll(FIND_SEL)].map((el, i) => {
            let label = '', val = '';
            const head = from => { let p = from.previousElementSibling; while (p && !p.matches('.mj-sec, .bg-group')) p = p.previousElementSibling; return p ? p.textContent : ''; };
            if (el.matches('.bg-log, .bg-info')) { val = el.textContent; label = el.matches('.bg-info') ? head(el) || '안내' : (el.querySelector('.d') || {}).textContent || ''; }
            else {
                const lb = el.closest('label'), sp = lb && lb.querySelector('span');
                if (sp) label = sp.textContent;
                else label = head(el.closest('.mj-form') || el);
                const det = el.closest('details'); if (det) label = (det.querySelector('summary') || {}).textContent + (label ? ' · ' + label : '');
                val = el.tagName === 'SELECT' ? (el.selectedOptions[0] || {}).textContent || '' : el.tagName === 'TEXTAREA' ? el.value : el.getAttribute('value') || '';
            }
            return { tab, i, label: label.trim(), val: val.replace(/\s+/g, ' ').trim() };
        });
    }
    window.__bangFind = q => {
        q = String(q || '').trim().toLowerCase(); if (!q || !wins.bang || !sion.data || !sion.cfg) return null;
        const out = [];
        WIN.bang.tabs.forEach(tab => bangFields(tab).forEach(f => {
            const inL = f.label.toLowerCase().indexOf(q), inV = f.val.toLowerCase().indexOf(q);
            if (inL < 0 && inV < 0) return;
            const at = inV >= 0 ? inV : 0, from = Math.max(0, at - 24);
            out.push(Object.assign(f, { snip: (from ? '…' : '') + f.val.slice(from, at + q.length + 60) + (f.val.length > at + q.length + 60 ? '…' : ''), hitLabel: inL >= 0 }));
        }));
        return out;
    };
    window.__bangGo = (r, q) => {
        const w = wins.bang; if (!w) return;
        if (w.st.tab !== r.tab) { w.st.tab = r.tab; renderWin('bang'); }
        const body = w.el.querySelector('.mj-win-body'), el = body && body.querySelectorAll(FIND_SEL)[r.i]; if (!el) return;
        const det = el.closest('details'); if (det) det.open = true;
        const box = el.closest('.mj-form, label, .bg-log, .bg-info') || el;
        box.classList.remove('bg-hit'); void box.offsetWidth; box.classList.add('bg-hit');
        setTimeout(() => box.classList.remove('bg-hit'), 2600);
        box.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        // 긴 칸: 찾은 글자가 보이게 칸 안도 내림 (같은 폭 · 글꼴로 앞부분 높이를 재서)
        if (el.tagName === 'TEXTAREA' && q) {
            const at = el.value.toLowerCase().indexOf(String(q).toLowerCase()); if (at < 0) return;
            const cs = getComputedStyle(el), m = document.createElement('div');
            ['font', 'lineHeight', 'letterSpacing', 'padding', 'border', 'boxSizing', 'wordBreak', 'overflowWrap'].forEach(k => { m.style[k] = cs[k]; });
            Object.assign(m.style, { position: 'absolute', visibility: 'hidden', whiteSpace: 'pre-wrap', width: el.clientWidth + 'px', left: '-9999px', top: '0' });
            m.textContent = el.value.slice(0, at) || ' '; document.body.appendChild(m);
            el.scrollTop = Math.max(0, m.scrollHeight - el.clientHeight / 2); m.remove();
        }
    };
    async function bangPhoto(st, del) {
        if (sionNeedToken()) return;
        const old = sion.cfg.photo;
        if (del) {
            if (!old || !await mjConfirm('프로필 사진을 지울까요?', '삭제')) return;
            const files = {}; if (old.startsWith(IMG_DIR)) files[old] = null;
            return bangPromptSave(st, files, c => { delete c.photo; });
        }
        pickFile(async f => {
            try {
                toast('uploading…');
                const { path, sha } = await uploadImage(f, 'sion', 512, 'image/jpeg');
                const files = { [path]: sha }; if (old && old.startsWith(IMG_DIR)) files[old] = null;
                bangPromptSave(st, files, c => { c.photo = path; });
            } catch (e) { mjAlert('사진을 올리지 못했어요.\n' + (e.message || e)); }
        });
    }
    // Memory 의 하루 결산(days) · Log 의 지난 기억(memory_log) 하나 고치기 · 지우기 (저장소 최신본에서 같은 것을 찾아서)
    function bangLogRef(b) {
        if (b.dataset.dk) { const k = b.dataset.dk, d = (sion.data.days || {})[k]; return d && { title: k.replace(/-/g, '.') + ' 하루 결산', text: d.text || '', find: c => (c.days || {})[k] || null, drop: c => { if (c.days) delete c.days[k]; } }; }
        const o = (sion.data.memory_log || [])[+b.dataset.lg]; if (!o) return null;
        const same = x => x.upto === o.upto && x.summary === o.summary;
        return { title: '지난 기억 · ' + (o.upto || '').slice(5).replace('-', '.'), text: o.summary || '', find: c => (c.memory_log || []).find(same) || null, drop: c => { c.memory_log = (c.memory_log || []).filter(x => !same(x)); } };
    }
    async function bangLogEdit(b) {
        const r = bangLogRef(b); if (!r || sionNeedToken()) return;
        const v = await mjEdit(r.title, r.text); if (v == null || v.trim() === r.text.trim()) return;
        const key = b.dataset.dk ? 'text' : 'summary', at = stamp();
        const set = c => { const x = r.find(c); if (x) { x[key] = v.trim(); x.edited = at; } };
        set(sion.data); renderWin('bang');
        sionCommit('시온 기억 고치기', set).then(() => toast('고쳤어요'), e => { mjAlert('저장하지 못했어요.\n' + (e.message || e)); loadSion(true); });
    }
    async function bangLogDel(b) {
        const r = bangLogRef(b); if (!r || sionNeedToken()) return;
        if (!await mjConfirm(r.title + '을(를) 지울까요?', '삭제')) return;
        r.drop(sion.data); renderWin('bang');
        sionCommit('시온 기억 지우기', r.drop).then(() => toast('지웠어요'), e => { mjAlert('지우지 못했어요.\n' + (e.message || e)); loadSion(true); });
    }
    function bangSave(st) {
        if (st.mdraft == null || sionNeedToken()) return;
        const text = st.mdraft.trim(), at = stamp();
        const set = d => { d.memory = Object.assign({}, d.memory || {}, { summary: text, edited: at }); };
        set(sion.data); st.mdraft = null; renderWin('bang');
        sionCommit('시온 기억 고치기', set).then(() => toast('기억을 고쳤어요'), e => { mjAlert('저장하지 못했어요.\n' + (e.message || e)); loadSion(true); });
    }

    /* ---------------- 채팅방 테마 (카톡 .ktheme · 안드로이드 .apk 통째로) ----------------
       넣은 테마는 저장소 minjung/theme/ 에 그림 + theme.json 으로 저장 → 폰·PC 어디서나 같은 테마
       theme.json: { name, kind, colors, img:{bg,profile}, bubbles:{send1,send2,recv1,recv2}, font:{path,name}, opt:{showName,showPic,font} } */
    const THEME_DIR = 'minjung/theme/', THEME_FILE = THEME_DIR + 'theme.json';
    const KT = { data: null, local: {}, opt: { showName: true, showPic: true, font: 'pretendard' } };
    try { const c = JSON.parse(localStorage.getItem('mj_kk_theme') || 'null'); if (c) { KT.data = c; Object.assign(KT.opt, c.opt || {}); } } catch (e) {}
    Object.defineProperty(KT, 'theme', { get: () => KT.data && KT.data.bubbles ? KT.data : null });
    const ktSrc = p => KT.local[p] || repo.url(p);
    const ktPaths = d => { const out = []; if (!d) return out; Object.values(d.img || {}).forEach(p => p && out.push(p)); Object.values(d.bubbles || {}).forEach(b => b && b.path && out.push(b.path)); if (d.font && d.font.path) out.push(d.font.path); return out; };
    function ktCommit(message, files, next) {
        if (sionNeedToken()) return Promise.reject(new Error('토큰이 없어요'));
        KT.data = next; Object.assign(KT.opt, (next && next.opt) || {});
        try { localStorage.setItem('mj_kk_theme', JSON.stringify(next)); } catch (e) {}
        ktApply();
        return repo.commit('김민정: ' + message, files || {}, { [THEME_FILE]: { fallback: {}, mutate: () => next } });
    }
    // 채팅방 설정은 바로 저장하지 않고 화면에만 먼저 (미리보기) → 'Save' 를 눌러야 저장 · 'Cancel' 이면 그 전으로
    //   KT.saved = { data, opt, files, msgs } (바꾸기 전 모습 + 저장할 파일들)
    function ktBegin() { if (!KT.saved) KT.saved = { data: KT.data ? JSON.parse(JSON.stringify(KT.data)) : null, opt: Object.assign({}, KT.opt), files: {}, msgs: [] }; }
    function ktStage(msg, files, next) {
        ktBegin();
        const sv = KT.saved;
        Object.entries(files || {}).forEach(([p, v]) => { if (v === null && typeof sv.files[p] === 'string') delete sv.files[p]; else sv.files[p] = v; });   // 아직 저장 안 한 그림을 지우면 그냥 빼기
        if (!sv.msgs.includes(msg)) sv.msgs.push(msg);
        KT.data = next; Object.assign(KT.opt, (next && next.opt) || {});
        ktApply();
    }
    async function ktSaveDraft() {
        const sv = KT.saved; if (!sv || sionNeedToken()) return;
        KT.saved = null; if (wins.sion) renderWin('sion');
        try {
            if (sv.stk) { if (sion.cfg) sion.cfg.stk_w = sv.stk; try { localStorage.setItem('stk_w', sv.stk); } catch (e) {} await bangPromptSave({}, {}, c => { c.stk_w = sv.stk; }); stkApply(); }
            if (sv.msgs.length) await ktCommit(sv.msgs.join(' · '), sv.files, KT.data);
            toast('저장했어요');
        }
        catch (e) { KT.saved = sv; mjAlert('저장하지 못했어요.\n' + (e.message || e)); if (wins.sion) renderWin('sion'); }
    }
    function ktCancelDraft() {
        const sv = KT.saved; if (!sv) return;
        KT.saved = null; KT.data = sv.data; Object.keys(KT.opt).forEach(k => delete KT.opt[k]); Object.assign(KT.opt, sv.opt);
        ktApply(); stkApply();
    }
    function ktSaveOpt() { ktStage('채팅방 설정', {}, Object.assign({}, KT.data || {}, { opt: Object.assign({}, KT.opt) })); }
    async function ktLoad() {
        try {
            const d = await repo.readJSON(THEME_FILE, null);
            if (d && !KT.saved && JSON.stringify(d) !== JSON.stringify(KT.data)) { KT.data = d; Object.assign(KT.opt, d.opt || {}); try { localStorage.setItem('mj_kk_theme', JSON.stringify(d)); } catch (e) {} ktApply(); }
        } catch (e) { console.warn('theme', e); }
    }
    let jszip = null;
    function loadZip() {
        if (window.JSZip) return Promise.resolve(window.JSZip);
        return jszip || (jszip = new Promise((ok, fail) => {
            const s = document.createElement('script');
            s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
            s.onload = () => ok(window.JSZip); s.onerror = () => { jszip = null; fail(new Error('압축 풀기 도구를 못 불러왔어요')); };
            document.head.appendChild(s);
        }));
    }
    const imgSize = blob => new Promise(ok => { const u = URL.createObjectURL(blob), i = new Image(); i.onload = () => { ok({ w: i.naturalWidth, h: i.naturalHeight }); URL.revokeObjectURL(u); }; i.onerror = () => ok(null); i.src = u; });

    // .ktheme (아이폰): KakaoTalkTheme.css + Images/*@3x.png
    function ktParseCss(text) {
        const out = {};
        text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/([\w-]+)\s*\{([^}]*)\}/g, (m, name, body) => {
            const o = out[name] = {};
            body.split(';').forEach(l => { const i = l.indexOf(':'); if (i > 0) o[l.slice(0, i).trim()] = l.slice(i + 1).trim(); });
        });
        return out;
    }
    async function ktFromKtheme(zip) {
        const cssFile = Object.keys(zip.files).find(n => /KakaoTalkTheme\.css$/i.test(n));
        const css = ktParseCss(await zip.file(cssFile).async('string'));
        const pick = async (name) => {   // 'x.png' → 가장 큰 배율 파일
            if (!name) return null;
            name = name.replace(/['"]/g, '').trim();
            const base = name.replace(/\.png$/i, '');
            for (const [suf, sc] of [['@3x', 3], ['@2x', 2], ['', 1]]) {
                const f = Object.keys(zip.files).find(n => n.toLowerCase().endsWith('/' + (base + suf + '.png').toLowerCase()) || n.toLowerCase() === (base + suf + '.png').toLowerCase());
                if (f) return { blob: new Blob([await zip.file(f).async('uint8array')], { type: 'image/png' }), scale: sc };
            }
            return null;
        };
        const g = (blk, k) => (css[blk] || {})[k];
        const col = (blk, k) => { let v = g(blk, k); if (v && /^[0-9a-f]{6}$/i.test(v)) v = '#' + v; return v && /^#[0-9a-f]{3,8}$/i.test(v) ? v : null; };   // '#' 빠진 것도
        const bubble = async (blk, key, insKey) => {   // 'x.png' 20px 50px  (늘어나는 점: 왼쪽, 위)
            const v = g(blk, key); if (!v) return null;
            const m = /'([^']+)'\s+(\d+)px\s+(\d+)px/.exec(v); if (!m) return null;
            const im = await pick(m[1]); if (!im) return null;
            const sz = await imgSize(im.blob); if (!sz) return null;
            const ins = (g(blk, insKey) || '10px 10px 10px 10px').match(/\d+/g).map(Number);   // top left bottom right
            return { blob: im.blob, scale: im.scale, w: sz.w, h: sz.h, L: +m[2], T: +m[3], pad: { t: ins[0], l: ins[1], b: ins[2], r: ins[3] } };
        };
        const bg = await pick(g('BackgroundStyle-ChatRoom', '-ios-background-image'));
        const prof = await pick((g('DefaultProfileStyle', '-ios-profile-images') || '').split(',')[0]);
        return {
            kind: 'ktheme', name: (g('ManifestStyle', '-kakaotalk-theme-name') || '').replace(/['"]/g, '') || '카톡 테마',
            colors: {
                bg: col('BackgroundStyle-ChatRoom', 'background-color'), head: col('HeaderStyle-Main', '-ios-text-color'),
                sendText: col('MessageCellStyle-Send', '-ios-text-color'), recvText: col('MessageCellStyle-Receive', '-ios-text-color'),
                input: col('InputBarStyle-Chat', 'background-color'), sendBtn: col('InputBarStyle-Chat', '-ios-send-normal-background-color'),
                sendBtnFg: col('InputBarStyle-Chat', '-ios-send-normal-foreground-color'), btn: col('InputBarStyle-Chat', '-ios-button-normal-background-color'),
                btnFg: col('InputBarStyle-Chat', '-ios-button-normal-foreground-color'), sub: col('MainViewStyle-Primary', '-ios-description-text-color'),
                btnAlpha: parseFloat(g('InputBarStyle-Chat', '-ios-button-normal-background-alpha')) >= 0 ? parseFloat(g('InputBarStyle-Chat', '-ios-button-normal-background-alpha')) : null,   // 입력창 왼쪽 버튼 배경 투명도
                inputText: col('InputBarStyle-Chat', '-ios-button-text-color')   // 입력창 글자색
            },
            img: { bg: bg && bg.blob, profile: prof && prof.blob },
            bubbles: {
                send1: await bubble('MessageCellStyle-Send', '-ios-background-image', '-ios-title-edgeinsets'),
                send2: await bubble('MessageCellStyle-Send', '-ios-group-background-image', '-ios-group-title-edgeinsets'),
                recv1: await bubble('MessageCellStyle-Receive', '-ios-background-image', '-ios-title-edgeinsets'),
                recv2: await bubble('MessageCellStyle-Receive', '-ios-group-background-image', '-ios-group-title-edgeinsets')
            }
        };
    }
    // .apk (안드로이드): res/drawable-*/ 의 그림 + 9-patch(npTc) 늘어나는 정보. 색은 그림에서 뽑음
    function ninePatch(u8) {   // 컴파일된 .9.png 의 npTc 조각 읽기
        const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
        for (let p = 8; p + 8 < u8.length;) {
            const len = dv.getUint32(p), type = String.fromCharCode(u8[p + 4], u8[p + 5], u8[p + 6], u8[p + 7]);
            if (type === 'npTc') {
                const d = p + 8, nx = u8[d + 1], ny = u8[d + 2];
                const pad = { l: dv.getInt32(d + 12), r: dv.getInt32(d + 16), t: dv.getInt32(d + 20), b: dv.getInt32(d + 24) };
                const xs = [], ys = []; let q = d + 32;
                for (let i = 0; i < nx; i++, q += 4) xs.push(dv.getInt32(q));
                for (let i = 0; i < ny; i++, q += 4) ys.push(dv.getInt32(q));
                return { x0: xs[0] || 0, x1: xs[1] || 1, y0: ys[0] || 0, y1: ys[1] || 1, pad };
            }
            p += 12 + len;
        }
        return null;
    }
    async function avgColor(blob, fx, fy) {   // 그림의 한 점(비율) 색
        const u = URL.createObjectURL(blob), i = new Image();
        await new Promise(ok => { i.onload = ok; i.onerror = ok; i.src = u; });
        const c = document.createElement('canvas'); c.width = c.height = 1;
        try { c.getContext('2d').drawImage(i, Math.floor(i.naturalWidth * fx), Math.floor(i.naturalHeight * fy), 1, 1, 0, 0, 1, 1); } catch (e) {}
        URL.revokeObjectURL(u);
        const d = c.getContext('2d').getImageData(0, 0, 1, 1).data;
        return '#' + [d[0], d[1], d[2]].map(x => x.toString(16).padStart(2, '0')).join('');
    }
    const lum = hex => { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
    async function ktFromApk(zip) {
        const files = Object.keys(zip.files).filter(n => /^res\/drawable[^/]*\/.+\.png$/i.test(n));
        const rank = n => /xxxhdpi/.test(n) ? 4 : /xxhdpi/.test(n) ? 3 : /xhdpi/.test(n) ? 2 : /hdpi/.test(n) ? 1.5 : 1;
        const find = re => files.filter(n => re.test(n.split('/').pop())).sort((a, b) => rank(b) - rank(a))[0];
        const read = async n => n ? new Blob([await zip.file(n).async('uint8array')], { type: 'image/png' }) : null;
        const bubble = async re => {
            const n = find(re); if (!n) return null;
            const u8 = await zip.file(n).async('uint8array'), np = ninePatch(u8), sc = rank(n), blob = new Blob([u8], { type: 'image/png' });
            const sz = await imgSize(blob); if (!sz) return null;
            const s = np || { x0: sz.w / 2, x1: sz.w / 2 + 1, y0: sz.h / 2, y1: sz.h / 2 + 1, pad: { l: 12 * sc, r: 12 * sc, t: 8 * sc, b: 8 * sc } };
            return { blob, scale: sc, w: sz.w, h: sz.h, L: s.x0 / sc, T: s.y0 / sc, R: (sz.w - s.x1) / sc, B: (sz.h - s.y1) / sc,
                pad: { t: s.pad.t / sc, l: s.pad.l / sc, b: s.pad.b / sc, r: s.pad.r / sc } };
        };
        const b = {
            send1: await bubble(/chatroom.*bubble.*(me|send).*0?1.*\.png$/i), send2: await bubble(/chatroom.*bubble.*(me|send).*0?2.*\.png$/i),
            recv1: await bubble(/chatroom.*bubble.*(you|receive).*0?1.*\.png$/i), recv2: await bubble(/chatroom.*bubble.*(you|receive).*0?2.*\.png$/i)
        };
        const bg = await read(find(/chatroom.*background.*\.png$/i) || find(/background.*image.*\.png$/i));
        const prof = await read(find(/profile.*0?1.*\.png$/i));
        const colors = {};
        if (bg) colors.bg = await avgColor(bg, .5, .5);
        if (b.send1) { const c = await avgColor(b.send1.blob, (b.send1.L + 2) / (b.send1.w / b.send1.scale), (b.send1.T + 2) / (b.send1.h / b.send1.scale)); colors.sendText = lum(c) > .6 ? '#3a3235' : '#ffffff'; colors.sendBtn = c; }
        if (b.recv1) { const c = await avgColor(b.recv1.blob, (b.recv1.L + 2) / (b.recv1.w / b.recv1.scale), (b.recv1.T + 2) / (b.recv1.h / b.recv1.scale)); colors.recvText = lum(c) > .6 ? '#3a3235' : '#ffffff'; }
        if (colors.bg) colors.head = lum(colors.bg) > .6 ? '#3a3235' : '#ffffff';
        return { kind: 'apk', name: '안드로이드 테마', colors, img: { bg, profile: prof }, bubbles: b };
    }
    // 테마 파일 → 그림은 저장소에 미리 올리고(dir 아래) theme 모양 + 올린 파일 + 화면용 주소를 돌려줌 (저장은 따로)
    async function ktBuild(file, dir) {
        const Z = await loadZip();
        const zip = await Z.loadAsync(file);
        const names = Object.keys(zip.files);
        let th;
        if (names.some(n => /KakaoTalkTheme\.css$/i.test(n))) th = await ktFromKtheme(zip);
        else if (names.some(n => /^res\/drawable/i.test(n))) th = await ktFromApk(zip);
        else throw new Error('카톡 테마 파일(.ktheme · .apk)이 아니에요');
        const files = {}, local = {}, stamp36 = Date.now().toString(36);
        const put = async (blob, name) => {
            const p = dir + stamp36 + '-' + name + '.png';
            files[p] = await repo.putBlob(new Uint8Array(await blob.arrayBuffer()));
            local[p] = URL.createObjectURL(blob);
            return p;
        };
        const next = { name: th.name, kind: th.kind, colors: th.colors, img: {}, bubbles: {} };
        for (const k of ['bg', 'profile']) if (th.img[k]) next.img[k] = await put(th.img[k], k);
        for (const k of ['send1', 'send2', 'recv1', 'recv2']) {
            const b = th.bubbles[k]; if (!b) continue;
            const o = Object.assign({}, b); delete o.blob; o.path = await put(b.blob, k);
            next.bubbles[k] = o;
        }
        return { next, files, local };
    }
    // 기본 테마 (저장소 category/minjung/themes/ 에 넣어 둔 카톡 테마 파일) — 고르면 파일을 넣은 것처럼
    const KT_PRESETS = [['angel', '엔젤 통통 토끼', 'category/minjung/themes/angel-rabbit.ktheme'], ['cake', '딸기 케이크 냠냠 토낑이', 'category/minjung/themes/cake-rabbit.ktheme']];
    async function ktPresetFile(id) {
        const p = KT_PRESETS.find(x => x[0] === id); if (!p) throw new Error('없는 기본 테마예요');
        const r = await fetch(p[2], { cache: 'no-store' }); if (!r.ok) throw new Error('기본 테마 파일을 받지 못했어요 (' + r.status + ')');
        return new File([await r.blob()], p[1] + '.ktheme', { type: 'application/zip' });
    }
    async function ktImport(file) {
        const Z = await loadZip();
        const zip = await Z.loadAsync(file);
        const names = Object.keys(zip.files);
        let th;
        if (names.some(n => /KakaoTalkTheme\.css$/i.test(n))) th = await ktFromKtheme(zip);
        else if (names.some(n => /^res\/drawable/i.test(n))) th = await ktFromApk(zip);
        else throw new Error('카톡 테마 파일(.ktheme · .apk)이 아니에요');
        // 그림을 저장소에 올리고 theme.json 엔 경로만
        const files = {}, stamp36 = Date.now().toString(36);
        const put = async (blob, name) => {
            const p = THEME_DIR + stamp36 + '-' + name + '.png';
            files[p] = await repo.putBlob(new Uint8Array(await blob.arrayBuffer()));
            KT.local[p] = URL.createObjectURL(blob);
            return p;
        };
        const next = { name: th.name, kind: th.kind, colors: th.colors, img: {}, bubbles: {}, font: KT.data && KT.data.font, opt: Object.assign({}, KT.opt) };
        for (const k of ['bg', 'profile']) if (th.img[k]) next.img[k] = await put(th.img[k], k);
        for (const k of ['send1', 'send2', 'recv1', 'recv2']) {
            const b = th.bubbles[k]; if (!b) continue;
            const o = Object.assign({}, b); delete o.blob; o.path = await put(b.blob, k);
            next.bubbles[k] = o;
        }
        ktPaths(KT.data).forEach(p => { if (!files[p] && !(next.font && next.font.path === p)) files[p] = null; });   // 예전 테마 그림 지우기
        ktStage('채팅방 테마 ' + th.name, files, next);
        return th;
    }
    async function ktReset() {
        const files = {}; ktPaths(KT.data).forEach(p => { if (!(KT.data.font && KT.data.font.path === p)) files[p] = null; });
        ktStage('채팅방 테마 기본으로', files, { font: KT.data && KT.data.font, opt: Object.assign({}, KT.opt) });
    }
    async function ktFont(f) {
        ktBegin();
        const ext = (/\.(ttf|otf|woff2?)$/i.exec(f.name) || [, 'ttf'])[1].toLowerCase();
        const p = THEME_DIR + Date.now().toString(36) + '-font.' + ext, files = {};
        files[p] = await repo.putBlob(new Uint8Array(await f.arrayBuffer()));
        KT.local[p] = URL.createObjectURL(f);
        if (KT.data && KT.data.font && KT.data.font.path) files[KT.data.font.path] = null;
        KT.opt.font = 'mine';
        ktStage('채팅방 글꼴', files, Object.assign({}, KT.data || {}, { font: { path: p, name: f.name }, opt: Object.assign({}, KT.opt) }));
    }
    // 입력창 색 (카톡 테마 InputBarStyle-Chat): 배경 · 글자 · 왼쪽 버튼(배경은 투명도 같이) · 보내기 버튼
    //   예전에 넣은 테마는 투명도가 없어서 검정·흰 버튼 배경이면 아주 옅게
    function ktInputColors(c) {
        c = c || {};
        const rgba = (hex, a) => { const h = hex.replace('#', ''), f = h.length === 3 ? h.split('').map(x => x + x).join('') : h.slice(0, 6), n = parseInt(f, 16); return `rgba(${n >> 16}, ${n >> 8 & 255}, ${n & 255}, ${a})`; };
        const a = c.btnAlpha != null ? c.btnAlpha : /^#(000|000000|fff|ffffff)$/i.test(c.btn || '') ? .05 : 1;
        return { input: c.input || '#ffffff', text: c.inputText || c.head || '#3a3235', btn: c.btn ? rgba(c.btn, a) : 'rgba(0, 0, 0, .05)', btnFg: c.btnFg || c.head || '#3a3235',
            send: c.sendBtn || '#f3b3c5', sendFg: c.sendBtnFg || '#ffffff' };
    }
    // 테마 → CSS (말풍선은 이미지를 늘려 쓰는 border-image, 첫 말풍선은 01 · 이어지는 말풍선은 02)
    async function ktApply() {
        // 사진 푸는 일꾼이 없으면 테마 그림·글꼴을 화면에서 직접 풀어 둠 (안 그러면 말풍선·프로필이 다 빠짐)
        const tp = ktPaths(KT.data).filter(p => !KT.local[p]);
        // 일꾼이 붙어 있어도 키를 못 읽으면(423) 그림이 안 나와서, 하나 먼저 불러 봄
        // (응답은 왔는데 아직 잠긴 그대로면 — 아이패드 사파리 — 일꾼이 못 푼 것)
        const swOk = () => fetch(repo.url(tp[0]), { cache: 'no-store' }).then(async r => r.ok && !(window.vault && window.vault.isSealed(new Uint8Array(await r.arrayBuffer())))).catch(() => false);
        const needPage = tp.length && (!swOn() || !(await swOk()));
        if (needPage) {
            await Promise.resolve(window.vault && window.vault.ready).catch(() => {});
            await Promise.all(tp.map(p => pageOpenImg(p).then(u => { KT.local[p] = u; }).catch(e => console.warn('theme img', p, e))));
        }
        const url = p => ktSrc(p);
        const th = KT.theme, font = KT.data && KT.data.font;
        let css = '';
        if (font && font.path && KT.opt.font === 'mine') css += `@font-face { font-family: 'KKMine'; src: url(${url(font.path)}); font-display: swap; }\n`;
        const fam = { pretendard: "'Pretendard Variable', Pretendard", system: '-apple-system, BlinkMacSystemFont, system-ui', galmuri: "'Galmuri11'", mine: "'KKMine'" }[KT.opt.font] || "'Pretendard Variable', Pretendard";
        css += `:root { --chat-font: ${fam}, -apple-system, sans-serif; } .mj-win-sion { --kk-font: var(--chat-font); }\n`;
        if (KT.opt.size === 's' || KT.opt.size === 'l') css += `.mj-win-sion .sn-b, .kk-preview .sn-b { font-size: ${KT.opt.size === 's' ? 12 : 15.5}px !important; }\n`;   // 글씨 크기 (대화와 같게)   // 메시지 화면 전체(메뉴 · 설정 · 팝업)도 이 글꼴 (chat-ui.css)
        if (th) {
            const c = th.colors || {}, S = '.mj-win-sion.kk-themed';
            const ic = ktInputColors(c);
            css += `${S} { --mj-paper: ${c.bg || '#fbf7fa'}; --kk-bg: ${c.bg || '#fbf7fa'}; --kk-head: ${c.head || '#3a3235'}; --kk-input: ${ic.input}; --kk-input-fg: ${ic.text};
                --kk-send: ${ic.send}; --kk-send-fg: ${ic.sendFg}; --kk-btn: ${ic.btn}; --kk-btn-fg: ${ic.btnFg};
                --kk-sub: ${c.sub || c.head || '#8f8188'}; --mj-ink: ${c.head || '#3a3235'}; --mj-sub: ${c.sub || c.head || '#8f8188'}; --mj-line: rgba(0,0,0,.08); --mj-card: #ffffff; color-scheme: light; }\n`;
            css += `${S} { background: var(--kk-bg)${th.img && th.img.bg ? ` url(${url(th.img.bg)}) top center / cover no-repeat` : ''}; }
                ${S} .kk-head, ${S} .mj-win-body, ${S} .sn-bar { background: transparent; }
                ${S} .sn-row .sn-b::before, ${S} .sn-row .sn-b::after { display: none; }\n`;
            const bub = (sel, b, color) => {
                if (!b) return '';
                const R = b.R != null ? b.R : b.w / b.scale - b.L - 1, B = b.B != null ? b.B : b.h / b.scale - b.T - 1;
                const sl = [b.T * b.scale, R * b.scale, B * b.scale, b.L * b.scale].map(Math.round).join(' ');
                return `${S} ${sel} { --bub: transparent; background: none; border-style: solid; border-width: 0; border-image: url(${url(b.path)}) ${sl} fill / ${b.T}px ${R}px ${B}px ${b.L}px stretch;
                    padding: ${b.pad.t}px ${b.pad.r}px ${b.pad.b}px ${b.pad.l}px; min-width: ${Math.ceil(b.L + R + 1)}px; min-height: ${Math.ceil(b.T + B + 1)}px; max-width: min(82%, calc(100% - 58px)); box-sizing: border-box; color: ${color}; text-shadow: none; border-radius: 0; }
                    ${S} ${sel}::before, ${S} ${sel}::after { display: none; }\n`;
            };
            const bb = th.bubbles || {};
            css += bub('.sn-row.me .sn-b:not(.sn-photo):not(.sn-callb)', bb.send2 || bb.send1, c.sendText || '#3a3235');
            css += bub('.sn-row.me.first .sn-b:not(.sn-photo):not(.sn-callb)', bb.send1, c.sendText || '#3a3235');
            css += bub('.sn-row.you .sn-b:not(.sn-photo):not(.sn-callb):not(.sn-typing)', bb.recv2 || bb.recv1, c.recvText || '#3a3235');
            css += bub('.sn-row.you.first .sn-b:not(.sn-photo):not(.sn-callb):not(.sn-typing)', bb.recv1, c.recvText || '#3a3235');
            KT.profileUrl = th.img && th.img.profile ? url(th.img.profile) : null;
        } else KT.profileUrl = null;
        let el = document.getElementById('kk-theme-css');
        if (!el) { el = document.createElement('style'); el.id = 'kk-theme-css'; document.head.appendChild(el); }
        el.textContent = css;
        if (wins.sion) renderWin('sion');
    }
    ktApply(); const ktReady = ktLoad();
    if (EMBED === 'sion') (async () => {   // 메시지: 새 기록 · 채팅방 테마 · 글꼴 · 그림까지 다 놓인 뒤 로딩 화면 걷기
        const nap = ms => new Promise(r => setTimeout(r, ms));
        await Promise.race([Promise.all([sionFirstP, ktReady.catch(() => {})]), nap(6000)]);
        for (let i = 0; i < 60 && !wins.sion; i++) await nap(50);
        // 이모티콘 전부 · 최근 메시지 사진 · 시온 프사를 로딩 화면 동안 미리 (들어가서 ? 그림 · 늦게 뜨는 그림 없게)
        await preload(emoList().map(e => e.img).concat(((sion.data && sion.data.chat) || []).slice(-60).map(r => r.img), [sion.cfg && sion.cfg.call_photo]));
        if (wins.sion && !wins.sion.el.contains(document.activeElement)) renderWin('sion');
        await settle(wins.sion && wins.sion.el);
        pageReady();
    })();
    // 상대 프사: 전화 프로필 사진 > 테마 기본 프사 > 이모티콘
    const kkAvatar = () => sion.cfg && sion.cfg.call_photo ? imgTag(sion.cfg.call_photo, '') : KT.profileUrl ? `<img src="${KT.profileUrl}" alt="">` : `<span class="kk-emoji">${esc((sion.cfg && sion.cfg.call_emoji) || '🐱')}</span>`;
    function pickAny(accept, cb) {
        const i = document.createElement('input'); i.type = 'file'; i.accept = accept;
        i.onchange = () => { const f = i.files && i.files[0]; if (f) cb(f); };
        i.click();
    }
    // 채팅 이모티콘 크기 (설정 → 이모티콘 크기 · 메시지와 Status 대화 같이 · sion.json stk_w 로 모든 기기)
    function stkW() { if (typeof KT !== 'undefined' && KT.saved && KT.saved.stk) return KT.saved.stk; let v = +((sion && sion.cfg && sion.cfg.stk_w) || 0); if (!v) try { v = +localStorage.getItem('stk_w') || 150; } catch (e) { v = 150; } return Math.max(90, Math.min(220, v)); }
    function stkApply() { document.documentElement.style.setProperty('--stk-w', stkW() + 'px'); }
    stkApply();
    // 설정의 이모티콘 크기: 밀면 미리보기만 → 저장을 눌러야 저장 (모든 기기)
    document.addEventListener('input', e => {
        if (!e.target.matches || !e.target.matches('.kk-stk')) return;
        ktBegin(); KT.saved.stk = +e.target.value;
        document.documentElement.style.setProperty('--stk-w', e.target.value + 'px'); const b = e.target.parentNode.querySelector('b'); if (b) b.textContent = e.target.value;
    });
    document.addEventListener('change', e => { if (e.target.matches && e.target.matches('.kk-stk') && wins.sion) renderWin('sion'); });
    // 소리 크기 (0~100 · 채팅방 설정 · 모든 기기) · 유리 슬라이더: 네모 손잡이를 누르면 살짝 커지며 유리처럼
    const VOL_DEF = { sfxVol: 70, ringVol: 70 };
    const volOf = k => { const v = Number(KT.opt[k]); return Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : VOL_DEF[k]; };
    const VOL_LO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9h3.4L13 5v14l-4.6-4H5z" fill="currentColor"/></svg>';
    const VOL_HI = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 9h3.4L10.5 5v14l-4.6-4H2.5z" fill="currentColor"/><path d="M13.6 9.6a3.4 3.4 0 0 1 0 4.8M16.3 7.4a6.6 6.6 0 0 1 0 9.2M19 5.2a9.8 9.8 0 0 1 0 13.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
    const volRow = (k, label, sub) => `<div class="gl-row"><div class="gl-lb"><span>${label}</span><small>${sub}</small><b data-volv="${k}">${volOf(k)}</b></div>
        <div class="gl-line">${VOL_LO}<div class="gl-sl" data-vol="${k}" role="slider" tabindex="0" aria-label="${label} 크기" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${volOf(k)}" style="--v:${volOf(k)}"><i class="gl-tr"><i class="gl-fill"></i></i><b class="gl-th"></b></div>${VOL_HI}</div></div>`;
    function volSet(sl, v, done) {
        const k = sl.dataset.vol; v = Math.round(Math.min(100, Math.max(0, v)));
        KT.opt[k] = v; sl.style.setProperty('--v', v); sl.setAttribute('aria-valuenow', v);
        const lb = sl.closest('.kk-vols') && sl.closest('.kk-vols').querySelector(`[data-volv="${k}"]`); if (lb) lb.textContent = v;
        if (k === 'ringVol' && RB.gain && RB.ctx) RB.gain.gain.setTargetAtTime(0.8 * v / 100, RB.ctx.currentTime, 0.05);
        if (done) { ktSaveOpt(); if (k === 'sfxVol') { sfxPrime(); sfxPlay('love', 0.7); } const h = document.querySelector('.kk-hint'); if (h) h.textContent = '미리보기예요 · 저장을 눌러야 바뀌어요'; document.querySelectorAll('[data-act=kk-save],[data-act=kk-dcancel]').forEach(b => { b.disabled = false; }); }
    }
    document.addEventListener('pointerdown', e => {
        const sl = e.target.closest && e.target.closest('.gl-sl'); if (!sl) return;
        e.preventDefault();
        const at = ev => { const r = sl.getBoundingClientRect(); return (ev.clientX - r.left - 18) / Math.max(1, r.width - 36) * 100; };
        sl.classList.add('grab'); try { sl.setPointerCapture(e.pointerId); } catch (er) {}
        volSet(sl, at(e));
        const mv = ev => volSet(sl, at(ev));
        const up = ev => { sl.classList.remove('grab'); sl.removeEventListener('pointermove', mv); sl.removeEventListener('pointerup', up); sl.removeEventListener('pointercancel', up); volSet(sl, at(ev), true); };
        sl.addEventListener('pointermove', mv); sl.addEventListener('pointerup', up); sl.addEventListener('pointercancel', up);
    });
    document.addEventListener('keydown', e => { const sl = e.target.closest && e.target.closest('.gl-sl'); if (!sl) return; const d = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5 }[e.key]; if (d == null) return; e.preventDefault(); volSet(sl, volOf(sl.dataset.vol) + d, true); });
    function ktSettingsView() {
        const th = KT.theme, o = KT.opt;
        const sw = (k, on, label) => `<label class="kk-opt"><span>${label}</span><button class="kk-sw${on ? ' on' : ''}" data-act="kk-opt" data-v="${k}"><i></i></button></label>`;
        const fonts = [['pretendard', 'Pretendard'], ['system', '시스템'], ['galmuri', '갈무리'], ['mine', '내 글꼴']];
        const you = o.showPic || o.showName, row = (me, first, tail, text) => `<div class="sn-row ${me ? 'me' : 'you'}${tail ? ' tail' : ''}${first ? ' first' : ''}${!me && you ? ' kk-p' + (o.showPic ? ' pic' : '') : ''}">
                ${!me && you && first && o.showPic ? `<span class="kk-av">${kkAvatar()}</span>` : ''}${!me && you && first && o.showName ? `<span class="kk-nm">${esc(contact())}</span>` : ''}<div class="sn-b">${text}</div></div>`;
        const bg = th && th.img && th.img.bg ? ` style="background: url(${ktSrc(th.img.bg)}) center / cover"` : '';
        return `<div class="kk-set">
            <div class="kk-sec">메시지 모델</div>
            <div class="kk-modelrow">${(m => modelSel('by_chat', m, m ? null : [['', '모델 고르기']], 'kk-model'))(effModel({}, 'chat'))}</div>
            <div class="kk-sec">미리보기${KT.saved ? ' <em>· 아직 저장 안 됨</em>' : ''}</div>
            <div class="kk-preview"${bg}><div class="sn-when"><b>오늘</b> 오후 8:41</div>
                ${row(false, true, false, '여보, 뭐 해요?')}${row(false, false, true, '…보고 싶어서.')}
                ${row(true, true, false, '나도 보고 싶었어')}${row(true, false, true, '금방 갈게 ♡')}</div>
            <div class="kk-sec">글꼴</div>
            <div class="kk-card kk-fonts">${fonts.map(([k, l]) => `<button class="${o.font === k ? 'on' : ''}" data-act="kk-font" data-v="${k}">${l}</button>`).join('')}
                <small>${o.font === 'mine' ? '' : '‘내 글꼴’을 누르면 글꼴 파일(.ttf · .otf · .woff)을 넣을 수 있어요'}</small></div>
            <div class="kk-sec">글씨 크기</div>
            <div class="kk-card kk-fonts">${[['s', '작게'], ['m', '보통'], ['l', '크게']].map(([k, l]) => `<button class="${(o.size || 'm') === k ? 'on' : ''}" data-act="kk-size" data-v="${k}">${l}</button>`).join('')}</div>
            <div class="kk-sec">이모티콘 크기</div>
            <div class="kk-card"><label class="kk-opt kk-stkw"><span>작게</span><input type="range" class="kk-stk" min="90" max="220" step="5" value="${stkW()}" aria-label="이모티콘 크기"><span>크게</span><b>${stkW()}</b></label><small>메시지 · 대화 같이 · 모든 기기</small></div>
            <div class="kk-sec">소리</div>
            <div class="kk-card kk-vols">${volRow('sfxVol', '효과음', '러브 메시지 · 통화 끊김')}${volRow('ringVol', '연결음 · 벨소리', '전화 걸 때 · 올 때')}</div>
            <div class="kk-sec">대화 상대</div>
            <div class="kk-card">
                <label class="kk-opt"><span>이름</span><button class="mj-link" data-act="kk-name">${esc(contact())}</button></label>
                ${sw('showName', o.showName, '이름 보이기')}
                ${sw('showPic', o.showPic, '프사 보이기')}
                <label class="kk-opt"><span>프사 · 전화 화면</span><button class="mj-link" data-act="call-edit">편집</button></label>
            </div>
            <div class="kk-sec">테마</div>
            <div class="kk-card"><b>${th ? esc(th.name) : '기본 (블랙·핑크)'}</b><small>${th ? (th.kind === 'apk' ? '안드로이드 테마' : '카톡 테마') + ' · 모든 기기에 같이 적용' : '카톡 테마 파일을 넣으면 통째로 바뀌어요'}</small>
                <div class="kk-btns"><button class="mj-btn" data-act="kk-theme">테마 파일 넣기</button>${th ? '<button class="mj-btn ghost" data-act="kk-theme-del">기본으로</button>' : ''}</div>
                <small>기본 테마</small><div class="kk-btns">${KT_PRESETS.map(([id, l]) => `<button class="mj-btn ghost${th && th.name && th.name.startsWith(l) ? ' on' : ''}" data-act="kk-preset" data-v="${id}">${esc(l)}</button>`).join('')}</div></div>
            <div class="kk-sec">X 비번 맡기기</div>
            <div class="kk-card"><label class="kk-opt"><span>${xlOn() ? `시온이 맡고 있어요 🔒 · ${xlAccs(xlState()).length}개` : '시온한테 맡기기'}</span><button class="mj-link" data-act="kk-xlock">열기</button></label></div>
            <p class="kk-hint">${KT.saved ? '미리보기예요 · 저장을 눌러야 바뀌어요' : '카톡 테마 파일(.ktheme · .apk)도 넣을 수 있어요'}</p>
            <div class="kk-foot"><button class="mj-btn ghost" data-act="kk-dcancel"${KT.saved ? '' : ' disabled'}>취소</button><button class="mj-btn" data-act="kk-save"${KT.saved ? '' : ' disabled'}>저장</button></div>
        </div>`;
    }
    // 전화 프로필 편집: 이모티콘 / 사진, 걸려 올 때 배경
    function callEditView() {
        const c0 = sion.cfg || {}, ced = (wins.sion && wins.sion.st.ced) || null;
        // 초안(저장 전)이 있으면 그걸로 보여 줌: 사진은 고른 그림 바로, 지운 건 없는 것처럼
        const c = Object.assign({}, c0);
        if (ced) ['call_photo', 'ring_bg'].forEach(k => { if (ced[k] === null) delete c[k]; else if (ced[k]) c[k] = ced[k + '_url']; });
        if (ced && ced.call_emoji) c.call_emoji = ced.call_emoji;
        const av = ced && ced.call_photo ? `<img src="${ced.call_photo_url}" alt="">` : ced && ced.call_photo === null ? (KT.profileUrl ? `<img src="${KT.profileUrl}" alt="">` : `<span class="kk-emoji">${esc(c.call_emoji || '🐱')}</span>`) : kkAvatar();
        const ring = ced && ced.ring_bg ? `<img src="${ced.ring_bg_url}" alt="">` : c.ring_bg ? imgTag(c.ring_bg, '') : '<span>기본 배경</span>';
        return `<div class="kk-set">
            ${ced ? `<div class="kk-savebar"><span>바꾼 게 있어요</span><button class="mj-btn ghost" data-act="ce-cancel">Cancel</button><button class="mj-btn" data-act="ce-save">Save</button></div>` : ''}
            <div class="kk-contact"><div class="kk-bigav">${av}</div></div>
            <div class="kk-sec">프사</div>
            <div class="kk-card">
                <label class="kk-opt"><span>이모티콘</span><input class="kk-emo" data-ce="emoji" value="${esc(c.call_emoji || '🐱')}" maxlength="4"></label>
                <div class="kk-btns"><button class="mj-btn" data-act="ce-photo">${c.call_photo ? '사진 바꾸기' : '사진 넣기'}</button>${c.call_photo ? '<button class="mj-btn ghost" data-act="ce-photo-del">사진 빼기</button>' : ''}<button class="mj-btn ghost" data-act="ce-emoji">이모티콘 저장</button></div>
            </div>
            <div class="kk-sec">전화 올 때 배경</div>
            <div class="kk-card">
                <div class="kk-ringprev">${ring}</div>
                <div class="kk-btns"><button class="mj-btn" data-act="ce-ring">${c.ring_bg ? '배경 바꾸기' : '배경 넣기'}</button>${c.ring_bg ? '<button class="mj-btn ghost" data-act="ce-ring-del">배경 빼기</button>' : ''}</div>
            </div>
        </div>`;
    }
    // sion.json 의 전화 프로필 칸 저장 (사진은 minjung/images/sion/)
    async function callCfgSave(key, file) {
        if (sionNeedToken()) return;
        const old = sion.cfg[key], files = {};
        let val = null;
        if (file) { toast('uploading…'); const up = await uploadImage(file, 'sion', key === 'ring_bg' ? 1280 : 512, 'image/jpeg'); files[up.path] = up.sha; val = up.path; }
        if (old && old.startsWith(IMG_DIR) && old !== val) files[old] = null;
        const set = c => { if (val) c[key] = val; else delete c[key]; return c; };
        set(sion.cfg); sionRefresh();
        repo.commit('김민정: 시온 전화 프로필', files, { [SION_CFG]: { fallback: {}, mutate: set } }).then(() => toast('저장했어요'), e => mjAlert('저장하지 못했어요.\n' + (e.message || e)));
    }

    /* ---------------- 전화 (내 여보♡ 🐱) ----------------
       진짜 음성 통화는 못 해서: 나는 말하기(글자로 바뀜)나 키패드로, 시온은 글자로 + 스피커를 켜면 폰 목소리로 읽어 줌
       통화 한마디마다 GitHub Actions(letter.yml, mode=call)가 시온 대사를 만들어 letters.json calls 에 붙임 (보통 20초~1분) */
    const calls = () => (sion.data && sion.data.calls) || [];
    const callOf = id => calls().find(c => c.id === id);
    const callAvatar = () => kkAvatar();
    const mmss = sec => pad(Math.floor(sec / 60)) + ':' + pad(sec % 60);
    sion.callSpeaker = false; sion.callKeypad = false; sion.spoken = new Set(); sion.missing = new Set();
    function callCommit(msg, fn) { return sionCommit(msg, d => { d.calls = d.calls || []; d.chat = d.chat || []; fn(d); }); }
    function callChat(c, status, dur) {   // 대화창에 남는 통화 기록
        return { id: uid('m'), from: c.dir === 'out' ? 'me' : 'ai', kind: 'call', status, call: c.id, text: dur != null ? mmss(dur) : '', at: stamp() };
    }
    // ring: 내가 건 전화는 시온 첫마디가 만들어질 때까지 '연결 중…' (받는 시간 = 첫 응답까지 걸린 시간). 통화 시간은 받은 뒤부터
    function enterCall(id, ring) {
        openSion('Message');
        const st = wins.sion.st;
        st.view = 'call'; st.callId = id;
        clearInterval(sion.callTimer);
        sion.callRing = !!ring; sion.callStart = Date.now();
        if (ring) ringbackStart(); else ringbackStop();
        sfxLoad('end'); sfxLoad('love'); bgKeepOn();
        sion.callTimer = setInterval(() => {
            if (!wins.sion || wins.sion.st.view !== 'call') { clearInterval(sion.callTimer); ringbackStop(); bgKeepOff(); return; }
            if (!sion.callRing) ringbackStop();
            const t = wins.sion.el.querySelector('.kk-tmr');
            if (t) t.textContent = sion.callRing ? '연결 중…' : mmss(Math.floor((Date.now() - sion.callStart) / 1000));
        }, 1000);
        renderWin('sion');
    }
    const callRinging = () => !!sion.callRing;
    // 연결음: 받을 때까지 끊김 없이 반복 (6초 주기 × 4 를 Web Audio 로 이어 붙임 · 첫 '뚜—' 위치는 파일에서 찾아서 맞춤)
    const RB = { url: new URL('./sound/ringback.mp3?v=2', import.meta.url).href, ctx: null, buf: null, src: null, gain: null, on: false };
    function rbCtx() {
        if (!RB.ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; RB.ctx = new AC(); }
        if (RB.ctx.state === 'suspended') RB.ctx.resume().catch(() => {});
        return RB.ctx;
    }
    async function rbBuf(ctx) {
        if (RB.buf) return RB.buf;
        const ab = await (await fetch(RB.url)).arrayBuffer();
        const b = await new Promise((ok, no) => { const p = ctx.decodeAudioData(ab, ok, no); if (p && p.then) p.then(ok, no); });
        const d = b.getChannelData(0), sr = b.sampleRate, w = Math.round(sr * 0.005);
        let on = 0.6;
        for (let i = 0; i + w < d.length; i += w) { let s = 0; for (let j = i; j < i + w; j++) s += Math.abs(d[j]); if (s / w > 0.03) { on = i / sr; break; } }
        b.__ls = Math.max(0, on - 0.3); b.__le = Math.min(b.duration, b.__ls + 24);
        return (RB.buf = b);
    }
    function ringbackStart() {
        if (RB.on) return; RB.on = true;
        const ctx = rbCtx(); if (!ctx) return;
        try { if (navigator.audioSession && navigator.audioSession.type === 'auto') { navigator.audioSession.type = 'playback'; RB.sess = true; } } catch (e) {}   // 무음 모드여도 들리게
        rbBuf(ctx).then(b => {
            if (!RB.on || RB.src) return;
            const g = ctx.createGain(); g.gain.setValueAtTime(0, ctx.currentTime); g.gain.linearRampToValueAtTime(0.8 * volOf('ringVol') / 100, ctx.currentTime + 0.15);
            const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = b.__ls; s.loopEnd = b.__le;
            s.connect(g).connect(ctx.destination); s.start(0, b.__ls);
            RB.src = s; RB.gain = g;
        }).catch(e => console.warn('ringback', e));
    }
    // 효과음 (통화 끊김 등): 한 번만 재생 · 통화 들어갈 때 미리 받아 둠
    const SFX = { end: new URL('./sound/endcall.mp3?v=2', import.meta.url).href, love: new URL('./sound/love.mp3?v=2', import.meta.url).href }, sfxBuf = {};
    function sfxLoad(k) {
        const ctx = rbCtx(); if (!ctx) return Promise.resolve(null);
        return sfxBuf[k] || (sfxBuf[k] = fetch(SFX[k]).then(r => r.arrayBuffer()).then(ab => new Promise((ok, no) => { const p = ctx.decodeAudioData(ab, ok, no); if (p && p.then) p.then(ok, no); })).catch(e => { delete sfxBuf[k]; console.warn('sfx', e); return null; }));
    }
    // 아이폰은 마이크(말하기)를 쓰고 나면 Web Audio 가 멈춰 있을 때가 있어서: 돌아가면 Web Audio, 아니면 미리 깨워 둔 <audio> 로 바로
    const sfxEl = {};
    function sfxPrime() {   // 누를 때(전화 걸기 · 받기 · 말하기) 불러서 소리를 깨워 둠
        rbCtx();
        Object.keys(SFX).forEach(k => {
            let a = sfxEl[k]; if (!a) { a = sfxEl[k] = new Audio(SFX[k]); a.preload = 'auto'; a.playsInline = true; }
            if (a.__ok) return;
            a.muted = true; const p = a.play(); if (p && p.then) p.then(() => { a.pause(); a.currentTime = 0; a.muted = false; a.__ok = true; }, () => { a.muted = false; });
        });
    }
    // 통화 중 앱을 내려도(백그라운드) 소리가 나게: 거의 안 들리는 소리를 계속 틀어 두면 아이폰이 '재생 중'으로 보고 페이지를 살려 둠
    const KEEP_URL = new URL('./sound/keep.mp3?v=1', import.meta.url).href;
    function bgKeepOn() {
        let a = sion.keepEl; if (!a) { a = sion.keepEl = new Audio(KEEP_URL); a.loop = true; a.playsInline = true; a.preload = 'auto'; }
        const p = a.play();   // audioSession 은 안 바꿈 (말하기 마이크가 같이 돼야 해서) if (p && p.catch) p.catch(() => {});
        try {
            if ('mediaSession' in navigator) {
                navigator.mediaSession.metadata = new MediaMetadata({ title: contact() + '와 통화 중', artist: '보이스톡' });
                ['pause', 'stop'].forEach(k => { try { navigator.mediaSession.setActionHandler(k, () => { const q = a.play(); if (q && q.catch) q.catch(() => {}); }); } catch (e) {} });
            }
        } catch (e) {}
    }
    function bgKeepOff() {
        const a = sion.keepEl; if (a) { try { a.pause(); } catch (e) {} }
        try { if ('mediaSession' in navigator) navigator.mediaSession.metadata = null; } catch (e) {}
    }
    // 앱이 뒤로 가면 Web Audio 는 멈추니까 <audio> 로 (미리 깨워 둔 것)
    function sfxPlay(k, vol = 0.8) {
        vol *= volOf('sfxVol') / 100; if (vol <= 0) return;
        if (document.visibilityState === 'hidden' && sfxEl[k]) { const a = sfxEl[k]; try { a.muted = false; a.volume = Math.min(1, vol); a.currentTime = 0; const p = a.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {} return; }
        const ctx = rbCtx();
        const el = () => { const a = sfxEl[k]; if (!a) return false; try { a.muted = false; a.volume = vol; a.currentTime = 0; const p = a.play(); if (p && p.catch) p.catch(e => console.warn('sfx', e)); return true; } catch (e) { return false; } };
        if (!ctx || ctx.state !== 'running') { if (el()) return; if (!ctx) return; }
        sfxLoad(k).then(b => {
            if (!b) { el(); return; }
            if (ctx.state !== 'running') { el(); return; }
            const g = ctx.createGain(); g.gain.value = vol; const s = ctx.createBufferSource(); s.buffer = b; s.connect(g).connect(ctx.destination); s.start();
        });
    }
    function ringbackStop() {
        RB.on = false;
        const s = RB.src, g = RB.gain, ctx = RB.ctx; RB.src = RB.gain = null;
        if (s && ctx) { try { g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setValueAtTime(g.gain.value, ctx.currentTime); g.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.12); s.stop(ctx.currentTime + 0.15); } catch (e) { try { s.stop(); } catch (e2) {} } }
        if (RB.sess) { RB.sess = false; setTimeout(() => { try { if (!RB.on) navigator.audioSession.type = 'auto'; } catch (e) {} }, 200); }
    }
    // 첫마디가 오면 받은 걸로
    function callPickup(c) {
        if (!sion.callRing || !(c.lines || []).some(l => l.from === 'ai')) return false;
        sion.callRing = false; sion.callStart = Date.now(); ringbackStop();
        renderWin('sion'); callSpeakNew(c);
        return true;
    }
    // 실행이 실패했을 때: 받기 전이면 한 번 더 걸어 보고, 그래도 안 되면 '응답 없음'
    function callRunFailed() {
        const st = wins.sion && wins.sion.st, c = st && st.view === 'call' && callOf(st.callId);
        if (!c) return;
        if (!sion.callRing) return toast('시온 목소리가 끊겼어요 · 다시 말해 줘요');
        if (!c.retried) { c.retried = true; return sionRun('call', '', '', c.id); }
        clearInterval(sion.callTimer); sion.callRing = false; ringbackStop(); sfxPlay('end'); setTimeout(bgKeepOff, 1500);
        c.status = 'noanswer';
        const m = callChat(c, 'noanswer');
        sion.data.chat.push(m);
        callCommit('시온 전화 응답 없음', d => { const x = d.calls.find(y => y.id === c.id); if (x) x.status = 'noanswer'; if (!d.chat.some(y => y.call === c.id)) d.chat.push(m); });
        st.view = 'chat'; st.stick = true; sionRefresh();
        toast('시온이 전화를 못 받았어요 (AI 서버가 바빠요) · 잠시 뒤 다시 걸어 줘요');
    }
    function startCall() {
        if (sionNeedToken() || !sion.data) return;
        sfxPrime();
        const c = { id: uid('k'), dir: 'out', status: 'live', at: stamp(), lines: [] };
        sion.data.calls = calls().concat([c]);
        callCommit('시온에게 전화', d => { if (!d.calls.some(x => x.id === c.id)) d.calls.push(c); });
        enterCall(c.id, true);
        sionRun('call', '', '', c.id);
    }
    function acceptCall(id) {
        const c = callOf(id); if (!c) return;
        sfxPrime();
        c.status = 'live';
        clearTimeout(sion.ringTimer); ringStop();
        callCommit('시온 전화 받기', d => { const x = d.calls.find(y => y.id === id); if (x) x.status = 'live'; });
        enterCall(id);
        sionRun('call', '', '', id);
    }
    function missCall(id, declined) {
        const c = callOf(id); if (!c || c.status === 'missed' || c.status === 'done') return;
        c.status = 'missed';
        clearTimeout(sion.ringTimer); ringStop();
        const m = callChat(c, 'missed');
        sion.data.chat.push(m);
        callCommit(declined ? '시온 전화 거절' : '시온 부재중 전화', d => {
            const x = d.calls.find(y => y.id === id); if (x) x.status = 'missed';
            if (!d.chat.some(y => y.call === id)) d.chat.push(m);
        });
        if (wins.sion && wins.sion.st.view === 'ring') wins.sion.st.view = 'chat';
        sionRefresh(); drawSionBtn();
    }
    // 시온이 먼저 끊었을 때 (서버가 이미 끝 처리 · 통화 기록도 씀): 뚜뚜뚜 → 대화로 → 이어서 메시지
    function callRemoteEnd(c) {
        const st = wins.sion && wins.sion.st;
        if (!st || st.view !== 'call' || st.callId !== c.id || sion.remoteEnded === c.id) return;
        sion.remoteEnded = c.id;
        clearInterval(sion.callTimer); callStopListen(true); ringbackStop(); sfxPlay('end'); setTimeout(bgKeepOff, 1500);
        st.view = 'chat'; st.stick = true;
        sionRefresh(); drawSionBtn();
        toast(contact() + '이 전화를 끊었어요');
        sionRun('aftercall', '', '', c.id);
    }
    function endCall() {
        const st = wins.sion && wins.sion.st, c = st && callOf(st.callId);
        clearInterval(sion.callTimer); callStopListen(true); ringbackStop(); setTimeout(bgKeepOff, 1500);   // 끊김 소리 다 나고
        if (st && st.view === 'call') sfxPlay('end');   // 뚜 뚜 뚜 (통화 끊김)
        if (window.speechSynthesis) speechSynthesis.cancel();
        if (st) st.view = 'chat';
        if (!c) { sionRefresh(); return; }
        if (callRinging()) {   // 받기 전에 끊음 → 취소
            c.status = 'cancelled';
            callCommit('시온 전화 취소', d => { const x = d.calls.find(y => y.id === c.id); if (x) x.status = 'cancelled'; });
            sion.callRing = false; sionRefresh(); return;
        }
        const dur = Math.max(1, Math.floor((Date.now() - (sion.callStart || Date.now())) / 1000));
        c.status = 'done'; c.dur = dur;
        const m = callChat(c, 'done', dur);
        sion.data.chat.push(m);
        callCommit('시온 통화 끝', d => {
            const x = d.calls.find(y => y.id === c.id); if (x) { x.status = 'done'; x.dur = dur; x.end = stamp(); }
            if (!d.chat.some(y => y.call === c.id)) d.chat.push(m);
        }).then(() => sionRun('aftercall', '', '', c.id));   // 끊고 나면 시온이 통화 내용을 이어서 메시지로
        if (st) st.stick = true;
        sionRefresh();
    }
    function callSay(text) {
        const st = wins.sion && wins.sion.st, c = st && callOf(st.callId);
        text = (text || '').trim(); if (!text || !c) return;
        const line = { id: uid('l'), from: 'me', text, at: stamp() };
        (c.lines = c.lines || []).push(line);
        renderWin('sion');
        callCommit('시온과 통화', d => { const x = d.calls.find(y => y.id === c.id); if (x) { x.lines = x.lines || []; if (!x.lines.some(y => y.id === line.id)) x.lines.push(line); } });
        sionRun('call', '', '', c.id);
    }
    function callSendTyped() {
        const i = wins.sion && wins.sion.el.querySelector('[data-call=in]');
        if (!i) return; const v = i.value; i.value = ''; callSay(v);
    }
    // 말하기: 한 번 켜면 통화 내내 계속 들음 (말하기 버튼을 다시 누르거나 끊을 때까지)
    //  말이 멈추고 N초(Talk 탭 '통화 말 기다리기' · 기본 10초) 조용하면 그때까지 들은 말을 보내고 그대로 계속 들음
    //  시온 목소리를 읽어 주는 동안 들린 건 버림 (시온 말이 내 말로 들어가지 않게) · 휴대폰이 듣기를 끝내 버리면 다시 켬
    function callListen() {
        const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SR) { sion.callKeypad = true; renderWin('sion'); return toast('이 기기에선 말하기가 안 돼요 · 키패드로 입력해요'); }
        if (sion.rec || sion.micOn) { callStopListen(); return; }
        if (window.speechSynthesis) speechSynthesis.cancel();
        sion.micOn = true;
        callRecStart(SR);
    }
    // 말하기 순서: 내가 눌러서 켬 → 말이 멈추고 N초면 보냄 → 시온이 생각 · 말하는 동안은 '대기 중' (마이크는 끄지 않고 들리는 걸 버리기만
    //  → 아이폰 '띵' 소리 없이 자연스럽게) → 시온 대답이 끝나면 다시 받아 적음 → 내가 다시 누르면 꺼짐 (그 뒤론 자동으로 안 켜짐)
    //  · 휴대폰이 듣기를 혼자 끊으면: 대기 중이면 대답 끝날 때 새로 켜고, 듣는 중(아직 아무 말 없음)이면 바로 다시 켬
    const callHeld = () => !!(sion.rec && sion.rec.__hold);
    function callRecStart(SR) {
        const quietMs = Math.min(30, Math.max(2, Number(((sion.cfg || {}).ai || {}).call_silence) || 10)) * 1000;
        const r = new SR(); r.lang = 'ko-KR'; r.interimResults = true; r.continuous = true;
        let heard = '', quiet = 0;
        sion.micIdle = false;
        r.__base = 0; r.__len = 0; sion.heard = '';
        const box = () => wins.sion && wins.sion.el.querySelector('.kk-hear');
        const flush = () => {   // 들은 말 보내고 대기 (마이크는 그대로 · 이제부터 들리는 건 버림)
            clearTimeout(quiet);
            const t = heard.trim(); heard = sion.heard = '';
            if (!t) return false;
            r.__hold = true; r.__base = r.__len;
            callSay(t);   // 다시 그림 → 버튼 '대기 중'
            return true;
        };
        r.__flush = flush;
        r.__resume = () => { r.__hold = false; r.__base = r.__len; heard = sion.heard = ''; renderWin('sion'); };
        r.onresult = e => {
            r.__len = e.results.length;
            if (r.__hold) { r.__base = e.results.length; return; }   // 시온 차례 (내 말 · 시온 목소리) → 버림
            if (e.results.length < r.__base) r.__base = 0;   // 아이폰이 결과 목록을 새로 시작함
            let fin = '', interim = '';
            for (let i = r.__base; i < e.results.length; i++) { const t = e.results[i][0].transcript; if (e.results[i].isFinal) fin += t; else interim += t; }
            heard = sion.heard = fin + interim;
            const b = box(); if (b) { b.textContent = heard || '듣고 있어요…'; const kl = b.parentNode; if (kl && kl.scrollHeight - kl.scrollTop - kl.clientHeight < 80) kl.scrollTop = kl.scrollHeight; }
            clearTimeout(quiet); if (heard.trim()) quiet = setTimeout(() => { if (sion.rec === r && !r.__hold) flush(); }, quietMs);
        };
        r.onerror = e => { if (e && /not-allowed|service-not-allowed/.test(e.error || '')) { sion.micOn = false; if (sion.rec === r) { sion.rec = null; renderWin('sion'); } toast('마이크를 쓸 수 없어요'); } };
        r.onend = () => {
            clearTimeout(quiet);
            if (sion.rec !== r) return;   // 내가 끈 것
            sion.rec = null;
            if (!r.__hold && heard.trim()) { const t = heard.trim(); heard = sion.heard = ''; callSay(t); return; }   // 듣던 말은 보내고 대기 (대답 끝나면 새로 켬)
            const st = wins.sion && wins.sion.st;
            // 아무 말 없이 조용해서 휴대폰이 끊음 → 바로 다시 켜지 않음 (다시 켜면 아이폰 '띠릭') · '쉬는 중' → 누르면 다시 듣기
            if (!r.__hold && sion.micOn && st && st.view === 'call' && !sion.wait.call) sion.micIdle = true;
            renderWin('sion');
        };
        sion.rec = r;
        try { r.start(); } catch (e) { sion.rec = null; sion.micOn = false; }
        renderWin('sion');
    }
    // 시온 말이 끝났을 때: 대기 중이면 다시 받아 적기 (마이크가 살아 있으면 소리 없이 · 꺼졌으면 새로 켬)
    function callMicResume() {
        const st = wins.sion && wins.sion.st, SR = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!sion.micOn || !st || st.view !== 'call') return;
        if (sion.rec && sion.rec.__hold) return sion.rec.__resume();
        if (!sion.rec) { sion.micIdle = true; renderWin('sion'); }   // 마이크가 꺼져 있으면 새로 켜지 않음 (켜면 아이폰 소리) → '눌러서 말하기'
    }
    // 끄기 (말하기 버튼 다시 · 통화 끝): 들은 말이 남아 있으면 보내고 끔
    function callStopListen(drop) {
        const was = sion.micOn; sion.micOn = false; sion.micIdle = false;
        const r = sion.rec; if (!r) { if (was) renderWin('sion'); return; }
        sion.rec = null;
        if (!drop) try { r.__flush && r.__flush(); } catch (e) {}
        try { r.stop(); } catch (e) { try { r.abort(); } catch (e2) {} }
        renderWin('sion');
    }
    // 통화 버튼(말하기·키패드·스피커): 누르는 순간 처리 — 키보드가 내려가며 화면이 움직여 눌림이 사라지는 일 없게
    function callCtl(k) {
        sfxPrime();
        if (k === 'mic') {
            if (sion.micIdle && sion.micOn && !sion.rec) { const SR = window.SpeechRecognition || window.webkitSpeechRecognition; return SR && callRecStart(SR); }   // 쉬는 중 → 누르면 다시 듣기
            if (sion.rec || sion.micOn) return callStopListen();
            if (sion.callKeypad) { sion.callKeypad = false; const i = document.activeElement; if (i && i.blur) i.blur(); }
            return callListen();
        }
        if (k === 'keypad') {
            if (sion.callKeypad) { sion.callKeypad = false; const i = document.activeElement; if (i && i.blur) i.blur(); renderWin('sion'); return; }
            callStopListen();
            sion.callKeypad = true; renderWin('sion');
            const i = wins.sion && wins.sion.el.querySelector('[data-call=in]'); if (i) i.focus();
            return;
        }
        if (k === 'speaker') { sion.callSpeaker = !sion.callSpeaker; if (!sion.callSpeaker && window.speechSynthesis) speechSynthesis.cancel(); renderWin('sion'); }
    }
    // 시온 새 대사: 스피커가 켜져 있으면 폰 목소리로 읽음
    function callSpeakNew(c) {
        if (callRinging()) return;
        const fresh = (c.lines || []).filter(l => l.from === 'ai' && !sion.spoken.has(l.id));
        const hung = c.status === 'done' && c.by === 'ai';   // 시온이 먼저 끊음 → 마지막 말 다 하고 끊김
        if (!fresh.length) { if (hung) callRemoteEnd(c); return; }
        // 시온 말이 다 끝나면 '러브 메시지' 효과음 한 번 (스피커로 읽으면 읽기 끝난 뒤 · 아니면 바로)
        let rang = false, fb = 0;
        const ding = () => { if (rang) return; rang = true; clearTimeout(fb); const st = wins.sion && wins.sion.st; if (st && st.view === 'call' && st.callId === c.id) { if (hung) return callRemoteEnd(c); sfxPlay('love', 0.7); if (sion.micOn) setTimeout(() => { if (sion.micOn) callMicResume(); }, 900); } };   // 말하기 켜 둔 동안은 효과음 없이 바로 다시 받아 적기   // 효과음 끝나고 말하기 다시 (대기 중이었으면)
        const speak = sion.callSpeaker && window.speechSynthesis;
        fresh.forEach((l, i) => {
            sion.spoken.add(l.id);
            if (speak) {
                const u = new SpeechSynthesisUtterance(l.text.replace(/…/g, ', ')); u.lang = 'ko-KR'; u.rate = 0.92; u.pitch = 0.8;
                if (i === fresh.length - 1) { u.onend = ding; u.onerror = e => { if (e && /interrupt|cancel/.test(e.error || '')) { rang = true; clearTimeout(fb); } else ding(); }; }   // 내가 끊거나 말하기 누르면 안 울림
                speechSynthesis.speak(u);
            }
        });
        if (speak) fb = setTimeout(ding, 1500 + fresh.reduce((n, l) => n + l.text.length, 0) * 160);   // 끝났다는 신호가 안 올 때 대비 (읽는 시간쯤)
        else ding();   // 소리로 안 읽으면 말이 뜨는 즉시
    }
    // 불러온 뒤: 걸려 온 전화 울리기 / 오래 안 받은 전화는 부재중 / 통화 중이면 새 대사
    function callAfterLoad() {
        const st = wins.sion && wins.sion.st;
        if (st && st.view === 'call') { const c = callOf(st.callId); if (c && !callPickup(c)) callSpeakNew(c); }
        callCheckRing(false);
    }
    function callCheckRing(force) {
        const ring = calls().filter(c => c.dir === 'in' && c.status === 'ringing');
        // 메시지 화면이 아닌 곳(김민정 방 · Status · 대화)에서 전화가 오면: 메시지 화면(#message)으로 가서 받음 (겹쳐 띄우지 않음)
        if (EMBED !== 'sion' && ring.some(c => Date.now() - new Date(c.at).getTime() <= 3 * 60000)) {
            if (!EMBED || CAT) { goCat('message', 'Call'); return; }
            if (document.getElementById('mj-status')) closeStatus({ type: 'swap' });   // simple 안 대화: 대화를 닫고 그 자리에서 받음
        }
        ring.forEach(c => {
            const age = Date.now() - new Date(c.at).getTime();
            if (age > 3 * 60000) { if (!sion.missing.has(c.id)) { sion.missing.add(c.id); missCall(c.id); } return; }
            const st = wins.sion && wins.sion.st;
            if (st && (st.view === 'call' || (st.view === 'ring' && st.callId === c.id))) return;
            openSion('Message');
            Object.assign(wins.sion.st, { view: 'ring', callId: c.id });
            renderWin('sion');
            ringStart();
            clearTimeout(sion.ringTimer);
            sion.ringTimer = setTimeout(() => missCall(c.id), Math.max(15000, 60000 - age));
        });
        if (force && !ring.length) openSion('Message');
    }
    function ringStart() { if (navigator.vibrate) try { navigator.vibrate([400, 300, 400, 300, 400]); } catch (e) {} }
    function ringStop() { if (navigator.vibrate) try { navigator.vibrate(0); } catch (e) {} }

    function ringView(st) {
        const c = callOf(st.callId);
        if (!c) return empty('전화가 끊겼어요');
        const bg = sion.cfg && sion.cfg.ring_bg ? `<div class="kk-ringbg">${imgTag(sion.cfg.ring_bg, '')}</div>` : '<div class="kk-ringbg none"></div>';
        return `${bg}<div class="kk-ring">
                <div class="kk-ringtop"><b>${esc(contact())}</b><span>모바일 · 수신 중…</span></div>
                <div class="kk-ringbtns">
                    <button class="kk-rb no" data-act="call-decline" data-v="${c.id}">${KK.hang}<span>거절</span></button>
                    <button class="kk-rb yes" data-act="call-accept" data-v="${c.id}">${KK.pick}<span>수락</span></button>
                </div>
            </div>`;
    }
    function callView(st) {
        const c = callOf(st.callId);
        if (!c) return empty('통화가 끝났어요');
        const ringing = callRinging();
        const lines = ringing ? [] : (c.lines || []);   // 통화 내내 전부 (위로 올려서 볼 수 있게)
        const waiting = !ringing && (sion.wait.call || !lines.length || lines[lines.length - 1].from === 'me');
        const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
        return `<div class="kk-call">
                <div class="kk-ctop"><div class="kk-cav">${callAvatar('kk-avimg')}</div><b>${esc(contact())}</b>
                    <span class="kk-tmr">${ringing ? '연결 중…' : mmss(Math.floor((Date.now() - (sion.callStart || Date.now())) / 1000))}</span></div>
                <div class="kk-lines">${lines.map(l => `<p class="${l.from === 'me' ? 'me' : 'you'}">${esc(l.text)}</p>`).join('')}
                    ${waiting ? '<p class="you kk-dots"><i></i><i></i><i></i></p>' : ''}${sion.rec && !callHeld() ? `<p class="me kk-hear">${esc(sion.heard || '듣고 있어요…')}</p>` : ''}</div>
                ${sion.callKeypad ? `<div class="kk-type"><input data-call="in" type="text" enterkeyhint="send" autocomplete="off" aria-label="할 말"><button data-act="call-send" aria-label="보내기">${KK.up}</button></div>` : ''}
                <div class="kk-ctl">
                    <button class="${sion.rec || sion.micOn ? 'on' : ''}${SR ? '' : ' off'}" data-ctl="mic">${KK.mic}<span>${sion.rec && !callHeld() ? '듣는 중' : sion.micOn && sion.micIdle ? '눌러서 말하기' : sion.micOn ? '대기 중' : '말하기'}</span></button>
                    <button class="${sion.callKeypad ? 'on' : ''}" data-ctl="keypad">${KK.keypad}<span>키패드</span></button>
                    <button class="${sion.callSpeaker ? 'on' : ''}" data-ctl="speaker">${KK.speaker}<span>스피커</span></button>
                </div>
                <button class="kk-end" data-act="call-end" aria-label="통화 종료">${KK.hang}</button>
            </div>`;
    }
    function callContactView(st) {
        if (!sion.data) return empty('불러오는 중…');
        const list = calls().slice().reverse();
        let lastDay = '';
        const rows = list.map(c => {
            const d = c.at.slice(0, 10), head = d !== lastDay ? `<div class="kk-sec">${d === todayKey() ? '오늘' : kDate(d)}</div>` : '';
            lastDay = d;
            const miss = c.status === 'missed' || c.status === 'ringing';
            const kind = miss ? '부재중' : c.status === 'cancelled' ? '취소' : c.status === 'noanswer' ? '응답 없음' : c.dir === 'out' ? '발신' : '수신';
            return head + `<button class="kk-row${miss ? ' miss' : ''}" data-act="call-log" data-v="${c.id}">
                <span class="ico">${miss ? '✕' : c.dir === 'out' ? '↗' : '↙'}</span>
                <span class="mid"><b>${esc(contact())}</b><small>${kind}${c.dur ? ' · ' + mmss(c.dur) : ''}</small></span>
                <span class="tm">${kTime(c.at)}</span></button>`;
        }).join('');
        return `<div class="kk-contact">
                <div class="kk-bigav">${callAvatar('kk-avimg')}</div>
                <b class="kk-cname">${esc(contact())}</b><span class="kk-csub">모바일</span>
                <div class="kk-cbtns"><button data-act="call-start">${KK.phone}<span>전화</span></button><button data-act="sn-back">${KK.chat}<span>메시지</span></button></div>
            </div>
            <div class="kk-sec top">통화 기록</div>${rows || empty('아직 통화 기록이 없어요')}`;
    }
    function callLogView(st) {
        const c = callOf(st.logId); if (!c) return empty('기록이 없어요');
        const miss = c.status === 'missed';
        return `<div class="kk-logh"><b>${kDate(c.at.slice(0, 10))} ${kTime(c.at)}</b><span>${miss ? '부재중' : c.status === 'noanswer' ? '응답 없음' : c.status === 'cancelled' ? '취소' : (c.dir === 'out' ? '발신' : '수신') + (c.dur ? ' · ' + mmss(c.dur) : '')}</span></div>
            <div class="kk-logbtn"><button class="mj-btn" data-act="call-start">다시 걸기</button><button class="mj-btn kk-del" data-act="call-del" data-v="${c.id}">삭제</button></div>
            <div class="sn-chat kk-log">${(c.lines || []).map((l, i, a) => `<div class="sn-row ${l.from === 'me' ? 'me' : 'you'}${!a[i + 1] || a[i + 1].from !== l.from ? ' tail' : ''}"><div class="sn-b">${esc(l.text)}</div></div>`).join('') || empty('주고받은 말이 없어요')}</div>`;
    }

    // 통화 기록 지우기 (대화창의 통화 말풍선도 같이)
    async function callDelete(id) {
        if (!callOf(id) || sionNeedToken()) return;
        if (!await mjConfirm('이 통화 기록을 지울까요?', 'Delete')) return;
        const drop = d => { d.calls = (d.calls || []).filter(x => x.id !== id); d.chat = (d.chat || []).filter(x => x.call !== id); };
        drop(sion.data);
        const st = wins.sion && wins.sion.st;
        if (st) { st.view = st.logFrom === 'chat' ? 'chat' : 'contact'; st.stick = st.view === 'chat'; }
        sionRefresh();
        callCommit('시온 통화 기록 지우기', drop).catch(e => mjAlert('지우지 못했어요.\n' + (e.message || e)));
    }

    // 내 글을 letters.json 에 커밋 (사이트에서 보낸 글끼리는 차례대로)
    // 기록(식사 등)을 남기면 시온이 메시지처럼 1~3개 (Status 대화 · 웹앱 알림) — 마이홈 요리·집안일도 같은 길 (myhome.js)
    // 기록을 지우면 Status 대화의 그 🐰 줄 + 시온 반응도 같이 지움
    function sionUntellRecord(cid) {
        if (!cid || !window.ghdb.hasToken()) return;
        sionCommit('Status 기록 지움', cur => { const st = cur.status = cur.status || {}, t = st.talk || [];
            const gone = new Set(t.filter(r => (r.src === 'record' && r.cid === cid) || (r.src === 'myhome' && r.ref && r.ref.o === 'cook' && cid === 'cd_cook_' + r.ref.d + '_' + r.ref.s)).map(r => r.id));   // 마이홈 요리에서 온 식사도
            if (gone.size) st.talk = t.filter(r => !gone.has(r.id) && !gone.has(r.re)); }).catch(e => console.warn('sion record', e));
    }
    function sionTellRecord(text, cid) {
        const at = new Date().toISOString(), row = Object.assign({ id: 'h' + Date.now().toString(36), from: 'me', kind: 'act', src: 'record', text, at }, cid ? { cid } : {});
        sionCommit('Status 기록 ' + text, cur => { const st = cur.status = cur.status || {}; st.talk = (st.talk || []).concat([row]).slice(-3000); })
            .then(() => sionRun('status')).catch(e => console.warn('sion record', e));
    }
    // Status 에서 설거지를 하면 → 마이홈 싱크대(설거지)에도 오늘 체크 (같은 커밋으로 myhome/myhome.json)
    //   민정 하는 일(하는 일·etc.·메모)에 '설거지'가 들어 있으면 한 번. 2시간 안에 또 저장하면(시작 → 끝) 횟수는 안 늘림
    //   마이홈에서 기록해서 Status 로 넘어온 것(src: myhome)은 이미 마이홈에 있으니 건너뜀
    const MYHOME_DATA = 'myhome/myhome.json', DISH_SEEN = 'mh_dish_seen';
    // Status 에서 요리를 하면 → 마이홈 요리(지금 끼니 칸)에도 (마이홈에서 온 요리 · 이미 적어 둔 끼니는 그대로)
    const COOK_SEEN = 'mh_cook_seen';
    function cookExtra(me) {
        if (!me || me.src === 'myhome' || me.auto || !me.row) return null;
        const text = [me.memo, me.etc].concat(me.acts || []).filter(Boolean).join(' ');
        if (!/요리/.test(text)) return null;
        let seen = ''; try { seen = localStorage.getItem(COOK_SEEN) || ''; } catch (e) {}
        if (seen === me.row) return null;
        try { localStorage.setItem(COOK_SEEN, me.row); } catch (e) {}
        const d = new Date(), hm = d.getHours() * 60 + d.getMinutes();
        const slot = hm < 630 ? 'breakfast' : hm < 900 ? 'lunch' : hm < 1260 ? 'dinner' : 'night';
        const memo = String(me.memo || '').trim() || '요리';
        return { [MYHOME_DATA]: { fallback: { log: {} }, mutate: cur => {
            cur = cur && typeof cur === 'object' ? cur : {}; cur.log = cur.log || {};
            const day = todayKey(), L = cur.log.cook = cur.log.cook || {}, r = Object.assign({}, L[day] || {}), meals = Object.assign({}, r.meals || {});
            if (meals[slot] && meals[slot].memo) return cur;
            meals[slot] = { memo, time: pad(d.getHours()) + ':' + pad(d.getMinutes()), from: 'status' };
            r.meals = meals; r.at = stamp(); L[day] = r; cur.updated_at = stamp();
            return cur; } } };
    }
    function homeExtra(me) { return Object.assign({}, dishExtra(me) || {}, cookExtra(me) || {}); }
    function dishExtra(me) {
        if (!me || me.src === 'myhome' || me.auto || !me.row) return null;
        const text = [me.memo, me.etc].concat(me.acts || []).filter(Boolean).join(' ');
        if (!/설거지/.test(text)) return null;
        let seen = {}; try { seen = JSON.parse(localStorage.getItem(DISH_SEEN) || '{}') || {}; } catch (e) {}
        if (seen.row === me.row) return null;
        const again = seen.at && Date.now() - seen.at < 2 * 3600000 && seen.day === todayKey();
        try { localStorage.setItem(DISH_SEEN, JSON.stringify({ row: me.row, at: again ? seen.at : Date.now(), day: todayKey() })); } catch (e) {}
        return { [MYHOME_DATA]: { fallback: { log: {} }, mutate: cur => {
            cur = cur && typeof cur === 'object' ? cur : {}; cur.log = cur.log || {};
            const day = todayKey(), L = cur.log.sink = cur.log.sink || {}, r = Object.assign({}, L[day] || {});
            const was = r.count || (r.done || r.d ? 1 : 0);
            r.count = again && was ? was : was + 1; r.done = true; r.at = stamp();
            L[day] = r; cur.updated_at = stamp();
            return cur; } } };
    }
    // Status 대화: 파일을 다시 받을 때 (시온 생각 중·새 답·알림) 최근 15분 안의 말은 절대 사라지지 않게
    //  - 아직 저장 중인 내 말 · GitHub 가 잠깐 옛 파일을 줘도 (이미 본 말 · 시온 답 포함) 그대로 둠
    //  - 내가 지운 말만 빠짐 · 15분 지난 말은 파일 그대로 (다른 기기에서 지운 것도 반영)
    const pend = { del: new Set(), me: null };
    function keepPending(oldSt) {
        const st = sion.data.status = sion.data.status || {}, talk = st.talk || [], ids = new Set(talk.map(r => r.id)), recent = Date.now() - 15 * 60000;
        const keep = ((oldSt || {}).talk || []).filter(r => r && r.id && !ids.has(r.id) && !pend.del.has(r.id) && (Date.parse(r.at) || 0) > recent);
        if (keep.length) st.talk = talk.concat(keep).slice(-3000);
        if (pend.me && (pend.me.t < recent || ((st.me || {}).at || '') >= (pend.me.me.at || ''))) pend.me = null;
        if (pend.me) st.me = pend.me.me;
    }
    /* 시온 말풍선 시간차 도착 (카톡처럼): 한 번에 온 새 말풍선을 '입력 중' → 하나씩 (글 길이만큼 쉬었다가)
       오타 고침(typo → text · 수정됨) · 보냈다 지움(was → 메시지가 삭제되었습니다)은 원래 글을 잠깐 보였다가 바뀜 */
    sion.rqHide = new Set(); sion.rqFlash = new Set();
    function sionStagger(oldIds) {
        const now = Date.now(), fresh = (sion.data.chat || []).filter(r => r.from === 'ai' && !oldIds.has(r.id) && now - Date.parse(r.at) < 10 * 60000);
        if (!fresh.length) return;
        const q = fresh.slice(1); q.forEach(r => sion.rqHide.add(r.id));
        const flash = r => { if (!(r.typo || r.was)) return; sion.rqFlash.add(r.id); setTimeout(() => { sion.rqFlash.delete(r.id); if (wins.sion) renderWin('sion'); }, r.was ? 1500 : 1800); };
        // 올라올 때 톡 튀어오르는 애니메이션 (다시 그린 뒤 그 말풍선 줄에)
        const pop = r => requestAnimationFrame(() => { if (wins.sion) wins.sion.el.querySelectorAll(`[data-mid="${CSS.escape(r.id)}"]`).forEach(e => { e.classList.remove('ch-pop'); void e.offsetWidth; e.classList.add('ch-pop'); }); });
        flash(fresh[0]); pop(fresh[0]);
        let wait = 0;
        q.forEach((r, i) => {
            const prev = i ? q[i - 1] : fresh[0];
            wait += Math.min(3200, 700 + String(r.text || '').length * 55) + ((prev.typo || prev.was) ? 1900 : 0);
            setTimeout(() => { sion.rqHide.delete(r.id); flash(r); if (wins.sion) { wins.sion.st.stick = true; renderWin('sion'); pop(r); } }, wait);
        });
    }
    // 내 마지막 말 /수정 · /삭제 (메시지 · 대화 같은 명령): /수정 새 글 → 고치고 '수정됨' · /수정 만 → 입력칸에 그 글 · /삭제 → '메시지가 삭제되었습니다'
    function sionEditCmd(st, cmd) {
        const mine = (sion.data.chat || []).filter(r => r.from === 'me' && !r.kind && !r.del && !r.card && !r.img && !r.sys).pop();
        if (!mine) { toast('고칠 내 메시지가 없어요'); return true; }
        const touch = (x, fn) => { fn(x); const o = (sion.outQ || []).find(y => y.id === x.id); if (o) { fn(o); outSave(); } };
        if (cmd.k === '수정') {
            if (!cmd.t) { st.draft = '/수정 ' + noOoc(mine.text); renderWin('sion'); return true; }
            st.draft = ''; sionEditMsg(mine.id, x => touch(x, y => { y.text = cmd.t.slice(0, SION_MAX); y.ed = 1; y.edited = stamp(); }), '메시지 수정');
        } else { st.draft = ''; sionEditMsg(mine.id, x => touch(x, y => { y.text = ''; y.del = 1; y.edited = stamp(); delete y.q; }), '메시지 삭제됨'); }
        return true;
    }
    // 송금 · 선물 받기 · 거절 / 시온 투표에 표 → 시온이 반응 (내 쪽 한 줄 남기고 답장 기다리기)
    function sionCardAct(mid, take) {
        const m = (sion.data.chat || []).find(x => x.id === mid); if (!m || !m.card || sionNeedToken()) return;
        const c = m.card, what = (c.k === 'money' ? '송금 ' : '선물 ') + c.t;
        sionEditMsg(mid, x => { x.card = Object.assign({}, x.card, { st: take, stAt: stamp() }); }, take === 'ok' ? what + ' 받음' : what + ' 거절');
        sionSys(take === 'ok' ? `(시온이 보낸 ${what} 받았어)` : `(시온이 보낸 ${what} 거절했어)`);
    }
    function sionSys(text) {   // 화면엔 작은 한 줄 · 시온은 읽고 반응
        const m = { id: uid('m'), from: 'me', text, sys: 1, at: stamp() };
        sion.data.chat.push(m); if (wins.sion) renderWin('sion');
        sionReplyLater(); sionOut(m, '시온에게 ' + text);
    }
    function sionCommit(message, fn, files, more) {
        sion.writeAt = Date.now();
        const job = sion.last.then(() => repo.commit('김민정: ' + message, files || {}, Object.assign({}, more || {}, {
            [SION_DATA]: { fallback: { letters: {}, chat: [] }, mutate: cur => { cur = Object.assign({ letters: {}, chat: [] }, cur); fn(cur); return cur; } }
        }))).then(res => { sion.writeAt = Date.now(); return res; });
        sion.last = job.catch(() => {});
        return job;
    }
    function sionNeedToken() {
        if (window.ghdb.hasToken()) return false;
        mjAlert('보내려면 오른쪽 위 자물쇠에 GitHub 토큰을 넣어 주세요.');
        return true;
    }
    // *OOC: 지시사항*: 메시지 안에 그대로 저장하되 대화창엔 안 보임 (수정을 열면 보임). 시온은 그 뒤 답부터 따름 · 메시지와 같이 90일 지나면 사라짐
    // 답장 받기: 마지막으로 보낸 뒤 1분 동안 더 안 보내면 그때 한 번에 (글·사진 전부 읽고 생각 시작) (글·사진 전부 읽고 생각 시작)
    const REPLY_WAIT = 60000, PENDING = 'sion_reply_pending';
    /* 보내기 줄 (카톡처럼): 보낸 말은 차례대로 하나씩 저장 — 앞에 게 안 들어가면 뒤에 것도 기다림 (시온이 뒤엣말에 먼저 답하는 뒷북 없게)
       튕기면 같은 말(같은 id)로 두 번 더 → 그래도 안 되면 말풍선 옆 ↻(다시) ×(지우기) · 새로고침해도 남음 (sion_outbox)
       다시 받아 보니 이미 들어가 있던 건 줄에서 뺌 (두 번 안 들어감) · 답장 기다리기는 다 들어간 뒤부터 */
    const OUTBOX = 'sion_outbox';
    function outQ() {
        if (!sion.outQ) { try { sion.outQ = JSON.parse(localStorage.getItem(OUTBOX) || '[]') || []; } catch (e) { sion.outQ = []; } sion.outFail = sion.outQ.length > 0; }
        return sion.outQ;
    }
    const outSave = () => { try { localStorage.setItem(OUTBOX, JSON.stringify(outQ())); } catch (e) {} };
    const sionFailed = r => !!(sion.outFail && r && r.from === 'me' && outQ().some(x => x.id === r.id));
    const FAIL_HTML = id => `<span class="ch-fail"><button type="button" data-act="sn-retry" aria-label="다시 보내기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.34-5.66M20 4v5h-5"/></svg></button><button type="button" data-act="sn-drop" data-v="${esc(id)}" aria-label="지우기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg></button></span>`;
    const SENDING_HTML = '<span class="ch-sending" aria-label="보내는 중"><i></i></span>';   // 자동으로 보내는 중 (다시 시도 포함)
    // 보내는 중 표시: 1분 넘게 안 들어갔을 때만 (그 전엔 평소처럼 시간 · 1)
    const SENDING_AFTER = 60000, slow = r => Date.now() - Date.parse(r.at) >= SENDING_AFTER;
    const sionSending = r => !!(!sion.outFail && r && r.from === 'me' && sion.outQ && sion.outQ.some(x => x.id === r.id) && slow(r));
    function sionSlowMark(id) {   // 1분이 지나도 아직이면 그 말풍선 옆에만 로딩 (다시 그리지 않고 · 입력칸 그대로)
        if (!wins.sion || sion.outFail || !outQ().some(x => x.id === id)) return;
        const row = wins.sion.el.querySelector(`.sn-row[data-mid="${CSS.escape(id)}"]`); if (!row || row.querySelector('.ch-sending, .ch-fail')) return;
        const t = row.querySelector('.sn-t'); if (t) t.remove();
        row.insertAdjacentHTML('beforeend', SENDING_HTML);
    }
    function sionOut(m, label) { outQ().push(Object.assign({}, m, { _l: label })); outSave(); setTimeout(() => sionSlowMark(m.id), Math.max(0, SENDING_AFTER - (Date.now() - Date.parse(m.at))) + 300); sionFlush(); }
    async function sionFlush() {
        if (sion.flushing || sion.outFail || !outQ().length) return;
        sion.flushing = true;
        try {
            while (outQ().length) {
                const m = outQ()[0], row = Object.assign({}, m); delete row._l;
                const send = n => sionCommit(m._l || '시온에게 메시지', cur => { if (!cur.chat.some(x => x.id === m.id)) cur.chat.push(row); })
                    .catch(e => n > 0 ? new Promise(r => setTimeout(r, 2500)).then(() => send(n - 1)) : Promise.reject(e));
                try { await send(2); } catch (e) { console.warn('send', e); sion.outFail = true; if (wins.sion) renderWin('sion'); toast('전송 실패 · ↻ 눌러 다시 보내기'); return; }
                if (outQ()[0] === m) outQ().shift(); outSave();
                const sp = wins.sion && wins.sion.el.querySelector(`[data-mid="${CSS.escape(m.id)}"] .ch-sending`); if (sp) sp.remove();   // 들어갔으면 보내는 중 표시 빼기 (다시 그리지 않고)
            }
            sionReplyLater();   // 다 들어간 뒤부터 1분 기다렸다 답장
        } finally { sion.flushing = false; }
    }
    function sionRetry() { sion.outFail = false; if (wins.sion) renderWin('sion'); sionFlush(); }
    function sionDrop(id) {
        sion.outQ = outQ().filter(x => x.id !== id); outSave();
        if (sion.data) sion.data.chat = sion.data.chat.filter(x => x.id !== id);
        if (!sion.outQ.length) sion.outFail = false;
        if (wins.sion) renderWin('sion');
    }
    function outMerge(server) {   // 서버에서 받은 기록에 이미 들어간 건 줄에서 빼고, 아직인 건 화면에 다시 (이미 화면에 있으면 그대로)
        if (!sion.data || !outQ().length) return;
        if (server && Array.isArray(server.chat) && !sion.flushing) { const got = new Set(server.chat.map(x => x.id)); sion.outQ = outQ().filter(x => !got.has(x.id)); outSave(); }
        const here = new Set((sion.data.chat || []).map(x => x.id));
        sion.outQ.forEach(m => { if (here.has(m.id)) return; const r = Object.assign({}, m); delete r._l; sion.data.chat.push(r); });
        if (!sion.outQ.length) sion.outFail = false;
    }
    // 같은 말이 연달아 두 번 (튕겨서 다시 보낸 것 · 10분 안) → 뒤엣것 지움 (메시지 · 대화 둘 다)
    function sionDedupe() {
        if (!sion.data || !window.ghdb.hasToken() || sion.flushing || outQ().length) return;
        const dupOf = list => { const out = new Set(); let prev = null;
            (list || []).forEach(r => { const same = prev && r && prev.from === 'me' && r.from === 'me' && !r.kind && !prev.kind && !r.src && !prev.src && r.text && r.text === prev.text && (r.img || '') === (prev.img || '') && Math.abs(Date.parse(r.at) - Date.parse(prev.at)) < 600000;
                if (same) out.add(r.id); else prev = r; });
            return out; };
        const a = dupOf(sion.data.chat), b = dupOf(((sion.data.status || {}).talk));
        if (!a.size && !b.size) return;
        const cut = cur => { if (a.size) cur.chat = (cur.chat || []).filter(x => !a.has(x.id)); if (b.size && cur.status) { cur.status.talk = (cur.status.talk || []).filter(x => !b.has(x.id)); cur.status.talkDel = (cur.status.talkDel || []).concat([...b]).slice(-500); } };
        cut(sion.data); if (wins.sion) renderWin('sion');
        sionCommit('연달아 들어간 같은 말 지움', cur => { if (a.size) cur.chat = (cur.chat || []).filter(x => !a.has(x.id)); if (b.size && cur.status) cur.status.talk = (cur.status.talk || []).filter(x => !b.has(x.id)); }).catch(e => console.warn('dedupe', e));
    }
    function sionReplyLater() {
        clearTimeout(sion.timer);
        try { localStorage.setItem(PENDING, String(Date.now())); } catch (e) {}
        sion.timer = setTimeout(sionReplyNow, REPLY_WAIT);
    }
    function sionReplyCancel() { clearTimeout(sion.timer); sion.timer = null; try { localStorage.removeItem(PENDING); } catch (e) {} }
    function sionReplyNow() {
        if (outQ().length) return;   // 아직 안 들어간 말이 있으면 기다림 (다 들어가면 sionFlush 가 다시 부름)
        let pend = null; try { pend = localStorage.getItem(PENDING); } catch (e) {}
        if (!sion.timer && !pend) return;
        sionReplyCancel();
        const FIRED = 'sion_reply_fired';   // 다른 탭 · 창도 같은 답장을 부르면 한 번만 (20초 안)
        try { if (Date.now() - Number(localStorage.getItem(FIRED) || 0) < 20000) return; localStorage.setItem(FIRED, String(Date.now())); } catch (e) {}
        if (sion.wait.chat) return;
        sionRun('chat');
    }
    // 1분 안에 앱을 나가거나 닫으면: 나갈 때 바로 보내고, 그래도 못 보냈으면 다음에 열 때 보냄
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && sion.timer) sionReplyNow(); });
    function sionReplyResume() {
        let t = 0; try { t = Number(localStorage.getItem(PENDING) || 0); } catch (e) {}
        if (!t || sion.timer || !sion.data) return;
        const last = (sion.data.chat || []).slice(-1)[0];
        if (!last || last.from !== 'me') { sionReplyCancel(); return; }   // 그 사이 답이 왔음
        sion.timer = setTimeout(sionReplyNow, Math.max(0, REPLY_WAIT - (Date.now() - t)));
    }
    // 채팅에서 바로 양식: '/노래 제목' · '/선물하기 케이크' · 링크만 · 아주 긴 글 (plus-sheet.js slash)
    async function sionSlash(st, sl) {
        st.draft = ''; renderWin('sion');
        if (sl.k === 'camera' || sl.k === 'photo') return sionSendPhoto(st, sl.k === 'camera');
        if (sl.k === 'call') return startCall();
        const c = await window.PlusSheet.quick(sl.k, sl.q);
        if (c) sionSendCard(st, c); else sionPlus(st, sl.k, sl.q);
    }
    function sionSendChat(st) {
        const ec = /^\s*\/(수정|삭제)(?:\s+([\s\S]*))?$/.exec(st.draft || '');
        if (ec && sion.data && !sionNeedToken()) return sionEditCmd(st, { k: ec[1], t: (ec[2] || '').trim() });
        const sl = window.PlusSheet && window.PlusSheet.slash(st.draft);
        if (sl && sion.data && !sionNeedToken()) return sionSlash(st, sl);
        const text = (st.draft || '').trim().slice(0, SION_MAX);
        if (!text || !sion.data || sionNeedToken()) return;
        const at = stamp();
        const m = { id: uid('m'), from: 'me', text, at };
        if (st.reply) { m.q = st.reply; st.reply = null; }
        if (!noOoc(text)) {   // 지시사항만: 저장만 하고 답장은 안 받음
            sion.data.chat.push(m); st.draft = ''; st.stick = true; renderWin('sion'); swoosh(wins.sion && wins.sion.el.querySelector('.sn-chat'), [m.id]);
            sionCommit('시온 OOC', cur => { if (!cur.chat.some(x => x.id === m.id)) cur.chat.push(m); })
                .then(() => toast('OOC 저장 · 다음 답부터 반영돼요'), e => { sion.data.chat = sion.data.chat.filter(x => x.id !== m.id); mjAlert('저장하지 못했어요.\n' + (e.message || e)); });
            return;
        }
        if (!sion.data.chat.some(x => x.id === m.id)) sion.data.chat.push(m);
        st.draft = ''; st.stick = true; st.favs = false; st.searching = false; st.q = '';
        // 여러 개를 이어 보내면 마지막 걸 보내고 잠깐 기다렸다가 한 번에 답장 받기
        sionReplyLater();
        renderWin('sion');
        swoosh(wins.sion && wins.sion.el.querySelector('.sn-chat'), [m.id]);
        const t = wins.sion && wins.sion.el.querySelector('[data-sn=msg]'); if (t) t.focus();
        sionOut(m, '시온에게 메시지');   // 차례대로 저장 (실패하면 말풍선 옆 ↻ ×)
    }
    // + → 사진 보내기: 저장소(minjung/images/chat/)에 올리고, 시온은 그 사진을 직접 보고 답함
    // + → 시트: 카메라 · 앨범 · 통화 · 선물 · 송금 · 위치 · 뮤직 · 일정 (plus-sheet.js)
    function sionPlus(st, start, q) {
        if (!window.PlusSheet) return sionSendPhoto(st);
        const ta = wins.sion && wins.sion.el.querySelector('[data-sn=msg]');
        window.PlusSheet.open({ doc: document, start, q, font: ta ? getComputedStyle(ta).fontFamily : '', onPick: (k, c) => k === 'camera' ? sionSendPhoto(st, true) : k === 'photo' ? sionSendPhoto(st) : k === 'call' ? startCall() : sionSendCard(st, c) });
    }
    // 카드 말풍선: 글자는 '(송금: 5만원)' 처럼 (시온이 그대로 읽음) · card = { k, t }
    function sionSendCard(st, c) {
        if (!c || !sion.data || sionNeedToken()) return;
        const m = { id: uid('m'), from: 'me', text: window.PlusSheet.text(c), card: c, at: stamp() };
        if (st.reply) { m.q = st.reply; st.reply = null; }
        sion.data.chat.push(m);
        st.stick = true; st.favs = false; st.searching = false; st.q = '';
        sionReplyLater(); renderWin('sion');
        swoosh(wins.sion && wins.sion.el.querySelector('.sn-chat'), [m.id]);
        sionOut(m, '시온에게 ' + m.text);
    }
    function sionSendPhoto(st, cam) {   // 앨범은 여러 장 (한 번에 최대 10장 · 커밋 한 번)
        if (!sion.data || sionNeedToken()) return;
        pickFile(async fs => {
            fs = [].concat(fs).slice(0, 10);
            const ms = [], files = {}, t0 = Date.now();
            toast(fs.length > 1 ? `사진 ${fs.length}장 올리는 중…` : '사진 올리는 중…');
            for (const f of fs) {
                let up;
                try { up = await uploadImage(f, 'chat', 1280, 'image/jpeg'); }
                catch (e) { mjAlert('사진을 올리지 못했어요.\n' + (e.message || e)); continue; }
                // 가로 사진이면 4:3, 세로면 3:4 말풍선
                const land = await new Promise(res => { const im = new Image(); im.onload = () => res(im.naturalWidth > im.naturalHeight); im.onerror = () => res(false); im.src = localImg[up.path] || ''; });
                files[up.path] = up.sha;
                ms.push({ id: uid('m'), from: 'me', text: '', img: up.path, land, at: new Date(t0 + ms.length).toISOString() });
            }
            if (!ms.length) return;
            if (st.reply) { ms[0].q = st.reply; st.reply = null; }
            sion.data.chat.push(...ms);
            st.stick = true; st.favs = false; st.searching = false; st.q = '';
            sionReplyLater();
            renderWin('sion');
            swoosh(wins.sion && wins.sion.el.querySelector('.sn-chat'), ms.map(m => m.id));
            const ids = new Set(ms.map(m => m.id));
            sionCommit(ms.length > 1 ? `시온에게 사진 ${ms.length}장` : '시온에게 사진', cur => { ms.forEach(m => { if (!cur.chat.some(x => x.id === m.id)) cur.chat.push(m); }); }, files).catch(e => {
                sionReplyCancel();
                sion.data.chat = sion.data.chat.filter(x => !ids.has(x.id)); renderWin('sion');
                mjAlert('사진을 보내지 못했어요.\n' + (e.message || e));
            });
        }, cam ? 'environment' : '', true);
    }
    function sionSendLetterReply(st) {
        const text = (st.ldraft || '').trim().slice(0, SION_MAX), k = st.ldate;
        if (!text || !sion.data.letters[k] || sionNeedToken()) return;
        const r = { id: uid('r'), from: 'me', text, at: stamp() };
        (sion.data.letters[k].replies = sion.data.letters[k].replies || []).push(r);
        st.ldraft = '';
        sion.wait.reply = true; sionRefresh();
        sionCommit('편지 답장', cur => { const lt = cur.letters[k]; if (lt) { lt.replies = lt.replies || []; if (!lt.replies.some(x => x.id === r.id)) lt.replies.push(r); } })
            .then(() => sionRun('reply', k), e => {
                sion.wait.reply = false; sion.data.letters[k].replies.pop();
                st.ldraft = text; sionRefresh();
                mjAlert('답장을 보내지 못했어요.\n' + (e.message || e));
            });
    }
    // GitHub Actions 실행 → 끝날 때까지 기다렸다가 새로 불러옴 (토큰에 Actions 읽기·쓰기 권한 필요)
    async function sionRun(mode, date, slot, id, force) {
        if (sionNeedToken()) return;
        sion.wait[mode] = true; sionRefresh();
        const done = msg => { sion.wait[mode] = false; sionRefresh(); if (msg) toast(msg); };
        try {
            await sion.last;                                    // 내 글이 먼저 저장된 뒤에 실행
            const since = Date.now() - 5000;
            await repo.api(SION_WF + '/dispatches', { method: 'POST', body: { ref: 'main', inputs: Object.assign({ mode, date: date || '' }, slot ? { slot } : {}, id ? { id } : {}, force ? { force: 'true' } : {}) } });
            const gap = mode === 'call' ? 1500 : 4000;   // 통화는 1.5초마다 (대답이 오자마자) · 나머지는 4초마다 (6분까지)
            for (let i = 0; i < 360000 / gap; i++) {
                await new Promise(r => setTimeout(r, gap));
                if (!root.isConnected) return;
                let run = null;
                try { const j = await repo.api(SION_WF + '/runs?event=workflow_dispatch&per_page=5'); run = (j.workflow_runs || []).find(x => new Date(x.created_at).getTime() >= since); } catch (e) {}
                if (!run || run.status !== 'completed') continue;
                if (run.conclusion !== 'success') { if (mode === 'call') { done(''); return callRunFailed(); } return done('실패했어요. GitHub → Actions → letter 기록을 확인해 주세요'); }
                sion.wait[mode] = false;
                await sionFresh(6);   // 시온이 쓴 새 글은 바로 (옛 파일이 오면 몇 번 더)
                if (wins.bang) renderWin('bang');
                return done('');
            }
            done('아직 쓰는 중이에요. 잠시 뒤 다시 열어 주세요');
        } catch (e) {
            console.error(e);
            done(e.status === 403 || e.status === 404 ? '토큰에 Actions 읽기·쓰기 권한을 켜 주세요' : '시작하지 못했어요');
        }
    }

    // 웹앱 알림 켜기/끄기: 이 기기의 알림 주소를 minjung/push.json 에 저장 → GitHub Actions가 거기로 알림을 보냄
    const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
    async function sionPushState() {
        sion.push = false;
        if (!pushSupported()) return;
        try {
            const reg = await navigator.serviceWorker.getRegistration();
            const sub = reg && await reg.pushManager.getSubscription();
            sion.push = !!sub && Notification.permission === 'granted';
        } catch (e) {}
        if (wins.sion && sion.push) renderWin('sion');
    }
    const keyBytes = b64 => { const s = atob((b64 + '='.repeat((4 - b64.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(s, c => c.charCodeAt(0)); };
    async function sionPushToggle() {
        if (!pushSupported()) {
            const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) && !window.navigator.standalone;
            return mjAlert(ios ? '아이폰은 사파리에서 공유 → 홈 화면에 추가 한 다음, 홈 화면 앱으로 열어서 켜 주세요.' : '이 브라우저는 웹앱 알림을 지원하지 않아요.');
        }
        if (sionNeedToken()) return;
        try {
            const reg = await navigator.serviceWorker.register('sw.js');
            await navigator.serviceWorker.ready;
            const cur = await reg.pushManager.getSubscription();
            if (cur && sion.push) {
                if (!await mjConfirm('이 기기의 알림을 끌까요?', '끄기')) return;
                const ep = cur.endpoint;
                await cur.unsubscribe();
                sion.push = false; renderWin('sion');
                await repo.commit('김민정: 알림 끄기', {}, { [PUSH_FILE]: { fallback: { subs: [] }, mutate: d => { d.subs = (d.subs || []).filter(x => x.endpoint !== ep); return d; } } });
                return toast('알림을 껐어요');
            }
            if (await Notification.requestPermission() !== 'granted') return mjAlert('알림이 허용되지 않았어요. 기기 설정에서 이 앱의 알림을 허용해 주세요.');
            const sub = cur || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC) });
            const j = sub.toJSON();
            const row = { endpoint: j.endpoint, keys: j.keys, device: /iPhone|iPad/.test(navigator.userAgent) ? 'iOS' : /Android/.test(navigator.userAgent) ? 'Android' : 'PC', at: stamp() };
            await repo.commit('김민정: 알림 켜기', {}, { [PUSH_FILE]: { fallback: { subs: [] }, mutate: d => { d.subs = (d.subs || []).filter(x => x.endpoint !== row.endpoint).concat([row]); return d; } } });
            sion.push = true; renderWin('sion');
            toast('알림을 켰어요 ♡');
        } catch (e) {
            console.error(e);
            mjAlert('알림을 켜지 못했어요.\n' + (e.message || e));
        }
    }
    // 새 메시지·기록: 저장소가 바뀌면 바로 (ghdb.live — 바뀐 파일만). live 가 없을 때만 예전처럼 1분마다
    const typingNow = () => document.activeElement && root.contains(document.activeElement) && /INPUT|TEXTAREA/.test(document.activeElement.tagName);
    async function reloadDb() {
        try { const d = await repo.readJSON(DATA, {}); if (pending || !root.isConnected) return; db = normalize(d); } catch (e) { return console.warn(e); }
        rememberRoom(); redraw(true);
        if (window.SessBar) SessBar.reload();
    }
    if (window.ghdb.live) {
        window.ghdb.live.on([DATA, SION_DATA, SION_CFG, 'data/todos.json'], files => {
            if (files.includes(DATA) && !pending && !typingNow()) reloadDb();
            if (files.includes(SION_DATA) || files.includes(SION_CFG)) loadSion(false, !(sion.writeAt && Date.now() - sion.writeAt < 8000));
            if (files.includes('data/todos.json') && todos !== null) { todos = null; loadTodos(); }
        }, root);
    } else {
        const sionPoll = setInterval(() => {
            if (!root.isConnected) return clearInterval(sionPoll);
            if (document.visibilityState === 'visible' && !sion.wait.chat && !sion.wait.letter && !sion.wait.reply) loadSion();
        }, 60000);
    }

    /* ---------------- 시작 ---------------- */
    const remembered = recallRoom();
    // 기억한 설정이 있으면 바로 보여 주고, 없으면 불러올 때까지 방을 숨겨 둠 (index.html의 mj-booting)
    const cachedDb = recallDb();
    if (cachedDb) db = normalize(cachedDb);
    else if (remembered) { db = normalize(Object.assign(db, { settings: remembered })); }
    if (!EMBED) {
        bgSig = JSON.stringify(bgList());
        drawBgs();
        drawMenus();
        drawScreen();
        if (remembered) requestAnimationFrame(() => root.classList.remove('mj-booting'));
    } else if (cachedDb || EMBED === 'bang') {   // 메시지 · 대화: 기억해 둔 기록으로 바로 열고, 새 기록은 뒤에서 (빈 화면 · 깜빡임 없이)
        embedOpened = true;
        embedOpen();
    }
    load();

    // 화면 크기가 바뀌면 (모바일↔PC) 배경 그림과 배치를 다시 고름
    let lastLay = lay();
    const onResize = () => {
        if (!root.isConnected) { window.removeEventListener('resize', onResize); return; }
        if (lay() !== lastLay) { lastLay = lay(); if (EMBED) return; if (edit) endEdit(false); drawBgs(); applyRoom(); }
    };
    window.addEventListener('resize', onResize);
    // 날짜는 1분마다, 다른 기기에서 바꾼 기록은 돌아올 때 다시 불러옴
    const clock = setInterval(() => { if (!root.isConnected) return clearInterval(clock); drawDate(); }, 60000);
    const onVisible = () => {
        if (!root.isConnected) { document.removeEventListener('visibilitychange', onVisible); return; }
        const typing = document.activeElement && root.contains(document.activeElement) && /INPUT|TEXTAREA/.test(document.activeElement.tagName);
        if (document.visibilityState === 'visible' && !pending && !typing) load();
    };
    if (!window.ghdb.live) document.addEventListener('visibilitychange', onVisible);   // live 가 있으면 돌아올 때 바뀐 파일만 알아서
}
