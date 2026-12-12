"""하시온의 메시지 · 편지 · 답장 만들기 (GitHub Actions에서 실행)

  python letter.py letter  [--date YYYY-MM-DD] [--force] --out p.json   # 밤 편지 (하루 한 통)
  python letter.py message [--slot morning|lunch|evening]  --out p.json   # 아침·점심·저녁 메시지
  python letter.py chat                                     --out p.json   # 내가 보낸 메시지에 답장
  python letter.py reply   --date YYYY-MM-DD                --out p.json   # 편지에 쓴 내 답장에 답글
  python letter.py apply p.json      # 만든 결과를 최신 minjung/letters.json 에 덧붙임 (같은 건 두 번 안 붙음)
  python letter.py preview [--date]  # AI 없이 모은 하루 기록만 보기
  python letter.py receipt [--date] [--force] --out p.json   # 다이어리 영수증 밑 한 줄 코멘트 (밤 11시)

API 키: 환경변수 GEMINI_API_KEY (저장소 Settings → Secrets and variables → Actions)
캐릭터·모델: minjung/sion.json
"""
import argparse
import html
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import usage  # noqa: E402  AI 사용량 기록 (토끼굴 → AI → 사용량)
import vault  # noqa: E402  저장소 암호화 (VAULT_KEY)

KST = timezone(timedelta(hours=9))
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
STORE = 'minjung/letters.json'
CONFIG = 'minjung/sion.json'
SLOTS = {'morning': '아침', 'tripam': '아침', 'remind': '일정 전', 'aftercall': '통화 뒤', 'lunch': '점심', 'evening': '저녁', 'night': '밤', 'dawn': '새벽', 'miss': '보고 싶을 때', 'after': '일정 끝', 'midnight': '자정', 'nag': '안 받은 송금', 'rain': '비 소식', 'sleep': '자요?'}
# 먼저 보내는 메시지: 시간 창 안에서 하루 한 번, 시각은 랜덤 (30분마다 확인). 새벽은 가끔만
WINDOWS = {'lunch': (11.5, 14.0), 'evening': (17.0, 20.5), 'night': (21.0, 23.5), 'dawn': (1.0, 3.5)}
DAWN_CHANCE = 0.25
TRIP_WINDOW = ('tripam', (8.5, 11.0))     # 여행·캠핑 날엔 아침부터 선톡
MISS_QUIET = (3.0, 7.0)   # 보고 싶을 때 선톡: 이 시간(새벽 3~7시)만 빼고 언제든
WEEK = '월화수목금토일'
KEEP_CHAT_DAYS = 90


# ---------------------------------------------------------------- 파일
def path(p):
    return p if os.path.isabs(p) else os.path.join(ROOT, p)


def load(p, fallback):
    # 잠긴 파일은 VAULT_KEY로 풀어서 읽음 (키가 없거나 틀리면 여기서 멈춤 → 엉뚱하게 덮어쓰지 않음)
    try:
        return vault.read_json(path(p))
    except (FileNotFoundError, json.JSONDecodeError, UnicodeDecodeError) as e:
        print(f'[읽기 건너뜀] {p}: {e}', file=sys.stderr)
        return fallback


def write(p, data):
    # 저장소 안의 잠금 대상 파일이면 암호화해서 저장 (작업용 임시 파일은 그대로)
    vault.write_json(path(p), data)


OOC = []   # 민정 메시지 속 *OOC: 지시사항* — 남긴 뒤의 모든 답에 따름 (시스템 프롬프트 끝에 붙음). 메시지와 같이 90일 지나면 사라짐
OOC_RE = re.compile(r'\*\s*OOC\s*[:：]\s*([\s\S]*?)\s*\*', re.I)


def load_store():
    s = load(STORE, {}) or {}
    s.setdefault('letters', {})
    s.setdefault('chat', [])
    s.setdefault('memory', {'summary': '', 'upto': ''})
    OOC[:] = [m.strip() for r in s['chat'] if r.get('from') == 'me' for m in OOC_RE.findall(str(r.get('text') or '')) if m.strip()]
    s['chat_all'] = s['chat']
    view = []   # 생성할 땐 OOC 부분을 뺀 대화로 (지시사항만 있던 메시지는 없는 걸로)
    for r in s['chat']:
        t = re.sub(r'[ \t]{2,}', ' ', OOC_RE.sub(' ', str(r.get('text') or ''))).strip()
        if r.get('from') == 'me' and not t and not r.get('img') and not r.get('kind') and not r.get('del'):
            continue
        view.append(dict(r, text=t))
    s['chat'] = view
    SCAN[:] = [str(r.get('text') or '') for r in view[-60:] if r.get('text')]
    BIO[:] = [str((s.get('profile_msg') or {}).get('text') or '')]
    return s


def now():
    return datetime.now(KST)


def stamp(t=None):
    return (t or now()).isoformat(timespec='seconds')


def new_id(prefix):
    return prefix + format(int(time.time() * 1000), 'x') + os.urandom(2).hex()


def letter_day(t=None):
    """새벽 5시 전은 아직 '어제'의 밤"""
    return ((t or now()) - timedelta(hours=5)).strftime('%Y-%m-%d')


def strip_html(s):
    s = re.sub(r'<br\s*/?>|</div>|</p>', '\n', s or '', flags=re.I)
    s = re.sub(r'<[^>]+>', '', s)
    return re.sub(r'\n{3,}', '\n\n', html.unescape(s)).strip()


def clip(s, n):
    s = (s or '').strip()
    return s if len(s) <= n else s[:n] + '…'


def date_label(day):
    d = datetime.strptime(day, '%Y-%m-%d')
    return f'{d.year}년 {d.month}월 {d.day}일 {WEEK[d.weekday()]}요일'


# ---------------------------------------------------------------- 민정의 하루 기록 모으기
def gather(day, upto=None):
    """day 하루 동안 민정이 남긴 기록을 글로. upto(HH:MM)가 있으면 그 시각까지만"""
    out = []

    def ok_time(t):
        return not upto or not t or t <= upto

    def add(title, lines):
        lines = [l for l in lines if l]
        if lines:
            out.append(f'## {title}\n' + '\n'.join(lines))

    mj = load('minjung/minjung.json', {})
    on = lambda arr: sorted([x for x in (arr or []) if isinstance(x, dict) and x.get('date') == day and ok_time(x.get('time'))],
                            key=lambda x: x.get('time') or '')
    add('혼잣말', [f"- {x.get('time','')} {clip(x.get('text'), 300)}" for x in on(mj.get('lines'))])
    add('일기', [f"- {x.get('time','')} {('['+x['title']+'] ') if x.get('title') else ''}{clip(x.get('body'), 1500)}" for x in on(mj.get('diary'))])
    slot_ko = {'breakfast': '아침', 'lunch': '점심', 'dinner': '저녁', 'snack': '간식', 'night': '야식'}
    type_ko = {'meal': '식사', 'mood': '기분', 'symptom': '증상', 'medicine': '약'}

    def cond(x):
        t = x.get('type')
        head = slot_ko.get(x.get('slot'), '식사') if t == 'meal' else type_ko.get(t, t or '')
        extra = [x.get('mood'), ', '.join(x.get('tags') or []), x.get('name'), clip(x.get('memo'), 200)]
        return f"- {x.get('time','')} {head}: " + ' / '.join(e for e in extra if e)
    add('컨디션·식사', [cond(x) for x in on(mj.get('condition'))])
    add('기력(HP, 1~5)', [f"- {x.get('time','')} {x.get('v')}" for x in on(mj.get('hp'))])
    add('스킨케어', [f"- {x.get('time','')} {', '.join(x.get('steps') or [])}" for x in on(mj.get('beauty'))])
    add('옷', ['- 오늘의 옷 사진을 남김' for _ in on(mj.get('outfit'))][:1])
    qlog = (mj.get('quest_log') or {}).get(day) or {}
    qname = {q.get('id'): q.get('title') for q in mj.get('quests') or []}
    if isinstance(qlog, dict):
        add('오늘의 퀘스트', [f"- {qname.get(k, k)}: {'완료' if v else '미완'}" for k, v in qlog.items()])

    todos = load('data/todos.json', [])
    tl = []
    for t in todos if isinstance(todos, list) else []:
        if t.get('target_date') == day or t.get('completed_date') == day:
            subs = [s.get('content') for s in t.get('subtasks') or [] if s.get('is_completed')]
            tl.append(f"- [{'x' if t.get('is_completed') else ' '}] {t.get('content')}" + (f" (한 것: {', '.join(subs)})" if subs else ''))
    add('할 일', tl)

    cal = load('diary/calendar.json', {})
    ev = [e for e in cal.get('events') or [] if (e.get('date') or '') <= day <= (e.get('endDate') or e.get('date') or '') and ok_time(e.get('start'))]
    ev.sort(key=lambda e: e.get('start') or '')
    add('일정·활동(ATracker는 실제로 한 활동 기록)', [
        f"- {(e.get('start','')+'~'+e.get('end','')) if e.get('start') else '종일'} [{e.get('cal')}] {e.get('title')}{'' if str(e.get('cal', '')).startswith('AT') else wtag(e)}"
        + (f" ({clip(e['note'], 80)})" if e.get('note') and 'Hash ID' not in e['note'] else '') for e in ev])

    dy = load('diary/diary.json', {})
    d = (dy.get('days') or {}).get(day) or {}
    dl = []
    for k, v in d.items():
        if k in ('photo', 'thumb', 'sticker') or (isinstance(v, str) and v.startswith('diary/')):
            continue
        dl.append(f'- {k}: {clip(strip_html(v) if isinstance(v, str) else json.dumps(v, ensure_ascii=False), 800)}')
    if d.get('photo'):
        dl.append('- 사진 한 장을 붙였음')
    for dd in dy.get('ddays') or []:
        try:
            left = (datetime.strptime(dd['date'], '%Y-%m-%d').date() - datetime.strptime(day, '%Y-%m-%d').date()).days
        except (KeyError, ValueError):
            continue
        if 0 <= left <= 14:
            dl.append(f"- D-{left if left else 'DAY'}: {dd.get('title')} ({dd['date']})")
    add('다이어리', dl)

    memos = load('diary/memos.json', {})
    add('메모', [f"- {x.get('time','')} {('['+x['title']+'] ') if x.get('title') else ''}{clip(strip_html(x.get('html')), 600)}"
               for x in memos.get('items') or [] if x.get('date') == day and ok_time(x.get('time'))])

    mh = load('myhome/myhome.json', {})
    objs = mh.get('objects') or {}
    hl = []
    for oid, days in (mh.get('log') or {}).items():
        r = (days or {}).get(day)
        if r and r.get('count'):
            o = objs.get(oid) or {}
            hl.append(f"- {o.get('name', oid)} {o.get('act','')} {r['count']}번" + (f" — {r['memo']}" if r.get('memo') else ''))
    add('집안일', hl)

    # Status: 같이 한 일(■ 끝 줄의 시간) · 민정이 직접 남긴 하는 일 기록
    st = (load(STORE, {}) or {}).get('status') or {}
    kst = lambda t: (datetime.fromisoformat(str(t).replace('Z', '+00:00')).astimezone(timezone(timedelta(hours=9))) if t else None)
    sl, al = [], []
    for r in st.get('talk') or []:
        if not isinstance(r, dict) or r.get('kind') != 'act' or r.get('from') != 'me':
            continue
        try:
            t = kst(r.get('start') or r.get('at'))
        except ValueError:
            continue
        if not t or t.strftime('%Y-%m-%d') != day or not ok_time(t.strftime('%H:%M')):
            continue
        if r.get('mins') and r.get('act'):
            sl.append(f"- {t.strftime('%H:%M')}부터 {r.get('name') or r['act']} ({r['act']}) {r['mins']}분 — 시온이랑 같이")
        elif r.get('src') not in ('record', 'myhome'):
            al.append(f"- {t.strftime('%H:%M')} {clip(r.get('text'), 80)}")
    add('Status 같이 한 일', sl)
    add('Status 하는 일 기록', al)
    return '\n\n'.join(out)


# ---------------------------------------------------------------- Gemini
SAFETY = [{'category': c, 'threshold': 'BLOCK_ONLY_HIGH'} for c in (
    'HARM_CATEGORY_HARASSMENT', 'HARM_CATEGORY_HATE_SPEECH', 'HARM_CATEGORY_DANGEROUS_CONTENT', 'HARM_CATEGORY_SEXUALLY_EXPLICIT')]


# 무료 키로도 쓸 수 있는 모델 → 유료 키(크레딧) 안 씀: Flash · Flash Lite 전부 (이름에 'flash' 가 들어가면)
FREE_ONLY = ('flash',)
PAID_KEY = 'GEMINI_API_KEY_PAID'   # 유료(크레딧) 키: 있으면 언제나 맨 먼저 씀. 한도가 차거나 막히면 아래 기존 키로 넘어감
KEY_NAMES = ['GEMINI_API_KEY'] + [f'GEMINI_API_KEY_{i}' for i in range(2, 21)]   # 서브 키 2~20번 (넣은 것만 씀)
VERTEX_KEY = 'VERTEX_API_KEY'   # Vertex AI 키 (Google Cloud 무료 체험 크레딧으로 결제됨): 있으면 언제나 맨 먼저 씀. 막히면 아래 AI Studio 키들로 넘어감


def api_url(name, model):
    """Vertex 키면 Vertex AI 주소, 아니면 AI Studio(Gemini API) 주소"""
    if name == VERTEX_KEY:
        proj = os.environ.get('VERTEX_PROJECT', '').strip()
        loc = os.environ.get('VERTEX_LOCATION', '').strip() or 'global'
        host = 'aiplatform.googleapis.com' if loc == 'global' else f'{loc}-aiplatform.googleapis.com'
        if proj:
            return f'https://{host}/v1/projects/{proj}/locations/{loc}/publishers/google/models/{model}:generateContent'
        return f'https://{host}/v1/publishers/google/models/{model}:generateContent'
    return f'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent'
SPENT = set()   # 이번 실행에서 한도가 찬 (키, 모델) — 다음 호출 때 바로 건너뜀
NO_THINK = set()   # thinkingLevel 을 모르는 모델
SLEPT = []   # 이번 실행에서 한도 때문에 이미 기다렸음


def api_keys(first=None, paid_first=True):
    """넣은 키만 순서대로. first: 그 키부터 차례로 (예: 3번 → 3, 4, 1, 2)
    paid_first: 유료 키(GEMINI_API_KEY_PAID)를 맨 앞에 (False면 고른 키 바로 다음에)"""
    if first == 'FREE':   # 무료 키만: AI Studio 1~20번 (Vertex · 유료 키 빼고) · 모델마다 모든 키를 다 써 본 뒤 다음 모델로
        return [(n, os.environ[n].strip()) for n in KEY_NAMES if os.environ.get(n, '').strip()]
    out = []
    order = KEY_NAMES[KEY_NAMES.index(first):] + KEY_NAMES[:KEY_NAMES.index(first)] if first in KEY_NAMES else list(KEY_NAMES)
    names = [PAID_KEY] + order if paid_first or first == PAID_KEY else order[:1] + [PAID_KEY] + order[1:]
    names = [VERTEX_KEY] + names
    for n in names:
        k = os.environ.get(n, '').strip()
        if k and k not in [x for _, x in out]:
            out.append((n, k))
    return out


def gemini(models, system, prompt, max_tokens=4096, temperature=0.95, json_mode=False, think='high', key_first=None, fast=False, images=None, cat=None, cfg=None, videos=None):
    """좋은 모델부터, 키를 차례로 써 봄. 한도가 차면(429) 다음 키로, 그 모델을 모든 키가 못 쓰면 다음 모델로"""
    note_of = lambda m: ''
    if cat and cfg is not None:   # 카테고리별 키·모델·생각 단계·유저 노트 (BANG → AI)
        models = MODELS(cfg, cat, models)
        think = TH(cfg, cat)
        if cat not in ('etc', 'emo', 'tr'):
            note_of = lambda m: NOTE(cfg, m)
        key_first, paid_first = KEY_OF(cfg, cat, key_first)
        keys = api_keys(key_first, paid_first)
    else:
        keys = api_keys(key_first)
    gen = {}
    if cat and cat not in ('etc', 'emo', 'tr') and cfg is not None:   # BANG → AI → 생성 옵션 (비우면 기본값)
        t, tp, tk, mx = AI(cfg, 'gen_temp'), AI(cfg, 'gen_top_p'), AI(cfg, 'gen_top_k'), AI(cfg, 'gen_max')
        if t is not None and not json_mode:
            temperature = max(0.0, min(2.0, num(t, temperature)))
        if tp is not None:
            gen['topP'] = max(0.0, min(1.0, num(tp, 0.95)))
        if tk is not None and num(tk, 0) >= 1:
            gen['topK'] = int(num(tk, 40))
        if mx is not None and num(mx, 0) >= 256:
            max_tokens = int(num(mx, max_tokens))
    if not keys:
        sys.exit('GEMINI_API_KEY가 없어요. 저장소 Settings → Secrets and variables → Actions에 넣어 주세요.')
    body = {
        'systemInstruction': {'parts': [{'text': system}]},
        'contents': [{'role': 'user', 'parts': [{'text': prompt}] + [{'inlineData': {'mimeType': m, 'data': d}} for m, d in images or []]
                      + [{'fileData': {'fileUri': u, 'mimeType': 'video/*'}, 'videoMetadata': {'endOffset': f'{YT_MAX_SEC}s'}} for u in videos or []]}],   # 유튜브: 앞 10분만
        'generationConfig': dict({'temperature': temperature, 'maxOutputTokens': max_tokens}, **gen),
        'safetySettings': SAFETY,
    }
    if json_mode:
        body['generationConfig']['responseMimeType'] = 'application/json'
    if videos:
        body['generationConfig']['mediaResolution'] = 'MEDIA_RESOLUTION_LOW'   # 영상은 낮은 화질로 (토큰 절약)
    # 생각(thinking)은 높게. 모델이 thinkingLevel 을 모르면 빼고 다시
    errors = []
    ask = ask_of(prompt)
    for model in (models + models if fast else models):
        if fast and model == models[0] and errors:
            time.sleep(5)       # 통화: 한 바퀴 다 막히면 잠깐 쉬고 한 번 더
            print('[다시] 한 바퀴 더')
        skip_model = False
        body['generationConfig'].pop('thinkingConfig', None)
        body['generationConfig']['maxOutputTokens'] = max_tokens
        body['systemInstruction'] = {'parts': [{'text': system + note_of(model)}]}
        if think and model not in NO_THINK:
            if model.startswith('gemini-2'):   # 2.x 모델은 단계 대신 생각 토큰 수 (생각도 출력 한도에 들어가서 그만큼 늘려 줌)
                budget = THINK_BUDGET.get(think, THINK_BUDGET['high'])
                body['generationConfig']['thinkingConfig'] = {'thinkingBudget': budget}
                body['generationConfig']['maxOutputTokens'] = max_tokens + budget
            else:
                body['generationConfig']['thinkingConfig'] = {'thinkingLevel': think}
        free_only = any(m in model.lower() for m in FREE_ONLY)
        for name, key in keys:
            if free_only and name == PAID_KEY:
                continue
            if skip_model:
                break
            if (name, model) in SPENT:
                continue
            for attempt in range(3):
                req = urllib.request.Request(
                    api_url(name, model),
                    data=json.dumps(body).encode(), method='POST',
                    headers={'Content-Type': 'application/json', 'x-goog-api-key': key})
                t0 = time.time()
                try:
                    with urllib.request.urlopen(req, timeout=40 if fast else 180) as r:
                        data = json.load(r)
                    cand = (data.get('candidates') or [{}])[0]
                    text = ''.join(p.get('text', '') for p in (cand.get('content') or {}).get('parts') or [] if not p.get('thought')).strip()
                    if text:
                        print(f'[모델] {model} · {name}')
                        usage.log(model, name, cat, data, t0=t0, text=text)
                        return text, model
                    usage.log(model, name, cat, data, err=f'빈 응답 ({cand.get("finishReason") or "막힘"})', t0=t0, ask=ask, why=json.dumps(data.get('promptFeedback') or '', ensure_ascii=False)[:240] if data.get('promptFeedback') else '')
                    errors.append(f'{model} · {name}: 빈 응답 ({cand.get("finishReason") or data.get("promptFeedback")})')
                    skip_model = True       # 막힘·길이 초과는 키를 바꿔도 같음 → 다음 모델로
                    break
                except urllib.error.HTTPError as e:
                    msg = e.read().decode(errors='replace')[:300]
                    errors.append(f'{model} · {name}: HTTP {e.code} {msg}')
                    retry = e.code == 429 and name == VERTEX_KEY and attempt < (1 if fast else 2) and 'PerDay' not in msg and 'per day' not in msg.lower()
                    if not retry:   # 다시 해 볼 429 는 사용량에 실패로 안 남김 (돈도 안 나가고, 다시 해서 대개 됨)
                        usage.log(model, name, cat, err=f'HTTP {e.code} {usage_reason(e.code, msg)}', t0=t0, ask=ask, why=why_of(msg))
                    if e.code == 400 and 'thinkingConfig' in body['generationConfig'] and 'think' in msg.lower():
                        del body['generationConfig']['thinkingConfig']   # 이 모델은 thinkingLevel 을 모름
                        NO_THINK.add(model)
                        continue
                    if e.code == 400 and 'api key' in msg.lower():   # 키가 틀림 → 다음 키
                        SPENT.add((name, model))
                        break
                    if name == VERTEX_KEY and e.code in (400, 401, 403, 404):   # Vertex에 없는 모델·막힌 키 → AI Studio 키로 계속
                        SPENT.add((name, model))
                        print(f'[Vertex 못 씀] {model} · HTTP {e.code} → AI Studio 키로')
                        break
                    if e.code in (400, 404):    # 모델 이름이 틀렸거나 없음 → 키를 바꿔도 같음
                        skip_model = True
                        break
                    if retry:
                        # Vertex 429 = 대개 그 순간 구글 쪽 자리가 없음(공유 할당량) → 조금 기다렸다 다시 (바로 다른 키로 가면 거기선 이 모델을 못 써서 실패)
                        wait = 1.5 if fast else (4, 12)[attempt]   # 통화(fast): 한 번만 잠깐 → 안 되면 바로 다음 키 · 모델
                        print(f'[Vertex 붐빔] {model} → {wait}초 뒤 다시 ({msg[:160]!r})')
                        time.sleep(wait)
                        continue
                    if e.code == 429:
                        print(f'[한도 이유] {name} · {model}: {msg[:200]!r}')
                        # 분당 한도면 잠깐 기다렸다 한 번 더, 하루 한도면 바로 다음 키
                        if not fast and attempt == 0 and name != VERTEX_KEY and not SLEPT and 'PerDay' not in msg and 'per day' not in msg.lower():
                            SLEPT.append(1)   # 기다리는 건 한 실행에 한 번만 (여러 번 기다리면 답이 몇 분씩 밀려서 한꺼번에 옴)
                            time.sleep(20)
                            continue
                        SPENT.add((name, model))
                        print(f'[한도] {name} · {model} → 다음 키')
                        break
                    if e.code in (500, 503) and fast:   # 서버가 붐빔 → 이 모델은 키를 바꿔도 같음, 바로 다음 모델
                        skip_model = True
                        break
                    if e.code in (500, 503) and attempt == 0:
                        time.sleep(8)
                        continue
                    if e.code in (500, 503):    # 그래도 붐빔 → 이 모델은 키를 바꿔도 같음, 다음 모델로
                        skip_model = True
                        break
                    if e.code in (401, 403):        # 키가 틀렸거나 막힘 → 다음 키
                        SPENT.add((name, model))
                    break
                except Exception as e:
                    errors.append(f'{model} · {name}: {e}')
                    usage.log(model, name, cat, err=str(e)[:120], t0=t0, ask=ask)
                    break
    sys.exit('AI 호출 실패\n' + '\n'.join(errors))


def ask_of(prompt):
    """사용량 기록용: 부탁의 첫머리 (무엇을 하려던 호출인지) — '#' 제목줄 · 빈 줄은 건너뜀"""
    for l in str(prompt or '').splitlines():
        l = l.strip()
        if l and not l.startswith('#'):
            return re.sub(r'\s+', ' ', l)[:160]
    return ''


def why_of(msg):
    """구글 오류 JSON → message 만 (없으면 앞부분)"""
    try:
        j = json.loads(msg)
        e = j[0] if isinstance(j, list) else j
        return str(((e or {}).get('error') or {}).get('message') or msg)[:240]
    except Exception:
        m = re.search(r'"message"\s*:\s*"([^"]+)', msg or '')
        return (m.group(1) if m else (msg or ''))[:240]


def usage_reason(code, msg):
    """사용량 기록에 남길 실패 이유 (짧게)"""
    m = (msg or '').lower()
    if code == 429:
        return '한도 초과 (잠시 뒤 다시 · 할당량 확인)'
    if code == 404:
        return '이 키로는 없는 모델'
    if code in (401, 403):
        return '키가 막힘 · 권한 없음'
    if code == 402:
        return '결제 필요'
    if code in (500, 503):
        return '구글 서버가 붐빔'
    if code == 400:
        return '요청 오류' + (' (생각 단계)' if 'think' in m else ' (키)' if 'api key' in m else '')
    return ''


# BANG → AI 칸에서 고치는 설정 (minjung/sion.json 의 ai)
THINK_DEFAULT = {'chat': 'high', 'proactive': 'high', 'letter': 'high', 'reply': 'high', 'call': 'medium', 'status': 'medium', 'etc': 'medium', 'insta': 'medium', 'emo': 'low', 'tr': 'low', 'digest': 'medium'}
THINK_LEVELS = ('low', 'medium', 'high')
THINK_BUDGET = {'low': 1024, 'medium': 8192, 'high': 24576}   # gemini-2.x 용


def AI(cfg, k, d=None):
    v = (cfg.get('ai') or {}).get(k)
    return d if v in (None, '') else v


def TH(cfg, kind):
    d = TH(cfg, 'letter') if kind == 'reply' and AI(cfg, 'think_reply') is None else THINK_DEFAULT[kind]   # 편지 답글: 따로 안 정했으면 편지와 같게
    v = str(AI(cfg, 'think_' + kind, d)).lower()
    return v if v in THINK_LEVELS else d


def NOTE(cfg, model):
    """BANG → AI → 유저 노트: 공통 + 이 모델 전용 (모델마다 문체를 다듬는 지시사항). sion.json notes"""
    n = cfg.get('notes') or {}
    common, own = str(n.get('common') or '').strip(), str(n.get(model) or '').strip()
    out = ''
    if common:
        out += '\n\n# 유저 노트 (지시사항 · 꼭 따를 것)\n' + common
    if own:
        out += f'\n\n# 유저 노트 · {model} 전용 (지시사항 · 꼭 따를 것)\n' + own
    return out


def num(v, d):
    try:
        return float(v)
    except (TypeError, ValueError):
        return d


def slot_on(cfg, slot):
    return str(AI(cfg, 'slot_' + slot, 'on')) != 'off'


# 카테고리별 메인 키·모델 (BANG → AI → 카테고리별). 사이트 minjung.js 의 AI_CATS 와 같은 이름
#   chat 메시지 답장·전화 뒤 메시지 · proactive 선톡·아침 알림·일정 알림 · letter 편지 · reply 편지 답글
#   call 전화 · status Status(같이 있을 때 말 걸기 포함) · etc 기억 정리·운세 번역·영수증 · insta 인스타(insta.py)
AI_CATS = ['chat', 'proactive', 'letter', 'reply', 'call', 'status', 'etc', 'insta', 'emo', 'tr', 'digest']   # digest 하루 결산 (기본: 무료 키만)   # tr 인스타 번역 (기본: 무료 키만)
# emo 이모티콘 키워드 (기본: 무료 키만)
LEGACY_KEY = {'call': ('call_key', '4'), 'status': ('status_key', '3')}   # 예전 '몇 번 키부터' 설정


FREE_CATS = ('emo', 'tr', 'digest')   # 기본이 무료 키만인 기능


def KEY_OF(cfg, cat, fallback=None):
    """(먼저 쓸 키 이름, 유료 키를 맨 앞에 둘지). sion.json ai.key_<cat>: '' 자동(유료 → 1~4) · paid · 1~4"""
    v = str(AI(cfg, 'key_' + cat, 'free' if cat in FREE_CATS else '') or '').strip().lower()
    if v == 'free':   # 무료 키만 (Vertex · 유료 키 안 씀)
        return 'FREE', False
    if v == 'vertex':
        return VERTEX_KEY, True
    if v == 'paid':
        return PAID_KEY, True
    if v in ('1', '2', '3', '4'):
        return 'GEMINI_API_KEY' + ('' if v == '1' else '_' + v), False
    if cat in LEGACY_KEY:   # 자동: 유료 키 먼저, 그다음 예전처럼 그 번호부터
        k, d = LEGACY_KEY[cat]
        n = str(AI(cfg, k, d))
        return 'GEMINI_API_KEY' + ('' if n == '1' else '_' + n), True
    return fallback, True


def MODELS(cfg, cat, default):
    """고른 모델(models.by_<cat>) → 예비 모델(models.backup) → 예전에 쓰던 모델 순서로 (겹치면 한 번만)"""
    m = cfg.get('models') or {}
    as_list = lambda v: [x.strip() for x in v.splitlines() if x.strip()] if isinstance(v, str) else list(v or [])
    if cat in FREE_CATS:   # 무료 키 기능 (이모티콘 정리 · 번역): Vertex 전용 모델(gemini-4-*)·예비 모델은 빼고, 무료 키로 되는 가장 좋은 모델부터
        free = str(AI(cfg, 'key_' + cat, 'free') or 'free').strip().lower() == 'free'
        own = [x for x in as_list(m.get('by_' + cat)) if not (free and x.startswith('gemini-4-'))]
        return list(dict.fromkeys(own + [x for x in (default or []) if not (free and x.startswith('gemini-4-'))] + (EMO_MODELS if free else [])))   # 무료 키로 되는 모델로 채움
    return list(dict.fromkeys(as_list(m.get('by_' + cat)) + as_list(m.get('backup')) + list(default or [])))


PROMPT_TITLES = [('profile', ''), ('personality', '성격'), ('relationship', '관계'), ('speech', '말투'),
                 ('examples', '말투 예시'), ('msgex', '시간대·상황별 대사 예시 (메시지·알림)'), ('rules', '절대 규칙'), ('writing', '지금 하는 일 (메시지·편지 쓰는 규칙)')]
# BANG → Profile: 공통(profile) · 기념일(annivs 목록) · 가름선 아래 세계관별 칸 (기본 = w_* · 현대물 = au_*, 기본 생활만 예전 이름 life)
#   세계관: sion.json world = '' | 'au' (Profile 가름선 오른쪽 버튼 · Save 눌러야 바뀜)
WORLD_SECS = [('minjung', '김민정 (시온이 아는 민정)'), ('sion', '하시온'), ('ability', '능력'), ('couple', '둘'), ('place', '장소'),
              ('life', '생활 (하루 일과·요즘·버릇 — 시온도 자기 하루가 있는 사람. 대화거리로 자연스럽게 쓰되 매번 다 꺼내진 말 것)'), ('story', '서사')]


def world_key(k, au):
    return ('au_' + k) if au else ('life' if k == 'life' else 'w_' + k)


AU_RULE = ('세계관 규칙 (현대물 AU)\n'
           '- 다른 칸(성격·관계·말투·예시·로어북)에 센티넬·가이드·발광패드·능력 같은 원래 세계관 이야기가 나와도 이 세계에는 없어. 쓰지 말고 평범한 현대 대한민국의 현실로 자연스럽게 바꿔 생각해.\n'
           '- 둘은 장거리 부부라 지금 떨어져 있어. 다른 칸 예시에 같이 산다는 전제의 말(이리 와서 같이 자요 · 언제 들어와요 · 집에 가서 등)이 있어도 떨어져 있는 상태로 바꿔 말해. '
           '만나기로 한 날 · 신혼집에서 같이 있는 날만 예외.\n'
           '- 성격·말투·민정을 향한 마음은 같은 하시온 그대로. 다만 이 세계의 시온은 좀 더 의젓하고 책임감 있어.\n'
           '- 세계관이 바뀌었다는 걸 말로 꺼내지 마. 이전 대화도 같은 둘의 기억처럼 자연스럽게 이어가.')


def mj_profile():
    """김민정 프로필 (사이트 김민정 → Profile) — 시온이 아는 민정"""
    try:
        mj = load('minjung/minjung.json', {}) or {}
    except Exception:
        return ''
    rows = [f"- {x.get('label')}: {x.get('value')}" for x in mj.get('profile') or [] if isinstance(x, dict) and str(x.get('value') or '').strip() and x.get('label')]
    return '\n'.join(rows)


def world_text(cfg):
    """가름선 아래 칸들 (지금 세계관만) · 현대물 칸이 다 비어 있으면 예전 au_profile"""
    au = is_au(cfg)
    out = []
    for k, title in WORLD_SECS:
        v = P(cfg, world_key(k, au))
        if k == 'minjung':
            pf = mj_profile()
            v = '\n'.join(x for x in (pf and '[민정 프로필]\n' + pf, v) if x)
        if v:
            out.append(f'[{title}]\n{v}')
    if au and not any(P(cfg, world_key(k, True)) for k, _ in WORLD_SECS):
        out.insert(0, P(cfg, 'au_profile', PROMPT_DEFAULTS.get('au_profile', '')))
    head = '세계관: 현대물 AU (센티넬 없는 현대 대한민국)' if au else '세계관: 기본'
    return head + '\n\n' + '\n\n'.join(x for x in out if x) if out else ''


