/**
 * ==========================================================================
 * [규칙 4] 부드러운 전환 효과 중심의 자바스크립트 아키텍처
 * (개별 페이지 로직은 모두 각 html 파일로 독립되었습니다)
 * ==========================================================================
 */

$(document).ready(function () {
    renderMenu();
    renderSideTools();

    // 사이드바 서랍: 홈은 왼쪽 위 아이콘 · 다른 카테고리는 왼쪽 가장자리 손잡이 (또는 왼쪽 끝에서 밀기)
    $('#btn-menu').on('click', function (e) { e.stopPropagation(); toggleSide(); });
    // 화면 안 메뉴 버튼 (Gravity ☰ · 김민정 날짜 등): data-open-side 를 누르면 사이드바
    document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[data-open-side]')) { e.stopPropagation(); openSide(); } });
    $('#side-bg').on('click', function () { closeSide(); });
    $(document).on('keydown', function (e) { if (e.key === 'Escape') closeSide(); });
    edgeSwipe();

    // 첫 페이지 로드 시, 주소창에 적힌 꼬리표(#)를 먼저 감지하여 문을 엽니다. (잠금을 푼 뒤에 — vault.js)
    (window.vault ? window.vault.ready : Promise.resolve()).then(() => {
        initPageLoad();
        // 같이 하기 · 혼자 하기 타이머: 사이트 전체에 하나만 (김민정 · Status · 마이홈 · 다이어리가 따로 띄우지 않음)
        try { if (window.SessBar && window.ghdb) window.SessBar.mount(document.body, { global: true }); } catch (e) { console.warn('sess', e); }
    });
});

/* ---------------- 서랍 ---------------- */
function sideIsDrawer() {
    return !document.body.classList.contains('is-home') || !document.documentElement.classList.contains('sb-pc') || window.innerWidth < 1080;
}
function openSide() {
    if (!sideIsDrawer()) return;
    document.documentElement.classList.add('side-open');
    if (window.siteNoti) window.siteNoti.refresh();
    $('#btn-menu').attr('aria-expanded', 'true');
    var cur = document.querySelector('#side .cate-item.on');
    setTimeout(function () { (cur || document.querySelector('#side .cate-item')) && (cur || document.querySelector('#side .cate-item')).focus({ preventScroll: true }); }, 60);
}
function closeSide() {
    if (window.siteNoti) window.siteNoti.close();
    if (!document.documentElement.classList.contains('side-open')) return;
    document.documentElement.classList.remove('side-open');
    $('#btn-menu').attr('aria-expanded', 'false');
}
function toggleSide() { document.documentElement.classList.contains('side-open') ? closeSide() : openSide(); }
window.openSide = openSide; window.closeSide = closeSide;
// 왼쪽 끝에서 오른쪽으로 밀면 열림 · 열린 서랍을 왼쪽으로 밀면 닫힘 (손가락을 따라 움직임)
function edgeSwipe() {
    const side = document.getElementById('side'), EDGE = 22;
    let sx = 0, sy = 0, mode = null, w = 0, dx = 0, t0 = 0;
    document.addEventListener('touchstart', function (e) {
        if (e.touches.length !== 1 || !sideIsDrawer()) return;
        const t = e.touches[0], open = document.documentElement.classList.contains('side-open');
        if (!open && t.clientX > EDGE) return;
        if (open && !side.contains(e.target) && !e.target.closest('#side-bg')) return;
        sx = t.clientX; sy = t.clientY; mode = open ? 'close' : 'open'; w = side.offsetWidth; dx = 0; t0 = Date.now();
    }, { passive: true });
    document.addEventListener('touchmove', function (e) {
        if (!mode) return;
        const t = e.touches[0], mx = t.clientX - sx, my = t.clientY - sy;
        if (side.style.transition !== 'none') {
            if (Math.abs(my) > Math.abs(mx) && Math.abs(my) > 8) { mode = null; return; }   // 세로 스크롤이면 그만
            if (Math.abs(mx) < 6) return;
            side.style.transition = 'none'; side.style.visibility = 'visible';
        }
        dx = mode === 'open' ? Math.max(0, Math.min(w, mx)) : Math.max(-w, Math.min(0, mx));
        side.style.transform = 'translateX(' + (mode === 'open' ? dx - w : dx) + 'px)';
    }, { passive: true });
    document.addEventListener('touchend', function () {
        if (!mode) return;
        const m = mode; mode = null;
        if (side.style.transition !== 'none') return;
        const v = Math.abs(dx) / Math.max(1, Date.now() - t0);   // 빠르게 튕기면 짧아도 됨
        side.style.transition = ''; side.style.transform = ''; side.style.visibility = '';
        if (m === 'open' && (dx > w * .35 || v > .4)) openSide();
        else if (m === 'close' && (-dx > w * .3 || v > .4)) closeSide();
    });
}

