/* ==========================================================================
   홈 — 민정(토끼, 왼쪽 · 분홍)이랑 시온(고양이, 오른쪽 · 민트)이 같이 있는 방
   - 3D 무대·캐릭터·꾸미기·놀이는 Fluffy Poly Pals 코드(index.html 안), 여기서는 홈 기능만
   - 민정: ATracker '이동'이 뜰 때마다 집 ↔ 외출 (새벽 5시엔 집에서 시작, 직접 고르면 그때부터 다시 셈)
   - 시온: 집 · 외출 (출근 판단은 아직 없음, 기본 집),  지금: 집에서 · 같이 외출 · 잠
   - 시간대(낮/저녁/밤)에 맞춰 상황별 배경, 설정은 김민정 기록 settings.home3d 에 (부모 화면의 window.__mjHome)
   ========================================================================== */
(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const P = (() => { try { return parent !== window && parent.__mjHome ? parent.__mjHome : null; } catch (e) { return null; } })();
  const close = () => { if (P) P.close(); else history.back(); };
  $('#hmBack').addEventListener('click', close);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (openSheet) closeSheets(); else close(); } });

  const H = window.HOME;
  const pad = n => String(n).padStart(2, '0');
  const DOW = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hm = t => { const d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };

  /* ---------------- 설정 ---------------- */
  const BG = [
    ['berry', '분홍 방'], ['cozy', '벽난로 거실'], ['room', '밤 거실'],
    ['grass', '숲 잔디밭'], ['meadow', '초원'], ['sunset', '노을 들판'], ['night', '밤 캠핑'],
    ['snowday', '맑은 눈밭'], ['snow', '눈 오는 숲'], ['xmas', '크리스마스 마을'], ['aurora', '오로라 언덕'], ['pond', '얼음 호수'], ['cabin', '모닥불 오두막']
  ];
  const SITS = [
    ['home_day', '집 · 낮'], ['home_eve', '집 · 저녁'], ['home_night', '집 · 밤'], ['sleep', '잠'],
    ['out_day', '같이 외출 · 낮'], ['out_eve', '같이 외출 · 저녁'], ['out_night', '같이 외출 · 밤']
  ];
  const winter = () => { const m = new Date().getMonth(); return m === 11 || m <= 1; };
  const defMap = () => {
    const w = winter();
    return { home_day: 'berry', home_eve: 'cozy', home_night: 'room', sleep: 'room',
      out_day: w ? 'snowday' : 'grass', out_eve: w ? 'xmas' : 'sunset', out_night: w ? 'aurora' : 'night' };
  };

  let cfg = {};
  try { cfg = (P && P.cfg()) || {}; } catch (e) {}
  if (!P) { try { cfg = JSON.parse(localStorage.getItem('mj-home-cfg') || '{}') || {}; } catch (e) {} }
  const moveWords = () => (cfg.rules && Array.isArray(cfg.rules.move) && cfg.rules.move.length ? cfg.rules.move : ['이동']);
  // names[0] 민정, names[1] 시온
  const names = () => {
    const base = (P && P.names && P.names()) || ['김민정', '하시온'];
    return [(cfg.names && cfg.names[0]) || base[0], (cfg.names && cfg.names[1]) || base[1]];
  };
  const short = n => { n = String(n || ''); return /^[가-힣]{3}$/.test(n) ? n.slice(1) : n; };   // 김민정 → 민정, 하시온 → 시온
  // 바뀐 설정 저장 (김민정 기록으로, 잠깐 모아서 한 번에)
  let saveT = 0, saveMsg = '';
  function setCfg(patch, msg) {
    Object.keys(patch).forEach(k => { if (patch[k] === undefined) delete cfg[k]; else cfg[k] = patch[k]; });
    saveMsg = msg || saveMsg || '홈 설정';
    clearTimeout(saveT);
    saveT = setTimeout(() => {
      const keep = Object.assign({}, cfg); delete keep.look;
      if (P) P.set(keep, saveMsg); else try { localStorage.setItem('mj-home-cfg', JSON.stringify(keep)); } catch (e) {}
      saveMsg = '';
    }, 900);
  }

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

  /* ---------------- 민정: ATracker '이동' 기록으로 집 ↔ 외출 ----------------
     캘린더 동기화가 늦어서 다른 활동은 안 보고 '이동'만 봄. 이동이 뜰 때마다 집 ↔ 외출로 바뀜.
     자동: 오늘 새벽 5시엔 집에서 시작 / 직접 고르면: 고른 때부터 이동이 뜰 때마다 바뀜 */
  let moves = [];   // [{ s: 시작 시각(ms), t: 'HH:MM 제목' }]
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
  let dressing = false, lastKey = '';
  function situation() {
    const ms = meState();
    const me = ms.st, si = cfg.si === 'out' ? 'out' : 'home', ph = phase();
    let key, show;
    if (cfg.mode === 'together') { key = 'out_' + ph; show = [true, true]; }
    else if (cfg.mode === 'sleep') { key = 'sleep'; show = [me === 'home', si === 'home']; }
    else { key = 'home_' + ph; show = [me === 'home', si === 'home']; }
    const map = Object.assign(defMap(), cfg.map || {});
    return { me, si, ph, key, show, bg: map[key], ms };
  }
  function apply(force) {
    const s = situation();
    if (H) {
      if (H.GS.bg !== s.bg) H.set('bg', s.bg);
      if (!dressing) H.presence(s.show[0], s.show[1]);
    }
    drawHud(s);
    const k = s.key + s.show.join();
    if (force || k !== lastKey) { lastKey = k; say(...openLine(s)); }
    if (openSheet === 'sit') drawSit();
  }

  /* ---------------- 위 표시: 날짜 · 지금 상황 하나 (분홍 점 민정, 민트 점 시온 — 채워지면 집) ---------------- */
  function stateText(s) {
    const [n0, n1] = names().map(short);
    if (cfg.mode === 'together') return '같이 외출';
    if (cfg.mode === 'sleep') return '자는 중';
    if (s.me === 'home' && s.si === 'home') return '둘 다 집';
    if (s.me === 'out' && s.si === 'out') return '둘 다 외출';
    return (s.me === 'out' ? n0 : n1) + ' 외출 중';
  }
  function drawHud(s) {
    s = s || situation();
    const d = new Date();
    $('#hmChip').textContent = `${d.getMonth() + 1}.${pad(d.getDate())} ${DOW[d.getDay()]} ${pad(d.getHours())}:${pad(d.getMinutes())}` + (wx ? ` · ${wx.d} ${wx.t}°` : '');
    const inMe = cfg.mode === 'together' || s.me === 'home', inSi = cfg.mode === 'together' || s.si === 'home';
    $('#hmState').innerHTML = `<i class="dot mj${inMe ? ' on' : ''}"></i><i class="dot si${inSi ? ' on' : ''}"></i>${esc(stateText(s))}`;
    const [n0, n1] = names().map(short);
    $('#hmState').title = `${n0} ${s.me === 'out' ? '외출' : '집'} · ${n1} ${s.si === 'out' ? '외출' : '집'} — 눌러서 바꾸기`;
    const sl = document.querySelectorAll('#slotSeg button');
    if (sl[0]) sl[0].textContent = n0;
    if (sl[1]) sl[1].textContent = n1;
  }
  $('#hmState').addEventListener('click', () => showSheet('sit'));

  /* ---------------- 대사창 (말하는 사람 색: 민정 분홍, 시온 민트) ---------------- */
  const LINES = {
    day: ['왔어? 옆에 앉아.', '오늘 뭐 하고 놀까?', '심심했는데 잘 왔다.'],
    eve: ['저녁 뭐 먹을까?', '오늘 하루 어땠어?', '해 진다. 같이 있자.'],
    night: ['오늘도 수고했어. 이리 와.', '졸리지? 조금만 더 같이 있자.', '불 끄고 같이 누울까.']
  };
  const pick = a => a[Math.floor(Math.random() * a.length)];
  function openLine(s) {
    const [n0, n1] = names();
    if (cfg.mode === 'together') return [n1, s.ph === 'night' ? '밤공기 좋다. 손 줘.' : '같이 나오니까 좋다.', 1];
    if (cfg.mode === 'sleep' && s.show[0] && s.show[1]) return [n1, '잘 자. 내일 봐.', 1];
    if (s.show[0] && s.show[1]) return [n1, pick(LINES[s.ph]), 1];
    if (!s.show[0] && s.show[1]) return [n1, '언제 와? 집에서 기다리고 있을게.', 1];
    if (s.show[0] && !s.show[1]) return [n0, short(n1) + '이 아직 밖이야… 조금만 기다리자.', 0];
    return ['', '지금은 둘 다 밖이에요. 불 꺼진 빈 집.', -1];
  }
  let typer = 0;
  function say(name, text, who) {
    $('#hmName').textContent = name || '';
    $('#hmDialog').classList.toggle('si', who === 1);
    const el = $('#hmSay'), t = String(text || '');
    clearInterval(typer);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = t; return; }
    let i = 0; el.textContent = '';
    typer = setInterval(() => { i += 1; el.textContent = t.slice(0, i); if (i >= t.length) clearInterval(typer); }, 28);
  }
  const clip = (t, n) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
  window.HOME_TAP = i => {
    const [n0, n1] = names();
    if (i === 0) { const l = P && P.myLine ? P.myLine() : ''; say(n0, clip(l, 90) || '…', 0); }
    else { const l = P && P.sionLine ? P.sionLine() : ''; say(n1, clip(l, 90) || pick(LINES[phase()]), 1); }
  };
  $('#hmDialog').addEventListener('click', () => say(...openLine(situation())));

  /* ---------------- 꾸민 모습 저장 (bg·누가 보일지 같은 화면 상태는 빼고) ---------------- */
  const SKIP = new Set(['bg', 'duo', 'slot', 'who', 'reclen']);
  window.HOME_PERSIST = look => {
    if (!P || !P.look) return;
    const g = {}; Object.keys(look.g).forEach(k => { if (!SKIP.has(k)) g[k] = look.g[k]; });
    P.look({ g, c: JSON.parse(JSON.stringify(look.c)) });
  };
  // 꾸미기에서 시온을 고르면 민트, 민정은 분홍
  const slotTint = () => { if (H) document.body.classList.toggle('slot-si', H.GS.slot === '1'); };
  const sseg = $('#slotSeg'); if (sseg) sseg.addEventListener('click', () => setTimeout(slotTint, 0));

  /* ---------------- 올라오는 창 ---------------- */
  const SHEETS = { sit: $('#hmSit'), play: $('.controls'), dress: $('.menu') };
  let openSheet = null;
  function header(el, title) {
    const h = document.createElement('div');
    h.className = 'hm-sheet-h';
    h.innerHTML = `<b>${title}</b><span class="hm-sp"></span><button class="hm-x" type="button" aria-label="닫기"><svg viewBox="0 0 24 24" width="14" height="14"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.6"><path d="M19 5L5 19"/><path d="M19 19L5 5"/></g></svg></button>`;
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
    if (id === 'dress' && H) { dressing = true; H.presence(true, true); slotTint(); }   // 꾸밀 때는 둘 다 보이게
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
    if (wasDress) { dressing = false; if (!quiet) apply(); else if (H) { const s = situation(); H.presence(s.show[0], s.show[1]); } }
  }
  document.querySelector('.hm-side').addEventListener('click', e => { const b = e.target.closest('[data-open]'); if (b && SHEETS[b.dataset.open]) showSheet(b.dataset.open); });

  /* ---------------- 상황 창 ---------------- */
  function chips(name, opts, cur) {
    return `<div class="hm-chips" data-k="${name}">${opts.map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${v === cur}">${esc(l)}</button>`).join('')}</div>`;
  }
  function meWhy(ms) {
    const from = ms.manual ? `${hm(ms.t0)}에 직접 고른 뒤로` : '오늘 새벽 5시부터';
    const tail = ms.last ? ` (마지막: ${esc(ms.last.t)})` : '';
    return `${from} '${esc(moveWords().join(', '))}' ${ms.n}번${tail} → 지금 ${ms.st === 'out' ? '외출' : '집'}<br>이동이 뜰 때마다 집 ↔ 외출로 바뀌어요. 캘린더는 늦게 들어와서 조금 늦을 수 있어요.`;
  }
  function drawSit() {
    const s = situation(), [n0, n1] = names(), map = Object.assign(defMap(), cfg.map || {});
    const meCur = s.ms.manual ? cfg.me : 'auto';
    const box = SHEETS.sit;
    box.innerHTML = `
      <div class="hm-row"><span class="who mj">${esc(short(n0))}</span><div>${chips('me', [['auto', '자동'], ['home', '지금 집'], ['out', '지금 외출']], meCur)}
        <p class="hm-why">${meWhy(s.ms)}</p></div></div>
      <div class="hm-row si"><span class="who si">${esc(short(n1))}</span><div>${chips('si', [['home', '집'], ['out', '외출']], s.si)}
        <p class="hm-why">출근 판단은 아직 없어서 직접 바꿔요.</p></div></div>
      <div class="hm-row"><span>지금</span><div>${chips('mode', [['auto', '집에서'], ['together', '같이 외출'], ['sleep', '잠']], cfg.mode || 'auto')}
        <p class="hm-why">시간대: ${{ day: '낮', eve: '저녁', night: '밤' }[s.ph]}${sun ? ` (해 뜸 ${hm(sun.rise)} · 해 짐 ${hm(sun.set)})` : ''}</p></div></div>
      <p class="hm-h">상황별 배경</p>
      <div class="hm-map">${SITS.map(([k, l]) => `<label class="${k === s.key ? 'now' : ''}" for="hm-map-${k}">${esc(l)}${k === s.key ? ' · 지금' : ''}</label>
        <select id="hm-map-${k}" data-map="${k}">${BG.map(([v, n]) => `<option value="${v}"${v === map[k] ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>`).join('')}</div>
      <p class="hm-h">자동 규칙</p>
      <label class="hm-field"><span>ATracker에서 '이동'으로 볼 활동 이름 (쉼표로 여러 개)</span><input class="hm-in" id="hm-r-move" value="${esc(moveWords().join(', '))}"></label>
      <p class="hm-h">이름</p>
      <label class="hm-field"><span>민정 (토끼)</span><input class="hm-in" id="hm-n0" value="${esc(n0)}"></label>
      <label class="hm-field"><span>시온 (고양이)</span><input class="hm-in" id="hm-n1" value="${esc(n1)}"></label>`;
    header(box, '상황');
  }
  const SIT = SHEETS.sit;
  SIT.addEventListener('click', e => {
    const b = e.target.closest('.hm-chips button'); if (!b) return;
    const k = b.closest('[data-k]').dataset.k, v = b.dataset.v;
    if (k === 'me') setCfg(v === 'auto' ? { me: undefined, meAt: undefined } : { me: v, meAt: new Date().toISOString() }, '홈: 민정 ' + b.textContent);
    else setCfg({ [k]: v === 'auto' ? undefined : v }, '홈: ' + ({ si: '시온', mode: '지금' }[k]) + ' ' + b.textContent);
    apply();
  });
  SIT.addEventListener('change', e => {
    const m = e.target.dataset.map;
    if (m) { setCfg({ map: Object.assign({}, cfg.map || {}, { [m]: e.target.value }) }, '홈: 상황별 배경'); apply(); return; }
    if (e.target.id === 'hm-r-move') {
      const list = e.target.value.split(/[,，]/).map(x => x.trim()).filter(Boolean);
      setCfg({ rules: list.length ? { move: list } : undefined }, '홈: 자동 규칙');
      loadAT().then(() => apply());
    }
    if (e.target.id === 'hm-n0' || e.target.id === 'hm-n1') {
      setCfg({ names: [$('#hm-n0').value.trim(), $('#hm-n1').value.trim()] }, '홈: 이름');
      drawHud();
    }
  });

  /* ---------------- 시작 ---------------- */
  function start() {
    apply(true);
    Promise.all([loadWeather(), loadAT()]).then(() => apply());
    setInterval(() => apply(), 60000);                                    // 시간대·시계
    setInterval(() => loadAT().then(() => apply()), 3 * 60000);           // ATracker
    setInterval(() => loadWeather().then(() => drawHud()), 30 * 60000);   // 날씨
  }
  if (H) start();
  else { drawHud(); say('', '3D 화면을 켜지 못했어요. 닫았다가 다시 열어 주세요.'); }
})();