def anniv_text(cfg):
    """기념일 (BANG → Profile 카드 · sion.json annivs [{date, title, desc}]) · 비어 있으면 예전 글 칸"""
    rows = []
    for a in cfg.get('annivs') or []:
        if not isinstance(a, dict) or not (a.get('title') or a.get('date')):
            continue
        m = re.match(r'(\d{4})-(\d{2})-(\d{2})', str(a.get('date') or ''))
        d = f"{m.group(1)}.{int(m.group(2))}.{int(m.group(3))}" if m else str(a.get('date') or '')
        rows.append(f"- {d} {a.get('title') or ''}" + (f" — {a['desc']}" if str(a.get('desc') or '').strip() else ''))
    if not rows:
        v = P(cfg, 'au_anniv', PROMPT_DEFAULTS.get('au_anniv', '')) if is_au(cfg) else P(cfg, 'anniv')
        return v
    return '\n'.join(rows)


def is_au(cfg):
    return str(cfg.get('world') or '') == 'au'


# BANG 칸이 비어 있을 때 쓰는 기본값 (사이트 BANG 에도 같은 기본값이 보임)
PROMPT_DEFAULTS = {'au_profile': '[세계관]\n센티넬·가이드가 없는 세계. 발광패드도 없다. 그냥 평범한 리얼타임 현대 대한민국.\n\n'
                               '[하시온]\n- 고아 출신. 20살이 되자마자 입대.\n'
                               '- 직업: 대한민국 육군 특수전사령부 소속 대위 · 팀장 (코드네임: 뱅). 경기도 이천 근무.\n'
                               '- 원래 하시온과 같은 사람이지만, 이 세계의 시온은 좀 더 의젓하고 책임감 있다.\n\n'
                               '[김민정]\n- 2002년생. 서울에서 나고 자랐고 대학 때 부산으로 왔다. 졸업 후 지금은 취업 준비 중.\n\n'
                               '[둘]\n- 장거리 부부. 시온은 부대 숙소에서 지내고, 둘은 평일이나 주말에 가끔 만난다 (2주에 한 번일 때도 있다).\n'
                               '- 언제 만날지는 그때그때 민정 상황에 따라 민정이 정하거나, 시온이 자기 일정을 보고 정하기도 한다.\n\n'
                               '[주요 서사]\n- 시온은 민정을 만나 첫눈에 반해 맹목적으로 구애한 끝에 결혼했다.\n'
                               '- 민정은 시온의 위험한 직업을 알면서도 사랑하며 무사 귀환을 기다린다.\n'
                               '- 시온은 잔혹성 등 어두운 면을 숨기려 노력하지만, 민정은 이미 깊은 상처까지 알고 품어 준다. 냉혹한 시온이 감정을 드러내고 약해지는 유일한 대상은 민정뿐이고, 민정 또한 시온을 위해 모든 것을 감내한다.\n'
                               '- 시온은 민정의 존재만으로 구원받았다고 느끼지만, 잃을까 봐 끊임없이 확인하고 싶어 한다. 민정의 행복이 삶의 목표.\n'
                               '- 민정은 시온의 사랑을 의심하지 않지만, 낮은 자존감 때문에 그에게 걸맞은 사람이 되고 싶어 한다. 시온의 집착을 사랑의 증거로 여기며 깊이 기댄다.',
                   'au_anniv': '[첫 만남]\n비 오는 날, 시온이 민정에게 우산을 씌워 줬다.','msgex': '[기상 시간 / 08:00] 일어났어요, 여보? ……나는 더 잘 건데. 이리 와서 같이 자요.\n'
                            '[식사 시간 / 12:00] 배고프다……. 뭐 맛있는 거 없어요? 당신이 직접 먹여주는 걸로.\n'
                            '[임무 복귀 시간 / 18:00] 이제 왔네요. 늦었잖아. ……오늘 하루 종일, 당신 생각만 했는데.\n'
                            '[취침 시간 / 23:00] 졸리다. ……이리 와요.\n'
                            '[연락을 안 볼 때] 보고 싶은데. / 그만하고 나랑 놀아줘요.',
                   'status_bubble': '메신저처럼 말풍선을 나눠서 말해. 말풍선 하나에 한 문장씩 줄을 바꿔.\n'
                                    '한문장.\n한문장.\n'
                                    '한 말풍선에 두 문장을 넣어도 되지만 최대 두 문장까지:\n'
                                    '한문장. 한문장.\n'
                                    '말풍선은 1~3개.'}


def P(cfg, key, default=''):
    """minjung/sion.json 의 prompt 칸 (BANG에서 고침)"""
    return str((cfg.get('prompt') or {}).get(key) or default).strip()


LANG_RULE = ('언어 규칙\n- 모든 출력(메시지 · 대화 · 전화 · 편지 · 인스타 글 · 댓글 · 답글 · 디엠)은 한국어로 써. 캐릭터가 외국 이름 · 외국인 설정이어도, '
             '상대가 영어로 말을 걸어도 한국어로.\n- 영어는 이름 · 짧은 감탄 한두 단어 정도만 섞을 수 있고, 문장을 통째로 영어로 쓰지 마.')


def system_prompt(cfg):
    if cfg.get('persona') and not cfg.get('prompt'):   # 예전 형식
        persona = cfg['persona'] if isinstance(cfg['persona'], str) else '\n'.join(cfg['persona'])
        return persona
    parts = []
    au = is_au(cfg)
    for k, title in PROMPT_TITLES:
        v = P(cfg, k, PROMPT_DEFAULTS.get(k, ''))
        if v:
            parts.append((title + '\n' if title else '') + v)
        if k == 'profile':
            wt = world_text(cfg)
            if wt:
                parts.append(wt)
            if au:
                parts.append(AU_RULE)
        if k == 'relationship':
            an = anniv_text(cfg)
            if an:
                parts.append('기념일 · 추억 (그날이 오거나 얘기가 나오면 자연스럽게 떠올릴 것)\n' + an)
    lt = lore_text(cfg)
    if lt:
        parts.append('로어북 (지금 대화와 관련된 설정 · 필요할 때 자연스럽게 참고)\n' + lt)
    parts.append('일정 규칙\n' + SCHED_RULE)
    parts.append(LANG_RULE)
    if OOC:
        parts.append('민정의 지시 (OOC · 대화 밖에서 남긴 지시. 여기에 대답하거나 언급하지 말고, 모든 출력에 그대로 따를 것. 서로 겹치면 나중 것 우선)\n'
                     + '\n'.join(f'- {t}' for t in OOC))
    return '\n\n'.join(parts)


PHOTO = re.compile(r'\(\s*사진\s*[:：]\s*([^()]+?)\s*\)')
EMO = re.compile(r'\(\s*이모티콘\s*[:：]\s*([^()]+?)\s*\)')   # 시온 이모티콘 (BANG → Lore 아래 · sion.json emoticons)
BIO_RE = re.compile(r'\[\s*한줄\s*(?:소개)?\s*[:：]\s*([^\]\n]{1,60}?)\s*\]')   # 프사 한줄소개 바꾸기
BIO = ['']
CHAT_IMG_DIR = 'minjung/images/chat/'
# 시온도 카톡 + 기능처럼 카드를 보냄 (사이트 plus-sheet.js 가 같은 글자를 카드로 그림)
CARD_RULE = ('- 카톡 + 기능 (송금 · 선물 · 투표 · 노래 · 일정 등). 확률로 정하지 말고 대화 맥락을 보고, 실제 연인이 카톡에서 그 기능을 누를 만한 순간이면 말로만 하지 말고 진짜 보내. '
             '말풍선 하나를 통째로 / 로 시작하는 명령으로 써 (카톡 기능 버튼을 누르는 것과 같아):\n'
             '  /선물 보낼 것 · /송금 30,000원 · /노래 제목 - 가수 · /영화 제목 · /드라마 제목 · /책 제목 - 작가 · /위치 장소 이름 · /일정 언제 무엇\n'
             '  /투표 질문 — 1) 보기 / 2) 보기 / 3) 보기 · /링크 제목 주소 — 주소를 모르면 /링크 검색할 말 (검색 링크로 만들어 줌) · /글 나누고 싶은 글귀·시·문장 — 출처 — 한 줄로\n'
             '  이런 순간엔 보내: "사 줄게 · 맛있는 거 먹어 · 얼마 줄 건데?" → /송금 … 이나 /선물 그 음식 / 힘들어하거나 축하할 일 → /선물 … / '
             '뭐 먹을지 · 뭐 할지 고민 → /투표 … / 노래 · 영화 · 책 얘기 → 그 카드 / 약속 · 데이트 잡기 → /일정 … / 어디서 만날지 → /위치 ….\n'
             '  "사 줄게" 해 놓고 카드 없이 말만 하고 끝내지 마. 반대로 그런 순간이 아닌데 억지로 넣지는 마 (한 답장에 카드는 보통 하나). '
             '실제로 있는 노래 · 영화 · 책 · 주소만 (지어내지 마).')
# 시온이 쓴 '/송금 20000' · '/선물하기 케이크' → 저장은 예전 꼴 '(송금: 20,000원)' (사이트 · 지난 기록 그대로 읽힘)
SLASH_KIND = {'선물': '선물', '선물하기': '선물', '송금': '송금', '이체': '송금', '노래': '노래', '음악': '노래', '뮤직': '노래', '영화': '영화', '드라마': '드라마',
              '책': '책', '위치': '위치', '지도': '위치', '장소': '위치', '일정': '일정', '약속': '일정', '투표': '투표', '링크': '링크', '글': '글'}
SLASH_RE = re.compile(r'^\s*[/／]\s*(' + '|'.join(sorted(SLASH_KIND, key=len, reverse=True)) + r')\s*[:：]?\s+(.+?)\s*$')


# 시온의 / 명령 → 안에서 쓰는 예전 꼴 (사진 · 이모티콘 · 전화 · 끊기 · 답장 · 표 · 한줄 · 공감) — 예전 꼴로 써도 그대로 됨
SL_LINE = re.compile(r'^\s*[/／]\s*(사진|셀카|이모티콘|이모지콘|스티커|전화|통화|끊기|끊음|답장|표|한줄|한줄소개|공감|반응)\b\s*[:：]?\s*(.*?)\s*$')


def slash_tags(text):
    """AI 답 글자에서 / 명령 줄을 예전 꼴로 바꿈 (/송금 같은 카드도)"""
    out = []
    for l in str(text or '').split('\n'):
        m = SL_LINE.match(l)
        if m:
            k, v = m.group(1), m.group(2).strip()
            if k in ('사진', '셀카') and v:
                l = f'(사진: {v})'
            elif k in ('이모티콘', '이모지콘', '스티커') and v:
                l = f'(이모티콘: {v})'
            elif k in ('전화', '통화') and not v:
                l = '[전화]'
            elif k in ('끊기', '끊음'):
                l = '[끊기]'
            elif k == '답장' and v:
                q = re.split(r'\s*(?:→|->|=>|｜|\|)\s*', v, maxsplit=1)
                l = f'[답장: {q[0]}] {q[1]}' if len(q) == 2 else f'[답장: {v}]'
            elif k == '표' and re.fullmatch(r'\d+\s*번?', v):
                l = f'[투표: {re.sub(r"[^0-9]", "", v)}]'
            elif k in ('한줄', '한줄소개') and v:
                l = f'[한줄: {v}]'
            elif k in ('공감', '반응'):
                l = f'[반응: {v}]'
        else:
            mv = re.match(r'^\s*[/／]\s*투표\s*[:：]?\s*(\d+)\s*번?\s*$', l)   # /투표 2 (번호만) = 민정 투표에 표
            if mv:
                l = f'[투표: {mv.group(1)}]'
            else:
                l = slash_card(l) or l
        out.append(l)
    return '\n'.join(out)


def won_text(q):
    """'20000' · '3만' · '1만 5천원' · '30,000원' → '30,000원' (못 읽으면 그대로)"""
    r, n = str(q).replace(',', ''), 0
    def eat(m, mul):
        nonlocal n
        n += round(float(m.group(1)) * mul)
        return ' '
    r = re.sub(r'(\d+(?:\.\d+)?)\s*만', lambda m: eat(m, 10000), r, count=1)
    r = re.sub(r'(\d+(?:\.\d+)?)\s*천', lambda m: eat(m, 1000), r, count=1)
    d = re.search(r'\d+', r)
    if d:
        n += int(d.group(0))
    return f'{n:,}원' if n > 0 else str(q).strip()


def slash_card(line):
    """'/송금 20000' → '(송금: 20,000원)' · 아니면 None"""
    m = SLASH_RE.match(str(line or ''))
    if not m:
        return None
    k, v = SLASH_KIND[m.group(1)], m.group(2).strip()
    return f'({k}: {won_text(v) if k == "송금" else v})'


CARD_RE = re.compile(r'\(\s*(선물|송금|노래|영화|드라마|책|위치|일정|투표|링크|글)\s*[:：]\s*([\s\S]+?)\s*\)')
CARD_KIND = {'선물': 'gift', '송금': 'money', '노래': 'music', '영화': 'movie', '드라마': 'movie', '책': 'book', '위치': 'map', '일정': 'cal', '투표': 'vote', '링크': 'link', '글': 'text'}


def link_meta(u):
    """링크 미리보기: 페이지 제목 · 설명 · 그림 (og 태그)"""
    out = {}
    try:
        req = urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0 (compatible; link-preview)'})
        with urllib.request.urlopen(req, timeout=12) as r:
            h = r.read(300000).decode('utf-8', 'ignore')
        for key, name in (('ti', 'og:title'), ('de', 'og:description'), ('img', 'og:image')):
            m = re.search(r'<meta[^>]+(?:property|name)=["\']' + name + r'["\'][^>]*content=["\']([^"\']+)', h) or re.search(r'<meta[^>]+content=["\']([^"\']+)["\'][^>]*(?:property|name)=["\']' + name, h)
            if m:
                out[key] = html.unescape(m.group(1)).strip()[:200]
        if 'ti' not in out:
            m = re.search(r'<title[^>]*>([^<]+)', h)
            if m:
                out['ti'] = html.unescape(m.group(1)).strip()[:120]
    except Exception as e:
        print(f'[링크 미리보기] {e}')
    return out


CARD_SPLIT = re.compile(r'\(\s*(?:선물|송금|노래|영화|드라마|책|위치|일정|링크|글)\s*[:：]\s*[^()\n]+?\)')   # 말풍선 나눌 때 (투표는 안에 괄호가 있어서 빼고)


SONG_JUNK = re.compile(r'karaoke|노래방|originally performed|in the style of|instrumental|\bmr\b|반주|cover|커버|tribute|lullaby|오르골|music box|remix|sped up|slowed', re.I)


def song_pick(title, artist=''):
    """iTunes 에서 그 노래 원곡 고르기: 제목 · 가수(한글 ↔ 영어 별명도) 맞는 것 · 노래방 · 커버 뒤로"""
    nz = lambda x: re.sub(r"[\s\-_.·'’()\[\]]", '', str(x or '').lower())
    names = {nz(artist)} if artist else set()
    if artist:   # MusicBrainz 가수 별명 (방탄소년단 = BTS · 베스티 = BESTie)
        try:
            q = urllib.parse.quote(f'alias:"{artist}" OR artist:"{artist}"')
            req = urllib.request.Request(f'https://musicbrainz.org/ws/2/artist?fmt=json&limit=3&query={q}', headers={'User-Agent': 'white-site/1.0 (personal)', 'Accept': 'application/json'})
            with urllib.request.urlopen(req, timeout=10) as r:
                for a in json.loads(r.read().decode()).get('artists') or []:
                    ns = [a.get('name'), a.get('sort-name')] + [x.get('name') for x in a.get('aliases') or []]
                    if any(nz(n) == nz(artist) for n in ns if n):
                        names |= {nz(n) for n in ns if n}
        except Exception as e:
            print(f'[가수 별명 못 찾음] {e}')
    hits = []
    for term in dict.fromkeys([f'{title} {artist}'.strip(), title]):
        try:
            with urllib.request.urlopen(f'https://itunes.apple.com/search?term={urllib.parse.quote(term)}&media=music&entity=song&limit=15&country=KR', timeout=15) as r:
                hits += json.loads(r.read().decode('utf-8')).get('results') or []
        except Exception as e:
            print(f'[노래 찾기] {e}')
    def sc(h):
        t, a = nz(h.get('trackName')), nz(h.get('artistName'))
        v = (60 if t == nz(title) else 15 if nz(title) in t else 0)
        v += 80 if a and any(n and (n in a or a in n) for n in names) else 0
        v -= 120 if SONG_JUNK.search(' '.join(str(h.get(k) or '') for k in ('trackName', 'collectionName', 'artistName'))) else 0
        return v
    return max(hits, key=sc) if hits else None


def card_of(t):
    """시온 말풍선 '(노래: 제목 - 가수)' → 카드 (노래는 iTunes 에서 앨범 그림 · 미리듣기)"""
    m = CARD_RE.fullmatch((slash_card(t) or t).strip())
    if not m:
        return None
    k, v = CARD_KIND[m.group(1)], m.group(2).strip()
    c = {'k': k, 't': v[:80] if k not in ('text', 'link', 'vote') else v}
    if k == 'vote':   # 질문 — 1) 보기 / 2) 보기
        parts = re.split(r'\s*[—–-]{1,2}\s*(?=1\s*[).])', v, maxsplit=1)
        q, rest = (parts + [''])[:2]
        o = [re.sub(r'^\s*\d+\s*[).]\s*', '', x).strip() for x in re.split(r'\s*/\s*(?=\d+\s*[).])', rest or '') if x.strip()]
        if len(o) < 2:
            return None
        return {'k': 'vote', 't': q.strip()[:60], 'o': [x[:30] for x in o[:6]]}
    if k == 'text':   # 글귀 — 출처
        body, _, src = v.rpartition(' — ') if ' — ' in v else (v, '', '')
        c = {'k': 'text', 't': body.strip()[:3000]}
        if src.strip():
            c['src'] = src.strip()[:40]
        return c
    if k == 'link':   # 제목 주소 · 주소 없으면 검색 링크
        um = re.search(r'https?://\S+', v)
        if um:
            u = um.group(0).rstrip('.,)')
            c = {'k': 'link', 't': u}
            c.update(link_meta(u))
            ti = v.replace(um.group(0), '').strip()
            if ti and not c.get('ti'):
                c['ti'] = ti[:80]
        else:
            c = {'k': 'link', 't': 'https://search.naver.com/search.naver?query=' + urllib.parse.quote(v), 'ti': v[:80], 'de': '네이버 검색'}
        return c
    if k == 'movie' and m.group(1) == '드라마':
        c['tv'] = 1
    if k in ('music', 'book') and ' - ' in v:
        c['t'], c['a'] = [x.strip() for x in v.split(' - ', 1)]
    if k == 'music':
        try:
            hit = song_pick(c['t'], c.get('a', ''))
            if hit:
                c.update({'t': hit.get('trackName') or c['t'], 'a': hit.get('artistName') or c.get('a', ''),
                          'art': (hit.get('artworkUrl100') or '').replace('100x100', '300x300'), 'pv': hit.get('previewUrl') or ''})
        except Exception as e:
            print(f'[노래 찾기] {e}')
    return c


PHOTO_RULE = ('- 아주 가끔(대화 몇 번에 한 번 정도) 사진을 보낼 수 있어. 그때는 말풍선 하나를 통째로 /사진 무엇을 찍은 사진인지 짧은 설명 으로 써. '
              '행동 · 표정 묘사에는 괄호를 쓰지 마.')


# 시온이 카톡 그림 이모티콘 보내기: BANG → AI '이모티콘 보내기' % (답장마다 이번엔 보내도 되는 기회 · 0 = 안 보냄)
EMO_USE = ('- 이번 답장엔 카톡 그림 이모티콘을 하나 곁들여도 돼. 지금 말·기분·상황에 딱 어울릴 때만 (장난칠 때 · 달래 줄 때 · 애정 표현 · 인사 등). '
           '시온 성격대로 담백하게 — 한 번에 하나만, 말 대신 이모티콘만 보내거나 연달아 보내지 말고, 어울리는 게 없으면 안 보내도 돼.')


EMO_CTX = {'text': '', 'me': ''}   # 최근 대화 글 (이모티콘 고를 때 감정 검색용) — main 에서 채움
# 대화 속 신호 → 이모티콘 키워드에서 찾을 감정 말
EMO_FEEL = [
    (r'ㅋ|ㅎㅎ|웃기|웃겨|웃음|재밌|장난|놀리', ['웃음', '웃김', '장난', '신남', '깔깔', '놀림']),
    (r'ㅠ|ㅜ|슬프|슬퍼|속상|울었|울어|눈물|서운', ['슬픔', '울음', '위로', '토닥', '속상', '서운', '안쓰러움']),
    (r'사랑|좋아해|보고\s*싶|뽀뽀|안아|껴안|애기|여보|자기', ['사랑', '하트', '애정', '보고싶음', '뽀뽀', '포옹', '애교']),
    (r'잘\s*자|졸려|졸리|자요|잘게|잠|피곤|굿밤', ['잘자', '졸림', '잠', '피곤', '하품', '밤']),
    (r'배고|밥|먹었|먹어|맛있|간식|커피', ['배고픔', '밥', '먹기', '맛있음', '냠냠']),
    (r'화나|화났|짜증|미워|삐졌|삐짐|흥', ['화남', '삐짐', '짜증', '흥', '토라짐']),
    (r'고마|감사|최고|잘했|대단', ['고마움', '감사', '최고', '칭찬', '엄지', '좋아']),
    (r'안녕|굿모닝|일어났|잘\s*잤|좋은\s*아침|다녀|왔어', ['인사', '안녕', '아침', '반가움', '다녀와']),
    (r'헐|대박|진짜\?|놀라|깜짝', ['놀람', '헐', '충격', '깜짝']),
    (r'미안|죄송|잘못', ['미안', '사과', '시무룩']),
    (r'힘들|지쳐|아파|아프|우울', ['위로', '토닥', '힘내', '걱정', '안쓰러움']),
    (r'귀여|귀엽|깜찍', ['귀여움', '애교', '부끄']),
    (r'설레|부끄|두근', ['설렘', '부끄', '두근']),
    (r'심심|놀아|뭐\s*해', ['심심', '놀자', '기다림', '궁금']),
]
EMO_ASK = re.compile(r'(이모티콘|이모지|스티커|짤|이모콘|이티콘)')   # 민정이 보내 달라고 할 때


def emo_ctx(store):
    """최근 메시지 · 대화 10개 글 → 이모티콘 감정 검색용"""
    rows = list((store or {}).get('chat') or [])[-10:] + list(((store or {}).get('status') or {}).get('talk') or [])[-10:]
    rows = [r for r in rows if isinstance(r, dict) and r.get('text')]
    rows.sort(key=lambda r: str(r.get('at') or ''))
    rows = rows[-10:]
    EMO_CTX['text'] = ' '.join(str(r.get('text') or '') for r in rows)
    me = [r for r in rows if r.get('from') == 'me']
    EMO_CTX['me'] = ' '.join(str(r.get('text') or '') for r in me[-2:])


def emo_mode(cfg):
    return 'chance' if str(AI(cfg, 'emo_mode', 'want')) == 'chance' else 'want'   # want: 시온이 보내고 싶을 때 (기본) · chance: 답장마다 %


def emo_asked():
    return bool(EMO_ASK.search(EMO_CTX['me'] or ''))


def emo_go(cfg):
    """이번 답에 이모티콘 목록을 줄지: 보내고 싶을 때 모드면 늘 · % 모드면 주사위 (민정이 보내 달라고 했으면 늘)"""
    import random
    if emo_mode(cfg) == 'want' or emo_asked():
        return True
    return random.random() < num(AI(cfg, 'emo_chance'), 20) / 100


def emo_use(cfg):
    """모드에 맞는 이모티콘 지시"""
    ask = (' 민정이 방금 이모티콘을 보내 달라고 했어 — 시온 판단대로: 기꺼이 보내 주거나, "됐죠?" 하듯 장난스럽게 보내 주거나, 가끔은 튕겨도 돼.'
           if emo_asked() else '')
    if emo_mode(cfg) == 'chance' and not emo_asked():
        return ('- 이번 답장엔 카톡 그림 이모티콘을 하나 곁들여. 지금 말·기분에 어울리는 걸로, 한 번에 하나만.' + ask)
    return ('- 카톡 그림 이모티콘은 시온이 보내고 싶을 때 하나 곁들여도 돼 (장난칠 때 · 달래 줄 때 · 애정 표현 · 인사 등). '
            '매번은 말고 가끔, 마음이 동할 때. 한 번에 하나만.' + ask)


def emo_terms(e):
    return [str(x).strip() for x in (e.get('kw') or []) if str(x).strip()] + [w for w in re.split(r'[\s,·/]+', str(e.get('look') or '')) if len(w) > 1] + [str(e.get('grp') or '').strip(), e['name']]


