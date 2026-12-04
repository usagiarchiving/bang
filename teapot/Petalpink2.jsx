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
  /* 이미지: img에 파일명만 오면 IMG_BASE + 파일명 + .jpg, http로 시작하면 그 주소 그대로 */
  const IMG_BASE = 'https://raw.githubusercontent.com/usagiarchiving/white/main/data/images/petal/';
  const imgKey = String(img || '').trim();
  const imgSrc = /^(https?:\/\/|data:)/.test(imgKey)
    ? imgKey
    : IMG_BASE + (imgKey || 'default').replace(/\.(jpe?g|png|webp)$/i, '') + '.jpg';

  /* 원본 HTML의 style 문자열을 그대로 React style 객체로 변환 */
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

  const BTN = S("display:flex;align-items:center;justify-content:center;min-height:36px;padding:8px 0;white-space:nowrap;overflow:hidden;border:1px solid #f2dfe6;border-radius:13px;background:linear-gradient(145deg,#fff,#fdf3f6);box-shadow:0 3px 6px #b9708a10;color:#6e4b58;font:8px monospace;cursor:pointer;list-style:none;box-sizing:border-box");
  const ICON = S("margin-right:3px;color:#dcaabd");
  const POP = S("position:absolute;top:50%;transform:translateY(-50%);left:10px;right:10px;max-height:calc(100% - 2px);overflow-y:auto;z-index:30;padding:6px;border:1px solid #efd5df;border-radius:22px;background:#fff;box-shadow:0 24px 80px #6b2a4530,inset 0 0 0 3px #fff;color:#6e4b58;text-align:left;box-sizing:border-box");
  const PRE = S("white-space:pre-line;overflow-wrap:anywhere");
  const BAR = <span style={S("color:#dcaabd")}>|</span>;

  /* Profile 라벨/값 */
  const pf = (label, text) => (
    <div>
      <span style={S("display:block;margin-bottom:2px;color:#c4a0b0;font:700 8px monospace")}>{label}</span>
      <div style={PRE}>{nl(text)}</div>
    </div>
  );

  return (
    <details open style={S("max-width:420px;margin:0 auto;color:#6e4b58;font-family:Pretendard,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;box-sizing:border-box")}>
      <summary style={S("display:flex;align-items:center;gap:9px;min-height:39px;padding:6px 10px;border:1px solid #f1dae3;border-radius:13px;background:linear-gradient(120deg,#fff,#fcf0f4);box-shadow:0 4px 14px #c98aa310;cursor:pointer;list-style:none;box-sizing:border-box")}>
        <span style={S("flex:1;min-width:0;padding:6px 9px;border:1px solid #f4e2e9;border-radius:8px;background:#ffffffb5;color:#6e4b58;font:600 10px monospace;white-space:nowrap;overflow:hidden;text-overflow:ellipsis")}>🗓️ {BAR} {date} {BAR} {time} {BAR} {location}</span>
        <span style={S("color:#c58aa0;font-size:12px")}>⌄</span>
      </summary>

      <div style={S("position:relative;margin-top:9px;padding:8px;border:1px solid #f1dae3;border-radius:24px;background:linear-gradient(145deg,#fffafc,#fcf0f4);box-shadow:0 14px 40px #b9708a1a,inset 0 0 0 4px #ffffff90;box-sizing:border-box")}>
        <div style={S("position:relative")}>

          {/* 이미지 + 관계/디데이 칩 + 이름 태그 */}
          <div style={S("position:relative;border-radius:18px;overflow:hidden;background:#f6eef1;box-shadow:inset 0 0 0 1px #f1dae3")}>
            <img
              src={imgSrc}
              alt={npc}
              onError={(e) => { const d = IMG_BASE + 'default.jpg'; if (e.currentTarget.src !== d) e.currentTarget.src = d; }}
              style={S("display:block;width:100%;aspect-ratio:3/2;object-fit:cover;object-position:center 30%")}
            />
            <div style={S("position:absolute;left:0;right:0;bottom:0;height:45%;background:linear-gradient(180deg,transparent,#fcf0f4e6);pointer-events:none")} />
            <div style={S("position:absolute;top:9px;left:9px;display:flex;max-width:calc(100% - 18px);border:1px solid #f0d4df;border-radius:20px;background:#ffffffe6;overflow:hidden;font-size:9px;box-shadow:0 3px 10px #8a3d5a1a;box-sizing:border-box")}>
              <span style={S("padding:4px 10px;background:linear-gradient(120deg,#f2c9d8,#f9dde7);color:#8a4560;font-weight:700;overflow-wrap:anywhere")}>{relation}</span>
              <b style={S("padding:4px 11px;color:#b0708a;font-weight:600;white-space:nowrap")}>♥ {dday}</b>
            </div>
            <b style={S("position:absolute;left:10px;bottom:9px;padding:5px 13px;border:2px solid #fff;border-radius:30px;background:linear-gradient(120deg,#f4c8d8,#fbe3eb);color:#8a4560;font-size:10px;font-weight:700;box-shadow:0 4px 9px #b0708a30")}>{npc}</b>
          </div>

          {/* 생각 말풍선 */}
          <div style={S("margin-top:10px;padding:14px 12px;border:1px solid #f4e0e8;border-radius:17px;background-color:#ffffffd9;background-image:radial-gradient(circle,#fcedf2 1.4px,transparent 1.7px);background-size:20px 20px;box-sizing:border-box")}>
            <div style={S("display:flex;flex-direction:column;align-items:flex-start;width:fit-content;max-width:90%")}>
              <span style={S("position:relative;z-index:1;margin:0 0 -8px 10px;padding:3px 9px;border:1px solid #cddff0;border-radius:12px;background:#fff;color:#3b6a94;font:10px/1.3 monospace;white-space:nowrap")}>{npcKaomoji}</span>
              <div style={S("padding:14px 12px 8px;border-radius:14px;background:#eef5fb;color:#3b6a94;box-shadow:0 1px 2px #0000000d;font-size:9px;line-height:1.65;white-space:pre-line;overflow-wrap:anywhere")}>{nl(npcThought)}</div>
            </div>
            <div style={S("display:flex;flex-direction:column;align-items:flex-end;width:fit-content;max-width:90%;margin-left:auto;margin-top:10px")}>
              <span style={S("position:relative;z-index:1;margin:0 10px -8px 0;padding:3px 9px;border:1px solid #f4d3df;border-radius:12px;background:#fff;color:#9b3e61;font:10px/1.3 monospace;white-space:nowrap")}>{pcKaomoji}</span>
              <div style={S("padding:14px 12px 8px;border-radius:14px;background:#fdf2f6;color:#9b3e61;box-shadow:0 1px 2px #0000000d;font-size:9px;line-height:1.65;white-space:pre-line;overflow-wrap:anywhere")}>{nl(pcThought)}</div>
            </div>
          </div>

          {/* 속마음 */}
          <div style={S("position:relative;margin-top:18px;padding:18px 15px 12px;border:1px solid #ecc6d4;border-radius:17px;background:linear-gradient(120deg,#ffffffed,#fdf1f5d9);box-shadow:0 5px 20px #8a3d5a1a,inset 0 0 0 3px #ffffff80;box-sizing:border-box")}>
            <b style={S("position:absolute;top:-11px;left:14px;padding:4px 12px;border:2px solid #fff;border-radius:30px;background:linear-gradient(120deg,#f4c8d8,#fbe3eb);color:#8a4560;font:700 9px monospace;box-shadow:0 4px 9px #b0708a20")}>♡ mind</b>
            <div style={S("font-size:10px;line-height:1.75;font-weight:600;white-space:pre-line;overflow-wrap:anywhere")}>{nl(npcMind)}</div>
          </div>

          {/* 하단 버튼 3개 + 팝업 */}
          <div style={S("display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-top:14px")}>

            {/* Profile */}
            <details name="pm" style={S("min-width:0;display:block")}>
              <summary style={BTN}><span style={ICON}>♡</span>Profile</summary>
              <div style={POP}>
                <div style={S("padding:4px 8px 12px;font-size:12px;line-height:1.8")}>
                  <div style={S("display:flex;align-items:flex-start;justify-content:space-between;gap:10px;padding:6px 6px 10px")}>
                    <div style={S("display:flex;flex-direction:column;align-items:flex-start;min-width:0;max-width:48%")}>
                      <div style={S("padding:7px 12px;border-radius:14px;background:#e5eff9;color:#3b6a94;box-shadow:0 1px 2px #0000000d;font-size:10px;line-height:1.4;overflow-wrap:anywhere")}>{npcCall}</div>
                      <div style={S("width:0;height:0;margin-left:14px;border-left:6px solid transparent;border-right:6px solid transparent;border-top:7px solid #e5eff9")} />
                      <span style={S("margin-top:4px;padding:4px 11px;border:1px solid #cddff0;border-radius:12px;background:#fff;color:#3b6a94;font:11px/1.3 monospace;white-space:nowrap")}>{npcKaomoji}</span>
                    </div>
                    <div style={S("display:flex;flex-direction:column;align-items:flex-end;min-width:0;max-width:48%")}>
                      <div style={S("padding:7px 12px;border-radius:14px;background:#fcebf2;color:#9b3e61;box-shadow:0 1px 2px #0000000d;font-size:10px;line-height:1.4;overflow-wrap:anywhere")}>{pcCall}</div>
                      <div style={S("width:0;height:0;margin-right:14px;border-left:6px solid transparent;border-right:6px solid transparent;border-top:7px solid #fcebf2")} />
                      <span style={S("margin-top:4px;padding:4px 11px;border:1px solid #f4d3df;border-radius:12px;background:#fff;color:#9b3e61;font:11px/1.3 monospace;white-space:nowrap")}>{pcKaomoji}</span>
                    </div>
                  </div>
                  <div style={S("height:1px;margin:0 6px;background:#f3e6eb")} />
                  <div style={S("display:grid;grid-template-columns:1fr 1fr;gap:10px 18px;margin-top:10px;padding:0 6px;color:#8a6a77;font-size:11px;line-height:1.6")}>
                    {pf('OUTFIT', npcOutfit)}
                    {pf('OUTFIT', pcOutfit)}
                    {pf('POSE', npcPose)}
                    {pf('POSE', pcPose)}
                  </div>
                </div>
              </div>
            </details>

            {/* Interview */}
            <details name="pm" style={S("min-width:0;display:block")}>
              <summary style={BTN}><span style={ICON}>✎</span>Interview</summary>
              <div style={POP}>
                <div style={S("padding:8px;font-size:10px;line-height:1.6")}>
                  <div style={S("padding:13px;border:1px solid #f1dde5;border-radius:13px;background:#fdf1f5;overflow-wrap:anywhere;box-sizing:border-box")}>
                    <div style={PRE}><b>Q.</b> {nl(interviewQ)}</div>
                    <div style={S("margin-top:6px;padding-left:10px;border-left:2px solid #efc9d7;color:#b58398;white-space:pre-line;overflow-wrap:anywhere")}><b>A.</b> {nl(interviewA)}</div>
                  </div>
                </div>
              </div>
            </details>

            {/* ToDo */}
            <details name="pm" style={S("min-width:0;display:block")}>
              <summary style={BTN}><span style={ICON}>✓</span>ToDo</summary>
              <div style={POP}>
                <div style={S("padding:0 8px 12px;font-size:10px;line-height:1.6")}>
                  <div style={S("padding:8px 8px 8px 26px;background:#fff;overflow-wrap:anywhere;box-sizing:border-box")}>
                    <div style={S("position:relative")}>
                      <span style={S("position:absolute;left:-19px;top:5px;width:5px;height:5px;box-sizing:border-box;border:1px solid #e3a3ba;border-radius:50%;background:#e3a3ba")} />
                      <span style={S("position:absolute;left:-17px;top:14px;bottom:-15px;width:1px;background:#f0d4df")} />
                      <span style={S("display:block;color:#b0708a;font-size:10px;font-weight:700;line-height:14px")}>Schedule</span>
                      <div style={PRE}>{nl(scheduleNow)}</div>
                      <div style={S("margin-top:4px;padding-left:10px;border-left:2px solid #efc9d7;color:#b58398;font-size:9px;white-space:pre-line;overflow-wrap:anywhere")}>Next · {nl(scheduleNext)}</div>
                    </div>
                    <div style={S("position:relative;margin-top:14px")}>
                      <span style={S("position:absolute;left:-19px;top:5px;width:5px;height:5px;box-sizing:border-box;border:1px solid #e3a3ba;border-radius:50%;background:#fff")} />
                      <span style={S("position:absolute;left:-17px;top:14px;bottom:-15px;width:1px;background:#f0d4df")} />
                      <span style={S("display:block;color:#b0708a;font-size:10px;font-weight:700;line-height:14px")}>Promise</span>
                      <div style={PRE}>{nl(promises)}</div>
                    </div>
                    <div style={S("position:relative;margin-top:14px")}>
                      <span style={S("position:absolute;left:-19px;top:5px;width:5px;height:5px;box-sizing:border-box;border:1px solid #e3a3ba;border-radius:50%;background:#fff")} />
                      <span style={S("display:block;color:#b0708a;font-size:10px;font-weight:700;line-height:14px")}>Plan</span>
                      <div style={PRE}>{nl(plan)}</div>
                    </div>
                  </div>
                </div>
              </div>
            </details>

          </div>
        </div>

        <div style={S("margin-top:8px;padding:0 4px;text-align:right;color:#b07890;font-size:9px;line-height:1.6;overflow-wrap:anywhere")}>{genreTags}</div>
      </div>
    </details>
  );
}
