"""AI 사용량 기록 (토끼굴 → AI → 사용량)

letter.py · insta.py 가 AI 를 부를 때마다 한 줄씩 모아 두고 (log), 실행이 끝나면 $RUNNER_TEMP/usage.json 에 씀.
워크플로의 저장 단계가 그 파일을 data/ai/usage.json 에 덧붙임 (잠금이 켜져 있으면 잠가서):

  python usage.py add <usage.json>     # 이번 실행 기록을 최신 data/ai/usage.json 에 덧붙임 (같은 건 두 번 안 붙음)
  (저장 단계가 못 붙인 기록 — 실패한 실행 등 — 은 워크플로 마지막 단계 usage-save.sh 가 따로 커밋)

data/ai/usage.json
  items: 최근 기록 (최대 KEEP 줄) — {id, at, wf, mode, cat, model, key, in, out, think, img, ok, err, ms, text(쓴 글 앞부분), ref(만든 사진 경로)}
  months: 달별 · 모델별 합계 (지워지지 않음) — {"2026-12": {"gemini-4-neon": {n, fail, in, out, think, img, unk, keys: {키: {n, in, out, think, img}}}}}
  in · out · think 가 null 이면 토큰 수를 모르는 기록 (사용량 기록을 시작하기 전, Actions 실행 기록에서 되살린 것)
"""
import atexit
import json
import os
import sys
import time
from datetime import datetime, timedelta, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import vault  # noqa: E402

FILE = 'data/ai/usage.json'
KEEP = 3000
TEXT_MAX = 600   # 한 줄에 남기는 글 길이
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
KST = timezone(timedelta(hours=9))
ITEMS = []
CTX = {'wf': '', 'mode': ''}
_n = [0]

KEY_SHORT = {'VERTEX_API_KEY': '버텍스', 'GEMINI_API_KEY_PAID': '유료 키', 'GEMINI_API_KEY': '1번 키',
             'GEMINI_API_KEY_2': '2번 키', 'GEMINI_API_KEY_3': '3번 키', 'GEMINI_API_KEY_4': '4번 키'}


def stamp():
    return datetime.now(KST).isoformat(timespec='seconds')


def start(wf, mode):
    CTX['wf'], CTX['mode'] = wf, mode or ''


def log(model, key, cat='', data=None, err='', img=0, t0=None, text='', ask='', why=''):
    """AI 를 한 번 부른 결과. data: 응답 JSON (usageMetadata 로 토큰 수) · err: 실패 이유 (있으면 실패) · text: 쓴 글 앞부분 (사용량 → 꾹 누르면 보임)
    ask: 실패했을 때 무엇을 하려던 건지 · why: 구글이 준 실패 메시지"""
    u = (data or {}).get('usageMetadata') or {}
    _n[0] += 1
    row = {'id': f"{int(time.time() * 1000):x}{os.getpid() % 997:03d}{_n[0]}", 'at': stamp(), 'wf': CTX['wf'], 'mode': CTX['mode'],
           'cat': cat or '', 'model': model, 'key': KEY_SHORT.get(key, key or ''), 'ok': not err}
    if data is not None:
        row['in'] = int(u.get('promptTokenCount') or 0)
        row['out'] = int(u.get('candidatesTokenCount') or 0)
        row['think'] = int(u.get('thoughtsTokenCount') or 0)
    if img:
        row['img'] = img
    if err:
        row['err'] = str(err)[:300]
        if ask:   # 뭘 하려다 실패했는지 (부탁 첫머리)
            row['ask'] = str(ask)[:200]
        if why:   # 구글이 돌려준 이유 원문
            row['why'] = str(why)[:240]
    if t0:
        row['ms'] = int((time.time() - t0) * 1000)
    if text and not err:
        row['text'] = str(text)[:TEXT_MAX]
    ITEMS.append(row)


def note(**kw):
    """방금 기록한 줄에 덧붙임 (예: 만든 사진을 저장한 경로 ref)"""
    if ITEMS:
        ITEMS[-1].update({k: v for k, v in kw.items() if v})


@atexit.register
def _dump():
    if not ITEMS:
        return
    tmp = os.environ.get('RUNNER_TEMP') or ''
    if not tmp:
        return
    p = os.path.join(tmp, 'usage.json')
    old = []
    try:
        with open(p, encoding='utf-8') as f:
            old = json.load(f)
    except (OSError, ValueError):
        pass
    with open(p, 'w', encoding='utf-8') as f:
        json.dump(old + ITEMS, f, ensure_ascii=False)


def month_add(months, r):
    m = months.setdefault(r['at'][:7], {}).setdefault(r.get('model') or '?', {'n': 0, 'fail': 0, 'in': 0, 'out': 0, 'think': 0, 'img': 0, 'unk': 0})
    if r.get('ok'):
        m['n'] += 1
    else:
        m['fail'] += 1
    if r.get('in') is None and r.get('ok'):
        m['unk'] += 1   # 토큰 수를 모르는 기록
    for k in ('in', 'out', 'think', 'img'):
        m[k] += int(r.get(k) or 0)
    if r.get('ok'):   # 키별 (무료 키는 요금 0 으로 셈)
        kk = m.setdefault('keys', {}).setdefault(r.get('key') or '?', {'n': 0, 'in': 0, 'out': 0, 'think': 0, 'img': 0})
        kk['n'] += 1
        for k in ('in', 'out', 'think', 'img'):
            kk[k] += int(r.get(k) or 0)


def merge(cur, rows):
    cur = cur if isinstance(cur, dict) else {}
    items = cur.get('items') or []
    months = cur.get('months') or {}
    seen = {r.get('id') for r in items}
    for r in rows:
        if not isinstance(r, dict) or r.get('id') in seen:
            continue
        seen.add(r.get('id'))
        items.append(r)
        month_add(months, r)
    items.sort(key=lambda r: r.get('at') or '')
    cur['items'] = items[-KEEP:]
    cur['months'] = months
    cur['updated_at'] = stamp()
    return cur


BACKFILL = '.github/ai-usage-backfill.json'   # 사용량 기록을 시작하기 전 기록 (Actions 실행 기록에서 되살린 것) — 한 번 덧붙이고 지움


def add(src):
    rows = []
    try:
        with open(src, encoding='utf-8') as f:
            rows = json.load(f)
    except (OSError, ValueError):
        pass
    bf = os.path.join(ROOT, BACKFILL)
    if os.path.exists(bf):
        try:
            with open(bf, encoding='utf-8') as f:
                rows = json.load(f) + rows
        except ValueError:
            pass
        os.remove(bf)
    if not rows:
        print('덧붙일 사용량이 없어요.')
        return False
    p = os.path.join(ROOT, FILE)
    try:
        cur = vault.read_json(p)
    except FileNotFoundError:
        cur = {}
    os.makedirs(os.path.dirname(p), exist_ok=True)
    vault.write_json(p, merge(cur, rows))
    print(f'사용량 {len(rows)}줄 기록')
    return True


if __name__ == '__main__':
    if len(sys.argv) >= 3 and sys.argv[1] == 'add':
        sys.exit(0 if add(sys.argv[2]) else 1)
    else:
        print(__doc__)
