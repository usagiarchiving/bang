"""하시온 인스타 (category/insta) — 시온의 좋아요 · 댓글 · 답글 · 게시물 (GitHub Actions에서 실행)

  python insta.py post    --id <게시물 id>              --out p.json   # 민정이 올린 게시물에 좋아요 · 댓글
  python insta.py comment --id <게시물 id> --cid <댓글 id> --out p.json  # 민정 댓글에 답글
  python insta.py ask                                  --out p.json   # 시온이 새 게시물 (사이트 ☆ 버튼)
  python insta.py tick                                 --out p.json   # 하루 몇 번: 놓친 게시물에 반응 · 가끔 시온이 먼저 올림
  python insta.py apply p.json   # 만든 결과를 최신 minjung/insta.json 에 덧붙임 (같은 건 두 번 안 붙음)

캐릭터 · 키 · 모델은 메시지와 같은 것 (letter.py · minjung/sion.json) — 열쇠는 저장소 Secrets 에만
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
TICK_POST_CHANCE = 0.3            # tick 한 번에 시온이 먼저 올릴 확률 (하루 한 개까지)
FEED_RULE = """# 지금 상황: 인스타그램
- 민정과 시온 둘만 서로 팔로우하는 비공개 인스타 계정이야. 다른 사람은 없어.
- 댓글 · 답글은 메신저 말풍선이 아니라 인스타 댓글이야: 한 줄, 1~2문장, 짧게. 줄바꿈 없이.
- 행동 묘사(*…*), 괄호 설명, (사진: …) 은 쓰지 마. 해시태그는 거의 쓰지 말고, 이모지는 가끔 하나 정도.
- 시온 말투 그대로 (민정한테는 여보 · 반말/존댓말은 평소대로)."""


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
    out = [f"[{kst(p.get('at'))}] {who(p.get('by'))}의 게시물"
           + (' (사진 · 아래 첨부)' if p.get('img') else ' (글 게시물)') + f": {p.get('text') or '(문구 없음)'}"]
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


def context(store):
    return (f"# 기억\n{L.memory(store)}\n\n"
            f"# 최근 메시지 (참고 · 인스타에서 그대로 이어 말하진 말 것)\n{L.chat_history(store, 10) or '(없음)'}\n\n")


def ask(cfg, prompt, images=None):
    text, model = L.gemini(cfg['models']['light'], L.system_prompt(cfg), prompt, max_tokens=4096, images=images, cat='chat', cfg=cfg)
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
              f"{FEED_RULE}\n\n{context(store)}"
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
              f"{FEED_RULE}\n\n{context(store)}"
              f"# 게시물과 댓글 (마지막이 방금 단 민정 댓글)\n{describe(p)}\n\n"
              '# 답하는 법\nJSON 하나만: {"reply": "답글 한 줄"}')
    text = one_line(ask(cfg, prompt, image(p)).get('reply'))
    return {'ops': [comment(pid, text, cid)]} if text else None


def new_sion_post(feed, store, cfg):
    t = L.now()
    mine = [p for p in feed['posts'] if p.get('by') == SION][-5:]
    prompt = (f"지금은 {L.date_label(t.strftime('%Y-%m-%d'))} {t.strftime('%H:%M')}. 시온이 자기 인스타에 게시물을 하나 올려.\n\n"
              f"{FEED_RULE}\n- 게시물 문구는 1~4줄. 시온의 하루 · 지금 하는 일 · 민정 생각 같은 것. 사진은 못 올리니 글 게시물.\n\n"
              f"{context(store)}"
              f"# 시온이 전에 올린 게시물 (겹치지 않게)\n" + ('\n'.join(describe(p, False) for p in mine) or '(없음)') + '\n\n'
              '# 답하는 법\nJSON 하나만: {"text": "게시물 문구 (줄바꿈은 \\n)"}')
    text = L.clean(str(ask(cfg, prompt).get('text') or '')).strip()[:600]
    if not text:
        return None
    return {'t': 'post', 'p': {'id': L.new_id('p'), 'by': SION, 'at': L.stamp(), 'text': text, 'likes': [], 'comments': []}}


def make_ask(feed, store, cfg):
    op = new_sion_post(feed, store, cfg)
    return {'ops': [op]} if op else None


def make_tick(feed, store, cfg):
    """사이트에서 시온을 못 불렀을 때(토큰 없는 기기 등) 놓친 게시물에 반응 + 가끔 시온이 먼저 올림"""
    ops, cut = [], (L.now() - timedelta(days=2)).strftime('%Y-%m-%d %H:%M')
    for p in [x for x in feed['posts'] if x.get('by') == ME and kst(x.get('at'), '%Y-%m-%d %H:%M') >= cut][-2:]:
        seen = SION in (p.get('likes') or []) or any(c.get('by') == SION for c in p.get('comments') or [])
        if not seen:
            ops += react_to_post(feed, store, cfg, p)
    h = L.now().hour
    today = L.now().strftime('%Y-%m-%d')
    posted = any(p.get('by') == SION and kst(p.get('at'), '%Y-%m-%d') == today for p in feed['posts'])
    if not posted and 10 <= h <= 23 and random.random() < TICK_POST_CHANCE:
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