/* ---------------- 카테고리 아이콘 (선 1.7) ---------------- */
const CAT_ICON = (function () {
    const sv = b => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + b + '</svg>';
    return {
        home: sv('<path d="M4.5 10.5 12 4.5l7.5 6V19a1 1 0 0 1-1 1h-4v-5h-5v5h-4a1 1 0 0 1-1-1z"/>'),
        message: sv('<path d="M5 6h14a1.5 1.5 0 0 1 1.5 1.5v7A1.5 1.5 0 0 1 19 16h-8l-4 3v-3H5a1.5 1.5 0 0 1-1.5-1.5v-7A1.5 1.5 0 0 1 5 6z"/>'),
        talk: sv('<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5h7A2.5 2.5 0 0 1 16 7.5v4a2.5 2.5 0 0 1-2.5 2.5H10l-3 2.5V14h-.5A2.5 2.5 0 0 1 4 11.5z"/><path d="M16 9.5h1.5A2.5 2.5 0 0 1 20 12v3.5a2.5 2.5 0 0 1-2.5 2.5H17v2l-2.5-2h-2"/>'),
        insta: sv('<rect x="4" y="4" width="16" height="16" rx="4.5"/><circle cx="12" cy="12" r="3.6"/><circle cx="16.8" cy="7.2" r=".6" fill="currentColor"/>'),
        simple: sv('<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>'),
        archive: sv('<path d="M12 4 4 19h16z"/><path d="M3 9.5 9.5 12M14.5 12l6.5-3"/>'),
        capture: sv('<rect x="4" y="5.5" width="16" height="13" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="m4 16 4.5-4 4 3.5 2.5-2 5 4"/>'),
        minjung: sv('<path d="M12 20s-7-4.4-7-9.6A3.9 3.9 0 0 1 12 8a3.9 3.9 0 0 1 7 2.4C19 15.6 12 20 12 20z"/>'),
        status: sv('<path d="M3.5 12h4l2-5 4 10 2-5h5"/>'),
        myhome: sv('<path d="M5 11V8.5A2.5 2.5 0 0 1 7.5 6h9A2.5 2.5 0 0 1 19 8.5V11"/><path d="M4 11.5a1.5 1.5 0 0 1 3 0V14h10v-2.5a1.5 1.5 0 0 1 3 0V17H4z"/><path d="M6 17v2M18 17v2"/>'),
        diary: sv('<path d="M6 4.5h10.5a1.5 1.5 0 0 1 1.5 1.5v13.5H7.5A1.5 1.5 0 0 1 6 18z"/><path d="M6 17.5a1.5 1.5 0 0 1 1.5-1.5H18M9.5 8.5h5"/>'),
        javier: sv('<path d="M19 5c-6 0-11 4-12 12l-2 2"/><path d="M7 17c5 0 9-3 10-8"/>'),
        ai: sv('<path d="M12 3.5l1.9 4.6 4.6 1.9-4.6 1.9L12 16.5l-1.9-4.6L5.5 10l4.6-1.9z"/><path d="M18.5 15.5l.8 1.9 1.9.8-1.9.8-.8 1.9-.8-1.9-1.9-.8 1.9-.8z"/>'),
        todo: sv('<circle cx="12" cy="12" r="8"/><path d="m8.5 12.3 2.4 2.4 4.6-5"/>'),
        memo: sv('<path d="M6 4h9l3 3v13H6z"/><path d="M15 4v3h3M9 11h6M9 15h4"/>'),
        hasion: sv('<path d="M6 4h9l3 3v13H6z"/><path d="M15 4v3h3M9 11h6M9 15h4"/>'),
        dot: sv('<circle cx="12" cy="12" r="3"/>'),
        music: sv('<path d="M9 17.5V6.5l10-2v11"/><circle cx="6.8" cy="17.5" r="2.2"/><circle cx="16.8" cy="15.5" r="2.2"/>'),
        bell: sv('<path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 1.5h-14z"/><path d="M10.2 20a2 2 0 0 0 3.6 0"/>'),
        edit: sv('<path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17v3z"/><path d="m14.5 7.5 3 3"/>'),
        design: sv('<circle cx="12" cy="12" r="8"/><circle cx="9" cy="9.5" r="1" fill="currentColor"/><circle cx="14.5" cy="8.5" r="1" fill="currentColor"/><circle cx="16" cy="13" r="1" fill="currentColor"/><path d="M12 20a2 2 0 0 1-1-3.7c.8-.5.5-2.3-1-2.3H8"/>'),
        gear: sv('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>')
    };
})();
window.CAT_ICON = CAT_ICON;

