"""하시온 인스타 (category/insta) — 시온의 좋아요 · 댓글 · 답글 · 게시물 (GitHub Actions에서 실행)

  python insta.py post    --id <게시물 id>              --out p.json   # 민정이 올린 게시물에 좋아요 · 댓글
  python insta.py comment --id <게시물 id> --cid <댓글 id> --out p.json  # 민정 댓글에 답글
  python insta.py ask                                  --out p.json   # 시온이 새 게시물 (사이트 ☆ 버튼)
  python insta.py tick                                 --out p.json   # 하루 몇 번: 놓친 게시물에 반응 · 가끔 시온이 먼저 올림
  python insta.py apply p.json   # 만든 결과를 최신 minjung/insta.json 에 덧붙임 (같은 건 두 번 안 붙음)

캐릭터는 메시지와 같은 것 (letter.py · minjung/sion.json) — 열쇠는 저장소 Secrets 에만
설정은 BANG → Insta: 모델 · 생각 · 키 (ai 카테고리 'insta') · 인스타 말투 (prompt.insta)
  · 장기기억은 기본으로 안 씀 (ai.insta_memory) — 민정의 오늘 일정 · 할 일에 집중
  · 놓친 게시물 챙기기 (ai.insta_auto) · 시온이 먼저 올릴 확률 % (ai.insta_post_chance) · 그중 사진 게시물 % (ai.insta_photo_chance)
  · 하루 최소 · 최대 게시물 (ai.insta_daily_min · insta_daily_max) · 친구 댓글 답글 % (ai.insta_friend_reply) · 사진 중 셀카 % (ai.insta_selfie_chance)
  · 셀카: 시온 외형 (prompt.insta_look) · 의상 (prompt.insta_outfit, [상황] 아래 옷 · 비우면 AI 가 어울리는 옷)
  · 시온 사진 게시물: 나노바나나(Gemini 이미지 모델)로 진짜 사진을 만들어 minjung/images/insta/ 에 (잠금) → {'img', 'pic': 무엇을 찍었는지}
    만들지 못하면 {'pic'} 만 (사이트에서 사진 카드로) · BANG → Insta: 사진 만들기 · 사진 모델(models.by_insta_img) · 셀카 때 시온 사진 참고 · 사진 스타일(prompt.insta_photo)
"""
import argparse
import base64
import json
import os
import urllib.error
import urllib.request
import random
import re
import sys
import time
from datetime import timedelta

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import letter as L  # noqa: E402  시온 캐릭터 · Gemini · 기억 · 저장소 읽기/쓰기 그대로
import vault  # noqa: E402
import usage  # noqa: E402  AI 사용량 기록

STORE = 'minjung/insta.json'
IMG_DIR = 'minjung/images/insta/'
IMG_MODELS = ['gemini-nano-banana-2.1', 'gemini-2.5-flash-image', 'gemini-3-pro-image-preview']   # 나노바나나 · 나노바나나 프로 (BANG 에서 고른 게 먼저)
LOOK_DEFAULT = ('handsome mature male, dominant, tall man, fit body, v-taper ,pale skin, calm smile, cool expression, smirk, -1.5::blush::, '
                '1.5::straight eyebrows, colored eyebrows::, -1::thick eyebrows::, 1.5::sharp gray eyes::, no highlights, 1.7:: half-closed eyes::, '
                'messy hair, short hair, 1.4:: mint grey hair, grey hair:: ,2:8 ::asymmetrical parted bangs::, pixie cut , natural flow hair, '
                '0.4::straight hair::, textured hair, -1.0::spiked hair, under cut, wolf cut, wave hair,center part bangs,hair behind ear ::,')
