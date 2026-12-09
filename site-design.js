/* ==========================================================================
   site-design.js — 메뉴 → 디자인 (글꼴 · 크기 · 줄 간격 · 둥글기 · 너비 · 색 · 움직임)
   - 고르면 바로 화면에 보이고, 저장하면 data/site.json 의 design 에 (모든 기기)
     토큰이 없으면 이 기기에만 기억 (localStorage 'site_design')
   - 기본값은 theme.css 와 같음. 여기서 고른 값이 theme.css 를 덮어씀 (<style id="site-design">)
   - <head>에서 바로 읽혀서 화면을 그리기 전에 적용됨 (깜빡임 없음)
   ========================================================================== */
(function () {
    var CACHE = 'site_design';
    var GF = 'https://fonts.googleapis.com/css2?family=';
    var KO = {
        pretendard:   { label: 'Pretendard (기본)', css: "'Pretendard Variable', Pretendard" },
        'noto-sans':  { label: '본고딕 (Noto Sans)', css: "'Noto Sans KR'", href: GF + 'Noto+Sans+KR:wght@400;500;600;700&display=swap' },
        plex:         { label: 'IBM Plex Sans', css: "'IBM Plex Sans KR'", href: GF + 'IBM+Plex+Sans+KR:wght@400;500;600;700&display=swap' },
        'gowun-dodum':{ label: '고운돋움', css: "'Gowun Dodum'", href: GF + 'Gowun+Dodum&display=swap' },
        'noto-serif': { label: '본명조 (Noto Serif)', css: "'Noto Serif KR'", href: GF + 'Noto+Serif+KR:wght@400;500;600;700&display=swap' },
        'nanum-myeongjo': { label: '나눔명조', css: "'Nanum Myeongjo'", href: GF + 'Nanum+Myeongjo:wght@400;700;800&display=swap' },
        'gowun-batang': { label: '고운바탕', css: "'Gowun Batang'", href: GF + 'Gowun+Batang:wght@400;700&display=swap' }
    };
    var EN = {
        inter:    { label: 'Inter (기본)', css: "'Inter'", href: GF + 'Inter:wght@400;500;600;700&display=swap' },
        same:     { label: '한글 글꼴 그대로', css: '' },
        'dm-sans':{ label: 'DM Sans', css: "'DM Sans'", href: GF + 'DM+Sans:wght@400;500;600;700&display=swap' },
        lora:     { label: 'Lora (세리프)', css: "'Lora'", href: GF + 'Lora:wght@400;500;600;700&display=swap' },
        garamond: { label: 'EB Garamond', css: "'EB Garamond'", href: GF + 'EB+Garamond:wght@400;500;600;700&display=swap' }
    };
    var COLOR_KEYS = [
        ['bg', '배경'], ['sub', '칸 바탕'], ['font', '글자'], ['fontSub', '보조 글자'],
        ['primary', '포인트'], ['border', '구분선'], ['hl', '형광펜'], ['hlInk', '오늘 표시']
    ];
    // theme.css 와 같은 값
    var DEF = {
        ko: 'pretendard', en: 'inter', size: 14, line: 1.75, letter: -0.01, round: 6, width: 680, sbPc: true, motion: 'on',
        light: { bg: '#ffffff', sub: '#f8f8f8', font: '#534f5e', fontSub: '#8b939b', primary: '#7bad38', border: '#edeff3', hl: '#fdedf4', hlInk: '#d04978' },
        dark:  { bg: '#272727', sub: '#2f2f2f', font: '#ececec', fontSub: '#9a9a9a', primary: '#8fbf4d', border: '#3c3c3c', hl: '#5a3442', hlInk: '#f08bb0' }
    };
    var root = document.documentElement;
    var saved = null;      // 저장된 값 (창에서 취소하면 여기로)

    function clone(o) { return JSON.parse(JSON.stringify(o)); }
    function full(d) {
        var o = clone(DEF);
        if (d && typeof d === 'object') {
            Object.keys(DEF).forEach(function (k) {
                if (k === 'light' || k === 'dark') { if (d[k]) Object.keys(DEF[k]).forEach(function (c) { if (/^#[0-9a-f]{6}$/i.test(d[k][c] || '')) o[k][c] = d[k][c]; }); }
                else if (d[k] !== undefined && d[k] !== null) o[k] = d[k];
            });
        }
        if (!KO[o.ko]) o.ko = DEF.ko;
        if (!EN[o.en]) o.en = DEF.en;
        return o;
    }
    // 기본값과 다른 것만 (저장 파일을 작게)
    function diff(d) {
        var o = {};
        Object.keys(DEF).forEach(function (k) {
            if (k === 'light' || k === 'dark') {
                var c = {}; Object.keys(DEF[k]).forEach(function (x) { if (d[k][x].toLowerCase() !== DEF[k][x]) c[x] = d[k][x].toLowerCase(); });
                if (Object.keys(c).length) o[k] = c;
            } else if (d[k] !== DEF[k]) o[k] = d[k];
        });
        return o;
    }
    function lum(hex) {
        var n = parseInt(hex.slice(1), 16), c = [n >> 16 & 255, n >> 8 & 255, n & 255].map(function (v) { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); });
        return .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
    }
    function mix(a, b, t) {
        var x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16);
        var r = function (s) { return Math.round(((x >> s) & 255) * (1 - t) + ((y >> s) & 255) * t); };
        return '#' + [r(16), r(8), r(0)].map(function (v) { return v.toString(16).padStart(2, '0'); }).join('');
    }
    function loadFont(href) {
        if (!href || document.querySelector('link[data-font="' + href + '"]')) return;
        var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; l.setAttribute('data-font', href);
        document.head.appendChild(l);
    }
    function colors(c) {
        return '--color-bg:' + c.bg + ';--color-content-sub:' + c.sub + ';--color-font:' + c.font + ';--color-font-sub:' + c.fontSub +
            ';--color-primary:' + c.primary + ';--color-icon:' + (lum(c.primary) > .55 ? '#1d1d1d' : '#ffffff') + ';--color-border:' + c.border +
            ';--color-select-font:' + c.primary + ';--color-select-bg:' + mix(c.bg, c.primary, .14) + ';--color-hl:' + c.hl + ';--color-hl-ink:' + c.hlInk + ';';
    }
    function apply(d) {
        d = full(d);
        var ko = KO[d.ko], en = EN[d.en];
        loadFont(ko.href); loadFont(en.href);
        var css = 'html:root{' +
            '--font-ko:' + ko.css + ';--font-en:' + (en.css || ko.css) + ';' +
            '--font-size:' + d.size + 'px;--line-h:' + d.line + ';--letter:' + d.letter + 'em;--round:' + d.round + 'px;--content-width:' + d.width + 'px;' +
            '--duration:' + (d.motion === 'fast' ? '.18s' : d.motion === 'off' ? '0s' : '.3s') + ';}' +
            'html:root.theme-light{' + colors(d.light) + '}' +
            'html:root.theme-dark{' + colors(d.dark) + '}';
        var st = document.getElementById('site-design');
        if (!st) { st = document.createElement('style'); st.id = 'site-design'; document.head.appendChild(st); }
        st.textContent = css;
        root.classList.toggle('sb-pc', !!d.sbPc);
        root.classList.toggle('no-motion', d.motion === 'off');
        if (window.dispatchEvent) try { window.dispatchEvent(new Event('site-design')); } catch (e) {}
    }
    function readCache() { try { return JSON.parse(localStorage.getItem(CACHE) || 'null'); } catch (e) { return null; } }
    function writeCache(d) { try { d ? localStorage.setItem(CACHE, JSON.stringify(d)) : localStorage.removeItem(CACHE); } catch (e) {} }

    saved = full(readCache());
    apply(saved);

    // 저장소에서 받은 값 (site-settings.js 가 data/site.json 을 읽고 부름)
    function setRemote(d) {
        var n = full(d);
        if (JSON.stringify(n) === JSON.stringify(saved)) return;
        if (document.querySelector('.dz-grid')) return;   // 창에서 고치는 중이면 건드리지 않음
        saved = n; writeCache(diff(n)); apply(n);
    }

    /* ---------------- 디자인 탭 (설정 창 안) ---------------- */
    // 포인트 색 바로 고르기: [이름, 라이트, 다크]
    var POINTS = [
        ['연두 (기본)', '#7bad38', '#8fbf4d'], ['딸기', '#d4728c', '#e58aa3'], ['장미', '#d04978', '#e7709a'],
        ['살구', '#e08a4f', '#eba06c'], ['노랑', '#d6a531', '#e2b94f'], ['민트', '#3fa58f', '#5cbaa5'],
        ['하늘', '#4a90d9', '#6aa6e6'], ['라벤더', '#8a72c9', '#a08ad8'], ['먹', '#3f3d44', '#d8d6dc']
    ];
    var draft = null, mode = 'light';
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function opts(map, cur) { return Object.keys(map).map(function (k) { return '<option value="' + k + '"' + (k === cur ? ' selected' : '') + '>' + esc(map[k].label) + '</option>'; }).join(''); }
    function range(key, label, min, max, step, val, unit) {
        return '<div class="dz-row"><label for="dz-' + key + '">' + label + '</label><input id="dz-' + key + '" type="range" data-dz="' + key + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '"><span class="dz-val" data-v="' + key + '">' + fmt(key, val) + '</span></div>';
    }
    function fmt(k, v) {
        v = Number(v);
        if (k === 'size' || k === 'round' || k === 'width') return v + 'px';
        if (k === 'letter') return (v > 0 ? '+' : '') + v.toFixed(3).replace(/0+$/, '').replace(/\.$/, '') + 'em';
        return v.toFixed(2).replace(/0$/, '');
    }
    function html() {
        var d = draft, c = d[mode];
        return '<p class="ss-hint">고르면 바로 화면에 보여요. <b>저장</b>하면 모든 기기에 같이 적용돼요. 김민정 · 마이홈 · 다이어리 같은 화면은 자기 디자인을 그대로 써요.</p>' +
            '<div class="ss-sec">포인트 색</div><div class="dz-grid">' +
                '<div class="dz-swatches">' + POINTS.map(function (p) {
                    var on = d.light.primary.toLowerCase() === p[1];
                    return '<button type="button" class="dz-sw' + (on ? ' on' : '') + '" data-dz-point="' + p[1] + '" data-dark="' + p[2] + '" style="--sw:' + p[1] + '" title="' + p[0] + '" aria-label="' + p[0] + '"></button>';
                }).join('') +
                    '<label class="dz-sw dz-sw-custom" title="직접 고르기"><input type="color" data-dz-point-custom value="' + d.light.primary + '"></label>' +
                '</div>' +
                '<p class="ss-hint" style="margin:0">버튼 · 선택된 메뉴 · 링크 강조에 쓰여요. 라이트 · 다크 둘 다 바뀌어요.</p>' +
            '</div>' +
            '<div class="ss-sec">글꼴</div><div class="dz-grid">' +
                '<div class="dz-row"><label for="dz-ko">한글</label><select id="dz-ko" data-dz="ko">' + opts(KO, d.ko) + '</select></div>' +
                '<div class="dz-row"><label for="dz-en">영문 · 숫자</label><select id="dz-en" data-dz="en">' + opts(EN, d.en) + '</select></div>' +
                range('size', '글자 크기', 12, 18, .5, d.size) +
                range('line', '줄 간격', 1.4, 2.3, .05, d.line) +
                range('letter', '자간', -0.04, 0.04, .005, d.letter) +
            '</div>' +
            '<div class="ss-sec">모양</div><div class="dz-grid">' +
                range('round', '둥글기', 0, 16, 1, d.round) +
                range('width', '본문 너비', 520, 900, 20, d.width) +
                '<div class="dz-row"><span class="dz-lb">PC 사이드바</span><span class="ss-hint" style="margin:0;flex:1">넓은 화면에서 왼쪽에 펼쳐 두기</span><label class="ss-switch"><input type="checkbox" data-dz="sbPc"' + (d.sbPc ? ' checked' : '') + '><i></i></label></div>' +
                '<div class="dz-row"><span class="dz-lb">움직임</span><div class="dz-seg">' +
                    [['on', '부드럽게'], ['fast', '빠르게'], ['off', '끄기']].map(function (m) { return '<button type="button" data-dz-motion="' + m[0] + '" class="' + (d.motion === m[0] ? 'on' : '') + '">' + m[1] + '</button>'; }).join('') +
                '</div></div>' +
            '</div>' +
            '<div class="ss-sec">색</div><div class="dz-grid">' +
                '<div class="dz-row"><div class="dz-seg">' +
                    '<button type="button" data-dz-mode="light" class="' + (mode === 'light' ? 'on' : '') + '">라이트</button>' +
                    '<button type="button" data-dz-mode="dark" class="' + (mode === 'dark' ? 'on' : '') + '">다크</button>' +
                '</div></div>' +
                '<div class="dz-colors">' + COLOR_KEYS.map(function (k) {
                    return '<label class="dz-color"><input type="color" data-dz-color="' + k[0] + '" value="' + c[k[0]] + '"><span>' + k[1] + '<small>' + c[k[0]] + '</small></span></label>';
                }).join('') + '</div>' +
            '</div>' +
            '<div class="dz-preview"><b>당신에게 닿는 모든 문장이 따뜻하기를.</b>특별하지 않은 것들이 특별해지는 순간을 생각합니다. <i>포인트</i><br><small>2026. 12. 09 · 보조 글자</small></div>';
    }
    function mount(box) {
        draft = clone(saved);
        mode = root.classList.contains('theme-dark') ? 'dark' : 'light';
        box.innerHTML = html();
        box.oninput = function (e) {
            var t = e.target, k = t.dataset.dz, ck = t.dataset.dzColor;
            if (t.hasAttribute('data-dz-point-custom')) { draft.light.primary = t.value; draft.dark.primary = t.value; apply(draft); return; }
            if (ck) { draft[mode][ck] = t.value; var sm = t.parentNode.querySelector('small'); if (sm) sm.textContent = t.value; return apply(draft); }
            if (!k) return;
            if (t.type === 'checkbox') draft[k] = t.checked;
            else if (t.type === 'range') { draft[k] = Number(t.value); var v = box.querySelector('[data-v="' + k + '"]'); if (v) v.textContent = fmt(k, t.value); }
            else draft[k] = t.value;
            apply(draft);
        };
        box.onchange = box.oninput;
        box.onclick = function (e) {
            var b = e.target.closest('[data-dz-mode],[data-dz-motion],[data-dz-point]'); if (!b) return;
            if (b.dataset.dzPoint) { draft.light.primary = b.dataset.dzPoint; draft.dark.primary = b.dataset.dark; apply(draft); }
            else if (b.dataset.dzMode) {
                mode = b.dataset.dzMode;
                // 고르는 쪽 색을 바로 보이게 테마도 같이
                if (window.setTheme) window.setTheme(mode === 'dark' ? 'theme-dark' : 'theme-light');
            } else { draft.motion = b.dataset.dzMotion; apply(draft); }
            var top = box.parentNode.scrollTop; box.innerHTML = html(); box.parentNode.scrollTop = top;
        };
    }
    function reset(box) { draft = clone(DEF); apply(draft); var top = box.parentNode.scrollTop; box.innerHTML = html(); box.parentNode.scrollTop = top; }
    function cancel() { draft = null; apply(saved); }
    function dirty() { return !!draft && JSON.stringify(draft) !== JSON.stringify(saved); }
    // 저장: 이 기기 + (토큰이 있으면) 저장소
    function save() {
        if (!draft) return Promise.resolve('none');
        var d = clone(draft), small = diff(d);
        saved = d; writeCache(small); apply(d);
        if (!window.ghdb || !window.ghdb.hasToken()) return Promise.resolve('local');
        var j = {}; j['data/site.json'] = { fallback: {}, mutate: function (cur) { cur = cur && typeof cur === 'object' ? cur : {}; cur.design = small; cur.updated_at = new Date().toISOString(); return cur; } };
        return window.ghdb.repo().commit('설정: 디자인', {}, j).then(function () { return 'repo'; });
    }

    window.siteDesign = { apply: apply, setRemote: setRemote, mount: mount, reset: reset, cancel: cancel, save: save, dirty: dirty, current: function () { return clone(saved); }, DEF: DEF };
})();