// index.html의 마스터 주머니(설정에서 바꾼 순서·이름 반영됨)를 읽어서 사이드바 카테고리 목록 인쇄
function renderMenu() {
    if (typeof CATEGORIES === 'undefined') return;
    const menuContainer = $('#dropdown-menu');
    menuContainer.empty();
    const cur = (location.hash.replace('#', '') || window.SITE_START || 'home');
    CATEGORIES.forEach(cat => {
        if (!cat.active) return;
        const a = $('<a class="cate-item">').attr('href', '#' + cat.hash).attr('data-hash', cat.hash)
            .html('<span class="ci">' + (CAT_ICON[cat.hash] || CAT_ICON.dot) + '</span><span class="cl"></span><span class="cn"></span>');
        a.find('.cl').text(cat.name);
        if (cat.hash === cur) a.addClass('on').attr('aria-current', 'page');
        // 메뉴 클릭 시 페이지 로드와 동시에 주소창의 hash(#)도 함께 변경
        a.on('click', () => { closeSide(); loadPageByHash(cat.hash); return false; });
        menuContainer.append($('<li>').append(a));
    });
}
window.renderMenu = renderMenu;
function markMenu(url) {
    const cat = typeof CATEGORIES !== 'undefined' && CATEGORIES.find(c => c.path === url);
    $('#dropdown-menu .cate-item').each(function () {
        const on = !!cat && this.dataset.hash === cat.hash;
        this.classList.toggle('on', on);
        if (on) this.setAttribute('aria-current', 'page'); else this.removeAttribute('aria-current');
    });
}
// 사이드바 MENU: 편집 모드 · 디자인 · 설정
function renderSideTools() {
    const box = document.getElementById('side-tools'); if (!box) return;
    const editing = window.siteEdit && window.siteEdit.isOn();
    const btn = (act, ic, label, on) => '<li><button type="button" class="tool-btn' + (on ? ' on' : '') + '" data-tool="' + act + '" title="' + label + '" aria-label="' + label + '"' + (act === 'edit' ? ' aria-pressed="' + (on ? 'true' : 'false') + '"' : '') + '>' + CAT_ICON[ic] + '</button></li>';
    box.innerHTML = '<li><button type="button" class="tool-btn noti-btn" data-tool="noti" title="알림" aria-label="알림">' + CAT_ICON.bell + '<i class="nb-dot" hidden></i></button></li>' + '<li><button type="button" class="tool-btn bgm-btn" data-tool="bgm" title="브금" aria-label="브금">' + CAT_ICON.music + '</button></li>' + btn('edit', 'edit', editing ? '편집 끝내기' : '글 · 사진 편집', editing) + btn('design', 'design', '디자인 · 포인트 색') + btn('settings', 'gear', '카테고리 관리');
    if (window.siteNoti) window.siteNoti.refresh();
    if (window.siteBgm) window.siteBgm.redraw();
}
window.renderSideTools = renderSideTools;
$(document).on('click', '#side-tools [data-tool]', function () {
    const t = this.dataset.tool;
    if (t === 'noti') { if (window.siteNoti) window.siteNoti.toggle(this); return; }   // 옆에 팝업 카드 (서랍은 그대로)
    if (t === 'bgm') { if (window.siteBgm) window.siteBgm.button(); return; }   // 브금: 켜기 · 최소화 ↔ 펼치기 (꾹: 모양 · 자리 · 닫기)
    closeSide();
    if (t === 'edit' && window.siteEdit) window.siteEdit.toggle();
    if (t === 'design' && window.siteSettings) window.siteSettings.open('design');
    if (t === 'settings' && window.siteSettings) window.siteSettings.open('cate');
});

