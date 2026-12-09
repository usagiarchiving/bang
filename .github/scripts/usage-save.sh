#!/bin/bash
# AI 사용량: 저장 단계가 못 붙인 기록(실패한 실행 · 바뀐 게 없는 실행)이 남아 있으면 data/ai/usage.json 에 따로 커밋
f="$RUNNER_TEMP/usage.json"
[ -f "$f" ] || [ -f .github/ai-usage-backfill.json ] || { echo '사용량 기록 없음'; exit 0; }
git config user.name 'sion-bot'
git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
for i in 1 2 3 4 5; do
  git fetch -q origin "${GITHUB_REF_NAME}"
  git reset -q --hard FETCH_HEAD
  python .github/scripts/usage.py add "$f" || exit 0
  python .github/scripts/vault.py assert-sealed data/ai/usage.json
  git add -A data/ai; git add -u .github
  git diff --cached --quiet && { rm -f "$f"; exit 0; }
  git commit -q -m 'AI 사용량'
  if git push -q origin "HEAD:${GITHUB_REF_NAME}"; then rm -f "$f"; exit 0; fi
  sleep $((i * 3))
done
exit 1
