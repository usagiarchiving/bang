# 김민정 기록 형식

`minjung/minjung.json` — 홈페이지 **김민정** 메뉴에서 남긴 모든 기록.
화면에서 추가·수정·삭제하면 이 파일도 똑같이 바뀌어요 (저장할 때마다 커밋 하나).

- 사진: `minjung/images/outfit/` (오늘의 옷), `minjung/images/icons/` (메뉴 아이콘)
- 방 배경·캐릭터 그림: `minjung/assets/` (바꾸려면 같은 이름으로 덮어쓰기)
  - `living-mobile.webp` 모바일용 거실 · `living-pc.webp` PC용 거실 · `bedroom.webp` 침실 · `character.webp` 캐릭터(배경 투명) · `home.webp` 홈 스티커(배경 투명)

## 공통 규칙

기록 하나하나는 모두 이 네 가지를 가져요.

| 필드 | 뜻 |
| --- | --- |
| `id` | 기록 이름표 (지우거나 고칠 때 씀) |
| `date` | 날짜 `YYYY-MM-DD` (한국 시간) |
| `time` | 시간 `HH:MM` — 처음엔 저장한 시각, 화면에서 고칠 수 있음 |
| `at` | 마지막으로 이 기록을 바꾼 실제 시각 (+09:00 포함) |

빈 칸(메모 없음 등)은 키 자체를 저장하지 않아요.

```json
{
  "version": 1,
  "updated_at": "2026-11-22T14:30:12+09:00",
  "profile": [ ... ],
  "icons": { ... },
  "hp": [ ... ], "lines": [ ... ], "library": [ ... ],
  "condition": [ ... ], "beauty": [ ... ], "outfit": [ ... ], "diary": [ ... ],
  "symptom_tags": ["배아픔", "두통"],
  "beauty_steps": { "morning": [...], "night": [...], "etc": [...] }
}
```

## 하트 (HP)

`hp` — 오른쪽 위 하트. 화면에는 가장 최근 기록이 보여요.

```json
{ "id": "hpm3x1a2b", "date": "2026-11-22", "time": "09:10", "v": 3, "memo": "잠을 못 잠", "at": "..." }
```

`v` = 꽉 찬 하트 개수 (0~5).

## 대사 (속마음)

`lines` — 대사창에 나오는 말. 가장 최근 대사가 화면에 나와요.

```json
{ "id": "ln...", "date": "2026-11-22", "time": "14:30", "text": "오늘은 좀 피곤하다…", "at": "..." }
```

예전 **손 끝에 남는 것**(oneline) 카테고리의 글 77개도 여기로 옮겼어요. 그런 기록에는 `"from": "oneline-<예전 번호>"`가 붙어 있어요 (글 속 HTML은 줄바꿈만 남기고 글자만).

## Profile

`profile` — 순서대로 보여 줄 항목 목록 (항목 이름도 바꿀 수 있음).

```json
[ { "id": "pf0", "label": "이름", "value": "김민정" }, { "id": "pf1", "label": "생년월일", "value": "2002년생" } ]
```

## Library

화면에서는 아래 메뉴 **Menu → Library** 로 열어요. 탭: All · Book · YouTube · Movie · Drama · Anime · Webtoon · Game · Song · Show · etc.
(예전 '흐린 날의 고백' 카테고리를 없애고 쓸모 있던 기능 — 작품 검색, 표지, 만든 사람·연도, 태그, N회차 — 을 여기로 옮겼어요.)

`library`

```json
{ "id": "lb...", "type": "movie", "title": "노트북", "creator": "닉 카사베츠", "year": "2004",
  "cover": "https://image.tmdb.org/t/p/w200/....jpg", "status": "done", "rating": 5, "tags": ["로맨스"],
  "memo": "...", "date": "2026-11-22", "time": "20:00", "at": "..." }
```