def emo_pick(cfg, n=None):
    """지금 감정에 맞는 이모티콘 후보 n개 (전부 보내면 토큰이 많아서): 최근 대화 감정 → 키워드 검색 · 모자라면 아무거나 섞어서"""
    import random
    allE = emoticons(cfg)
    n = n or max(5, min(80, int(num(AI(cfg, 'emo_pick'), 20))))
    if len(allE) <= n:
        return allE
    text = EMO_CTX['text'] or ''
    feels = [w for pat, ws in EMO_FEEL if re.search(pat, text) for w in ws]
    def score(e):
        sc = 0
        for t in emo_terms(e):
            if not t or t == '-':
                continue
            if any(f in t or t in f for f in feels):
                sc += 3
            if len(t) > 1 and t in text:
                sc += 2
        return sc + random.random()
    ranked = sorted(allE, key=score, reverse=True)
    hit = [e for e in ranked if score(e) >= 1][: max(1, n * 2 // 3)]
    rest = [e for e in allE if e not in hit]
    random.shuffle(rest)
    return hit + rest[: n - len(hit)]


def emo_list(cfg):
    """프롬프트에 넣을 이모티콘 목록 + 목록 밖도 쓸 수 있다는 말"""
    pick = emo_pick(cfg)
    more = len(emoticons(cfg)) - len(pick)
    return ('\n'.join(emo_line(e) for e in pick)
            + (f'\n  (이 밖에도 {more}개 더 있어 — 딱 맞는 게 없으면 이름 대신 감정 · 상황 한 단어를 써도 그에 맞는 걸 찾아 보내 줌)' if more > 0 else ''))


def emo_find(cfg, q):
    """시온이 쓴 이모티콘 이름 → 실제 이모티콘 (이름이 조금 달라도 · 감정 단어여도 찾음). (이름, 그림) 또는 None"""
    allE = emoticons(cfg)
    q = str(q or '').strip().strip('"\'')
    if not allE or not q:
        return None
    nz = lambda x: re.sub(r'\s+', '', str(x)).lower()
    qn = nz(q)
    for test in (lambda e: e['name'].strip() == q, lambda e: nz(e['name']) == qn,
                 lambda e: qn and (qn in nz(e['name']) or nz(e['name']) in qn)):
        hit = [e for e in allE if test(e)]
        if hit:
            return hit[0]['name'], hit[0]['img']
    qf = [w for pat, ws in EMO_FEEL if re.search(pat, q) for w in ws]   # '슬퍼' → 슬픔 · 울음 …
    def sc(e):
        s = 0
        for t in emo_terms(e):
            tn = nz(t)
            if not tn or tn == '-':
                continue
            if tn == qn:
                s += 5
            elif tn in qn or qn in tn:
                s += 3
            elif any(f in tn or tn in f for f in qf):
                s += 2
        big = lambda x: {x[i:i + 2] for i in range(len(x) - 1)} or {x}
        a, b = big(qn), big(nz(e['name']) + nz(' '.join(e.get('kw') or [])))
        return s + 2 * len(a & b) / max(1, len(a))
    best = max(allE, key=sc)
    if sc(best) >= 0.5:
        return best['name'], best['img']
    top = emo_pick(cfg, 1)   # 그래도 없으면 지금 감정에 제일 맞는 것 (보냈는데 사라지지 않게)
    return (top[0]['name'], top[0]['img']) if top else None


def emoticons(cfg):
    return [e for e in (cfg.get('emoticons') or []) if isinstance(e, dict) and e.get('name') and e.get('img')]


def emo_line(e):
    """이모티콘 한 줄 (시온이 고를 때 · 민정이 보낸 것 알아볼 때): 이름: 키워드 / 모양"""
    kw = ', '.join(e.get('kw') or [])
    return f"  · {e['name']}" + (f": {kw}" if kw else '') + (f" / {e['look']}" if e.get('look') else '')


EMO_MODELS = ['gemini-3.6-flash', 'gemini-2.5-pro', 'gemini-3.5-flash', 'gemini-2.5-flash']   # 이모티콘 키워드: 무료 키로 되는 모델 (BANG → AI 에서 바꿀 수 있음)


def make_emotag(cfg, img=''):
    """이모티콘 키워드·모양 정하기 (사이트: 이모티콘 올릴 때 한 번 · 편집 → 다시 정하기). 무료 키 기본 (BANG → AI → 이모티콘)
    img 를 주면 그것만 다시, 아니면 아직 안 정한 것 전부 (한 번에 8개까지)"""
    import base64
    allE = emoticons(cfg)
    ea = cfg.get('emo_ai') if isinstance(cfg.get('emo_ai'), dict) else {}
    fixed = [clip(str(g).strip(), 16) for g in ea.get('groups') or [] if str(g).strip()]   # 편집 → AI 묶기 → 캐릭터 모음 (AI가 이 중에서 고름)
    free = ea.get('free', True) is not False or not fixed                                  # 모음에 없으면 새로 만들어도 되는지
    grouping = img in ('*grp', '*grpall')
    if img == '*grp':   # 편집 → AI 묶기: 아직 묶음 없는 것 (내가 직접 옮긴 건 그대로)
        todo = [e for e in allE if not e.get('grp') and not e.get('grp_me') and not e.get('grp_x')][:30]
    elif img == '*grpall':   # 전부 다시: 모음에 없는 묶음부터 (내가 옮긴 건 그대로)
        todo = [e for e in allE if not e.get('grp_me')]
        todo = sorted(todo, key=lambda e: (bool(fixed) and str(e.get('grp') or '') in fixed, bool(e.get('grp'))))[:30]
    else:   # 올릴 때 · 자동 다시: 키워드 없거나 아직 묶음 없는 것 (내가 옮긴 것 · AI가 기타로 둔 건 빼고)
        todo = [e for e in allE if (e['img'] == img if img else (not e.get('kw') or not e.get('look') or (not e.get('grp') and not e.get('grp_me') and not e.get('grp_x'))))][:30]
    groups = list(dict.fromkeys(fixed + [str(e.get('grp')).strip() for e in allE if str(e.get('grp') or '').strip()] if free else fixed))
    # 참고: 이미 정한 이모티콘 (내가 옮기거나 고친 것 먼저) — 같은 캐릭터는 같은 묶음 · 같은 호칭으로
    def mime_of(p):
        return {'png': 'image/png', 'webp': 'image/webp', 'gif': 'image/gif'}.get(p.lower().rsplit('.', 1)[-1], 'image/jpeg')
    todo_imgs = {e['img'] for e in todo}
    done = [x for x in allE if x['img'] not in todo_imgs and str(x.get('grp') or '').strip() and x.get('look')]
    done.sort(key=lambda x: (not x.get('grp_me'), bool(x.get('auto'))))   # 내가 묶은 것 · 내가 이름 붙인 것 먼저
    by_g = {}
    for x in done:
        by_g.setdefault(str(x['grp']).strip(), []).append(x)
    ref_txt, ref_img = [], []
    for g, xs in list(by_g.items())[:12]:
        mine = any(x.get('grp_me') for x in xs)
        ref_txt.append(f"  · 묶음 '{g}'{' (민정이 정함)' if mine else ''}: " + ' / '.join(f"{x['name']}={x['look']}" for x in xs[:3]))
        if len(ref_img) < 8:
            try:
                ref_img.append((g, (mime_of(xs[0]['img']), base64.b64encode(vault.read_bytes(path(xs[0]['img']))).decode())))
            except Exception:
                pass
    ref_rule = ''
    if ref_txt:
        ref_rule = ('\n# 이미 정한 이모티콘 (참고 · 민정이 고친 걸 가장 믿을 것)\n' + '\n'.join(ref_txt) + '\n'
                    + (f"첫 번째 그림이 지금 정할 이모티콘이고, 그 뒤 그림은 참고용 대표 그림이야: " + ', '.join(f"{i + 2}번째={g}" for i, (g, _) in enumerate(ref_img)) + '.\n' if ref_img else '')
                    + '- 참고 그림과 같은 캐릭터면 grp 는 그 묶음 이름을 그대로 쓰고, look 에서도 그 캐릭터를 참고와 똑같은 호칭으로 불러 (새 별명·다른 동물 이름 만들지 말 것. 예: 참고에서 치이카와면 "흰 햄스터"라고 하지 말고 "치이카와").\n')
    out = []
    for e in todo:
        try:
            data = vault.read_bytes(path(e['img']))
        except OSError as er:
            print(f'[그림 못 읽음] {e["img"]}: {er}')
            continue
        ext = e['img'].lower().rsplit('.', 1)[-1]
        mime = {'png': 'image/png', 'webp': 'image/webp', 'gif': 'image/gif'}.get(ext, 'image/jpeg')
        auto = bool(e.get('auto'))   # 이름 안 적고 올림 → 이름도 AI가
        grp_rule = ('- grp: 그림 속 캐릭터가 나오는 작품·시리즈 이름 하나 (같은 작품의 다른 캐릭터도 한 묶음. 예: 치이카와 · 하치와레 · 우사기 → 치이카와). '
                    'JSON 키 이름은 grp. 모르는 캐릭터면 생김새로 짧게 (예: 흰 토끼). '
                    + ((f"이미 있는 묶음: {', '.join(groups[:40])} — 같은 작품이면 이 이름을 그대로 써.\n" if groups else '\n') if free else
                       f"반드시 이 중 하나만: {', '.join(fixed)} — 어디에도 안 맞으면 \"기타\".\n"))
        prompt = (("이 그림은 카톡 이모티콘이야. 채팅에서 언제 보내면 어울리는지 정해.\n"
                   '- name: 이모티콘 이름. 한국어 2~6자, 보내는 뜻이 바로 보이게 (예: 신나, 고마워, 잘자, 삐짐)\n') if auto else
                  f"이 그림은 카톡 이모티콘이야 (이름: {e['name']}). 채팅에서 언제 보내면 어울리는지 정해.\n") + (
                  '- kw: 어울리는 감정·상황 키워드 3~6개. 한국어 한두 단어씩 (예: 신남, 고마워, 졸림, 잘자, 삐짐, 응원)\n'
                  '- look: 그림 모양을 아주 짧게, 15자 안팎 (예: 하트 안은 흰 토끼)\n'
                  + grp_rule + ref_rule
                  + ('JSON {"name": "...", "kw": [...], "look": "...", "grp": "..."} 만 출력.' if auto else 'JSON {"kw": [...], "look": "...", "grp": "..."} 만 출력.'))
        text, model, v = '', '', {}
        for tr in range(3):   # 안 되면 잠깐 쉬고 다시 (될 때까지 · 3번)
            try:
                text, model = gemini(EMO_MODELS, '너는 카톡 이모티콘을 보고 쓰임새를 짧게 정리하는 도우미야.', prompt, max_tokens=512, temperature=0.3,
                                     json_mode=True, images=[(mime, base64.b64encode(data).decode())] + [im for _, im in ref_img], cat='emo', cfg=cfg)
                v = parse_json(text, dict) or {}
            except Exception as er:
                text, v = str(er), {}
            if v.get('kw') and v.get('look') and (v.get('grp') or not grouping):
                break
            time.sleep(4 * (tr + 1))
        kw = [clip(str(k).strip(), 12) for k in (v.get('kw') or []) if str(k).strip()][:6]
        if e.get('kw') and (grouping or not img):   # 묶기만: 키워드 · 모양은 그대로
            kw, v['look'] = e['kw'], e.get('look') or v.get('look')
        if not kw:
            print(f'[키워드 못 정함] {e["name"]}: {text[:200]}')
            continue
        out.append({'img': e['img'], 'kw': kw, 'look': clip(str(v.get('look') or '').strip(), 30)})
        g = clip(str(v.get('grp') or '').strip(), 16)
        if not free and g not in fixed:   # 모음 밖 → 기타 (묶음 없음)
            g = '-'
        if g and not e.get('grp_me'):
            out[-1]['grp'] = g
            if g not in groups:
                groups.append(g)
        if auto and str(v.get('name') or '').strip():
            out[-1]['name'] = clip(str(v['name']).strip(), 10)
        print(f"[이모티콘] {e['name']}: {', '.join(kw)} / {out[-1]['look']} ({model})")
    return {'emo_tag': out} if out else None


def apply_emotag(patch):
    """이모티콘 키워드·모양 → minjung/sion.json emoticons (잠금 그대로)"""
    tags = {t['img']: t for t in patch.get('emo_tag') or [] if t.get('img')}
    if not tags:
        return
    cfg = load(CONFIG, None)
    if not cfg:
        sys.exit(f'{CONFIG}을 읽지 못했어요.')
    for e in cfg.get('emoticons') or []:
        t = isinstance(e, dict) and tags.get(e.get('img'))
        if t:
            if t.get('name') and e.get('auto'):   # 이름 안 적고 올린 것 → AI 이름 (겹치면 숫자)
                taken = {x.get('name') for x in cfg['emoticons'] if isinstance(x, dict) and x is not e}
                n, k = t['name'], 2
                while n in taken:
                    n, k = f"{t['name']}{k}", k + 1
                e['name'] = n
                e.pop('auto', None)
            e['kw'] = t['kw']
            if t.get('look'):
                e['look'] = t['look']
            if t.get('grp') and not e.get('grp_me'):   # 캐릭터별 묶음 (내가 옮긴 건 안 건드림 · '-' = 기타)
                if t['grp'] == '-':
                    e.pop('grp', None)
                    e['grp_x'] = 1   # AI가 봤는데 모음에 없음 → '묶음 없는 것' 다시 돌릴 때 건너뜀
                else:
                    e['grp'] = t['grp']
                    e.pop('grp_x', None)
    write(CONFIG, cfg)


def photo_rule(cfg, proactive=False):
    """사진 규칙 + (가끔) 이번엔 사진 꼭 · 이모티콘 목록 · (가끔) 한줄소개 바꿀 기회"""
    import random
    out = P(cfg, 'photo', PHOTO_RULE)
    if proactive and random.random() < num(AI(cfg, 'msg_photo_chance'), 15) / 100:
        out += '\n- 이번 메시지에는 지금 시온이 있는 곳 · 보고 있는 것 · 셀카 같은 사진 한 장을 꼭 같이 보내 (말풍선 하나를 통째로 /사진 무엇을 찍은 사진인지)'
    out += '\n' + CARD_RULE
    out += '\n- 카톡 기능은 전부 / 명령으로 (/사진 · /이모티콘 · /선물 · /송금 · /한줄 …). 다른 규칙에 예전 괄호 · [ ] 꼴이 적혀 있어도 / 명령으로 써. 행동 · 표정 묘사에는 괄호 금지'
    em = emoticons(cfg)
    if em and emo_go(cfg):
        out += ('\n' + emo_use(cfg) + ' 보낼 때는 말풍선 하나를 통째로 /이모티콘 이름 으로 써. 지금 어울릴 만한 것 (이름: 키워드 / 모양):\n'
                + emo_list(cfg))
    if random.random() < num(AI(cfg, 'bio_chance'), 8) / 100:
        out += (f"\n- 카톡 프사 밑 한줄소개를 바꾸고 싶으면 (지금: {BIO[0] or '없음'}) 맨 끝 줄에 /한줄 새 한줄소개 라고 써. "
                '지금 기분 · 민정 생각 · 요즘 일이 담긴 짧은 말. 바꾸고 싶을 때만, 평소엔 쓰지 마.')
    return out


# 공감(반응) 이모티콘: 카톡처럼 말풍선에 하나 — 사이트(메시지 · Status 대화)와 같은 목록
# 민정 반응 = fav(❤️) 또는 rm · 시온 반응 = rs (시온이 가끔 민정 말에 닮)
REACTS = ['❤️', '👍', '😆', '😮', '😢', '🥺']
REACT_RULE = ('- 민정의 방금 말이 정말 마음에 닿을 때만, 아주 가끔(답장 네다섯 번에 한 번 이하) 카톡 공감처럼 그 말풍선에 이모티콘 하나를 달 수 있어. '
              '고를 수 있는 것: ' + ' '.join(REACTS) + ' (❤️ 사랑스러움·고마움 · 👍 잘했어·좋아 · 😆 웃김 · 😮 놀람 · 😢 슬픔·안쓰러움 · 🥺 귀여움·애틋함). '
              '안 달아도 돼. 달아도 답장은 평소처럼 해.')
REACT_WORDS = {'♥': '❤️', '♡': '❤️', '❤': '❤️', '하트': '❤️', '좋아요': '👍', '웃': '😆', '놀람': '😮', '슬픔': '😢', '애틋': '🥺'}


REACT_CHANCE = 0.2   # 공감은 코드로도 가끔만: 이번 답에 달 수 있는 확률
REACT_GAP = 8        # 최근 민정 말 8개 안에 시온 공감이 있으면 이번엔 못 닮


def react_ok(rows):
    """이번 답에 공감을 달아도 되는지 (AI한테 고를 기회를 주는지): 최근에 단 적 없고, 5번에 1번 꼴"""
    import random
    mine = [r for r in rows if r.get('from') == 'me'][-REACT_GAP:]
    if any(r.get('rs') for r in mine):
        return False
    return random.random() < REACT_CHANCE


def react_rule(cfg):
    return P(cfg, 'react', REACT_RULE)


def react_of(v):
    """AI가 고른 반응 → 목록에 있는 이모티콘 하나 (없거나 '없음'이면 '')"""
    t = str(v or '').strip()
    if not t:
        return ''
    bare = t.replace('\ufe0f', '')
    for e in REACTS:
        if e.replace('\ufe0f', '') in bare:
            return e
    return next((e for w, e in REACT_WORDS.items() if w in t), '')


def react_note(r):
    """대화 기록 뒤에 붙는 반응 (AI가 보는 글)"""
    me = r.get('rm') or ('❤️' if r.get('fav') else '')
    out = []
    if me:
        out.append(f'민정이 {me} 공감')
    if r.get('rs'):
        out.append(f"시온이 {r['rs']} 공감")
    return f" [{' · '.join(out)}]" if out else ''


_RX = None


def regex_rules():
    """BANG → Regex: AI 답 찾아 바꾸기 (sion.json regex = [{name, find, replace, flags, on}]) · 한 번만 읽어 둠"""
    global _RX
    if _RX is None:
        _RX = []
        for r in (load(CONFIG, {}) or {}).get('regex') or []:
            if not isinstance(r, dict) or r.get('on') is False or not r.get('find'):
                continue
            fl = str(r.get('flags') or '')
            try:
                _RX.append((re.compile(str(r['find']), (re.I if 'i' in fl else 0) | (re.M if 'm' in fl else 0) | (re.S if 's' in fl else 0)), str(r.get('replace') or '')))
            except re.error as e:
                print(f"[정규식 건너뜀] {r.get('name') or r['find']}: {e}")
    return _RX


def regex_apply(text):
    """바꿀 말: $1 · $& (찾은 것 전체) · $$ ($) · \\n (줄바꿈) — 사이트 시험 칸(자바스크립트)과 같게"""
    for rx, rep in regex_rules():
        def one(m, rep=rep):
            def g(t):
                x = t.group(0)
                if x == '$&':
                    return m.group(0)
                if x == '$$':
                    return '$'
                if x == '\\n':
                    return '\n'
                n = int(x[1:])
                return (m.group(n) or '') if n <= (m.re.groups or 0) else x
            return re.sub(r'\$\$|\$&|\$\d{1,2}|\\n', g, rep)
        text = rx.sub(one, text)
    return text


SCAN = []   # 로어북이 키워드를 찾아볼 최근 대화 (load_store 가 채움)
def lore_see(texts):
    """메시지 밖 대화(통화 · 대화 · 편지 답장)도 로어북 키워드 찾기에 넣음 — 가장 최근 것으로 뒤에 붙임"""
    SCAN.extend(str(x) for x in texts if x)




def lore_text(cfg):
    """BANG → Lore: 최근 대화에 키워드가 나오면 그 설정만 넣음 (sion.json lore = [{name, keys, keys2, text, always, order, on}])
    keys 중 하나 + (keys2 가 있으면 그중 하나도) · always 는 늘 · order 작은 것부터 · 전체 lore_budget 글자까지"""
    rows = [r for r in cfg.get('lore') or [] if isinstance(r, dict) and r.get('on') is not False and str(r.get('text') or '').strip()]
    if not rows:
        return ''
    depth = max(1, int(num(AI(cfg, 'lore_depth'), 10)))
    hay = '\n'.join(SCAN[-depth:]).lower()
    def hit(ks):
        for k in re.split(r'[,\n]', str(ks or '')):
            k = k.strip()
            if not k:
                continue
            if len(k) > 2 and k.startswith('/') and k.endswith('/'):
                try:
                    if re.search(k[1:-1], hay, re.I):
                        return True
                except re.error:
                    pass
            elif k.lower() in hay:
                return True
        return False
    on = [r for r in rows if r.get('always') or (hit(r.get('keys')) and (not str(r.get('keys2') or '').strip() or hit(r.get('keys2'))))]
    on.sort(key=lambda r: num(r.get('order'), 100))
    out, left = [], int(num(AI(cfg, 'lore_budget'), 4000))
    for r in on:
        t = (f"[{r['name']}]\n" if r.get('name') else '') + str(r['text']).strip()
        if len(t) > left:
            continue
        out.append(t)
        left -= len(t)
    if out:
        print('[로어북] ' + ', '.join(str(r.get('name') or '?') for r in on[:len(out)]))
    return '\n\n'.join(out)


def clean(text):
    """행동 묘사(*…*, 사진이 아닌 괄호 줄)를 지우고 말만 남김 · 끝에 BANG → Regex 찾아 바꾸기"""
    text = re.sub(r'\*[^*\n]+\*', '', text)
    lines = []
    for l in text.split('\n'):
        sc = slash_card(l)   # /송금 20000 → (송금: 20,000원)
        if sc:
            l = sc
        t = l.strip()
        if re.fullmatch(r'\([^()]*\)', t) and not PHOTO.fullmatch(t) and not EMO.fullmatch(t) and not CARD_RE.fullmatch(t):   # 카톡 + 기능 (선물 · 송금 …) 은 남김
            continue
        lines.append(l)
    return regex_apply('\n'.join(lines)).strip()


def bubbles(text, limit=4):
    """메시지 답을 말풍선 여러 개로 (줄바꿈 기준, 사진은 따로 한 칸)"""
    text = PHOTO.sub(lambda m: f'\n(사진: {m.group(1).strip()})\n', clean(text))
    text = EMO.sub(lambda m: f'\n(이모티콘: {m.group(1).strip()})\n', text)
    text = CARD_SPLIT.sub(lambda m: f'\n{m.group(0).strip()}\n', text)   # 말 + (선물: …) 한 줄에 → 카드는 따로 한 칸
    text = BIO_RE.sub(lambda m: f'\n[한줄: {m.group(1).strip()}]\n', text)
    parts = [p.strip().strip('"“”').strip() for p in re.split(r'\n+', text) if p.strip().strip('"“”').strip()]
    bio = [p for p in parts if BIO_RE.fullmatch(p)][:1]   # 한줄소개 바꾸기는 말풍선 개수와 상관없이 (finish_chat 이 빼 감)
    return (enforce_bubbles([p for p in parts if not BIO_RE.fullmatch(p)], limit) or [text.strip() or '…']) + bio


SENT_END = re.compile(r'(?<=[.!?…~])\s+(?=\S)')


def status_bubbles(text, limit=4):
    """Status 대사: 시온이 줄 바꾼 대로 말풍선. 한 줄에 세 문장 이상이면 두 문장씩 끊음"""
    out = []
    for l in re.split(r'\n+', text or ''):
        sents = [x.strip() for x in SENT_END.split(l.strip().strip('"“”').strip()) if x.strip()]
        out += [' '.join(sents[i:i + 2]) for i in range(0, len(sents), 2)]
    return [b for b in out if b and b != '…'][:limit]


def bubble_max(rule, default=3):
    """말풍선 나누기 규칙 글에서 최대 개수 읽기: '말풍선은 1~2개' · '최대 2개' · '말풍선 2개까지' → 2. 못 찾으면 default"""
    rule = rule or ''
    rule = re.sub(r'한두\s*(?=개)', '1~2', rule)   # 한글 숫자도: 한두 개 · 두 개 · 세 개
    for k, v in (('한', '1'), ('두', '2'), ('세', '3'), ('네', '4'), ('다섯', '5')):
        rule = re.sub(k + r'\s*(?=개)', v, rule)
    for pat in (r'말풍선[^\n]{0,12}?\d+\s*개?\s*(?:[~～\-–]|에서|부터)\s*(\d+)\s*개', r'말풍선[^\n]{0,15}?\d+\s*(?:[~～\-–]|에서|부터)\s*(\d+)', r'최대\s*(\d+)\s*개', r'말풍선[^\n]{0,12}?(\d+)\s*개\s*(?:까지|이하|이내|만)'):
        m = re.search(pat, rule)
        if m and 1 <= int(m.group(1)) <= 10:
            return int(m.group(1))
    return default


def status_max(cfg):
    """Status 말풍선 최대 개수: BANG에 직접 적은 규칙이 있으면 거기서, 비어 있으면 4개 (예전과 같게)"""
    own = str(P(cfg, 'status_bubble', '') or '')
    return bubble_max(own, 4) if own.strip() else 4


def enforce_bubbles(parts, limit=4):
    """메시지 규칙: 첫 말풍선은 한 문장, 말풍선 하나에 한 문장(두 문장짜리는 하나만), 최대 limit 개"""
    out, two_used = [], False
    for p in parts:
        if PHOTO.fullmatch(p) or EMO.fullmatch(p) or BIO_RE.fullmatch(p):
            out.append(p)
            continue
        sents = [x.strip() for x in SENT_END.split(p) if x.strip()]
        while sents:
            if out and not two_used and len(sents) >= 2:
                out.append(sents[0] + ' ' + sents[1])
                two_used = True
                sents = sents[2:]
            else:
                out.append(sents.pop(0))
    return out[:limit]


def quote_note(r, s):
    """답장(카톡처럼 특정 말에) 표시: '민정: (↩ 시온의 "…"에 답장) 말'"""
    q = r.get('q') if isinstance(r.get('q'), dict) else None
    if not s or not q:
        return s
    w = '민정' if q.get('from') == 'me' else '시온'
    return re.sub(r'^(\[[^\]]*\] (?:\(옆에서\) )?(?:민정|시온): )', lambda m: m.group(1) + f"(↩ {w}의 \"{clip(str(q.get('t') or ''), 40)}\"에 답장) ", s, count=1)


def multi_said(last, run):
    """이어 보낸 말 여러 개 → 한 번에 (사진이 끼어 있으면 그 사진도 첨부)"""
    pic = next((r['img'] for r in reversed(run) if r.get('img') and not r.get('stk')), None)
    return dict(last, text='\n'.join(said_text(r) for r in run), _multi=True, img=pic, stk=None)


def said_text(r):
    """Status: 민정이 방금 한 말 (사진 · 이모티콘 · 답장 포함)"""
    t = str(r.get('text') or '')
    if r.get('_multi'):
        return t
    if r.get('img'):
        t = f"(이모티콘: {r['stk']})" if r.get('stk') else '(사진을 보여 줌 — 아래 첨부)'
    q = r.get('q') if isinstance(r.get('q'), dict) else None
    if q:
        t = f"(↩ {'민정' if q.get('from') == 'me' else '시온'}의 \"{clip(str(q.get('t') or ''), 40)}\"에 답장) " + t
    return t


def chat_history(store, n=24, days=3):
    """최근 대화 — 단기 기억 위주: 최근 days일 안의 것만, 최대 n개"""
    cut = (now() - timedelta(days=days)).isoformat()
    talk = [dict(r, _talk=True) for r in ((store.get('status') or {}).get('talk') or []) if r.get('at')]
    rows = sorted([r for r in store['chat'] + talk if r['at'] >= cut], key=lambda r: r['at'])[-n:]
    who = lambda r: '시온' if r['from'] == 'ai' else '민정'

    def line(r):
        if r.get('del'):   # 보냈다가 지운 말 (내용은 모름)
            return f"[{r['at'][5:16].replace('T', ' ')}] {'(옆에서) ' if r.get('_talk') else ''}{who(r)}: (메시지를 삭제함)"
        s = quote_note(r, line0(r))
        if s and r.get('ed'):
            s += ' (수정됨)'
        c = r.get('card') if isinstance(r.get('card'), dict) else None
        if s and c and c.get('k') in ('money', 'gift'):
            s += {'ok': ' [받음]', 'no': ' [거절함]'}.get(c.get('st'), ' [아직 안 받음]')
        if s and c and c.get('k') == 'vote' and (c.get('me') is not None or c.get('si') is not None):
            s += ' [고른 것: ' + ', '.join(f"{w} {c[k] + 1}번" for k, w in (('me', '민정'), ('si', '시온')) if c.get(k) is not None) + ']'
        return s

    def line0(r):
        if r.get('_talk'):   # 같은 집에서 옆에서 직접 한 말 (Status)
            if r.get('kind') == 'line':
                return f"[{r['at'][5:16].replace('T', ' ')}] (민정 한 줄 바꿈: {r.get('text') or ''})"
            if r.get('kind') == 'act':
                return f"[{r['at'][5:16].replace('T', ' ')}] ({who(r)} 하는 일: {r.get('text') or ''})"
            t = re.sub(r'[ \t]{2,}', ' ', OOC_RE.sub(' ', str(r.get('text') or ''))).strip()
            if r.get('img'):   # 대화에서 보여 준 사진 · 이모티콘
                t = f"(이모티콘: {r['stk']})" if r.get('stk') else '(사진을 보여 줌)'
            return f"[{r['at'][5:16].replace('T', ' ')}] (옆에서) {who(r)}: {t}{react_note(r)}" if t else ''
        if r.get('kind') == 'call':   # 통화 기록
            what = '부재중 전화' if r.get('status') == 'missed' else f"통화 {r.get('text', '')}"
            return f"[{r['at'][5:16].replace('T', ' ')}] ({who(r)}이(가) 건 {what})"
        if r.get('stk'):   # 이모티콘
            return f"[{r['at'][5:16].replace('T', ' ')}] {who(r)}: (이모티콘: {r['stk']})" + react_note(r)
        if r.get('img'):
            return f"[{r['at'][5:16].replace('T', ' ')}] {who(r)}: (사진을 보냄{' — 아래 첨부' if r.get('_new') else ''}) {r.get('text') or ''}".rstrip() + react_note(r)
        return f"[{r['at'][5:16].replace('T', ' ')}] {who(r)}: {r['text']}{react_note(r)}"
    return '\n'.join(line(r) for r in rows)


def recent_letters(store, before, n=1):
    keys = sorted(k for k in store['letters'] if k < before)[-n:]
    return '\n\n'.join(f"[{k}]\n{clip(store['letters'][k]['body'], 500)}" for k in keys)


WITH_SION = re.compile(r'시온')
SCHED_RULE = ("- 캘린더 일정은 '(시온과 함께)' 표시가 없으면 민정 혼자(또는 다른 사람과) 간 거야. 시온은 같이 안 갔어. "
              "단 민정이 메시지에서 같이 갔다고 하면 그 말을 따라.")


def with_sion(e):
    return bool(WITH_SION.search(str(e.get('title', '')) + ' ' + str(e.get('note', '') or '')))


def wtag(e):
    return ' (시온과 함께)' if with_sion(e) else ''


def upcoming(day, days=3):
    """다가오는 일정: 내일~days일 캘린더(ATracker 빼고), 마감 할 일, 7일 안 디데이"""
    d0 = datetime.strptime(day, '%Y-%m-%d').date()
    keys = [(d0 + timedelta(days=i)).isoformat() for i in range(1, days + 1)]
    out = []
    cal = load('diary/calendar.json', {})
    for e in sorted(cal.get('events') or [], key=lambda e: (e.get('date') or '', e.get('start') or '')):
        if (e.get('date') in keys) and not str(e.get('cal', '')).startswith('AT'):
            out.append(f"- {e['date'][5:]} {e.get('start') or '종일'} {e.get('title')}{wtag(e)}")
    todos = load('data/todos.json', [])
    for t in todos if isinstance(todos, list) else []:
        if not t.get('is_completed') and t.get('target_date') in keys:
            out.append(f"- {t['target_date'][5:]} 할 일: {t.get('content')}")
    dy = load('diary/diary.json', {})
    for dd in dy.get('ddays') or []:
        try:
            left = (datetime.strptime(dd['date'], '%Y-%m-%d').date() - d0).days
        except (KeyError, ValueError):
            continue
        if 1 <= left <= 7:
            out.append(f"- D-{left} {dd.get('title')}")
    return '\n'.join(out)


# ---------------------------------------------------------------- 여행 · 캠핑 (이런 날엔 시온과 떨어져 있음)
TRIP_KW = re.compile(r'여행|캠핑|글램핑|비행기|항공|공항|출국|입국|귀국|숙소|호텔|펜션|료칸|리조트|트립|trip|travel', re.I)
FLIGHT_KW = re.compile(r'비행기|항공|공항|출국|입국|귀국|flight', re.I)


def trip_on(day):
    """day 가 여행·캠핑 중이면 그 일정 이름, 아니면 None
    - 여러 날에 걸친 일정(캠핑 1박 등) → 그 기간
    - 가는 비행기와 돌아오는 비행기(2주 안) → 그 사이
    - 하루짜리 일정 → 그날 (할 일 · 다이어리에 적힌 것도)"""
    cal = load('diary/calendar.json', {})
    evs = [e for e in cal.get('events') or [] if not str(e.get('cal', '')).startswith('AT') and TRIP_KW.search(str(e.get('title', '')))]
    for e in evs:
        if (e.get('date') or '') <= day <= (e.get('endDate') or e.get('date') or ''):
            return e.get('title')
    flights = sorted((e for e in evs if FLIGHT_KW.search(str(e.get('title', '')))), key=lambda e: e.get('date') or '')
    for a, b in zip(flights, flights[1:]):
        try:
            gap = (datetime.strptime(b['date'], '%Y-%m-%d') - datetime.strptime(a['date'], '%Y-%m-%d')).days
        except (KeyError, ValueError):
            continue
        if 0 < gap <= 14 and a['date'] <= day <= b['date']:
            return '여행 (' + a['date'][5:] + ' ~ ' + b['date'][5:] + ')'
    todos = load('data/todos.json', [])
    for t in todos if isinstance(todos, list) else []:
        if t.get('target_date') == day and TRIP_KW.search(str(t.get('content', ''))):
            return t.get('content')
    d = ((load('diary/diary.json', {}).get('days') or {}).get(day) or {})
    if TRIP_KW.search(json.dumps(d, ensure_ascii=False)):
        return '여행'
    return None


def trip_note(cfg, day):
    """프롬프트에 붙일 여행 중 안내 (아니면 빈 문자열)"""
    tr = trip_on(day)
    if not tr:
        return ''
    return (f"# 오늘은 따로 있는 날\n민정은 지금 '{tr}' 일정으로 밖에 나가 있고, 시온은 같이 가지 않았어 (떨어져 있음). "
            f"같이 있는 것처럼 말하지 마.\n{P(cfg, 'trip', '')}\n\n")


# ---------------------------------------------------------------- 오늘의 알림 (날씨 · 오하아사 · 일정)
WMO = [((0,), '맑음'), ((1, 2), '구름 조금'), ((3,), '흐림'), ((45, 48), '안개'), ((51, 53, 55, 56, 57), '이슬비'),
       ((61, 63, 65, 66, 67), '비'), ((71, 73, 75, 77, 85, 86), '눈'), ((80, 81, 82), '소나기'), ((95, 96, 99), '뇌우')]
SIGNS = ['양자리', '황소자리', '쌍둥이자리', '게자리', '사자자리', '처녀자리', '천칭자리', '전갈자리', '사수자리', '염소자리', '물병자리', '물고기자리']


def wdesc(code):
    return next((n for cs, n in WMO if code in cs), '')


def weather(cfg):
    pl = cfg.get('place') or {'name': '부산 동구', 'lat': 35.1295, 'lon': 129.0454}
    url = (f"https://api.open-meteo.com/v1/forecast?latitude={pl['lat']}&longitude={pl['lon']}"
           '&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max'
           '&timezone=Asia%2FSeoul&forecast_days=2')
    try:
        with urllib.request.urlopen(url, timeout=20) as r:
            w = json.load(r)
        d = w['daily']
        day = lambda i: {'code': d['weather_code'][i], 'desc': wdesc(d['weather_code'][i]), 'max': round(d['temperature_2m_max'][i]),
                         'min': round(d['temperature_2m_min'][i]), 'rain': d['precipitation_probability_max'][i]}
        return dict(day(0), place=pl['name'], now=round(w['current']['temperature_2m']), tomorrow=day(1))
    except Exception as e:
        print(f'[날씨 건너뜀] {e}', file=sys.stderr)
        return None


def my_sign():
    """김민정 프로필 생년월일 → 별자리 번호(1=양자리)"""
    mj = load('minjung/minjung.json', {})
    v = next((x.get('value') for x in mj.get('profile') or [] if x.get('label') == '생년월일'), '') or ''
    m = re.search(r'(\d{4})\D+(\d{1,2})\D+(\d{1,2})', v)
    md = int(m.group(2)) * 100 + int(m.group(3)) if m else 411
    start = [321, 420, 521, 622, 723, 823, 923, 1024, 1123, 1222, 120, 219]
    for i in range(11, -1, -1):
        st, nx = start[i], start[(i + 1) % 12]
        if (md >= st and md < nx) if st < nx else (md >= st or md < nx):
            return i + 1
    return 1


def fortune(day):
    """오하아사: 바로 받아 보고, 안 되면 저장소의 diary/ohaasa.json"""
    raw = None
    try:
        req = urllib.request.Request('https://www.asahi.co.jp/data/ohaasa2020/horoscope.json', headers={'User-Agent': 'Mozilla/5.0'})
        with urllib.request.urlopen(req, timeout=20) as r:
            raw = json.load(r)
    except Exception as e:
        print(f'[운세 직접 받기 실패] {e}', file=sys.stderr)
    raw = raw or load('diary/ohaasa.json', None)
    top = raw[0] if isinstance(raw, list) and raw else raw if isinstance(raw, dict) else None
    if not top or str(top.get('onair_date', '')) != day.replace('-', ''):
        return None
    sign = my_sign()
    for d in top.get('detail') or []:
        if int(d.get('horoscope_st') or 0) == sign:
            lines = [x.strip() for x in str(d.get('horoscope_text', '')).split('\t') if x.strip()]
            return {'rank': int(d.get('ranking_no') or 0), 'sign': SIGNS[sign - 1], 'jp': lines}
    return None


def schedule_today(day):
    cal = load('diary/calendar.json', {})
    ev = [e for e in cal.get('events') or [] if (e.get('date') or '') <= day <= (e.get('endDate') or e.get('date') or '')
          and not str(e.get('cal', '')).startswith('AT')]
    ev.sort(key=lambda e: e.get('start') or '')
    todos = load('data/todos.json', [])
    # 오늘 할 일 전부 (끝낸 것도 done 으로 같이 — 화면에서 줄 긋고 아래로)
    td = [{'id': t.get('id'), 'text': t.get('content'), 'done': bool(t.get('is_completed'))}
          for t in (todos if isinstance(todos, list) else []) if t.get('target_date') == day]
    dy = load('diary/diary.json', {})
    dd = []
    for x in dy.get('ddays') or []:
        try:
            left = (datetime.strptime(x['date'], '%Y-%m-%d').date() - datetime.strptime(day, '%Y-%m-%d').date()).days
        except (KeyError, ValueError):
            continue
        if 0 <= left <= 14:
            dd.append({'title': x.get('title'), 'left': left})
    return ([dict({'time': (e.get('start', '') + ('~' + e['end'] if e.get('end') else '')) if e.get('start') else '종일', 'title': e.get('title'), 'cal': e.get('cal')}, **({'with': True} if with_sion(e) else {})) for e in ev],
            td, dd)


def sion_lines(b):
    """오늘의 알림 속 시온 아침 메시지 (사이트에서 고치면 {text, fav} 모양)"""
    return [x if isinstance(x, str) else str(x.get('text', '')) for x in (b or {}).get('sion') or [] if x]


def brief_text(b):
    """프롬프트에 넣을 오늘의 알림 요약"""
    out = []
    if sion_lines(b):
        out.append(f"- 아침에 시온이 보낸 메시지: {' / '.join(sion_lines(b))}")
    w = b.get('weather')
    if w:
        out.append(f"- 날씨({w['place']}): 지금 {w['now']}°, {w['desc']}, 최고 {w['max']}° 최저 {w['min']}°, 비 올 확률 {w['rain']}%")
    f = b.get('fortune')
    if f:
        out.append(f"- 오하아사 운세({f['sign']}): 12위 중 {f['rank']}위 · {' / '.join(f['jp'])}")
    for e in b.get('schedule') or []:
        out.append(f"- 일정 {e['time']} {e['title']}" + (' (시온과 함께)' if e.get('with') else ''))
    for t in b.get('todos') or []:
        t = t if isinstance(t, dict) else {'text': t}
        out.append(f"- 할 일: {t.get('text')}" + (' (끝냄)' if t.get('done') else ''))
    for d in b.get('ddays') or []:
        out.append(f"- D-{d['left'] or 'DAY'} {d['title']}")
    if b.get('special'):
        out.insert(0, f"- 오늘은 기념일: {', '.join(b['special'])}")
    return '\n'.join(out)


def memory(store):
    """시온이 참고하는 기억 (3단):
    정리된 기억(BANG) + 큰 일정(시온이 크다고 본 것 · 고정) + 지난 달들(접은 몇 줄) + 이번 연표(그날 중요한 사건 0~3줄)
    + 대화에 나온 날짜·키워드에 맞는 옛날 하루 결산(떠올림) + 최근 사흘 하루 결산(자세히)"""
    base = (store['memory'].get('summary') or '').strip()
    days = store.get('days') or {}
    recent = sorted(days)[-3:]
    tl = [x for x in store.get('timeline') or [] if isinstance(x, dict) and x.get('t')]
    big = [x for x in tl if x.get('big') or x.get('pin')]
    small = [x for x in tl if not (x.get('big') or x.get('pin')) and x.get('d') not in recent]
    dl = lambda d: d[2:].replace('-', '.') if len(d) == 10 else d
    parts = [base] if base else []
    if big:
        parts.append('# 큰 일정 (오래 기억)\n' + '\n'.join(f"- {dl(x['d'])} {x['t']}" for x in sorted(big, key=lambda x: x.get('d', ''))[-40:]))
    mo = store.get('months') or {}
    if mo:
        parts.append('# 지난 달들\n' + '\n'.join(f"[{k}] {mo[k]}" for k in sorted(mo)[-12:]))
    if small:
        parts.append('# 요즘 사건\n' + '\n'.join(f"- {dl(x['d'])} {x['t']}" for x in sorted(small, key=lambda x: x.get('d', ''))[-60:]))
    rc = recall(store, recent)
    if rc:
        parts.append('# 떠오른 날 (지금 얘기에 나온 날짜·일)\n' + rc)
    tail = '\n'.join(days[k].get('text', '') for k in recent)
    if tail:
        parts.append('# 최근 하루 결산\n' + tail)
    return '\n\n'.join(parts).strip() or '(아직 없음)'


WEEK = '월화수목금토일'


def said_days(hay, today):
    """대화에 나온 날짜 → 'YYYY-MM-DD' 목록 (12월 3일 · 12/3 · 그저께 · 5일 전 · 지난주 토요일)"""
    out = []
    def put(y, m, d):
        try:
            out.append(datetime(y, m, d).strftime('%Y-%m-%d'))
        except ValueError:
            pass
    for y, m, d in re.findall(r'(?:(\d{4})\s*년\s*)?(\d{1,2})\s*월\s*(\d{1,2})\s*일', hay):
        m, d = int(m), int(d)
        put(int(y) if y else today.year if (m, d) <= (today.month, today.day) else today.year - 1, m, d)   # 연도 없이 아직 안 온 날짜면 작년
    for m, d in re.findall(r'(?<![\d/])(\d{1,2})/(\d{1,2})(?![\d/])', hay):
        if 1 <= int(m) <= 12 and 1 <= int(d) <= 31:
            put(today.year if (int(m), int(d)) <= (today.month, today.day) else today.year - 1, int(m), int(d))
    if re.search(r'그저께|그제', hay):
        out.append((today - timedelta(days=2)).strftime('%Y-%m-%d'))
    for n in re.findall(r'(\d{1,3})\s*일\s*전', hay):
        out.append((today - timedelta(days=int(n))).strftime('%Y-%m-%d'))
    for w in re.findall(r'지난\s*주\s*([월화수목금토일])요일', hay):
        out.append((today - timedelta(days=today.weekday() + 7 - WEEK.index(w))).strftime('%Y-%m-%d'))
    return out


def recall(store, skip=()):
    """최근 대화(로어북과 같은 SCAN)에 나온 날짜 · 키워드에 맞는 옛날 하루 결산을 찾아 붙임 (AI 호출 없이)"""
    days = store.get('days') or {}
    if not days or not SCAN:
        return ''
    hay = '\n'.join(SCAN[-12:])
    low = hay.lower()
    score = {}
    for d in said_days(hay, now()):
        if d in days:
            score[d] = score.get(d, 0) + 10
    tl = {}
    for x in store.get('timeline') or []:
        if isinstance(x, dict) and x.get('d') in days:
            tl.setdefault(x['d'], []).append(str(x.get('t') or ''))
    for d, v in days.items():
        kws = [k for k in (v.get('kw') or []) if len(str(k)) >= 2]
        n = sum(1 for k in kws if str(k).lower() in low)
        if n:
            score[d] = score.get(d, 0) + n * 2
    pick = [d for d, _ in sorted(score.items(), key=lambda x: (-x[1], x[0]), reverse=False) if d not in skip][:3]
    out, left = [], 3600
    for d in sorted(pick):
        t = clip(days[d].get('text', ''), 1200)
        if t and len(t) <= left:
            out.append(t)
            left -= len(t)
    if out:
        print('[떠올림] ' + ', '.join(sorted(pick)))
    return '\n\n'.join(out)


# ---------------------------------------------------------------- 하루 결산 (장기기억 · 편지 대신 메시지·대화로)
# 민정이 준 형식 그대로 (AI 채팅 장기기억에 넣음)
DIGEST_RULE = """[YYYY.MM.DD]
[시간]
→ : 행동에 따른 결과나 다음 전개
- : 함께 일어난 행동이나 병렬 정보
( ) : 이유, 관계, 부가 설명
각 줄 앞의 - : 사건 단위 구분
화살표식으로, 사건과 감정선을 유지해서 압축 요약.
토큰을 줄이기 위해 정해진 용도 밖의 -, 불필요한 줄바꿈·공백, #, * 는 쓰지 않음."""


def kst_of(at):
    try:
        return datetime.fromisoformat(str(at).replace('Z', '+00:00')).astimezone(KST)
    except ValueError:
        return None


def day_talk(store, day, start=None, end=None):
    """그날(한국 시간) 메시지 · Status 옆에서 한 말·행동 · 전화를 시간순으로 · start/end(KST datetime)를 주면 그 사이 (잠들기 전까지 하루)"""
    rows = []
    if start is not None:
        _in = lambda t: bool(t) and start <= t < end
    else:
        _in = lambda t: bool(t) and t.strftime('%Y-%m-%d') == day
    who = lambda r: '시온' if r.get('from') == 'ai' else '민정'
    for r in store.get('chat') or []:
        t = kst_of(r.get('at'))
        if not _in(t):
            continue
        if r.get('kind') == 'call':
            rows.append((t, f"(전화) {'부재중' if r.get('status') == 'missed' else r.get('text') or '통화'}"))
        elif r.get('img'):
            rows.append((t, f"(메시지) {who(r)}: (사진) {r.get('text') or ''}".rstrip()))
        elif r.get('text'):
            rows.append((t, f"(메시지) {who(r)}: {clip(re.sub(r'[ \t]{2,}', ' ', OOC_RE.sub(' ', r['text'])).strip(), 400)}"))
    for r in (store.get('status') or {}).get('talk') or []:
        t = kst_of(r.get('at'))
        if not _in(t):
            continue
        txt = clip(re.sub(r'[ \t]{2,}', ' ', OOC_RE.sub(' ', str(r.get('text') or ''))).strip(), 300)
        if not txt:
            continue
        if r.get('kind') == 'act':
            rows.append((t, f"(행동) {who(r)}: {txt}"))
        elif r.get('kind') == 'line':
            rows.append((t, f"(민정 한 줄) {txt}"))
        else:
            rows.append((t, f"(옆에서) {who(r)}: {txt}"))
    for c in store.get('calls') or []:
        for x in c.get('lines') or []:
            t = kst_of(x.get('at') or c.get('at'))
            if _in(t) and x.get('text'):
                rows.append((t, f"(통화) {who(x)}: {clip(x['text'], 300)}"))
    rows.sort(key=lambda x: x[0])
    return '\n'.join(f"[{t.strftime('%H:%M')}] {line}" for t, line in rows)


def day_span(store, cfg, day):
    """하루 결산 범위: 지난 결산이 끝난 때(없으면 그날 새벽 5시) ~ 민정이 잠든 때 (AI가 기록을 보고 판단 · 무료 키)
    돌려줌: (시작, 끝, 잠든 시각 'HH:MM' 또는 '')"""
    d0 = datetime.strptime(day, '%Y-%m-%d').replace(tzinfo=KST)
    start = d0.replace(hour=5)
    prev = (store.get('days') or {}).get((d0 - timedelta(days=1)).strftime('%Y-%m-%d')) or {}
    pe = kst_of(prev.get('end')) if prev.get('end') else None
    if pe and d0 <= pe < d0 + timedelta(hours=14):   # 어제 결산이 오늘 새벽까지 갔으면 거기서부터
        start = pe
    late = min(now().astimezone(KST), d0 + timedelta(days=1, hours=14))   # 늦어도 다음 날 낮 2시까지 중에서
    fallback = d0 + timedelta(days=1, hours=5)
    rows = day_talk(store, day, d0 + timedelta(hours=18), late)   # 저녁 6시부터 지금까지 (잠든 때 찾기)
    if not rows.strip():
        return start, min(fallback, late) if late > start else fallback, ''
    prompt = (f"아래는 {date_label(day)} 저녁부터 다음 날까지 민정과 하시온이 주고받은 기록이야 (시각은 한국 시간, 날짜가 바뀌면 다음 날).\n"
              "민정이 이 날 밤 잠든 시각을 판단해: 잘 자 인사 · 자러 간다는 말 · 숙면 · 대화가 오래 끊긴 곳 등을 보고. "
              "잠든 뒤 다음 날 아침에 다시 시작된 대화는 다음 날 일이야. 밤새 안 잤으면 아침에 대화가 끝난 때.\n"
              '모르면 빈 글자. JSON {"slept": "HH:MM", "next_day": true|false} 만 출력 (next_day: 자정을 넘겨 다음 날이면 true).\n\n'
              f"# 기록\n{clip(rows, 9000)}")
    slept = ''
    try:
        out, _ = gemini(cfg['models']['light'], '너는 대화 기록에서 잠든 시각을 찾는 비서야.', prompt, max_tokens=512, temperature=0.1, json_mode=True, think='low', cat='digest', cfg=cfg)
        j = parse_json(out, dict) or {}
        m = re.match(r'^(\d{1,2}):(\d{2})$', str(j.get('slept') or '').strip())
        if m:
            hh, mm = int(m.group(1)), int(m.group(2))
            base = d0 + timedelta(days=1) if (j.get('next_day') or hh < 12) else d0
            end = base.replace(hour=hh % 24, minute=mm) + timedelta(minutes=1)
            if start < end <= late + timedelta(minutes=1):
                slept = f'{hh:02d}:{mm:02d}'
                print(f'[하루 결산] {day} 잠든 때 {slept}')
                return start, end, slept
    except SystemExit as e:
        print(f'[잠든 때 판단 실패] {e}')
    return start, min(fallback, late) if late > start else fallback, slept


def digest_text(cfg, day, start, end, convo, rec):
    prompt = (f"아래는 {date_label(day)} 하루 동안 민정과 하시온(민정의 남편)이 주고받은 메시지 · 같은 집에서 옆에서 나눈 대화와 행동 · 전화 기록이야. "
              f"(민정이 일어난 뒤부터 잠들기 전까지: {start.strftime('%m/%d %H:%M')} ~ {end.strftime('%m/%d %H:%M')}) "
              "AI 채팅 장기기억에 넣을 하루 결산을 만들어. 사건을 시간순으로 정리·요약해. 자정을 넘긴 일도 잠들기 전이면 이 날 일이야.\n\n"
              f"# 형식 (그대로 지킬 것)\n{DIGEST_RULE}\n\n# 대화·행동 기록\n{clip(convo, 14000)}\n\n"
              f"# 민정이 남긴 하루 기록 (참고 · 중요한 것만)\n{clip(rec, 2500) or '(없음)'}\n\n"
              f"첫 줄은 [{day.replace('-', '.')}]. 결산 본문만 출력.")
    text, model = gemini(cfg['models']['light'], '너는 대화 기록을 시간순으로 압축 요약하는 비서야.', prompt, max_tokens=4096, temperature=0.3, think=TH(cfg, 'digest'), cat='digest', cfg=cfg)
    text = '\n'.join(x for x in (re.sub(r'[ \t]{2,}', ' ', l.replace('*', '').replace('#', '')).strip() for l in text.strip().split('\n')) if x)   # 별표·샵·빈 줄·겹친 공백 빼기
    return text, model


def src_marks(convo, rec):
    """결산 재료 줄마다 짧은 지문 — 나중에 민정이 지우거나 고친 줄을 찾으려고 (forget_pass)"""
    import hashlib
    return sorted({hashlib.md5(l.strip().encode()).hexdigest()[:5] for l in f'{convo}\n{rec}'.split('\n') if l.strip() and not l.startswith('## ')})


def make_digest(store, cfg, day, force):
    days = store.get('days') or {}
    if day in days and not force:
        print(f'{day} 하루 결산은 이미 있어요.')
        return None
    start, end, slept = day_span(store, cfg, day)
    convo, rec = day_talk(store, day, start, end), gather(day)
    if not convo.strip():
        print(f'{day} 은 메시지·대화가 없어서 결산 안 함')
        return None
    text, model = digest_text(cfg, day, start, end, convo, rec)
    if not text:
        return None
    patch = {'digest': {'date': day, 'text': text, 'at': stamp(), 'model': model, 'from': stamp(start), 'end': stamp(end), '_src': src_marks(convo, rec)}}
    if slept:
        patch['digest']['slept'] = slept
    tl = make_timeline(cfg, day, text)   # 사건 연표 0~3줄 + 찾기 키워드
    if tl:
        patch['timeline'] = tl
    # 정리된 기억도 오늘 결산을 넣어서 새로 (요즘 일 위주로 짧게)
    try:
        mprompt = ("아래는 기존 기억과 하루 결산이야. 하시온이 민정에게 메시지를 보내거나 옆에서 말할 때 참고할 짧은 기억을 500자 안쪽으로 다시 정리해 줘. "
                   "오래된 일은 과감히 빼고, 요즘 상태·관계의 흐름·앞으로 있을 일(날짜 포함) 위주로. 민정이 직접 고친 내용(기존 기억)은 존중해. 짧은 문장 목록으로, 사실로 드러난 것만.\n\n"
                   f"# 기존 기억\n{store['memory'].get('summary') or '(없음)'}\n\n# 하루 결산\n{text}")
        summary, _ = gemini(cfg['models']['light'], '너는 기록을 간결하게 정리하는 비서야.', mprompt, temperature=0.3, cat='etc', cfg=cfg)
        if summary.strip():
            patch['memory'] = {'summary': summary.strip(), 'upto': day, 'at': stamp(), 'from': day, 'by': 'digest'}
    except SystemExit as e:
        print(f'[기억 정리 건너뜀] {e}', file=sys.stderr)
    return patch


def forget_pass(store, cfg):
    """민정이 지우거나 고친 메시지 · 옆에서 한 말 · 통화 · 기록(김민정 · 다이어리) → 지운 건 기억 안 함
    결산 때 남긴 재료 지문(_src)과 지금을 비교해서, 빠진 줄이 있으면 그날 하루 결산을 다시 쓰고
    정리된 기억 · 그날 연표 · 지난달 접은 기억에서도 그 내용을 뺌 (한 번에 하루만 · 기록 보관함은 archive_chat 이 맞춤)"""
    days = store.get('days') or {}
    talk = (store.get('status') or {}).get('talk') or []
    floor = (now() - timedelta(days=60)).strftime('%Y-%m-%d')   # 오래돼서 저절로 빠진 것과 헷갈리지 않게 최근 두 달만
    for lst, cap in ((talk, 3000), (store.get('calls') or [], 200)):
        if len(lst) >= cap - 10:
            floor = max(floor, min(str(x.get('at') or '9')[:10] for x in lst))
    base = {}
    for d in sorted(days, reverse=True):
        v = days[d]
        if d <= floor:
            break
        if not v.get('text'):
            continue
        start, end = kst_of(v.get('from')) if v.get('from') else None, kst_of(v.get('end')) if v.get('end') else None
        convo = day_talk(store, d, start, end) if start and end else day_talk(store, d)
        rec = gather(d)
        cur = src_marks(convo, rec)
        if not v.get('_src'):   # 예전 결산: 지금을 기준으로 삼음
            base[d] = cur
            continue
        gone = set(v['_src']) - set(cur)
        if not gone:
            continue
        print(f'[잊기] {d}: 지우거나 고친 줄 {len(gone)}개 → 결산 · 기억에서 빼기')
        patch = {'day_src': base} if base else {}
        text = ''
        if convo.strip():
            s0 = start or datetime.strptime(d, '%Y-%m-%d').replace(tzinfo=KST, hour=5)
            text, model = digest_text(cfg, d, s0, end or s0 + timedelta(days=1), convo, rec)
        if text:
            patch['digest'] = dict(v, text=text, at=stamp(), model=model, _src=cur)
        else:
            patch['digest_del'] = d
        mem = store.get('memory') or {}
        rows = [x for x in store.get('timeline') or [] if isinstance(x, dict) and x.get('d') == d and not (x.get('pin') or x.get('me'))]
        mo = (store.get('months') or {}).get(d[:7])
        prompt = (f"민정이 {date_label(d)} 기록 일부를 지우거나 고쳤어. 지운 내용은 하시온이 기억하면 안 돼.\n"
                  "예전 결산에는 있는데 새 결산에는 없는(또는 달라진) 내용을 아래 기억 · 연표 · 지난달 요약에서 빼거나 새 결산에 맞게 고쳐. "
                  "그 밖의 내용은 글자 그대로 둬. 뺄 게 없으면 그대로 돌려줘.\n"
                  'JSON {"summary": "기억 전체", "events": [{"t": "...", "big": false}], "month": "지난달 요약"} 만 출력.\n\n'
                  f"# 예전 결산\n{clip(v['text'], 5000)}\n\n# 새 결산\n{clip(text, 5000) or '(그날 기록을 전부 지움)'}\n\n"
                  f"# 기억 (summary)\n{mem.get('summary') or '(없음)'}\n\n"
                  f"# 그날 연표 (events)\n{json.dumps([{'t': x.get('t'), 'big': bool(x.get('big'))} for x in rows], ensure_ascii=False)}\n\n"
                  f"# 지난달 요약 (month)\n{mo or '(없음)'}")
        out, _ = gemini(cfg['models']['light'], '너는 지운 기록을 기억에서 빼는 비서야.', prompt, max_tokens=4096, temperature=0.1, json_mode=True, think='low', cat='digest', cfg=cfg)
        j = parse_json(out, dict) or {}
        if str(j.get('summary') or '').strip() and mem.get('summary'):
            patch['memory'] = dict(mem, summary=str(j['summary']).strip(), at=stamp(), by='forget')
        if isinstance(j.get('events'), list):
            ev = [{'t': clip(str(x.get('t') or '').strip(), 60), 'big': bool(x.get('big'))} for x in j['events'] if isinstance(x, dict) and str(x.get('t') or '').strip()][:3]
            patch['timeline'] = {'date': d, 'events': ev, 'kw': v.get('kw') or []}
        if mo and str(j.get('month') or '').strip():
            patch['fold'] = {'month': d[:7], 'text': clip(str(j['month']).strip(), 300)}
        return patch
    return {'day_src': base} if base else None


def make_timeline(cfg, day, text):
    """하루 결산 → 사건 연표: 그날 오래 기억할 사건 0~3줄 (큰 일정이면 big) + 나중에 찾을 키워드"""
    prompt = (f"아래는 {date_label(day)} 하루 결산이야. 하시온이 몇 주·몇 달 뒤에도 기억할 만한 그날의 사건만 골라.\n"
              "- events: 0~3개. 한 줄 30자 안팎, 사실만 (예: 처음으로 영상통화, 주말에 신혼집 가기로 약속). 별일 없던 날은 빈 목록.\n"
              "- big: 하시온이 생각하기에 '큰 일정'이면 true — 여행 · 캠핑 · 기념일 · 중요한 약속 · 큰 다툼과 화해 · 처음 한 일 · 이사 · 시험처럼 오래 남을 일. 평범한 하루 일은 false.\n"
              "- kw: 나중에 이 날을 찾을 키워드 3~8개 (장소 · 사람 · 물건 · 사건 · 음식, 한국어 한두 단어씩).\n"
              'JSON {"events": [{"t": "...", "big": false}], "kw": [...]} 만 출력.\n\n'
              f"# 하루 결산\n{clip(text, 6000)}")
    try:
        out, _ = gemini(cfg['models']['light'], '너는 기록에서 오래 남길 사건만 골라내는 비서야.', prompt, max_tokens=1024, temperature=0.2, json_mode=True, think='low', cat='etc', cfg=cfg)
    except SystemExit as e:
        print(f'[연표 건너뜀] {e}', file=sys.stderr)
        return None
    v = parse_json(out, dict) or {}
    ev = [{'t': clip(str(x.get('t') or '').strip(), 60), 'big': bool(x.get('big'))} for x in (v.get('events') or []) if isinstance(x, dict) and str(x.get('t') or '').strip()][:3]
    kw = [clip(str(k).strip(), 12) for k in (v.get('kw') or []) if str(k).strip()][:8]
    print(f"[연표] {day}: {' / '.join(x['t'] + (' ★' if x['big'] else '') for x in ev) or '(없음)'} · {', '.join(kw)}")
    return {'date': day, 'events': ev, 'kw': kw}


def make_fold(store, cfg):
    """지난달 연표 접기: 큰 일정 · 고정은 그대로 두고, 나머지 줄은 그 달 흐름 2~4줄로 (한 번 실행에 한 달)"""
    month = now().strftime('%Y-%m')
    tl = [x for x in store.get('timeline') or [] if isinstance(x, dict)]
    todo = sorted({x['d'][:7] for x in tl if x.get('d', '')[:7] < month and not (x.get('big') or x.get('pin'))})
    if not todo:
        return None
    m = todo[0]
    lines = '\n'.join(f"- {x['d'][5:].replace('-', '.')} {x['t']}" + (' (큰 일정)' if x.get('big') or x.get('pin') else '') for x in sorted(tl, key=lambda x: x['d']) if x['d'][:7] == m)
    prompt = (f"아래는 {m.replace('-', '년 ')}월 하시온과 민정의 사건 연표야. 그 달의 흐름을 하시온이 기억할 2~4줄로 접어.\n"
              "- '(큰 일정)' 줄은 따로 계속 남으니 되풀이하지 말고, 나머지 일상의 흐름 · 분위기 · 이어지는 일 위주로.\n"
              "- 한 줄에 40자 안팎. 줄마다 '- '로 시작. 본문만.\n\n" + lines)
    try:
        out, _ = gemini(cfg['models']['light'], '너는 기록을 간결하게 정리하는 비서야.', prompt, max_tokens=1024, temperature=0.3, think='low', cat='etc', cfg=cfg)
    except SystemExit as e:
        print(f'[연표 접기 건너뜀] {e}', file=sys.stderr)
        return None
    text = ' '.join(l.strip().lstrip('-').strip() for l in out.strip().split('\n') if l.strip().lstrip('-').strip())
    print(f'[연표 접기] {m}: {text}')
    return {'fold': {'month': m, 'text': clip(text, 300)}}


# ---------------------------------------------------------------- 밤 편지
def make_letter(store, cfg, day, force):
    if day in store['letters'] and not force:
        print(f'{day} 편지는 이미 있어요. (다시 쓰려면 force)')
        return None
    r = cfg['recipient']
    prompt = (f"오늘은 {date_label(day)}. 자기 전, {r}에게 남길 오늘의 편지를 써 줘.\n\n"
              f"# {r}에 대해 기억하는 것\n{memory(store)}\n\n"
              f"# 최근에 쓴 편지 (같은 말 되풀이하지 않기)\n{recent_letters(store, day) or '(없음)'}\n\n"
              f"{trip_note(cfg, day)}"
              f"# 오늘 주고받은 메시지\n{chat_history(store, 20, days=1) or '(없음)'}\n\n"
              f"# 내일부터 사흘 일정 (내일 챙길 것)\n{upcoming(day) or '(없음)'}\n\n"
              f"# 오늘 {r}의 기록\n{gather(day) or '(오늘은 남긴 기록이 거의 없음)'}\n\n"
              f"# 쓰는 법\n{P(cfg, 'letter', '손편지. 600~1000자. 마지막은 잘 자라는 말로.')}\n- 서명 없이 편지 본문만 출력.")
    body, model = gemini(cfg['models']['letter'], system_prompt(cfg), prompt, max_tokens=8192, think=TH(cfg, 'letter'), cat='letter', cfg=cfg)
    body = clean(body)
    patch = {'letter': {'date': day, 'body': body, 'at': stamp(), 'model': model, 'replies': []}, 'force': force}
    mem = make_memory(store, cfg, day, body)
    if mem:
        patch['memory'] = mem
    return patch


def make_memory(store, cfg, day, new_body):
    every = int(cfg.get('memory_every') or 3)
    upto = store['memory'].get('upto') or ''
    letters = dict(store['letters'])
    letters[day] = {'body': new_body, 'replies': (store['letters'].get(day) or {}).get('replies', [])}
    new = sorted(k for k in letters if k > upto)
    if len(new) < every:
        return None
    chunk = '\n\n'.join(f"[{k}]\n{letters[k]['body']}" + ''.join(
        f"\n  ({'민정' if x['from'] == 'me' else '시온'}) {x['text']}" for x in letters[k].get('replies', [])) for k in new)
    prompt = (f"아래는 기존 기억과 최근 {len(new)}일의 편지·답장이야. 하시온이 아내 {cfg['recipient']}에게 메시지와 편지를 쓸 때 참고할 "
              "짧은 기억을 500자 안쪽으로 다시 정리해 줘. 오래된 일은 과감히 빼고, 요즘 며칠의 상태와 앞으로 있을 일(날짜 포함) 위주로. "
              "민정이 직접 고친 내용(기존 기억)은 존중해. 짧은 문장 목록으로, 사실로 드러난 것만.\n\n"
              f"# 기존 기억\n{store['memory'].get('summary') or '(없음)'}\n\n# 최근 편지\n{chunk}")
    try:
        summary, _ = gemini(cfg['models']['light'], '너는 기록을 간결하게 정리하는 비서야.', prompt, temperature=0.3, cat='etc', cfg=cfg)
    except SystemExit as e:
        print(f'[기억 정리 건너뜀] {e}', file=sys.stderr)
        return None
    return {'summary': summary, 'upto': new[-1], 'at': stamp(), 'from': new[0]}


# ---------------------------------------------------------------- 아침·점심·저녁 메시지
def together():
    """지금 민정이랑 시온이 같이 있는지 — Status 설정(민정 위치 기본 집, 시온 기본 집, '시온이랑 함께')"""
    st = ((load('minjung/minjung.json', {}) or {}).get('settings') or {}).get('status') or {}
    if st.get('mode') == 'together':
        return 'out'
    place = {'home': '집', 'out': '외출'}.get(st.get('me'), st.get('me')) or '집'
    if place == '집' and mj_at_work(st):   # 캘린더 알바 (앞뒤 10분은 오가는 길) → 밖
        return ''
    if is_au(load(CONFIG, {}) or {}):   # 현대물: 시온은 기본 떨어져 있음 ('시온이랑 함께'를 켜야 같이)
        return 'home' if place == '집' and st.get('si') == 'home' else ''
    return 'home' if place == '집' and st.get('si') not in ('out', 'work') else ''   # 시온 외출·출근이면 떨어져 있음


def mj_at_work(st=None):
    """캘린더에 지금 알바(출근·근무) 일정 — Status 와 같게: 직접 고른 위치가 알바 시작보다 나중이면 그게 먼저"""
    cal = load('diary/calendar.json', {}) or {}
    t, pad = now(), timedelta(minutes=10)
    for e in cal.get('events') or []:
        if e.get('allDay') or not e.get('start') or str(e.get('cal', '')).startswith('AT'):
            continue
        if not re.search(r'알바|아르바이트|출근|근무', f"{e.get('title') or ''} {e.get('cal') or ''}"):
            continue
        try:
            s0 = datetime.fromisoformat(f"{e['date']}T{e['start']}:00+09:00")
            s1 = datetime.fromisoformat(f"{e.get('endDate') or e['date']}T{e.get('end') or e['start']}:00+09:00")
        except (KeyError, ValueError):
            continue
        if s0 - pad <= t <= s1 + pad:
            me_at = str((st or {}).get('meAt') or '')
            if (st or {}).get('me') and me_at and me_at > (s0 - pad).astimezone(timezone.utc).isoformat():
                return False
            return True
    return False


def last_contact(store, channel=None):
    """마지막으로 말을 주고받은 때 (메시지 chat · Status 대화 talk 둘 다, 하는 일 기록 줄은 빼고). channel 로 한쪽만"""
    rows = []
    if channel in (None, 'chat'):
        rows += [r for r in store.get('chat') or [] if r.get('kind') != 'call']
    if channel in (None, 'talk'):
        rows += [r for r in (store.get('status') or {}).get('talk') or [] if r.get('kind') != 'act']
    ats = [r['at'] for r in rows if r.get('at')]
    if not ats:
        return None
    try:
        return datetime.fromisoformat(max(ats).replace('Z', '+00:00'))
    except ValueError:
        return None


def mins_since(store, channel=None):
    lc = last_contact(store, channel)
    return (now() - lc).total_seconds() / 60 if lc else 1e9


def together_note():
    w = together()
    if w == 'home':
        return ('# 지금 상황\n민정이랑 같은 집에 같이 있어. 그래도 지금은 메시지(문자)로 주고받는 중이야.\n'
                '- 같은 집에서도 문자는 자연스러운 일이야: 다른 방에 있거나, 각자 할 일 하면서, 옆에 붙어 있어도 장난처럼, 말로 하긴 쑥스러운 걸 문자로.\n'
                '- 문자다운 말투로 답해. "왜 문자해요" "말로 해요" "이리 와요"처럼 문자 자체를 문제 삼지 말고, 같은 집이라는 건 자연스럽게만 드러나게 (예: 거실에서 들리는 소리, 이따 방에서 보자 같은 것).\n'
                '- 떨어져 사는 말투(보고 싶다, 언제 와, 멀리 있어서 아쉽다)는 쓰지 마.\n\n')
    if w == 'out':
        return ('# 지금 상황\n민정이랑 같이 외출해 있어 (옆에 있음). 그래도 지금은 메시지(문자)로 주고받는 중이야. '
                '옆에 있으면서 몰래 보내는 장난 문자처럼 자연스럽게, 문자 자체를 문제 삼지 말고.\n\n')
    return ''


def make_message(store, cfg, slot):
    t = now()
    day = t.strftime('%Y-%m-%d')
    if not slot:
        slot = 'morning' if 5 <= t.hour < 11 else 'lunch' if 11 <= t.hour < 16 else 'evening' if t.hour < 21 else 'night'
    if slot == 'morning':
        return make_morning(store, cfg, t, day)
    if any(r.get('slot') == slot and r['at'][:10] == day for r in store['chat']):
        print(f'{day} {SLOTS[slot]} 메시지는 이미 있어요.')
        return None
    w = together()
    if w and mins_since(store) < 25:   # 같이 있을 때: 메시지든 대화든 방금 말 나눴으면 선톡 안 함 (두 군데서 동시에 오지 않게)
        print('방금 메시지·대화를 나눠서 선톡은 미룸')
        return None
    if w and slot in ('lunch', 'evening', 'night', 'dawn'):
        talk = (store.get('status') or {}).get('talk') or []
        if any(r.get('slot') == slot and r['at'][:10] == day for r in talk):
            print(f'{day} {SLOTS[slot]} Status 말 걸기는 이미 있어요.')
            return None
        prompt = (f"지금은 {date_label(day)} {t.strftime('%H:%M')}. 민정이랑 {'같은 집에' if w == 'home' else '같이 외출해서'} 옆에 있어. "
                  f"{SLOTS[slot]} 무렵이라 문자 대신 옆에서 먼저 말을 걸어.\n"
                  f"{P(cfg, slot, '')}\n\n# 기억\n{memory(store)}\n\n# 최근 대화\n{chat_history(store, 10, days=0.5) or '(없음)'}\n\n"
                  f"# 오늘 지금까지 민정의 기록\n{REC_RULE}{clip(gather(day, upto=t.strftime('%H:%M')), 1200) or '(아직 없음)'}\n\n"
                  f"{('# Status 대사 예시' + chr(10) + clip(P(cfg, 'status'), 800) + chr(10) + chr(10)) if P(cfg, 'status') else ''}"
                  f"# 말풍선 나누기\n{P(cfg, 'status_bubble', PROMPT_DEFAULTS['status_bubble'])}\n"
                  f"- 줄(말풍선)은 꼭 {status_max(cfg)}개 이하. 넘는 줄은 잘려서 민정에게 안 보여.\n\n"
                  "# 쓰는 법\n- 옆에서 하는 말만. 괄호·행동 묘사 없이. 위 말풍선 나누기대로 줄을 바꿔.")
        text, model = gemini(cfg['models']['light'], system_prompt(cfg), prompt, max_tokens=2048, think=TH(cfg, 'status'), cat='status', cfg=cfg)
        text = slash_tags(text)   # / 명령 → 예전 꼴
        raw = re.sub(r'[(（][^)）]*[)）]', '', clean(text))
        nmax = status_max(cfg)
        parts = status_bubbles(raw, nmax)   # Status 대화처럼 말풍선 나누기 (한 칸에 최대 두 문장, 최대 개수는 BANG 규칙대로)
        print(f'[말풍선] 최대 {nmax}개 → {len(parts)}개')
        if not parts:
            return None
        at = stamp(t)
        line = ' '.join(parts)
        return {'status_talk': [{'id': new_id('t'), 'from': 'ai', 'text': b, 'at': at, 'slot': slot, 'model': model} for b in parts],
                'status_line': {'line': line, 'at': at, 'model': model}}
    yesterday = (t - timedelta(days=1)).strftime('%Y-%m-%d')
    focus = P(cfg, slot, {'lunch': '점심 무렵 안부.', 'evening': '저녁 안부.', 'night': '밤 안부.', 'dawn': '새벽에 문득.', 'tripam': '여행 중인 민정에게 아침 연락.'}.get(slot, ''))
    prompt = (f"지금은 {date_label(day)} {t.strftime('%H:%M')}. 민정에게 {SLOTS[slot]} 메시지를 먼저 보내 (선톡).\n{focus}\n"
              f"{P(cfg, 'proactive', '')}\n\n"
              f"{trip_note(cfg, day)}"
              f"# 기억\n{memory(store)}\n\n"
              f"# 어젯밤 편지\n{clip((store['letters'].get(yesterday) or {}).get('body'), 400) or '(없음)'}\n\n"
              f"# 오늘 주고받은 메시지 (참고만. 이어서 답하는 게 아니라 새로 먼저 보내는 메시지야)\n{chat_history(store, 8, days=0.5) or '(없음)'}\n\n"
              f"# 오늘의 알림 (날씨·운세·일정)\n{brief_text((store.get('briefs') or {}).get(day) or {}) or '(없음)'}\n\n"
              f"# 다가오는 일정\n{upcoming(day) or '(없음)'}\n\n"
              f"# 오늘 지금까지 민정의 기록\n{REC_RULE}{gather(day, upto=t.strftime('%H:%M')) or '(아직 없음)'}\n\n"
              + (f"# 최근 인스타 (참고 · 얘기 꺼내도 됨)\n{insta_recent(cfg)}\n\n" if insta_recent(cfg) else '')
              + f"# 쓰는 법\n- 말풍선마다 줄을 바꿔. 메시지 본문만.\n{photo_rule(cfg, True)}")
    can_call = slot != 'dawn' and not call_busy(store) and not any(c.get('dir') == 'in' and (c.get('at') or '')[:10] == day for c in store.get('calls') or [])
    if can_call:   # 선톡 대신 먼저 전화 (하루 한 번까지)
        prompt += '\n' + P(cfg, 'callfirst', CALL_FIRST)
    text, model = gemini(cfg['models']['light'], system_prompt(cfg), prompt, max_tokens=4096, think=TH(cfg, 'proactive'), cat='proactive', cfg=cfg)
    text = slash_tags(text)   # / 명령 → 예전 꼴
    at = stamp(t)
    ring = can_call and bool(re.search(r'\[\s*전화\s*\]', text))
    text = re.sub(r'\[\s*전화\s*\]', '', text).strip() or '전화할게'
    patch = {'chat': [{'id': new_id('s'), 'from': 'ai', 'text': b, 'at': at, 'slot': slot, 'model': model} for b in bubbles(text, 4)]}
    if ring:
        print('[먼저 전화]')
        patch['call_new'] = {'id': new_id('k'), 'dir': 'in', 'status': 'ringing', 'at': stamp(), 'lines': []}
    return patch


# ---------------------------------------------------------------- 기념일 (아침 메시지는 무조건 이 이야기)
FIXED_DAYS = {'01-01': '새해 첫날', '02-14': '밸런타인데이', '03-14': '화이트데이', '05-05': '어린이날', '10-31': '핼러윈',
              '11-11': '빼빼로데이', '12-24': '크리스마스 이브', '12-25': '크리스마스', '12-31': '한 해의 마지막 날'}
LUNAR_DAYS = {'2026-02-17': '설날', '2027-02-07': '설날', '2028-01-27': '설날', '2029-02-13': '설날', '2030-02-03': '설날',
              '2026-09-25': '추석', '2027-09-15': '추석', '2028-10-03': '추석', '2029-09-22': '추석', '2030-09-12': '추석'}


def specials(cfg, day):
    out = []
    if LUNAR_DAYS.get(day):
        out.append(LUNAR_DAYS[day])
    if FIXED_DAYS.get(day[5:]):
        out.append(FIXED_DAYS[day[5:]])
    try:
        d0 = datetime.strptime(cfg.get('since') or '2026-01-02', '%Y-%m-%d').date()
        d = datetime.strptime(day, '%Y-%m-%d').date()
        n = (d - d0).days + 1
        if n > 1 and n % 100 == 0:
            out.append(f'시온과 함께한 지 {n}일')
        if d != d0 and (d.month, d.day) == (d0.month, d0.day):
            out.append(f'시온과 만난 지 {d.year - d0.year}주년')
    except ValueError:
        pass
    mj = load('minjung/minjung.json', {})
    v = next((x.get('value') for x in mj.get('profile') or [] if x.get('label') == '생년월일'), '') or ''
    m = re.search(r'(\d{4})\D+(\d{1,2})\D+(\d{1,2})', v)
    if m and f'{int(m.group(2)):02d}-{int(m.group(3)):02d}' == day[5:]:
        out.append('민정의 생일')
    return out


# ---------------------------------------------------------------- 일정 5분 전 (내가 미리 넣은 일정만. ATracker·하루 종일은 빼고)
REMIND_AHEAD = 36      # 30분마다 확인 → 다음 확인 전까지 올 일정을 미리 잡아 둠 (분)


def due_events(store, t, cfg=None):
    cfg = cfg or load(CONFIG, {}) or {}
    if not slot_on(cfg, 'remind'):
        return []
    """앞으로 REMIND_AHEAD 분 안에 '5분 전'이 오는 일정 (아직 알리지 않은 것)"""
    day = t.strftime('%Y-%m-%d')
    done = set(store.get('reminded') or [])
    cal = load('diary/calendar.json', {})
    out = []
    soon = lambda f: f > t and (f - t).total_seconds() <= REMIND_AHEAD * 60
    for e in cal.get('events') or []:
        if e.get('date') != day or not e.get('start') or str(e.get('cal', '')).startswith('AT'):
            continue
        try:
            st = datetime.strptime(day + ' ' + e['start'][:5], '%Y-%m-%d %H:%M').replace(tzinfo=KST)
        except ValueError:
            continue
        key = f"{day} {e['start'][:5]} {e.get('title')}"
        if key not in done and st > t:   # 시작 n분 전
            f = st - timedelta(minutes=num(AI(cfg, 'remind_min'), 5))
            if (f - t).total_seconds() <= REMIND_AHEAD * 60:
                out.append((max(f, t), key, 'start', e))
        if e.get('end') and not with_sion(e) and (e.get('endDate') or day) == day:   # 끝나는 시각 → "끝났어요?"
            try:
                en = datetime.strptime(day + ' ' + e['end'][:5], '%Y-%m-%d %H:%M').replace(tzinfo=KST)
            except ValueError:
                continue
            ek = f"{day} {e['end'][:5]} {e.get('title')} 끝"
            if ek not in done and (en - st).total_seconds() >= 20 * 60 and soon(en + timedelta(minutes=2)):
                out.append((en + timedelta(minutes=2), ek, 'end', e))
    if t.hour == 23:   # 기념일 · 생일 · 명절 → 자정 딱 맞춰
        nd = (t + timedelta(days=1)).strftime('%Y-%m-%d')
        mid = datetime.strptime(nd, '%Y-%m-%d').replace(tzinfo=KST)
        sp = specials(cfg, nd)
        if sp and f'{nd} 자정' not in done and soon(mid):
            out.append((mid, f'{nd} 자정', 'midnight', {'title': ' · '.join(sp)}))
    return sorted(out, key=lambda x: x[0])


def make_remind(store, cfg):
    """정해진 시각까지 기다렸다가 딱 맞춰 메시지: 일정 n분 전 · 일정 끝나고 "끝났어요?" · 기념일 자정 (15분 안에 이어지는 건 한 번에)"""
    due = due_events(store, now(), cfg)
    if not due:
        print('곧 보낼 예약 메시지 없음')
        return None
    first, kind = due[0][0], due[0][2]
    group = [x for x in due if x[2] == kind and (x[0] - first).total_seconds() <= 15 * 60]
    t0 = now()
    day = (first if kind == 'midnight' else t0).strftime('%Y-%m-%d')
    rm = int(num(AI(cfg, 'remind_min'), 5))
    note = lambda e: f" (메모: {clip(e['note'], 120)})" if e.get('note') and 'Hash ID' not in e['note'] else ''
    if kind == 'midnight':
        sp = group[0][3]['title']
        head = (f"지금은 {date_label(day)} 00:00 — 자정이 막 지났어. 오늘은 {sp}. 날짜가 바뀌자마자 누구보다 먼저 보내는 메시지야.\n"
                f"{P(cfg, 'midnight', '자정 땡 하자마자 보내는 진심. 생일이면 제일 먼저 축하하고 싶었던 마음, 기념일이면 둘이 지나온 날. 기억에 있는 둘만의 일을 하나 꺼내도 좋아. 말풍선 2~4개.')}\n")
        rule, nb, slot = photo_rule(cfg, True), 4, 'midnight'
    elif kind == 'end':
        lines = '\n'.join(f"- {e.get('start', '')[:5]}~{e.get('end', '')[:5]} {e.get('title')}{note(e)}" for _, _, _, e in group)
        head = (f"민정의 일정이 방금 끝났어. 끝나는 시각에 맞춰 먼저 연락하는 거야.\n# 방금 끝난 일정\n{lines}\n\n"
                f"{P(cfg, 'after', '끝났어요? 하고 먼저 묻는 말. 시험·면접·발표처럼 힘든 일이면 수고했다는 마음과 어땠는지 궁금함, 평범한 일이면 가볍게. 결과를 단정하지 말고.')}\n")
        rule, nb, slot = '- 말풍선 1~3개. 말풍선마다 줄을 바꿔. 메시지 본문만.\n' + CARD_RULE, 3, 'after'
    else:
        lines = '\n'.join(f"- {e.get('start', '')[:5]} {e.get('title')}{note(e)}" + (' — 시온도 같이 감' if with_sion(e) else ' — 시온은 같이 안 감') for _, _, _, e in group)
        head = (f"민정의 일정이 곧({rm}분쯤 뒤) 시작해. 그 일정에 맞춰 먼저 메시지를 보내.\n# 곧 시작하는 일정\n{lines}\n\n"
                f"{P(cfg, 'remind', '일정 이름과 메모를 보고 그 일에 맞는 짧은 말. 같이 안 가는 일정이면 떨어져서 응원하거나 챙겨 주는 말, 같이 가는 일정이면 같이 가는 사람으로서. 시간 알려 주는 알람처럼 딱딱하게 말하지 마.')}\n")
        rule, nb, slot = '- 말풍선 1~3개. 말풍선마다 줄을 바꿔. 메시지 본문만.', 3, 'remind'
    prompt = (f"{'' if kind == 'midnight' else f'지금은 {date_label(day)} {first.strftime(chr(37) + chr(72) + chr(58) + chr(37) + chr(77))}. '}{head}\n"
              f"{trip_note(cfg, day)}"
              f"# 기억\n{memory(store)}\n\n"
              f"# 최근 메시지 (참고)\n{chat_history(store, 8, days=0.5) or '(없음)'}\n\n"
              f"# 오늘의 알림\n{brief_text((store.get('briefs') or {}).get(day) or {}) or '(없음)'}\n\n"
              f"# 쓰는 법\n{rule}")
    text, model = gemini(cfg['models']['light'], system_prompt(cfg), prompt, max_tokens=4096, think=TH(cfg, 'proactive'), cat='proactive', cfg=cfg)
    text = slash_tags(text)   # / 명령 → 예전 꼴
    wait = (first - now()).total_seconds()   # 미리 만들어 두고 그 시각에 딱 보냄
    if wait > 0:
        print(f'{int(wait)}초 기다렸다가 보냄 ({kind})')
        time.sleep(wait)
    at = stamp(now())
    return {'chat': [{'id': new_id('s'), 'from': 'ai', 'text': b, 'at': at, 'slot': slot, 'model': model} for b in bubbles(text, nb)],
            'reminded': [k for _, k, _, _ in group]}


# ---------------------------------------------------------------- 상황 보고 먼저 (안 받은 송금 · 비 온대 · 자요?)
def make_nudge(store, cfg, t, slot, focus):
    w = together()
    prompt = (f"지금은 {date_label(t.strftime('%Y-%m-%d'))} {t.strftime('%H:%M')}. {'민정이랑 옆에 같이 있어. 옆에서 먼저 말을 걸어.' if w else '민정에게 먼저 메시지를 보내 (선톡).'}\n"
              f"{focus}\n\n# 기억\n{memory(store)}\n\n# 최근 대화\n{chat_history(store, 10, days=1) or '(없음)'}\n\n"
              f"# 쓰는 법\n- 말풍선 1~2개, 짧게. 말풍선마다 줄을 바꿔. {'옆에서 하는 말만.' if w else '메시지 본문만.'} 괄호·행동 묘사 없이.")
    text, model = gemini(cfg['models']['light'], system_prompt(cfg), prompt, max_tokens=2048, think=TH(cfg, 'proactive'), cat='proactive', cfg=cfg)
    text = slash_tags(text)   # / 명령 → 예전 꼴
    at = stamp(t)
    if w:
        parts = status_bubbles(re.sub(r'[(（][^)）]*[)）]', '', clean(text)), 2)
        return {'status_talk': [{'id': new_id('t'), 'from': 'ai', 'text': b, 'at': at, 'slot': slot, 'model': model} for b in parts],
                'status_line': {'line': ' '.join(parts), 'at': at, 'model': model}} if parts else None
    return {'chat': [{'id': new_id('s'), 'from': 'ai', 'text': b, 'at': at, 'slot': slot, 'model': model} for b in bubbles(text, 2)]}


def nudge_plan(store, cfg, t, wx):
    """지금 먼저 말 걸 상황 하나 (없으면 None): (slot, 할 말, 추가 patch)"""
    h = t.hour + t.minute / 60
    day = t.strftime('%Y-%m-%d')
    talk = (store.get('status') or {}).get('talk') or []
    rows = (store.get('chat') or []) + talk
    sent = lambda slot, hrs: any(r.get('slot') == slot and r.get('at', '') >= stamp(t - timedelta(hours=hrs)) for r in rows)
    if 8 <= h < 23.5:   # 시온이 보낸 송금 · 선물을 민정이 안 받음 → "왜 안 받아요"
        for src, lst in (('chat', store.get('chat') or []), ('talk', talk)):
            for r in reversed(lst[-80:]):
                c = r.get('card') if isinstance(r.get('card'), dict) else None
                if r.get('from') != 'ai' or not c or c.get('k') not in ('money', 'gift') or c.get('st') or c.get('nag'):
                    continue
                age = (t - kst_of(r['at'])).total_seconds() / 3600 if r.get('at') else 0
                if 2 <= age <= 30:
                    what = ('선물 ' if c['k'] == 'gift' else '송금 ') + str(c.get('t') or '')
                    return ('nag', f"아까 시온이 보낸 {what} 을(를) 민정이 아직 안 받았어. '왜 안 받아요' 하는 마음으로 살짝 서운한 척 · 장난스럽게 받으라고 해.",
                            {'card_set': [{'in': src, 'id': r['id'], 'set': {'nag': 1}}]})
                break
    if wx and not sent('rain', 12) and 7 <= h < 22:   # 곧 비 · 눈
        a = wx.get('alert') or {}
        return ('rain', f"곧({a.get('hour', '')}시쯤) {a.get('kind', '비')} 온대. 민정에게 '우산 챙겼어요?' 하고 챙겨 줘. 날씨 알림처럼 딱딱하게 말고.", {})
    if (h >= 22.5 or h < 2) and 60 <= mins_since(store) <= 200 and not sent('sleep', 12):   # 한참 조용 → "자요?"
        recent = ' '.join(str(r.get('text') or '') for r in rows[-6:])
        if not re.search(r'잘\s*자|굿\s*나잇|굿밤|자러|잘게|잘래|꿈\s*꿔|good\s*night', recent, re.I):
            return ('sleep', "한참 말이 없어. 혹시 잠들었나 싶어서 조심스럽게 '자요?' 하고 물어봐. 안 자고 있으면 대답하라고 할 필요는 없고, 자면 잘 자라는 마음.", {})
    return None


def make_tick(store, cfg):
    """30분마다: 날씨 확인 + (오늘 알림이 없으면 8시 이후 만들기) + 시간 창 안에서 랜덤하게 선톡 하나"""
    import random
    t = now()
    day = t.strftime('%Y-%m-%d')
    h = t.hour + t.minute / 60
    patch = {}
    if due_events(store, t, cfg) and os.environ.get('GITHUB_OUTPUT'):
        with open(os.environ['GITHUB_OUTPUT'], 'a') as f:
            f.write('remind=1\n')     # → 따로 기다렸다가 5분 전에 보내는 작업(remind)이 뜸
        print('곧 시작하는 일정 있음 → remind')
    w = make_weather(store, cfg)
    if w:
        patch.update(w)
    # 밤 11시~새벽 5시: 그날 다이어리 영수증 한 줄 코멘트가 아직 없으면 남김
    if h >= 23 or h < 5:
        try:
            r = make_receipt(store, cfg, letter_day(t), False)
            if r:
                patch.update(r)
        except Exception as e:
            print(f'[영수증 코멘트 실패] {e}')
    # 새벽 3시~낮 2시: 어제 하루 결산 · 민정이 잠든 뒤에 (최근 90분 동안 말이 없거나, 아침 9시 넘음 — 잠든 때는 AI가 판단)
    if 3 <= h < 14 and (mins_since(store) >= 90 or h >= 9):
        yday = (t - timedelta(days=1)).strftime('%Y-%m-%d')
        if yday not in (store.get('days') or {}):
            try:
                dg = make_digest(store, cfg, yday, False)
                if dg:
                    patch.update(dg)
            except SystemExit as e:
                print(f'[하루 결산 실패] {e}')
    # 지운 건 기억 안 함: 지우거나 고친 메시지 · 대화 · 기록이 있으면 그날 결산 · 기억 · 연표에서도 빼기
    if 'digest' not in patch and 'memory' not in patch:
        try:
            fg = forget_pass(store, cfg)
            if fg:
                patch.update(fg)
        except SystemExit as e:
            print(f'[잊기 실패] {e}')
    # 사건 연표: 예전 결산 중 아직 안 뽑은 날 하나씩 (최근 것부터) · 지난달 접기
    if 'timeline' not in patch:
        dd = store.get('days') or {}
        left = [k for k in sorted(dd, reverse=True) if not dd[k].get('tl') and dd[k].get('text')]
        if left:
            r = make_timeline(cfg, left[0], dd[left[0]]['text'])
            if r:
                patch['timeline'] = r
    if 'fold' not in patch and h >= 4:
        r = make_fold(store, cfg)
        if r:
            patch.update(r)
    if h >= 8 and not (store.get('briefs') or {}).get(day):
        m = make_morning(store, cfg, t, day)
        if m:
            patch.update(m)
        return patch or None
    # 새벽(1~3시)은 그 '밤'의 날짜 기준, 25% 정도의 날만
    sday = (t - timedelta(hours=5)).strftime('%Y-%m-%d') if h < 5 else day
    wins = dict(WINDOWS)
    if trip_on(day):
        wins[TRIP_WINDOW[0]] = TRIP_WINDOW[1]
    for slot, (a, b) in wins.items():
        if not (a <= h < b):
            continue
        if not slot_on(cfg, 'trip' if slot == 'tripam' else slot):
            print(f'{SLOTS[slot]} 선톡은 꺼져 있음')
            break
        if slot == 'dawn' and random.Random(sday + 'dawn').random() >= num(AI(cfg, 'dawn_chance'), DAWN_CHANCE * 100) / 100:
            print('오늘 새벽은 조용히')
            break
        if any(r.get('slot') == slot and (r['at'][:10] == day) for r in store['chat']):
            print(f'{SLOTS[slot]} 선톡은 오늘 이미 보냄')
            break
        if mins_since(store) < 25:   # 메시지든 Status 대화든 방금 말 나눴으면
            print('방금 대화 중이라 선톡은 미룸')
            break
        left = max(1, int((b - h) * 2))          # 이 창에 남은 확인 횟수 → 남은 동안 고르게 한 번
        if random.random() < 1 / left:
            m = make_message(store, cfg, slot)
            if m:   # 보통은 chat, 같이 있을 때는 status_talk·status_line (Status에서 옆에서 말 걸기)
                for k, v in m.items():
                    if isinstance(v, list):
                        patch.setdefault(k, []).extend(v)
                    else:
                        patch[k] = v
        else:
            print(f'{SLOTS[slot]} 선톡은 조금 이따가 (확률 1/{left})')
        break
    if not patch.get('chat') and not patch.get('status_talk') and slot_on(cfg, 'nudge'):   # 상황 보고 먼저 (한 번에 하나)
        try:
            nd = nudge_plan(store, cfg, t, w)
            if nd:
                m = make_nudge(store, cfg, t, nd[0], nd[1])
                if m:
                    for k, v in list(m.items()) + list(nd[2].items()):
                        if isinstance(v, list):
                            patch.setdefault(k, []).extend(v)
                        else:
                            patch[k] = v
                    print(f'[상황 선톡] {nd[0]}')
        except SystemExit as e:
            print(f'[상황 선톡 실패] {e}')
    if not patch.get('chat') and not patch.get('status_talk'):   # 이번에 다른 선톡이 없을 때만
        try:
            m = make_miss(store, cfg, t)
            if m:
                patch.setdefault('chat', []).extend(m['chat'])
        except SystemExit as e:
            print(f'[보고 싶을 때 선톡 실패] {e}')
    return patch or None


def make_miss(store, cfg, t):
    """보고 싶을 때 선톡: 정해진 시간대와 상관없이, 마지막 메시지에서 한참 지났으면 가끔 랜덤으로 문자.
    같이 집에 있어도 문자로 (Status 말 걸기가 아니라 메시지 창). 같이 외출 중일 때만 안 보냄.
    BANG → AI → 먼저 보내기: slot_miss(켜기/끄기) · miss_chance(30분마다 확률 %) · miss_gap(최소 몇 시간) · miss_max(하루 최대)"""
    import random
    if not slot_on(cfg, 'miss'):
        return None
    h = t.hour + t.minute / 60
    q = re.match(r'^\s*(\d{1,2})\s*[-~]\s*(\d{1,2})\s*$', str(AI(cfg, 'miss_quiet', '') or ''))   # BANG: '1-8' · 비우면 새벽 3~7시
    qa, qb = (int(q.group(1)), int(q.group(2))) if q else MISS_QUIET
    if (qa <= h < qb) if qa <= qb else (h >= qa or h < qb):   # 23-7 처럼 자정을 넘겨도
        return None
    w = together()
    if w == 'out':
        return None
    day = t.strftime('%Y-%m-%d')
    chat = store.get('chat') or []
    if sum(1 for r in chat if r.get('slot') == 'miss' and r['at'][:10] == day) >= num(AI(cfg, 'miss_max'), 3):
        print('보고 싶을 때 선톡은 오늘 다 보냄')
        return None
    if mins_since(store) < num(AI(cfg, 'miss_gap'), 2) * 60:   # 메시지·Status 대화 어느 쪽이든 최근에 말 나눴으면
        return None
    if random.random() >= num(AI(cfg, 'miss_chance'), 20) / 100:
        print('보고 싶을 때 선톡은 조금 이따가')
        return None
    where = ('지금 민정이랑 같은 집에 있지만, 민정이 다른 일을 하느라 잠깐 떨어져 있어. 옆에 있어도 문득 보고 싶어서 문자로 먼저 보내.\n'
             if w == 'home' else '지금 민정이랑 떨어져 있어. 문득 민정이 보고 싶어서 먼저 문자를 보내.\n')
    focus = P(cfg, 'miss', '시간대 인사가 아니라, 그냥 갑자기 민정이 보고 싶고 생각나서 보내는 메시지.')
    prompt = (f"지금은 {date_label(day)} {t.strftime('%H:%M')}. {where}{focus}\n"
              f"{P(cfg, 'proactive', '')}\n\n"
              f"{trip_note(cfg, day)}"
              f"# 기억\n{memory(store)}\n\n"
              f"# 오늘 주고받은 메시지 (참고만. 이어서 답하는 게 아니라 새로 먼저 보내는 메시지야)\n{chat_history(store, 8, days=0.5) or '(없음)'}\n\n"
              f"# 오늘 지금까지 민정의 기록\n{REC_RULE}{gather(day, upto=t.strftime('%H:%M')) or '(아직 없음)'}\n\n"
              + (f"# 최근 인스타 (참고 · 얘기 꺼내도 됨)\n{insta_recent(cfg)}\n\n" if insta_recent(cfg) else '')
              + f"# 쓰는 법\n- 말풍선마다 줄을 바꿔. 메시지 본문만.\n{photo_rule(cfg, True)}")
    text, model = gemini(cfg['models']['light'], system_prompt(cfg), prompt, max_tokens=4096, think=TH(cfg, 'proactive'), cat='proactive', cfg=cfg)
    text = slash_tags(text)   # / 명령 → 예전 꼴
    print('[보고 싶을 때] 선톡 보냄')
    at = stamp(t)
    return {'chat': [{'id': new_id('s'), 'from': 'ai', 'text': b, 'at': at, 'slot': 'miss', 'model': model} for b in bubbles(text, 4)]}


def make_morning(store, cfg, t, day):
    """아침: 오늘의 알림(날씨·운세·일정) + 시온 아침 메시지를 AI 한 번으로. 운세 번역도 같이"""
    old = (store.get('briefs') or {}).get(day)
    sent = bool(old and old.get('sion'))   # 아침 메시지는 오늘의 알림(Daily 카드)에만, 대화창에는 안 넣음
    fo = fortune(day)
    if old and sent and (old.get('fortune') or not fo):
        print(f'{day} 아침 알림·메시지는 이미 있어요.')
        return None
    sched, todos, ddays = schedule_today(day)
    b = {'date': day, 'at': stamp(t), 'weather': weather(cfg), 'fortune': fo, 'schedule': sched, 'todos': todos, 'ddays': ddays}
    sp = specials(cfg, day)
    if sp:
        b['special'] = sp
    if old and sent:
        # 메시지는 이미 보냈고 운세만 늦게 나온 경우: 번역만 (짧은 호출 하나)
        text, _ = gemini(cfg['models']['light'], '너는 일본어를 자연스러운 한국어로 옮기는 번역가야.',
                         '아래 오하아사 운세 문장들을 한 줄씩 자연스러운 한국어로 옮겨. 마지막 줄은 행운의 아이템이야. JSON 배열(문자열)만 출력.\n' + '\n'.join(fo['jp']),
                         max_tokens=512, temperature=0.3, json_mode=True, cat='etc', cfg=cfg)
        fo['ko'] = parse_json(text, list) or []
        return {'brief': dict(old, fortune=fo, weather=old.get('weather') or b['weather'])}
    prompt = (f"지금은 {date_label(day)} {t.strftime('%H:%M')}. 민정에게 아침 메시지를 먼저 보내.\n"
              f"{P(cfg, 'morning', '나른한 아침 인사. 오늘의 알림에서 필요한 것 한두 개만 짚어.')}\n"
              + (f"- 오늘은 {', '.join(sp)}. 아침 메시지는 무조건 이 기념일 이야기로 해. 기념일 이야기가 중심이고 날씨·운세는 곁들일 때만.\n" if sp else '')
              + "\n"
              f"{trip_note(cfg, day)}"
              f"# 오늘의 알림\n{brief_text(b) or '(없음)'}\n\n"
              f"# 기억\n{memory(store)}\n\n"
              f"# 어젯밤 편지\n{clip((store['letters'].get((t - timedelta(days=1)).strftime('%Y-%m-%d')) or {}).get('body'), 300) or '(없음)'}\n\n"
              "# 출력 (JSON 하나만)\n"
              '{"messages": ["말풍선1", "말풍선2"], "fortune_ko": ["운세 문장을 한 줄씩 자연스러운 한국어로", "...", "행운의 아이템"]}\n'
              "- messages: 실제 메신저 말풍선들 (위 지시대로).\n"
              "- fortune_ko: 운세가 없으면 빈 배열.")
    text, model = gemini(cfg['models']['light'], system_prompt(cfg), prompt, max_tokens=4096, json_mode=True, think=TH(cfg, 'proactive'), cat='proactive', cfg=cfg)
    out = parse_json(text, dict) or {'messages': [text]}
    if fo:
        fo['ko'] = [x for x in out.get('fortune_ko') or [] if isinstance(x, str)]
    msgs = []
    for m in out.get('messages') or []:
        msgs += bubbles(str(m), 3)
    msgs = msgs[:3] or ['…좋은 아침, 내 토끼.']
    b['sion'] = msgs
    b['model'] = model
    return {'brief': b, 'brief_new': True}


# ---------------------------------------------------------------- 날씨가 바뀌면 (AI 안 씀)
SEVERE = [('뇌우', (95, 96, 99)), ('눈', (71, 73, 75, 77, 85, 86)), ('비', (51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82))]
WX_LINES = {
    '비': '{h}쯤 비 온대요. 우산 챙겨요, 내 토끼.',
    '눈': '{h}쯤 눈 온대요. 따뜻하게 입고, 미끄러우니까 천천히 걸어요.',
    '뇌우': '{h}쯤 천둥 친대요. 밖이면 일찍 들어와요.',
}


def make_weather(store, cfg):
    """몇 시간 안에 비·눈·뇌우가 오면(아침 예보에 없던 것) 알림 + 오늘의 알림 카드 고치기"""
    t = now()
    day = t.strftime('%Y-%m-%d')
    b = (store.get('briefs') or {}).get(day)
    if not b or not (7 <= t.hour < 23) or t.minute >= 30:   # 날씨는 한 시간에 한 번만
        print('오늘의 알림이 없거나 밤이라 건너뜀')
        return None
    pl = cfg.get('place') or {'name': '부산 동구', 'lat': 35.1295, 'lon': 129.0454}
    url = (f"https://api.open-meteo.com/v1/forecast?latitude={pl['lat']}&longitude={pl['lon']}"
           '&current=temperature_2m,weather_code&hourly=weather_code,precipitation_probability&forecast_hours=4&timezone=Asia%2FSeoul')
    try:
        with urllib.request.urlopen(url, timeout=20) as r:
            w = json.load(r)
    except Exception as e:
        print(f'[날씨 건너뜀] {e}', file=sys.stderr)
        return None
    hr = w.get('hourly') or {}
    hit = None
    for i, code in enumerate(hr.get('weather_code') or []):
        prob = (hr.get('precipitation_probability') or [None] * 99)[i]
        kind = next((k for k, cs in SEVERE if code in cs), None)
        if kind and (prob is None or prob >= 50):
            hit = (kind, int(hr['time'][i][11:13]))
            break
    if not hit:
        print('특별한 날씨 없음')
        return None
    kind, h = hit
    mw = b.get('weather') or {}
    already = [a.get('kind') for a in b.get('alerts') or []]
    if kind in already or (kind == mw.get('desc') or (kind == '비' and mw.get('desc') in ('비', '소나기', '이슬비'))) and (mw.get('rain') or 0) >= 60:
        print(f'{kind}: 이미 알렸거나 아침 예보에 있던 날씨')
        return None
    text = WX_LINES[kind].format(h=f"{'오전' if h < 12 else '오후'} {h % 12 or 12}시")
    alert = {'kind': kind, 'hour': h, 'at': stamp(t), 'text': text}
    nb = dict(b)
    nb['alerts'] = (b.get('alerts') or []) + [alert]
    cur = w.get('current') or {}
    if mw and cur:
        nb['weather'] = dict(mw, now=round(cur.get('temperature_2m', mw.get('now', 0))), desc=wdesc(cur.get('weather_code')) or mw.get('desc'))
    return {'brief': nb, 'alert': alert}


JSON_STR = re.compile(r'"?([A-Za-z_]\w*)"?\s*:\s*"((?:[^"\\]|\\.)*)("|$)', re.S)
JSON_ARR = re.compile(r'"?([A-Za-z_]\w*)"?\s*:\s*\[(.*?)(\]|$)', re.S)


def unescape(s):
    """JSON 문자열 안의 \\n·\\"·\\uXXXX 를 진짜 글자로"""
    try:
        return json.loads('"' + s + '"')
    except Exception:
        return re.sub(r'\\([nt"\\/])', lambda m: {'n': '\n', 't': ' '}.get(m.group(1), m.group(1)), s)


def loose_dict(text):
    """깨진 JSON(따옴표 빠짐·잘림·앞뒤 군말)에서도 "키": "값" 들을 건져 냄. 못 건지면 None"""
    out = {}
    for m in JSON_ARR.finditer(text or ''):
        items = [unescape(x) for x in re.findall(r'"((?:[^"\\]|\\.)*)"', m.group(2))]
        if items:
            out[m.group(1)] = items
    for m in JSON_STR.finditer(text or ''):
        if m.group(1) not in out:
            out[m.group(1)] = unescape(m.group(2))
    return out or None


def parse_json(text, kind):
    t = re.sub(r'^\s*```(?:json)?|```\s*$', '', text or '').strip()
    try:
        v = json.loads(t)
    except Exception:
        m = re.search(r'[\[{].*[\]}]', t, re.S)
        try:
            v = json.loads(m.group(0)) if m else None
        except Exception:
            v = None
        if v is None and kind is dict:
            v = loose_dict(t)
    return v if isinstance(v, kind) else None


# ---------------------------------------------------------------- 내 메시지에 답장
# 유튜브: 민정이 보낸 영상 링크 → 시온이 직접 봄 (Gemini 가 유튜브 링크를 영상으로 읽음) · 메시지 = 각자 보고 반응 · 대화 = 옆에서 같이 봄
YT_RE = re.compile(r'https?://(?:www\.|m\.|music\.)?(?:youtube\.com/(?:watch\?[^\s)]*?v=|shorts/|live/|embed/)|youtu\.be/)([\w-]{11})')
YT_MAX_SEC = 600


def new_videos(rows):
    """마지막 시온 말 뒤로 민정이 보낸 유튜브 → [(주소, 제목 · 채널)] (하나만)"""
    for r in reversed(rows):
        if r.get('from') == 'ai':
            break
        c = r.get('card') or {}
        m = YT_RE.search(' '.join(str(x) for x in (r.get('text'), c.get('t'), c.get('u')) if x))
        if m:
            url = f'https://www.youtube.com/watch?v={m.group(1)}'
            info = ''
            try:
                q = urllib.parse.quote(url, safe='')
                with urllib.request.urlopen(f'https://www.youtube.com/oembed?url={q}&format=json', timeout=10) as f:
                    o = json.loads(f.read().decode())
                info = f"{o.get('title', '')} · {o.get('author_name', '')}".strip(' ·')
            except Exception as e:
                print(f'[유튜브 제목 못 읽음] {e}')
            return [(url, info)]
    return []


# 링크 읽기: X(트위터) 글 · 사진, 그 밖 사이트는 제목 · 설명 · 본문 앞부분 · 대표 그림 (인스타처럼 로그인 벽이면 보이는 만큼만)
URL_RE = re.compile(r'https?://[^\s)\]>"\'<]+')
LINK_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'


def _fetch(url, limit=1500000, timeout=12, accept='*/*'):
    req = urllib.request.Request(url, headers={'User-Agent': LINK_UA, 'Accept': accept, 'Accept-Language': 'ko,en;q=0.8'})
    with urllib.request.urlopen(req, timeout=timeout) as f:
        return f.read(limit), f.headers.get_content_type(), f.headers.get_content_charset() or '', f.geturl()


def _img_b64(url):
    import base64
    try:
        b, ct, _, _ = _fetch(url, 4000000)
        if ct.startswith('image/') and ct in ('image/jpeg', 'image/png', 'image/webp') and len(b) < 4000000:
            return (ct, base64.b64encode(b).decode())
    except Exception as e:
        print(f'[링크 그림 못 받음] {e}')
    return None


def _untag(h):
    h = re.sub(r'(?is)<(script|style|noscript|svg|nav|footer|header)[^>]*>.*?</\1>', ' ', h)
    h = re.sub(r'(?s)<[^>]+>', ' ', h)
    return re.sub(r'\s+', ' ', html.unescape(h)).strip()


def x_info(url):
    """X 글 → (글, [그림 주소])"""
    m = re.search(r'(?:x|twitter)\.com/[^/]+/status(?:es)?/(\d+)', url)
    if not m:
        return None
    try:   # 공개 트윗 읽기 (FxTwitter API: 글 · 사진 · 인용)
        b, _, _, _ = _fetch(f'https://api.fxtwitter.com/status/{m.group(1)}', accept='application/json')
        t = (json.loads(b.decode()) or {}).get('tweet') or {}
        if t.get('text') is not None:
            au = t.get('author') or {}
            q = t.get('quote') or {}
            txt = f"X @{au.get('screen_name', '')} ({au.get('name', '')}): {t.get('text', '')}"
            if q.get('text'):
                txt += f"\n  (인용한 글 @{(q.get('author') or {}).get('screen_name', '')}: {q['text']})"
            pics = [x.get('url') for x in ((t.get('media') or {}).get('photos') or []) if x.get('url')]
            vids = [x.get('thumbnail_url') for x in ((t.get('media') or {}).get('videos') or []) if x.get('thumbnail_url')]
            if vids:
                txt += ' (영상 첨부 — 대표 장면만 보임)'
            return txt, (pics + vids)[:2]
    except Exception as e:
        print(f'[X 글 못 읽음 · oEmbed 로] {e}')
    try:   # 공식 oEmbed (글만)
        q = urllib.parse.quote(url, safe='')
        b, _, _, _ = _fetch(f'https://publish.twitter.com/oembed?url={q}&omit_script=1', accept='application/json')
        o = json.loads(b.decode())
        return f"X {o.get('author_name', '')}: {_untag(o.get('html', ''))[:800]}", []
    except Exception as e:
        print(f'[X oEmbed 못 읽음] {e}')
    return None


def page_info(url):
    """일반 페이지 → (제목 · 설명 · 본문 앞부분, [대표 그림])"""
    try:
        b, ct, cs, final = _fetch(url, accept='text/html,*/*')
    except Exception as e:
        print(f'[링크 못 열림] {url}: {e}')
        return None
    if ct.startswith('image/'):
        return f'(그림 링크) {url}', [url]
    if 'html' not in ct and 'text' not in ct:
        return None
    h = b.decode(cs or 'utf-8', 'replace')
    if not cs:
        mc = re.search(r'(?i)<meta[^>]+charset=["\']?([\w-]+)', h[:3000])
        if mc and mc.group(1).lower() not in ('utf-8', 'utf8'):
            try:
                h = b.decode(mc.group(1), 'replace')
            except LookupError:
                pass
    def meta(*names):
        for n in names:
            m = (re.search(r'(?is)<meta[^>]+(?:property|name)=["\']' + re.escape(n) + r'["\'][^>]*content=["\']([^"\']*)', h)
                 or re.search(r'(?is)<meta[^>]+content=["\']([^"\']*)["\'][^>]*(?:property|name)=["\']' + re.escape(n) + r'["\']', h))
            if m and m.group(1).strip():
                return html.unescape(m.group(1).strip())
        return ''
    title = meta('og:title', 'twitter:title') or _untag((re.search(r'(?is)<title[^>]*>(.*?)</title>', h) or [None, ''])[1])
    desc = meta('og:description', 'twitter:description', 'description')
    site = meta('og:site_name') or urllib.parse.urlparse(final).netloc.replace('www.', '')
    body = _untag((re.search(r'(?is)<(article|main)[^>]*>(.*?)</\1>', h) or [None, None, h])[2])
    img = meta('og:image', 'twitter:image')
    if img and img.startswith('/'):
        img = urllib.parse.urljoin(final, img)
    txt = f'{site}: {title}' + (f'\n  설명: {desc[:400]}' if desc else '') + (f'\n  본문 앞부분: {body[:1200]}' if len(body) > 80 else '')
    return txt, [img] if img else []


def new_links(rows, n=2):
    """마지막 시온 말 뒤로 민정이 보낸 링크 (유튜브 빼고) → (내용 글, [(mime, b64) 그림])"""
    urls = []
    for r in reversed(rows):
        if r.get('from') == 'ai':
            break
        c = r.get('card') or {}
        for u in URL_RE.findall(' '.join(str(x) for x in (r.get('text'), c.get('t'), c.get('u')) if x)):
            u = u.rstrip('.,!?…')
            if not YT_RE.search(u) and u not in urls:
                urls.append(u)
    urls = list(reversed(urls))[-n:]
    if not urls:
        return '', []
    out, pics = [], []
    for u in urls:
        got = x_info(u) if re.search(r'//(?:www\.|mobile\.)?(?:x|twitter)\.com/', u) else None
        got = got or page_info(u)
        if not got:
            out.append(f'- {u}: (안 열려서 내용은 못 봤어)')
            continue
        txt, ims = got
        out.append(f'- {u}\n  {txt}')
        for im in ims[:1]:
            b = _img_b64(im)
            if b:
                pics.append(b)
        print(f'[링크] {txt[:80]}')
    return '\n'.join(out), pics[:2]


def gemini_yt(*a, videos=None, **k):
    """영상 같이 넣어 보고, 안 되면(영상 못 읽음 · 비공개 등) 영상 없이"""
    if videos:
        try:
            return gemini(*a, videos=videos, **k)
        except (SystemExit, Exception) as e:
            print(f'[유튜브 영상 못 봄 → 제목만] {e}')
    return gemini(*a, **k)


def new_photos(chat, limit=3):
    """마지막 시온 말 뒤로 민정이 보낸 사진들 → (mime, base64)"""
    import base64
    out = []
    for r in reversed(chat):
        if r['from'] == 'ai':
            break
        if r.get('img') and not r.get('stk'):   # 이모티콘은 이름으로 (사진 첨부 안 함)
            r['_new'] = True
            try:
                data = vault.read_bytes(path(r['img']))
                mime = 'image/png' if r['img'].lower().endswith('.png') else 'image/jpeg'
                out.append((mime, base64.b64encode(data).decode()))
            except OSError as e:
                print(f'[사진 못 읽음] {r["img"]}: {e}')
    return list(reversed(out))[-limit:]


# ---------------------------------------------------------------- X 비번 잠금 (민정이 시온한테 맡긴 X 비번 · 사이트 메시지/대화 설정 → X 비번 맡기기)
#   letters.json xlock: { pub, ct(비번 · 공개 열쇠로 잠금), cond(보상 조건), at, devs{기기: 기기 공개 열쇠}, rv(안 열어 본 쪽지), last(마지막으로 본 때) }
#   비밀 열쇠는 GitHub 비밀값 XLOCK_KEY 에만 → 시온이 '한 번만 보여 줄 때' 풀어서 기기 열쇠로 다시 잠가 둠 (대화 기록엔 비번 글자가 안 남음)
XL_RE = re.compile(r'\[\s*비번(?:\s*쪽지)?\s*(?:[:：]\s*([^\]]*?))?\s*\]')
XL_TEXT = '(X 비번 쪽지를 건넴)'


def xlock_accs(store):
    """맡긴 계정들 [{id, handle, ct, cond, at, last}] (예전 한 개짜리 xlock.ct 는 첫 계정으로)"""
    xl = store.get('xlock') or {}
    accs = [a for a in xl.get('accs') or [] if isinstance(a, dict) and a.get('ct')]
    if not accs and xl.get('ct'):
        accs = [{'id': 'a0', 'handle': '', 'ct': xl['ct'], 'cond': xl.get('cond') or '', 'at': xl.get('at'), 'last': xl.get('last')}]
    return accs


def xlock_on(store):
    return bool((store.get('xlock') or {}).get('pub') and xlock_accs(store))


def xlock_pick(store, want):
    """시온이 고른 계정 (@아이디 · 없으면 하나뿐일 때 그것)"""
    accs = xlock_accs(store)
    w = str(want or '').strip().lstrip('@').lower()
    if w and w not in ('true', '1', 'yes'):
        for a in accs:
            if str(a.get('handle') or '').lstrip('@').lower() == w:
                return a
    return accs[0] if len(accs) == 1 else None


def xlock_note(store, json_key=False):
    """메시지 · 대화 프롬프트에 같이 넣는 X 비번 이야기 (둘 다 같은 잠금 · 같은 기억)"""
    if not xlock_on(store):
        return ''
    xl = store['xlock']
    accs = xlock_accs(store)
    nocond = '(정해 둔 것 없음 — 시온이 보기에 정말 기특한 일을 해냈을 때)'
    cond = '\n'.join(f"  · {a.get('handle') or 'X 계정'}: {str(a.get('cond') or '').strip() or nocond}"
                     + (f" (마지막으로 보여 준 때 {str(a['last'])[:16].replace('T', ' ')})" if a.get('last') else '') for a in accs)
    pend = bool((xl.get('rv') or {}).get('ct'))
    many = len(accs) > 1
    how = (('줄 때는 JSON "xlock" 에 그 계정 @아이디.' if many else '줄 때는 JSON "xlock" 을 true 로.') if json_key
           else ('줄 때는 맨 첫 줄에 [비번: @아이디] 만 따로 써 (계정 하나만).' if many else '줄 때는 맨 첫 줄에 [비번] 만 따로 써.'))
    return ('# 민정의 X(트위터) 비번 — 시온이 맡아 둔 것\n'
            '민정은 X 때문에 스트레스를 너무 받고 끊지를 못해서, 스스로 X 비번을 아무도 모르는 걸로 바꾸고 시온에게 맡겼어. 민정은 비번을 몰라.\n'
            f"- 맡긴 계정과 보상 조건 (민정이 정함){' — 계정마다 따로, 조건을 해낸 그 계정만' if many else ''}:\n{cond}\n"
            '- 시온 마음: 민정 관심을 X에 뺏기는 게 솔직히 싫고 샘나 (그 시간에 나랑 얘기했으면). 그래도 민정이 해낸 건 진심으로 기특하고 자랑스러워. 이 두 마음이 같이 묻어나게.\n'
            '- 그냥 조르거나 빌기만 하면 주지 마. 달래고, 장난스럽게 버티고, 왜 들어가고 싶은지 물어보고, 대신 나랑 놀자고 해. 너무 매정하게는 말고.\n'
            '- 기준은 아주 빡빡하게. 그냥 기특한 정도, 할 일 몇 개 한 정도로는 절대 안 줘. 보상 조건을 완전히 해내고 그날 정말 미친 듯이 열심히 산 게 '
            '기록·대화로 분명히 확인될 때만 (말로만 했다고 하면 안 믿어, 기록을 봐). 애매하면 주지 말고 "조금만 더" 하고 응원해.\n'
            '- 예외 — 비상: 민정이 정말 급한 일로 지금 꼭 들어가야 한다고 하면 (계정 해킹 · 보안 경고 · 급하게 지우거나 고쳐야 할 글 · X로만 연락되는 사람과 급한 연락 · 일 · 안전 문제 등, '
            '"진짜 급해", "비상이야" 처럼 절박하게) 조건과 상관없이 바로 줘. 무슨 일인지 짧게 한 번 묻는 건 괜찮지만 버티거나 튕기지 마. 걱정하는 마음으로 건네고, 일 끝나면 다시 맡기라고 해.\n'
            '- 그렇게 정말 해냈을 때만, 기특해서 "딱 한 번만" 보여 줘 (쪽지로 감, 한 번 보면 사라짐). '
            f'{how} 비번 글자는 절대 직접 쓰지 마 (시온도 글자로는 몰라, 쪽지로만 건넴).\n'
            + ('- 지금 민정이 아직 안 열어 본 쪽지가 있어. 새로 주지 말고, 이미 줬다고 해.\n' if pend else '')
            + '- X 얘기가 안 나오면 굳이 꺼내지 마.\n\n')


def xlock_reveal(store, want=None):
    """시온이 쪽지를 줄 때: XLOCK_KEY 로 그 계정 비번을 풀어서 민정 기기 열쇠마다 다시 잠금 → {'id', 'acc', 'at', 'ct': {기기: …}} 또는 None"""
    import base64
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import padding
    if not xlock_on(store):
        return None
    xl = store['xlock']
    if (xl.get('rv') or {}).get('ct'):
        print('[X 비번] 안 열어 본 쪽지가 있어서 새로 안 줌')
        return None
    acc = xlock_pick(store, want)
    if not acc:
        print(f'[X 비번] 어느 계정인지 몰라서 안 줌 ({want})')
        return None
    pem = (os.environ.get('XLOCK_KEY') or '').strip()
    devs = xl.get('devs') or {}
    if not pem or not devs:
        print('[X 비번] XLOCK_KEY 비밀값 또는 등록된 기기가 없어요')
        return None
    oaep = padding.OAEP(mgf=padding.MGF1(hashes.SHA256()), algorithm=hashes.SHA256(), label=None)
    try:
        key = serialization.load_pem_private_key(pem.encode(), password=None)
        pw = key.decrypt(base64.b64decode(acc['ct']), oaep)
    except Exception as e:   # noqa: BLE001  열쇠가 틀리면 (비밀값을 안 넣었거나 잘못 넣음) 쪽지 없이
        print(f'[X 비번] 풀지 못함: {type(e).__name__}')
        return None
    ct = {}
    for d, pub in devs.items():
        try:
            ct[d] = base64.b64encode(serialization.load_der_public_key(base64.b64decode(pub)).encrypt(pw, oaep)).decode()
        except Exception as e:   # noqa: BLE001
            print(f'[X 비번] 기기 {d} 건너뜀: {type(e).__name__}')
    if not ct:
        return None
    print(f"[X 비번] 쪽지 {acc.get('handle') or ''} (기기 {len(ct)}개)")
    return {'id': new_id('x'), 'acc': acc.get('id'), 'at': stamp(), 'ct': ct}


# ---------------------------------------------------------------- 진짜 카톡처럼: 오타 고침 · 보냈다 지움 · 송금/선물 받기
TYPO_RULE = ('- (이번 답장에서만 됨 · 어색하면 안 써도 돼) 진짜 사람처럼 말풍선 하나에 손가락 미끄러진 듯한 자연스러운 오타를 내고 바로 다음 줄에 [고침: 고친 말풍선 전체] 를 써도 돼. '
             '아니면 말풍선 하나를 보냈다가 바로 다음 줄에 [지움] 을 써서 지워도 돼 (괜히 말했다 싶은 말 · 너무 솔직한 말). 둘 중 하나만.')
FIX_RE = re.compile(r'\[\s*고침\s*[:：]\s*([^\]]+?)\s*\]')
DEL_RE = re.compile(r'\[\s*지움\s*\]')
TAKE_RE = re.compile(r'\[\s*(받기|거절)\s*\]')


def typo_on(cfg):
    import random
    return random.random() < num(AI(cfg, 'typo_chance'), 7) / 100


def typo_fix(rows):
    """[고침: …] → 앞 말풍선을 고친 걸로 (typo 에 오타 · ed) · [지움] → 앞 말풍선 지움 (was 에 원래 글 · del)"""
    out = []
    for r in rows:
        t = str(r.get('text') or '')
        fm, dm = FIX_RE.search(t), DEL_RE.search(t)
        m = fm or dm
        if not m:
            out.append(r)
            continue
        pre, post = t[:m.start()].strip(), t[m.end():].strip()
        if pre:
            out.append(dict(r, text=pre))
        p = out[-1] if out else None
        if p and p.get('from') == 'ai' and not p.get('del') and not p.get('img') and not p.get('card') and not p.get('typo'):
            if fm and fm.group(1).strip():
                p['typo'], p['text'], p['ed'] = p['text'], fm.group(1).strip(), 1
            elif dm:
                p['was'], p['text'], p['del'] = p['text'], '', 1
        if post:   # 표시 뒤에 이어 쓴 말은 다음 말풍선으로
            out.append(dict(r, id=str(r.get('id') or new_id('c')) + 'b', text=FIX_RE.sub('', DEL_RE.sub('', post)).strip() or post))
    return [r for r in out if r.get('text') or r.get('del') or r.get('img') or r.get('card') or r.get('xl')]


def pending_card(rows):
    """시온이 아직 안 정한 민정의 송금 · 선물 (시온 마지막 말 뒤로)"""
    for r in reversed(rows):
        if r.get('from') == 'ai':
            return None
        c = r.get('card')
        if isinstance(c, dict) and c.get('k') in ('money', 'gift') and not c.get('st'):
            return r
    return None


def take_rule(r, json_key=False):
    c = r['card']
    what = ('선물 ' if c['k'] == 'gift' else '송금 ') + str(c.get('t') or '')
    how = 'JSON "take" 에 ok(받기) 또는 no(거절).' if json_key else '맨 첫 줄에 [받기] 또는 [거절] 만 따로 써.'
    return (f"- 민정이 {what} 을(를) 보냈어. 받을지 정해서 {how} 보통은 고마워하며 받아 "
            "(거절은 '이런 거 안 줘도 돼요' 하는 마음이나 장난칠 때만, 거절해도 다정하게).")


def make_chat(store, cfg):
    chat = store['chat']
    if not chat or chat[-1]['from'] != 'me':
        print('답할 메시지가 없어요.')
        return None
    t = now()
    day = t.strftime('%Y-%m-%d')
    # 오늘 답장 횟수 (말풍선 수가 아니라 답장 한 번 = 같은 시각에 보낸 말풍선 묶음)
    today_ai = len({r['at'] for r in chat if r['from'] == 'ai' and r['at'][:10] == day and not r.get('slot') and r.get('kind') != 'call'})
    if today_ai >= int(cfg.get('max_chat_replies_per_day') or 60):
        print('오늘 답장 한도를 넘었어요.')
        return None
    can_react = react_ok(store.get('chat_all') or chat)   # 공감은 가끔만 (이번엔 안 되면 프롬프트에도 안 넣음)
    imgs = new_photos(chat)   # 먼저 표시해 둬야 대화 기록에 '아래 첨부'가 붙음
    ringing = call_busy(store)
    prompt = (f"지금은 {date_label(day)} {t.strftime('%H:%M')}. 민정이 메시지를 보냈어. 이어서 답장해.\n\n"
              f"{together_note()}"
              f"{trip_note(cfg, day)}"
              f"# 기억\n{memory(store)}\n\n"
              f"{xlock_note(store)}"
              f"# 오늘 민정의 기록 (참고)\n{REC_RULE}{clip(gather(day, upto=t.strftime('%H:%M')), 2500) or '(아직 없음)'}\n\n"
              f"# 오늘의 알림·다가오는 일정\n{brief_text((store.get('briefs') or {}).get(day) or {})}\n{upcoming(day)}\n\n"
              + (f"# 최근 인스타 (참고 · 얘기 나오면 자연스럽게)\n{insta_recent(cfg)}\n\n" if insta_recent(cfg) else '')
              + f"# 대화 (마지막이 방금 온 메시지)\n{chat_history(store, 16)}\n\n"
              f"# 쓰는 법\n{P(cfg, 'chat', '짧은 말풍선 1~4개.')}\n- 말풍선마다 줄을 바꿔. 메시지 본문만.\n{photo_rule(cfg)}\n{QUOTE_RULE}\n"
              + ('' if ringing else f"{P(cfg, 'callmsg', CALL_RULE)}\n")
              + (f"{react_rule(cfg)}\n- 공감을 달 때만 맨 첫 줄에 /공감 ❤️ 처럼 그 줄 하나만 따로 써 (민정의 마지막 메시지에 달림). 안 달면 쓰지 마.\n" if can_react else ''))
    if imgs:
        prompt += '\n- 민정이 사진을 보냈어 (첨부). 사진을 직접 보고 그 내용에 맞게 반응해.'
    lk, lpics = new_links(chat)
    if lk:   # 메시지로 보낸 링크 (X · 인스타 · 기사 …) → 시온도 눌러서 봄
        imgs = (imgs or []) + lpics
        prompt += ('\n- 민정이 링크를 보냈어. 시온도 눌러서 봤어' + (' (대표 그림 첨부)' if lpics else '') + f':\n{lk}\n'
                   '  본 내용에 구체적으로 반응해 (아는 척 지어내지 말고, 못 열린 건 못 봤다고).')
    yts = new_videos(chat)
    if yts:   # 메시지로 보낸 유튜브 → 시온도 자기 폰으로 봄
        prompt += (f"\n- 민정이 유튜브 영상을 보냈어{' (' + yts[0][1] + ')' if yts[0][1] else ''}. 시온도 링크 눌러서 자기 폰으로 봤어 (영상 첨부). "
                   '본 영상 내용(장면 · 말 · 노래)에 구체적으로 반응해 — 제목만 보고 아는 척 하지 말고. 영상이 안 열리면 제목만 보고 반응해.')
    pc = pending_card(chat)
    if pc:   # 민정이 보낸 송금 · 선물 → 받기 · 거절
        prompt += '\n' + take_rule(pc)
    if typo_on(cfg):
        prompt += '\n' + TYPO_RULE
    vt = open_vote(chat)
    if vt:   # + 시트 투표: 시온도 하나 고름 → [투표: 번호] (finish_chat 이 카드에 표시)
        c = vt['card']
        prompt += (f"\n- 민정이 투표를 올렸어: {c.get('t')} — " + ' / '.join(f'{i + 1}) {o}' for i, o in enumerate(c.get('o') or []))
                   + "\n  시온도 하나 골라. 맨 첫 줄에 /표 번호 만 따로 쓰고, 그다음 말풍선에서 평소 말투로 왜 골랐는지.")
    text, model = gemini_yt(cfg['models']['light'], system_prompt(cfg), prompt, max_tokens=4096, think=TH(cfg, 'chat'), images=imgs, cat='chat', cfg=cfg, videos=[u for u, _ in yts])
    text = slash_tags(text)   # / 명령 → 예전 꼴
    at = stamp(t)
    ring = bool(re.search(r'\[\s*전화\s*\]', text)) and not ringing
    rm = REACT_RE.search(text)
    react = react_of(rm.group(1)) if rm and can_react else ''
    text = REACT_RE.sub('', text)
    xm = XL_RE.search(text)
    xl = bool(xm)
    text = XL_RE.sub('', text)
    tk = TAKE_RE.search(text)
    text = TAKE_RE.sub('', text)
    text = re.sub(r'\[\s*전화\s*\]', '', text).strip() or '…잠깐만요.'
    patch = {'chat': typo_fix([{'id': new_id('c'), 'from': 'ai', 'text': b, 'at': at, 'model': model} for b in bubbles(text, 6)])[:4]}
    if pc and tk:   # 송금 · 선물 받기 · 거절
        patch['card_set'] = [{'in': 'chat', 'id': pc['id'], 'set': {'st': 'ok' if tk.group(1) == '받기' else 'no', 'stAt': at}}]
        print(f'[카드] {tk.group(1)}')
    rv = xlock_reveal(store, xm.group(1)) if xl else None
    if rv:   # 시온이 X 비번 쪽지를 줌 (한 번만 볼 수 있음)
        patch['xlock_rv'] = rv
        patch['chat'].append({'id': new_id('c'), 'from': 'ai', 'text': XL_TEXT, 'xl': rv['id'], 'at': at, 'model': model})
    mine = next((r for r in reversed(chat) if r['from'] == 'me' and r.get('kind') != 'call'), None)
    if react and mine:   # 방금 온 민정 말풍선(마지막 것)에 시온 공감
        patch['react'] = [{'in': 'chat', 'id': mine['id'], 'e': react}]
        print(f'[공감] {react}')
    if ring:
        patch['call_new'] = {'id': new_id('k'), 'dir': 'in', 'status': 'ringing', 'at': stamp(), 'lines': []}
    return patch


MSG_RATIOS = ('1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9')
MSG_PHOTO_STYLE = '휴대폰으로 찍은 듯한 자연스러운 실사 사진. 메신저로 바로 보내는 사진. 글자 · 워터마크 · 테두리 · 콜라주 없이 한 장.'


def chat_ratio(cfg, selfie):
    r = str(AI(cfg, 'msg_selfie_ratio' if selfie else 'msg_photo_ratio', '') or '').strip()
    return r if r in MSG_RATIOS else ('9:16' if selfie else '3:4')


def chat_photo(cfg, desc):
    """메시지 사진: 시온 외형 · 참고 사진 · 사진 모델은 인스타와 같음 · 비율 · 스타일은 Talk 탭 (셀카 · 사진 따로) → (경로, 파일, 비율) 또는 None"""
    import base64
    if str(AI(cfg, 'msg_img', 'on')) == 'off':
        return None
    selfie = bool(re.search(r'셀카|셀피|selfie|거울', desc, re.I))
    ratio = chat_ratio(cfg, selfie)
    try:
        import insta
        got = insta.make_photo(cfg, desc, selfie, ratio=ratio, style=P(cfg, 'msg_photo', MSG_PHOTO_STYLE), what='메신저로 보낼 사진')
    except Exception as e:   # noqa: BLE001  사진이 안 돼도 메시지는 그대로 (사진 카드)
        print(f'[메시지 사진 실패] {e}')
        return None
    if not got:
        return None
    data, mime = got
    p = CHAT_IMG_DIR + now().strftime('%Y%m%d') + '-' + new_id('s') + ('.png' if 'png' in mime else '.webp' if 'webp' in mime else '.jpg')
    return p, {'path': p, 'b64': base64.b64encode(data).decode()}, ratio.replace(':', '/')


def finish_chat(patch, cfg, store=None):
    """시온 말풍선 마무리: [한줄: …] → 프사 한줄소개 · (이모티콘: 이름) → 이모티콘 그림 · (사진: …) → 진짜 사진 (한 번에 한 장)"""
    rows = (patch or {}).get('chat') or []
    if not rows:
        return patch
    keep, shot = [], False
    for r in rows:
        if r.get('from') != 'ai' or r.get('kind') == 'call':   # 통화 기록(부재중)은 그대로
            keep.append(r)
            continue
        t = r.get('text') or ''
        vm = VOTE_RE.match(t)
        if vm:   # [투표: 번호] → 그 투표 카드에 시온 표
            vt = open_vote((store or {}).get('chat_all') or (store or {}).get('chat') or [])
            n = int(vm.group(1)) - 1
            if vt and 0 <= n < len(vt['card'].get('o') or []):
                patch['vote_si'] = {'id': vt['id'], 'si': n}
            t = t[vm.end():].strip()
            if not t:
                continue
            r['text'] = t
        qm = QUOTE_RE.match(t)
        if qm:   # [답장: …] → 그 말에 인용
            q = find_quote((store or {}).get('chat_all') or (store or {}).get('chat') or [], qm.group(1))
            t = t[qm.end():].strip()
            if not t:
                continue
            r['text'] = t
            if q:
                r['q'] = q
        m = BIO_RE.search(t)
        if m:
            patch['profile_msg'] = {'text': m.group(1).strip(), 'at': r.get('at') or stamp()}
            print(f"[한줄소개] {patch['profile_msg']['text']}")
            t = BIO_RE.sub('', t).strip()
            if not t:
                continue
            r['text'] = t
        e = EMO.fullmatch(t.strip())
        if not e and EMO.search(t):   # 말 + (이모티콘: …) 한 말풍선에 → 말은 그대로 · 이모티콘은 뒤에 따로
            e2 = EMO.search(t)
            fe = emo_find(cfg, e2.group(1))
            t = (t[:e2.start()] + t[e2.end():]).strip()
            r['text'] = t
            if fe:
                extra = dict(r, id=str(r.get('id') or new_id('s')) + 'e', text=f'(이모티콘: {fe[0]})', img=fe[1], stk=fe[0])
                extra.pop('q', None); extra.pop('card', None)
                r.setdefault('_emo_after', extra)
            if not t:
                if fe:
                    keep.append(r.pop('_emo_after'))
                continue
        if e:
            fe = emo_find(cfg, e.group(1))   # 이름이 조금 달라도 · 감정 단어여도 찾아서
            if not fe:
                continue
            r['text'] = f'(이모티콘: {fe[0]})'
            r['img'], r['stk'] = fe[1], fe[0]
        cd = card_of(t)
        if cd:   # 시온이 보낸 + 카드 (선물 · 노래 …)
            r['card'] = cd
        ph = PHOTO.fullmatch(t.strip())
        if ph and not shot:
            got = chat_photo(cfg, ph.group(1))
            if got:
                r['img'], r['ar'] = got[0], got[2]   # ar: 화면에 그 비율 그대로
                patch.setdefault('files', []).append(got[1])
                shot = True
        after = r.pop('_emo_after', None)
        keep.append(r)
        if after:
            keep.append(after)
    patch['chat'] = keep
    return patch


# 민정이 대화에서 나온 이야기를 다른 기록(일기 · 메모 · 할 일 등)에 옮겨 적은 걸 시온이 처음 듣는 것처럼 다시 꺼내지 않게
REC_RULE = ('(민정이 메시지 · 대화 · 인스타에서 이미 나온 이야기를 기록에 옮겨 적었을 수 있어. 아래 대화에 이미 나온 이야기면 처음 듣는 것처럼 다시 꺼내거나 '
            '같은 반응 · 같은 질문을 반복하지 말고 이미 아는 걸로 넘어가 (뒷북 금지). 기록에만 있는 새 정보는 자연스럽게 써도 돼)\n')


def insta_recent(cfg, days=2, n=4):
    """최근 인스타 (민정 · 시온 게시물과 댓글) → 메시지에서도 자연스럽게 이어 말하게. BANG → Insta '오늘 나눈 메시지'와 같은 스위치"""
    if str(AI(cfg, 'insta_chat', 'on')) == 'off':
        return ''
    try:
        feed = load('minjung/insta.json', {}) or {}
    except Exception:   # noqa: BLE001
        return ''
    cut = (now() - timedelta(days=days)).isoformat()
    name = lambda k: {'minjung': '민정', 'sion': '시온'}.get(k, '민정의 친구')
    out = []
    for p in [x for x in feed.get('posts') or [] if str(x.get('at') or '') >= cut[:10]][-n:]:
        what = p.get('text') or (f"(사진: {p['pic']})" if p.get('pic') else '(사진)')
        out.append(f"[{str(p.get('at', ''))[5:16].replace('T', ' ')}] {name(p.get('by'))}의 게시물: {clip(what, 160)}")
        out += [f"  - {name(c.get('by'))}: {clip(c.get('text', ''), 100)}" for c in (p.get('comments') or [])[-3:]]
    return '\n'.join(out)


def make_msgimg(store, cfg, mid):
    """메시지 사진 다시 만들기 (사이트: 시온 사진 꾹 → 다시 만들기): 그 말풍선의 (사진: …) 설명대로"""
    r = next((x for x in store.get('chat_all') or store['chat'] if x.get('id') == mid), None)
    ph = r and PHOTO.search(r.get('text') or '')
    if not ph:
        print('다시 만들 사진이 없어요.')
        return None
    got = chat_photo(cfg, ph.group(1))
    if not got:
        print('사진을 만들지 못했어요.')
        return None
    return {'img_set': {'id': mid, 'img': got[0], 'ar': got[2]}, 'files': [got[1]]}


# 답장(카톡처럼 특정 말에 콕 집어): 필요할 때만 가끔 · 말풍선 맨 앞 [답장: 민정 말 앞부분] → 그 말풍선에 인용 (사이트 q)
QUOTE_RULE = ('- 민정이 여러 말을 보냈는데 그중 예전 말 하나에 콕 집어 대답해야 헷갈리지 않을 때만, 아주 가끔 그 말풍선 맨 앞에 '
              '/답장 민정 말 앞부분 몇 글자 → 할 말 꼴로 써 (카톡 답장처럼). 바로 앞 말에 대답할 땐 쓰지 마. 평소엔 안 써.')
QUOTE_RE = re.compile(r'^\s*\[\s*답장\s*[:：]\s*([^\]\n]{1,60}?)\s*\]\s*')


VOTE_RE = re.compile(r'^\s*\[\s*투표\s*[:：]\s*(\d+)\s*(?:번)?\s*\]\s*')


def open_vote(rows):
    """민정이 올린 투표 중 시온이 아직 안 고른 것 (최근 20개 안)"""
    return next((r for r in reversed(rows[-20:]) if r.get('from') == 'me' and isinstance(r.get('card'), dict)
                 and r['card'].get('k') == 'vote' and r['card'].get('si') is None), None)


def find_quote(rows, snip):
    """[답장: …] 의 글자로 민정의 최근 말 찾기 (띄어쓰기 무시) → q"""
    k = re.sub(r'\s+', '', snip).strip('"\'“”‘’…. ')
    if not k:
        return None
    for r in reversed([x for x in rows if x.get('from') == 'me' and x.get('id')][-40:]):
        t = re.sub(r'\s+', ' ', OOC_RE.sub(' ', str(r.get('text') or ''))).strip()
        if k in t.replace(' ', '') or (r.get('stk') and k in str(r['stk'])):
            return {'id': r['id'], 'from': 'me', 't': '이모티콘' if r.get('stk') else (t[:60] or '사진')}
    return None


REACT_RE = re.compile(r'\[\s*(?:반응|공감)\s*[:：]?\s*([^\]\n]{0,12}?)\s*\]')


# ---------------------------------------------------------------- 전화 (말은 글자로: 시온 대사를 만들고, 화면이 띄우거나 읽어 줌)
def _ago(at):
    try:
        return (now() - datetime.fromisoformat(str(at).replace('Z', '+00:00'))).total_seconds() / 60
    except Exception:
        return 1e9


def call_busy(store):
    """지금 진짜로 울리거나 통화 중인 전화가 있나 (오래 멈춘 건 빼고: 울림 3분 · 통화는 마지막 말 20분)"""
    for c in store.get('calls') or []:
        if c.get('status') == 'ringing' and _ago(c.get('at')) < 3:
            return True
        if c.get('status') == 'live' and _ago(max([c.get('at') or ''] + [l.get('at') or '' for l in c.get('lines') or []])) < 20:
            return True
    return False


def call_tidy(store):
    """멈춘 전화 정리: 안 받고 3분 지난 시온 전화 → 부재중 (메시지에도 찍힘) · 앱을 닫아 끝 처리 못 한 통화 → 끝 · 첫마디 없이 멈춘 내 전화 → 응답 없음"""
    sets, chat = [], []
    has = {r.get('call') for r in store.get('chat_all') or store['chat'] if r.get('kind') == 'call'}
    for c in store.get('calls') or []:
        st = c.get('status')
        if st == 'ringing' and _ago(c.get('at')) >= 3:
            sets.append({'id': c['id'], 'status': 'missed'})
            if c['id'] not in has:
                chat.append({'id': new_id('m'), 'from': 'ai' if c.get('dir') == 'in' else 'me', 'kind': 'call', 'status': 'missed', 'call': c['id'], 'text': '', 'at': c.get('at') or stamp()})
        elif st == 'live':
            lines = c.get('lines') or []
            last = max([c.get('at') or ''] + [l.get('at') or '' for l in lines])
            if _ago(last) < 20:
                continue
            if not any(l.get('from') == 'ai' for l in lines):
                sets.append({'id': c['id'], 'status': 'noanswer'})
            else:
                sets.append({'id': c['id'], 'status': 'done'})
    if sets:
        print(f'[전화 정리] ' + ', '.join(f"{x['id']}→{x['status']}" for x in sets))
    return {'call_set': sets, 'chat': chat} if sets else {}


CALL_FIRST = ("- 오늘 아직 전화 안 했고, 지금 목소리가 듣고 싶거나 말로 하는 게 더 어울리면 메시지 대신 전화를 걸어도 돼 (가끔만). "
              "그럴 땐 짧은 말풍선 하나(예: 전화할게)를 쓰고 마지막 줄에 /전화 라고만 써. 평소엔 쓰지 마.")


CALL_HANGUP = ('- 통화가 자연스럽게 끝날 때(잘 자 · 이제 들어가 봐야 해 · 할 말 다 했을 때 등)나 시온이 끊어야 하는 상황이면 시온이 먼저 끊어도 돼. '
               '그럴 땐 인사로 마무리하고 맨 마지막 줄에 /끊기 라고만 써. 평소엔 쓰지 마.')
CALL_LEN = '- 한 번에 2~7줄. 줄마다 줄을 바꿔 (한 줄 = 한두 문장). 가볍게 받을 땐 2줄, 할 말이 많거나 마음이 움직일 땐 7줄까지.'


CALL_RULE = ("- 민정이 전화하고 싶어 하거나, 목소리 듣고 싶다고 하거나, 지금은 통화가 더 어울릴 때만 시온이 전화를 걸 수 있어. "
             "그럴 땐 메시지 마지막 줄에 /전화 라고만 써. 평소엔 쓰지 마.")


def make_call(store, cfg, call_id):
    c = next((x for x in store.get('calls') or [] if x.get('id') == call_id), None)
    if not c or c.get('status') != 'live':
        print('통화 중이 아니에요.')
        return None
    lines = c.get('lines') or []
    if lines and lines[-1]['from'] == 'ai':
        print('민정 차례예요.')
        return None
    t = now()
    day = t.strftime('%Y-%m-%d')
    who = lambda r: '시온' if r['from'] == 'ai' else '민정'
    talk = '\n'.join(f"{who(r)}: {r['text']}" for r in lines[-20:])
    lore_see(r.get('text') for r in lines[-20:])   # 통화에서 나온 말도 로어북 키워드로
    if not lines:
        start = '시온이 전화를 걸었고 민정이 방금 받았어. 먼저 말해.' if c.get('dir') == 'in' else '민정이 전화를 걸었고 시온이 방금 받았어. 받으면서 먼저 말해.'
    else:
        start = '민정의 마지막 말에 이어서 대답해.'
    prompt = (f"지금은 {date_label(day)} {t.strftime('%H:%M')}. 민정과 전화 통화 중이야. {start}\n\n"
              f"{trip_note(cfg, day)}"
              f"# 기억\n{memory(store)}\n\n"
              f"# 오늘의 알림·다가오는 일정\n{brief_text((store.get('briefs') or {}).get(day) or {})}\n{upcoming(day)}\n\n"
              f"# 오늘 민정의 기록 (참고)\n{REC_RULE}{clip(gather(day, upto=t.strftime('%H:%M')), 1500) or '(아직 없음)'}\n\n"
              f"# 최근 메시지\n{chat_history(store, 8, days=1) or '(없음)'}\n\n"
              f"# 지금까지 통화\n{talk or '(방금 연결됨)'}\n\n"
              f"# 말하는 법\n{P(cfg, 'call', '전화로 말하는 대사만. 숨소리나 행동 묘사, 괄호 금지.')}\n"
              f"# 길이 (위보다 이걸 따라)\n{P(cfg, 'call_len', CALL_LEN)}\n"
              + (f"# 먼저 끊기\n{P(cfg, 'call_hangup', CALL_HANGUP)}\n" if lines else '')
              + "- 시온이 지금 할 말만 출력.")
    # 통화: 생각 보통, 4번 키부터, 막히면 기다리지 않고 바로 다른 모델로
    models = list(dict.fromkeys(cfg['models']['light'] + cfg['models']['letter']))
    text, model = gemini(models, system_prompt(cfg), prompt, max_tokens=2048, think=TH(cfg, 'call'), key_first='GEMINI_API_KEY' + ('' if str(AI(cfg, 'call_key', '4')) == '1' else '_' + str(AI(cfg, 'call_key', '4'))), fast=True, cat='call', cfg=cfg)
    text = slash_tags(text)   # / 명령 → 예전 꼴
    hang = bool(lines) and bool(re.search(r'\[\s*(끊기|끊음|전화\s*끊기)\s*\]', text))   # 시온이 먼저 끊음
    text = re.sub(r'\[\s*(끊기|끊음|전화\s*끊기)\s*\]', '', text)
    rows = [re.sub(r'\s{2,}', ' ', re.sub(r'[(（][^)）]*[)）]', '', x)).strip() for x in clean(text).split('\n')]   # 통화엔 괄호 묘사 없이 · 줄은 그대로 (2~7줄)
    text = '\n'.join([x for x in rows if x][:12]) or '…여보?'
    patch = {'call_line': {'id': call_id, 'item': {'id': new_id('l'), 'from': 'ai', 'text': text, 'at': stamp(t), 'model': model}}}
    if hang:
        first = next((l.get('at') for l in lines if l.get('from') == 'ai'), None) or c.get('at')
        dur = max(1, int(_ago(first) * 60)) if first else 1
        print(f'[시온이 끊음] {dur}초')
        patch['call_end'] = {'id': call_id, 'dur': dur, 'end': stamp(t)}
        patch['chat'] = [{'id': new_id('m'), 'from': 'me' if c.get('dir') == 'out' else 'ai', 'kind': 'call', 'status': 'done', 'call': call_id,
                          'text': f'{dur // 60:02d}:{dur % 60:02d}', 'at': stamp(t)}]
    return patch


# ---------------------------------------------------------------- Status: 집에서 시온이 지금 뭘 하는지 정하고 민정에게 한마디
STATUS_PLACE = {'home': '집', 'together': '둘이 같이 외출 중', 'sleep': '집, 잘 시간'}
# 게임처럼 미리 정해 둔 기분(상태이상). 사이트가 기분마다 눈·몸짓·만졌을 때 대사를 정해 둠 → AI는 이름 하나만 고름
STATUS_MOODS = {'calm': '평온(기본)', 'happy': '너무너무 행복함(정말 드물게만)', 'love': '애정(안기고 싶음)', 'surprised': '놀람', 'sleepy': '졸림',
                'bored': '지루함', 'sulky': '삐짐', 'tired': '피곤'}


EAT_RE = re.compile(r'식사|🍽️|🍚|밥|아침|점심|저녁|야식|간식|먹')


def meal_answered(talk, said, mins=40):
    """방금 남긴 식사 기록 전에, 40분 안에 남긴 다른 식사 줄(식사 기록 · 하는 일 식사 · 같이 하기 식사)에 시온이 이미 대답했는지"""
    try:
        t0 = datetime.fromisoformat(str(said.get('at')).replace('Z', '+00:00')) - timedelta(minutes=mins)
    except ValueError:
        return False
    seen_meal = False
    for r in talk:
        if r is said or r.get('id') == said.get('id'):
            break
        try:
            at = datetime.fromisoformat(str(r.get('at')).replace('Z', '+00:00'))
        except ValueError:
            continue
        if at < t0:
            continue
        if r.get('from') == 'me' and (r.get('kind') == 'act' or r.get('src')) and EAT_RE.search(str(r.get('text') or '') + ' ' + str(r.get('act') or '')):
            seen_meal = True
        elif seen_meal and r.get('from') == 'ai' and r.get('kind') != 'act':
            return True
    return False


def make_status(store, cfg):
    st = store.get('status') or {}
    ctx, me = st.get('ctx') or {}, st.get('me') or {}
    t = now()
    day = t.strftime('%Y-%m-%d')
    au = is_au(cfg)
    where = lambda v: '집' if v == 'home' else ('부대(군인 · 자기 일과대로 근무·생활 중)' if au else '회사(출근해서 일하는 중)') if v == 'work' else '밖(외출 중)'
    apart = together() == ''   # 떨어져 있으면 (외출·출근) 옆에서 하는 말이 아니라 메시지로 연락
    acts = [a for a in me.get('acts') or [] if a != 'etc.']
    fresh_me = bool(me.get('at')) and me['at'] >= (t - timedelta(hours=6)).isoformat()
    doing = (', '.join(acts) or '(고른 것 없음)') if fresh_me else '(최근에 고른 것 없음)'
    etc = (me.get('etc') or '').strip() if fresh_me else ''
    memo = (me.get('memo') or '').strip() if fresh_me else ''
    log = '\n'.join(f"[{x.get('at', '')[11:16]}] 시온: {x.get('act', '')} ({STATUS_MOODS.get(x.get('mood'), '')}) — {x.get('line', '')}" for x in (st.get('log') or [])[-6:]) or '(없음)'
    ex = P(cfg, 'status')
    talk = st.get('talk') or []
    says = [r for r in talk if r.get('kind') in (None, 'line') or r.get('src') in ('myhome', 'record')]   # kind 'act' = 하는 일 기록 (말 아님, 마이홈에서 온 건 반응), 'line' = 민정 한 줄 바뀜
    lore_see(r.get('text') for r in says[-20:])   # 대화에서 나온 말도 로어북 키워드로
    said = says[-1] if says and says[-1].get('from') == 'me' else None
    short_ooc = [m.strip() for m in OOC_RE.findall(str((said or {}).get('text') or '')) if m.strip()]   # 대화창 *OOC: …* = 이번 답에만
    if said and said.get('kind') is None and not said.get('src'):   # 1분 동안 이어 보낸 말은 한 번에 (마지막 시온 말 뒤로 민정이 한 말 전부)
        run = []
        for r in reversed(says):
            if r.get('from') != 'me' or r.get('kind') is not None or r.get('src'):
                break
            run.append(r)
        if len(run) > 1:
            run.reverse()
            short_ooc = [m.strip() for r in run for m in OOC_RE.findall(str(r.get('text') or '')) if m.strip()]
            said = multi_said(said, run)
    # 같은 기록 · 같은 말에 두 번 대답하지 않기 (줄 서 있던 실행이 이어서 돌거나, 떨어져 있어서 문자로 답한 뒤에도 그 말이 마지막에 남아 있을 때)
    last = st.get('sion') or {}
    # Status 에서 '시온한테 물어보기' · 지시사항으로 방금 직접 물었으면 새 말이 없어도 대답
    #   (대화 · 기록 때문에 부른 건 아님 — 그건 아래 said 로: 시온이 생각하는 동안 또 부르면 같은 말에 두 번 답하던 것)
    asked = (ctx.get('at') or '') > (last.get('at') or '') and (ctx.get('why') or '시온 상태') in ('시온 상태', '시온 지시사항')
    if said and said.get('id') and said.get('id') == last.get('re') and not asked:
        said = None
    if not said and last.get('re'):   # 시온이 생각하는 동안 민정이 더 보낸 말 (시온 답 위에 끼어 있음) → 그것만 한 번에
        ids = [r.get('id') for r in talk]
        if last['re'] in ids:
            later = [r for r in talk[ids.index(last['re']) + 1:] if r.get('from') == 'me' and r.get('kind') is None and not r.get('src')]
            if later:
                said = multi_said(later[-1], later)
                short_ooc = [m.strip() for r in later for m in OOC_RE.findall(str(r.get('text') or '')) if m.strip()]
    if not said and not asked and last.get('at') and last['at'] >= (t - timedelta(minutes=10)).isoformat():
        print('새로 대답할 게 없어요 (방금 대답함).')
        return None
    if said and not asked and said.get('src') in ('myhome', 'record') and EAT_RE.search(str(said.get('text') or '')) and meal_answered(talk, said):
        print('같은 식사에 이미 대답했어요 (식사 기록 · 하는 일 · 같이 하기가 겹침).')
        return None
    if said and said.get('src') in ('myhome', 'record'):   # 마이홈 · 김민정 기록을 몰아서 남겼으면 (시온이 아직 대답 안 한 것 전부) 한 번에
        run = []
        for r in reversed(says):
            if r.get('from') != 'me' or r.get('src') not in ('myhome', 'record') or r.get('id') == last.get('re'):
                break
            run.append(r)
        if len(run) > 1:
            run.reverse()
            said = dict(said, text='\n'.join(str(r.get('text') or '') for r in run), batch=len(run))
    if said:
        said = dict(said, text=re.sub(r'[ \t]{2,}', ' ', OOC_RE.sub(' ', str(said.get('text') or ''))).strip())
        if not said['text'] and said.get('kind') is None:
            said = None   # 대화창에서 민정이 방금 한 말 (아직 대답 안 함)
    can_react = bool(said and said.get('id') and said.get('kind') in (None, 'line') and not said.get('src')) and react_ok(talk)   # 민정이 대화창에서 한 말·한 줄에만 공감
    typed = bool(said and said.get('kind') is None and not said.get('src'))   # 민정이 대화창에 직접 말 걸었으면 그 자리에서 대답
    emo_on = bool(emoticons(cfg)) and emo_go(cfg)   # 이번 답에 이모티콘 기회 (BANG → AI 이모티콘 보내기 %)
    by_msg = apart and not typed   # 떨어져 있을 때 (기록·상태 바뀜 등) 시온이 먼저 하는 말은 메시지로
    prompt = (f"지금은 {date_label(day)} {t.strftime('%H:%M')}. " + (('시온과 민정은 장거리 부부야. ' if apart else '시온과 민정은 장거리 부부야 (지금은 만나서 같이 있는 시간). ') if is_au(cfg) else '시온과 민정은 부부로 같이 살고 있어. ')
              + ("지금은 둘이 떨어져 있어. 시온이 할 말은 민정에게 보내는 문자(메시지)야.\n\n" if by_msg else "지금은 둘의 평범한 생활 속 한 장면이고, 시온이 할 말은 옆에서 실제로 하는 말이야 (문자가 아님).\n\n")
              + f"# 지금 상황\n- 장소: {STATUS_PLACE.get(ctx.get('mode'), '집')} · 방: {ctx.get('bg') or '-'} · 시간대: {({'dawn': '해 뜰 무렵(새벽)', 'day': '낮', 'eve': '저녁', 'dusk': '해 질 무렵(저녁)', 'night': '밤'}).get(ctx.get('ph'), '-')} · 날씨: {ctx.get('weather') or '-'}\n"
              f"- 시온: {where(ctx.get('si', 'home'))}\n- 민정: {where(ctx.get('me', 'home'))}{(' (' + ctx['place'] + ')') if ctx.get('place') and ctx.get('place') not in ('집', '외출') else ''} · 지금 하는 일: {doing}\n"
              f"{('- 민정이 직접 쓴 말(읽고 알아서 판단): ' + etc + chr(10)) if etc else ''}{('- 민정 메모(하는 일에 붙인 것, 참고): ' + memo + chr(10)) if memo else ''}\n"
              f"{('- 둘이 ' + str(ctx.get('gapH')) + '시간 동안 말을 거의 못 나눴어 (서운했으면 한숨 쉬거나 삐져도 돼 → sulky)' + chr(10)) if (ctx.get('gapH') or 0) >= 18 else ''}\n"
              f"{('# 민정의 지시 (OOC · 이번 답에만, 대답하거나 언급하지 말고 따를 것)' + chr(10) + chr(10).join('- ' + x for x in short_ooc) + chr(10) + chr(10)) if short_ooc else ''}"
              f"# 시온에게 주는 지시사항\n{(st.get('sion_note') or '').strip() or '(없음 — 알아서)'}\n\n"
              f"{trip_note(cfg, day)}"
              f"# 기억\n{memory(store)}\n\n"
              f"{xlock_note(store, True)}"
              f"# 오늘 민정의 기록 (참고)\n{REC_RULE}{clip(gather(day, upto=t.strftime('%H:%M')), 1200) or '(아직 없음)'}\n\n"
              f"# 최근 메시지·대화 ('(옆에서)'가 붙은 건 실제로 옆에서 한 말, 나머지는 문자로 주고받은 것)\n{chat_history(store, 8, days=1) or '(없음)'}\n\n"
              + (f"# 최근 인스타 (참고 · 얘기 나오면 자연스럽게, 이미 말한 건 반복하지 말 것)\n{insta_recent(cfg)}\n\n" if insta_recent(cfg) else '') +
              f"# 시온이 최근에 한 일·말 (같은 행동·같은 말·같은 표현을 반복하지 말 것)\n{log}\n\n"
              f"{('# 옆에서 하는 말 예시 (말투만 참고, 그대로 쓰지 말 것)' + chr(10) + clip(ex, 1200) + chr(10) + chr(10)) if ex else ''}"
              f"{(('# 민정이 방금 자기 한 줄(상태 메시지)을 바꿨어 (이걸 보고 반응해)' if said.get('kind') == 'line' else ('# 민정이 아까 한 집안일·요리·식사를 몰아서 기록했어 (지금 막 한 게 아니야. 하나하나 말고 한 번에 묶어서 칭찬하거나 챙겨 줘)' if said.get('batch') else '# 민정이 방금 집안일·요리·식사 기록을 남겼어 (이걸 보고 메시지처럼 칭찬하거나 장난치거나 챙겨 줘)') if said.get('src') in ('myhome', 'record') else '# 민정이 방금 옆에서 한 말 (여기에 대답해)') + chr(10) + said_text(said) + chr(10) + chr(10)) if said else ''}"
              f"# 말풍선 나누기 (line)\n{P(cfg, 'status_bubble', PROMPT_DEFAULTS['status_bubble'])}\n"
              f"- 줄(말풍선)은 꼭 {status_max(cfg)}개 이하. 넘는 줄은 잘려서 민정에게 안 보여.\n\n"
              "# 할 일\n시온이 지금 뭘 하고 있는지 자연스럽게 정하고, 민정에게 지금 건넬 말을 해. "
              "민정이 하는 일에 맞춰 옆에서 같이 하거나 챙겨 줘도 되고, 자기 일을 하고 있어도 돼. 행동은 자유롭게 정해. 지시사항이 있으면 따라.\n"
              f"그리고 지금 시온의 기분을 하나 골라 (시온은 차분한 편이라 대부분 calm, happy는 정말 행복할 때만): {', '.join(f'{k}={v}' for k, v in STATUS_MOODS.items())}\n"
              '마지막으로 지금 민정(토끼)의 상태·기분에 어울리는 카오모지를 하나 골라 (민정이 하는 일·메모·한 줄·최근 말을 보고, 예: (｡•ᴗ•｡) ( ˘ω˘ ) (ง •̀_•́)ง (｡>﹏<｡)). 15자 이내, 글자 없이 기호만.\n'
              + ('현대물이라 시온은 지금 민정과 떨어져 자기 직업(프로필)대로 혼자 생활하는 중이야. 하는 일(act)은 지금 시각에 맞는 시온의 일과로 정해 (예: 아침 점호, 훈련, 사무 업무, 식사, 개인 정비, 취침 준비). '
                 '그리고 시온이 지금 있는 곳을 "spot"에 하나: barracks=숙소(생활관·쉬기·자기·씻기·식사), field=훈련장(훈련·체력단련·작업), office=사무실(서류·회의·당직).\n' if au and ctx.get('si', 'home') != 'home' and ctx.get('mode') != 'together' else '')
              + '둘이 집에 같이 있으면 지금 있을 방도 하나 골라 (민정·시온이 하는 일, 메모, 방금 한 말을 보고 판단): living=거실(기본·쉬기·놀기), kitchen=부엌(요리·밥·저녁 준비·간식), study=서재(공부·작업·독서·과제), bedroom=침실(잘 자·자러 감·누워 쉬기·숙면). 애매하면 living.\n'
              + (f"{react_rule(cfg)} 달 거면 \"react\"에 이모티콘 하나, 아니면 빈 글자.\n" if can_react else '')
              + ((emo_use(cfg) + ' 보낼 거면 "emo"에 이름 하나를 써 (말 뒤에 그림 하나가 같이 감). 아니면 빈 글자. 지금 어울릴 만한 것 (이름: 키워드 / 모양):\n'
                  + emo_list(cfg) + '\n') if emo_on else '')
              + '아래 JSON만 출력: {"act": "시온이 지금 하는 일 (20자 안팎, 예: 소파에서 책 읽는 중)", "line": "민정에게 하는 말 (괄호·행동 묘사 없이, 위 말풍선 나누기대로 줄바꿈으로 나눠서)", "mood": "기분 이름 하나", "mj_kao": "민정 카오모지", "room": "living|kitchen|study|bedroom 중 하나"'
              + (', "spot": "barracks|field|office 중 하나"' if au else '')
              + (', "react": "민정의 방금 말에 달 공감 이모티콘 (안 달면 빈 글자)"' if can_react else '')
              + (', "emo": "보낼 이모티콘 이름 (안 보내면 빈 글자)"' if emo_on else '')
              + ((', "xlock": "X 비번 쪽지를 줄 때만 그 계정 @아이디 (아니면 빈 글자)"' if len(xlock_accs(store)) > 1 else ', "xlock": "X 비번 쪽지를 줄 때만 true (아니면 false)"') if xlock_on(store) else '')
              + ', "card": "카톡 + 카드를 보내고 싶을 때만 아래 형식 하나 (안 보내면 빈 글자)"}\n' + CARD_RULE)
    # Status: 3번 키부터 (BANG → AI 의 status_key 로 바꿀 수 있음), 막히면 기다리지 않고 바로 다른 모델로
    kn = str(AI(cfg, 'status_key', '3'))
    models = list(dict.fromkeys(cfg['models']['light'] + cfg['models']['letter']))
    imgs = new_photos([r for r in talk if r.get('kind') is None and not r.get('src')], 2) if said and said.get('img') and not said.get('stk') else None   # 대화에서 보여 준 사진 (첨부)
    if imgs:
        prompt += '\n민정이 옆에서 사진을 보여 줬어 (첨부). 사진을 직접 보고 그 내용에 맞게 말해.'
    lk, lpics = new_links([r for r in talk if r.get('kind') is None and not r.get('src')]) if typed else ('', [])
    if lk:   # 대화에서 보낸 링크 → 같이 있으면 같이 봄
        imgs = (imgs or []) + lpics
        prompt += (('\n민정이 링크를 보냈어. 시온도 자기 폰으로 봤어' if apart else '\n민정이 옆에서 링크를 보여 줬어 — 같이 들여다보는 중')
                   + (' (대표 그림 첨부)' if lpics else '') + f':\n{lk}\n본 내용에 구체적으로 반응해 (지어내지 말고, 못 열린 건 못 봤다고).')
    yts = new_videos([r for r in talk if r.get('kind') is None and not r.get('src')]) if typed else []
    if yts:   # 대화에서 보낸 유튜브 → 둘이 같이 봄 (떨어져 있으면 각자)
        ti = f" ({yts[0][1]})" if yts[0][1] else ''
        prompt += ((f'\n민정이 유튜브 영상을 보냈어{ti}. 시온도 자기 폰으로 봤어 (영상 첨부). 본 내용에 구체적으로 반응해.') if apart else
                   (f'\n민정이 유튜브 영상을 틀었어{ti} — 지금 둘이 나란히 붙어서 같이 보는 중 (영상 첨부). 같이 보면서 하는 말처럼: 장면 · 말 · 노래에 바로바로 반응하고, '
                    '민정 반응도 살피고, 하는 일(act)도 같이 보는 걸로. 제목만 보고 아는 척 하지 말고 본 내용으로. 영상이 안 열리면 제목만 보고.'))
    pc = pending_card([r for r in talk if r.get('kind') is None])
    if pc and typed:
        prompt += '\n' + take_rule(pc, True) + ' (JSON 에 "take" 칸을 더해)'
    if typed and typo_on(cfg):
        prompt += '\n' + TYPO_RULE + ' ("line" 안에서 줄을 바꿔서)'
    text, model = gemini_yt(models, system_prompt(cfg), prompt, max_tokens=2048, json_mode=True, think=TH(cfg, 'status'), images=imgs, videos=[u for u, _ in yts],
                         key_first='GEMINI_API_KEY' + ('' if kn == '1' else '_' + kn), fast=True, cat='status', cfg=cfg)
    j = parse_json(text, dict)
    if j is None:   # JSON 이 아예 아니면 그냥 한 말로 (JSON 조각·키 이름은 절대 대사로 안 나가게)
        j = {'act': '', 'line': '' if re.search(r'"\s*:|[{}]', text) else text}
    act = clip(re.sub(r'\s+', ' ', str(j.get('act') or '')).strip(), 40)
    rec = bool(said and said.get('src') in ('myhome', 'record'))
    raw = re.sub(r'[(（][^)）]*[)）]', lambda m: m.group(0) if CARD_RE.fullmatch(m.group(0)) or EMO.fullmatch(m.group(0)) else '', clean(slash_tags(str(j.get('line') or '').replace('\\n', '\n'))))   # 행동 괄호만 빼고 카톡 기능은 남김
    nmax = status_max(cfg)   # BANG에 적은 말풍선 최대 개수를 코드로도 지킴
    parts = status_bubbles(raw, nmax)   # 시온이 줄 바꾼 대로 말풍선 (한 칸에 최대 두 문장)
    print(f'[말풍선] 최대 {nmax}개 → {len(parts)}개')
    line = re.sub(r'\s{2,}', ' ', raw.replace('\n', ' ')).strip()
    if not act and not line:
        print('비어 있는 답이에요.')
        return None
    out = {'act': act, 'line': line or '…', 'mood': j.get('mood') if j.get('mood') in STATUS_MOODS else 'calm', 'at': stamp(t), 'model': model}
    if said and said.get('id'):
        out['re'] = said['id']   # 이 말 · 기록에는 대답했음 (다음 실행이 또 대답하지 않게)
    if j.get('room') in ('living', 'kitchen', 'study', 'bedroom'):   # 둘이 있을 방 (Status 배경)
        out['room'] = j['room']
    if j.get('spot') in ('barracks', 'field', 'office'):   # 현대물 시온이 있는 곳 (Status 배경: 숙소 · 훈련장 · 사무실)
        out['spot'] = j['spot']
    mk = re.sub(r'\s+', ' ', str(j.get('mj_kao') or '')).strip()
    if mk and len(mk) <= 20 and not re.search(r'[가-힣a-zA-Z]{2,}', mk):   # 민정 카오모지 (Status 대사창 이름표)
        out['mj_kao'] = mk
    rows = []
    if out['act'] and out['act'] != (st.get('sion') or {}).get('act'):   # 하는 일이 바뀌면 대화 기록에도
        rows.append({'id': new_id('a'), 'from': 'ai', 'kind': 'act', 'text': out['act'], 'at': out['at']})
    if parts and not said and mins_since(store, 'chat') < 20:   # 방금 메시지로 얘기 중이면, 대화창엔 말 안 보냄 (메시지랑 대화로 동시에 2번 오지 않게)
        print('방금 메시지로 얘기 중이라 대화창 말은 생략')
        parts = []
    chat = []
    if parts and by_msg:   # 떨어져 있으면 메시지(채팅)로 — 대화창 말 아님 (알림도 메시지로)
        chat = [dict({'id': new_id('s'), 'from': 'ai', 'text': b, 'at': out['at'], 'slot': 'status', 'model': model}) for b in parts]
        out['line'] = ' '.join(parts)
    elif parts:   # 시온이 한 말은 늘 대화 기록에, 말풍선마다 한 줄 (알림도 하나씩 · 대화창에서 말 걸었으면 그 답으로)
        rows += [dict({'id': new_id('t'), 'from': 'ai', 'text': b, 'at': out['at'], 'model': model}, **({'re': said.get('id')} if said else {})) for b in parts]
        out['line'] = ' '.join(parts)   # 대사창에는 전체를 한 번에
    en = str(j.get('emo') or '').strip()
    fe = emo_find(cfg, en) if en else None   # 이름이 조금 달라도 찾아서 (사라지지 않게)
    en, eimg = fe if fe else (en, None)
    if eimg and (parts or chat):   # 시온이 쓰고 싶을 때 보낸 이모티콘 (말 뒤에 그림 하나)
        er = {'from': 'ai', 'text': f'(이모티콘: {en})', 'img': eimg, 'stk': en, 'at': out['at'], 'model': model}
        if chat:
            chat.append(dict(er, id=new_id('s'), slot='status'))
        else:
            rows.append(dict(er, id=new_id('t'), **({'re': said.get('id')} if said else {})))
        print(f'[이모티콘] {en}')
    cd = card_of(str(j.get('card') or ''))
    if cd and (parts or chat):   # 시온이 보낸 + 카드 (선물 · 노래 …)
        cr = {'from': 'ai', 'text': clean(str(j.get('card'))).strip(), 'card': cd, 'at': out['at'], 'model': model}
        if chat:
            chat.append(dict(cr, id=new_id('s'), slot='status'))
        else:
            rows.append(dict(cr, id=new_id('t'), **({'re': said.get('id')} if said else {})))
        print(f"[카드] {cr['text']}")
    xw = str(j.get('xlock') or '').strip()
    rv = xlock_reveal(store, xw) if (parts or chat) and xw and xw.lower() not in ('false', 'none', '0', 'no') else None
    if rv:   # 시온이 X 비번 쪽지를 줌 (메시지로 얘기 중이면 메시지에, 옆에 있으면 대화에)
        xr = {'from': 'ai', 'text': XL_TEXT, 'xl': rv['id'], 'at': out['at'], 'model': model}
        if chat:
            chat.append(dict(xr, id=new_id('s'), slot='status'))
        else:
            rows.append(dict(xr, id=new_id('t'), **({'re': said.get('id')} if said else {})))
    rows, chat = typo_fix(rows), typo_fix(chat)
    said_rows = [r['text'] for r in (chat or rows) if r.get('kind') is None and r.get('text') and not (r.get('card') or r.get('img') or r.get('xl'))]
    out['line'] = ' '.join(said_rows) or re.sub(r'\s{2,}', ' ', DEL_RE.sub('', FIX_RE.sub('', out['line']))).strip() or out['line']
    tk = str(j.get('take') or '').strip().lower()
    take = {'card_set': [{'in': 'talk', 'id': pc['id'], 'set': {'st': 'ok' if tk in ('ok', '받기', 'true') else 'no', 'stAt': out['at']}}]} if pc and typed and tk in ('ok', 'no', '받기', '거절', 'true', 'false') else {}
    res = {'status': out, 'status_talk': rows} if rows else {'status': out}
    res.update(take)
    if chat:
        res['chat'] = chat
    react = react_of(j.get('react')) if can_react else ''
    if react:   # 민정이 방금 한 말에 시온 공감
        res['react'] = [{'in': 'talk', 'id': said['id'], 'e': react}]
        print(f'[공감] {react}')
    return res


# ---------------------------------------------------------------- 통화를 끊은 뒤: 통화 내용을 이어서 메시지
def make_aftercall(store, cfg, call_id):
    c = next((x for x in store.get('calls') or [] if x.get('id') == call_id), None)
    if not c or c.get('status') != 'done':
        print('끝난 통화가 아니에요.')
        return None
    if any(r.get('slot') == 'aftercall' and r.get('after_call') == call_id for r in store['chat']):
        print('이 통화 뒤 메시지는 이미 보냈어요.')
        return None
    t = now()
    day = t.strftime('%Y-%m-%d')
    who = lambda r: '시온' if r['from'] == 'ai' else '민정'
    talk = '\n'.join(f"{who(r)}: {r['text']}" for r in (c.get('lines') or [])[-30:])
    lore_see(r.get('text') for r in (c.get('lines') or [])[-30:])
    caller = '시온이 건' if c.get('dir') == 'in' else '민정이 건'
    prompt = (f"지금은 {date_label(day)} {t.strftime('%H:%M')}. 방금 민정과의 통화({caller} 전화, {c.get('dur', 0) // 60}분 {c.get('dur', 0) % 60}초)를 끊었어. "
              "끊고 나서 바로 보내는 메시지를 써.\n"
              f"{P(cfg, 'aftercall', '통화에서 나온 이야기를 이어서 짚어. 통화 내용을 요약하거나 되풀이하지 말고, 끊고 나서 생각난 말·아쉬운 말·챙겨 주는 말처럼 자연스럽게. 통화에서 한 약속이나 할 일이 있으면 그걸 짚어.')}\n\n"
              f"{trip_note(cfg, day)}"
              f"# 방금 통화\n{talk or '(거의 말없이 짧게 끊음)'}\n\n"
              f"# 기억\n{memory(store)}\n\n"
              f"# 통화 전 메시지 (참고)\n{chat_history(store, 8, days=0.5) or '(없음)'}\n\n"
              f"# 쓰는 법\n- 말풍선 1~3개. 말풍선마다 줄을 바꿔. 메시지 본문만.\n{photo_rule(cfg)}")
    text, model = gemini(cfg['models']['light'], system_prompt(cfg), prompt, max_tokens=4096, think=TH(cfg, 'chat'), cat='chat', cfg=cfg)
    text = slash_tags(text)   # / 명령 → 예전 꼴
    at = stamp(t)
    return {'chat': [{'id': new_id('c'), 'from': 'ai', 'text': b, 'at': at, 'slot': 'aftercall', 'after_call': call_id, 'model': model} for b in bubbles(text, 3)]}


# ---------------------------------------------------------------- 편지 답장에 답글
def make_reply(store, cfg, day):
    lt = store['letters'].get(day)
    if not lt:
        sys.exit(f'{day} 편지가 없어요.')
    replies = lt.get('replies', [])
    if not replies or replies[-1]['from'] != 'me':
        print('답할 답장이 없어요.')
        return None
    if sum(1 for r in replies if r['from'] == 'ai') >= int(cfg.get('max_letter_replies') or 5):
        print('이 편지에는 답글을 더 달지 않아요.')
        return None
    thread = '\n'.join(f"{'민정' if r['from'] == 'me' else '시온'}: {r['text']}" for r in replies)
    lore_see([lt.get('body')] + [r.get('text') for r in replies])
    prompt = (f"{date_label(day)} 밤에 네가 쓴 편지와, 민정이 거기에 단 답장이야. 마지막 답장에 짧게 답글을 써.\n\n"
              f"# 네 편지\n{lt['body']}\n\n# 답장\n{thread}\n\n"
              f"# 쓰는 법\n{P(cfg, 'reply', '짧은 추신. 2~5문장.')}\n- 본문만.")
    text, model = gemini(cfg['models']['light'], system_prompt(cfg), prompt, max_tokens=4096, think=TH(cfg, 'letter'), cat='reply', cfg=cfg)
    text = clean(text)
    return {'reply': {'date': day, 'item': {'id': new_id('r'), 'from': 'ai', 'text': text, 'at': stamp(), 'model': model}}}


# ---------------------------------------------------------------- 결과 덧붙이기 (최신 파일 기준, 두 번 실행해도 같음)
RECEIPT = 'diary/receipt.json'


def make_receipt(store, cfg, day, force):
    """다이어리 '오늘의 영수증' 맨 아래에 들어갈 시온의 한 줄 코멘트"""
    old = (load(RECEIPT, {}) or {}).get('notes') or {}
    if day in old and not force:
        print(f'{day} 영수증 코멘트는 이미 있어요.')
        return None
    rec = gather(day)
    prompt = (f"지금은 {date_label(day)} 밤. 민정의 다이어리에 '오늘의 영수증'(오늘 한 일 목록)이 있어. "
              f"그 영수증 맨 아래에 들어갈 한 줄 코멘트를 남겨.\n\n"
              f"# 기억\n{memory(store)}\n\n"
              f"# 오늘 민정의 기록\n{rec or '(기록 없음)'}\n\n"
              f"# 쓰는 법\n- 딱 한 줄, 40자 안쪽. 오늘 한 일 중 하나를 콕 집어 다정하게.\n"
              f"- 따옴표·이모지·해시태그·괄호 없이 코멘트 본문만.")
    text, model = gemini(cfg['models']['light'], system_prompt(cfg), prompt, max_tokens=1024, cat='etc', cfg=cfg)
    line = next((l.strip().strip('"“”').strip() for l in clean(text).split('\n') if l.strip().strip('"“”').strip()), '')
    if not line:
        return None
    return {'receipt': {'date': day, 'text': clip(line, 80), 'at': stamp(), 'model': model}}


def apply_receipt(patch):
    r = patch.get('receipt')
    if not r:
        return
    data = load(RECEIPT, {}) or {}
    data.setdefault('notes', {})[r['date']] = {k: r[k] for k in ('text', 'at', 'model')}
    data['updated_at'] = stamp()
    write(RECEIPT, data)


ARCHIVE_DIR = 'minjung/archive/'


def archive_chat(store):
    """지난달까지의 메시지·옆에서 한 말·통화·하루 결산을 minjung/archive/chat-YYYY-MM.json 에 모아 둠
    (기록 보관함에서 다시 보기용 · 대화창에서 지워져도 남음) + index.json 에 달 목록"""
    month = now().strftime('%Y-%m')
    by = {}
    def put(kind, r, at):
        if at and at[:7] < month:
            by.setdefault(at[:7], {}).setdefault(kind, []).append(r)
    for r in store.get('chat') or []:
        put('chat', r, r.get('at') or '')
    for r in (store.get('status') or {}).get('talk') or []:
        put('talk', r, r.get('at') or '')
    for c in store.get('calls') or []:
        put('calls', c, c.get('at') or '')
    for d, v in (store.get('days') or {}).items():
        put('days', dict(v, date=d), d)
    # 지운 건 기록 보관함에서도 지움: 아직 letters.json 에 남아 있는 기간인데 거기 없는 것 = 사이트에서 지운 것
    keep = {'chat': store.get('chat') or [], 'talk': (store.get('status') or {}).get('talk') or [], 'calls': store.get('calls') or []}
    since = {k: min((str(r.get('at') or '') for r in v if r.get('at')), default='') for k, v in keep.items()}
    ids = {k: {r.get('id') for r in v} for k, v in keep.items()}
    dsince, dkeep = min(store.get('days') or {}, default=''), set(store.get('days') or {})
    if os.path.isdir(path(ARCHIVE_DIR)):
        for x in sorted(os.listdir(path(ARCHIVE_DIR))):
            if not re.match(r'chat-\d{4}-\d{2}\.json$', x):
                continue
            f, m = f'{ARCHIVE_DIR}{x}', x[5:12]
            arc = load(f, None)
            if not isinstance(arc, dict):
                continue
            changed = False
            for k in keep:
                if not since[k] or not arc.get(k):
                    continue
                left = [r for r in arc[k] if not (str(r.get('at') or '')[:10] > since[k][:10] and r.get('id') not in ids[k])]   # 경계 날은 건드리지 않음 (시간 표기가 섞여 있어서)
                if len(left) != len(arc[k]):
                    arc[k], changed = left, True
            if dsince and arc.get('days'):
                left = [r for r in arc['days'] if not (str(r.get('date') or '') > dsince and r.get('date') not in dkeep)]
                if len(left) != len(arc['days']):
                    arc['days'], changed = left, True
            if changed:
                print(f'[기록 보관함] {m}: 지운 것 빼기')
                write(f, arc)
    months = set()
    for m, kinds in by.items():
        f = f'{ARCHIVE_DIR}chat-{m}.json'
        old = load(f, None) or {'month': m}
        changed = not os.path.exists(path(f))
        for kind, rows in kinds.items():
            key = 'date' if kind == 'days' else 'id'
            have = {x.get(key): x for x in old.get(kind) or []}
            for r in rows:
                r = {k: v for k, v in r.items() if not k.startswith('_')}
                if have.get(r.get(key)) != r:
                    have[r.get(key)] = r
                    changed = True
            old[kind] = sorted(have.values(), key=lambda x: x.get('date') or x.get('at') or '')
        if changed:
            os.makedirs(os.path.dirname(path(f)), exist_ok=True)
            write(f, old)
    if os.path.isdir(path(ARCHIVE_DIR)):
        months = sorted(x[5:12] for x in os.listdir(path(ARCHIVE_DIR)) if re.match(r'chat-\d{4}-\d{2}\.json$', x))
        idx = f'{ARCHIVE_DIR}index.json'
        if (load(idx, None) or {}).get('months') != months:
            write(idx, {'months': months})


def apply(store, patch):
    if 'chat_all' in store:   # 저장할 땐 OOC 까지 전부
        store['chat'] = store.pop('chat_all')
    calls = store.setdefault('calls', [])
    if patch.get('call_new') and not any(c.get('id') == patch['call_new']['id'] for c in calls):
        calls.append(patch['call_new'])
    for cs in patch.get('call_set') or []:   # 멈춘 전화 정리 (부재중 · 끝 · 응답 없음)
        c = next((x for x in calls if x.get('id') == cs['id']), None)
        if c is not None and c.get('status') in ('ringing', 'live'):
            c['status'] = cs['status']
    cl = patch.get('call_line')
    if cl:
        c = next((x for x in calls if x.get('id') == cl['id']), None)
        if c is not None and cl['item']['id'] not in {x.get('id') for x in c.setdefault('lines', [])}:
            c['lines'].append(cl['item'])
    ce = patch.get('call_end')   # 시온이 먼저 끊음
    if ce:
        c = next((x for x in calls if x.get('id') == ce['id']), None)
        if c is not None and c.get('status') == 'live':
            c.update({'status': 'done', 'dur': ce['dur'], 'end': ce['end'], 'by': 'ai'})
    store['calls'] = calls[-200:]
    if patch.get('status'):
        st = store.setdefault('status', {})
        st['sion'] = patch['status']
        st['log'] = ((st.get('log') or []) + [patch['status']])[-30:]
    if patch.get('status_talk'):
        st = store.setdefault('status', {})
        ids = {r.get('id') for r in st.get('talk') or []}
        st['talk'] = ((st.get('talk') or []) + [r for r in patch['status_talk'] if r['id'] not in ids])[-3000:]   # 들어온 순서 그대로 (날짜 거슬러가기 없음)
    for rc in patch.get('react') or []:   # 시온 공감 (말풍선에 이모티콘)
        rows = store['chat'] if rc.get('in') == 'chat' else (store.get('status') or {}).get('talk') or []
        for r in rows:
            if r.get('id') == rc.get('id') and rc.get('e') in REACTS:
                r['rs'] = rc['e']
    for f in patch.get('files') or []:   # 시온이 보낸 사진: 잠금이 켜져 있으면 잠가서
        if f.get('path', '').startswith(CHAT_IMG_DIR):
            import base64
            raw = base64.b64decode(f['b64'])
            os.makedirs(os.path.dirname(path(f['path'])), exist_ok=True)
            with open(path(f['path']), 'wb') as fh:
                fh.write(vault.seal_bin(raw) if vault.should_seal(path(f['path'])) else raw)
    for cs in patch.get('card_set') or []:   # 송금 · 선물 받기 · 거절 · 안 받는다고 한 번 말함(nag)
        rows = store['chat'] if cs.get('in') == 'chat' else (store.get('status') or {}).get('talk') or []
        for r in rows:
            if r.get('id') == cs.get('id') and isinstance(r.get('card'), dict):
                r['card'] = dict(r['card'], **cs['set'])
    if patch.get('xlock_rv') and xlock_on(store):   # X 비번 쪽지 (민정이 열어 보면 사이트가 지움)
        store['xlock']['rv'] = patch['xlock_rv']
    if patch.get('profile_msg'):
        store['profile_msg'] = patch['profile_msg']
    vs = patch.get('vote_si')
    if vs:   # 시온 투표
        for r in store['chat']:
            if r.get('id') == vs['id'] and isinstance(r.get('card'), dict):
                r['card']['si'] = vs['si']
    if patch.get('img_set'):   # 사진 다시 만들기: 새 사진으로 바꾸고 예전 사진(시온 사진)은 지움
        ims = patch['img_set']
        for r in store['chat']:
            if r.get('id') == ims['id']:
                old = r.get('img') or ''
                r['img'] = ims['img']
                r.pop('land', None)
                if ims.get('ar'):
                    r['ar'] = ims['ar']
                if old.startswith(CHAT_IMG_DIR) and old != ims['img'] and os.path.exists(path(old)):
                    os.remove(path(old))
    if patch.get('status_line'):
        st = store.setdefault('status', {})
        st['sion'] = dict(st.get('sion') or {}, **patch['status_line'])
    lt = patch.get('letter')
    if lt:
        old = store['letters'].get(lt['date'])
        if not old or patch.get('force'):
            store['letters'][lt['date']] = lt
    if patch.get('digest'):
        dg = patch['digest']
        days = store.setdefault('days', {})
        days[dg['date']] = dg
        store['days'] = {k: days[k] for k in sorted(days)[-400:]}
    for d, marks in (patch.get('day_src') or {}).items():   # 결산 재료 지문 (지운 것 찾기용)
        if d in (store.get('days') or {}):
            store['days'][d]['_src'] = marks
    if patch.get('digest_del'):   # 그날 기록을 전부 지웠으면 결산도 없앰
        (store.get('days') or {}).pop(patch['digest_del'], None)
    old_cut = (now() - timedelta(days=70)).strftime('%Y-%m-%d')
    for d, v in (store.get('days') or {}).items():   # 오래된 지문은 버림 (파일 크기)
        if d < old_cut and isinstance(v, dict):
            v.pop('_src', None)
    if patch.get('timeline'):   # 사건 연표 (그날 것 바꿔 넣음 · 내가 고정한 줄은 그대로)
        tp = patch['timeline']
        d = tp['date']
        keep = [x for x in store.get('timeline') or [] if isinstance(x, dict) and (x.get('d') != d or x.get('pin') or x.get('me'))]
        store['timeline'] = sorted(keep + [{'d': d, 't': e['t'], 'big': True} if e.get('big') else {'d': d, 't': e['t']} for e in tp.get('events') or []], key=lambda x: x.get('d', ''))
        if d in (store.get('days') or {}):
            store['days'][d]['tl'] = 1
            if tp.get('kw'):
                store['days'][d]['kw'] = tp['kw']
    if patch.get('fold'):   # 지난달 접기: 큰 일정 · 고정만 남기고 나머지는 그 달 몇 줄로
        f = patch['fold']
        store.setdefault('months', {})[f['month']] = f['text']
        store['timeline'] = [x for x in store.get('timeline') or [] if not (str(x.get('d', ''))[:7] == f['month'] and not (x.get('big') or x.get('pin')))]
    if patch.get('memory'):
        old = store.get('memory') or {}
        if old.get('summary') and patch['memory'].get('by') != 'forget':   # 지운 것 빼기 전 기억은 Log 에도 안 남김
            log = store.setdefault('memory_log', [])
            if not any(x.get('summary') == old['summary'] for x in log):
                log.append({k: old[k] for k in ('summary', 'upto', 'at', 'from', 'edited') if k in old})
            store['memory_log'] = log[-40:]
        store['memory'] = patch['memory']
    if patch.get('reminded'):
        store['reminded'] = (list(dict.fromkeys((store.get('reminded') or []) + patch['reminded'])))[-60:]
    if patch.get('brief'):
        b = patch['brief']
        briefs = store.setdefault('briefs', {})
        briefs[b['date']] = b
        # 오늘의 알림은 Daily 아카이브로 계속 보관 (지우는 건 사이트에서)
    ids = {r.get('id') for r in store['chat']}
    for r in patch.get('chat') or []:
        if r['id'] not in ids:
            store['chat'].append(r)
    rp = patch.get('reply')
    if rp and rp['date'] in store['letters']:
        reps = store['letters'][rp['date']].setdefault('replies', [])
        if rp['item']['id'] not in {x.get('id') for x in reps}:
            reps.append(rp['item'])
    cut = (now() - timedelta(days=KEEP_CHAT_DAYS)).strftime('%Y-%m-%d')
    archive_chat(store)   # 지난달까지 대화·통화·결산은 지워지기 전에 월별 기록으로
    store['chat'] = [r for r in store['chat'] if r['at'][:10] >= cut]
    store['chat'].sort(key=lambda r: r['at'])
    store['updated_at'] = stamp()
    return store


# ---------------------------------------------------------------- 웹앱 알림 (Web Push, RFC 8291 · 8292)
PUSH_SUBS = 'minjung/push.json'


def b64u(b):
    import base64
    return base64.urlsafe_b64encode(b).rstrip(b'=').decode()


def unb64u(s):
    import base64
    return base64.urlsafe_b64decode(s + '=' * (-len(s) % 4))


def push_encrypt(payload, p256dh, auth):
    """aes128gcm 암호화 (받는 기기 키로)"""
    import hashlib
    import hmac
    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    hm = lambda k, m: hmac.new(k, m, hashlib.sha256).digest()
    ua_pub = unb64u(p256dh)
    ua_key = ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), ua_pub)
    as_priv = ec.generate_private_key(ec.SECP256R1())
    as_pub = as_priv.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    secret = as_priv.exchange(ec.ECDH(), ua_key)
    ikm = hm(hm(unb64u(auth), secret), b'WebPush: info\x00' + ua_pub + as_pub + b'\x01')[:32]
    salt = os.urandom(16)
    prk = hm(salt, ikm)
    cek = hm(prk, b'Content-Encoding: aes128gcm\x00\x01')[:16]
    nonce = hm(prk, b'Content-Encoding: nonce\x00\x01')[:12]
    body = AESGCM(cek).encrypt(nonce, payload + b'\x02', None)
    return salt + (4096).to_bytes(4, 'big') + bytes([len(as_pub)]) + as_pub + body


