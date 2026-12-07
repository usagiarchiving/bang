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
  · 시온 사진 게시물 = {'pic': '무엇을 찍었는지'} (실제 사진 대신 사이트에서 사진 카드로)
"""
import argparse
import base64
import os
import random
import re
import sys
from datetime import timedelta

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import letter as L  # noqa: E402  시온 캐릭터 · Gemini · 기억 · 저장소 읽기/쓰기 그대로
import vault  # noqa: E402

STORE = 'minjung/insta.json'
SION, ME = 'sion', 'minjung'      # category/insta/insta.js 와 같은 계정 키
# BANG → Insta '인스타 말투 · 규칙' 이 비어 있을 때 (사이트 BANG 에도 같은 기본값이 보임)
RULE_DEFAULT = """- 민정과 시온 둘만 서로 팔로우하는 비공개 인스타 계정이야. 다른 사람은 없어.
- 댓글 · 답글은 메신저 말풍선이 아니라 인스타 댓글이야: 한 줄, 1~2문장, 짧게. 줄바꿈 없이.
- 행동 묘사(*…*), 괄호 설명, (사진: …) 은 쓰지 마. 해시태그는 거의 쓰지 말고, 이모지는 가끔 하나 정도.
- 시온 말투 그대로 (민정한테는 여보 · 반말/존댓말은 평소대로)."""


def feed_rule(cfg):
    return '# 지금 상황: 인스타그램\n' + L.P(cfg, 'insta', RULE_DEFAULT)


def on(cfg, k, d):
    return str(L.AI(cfg, k, d)) != 'off'


def photo_chance(cfg):
    return max(0.0, min(1.0, L.num(L.AI(cfg, 'insta_photo_chance', 50), 50) / 100))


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
    kind = ' (사진 · 아래 첨부)' if p.get('img') else f" (사진: {p['pic']})" if p.get('pic') else ' (글 게시물)'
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
    if not p.get('img') or re.match(r'^(https?:|data:)', p['img']):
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


def new_sion_post(feed, store, cfg):
    """시온 게시물: 가끔은 사진 게시물(무엇을 찍었는지 설명 → 사이트에서 사진 카드로 · 메시지의 (사진: …) 과 같은 생각), 아니면 글 게시물(스레드처럼)"""
    t = L.now()
    mine = [p for p in feed['posts'] if p.get('by') == SION][-5:]
    photo = random.random() < photo_chance(cfg)
    how = ('- 이번엔 사진 게시물이야. 시온이 직접 찍은 사진 한 장: photo 에 무엇을 찍었는지 장면이 보이게 한 문장 (예: 퇴근길 차 안에서 찍은 노을 진 한강).\n'
           '- text 는 그 사진에 붙이는 짧은 문구 0~2줄 (비워도 돼).'
           if photo else '- 이번엔 사진 없는 글 게시물이야 (스레드처럼): text 1~4줄. 시온의 하루 · 지금 하는 일 · 민정 생각 같은 것.')
    prompt = (f"지금은 {L.date_label(t.strftime('%Y-%m-%d'))} {t.strftime('%H:%M')}. 시온이 자기 인스타에 게시물을 하나 올려.\n\n"
              f"{feed_rule(cfg)}\n{how}\n\n"
              f"{context(store, cfg)}"
              f"# 시온이 전에 올린 게시물 (겹치지 않게)\n" + ('\n'.join(describe(p, False) for p in mine) or '(없음)') + '\n\n'
              '# 답하는 법\nJSON 하나만: ' + ('{"photo": "무엇을 찍은 사진인지 한 문장", "text": "문구 (없으면 빈 글자)"}' if photo else '{"text": "게시물 문구 (줄바꿈은 \\n)"}'))
    v = ask(cfg, prompt)
    text = L.clean(str(v.get('text') or '')).strip()[:600]
    pic = re.sub(r'^\(?\s*사진\s*[:：]\s*', '', one_line(v.get('photo'), 200)).rstrip(')').strip() if photo else ''
    if not text and not pic:
        return None
    p = {'id': L.new_id('p'), 'by': SION, 'at': L.stamp(), 'text': text, 'likes': [], 'comments': []}
    if pic:
        p['pic'] = pic
    return {'t': 'post', 'p': p}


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
    today = L.now().strftime('%Y-%m-%d')
    posted = any(p.get('by') == SION and kst(p.get('at'), '%Y-%m-%d') == today for p in feed['posts'])
    if not posted and 10 <= h <= 23 and random.random() < post_chance(cfg):
        op = new_sion_post(feed, store, cfg)
        if op:
            ops.append(op)
    return {'ops': ops} if ops else None


def apply(feed, patch):
    for op in patch.get('ops') or []:
        if op['t'] == 'post':
            if not post_of(feed, op['p']['id']):
                feed['posts'].append(op['p'])
            continue
        p = post_of(feed, op.get('post'))
        if not p:
            continue   # 그 사이 지운 게시물
        if op['t'] == 'like' and SION not in (p.get('likes') or []):
            p.setdefault('likes', []).append(SION)
            p.setdefault('likeAt', {})[SION] = op['at']
        elif op['t'] == 'comment':
            cs = p.setdefault('comments', [])
            to = op['c'].get('to')
            if op['c']['id'] not in {c.get('id') for c in cs} and (not to or any(c.get('id') == to for c in cs)):
                cs.append(op['c'])
    feed['posts'].sort(key=lambda p: kst(p.get('at'), '%Y-%m-%d %H:%M:%S'))
    feed['updated_at'] = L.stamp()
    return feed


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('mode', choices=['post', 'comment', 'ask', 'tick', 'apply'])
    ap.add_argument('patch', nargs='?')
    ap.add_argument('--id', default='')
    ap.add_argument('--cid', default='')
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
    store, feed = L.load_store(), load_feed()
    if a.mode == 'post':
        patch = make_post(feed, store, cfg, a.id)
    elif a.mode == 'comment':
        patch = make_comment(feed, store, cfg, a.id, a.cid)
    elif a.mode == 'ask':
        patch = make_ask(feed, store, cfg)
    else:
        patch = make_tick(feed, store, cfg)
    if patch and patch.get('ops') and a.out:
        L.write(a.out, patch)
        print('만들었어요.')


if __name__ == '__main__':
    main()
