// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: pink; icon-glyph: calendar-check;

/* ==========================================================================
   white 해빗 위젯 (Scriptable) — 퀘스트 해빗트래커만 (Parameter 필요 없음)
   - 할 일: 다이어리 할 일(data/todos.json) + 아이폰 캘린더 오늘 일정
   - 퀘스트: 김민정 퀘스트(minjung/minjung.json) 이번 주(일~토)
   - 저장소의 잠긴 파일을 받아서 이 폰 안에서만 풀어요 (복구 키는 Scriptable 키체인에만)
   설치
     1) Scriptable 앱에서 + → 이 파일 내용을 통째로 붙여넣기 → 이름 정하기
     2) 한 번 실행 → 사이트 잠금 복구 키 넣기 (캘린더 접근도 허용)
     3) 홈 화면 → Scriptable 위젯 추가 (중간 또는 큰) → 꾹 눌러 위젯 편집
        Script: 이 스크립트 / Parameter: 할일 또는 퀘스트
   ========================================================================== */

const SITE = 'https://usagiarchiving.github.io/white/';
const RAW = 'https://raw.githubusercontent.com/usagiarchiving/white/main/';
const KEY_NAME = 'white-vault-key';
const ONLY = 'quest';   // '' = Parameter 로 고름 (할일 / 퀘스트 / 알림) · 'quest' = 해빗만 · 'today' = 오늘의 알림만
// 오늘의 알림 속 시온 말풍선 색 [밝을 때, 어두울 때] · 테두리 색 [밝을 때, 어두울 때] (없으면 '')
const BUBBLE = ['#fbeef2', '#33272b'];   // 연핑크
const BUBBLE_LINE = '';

/* ---------------- 색 (사이트와 같게) ---------------- */
const C = (l, d) => Color.dynamic(new Color(l), new Color(d));
const INK = C('#5f5559', '#efe6e9');
const SUB = C('#b4a6aa', '#8f8488');
const SOFT = C('#fbf2f4', '#2b2527');
const BG = C('#ffffff', '#1c1b1d');
const LATE = new Color('#d77c96');
const QUEST = '#f4a3b8';
// 다이어리 할 일 분류 색·이름 (category/diary/diary.js TODO_COLORS · TODO_CAT)
const TODO_COLORS = { gray: '#bdb7b9', red: '#f08a8a', orange: '#f5b17a', yellow: '#f0cf62', green: '#b7dc8a', mint: '#6fbf8e', blue: '#8cc8ec', navy: '#6b7fb8', purple: '#b79be0', pink: '#f4a3b8' };
const TODO_CAT = { gray: '기본', red: '공부', orange: '주황', yellow: '일상', green: '기록', mint: '자기돌봄', blue: '운동', navy: '작업', purple: '학업', pink: '취미' };
// 캘린더 색 (다이어리 타임테이블 TT_PEN · TT_MORE)
const TT_PEN = { '일상': '#FFE899', '공부': '#F6BEC4', '마음': '#E2F1B4', '운동': '#C4EAFA', '작업': '#C5D5E5', '취미': '#F9D6E0', '직접 기록': '#CFEEE6' };
const TT_MORE = ['#F9E0BD', '#CFEEE6', '#E6DDF7', '#BFE1E8', '#F3BDF2', '#FDBE9B', '#E9CBC0', '#FDD4AC', '#ADEBF7', '#EECAE8', '#F6BBB3', '#EEEFB3', '#A6DDDD', '#C7C7E1'];
const QSLOTS = [['morning', 'MORNING'], ['lunch', 'LUNCH'], ['evening', 'EVENING'], ['etc', 'ETC.']];
const DOW = ['일', '월', '화', '수', '목', '금', '토'];

/* ---------------- 날짜 ---------------- */
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parseKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (k, n) => { const d = parseKey(k); d.setDate(d.getDate() + n); return ymd(d); };
const dayDiff = (a, b) => Math.round((parseKey(b) - parseKey(a)) / 864e5);

/* ---------------- 잠긴 파일 풀기 (AES-256-GCM, vault-core.js 와 같은 모양) ----------------
   "WENC1." + base64(iv 12바이트 + 암호문 + 태그 16바이트). 읽기만 하므로 CTR 로 풀고 태그는 건너뜀 */
