function Petalglass({
  date = '', time = '', location = '',
  relation = '', dday = '',
  npc = '', img = '',
  npcAvatar = '', pcAvatar = '',
  npcKaomoji = '', npcThought = '', npcMind = '',
  pcKaomoji = '', pcThought = '',
  npcCall = '', pcCall = '',
  npcOutfit = '', npcPose = '',
  pcOutfit = '', pcPose = '',
  interviewQ = '', interviewA = '',
  scheduleNow = '', scheduleNext = '', promises = '', plan = '',
  genreTags = ''
}) {
  /* 이미지: img에 파일명만 오면 IMG_BASE + 파일명 + .jpg, http로 시작하면 그 주소 그대로 */
  const IMG_BASE = 'https://raw.githubusercontent.com/usagiarchiving/white/main/data/images/petal/';
  const SRC = (key, def) => {
    const k = String(key || '').trim();
    return /^(https?:\/\/|data:)/.test(k) ? k : IMG_BASE + (k || def).replace(/\.(jpe?g|png|webp)$/i, '') + '.jpg';
  };
  const imgSrc = SRC(img, 'default');
  /* Status 프로필 사진: npcAvatar(왼쪽·주황), pcAvatar(오른쪽·하늘). 비우면 npc.jpg / pc.jpg */
  const npcAvSrc = SRC(npcAvatar, 'npc');
  const pcAvSrc = SRC(pcAvatar, 'pc');
  /* 프로필 사진 모양: false = 네모, true = 동그라미 */
  const ROUND = true;
  const AVR = ROUND ? ';border-radius:50%' : '';

  /* 사진 아래 그라데이션: false = 흰색, true = 검정 */
  const DARK = false;
  const FADE = DARK
    ? 'linear-gradient(180deg,transparent,#000000b3)'
    : 'linear-gradient(180deg,transparent,#ffffffe6)';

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

  /* 메뉴: 회색 세그먼트 바 안에 버튼 4개. 열린 버튼은 흰색 알약 (아래 <style>이 처리) */
  const TAB = (i) => ({
    ...S("display:flex;align-items:center;justify-content:center;height:28px;padding:0;white-space:nowrap;overflow:hidden;border:0;border-radius:8px;background:none;color:#8e8e93;font:7px monospace;cursor:pointer;list-style:none;box-sizing:border-box;-webkit-tap-highlight-color:transparent"),
    position: 'absolute', top: '5px', width: 'calc((100% - 10px) / 4)', left: `calc(5px + (100% - 10px) / 4 * ${i})`
  });
  const ICON = S("margin-right:3px;opacity:.65");
  const PANEL = S("margin-top:12px;color:#3a3a3c;text-align:left;box-sizing:border-box");
  const PRE = S("white-space:pre-line;overflow-wrap:anywhere");

  /* Profile 라벨/값 */
  const pf = (label, text) => (
    <div>
      <span style={S("display:block;margin-bottom:2px;color:#aeaeb2;font:700 8px monospace")}>{label}</span>
      <div style={PRE}>{nl(text)}</div>
    </div>
  );

  return (
    <details open style={S("max-width:420px;margin:0 auto;border:1px solid #e3e3e6;border-radius:22px;background:#fff;box-shadow:0 8px 24px #0000000f;overflow:hidden;color:#3a3a3c;font-family:Pretendard,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;box-sizing:border-box")}>

      {/* 날짜 / 장소 / 시간: 처음엔 열려 있고, 누르면 알약 모양으로 접힘 */}
      <summary style={S("display:flex;align-items:center;gap:10px;height:42px;padding:0 18px;cursor:pointer;list-style:none;white-space:nowrap;box-sizing:border-box")}>
        <b style={S("flex:none;color:#1c1c1e;font-size:12px;font-weight:700")}>{date}</b>
        <span style={S("flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;color:#8e8e93;font-size:11px")}>{location}</span>
        <b style={S("flex:none;color:#1c1c1e;font-size:12px;font-weight:700")}>{time}</b>
      </summary>

      <div style={S("padding:10px;border-top:1px solid #e3e3e6;background:#fff;box-sizing:border-box")}>

        {/* 이미지 + 속마음 */}
        <div style={S("position:relative;border-radius:18px;overflow:hidden;background:#f2f2f4;box-shadow:inset 0 0 0 1px #e8e8eb")}>
          <img
            src={imgSrc}
            alt={npc}
            onError={(e) => { const d = IMG_BASE + 'default.jpg'; if (e.currentTarget.src !== d) e.currentTarget.src = d; }}
            style={S("display:block;width:100%;height:auto")}
          />
          <div style={S("position:absolute;left:0;right:0;bottom:0;height:60%;pointer-events:none;background:" + FADE)} />
          <div style={S("position:absolute;left:9px;right:9px;bottom:9px;padding:16px 13px 8px;border:1px solid #ffffffdc;border-radius:15px;background:#ffffffc7;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);box-shadow:0 5px 20px #00000016,inset 0 0 0 3px #ffffff66;color:#3a3a3c;box-sizing:border-box")}>
            <b style={S("position:absolute;top:-11px;left:12px;padding:4px 12px;border:2px solid #fff;border-radius:30px;background:linear-gradient(120deg,#e5e5ea,#f4f4f6);color:#2c2c2e;font-size:9px;font-weight:700;box-shadow:0 3px 8px #00000012")}>{npc}</b>
            <div style={S("font-size:10px;line-height:1.7;font-weight:600;white-space:pre-line;overflow-wrap:anywhere")}>{nl(npcMind)}</div>
          <span style={S("display:block;width:0;height:0;margin:5px 0 0 auto;border-left:3px solid transparent;border-right:3px solid transparent;border-top:4px solid #3a3a3c;opacity:.55")} />
          </div>
        </div>

        {/* 버튼 4개: 누르면 아래로 펼쳐짐 */}
        <div style={S("position:relative;margin-top:10px;padding-top:38px")}>
          <style dangerouslySetInnerHTML={{ __html: "details[name=pm]>summary::-webkit-details-marker{display:none}details[name=pm][open]>summary{background:#fff!important;color:#393941!important;box-shadow:0 1px 4px #00000012}details[name=pm][open]>summary span{opacity:1!important}" }} />
          <div style={S("position:absolute;top:0;left:0;right:0;height:38px;border:1px solid #e7e7ec;border-radius:12px;background:#f1f1f4;box-sizing:border-box")} />

          {/* Status: 관계/디데이 + 생각 */}
          <details name="pm" style={S("display:block")}>
            <summary style={TAB(0)}><span style={ICON}>♥</span>Status</summary>
            <div style={PANEL}>
              <div style={S("display:flex;width:100%;align-items:center;justify-content:space-between;padding:0 2px 10px;border-bottom:1px solid #e3e3e6;font-size:10px;box-sizing:border-box")}>
                <span style={S("padding:4px 0;font-weight:700;overflow-wrap:anywhere")}>{relation}</span>
                <b style={S("padding:4px 8px;border-radius:6px;background:#f3f3f6;color:#51515d;font-weight:600;white-space:nowrap")}>♥ {dday}</b>
              </div>
              <div style={S("padding:16px 2px 4px")}>
                <div style={S("position:relative;min-height:40px;padding-left:50px")}>
                  <div style={S("position:absolute;left:0;top:0;width:36px;height:36px;overflow:hidden;border:2px solid #fff1e6;box-shadow:0 2px 5px #0000001a;background:#f0f0f0" + AVR)}>
                    <img src={npcAvSrc} alt={npc} onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} style={S("display:block;width:100%;height:100%;object-fit:cover")} />
                  </div>
                  <div style={S("margin:0 3px 4px;color:#b0612e;font:10px/1.3 monospace;white-space:nowrap;text-align:left")}>{npcKaomoji}</div>
                  <div style={S("position:relative;width:fit-content;max-width:100%;padding:9px 12px;border-radius:14px;background:#fff1e6;color:#a0582c;font-size:9px;line-height:1.65;text-align:left;white-space:pre-line;overflow-wrap:anywhere;box-sizing:border-box")}>
                    <svg width="10" height="12" viewBox="0 0 10 12" style={S("position:absolute;top:11px;left:-7px;display:block;overflow:visible")}><path d="M10 0H7C7 3 4.6 5 .6 5.7Q0 6 .6 6.3C4.6 7 7 9 7 12H10Z" fill="#fff1e6" /></svg>
                    {nl(npcThought)}
                  </div>
                </div>
                <div style={S("position:relative;display:flex;flex-direction:column;align-items:flex-end;min-height:40px;margin-top:16px;padding-right:50px")}>
                  <div style={S("position:absolute;right:0;top:0;width:36px;height:36px;overflow:hidden;border:2px solid #eaf5fd;box-shadow:0 2px 5px #0000001a;background:#f0f0f0" + AVR)}>
                    <img src={pcAvSrc} alt="" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} style={S("display:block;width:100%;height:100%;object-fit:cover")} />
                  </div>
                  <div style={S("margin:0 3px 4px;color:#3a7ca8;font:10px/1.3 monospace;white-space:nowrap;text-align:right")}>{pcKaomoji}</div>
                  <div style={S("position:relative;width:fit-content;max-width:100%;padding:9px 12px;border-radius:14px;background:#eaf5fd;color:#3a7ca8;font-size:9px;line-height:1.65;text-align:left;white-space:pre-line;overflow-wrap:anywhere;box-sizing:border-box")}>
                    <svg width="10" height="12" viewBox="0 0 10 12" style={S("position:absolute;top:11px;right:-7px;display:block;overflow:visible")}><path d="M0 0H3C3 3 5.4 5 9.4 5.7Q10 6 9.4 6.3C5.4 7 3 9 3 12H0Z" fill="#eaf5fd" /></svg>
                    {nl(pcThought)}
                  </div>
                </div>
              </div>
            </div>
          </details>

          {/* Profile */}
          <details name="pm" style={S("display:block")}>
            <summary style={TAB(1)}><span style={ICON}>♡</span>Profile</summary>
            <div style={PANEL}>
              <div style={S("padding:4px 8px 12px;font-size:12px;line-height:1.8")}>
                <div style={S("display:flex;align-items:flex-start;justify-content:space-between;gap:10px;padding:6px 6px 10px")}>
                  <div style={S("display:flex;flex-direction:column;align-items:flex-start;min-width:0;max-width:48%")}>
                    <div style={S("padding:7px 12px;border-radius:14px;background:#ffe9d8;color:#a0582c;box-shadow:0 1px 2px #0000000d;font-size:10px;line-height:1.4;overflow-wrap:anywhere")}>{npcCall}</div>
                    <div style={S("width:0;height:0;margin-left:14px;border-left:6px solid transparent;border-right:6px solid transparent;border-top:7px solid #ffe9d8")} />
                    <span style={S("margin-top:4px;padding:4px 11px;border:1px solid #f6d6bd;border-radius:12px;background:#fff;color:#b0612e;font:11px/1.3 monospace;white-space:nowrap")}>{npcKaomoji}</span>
                  </div>
                  <div style={S("display:flex;flex-direction:column;align-items:flex-end;min-width:0;max-width:48%")}>
                    <div style={S("padding:7px 12px;border-radius:14px;background:#e1f0fb;color:#3a7ca8;box-shadow:0 1px 2px #0000000d;font-size:10px;line-height:1.4;overflow-wrap:anywhere")}>{pcCall}</div>
                    <div style={S("width:0;height:0;margin-right:14px;border-left:6px solid transparent;border-right:6px solid transparent;border-top:7px solid #e1f0fb")} />
                    <span style={S("margin-top:4px;padding:4px 11px;border:1px solid #c9e3f5;border-radius:12px;background:#fff;color:#3a7ca8;font:11px/1.3 monospace;white-space:nowrap")}>{pcKaomoji}</span>
                  </div>
                </div>
                <div style={S("height:1px;margin:0 6px;background:#efeff1")} />
                <div style={S("display:grid;grid-template-columns:1fr 1fr;gap:10px 18px;margin-top:10px;padding:0 6px;color:#636366;font-size:11px;line-height:1.6")}>
                  {pf('OUTFIT', npcOutfit)}
                  {pf('OUTFIT', pcOutfit)}
                  {pf('POSE', npcPose)}
                  {pf('POSE', pcPose)}
                </div>
              </div>
            </div>
          </details>

          {/* Interview */}
          <details name="pm" style={S("display:block")}>
            <summary style={TAB(2)}><span style={ICON}>✎</span>Interview</summary>
            <div style={PANEL}>
              <div style={S("padding:2px 14px 0;font-size:10px;line-height:1.6;overflow-wrap:anywhere")}>
                <div style={PRE}><b>Q.</b> {nl(interviewQ)}</div>
                <div style={S("margin-top:6px;padding-left:10px;border-left:2px solid #d1d1d6;color:#8e8e93;white-space:pre-line;overflow-wrap:anywhere")}><b>A.</b> {nl(interviewA)}</div>
              </div>
            </div>
          </details>

          {/* ToDo */}
          <details name="pm" style={S("display:block")}>
            <summary style={TAB(3)}><span style={ICON}>✓</span>ToDo</summary>
            <div style={PANEL}>
              <div style={S("padding:0 8px 12px;font-size:10px;line-height:1.6")}>
                <div style={S("padding:8px 8px 8px 26px;background:#fff;overflow-wrap:anywhere;box-sizing:border-box")}>
                  <div style={S("position:relative")}>
                    <span style={S("position:absolute;left:-19px;top:5px;width:5px;height:5px;box-sizing:border-box;border:1px solid #8e8e93;border-radius:50%;background:#8e8e93")} />
                    <span style={S("position:absolute;left:-17px;top:14px;bottom:-15px;width:1px;background:#e3e3e6")} />
                    <span style={S("display:block;color:#6e6e73;font-size:10px;font-weight:700;line-height:14px")}>Schedule</span>
                    <div style={PRE}>{nl(scheduleNow)}</div>
                    <div style={S("margin-top:4px;padding-left:10px;border-left:2px solid #d1d1d6;color:#8e8e93;font-size:9px;white-space:pre-line;overflow-wrap:anywhere")}>Next · {nl(scheduleNext)}</div>
                  </div>
                  <div style={S("position:relative;margin-top:14px")}>
                    <span style={S("position:absolute;left:-19px;top:5px;width:5px;height:5px;box-sizing:border-box;border:1px solid #8e8e93;border-radius:50%;background:#fff")} />
                    <span style={S("position:absolute;left:-17px;top:14px;bottom:-15px;width:1px;background:#e3e3e6")} />
                    <span style={S("display:block;color:#6e6e73;font-size:10px;font-weight:700;line-height:14px")}>Promise</span>
                    <div style={PRE}>{nl(promises)}</div>
                  </div>
                  <div style={S("position:relative;margin-top:14px")}>
                    <span style={S("position:absolute;left:-19px;top:5px;width:5px;height:5px;box-sizing:border-box;border:1px solid #8e8e93;border-radius:50%;background:#fff")} />
                    <span style={S("display:block;color:#6e6e73;font-size:10px;font-weight:700;line-height:14px")}>Plan</span>
                    <div style={PRE}>{nl(plan)}</div>
                  </div>
                </div>
              </div>
            </div>
          </details>

        </div>

        <div style={S("margin-top:8px;padding:0 4px;text-align:right;color:#8e8e93;font-size:9px;line-height:1.6;overflow-wrap:anywhere")}>{genreTags}</div>
      </div>
    </details>
  );
}
