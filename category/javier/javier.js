/* 하비에르 롤플레잉 (category/javier)
   - 기록: javier/story.json  { msgs: [{id, from:'me'|'ai', text, at, status?, model?}], memory: {summary, upto} }
   - 설정: javier/config.json { name, sheet, pc:{name, profile}, world, relation, style, length, models, think, temperature, status }
   - 내가 보내면 story.json 에 내 글 저장 → rp.yml 실행 → 하비에르 글이 붙으면 새로 불러옴
   - 둘 다 javier/ 아래라 저장소에는 암호화돼서 올라감 */
const STORY = 'javier/story.json';
const CONFIG = 'javier/config.json';
const WF = '/actions/workflows/rp.yml';
const STATUS_KEYS = [
    ['date', '날짜'], ['time', '시각'], ['location', '장소'], ['weather', '날씨'],
    ['npcMood', '기분'], ['npcThought', '속마음'], ['npcOutfit', '복장'], ['npcPose', '자세'], ['pcPose', '당신'],
    ['scheduleNow', '지금 할 일'], ['scheduleNext', '다음 할 일'], ['npcWants', '하고 싶은 것'], ['promises', '약속'],
    ['npcDiary', '일기'], ['npcMemo', '메모'], ['tmi', 'TMI'],
];
const DEF_STYLE = `- 소설처럼 서술과 대사를 섞어 써. NPC는 3인칭, PC는 '당신'으로 부름.
- 대사는 큰따옴표 "…" 로, 서술은 문단으로. 문단 사이는 빈 줄.
- PC의 대사·행동·생각·감정은 절대 대신 쓰지 마. PC가 쓴 행동의 결과와 NPC·주변의 반응만 써.
- 같은 표현·어미·문장 구조를 반복하지 마. 오감과 구체적인 행동으로 보여 줘.
- 장면을 끝맺지 말고 PC가 반응할 여지를 남겨.
- *OOC: …* 로 온 지시는 이야기 밖의 요청이야. 거기에 대답하지 말고 지시대로 써.`;

const pad = n => String(n).padStart(2, '0');
function stamp() { const d = new Date(), o = -d.getTimezoneOffset(); return new Date(d.getTime() + o * 60000).toISOString().slice(0, 19) + (o >= 0 ? '+' : '-') + pad(Math.floor(Math.abs(o) / 60)) + ':' + pad(Math.abs(o) % 60); }
const uid = p => p + Date.now().toString(16) + Math.random().toString(16).slice(2, 6);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));

// 본문 → 문단 · 대사(금색) · *기울임* · OOC 상자
function fmt(text) {
    const oocs = [];
    let t = String(text || '').replace(/\*\s*OOC\s*[:：]([\s\S]*?)\*/gi, (_, x) => { oocs.push(x.trim()); return ''; });
    const paras = t.trim().split(/\n\s*\n|\n/).filter(s => s.trim());
    const html = paras.map(p => '<p>' + esc(p.trim())
        .replace(/(&quot;|“)([\s\S]*?)(&quot;|”)/g, '<q>“$2”</q>')
        .replace(/\*([^*]+)\*/g, '<em>$1</em>') + '</p>').join('');
    return html + oocs.map(o => '<span class="ooc">OOC · ' + esc(o) + '</span>').join('');
}
const when = at => { const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/.exec(at || ''); return m ? `${+m[2]}.${+m[3]} ${m[4]}:${m[5]}` : ''; };

