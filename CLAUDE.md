# white — 작업 규칙 (토큰 절약)

GitHub Pages 정적 사이트. 빌드·테스트 없음. 데이터는 화면에서 GitHub API로 직접 커밋됨 (`ghdb.js`).

## 지도
- `index.html` + 루트 `script.js` `style.css` `theme.css` `ghdb.js` `vault*.js` `site-*.js` — 메인 화면
- `category/<메뉴>/` — 메뉴별 페이지 (`index.html` + 같은 이름 `.js` `.css`)
  - `category/minjung/minjung.js` (380KB) · `category/minjung/status/` (index.html 320KB) · `category/diary/diary.js` (210KB) — **매우 큼**
- `editor/` 에디터·스킨 · `apt-sim/` 별도 앱 · `.github/workflows/` 봇(insta·letter·ohaasa·calendar·vault)
- 데이터(코드 아님): `data/` `minjung/*.json` `myhome/*.json` `diary/*.json` `capture/` — 형식은 각 폴더 README.md

## 토큰 규칙
1. **큰 파일 통째로 Read 금지.** 먼저 `Grep`(-n)으로 위치 찾고 `Read`에 offset/limit(≈80줄)으로 그 부분만.
2. 데이터 JSON·이미지·`vendor/`·`.claude/skills/`는 읽지 말 것 (`.ignore`로 검색에서 제외됨). 형식이 필요하면 README.md만.
3. 수정은 `Edit`으로 작은 단위. 파일 전체 다시 쓰기(Write) 금지.
4. 화면 확인은 `node .claude/preview/preview.js <해시> [--click "셀렉터"]… [--scroll px] [--shot] [--pc]` 한 줄로 (비밀번호 없이 열림 · 가짜 데이터 `.claude/preview/fake.js`). 출력은 가로 넘침·화면 밖 요소·JS 에러만 짧게 → 레이아웃·깨짐 버그 고친 뒤 이걸로 검증. `--shot`(스샷 Read)은 꼭 눈으로 봐야 할 때만. 직접 Playwright 스크립트 새로 짜지 말 것.
5. 디자인 스킬(taste-skill 등)은 사용자가 `/이름`으로 부를 때만.
6. 탐색용 서브에이전트(Explore 등) 쓰지 말고 직접 Grep.
7. `.js`/`.css` 고치면 불러오는 HTML의 `?v=` 숫자 +1 (캐시).
8. 답변은 짧게: 바꾼 것만 한두 줄. 코드 전문 붙여넣지 말 것.
9. git: **수정이 끝나면 묻지 말고 바로 main 에도 올림** (사용자 지시: "앞으로 메인 바로 올려 묻지 말고"). 작업 브랜치 커밋·push → `git fetch origin main && git merge --no-edit FETCH_HEAD` (사이트가 쌓은 데이터 커밋 합치기) → 브랜치 push → `git push origin <브랜치>:main`. 강제 push 금지. `git log`/`git diff`는 `--stat`이나 `-n 5`로 짧게.

## 기능 규칙
- 새로 AI를 쓰는 기능을 만들면 **AI 설정 카테고리에 알아서 추가**: `minjung.js` `AI_CATS`(+ 필요하면 `AI_DEF`) ↔ `letter.py` `AI_CATS`·`THINK_DEFAULT`, 호출은 `gemini(..., cat='새이름', cfg=cfg)`.
- 채팅 관련 수정은 **메시지(`minjung.js` sn-*)와 대화(`status.js` st-talk-*) 둘 다** 같이 적용.