const AES = (() => {
    const S = new Uint8Array(256);
    const rotl = (x, s) => ((x << s) | (x >> (8 - s))) & 255;
    let p = 1, q = 1;
    do {
        p = (p ^ ((p << 1) & 255) ^ (p & 0x80 ? 0x1b : 0)) & 255;
        q ^= (q << 1) & 255; q ^= (q << 2) & 255; q ^= (q << 4) & 255; if (q & 0x80) q ^= 0x09;
        S[p] = (q ^ rotl(q, 1) ^ rotl(q, 2) ^ rotl(q, 3) ^ rotl(q, 4) ^ 0x63) & 255;
    } while (p !== 1);
    S[0] = 0x63;
    const xt = x => ((x << 1) ^ (x & 0x80 ? 0x1b : 0)) & 255;
    function expand(key) {               // 32바이트 키 → 240바이트 라운드 키
        const w = new Uint8Array(240); w.set(key);
        let rcon = 1;
        for (let i = 32; i < 240; i += 4) {
            let t0 = w[i - 4], t1 = w[i - 3], t2 = w[i - 2], t3 = w[i - 1];
            if (i % 32 === 0) { const a = t0; t0 = S[t1] ^ rcon; t1 = S[t2]; t2 = S[t3]; t3 = S[a]; rcon = xt(rcon); }
            else if (i % 32 === 16) { t0 = S[t0]; t1 = S[t1]; t2 = S[t2]; t3 = S[t3]; }
            w[i] = w[i - 32] ^ t0; w[i + 1] = w[i - 31] ^ t1; w[i + 2] = w[i - 30] ^ t2; w[i + 3] = w[i - 29] ^ t3;
        }
        return w;
    }
    function block(w, inp, out) {
        const s = new Uint8Array(16), t = new Uint8Array(16);
        for (let i = 0; i < 16; i++) s[i] = inp[i] ^ w[i];
        for (let r = 1; r <= 14; r++) {
            for (let c = 0; c < 4; c++) for (let row = 0; row < 4; row++) t[c * 4 + row] = S[s[((c + row) % 4) * 4 + row]];   // SubBytes + ShiftRows
            if (r < 14) for (let c = 0; c < 4; c++) {                                                                    // MixColumns
                const a0 = t[c * 4], a1 = t[c * 4 + 1], a2 = t[c * 4 + 2], a3 = t[c * 4 + 3], x = a0 ^ a1 ^ a2 ^ a3;
                t[c * 4] = a0 ^ x ^ xt(a0 ^ a1); t[c * 4 + 1] = a1 ^ x ^ xt(a1 ^ a2); t[c * 4 + 2] = a2 ^ x ^ xt(a2 ^ a3); t[c * 4 + 3] = a3 ^ x ^ xt(a3 ^ a0);
            }
            for (let i = 0; i < 16; i++) s[i] = t[i] ^ w[r * 16 + i];
        }
        out.set(s);
    }
    function gcmOpen(key, data) {
        const w = expand(key), iv = data.subarray(0, 12), ct = data.subarray(12, data.length - 16);
        const ctr = new Uint8Array(16), ks = new Uint8Array(16), out = new Uint8Array(ct.length);
        ctr.set(iv);
        let n = 2;
        for (let i = 0; i < ct.length; i += 16, n++) {
            ctr[12] = (n >>> 24) & 255; ctr[13] = (n >>> 16) & 255; ctr[14] = (n >>> 8) & 255; ctr[15] = n & 255;
            block(w, ctr, ks);
            for (let j = 0; j < 16 && i + j < ct.length; j++) out[i + j] = ct[i + j] ^ ks[j];
        }
        return out;
    }
    return { gcmOpen, block, expand };
})();

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function unb64(s) {
    s = String(s).replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
    const out = new Uint8Array(Math.floor(s.length * 3 / 4));
    let buf = 0, bits = 0, o = 0;
    for (let i = 0; i < s.length; i++) {
        const v = B64.indexOf(s[i]); if (v < 0) continue;
        buf = (buf << 6) | v; bits += 6;
        if (bits >= 8) { bits -= 8; out[o++] = (buf >> bits) & 255; }
    }
    return out.subarray(0, o);
}
function utf8(bytes) {
    let s = '', i = 0;
    while (i < bytes.length) {
        let c = bytes[i++];
        if (c >= 0xf0) { c = ((c & 7) << 18) | ((bytes[i++] & 63) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63); c -= 0x10000; s += String.fromCharCode(0xd800 + (c >> 10), 0xdc00 + (c & 1023)); continue; }
        if (c >= 0xe0) c = ((c & 15) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63);
        else if (c >= 0xc0) c = ((c & 31) << 6) | (bytes[i++] & 63);
        s += String.fromCharCode(c);
    }
    return s;
}
function openText(text, key) {
    text = String(text).trim();
    if (!text.startsWith('WENC1.')) return text;           // 안 잠긴 파일
    if (!key) throw new Error('nokey');
    const out = utf8(AES.gcmOpen(key, unb64(text.slice(6))));
    if (!/^\s*[\[{]/.test(out)) throw new Error('badkey');
    return out;
}

/* ---------------- 할 일 · 퀘스트 규칙 (사이트와 같게) ---------------- */
// 다이어리 todosFor(오늘): 밀린 일도 같이, 오늘 한 일
function todosToday(rows, today) {
    return (Array.isArray(rows) ? rows : []).filter(x => !x.parent_id && (
        (!x.is_completed && (!x.target_date || x.target_date <= today)) ||
        (x.is_completed && (x.completed_date || x.target_date) === today)))
        .sort((a, b) => (a.is_completed - b.is_completed) || ((a.sort_order || 0) - (b.sort_order || 0)));
}
const lateOf = (t, today) => !t.is_completed && t.target_date && t.target_date < today ? t.target_date.slice(5).replace('-', '.') : '';

function lastDone(log, id, before, incl) {   // before 전날(incl 이면 그날)까지 마지막으로 한 날
    return Object.keys(log).filter(k => (incl ? k <= before : k < before) && log[k][id]).sort().pop() || '';
}
function qDue(q, date, log) {               // minjung.js qDue
    if (q.kind !== 'repeat') return true;
    if ((log[date] || {})[q.id]) return true;
    if (q.mode === 'week') return (q.days || []).includes(parseKey(date).getDay());
    const last = lastDone(log, q.id, date);
    return !last || dayDiff(last, date) >= (q.every || 1);
}
// 칸 모양: on 함 · due 오늘 할 차례 · miss 안 함(쉬는 날도 같게 빈 동그라미) · fut 아직 안 온 날
function questCell(q, d, today, log) {
    if (d > today) return 'fut';
    if ((log[d] || {})[q.id]) return 'on';
    return d === today && qDue(q, d, log) ? 'due' : 'miss';
}
const qRule = q => q.mode === 'week' ? (q.days || []).slice().sort().map(d => DOW[d]).join('·') : (q.every || 1) + '일마다';
function questRows(mj) {
    const qs = Array.isArray(mj.quests) ? mj.quests : [];
    const daily = qs.filter(q => q.kind !== 'repeat'), rep = qs.filter(q => q.kind === 'repeat');
    const groups = QSLOTS.map(([k, l]) => [l, daily.filter(q => (q.slot || 'etc') === k)]).filter(g => g[1].length);
    if (rep.length) groups.push(['REPEAT', rep]);
    return groups;
}

/* ---------------- 색 계산 (다이어리 calColor · penInk) ---------------- */
const rgbOf = h => { const n = parseInt(String(h).slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const hex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
function calColor(name) {
    let h0 = TT_PEN[name];
    if (!h0) { let h = 0; for (const ch of String(name)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; h0 = TT_MORE[h % TT_MORE.length]; }
    const [r, g, b] = rgbOf(h0), avg = (r + g + b) / 3;                      // 형광펜처럼 채도 살짝 올림
    return hex([r, g, b].map(v => avg + (v - avg) * 1.35));
}
function penInk(h, L, S0) {
    let [r, g, b] = rgbOf(h).map(v => v / 255);
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    let H = 0;
    if (d) { H = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; H *= 60; if (H < 0) H += 360; }
    const S = d < 0.04 ? 0.06 : S0, c = (1 - Math.abs(2 * L - 1)) * S, x = c * (1 - Math.abs((H / 60) % 2 - 1)), m = L - c / 2;
    const [a, bb, cc] = H < 60 ? [c, x, 0] : H < 120 ? [x, c, 0] : H < 180 ? [0, c, x] : H < 240 ? [0, x, c] : H < 300 ? [x, 0, c] : [c, 0, x];
    return hex([a, bb, cc].map(v => (v + m) * 255));
}

/* ---------------- 이 아래부터 Scriptable 에서만 (시작은 파일 맨 끝) ---------------- */

async function main() {
    const param = String(args.widgetParameter || '').trim();
    let kind = ONLY || (/퀘스트|quest|habit|해빗/i.test(param) ? 'quest' : /알림|today|오늘|운세/i.test(param) ? 'today' : 'todo');
    let family = config.widgetFamily || 'medium';
    let key = loadKey();

    if (config.runsInApp || config.runsFromHomeScreen) {
        if (!key) key = await askKey();
        if (!key) return Script.complete();
        const a = new Alert();
        a.title = 'white 위젯';
        a.message = ONLY ? '미리 볼 크기를 골라요.' : '미리 볼 위젯을 골라요.\n홈 화면 위젯은 Parameter 에 할일 또는 퀘스트를 적어요.';
        const opts = ONLY === 'quest' ? [['quest', 'medium'], ['quest', 'large']] : ONLY === 'today' ? [['today', 'large'], ['today', 'medium']]
            : [['todo', 'medium'], ['todo', 'large'], ['quest', 'medium'], ['quest', 'large'], ['today', 'large']];
        opts.forEach(([k, f]) => a.addAction(({ quest: '해빗 · ', today: '오늘의 알림 · ', todo: '할 일 · ' })[k] + (f === 'large' ? '큰' : '중간')));
        a.addAction('복구 키 다시 넣기');
        a.addCancelAction('닫기');
        const i = await a.presentSheet();
        if (i < 0) return Script.complete();
        if (i === opts.length) { await askKey(true); return Script.complete(); }
        [kind, family] = opts[i];
    }

    let w;
    try {
        w = kind === 'quest' ? await questWidget(family, key) : kind === 'today' ? await todayWidget(family, key) : await todoWidget(family, key);
    } catch (e) {
        w = messageWidget(e.message === 'nokey' ? 'Scriptable 앱에서 이 스크립트를\n한 번 실행해서 복구 키를 넣어 주세요.'
            : e.message === 'badkey' ? '복구 키가 맞지 않아요.\nScriptable 앱에서 다시 넣어 주세요.'
            : '불러오지 못했어요.\n' + String(e.message || e).slice(0, 80));
    }
    w.backgroundColor = BG;
    w.url = SITE + (kind === 'todo' ? '#diary' : '#minjung');
    w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
    if (config.runsInWidget) Script.setWidget(w);
    else if (family === 'large') await w.presentLarge();
    else await w.presentMedium();
    Script.complete();
}

/* ---------------- 키 · 파일 ---------------- */
function loadKey() {
    if (!Keychain.contains(KEY_NAME)) return null;
    const raw = unb64(Keychain.get(KEY_NAME));
    return raw.length === 32 ? raw : null;
}
async function askKey(again) {
    const a = new Alert();
    a.title = again ? '복구 키 다시 넣기' : '사이트 잠금 복구 키';
    a.message = '사이트 잠금을 설정할 때 받은 복구 키를 붙여넣어요.\n이 폰의 Scriptable 키체인에만 저장돼요.';
    a.addSecureTextField('복구 키', '');
    a.addAction('저장'); a.addCancelAction('취소');
    if (await a.presentAlert() < 0) return null;
    const v = a.textFieldValue(0).replace(/\s+/g, '');
    const raw = unb64(v);
    if (raw.length !== 32) {
        const e = new Alert(); e.title = '복구 키 모양이 아니에요'; e.message = '복구 키를 그대로 붙여넣어 주세요.'; e.addAction('확인'); await e.presentAlert();
        return null;
    }
    Keychain.set(KEY_NAME, v);
    return raw;
}
async function loadJSON(path, key) {
    const fm = FileManager.local(), cache = fm.joinPath(fm.cacheDirectory(), 'white-' + path.replace(/\//g, '_'));
    try {
        const req = new Request(RAW + path + '?t=' + Date.now());
        req.timeoutInterval = 20;
        const text = await req.loadString();
        if (req.response && req.response.statusCode && req.response.statusCode !== 200) throw new Error('HTTP ' + req.response.statusCode);
        const json = JSON.parse(openText(text, key));
        fm.writeString(cache, JSON.stringify(json));   // 다음에 인터넷이 없으면 이걸로
        return json;
    } catch (e) {
        if (e.message === 'nokey' || e.message === 'badkey') throw e;
        if (fm.fileExists(cache)) return JSON.parse(fm.readString(cache));
        throw e;
    }
}

/* ---------------- 크기 ---------------- */
function widgetSize(family) {
    const sw = Math.round(Math.min(Device.screenSize().width, Device.screenSize().height));
    const T = { 430: [364, 170, 382], 428: [364, 170, 382], 414: [360, 169, 379], 402: [338, 158, 354], 393: [338, 158, 354], 390: [338, 158, 354], 375: [329, 155, 345], 360: [329, 155, 345], 320: [292, 141, 311] };
    const t = T[sw] || [Math.round(sw * 0.86), Math.round(sw * 0.4), Math.round(sw * 0.9)];
    return { w: t[0], h: family === 'large' ? t[2] : t[1] };
}

/* ---------------- 그림 조각 ---------------- */
const IMG = {};
function canvas(s) { const d = new DrawContext(); d.size = new Size(s, s); d.opaque = false; d.respectScreenScale = false; return d; }
function boxImg(col, done) {                // 네모 체크 (분류 색)
    const k = 'b' + col + done; if (IMG[k]) return IMG[k];
    const d = canvas(36), p = new Path();
    p.addRoundedRect(new Rect(2.2, 2.2, 31.6, 31.6), 8, 8);
    d.addPath(p);
    if (done) {
        d.setFillColor(new Color(col)); d.fillPath();
        const c = new Path(); c.addLines([new Point(10, 18.5), new Point(15.5, 24), new Point(26.5, 12.5)]);
        d.addPath(c); d.setStrokeColor(Color.white()); d.setLineWidth(4.2); d.strokePath();
    } else { d.setStrokeColor(new Color(col)); d.setLineWidth(4.2); d.strokePath(); }
    return (IMG[k] = d.getImage());
}
function cellImg(state) {                   // 해빗트래커 동그라미
    if (IMG[state]) return IMG[state];
    const d = canvas(33), gray = new Color('#a8999e', 0.42), pink = new Color(QUEST);
    if (state === 'on') { d.setFillColor(pink); d.fillEllipse(new Rect(0, 0, 33, 33)); }
    else if (state === 'due' || state === 'miss') { d.setStrokeColor(state === 'due' ? pink : gray); d.setLineWidth(3.9); d.strokeEllipse(new Rect(2, 2, 29, 29)); }
    else if (state === 'off') { d.setFillColor(gray); d.fillEllipse(new Rect(12, 12, 9, 9)); }
    else {                                   // fut: 점선 동그라미
        d.setStrokeColor(gray); d.setLineWidth(3.6);
        for (let i = 0; i < 10; i++) {
            const a0 = i / 10 * Math.PI * 2, a1 = a0 + Math.PI * 2 / 10 * 0.55, p = new Path(), pts = [];
            for (let j = 0; j <= 4; j++) { const a = a0 + (a1 - a0) * j / 4; pts.push(new Point(16.5 + 12.5 * Math.cos(a), 16.5 + 12.5 * Math.sin(a))); }
            p.addLines(pts); d.addPath(p); d.strokePath();
        }
    }
    return (IMG[state] = d.getImage());
}
function txt(stack, s, size, weight, color, lines) {
    const t = stack.addText(String(s));
    t.font = weight === 'semibold' ? Font.semiboldSystemFont(size) : weight === 'bold' ? Font.boldSystemFont(size) : Font.mediumSystemFont(size);
    t.textColor = color; t.lineLimit = lines || 1;
    return t;
}
function messageWidget(msg) {
    const w = new ListWidget();
    w.setPadding(14, 16, 14, 16);
    txt(w, msg, 12, 'medium', SUB, 4);
    return w;
}

/* ---------------- 할 일 위젯 ---------------- */
function timeLabel(d) { const h = d.getHours(); return (h < 12 ? '오전 ' : '오후 ') + (h % 12 || 12) + ':' + pad(d.getMinutes()); }
async function todayEvents() {
    try {
        const now = new Date();
        return (await CalendarEvent.today([]))
            .filter(e => !String(e.calendar && e.calendar.title || '').startsWith('AT'))   // ATracker 기록은 빼고
            .filter(e => e.isAllDay || e.endDate > now)                                      // 아직 안 끝난 것
            .sort((a, b) => (b.isAllDay - a.isAllDay) || (a.startDate - b.startDate));
    } catch (e) { return []; }                // 캘린더 허용 안 하면 일정 없이
}
function eventPill(parent, e, width) {
    const p = parent.addStack();
    p.layoutHorizontally(); p.centerAlignContent();
    p.backgroundColor = SOFT; p.cornerRadius = 5; p.setPadding(4, 4, 4, 8);
    p.size = new Size(width, 22);
    const bar = p.addStack(); bar.size = new Size(3, 13); bar.cornerRadius = 1.5; bar.backgroundColor = new Color(calColor(e.calendar ? e.calendar.title : ''));
    p.addSpacer(5);
    txt(p, e.title || '(제목 없음)', 11.5, 'semibold', INK);
    p.addSpacer();
    p.addSpacer(6);
    txt(p, e.isAllDay ? '하루 종일' : timeLabel(e.startDate) + ' – ' + timeLabel(e.endDate), 10.5, 'medium', SUB);
}
function todoRow(parent, t, width, today) {
    const r = parent.addStack();
    r.layoutHorizontally(); r.centerAlignContent(); r.size = new Size(width, 20);
    const col = TODO_COLORS[t.category] || TODO_COLORS.gray;
    const im = r.addImage(boxImg(col, !!t.is_completed)); im.imageSize = new Size(12, 12);
    r.addSpacer(7);
    txt(r, t.content || '', 12.5, 'medium', t.is_completed ? SUB : INK);
    r.addSpacer();
    const late = lateOf(t, today);
    if (late) { r.addSpacer(4); txt(r, late, 10, 'medium', LATE); }
}
function dateTitle(d) { return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + DOW[d.getDay()] + '요일'; }

async function todoWidget(family, key) {
    const [rows, events] = await Promise.all([loadJSON('data/todos.json', key), todayEvents()]);
    const now = new Date(), today = ymd(now), list = todosToday(rows, today);
    const open = list.filter(t => !t.is_completed), done = list.filter(t => t.is_completed);
    const { w: W, h: H } = widgetSize(family), inner = W - 32;
    const w = new ListWidget();
    const main = w.addStack(); main.layoutVertically(); main.size = new Size(inner, 0);

    if (family !== 'large') {
        w.setPadding(13, 16, 11, 16);   // 글자 윗여백만큼 보정 → 위아래 흰 여백이 같게
        txt(main, dateTitle(now), 12.5, 'semibold', INK);
        main.addSpacer(7);
        const ev = events[0];
        if (ev) { eventPill(main, ev, inner); main.addSpacer(6); }
        const per = ev ? 3 : Math.max(3, Math.floor((H - 24 - 22) / 20));
        const items = open.concat(done).slice(0, per * 2);          // 한 일은 맨 뒤 (자리 남을 때만 보임)
        if (!items.length) { txt(main, '오늘 할 일 없음', 12, 'medium', SUB); return w; }
        const cols = main.addStack(); cols.layoutHorizontally(); cols.topAlignContent();
        const cw = (inner - 16) / 2;
        [items.slice(0, per), items.slice(per)].forEach((part, i) => {
            if (i) cols.addSpacer(16);
            const c = cols.addStack(); c.layoutVertically(); c.size = new Size(cw, 0);
            part.forEach(t => todoRow(c, t, cw, today));
        });
        return w;
    }

    // 큰 위젯: 일정 3개까지, 할 일은 분류별, 한 일은 맨 아래
    w.setPadding(16, 16, 14, 16);
    txt(main, dateTitle(now), 12.5, 'semibold', INK);
    main.addSpacer(7);
    let budget = H - 30 - 15 - 7;
    const evs = events.slice(0, 3);
    evs.forEach((e, i) => { if (i) main.addSpacer(4); eventPill(main, e, inner); budget -= 22 + (i ? 4 : 0); });
    if (evs.length) { main.addSpacer(10); budget -= 10; }
    if (!list.length) { txt(main, '오늘 할 일 없음', 12, 'medium', SUB); w.addSpacer(); return w; }
    const groups = Object.keys(TODO_COLORS).map(c => [c, open.filter(t => (t.category || 'gray') === c)]).filter(g => g[1].length);
    if (done.length) groups.push(['done', done]);
    for (const [c, items] of groups) {
        if (budget < 18 + 20) break;
        const g = main.addStack(); g.layoutVertically();
        const pill = g.addStack(); pill.layoutHorizontally(); pill.centerAlignContent(); pill.cornerRadius = 8; pill.setPadding(1.5, 8, 1.5, 8);
        if (c === 'done') { pill.backgroundColor = SOFT; txt(pill, '한 일', 10.5, 'semibold', SUB); }
        else {
            const col = TODO_COLORS[c];
            pill.backgroundColor = new Color(col, 0.22);
            const dot = pill.addStack(); dot.size = new Size(6, 6); dot.cornerRadius = 3; dot.backgroundColor = new Color(col);
            pill.addSpacer(5);
            txt(pill, TODO_CAT[c], 10.5, 'semibold', C(penInk(col, 0.38, 0.45), penInk(col, 0.78, 0.6)));
        }
        g.addSpacer(2); budget -= 18;
        for (const t of items) { if (budget < 20) break; todoRow(g, t, inner, today); budget -= 20; }
        main.addSpacer(5); budget -= 5;
    }
    w.addSpacer();
    return w;
}

/* ---------------- 퀘스트 위젯 (이번 주 해빗트래커) ---------------- */
async function questWidget(family, key) {
    const mj = await loadJSON('minjung/minjung.json', key);
    const log = mj.quest_log && typeof mj.quest_log === 'object' ? mj.quest_log : {};
    const now = new Date(), today = ymd(now), sun = addDays(today, -now.getDay());
    const days = [...Array(7)].map((_, i) => addDays(sun, i));
    const { w: W, h: H } = widgetSize(family), inner = W - 32, CW = 22, nameW = inner - CW * 7;
    const large = family === 'large';
    const w = new ListWidget();
    w.setPadding(10, 16, 10, 16);

    // 줄 만들기: 큰 위젯은 시간대 이름 줄 + 퀘스트, 중간은 퀘스트만 6개
    let lines = [];
    const groups = questRows(mj);
    if (large) groups.forEach(([label, qs]) => { lines.push({ label }); qs.forEach(q => lines.push({ q })); });
    else groups.forEach(([, qs]) => qs.forEach(q => lines.push({ q })));
    let room = H - 20 - 17;   // 중간: 6줄
    lines = lines.filter(l => { const h = l.label ? 18 : 20; if (room < h) return false; room -= h; return true; });
    while (lines.length && lines[lines.length - 1].label) lines.pop();   // 이름 줄만 덩그러니 남지 않게
    if (!lines.length) { txt(w, '퀘스트가 없어요', 12, 'medium', SUB); return w; }

    const grid = w.addStack(); grid.layoutHorizontally(); grid.topAlignContent();
    const names = grid.addStack(); names.layoutVertically(); names.size = new Size(nameW, 0);
    names.addSpacer(17);
    lines.forEach(l => {
        const r = names.addStack(); r.size = new Size(nameW, l.label ? 18 : 20); r.centerAlignContent(); r.layoutHorizontally();
        if (l.label) txt(r, l.label, 10, 'semibold', SUB);
        else txt(r, l.q.title + (large && l.q.kind === 'repeat' ? ' · ' + qRule(l.q) : ''), 12, 'medium', INK);
        r.addSpacer();
    });
    days.forEach((d, i) => {
        const col = grid.addStack(); col.layoutVertically(); col.size = new Size(CW, 0);
        if (d === today) { col.backgroundColor = SOFT; col.cornerRadius = 5; }
        const hd = col.addStack(); hd.size = new Size(CW, 17); hd.centerAlignContent();
        txt(hd, DOW[i], 10, d === today ? 'bold' : 'semibold', d === today ? INK : SUB);
        lines.forEach(l => {
            const c = col.addStack(); c.size = new Size(CW, l.label ? 18 : 20); c.centerAlignContent();
            if (!l.label) { const im = c.addImage(cellImg(questCell(l.q, d, today, log))); im.imageSize = new Size(11, 11); }
        });
    });
    return w;
}

/* ---------------- 오늘의 알림 위젯 (김민정 → 알림 · 매일 아침 바뀜) ---------------- */
const DEEP = C('#d68ea3', '#e9a5b7');          // 섹션 이름 · 럭키 아이템 · 일정 시각
const LINE = C('#efe6e9', '#3a3436');
const sItem = x => typeof x === 'string' ? { text: x } : (x || { text: '' });
const estLines = (t, perLine) => Math.max(1, Math.ceil(String(t).length / perLine));   // 대충 몇 줄인지 (자리 계산용)
function section(parent, label) {
    txt(parent, label, 10, 'semibold', DEEP);
    parent.addSpacer(5);
}
async function todayWidget(family, key) {
    const store = await loadJSON('minjung/letters.json', key);
    const now = new Date(), today = ymd(now), b = (store.briefs || {})[today];
    const { w: W, h: H } = widgetSize(family), inner = W - 32, large = family === 'large';
    const w = new ListWidget();
    w.setPadding(12, 16, 12, 16);   // 위아래 여백 줄임
    const main = w.addStack(); main.layoutVertically(); main.size = new Size(inner, 0);
    let budget = H - 24;

    // 머리: 날짜 · 날씨
    const head = main.addStack(); head.layoutHorizontally(); head.bottomAlignContent(); head.size = new Size(inner, 0);
    txt(head, dateTitle(now), 12.5, 'semibold', INK);
    head.addSpacer();
    const wx = b && b.weather;
    if (wx && wx.desc) txt(head, wx.desc + ' ' + wx.now + '° · ' + wx.min + '°/' + wx.max + '°' + (wx.rain ? ' · 비 ' + wx.rain + '%' : ''), 10.5, 'medium', SUB);
    main.addSpacer(12); budget -= 15 + 12;
    if (!b) { txt(main, '아직 오늘의 알림이 없어요', 12, 'medium', SUB); w.addSpacer(); return w; }

    // 시온 말풍선 (메시지 창처럼 왼쪽에 쌓임)
    const bubbleBg = C(BUBBLE[0], BUBBLE[1]);
    const lines = (b.sion || []).map(x => sItem(x).text).filter(Boolean).slice(0, large ? 3 : 2);
    lines.forEach((t, i) => {
        if (i) main.addSpacer(5);
        const row = main.addStack(); row.layoutHorizontally();
        const bb = row.addStack(); bb.setPadding(6, 11, 6, 11); bb.cornerRadius = 13; bb.backgroundColor = bubbleBg;
        if (BUBBLE_LINE) { bb.borderColor = C(BUBBLE_LINE[0], BUBBLE_LINE[1]); bb.borderWidth = 1; }
        txt(bb, t, 12.5, 'medium', INK, 2);
        row.addSpacer();
        budget -= 28 + (estLines(t, 26) > 1 ? 15 : 0) + (i ? 5 : 0);
    });
    if (lines.length) { main.addSpacer(17); budget -= 17; }

    // 운세
    const f = b.fortune;
    if (f && f.rank) {
        section(main, 'FORTUNE'); budget -= 17;
        const ko = (f.ko && f.ko.length ? f.ko : f.jp) || [];
        const lucky = ko.length > 1 ? ko[ko.length - 1] : '', body = lucky ? ko.slice(0, -1) : ko;
        const card = main.addStack(); card.layoutHorizontally(); card.topAlignContent(); card.size = new Size(inner, 0);
        card.setPadding(12, 11, 12, 11); card.cornerRadius = 8; card.borderColor = LINE; card.borderWidth = 1;
        const rk = card.addStack(); rk.size = new Size(36, 36); rk.cornerRadius = 18; rk.backgroundColor = new Color(QUEST); rk.centerAlignContent();
        rk.addSpacer(); txt(rk, String(f.rank), 15, 'bold', Color.white()); txt(rk, '위', 9.5, 'semibold', Color.white()); rk.addSpacer();
        card.addSpacer(10);
        const tx = card.addStack(); tx.layoutVertically();
        txt(tx, (f.sign || '') + ' · おは朝', 10, 'medium', SUB); tx.addSpacer(3);
        let h = 13 + 3;
        const maxBody = large ? 3 : 1;
        body.slice(0, maxBody).forEach(t => { txt(tx, t, 12, 'medium', INK, large ? 2 : 1); h += 16 * Math.min(large ? 2 : 1, estLines(t, 25)); });
        if (lucky) { tx.addSpacer(3); txt(tx, '♡ 럭키 아이템 · ' + lucky, 11, 'medium', DEEP, 1); h += 17; }
        budget -= Math.max(36, h) + 24 + 17;
        main.addSpacer(17);
    }

    // 오늘 (일정 · D-day)
    if (large && budget >= 17 + 22) {
        section(main, 'TODAY'); budget -= 17;
        const rows = (b.schedule || []).map(e => [e.time || '', e.title || '']).concat((b.ddays || []).map(d => ['D-' + (d.left || 'DAY'), d.title || '']));
        if (!rows.length) txt(main, '오늘 일정이 없어요', 12, 'medium', SUB);
        rows.forEach(([a, t]) => {
            if (budget < 22) return;
            const r = main.addStack(); r.layoutHorizontally(); r.centerAlignContent(); r.size = new Size(inner, 22);
            const tm = r.addStack(); tm.size = new Size(58, 22); tm.centerAlignContent(); txt(tm, a, 10.5, 'semibold', DEEP); tm.addSpacer();
            txt(r, t, 12, 'medium', INK); r.addSpacer();
            budget -= 22;
        });
    }
    return w;   // 위아래 여백 같게 (세로 가운데)
}

// 시작: 위의 const 들이 다 준비된 뒤에
await main();
