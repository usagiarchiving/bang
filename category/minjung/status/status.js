/* ==========================================================================
   Status — 시온(고양이, 왼쪽 · 민트)이랑 민정(토끼, 오른쪽 · 분홍)이 같이 있는 방
   - 3D 무대·캐릭터·꾸미기·놀이는 Fluffy Poly Pals 코드(index.html 안), 여기서는 Status 기능만
   - 민정: ATracker '이동'이 뜰 때마다 집 ↔ 외출 (새벽 5시엔 집에서 시작, 직접 고르면 그때부터 다시 셈)
           하는 일: 캘린더(아이폰·ATracker)에서 지금 진행 중인 것을 자동으로(숙면·공부·독서·마음·운동·작업·취미), 꾹 눌러 직접 고르면 그게 먼저
   - 시온: 지금 하는 일·한마디·기분은 AI(GitHub Actions letter.py status, Gemini 3번 키부터)
           기분은 게임처럼 정해 둔 8가지(상태이상) → 기분마다 눈·몸짓·혼자 하는 몸짓·만졌을 때 대사(BANG → Status)가 바로 나옴
   - 방: 거실·침실·부엌·서재 (하는 일에 맞춰: 숙면 → 침실, 공부·작업·독서 → 서재, etc.에 요리·밥 → 부엌)
   - 설정은 김민정 기록 settings.status, AI 상태는 minjung/letters.json 의 status (부모 화면의 window.__mjStatus)
   ========================================================================== */