PHOTO_STYLE = '휴대폰으로 찍은 듯한 자연스러운 실사 사진. 인스타 피드용 세로 4:5. 글자 · 워터마크 · 테두리 · 콜라주 없이 한 장.'
SION, ME = 'sion', 'minjung'      # category/insta/insta.js 와 같은 계정 키
# BANG → Insta '인스타 말투 · 규칙' 이 비어 있을 때 (사이트 BANG 에도 같은 기본값이 보임)
RULE_DEFAULT = """- 민정과 시온의 비공개 인스타 계정이야. 서로 맞팔한 건 민정의 친구들뿐 (누군지는 로어북 참고).
- 댓글 · 답글은 메신저 말풍선이 아니라 인스타 댓글이야: 한 줄, 1~2문장, 짧게. 줄바꿈 없이.
- 행동 묘사(*…*), 괄호 설명, (사진: …) 은 쓰지 마. 해시태그는 거의 쓰지 말고, 이모지는 가끔 하나 정도.
- 시온 말투 그대로 (민정한테는 여보 · 반말/존댓말은 평소대로)."""


def feed_rule(cfg):
    return '# 지금 상황: 인스타그램\n' + L.P(cfg, 'insta', RULE_DEFAULT)


def on(cfg, k, d):
    return str(L.AI(cfg, k, d)) != 'off'


def photo_chance(cfg):
    return max(0.0, min(1.0, L.num(L.AI(cfg, 'insta_photo_chance', 50), 50) / 100))


def selfie_chance(cfg):
    return max(0.0, min(1.0, L.num(L.AI(cfg, 'insta_selfie_chance', 30), 30) / 100))


def daily_max(cfg):
    return max(0, int(L.num(L.AI(cfg, 'insta_daily_max', 2), 2)))


def daily_min(cfg):
    """하루 최소 게시물 (BANG → Insta) · 최대보다 클 수 없음"""
    return max(0, min(daily_max(cfg), int(L.num(L.AI(cfg, 'insta_daily_min', 0), 0))))


TICK_H = (10, 13, 17, 20, 22)   # 하루 확인 시각 (한국 시각, 매시 23분쯤) — 메시지 30분 확인(letter.yml tick)이 이 시각에 인스타도 깨움


def posted_today(feed):
    today = L.now().strftime('%Y-%m-%d')
    return sum(1 for p in feed['posts'] if p.get('by') == SION and kst(p.get('at'), '%Y-%m-%d') == today)


def must_post(feed, cfg):
    """최소 개수를 채우려면 이번에 꼭 올려야 하나 (남은 확인 시각이 모자랄 때)"""
    h = L.now().hour
    left = sum(1 for x in TICK_H if x > h) + 1
    need = daily_min(cfg) - posted_today(feed)
    return need > 0 and left <= need


def tick_due(feed, cfg):
    """메시지 30분 확인 때 인스타 확인도 할까: 정해 둔 시각(앞 30분)이거나, 최소 개수를 채워야 할 때"""
    t = L.now()
    if t.hour in TICK_H and t.minute < 30:
        return True
    return 10 <= t.hour <= 23 and must_post(feed, cfg) and posted_today(feed) < daily_max(cfg)


def friend_reply(cfg):
    """민정 게시물에 친구가 단 댓글에 시온이 답할 확률 (Prompt → Insta '친구 댓글 답글' %)"""
    return max(0.0, min(1.0, L.num(L.AI(cfg, 'insta_friend_reply', 100), 100) / 100))


def look(cfg):
    """시온 외형 (BANG → Insta → 시온 외형) · 숫자::태그:: 는 강조 정도 (음수 = 빼기)"""
    return L.P(cfg, 'insta_look', LOOK_DEFAULT).strip()


def outfits(cfg):
    """[상황] 아래 옷 설명 (BANG → Insta → 의상) · 비우면 그때그때 어울리는 옷"""
    return L.P(cfg, 'insta_outfit', '').strip()


def post_chance(cfg):
    return max(0.0, min(1.0, L.num(L.AI(cfg, 'insta_post_chance', 30), 30) / 100))


def load_feed():
    d = L.load(STORE, {}) or {}
    d.setdefault('posts', [])
    d.setdefault('accounts', {})
    return d


def kst(at, fmt='%m-%d %H:%M'):
    """사이트는 UTC(…Z) · Actions 는 KST(+09:00) 로 적어서, 비교 · 표시는 한국 시각으로 맞춰서"""
    d = L.kst_of(at) if at else None
    return d.strftime(fmt) if d else ''


