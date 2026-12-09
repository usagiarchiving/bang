/* AI 카테고리: 사용량 · 비용 + BANG (캐릭터 · 모델 설정)
   - 사용량: data/ai/usage.json (letter.yml · insta.yml 이 AI 를 부를 때마다 한 줄씩 · usage.py)
     아직 파일이 없으면 .github/ai-usage-backfill.json (12월 초 Actions 실행 기록에서 되살린 것) 을 대신 보여 줌
   - 단가: data/ai/prices.json — 모델별 $/100만 토큰 · 사진 1장 · 환율 · 요금 안 나오는 키
   - BANG: 김민정 화면 코드를 그대로 불러서 BANG 창만 이 페이지 안에 (window.__mjOnly = 'bang') */
(function () {
    const page = document.getElementById('ai-page');
    if (!page || !window.ghdb) return;
    const repo = window.ghdb.repo();
    const USAGE = 'data/ai/usage.json', PRICES = 'data/ai/prices.json', BACKFILL = '.github/ai-usage-backfill.json';
    const $u = document.getElementById('ai-usage'), $b = document.getElementById('ai-bang');

    /* ---------------- 탭 ---------------- */
    const TAB_KEY = 'ai_tab';
    let bangLoaded = false;
    function setTab(t) {
        page.querySelectorAll('[data-ai-tab]').forEach(b => { const on = b.dataset.aiTab === t; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
        page.querySelectorAll('[data-panel]').forEach(p => { p.hidden = p.dataset.panel !== t; });
        try { sessionStorage.setItem(TAB_KEY, t); } catch (e) {}
        if (t === 'bang' && !bangLoaded) {
            bangLoaded = true;
            window.__mjOnly = 'bang';
            window.__mjCat = 'ai';
            window.__mjEmbedClose = null;
            $b.innerHTML = '<div class="ai-empty">불러오는 중…</div>';
            $($b).load('category/minjung/index.html?v=130');
        }
    }
    page.addEventListener('click', e => { const b = e.target.closest('[data-ai-tab]'); if (b) setTab(b.dataset.aiTab); });
    let first = 'usage';
    try { first = sessionStorage.getItem(TAB_KEY) || 'usage'; } catch (e) {}
    if (sessionStorage.getItem('ai_open') === 'bang') { first = 'bang'; sessionStorage.removeItem('ai_open'); }

    /* ---------------- 값 다루기 ---------------- */
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const num = n => Math.round(n || 0).toLocaleString('ko-KR');
    const big = n => { n = n || 0; if (n >= 1e8) return (n / 1e8).toFixed(n >= 1e9 ? 0 : 1).replace(/\.0$/, '') + '억'; if (n >= 1e4) return (n / 1e4).toFixed(n >= 1e5 ? 0 : 1).replace(/\.0$/, '') + '만'; return num(n); };
    const usd = v => v == null ? '' : '$' + (v < 0.01 && v > 0 ? v.toFixed(4) : v < 10 ? v.toFixed(2) : v.toFixed(1));
    const krw = v => v == null ? '' : '₩' + num(v);
    const CAT = { chat: '대화', status: 'Status', proactive: '먼저 연락', letter: '편지', reply: '편지 답장', call: '전화', insta: '인스타 글', insta_img: '인스타 사진', etc: '정리 · 기타', '': '기타' };
    const catName = c => CAT[c || ''] || c;
    const shortModel = m => String(m || '?').replace(/^models\//, '');
    const when = at => { const d = new Date(at); if (isNaN(d)) return at || ''; const p = x => String(x).padStart(2, '0'); return `${p(d.getMonth() + 1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
    const monthName = k => { const [y, m] = k.split('-'); return `${y}년 ${+m}월`; };

    // 브라우저에서도 usage.py 의 merge 와 같은 모양으로 (백필 파일만 있을 때)
    function monthsOf(items) {
        const months = {};
        items.forEach(r => {
            const m = (months[(r.at || '').slice(0, 7)] = months[(r.at || '').slice(0, 7)] || {});
            const x = (m[r.model || '?'] = m[r.model || '?'] || { n: 0, fail: 0, in: 0, out: 0, think: 0, img: 0, unk: 0, keys: {} });
            if (r.ok) x.n++; else x.fail++;
            if (r.in == null && r.ok) x.unk++;
            ['in', 'out', 'think', 'img'].forEach(k => { x[k] += +r[k] || 0; });
            if (r.ok) {
                const kk = (x.keys[r.key || '?'] = x.keys[r.key || '?'] || { n: 0, in: 0, out: 0, think: 0, img: 0 });
                kk.n++; ['in', 'out', 'think', 'img'].forEach(k => { kk[k] += +r[k] || 0; });
            }
        });
        return months;
    }

    /* ---------------- 단가 ---------------- */
    // 기본값은 아는 모델만 (구글 공개 가격 · 바뀔 수 있음) — 모르는 모델은 '단가 모름', 아래에서 직접 적으면 됨
    const DEF_PRICES = {
        usd_krw: 1450,
        free_keys: [],
        models: {
            'gemini-2.5-pro': { in: 1.25, out: 10 },
            'gemini-2.5-flash': { in: 0.3, out: 2.5 },
            'gemini-2.5-flash-lite': { in: 0.1, out: 0.4 },
            'gemini-2.5-flash-image': { in: 0.3, img: 0.039 },
            'gemini-3-pro-preview': { in: 2, out: 12 },
            'gemini-3-pro-image-preview': { in: 2, img: 0.134 }
        }
    };
    let prices = JSON.parse(JSON.stringify(DEF_PRICES));
    const priceOf = m => (prices.models || {})[m] || null;
    const hasPrice = p => p && ['in', 'out', 'img'].some(k => p[k] !== '' && p[k] != null && !isNaN(+p[k]));
    // 한 모델 합계의 비용 (무료 키 몫은 빼고) — 단가가 없으면 null
    function costOf(model, x) {
        const p = priceOf(model);
        if (!hasPrice(p)) return null;
        const free = prices.free_keys || [];
        const keys = x.keys && Object.keys(x.keys).length ? x.keys : { '?': x };
        let c = 0;
        Object.keys(keys).forEach(k => {
            if (free.includes(k)) return;
            const v = keys[k];
            c += (+v.in || 0) * (+p.in || 0) / 1e6 + ((+v.out || 0) + (+v.think || 0)) * (+p.out || 0) / 1e6 + (+v.img || 0) * (+p.img || 0);
        });
        return c;
    }

    /* ---------------- 불러오기 ---------------- */
    let usage = null, fromBackfill = false, loadErr = '';
    const ui = { month: 'all', only: 'all', shown: 40, editing: false };
    async function load() {
        loadErr = '';
        try {
            const [u, p] = await Promise.all([repo.readJSON(USAGE, null).catch(e => { loadErr = e.message || String(e); return null; }), repo.readJSON(PRICES, null).catch(() => null)]);
            if (p && typeof p === 'object') prices = Object.assign({}, DEF_PRICES, p, { models: Object.assign({}, DEF_PRICES.models, p.models || {}) });
            fromBackfill = false;
            if (u && u.items) { usage = u; loadErr = ''; }
            else {
                const bf = await repo.readJSON(BACKFILL, null).catch(() => null);
                if (Array.isArray(bf)) { fromBackfill = true; loadErr = ''; usage = { items: bf.slice().sort((a, b) => (a.at || '') < (b.at || '') ? -1 : 1), months: monthsOf(bf) }; }
                else usage = { items: [], months: {} };
            }
        } catch (e) { loadErr = e.message || String(e); if (!usage) usage = { items: [], months: {} }; }
        draw();
    }

    /* ---------------- 그리기 ---------------- */
    function totals() {
        const months = usage.months || {};
        const keys = ui.month === 'all' ? Object.keys(months) : [ui.month];
        const per = {};
        keys.forEach(k => Object.entries(months[k] || {}).forEach(([m, x]) => {
            const t = (per[m] = per[m] || { n: 0, fail: 0, in: 0, out: 0, think: 0, img: 0, unk: 0, keys: {} });
            ['n', 'fail', 'in', 'out', 'think', 'img', 'unk'].forEach(f => { t[f] += +x[f] || 0; });
            Object.entries(x.keys || {}).forEach(([kn, v]) => {
                const kk = (t.keys[kn] = t.keys[kn] || { n: 0, in: 0, out: 0, think: 0, img: 0 });
                ['n', 'in', 'out', 'think', 'img'].forEach(f => { kk[f] += +v[f] || 0; });
            });
        }));
        return per;
    }

    function draw() {
        if (!usage) { $u.innerHTML = '<div class="ai-empty">불러오는 중…</div>'; return; }
        const months = Object.keys(usage.months || {}).sort().reverse();
        if (ui.month !== 'all' && !months.includes(ui.month)) ui.month = 'all';
        const per = totals();
        const models = Object.keys(per).sort((a, b) => (per[b].n + per[b].fail) - (per[a].n + per[a].fail));
        let calls = 0, fails = 0, imgs = 0, cost = 0, unknownCost = 0, unk = 0;
        models.forEach(m => {
            const x = per[m]; calls += x.n; fails += x.fail; imgs += x.img; unk += x.unk;
            const c = costOf(m, x);
            if (c == null) { if (x.n) unknownCost++; } else cost += c;
        });
        const rate = +prices.usd_krw || 0;

        const head = `
            <div class="ai-bar">
                <div class="ai-chips" role="group" aria-label="기간">
                    <button type="button" class="ai-chip${ui.month === 'all' ? ' on' : ''}" data-month="all">전체</button>
                    ${months.map(k => `<button type="button" class="ai-chip${ui.month === k ? ' on' : ''}" data-month="${k}">${monthName(k)}</button>`).join('')}
                </div>
                <button type="button" class="ai-link" data-act="reload">새로고침</button>
            </div>
            ${fromBackfill ? '<p class="ai-note">아직 새 사용량 기록이 없어서, 12월부터 Actions 실행 기록에서 되살린 기록만 보여요. 다음 AI 호출부터 토큰 수까지 쌓여요.</p>' : ''}
            ${loadErr ? `<p class="ai-note bad">불러오지 못했어요 · ${esc(loadErr)}</p>` : ''}`;

        const sum = `
            <div class="ai-stats">
                <div class="ai-stat"><span class="k">호출</span><b>${num(calls)}</b><span class="s">${fails ? `실패 <em class="bad">${num(fails)}</em>` : '실패 0'}</span></div>
                <div class="ai-stat"><span class="k">사진</span><b>${num(imgs)}</b><span class="s">장 만듦</span></div>
                <div class="ai-stat"><span class="k">예상 비용</span><b>${usd(cost)}</b><span class="s">${rate ? krw(cost * rate) : '환율 없음'}</span></div>
            </div>
            ${unknownCost || unk ? `<p class="ai-note">${unknownCost ? `단가를 모르는 모델 ${unknownCost}개는 비용에서 빠졌어요 (아래 '단가'에서 적으면 더해져요). ` : ''}${unk ? `토큰 수를 모르는 호출 ${num(unk)}번 (기록 시작 전)은 비용을 셀 수 없어요.` : ''}</p>` : ''}`;

        const list = models.length ? `<div class="ai-models">${models.map(m => {
            const x = per[m], c = costOf(m, x), tok = x.in + x.out + x.think;
            const free = (prices.free_keys || []).filter(k => x.keys && x.keys[k]).length;
            return `<article class="ai-model">
                <div class="ai-model-top">
                    <h3>${esc(shortModel(m))}</h3>
                    <div class="ai-cost">${c == null ? '<span class="unk">단가 모름</span>' : `<b>${usd(c)}</b>${rate ? `<span>${krw(c * rate)}</span>` : ''}`}</div>
                </div>
                <dl class="ai-nums">
                    <div><dt>호출</dt><dd>${num(x.n)}${x.fail ? ` <em class="bad">· 실패 ${num(x.fail)}</em>` : ''}</dd></div>
                    ${x.img ? `<div><dt>사진</dt><dd>${num(x.img)}장</dd></div>` : ''}
                    <div><dt>입력</dt><dd>${tok || !x.unk ? big(x.in) : '—'}</dd></div>
                    <div><dt>출력</dt><dd>${tok || !x.unk ? big(x.out + x.think) : '—'}${x.think ? ` <span class="sub">(생각 ${big(x.think)})</span>` : ''}</dd></div>
                </dl>
                ${x.unk ? `<p class="ai-mini">토큰 모름 ${num(x.unk)}회 (기록 시작 전)</p>` : ''}
                ${x.keys && Object.keys(x.keys).length ? `<p class="ai-mini">${Object.entries(x.keys).sort((a, b) => b[1].n - a[1].n).map(([k, v]) => `${esc(k)} ${num(v.n)}${(prices.free_keys || []).includes(k) ? ' (무료)' : ''}`).join(' · ')}</p>` : ''}
            </article>`;
        }).join('')}</div>` : '<div class="ai-empty">아직 기록이 없어요.</div>';

        // 최근 기록
        let items = (usage.items || []).slice().reverse();
        if (ui.month !== 'all') items = items.filter(r => (r.at || '').startsWith(ui.month));
        const failN = items.filter(r => !r.ok).length;
        if (ui.only === 'fail') items = items.filter(r => !r.ok);
        const rows = items.slice(0, ui.shown).map(r => {
            const t = r.in == null ? (r.ok ? '<span class="sub">토큰 모름</span>' : '') :
                `입력 ${num(r.in)} · 출력 ${num((r.out || 0) + (r.think || 0))}${r.think ? ` <span class="sub">(생각 ${num(r.think)})</span>` : ''}`;
            return `<li class="ai-row${r.ok ? '' : ' fail'}">
                <div class="ai-row-a"><time>${esc(when(r.at))}</time><b>${esc(shortModel(r.model))}</b><span class="tag">${esc(catName(r.cat))}</span>${r.key ? `<span class="sub">${esc(r.key)}</span>` : ''}</div>
                <div class="ai-row-b">${r.ok ? t + (r.img ? ` · 사진 ${num(r.img)}장` : '') + (r.ms ? ` <span class="sub">· ${(r.ms / 1000).toFixed(1)}초</span>` : '') : `실패 · ${esc(r.err || '이유 모름')}`}</div>
            </li>`;
        }).join('');
        const log = `
            <div class="ai-sec-head"><h2>최근 기록</h2>
                <div class="ai-chips sm">
                    <button type="button" class="ai-chip${ui.only === 'all' ? ' on' : ''}" data-only="all">전체</button>
                    <button type="button" class="ai-chip${ui.only === 'fail' ? ' on' : ''}" data-only="fail">실패 ${num(failN)}</button>
                </div></div>
            ${rows ? `<ul class="ai-log">${rows}</ul>` : '<div class="ai-empty">기록이 없어요.</div>'}
            ${items.length > ui.shown ? `<button type="button" class="ai-more" data-act="more">더 보기 (${num(items.length - ui.shown)})</button>` : ''}
            ${(usage.items || []).length >= 3000 ? '<p class="ai-mini">최근 3,000번만 하나하나 남겨요. 위 합계는 처음부터 전부예요.</p>' : ''}`;

        $u.innerHTML = head + sum + `<div class="ai-sec-head"><h2>모델별</h2></div>` + list + log + priceView(Object.keys(usage.months || {}).length ? allModels() : models);
    }
    function allModels() {
        const s = new Set();
        Object.values(usage.months || {}).forEach(m => Object.keys(m).forEach(k => s.add(k)));
        Object.keys(prices.models || {}).forEach(k => s.add(k));
        return [...s].sort();
    }
    function allKeys() {
        const s = new Set();
        (usage.items || []).forEach(r => r.key && s.add(r.key));
        Object.values(usage.months || {}).forEach(m => Object.values(m).forEach(x => Object.keys(x.keys || {}).forEach(k => s.add(k))));
        return [...s].sort();
    }

    /* ---------------- 단가 고치기 ---------------- */
    function priceView(models) {
        const v = (m, k) => { const p = priceOf(m); return p && p[k] != null && p[k] !== '' ? p[k] : ''; };
        return `<details class="ai-price"${ui.editing ? ' open' : ''}>
            <summary><h2>단가</h2><span class="sub">모델별 가격 · 환율 · 무료 키</span></summary>
            <p class="ai-note">달러 기준 · 입력 / 출력은 100만 토큰당 (출력에 생각 토큰도 들어가요) · 사진은 1장당. 비워 두면 '단가 모름'.</p>
            <div class="ai-ptable">
                <div class="ai-prow h"><span>모델</span><span>입력</span><span>출력</span><span>사진</span></div>
                ${models.map(m => `<div class="ai-prow" data-pm="${esc(m)}"><span class="m">${esc(shortModel(m))}</span>
                    <input inputmode="decimal" data-pk="in" value="${esc(v(m, 'in'))}" placeholder="—" aria-label="${esc(m)} 입력 단가">
                    <input inputmode="decimal" data-pk="out" value="${esc(v(m, 'out'))}" placeholder="—" aria-label="${esc(m)} 출력 단가">
                    <input inputmode="decimal" data-pk="img" value="${esc(v(m, 'img'))}" placeholder="—" aria-label="${esc(m)} 사진 단가"></div>`).join('')}
            </div>
            <label class="ai-rate">환율 <input inputmode="decimal" data-rate value="${esc(prices.usd_krw || '')}"> 원 / $</label>
            <div class="ai-free"><span>요금 안 나오는 키</span>${allKeys().map(k => `<label class="ai-check"><input type="checkbox" data-free="${esc(k)}"${(prices.free_keys || []).includes(k) ? ' checked' : ''}><span>${esc(k)}</span></label>`).join('') || '<span class="sub">아직 없음</span>'}</div>
            <div class="ai-btns"><button type="button" class="ai-btn ghost" data-act="price-reset">처음 값</button><button type="button" class="ai-btn" data-act="price-save">저장</button></div>
        </details>`;
    }
    function readPriceForm() {
        const box = $u.querySelector('.ai-price');
        const out = { usd_krw: +(box.querySelector('[data-rate]').value || 0) || 0, free_keys: [], models: {} };
        box.querySelectorAll('[data-free]').forEach(c => { if (c.checked) out.free_keys.push(c.dataset.free); });
        box.querySelectorAll('[data-pm]').forEach(row => {
            const p = {};
            row.querySelectorAll('[data-pk]').forEach(i => { const t = i.value.trim().replace(/[$,]/g, ''); if (t !== '' && !isNaN(+t)) p[i.dataset.pk] = +t; });
            if (Object.keys(p).length) out.models[row.dataset.pm] = p;
        });
        return out;
    }
    async function savePrices(next, btn) {
        if (btn) { btn.disabled = true; btn.textContent = '저장 중…'; }
        try {
            await repo.commit('AI: 단가', {}, { [PRICES]: { fallback: {}, mutate: () => next } });
            prices = Object.assign({}, DEF_PRICES, next, { models: Object.assign({}, next.models) });
            ui.editing = true; draw();
        } catch (e) {
            alert('저장하지 못했어요. (자물쇠 아이콘으로 글쓰기를 켰는지 확인)\n' + (e.message || e));
            if (btn) { btn.disabled = false; btn.textContent = '저장'; }
        }
    }

    $u.addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.month) { ui.month = b.dataset.month; ui.shown = 40; draw(); return; }
        if (b.dataset.only) { ui.only = b.dataset.only; ui.shown = 40; draw(); return; }
        const act = b.dataset.act;
        if (act === 'more') { ui.shown += 60; draw(); }
        else if (act === 'reload') { b.textContent = '불러오는 중…'; load(); }
        else if (act === 'price-save') savePrices(readPriceForm(), b);
        else if (act === 'price-reset') { if (confirm('단가를 처음 값으로 되돌릴까요?')) savePrices(JSON.parse(JSON.stringify(DEF_PRICES)), b); }
    });
    $u.addEventListener('toggle', e => { if (e.target.matches('.ai-price')) ui.editing = e.target.open; }, true);

    setTab(first);
    draw();
    load();
    // 다른 곳(Actions)에서 새 기록이 쌓이면 다시 (이 페이지가 열려 있을 때만)
    if (window.ghdb.live) window.ghdb.live.on([USAGE, PRICES], () => { if (!$u.contains(document.activeElement) || document.activeElement.tagName === 'BUTTON') load(); }, $u);
})();
