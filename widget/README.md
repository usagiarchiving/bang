# 아이폰 위젯 (Scriptable)

할 일(다이어리 + 아이폰 캘린더 오늘 일정)과 퀘스트 해빗트래커(이번 주, 일~토) 위젯.
잠긴 파일을 받아 **폰 안에서만** 풀어요. 복구 키는 Scriptable 키체인에만 저장돼요.

## 설치
1. App Store에서 **Scriptable** 설치
2. 아이폰 Safari로 아래 주소를 열고 내용을 전부 복사
   `https://raw.githubusercontent.com/usagiarchiving/white/main/widget/white-widget.js`
3. Scriptable → 오른쪽 위 **+** → 붙여넣기 → 위쪽 제목을 `white 위젯` 같은 이름으로
4. ▶ 실행 → **사이트 잠금 복구 키** 붙여넣기 → 미리보기에서 `할 일 · 중간`을 한 번 골라 **캘린더 접근 허용**
5. 홈 화면 길게 누르기 → **+** → Scriptable → 중간 또는 큰 위젯 추가
6. 위젯 길게 누르기 → **위젯 편집**
   - Script: `white 위젯`
   - When Interacting: `Open URL` (누르면 사이트가 열려요)
   - Parameter: `할일` 또는 `퀘스트`

## 오늘의 알림 위젯 (큰)
`widget/white-today.js` 를 같은 방법으로 넣고 큰 위젯에 고르면 돼요. 말풍선 색은 맨 위 `BUBBLE` 한 줄에서 바꿔요.

## 해빗 위젯만 따로
`widget/white-habit.js` 를 같은 방법으로 넣으면 Parameter 없이 해빗트래커만 나와요.

## 알아 둘 것
- 새로고침은 아이폰이 정해요. 보통 15분~1시간.
- 위젯 안에서 체크는 못 해요. 누르면 사이트(다이어리 / 김민정)가 Safari로 열려요.
- 인터넷이 안 되면 마지막으로 받은 내용으로 보여 줘요.
- 코드를 고치면 2~3번을 다시 하면 돼요.