def who(k):
    return '시온' if k == SION else '민정'


def post_of(feed, pid):
    return next((p for p in feed['posts'] if p.get('id') == pid), None)


def describe(p, comments=True):
    kind = f" (사진: {p['pic']})" if p.get('pic') else ' (사진 · 아래 첨부)' if p.get('img') else ' (글 게시물)'
    out = [f"[{kst(p.get('at'))}] {who(p.get('by'))}의 게시물{kind}: {p.get('text') or '(문구 없음)'}"]
    if (p.get('likes') or []):
        out.append('좋아요: ' + ', '.join(who(k) for k in p['likes']))
    if comments:
        byid = {c['id']: c for c in p.get('comments') or []}
        for c in p.get('comments') or []:
            to = byid.get(c.get('to'))
            out.append(f"  - {who(c['by'])}{' → ' + who(to['by']) + '에게 답글' if to else ''}: {c.get('text', '')}")
    return '\n'.join(out)


def image(p):
    if p.get('pic') or not p.get('img') or re.match(r'^(https?:|data:)', p['img']):   # 시온이 만든 사진은 설명으로 충분
        return []
    try:
        data = vault.read_bytes(L.path(p['img']))
        mime = 'image/png' if p['img'].lower().endswith('.png') else 'image/jpeg'
        return [(mime, base64.b64encode(data).decode())]
    except OSError as e:
        print(f'[사진 못 읽음] {p["img"]}: {e}')
        return []


def today(store):
    """민정의 오늘: 일정 · 할 일 · 디데이 (지금 캘린더 그대로) + 아침 알림의 날씨 · 기념일"""
    day = L.now().strftime('%Y-%m-%d')
    sched, todos, ddays = L.schedule_today(day)
    b = (store.get('briefs') or {}).get(day) or {}
    out = []
    if b.get('special'):
        out.append(f"- 오늘은 기념일: {', '.join(b['special'])}")
    w = b.get('weather')
    if w:
        out.append(f"- 날씨({w.get('place', '')}): {w.get('desc', '')}, 최고 {w.get('max')}° 최저 {w.get('min')}°")
    out += [f"- 일정 {e['time']} {e['title']}" + (' (시온과 함께)' if e.get('with') else '') for e in sched]
    out += [f"- 할 일: {x['text']}" + (' (끝냄)' if x.get('done') else '') for x in todos]
    out += [f"- D-{d['left'] or 'DAY'} {d['title']}" for d in ddays]
    return '\n'.join(out) or '(오늘 적힌 일정 없음)'


def context(store, cfg):
    """장기기억을 통째로 보내지 않고 민정의 오늘에 집중 (BANG → Insta 에서 장기기억 · 최근 메시지 켜고 끄기)"""
    out = f"# 민정의 오늘 (일정 · 할 일 — 여기에 집중해서, 아는 티 나게 자연스럽게)\n{today(store)}\n\n"
    if on(cfg, 'insta_chat', 'on'):
        out += f"# 오늘 나눈 메시지 (참고 · 인스타에서 그대로 이어 말하진 말 것)\n{L.chat_history(store, 10, days=1) or '(없음)'}\n\n"
    if str(L.AI(cfg, 'insta_memory', 'off')) == 'on':
        out += f"# 기억\n{L.memory(store)}\n\n"
    return out


def ask(cfg, prompt, images=None):
    # 로어북 키워드는 최근 메시지에서만 찾아서, 인스타 글 · 댓글(친구 이름 · 아이디)에도 찾게 이번 요청 글을 같이 넣음
    L.SCAN.append(prompt)
    text, model = L.gemini(cfg['models']['light'], L.system_prompt(cfg), prompt, max_tokens=4096, images=images, cat='insta', cfg=cfg)
    v = L.parse_json(text, dict)
    print(f'[{model}] {text[:200]!r}')
    return v or {}


def one_line(s, n=300):
    s = L.clean(str(s or ''))
    s = re.sub(r'\s*\n\s*', ' ', s).strip().strip('"').strip()
    return s[:n]


