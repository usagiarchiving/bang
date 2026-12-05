#!/usr/bin/env python3
"""prm/block.html 을 감싸서 완성 페이지 1개로 만들기.

  python3 tools/build_prm_page.py <배경 사진 커밋> [결과.html] [--local]

  - 결과는 html 파일 1개 (사진은 jsDelivr 주소로 불러옴)
  - --local 이면 사진 주소를 같은 폴더 파일로 바꿈 (Claude 미리보기 올릴 때)
  - 꾹 눌러 사진 바꾸기 같은 편집 기능 없음 — 보고 복사만 됨
"""
import re
import sys

args = [a for a in sys.argv[1:] if not a.startswith('--')]
local = '--local' in sys.argv
bg_commit = args[0]
out = args[1] if len(args) > 1 else 'prm/page.html'

block = open('prm/block.html', encoding='utf-8').read().strip()
cdn = 'https://cdn.jsdelivr.net/gh/usagiarchiving/white@%s/prm/' % bg_commit
if local:
    block = re.sub(r'https://cdn\.jsdelivr\.net/gh/usagiarchiving/white@[^/]+/prm/', '', block)
    cdn = ''

page = '''<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Prompt</title>
<style>
  :root { color-scheme: light; }
  html { background: #eef0ea; transition: background-color 400ms ease; }
  body { margin: 0; min-height: 100vh; overflow-x: clip; }
  main { padding: 40px 18px 96px; }
  /* 배경 2장: 정원(밝음) / 붉은 무대(어두움) — 어두운 페어로 넘기는 만큼 무대가 겹쳐 보임
     흐림은 사진 파일에 미리 넣어 둠 (화면에서 흐리면 아이폰에서 가장자리가 하얗게 빛남) */
  .bg { position: fixed; inset: 0; z-index: -1; overflow: hidden; pointer-events: none; }
  .bg i { position: absolute; inset: 0; background-position: center; background-size: cover; background-repeat: no-repeat; }
  .bg i::after { content: ""; position: absolute; inset: 0; }
  .bg-garden { background-image: url("%(cdn)sbg-garden-soft.webp"); }
  .bg-garden::after { background: linear-gradient(180deg, rgba(255,255,255,.52), rgba(255,255,255,.62)); }
  .bg-stage { background-color: #0b0606; background-image: url("%(cdn)sbg-stage.webp"); opacity: 0; will-change: opacity; }
  .bg-stage::after { background: linear-gradient(180deg, rgba(8,4,4,.42), rgba(8,4,4,.6)); }
</style>
</head>
<body>
<div class="bg" aria-hidden="true"><i class="bg-garden"></i><i class="bg-stage"></i></div>
<main>
%(block)s
</main>
<script>
  /* 블록이 알려 주는 만큼(0~1) 붉은 무대 배경을 겹침 — 손가락 따라 그대로 */
  (function () {
    var stage = document.querySelector('.bg-stage');
    document.addEventListener('prm:theme', function (e) {
      var d = Math.max(0, Math.min(1, e.detail.dark));
      stage.style.opacity = d.toFixed(3);
      document.documentElement.style.backgroundColor = d > .5 ? '#0b0606' : '';
    });
  })();
</script>
</body>
</html>
''' % {'cdn': cdn, 'block': block}

open(out, 'w', encoding='utf-8').write(page)
print('✓', out, len(page.encode()), 'bytes')
