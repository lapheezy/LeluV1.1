#!/usr/bin/env bash
# H1.5.1 executable evidence: one writer process, one verifier process.
# Both run the real production modules against a real runtime store file.
set -uo pipefail
cd "$(dirname "$0")/../.." || exit 2
mkdir -p docs/missions/h1-5-1/evidence

LOG="docs/missions/h1-5-1/evidence/verification-run.log"
: > "$LOG"

run() {
  local phase="$1"
  local started finished ms code
  started="$(date +%s%3N)"
  npx tsx scripts/h1-5-1/verify-real-autonomous-mutation.ts "$phase" 2>&1 | tee -a "$LOG"
  code="${PIPESTATUS[0]}"
  finished="$(date +%s%3N)"
  ms=$((finished - started))
  printf '%s\t%s\t%s\n' "$phase" "$code" "$ms" >> docs/missions/h1-5-1/evidence/verification-runs.tsv
  printf 'H1.5.1 %s: exit %s in %s ms\n' "$phase" "$code" "$ms" | tee -a "$LOG"
  return "$code"
}

printf 'phase\texit\twall_ms\n' > docs/missions/h1-5-1/evidence/verification-runs.tsv
run write
write_code=$?
run verify
verify_code=$?

printf 'H1.5.1 summary: write=%s verify=%s\n' "$write_code" "$verify_code" | tee -a "$LOG"
if [ "$write_code" -ne 0 ] || [ "$verify_code" -ne 0 ]; then
  exit 1
fi
