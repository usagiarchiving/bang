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
        back: I('<path d="m15 5-7 7 7 7"/>'),
        text: I('<path d="M6 4h9l3 3v13H6z"/><path d="M9 10h6M9 13.5h6M9 17h4"/>'),
        link: I('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
        movie: I('<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M3.5 9h17M8 5l-1.5 4M13 5l-1.5 4M18 5l-1.5 4"/>'),
        book: I('<path d="M5 4.5h10.5A3.5 3.5 0 0 1 19 8v11.5H8.5A3.5 3.5 0 0 1 5 16z"/><path d="M5 16a3 3 0 0 1 3-3h11"/>'),
        vote: I('<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8 12 2.5 2.5L16 9"/>'),
        here: I('<path d="M20 4 4 11l7 2 2 7z"/>'),
        search: I('<circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5"/>'),
        play: '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>',
        pause: '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M7 5h3.5v14H7zm6.5 0H17v14h-3.5z"/></svg>'
    };
    // [k, 이름, 글자 꼴 이름 (시온이 읽는 괄호 말), 입력칸 안내, 묶음]
    const ITEMS = [
        ['call', '통화', '', '', 1], ['gift', '선물하기', '선물', '무엇을 보낼까요? (예: 딸기 케이크)', 1], ['money', '송금', '송금', '얼마 보낼까요?', 1],
        ['text', '글', '글', '다른 사람이 쓴 글을 붙여 넣어요', 2], ['link', '링크', '링크', '주소 (https://…)', 2],
        ['music', '노래', '노래', '노래 제목이나 가수', 3], ['movie', '영화 · 드라마', '영화', '영화나 드라마 제목', 3], ['book', '책', '책', '책 제목이나 작가', 3],
        ['map', '위치', '위치', '장소 · 주소 (예: 성수동 카페)', 4], ['cal', '일정', '일정', '어떤 일정? (예: 토요일 7시 영화)', 4], ['vote', '투표', '투표', '무엇을 물어볼까요?', 4]
    ];
    const NAME = Object.fromEntries(ITEMS.filter(x => x[2]).map(x => [x[0], x[2]]));
    const KIND = Object.assign(Object.fromEntries(ITEMS.filter(x => x[2]).map(x => [x[2], x[0]])), { 드라마: 'movie' });
    const SEARCH = { music: 1, movie: 1, book: 1, map: 1 };   // 쳐서 찾고 골라서 보내는 것
    const CFG = { tmdb: '' };
    const SUB = { gift: '선물이 도착했어요', money: '송금', map: '위치 공유', cal: '일정 공유' };
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const won = v => { const n = Number(String(v).replace(/[^\d]/g, '')); return n ? n.toLocaleString('ko-KR') + '원' : ''; };

    const CSS = `
.ps-bg { position: fixed; inset: 0; z-index: 2147483000; background: rgba(20, 20, 22, 0); transition: background .32s ease; -webkit-tap-highlight-color: transparent; }
.ps-bg.on { background: rgba(20, 20, 22, .32); }
.ps { --ps-bg: #fff; --ps-panel: #f6f6f7; --ps-ink: #1d1d1f; --ps-sub: #8e8e93; --ps-line: rgba(0, 0, 0, .06); --ps-soft: #f2f2f4; --ps-sh: 0 1px 2px rgba(0, 0, 0, .04), 0 8px 24px rgba(0, 0, 0, .05);
  position: fixed; left: 50%; top: 50%; width: min(300px, calc(100% - 40px)); max-height: 82vh; overflow-y: auto; scrollbar-width: none; box-sizing: border-box; padding: 12px 0 4px;
  background: var(--ps-panel); color: var(--ps-ink); border-radius: 22px; box-shadow: 0 18px 50px rgba(0, 0, 0, .18);
  font-family: 'Pretendard Variable', Pretendard, -apple-system, 'Apple SD Gothic Neo', sans-serif; letter-spacing: -.01em;
  opacity: 0; transform: translate(-50%, -50%) scale(.94); transition: transform .3s cubic-bezier(.32, .72, 0, 1), opacity .2s ease, top .25s ease; will-change: transform; }
.ps-bg.on .ps { opacity: 1; transform: translate(-50%, -50%); }
.ps-bg.out .ps { transition-duration: .18s; transition-timing-function: ease-in; }
.ps::-webkit-scrollbar { display: none; }
html body .ps-bg .ps, html body .ps-bg .ps :not(svg):not(path):not(circle):not(rect), html body .ps-slash, html body .ps-slash :not(svg):not(path):not(circle):not(rect) { font-family: 'Pretendard Variable', Pretendard, -apple-system, 'Apple SD Gothic Neo', sans-serif !important; }
.ps.drag { transition: none; }
.ps.dark { --ps-bg: #232325; --ps-panel: #161617; --ps-ink: #f5f5f5; --ps-sub: #9a9a9e; --ps-line: rgba(255, 255, 255, .08); --ps-soft: #2c2c2e; --ps-sh: none; }
.ps-grab { display: none; width: 36px; height: 4px; margin: 2px auto 14px; border-radius: 99px; background: rgba(0, 0, 0, .12); }
.ps-view { transition: opacity .22s ease, transform .3s cubic-bezier(.23, 1, .32, 1); }
.ps-view.hide { opacity: 0; transform: translateX(-14px); }
.ps-view.from { opacity: 0; transform: translateX(14px); }
.ps-tiles { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; padding: 0 12px 8px; }
.ps button, .ps input, .ps textarea { font-family: inherit; }
.ps-tile svg { width: 15px; height: 15px; }
.ps-row .ps-ic svg { width: 14px; height: 14px; }
.ps-tile { display: flex; flex-direction: column; align-items: flex-start; justify-content: space-between; gap: 8px; height: 54px; padding: 9px 11px; box-sizing: border-box; border: 0; border-radius: 15px; box-shadow: var(--ps-sh); background: var(--ps-bg); color: var(--ps-ink); font: inherit; font-size: 11.5px; font-weight: 600; cursor: pointer; transition: transform .2s cubic-bezier(.23, 1, .32, 1), background .2s; }
.ps-tile.ink { background: var(--ps-ink); color: var(--ps-bg); border-color: var(--ps-ink); }
.ps-tile:active, .ps-row:active, .ps-hit:active, .ps-opt:active, .ps-addo:active { transform: scale(.97); }
.ps-sec { margin: 0 12px 7px; padding: 2px 0; border-radius: 15px; background: var(--ps-bg); box-shadow: var(--ps-sh); }
.ps-row { display: flex; align-items: center; gap: 9px; width: 100%; padding: 4px 11px; border: 0; background: none; color: var(--ps-ink); font: inherit; font-size: 11.5px; text-align: left; cursor: pointer; transition: background .15s, transform .2s cubic-bezier(.23, 1, .32, 1); }
.ps-row:hover { background: var(--ps-soft); }
.ps-ic { flex: none; display: grid; place-items: center; width: 23px; height: 23px; border-radius: 7px; border: 0; background: var(--ps-soft); color: var(--ps-ink); }
.ps-row:active .ps-ic { background: var(--ps-ink); color: var(--ps-bg); border-color: var(--ps-ink); }
.ps-ask { padding: 0 14px 8px; }
.ps-head { display: flex; align-items: center; gap: 6px; margin: 0 0 10px -6px; font-size: 13px; font-weight: 700; }
.ps-head button { display: grid; place-items: center; width: 34px; height: 34px; border: 0; border-radius: 50%; background: none; color: var(--ps-ink); cursor: pointer; }
.ps-field { display: flex; align-items: center; gap: 8px; padding: 3px 6px 3px 18px; border: 1px solid var(--ps-line); border-radius: 999px; background: var(--ps-bg); box-shadow: var(--ps-sh); transition: border-color .2s; }
.ps-field:focus-within { border-color: var(--ps-ink); }
.ps-field input, .ps-field textarea { flex: 1; min-width: 0; height: 36px; border: 0; outline: 0; background: none; color: var(--ps-ink); font: inherit; font-size: 16px; }
.ps-field.area { padding: 10px 12px 10px 16px; border-radius: 22px; }
.ps-field.area textarea { height: auto; min-height: 120px; max-height: 40vh; resize: none; line-height: 1.5; }
.ps-field.small { margin-top: 8px; }
.ps-res { max-height: 42vh; overflow-y: auto; margin: 8px -6px 0; -webkit-overflow-scrolling: touch; }
.ps-hint { margin: 14px 6px; font-size: 12.5px; color: var(--ps-sub); text-align: center; }
.ps-hit { display: flex; align-items: center; gap: 10px; width: 100%; padding: 6px; border: 0; border-radius: 10px; background: none; color: var(--ps-ink); font: inherit; text-align: left; cursor: pointer; transition: background .15s; }
.ps-hit:hover, .ps-hit:active { background: var(--ps-soft); }
.ps-hit img { flex: none; width: 44px; height: 44px; border-radius: 6px; object-fit: cover; background: var(--ps-soft); }
.ps-hit span { min-width: 0; display: flex; flex-direction: column; }
.ps-hit b, .ps-hit small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ps-hit b { font-size: 13.5px; font-weight: 600; }
.ps-hit small { font-size: 11.5px; color: var(--ps-sub); }
.ps-field b { font-size: 15px; color: var(--ps-sub); font-weight: 500; }
.ps-chips { display: flex; flex-wrap: wrap; gap: 6px; margin: 10px 0 0; }
.ps-chips button { padding: 6px 12px; border: 1px solid var(--ps-line); border-radius: 99px; background: var(--ps-bg); color: var(--ps-ink); font: inherit; font-size: 13px; cursor: pointer; }
.ps-send { display: block; width: 100%; height: 40px; margin: 12px 0 0; font-size: 13px !important; border: 0; border-radius: 999px; background: var(--ps-ink); color: var(--ps-bg); font: inherit; font-size: 15px; font-weight: 600; cursor: pointer; transition: opacity .2s, transform .2s cubic-bezier(.23, 1, .32, 1); }
.ps-send:disabled { opacity: .25; }
.ps-send:active { transform: scale(.98); }
/* 카드 말풍선 (메시지 · 대화) */
.ps-slash { position: fixed; z-index: 100000; width: 220px; overflow-y: auto; padding: 5px; border-radius: 18px; scrollbar-width: none; font-family: 'Pretendard Variable', Pretendard, -apple-system, sans-serif; color: #111; background: rgba(250, 250, 252, .72); backdrop-filter: blur(22px) saturate(1.8); -webkit-backdrop-filter: blur(22px) saturate(1.8); box-shadow: inset 0 1px 0 rgba(255, 255, 255, .8), inset 0 0 0 1px rgba(255, 255, 255, .45), 0 0 0 1px rgba(0, 0, 0, .05), 0 14px 36px -10px rgba(0, 0, 0, .25); transform-origin: 22px 100%; opacity: 0; transform: scale(.6, .3); filter: blur(4px); transition: opacity .2s ease, transform .38s cubic-bezier(.32, .72, 0, 1), filter .25s ease; }
.ps-slash.on { opacity: 1; transform: none; filter: none; }
.ps-slash.out { opacity: 0; transform: scale(.7, .4); filter: blur(3px); transition-duration: .16s; }
.ps-slash::-webkit-scrollbar { display: none; }
.ps-slash button { appearance: none; display: flex; align-items: center; gap: 9px; width: 100%; height: 34px; padding: 0 10px 0 6px; border: 0; border-radius: 12px; background: none; color: inherit; font: inherit; font-size: 12.5px; text-align: left; cursor: pointer; -webkit-tap-highlight-color: transparent; }
.ps-slash button:hover, .ps-slash button:active { background: rgba(0, 0, 0, .06); }
.ps-slash .ps-ic { width: 24px; height: 24px; display: grid; place-items: center; border-radius: 50%; }
.ps-slash .ps-ic svg { width: 16px; height: 16px; }
.ps-slash button > span:nth-child(2) { flex: 1; }
.ps-slash small { font-size: 10.5px; color: rgba(0, 0, 0, .38); }
.theme-dark .ps-slash { color: #f4f4f5; background: rgba(34, 34, 38, .72); box-shadow: inset 0 1px 0 rgba(255, 255, 255, .1), 0 0 0 1px rgba(255, 255, 255, .06), 0 14px 36px -10px rgba(0, 0, 0, .6); }
.theme-dark .ps-slash small { color: rgba(255, 255, 255, .4); }
.ps-card { display: flex; flex-direction: column; width: 210px; max-width: 100%; overflow: hidden; border: 1px solid rgba(0, 0, 0, .05); border-radius: 20px; box-shadow: 0 1px 2px rgba(0, 0, 0, .04), 0 6px 18px rgba(0, 0, 0, .05); background: #fff; color: #1d1d1f; text-align: left; line-height: 1.35; text-shadow: none;
  font-family: Inter, 'Pretendard Variable', Pretendard, -apple-system, sans-serif; letter-spacing: -.01em; }
.ps-card-top { display: flex; align-items: center; gap: 10px; padding: 14px 14px 12px; }
.ps-card-top .ps-ic { width: 34px; height: 34px; border: 0; border-radius: 50%; background: #1d1d1f; color: #fff; }
.ps-card-top .ps-ic svg { width: 18px; height: 18px; }
.ps-card-top div { min-width: 0; display: flex; flex-direction: column; }
.ps-card-top small { font-size: 11.5px; color: #8b939b; }
.ps-card-top b { font-size: 15px; font-weight: 700; overflow-wrap: anywhere; }
.ps-card.money .ps-card-top b { font-size: 18px; }
.ps-card-foot { padding: 8px 14px; border-top: 1px solid #f0f0f2; font-size: 11px; color: #8b939b; }
.ps-take { display: flex; gap: 6px; }
.ps-take button { flex: 1; appearance: none; border: 0; border-radius: 8px; padding: 7px 0; font: inherit; font-size: 12px; font-weight: 700; cursor: pointer; background: #f4f4f6; color: #555; }
.ps-take button[data-v=ok] { background: #fee500; color: #3a1d1d; }
.ps-card.mine { background: #1d1d1f; color: #fff; border-color: #1d1d1f; }
.ps-card.mine .ps-card-top .ps-ic { background: #fff; color: #1d1d1f; }
.ps-card.mine .ps-card-foot { border-color: #333; }
/* 글 (다른 사람이 쓴 글): 몇 줄까지만 · 더보기 */
.ps-card.text { width: 230px; padding: 12px 14px 10px; font-size: 12.5px; line-height: 1.55; }
.ps-txt { white-space: pre-wrap; overflow-wrap: anywhere; }
.ps-card.text.long:not(.open) .ps-txt { display: -webkit-box; -webkit-line-clamp: 6; -webkit-box-orient: vertical; overflow: hidden; }
.ps-src { display: block; margin-top: 6px; font-size: 11px; opacity: .6; }
.ps-more { display: block; margin: 6px 0 0 auto; padding: 0; border: 0; background: none; color: inherit; font: inherit; font-size: 11.5px; font-weight: 600; opacity: .7; cursor: pointer; }
/* 링크 미리보기 */
.ps-card.link { width: 230px; text-decoration: none; }
.ps-lk-img { display: block; width: 100%; aspect-ratio: 1.91; object-fit: cover; background: #f3f3f5; }
.ps-lk { display: flex; flex-direction: column; gap: 2px; padding: 10px 12px 11px; }
.ps-lk b { font-size: 13px; font-weight: 700; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.ps-lk span { font-size: 11.5px; opacity: .65; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.ps-lk a { align-self: flex-start; margin-top: 2px; font-size: 11px; color: inherit; opacity: .55; text-decoration: none; }
/* 노래: 앨범 그림 */
.ps-card.song { flex-direction: row; align-items: center; gap: 10px; width: 240px; padding: 10px; }
.ps-art { flex: none; width: 56px; height: 56px; border-radius: 8px; object-fit: cover; box-shadow: 0 2px 8px rgba(0, 0, 0, .12); }
.ps-art.none { display: grid; place-items: center; background: #f3f3f5; color: #1d1d1f; }
.ps-song { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.ps-song b, .ps-song span, .ps-song small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ps-song b { font-size: 13.5px; font-weight: 700; }
.ps-song span { font-size: 12px; opacity: .7; }
.ps-song small { font-size: 10.5px; opacity: .5; }
.ps-play { flex: none; display: grid; place-items: center; width: 32px; height: 32px; border: 0; border-radius: 50%; background: #1d1d1f; color: #fff; cursor: pointer; }
.ps-card.mine .ps-play { background: #fff; color: #1d1d1f; }
/* 찾기 · 결과 (차례로 살짝) */
.ps-field.find { padding-right: 12px; }
.ps-sic { display: grid; color: var(--ps-sub); }
.ps-sic svg { width: 18px; height: 18px; }
.ps-hit { opacity: 0; transform: translateY(4px); transition: opacity .22s cubic-bezier(.23, 1, .32, 1), transform .22s cubic-bezier(.23, 1, .32, 1), background .15s; }
.ps-hit.in { opacity: 1; transform: none; }
.ps-hit.movie img, .ps-hit.book img { width: 36px; height: 52px; border-radius: 5px; }
.ps-hic { flex: none; display: grid; place-items: center; width: 40px; height: 40px; border-radius: 12px; background: var(--ps-bg); box-shadow: var(--ps-sh); color: var(--ps-ink); }
.ps-here { display: inline-flex; align-items: center; gap: 6px; margin: 10px 0 0 4px; padding: 6px 12px 6px 10px; border: 0; border-radius: 999px; background: var(--ps-bg); box-shadow: var(--ps-sh); color: var(--ps-ink); font: inherit; font-size: 12.5px; font-weight: 600; cursor: pointer; transition: transform .16s cubic-bezier(.23, 1, .32, 1); }
.ps-here svg { width: 15px; height: 15px; }
.ps-here:active { transform: scale(.97); }
.ps-here.busy svg { animation: psSpin .9s linear infinite; }
@keyframes psSpin { to { transform: rotate(360deg); } }
.ps-pick { padding: 4px 6px 0; animation: psIn .28s cubic-bezier(.23, 1, .32, 1); }
.ps-pick .ps-map { width: 100% !important; border-radius: 22px; box-shadow: var(--ps-sh); }
.ps-pick p { display: flex; flex-direction: column; margin: 12px 4px 0; }
.ps-pick p b { font-size: 14px; } .ps-pick p small { font-size: 12px; color: var(--ps-sub); }
@keyframes psIn { from { opacity: 0; transform: scale(.98); } }
.ps-olist { display: flex; flex-direction: column; }
.ps-olist .ps-field { transition: opacity .2s cubic-bezier(.23, 1, .32, 1), transform .2s cubic-bezier(.23, 1, .32, 1); }
.ps-olist .ps-field.enter { opacity: 0; transform: translateY(-4px); }
.ps-addo { display: block; margin: 10px auto 0; padding: 6px 14px; border: 0; border-radius: 999px; background: none; color: var(--ps-sub); font: inherit; font-size: 13px; cursor: pointer; transition: transform .16s cubic-bezier(.23, 1, .32, 1); }
/* 실제 지도 */
.ps-map { position: relative; display: block; overflow: hidden; background: #f2f2f0; }
.ps-map img { position: absolute; width: 256px; height: 256px; max-width: none; pointer-events: none; filter: grayscale(.85) contrast(1.02); }
.ps-pin { position: absolute; left: 50%; top: 50%; display: grid; place-items: center; width: 34px; height: 34px; margin: -34px 0 0 -17px; border-radius: 50% 50% 50% 0; transform: rotate(-45deg); background: #1d1d1f; box-shadow: 0 4px 10px rgba(0, 0, 0, .3); color: #fff; }
.ps-pin svg { width: 16px; height: 16px; transform: rotate(45deg); }
.ps-card.place { width: 232px; }
.ps-place { display: flex; align-items: center; gap: 10px; padding: 12px 14px 4px; }
.ps-place > span:last-child { min-width: 0; display: flex; flex-direction: column; }
.ps-place b { font-size: 13.5px; font-weight: 700; }
.ps-place small { font-size: 11px; opacity: .55; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ps-card .ps-place .ps-ic { width: 30px; height: 30px; border-radius: 50%; background: #f2f2f4; color: #1d1d1f; }
.ps-card.mine .ps-place .ps-ic { background: #fff; }
.ps-go { display: block; padding: 6px 14px 12px; font-size: 11px; color: inherit; opacity: .55; text-decoration: none; }
/* 영화 · 드라마 · 책 */
.ps-card.media { flex-direction: row; gap: 12px; width: 250px; padding: 10px; }
.ps-cover { flex: none; width: 64px; height: 96px; border-radius: 10px; object-fit: cover; background: #f2f2f4; box-shadow: 0 2px 8px rgba(0, 0, 0, .14); }
.ps-cover.none { display: grid; place-items: center; color: #1d1d1f; }
.ps-media { min-width: 0; display: flex; flex-direction: column; gap: 1px; padding-top: 2px; }
.ps-media small { font-size: 10.5px; opacity: .5; }
.ps-media b { font-size: 14px; font-weight: 700; line-height: 1.3; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.ps-media span { font-size: 11.5px; opacity: .65; }
.ps-media em { margin-top: 4px; font-style: normal; font-size: 11px; line-height: 1.45; opacity: .6; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
/* 투표 */
.ps-card.vote { width: 240px; padding: 14px; gap: 10px; }
.ps-vq { display: flex; align-items: center; gap: 10px; }
.ps-vq b { font-size: 14px; font-weight: 700; line-height: 1.35; }
.ps-card .ps-vq .ps-ic { width: 30px; height: 30px; border-radius: 50%; background: #1d1d1f; color: #fff; }
.ps-card.mine .ps-vq .ps-ic { background: #fff; color: #1d1d1f; }
.ps-opts { display: flex; flex-direction: column; gap: 6px; }
.ps-opt { position: relative; display: flex; align-items: center; gap: 8px; width: 100%; min-height: 38px; padding: 8px 12px; overflow: hidden; border: 1px solid rgba(0, 0, 0, .08); border-radius: 999px; background: #f6f6f7; color: inherit; font: inherit; font-size: 13px; text-align: left; cursor: pointer; transition: transform .16s cubic-bezier(.23, 1, .32, 1), border-color .2s ease; }
.ps-opt i { position: absolute; inset: 0 auto 0 0; background: rgba(0, 0, 0, .08); transition: width .4s cubic-bezier(.23, 1, .32, 1); }
.ps-opt span { position: relative; flex: 1; }
.ps-opt em { position: relative; font-style: normal; font-size: 11px; font-weight: 600; opacity: .7; }
.ps-opt.me { border-color: #1d1d1f; }
.ps-card.mine .ps-opt { background: rgba(255, 255, 255, .08); border-color: rgba(255, 255, 255, .16); }
.ps-card.mine .ps-opt i { background: rgba(255, 255, 255, .16); }
.ps-card.mine .ps-opt.me { border-color: #fff; }
.ps-vfoot { font-size: 10.5px; opacity: .5; }
@media (prefers-reduced-motion: reduce) { .ps, .ps-bg, .ps-view { transition: none !important; } }
`;
    function css(doc) {
        doc = doc || document;
        if (doc.getElementById('ps-css')) return;
        const st = doc.createElement('style'); st.id = 'ps-css'; st.textContent = CSS; doc.head.appendChild(st);
    }
    // '(송금: 50,000원)' → { k: 'money', t: '50,000원' } (시온이 글자로 보내도 카드로)
    const RE = new RegExp('^\\s*\\(\\s*(' + Object.keys(KIND).join('|') + ')\\s*[:：]\\s*([^()]{1,80}?)\\s*\\)\\s*$');
    function of(text) {
        const m = RE.exec(String(text || '')); if (m) return { k: KIND[m[1]], t: m[2] };
        const s = /^\s*[\/／]\s*(\S+?)\s*[:：]?\s+(.{1,80}?)\s*$/.exec(String(text || ''));   // '/송금 20000' 꼴도 카드로
        const k = s && SLASH[s[1].toLowerCase()];
        if (!k || ['call', 'photo', 'camera', 'vote', 'link'].includes(k)) return null;
        return { k, t: k === 'money' ? (wonOf(s[2]) || s[2]) : s[2] };
    }
    function wonOf(q) { let n = 0, r = String(q).replace(/,/g, ''); r = r.replace(/(\d+(?:\.\d+)?)\s*만/, (m, a) => { n += Math.round(parseFloat(a) * 10000); return ' '; }).replace(/(\d+(?:\.\d+)?)\s*천/, (m, a) => { n += Math.round(parseFloat(a) * 1000); return ' '; }); const d = (r.match(/\d+/) || [''])[0]; if (d) n += Number(d); return won(n); }
    // 시온이 읽는 글자
    const text = c => c.k === 'music' ? `(노래: ${c.t}${c.a ? ' - ' + c.a : ''})` : c.k === 'link' ? `(링크: ${c.ti ? c.ti + ' ' : ''}${c.t})`
        : c.k === 'movie' ? `(${c.tv ? '드라마' : '영화'}: ${c.t}${c.y ? ' (' + c.y + ')' : ''})` : c.k === 'book' ? `(책: ${c.t}${c.a ? ' - ' + c.a : ''})`
        : c.k === 'vote' ? `(투표: ${c.t} — ${(c.o || []).map((x, i) => (i + 1) + ') ' + x).join(' / ')})` : c.k === 'map' ? `(위치: ${c.t}${c.ad ? ' · ' + c.ad : ''})`
        : `(${NAME[c.k]}: ${c.t}${c.src ? ' — ' + c.src : ''})`;
    // 실제 지도 (OpenStreetMap · CARTO 밝은 지도 · 키 없음): 가운데에 핀 · 타일을 붙여서 그림
    function mapTiles(lat, lon, w, h, z) {
        const n = 2 ** z, T = 256, r = lat * Math.PI / 180;
        const px = (lon + 180) / 360 * n * T, py = (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n * T;
        const L = px - w / 2, Tp = py - h / 2;
        let out = '';
        for (let tx = Math.floor(L / T); tx <= Math.floor((L + w) / T); tx++) for (let ty = Math.floor(Tp / T); ty <= Math.floor((Tp + h) / T); ty++) {
            if (ty < 0 || ty >= n) continue;
            out += `<img src="https://${'abcd'[(tx + ty) & 3]}.basemaps.cartocdn.com/light_all/${z}/${((tx % n) + n) % n}/${ty}@2x.png" alt="" loading="lazy" style="left:${Math.round(tx * T - L)}px;top:${Math.round(ty * T - Tp)}px">`;
        }
        return `<span class="ps-map" style="width:${w}px;height:${h}px">${out}<i class="ps-pin">${ICON.map}</i></span>`;
    }
    const naver = c => 'https://map.naver.com/p/search/' + encodeURIComponent(c.t + (c.ad && !c.ad.includes(c.t) ? ' ' + c.ad.split(',')[0] : ''));
    const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };
    const safeUrl = u => /^https?:\/\//i.test(u || '') ? u : '';
    const stop = 'event.stopPropagation()';
    function card(c, mine) {
        if (!c || !NAME[c.k]) return '';
        const m = mine ? ' mine' : '';
        if (c.k === 'text') {   // 다른 사람이 쓴 글: 몇 줄까지만 · 더보기
            const long = c.t.length > 120 || (c.t.match(/\n/g) || []).length > 4;
            return `<div class="ps-card text${m}${long ? ' long' : ''}"><div class="ps-txt">${esc(c.t)}</div>${c.src ? `<small class="ps-src">— ${esc(c.src)}</small>` : ''}`
                + (long ? `<button type="button" class="ps-more" onclick="${stop};var x=this.closest('.ps-card');x.classList.toggle('open');this.textContent=x.classList.contains('open')?'접기':'더보기'">더보기</button>` : '') + '</div>';
        }
        if (c.k === 'link') {   // 링크 미리보기 (임베드처럼)
            const u = safeUrl(c.t);
            return `<div class="ps-card link${m}">${c.img ? `<img class="ps-lk-img" src="${esc(safeUrl(c.img))}" alt="" loading="lazy">` : ''}<span class="ps-lk"><b>${esc(c.ti || u)}</b>${c.de ? `<span>${esc(c.de)}</span>` : ''}<a href="${esc(u)}" target="_blank" rel="noopener" onclick="${stop}">${esc(c.site || host(u))} ↗</a></span></div>`;   // 두 번 누르기(메뉴)와 안 겹치게 열기는 아래 줄만
        }
        if (c.k === 'map' && c.lat != null) {   // 위치: 실제 지도 · 네이버 지도로 열기
            return `<div class="ps-card place${m}">${mapTiles(+c.lat, +c.lon, 232, 124, 16)}<span class="ps-place"><span class="ps-ic">${ICON.map}</span><span><b>${esc(c.t)}</b>${c.ad ? `<small>${esc(c.ad)}</small>` : ''}</span></span><a class="ps-go" href="${naver(c)}" target="_blank" rel="noopener" onclick="${stop}">네이버 지도에서 보기 ↗</a></div>`;
        }
        if (c.k === 'movie' || c.k === 'book') {   // 영화·드라마 포스터 · 책 표지
            const meta = c.k === 'movie' ? [c.tv ? '드라마' : '영화', c.y].filter(Boolean).join(' · ') : [c.a, c.y].filter(Boolean).join(' · ');
            return `<div class="ps-card media ${c.k}${m}">${c.img ? `<img class="ps-cover" src="${esc(safeUrl(c.img))}" alt="" loading="lazy">` : `<span class="ps-cover none">${ICON[c.k]}</span>`}<span class="ps-media"><small>${c.k === 'movie' ? (c.tv ? '드라마' : '영화') : '책'}</small><b>${esc(c.t)}</b><span>${esc(meta)}</span>${c.de ? `<em>${esc(c.de)}</em>` : ''}</span></div>`;
        }
        if (c.k === 'vote') {   // 투표: 누르면 내 표 · 시온도 가끔 골라 줌
            const o = c.o || [], n = o.map((_, i) => (c.me === i ? 1 : 0) + (c.si === i ? 1 : 0)), tot = Math.max(1, n.reduce((a, b) => a + b, 0));
            return `<div class="ps-card vote${m}"><span class="ps-vq"><span class="ps-ic">${ICON.vote}</span><b>${esc(c.t)}</b></span><span class="ps-opts">${o.map((x, i) => `<button type="button" class="ps-opt${c.me === i ? ' me' : ''}" data-act="ps-vote" data-v="${i}" onclick="${stop}"><i style="width:${Math.round(n[i] / tot * 100)}%"></i><span>${esc(x)}</span><em>${[c.me === i ? '나' : '', c.si === i ? '시온' : ''].filter(Boolean).join(' · ')}</em></button>`).join('')}</span><small class="ps-vfoot">${c.me == null ? '눌러서 골라요' : '다시 누르면 바꿔요'}</small></div>`;
        }
        if (c.k === 'music') {   // 노래: 공식 앨범 그림 · 미리듣기
            return `<div class="ps-card song${m}">${c.art ? `<img class="ps-art" src="${esc(safeUrl(c.art))}" alt="" loading="lazy">` : `<span class="ps-art none">${ICON.music}</span>`}<span class="ps-song"><b>${esc(c.t)}</b><span>${esc(c.a || '')}</span>${c.al ? `<small>${esc(c.al)}</small>` : ''}</span>`
                + (c.pv ? `<button type="button" class="ps-play" data-pv="${esc(safeUrl(c.pv))}" aria-label="미리듣기" onclick="${stop};(window.PlusSheet||parent.PlusSheet).play(this)">${ICON.play}</button>` : '') + '</div>';
        }
        let foot = { gift: mine ? '선물을 보냈어요' : '선물 받기', money: mine ? '보냈어요' : '받기', map: '지도에서 보기', music: '♪', cal: '캘린더' }[c.k];
        if (c.k === 'gift' || c.k === 'money') {   // 받기 · 거절 (받는 쪽이 누름 · 시온은 답장으로 정함)
            const what = c.k === 'gift' ? '선물' : '송금';
            if (c.st === 'ok') foot = mine ? `상대가 ${what}을 받았어요` : `${what}을 받았어요`;
            else if (c.st === 'no') foot = mine ? `상대가 ${what}을 거절했어요` : `${what}을 거절했어요`;
            else if (mine) foot = (c.k === 'gift' ? '선물을 보냈어요' : '보냈어요') + ' · 아직 안 받음';
            else foot = `<span class="ps-take"><button type="button" data-act="ps-take" data-v="ok">받기</button><button type="button" data-act="ps-take" data-v="no">거절</button></span>`;
        }
        return `<div class="ps-card ${c.k}${mine ? ' mine' : ''}"><div class="ps-card-top"><span class="ps-ic">${ICON[c.k]}</span><div><small>${SUB[c.k]}</small><b>${esc(c.t)}</b></div></div><div class="ps-card-foot">${foot}</div></div>`;
    }

    // 노래 찾기: iTunes 검색 (무료 · 키 없음 · JSONP 라 어디서든) → { k, t, a, al, art(공식 앨범 600px), pv(30초 미리듣기), url }
    function jsonp(url, ms) {
        return new Promise((ok, no) => {
            const cb = 'psSong' + Date.now().toString(36) + Math.floor(Math.random() * 1e4), sc = document.createElement('script');
            const end = () => { clearTimeout(tm); delete window[cb]; sc.remove(); };
            const tm = setTimeout(() => { end(); no(new Error('timeout')); }, ms || 6000);
            window[cb] = d => { end(); ok(d); };
            sc.onerror = () => { end(); no(new Error('net')); };
            sc.src = url + (url.includes('?') ? '&' : '?') + 'callback=' + cb;
            document.head.appendChild(sc);
        });
    }
    const itunesMap = d => (d && d.results || []).filter(r => r.trackName).slice(0, 25).map(r => ({ k: 'music', t: r.trackName, a: r.artistName || '', al: r.collectionName || '',
        art: String(r.artworkUrl100 || '').replace(/\/\d+x\d+bb\./, '/600x600bb.'), pv: r.previewUrl || '', url: r.trackViewUrl || '' }));
    // 노래 찾기: iTunes + Deezer 같이 → 합쳐서 정리 (같은 노래 하나로 · 원곡 먼저 · 노래방 · 커버 · MR 뒤로 · Deezer 인기순)
    // 가수 이름은 한글 ↔ 영어 다 (방탄소년단 = BTS · 베스티 = BESTie): MusicBrainz 가수 별명으로 바꿔서 한 번 더 찾음
    const SONG_CACHE = new Map(), nz = x => String(x || '').toLowerCase().replace(/[\s\-_.·'’()\[\]]/g, '');
    async function itunes(q) {
        const it = 'https://itunes.apple.com/search?media=music&entity=song&limit=25&country=KR&term=' + encodeURIComponent(q);
        try { const r = await fetch(it); if (r.ok) return itunesMap(await r.json()); } catch (e) {}
        try { return itunesMap(await jsonp(it)); } catch (e) {}
        return null;
    }
    async function deezer(q) {
        try {
            const d = await jsonp('https://api.deezer.com/search?limit=25&output=jsonp&q=' + encodeURIComponent(q));
            return (d && d.data || []).filter(r => r.title).map(r => ({ k: 'music', t: r.title, a: (r.artist || {}).name || '', al: (r.album || {}).title || '',
                art: (r.album || {}).cover_big || (r.album || {}).cover_medium || '', pv: r.preview || '', url: r.link || '', rk: r.rank || 0 }));
        } catch (e) { return null; }
    }
    async function aliases(q) {   // 낱말마다 다른 글자로 된 가수 이름 { 낱말: [다른 이름 …] }
        const words = [q].concat(q.split(/\s+/)).filter((w, i, a) => w.length >= 2 && a.indexOf(w) === i).slice(0, 5);
        const lq = words.map(w => `alias:"${w.replace(/"/g, '')}" OR artist:"${w.replace(/"/g, '')}"`).join(' OR ');
        try {
            const r = await fetch('https://musicbrainz.org/ws/2/artist?fmt=json&limit=8&query=' + encodeURIComponent(lq), { headers: { Accept: 'application/json' } });
            if (!r.ok) return {};
            const out = {};
            ((await r.json()).artists || []).filter(a => (a.score || 0) >= 60).forEach(a => {
                const names = [a.name, a['sort-name']].concat((a.aliases || []).map(x => x.name)).filter(Boolean);
                words.forEach(w => { if (names.some(n => nz(n) === nz(w))) out[w] = (out[w] || []).concat(names.filter(n => nz(n) !== nz(w) && !/,/.test(n))); });
            });
            Object.keys(out).forEach(w => { out[w] = [...new Set(out[w])].slice(0, 2); });
            return out;
        } catch (e) { return {}; }
    }
    const JUNK = /karaoke|노래방|originally performed|in the style of|inst\.?\b|instrumental|\bmr\b|반주|cover|커버|tribute|8[- ]?bit|lullaby|오르골|music box|remix|sped up|slowed/i;
    async function songs(q) {
        q = String(q || '').trim(); if (SONG_CACHE.has(q)) return SONG_CACHE.get(q);
        const [it, dz, al] = await Promise.all([itunes(q), deezer(q), aliases(q)]);
        let lists = [it, dz];
        const alts = [];   // 가수 이름을 다른 글자로 바꾼 검색어 (예: '연애의 조건 베스티' → '연애의 조건 BESTie')
        Object.entries(al).forEach(([w, ns]) => ns.forEach(n => alts.push(w === q ? n : q.replace(w, n))));
        if (alts.length) lists = lists.concat(await Promise.all(alts.slice(0, 2).map(x => itunes(x))), await Promise.all(alts.slice(0, 2).map(x => deezer(x))));
        if (lists.every(l => l === null)) throw new Error('net');
        // 합치기: 같은 제목 + 같은 가수 = 한 곡 (iTunes 것 우선 · Deezer 인기 점수는 가져옴)
        const by = new Map(), artistNames = new Set(Object.values(al).flat().concat(Object.keys(al)).map(nz));
        lists.forEach(l => (l || []).forEach(x => {
            const key = nz(x.t) + '|' + nz(x.a), had = by.get(key);
            if (!had) by.set(key, x); else { had.rk = Math.max(had.rk || 0, x.rk || 0); if (!had.pv && x.pv) had.pv = x.pv; }
        }));
        const words = q.split(/\s+/).map(nz).filter(Boolean);
        const score = x => {
            const t = nz(x.t), a = nz(x.a);
            let sc = 0;
            if (words.some(w => t === w) || t === nz(q)) sc += 60;                                  // 제목이 딱 맞음
            sc += words.filter(w => t.includes(w)).length * 12;
            if (a && (words.some(w => a.includes(w) || w.includes(a)) || [...artistNames].some(n => n && (a.includes(n) || n.includes(a))))) sc += 80;   // 가수가 맞음 (한글 · 영어 다)
            if (JUNK.test(x.t + ' ' + x.al + ' ' + x.a)) sc -= 120;                                // 노래방 · 커버 · MR …
            return sc + Math.min(40, (x.rk || 0) / 25000);                                        // Deezer 인기
        };
        const out = [...by.values()].sort((a, b) => score(b) - score(a)).slice(0, 12);
        SONG_CACHE.set(q, out);
        return out;
    }
    const HINT = { music: '제목이나 가수를 치면 찾아요', movie: '영화 · 드라마 제목을 치면 찾아요', book: '책 제목이나 작가를 치면 찾아요', map: '장소나 주소를 치면 찾아요' };
    // 영화 · 드라마: TMDB (사이트에 있는 키) → 포스터
    async function movies(q) {
        if (!CFG.tmdb) return [];
        const j = await (await fetch(`https://api.themoviedb.org/3/search/multi?api_key=${CFG.tmdb}&language=ko-KR&include_adult=false&query=` + encodeURIComponent(q))).json();
        return (j.results || []).filter(r => r.media_type === 'movie' || r.media_type === 'tv').slice(0, 12).map(r => ({ k: 'movie', tv: r.media_type === 'tv', t: r.title || r.name || '',
            y: String(r.release_date || r.first_air_date || '').slice(0, 4), img: r.poster_path ? 'https://image.tmdb.org/t/p/w342' + r.poster_path : '', de: String(r.overview || '').slice(0, 140) }));
    }
    // 책: Google Books (무료 · 키 없음) → 표지
    async function books(q) {
        const j = await (await fetch('https://www.googleapis.com/books/v1/volumes?maxResults=12&printType=books&q=' + encodeURIComponent(q))).json();
        return (j.items || []).map(x => x.volumeInfo || {}).filter(b => b.title).map(b => ({ k: 'book', t: b.title + (b.subtitle ? ': ' + b.subtitle : ''), a: (b.authors || []).join(', '),
            y: String(b.publishedDate || '').slice(0, 4), img: String((b.imageLinks || {}).thumbnail || '').replace(/^http:/, 'https:').replace('&edge=curl', ''), de: String(b.description || '').slice(0, 140) }));
    }
    // 장소: OpenStreetMap Nominatim (무료 · 키 없음 · 한국어) → 이름 · 주소 · 좌표
    async function places(q) {
        const j = await (await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=0&limit=8&accept-language=ko&q=' + encodeURIComponent(q))).json();
        return (j || []).map(p => { const parts = String(p.display_name || '').split(',').map(x => x.trim()); return { k: 'map', t: p.name || parts[0], ad: parts.slice(p.name ? 1 : 1, 4).reverse().join(' '), lat: +(+p.lat).toFixed(6), lon: +(+p.lon).toFixed(6) }; });
    }
    async function whereIs(lat, lon) {   // 좌표 → 이름 · 주소
        const p = await (await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&accept-language=ko&lat=${lat}&lon=${lon}`)).json();
        const parts = String(p.display_name || '').split(',').map(x => x.trim()).filter(Boolean);
        return { t: p.name || parts.slice(0, 2).reverse().join(' ') || '내 위치', ad: parts.slice(1, 4).reverse().join(' ') };
    }
    const FIND = { music: q => songs(q), movie: movies, book: books, map: places };
    // 링크 미리보기: microlink (무료 · 키 없음) → 제목 · 설명 · 그림 · 사이트 (못 받으면 주소만)
    async function linkMeta(u) {
        try {
            const r = await fetch('https://api.microlink.io/?url=' + encodeURIComponent(u)), j = await r.json(), d = (j && j.data) || {};
            const out = { site: d.publisher || host(u) };
            if (d.title) out.ti = String(d.title).slice(0, 120);
            if (d.description) out.de = String(d.description).slice(0, 200);
            const im = (d.image && d.image.url) || (d.logo && d.logo.url); if (im) out.img = im;
            return out;
        } catch (e) { return { site: host(u) }; }
    }
    let audio = null, playing = null;
    function play(btn) {   // 미리듣기 (한 번에 하나)
        const pv = btn.dataset.pv; if (!pv) return;
        if (playing === btn && audio && !audio.paused) { audio.pause(); return; }
        if (audio) audio.pause();
        if (playing) playing.innerHTML = ICON.play;
        audio = new Audio(pv); playing = btn; btn.innerHTML = ICON.pause;
        audio.onpause = audio.onended = () => { if (playing === btn) btn.innerHTML = ICON.play; };
        audio.play().catch(() => { btn.innerHTML = ICON.play; });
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
            ${[1, 2, 3, 4].map(s => items.filter(x => x[4] === s)).filter(l => l.length).map(l => `<div class="ps-sec">${l.map(row).join('')}</div>`).join('')}</div>`;
        bg.innerHTML = `<div class="ps${dark ? ' dark' : ''}" role="dialog" aria-label="더보기"><span class="ps-grab"></span>${menu}</div>`;
        doc.body.appendChild(bg);
        const sheet = bg.querySelector('.ps');
        // 글꼴은 늘 프리텐다드 (채팅방 글꼴 안 따라감)
        // 처음엔 화면 절반까지만 → 위로 끌어올리면 끝까지 (마우스 쓰는 PC 는 바로 끝까지)
        let full = true;   // 가운데 팝업: 절반 · 끌기 없음
        const halfY = () => Math.max(0, sheet.offsetHeight - win.innerHeight * 0.5);
        const snap = f => { full = f; sheet.style.setProperty('--ps-y', (full ? 0 : halfY()) + 'px'); };
        snap(full);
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
        const lift = () => { sheet.style.top = (vv.offsetTop + vv.height / 2) + 'px'; sheet.style.maxHeight = Math.round(vv.height * 0.9) + 'px'; };
        if (vv) vv.addEventListener('resize', lift);
        // 두 번째 화면: 한 줄 입력
        function ask(x) {
            snap(true);
            const v0 = sheet.querySelector('.ps-view'), h0 = sheet.offsetHeight;
            v0.classList.add('hide');
            setTimeout(() => {
                const k = x[0], money = k === 'money', music = !!SEARCH[k], txt = k === 'text', vote = k === 'vote';
                const opt = i => `<label class="ps-field small"><input class="ps-o" autocomplete="off" maxlength="30" placeholder="항목 ${i + 1}"></label>`;
                const field = txt ? `<label class="ps-field area"><textarea rows="6" maxlength="3000" placeholder="${esc(x[3])}"></textarea></label><label class="ps-field small"><input class="ps-src-in" autocomplete="off" maxlength="40" placeholder="누가 쓴 글? (선택)"></label>`
                    : vote ? `<label class="ps-field"><input autocomplete="off" maxlength="60" placeholder="${esc(x[3])}"></label><div class="ps-olist">${opt(0)}${opt(1)}</div><button type="button" class="ps-addo" data-addo>+ 항목 추가</button>`
                    : `<label class="ps-field${music ? ' find' : ''}"><input ${money ? 'inputmode="numeric" ' : k === 'link' ? 'type="url" inputmode="url" ' : music ? 'type="search" ' : ''}enterkeyhint="${music ? 'search' : 'send'}" autocomplete="off" maxlength="${money ? 13 : k === 'link' ? 500 : 60}" placeholder="${esc(x[3])}">${money ? '<b>원</b>' : music ? `<span class="ps-sic">${ICON.search}</span>` : ''}</label>${k === 'map' ? `<button type="button" class="ps-here" data-here>${ICON.here}<span>내 위치 보내기</span></button>` : ''}`;
                v0.outerHTML = `<div class="ps-view ps-ask from"><div class="ps-head"><button type="button" data-back aria-label="뒤로">${ICON.back}</button>${x[1]}</div>${field}
                    ${money ? '<div class="ps-chips">' + [10000, 50000, 100000, 1000000].map(n => `<button type="button" data-add="${n}">+${n >= 10000 ? n / 10000 + '만' : n}</button>`).join('') + '</div>' : ''}
                    ${music ? `<div class="ps-res"><p class="ps-hint">${HINT[k]}</p></div>` : '<button type="button" class="ps-send" disabled>보내기</button>'}</div>`;
                const v = sheet.querySelector('.ps-view'), inp = v.querySelector('textarea, input'), send = v.querySelector('.ps-send') || { disabled: true, addEventListener() {} };
                // 높이도 부드럽게
                const h1 = sheet.offsetHeight; sheet.animate([{ height: h0 + 'px' }, { height: h1 + 'px' }], { duration: 300, easing: 'cubic-bezier(.32,.72,0,1)' });
                requestAnimationFrame(() => v.classList.remove('from'));
                if (vote) v.addEventListener('input', () => { send.disabled = !voteVal(); });
                const voteVal = () => { const o = [...v.querySelectorAll('.ps-o')].map(i => i.value.trim()).filter(Boolean); const q = inp.value.trim(); return q && o.length >= 2 ? { k, t: q, o } : null; };
                const val = () => vote ? voteVal() : money ? won(inp.value) : k === 'link' ? safeUrl(inp.value.trim()) || (/^[\w-]+(\.[\w-]+)+/.test(inp.value.trim()) ? 'https://' + inp.value.trim() : '') : inp.value.trim();
                const sync = () => { if (money) { const n = inp.value.replace(/[^\d]/g, ''); inp.value = n ? Number(n).toLocaleString('ko-KR') : ''; } send.disabled = !val(); if (music) find(); };
                inp.addEventListener('input', sync);
                inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && !txt && !vote && val()) { e.preventDefault(); if (music) find(true); else go(); } });
                // 노래 찾기 (iTunes 검색 · 키 필요 없음) → 누르면 그 노래 카드
                let ft = null, fq = '', found = [];
                const res = v.querySelector('.ps-res');
                function find(now) {
                    clearTimeout(ft); const q = val();
                    if (!q) { res.innerHTML = `<p class="ps-hint">${HINT[k]}</p>`; return; }
                    ft = setTimeout(async () => {
                        if (q === fq) return; fq = q; res.innerHTML = '<p class="ps-hint">찾는 중…</p>';
                        try { found = await FIND[k](q); } catch (e) { found = null; }
                        if (q !== fq) return;
                        res.innerHTML = found === null ? '<p class="ps-hint">찾지 못했어요. 잠시 뒤 다시 해 주세요</p>' : !found.length ? '<p class="ps-hint">찾는 게 없어요</p>'
                            : found.map((s, i) => `<button type="button" class="ps-hit ${k}" data-hit="${i}">${k === 'map' ? `<span class="ps-hic">${ICON.map}</span>` : (s.art || s.img) ? `<img src="${esc(s.art || s.img)}" alt="" loading="lazy">` : `<span class="ps-hic">${ICON[k]}</span>`}<span><b>${esc(s.t)}</b><small>${esc(k === 'music' ? s.a + ' · ' + (s.al || '') : k === 'movie' ? [s.tv ? '드라마' : '영화', s.y].filter(Boolean).join(' · ') : k === 'book' ? [s.a, s.y].filter(Boolean).join(' · ') : s.ad || '')}</small></span></button>`).join('');
                        res.querySelectorAll('.ps-hit').forEach((b, i) => { b.style.transitionDelay = Math.min(i, 8) * 18 + 'ms'; requestAnimationFrame(() => b.classList.add('in')); });   // 결과가 살짝 차례로
                    }, now ? 0 : 650);   // 치는 동안은 기다렸다가 (iTunes 가 자주 부르면 막음)
                }
                if (res) res.addEventListener('click', e => {
                    const h = e.target.closest('[data-hit]'); if (!h) return;
                    const c = found[+h.dataset.hit];
                    if (k !== 'map') return close(() => o.onPick && o.onPick(k, c));
                    pickMap(c);
                });
                function pickMap(c) {   // 위치: 지도로 한 번 보고 보내기 (레퍼런스처럼 미리보기)
                    clearTimeout(ft); fq = '\u0000';
                    const hh = sheet.offsetHeight;
                    res.innerHTML = `<div class="ps-pick">${mapTiles(+c.lat, +c.lon, Math.min(res.clientWidth - 12, 420), 170, 16)}<p><b>${esc(c.t)}</b><small>${esc(c.ad || '')}</small></p><button type="button" class="ps-send" data-mapgo>이 위치 보내기</button></div>`;
                    sheet.animate([{ height: hh + 'px' }, { height: sheet.offsetHeight + 'px' }], { duration: 280, easing: 'cubic-bezier(.32,.72,0,1)' });
                    res.querySelector('[data-mapgo]').onclick = () => close(() => o.onPick && o.onPick(k, c));
                }
                // 내 위치: 폰 위치 → 주소 (Nominatim 거꾸로 찾기) → 지도 미리보기
                const here = v.querySelector('[data-here]');
                if (here) here.onclick = () => {
                    if (!navigator.geolocation) { res.innerHTML = '<p class="ps-hint">이 기기는 위치를 못 알려 줘요</p>'; return; }
                    here.classList.add('busy'); res.innerHTML = '<p class="ps-hint">내 위치 찾는 중…</p>';
                    navigator.geolocation.getCurrentPosition(async pos => {
                        const lat = +pos.coords.latitude.toFixed(6), lon = +pos.coords.longitude.toFixed(6);
                        let c = { k: 'map', t: '내 위치', lat, lon };
                        try { Object.assign(c, await whereIs(lat, lon)); } catch (e) {}
                        here.classList.remove('busy'); pickMap(c);
                    }, err => { here.classList.remove('busy'); res.innerHTML = `<p class="ps-hint">${err && err.code === 1 ? '위치 권한을 허용해 주세요 (설정 → 사파리 → 위치)' : '위치를 못 찾았어요. 다시 해 주세요'}</p>`; },
                    { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
                };
                v.addEventListener('click', e => {
                    if (!e.target.closest('[data-addo]')) return;
                    const l = v.querySelector('.ps-olist'), n = l.children.length; if (n >= 6) return;
                    l.insertAdjacentHTML('beforeend', opt(n)); const ni = l.lastElementChild; ni.classList.add('enter'); requestAnimationFrame(() => ni.classList.remove('enter'));
                    ni.querySelector('input').focus(); if (n + 1 >= 6) e.target.remove();
                });
                v.addEventListener('click', e => {
                    const a = e.target.closest('[data-add]');
                    if (a) { inp.value = String(Number(inp.value.replace(/[^\d]/g, '') || 0) + Number(a.dataset.add)); sync(); inp.focus(); }
                    if (e.target.closest('[data-back]')) { const keep = o; close(() => open(keep)); }
                });
                const go = async () => {
                    const t = val(); if (!t || send.busy) return;
                    if (vote) return close(() => o.onPick && o.onPick(k, t));
                    const c = { k, t };
                    if (txt) { const sv = v.querySelector('.ps-src-in').value.trim(); if (sv) c.src = sv; }
                    if (k === 'link') { send.busy = true; send.disabled = true; send.textContent = '미리보기 만드는 중…'; Object.assign(c, await linkMeta(t)); }
                    close(() => o.onPick && o.onPick(k, c));
                };
                send.addEventListener('click', go);
                if (o.q && o.start === k) { inp.value = o.q; o.q = ''; sync(); if (music) find(true); }   // /노래 제목 → 바로 찾기
                setTimeout(() => inp.focus(), 60);
            }, 180);
        }
        if (o.start) { const x0 = items.find(i => i[0] === o.start); if (x0 && x0[3]) setTimeout(() => ask(x0), 30); }   // /키워드 → 그 양식으로 바로
        bg.addEventListener('click', e => {
            if (e.target === bg) return close();
            const b = e.target.closest('[data-k]'); if (!b || !bg.contains(b)) return;
            const x = ITEMS.find(i => i[0] === b.dataset.k);
            if (x && x[3]) return ask(x);
            close(() => o.onPick && o.onPick(b.dataset.k));
        });
        // 손잡이 · 위쪽을 끌어내리면 닫기
        let y0 = null, dy = 0;
        sheet.addEventListener('touchstart', e => { if (full || e.target.closest('input, textarea, .ps-chips, .ps-res')) return; y0 = e.touches[0].clientY; dy = 0; }, { passive: true });
        sheet.addEventListener('touchmove', e => {
            if (y0 == null) return; dy = e.touches[0].clientY - y0;
            if (Math.abs(dy) > 4) { const b = full ? 0 : halfY(), y = b + dy; sheet.classList.add('drag'); sheet.style.transform = `translateY(${y < 0 ? y / 4 : y}px)`; }
        }, { passive: true });
        sheet.addEventListener('touchend', () => {
            if (y0 == null) return; y0 = null; sheet.classList.remove('drag'); sheet.style.transform = '';
            if (dy < -50) snap(true);                       // 위로 → 끝까지
            else if (dy > 80) { if (full && halfY() > 40) snap(false); else close(); }   // 아래로 → 절반 · 절반에서 더 내리면 닫기
        });
        sheet.querySelector('.ps-grab').addEventListener('click', () => snap(!full));
        win.addEventListener('keydown', function k(e) { if (e.key === 'Escape') { win.removeEventListener('keydown', k); close(); } });
        return { close };
    }
    // 채팅에서 바로: '/노래 제목' · '/선물하기 케이크' · 링크만 · 아주 긴 글 → 그 양식 { k, q }
    const SLASH = { 노래: 'music', 음악: 'music', 뮤직: 'music', music: 'music', 선물: 'gift', 선물하기: 'gift', gift: 'gift', 송금: 'money', 돈: 'money', 이체: 'money',
        글: 'text', 링크: 'link', link: 'link', 영화: 'movie', 드라마: 'movie', 책: 'book', 위치: 'map', 지도: 'map', 장소: 'map', 일정: 'cal', 약속: 'cal', 투표: 'vote', 통화: 'call', 전화: 'call',
        사진: 'photo', 앨범: 'photo', 카메라: 'camera' };
    const LONG = 280;
    function slash(t) {
        t = String(t || '').trim(); if (!t) return null;
        const m = /^\/(\S+)\s*([\s\S]*)$/.exec(t);
        if (m && SLASH[m[1].toLowerCase()]) return { k: SLASH[m[1].toLowerCase()], q: m[2].trim() };
        if (/^https?:\/\/\S+$/i.test(t)) return { k: 'link', q: t };
        if (t.length >= LONG) return { k: 'text', q: t };
        return null;
    }
    // 바로 카드로 보낼 수 있으면 카드 (글 · 링크 · 선물 · 송금 · 일정), 아니면 null → 시트를 그 양식으로 열기
    async function quick(k, q) {
        if (!q) return null;
        if (k === 'text' || k === 'gift' || k === 'cal') return { k, t: q.slice(0, 3000) };
        if (k === 'money') {   // 5만 · 3천 · 1만 5천원 · 50000
            let n = 0, r = q.replace(/,/g, '');
            r = r.replace(/(\d+(?:\.\d+)?)\s*만/, (m, a) => { n += Math.round(parseFloat(a) * 10000); return ' '; }).replace(/(\d+(?:\.\d+)?)\s*천/, (m, a) => { n += Math.round(parseFloat(a) * 1000); return ' '; });
            const rest = (r.match(/\d+/) || [''])[0]; if (rest) n += Number(rest);
            const t = won(n); return t ? { k, t } : null;
        }
        if (k === 'link') { const u = safeUrl(q) || (/^[\w-]+(\.[\w-]+)+/.test(q) ? 'https://' + q : ''); if (!u) return null; const c = { k, t: u }; try { Object.assign(c, await linkMeta(u)); } catch (e) {} return c; }
        return null;
    }
    // '/' 만 쳐도 입력칸 위에 유리 메뉴 (명령어 목록 · 치는 대로 걸러짐) → 누르면 '/노래 ' 처럼 채워 줌
    const CMDS = [['music', '노래'], ['gift', '선물하기'], ['money', '송금'], ['cal', '일정'], ['map', '위치'], ['movie', '영화'], ['movie', '드라마'], ['book', '책'],
        ['link', '링크'], ['text', '글'], ['vote', '투표'], ['photo', '사진'], ['camera', '카메라'], ['call', '통화']];
    function slashWatch(doc, sel, opt) {
        opt = opt || {}; css(doc);
        if (doc.__psSlash) { doc.__psSlash.sel = sel; doc.__psSlash.hide = new Set(opt.hide || []); return; }
        const W = doc.__psSlash = { sel, hide: new Set(opt.hide || []), el: null, ta: null };
        const win = doc.defaultView || window;
        const shut = () => { const e = W.el; W.el = null; if (!e) return; e.classList.add('out'); setTimeout(() => e.remove(), 180); };
        const show = ta => {
            const m = /^\/(\S*)$/.exec(ta.value);
            if (!m) return shut();
            const q = m[1], list = CMDS.filter(([k, n]) => !W.hide.has(k) && (!q || n.startsWith(q) || n.includes(q)));
            if (!list.length) return shut();
            let e = W.el;
            if (!e) { e = W.el = doc.createElement('div'); e.className = 'ps-slash'; doc.body.appendChild(e); requestAnimationFrame(() => e.classList.add('on')); }
            W.ta = ta;
            e.innerHTML = list.map(([k, n]) => `<button type="button" data-sl="${n}"><span class="ps-ic">${ICON[k]}</span><span>${n}</span><small>/${n}</small></button>`).join('');
            const r = ta.getBoundingClientRect();
            e.style.left = Math.max(8, Math.min(r.left, win.innerWidth - 228)) + 'px';
            e.style.bottom = (win.innerHeight - r.top + 8) + 'px';
            e.style.maxHeight = Math.max(120, r.top - 20) + 'px';
        };
        doc.addEventListener('input', e => { const t = e.target; if (t && t.matches && t.matches(W.sel)) show(t); }, true);
        doc.addEventListener('focusout', e => { if (W.el && e.target === W.ta) setTimeout(() => { if (doc.activeElement !== W.ta) shut(); }, 150); }, true);
        doc.addEventListener('pointerdown', e => {
            const b = e.target.closest && e.target.closest('.ps-slash [data-sl]');
            if (!b) { if (W.el && !e.target.closest('.ps-slash') && e.target !== W.ta) shut(); return; }
            e.preventDefault();   // 입력칸에서 포커스 안 빠지게 (키보드 그대로)
            const ta = W.ta; if (!ta) return;
            ta.value = '/' + b.dataset.sl + ' '; ta.dispatchEvent(new Event('input', { bubbles: true })); shut();
            const t2 = doc.querySelector(W.sel) || ta; try { t2.focus(); t2.setSelectionRange(t2.value.length, t2.value.length); } catch (er) {}
        }, true);
    }
    window.PlusSheet = { open, card, of, text, css, play, ICON, slash, quick, slashWatch, config: o => Object.assign(CFG, o || {}) };
})();
