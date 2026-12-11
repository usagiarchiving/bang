// 잠금 없이 열어 볼 때 쓰는 예시 데이터 (저장소 경로 → 내용). 화면에 필요한 파일이 "가짜 데이터 없음"에 뜨면 여기 추가
const T='2026-12-10T';
module.exports={
'minjung/letters.json':{chat:[
 {id:'c1',at:T+'01:00:00+09:00',from:'ai',text:'혼자 누워 있으니까 잠이 안 와요.'},
 {id:'c2',at:T+'01:00:10+09:00',from:'ai',text:'같은 집에 있는데도 왜 이렇게 보고 싶지. *이불을 끌어당기며* 여보… 하던 거 조금만 쉬고 나 좀 봐 줘요.'},
 {id:'c3',at:T+'01:02:00+09:00',from:'me',text:'아 진짜 너무 길게 쓰는 문장인데 이거 줄바꿈이 잘 되는지 확인하려고 쓰는 거야 https://example.com/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',re:'❤️'},
 {id:'c4',at:T+'01:03:00+09:00',kind:'call',call:'k1',text:'3:12'}],
 status:{talk:[{id:'t1',at:T+'09:00:00+09:00',from:'ai',text:'옆에서 하는 말 길게 길게 길게 써보는 문장 입니다아아아아아'},{id:'t2',at:T+'09:01:00+09:00',kind:'act',text:'*커피를 내려 주고 옆에 앉았다*'}]},
 calls:[{id:'k1',at:T+'01:03:00+09:00',dir:'in',lines:[{from:'ai',text:'여보세요'}]}],
 briefs:{'2026-12-10':{at:T+'08:00:00+09:00',sion:['오늘 비 온대요 우산 챙겨요'],weather:{desc:'이슬비',now:10,min:8,max:11,rain:94,place:'부산 초량제3동'},fortune:{rank:2,sign:'양자리',ko:['새로운 사랑이 싹틀 것 같아요','가까운 사람과 인연이 있을지도 몰라요','문고본']}}},
 letters:{'2026-12-10':{body:'편지 본문입니다.\n두 번째 줄 길게 길게 길게 길게 길게 길게 길게 길게 길게 길게 길게'}},
 days:{'2026-12-10':{text:'하루 결산 길게 길게 길게 길게 길게 길게 길게 길게 길게'}}},
'diary/receipt.json':{notes:{'2026-12-10':'우리 토끼가 남긴 토마토 라면은 내가 다 먹어줄 테니까 이리 와요.'}},
'minjung/insta.json':{accounts:{},posts:[{id:'p1',at:T+'03:00:00+09:00',by:'sion',text:'잠 안 오는 밤',img:'https://i.ibb.co/tTdNpX19/IMG-2904.jpg',comments:[{id:'m1',at:T+'03:05:00+09:00',by:'minjung',text:'자라'}]}]},
'minjung/archive/index.json':{months:[]},'minjung/sion.json':{}};