| 필드 | 값 |
| --- | --- |
| `type` | `book` · `youtube` · `movie` · `drama` · `anime` · `webtoon` · `game` · `song` · `show` · `etc` |
| `status` | `want` 보고 싶음 · `now` 보는 중 · `done` 다 봄 |
| `rating` | 하트 1~5 (없으면 키 없음) |
| `creator` · `year` | 만든 사람(감독·작가·채널·가수) · 연도 |
| `cover` | 표지. 검색으로 고르면 바깥 주소(https://…), 직접 올리면 `minjung/images/covers/…` |
| `url` | YouTube 링크 (표지가 없으면 썸네일을 씀) |
| `tags` | 태그 목록 (`#` 없이) |

- 작품 검색: 영화·드라마·애니는 TMDB, 책은 카카오 책 검색.
- 같은 종류·같은 제목을 여러 번 기록하면 날짜 순서대로 `1회차`, `2회차`… 로 보여요 (저장은 따로 안 함).

## Condition (몸 상태)

`condition` — 하루에 여러 번, 시간대별로 기록. `type`으로 나뉘어요.
마이홈 **요리** 칸에 적은 아침·점심·저녁·밤도 여기 Meal로 들어와요 (`id: cd_cook_<날짜>_<칸>`, `from: myhome-cook`). 요리 → 식사 한쪽으로만이라, 여기서 쓴 식사가 마이홈 요리로 가지는 않아요.
화면에서는 Condition을 누르면 **Meal · Medicine** / **Symptom · Mood** 두 창 중 하나를 골라요 (저장은 둘 다 이 목록 하나).

```json
{ "id": "cd...", "type": "meal",     "date": "2026-11-22", "time": "08:20", "slot": "breakfast", "memo": "토스트" }
{ "id": "cd...", "type": "medicine", "date": "2026-11-22", "time": "09:00", "meds": ["비타민C", "마그네슘"], "other": "타이레놀", "name": "비타민C, 마그네슘, 타이레놀", "memo": "1알" }
{ "id": "cd...", "type": "symptom",  "date": "2026-11-22", "time": "09:10", "tags": ["두통"], "level": 3, "memo": "오른쪽" }
{ "id": "cd...", "type": "mood",     "date": "2026-11-22", "time": "20:00", "mood": "tired", "memo": "..." }
```

| 필드 | 값 |
| --- | --- |
| `slot` (meal) | `breakfast` · `lunch` · `dinner` · `snack` · `night` |
| `tags` (symptom) | `symptom_tags` 중에서 (화면에서 `+ tag`로 추가) |
| `level` (symptom) | 아픈 정도 1~5 |
| `mood` | `settings.mood_list`의 `key` (처음엔 `love` · `good` · `okay` · `meh` · `tired` · `sad` · `anxious` · `angry`) |

## Daily — Beauty

`beauty` — 루틴 기록. `beauty_steps`는 루틴 단계 목록(화면의 `edit steps`로 고침).

```json
{ "id": "bt...", "slot": "night", "date": "2026-11-22", "time": "23:40", "steps": ["클렌징", "토너", "크림"], "memo": "..." }
```

`slot`: `morning` · `night` · `etc` · `shower` (Shower는 탭 없이 + 버튼으로만 추가, All 탭에서 모아 보기)

## Daily — Outfit

`outfit` — 오늘의 옷 사진.

```json
{ "id": "of...", "date": "2026-11-22", "time": "10:05", "img": "minjung/images/outfit/1795000000000_ab12c.jpg", "memo": "..." }
```

사진을 지우면 이미지 파일도 같이 지워져요.

## Diary

`diary`

```json
{ "id": "dy...", "date": "2026-11-22", "time": "23:50", "title": "...", "body": "...",
  "imgs": ["minjung/images/diary/....jpg"], "tags": ["식사"] }
```

- `body` 본문. 글 사이 사진은 한 줄에 `![](사진 경로)` 로 들어가요 (블로그처럼 그 자리에 보임).
- `imgs` 본문 속 사진 목록 (앞의 것이 목록 썸네일), `tags` 태그 목록 (`#` 없이).
- 식사 관련 글 7개는 Condition의 Meal로 옮겼어요 (`condition`에 `type: meal`, 사진 있으면 `imgs`).
- 예전 **영원이라 쓰고, 오늘이라 읽는다**(daily) 글 18개를 여기로 옮겼어요. `"from": "daily-<예전 번호>"`가 붙어 있고, 그때 사진은 원래 자리(`data/images/daily/…` 등)를 그대로 가리켜요.
- 홈(토끼굴) 달력도 이 `diary`를 읽어서 표시하고, 달력에서 쓴 글도 여기로 저장돼요.

To Do 탭은 이 파일이 아니라 기존 투두(`data/todos.json`)를 그대로 읽고 체크해요.

## Quest (루틴)

첫 화면 날짜 아래 두루마리 칸(오늘 한 것/할 것)을 누르면 열려요. Daily = 매일, Weekly = 며칠마다·요일마다.

```json
"quests": [
  { "id": "q1", "kind": "daily",  "slot": "morning", "title": "이부자리 정리" },
  { "id": "q5", "kind": "repeat", "mode": "every", "every": 3, "title": "빨래" },
  { "id": "q6", "kind": "repeat", "mode": "week",  "days": [1, 4], "title": "분리수거" }
],
"quest_log": { "2026-11-22": { "q1": "08:10", "q5": "21:30" } }
```

| 필드 | 뜻 |
| --- | --- |
| `kind` | `daily` 매일 · `repeat` 반복 |
| `slot` (daily) | `morning` · `lunch` · `evening` · `etc` |
| `mode` (repeat) | `every` = 마지막으로 한 날부터 `every`일 지나면 다시 할 차례 · `week` = `days` 요일마다 (0 일요일 ~ 6 토요일) |
| `quest_log.<날짜>.<퀘스트id>` | 그 날 완료한 시각. 체크를 풀면 지워짐 |

## 설정 (첫 화면 꾸미기)

`settings` — 첫 화면 배경을 **꾹 누르면** 나오는 Room 메뉴에서 바꿔요.

```json
"settings": {
  "bg_off": false,
  "backgrounds": [ { "id": "living", "mobile": "minjung/assets/living-mobile.webp", "pc": "minjung/assets/living-pc.webp" } ],
  "character": "minjung/assets/character.webp",
  "layout":   { "mobile": { "x": 50, "h": 80 }, "pc": { "x": 50, "h": 90 } },
  "stickers": { "mobile": [ { "id": "st...", "img": "minjung/images/stickers/....png", "x": 30, "y": 24, "w": 28 } ], "pc": [] },
  "home":     { "mobile": { "x": 85, "y": 72, "w": 17 }, "pc": { "x": 92, "y": 85, "w": 6.5 } }
}
```

| 필드 | 뜻 |
| --- | --- |
| `mood_list` | Mood 목록 `[{ key, emoji, label }]` — Symptom·Mood 창 초록 동그라미로 편집 (증상 태그 `symptom_tags`도 같은 곳에서) |
| `med_list` | Medicine 고르기 목록 `[{ key, label }]` — Meal·Medicine 창 초록 동그라미로 순서·이름·추가·삭제, 쓰는 중엔 `+ add` |
| `lib_types` | Library 종류 목록 `[{ key, label }]` — 창 위 초록 동그라미로 순서·이름·추가·삭제 |
| `beauty_slots` | Beauty 구분 목록 `[{ key, label, tab }]` — `tab: false`면 위 탭 없이 + 버튼으로만 (예: Shower) |
| `bg_off` | `true`면 방 그림과 캐릭터를 끄고 점무늬 바탕 + 스티커만 보임 |
| `backgrounds` | 옆으로 밀어 넘기는 배경 순서. 모바일용·PC용 그림 따로 (`id`가 `bedroom`이면 밤에 그걸로 시작) |
| `character` | 캐릭터 그림 (배경 투명한 PNG 추천) |
| `layout.mobile` / `layout.pc` | 캐릭터 가운데 위치 `x`(%) · 높이 `h`(화면 높이의 %). 바닥에 붙어 있어서 아래 빈 공간 없음 |
| `stickers.mobile` / `stickers.pc` | 스티커 목록. 가운데 위치 `x`·`y`(%) · 너비 `w`(화면 너비의 %) |
| `home` | 홈 스티커(누르면 홈으로). `home.mobile` / `home.pc` 가운데 위치 `x`·`y`(%) · 너비 `w`(화면 너비의 %), 기본은 오른쪽 아래. `home.img` 바꾼 그림 (없으면 `minjung/assets/home.webp`). 꾹 → Room → **Home sticker** 에서 그림 바꾸기·기본으로 되돌리기, **Edit layout** 에서 끌어 옮기고 모서리로 크기 |
| `sticker_lib` | 내 스티커 모음 (그림 경로 목록). **다이어리 스티커 서랍과 같이 씀** — 여기 있는 그림은 방에서 떼도 파일을 지우지 않아요 |

모바일(폭 744px 미만)과 PC·아이패드는 배치를 따로 저장해요.
새로 올린 그림: `minjung/images/stickers/`, `minjung/images/character/`, `minjung/images/room/`

## 아이콘

`icons` — 메뉴 아이콘을 내 이미지로 바꾼 것. 키는 `profile` · `condition` · `daily` · `diary` · `menu` (아래 메뉴), `food` · `state` (Condition 안의 두 창), `library`.

```json
"icons": { "profile": "minjung/images/icons/1795000000000_ab12c.png" }
```

## 통계 낼 때

- 이번 달 두통 횟수 = `condition`에서 `type == "symptom"`이고 `tags`에 `"두통"`이 있고 `date`가 이번 달인 것의 개수
- 하루 평균 HP = `hp`를 `date`로 묶어 `v` 평균
- 시간 순서 = `date` + `time` 으로 정렬

## 하시온(내 여보♡) 메시지 · 편지 (첫 화면 퀘스트 아래 버튼)

- `minjung/sion.json` — 하시온 설정: 프로필 사진·이름, 프롬프트(프로필·성격·관계·말투·규칙·상황별 쓰는 법), 날씨 위치, Gemini 모델. Menu → BANG 에서 고침
  - 날씨 위치 `place: { name, lat, lon, at }` — `at`은 그 위치로 정한 때(ms). 알림 카드 날씨를 **꾹** → '현재 위치로 다시 설정', 마이홈 날씨 → '현재 위치로'. 둘 다 이 기기 `mh-place`와 함께 바뀌고, 더 최근에 정한 위치를 마이홈·김민정이 같이 따라감
- `minjung/letters.json` — 주고받은 메시지(`chat`)와 밤 편지(`letters`), 7통마다 정리되는 기억(`memory`).
- 만드는 곳: `.github/workflows/letter.yml` + `.github/scripts/letter.py` (저장소 Secret `GEMINI_API_KEY` 필요, 서브 키 `GEMINI_API_KEY_2`~`_4`는 한도가 차면 차례로 씀)
  - 아침 8:02 · 점심 12:32 · 저녁 7:02(한국 시간)에 시온이 먼저 메시지를 보냄 (GitHub 예약 실행이라 조금 늦을 수 있음)
  - 메시지를 보내면 4초 뒤 한 번에 답장, 편지는 Letter 탭에서 하루 한 통, 편지에 답장하면 답글
  - 시온은 그날의 혼잣말·일기·식사·기분·할 일·캘린더·다이어리·메모·집안일 기록을 읽고 씀
- `minjung/push.json` — 웹앱 알림을 켠 기기 목록 (창 위 종 버튼). 알림은 저장소 Secret `VAPID_PRIVATE_KEY`가 있어야 감
- 말풍선을 꾹 누르면(PC는 오른쪽 클릭) 하트 · 수정 · 복사 · 삭제. 하트 모아 보기와 검색은 창 위 버튼
- 시온이 사진을 보내면 `(사진: 설명)` 한 칸으로 와서 직사각형 칸으로 보임
- `letters.json` 의 `briefs` — 오늘의 알림(날씨·오하아사 운세·일정·시온 아침 메시지). 하트 아래 종 버튼에서 카드로 봄. 5시 이후 처음 들어갈 때 한 번 위에 띠로
- `letters.json` 의 `memory` / `memory_log` — 시온의 짧은 기억(편지 3통마다 정리)과 지난 기억. Menu → BANG 에서 보고 고침
- 채팅방 테마(시온 창 ☰ → 채팅방 설정): 카톡 .ktheme · 안드로이드 .apk 를 통째로 넣으면 배경 · 말풍선 · 기본 프사 · 색이 바뀜. 글꼴 파일도 넣을 수 있음.
  넣은 테마·글꼴은 `minjung/theme/` (그림 + theme.json)에 저장 → 폰·PC 어디서나 같은 테마. 기본 테마는 네코리락쿠마
- 전화 프로필(📞 → 편집): 이모티콘(기본 🐱) 또는 사진, 걸려 올 때 배경 → sion.json `call_emoji` · `call_photo` · `ring_bg`

## Status (시온이랑 같이 있는 방)

김민정 첫 화면의 새집 스티커를 누르면 화면 가득 열려요. 코드는 `category/minjung/status/`.

- `index.html` — 3D 무대·캐릭터·꾸미기·놀이 (Fluffy Poly Pals 코드를 Status용으로 손질: 무대 화면 가득, 김민정 색, 한 명만 보이기, 우리 집 방 4개, 눈 'ㅡ ㅡ'(`flat`) 추가)
- `status.js` — Status 기능 (상황 판단, 상태창, 대사창, 꾹 누르면 상태 카드, 시온 AI·기분, 상황 창, 저장)
- `status.css` — 김민정 색·갈무리 글꼴, 아래에서 올라오는 창(PC는 오른쪽)
- `three.min.js`(r128) · `fonts.css`

캐릭터: 시온 = 민트 고양이(왼쪽, 1P), 민정 = 회갈색 토끼(오른쪽, 2P). 색: 시온 톤다운 민트(#98B4A6 → 이름표는 밝기를 맞춘 #A3C6B4), 민정 분홍.

- 디자인: 갈무리 글꼴, 모양만 Petalpink 상태창 참고. 버튼 뒤는 아주 옅은 흰색 + 흐림
- 들어올 때: 게임 같은 로딩 화면 (새집 그림 · 진행 막대 · 팁), 3D가 준비되면 닫힘. 시온 AI는 그 뒤에도 '생각 중'
- 오른쪽 위: 날짜·시간, 그 밑에 작은 검은 글씨 `둘 다 집 · 낮 · 서재` (누르면 상황 창)
- 오른쪽 아래: 글자 `MENU` — 누르면 위로 대화·상황·놀이·꾸미기가 열리고 다시 누르면 닫힘
- 오른쪽 위 날짜 밑 줄(`둘 다 집 · 낮 · 서재`)을 누르면 바로 민정 위치 고르기 (왼쪽 아래 위치 알약과 같은 카드)
- 대화(MENU): 같이 있을 때 옆에서 직접 하는 말. 메시지(문자)와 따로 `letters.json`의 `status.talk`에 쌓임(민정 오른쪽 분홍, 시온 왼쪽 민트). 말하기 → 시온 AI(Status, 3번 키부터)가 그 말에 대답 → 대화창 + 메인 대사창 + 하는 일·기분도 바뀜. 들어올 때 하는 한마디는 대화 기록엔 안 남음
- 민정 한 줄: Status 대사창에서 한 줄을 고치면 대화에 `🐰 한 줄` 말풍선으로 남고 시온이 그걸 보고 대답 (`kind: 'line'`)
- 대화 기록에 하는 일도 남음: 민정 카드에서 하는 일을 저장하면 `🐰 공부 · 집안일` 줄(분홍), 시온 AI가 정한 하는 일이 바뀌면 `🐱 꾸벅꾸벅 졸기` 줄(민트) (`status.talk`의 `kind: 'act'`). 대화창엔 설명·예시 글 없음, 시온 말풍선 위 이름 없음, 보내기는 아이콘. 폰에선 대화창 위쪽 끝이 캐릭터 발밑까지
- 민정 하는 일 목록: 기본 숙면·공부·독서·마음·운동·작업·취미·집안일 + etc. 민정 카드 '목록 고치기'로 추가·이름 바꾸기·지우기 (`settings.status.acts`, 숙면·etc.는 고정). 캘린더 자동 고르기도 이 목록 이름으로
- 같이 있을 때(민정 집 + 시온 집, 또는 '시온이랑 함께'): 점심·저녁·밤·새벽 선톡이 메시지 대신 Status 대사로 옴(`status.talk` + 메인 대사, 알림 '(옆에서) …' 누르면 Status 열림). 아침·여행 선톡은 그대로 메시지
- 기억: 시온 AI가 보는 최근 대화에 메시지와 대화(옆에서)를 시간 순서로 섞어 봄. 메시지 답장도 같이 있는지 알고 답함
- 왼쪽 위: 시온 카오모지 + 생각 말풍선(하는 일 · 기분 뱃지), 누르면 시온 카드
- 왼쪽 아래: 민정 위치 알약 `집 · 공부` (하는 일이 없으면 위치만, 같이 있어도 `함께`는 안 보임). 누르면 '지금 어디?' 카드: 자동·집·외출·학교·일·산책 중 고르기 + `시온이랑 함께` 따로 켜고 끄기(집이면 보통 켜짐 = 시온도 집, 끄면 시온 외출 / 밖이면 켜면 같이 외출). '목록 고치기'로 위치 추가·이름 바꾸기·지우기 (집은 고정)
- 대사창: 캐릭터 발밑. 들어오자마자 시간대 대사(BANG → Status) → 최근 시온 대사 → 기본 대사
- 톡: 시온은 머리 위 말풍선만 바뀜(메인 대사창은 그대로, 길면 세 줄까지, 기분별 대사 중 랜덤, AI를 부르지 않음, 몸짓 없이 기분 눈 그대로), 민정은 점프 + 대사창(최근 대사 `lines`) → 그 대사창을 누르면 바로 고치기
- 방 뒷벽 액자 2개: 꾹 누르면 사진 넣기·바꾸기·기본으로 (`settings.status.frames.<방>[0|1]`, 사진은 `minjung/images/status/`)
- 꾸미기: 바꾼 건 '저장'을 눌러야 저장, 안 누르고 닫으면 원래대로. 놀이의 '랜덤'은 없앰
- 꾸미기 맨 위 '크기': 둘이 같이 커지고 작아짐, PC·모바일 따로 (`settings.status.size = { pc, mo }` %, 기본 PC 86 · 모바일 100). 카메라 거리로 조절
- PC에서 창(대화·상황·놀이·꾸미기)을 열면 바탕은 밝은 분홍, 미리보기 오른쪽 아래에 메뉴가 펼쳐져 있어서 바로 다른 창으로
- 거실: 큰 소파(담요 없음), 왼쪽 토끼집(크림 원목 + 분홍 지붕 + 동그란 문·창 + 하트 명패 + 분홍 발매트), 오른쪽 원목 책장(책·화분), 흰색 동그란 티테이블 + 다기 + 꽃병. 방마다 벽선반은 커튼이랑 안 겹치게
- 밤 거실(`room`): 거실이랑 똑같은 방에 늘 밤 색·불빛 (액자 사진도 거실 것 그대로)
- 부엌: 아글라오네마 없음
- 서재: 큰 책상(원목 상판 + 검정 다리, 위에 책 몇 권, 스탠드 없음) + 회색 메시 의자 뒷모습(흰 테두리) + 책장 3개(뒷벽 둘 + 오른쪽 옆). 캐비닛·데이베드 없음. 모니터 화면을 꾹 누르면 사진 넣기 (`settings.status.frames.study[2]`)
- 시간대(마이홈처럼 해 뜨는·지는 시각 기준, 앞뒤 40분): 새벽(창밖 분홍 + 낮은 해, 살짝 분홍빛) · 낮 · 저녁(창밖 보라·주황 노을, 불 켬) · 밤(별·달, 불 켬). 상황별 배경·대사는 새벽→낮, 저녁→저녁으로 묶음
- 빈 배경을 꾹: NOW 배경 고르기 (`settings.status.nowBg`, '자동'으로 돌릴 때까지 그 배경. 자동은 시간·장소·하는 일에 따라)
- 시온이 외출이면 왼쪽 위에 `시온 외출 중 · 돌아오기`
- 톡·꾹은 캐릭터 몸을 눌렀을 때만 (빈 곳 왼쪽·오른쪽은 반응 없음)
- 상황 창·꾸미기는 '저장'을 눌러야 저장, 안 누르고 닫으면 되돌림
- 꾹(0.5초): 그 캐릭터 카드 — 탭 '상태'(민정: 표정 + 하는 일 / 시온: 어디 + 지금 하는 일·대사·기분 + 지시사항)와 '리액션'
- 리액션: 기본·느끼함·단순활발·먹보·무뚝뚝·성숙함·아이돌·운동광·친절함·더 (`status.js`의 `REACT`, 캐릭터마다 표정이 조금 다름: 민정은 반감은 눈 대신 까만 콩, 깜짝은 시온만 입 ㅡ, 덜덜덜은 민정만). 둘 다 있으면 상대가 성격대로 받아침(`RESPOND`, 예: 왁! → 민정 깜짝 / 시온 응?). 고르면 그 캐릭터가 리액션 표정(눈·입·눈썹·볼) 3초 + 몸짓 + 몸통 바깥쪽(시온 왼쪽, 민정 오른쪽) 기호 칩
- 오랜만에 오면(마지막으로 연 지 18시간 넘게, `settings.status.seen`): 시온이 '보고 싶은데. 왜 이제 왔어요.' + 한숨 리액션, 새 AI 상태가 오기 전까지 삐짐. AI한테도 몇 시간 만인지 알려 줌
- 시온 한마디가 바뀌는 때: Status를 열었는데 마지막 상태가 1시간 넘었을 때, 열어 둔 동안 10분마다 확인해서 1시간 넘었을 때, 민정 카드에서 저장할 때, 시온 카드에서 다시 정하기
- 민정 표정: 자동이면 까만 콩 ↔ 웃는 눈이 4~11초마다 랜덤. 민정 카드(꾹)에서 까만 콩·웃는·졸린·ㅡ ㅡ·점을 고르면 1시간 유지(`settings.status.mjFace`·`mjFaceAt`). 입은 기본 웃음, ㅡ ㅡ·점 눈일 땐 ㅅ(ㅡㅅㅡ). 안광 없음
- 침실이거나 잠이면 둘 다 졸린 눈

### 시온 기분 (게임 상태이상처럼 미리 정해 둔 8가지)

AI는 기분 이름 하나만 고르고(토큰 절약), 눈·몸짓은 화면이 바로 정해요. 잠일 땐 항상 졸린 눈.

| 기분 | 이름 | 눈 | 처음 몸짓 | 혼자 하는 몸짓 (30~60초마다) |
| --- | --- | --- | --- | --- |
| `calm` | 평온 (기본) | 반쯤 감은 | 갸웃 | 갸웃 · 기지개 |
| `happy` | 아주 행복 (정말 드물게) | 웃는 | 콩콩 | 갸웃 · 박수 |
| `love` | 애정 | 반쯤 감은 | 꼭 안기 | 마주 인사 · 꼭 안기 |
| `surprised` | 놀람 | 점 | 갸웃 | 갸웃 |
| `sleepy` | 졸림 | 졸린 | 기지개 | 기지개 |
| `bored` | 지루함 | ㅡ ㅡ | 갸웃 | 갸웃 |
| `sulky` | 삐짐 | ㅡ ㅡ | 도리도리 | 도리도리 |
| `tired` | 피곤 | 반쯤 감은 | 기지개 | 기지개 |

시온은 차분한 성격이라 웃는 눈은 아주 행복할 때만. 꼭 안기·마주 인사는 둘 다 있을 때만 (아니면 갸웃). 새 상태가 3시간 넘게 없으면 평온. 시온 입 색은 눈 색(#405446).

### 설정 `settings.status`

```json
"status": {
  "look":  { "g": { "look": "ps1", "lines": "360", ... }, "c": [ { "species": "cat", ... }, { "species": "bunny", ... } ] },
  "me": "out", "meAt": "2026-12-01T13:02:00.000Z", "si": "out", "mode": "together", "byAct": false,
  "map":   { "home_day": "living", "out_night": "aurora" },
  "rules": { "move": ["이동"] },
  "names": { "si": "하시온", "mj": "김민정" }
}
```

| 필드 | 뜻 |
| --- | --- |
| `look` | 꾸미기 창에서 바꾼 모습. `c[0]` 시온(고양이), `c[1]` 민정(토끼), `g` 화면 효과. 배경(`bg`)·누가 보일지·잠깐 바뀐 눈은 저장 안 함 |
| `me` · `meAt` | 민정 위치: 없으면 자동(집), 있으면 직접 고른 위치 이름(집·외출·학교…)과 그 시각. 집이 아니면 외출로 봄. ATracker '이동'은 이동이 끝난 뒤에 들어와서 안 씀 |
| `places` | 위치 목록 (기본 집·외출·학교·일·산책). 집은 항상 있음 |
| `frames` | 방마다 액자 사진 `{ "living": ["minjung/images/status/….jpg", null] }` |
| `lookV` | 한 번만 하는 고침 표시 (6 = 화질 480p, 랜덤으로 바뀐 시온을 민트 고양이로 되돌림) |
| `si` | 시온: 없으면 집, `out` 외출 (출근 판단은 아직 없음) |
| `mode` | 지금: 없으면 집에서, `together` 같이 외출, `sleep` 잠. 민정이 숙면이면 저절로 잠 |
| `byAct` | `false`면 하는 일에 맞춰 방을 바꾸지 않음 (기본: 숙면 → 침실, 공부·작업·독서 → 서재, etc.에 요리·밥 → 부엌) |
| `map` | 상황별 배경. 키 `home_day`·`home_eve`·`home_night`·`sleep`·`out_day`·`out_eve`·`out_night` |
| `rules.move` | '이동'으로 볼 ATracker 활동 이름 (기본 `["이동"]`) |
| `names` | 이름표에 쓸 이름 |

민정이 하는 일: 꾹 눌러 고른 게 3시간 안이면 그것, 아니면 캘린더(`diary/calendar.json`)에서 지금 진행 중(끝난 지 10분 안)인 일정·ATracker 기록으로 자동 — 캘린더 이름이나 제목이 숙면·공부·독서·마음·운동·작업·취미면 그 일, ATracker Sleep(`AT-sleep` 캘린더 또는 제목 Sleep·수면)이면 숙면.

우리 집 방(AI 채팅에서 받은 색·가구, 시간대마다 창밖·불빛이 바뀜, 민무늬 벽, 뒷벽에 분홍 커튼 창문·액자·벽선반, 옆에 아글라오네마): `living` 거실 · `bedroom` 침실 · `kitchen` 부엌 · `study` 서재

다른 장소: `berry` 분홍 방(분홍 러그) · `cozy` 벽난로 거실 · `room` 밤 거실 · `grass` 숲 잔디밭 · `meadow` 초원 · `night` 밤 캠핑 · `snowday` 맑은 눈밭 · `snow` 눈 오는 숲 · `xmas` 크리스마스 마을 · `pond` 얼음 호수 · `cabin` 모닥불 오두막 (노을 들판·오로라 언덕은 뺌)
방: 부엌·침실은 러그 없음, 침실 침대 크게, 서재는 불 켜 둬서 늘 밝음 + 밝은 원목 책상 + 큰 민트 의자 (아글라오네마 없음)

기본 배경: 집은 거실(하는 일에 따라 침실·서재·부엌), 잠은 침실, 같이 외출은 겨울(12~2월) 맑은 눈밭 · 크리스마스 마을 · 오로라 언덕, 그 밖엔 숲 잔디밭 · 노을 들판 · 밤 캠핑.
시간대는 날씨 위치의 해 뜨고 지는 시간(해 지기 70분 전부터 저녁, 해 진 뒤 45분부터 밤)으로 정해요.

### BANG → Status 탭 (`minjung/sion.json`)

- `prompt.status` — Status 대사 예시 (시온이 Status에서 말할 때 말투 참고)
- `status.time` — 들어올 때 시간대 대사. 한 줄에 `08:00 대사`. 그 시각부터 50분 안에 들어오면 바로 나옴 (괄호 행동은 빼고 보여 줌)
- `status.touch.<기분>` — 만졌을 때 말풍선 대사 목록 (기분별, 랜덤). 비우면 기본 대사
- `ai.think_status` (기본 medium) · `ai.status_key` (기본 3 → 3·4·1·2번 키 순서)

Prompt 탭에는 `prompt.msgex` '시간대·상황별 대사 예시 (메시지·알림)'가 있어요. 비어 있으면 기본값(기상 08:00 · 식사 12:00 · 임무 복귀 18:00 · 취침 23:00 · 연락을 안 볼 때)을 써요.

### 시온 AI `minjung/letters.json` 의 `status`

```json
"status": {
  "me":   { "acts": ["공부", "etc."], "etc": "마감이라 예민함", "at": "...", "auto": false },
  "sion_note": "오늘은 같이 요리하자고 해 줘",
  "ctx":  { "mode": "home", "me": "home", "si": "home", "ph": "eve", "bg": "서재", "weather": "맑음 3°", "at": "..." },
  "sion": { "act": "소파에서 귤 까는 중", "line": "하나 먹어요.", "mood": "sulky", "at": "...", "model": "..." },
  "log":  [ { "act": "...", "line": "...", "mood": "...", "at": "...", "model": "..." } ]
}
```

- 사이트가 `me`(캘린더 자동이면 `auto: true`)·`sion_note`·`ctx`를 적고 `letter.yml`을 `status`로 실행 → `letter.py make_status`가 `act`·`line`·`mood`를 정해 `sion`에 넣고 `log`(최근 30개)에 쌓음
- 언제: 민정 카드에서 저장할 때, 시온 카드에서 물어보기·다시 정하기, Status를 열었는데 시온이 집이고 한 시간 넘게 새 상태가 없을 때
