/* + 시트 (메시지 · 대화 공통) — 카톡 + 처럼 기능 여러 개, 모양은 토끼굴(흰 바탕 · 얇은 선 · 블랙 앤 화이트)
 * PlusSheet.open({ doc, hide: ['call'], onPick: (k, value) => … })
 *   k: camera · photo · call → 바로 (value 없음) / gift · money · map · music · cal → 시트 안에서 한 줄 입력 → value
 * PlusSheet.card(card, mine) → 카드 말풍선 HTML · PlusSheet.of(text) → '(송금: 5만원)' 같은 글자에서 카드 { k, t }
 * PlusSheet.css(doc) → 그 문서에 모양 넣기 (Status 는 iframe 이라 그 문서에)
 */
(function () {
    if (window.PlusSheet) return;
    const I = p => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
    const ICON = {
        camera: I('<path d="M4 8h3l1.5-2h7L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
        photo: I('<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9.5" r="1.5"/><path d="m5 18 5-5 3 3 2-2 4 4"/>'),
        call: I('<path d="M6.5 4h3l1.5 4-2 1.3a11 11 0 0 0 5.7 5.7L16 13l4 1.5v3A2 2 0 0 1 17.8 19 15 15 0 0 1 5 6.2 2 2 0 0 1 6.5 4z"/>'),
        gift: I('<rect x="4" y="9" width="16" height="11" rx="1.5"/><path d="M3 9h18M12 9v11M12 9S10.5 4 8 5s.5 4 4 4zm0 0s1.5-5 4-4-.5 4-4 4z"/>'),
        money: I('<circle cx="12" cy="12" r="8.5"/><path d="m8 8.5 1.6 7 2.4-6 2.4 6 1.6-7M7.5 12h9"/>'),
        map: I('<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>'),
        music: I('<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>'),
        cal: I('<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4m-6.5 8 2.5 2 4.5-4.5"/>'),
        back: I('<path d="m15 5-7 7 7 7"/>')
    };
    // [k, 이름, 글자 꼴 이름 (시온이 읽는 괄호 말), 입력칸 안내, 묶음]
    const ITEMS = [
        ['call', '통화', '', '', 1], ['gift', '선물하기', '선물', '무엇을 보낼까요? (예: 딸기 케이크)', 1], ['money', '송금', '송금', '얼마 보낼까요?', 1],
        ['map', '위치', '위치', '어디를 보낼까요? (예: 성수동 카페)', 2], ['music', '뮤직', '노래', '어떤 노래? (예: 제목 - 가수)', 2], ['cal', '일정', '일정', '어떤 일정? (예: 토요일 7시 영화)', 2]
    ];
    const NAME = Object.fromEntries(ITEMS.filter(x => x[2]).map(x => [x[0], x[2]]));
    const KIND = Object.fromEntries(ITEMS.filter(x => x[2]).map(x => [x[2], x[0]]));
    const SUB = { gift: '선물이 도착했어요', money: '송금', map: '위치 공유', music: '같이 듣고 싶은 노래', cal: '일정 공유' };
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const won = v => { const n = Number(String(v).replace(/[^\d]/g, '')); return n ? n.toLocaleString('ko-KR') + '원' : ''; };

    const CSS = `
.ps-bg { position: fixed; inset: 0; z-index: 2147483000; background: rgba(20, 20, 22, 0); transition: background .32s ease; -webkit-tap-highlight-color: transparent; }
.ps-bg.on { background: rgba(20, 20, 22, .32); }
.ps { --ps-bg: #fff; --ps-ink: #1d1d1f; --ps-sub: #8b939b; --ps-line: #edeff3; --ps-soft: #f8f8f8;
  position: fixed; left: 0; right: 0; bottom: 0; margin: 0 auto; max-width: 520px; box-sizing: border-box; padding: 8px 0 calc(14px + env(safe-area-inset-bottom));
  background: var(--ps-bg); color: var(--ps-ink); border-radius: 18px 18px 0 0; box-shadow: 0 -10px 30px rgba(30, 28, 36, .08);
  font-family: Inter, 'Pretendard Variable', Pretendard, -apple-system, 'Apple SD Gothic Neo', sans-serif; letter-spacing: -.01em;
  transform: translateY(100%); transition: transform .42s cubic-bezier(.32, .72, 0, 1), bottom .25s ease; will-change: transform; touch-action: none; }
.ps-bg.on .ps { transform: translateY(0); }
.ps-bg.out .ps { transition-duration: .28s; transition-timing-function: cubic-bezier(.4, 0, 1, 1); }
.ps.drag { transition: none; }
.ps.dark { --ps-bg: #1d1d1f; --ps-ink: #f5f5f5; --ps-sub: #9a9a9a; --ps-line: #333; --ps-soft: #2a2a2a; }
.ps-grab { display: block; width: 36px; height: 4px; margin: 2px auto 12px; border-radius: 99px; background: var(--ps-line); }
.ps-view { transition: opacity .22s ease, transform .3s cubic-bezier(.23, 1, .32, 1); }
.ps-view.hide { opacity: 0; transform: translateX(-14px); }
.ps-view.from { opacity: 0; transform: translateX(14px); }
.ps-tiles { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; padding: 0 16px 12px; }
.ps-tile { display: flex; flex-direction: column; align-items: flex-start; justify-content: space-between; gap: 18px; height: 92px; padding: 14px; box-sizing: border-box; border: 1px solid var(--ps-line); border-radius: 12px; background: var(--ps-bg); color: var(--ps-ink); font: inherit; font-size: 14px; font-weight: 600; cursor: pointer; transition: transform .2s cubic-bezier(.23, 1, .32, 1), background .2s; }
.ps-tile.ink { background: var(--ps-ink); color: var(--ps-bg); border-color: var(--ps-ink); }
.ps-tile:active, .ps-row:active { transform: scale(.97); }
.ps-sec { padding: 6px 0; border-top: 1px solid var(--ps-line); }
.ps-row { display: flex; align-items: center; gap: 14px; width: 100%; padding: 9px 20px; border: 0; background: none; color: var(--ps-ink); font: inherit; font-size: 15px; text-align: left; cursor: pointer; transition: background .15s, transform .2s cubic-bezier(.23, 1, .32, 1); }
.ps-row:hover { background: var(--ps-soft); }
.ps-ic { flex: none; display: grid; place-items: center; width: 36px; height: 36px; border-radius: 10px; border: 1px solid var(--ps-line); background: var(--ps-bg); color: var(--ps-ink); }
.ps-row:active .ps-ic { background: var(--ps-ink); color: var(--ps-bg); border-color: var(--ps-ink); }
.ps-ask { padding: 0 16px 4px; }
.ps-head { display: flex; align-items: center; gap: 6px; margin: 0 0 14px -6px; font-size: 16px; font-weight: 700; }
.ps-head button { display: grid; place-items: center; width: 34px; height: 34px; border: 0; border-radius: 50%; background: none; color: var(--ps-ink); cursor: pointer; }
.ps-field { display: flex; align-items: center; gap: 8px; padding: 4px 4px 4px 14px; border: 1px solid var(--ps-line); border-radius: 12px; background: var(--ps-soft); transition: border-color .2s; }
.ps-field:focus-within { border-color: var(--ps-ink); }
.ps-field input { flex: 1; min-width: 0; height: 40px; border: 0; outline: 0; background: none; color: var(--ps-ink); font: inherit; font-size: 16px; }
.ps-field b { font-size: 15px; color: var(--ps-sub); font-weight: 500; }
.ps-chips { display: flex; flex-wrap: wrap; gap: 6px; margin: 10px 0 0; }
.ps-chips button { padding: 6px 12px; border: 1px solid var(--ps-line); border-radius: 99px; background: var(--ps-bg); color: var(--ps-ink); font: inherit; font-size: 13px; cursor: pointer; }
.ps-send { display: block; width: 100%; height: 46px; margin: 14px 0 0; border: 0; border-radius: 12px; background: var(--ps-ink); color: var(--ps-bg); font: inherit; font-size: 15px; font-weight: 600; cursor: pointer; transition: opacity .2s, transform .2s cubic-bezier(.23, 1, .32, 1); }
.ps-send:disabled { opacity: .25; }
.ps-send:active { transform: scale(.98); }
/* 카드 말풍선 (메시지 · 대화) */
.ps-card { display: flex; flex-direction: column; width: 210px; max-width: 100%; overflow: hidden; border: 1px solid #e6e6e9; border-radius: 14px; background: #fff; color: #1d1d1f; text-align: left; line-height: 1.35; text-shadow: none;
  font-family: Inter, 'Pretendard Variable', Pretendard, -apple-system, sans-serif; letter-spacing: -.01em; }
.ps-card-top { display: flex; align-items: center; gap: 10px; padding: 14px 14px 12px; }
.ps-card-top .ps-ic { width: 34px; height: 34px; border: 0; border-radius: 50%; background: #1d1d1f; color: #fff; }
.ps-card-top .ps-ic svg { width: 18px; height: 18px; }
.ps-card-top div { min-width: 0; display: flex; flex-direction: column; }
.ps-card-top small { font-size: 11.5px; color: #8b939b; }
.ps-card-top b { font-size: 15px; font-weight: 700; overflow-wrap: anywhere; }
.ps-card.money .ps-card-top b { font-size: 18px; }
.ps-card-foot { padding: 8px 14px; border-top: 1px solid #f0f0f2; font-size: 11px; color: #8b939b; }
.ps-card.mine { background: #1d1d1f; color: #fff; border-color: #1d1d1f; }
.ps-card.mine .ps-card-top .ps-ic { background: #fff; color: #1d1d1f; }
.ps-card.mine .ps-card-foot { border-color: #333; }
@media (prefers-reduced-motion: reduce) { .ps, .ps-bg, .ps-view { transition: none !important; } }
`;
    function css(doc) {
        doc = doc || document;
        if (doc.getElementById('ps-css')) return;
        const st = doc.createElement('style'); st.id = 'ps-css'; st.textContent = CSS; doc.head.appendChild(st);
    }
    // '(송금: 50,000원)' → { k: 'money', t: '50,000원' } (시온이 글자로 보내도 카드로)
    const RE = new RegExp('^\\s*\\(\\s*(' + Object.keys(KIND).join('|') + ')\\s*[:：]\\s*([^()]{1,80}?)\\s*\\)\\s*$');
    function of(text) { const m = RE.exec(String(text || '')); return m ? { k: KIND[m[1]], t: m[2] } : null; }
    const text = c => `(${NAME[c.k]}: ${c.t})`;
    function card(c, mine) {
        if (!c || !NAME[c.k]) return '';
        const foot = { gift: mine ? '선물을 보냈어요' : '선물 받기', money: mine ? '보냈어요' : '받기', map: '지도에서 보기', music: '♪', cal: '캘린더' }[c.k];
        return `<div class="ps-card ${c.k}${mine ? ' mine' : ''}"><div class="ps-card-top"><span class="ps-ic">${ICON[c.k]}</span><div><small>${SUB[c.k]}</small><b>${esc(c.t)}</b></div></div><div class="ps-card-foot">${foot}</div></div>`;
    }

    function open(o) {
        o = o || {};
        const doc = o.doc || document, win = doc.defaultView || window;
        css(doc);
        const old = doc.querySelector('.ps-bg'); if (old) old.remove();
        const hide = new Set(o.hide || []);
        const items = ITEMS.filter(x => !hide.has(x[0]));
        const bg = doc.createElement('div'); bg.className = 'ps-bg';
        const dark = o.dark != null ? o.dark : doc.documentElement.classList.contains('theme-dark');
        const row = x => `<button type="button" class="ps-row" data-k="${x[0]}"><span class="ps-ic">${ICON[x[0]]}</span><span>${x[1]}</span></button>`;
        const menu = `<div class="ps-view"><div class="ps-tiles"><button type="button" class="ps-tile ink" data-k="camera">${ICON.camera}<span>카메라</span></button><button type="button" class="ps-tile" data-k="photo">${ICON.photo}<span>앨범</span></button></div>
            ${[1, 2].map(s => items.filter(x => x[4] === s)).filter(l => l.length).map(l => `<div class="ps-sec">${l.map(row).join('')}</div>`).join('')}</div>`;
        bg.innerHTML = `<div class="ps${dark ? ' dark' : ''}" role="dialog" aria-label="더보기"><span class="ps-grab"></span>${menu}</div>`;
        doc.body.appendChild(bg);
        const sheet = bg.querySelector('.ps');
        void bg.offsetWidth; bg.classList.add('on');
        let done = false;
        const close = then => {
            if (done) return; done = true;
            const a = doc.activeElement; if (a && a.blur && sheet.contains(a)) a.blur();
            bg.classList.add('out'); bg.classList.remove('on'); sheet.style.transform = '';
            setTimeout(() => { bg.remove(); vv && vv.removeEventListener('resize', lift); if (then) then(); }, 280);
        };
        // 키보드가 올라오면 시트도 같이 (아이폰)
        const vv = win.visualViewport;
        const lift = () => { sheet.style.bottom = Math.max(0, win.innerHeight - vv.height - vv.offsetTop) + 'px'; };
        if (vv) vv.addEventListener('resize', lift);
        // 두 번째 화면: 한 줄 입력
        function ask(x) {
            const v0 = sheet.querySelector('.ps-view'), h0 = sheet.offsetHeight;
            v0.classList.add('hide');
            setTimeout(() => {
                const money = x[0] === 'money';
                v0.outerHTML = `<div class="ps-view ps-ask from"><div class="ps-head"><button type="button" data-back aria-label="뒤로">${ICON.back}</button>${x[1]}</div>
                    <label class="ps-field"><input ${money ? 'inputmode="numeric" ' : ''}enterkeyhint="send" autocomplete="off" maxlength="${money ? 13 : 60}" placeholder="${esc(x[3])}">${money ? '<b>원</b>' : ''}</label>
                    ${money ? '<div class="ps-chips">' + [10000, 50000, 100000, 1000000].map(n => `<button type="button" data-add="${n}">+${n >= 10000 ? n / 10000 + '만' : n}</button>`).join('') + '</div>' : ''}
                    <button type="button" class="ps-send" disabled>보내기</button></div>`;
                const v = sheet.querySelector('.ps-view'), inp = v.querySelector('input'), send = v.querySelector('.ps-send');
                // 높이도 부드럽게
                const h1 = sheet.offsetHeight; sheet.animate([{ height: h0 + 'px' }, { height: h1 + 'px' }], { duration: 300, easing: 'cubic-bezier(.32,.72,0,1)' });
                requestAnimationFrame(() => v.classList.remove('from'));
                const val = () => money ? won(inp.value) : inp.value.trim();
                const sync = () => { if (money) { const n = inp.value.replace(/[^\d]/g, ''); inp.value = n ? Number(n).toLocaleString('ko-KR') : ''; } send.disabled = !val(); };
                inp.addEventListener('input', sync);
                inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && val()) { e.preventDefault(); go(); } });
                v.addEventListener('click', e => {
                    const a = e.target.closest('[data-add]');
                    if (a) { inp.value = String(Number(inp.value.replace(/[^\d]/g, '') || 0) + Number(a.dataset.add)); sync(); inp.focus(); }
                    if (e.target.closest('[data-back]')) { const keep = o; close(() => open(keep)); }
                });
                const go = () => { const t = val(); if (!t) return; const c = { k: x[0], t }; close(() => o.onPick && o.onPick(x[0], c)); };
                send.addEventListener('click', go);
                setTimeout(() => inp.focus(), 60);
            }, 180);
        }
        bg.addEventListener('click', e => {
            if (e.target === bg) return close();
            const b = e.target.closest('[data-k]'); if (!b || !bg.contains(b)) return;
            const x = ITEMS.find(i => i[0] === b.dataset.k);
            if (x && x[3]) return ask(x);
            close(() => o.onPick && o.onPick(b.dataset.k));
        });
        // 손잡이 · 위쪽을 끌어내리면 닫기
        let y0 = null, dy = 0;
        sheet.addEventListener('touchstart', e => { if (e.target.closest('input, .ps-chips')) return; y0 = e.touches[0].clientY; dy = 0; }, { passive: true });
        sheet.addEventListener('touchmove', e => { if (y0 == null) return; dy = Math.max(0, e.touches[0].clientY - y0); if (dy > 4) { sheet.classList.add('drag'); sheet.style.transform = `translateY(${dy}px)`; } }, { passive: true });
        sheet.addEventListener('touchend', () => {
            if (y0 == null) return; y0 = null; sheet.classList.remove('drag');
            if (dy > 80) close(); else sheet.style.transform = '';
        });
        win.addEventListener('keydown', function k(e) { if (e.key === 'Escape') { win.removeEventListener('keydown', k); close(); } });
        return { close };
    }
    window.PlusSheet = { open, card, of, text, css, ICON };
})();