export function init() {
    const root = document.getElementById('jv-root');
    if (!root || !window.ghdb) return;
    const repo = window.ghdb.repo();
    const $ = id => document.getElementById(id);
    const els = { story: $('jv-story'), status: $('jv-status'), text: $('jv-text'), send: $('jv-send'), cont: $('jv-cont'), layer: $('jv-layer'), toast: $('jv-toast') };
    const S = { story: { msgs: [], memory: {} }, cfg: {}, wait: '', last: Promise.resolve(), showStatus: false };
    try { S.showStatus = localStorage.getItem('jv_status') === '1'; } catch (e) {}
    try { els.text.value = localStorage.getItem('jv_draft') || ''; } catch (e) {}

    let toastT;
    function toast(msg) { els.toast.textContent = msg; els.toast.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => els.toast.classList.remove('on'), 2200); }
    function pop(html, wide) { els.layer.innerHTML = `<div class="jv-pop${wide ? ' wide jv-set' : ''}">${html}</div>`; return els.layer.firstChild; }
    function close() { els.layer.innerHTML = ''; }
    els.layer.addEventListener('click', e => { if (e.target === els.layer) close(); });
    function alertBox(msg) { const p = pop(`<div class="hint" style="white-space:pre-wrap;color:var(--ink)">${esc(msg)}</div><div class="row"><button class="gold">확인</button></div>`); p.querySelector('button').onclick = close; }
    function needToken() {
        if (window.ghdb.hasToken()) return false;
        alertBox('저장하려면 오른쪽 위 자물쇠에 GitHub 토큰을 넣어 주세요.\n(이야기 쓰기에는 토큰의 Actions 읽기·쓰기 권한도 필요해요)');
        return true;
    }

    /* ---------- 그리기 ---------- */
    const lastStatus = () => { for (let i = S.story.msgs.length - 1; i >= 0; i--) if (S.story.msgs[i].status) return S.story.msgs[i].status; return null; };
    function renderStatus() {
        $('jv-st-btn').classList.toggle('on', S.showStatus);
        els.status.hidden = !S.showStatus;
        if (!S.showStatus) return;
        const st = lastStatus();
        if (!st) { els.status.innerHTML = '<div class="empty">아직 상태가 없어요. 이야기가 시작되면 채워져요.</div>'; return; }
        els.status.innerHTML = STATUS_KEYS.filter(([k]) => st[k]).map(([k, n]) =>
            `<div class="row"><span class="k">${n}</span><span class="v${k === 'npcThought' ? ' think' : ''}">${esc(st[k])}</span></div>`).join('');
    }
    function render(keepScroll) {
        const box = els.story;
        const fromBottom = box.scrollHeight - box.scrollTop - box.clientHeight;
        const name = S.cfg.name || 'JAVIER';
        $('jv-name').textContent = name.toUpperCase();
        const msgs = S.story.msgs;
        let h = '';
        if (!msgs.length) {
            h = `<div class="jv-empty"><b>${esc(name.toUpperCase())}</b>${S.cfg.sheet ? '첫 장면을 써서 보내거나, <b style="display:inline;font-size:inherit;letter-spacing:0;font-family:inherit">계속</b>을 누르면 이야기가 열려요.' : '⚙ 설정 → 캐릭터 시트에 하비에르 설정을 붙여 넣고 시작해 주세요.'}</div>`;
        } else {
            if (S.story.memory && S.story.memory.summary) h += `<div class="jv-wait" style="margin-bottom:22px;color:var(--sub)">— 앞 이야기는 기억에 요약돼 있어요 —</div>`;
            h += msgs.map(m => `<div class="jv-msg ${m.from === 'me' ? 'me' : 'ai'}" data-id="${esc(m.id)}">${fmt(m.text)}${m.from === 'ai' ? `<div class="meta">${when(m.at)}</div>` : ''}</div>`).join('');
        }
        if (S.wait) h += `<div class="jv-wait">${esc(name)} <i>· · ·</i> ${S.wait === 'regen' ? '다시 쓰는 중' : '쓰는 중'}</div>`;
        box.innerHTML = h;
        box.scrollTop = keepScroll ? box.scrollHeight - box.clientHeight - fromBottom : box.scrollHeight;
        els.send.disabled = els.cont.disabled = !!S.wait;
        renderStatus();
    }

    /* ---------- 불러오기 · 저장 ---------- */
    const norm = s => { s = s && typeof s === 'object' ? s : {}; s.msgs = Array.isArray(s.msgs) ? s.msgs : []; s.memory = s.memory || {}; return s; };
    async function load() {
        try {
            const [s, c] = await Promise.all([repo.readJSON(STORY, {}), repo.readJSON(CONFIG, {})]);
            S.story = norm(s); S.cfg = c || {};
        } catch (e) { console.error(e); toast('불러오지 못했어요'); }
        if (root.isConnected) render();
    }
    function saveStory(fn, msg) {
        const job = S.last.then(() => repo.commit('Javier: ' + (msg || '저장'), {}, { [STORY]: { fallback: {}, mutate: cur => { cur = norm(cur); fn(cur); cur.updated_at = stamp(); return cur; } } }));
        S.last = job.catch(() => {});
        return job;
    }
    function saveCfg(fn) {
        return repo.commit('Javier: 설정', {}, { [CONFIG]: { fallback: {}, mutate: c => { c = c || {}; fn(c); return c; } } })
            .then(() => { fn(S.cfg); toast('저장했어요'); render(true); }, e => alertBox('저장하지 못했어요.\n' + (e.message || e)));
    }

    /* ---------- 쓰기 (GitHub Actions rp.yml) ---------- */
    async function run(mode) {
        if (needToken() || S.wait) return;
        const before = (S.story.msgs[S.story.msgs.length - 1] || {}).id;
        S.wait = mode; render();
        const done = msg => { S.wait = ''; if (root.isConnected) render(true); if (msg) toast(msg); };
        try {
            await S.last;
            const since = Date.now() - 5000;
            await repo.api(WF + '/dispatches', { method: 'POST', body: { ref: 'main', inputs: { mode } } });
            for (let i = 0; i < 100; i++) {   // 4초마다 확인 (6분 남짓)
                await sleep(4000);
                if (!root.isConnected) return;
                let r = null;
                try { const j = await repo.api(WF + '/runs?event=workflow_dispatch&per_page=5'); r = (j.workflow_runs || []).find(x => new Date(x.created_at).getTime() >= since); } catch (e) {}
                if (!r || r.status !== 'completed') continue;
                if (r.conclusion !== 'success') return done('실패했어요. GitHub → Actions → rp 기록을 확인해 주세요');
                for (let k = 0; k < 6; k++) {   // 방금 올라간 글이 아직 안 보이면 몇 번 더
                    const s = norm(await repo.readJSON(STORY, {}).catch(() => null));
                    const last = s.msgs[s.msgs.length - 1];
                    if (last && last.from === 'ai' && last.id !== before) { S.story = s; break; }
                    if (k === 5) S.story = s;
                    await sleep(1500);
                }
                return done('');
            }
            done('아직 쓰는 중이에요. 잠시 뒤 다시 열어 주세요');
        } catch (e) {
            console.error(e);
            done(e.status === 403 || e.status === 404 ? '토큰에 Actions 읽기·쓰기 권한을 켜 주세요' : '시작하지 못했어요');
        }
    }
    function send() {
        const text = els.text.value.trim();
        if (!text || S.wait || needToken()) return;
        const m = { id: uid('m'), from: 'me', text, at: stamp() };
        S.story.msgs.push(m);
        els.text.value = ''; try { localStorage.removeItem('jv_draft'); } catch (e) {}
        render();
        saveStory(s => { if (!s.msgs.some(x => x.id === m.id)) s.msgs.push(m); }, '글').catch(e => {
            S.story.msgs = S.story.msgs.filter(x => x.id !== m.id); els.text.value = text; render();
            alertBox('보내지 못했어요.\n' + (e.message || e));
        });
        // OOC 만 쓴 글은 지시만 남기고 답은 안 받음 → 계속 으로 이어 쓰기
        if (text.replace(/\*\s*OOC\s*[:：][\s\S]*?\*/gi, '').trim()) run('reply');
        else toast('지시를 남겼어요. 계속을 누르면 반영해서 써요');
    }
    els.send.onclick = send;
    els.cont.onclick = () => run(S.story.msgs.length && S.story.msgs[S.story.msgs.length - 1].from === 'me' ? 'reply' : 'cont');
    els.text.addEventListener('input', () => { try { localStorage.setItem('jv_draft', els.text.value); } catch (e) {} });
    els.text.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(); } });
    $('jv-st-btn').onclick = () => { S.showStatus = !S.showStatus; try { localStorage.setItem('jv_status', S.showStatus ? '1' : '0'); } catch (e) {} renderStatus(); };

    /* ---------- 글 누르면: 수정 · 삭제 · 다시 쓰기 ---------- */
    els.story.addEventListener('click', e => {
        const el = e.target.closest('.jv-msg');
        if (!el || S.wait || (window.getSelection && String(window.getSelection()).length)) return;
        const m = S.story.msgs.find(x => x.id === el.dataset.id);
        if (!m) return;
        const isLast = S.story.msgs[S.story.msgs.length - 1] === m;
        const p = pop(`<h3>${m.from === 'me' ? '내 글' : esc(S.cfg.name || '하비에르') + '의 글'}</h3><div class="menu">
            ${m.from === 'ai' && isLast ? '<button data-a="regen">다시 쓰기</button>' : ''}
            <button data-a="edit">수정</button><button data-a="copy">복사</button>
            <button data-a="del" class="danger">삭제${isLast ? '' : ' (이 글만)'}</button>
            ${isLast ? '' : '<button data-a="cut" class="danger">여기서부터 아래 모두 삭제</button>'}</div>`);
        p.onclick = ev => {
            const a = ev.target.dataset && ev.target.dataset.a;
            if (!a) return;
            if (a === 'regen') { close(); run('regen'); }
            else if (a === 'copy') { close(); navigator.clipboard && navigator.clipboard.writeText(m.text).then(() => toast('복사했어요')); }
            else if (a === 'edit') edit(m);
            else if (a === 'del' || a === 'cut') {
                if (needToken()) return;
                const i = S.story.msgs.indexOf(m);
                const ids = new Set((a === 'cut' ? S.story.msgs.slice(i) : [m]).map(x => x.id));
                close();
                S.story.msgs = S.story.msgs.filter(x => !ids.has(x.id)); render(true);
                saveStory(s => { s.msgs = s.msgs.filter(x => !ids.has(x.id)); }, '삭제').then(() => toast('지웠어요'), e2 => { alertBox('지우지 못했어요.\n' + (e2.message || e2)); load(); });
            }
        };
    });
    function edit(m) {
        const p = pop(`<h3>수정</h3><textarea>${esc(m.text)}</textarea><div class="row"><button data-x>취소</button><button class="gold" data-ok>저장</button></div>`, false);
        p.classList.add('wide');
        p.querySelector('[data-x]').onclick = close;
        p.querySelector('[data-ok]').onclick = () => {
            const t = p.querySelector('textarea').value.trim();
            if (!t || needToken()) return;
            close(); m.text = t; render(true);
            saveStory(s => { const x = s.msgs.find(y => y.id === m.id); if (x) { x.text = t; x.edited = stamp(); } }, '수정').then(() => toast('고쳤어요'), e => { alertBox('저장하지 못했어요.\n' + (e.message || e)); load(); });
        };
    }

    /* ---------- 설정 ---------- */
    const TABS = [
        ['sheet', '캐릭터 시트'], ['pc', '나'], ['world', '세계관'], ['relation', '관계'], ['style', '문체'], ['ai', 'AI'], ['memory', '기억'], ['reset', '새로 시작'],
    ];
    let tab = 'sheet';
    function settings() {
        const c = S.cfg, pc = c.pc || {};
        const tabs = `<div class="jv-tabs">${TABS.map(([k, n]) => `<button data-t="${k}" class="${k === tab ? 'on' : ''}">${n}</button>`).join('')}</div>`;
        let body = '', save = null;
        const ta = (v, ph) => `<textarea id="jv-f" placeholder="${esc(ph || '')}">${esc(v || '')}</textarea>`;
        if (tab === 'sheet') {
            body = `<div class="grid"><label>이름</label><input id="jv-nm" value="${esc(c.name || '')}" placeholder="하비에르"></div>
                <label>캐릭터 시트 — 설정 문서를 그대로 붙여 넣어요 (HTML 도 됨, 글만 읽어요)</label>${ta(c.sheet, '외모, 성격, 말투, 과거, 대사 예시…')}`;
            save = () => saveCfg(x => { x.name = $('jv-nm').value.trim(); x.sheet = $('jv-f').value; });
        } else if (tab === 'pc') {
            body = `<div class="grid"><label>내 이름</label><input id="jv-nm" value="${esc(pc.name || '')}" placeholder="당신"></div>
                <label>내 설정 (PC) — 외모, 나이, 직업, 성격…</label>${ta(pc.profile)}`;
            save = () => saveCfg(x => { x.pc = { name: $('jv-nm').value.trim(), profile: $('jv-f').value }; });
        } else if (tab === 'world' || tab === 'relation') {
            body = `<label>${tab === 'world' ? '세계관 · 로어 · 주변 인물' : '지금 둘의 관계 · 시작 상황'}</label>${ta(c[tab])}`;
            save = () => saveCfg(x => { x[tab] = $('jv-f').value; });
        } else if (tab === 'style') {
            body = `<label>문체 · 규칙 (비우면 기본)</label>${ta(c.style || DEF_STYLE)}`;
            save = () => saveCfg(x => { const v = $('jv-f').value.trim(); x.style = v === DEF_STYLE.trim() ? '' : v; });
        } else if (tab === 'ai') {
            const th = c.think || 'medium';
            body = `<div class="grid">
                <label>모델 (줄마다 하나, 위부터)</label><textarea id="jv-md" style="min-height:90px">${esc((c.models || ['gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']).join('\n'))}</textarea>
                <label>생각 단계</label><select id="jv-th">${['minimal', 'low', 'medium', 'high'].map(v => `<option ${v === th ? 'selected' : ''}>${v}</option>`).join('')}</select>
                <label>분량 (자)</label><input id="jv-len" type="number" min="300" max="5000" step="100" value="${esc(c.length || 1200)}">
                <label>온도 (0~2)</label><input id="jv-tp" type="number" min="0" max="2" step="0.05" value="${esc(c.temperature == null ? 1.0 : c.temperature)}">
                <label>상태 카드</label><select id="jv-st"><option value="1">켬</option><option value="0" ${c.status === false ? 'selected' : ''}>끔</option></select>
                </div><div class="hint">키는 시온과 같은 GitHub Secrets 키를 써요. 상태 카드를 켜면 매 글마다 날짜·장소·속마음 같은 상태도 같이 써요.</div>`;
            save = () => saveCfg(x => {
                x.models = $('jv-md').value.split('\n').map(s => s.trim()).filter(Boolean);
                x.think = $('jv-th').value; x.length = +$('jv-len').value || 1200;
                x.temperature = +$('jv-tp').value; x.status = $('jv-st').value === '1';
            });
        } else if (tab === 'memory') {
            const mem = S.story.memory || {};
            body = `<label>지난 이야기 요약 — 최근 40개 글보다 오래된 건 이 요약으로 기억해요 (20개씩 쌓이면 자동으로 합쳐짐). 고쳐도 돼요.</label>${ta(mem.summary, '(아직 없음)')}`;
            save = () => { if (needToken()) return; const v = $('jv-f').value; saveStory(s => { s.memory = Object.assign({}, s.memory, { summary: v }); }, '기억').then(() => { S.story.memory = Object.assign({}, S.story.memory, { summary: v }); toast('저장했어요'); }, e => alertBox('저장하지 못했어요.\n' + (e.message || e))); };
        } else if (tab === 'reset') {
            body = `<div class="hint" style="color:var(--ink)">지금 이야기(${S.story.msgs.length}개 글)와 기억을 모두 지우고 새로 시작해요.<br>캐릭터 시트·설정은 그대로 남아요.<br><br>예전 기록은 GitHub 커밋 기록에는 남아 있어요.</div>
                <div class="row" style="justify-content:flex-start"><button id="jv-rs" style="border-color:#e07a6a;color:#e07a6a">이야기 모두 지우기</button></div>`;
        }
        const p = pop(tabs + `<div class="body">${body}</div><div class="row"><button data-x>닫기</button>${save ? '<button class="gold" data-ok>저장</button>' : ''}</div>`, true);
        p.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tab = b.dataset.t; settings(); });
        p.querySelector('[data-x]').onclick = close;
        if (save) p.querySelector('[data-ok]').onclick = () => { if (!needToken()) save(); };
        const rs = $('jv-rs');
        if (rs) rs.onclick = () => {
            if (needToken() || !confirm('정말 지울까요?')) return;
            close();
            S.story = { msgs: [], memory: {} }; render();
            saveStory(s => { s.msgs = []; s.memory = {}; }, '새로 시작').then(() => toast('새로 시작해요'), e => { alertBox('지우지 못했어요.\n' + (e.message || e)); load(); });
        };
    }
    $('jv-set-btn').onclick = settings;

    render();
    load();
}
