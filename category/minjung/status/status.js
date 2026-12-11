/* ==========================================================================
   Status — 시온(고양이, 왼쪽 · 민트)이랑 민정(토끼, 오른쪽 · 분홍)이 같이 있는 방
   - 3D 무대·캐릭터·꾸미기·놀이는 Fluffy Poly Pals 코드(index.html 안), 여기서는 Status 기능만
   - 민정 위치: 왼쪽 아래에서 직접 (기본 집). ATracker '이동'은 이동이 끝난 뒤에 들어와서 안 씀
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
  const LIVE = (() => { try { return parent !== window && parent.ghdb && parent.ghdb.live ? parent.ghdb.live : null; } catch (e) { return null; } })();   // 실시간 (부모 화면과 같은 것)
  // 대화 전용 (#talk — 대화 카테고리 · simple): 3D 방은 불러오지 않고 대화창만 화면 가득 · 닫으면 대화 화면을 나감
  const TALK_ONLY = /talk/.test(location.hash);
  if (TALK_ONLY) document.documentElement.classList.add('talk-only');
  const close = () => { if (P) P.close(); else history.back(); };
  $('#hmBack').addEventListener('click', close);
  // 위 날짜 칩 = 사이트 카테고리 메뉴 (김민정 날짜와 같음)
  $('#hmChip').addEventListener('click', () => { try { const t = window.top; if (t && t.openSide) t.openSide(); } catch (e) {} });
  document.addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (!$('#stPop').hidden) closeCard(); else if (openSheet && !(TALK_ONLY && openSheet === 'talk')) closeSheets(); else close(); });

  const H = window.HOME;
  const SI = 0, MJ = 1;      // 3D 캐릭터 순서: 0 = 시온(고양이, 왼쪽), 1 = 민정(토끼, 오른쪽)
  const pad = n => String(n).padStart(2, '0');
  const DOW = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hm = t => { const d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const X_ICON = '<svg viewBox="0 0 24 24" width="14" height="14"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.6"><path d="M19 5L5 19"/><path d="M19 19L5 5"/></g></svg>';
  const BACK_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>';
  const SEARCH_ICON = '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6"/><path d="m15.2 15.2 4.8 4.8"/></svg>';
  const BARS_ICON = '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
  // 확인 팝업 (브라우저 confirm 대신 Status 카드 모양) → Promise<boolean>
  function stConfirm(msg, ok, danger) {
    return new Promise(res => {
      const bg = document.createElement('div');
      bg.className = 'st-pop st-confirm';
      bg.innerHTML = `<div class="st-card mj" role="alertdialog" aria-modal="true"><p class="st-confirm-msg">${esc(msg).replace(/\n/g, '<br>')}</p>
        <div class="st-btns"><button class="st-btn ghost" type="button" data-no>취소</button><button class="st-btn main${danger ? ' danger' : ''}" type="button" data-yes>${esc(ok || '확인')}</button></div></div>`;
      const done = v => { bg.remove(); document.removeEventListener('keydown', key, true); res(v); };
      const key = e => { if (e.key === 'Escape') { e.stopPropagation(); done(false); } else if (e.key === 'Enter') { e.preventDefault(); done(true); } };
      bg.addEventListener('click', e => { if (e.target === bg || e.target.closest('[data-no]')) done(false); else if (e.target.closest('[data-yes]')) done(true); });
      document.addEventListener('keydown', key, true);
      document.body.appendChild(bg);
      bg.querySelector('[data-yes]').focus();
    });
  }
  const gl = $('#gl');
  const sumEl = document.createElement('p');   // 오른쪽 위 날짜 밑 작은 줄
  sumEl.className = 'st-sumline'; sumEl.addEventListener('click', () => openExtra('loc'));   // 날짜 밑 줄을 누르면 바로 민정 위치 바꾸기
  // 시점 바꾸기 (날짜 · 장소 밑): 시온이랑 떨어져 있을 때만 보임 — 시온 있는 곳(시온만) ↔ 민정 있는 곳(민정만)
  let view = '';
  const viewBtn = document.createElement('button');
  viewBtn.type = 'button'; viewBtn.className = 'st-view'; viewBtn.setAttribute('aria-label', '시점 바꾸기');
  const VIEW_ICON = ['', '<svg viewBox="0 0 20 12" width="20" height="12" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="6" cy="6" r="4" fill="currentColor"/><circle cx="14" cy="6" r="4"/></svg>',
    '<svg viewBox="0 0 20 12" width="20" height="12" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="6" cy="6" r="4"/><circle cx="14" cy="6" r="4" fill="currentColor"/></svg>'];
  viewBtn.hidden = true;
  viewBtn.addEventListener('click', () => { const s = situation(); view = s.view === 'si' ? 'mj' : 'si'; apply(); });
  document.body.appendChild(viewBtn);
  document.body.appendChild(sumEl);
  const locBtn = document.createElement('button');   // 왼쪽 아래: 민정 위치
  locBtn.type = 'button'; locBtn.id = 'stLoc'; locBtn.className = 'st-loc'; locBtn.setAttribute('aria-label', '민정 위치 바꾸기');
  const blBox = document.createElement('div'); blBox.className = 'st-bl';
  blBox.append(locBtn); document.body.appendChild(blBox);

  /* ---------------- 설정 ---------------- */
  let playDraft = null, drawPlay = null, askLater = '';   // askLater: 시온이 생각 중일 때 들어온 기록 → 끝나면 한 번 더 물어봄   // eatBar: 식사 중 · 그만 (apply 가 먼저 불릴 수 있어 맨 위에)
  const BG = [
    ['living', '거실'], ['bedroom', '침실'], ['kitchen', '부엌'], ['study', '서재'], ['street', '동네 길'], ['town', '외출 거리'], ['desk', '공부 자리'], ['cookroom', '요리'], ['office', '회사'], ['barracks', '군 숙소'], ['field', '훈련장'],
    ['berry', '분홍 방'], ['cozy', '벽난로 거실'], ['room', '밤 거실'],
    ['grass', '숲 잔디밭'], ['meadow', '초원'], ['night', '밤 캠핑'],
    ['snowday', '맑은 눈밭'], ['snow', '눈 오는 숲'], ['xmas', '크리스마스 마을'], ['pond', '얼음 호수'], ['cabin', '모닥불 오두막']
  ];
  const OUR_ROOMS = new Set(['living', 'bedroom', 'kitchen', 'study', 'room', 'street', 'town', 'desk', 'cookroom', 'office', 'barracks', 'field']);
  const frameRoom = () => H.GS.bg === 'room' ? 'living' : H.GS.bg;   // 밤 거실 액자 = 거실 액자
  const SITS = [
    ['home_day', '집 · 낮'], ['home_eve', '집 · 저녁'], ['home_night', '집 · 밤'], ['sleep', '잠'],
    ['out_day', '같이 외출 · 낮'], ['out_eve', '같이 외출 · 저녁'], ['out_night', '같이 외출 · 밤']
  ];
  // 민정이 하는 일 (아이폰 캘린더 이름과 같게) — 캘린더에서 자동으로 고르고, 꾹 눌러 직접 고를 수도
  const ACTS_DEF = ['숙면', '공부', '독서', '마음', '운동', '작업', '취미', '집안일', '요리', '식사', '장보기'];
  // 하는 일 목록 (민정 카드 '목록 고치기'로 추가·이름 바꾸기·지우기 → settings.status.acts). 숙면·etc.는 고정
  // 하는 일 색 (ATracker 카테고리 색): 숙면 남색 · 공부 빨강 · 독서·마음 초록 · 운동·자기계발 파랑 · 작업 회색 · 일상(집안일·요리·식사·장보기) 노랑 · 취미 분홍
  const ACT_GROUP = { 숙면: 'sleep', 공부: 'study', 작업: 'work', 독서: 'mind', 마음: 'mind', 운동: 'body', 집안일: 'life', 요리: 'life', 식사: 'life', 장보기: 'life', 취미: 'fun' };
  const GROUP_ORDER = ['study', 'life', 'mind', 'body', 'work', 'fun', 'sleep', 'etc'];   // 빨 · 노 · 초 · 파 · 작업(남색) · 핑크 · 숙면 · etc(회색)
  const actGroup = a => ACT_GROUP[a] || (a === 'etc.' ? 'etc' : 'etc');
  const actChips = (list, attr, on) => {   // 색깔 묶음별로 (같은 색끼리 한 줄)
    const by = {}; list.forEach(a => { (by[actGroup(a)] = by[actGroup(a)] || []).push(a); });
    return GROUP_ORDER.filter(g => by[g]).map(g => `<div class="st-agroup">${by[g].map(a => `<button type="button" class="ac-${g}" ${attr}="${esc(a)}" aria-pressed="${on(a)}">${esc(a)}</button>`).join('')}</div>`).join('');
  };
  const actList = () => { let l = (Array.isArray(cfg.acts) && cfg.acts.length ? cfg.acts : ACTS_DEF).filter(a => a && a !== 'etc.');
    if (Array.isArray(cfg.acts) && (cfg.actsV || 0) < 3) ['요리', '식사', '장보기'].forEach(a => { if (!l.includes(a)) l = l.concat(a); });   /* 새로 생긴 '장보기'는 고친 목록에도 (목록을 다시 저장하면 그대로) */ return (l.includes('숙면') ? l : ['숙면'].concat(l)).concat('etc.'); };
  const winter = () => { const m = new Date().getMonth(); return m === 11 || m <= 1; };
  const defMap = () => {
    const w = winter();
    return { home_day: 'living', home_eve: 'living', home_night: 'living', sleep: 'bedroom',
      out_day: 'town', out_eve: 'town', out_night: 'town' };   // 외출: 동네 상가 거리
  };
  // 시온 기분 (게임 상태이상처럼): 눈 · 처음 몸짓 · 혼자 하는 몸짓 · 만졌을 때 눈/몸짓 — 대사는 BANG → Status
  // 시온은 차분한 성격: 웃는 눈은 아주 행복할 때(happy)만, 만졌을 때는 몸짓 없이 말풍선 + 기분 눈
  const MOODS = {
    calm:      { ko: '평온',      eye: 'half',   enter: 'tilt',    idle: ['tilt', 'stretch'] },
    happy:     { ko: '아주 행복', eye: 'smile',  enter: 'hop',     idle: ['tilt', 'clap'] },
    love:      { ko: '애정',      eye: 'half',   enter: 'hug',     idle: ['facebow', 'hug'] },
    surprised: { ko: '놀람',      eye: 'dot',    enter: 'tilt',    idle: ['tilt'] },
    sleepy:    { ko: '졸림',      eye: 'sleepy', enter: 'stretch', idle: ['stretch'] },
    bored:     { ko: '지루함',    eye: 'flat',   enter: 'tilt',    idle: ['tilt'] },
    sulky:     { ko: '삐짐',      eye: 'flat',   enter: 'shake',   idle: ['shake'] },
    tired:     { ko: '피곤',      eye: 'half',   enter: 'stretch', idle: ['stretch'] }
  };
  const PAIR = new Set(['hug', 'highfive', 'facebow']);
  // 리액션: [이름, 눈, 몸짓, 머리 위 기호] — 꾹 → 리액션 탭에서 고르면 그 캐릭터가 함
  // 리액션: [이름, 표정, 몸짓, 옆에 뜨는 기호, { mj: 민정용 표정 | si: 시온용 표정 | only: 'si'|'mj' }]
  // 표정 {eye, mouth, brow, blush}: 눈 half·bean·smile·sleepy·flat·dot / 입 cat(ω)·arch(ㅅ)·smile·open(헤)·dash(ㅡ)·o(세로) / 눈썹 worry·angry 등 / 볼 cheek
  // 민정은 기본 눈이 까만 콩이라, 따로 안 적으면 반감은 눈(half) 대신 까만 콩(bean)
  const F = (e, m, b, c) => { const o = { eye: e, mouth: m }; if (b) o.brow = b; if (c) o.blush = c; return o; };   // 안 적은 칸은 원래 모습
  const REACT = [
    ['기본', [['안녕!', F('smile', 'open'), 'wave', '~'], ['해피', F('smile', 'open', '', 'cheek'), 'hop', '✿'], ['박수', F('smile', 'open'), 'clap', '✦'], ['아하!', F('dot', 'open'), 'jump', '!']]],
    ['느끼함', [['씨익', F('half', 'smile', 'flat'), 'tilt', '✧'], ['쿨쿨', F('sleepy', 'o'), '', 'z'], ['짜잔!', F('smile', 'open'), 'spin', '★']]],
    ['단순활발', [['절레절레', F('flat', 'dash'), 'tilt', '~'], ['웃기', F('smile', 'open'), 'hop', '♪'], ['꾸벅', F('sleepy', 'arch'), 'bow', '·'], ['씁쓸', F('half', 'arch', 'worry'), 'tilt', '…'], ['맡겨줘', F('smile', 'smile'), 'jump', '✓']]],
    ['먹보', [['아차!', F('dot', 'open'), 'jump', '!'], ['부끄럼', F('half', 'arch', '', 'cheek'), 'sway', '///'], ['머뭇', F('flat', 'arch'), 'tilt', '…'], ['잘난체', F('half', 'smile', 'flat'), 'spin', '✦']]],
    ['무뚝뚝', [['끄덕끄덕', F('half', 'dash'), 'bow', '·'], ['뭐', F('dot', 'dash'), '', '?'], ['곤란', F('flat', 'arch', 'worry'), 'tilt', ';;']]],
    ['성숙함', [['깜짝', F('dot', 'open'), 'jump', '!!', { si: F('dot', 'dash') }], ['고민', F('flat', 'dash', 'worry'), 'tilt', '…'], ['한숨', F('flat', 'arch', 'worry'), 'bow', '～'], ['조용', F('sleepy', 'dash'), '', '.'], ['러브', F('smile', 'cat', '', 'cheek'), 'hug', '♥']]],
    ['아이돌', [['싱글벙글', F('smile', 'smile'), 'sway', '♪'], ['응?', F('dot', 'cat'), 'tilt', '?'], ['하품', F('sleepy', 'open'), 'stretch', 'o'], ['버럭', F('flat', 'open'), 'stomp', '#'], ['꽁꽁이', F('flat', 'arch', 'angry'), 'shiver', '❄']]],
    ['운동광', [['힘내', F('smile', 'open'), 'jump', '!'], ['당황', F('dot', 'dash'), 'jump', ';'], ['댄스', F('smile', 'open'), 'spin', '♪']]],
    ['친절함', [['까딱', F('half', 'smile'), 'tilt', '~'], ['신바람', F('smile', 'open'), 'hop', '♫'], ['실망', F('flat', 'arch'), 'bow', '…'], ['덜덜덜', F('dot', 'dash', 'worry'), 'shiver', ';;', { only: 'mj' }], ['상상', F('half', 'smile'), 'sway', '○']]],
    ['더', [['왁!', F('dot', 'open', 'angry'), 'jump', '!'], ['겁주기', F('flat', 'open', 'angry'), 'stomp', '!']]]
  ];
  const reactsFor = who => REACT.map(([g, list]) => [g, list.filter(r => !(r[4] && r[4].only && r[4].only !== (who === SI ? 'si' : 'mj')))]).filter(([, l]) => l.length);
  // 둘이 같이 있을 때: 한 명이 하면 다른 한 명이 성격대로 받아침 (시온 = 차분, 민정 = 잘 놀람·잘 웃음)
  const RESPOND = {
    '왁!': { mj: '깜짝', si: '응?' }, '겁주기': { mj: '깜짝', si: '씨익' }, '안녕!': { mj: '안녕!', si: '까딱' },
    '러브': { mj: '부끄럼', si: '러브' }, '해피': { mj: '싱글벙글', si: '까딱' }, '박수': { mj: '신바람', si: '끄덕끄덕' },
    '짜잔!': { mj: '박수', si: '박수' }, '댄스': { mj: '박수', si: '씨익' }, '버럭': { mj: '깜짝', si: '곤란' },
    '한숨': { mj: '고민', si: '까딱' }, '하품': { mj: '하품', si: '하품' }, '쿨쿨': { mj: '조용', si: '조용' },
    '응?': { mj: '뭐', si: '끄덕끄덕' }, '꽁꽁이': { mj: '곤란', si: '씨익' }, '잘난체': { mj: '박수', si: '씨익' },
    '힘내': { mj: '힘내', si: '끄덕끄덕' }, '부끄럼': { mj: '싱글벙글', si: '씨익' }, '고민': { mj: '응?', si: '응?' },
    '삐짐': { mj: '머뭇', si: '머뭇' }, '실망': { mj: '머뭇', si: '까딱' }, '깜짝': { mj: '응?', si: '까딱' }
  };
  const REACT_BY = {}; REACT.forEach(([, list]) => list.forEach(r => { REACT_BY[r[0]] = r; }));
  // 시온 기분 → 머리 위 생각 말풍선의 카오모지
  const KAO = { calm: '( ˘_˘ )', happy: '(｡•ᴗ•｡)', love: '(˘ᵕ˘)♡', surprised: '( ꒪o꒪ )', sleepy: '( ˘ω˘ )zZ', bored: '( ¬_¬ )', sulky: '( ˘^˘ )', tired: '( ´ー｀)' };
  const TOUCH_FALLBACK = ['…….', '……왜요.'];
  const TIME_FALLBACK = '08:00 일어났어요, 여보? ……나는 더 잘 건데. 이리 와서 같이 자요.\n12:00 배고프다……. 뭐 맛있는 거 없어요? 당신이 직접 먹여주는 걸로.\n18:00 이제 왔네요. 늦었잖아. ……오늘 하루 종일, 당신 생각만 했는데.\n23:00 졸리다. ……이리 와요.';
  const moodCfg = () => { try { return (P && P.moods && P.moods()) || {}; } catch (e) { return {}; } };

  let cfg = {};
  try { cfg = (P && P.cfg()) || {}; } catch (e) {}
  if (!P) { try { cfg = JSON.parse(localStorage.getItem('mj-status-cfg') || '{}') || {}; } catch (e) {} }
  // 민정 위치 (왼쪽 아래에서 바로 바꿈 · 추가·수정·삭제). '집'은 지울 수 없음, 집이 아니면 외출로 봄
  const PLACES_DEF = ['집', '외출', '출근', '학교', '산책'];
  // 현대물 AU: 시온은 장거리 · 자기 직업대로 혼자 생활 → 기본이 '같이 있지 않음'(부대 근무), 같이 있으려면 si 'home'
  const AU = () => { try { return !!(P && P.world && P.world() === 'au'); } catch (e) { return false; } };
  const isWork = p => p === '출근' || p === '일';   // 출근 (예전 이름 '일')
  const places = () => { const l = Array.isArray(cfg.places) && cfg.places.length ? cfg.places.filter(Boolean) : PLACES_DEF.slice(); return l.includes('집') ? l : ['집'].concat(l); };
  const placeOf = v => v === 'home' ? '집' : v === 'out' ? '외출' : v;
  const moveWords = () => (cfg.rules && Array.isArray(cfg.rules.move) && cfg.rules.move.length ? cfg.rules.move : ['이동']);
  const names = () => {
    const base = (P && P.names && P.names()) || ['김민정', '하시온'];   // [민정, 시온]
    return { mj: (cfg.names && cfg.names.mj) || base[0], si: (cfg.names && cfg.names.si) || base[1] };
  };
  const short = n => { n = String(n || ''); return /^[가-힣]{3}$/.test(n) ? n.slice(1) : n; };   // 김민정 → 민정, 하시온 → 시온
  let saveT = 0, saveMsg = '';
  let staging = false, sitSnap = null, sitDirty = false;   // 상황 창이 열려 있으면 '저장'을 눌러야 저장
  function setCfg(patch, msg) {
    Object.keys(patch).forEach(k => { if (patch[k] === undefined) delete cfg[k]; else cfg[k] = patch[k]; });
    if (!staging && window.SessBar && ['session', 'sessUi', 'eatStop'].some(k => k in patch)) SessBar.post(cfg);   // 같이 하기: 메인·다른 탭에도 바로
    if (staging) { sitDirty = true; const b = document.querySelector('.st-sit-bar .st-dirty'); if (b) b.textContent = '저장 안 한 게 있어요'; return; }
    saveMsg = msg || saveMsg || 'Status 설정';
    clearTimeout(saveT);
    saveT = setTimeout(() => {
      const keep = Object.assign({}, cfg); delete keep.look;
      if (P) P.set(keep, saveMsg); else try { localStorage.setItem('mj-status-cfg', JSON.stringify(keep)); } catch (e) {}
      saveMsg = ''; saveT = 0;
    }, 900);
  }

  /* ---------------- AI 상태 (letters.json 의 status) ---------------- */
  // { me: { acts, etc, at }, sion_note, ctx, sion: { act, line, mood, at, model }, log: [] }
  const ai = () => { try { return (P && P.ai && P.ai.get()) || {}; } catch (e) { return {}; } };
  const fresh = (t, h) => t && Date.now() - Date.parse(t) < (h || 3) * 3600000;
  // 마지막으로 Status를 연 때(settings.status.seen)부터 몇 시간 만인지 — 18시간 넘으면 시온이 한숨·삐짐 (새 AI 상태가 오기 전까지)
  const openedAt = Date.now();
  const gapH = cfg.seen ? (openedAt - Date.parse(cfg.seen)) / 3600000 : 0;
  const ABSENT = gapH >= 18;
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
  // 시간대: 마이홈처럼 해 뜨는·지는 시각 앞뒤 40분은 새벽(dawn)·저녁(dusk), 그 밖은 낮·밤 (날씨를 못 받으면 7:10 / 17:20)
  function phase() {
    const now = Date.now(), d = new Date();
    let rise = sun && sun.rise, set = sun && sun.set;
    if (!rise || !set) { const a = new Date(d), b = new Date(d); a.setHours(7, 10, 0, 0); b.setHours(17, 20, 0, 0); rise = a.getTime(); set = b.getTime(); }
    const m = 40 * 60000;
    if (now < rise - m || now > set + m) return 'night';
    if (Math.abs(now - rise) <= m) return 'dawn';
    if (Math.abs(now - set) <= m) return 'dusk';
    return 'day';
  }
  const phKey = p => p === 'dusk' ? 'eve' : p === 'dawn' ? 'day' : p;   // 상황별 배경·대사는 낮·저녁·밤 3개로
  const PH = { dawn: '새벽', day: '낮', dusk: '저녁', night: '밤' };

  /* ---------------- 캘린더 (아이폰 + ATracker): 이동 → 집/외출, 지금 진행 중인 일 → 하는 일 자동 ---------------- */
  let moves = [], calNow = [], works = [];   // works: 알바·출근 일정 (앞뒤 10분은 오가는 길)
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
      actList().forEach(a => { if (a !== 'etc.' && a !== '숙면' && (e.cal === a || String(e.title || '').includes(a))) acts.add(a); });
    });
    calNow = [...acts];
    works = ev.filter(e => !isAT(e) && /알바|아르바이트|출근|근무/.test((e.title || '') + ' ' + (e.cal || '')))
      .map(e => ({ s: at(e.date, e.start), en: at(e.endDate || e.date, e.end || e.start) })).filter(w => w.en > now - 86400000);
  }
  // 캘린더 알바: 하는 중 = 출근 (사무실) · 시작 10분 전 / 끝나고 10분 = 오가는 길 (거리) · 그 뒤엔 집
  function workNow() {
    const now = Date.now(), pad = 10 * 60000;
    const w = works.find(w => now >= w.s && now <= w.en);
    if (w) return { k: 'work', s: w.s };
    const g = works.find(w => (now >= w.s - pad && now < w.s) || (now > w.en && now <= w.en + pad));
    return g ? { k: 'road', s: g.s } : null;
  }
  function dayStart() { const d = new Date(); if (d.getHours() < 5) d.setDate(d.getDate() - 1); d.setHours(5, 0, 0, 0); return d.getTime(); }
  function meState() {
    const manual = !!cfg.me;
    const t0 = manual ? (Date.parse(cfg.meAt || '') || 0) : dayStart();
    const after = [];   // ATracker '이동'은 이동이 끝난 뒤에 들어와서 위치에 안 씀
    const wk = workNow();
    if (wk && (!manual || t0 < wk.s - 10 * 60000)) return { st: 'out', place: wk.k === 'work' ? '출근' : '외출', road: wk.k === 'road', cal: true, manual: false, n: 0, last: null, t0 };   // 직접 고른 게 알바보다 먼저면 캘린더가 이김
    let place = manual ? placeOf(cfg.me) : '집';
    after.forEach(() => { place = place === '집' ? '외출' : '집'; });   // 이동이 뜰 때마다 집 ↔ 외출
    return { st: place === '집' ? 'home' : 'out', place, manual, n: after.length, last: after[after.length - 1] || null, t0 };
  }
  // 민정이 하는 일: 꾹 눌러 고른 게 3시간 안이면 그것, 아니면 캘린더에서 자동
  function myNow() {
    const m = ai().me || {};
    if (m.at && !m.auto && fresh(m.at, 3)) return { acts: (m.acts || []).filter(a => a !== 'etc.'), etc: m.etc || '', memo: m.memo || '', auto: false };
    return { acts: calNow.slice(), etc: '', auto: true };
  }

  /* ---------------- 지금 상황 → 누가 보일지 · 배경 ---------------- */
  function actRoom(me) {
    if (me.acts.includes('숙면')) return 'bedroom';
    if (['공부', '작업', '독서'].some(a => me.acts.includes(a))) return 'study';
    if (/요리|밥|식사|설거지|커피|차/.test((me.etc || '') + ' ' + (me.memo || ''))) return 'kitchen';
    return '';
  }
  // AU 시온이 지금 있는 곳: 시온 AI가 고른 곳(3시간) → 없으면 부대 일과 (평일 08–12 훈련장 · 13–16 사무실 · 16–18 훈련장, 나머지·주말 숙소)
  function auSpot() {
    const sio = ai().sion || {};
    if (['barracks', 'field', 'office'].includes(sio.spot) && fresh(sio.at, 3)) return sio.spot;
    const d = new Date(), h = d.getHours(), wd = d.getDay();
    if (wd === 0 || wd === 6 || h < 8 || h >= 18 || h === 12) return 'barracks';
    return h >= 13 && h < 16 ? 'office' : 'field';
  }
  let dressing = false, lastKey = '', lastPh = '';
  function situation() {
    const ms = meState(), my = myNow();
    const me = ms.st, si = cfg.si === 'out' || cfg.si === 'work' ? cfg.si : AU() && cfg.si !== 'home' ? 'work' : 'home', ph = phase();   // 시온: 집 · 외출 · 출근
    let mode = cfg.mode === 'together' || cfg.mode === 'sleep' ? cfg.mode : 'home';
    if (mode === 'home' && me === 'home' && my.acts.includes('숙면')) mode = 'sleep';     // 숙면이면 잠
    const key = mode === 'together' ? 'out_' + phKey(ph) : mode === 'sleep' ? 'sleep' : 'home_' + phKey(ph);
    const inSi = mode === 'together' || si === 'home', inMj = mode === 'together' || me === 'home';
    const map = defMap(); Object.keys(cfg.map || {}).forEach(k => { if (BG.some(b => b[0] === cfg.map[k])) map[k] = cfg.map[k]; });
    // 방: 시온 AI가 고른 방(부엌에서 저녁 준비 · 공부 → 서재 · 잘 자 → 침실, 3시간 동안 · 그 뒤 민정이 하는 일을 바꾸면 그게 먼저) → 하는 일에 맞춰
    const sio = ai().sion || {}, aiMe = ai().me || {};
    const aiRoom = ['living', 'kitchen', 'study', 'bedroom'].includes(sio.room) && fresh(sio.at, 3) && !(aiMe.at && sio.at && aiMe.at > sio.at) ? sio.room : '';
    const hmNow = new Date().getHours() * 60 + new Date().getMinutes(), lateBed = hmNow >= 23 * 60 + 30 || hmNow < 5 * 60;   // 밤 11시 30분 넘으면 침실 (새벽 5시까지)
    const room = mode === 'home' && inMj && lateBed ? 'bedroom' : mode === 'home' && inMj ? (aiRoom && !(aiRoom === 'living' && cfg.byAct !== false && actRoom(my)) ? aiRoom : cfg.byAct !== false ? actRoom(my) : '') : '';
    const now = cfg.nowBg && BG.some(b => b[0] === cfg.nowBg) ? cfg.nowBg : '';   // 꾹 눌러 고른 지금 배경이 먼저
    const shop = my.acts.includes('장보기') && mode !== 'sleep' ? 'street' : '';   // 장보기 → 동네 길
    const apart = mode === 'home' && !(inSi && inMj);   // 시온이랑 떨어져 있음
    if (apart) {
      const v = view || (inMj ? 'mj' : 'si');
      const bgMj = shop || (inMj ? (room || map['home_' + phKey(ph)]) : ms.road ? 'street' : isWork(ms.place) ? 'office' : 'town'), bgSi = inSi ? map['home_' + phKey(ph)] : si === 'work' ? (AU() ? auSpot() : 'office') : 'town';   // 출근(일) → 회사
      const b = v === 'mj' ? bgMj : bgSi;
      return { me, si, ph, mode, key, inSi, inMj, apart, view: v, showSi: v === 'si', showMj: v === 'mj', bg: now || b, auto: b, my, ms };
    }
    const solo = !!(cfg.session && cfg.session.solo);   // 혼자 하기: 시온 없이 민정만 (몸짓 · 자리는 같이 하기처럼)
    const desk = mode === 'home' && (inSi || solo) && inMj && sessAct() === '공부' ? 'desk' : '';   // 공부 → 공부 자리
    const sioC = ai().sion || {}, siCook = mode === 'home' && inSi && !sessAct() && fresh(sioC.at, 1.5) && COOK_RE.test(sioC.act || '');
    // 밥 먹기: 같이 하기 '식사' · 하는 일에 식사 · 방금(40분 안) 남긴 식사 기록 · 시온이 밥 먹는 중 → 둘이 식탁에서 (요리 중이면 요리가 먼저)
    const eatTxt = /식사|밥 ?먹|먹는 ?중|먹어|먹기|챙겨 ?먹|점심 ?먹|저녁 ?먹|아침 ?먹|야식|간식|디저트|냠/;
    // '그만'(cfg.eatStop)을 누른 뒤에 새로 생긴 것만 (같이 하기 '식사'는 끝내기 전까지)
    const after = t => !cfg.eatStop || (t && t > cfg.eatStop), meAt = (ai().me || {}).at;
    // 식사 기록: 김민정 식사(🍽️) · 마이홈 요리 메뉴(🍳 점심 김치찌개 → 김민정 식사에도 들어감) · 마이홈 식탁(🍚 밥 챙겨 먹기)
    const mealRow = r => (r.src === 'record' && /^🍽️/.test(r.text || '')) || (r.src === 'myhome' && /^(🍳|🍚)/.test(r.text || ''));
    const recentMeal = (ai().talk || []).some(r => r.from === 'me' && mealRow(r) && Date.now() - Date.parse(r.at) < 40 * 60000 && after(r.at));
    const mjEat = sessAct() === '식사' || ((my.acts.includes('식사') || eatTxt.test((my.memo || '') + ' ' + (my.etc || ''))) && after(meAt)) || recentMeal;
    const siEat = fresh(sioC.at, 1.5) && eatTxt.test(sioC.act || '') && !COOK_RE.test(sioC.act || '') && after(sioC.at);
    const eat = mode === 'home' && (inSi || (solo && sessAct() === '식사')) && inMj && sessAct() !== '요리' && !siCook && (mjEat || siEat);
    const cook = mode === 'home' && inMj && sessAct() === '요리' ? 'mj' : siCook ? 'si' : eat ? 'eat' : '';   // 요리: 같이 하기 요리면 민정이, 시온이 요리를 시작하면 시온이 · 밥 먹기
    return { me, si, ph, mode, key, inSi, inMj, apart: false, view: '', showSi: inSi && !solo, showMj: inMj, solo, cook, bg: now || shop || desk || (cook ? 'cookroom' : '') || room || map[key], auto: shop || desk || (cook ? 'cookroom' : '') || room || map[key], my, ms };
  }
  function apply(force) {
    const s = situation();
    reCam();
    window.HOME_PHASE = s.ph;
    if (H) {
      if (H.GS.bg !== s.bg) H.set('bg', s.bg);
      else if (lastPh && lastPh !== s.ph && OUR_ROOMS.has(s.bg)) H.rebuild();   // 시간대가 바뀌면 창밖·불빛 다시
      if (!dressing) H.presence(s.showSi, s.showMj);
      if (!s.apart) view = '';   // 다시 같이 있으면 처음 시점으로
      viewBtn.hidden = !s.apart; if (s.apart) viewBtn.innerHTML = VIEW_ICON[s.view === 'si' ? 1 : 2];
    }
    lastPh = s.ph;
    deskSync(s);
    { const Z = window.HOME_SLEEP; if (Z) Z.on = !!H && s.mode === 'sleep' && s.bg === 'bedroom' && !dressing; }   // 쿨쿨: 잠 + 침실이면 침대에서
    { const K = window.HOME_COOK; if (K) { const on = !!H && s.bg === 'cookroom' && !dressing, who = s.cook || 'mj';
      if (on !== K.on || (on && (who === 'eat') !== (K.who === 'eat'))) { K.on = on; if (window.HOME_DESK) window.HOME_DESK.zoom = window.HOME_DESK.zoomNow = 1; if (H) H.yaw = on && who === 'eat' ? -1.15 : 0; }   // 밥 먹을 땐 옆에서 (마주 앉은 둘이 다 보이게)
      K.who = who; } }
    applyFrames();
    applyFaces();
    if (working(s) !== workOn) setTimeout(workTick, 300);
    drawTop(s);
    const k = s.key + s.inSi + s.inMj;
    if (force || k !== lastKey) { lastKey = k; if (!thinking && !force) say(...openLine(s)); }
    if (openSheet === 'sit') drawSit();
    placeDialog();
  }

  /* ---------------- 위: 날짜 · 상태창 (김민정 칩 모양) ---------------- */
  const mood = () => {
    const sio = ai().sion || {};
    if (ABSENT && !(sio.at && Date.parse(sio.at) > openedAt)) return 'sulky';
    return sio.mood && MOODS[sio.mood] && fresh(sio.at) ? sio.mood : 'calm';
  };
  function sumText(s) {
    const n = names();
    if (s.mode === 'together') return '같이 ' + (s.ms.place === '외출' ? '외출' : s.ms.place);
    if (s.mode === 'sleep') return '자는 중';
    if (s.inSi && s.inMj) return '둘 다 집';
    if (!s.inSi && !s.inMj) return s.si === 'work' && isWork(s.ms.place) ? '둘 다 출근' : '둘 다 외출';
    return s.inMj ? short(n.si) + (s.si === 'work' ? (AU() ? ' 근무 중' : ' 출근 중') : ' 외출 중') : short(n.mj) + ' ' + s.ms.place;
  }
  function drawTop(s) {
    s = s || situation();
    const d = new Date(), n = names(), sio = ai().sion || {};
    $('#hmChipT').textContent = `${d.getMonth() + 1}.${pad(d.getDate())} ${DOW[d.getDay()]} ${pad(d.getHours())}:${pad(d.getMinutes())}` + (wx ? ` · ${wx.d} ${wx.t}°` : '');
    const siAct = thinking ? '생각 중…' : (sio.act && fresh(sio.at, 6) ? sio.act : (s.inSi ? '꾹 눌러서 물어보기' : ''));
    const myActs = s.my.acts.concat(s.my.etc ? [s.my.etc] : []).join(', ');
    const mjAct = myActs;
    const m = mood(), room = OUR_ROOMS.has(s.bg) ? ' · ' + (BG.find(b => b[0] === s.bg) || [0, ''])[1] : '';
    // 왼쪽 위: 카오모지 + 시온 상태만 (카드 없이)
    $('#stStatus').innerHTML = !s.inSi && (s.si === 'out' || s.si === 'work') ? `<button class="pp-ret" type="button" data-sireturn>${esc(short(n.si))} ${s.si === 'work' ? '출근 중 · 퇴근하기' : '외출 중 · 돌아오기'}</button>` : '';
    const zzz = window.HOME_SLEEP && window.HOME_SLEEP.on && !thinking;   // 쿨쿨 자는 중엔 생각 주머니에 Zzz
    setThink(SI, s.inSi ? (thinking ? '<span class="st-dots"><i></i><i></i><i></i></span>' : zzz ? 'Zzz…' : esc(siAct)) : '');   // 기분(삐짐 등)은 꾹 눌러 카드에서
    setThink(MJ, !s.inMj ? '' : zzz ? 'Zzz…' : s.my.memo ? esc(s.my.memo) : mjAct ? esc(doingTxt(s.my.acts, s.my.etc)) : '');   // 메모가 있으면 메모 그대로
    refreshTags();
    // 날짜 밑 작은 줄: 둘 다 집 · 낮 · 서재
    sumEl.textContent = `${sumText(s)} · ${PH[s.ph]}${room}${s.ms.manual ? '' : ' · 자동'}`;
    // 왼쪽 아래: 민정 위치 · 하는 일 (누르면 바로 바꾸기)
    $('#stLoc').innerHTML = `<span class="st-pl">${esc(s.ms.place)}</span>${mjAct && s.inMj ? `<span class="st-pa">${esc(mjAct)}</span>` : ''}`;
    $('#stLoc').classList.toggle('out', !s.inMj);
    const sl = document.querySelectorAll('#slotSeg button');
    if (sl[SI]) sl[SI].textContent = short(n.si);
    if (sl[MJ]) sl[MJ].textContent = short(n.mj);
  }
  /* ---------------- 생각 주머니: 캐릭터 양옆 (시온 왼쪽 · 민정 오른쪽) 지금 하는 일, 누르면 그 카드 ---------------- */
  const think = [0, 1].map(i => {
    const d = document.createElement('button');
    d.type = 'button'; d.className = 'st-think ' + (i === SI ? 'si' : 'mj'); d.hidden = true;
    d.innerHTML = '<span class="t"></span><i class="d1"></i><i class="d2"></i>';
    d.addEventListener('click', () => openCard(i));
    document.body.appendChild(d);
    return d;
  });
  function setThink(i, html) { const d = think[i]; d.hidden = !html; if (html) d.querySelector('.t').innerHTML = html; }
  const tv = typeof THREE !== 'undefined' ? new THREE.Vector3() : null;
  (function trackThink() {
    requestAnimationFrame(trackThink);
    if (!H || !tv) return;
    // 폰에서 창이 올라오면 생각 주머니는 숨김 — 대화창은 캐릭터 발밑까지만 올라오니 그대로 보임 (전체화면이면 숨김)
    const r = gl.getBoundingClientRect(), hideAll = document.body.classList.contains('sheet-open') && !wide();
    [SI, MJ].forEach(i => {
      const d = think[i]; if (d.hidden) return;
      const c = H.chars[i];
      if (hideAll || !c.root.visible || document.body.classList.contains('loading')) { d.style.visibility = 'hidden'; return; }
      d.style.visibility = '';
      // 주머니는 캐릭터 옆(시온 왼쪽 위 · 민정 오른쪽 위)에서 시작, 꼬리(동그라미 둘)는 주머니 아래 가운데
      const D = window.HOME_DESK, deskView = D && D.on && D.view === 'desk';
      if (deskView && i === MJ) { d.style.visibility = 'hidden'; return; }
      const nar = !wide(), w = d.offsetWidth, h = d.offsetHeight;
      c.root.getWorldPosition(tv);
      if (c.mini) tv.y += 0.42; else { tv.y += nar ? 2.75 : 2.3; tv.x += i === SI ? (nar ? -0.5 : -0.9) : (nar ? 0.5 : 0.9); }
      tv.project(H.camera);
      const ax = r.left + (tv.x + 1) / 2 * r.width, ay = r.top + (1 - tv.y) / 2 * r.height;
      d.style.left = Math.max(8, Math.min(innerWidth - w - 8, i === SI ? ax - w : ax)) + 'px';
      d.style.top = Math.max(56, ay - h) + 'px';
    });
  })();
  $('#stStatus').addEventListener('click', e => {
    if (e.target.closest('[data-sireturn]')) { setCfg({ si: AU() ? 'home' : undefined }, cfg.si === 'work' ? 'Status: 시온 퇴근' : 'Status: 시온 돌아옴'); apply(); setTimeout(() => react(SI, '안녕!'), 600); return; }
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
    if (first && s.inSi && ABSENT) return [n.si, gapH >= 48 ? '……이제 와요? 보고 싶었는데.' : '보고 싶은데. 왜 이제 왔어요.', SI];
    if (first && s.inSi) { const tl = timeLine(); if (tl) return [n.si, tl, SI]; }
    if (s.inSi && sio.line && fresh(sio.at)) return [n.si, sio.line, SI];
    if (s.mode === 'together') return [n.si, s.ph === 'night' ? '밤공기 좋네요. 손 줘요.' : '같이 나오니까 좋네요.', SI];
    if (s.mode === 'sleep' && s.inSi && s.inMj) return [n.si, '잘 자요. 내일 봐요.', SI];
    if (s.inSi && s.inMj) return [n.si, pick(LINES[phKey(s.ph)]), SI];
    if (s.inSi) return [n.si, '보고 싶은데. 언제 와요?', SI];
    if (s.inMj) return [n.mj, short(n.si) + (s.si === 'work' ? '이 아직 회사야… 퇴근하면 오겠지.' : '이 아직 밖이야… 조금만 기다리자.'), MJ];
    if (s.si === 'work' && s.view === 'si') return ['', short(n.si) + (AU() ? '은 부대에서 지내는 중이에요.' : '은 회사에서 일하는 중이에요.'), -1];
    if (isWork(s.ms.place) && s.view === 'mj') return ['', short(n.mj) + '은 일하는 중이에요.', -1];
    return ['', '지금은 둘 다 밖이에요. 불 꺼진 빈 집.', -1];
  }
  let sayWho = -1, sayLine = null;
  let siMain = null;   // 시온 메인 대사 (들어왔을 때·AI가 정한 것) — 시온을 누르면 대사창이 이걸로 돌아옴
  // PC·아이패드(넓은 화면): 대사창 두 개 — 왼쪽 시온(민트) · 오른쪽 민정(분홍). 안내 글은 위에 잠깐
  const wide = () => innerWidth >= 760;
  const typers = {};
  function typeInto(el, t, k) {
    clearInterval(typers[k]);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = t; return; }
    let i = 0; el.textContent = '';
    typers[k] = setInterval(() => { i += 1; el.textContent = t.slice(0, i); if (i >= t.length) clearInterval(typers[k]); }, 28);
  }
  let mjCard = null, mjCardLine = null;   // 오른쪽 민정 대사창에 지금 있는 것 [이름, 글], 그 대사(고치기용)
  const note = document.createElement('p');
  note.className = 'st-note'; note.hidden = true; document.body.appendChild(note);
  let noteT = 0;
  function showNote(t) { note.textContent = t; note.hidden = false; clearTimeout(noteT); noteT = setTimeout(() => { note.hidden = true; }, 3200); }
  // 대사창 이름표 = 카오모지: 시온은 왼쪽 위와 같은 기분 카오모지(흰 알약), 민정은 AI가 고른 것 (없으면 기본)
  const MJ_KAO_DEF = '( •ᴗ• )';
  const mjKao = () => { const sio = ai().sion || {}; return sio.mj_kao && fresh(sio.at, 6) ? sio.mj_kao : MJ_KAO_DEF; };
  const tagOf = (who, name) => who === SI ? KAO[mood()] : who === MJ ? mjKao() : (name || '');
  function refreshTags() {
    if (sayWho === SI || sayWho === MJ) $('#hmName').textContent = tagOf(sayWho);
    $('#hmName2').textContent = tagOf(MJ);
    $('#hmDialog').classList.toggle('kao', sayWho === SI || sayWho === MJ);
  }
  function mjFill() {
    if (mjCard) return;
    const o = P && P.myLineObj ? P.myLineObj() : null;
    mjCardLine = o; mjCard = [names().mj, o ? o.text : '…'];
    $('#hmName2').textContent = tagOf(MJ); $('#hmSay2').textContent = mjCard[1];
  }
  function applyWide() {
    document.body.classList.toggle('st-wide', wide());
    if (wide()) {
      mjFill();
      $('#hmDialog').classList.add('si');
      if (sayWho !== SI || !$('#hmSay').textContent) {
        const sio = ai().sion || {}, m = siMain || [names().si, sio.line || '…'];
        siMain = m; $('#hmName').textContent = tagOf(SI); if (!typers.si || !$('#hmSay').textContent) $('#hmSay').textContent = m[1]; sayWho = SI;
      }
    }
  }
  addEventListener('resize', applyWide);
  const deskView = () => !!(window.HOME_DESK && window.HOME_DESK.on && window.HOME_DESK.view === 'desk');
  // 대화 전용: 대사창이 없으니 알림(저장 못 함 · 토큰 없음 등)만 위에 잠깐
  let talkNoteT = 0;
  function talkNote(text) {
    let el = document.getElementById('stTalkNote');
    if (!el) { el = document.createElement('div'); el.id = 'stTalkNote'; el.className = 'st-talk-note'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.textContent = text; el.classList.add('on');
    clearTimeout(talkNoteT); talkNoteT = setTimeout(() => el.classList.remove('on'), 2600);
  }
  function say(name, text, who, keep) {
    if (TALK_ONLY) { if (who === -1 && text) talkNote(String(text)); return; }
    if (who === SI && deskView() && text && text !== '…') setTimeout(() => bubble(String(text)), 0);   // 책상 뷰: 대사창 대신 미니 시온 말풍선 (잠깐)
    if (wide()) {
      if (who === MJ) {
        mjCardLine = keep ? sayLine : null; mjCard = [name, String(text || '')];
        $('#hmName2').textContent = tagOf(MJ); typeInto($('#hmSay2'), mjCard[1], 'mj');
        return;
      }
      if (who !== SI) { showNote(String(text || '')); return; }
    }
    if (who === SI) siMain = [name, text];
    sayWho = who; if (who !== MJ || !keep) sayLine = who === MJ && keep ? sayLine : null;
    $('#hmName').textContent = tagOf(who, name);
    $('#hmDialog').classList.toggle('kao', who === SI || who === MJ);
    $('#hmDialog').classList.toggle('si', who === SI);
    if (who === SI && text === '…' && thinking) { clearInterval(typers.si); $('#hmSay').innerHTML = '<span class="st-dots"><i></i><i></i><i></i></span>'; return; }   // 생각 중: 메시지처럼 ••• 움직임
    typeInto($('#hmSay'), String(text || ''), 'si');
  }
  const clip = (t, n) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
  $('#hmDialog2').addEventListener('click', () => {   // 넓은 화면 오른쪽 민정 대사창 → 대사 고치기
    openExtra('line', mjCardLine ? { id: mjCardLine.id, text: mjCardLine.text } : { id: null, text: mjCard && mjCard[1] !== '…' ? mjCard[1] : '' });
  });
  $('#hmDialog').addEventListener('click', () => {
    if (wide()) { if (siMain) say(siMain[0], siMain[1], SI); return; }
    if (sayWho === MJ) return openExtra('line', sayLine ? { id: sayLine.id, text: sayLine.text } : { id: null, text: $('#hmSay').textContent === '…' ? '' : $('#hmSay').textContent });
    say(...openLine(situation()));
  });
  // 대사창은 캐릭터 발밑에 (아래가 너무 좁으면 화면 아래)
  const v3 = typeof THREE !== 'undefined' ? new THREE.Vector3() : null;
  function placeDialog() {
    const box = $('.hm-bottom'); if (!box) return;
    if (!H || !v3 || document.body.classList.contains('sheet-open') || (window.HOME_DESK && window.HOME_DESK.on)) { box.style.top = ''; box.style.bottom = ''; return; }
    const r = gl.getBoundingClientRect(); let y = 0;
    H.chars.forEach(c => { if (!c.root.visible) return; c.root.getWorldPosition(v3); v3.y = 0; v3.project(H.camera); y = Math.max(y, r.top + (1 - v3.y) / 2 * r.height); });
    if (!y) { box.style.top = ''; box.style.bottom = ''; return; }
    const h = box.offsetHeight || 80;
    // 대사 3줄까지는 그 자리 그대로, 4·5줄이면 3줄일 때 자리를 가운데로 위아래 똑같이 늘어남
    let extra = 0;
    box.querySelectorAll('.hm-say').forEach(el => {
      if (!el.offsetParent) return;
      const lh = parseFloat(getComputedStyle(el).lineHeight) || 20, lines = Math.round(el.scrollHeight / lh);
      extra = Math.max(extra, Math.max(0, Math.min(lines, 5) - 3) * lh);
    });
    const h3 = h - extra, top3 = Math.min(y + 62, innerHeight - h3 - 14);
    box.style.top = Math.round(top3 - extra / 2) + 'px';
    box.style.bottom = 'auto';
  }
  addEventListener('resize', () => setTimeout(() => { placeDialog(); reCam(); drawSize(); }, 50));
  if (window.ResizeObserver) new ResizeObserver(() => placeDialog()).observe($('.hm-bottom'));   // 대사가 길어지면 다시 자리 잡기

  /* ---------------- 표정 ----------------
     시온: 기분대로 · 민정(토끼): 까만 콩 ↔ 웃는 눈 랜덤 · 둘 다 침실이나 잠이면 졸린 눈
     민정 카드에서 표정을 직접 고르면 1시간 유지 · 민정 입은 기본(웃음), ㅡ ㅡ·점 눈일 땐 ㅅ (ㅡㅅㅡ) */
  const MJ_FACES = [['auto', '자동'], ['bean', '까만 콩'], ['smile', '웃는'], ['sleepy', '졸린'], ['flat', 'ㅡ ㅡ'], ['dot', '점']];
  const FACE_HOLD = 3600000;
  const FK = ['eye', 'mouth', 'brow', 'blush'];
  const pickF = c => { const o = {}; FK.forEach(k => { o[k] = c && c[k]; }); return o; };
  let base = [null, null], faceTemp = [null, null], faceT = [0, 0], mjEye = 'bean', mjT = 0;
  const mjManual = () => cfg.mjFace && cfg.mjFaceAt && Date.now() - Date.parse(cfg.mjFaceAt) < FACE_HOLD ? cfg.mjFace : '';
  const sleepyNow = s => s.mode === 'sleep' || s.bg === 'bedroom';
  function applyFaces() {
    if (!H || !H.face || dressing) return;
    if (!base[SI]) base = [pickF(H.CS[SI]), pickF(H.CS[MJ])];
    const s = situation();
    // 원래 모습 위에 (리액션 표정이 있으면 그걸) 얹음
    const K = window.HOME_COOK, ck = K && K.on;
    const CF = { scoop: ['bean','arch'], bite: ['bean','o'], chew: ['smile','cat'], yum: ['smile','open'], sip: ['half','arch'], gaze: ['smile','smile'], chop: ['bean','arch'], stir: ['bean','arch'], walk: ['bean','arch'], taste: ['smile','smile'], notice: ['dot','o'], sit: ['bean','smile'], swing: ['smile','smile'], look: ['round','cat'], tap: ['bean','arch'], clap: ['smile','smile'] };
    const cookFace = i => { if (!ck) return null; const m = H.chars[i].lifeMode; if (i === SI && H.chars[SI].action === 'nibble') return { eye: ({ peek: 'round', nibble: 'smile', startle: 'dot' })[m] || 'half' }; const f = CF[m]; return f ? (i === SI ? { eye: f[0] === 'bean' ? 'half' : f[0] } : { eye: f[0], mouth: f[1] }) : null; };
    const lm = window.HOME_DESK && window.HOME_DESK.on && H.chars[SI].lifeMode;
    const deskEye = !lm ? '' : ['sleep', 'lie', 'doze'].includes(lm) ? 'sleepy' : lm === 'peek' || lm === 'lift' ? 'round' : lm === 'cheer' || lm === 'react' ? 'smile' : 'half';
    const zz = window.HOME_SLEEP && window.HOME_SLEEP.on;   // 쿨쿨: 둘 다 감은 눈 (뒤척일 땐 반쯤)
    const si = Object.assign({}, base[SI], { eye: deskEye || (sleepyNow(s) ? 'sleepy' : MOODS[mood()].eye) }, cookFace(SI) || {}, zz ? { eye: H.chars[SI].lifeMode === 'stir' ? 'half' : 'sleepy' } : {}, faceTemp[SI] || {});
    si.browCol = (H.CS[SI] && H.CS[SI].eyeCol) || '#405446'; si.blushCol = '#f2b6c2';   // 시온 볼터치: 민트 몸에 어울리는 분홍
    H.face(SI, si);
    const wk = working(s) || studying(s), e = mjManual() || (sleepyNow(s) ? 'sleepy' : wk ? (workSmile ? 'smile' : 'bean') : mjEye);
    const mj = Object.assign({}, base[MJ], { eye: e, mouth: wk && !workSmile ? 'arch' : e === 'flat' || e === 'dot' ? 'arch' : base[MJ].mouth }, cookFace(MJ) || {}, zz ? { eye: H.chars[MJ].lifeMode === 'stir' ? 'half' : 'sleepy', mouth: 'cat' } : {}, faceTemp[MJ] || {});
    mj.browCol = (H.CS[MJ] && H.CS[MJ].eyeCol) || '#272626'; mj.blushCol = '#f3b3c5';
    H.face(MJ, mj);
  }
  /* ---------------- 같이 하기: 민정이 집안일 중이면 앞치마 + 빗자루로 계속 쓸기 (중간 리액션), 시온은 섞어서 (구경 · 가끔 같이 쓸기 · 방해) ---------------- */
  const working = s => !!(s && s.inMj && s.mode !== 'sleep' && sessAct() === '집안일');
  const studying = s => !!(s && s.inMj && (s.inSi || s.solo) && s.mode === 'home' && sessAct() === '공부');   // 공부 자리 (둘 다 집 · 혼자 하기면 민정만)
  let workOn = false, workT = 0, workSmile = false, siJoin = 0;
  function workTick() {
    clearTimeout(workT);
    const s = situation(), on = !!H && working(s) && !dressing;
    const W = window.HOME_WORK;
    if (W) { W.broom[MJ] = on; W.apron[MJ] = on; W.broom[SI] = on && siJoin > 0; }
    if (on !== workOn) { workOn = on; applyFaces(); }
    if (!on) { siJoin = 0; return; }
    workT = setTimeout(workTick, 2300);
    if (document.hidden) return;
    const c = H.chars, si = c[SI].root.visible, r = Math.random();
    if (r < 0.1) { react(MJ, pick(['응?', '까딱', '끄덕끄덕']), 2, true); workSmile = true; applyFaces(); setTimeout(() => { workSmile = false; applyFaces(); }, 1800); }   // 중간 리액션 (가끔만 웃음)
    else H.act('sweep', c[MJ]);
    if (!si) return;
    if (siJoin > 0) { siJoin--; H.act('sweep', c[SI]); return; }
    const q = Math.random();
    if (q < 0.06) siJoin = 3 + Math.floor(Math.random() * 3);              // 가끔 같이 쓸기 (몇 번)
    else if (q < 0.1) {                                                     // 방해: 쓴 자리에 뛰어들기 → 민정 부르르
      H.act('jump', c[SI]); setTimeout(() => { if (workOn) { H.act('shake', c[MJ]); faceTemp[MJ] = { eye: 'dot', mouth: 'o' }; applyFaces(); setTimeout(() => { faceTemp[MJ] = null; applyFaces(); }, 1600); } }, 700);
    }
  }
  /* ---------------- 공부 자리: 배경이 desk 면 공부 모드 (민정 책상에서 공부 · 시온 소파/기웃/잠 · 책상 뷰엔 미니 시온) ---------------- */
  const deskBtn = document.createElement('button');
  deskBtn.type = 'button'; deskBtn.className = 'st-deskview'; deskBtn.hidden = true; deskBtn.setAttribute('aria-label', '3인칭 ↔ 책상 뷰');
  const DESK_ICON = { third: '<svg viewBox="0 0 20 16" width="18" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><path d="M2 10h16M5 10v4M15 10v4"/><rect x="6" y="3" width="8" height="5" rx="1"/></svg>',
    desk: '<svg viewBox="0 0 20 16" width="18" height="15" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="10" cy="8" r="5.5"/><path d="M10 2.5v2M10 11.5v2M4.5 8h2M13.5 8h2"/></svg>' };
  deskBtn.addEventListener('click', () => { const D = window.HOME_DESK; if (!D) return; D.view = D.view === 'desk' ? 'third' : 'desk'; deskBtn.innerHTML = DESK_ICON[D.view]; if (H) H.yaw = 0; document.body.classList.toggle('st-deskview-on', D.view === 'desk'); });
  document.body.appendChild(deskBtn);
  /* ---------------- 방 불 켜기·끄기 + 밝기 (집 공통, settings.status.light = { off, k }) ---------------- */
  const lightOf = () => { const l = cfg.light || {}; return { off: !!l.off, k: l.k >= 0.5 && l.k <= 1.5 ? l.k : 1 }; };
  window.HOME_LIGHT = lightOf();
  function setLight(patch) {   // 미리보기만 (NOW 카드 '저장'에서 등록)
    const l = Object.assign(lightOf(), patch);
    if (!l.off && l.k === 1) delete cfg.light; else cfg.light = l;
    window.HOME_LIGHT = lightOf();
    if (H) H.rebuild();
  }
  $('#stPop').addEventListener('input', e => { if (!card || card.kind !== 'now' || e.target.dataset.lightk == null) return; const k = +e.target.value / 100; e.target.nextElementSibling.textContent = Math.round(k * 100) + '%'; window.HOME_LIGHT = Object.assign(lightOf(), { k }); if (H) H.rebuild(); });
  $('#stPop').addEventListener('change', e => { if (!card || card.kind !== 'now' || e.target.dataset.lightk == null) return; setLight({ k: +e.target.value / 100 }); });
  /* ---------------- 같이 하기: Start 를 눌러야 시작 (settings.status.session = { act, name, at, paused, pausedMs }) ---------------- */
  const sessAct = () => (cfg.session && cfg.session.act) || '';
  const sessMs = () => window.SessBar ? SessBar.sessMs(cfg.session) : 0;
  const durTxt = ms => window.SessBar ? SessBar.durTxt(ms) : Math.round(ms / 60000) + '분';
  // 같이 하기 타이머 (모양·자리·꾹 눌러 고르기는 sess-bar.js — 메인·마이홈·다이어리와 같은 것)
  // 사이트 안에서 열렸으면(부모 화면에 사이트 전체 타이머가 있으면) 여기서는 따로 띄우지 않음 → 타이머는 하나
  const parentBar = (() => { try { return window.parent !== window && window.parent.SessBar && window.parent.SessBar.hasGlobal && window.parent.SessBar.hasGlobal(); } catch (e) { return false; } })();
  const sessUiBar = window.SessBar && !parentBar ? SessBar.create({
    get: () => ({ session: cfg.session, sessUi: cfg.sessUi }),
    saveUi: u => setCfg({ sessUi: u }, 'Status: 같이 하기 타이머 모양·자리'),
    pause: () => { const x = cfg.session; setCfg({ session: SessBar.togglePause(x) }, x.paused ? 'Status: 같이 하기 다시' : 'Status: 같이 하기 잠깐 멈춤'); drawSess(); },
    end: () => stConfirm(cfg.session && cfg.session.solo ? '타이머를 끝낼까요?' : '같이 하기를 끝낼까요?', '끝내기').then(ok => { if (ok) sessEnd(); }),
    fix: () => openExtra('sfix', { live: true })   // 이름·시간을 누르면 시간 고치기
  }) : null;
  function drawSess() { if (sessUiBar) sessUiBar.draw(); }
  // 다른 기기에서 같이 하기를 바꿨으면: 화면이 보일 때 20초마다 · 다시 볼 때 (저장 기다리는 게 없을 때만)
  const sessPull = () => {
    if (!P || !P.statusPull || document.hidden || staging || saveT) return;
    P.statusPull().then(d => {
      if (!d || saveT) return;
      const keys = ['session', 'sessUi', 'eatStop'];
      if (keys.every(k => JSON.stringify(d[k]) === JSON.stringify(cfg[k]))) return;
      keys.forEach(k => { if (d[k] === undefined) delete cfg[k]; else cfg[k] = d[k]; });
      apply(); drawSess();
    }).catch(() => {});
  };
  // 같이 하기: 저장소의 minjung.json 이 바뀌면 바로 (부모 화면의 ghdb.live) · 없으면 예전처럼 20초마다
  if (LIVE) LIVE.on('minjung/minjung.json', sessPull, window.frameElement || null);
  else { setInterval(sessPull, 20000); document.addEventListener('visibilitychange', sessPull); }
  // 다른 창(메인·다른 탭)에서 같이 하기를 바꾸면 바로 (저장은 그쪽이 함)
  if (window.SessBar) SessBar.listen(d => {
    ['session', 'sessUi', 'eatStop'].forEach(k => { if (d[k] === undefined) delete cfg[k]; else cfg[k] = d[k]; });
    apply(); drawSess();
  });
  // solo: 혼자 하기 (타이머 · 민정 몸짓은 같게, 시온은 안 끼어듦)
  function sessStart(act, name, solo) {
    const at = new Date().toISOString();
    setCfg({ session: Object.assign({ act, name, at }, solo ? { solo: true } : {}) }, 'Status: ' + (solo ? '혼자 하기 ' : '같이 하기 ') + act);
    if (P && P.ai) {
      const prev = snapMe(), rid = 'a' + Date.now().toString(36);
      const me = Object.assign({ acts: [act], etc: '', at, row: rid }, name ? { memo: name } : {});
      P.ai.local(st => { st.me = me; });
      tellSion(solo ? '혼자 하기 시작' : '같이 하기 시작', st => { st.me = me; st.talk = (st.talk || []).concat([{ id: rid, prevMe: prev, sess: at, from: 'me', kind: 'act', src: 'record', text: act === '숙면' ? '▶ 잠들기' + (name ? ' (' + name + ')' : '') : '▶ ' + (solo ? '혼자 ' : '') + (name ? name + ' (' + act + ')' : act) + ' 시작', at }]).slice(-3000); });
    }
    apply(); drawSess();
  }
  function sessEnd(endAt) {   // endAt: 끝난 시각을 직접 정할 때 (End 를 늦게 눌렀을 때)
    const x = cfg.session; if (!x) return;
    const endT = endAt ? Math.min(Date.now(), Math.max(Date.parse(x.at), endAt)) : null;
    const ms = endT ? Math.max(0, (x.paused ? Math.min(endT, Date.parse(x.paused)) : endT) - Date.parse(x.at) - (x.pausedMs || 0)) : sessMs(), at = new Date(endT || Date.now()).toISOString();
    setCfg(Object.assign({ session: undefined }, x.act === '식사' ? { eatStop: at } : {}), 'Status: ' + (x.solo ? '혼자 하기' : '같이 하기') + ' 끝');   // 식사를 끝내면 밥 먹는 장면도 끝
    if (P && P.ai) {
      const prev = snapMe(), rid = 'a' + Date.now().toString(36);
      P.ai.local(st => { st.me = { acts: [], etc: '', at, row: rid }; });
      tellSion(x.solo ? '혼자 하기 끝' : '같이 하기 끝', st => { st.me = { acts: [], etc: '', at, row: rid };
        st.talk = (st.talk || []).concat([Object.assign(SessBar.endRow(x, ms, at, rid), { prevMe: prev })]).slice(-3000); });   // 끝 줄 모양은 sess-bar.js 와 같은 것
    }
    apply(); drawSess();
  }
  setInterval(() => { const D = window.HOME_DESK; if (D && D.on) D.info.startMs = Date.now() - sessMs(); }, 1000);
  let lastLm = ''; setInterval(() => { const D = window.HOME_DESK, K = window.HOME_COOK, Z = window.HOME_SLEEP; if (!H || !((D && D.on) || (K && K.on) || (Z && Z.on))) return; const lm = (H.chars[SI].lifeMode || '') + '|' + (H.chars[MJ].lifeMode || ''); if (lm !== lastLm) { lastLm = lm; applyFaces(); } }, 250);   // 공부 자리: 동작 바뀌면 시온 얼굴도
  const COOK_RE = /요리|저녁 (준비|해|하)|아침 (준비|해|하)|점심 (준비|해|하)|밥 (짓|하|해)|볶|끓이|굽는|부치|썰|국 (끓|하)|반찬/;
  const doingTxt = (acts, etc) => { const a = acts.filter(x => x !== 'etc.'); if (a.includes('숙면')) return '자는 중'; const t = a.concat(etc ? [etc] : []).join(' · '); return t ? t + ' 하는 중' : ''; };
  function deskSync(s) {
    const D = window.HOME_DESK; if (!D) return;
    const on = !!H && s.bg === 'desk' && !dressing;
    if (on !== D.on) { D.on = on; D.view = 'third'; D.zoom = D.zoomNow = 1; if (H) H.yaw = 0; document.body.classList.toggle('st-desk-on', on); deskBtn.innerHTML = DESK_ICON.third; }
    deskBtn.hidden = !on;
    document.body.classList.toggle('st-deskview-on', on && D.view === 'desk');
    if (!on) return;
    const x = cfg.session || {};
    D.info.subj = (x.name || '공부').slice(0, 18);
    D.info.startMs = Date.now() - sessMs(); const d = new Date(x.at || Date.now()); D.info.start = pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function mjBlinkLoop() {
    clearTimeout(mjT);
    mjT = setTimeout(mjBlinkLoop, 4000 + Math.random() * 7000);
    mjEye = Math.random() < 0.5 ? 'bean' : 'smile';
    applyFaces();
  }

  /* ---------------- 시온: 몸짓 · 혼자 하는 몸짓 · 만졌을 때 반응 ---------------- */
  function play(motion, who) {
    who = who == null ? SI : who;
    if (!H || !motion) return;
    const c = H.chars;
    if (PAIR.has(motion)) { if (c[SI].root.visible && c[MJ].root.visible) H.act(motion); else if (c[who].root.visible) H.act('tilt', c[who]); }
    else if (c[who].root.visible) H.act(motion, c[who]);
  }
  // 리액션: 표정 3초 + 몸짓 + 머리 위 기호
  // depth 0 = 먼저 한 쪽, 1 = 받아침, 2 = (민정이 먼저 했을 때) 민정이 웃으며 한 번 더
  function react(who, name, depth, auto) {
    depth = depth || 0;
    const r = REACT_BY[name]; if (!r || !H) return;
    const [, face0, motion, icon, opt] = r;
    let face = Object.assign({}, face0);
    if (who === MJ && face.eye === 'half') face.eye = 'bean';
    if (opt && opt[who === SI ? 'si' : 'mj']) face = Object.assign({}, opt[who === SI ? 'si' : 'mj']);
    faceTemp[who] = face; applyFaces();
    clearTimeout(faceT[who]); faceT[who] = setTimeout(() => { faceTemp[who] = null; applyFaces(); }, 3200);
    if (motion) play(motion, who);
    if (!auto || cfg.reactTag) emote(who, icon, name);   // 자동 리액션은 태그 없이 (놀이 → 상호작용 '태그 보이기'면 보임)
    // 상대가 받아침 (둘 다 보일 때, 받아치기로 시작된 건 다시 안 받아침)
    const other = who === SI ? MJ : SI, resp = RESPOND[name] && RESPOND[name][other === SI ? 'si' : 'mj'];
    const allowed = (w, nm) => REACT_BY[nm] && !(REACT_BY[nm][4] && REACT_BY[nm][4].only && REACT_BY[nm][4].only !== (w === SI ? 'si' : 'mj'));
    if (!H.chars[other].root.visible) return;
    if (depth === 0) {
      // 받아치기 표에 없으면 성격대로 기본 받아침 (시온은 끄덕·까딱, 민정은 싱글벙글·응?)
      const r2 = resp || (other === SI ? pick(['까딱', '끄덕끄덕', '씨익']) : pick(['싱글벙글', '응?', '해피']));
      if (allowed(other, r2)) setTimeout(() => react(other, r2, 1, auto), 900);
    } else if (depth === 1 && cfg.reactChain !== false) {
      // 받아친 뒤 처음 한 쪽이 한 번 더: 민정은 웃는 얼굴, 시온은 끄덕·씨익 (시온→민정→시온 · 민정→시온→민정)
      const back = who === SI ? pick(['싱글벙글', '해피', '웃기']) : pick(['씨익', '끄덕끄덕', '까딱']);
      if (allowed(other, back)) setTimeout(() => react(other, back, 2, auto), 1100);
    }
  }
  let lastTouch = '';
  function touchSion() {
    if (deskView() && H) {   // 책상 뷰: 미니 시온이 들렸다 내려놔지면서 직전 대사
      const D = window.HOME_DESK; D.liftAt = H.clock ? H.clock() : null;
      const m = siMain && siMain[1] && siMain[1] !== '…' ? siMain[1] : ((ai().sion || {}).line || '');
      if (m) setTimeout(() => bubble(m), 1250);
      return;
    }
    const m = mood(), M = MOODS[m], list = ((moodCfg().touch || {})[m] || []).filter(Boolean);
    const pool = list.length ? list : TOUCH_FALLBACK;
    let line = pick(pool); if (pool.length > 1 && line === lastTouch) line = pick(pool.filter(x => x !== lastTouch));
    lastTouch = line;
    const t = line.replace(/[(（][^)）]*[)）]/g, '').trim() || '…';
    bubble(t);           // 만졌을 때 대사는 위 말풍선에만
    if (sayWho !== SI && siMain) { const m = siMain; say(m[0], m[1], SI); }   // 대사창은 시온 메인 대사로
    play('tilt', SI);
  }
  window.HOME_TAP = i => {
    if (i === SI) { touchSion(); return true; }       // 시온: 점프 대신 말풍선 반응
    const n = names(), o = P && P.myLineObj ? P.myLineObj() : null;
    sayLine = o; say(n.mj, o ? o.text : '…', MJ, true);
    return false;
  };
  let lastMoodAt = '';
  function onNewSion() {
    const sio = ai().sion || {};
    refreshTags();
    applyFaces();
    if (sio.at && sio.at !== lastMoodAt) { lastMoodAt = sio.at; setTimeout(() => play(MOODS[mood()].enter), 600); }
  }
  // 자동 리액션 (상황 창에서 끄기): 50~100초마다, 둘이 있으면 40% 확률로 한 명이 먼저 하고 상대가 받아침
  const SI_AUTO = { calm: ['까딱', '끄덕끄덕', '응?', '씨익'], happy: ['해피', '박수', '안녕!'], love: ['러브', '씨익'], surprised: ['깜짝', '응?'],
    sleepy: ['하품', '쿨쿨'], bored: ['고민', '한숨', '왁!', '겁주기'], sulky: ['한숨', '머뭇'], tired: ['하품', '한숨'] };
  function mjAuto(s) {
    const a = s.my.acts;
    if (a.includes('숙면')) return ['쿨쿨'];
    if (a.some(x => ['공부', '작업', '독서'].includes(x))) return ['고민', '힘내', '하품'];
    if (a.includes('운동')) return ['힘내', '신바람'];
    if (a.some(x => ['취미', '마음'].includes(x))) return ['싱글벙글', '신바람', '상상'];
    return ['안녕!', '해피', '응?', '싱글벙글', '왁!'].concat(s.ph === 'night' ? ['하품'] : []);
  }
  // 상호작용(자동 리액션) 간격: 놀이 → 상호작용 (settings.status.reactGap = [최소, 최대] 초, 기본 40~70)
  const GAP_DEF = [40, 70];
  const gapOf = () => { const g = cfg.reactGap; return Array.isArray(g) && g[0] >= 10 && g[1] >= g[0] && g[1] <= 600 ? g : GAP_DEF; };
  let idleT = 0;
  function idleLoop() {
    clearTimeout(idleT);
    const [a, b] = gapOf();
    idleT = setTimeout(idleLoop, (a + Math.random() * (b - a)) * 1000);
    if (!H || (openSheet && (!wide() || openSheet === 'dress')) || !$('#stPop').hidden || document.hidden) return;
    const s = situation();
    if (s.mode === 'sleep') { if (s.inSi && Math.random() < 0.3) react(SI, '쿨쿨', 1, true); return; }
    if (workOn || (window.HOME_DESK && window.HOME_DESK.on) || (window.HOME_COOK && window.HOME_COOK.on)) return;
    if (cfg.autoReact !== false) {
      const both = s.inSi && s.inMj;
      const first = cfg.reactFirst;   // 누가 먼저: 없으면 랜덤
      const who = both ? (first === 'si' ? SI : first === 'mj' ? MJ : (Math.random() < 0.5 ? SI : MJ)) : s.inSi ? SI : s.inMj ? MJ : -1;
      if (who < 0) return;
      const name = pick(who === SI ? SI_AUTO[mood()] : mjAuto(s));
      return react(who, name, both ? 0 : 1, true);      // 혼자면 받아칠 사람 없음
    }
    if (s.inSi) play(pick(MOODS[mood()].idle));
  }

  /* ---------------- 말풍선 (시온 머리 위, 꼬리는 가운데 아래) ---------------- */
  const bub = document.createElement('div');
  bub.className = 'st-bubble'; bub.hidden = true;
  bub.innerHTML = '<span></span>';
  document.body.appendChild(bub);
  let bubT = 0, bubRaf = 0;
  function bubble(text) {
    bub.firstChild.textContent = text;
    think[SI].classList.add('away');            // 하는 중 주머니는 잠깐 숨김
    bub.hidden = true; clearTimeout(bubT);
    bubT = setTimeout(() => {                    // 주머니가 사라진 뒤에 터치 대사
      bub.hidden = false; bub.classList.remove('off'); track();
      bubT = setTimeout(() => { bub.classList.add('off'); bubT = setTimeout(() => { bub.hidden = true; think[SI].classList.remove('away'); }, 250); }, 3600);
    }, 220);
    cancelAnimationFrame(bubRaf);
    const track = () => {
      if (bub.hidden || !H || !v3) return;
      const r = gl.getBoundingClientRect();
      H.chars[SI].root.getWorldPosition(v3); v3.y += H.chars[SI].mini ? 0.4 : 2.55; v3.project(H.camera);   // 책상 뷰 미니 시온이면 머리 바로 위
      bub.style.left = (r.left + (v3.x + 1) / 2 * r.width) + 'px';
      bub.style.top = (r.top + (1 - v3.y) / 2 * r.height) + 'px';
      bubRaf = requestAnimationFrame(track);
    };
  }

  /* ---------------- 방 뒷벽 액자 사진 (꾹 누르면 바꾸기) — settings.status.frames.<방>[0|1] ---------------- */
  const texCache = {};
  let framesRef = null;
  function setFrameLocal(room, i, path) {
    const fr = cfg.frames = Object.assign({}, cfg.frames || {}), list = fr[room] = (fr[room] || []).slice();
    list[i] = path; while (list.length && !list[list.length - 1]) list.pop();
    if (!list.length) delete fr[room];
  }
  function applyFrames(force) {
    const list = window.HOME_FRAMES || [];
    if (!force && list === framesRef) return;
    framesRef = list;
    const paths = ((cfg.frames || {})[frameRoom()]) || [];
    list.forEach((m, i) => {
      if (!m) return;
      if (!m.userData.plain) m.userData.plain = m.material;
      const p = paths[i];
      if (!p || !P || !P.img) { m.material = m.userData.plain; return; }
      const done = img => {
        if (!img || !m.parent) return;
        const t = new THREE.Texture(img); t.encoding = THREE.sRGBEncoding; t.needsUpdate = true;
        const ia = img.width / img.height, pa = m.userData.aspect || 1;   // 액자에 꽉 차게 가운데 자르기
        if (ia > pa) { t.repeat.set(pa / ia, 1); t.offset.set((1 - pa / ia) / 2, 0); } else { t.repeat.set(1, ia / pa); t.offset.set(0, (1 - ia / pa) / 2); }
        // 사진도 벽처럼 방 밝기를 따라감 (밤에 혼자 빛나지 않게) · 서재 모니터 화면만 그대로
        const mon = H.GS.bg === 'study' && i === 2, ph = window.HOME_PHASE, room = H.GS.bg;
        const k = mon ? 1 : room === 'room' ? 0.85 : room === 'bedroom' ? ({ dawn: 0.9, day: 1, dusk: 0.75, night: cfg.lampOff ? 0.35 : 0.6 })[ph] || 1 : ({ dawn: 0.92, day: 1, dusk: 0.88, night: 0.85 })[ph] || 1;
        m.material = new THREE.MeshBasicMaterial({ map: t, fog: false, color: new THREE.Color(k, k, k) });
      };
      if (texCache[p]) return done(texCache[p]);
      const img = new Image();
      img.onload = () => { texCache[p] = img; done(img); };
      img.src = P.img(p);
    });
  }
  function pickFrame(x, y) {
    const list = (window.HOME_FRAMES || []).filter(Boolean);
    if (!list.length || !H || !v3) return -1;
    const r = gl.getBoundingClientRect(), rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2((x - r.left) / r.width * 2 - 1, -((y - r.top) / r.height) * 2 + 1), H.camera);
    const hit = rc.intersectObjects(list, false)[0];
    if (!hit) return -1;
    // 캐릭터가 더 앞에 있으면 캐릭터
    const ch = H.chars.filter(c => c.root.visible).map(c => rc.intersectObject(c.root, true)[0]).filter(Boolean);
    if (ch.some(c => c.distance < hit.distance)) return -1;
    return hit.object.userData.frame;
  }

  const emo = [0, 1].map(i => { const d = document.createElement('div'); d.className = 'st-emote ' + (i === SI ? 'si' : 'mj'); d.hidden = true; document.body.appendChild(d); return d; });
  const emoT = [0, 0], emoRaf = [0, 0];
  function emote(who, icon, name) {
    const d = emo[who];
    d.innerHTML = `<b>${esc(icon)}</b><span>${esc(name)}</span>`;
    d.hidden = false; d.classList.remove('off');
    clearTimeout(emoT[who]); emoT[who] = setTimeout(() => { d.classList.add('off'); emoT[who] = setTimeout(() => { d.hidden = true; }, 250); }, 2600);
    cancelAnimationFrame(emoRaf[who]);
    const track = () => {
      if (d.hidden || !H || !v3) return;
      const r = gl.getBoundingClientRect();
      H.chars[who].root.getWorldPosition(v3); v3.y += 0.12; v3.x += who === SI ? -1.25 : 1.25; v3.project(H.camera);
      const hw = (d.offsetWidth || 60) / 2;
      d.style.left = Math.max(hw + 8, Math.min(innerWidth - hw - 8, r.left + (v3.x + 1) / 2 * r.width)) + 'px';
      d.style.top = (r.top + (1 - v3.y) / 2 * r.height) + 'px';
      emoRaf[who] = requestAnimationFrame(track);
    };
    track();
  }

  /* ---------------- 시온 AI: 지금 뭐 하는지 · 한마디 · 기분 ---------------- */
  // 기록(행동 줄 등)은 꼭 남기고 시온한테 물어봄 — 시온이 이미 생각 중이면 기록만 먼저 저장하고, 끝나면 이어서 물어봄
  //   (예전엔 생각 중이면 기록까지 통째로 버려져서 '■ 잠 · 일어남' 같은 줄이 안 남았음)
  function tellSion(why, fn) {
    if (!P || !P.ai) return;
    if (!thinking && P.ai.hasToken()) { askSion(why, fn); return; }
    if (P.ai.hasToken()) P.ai.write('Status: ' + why, fn).catch(er => console.warn(er)); else P.ai.local(fn);
    if (openSheet === 'talk') drawTalk(true);
    if (thinking && P.ai.hasToken()) askLater = why;
  }
  async function askSion(why, pre, quiet) {
    if (!P || !P.ai || thinking) return;
    if (!P.ai.hasToken()) { say('', 'GitHub 토큰이 있어야 시온한테 물어볼 수 있어요.', -1); return; }
    const s = situation(), n = names(), before = (ai().sion || {}).at || '';
    thinking = true; drawTop(s); if (!quiet) say(n.si, '…', SI);
    try {
      const wp = P.ai.write('Status: ' + (why || '시온 상태'), st => {
        st.ctx = { gapH: Math.round(gapH), mode: s.mode, me: s.inMj ? 'home' : 'out', place: s.ms.place, si: s.inSi ? 'home' : s.si === 'work' ? 'work' : 'out', ph: s.ph, bg: (BG.find(b => b[0] === s.bg) || [0, ''])[1], weather: wx ? `${wx.d} ${wx.t}°` : '', at: new Date().toISOString(), why: why || '시온 상태' };   // why: 직접 물어본 것(시온 상태 · 지시사항)만 새 말 없이도 대답
        if (s.my.auto) st.me = { acts: s.my.acts, etc: '', at: new Date().toISOString(), auto: true };   // 캘린더에서 자동으로 고른 것도 시온이 알게
        if (pre) pre(st);
      });
      if (openSheet === 'talk') drawTalk(true);   // 내 말·생각 중 … 은 바로
      await wp;
      if (openSheet === 'talk') drawTalk();
      // 새 답이 오면 바로 보여 줌: Actions 가 다 끝나길 기다리지 않고, 알림이 와서 새로 받았거나(1초마다 확인)
      // 15초 뒤부터는 4초마다 직접 새로 받아 봄 → 둘 중 먼저 온 쪽
      let live = true;
      const watch = (async () => {
        for (let i = 0; i < 300 && live; i++) {
          await new Promise(r => setTimeout(r, 1000));
          const a = ai().sion; if (a && a.at && a.at !== before) return;
          if (i >= 15 && i % 4 === 3 && P.ai.reload) { try { await P.ai.reload(); } catch (er) {} }
        }
      })();
      await Promise.race([P.ai.run(), watch]);
      live = false;
    } catch (e) { console.error(e); }
    thinking = false;
    if (askLater) { const w = askLater; askLater = ''; setTimeout(() => askSion(w), 400); }   // 생각하는 동안 들어온 기록에도 반응
    const st = ai();
    const ok = !!(st.sion && st.sion.at && st.sion.at !== before);
    if (ok) { apply(); say(n.si, st.sion.line || '…', SI); onNewSion(); }
    else { apply(); if (!quiet) say('', '시온이 대답을 못 했어요. 잠시 뒤 다시 해 주세요.', -1); }
    if (openSheet === 'talk') drawTalk();
    return ok;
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
    return best;        // 몸을 눌렀을 때만 (빈 곳은 -1)
  }
  window.HOME_PICK = pickChar;
  /* ---------------- 전체화면: 모서리(뒤로·날짜·위치·MENU) 숨김 ----------------
     NOW 카드(빈 배경 꾹)의 '전체화면' → 빈 배경을 다시 누르면 보임 · 폰·아이패드·PC 다 40초 동안 안 만지면 저절로 숨고, 누르면 보임 */
  let clean = '', cleanT = 0;
  function setClean(on, why) {
    clean = on ? why : '';
    document.body.classList.toggle('st-clean', !!on);
  }
  const IDLE_MS = 40000;
  const idleArm = () => { clearTimeout(cleanT); cleanT = setTimeout(() => { if (!openSheet && $('#stPop').hidden && !clean) setClean(true, 'idle'); }, IDLE_MS); };
  ['pointerdown', 'keydown', 'wheel'].forEach(ev => addEventListener(ev, e => {
    if (clean === 'idle') { setClean(false); if (ev === 'pointerdown' && e.target === gl) { e.stopPropagation(); } }
    idleArm();
  }, true));
  addEventListener('pointermove', () => { if (clean !== 'manual') idleArm(); }, { passive: true });
  gl.addEventListener('click', e => {   // 전체화면에서 빈 배경을 누르면 다시 보임
    if (clean !== 'manual') return;
    if (pickChar(e.clientX, e.clientY) < 0 && pickFrame(e.clientX, e.clientY) < 0) setClean(false);
  });
  setTimeout(idleArm, 3000);
  // 침실 무드등: 꾹 누르면 켜고 끄기 (settings.status.lampOff)
  window.HOME_LAMP_OFF = () => !!cfg.lampOff;
  function pickLamp(x, y) {
    const list = (window.HOME_LAMPS || []).filter(Boolean);
    if (!list.length || !H) return false;
    const r = gl.getBoundingClientRect(), rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2((x - r.left) / r.width * 2 - 1, -((y - r.top) / r.height) * 2 + 1), H.camera);
    const hit = rc.intersectObjects(list, false)[0]; if (!hit) return false;
    const ch = H.chars.filter(c => c.root.visible).map(c => rc.intersectObject(c.root, true)[0]).filter(Boolean);
    return !ch.some(c => c.distance < hit.distance);
  }
  gl.addEventListener('pointerdown', e => {
    clearTimeout(lp && lp.t);
    const x = e.clientX, y = e.clientY;
    lp = { x, y, t: setTimeout(() => { lp = null; lpAt = Date.now();
      if (pickLamp(x, y)) { setCfg({ lampOff: cfg.lampOff ? undefined : true }, cfg.lampOff ? 'Status: 무드등 켬' : 'Status: 무드등 끔'); if (navigator.vibrate) try { navigator.vibrate(12); } catch (er) {} if (H) { H.rebuild(); apply(); } return; }
      const fi = pickFrame(x, y); if (fi >= 0) return openExtra('frame', { i: fi }); const i = pickChar(x, y); if (navigator.vibrate) try { navigator.vibrate(12); } catch (er) {} if (i >= 0) openCard(i); else openExtra('now'); }, 520) };   // 빈 배경을 꾹 → NOW 배경
  });
  // 고양이(시온)를 그냥 누르면: 대사창에 시온 지금 한마디 (민정 대사 · 알림이 떠 있었거나 전체화면이어도)
  let lpAt = 0;
  gl.addEventListener('click', e => {
    if (Date.now() - lpAt < 800) return;   // 꾹 눌러 카드 연 손을 뗄 때는 아님
    if (pickChar(e.clientX, e.clientY) !== SI) return;
    if (clean) setClean(false);
    const sio = ai().sion || {}, m = siMain || [names().si, sio.line || '…'];
    say(m[0], m[1], SI);
    if (wide()) applyWide();
  });
  gl.addEventListener('pointermove', e => { if (lp && Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 9) { clearTimeout(lp.t); lp = null; } });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => gl.addEventListener(ev, () => { if (lp) { clearTimeout(lp.t); lp = null; } }));

  let card = null;
  function openCard(who) {
    closeSheets(true);
    const st = ai(), s = situation(), me = st.me || {};
    card = { who, together: !!cfg.session, tab: 'state', acts: new Set(s.my.auto ? s.my.acts : (me.acts || [])), etc: '', memo: '', etcPrev: s.my.auto ? '' : (me.etc || ''), memoPrev: s.my.auto ? '' : (me.memo || ''), note: st.sion_note || '' };
    if (card.etcPrev && !s.my.auto) card.acts.add('etc.');
    drawCard();
    $('#stPop').hidden = false;
  }
  // 채팅방 설정 → 이모티콘 크기: 밀면 미리보기만 · 저장을 눌러야 저장
  document.addEventListener('input', e => {
    if (!e.target.matches || !e.target.matches('[data-stkw]') || !card || card.kind !== 'tset' || !card.draft) return;
    const d = card.draft; d.stk = +e.target.value; d.dirty = true;
    document.documentElement.style.setProperty('--stk-w', d.stk + 'px'); const b = e.target.parentNode.querySelector('b'); if (b) b.textContent = d.stk;
    const sv = document.querySelector('#stPop [data-tsave]'); if (sv) sv.disabled = false;
  });
  function closeCard(saved) {
    if (card && card.kind === 'tset' && card.draft && card.draft.stk && !card.draft.stkDone) { let v = 150; try { v = (P && P.stkW && P.stkW()) || 150; } catch (e) {} document.documentElement.style.setProperty('--stk-w', v + 'px'); }   // 저장 안 하고 닫으면 되돌림
    if (card && card.kind === 'now' && card.prev && !saved) {   // 저장 안 하고 닫으면 되돌림
      const pv = card.prev; if (pv.nowBg === undefined) delete cfg.nowBg; else cfg.nowBg = pv.nowBg; if (pv.light === undefined) delete cfg.light; else cfg.light = pv.light;
      window.HOME_LIGHT = lightOf(); if (H) H.rebuild(); apply();
    }
    $('#stPop').hidden = true; card = null; }
  function openExtra(kind, extra) {
    if (kind === 'now') extra = Object.assign({ prev: { nowBg: cfg.nowBg, light: cfg.light ? Object.assign({}, cfg.light) : undefined } }, extra || {}); if (kind !== 'tedit' && kind !== 'ai' && kind !== 'tset' && kind !== 'sfix') closeSheets(true);   /* 보낸 말 고치기는 대화창 위에 */ card = Object.assign({ kind, edit: false }, extra || {}); drawExtra(); $('#stPop').hidden = false; }
  function drawExtra() {
    const el = $('#stCard'), n = names(), s = situation();
    const head = (title, sub, cls) => `<div class="st-card-h"><span class="st-tag">${esc(title)}</span><span class="st-sub">${esc(sub)}</span><button class="hm-x" type="button" data-x aria-label="닫기">${X_ICON}</button></div>`;
    el.className = 'st-card ' + (card.kind === 'frame' ? 'si' : 'mj');
    if (card.kind === 'loc') {
      const cur = s.ms.manual ? placeOf(cfg.me) : 'auto', list = places();
      el.innerHTML = head(short(n.mj), '지금 어디?') + (card.edit ? `
        <div class="st-f col"><span>위치 목록 (집은 지울 수 없어요 · ⋮⋮ 꾹 눌러서 옮기기)</span>
          <div class="st-places" data-list="p">${card.pdraft.map((p, i) => `<div class="st-prow"><span class="st-grip" data-grip aria-label="꾹 눌러서 옮기기">⋮⋮</span><input class="st-in" data-pi="${i}" value="${esc(p.v)}"${p.v === '집' ? ' readonly' : ''} maxlength="12">${p.v === '집' ? '<span class="st-pfix">고정</span>' : `<button type="button" class="st-pdel" data-pdel="${i}" aria-label="지우기">${X_ICON}</button>`}</div>`).join('')}</div>
          <div class="st-prow st-addrow"><input class="st-in" id="stPnew" placeholder="새 위치 (예: 카페)" maxlength="12"><button type="button" class="st-btn main st-padd" data-padd>추가</button></div></div>
        <div class="st-btns"><button class="st-btn ghost" type="button" data-pdefault>기본으로</button><button class="st-btn main" type="button" data-pdone>저장</button></div>` : `
        <div class="st-f col"><div class="st-seg st-locs">${[['auto', '자동']].concat(list.map(p => [p, p])).map(([v, l]) => `<button type="button" data-loc="${esc(v)}" aria-pressed="${v === cur}">${esc(l)}</button>`).join('')}</div>
          <div class="st-seg st-with-seg"><button type="button" data-with aria-pressed="${withOn()}">시온이랑 함께</button></div>
          <p class="st-hint">${s.ms.manual ? hm(s.ms.t0) + '에 고름' : '자동은 집'}</p></div>
        <div class="st-btns"><button class="st-btn ghost" type="button" data-pedit>목록 고치기</button></div>`);
      return;
    }
    if (card.kind === 'together') {
      const list = actList().filter(a => a !== 'etc.');
      el.innerHTML = head('타이머', '혼자 · 시온이랑') + `
        <div class="st-f col"><div class="st-chips st-achips">${actChips(list, 'data-tact', a => a === card.act)}</div></div>
        <label class="st-f col"><span>이름 (예: 영어 독해 · 안 써도 돼요)</span><input class="st-in" id="stTname" maxlength="24" value="${esc(card.name || '')}"></label>
        <div class="st-btns"><button class="st-btn ghost" type="button" data-tstart="solo">혼자 ▶</button><button class="st-btn main" type="button" data-tstart>같이 ▶</button></div>`;
      return;
    }
    if (card.kind === 'now') {
      const cur = cfg.nowBg || 'auto';
      el.innerHTML = head('NOW', '지금 배경') + `
        <div class="st-f col"><div class="st-seg st-locs">${[['auto', '자동 (' + ((BG.find(b => b[0] === s.auto) || [0, ''])[1]) + ')']].concat(BG).map(([v, l]) => `<button type="button" data-now="${v}" aria-pressed="${v === cur}">${esc(l)}</button>`).join('')}</div>
          <p class="st-hint">자동은 시간·장소·하는 일에 따라 바뀌어요. 고르면 '자동'으로 돌릴 때까지 그 배경이에요.</p></div>
        <div class="st-f col st-light"><span>방 불 (집 공통)</span>
          <div class="st-lrow"><div class="st-seg"><button type="button" data-light="on" aria-pressed="${!lightOf().off}">켜기</button><button type="button" data-light="off" aria-pressed="${!!lightOf().off}">끄기</button></div>
          <input type="range" min="50" max="150" step="5" data-lightk value="${Math.round(lightOf().k * 100)}"><b>${Math.round(lightOf().k * 100)}%</b></div></div>
        <div class="st-btns"><button class="st-btn ghost st-full-btn" type="button" data-full><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4"/></svg> 전체화면</button><button class="st-btn main" type="button" data-nowsave>저장</button></div>`;
      return;
    }
    if (card.kind === 'tset') {
      if (!card.draft) card.draft = { opt: talkOpt(), theme: talkTheme, files: {}, dirty: false, themeDirty: false };
      const d = card.draft, o = d.opt, segB = (k, opts) => `<div class="st-seg">${opts.map(([v, l]) => `<button type="button" data-tset="${k}" data-v="${v}" aria-pressed="${(k === 'theme' ? themeMode(o, d.theme) : String(o[k])) === v}">${esc(l)}</button>`).join('')}</div>`;
      el.innerHTML = head('대화', '채팅방 설정') + `
        <div class="st-f col"><span>글꼴 (대화창 전체)</span>${segB('font', [['pretendard', 'Pretendard'], ['system', '시스템'], ['galmuri', '갈무리'], ['mine', '내 글꼴']])}
          ${o.font === 'mine' ? `<div class="st-seg"><button type="button" data-tfont>${d.theme && d.theme.font ? '글꼴 파일 바꾸기 · ' + esc(d.theme.font.name || '') : '글꼴 파일 넣기 (.ttf · .otf · .woff)'}</button></div>` : ''}</div>
        <div class="st-f col"><span>글씨 크기</span>${segB('size', [['s', '작게'], ['m', '보통'], ['l', '크게']])}</div>
        <div class="st-f col"><span>이모티콘 크기 (메시지와 같이 · 모든 기기)</span><label class="st-stkw"><i>작게</i><input type="range" data-stkw min="90" max="220" step="5" value="${d.stk || (P && P.stkW && P.stkW()) || 150}"><i>크게</i><b>${d.stk || (P && P.stkW && P.stkW()) || 150}</b></label></div>
        <div class="st-f col"><span>대화 상대 · ${esc(P && P.sionProfile ? P.sionProfile.get().name : '시온')}</span>
          <div class="st-tprof"><span class="st-av">${avatarHtml(d.photoUrl !== undefined ? d.photoUrl : undefined)}</span>
            <div class="st-seg"><button type="button" data-tphoto="pick">프사 바꾸기</button>${(d.photoUrl !== undefined ? d.photoUrl : (P && P.sionProfile && P.sionProfile.get().photo)) ? '<button type="button" data-tphoto="del">프사 빼기</button>' : ''}</div></div>
          ${segB('name', [['true', '이름 보이기'], ['false', '이름 숨기기']])}${segB('pic', [['true', '프사 보이기'], ['false', '프사 숨기기']])}
          <p class="st-hint">프사는 메시지·전화와 같은 사진이에요</p></div>
        <div class="st-f col"><span>테마</span>${segB('theme', [['msg', '메시지와 같게'], ['mint', '민트초코'], ['own', '따로 넣기']].map(x => x))}
          ${P && P.talkTheme && P.talkTheme.presets ? `<div class="st-seg st-presets">${P.talkTheme.presets().map(([id, l]) => `<button type="button" data-tpre="${id}" aria-pressed="${themeMode(o, d.theme) === 'own' && !!(d.theme && d.theme.name && d.theme.name.startsWith(l))}">${esc(l)}</button>`).join('')}</div>` : ''}
          ${themeMode(o, d.theme) === 'own' ? `<div class="st-seg"><button type="button" data-tth="file">${card.busy ? '읽는 중…' : d.theme && d.theme.bubbles ? '바꾸기 · ' + esc(d.theme.name || '카톡 테마') : '테마 파일 넣기'}</button>${d.theme && d.theme.bubbles ? '<button type="button" data-tth="reset">빼기</button>' : ''}</div>` : ''}</div>
        <div class="st-f col"><span>🐱🐰 행동 줄</span>${segB('act', [['true', '보이기'], ['false', '숨기기']])}</div>
        <div class="st-f col"><span>날짜 글자색 (자동 = 테마 색)</span>
          <div class="st-actc"><label class="st-acol"><i>날짜</i><input type="color" data-dc value="${o.dayColor || '#897164'}"><button type="button" data-dcauto aria-pressed="${!o.dayColor}">자동</button></label></div></div>
        <div class="st-f col"><span>🐱🐰 행동 줄 모양</span>${segB('actStyle', [['pill', '알약'], ['text', '텍스트 (작고 옅게)']])}</div>
        <div class="st-f col"><span>🐱🐰 행동 줄 색 (알약일 때 · 안쪽만 고르면 테두리·글자는 자동)</span>
          ${[['si', '시온'], ['mj', '민정']].map(([w, l]) => { const c = actColors(o, w) || Object.assign({ bg: ACT_DEF[w], bdAuto: true, fgAuto: true }, actAuto(ACT_DEF[w]));
            const one = (k, lab, auto) => `<label class="st-acol"><i>${lab}</i><input type="color" data-ac="${w}.${k}" value="${c[k]}">${k === 'bg' ? '' : `<button type="button" data-acauto="${w}.${k}" aria-pressed="${auto}">자동</button>`}</label>`;
            return `<div class="st-actc"><b>${l}</b>${one('bg', '안쪽')}${one('bd', '테두리', c.bdAuto)}${one('fg', '글자', c.fgAuto)}${(o.actColor || {})[w] ? `<button type="button" class="st-acreset" data-acreset="${w}">기본</button>` : ''}</div>`; }).join('')}</div>
        ${P && P.xlock ? `<div class="st-f col"><span>X 비번 맡기기</span><div class="st-seg"><button type="button" data-txlock>${P.xlock.on() ? '시온이 맡고 있어요 🔒' : '시온한테 맡기기'}</button></div></div>` : ''}
        ${card.err ? `<p class="st-hint" style="color:#d77f9c">${esc(card.err)}</p>` : ''}
        <p class="st-hint">${card.busy ? '테마 읽는 중… (그림이 많으면 조금 걸려요)' : d.dirty ? '미리보기예요 · 저장을 눌러야 바뀌어요' : '카톡 테마 파일(.ktheme · .apk)도 넣을 수 있어요'}</p>
        <div class="st-btns"><button class="st-btn ghost" type="button" data-x>취소</button><button class="st-btn main" type="button" data-tsave${d.dirty && !card.busy ? '' : ' disabled'}>저장</button></div>`;
      el.querySelector('.st-card-h').insertAdjacentHTML('afterend', `<div class="hm-talk kt st-tprev"><div class="st-talk-list">
          <p class="st-talk-day">미리보기</p>
          <div class="st-talk-row si first"><span class="st-av">${avatarHtml(d.photoUrl !== undefined ? d.photoUrl : undefined)}</span><span class="st-nm">${esc(P && P.sionProfile ? P.sionProfile.get().name : '시온')}</span><p class="st-talk-b">여보, 뭐 해요?</p><span class="st-talk-t">20:41</span></div>
          <div class="st-talk-row si"><p class="st-talk-b">…보고 싶어서.</p><span class="st-talk-t">20:41</span></div>
          <p class="st-talk-act si"><b>🐱</b>소파에 기대어 민정을 보는 중<span>20:41</span></p>
          <div class="st-talk-row mj first"><p class="st-talk-b">나도 보고 싶었어</p><span class="st-talk-t">20:42</span></div>
          <div class="st-talk-row mj"><p class="st-talk-b">금방 갈게 ♡</p><span class="st-talk-t">20:42</span></div></div></div>`);
      lookOn(el.querySelector('.st-tprev'), o, effTheme(o, d.theme));
      return;
    }
    if (card.kind === 'ai') {
      el.innerHTML = head('AI', 'Status · 시온') + (P && P.aiQuick ? `<div class="st-qai">${P.aiQuick.html(['status'])}</div>
        <p class="st-hint">${card.pd && Object.keys(card.pd).length ? '저장을 눌러야 바뀌어요' : '나머지는 BANG → AI'}</p>
        <div class="st-btns"><button class="st-btn ghost" type="button" data-x>취소</button><button class="st-btn main" type="button" data-aisave${card.pd && Object.keys(card.pd).length ? '' : ' disabled'}>저장</button></div>` : '<p class="st-hint">김민정 화면에서 열어야 바꿀 수 있어요.</p>');
      if (card.pd) Object.entries(card.pd).forEach(([k, v]) => { const sel = el.querySelector(k[0] === '#' ? `[data-qm="${k.slice(1)}"]` : `[data-qai="${k.slice(1)}"]`); if (sel) { if (![...sel.options].some(o => o.value === v)) sel.add(new Option(v + ' (직접)', v), sel.options.length - 1); sel.value = v; } });
      return;
    }
    if (card.kind === 'sfix') {   // 같이 하기 시간 고치기: 지금 하는 중(시작 · 끝낼 시각) / 이미 끝난 기록(시작 · 끝)
      const r = card.live ? null : (ai().talk || []).find(x => x.id === card.id), x = cfg.session;
      if (!card.live && !r) { el.innerHTML = head('같이 하기', '시간 고치기') + '<p class="st-hint">기록을 찾지 못했어요.</p>'; return; }
      const st0 = card.live ? Date.parse(x.at) : Date.parse(r.start || r.at), en0 = card.live ? Date.now() : Date.parse(r.at);
      if (card.s == null) { card.s = dtLocal(st0); card.e = dtLocal(en0); }
      const ms = Date.parse(card.e) - Date.parse(card.s) - (card.live ? (x.pausedMs || 0) : 0);
      const what = card.live ? (x.name || x.act) : (r.name || r.act);
      el.innerHTML = head('같이 하기', esc(what) + ' · 시간 고치기') + `
        <label class="st-f col"><span>시작</span><input class="st-in" type="datetime-local" id="sfS" value="${card.s}"></label>
        <label class="st-f col"><span>${card.live ? '끝난 시각 (End 를 늦게 눌렀으면 실제로 끝난 때로)' : '끝'}</span><input class="st-in" type="datetime-local" id="sfE" value="${card.e}"${card.live ? ` max="${dtLocal(Date.now())}"` : ''}></label>
        <p class="st-hint" id="sfD">${ms > 0 ? '= ' + durTxt(ms) : '끝이 시작보다 늦어야 해요'}</p>
        <div class="st-btns">${card.live ? '<button class="st-btn ghost" type="button" data-sf-start>시작만 고치기</button><button class="st-btn main" type="button" data-sf-end>이 시각에 끝내기</button>' : '<button class="st-btn ghost" type="button" data-x>취소</button><button class="st-btn main" type="button" data-sf-save>저장</button>'}</div>`;
      return;
    }
    if (card.kind === 'tedit') {
      el.innerHTML = head('대화', '고치기') + `
        <label class="st-f col"><span>*OOC: …* 는 여기서만 보여요</span><textarea class="st-in" id="stTedit" rows="4" maxlength="600">${esc(card.text || '')}</textarea></label>
        <div class="st-btns"><button class="st-btn main" type="button" data-tedit-save>저장</button></div>`;
      return;
    }
    if (card.kind === 'line') {
      el.innerHTML = head(short(n.mj), '대사 고치기') + `
        <label class="st-f col"><span>${card.id ? '김민정 화면의 가장 최근 대사를 고쳐요' : '새 대사로 남겨요'}</span><textarea class="st-in" id="stLine" rows="3" maxlength="300" placeholder="${esc(card.text || '')}"></textarea></label>
        <div class="st-btns"><button class="st-btn main" type="button" data-line-save>저장</button></div>`;
      return;
    }
    if (card.kind === 'frame') {
      const p0 = ((cfg.frames || {})[frameRoom()] || [])[card.i], dr = card.fdraft;   // dr: undefined = 그대로 · null = 기본으로 · { file, url } = 새 사진
      const src = dr ? dr.url : dr === null ? '' : p0 ? P.img(p0) : '';
      el.innerHTML = head(card.i === 2 && H.GS.bg === 'study' ? '모니터' : '액자 ' + (card.i + 1), (BG.find(b => b[0] === H.GS.bg) || [0, ''])[1]) + `
        ${card.err ? `<p class="st-hint" style="color:#d77f9c">${esc(card.err)}</p>` : ''}
        <div class="st-photo">${card.busy ? '<p class="st-wait">올리는 중…</p>' : src ? `<img src="${esc(src)}" alt="">` : '<p class="st-wait">' + (dr === null ? '기본으로 돌아가요' : '아직 사진이 없어요') + '</p>'}</div>
        ${dr !== undefined ? '<p class="st-hint">저장을 눌러야 바뀌어요</p>' : ''}
        <div class="st-btns">${src ? '<button class="st-btn ghost" type="button" data-fdel>기본으로</button>' : ''}<button class="st-btn ghost" type="button" data-fpick${card.busy ? ' disabled' : ''}>${src ? '사진 바꾸기' : '사진 넣기'}</button>
          <button class="st-btn main" type="button" data-fsave${dr === undefined || card.busy ? ' disabled' : ''}>저장</button></div>`;
    }
  }
  // 파일 고르기: 아이폰은 화면에 붙은 칸이어야 고른 파일이 들어옴 → 잠깐 붙였다가 떼기
  function pickFileIn(accept, cb) {
    const inp = document.createElement('input'); inp.type = 'file'; if (accept) inp.accept = accept;
    inp.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
    document.body.appendChild(inp);
    inp.onchange = () => { const f = inp.files && inp.files[0]; inp.remove(); if (f) cb(f); };
    inp.click();
  }
  const dtLocal = t => { const d = new Date(t); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  function seg(k, opts, cur) {
    return `<div class="st-seg" data-k="${k}">${opts.map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${v === cur}">${esc(l)}</button>`).join('')}</div>`;
  }
  function drawCard() {
    if (!card) return;
    if (card.kind) return drawExtra();
    const s = situation(), n = names(), st = ai(), el = $('#stCard');
    el.className = 'st-card ' + (card.who === SI ? 'si' : 'mj');
    const head = (title, sub) => `<div class="st-card-h"><span class="st-tag">${esc(title)}</span><span class="st-sub">${esc(sub)}</span><button class="hm-x" type="button" data-x aria-label="닫기">${X_ICON}</button></div>`
      + `<div class="st-tabs">${[['state', '상태'], ['react', '리액션']].map(([v, l]) => `<button type="button" data-tab="${v}" aria-pressed="${card.tab === v}">${l}</button>`).join('')}</div>`;
    if (card.tab === 'react') {
      el.innerHTML = head(short(card.who === SI ? n.si : n.mj), '누르면 바로 해요') + `<div class="st-reacts">${reactsFor(card.who).map(([g, list]) => `<p class="st-rg">${esc(g)}</p><div class="st-rgrid">${list.map(([nm, , , ic]) => `<button type="button" data-react="${esc(nm)}"><b>${esc(ic)}</b><span>${esc(nm)}</span></button>`).join('')}</div>`).join('')}</div>`;
      return;
    }
    if (card.who === MJ && card.aedit) {
      el.innerHTML = head(short(n.mj), '하는 일 목록') + `
        <div class="st-f col"><span>⋮⋮ 꾹 눌러서 옮기기</span><div class="st-places" data-list="a">${card.adraft.map((a, i) => `<div class="st-prow"><span class="st-grip" data-grip aria-label="꾹 눌러서 옮기기">⋮⋮</span><input class="st-in" data-ai="${i}" value="${esc(a.v)}"${a.v === '숙면' ? ' readonly' : ''} maxlength="12">${a.v === '숙면' ? '<span class="st-pfix">고정</span>' : `<button type="button" class="st-pdel" data-adel="${i}" aria-label="지우기">${X_ICON}</button>`}</div>`).join('')}</div>
          <div class="st-prow st-addrow"><input class="st-in" id="stAnew" maxlength="12"><button type="button" class="st-btn main st-padd" data-aadd>추가</button></div></div>
        <div class="st-btns"><button class="st-btn ghost" type="button" data-adefault>기본으로</button><button class="st-btn main" type="button" data-adone>저장</button></div>`;
      return;
    }
    if (card.who === MJ) {
      const fCur = mjManual() || 'auto';
      el.innerHTML = head(short(n.mj), '지금 뭐 해?') + `
        <div class="st-f col"><span>표정 (고르면 1시간 유지${fCur !== 'auto' ? ' · ' + hm(Date.parse(cfg.mjFaceAt) + FACE_HOLD) + '까지' : ''})</span>${seg('face', MJ_FACES, fCur)}</div>
        <div class="st-f col"><span class="st-fh">하는 일 (여러 개)<button type="button" class="st-mini" data-aedit>목록 고치기</button></span><div class="st-chips st-achips">${actChips(actList(), 'data-act', a => card.acts.has(a))}</div>
          <p class="st-hint">${s.my.auto ? (calNow.length ? `캘린더에서 지금: ${esc(calNow.join(', '))} → 자동으로 골라 뒀어요` : '캘린더에 지금 진행 중인 일이 없어요') : '직접 고른 게 3시간 동안 먼저 보여요'} · ATracker Sleep은 숙면</p></div>
        <div class="st-f col"><span>타이머 (고른 일로 바로 시작)</span><div class="st-btns st-timer-btns">${cfg.session ? `<button class="st-btn ghost" type="button" data-tend>■ ${esc(cfg.session.name || cfg.session.act)} 끝내기</button>` : ''}<button class="st-btn ghost" type="button" data-tgo="solo">혼자 ▶</button><button class="st-btn ghost" type="button" data-tgo="with">같이 ▶</button></div></div>
        <label class="st-f col"${card.acts.has('etc.') ? '' : ' hidden'} id="stEtcBox"><span>etc. — 직접 쓰기 (시온이 읽고 알아서 판단해요)</span><textarea class="st-in" id="stEtc" rows="2" maxlength="200" placeholder="${esc(card.etcPrev || '예: 과제 마감이라 예민함')}"></textarea></label>
        <label class="st-f col"><span>메모</span><textarea class="st-in" id="stMemo" rows="2" maxlength="300" placeholder="${esc(card.memoPrev || '')}"></textarea></label>
        <div class="st-btns"><button class="st-btn ghost" type="button" data-save-me data-quiet>저장</button><button class="st-btn main" type="button" data-save-me>저장♡</button></div>`;
    } else {
      const sio = st.sion || {}, m = mood();
      el.innerHTML = head(short(n.si), sio.at ? hm(sio.at) + ' 기준' : 'AI가 정해요') + `
        <div class="st-f"><span>어디</span>${seg('si', [['home', AU() ? '같이' : '집'], ['out', '외출'], ['work', AU() ? '근무' : '출근']], s.si)}</div>
        <div class="st-now">${thinking ? '<p class="st-wait">시온이 생각 중이에요…</p>' : sio.act ? `<p class="st-act-now">${esc(sio.act)} <i class="st-mood m-${m}">${MOODS[m].ko}</i></p>${sio.line ? `<p class="st-line">“${esc(sio.line)}”</p>` : ''}` : '<p class="st-wait">아직 정해진 게 없어요. 아래 버튼으로 물어보세요.</p>'}</div>
        <label class="st-f col"><span>지시사항 (시온이 참고해요 · 비우면 알아서)</span><textarea class="st-in" id="stNote" rows="3" maxlength="300" placeholder="예: 오늘은 같이 요리하자고 해 줘 / 피곤해서 조용히 옆에 있고 싶어 해">${esc(card.note)}</textarea></label>
        <div class="st-btns"><button class="st-btn main" type="button" data-ask${thinking ? ' disabled' : ''}>${sio.act ? '다시 정하기' : '시온한테 물어보기'}</button></div>`;
    }
  }
  locBtn.addEventListener('click', () => openExtra('loc'));
  // 시온이랑 함께: 집이면 시온이 집에 있는지(보통 켜짐), 밖이면 같이 외출(cfg.mode 'together')
  const withOn = () => { const pl = placeOf(cfg.me || '집'); return pl === '집' ? (AU() ? cfg.si === 'home' : !cfg.si) && cfg.mode !== 'sleep' : cfg.mode === 'together'; };
  function toggleWith() {
    const pl = placeOf(cfg.me || '집'), on = withOn();
    if (pl === '집') setCfg(on ? { si: AU() ? undefined : 'out', mode: undefined } : { si: AU() ? 'home' : undefined, mode: undefined }, on ? 'Status: 시온 외출' : 'Status: 시온이랑 함께');
    else setCfg(on ? { mode: undefined } : { mode: 'together', si: undefined }, on ? 'Status: 함께 끝' : 'Status: 시온이랑 함께');
    apply();
  }
  $('#stPop').addEventListener('click', async e => {
    if (e.target.id === 'stPop' || e.target.closest('[data-x]')) return closeCard();
    if (!card) return;
    if (card.kind === 'sfix') {
      const S = Date.parse(card.s), E = Date.parse(card.e);
      if (!(E > S)) return;
      // ▶ 시작 줄도 같이 옮김 (대화에 보이는 시작 시각)
      const moveStart = (old, nu) => { if (old === nu) return; talkFix(st => { (st.talk || []).forEach(r => {
        if (r.sess === old) { r.sess = nu; r.at = nu; r.edited = new Date().toISOString(); }
        if (r.prevSess && r.prevSess.at === old) { r.prevSess = Object.assign({}, r.prevSess, { at: nu }); r.edited = new Date().toISOString(); } }); }, 'Status: 같이 하기 시작 시간 고침'); };
      if (e.target.closest('[data-sf-start]')) { const old = cfg.session.at, nu = new Date(S).toISOString(); setCfg({ session: Object.assign({}, cfg.session, { at: nu }) }, 'Status: 같이 하기 시작 시간 고침'); moveStart(old, nu); closeCard(); apply(); drawSess(); return; }
      if (e.target.closest('[data-sf-end]')) { if (S !== Date.parse(cfg.session.at)) { const old = cfg.session.at, nu = new Date(S).toISOString(); setCfg({ session: Object.assign({}, cfg.session, { at: nu }) }); moveStart(old, nu); } closeCard(); sessEnd(E); return; }
      if (e.target.closest('[data-sf-save]')) {
        const id = card.id, ms = E - S; closeCard();
        const er = (ai().talk || []).find(r => r.id === id), oldS = er && (er.start || (er.prevSess && er.prevSess.at)), nuS = new Date(S).toISOString();
        talkFix(st => { (st.talk || []).forEach(r => {
          if (oldS && oldS !== nuS && r.sess === oldS) { r.sess = nuS; r.at = nuS; r.edited = new Date().toISOString(); }   // ▶ 시작 줄도 같이
          if (r.id !== id) return;
          if (r.prevSess && oldS) r.prevSess = Object.assign({}, r.prevSess, { at: nuS });
          r.start = new Date(S).toISOString(); r.at = new Date(E).toISOString(); r.mins = Math.round(ms / 60000);
          r.text = r.act === '숙면' ? '■ ' + durTxt(ms) + ' 잠 · 일어남' : '■ ' + (r.name || r.act) + ' ' + durTxt(ms) + ' 끝';
          r.edited = new Date().toISOString(); }); }, 'Status: 같이 하기 시간 고침');
        return;
      }
      return;
    }
    if (card.kind === 'ai' && e.target.closest('[data-aisave]')) {
      const pd = card.pd; if (!pd || !P || !P.aiQuick) return;
      closeCard();
      P.aiQuick.save(pd).then(ok => say('', ok ? 'AI 설정을 저장했어요.' : 'AI 설정을 저장하지 못했어요.', -1), () => say('', 'AI 설정을 저장하지 못했어요.', -1));
      return;
    }
    if (card.kind === 'tset') {
      const d = card.draft; if (!d || card.busy) return;
      if (e.target.closest('[data-txlock]')) { P.xlock.open(document); return; }
      const b = e.target.closest('[data-tset]');
      if (b) { const k = b.dataset.tset; d.opt = Object.assign({}, d.opt, { [k]: b.dataset.v === 'true' ? true : b.dataset.v === 'false' ? false : b.dataset.v }); d.dirty = true; return drawExtra(); }
      // 예전 테마 그림 지우기 (저장 안 한 그림이면 그냥 빼기)
      const dropOld = () => { if (!d.theme) return; [].concat(Object.values(d.theme.bubbles || {}).map(x => x && x.path), Object.values(d.theme.img || {})).filter(Boolean).forEach(p => { if (typeof d.files[p] === 'string') delete d.files[p]; else d.files[p] = null; }); };
      if (e.target.closest('[data-dcauto]')) { const o2 = Object.assign({}, d.opt); if (o2.dayColor) delete o2.dayColor; else o2.dayColor = '#897164'; d.opt = o2; d.dirty = true; return drawExtra(); }
      const aa = e.target.closest('[data-acauto]'), ar = e.target.closest('[data-acreset]');
      if (aa || ar) {
        const [w, k] = (aa ? aa.dataset.acauto : ar.dataset.acreset + '.').split('.'), ac = Object.assign({}, d.opt.actColor || {});
        if (ar) delete ac[w];
        else { const c = Object.assign({ bg: ACT_DEF[w] }, ac[w] || {}); if (c[k]) delete c[k]; else c[k] = actColors({ actColor: { [w]: c } }, w)[k]; ac[w] = c; }
        d.opt = Object.assign({}, d.opt, { actColor: ac }); d.dirty = true; return drawExtra();
      }
      const ph = e.target.closest('[data-tphoto]');
      if (ph && ph.dataset.tphoto === 'del') { d.photo = null; d.photoUrl = ''; d.dirty = true; return drawExtra(); }
      if (ph) {
        pickFileIn('image/*', f => { d.photo = f; d.photoUrl = URL.createObjectURL(f); d.dirty = true; if (card && card.kind === 'tset') drawExtra(); });
        return;
      }
      if (e.target.closest('[data-tfont]')) {
        if (!P || !P.putFont || !P.ai.hasToken()) { say('', 'GitHub 토큰이 있어야 글꼴을 넣을 수 있어요.', -1); return; }
        pickFileIn('.ttf,.otf,.woff,.woff2,font/*', async f => {
          card.busy = true; drawExtra();
          try {
            const r = await P.putFont(f);
            const old = d.theme && d.theme.font && d.theme.font.path; if (old) { if (typeof d.files[old] === 'string') delete d.files[old]; else d.files[old] = null; }
            d.files[r.path] = r.sha; themeUrl[r.path] = r.local;
            d.theme = Object.assign({}, d.theme || {}, { font: { path: r.path, name: r.name } }); d.dirty = d.themeDirty = true;
          } catch (er) { console.error(er); card.err = '글꼴을 넣지 못했어요. ' + (er.message || er); }
          if (card && card.kind === 'tset') { card.busy = false; drawExtra(); }
        });
        return;
      }
      const tp = e.target.closest('[data-tpre]');   // 기본 테마: 고르면 '따로 넣기'로 그 테마를 넣은 것처럼
      if (tp) {
        if (!P || !P.talkTheme || !P.ai.hasToken()) { card.err = 'GitHub 토큰이 있어야 테마를 넣을 수 있어요.'; return drawExtra(); }
        card.busy = true; card.err = ''; drawExtra();
        try {
          const r = await P.talkTheme.preset(tp.dataset.tpre);
          Object.assign(themeUrl, r.local); dropOld(); Object.assign(d.files, r.files);
          d.theme = Object.assign({}, r.next, d.theme && d.theme.font ? { font: d.theme.font } : {}); d.dirty = d.themeDirty = true; d.opt = Object.assign({}, d.opt, { theme: 'own' });
        } catch (er) { console.error(er); card.err = '테마를 넣지 못했어요. ' + (er.message || er); }
        if (card && card.kind === 'tset') { card.busy = false; drawExtra(); }
        return;
      }
      const t = e.target.closest('[data-tth]');
      if (t && t.dataset.tth === 'reset') { dropOld(); d.theme = d.theme && d.theme.font ? { font: d.theme.font } : null; d.dirty = d.themeDirty = true; return drawExtra(); }
      if (t && t.dataset.tth === 'file') {
        if (!P || !P.talkTheme || !P.ai.hasToken()) { say('', 'GitHub 토큰이 있어야 테마를 넣을 수 있어요.', -1); return; }
        pickFileIn('', async f => {   // 종류 제한 없이 (아이폰은 .ktheme 를 못 고르게 막아서) — 테마 파일이 아니면 읽을 때 알려 줌
          card.busy = true; card.err = ''; drawExtra();
          try {
            const r = await P.talkTheme.build(f);
            Object.assign(themeUrl, r.local); dropOld(); Object.assign(d.files, r.files);
            d.theme = Object.assign({}, r.next, d.theme && d.theme.font ? { font: d.theme.font } : {}); d.dirty = d.themeDirty = true; d.opt = Object.assign({}, d.opt, { theme: 'own' });
          } catch (er) { console.error(er); card.err = '테마를 넣지 못했어요. ' + (er.message || er); }
          if (card && card.kind === 'tset') { card.busy = false; drawExtra(); }
        });
        return;
      }
      if (e.target.closest('[data-tsave]')) {
        if (!d.dirty) return;
        if (d.stk && P && P.stkSet) { P.stkSet(d.stk); d.stkDone = true; }   // 이모티콘 크기 (메시지와 같은 값)
        setCfg({ talk: Object.assign({}, d.opt) }, 'Status: 대화 채팅방 설정');
        if (d.themeDirty && P && P.talkTheme) {
          const th = d.theme, files = d.files;
          P.talkTheme.save(files, th, 'Status 대화 테마 ' + (th ? th.name || '' : '기본으로')).then(() => say('', '대화 테마를 저장했어요.', -1), er => say('', '테마를 저장하지 못했어요. ' + (er.message || er), -1));
          talkTheme = th;
        }
        if (d.photo !== undefined && P && P.sionProfile) { const f = d.photo; Promise.resolve(P.sionProfile.setPhoto(f)).then(() => { sionPicPath = P.sionProfile.get().photo; sionPic = f ? d.photoUrl : ''; if (openSheet === 'talk') drawTalk(); }); }
        closeCard(); talkLook(); if (openSheet === 'talk') drawTalk();
        return;
      }
      return;
    }
    if (card.kind === 'together') {
      const b = e.target.closest('[data-tact]');
      if (b) { card.act = b.dataset.tact; card.name = ($('#stTname') || {}).value || ''; return drawExtra(); }
      const tsb = e.target.closest('[data-tstart]');
      if (tsb) { const name = (($('#stTname') || {}).value || '').trim(), act = card.act || '공부', solo = tsb.dataset.tstart === 'solo'; closeCard(); if (cfg.session) sessEnd(); sessStart(act, name, solo); }   // 고른 일로 (닫기 전에 읽음) · 하던 타이머는 끝내고
      return;
    }
    if (card.kind === 'now') {
      if (e.target.closest('[data-full]')) { closeCard(); setClean(true, 'manual'); return; }
      const lb = e.target.closest('[data-light]');
      if (lb) { setLight({ off: lb.dataset.light === 'off' }); return drawExtra(); }
      const b = e.target.closest('[data-now]');
      if (b) { const v = b.dataset.now; if (v === 'auto') delete cfg.nowBg; else cfg.nowBg = v; apply(); return drawExtra(); }   // 미리보기만
      if (e.target.closest('[data-nowsave]')) { setCfg({ nowBg: cfg.nowBg, light: cfg.light }, 'Status: NOW 배경 · 방 불'); closeCard(true); }
      return;
    }
    if (card.kind === 'loc') {
      const b = e.target.closest('[data-loc]');
      if (b && b.getAttribute('aria-pressed') !== 'true') logTalk('place', '📍 ' + (b.dataset.loc === 'auto' ? '집' : b.dataset.loc), 'Status: 민정 위치');
      if (b) { const v = b.dataset.loc, home = v === 'auto' || v === '집'; setCfg(Object.assign(v === 'auto' ? { me: undefined, meAt: undefined } : { me: v, meAt: new Date().toISOString() }, home && cfg.mode === 'together' ? { mode: undefined } : {}), 'Status: 민정 ' + v); apply(); return drawExtra(); }
      if (e.target.closest('[data-with]')) { toggleWith(); return drawExtra(); }   // 대화엔 안 남김 (같이 하는 일 줄과 겹쳐서)
      // 목록 고치기는 초안에서 → '저장'을 눌러야 반영 (닫으면 그대로)
      if (e.target.closest('[data-pedit]')) { card.edit = true; card.pdraft = places().map(v => ({ o: v, v })); return drawExtra(); }
      if (e.target.closest('[data-pdefault]')) { card.pdraft = PLACES_DEF.map(v => ({ o: places().includes(v) ? v : null, v })); return drawExtra(); }
      const d = e.target.closest('[data-pdel]');
      if (d) { card.pdraft.splice(+d.dataset.pdel, 1); return drawExtra(); }
      if (e.target.closest('[data-padd]')) { const v = ($('#stPnew').value || '').trim(); if (v && !card.pdraft.some(x => x.v === v)) { card.pdraft.push({ o: null, v }); drawExtra(); } return; }
      if (e.target.closest('[data-pdone]')) {
        const vals = card.pdraft.map(x => x.v), ren = card.pdraft.find(x => x.o && x.o === cfg.me && x.v !== x.o);
        setCfg({ places: vals.join('|') === PLACES_DEF.join('|') ? undefined : vals }, 'Status: 위치 목록');
        if (ren) setCfg({ me: ren.v });
        else if (cfg.me && !vals.includes(placeOf(cfg.me))) setCfg({ me: undefined, meAt: undefined });
        card.edit = false; apply(); return drawExtra();
      }
      return;
    }
    if (card.kind === 'tedit') {
      if (e.target.closest('[data-tedit-save]')) {
        const t = ($('#stTedit').value || '').trim(), id = card.id; if (!t) return;
        closeCard();
        talkFix(st => { (st.talk || []).forEach(r => { if (r.id === id) { r.text = t; r.edited = new Date().toISOString(); } }); }, 'Status: 대화 고침');
      }
      return;
    }
    if (card.kind === 'line') {
      if (e.target.closest('[data-line-save]')) {
        const t = ($('#stLine').value || '').trim(); if (!t) return;
        if (P && P.editLine) P.editLine(card.id, t);
        sayLine = P && P.myLineObj ? P.myLineObj() : { id: card.id, text: t };
        closeCard(); say(names().mj, t, MJ, true);
        // 한 줄 바뀐 것도 대화 기록에 → 시온이 그걸 보고 대답
        tellSion('민정 한 줄', st => { st.talk = (st.talk || []).concat([{ id: 'l' + Date.now().toString(36), from: 'me', kind: 'line', text: t, at: new Date().toISOString() }]).slice(-3000); });
      }
      return;
    }
    if (card.kind === 'frame') {
      if (e.target.closest('[data-fpick]')) {
        const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
        inp.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
        document.body.appendChild(inp);   // 아이폰은 화면에 붙은 칸이어야 고른 사진이 들어옴
        inp.onchange = () => {
          const f = inp.files && inp.files[0]; inp.remove();
          if (!f || !card || card.kind !== 'frame') return;
          card.fdraft = { file: f, url: URL.createObjectURL(f) }; card.err = ''; drawExtra();   // 미리보기만 → 저장
        };
        inp.click();
      }
      if (e.target.closest('[data-fdel]')) { card.fdraft = null; card.err = ''; return drawExtra(); }
      if (e.target.closest('[data-fsave]')) {
        const dr = card.fdraft; if (dr === undefined || !P || !P.setFrame) return;
        const room = frameRoom(), i = card.i;
        card.busy = true; card.err = ''; drawExtra();
        let path = null, err = '';
        try { path = await P.setFrame(room, i, dr ? dr.file : null); if (dr && !path) err = 'GitHub 토큰이 있어야 사진을 저장할 수 있어요.'; } catch (er) { console.error(er); err = '사진을 저장하지 못했어요. ' + (er && er.message || ''); }
        if (!err) setFrameLocal(room, i, path);
        applyFrames(true);
        if (err) { if (card) { card.busy = false; card.err = err; drawExtra(); } } else closeCard();
      }
      return;
    }
    if (card.who === MJ) {
      // 목록 고치기는 초안에서 → '저장'을 눌러야 반영 (닫으면 그대로)
      const cur = () => actList().filter(a => a !== 'etc.');
      if (e.target.closest('[data-aedit]')) { card.aedit = true; card.adraft = cur().map(v => ({ o: v, v })); return drawCard(); }
      if (e.target.closest('[data-adefault]')) { card.adraft = ACTS_DEF.map(v => ({ o: cur().includes(v) ? v : null, v })); return drawCard(); }
      const ad = e.target.closest('[data-adel]');
      if (ad) { card.adraft.splice(+ad.dataset.adel, 1); return drawCard(); }
      if (e.target.closest('[data-aadd]')) { const v = ($('#stAnew').value || '').trim(); if (v && v !== 'etc.' && !card.adraft.some(x => x.v === v)) { card.adraft.push({ o: null, v }); drawCard(); } return; }
      if (e.target.closest('[data-adone]')) {
        const vals = card.adraft.map(x => x.v), was = new Set(card.acts);
        card.acts = new Set([...was].filter(a => a === 'etc.'));
        card.adraft.forEach(x => { if (x.o && was.has(x.o)) card.acts.add(x.v); });   // 이름 바꾼 건 고른 채로
        setCfg({ acts: vals.join('|') === ACTS_DEF.join('|') ? undefined : vals, actsV: 3 }, 'Status: 하는 일 목록');
        card.aedit = false; return drawCard();
      }
    }
    if (card.who === MJ && e.target.closest('[data-tend]')) { closeCard(); return sessEnd(); }
    const tgo = card.who === MJ && e.target.closest('[data-tgo]');
    if (tgo) {   // 한 번 누르면 바로 타이머 (하는 일 줄은 시작 줄 하나만)
      const acts = [...card.acts], memo = (($('#stMemo') || {}).value || '').trim(), etc = acts.includes('etc.') ? (($('#stEtc') || {}).value || '').trim() : '';
      const act = (card.lastAct && acts.includes(card.lastAct) && card.lastAct !== 'etc.' ? card.lastAct : acts.find(a => a !== 'etc.')) || etc;
      if (!act) { stConfirm('무슨 일인지 먼저 골라 주세요.'); return; }
      closeCard(); if (cfg.session) sessEnd(); return sessStart(act, memo, tgo.dataset.tgo === 'solo');
    }
    const tb = e.target.closest('[data-tab]');
    if (tb) { card.tab = tb.dataset.tab; return drawCard(); }
    const rb = e.target.closest('[data-react]');
    if (rb) { const who = card.who; closeCard(); react(who, rb.dataset.react); return; }
    const a = e.target.closest('[data-act]');
    if (a) {
      const v = a.dataset.act;
      if (card.acts.has(v)) card.acts.delete(v); else { card.acts.add(v); card.lastAct = v; }
      a.setAttribute('aria-pressed', String(card.acts.has(v)));
      const box = $('#stEtcBox'); if (box) { box.hidden = !card.acts.has('etc.'); if (!box.hidden && v === 'etc.') $('#stEtc').focus(); }
      return;
    }
    const sb = e.target.closest('.st-seg button');
    if (sb) {
      const k = sb.closest('[data-k]').dataset.k, v = sb.dataset.v;
      if (k === 'me') setCfg(v === 'auto' ? { me: undefined, meAt: undefined } : { me: v, meAt: new Date().toISOString() }, 'Status: 민정 ' + sb.textContent);
      if (k === 'si') setCfg({ si: v === 'out' || v === 'work' ? v : AU() ? 'home' : undefined }, 'Status: 시온 ' + sb.textContent);
      if (k === 'face') setCfg(v === 'auto' ? { mjFace: undefined, mjFaceAt: undefined } : { mjFace: v, mjFaceAt: new Date().toISOString() }, 'Status: 민정 표정 ' + sb.textContent);
      apply(); drawCard();
      return;
    }
    const sm = e.target.closest('[data-save-me]');
    if (sm) {
      const acts = [...card.acts], etc = acts.includes('etc.') ? (($('#stEtc').value || '').trim() || card.etcPrev || '') : '', memo = (($('#stMemo') || {}).value || '').trim();
      closeCard();   // 타이머는 위 '혼자 ▶ · 같이 ▶' 로 (저장은 하는 일 기록만, 하던 타이머는 그대로)
      if (!P || !P.ai) return;
      const was = ((ai().me || {}).acts || []).filter(a => a !== 'etc.'), prev = snapMe();
      const me = Object.assign({ acts, etc, at: new Date().toISOString() }, memo ? { memo } : {}), rid = 'a' + Date.now().toString(36);
      me.row = rid;
      P.ai.local(st => { st.me = me; });
      apply();
      const now = acts.filter(a => a !== 'etc.'), done = was.filter(a => !now.includes(a));
      const what = (memo || doingTxt(now, etc) || '쉬는 중') + (done.length ? ` (${done.join(' · ')} 끝)` : '');
      const row = st => { st.me = me; st.talk = (st.talk || []).concat([withPrev({ id: rid, from: 'me', kind: 'act', text: what, at: new Date().toISOString() }, prev)]).slice(-3000); };
      // '저장': 시온한테 안 알림 (대화 기록엔 남김) · '저장♡': 시온한테 알림
      if (sm.hasAttribute('data-quiet')) { if (P.ai.hasToken()) P.ai.write('Status: 민정 하는 일', row).catch(er => console.warn(er)); else P.ai.local(row); if (openSheet === 'talk') drawTalk(true); return; }
      tellSion('민정 하는 일', row);
      return;
    }
    if (e.target.closest('[data-ask]')) {
      const note = ($('#stNote').value || '').trim();
      closeCard();
      if (P && P.ai) P.ai.local(st => { if (note) st.sion_note = note; else delete st.sion_note; });
      askSion('시온 지시사항');
    }
  });
  // 행동 줄 색 고르기: 움직이는 동안은 미리보기만, 다 고르면 초안에 넣고 다시 그림 (자동 칸은 손대면 수동으로)
  const acSet = (t, redraw) => {
    if (card && card.kind === 'tset' && card.draft && t.dataset.dc != null) {   // 날짜 글자색: 다시 그리지 않고 미리보기만
      const d = card.draft; d.opt = Object.assign({}, d.opt, { dayColor: t.value }); d.dirty = true;
      const c0 = $('#stCard'), pv = c0.querySelector('.st-tprev'); if (pv) lookOn(pv, d.opt, effTheme(d.opt, d.theme));
      const b = c0.querySelector('[data-dcauto]'); if (b) b.setAttribute('aria-pressed', 'false');
      const sv = c0.querySelector('[data-tsave]'); if (sv) sv.disabled = false;
      return true;
    }
    if (!card || card.kind !== 'tset' || !card.draft || !t.dataset.ac) return false;
    const d = card.draft, [w, k] = t.dataset.ac.split('.'), ac = Object.assign({}, d.opt.actColor || {});
    ac[w] = Object.assign({ bg: ACT_DEF[w] }, ac[w] || {}, { [k]: t.value });
    d.opt = Object.assign({}, d.opt, { actColor: ac }); d.dirty = true;
    // 다시 그리지 않음 (다시 그리면 폰의 색 고르기 창이 닫혀 버림) → 미리보기 · 자동 칸 · 저장 버튼만 그 자리에서 바꿈
    const card0 = $('#stCard'), pv = card0.querySelector('.st-tprev'); if (pv) lookOn(pv, d.opt, effTheme(d.opt, d.theme));
    const c = actColors(d.opt, w);
    if (c) ['bd', 'fg'].forEach(x => {
      const inp = card0.querySelector(`[data-ac="${w}.${x}"]`), btn = card0.querySelector(`[data-acauto="${w}.${x}"]`), auto = c[x + 'Auto'];
      if (inp && inp !== t) inp.value = c[x];
      if (btn) btn.setAttribute('aria-pressed', String(auto));
    });
    const sv = card0.querySelector('[data-tsave]'); if (sv) sv.disabled = false;
    return true;
  };
  $('#stPop').addEventListener('input', e => {
    if (card && card.kind === 'sfix' && (e.target.id === 'sfS' || e.target.id === 'sfE')) {   // 시간 고치기: 바뀐 길이만 그 자리에서
      if (e.target.id === 'sfS') card.s = e.target.value; else card.e = e.target.value;
      const ms = Date.parse(card.e) - Date.parse(card.s) - (card.live && cfg.session ? (cfg.session.pausedMs || 0) : 0), d = $('#sfD');
      if (d) d.textContent = ms > 0 ? '= ' + durTxt(ms) : '끝이 시작보다 늦어야 해요';
      return;
    }
    acSet(e.target, false); });
  $('#stPop').addEventListener('change', e => {
    if (acSet(e.target, true)) return;
    if (card && card.kind === 'ai' && e.target.matches('[data-qai], [data-qm]') && P && P.aiQuick) {   // 고르면 초안에만 → 저장
      const t = e.target, v = t.dataset.qm != null ? P.aiQuick.pick(t) : t.value;
      if (t.dataset.qm != null && !v) return;
      card.pd = Object.assign(card.pd || {}, { [(t.dataset.qm != null ? '#' + t.dataset.qm : '%' + t.dataset.qai)]: v });
      drawExtra(); return;
    }
    if (card && card.who === MJ && card.aedit && e.target.dataset.ai != null) {
      const list = card.adraft, i = +e.target.dataset.ai, v = e.target.value.trim(), old = list[i].v;
      if (!v || v === 'etc.' || old === '숙면' || v === '숙면' || list.some((x, k) => k !== i && x.v === v)) { e.target.value = old; return; }
      list[i].v = v;
      return;
    }
    if (!card || card.kind !== 'loc' || !card.pdraft || e.target.dataset.pi == null) return;
    const list = card.pdraft, i = +e.target.dataset.pi, v = e.target.value.trim(), old = list[i].v;
    if (!v || old === '집' || v === '집' || list.some((x, k) => k !== i && x.v === v)) { e.target.value = old; return; }
    list[i].v = v;
  });
  // 목록 순서 바꾸기: ⋮⋮ 를 꾹(0.25초) 눌러서 위아래로 끌기 → 초안 순서만 바뀜 ('저장'을 눌러야 반영)
  let drag = null;
  const pop = $('#stPop');
  pop.addEventListener('pointerdown', e => {
    const g = e.target.closest('[data-grip]'); if (!g || !card) return;
    e.preventDefault();
    const row = g.closest('.st-prow'), box = row.parentElement, rows = [...box.children];
    drag = { row, box, rows, from: rows.indexOf(row), to: rows.indexOf(row), y0: e.clientY, on: false };
    drag.t = setTimeout(() => { if (!drag) return; drag.on = true; row.classList.add('drag'); if (navigator.vibrate) try { navigator.vibrate(10); } catch (er) {} }, 250);
    try { g.setPointerCapture(e.pointerId); } catch (er) {}
  });
  pop.addEventListener('pointermove', e => {
    if (!drag) return;
    if (!drag.on) { if (Math.abs(e.clientY - drag.y0) > 8) { clearTimeout(drag.t); drag = null; } return; }
    e.preventDefault();
    const dy = e.clientY - drag.y0, h = drag.row.offsetHeight + 5, n = drag.rows.length;
    drag.to = Math.max(0, Math.min(n - 1, drag.from + Math.round(dy / h)));
    drag.row.style.transform = `translateY(${dy}px)`;
    drag.rows.forEach((r, k) => {
      if (r === drag.row) return;
      const sh = drag.from < drag.to && k > drag.from && k <= drag.to ? -h : drag.from > drag.to && k < drag.from && k >= drag.to ? h : 0;
      r.style.transform = sh ? `translateY(${sh}px)` : '';
    });
  });
  const dragEnd = () => {
    if (!drag) return;
    const d = drag; drag = null; clearTimeout(d.t);
    d.rows.forEach(r => { r.style.transform = ''; r.classList.remove('drag'); });
    if (!d.on || d.to === d.from || !card) return;
    const list = d.box.dataset.list === 'a' ? card.adraft : card.pdraft; if (!list) return;
    list.splice(d.to, 0, list.splice(d.from, 1)[0]);
    if (d.box.dataset.list === 'a') drawCard(); else drawExtra();
  };
  pop.addEventListener('pointerup', dragEnd);
  pop.addEventListener('pointercancel', dragEnd);
  $('#stPop').addEventListener('input', e => { if (!card) return; if (e.target.id === 'stEtc') card.etc = e.target.value; if (e.target.id === 'stMemo') card.memo = e.target.value; if (e.target.id === 'stNote') card.note = e.target.value; });

  /* ---------------- 꾸민 모습 저장 (bg·누가 보일지·잠깐 바뀐 눈은 빼고) ---------------- */
  const SKIP = new Set(['bg', 'duo', 'slot', 'who', 'reclen']);
  // 꾸미기에서 바꾼 건 '저장'을 눌러야 김민정 기록에 저장 (안 누르고 닫으면 되돌림)
  let savedLook = null, dirty = false;
  const lookOf = () => {
    const c = JSON.parse(JSON.stringify(H.CS)), g = {};
    [SI, MJ].forEach(i => { if (c[i] && base[i]) FK.forEach(k => { if (base[i][k] != null) c[i][k] = base[i][k]; }); });
    Object.keys(H.GS).forEach(k => { if (!SKIP.has(k)) g[k] = H.GS[k]; });
    return { g, c };
  };
  window.HOME_PERSIST = look => {
    if (!dressing) return;
    [SI, MJ].forEach(i => { if (look.c[i]) base[i] = pickF(look.c[i]); });
    dirty = true; drawDressBar();
  };
  function drawDressBar() {
    const b = SHEETS.dress && SHEETS.dress.querySelector('.st-dress-bar'); if (!b) return;
    b.querySelector('.st-dirty').textContent = dirty ? '저장 안 한 게 있어요' : '';
    b.querySelectorAll('button').forEach(x => { x.disabled = !dirty; });
  }
  // 캐릭터 크기 (둘이 같이, PC·모바일 따로): settings.status.size = { pc, mo } (%), 꾸미기에서 '저장'해야 저장
  const SIZE_DEF = { pc: 86, mo: 100 };
  const dev = () => innerWidth >= 760 ? 'pc' : 'mo';
  let sizeDraft = null;
  const sizeOf = k => { const v = (sizeDraft || cfg.size || {})[k]; return v >= 50 && v <= 150 ? v : SIZE_DEF[k]; };
  window.HOME_ZOOM = () => 100 / sizeOf(dev());
  function reCam() { if (H && H.placeCamera) H.placeCamera(); }
  function drawSize() {
    const b = SHEETS.dress && SHEETS.dress.querySelector('.st-size'); if (!b) return;
    const k = dev(), v = sizeOf(k);
    b.querySelector('span').textContent = '크기 · ' + (k === 'pc' ? 'PC' : '모바일');
    b.querySelector('input').value = v; b.querySelector('b').textContent = v + '%';
  }
  function saveLook() {
    if (!H) return;
    if (sizeDraft) { setCfg({ size: sizeDraft }, 'Status: 캐릭터 크기'); sizeDraft = null; }
    const lk = lookOf();
    if (P && P.look) P.look(lk);
    savedLook = JSON.parse(JSON.stringify(lk)); dirty = false; drawDressBar();
    say('', '꾸민 모습을 저장했어요.', -1);
  }
  function revertLook(quiet) {
    if (!H || !dirty || !savedLook) return;
    H.reset(savedLook);
    if (sizeDraft) { sizeDraft = null; reCam(); drawSize(); }
    [SI, MJ].forEach(i => { if (savedLook.c[i]) base[i] = pickF(savedLook.c[i]); });
    dirty = false; drawDressBar();
    if (!quiet) say('', '저장 안 해서 원래 모습으로 되돌렸어요.', -1);
  }
  const slotTint = () => { if (H) document.body.classList.toggle('slot-si', H.GS.slot === String(SI)); };
  const sseg = $('#slotSeg'); if (sseg) sseg.addEventListener('click', () => setTimeout(slotTint, 0));

  /* ---------------- 올라오는 창 (상황 · 놀이 · 꾸미기) ---------------- */
  const SHEETS = { sit: $('#hmSit'), play: $('.controls'), dress: $('.menu'), talk: $('#hmTalk') };
  let openSheet = null;
  function header(el, title) {
    const h = document.createElement('div');
    h.className = 'hm-sheet-h';
    h.innerHTML = `<b>${title}</b><span class="hm-sp"></span><button class="hm-x" type="button" aria-label="닫기">${X_ICON}</button>`;
    h.querySelector('.hm-x').addEventListener('click', () => closeSheets());
    el.prepend(h);
  }
  if (SHEETS.play) {
    header(SHEETS.play, '놀이');
    const box = document.createElement('section');
    box.className = 'st-inter';
    SHEETS.play.querySelector('.hm-sheet-h').after(box);
    // 고르면 초안(playDraft)에만 → '저장'을 눌러야 반영 (닫으면 그대로)
    const cur = k => playDraft && k in playDraft ? playDraft[k] : cfg[k];
    const draw = () => {
      const [a, b] = playDraft && playDraft.reactGap ? playDraft.reactGap : gapOf(), on = cur('autoReact') !== false;
      const c = { reactFirst: cur('reactFirst'), reactChain: cur('reactChain'), reactTag: cur('reactTag') };
      box.innerHTML = `<p class="hm-h">상호작용</p>
        <div class="hm-row"><span>자동</span><div>${chips('autoReact', [['on', '켜기'], ['off', '끄기']], on ? 'on' : 'off')}</div></div>
        <div class="hm-row"><span>먼저</span><div>${chips('reactFirst', [['rand', '랜덤'], ['si', '시온'], ['mj', '민정']], c.reactFirst || 'rand')}</div></div>
        <div class="hm-row"><span>받아치기</span><div>${chips('reactChain', [['on', '세 번 (시온→민정→시온)'], ['off', '두 번']], c.reactChain === false ? 'off' : 'on')}</div></div>
        <div class="hm-row"><span>태그</span><div>${chips('reactTag', [['off', '숨기기'], ['on', '보이기']], c.reactTag ? 'on' : 'off')}</div></div>
        <div class="hm-row"><span>간격</span><div class="st-gap"><input type="number" inputmode="numeric" min="10" max="600" step="5" data-gap="0" value="${a}"><i>~</i><input type="number" inputmode="numeric" min="10" max="600" step="5" data-gap="1" value="${b}"><i>초</i></div></div>
        <div class="hm-row"><span></span><div><button type="button" class="st-btn main st-try" data-try>지금 해 보기</button></div></div>
        ${playDraft ? `<div class="st-btns"><button type="button" class="st-btn ghost" data-pcancel>취소</button><button type="button" class="st-btn main" data-psave>저장</button></div>` : ''}`;
    };
    drawPlay = draw;
    draw();
    box.addEventListener('click', e => {
      if (e.target.closest('[data-pcancel]')) { playDraft = null; return draw(); }
      if (e.target.closest('[data-psave]')) { if (playDraft) { setCfg(playDraft, 'Status: 상호작용 설정'); playDraft = null; idleLoop(); } return draw(); }
      if (e.target.closest('[data-try]')) { const keep = cfg.autoReact; cfg.autoReact = true; const o = openSheet; openSheet = null; idleLoop(); openSheet = o; cfg.autoReact = keep; return; }
      const c = e.target.closest('.hm-chips button'); if (!c) return;
      const k = c.closest('[data-k]').dataset.k, v = c.dataset.v;
      playDraft = playDraft || {};
      if (k === 'autoReact') playDraft.autoReact = v === 'off' ? false : undefined;
      if (k === 'reactFirst') playDraft.reactFirst = v === 'rand' ? undefined : v;
      if (k === 'reactChain') playDraft.reactChain = v === 'off' ? false : undefined;
      if (k === 'reactTag') playDraft.reactTag = v === 'on' ? true : undefined;
      draw();
    });
    box.addEventListener('change', e => {
      if (!e.target.dataset.gap) return;
      const g = (playDraft && playDraft.reactGap ? playDraft.reactGap : gapOf()).slice(), i = +e.target.dataset.gap; let v = Math.round(+e.target.value);
      if (!(v >= 10)) v = GAP_DEF[i]; v = Math.min(600, v); g[i] = v;
      if (g[0] > g[1]) { if (i === 0) g[1] = g[0]; else g[0] = g[1]; }
      playDraft = Object.assign(playDraft || {}, { reactGap: g[0] === GAP_DEF[0] && g[1] === GAP_DEF[1] ? undefined : g });
      draw();
    });
  }
  if (SHEETS.dress) {
    header(SHEETS.dress, '꾸미기');
    const bar = document.createElement('div');
    bar.className = 'st-dress-bar';
    bar.innerHTML = '<span class="st-dirty"></span><button type="button" class="st-btn ghost" data-revert>되돌리기</button><button type="button" class="st-btn main" data-savelook>저장</button>';
    SHEETS.dress.querySelector('.hm-sheet-h').after(bar);
    const sz = document.createElement('label');
    sz.className = 'st-size';
    sz.innerHTML = '<span></span><input type="range" min="60" max="130" step="2"><b></b>';
    bar.after(sz);
    sz.querySelector('input').addEventListener('input', e => {
      sizeDraft = Object.assign({ pc: sizeOf('pc'), mo: sizeOf('mo') }, { [dev()]: +e.target.value });
      reCam(); drawSize(); dirty = true; drawDressBar();
    });
    bar.addEventListener('click', e => { if (e.target.closest('[data-savelook]')) saveLook(); if (e.target.closest('[data-revert]')) revertLook(true); });
  }
  function showSheet(id) {
    if (openSheet === id) { closeSheets(); return; }
    closeSheets(true);
    openSheet = id;
    if (id === 'talk') drawTalk(true);
    if (id === 'sit') { staging = true; sitDirty = false; sitSnap = JSON.parse(JSON.stringify(cfg)); drawSit(); }
    if (id === 'dress') drawSize();
    if (id === 'dress' && H) { [SI, MJ].forEach(i => { if (base[i] && H.face) H.face(i, base[i]); }); savedLook = lookOf(); dirty = false; drawDressBar(); dressing = true; H.presence(true, true); slotTint(); }
    SHEETS[id].classList.add('open');
    document.body.classList.add('sheet-open');
    document.querySelectorAll('.hm-side button').forEach(b => b.classList.toggle('on', b.dataset.open === id));
    placeDialog();
  }
  function closeSheets(quiet) {
    document.body.classList.remove('talk-full');
    if (playDraft) { playDraft = null; if (drawPlay) drawPlay(); }
    Object.values(SHEETS).forEach(el => el && el.classList.remove('open'));
    document.body.classList.remove('sheet-open');
    document.querySelectorAll('.hm-side button').forEach(b => b.classList.remove('on'));
    const wasDress = openSheet === 'dress';
    if (wasDress) revertLook();
    if (openSheet === 'sit') { const d = sitDirty; sitRevert(); staging = false; if (d) say('', '저장 안 해서 상황을 되돌렸어요.', -1); }
    openSheet = null;
    if (wasDress) { dressing = false; if (!quiet) apply(); else if (H) { const s = situation(); H.presence(s.showSi, s.showMj); applyFaces(); } }
    setTimeout(placeDialog, 30);
  }
  const menuList = $('#hmMenuList'), menuBtn = $('#hmMenuBtn');
  const setMenu = open => { menuList.hidden = !open; menuBtn.setAttribute('aria-expanded', String(open)); menuBtn.classList.toggle('on', open); menuList.parentElement.classList.toggle('open', open); };
  menuBtn.addEventListener('click', () => setMenu(menuList.hidden));
  menuList.addEventListener('click', e => { const b = e.target.closest('[data-open]'); if (!b) return; if (b.dataset.open === 'together') { setMenu(false); return openExtra('together', { act: (cfg.session || {}).act || '공부', name: '' }); }
    if (b.dataset.open === 'talk' && P && P.goTalk) { setMenu(false); return P.goTalk(); }   // 대화는 따로 (대화 화면으로)
    if (SHEETS[b.dataset.open]) { setMenu(false); showSheet(b.dataset.open); } });

  /* ---------------- 대화 창: 같이 있을 때 옆에서 직접 하는 말 (letters.json status.talk) ---------------- */
  // 메시지(문자)와는 따로 — 시온 AI는 둘 다 같은 기억으로 봄. 같이 있을 때 점심·저녁·밤·새벽 선톡도 여기로 와요.
  let talkDraft = '';
  let talkSel = null;   // 여러 개 골라서 지우기: 고른 대화 id (null = 안 고르는 중)
  // 대화에서 뜨는 메뉴(⋮ · 두 번 누르기)도 대화창 글꼴·크기로
  function talkPickFont(box) {
    if (!box || !SHEETS.talk) return;
    const ta = SHEETS.talk.querySelector('textarea') || SHEETS.talk;
    box.style.fontFamily = getComputedStyle(ta).fontFamily; box.classList.add('st-talk-pick');
  }
  // 대화 전체화면 (메시지 창처럼 화면 가득) · 이 기기에서 기억

  let talkQ = null, talkFav = false, talkShow = 80;   // 검색어 (null = 검색 안 함) · 하트 모아 보기 · 화면에 그리는 최근 줄 수 (위 '이전 대화 보기'로 늘림)
  let talkWho = null, talkArrive = false, talkChip = false;   // 찾기 물방울 (fav · si · me) — find-fx.js
  // 공감(반응) 이모티콘: 메시지와 같은 목록 · 민정 = fav(❤️) 또는 rm · 시온 = rs (시온 AI가 가끔 민정 말에)
  const REACTS = ['❤️', '👍', '😆', '😮', '😢', '🥺'];
  // 이모티콘은 어느 기기에서든 아이폰(애플) 그림으로 · 못 불러오면 그 기기 글자 이모티콘
  const EMO_CDN = 'https://cdn.jsdelivr.net/npm/emoji-datasource-apple@15.1.2/img/apple/64/';
  const emoCode = (e, fe) => [...e].map(c => c.codePointAt(0).toString(16)).filter(h => fe || h !== 'fe0f').join('-');
  const emoImg = e => `<img class="emo" src="${EMO_CDN + emoCode(e, true)}.png" data-n="${EMO_CDN + emoCode(e, false)}.png" alt="${esc(e)}" draggable="false" onerror="var n=this.dataset.n;if(n&&n!==this.src){this.dataset.n='';this.src=n}else this.replaceWith(this.alt)">`;
  // 내 폰 이모티콘(키보드)으로 고른 것: 첫 글자 하나 (가족·피부색 같은 합친 이모티콘도 한 글자로)
  const firstEmo = t => { t = String(t || '').trim(); if (!t) return ''; try { return [...new Intl.Segmenter('ko', { granularity: 'grapheme' }).segment(t)][0].segment; } catch (er) { return [...t][0]; } };
  const myReact = r => (r && (r.rm || (r.fav ? '❤️' : ''))) || '';
  function reactPill(r, sname) {
    const m = myReact(r), s2 = r.rs || '';
    if (!m && !s2) return '';
    const who = [m && '나 ' + m, s2 && sname + ' ' + s2].filter(Boolean).join(' · ');
    const list = [...new Set([s2, m].filter(Boolean))];   // 카톡처럼: 말풍선 밑 회색 알약 [이모티콘 숫자]
    return `<i class="st-re" title="${esc(who)}" aria-label="${esc(who)}">${list.map(emoImg).join('')}<small>${(m ? 1 : 0) + (s2 ? 1 : 0)}</small></i>`;
  }
  // 채팅방 설정 (Status 설정 cfg.talk): 글꼴 · 글씨 크기 · 프사 · 행동 줄 보이기
  const TALK_DEF = { font: 'pretendard', size: 'm', pic: true, name: true, act: true, actStyle: 'pill' };
  const talkOpt = () => Object.assign({}, TALK_DEF, cfg.talk || {});
  function lookOn(el, o, th) {
    const mine = o.font === 'mine' && th && th.font && th.font.path;
    ['pretendard', 'galmuri', 'system'].forEach(f => el.classList.toggle('tf-' + f, o.font === f));
    el.classList.toggle('tf-mine', !!mine);
    ['s', 'm', 'l'].forEach(z => el.classList.toggle('tz-' + z, o.size === z));
    el.classList.toggle('show-pic', !!o.pic); el.classList.toggle('show-name', !!o.name); el.classList.toggle('no-act', !o.act); el.classList.toggle('act-text', o.actStyle === 'text');
    if (mine) fontOn(th.font.path);
    if (TALK_ONLY && el === SHEETS.talk)   // 대화 화면 전체(메뉴 · 설정 · 팝업)도 채팅방 글꼴 하나로 (chat-ui.css)
      document.documentElement.style.setProperty('--chat-font', mine ? "'STMine', 'Pretendard Variable', Pretendard, sans-serif"
        : ({ galmuri: "'Galmuri11', sans-serif", system: "-apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', system-ui, sans-serif" })[o.font] || "'Pretendard Variable', Pretendard, -apple-system, sans-serif");
    el.classList.toggle('day-c', !!o.dayColor); if (o.dayColor) el.style.setProperty('--day-fg', o.dayColor);   // 날짜 글자색 (직접 고른 것)
    ['si', 'mj'].forEach(w => { const c = actColors(o, w); el.classList.toggle('act-' + w, !!c);
      if (c) { el.style.setProperty('--act-' + w + '-bg', c.bg); el.style.setProperty('--act-' + w + '-bd', c.bd); el.style.setProperty('--act-' + w + '-fg', c.fg); } });
    themeOn(el, th);
  }
  // 내 글꼴: 저장소 글꼴 파일 → @font-face 'STMine' (경로가 바뀔 때만)
  let fontPath = '';
  function fontOn(p) {
    if (fontPath === p) return;
    const put = u => { fontPath = p; let el = document.getElementById('st-mine-font'); if (!el) { el = document.createElement('style'); el.id = 'st-mine-font'; document.head.appendChild(el); } el.textContent = `@font-face { font-family: 'STMine'; src: url("${u}"); font-display: swap; }`; };
    if (themeUrl[p]) put(themeUrl[p]); else if (P && P.talkTheme) P.talkTheme.open(p).then(u => { themeUrl[p] = u; put(u); });
  }
  // 시온 프사 (메시지·전화와 같은 사진) · 저장 전 미리보기는 card.draft.photoUrl
  let sionPic = '', sionPicPath = '';
  function avatarHtml(over) {
    const pf = P && P.sionProfile ? P.sionProfile.get() : { photo: '', emoji: '🐱' };
    if (pf.photo !== sionPicPath && over === undefined) {   // 사진이 바뀌었으면 (다른 데서 바꿔도) 다시 불러옴
      sionPicPath = pf.photo; sionPic = '';
      if (pf.photo && P) P.sionProfile.open(pf.photo).then(x => { if (sionPicPath === pf.photo) { sionPic = x; if (openSheet === 'talk') drawTalk(); } });
    }
    const u = over !== undefined ? over : sionPic;
    return u ? `<img src="${esc(u)}" alt="" onerror="this.replaceWith(Object.assign(document.createElement('i'),{textContent:${esc(JSON.stringify(pf.emoji || '🐱'))}}))">` : `<i>${esc(pf.emoji)}</i>`;   // 못 불러오면 ? 대신 이모티콘
  }
  // 테마: msg = 메시지와 같게 · mint = 민트초코(기본 그림) · own = 따로 넣은 테마 (안 골랐으면: 따로 넣은 게 있으면 그것, 없으면 메시지와 같게)
  const themeMode = (o, own) => o.theme || (own && own.bubbles ? 'own' : 'msg');
  function effTheme(o, own) {
    const m = themeMode(o, own);
    if (m === 'mint') return own && own.font ? { font: own.font } : null;
    if (m === 'own') return own;
    const t = P && P.msgTheme ? P.msgTheme() : null;
    return t ? Object.assign(t, own && own.font ? { font: own.font } : {}) : (own && own.font ? { font: own.font } : null);
  }
  let themeKnown = false;   // theme.json 을 한 번 받았나 (저장해 둔 것도 없으면 그 전까지는 가려 둠)
  function talkLook() {
    if (!SHEETS.talk) return;
    const o = talkOpt();
    lookOn(SHEETS.talk, o, effTheme(o, talkTheme));
    if (!themeKnown && !talkTheme && P && P.talkTheme && (!o.theme || o.theme === 'own')) { SHEETS.talk.classList.add('th-wait'); setTimeout(() => SHEETS.talk.classList.remove('th-wait'), 4000); }
  }
  // 행동 줄 색: 안쪽만 고르면 테두리·글자는 알아서 (따로 고르면 그 색)
  const ACT_DEF = { si: '#e7fbf2', mj: '#fdeef2' };
  const hex2hsl = h => { const n = parseInt(h.slice(1), 16), r = (n >> 16) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
    let hh = 0, ss = 0; if (mx !== mn) { const d = mx - mn; ss = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); hh = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; hh *= 60; } return [hh, ss * 100, l * 100]; };
  const hsl2hex = (h, s, l) => { s /= 100; l /= 100; const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))); return '#' + [f(0), f(8), f(4)].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join(''); };
  function actAuto(bg) {
    const [h, s0, l] = hex2hsl(bg), s = Math.max(s0, 18), dark = l < 50;
    return { bd: hsl2hex(h, Math.min(100, s + 10), dark ? Math.min(90, l + 28) : Math.max(18, l - 32)), fg: hsl2hex(h, Math.min(100, s + 5), dark ? 94 : Math.max(12, l - 58)) };
  }
  function actColors(o, who) {
    const c = (o.actColor || {})[who]; if (!c || !c.bg) return null;
    const a = actAuto(c.bg); return { bg: c.bg, bd: c.bd || a.bd, fg: c.fg || a.fg, bdAuto: !c.bd, fgAuto: !c.fg };
  }
  // 대화창 테마 (카톡 테마 파일): 말풍선 그림·배경·글자색을 CSS 변수로 (없으면 기본 민트초코)
  let talkTheme = (() => { try { const t = P && P.talkTheme && P.talkTheme.cached && P.talkTheme.cached(); return t && (t.bubbles || t.font) ? t : null; } catch (e) { return null; } })();   // 저장해 둔 것 먼저 (민트초코가 비쳤다 바뀌지 않게)
  const themeUrl = {};   // 경로 → 화면에서 쓸 주소 (저장 전 그림은 바로 · 저장된 건 풀어서)
  const TH_VARS = ['send1', 'send2', 'recv1', 'recv2'];
  function themeOn(el, th) {
    el.__thTok = null; if (!th || !th.bubbles) el.classList.remove('th-wait');
    el.classList.toggle('custom', !!(th && th.bubbles));
    const st = el.style;
    TH_VARS.forEach(k => ['', '-pad', '-mw', '-mh', '-lift'].forEach(x => st.removeProperty('--kt-' + k + x)));
    ['--kt-bg', '--kt-bgc', '--kt-send-fg', '--kt-recv-fg', '--kt-head-fg', '--kt-input', '--kt-sbtn', '--kt-sbtn-fg', '--kt-act-bd', '--kt-act-fg', '--kt-btn-fg', '--kt-in-fg', '--kt-btn', '--kt-day-fg', '--kt-time-fg'].forEach(v => st.removeProperty(v));
    if (!th || !th.bubbles) return;
    const paths = [].concat(Object.values(th.bubbles).map(b => b && b.path), Object.values(th.img || {})).filter(Boolean);
    paths.forEach(p => { if (!themeUrl[p] && P && P.talkTheme && P.talkTheme.peek) { const u = P.talkTheme.peek(p); if (u) themeUrl[p] = u; } });
    const miss = paths.filter(p => !themeUrl[p]);
    if (miss.length && P && P.talkTheme) {   // 그림을 다 풀 때까지는 대화창을 가려 둠 (기본 민트초코가 잠깐 보이지 않게)
      el.classList.add('th-wait'); const tok = el.__thTok = {};
      Promise.all(miss.map(p => P.talkTheme.open(p).then(u => { themeUrl[p] = u; }))).then(() => { if (el.__thTok === tok) themeOn(el, th); }, () => el.classList.remove('th-wait'));
      setTimeout(() => el.classList.remove('th-wait'), 4000);
      return;
    }
    el.classList.remove('th-wait');
    const bb = th.bubbles, c = th.colors || {};
    const pick = k => bb[k] || bb[k.replace(/\d/, d => d === '1' ? '2' : '1')];
    TH_VARS.forEach(k => {
      const b = pick(k); if (!b || !themeUrl[b.path]) return;
      const R = b.R != null ? b.R : b.w / b.scale - b.L - 1, B = b.B != null ? b.B : b.h / b.scale - b.T - 1;
      const sl = [b.T * b.scale, R * b.scale, B * b.scale, b.L * b.scale].map(Math.round).join(' ');
      st.setProperty('--kt-' + k, `url("${themeUrl[b.path]}") ${sl} fill / ${b.T}px ${R}px ${B}px ${b.L}px stretch`);
      st.setProperty('--kt-' + k + '-pad', `${b.pad.t}px ${b.pad.r}px ${b.pad.b}px ${b.pad.l}px`);
      st.setProperty('--kt-' + k + '-mw', Math.ceil(b.L + R + 1) + 'px'); st.setProperty('--kt-' + k + '-mh', Math.ceil(b.T + B + 1) + 'px');
    });
    // 첫 말풍선 위 그림 높이(이어지는 말풍선보다 위 여백이 더 큰 만큼) → 간격은 그림 빼고 네모끼리 맞춤
    [['recv1', 'recv2'], ['send1', 'send2']].forEach(([a, b]) => { const A = bb[a], B = bb[b] || bb[a]; if (A && B && A.pad && B.pad) st.setProperty('--kt-' + a + '-lift', Math.max(0, A.pad.t - B.pad.t) + 'px'); });
    if (c.bg) st.setProperty('--kt-bgc', c.bg);
    if (th.img && th.img.bg && themeUrl[th.img.bg]) st.setProperty('--kt-bg', `url("${themeUrl[th.img.bg]}")`);
    st.setProperty('--kt-send-fg', c.sendText || '#3a3235'); st.setProperty('--kt-recv-fg', c.recvText || '#3a3235');
    if (c.head) st.setProperty('--kt-head-fg', c.head);   // 위 이름·버튼 글자색 (메시지처럼)
    // 행동 줄: 안쪽(핑크·민트)은 그대로, 테두리·글자는 테마 글자색에 맞춤 (글자 = 테마색 · 테두리 = 그보다 옅게)
    const tone = /^#[0-9a-f]{6}$/i.test(c.head || '') ? c.head : /^#[0-9a-f]{6}$/i.test(c.sub || '') ? c.sub : '';
    if (tone) { const [h, sa, l] = hex2hsl(tone); st.setProperty('--kt-act-fg', hsl2hex(h, sa, Math.min(l, 45))); st.setProperty('--kt-act-bd', hsl2hex(h, Math.max(sa, 15), Math.min(80, Math.max(l, 30) + 25)));
      st.setProperty('--kt-day-fg', hsl2hex(h, sa, Math.min(l, 45))); st.setProperty('--kt-time-fg', hsl2hex(h, Math.max(sa - 10, 0), Math.min(70, Math.max(l, 30) + 22))); }   // 날짜 줄 · 시간도 테마 색
    if (c.input) st.setProperty('--kt-input', c.input);
    if (c.sendBtn) { st.setProperty('--kt-sbtn', c.sendBtn); st.setProperty('--kt-sbtn-fg', c.sendBtnFg || '#fff'); }
    // 입력창: 메시지 창과 같은 카톡 테마 입력창 색 (배경 · 글자 · * 버튼 · 보내기)
    const ic = P && P.inputColors ? P.inputColors(c) : { input: c.input || '#fff', text: c.head || '#3a3235', btn: 'rgba(0,0,0,.05)', btnFg: c.btnFg || c.head || '#3a3235', send: c.sendBtn || '#f3b3c5', sendFg: c.sendBtnFg || '#fff' };
    st.setProperty('--kt-input', ic.input); st.setProperty('--kt-in-fg', ic.text); st.setProperty('--kt-btn', ic.btn); st.setProperty('--kt-btn-fg', ic.btnFg);
    st.setProperty('--kt-sbtn', ic.send); st.setProperty('--kt-sbtn-fg', ic.sendFg);
  }
  // 다른 데서(알림·메시지·다른 기기) 시온 데이터가 바뀌면 바로: 생각 주머니(하는 일) · 대화
  if (P && P.onData) P.onData(() => { if (thinking) return; if (window.__stFresh) return window.__stFresh(); apply(); if (openSheet === 'talk') drawTalk(); });
  if (P && P.talkTheme) Promise.resolve().then(() => P.talkTheme.load()).then(th => { const nx = th && (th.bubbles || th.font) ? th : null, was = themeKnown; themeKnown = true; if (was && JSON.stringify(nx) === JSON.stringify(talkTheme)) return; if (JSON.stringify(nx) === JSON.stringify(talkTheme) && SHEETS.talk && !SHEETS.talk.__thTok) { SHEETS.talk.classList.remove('th-wait'); return; } talkTheme = nx; talkLook(); }).catch(er => { themeKnown = true; if (SHEETS.talk) SHEETS.talk.classList.remove('th-wait'); console.warn('talk theme', er); }).catch(er => console.warn('talk theme', er));
  // 대화 메뉴 (오른쪽 위 ⋮): AI 설정 · 여러 개 골라서 지우기
  /* 메시지 · 대화 메뉴 (☰): 두 채팅방이 같은 순서 · 같은 아이콘 — minjung.js 의 chatMenu 와 똑같이 맞춰 둠
     하트 모아 보기 → 메시지 삭제 → 알림(메시지만) → AI 설정(대화만) → 채팅방 설정 → 건너가기 */
  const CM_SVG = b => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${b}</svg>`;
  const CM_ICON = {
    fav: on => CM_SVG(`<path d="M12 19.5s-7-4.3-7-9.4A3.9 3.9 0 0 1 12 7.8a3.9 3.9 0 0 1 7 2.3c0 5.1-7 9.4-7 9.4z"${on ? ' fill="currentColor"' : ''}/>`),
    del: () => CM_SVG('<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12M10.5 10.5v5.5M13.5 10.5v5.5"/>'),
    act: on => on   // 행동 줄이 보일 때 = 숨기기(눈 감기) · 숨었을 때 = 보이기(눈 뜨기)
      ? CM_SVG('<path d="M3.5 12s3.2-5.5 8.5-5.5S20.5 12 20.5 12s-3.2 5.5-8.5 5.5S3.5 12 3.5 12z"/><circle cx="12" cy="12" r="2.6"/><path d="M4.5 4.5l15 15"/>')
      : CM_SVG('<path d="M3.5 12s3.2-5.5 8.5-5.5S20.5 12 20.5 12s-3.2 5.5-8.5 5.5S3.5 12 3.5 12z"/><circle cx="12" cy="12" r="2.6"/>'),
    ai: () => CM_SVG('<path d="M12 4.5 13.6 9l4.4 1.6-4.4 1.6L12 16.7l-1.6-4.5L6 10.6 10.4 9z"/><path d="M18 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>'),
    set: () => CM_SVG('<path d="M5 7h9M18 7h1M5 12h3M12 12h7M5 17h11M20 17h-1"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="17" r="2"/>'),
    cat: () => CM_SVG('<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>'),
    go: () => CM_SVG('<path d="M12 4.5c-4.7 0-8.5 2.9-8.5 6.5 0 2.1 1.3 4 3.4 5.2L6.3 19.5l3.8-2.1c.6.1 1.2.2 1.9.2 4.7 0 8.5-2.9 8.5-6.6s-3.8-6.5-8.5-6.5z"/>')
  };
  function talkHeadMenu(btn) {
    const items = [
      [CM_ICON.fav(talkFav), talkFav ? '하트 모아 보기 닫기' : '하트 모아 보기', () => { talkFav = !talkFav; talkQ = null; talkSel = null; drawTalk(true); }],
      [CM_ICON.del(), talkSel ? '삭제 그만' : '메시지 삭제', () => { talkSel = talkSel ? null : new Set(); talkQ = null; talkFav = false; drawTalk(); }],
      [CM_ICON.act(talkOpt().act), '<b class="st-cm-emo">🐱🐰</b>', () => { setCfg({ talk: Object.assign({}, cfg.talk || {}, { act: !talkOpt().act }) }, 'Status: 행동 줄 ' + (talkOpt().act ? '숨기기' : '보이기')); talkLook(); drawTalk(); }],
      [CM_ICON.ai(), 'AI 설정', () => openExtra('ai')],
      [CM_ICON.set(), '채팅방 설정', () => openExtra('tset')]];
    if (P && P.goMessage) items.push([CM_ICON.go(), '메시지로 가기', () => P.goMessage(), 'go']);
    let topW = null; try { topW = window.top !== window && window.top.openSide ? window.top : null; } catch (e) {}
    if (TALK_ONLY && topW) items.push([CM_ICON.cat(), '카테고리', () => topW.openSide(), 'go']);   // 사이트 다른 화면으로
    closePick();
    pickEl = document.createElement('div');
    pickEl.className = 'st-pick-bg';
    pickEl.innerHTML = `<div class="st-pick col st-chat-menu">${items.map(([ic, l, , cls], i) => `<button type="button" data-i="${i}"${cls ? ` class="${cls}"` : ''}><span class="st-cm-ic">${ic}</span><span>${l}</span></button>`).join('')}</div>`;
    document.body.appendChild(pickEl);
    talkPickFont(pickEl.querySelector('.st-pick'));
    const box = pickEl.querySelector('.st-pick'), a = btn.getBoundingClientRect();
    box.style.left = Math.max(8, Math.min(innerWidth - box.offsetWidth - 8, a.right - box.offsetWidth)) + 'px';
    box.style.top = Math.min(innerHeight - box.offsetHeight - 8, a.bottom + 6) + 'px';
    if (window.PourFx) PourFx.open(box, btn);   // 메뉴 버튼에서 흘러나오듯 (버튼은 그대로)
    pickEl.addEventListener('click', e => { const b = e.target.closest('[data-i]'); closePick(); if (b) items[+b.dataset.i][2](); });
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
  const TALK_FIND = [{ k: 'fav', icon: '♡', label: '하트' }, { k: 'si', icon: '🐱', label: '시온' }, { k: 'me', icon: '🐰', label: '나' }];
  function talkMorph(el, html) {
    const tp = document.createElement('template'); tp.innerHTML = html;
    const nu = [...tp.content.childNodes], nh = nu.map(n => n.nodeType === 1 ? n.outerHTML : '#' + n.nodeType + n.textContent), old = [...el.childNodes];
    if (!old.length || old.some(n => n.__h == null)) { el.replaceChildren(...nu); nu.forEach((n, i) => { n.__h = nh[i]; }); return; }
    let a = 0; while (a < old.length && a < nu.length && old[a].__h === nh[a]) a++;
    let b = 0; while (b < old.length - a && b < nu.length - a && old[old.length - 1 - b].__h === nh[nu.length - 1 - b]) b++;
    const ref = old[old.length - b] || null;
    for (let i = a; i < old.length - b; i++) old[i].remove();
    for (let i = a; i < nu.length - b; i++) { nu[i].__h = nh[i]; el.insertBefore(nu[i], ref); }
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
  /* 시온 말풍선 시간차 도착 (메시지와 같게): 새로 온 말 → 첫 말 바로, 나머지는 ••• 뒤 하나씩 · 오타 고침 · 지운 말은 잠깐 원래 글 */
  const talkHide = new Set(), talkFlash = new Set(); let talkSeen = null;
  function talkStagger(list) {
    if (!talkSeen) { if (list.length) talkSeen = new Set(list.map(r => r.id)); return; }   // 처음 그릴 때는 기준만
    const now = Date.now(), fresh = list.filter(r => !talkSeen.has(r.id) && r.from === 'ai' && r.kind !== 'act' && now - Date.parse(r.at) < 10 * 60000);
    list.forEach(r => talkSeen.add(r.id));
    if (!fresh.length) return;
    const flash = r => { if (!(r.typo || r.was)) return; talkFlash.add(r.id); setTimeout(() => { talkFlash.delete(r.id); talkRedraw(); }, r.was ? 1500 : 1800); };
    const pop = r => requestAnimationFrame(() => { const b = SHEETS.talk; if (b) b.querySelectorAll(`[data-tid="${CSS.escape(r.id)}"]`).forEach(e => { e.classList.remove('ch-pop'); void e.offsetWidth; e.classList.add('ch-pop'); }); });   // 톡 튀어오르기
    flash(fresh[0]); setTimeout(() => pop(fresh[0]), 0);
    let wait = 0;
    fresh.slice(1).forEach((r, i, q) => {
      const prev = i ? q[i - 1] : fresh[0];
      talkHide.add(r.id);
      wait += Math.min(3200, 700 + String(r.text || '').length * 55) + ((prev.typo || prev.was) ? 1900 : 0);
      setTimeout(() => { talkHide.delete(r.id); flash(r); talkRedraw(); pop(r); }, wait);
    });
  }
  function drawTalk(jump) {
    const box = SHEETS.talk;
    if (!box) return;
    const kb = !box.querySelector('.st-talk-list') && kbHold(box);   // 입력칸을 새로 만들 때만 (평소엔 목록만 다시 그려서 입력칸 · 키보드는 그대로)
    const q = (talkQ || '').trim().toLowerCase(), who = talkQ != null && talkWho, filtering = !!q || talkFav || !!who;
    const n = names(), dayKey = r => { const d = new Date(r.at); return isNaN(d) ? '' : d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
    // 대화방은 들어온 순서 그대로 · 날짜는 거슬러 가지 않음: 이미 지나간 날짜로 나중에 추가된 기록은 대화방엔 안 보임 (기록·시온 기억엔 그대로)
    const today = dayKey({ at: new Date().toISOString() });   // 날짜가 잘못돼 '내일'로 된 줄이 있어도 오늘 것까지 숨기지 않게 (오늘 줄은 늘 보임)
    talkStagger(ai().talk || []);
    let maxDay = 0; const all = (ai().talk || []).filter(r => { if (talkHide.has(r.id)) return false; const k = Math.min(dayKey(r) || 0, today); if (k && k < today && k < maxDay) return false; if (k > maxDay) maxDay = k; return true; });
    const rows = filtering ? all.filter(r => (!talkFav || r.fav) && (!q || noOoc(r.text).toLowerCase().includes(q)) && (!who || (who === 'fav' ? r.fav : who === 'me' ? r.from === 'me' : r.from !== 'me'))) : all.slice(-talkShow);
    const mark = t => { const h = esc(t); if (!q) return h; const qq = esc(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); return h.replace(new RegExp(qq, 'gi'), x => `<mark>${x}</mark>`); };
    const list = box.querySelector('.st-talk-list'), keep = list && list.scrollHeight - list.scrollTop - list.clientHeight < 40;
    let lastDay = '', prev = '';   // prev: 바로 앞 말풍선 보낸 사람 (같은 사람이 이어 말하면 02 말풍선)
    const av = avatarHtml(), sname = P && P.sionProfile ? P.sionProfile.get().name : n.si;
    // 카톡처럼: 같은 사람·같은 분이면 시간은 마지막 말풍선에만 · 안 읽음 '1' (1분 모으는 동안 그대로, 시온이 ••• 하면 사라짐)
    const whoOf = r => r.kind === 'act' || (r.kind !== 'line' && !noOoc(r.text) && !r.img) ? null : (r.from === 'me' ? 'mj' : 'si');
    const nextOf = []; { let nx = null; for (let i = rows.length - 1; i >= 0; i--) { nextOf[i] = nx; if (r0(rows[i])) nx = rows[i]; } }
    function r0(r) { return r.kind === 'act' || r.kind === 'line' || !!r.img || !!noOoc(r.text); }
    // 읽음 = 시온이 대화로 답했을 때만 (답 안 하면 '1' 그대로)
    const lastSi = (ai().talk || []).reduce((m, r) => r.from !== 'me' ? Math.max(m, Date.parse(r.at) || 0) : m, 0);
    const unread = r => !filtering && !thinking && r.from === 'me' && r.kind !== 'act' && Date.parse(r.at) > lastSi;
    const tmOf = (r, i, d) => {
      if (r.from === 'me' && talkFail.has(r.id) && P && P.failHtml) return P.failHtml(r.id);   // 못 보냄: ↻ ×
      if (r.from === 'me' && talkPend.has(r.id) && P && P.sendingHtml && Date.now() - Date.parse(r.at) >= 60000) return P.sendingHtml();   // 보내는 중: 1분 넘게 안 들어갔을 때만
      const nx = nextOf[i], showT = filtering || !nx || whoOf(nx) !== whoOf(r) || String(nx.at).slice(0, 16) !== String(r.at).slice(0, 16) || String(nx.at).slice(0, 10) !== String(r.at).slice(0, 10);
      const one = unread(r) ? '<b class="rd">1</b>' : '', edl = r.ed && !r.del && !talkFlash.has(r.id) ? '<i class="sn-ed">수정됨</i>' : '';
      return showT || one || edl ? `<span class="st-talk-t">${edl}${one}${showT ? hm(d) : ''}</span>` : '';
    };
    const more = !filtering && all.length > talkShow ? '<button type="button" class="st-talk-more" data-tmore>이전 대화 보기</button>' : '';
    const items = more + rows.map((r, i) => {
      const d = new Date(r.at), day = `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 ${'일월화수목금토'[d.getDay()]}요일`;   // 카톡처럼: 2026년 12월 6일 일요일 >
      const sep = day !== lastDay ? `<p class="st-talk-day">${day}<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></p>` : '';
      if (sep) prev = '';
      lastDay = day;
      const me = r.from === 'me', who = me ? 'mj' : 'si';
      if (r.sys) { prev = ''; return `${sep}<p class="sn-sys" data-tid="${esc(r.id)}">${esc(String(r.text || '').replace(/^\(|\)$/g, ''))}</p>`; }   // 송금 받음 · 투표 같은 내 쪽 한 줄
      if (r.del && !talkFlash.has(r.id)) { const w0 = me ? 'mj' : 'si', f0 = prev !== w0; prev = w0; return `${sep}<div class="st-talk-row ${w0}${f0 ? ' first' : ''}" data-tid="${esc(r.id)}"><p class="st-talk-b sn-del"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.3v.2"/></svg>메시지가 삭제되었습니다.</p>${tmOf(r, i, d)}</div>`; }
      if (r.kind === 'act') { prev = ''; return `${sep}<p class="st-talk-act ${who}" data-tid="${esc(r.id)}"><b>${me ? '🐰' : '🐱'}</b>${mark(r.text || '')}<span>${hm(d)}</span></p>`; }
      const first = prev !== who; prev = who;
      const pill = reactPill(r, sname), re = pill ? ' re' : '';
      const reRow = w => pill ? `<div class="st-rerow ${w}" data-tid="${esc(r.id)}">${pill}</div>` : '';
      if (r.kind === 'line') return `${sep}<div class="st-talk-row mj${first ? ' first' : ''}${re}" data-tid="${esc(r.id)}"><p class="st-talk-b line">${mark(r.text || '')}</p>${tmOf(r, i, d)}</div>${reRow('mj')}`;
      const prof = who === 'si' && first ? `<span class="st-av">${av}</span><span class="st-nm">${esc(sname)}</span>` : '';
      const qh = r.q ? quoteHtml(r.q, sname) : '';
      const ps = PS(), cd = ps && (r.card || ps.of(noOoc(r.text)));
      if (cd) return `${sep}<div class="st-talk-row ${who}${first ? ' first' : ''}${re} pic" data-tid="${esc(r.id)}">${prof}<div class="st-talk-card">${qh}${ps.card(cd, me)}</div>${tmOf(r, i, d)}</div>${reRow(who)}`;   // 선물 · 송금 · 위치 · 노래 · 일정 카드
      if (r.xl && P && P.xlock) return `${sep}<div class="st-talk-row si${first ? ' first' : ''} pic" data-tid="${esc(r.id)}">${prof}<div class="st-talk-card st-xl">${P.xlock.row(r)}</div>${tmOf(r, i, d)}</div>`;   // 시온이 준 X 비번 쪽지 (메시지와 같은 것)
      if (r.img) return `${sep}<div class="st-talk-row ${who}${first ? ' first' : ''}${re} pic" data-tid="${esc(r.id)}">${prof}<div class="st-talk-pic${r.stk ? ' stk' : ''}">${qh}<img data-tpic="${esc(r.img)}"${TPIC[r.img] ? ` src="${TPIC[r.img]}"` : ''} alt="${r.stk ? esc(r.stk) : '사진'}"></div>${tmOf(r, i, d)}</div>${reRow(who)}`;   // 사진 · 이모티콘 (말풍선 없이)
      const shown = talkFlash.has(r.id) ? (r.typo || r.was || '') : noOoc(r.text);   // 오타 · 지운 말은 잠깐 원래 글
      if (!shown) { prev = prev === who ? who : ''; return sep; }   // OOC 만 있는 말은 안 보임
      return `${sep}<div class="st-talk-row ${who}${first ? ' first' : ''}${re}" data-tid="${esc(r.id)}">${prof}<p class="st-talk-b${qh ? ' has-q' : ''}">${qh}${mark(shown)}</p>${tmOf(r, i, d)}</div>${reRow(who)}`;
    }).join('') + (filtering && !rows.length ? `<p class="st-talk-empty">${talkFav ? '하트를 누른 대화가 없어요' : '찾는 대화가 없어요'}</p>` : '') + (talkBusy() && !filtering ? `<div class="st-talk-row si st-wait${prev !== 'si' ? ' first' : ''}">${prev !== 'si' ? `<span class="st-av">${av}</span><span class="st-nm">${esc(sname)}</span>` : ''}<p class="st-talk-b wait"><span class="st-dots"><i></i><i></i><i></i></span></p></div>` : '');
    box.classList.add('kt');   // 카톡 테마 (김민정 → 하시온 메시지처럼)
    if (!box.querySelector('.st-talk-list')) {
    box.innerHTML = `<div class="hm-sheet-h st-khead"><button class="st-kpill st-kback" type="button" data-close aria-label="닫기">${BACK_ICON}</button><b class="st-kname">${esc(P && P.sionProfile ? P.sionProfile.get().name : '대화')}</b>
        <span class="st-kpill st-kr"><button type="button" data-tsearch aria-label="검색">${SEARCH_ICON}</button><button type="button" class="st-talk-menu" aria-label="메뉴">${BARS_ICON}</button></span></div>
      <div class="st-talk-selbar" hidden></div>
      <div class="st-talk-find" hidden><input type="search" placeholder="대화 검색" enterkeyhint="search" autocomplete="off"><button type="button" class="st-btn ghost" data-find-x>닫기</button></div>
      <div class="st-talk-list"></div>
      <div class="st-talk-rebar" hidden></div>
      <div class="st-emo-pvw"></div>
      <form class="st-talk-in"><button type="button" class="st-act-btn st-plus" data-tplus aria-label="사진 보내기">+</button><textarea rows="1" maxlength="3000" enterkeyhint="send">${esc(talkDraft)}</textarea><button type="button" class="st-smile" data-temo aria-label="이모티콘"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0"/><circle cx="9" cy="10" r=".6" fill="currentColor"/><circle cx="15" cy="10" r=".6" fill="currentColor"/></svg></button><button type="button" class="st-btn main st-send" aria-label="보내기 (꾹 누르면 행동으로)" title="꾹 누르면 행동으로"${thinking ? ' disabled' : ''}><svg class="i-send" viewBox="0 0 20 20" width="18" height="18" fill="currentColor"><path d="M2.6 9.1 16.5 2.9c.7-.3 1.4.4 1.1 1.1l-6.2 13.9c-.3.7-1.3.7-1.5-.1l-1.4-5.2a1 1 0 0 0-.7-.7L2.7 10.6c-.8-.2-.8-1.2-.1-1.5z"/></svg><svg class="i-act" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><g stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14"/><path d="M5.94 8.5l12.12 7"/><path d="M18.06 8.5l-12.12 7"/></g></svg></button></form>
      <div class="st-emo" hidden></div>`;
    box.querySelector('[data-close]').addEventListener('click', () => { talkSel = null; if (TALK_ONLY) close(); else closeSheets(); });   // 대화 전용: 뒤로 = 대화 화면 나가기
    box.querySelector('.st-talk-menu').addEventListener('click', e => talkHeadMenu(e.currentTarget));
    box.querySelector('[data-tsearch]').addEventListener('click', () => { talkQ = talkQ == null ? '' : null; talkWho = null; talkArrive = talkQ != null; talkFav = false; talkSel = null; drawTalk(); const i = box.querySelector('.st-talk-find input'); if (i && talkQ != null) i.focus(); });
    box.querySelector('.st-talk-find input').addEventListener('input', e => { const was = (talkQ || '').trim(); talkQ = e.target.value; drawTalk(); if (!was && talkQ.trim() && window.FindFx) FindFx.grow(box.querySelector('.st-talk-list')); });
    box.querySelector('[data-find-x]').addEventListener('click', () => { talkQ = null; talkWho = null; talkFav = false; drawTalk(true); });
    box.querySelector('.st-talk-selbar').addEventListener('click', async e => {
      if (e.target.closest('[data-sel-x]')) { talkSel = null; drawTalk(); return; }
      if (e.target.closest('[data-sel-all]')) { const ids = (ai().talk || []).slice(-80).map(r => r.id); talkSel = talkSel && talkSel.size === ids.length ? new Set() : new Set(ids); drawTalk(); return; }
      if (e.target.closest('[data-sel-del]')) {
        const ids = [...(talkSel || [])]; if (!ids.length) return;
        if (!await stConfirm(ids.length + '개를 지울까요?', '삭제', true)) return;
        talkSel = null;
        talkDelete(ids, 'Status: 대화 ' + ids.length + '개 삭제');
      }
    });
    const ta = box.querySelector('textarea'), nl = box.querySelector('.st-talk-list');
    ta.value = talkDraft;
    // 키보드가 올라와 칸이 줄어도 맨 아래 보던 중이면 맨 아래 그대로 (메시지 sionAfterRender 와 같게)
    if (window.ResizeObserver) { let bottom = true; nl.addEventListener('scroll', () => { bottom = nl.scrollHeight - nl.scrollTop - nl.clientHeight < 60; }, { passive: true }); new ResizeObserver(() => { if (bottom) nl.scrollTop = nl.scrollHeight; }).observe(nl); }
    if (kb) kbBack(ta);
    ta.addEventListener('input', () => { talkDraft = ta.value; });
    ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendTalk(); } });   // 엔터 = 바로 보내기 (폰도, 줄바꿈은 Shift+Enter)
    box.querySelector('form').addEventListener('submit', e => { e.preventDefault(); sendTalk(); });
    // 보내기: 누르면 말 · 꾹 누르면 ✱ 로 바뀌고 손 떼면 행동(하는 중 메모)으로 · 입력칸 커서는 그대로 (폰 키보드 안 내려감)
    const sbtn = box.querySelector('.st-send');
    let holdT = null, held = false;
    const holdStart = () => { held = false; clearTimeout(holdT); holdT = setTimeout(() => { held = true; sbtn.classList.add('acting'); if (navigator.vibrate) try { navigator.vibrate(12); } catch (er) {} }, 450); };
    const holdEnd = fire => {
      clearTimeout(holdT); const a = held; held = false; sbtn.classList.remove('acting');
      if (fire && !sbtn.disabled) { sendTalk(a); if (document.activeElement !== ta) kbBack(ta); }
    };
    sbtn.addEventListener('touchstart', holdStart, { passive: true });
    sbtn.addEventListener('touchend', e => { e.preventDefault(); holdEnd(true); });
    sbtn.addEventListener('touchcancel', () => holdEnd(false));
    sbtn.addEventListener('mousedown', e => { e.preventDefault(); holdStart(); });
    sbtn.addEventListener('mouseup', () => holdEnd(true));
    sbtn.addEventListener('mouseleave', () => { if (holdT) holdEnd(false); });
    sbtn.addEventListener('contextmenu', e => e.preventDefault());
    // + 사진 · 이모티콘 (메시지 입력칸과 같게)
    box.querySelector('[data-tplus]').addEventListener('click', talkPlus);
    box.querySelector('[data-temo]').addEventListener('mousedown', e => e.preventDefault());
    box.querySelector('[data-temo]').addEventListener('click', () => talkEmoToggle());
    ta.addEventListener('pointerdown', () => { const em = box.querySelector('.st-emo'); if (em && !em.hidden) talkEmoToggle(false); });   // 키보드가 올라오면 이모티콘 칸은 부드럽게 내려감
    // 이모티콘 칸이 열려 있을 때 위 대화 부분을 누르면 칸만 내려감 (그 누름은 말풍선에 안 감)
    box.querySelector('.st-talk-list').addEventListener('pointerdown', e => { const nl0 = e.currentTarget; const em = box.querySelector('.st-emo'); if (em && !em.hidden) { e.preventDefault(); e.stopPropagation(); talkEmoToggle(false); nl0.eat = Date.now(); } }, true);
    box.querySelector('.st-talk-list').addEventListener('click', e => { const t = e.currentTarget; if (t.eat && Date.now() - t.eat < 600) { t.eat = 0; e.preventDefault(); e.stopPropagation(); } }, true);
    box.querySelector('.st-emo-pvw').addEventListener('click', e => { if (e.target.closest('[data-epvx]')) return talkEmoPvSet(null); if (e.target.closest('[data-epv]') && talkEmoPv != null) { const i = talkEmoPv; talkEmoPvSet(null); talkEmoSend(i); } });
    box.querySelector('.st-emo').addEventListener('click', e => { const b = e.target.closest('[data-ei]'); if (b) { const i = +b.dataset.ei; if (talkEmoPv === i) { talkEmoPvSet(null); talkEmoSend(i); } else talkEmoPvSet(i); return; } const g = e.target.closest('[data-eg]'); if (g) { talkEmoG = g.dataset.eg; talkEmoToggle(true); return; } if (e.target.closest('[data-eadd]')) P.emoAdd(); else if (e.target.closest('[data-eset]')) P.emoSet(); });
    box.querySelector('.st-talk-rebar').addEventListener('click', e => { if (e.target.closest('[data-rex]')) { talkReply = null; drawRebar(); } });
    // 김민정 메시지처럼: 두 번 누르기 → 수정 · 하트 · 삭제 (OOC 는 수정에서만 보임)
    let lastTap = null, dblAt = 0, lbTimer = 0, picFired = false;
    nl.addEventListener('pointerup', e => {
      if (picFired) { picFired = false; lastTap = null; dblAt = Date.now(); return; }   // 꾹 눌러 메뉴 뜬 뒤 손 뗄 때: 두 번 누르기·크게 보기로 안 넘어감
      const el = e.target.closest('[data-tid]'); if (!el) { lastTap = null; return; }
      if (talkSel) { const id = el.dataset.tid; if (talkSel.has(id)) talkSel.delete(id); else talkSel.add(id); drawTalk(); return; }   // 고르는 중: 누르면 고르기·빼기
      const now = Date.now();
      if (lastTap && lastTap.el === el && now - lastTap.t < 380 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 24) {
        lastTap = null; dblAt = now; clearTimeout(lbTimer); try { const sl = getSelection(); if (sl) sl.removeAllRanges(); } catch (er) {}
        talkMenu(el);
      } else lastTap = { el, t: now, x: e.clientX, y: e.clientY };
    });
    nl.addEventListener('dblclick', e => e.preventDefault());
    // 사진 · 이모티콘 꾹 누르기 → 두 번 누르기와 같은 메뉴 (답장 · 수정 · 삭제) · 메시지와 같게
    let picHold = null;
    nl.addEventListener('pointerdown', e => {
      const pic = e.target.closest('.st-talk-pic'), el = pic && pic.closest('[data-tid]'); if (!el || talkSel) return;
      picHold = { x: e.clientX, y: e.clientY, t: setTimeout(() => { picHold = null; lastTap = null; dblAt = Date.now(); clearTimeout(lbTimer);
        picFired = true; const eat = ev => { ev.preventDefault(); ev.stopPropagation(); removeEventListener('click', eat, true); }; addEventListener('click', eat, true); setTimeout(() => removeEventListener('click', eat, true), 2500);
        talkMenu(el); }, 480) };
    });
    nl.addEventListener('pointermove', e => { if (picHold && Math.hypot(e.clientX - picHold.x, e.clientY - picHold.y) > 8) { clearTimeout(picHold.t); picHold = null; } });
    ['pointerup', 'pointercancel'].forEach(k => nl.addEventListener(k, () => { if (picHold) { clearTimeout(picHold.t); picHold = null; } }));
    nl.addEventListener('contextmenu', e => { if (e.target.closest('.st-talk-pic')) e.preventDefault(); });
    nl.addEventListener('click', e => {   // 이전 대화 보기: 위로 더 그리고 보던 자리 그대로
      const pic = !talkSel && e.target.closest('.st-talk-pic:not(.stk) img[src]');
      if (pic) {   // 사진 한 번 누르기 → 크게 (두 번 누르기는 메뉴라 잠깐 기다렸다가) · 대화 사진 전부 넘겨 보기
        if (Date.now() - dblAt < 450) return;
        clearTimeout(lbTimer);
        lbTimer = setTimeout(() => {
          const lb = (() => { try { return parent.lightbox; } catch (er) { return null; } })(); if (!lb) return;
          const all = [...nl.querySelectorAll('.st-talk-pic:not(.stk) img[src]')];
          lb.open(all.map(x => x.src), all.indexOf(pic));
        }, 300);
        return;
      }
      if (e.target.closest('[data-act="sn-retry"]')) { talkRetry(); return; }
      const tk = !talkSel && e.target.closest('[data-act="ps-take"]'); if (tk) { const rw = tk.closest('[data-tid]'); if (rw) talkCardAct(rw.dataset.tid, tk.dataset.v); return; }
      const db = e.target.closest('[data-act="sn-drop"]'); if (db) { talkDrop(db.dataset.v); return; }
      const xb = !talkSel && e.target.closest('[data-act="sn-xl"]');
      if (xb && P && P.xlock) { P.xlock.show(xb.dataset.xl, document); return; }   // X 비번 쪽지 열기
      const pv = e.target.closest('[data-act="ps-vote"]');
      if (pv) {   // 투표: 내 표 (다시 누르면 빼기)
        const id = (pv.closest('[data-tid]') || {}).dataset?.tid, i = +pv.dataset.v; if (!id) return;
        const v0 = (ai().talk || []).find(r => r.id === id), pick = v0 && v0.card && v0.card.me !== i;
        talkFix(st => { (st.talk || []).forEach(r => { if (r.id !== id || !r.card) return; r.card = Object.assign({}, r.card); if (r.card.me === i) delete r.card.me; else r.card.me = i; r.edited = new Date().toISOString(); }); }, 'Status: 투표');
        if (pick && v0.from === 'ai') talkSys(`(시온 투표 '${v0.card.t}'에서 '${(v0.card.o || [])[i] || ''}' 골랐어)`);
        return;
      }
      const qg = e.target.closest('[data-qgo]');
      if (qg) {   // 인용 누르면 원래 말로 (깜빡)
        const o = nl.querySelector(`[data-tid="${CSS.escape(qg.dataset.qgo)}"]`);
        if (!o) { talkNote('원래 말이 너무 위에 있어요'); return; }
        o.scrollIntoView({ block: 'center', behavior: 'smooth' }); o.classList.remove('st-flash'); void o.offsetWidth; o.classList.add('st-flash');
        return;
      }
      if (!e.target.closest('[data-tmore]')) return;
      const h = nl.scrollHeight, y = nl.scrollTop; talkShow += 150; drawTalk(); nl.scrollTop = nl.scrollHeight - h + y;
    });
    }
    box.classList.add('full'); document.body.classList.add('talk-full');   // 대화는 늘 화면 가득 (대화 전용 화면에서만 열림)
    const nl = box.querySelector('.st-talk-list'), sb = box.querySelector('.st-talk-selbar');
    { const ps = PS(); if (ps) { ps.css(document); if (ps.slashWatch) ps.slashWatch(document, '.st-talk-in textarea', { hide: ['call'] }); } }   // 카드 모양
    talkMorph(nl, items);   // 안 바뀐 말풍선은 그대로 (그림 다시 안 불러와서 깜빡이지 않게 · 메시지 morph 와 같음)
    nl.querySelectorAll('img[data-tpic]:not([src])').forEach(im => talkPic(im.dataset.tpic).then(u => { if (u) im.src = u; }));
    placeRe(nl);
    nl.classList.toggle('selecting', !!talkSel);
    if (talkSel) nl.querySelectorAll('[data-tid]').forEach(x => x.classList.toggle('sel', talkSel.has(x.dataset.tid)));
    sb.hidden = !talkSel;
    const fb = box.querySelector('.st-talk-find'), fi = fb.querySelector('input');
    fb.hidden = talkQ == null && !talkFav; fi.hidden = talkQ == null;
    fb.classList.toggle('fav', talkFav && talkQ == null);
    if (talkFav && talkQ == null) { let lab = fb.querySelector(':scope > .st-find-lab'); if (!lab) { lab = document.createElement('span'); lab.className = 'st-find-lab'; fb.prepend(lab); } lab.textContent = '♥ 하트 모아 보기'; } else { const lab = fb.querySelector(':scope > .st-find-lab'); if (lab) lab.remove(); }
    if (talkQ != null && document.activeElement !== fi) fi.value = talkQ;
    if (window.FindFx) {
      if (talkQ != null) FindFx.attach(fi, { layers: TALK_FIND, cur: () => talkWho, arrive: talkArrive, chipNew: talkChip,
        pick: k => { talkWho = k; talkChip = !!k; drawTalk(true); fi.focus(); FindFx.grow(box.querySelector('.st-talk-list')); } });
      if (fi.__ff) fi.__ff.hidden = fi.hidden;
      talkArrive = talkChip = false;
    }
    talkLook();
    if (talkSel) sb.innerHTML = `<button type="button" class="st-btn ghost" data-sel-x>취소</button><span>${talkSel.size ? talkSel.size + '개 골랐어요' : '지울 메시지를 눌러요'}</span><span class="hm-sp"></span><button type="button" class="st-btn ghost" data-sel-all>전체</button><button type="button" class="st-btn main danger" data-sel-del${talkSel.size ? '' : ' disabled'}>삭제</button>`;
    box.querySelector('.st-send').disabled = false;
    if (jump || keep) nl.scrollTop = nl.scrollHeight;
  }
  function logTalk(kind, text, msg) {
    if (!P || !P.ai || !text) return;
    const row = { id: (kind === 'act' ? 'a' : 'p') + Date.now().toString(36), from: 'me', kind: 'act', text, at: new Date().toISOString() };
    const add = st => { st.talk = (st.talk || []).concat([row]).slice(-3000); };
    if (P.ai.hasToken()) P.ai.write(msg || 'Status: 기록', add).catch(er => console.warn(er)); else P.ai.local(add);
    if (openSheet === 'talk') drawTalk(true);
  }
  // *행동지문* (또는 * 버튼으로 통째로) → 민정 '하는 중' 메모 (etc. 태그, 보이는 건 메모만) · *OOC: …* 는 이번 답에만 따르는 지시 (안 보임)
  const OOC_RE = /\*\s*OOC\s*[:：][\s\S]*?\*/gi;
  const noOoc = t => String(t || '').replace(OOC_RE, ' ').replace(/[ \t]{2,}/g, ' ').trim();
  // 하는 일 기록(대화의 🐰 줄)은 바꾸기 전 상태를 같이 남겨 둠 → 그 줄을 지우면 하는 일도 그 전으로 돌아감
  const snapMe = () => { const m = ai().me; return m ? JSON.parse(JSON.stringify(m)) : null; };
  const withPrev = (row, prev, me) => { row.prevMe = prev; if (me) me.row = row.id; return row; };
  // 지운 줄 때문에 돌려놓을 하는 일 · 같이 하기 (지운 줄이 마지막으로 바꾼 거면, 그 전 상태로 · 여러 개면 계속 거슬러)
  function undoFor(gone) {
    const st = ai(), byId = {}; (st.talk || []).forEach(r => { byId[r.id] = r; });
    let me = st.me, changed = false;
    while (me && me.row && gone.has(me.row) && byId[me.row] && 'prevMe' in byId[me.row]) { me = byId[me.row].prevMe || { acts: [], etc: '', at: new Date().toISOString() }; changed = true; }
    let sess;   // undefined = 그대로 · null = 같이 하기 끄기 · 객체 = 다시 켜기
    [...gone].map(id => byId[id]).filter(Boolean).sort((a, b) => (a.at < b.at ? 1 : -1)).forEach(r => {
      if (r.sess && cfg.session && cfg.session.at === r.sess) sess = null;            // 지금 하는 같이 하기의 '시작' 줄
      else if (r.prevSess && !cfg.session && sess === undefined) sess = r.prevSess;   // 방금 끝낸 같이 하기의 '끝' 줄 → 다시 이어서
    });
    return { me: changed ? me : undefined, sess };
  }
  function talkDelete(ids, msg) {
    const gone = new Set(ids), u = undoFor(gone);
    if (u.sess !== undefined) setCfg({ session: u.sess || undefined }, u.sess ? 'Status: 같이 하기 되돌리기' : 'Status: 같이 하기 취소');
    talkFix(st => {
      st.talk = (st.talk || []).filter(r => !gone.has(r.id)); st.talkDel = (st.talkDel || []).concat(ids);
      if (u.me !== undefined) st.me = u.me;
    }, msg);
    if (u.me !== undefined || u.sess !== undefined) { apply(); drawSess(); }
  }
  function talkFix(fn, msg) {
    if (!P || !P.ai) return;
    const go = st => { fn(st); };
    if (P.ai.hasToken()) P.ai.write(msg, go).then(() => { if (openSheet === 'talk') drawTalk(); }).catch(er => console.warn(er)); else P.ai.local(go);
    if (openSheet === 'talk') drawTalk();
  }
  let pickEl = null;
  function closePick() { if (pickEl) { const el = pickEl; pickEl = null; el.style.pointerEvents = 'none'; if (window.PourFx) PourFx.close(el.querySelector('.st-pick'), () => el.remove()); else el.remove(); } }   // 닫을 땐 누른 자리로 되돌아감
  function talkMenu(el) {
    const id = el.dataset.tid, row = (ai().talk || []).find(x => x.id === id); if (!row) return;
    if (navigator.vibrate) try { navigator.vibrate(10); } catch (er) {}
    const items = [];
    if (row.kind !== 'act') items.push(['답장', () => { talkReply = quoteOf(row); drawRebar(); kbBack(SHEETS.talk && SHEETS.talk.querySelector('textarea')); }]);
    const pw = (() => { try { return parent !== window ? parent : null; } catch (e) { return null; } })();
    if (row.kind !== 'act' && row.text) items.push(['복사', () => {
      const t = row.text, cp = pw && pw.__chCopy;
      (cp ? cp(t) : Promise.resolve(false)).then(ok => talkNote(ok ? '복사했어요' : '복사하지 못했어요'));
    }]);
    if (row.kind !== 'act') items.push(['수정', async () => {
      const ed = pw && pw.__chEdit;
      if (!ed) { openExtra('tedit', { id, text: row.text || '' }); return; }
      const r = await ed({ doc: document, who: row.from === 'me' ? '보낸 말' : '받은 말', text: row.text || '', at: row.at, max: 600, hint: '*OOC: …* 는 여기서만 보여요' });
      if (!r) return;
      talkFix(st => {
        const list = st.talk || [], i = list.findIndex(x => x.id === id); if (i < 0) return;
        const x = list[i];
        if (r.text != null) { x.text = r.text; x.edited = new Date().toISOString(); }
        if (r.at) {   // 시간을 바꿨으면 그 시간 자리로 옮김
          x.at = r.at; list.splice(i, 1);
          const t = Date.parse(r.at); let j = list.findIndex(y => Date.parse(y.at) > t); if (j < 0) j = list.length;
          list.splice(j, 0, x);
        }
      }, r.at && r.text == null ? 'Status: 대화 시간 고침' : 'Status: 대화 고침');
    }]);
    const cur = row.kind !== 'act' ? myReact(row) : null;
    const react = e => talkFix(st => { (st.talk || []).forEach(r => {
      if (r.id !== id) return;
      delete r.rm; r.fav = undefined;   // 같은 걸 다시 누르면 빼기 · ❤️ 는 예전 하트(fav) 그대로
      if (e !== cur) { if (e === '❤️') r.fav = true; else r.rm = e; }
      r.edited = new Date().toISOString();
    }); }, e === cur ? 'Status: 대화 반응 빼기' : 'Status: 대화 반응 ' + e);
    items.push(['삭제', async () => { if (!await stConfirm(row.kind === 'act' ? '이 기록을 지울까요?\n하는 일도 그 전으로 돌아가요.' : '이 기록을 지울까요?', '삭제', true)) return; talkDelete([id], 'Status: 대화 삭제'); }]);
    items.push(['선택', () => { talkSel = new Set([id]); drawTalk(); }]);
    if (row.kind === 'act' && row.mins && row.act) items.unshift(['시간 고치기', () => openExtra('sfix', { id })]);   // 같이 하기 ■ 끝 줄
    else if (row.kind === 'act' && row.sess) {   // 같이 하기 ▶ 시작 줄: 하는 중이면 지금 것, 끝났으면 그 끝 줄로
      const endRow = (ai().talk || []).find(x => x.prevSess && x.prevSess.at === row.sess && x.mins != null);
      if (cfg.session && cfg.session.at === row.sess) items.unshift(['시간 고치기', () => openExtra('sfix', { live: true })]);
      else if (endRow) items.unshift(['시간 고치기', () => openExtra('sfix', { id: endRow.id })]);
    }
    closePick();
    pickEl = document.createElement('div');
    pickEl.className = 'st-pick-bg';
    const btns = items.map(([l], i) => `<button type="button" data-i="${i}">${l}</button>`).join('');
    pickEl.innerHTML = cur == null ? `<div class="st-pick">${btns}</div>`
      : `<div class="st-pick re"><div class="st-re-bar">${REACTS.concat(cur && !REACTS.includes(cur) ? [cur] : []).map(e => `<button type="button" data-e="${esc(e)}" aria-pressed="${e === cur}" aria-label="${esc(e)}">${emoImg(e)}</button>`).join('')}<button type="button" class="st-re-plus" data-eplus aria-label="내 이모티콘으로"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button></div>
        <form class="st-re-own" hidden><input type="text" inputmode="text" enterkeyhint="done" autocomplete="off" aria-label="이모티콘" placeholder="🙂 키보드에서 이모티콘 골라요"><button type="submit">달기</button></form><div class="st-re-acts">${btns}</div></div>`;
    document.body.appendChild(pickEl);
    talkPickFont(pickEl.querySelector('.st-pick'));
    // 말풍선(글자 부분)을 가리지 않게: 위에 자리 있으면 위, 없으면 아래
    const bub = el.querySelector('.st-talk-b') || el, a = bub.getBoundingClientRect(), box = pickEl.querySelector('.st-pick'), bw = box.offsetWidth, bh = box.offsetHeight;
    const cs = getComputedStyle(bub), padT = parseFloat(cs.paddingTop) || 0, padB = parseFloat(cs.paddingBottom) || 0;
    const top = a.top + Math.max(0, padT - 12), bot = a.bottom - Math.max(0, padB - 12);   // 테마 그림 여백은 빼고 글자 칸 기준
    box.style.left = Math.max(8, Math.min(innerWidth - bw - 8, (el.classList.contains('mj') ? a.right - bw : a.left))) + 'px';
    box.style.top = (top - bh - 6 > 8 ? top - bh - 6 : bot + 6 + bh < innerHeight - 8 ? bot + 6 : 8) + 'px';
    if (window.PourFx) PourFx.open(box, { left: a.left, right: a.right, top, bottom: bot, getBoundingClientRect: null, isConnected: true });   // 말풍선에서 흘러나오듯
    const own = pickEl.querySelector('.st-re-own');
    if (own) own.addEventListener('submit', e => { e.preventDefault(); const v = firstEmo(own.querySelector('input').value); closePick(); if (v) react(v); });
    if (own) own.addEventListener('input', e => { const v = firstEmo(e.target.value); if (!e.isComposing && /\p{Extended_Pictographic}/u.test(v)) { closePick(); react(v); } });   // 이모티콘을 누르면 바로 달림
    pickEl.addEventListener('click', e => {
      if (e.target.closest('[data-eplus]')) {   // + : 내 폰 키보드 이모티콘으로 (첫 글자 하나만 달림)
        own.hidden = false; pickEl.querySelector('.st-re-bar').hidden = true;
        const inp = own.querySelector('input'); inp.focus();
        return;
      }
      if (e.target.closest('.st-re-own')) return;
      const em = e.target.closest('[data-e]'), b = e.target.closest('[data-i]');
      if (!em && !b && e.target.closest('.st-pick')) return;   // 메뉴 안 빈칸
      closePick(); if (em) react(em.dataset.e); else if (b) items[+b.dataset.i][1]();
    });
  }
  function sendTalk(asAct) {
    if (talkEmoPv != null) { const i = talkEmoPv; talkEmoPvSet(null); talkEmoSend(i); }   // 미리보기 이모티콘 먼저
    let text = talkDraft.trim();
    if (!text) return;   // 시온이 생각 중이어도 보낼 수 있음 (다음 답에 같이)
    if (!P || !P.ai || !P.ai.hasToken()) { say('', 'GitHub 토큰이 있어야 시온이랑 대화할 수 있어요.', -1); return; }
    const ec = /^\/(수정|삭제)(?:\s+([\s\S]*))?$/.exec(text);
    if (ec) return talkEditCmd(ec[1], (ec[2] || '').trim());   // 메시지와 같은 /수정 · /삭제
    const ps = PS(), sl = !asAct && ps && ps.slash ? ps.slash(text) : null;
    if (sl && sl.k !== 'call') {   // '/노래 제목' · '/선물하기 …' · 링크만 · 아주 긴 글 → 그 양식으로
      talkDraft = ''; const t1 = SHEETS.talk && SHEETS.talk.querySelector('textarea'); if (t1) t1.value = '';
      if (sl.k === 'camera' || sl.k === 'photo') return talkPhoto(sl.k === 'camera');
      ps.quick(sl.k, sl.q).then(c => c ? talkCard(c) : talkPlus(sl.k, sl.q));
      return;
    }
    talkDraft = '';
    const ta0 = SHEETS.talk && SHEETS.talk.querySelector('textarea'); if (ta0) ta0.value = '';
    const oocs = text.match(OOC_RE) || [];
    let act = '';
    if (asAct) { act = noOoc(text).replace(/^\*+|\*+$/g, '').trim(); text = oocs.join(' '); }
    else {
      const acts = [];
      text = text.replace(OOC_RE, m => '\u0000' + oocs.indexOf(m) + '\u0000').replace(/\*([^*\n]+)\*/g, (m, a) => { acts.push(a.trim()); return ' '; })
        .replace(/\u0000(\d+)\u0000/g, (m, i) => oocs[+i]).replace(/[ \t]{2,}/g, ' ').trim();
      act = acts.filter(Boolean).join(' ');
    }
    const t0 = Date.now(), prev = snapMe(), q = text && talkReply;
    if (q) { talkReply = null; drawRebar(); }
    // 메시지처럼: 바로 저장만 하고, 마지막으로 보낸 뒤 1분 동안 더 안 보내면 그때 한 번에 답 받기
    talkSend('Status: 대화', st => {
      const add = [];
      if (act) {
        const cur = st.me || {}, acts = ((cur.acts || []).filter(a => a !== 'etc.')).concat('etc.');
        st.me = { acts, etc: '', memo: act, at: new Date().toISOString() };
        add.push(withPrev({ id: 'a' + t0.toString(36), from: 'me', kind: 'act', text: act, at: new Date(t0).toISOString() }, prev, st.me));
      }
      if (text) add.push(Object.assign({ id: 'm' + t0.toString(36), from: 'me', text, at: new Date(t0 + 1).toISOString() }, q ? { q } : {}));
      const has = new Set((st.talk || []).map(r => r.id));
      st.talk = (st.talk || []).concat(add.filter(r => !has.has(r.id))).slice(-3000);
    }, null, ['a' + t0.toString(36), 'm' + t0.toString(36)]);   // 보내는 중 · 실패하면 ↻ × (메시지와 같게)
    if (openSheet === 'talk') {
      drawTalk(true);
      // 보낸 말이 입력칸에서 '슉' 올라오게 (메시지와 같은 모션 · minjung.js swoosh)
      let sw = null; try { sw = parent.__chSwoosh; } catch (er) {}
      if (sw && SHEETS.talk) try { sw(SHEETS.talk.querySelector('.st-talk-list'), ['a' + t0.toString(36), 'm' + t0.toString(36)]); } catch (er) {}
    }
    if (act) setTimeout(apply, 50);
    talkReplyLater();
  }
  // 답장(카톡처럼 특정 말에): q = { id, from, t } — 메시지와 같은 모양 (minjung.js quoteOf)
  let talkReply = null;
  const TPIC = {};   // 사진·이모티콘 그림 주소 (data:) — 한 번 받으면 다시 안 받음
  const talkPic = p => TPIC[p] ? Promise.resolve(TPIC[p]) : P && P.sionProfile ? P.sionProfile.open(p).then(u => { if (u) TPIC[p] = u; return u; }) : Promise.resolve('');
  const quoteOf = r => ({ id: r.id, from: r.from === 'me' ? 'me' : 'ai', t: r.stk ? '이모티콘' : r.img && !r.text ? '사진' : noOoc(r.text || '').replace(/\s+/g, ' ').slice(0, 60) || '사진' });
  const quoteWho = (q, sn) => q.from === 'me' ? '나' : (sn || (P && P.sionProfile ? P.sionProfile.get().name : '시온'));
  const quoteHtml = (q, sn) => `<span class="st-q" data-qgo="${esc(q.id)}"><b>${esc(quoteWho(q, sn))}에게 답장</b><i>${esc(q.t)}</i></span>`;
  function drawRebar() {
    const el = SHEETS.talk && SHEETS.talk.querySelector('.st-talk-rebar'); if (!el) return;
    el.hidden = !talkReply;
    el.innerHTML = talkReply ? `<div><b>${esc(quoteWho(talkReply))}에게 답장</b><span>${esc(talkReply.t)}</span></div><button type="button" data-rex aria-label="답장 취소">✕</button>` : '';
  }
  // 대화에 사진·이모티콘 보내기 (메시지와 같은 그림 폴더 · 같은 이모티콘 목록) → 시온은 사진을 직접 보고 대답
  function talkAdd(row, files, msg) {
    if (!P || !P.ai || !P.ai.hasToken()) { say('', 'GitHub 토큰이 있어야 시온이랑 대화할 수 있어요.', -1); return; }
    const rows = [].concat(row);   // 사진 여러 장이면 한 번에
    if (talkReply) { rows[0].q = talkReply; talkReply = null; drawRebar(); }
    const put = st => { const has = new Set((st.talk || []).map(r => r.id)); st.talk = (st.talk || []).concat(rows.filter(r => !has.has(r.id))).slice(-3000); };
    talkSend(msg, put, files, rows.map(r => r.id));
    if (openSheet === 'talk') {
      drawTalk(true);
      let sw = null; try { sw = parent.__chSwoosh; } catch (er) {}
      if (sw && SHEETS.talk) try { sw(SHEETS.talk.querySelector('.st-talk-list'), rows.map(r => r.id)); } catch (er) {}
    }
    talkReplyLater();
  }
  /* 보내기 (메시지와 같게): 저장은 쓸 때마다 아직 안 들어간 내 말 전부를 차례대로 같이 올림 → 앞엣말이 빠진 채 뒤엣말만 들어가지 않음
     보내는 중 = 말풍선 옆 빙글 · 튕기면 같은 말로 두 번 더 → 그래도 안 되면 ↻(다시) ×(지우기) · 안 들어간 말이 있으면 시온 답장은 기다림 */
  // 내 마지막 말 /수정 · /삭제 (메시지와 같은 명령)
  function talkEditCmd(k, t) {
    const ta = SHEETS.talk && SHEETS.talk.querySelector('textarea');
    const mine = (ai().talk || []).filter(r => r.from === 'me' && !r.kind && !r.src && !r.del && !r.card && !r.img && !r.sys).pop();
    if (!mine) { say('', '고칠 내 말이 없어요', -1); return; }
    if (k === '수정' && !t) { talkDraft = '/수정 ' + noOoc(mine.text); if (ta) { ta.value = talkDraft; ta.focus(); } return; }
    talkDraft = ''; if (ta) ta.value = '';
    talkFix(st => { (st.talk || []).forEach(r => { if (r.id !== mine.id) return; if (k === '수정') { r.text = t.slice(0, 600); r.ed = 1; } else { r.text = ''; r.del = 1; delete r.q; } r.edited = new Date().toISOString(); }); }, k === '수정' ? 'Status: 대화 수정' : 'Status: 대화 삭제됨');
  }
  // 송금 · 선물 받기 · 거절 / 시온 투표에 표 → 내 쪽 한 줄 + 시온 답 기다리기
  function talkSys(text) {
    const t0 = Date.now(), row = { id: 'm' + t0.toString(36), from: 'me', text, sys: 1, at: new Date(t0).toISOString() };
    talkSend('Status: ' + text, st => { const has = new Set((st.talk || []).map(r => r.id)); if (!has.has(row.id)) st.talk = (st.talk || []).concat([row]).slice(-3000); }, null, [row.id]);
    talkRedraw(); talkReplyLater();
  }
  function talkCardAct(id, take) {
    const row = (ai().talk || []).find(r => r.id === id); if (!row || !row.card) return;
    const c = row.card, what = (c.k === 'money' ? '송금 ' : '선물 ') + c.t;
    talkFix(st => { (st.talk || []).forEach(r => { if (r.id === id) { r.card = Object.assign({}, r.card, { st: take, stAt: new Date().toISOString() }); r.edited = new Date().toISOString(); } }); }, 'Status: ' + what + (take === 'ok' ? ' 받음' : ' 거절'));
    talkSys(take === 'ok' ? `(시온이 보낸 ${what} 받았어)` : `(시온이 보낸 ${what} 거절했어)`);
  }
  const talkPend = new Set(), talkFail = new Set();
  function talkSend(msg, fn, files, ids) {
    (ids || []).forEach(id => talkPend.add(id));
    if ((ids || []).length) setTimeout(() => { if ((ids || []).some(id => talkPend.has(id))) talkRedraw(); }, 60300);   // 1분 지나도 아직이면 로딩 표시
    const mine = new Set([...talkPend, ...talkFail]);
    const send = n => P.ai.write(msg, fn, files).catch(er => { fn = () => {}; return n > 0 ? new Promise(r => setTimeout(r, 2500)).then(() => send(n - 1)) : Promise.reject(er); });
    return send(2).then(() => {
      mine.forEach(id => { talkPend.delete(id); talkFail.delete(id); }); talkRedraw();
      if (talkSend.held && !talkPend.size && !talkFail.size) { talkSend.held = false; talkReplyLater(); }   // 기다리던 답장
    }, er => {
      console.warn(er); mine.forEach(id => { if (talkPend.delete(id)) talkFail.add(id); }); talkRedraw();
      say('', '전송 실패 · ↻ 눌러 다시 보내기', -1);
    });
  }
  function talkRedraw() { if (openSheet !== 'talk') return; const nl = SHEETS.talk && SHEETS.talk.querySelector('.st-talk-list'); drawTalk(!!(nl && nl.scrollHeight - nl.scrollTop - nl.clientHeight < 60)); }
  function talkRetry() { const ids = [...talkFail]; talkFail.clear(); talkSend('Status: 대화 다시 보내기', () => {}, null, ids); talkRedraw(); }
  function talkDrop(id) {
    talkFail.delete(id); talkPend.delete(id);
    if (P && P.ai && P.ai.local) P.ai.local(st => { st.talk = (st.talk || []).filter(r => r.id !== id); });
    talkRedraw();
  }
  // + → 시트 (메시지와 같은 plus-sheet.js · 대화는 옆에 있으니 통화 빼고)
  const PS = () => { try { return parent.PlusSheet || null; } catch (e) { return null; } };
  function talkPlus(start, q) {
    const ps = PS(); if (!ps) return talkPhoto();
    const ta = SHEETS.talk && SHEETS.talk.querySelector('textarea');
    ps.open({ doc: document, hide: ['call'], start: typeof start === 'string' ? start : '', q, font: ta ? getComputedStyle(ta).fontFamily : '', onPick: (k, c) => k === 'camera' ? talkPhoto(true) : k === 'photo' ? talkPhoto() : talkCard(c) });
  }
  function talkCard(c) {
    const ps = PS(); if (!c || !ps) return;
    const t0 = Date.now();
    talkAdd({ id: 'm' + t0.toString(36), from: 'me', text: ps.text(c), card: c, at: new Date(t0).toISOString() }, null, 'Status: 대화 ' + ps.text(c));
  }
  function talkPhoto(cam) {
    if (!P || !P.upPhoto) return;
    const fi = document.createElement('input'); fi.type = 'file'; fi.accept = 'image/*'; if (cam) fi.setAttribute('capture', 'environment'); else fi.multiple = true;   // 앨범: 여러 장
    fi.onchange = async () => {
      const fs = [...(fi.files || [])].slice(0, 10); if (!fs.length) return;
      const rows = [], files = {}, t0 = Date.now();
      talkNote(fs.length > 1 ? `사진 ${fs.length}장 올리는 중…` : '사진 올리는 중…');
      for (const [i, f] of fs.entries()) {
        let up; try { up = await P.upPhoto(f); } catch (er) { say('', '사진을 올리지 못했어요.', -1); continue; }
        try { TPIC[up.path] = await new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = no; fr.readAsDataURL(f); }); } catch (er) {}   // 올리자마자 바로 보이게
        files[up.path] = up.sha;
        rows.push({ id: 'm' + (t0 + i).toString(36), from: 'me', text: '', img: up.path, at: new Date(t0 + i).toISOString() });
      }
      if (rows.length) talkAdd(rows, files, rows.length > 1 ? `Status: 대화 사진 ${rows.length}장` : 'Status: 대화 사진');
    };
    fi.click();
  }
  let talkEmoG = '', talkEmoPv = null;
  // 카톡처럼: 이모티콘 누르면 입력칸 위에 미리보기 → 미리보기 누르기 · 보내기 · 같은 걸 한 번 더 누르면 보냄
  function talkEmoPvSet(i) {
    talkEmoPv = i;
    const box = SHEETS.talk; if (!box) return;
    const w = box.querySelector('.st-emo-pvw'), e = i == null ? null : (P && P.emo ? P.emo() : [])[i];
    if (w) w.innerHTML = e ? `<div class="emo-pv"><button type="button" class="emo-pv-img" data-epv aria-label="이모티콘 보내기"><img data-tpic="${esc(e.img)}"${TPIC[e.img] ? ` src="${TPIC[e.img]}"` : ''} alt=""></button><button type="button" class="emo-pv-x" data-epvx aria-label="미리보기 닫기"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>` : '';
    if (w) w.querySelectorAll('img[data-tpic]:not([src])').forEach(im => talkPic(im.dataset.tpic).then(u => { if (u) im.src = u; }));
    box.querySelectorAll('.st-emo [data-ei]').forEach(b => b.classList.toggle('pv', +b.dataset.ei === i));
    box.classList.toggle('emo-ready', i != null);
  }
  function talkEmoToggle(force) {
    const el = SHEETS.talk && SHEETS.talk.querySelector('.st-emo'); if (!el) return;
    const want = force != null ? !!force : el.hidden, slide = P && P.slide, list = SHEETS.talk.querySelector('.st-talk-list');
    if (!want && !el.hidden && slide && !el.dataset.closing) {   // 닫기: 부드럽게 내려간 뒤 숨김 (메시지와 같은 곡선)
      el.dataset.closing = '1';
      slide(el, false, list, () => { delete el.dataset.closing; el.hidden = true; el.getAnimations().forEach(x => x.cancel()); });
      if (talkEmoPv != null) talkEmoPvSet(null);
      SHEETS.talk.querySelector('[data-temo]').classList.remove('on');
      return;
    }
    const opening = want && el.hidden;
    el.hidden = !want;
    if (opening && slide) requestAnimationFrame(() => slide(el, true, list));
    if (el.hidden && talkEmoPv != null) talkEmoPvSet(null);
    SHEETS.talk.querySelector('[data-temo]').classList.toggle('on', !el.hidden);
    if (el.hidden) return;
    // 메시지 이모티콘 칸과 같은 모양: 위 묶음 탭 + (추가 · 편집) / 아래 4칸 그림
    const l = P && P.emo ? P.emo() : [], gs = new Map();
    l.forEach((e, i) => { const g = e.grp || '기타'; if (!gs.has(g)) gs.set(g, []); gs.get(g).push(i); });
    { const ord = P && P.emoG ? P.emoG() : []; if (ord.length) { const ent = [...gs], r = g => { const i = ord.indexOf(g); return i < 0 ? 1e6 : i; }; ent.sort((a, b) => r(a[0]) - r(b[0])); gs.clear(); ent.forEach(([g, v]) => gs.set(g, v)); } }   // 묶음 순서: 편집에서 바꾼 대로
    if (!gs.has(talkEmoG)) talkEmoG = gs.size ? [...gs.keys()][0] : '';
    const pic = src => `<img data-tpic="${esc(src)}"${TPIC[src] ? ` src="${TPIC[src]}"` : ''} alt="">`;
    const PL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';
    const GE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/></svg>';
    el.innerHTML = `<div class="emo-bar"><div class="emo-tabs">${[...gs].map(([g, ids]) => `<button type="button" data-eg="${esc(g)}" class="${g === talkEmoG ? 'on' : ''}" aria-label="${esc(g)}">${pic(l[ids[0]].img)}</button>`).join('')}</div>`
      + (P && P.emoAdd ? `<button type="button" class="emo-ic" data-eadd aria-label="이모티콘 추가">${PL}</button><button type="button" class="emo-ic" data-eset aria-label="이모티콘 편집">${GE}</button>` : '') + '</div>'
      + (l.length ? `<div class="emo-grid">${(gs.get(talkEmoG) || []).map(i => `<button type="button" data-ei="${i}"${i === talkEmoPv ? ' class="pv"' : ''} title="${esc(l[i].name)}">${pic(l[i].img)}</button>`).join('')}</div>`
        : '<p class="st-emo-none">+ 로 이모티콘 그림을 넣어요</p>');
    el.querySelectorAll('img[data-tpic]:not([src])').forEach(im => talkPic(im.dataset.tpic).then(u => { if (u) im.src = u; }));
    const keys = [...gs.keys()], gi = () => keys.indexOf(talkEmoG);   // 옆으로 밀면 이전 · 다음 묶음 (메시지와 같은 움직임)
    if (P && P.emoSwipe) P.emoSwipe(el.querySelector('.emo-grid'), { can: d => gi() + d >= 0 && gi() + d < keys.length,
      go: d => { const k = keys[gi() + d]; if (k == null) return null; talkEmoG = k; talkEmoToggle(true); return el.querySelector('.emo-grid'); } });
  }
  function talkEmoSend(i) {
    const e = (P && P.emo ? P.emo() : [])[i]; if (!e) return;
    const t0 = Date.now();
    talkAdd({ id: 'm' + t0.toString(36), from: 'me', text: '(이모티콘: ' + e.name + ')', img: e.img, stk: e.name, at: new Date(t0).toISOString() }, null, 'Status: 대화 이모티콘');
  }
  const TALK_WAIT = 60000;
  let talkTimer = null;
  // 시온이 쓰는 중: 여기서 부른 것 (thinking) + Actions 가 대화 답을 쓰는 중 (다른 화면 · 나갈 때 부른 것도)
  function talkBusy() { return thinking || talkHide.size > 0 || !!(P && P.ai && P.ai.busy && P.ai.busy()); }
  setInterval(() => { if (openSheet !== 'talk') return; const b = talkBusy(); if (b !== talkBusy.was) { talkBusy.was = b; const nl = SHEETS.talk && SHEETS.talk.querySelector('.st-talk-list'); drawTalk(!!(nl && nl.scrollHeight - nl.scrollTop - nl.clientHeight < 80)); } }, 1200);   // 맨 아래 보던 중이면 ••• 까지
  function talkReplyLater() { clearTimeout(talkTimer); talkTimer = setTimeout(talkReplyNow, TALK_WAIT); }
  function talkReplyNow() {
    if (!talkTimer) return;
    clearTimeout(talkTimer); talkTimer = null;
    if (talkPend.size || talkFail.size) { talkSend.held = true; return; }   // 아직 안 들어간 말이 있으면 다 들어간 뒤에
    if (thinking) { askLater = '대화'; return; }   // 생각 중이면 끝나고 바로
    askSion('대화');
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && talkTimer) talkReplyNow(); });   // 1분 안에 나가면 나갈 때 바로
  window.addEventListener('pagehide', () => { if (talkTimer) talkReplyNow(); });

  /* ---------------- 상황 창 ---------------- */
  function chips(name, opts, cur) {
    return `<div class="hm-chips" data-k="${name}">${opts.map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${v === cur}">${esc(l)}</button>`).join('')}</div>`;
  }
  function drawSit() {
    const s = situation(), n = names(), map = Object.assign(defMap(), cfg.map || {});
    const meCur = s.ms.manual ? placeOf(cfg.me) : 'auto';
    const tail = s.ms.last ? ` (마지막: ${esc(s.ms.last.t)})` : '';
    const box = SHEETS.sit;
    box.innerHTML = `
      <div class="hm-row si"><span class="who si">${esc(short(n.si))}</span><div>${chips('si', [['home', '집'], ['out', '외출'], ['work', '출근']], s.si)}
        <p class="hm-why">출근 판단은 아직 없어서 직접 바꿔요. 기분: ${MOODS[mood()].ko}</p></div></div>
      <div class="hm-row"><span class="who mj">${esc(short(n.mj))}</span><div>${chips('me', [['auto', '자동']].concat(places().map(p => [p, p])), meCur)}
        <p class="hm-why">지금 ${esc(s.ms.place)} · 위치 목록은 왼쪽 아래 위치를 눌러 고쳐요. 숙면(캘린더·ATracker Sleep)이면 잠.</p></div></div>
      <div class="hm-row"><span>지금</span><div>${chips('mode', [['auto', '집에서'], ['together', '같이 외출'], ['sleep', '잠']], cfg.mode || 'auto')}
        <p class="hm-why">시간대: ${PH[s.ph]}${sun ? ` (해 뜸 ${hm(sun.rise)} · 해 짐 ${hm(sun.set)})` : ''}</p></div></div>
      <div class="hm-row"><span>방</span><div>${chips('byAct', [['on', '하는 일에 맞춰'], ['off', '상황별 배경대로']], cfg.byAct === false ? 'off' : 'on')}
        <p class="hm-why">숙면 → 침실, 공부·작업·독서 → 서재, etc.에 요리·밥 → 부엌 (집에 있을 때)</p></div></div>
      <p class="hm-h">상황별 배경</p>
      <div class="hm-map">${SITS.map(([k, l]) => `<label class="${k === s.key ? 'now' : ''}" for="hm-map-${k}">${esc(l)}${k === s.key ? ' · 지금' : ''}</label>
        <select id="hm-map-${k}" data-map="${k}">${BG.map(([v, nm]) => `<option value="${v}"${v === map[k] ? ' selected' : ''}>${esc(nm)}</option>`).join('')}</select>`).join('')}</div>

      <p class="hm-h">이름</p>
      <label class="hm-field"><span>시온 (고양이)</span><input class="hm-in" id="hm-n-si" value="${esc(n.si)}"></label>
      <label class="hm-field"><span>민정 (토끼)</span><input class="hm-in" id="hm-n-mj" value="${esc(n.mj)}"></label>
      <p class="hm-why" style="margin-top:12px">만졌을 때 대사 · 들어올 때 시간대 대사 · Status 대사 예시는 김민정 → BANG → Status 탭에서 고쳐요.</p>`;
    header(box, '상황');
    const bar = document.createElement('div');
    bar.className = 'st-dress-bar st-sit-bar';
    bar.innerHTML = `<span class="st-dirty">${sitDirty ? '저장 안 한 게 있어요' : ''}</span><button type="button" class="st-btn ghost" data-sitrevert>되돌리기</button><button type="button" class="st-btn main" data-sitsave>저장</button>`;
    box.querySelector('.hm-sheet-h').after(bar);
  }
  function sitSave() {
    staging = false; sitDirty = false;
    const keep = Object.assign({}, cfg); delete keep.look;
    if (P) P.set(keep, 'Status: 상황 저장'); else try { localStorage.setItem('mj-status-cfg', JSON.stringify(keep)); } catch (e) {}
    sitSnap = JSON.parse(JSON.stringify(cfg)); staging = true;
    say('', '상황을 저장했어요.', -1); drawSit();
  }
  function sitRevert() {
    if (!sitSnap || !sitDirty) return;
    Object.keys(cfg).forEach(k => delete cfg[k]); Object.assign(cfg, JSON.parse(JSON.stringify(sitSnap)));
    sitDirty = false; apply();
  }
  const SIT = SHEETS.sit;
  SIT.addEventListener('click', e => {
    if (e.target.closest('[data-sitsave]')) return sitSave();
    if (e.target.closest('[data-sitrevert]')) { sitRevert(); return drawSit(); }
    const b = e.target.closest('.hm-chips button'); if (!b) return;
    const k = b.closest('[data-k]').dataset.k, v = b.dataset.v;
    if (k === 'me') setCfg(v === 'auto' ? { me: undefined, meAt: undefined } : { me: v, meAt: new Date().toISOString() }, 'Status: 민정 ' + b.textContent);
    else if (k === 'si') setCfg({ si: v === 'out' || v === 'work' ? v : AU() ? 'home' : undefined }, 'Status: 시온 ' + b.textContent);
    else if (k === 'autoReact') setCfg({ autoReact: v === 'off' ? false : undefined }, 'Status: 자동 리액션 ' + b.textContent);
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
  const TIPS = ['시온을 꾹 누르면 지시사항·리액션을 고를 수 있어요.', '왼쪽 아래 민정을 누르면 위치를 바로 바꿔요.', '뒷벽 액자를 꾹 누르면 사진을 넣을 수 있어요.',
    '오래 안 오면 시온이 삐질지도 몰라요.', '토끼를 누르고 대사창을 누르면 대사를 고칠 수 있어요.', '꾸미기는 저장을 눌러야 저장돼요.'];
  function bootScreen() {
    const tip = $('#stLoadTip'), bar = $('#stLoadBar'), msg = $('#stLoadMsg');
    if (tip) tip.textContent = 'TIP · ' + pick(TIPS);
    const steps = ['문 여는 중…', '불 켜는 중…', short(names().si) + ' 깨우는 중…'];
    let k = 0; const iv = setInterval(() => { k++; const w = window.__bootWait;   // 시온 첫 대사 기다리는 동안은 천천히
      if (msg) msg.textContent = w && k > 2 ? short(names().si) + (k % 2 ? '이 생각하는 중…' : '이 할 말 고르는 중…') : steps[Math.min(k, steps.length - 1)];
      if (bar) bar.style.width = (w ? Math.min(94, 30 + 64 * (1 - Math.exp(-k / 40))) : Math.min(92, 30 + k * 28)) + '%'; }, 420);
    if (bar) requestAnimationFrame(() => { bar.style.width = '30%'; });
    return () => { clearInterval(iv); if (bar) bar.style.width = '100%'; requestAnimationFrame(() => { if (window.HOME_BOOT_DONE) window.HOME_BOOT_DONE(); }); };
  }
  window.__openTalk = () => { if (openSheet !== 'talk') showSheet('talk'); };
  // 대화 전용: 3D 방 · 시온 혼잣말 · 놀이는 안 돌리고 대화창만 (시온한테 물을 때 쓰는 날씨 · 일정은 받아 둠)
  function startTalk() {
    window.__bootWait = false;
    if (window.HOME_BOOT_DONE) window.HOME_BOOT_DONE();
    window.__openTalk();
    loadWeather(); loadCal();
    const sig = () => { const a = ai(); return [(a.sion || {}).at, (a.me || {}).at, (a.talk || []).length, JSON.stringify((a.talk || []).slice(-3))].join('|'); };
    let lastSig = sig();
    const fresh = () => { const now = sig(); if (now === lastSig) return; lastSig = now; if (openSheet === 'talk') drawTalk(true); };
    window.__stFresh = fresh;   // 부모(김민정)가 실시간으로 letters.json 을 새로 받으면 바로
    if (!LIVE) {
      const pull = async () => { if (!P || !P.ai || !P.ai.reload || thinking) return; try { await P.ai.reload(); } catch (e) { return; } fresh(); };
      document.addEventListener('visibilitychange', () => { if (!document.hidden) pull(); });
      setInterval(() => { if (!document.hidden) pull(); }, 60000);
    }
    setInterval(loadCal, 3 * 60000);
    setInterval(() => { if (!document.hidden && H) apply(); }, 60000);   // 알바 시작·끝 · 오가는 길 10분이 시간 따라 바뀜
    setInterval(loadWeather, 30 * 60000);
    (async () => {   // 대화 화면: 테마 · 기록 · 그림이 다 놓인 뒤 로딩 화면 걷기 (다시 그리는 모습이 안 보이게)
      const nap = ms => new Promise(r => setTimeout(r, ms)), t0 = Date.now();
      while (Date.now() - t0 < 5000 && (!SHEETS.talk || SHEETS.talk.classList.contains('th-wait') || !SHEETS.talk.querySelector('.st-talk-list'))) await nap(50);
      // 이모티콘 전부 · 최근 대화 사진을 로딩 화면 동안 미리 받아 둠 (들어가서 빈 그림 · ? 그림 없게)
      const want = [...new Set((P && P.emo ? P.emo().map(e => e.img) : []).concat((ai().talk || []).slice(-60).map(r => r.img)).filter(Boolean))];
      await Promise.race([Promise.all(want.map(p => talkPic(p).catch(() => ''))), nap(7000)]);
      if (openSheet === 'talk' && !(SHEETS.talk && SHEETS.talk.contains(document.activeElement))) drawTalk();
      try { await Promise.race([document.fonts.ready, nap(1500)]); } catch (e) {}
      const imgs = SHEETS.talk ? [...SHEETS.talk.querySelectorAll('img')].filter(i => i.getAttribute('src') && !i.complete) : [];
      await Promise.race([Promise.all(imgs.map(i => new Promise(r => { i.addEventListener('load', r, { once: true }); i.addEventListener('error', r, { once: true }); }))), nap(2500)]);
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      if (P && P.pageReady) P.pageReady();
    })();
  }
  function start() {
    // 오래간만이면(시온 상태 1시간 넘음) 시온 첫 대사가 나올 때까지 로딩 화면 → 배경 + 새 대사 한 번에 (대사 두 번 안 뜨게)
    const sio0 = ai().sion || {}, s0 = situation();
    const needAI = !!(s0.inSi && P && P.ai && P.ai.hasToken() && !(sio0.at && Date.now() - Date.parse(sio0.at) < 3600000));
    window.__bootWait = needAI;
    const done = bootScreen();
    if (!cfg.seen || Date.now() - Date.parse(cfg.seen) > 30 * 60000) setCfg({ seen: new Date().toISOString() }, 'Status: 들어옴');
    apply(true);
    if (!needAI) { setTimeout(done, 1500); say(...openLine(situation(), true)); }      // 들어오자마자: 시간대 대사 → 최근 시온 대사 → 기본
    else {
      let fin = false; const finish = () => { if (fin) return; fin = true; window.__bootWait = false; done(); };
      setTimeout(() => { if (!fin) { say(...openLine(situation(), true)); finish(); } }, 150000);   // 너무 오래 걸리면 그냥 들어감
      askSion('시온 상태', null, true).then(ok => { if (!ok) say(...openLine(situation(), true)); finish(); });
    }
    applyWide();
    mjBlinkLoop();
    if (window.__lookMigrated && P && P.look && !TALK_ONLY) { setCfg({ lookV: 6 }, 'Status: 화질 480p · 시온 모습 되돌림'); P.look(lookOf()); }
    lastMoodAt = (ai().sion || {}).at || '';
    Promise.all([loadWeather(), loadCal()]).then(() => {
      apply();
      const s = situation(), sio = ai().sion || {};
      if (!needAI && s.inSi && P && P.ai && P.ai.hasToken() && !(sio.at && Date.now() - Date.parse(sio.at) < 3600000)) askSion('시온 상태');
    });
    idleT = setTimeout(idleLoop, 20000);
    if (ABSENT) setTimeout(() => react(SI, '한숨'), 1900);
    // 마이홈 등 다른 데서 바뀐 것(시온 새 대사 · 민정 하는 일 · 대화)은 돌아올 때·1분마다 다시 받아서 바로 반영
    const sig = () => { const a = ai(); return [(a.sion || {}).at, (a.me || {}).at, (a.talk || []).length].join('|'); };
    let lastSig = sig();
    const pull = async () => {
      if (!P || !P.ai || !P.ai.reload || thinking) return;
      try { await P.ai.reload(); } catch (e) { return; }
      const now = sig(); if (now === lastSig) return;
      const before = lastSig.split('|')[0]; lastSig = now;
      const sio = ai().sion || {};
      apply(); onNewSion();
      if (sio.at && sio.at !== before && sio.line) say(names().si, sio.line, SI);
      if (openSheet === 'talk') drawTalk(true);
    };
    // 부모(김민정)가 실시간으로 letters.json 을 새로 받으면 여기도 바로 (다시 받지 않고 받은 걸로)
    window.__stFresh = () => {
      const now = sig(); if (now === lastSig) { apply(); if (openSheet === 'talk') drawTalk(); return; }
      const before = lastSig.split('|')[0]; lastSig = now;
      const sio = ai().sion || {};
      apply(); onNewSion();
      if (sio.at && sio.at !== before && sio.line) say(names().si, sio.line, SI);
      if (openSheet === 'talk') drawTalk(true);
    };
    if (!LIVE) {
      document.addEventListener('visibilitychange', () => { if (!document.hidden) pull(); });
      setInterval(() => { if (!document.hidden) pull(); }, 60000);
    }
    setInterval(() => { const s2 = situation(), sio = ai().sion || {}; if (!document.hidden && s2.inSi && !thinking && !(sio.at && Date.now() - Date.parse(sio.at) < 3600000)) askSion('시온 상태'); }, 10 * 60000);
    setInterval(() => apply(), 60000);
    setInterval(() => loadCal().then(() => apply()), 3 * 60000);
    setInterval(() => loadWeather().then(() => drawTop()), 30 * 60000);
    setInterval(placeDialog, 1500);
  }
  if (TALK_ONLY) startTalk();
  else if (H) start();
  else { if (window.HOME_BOOT_DONE) window.HOME_BOOT_DONE(); drawTop(); say('', '3D 화면을 켜지 못했어요. 닫았다가 다시 열어 주세요.', -1); }
})();

/* 버튼 누르면: 포인트색이 살짝 비쳤다가 돌아옴 (눌렸다는 표시) */
document.addEventListener('pointerdown', e => {
  const b = e.target.closest && e.target.closest('button, [role="button"]');
  if (!b || b.disabled) return;
  b.classList.remove('tapflash', 'tapback'); void b.offsetWidth; b.classList.add('tapflash');
  clearTimeout(b._tf); b._tf = setTimeout(() => { b.classList.add('tapback'); b.classList.remove('tapflash'); setTimeout(() => b.classList.remove('tapback'), 320); }, 180);
}, true);

/* 이모티콘 크기: 메시지 → 채팅방 설정 → 이모티콘 크기 (같은 기기 저장값) */
(() => { const ap = () => { let v = 150; try { const B = parent !== window && parent.__mjStatus; v = (B && B.stkW && B.stkW()) || +localStorage.getItem('stk_w') || 150; } catch (e) {} document.documentElement.style.setProperty('--stk-w', Math.max(90, Math.min(220, v)) + 'px'); }; ap(); setTimeout(ap, 2500); setTimeout(ap, 8000); addEventListener('storage', e => { if (e.key === 'stk_w') ap(); }); document.addEventListener('visibilitychange', ap); })();

/* 대화 → 채팅방 설정 → 이모티콘 크기: 밀면 바로 보이고, 손 떼면 저장 (메시지와 같은 값) */