// 주소창의 해시(#)를 분석해서 맞는 페이지를 찾아 대령하는 함수
// 주소는 #카테고리 그대로 (예쁘게). ?c=카테고리 로 들어와도 그 카테고리로 열고, 주소는 #카테고리로 정리
function setCatUrl(hash) {
    if (!location.search.includes('c=')) return;
    history.replaceState(history.state, '', location.pathname + (hash ? '#' + hash : ''));
}

function initPageLoad() {
    const qc = /[?&]c=([^&#]+)/.exec(location.search);
    const currentHash = window.location.hash.replace('#', '') || (qc ? decodeURIComponent(qc[1]) : '');
    let targetPage = 'category/home.html'; // 기본값 (홈, 설정의 '처음 열 화면')
    const start = typeof CATEGORIES !== 'undefined' && CATEGORIES.find(cat => cat.hash === window.SITE_START && cat.active);
    if (start) targetPage = start.path;

    if (currentHash && typeof CATEGORIES !== 'undefined') {
        const matched = CATEGORIES.find(cat => cat.hash === (isFriendReq(currentHash) ? 'insta' : currentHash) && cat.active);
        if (matched) {
            targetPage = matched.path;
        }
    }
    const cur = typeof CATEGORIES !== 'undefined' && CATEGORIES.find(cat => cat.path === targetPage);
    if (cur && !isFriendReq(currentHash)) setCatUrl(cur.hash);
    loadPage(targetPage);
}

// 메뉴판 클릭 시 주소창 꼬리표를 바꾸고 화면을 전환하는 중계 함수
window.loadPageByHash = loadPageByHash;
//  카테고리를 옮길 때마다 방문 기록을 하나씩 쌓음 → 뒤로가기(브라우저 · 스와이프 · 화면 안 뒤로 버튼) = 그 전 화면
function loadPageByHash(hashName) {
    if (typeof CATEGORIES === 'undefined') return;
    const matched = CATEGORIES.find(cat => cat.hash === hashName);
    if (!matched) return;
    if (location.hash !== '#' + hashName) {
        const depth = (history.state && history.state.catDepth) || 0;
        history.pushState({ catDepth: depth + 1 }, '', location.pathname + location.search + '#' + hashName);
        try { window.dispatchEvent(new HashChangeEvent('hashchange')); } catch (e) {}   // 열려 있던 화면이 정리할 수 있게 (예전과 같은 신호)
    }
    setCatUrl(hashName);
    loadPage(matched.path);
}
// 화면 안 '뒤로 · 닫기' 버튼: 이 사이트 안에서 온 화면이 있으면 거기로, 처음 연 화면(웹앱 · 알림으로 바로 연 것)이면 토끼굴로
window.catCanBack = () => !!(history.state && history.state.catDepth > 0);
window.goBackCat = function (fallback) {
    fallback = fallback || 'home';
    if (window.catCanBack()) history.back();
    else if (location.hash.replace('#', '') !== fallback) loadPageByHash(fallback);
};
// 인스타 친구 요청 링크 (#ffreq=코드): 인스타를 열면 insta-friends 가 읽고 주소를 #insta 로 정리
function isFriendReq(h) { return /^#?(ffreq=|access_token=|error_description=)/.test(h || ''); }   // + 공용 서버 로그인하고 돌아옴
window.addEventListener('hashchange', function () {
    if (!isFriendReq(location.hash) || typeof CATEGORIES === 'undefined') return;
    const m = CATEGORIES.find(cat => cat.hash === 'insta');
    if (m && m.path !== curPage) loadPage(m.path);
});
// 뒤로 · 앞으로 가기: 주소의 카테고리를 다시 엶
window.addEventListener('popstate', function () {
    if (typeof CATEGORIES === 'undefined') return;
    const h = location.hash.replace('#', '') || 'home';
    const m = CATEGORIES.find(cat => cat.hash === h);
    if (m && m.path !== curPage) loadPage(m.path);
});

// 김민정 · 마이홈 · 다이어리는 화면 가득 쓰는 게임 화면: 헤더를 얇게 하고 헤더 높이를 CSS에 알려 줌
const GAME_PAGES = /category\/(minjung|status|message|talk|myhome|diary|javier|simple|insta)\//;
function setHeaderHeight() {
    const h = document.getElementById('header');
    if (h) document.documentElement.style.setProperty('--hdr-h', h.offsetHeight + 'px');
}
window.addEventListener('resize', setHeaderHeight);
window.addEventListener('load', setHeaderHeight);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(setHeaderHeight);   // 아이콘 글꼴이 늦게 와도 높이 다시 잼

let curPage = null;   // 지금 열린 화면 (뒤로가기 때 같은 화면이면 다시 안 불러옴)
function loadPage(url) {
    curPage = url;
    const contentArea = $('#content-area');
    markMenu(url);
    closeSide();
    document.body.classList.toggle('is-home', url === 'category/home.html');
    if (window.siteEdit && window.siteEdit.isOn()) window.siteEdit.stop(false);
    // 홈 화면(웹앱) 사진·이름은 지금 카테고리 것으로, 설정 톱니바퀴는 토끼굴 메인에서만
    if (window.siteSettings) {
        const cat = typeof CATEGORIES !== 'undefined' && CATEGORIES.find(c => c.path === url);
        window.siteSettings.identity(cat ? cat.hash : 'home');
        window.siteSettings.showGear(url === 'category/home.html');
    }
    const game = GAME_PAGES.test(url);
    document.body.classList.toggle('game-page', game);
    setHeaderHeight();
    const first = !contentArea.children().length;
    if (first && !game) { const sd = document.getElementById('side'); if (sd) { sd.classList.add('intro'); setTimeout(() => sd.classList.remove('intro'), 900); } }
    // 화면 전환 (Gravity 스킨의 '부드러운 화면 전환'처럼): 하얀 막이 살짝 덮였다가 → 새 화면을 그린 뒤 천천히 걷힘
    // 불러오기는 막이 덮이는 동안 같이 시작 (기다림이 안 늘게)
    const veil = pageVeil(PINK_PAGES.test(url));
    const covered = veil.cover(first);
    const shown = Date.now();   // 처음 열 때는 하얗게 시작해서 천천히 드러남
    const got = $.ajax({ url: url, dataType: 'html', cache: false });
    Promise.all([covered, got]).then(([, data]) => {
        if (curPage !== url) return;
        window.__pageHold = null; window.__pageReady = null;
        contentArea.stop(true, true).html(data).css('opacity', '').show();
        if (window.siteEdit) window.siteEdit.apply(contentArea[0]);
        if (!first) window.scrollTo(0, 0);
        // 화면이 '다 그렸어요'(window.__pageReady)를 알릴 때까지 막을 덮어 둠 (메시지 · 대화: 기록 · 테마 · 그림 다 놓인 뒤) · 늦어도 8초
        const hold = window.__pageHold || Promise.resolve();
        Promise.race([hold, new Promise(r => setTimeout(r, 8000))]).then(() => {
            if (curPage !== url) return;
            veil.reveal(Math.max(game ? 160 : 60, VEIL_MIN - (Date.now() - shown)));
        });   // 토끼가 한 바퀴 보일 만큼은 · 게임 화면은 그림 · 글꼴 자리 잡을 틈도
    }, () => {
        if (curPage !== url) return;
        contentArea.css('opacity', '').html('<p style="text-align:center; padding-top:50px; color:var(--sub-color);">내용을 불러오지 못했습니다.</p>').show();
        veil.reveal(0);
    });
}
// 하얀 막 (사이트 바탕색) + 가운데 토끼 줄 (Status 로딩과 같은 그림): 대화 · 김민정 · 마이홈 · Status · 다이어리는 핑크, 나머지는 검정
//   cover() 덮기 → 끝나면 resolve · reveal(ms) 그만큼 기다렸다가 걷기
const PINK_PAGES = /category\/(talk|minjung|myhome|status|diary)\//;
const VEIL_MIN = 1320;   // 토끼 줄이 하나씩 다 나온 뒤(약 1.15초) 잠깐 있다가 걷힘
const BUN_ROW = '<div class="bun-row"><b style="--i:0"></b><svg style="--i:1" viewBox="0 0 38 36" aria-hidden="true"><path d="M17 20C15 14 16 10 18 10S21 15 20.5 20"/><path d="M21.5 20C22 14 24 11 26 12S25.5 17 24 21"/><path d="M6 33.5C3 33.5 3 27 8 25C11 21 16 20 22 20C29 20 33 24 33 28.5C33 32 31 33.5 28 33.5Z"/><circle class="e" cx="26" cy="26.5" r=".9"/></svg><svg style="--i:2" viewBox="0 0 38 36" aria-hidden="true"><path d="M21 15C19 8 20 3 22.5 3S26 9 25 15"/><path d="M25.5 15.5C26 8 28.5 4.5 30.5 5.5S30.5 12 28.5 16.5"/><path d="M9 33C3.5 33 3.5 24 10 21.5C13 17 18 15 24.5 15C31 15 34 19.5 33.5 24.5C33.5 28.5 31 30.5 28 31C29.5 32 29 33.5 27 33.5Z"/><circle class="e" cx="28.5" cy="22" r=".9"/></svg><b style="--i:3"></b><b style="--i:4"></b><svg style="--i:5" viewBox="0 0 38 36" class="f" aria-hidden="true"><path d="M21 15C19 8 20 3 22.5 3S26 9 25 15"/><path d="M25.5 15.5C26 8 28.5 4.5 30.5 5.5S30.5 12 28.5 16.5"/><path d="M9 33C3.5 33 3.5 24 10 21.5C13 17 18 15 24.5 15C31 15 34 19.5 33.5 24.5C33.5 28.5 31 30.5 28 31C29.5 32 29 33.5 27 33.5Z"/><circle class="e" cx="28.5" cy="22" r=".9"/></svg><b style="--i:6"></b><b style="--i:7"></b><svg style="--i:8" viewBox="0 0 38 36" aria-hidden="true"><path d="M19 12C17 5 18 1.5 20 1.5S23 6 22.5 12"/><path d="M23 12C23.5 5 26 2 28 3S27.5 9 25.5 13"/><path d="M14 34C12 34 12 31 14 30C13 25 14 18 17 14.5C19 12 24 11.5 26.5 14C29 16.5 28.5 20 27 22C30 25 30.5 30 28.5 32C30 32.5 30 34 28 34Z"/><circle class="e" cx="24.5" cy="17" r=".9"/></svg><b style="--i:9"></b><svg style="--i:10" viewBox="0 0 38 36" aria-hidden="true"><path d="M21 15C19 8 20 3 22.5 3S26 9 25 15"/><path d="M25.5 15.5C26 8 28.5 4.5 30.5 5.5S30.5 12 28.5 16.5"/><path d="M9 33C3.5 33 3.5 24 10 21.5C13 17 18 15 24.5 15C31 15 34 19.5 33.5 24.5C33.5 28.5 31 30.5 28 31C29.5 32 29 33.5 27 33.5Z"/><circle class="e" cx="28.5" cy="22" r=".9"/></svg><b style="--i:11"></b></div>';
function pageVeil(pink) {
    let v = document.getElementById('page-veil');
    if (!v) { v = document.createElement('div'); v.id = 'page-veil'; v.setAttribute('aria-hidden', 'true'); v.innerHTML = BUN_ROW; document.body.appendChild(v); }
    v.classList.toggle('pink', !!pink);
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    return {
        cover(now) {
            clearTimeout(v._t);
            if (v.classList.contains('on')) return Promise.resolve();
            v.classList.remove('out');
            if (now) { v.classList.add('on', 'now'); void v.offsetWidth; v.classList.remove('now'); return Promise.resolve(); }
            void v.offsetWidth; v.classList.add('on');
            return new Promise(res => setTimeout(res, reduce ? 0 : 200));
        },
        reveal(wait) {
            clearTimeout(v._t);
            const go = () => {   // 막이 걷히면서 새 화면이 살짝 떠오르듯 (빡 켜지지 않게)
                const ca = document.getElementById('content-area');
                if (ca && !reduce) { ca.classList.add('pv-enter'); void ca.offsetWidth; ca.classList.add('pv-go'); ca.classList.remove('pv-enter'); setTimeout(() => ca.classList.remove('pv-go'), 900); }
                v.classList.add('out'); v.classList.remove('on');
            };
            v._t = setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(go)), wait || 0);
        }
    };
}

function setTheme(themeName) {
    try { localStorage.setItem('theme', themeName); } catch (e) {}
    const r = document.documentElement;
    r.classList.toggle('theme-dark', themeName === 'theme-dark');
    r.classList.toggle('theme-light', themeName !== 'theme-dark');
    const b = document.getElementById('btn-theme');
    if (b) b.setAttribute('aria-checked', themeName === 'theme-dark' ? 'true' : 'false');
}
window.setTheme = setTheme;

function toggleTheme() {
    setTheme(document.documentElement.classList.contains('theme-dark') ? 'theme-light' : 'theme-dark');
}
window.toggleTheme = toggleTheme;

(function () {
    let t = 'theme-light'; try { t = localStorage.getItem('theme') === 'theme-dark' ? 'theme-dark' : 'theme-light'; } catch (e) {}
    setTheme(t);
})();
/* 🚨 맨 마지막에 있던 불필요한 닫는 괄호 } 제거됨 (스크립트 오류 원인) */

// ==========================================================================
// 휴대폰: 확대 안 되게 (입력칸 자동 확대 · 두 손가락 확대 · 두 번 톡 확대 모두 막음)
// ==========================================================================
(function () {
    var VP = 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no';
    var m = document.querySelector('meta[name="viewport"]');
    if (m) m.setAttribute('content', VP);
    // 아이폰 사파리는 user-scalable=no 를 무시하고 두 손가락 확대를 허용해서 직접 막음
    ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (t) {
        document.addEventListener(t, function (e) { e.preventDefault(); }, { passive: false });
    });
    document.addEventListener('touchmove', function (e) { if (e.touches && e.touches.length > 1 && !e.target.closest('#mh-stage')) e.preventDefault(); }, { passive: false });
    // 두 번 톡 확대는 style.css 의 touch-action: manipulation 으로 막음 (버튼 빠르게 두 번 누르기는 그대로)
})();

