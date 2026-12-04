"""하비에르 롤플레잉 (category/javier) — 서술 + 대사로 이어 쓰는 롤플레잉
  python rp.py reply   --out patch.json   마지막 내 글에 이어 씀
  python rp.py regen   --out patch.json   마지막 하비에르 글을 다시 씀
  python rp.py cont    --out patch.json   내 글 없이 이어서 씀
  python rp.py apply   patch.json         결과를 javier/story.json 에 덧붙임 (최신 파일 기준)
설정·캐릭터 시트: javier/config.json (사이트 → 설정에서 고침) · 기록: javier/story.json
Gemini 호출·키·암호화는 letter.py 것을 그대로 씀"""
import argparse
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import letter as L  # noqa: E402

STORY = 'javier/story.json'
CONFIG = 'javier/config.json'
KEEP_RAW = 40          # 프롬프트에 그대로 넣는 최근 글 수
SUMMARY_EVERY = 20     # 요약 안 된 옛 글이 이만큼 쌓이면 요약에 합침

STATUS_KEYS = [
    ('date', '날짜'), ('time', '시각'), ('location', '장소'), ('weather', '날씨'),
    ('npcMood', 'NPC 기분'), ('npcThought', 'NPC 속마음 한 줄'), ('npcOutfit', 'NPC 복장'), ('npcPose', 'NPC 자세'),
    ('pcPose', 'PC 자세(보이는 그대로만)'), ('scheduleNow', 'NPC 지금 할 일'), ('scheduleNext', 'NPC 다음 할 일'),
    ('npcWants', 'NPC 하고 싶은 것 (줄바꿈으로 2~3개)'), ('promises', '둘 사이 약속 (없으면 없음)'),
    ('npcDiary', 'NPC 오늘 일기 2~3문장'), ('npcMemo', 'NPC 메모 한 줄'), ('tmi', 'NPC TMI 한 줄'),
]

DEF_STYLE = '''- 소설처럼 서술과 대사를 섞어 써. NPC는 3인칭, PC는 '당신'으로 부름.
- 대사는 큰따옴표 "…" 로, 서술은 문단으로. 문단 사이는 빈 줄.
- PC의 대사·행동·생각·감정은 절대 대신 쓰지 마. PC가 쓴 행동의 결과와 NPC·주변의 반응만 써.
- 같은 표현·어미·문장 구조를 반복하지 마. 오감과 구체적인 행동으로 보여 줘.
- 장면을 끝맺지 말고 PC가 반응할 여지를 남겨.
- *OOC: …* 로 온 지시는 이야기 밖의 요청이야. 거기에 대답하지 말고 지시대로 써.'''


def strip_html(s):
    s = re.sub(r'(?is)<(script|style)[^>]*>.*?</\1>', ' ', s or '')
    s = re.sub(r'(?i)<br\s*/?>|</(div|p|li|h\d)>', '\n', s)
    s = re.sub(r'<[^>]+>', ' ', s)
    s = L.html.unescape(s)
    s = re.sub(r'[ \t]+', ' ', s)
    return re.sub(r'\n\s*\n+', '\n', s).strip()


def C(cfg, k, d=''):
    v = cfg.get(k)
    return d if v in (None, '') else v


def system_prompt(cfg):
    npc = C(cfg, 'name', 'NPC')
    pc = (cfg.get('pc') or {})
    parts = [f"너는 롤플레잉의 NPC '{npc}'와 그 주변 세계를 연기하는 작가야. 상대(PC)는 '{C(pc, 'name', '당신')}'."]
    if C(cfg, 'sheet'):
        parts.append('# NPC 설정\n' + strip_html(cfg['sheet']))
    if C(pc, 'profile'):
        parts.append('# PC 설정\n' + strip_html(pc['profile']))
    if C(cfg, 'world'):
        parts.append('# 세계관·로어\n' + strip_html(cfg['world']))
    if C(cfg, 'relation'):
        parts.append('# 지금 관계\n' + cfg['relation'])
    parts.append('# 쓰는 법\n' + C(cfg, 'style', DEF_STYLE))
    n = int(L.num(C(cfg, 'length', 1200), 1200))
    parts.append(f'# 분량\n- 한 번에 {int(n * 0.7)}~{n}자 정도.')
    return '\n\n'.join(parts)


def history(story, n=KEEP_RAW):
    who = lambda m: 'PC' if m['from'] == 'me' else 'NPC'
    return '\n\n'.join(f"[{who(m)}]\n{m['text']}" for m in story['msgs'][-n:])


def last_status(story):
    for m in reversed(story['msgs']):
        if m.get('status'):
            return m['status']
    return None


