#!/usr/bin/env bash
# H1.6 WP02 executable evidence: one cognition run, then one verifier process.
# Both read the real working tree; the second must reproduce the first.
set -uo pipefail
cd "$(dirname "$0")/../.." || exit 2
mkdir -p docs/missions/h1-6/evidence

LOG="docs/missions/h1-6/evidence/verification-run.log"
: > "$LOG"
printf 'phase\texit\twall_ms\n' > docs/missions/h1-6/evidence/verification-runs.tsv

run() {
  local phase="$1"
  shift
  local started finished ms code
  started="$(date +%s%3N)"
  ./node_modules/.bin/tsx scripts/h1-6/run-cognition.ts "$@" 2>&1 | tee -a "$LOG"
  code="${PIPESTATUS[0]}"
  finished="$(date +%s%3N)"
  ms=$((finished - started))
  printf '%s\t%s\t%s\n' "$phase" "$code" "$ms" >> docs/missions/h1-6/evidence/verification-runs.tsv
  printf 'H1.6 %s: exit %s in %s ms\n' "$phase" "$code" "$ms" | tee -a "$LOG"
  return "$code"
}

run cognition
cognition_code=$?
run verify --verify
verify_code=$?

printf 'H1.6 summary: cognition=%s verify=%s\n' "$cognition_code" "$verify_code" | tee -a "$LOG"
if [ "$cognition_code" -ne 0 ] || [ "$verify_code" -ne 0 ]; then
  exit 1
fi