def comment(pid, text, to=None):
    c = {'id': L.new_id('c'), 'by': SION, 'text': text, 'at': L.stamp()}
    if to:
        c['to'] = to
    return {'t': 'comment', 'post': pid, 'c': c}


def react_to_post(feed, store, cfg, p):
    """민정 게시물에 시온: 좋아요(거의 늘) + 댓글"""
    t = L.now()
    prompt = (f"지금은 {L.date_label(t.strftime('%Y-%m-%d'))} {t.strftime('%H:%M')}. 민정이 인스타에 게시물을 올렸어. 시온이 보고 반응해.\n\n"
              f"{feed_rule(cfg)}\n\n{context(store, cfg)}"
              f"# 방금 올라온 게시물\n{describe(p)}\n\n"
              '# 답하는 법\nJSON 하나만: {"like": true 또는 false, "comment": "댓글 한 줄 (안 달 거면 빈 글자)"}\n'
              '- 좋아요는 거의 늘 눌러. 댓글도 웬만하면 달아.' + ('\n- 사진을 직접 보고 그 내용에 맞게.' if p.get('img') else ''))
    v = ask(cfg, prompt, image(p))
    ops = []
    if v.get('like', True) and SION not in (p.get('likes') or []):
        ops.append({'t': 'like', 'post': p['id'], 'at': L.stamp()})
    text = one_line(v.get('comment'))
    if text:
        ops.append(comment(p['id'], text))
    return ops


def make_post(feed, store, cfg, pid):
    p = post_of(feed, pid)
    if not p or p.get('by') == SION:
        print('반응할 게시물이 없어요.')
        return None
    return {'ops': react_to_post(feed, store, cfg, p)} or None


def make_comment(feed, store, cfg, pid, cid):
    p = post_of(feed, pid)
    c = p and next((x for x in p.get('comments') or [] if x.get('id') == cid), None)
    if not c or c.get('by') == SION:
        print('답할 댓글이 없어요.')
        return None
    if any(x.get('to') == cid and x.get('by') == SION for x in p.get('comments') or []):
        print('이미 답했어요.')
        return None
    t = L.now()
    prompt = (f"지금은 {L.date_label(t.strftime('%Y-%m-%d'))} {t.strftime('%H:%M')}. 인스타 게시물에 민정이 댓글을 달았어. 시온이 답글을 달아.\n\n"
              f"{feed_rule(cfg)}\n\n{context(store, cfg)}"
              f"# 게시물과 댓글 (마지막이 방금 단 민정 댓글)\n{describe(p)}\n\n"
              '# 답하는 법\nJSON 하나만: {"reply": "답글 한 줄"}')
    text = one_line(ask(cfg, prompt, image(p)).get('reply'))
    return {'ops': [comment(pid, text, cid)]} if text else None