def vapid_header(endpoint, private_b64):
    """보내는 쪽 확인용 서명 (VAPID)"""
    from urllib.parse import urlparse
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature
    key = ec.derive_private_key(int.from_bytes(unb64u(private_b64), 'big'), ec.SECP256R1())
    pub = key.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    u = urlparse(endpoint)
    claims = {'aud': f'{u.scheme}://{u.netloc}', 'exp': int(time.time()) + 12 * 3600,
              'sub': os.environ.get('VAPID_SUBJECT') or 'mailto:push@example.com'}
    signing = b64u(json.dumps({'typ': 'JWT', 'alg': 'ES256'}).encode()) + '.' + b64u(json.dumps(claims).encode())
    r, s_ = decode_dss_signature(key.sign(signing.encode(), ec.ECDSA(hashes.SHA256())))
    jwt = signing + '.' + b64u(r.to_bytes(32, 'big') + s_.to_bytes(32, 'big'))
    return f'vapid t={jwt}, k={b64u(pub)}'


def notices_of(patch, cfg):
    """결과에서 알림 글 만들기 — 말풍선 하나에 알림 하나"""
    title = cfg.get('contact') or cfg.get('name') or '시온'
    out = []
    if patch.get('call_new'):
        out.append({'title': title, 'body': '📞 전화가 와요', 'tab': 'Call', 'tag': 'sion-call-' + patch['call_new']['id']})
    if patch.get('alert'):
        a = patch['alert']
        out.append({'title': title, 'body': a['text'], 'tab': 'Notice', 'tag': 'sion-wx-' + a['at']})
    if patch.get('brief_new'):
        b = patch['brief']
        out += [{'title': title, 'body': '사진' if PHOTO.fullmatch(t) else clip(t, 180), 'tab': 'Notice', 'tag': f"sion-am-{b['date']}-{i}"} for i, t in enumerate(sion_lines(b))]
    out += [{'title': title, 'body': '사진' if PHOTO.fullmatch(r['text']) else '이모티콘' if r.get('stk') else clip(r['text'], 180), 'tab': 'Message', 'tag': 'sion-' + r['id']}
            for r in patch.get('chat') or [] if r['from'] == 'ai' and not r.get('del') and r.get('kind') != 'call']
    out += [{'title': title, 'body': '📞 부재중 전화', 'tab': 'Message', 'tag': 'sion-' + r['id']} for r in patch.get('chat') or [] if r.get('kind') == 'call' and r.get('status') == 'missed' and r['from'] == 'ai']
    out += [{'title': title, 'body': clip(r['text'], 180), 'tab': 'Status', 'tag': 'sion-' + r['id']}
            for r in patch.get('status_talk') or [] if r['from'] == 'ai' and r.get('kind') != 'act' and not r.get('del')]   # Status 대사는 늘 알림 (메시지처럼)
    if patch.get('letter'):
        out.append({'title': title, 'body': '편지가 도착했어요 ♡', 'tab': 'Letter', 'tag': 'sion-letter'})
    if patch.get('reply'):
        out.append({'title': title, 'body': clip(patch['reply']['item']['text'], 180), 'tab': 'Letter', 'tag': 'sion-' + patch['reply']['item']['id']})
    return out


