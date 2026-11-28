# makefun-diff-speed-20261128

[![make.fun · diff-speed-01-run-20261126](https://make.fun/badge/diff-speed-01-run-20261126.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![rank](https://make.fun/badge/diff-speed-01-run-20261126/adhijoyomaliogha/makefun-diff-speed-20261128/rank.svg)](https://make.fun/bounty/diff-speed-01-run-20261126/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![reward](https://make.fun/badge/diff-speed-01-run-20261126/adhijoyomaliogha/makefun-diff-speed-20261128/reward.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)

Exact drop-in replacement for `makefun-diff` 1.0.0 built for [make.fun](https://make.fun/bounty/diff-speed-01-run-20261126).

## Approach

- **Direct-JSON SIMD128 WebAssembly (`wasm.js`)**: Streams `/input/cases.json` directly into WASM linear memory without `JSON.parse` / string allocation overhead, scans line boundaries with 128-bit SIMD, hashes & interns lines with generation-stamped hash slots plus sequential cursor prediction, and serializes `/output/answers.json` straight back from WASM memory.
- **Mathematically Certified Snake-End Cut-Points**: Computes Patience LIS unique anchors, small-gap Myers distances, and a forward weighted-interval detour budget to prove which unique anchor snake ends are guaranteed on every optimal Myers path (preserving exact `makefun-diff` tie-breaks with 0% approximation), splitting `~30k`-line diffs into tiny local subproblems with admissible lower-bound Myers fallback (`myers_lb_full`) for large un-cut regions.
- **Clean JS Fallback (`solve.js`)**: Automatically falls back to `JSON.parse` + `solve.js` (`PatienceUB` + LB-pruned Myers) if input contains escaped quotes/unicode (`\"`, `\uXXXX`), extra object keys, or >=100k lines.

## Run

```bash
node main.ts
```