def make_fcomment(feed, store, cfg, pid, cid, text, name):
    """친구(인스타 친구 코드)가 단 댓글에 시온이 답글 — 친구 댓글은 친구 파일에 있어서 사이트가 글을 같이 보내 줌"""
    p = post_of(feed, pid)
    text = (text or '').strip()[:500]
    if not p or not cid or not text:
        print('답할 친구 댓글이 없어요.')
        return None
    if any(x.get('to') == cid and x.get('by') == SION for x in p.get('comments') or []):
        print('이미 답했어요.')
        return None
    name = (name or '친구').strip()[:40]
    called = p.get('by') == SION or bool(re.search(r'시온|@bang\b', text))   # 시온 게시물 · 시온을 부른 댓글은 늘 답함
    if not called and random.random() >= friend_reply(cfg):
        print('친구 댓글: 이번엔 안 답함 (Prompt → Insta 친구 댓글 답글 %)')
        return None
    t = L.now()
    whose = '시온의 게시물' if p.get('by') == SION else '민정의 게시물'
    prompt = (f"지금은 {L.date_label(t.strftime('%Y-%m-%d'))} {t.strftime('%H:%M')}. {whose}에 민정의 친구 '{name}'이(가) 댓글을 달았어. 시온이 답글을 달아.\n"
              '- 상대는 민정이 아니라 민정의 친구야. 솔직히 시온한테는 좀 귀찮은 상대지만, 민정 친구라서 민정 체면 생각해 예의는 차려.\n'
              '- 짧고 무난하게, 살짝 건성으로 한 줄 (고마워요 · 그러게요 · ㅎㅎ 정도의 온도). 무례하거나 비꼬지는 말고, 너무 다정하지도 않게.\n'
              '- 민정과 둘만의 얘기 · 애칭(여보 등)은 꺼내지 마. 친구가 민정 칭찬을 하면 은근히 자기 사람 티는 내도 돼.\n'
              '- 존댓말이 기본 (친구가 반말로 친하게 굴어도 시온은 선을 지켜).\n'
              f"- 로어북에 '{name}' 설정(누구인지 · 시온과의 관계 · 말투)이 있으면 그걸 위 규칙보다 먼저 따라.\n\n"
              f"{feed_rule(cfg)}\n\n{context(store, cfg)}"
              f"# 게시물과 댓글\n{describe(p)}\n  - {name} (방금 단 친구 댓글): {text}\n\n"
              '# 답하는 법\nJSON 하나만: {"reply": "답글 한 줄"}')
    out = one_line(ask(cfg, prompt, image(p)).get('reply'))
    if not out:
        return None
    op = comment(pid, out, cid)
    op['free'] = True   # 답할 댓글이 이 기록에 없음 (친구 파일)
    return {'ops': [op]}


def make_reroll(feed, store, cfg, pid):
    """시온 사진 다시 만들기: 게시물의 사진 설명(pic)대로 나노바나나 한 번 더"""
    p = post_of(feed, pid)
    pic = (p or {}).get('pic') or ''
    if not pic:
        print('다시 만들 사진 설명이 없어요.')
        return None
    selfie = bool(p.get('selfie')) or bool(re.search(r'셀카|셀피|selfie|거울', pic, re.I))
    got = make_photo(cfg, pic, selfie, p.get('outfit') or '')
    if not got:
        print('사진을 만들지 못했어요.')
        return None
    data, mime = got
    path = IMG_DIR + L.now().strftime('%Y%m%d') + '-' + pid + '-' + L.new_id('r')[-5:] + ('.png' if 'png' in mime else '.webp' if 'webp' in mime else '.jpg')
    usage.note(ref=path)   # 사용량 → 꾹 누르면 이 사진
    return {'ops': [{'t': 'img', 'post': pid, 'file': {'path': path, 'b64': base64.b64encode(data).decode()}}]}


def put_file(f):
    """시온 사진: 잠금이 켜져 있으면 잠가서"""
    if not f or not f.get('path', '').startswith(IMG_DIR):
        return False
    raw = base64.b64decode(f['b64'])
    os.makedirs(os.path.dirname(L.path(f['path'])), exist_ok=True)
    with open(L.path(f['path']), 'wb') as fh:
        fh.write(vault.seal_bin(raw) if vault.should_seal(L.path(f['path'])) else raw)
    return True


def sion_ref(cfg):
    """셀카일 때 같은 사람으로 보이게: BANG → Insta 의 시온 참고 사진들 (insta_refs · 최대 6장), 없으면 BANG 프로필 사진 (저장소 사진만)"""
    refs = [p for p in (cfg.get('insta_refs') or []) if isinstance(p, str) and p]
    if not refs:
        refs = [cfg.get('photo') or cfg.get('call_photo') or '']
    out = []
    for ph in refs[:6]:
        if not ph or re.match(r'^(https?:|data:)', ph):
            continue
        try:
            data = vault.read_bytes(L.path(ph))
            out.append({'inlineData': {'mimeType': 'image/png' if ph.lower().endswith('.png') else 'image/jpeg', 'data': base64.b64encode(data).decode()}})
        except OSError as e:
            print(f'[시온 사진 못 읽음] {ph}: {e}')
    return out