def notify(patch, cfg):
    key = os.environ.get('VAPID_PRIVATE_KEY', '').strip()
    subs = (load(PUSH_SUBS, {}) or {}).get('subs') or []
    notes = notices_of(patch, cfg)
    if not notes or not subs:
        print('알림 보낼 것 없음')
        return
    if not key:
        print('VAPID_PRIVATE_KEY가 없어서 알림은 건너뜀')
        return
    # 알림 아이콘 = BANG에서 넣은 시온 프로필 사진 (사이트 주소로)
    photo = cfg.get('photo')
    if photo:
        repo = os.environ.get('GITHUB_REPOSITORY', '/')
        owner, name = repo.split('/', 1)
        base = f'https://{owner}.github.io/' + ('' if name.endswith('.github.io') else name + '/')
        for n in notes:
            n['icon'] = photo if photo.startswith('http') else base + photo
    for i, note in enumerate(notes):
        if i:
            time.sleep(1.2)   # 순서대로 도착하게
        data = json.dumps(note, ensure_ascii=False).encode()
        for sub in subs:
            try:
                req = urllib.request.Request(sub['endpoint'], data=push_encrypt(data, sub['keys']['p256dh'], sub['keys']['auth']), method='POST', headers={
                    'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', 'TTL': '86400', 'Urgency': 'high',
                    'Authorization': vapid_header(sub['endpoint'], key)})
                with urllib.request.urlopen(req, timeout=30) as r:
                    print(f'[알림] {r.status}')
            except urllib.error.HTTPError as e:
                print(f'[알림 실패] HTTP {e.code} {e.read().decode(errors="replace")[:200]}')
            except Exception as e:
                print(f'[알림 실패] {e}')


