#!/usr/bin/env bash
# How hard a walk is, by who's playing (src/sim/bots.ts): 100 walks for each, side by side.
#   pnpm balance ["typical careful"] ["short normal long"] [first seed]
one() {
  VITE_PLAYER=$1 VITE_LENGTH=$2 VITE_SEED=$3 pnpm vitest run --maxWorkers=1 --silent=false \
    --reporter=verbose src/sim/balance.test.ts 2>&1 | grep -E "won |Error|FAIL"
}
export -f one
for who in ${1:-typical careful ignores sociable}; do
  for length in ${2:-normal}; do echo "$who $length ${3:-1}"; done
done | xargs -P 4 -L 1 bash -c 'one "$@"' _
