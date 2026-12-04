function Petalpink2({
  date = '', time = '', location = '',
  relation = '', dday = '',
  npc = '', img = '',
  npcKaomoji = '', npcThought = '', npcMind = '',
  pcKaomoji = '', pcThought = '',
  npcCall = '', pcCall = '',
  npcOutfit = '', npcPose = '',
  pcOutfit = '', pcPose = '',
  interviewQ = '', interviewA = '',
  scheduleNow = '', scheduleNext = '', promises = '', plan = '',
  genreTags = ''
}) {
  /* 사진 아래 그라데이션: false = 흰색, true = 검정 */
  const DARK = false;

  /* 이미지: img에 파일명만 오면 IMG_BASE + 파일명 + .jpg, http로 시작하면 그 주소 그대로 */
  const IMG_BASE = 'https://raw.githubusercontent.com/usagiarchiving/white/main/data/images/petal/';
  const imgKey = String(img || '').trim();
  const imgSrc = /^(https?:\/\/|data:)/.test(imgKey)
    ? imgKey
    : IMG_BASE + (imgKey || 'default').replace(/\.(jpe?g|png|webp)$/i, '') + '.jpg';

  /* style 문자열 → React style 객체 */
  const S = (css) => css.split(';').reduce((o, d) => {
    const i = d.indexOf(':');
    if (i < 0) return o;
    const k = d.slice(0, i).trim();
    const v = d.slice(i + 1).trim();
    if (!k) return o;
    o[k.replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = v;
    return o;
  }, {});

  const nl = (s) => String(s || '')
    .replace(/&#10;|&#x0*a;/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/\\n/g, '\n');

  /* 색: 핑크 = 카드 기본, 주황 = 왼쪽(NPC), 하늘 = 오른쪽(PC) */
  const C = {
    ink: '#5e3f4b', soft: '#9a7584', line: '#f0dce4', pink: '#e9a8bf', pinkBg: '#fbe6ee', pinkInk: '#a2506f',
    oBg: '#fff0e4', oLine: '#f6d3b8', oInk: '#a85c2e',
    sBg: '#e8f4fc', sLine: '#c6e1f4', sInk: '#3a78a3',
  };
  const T = DARK
    ? { fade: 'linear-gradient(180deg,transparent 38%,#0000008c 68%,#000000d9)', mind: '#fff', shade: '0 1px 8px #00000080', sheet: '#1c1417c7', sheetInk: '#f6e9ee', sheetSoft: '#c9aab7', sheetLine: '#ffffff1f', step: C.pink }
    : { fade: 'linear-gradient(180deg,transparent 38%,#ffffffb3 66%,#fffffff5)', mind: C.ink, shade: 'none', sheet: '#ffffffd1', sheetInk: C.ink, sheetSoft: C.soft, sheetLine: C.line, step: C.pinkInk };

  const PRE = S('white-space:pre-line;overflow-wrap:anywhere');
  const BTN = S(`display:flex;align-items:center;justify-content:center;gap:5px;height:34px;border:1px solid ${C.line};border-radius:12px;background:#fff;color:${C.ink};font:600 10px/1 Pretendard,'Apple SD Gothic Neo',sans-serif;letter-spacing:.02em;cursor:pointer;list-style:none;box-sizing:border-box`);
  const DOT = <span style={S(`width:5px;height:5px;border-radius:50%;background:${C.pink}`)} />;
  /* 팝업은 사진 자리(4:3)에 그대로 겹쳐 뜸 */
  const SHEET = S(`position:absolute;top:0;left:0;right:0;aspect-ratio:4/3;overflow-y:auto;z-index:30;padding:16px;border-radius:12px;background:${T.sheet};backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);box-shadow:inset 0 0 0 1px ${T.sheetLine};color:${T.sheetInk};box-sizing:border-box`);
  const LABEL = (t) => <div style={S(`margin-bottom:12px;color:${C.pink};font:700 9px/1 monospace;letter-spacing:.14em`)}>{t}</div>;

  const pf = (label, text) => (
    <div>
      <div style={S(`margin-bottom:2px;color:${T.sheetSoft};font:700 8px monospace;letter-spacing:.08em`)}>{label}</div>
      <div style={PRE}>{nl(text)}</div>
    </div>
  );

  const step = (title, body, last, filled) => (
    <div style={S(`position:relative;padding:0 0 ${last ? 0 : 14}px 16px`)}>
      <span style={S(`position:absolute;left:0;top:4px;width:7px;height:7px;border-radius:50%;box-sizing:border-box;border:1.5px solid ${C.pink};background:${filled ? C.pink : 'transparent'}`)} />
      {!last && <span style={S(`position:absolute;left:3px;top:14px;bottom:0;width:1px;background:${T.sheetLine}`)} />}
      <div style={S(`color:${T.step};font:700 10px/14px Pretendard,sans-serif`)}>{title}</div>
      {body}
    </div>
  );

  return (
    <details open style={S(`max-width:420px;margin:0 auto;color:${C.ink};font-family:Pretendard,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;box-sizing:border-box`)}>
      <summary style={S(`display:flex;align-items:center;gap:8px;height:38px;padding:0 12px;border:1px solid ${C.line};border-radius:12px;background:#fff;cursor:pointer;list-style:none;box-sizing:border-box`)}>
        <span style={S(`flex:1;min-width:0;color:${C.ink};font:600 10px monospace;white-space:nowrap;overflow:hidden;text-overflow:ellipsis`)}>
          {date}<span style={S(`margin:0 6px;color:${C.pink}`)}>/</span>{time}<span style={S(`margin:0 6px;color:${C.pink}`)}>/</span>{location}
        </span>
        <span style={S(`color:${C.pink};font-size:11px`)}>⌄</span>
      </summary>

      <div style={S(`margin-top:8px;padding:10px;border:1px solid ${C.line};border-radius:18px;background:#fdf7f9;box-sizing:border-box`)}>

        {/* 관계 / 디데이 */}
        <div style={S(`display:flex;width:fit-content;max-width:100%;margin:0 auto 10px;border:1px solid ${C.line};border-radius:999px;background:#fff;overflow:hidden;font-size:10px;box-sizing:border-box`)}>
          <span style={S(`padding:5px 12px;background:${C.pinkBg};color:${C.pinkInk};font-weight:700;overflow-wrap:anywhere`)}>{relation}</span>
          <b style={S(`padding:5px 12px;color:${C.pinkInk};font-weight:600;white-space:nowrap`)}>♥ {dday}</b>
        </div>

        <div style={S('position:relative')}>

          {/* 사진 + 속마음 */}
          <div style={S(`position:relative;aspect-ratio:4/3;border-radius:12px;overflow:hidden;background:${DARK ? '#1c1417' : '#f3ecef'}`)}>
            <img
              src={imgSrc}
              alt={npc}
              onError={(e) => { const d = IMG_BASE + 'default.jpg'; if (e.currentTarget.src !== d) e.currentTarget.src = d; }}
              style={S('display:block;width:100%;height:100%;object-fit:cover;object-position:center 25%')}
            />
            <div style={S(`position:absolute;inset:0;background:${T.fade};pointer-events:none`)} />
            <div style={S('position:absolute;left:14px;right:14px;bottom:12px')}>
              <span style={S(`display:inline-block;margin-bottom:6px;padding:3px 10px;border-radius:999px;background:${C.pinkBg};color:${C.pinkInk};font-size:9px;font-weight:700`)}>{npc}</span>
              <div style={S(`color:${T.mind};text-shadow:${T.shade};font-size:11px;line-height:1.65;font-weight:600;white-space:pre-line;overflow-wrap:anywhere`)}>{nl(npcMind)}</div>
            </div>
          </div>

          {/* 생각: 왼쪽 NPC 주황 / 오른쪽 PC 하늘 */}
          <div style={S('display:flex;flex-direction:column;gap:8px;margin-top:10px')}>
            <div style={S('display:flex;align-items:flex-start;gap:6px;max-width:88%')}>
              <span style={S(`flex:none;padding:4px 8px;border:1px solid ${C.oLine};border-radius:999px;background:#fff;color:${C.oInk};font:10px/1.2 monospace;white-space:nowrap`)}>{npcKaomoji}</span>
              <div style={S(`padding:7px 11px;border-radius:4px 12px 12px 12px;background:${C.oBg};color:${C.oInk};font-size:10px;line-height:1.6;white-space:pre-line;overflow-wrap:anywhere`)}>{nl(npcThought)}</div>
            </div>
            <div style={S('display:flex;flex-direction:row-reverse;align-items:flex-start;gap:6px;max-width:88%;margin-left:auto')}>
              <span style={S(`flex:none;padding:4px 8px;border:1px solid ${C.sLine};border-radius:999px;background:#fff;color:${C.sInk};font:10px/1.2 monospace;white-space:nowrap`)}>{pcKaomoji}</span>
              <div style={S(`padding:7px 11px;border-radius:12px 4px 12px 12px;background:${C.sBg};color:${C.sInk};font-size:10px;line-height:1.6;white-space:pre-line;overflow-wrap:anywhere`)}>{nl(pcThought)}</div>
            </div>
          </div>

          {/* 버튼 3개: 누르면 사진 자리에 겹쳐 뜸 */}
          <div style={S('display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-top:12px')}>

            <details name="pm" style={S('min-width:0')}>
              <summary style={BTN}>{DOT}Profile</summary>
              <div style={SHEET}>
                {LABEL('PROFILE')}
                <div style={S('display:grid;grid-template-columns:1fr 1fr;gap:12px 16px;font-size:10px;line-height:1.6')}>
                  <div style={S('display:flex;align-items:center;flex-wrap:wrap;gap:6px;min-width:0')}>
                    <span style={S(`padding:4px 10px;border-radius:999px;background:${C.oBg};color:${C.oInk};overflow-wrap:anywhere`)}>{npcCall}</span>
                    <span style={S(`color:${C.oInk};font:10px monospace;white-space:nowrap`)}>{npcKaomoji}</span>
                  </div>
                  <div style={S('display:flex;align-items:center;flex-wrap:wrap;gap:6px;min-width:0')}>
                    <span style={S(`padding:4px 10px;border-radius:999px;background:${C.sBg};color:${C.sInk};overflow-wrap:anywhere`)}>{pcCall}</span>
                    <span style={S(`color:${C.sInk};font:10px monospace;white-space:nowrap`)}>{pcKaomoji}</span>
                  </div>
                  {pf('OUTFIT', npcOutfit)}
                  {pf('OUTFIT', pcOutfit)}
                  {pf('POSE', npcPose)}
                  {pf('POSE', pcPose)}
                </div>
              </div>
            </details>

            <details name="pm" style={S('min-width:0')}>
              <summary style={BTN}>{DOT}Interview</summary>
              <div style={SHEET}>
                {LABEL('INTERVIEW')}
                <div style={S('display:flex;gap:8px;align-items:baseline')}>
                  <b style={S(`color:${C.pink};font:700 18px/1 Georgia,serif`)}>Q</b>
                  <div style={S('font-size:12px;line-height:1.55;font-weight:700;white-space:pre-line;overflow-wrap:anywhere')}>{nl(interviewQ)}</div>
                </div>
                <div style={S(`margin-top:12px;padding:12px 14px;border-radius:4px 12px 12px 12px;background:${C.oBg};color:${C.oInk};font-size:11px;line-height:1.7;white-space:pre-line;overflow-wrap:anywhere`)}>{nl(interviewA)}</div>
                <div style={S(`margin-top:6px;text-align:right;color:${T.sheetSoft};font-size:9px`)}>— {npc}</div>
              </div>
            </details>

            <details name="pm" style={S('min-width:0')}>
              <summary style={BTN}>{DOT}ToDo</summary>
              <div style={SHEET}>
                {LABEL('TODO')}
                <div style={S('font-size:10px;line-height:1.6')}>
                  {step('Schedule', <>
                    <div style={PRE}>{nl(scheduleNow)}</div>
                    <div style={S(`margin-top:3px;color:${T.sheetSoft};font-size:9px;white-space:pre-line;overflow-wrap:anywhere`)}>Next · {nl(scheduleNext)}</div>
                  </>, false, true)}
                  {step('Promise', <div style={PRE}>{nl(promises)}</div>)}
                  {step('Plan', <div style={PRE}>{nl(plan)}</div>, true)}
                </div>
              </div>
            </details>

          </div>
        </div>

        {genreTags && <div style={S(`margin-top:8px;text-align:right;color:${C.soft};font-size:9px;line-height:1.6;overflow-wrap:anywhere`)}>{genreTags}</div>}
      </div>
    </details>
  );
}
