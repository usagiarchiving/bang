/* ==========================================================================
   홈 — 시온이랑 같이 있는 방
   - 3D 무대·캐릭터·꾸미기·놀이는 Fluffy Poly Pals 코드(index.html 안), 여기서는 홈 기능만
   - 나: 자동(ATracker 기록 → 집/외출) · 집 · 외출,  시온: 집 · 외출 (출근 판단은 아직 없음, 기본 집)
   - 지금: 자동(집) · 같이 외출 · 잠 → 시간대(낮/저녁/밤)에 맞춰 상황별 배경
   - 설정은 김민정 기록 settings.home3d 에 저장 (부모 화면의 window.__mjHome 으로)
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
  const DEF_RULES = { out: ['이동'], home: ['요리', '샤워', '청소', '빨래', '설거지', '휴식', '집'] };

  let cfg = {};
  try { cfg = (P && P.cfg()) || {}; } catch (e) {}
  if (!P) { try { cfg = JSON.parse(localStorage.getItem('mj-home-cfg') || '{}') || {}; } catch (e) {} }
  const rules = () => ({ out: (cfg.rules && cfg.rules.out) || DEF_RULES.out, home: (cfg.rules && cfg.rules.home) || DEF_RULES.home });
  const names = () => {
    const base = (P && P.names && P.names()) || ['김민정', '하시온'];
    return [(cfg.names && cfg.names[0]) || base[0], (cfg.names && cfg.names[1]) || base[1]];
  };
  // 바뀐 설정 저장 (김민정 기록으로, 잠깐 모아서 한 번에)
  let saveT = 0, saveMsg = '';
  function setCfg(patch, msg) {
    Object.assign(cfg, patch);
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

  /* ---------------- 나: ATracker 기록으로 자동 (이동 → 외출, 요리·샤워 등 → 집) ---------------- */
  let auto = { st: 'home', why: '' };
  const isAT = e => /^AT/i.test(e.cal || '') || /\(Hash ID:\s*\d+\)/i.test(e.note || '');
  const hits = (list, title) => list.some(k => k && String(title).includes(k));
  async function loadAT() {
    if (!P || !P.readJSON) return;
    let cal = null;
    try { cal = await P.readJSON('diary/calendar.json', {}); } catch (e) { return; }
    const now = Date.now(), since = now - 18 * 3600000, R = rules();
    const at = d => new Date(d + ':00+09:00').getTime();
    const list = ((cal && cal.events) || []).filter(e => isAT(e) && !e.allDay && e.start)
      .map(e => ({ e, s: at(e.date + 'T' + e.start) }))
      .filter(x => x.s >= since && x.s <= now + 60000)
      .sort((a, b) => a.s - b.s);
    let st = null, why = '';
    list.forEach(({ e }) => {
      const t = e.title || '';
      if (hits(R.out, t)) { st = 'out'; why = e.start + ' ' + t; }
      else if (hits(R.home, t)) { st = 'home'; why = e.start + ' ' + t; }
    });
    auto = { st: st || 'home', why };
  }

  /* ---------------- 지금 상황 → 누가 보일지 · 배경 ---------------- */
  let dressing = false, lastKey = '';
  function situation() {
    const me = cfg.me === 'home' || cfg.me === 'out' ? cfg.me : auto.st;
    const si = cfg.si === 'out' ? 'out' : 'home';
    const ph = phase();
    let key, show;
    if (cfg.mode === 'together') { key = 'out_' + ph; show = [true, true]; }
    else if (cfg.mode === 'sleep') { key = 'sleep'; show = [me === 'home', si === 'home']; }
    else { key = 'home_' + ph; show = [me === 'home', si === 'home']; }
    const map = Object.assign(defMap(), cfg.map || {});
    return { me, si, ph, key, show, bg: map[key] };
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

  /* ---------------- 위 표시 ---------------- */
  function drawHud(s) {
    s = s || situation();
    const d = new Date();
    $('#hmChip').textContent = `${d.getMonth() + 1}.${pad(d.getDate())} ${DOW[d.getDay()]} ${pad(d.getHours())}:${pad(d.getMinutes())}` + (wx ? ` · ${wx.d} ${wx.t}°` : '');
    const [n0, n1] = names(), meAuto = !(cfg.me === 'home' || cfg.me === 'out');
    const me = $('#hmMe'), si = $('#hmSi');
    me.innerHTML = `${esc(short(n0))} · ${s.me === 'out' ? '외출' : '집'}${meAuto ? ' <small>자동</small>' : ''}`;
    me.classList.toggle('out', s.me === 'out');
    me.title = meAuto ? (auto.why ? 'ATracker ' + auto.why : 'ATracker 기록 없음 → 집') : '눌러서 바꾸기';
    si.textContent = `${short(n1)} · ${s.si === 'out' ? '외출' : '집'}`;
    si.classList.toggle('out', s.si === 'out');
    const sl = document.querySelectorAll('#slotSeg button');
    if (sl[0]) sl[0].textContent = short(n0);
    if (sl[1]) sl[1].textContent = short(n1);
  }
  const short = n => { n = String(n || ''); return /^[가-힣]{3}$/.test(n) ? n.slice(1) : n; };   // 김민정 → 민정, 하시온 → 시온
  // 나: 자동 → 집 → 외출 → 자동, 시온: 집 ↔ 외출
  $('#hmMe').addEventListener('click', () => {
    const cur = cfg.me === 'home' || cfg.me === 'out' ? cfg.me : 'auto';
    const next = { auto: 'home', home: 'out', out: 'auto' }[cur];
    setCfg({ me: next }, '홈: 나 ' + ({ auto: '자동', home: '집', out: '외출' }[next]));
    apply();
  });
  $('#hmSi').addEventListener('click', () => {
    const next = cfg.si === 'out' ? 'home' : 'out';
    setCfg({ si: next }, '홈: 시온 ' + (next === 'out' ? '외출' : '집'));
    apply();
  });

  /* ---------------- 대사창 ---------------- */
  const LINES = {
    day: ['왔어? 옆에 앉아.', '오늘 뭐 하고 놀까?', '심심했는데 잘 왔다.'],
    eve: ['저녁 뭐 먹을까?', '오늘 하루 어땠어?', '해 진다. 같이 있자.'],
    night: ['오늘도 수고했어. 이리 와.', '졸리지? 조금만 더 같이 있자.', '불 끄고 같이 누울까.']
  };
  const pick = a => a[Math.floor(Math.random() * a.length)];
  function openLine(s) {
    const [n0, n1] = names();
    if (cfg.mode === 'together') return [n1, s.ph === 'night' ? '밤공기 좋다. 손 줘.' : '같이 나오니까 좋다.'];
    if (cfg.mode === 'sleep' && s.show[0] && s.show[1]) return [n1, '잘 자. 내일 봐.'];
    if (s.show[0] && s.show[1]) return [n1, pick(LINES[s.ph])];
    if (!s.show[0] && s.show[1]) return [n1, '언제 와? 집에서 기다리고 있을게.'];
    if (s.show[0] && !s.show[1]) return [n0, short(n1) + '이 아직 밖이야… 조금만 기다리자.'];
    return ['', '지금은 둘 다 밖이에요. 불 꺼진 빈 집.'];
  }
  let typer = 0;
  function say(name, text) {
    $('#hmName').textContent = name || '';
    const el = $('#hmSay'), t = String(text || '');
    clearInterval(typer);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = t; return; }
    let i = 0; el.textContent = '';
    typer = setInterval(() => { i += 1; el.textContent = t.slice(0, i); if (i >= t.length) clearInterval(typer); }, 28);
  }
  const clip = (t, n) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
  window.HOME_TAP = i => {
    const [n0, n1] = names();
    if (i === 0) { const l = P && P.myLine ? P.myLine() : ''; say(n0, clip(l, 90) || '…'); }
    else { const l = P && P.sionLine ? P.sionLine() : ''; say(n1, clip(l, 90) || pick(LINES[phase()])); }
  };
  $('#hmDialog').addEventListener('click', () => say(...openLine(situation())));

  /* ---------------- 꾸민 모습 저장 (bg·누가 보일지 같은 화면 상태는 빼고) ---------------- */
  const SKIP = new Set(['bg', 'duo', 'slot', 'who', 'reclen']);
  window.HOME_PERSIST = look => {
    if (!P || !P.look) return;
    const g = {}; Object.keys(look.g).forEach(k => { if (!SKIP.has(k)) g[k] = look.g[k]; });
    P.look({ g, c: JSON.parse(JSON.stringify(look.c)) });
  };

  /* ---------------- 올라오는 창 ---------------- */
  const SHEETS = { sit: $('#hmSit'), play: $('.controls'), dress: $('.menu') };
  let openSheet = null;
  function header(el, title) {
    const h = document.createElement('div');
    h.className = 'hm-sheet-h';
    h.innerHTML = `<b>${title}</b><span class="hm-sp"></span><button class="hm-x" type="button" aria-label="닫기"><svg viewBox="0 0 24 24" width="14" height="14"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.6"><path d="M19 5L5 19"/><path d="M19 19L5 5"/></g></svg></button>`;
    h.querySelector('.hm-x').addEventListener('click', closeSheets);
    el.prepend(h);
  }
  if (SHEETS.play) header(SHEETS.play, '놀이');
  if (SHEETS.dress) header(SHEETS.dress, '꾸미기');
  function showSheet(id) {
    if (openSheet === id) { closeSheets(); return; }
    closeSheets(true);
    openSheet = id;
    if (id === 'sit') drawSit();
    if (id === 'dress' && H) { dressing = true; H.presence(true, true); }   // 꾸밀 때는 둘 다 보이게
    SHEETS[id].classList.add('open');
    document.body.classList.add('sheet-open');
    document.querySelectorAll('.hm-nav button').forEach(b => b.classList.toggle('on', b.dataset.open === id));
  }
  function closeSheets(quiet) {
    Object.values(SHEETS).forEach(el => el && el.classList.remove('open'));
    document.body.classList.remove('sheet-open');
    document.querySelectorAll('.hm-nav button').forEach(b => b.classList.remove('on'));
    const wasDress = openSheet === 'dress';
    openSheet = null;
    if (wasDress) { dressing = false; if (!quiet) apply(); else if (H) { const s = situation(); H.presence(s.show[0], s.show[1]); } }
  }
  document.querySelector('.hm-nav').addEventListener('click', e => { const b = e.target.closest('[data-open]'); if (b && SHEETS[b.dataset.open]) showSheet(b.dataset.open); });

  /* ---------------- 상황 창 ---------------- */
  function chips(name, opts, cur) {
    return `<div class="hm-chips" data-k="${name}">${opts.map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${v === cur}">${esc(l)}</button>`).join('')}</div>`;
  }
  function drawSit() {
    const s = situation(), [n0, n1] = names(), map = Object.assign(defMap(), cfg.map || {}), R = rules();
    const meCur = cfg.me === 'home' || cfg.me === 'out' ? cfg.me : 'auto';
    const box = SHEETS.sit;
    box.innerHTML = `
      <div class="hm-row"><span>${esc(short(n0))}</span><div>${chips('me', [['auto', '자동'], ['home', '집'], ['out', '외출']], meCur)}
        <p class="hm-why">${meCur === 'auto' ? (auto.why ? `ATracker 마지막 기록: ${esc(auto.why)} → ${auto.st === 'out' ? '외출' : '집'}` : 'ATracker 기록이 없어서 집으로 봐요.') + '<br>캘린더는 15분마다 들어와서 조금 늦을 수 있어요.' : '자동으로 두면 ATracker 기록을 보고 바꿔요.'}</p></div></div>
      <div class="hm-row"><span>${esc(short(n1))}</span><div>${chips('si', [['home', '집'], ['out', '외출']], s.si)}
        <p class="hm-why">출근 판단은 아직 없어서 직접 바꿔요.</p></div></div>
      <div class="hm-row"><span>지금</span><div>${chips('mode', [['auto', '집에서'], ['together', '같이 외출'], ['sleep', '잠']], cfg.mode || 'auto')}
        <p class="hm-why">시간대: ${{ day: '낮', eve: '저녁', night: '밤' }[s.ph]}${sun ? ` (해 뜸 ${hm(sun.rise)} · 해 짐 ${hm(sun.set)})` : ''}</p></div></div>
      <p class="hm-h">상황별 배경</p>
      <div class="hm-map">${SITS.map(([k, l]) => `<label class="${k === s.key ? 'now' : ''}" for="hm-map-${k}">${esc(l)}${k === s.key ? ' · 지금' : ''}</label>
        <select id="hm-map-${k}" data-map="${k}">${BG.map(([v, n]) => `<option value="${v}"${v === map[k] ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>`).join('')}</div>
      <p class="hm-h">자동 규칙 (ATracker 활동 이름)</p>
      <label class="hm-field"><span>이 활동이면 외출</span><input class="hm-in" id="hm-r-out" value="${esc(R.out.join(', '))}"></label>
      <label class="hm-field"><span>이 활동이면 집</span><input class="hm-in" id="hm-r-home" value="${esc(R.home.join(', '))}"></label>
      <p class="hm-h">이름</p>
      <label class="hm-field"><span>나</span><input class="hm-in" id="hm-n0" value="${esc(n0)}"></label>
      <label class="hm-field"><span>시온</span><input class="hm-in" id="hm-n1" value="${esc(n1)}"></label>`;
    if (!box.querySelector('.hm-sheet-h')) header(box, '상황');
  }
  const hm = t => { const d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const SIT = SHEETS.sit;
  SIT.addEventListener('click', e => {
    const b = e.target.closest('.hm-chips button'); if (!b) return;
    const k = b.closest('[data-k]').dataset.k, v = b.dataset.v;
    const label = { me: '나', si: '시온', mode: '지금' }[k];
    setCfg({ [k]: v === 'auto' ? undefined : v }, '홈: ' + label + ' ' + b.textContent);
    if (k === 'me' && v === 'auto') loadAT().then(() => apply());
    apply();
  });
  SIT.addEventListener('change', e => {
    const m = e.target.dataset.map;
    if (m) { setCfg({ map: Object.assign({}, cfg.map || {}, { [m]: e.target.value }) }, '홈: 상황별 배경'); apply(); return; }
    const list = v => v.split(/[,，]/).map(x => x.trim()).filter(Boolean);
    if (e.target.id === 'hm-r-out' || e.target.id === 'hm-r-home') {
      setCfg({ rules: { out: list($('#hm-r-out').value), home: list($('#hm-r-home').value) } }, '홈: 자동 규칙');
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
    setInterval(() => loadAT().then(() => apply()), 5 * 60000);           // ATracker
    setInterval(() => loadWeather().then(() => drawHud()), 30 * 60000);   // 날씨
  }
  if (H) start();
  else { drawHud(); say('', '3D 화면을 켜지 못했어요. 닫았다가 다시 열어 주세요.'); }
})();