(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const P = (() => { try { return parent !== window && parent.__mjStatus ? parent.__mjStatus : null; } catch (e) { return null; } })();
  const close = () => { if (P) P.close(); else history.back(); };
  $('#hmBack').addEventListener('click', close);
  document.addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (!$('#stPop').hidden) closeCard(); else if (openSheet) closeSheets(); else close(); });

  const H = window.HOME;
  const SI = 0, MJ = 1;      // 3D 캐릭터 순서: 0 = 시온(고양이, 왼쪽), 1 = 민정(토끼, 오른쪽)
  const pad = n => String(n).padStart(2, '0');
  const DOW = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hm = t => { const d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const X_ICON = '<svg viewBox="0 0 24 24" width="14" height="14"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.6"><path d="M19 5L5 19"/><path d="M19 19L5 5"/></g></svg>';
  const gl = $('#gl');

  /* ---------------- 설정 ---------------- */
  const BG = [
    ['living', '거실'], ['bedroom', '침실'], ['kitchen', '부엌'], ['study', '서재'],
    ['berry', '분홍 방'], ['cozy', '벽난로 거실'], ['room', '밤 거실'],
    ['grass', '숲 잔디밭'], ['meadow', '초원'], ['sunset', '노을 들판'], ['night', '밤 캠핑'],
    ['snowday', '맑은 눈밭'], ['snow', '눈 오는 숲'], ['xmas', '크리스마스 마을'], ['aurora', '오로라 언덕'], ['pond', '얼음 호수'], ['cabin', '모닥불 오두막']
  ];
  const OUR_ROOMS = new Set(['living', 'bedroom', 'kitchen', 'study']);
  const SITS = [
    ['home_day', '집 · 낮'], ['home_eve', '집 · 저녁'], ['home_night', '집 · 밤'], ['sleep', '잠'],
    ['out_day', '같이 외출 · 낮'], ['out_eve', '같이 외출 · 저녁'], ['out_night', '같이 외출 · 밤']
  ];
  // 민정이 하는 일 (아이폰 캘린더 이름과 같게) — 캘린더에서 자동으로 고르고, 꾹 눌러 직접 고를 수도
  const ACTS = ['숙면', '공부', '독서', '마음', '운동', '작업', '취미', 'etc.'];
  const winter = () => { const m = new Date().getMonth(); return m === 11 || m <= 1; };
  const defMap = () => {
    const w = winter();
    return { home_day: 'living', home_eve: 'living', home_night: 'living', sleep: 'bedroom',
      out_day: w ? 'snowday' : 'grass', out_eve: w ? 'xmas' : 'sunset', out_night: w ? 'aurora' : 'night' };
  };
  // 시온 기분 (게임 상태이상처럼): 눈 · 처음 몸짓 · 혼자 하는 몸짓 · 만졌을 때 눈/몸짓 — 대사는 BANG → Status
  const MOODS = {
    calm:      { ko: '평온',      eye: 'half',   enter: 'sway',    idle: ['sway', 'tilt', 'stretch'], tf: 'smile',  tm: 'tilt' },
    happy:     { ko: '기분 좋음', eye: 'smile',  enter: 'hop',     idle: ['hop', 'clap', 'sway'],     tf: 'smile',  tm: 'hop' },
    love:      { ko: '애정',      eye: 'smile',  enter: 'hug',     idle: ['sway', 'facebow', 'hug'],  tf: 'smile',  tm: 'sway' },
    surprised: { ko: '놀람',      eye: 'dot',    enter: 'jump',    idle: ['tilt', 'shiver'],          tf: 'dot',    tm: 'jump' },
    sleepy:    { ko: '졸림',      eye: 'sleepy', enter: 'stretch', idle: ['sway', 'stretch'],         tf: 'sleepy', tm: 'sway' },
    bored:     { ko: '지루함',    eye: 'flat',   enter: 'tilt',    idle: ['tilt', 'sway'],            tf: 'flat',   tm: 'tilt' },
    sulky:     { ko: '삐짐',      eye: 'flat',   enter: 'shake',   idle: ['shake'],                   tf: 'flat',   tm: 'shake' },
    tired:     { ko: '피곤',      eye: 'half',   enter: 'stretch', idle: ['stretch', 'sway'],         tf: 'half',   tm: 'sway' }
  };
  const PAIR = new Set(['hug', 'highfive', 'facebow']);
  const TOUCH_FALLBACK = ['…….', '……왜요.'];
  const TIME_FALLBACK = '08:00 일어났어요, 여보? ……나는 더 잘 건데. 이리 와서 같이 자요.\n12:00 배고프다……. 뭐 맛있는 거 없어요? 당신이 직접 먹여주는 걸로.\n18:00 이제 왔네요. 늦었잖아. ……오늘 하루 종일, 당신 생각만 했는데.\n23:00 졸리다. ……이리 와요.';
  const moodCfg = () => { try { return (P && P.moods && P.moods()) || {}; } catch (e) { return {}; } };

  let cfg = {};
  try { cfg = (P && P.cfg()) || {}; } catch (e) {}
  if (!P) { try { cfg = JSON.parse(localStorage.getItem('mj-status-cfg') || '{}') || {}; } catch (e) {} }
  const moveWords = () => (cfg.rules && Array.isArray(cfg.rules.move) && cfg.rules.move.length ? cfg.rules.move : ['이동']);
  const names = () => {
    const base = (P && P.names && P.names()) || ['김민정', '하시온'];   // [민정, 시온]
    return { mj: (cfg.names && cfg.names.mj) || base[0], si: (cfg.names && cfg.names.si) || base[1] };
  };
  const short = n => { n = String(n || ''); return /^[가-힣]{3}$/.test(n) ? n.slice(1) : n; };   // 김민정 → 민정, 하시온 → 시온
  let saveT = 0, saveMsg = '';
  function setCfg(patch, msg) {
    Object.keys(patch).forEach(k => { if (patch[k] === undefined) delete cfg[k]; else cfg[k] = patch[k]; });
    saveMsg = msg || saveMsg || 'Status 설정';
    clearTimeout(saveT);
    saveT = setTimeout(() => {
      const keep = Object.assign({}, cfg); delete keep.look;
      if (P) P.set(keep, saveMsg); else try { localStorage.setItem('mj-status-cfg', JSON.stringify(keep)); } catch (e) {}
      saveMsg = '';
    }, 900);
  }

  /* ---------------- AI 상태 (letters.json 의 status) ---------------- */
  // { me: { acts, etc, at }, sion_note, ctx, sion: { act, line, mood, at, model }, log: [] }
  const ai = () => { try { return (P && P.ai && P.ai.get()) || {}; } catch (e) { return {}; } };
  const fresh = (t, h) => t && Date.now() - Date.parse(t) < (h || 3) * 3600000;
  let thinking = false;

  /* ---------------- 시간대 · 날씨 ---------------- */
  let sun = null, wx = null;
  const WMO = [[[0], '맑음'], [[1, 2], '구름 조금'], [[3], '흐림'], [[45, 48], '안개'], [[51, 53, 55, 56, 57], '이슬비'], [[61, 63, 65, 66, 67], '비'], [[71, 73, 75, 77, 85, 86], '눈'], [[80, 81, 82], '소나기'], [[95, 96, 99], '뇌우']];
  const wdesc = c => (WMO.find(([cs]) => cs.includes(c)) || [0, ''])[1];
  async function loadWeather() {
    let pl = null; try { pl = P && P.place(); } catch (e) {}
    pl = pl && pl.lat ? pl : { name: '부산 동구', lat: 35.1295, lon: 129.0454 };
    try {
      const r = await fetch('https://api.open-meteo.com/v1/forecast?latitude=' + pl.lat + '&longitude=' + pl.lon +
        '&current=temperature_2m,weather_code&daily=sunrise,sunset&timezone=Asia%2FSeoul&forecast_days=1');
      if (!r.ok) return;
      const j = await r.json();
      sun = { rise: new Date(j.daily.sunrise[0] + ':00+09:00').getTime(), set: new Date(j.daily.sunset[0] + ':00+09:00').getTime() };
      wx = { t: Math.round(j.current.temperature_2m), d: wdesc(j.current.weather_code) };
    } catch (e) {}
  }
  function phase() {
    const now = Date.now();
    if (sun && sun.rise && sun.set) {
      if (now < sun.rise - 20 * 60000 || now > sun.set + 45 * 60000) return 'night';
      if (now >= sun.set - 70 * 60000) return 'eve';
      return 'day';
    }
    const h = new Date().getHours() + new Date().getMinutes() / 60;
    return h >= 7 && h < 17 ? 'day' : h >= 17 && h < 19.5 ? 'eve' : 'night';
  }
  const PH = { day: '낮', eve: '저녁', night: '밤' };

  /* ---------------- 캘린더 (아이폰 + ATracker): 이동 → 집/외출, 지금 진행 중인 일 → 하는 일 자동 ---------------- */
  let moves = [], calNow = [];
  const isAT = e => /^AT/i.test(e.cal || '') || /\(Hash ID:\s*\d+\)/i.test(e.note || '');
  const isSleep = e => /sleep/i.test(e.cal || '') || /sleep|수면|숙면/i.test(e.title || '');
  const at = (d, t) => new Date(d + 'T' + t + ':00+09:00').getTime();
  async function loadCal() {
    if (!P || !P.readJSON) return;
    let cal = null;
    try { cal = await P.readJSON('diary/calendar.json', {}); } catch (e) { return; }
    const now = Date.now(), W = moveWords(), ev = ((cal && cal.events) || []).filter(e => !e.allDay && e.start);
    moves = ev.filter(e => isAT(e) && W.some(w => String(e.title || '').includes(w)))
      .map(e => ({ s: at(e.date, e.start), t: e.start + ' ' + (e.title || '') }))
      .filter(x => x.s > now - 3 * 86400000 && x.s <= now + 60000)
      .sort((a, b) => a.s - b.s);
    // 지금 진행 중(끝난 지 10분 안)인 일정·ATracker 기록 → 하는 일
    const acts = new Set();
    ev.forEach(e => {
      const s = at(e.date, e.start), en = at(e.endDate || e.date, e.end || e.start);
      if (!(s <= now && en >= now - 10 * 60000)) return;
      if (isSleep(e)) { acts.add('숙면'); return; }
      ACTS.forEach(a => { if (a !== 'etc.' && a !== '숙면' && (e.cal === a || String(e.title || '').includes(a))) acts.add(a); });
    });
    calNow = [...acts];
  }
  function dayStart() { const d = new Date(); if (d.getHours() < 5) d.setDate(d.getDate() - 1); d.setHours(5, 0, 0, 0); return d.getTime(); }
  function meState() {
    const manual = cfg.me === 'home' || cfg.me === 'out';
    const t0 = manual ? (Date.parse(cfg.meAt || '') || 0) : dayStart();
    const after = moves.filter(m => m.s > t0);
    let st = manual ? cfg.me : 'home';
    after.forEach(() => { st = st === 'home' ? 'out' : 'home'; });
    return { st, manual, n: after.length, last: after[after.length - 1] || null, t0 };
  }
  // 민정이 하는 일: 꾹 눌러 고른 게 3시간 안이면 그것, 아니면 캘린더에서 자동
  function myNow() {
    const m = ai().me || {};
    if (m.at && !m.auto && fresh(m.at, 3)) return { acts: (m.acts || []).filter(a => a !== 'etc.'), etc: m.etc || '', auto: false };
    return { acts: calNow.slice(), etc: '', auto: true };
  }

  /* ---------------- 지금 상황 → 누가 보일지 · 배경 ---------------- */
  function actRoom(me) {
    if (me.acts.includes('숙면')) return 'bedroom';
    if (['공부', '작업', '독서'].some(a => me.acts.includes(a))) return 'study';
    if (/요리|밥|식사|설거지|커피|차/.test(me.etc)) return 'kitchen';
    return '';
  }
  let dressing = false, lastKey = '', lastPh = '';
  function situation() {
    const ms = meState(), my = myNow();
    const me = ms.st, si = cfg.si === 'out' ? 'out' : 'home', ph = phase();
    let mode = cfg.mode === 'together' || cfg.mode === 'sleep' ? cfg.mode : 'home';
    if (mode === 'home' && me === 'home' && my.acts.includes('숙면')) mode = 'sleep';     // 숙면이면 잠
    const key = mode === 'together' ? 'out_' + ph : mode === 'sleep' ? 'sleep' : 'home_' + ph;
    const inSi = mode === 'together' || si === 'home', inMj = mode === 'together' || me === 'home';
    const map = Object.assign(defMap(), cfg.map || {});
    const room = mode === 'home' && inMj && cfg.byAct !== false ? actRoom(my) : '';
    return { me, si, ph, mode, key, inSi, inMj, bg: room || map[key], my, ms };
  }
  function apply(force) {
    const s = situation();
    window.HOME_PHASE = s.ph;
    if (H) {
      if (H.GS.bg !== s.bg) H.set('bg', s.bg);
      else if (lastPh && lastPh !== s.ph && OUR_ROOMS.has(s.bg)) H.rebuild();   // 시간대가 바뀌면 창밖·불빛 다시
      if (!dressing) H.presence(s.inSi, s.inMj);
    }
    lastPh = s.ph;
    applyFaces();
    drawTop(s);
    const k = s.key + s.inSi + s.inMj;
    if (force || k !== lastKey) { lastKey = k; if (!thinking && !force) say(...openLine(s)); }
    if (openSheet === 'sit') drawSit();
    placeDialog();
  }

  /* ---------------- 위: 날짜 · 상태창 (김민정 칩 모양) ---------------- */
  const mood = () => { const sio = ai().sion || {}; return sio.mood && MOODS[sio.mood] && fresh(sio.at) ? sio.mood : 'calm'; };
  function sumText(s) {
    const n = names();
    if (s.mode === 'together') return '같이 외출';
    if (s.mode === 'sleep') return '자는 중';
    if (s.inSi && s.inMj) return '둘 다 집';
    if (!s.inSi && !s.inMj) return '둘 다 외출';
    return short(s.inMj ? n.si : n.mj) + ' 외출 중';
  }
  function drawTop(s) {
    s = s || situation();
    const d = new Date(), n = names(), sio = ai().sion || {};
    $('#hmChip').textContent = `${d.getMonth() + 1}.${pad(d.getDate())} ${DOW[d.getDay()]} ${pad(d.getHours())}:${pad(d.getMinutes())}` + (wx ? ` · ${wx.d} ${wx.t}°` : '');
    const where = (inn, own) => s.mode === 'together' ? '외출' : inn ? '집' : own === 'out' ? '외출' : '집';
    const siAct = thinking ? '생각 중…' : (sio.act && fresh(sio.at, 6) ? sio.act : (s.inSi ? '꾹 눌러서 물어보기' : ''));
    const myActs = s.my.acts.concat(s.my.etc ? [s.my.etc] : []).join(', ');
    const mjAct = myActs || (s.inMj ? '꾹 눌러서 고르기' : '');
    const m = mood(), room = OUR_ROOMS.has(s.bg) ? ' · ' + (BG.find(b => b[0] === s.bg) || [0, ''])[1] : '';
    $('#stStatus').innerHTML = `
      <button class="st-sum" type="button" data-open-sit>${esc(sumText(s))} · ${PH[s.ph]}${esc(room)}${s.ms.manual ? '' : ' <span class="st-auto">자동</span>'}</button>
      <button class="st-row si${s.inSi ? '' : ' out'}" type="button" data-card="${SI}"><b>${esc(short(n.si))}</b><span class="st-where">${where(s.inSi, s.si)}</span><span class="st-act${thinking ? ' wait' : ''}">${esc(siAct)}</span>${s.inSi ? `<i class="st-mood m-${m}">${MOODS[m].ko}</i>` : ''}</button>
      <button class="st-row mj${s.inMj ? '' : ' out'}" type="button" data-card="${MJ}"><b>${esc(short(n.mj))}</b><span class="st-where">${where(s.inMj, s.me)}</span><span class="st-act">${esc(mjAct)}</span>${s.my.auto && s.my.acts.length ? '<i class="st-mood m-auto">자동</i>' : ''}</button>`;
    const sl = document.querySelectorAll('#slotSeg button');
    if (sl[SI]) sl[SI].textContent = short(n.si);
    if (sl[MJ]) sl[MJ].textContent = short(n.mj);
  }
  $('#stStatus').addEventListener('click', e => {
    if (e.target.closest('[data-open-sit]')) return showSheet('sit');
    const r = e.target.closest('[data-card]'); if (r) openCard(+r.dataset.card);
  });

  /* ---------------- 대사창 (캐릭터 발밑 · 시온 민트, 민정 분홍) ---------------- */
  const LINES = {
    day: ['왔어요? 옆에 앉아요.', '오늘 뭐 하고 놀까요.', '심심했는데, 잘 왔네요.'],
    eve: ['저녁 뭐 먹을래요?', '오늘 하루 어땠어요.', '해 지네요. 같이 있어요.'],
    night: ['오늘도 수고했어요. 이리 와요.', '졸리죠? 조금만 더 같이 있어요.', '불 끄고 같이 누울까요.']
  };
  // 들어올 때 시간대 대사 (BANG → Status, '08:00 대사' 한 줄씩): 그 시각부터 50분 안에 들어오면
  function timeLine() {
    const txt = moodCfg().time || TIME_FALLBACK, now = new Date(), mins = now.getHours() * 60 + now.getMinutes();
    for (const l of String(txt).split('\n')) {
      const m = /^\s*(\d{1,2}):(\d{2})\s+(.+)$/.exec(l); if (!m) continue;
      const t = +m[1] * 60 + +m[2], d = mins - t;
      if (d >= -10 && d <= 50) return m[3].replace(/[(（][^)）]*[)）]/g, '').trim();
    }
    return '';
  }
  function openLine(s, first) {
    const n = names(), sio = ai().sion || {};
    if (first && s.inSi) { const tl = timeLine(); if (tl) return [n.si, tl, SI]; }
    if (s.inSi && sio.line && fresh(sio.at)) return [n.si, sio.line, SI];
    if (s.mode === 'together') return [n.si, s.ph === 'night' ? '밤공기 좋네요. 손 줘요.' : '같이 나오니까 좋네요.', SI];
    if (s.mode === 'sleep' && s.inSi && s.inMj) return [n.si, '잘 자요. 내일 봐요.', SI];
    if (s.inSi && s.inMj) return [n.si, pick(LINES[s.ph]), SI];
    if (s.inSi) return [n.si, '보고 싶은데. 언제 와요?', SI];
    if (s.inMj) return [n.mj, short(n.si) + '이 아직 밖이야… 조금만 기다리자.', MJ];
    return ['', '지금은 둘 다 밖이에요. 불 꺼진 빈 집.', -1];
  }
  let typer = 0;
  function say(name, text, who) {
    $('#hmName').textContent = name || '';
    $('#hmDialog').classList.toggle('si', who === SI);
    const el = $('#hmSay'), t = String(text || '');
    clearInterval(typer);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = t; return; }
    let i = 0; el.textContent = '';
    typer = setInterval(() => { i += 1; el.textContent = t.slice(0, i); if (i >= t.length) clearInterval(typer); }, 28);
  }
  const clip = (t, n) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
  $('#hmDialog').addEventListener('click', () => say(...openLine(situation())));
  // 대사창은 캐릭터 발밑에 (아래가 너무 좁으면 화면 아래)
  const v3 = typeof THREE !== 'undefined' ? new THREE.Vector3() : null;
  function placeDialog() {
    const box = $('.hm-bottom'); if (!box) return;
    if (!H || !v3 || document.body.classList.contains('sheet-open')) { box.style.top = ''; box.style.bottom = ''; return; }
    const r = gl.getBoundingClientRect(); let y = 0;
    H.chars.forEach(c => { if (!c.root.visible) return; c.root.getWorldPosition(v3); v3.y = 0; v3.project(H.camera); y = Math.max(y, r.top + (1 - v3.y) / 2 * r.height); });
    if (!y) { box.style.top = ''; box.style.bottom = ''; return; }
    const h = box.offsetHeight || 80;
    box.style.top = Math.round(Math.min(y + 40, innerHeight - h - 14)) + 'px';
    box.style.bottom = 'auto';
  }
  addEventListener('resize', () => setTimeout(placeDialog, 50));

  /* ---------------- 표정 ----------------
     시온: 기분대로 · 민정(토끼): 까만 콩 ↔ 웃는 눈 랜덤 · 둘 다 침실이나 잠이면 졸린 눈
     민정 카드에서 표정을 직접 고르면 1시간 유지 · 민정 입은 기본(웃음), ㅡ ㅡ·점 눈일 땐 ㅅ (ㅡㅅㅡ) */
  const MJ_FACES = [['auto', '자동'], ['bean', '까만 콩'], ['smile', '웃는'], ['sleepy', '졸린'], ['flat', 'ㅡ ㅡ'], ['dot', '점']];
  const FACE_HOLD = 3600000;
  let baseEye = [null, null], baseMouth = [null, null], faceTemp = null, faceT = 0, mjEye = 'bean', mjT = 0;
  const mjManual = () => cfg.mjFace && cfg.mjFaceAt && Date.now() - Date.parse(cfg.mjFaceAt) < FACE_HOLD ? cfg.mjFace : '';
  const sleepyNow = s => s.mode === 'sleep' || s.bg === 'bedroom';
  function applyFaces() {
    if (!H || !H.face || dressing) return;
    if (baseEye[SI] == null) {
      baseEye = [(H.CS[SI] && H.CS[SI].eye) || 'half', (H.CS[MJ] && H.CS[MJ].eye) || 'bean'];
      baseMouth = [(H.CS[SI] && H.CS[SI].mouth) || 'cat', (H.CS[MJ] && H.CS[MJ].mouth) || 'smile'];
    }
    const s = situation();
    H.face(SI, faceTemp || (sleepyNow(s) ? 'sleepy' : MOODS[mood()].eye));
    const e = mjManual() || (sleepyNow(s) ? 'sleepy' : mjEye);
    H.face(MJ, e, e === 'flat' || e === 'dot' ? 'arch' : baseMouth[MJ]);
  }
  function mjBlinkLoop() {
    clearTimeout(mjT);
    mjT = setTimeout(mjBlinkLoop, 4000 + Math.random() * 7000);
    mjEye = Math.random() < 0.5 ? 'bean' : 'smile';
    applyFaces();
  }

  /* ---------------- 시온: 몸짓 · 혼자 하는 몸짓 · 만졌을 때 반응 ---------------- */
  function play(motion) {
    if (!H || !motion) return;
    const c = H.chars;
    if (PAIR.has(motion)) { if (c[SI].root.visible && c[MJ].root.visible) H.act(motion); else if (c[SI].root.visible) H.act('sway', c[SI]); }
    else if (c[SI].root.visible) H.act(motion, c[SI]);
  }
  let lastTouch = '';
  function touchSion() {
    const m = mood(), M = MOODS[m], list = ((moodCfg().touch || {})[m] || []).filter(Boolean);
    const pool = list.length ? list : TOUCH_FALLBACK;
    let line = pick(pool); if (pool.length > 1 && line === lastTouch) line = pick(pool.filter(x => x !== lastTouch));
    lastTouch = line;
    bubble(line.replace(/[(（][^)）]*[)）]/g, '').trim() || '…');
    faceTemp = M.tf; applyFaces(); clearTimeout(faceT); faceT = setTimeout(() => { faceTemp = null; applyFaces(); }, 2600);
    play(M.tm);
  }
  window.HOME_TAP = i => {
    if (i === SI) { touchSion(); return true; }       // 시온: 점프 대신 말풍선 반응
    const n = names(), l = P && P.myLine ? P.myLine() : '';
    say(n.mj, clip(l, 90) || '…', MJ);
    return false;
  };
  let lastMoodAt = '';
  function onNewSion() {
    const sio = ai().sion || {};
    applyFaces();
    if (sio.at && sio.at !== lastMoodAt) { lastMoodAt = sio.at; setTimeout(() => play(MOODS[mood()].enter), 600); }
  }
  function idleLoop() {
    setTimeout(idleLoop, 30000 + Math.random() * 30000);
    if (!H || openSheet || !$('#stPop').hidden || document.hidden) return;
    const s = situation();
    if (!s.inSi || s.mode === 'sleep') return;
    play(pick(MOODS[mood()].idle));
  }

  /* ---------------- 말풍선 (시온 머리 위, 꼬리는 가운데 아래) ---------------- */
  const bub = document.createElement('div');
  bub.className = 'st-bubble'; bub.hidden = true;
  bub.innerHTML = '<span></span>';
  document.body.appendChild(bub);
  let bubT = 0, bubRaf = 0;
  function bubble(text) {
    bub.firstChild.textContent = text;
    bub.hidden = false; bub.classList.remove('off');
    clearTimeout(bubT); bubT = setTimeout(() => { bub.classList.add('off'); bubT = setTimeout(() => { bub.hidden = true; }, 250); }, 3600);
    cancelAnimationFrame(bubRaf);
    const track = () => {
      if (bub.hidden || !H || !v3) return;
      const r = gl.getBoundingClientRect();
      H.chars[SI].root.getWorldPosition(v3); v3.y += 2.55; v3.project(H.camera);
      bub.style.left = (r.left + (v3.x + 1) / 2 * r.width) + 'px';
      bub.style.top = (r.top + (1 - v3.y) / 2 * r.height) + 'px';
      bubRaf = requestAnimationFrame(track);
    };
    track();
  }

  /* ---------------- 시온 AI: 지금 뭐 하는지 · 한마디 · 기분 ---------------- */
  async function askSion(why) {
    if (!P || !P.ai || thinking) return;
    if (!P.ai.hasToken()) { say('', 'GitHub 토큰이 있어야 시온한테 물어볼 수 있어요.', -1); return; }
    const s = situation(), n = names(), before = (ai().sion || {}).at || '';
    thinking = true; drawTop(s); say(n.si, '…', SI);
    try {
      await P.ai.write('Status: ' + (why || '시온 상태'), st => {
        st.ctx = { mode: s.mode, me: s.inMj ? 'home' : 'out', si: s.inSi ? 'home' : 'out', ph: s.ph, bg: (BG.find(b => b[0] === s.bg) || [0, ''])[1], weather: wx ? `${wx.d} ${wx.t}°` : '', at: new Date().toISOString() };
        if (s.my.auto) st.me = { acts: s.my.acts, etc: '', at: new Date().toISOString(), auto: true };   // 캘린더에서 자동으로 고른 것도 시온이 알게
      });
      await P.ai.run();
    } catch (e) { console.error(e); }
    thinking = false;
    const st = ai();
    if (st.sion && st.sion.at && st.sion.at !== before) { apply(); say(n.si, st.sion.line || '…', SI); onNewSion(); }
    else { apply(); say('', '시온이 대답을 못 했어요. 잠시 뒤 다시 꾹 눌러 주세요.', -1); }
  }

  /* ---------------- 꾹 누르면 상태 카드 ---------------- */
  let lp = null;
  function pickChar(x, y) {
    if (!H || !H.camera || !v3) return -1;
    const r = gl.getBoundingClientRect();
    const rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2((x - r.left) / r.width * 2 - 1, -((y - r.top) / r.height) * 2 + 1), H.camera);
    let best = -1, dist = Infinity;
    H.chars.forEach((c, i) => {
      if (!c.root.visible) return;
      const hit = rc.intersectObject(c.root, true)[0];
      if (hit && hit.distance < dist) { dist = hit.distance; best = i; }
    });
    if (best >= 0) return best;
    const vis = H.chars.map((c, i) => c.root.visible ? i : -1).filter(i => i >= 0);
    if (vis.length === 1) return vis[0];
    return vis.length ? (x < r.left + r.width / 2 ? 0 : 1) : -1;
  }
  gl.addEventListener('pointerdown', e => {
    clearTimeout(lp && lp.t);
    const x = e.clientX, y = e.clientY;
    lp = { x, y, t: setTimeout(() => { lp = null; const i = pickChar(x, y); if (i >= 0) { if (navigator.vibrate) try { navigator.vibrate(12); } catch (er) {} openCard(i); } }, 520) };
  });
  gl.addEventListener('pointermove', e => { if (lp && Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 9) { clearTimeout(lp.t); lp = null; } });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => gl.addEventListener(ev, () => { if (lp) { clearTimeout(lp.t); lp = null; } }));

  let card = null;
  function openCard(who) {
    closeSheets(true);
    const st = ai(), s = situation(), me = st.me || {};
    card = { who, acts: new Set(s.my.auto ? s.my.acts : (me.acts || [])), etc: s.my.auto ? '' : (me.etc || ''), note: st.sion_note || '' };
    if (card.etc) card.acts.add('etc.');
    drawCard();
    $('#stPop').hidden = false;
  }
  function closeCard() { $('#stPop').hidden = true; card = null; }
  function seg(k, opts, cur) {
    return `<div class="st-seg" data-k="${k}">${opts.map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${v === cur}">${esc(l)}</button>`).join('')}</div>`;
  }
  function drawCard() {
    if (!card) return;
    const s = situation(), n = names(), st = ai(), el = $('#stCard');
    el.className = 'st-card ' + (card.who === SI ? 'si' : 'mj');
    const head = (title, sub) => `<div class="st-card-h"><span class="st-tag">${esc(title)}</span><span class="st-sub">${esc(sub)}</span><button class="hm-x" type="button" data-x aria-label="닫기">${X_ICON}</button></div>`;
    if (card.who === MJ) {
      const meCur = s.ms.manual ? cfg.me : 'auto';
      const fCur = mjManual() || 'auto';
      el.innerHTML = head(short(n.mj), '지금 뭐 해?') + `
        <div class="st-f col"><span>표정 (고르면 1시간 유지${fCur !== 'auto' ? ' · ' + hm(Date.parse(cfg.mjFaceAt) + FACE_HOLD) + '까지' : ''})</span>${seg('face', MJ_FACES, fCur)}</div>
        <div class="st-f"><span>어디</span>${seg('me', [['auto', '자동'], ['home', '집'], ['out', '외출']], meCur)}</div>
        <p class="st-hint">${s.ms.manual ? hm(s.ms.t0) + '에 직접 고른 뒤로' : '오늘 새벽 5시부터'} ATracker '이동' ${s.ms.n}번 → 지금 ${s.me === 'out' ? '외출' : '집'}</p>
        <div class="st-f col"><span>하는 일 (여러 개)</span><div class="st-chips">${ACTS.map(a => `<button type="button" data-act="${esc(a)}" aria-pressed="${card.acts.has(a)}">${esc(a)}</button>`).join('')}</div>
          <p class="st-hint">${s.my.auto ? (calNow.length ? `캘린더에서 지금: ${esc(calNow.join(', '))} → 자동으로 골라 뒀어요` : '캘린더에 지금 진행 중인 일이 없어요') : '직접 고른 게 3시간 동안 먼저 보여요'} · ATracker Sleep은 숙면</p></div>
        <label class="st-f col"${card.acts.has('etc.') ? '' : ' hidden'} id="stEtcBox"><span>etc. — 직접 쓰기 (시온이 읽고 알아서 판단해요)</span><textarea class="st-in" id="stEtc" rows="2" maxlength="200" placeholder="예: 과제 마감이라 예민함, 말 걸면 짧게 대답할 듯">${esc(card.etc)}</textarea></label>
        <div class="st-btns"><button class="st-btn ghost" type="button" data-x>닫기</button><button class="st-btn main" type="button" data-save-me>저장하고 시온한테 알리기</button></div>`;
    } else {
      const sio = st.sion || {}, m = mood();
      el.innerHTML = head(short(n.si), sio.at ? hm(sio.at) + ' 기준' : 'AI가 정해요') + `
        <div class="st-f"><span>어디</span>${seg('si', [['home', '집'], ['out', '외출']], s.si)}</div>
        <div class="st-now">${thinking ? '<p class="st-wait">시온이 생각 중이에요…</p>' : sio.act ? `<p class="st-act-now">${esc(sio.act)} <i class="st-mood m-${m}">${MOODS[m].ko}</i></p>${sio.line ? `<p class="st-line">“${esc(sio.line)}”</p>` : ''}` : '<p class="st-wait">아직 정해진 게 없어요. 아래 버튼으로 물어보세요.</p>'}</div>
        <label class="st-f col"><span>지시사항 (시온이 참고해요 · 비우면 알아서)</span><textarea class="st-in" id="stNote" rows="3" maxlength="300" placeholder="예: 오늘은 같이 요리하자고 해 줘 / 피곤해서 조용히 옆에 있고 싶어 해">${esc(card.note)}</textarea></label>
        <div class="st-btns"><button class="st-btn ghost" type="button" data-x>닫기</button><button class="st-btn main" type="button" data-ask${thinking ? ' disabled' : ''}>${sio.act ? '다시 정하기' : '시온한테 물어보기'}</button></div>`;
    }
  }
  $('#stPop').addEventListener('click', e => {
    if (e.target.id === 'stPop' || e.target.closest('[data-x]')) return closeCard();
    if (!card) return;
    const a = e.target.closest('[data-act]');
    if (a) {
      const v = a.dataset.act;
      if (card.acts.has(v)) card.acts.delete(v); else card.acts.add(v);
      a.setAttribute('aria-pressed', String(card.acts.has(v)));
      const box = $('#stEtcBox'); if (box) { box.hidden = !card.acts.has('etc.'); if (!box.hidden && v === 'etc.') $('#stEtc').focus(); }
      return;
    }
    const sb = e.target.closest('.st-seg button');
    if (sb) {
      const k = sb.closest('[data-k]').dataset.k, v = sb.dataset.v;
      if (k === 'me') setCfg(v === 'auto' ? { me: undefined, meAt: undefined } : { me: v, meAt: new Date().toISOString() }, 'Status: 민정 ' + sb.textContent);
      if (k === 'si') setCfg({ si: v === 'out' ? 'out' : undefined }, 'Status: 시온 ' + sb.textContent);
      if (k === 'face') setCfg(v === 'auto' ? { mjFace: undefined, mjFaceAt: undefined } : { mjFace: v, mjFaceAt: new Date().toISOString() }, 'Status: 민정 표정 ' + sb.textContent);
      apply(); drawCard();
      return;
    }
    if (e.target.closest('[data-save-me]')) {
      const acts = [...card.acts], etc = acts.includes('etc.') ? ($('#stEtc').value || '').trim() : '';
      closeCard();
      if (!P || !P.ai) return;
      P.ai.local(st => { st.me = { acts, etc, at: new Date().toISOString() }; });
      apply();
      askSion('민정 하는 일');
      return;
    }
    if (e.target.closest('[data-ask]')) {
      const note = ($('#stNote').value || '').trim();
      closeCard();
      if (P && P.ai) P.ai.local(st => { if (note) st.sion_note = note; else delete st.sion_note; });
      askSion('시온 지시사항');
    }
  });
  $('#stPop').addEventListener('input', e => { if (!card) return; if (e.target.id === 'stEtc') card.etc = e.target.value; if (e.target.id === 'stNote') card.note = e.target.value; });

  /* ---------------- 꾸민 모습 저장 (bg·누가 보일지·잠깐 바뀐 눈은 빼고) ---------------- */
  const SKIP = new Set(['bg', 'duo', 'slot', 'who', 'reclen']);
  window.HOME_PERSIST = look => {
    const c = JSON.parse(JSON.stringify(look.c));
    [SI, MJ].forEach(i => { if (!c[i]) return; if (dressing) { baseEye[i] = c[i].eye; baseMouth[i] = c[i].mouth; } else { if (baseEye[i]) c[i].eye = baseEye[i]; if (baseMouth[i]) c[i].mouth = baseMouth[i]; } });
    if (!P || !P.look) return;
    const g = {}; Object.keys(look.g).forEach(k => { if (!SKIP.has(k)) g[k] = look.g[k]; });
    P.look({ g, c });
  };
  const slotTint = () => { if (H) document.body.classList.toggle('slot-si', H.GS.slot === String(SI)); };
  const sseg = $('#slotSeg'); if (sseg) sseg.addEventListener('click', () => setTimeout(slotTint, 0));

  /* ---------------- 올라오는 창 (상황 · 놀이 · 꾸미기) ---------------- */
  const SHEETS = { sit: $('#hmSit'), play: $('.controls'), dress: $('.menu') };
  let openSheet = null;
  function header(el, title) {
    const h = document.createElement('div');
    h.className = 'hm-sheet-h';
    h.innerHTML = `<b>${title}</b><span class="hm-sp"></span><button class="hm-x" type="button" aria-label="닫기">${X_ICON}</button>`;
    h.querySelector('.hm-x').addEventListener('click', () => closeSheets());
    el.prepend(h);
  }
  if (SHEETS.play) header(SHEETS.play, '놀이');
  if (SHEETS.dress) header(SHEETS.dress, '꾸미기');
  function showSheet(id) {
    if (openSheet === id) { closeSheets(); return; }
    closeSheets(true);
    openSheet = id;
    if (id === 'sit') drawSit();
    if (id === 'dress' && H) { [SI, MJ].forEach(i => { if (baseEye[i] && H.face) H.face(i, baseEye[i], baseMouth[i]); }); dressing = true; H.presence(true, true); slotTint(); }
    SHEETS[id].classList.add('open');
    document.body.classList.add('sheet-open');
    document.querySelectorAll('.hm-side button').forEach(b => b.classList.toggle('on', b.dataset.open === id));
    placeDialog();
  }
  function closeSheets(quiet) {
    Object.values(SHEETS).forEach(el => el && el.classList.remove('open'));
    document.body.classList.remove('sheet-open');
    document.querySelectorAll('.hm-side button').forEach(b => b.classList.remove('on'));
    const wasDress = openSheet === 'dress';
    openSheet = null;
    if (wasDress) { dressing = false; if (!quiet) apply(); else if (H) { const s = situation(); H.presence(s.inSi, s.inMj); applyFaces(); } }
    setTimeout(placeDialog, 30);
  }
  document.querySelector('.hm-side').addEventListener('click', e => { const b = e.target.closest('[data-open]'); if (b && SHEETS[b.dataset.open]) showSheet(b.dataset.open); });

  /* ---------------- 상황 창 ---------------- */
  function chips(name, opts, cur) {
    return `<div class="hm-chips" data-k="${name}">${opts.map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${v === cur}">${esc(l)}</button>`).join('')}</div>`;
  }
  function drawSit() {
    const s = situation(), n = names(), map = Object.assign(defMap(), cfg.map || {});
    const meCur = s.ms.manual ? cfg.me : 'auto';
    const tail = s.ms.last ? ` (마지막: ${esc(s.ms.last.t)})` : '';
    const box = SHEETS.sit;
    box.innerHTML = `
      <div class="hm-row si"><span class="who si">${esc(short(n.si))}</span><div>${chips('si', [['home', '집'], ['out', '외출']], s.si)}
        <p class="hm-why">출근 판단은 아직 없어서 직접 바꿔요. 기분: ${MOODS[mood()].ko}</p></div></div>
      <div class="hm-row"><span class="who mj">${esc(short(n.mj))}</span><div>${chips('me', [['auto', '자동'], ['home', '지금 집'], ['out', '지금 외출']], meCur)}
        <p class="hm-why">${s.ms.manual ? `${hm(s.ms.t0)}에 직접 고른 뒤로` : '오늘 새벽 5시부터'} '${esc(moveWords().join(', '))}' ${s.ms.n}번${tail} → 지금 ${s.me === 'out' ? '외출' : '집'}<br>이동이 뜰 때마다 집 ↔ 외출로 바뀌어요. ATracker Sleep(진행 중)이면 숙면 → 잠. 캘린더는 늦게 들어와서 조금 늦을 수 있어요.</p></div></div>
      <div class="hm-row"><span>지금</span><div>${chips('mode', [['auto', '집에서'], ['together', '같이 외출'], ['sleep', '잠']], cfg.mode || 'auto')}
        <p class="hm-why">시간대: ${PH[s.ph]}${sun ? ` (해 뜸 ${hm(sun.rise)} · 해 짐 ${hm(sun.set)})` : ''}</p></div></div>
      <div class="hm-row"><span>방</span><div>${chips('byAct', [['on', '하는 일에 맞춰'], ['off', '상황별 배경대로']], cfg.byAct === false ? 'off' : 'on')}
        <p class="hm-why">숙면 → 침실, 공부·작업·독서 → 서재, etc.에 요리·밥 → 부엌 (집에 있을 때)</p></div></div>
      <p class="hm-h">상황별 배경</p>
      <div class="hm-map">${SITS.map(([k, l]) => `<label class="${k === s.key ? 'now' : ''}" for="hm-map-${k}">${esc(l)}${k === s.key ? ' · 지금' : ''}</label>
        <select id="hm-map-${k}" data-map="${k}">${BG.map(([v, nm]) => `<option value="${v}"${v === map[k] ? ' selected' : ''}>${esc(nm)}</option>`).join('')}</select>`).join('')}</div>
      <p class="hm-h">자동 규칙</p>
      <label class="hm-field"><span>ATracker에서 '이동'으로 볼 활동 이름 (쉼표로 여러 개)</span><input class="hm-in" id="hm-r-move" value="${esc(moveWords().join(', '))}"></label>
      <p class="hm-h">이름</p>
      <label class="hm-field"><span>시온 (고양이)</span><input class="hm-in" id="hm-n-si" value="${esc(n.si)}"></label>
      <label class="hm-field"><span>민정 (토끼)</span><input class="hm-in" id="hm-n-mj" value="${esc(n.mj)}"></label>
      <p class="hm-why" style="margin-top:12px">만졌을 때 대사 · 들어올 때 시간대 대사 · Status 대사 예시는 김민정 → BANG → Status 탭에서 고쳐요.</p>`;
    header(box, '상황');
  }
  const SIT = SHEETS.sit;
  SIT.addEventListener('click', e => {
    const b = e.target.closest('.hm-chips button'); if (!b) return;
    const k = b.closest('[data-k]').dataset.k, v = b.dataset.v;
    if (k === 'me') setCfg(v === 'auto' ? { me: undefined, meAt: undefined } : { me: v, meAt: new Date().toISOString() }, 'Status: 민정 ' + b.textContent);
    else if (k === 'si') setCfg({ si: v === 'out' ? 'out' : undefined }, 'Status: 시온 ' + b.textContent);
    else if (k === 'byAct') setCfg({ byAct: v === 'off' ? false : undefined }, 'Status: 방 ' + b.textContent);
    else setCfg({ mode: v === 'auto' ? undefined : v }, 'Status: 지금 ' + b.textContent);
    apply();
  });
  SIT.addEventListener('change', e => {
    const m = e.target.dataset.map;
    if (m) { setCfg({ map: Object.assign({}, cfg.map || {}, { [m]: e.target.value }) }, 'Status: 상황별 배경'); apply(); return; }
    if (e.target.id === 'hm-r-move') {
      const list = e.target.value.split(/[,，]/).map(x => x.trim()).filter(Boolean);
      setCfg({ rules: list.length ? { move: list } : undefined }, 'Status: 자동 규칙');
      loadCal().then(() => apply());
    }
    if (e.target.id === 'hm-n-si' || e.target.id === 'hm-n-mj') {
      setCfg({ names: { si: $('#hm-n-si').value.trim(), mj: $('#hm-n-mj').value.trim() } }, 'Status: 이름');
      drawTop();
    }
  });

  /* ---------------- 시작 ---------------- */
  function start() {
    apply(true);
    say(...openLine(situation(), true));      // 들어오자마자: 시간대 대사 → 최근 시온 대사 → 기본
    mjBlinkLoop();
    lastMoodAt = (ai().sion || {}).at || '';
    Promise.all([loadWeather(), loadCal()]).then(() => {
      apply();
      const s = situation(), sio = ai().sion || {};
      if (s.inSi && P && P.ai && P.ai.hasToken() && !(sio.at && Date.now() - Date.parse(sio.at) < 3600000)) askSion('시온 상태');
    });
    setTimeout(idleLoop, 20000);
    setInterval(() => apply(), 60000);
    setInterval(() => loadCal().then(() => apply()), 3 * 60000);
    setInterval(() => loadWeather().then(() => drawTop()), 30 * 60000);
    setInterval(placeDialog, 1500);
  }
  if (H) start();
  else { drawTop(); say('', '3D 화면을 켜지 못했어요. 닫았다가 다시 열어 주세요.', -1); }
})();
