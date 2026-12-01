/* ==========================================================================
   State — 시온(고양이, 왼쪽 · 민트)이랑 민정(토끼, 오른쪽 · 분홍)이 같이 있는 방
   - 3D 무대·캐릭터·꾸미기·놀이는 Fluffy Poly Pals 코드(index.html 안), 여기서는 State 기능만
   - 민정: ATracker '이동'이 뜰 때마다 집 ↔ 외출 (새벽 5시엔 집에서 시작, 직접 고르면 그때부터 다시 셈)
   - 시온: 집 · 외출,  지금: 집에서 · 같이 외출 · 잠 → 시간대(낮/저녁/밤)에 맞춰 상황별 배경
   - 캐릭터를 꾹 누르면 상태 카드: 민정은 하는 일(여러 개 + etc.), 시온은 지시사항
     → 시온 AI(GitHub Actions letter.py state, Gemini 3번 키부터)가 시온이 뭘 하는지 정하고 말함
   - 시온 AI가 표정(눈)·모션·혼자 하는 모션·만졌을 때 반응(말풍선)까지 정함
   - 집: 거실·침실·부엌·서재 (민정이 하는 일에 맞춰 방이 바뀜: 요리·밥 → 부엌, 공부·일·독서 → 서재, 잠·자기 전 → 침실)
   - 설정은 김민정 기록 settings.state, AI 상태는 minjung/letters.json 의 state (부모 화면의 window.__mjState)
   ========================================================================== */
