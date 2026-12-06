/* 찾기 칸 애니 (유리 물방울): 메시지 · Status 대화 검색이 같이 씀
   - 열릴 때: 살짝 크게, 흐림 속에서 들어옴
   - 비어 있는 채로 1.5초 두면: 칸 끝이 물러나고 거기서 '찾을 곳' 물방울(♡ 하트 · 🐱 시온 · 🐰 나)이 하나씩 떨어져 나옴
   - 글자를 치면 물방울이 한 번에 녹아 들어감 · 물방울을 누르면 그 안에서만 찾음 (칸 안에 작은 태그, 빈 칸에서 지우기로 풀기)
   - 결과는 칸 아래로 자라듯 · 칸 빛은 손가락·마우스 쪽으로
   사용: FindFx.attach(input, { layers: [{ k, icon, label }], cur: () => k|null, pick: k => …, arrive, chipNew })
         FindFx.grow(결과 상자) — 결과가 새로 생길 때 */
(function () {
    if (window.FindFx) return;
    const reduce = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const W = 30;   // 물방울 하나 자리
    function goo(doc) {
        if (doc.getElementById('ff-goo-svg')) return;
        const s = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
        s.id = 'ff-goo-svg'; s.setAttribute('width', '0'); s.setAttribute('height', '0'); s.setAttribute('aria-hidden', 'true');
        s.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
        s.innerHTML = '<filter id="ff-goo" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur in="SourceGraphic" stdDeviation="3.2" result="b"/><feColorMatrix in="b" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -10" result="g"/><feComposite in="SourceGraphic" in2="g" operator="atop"/></filter>';
        doc.body.appendChild(s);
    }
    function attach(input, o) {
        o = o || {};
        if (!input) return;
        const cur = o.cur ? o.cur() : null;
        if (input.__ff) {
            if (input.__ffCur === cur) { if (o.arrive) arrive(input.__ff); return; }
            detach(input);
        }
        const doc = input.ownerDocument; goo(doc);
        const layers = o.layers || [], n = layers.length;
        const bg = input.__ffBg || (input.__ffBg = getComputedStyle(input).backgroundColor);
        const ac = new AbortController(), sig = { signal: ac.signal };
        const box = doc.createElement('div'); box.className = 'ff-box';
        box.style.setProperty('--ff-bg', bg && bg !== 'rgba(0, 0, 0, 0)' ? bg : '#fff');
        box.style.setProperty('--n', n);
        input.parentNode.insertBefore(box, input);
        const curL = layers.find(l => l.k === cur);
        box.innerHTML = `<span class="ff-goo" aria-hidden="true"><i class="ff-body"></i>${layers.map((l, i) => `<i class="ff-blob" style="--i:${i}"></i>`).join('')}</span>`
            + (curL ? `<button type="button" class="ff-chip${o.chipNew ? ' new' : ''}" aria-label="${curL.label} 풀기">${curL.icon}<span>${curL.label}</span></button>` : '')
            + `<span class="ff-drops">${layers.map((l, i) => `<button type="button" class="ff-drop${l.k === cur ? ' on' : ''}" style="--i:${i}" data-ffk="${l.k}" aria-label="${l.label}에서 찾기" tabindex="-1">${l.icon}</button>`).join('')}</span>`;
        box.insertBefore(input, box.querySelector('.ff-drops'));
        input.classList.add('ff-in');
        input.__ff = box; input.__ffCur = cur; input.__ffOff = () => { ac.abort(); clearTimeout(t); };
        if (o.arrive) arrive(box);
        const chip = box.querySelector('.ff-chip');
        if (chip) { requestAnimationFrame(() => { input.style.paddingLeft = (chip.offsetWidth + 10) + 'px'; }); chip.addEventListener('click', () => o.pick && o.pick(null)); }
        let t = 0, hov = false;
        const bud = on => {
            if (!n) return;
            if (on === box.classList.contains('bud')) return;
            box.classList.toggle('melt', !on); box.classList.toggle('bud', on);
            box.querySelectorAll('.ff-drop').forEach(b => { b.tabIndex = on ? 0 : -1; });
        };
        const arm = () => {
            clearTimeout(t);
            if (input.value || !(hov || doc.activeElement === input)) { bud(false); return; }
            if (!box.classList.contains('bud')) t = setTimeout(() => { if (box.isConnected && !input.value) bud(true); }, reduce() ? 0 : (o.wait || 1500));
        };
        input.addEventListener('input', arm, sig);
        input.addEventListener('focus', arm, sig);
        input.addEventListener('blur', () => setTimeout(() => { if (!box.contains(doc.activeElement)) arm(); }, 150), sig);
        box.addEventListener('pointerenter', () => { hov = true; arm(); });
        box.addEventListener('pointerleave', () => { hov = false; arm(); });
        box.addEventListener('pointermove', e => { const r = box.getBoundingClientRect(); box.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%'); });
        input.addEventListener('keydown', e => { if (e.key === 'Backspace' && !input.value && cur && o.pick) { e.preventDefault(); o.pick(null); } }, sig);
        box.querySelector('.ff-drops').addEventListener('pointerdown', e => e.preventDefault());   // 누를 때 칸 포커스 유지
        box.querySelector('.ff-drops').addEventListener('click', e => {
            const b = e.target.closest('[data-ffk]'); if (!b || !box.classList.contains('bud')) return;
            e.stopPropagation(); bud(false); if (o.pick) o.pick(b.dataset.ffk === cur ? null : b.dataset.ffk);
        });
        arm();
    }
    function arrive(box) {
        if (reduce()) return;
        box.classList.remove('arrive'); void box.offsetWidth; box.classList.add('arrive');
        setTimeout(() => box.classList.remove('arrive'), 600);
    }
    function detach(input) {
        const box = input.__ff; if (!box) return;
        input.__ffOff(); box.parentNode.insertBefore(input, box); box.remove();
        input.classList.remove('ff-in'); input.style.paddingLeft = ''; input.__ff = null;
    }
    function grow(el) {
        if (!el || reduce()) return;
        el.classList.remove('ff-grow'); void el.offsetWidth; el.classList.add('ff-grow');
        setTimeout(() => el.classList.remove('ff-grow'), 520);
    }
    window.FindFx = { attach, detach, grow };
})();