// ==========================================================================
// 웹앱 알림(하시온 메시지): 알림 받는 일꾼(sw.js) 등록 + 알림을 누르면 그 화면으로
//   메시지·전화 → #message · 대화 → #talk · 편지·알림 → #minjung (지금 그 화면이면 다시 불러오지 않고 그 자리에서)
// ==========================================================================
(function () {
    var CAT = { Message: 'message', Call: 'message', Status: 'talk', Letter: 'minjung', Notice: 'minjung' };
    function openSion(tab) {
        tab = CAT[tab] ? tab : 'Message';
        var cat = CAT[tab];
        (window.vault ? window.vault.ready : Promise.resolve()).then(function () {
            if (location.hash === '#' + cat && window.__openSion) { window.__openSion(tab); return; }
            try { sessionStorage.setItem('sion_open', tab); } catch (e) {}
            loadPageByHash(cat);
        });
    }
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('sw.js').catch(function (e) { console.warn('sw', e); });
        navigator.serviceWorker.addEventListener('message', function (e) {
            if (e.data && e.data.sion) openSion(e.data.sion);
            else if (e.data && e.data.sionPush && window.__sionPush) window.__sionPush();   // 알림이 왔을 때 열려 있는 화면도 새로 불러옴
        });
    }
    // 앱이 닫혀 있다가 알림으로 열렸을 때: 주소의 ?sion=Message
    var m = /[?&]sion=(Message|Letter|Notice|Call|Status)/.exec(location.search);
    if (m) {
        try { sessionStorage.setItem('sion_open', m[1]); } catch (e) {}
        history.replaceState(null, '', location.pathname + '#' + CAT[m[1]]);
    }
})();

/* 버튼 누르면: 포인트색이 살짝 비쳤다가 돌아옴 (눌렸다는 표시 · 모든 화면) */
(function () {
    document.addEventListener('pointerdown', function (e) {
        var b = e.target.closest && e.target.closest('button, [role="button"], .btn');
        if (!b || b.disabled) return;
        b.classList.remove('tapflash', 'tapback'); void b.offsetWidth; b.classList.add('tapflash');
        clearTimeout(b._tf); b._tf = setTimeout(function () { b.classList.add('tapback'); b.classList.remove('tapflash'); setTimeout(function () { b.classList.remove('tapback'); }, 320); }, 180);
    }, true);
})();