(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const P = (() => { try { return parent !== window && parent.__mjState ? parent.__mjState : null; } catch (e) { return null; } })();
  const close = () => { if (P) P.close(); else history.back(); };
  $('#hmBack').addEventListener('click', close);
  document.addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (!$('#stPop').hidden) closeCard(); else if (openSheet) closeSheets(); else close(); });

  const H = window.HOME;
  const SI = 0, MJ = 1;      // 3D 캐릭터 순서: 0 = 시온(고양이, 왼쪽), 1 = 민정(토끼, 오른쪽)
  const pad = n => String(n).padStart(2, '0');
  const DOW = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hm = t => { const d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const X_ICON = '<svg viewBox="0 0 24 24" width="14" height="14"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.6"><path d="M19 5L5 19"/><path d="M19 19L5 5"/></g></svg>';

  /* ---------------- 설정 ---------------- */
  const BG = [
    ['living', '거실'], ['bedroom', '침실'], ['kitchen', '부엌'], ['study', '서재'],
    ['berry', '분홍 방'], ['cozy', '벽난로 거실'], ['room', '밤 거실'],
    ['grass', '숲 잔디밭'], ['meadow', '초원'], ['sunset', '노을 들판'], ['night', '밤 캠핑'],
    ['snowday', '맑은 눈밭'], ['snow', '눈 오는 숲'], ['xmas', '크리스마스 마을'], ['aurora', '오로라 언덕'], ['pond', '얼음 호수'], ['cabin', '모닥불 오두막']
  ];
  const SITS = [
    ['home_day', '집 · 낮'], ['home_eve', '집 · 저녁'], ['home_night', '집 · 밤'], ['sleep', '잠'],
    ['out_day', '같이 외출 · 낮'], ['out_eve', '같이 외출 · 저녁'], ['out_night', '같이 외출 · 밤']
  ];
  const ACTS = ['공부', '일', '요리', '밥', '청소', '빨래', '샤워', '휴식', '영상', '게임', '독서', '운동', '외출 준비', '자기 전', 'etc.'];
  const winter = () => { const m = new Date().getMonth(); return m === 11 || m <= 1; };
  const defMap = () => {
    const w = winter();
    return { home_day: 'living', home_eve: 'living', home_night: 'living', sleep: 'bedroom',
      out_day: w ? 'snowday' : 'grass', out_eve: w ? 'xmas' : 'sunset', out_night: w ? 'aurora' : 'night' };
  };

  let cfg = {};
  try { cfg = (P && P.cfg()) || {}; } catch (e) {}
  if (!P) { try { cfg = JSON.parse(localStorage.getItem('mj-state-cfg') || '{}') || {}; } catch (e) {} }
  const moveWords = () => (cfg.rules && Array.isArray(cfg.rules.move) && cfg.rules.move.length ? cfg.rules.move : ['이동']);
  const names = () => {
    const base = (P && P.names && P.names()) || ['김민정', '하시온'];   // [민정, 시온]
    return { mj: (cfg.names && cfg.names.mj) || base[0], si: (cfg.names && cfg.names.si) || base[1] };
  };
  const short = n => { n = String(n || ''); return /^[가-힣]{3}$/.test(n) ? n.slice(1) : n; };   // 김민정 → 민정, 하시온 → 시온
  let saveT = 0, saveMsg = '';
  function setCfg(patch, msg) {
    Object.keys(patch).forEach(k => { if (patch[k] === undefined) delete cfg[k]; else cfg[k] = patch[k]; });
    saveMsg = msg || saveMsg || 'State 설정';
    clearTimeout(saveT);
    saveT = setTimeout(() => {
      const keep = Object.assign({}, cfg); delete keep.look;
      if (P) P.set(keep, saveMsg); else try { localStorage.setItem('mj-state-cfg', JSON.stringify(keep)); } catch (e) {}
      saveMsg = '';
    }, 900);
  }

  /* ---------------- AI 상태 (letters.json 의 state) ---------------- */
  // { me: { acts: [], etc: '', at }, sion_note: '', ctx: {...}, sion: { act, line, at, model }, log: [] }
  const ai = () => { try { return (P && P.ai && P.ai.get()) || {}; } catch (e) { return {}; } };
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

  /* ---------------- 민정: ATracker '이동'이 뜰 때마다 집 ↔ 외출 ---------------- */
  let moves = [];
  const isAT = e => /^AT/i.test(e.cal || '') || /\(Hash ID:\s*\d+\)/i.test(e.note || '');
  async function loadAT() {
    if (!P || !P.readJSON) return;
    let cal = null;
    try { cal = await P.readJSON('diary/calendar.json', {}); } catch (e) { return; }
    const now = Date.now(), W = moveWords();
    moves = ((cal && cal.events) || [])
      .filter(e => isAT(e) && !e.allDay && e.start && W.some(w => String(e.title || '').includes(w)))
      .map(e => ({ s: new Date(e.date + 'T' + e.start + ':00+09:00').getTime(), t: e.start + ' ' + (e.title || '') }))
      .filter(x => x.s > now - 3 * 86400000 && x.s <= now + 60000)
      .sort((a, b) => a.s - b.s);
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

  /* ---------------- 지금 상황 → 누가 보일지 · 배경 ---------------- */
  // 집에 있을 때 민정이 하는 일에 맞춰 방 (6시간 안에 고른 것만)
  const ROOM_OF = [[['요리', '밥'], 'kitchen'], [['공부', '일', '독서'], 'study'], [['자기 전'], 'bedroom']];
  function actRoom() {
    const me = ai().me || {};
    if (!me.at || Date.now() - Date.parse(me.at) > 6 * 3600000) return '';
    const acts = me.acts || [];
    const hit = ROOM_OF.find(([ws]) => ws.some(w => acts.includes(w)));
    return hit ? hit[1] : '';
  }
  let dressing = false, lastKey = '', lastPh = '';
  function situation() {
    const ms = meState();
    const me = ms.st, si = cfg.si === 'out' ? 'out' : 'home', ph = phase();
    const mode = cfg.mode === 'together' || cfg.mode === 'sleep' ? cfg.mode : 'home';
    const key = mode === 'together' ? 'out_' + ph : mode === 'sleep' ? 'sleep' : 'home_' + ph;
    const inSi = mode === 'together' || si === 'home', inMj = mode === 'together' || me === 'home';
    const map = Object.assign(defMap(), cfg.map || {});
    const room = mode === 'home' && inMj && cfg.byAct !== false ? actRoom() : '';
    return { me, si, ph, mode, key, inSi, inMj, bg: room || map[key], room, ms };
  }
  const OUR_ROOMS = new Set(['living', 'bedroom', 'kitchen', 'study']);
  function apply(force) {
    const s = situation();
    window.HOME_PHASE = s.ph;
    if (H) {
      if (H.GS.bg !== s.bg) H.set('bg', s.bg);
      else if (lastPh && lastPh !== s.ph && OUR_ROOMS.has(s.bg)) H.rebuild();   // 시간대가 바뀌면 창밖·불빛 다시
      if (!dressing) H.presence(s.inSi, s.inMj);
    }
    lastPh = s.ph;
    applyFace();
    drawTop(s);
    const k = s.key + s.inSi + s.inMj;
    if (force || k !== lastKey) { lastKey = k; if (!thinking) say(...openLine(s)); }
    if (openSheet === 'sit') drawSit();
  }

  /* ---------------- 위: 날짜 · 상태창 ---------------- */
  function sumText(s) {
    const n = names();
    if (s.mode === 'together') return '같이 외출';
    if (s.mode === 'sleep') return '자는 중';
    if (s.inSi && s.inMj) return '둘 다 집';
    if (!s.inSi && !s.inMj) return '둘 다 외출';
    return short(s.inMj ? n.si : n.mj) + ' 외출 중';
  }
  function myActs(st) {
    const m = (st || ai()).me || {};
    const list = (m.acts || []).filter(a => a !== 'etc.');
    if (m.etc) list.push(m.etc);
    return list.join(', ');
  }
  function drawTop(s) {
    s = s || situation();
    const d = new Date(), n = names(), st = ai();
    $('#hmChip').textContent = `${d.getMonth() + 1}.${pad(d.getDate())} ${DOW[d.getDay()]} ${pad(d.getHours())}:${pad(d.getMinutes())}` + (wx ? ` · ${wx.d} ${wx.t}°` : '');
    const where = (inn, own) => s.mode === 'together' ? '같이 외출' : s.mode === 'sleep' && inn ? '잠' : inn ? '집' : own === 'out' ? '외출' : '집';
    const siAct = thinking ? '생각 중…' : (st.sion && st.sion.act) || (s.inSi ? '꾹 눌러서 물어보기' : '');
    const mjAct = myActs(st) || (s.inMj ? '꾹 눌러서 고르기' : '');
    $('#stStatus').innerHTML = `
      <button class="st-sum" type="button" data-open-sit>${esc(sumText(s))} · ${PH[s.ph]}${OUR_ROOMS.has(s.bg) ? ' · ' + esc((BG.find(b => b[0] === s.bg) || [0, ''])[1]) : ''}<span class="st-auto">${s.ms.manual ? '' : '자동'}</span></button>
      <button class="st-row si${s.inSi ? '' : ' out'}" type="button" data-card="${SI}"><b>${esc(short(n.si))}</b><span class="st-where">${where(s.inSi, s.si)}</span><span class="st-act${thinking ? ' wait' : ''}">${esc(siAct)}</span></button>
      <button class="st-row mj${s.inMj ? '' : ' out'}" type="button" data-card="${MJ}"><b>${esc(short(n.mj))}</b><span class="st-where">${where(s.inMj, s.me)}</span><span class="st-act">${esc(mjAct)}</span></button>`;
    const sl = document.querySelectorAll('#slotSeg button');
    if (sl[SI]) sl[SI].textContent = short(n.si);
    if (sl[MJ]) sl[MJ].textContent = short(n.mj);
  }
  $('#stStatus').addEventListener('click', e => {
    if (e.target.closest('[data-open-sit]')) return showSheet('sit');
    const r = e.target.closest('[data-card]'); if (r) openCard(+r.dataset.card);
  });

  /* ---------------- 대사창 (시온 민트, 민정 분홍) ---------------- */
  const LINES = {
    day: ['왔어? 옆에 앉아.', '오늘 뭐 하고 놀까?', '심심했는데 잘 왔다.'],
    eve: ['저녁 뭐 먹을까?', '오늘 하루 어땠어?', '해 진다. 같이 있자.'],
    night: ['오늘도 수고했어. 이리 와.', '졸리지? 조금만 더 같이 있자.', '불 끄고 같이 누울까.']
  };
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const fresh = t => t && Date.now() - Date.parse(t) < 3 * 3600000;
  function openLine(s) {
    const n = names(), st = ai();
    if (s.inSi && st.sion && st.sion.line && fresh(st.sion.at)) return [n.si, st.sion.line, SI];
    if (s.mode === 'together') return [n.si, s.ph === 'night' ? '밤공기 좋다. 손 줘.' : '같이 나오니까 좋다.', SI];
    if (s.mode === 'sleep' && s.inSi && s.inMj) return [n.si, '잘 자. 내일 봐.', SI];
    if (s.inSi && s.inMj) return [n.si, pick(LINES[s.ph]), SI];
    if (s.inSi) return [n.si, '언제 와? 집에서 기다리고 있을게.', SI];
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
  window.HOME_TAP = i => {
    if (i === SI) { touchSion(); return true; }       // 시온: 점프 대신 말풍선 반응
    const n = names(), l = P && P.myLine ? P.myLine() : '';
    say(n.mj, clip(l, 90) || '…', MJ);
    return false;
  };

  /* ---------------- 시온: 표정(눈) · 모션 · 혼자 하는 모션 · 만졌을 때 반응 (AI가 정함) ---------------- */
  // 눈: half 반쯤 감은(기본) · dot 놀람 · smile 기분 좋음 · sleepy 졸림/잠
  const EYES = new Set(['half', 'dot', 'smile', 'sleepy']);
  const MOTIONS = new Set(['wave', 'hop', 'spin', 'clap', 'bow', 'sway', 'stretch', 'tilt', 'shake', 'shiver', 'jump', 'slip', 'hug', 'highfive', 'facebow']);
  const PAIR = new Set(['hug', 'highfive', 'facebow']);
  const TOUCH_DEF = [{ say: '응?', face: 'dot', motion: 'tilt' }, { say: '왜, 심심해?', face: 'smile', motion: 'hop' }, { say: '간지러워.', face: 'smile', motion: 'shake' }];
  let baseEye = null, faceTemp = null, faceT = 0, touchI = 0, lastMotionAt = '';
  const sionAI = () => ai().sion || {};
  function stateFace() {
    const s = situation(), sio = sionAI();
    if (s.mode === 'sleep') return 'sleepy';
    if (sio.face && EYES.has(sio.face) && fresh(sio.at)) return sio.face;
    return baseEye || 'half';
  }
  function applyFace() {
    if (!H || !H.face || dressing) return;
    if (baseEye == null) baseEye = (H.CS[SI] && H.CS[SI].eye) || 'half';
    H.face(SI, faceTemp || stateFace());
  }
  function play(motion) {
    if (!H || !MOTIONS.has(motion)) return;
    const c = H.chars;
    if (PAIR.has(motion)) { if (c[SI].root.visible && c[MJ].root.visible) H.act(motion); }
    else if (c[SI].root.visible) H.act(motion, c[SI]);
  }
  function touchSion() {
    const sio = sionAI(), list = (Array.isArray(sio.touch) && sio.touch.length && fresh(sio.at) ? sio.touch : TOUCH_DEF);
    const r = list[touchI++ % list.length] || {};
    bubble(r.say || '응?');
    if (EYES.has(r.face)) { faceTemp = r.face; applyFace(); clearTimeout(faceT); faceT = setTimeout(() => { faceTemp = null; applyFace(); }, 2600); }
    play(MOTIONS.has(r.motion) ? r.motion : 'tilt');
  }
  // 새 상태가 오면 그 모션 한 번 + 표정
  function onNewSion() {
    const sio = sionAI();
    applyFace();
    if (sio.at && sio.at !== lastMotionAt) { lastMotionAt = sio.at; if (sio.motion) setTimeout(() => play(sio.motion), 600); }
  }
  // 혼자 하는 모션: 30~60초마다 (창·카드가 열려 있으면 쉼)
  function idleLoop() {
    setTimeout(idleLoop, 30000 + Math.random() * 30000);
    if (!H || openSheet || !$('#stPop').hidden || document.hidden) return;
    const sio = sionAI(), s = situation();
    if (!s.inSi || s.mode === 'sleep') return;
    const list = (Array.isArray(sio.idle) && sio.idle.length && fresh(sio.at) ? sio.idle : ['sway', 'tilt', 'stretch']).filter(m => MOTIONS.has(m));
    if (list.length) play(pick(list));
  }

  /* ---------------- 말풍선 (시온 머리 위, 3D 위치를 따라감) ---------------- */
  const bub = document.createElement('div');
  bub.className = 'st-bubble'; bub.hidden = true;
  document.body.appendChild(bub);
  let bubT = 0, bubRaf = 0;
  function bubble(text) {
    bub.textContent = text;
    bub.hidden = false; bub.classList.remove('off');
    clearTimeout(bubT); bubT = setTimeout(() => { bub.classList.add('off'); bubT = setTimeout(() => { bub.hidden = true; }, 250); }, 3200);
    cancelAnimationFrame(bubRaf);
    const track = () => {
      if (bub.hidden || !H || typeof THREE === 'undefined') return;
      const c = H.chars[SI], r = gl.getBoundingClientRect(), v = new THREE.Vector3();
      c.root.getWorldPosition(v); v.y += 2.15; v.project(H.camera);
      bub.style.left = (r.left + (v.x + 1) / 2 * r.width) + 'px';
      bub.style.top = (r.top + (1 - v.y) / 2 * r.height) + 'px';
      bubRaf = requestAnimationFrame(track);
    };
    track();
  }
  $('#hmDialog').addEventListener('click', () => say(...openLine(situation())));

  /* ---------------- 시온 AI: 지금 뭐 하는지 정하고 말하기 ---------------- */
  async function askSion(why) {
    if (!P || !P.ai || thinking) return;
    if (!P.ai.hasToken()) { say('', 'GitHub 토큰이 있어야 시온한테 물어볼 수 있어요.', -1); return; }
    const s = situation(), n = names(), before = (ai().sion || {}).at || '';
    thinking = true; drawTop(s); say(n.si, '…', SI);
    try {
      await P.ai.write('State: ' + (why || '시온 상태'), st => {
        st.ctx = { mode: s.mode, me: s.inMj ? 'home' : 'out', si: s.inSi ? 'home' : 'out', ph: s.ph, bg: (BG.find(b => b[0] === s.bg) || [0, ''])[1], weather: wx ? `${wx.d} ${wx.t}°` : '', at: new Date().toISOString() };
      });
      await P.ai.run();
    } catch (e) { console.error(e); }
    thinking = false;
    const st = ai();
    if (st.sion && st.sion.at && st.sion.at !== before) { apply(); say(n.si, st.sion.line || '…', SI); onNewSion(); }
    else { apply(); say('', '시온이 대답을 못 했어요. 잠시 뒤 다시 꾹 눌러 주세요.', -1); }
  }

  /* ---------------- 꾹 누르면 상태 카드 ---------------- */
  const gl = $('#gl');
  let lp = null;
  function pickChar(x, y) {
    if (!H || !H.camera || typeof THREE === 'undefined') return -1;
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
    const vis = H.chars.map((c, i) => c.root.visible ? i : -1).filter(i => i >= 0);   // 살짝 빗나가면 화면 반쪽으로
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

  let card = null;   // { who, acts: Set, etc, note }
  function openCard(who) {
    closeSheets(true);
    const st = ai(), me = st.me || {};
    card = { who, acts: new Set(me.acts || []), etc: me.etc || '', note: st.sion_note || '' };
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
      el.innerHTML = head(short(n.mj), '지금 뭐 해?') + `
        <div class="st-f"><span>어디</span>${seg('me', [['auto', '자동'], ['home', '집'], ['out', '외출']], meCur)}</div>
        <p class="st-hint">${s.ms.manual ? hm(s.ms.t0) + '에 직접 고른 뒤로' : '오늘 새벽 5시부터'} ATracker '이동' ${s.ms.n}번 → 지금 ${s.me === 'out' ? '외출' : '집'}</p>
        <div class="st-f col"><span>하는 일 (여러 개)</span><div class="st-chips">${ACTS.map(a => `<button type="button" data-act="${esc(a)}" aria-pressed="${card.acts.has(a)}">${esc(a)}</button>`).join('')}</div></div>
        <label class="st-f col"${card.acts.has('etc.') ? '' : ' hidden'} id="stEtcBox"><span>etc. — 직접 쓰기 (시온이 읽고 알아서 판단해요)</span><textarea class="st-in" id="stEtc" rows="2" maxlength="200" placeholder="예: 과제 마감이라 예민함, 말 걸면 짧게 대답할 듯">${esc(card.etc)}</textarea></label>
        <div class="st-btns"><button class="st-btn ghost" type="button" data-x>닫기</button><button class="st-btn main" type="button" data-save-me>저장하고 시온한테 알리기</button></div>`;
    } else {
      const sio = st.sion || {};
      el.innerHTML = head(short(n.si), sio.at ? hm(sio.at) + ' 기준' : 'AI가 정해요') + `
        <div class="st-f"><span>어디</span>${seg('si', [['home', '집'], ['out', '외출']], s.si)}</div>
        <div class="st-now">${thinking ? '<p class="st-wait">시온이 생각 중이에요…</p>' : sio.act ? `<p class="st-act-now">${esc(sio.act)}</p>${sio.line ? `<p class="st-line">“${esc(sio.line)}”</p>` : ''}` : '<p class="st-wait">아직 정해진 게 없어요. 아래 버튼으로 물어보세요.</p>'}</div>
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
      if (k === 'me') setCfg(v === 'auto' ? { me: undefined, meAt: undefined } : { me: v, meAt: new Date().toISOString() }, 'State: 민정 ' + sb.textContent);
      if (k === 'si') setCfg({ si: v === 'out' ? 'out' : undefined }, 'State: 시온 ' + sb.textContent);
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

  /* ---------------- 꾸민 모습 저장 (bg·누가 보일지 같은 화면 상태는 빼고) ---------------- */
  const SKIP = new Set(['bg', 'duo', 'slot', 'who', 'reclen']);
  window.HOME_PERSIST = look => {
    const c = JSON.parse(JSON.stringify(look.c));
    if (c[SI]) { if (dressing) baseEye = c[SI].eye; else if (baseEye) c[SI].eye = baseEye; }   // AI가 바꾼 눈은 저장 안 함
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
    if (id === 'dress' && H) { if (baseEye && H.face) H.face(SI, baseEye); dressing = true; H.presence(true, true); slotTint(); }
    SHEETS[id].classList.add('open');
    document.body.classList.add('sheet-open');
    document.querySelectorAll('.hm-side button').forEach(b => b.classList.toggle('on', b.dataset.open === id));
  }
  function closeSheets(quiet) {
    Object.values(SHEETS).forEach(el => el && el.classList.remove('open'));
    document.body.classList.remove('sheet-open');
    document.querySelectorAll('.hm-side button').forEach(b => b.classList.remove('on'));
    const wasDress = openSheet === 'dress';
    openSheet = null;
    if (wasDress) { dressing = false; if (!quiet) apply(); else if (H) { const s = situation(); H.presence(s.inSi, s.inMj); } }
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
        <p class="hm-why">출근 판단은 아직 없어서 직접 바꿔요.</p></div></div>
      <div class="hm-row"><span class="who mj">${esc(short(n.mj))}</span><div>${chips('me', [['auto', '자동'], ['home', '지금 집'], ['out', '지금 외출']], meCur)}
        <p class="hm-why">${s.ms.manual ? `${hm(s.ms.t0)}에 직접 고른 뒤로` : '오늘 새벽 5시부터'} '${esc(moveWords().join(', '))}' ${s.ms.n}번${tail} → 지금 ${s.me === 'out' ? '외출' : '집'}<br>이동이 뜰 때마다 집 ↔ 외출로 바뀌어요. 캘린더는 늦게 들어와서 조금 늦을 수 있어요.</p></div></div>
      <div class="hm-row"><span>지금</span><div>${chips('mode', [['auto', '집에서'], ['together', '같이 외출'], ['sleep', '잠']], cfg.mode || 'auto')}
        <p class="hm-why">시간대: ${PH[s.ph]}${sun ? ` (해 뜸 ${hm(sun.rise)} · 해 짐 ${hm(sun.set)})` : ''}</p></div></div>
      <p class="hm-h">상황별 배경</p>
      <div class="hm-map">${SITS.map(([k, l]) => `<label class="${k === s.key ? 'now' : ''}" for="hm-map-${k}">${esc(l)}${k === s.key ? ' · 지금' : ''}</label>
        <select id="hm-map-${k}" data-map="${k}">${BG.map(([v, nm]) => `<option value="${v}"${v === map[k] ? ' selected' : ''}>${esc(nm)}</option>`).join('')}</select>`).join('')}</div>
      <div class="hm-row"><span>방</span><div>${chips('byAct', [['on', '하는 일에 맞춰'], ['off', '상황별 배경대로']], cfg.byAct === false ? 'off' : 'on')}
        <p class="hm-why">요리·밥 → 부엌, 공부·일·독서 → 서재, 자기 전 → 침실 (집에 있을 때, 6시간 안에 고른 것)</p></div></div>
      <p class="hm-h">시온 대사 예시 (State용 · 비우면 BANG 말투 예시만)</p>
      <label class="hm-field"><span>시온이 State에서 말할 때 참고해요</span><textarea class="hm-in hm-ta" id="hm-ex" rows="4" maxlength="800" placeholder="예: 자기야 이리 와. / 또 밤새려고? 안 돼.">${esc(ai().examples || '')}</textarea></label>
      <p class="hm-h">자동 규칙</p>
      <label class="hm-field"><span>ATracker에서 '이동'으로 볼 활동 이름 (쉼표로 여러 개)</span><input class="hm-in" id="hm-r-move" value="${esc(moveWords().join(', '))}"></label>
      <p class="hm-h">이름</p>
      <label class="hm-field"><span>시온 (고양이)</span><input class="hm-in" id="hm-n-si" value="${esc(n.si)}"></label>
      <label class="hm-field"><span>민정 (토끼)</span><input class="hm-in" id="hm-n-mj" value="${esc(n.mj)}"></label>`;
    header(box, '상황');
  }
  const SIT = SHEETS.sit;
  SIT.addEventListener('click', e => {
    const b = e.target.closest('.hm-chips button'); if (!b) return;
    const k = b.closest('[data-k]').dataset.k, v = b.dataset.v;
    if (k === 'me') setCfg(v === 'auto' ? { me: undefined, meAt: undefined } : { me: v, meAt: new Date().toISOString() }, 'State: 민정 ' + b.textContent);
    else if (k === 'si') setCfg({ si: v === 'out' ? 'out' : undefined }, 'State: 시온 ' + b.textContent);
    else if (k === 'byAct') setCfg({ byAct: v === 'off' ? false : undefined }, 'State: 방 ' + b.textContent);
    else setCfg({ mode: v === 'auto' ? undefined : v }, 'State: 지금 ' + b.textContent);
    apply();
  });
  SIT.addEventListener('change', e => {
    const m = e.target.dataset.map;
    if (m) { setCfg({ map: Object.assign({}, cfg.map || {}, { [m]: e.target.value }) }, 'State: 상황별 배경'); apply(); return; }
    if (e.target.id === 'hm-r-move') {
      const list = e.target.value.split(/[,，]/).map(x => x.trim()).filter(Boolean);
      setCfg({ rules: list.length ? { move: list } : undefined }, 'State: 자동 규칙');
      loadAT().then(() => apply());
    }
    if (e.target.id === 'hm-ex' && P && P.ai) {
      const ex = e.target.value.trim();
      P.ai.write('State: 시온 대사 예시', st => { if (ex) st.examples = ex; else delete st.examples; });
    }
    if (e.target.id === 'hm-n-si' || e.target.id === 'hm-n-mj') {
      setCfg({ names: { si: $('#hm-n-si').value.trim(), mj: $('#hm-n-mj').value.trim() } }, 'State: 이름');
      drawTop();
    }
  });

  /* ---------------- 시작 ---------------- */
  function start() {
    apply(true);
    Promise.all([loadWeather(), loadAT()]).then(() => {
      apply();
      // 시온이 집에 있는데 한 시간 넘게 새 상태가 없으면 한 번 물어봄
      const s = situation(), sio = ai().sion || {};
      if (s.inSi && P && P.ai && P.ai.hasToken() && !(sio.at && Date.now() - Date.parse(sio.at) < 3600000)) askSion('시온 상태');
    });
    setTimeout(idleLoop, 20000);
    lastMotionAt = sionAI().at || '';
    setInterval(() => apply(), 60000);
    setInterval(() => loadAT().then(() => apply()), 3 * 60000);
    setInterval(() => loadWeather().then(() => drawTop()), 30 * 60000);
  }
  if (H) start();
  else { drawTop(); say('', '3D 화면을 켜지 못했어요. 닫았다가 다시 열어 주세요.', -1); }
})();