def make_photo(cfg, desc, selfie, outfit=''):
    """나노바나나로 사진 한 장 → (바이트, mime) 또는 None. 키 순서는 다른 시온 기능과 같음 (Vertex 먼저)"""
    if str(L.AI(cfg, 'insta_img', 'on')) == 'off':
        return None
    own = (cfg.get('models') or {}).get('by_insta_img') or []
    models = list(dict.fromkeys(([own] if isinstance(own, str) else list(own)) + IMG_MODELS))
    first, paid = L.KEY_OF(cfg, 'insta', None)
    keys = L.api_keys(first, paid)
    style = L.P(cfg, 'insta_photo', PHOTO_STYLE)
    text = (f"인스타 게시물 사진 한 장을 만들어 줘.\n장면: {desc}\n스타일: {style}\n"
            + ("시온이 나오는 셀카야. 첨부한 사진(여러 장이면 모두 같은 사람 · 시온)이 있으면 그 사람과 같은 얼굴 · 머리 · 분위기로. 첨부 사진의 구도 · 옷 · 배경은 따라 하지 말고 위 장면대로.\n"
               + (f"시온 외형 (꼭 지켜. 태그 앞뒤 숫자::…:: 는 강조 정도, 음수는 그 특징을 빼라는 뜻): {look(cfg)}\n" if look(cfg) else '')
               + (f"오늘 옷: {outfit}\n" if outfit else "옷: 장면 · 시간 · 날씨에 어울리는 시온다운 옷.\n")
               if selfie else "시온이 직접 찍은 사진이라 시온은 안 나와 (시온이 본 장면).\n"))
    parts = [{'text': text}]
    if selfie and str(L.AI(cfg, 'insta_photo_ref', 'on')) != 'off':
        parts.extend(sion_ref(cfg))
    body = {'contents': [{'role': 'user', 'parts': parts}],
            'generationConfig': {'responseModalities': ['TEXT', 'IMAGE'], 'imageConfig': {'aspectRatio': '4:5'}},
            'safetySettings': L.SAFETY}
    for model in models:
        for name, key in keys:
            for _ in range(2):
                req = urllib.request.Request(L.api_url(name, model), data=json.dumps(body).encode(), method='POST',
                                             headers={'Content-Type': 'application/json', 'x-goog-api-key': key})
                t0 = time.time()
                try:
                    with urllib.request.urlopen(req, timeout=180) as r:
                        data = json.load(r)
                    for part in ((data.get('candidates') or [{}])[0].get('content') or {}).get('parts') or []:
                        d = part.get('inlineData') or part.get('inline_data')
                        if d and d.get('data'):
                            print(f'[사진] {model} · {name}')
                            usage.log(model, name, 'insta_img', data, img=1, t0=t0, text=desc)
                            return base64.b64decode(d['data']), d.get('mimeType') or d.get('mime_type') or 'image/png'
                    print(f'[사진 없음] {model} · {name}: {str(data)[:200]}')
                    usage.log(model, name, 'insta_img', data, err='사진 없이 답함', t0=t0)
                    break
                except urllib.error.HTTPError as e:
                    msg = e.read().decode(errors='replace')[:300]
                    print(f'[사진 실패] {model} · {name}: HTTP {e.code} {msg}')
                    usage.log(model, name, 'insta_img', err=f'HTTP {e.code} {L.usage_reason(e.code, msg)}', t0=t0)
                    if e.code == 400 and 'imageConfig' in body['generationConfig'] and re.search(r'image_?config|aspect', msg, re.I):
                        del body['generationConfig']['imageConfig']   # 비율 설정을 모르는 모델 → 빼고 한 번 더
                        continue
                    break
                except Exception as e:   # noqa: BLE001  시간 초과 등 → 다음 키
                    print(f'[사진 실패] {model} · {name}: {e}')
                    usage.log(model, name, 'insta_img', err=str(e)[:120], t0=t0)
                    break
    return None