# ----------------------------------------------------------------
CHECK_MODELS = ['gemini-2.5-pro', 'gemini-2.5-flash', 'gemini-2.5-flash-lite',
                'gemini-4-argon', 'gemini-4-neon', 'gemini-4-carbon', 'gemini-4-hydrogen',
                'gemini-3.6-flash', 'gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']


def vertex_check(cfg):
    """설정에 있는 모델(+ 고를 수 있는 모델)이 Vertex AI에서 되는지 짧게 하나씩 물어봄. 저장은 안 함"""
    key = os.environ.get(VERTEX_KEY, '').strip()
    if not key:
        sys.exit('VERTEX_API_KEY가 없어요.')
    used = []
    for v in (cfg.get('models') or {}).values():
        used += [x.strip() for x in v.splitlines() if x.strip()] if isinstance(v, str) else [x for x in (v or []) if isinstance(x, str)]
    used = list(dict.fromkeys(used))
    print('설정에 있는 모델:', ', '.join(used) or '(없음)')
    proj = os.environ.get('VERTEX_PROJECT', '').strip()
    ways = [('지금 주소', api_url(VERTEX_KEY, '{m}'))]
    if proj:
        ways += [('global', f'https://aiplatform.googleapis.com/v1/projects/{proj}/locations/global/publishers/google/models/{{m}}:generateContent'),
                 ('us-central1', f'https://us-central1-aiplatform.googleapis.com/v1/projects/{proj}/locations/us-central1/publishers/google/models/{{m}}:generateContent')]
    for model in list(dict.fromkeys(used + CHECK_MODELS)):
        tag = '설정' if model in used else '후보'
        for way, url in ways:
            body = {'contents': [{'role': 'user', 'parts': [{'text': 'hi'}]}], 'generationConfig': {'maxOutputTokens': 16}}
            req = urllib.request.Request(url.replace('{m}', model), data=json.dumps(body).encode(), method='POST',
                                         headers={'Content-Type': 'application/json', 'x-goog-api-key': key})
            try:
                with urllib.request.urlopen(req, timeout=60) as r:
                    r.read()
                print(f'[OK]   {model} ({tag}) · {way}')
            except urllib.error.HTTPError as e:
                print(f'[{e.code}]  {model} ({tag}) · {way} · ' + ' '.join(e.read().decode(errors="replace").split())[:200])
            except Exception as e:
                print(f'[ERR]  {model} ({tag}) · {way} · {e}')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('mode', choices=['digest', 'letter', 'message', 'chat', 'reply', 'weather', 'tick', 'remind', 'call', 'aftercall', 'receipt', 'status', 'apply', 'notify', 'preview', 'vertexcheck', 'msgimg', 'emotag'])
    ap.add_argument('patch', nargs='?')
    ap.add_argument('--date')
    ap.add_argument('--slot', choices=list(SLOTS) + [''], default='')
    ap.add_argument('--force', action='store_true')
    ap.add_argument('--out')
    ap.add_argument('--id', default='')
    a = ap.parse_args()

    if a.mode == 'preview':
        print(gather(a.date or letter_day()))
        return
    if a.mode == 'apply':
        patch = load(a.patch, None)
        if not patch:
            print('덧붙일 결과가 없어요.')
            return
        apply_receipt(patch)
        apply_emotag(patch)
        if set(patch) - {'receipt', 'emo_tag'}:
            write(STORE, apply(load_store(), patch))
        print('저장했어요.')
        return

    cfg = load(CONFIG, None)
    if not cfg:
        sys.exit(f'{CONFIG}을 읽지 못했어요.')
    if a.mode == 'vertexcheck':
        vertex_check(cfg)
        return
    if a.mode == 'notify':
        patch = load(a.patch, None)
        if patch:
            notify(patch, cfg)
        return
    usage.start('letter', a.mode)
    store = load_store()
    try:
        emo_ctx(store)
    except Exception as er:
        print(f'[이모티콘 검색 준비 못 함] {er}')
    if a.mode == 'digest':   # 하루 결산: 날짜를 안 주면 어제
        patch = make_digest(store, cfg, a.date or (now() - timedelta(days=1)).strftime('%Y-%m-%d'), a.force)
    elif a.mode == 'letter':
        patch = make_letter(store, cfg, a.date or letter_day(), a.force)
    elif a.mode == 'message':
        patch = make_message(store, cfg, a.slot)
    elif a.mode == 'chat':
        patch = make_chat(store, cfg)
    elif a.mode == 'weather':
        patch = make_weather(store, cfg)
    elif a.mode == 'call':
        patch = make_call(store, cfg, a.id)
    elif a.mode == 'aftercall':
        patch = make_aftercall(store, cfg, a.id)
    elif a.mode == 'status':
        patch = make_status(store, cfg)
    elif a.mode == 'tick':
        patch = make_tick(store, cfg)
        tidy = call_tidy(store)   # 안 받은 시온 전화 → 부재중 · 멈춘 통화 정리
        if tidy:
            patch = patch or {}
            patch.setdefault('chat', []).extend(tidy['chat'])
            patch['call_set'] = tidy['call_set']
    elif a.mode == 'remind':
        patch = make_remind(store, cfg)
    elif a.mode == 'receipt':
        patch = make_receipt(store, cfg, a.date or letter_day(), a.force)
    elif a.mode == 'msgimg':
        patch = make_msgimg(store, cfg, a.id)
    elif a.mode == 'emotag':
        patch = make_emotag(cfg, a.id)
        # 안 정한 것 전부일 때: 못 정한 것 · 30개 넘는 것도 서버에서 끝까지 (화면 나가도 됨) — 최대 4번
        if not a.id or not str(a.id).strip():
            tags = {t['img']: t for t in (patch or {}).get('emo_tag') or []}
            for rnd in range(3):
                byimg = {e.get('img'): e for e in cfg.get('emoticons') or [] if isinstance(e, dict)}
                for t in tags.values():   # 이번에 정한 걸 메모리 설정에 반영 → 다음 번엔 남은 것만
                    e = byimg.get(t['img'])
                    if e:
                        e.update({k: t[k] for k in ('kw', 'look', 'grp') if t.get(k)})
                left = [e for e in emoticons(cfg) if not e.get('kw') or not e.get('look') or (not e.get('grp') and not e.get('grp_me') and not e.get('grp_x'))]
                if not left:
                    break
                print(f'[이모티콘] 남은 것 {len(left)}개 — 다시 ({rnd + 2}번째)')
                time.sleep(20)
                more = make_emotag(cfg, '')
                if not more:
                    continue
                for t in more.get('emo_tag') or []:
                    tags[t['img']] = {**tags.get(t['img'], {}), **t}
            patch = {'emo_tag': list(tags.values())} if tags else None
    else:
        patch = make_reply(store, cfg, a.date or letter_day())
    patch = finish_chat(patch, cfg, store) if patch else patch
    if patch and a.out:
        write(a.out, patch)
        print('만들었어요.')


if __name__ == '__main__':
    main()
