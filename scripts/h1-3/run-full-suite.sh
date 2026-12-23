#!/usr/bin/env bash
# ==========================================================
# LÉLU — H1.3 FULL-SUITE RUNNER
#
# Runs every test file INDIVIDUALLY and records one row per
# file, so the mission record can distinguish passed, failed,
# skipped, blocked and unexecuted suites instead of reporting
# a single aggregate number.
#
# Usage: scripts/h1-3/run-full-suite.sh <label> [file...]
#   label   baseline | after      (names the output file)
#   file    optional explicit file list; default is the full
#           inventory from package.json's test script.
#
# Output: docs/missions/h1-3/evidence/suite-<label>.tsv
#   file <TAB> status <TAB> duration_ms <TAB> tests <TAB> pass <TAB> fail <TAB> skipped <TAB> detail
#
# status is: PASS | FAIL | TIMEOUT | ERROR | UNEXECUTED
# ==========================================================
set -u

LABEL="${1:-baseline}"
shift || true

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT" || exit 1

OUT_DIR="docs/missions/h1-3/evidence"
mkdir -p "$OUT_DIR"
OUT="$OUT_DIR/suite-$LABEL.tsv"
LOG="$OUT_DIR/suite-$LABEL.log"

# The inventory the project's own `npm test` uses, minus the live-only suite
# that package.json runs separately as `npm run test:live`.
if [ "$#" -gt 0 ]; then
  FILES=("$@")
else
  mapfile -t FILES < <(ls tests/*.test.ts tests/*.test.tsx 2>/dev/null | grep -v autonomy-end-to-end | sort)
fi

PER_FILE_TIMEOUT="${PER_FILE_TIMEOUT:-180}"

printf 'file\tstatus\tduration_ms\ttests\tpass\tfail\tskipped\tdetail\n' > "$OUT"
: > "$LOG"

run_one() {
  local file="$1"
  local started ended duration raw status tests pass fail skipped detail
  started=$(date +%s%3N)
  raw="$(timeout "$PER_FILE_TIMEOUT" npx tsx --tsconfig tsconfig.test.json \
      --import ./tests/support/ignore-css.mjs --test "$file" 2>&1)"
  local code=$?
  ended=$(date +%s%3N)
  duration=$((ended - started))

  # node:test reports "<marker> tests 19" / "<marker> pass 19" (the marker is
  # a Unicode information sign), so match the labelled count at line end.
  pick() { printf '%s' "$raw" | grep -E "[[:space:]]$1 [0-9]+$" | tail -1 | grep -oE '[0-9]+$'; }
  tests=$(pick tests)
  pass=$(pick pass)
  fail=$(pick fail)
  skipped=$(pick skipped)
  tests=${tests:-0}; pass=${pass:-0}; fail=${fail:-0}; skipped=${skipped:-0}

  case "$code" in
    0) status="PASS" ;;
    124) status="TIMEOUT" ;;
    1) if [ "$pass" -gt 0 ] || [ "$fail" -gt 0 ]; then status="FAIL"; else status="ERROR"; fi ;;
    *) status="ERROR" ;;
  esac

  detail=$(printf '%s' "$raw" | grep -E 'not ok|Error:|Cannot find|ENOENT|SyntaxError|heap out of memory' | head -3 | tr '\t' ' ' | tr '\n' ';' | cut -c1-400)

  {
    printf '%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\n' \
      "$file" "$status" "$duration" "$tests" "$pass" "$fail" "$skipped" "$detail"
    printf '\n===== %s (%s) =====\n%s\n' "$file" "$status" "$raw"
  } >> "$OUT.rows" 2>/dev/null
  printf '%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\n' \
    "$file" "$status" "$duration" "$tests" "$pass" "$fail" "$skipped" "$detail" >> "$OUT"
  {
    printf '\n===== %s (%s) =====\n' "$file" "$status"
    printf '%s\n' "$raw"
  } >> "$LOG"
  printf '%s %s\n' "$status" "$file"
}

: > "$OUT.rows"
for file in "${FILES[@]}"; do
  run_one "$file"
done

echo "--- summary ($LABEL) ---"
awk -F'\t' 'NR>1{c[$2]++} END{for (k in c) printf "%s %d\n", k, c[k]}' "$OUT" | sort
echo "rows: $(($(wc -l < "$OUT") - 1))  -> $OUT"