def new_sion_post(feed, store, cfg, force_photo=False):
    """시온 게시물: 가끔은 사진 게시물(무엇을 찍었는지 설명 → 사이트에서 사진 카드로 · 메시지의 (사진: …) 과 같은 생각), 아니면 글 게시물(스레드처럼)"""
    t = L.now()
    mine = [p for p in feed['posts'] if p.get('by') == SION][-5:]
    photo = force_photo or random.random() < photo_chance(cfg)
    selfie = photo and random.random() < selfie_chance(cfg)
    wear = outfits(cfg)
    how = (('- 이번엔 시온이 나오는 셀카 게시물이야 (거울 셀카 · 팔 뻗은 셀카 등). photo 에 어디서 뭘 하며 찍었는지 한 문장.\n'
            + (f'- outfit: 아래 의상 목록에서 지금 상황에 맞는 [칸]의 옷을 골라 그대로 적어. 맞는 칸이 없으면 어울리는 옷을 지어서.\n# 의상 목록\n{wear}\n' if wear
               else '- outfit: 지금 시간 · 장소 · 날씨에 어울리는 시온다운 옷을 한 문장으로 (예: 검은 터틀넥에 회색 코트).\n')
            if selfie else
            '- 이번엔 사진 게시물이야. 시온이 직접 찍은 사진 한 장 (시온은 안 나옴): photo 에 무엇을 찍었는지 장면이 보이게 한 문장 (예: 퇴근길 차 안에서 찍은 노을 진 한강).\n')
           + '- text 는 그 사진에 붙이는 짧은 문구 0~2줄 (비워도 돼).'
           if photo else '- 이번엔 사진 없는 글 게시물이야 (스레드처럼): text 1~4줄. 시온의 하루 · 지금 하는 일 · 민정 생각 같은 것.')
    prompt = (f"지금은 {L.date_label(t.strftime('%Y-%m-%d'))} {t.strftime('%H:%M')}. 시온이 자기 인스타에 게시물을 하나 올려.\n\n"
              f"{feed_rule(cfg)}\n{how}\n\n"
              f"{context(store, cfg)}"
              f"# 시온이 전에 올린 게시물 (겹치지 않게)\n" + ('\n'.join(describe(p, False) for p in mine) or '(없음)') + '\n\n'
              '# 답하는 법\nJSON 하나만: ' + (('{"photo": "어디서 뭘 하며 찍은 셀카인지 한 문장", "outfit": "입은 옷", "text": "문구 (없으면 빈 글자)"}' if selfie else '{"photo": "무엇을 찍은 사진인지 한 문장", "text": "문구 (없으면 빈 글자)"}') if photo else '{"text": "게시물 문구 (줄바꿈은 \\n)"}'))
    v = ask(cfg, prompt)
    text = L.clean(str(v.get('text') or '')).strip()[:600]
    pic = re.sub(r'^\(?\s*사진\s*[:：]\s*', '', one_line(v.get('photo'), 200)).rstrip(')').strip() if photo else ''
    if not text and not pic:
        return None
    p = {'id': L.new_id('p'), 'by': SION, 'at': L.stamp(), 'text': text, 'likes': [], 'comments': []}
    op = {'t': 'post', 'p': p}
    if pic:
        p['pic'] = pic
        wear_now = one_line(v.get('outfit'), 300) if selfie else ''
        if selfie:
            p['selfie'] = True
            if wear_now:
                p['outfit'] = wear_now   # 다시 만들기에도 같은 옷
        got = make_photo(cfg, pic, selfie, wear_now)
        if got:
            data, mime = got
            path = IMG_DIR + L.now().strftime('%Y%m%d') + '-' + p['id'] + ('.png' if 'png' in mime else '.webp' if 'webp' in mime else '.jpg')
            p['img'] = path
            usage.note(ref=path)
            op['file'] = {'path': path, 'b64': base64.b64encode(data).decode()}   # apply 때 잠가서 저장
    return op


def make_ask(feed, store, cfg):
    op = new_sion_post(feed, store, cfg)
    return {'ops': [op]} if op else None