def make(story, cfg, mode):
    msgs = story['msgs']
    if mode == 'regen':
        if not msgs or msgs[-1]['from'] != 'ai':
            print('다시 쓸 글이 없어요.')
            return None
        replace = msgs[-1]['id']
        story = dict(story, msgs=msgs[:-1])
    else:
        replace = None
        if mode == 'reply' and (not msgs or msgs[-1]['from'] != 'me'):
            print('이어 쓸 내 글이 없어요.')
            return None
    st = last_status(story)
    status_on = cfg.get('status', True) is not False
    want = '\n'.join(f'  "{k}": "{d}"' for k, d in STATUS_KEYS)
    prompt = (
        (f"# 지난 이야기 요약\n{story['memory']['summary']}\n\n" if story['memory'].get('summary') else '')
        + (f"# 직전 상태\n{L.json.dumps(st, ensure_ascii=False)}\n\n" if st else '')
        + f"# 최근 이야기 (마지막이 가장 최근)\n{history(story) or '(아직 없음. 첫 장면을 열어.)'}\n\n"
        + ('# 지금 할 일\n- PC의 마지막 글에 이어서 NPC 차례를 써.\n' if story['msgs'] and story['msgs'][-1]['from'] == 'me'
           else '# 지금 할 일\n- PC 입력 없이 장면을 조금 더 이어 써. PC 대신 행동하지 마.\n')
        + ('\n# 출력 (JSON 하나만)\n{\n  "text": "본문 (서술 + 대사)",\n  "status": {\n' + want + '\n  }\n}\n'
           '- status 는 본문이 끝난 시점 기준. 시간·장소는 직전 상태에서 자연스럽게 이어지게.\n' if status_on
           else '\n# 출력\n- 본문만.\n'))
    models = C(cfg, 'models', None) or ['gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']
    think = C(cfg, 'think', 'medium')
    n = int(L.num(C(cfg, 'length', 1200), 1200))
    text, model = L.gemini(models, system_prompt(cfg), prompt, max_tokens=max(4096, n * 4), temperature=float(L.num(C(cfg, 'temperature', 1.0), 1.0)),
                           json_mode=status_on, think=think)
    status = None
    if status_on:
        out = L.parse_json(text, dict) or {'text': text}
        text = str(out.get('text') or '').strip()
        status = out.get('status') if isinstance(out.get('status'), dict) else None
    if not text:
        sys.exit('빈 글이 왔어요.')
    item = {'id': L.new_id('j'), 'from': 'ai', 'text': text.strip(), 'at': L.stamp(), 'model': model}
    if status:
        item['status'] = {k: str(v) for k, v in status.items() if v not in (None, '')}
    patch = {'add': item}
    if replace:
        patch['replace'] = replace
    mem = summarize(story, cfg)
    if mem:
        patch['memory'] = mem
    return patch


def summarize(story, cfg):
    """프롬프트에 그대로 안 들어가는 옛 글이 쌓이면 요약에 합침"""
    msgs = story['msgs']
    upto = story['memory'].get('upto') or ''
    old = [m for m in msgs[:-KEEP_RAW] if m['at'] > upto]
    if len(old) < SUMMARY_EVERY:
        return None
    text = '\n\n'.join(f"[{'PC' if m['from'] == 'me' else 'NPC'}] {m['text']}" for m in old)
    prompt = (f"# 지금까지 요약\n{story['memory'].get('summary') or '(없음)'}\n\n# 그 뒤 이야기\n{text}\n\n"
              '위를 합쳐서 이야기 요약을 새로 써. 사건 순서, 관계 변화, 약속, 중요한 대사·물건·장소, 풀리지 않은 일을 빠짐없이. 2000자 안.')
    s, _ = L.gemini(['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'], '너는 롤플레잉 기록을 정확히 요약하는 비서야.', prompt,
                    max_tokens=4096, temperature=0.3, think='low')
    return {'summary': s.strip(), 'upto': old[-1]['at'], 'at': L.stamp()}


def apply(story, patch):
    msgs = story['msgs']
    if patch.get('replace'):
        msgs[:] = [m for m in msgs if m['id'] != patch['replace']]
    add = patch.get('add')
    if add and add['id'] not in {m['id'] for m in msgs}:
        msgs.append(add)
    if patch.get('memory'):
        story['memory'] = patch['memory']
    story['updated_at'] = L.stamp()
    return story


def load_story():
    s = L.load(STORY, {}) or {}
    s.setdefault('msgs', [])
    s.setdefault('memory', {})
    return s


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('mode', choices=['reply', 'regen', 'cont', 'apply'])
    ap.add_argument('patch', nargs='?')
    ap.add_argument('--out')
    a = ap.parse_args()
    if a.mode == 'apply':
        patch = L.load(a.patch, None)
        if patch:
            L.write(STORY, apply(load_story(), patch))
            print('저장했어요.')
        return
    cfg = L.load(CONFIG, {}) or {}
    patch = make(load_story(), cfg, a.mode)
    if patch and a.out:
        L.write(a.out, patch)
        print('만들었어요.')


if __name__ == '__main__':
    main()