def make_tick(feed, store, cfg):
    """사이트에서 시온을 못 불렀을 때(토큰 없는 기기 등) 놓친 게시물에 반응 + 가끔 시온이 먼저 올림"""
    ops, cut = [], (L.now() - timedelta(days=2)).strftime('%Y-%m-%d %H:%M')
    mine = [x for x in feed['posts'] if x.get('by') == ME and kst(x.get('at'), '%Y-%m-%d %H:%M') >= cut][-2:] if on(cfg, 'insta_auto', 'on') else []
    for p in mine:
        seen = SION in (p.get('likes') or []) or any(c.get('by') == SION for c in p.get('comments') or [])
        if not seen:
            ops += react_to_post(feed, store, cfg, p)
    h = L.now().hour
    posted = posted_today(feed)
    # 하루 최소 ~ 최대: 최소를 못 채울 것 같으면 꼭 올리고, 최대를 채웠으면 안 올림
    if posted < daily_max(cfg) and 10 <= h <= 23 and (must_post(feed, cfg) or random.random() < post_chance(cfg)):
        op = new_sion_post(feed, store, cfg)
        if op:
            ops.append(op)
    return {'ops': ops} if ops else None


def apply(feed, patch):
    for op in patch.get('ops') or []:
        if op['t'] == 'post':
            if not post_of(feed, op['p']['id']):
                put_file(op.get('file'))
                feed['posts'].append(op['p'])
            continue
        p = post_of(feed, op.get('post'))
        if not p:
            continue   # 그 사이 지운 게시물
        if op['t'] == 'img':   # 사진 다시 만들기: 새 사진으로 바꾸고 예전 사진(시온 사진만)은 지움
            if put_file(op.get('file')):
                old = p.get('img') or ''
                p['img'] = op['file']['path']
                if old.startswith(IMG_DIR) and old != p['img'] and os.path.exists(L.path(old)):
                    os.remove(L.path(old))
            continue
        if op['t'] == 'like' and SION not in (p.get('likes') or []):
            p.setdefault('likes', []).append(SION)
            p.setdefault('likeAt', {})[SION] = op['at']
        elif op['t'] == 'comment':
            cs = p.setdefault('comments', [])
            to = op['c'].get('to')
            if op['c']['id'] not in {c.get('id') for c in cs} and (not to or op.get('free') or any(c.get('id') == to for c in cs)):
                cs.append(op['c'])
    feed['posts'].sort(key=lambda p: kst(p.get('at'), '%Y-%m-%d %H:%M:%S'))
    feed['updated_at'] = L.stamp()
    return feed


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('mode', choices=['post', 'comment', 'ask', 'tick', 'apply', 'reroll', 'fcomment', 'due'])
    ap.add_argument('patch', nargs='?')
    ap.add_argument('--id', default='')
    ap.add_argument('--cid', default='')
    ap.add_argument('--text', default='')
    ap.add_argument('--who', default='')
    ap.add_argument('--out')
    a = ap.parse_args()

    if a.mode == 'apply':
        patch = L.load(a.patch, None)
        if not patch:
            print('덧붙일 결과가 없어요.')
            return
        L.write(STORE, apply(load_feed(), patch))
        print('저장했어요.')
        return

    cfg = L.load(L.CONFIG, None)
    if not cfg:
        sys.exit(f'{L.CONFIG}을 읽지 못했어요.')
    if a.mode == 'due':   # letter.yml tick: 지금 인스타 확인을 깨울까 (0 = 깨움)
        due = tick_due(load_feed(), cfg)
        print('인스타 확인: ' + ('지금' if due else '아직'))
        sys.exit(0 if due else 1)
    usage.start('insta', a.mode)
    store, feed = L.load_store(), load_feed()
    if a.mode == 'post':
        patch = make_post(feed, store, cfg, a.id)
    elif a.mode == 'comment':
        patch = make_comment(feed, store, cfg, a.id, a.cid)
    elif a.mode == 'reroll':
        patch = make_reroll(feed, store, cfg, a.id)
    elif a.mode == 'fcomment':
        patch = make_fcomment(feed, store, cfg, a.id, a.cid, a.text, a.who)
    elif a.mode == 'ask':
        patch = make_ask(feed, store, cfg)
    else:
        patch = make_tick(feed, store, cfg)
    if patch and patch.get('ops') and a.out:
        L.write(a.out, patch)
        print('만들었어요.')


if __name__ == '__main__':
    main()
